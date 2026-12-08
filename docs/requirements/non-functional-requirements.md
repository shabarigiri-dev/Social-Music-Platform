# Non-Functional Requirements Specification

**Document ID:** `REQ-DOC-NFR-001`  
**Phase:** Phase 1 — Requirement Analysis  
**Status:** Approved (Baseline v1.0 — Audit Corrections & Defaults Applied)  
**Related Documents:**
- [requirements.md](./requirements.md)
- [user-roles.md](./user-roles.md)
- [application-modules.md](./application-modules.md)
- [functional-requirements.md](./functional-requirements.md)

---

## 1. Conventions & Classification Legend

- **Requirement ID Format:** `NFR-<CATEGORY>-<NNN>`
- **Classification:**
  - **Confirmed:** Directly required by the project concept (e.g., real-time sync, legal playback, web platform, security/privacy).
  - **Assumption:** Industry-standard quantitative targets or operational baselines proposed for stakeholder validation (`ASM-xxx`, `CLQ-xxx`).

---

## 2. Performance & Synchronization (`PERF`)

### `NFR-PERF-001` — Web Application Responsiveness & UI Latency
- **Classification:** Assumption (`ASM-011`) | **Impacted Modules:** All (`MOD-01`–`MOD-10`)
- **Description:** Core authenticated UI interactions (page transitions, modal opens, playlist edits, player transport clicks) shall feel responsive to users.
- **Target Metric:** Initial interactive view load ≤ 2.5 seconds on baseline broadband (≥ 10 Mbps download, < 50 ms RTT); local UI interaction feedback ≤ 100 ms; standard REST/API responses ≤ 300 ms at P95 (excluding external provider latency).
- **Acceptance Criteria:** Measured via synthetic performance testing and browser performance profiling under baseline load.

### `NFR-PERF-002` — Discovery & Search Response Time
- **Classification:** Assumption (`ASM-011`) | **Impacted Modules:** `MOD-03`, `MOD-05`
- **Description:** Catalog search and discovery feed requests shall return cached or proxied external catalog results quickly without blocking the UI.
- **Target Metric:** Search results rendered within ≤ 1.5 seconds at P95; cached discovery feeds within ≤ 500 ms at P95.
- **Acceptance Criteria:** Search input debouncing and loading skeletons prevent UI freeze during external provider calls.

### `NFR-PERF-003` — Room Playback Synchronization Broadcast Latency
- **Classification:** Confirmed (Target Metric Assumed `ASM-011`) | **Impacted Modules:** `MOD-06`, `MOD-04`
- **Description:** Authoritative playback state changes initiated by the Room Host (play, pause, seek, track change) shall propagate to all connected participants with minimal delay.
- **Target Metric:** Server-to-client state broadcast ≤ 300 ms at P95 under normal broadband network conditions.
- **Acceptance Criteria:** Automated real-time WebSocket/pub-sub latency tests across simulated room participants confirm P95 propagation ≤ 300 ms.

### `NFR-PERF-004` — Playback Drift Tolerance & Convergence
- **Classification:** Confirmed (Target Metric Assumed `ASM-011`) | **Impacted Modules:** `MOD-06`, `MOD-04`
- **Description:** Synchronized participants shall remain closely aligned on the media timeline without constant micro-seeking jitter.
- **Target Metric:** Steady-state playback drift across participants ≤ 1,000 ms (1.0 s) for music and ≤ 500 ms for watch-together video (subject to external SDK seek granularity); automatic drift correction triggers only when drift exceeds threshold (e.g., > 1,500 ms).
- **Acceptance Criteria:** Drift simulation tests verify automatic convergence within 3 seconds of a > 2 s induced offset without audio/video stutter loops.

### `NFR-PERF-005` — Real-Time Chat & Presence Delivery Latency
- **Classification:** Confirmed (Target Metric Assumed `ASM-011`) | **Impacted Modules:** `MOD-07`, `MOD-06`, `MOD-08`, `MOD-09`
- **Description:** Chat messages, reactions, and room presence updates shall be delivered in near real time.
- **Target Metric:** End-to-end delivery latency ≤ 250 ms at P95 within an active room.
- **Acceptance Criteria:** Real-time messaging load tests verify P95 delivery within threshold.

