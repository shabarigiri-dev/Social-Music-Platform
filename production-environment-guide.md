# Production Environment Configuration Guide (\$0 Stack)

> **Security Rule:** Keep secrets exclusively in Render Dashboard -> Environment. Never commit `.env` or `.env.production` files, and never place `DATABASE_URL`, JWT secrets, or API secrets in frontend `VITE_*` variables.

---

## 1. Render Static Site (`soundsync-rooms` -> `frontend/`)

Configured via [`render.yaml`](file:///c:/Users/welcome/Desktop/Social-Music-Platform/render.yaml) (`runtime: static`, `rootDir: frontend`, `staticPublishPath: dist`):

| Variable | Value / Source | Security / Notes |
| :--- | :--- | :--- |
| `NODE_VERSION` | `22` | Matches CI and `frontend/package.json` `engines.node` |
| `API_HOST` | `fromService` -> `soundsync-rooms-api` (`envVarKey: RENDER_EXTERNAL_HOSTNAME`) | Public backend hostname injected automatically by Render Blueprint |
| `VITE_API_BASE_URL` | `https://${API_CLEAN}/api/v1` (build-time) | Computed in `render.yaml` `buildCommand` from `API_HOST` |
| `VITE_SOCKET_URL` | `https://${API_CLEAN}` (build-time) | Explicit Socket.IO server origin (`wss://` over TLS) |

> **Manual Template Reference:** [`frontend/.env.production.example`](file:///c:/Users/welcome/Desktop/Social-Music-Platform/frontend/.env.production.example) documents the exact `VITE_*` keys if deploying manually outside a Blueprint.

---

## 2. Render Free Web Service (`soundsync-rooms-api` -> `backend/`)

Configure in **Render Dashboard -> `soundsync-rooms-api` -> Environment** (matches [`backend/.env.production.example`](file:///c:/Users/welcome/Desktop/Social-Music-Platform/backend/.env.production.example) and [`render.yaml`](file:///c:/Users/welcome/Desktop/Social-Music-Platform/render.yaml)):

| Variable | Value / Requirement | Notes |
| :--- | :--- | :--- |
| `NODE_VERSION` | `22` | Matches CI and `backend/package.json` `engines.node` |
| `NODE_ENV` | `production` | Enables `Secure` cookies, sanitizes 500 error stacks, enables `trust proxy` |
| `PORT` | Injected by Render (`10000`) | Do not hardcode in Render Dashboard; `env.ts` defaults to `4000` locally |
| `CORS_ORIGIN` | `https://soundsync-rooms.onrender.com` | Exact frontend origin (no trailing slash; update if Render assigns a different suffix) |
| `COOKIE_SAME_SITE` | `none` | Mandatory for cross-origin refresh cookies between `*.onrender.com` subdomains |
| `DATABASE_URL` | `mysql://<prefix>.social_prod_user:<PASSWORD>@<TIDB_HOST>:4000/social_platform_prod?sslaccept=strict&connection_limit=5&pool_timeout=15` | **DML-only runtime user** (`SELECT, INSERT, UPDATE, DELETE` only); never use `.root` |
| `EPHEMERAL_STORE_DRIVER` | `memory` | Single-node bounded adapter (`10,000` entries) for Render Free single instance |
| `EMAIL_DRIVER` | `console` *(or `resend`)* | `console` logs redacted metadata; note `requireVerifiedEmail` endpoints (room invites, friend requests) require real verification delivery via `resend` + `RESEND_API_KEY` + `EMAIL_FROM` |
| `STORAGE_DRIVER` | `disabled` *(or `cloudinary`)* | `disabled` returns HTTP `503` cleanly instead of losing files on Render ephemeral disk; set `cloudinary` + `CLOUDINARY_*` for `$0` CDN uploads |
| `JWT_ACCESS_SECRET` | Random >= 48 chars | `generateValue: true` in `render.yaml` |
| `JWT_REFRESH_SECRET` | Random >= 48 chars | `generateValue: true` in `render.yaml` (distinct from access secret) |
| `OAUTH_ENCRYPTION_KEY` | Random >= 48 chars | `generateValue: true` in `render.yaml` (AES-256-GCM key for MFA/OAuth secrets) |
| `ACCESS_TOKEN_TTL_SECONDS` | `900` | 15 minutes |
| `REFRESH_TOKEN_TTL_DAYS` | `14` | 14 days rolling family |
