# System Architecture Specification

**Document ID:** `ARCH-DOC-SYS-001`  
**Phase:** Phase 2 — System Architecture Design  
**Status:** Updated — Approved Decisions Recorded (Pending Final Phase 2 Review)  
**Related Documents:**
- [technology-stack.md](./technology-stack.md)
- [frontend-architecture.md](./frontend-architecture.md)
- [backend-architecture.md](./backend-architecture.md)
- [module-interaction.md](./module-interaction.md)
- [system-architecture.mmd](./system-architecture.mmd)
- Phase 1 Specifications: [requirements.md](../requirements/requirements.md), [application-modules.md](../requirements/application-modules.md), [user-roles.md](../requirements/user-roles.md), [functional-requirements.md](../requirements/functional-requirements.md), [non-functional-requirements.md](../requirements/non-functional-requirements.md)

---

## 1. Architectural Goals & Principles

This architecture translates the approved Phase 1 baseline (`81 FR`, `44 NFR`, `10 MOD`, `6 ROLE`) into a cohesive, secure, and maintainable web system governed by five core principles:

1. **Strict Frontend / Backend Separation (`NFR-PORT-003`):** The React SPA communicates with the Node.js/Express backend exclusively over versioned HTTPS REST APIs (`/api/v1/...`) and authenticated Socket.IO channels (`/realtime`). Zero server-rendered UI coupling.
2. **Legal Zero-Media-Hosting Boundary (`TC-001`, `NFR-COMP-001`, `NFR-COMP-003`):** Platform servers **never** download, store, transcode, or relay copyrighted audio/video streams. All media bytes flow directly between the user's browser and legally authorized provider CDNs via official client SDKs/embeds; the backend coordinates **control metadata only** (media IDs, timestamps, play/pause state).
3. **Server-Authoritative Real-Time Synchronization (`FR-ROOM-005`–`008`, `NFR-PERF-003`–`004`):** Room playback timelines, queue state, and permissions are validated and stamped by the backend server to prevent client spoofing and clock-skew chaos.
4. **Modular Monolith with Adapter Isolation (`NFR-PORT-003`, `AD-003`, `AD-004b`, `AD-004c`):** Backend modules (`MOD-01`–`MOD-10`) are structured into isolated domain boundaries and provider-independent integration adapters so audio, video, email, and storage implementations can be swapped without rewriting core domain or room sync logic.
5. **Security, Privacy & Single-Region MVP Topology (`NFR-SEC-*`, `NFR-PRIV-*`, `AD-004d`):** Defense-in-depth across TLS, credential hashing, `HttpOnly` token hygiene, server-side RBAC, encrypted OAuth token storage, input sanitization, and strict privacy filtering, deployed initially in a single-region MVP topology and scaled based on actual load-test results.

---

## 2. Overall Client-Server Architecture (Task 1)

### 2.1 Logical System Tiers

1. **Client Tier (Browser — React SPA + Media SDK Runtimes):**
   - Renders responsive UI (`MOD-01`–`MOD-10` views), maintains the persistent Mini-Player (`FR-PLAY-006`) and Client Sync Engine (`MOD-04`/`MOD-06`), executes official Spotify Web Playback SDK / YouTube IFrame / Vimeo SDKs directly in the browser, and connects over HTTPS + WSS (Socket.IO).
2. **API & Real-Time Application Tier (Node.js + Express + Socket.IO):**
   - **REST API Gateway Layer:** Handles authentication, profiles, discovery proxy/caching, playlists, room management, social graph, notifications, and moderation endpoints under `/api/v1`.
   - **Real-Time Engine (Socket.IO):** Manages stateful WebSocket connections, room channels (`room:<roomId>`), user notification channels (`user:<userId>`), authoritative playback state broadcasts, drift heartbeats, live chat, reactions, and presence.
   - **External Integration Adapters:** Server-side OAuth token exchange, token refresh, encrypted token vaulting, catalog search/metadata aggregation, and embed URL validation.
3. **Data & Ephemeral State Tier (MySQL + Prisma ORM + Staged Redis-Compatible Store):**
   - **MySQL via Stable Prisma ORM (`AD-002`, `AD-004a`):** Permanent relational database for accounts, profiles, playlists, social relationships, room definitions, bans, abuse reports, and audit logs. Uses a stable Prisma version with established MySQL support (no unreviewed early-access database features).
   - **Redis-Compatible Store (Staged `AD-002`):** Implemented in stages for temporary room playback state snapshots, active participant sets, external catalog search caches (`NFR-SCAL-004`), rate-limit sliding windows (`NFR-SEC-005`), and Socket.IO pub/sub coordination (`NFR-SCAL-001`). Abstracted behind cache/state interfaces allowing an **in-memory adapter** during local single-node development.
