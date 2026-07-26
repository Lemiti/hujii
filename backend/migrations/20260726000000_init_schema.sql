-- Enable pgcrypto / uuid-ossp for gen_random_uuid() support if needed
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. employees table
CREATE TABLE IF NOT EXISTS employees (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    device_id VARCHAR NOT NULL UNIQUE,
    name VARCHAR NOT NULL,
    status VARCHAR DEFAULT 'active',
    last_seen TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Index creation on employees(device_id) for high-performance querying
CREATE INDEX IF NOT EXISTS idx_employees_device_id ON employees (device_id);

-- 2. telemetry_logs table
CREATE TABLE IF NOT EXISTS telemetry_logs (
    id BIGSERIAL PRIMARY KEY,
    device_id VARCHAR REFERENCES employees(device_id),
    window_title TEXT NOT NULL,
    executable_name VARCHAR NOT NULL,
    recorded_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Index creation on telemetry_logs(device_id, recorded_at) for high-performance querying
CREATE INDEX IF NOT EXISTS idx_telemetry_logs_device_id_recorded_at ON telemetry_logs (device_id, recorded_at);

-- 3. global_blocklist table
CREATE TABLE IF NOT EXISTS global_blocklist (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    pattern VARCHAR UNIQUE NOT NULL,
    category VARCHAR DEFAULT 'general',
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
