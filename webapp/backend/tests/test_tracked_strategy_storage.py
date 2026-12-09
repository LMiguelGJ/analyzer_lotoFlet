"""Seguimientos (forward-only tracked strategies): migration 23 and its stored guarantees."""

import sqlite3
from contextlib import closing

import pytest

from laboratorio.storage import database
from laboratorio.storage.database import SCHEMA_VERSION, initialize_database

SHA = "a" * 64
ROW = (
    "11111111-1111-4111-8111-111111111111",
    "Mi seguimiento",
    "mi seguimiento",
    "leidsa_quiniela",
    '{"system":"cold"}',
    "2026-01-01T00:00:00.000000Z",
    "2026-01-01 20:55",
    SHA,
    "2026-01-01 20:55",
    SHA,
)
LABS = "SELECT id, definition_json FROM laboratory_definitions"
INSERT = (
    "INSERT INTO tracked_strategies (id, name, name_key, list_id, config_json, created_at, "
    "start_after_label, history_sha256, measured_label, measured_sha256) "
    "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
)
FROZEN_UPDATES = (
    ("UPDATE tracked_strategies SET config_json = ?", '{"system":"hot"}'),
    ("UPDATE tracked_strategies SET start_after_label = ?", "2025-01-01 20:55"),
    ("UPDATE tracked_strategies SET history_sha256 = ?", "b" * 64),
    ("UPDATE tracked_strategies SET created_at = ?", "2027-01-01T00:00:00.000000Z"),
    ("UPDATE tracked_strategies SET list_id = ?", "chance_express"),
)


def test_schema_is_23_with_empty_tracked_strategies_table(tmp_path):
    assert SCHEMA_VERSION == 23
    path = tmp_path / "lab.db"
    initialize_database(path)
    with closing(sqlite3.connect(path)) as db:
        assert db.execute("PRAGMA user_version").fetchone()[0] == 23
        assert db.execute("SELECT count(*) FROM tracked_strategies").fetchone()[0] == 0


def test_v22_database_upgrades_keeping_every_existing_row(tmp_path):
    path = tmp_path / "v22.db"
    with closing(sqlite3.connect(path)) as db:
        database._run_migrations(db, 0, list(range(1, 23)))
        db.execute("UPDATE active_number_list SET list_id = 'leidsa_quiniela'")
        db.execute(
            "INSERT INTO list_prizes (list_id, prizes_json) VALUES ('leidsa_quiniela', '[50,9,3]')"
        )
        db.commit()
        labs_before = db.execute(LABS).fetchall()
    assert len(labs_before) == 14
    initialize_database(path)
    with closing(sqlite3.connect(path)) as db:
        assert db.execute("PRAGMA user_version").fetchone()[0] == SCHEMA_VERSION
        assert db.execute("SELECT list_id FROM active_number_list").fetchall() == [
            ("leidsa_quiniela",)
        ]
        assert db.execute("SELECT prizes_json FROM list_prizes").fetchall() == [("[50,9,3]",)]
        assert db.execute(LABS).fetchall() == labs_before
        assert db.execute("SELECT count(*) FROM tracked_strategies").fetchone()[0] == 0


def test_config_and_start_are_frozen_in_the_database_itself(tmp_path):
    path = tmp_path / "lab.db"
    initialize_database(path)
    with closing(sqlite3.connect(path)) as db:
        db.execute(INSERT, ROW)
        for statement, value in FROZEN_UPDATES:
            with pytest.raises(sqlite3.IntegrityError, match="immutable"):
                db.execute(statement, (value,))
        # Renaming and the measured-draws checkpoint stay writable.
        db.execute("UPDATE tracked_strategies SET name = 'Otro', name_key = 'otro'")
        db.execute(
            "UPDATE tracked_strategies SET measured_label = '2026-02-01 20:55', "
            "measured_sha256 = ?",
            ("c" * 64,),
        )
        assert db.execute(
            "SELECT config_json, start_after_label FROM tracked_strategies"
        ).fetchall() == [('{"system":"cold"}', "2026-01-01 20:55")]


def test_name_key_is_unique_and_malformed_rows_are_refused(tmp_path):
    path = tmp_path / "lab.db"
    initialize_database(path)
    with closing(sqlite3.connect(path)) as db:
        db.execute(INSERT, ROW)
        with pytest.raises(sqlite3.IntegrityError):
            db.execute(INSERT, ("22222222-2222-4222-8222-222222222222", *ROW[1:]))
        with pytest.raises(sqlite3.IntegrityError):
            bad_start = ("33333333-3333-4333-8333-333333333333", "Otro", "otro", *ROW[3:])
            db.execute(INSERT, (*bad_start[:6], "corto", *bad_start[7:]))
