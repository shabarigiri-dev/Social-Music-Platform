# Phase 2 Error Detection & Recovery Report

**Report ID:** `ARCH-RECOV-P2-001`  
**Date:** 2026-12-06  
**Scope:** Independent Inspection, Root Cause Analysis, Correction, and Validation of Phase 2 Architecture (`docs/architecture/`)  
**Status:** Recovery Complete — Validation Checks Passed (Pending User Approval for Phase 3)

---

## 1. Inspection Summary

An independent full-directory inspection of `docs/requirements/`, `docs/architecture/`, `.agents/rules/rules instruct`, and `progress.md` confirmed:
- All 6 required Phase 2 deliverables and the Phase 2 audit report exist inside `docs/architecture/` and are non-empty.
- Approved Phase 1 documents in `docs/requirements/` (`81 FR`, `44 NFR`, `6 ROLE`, `10 MOD`, `15 ASM`, `16 CLQ`) remain unmodified and intact.
- Zero prohibited source code (`.js`, `.jsx`, `.ts`, `.tsx`), SQL files (`.sql`), or dependency manifests/installations (`package.json`, `node_modules`) exist.
- **11 verifiable Phase 2 architectural defects** (**0 Critical**, **6 Major**, **5 Minor**) were detected across the Phase 2 documents prior to recovery.

---

## 2. Errors Identified, Classification & Root Cause Analysis

### Critical Issues
*None identified.* Core client-server separation, legal zero-media-hosting boundary (`TC-001`, `NFR-COMP-001`), MySQL + Redis data split, and Socket.IO sync engine design were structurally sound.

---

### Major Issues

#### `P2-ERR-01` — Missing Complete Phase 1 Requirement-to-Architecture Traceability Matrix
- **Classification:** **MAJOR**
- **Affected Document(s):** `docs/architecture/architecture.md` (and traceability across `docs/architecture/`)
- **Issue:** Cross-checking all 81 FRs and 44 NFRs revealed **33 FRs** (e.g., `FR-AUTH-002`, `005`, `007`, `008`, `010`–`012`, `FR-PLAY-004`, `005`, `FR-ROOM-003`, `004`, `FR-CHAT-002`, `FR-SOC-001`, `FR-NOTIF-001`–`003`) and **6 NFRs** (`NFR-PERF-005`, `NFR-AVAIL-001`, `NFR-PRIV-004`, `NFR-PRIV-005`, `NFR-USAB-005`, `NFR-PORT-001`) were not explicitly cited anywhere in Phase 2 documentation.
- **Root Cause:** Phase 2 documents cited representative FR/NFR examples inline instead of maintaining a complete module-and-category traceability matrix covering the entire Phase 1 baseline.
- **Safest Correction Applied:** Added Section 6 (*Phase 1 Requirement-to-Architecture Traceability Matrix*) in `docs/architecture/architecture.md`, explicitly mapping `FR-AUTH-001`–`FR-MODR-005` (`MOD-01`–`MOD-10`) and all `NFR-*` categories (`NFR-PERF-*` through `NFR-MAINT-*`) to concrete frontend/backend architectural components.

#### `P2-ERR-02` — Missing API Endpoints for Core Phase 1 Flows
- **Classification:** **MAJOR**
- **Affected Document(s):** `docs/architecture/backend-architecture.md` (Section 2.2), `docs/architecture/frontend-architecture.md` (Section 3.1)
- **Issue:** Five required capabilities from Phase 1 lacked corresponding REST endpoints in `backend-architecture.md` Section 2.2:
  1. Shareable room invite-code lookup (`FR-ROOM-003`, `FR-SOC-007`).
  2. Direct user-to-user room invitations (`FR-SOC-005`).
  3. Custom playlist cover image upload (`FR-PLST-001`, `EXT-006`).
  4. Profile pinned tracks/playlists management (`FR-PROF-003`).
  5. Moderator early suspension lift (`FR-MODR-003`), plus placeholder boundary for `FR-CHAT-008` (`/api/v1/dm`).
- **Root Cause:** Route table synthesis summarized major CRUD verbs without verifying 1-to-1 coverage against every secondary action added during Phase 1 audit refinement (`AUD-04`–`AUD-12`).
- **Safest Correction Applied:** Added `GET /by-code/:code` and `POST /:roomId/invitations` (`/api/v1/rooms`), `PUT /:id/cover` (`/api/v1/playlists`), `PUT /me/pins` (`/api/v1/users`), `DELETE /moderation/suspensions/:userId` (`/api/v1/moderation`), and clearly labeled `/api/v1/dm` as a Phase 2 / `Could Have` extension (`CLQ-011`).

