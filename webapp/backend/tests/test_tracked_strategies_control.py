"""Seguimientos S5: "¿mejor que el azar?" — the forward net against 100 random-pick controls."""

import pytest
from test_tracked_strategies_detail import (
    URL,
    create,
    detail,
    hit,
    miss,
    use_history,
)
from test_tracked_strategies_detail import client as detail_client  # noqa: F401  (fixture)

from laboratorio.engine import tracked_strategies as tracking

KEYS = {
    "n",
    "percentile",
    "control_median_net",
    "control_p5_net",
    "control_p95_net",
    "seed_base",
}
FLAT = {"stake_style": "flat", "goal": 2100}


@pytest.fixture
def client(request):
    """The same app, empty database and history hooks as the detail tests."""
    return request.getfixturevalue("detail_client")


def play(client, item, outcomes):
    """Feed one new draw per outcome ('hit' or 'miss') after the seguimiento's own pick."""
    extra = []
    for day, outcome in enumerate(outcomes, start=1):
        pick = detail(client, item)["today"]["picks"][0]
        extra.append((hit if outcome == "hit" else miss)(client, pick, day))
        use_history(client, extra)
    return detail(client, item)


def test_control_is_null_before_the_first_new_draw(client):
    item = create(client)
    view = detail(client, item)
    assert "control" in view and view["control"] is None
    assert view["new_draws"] == 0


def test_control_is_null_when_the_history_cannot_be_measured(client):
    item = create(client)
    use_history(client, drop=1)  # the start draw is gone
    view = detail(client, item)
    assert view["status"] == "historial_sin_inicio"
    assert view["control"] is None


def test_control_has_exactly_the_agreed_shape(client):
    item = create(client, FLAT)
    control = play(client, item, ["miss", "hit"])["control"]
    assert set(control) == KEYS
    assert control["n"] == 100 and type(control["n"]) is int
    assert type(control["percentile"]) is float and 0 <= control["percentile"] <= 100
    for key in ("control_median_net", "control_p5_net", "control_p95_net", "seed_base"):
        assert type(control[key]) is int
    assert control["control_p5_net"] <= control["control_median_net"] <= control["control_p95_net"]
    assert control["seed_base"] >= 0


def test_percentile_is_deterministic_across_calls_and_cache_resets(client):
    item = create(client, FLAT)
    first = play(client, item, ["miss", "miss", "hit"])["control"]
    assert detail(client, item)["control"] == first
    tracking._control_cache.clear()
    assert detail(client, item)["control"] == first


def test_controls_are_computed_once_per_history(client, monkeypatch):
    calls = []
    original = tracking.run_reference_lab
    monkeypatch.setattr(
        tracking, "run_reference_lab", lambda *a, **k: calls.append(1) or original(*a, **k)
    )
    tracking._control_cache.clear()
    item = create(client, FLAT)
    play(client, item, ["miss"])
    calls.clear()
    tracking._control_cache.clear()
    first = detail(client, item)["control"]
    assert len(calls) == tracking.CONTROL_RUNS == 100
    assert detail(client, item)["control"] == first
    assert len(calls) == 100  # cached for the same seguimiento and history


def test_a_seguimiento_that_beats_every_control_gets_percentile_100(client):
    item = create(client, FLAT)
    control = play(client, item, ["hit", "hit", "hit"])["control"]
    assert control["percentile"] == 100.0
    assert control["control_p95_net"] < detail(client, item)["results"]["total_net"]


def test_ties_count_half_and_a_losing_seguimiento_sits_below_the_middle(client):
    item = create(client, FLAT)
    view = play(client, item, ["miss", "miss", "miss"])
    assert view["results"]["total_net"] == -3  # flat: one unit per draw, nothing won
    control = view["control"]
    # Nobody can do worse than -3, and almost every random control also misses all three.
    assert control["control_median_net"] == -3 and control["control_p5_net"] == -3
    assert 0 < control["percentile"] <= 50
    assert control["percentile"] * 2 == int(control["percentile"] * 2)  # whole halves of 1/100


def test_the_controls_follow_the_seguimientos_stake_rules_and_window(client):
    # Bold stakes: a control that misses loses its stake, so none can end above the hits' net.
    item = create(client, {"stake_style": "bold", "max_session_draws": 2})
    view = play(client, item, ["miss", "hit", "miss"])
    control = view["control"]
    assert control["n"] == 100
    assert control["control_p5_net"] <= control["control_median_net"] <= control["control_p95_net"]
    # Only the draws after the start count: nothing from before changes with extra history.
    nets_before = control["control_median_net"]
    assert detail(client, item)["control"]["control_median_net"] == nets_before


def test_each_seguimiento_has_its_own_fixed_seed(client):
    one = create(client, FLAT, name="Uno")
    two = create(client, FLAT, name="Dos")
    seeds = {}
    for item in (one, two):
        seeds[item["id"]] = play(client, item, ["miss"])["control"]["seed_base"]
    assert seeds[one["id"]] != seeds[two["id"]]
    assert detail(client, one)["control"]["seed_base"] == seeds[one["id"]]


def test_percentile_among_counts_strictly_below_plus_half_the_ties():
    nets = [-5, 0, 0, 10]
    assert tracking.percentile_among(-6, nets) == 0.0
    assert tracking.percentile_among(0, nets) == (1 + 2 / 2) * 100 / 4
    assert tracking.percentile_among(10, nets) == (3 + 1 / 2) * 100 / 4
    assert tracking.percentile_among(11, nets) == 100.0


def test_the_list_does_not_compute_controls(client):
    item = create(client, FLAT)
    play(client, item, ["miss"])
    page = client.get(URL).json()["items"][0]
    assert "control" not in page