---

## 3. Scalability & Capacity (`SCAL`)

### `NFR-SCAL-001` — Concurrent Users & Active Rooms
- **Classification:** Assumption / Needs Clarification (`CLQ-013`) | **Impacted Modules:** `MOD-06`, `MOD-07`, All
- **Description:** The platform shall support horizontal scaling of stateless API and stateful real-time room/chat connections to accommodate growth.
- **Target Metric:** Baseline MVP target (Assumed pending `CLQ-013`): at least 1,000 concurrent connected users and 100 concurrent active rooms without degradation beyond `NFR-PERF-*` bounds.
- **Acceptance Criteria:** Load testing demonstrates linear/graceful behavior up to the confirmed concurrency target.

### `NFR-SCAL-002` — Per-Room Participant & Queue Capacity Limits
- **Classification:** Assumption / Needs Clarification (`CLQ-013`) | **Impacted Modules:** `MOD-06`, `MOD-07`
- **Description:** Listening and watch-together rooms shall enforce configurable upper bounds on simultaneous participants and queued media items to prevent broadcast amplification abuse and UI degradation.
- **Target Metric:** Default configurable ceiling of 50 participants per room (adjustable up to platform max, e.g., 200) and 200 items per room queue.
- **Acceptance Criteria:** Room join requests beyond capacity receive a clear "Room Full" response; queue additions beyond limit are rejected cleanly.

### `NFR-SCAL-003` — Playlist & Social Graph Bounds
- **Classification:** Assumption (`ASM-011`) | **Impacted Modules:** `MOD-05`, `MOD-08`
- **Description:** Lists (playlist items, chat history, follower lists, discovery feeds) shall use pagination or bounded windows rather than unbounded payloads.
- **Target Metric:** API list endpoints return paginated chunks (default 20–50 items); playlists support at least 500 items with smooth virtualized/paginated rendering.
- **Acceptance Criteria:** Large playlists and social lists do not cause browser memory exhaustion or > 1 s render blocking.

### `NFR-SCAL-004` — External API Quota Protection
- **Classification:** Confirmed (`TC-005`) | **Impacted Modules:** `MOD-03`, `MOD-04`
- **Description:** Metadata lookups and catalog searches shall apply caching, request coalescing, and per-user rate throttling to remain within third-party provider API rate limits.
- **Target Metric:** Cache hit ratio ≥ 70% for repeated track/artist metadata lookups; zero cascading failures when external provider returns HTTP 429.
- **Acceptance Criteria:** Simulated HTTP 429 from an external provider triggers exponential backoff/cached fallback and displays a graceful notice rather than a 500 error.

---

## 4. Availability & Reliability (`AVAIL`)

### `NFR-AVAIL-001` — Service Availability Target
- **Classification:** Assumption (`ASM-012`) | **Impacted Modules:** All
- **Description:** Core platform services (authentication, profiles, playlists, rooms, chat) shall maintain high availability.
- **Target Metric:** ≥ 99.5% monthly uptime for MVP (excluding scheduled maintenance and upstream third-party media provider outages).
- **Acceptance Criteria:** Health check endpoints monitor core services and trigger alerts on downtime.

### `NFR-AVAIL-002` — Graceful Degradation on External Provider Outage
- **Classification:** Confirmed (`TC-005`) | **Impacted Modules:** `MOD-03`, `MOD-04`, `MOD-06`
- **Description:** If one integrated media provider experiences an outage or rate-limit event, other platform modules (chat, profiles, other providers) shall remain operational.
- **Target Metric:** Provider failure isolates to affected media items with zero full-page crashes.
- **Acceptance Criteria:** Chaos/fault-injection testing disabling one provider leaves authentication, chat, playlists, and other providers functional.

