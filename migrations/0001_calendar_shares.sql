CREATE TABLE IF NOT EXISTS calendar_shares (
  read_hash TEXT PRIMARY KEY NOT NULL,
  write_hash TEXT NOT NULL,
  events_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS share_create_limits (
  bucket TEXT PRIMARY KEY NOT NULL,
  day TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 0
);
