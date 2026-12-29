# Backend: Render + Neon

The backend is a Rust service in `backend/`. It is built with the [Dockerfile](../../backend/Dockerfile) there.

> The Dockerfile has not been test-built yet. If the first Render build fails, the build log will show why.

## 1. Database (Neon)

For production, create a **separate Neon project** so test data never mixes with customer data. Choose a region near your Render region. The development database is in AWS `us-east-2`, which pairs with Render's **Ohio** region.

Copy the connection string from Neon.

### Create the tables

The server does **not** run migrations on start. Run them once from your computer:

```powershell
cd backend
$env:DATABASE_URL = "<production connection string>"
cargo +1.90 run --example migrate_empty
Remove-Item Env:DATABASE_URL
```

It refuses to run on a database that already has tables. That is deliberate: the v2 migration drops the old tables.

### Create your super-admin

Do **not** run `--example seed` in production: it creates test accounts. Instead, make a password hash:

```powershell
cargo +1.90 run --example hash_password -- "a-long-unique-password"
```

Then in Neon's SQL editor:

```sql
INSERT INTO super_admins (email, password_hash)
VALUES ('you@yourdomain.com', '<paste the hash>');
```

Company owners create their own accounts on the dashboard's sign-up page.

## 2. Cloudinary (screenshots)

Create a Cloudinary account and copy the cloud name, API key and API secret.

Without them, screenshots are written to the server's own disk. On Render that disk is **temporary**, so they disappear on every deploy or restart. The other option is a paid Render instance with a persistent disk mounted at `/app/uploads` (check the disk is writable after the first upload, because the service runs as a non-root user).

Cloudinary image links can be opened by anyone who has the link. If that is not acceptable for your client, use the persistent disk. The Cloudinary path has not been tested end to end yet.

## 3. Create the Render service

1. Render dashboard → **New** → **Web Service** → connect the GitHub repository.
2. Settings:

| Setting | Value |
|---|---|
| Root Directory | `backend` |
| Language / Runtime | Docker |
| Region | Ohio (match Neon) |
| Instance type | Starter or higher for real use |
| Health Check Path | `/health` |

3. Environment variables:

| Name | Value |
|---|---|
| `DATABASE_URL` | Neon connection string |
| `JWT_SECRET` | a new long random value (command below) |
| `PUBLIC_DASHBOARD_ORIGIN` | the dashboard address, e.g. `https://hujii.vercel.app`. Several can be listed, separated by commas |
| `CLOUDINARY_CLOUD_NAME` | from Cloudinary |
| `CLOUDINARY_API_KEY` | from Cloudinary |
| `CLOUDINARY_API_SECRET` | from Cloudinary |
| `CHAPA_SECRET_KEY` | only if you have one; otherwise leave the variable out |
| `SANTIMPAY_SECRET_KEY` | only if you have one; otherwise leave the variable out |

Do not set `PORT`: Render provides it and the server reads it.

A random secret:

```powershell
$b = New-Object byte[] 48; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); ($b | % { $_.ToString('x2') }) -join ''
```

4. Deploy. You get an address like `https://hujii-backend.onrender.com`.

## 4. Verify

- `https://<backend>/` shows the home page.
- `https://<backend>/docs` shows the API reference.
- Signing in with a wrong password returns "Email or password is incorrect", which proves the database is reachable.

## Things to know

- **Dashboard origins.** Only the exact addresses in `PUBLIC_DASHBOARD_ORIGIN` (comma-separated) may call the API from a browser. Add a preview or custom-domain address to the list if you need it.
- **Changing `JWT_SECRET`** signs everyone out. Enrolled computers are not affected.
- **Updating:** push to `main` and Render redeploys. A new database migration must be run by hand first.
- **Rolling back:** use Render's "Rollback" on an earlier deploy.