### `NFR-AVAIL-003` — Real-Time Connection Resilience & Reconnection
- **Classification:** Confirmed | **Impacted Modules:** `MOD-06`, `MOD-07`
- **Description:** Transient network drops on a client shall automatically trigger reconnection with exponential backoff and full room state/playback resynchronization upon reconnect.
- **Target Metric:** Client attempts automatic reconnect within 1–5 seconds; restores room playback sync (`FR-ROOM-008`) within 2 seconds of re-establishing socket connection.
- **Acceptance Criteria:** Disconnecting and reconnecting network during a live room restores chat stream and sync position automatically without requiring manual page reload.

### `NFR-AVAIL-004` — Data Durability & Backup
- **Classification:** Assumption (`ASM-012`) | **Impacted Modules:** `MOD-01`, `MOD-02`, `MOD-05`, `MOD-10`
- **Description:** Persistent user accounts, profiles, playlists, and moderation records shall be backed up regularly with verified restore procedures.
- **Target Metric:** Automated daily backups with RPO ≤ 24 hours and RTO ≤ 4 hours.
- **Acceptance Criteria:** Periodic backup restoration drills succeed without data corruption.

---

## 5. Security Requirements (`SEC`)

### `NFR-SEC-001` — Transport Encryption (TLS)
- **Classification:** Confirmed | **Impacted Modules:** All
- **Description:** All client-to-server HTTP traffic, real-time WebSocket connections, and server-to-external-API communications shall be encrypted in transit.
- **Target Metric:** TLS 1.2+ (TLS 1.3 preferred) enforced on all endpoints; plaintext HTTP redirected to HTTPS with HSTS enabled.
- **Acceptance Criteria:** SSL/TLS configuration scan reports zero insecure protocol versions or weak ciphers.

### `NFR-SEC-002` — Password & Credential Hashing
- **Classification:** Confirmed | **Impacted Modules:** `MOD-01`
- **Description:** User passwords and sensitive recovery tokens shall never be stored in plaintext.
- **Target Metric:** Passwords hashed using a modern memory-hard algorithm (Argon2id preferred, or bcrypt with cost ≥ 12) with unique per-user salts; reset/verification tokens stored as cryptographic hashes.
- **Acceptance Criteria:** Inspection of credential persistence confirms salted strong hashes and zero plaintext secrets.

### `NFR-SEC-003` — Session Security & Token Lifecycle
- **Classification:** Confirmed | **Impacted Modules:** `MOD-01`, `MOD-06`, `MOD-07`
- **Description:** Authentication tokens/cookies and WebSocket handshakes shall be protected against hijacking, CSRF, and replay.
- **Target Metric:** Cookies marked `HttpOnly`, `Secure`, and `SameSite=Lax` (or `Strict`); short-lived access tokens (≤ 15 minutes default, configurable ceiling 60 minutes) with revocable refresh tokens; WebSocket connections authenticated during handshake and terminated on session revocation.
- **Acceptance Criteria:** Security tests confirm CSRF protection, expired token rejection, and immediate invalidation after logout (`FR-AUTH-006`).

### `NFR-SEC-004` — Role-Based Access Control (RBAC) & Object-Level Authorization
- **Classification:** Confirmed | **Impacted Modules:** All
- **Description:** Every API endpoint and real-time room/chat action shall enforce server-side authentication, role verification (`user-roles.md`), and resource ownership checks (preventing IDOR/BOLA).
- **Target Metric:** 100% server-side enforcement; zero reliance on client-side UI hiding for security.
- **Acceptance Criteria:** Authorization test suite verifies non-hosts cannot control room playback/kick users, and users cannot read/modify others' Private playlists or accounts.

### `NFR-SEC-005` — Brute-Force & Abuse Rate Limiting
- **Classification:** Confirmed | **Impacted Modules:** `MOD-01`, `MOD-06`, `MOD-07`, `MOD-10`
- **Description:** Authentication endpoints, password resets, room creation, invites, and chat submissions shall enforce rate limiting and abuse throttling.
- **Target Metric:** Failed login throttling/lockout after configurable threshold (e.g., 5–10 failed attempts); chat rate limits (e.g., max 5 messages / 5 seconds per user, configurable slow mode).
- **Acceptance Criteria:** Automated burst requests return HTTP 429 / socket throttle events without degrading service for other users.

