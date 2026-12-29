# Database hosting: Neon

**Status:** proposed, not yet switched. Development currently uses a local PostgreSQL.

## Recommendation

Use Neon. It is standard PostgreSQL, so the schema and queries should work unchanged and only `DATABASE_URL` changes. This has not been tried yet. The free plan suits development and a demo; budget for the paid plan in production.

Neon hosts only the database. The backend still needs its own host.

## Free plan limits (checked 2026-12-29)

| Limit | Value |
|---|---|
| Compute | 100 CU-hours per project per month (about 400 hours at 0.25 CU) |
| Storage | 1 GB per project |
| Scale to zero | After 5 idle minutes |
| Over the limit | Compute is suspended, or writes that add storage fail |

Paid "Launch" plan: $0.106 per CU-hour and $0.35 per GB-month, with no monthly minimum.

Sources: [Neon plans](https://neon.com/docs/introduction/plans), [connection pooling](https://neon.com/docs/connect/connection-pooling). Check them again before deciding, as prices change.

## What that means for Hujii

Agents upload every minute, so the database never goes idle while any computer is on.

| Usage | Compute per month at 0.25 CU | Free plan | Approximate paid compute cost |
|---|---|---|---|
| Office hours (10 h, 22 days) | about 55 CU-hours | Fits | about $6 |
| Computers on 24/7 | about 182 CU-hours | **Exceeded** | about $19 |

Storage estimate, assuming 50 employees, 8 hours a day, 22 days, and roughly 250 bytes per record with indexes: about 530,000 records or 130 MB a month, so 1 GB fills in roughly 8 months. Add a retention policy.

## Switching

1. Create a Neon project in the region closest to the backend host.
2. Copy the **direct** connection string (host without `-pooler`), with `sslmode=require`.
3. Put it in `backend/.env` as `DATABASE_URL`. Do not commit it or paste it into chat or documents.
4. Apply the schema:
   ```powershell
   psql "<connection string>" -f backend\migrations\20260726000000_init_schema.sql
   ```
5. Restart the backend and check that records arrive.

The backend keeps up to 10 connections, so the direct connection is enough to start with.

## Things to consider

- Employee activity data would be stored with a third party. Confirm the client accepts the provider and region.
- The first request after an idle period is slower while the database wakes.
