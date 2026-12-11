-- SoundSync Production Database Account Setup & Least-Privilege Grants
-- Target: TiDB Cloud Starter (MySQL 8.0-compatible, TLS port 4000)
--
-- SAFETY RULES:
--   1. Never run DROP DATABASE, TRUNCATE, or prisma migrate reset on production.
--   2. Replace <CLUSTER_PREFIX> with your TiDB Cloud Starter user prefix (found in TiDB Cloud Connect modal).
--   3. Choose two distinct, strong, URL-safe passwords directly inside TiDB Cloud SQL Editor
--      (avoid unencoded '@', ':', '/', '?', '#', '%' or URL-encode them in connection strings).
--   4. Never use <CLUSTER_PREFIX>.root in Render runtime environment variables.

-- 1. Ensure production database exists with utf8mb4 encoding (non-destructive)
CREATE DATABASE IF NOT EXISTS `social_platform_prod`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

-- 2. Restricted Application Runtime Account (DML-only: zero DDL, zero user-admin, zero mysql.* access)
--    Use this account in Render Web Service (soundsync-rooms-api) -> DATABASE_URL:
--    mysql://<CLUSTER_PREFIX>.social_prod_user:<RUNTIME_PASSWORD>@<TIDB_HOST>:4000/social_platform_prod?sslaccept=strict&connection_limit=5&pool_timeout=15
CREATE USER IF NOT EXISTS '<CLUSTER_PREFIX>.social_prod_user'@'%'
  IDENTIFIED BY '<CHOOSE_STRONG_UNIQUE_RUNTIME_PASSWORD>';

GRANT SELECT, INSERT, UPDATE, DELETE
  ON `social_platform_prod`.*
  TO '<CLUSTER_PREFIX>.social_prod_user'@'%';

-- 3. Separate Out-of-Band Migration Account (DML + DDL scoped strictly to social_platform_prod.*)
--    Use ONLY in temporary operator shell memory during approved migration windows:
--    mysql://<CLUSTER_PREFIX>.social_migrator:<MIGRATOR_PASSWORD>@<TIDB_HOST>:4000/social_platform_prod?sslaccept=strict&connection_limit=1&pool_timeout=30
CREATE USER IF NOT EXISTS '<CLUSTER_PREFIX>.social_migrator'@'%'
  IDENTIFIED BY '<CHOOSE_STRONG_UNIQUE_MIGRATOR_PASSWORD>';

GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, DROP, ALTER, INDEX, REFERENCES
  ON `social_platform_prod`.*
  TO '<CLUSTER_PREFIX>.social_migrator'@'%';

FLUSH PRIVILEGES;

-- 4. Read-Only Privilege & Account Verification
SHOW GRANTS FOR '<CLUSTER_PREFIX>.social_prod_user'@'%';
SHOW GRANTS FOR '<CLUSTER_PREFIX>.social_migrator'@'%';
SELECT User, Host FROM mysql.user ORDER BY User;
SELECT Db, User, Host, Select_priv, Insert_priv, Update_priv, Delete_priv, Create_priv, Drop_priv, Alter_priv
  FROM mysql.db
  ORDER BY Db, User;
