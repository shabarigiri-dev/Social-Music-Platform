# Cloud Deployment Readiness Report (\$0 Free-Tier Stack)

**Project:** Social Music & Watch-Together Platform (`SoundSync`)  
**Target Stack:** Vercel Hobby (`*.vercel.app`) + Render Free Web Service (`*.onrender.com`) + TiDB Cloud Starter  
**Target Monthly Spend:** **\$0.00 / month** (free provider subdomains only; zero credit cards or paid upgrades)  
**Phase 6 Gate Status:** **READY FOR MANUAL CLOUD PROVISIONING — STOPPED PENDING EXPLICIT USER APPROVAL**

---

## 1. Phase 1 & Phase 2 Completion Highlights

Audited all functional requirements (`docs/requirements/functional-requirements.md`) and system architecture (`docs/architecture/`) across `MOD-01`–`MOD-10` and resolved these remaining implementation gaps cleanly:
1. **Synchronized Room Audio Playback (`MediaPlayerHost.tsx` + `RoomsPages.tsx`):** Fixed an audio guard that skipped HTML5 `<audio>` loading/seeking while in a room, and added a 2.5-second periodic drift-correction loop (`> 1500ms` threshold) + interactive autoplay-unlock button (`FR-ROOM-005`, `FR-ROOM-006`).
2. **Official Watch-Together Embeds (`RoomsPages.tsx`):** Added dedicated `<iframe>` rendering for server-validated `YOUTUBE` and `VIMEO` links with explicit `AD-004b` developer-policy notices (`FR-PLAY-004`).
3. **Playlist Filtering, Edit, Confirm-Delete & Push-to-Room (`PlaylistsPages.tsx`, `RoomsPages.tsx`):** Added inline playlist filter (`FR-PLST-005`), inline metadata editing + confirmation on delete (`FR-PLST-002`), and direct "Push Playlist" to active room queues (`FR-PLST-008`).
4. **Profile Pins & In-Room Moderation Reporting (`SocialPages.tsx`, `RoomsPages.tsx`):** Wired featured playlist pinning (`PUT /users/me/pins`, `FR-PROF-003`) plus Report Room and Report Chat Message actions (`FR-MODR-001`).

---

## 2. Component Readiness Summary

| Component | Target Provider (\$0) | Readiness Status | Key Notes & Limitations |
| :--- | :--- | :---: | :--- |
| **Frontend SPA** | Vercel Hobby (`*.vercel.app`) | **READY** | `vercel.json` SPA rewrites & security headers validated; Vite split chunks build cleanly; zero secrets in `frontend/dist/`. **Rule:** Personal, non-commercial use only on Hobby tier. |
| **Backend & Socket.IO** | Render Free (`*.onrender.com`) | **READY WITH LIMITATIONS** | `render.yaml` (`plan: free`, `autoDeploy: false`), `trust proxy`, `SameSite=None; Secure` cookies, WS heartbeat tuning. **Limitations:** 512 MB RAM, 0.1 CPU, spins down after 15 min idle (~30–60s cold start), ephemeral filesystem. |
| **Managed Database** | TiDB Cloud Starter | **READY WITH LIMITATIONS** | Prisma `provider = "mysql"` (`6.19.3`), 33 models, 55 FKs, 0 triggers/views/`FULLTEXT`/stored-procs verified compatible over TLS (`?sslaccept=strict&connection_limit=5`). **Limitations:** 5 GiB storage, 50M RUs/mo quota, ~340s AWS idle connection drop, manual `mysqldump` backups needed. *(Live TiDB connection untested until provisioned.)* |
| **Ephemeral Store** | Built-in `InMemoryEphemeralStore` | **READY WITH LIMITATIONS** | Bounded 10k-entry memory cache + expiry sweep for single-node Render Free; resets room sync & rate-limit windows on Render sleep/restart. |
| **File Storage** | `Disabled` (default) or Cloudinary Free (\$0) | **READY WITH LIMITATIONS** | Default `STORAGE_DRIVER=disabled` safely returns HTTP `503` instead of silent data loss on Render's ephemeral disk; swap to `cloudinary` (\$0, no card) for persistent avatar/cover uploads. |
| **Email Delivery** | `Console` (default) or Resend Free (\$0) | **READY WITH LIMITATIONS** | Default `EMAIL_DRIVER=console` logs redacted events; swap to `resend` (\$0, 3k emails/mo, no card) for live registration/reset emails. |

---

## 3. Verified Test, Build & Security Results (Executed After Final Code Edit)

- **Frontend (`frontend/`):** `typecheck` (`0` errors), `lint` (`0` errors), Vitest `src/App.test.tsx` (**5/5 passed**), Vite build (`1.04s`; `dist/assets/index-*.js` `181.54 kB`, split vendor chunks), and **0** leaked secrets inside `frontend/dist/`.
- **Backend (`backend/`):** `prisma validate` (valid), `prisma migrate status` (`Database schema is up to date!` on local MySQL `8.4.9`), `typecheck` (`0` errors), `lint` (`0` errors), Vitest (**3 files, 13/13 passed**: `7` API/security integration, `2` Socket.IO realtime sync/security, `4` adapter/screening/provider unit checks), `tsc` build (`0` errors), and live HTTP checks returning `200` on `/api/v1/health` and `/api/v1/health/ready`.

---

## 4. Provider Eligibility & Account Requirements (Reviewed via Vendor Terms)

- **Vercel:** Minimum age **16+** (under 18 requires guardian consent where applicable); Hobby plan is restricted to **personal, non-commercial** projects only; no credit card required.
- **Render:** Minimum age **16+**; Free Web Service (750 free instance hrs/mo) permits non-paid evaluation/hobby deployment without commercial ban, requires no credit card for standard Hobby signup.
- **TiDB Cloud Starter:** Minimum age **16+** / legal capacity (under 18 requires guardian permission); up to 5 free Starter clusters per org without credit card.

> **Important Note:** Live public URLs (`*.vercel.app`, `*.onrender.com`) have **NOT** been deployed or end-to-end tested yet because external account creation and deployment remain stopped pending your explicit approval.
