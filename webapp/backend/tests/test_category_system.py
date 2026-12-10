"""Sistema «Categoría»: catalog, config validation, engine entry rule and the laboratory API."""

import math
from dataclasses import asdict, replace
from types import SimpleNamespace

import numpy as np
import pytest
from fastapi.testclient import TestClient

from laboratorio.app import create_app
from laboratorio.domain.categories import CATEGORIES, default_entry_after, get_category
from laboratorio.domain.laboratories import LaboratoryConfig, LaboratoryDefinition
from laboratorio.domain.reference_labs import ReferenceLab
from laboratorio.engine.reference_labs import run_reference_lab
from laboratorio.settings import HISTORY_SHA256, Settings
from laboratorio.storage.reference_lab_store import _validate_result

BASE = "http://localhost:8765"
ORIGIN = {"Origin": BASE, "Content-Type": "application/json"}
LEIDSA = "leidsa_quiniela"
UUID = "6f1b0c1e-0b5c-4b57-9a54-0d9c7d6f4a11"

SPEC_SETS = {
    "potencias_de_10": (1, 10),
    "factoriales": (1, 2, 6, 24),
    "pentagonales": (1, 5, 12, 22, 35, 51, 70, 92),
    "fibonacci": (0, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89),
    "cuadrados_perfectos": (0, 1, 4, 9, 16, 25, 36, 49, 64, 81),
}

CHANCE = {
    "schema_version": 1,
    "system": "category",
    "category": "factoriales",
    "coverage": 4,
    "stake_style": "flat",
    "capital": 2000,
    "goal": 2800,
    "prizes": [80, 8, 4, 2, 1],
    "window_start": "2025-09-02 05:10",
    "window_end": "2026-09-25 18:20",
}
LEIDSA_CFG = {
    **CHANCE,
    "prizes": [60, 8, 4],
    "window_start": "2023-01-04 20:50",
    "window_end": "2026-11-16 20:50",
}


# ------------------------------------------------------------------ catalog


@pytest.mark.parametrize(("category_id", "numbers"), sorted(SPEC_SETS.items()))
def test_catalog_has_the_required_categories(category_id, numbers):
    category = get_category(category_id)
    assert category is not None and category.numbers == numbers


def test_catalog_is_well_formed():
    ids = [category.id for category in CATEGORIES]
    assert len(ids) == len(set(ids)) and len(ids) >= 5
    sets = [category.numbers for category in CATEGORIES]
    assert len(sets) == len(set(sets))  # a set appears once
    for category in CATEGORIES:
        assert 1 <= category.size <= 50
        assert list(category.numbers) == sorted(set(category.numbers))
        assert category.numbers[0] >= 0 and category.numbers[-1] <= 99
        assert category.label


def test_unknown_category_is_none():
    assert get_category("nope") is None and get_category(None) is None


def test_default_entry_is_the_wait_that_one_in_ten_survives():
    for size in (2, 4, 10, 50):
        wait = default_entry_after(size)
        assert (1 - size / 100) ** wait <= 0.1 < (1 - size / 100) ** (wait - 1)
    assert default_entry_after(50) == math.ceil(math.log(0.1) / math.log(0.5)) == 4


# ------------------------------------------------------------------ config


@pytest.mark.parametrize("base", [CHANCE, {**LEIDSA_CFG, "list_id": LEIDSA}])
def test_config_round_trips_and_omits_unset_fields(base):
    config = LaboratoryConfig.from_mapping(base)
    assert config.to_mapping() == base and "entry_after" not in config.to_mapping()
    entered = LaboratoryConfig.from_mapping({**base, "entry_after": 5, "max_session_draws": 10})
    assert entered.to_mapping() == {**base, "entry_after": 5, "max_session_draws": 10}
    assert LaboratoryConfig.from_mapping(entered.to_mapping()) == entered
    assert entered.selection_kind == "category"


def test_entry_after_zero_or_null_is_the_same_as_absent():
    for value in (0, None):
        config = LaboratoryConfig.from_mapping({**CHANCE, "entry_after": value})
        assert config.entry_after is None and config.to_mapping() == CHANCE


