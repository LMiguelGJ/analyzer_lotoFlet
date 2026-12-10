"""Seguimientos: results measured only with draws after the start, today's pick, and S4."""

import hashlib
from dataclasses import replace
from datetime import date, timedelta
from typing import Any, cast

import numpy as np
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from laboratorio.app import create_app
from laboratorio.domain.selection import parity_votes
from laboratorio.engine.causal_rankings import CausalRankings, causal_ranking
from laboratorio.engine.list_catalog import ListError
from laboratorio.settings import Settings

BASE = "http://localhost:8765"
ORIGIN = {"Origin": BASE, "Content-Type": "application/json"}
LEIDSA = "leidsa_quiniela"
URL = "/api/v1/seguimientos"
CONFIG = {
    "system": "freq_recent",
    "coverage": 1,
    "stake_style": "bold",
    "capital": 2000,
    "goal": 2100,
    "prizes": [60, 8, 4],
}
WAITING = "Esperando el primer sorteo."
RUNNING = "En curso: se mide solo con sorteos posteriores al inicio."
NO_START = (
    "El historial actual ya no contiene el sorteo en el que empezó este seguimiento. "
    "No se recalculó nada ni se movió el inicio: vuelve a descargar el historial completo "
    "o borra el seguimiento."
)
CHANGED = (
    "El historial cambió: los sorteos anteriores o ya medidos ya no coinciden con los que se "
    "vieron antes. No se recalculó nada ni se movió el inicio: restaura el historial o borra "
    "el seguimiento."
)
UNAVAILABLE = "El historial de la lista no está disponible en este equipo. No se recalculó nada."
ZERO_RESULTS = {
    "draws": 0,
    "sessions": 0,
    "closed": 0,
    "open": 0,
    "goals": 0,
    "ruins": 0,
    "timeouts": 0,
    "total_net": 0,
    "total_wagered": 0,
    "total_paid": 0,
    "avg_draws_per_goal": None,
    "net_by_month": [],
}


def state_of(client):
    return cast(FastAPI, cast(Any, client).app).state


@pytest.fixture
def client(tmp_path, lab_data):
    settings = replace(Settings.from_environment(), data_dir=tmp_path, port=8765)
    app = create_app(settings, catalog_loader=lambda _settings: lab_data)
    with TestClient(app, base_url=BASE, raise_server_exceptions=False) as http:
        state = state_of(http)
        state.real_leidsa = state.lists.lab_data(LEIDSA)
        state.real_lab_data = state.lists.lab_data
        yield http


# ------------------------------------------------------------------------ helpers


def use_history(client, extra=(), *, drop=0, edit=None):
    """Make the Leidsa list read the real history plus ``extra`` draws (label, numbers)."""
    real = state_of(client).real_leidsa
    labels = list(real.history.labels)
    nums = np.array(real.history.nums)
    if drop:
        labels, nums = labels[:-drop], nums[:-drop]
    if edit is not None:
        index, row = edit
        nums[index] = row
    for label, row in extra:
        labels.append(label)
        nums = np.vstack([nums, np.array(row, dtype=nums.dtype)])
    digest = hashlib.sha256((",".join(labels) + nums.tobytes().hex()).encode()).hexdigest()
    history = replace(
        real.history,
        labels=tuple(labels),
        nums=nums,
        minutes=np.arange(len(labels), dtype=np.int64),
        sha256=digest,
    )
    data = replace(real, history=history, rankings=CausalRankings(nums), _cache={})
    original = state_of(client).real_lab_data
    state_of(client).lists.lab_data = lambda list_id: (
        data if list_id == LEIDSA else original(list_id)
    )
    return data


def future_label(client, days):
    last = state_of(client).real_leidsa.history.labels[-1]
    day = date.fromisoformat(last[:10]) + timedelta(days=days)
    return f"{day.isoformat()} {last[11:]}"


def hit(client, pick, days):
    return future_label(client, days), (pick, (pick + 1) % 100, (pick + 2) % 100)


