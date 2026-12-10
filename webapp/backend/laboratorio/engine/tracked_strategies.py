"""Measure a seguimiento: results from draws after its start, and the pick for the next draw.

Nothing is stored here. The engine is the same one the laboratories use; the only difference is
the window, which opens right after the frozen start. Today's pick comes from the ranking row
that follows the last draw, built from past draws only: the history is extended by one dummy
draw (as ``design/leidsa-android/tools/generate_data.py`` does) and replayed once more, so the
stake of that dummy draw is exactly the stake for the next real one.

The control (S5) answers "better than chance?": 100 strategies that pick numbers uniformly at
random in every draw replay the same forward window through the same engine
(``run_reference_lab``), with the seguimiento's coverage, stake style and rules, capital, goal,
prizes and caps. Only the ranking is replaced, by an independent random order of the 100
numbers per draw, from fixed seeds ``seed_base + 0..99``. The detail response reports it as
``control`` (``null`` while nothing has been measured).
"""

import hashlib
import threading
from collections import OrderedDict
from dataclasses import dataclass, replace

import numpy as np

from laboratorio.domain.categories import get_category
from laboratorio.domain.laboratories import LaboratoryDefinition
from laboratorio.domain.selection import parity_votes
from laboratorio.domain.tracked_strategies import OPEN_WINDOW_END, history_fingerprint
from laboratorio.engine.adapter import History, LabData
from laboratorio.engine.causal_rankings import CausalRankings
from laboratorio.engine.owned_laboratory_service import execute_owned_laboratory
from laboratorio.engine.reference_labs import run_reference_lab

WAITING = "esperando_primer_sorteo"
RUNNING = "en_curso"
NO_START = "historial_sin_inicio"
CHANGED = "historial_cambio"
UNAVAILABLE = "historial_no_disponible"
MESSAGES = {
    WAITING: "Esperando el primer sorteo.",
    RUNNING: "En curso: se mide solo con sorteos posteriores al inicio.",
    NO_START: (
        "El historial actual ya no contiene el sorteo en el que empezó este seguimiento. "
        "No se recalculó nada ni se movió el inicio: vuelve a descargar el historial completo "
        "o borra el seguimiento."
    ),
    CHANGED: (
        "El historial cambió: los sorteos anteriores o ya medidos ya no coinciden con los que "
        "se vieron antes. No se recalculó nada ni se movió el inicio: restaura el historial o "
        "borra el seguimiento."
    ),
    UNAVAILABLE: (
        "El historial de la lista no está disponible en este equipo. No se recalculó nada."
    ),
}
_CLOSED = {"goal": "goals", "ruin": "ruins", "timeout": "timeouts"}
_EXTENDED_LIMIT = 4
_extended_cache: OrderedDict = OrderedDict()
_extended_lock = threading.Lock()
CONTROL_RUNS = 100
_CONTROL_LIMIT = 64
_control_cache: OrderedDict = OrderedDict()
_control_lock = threading.Lock()


@dataclass(frozen=True, slots=True)
class Inspection:
    """What the current history says about a seguimiento, before any engine run."""

    status: str
    new_draws: int | None = None
    last_label: str | None = None
    last_index: int | None = None  # index of the last draw when the status allows measuring


def inspect_history(record, history: History | None) -> Inspection:
    """Compare the history with what the seguimiento saw; never moves the start."""
    if history is None:
        return Inspection(UNAVAILABLE)
    labels = history.labels
    if record.start_after_label not in labels:
        return Inspection(NO_START)
    # The checkpoint covers every draw up to the last one already measured (the start itself
    # while nothing is measured), so one fingerprint guards both the past and the measured draws.
    if record.measured_label not in labels:
        return Inspection(CHANGED)
    if history_fingerprint(history, labels.index(record.measured_label)) != record.measured_sha256:
        return Inspection(CHANGED)
    last = len(labels) - 1
    new_draws = last - labels.index(record.start_after_label)
    return Inspection(RUNNING if new_draws else WAITING, new_draws, labels[last], last)


