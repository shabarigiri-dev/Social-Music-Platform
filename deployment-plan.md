# $0 Cloud Deployment Plan — Social Music & Watch-Together Platform (`SoundSync`)

**Status:** Approved Architecture Preparation Complete — **STOPPED Prior to External Provisioning**  
**Monthly Budget Cap:** **\$0.00 / month** (zero paid tiers, zero payment methods)  
**Domain Strategy:** Free provider subdomains (`soundsync` / `soundsync.vercel.app` & `soundsync-api` / `soundsync-api.onrender.com`, or `soundsync-*` fallbacks if taken)

---

## 1. Selected Zero-Cost Hosting Architecture

```text
User Browser (HTTPS / WSS)
   │
   ├── Static React SPA ──────────────► Vercel Hobby ($0, preferred: soundsync.vercel.app)
   │                                       └── SPA fallback + security headers (frontend/vercel.json)
   │
   ├── REST API (/api/v1/*) ──────────► Render Free Web Service ($0, preferred: soundsync-api.onrender.com)
   │   & Socket.IO (/realtime)             ├── Single-node Node.js 22+ Express + Socket.IO
   │                                       ├── Cross-origin Refresh Cookie (SameSite=None; Secure)
   │                                       └── IEphemeralStore: memory adapter (bounded 10k entries)
   │
   ├── Relational Data (MySQL/TLS) ───► TiDB Cloud Starter ($0, no CC, port 4000 TLS)
   │                                       └── 5 GiB row storage + 50M Request Units/mo
   │
   └── Optional $0 Adapters (AD-004c)
       ├── Transactional Email ───────► console (default redacted logs) or Resend Free ($0, 3k/mo)
       └── Avatar / Cover Uploads ────► disabled (default HTTP 503 guard) or Cloudinary Free ($0, 25 credits)
```

---

## 2. Architecture & Baseline Compliance

- **Phase 1 & Phase 2 Baselines Preserved:** Modular Monolith `MOD-01`–`MOD-10` (`AD-003`), TypeScript (`AD-001`), Prisma `6.19.3` MySQL provider (`AD-004a`), single-region deployment (`AD-004d`).
- **Legal Compliance (`AD-004b`):** Synchronized playback stays limited to cleared `SAMPLE_CC` and `JAMENDO` catalog tracks; external commercial links (`YOUTUBE`, `VIMEO`, `SPOTIFY`) obey developer policy rules without backend downloading/proxying.
- **No Ephemeral Persistence Trap:** Render Free resets local disk on every 15-minute idle spin-down and redeploy. `render.yaml` explicitly configures `STORAGE_DRIVER=disabled` (until free external object storage like Cloudinary is connected) and `EMAIL_DRIVER=console` rather than saving permanent files or verification emails to Render's ephemeral filesystem.