4. **External Service Tier (`EXT-001`–`EXT-007`, `AD-004b`, `AD-004c`):**
   - Provider-independent audio/video integrations (Jamendo for dev subject to track licensing; Spotify/YouTube subject to developer policies and licensing verification), OAuth identity providers (`EXT-003`), local email/storage adapters in dev with managed production interfaces deferred to deployment planning (`EXT-005`, `EXT-006`).

### 2.2 Communication Protocols

| Channel | Protocol | Direction | Purpose | Mapped NFRs |
| :--- | :--- | :--- | :--- | :--- |
| **Web App Delivery** | HTTPS (TLS 1.2+/1.3) | CDN/Static Host → Browser | Serves compiled React static assets | `NFR-SEC-001`, `NFR-PERF-001` |
| **Application REST API** | HTTPS + JSON (`/api/v1/*`) | Browser ↔ Express API | CRUD, Auth, OAuth callbacks, Discovery search, Moderation | `NFR-MAINT-004`, `NFR-SEC-001` |
| **Real-Time Sync & Chat** | WSS (Socket.IO over TLS) | Browser ↔ Socket.IO Server | Room state, playback sync, chat, reactions, presence, alerts | `NFR-PERF-003`–`005`, `NFR-AVAIL-003` |
| **Media Streaming** | HTTPS / EME DRM | Browser ↔ External Provider CDNs | Direct audio/video playback via official SDKs/embeds (zero backend proxy) | `NFR-COMP-001`, `NFR-COMP-003` |
| **Database Access** | MySQL TCP (TLS in prod) | Backend Services → MySQL | Parameterized transactional reads/writes | `NFR-SEC-007`, `NFR-AVAIL-004` |
| **Cache / Pub-Sub** | Redis Protocol (TLS in prod) | Backend Services → Redis | Room sync snapshots, rate limits, API cache, Socket.IO fan-out | `NFR-SCAL-001`, `NFR-SCAL-004` |

---

## 3. Database Architecture Overview (Task 4)

> **Phase 2 Scope Note:** Per Phase 2 restrictions, this section defines conceptual domain entities, relationships, ownership, and data access responsibilities only. **No SQL tables or DDL schemas are created in this phase.**

### 3.1 Major Conceptual Entities & Relationships

| Domain Module | Major Entities | Key Relationships (Conceptual) |
| :--- | :--- | :--- |
| `MOD-01` (`AUTH`) | `Account`, `OAuthIdentity`, `SessionToken`, `VerificationToken`, `MfaSecret` | `Account` 1:N `OAuthIdentity`; `Account` 1:N `SessionToken`; `Account` 1:1 `MfaSecret` (optional/staff-mandatory). |
| `MOD-02` (`PROF`) | `UserProfile`, `GenreTag`, `ProfilePrivacySetting`, `ListeningHistoryEntry` | `Account` 1:1 `UserProfile`; `UserProfile` M:N `GenreTag`; `UserProfile` 1:1 `ProfilePrivacySetting`; `UserProfile` 1:N `ListeningHistoryEntry`. |
| `MOD-04` (`PLAY`) | `ProviderConnection`, `MediaReference` (External ID + Provider + Cached Metadata) | `Account` 1:N `ProviderConnection` (encrypted OAuth tokens); `MediaReference` is referenced by playlists, room queues, and history. |
| `MOD-05` (`PLST`) | `Playlist`, `PlaylistItem`, `PlaylistCollaborator`, `PlaylistLike` | `Account` 1:N `Playlist`; `Playlist` 1:N `PlaylistItem` (ordered, references `MediaReference`); `Playlist` M:N `Account` via `PlaylistCollaborator` & `PlaylistLike`. |
| `MOD-06` (`ROOM`) | `Room`, `RoomSettings`, `RoomParticipant`, `RoomQueueItem`, `RoomPlayedHistory`, `RoomBan`, `RoomInvite`, `PlaybackState` *(ephemeral)* | `Account` (Host) 1:N `Room`; `Room` 1:1 `RoomSettings`; `Room` 1:N `RoomParticipant` (holds `ROLE-03`/`ROLE-04`/`ROLE-02` context); `Room` 1:N `RoomQueueItem`; `Room` 1:N `RoomPlayedHistory`; `Room` 1:N `RoomBan`; `Room` 1:N `RoomInvite`. |
| `MOD-07` (`CHAT`) | `ChatMessage`, `ChatReaction`, `RoomChatMute`, `DirectMessage` *(Phase 2/Could)* | `Room` 1:N `ChatMessage`; `ChatMessage` 1:N `ChatReaction`; `Room` 1:N `RoomChatMute`. |
| `MOD-08` (`SOC`) | `UserConnection` (Follow / Friend Request), `UserBlock` | `Account` M:N `Account` via `UserConnection` (status: pending/accepted/following); `Account` M:N `Account` via `UserBlock`. |
| `MOD-09` (`NOTIF`) | `Notification`, `NotificationPreference` | `Account` 1:N `Notification`; `Account` 1:1 `NotificationPreference`. |
| `MOD-10` (`MODR`) | `AbuseReport`, `ModerationAction`, `AuditLogEntry`, `PlatformConfig` | `Account` (Reporter) 1:N `AbuseReport`; `AbuseReport` 1:N `ModerationAction`; `Account` (Actor) 1:N `AuditLogEntry` (append-only). |

