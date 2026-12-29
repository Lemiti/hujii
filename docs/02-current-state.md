# Current state (2026-12-29)

## History

Eight commits, from an initial commit in 2023 to the latest on 2026-10-22: database schema, backend API, client telemetry and offline cache, blocklist enforcement, then the dashboard.

## Checks run on Windows 11

| Check | Result |
|---|---|
| Backend build, Rust 1.101 (current stable) | **Fails** (`sqlx-postgres` 0.7.4) |
| Backend build, Rust 1.90 | Passes, with a future-incompatibility warning |
| Client build, default | **Fails** (`LNK1181: cannot open input file 'sqlite3.lib'`) |
| Client build with `--features rusqlite/bundled` | Passes |
| Dashboard production build | Passes |
| Dashboard lint | **Fails** (2 errors, `react-hooks/set-state-in-effect`) |
| Client frontend build | Passes |
| Client registers and uploads records to the database | Passes |
| Automated tests | None exist |
| CI | None |
| Process blocking | **Not tested**, to avoid force-closing apps on the test computer |
| Offline cache and reconnect | **Not tested**; findings come from reading the code |
| Docker image | **Not built** (Docker was not running); failure is predicted from dependency requirements |

## Feature status

| Feature | Status | Detail |
|---|---|---|
| Activity capture | Works | Foreground window, one sample per minute |
| Upload to server | Works | Server address hard-coded to `localhost:8080` |
| Offline cache | Partial | Can lose data or get stuck (see issues) |
| App blocking | Partial | Foreground only, up to about 1 minute late, matching is unreliable |
| Device identity | Placeholder | Every install is `machine-1`, "Employee Desktop 1" |
| Dashboard blocklist | Works | Add, list, delete; no edit or on/off switch |
| Dashboard activity view | Partial | Latest 200 rows, manual refresh, text filter |
| Employee management | Missing | No screen or API to list or name employees |
| Login, roles, companies | Missing | |
| Reports and analytics | Missing | |
| Client window | Placeholder | Still the default "Welcome to Tauri + React" template |
| Run at startup, tray, installer, updates | Missing | Closing the window stops monitoring |
| Deployment | Missing | Dockerfile does not build; no hosting set up |
