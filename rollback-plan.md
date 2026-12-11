# Production Rollback & Incident Recovery Plan

---

## 1. Frontend Rollback (Render Static Site — `soundsync-rooms`)
1. Open Render Dashboard -> **soundsync-rooms** -> **Events / Deploys**.
2. Select the previous known-good deploy -> click **Rollback to this deploy** (or redeploy the prior healthy Git commit).
3. Verify `https://<static-host>/` and `/discover` return `200 OK` and point to the intended `VITE_API_BASE_URL`.

*(If using Vercel Hobby instead of Render Static Site, promote the previous known-good deployment under Vercel Dashboard -> Deployments.)*

## 2. Backend Rollback (Render Free Web Service — `soundsync-rooms-api`)
1. Open Render Dashboard -> **soundsync-rooms-api** -> **Events / Deploys**.
2. Click **Rollback to this deploy** (or redeploy the prior healthy Git commit).
3. Verify `/api/v1/health/live` and `/api/v1/health/ready` return `200 OK` (`database.status: "connected"`).

## 3. Database Rollback (TiDB Cloud Starter)
> **Rule:** Never run destructive `prisma migrate reset`, `DROP DATABASE`, or `TRUNCATE` in production.

- Always export a logical pre-release snapshot before applying schema changes:
  ```bash
  mysqldump -h <tidb-host> -P 4000 -u <cluster-prefix>.social_migrator -p --ssl-mode=REQUIRED \
    --single-transaction --set-gtid-purged=OFF social_platform_prod > pre_release.sql
  ```
- If a migration introduces a defect:
  1. Roll back Render backend to previous release.
  2. Apply an additive compensating migration (preferred) or restore `pre_release.sql` into a fresh schema and update `DATABASE_URL` cleanly.

## 4. Credential / Secret Compromise
1. Immediately rotate `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `OAUTH_ENCRYPTION_KEY`, or `DATABASE_URL` password in Render Dashboard / TiDB Cloud SQL Editor.
2. Rotating `JWT_REFRESH_SECRET` or running `UPDATE SessionToken SET revokedAt = NOW()` immediately terminates all active refresh sessions globally.
