# Security & Privacy Overview — SoundSync (`v1.0.0-rc1`)

**Release Date:** December 7, 2026

---

## Key Security Protections

- **Password & MFA Security:** Passwords are hashed using **Argon2id** (never stored in plain text). Optional **Two-Factor Authentication (TOTP)** encrypts authenticator secrets using AES-256-GCM.
- **Session & Browser Security:** Refresh sessions use `HttpOnly` cookies paired with token rotation, reuse detection, and `X-CSRF-Protection: 1` enforcement. Production cross-origin deployments use `SameSite=None; Secure` over HTTPS.
- **Zero Secret Leakage:** Client builds (`frontend/dist/`) contain **0** database URLs, JWT keys, or private credentials (`ZERO_SECRETS_IN_DIST` verified).
- **Database Protection:** All queries run through parameterized Prisma ORM calls; database accounts use least-privilege permissions strictly scoped to the platform database over TLS in cloud deployments.
- **Upload Safety:** User avatars and playlist covers are inspected by binary magic bytes (PNG, JPEG, WebP <= 2 MB) to reject disguised executable files.
- **Role-Based Access & Content Filtering:** Administrative moderation endpoints restrict access strictly to `PLATFORM_MOD` and `PLATFORM_ADMIN` (`403` otherwise); room chat blocks unsafe script phrases and hides messages from blocked users server-side.
- **Privacy Rights:** Users control visibility (`Public`, `Friends Only`, `Private`), can export personal data as JSON, and can permanently delete their accounts at any time.
