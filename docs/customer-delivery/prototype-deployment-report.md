# Public Client Prototype Deployment Report — SoundSync (`v1.0.0-rc1`)

**Report Date:** December 8, 2026  
**Target Budget:** **\$0.00 / month** (Vercel Hobby + Render Free Web Service + TiDB Cloud Starter)  
**Current Deployment Status:** **BLOCKED / PENDING APPROVAL & CLOUD SIGN-IN** *(Zero external cloud resources or public URLs have been created yet.)*

---

## 1. Deployed URLs

- **Actual Frontend Prototype URL:** *Not yet deployed — awaiting deployment plan approval and Vercel sign-in (`vercel-plugin`).* *(Preferred target `soundsync.vercel.app` was previously observed returning HTTP 200 externally; fallback `soundsync-rooms.vercel.app`, `soundsync-watch.vercel.app`, or `soundsync-social.vercel.app` recommended at deploy time.)*
- **Actual Backend Health URL:** *Not yet deployed — awaiting deployment plan approval and Render/TiDB provisioning.* *(Preferred target `soundsync-api` -> `https://soundsync-api.onrender.com/api/v1/health/ready`; fallback `soundsync-rooms-api.onrender.com` recommended if occupied.)*

---

## 2. Final Prototype Deployment Plan (`$0` Tier)

| Layer | Provider (`$0` Plan) | Configuration Verified Locally | Pre-Deploy / Migration Plan |
| :--- | :--- | :--- | :--- |
| **Frontend SPA** | Vercel Hobby | `frontend/vercel.json` SPA rewrites & security headers; split Vite build (`v1.0.0-rc1` frozen) | Supply assigned Render URL in `VITE_API_BASE_URL` & `VITE_SOCKET_URL`; deploy `frontend/` after signing into Vercel plugin |
| **Backend & Socket.IO** | Render Free Web Service | `render.yaml` (`name: soundsync-api`, `plan: free`, `autoDeploy: false`, `trust proxy`, `COOKIE_SAME_SITE=none`, WS `pingInterval=25s`) | Supply exact `DATABASE_URL`, `CORS_ORIGIN`, `JWT_*`, `OAUTH_ENCRYPTION_KEY`; run `npx prisma migrate deploy && npm run start` |
| **Database** | TiDB Cloud Starter | Prisma `6.19.3` MySQL-compatible schema (`33` models, `55` FKs, `0` procs/triggers/views/`FULLTEXT`) | Create `social_platform_prod` (`utf8mb4`), scoped DB user (`social_platform_prod.*`), verify TLS connection (`?sslaccept=strict&connection_limit=5&pool_timeout=15`), export logical backup baseline before future schema changes, then run `migrate deploy` + optional CC `seed` |

**Local Database Preservation:** Local MySQL `8.4.9` (`social_platform_dev` on `127.0.0.1:3306`) remains intact and untouched. No local data will ever be uploaded to the cloud prototype database.

---

## 3. Feature Verification Scope

- **Verified Locally (`v1.0.0-rc1` Baseline):** Frontend (`typecheck` 0 errors, `lint` 0 errors, `5/5` tests passed, Vite production build verified with `0` leaked secrets) and Backend (`prisma validate` valid, `prisma migrate status` up to date on `social_platform_dev`, `typecheck` 0 errors, `lint` 0 errors, `13/13` integration/realtime/unit tests passed).
- **Live Public Client Verification (Pending Post-Deployment):**
  - Public HTTPS accessibility on assigned `*.vercel.app` URL from browser / external device
  - Backend `/api/v1/health` and `/api/v1/health/ready` (`database.status: "connected"`)
  - Cross-origin CORS + `SameSite=None; Secure` refresh cookies across `*.vercel.app` <-> `*.onrender.com`
  - End-to-end registration, login, playlist management, listening room creation/joining, live Socket.IO sync/chat, and supported CC/YouTube/Vimeo playback features

---

## 4. Known Prototype Limitations & Remaining Issues

1. **Render Free Inactivity Sleep:** Free Render web services spin down after **15 minutes** of inactivity (~30–60s cold start), which drops active Socket.IO rooms and resets in-memory state (`InMemoryEphemeralStore` room clocks, slow-mode cooldowns, and rate limits).
2. **Ephemeral Render Filesystem:** Custom avatar/playlist cover uploads (`STORAGE_DRIVER=disabled` returning HTTP `503`) and verification email sending (`EMAIL_DRIVER=console` logging redacted events) operate in safe preview mode until optional `$0` **Cloudinary** and **Resend** credentials are supplied.
3. **Database Quotas & Backups:** TiDB Cloud Starter provides `5 GiB` storage / `50M RUs/month` and recycles idle TCP connections (~340s AWS timeout / 30m limit); backups require manual/scheduled `mysqldump` exports.
4. **Media Policy (`AD-004b`):** Synchronized room playback supports cleared Creative Commons (`SAMPLE_CC`) and Jamendo (`JAMENDO`) tracks; YouTube/Vimeo links open via policy-compliant official embeds.
5. **Current External Blockers:** Pending user sign-in to `vercel-plugin`, Git commit/push of the repository to `https://github.com/shabarigiri-dev/Social-Music-Platform.git`, and creation/credentialing of TiDB Cloud Starter + Render Free services under an eligible **16+** account.
