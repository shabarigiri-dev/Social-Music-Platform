# Deployment Details — SoundSync (`v1.0.0-rc1`)

**Release Date:** December 7, 2026  
**Target Monthly Budget:** **\$0.00 / month** (Free Provider Subdomains Only)

---

## 1. Approved Architecture & Hosting Providers

| Tier | Selected Free Service | Preferred Target (Not Yet Active) | Status |
| :--- | :--- | :--- | :--- |
| **Frontend (React SPA)** | **Vercel Hobby** | `soundsync` (`https://soundsync.vercel.app`, or fallback e.g. `soundsync-rooms.vercel.app` if occupied) | Ready locally (`frontend/vercel.json`, build verified); awaiting external provisioning approval |
| **Backend & Real-Time (Node + Socket.IO)** | **Render Free Web Service** | `soundsync-api` (`https://soundsync-api.onrender.com`, or fallback e.g. `soundsync-rooms-api.onrender.com` if occupied) | Ready locally (`render.yaml` `plan: free`, `autoDeploy: false`); awaiting external provisioning approval |
| **Managed Database (MySQL-Compatible)** | **TiDB Cloud Starter** | Cloud TLS TCP (`port 4000`) | Schema & Prisma `6.19.3` statically verified compatible; awaiting external cluster creation |
| **Ephemeral State / Rate Limits** | Built-in Memory Adapter | Single Render instance | Verified locally; resets if Render sleeps |
| **Image Uploads (Optional)** | Disabled (default) or **Cloudinary Free** (`$0`) | CDN HTTPS URL | Ephemeral disk blocked safely unless Cloudinary keys are configured |
| **Email Delivery (Optional)** | Console logs (default) or **Resend Free** (`$0`) | HTTPS API (`3,000/mo`) | Safe default prevents stale files on Render's temporary disk |

---

## 2. Provider Terms & Eligibility Summary

- **Minimum Age:** Vercel, Render, and TiDB Cloud require users to be at least **16 years old** (users under 18 require parent/guardian consent where applicable).
- **Commercial Restriction:** **Vercel Hobby** is strictly for **personal, non-commercial use**. Commercial launches require upgrading to a paid tier.
- **No Paid Upgrades Enabled:** Configuration files (`render.yaml`, `frontend/vercel.json`) avoid paid instance types, paid databases, or paid add-ons.

---

## 3. Public URL Status

- **Public Frontend URL:** *Not yet provisioned (awaiting external deployment authorization).*
- **Public Backend URL:** *Not yet provisioned (awaiting external deployment authorization).*
- Full manual provisioning steps are documented in [deployment-runbook.md](../../deployment-runbook.md) and rollback steps in [rollback-plan.md](../../rollback-plan.md).
