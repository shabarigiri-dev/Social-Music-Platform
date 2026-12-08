# Local Development Setup Guide (Windows)

## Prerequisites

- **Node.js `22+` / `26.x` LTS** (installed at `%LOCALAPPDATA%\Programs\nodejs`)
- **MySQL `8.4 LTS`** (`%LOCALAPPDATA%\Programs\mysql`, bound to `127.0.0.1:3306`, database `social_platform_dev`, user `social_dev_user@127.0.0.1`)
- PowerShell note: Always invoke `npm.cmd` and `npx.cmd` instead of `npm.ps1` if Windows ExecutionPolicy restricts `.ps1` scripts.

---

## Step 1 — Environment Files

1. Copy `backend/.env.example` to `backend/.env` and configure:
   - `DATABASE_URL` pointing to `mysql://social_dev_user:<password>@127.0.0.1:3306/social_platform_dev`
   - Random 48+ character secrets for `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, and `OAUTH_ENCRYPTION_KEY`
2. Ensure `frontend/.env` uses `/api/v1` (Vite proxies `/api`, `/realtime`, and `/uploads` directly to `http://localhost:4000`).

*(Never commit `.env` files or paste credentials into logs or documentation.)*

---

## Step 2 — Ensure Local MySQL Daemon Is Running

```powershell
$portOpen = (Get-NetTCPConnection -LocalPort 3306 -ErrorAction SilentlyContinue).Count -gt 0
if (-not $portOpen) {
  Start-Process "$env:LOCALAPPDATA\Programs\mysql\bin\mysqld.exe" `
    -ArgumentList "--defaults-file=`"$env:LOCALAPPDATA\Programs\mysql\my.ini`"" `
    -WindowStyle Hidden
}
```

---

## Step 3 — Install Dependencies, Migrate Database & Seed Catalog

```powershell
# Backend setup
cd backend
npm.cmd ci
npm.cmd run prisma:generate
npx.cmd prisma migrate deploy
npm.cmd run seed

# Frontend setup
cd ..\frontend
npm.cmd ci
```

---

## Step 4 — Start Development Servers

Open two terminals:

**Terminal 1 — Backend (`http://localhost:4000`):**
```powershell
cd backend
npm.cmd run dev
```

**Terminal 2 — Frontend (`http://localhost:5173`):**
```powershell
cd frontend
npm.cmd run dev
```

Visit `http://localhost:5173` in your browser.
During local development (`EMAIL_DRIVER=local`), account verification and password reset emails are written as JSON/text files into `backend/tmp-emails/`, and uploaded avatars/playlist covers are stored under `backend/uploads/`.
