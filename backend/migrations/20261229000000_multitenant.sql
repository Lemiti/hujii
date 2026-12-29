-- Hujii v2: multi-tenant schema. Supersedes 20260726000000_init_schema.sql.
-- Dev database only contains test rows from the prototype; safe to drop and recreate.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

DROP TABLE IF EXISTS telemetry_logs;
DROP TABLE IF EXISTS global_blocklist;
DROP TABLE IF EXISTS employees;

-- ── Platform ─────────────────────────────────────────────────────────────────

CREATE TABLE super_admins (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR NOT NULL UNIQUE,
    password_hash VARCHAR NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ── Companies ────────────────────────────────────────────────────────────────

CREATE TABLE companies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR NOT NULL,
    slug VARCHAR NOT NULL UNIQUE,
    status VARCHAR NOT NULL DEFAULT 'trial', -- trial | active | suspended
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE company_admins (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    email VARCHAR NOT NULL,
    password_hash VARCHAR NOT NULL,
    role VARCHAR NOT NULL DEFAULT 'admin',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (company_id, email)
);

-- ── People and devices ───────────────────────────────────────────────────────

CREATE TABLE employees (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    name VARCHAR NOT NULL,
    email VARCHAR,
    status VARCHAR NOT NULL DEFAULT 'active',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_employees_company_id ON employees (company_id);

CREATE TABLE enrollment_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    token VARCHAR NOT NULL UNIQUE,
    used_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE devices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    device_token_hash VARCHAR NOT NULL UNIQUE,
    hostname VARCHAR,
    os VARCHAR,
    status VARCHAR NOT NULL DEFAULT 'active', -- active | revoked
    enrolled_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_seen TIMESTAMPTZ
);
CREATE INDEX idx_devices_company_id ON devices (company_id);
CREATE INDEX idx_devices_employee_id ON devices (employee_id);

-- ── Telemetry, activity, screenshots ─────────────────────────────────────────

CREATE TABLE telemetry_logs (
    id BIGSERIAL PRIMARY KEY,
    device_id UUID NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
    window_title TEXT NOT NULL,
    executable_name VARCHAR NOT NULL,
    recorded_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_telemetry_logs_device_id_recorded_at ON telemetry_logs (device_id, recorded_at);

CREATE TABLE activity_samples (
    id BIGSERIAL PRIMARY KEY,
    device_id UUID NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
    sampled_at TIMESTAMPTZ NOT NULL,
    active_seconds INT NOT NULL DEFAULT 0,
    idle_seconds INT NOT NULL DEFAULT 0,
    keystroke_count INT NOT NULL DEFAULT 0,
    click_count INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_activity_samples_device_id_sampled_at ON activity_samples (device_id, sampled_at);

CREATE TABLE screenshots (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    device_id UUID NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
    cloudinary_public_id VARCHAR NOT NULL,
    url TEXT NOT NULL,
    trigger VARCHAR NOT NULL, -- interval | on_demand | blocklist
    taken_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_screenshots_device_id_taken_at ON screenshots (device_id, taken_at);

-- ── Blocklist and productivity ───────────────────────────────────────────────

CREATE TABLE global_blocklist (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    pattern VARCHAR NOT NULL,
    category VARCHAR DEFAULT 'general',
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (company_id, pattern)
);
CREATE INDEX idx_global_blocklist_company_id ON global_blocklist (company_id);

CREATE TABLE productivity_rules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID REFERENCES companies(id) ON DELETE CASCADE, -- NULL = platform default
    pattern VARCHAR NOT NULL,
    classification VARCHAR NOT NULL, -- productive | unproductive | neutral
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_productivity_rules_company_id ON productivity_rules (company_id);

-- ── Commands (admin -> agent) ────────────────────────────────────────────────

CREATE TABLE commands (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    device_id UUID NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
    type VARCHAR NOT NULL, -- take_screenshot
    status VARCHAR NOT NULL DEFAULT 'pending', -- pending | done
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMPTZ
);
CREATE INDEX idx_commands_device_id_status ON commands (device_id, status);

-- ── Billing ───────────────────────────────────────────────────────────────────

CREATE TABLE subscriptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    provider VARCHAR NOT NULL, -- chapa | santimpay | stripe
    status VARCHAR NOT NULL DEFAULT 'pending', -- pending | active | past_due | canceled
    plan VARCHAR NOT NULL,
    current_period_end TIMESTAMPTZ,
    provider_ref VARCHAR,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_subscriptions_company_id ON subscriptions (company_id);

-- Seed a few platform-default productivity rules.
INSERT INTO productivity_rules (company_id, pattern, classification) VALUES
    (NULL, 'youtube', 'unproductive'),
    (NULL, 'tiktok', 'unproductive'),
    (NULL, 'facebook', 'unproductive'),
    (NULL, 'netflix', 'unproductive'),
    (NULL, 'visual studio code', 'productive'),
    (NULL, 'microsoft word', 'productive'),
    (NULL, 'microsoft excel', 'productive'),
    (NULL, 'slack', 'productive'),
    (NULL, 'google chrome', 'neutral');
