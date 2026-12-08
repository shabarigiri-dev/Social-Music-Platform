# Free-Tier Provider Evaluation & Comparison (\$0 Budget)

All quotas below were evaluated against public free-tier documentation and verified to require **$0 and no credit card** for initial Hobby/Starter provisioning (subject to each vendor's signup terms).

---

## 1. Frontend Hosting

| Provider | Plan | Monthly Quota | WebSocket Backend? | Card Required? | Verdict |
| :--- | :--- | :--- | :---: | :---: | :--- |
| **Vercel (Selected)** | Hobby | Free HTTPS `*.vercel.app`, automatic Vite builds, Edge CDN, 2,048 max routes/deployment | No (Serverless 120s timeout; cannot host persistent Socket.IO) | No | **SELECTED** (SPA only; API/WS pointed directly to Render) |
| **Cloudflare Pages** | Free | Unlimited bandwidth on static sites | No | No | Strong alternative (`AD-004d`) |
| **Netlify** | Starter | 100 GB bandwidth / mo | No | No | Viable alternative |

---

## 2. Backend & Real-Time WebSocket Server

| Provider | Plan | Monthly Quota & Runtime Limits | Persistent Disk? | Card Required? | Verdict |
| :--- | :--- | :--- | :---: | :---: | :--- |
| **Render (Selected)** | Free Web Service | 750 free instance hrs/mo (~1 always-eligible service), **512 MB RAM**, **0.1 CPU**, spins down after **15 min idle** (30–60s cold start), supports **WSS/Socket.IO** | **No (ephemeral; wiped on sleep/redeploy)** | No | **SELECTED** (`render.yaml` configured; expects cold start & external DB/storage) |
| **Vercel Serverless** | Hobby | Serverless functions only | No | No | **INCOMPATIBLE** with Socket.IO persistent rooms |
| **Fly.io / Railway** | Trial / Hobby | Railway free trial credits expire; Fly often requires billing card | Limited | Often Yes | Excluded under strict \$0 / no-card rule |

---

## 3. Managed MySQL-Compatible Database

| Provider | Plan | Quotas & Features | MySQL / Prisma `6.19.3` Compatibility | Card Required? | Verdict |
| :--- | :--- | :--- | :--- | :---: | :--- |
| **TiDB Cloud (Selected Candidate)** | Starter (Serverless) | **5 GiB** row storage + 5 GiB columnar, **50M RUs/mo** per instance (up to 5 clusters), **400 max concurrent conns**, TLS on port `4000`, connections idle >340s AWS timeout / >30m may recycle | **HIGH:** `provider = "mysql"`, native FK constraints GA (v8.5+), TCP `prisma migrate deploy` supported. No stored procs/triggers/`FULLTEXT` (our 33-model schema uses **none** of these!) | No | **SELECTED** (`?sslaccept=strict&connection_limit=5&pool_timeout=15`) |
| **Aiven Free MySQL** | Free | Limited small MySQL VM (periodic plan availability limits) | Native MySQL `8.x` | Varies | Solid fallback if TiDB Starter RUs ever saturate |
| **PlanetScale** | Paid tiers | Hobby free tier retired | — | Yes | Excluded (`$0 only`) |

---

## 4. Temporary Storage (Redis) & Permanent File Storage

| Service | Plan | Quotas & Limitations | Card Required? | Verdict |
| :--- | :--- | :--- | :---: | :--- |
| **In-Memory (`IEphemeralStore`)** | Built-in | \$0, zero external latency; resets when Render spins down after 15 min idle | N/A | **MVP ACTIVE** (safe for single-instance Render Free) |
| **Upstash Redis** | Free | 256 MB data, 500k commands/mo | No | Optional \$0 upgrade if persistent cross-sleep rate limits needed |
| **Render Disk** | Ephemeral only | Wiped on sleep/redeploy | — | **UNSAFE for user avatars/covers** -> blocked via `STORAGE_DRIVER=disabled` |
| **Cloudinary** | Free | 25 credits/mo (~25 GB storage/bandwidth) | No | **READY (\$0 Option)** — implemented in `CloudinaryStorageAdapter` |
| **Resend** | Free | 3,000 emails/mo (100/day) via HTTPS API | No | **READY (\$0 Option)** — implemented in `ResendEmailAdapter` |
