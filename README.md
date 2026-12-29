<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="Design/brand/logo/hujii-logo-on-dark.svg">
  <img src="Design/brand/logo/hujii-logo.svg" alt="Hujii" width="320">
</picture>

### The day, in focus

Employee activity monitoring and app blocking for teams: a desktop agent, an API and a manager console.

![Rust](https://img.shields.io/badge/Rust-1.90-0F5F70?logo=rust&logoColor=white)
![Axum](https://img.shields.io/badge/Axum-0.7-0F5F70)
![Tauri](https://img.shields.io/badge/Tauri-2-0F5F70?logo=tauri&logoColor=white)
![React](https://img.shields.io/badge/React-19-0F5F70?logo=react&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Neon-0F5F70?logo=postgresql&logoColor=white)

[Features](#features) · [How it works](#how-it-works) · [Quick start](#quick-start) · [Deploy](docs/deployments/README.md) · [Test guide](docs/guide/testing.md)

</div>

---

<div align="center">
  <img src="Design/stitch-result/overview_company_console/screen.png" alt="Design mockup of the Hujii company overview" width="860">
  <br>
  <sub>Design mockup of the company overview, with sample data.</sub>
</div>

## Features

| | |
|---|---|
| **Activity** | The app and window title in front, sampled every 30 seconds |
| **Productivity** | Active and idle time, plus keystroke and click *counts* |
| **Screenshots** | Every 5 minutes, on demand, and when something is blocked |
| **Block rules** | Matching apps are force-closed within seconds; rules can be paused |
| **Offline queue** | App records wait on the computer and upload when the connection returns |
| **Companies** | Each company sees only its own people and data |
| **Reports** | Totals per person, with CSV export |
| **Platform admin** | List, suspend and reactivate companies |
| **Billing** | Checkout through Chapa and SantimPay (needs your own keys) |

### Built with consent in mind

- The agent collects nothing until the employee has read what is collected, ticked the box and entered an enrollment code.
- A tray icon stays visible while it runs.
- It counts keys and clicks. It never records which keys were pressed or where clicks landed.
- A suspended company collects and blocks nothing.

> [!IMPORTANT]
> Use Hujii only on computers you own or are authorised to manage, with the knowledge of the people using them, and check the employee monitoring laws where you operate.

## How it works

```mermaid
flowchart LR
    A["Desktop agent<br/>Tauri + Rust"] -- "activity, screenshots" --> B["API<br/>Rust + Axum"]
    B -- "block rules, commands" --> A
    D["Manager console<br/>React"] <--> B
    B <--> P[("PostgreSQL")]
    A -. "screenshots, when configured" .-> C["Cloudinary"]
```

| Folder | What is in it | Stack |
|---|---|---|
| [`backend/`](backend) | API, landing page, API reference, migrations | Rust, Axum, SQLx, PostgreSQL |
| [`client/`](client) | Desktop agent with setup screen and tray icon | Tauri 2, Rust, SQLite |
| [`dashboard/`](dashboard) | Company console and platform admin | React 19, TypeScript, Vite, Tailwind, shadcn/ui |
| [`Design/`](Design) | Brand kit and screen designs | SVG, PDF |
| [`docs/`](docs) | Deployment and testing guides | Markdown |

## Quick start

The commands are for Windows PowerShell.

**You need:** Node.js 22+, Rust via `rustup`, Visual Studio C++ build tools, WebView2 and an empty PostgreSQL database ([Neon](https://neon.tech) works well).

### 1. Backend

```powershell
rustup toolchain install 1.90.0
cd backend
Copy-Item .env.example .env   # set DATABASE_URL and JWT_SECRET
cargo +1.90.0 run --example migrate_empty   # creates the tables, once
cargo +1.90.0 run --locked
```

> [!NOTE]
> Use Rust **1.90**. Newer releases cannot compile the SQLx version in use.

For test accounts on a development database, run `cargo +1.90.0 run --example seed`. It prints the passwords once.

### 2. Manager console

```powershell
cd dashboard
npm ci
npm run dev
```

### 3. Desktop agent

```powershell
cd client
npm ci
npm run tauri dev
```

| Service | Address |
|---|---|
| Landing page | <http://localhost:8080> |
| API reference | <http://localhost:8080/docs> |
| Health check | <http://localhost:8080/health> |
| Manager console | <http://localhost:5173> |

To connect a computer: sign in to the console, open **People**, add a person, and type the code into the agent. A code works once and expires after 15 minutes.

> [!WARNING]
> Block rules force-close apps, and unsaved work is lost. A rule also matches window titles: in a browser, `youtube` closes just that tab, while a rule naming a program closes the whole program. Try rules on a test computer first.

## Configuration

| Variable | Purpose | Required |
|---|---|---|
| `DATABASE_URL` | PostgreSQL connection string | Yes |
| `JWT_SECRET` | Signs admin sessions; use a long random value | Yes |
| `PORT` | API port; `.env.example` uses 8080 | No |
| `PUBLIC_DASHBOARD_ORIGIN` | Console addresses allowed to call the API, comma-separated | In production |
| `CLOUDINARY_CLOUD_NAME`, `_API_KEY`, `_API_SECRET` | Screenshot storage; without them files are kept on the server's disk | No |
| `CHAPA_SECRET_KEY`, `SANTIMPAY_SECRET_KEY` | Payments; leave out if unused | No |
| `VITE_API_URL` | API address used by the console | In production |

## Project status

Hujii is in active development and has not yet run in production.

- The Docker image has not been test-built.
- Cloudinary uploads have not been tested end to end.
- The agent does not start by itself after a reboot.
- The Windows installer is unsigned, so Windows shows a warning.

## Documentation

- [Deployment](docs/deployments/README.md): backend, console and agent
- [Testing on two or three computers](docs/guide/testing.md)
- [Test accounts](docs/test-accounts.md)
- [Brand kit](Design/brand/README.md)
- [Earlier prototype notes](docs/README.md) (describe version 1)