### `NFR-SEC-006` — External Provider OAuth Token Protection
- **Classification:** Confirmed | **Impacted Modules:** `MOD-04`, `MOD-01`
- **Description:** Third-party OAuth access and refresh tokens linked to user accounts shall be encrypted at rest, scoped to minimum required permissions, and never exposed unnecessarily in logs or public APIs.
- **Target Metric:** AES-256-GCM (or equivalent authenticated encryption) at rest; strict OAuth `state` and PKCE validation to prevent OAuth CSRF/code-interception.
- **Acceptance Criteria:** Public user/room payloads never leak provider refresh tokens or client secrets.

### `NFR-SEC-007` — Input Validation, XSS & Injection Prevention
- **Classification:** Confirmed | **Impacted Modules:** All (`MOD-02`, `MOD-05`, `MOD-06`, `MOD-07` especially)
- **Description:** All user-supplied text (usernames, bios, playlist titles, room names, chat messages, search queries) and uploaded files (avatars, cover art) shall be strictly validated, parameterized, and output-escaped/sanitized.
- **Target Metric:** Zero raw HTML/script execution in chat/profiles; parameterized data access; Content-Security-Policy (CSP) headers enforced; uploaded images verified by magic bytes/MIME and stripped of executable metadata.
- **Acceptance Criteria:** OWASP XSS, SQLi/NoSQLi, and malicious file upload test payloads are rejected or neutralized safely.

### `NFR-SEC-008` — Security & Moderation Audit Logging
- **Classification:** Assumption (`ASM-004`) | **Impacted Modules:** `MOD-01`, `MOD-10`
- **Description:** Security-sensitive events (failed logins, password resets, MFA changes, provider link/unlink, role changes, moderation actions) shall be logged with correlation IDs and timestamps without logging raw passwords or OAuth tokens.
- **Target Metric:** 100% of critical security/admin events logged; zero secrets in application logs.
- **Acceptance Criteria:** Log audit confirms presence of required event fields and absence of credentials/tokens.

### `NFR-SEC-009` — Secret & Dependency Vulnerability Management
- **Classification:** Confirmed | **Impacted Modules:** All
- **Description:** API client secrets, signing keys, and encryption keys shall be managed via secure environment/secret configuration (never hardcoded in source), and third-party dependencies shall be scanned for known CVEs.
- **Target Metric:** Zero hardcoded secrets in repository; zero known Critical/High unmitigated CVEs in production dependencies.
- **Acceptance Criteria:** Secret scanning and dependency audit checks pass before release.

---

## 6. Privacy & Data Protection (`PRIV`)

### `NFR-PRIV-001` — Data Minimization & Purpose Limitation
- **Classification:** Confirmed | **Impacted Modules:** `MOD-01`, `MOD-02`, `MOD-04`
- **Description:** The platform shall collect only personal data strictly necessary for account identity, social features, and authorized media integrations.
- **Target Metric:** Minimal registration fields (email, username, password); optional profile attributes remain optional.
- **Acceptance Criteria:** Privacy review confirms no unnecessary PII collection or tracking by default.

### `NFR-PRIV-002` — User Privacy & Presence Enforcement
- **Classification:** Confirmed | **Impacted Modules:** `MOD-02`, `MOD-05`, `MOD-06`, `MOD-08`
- **Description:** User-configured privacy boundaries (Private profiles, Private playlists, Private rooms, hidden listening activity, and blocked users) shall be enforced strictly at the server/data boundary.
- **Target Metric:** 0% unauthorized leakage of private presence, room membership, or blocked user communications in API responses or WebSocket broadcasts.
- **Acceptance Criteria:** Integration tests verify private room details and hidden activity never appear in public directories, search, or friend presence payloads.

