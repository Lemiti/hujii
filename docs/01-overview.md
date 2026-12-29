# Overview

## Purpose

Inferred from the code (the console calls itself "Manager Console" and the blocking feature "Guillotine"):

- **Monitor:** record which window and application each employee has in front, once a minute.
- **Block:** force-close an application when its window title or name matches a manager-defined pattern.
- **Keep working offline:** the agent stores activity locally when the server is unreachable and uploads it later.

## Architecture

```
 Employee computer                 Server                        Manager
+------------------------+        +--------------------+        +------------------+
| client (Tauri + Rust)  |  HTTP  | backend (Axum)     |  HTTP  | dashboard        |
|  - active window, 60 s | -----> |  /api/v1/...       | <----- | (React web app)  |
|  - kill on match       | <----- |                    |        |                  |
|  - SQLite offline cache|        |   PostgreSQL       |        |                  |
+------------------------+        +--------------------+        +------------------+
```

## Tech stack

| Part | Folder | Technology |
|---|---|---|
| Backend API | `backend/` | Rust, Axum 0.7, SQLx 0.7, Tokio, tower-http |
| Database | `backend/migrations/` | PostgreSQL (one SQL file) |
| Desktop agent | `client/` | Tauri 2, Rust, `active-win-pos-rs`, `reqwest`, `rusqlite`; React 19 + Vite 7 window |
| Manager console | `dashboard/` | React 19, TypeScript, Vite 8, Tailwind 4, axios, lucide-react |
| Deployment | `backend/Dockerfile` | Single-stage Docker build (does not build today) |

## How the agent behaves

1. On start, sends one heartbeat to register the device.
2. Every 5th cycle (about every 5 minutes) downloads the blocklist.
3. Every 60 seconds:
   - uploads any cached offline records,
   - reads the foreground window,
   - if the title or app name contains a blocked pattern, runs `taskkill /F` (Windows) or `kill -9` (Unix) on that process,
   - uploads the record, or caches it if the upload fails.

## Data model

| Table | Columns | Notes |
|---|---|---|
| `employees` | id, device_id (unique), name, status, last_seen, created_at | `status` is never read or changed |
| `telemetry_logs` | id, device_id (FK), window_title, executable_name, recorded_at, created_at | Grows forever; no retention |
| `global_blocklist` | id, pattern (unique), category, is_active, created_at | `category` is unused |

## API (`/api/v1`)

| Method and path | Used by | Purpose |
|---|---|---|
| `POST /heartbeat` | client | Register or update a device |
| `POST /telemetry` | client | Batch insert activity records |
| `GET /telemetry` | dashboard | Latest 200 records |
| `GET /blocklist` | client | Active patterns as a list of strings |
| `GET /blocklist/entries` | dashboard | Full blocklist rows |
| `POST /blocklist/entries` | dashboard | Add a pattern (stored lowercase) |
| `DELETE /blocklist/entries/:id` | dashboard | Delete a pattern |

None of these require authentication.