### 3.2 Data Ownership & Access Responsibilities

- **Strict Module-Owned Data Access:** Only a module's own Repository/Data-Access component queries its underlying persistence records. Cross-module reads/writes (e.g., `MOD-06` checking if user A blocked user B before admitting a room join) MUST invoke the owning module's Service interface (`SocialService.isBlocked(a, b)`), never reaching directly into another module's storage layer.
- **Durable vs. Ephemeral Split:**
  - **MySQL owns durable state:** Accounts, encrypted tokens, profiles, playlists, friendships/blocks, room configuration, bans, chat history (bounded retention), abuse reports, and immutable audit logs.
  - **Redis (or ephemeral memory store) owns high-churn real-time state:** Active room `PlaybackState` (`mediaId`, `status`, `basePositionMs`, `serverTimestamp`, `sequenceId`), live socket-to-user presence, active typing indicators, slow-mode cooldowns, and cached external catalog search responses.
- **No Copyrighted Media Assets Stored:** User-uploaded images (avatars, custom playlist covers) store only safe object-storage keys/URLs (`EXT-006`) in MySQL; third-party music/video items store only canonical external provider IDs (`provider`, `externalId`, `type`) and permissible short-lived metadata cache.
- **Account Deletion & Retention Ownership (`FR-AUTH-008`, `NFR-PRIV-004`):** Deleting an account immediately revokes `SessionToken` and `ProviderConnection` OAuth secrets, purges PII (`Account`, `UserProfile`, `ListeningHistoryEntry`), removes personal `Playlist`/`UserConnection`/`UserBlock` rows, transfers or closes active `Room` instances, and retains anonymized references inside `AuditLogEntry` / `AbuseReport` for compliance.

---

## 4. External Integrations Architecture (Task 6)

| Integration | Candidate Services | Architectural Pattern | Licensing, ToS & Technical Constraints |
| :--- | :--- | :--- | :--- |
| **`EXT-001` Music Streaming** | **Architecture:** Provider-independent adapter (`AD-004b`)<br>**Dev Candidate:** Jamendo (subject to track licensing)<br>**Policy-Gated Candidates:** Spotify Web API/SDK | **Split Client/Server Adapter:**<br>- Server handles OAuth exchange (`FR-PLAY-001`), encrypted token storage (`NFR-SEC-006`), catalog search proxying & Redis caching (`NFR-SCAL-004`).<br>- Client loads official SDK (`IPlaybackAdapter`) for direct streaming (`FR-PLAY-003`). | - Do **not** assume commercial streaming or synchronized playback permissions; final production audio provider selection remains **pending licensing verification** (`AD-004b`).<br>- Spotify SDK requires Premium account (`TC-002`) and strict brand marks (`NFR-COMP-002`).<br>- Mobile browser EME restrictions handled via capability detection (`NFR-PORT-002`). |
| **`EXT-002` Watch-Together Video** | **Policy-Gated Candidates:** YouTube IFrame Player API, Vimeo Player SDK (or licensed embeds) | **Server Validation + Client Embed:**<br>- Server validates pasted URLs (`FR-PLAY-009`) and queries metadata/embeddability (`status.embeddable`).<br>- Client mounts official `IFrame` player with JS API control hooks (`playVideo`, `pauseVideo`, `seekTo`, `getCurrentTime`). | - Kept strictly subject to each provider's developer policies without assuming commercial or unrestricted sync permissions (`AD-004b`).<br>- YouTube Data API daily unit quotas (`TC-005`) mitigated via caching (`NFR-SCAL-004`); ad-induced viewer drift (`TC-004`) mitigated via post-ad resync (`FR-ROOM-006`). |
| **`EXT-003` Auth Identity** | Google OIDC, Spotify OAuth 2.0 | Server-side Authorization Code flow with **PKCE** and cryptographic `state` parameter (`NFR-SEC-006`). | - Separate "Sign-In" scopes (email/profile) from "Playback Linking" scopes (`streaming`, `user-read-playback-state`) so users can sign in without linking music until needed. |
| **`EXT-004` Real-Time Transport** | Self-hosted Socket.IO + Staged Redis-Compatible Adapter (`AD-002`) | Integrated Node.js WebSocket/Socket.IO gateway with in-memory adapter in local dev and staged Redis-compatible pub/sub for horizontal fan-out (`NFR-SCAL-001`, `NFR-AVAIL-003`). | - Must tolerate corporate proxies/mobile drops via Socket.IO reconnection backoff (`NFR-AVAIL-003`). |
| **`EXT-005` Email Delivery** | **Dev:** Local email adapter<br>**Prod:** Managed interface (`AD-004c`, vendor TBD) | Asynchronous **`IEmailAdapter`** behind a service queue/retry wrapper (`FR-NOTIF-004`); production vendor selection deferred until deployment planning. | - Must not block HTTP signup/reset requests; log delivery errors with correlation IDs. |
| **`EXT-006` Asset Storage** | **Dev:** Local file storage adapter<br>**Prod:** Managed object storage interface (`AD-004c`, vendor TBD) | **`IStorageAdapter`** with server-side MIME/magic-byte validation + EXIF strip (`NFR-SEC-007`) for user avatars/playlist covers; production vendor deferred to deployment planning. | - Zero executable uploads; supports immediate asset key purge for DMCA/abuse takedown (`NFR-COMP-004`). |
| **`EXT-007` Content Filter** | Local rule/profanity filter + optional moderation API | Synchronous pre-check hook inside `ChatService` and `ProfileService` before persisting/broadcasting user text. | - Must avoid false-positive blocking of legitimate song/artist titles (`EXT-007` risk). |

