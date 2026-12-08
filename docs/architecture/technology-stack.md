# Technology Stack Evaluation & Architecture Decisions

**Document ID:** `ARCH-DOC-STACK-001`  
**Phase:** Phase 2 — System Architecture Design  
**Status:** Updated — Approved Decisions Recorded (Pending Final Phase 2 Review)  
**Related Documents:**
- [architecture.md](./architecture.md)
- [frontend-architecture.md](./frontend-architecture.md)
- [backend-architecture.md](./backend-architecture.md)
- [module-interaction.md](./module-interaction.md)
- [system-architecture.mmd](./system-architecture.mmd)

---

## 1. Overview

This document evaluates the project's preferred technology stack against the approved Phase 1 functional (`FR-*`) and non-functional (`NFR-*`) requirements, documents suitability, trade-offs, and concrete architectural recommendations without silently changing any preferred technology.

---

## 2. Evaluation of Preferred Technologies

| Layer | Preferred Choice | Verdict | Suitability Summary |
| :--- | :--- | :--- | :--- |
| **Frontend Library** | React.js | **Approved / Strong Fit** | SPA architecture preserves mounted media SDKs (`FR-PLAY-006`) across route changes and supports reactive real-time UI updates. |
| **Styling** | Tailwind CSS | **Approved / Strong Fit** | Rapid responsive layout (`NFR-USAB-001`), theme tokens (`FR-PROF-007`), and `motion-reduce` utilities (`NFR-USAB-004`). |
| **Language** | JavaScript or TypeScript | **Approved: TypeScript (`AD-001`)** | TypeScript confirmed across both React frontend and Node.js backend for shared API/Socket.IO contracts and type-safe sync state machines. |
| **Backend Runtime** | Node.js | **Approved / Strong Fit** | Non-blocking event loop excels at concurrent REST proxying, OAuth flows, and WebSocket fan-out; shares ecosystem with React. |
| **Backend Framework** | Express.js | **Approved / Fit with Discipline** | Lightweight, mature middleware pipeline for REST APIs, RBAC, validation, and rate limiting; requires strict modular layering and centralized async error handling. |
| **Primary Database** | MySQL | **Approved: MySQL + Staged Redis-Compatible Store (`AD-002`, `AD-004a`)** | MySQL via stable **Prisma ORM** (`AD-004a`) for permanent relational data; Redis-compatible storage staged (`AD-002`) with in-memory single-node dev fallback. |
| **Real-Time Engine** | Socket.IO | **Approved / Strong Fit** | Built-in room abstraction, reconnection with backoff (`NFR-AVAIL-003`), heartbeats, acknowledgements, and multi-node Redis adapter support. |
| **Version Control** | Git & GitHub | **Approved / Strong Fit** | Supports branch-based workflows, PR reviews, CI quality gates (`NFR-MAINT-001`), and dependency/secret scanning (`NFR-SEC-009`). |

---

## 3. Detailed Technology Evaluations & Trade-Offs

### 3.1 Frontend: React.js + Tailwind CSS + TypeScript (`AD-001` Approved)
- **Why React.js fits:**
  - **Persistent Media Shell (`FR-PLAY-006`):** Spotify Web Playback SDK and YouTube IFrame Player API require stable DOM/JS instances that survive page navigation. React's single-page root shell keeps the Player Host mounted while swapping Discovery, Profile, Playlist, and Room views.
  - **Real-Time State Rendering (`MOD-06`, `MOD-07`):** Virtual DOM reconciliation handles rapid chat bursts, reaction overlays, and participant presence changes cleanly alongside list virtualization for large playlists (`NFR-SCAL-003`).
  - **Trade-offs:** Client-side SPA bundles require code-splitting and route-level lazy loading to meet `NFR-PERF-001` (≤ 2.5 s initial interactive load), and public landing/legal SEO is minimal (acceptable since `CLQ-001` places core features behind login).
- **Why Tailwind CSS fits:**
  - Utility classes accelerate consistent responsive design (`360 px` to `1920+ px`, `NFR-USAB-001`), dark/light mode toggling (`FR-PROF-007`), and WCAG AA contrast tokens (`NFR-USAB-002`).
  - **Trade-offs:** Complex dynamic styles (e.g., player progress scrubbers) should be encapsulated into small reusable UI primitives to avoid cluttered JSX.
