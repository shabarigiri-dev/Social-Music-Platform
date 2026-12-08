# Production Rollback & Incident Recovery Plan

---

## 1. Frontend Rollback (Vercel Hobby)
1. Open Vercel Dashboard -> **Deployments**.
2. Select the previous known-good deployment -> click **Promote to Production** (instant atomic CDN pointer swap, < 10s).

## 2. Backend Rollback (Render Free Web Service)
1. Open Render Dashboard -> Service -> **Events / Deploys**.
2. Click **Rollback to this deploy** (or redeploy the prior healthy Git commit).
3. Verify `/api/v1/health/ready` returns `200 OK` (`database.status: "connected"`).

## 3. Database Rollback (TiDB Cloud Starter)
> **Rule:** Never run destructive `prisma migrate reset` in production.

- Always export a logical pre-release snapshot before applying schema changes:
  ```bash
  mysqldump -h <tidb-host> -P 4000 -u <user> -p --ssl-mode=REQUIRED \
    --single-transaction --set-gtid-purged=OFF social_platform_prod > pre_release.sql
  ```
- If a migration introduces a defect:
  1. Roll back Render backend to previous release.
  2. Apply an additive compensating migration (preferred) or restore `pre_release.sql` into a fresh schema and update `DATABASE_URL` cleanly.

## 4. Credential / Secret Compromise
1. Immediately rotate `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `OAUTH_ENCRYPTION_KEY`, or `DATABASE_URL` password in Render / TiDB dashboards.
2. Rotating `JWT_REFRESH_SECRET` or running `UPDATE SessionToken SET revokedAt = NOW()` immediately terminates all active refresh sessions globally.