def miss(client, pick, days):
    return future_label(client, days), ((pick + 1) % 100, (pick + 2) % 100, (pick + 3) % 100)


def create(client, config=None, name="Seguimiento"):
    response = client.post(
        URL, json={"name": name, "config": {**CONFIG, **(config or {})}}, headers=ORIGIN
    )
    assert response.status_code == 201, response.text
    return response.json()


def detail(client, item):
    response = client.get(f"{URL}/{item['id']}")
    assert response.status_code == 200, response.text
    return response.json()


def next_picks(data, system, coverage):
    """Oracle: the ranking row after the last draw, built only from past draws."""
    nums = np.asarray(data.history.nums)
    extended = np.vstack([nums, np.zeros((1, nums.shape[1]), dtype=nums.dtype)])
    ranks = causal_ranking(system, extended)
    return [int(x) for x in ranks[len(nums)][:coverage]]


# ------------------------------------------------------------------ waiting state


def test_before_the_first_new_draw_there_are_no_results_but_todays_pick_is_shown(client):
    item = create(client)
    view = detail(client, item)
    assert view["status"] == "esperando_primer_sorteo"
    assert view["message"] == WAITING
    assert view["new_draws"] == 0
    assert view["last_label"] == item["start_after_label"]
    assert view["results"] == ZERO_RESULTS
    today = view["today"]
    assert today["picks"] == next_picks(state_of(client).real_leidsa, "freq_recent", 1)
    assert today["stake_per_number"] == 2 and today["stake_total"] == 2
    assert today["session"] == {
        "number": 1,
        "draws": 0,
        "balance": 2000,
        "capital": 2000,
        "goal": 2100,
        "max_session_draws": None,
    }
    for key in ("name", "config", "start_after_label", "history_sha256", "created_at"):
        assert view[key] == item[key]


def test_the_list_shows_each_status_without_computing_results(client):
    item = create(client)
    page = client.get(URL).json()["items"][0]
    assert (page["status"], page["message"], page["new_draws"]) == (
        "esperando_primer_sorteo",
        WAITING,
        0,
    )
    assert "results" not in page and "today" not in page
    pick = detail(client, item)["today"]["picks"][0]
    use_history(client, [hit(client, pick, 1)])
    page = client.get(URL).json()["items"][0]
    assert (page["status"], page["message"], page["new_draws"]) == ("en_curso", RUNNING, 1)


# ------------------------------------------------------------ results after the start


def test_results_only_count_draws_after_the_start(client):
    item = create(client)
    pick = detail(client, item)["today"]["picks"][0]
    use_history(client, [hit(client, pick, 1)])
    second = detail(client, item)["today"]["picks"][0]
    data = use_history(client, [hit(client, pick, 1), miss(client, second, 2)])
    view = detail(client, item)
    assert view["status"] == "en_curso" and view["message"] == RUNNING
    assert view["new_draws"] == 2
    assert view["last_label"] == future_label(client, 2)
    assert view["start_after_label"] == item["start_after_label"]
    month = future_label(client, 1)[:7]
    last_month = future_label(client, 2)[:7]
    results = view["results"]
    assert {k: v for k, v in results.items() if k != "net_by_month"} == {
        "draws": 2,
        "sessions": 2,
        "closed": 1,
        "open": 1,
        "goals": 1,
        "ruins": 0,
        "timeouts": 0,
        "total_net": 116,
        "total_wagered": 4,
        "total_paid": 120,
        "avg_draws_per_goal": 1.0,
    }
    nets = {row["month"]: row["net"] for row in results["net_by_month"]}
    assert sum(nets.values()) == 116
    assert nets[month] + nets.get(last_month, 0) == 116 if month != last_month else True
    today = view["today"]
    assert today["picks"] == next_picks(data, "freq_recent", 1)
    assert today["session"] == {
        "number": 2,
        "draws": 1,
        "balance": 1998,
        "capital": 2000,
        "goal": 2100,
        "max_session_draws": None,
    }
    assert today["stake_per_number"] == 2 and today["stake_total"] == 2


