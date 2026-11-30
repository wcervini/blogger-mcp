ALTER TABLE blogger_connections ADD COLUMN revocation_pending INTEGER NOT NULL DEFAULT 0 CHECK (revocation_pending IN (0, 1));
