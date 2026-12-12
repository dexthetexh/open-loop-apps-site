-- Echoes of Eternity cloud saves. A save is reached by its sync code; no account.
-- `backup` keeps the copy a sync replaced, so a bad overwrite can be undone.
CREATE TABLE IF NOT EXISTS echoes_saves (
  code        TEXT    PRIMARY KEY,
  rev         INTEGER NOT NULL,
  device      TEXT    NOT NULL,
  progress    INTEGER NOT NULL,
  data        TEXT    NOT NULL,
  backup      TEXT,
  backup_at   INTEGER,
  created_ip  TEXT,
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_echoes_created_ip ON echoes_saves (created_ip, created_at);
