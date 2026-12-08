# Testing & Quality Assurance Guide

## Test Commands

| Scope | Directory | Command | What It Covers |
| :--- | :--- | :--- | :--- |
| **Backend Integration & Socket.IO** | `backend/` | `npm.cmd test` | 2 Vitest suites (`9` tests): health/readiness/OpenAPI, anti-enumeration registration, Argon2 login, refresh rotation + CSRF enforcement, RBAC 403s, sanitized validation errors, magic-byte PNG upload check, discovery/YouTube policy guard/playlist CRUD, friends/blocks/reports, Socket.IO auth handshake rejection, host-only sync control, drift broadcast, chat & XSS filter |
| **Frontend Component & UI** | `frontend/` | `npm.cmd test` | 1 Vitest + React Testing Library suite (`5` tests): Landing hero & CTAs, Register ToS validation, Login tab switching, 404 fallback, Authenticated Dashboard API rendering |
| **TypeScript Static Analysis** | `backend/` & `frontend/` | `npm.cmd run typecheck` | Strict TS checks (`noEmit`) across backend and frontend |
| **ESLint Code Quality** | `backend/` & `frontend/` | `npm.cmd run lint` | TypeScript ESLint + React Hooks rules (`0` errors / `0` warnings) |
| **Production Bundles** | `backend/` & `frontend/` | `npm.cmd run build` | Compiled JS server (`backend/dist`) + production Vite SPA (`frontend/dist`) |
| **Dependency Security Audit** | `backend/` & `frontend/` | `npm.cmd audit --omit=dev` | Production dependency vulnerability inspection |

---

## Test Hygiene Guarantees

- Backend tests run cleanly against local MySQL `social_platform_dev` using unique run-scoped identifiers (`alice_<tag>`, `host_<tag>`) and delete all created test accounts, rooms, playlists, and temporary uploaded PNGs in `afterAll`.
- Seeded demo catalog tracks (`cc-001`..`cc-007`) are preserved untouched across test runs.