---

## 5. Security Architecture Overview (Task 7)

Security spans both frontend and backend layers and satisfies `NFR-SEC-001`–`NFR-SEC-009` and `NFR-PRIV-001`–`NFR-PRIV-006`:

1. **Transport & Perimeter (`NFR-SEC-001`):** TLS 1.2+/1.3 terminated at reverse proxy/load balancer with HSTS (`Strict-Transport-Security`), strict CORS origin allowlist, and `helmet` CSP headers permitting only trusted `EXT-001`/`EXT-002` SDK/embed scripts and frames.
2. **Authentication & Session Lifecycle (`NFR-SEC-002`, `NFR-SEC-003`):**
   - Passwords hashed with **Argon2id** (`FR-AUTH-001`); reset/verification tokens stored as SHA-256 hashes.
   - Short-lived signed **JWT Access Token** (≤ 15 min) + opaque revocable **Refresh Token** stored in **`HttpOnly`, `Secure`, `SameSite=Lax` cookie**; cookie-backed `/api/v1/auth/refresh` and `/logout` endpoints enforce strict **`Origin`/`Referer` allowlist validation + required `X-CSRF-Protection: 1` custom header** to prevent CSRF.
   - **TOTP MFA** (`FR-AUTH-009`) optional for `ROLE-02`, mandatory for `ROLE-05`/`ROLE-06`; password verification emits a short-lived `mfaChallengeToken` (5-min TTL, single-use) when MFA is required, preventing full session issuance until `/auth/mfa/verify` succeeds.
3. **Authorization & RBAC (`NFR-SEC-004`):**
   - Global role guard middleware (`ROLE-02`, `ROLE-05`, `ROLE-06`) + resource ownership/relationship guards (Playlist owner/collaborator, Friends-Only social check, User Block filter) + Socket.IO room role guard (`ROLE-03` Host, `ROLE-04` Co-Host).
4. **Encrypted External OAuth Vault (`NFR-SEC-006`):**
   - Third-party provider `access_token` and `refresh_token` encrypted at rest using **AES-256-GCM** with envelope/KMS key management; short-lived playback token handed only to the owning user's browser SDK session when needed, never to other room participants.
5. **Input Validation, XSS & Upload Defense (`NFR-SEC-007`):**
   - Strict Zod/schema validation on all REST bodies, query params, and Socket.IO payloads; parameterized SQL queries; React JSX escaping + server-side text normalization; magic-byte verification and metadata stripping on avatar/cover uploads.
6. **Rate Limiting & Anti-Abuse (`NFR-SEC-005`):**
   - Tiered Redis-backed rate limiters: Auth endpoints (login/register/reset), Discovery search (protecting external quotas), Room creation/invites, Chat message burst + Host slow mode.
