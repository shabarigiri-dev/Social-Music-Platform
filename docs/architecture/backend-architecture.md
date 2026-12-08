# Backend & Real-Time Architecture Specification

**Document ID:** `ARCH-DOC-BE-001`  
**Phase:** Phase 2 — System Architecture Design  
**Status:** Updated — Approved Decisions Recorded (Pending Final Phase 2 Review)  
**Technology:** Node.js + Express.js + TypeScript (`AD-001`) + Socket.IO + MySQL (Prisma ORM `AD-004a`) + Staged Redis-Compatible Store (`AD-002`)  
**Related Documents:**
- [architecture.md](./architecture.md)
- [frontend-architecture.md](./frontend-architecture.md)
- [technology-stack.md](./technology-stack.md)
- [module-interaction.md](./module-interaction.md)

---

## 1. Server Architecture (Task 3)

The backend is designed as a **Layered Modular Monolith (`AD-003`)** running on Node.js where a single HTTP server hosts both the **Express.js REST API** (`/api/v1/*`) and the **Socket.IO Real-Time Gateway** (`/realtime`).

```text
server/src/ (Conceptual Structure — Not Created in Phase 2)
├── app.ts                 # Express app assembly, global middleware, error handler
├── server.ts              # HTTP server bootstrap, Socket.IO attachment, graceful shutdown
├── config/                # Validated env config, CORS, CSP, rate-limit constants
├── common/
│   ├── errors/            # AppError hierarchy (ValidationError, AuthError, ForbiddenError, etc.)
│   ├── middleware/        # authGuard, roleGuard, verifiedGuard, validateSchema, rateLimiter, requestId
│   ├── security/          # Argon2id, JWT signer/verifier, AES-256-GCM vault, TOTP helper
│   ├── logging/           # Structured JSON logger with PII/secret redaction (NFR-SEC-008, NFR-MAINT-002)
│   └── storage/           # Stable Prisma MySQL client (AD-004a) & Redis-compatible / in-memory store (AD-002)
├── realtime/
│   ├── socketServer.ts    # Socket.IO server, staged Redis-compatible / in-memory adapter (AD-002), handshake auth
│   ├── handlers/          # roomEvents, syncEvents, chatEvents, presenceEvents
│   └── timers/            # Host disconnect grace-period scheduler & idle-room sweeper
├── integrations/
│   ├── music/             # EXT-001 provider-independent audio adapters (AD-004b: Jamendo dev / policy-gated providers)
│   ├── video/             # EXT-002 policy-gated video adapters (YouTube, Vimeo)
│   ├── email/             # EXT-005 IEmailAdapter (local dev adapter; managed prod interface per AD-004c)
│   ├── mediaStorage/      # EXT-006 IStorageAdapter (local dev adapter; managed prod interface per AD-004c)
│   └── moderation/        # EXT-007 profanity/URL filter adapter
└── modules/               # 10 Domain Modules (Routes -> Controllers -> Services -> Repositories)
    ├── auth/              # MOD-01
    ├── profiles/          # MOD-02
    ├── discovery/         # MOD-03
    ├── playback/          # MOD-04
    ├── playlists/         # MOD-05
    ├── rooms/             # MOD-06
    ├── chat/              # MOD-07
    ├── social/            # MOD-08
    ├── notifications/     # MOD-09
    └── moderation/        # MOD-10
```

---

## 2. Layered Request Lifecycle (Express.js)

### 2.1 Middleware Pipeline Order
1. **`requestIdMiddleware`:** Assigns a UUID `X-Request-Id` correlation ID to every request and child logger (`NFR-MAINT-002`).
2. **`securityHeadersMiddleware` (`helmet`):** Sets HSTS, `X-Content-Type-Options`, `X-Frame-Options`, and strict CSP (`NFR-SEC-001`, `NFR-SEC-007`).
3. **`corsMiddleware`:** Enforces strict allowlist of configured frontend origins with `credentials: true`.
4. **`bodyAndCookieMiddleware`:** Size-bounded JSON parser (e.g., 100 KB limit) and cookie parser (`HttpOnly` refresh cookie).
5. **`rateLimitMiddleware`:** Redis-backed sliding-window limits tiered by route class (`auth`, `search`, `mutations`, `uploads`) (`NFR-SEC-005`).
6. **Route-Level Guards:**
   - `requireAuth`: Verifies Bearer JWT Access Token + confirms account is not suspended/banned (`MOD-10`).
   - `requireVerifiedEmail`: Blocks unverified accounts from creating public rooms, chatting, or sending invites (`FR-AUTH-004`).
   - `requireRole(...roles)`: Enforces `ROLE-05` / `ROLE-06` for moderation and admin routes (`NFR-SEC-004`).
   - `validateRequest(zodSchema)`: Validates `params`, `query`, and `body` prior to controller execution (`NFR-SEC-007`).
