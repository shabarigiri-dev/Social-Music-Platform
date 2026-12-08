# Known Limitations & Media Licensing Boundaries — SoundSync (`v1.0.0-rc1`)

**Release Date:** December 7, 2026

---

## 1. Free-Tier Cloud Hosting Limitations (`$0` Plan)

1. **Inactivity Sleep & State Reset:** Render's Free Web Service spins down after 15 minutes of inactivity (~30–60s wakeup delay), which disconnects active Socket.IO rooms and resets in-memory state (room playback timers, slow-mode cooldowns, and rate-limit counters).
2. **Ephemeral Server Disk:** Custom image uploads (`STORAGE_DRIVER=disabled`) and transactional email (`EMAIL_DRIVER=console`) run in safe preview/guarded modes until optional free external services (**Cloudinary** for images, **Resend** for email) are configured.
3. **Database Quotas:** TiDB Cloud Starter (`$0`) caps free usage at **5 GiB** row storage and **50M Request Units/month** and closes idle connections (~340s / 30m); automated PITR backups require manual `mysqldump` exports.
4. **Hobby Usage Restriction:** **Vercel Hobby** restricts hosting to **personal, non-commercial use**.

## 2. Media Licensing & Playback Scope (`AD-004b`)

- Synchronized room playback is strictly limited to cleared Creative Commons (`SAMPLE_CC`) and Jamendo (`JAMENDO`) catalog tracks.
- Spotify, Apple Music, and arbitrary external media sites cannot be downloaded, proxy-streamed, or synced without verified commercial/developer licensing agreements.
- Validated YouTube and Vimeo links open via official provider embed players subject to each provider's Terms of Service.
