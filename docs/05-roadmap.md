# Roadmap to a live product

Proposed order. Adjust it once the client's requirements are confirmed. Codes refer to [04-issues-report.md](04-issues-report.md).

## Phase 1: stable foundation

- [ ] Pin the Rust toolchain, or upgrade to SQLx 0.8 (B1)
- [ ] Enable bundled SQLite in `client/src-tauri/Cargo.toml` (B2)
- [ ] Run migrations from the backend; align port and database defaults (B4, B5)
- [ ] Fix the Dockerfile with a multi-stage build (B3)
- [ ] Make server addresses configurable (C4)
- [ ] Move to Neon ([06-database-neon.md](06-database-neon.md))
- [ ] Add CI that builds all three parts

## Phase 2: security

- [ ] Manager login and protected dashboard endpoints (C1)
- [ ] Per-device enrolment with its own ID and secret (C1, C3)
- [ ] Restrict CORS to the dashboard address
- [ ] Pattern rules: minimum length, protected system processes, confirmation (C2)
- [ ] HTTPS only

## Phase 3: a reliable agent

- [ ] Retry registration; fix cache clearing; upload in batches (H1, H2, H3)
- [ ] Keep the last blocklist on disk (H4)
- [ ] Match on the executable file name (H5)
- [ ] Check more often and cover background processes (H6)
- [ ] Start with Windows, tray icon, resist casual closing (H7)
- [ ] Replace the template window with a status screen and monitoring notice
- [ ] Signed installer and updates
- [ ] Tests for blocking, caching and the API

## Phase 4: what the manager needs

- [ ] Employee list with names and online status
- [ ] Filtering by person and date, pagination, export
- [ ] Time-per-application reports
- [ ] Blocklist on/off switch and categories
- [ ] Data retention and deletion

## Questions for the client

1. How many computers, and which operating systems?
2. Is the goal monitoring, blocking, or both? Which matters more?
3. Must websites be blocked, or only applications? (Today only the active tab's title can match.)
4. Should rules be the same for everyone, or per person or team?
5. Should employees see that the agent is running? Which country's rules apply?
6. How long should activity be kept?
7. Who hosts it, and what monthly budget is acceptable?
8. One company only, or a product to sell to several?
9. What is the deadline, and what must the first release include?