def checkpoint_after(record, history: History, inspection: Inspection):
    """``(label, fingerprint)`` to store when new draws were measured, else ``None``."""
    last = inspection.last_index
    if last is None or history.labels[last] <= record.measured_label:
        return None
    return history.labels[last], history_fingerprint(history, last)


def _definition(record) -> LaboratoryDefinition:
    return LaboratoryDefinition(record.id, record.name, record.config)


def _extended(data: LabData, system: str) -> LabData:
    """The data plus one dummy draw after the last one, cached per history."""
    history = data.history
    key = (history.sha256, len(history.labels), system == "parity")
    with _extended_lock:
        found = _extended_cache.get(key)
        if found is not None:
            _extended_cache.move_to_end(key)
            return found
    nums = np.vstack([history.nums, np.zeros((1, history.nums.shape[1]), dtype=history.nums.dtype)])
    minutes = np.append(history.minutes, history.minutes[-1] + 1 if len(history.minutes) else 0)
    sha = hashlib.sha256((history.sha256 + ":siguiente").encode()).hexdigest()
    extended_history = History(
        labels=(*history.labels, OPEN_WINDOW_END), nums=nums, minutes=minutes, sha256=sha
    )
    cache = {"parity": parity_votes(nums[:, 0])} if system == "parity" else {}
    extended = LabData(
        history=extended_history,
        rankings=CausalRankings(nums),  # type: ignore[arg-type]
        settings=data.settings,
        _cache=cache,
    )
    with _extended_lock:
        _extended_cache[key] = extended
        while len(_extended_cache) > _EXTENDED_LIMIT:
            _extended_cache.popitem(last=False)
    return extended


def _picks(record, extended: LabData) -> list[int]:
    config = record.config
    row = len(extended.history.labels) - 1
    if config.system == "parity":
        vote = int(extended.parity_votes()[row])
        return list(range(vote, 100, 2))
    if config.system == "category":
        found = get_category(config.category)
        return list(found.numbers) if found is not None else []
    rankings = extended.rankings
    variant = getattr(rankings, "variant", None)  # on-the-fly rankings only (all of Leidsa's)
    if config.ranking_params and variant is not None:
        rankings = variant({config.system: config.ranking_params})
    return [int(n) for n in rankings.family(config.system)[row][: config.coverage]]


def _by_month(sessions, labels, capital) -> list[dict]:
    """A session belongs to the month of its last draw; ``net`` is balance minus capital."""
    months: dict[str, dict] = {}
    for session in sessions:
        month = labels[session.end_index][:7]
        row = months.setdefault(
            month,
            {"month": month, "net": 0, "goals": 0, "ruins": 0, "timeouts": 0, "sessions_closed": 0},
        )
        row["net"] += session.final_balance - capital
        if session.outcome in _CLOSED:
            row["sessions_closed"] += 1
            row[_CLOSED[session.outcome]] += 1
    return [months[month] for month in sorted(months)]


def _results(sessions, totals, labels, capital) -> dict:
    goal_draws = [s.draws for s in sessions if s.outcome == "goal"]
    return {
        "draws": totals.total_steps,
        "sessions": totals.sessions_total,
        "closed": totals.completed,
        "open": totals.incomplete,
        "goals": totals.goals,
        "ruins": totals.ruins,
        "timeouts": sum(s.outcome == "timeout" for s in sessions),
        "total_net": totals.total_net,
        "total_wagered": totals.total_wagered,
        "total_paid": totals.total_paid,
        "avg_draws_per_goal": round(sum(goal_draws) / len(goal_draws), 2) if goal_draws else None,
        "net_by_month": _by_month(sessions, labels, capital),
    }