def test_net_by_month_puts_each_session_in_the_month_of_its_last_draw(client):
    item = create(client)
    pick = detail(client, item)["today"]["picks"][0]
    use_history(client, [hit(client, pick, 1)])
    second = detail(client, item)["today"]["picks"][0]
    use_history(client, [hit(client, pick, 1), miss(client, second, 45)])
    rows = detail(client, item)["results"]["net_by_month"]
    first_month, last_month = future_label(client, 1)[:7], future_label(client, 45)[:7]
    assert first_month != last_month
    assert rows == [
        {
            "month": first_month,
            "net": 118,
            "goals": 1,
            "ruins": 0,
            "timeouts": 0,
            "sessions_closed": 1,
        },
        {
            "month": last_month,
            "net": -2,
            "goals": 0,
            "ruins": 0,
            "timeouts": 0,
            "sessions_closed": 0,
        },
    ]


def test_a_ruin_is_counted_and_the_next_session_starts_fresh(client):
    item = create(client, {"capital": 2, "goal": 3})
    first = detail(client, item)["today"]["picks"][0]
    use_history(client, [miss(client, first, 1)])
    second = detail(client, item)["today"]["picks"][0]
    use_history(client, [miss(client, first, 1), miss(client, second, 2)])
    view = detail(client, item)
    results = view["results"]
    assert (results["sessions"], results["closed"], results["ruins"], results["goals"]) == (
        1,
        1,
        1,
        0,
    )
    assert (results["total_net"], results["total_wagered"], results["avg_draws_per_goal"]) == (
        -2,
        2,
        None,
    )
    today = view["today"]
    assert today["session"]["number"] == 2 and today["session"]["draws"] == 0
    assert today["session"]["balance"] == 2 and today["stake_total"] == 1


def test_flat_stake_with_wider_coverage_shows_every_number_and_the_total_stake(client):
    item = create(client, {"stake_style": "flat", "coverage": 3})
    today = detail(client, item)["today"]
    assert today["picks"] == next_picks(state_of(client).real_leidsa, "freq_recent", 3)
    assert (today["stake_per_number"], today["stake_total"]) == (1, 3)


def test_parity_picks_all_numbers_of_the_voted_parity(client):
    item = create(client, {"system": "parity", "stake_style": "flat", "coverage": 50})
    today = detail(client, item)["today"]
    nums = np.asarray(state_of(client).real_leidsa.history.nums)
    vote = int(parity_votes(np.concatenate([nums[:, 0], [0]]))[len(nums)])
    assert sorted(today["picks"]) == list(range(vote, 100, 2))
    assert today["stake_total"] == 50


def test_detail_is_stable_and_never_moves_the_start_when_the_history_grows(client):
    item = create(client)
    first = detail(client, item)
    assert detail(client, item) == first
    pick = first["today"]["picks"][0]
    use_history(client, [hit(client, pick, 1)])
    grown = detail(client, item)
    assert grown["start_after_label"] == item["start_after_label"]
    assert grown["results"]["draws"] == 1 and grown["results"]["goals"] == 1
    assert detail(client, item) == grown
    assert client.get(URL).json()["items"][0]["start_after_label"] == item["start_after_label"]


# ---------------------------------------------------------- S4: history mismatches


def test_a_history_without_the_start_draw_is_reported_and_nothing_is_recomputed(client):
    item = create(client)
    use_history(client, drop=1)
    view = detail(client, item)
    assert (view["status"], view["message"]) == ("historial_sin_inicio", NO_START)
    assert view["results"] is None and view["today"] is None
    assert view["start_after_label"] == item["start_after_label"]
    page = client.get(URL).json()["items"][0]
    assert (page["status"], page["start_after_label"]) == (
        "historial_sin_inicio",
        item["start_after_label"],
    )
    use_history(client)  # the real history is back: same start, normal state again
    back = detail(client, item)
    assert back["status"] == "esperando_primer_sorteo"
    assert back["start_after_label"] == item["start_after_label"]