#### `P2-ERR-03` — Frontend/Backend Auth Bootstrap & Room Route Contract Mismatch
- **Classification:** **MAJOR**
- **Affected Document(s):** `docs/architecture/frontend-architecture.md` (Sections 3.1, 6.2), `docs/architecture/backend-architecture.md` (Section 2.2)
- **Issue:** `frontend-architecture.md` Section 6.2 invoked `GET /auth/me` after login, which was missing from `/api/v1/auth` in `backend-architecture.md`; additionally, `frontend-architecture.md` referenced `/rooms/:code` in its login-redirect example while only declaring `/rooms/:roomId` in protected routes.
- **Root Cause:** Frontend and backend route surfaces were drafted sequentially without an automated endpoint/route parity check.
- **Safest Correction Applied:** Added `GET /me` to `/api/v1/auth` in `backend-architecture.md`, standardized `GET /api/v1/auth/me` in `frontend-architecture.md`, and added explicit `/rooms/join/:code` route resolving invite codes via `GET /api/v1/rooms/by-code/:code` to `/rooms/:roomId`.

#### `P2-ERR-04` — Real-Time Socket.IO Event Contract Mismatch & Block-Filtering Privacy Gap
- **Classification:** **MAJOR**
- **Affected Document(s):** `docs/architecture/backend-architecture.md` (Section 4.3), `docs/architecture/module-interaction.md` (Flow C & Flow E)
- **Issue:**
  1. `module-interaction.md` referenced `room:mute` (Flow C) and `room:host_changed` (Flow E), and `FR-ROOM-009` required waiting-room knock events, none of which appeared in `backend-architecture.md` Section 4.3's Event Catalog.
  2. Flow C in `module-interaction.md` relied on client-side hiding of blocked users' live `chat:message` payloads, risking delivery of blocked-user messages over WebSocket to the blocker's browser (`NFR-PRIV-002`).