- **Decision `AD-001` (Approved) — TypeScript for Frontend & Backend:**
  - **Reason:** Playback synchronization events (`PLAY`, `PAUSE`, `SEEK`, `DRIFT_CORRECTION`), provider-independent media adapters (`EXT-001`, `EXT-002`), and strict RBAC payloads (`ROLE-01`–`ROLE-06`) benefit directly from compile-time type safety. Sharing TypeScript interface definitions between React and Node.js prevents client-server contract drift.
  - **Trade-off:** Adds compilation/`tsconfig` setup and minor type-authoring overhead compared to JavaScript, mitigated by cleaner refactoring across all 10 modules.

### 3.2 Backend: Node.js + Express.js
- **Why Node.js + Express.js fits:**
  - **I/O & Concurrency Profile:** The backend never transcodes or streams raw audio/video (`TC-001`, `NFR-COMP-001`). Workloads consist of lightweight REST CRUD, external API orchestration (`EXT-001`, `EXT-002`), OAuth token exchange, and Socket.IO event routing — all ideal for Node.js's asynchronous I/O model.
  - **Express.js Flexibility:** Composable middleware stack supports TLS/security headers (`helmet`), CORS, cookie parsing, schema validation, JWT/session verification, RBAC guards, and rate limiting (`NFR-SEC-001`–`007`).
  - **Trade-offs:** Express lacks built-in structure, DI, or validation, which can lead to "fat controllers" if unmanaged. We mitigate this via strict layered architecture (`Routes -> Middleware -> Controllers -> Services -> Repositories`) defined in [backend-architecture.md](./backend-architecture.md).

### 3.3 Database: MySQL + Staged Redis-Compatible Ephemeral Layer (`AD-002`, `AD-004a` Approved)
- **Why MySQL + Stable Prisma ORM Fits (`AD-004a`):**
  - Platform core domains — Accounts, Linked OAuth Tokens, User Profiles, Playlists & Ordered Items, Social Graph (Follows/Friends/Blocks), Room Metadata & Bans, Moderation Reports, and Audit Logs — are inherently relational with strict foreign-key and transactional requirements (e.g., blocking must atomically remove friendships and active invites per `FR-SOC-008`).
  - **Prisma Guardrail (`AD-004a`):** Use a **stable Prisma release** with established MySQL support; do not adopt early-access or experimental database features without explicit review.
- **Decision `AD-002` (Approved) — Staged Redis-Compatible Storage (with In-Memory Adapter Fallback for Local Dev):**
  - **Why MySQL alone has friction here:**
    1. **Playback Sync & Presence (`NFR-PERF-003`–`005`):** Querying or updating MySQL on every heartbeat, typing indicator, or timestamp sync tick creates unnecessary disk I/O and latency.
    2. **External API Quota Caching (`NFR-SCAL-004`):** Reaching ≥ 70% cache hit ratio on external search/track metadata requires fast TTL key-value caching.
    3. **Rate Limiting (`NFR-SEC-005`) & Horizontal Scaling (`NFR-SCAL-001`):** Multi-instance Express + Socket.IO scaling requires a shared Socket.IO pub/sub adapter and distributed rate-limit counters.
  - **Architectural Position (`AD-002`):** Retain **MySQL** as the sole permanent relational database. Introduce **Redis-compatible storage** in stages for temporary room state, caching, rate limiting, and Socket.IO coordination, behind an abstraction that allows an **in-memory adapter** for local single-node development.

### 3.4 Real-Time Communication: Socket.IO
- **Why Socket.IO fits:**
  - Native room/channel join-leave semantics (`room:<id>`), user-scoped notification channels (`user:<id>`), automatic reconnection with randomized exponential backoff (`NFR-AVAIL-003`), connection-state recovery, and per-event acknowledgements.
  - **Trade-offs:** Slightly larger packet overhead and custom protocol compared to raw `ws` WebSockets; well justified by reliability across corporate/mobile proxies and seamless `@socket.io/redis-adapter` horizontal scaling.

### 3.5 Version Control & Quality Workflow: Git + GitHub
- **Why Git + GitHub fits:**
  - Enables feature-branch development, pull-request code review, GitHub Actions CI for automated tests (`NFR-MAINT-001`), dependency vulnerability alerts (Dependabot), and secret scanning (`NFR-SEC-009`).

