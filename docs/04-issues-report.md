# Issues report

Evidence: **Tested** means reproduced on 2026-12-29. **Code** means found by reading the source.

## Critical: must fix before any real use

| # | Problem | Impact | Where | Evidence |
|---|---|---|---|---|
| C1 | No authentication on any endpoint; CORS allows any origin | Anyone who can reach the server can read all employee activity and change the blocklist | `backend/src/main.rs` | Tested (read without credentials) |
| C2 | No limits on blocklist patterns, matched as substrings | One bad or malicious pattern force-closes apps, including system processes, on every computer | `handlers.rs`, `client/src-tauri/src/lib.rs` | Code |
| C3 | Device ID and name are hard-coded | All computers merge into one record | `lib.rs` | Tested |
| C4 | Server address hard-coded to `http://localhost:8080` | Cannot work beyond one computer; traffic is unencrypted | `lib.rs`, `dashboard/src/api.ts` | Code |

C1 and C2 together mean an outsider could disrupt every employee computer.

## High: data loss and broken features

| # | Problem | Impact | Evidence |
|---|---|---|---|
| H1 | Heartbeat is sent only at startup; records from an unregistered device are rejected with HTTP 500 | If the computer starts offline, nothing uploads until the app restarts | Tested (server side) |
| H2 | After a successful live upload the whole cache is cleared, even if the cache upload just failed | Offline records are lost | Code |
| H3 | The cache is uploaded as one batch; the server rejects bodies over 2 MB (HTTP 413) | A large backlog can never upload | Tested (20,000 rows) |
| H4 | A failed blocklist download replaces the list with an empty one, and it is not saved to disk | Going offline turns blocking off | Code |
| H5 | On Windows the app name is the program's description (for example "Google Chrome"), not the file name | A pattern like `chrome.exe` never matches | Code (`active-win-pos-rs`) |
| H6 | Only the foreground window is checked, once a minute | Blocked apps can be used in the background or between checks | Code |
| H7 | Any user can close the client window, and it does not start with Windows | Monitoring is trivially avoided | Code |

## Build and deployment

| # | Problem | Evidence |
|---|---|---|
| B1 | Backend does not compile on Rust 1.101 (`sqlx` 0.7.4); no toolchain is pinned | Tested |
| B2 | Client does not link on Windows without bundled SQLite | Tested |
| B3 | `backend/Dockerfile` uses `rust:1.80`, but locked dependencies need up to 1.88. It must also be built from the repository root | Code and dependency metadata; image not built |
| B4 | Default port is 3000 and default database `hujii`, while clients use 8080 and `.env.example` uses `hujii_db` | Code |
| B5 | Migrations are not run automatically | Tested |

## Dependencies (`npm audit`)

| Project | Total | Critical / high / moderate | Ships in production build |
|---|---|---|---|
| dashboard | 17 | 2 / 5 / 10 | 4 reported as non-dev (includes `axios` and `follow-redirects`; `vite` is listed there too) |
| client | 4 | 1 / 2 / 1 | Mostly build tooling |

The critical `vite` advisories concern the development server. Run `npm audit fix` and retest. Rust dependencies were not audited.

## Smaller items

- The dashboard "Live" and backend status dots are always green, even when the server is down.
- Adding a pattern that already exists shows it twice until refresh.
- The dashboard expects a JSON error message, but the server sends plain text.
- Delete has no confirmation and the button only appears on hover.
- Dashboard lint fails with 2 errors.
- The window title, app name (`client`), identifier (`com.imel.client`) and author (`you`) are template values.
- The root `README.md` is two lines.

## Legal and privacy

Window titles can contain email subjects, document names, and banking or health details. Many places require employees to be told about monitoring, or to consent, and limit how long data is kept. The product has no notice, consent record, retention limit or deletion feature. The client should confirm which rules apply to them before rollout.