def measure(record, data: LabData, inspection: Inspection) -> tuple[dict, dict]:
    """``(results, today)``; the caller holds the shared rankings locks.

    Raises ``OwnedLaboratoryServiceError`` when the engine refuses the stored config.
    """
    config = record.config
    history = data.history
    start = history.labels.index(record.start_after_label)
    labels = history.labels[start + 1 :]
    definition = _definition(record)
    sessions, wagered = (), 0
    if inspection.new_draws:
        base = execute_owned_laboratory(definition, history.sha256, data).result
        sessions, wagered = base.sessions, base.totals.total_wagered
        results = _results(sessions, base.totals, labels, config.capital)
    else:
        results = {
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
    extended = _extended(data, config.system)
    ahead = execute_owned_laboratory(definition, extended.history.sha256, extended).result
    stake_total = ahead.totals.total_wagered - wagered
    open_session = sessions[-1] if sessions and sessions[-1].outcome == "incomplete" else None
    today = {
        "picks": _picks(record, extended),
        "stake_per_number": stake_total // config.coverage,
        "stake_total": stake_total,
        "session": {
            "number": len(sessions) + (0 if open_session else 1),
            "draws": open_session.draws if open_session else 0,
            "balance": open_session.final_balance if open_session else config.capital,
            "capital": config.capital,
            "goal": config.goal,
            "max_session_draws": config.max_session_draws,
        },
    }
    return results, today


# ------------------------------------------------------------------ S5: random-pick control


def control_seed_base(record) -> int:
    """Fixed per seguimiento: the controls never change for the same seguimiento."""
    digest = hashlib.sha256(f"seguimiento-control:{record.id}".encode()).hexdigest()
    return int(digest[:8], 16)


class _RandomOrders:
    """Stands in for the rankings: one independent uniform random order of 0..99 per draw."""

    def __init__(self, seed: int, draws: int):
        generator = np.random.default_rng(seed)
        self.row_ids = np.arange(draws, dtype=np.int64)
        self._orders = generator.random((draws, 100)).argsort(axis=1).astype(np.int16)

    def family(self, _system: str) -> np.ndarray:
        return self._orders


def _control_nets(record, data: LabData, seed_base: int) -> tuple[int, ...]:
    """Net of each control: the seguimiento's lab replayed with random picks, same window."""
    history = data.history
    first = history.labels.index(record.start_after_label) + 1
    forward = History(
        labels=history.labels[first:],
        nums=history.nums[first:],
        minutes=history.minutes[first:],
        sha256=history.sha256,
    )
    draws = len(forward.labels)
    # Same engine path as the seguimiento; only the ranking is random (a plain ranking lab).
    lab = replace(
        _definition(record).to_reference_lab(),
        system="cold",
        selection_kind="ranking",
        category=None,  # the control picks the same number of numbers at random, every draw
        entry_after=None,
    )
    nets = []
    for offset in range(CONTROL_RUNS):
        rankings = _RandomOrders(seed_base + offset, draws)
        result = run_reference_lab(lab, forward, rankings)
        nets.append(result.totals.total_net)
    return tuple(nets)


def percentile_among(net: int, control_nets) -> float:
    """Share (0-100) of the controls whose net is strictly below ``net``; ties count half."""
    below = sum(other < net for other in control_nets)
    ties = sum(other == net for other in control_nets)
    return (below + ties / 2) * 100 / len(control_nets)


def control_comparison(record, data: LabData, inspection: Inspection, net: int) -> dict | None:
    """S5 payload for ``net``, or ``None`` while no draw after the start has been measured.

    The 100 control nets are cached per (seguimiento, history): they do not depend on ``net``.
    Does not touch the shared rankings, so the caller needs no rankings lock.
    """
    if not inspection.new_draws:
        return None
    seed_base = control_seed_base(record)
    key = (record.id, data.history.sha256)
    with _control_lock:
        nets = _control_cache.get(key)
        if nets is not None:
            _control_cache.move_to_end(key)
    if nets is None:
        nets = _control_nets(record, data, seed_base)
        with _control_lock:
            _control_cache[key] = nets
            while len(_control_cache) > _CONTROL_LIMIT:
                _control_cache.popitem(last=False)
    low, median, high = (round(float(np.percentile(nets, q))) for q in (5, 50, 95))
    return {
        "n": len(nets),
        "percentile": float(percentile_among(net, nets)),
        "control_median_net": median,
        "control_p5_net": low,
        "control_p95_net": high,
        "seed_base": seed_base,
    }
