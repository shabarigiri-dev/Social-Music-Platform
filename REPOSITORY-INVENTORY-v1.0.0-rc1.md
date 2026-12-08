# Repository File Inventory — SoundSync v1.0.0-rc1

**Generated:** 2026-12-07T17:40:00+05:30
**Total Clean Handover Files:** 135
**Total Uncompressed Size:** 1294.79 KB

## Section Summary

- `backend/src/`: 40 files
- `backend/tests/`: 3 files
- `backend/prisma/`: 3 files
- `frontend/src/`: 21 files
- `docs/customer-delivery/`: 10 files
- `docs/implementation/`: 7 files
- `docs/requirements/` + `docs/architecture/`: 14 files

## Complete File List (Clean Release Scope)

| File Path | Size (Bytes) |
| :--- | ---: |
| `.agents/rules/rules instruct` | 643 |
| `.github/workflows/ci.yml` | 2027 |
| `.gitignore` | 528 |
| `backend/.env.example` | 1102 |
| `backend/.env.production.example` | 1862 |
| `backend/Dockerfile` | 773 |
| `backend/eslint.config.mjs` | 325 |
| `backend/package-lock.json` | 182804 |
| `backend/package.json` | 1375 |
| `backend/prisma/migrations/20261207110000_init_social_platform/migration.sql` | 30138 |
| `backend/prisma/schema.prisma` | 25201 |
| `backend/prisma/seed.ts` | 5618 |
| `backend/src/app.ts` | 8165 |
| `backend/src/common/errors/AppError.ts` | 1786 |
| `backend/src/common/events/eventBus.ts` | 1024 |
| `backend/src/common/middleware/auth.ts` | 2828 |
| `backend/src/common/middleware/errorHandler.ts` | 1240 |
| `backend/src/common/middleware/rateLimiter.ts` | 875 |
| `backend/src/common/middleware/requestId.ts` | 512 |
| `backend/src/common/middleware/validate.ts` | 1002 |
| `backend/src/common/security/crypto.ts` | 4147 |
| `backend/src/common/security/password.ts` | 992 |
| `backend/src/common/storage/ephemeralStore.ts` | 2399 |
| `backend/src/common/storage/prismaClient.ts` | 1212 |
| `backend/src/config/env.ts` | 2154 |
| `backend/src/integrations/email/emailAdapter.ts` | 2862 |
| `backend/src/integrations/media/mediaProviderAdapter.ts` | 7180 |
| `backend/src/integrations/mediaStorage/storageAdapter.ts` | 6091 |
| `backend/src/integrations/moderation/contentFilter.ts` | 1207 |
| `backend/src/modules/auth/auth.controller.ts` | 8512 |
| `backend/src/modules/auth/auth.routes.ts` | 4149 |
| `backend/src/modules/auth/auth.schemas.ts` | 1730 |
| `backend/src/modules/auth/auth.service.ts` | 24567 |
| `backend/src/modules/chat/chat.service.ts` | 6236 |
| `backend/src/modules/discovery/discovery.routes.ts` | 3456 |
| `backend/src/modules/discovery/discovery.service.ts` | 9790 |
| `backend/src/modules/index.ts` | 1530 |
| `backend/src/modules/moderation/moderation.routes.ts` | 10519 |
| `backend/src/modules/notifications/notifications.routes.ts` | 4281 |
| `backend/src/modules/playback/playback.routes.ts` | 4301 |
| `backend/src/modules/playlists/playlists.routes.ts` | 11235 |
| `backend/src/modules/profiles/profiles.controller.ts` | 3271 |
| `backend/src/modules/profiles/profiles.routes.ts` | 2117 |
| `backend/src/modules/profiles/profiles.schemas.ts` | 1115 |
| `backend/src/modules/profiles/profiles.service.ts` | 8776 |
| `backend/src/modules/rooms/rooms.routes.ts` | 7956 |
| `backend/src/modules/rooms/rooms.service.ts` | 27325 |
| `backend/src/modules/social/social.routes.ts` | 4699 |
| `backend/src/modules/social/social.service.ts` | 13173 |
| `backend/src/openapi/openapi.ts` | 11734 |
| `backend/src/realtime/socketServer.ts` | 16886 |
| `backend/src/server.ts` | 1310 |
| `backend/tests/adapters.unit.test.ts` | 2183 |
| `backend/tests/api.integration.test.ts` | 11367 |
| `backend/tests/realtime.test.ts` | 7474 |
| `backend/tsconfig.json` | 470 |
| `backend/vitest.config.mjs` | 216 |
| `deployment-plan.md` | 2467 |
| `deployment-readiness-report.md` | 5304 |
| `deployment-runbook.md` | 4031 |
| `docker-compose.prod.yml` | 1495 |
| `docs/architecture/architecture.md` | 20049 |
| `docs/architecture/backend-architecture.md` | 16485 |
| `docs/architecture/frontend-architecture.md` | 12782 |
| `docs/architecture/module-interaction.md` | 11283 |
| `docs/architecture/phase-2-audit-report.md` | 6853 |
| `docs/architecture/phase-2-recovery-report.md` | 16283 |
| `docs/architecture/system-architecture.mmd` | 3465 |
| `docs/architecture/technology-stack.md` | 12232 |
| `docs/customer-delivery/ADMIN-GUIDE.md` | 2080 |
| `docs/customer-delivery/DEPLOYMENT-DETAILS.md` | 2289 |
| `docs/customer-delivery/FEATURE-GUIDE.md` | 1546 |
| `docs/customer-delivery/FINAL-HANDOVER.md` | 2581 |
| `docs/customer-delivery/KNOWN-LIMITATIONS.md` | 1514 |
| `docs/customer-delivery/PRODUCT-OVERVIEW.md` | 1455 |
| `docs/customer-delivery/RELEASE-NOTES.md` | 1839 |
| `docs/customer-delivery/SECURITY-OVERVIEW.md` | 1507 |
| `docs/customer-delivery/TROUBLESHOOTING.md` | 1809 |
| `docs/customer-delivery/USER-GUIDE.md` | 3680 |
| `docs/implementation/api-documentation.md` | 5775 |
| `docs/implementation/backup-recovery-guide.md` | 1822 |
| `docs/implementation/database-documentation.md` | 3762 |
| `docs/implementation/environment-guide.md` | 2593 |
| `docs/implementation/local-setup-guide.md` | 2109 |
| `docs/implementation/production-deployment-guide.md` | 4008 |
| `docs/implementation/testing-guide.md` | 1757 |
| `docs/requirements/application-modules.md` | 18193 |
| `docs/requirements/functional-requirements.md` | 49524 |
| `docs/requirements/non-functional-requirements.md` | 28058 |
| `docs/requirements/phase-1-audit-report.md` | 28362 |
| `docs/requirements/requirements.md` | 27127 |
| `docs/requirements/user-roles.md` | 12182 |
| `free-tier-comparison.md` | 3621 |
| `frontend/.env.example` | 64 |
| `frontend/.env.production.example` | 368 |
| `frontend/Dockerfile` | 607 |
| `frontend/eslint.config.mjs` | 522 |
| `frontend/index.html` | 373 |
| `frontend/nginx.conf` | 1284 |
| `frontend/package-lock.json` | 145966 |
| `frontend/package.json` | 1129 |
| `frontend/src/App.test.tsx` | 5567 |
| `frontend/src/App.tsx` | 8107 |
| `frontend/src/core/api/client.ts` | 3397 |
| `frontend/src/core/api/healthClient.ts` | 650 |
| `frontend/src/core/realtime/socketClient.ts` | 2120 |
| `frontend/src/core/store/useAuthStore.ts` | 2446 |
| `frontend/src/core/store/usePlayerStore.ts` | 4435 |
| `frontend/src/features/auth/AuthPages.tsx` | 36427 |
| `frontend/src/features/discovery/DiscoveryPages.tsx` | 48283 |
| `frontend/src/features/index.ts` | 916 |
| `frontend/src/features/moderation/ModerationPage.tsx` | 7868 |
| `frontend/src/features/playlists/PlaylistsPages.tsx` | 21613 |
| `frontend/src/features/rooms/RoomsPages.tsx` | 69345 |
| `frontend/src/features/social/SocialPages.tsx` | 60200 |
| `frontend/src/index.css` | 23 |
| `frontend/src/main.tsx` | 328 |
| `frontend/src/shared/components/MediaPlayerHost.tsx` | 10436 |
| `frontend/src/shared/components/UIPrimitives.tsx` | 4284 |
| `frontend/src/shared/layouts/AppShell.tsx` | 11284 |
| `frontend/src/test/setup.ts` | 43 |
| `frontend/src/vite-env.d.ts` | 38 |
| `frontend/tsconfig.json` | 509 |
| `frontend/vercel.json` | 777 |
| `frontend/vite.config.ts` | 1111 |
| `frontend/vitest.config.ts` | 246 |
| `implementation-log.md` | 15630 |
| `mysql-setup-report.md` | 4664 |
| `phase-3-audit-report.md` | 3721 |
| `production-environment-guide.md` | 2632 |
| `production-security-audit.md` | 5838 |
| `progress.md` | 1957 |
| `README.md` | 7704 |
| `render.yaml` | 1113 |
| `rollback-plan.md` | 1468 |