7. **Controller → Service → Repository:**
   - **Controllers:** Thin HTTP adapters; extract validated input and `req.user`, invoke Service method, map result to HTTP status (`200`, `201`, `204`). Zero business logic or SQL.
   - **Services:** Pure domain logic, RBAC/ownership/block checks, transaction orchestration, external adapter calls, and domain event emission (`EventBus` → Socket.IO / Notifications / Audit Log).
   - **Repositories:** Parameterized MySQL queries and Redis key-value operations scoped strictly to their owning module (`Section 3.2 of architecture.md`).
8. **`centralErrorHandler`:** Catches synchronous and async errors, logs full context with `correlationId` (excluding secrets/passwords), and returns sanitized JSON error responses without internal stack traces in production.

### 2.2 REST API Route Surface (`/api/v1`)

| Prefix | Owning Module | Key Endpoints (Conceptual) |
| :--- | :--- | :--- |
| `/api/v1/auth` | `MOD-01` | `GET /me`, `POST /register`, `/login`, `/mfa/verify`, `/refresh`, `/logout`, `/verify-email`, `/password/forgot`, `/password/reset`, `/password/change`, `/email/change`, `GET /sessions`, `DELETE /sessions/:id`, `GET /export`, `DELETE /account`, `GET /oauth/:provider` |
| `/api/v1/legal` | `MOD-01` | `GET /terms`, `GET /privacy`, `GET /dmca` |
| `/api/v1/users` | `MOD-02` | `GET /me/profile`, `PATCH /me/profile`, `PUT /me/avatar`, `PUT /me/pins`, `PUT /me/preferences`, `PUT /me/privacy`, `GET /me/history`, `DELETE /me/history` |
| `/api/v1/profiles` | `MOD-02` | `GET /:handle` |
| `/api/v1/discover` | `MOD-03` | `GET /search`, `GET /trending`, `GET /genres`, `GET /rooms/public`, `GET /rooms/friends`, `GET /playlists/public`, `GET /recommendations`, `GET /media/:provider/:id` |
| `/api/v1/integrations` | `MOD-04` | `GET /status`, `GET /:provider/connect`, `GET /:provider/callback`, `DELETE /:provider`, `POST /playback-token`, `POST /validate-media-url` |
| `/api/v1/playlists` | `MOD-05` | `GET /`, `POST /`, `GET /:id`, `PATCH /:id`, `DELETE /:id`, `PUT /:id/cover`, `POST /:id/items`, `PATCH /:id/items/reorder`, `DELETE /:id/items/:itemId`, `POST /:id/collaborators`, `DELETE /:id/collaborators/:userId`, `POST /:id/import` |
| `/api/v1/rooms` | `MOD-06` | `POST /`, `GET /by-code/:code`, `GET /:roomId`, `PATCH /:roomId/settings`, `POST /:roomId/invite-link/rotate`, `POST /:roomId/invitations`, `POST /:roomId/join-check`, `POST /:roomId/kick`, `POST /:roomId/ban`, `DELETE /:roomId/ban/:userId`, `POST /:roomId/cohost`, `POST /:roomId/transfer-host`, `DELETE /:roomId` |
| `/api/v1/social` | `MOD-08` | `GET /search`, `GET /connections`, `POST /requests`, `POST /requests/:id/accept`, `DELETE /connections/:userId`, `POST /playlists/:id/like`, `DELETE /playlists/:id/like`, `POST /blocks/:userId`, `DELETE /blocks/:userId`, `GET /blocks` |
| `/api/v1/dm` *(Extension `CLQ-011`)* | `MOD-07` | *(Phase 2 / `Could Have`)* `GET /threads`, `GET /threads/:userId/messages`, `POST /threads/:userId/messages` |
| `/api/v1/notifications` | `MOD-09` | `GET /`, `PATCH /:id/read`, `POST /read-all`, `PUT /preferences` |
| `/api/v1/moderation` | `MOD-10` | `POST /reports`, `GET /reports`, `POST /actions`, `DELETE /suspensions/:userId` |
| `/api/v1/admin` | `MOD-10` | `GET /config`, `PATCH /config`, `PUT /roles/:userId`, `GET /audit-logs` |
| `/api/v1/health` | Platform | `GET /live`, `GET /ready` (checks MySQL & Redis connectivity per `NFR-MAINT-003`) |

---

## 3. Authentication, Authorization & Error Handling Details