def test_plain_configs_never_gain_the_new_keys():
    plain = {**CHANCE, "system": "cold", "coverage": 10}
    del plain["category"]
    assert set(LaboratoryConfig.from_mapping(plain).to_mapping()) == set(plain)


@pytest.mark.parametrize(
    ("changes", "message"),
    [
        ({"category": None}, "Elige una categoría"),
        ({"category": "nope"}, "La categoría «nope» no existe"),
        ({"category": 5}, "La categoría «5» no existe"),
        ({"coverage": 5}, "«Factoriales» tiene 4 números: la cobertura debe ser 4"),
        ({"entry_after": -1}, "atrasada"),
        ({"entry_after": 1.5}, "atrasada"),
        ({"entry_after": True}, "atrasada"),
        ({"entry_after": 100001}, "atrasada"),
    ],
)
def test_invalid_category_configs_are_refused_in_spanish(changes, message):
    with pytest.raises(ValueError, match=message):
        LaboratoryConfig.from_mapping({**CHANCE, **changes})


def test_a_category_lab_takes_no_ranking_params():
    leidsa = {**LEIDSA_CFG, "list_id": LEIDSA, "ranking_params": {"window": 50}}
    with pytest.raises(ValueError, match="Categoría no usa rankings"):
        LaboratoryConfig.from_mapping(leidsa)


def test_category_fields_need_the_category_system():
    base = {**CHANCE, "system": "cold", "coverage": 4}
    with pytest.raises(ValueError, match="solo se usa con el sistema «Categoría»"):
        LaboratoryConfig.from_mapping(base)
    del base["category"]
    with pytest.raises(ValueError, match="solo aplica al sistema «Categoría»"):
        LaboratoryConfig.from_mapping({**base, "entry_after": 3})


def test_reference_lab_adapter_carries_the_category():
    config = LaboratoryConfig.from_mapping({**CHANCE, "entry_after": 7})
    lab = LaboratoryDefinition(UUID, "x", config).to_reference_lab()
    assert (lab.category, lab.entry_after, lab.selection_kind) == ("factoriales", 7, "category")


# ------------------------------------------------------------------ engine

MISS = [91, 92, 93, 94, 95]
HIT = [1, 91, 92, 93, 94]  # a factorial in 1st place
SECOND = [91, 2, 92, 93, 94]  # a factorial only in 2nd place


def replay(rows, **changes):
    base = {
        "lab_id": "synthetic",
        "system": "category",
        "coverage": 4,
        "stake_style": "flat",
        "selection_kind": "category",
        "category": "factoriales",
    }
    lab = ReferenceLab(**(base | changes))
    labels = tuple(f"2025-10-{day + 1:02d} 05:10" for day in range(len(rows)))
    history = SimpleNamespace(labels=labels, nums=np.asarray(rows, dtype=np.uint8))
    rankings = SimpleNamespace(row_ids=np.arange(len(rows), dtype=np.int64))
    return run_reference_lab(lab, history, rankings)


def shape(result):
    return [
        (s.outcome, s.start_index, s.end_index, s.draws, s.final_balance) for s in result.sessions
    ]


def test_bets_every_number_of_the_category_each_draw():
    # 4 numbers x 1 = 4 staked per draw; the 1st-place hit pays 80 on its number.
    assert shape(replay([MISS, MISS, HIT], goal=2050)) == [("goal", 0, 2, 3, 2000 - 8 + 76)]
    assert shape(replay([MISS, SECOND])) == [("incomplete", 0, 1, 2, 2000)]  # 2nd place pays 8


def test_a_number_outside_the_category_never_pays():
    assert shape(replay([[3, 4, 5, 7, 8]])) == [("incomplete", 0, 0, 1, 1996)]


def test_without_entry_rule_it_plays_every_draw_and_zero_means_always():
    assert shape(replay([MISS] * 3)) == [("incomplete", 0, 2, 3, 1988)]
    assert replay([MISS] * 3, entry_after=None).session_sha256 == replay([MISS] * 3).session_sha256


def test_waits_without_betting_until_the_streak_reaches_entry_after():
    result = replay([MISS] * 6, entry_after=3)
    assert shape(result) == [("incomplete", 3, 5, 3, 1988)]
    assert result.eligible_draws == 6 and result.totals.total_steps == 3
    assert result.totals.total_wagered == 12


