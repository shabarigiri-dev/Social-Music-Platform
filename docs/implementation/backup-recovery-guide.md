# Backup & Recovery Guide

## 1. MySQL Relational Data Backup (`social_platform_prod` / `social_platform_dev`)

### Automated Daily Logical Backup (`mysqldump`)
Schedule via cron or managed database snapshots using consistent InnoDB snapshots (`--single-transaction`):

```bash
mysqldump -h 127.0.0.1 -u social_prod_user -p \
  --single-transaction --routines --triggers --set-gtid-purged=OFF \
  social_platform_prod | gzip > backup_social_$(date +%F_%H%M).sql.gz
```

*(Recommended retention: 7 daily + 4 weekly encrypted backups stored off-host in S3/R2.)*

### Restore Procedure
1. Quiesce backend traffic / scale backend replicas to `0`.
2. Restore the snapshot into target empty UTF-8mb4 schema:
   ```bash
   gunzip < backup_social_YYYY-MM-DD_HHMM.sql.gz | mysql -h <host> -u <user> -p social_platform_prod
   ```
3. Verify schema migration alignment:
   ```bash
   npx prisma migrate status
   ```
4. Restart backend and check `/api/v1/health/ready`.

---

## 2. User-Uploaded Media (`uploads/` or Object Storage)

- Avatars (`/uploads/avatars/*`) and playlist covers (`/uploads/covers/*`) live on the `backend_uploads` Docker volume (or S3/R2 bucket when `AD-004c` managed storage is enabled).
- Back up `/app/uploads` nightly via `rsync` or bucket replication.

---

## 3. Ephemeral Room State & Sessions

- **Redis / Ephemeral Store (`AD-002`):** Holds only transient playback timestamps, MFA challenges (5-min TTL), and rate-limit buckets. Loss of Redis requires zero relational restoration; rooms gracefully initialize a paused baseline or hosts resume playback.
- **Session Secret Rotation:** Rotating `JWT_ACCESS_SECRET` invalidates short-lived access tokens cleanly (clients auto-refresh within `ACCESS_TOKEN_TTL_MIN`). Rotating `JWT_REFRESH_SECRET` or `SESSION` revocation forces clean re-authentication.