### `NFR-PRIV-003` — Confidential Handling of Moderation & Private Contexts
- **Classification:** Assumption (`ASM-003`) | **Impacted Modules:** `MOD-07`, `MOD-10`
- **Description:** Private rooms and non-reported private communications shall not be exposed to public directories or browsable by unauthorized staff; moderation access is scoped strictly to submitted incident reports.
- **Target Metric:** Staff access to reported content is logged (`NFR-SEC-008`) and restricted to `ROLE-05`/`ROLE-06`.
- **Acceptance Criteria:** Access controls and audit trails verify scoped access.

### `NFR-PRIV-004` — Right to Access, Export & Erasure (GDPR/CCPA Alignment)
- **Classification:** Assumption (`ASM-006`) / Approved Default (`CLQ-015`) | **Impacted Modules:** `MOD-01`, `MOD-02`, `MOD-05`
- **Description:** Users shall be able to permanently delete their accounts (`FR-AUTH-008`) and request export of their personal profile and playlist data (`FR-AUTH-012`), with clear privacy policy disclosure of data retention timelines.
- **Target Metric:** Account deletion purges/anonymizes PII within ≤ 30 days (immediate revocation of active access and OAuth tokens); data export generated in portable JSON format.
- **Acceptance Criteria:** Deletion and export workflows verified end-to-end across user profile, playlists, and token stores.

### `NFR-PRIV-005` — Minimum Age & Consent Disclosure
- **Classification:** Assumption (`ASM-013`) / Clarification (`CLQ-015`) | **Impacted Modules:** `MOD-01`
- **Description:** Registration shall present Terms of Service and Privacy Policy acceptance and enforce minimum age eligibility (e.g., 13+ or 16+ depending on jurisdiction).
- **Target Metric:** Explicit Terms/Privacy consent timestamp recorded at signup.
- **Acceptance Criteria:** Registration cannot complete without required policy acknowledgment.

### `NFR-PRIV-006` — Email & Sensitive PII Masking
- **Classification:** Confirmed | **Impacted Modules:** `MOD-01`, `MOD-02`, `MOD-08`
- **Description:** User email addresses, IP addresses, and OAuth identifiers shall never be exposed to other users in profiles, rooms, chat, or public APIs.
- **Target Metric:** Zero exposure of email/IP in public or peer-facing endpoints.
- **Acceptance Criteria:** API response inspection confirms only public handle/display name/avatar are returned to other users.

---

## 7. Legal & Licensing Compliance (`COMP`)

### `NFR-COMP-001` — Strict Prohibition of Copyrighted Media Hosting or Redistribution
- **Classification:** Confirmed (Core Constraint `TC-001`) | **Impacted Modules:** `MOD-04`, `MOD-05`, `MOD-06`
- **Description:** The application shall never store, cache raw audio/video streams, rip, transcode, or restream copyrighted music or video from platform servers. All playback must execute client-side via official provider SDKs/embeds using authorized user credentials or public licensed embeds.
- **Target Metric:** 0 bytes of copyrighted third-party audio/video files stored or proxied by platform infrastructure.
- **Acceptance Criteria:** Architecture and network inspection confirm media streams connect directly between client browser and authorized provider CDNs.

### `NFR-COMP-002` — Third-Party API Terms, Branding & Attribution Compliance
- **Classification:** Confirmed (`TC-005`) | **Impacted Modules:** `MOD-03`, `MOD-04`, `MOD-05`
- **Description:** All displayed metadata, cover art, previews, and embedded players shall retain required provider attribution, branding marks, unmodified player controls/overlays (where mandated by provider ToS), and deep links.
- **Target Metric:** 100% compliance with integrated provider developer guidelines (e.g., Spotify Developer Policy, YouTube API Terms of Service).
- **Acceptance Criteria:** UI compliance checklist verified against each chosen provider's branding and embedding guidelines before release.