### 3.1 Authentication & Token Security (`NFR-SEC-002`, `NFR-SEC-003`)
- **Passwords:** Hashed with **Argon2id** (`FR-AUTH-001`).
- **Dual-Token Strategy:**
  - **Access Token:** Short-lived JWT (≤ 15 min) signed with asymmetric EdDSA/RS256 or strong rotated HS256 secret, containing `{ sub: userId, role, emailVerified, tokenVersion }`.
  - **Refresh Token & CSRF Defense:** Cryptographically random 256-bit token stored hashed in MySQL (`SessionToken`), delivered in `HttpOnly; Secure; SameSite=Lax` cookie scoped to `/api/v1/auth/refresh`. Cookie-authenticated `/refresh` and `/logout` endpoints verify allowlisted `Origin`/`Referer` and require custom header `X-CSRF-Protection: 1`.
  - **MFA Challenge Lifecycle (`FR-AUTH-009`):** When MFA is enabled (optional for `ROLE-02`, mandatory for `ROLE-05`/`ROLE-06`), `POST /login` returns `{ mfaRequired: true, mfaChallengeToken }` (5-minute single-use token stored hashed in Redis) without issuing session tokens until `POST /auth/mfa/verify` succeeds.
  - **Rotation & Reuse Detection:** Every `/refresh` rotates the refresh token; presenting an already-rotated token revokes the entire session family.
- **Socket.IO Handshake Auth:** `io.use(socketAuthMiddleware)` validates the JWT Access Token during handshake, verifies account active status, binds `socket.data.userId` and `socket.data.globalRole`, and joins personal channel `user:<userId>`.

### 3.2 Authorization Enforcement (`NFR-SEC-004`)
- Never trust `role` or `roomRole` sent inside client payloads; always resolve `RoomParticipant` role (`ROLE-03` Host / `ROLE-04` Co-Host / `ROLE-02` Listener) from server state on every REST mutation and Socket.IO event.
- Enforce `SocialService.isBlocked(actor, target)` on profile reads, room joins, room invites, chat delivery, and DMs (`FR-SOC-008`).

### 3.3 Canonical Error Taxonomy
- `ValidationError` (`400`), `UnauthorizedError` (`401`), `ForbiddenError` (`403`), `NotFoundError` (`404`), `ConflictError` (`409`), `RateLimitError` (`429`), `ExternalProviderError` (`502/503` — triggers graceful degradation `NFR-AVAIL-002`).
- Socket.IO handlers catch domain errors and emit `room:error` or return `{ ok: false, code, message }` via event acknowledgement callbacks without crashing the socket process.

---

## 4. Real-Time Architecture (Task 5)

### 4.1 Socket.IO Channels & Namespace Strategy
- Single authenticated namespace `/realtime` using a **staged Socket.IO Redis-Compatible Adapter** (`AD-002`, falling back to the built-in in-memory adapter in single-node local development) so multiple backend instances in single-region scaled MVP (`AD-004d`) fan out room events seamlessly (`NFR-SCAL-001`).
- **Channel Topology:**
  - `room:<roomId>` — Playback sync events, queue mutations, participant roster updates, chat messages, emoji reactions.
  - `user:<userId>` — Real-time notifications (`MOD-09`), friend presence updates (`MOD-08`), forced session/ban disconnection signals (`MOD-10`).

### 4.2 Authoritative Playback Synchronization Model (`FR-ROOM-005`–`008`, `NFR-PERF-003`–`004`)
The server maintains an authoritative `PlaybackState` object per active room in Redis:
```text
PlaybackState {
  roomId, epoch (increments on media/host change), sequenceId (monotonic counter),
  mediaRef: { provider, externalId, mediaType, durationMs },
  status: "PLAYING" | "PAUSED" | "BUFFERING" | "ENDED",
  basePositionMs: number,
  serverTimestampMs: number (UTC epoch when basePositionMs was recorded),
  playbackRate: 1.0
}
```
- **Time-Anchor Formula (Eliminating Client Clock Skew `TC-004`):**
  - Server exposes a lightweight `sync:ping` / `sync:pong` RTT estimator so each client calculates `serverClockOffset = serverTime - localTime - (RTT / 2)`.
  - Expected live position when `status === "PLAYING"`:
    `expectedMs = basePositionMs + (estimatedServerNowMs - serverTimestampMs) * playbackRate`
- **State Transitions:**
  1. Host emits `sync:command` (`PLAY`, `PAUSE`, `SEEK`, `LOAD_ITEM`, `NEXT`, `PREV`).
  2. Server verifies `roomRole === ROLE-03` (or `ROLE-04` if permitted), enforces monotonic `sequenceId`, updates Redis `PlaybackState`, and broadcasts `sync:state` to `room:<roomId>` (target ≤ 300 ms P95, `NFR-PERF-003`).
  3. **Track Auto-Advance:** When `expectedMs >= durationMs` (or Host emits `TRACK_ENDED`), server atomically pops the next item from `RoomQueue`, archives the finished item into room played history (`FR-ROOM-007`), increments `epoch`, and broadcasts the new `LOAD_ITEM` + `PLAYING` state.
  4. **Late Joiner / Reconnect Catch-Up (`FR-ROOM-008`, `NFR-AVAIL-003`):** On `room:join`, server computes `expectedMs` from `PlaybackState` and returns `{ roomSettings, participants, queue, playbackState, recentChatWindow }` in the join acknowledgement.

