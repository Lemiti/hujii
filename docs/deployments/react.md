# Dashboard (React + Vite): Vercel

The dashboard is in `dashboard/`. It is a static single-page app: `npm run build` produces `dist/`.

It needs one build-time variable:

| Name | Value |
|---|---|
| `VITE_API_URL` | the backend address, e.g. `https://hujii-backend.onrender.com` (no `/api/v1`, no trailing slash) |

The value is baked into the build, so **redeploy after changing it**. It is public: never put a secret in a `VITE_` variable.

## Vercel (recommended)

> Vercel's free Hobby plan is limited to non-commercial use. Use Pro for a client product.

1. **Add New → Project** and import the GitHub repository.
2. Set **Root Directory** to `dashboard`. The preset should show **Vite** (build `npm run build`, output `dist`).
3. Add `VITE_API_URL` under Environment Variables.
4. Deploy.
5. Copy the production address into the backend's `PUBLIC_DASHBOARD_ORIGIN` on Render and save, which redeploys the backend.

[vercel.json](../../dashboard/vercel.json) sends every path to `index.html`, so refreshing `/app/people` works.

## Render Static Site (one provider for everything)

1. **New → Static Site**, connect the repository.
2. Root Directory `dashboard`, Build Command `npm ci && npm run build`, Publish Directory `dist`.
3. Add `VITE_API_URL`.
4. Under **Redirects/Rewrites** add: Source `/*`, Destination `/index.html`, Action **Rewrite**.

## Netlify

Base directory `dashboard`, build `npm run build`, publish `dist`. Add `dashboard/public/_redirects` containing:

```
/*  /index.html  200
```

## Cloudflare

Cloudflare now steers new projects to Workers with static assets. Build with `npm run build`, then deploy `dist` with a `wrangler.jsonc` like:

```jsonc
{
  "name": "hujii-dashboard",
  "compatibility_date": "2026-12-01",
  "assets": { "directory": "./dist", "not_found_handling": "single-page-application" }
}
```

## Custom domain

Add the domain in the host's settings, follow its DNS instructions, then add the new address to `PUBLIC_DASHBOARD_ORIGIN` on the backend (comma-separated).

## Verify

- The landing page loads and a refresh on `/pricing` does not give 404.
- Sign in works. "Can't reach the Hujii server" means `VITE_API_URL` is wrong, the backend is asleep, or `PUBLIC_DASHBOARD_ORIGIN` does not match the dashboard's address exactly.
