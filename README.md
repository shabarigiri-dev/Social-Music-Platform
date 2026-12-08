# SoundSync — Social Music & Watch-Together Platform (`v1.0.0-rc1`)

An original full-stack social music and watch-together web application built with **React + TypeScript + Tailwind CSS**, **Node.js + Express + TypeScript**, **Socket.IO**, **Prisma ORM (`6.19.3`)**, and **MySQL `8.4 LTS`** following a **Modular Monolith (`MOD-01`–`MOD-10`)** architecture.

> **Legal & Provider Policy Compliance (`AD-004b`):** Synchronized room playback is explicitly scoped to cleared Creative Commons / Public Domain catalog media (`SAMPLE_CC`) and Jamendo (`JAMENDO`). External watch embeds (`YOUTUBE`, `VIMEO`) and commercial references (`SPOTIFY`) remain strictly gated by each provider's terms without audio/video downloading or proxy streaming.

---

## 1. Core Architecture (`MOD-01`–`MOD-10`)

| Module | Domain | Implemented Capabilities |
| :--- | :--- | :--- |
| **`MOD-01` Auth** | Identity & Security | Registration (anti-enumeration), email verification, Argon2id login, optional TOTP MFA (AES-256-GCM secrets), HTTP-only refresh rotation + `X-CSRF-Protection: 1`, session revocation, password/email change, JSON data export, account deletion, Legal pages |
| **`MOD-02` Profiles** | Profiles & Preferences | Profile editing, PNG/JPEG/WebP magic-byte avatar uploads (<= 2 MB), pinned featured playlist, visibility controls (`PUBLIC`, `FRIENDS_ONLY`, `PRIVATE`), theme/volume/accessibility preferences, playback history |
| **`MOD-03` Discovery** | Catalog & Search | Trending CC releases, genre-seeded recommendations, faceted search (`TRACK`, `VIDEO`, `ARTIST`, `PLAYLIST`), live public/friends rooms directories, clearable search history |
| **`MOD-04` Playback** | Media & Legal Policy | Persistent solo & room `<audio>` host, full player queue, provider policy inspection, official Watch-Together URL validator (`YOUTUBE`, `VIMEO`), listening logs |
| **`MOD-05` Playlists** | Curation & Covers | Create/edit/confirm-delete playlists, collaborative mode, cover art upload, inline filtering, track reordering, likes |
| **`MOD-06` Rooms** | Sync Rooms & Hosting | Public/Friends/Private rooms, passcodes & invite links, knock approvals, Host/Co-Host promotion & transfer, kick/ban, drift-corrected sync, reconnect auto-rejoin, 3-min Host disconnect grace timer |
| **`MOD-07` Chat** | Live Room Chat | Socket.IO `/realtime` messaging, replies, floating reactions, typing indicators, slow mode, mute/delete, XSS/profanity screening, server-side mutual block filtering |
| **`MOD-08` Social** | Friends & Safety | User discovery, friend requests, live room presence, activity feed, mutual block privacy boundary |
| **`MOD-09` Notifications** | Alerts & Prefs | Real-time Socket.IO `notif:new` inbox, read tracking, category notification preferences |
| **`MOD-10` Moderation** | Trust & Safety | Abuse reports (`USER`, `ROOM`, `CHAT_MESSAGE`, `PLAYLIST`), RBAC moderation dashboard (`PLATFORM_MOD`, `PLATFORM_ADMIN`), append-only audit logs |

---

## 2. Repository Structure

