"""Seguimientos: strategies fixed today and measured only with draws that come after."""

import hashlib
from dataclasses import dataclass
from datetime import datetime, timedelta

from laboratorio.domain.laboratories import (
    SNAPSHOT_VERSION,
    LaboratoryConfig,
    _validate_name,
    validate_new_laboratory_config,
)
from laboratorio.domain.number_lists import get_list

TRACKABLE_LIST_ID = "leidsa_quiniela"
# The measured window never closes: every later draw counts.
OPEN_WINDOW_END = "9999-12-31 23:59"
_LABEL = "%Y-%m-%d %H:%M"
NAME_MESSAGE = (
    "El nombre no puede estar vacío, empezar ni terminar con espacios, tener caracteres de "
    "control ni superar los 120 bytes."
)


def only_leidsa_message() -> str:
    number_list = get_list(TRACKABLE_LIST_ID)
    name = number_list.name if number_list is not None else TRACKABLE_LIST_ID
    return f"Por ahora el seguimiento solo funciona con la lista «{name}»."


def clean_name(value) -> str:
    """The name as stored, or ``ValueError`` with the Spanish rule that failed."""
    try:
        _validate_name(value)
    except ValueError:
        raise ValueError(NAME_MESSAGE) from None
    return value


def first_label_after(label: str) -> str:
    """The first draw label that can come after ``label`` (draws are minute-granular)."""
    return (datetime.strptime(label, _LABEL) + timedelta(minutes=1)).strftime(_LABEL)


def tracking_config(raw: dict, start_after_label: str) -> LaboratoryConfig:
    """Validate a laboratory-style config as a Leidsa seguimiento config.

    The window is not the caller's: it opens right after ``start_after_label`` and never closes.
    """
    mapping = dict(raw)
    if mapping.pop("list_id", TRACKABLE_LIST_ID) != TRACKABLE_LIST_ID:
        raise ValueError(only_leidsa_message())
    mapping.setdefault("schema_version", SNAPSHOT_VERSION)
    mapping["list_id"] = TRACKABLE_LIST_ID
    mapping["window_start"] = first_label_after(start_after_label)
    mapping["window_end"] = OPEN_WINDOW_END
    config = LaboratoryConfig.from_mapping(mapping)
    validate_new_laboratory_config(config)
    return config


def history_fingerprint(history, through_index: int) -> str:
    """SHA-256 of the labels and results of the draws ``0..through_index`` (inclusive)."""
    digest = hashlib.sha256()
    digest.update("\n".join(history.labels[: through_index + 1]).encode("ascii"))
    digest.update(history.nums[: through_index + 1].tobytes())
    return digest.hexdigest()


@dataclass(frozen=True, slots=True)
class TrackedStrategy:
    """A stored seguimiento: frozen config and start, plus the measured-draws checkpoint."""

    id: str
    name: str
    config: LaboratoryConfig
    created_at: str
    start_after_label: str
    history_sha256: str
    measured_label: str
    measured_sha256: str

    @property
    def list_id(self) -> str:
        return self.config.list_id

    def to_mapping(self) -> dict:
        return {
            "id": self.id,
            "name": self.name,
            "list_id": self.list_id,
            "config": self.config.to_mapping(),
            "created_at": self.created_at,
            "start_after_label": self.start_after_label,
            "history_sha256": self.history_sha256,
        }
