# Setup and run (Windows)

## Requirements

- Node.js 22 or later
- Rust through `rustup`
- Visual Studio 2022 with the C++ build tools
- WebView2 runtime (included with Windows 11)
- PostgreSQL (local, or Neon: see [06-database-neon.md](06-database-neon.md))

## 1. Database

Create a database and apply the schema. The backend does not run migrations itself.

```powershell
psql -U postgres -c "CREATE DATABASE hujii_db"
psql -U postgres -d hujii_db -f backend\migrations\20260726000000_init_schema.sql
```

## 2. Backend (port 8080)

```powershell
rustup toolchain install 1.90.0
Copy-Item backend\.env.example backend\.env   # then set DATABASE_URL
cd backend
cargo +1.90.0 run --locked
```

`.env` is ignored by git. Without it the server listens on port 3000 and the client and dashboard cannot reach it.

The server listens on all network interfaces and has no login. If Windows Firewall asks, choose **Cancel** on a development machine.

Check: open <http://localhost:8080/api/v1/blocklist>. There is no page at `/`.

## 3. Dashboard (port 5173)

```powershell
cd dashboard
npm ci
npm run dev
```

Open <http://localhost:5173>.

## 4. Client (dev server on port 1420, plus a desktop window)

```powershell
cd client
npm ci
.\node_modules\.bin\tauri.cmd dev --features rusqlite/bundled
```

Do not use `npm run tauri dev -- --features ...` in PowerShell: the flag is dropped and the build fails.

The app is the desktop window. Port 1420 only serves its front end, and opening it in a browser gives a page whose Greet button does not work.

The local cache is at `%LOCALAPPDATA%\hujii\hujii_cache.db`.

## Warning before testing

The client records your window titles every minute, and **force-closes** the foreground app when it matches a blocklist pattern, which can lose unsaved work. While it runs on your own computer, add only patterns that you are sure match nothing important. Very short patterns such as `e` match almost everything. Test blocking in a virtual machine.

## Stopping

Press `Ctrl+C` in each terminal, or close the client window.
