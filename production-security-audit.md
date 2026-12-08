# Production Security Audit Report — \$0 Free-Tier Deployment

**Audit Date:** 2026-12-07  
**Scope:** Backend (`backend/src/**`), Frontend (`frontend/src/**`), Prisma schema/migrations, Environment templates, and Hosting adapters (`Vercel Hobby` + `Render Free` + `TiDB Cloud Starter`).

---

## 1. Security Control Verification Matrix

| Control Area | Implementation Verified | Free-Tier / Cross-Origin Hardening | Status |
| :--- | :--- | :--- | :---: |
| **Authentication & MFA** | Argon2id password hashes (`hashPassword`), JWT access tokens (`900s`), AES-256-GCM encrypted TOTP MFA secrets | `AUTH` verification/reset tokens stored as SHA-256 hashes; anti-enumeration 201 registration | **PASS** |
| **Authorization & RBAC** | `requireAuth`, `requireVerifiedEmail`, `requireRole('PLATFORM_MOD', 'PLATFORM_ADMIN')`, room host/co-host assertions | `403` verified on standard user access to `/moderation/reports` & `/admin/audit-logs`, plus Socket.IO `SYNC_ERROR` for listener transport commands | **PASS** |
| **Session & CSRF Hygiene** | `HttpOnly` refresh cookie (`smp_refresh_token`), rotation with token-family reuse revocation, mandatory `X-CSRF-Protection: 1` header on `/refresh` & `/logout` | Updated `getRefreshCookieOptions()` to `sameSite: 'none'; secure: true` in production (`COOKIE_SAME_SITE`) so cross-site `*.vercel.app` -> `*.onrender.com` refresh works while preserving matching attributes on `clearRefreshCookie` | **PASS** |
| **CORS & Reverse Proxy** | Explicit `CORS_ORIGIN` whitelist matching HTTP and Socket.IO; never `*` with `credentials: true` | Enabled `app.set('trust proxy', 1)` in production / `RENDER` environments so `express-rate-limit` & logs use real client IPs from `X-Forwarded-For` | **PASS** |
| **Helmet & Browser Headers** | `helmet()` (`crossOriginResourcePolicy: cross-origin`) on backend; `vercel.json` sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy`, and strict `Permissions-Policy` on Vercel CDN | Verified cleanly in `frontend/vercel.json` | **PASS** |
| **Rate Limiting** | Sliding windows via `authRateLimiter`, `searchRateLimiter`, `mutationRateLimiter`, plus chat burst (`5/5s`) & per-room slow mode | In-memory store resets if Render Free sleeps after 15m idle (known limitation documented) | **PASS WITH LIMITATIONS** |
| **SQL Injection Protection** | 100% parameterized Prisma ORM `6.19.3` queries (`SELECT 1` only raw literal check); no string-concatenated SQL | TiDB Cloud enforces `?sslaccept=strict` over TLS port `4000` | **PASS** |
| **File Upload Validation** | Magic-byte binary inspection (`PNG`, `JPEG`, `WebP` <= 2 MB) in `storageAdapter.ts` before disk or CDN upload | Configured `STORAGE_DRIVER=disabled` by default on Render Free (blocks uploads cleanly with `503` instead of silent ephemeral loss) with `$0` `cloudinary` adapter ready when credentials are supplied | **PASS** |
| **Env & Secret Isolation** | `.gitignore` excludes `.env*`; `frontend/.env.production.example` contains zero secrets / zero DB credentials | `backend/.env.production.example` and `render.yaml` use `sync: false` / `generateValue: true` | **PASS** |
| **DB Least Privilege** | `social_dev_user@127.0.0.1` scoped strictly to `social_platform_dev.*`; runbook scopes TiDB user to `social_platform_prod.*` | Verified locally; production user remains unprovisioned until approval | **PASS** |
| **Error Sanitization** | `centralErrorHandler` hides non-operational error details in `NODE_ENV=production`; `DatabaseBoundary.checkHealth` masks raw SQL errors | `stack` never serialized to HTTP responses (`api.integration.test.ts` verified) | **PASS** |
| **Socket.IO Authorization** | JWT verified during `/realtime` handshake; suspended/banned accounts rejected; server filters blocked sender messages | Validated by `realtime.test.ts` (`unauthenticated` rejected, `<script>` chat blocked) | **PASS** |
| **Dependency Audit** | Backend `npm.cmd audit --omit=dev`: 4 high transitive Prisma CLI advisories (`@prisma/config` -> `effect`/`deepmerge-ts`). Frontend: 3 high transitive `ws` advisories via `socket.io-client` | Zero critical advisories; runtime `ws` does not execute inside browser Vite bundle; documented without forcing breaking `socket.io-client@4.2` downgrade | **MONITORED** |

---

## 2. Detailed Production Dependency Advisory Investigation (`npm audit --omit=dev`)

| Side | Package Chain | Advisory / ID | Severity | Exposure & Remediation Decision |
| :--- | :--- | :--- | :---: | :--- |
| **Backend** | `prisma` (`6.19.3`) -> `@prisma/config` -> `deepmerge-ts` (`<8.0.0`) | Stack exhaustion on recursive object graphs (`GHSA-ggr8-5vv4-36mx`) | **High** | **CLI/Config Only:** Affects Prisma config CLI tooling (`npx prisma ...`), not Express/Socket.IO request handlers or `@prisma/client` runtime queries. Per ADR **`AD-004a`** (approved baseline Prisma `6.19.3`), upgrading to major Prisma `7.x`/`8.x` is deferred until dedicated baseline review. |
| **Backend** | `prisma` (`6.19.3`) -> `@prisma/config` -> `effect` (`<=3.22.0`) | ReDoS in `Schema.TemplateLiteral` compiled regex (`GHSA-7589-6fvf-x4pw`) | **High** | **CLI/Config Only:** Does not process untrusted user input at runtime; mitigated alongside Prisma baseline upgrade policy (`AD-004a`). |
| **Frontend** | `socket.io-client` (`4.8.4`) -> `engine.io-client` -> `ws` (`8.0.0–8.22.2`) | `ws` memory exhaustion DoS via unbounded automatic pong responses (`GHSA-37g9-w4hg-h9qr`) | **High** | **Not Exposed in Browser Bundle:** `ws` is used exclusively by `engine.io-client` inside Node.js environments; Vite's browser build uses native `window.WebSocket`. `npm audit fix --force` proposes downgrading `socket.io-client` to `4.2.0` (semver-major break with `socket.io@4.8.4` server), so it is intentionally rejected until upstream `engine.io-client` bumps `ws`. |