---

## 4. Recommended Supporting Libraries & Infrastructure (For Phase 3+ Implementation)

*(Listed as architectural categories/candidates; no packages installed in Phase 2.)*

| Concern | Recommended Category / Candidate | Mapped Requirements |
| :--- | :--- | :--- |
| **Frontend Routing & Data Fetching** | React Router + TanStack Query (or equivalent server-state cache) | `NFR-PERF-001`, `NFR-PERF-002` |
| **Frontend Client/UI State** | Lightweight store (Zustand or React Context + Reducer) for player/room state | `FR-PLAY-006`, `FR-ROOM-005` |
| **Frontend/Backend Validation** | Shared schema validation (e.g., Zod) | `NFR-SEC-007` |
| **MySQL Data Access** | **Prisma ORM** (stable MySQL release; no unreviewed early-access features per `AD-004a`) | `NFR-SEC-007`, `NFR-MAINT-001` |
| **Security & Auth** | `argon2` (Argon2id), JWT (`jose`/`jsonwebtoken`), `helmet`, `express-rate-limit` | `NFR-SEC-001`–`005` |
| **Logging & Observability** | Structured JSON logger (e.g., Pino/Winston) with correlation IDs | `NFR-MAINT-002`, `NFR-SEC-008` |
| **Object Storage (`EXT-006`)** | Interface-abstracted adapter: local storage in dev; managed object storage vendor deferred to deployment planning (`AD-004c`) | `FR-PROF-002`, `FR-PLST-001` |
| **Transactional Email (`EXT-005`)** | Interface-abstracted adapter: local email adapter in dev; managed email vendor deferred to deployment planning (`AD-004c`) | `FR-AUTH-004`, `FR-NOTIF-004` |

---

## 5. Architecture Decision Records (`AD-001`–`AD-004d`)

| Decision ID | Status | Approved Decision & Constraints | Impact & Reversibility |
| :--- | :---: | :--- | :--- |
| **`AD-001`** | **Approved** | Use **TypeScript** for both the React frontend and Node.js backend. | Shared DTO/event types across client and server; establishes TS toolchain for Phase 3+. |
| **`AD-002`** | **Approved** | Use **MySQL** as the permanent relational database and **Redis-compatible storage** (implemented in stages) for temporary room state, caching, rate limiting, and Socket.IO coordination, with an **in-memory adapter** allowed for local single-node development. | Satisfies `NFR-SCAL-001`, `NFR-SCAL-004`, `NFR-PERF-003` while keeping local setup lightweight and MySQL authoritative for durable state. |
| **`AD-003`** | **Approved** | Use a **Modular Monolith** backend architecture (single deployable Express + Socket.IO service with isolated `MOD-01`–`MOD-10` boundaries) for MVP. | Avoids premature microservice complexity while preserving clean extractability (`NFR-PORT-003`). |
| **`AD-004a`** | **Approved** | Use **Prisma ORM** (stable version with established MySQL support) for MySQL database access; do **not** adopt early-access database functionality without explicit review. | Governs Phase 3 schema/migration tooling and Repository implementation with strong type safety and SQLi protection (`NFR-SEC-007`). |
| **`AD-004b`** | **Approved** | Use a **provider-independent audio integration architecture**. Consider **Jamendo** for development subject to track licensing; keep **Spotify** and **YouTube** subject to their developer policies without assuming commercial streaming or synchronized playback permissions; leave final production audio provider selection **pending licensing verification**. | Decouples `MOD-04`/`MOD-06` from any single vendor (`NFR-PORT-003`, `NFR-COMP-001`–`003`) and prevents unverified commercial ToS assumptions. |
| **`AD-004c`** | **Approved** | Use **local email and file storage adapters** during development; design clean service interfaces for managed production email (`EXT-005`) and object storage (`EXT-006`); defer production vendor selection until deployment planning. | Enables zero-cost local development while guaranteeing seamless Phase 4/production vendor cutover. |
| **`AD-004d`** | **Approved** | Use a **single-region deployment architecture** for the MVP; avoid multi-region infrastructure initially; reassess scaling using actual **load-test results**. | Matches MVP launch target (`CLQ-013`: 1,000 concurrent users) without premature multi-region complexity; preserves horizontal scaling path via `AD-002`. |
