# \$0 Cloud Deployment Plan — Social Music & Watch-Together Platform (`SoundSync`)

**Status:** Blueprint & Environment Configuration Prepared — **Pending Production Approval & Verification**  
**Monthly Budget Cap:** **\$0.00 / month** (free plans only; zero paid add-ons, zero custom domains)  
**Domain Strategy:** Render subdomains (`soundsync-rooms.onrender.com` & `soundsync-rooms-api.onrender.com`, or Render-assigned `*.onrender.com` equivalents)

---

## 1. Selected Zero-Cost Hosting Architecture

```text
User Browser (HTTPS / WSS)
   │
   ├── Static React SPA ──────────────► Render Static Site ($0, soundsync-rooms.onrender.com)
   │                                       └── SPA rewrite + security headers (render.yaml)
   │
   ├── REST API (/api/v1/*) ──────────► Render Free Web Service ($0, soundsync-rooms-api.onrender.com)
   │   & Socket.IO (/realtime)             ├── Single-node Node.js 22 Express + Socket.IO
   │                                       ├── Cross-origin Refresh Cookie (SameSite=None; Secure)
   │                                       └── IEphemeralStore: memory adapter (bounded 10k entries)
   │
   ├── Relational Data (MySQL/TLS) ───► TiDB Cloud Starter ($0, no CC, port 4000 TLS)
   │                                       ├── Runtime: <prefix>.social_prod_user (DML-only)
   │                                       └── Out-of-band Migrations: <prefix>.social_migrator (DML+DDL)
   │
   └── Optional $0 Adapters (AD-004c)
       ├── Transactional Email ───────► console (default redacted logs) or Resend Free ($0, 3k/mo)
       └── Avatar / Cover Uploads ────► disabled (default HTTP 503 guard) or Cloudinary Free ($0, 25 credits)
```

---

## 2. Architecture & Baseline Compliance

- **Phase 1 & Phase 2 Baselines Preserved:** Modular Monolith `MOD-01`–`MOD-10` (`AD-003`), TypeScript (`AD-001`), Prisma `6.19.3` MySQL provider (`AD-004a`), single-region deployment (`AD-004d`).
- **Least-Privilege DB Separation:** `render.yaml` sets `startCommand: npm run start` so the runtime service never requires DDL privileges (`CREATE`/`ALTER`/`DROP`), while approved migrations run out-of-band via `docs/implementation/production-migration-procedure.md` using `<prefix>.social_migrator`.
- **Legal Compliance (`AD-004b`):** Synchronized playback stays limited to cleared `SAMPLE_CC` and `JAMENDO` catalog tracks; external commercial links (`YOUTUBE`, `VIMEO`, `SPOTIFY`) obey developer policy rules without backend downloading/proxying.
- **No Ephemeral Persistence Trap:** Render Free resets local disk on every 15-minute idle spin-down and redeploy. `render.yaml` explicitly configures `STORAGE_DRIVER=disabled` (until free external object storage like Cloudinary is connected) and `EMAIL_DRIVER=console` rather than saving permanent files or verification emails to Render's ephemeral filesystem.
- **Optional Alternate Frontend Host:** `frontend/vercel.json` remains available if Vercel Hobby is ever chosen instead of Render Static Site; if used, update `CORS_ORIGIN` on `soundsync-rooms-api` to match that exact origin.