def test_a_first_place_hit_restarts_the_wait_and_only_first_place_counts():
    assert shape(replay([MISS] * 3 + [HIT] + [MISS] * 3, entry_after=3, goal=2050)) == [
        ("goal", 3, 3, 1, 2076)
    ]
    # Hits in 2nd place do not reset the streak: the 3rd draw already bets.
    assert shape(replay([SECOND] * 3, entry_after=2)) == [("incomplete", 2, 2, 1, 2004)]


def test_a_closed_session_goes_back_to_the_entry_check_with_the_streak_unchanged():
    result = replay([MISS] * 7, entry_after=2, max_session_draws=2)
    assert shape(result) == [
        ("timeout", 2, 3, 2, 1992),
        ("timeout", 4, 5, 2, 1992),
        ("incomplete", 6, 6, 1, 1996),
    ]
    assert getattr(result.totals, "timeouts", None) == 2


def test_entry_after_and_the_session_cap_coexist_with_audaz_stake():
    # Audaz: 1 per number is not enough for 100 profit: ceil(100 / (80 - 4)) = 2 per number.
    result = replay([MISS, MISS, MISS], stake_style="bold", capital=5000, goal=5100, entry_after=1)
    assert shape(result) == [("incomplete", 1, 2, 2, 5000 - 16)]
    assert result.totals.total_wagered == 16


def test_results_pass_the_store_validation_with_gaps_between_sessions():
    result = replay([MISS] * 3 + [HIT] + [MISS] * 5, entry_after=3, goal=2050, max_session_draws=2)
    _validate_result("synthetic", 2000, asdict(result), max_session_draws=2)


def test_chance_golden_inputs_are_untouched_by_the_new_fields():
    lab = ReferenceLab("x", "parity", 50, "flat", "parity")
    assert (lab.category, lab.entry_after) == (None, None)


# ------------------------------------------------------------------ API


@pytest.fixture
def client(tmp_path, lab_data):
    settings = replace(Settings.from_environment(), data_dir=tmp_path, port=8765)
    app = create_app(settings, catalog_loader=lambda _settings: lab_data)
    with TestClient(app, base_url=BASE, raise_server_exceptions=False) as http:
        yield http


def activate(client, list_id):
    response = client.put("/api/v1/lists/active", json={"id": list_id}, headers=ORIGIN)
    assert response.status_code == 200, response.text
    return client.get("/api/v1/laboratories/options").json()["history_sha256"]


def create(client, name, config):
    return client.post(
        "/api/v1/laboratories", json={"name": name, "config": config}, headers=ORIGIN
    )


def run(client, lab, sha):
    return client.post(
        f"/api/v1/laboratories/{lab['id']}/runs",
        json={"required_history_sha256": sha},
        headers=ORIGIN,
    )


@pytest.mark.parametrize("list_id", [LEIDSA, "chance_express"])
def test_options_offer_the_category_system_and_its_catalog(client, list_id):
    activate(client, list_id)
    options = client.get("/api/v1/laboratories/options").json()
    system = next(item for item in options["systems"] if item["id"] == "category")
    assert system == {"id": "category", "label": "Categoría", "available": True}
    by_id = {item["id"]: item for item in options["categories"]}
    assert len(by_id) == len(CATEGORIES)
    for category_id, numbers in SPEC_SETS.items():
        entry = by_id[category_id]
        assert entry["numbers"] == list(numbers)
        assert entry["entry_after_default"] == default_entry_after(len(numbers))
    assert by_id["factoriales"]["label"] == "Factoriales"


def test_chance_run_with_a_category_uses_archived_rows_and_its_prizes(client):
    sha = activate(client, "chance_express")
    assert sha == HISTORY_SHA256
    created = create(client, "factoriales chance", {**CHANCE, "entry_after": 20})
    assert created.status_code == 201, created.text
    assert created.json()["config"]["category"] == "factoriales"
    response = run(client, created.json(), sha)
    assert response.status_code == 201, response.text
    body = response.json()
    assert body["snapshot"]["definition"]["config"]["entry_after"] == 20
    assert body["summary"]["totals"]["sessions_total"] >= 1
    stored = client.get(f"/api/v1/laboratories/{created.json()['id']}/runs/{body['id']}")
    assert stored.json() == body


