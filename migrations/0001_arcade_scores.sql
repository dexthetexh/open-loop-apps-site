-- Packet Runner leaderboard. `mode` keeps endless and future chaptered boards apart.
CREATE TABLE IF NOT EXISTS arcade_scores (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  mode        TEXT    NOT NULL DEFAULT 'endless',
  alias       TEXT    NOT NULL,
  score       INTEGER NOT NULL,
  level       INTEGER NOT NULL,
  best_combo  INTEGER NOT NULL,
  correct     INTEGER NOT NULL,
  duration_ms INTEGER NOT NULL,
  ip_hash     TEXT,
  created_at  INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_arcade_mode_score ON arcade_scores (mode, score DESC, created_at);
CREATE INDEX IF NOT EXISTS idx_arcade_ip_time   ON arcade_scores (ip_hash, created_at);