### `NFR-COMP-003` — Sync-Playback Licensing Guardrails
- **Classification:** Confirmed (`TC-002`) | **Impacted Modules:** `MOD-04`, `MOD-06`
- **Description:** Each participant in a listening or watch-together room shall stream media independently through their own authorized client session/player synchronized via control metadata only (timestamps/track IDs), rather than broadcasting one user's audio/video stream to others.
- **Target Metric:** Only control state metadata (media ID, timestamp, play/pause) is transmitted via platform sync servers; no audio/video stream relaying.
- **Acceptance Criteria:** Packet/payload audit of room WebSocket traffic confirms zero media binary frames.

### `NFR-COMP-004` — DMCA / Abuse Takedown Readiness
- **Classification:** Assumption (`ASM-003`) | **Impacted Modules:** `MOD-10`, `MOD-02`, `MOD-05`
- **Description:** User-uploaded assets (avatars, custom playlist covers) and public user text shall support rapid reporting and removal (`MOD-10`) in response to copyright or abuse notices.
- **Target Metric:** Reported custom assets can be disabled/removed by `ROLE-05`/`ROLE-06` without deleting the underlying account unless escalated.
- **Acceptance Criteria:** Moderation removal immediately replaces/clears flagged image assets.

---

## 8. Usability & Accessibility (`USAB`)

### `NFR-USAB-001` — Responsive Multi-Viewport Web Design
- **Classification:** Confirmed | **Impacted Modules:** All
- **Description:** The web application shall be cleanly usable across desktop, laptop, tablet, and mobile browser viewports without horizontal overflow or inaccessible controls.
- **Target Metric:** Verified responsive layouts from 360 px mobile width to 1920+ px desktop width.
- **Acceptance Criteria:** Cross-viewport manual/automated UI checks pass for core journeys (`UJ-001`–`UJ-006`).

### `NFR-USAB-002` — Accessibility Compliance (WCAG 2.1 Level AA)
- **Classification:** Assumption (`ASM-014`) | **Impacted Modules:** All
- **Description:** The interface shall follow WCAG 2.1 AA standards including keyboard navigation, semantic landmarks, screen-reader ARIA labels (especially for player controls, chat updates, and sync status), and sufficient color contrast.
- **Target Metric:** Contrast ratio ≥ 4.5:1 for normal text (≥ 3:1 for large text/UI icons); 100% of core flows operable via keyboard alone.
- **Acceptance Criteria:** Automated accessibility audit (e.g., Lighthouse/axe) and keyboard-only walkthrough report zero critical violations.

### `NFR-USAB-003` — Clear Sync, Connection & Autoplay Feedback
- **Classification:** Confirmed (`TC-003`) | **Impacted Modules:** `MOD-04`, `MOD-06`
- **Description:** Users shall always see unambiguous visual indicators for room sync state (Synced / Buffering / Out of Sync / Click to Unmute-Join Audio) and provider connection status.
- **Target Metric:** Non-technical, actionable error and prompt copy across all playback states.
- **Acceptance Criteria:** Usability testing confirms new users understand how to enable browser audio and resync within 5 seconds.

### `NFR-USAB-004` — Real-Time Chat Readability & Motion Safety
- **Classification:** Assumption (`ASM-014`) | **Impacted Modules:** `MOD-07`, `MOD-02`
- **Description:** Rapid chat streams and floating emoji reactions shall not hijack scroll position when a user is reading earlier messages, and shall honor `prefers-reduced-motion` / user motion settings.
- **Target Metric:** Smart auto-scroll pauses when scrolled up and offers a "Jump to latest" indicator; reduced-motion disables floating animations.
- **Acceptance Criteria:** Tested under high-frequency room chat bursts and OS reduced-motion mode.

### `NFR-USAB-005` — Internationalization Readiness (UTF-8 & Timestamps)
- **Classification:** Assumption (`ASM-014`) | **Impacted Modules:** All
- **Description:** All text fields, track titles, and chat messages shall fully support UTF-8 (including emojis and non-Latin scripts) and display timestamps in the user's local timezone.
- **Target Metric:** Full Unicode support across storage, API, real-time chat, and UI rendering.
- **Acceptance Criteria:** Multi-language track names and emoji messages render without mojibake or truncation errors.

