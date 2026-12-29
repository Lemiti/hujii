# Hujii: project documentation

Status as of **2026-12-29**, at commit `daf0ce2`.

Hujii is an employee activity monitoring and application blocking system. An agent on each employee computer reports the active window to a server, and a manager uses a web console to view activity and block applications.

**Short version:** the three parts run and pass data end to end on a developer machine. It is a working prototype, **not ready for real users**: there is no authentication, the client only talks to `localhost`, and every computer reports as the same device.

| Document | What it covers |
|---|---|
| [01-overview.md](01-overview.md) | Purpose, tech stack, architecture, data model, API |
| [02-current-state.md](02-current-state.md) | What works, what is partial, what is missing |
| [03-setup-and-run.md](03-setup-and-run.md) | How to run it on Windows, with the workarounds needed today |
| [04-issues-report.md](04-issues-report.md) | Bugs, security problems and build failures, by severity |
| [05-roadmap.md](05-roadmap.md) | Work needed to reach a live product, and questions for the client |
| [06-database-neon.md](06-database-neon.md) | Neon as the PostgreSQL host: recommendation, limits, switch steps |

## Keeping these current

The purpose and scope here are read from the code. The client's requirements are not recorded anywhere in the repository, so correct these documents as they become known, and update the status date when you do.

## Current guides (v2)

- [Deployment](deployments/README.md)
- [Testing on two or three computers](guide/testing.md)

The numbered documents above describe the earlier v1 prototype.
