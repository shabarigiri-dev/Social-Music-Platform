# Module Interaction & Sequence Flows Specification

**Document ID:** `ARCH-DOC-MODINT-001`  
**Phase:** Phase 2 — System Architecture Design  
**Status:** Updated — Approved Decisions Recorded (Pending Final Phase 2 Review)  
**Related Documents:**
- [architecture.md](./architecture.md)
- [frontend-architecture.md](./frontend-architecture.md)
- [backend-architecture.md](./backend-architecture.md)
- [technology-stack.md](./technology-stack.md)
- [system-architecture.mmd](./system-architecture.mmd)

---

## 1. Inter-Module Communication Rules

To keep the backend Modular Monolith maintainable and extractable (`NFR-PORT-003`, `AD-003`):
1. **No Cross-Module Repository Access:** Module A never queries Module B's MySQL tables or Redis keys directly; all cross-module queries invoke Module B's exported **Service API**.
2. **Synchronous Queries vs. Asynchronous Domain Events:**
   - **Synchronous Service Calls** are used when an immediate authorization or validation answer is required (e.g., `RoomService` calling `SocialService.isBlocked()` or `SocialService.areFriends()` before admitting a user).
   - **Internal EventBus (Pub/Sub)** decouples side effects (e.g., `SocialService` emits `social.friend_request_created` → `NotificationService` creates and pushes alert via Socket.IO without `SocialService` depending on Socket.IO; `ModerationService` emits `moderation.user_suspended` → `AuthService` revokes tokens & `RealtimeGateway` disconnects sockets).

---

## 2. Module-to-Module Service & Event Contracts

| Producer / Caller | Consumer / Target | Interaction Type | Contract / Purpose | Mapped Requirements |
| :--- | :--- | :--- | :--- | :--- |
| `MOD-01` (`AUTH`) | `MOD-02` (`PROF`) | Sync Service Call | `ProfileService.initializeProfile(accountId, handle)` during registration. | `FR-PROF-001` |
| `MOD-01` (`AUTH`) | `MOD-09` (`NOTIF`) | Domain Event | `auth.security_event` → dispatches verification, reset, password/email-change emails via `EXT-005`. | `FR-AUTH-004`, `005`, `010`, `011`, `FR-NOTIF-004` |
| `MOD-02` (`PROF`) | `MOD-08` (`SOC`) | Sync Service Call | `SocialService.getRelationship(viewerId, targetId)` enforces `Friends-Only` & `Block` visibility (`FR-PROF-005`). | `FR-PROF-004`, `005`, `FR-SOC-008` |
| `MOD-03` (`DISC`) | `MOD-04` (`PLAY`) | Sync Adapter Call | Queries cached provider-independent `EXT-001`/`EXT-002` catalog adapters (`AD-004b`) for unified search & trending feeds. | `FR-DISC-001`–`003`, `NFR-SCAL-004` |
| `MOD-03` (`DISC`) | `MOD-06` (`ROOM`) | Sync Service Call | Queries active `Public` rooms and `Friends-Only` rooms (filtered via `MOD-08` friend IDs). | `FR-DISC-004` |
| `MOD-05` (`PLST`) | `MOD-04` (`PLAY`) | Sync Service Call | Validates external `MediaReference` items and flags stale/unavailable tracks (`AUD-07`). | `FR-PLST-003`, `008` |
| `MOD-06` (`ROOM`) | `MOD-05` (`PLST`) | Sync Service Call | `PlaylistService.getPlayableItemsForUser(playlistId, userId)` when loading a playlist into a room queue. | `FR-PLST-008` |
| `MOD-06` (`ROOM`) | `MOD-08` (`SOC`) | Sync Service Call | Checks friend status (`Friends-Only` rooms) and bilateral blocks before room join or direct invite. | `FR-ROOM-001`, `FR-SOC-005`, `008` |
| `MOD-06` (`ROOM`) | `MOD-07` (`CHAT`) | Sync / Event | `ChatService.initializeChannel(roomId)` on create; `ChatService.archiveOrClose(roomId)` on room close. | `FR-ROOM-012`, `FR-CHAT-001` |
| `MOD-07` (`CHAT`) | `MOD-08` (`SOC`) | Sync / Filter | Filters `recentChatWindow` and live fan-out so recipients never receive messages from blocked users. | `FR-CHAT-001`, `006`, `FR-SOC-008` |
| `MOD-08` (`SOC`) | `MOD-06` / `MOD-07` | Domain Event | `social.user_blocked(actorId, targetId)` → removes mutual room invites and suppresses live chat/presence. | `FR-SOC-008`, `NFR-PRIV-002` |
| `MOD-10` (`MODR`) | `MOD-01`, `06`, `07` | Domain Event | `moderation.user_suspended` / `moderation.room_force_closed` → revokes sessions, closes rooms, disconnects sockets. | `FR-MODR-003`, `005` |
| All Modules | `MOD-10` (`MODR`) | Event / Logger | Writes immutable `AuditLogEntry` for security, role, and enforcement events. | `FR-MODR-005`, `NFR-SEC-008` |

