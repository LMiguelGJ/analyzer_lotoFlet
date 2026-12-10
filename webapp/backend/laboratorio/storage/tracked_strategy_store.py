"""Persistence of seguimientos; config and start are frozen by the table itself."""

import sqlite3
import uuid

from laboratorio.domain.laboratories import LaboratoryConfig
from laboratorio.domain.tracked_strategies import TrackedStrategy, clean_name
from laboratorio.storage.database import connection
from laboratorio.storage.laboratory_store import _canonical, _created_at_valid, _loads
from laboratorio.storage.paging import MAX_PAGE_SIZE

_MAX_I64 = 2**63 - 1


class TrackedStrategyError(ValueError):
    """A stored seguimiento is corrupt."""


class TrackedStrategyNameConflict(TrackedStrategyError):
    """The name is already used by another seguimiento (case-insensitive)."""


def _is_sha(value) -> bool:
    return type(value) is str and len(value) == 64 and all(c in "0123456789abcdef" for c in value)


def _decode(row) -> TrackedStrategy:
    identifier, name, name_key, list_id, config_json, created_at, start, sha, m_label, m_sha = row
    try:
        config = LaboratoryConfig.from_mapping(_loads(config_json))
        record = TrackedStrategy(identifier, name, config, created_at, start, sha, m_label, m_sha)
        _created_at_valid(created_at)
        if (
            str(uuid.UUID(identifier)) != identifier
            or clean_name(name) != name
            or name_key != name.casefold()
            or list_id != config.list_id
            or _canonical(config.to_mapping()) != config_json
            or not (_is_sha(sha) and _is_sha(m_sha))
            or not (len(start) == len(m_label) == 16 and m_label >= start)
        ):
            raise ValueError
        return record
    except (TypeError, ValueError, KeyError, OverflowError, RecursionError) as exc:
        raise TrackedStrategyError("stored tracked strategy is corrupt") from exc


def _canonical_id(identifier) -> bool:
    try:
        return type(identifier) is str and str(uuid.UUID(identifier)) == identifier
    except ValueError:
        return False


def create_tracked_strategy(repo, name, config, *, start_after_label, history_sha256, fingerprint):
    """Store a new seguimiento; ``fingerprint`` covers the history up to the start draw."""
    from laboratorio.storage.repository import _now_iso, _transaction

    record = TrackedStrategy(
        str(uuid.uuid4()),
        clean_name(name),
        config,
        _now_iso(),
        start_after_label,
        history_sha256,
        start_after_label,
        fingerprint,
    )
    try:
        with _transaction(repo.path) as db:
            db.execute(
                "INSERT INTO tracked_strategies (id,name,name_key,list_id,config_json,created_at,"
                "start_after_label,history_sha256,measured_label,measured_sha256) "
                "VALUES (?,?,?,?,?,?,?,?,?,?)",
                (
                    record.id,
                    record.name,
                    record.name.casefold(),
                    record.list_id,
                    _canonical(config.to_mapping()),
                    record.created_at,
                    start_after_label,
                    history_sha256,
                    start_after_label,
                    fingerprint,
                ),
            )
    except sqlite3.IntegrityError as exc:
        if "tracked_strategies.name_key" in str(exc):
            raise TrackedStrategyNameConflict("tracked strategy name already exists") from None
        raise TrackedStrategyError("could not store tracked strategy") from None
    return record


def get_tracked_strategy(repo, identifier):
    if not _canonical_id(identifier):
        return None
    with connection(repo.path) as db:
        row = db.execute(
            "SELECT id,name,name_key,list_id,config_json,created_at,start_after_label,"
            "history_sha256,measured_label,measured_sha256 FROM tracked_strategies WHERE id=?",
            (identifier,),
        ).fetchone()
    return None if row is None else _decode(row)


def list_tracked_strategies(repo, *, offset=0, limit=20):
    if type(offset) is not int or not 0 <= offset <= _MAX_I64:
        raise ValueError("offset out of range")
    if type(limit) is not int or not 1 <= limit <= MAX_PAGE_SIZE:
        raise ValueError("limit out of range")
    with connection(repo.path) as db:
        db.execute("BEGIN")
        total = db.execute("SELECT count(*) FROM tracked_strategies").fetchone()[0]
        rows = db.execute(
            "SELECT id,name,name_key,list_id,config_json,created_at,start_after_label,"
            "history_sha256,measured_label,measured_sha256 FROM tracked_strategies "
            "ORDER BY created_at DESC,id DESC LIMIT ? OFFSET ?",
            (limit, offset),
        ).fetchall()
    return {"total": total, "offset": offset, "limit": limit, "items": [_decode(r) for r in rows]}


def rename_tracked_strategy(repo, identifier, name):
    """Rename and return the record, or ``None`` when it does not exist."""
    from laboratorio.storage.repository import _transaction

    name = clean_name(name)
    if not _canonical_id(identifier):
        return None
    try:
        with _transaction(repo.path) as db:
            changed = db.execute(
                "UPDATE tracked_strategies SET name=?, name_key=? WHERE id=?",
                (name, name.casefold(), identifier),
            ).rowcount
    except sqlite3.IntegrityError:
        raise TrackedStrategyNameConflict("tracked strategy name already exists") from None
    return get_tracked_strategy(repo, identifier) if changed else None


def delete_tracked_strategy(repo, identifier) -> bool:
    from laboratorio.storage.repository import _transaction

    if not _canonical_id(identifier):
        return False
    with _transaction(repo.path) as db:
        return db.execute("DELETE FROM tracked_strategies WHERE id=?", (identifier,)).rowcount > 0


def advance_checkpoint(repo, identifier, expected_label, label, fingerprint) -> bool:
    """Move the measured-draws checkpoint forward; never touches config or start."""
    from laboratorio.storage.repository import _transaction

    with _transaction(repo.path) as db:
        return (
            db.execute(
                "UPDATE tracked_strategies SET measured_label=?, measured_sha256=? "
                "WHERE id=? AND measured_label=? AND ?>measured_label",
                (label, fingerprint, identifier, expected_label, label),
            ).rowcount
            > 0
        )
