"""Seguimientos: create, list, rename and delete through the public API (forward-only tracking)."""

from dataclasses import replace

import pytest
from fastapi.testclient import TestClient

from laboratorio.app import create_app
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
NOT_FOUND = "El seguimiento no existe."
ONLY_LEIDSA = "Por ahora el seguimiento solo funciona con la lista «Quiniela Leidsa»."
NAME_TAKEN = "Ya existe un seguimiento con ese nombre."
NAME_RULE = (
    "El nombre no puede estar vacío, empezar ni terminar con espacios, tener caracteres de "
    "control ni superar los 120 bytes."
)
FROZEN = (
    "La configuración y el inicio de un seguimiento no se pueden cambiar. "
    "Solo puedes renombrarlo o borrarlo."
)
ONLY_NAME = "Solo se puede cambiar el nombre del seguimiento."
NEED_NAME = "Indica el nuevo nombre del seguimiento."
ONE_SOURCE = "Indica la configuración o el laboratorio de origen, pero no ambos."


@pytest.fixture
def client(tmp_path, lab_data):
    settings = replace(Settings.from_environment(), data_dir=tmp_path, port=8765)
    app = create_app(settings, catalog_loader=lambda _settings: lab_data)
    with TestClient(app, base_url=BASE, raise_server_exceptions=False) as http:
        yield http


def create(client, name="Frecuencia reciente", config=None, **extra):
    body = {"name": name, "config": CONFIG if config is None else config, **extra}
    return client.post(URL, json=body, headers=ORIGIN)


def stored(client):
    page = client.get(URL)
    assert page.status_code == 200
    return page.json()


def leidsa_last_label(client):
    lists = client.get("/api/v1/lists").json()
    return next(item["last_label"] for item in lists if item["id"] == LEIDSA)


# ------------------------------------------------------------------------ create


def test_creating_from_a_config_freezes_the_start_at_the_last_draw_of_the_history(client):
    last = leidsa_last_label(client)
    response = create(client)
    assert response.status_code == 201, response.text
    item = response.json()
    assert item["name"] == "Frecuencia reciente"
    assert item["list_id"] == LEIDSA
    assert item["start_after_label"] == last
    assert len(item["id"]) == 36 and item["created_at"].endswith("Z")
    assert len(item["history_sha256"]) == 64
    config = item["config"]
    assert (config["system"], config["coverage"], config["stake_style"]) == (
        "freq_recent",
        1,
        "bold",
    )
    assert (config["capital"], config["goal"], config["prizes"]) == (2000, 2100, [60, 8, 4])
    assert config["list_id"] == LEIDSA
    assert stored(client)["total"] == 1
    assert client.get(f"{URL}/{item['id']}").json()["start_after_label"] == last


def test_creating_from_a_leidsa_laboratory_copies_its_config(client):
    client.put("/api/v1/lists/active", json={"id": LEIDSA}, headers=ORIGIN)
    lab_config = {
        "schema_version": 1,
        **CONFIG,
        "window_start": "2021-01-01 00:00",
        "window_end": "2022-01-01 00:00",
    }
    lab = client.post(
        "/api/v1/laboratories", json={"name": "Lab Leidsa", "config": lab_config}, headers=ORIGIN
    )
    assert lab.status_code == 201, lab.text
    labs_before = client.get("/api/v1/laboratories").json()
    response = client.post(
        URL, json={"name": "Desde laboratorio", "laboratory_id": lab.json()["id"]}, headers=ORIGIN
    )
    assert response.status_code == 201, response.text
    config = response.json()["config"]
    assert (config["system"], config["goal"], config["capital"]) == ("freq_recent", 2100, 2000)
    assert response.json()["start_after_label"] == leidsa_last_label(client)
    assert client.get("/api/v1/laboratories").json() == labs_before  # the lab is untouched


def test_the_window_of_the_source_config_is_replaced_by_the_forward_only_window(client):
    config = {**CONFIG, "window_start": "2019-01-01 00:00", "window_end": "2020-01-01 00:00"}
    item = create(client, config=config).json()
    assert item["config"]["window_start"] > item["start_after_label"]
    assert item["config"]["window_end"] == "9999-12-31 23:59"


def test_a_chance_laboratory_cannot_be_tracked(client):
    chance = client.get("/api/v1/laboratories").json()["items"][0]
    before = stored(client)
    response = client.post(
        URL, json={"name": "Chance", "laboratory_id": chance["id"]}, headers=ORIGIN
    )
    assert (response.status_code, response.json()["detail"]) == (422, ONLY_LEIDSA)
    assert stored(client) == before


