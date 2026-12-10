"""Seguimientos: strategies fixed today and measured only with draws that come after.

``GET /seguimientos/{id}`` returns the results, today's pick and ``control`` (S5, "¿mejor que el
azar?"): ``null`` until a draw after the start exists, else ``{n, percentile, control_median_net,
control_p5_net, control_p95_net, seed_base}`` against 100 random-pick controls
(see ``docs/seguimiento-control-azar.md``).
"""

import logging
import sqlite3
from typing import Any

from fastapi import APIRouter, HTTPException, Query, Request
from pydantic import StrictStr

from laboratorio.api import StrictBody, repo
from laboratorio.domain.tracked_strategies import (
    TRACKABLE_LIST_ID,
    clean_name,
    history_fingerprint,
    only_leidsa_message,
    tracking_config,
)
from laboratorio.engine import tracked_strategies as tracking
from laboratorio.engine.list_catalog import ListError
from laboratorio.engine.owned_laboratory_service import OwnedLaboratoryServiceError
from laboratorio.storage.laboratory_store import LaboratoryStoreError
from laboratorio.storage.paging import MAX_PAGE_SIZE
from laboratorio.storage.tracked_strategy_store import (
    TrackedStrategyError,
    TrackedStrategyNameConflict,
    advance_checkpoint,
    create_tracked_strategy,
    delete_tracked_strategy,
    get_tracked_strategy,
    list_tracked_strategies,
    rename_tracked_strategy,
)

router = APIRouter(prefix="/seguimientos")
_LOG = logging.getLogger(__name__)
_MAX_I64 = 2**63 - 1
NOT_FOUND = "El seguimiento no existe."
NAME_TAKEN = "Ya existe un seguimiento con ese nombre."
_FROZEN_FIELDS = {
    "config",
    "list_id",
    "start_after_label",
    "history_sha256",
    "created_at",
    "id",
}
FROZEN = (
    "La configuración y el inicio de un seguimiento no se pueden cambiar. "
    "Solo puedes renombrarlo o borrarlo."
)


class CreateTracking(StrictBody):
    name: Any
    config: dict[str, Any] | None = None
    laboratory_id: StrictStr | None = None


def _corrupt() -> HTTPException:
    return HTTPException(409, "Un seguimiento guardado está dañado y no se puede mostrar.")


def _name(value) -> str:
    try:
        return clean_name(value)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from None


def _projection(record) -> dict:
    return record.to_mapping()


def _history_state(request: Request, record):
    """The seguimiento's view of the current history; advances the measured checkpoint."""
    try:
        data = request.app.state.lists.lab_data(record.list_id)
    except ListError:
        return None, tracking.inspect_history(record, None)
    inspection = tracking.inspect_history(record, data.history)
    moved = tracking.checkpoint_after(record, data.history, inspection)
    if moved is not None:
        try:
            advance_checkpoint(repo(request), record.id, record.measured_label, *moved)
        except sqlite3.Error as exc:
            _LOG.error("tracked checkpoint failure (%s)", type(exc).__name__)
    return data, inspection


def _summary(request: Request, record) -> dict:
    _data, inspection = _history_state(request, record)
    return {
        **record.to_mapping(),
        "status": inspection.status,
        "message": tracking.MESSAGES[inspection.status],
        "new_draws": inspection.new_draws,
        "last_label": inspection.last_label,
    }


def _record(request: Request, identifier):
    try:
        record = get_tracked_strategy(repo(request), identifier)
    except TrackedStrategyError:
        raise _corrupt() from None
    if record is None:
        raise HTTPException(404, NOT_FOUND)
    return record


def _source_config(request: Request, body: CreateTracking) -> dict:
    if (body.config is None) == (body.laboratory_id is None):
        raise HTTPException(
            422, "Indica la configuración o el laboratorio de origen, pero no ambos."
        )
    if body.config is not None:
        return body.config
    try:
        definition = repo(request).get_laboratory_definition(body.laboratory_id)
    except LaboratoryStoreError:
        raise HTTPException(409, "Un laboratorio guardado está dañado.") from None
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from None
    if definition is None:
        raise HTTPException(404, "El laboratorio no existe.")
    if definition.config.list_id != TRACKABLE_LIST_ID:
        raise HTTPException(422, only_leidsa_message())
    return definition.config.to_mapping()


@router.post("", status_code=201)
def create_tracking(body: CreateTracking, request: Request):
    name = _name(body.name)
    raw = _source_config(request, body)
    try:
        data = request.app.state.lists.lab_data(TRACKABLE_LIST_ID)
    except ListError as exc:
        raise HTTPException(409, exc.message) from None
    history = data.history
    if not history.labels:
        raise HTTPException(409, "El historial no tiene sorteos: no hay desde dónde empezar.")
    last = len(history.labels) - 1
    try:
        config = tracking_config(raw, history.labels[last])
        record = create_tracked_strategy(
            repo(request),
            name,
            config,
            start_after_label=history.labels[last],
            history_sha256=history.sha256,
            fingerprint=history_fingerprint(history, last),
        )
    except TrackedStrategyNameConflict:
        raise HTTPException(409, NAME_TAKEN) from None
    except TrackedStrategyError:
        raise _corrupt() from None
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from None
    return _projection(record)


@router.get("")
def list_tracking(
    request: Request,
    offset: int = Query(0, ge=0, le=_MAX_I64),
    limit: int = Query(20, ge=1, le=MAX_PAGE_SIZE),
):
    try:
        page = list_tracked_strategies(repo(request), offset=offset, limit=limit)
    except TrackedStrategyError:
        raise _corrupt() from None
    return {**page, "items": [_summary(request, item) for item in page["items"]]}


@router.get("/{identifier}")
def get_tracking(identifier: str, request: Request):
    record = _record(request, identifier)
    data, inspection = _history_state(request, record)
    view = {
        **record.to_mapping(),
        "status": inspection.status,
        "message": tracking.MESSAGES[inspection.status],
        "new_draws": inspection.new_draws,
        "last_label": inspection.last_label,
        "results": None,
        "today": None,
        "control": None,
    }
    if inspection.last_index is None or data is None:
        return view
    state = request.app.state
    with state.reference_lab_lock, state.rankings_lock:
        try:
            view["results"], view["today"] = tracking.measure(record, data, inspection)
        except OwnedLaboratoryServiceError:
            raise HTTPException(409, "No se pudo calcular este seguimiento.") from None
    # "¿Mejor que el azar?": own replay with random picks; needs no shared rankings lock.
    view["control"] = tracking.control_comparison(
        record, data, inspection, view["results"]["total_net"]
    )
    return view


@router.patch("/{identifier}")
def rename_tracking(identifier: str, body: dict[str, Any], request: Request):
    if _FROZEN_FIELDS & set(body):
        raise HTTPException(422, FROZEN)
    if not body:
        raise HTTPException(422, "Indica el nuevo nombre del seguimiento.")
    if set(body) != {"name"}:
        raise HTTPException(422, "Solo se puede cambiar el nombre del seguimiento.")
    name = _name(body["name"])
    try:
        record = rename_tracked_strategy(repo(request), identifier, name)
    except TrackedStrategyNameConflict:
        raise HTTPException(409, NAME_TAKEN) from None
    except TrackedStrategyError:
        raise _corrupt() from None
    if record is None:
        raise HTTPException(404, NOT_FOUND)
    return _projection(record)


@router.delete("/{identifier}")
def delete_tracking(identifier: str, request: Request):
    if not delete_tracked_strategy(repo(request), identifier):
        raise HTTPException(404, NOT_FOUND)
    return {"id": identifier, "deleted": True}
