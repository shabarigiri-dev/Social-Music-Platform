# Exact Setup Checklist & Production Runbook (\$0 Tier)

**Gate Rule:** Do not provision public services, modify production databases, or apply migrations until you have explicitly reviewed the deployment plan, verified `$0` free-tier limits, and approved execution. **Never upload local `social_platform_dev` data to production.**

---

## Pre-Deployment Eligibility Check
- Confirm account holder meets vendor age/terms requirements (**16+** across Render and TiDB Cloud; guardian permission if under 18).
- Confirm `.env` files, `backend/uploads/`, and `backend/tmp-emails/` remain untracked in Git.
- Verify CI (`master`), local tests, Prisma validation (`migration_lock.toml` + `migrate diff`), and production builds pass.

---

## Exact Setup Checklist

### Part A — TiDB Cloud Starter (`$0`, No Credit Card)
- [ ] **A1.** Sign in at TiDB Cloud (`tidbcloud.com`) and verify/create a **Starter** cluster (`$0`, single region per `AD-004d`).
- [ ] **A2.** Open **SQL Editor** and run [`docs/implementation/production-database-accounts.sql`](file:///c:/Users/welcome/Desktop/Social-Music-Platform/docs/implementation/production-database-accounts.sql) (replacing `<CLUSTER_PREFIX>` and choosing strong unique passwords) to ensure `social_platform_prod` (`utf8mb4`), `<CLUSTER_PREFIX>.social_prod_user` (DML-only), and `<CLUSTER_PREFIX>.social_migrator` (DML+DDL) exist.
- [ ] **A3.** Verify grants with `SHOW GRANTS FOR '<CLUSTER_PREFIX>.social_prod_user'@'%';` and `SHOW GRANTS FOR '<CLUSTER_PREFIX>.social_migrator'@'%';`.
- [ ] **A4.** Follow [`docs/implementation/production-migration-procedure.md`](file:///c:/Users/welcome/Desktop/Social-Music-Platform/docs/implementation/production-migration-procedure.md) using `social_migrator` in temporary shell memory to inspect `npx prisma migrate status` and apply pending migrations ONLY after explicit approval.
- [ ] **A5.** *(Optional CC Demo Catalog)* If approved, run `npm run seed` once against `social_migrator` to populate the 7 cleared Creative Commons demo items (`cc-001`..`cc-007`).

### Part B — Render Blueprint (`render.yaml`, `$0` Plans Only)
- [ ] **B1.** Sign in to Render (`dashboard.render.com`), click **New + -> Blueprint**, and connect `shabarigiri-dev/Social-Music-Platform` (`master`).
- [ ] **B2.** Verify both services use `$0` plans (`soundsync-rooms-api`: `plan: free`, `autoDeploy: false`, `startCommand: npm run start`, `healthCheckPath: /api/v1/health/live`; `soundsync-rooms`: `runtime: static`, `autoDeploy: false`, `staticPublishPath: dist`).
- [ ] **B3.** Supply `DATABASE_URL` in Render's masked `sync: false` prompt using the **DML-only runtime account**:
  `mysql://<CLUSTER_PREFIX>.social_prod_user:<RUNTIME_PASSWORD>@<TIDB_HOST>:4000/social_platform_prod?sslaccept=strict&connection_limit=5&pool_timeout=15`
- [ ] **B4.** Confirm `CORS_ORIGIN` on `soundsync-rooms-api` matches the exact assigned static site URL (`https://soundsync-rooms.onrender.com` or actual Render-assigned hostname, no trailing slash).
- [ ] **B5.** *(Optional `$0` Adapters)* To enable real email verification or image uploads, configure `EMAIL_DRIVER=resend` (`RESEND_API_KEY`, `EMAIL_FROM`) and/or `STORAGE_DRIVER=cloudinary` (`CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`) in Render Dashboard.

### Part C — Public Smoke Verification (Post-Approval)
- [ ] **C1.** Verify `GET https://<api-host>/api/v1/health/live` (`200`) and `GET https://<api-host>/api/v1/health/ready` (`200`, `database.status: "connected"`).
- [ ] **C2.** Open `https://<static-host>`, verify SPA deep-link routes (`/discover`, `/login`), security headers, and confirm the compiled JS bundle references `https://<api-host>` (zero `localhost`).
- [ ] **C3.** Verify auth registration/login/refresh cookies (`SameSite=None; Secure`), CORS preflight (`OPTIONS /api/v1/auth/refresh`), and Socket.IO `/realtime` sync & chat across browsers.
- [ ] **C4.** Clean up any temporary smoke test accounts/rooms created during verification.
