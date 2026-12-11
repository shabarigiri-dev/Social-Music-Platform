# Controlled Out-of-Band Production Migration Procedure (`SoundSync`)

- **Status:** Approved Architecture Pattern — **Do NOT create credentials, run migrations, or modify production data without explicit authorization.**
- **Target Database:** TiDB Cloud Starter (`social_platform_prod` over TLS port `4000`)
- **ORM / Migration Tool:** Prisma `6.19.3` (`AD-004a`)

---

## 1. Least-Privilege Database Account Separation

Render Free (`plan: free`) disables native `preDeployCommand` hooks and One-Off Jobs. To avoid granting table-altering DDL permissions to the always-on web runtime process—and to prevent re-running migrations on every 15-minute cold wake-up—[`render.yaml`](file:///c:/Users/welcome/Desktop/Social-Music-Platform/render.yaml#L11) sets `startCommand: npm run start`, and schema migrations run out-of-band under strict role separation:

| Role | Account Identity (TiDB Prefix Required) | Scoped Target | Exact Privileges | Where Used |
| :--- | :--- | :--- | :--- | :--- |
| **Application Runtime Account** | `'<cluster-prefix>.social_prod_user'@'%'` | `social_platform_prod.*` | `SELECT, INSERT, UPDATE, DELETE` *(DML-only; zero DDL)* | Render Dashboard `DATABASE_URL` (`?sslaccept=strict&connection_limit=5&pool_timeout=15`) |
| **Dedicated Migration Account** | `'<cluster-prefix>.social_migrator'@'%'` | `social_platform_prod.*` | `SELECT, INSERT, UPDATE, DELETE, CREATE, DROP, ALTER, INDEX, REFERENCES` | Temporary in-memory shell session (`MIGRATION_DATABASE_URL`) during approved release windows only |

- **Prohibited Accounts:** Never use `<cluster-prefix>.root` for application runtime or routine operations.
- **No Global Grants:** Neither account holds `SUPER`, `CREATE USER`, `FILE`, `PROCESS`, `GRANT OPTION`, or access to `mysql.*` / `social_platform_dev`.

---

## 2. Pre-Migration Safety Checklist (Mandatory Before Every Migration Window)

1. Confirm explicit operator authorization for the target `social_platform_prod` change.
2. Inspect every pending SQL file under `backend/prisma/migrations/` locally:
   - Verify TiDB MySQL 8 compatibility (InnoDB / `utf8mb4`, explicit foreign keys/indexes, no triggers, stored procedures, `EVENT`s, or `FULLTEXT` indexes).
   - Confirm zero destructive table drops or data wipes.
3. Capture a pre-migration logical backup/export of `social_platform_prod` per [`docs/implementation/backup-recovery-guide.md`](file:///c:/Users/welcome/Desktop/Social-Music-Platform/docs/implementation/backup-recovery-guide.md) and [`rollback-plan.md`](file:///c:/Users/welcome/Desktop/Social-Music-Platform/rollback-plan.md).
4. Verify local [`backend/.env`](file:///c:/Users/welcome/Desktop/Social-Music-Platform/backend/.env) remains pointed exclusively at local development (`127.0.0.1:3306/social_platform_dev`) and is never edited to run production migrations.

---

## 3. Step-by-Step Out-of-Band Execution Sequence

Run from a trusted operator terminal inside `backend/` using an **ephemeral** shell variable (never written to `.env`, `.env.production`, shell history logs, or Render runtime settings):

### PowerShell (Operator Terminal)
```powershell
Set-Location backend

# 1. Supply migration URL interactively into process memory ONLY (never echo or save to .env)
$secUrl = Read-Host "Enter TiDB MIGRATION_DATABASE_URL (?sslaccept=strict&connection_limit=1&pool_timeout=30)" -AsSecureString
$bstr = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($secUrl)
try {
  $env:DATABASE_URL = [System.Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr)
} finally {
  [System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
}

# 2. Validate local schema & check remote migration ledger before applying anything
npx prisma validate
npx prisma migrate status

# 3. Review pending migration names carefully, then apply forward migrations ONLY
npx prisma migrate deploy

# 4. Re-verify ledger state reaches "Database schema is up to date!"
npx prisma migrate status

# 5. Clear production migration URL from current shell immediately
Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue
```

> **Optional CI / Protected Manual Workflow Pattern (Future Phase):** If automated later in GitHub Actions, trigger only via manual `workflow_dispatch` restricted to a protected `production-migrations` GitHub Environment requiring reviewer approval, reading a dedicated `MIGRATION_DATABASE_URL` environment secret distinct from Render's runtime `DATABASE_URL`.

---

## 4. Forbidden Commands & Failure Handling

- **Forbidden on Production:** Never run `npx prisma migrate reset`, `npx prisma migrate dev`, `npx prisma db push --accept-data-loss`, `DROP DATABASE`, or `TRUNCATE TABLE` against `social_platform_prod`.
- **If a Migration Fails Mid-Run:**
  1. Immediately halt deployment of the new backend revision in Render Dashboard (keep previous service revision active, or maintenance/degraded state).
  2. Inspect `_prisma_migrations` using the migration account to verify which DDL statements succeeded.
  3. Apply forward remediation or mark resolution cleanly with `npx prisma migrate resolve --rolled-back "<migration_name>"` (or `--applied` after verified manual forward SQL completion) per [`rollback-plan.md`](file:///c:/Users/welcome/Desktop/Social-Music-Platform/rollback-plan.md).
- **Post-Migration Verification:** Start/deploy Render Web Service (`startCommand: npm run start`, connecting as DML-only `social_prod_user`) and verify `GET /api/v1/health/live` and `GET /api/v1/health/ready` both return HTTP `200`.
