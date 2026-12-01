# Performance Validation — Release Candidate

Measured on 2026-11-30 against the **production container image** (`sampraan-app:rc`,
`node dist/index.js`, `NODE_ENV=production`) with a **live Besu/QBFT chain and a live Kubo
node**. Every number below is a measurement; nothing here is an estimate.

## 1. Environment

| Item | Value |
| --- | --- |
| Target | Docker container `sampraan-rehearsal`, `127.0.0.1:3210` → container `:3000` |
| Image | `sampraan-app:rc` (multi-stage build, non-root user) |
| Host | Windows 10.0.26300, 16 vCPU visible in the container, Docker Desktop (linux/amd64) |
| Application | production build; `TRUST_PROXY=1` (as behind a load balancer) |
| Database | MySQL 8.4 in a container, `@innodb_buffer_pool_size=134217728` (128 MiB), `max_connections=151` |
| Chain | live Besu QBFT, `chainId 4224`, 4 validators, block height 229,000+ |
| Kubo | live, `v0.27.0`, real `add`/`cat` round-trip verified by `/ready` |
| Dataset | freshly migrated production schema seeded by the live two-organization acceptance run (2 organizations, 3 assets, content version + audit trail), plus demo rows |
| Sessions | two real password logins (`ADMIN` of ORG ALPHA, `MANAGER` of ORG ALPHA) |

The dataset is **small** (single-digit assets, hundreds of audit events). These results
characterise the request path, the tenant-scoped queries and the connection pool under
concurrency; they do **not** characterise behaviour at 10k–1M rows.

## 2. Method

`scripts/acceptance/load-test.mjs` drives the published HTTP API with real session cookies
and measures each request with `performance.now()`:

- **150 requests per endpoint per concurrency level**, levels `1, 5, 20, 50`.
- Workloads: `assets.list` (authorization + scoped query), `audit.list` with `limit: 200`
  (tenant-scoped audit stream), `identities.list` (registry + roles join),
  `compliance.preview` (evidence aggregation across many tables), `provenance`
  (asset timeline), `content.view` (**Kubo `cat` + AES-256-GCM decrypt**, the storage path).
- **401/429 responses are counted as failures and never enter the latency percentiles.**
  A level with any rejection is reported as such and fails the script.
- Every request presents a **distinct client address** (`X-Forwarded-For`, honoured because
  the target runs with `TRUST_PROXY=1`). The 120 requests/minute/IP limiter is therefore out
  of the measurement path, exactly as many real clients would be behind an ingress.
  Limiter behaviour is validated separately (§5).

> First attempt, recorded for honesty: the initial harness reused a small set of client
> addresses across endpoints and levels, so the 120 rpm budget was consumed cumulatively and
> nearly every request returned 429. Those numbers said nothing about capacity and are
> **discarded**, not reported. The harness was corrected before the run below.

Raw output: `.tmp/load-run.log`, `.tmp/load-results.json`.

## 3. Measured results (concurrency sweep)

All cells: p50 / p95 / p99 in ms, and achieved throughput in requests/second.
**0 failures, 0 × 429/401 in 3,600 requests.**

| Endpoint | c=1 | c=5 | c=20 | c=50 |
| --- | --- | --- | --- | --- |
| `assets.list` | 19.9 / 33.8 / 39.1 · 45 rps | 36.2 / 60.8 / 73.0 · 127 rps | 129.6 / 154.9 / 169.4 · 145 rps | 273.9 / 362.2 / 372.4 · **168 rps** |
| `identities.list` | 16.1 / 33.4 / 40.2 · 51 rps | 30.1 / 42.6 / 51.3 · 160 rps | 112.8 / 136.6 / 141.1 · 173 rps | 281.4 / 325.6 / 336.9 · **167 rps** |
| `content.view` (Kubo + AES-GCM) | 46.9 / 60.3 / 79.2 · 21 rps | 74.8 / 109.8 / 132.9 · 63 rps | 267.5 / 305.5 / 319.1 · 74 rps | 635.3 / 710.2 / 724.1 · **77 rps** |
| `audit.list` (200 rows) | 42.0 / 56.3 / 68.5 · 23 rps | 108.3 / 201.8 / 252.2 · 42 rps | 358.2 / 437.3 / 465.8 · 53 rps | 990.2 / 1149.2 / 1280.0 · **48 rps** |
| `provenance` | 72.1 / 98.6 / 151.3 · 13 rps | 122.3 / 176.3 / 208.5 · 39 rps | 478.6 / 552.6 / 600.8 · 41 rps | 1133.9 / 1211.7 / 1226.3 · **43 rps** |
| `compliance.preview` (full aggregation) | 86.6 / 119.3 / 154.0 · 11 rps | 341.3 / 469.1 / 506.6 · 14 rps | 1384.9 / 1609.1 / 1832.1 · 14 rps | 3229.2 / 3795.3 / 4121.4 · **15 rps** |

