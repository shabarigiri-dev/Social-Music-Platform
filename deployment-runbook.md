# Exact Manual Setup Checklist & Production Runbook (\$0 Tier)

**Gate Rule:** Do not execute any step below until you have explicitly reviewed costs (`$0`), provider age/eligibility terms (`16+`, personal non-commercial use on Vercel Hobby), and approved external deployment. **Never upload local `social_platform_dev` data to production.**

---

## Pre-Deployment Eligibility Check
- Confirm account holder meets vendor age requirements (**16+** across Vercel, Render, and TiDB Cloud; guardian permission if under 18).
- Confirm project usage complies with **Vercel Hobby** non-commercial personal terms.
- Ensure a clean Git remote (`GitHub` / `GitLab`) contains this repository (with `.env` and `uploads/` gitignored!).

---

## Exact Manual Checklist

### Part A — TiDB Cloud Starter (`$0`, No Credit Card)
- [ ] **A1.** Sign in at TiDB Cloud (`tidbcloud.com`) and click **Create Cluster -> Starter** (`$0`, select nearest single region per `AD-004d`).
- [ ] **A2.** Wait for cluster initialization, open **SQL Editor / Connect**, and create database `social_platform_prod` (`utf8mb4`).
- [ ] **A3.** Create a dedicated application user scoped only to `social_platform_prod.*`.
- [ ] **A4.** Copy the Prisma-formatted TLS TCP connection string (port `4000`) and append `?sslaccept=strict&connection_limit=5&pool_timeout=15`.

### Part B — Render Free Web Service (`$0`, Preferred Service Name: `soundsync-api`)
- [ ] **B1.** Sign in to Render (`dashboard.render.com`), click **New + -> Web Service** (or import [render.yaml](file:///c:/Users/welcome/Desktop/Social-Music-Platform/render.yaml), targeting service name `soundsync-api` -> `https://soundsync-api.onrender.com`). If `soundsync-api` is taken on Render, use `soundsync-rooms-api` (`https://soundsync-rooms-api.onrender.com`) or `soundsync-watch-api` and record the actual assigned URL.
- [ ] **B2.** Verify plan is explicitly **Free (`$0/month`)**, **Root Directory:** `backend`, **Build Command:** `npm ci && npx prisma generate && npm run build`, **Start Command:** `npx prisma migrate deploy && npm run start`, **Health Check Path:** `/api/v1/health/live`, **Auto-Deploy:** `Off` (or manual review).
- [ ] **B3.** Enter Environment Variables (never commit to Git):
  - `NODE_ENV=production`
  - `COOKIE_SAME_SITE=none`
  - `CORS_ORIGIN=https://soundsync.vercel.app` *(update immediately after Part C with the exact Vercel-assigned hostname!)*
  - `DATABASE_URL=<TiDB Starter TLS string from A4>`
  - `EPHEMERAL_STORE_DRIVER=memory`
  - `EMAIL_DRIVER=console` *(or `resend` + `RESEND_API_KEY` + `EMAIL_FROM` for `$0` email delivery)*
  - `STORAGE_DRIVER=disabled` *(or `cloudinary` + `CLOUDINARY_*` for `$0` CDN image uploads)*
  - Generate three distinct 48+ char secrets for `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `OAUTH_ENCRYPTION_KEY`.
- [ ] **B4.** Trigger deploy, verify `https://<actual-render-hostname>/api/v1/health/ready` returns `200 OK` (`database.status: "connected"`), and record the actual `*.onrender.com` URL.
- [ ] **B5.** *(Optional CC Demo Catalog)* Run `npm run seed` once against the production `DATABASE_URL` to populate the 7 cleared Creative Commons demo tracks (`cc-001`..`cc-007`).

### Part C — Vercel Hobby Frontend (`$0`, Preferred Project Name: `soundsync`)
- [ ] **C1.** Sign in to Vercel (`vercel.com`), click **Add New... -> Project** -> import repository, set project name `soundsync` (or `soundsync-rooms` / `soundsync-watch` / `soundsync-social` if `soundsync.vercel.app` is occupied), **Root Directory:** `frontend`, **Framework Preset:** `Vite`.
- [ ] **C2.** Confirm Hobby (`$0`) personal plan; ensure zero billing/Pro addons enabled.
- [ ] **C3.** Add Frontend Build Environment Variables using the actual Render hostname from B4:
  - `VITE_API_BASE_URL=https://soundsync-api.onrender.com/api/v1` *(or fallback `*.onrender.com` URL)*
  - `VITE_SOCKET_URL=https://soundsync-api.onrender.com` *(or fallback `*.onrender.com` URL)*
- [ ] **C4.** Deploy and record the actual assigned `https://<actual-vercel-hostname>.vercel.app` URL.

### Part D — Cross-Origin Lock & Public Smoke Verification
- [ ] **D1.** Return to Render -> Service Environment -> set `CORS_ORIGIN` to the exact `https://<actual-vercel-hostname>.vercel.app` from C4 (no trailing slash) and trigger a manual restart/redeploy.
- [ ] **D2.** Test real public URLs: open `https://<actual-vercel-hostname>.vercel.app`, test SPA deep-link refresh (`/discover`, `/login`), register/verify/login, refresh persistence (`SameSite=None; Secure`), room creation, Socket.IO `/realtime` clock sync & chat across two browsers.
- [ ] **D3.** Delete temporary smoke test accounts/rooms when done.
