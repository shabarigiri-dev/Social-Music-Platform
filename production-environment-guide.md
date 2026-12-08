# Production Environment Configuration Guide (\$0 Stack)

> **Security Rule:** Keep secrets exclusively in provider dashboards (Vercel & Render Environment Variables). Never commit `.env.production` files or expose `DATABASE_URL` / JWT keys in frontend `VITE_*` variables.

---

## 1. Vercel Hobby (`frontend/`)

Configure in **Vercel Project -> Settings -> Environment Variables**:

| Variable | Example Value | Security / Notes |
| :--- | :--- | :--- |
| `VITE_API_BASE_URL` | `https://soundsync-api.onrender.com/api/v1` | Public HTTPS API URL pointing to actual Render service hostname (`soundsync-api` or alternate) |
| `VITE_SOCKET_URL` | `https://soundsync-api.onrender.com` | Explicit Socket.IO server origin (`vercel.json` does not proxy WS) |

Root Directory: `frontend` (auto-reads [frontend/vercel.json](file:///c:/Users/welcome/Desktop/Social-Music-Platform/frontend/vercel.json)).

---

## 2. Render Free Web Service (`backend/`)

Configure in **Render Service -> Environment** (matches [backend/.env.production.example](file:///c:/Users/welcome/Desktop/Social-Music-Platform/backend/.env.production.example) and [render.yaml](file:///c:/Users/welcome/Desktop/Social-Music-Platform/render.yaml)):

| Variable | Recommended Value | Notes |
| :--- | :--- | :--- |
| `NODE_ENV` | `production` | Enables `Secure` cookies, sanitizes 500 error stacks, enables `trust proxy` |
| `CORS_ORIGIN` | `https://soundsync.vercel.app` | Exact Vercel-assigned frontend origin (update immediately if Vercel assigns e.g. `https://soundsync-rooms.vercel.app`) |
| `COOKIE_SAME_SITE` | `none` | Mandatory for cross-origin refresh cookie exchange between `*.vercel.app` & `*.onrender.com` |
| `DATABASE_URL` | `mysql://USER:PASS@gateway01.<region>.prod.aws.tidbcloud.com:4000/social_platform_prod?sslaccept=strict&connection_limit=5&pool_timeout=15` | Enforce TLS (`sslaccept=strict`) & small connection pool for Render 512 MB RAM & TiDB idle limits |
| `EPHEMERAL_STORE_DRIVER` | `memory` | Single-node adapter for Render Free single instance |
| `EMAIL_DRIVER` | `console` (or `resend`) | `console` logs redacted metadata; set `resend` + `RESEND_API_KEY` + `EMAIL_FROM` for real mail |
| `STORAGE_DRIVER` | `disabled` (or `cloudinary`) | `disabled` prevents silent data loss on Render ephemeral disk; set `cloudinary` + keys for CDN uploads |
| `JWT_ACCESS_SECRET` | Random >= 48 chars | Generate via `openssl rand -base64 48` (or Render `generateValue`) |
| `JWT_REFRESH_SECRET` | Random >= 48 chars | Must differ from `JWT_ACCESS_SECRET` |
| `OAUTH_ENCRYPTION_KEY` | Random >= 48 chars | AES-256-GCM key for MFA/OAuth secrets |
| `ACCESS_TOKEN_TTL_SECONDS` | `900` | 15 minutes |
| `REFRESH_TOKEN_TTL_DAYS` | `14` | 14 days rolling family |
