-- "Seguimientos": strategies fixed today and measured only with draws that come after.
-- Add-only: existing data is untouched. Config and start are frozen by the trigger below;
-- only the name and the measured-draws checkpoint (the last draw already measured and a
-- fingerprint of the history up to it, used to notice a changed history) may be updated.
CREATE TABLE tracked_strategies (
    id TEXT PRIMARY KEY CHECK (typeof(id) = 'text' AND length(id) = 36),
    name TEXT NOT NULL CHECK (typeof(name) = 'text' AND length(name) BETWEEN 1 AND 120),
    name_key TEXT NOT NULL UNIQUE CHECK (typeof(name_key) = 'text'),
    list_id TEXT NOT NULL CHECK (typeof(list_id) = 'text' AND length(list_id) BETWEEN 1 AND 64),
    config_json TEXT NOT NULL CHECK (typeof(config_json) = 'text'),
    created_at TEXT NOT NULL CHECK (typeof(created_at) = 'text'),
    start_after_label TEXT NOT NULL
        CHECK (typeof(start_after_label) = 'text' AND length(start_after_label) = 16),
    history_sha256 TEXT NOT NULL
        CHECK (typeof(history_sha256) = 'text' AND length(history_sha256) = 64),
    measured_label TEXT NOT NULL
        CHECK (typeof(measured_label) = 'text' AND length(measured_label) = 16),
    measured_sha256 TEXT NOT NULL
        CHECK (typeof(measured_sha256) = 'text' AND length(measured_sha256) = 64)
);

CREATE TRIGGER tracked_strategies_frozen
BEFORE UPDATE OF id, list_id, config_json, created_at, start_after_label, history_sha256
ON tracked_strategies
BEGIN
    SELECT RAISE(ABORT, 'tracked strategy config and start are immutable');
END;
