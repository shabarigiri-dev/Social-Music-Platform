# Production Deployment Guide — SoundSync Platform (`AD-004d` Single-Region MVP)

> **Deployment Approval Boundary:** Production artifacts (`Dockerfile`, `nginx.conf`, `docker-compose.prod.yml`, `.env.production.example`, CI pipeline) are prepared and ready. No paid cloud infrastructure, custom domains, public DNS records, or live cloud database migrations have been executed yet pending explicit user authorization.

---

## 1. Architecture Overview (Single-Region MVP)

Per approved ADR **`AD-004d`**, launch using a **single-region deployment** (`frontend` static SPA + `backend` Node.js/Express/Socket.IO API + `MySQL 8.4` + `Redis` for cross-node Socket.IO/rate limiting):

```text
Internet (HTTPS / WSS)
       │
       ▼
  CDN / Nginx Reverse Proxy (TLS termination)
   ├── /            ──► Static React SPA (`frontend/dist`)
   ├── /api/*       ──► Node.js Backend (`:4000`)
   ├── /realtime    ──► Socket.IO WebSocket Upgrade (`:4000`)
   └── /uploads/*   ──► Media Object Storage / Persistent Volume
                             │
                ┌────────────┴────────────┐
                ▼                         ▼
          MySQL 8.4 LTS              Redis 7+
```

---

## 2. Hosting & Cost Comparison (Free-Tier / Hobby vs Managed Production)

| Component | Free / Low-Cost Hobby Stack (\$0–\$10/mo) | Recommended Single-Region MVP (\$20–\$45/mo) |
| :--- | :--- | :--- |
| **Frontend SPA** | Cloudflare Pages / Vercel Hobby / Netlify Free (**\$0/mo**) | Cloudflare Pages (**\$0/mo**) or Docker Nginx on VPS |
| **Backend + Socket.IO** | Render Free (spins down after idle, cold-start breaks persistent WS) or Fly.io small VM (**\$0–\$5/mo**) | Railway / Render Starter Always-On (**\$7–\$15/mo**) or Hetzner/DO VPS (**\$6–\$12/mo**) |
| **MySQL `8.4 LTS`** | Aiven Free MySQL / Railway trial credits (**\$0/mo** limited storage) | Managed MySQL (DigitalOcean / Aiven / AWS RDS `db.t4g.micro`, **\$15–\$20/mo**) |
| **Redis (AD-002)** | Upstash Free tier (**\$0/mo**, 10k cmds/day) | Upstash Pay-As-You-Go or co-located Redis (**\$0–\$10/mo**) |
| **Object Storage & Email** | Local volume + SMTP Relay (Brevo/Resend free tier: **\$0/mo**) | Cloudflare R2 (10 GB free, **\$0/mo**) + Resend/SES (**\$0–\$1/mo**) |
| **Total Estimated Cost** | **\$0 – \$5 / month** *(with sleep/quota caveats)* | **\$22 – \$45 / month** *(always-on TLS WebSockets + automated DB backups)* |

*Note: Single-node Docker Compose (`docker-compose.prod.yml`) on a \$6–\$12/mo 2-vCPU / 4 GB RAM Linux VPS behind Cloudflare/Caddy TLS provides the most predictable WebSocket latency and predictable fixed billing for MVP.*

---

## 3. Containerized Production Deployment Steps (Docker Compose)

1. Copy `backend/.env.production.example` to `backend/.env.production` and fill strong secrets:
   - Generate secrets: `openssl rand -base64 48`
   - Set `APP_ORIGIN` and `CORS_ORIGIN` to `https://your-domain.example.com`
   - Set `EPHEMERAL_STORE_DRIVER=redis` and `REDIS_URL=redis://redis:6379`
2. Export `MYSQL_DATABASE`, `MYSQL_USER`, `MYSQL_PASSWORD`, and `MYSQL_ROOT_PASSWORD` in shell or root `.env`.
3. Build and launch stack:
   ```bash
   docker compose -f docker-compose.prod.yml up -d --build
   ```
   *(The backend container entrypoint runs `npx prisma migrate deploy` automatically before launching `node dist/server.js`.)*
4. Seed initial cleared Creative Commons catalog if starting from an empty DB:
   ```bash
   docker compose -f docker-compose.prod.yml exec backend node -e "require('tsx/cli')" prisma/seed.ts
   ```
   *(Or run `npm run seed` from a migration job.)*
5. Terminate HTTPS (TLS 1.2/1.3) in front of port `80` using Cloudflare Origin TLS, Caddy, or Traefik, preserving WebSocket `Upgrade` & `Connection` headers on `/realtime`.
6. Verify readiness:
   - `GET https://your-domain/api/v1/health/ready` returns `200 OK` (`database.status: "connected"`).
