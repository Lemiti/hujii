-- New versions of the desktop agent, published by the platform admin.
-- Additive: safe to run on a database that already has data.

CREATE TABLE IF NOT EXISTS agent_releases (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    version      TEXT NOT NULL UNIQUE,
    url          TEXT NOT NULL,
    signature    TEXT NOT NULL,
    notes        TEXT NOT NULL DEFAULT '',
    published_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE devices ADD COLUMN IF NOT EXISTS agent_version TEXT;