def test_a_config_naming_another_list_is_refused(client):
    response = create(client, config={**CONFIG, "list_id": "chance_express"})
    assert (response.status_code, response.json()["detail"]) == (422, ONLY_LEIDSA)
    assert stored(client)["total"] == 0


def test_unknown_laboratory_is_404_and_nothing_is_stored(client):
    response = client.post(
        URL,
        json={"name": "X", "laboratory_id": "00000000-0000-4000-8000-000000000000"},
        headers=ORIGIN,
    )
    assert (response.status_code, response.json()["detail"]) == (404, "El laboratorio no existe.")
    assert stored(client)["total"] == 0


@pytest.mark.parametrize(
    "extra",
    [
        {"config": None},  # neither source
        {"laboratory_id": "00000000-0000-4000-8000-000000000000"},  # both sources
    ],
)
def test_exactly_one_source_is_required(client, extra):
    body = {"name": "X", **({"config": CONFIG} if "config" not in extra else {})}
    body.update({k: v for k, v in extra.items() if v is not None})
    response = client.post(URL, json=body, headers=ORIGIN)
    assert (response.status_code, response.json()["detail"]) == (422, ONE_SOURCE)
    assert stored(client)["total"] == 0


@pytest.mark.parametrize(
    ("patch", "message"),
    [
        ({"goal": 2000}, "goal must exceed initial capital"),
        ({"system": "no_existe"}, "El sistema «no_existe»: No disponible para esta lista."),
        ({"coverage": 0}, "coverage must be a positive integer"),
        ({"prizes": [60, 8]}, "prizes must be a tuple of exactly three positive integers"),
        ({"max_session_draws": 0}, None),
    ],
)
def test_a_config_is_validated_like_a_laboratory_config(client, patch, message):
    response = create(client, config={**CONFIG, **patch})
    assert response.status_code == 422, response.text
    if message is not None:
        assert response.json()["detail"] == message
    assert stored(client)["total"] == 0


def test_a_config_with_unknown_fields_is_refused(client):
    response = create(client, config={**CONFIG, "extra": 1})
    assert (response.status_code, response.json()["detail"]) == (
        422,
        "invalid laboratory config snapshot",
    )
    assert stored(client)["total"] == 0


@pytest.mark.parametrize("name", ["", " con espacios ", "con\ncontrol", "x" * 121])
def test_a_bad_name_is_refused(client, name):
    response = create(client, name=name)
    assert (response.status_code, response.json()["detail"]) == (422, NAME_RULE)
    assert stored(client)["total"] == 0


def test_a_repeated_name_is_refused_ignoring_case(client):
    first = create(client, name="Mi Estrategia").json()
    before = stored(client)
    response = create(client, name="mi estrategia")
    assert (response.status_code, response.json()["detail"]) == (409, NAME_TAKEN)
    assert stored(client) == before
    assert before["items"][0]["id"] == first["id"]


def test_a_body_with_unknown_fields_is_refused(client):
    response = client.post(URL, json={"name": "X", "config": CONFIG, "otro": 1}, headers=ORIGIN)
    assert response.status_code == 422
    assert stored(client)["total"] == 0


def test_an_oversized_body_is_refused_before_it_is_read(client):
    big = {"name": "X", "config": {**CONFIG, "pad": "x" * 70_000}}
    response = client.post(URL, json=big, headers=ORIGIN)
    assert (response.status_code, response.json()["detail"]) == (
        413,
        "La solicitud supera el límite de 64 KiB.",
    )
    assert stored(client)["total"] == 0


# ----------------------------------------------------------------- list and detail


def test_list_is_newest_first_and_detail_has_the_same_frozen_fields(client):
    a = create(client, name="A").json()
    b = create(client, name="B").json()
    page = stored(client)
    assert page["total"] == 2 and [item["id"] for item in page["items"]] == [b["id"], a["id"]]
    for key in ("name", "config", "list_id", "created_at", "start_after_label", "history_sha256"):
        assert client.get(f"{URL}/{a['id']}").json()[key] == a[key]


def test_unknown_or_malformed_ids_are_404(client):
    for identifier in ("00000000-0000-4000-8000-000000000000", "no-es-un-uuid"):
        response = client.get(f"{URL}/{identifier}")
        assert (response.status_code, response.json()["detail"]) == (404, NOT_FOUND)


# -------------------------------------------------------------------- rename/delete


