# Environment Variables & Secrets Management Guide

Never commit real `.env` or `.env.production` files to Git. Always keep secrets exclusively in environment variables injected by your local `.env` or cloud platform secret manager.

---

## Backend Variables (`backend/.env` / `backend/.env.production`)

| Variable | Required | Default / Dev Example | Production Notes |
| :--- | :---: | :--- | :--- |
| `NODE_ENV` | Yes | `development` | Set to `production` (`Secure` cookies enabled) |
| `PORT` | No | `4000` | Container/platform bind port |
| `APP_ORIGIN` | Yes | `http://localhost:5173` | Canonical HTTPS frontend origin |
| `CORS_ORIGIN` | Yes | `http://localhost:5173` | Comma-separated allowed origins (never `*` with credentials) |
| `DATABASE_URL` | Yes | `mysql://...@127.0.0.1:3306/social_platform_dev` | Managed MySQL 8.4 connection string with TLS (`?sslaccept=strict` where supported) |
| `EPHEMERAL_STORE_DRIVER` | Yes | `memory` | Set to `redis` for production multi-instance sync/rate limits |
| `REDIS_URL` | If `redis` | — | Managed Redis / Upstash TLS URL (`rediss://...`) |
| `JWT_ACCESS_SECRET` | Yes | >= 32 chars random | Generate via `openssl rand -base64 48`; rotate carefully |
| `JWT_REFRESH_SECRET` | Yes | >= 32 chars random | Separate random secret from access secret |
| `ACCESS_TOKEN_TTL_MIN` | No | `15` | Recommended 15 minutes |
| `REFRESH_TOKEN_TTL_DAYS` | No | `30` | Recommended 14–30 days |
| `OAUTH_ENCRYPTION_KEY` | Yes | >= 32 chars random | Used for AES-256-GCM encryption of TOTP MFA & OAuth secrets |
| `EMAIL_DRIVER` | Yes | `local` | Use `smtp` or managed provider adapter (`AD-004c`) in production |
| `STORAGE_DRIVER` | Yes | `local` | Local filesystem (`uploads/`) or managed S3/R2 object storage adapter |
| `LOCAL_UPLOAD_DIR` | Yes | `./uploads` | Writable mount volume in containers |
| `JAMENDO_CLIENT_ID` | Optional | Empty | Enables live Creative Commons API track search |
| `SPOTIFY_CLIENT_ID` / `SECRET` | Optional | Empty | Policy-gated per `AD-004b` |
| `YOUTUBE_API_KEY` | Optional | Empty | Policy-gated per `AD-004b` |

---

## Frontend Variables (`frontend/.env` / build args)

> **Security Rule:** Vite embeds `VITE_*` variables into static client bundles. **Never place secrets, DB passwords, or private API keys in `VITE_*` variables.**

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `VITE_API_BASE_URL` | `/api/v1` | API prefix (proxied by Vite in dev and Nginx in Docker/production) |
| `VITE_SOCKET_URL` | Window origin | Explicit backend Socket.IO origin when frontend & backend use separate domains |