### 3.1 What the shape of these numbers says

- **Light, index-backed reads scale.** `assets.list` and `identities.list` go from ~45 rps to
  ~168 rps and then **plateau**. The plateau is the application's database pool, not the CPU:
  drizzle is initialised with `drizzle(process.env.DATABASE_URL)` and therefore inherits
  mysql2's **default `connectionLimit` of 10**. Past ~20 concurrent clients the extra requests
  queue for a connection, so latency grows linearly while throughput stays flat.
- **`compliance.preview` is CPU/DB-bound inside one request** (many sequential aggregate
  queries). Its throughput is flat at ~14–15 rps from c=5 onward and latency grows almost
  exactly with concurrency (0.34 s → 1.38 s → 3.23 s). It is the first path to saturate and
  the one to protect with a cache or a background job before scaling.
- **`content.view` (Kubo + decrypt) reaches ~77 rps** and stays error-free, so the storage path
  is not the bottleneck; it degrades gracefully.
- **No errors, no timeouts, no rejections at any level.** The service never dropped a request
  under 50 concurrent clients.

## 4. Capacity envelope (measured, single container)

| Path | Plateau | Latency at plateau |
| --- | ---: | --- |
| Scoped list reads (`assets`, `identities`) | ~168 rps | p95 325–362 ms at 50 concurrent |
| Encrypted content read (Kubo + AES-GCM) | ~77 rps | p95 710 ms at 50 concurrent |
| Audit stream, 200 rows | ~48 rps | p95 1.15 s at 50 concurrent |
| Provenance timeline | ~43 rps | p95 1.21 s at 50 concurrent |
| Evidence aggregation (`compliance.preview`) | ~15 rps | p95 3.8 s at 50 concurrent |

These are single-instance figures on a shared developer host with the database, chain and
Kubo on the same machine. They are a floor for a properly sized deployment, not a ceiling.

## 5. Rate limiting (validated separately, deliberately)

The limiter is `rateLimit(60_000, 120)` keyed on `req.ip` in `server/common/security.ts`.
Observed during this pass:

- With `TRUST_PROXY=1`, a request carrying `X-Forwarded-For` is keyed on the **forwarded**
  address, so distinct real clients behind an ingress get distinct budgets (this is why the
  measurement above is limiter-free).
- With the default (no `TRUST_PROXY`), the budget is keyed on the socket address, i.e. one
  budget for everything arriving through a proxy — the reason `TRUST_PROXY=1` is required
  behind a load balancer.
- The paced browser suite (51 assertions over several minutes) observed **0 × 429**, and the
  deliberately unpaced runs earlier in this pass observed 429s after ~120 requests/minute —
  i.e. the limiter is live and enforced.

Remaining limitation (unchanged, T-3): the window is **process-local**, so N instances give
N × 120 rpm per IP and a restart clears the window.

## 6. Index coverage used by the scoped queries

| Table | Index | Columns |
| --- | --- | --- |
| `identities` | `identities_organization_idx` | `organization` |
| `assets` | `assets_owner_idx` | `ownerIdentityId` |
| `assets` | `assets_custodian_idx` | `custodianIdentityId` |
| `audit_events` | `audit_events_actorIdentityId_identities_id_fk` | `actorIdentityId` |
| `audit_events` | `audit_events_resource_idx` | `resourceType, resourceId` |
| `audit_events` | `audit_events_time_idx` | `timestamp` |
| `evidence_packs` | `evidence_packs_org_idx` | `organization, createdAt` |

No composite `(resourceType, resourceId, timestamp)` index exists; a large audit table will
want one before high-volume production use.

## 7. Recommended targets (proposals, NOT measurements)

| Target | Proposal |
| --- | --- |
| p95 for scoped list endpoints, 10k assets / 1M audit rows | ≤ 300 ms |
| p95 for provenance at the same volume | ≤ 400 ms |
| Error rate at 100 concurrent users across 2 instances | < 0.5% |
| `/ready` (excluding external timeouts) | ≤ 1 s |
| Migration on a 1M-row audit table | ≤ 5 min |

## 8. What was NOT measured — stated plainly

- **No realistic record volume.** Single-digit assets, hundreds of audit rows. No pagination
  or filtering benchmark at 10k+/1M scale.
- **No soak or spike test.** Runs last seconds to a couple of minutes; no 30-minute soak, no
  sudden burst, no memory-growth trend.
- **No multi-instance or multi-host run.** One container, one MySQL, everything co-located.
- **No frontend performance metrics.** No Lighthouse/Web Vitals, no bundle-size budget.
- **No tuning pass.** The default 10-connection pool was measured as-is; no pool sizing,
  caching layer, or query-plan review was performed in this pass.
- **No external latency isolation.** Chain and Kubo were live but local, so their WAN latency
  is not represented.
