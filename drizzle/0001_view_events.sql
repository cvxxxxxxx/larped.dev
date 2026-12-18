CREATE TABLE IF NOT EXISTS view_events (
  profile TEXT NOT NULL,
  day INTEGER NOT NULL,
  network_key TEXT NOT NULL,
  PRIMARY KEY (profile, day, network_key)
) WITHOUT ROWID;