- **Root Cause:** Sequence flows evolved slightly beyond the summary Socket.IO catalog, and broadcast convenience was assumed without checking `NFR-PRIV-002` strict server-boundary privacy against the room capacity ceiling (`200` max per `NFR-SCAL-002`).
- **Safest Correction Applied:** Added `room:knock_request` / `room:knock_decision`, `chat:mute` / `chat:unmute`, `room:host_changed`, `room:invite_received`, and `room:error` to `backend-architecture.md` Section 4.3; normalized `room:mute` → `chat:mute` in `module-interaction.md`; and specified **server-side block-aware socket delivery** (suppressing `chat:message` delivery to sockets of bilaterally blocked recipients, feasible within `NFR-SCAL-002`'s 200-participant cap).

#### `P2-ERR-05` — Security Design Gaps: Unspecified CSRF Mechanism & Pre-Auth MFA Challenge Flow
- **Classification:** **MAJOR**
- **Affected Document(s):** `docs/architecture/architecture.md` (Section 5), `docs/architecture/backend-architecture.md` (Section 3.1), `docs/architecture/frontend-architecture.md` (Sections 6.1, 6.2)
- **Issue:** Security sections stated *"CSRF protection on cookie-backed refresh"* without naming the mechanism, and listed `POST /mfa/verify` without defining how the pre-MFA login step prevents full session token issuance prior to TOTP verification (`FR-AUTH-009`).
- **Root Cause:** Security requirements were summarized at policy level rather than specifying exact token/header handshake contracts.
- **Safest Correction Applied:** Specified allowlisted `Origin`/`Referer` validation + required `X-CSRF-Protection: 1` custom header on cookie-backed `/api/v1/auth/refresh` and `/logout` across frontend/backend docs, and defined the single-use 5-minute `mfaChallengeToken` flow stored hashed in Redis prior to `/auth/mfa/verify`.

#### `P2-ERR-06` — Missing `RoomPlayedHistory` Conceptual Entity, `EXT-004` Integration Entry & Erasure Ownership Rules
- **Classification:** **MAJOR**
- **Affected Document(s):** `docs/architecture/architecture.md` (Sections 3.1, 3.2, 4)
- **Issue:** `architecture.md` Section 3.1 omitted `RoomPlayedHistory` (despite `FR-ROOM-007` and `backend-architecture.md` Section 4.2), Section 3.2 omitted account-deletion cascade/anonymization ownership (`FR-AUTH-008`, `NFR-PRIV-004`), and Section 4's External Integrations table omitted `EXT-004` (skipping from `EXT-003` to `EXT-005`).
- **Root Cause:** `EXT-004` was treated as internal Socket.IO infrastructure and omitted from the External Integrations table, and database overview entities were summarized prior to finalizing `RoomPlayedHistory` archiving.
- **Safest Correction Applied:** Added `RoomPlayedHistory` to `MOD-06`, documented explicit account erasure/anonymization ownership rules in Section 3.2, and added `EXT-004` to Section 4 in `architecture.md`.

---

### Minor Issues

#### `P2-ERR-07` — Decision ID Typo (`AD-03` vs. `AD-003`)
- **Classification:** **MINOR**
- **Affected Document(s):** `docs/architecture/backend-architecture.md` (Section 1, line 16)
- **Issue:** Referenced `(AD-03)` instead of `(AD-003)` defined in `technology-stack.md`.
- **Root Cause:** Typographical omission of leading zero.
- **Safest Correction Applied:** Corrected `AD-03` → `AD-003`.

#### `P2-ERR-08` — Deprecated Socket.IO Package Reference (`socket.io-redis`) & Open Decisions Summary
- **Classification:** **MINOR**
- **Affected Document(s):** `docs/architecture/technology-stack.md` (Sections 3.4, 5)
- **Issue:** Referenced legacy `socket.io-redis` instead of `@socket.io/redis-adapter`, and open Phase 3 vendor/ORM decisions were not tracked under an `AD-*` entry.
- **Root Cause:** Legacy package naming from memory and lack of a formal `AD-004` decision placeholder.
- **Safest Correction Applied:** Updated to `@socket.io/redis-adapter` and added `AD-004` documenting open Phase 3 vendor/ORM/hosting choices without guessing.

#### `P2-ERR-09` — Mermaid Diagram Missing `EXT-004` and `EXT-006` Traceability Labels
- **Classification:** **MINOR**
- **Affected Document(s):** `docs/architecture/system-architecture.mmd` (lines 22, 42)
- **Issue:** `Realtime` and `ObjStore` nodes did not display `(EXT-004)` and `(EXT-006)` labels, leaving incomplete visual mapping to `EXT-001`–`EXT-007`.
- **Root Cause:** `EXT-004` and `EXT-006` were modeled in `Backend`/`Data` subgraphs without explicit `EXT-*` tags.
- **Safest Correction Applied:** Updated labels to `Realizes EXT-004` and `EXT-006: Object Storage + CDN`.

#### `P2-ERR-10` — Combined REST Route Prefixes Ambiguity (`/users & /profiles`, `/moderation & /admin`)
- **Classification:** **MINOR**
- **Affected Document(s):** `docs/architecture/backend-architecture.md` (Section 2.2)
- **Issue:** Combining two prefixes on one row (`/api/v1/users` & `/profiles` and `/api/v1/moderation` & `/admin`) created double-prefix ambiguity (e.g., `GET /moderation/reports` under `/api/v1/moderation` vs. `module-interaction.md`'s `GET /api/v1/moderation/reports`).
- **Root Cause:** Compact table grouping combined distinct route routers into shared rows.
- **Safest Correction Applied:** Split `/api/v1/users`, `/api/v1/profiles`, `/api/v1/moderation`, and `/api/v1/admin` into distinct unambiguous table rows.

#### `P2-ERR-11` — Socket.IO `sync:pong` Direction & `recentChatWindow` Naming Alignment
- **Classification:** **MINOR**
- **Affected Document(s):** `docs/architecture/backend-architecture.md` (Section 4.3), `docs/architecture/module-interaction.md` (Flow C)
- **Issue:** `sync:ping` was listed only as `Client → Server` without pairing `sync:pong` as `Client ↔ Server`, and `module-interaction.md` Flow C referred to `chat:history` while `backend-architecture.md` returned `recentChatWindow` in the `room:join` acknowledgement.
- **Root Cause:** Asymmetric naming between sequence prose and the Socket.IO catalog table.
- **Safest Correction Applied:** Separated `sync:ping` / `sync:pong` as bidirectional `Client ↔ Server` in `backend-architecture.md` and aligned `recentChatWindow` naming in `module-interaction.md`.

---

## 3. Files Modified During Recovery

| File | Action | Summary of Changes |
| :--- | :--- | :--- |
| `docs/architecture/architecture.md` | Modified | Added `RoomPlayedHistory`, erasure ownership rules, `EXT-004` integration row, CSRF + `mfaChallengeToken` details, and full Section 6 Traceability Matrix. |
| `docs/architecture/backend-architecture.md` | Modified | Fixed `AD-003`, split `/users`/`/profiles` and `/moderation`/`/admin` prefixes, added missing REST routes (`GET /auth/me`, `/by-code/:code`, `/invitations`, `/cover`, `/pins`, `/suspensions`), added CSRF & MFA challenge details, and completed Socket.IO Event Catalog (`sync:ping`/`pong`, `chat:mute`, `room:host_changed`, `room:knock_*`, `room:invite_received`, `room:error`, block-aware delivery). |
| `docs/architecture/frontend-architecture.md` | Modified | Added `/rooms/join/:code` route, `X-CSRF-Protection: 1` header policy, `mfaChallengeToken` login step, and `GET /api/v1/auth/me` parity. |
| `docs/architecture/module-interaction.md` | Modified | Aligned `chat:mute` event name, `recentChatWindow` naming, and specified server-side block-aware chat delivery in Flow C. |
| `docs/architecture/technology-stack.md` | Modified | Updated `@socket.io/redis-adapter` naming and added `AD-004` open Phase 3 decisions. |
| `docs/architecture/system-architecture.mmd` | Modified | Added `(EXT-004)` and `(EXT-006)` labels for full `EXT-001`–`EXT-007` diagram traceability. |
| `docs/architecture/phase-2-recovery-report.md` | Created | This recovery & validation report. |
| `progress.md` | Modified | Updated Phase 2 verification and recovery status (Pending User Approval). |

*(Note: `docs/architecture/phase-2-audit-report.md` was preserved untouched as the historical pre-recovery audit snapshot, and zero files in `docs/requirements/` were modified.)*

---

## 4. Remaining Issues & Outstanding User Decisions

### Remaining Non-Blocking Notes
- `docs/architecture/phase-2-audit-report.md` still reflects the pre-recovery snapshot (including a minor duplicated word `"Concrete Concrete"` on line 92); preserved intentionally as an immutable audit record.

### Outstanding Decisions Requiring User Confirmation (`AD-001`–`AD-004`)
1. **`AD-001` Language:** Confirm **TypeScript** (recommended) vs. JavaScript for React and Node.js.
2. **`AD-002` Ephemeral Store:** Confirm **Redis** alongside **MySQL** for production room sync/caching/rate-limiting (with in-memory adapter fallback for local dev).
3. **`AD-004` Phase 3 Tooling & Vendors:**
   - MySQL data-access library: **Prisma** vs. **Knex / mysql2**.
   - `EXT-001` free-tier audio fallback: **Jamendo API** vs. **SoundCloud** vs. **YouTube Audio**.
   - `EXT-005` Email & `EXT-006` Object Storage providers (e.g., AWS SES + S3 vs. Postmark + Cloudflare R2 / local dev adapters).
   - Target hosting/deployment topology (single-region container/PaaS vs. multi-node cluster).

---

## 5. Post-Recovery Validation Results

| # | Validation Check | Result | Verification Evidence |
| :-: | :--- | :---: | :--- |
| 1 | Required Phase 2 files exist | **PASS** | All 6 architecture files + audit & recovery reports exist and are non-empty (`3.2 KB`–`19.2 KB`). |
| 2 | Document completeness | **PASS** | All 7 Architecture Tasks (`architecture`, `frontend`, `backend`, `database overview`, `real-time`, `external integrations`, `security`) fully documented. |
| 3 | Architectural consistency | **PASS** | `AD-003`, `GET /api/v1/auth/me`, `/rooms/join/:code`, Socket.IO event names, and `EXT-001`–`EXT-007` match across all 6 documents. |
| 4 | Frontend/backend separation | **PASS** | Strict SPA vs. `/api/v1` + `/realtime` separation; zero cross-module DB coupling; zero source code/SQL/dependencies (`0` prohibited files). |
| 5 | Architecture diagram validation | **PASS** | `system-architecture.mmd` verified: `8` `subgraph` blocks balanced with `8` `end` statements, `82` balanced quotes, all `EXT-001`–`EXT-007` accounted for. |
| 6 | Real-time communication design | **PASS** | Authoritative `PlaybackState`, RTT ping sync, drift hysteresis, late-joiner catch-up, Host 3-min grace timer, idle sweeper, ad-buffer pause, and block-aware chat delivery verified. |
| 7 | Security documentation | **PASS** | TLS 1.3, Argon2id, JWT-in-memory + `HttpOnly`/CSRF-protected refresh rotation, `mfaChallengeToken`, RBAC, AES-256-GCM vault, Zod, rate limits, DTO masking, and audit logs verified. |
| 8 | Consistency with Phase 1 | **PASS** | **130** unique Phase 1 IDs traced across `docs/architecture/` with **0** invalid references; full 81 FR & 44 NFR coverage mapped in `architecture.md` Section 6. |
