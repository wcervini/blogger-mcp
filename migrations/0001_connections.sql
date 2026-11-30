CREATE TABLE IF NOT EXISTS blogger_connections (
  user_id TEXT PRIMARY KEY,
  encrypted_token TEXT NOT NULL,
  email TEXT NOT NULL,
  scope TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS blogger_rate_limits (
  user_id TEXT PRIMARY KEY,
  minute INTEGER NOT NULL,
  calls INTEGER NOT NULL
);