---

## 3. Critical End-to-End Architectural Interaction Flows

### 3.1 Flow A: Authentication, Provider OAuth Linking & Solo Playback (`UJ-001`, `UJ-002`)
1. **Register / Login (`MOD-01` + `MOD-02`):**
   - `React AuthForm` → `POST /api/v1/auth/login` → `AuthController` → `AuthService` (verifies Argon2id hash & account status via `MOD-10`, checks TOTP MFA if enabled) → issues short-lived JWT + `HttpOnly` Refresh cookie.
   - Frontend stores JWT in memory, initializes `SocketManager`, and renders `AppShell` with persistent `MediaPlayerHost`.
2. **External Music Provider Linking (`MOD-04` + `EXT-001`/`EXT-003`):**
   - User clicks "Connect Spotify" → `GET /api/v1/integrations/spotify/connect` generates PKCE `code_verifier` + cryptographic `state` stored in Redis (short TTL) and redirects to Spotify Consent.
   - Callback `/api/v1/integrations/spotify/callback` verifies `state`, exchanges code with Spotify, encrypts tokens with AES-256-GCM (`NFR-SEC-006`), and saves `ProviderConnection` in MySQL.
3. **Solo Playback (`MOD-03` + `MOD-04`):**
   - User searches in `/discover` → `GET /api/v1/discover/search` checks Redis cache (`NFR-SCAL-004`) → on miss, calls `SpotifyAdapter` / `YouTubeAdapter` → caches and returns normalized `MediaReference[]`.
   - User clicks Play → Frontend selects the active `IPlaybackAdapter` (`AD-004b`: Jamendo/licensed dev stream, permitted preview fallback, or policy-gated Spotify SDK per `FR-PLAY-002`) → fetches short-lived playback token if required via `POST /api/v1/integrations/playback-token` → browser SDK streams audio **directly from provider CDN** (`NFR-COMP-001`, subject to licensing verification).

### 3.2 Flow B: Creating a Room, Authoritative Sync & Late-Joiner Catch-Up (`UJ-004`, `UJ-005`)
```text
Host Client                REST / Socket.IO Backend           Redis Sync Store        Participant Client
    │                                │                                │                        │
    ├─ POST /api/v1/rooms ──────────>│ Validate & persist Room (MySQL)│                        │
    │<─ 201 { roomId, inviteCode } ──┤ Init PlaybackState ───────────>│                        │
    ├─ WS: room:join ───────────────>│ Bind socket to room:<id>       │                        │
    ├─ WS: queue:add (mediaRef) ────>│ Validate URL/perm (MOD-04/06)  │                        │
    ├─ WS: sync:command (PLAY) ─────>│ Verify ROLE-03, inc sequenceId │                        │
    │                                ├─ Save PlaybackState ──────────>│                        │
    │<─ WS: sync:state ──────────────┼────────────────────────────────┼────────> WS: sync:state
    │                                │                                │                        │
    │                                │<─ WS: room:join (Late Joiner) ─┼────────────────────────┤
    │                                ├─ Check block/capacity/ban      │                        │
    │                                ├─ Read PlaybackState ──────────>│                        │
    │                                ├─ Compute expectedMs            │                        │
    │                                ├─ WS Ack (state + queue + chat) ┼───────────────────────>│
    │                                │                                │    Mount SDK & seek to │
    │                                │                                │    expectedMs (TC-003) │
```