7. **Privacy & Auditability (`NFR-PRIV-*`, `NFR-SEC-008`, `NFR-SEC-009`):**
   - Server-side DTO projection strips emails, IPs, private rooms, hidden listening activity, and blocked users' content before response/broadcast; append-only `AuditLogEntry` records security, staff moderation, and admin config changes without secrets.

---

## 6. Phase 1 Requirement-to-Architecture Traceability Matrix

| Phase 1 Module / Category | Mapped Requirement IDs | Architectural Component(s) |
| :--- | :--- | :--- |
| **`MOD-01` (`AUTH`)** | `FR-AUTH-001`–`FR-AUTH-013` | `features/auth`, `AuthController`, `AuthService`, `Argon2id` + JWT/Refresh rotation, `mfaChallengeToken`, `EXT-003`/`EXT-005`, Legal public routes |
| **`MOD-02` (`PROF`)** | `FR-PROF-001`–`FR-PROF-007` | `features/profile`, `ProfileController`, `ProfileService`, `EXT-006` image upload validator, `SocialService` privacy filter |
| **`MOD-03` (`DISC`)** | `FR-DISC-001`–`FR-DISC-007` | `features/discovery`, `DiscoveryController`, `DiscoveryService`, Redis search cache, `RoomService` directory queries |
| **`MOD-04` (`PLAY`)** | `FR-PLAY-001`–`FR-PLAY-009` | `MediaPlayerHost` Mini-Player, `IPlaybackAdapter` (Spotify/YouTube/Vimeo/HtmlAudio), `IntegrationController`, AES-256-GCM OAuth Vault, URL validator |
| **`MOD-05` (`PLST`)** | `FR-PLST-001`–`FR-PLST-008` | `features/playlists`, `PlaylistController`, `PlaylistService`, `EXT-006` cover upload, `DiscoveryService` availability check, `RoomService` queue push |
| **`MOD-06` (`ROOM`)** | `FR-ROOM-001`–`FR-ROOM-012` | `features/rooms`, `Client Sync Timer`, `RoomController`, `RoomService`, Socket.IO `roomEvents`/`syncEvents`, Redis `PlaybackState`, 3-min grace & idle sweepers |
| **`MOD-07` (`CHAT`)** | `FR-CHAT-001`–`FR-CHAT-008` | `features/chat`, `ChatService`, Socket.IO `chatEvents`, Redis slow-mode/rate limiter, `EXT-007` filter, `SocialService` block filter (`FR-CHAT-008` Phase 2 extension) |
| **`MOD-08` (`SOC`)** | `FR-SOC-001`–`FR-SOC-008` | `features/social`, `SocialController`, `SocialService`, MySQL `UserConnection`/`UserBlock` transactions, Socket.IO `presenceEvents` |
| **`MOD-09` (`NOTIF`)** | `FR-NOTIF-001`–`FR-NOTIF-004` | `features/notifications`, `NotificationController`, `NotificationService`, Internal `EventBus`, Socket.IO `user:<id>`, `EXT-005` async email adapter |
| **`MOD-10` (`MODR`)** | `FR-MODR-001`–`FR-MODR-005` | `features/moderation`, `ModerationController`, `ModerationService`, `requireRole(ROLE-05/06)`, immutable `AuditLogEntry`, forced room/socket revocation |
| **Performance & Scalability** | `NFR-PERF-001`–`005`, `NFR-SCAL-001`–`004` | React code-splitting + TanStack Query, Redis API/metadata cache & `PlaybackState`, Socket.IO Redis Adapter (`AD-002`), paginated APIs, drift hysteresis |
| **Availability & Compatibility** | `NFR-AVAIL-001`–`004`, `NFR-PORT-001`–`003` | `/api/v1/health`, provider fault isolation (`ExternalProviderError`), Socket.IO backoff + catch-up, MySQL backups, adapter isolation, evergreen browser support |
| **Security & Privacy** | `NFR-SEC-001`–`009`, `NFR-PRIV-001`–`006` | TLS 1.3/HSTS, Helmet CSP, Argon2id, `HttpOnly`/CSRF refresh rotation, RBAC + block checks, AES-256-GCM vault, Zod/SQL params, DTO PII masking, erasure/export |
| **Compliance, Usability & Maint.** | `NFR-COMP-001`–`004`, `NFR-USAB-001`–`005`, `NFR-MAINT-001`–`004` | Direct browser-to-CDN streams (`TC-001`), provider attribution/marks, WCAG 2.1 AA + Tailwind `360px`–`1920px` + UTF-8 + `prefers-reduced-motion`, structured logs, `/api/v1` |