```text
Social-Music-Platform/
├── backend/                     # Node.js 26 + Express 5 + Socket.IO + Prisma API
│   ├── prisma/                  # schema.prisma (33 models), SQL migration, CC seed.ts
│   ├── src/                     # config, common, integrations, modules MOD-01..MOD-10, openapi, realtime
│   ├── tests/                   # api.integration.test.ts, realtime.test.ts, adapters.unit.test.ts
│   ├── .env.example             # Local env template (placeholders only)
│   └── .env.production.example  # Render + TiDB Starter production env template (placeholders only)
├── frontend/                    # React 19 + TypeScript 5.8 + Vite 8 + Tailwind CSS 4 SPA
│   ├── src/                     # core (API client, stores, socket), features (auth..moderation), shared shell
│   ├── vercel.json              # Vercel Hobby SPA rewrites + browser security headers
│   ├── nginx.conf               # Docker static SPA + /api, /realtime, /uploads reverse proxy
│   ├── .env.example             # Local frontend env template
│   └── .env.production.example  # Vercel build env template
├── docs/
│   ├── requirements/            # Approved Phase 1 specifications (immutable baseline)
│   ├── architecture/            # Approved Phase 2 ADRs & system specs (immutable baseline)
│   ├── implementation/          # Technical guides (API, DB, Setup, Env, Testing, Backup)
│   └── customer-delivery/       # 10 non-technical customer handover guides (v1.0.0-rc1)
├── .github/workflows/ci.yml     # Automated CI verification (no auto-deploy)
├── render.yaml                  # Render Free Web Service blueprint (plan: free, autoDeploy: false)
└── docker-compose.prod.yml      # Optional containerized single-region stack
```

---

## 3. Prerequisites & Installation

- **Node.js `22+` / `26.x` LTS** (on Windows with restricted `.ps1` execution policy, invoke `npm.cmd` and `npx.cmd`)
- **MySQL `8.4 LTS`** (`utf8mb4` / `utf8mb4_unicode_ci`, database `social_platform_dev` and least-privilege user `social_dev_user@127.0.0.1`)

```powershell
# Install backend & frontend dependencies
cd backend
npm.cmd ci
cd ..\frontend
npm.cmd ci
```

---

## 4. Environment & Configuration

1. Copy [backend/.env.example](backend/.env.example) to git-ignored `backend/.env` and set your local `DATABASE_URL` and three independent 32+ char random secrets (`JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `OAUTH_ENCRYPTION_KEY`).
2. Copy [frontend/.env.example](frontend/.env.example) to `frontend/.env` (`VITE_API_BASE_URL=/api/v1` proxies `/api`, `/realtime`, and `/uploads` through Vite).
3. Never commit `.env` files, real passwords, or place backend secrets inside `VITE_*` variables. See [environment-guide.md](docs/implementation/environment-guide.md) and [production-environment-guide.md](production-environment-guide.md).

---

## 5. Database Setup & Running Locally

```powershell
# 1. Generate Prisma Client, verify/apply SQL migrations, and seed 7 CC demo tracks
cd backend
npm.cmd run prisma:generate
npx.cmd prisma migrate deploy
npm.cmd run seed

# 2. Start Backend API & Socket.IO server (http://localhost:4000)
npm.cmd run dev

# 3. Start Frontend dev server (http://localhost:5173) in a second terminal
cd ..\frontend
npm.cmd run dev
```

Interactive OpenAPI docs: `http://localhost:4000/api/v1/docs` (spec at `/api/v1/openapi.json`).

---

## 6. Testing & Verification

```powershell
# Backend (requires local MySQL listening on 127.0.0.1:3306)
cd backend
npx.cmd prisma validate
npx.cmd prisma migrate status
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build

# Frontend
cd ..\frontend
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
```

---

## 7. Deployment Instructions (`$0` Free Tier or Docker)

- **Free Cloud Tier (`$0/month`):** Configured for **Vercel Hobby** (`frontend/vercel.json`) + **Render Free Web Service** (`render.yaml`, `plan: free`, `autoDeploy: false`) + **TiDB Cloud Starter** (MySQL-compatible TLS). Full eligibility checks, environment templates, manual checklist, and rollback plans are in [deployment-runbook.md](deployment-runbook.md), [deployment-readiness-report.md](deployment-readiness-report.md), and [rollback-plan.md](rollback-plan.md).
- **Customer Handover Package:** All 10 end-user, admin, troubleshooting, security, and release documents live in [`docs/customer-delivery/`](docs/customer-delivery/FINAL-HANDOVER.md).
- **Container Stack:** See [production-deployment-guide.md](docs/implementation/production-deployment-guide.md) and [docker-compose.prod.yml](docker-compose.prod.yml).