### 3.3 Flow C: Real-Time Room Chat, Block Filtering & Slow Mode (`MOD-07` + `MOD-08` + `MOD-10`)
1. Participant submits message → Client emits `chat:send { roomId, text, replyToId }`.
2. Backend `chatEvents` handler verifies:
   - Socket user is an active unmuted participant in `room:<roomId>` (`FR-CHAT-007`).
   - Slow-mode cooldown & Redis burst rate limit not exceeded (`NFR-SEC-005`).
   - Message passes Zod schema (`≤ 500 chars`), text sanitization (`NFR-SEC-007`), and `ContentFilterAdapter` (`EXT-007`).
3. `ChatService` persists bounded chat entry in MySQL/Redis and delivers `chat:message` to active participants in `room:<roomId>` while suppressing delivery to sockets of users who have a bilateral block (`FR-SOC-008`, `NFR-PRIV-002`, feasible within max 200 room capacity `NFR-SCAL-002`; on `room:join`, `recentChatWindow` is likewise pre-filtered server-side per `FR-CHAT-006`).
4. If Host/Co-Host emits `chat:delete` or `chat:mute`, backend verifies `ROLE-03`/`ROLE-04` (protecting `ROLE-03` from Co-Host action), updates state, and broadcasts `chat:deleted` / mute update immediately.

### 3.4 Flow D: Social Blocking Cascade (`FR-SOC-008`)
1. User A calls `POST /api/v1/social/blocks/:userB`.
2. `SocialService` executes a MySQL transaction creating `UserBlock(A, B)` and removing any `UserConnection` (friend/follow) between A and B.
3. Emits `social.user_blocked(A, B)`:
   - `NotificationService` removes pending room/friend notifications from B to A.
   - `RealtimeGateway` updates presence visibility (`FR-SOC-004`) and signals A's active room UI to hide B's messages (`FR-CHAT-001`).

### 3.5 Flow E: Host Unexpected Disconnect & Grace Recovery (`FR-ROOM-012`, `CLQ-010`)
1. Host WebSocket disconnects unexpectedly → Socket.IO `disconnect` handler marks `hostDisconnectedAt` in Redis without stopping room playback.
2. Starts a **3-minute grace timer** (keyed in Redis/scheduler so multi-node deployments coordinate safely).
3. **Branch 1 (Host Reconnects < 3 min):** `room:join` cancels the grace timer and re-syncs Host.
4. **Branch 2 (Timer Expires):**
   - If an active `ROLE-04` Co-Host is present in the room → promotes longest-tenured active Co-Host to `ROLE-03`, emits `room:host_changed` and system chat message (`FR-CHAT-003`).
   - Otherwise → transitions room status to `CLOSED`, emits `room:closed`, and cleans up ephemeral Redis state.

### 3.6 Flow F: Abuse Reporting & Moderation Enforcement (`MOD-10`)
1. User submits `POST /api/v1/moderation/reports` → `ModerationService` captures immutable evidence snapshot (reported chat text/room metadata/playlist cover) and prevents duplicate cooldown spam (`FR-MODR-001`).
2. `ROLE-05`/`ROLE-06` opens `/moderation` → reads case (`GET /api/v1/moderation/reports`, audit-logged per `NFR-PRIV-003`) → submits enforcement (`POST /api/v1/moderation/actions`: warn, force-close room, suspend account).
3. `ModerationService` writes `AuditLogEntry` (`FR-MODR-005`) and emits `moderation.*` events:
   - `AuthService` revokes all active `SessionToken` records for suspended user.
   - `RealtimeGateway` disconnects suspended user sockets and/or force-closes target room (`FR-MODR-003`).
