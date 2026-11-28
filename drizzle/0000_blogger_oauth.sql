CREATE TABLE oauth_attempts (
  state TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  verifier TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE blogger_connections (
  user_id TEXT PRIMARY KEY,
  encrypted_token TEXT NOT NULL
);