def independent_replay(history, window, category, prizes, entry_after, max_draws, capital, goal):
    """Flat 1-per-number replay written from the spec, not from the engine."""
    found = get_category(category)
    assert found is not None
    numbers = set(found.numbers)
    rows = [i for i, label in enumerate(history.labels) if window[0] <= label <= window[1]]
    balance, draws, streak, sessions, wagered, total = capital, 0, 0, 0, 0, 0
    for index in rows:
        result = [int(n) for n in history.nums[index]]
        first_hit = result[0] in numbers
        if draws or streak >= (entry_after or 0):
            pay = sum(
                prize for prize, number in zip(prizes, result, strict=False) if number in numbers
            )
            balance += pay - len(numbers)
            wagered += len(numbers)
            draws += 1
            if balance >= goal or balance < len(numbers) or (max_draws and draws >= max_draws):
                sessions += 1
                total += balance - capital
                balance, draws = capital, 0
        streak = 0 if first_hit else streak + 1
    if draws:
        sessions += 1
        total += balance - capital
    return sessions, wagered, total


@pytest.mark.parametrize(("entry_after", "max_draws"), [(None, None), (57, 10), (5, 3)])
def test_leidsa_run_matches_an_independent_replay(client, entry_after, max_draws):
    sha = activate(client, LEIDSA)
    config = {**LEIDSA_CFG, "capital": 500, "goal": 530}
    if entry_after:
        config["entry_after"] = entry_after
    if max_draws:
        config["max_session_draws"] = max_draws
    created = create(client, "indep", config)
    assert created.status_code == 201, created.text
    body = run(client, created.json(), sha).json()
    totals = body["summary"]["totals"]
    history = client.app.state.lists.lab_data(LEIDSA).history
    expected = independent_replay(
        history,
        (config["window_start"], config["window_end"]),
        "factoriales",
        (60, 8, 4),
        entry_after,
        max_draws,
        500,
        530,
    )
    assert (totals["sessions_total"], totals["total_wagered"], totals["total_net"]) == expected
    if entry_after:
        assert totals["total_steps"] < body["summary"]["eligible_draws"]
    else:
        assert totals["total_steps"] == body["summary"]["eligible_draws"]


@pytest.mark.parametrize("list_id", [LEIDSA, "chance_express"])
@pytest.mark.parametrize(
    ("changes", "message"),
    [
        ({"category": "nope"}, "La categoría «nope» no existe"),
        ({"category": None}, "Elige una categoría"),
        ({"coverage": 5}, "la cobertura debe ser 4"),
        ({"entry_after": -3}, "atrasada"),
    ],
)
def test_api_refuses_bad_category_configs_with_a_spanish_422(client, list_id, changes, message):
    activate(client, list_id)
    config = LEIDSA_CFG if list_id == LEIDSA else CHANCE
    before = client.get("/api/v1/laboratories").json()["total"]
    response = create(client, "malo", {**config, **changes})
    assert response.status_code == 422, response.text
    assert message in response.json()["detail"]
    assert client.get("/api/v1/laboratories").json()["total"] == before


def test_a_category_laboratory_can_be_followed_forward(client):
    activate(client, LEIDSA)
    config = {**LEIDSA_CFG, "entry_after": 5, "max_session_draws": 10}
    lab = create(client, "para seguir", config).json()
    followed = client.post(
        "/api/v1/seguimientos",
        json={"name": "Factoriales", "laboratory_id": lab["id"]},
        headers=ORIGIN,
    )
    assert followed.status_code == 201, followed.text
    assert followed.json()["config"]["category"] == "factoriales"
    detail = client.get(f"/api/v1/seguimientos/{followed.json()['id']}")
    assert detail.status_code == 200, detail.text
    today = detail.json()["today"]
    assert today["picks"] == list(SPEC_SETS["factoriales"])
    assert today["stake_per_number"] * 4 == today["stake_total"]