### 4.3 Real-Time Event Catalog (Socket.IO)

| Direction | Event Name | Purpose & Guards |
| :--- | :--- | :--- |
| Client → Server | `room:join` / `room:leave` | Validates visibility (`Public`/`Friends-Only`/`Private`), passcode/invite, capacity (`NFR-SCAL-002`), and room ban list (`FR-ROOM-010`); triggers knock wait state if approval mode is active (`FR-ROOM-009`). |
| Client ↔ Server | `room:knock_request` / `room:knock_decision` | Sends pending join request to Host/Co-Host (`FR-ROOM-009`) and admits or declines the waiting user. |
| Client → Server | `sync:command` | Host/Co-Host playback control (`PLAY`, `PAUSE`, `SEEK`, `LOAD_ITEM`, `NEXT`, `PREV`). |
| Client ↔ Server | `sync:ping` / `sync:pong` | Bidirectional RTT clock-offset estimation for drift-free playback calculation (`TC-004`). |
| Server → Room | `sync:state` | Authoritative `PlaybackState` broadcast to `room:<roomId>`. |
| Client ↔ Server | `queue:add` / `queue:remove` / `queue:reorder` | Checks Host/Co-Host or Collaborative Queue setting + per-user queue limit (`FR-ROOM-007`); broadcasts `queue:updated`. |
| Client → Server | `chat:send` / `chat:react` / `chat:typing` / `chat:delete` / `chat:mute` / `chat:unmute` | Validates non-muted status, slow-mode cooldown (`FR-ROOM-002`), Redis burst rate limit (`NFR-SEC-005`), 500-char max, XSS sanitization (`NFR-SEC-007`), and profanity filter (`EXT-007`). `chat:mute`/`unmute` verify `ROLE-03`/`ROLE-04` (protecting Host). Broadcasts `chat:message` / `chat:deleted` (skipping blocked recipient sockets per `FR-SOC-008` / `NFR-PRIV-002`). |
| Server → Room | `room:roster_updated` / `room:settings_updated` / `room:host_changed` / `room:closed` / `room:error` | Presence joins/leaves, Co-Host/Host transfer badges (`FR-ROOM-011`), room termination (`FR-ROOM-012`, `FR-MODR-003`), and scoped non-fatal error feedback. |
| Server → User | `user:kicked` / `user:banned` / `room:invite_received` / `notif:new` / `presence:friend_updated` | Immediate room expulsion, direct room invite push (`FR-SOC-005`), notification delivery, friend activity updates. |

### 4.4 Synchronization Responsibilities & Failure Handling

| Failure Scenario | Handling Strategy | Mapped Requirement |
| :--- | :--- | :--- |
| **Participant Transient Network Drop** | Socket.IO reconnects with exponential backoff; client re-joins `room:<roomId>` and snaps to `expectedMs`. | `NFR-AVAIL-003`, `FR-ROOM-008` |
| **Participant Client Drift (> 1,500 ms)** | Client sync loop seeks locally to `expectedMs` with a 4-second anti-oscillation cooldown; manual "Resync" button always available. | `NFR-PERF-004`, `FR-ROOM-006` |
| **Host Unexpected Disconnect** | Server marks Host `disconnectedAt`, keeps room & playback alive, starts **3-minute grace timer** (`CLQ-010`). If Host returns, timer cancels. If timer expires: auto-promotes oldest active `ROLE-04` Co-Host (emits `room:host_changed`), or closes room cleanly if none exists (`FR-ROOM-012`). | `FR-ROOM-012`, `CLQ-010` |
| **Idle / Empty Room** | Background sweeper closes rooms with 0 participants or > 30 minutes of inactivity (`FR-ROOM-012`). | `FR-ROOM-012` |
| **External Video Ad or Buffer Lag (`TC-004`)** | Client pauses drift correction while local player reports `AD_PLAYING`/`BUFFERING`, then seeks to live `expectedMs` once resumed. | `FR-PLAY-007`, `TC-004` |
| **Track Unplayable for One Participant** | Client displays local error banner (`FR-PLAY-007`) without emitting `sync:command`; rest of room continues uninterrupted. | `FR-PLAY-007`, `FR-PLAY-002` |
| **Abuse / Moderator Force-Close** | `MOD-10` calls `RoomService.forceClose(roomId)` → emits `room:closed` (`reason: "moderation"`), disconnects all sockets from `room:<roomId>`, and revokes suspended user's socket immediately. | `FR-MODR-003` |