def test_a_changed_past_draw_is_reported_instead_of_recomputed(client):
    item = create(client)
    old = np.array(state_of(client).real_leidsa.history.nums[100])
    use_history(client, edit=(100, (old + 1) % 100))
    view = detail(client, item)
    assert (view["status"], view["message"]) == ("historial_cambio", CHANGED)
    assert view["results"] is None and view["today"] is None
    assert view["start_after_label"] == item["start_after_label"]


def test_changed_measured_draws_are_reported_and_restoring_them_recovers(client):
    item = create(client)
    pick = detail(client, item)["today"]["picks"][0]
    use_history(client, [hit(client, pick, 1), miss(client, pick, 2)])
    before = detail(client, item)
    assert before["status"] == "en_curso"
    use_history(client, [miss(client, pick, 1), miss(client, pick, 2)])  # first draw rewritten
    view = detail(client, item)
    assert (view["status"], view["message"]) == ("historial_cambio", CHANGED)
    assert view["results"] is None and view["today"] is None
    assert view["new_draws"] is None
    use_history(client, [hit(client, pick, 1), miss(client, pick, 2)])
    assert detail(client, item) == before


def test_a_history_that_lost_measured_draws_is_reported(client):
    item = create(client)
    pick = detail(client, item)["today"]["picks"][0]
    use_history(client, [hit(client, pick, 1), miss(client, pick, 2)])
    assert detail(client, item)["status"] == "en_curso"
    use_history(client, [hit(client, pick, 1)])  # the last measured draw disappeared
    view = detail(client, item)
    assert (view["status"], view["message"]) == ("historial_cambio", CHANGED)


def test_an_unavailable_history_is_reported_without_an_error(client):
    item = create(client)

    def unavailable(_list_id):
        raise ListError("unavailable", "no disponible")

    state_of(client).lists.lab_data = unavailable
    view = detail(client, item)
    assert (view["status"], view["message"]) == ("historial_no_disponible", UNAVAILABLE)
    assert view["results"] is None and view["today"] is None
    assert client.get(URL).json()["items"][0]["status"] == "historial_no_disponible"


def test_a_stored_seguimiento_survives_a_restart_with_the_same_start(client, tmp_path, lab_data):
    item = create(client)
    settings = replace(Settings.from_environment(), data_dir=tmp_path, port=8765)
    app = create_app(settings, catalog_loader=lambda _settings: lab_data)
    with TestClient(app, base_url=BASE, raise_server_exceptions=False) as again:
        view = again.get(f"{URL}/{item['id']}").json()
    assert view["start_after_label"] == item["start_after_label"]
    assert view["status"] == "esperando_primer_sorteo"


def test_a_rejected_edit_during_a_mismatch_changes_nothing_and_rename_still_works(client):
    item = create(client)
    pick = detail(client, item)["today"]["picks"][0]
    use_history(client, [hit(client, pick, 1)])
    assert detail(client, item)["status"] == "en_curso"  # the draw is now measured
    use_history(client, [miss(client, pick, 1)])  # the measured draw was rewritten
    before = detail(client, item)
    assert before["status"] == "historial_cambio"
    refused = client.patch(
        f"{URL}/{item['id']}",
        json={"name": "Otro", "start_after_label": "2000-01-01 00:00"},
        headers=ORIGIN,
    )
    assert refused.status_code == 422
    assert detail(client, item) == before
    renamed = client.patch(f"{URL}/{item['id']}", json={"name": "Otro"}, headers=ORIGIN)
    assert renamed.status_code == 200
    after = detail(client, item)
    assert after["name"] == "Otro"
    assert {k: v for k, v in after.items() if k != "name"} == {
        k: v for k, v in before.items() if k != "name"
    }


def test_reading_an_unknown_seguimiento_is_404_even_with_a_changed_history(client):
    item = create(client)
    use_history(client, drop=1)
    response = client.get(f"{URL}/00000000-0000-4000-8000-000000000000")
    assert (response.status_code, response.json()["detail"]) == (404, "El seguimiento no existe.")
    assert detail(client, item)["status"] == "historial_sin_inicio"
