# Local Prototype Test Report — SoundSync (`v1.0.0-rc1`)

**Report Date:** December 10, 2026  
**Baseline Release:** `v1.0.0-rc1` (unchanged; zero cloud deployments, purchases, or Git pushes performed)

---

## 1. Local Service URLs & Runtime Status

| Component | Status | Exact Local URL / Endpoint | Process Notes |
| :--- | :--- | :--- | :--- |
| **Frontend (Vite Dev Server)** | **RUNNING** | `http://localhost:5173/` | Started with `npm run dev` (`vite` v8.4.1); proxies `/api/*` and `/realtime` to backend |
| **Backend API (`Express 5`)** | **RUNNING** | `http://localhost:4000` (`/api/v1`) | Started with `npm run dev` (`tsx watch src/server.ts`) |
| **Backend Socket.IO** | **RUNNING** | `http://localhost:4000/realtime` | Namespace `/realtime`, transports `['websocket', 'polling']` |
| **Database (`MySQL 8.4.9`)** | **CONNECTED** | `127.0.0.1:3306` (`social_platform_dev`) | Configured in `backend/.env` as `mysql://social_dev_user:***@127.0.0.1:3306/social_platform_dev` |

### Environment & Database Checks
- **Node.js & npm:** Verified `node v26.14.0` and `npm 11.21.3`.
- **Prisma Validation (`npx prisma validate`):** **PASS** — `prisma/schema.prisma` is valid.
- **Prisma Migrations (`npx prisma migrate status`):** **PASS** — `1 migration found in prisma/migrations`, `Database schema is up to date!`. No database reset, drop, or recreation was performed.
- **Backend & Vite Terminal Logs:** Checked running task logs for both dev servers after testing — **zero uncaught exceptions or runtime terminal errors**.

---

## 2. Automated Browser vs. Live Dev-Server Verification

### Browser Automation (`chrome_devtools` Subagent)
- **Status:** **BLOCKED**
- **Observed Error:**
  `Could not connect to Chrome. Check if Chrome is running and remote debugging is enabled by going to chrome://inspect/#remote-debugging. Cause: Could not find DevToolsActivePort for chrome at C:\Users\welcome\AppData\Local\Google\Chrome\User Data\DevToolsActivePort (ENOENT)`
- **Impact:** Live Chrome DevTools rendering and client-side browser DevTools console inspection (`console.error` / `pageerror`) could not be collected automatically.
- **Recommended Fix:** Because Chrome is running on Windows without remote debugging active, either open **`http://localhost:5173/`** directly in your browser to inspect visually, or open `chrome://inspect/#remote-debugging` in Chrome to enable remote debugging and re-run the browser test.

### Live Local End-to-End Verification (Vite Proxy + Backend API + MySQL + Socket.IO)
Executed directly against the live running dev servers (`http://localhost:5173` and `http://localhost:4000`) backed by `social_platform_dev`: **21 / 21 checks PASSED**.

| Feature / Check | Status | Verified Result |
| :--- | :--- | :--- |
| Frontend HTML Serve | **PASS** | `GET http://localhost:5173/` -> `HTTP 200`, React `<div id="root">` & `/src/main.tsx` served |
| Direct Health & Readiness | **PASS** | `GET http://localhost:4000/api/v1/health/ready` -> `HTTP 200` (`database: connected`, `ephemeral: memory`) |
| Vite API Proxy (`/api/v1`) | **PASS** | `GET http://localhost:5173/api/v1/health/ready` -> `HTTP 200` |
| User Registration | **PASS** | `POST /api/v1/auth/register` (`qa_local_329044`, `tosAccepted: true`) -> `HTTP 201` |
| Login & Refresh Cookie | **PASS** | `POST /api/v1/auth/login` -> `HTTP 200`, JWT issued + `smp_refresh_token` HttpOnly cookie set |
| Session Token Refresh | **PASS** | `POST /api/v1/auth/refresh` (with `x-csrf-protection: 1` + cookie) -> `HTTP 200` |
| Profile Read & Edit | **PASS** | `GET` / `PATCH /api/v1/users/me/profile` -> updated bio persisted in `social_platform_dev` |
| Music Discovery & Search | **PASS** | `GET /api/v1/discover/trending` (5 featured, 9 trending) & `/search?q=Midnight` (2 matches) -> `HTTP 200` |
| Watch-Together URL Validation | **PASS** | `POST /api/v1/integrations/validate-media-url` (YouTube URL) -> `HTTP 200`, normalized `YOUTUBE` `mediaRef` |
| Playlists CRUD | **PASS** | Created playlist, added track, fetched `GET /api/v1/playlists/:id` (1 item), cleaned up via `DELETE` -> `PASS` |
| Listening Room Create & Join | **PASS** | `POST /api/v1/rooms` (`HTTP 201`) -> Socket.IO `room:join` joined as `HOST` |
| Socket.IO Handshake & Clock Sync | **PASS** | Connected to `http://localhost:4000/realtime` (`system:connected`); `sync:ping` -> `sync:pong` |
| Real-Time Room Chat | **PASS** | `chat:send` emitted & received broadcast `chat:message` (`messageType: TEXT`) |
| Synchronized Playback (`SAMPLE_CC`) | **PASS** | Queued & loaded `Big Buck Bunny (Open CC Film Clip)`; `sync:command` `PLAY` -> `sync:state` (`PLAYING`) |
| Watch-Together Sync Guard (`AD-004b`) | **PASS** | Queued YouTube item in room and verified `LOAD_ITEM` rejects server sync cleanly (`SYNC_ERROR`) per `AD-004b` (official embed iframe mode applies in UI) |

---

## 3. Notes & Next Steps

1. **Both dev servers and MySQL 8.4.9 remain running** so you can immediately open **`http://localhost:5173/`** in Chrome and test the live UI yourself.
2. When running local API tests directly, note that `POST /api/v1/auth/register` requires `tosAccepted: true`, login sets the `smp_refresh_token` HttpOnly cookie, and `POST /api/v1/auth/refresh` enforces `x-csrf-protection: 1` (the frontend API client in [client.ts](file:///c:/Users/welcome/Desktop/Social-Music-Platform/frontend/src/core/api/client.ts) sends this automatically).
3. Test cleanup: the temporary QA room and QA playlist created during live testing were deleted after verification; only the test account `@qa_local_329044` remains in `social_platform_dev`.