def test_rename_changes_only_the_name(client):
    item = create(client).json()
    response = client.patch(f"{URL}/{item['id']}", json={"name": "Nuevo nombre"}, headers=ORIGIN)
    assert response.status_code == 200, response.text
    assert response.json() == {**item, "name": "Nuevo nombre"}
    assert client.get(f"{URL}/{item['id']}").json()["name"] == "Nuevo nombre"
    assert create(client, name="frecuencia reciente").status_code == 201  # old name is free


def test_rename_to_a_taken_or_bad_name_changes_nothing(client):
    create(client, name="Ocupado")
    item = create(client, name="Libre").json()
    before = stored(client)
    taken = client.patch(f"{URL}/{item['id']}", json={"name": "OCUPADO"}, headers=ORIGIN)
    assert (taken.status_code, taken.json()["detail"]) == (409, NAME_TAKEN)
    bad = client.patch(f"{URL}/{item['id']}", json={"name": " "}, headers=ORIGIN)
    assert (bad.status_code, bad.json()["detail"]) == (422, NAME_RULE)
    assert stored(client) == before


def test_renaming_to_the_same_name_with_other_case_is_allowed(client):
    item = create(client, name="Abc").json()
    response = client.patch(f"{URL}/{item['id']}", json={"name": "ABC"}, headers=ORIGIN)
    assert response.status_code == 200 and response.json()["name"] == "ABC"


@pytest.mark.parametrize(
    "body",
    [
        {"config": {**CONFIG, "goal": 2500}},
        {"start_after_label": "2000-01-01 20:55"},
        {"list_id": "chance_express"},
        {"history_sha256": "f" * 64},
        {"created_at": "2000-01-01T00:00:00.000000Z"},
        {"name": "Renombrado", "config": {**CONFIG, "goal": 2500}},
    ],
)
def test_config_and_start_can_never_be_edited(client, body):
    item = create(client).json()
    before = stored(client)
    response = client.patch(f"{URL}/{item['id']}", json=body, headers=ORIGIN)
    assert (response.status_code, response.json()["detail"]) == (422, FROZEN)
    assert stored(client) == before  # not even the name of a mixed request is applied
    view = client.get(f"{URL}/{item['id']}").json()
    assert {key: view[key] for key in item} == item


@pytest.mark.parametrize(
    ("body", "message"),
    [
        ({}, NEED_NAME),
        ({"otro": 1}, ONLY_NAME),
        ({"name": 5}, NAME_RULE),
        ({"name": None}, NAME_RULE),
    ],
)
def test_a_rename_request_must_carry_a_valid_name(client, body, message):
    item = create(client).json()
    before = stored(client)
    response = client.patch(f"{URL}/{item['id']}", json=body, headers=ORIGIN)
    assert (response.status_code, response.json()["detail"]) == (422, message)
    assert stored(client) == before


def test_patching_an_unknown_seguimiento_is_404(client):
    response = client.patch(
        f"{URL}/00000000-0000-4000-8000-000000000000", json={"name": "X"}, headers=ORIGIN
    )
    assert (response.status_code, response.json()["detail"]) == (404, NOT_FOUND)


def test_delete_removes_only_that_seguimiento(client):
    keep = create(client, name="Se queda").json()
    gone = create(client, name="Se va").json()
    response = client.delete(f"{URL}/{gone['id']}", headers=ORIGIN)
    assert (response.status_code, response.json()) == (200, {"id": gone["id"], "deleted": True})
    assert client.get(f"{URL}/{gone['id']}").status_code == 404
    assert [item["id"] for item in stored(client)["items"]] == [keep["id"]]
    again = client.delete(f"{URL}/{gone['id']}", headers=ORIGIN)
    assert (again.status_code, again.json()["detail"]) == (404, NOT_FOUND)
    assert create(client, name="Se va").status_code == 201  # the name can be reused


# ------------------------------------------------------------------ origin rules


def test_mutations_need_the_same_origin_as_laboratories(client):
    item = create(client).json()
    before = stored(client)
    json_only = {"Content-Type": "application/json"}
    foreign = {**json_only, "Origin": "http://evil.example"}
    for headers, detail in (
        (json_only, "Origin required for mutation"),
        (foreign, "same-origin required"),
    ):
        for call in (
            lambda h: client.post(URL, json={"name": "Z", "config": CONFIG}, headers=h),
            lambda h: client.patch(f"{URL}/{item['id']}", json={"name": "Z"}, headers=h),
            lambda h: client.delete(f"{URL}/{item['id']}", headers=h),
        ):
            response = call(headers)
            assert (response.status_code, response.json()["detail"]) == (403, detail)
    assert stored(client) == before