---

## 9. Compatibility & Portability (`PORT`)

### `NFR-PORT-001` — Modern Web Browser Support
- **Classification:** Confirmed | **Impacted Modules:** All
- **Description:** The application shall support the latest two major versions of evergreen desktop and mobile browsers: Google Chrome, Mozilla Firefox, Apple Safari, and Microsoft Edge.
- **Target Metric:** Full core functionality verified on latest Chrome, Firefox, Safari, and Edge.
- **Acceptance Criteria:** Cross-browser test matrix passes for auth, discovery, playback, rooms, and chat.

### `NFR-PORT-002` — External Media SDK Browser Compatibility
- **Classification:** Confirmed (`TC-002`) | **Impacted Modules:** `MOD-04`
- **Description:** Playback adapters shall detect browser EME/DRM or SDK limitations (e.g., mobile browser restrictions on specific third-party Web Playback SDKs) and gracefully switch to supported playback/preview fallbacks.
- **Target Metric:** Unsupported browser/SDK combinations fail gracefully with an informative notice rather than an unhandled exception.
- **Acceptance Criteria:** Verified on desktop and mobile Safari/Chrome where SDK capabilities differ.

### `NFR-PORT-003` — Clean Separation of Frontend, Backend & Provider Adapters
- **Classification:** Confirmed (Project Rule #5) | **Impacted Modules:** All
- **Description:** Frontend presentation, backend business/sync services, and external provider integrations shall maintain clean contractual separation so individual media providers can be added or replaced with minimal impact.
- **Target Metric:** Provider-specific logic encapsulated behind adapter boundaries (`MOD-04`).
- **Acceptance Criteria:** Adding or disabling a provider does not require altering core room synchronization logic.

---

## 10. Maintainability & Observability (`MAINT`)

### `NFR-MAINT-001` — Modularity & Automated Testing Standards
- **Classification:** Confirmed (Project Rule #6) | **Impacted Modules:** All
- **Description:** Modules (`MOD-01`–`MOD-10`) shall maintain clear boundaries with automated unit, integration, and end-to-end verification covering critical flows (auth, RBAC, playback sync state machine, chat moderation).
- **Target Metric:** ≥ 80% test coverage on core domain/sync logic; automated verification gate prior to phase sign-off.
- **Acceptance Criteria:** CI/test runner executes without errors and meets agreed coverage thresholds.

### `NFR-MAINT-002` — Structured Logging & Request Correlation
- **Classification:** Assumption (`ASM-012`) | **Impacted Modules:** All
- **Description:** Backend services and real-time room engines shall emit structured logs with request/room correlation IDs (excluding PII/secrets per `NFR-SEC-008`).
- **Target Metric:** 100% of errors and room lifecycle transitions logged in structured format (e.g., JSON).
- **Acceptance Criteria:** Logs allow tracing a user or room incident end-to-end across HTTP and real-time events.

### `NFR-MAINT-003` — Operational Health Metrics & Alerting
- **Classification:** Assumption (`ASM-012`) | **Impacted Modules:** `MOD-04`, `MOD-06`, `MOD-07`, `MOD-10`
- **Description:** System health metrics (active WebSocket connections, active rooms, sync error rates, external provider API error/429 rates, auth failure spikes) shall be observable via health checks and metrics endpoints.
- **Target Metric:** Readiness/liveness endpoints respond within ≤ 500 ms; external provider failure rate spikes trigger operational alerts.
- **Acceptance Criteria:** Health endpoints reflect degraded external dependencies accurately.

### `NFR-MAINT-004` — API Versioning & Documentation
- **Classification:** Assumption (`ASM-012`) | **Impacted Modules:** All
- **Description:** Backend HTTP APIs and real-time WebSocket event contracts shall be versioned and documented consistently with project requirements.
- **Target Metric:** Explicit API prefix/versioning and documented event schemas defined in subsequent Design phases.
- **Acceptance Criteria:** API contract documentation exists prior to implementation phases.
