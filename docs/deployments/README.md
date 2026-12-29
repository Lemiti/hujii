# Deploying Hujii

| App | What it is | Recommended host | Guide |
|---|---|---|---|
| Backend | Rust (Axum) API | Render, Web Service | [backend.md](backend.md) |
| Dashboard | React (Vite) single-page app | Vercel | [react.md](react.md) |
| Agent | Tauri desktop app | Not hosted: you distribute an installer | [tauri.md](tauri.md) |
| Database | PostgreSQL | Neon (already set up for development) | covered in [backend.md](backend.md) |

Deploy in this order: **database, backend, dashboard, agent**. Each step needs the address from the one before.

## Before anything: push the code

Render and Vercel build from GitHub. Commit and push first, and check that no secret is included:

```powershell
git status                      # backend/.env must NOT be listed
git check-ignore backend/.env   # must print backend/.env
git add -A
git commit -m "Hujii v2: multi-tenant backend, dashboard and agent"
git push origin main
```

## Cost and plan rules to know

These change often. Confirm them on the provider's pricing page before quoting a client.

- **Vercel Hobby is for non-commercial use only** under Vercel's terms. A product sold to a client needs **Vercel Pro**.
- **Render Free** web services stop after about 15 minutes without traffic, take around a minute to wake, and **lose local files** on restart. Use a paid instance for real customers.
- Netlify allows commercial projects on its free plan, and Cloudflare is another option. Both are covered in [react.md](react.md).

A sensible starting setup: Render Starter (backend), Vercel Pro (dashboard), Neon (database), Cloudinary (screenshots).

## Before real employees are monitored

- [ ] Verify the Chapa and SantimPay webhook signatures. **Today anyone can call the webhook and mark a subscription as paid.**
- [ ] Add rate limiting to the login and enrollment endpoints (there is none).
- [ ] Have a lawyer review Terms, Privacy and EULA (the current text is a draft).
- [ ] Decide how long screenshots and activity are kept (nothing is deleted automatically yet).
- [ ] Sign the Windows installer.
