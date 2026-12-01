# Release Acceptance Report — SAMPRAAN Release Candidate

Date: 2026-11-30
Author: engineering validation pass (agent-assisted; every result below is recorded evidence)

This pass closes the integration and deployment gaps that the previous report listed as
BLOCKED: it runs the **production container image** against a **live Besu/QBFT network** and a
**live Kubo node**, a **freshly migrated production database**, drives the **browser** end to
end, and measures **load** at four concurrency levels. Defects found during those runs were
fixed with regression tests (SEC-04 … SEC-08).

---

## 1. Commit and branch tested

| Item | Value |
| --- | --- |
| Branch | `fix/security-audit-hardening` |
| HEAD commit | `996ea2917947b09a8281694f79b5c4de9e9d6fd6` |
| Working tree | uncommitted release-candidate change set (tracked edits + new docs/tests/scripts); `git status` is authoritative |
| Committed? | **No** — nothing was committed in this pass |
| Pushed? | **No** |
| Deployed? | **No** — no hosted environment was touched |

The validation covers `996ea29` **plus** the uncommitted release-candidate change set. It is
not a validation of a tagged commit; a deployable artifact must be built from exactly this
tree. The container image validated here (`sampraan-app:rc`) was built from this tree.

## 2. Environment details

| Item | Value |
| --- | --- |
| Host | Windows 10.0.26300 (win32), 16 vCPU, 13.8 GiB RAM, Docker Desktop (linux/amd64) |
| Node.js / pnpm | v22.23.2 / 10.4.1 |
| Application under test | container `sampraan-rehearsal`, image `sampraan-app:rc` (553 MB, non-root), `127.0.0.1:3210` → `:3000`, `NODE_ENV=production`, `TRUST_PROXY=1` |
| Database | MySQL **8.4** container `sampraan-rehearsal-mysql`, `127.0.0.1:3308`, database `sampraan_rehearsal`, freshly migrated by the release runner |
| Besu QBFT | **live** — 4 validators, `chainId 4224`, RPC `http://sampraan-validator-1:8545`, block height 229,000+ during the runs (232,302 at final check) |
| Kubo/IPFS | **live** — `v0.27.0`, `http://host.docker.internal:5001/api/v0`, real `add`/`cat` round trip |
| AI provider | **none** — deterministic narrative path only |
| TinyFish | key not configured |
| Dataset | two real organizations (ORG ALPHA / ORG BETA), 5 + 3 users across roles, 3 assets, content versions, audit trail, sealed evidence pack |
| Dev server `127.0.0.1:3100` | **stopped** for the acceptance runs — a second writer would race the shared operator key's nonce |

Acceptance ran against the **production container**, not a dev server, specifically to avoid
Vite HMR reloads and to exercise the packaged artifact.

## 3. Features and user journeys validated

| Journey | Result | Evidence |
| --- | --- | --- |
| Sign in (three roles) with real password authentication | **PASS** | Browser E2E `auth` 3/3; two-org suite 8 real logins |
| Session-derived identity and organization (no client-supplied tenant) | **PASS** | `tenant-isolation.test.ts` (13), `sdk.test.ts` isolation cases |
| Overview: per-organization metrics and recent audit activity | **PASS** | Browser E2E `nav`/`shell`; `observatory` scoped per org live |
| Evidence Packs: create, assemble, seal, verify, export JSON + Markdown | **PASS** | Two-org `compliance` 6/6 (pack `EVP-…`, 7,567 B JSON / 5,205 B Markdown); E2E `compliance` 12/12 |
| Role-gated evidence surface (USER / insufficient role refused) | **PASS** | E2E `compliance` refusal assertions; approval suites |
| Identity minting + anchoring on chain, lifecycle verification | **PASS** | Two-org `identity` 14/14, `chain` 9/9; token ids 173–175, real tx hashes |
| Asset registration (on-chain), version upload, custody, approvals | **PASS** | Two-org `org-a` 3/3, `chain` 9/9; audit rows carry real tx hashes and block numbers |
| Content encryption → Kubo → decrypt → read | **PASS** | Two-org `content` 7/7 against live Kubo; `content.view` in the load sweep |
| Provenance timeline | **PASS** | Two-org `provenance` 1/1; load workload |
| AI provenance explanation (deterministic, evidence-grounded) | **PASS** | Two-org `ai` 2/2; E2E `ai` 2/2 |
| Step-up challenge/verify with genuine secp256k1 signature | **PASS** | Two-org `stepup` 1/1 |
| Cross-organization isolation (metadata, content, audit, observatory, step-up) | **PASS** | Two-org `isolation` **51/51**; E2E `isolation` 2/2 |
| Anonymous access to protected surfaces | **PASS (denied)** | `observatory` → `401` live; E2E hygiene |
| Mobile navigation and layout (390×844) | **PASS** | E2E `layout` + `hygiene` at mobile width |
| AI provider live behaviour (latency, malformed output, outage, injection) | **BLOCKED** | No credential |

## 4. Frontend browser test results

`scripts/acceptance/browser-e2e.py` (Python Playwright, no new dependency) against
`127.0.0.1:3210`.

```
=== BROWSER E2E ACCEPTANCE ===
  auth: 3 passed, 0 failed
  shell: 3 passed, 0 failed
  nav: 11 passed, 0 failed
  assets: 3 passed, 0 failed
  ai: 2 passed, 0 failed
  content: 2 passed, 0 failed
  compliance: 12 passed, 0 failed
  layout: 4 passed, 0 failed
  hygiene: 9 passed, 0 failed
  isolation: 2 passed, 0 failed
  TOTAL: 51/51 passed
  rate-limit (429) responses observed: 0
```

| Check | Result |
| --- | --- |
| No console errors / page errors / failed network requests | **PASS** — desktop and mobile contexts (`hygiene` 9/9) |
| Desktop 1440×900 and mobile 390×844 layout | **PASS** — no horizontal overflow (`layout` 4/4) |
| Mobile collapsed navigation actually navigates | **PASS** — after fixing the harness (below) |
| Loading / empty / error / denied states | **PASS** for the exercised surfaces (registry, detail, evidence, content, AI) |

**Defect found and fixed in the harness (not the app):** the shell renders two sidebars
(desktop + mobile) with the same labels, so a `.first` locator resolved to the *hidden* copy
and the mobile suite had been passing **without navigating**. `click_text` now scans every
match and clicks the one that is visible. Recorded because the earlier mobile "PASS" was not
a real navigation.

Screenshots: `.tmp/e2e-desktop-*.png`, `.tmp/e2e-mobile-*.png` (not committed).

## 5. Backend test results

| Check | Command | Result |
| --- | --- | --- |
| Typecheck | `pnpm run check` (`tsc --noEmit`) | **PASS** (exit 0) |
| Repository inventory | `node scripts/harness/inventory.mjs` | **PASS** — 27 routers, 133 procedures, 37 tables, 11 migrations, 55 test files, 7 contracts |
| Release gate | `pnpm run harness:gate:release` | **PASS** — see §6 and §14 |
| Offline suite | `SAMPRAAN_SKIP_LIVE_CHAIN=1 SAMPRAAN_SKIP_LIVE_IPFS=1 npx vitest run` | **PASS** |
| Live chain suite | `SAMPRAAN_REQUIRE_CHAIN=1` (6 files / 44 tests, ~150 s) | **PASS** against chainId 4224 |
| Live Kubo suite | `IPFS_API_URL=…` live profile | **PASS** (16 live tests) |
| Tenant isolation | `server/tenant-isolation.test.ts` | **PASS** — 13 tests |
| Content tenant isolation | `server/content-tenant-isolation.test.ts` | **PASS** — 14 tests (SEC-04) |
| AI provenance tenant isolation | `server/ai.provenance-tenant.test.ts` | **PASS** — 4 tests (SEC-05) |
| Schema readiness sanitization | `server/modules/db/schema-readiness.test.ts` | **PASS** — 5 tests (SEC-07) |
| RBAC baseline | `server/db/rbac-baseline.test.ts` | **PASS** — 4 tests against a live database, incl. drift repair (SEC-08) |
| Migration acceptance (fresh DB) | release runner `node dist/migrate.js` | **PASS** — 37 application tables + `__drizzle_migrations`, RBAC baseline ready (4 roles / 14 permissions / 24 grants) |
| Migration runner fail-closed | `DATABASE_URL=…/nonexistent node dist/migrate.js` | **PASS** — prints `Migration FAILED` and exits **1** |
| Backup/restore drill | `mysqldump` → isolated DB → checksums | **PASS** (previous round, unchanged code path) |

Test totals for the gate are quoted verbatim in §6. **Skipped tests are never counted as
passed**: the offline profile labels its skips, and the release profile fails if the live
Besu or Kubo suites cannot run.

## 6. Exact test counts

Release gate (`pnpm run harness:gate:release`), run against the live QBFT network and the
live Kubo node:

```
 Test Files  50 passed | 5 skipped (55)
      Tests  711 passed | 52 skipped (763)
   Duration  279.49s

[gate] PASS in 332.2s · profile=release-live
  PASS  typecheck
  PASS  inventory
  PASS  tests
  PASS  build
```

The 52 skips are five **DB-backed** suites that auto-skip when `DATABASE_URL` is unset; they
are *not* chain/Kubo skips. They were executed separately against a freshly migrated and
demo-seeded MySQL 8.4 database (`sampraan_gate_test`), never against the acceptance database:

```
 ✓ server/modules/asset-content/grants.reissue.test.ts (2 tests)
 ✓ server/modules/did/did-auth.db.test.ts (10 tests)
 ✓ server/modules/did/did-hardening.test.ts (23 tests)
 ✓ server/db/rbac-baseline.test.ts (4 tests)
 ✓ server/crypto-assurance.db.test.ts (13 tests)

 Test Files  5 passed (5)
      Tests  52 passed (52)
```

**Executed overall: 763 tests — 763 passed, 0 failed, 0 skipped** (711 inside the gate plus
the 52 DB-backed tests run out of band). The gate itself does not provision a test database,
so those 52 stay skipped *inside* a gate run; that gap is tracked as T-35.

Inventory at the same commit: 27 routers, 133 procedures, 37 tables, 11 migrations,
55 test files, 7 contracts.

## 7. Live integration results

| Integration | State | Evidence |
| --- | --- | --- |
| MySQL 8.4 (fresh container) | **TESTED LIVE — PASS** | migrations from empty → 38 tables; `/ready` `schema: MIGRATED`; idempotent re-run |
| Besu QBFT **write path** | **TESTED LIVE — PASS** | identity mints, asset registration, approvals, step-up events; real tx hashes + block numbers in audit rows; concurrent-submission serialization (BUG-034) proven under the release gate |
| Kubo/IPFS | **TESTED LIVE — PASS** | `add` → CID → `cat` round trip; encrypted content read through `content.view`; provider fixed for `0.27` (`BlockSize ?? CumulativeSize ?? DataSize ?? Size`) |
| AES-256-GCM content path | **TESTED LIVE — PASS** | content 7/7 in two-org suite; 3,600-request load sweep over the decrypt path |
| DID signing / verification | **TESTED LIVE — PASS** | two-org `identity` 14/14, `governance.lifecycle.verify` |
| AI provider | **PARTIAL** | deterministic narrative only; no model call |
| TinyFish | **NOT RUN** | API key not configured |
| Subgraph indexing | **NOT RUN** | graph node not part of this composition |

## 8. Security findings and remediation

| ID | Severity | Finding | Status |
| --- | --- | --- | --- |
| SEC-01 | **P0** | Cross-organization read/write exposure across assets, provenance, approvals, audit, identities, alerts, observatory | **FIXED** — session-derived tenant scope, DB-scoped queries, foreign resources `NOT_FOUND`; 13 regression tests + live two-tenant probes |
| SEC-02 | P1 | Public observatory disclosed platform-wide counts | **FIXED** — protected and organization-scoped; anonymous `401` live |
| SEC-03 | P1 | Fail-closed startup error exited **0** | **FIXED** — exits `1`; verified in the container for two independent misconfigurations |
| SEC-04 | **P0** | Encrypted content had **no tenant guard**: an identity holding `asset:read` could fetch another organization's decrypted plaintext by uuid | **FIXED** — `authorizeContentOperation` resolves the tenant scope and applies `assetVisibleToScope` before any storage read or decrypt; denial emits `ASSET_CONTENT_TENANT_DENIED` + `NOT_FOUND`. 14 tests |
| SEC-05 | **P0** | `ai.provenanceExplain` crossed organizations | **FIXED** — `requireAssetVisible` before `canExplainProvenance`. 4 tests |
| SEC-06 | P1 | `stepup.requestChallenge`/`verify` issued and validated challenges for **foreign** assets (existence oracle + audit pollution) | **FIXED** — tenant guard ordered before the operator-key precondition. 2 further tests |
| SEC-07 | P2 | **`/ready` echoed raw driver text to anonymous callers**, publishing the schema-probe SQL and connection details | **FIXED** — stable category + allow-listed driver code (`SCHEMA_PROBE_FAILED (ER_…)`). 5 tests; verified in the image: `503` + `"SCHEMA_PROBE_FAILED"` |
| SEC-08 | P1 | A freshly migrated database had **no RBAC baseline** — roles/permissions existed only via the demo seed, so a real deployment could mint identities but never grant ADMIN/MANAGER/AUDITOR/USER | **FIXED** — `server/db/rbac-baseline.ts` runs from the release runner: idempotent, additive, resolves by natural key. 4 tests; image logs `RBAC baseline ready: 4 role(s), 14 permission(s), 24 grant(s)` |
| SEC-09 | P2 | Rate limiting and login throttling are process-local | **OPEN** (T-3, T-8) — per-IP semantics verified; cross-instance budget not |
| SEC-10 | P2 | Evidence packs are mutable rows; chain receipts recorded but not re-queried | **OPEN** (T-23/T-26) — every pack states `chainVerification.performed=false` |
| SEC-11 | P3 | `policies.list` exposes the global policy catalog (configuration only) | **ACCEPTED** — intentional read-only surface |

**No authorization rule was weakened to make a test pass.** Two legacy assertions that
expected a DENY for a session with no linked identity now expect `NOT_FOUND` — a strictly
stronger outcome (no tenant scope resolved). No test was deleted or skipped.

Three release-gate failures were repaired at the source, not suppressed: (a) the RBAC test
now initialises `drizzle()` lazily so it works under the gate's environment, (b) the release
profile supplies the documented default `IPFS_API_URL` instead of relying on an exported
shell variable, (c) `ai.gateway.security.test.ts` now mocks `getIdentityById` so the
same-organization actor reaches the intended `FORBIDDEN`.

## 9. Performance measurements

`scripts/acceptance/load-test.mjs` against the production container with live chain + Kubo:
6 workloads × concurrency 1/5/20/50 × 150 requests = **3,600 requests, 0 failures,
0 × 429/401**. Every request presents a distinct client address, so the 120 rpm limiter is
outside the measurement path. Full tables in `PERFORMANCE-VALIDATION.md`.

| Path | Plateau throughput | p95 at 50 concurrent |
| --- | ---: | ---: |
| Scoped list reads (`assets`, `identities`) | ~168 rps | 325–362 ms |
| Encrypted content read (Kubo + AES-GCM) | ~77 rps | 710 ms |
| Audit stream, 200 rows | ~48 rps | 1.15 s |
| Provenance timeline | ~43 rps | 1.21 s |
| Evidence aggregation (`compliance.preview`) | ~15 rps | 3.8 s |

The read plateau is the **default mysql2 pool of 10 connections** (T-31), not CPU — latency
grows linearly while throughput stays flat. `compliance.preview` is the first path to
saturate (many sequential aggregate queries) and needs a cache or background job before
scaling. The dataset is small (single-digit assets, hundreds of audit events), so these
figures characterise the request path and pool, **not** behaviour at 10k–1M rows. No
frontend Web Vitals measurement was taken.

## 10. Migration and restore test results

| Test | Result |
| --- | --- |
| Fresh install into an **empty MySQL 8.4 container** via the packaged runner | **PASS** — 11 migrations, **37 application tables + `__drizzle_migrations`** (38 rows in `information_schema`), RBAC baseline seeded |
| Idempotent re-run of the runner | **PASS** — no duplicates, no errors |
| Journal recorded exactly once per entry | **PASS** |
| Enum/unique-constraint shape | **PASS** |
| RBAC baseline with a pre-existing drifted grant set | **PASS** — repaired additively, UUIDs preserved |
| Backup → isolated restore → per-table counts | **PASS** (previous round) |
| Backup → isolated restore → content checksum | **PASS** (previous round) |
| Point-in-time recovery | **NOT RUN** — no binlog restore |
| Kubo/chain restore | **NOT RUN** — chain state is not restorable from these backups by design |

## 11. Deployment rehearsal result

| Step | Result |
| --- | --- |
| `docker build` (multi-stage, non-root) | **PASS** — `sampraan-app:rc`, 553 MB |
| Fresh database → `node dist/migrate.js` | **PASS** — 37 application tables + journal, RBAC baseline ready; exit **1** on failure |
| Production start, complete environment | **PASS** |
| `/health` | **PASS** — 200 |
| `/ready` | **PASS** — **200 in 8 s**, `mode: BESU`, `kubo.reachable: true` with a CID, `productionSafe: true` |
| Security headers | **PASS** — CSP, HSTS, frame denial, nosniff, referrer and permissions policy |
| Error masking / probe sanitization | **PASS** — no stack traces; `/ready` reports `SCHEMA_PROBE_FAILED` |
| `JWT_SECRET=short` | **PASS (fail-closed)** — exit **1** with a named error |
| Missing `ASSET_CONTENT_MASTER_KEY` | **PASS (fail-closed)** — exit **1** |
| Database unreachable at runtime | **PASS** — process stays up, `/ready` **503**, sanitized reason |
| Invalid contract address | **PARTIAL** — degrades to `mode: MOCK` instead of refusing to start (T-32, documented) |
| Graceful shutdown (`docker stop` → SIGTERM) | **PASS** — drains, **exit 0 in 1 s** |
| Compose production file, reverse proxy, TLS | **NOT RUN** — no hosted environment |
| Multi-replica / rolling upgrade | **NOT RUN** |
| Hosted deployment (Railway / Render / cloud) | **NOT PERFORMED** — not authorized |

## 12. Known limitations

1. **No model provider.** AI advisory behaviour under latency, malformed output, refusal,
   outage and prompt-injection through evidence is untested; only the deterministic path is
   exercised.
2. **No TinyFish / subgraph.** Both integrations are configured but unexercised.
3. **Small dataset.** No volume, soak or spike test; the throughput plateaus reflect the
   connection pool at single-digit asset counts.
4. **Single instance.** Rate limiting, login throttling and the AI budget are process-local;
   multi-replica behaviour is unverified.
5. **`compliance.preview` saturates first** (~15 rps) and must be cached or moved to a job
   before horizontal scale.
6. **Invalid contract configuration degrades to MOCK** rather than failing closed (T-32).
7. **No hosted deployment, TLS termination or reverse-proxy validation.**
8. **Evidence packs are not WORM** and chain receipts are not re-queried.

## 13. Remaining technical debt

Full register in `TECH-DEBT.md`.

| ID | Item | Risk |
| --- | --- | --- |
| T-1 | Content master key has no KMS/HSM or rotation | High |
| T-3 / T-8 | Rate limiting and login throttle are process-local | Medium |
| T-4 | Browser E2E harness is Python Playwright, not wired into CI | Medium |
| T-6 | No background worker/scheduler | Medium |
| T-9 | No metrics, tracing or alert delivery | Medium |
| T-17 / T-19 / T-20 | No live model run, no process-wide AI egress policy, no per-org budget | Medium |
| T-23 | Evidence packs mutable, no WORM/external timestamp | Medium |
| T-26 | Chain receipts recorded but not re-queried | Medium |
| T-31 | MySQL pool left at the mysql2 default of 10 (throughput ceiling) | Medium |
| T-32 | Invalid contract address degrades to MOCK | Medium |
| T-33 | `/ready` probes are serialized per call | Low |
| T-34 | Load harness asserts throughput, not a regression baseline | Low |
| T-35 | Release gate does not provision a test database, so 52 DB-backed tests skip inside it | Medium |

## 14. Exact commands executed

```bash
# Identity of what was tested
git rev-parse --abbrev-ref HEAD && git rev-parse HEAD && git status --porcelain

# Container image and fresh-database rehearsal
docker build -t sampraan-app:rc -f Dockerfile .
docker run -d --name sampraan-rehearsal-mysql -e MYSQL_ROOT_PASSWORD=… \
  -e MYSQL_DATABASE=sampraan_rehearsal -p 127.0.0.1:3308:3306 mysql:8.4 \
  --innodb-buffer-pool-size=134217728 --max-connections=151
docker exec sampraan-rehearsal node dist/migrate.js
docker run -d --name sampraan-rehearsal --network sampraan-chain -p 127.0.0.1:3210:3000 \
  -e NODE_ENV=production -e PORT=3000 -e TRUST_PROXY=1 \
  -e DATABASE_URL=… -e JWT_SECRET=… -e ASSET_CONTENT_MASTER_KEY=… \
  -e IPFS_API_URL=http://host.docker.internal:5001/api/v0 \
  -e BESU_RPC_URL=http://sampraan-validator-1:8545 … sampraan-app:rc
curl -s http://127.0.0.1:3210/health
curl -s http://127.0.0.1:3210/ready

# Failure matrix
docker run … -e JWT_SECRET=short sampraan-app:rc                 # exit 1
docker run … (no ASSET_CONTENT_MASTER_KEY) sampraan-app:rc      # exit 1
docker stop sampraan-rehearsal                                  # SIGTERM → exit 0, 1 s

# Live two-organization acceptance (real chain, real Kubo, fresh DB)
node --import tsx scripts/acceptance/two-org-live.mjs           # 95/95

# Browser E2E against the container
python scripts/acceptance/browser-e2e.py                        # 51/51, 0 × 429

# Load sweep
node scripts/acceptance/load-test.mjs http://127.0.0.1:3210     # 3,600 req, 0 failures

# Release gate (live Besu + live Kubo required)
IPFS_API_URL=http://127.0.0.1:5001/api/v0 pnpm run harness:gate:release

# Focused regression runs for the fixes
npx vitest run server/content-tenant-isolation.test.ts \
  server/ai.provenance-tenant.test.ts server/tenant-isolation.test.ts \
  server/modules/db/schema-readiness.test.ts
npx tsc --noEmit

# The 52 DB-backed tests the gate skips, against a throwaway migrated+seeded DB
docker exec sampraan-rehearsal-mysql mysql -uroot -p… \
  -e "CREATE DATABASE sampraan_gate_test CHARACTER SET utf8mb4"
DATABASE_URL=mysql://sampraan:…@127.0.0.1:3308/sampraan_gate_test node dist/migrate.js
DATABASE_URL=… npx tsx server/seed-demo.mjs
DATABASE_URL=… npx vitest run server/crypto-assurance.db.test.ts \
  server/db/rbac-baseline.test.ts server/modules/asset-content/grants.reissue.test.ts \
  server/modules/did/did-auth.db.test.ts server/modules/did/did-hardening.test.ts   # 52/52

# Live probes (container 127.0.0.1:3210)
curl … /api/trpc/observatory            # anonymous → 401
curl … /api/trpc/assets.detail          # foreign uuid → 404
curl … /api/trpc/assets.content.view    # foreign uuid → 404 (SEC-04)
curl … /ready                           # DB down → 503 "SCHEMA_PROBE_FAILED"
```

## 15. Final release recommendation

# CONDITIONAL RELEASE CANDIDATE

Rationale:

- **All previously BLOCKED integration gaps are now closed by live evidence**: Besu/QBFT write
  paths, Kubo/IPFS, AES-GCM content read, DID verification, a fresh production database, a
  container deployment rehearsal (including **graceful SIGTERM exit 0**), browser E2E across
  roles and mobile, and a 3,600-request load sweep with zero failures.
- **Two additional P0 authorization defects were found and fixed** during this work — the
  encrypted-content tenant guard (SEC-04) and cross-tenant AI provenance (SEC-05) — plus a
  deployment-blocking RBAC gap (SEC-08) and an anonymous information leak on `/ready` (SEC-07).
  Each has a regression test and a live re-verification.
- **The release gate passes** with the live profile; skipped suites are never counted as
  passes.

The release is **not approved unconditionally** because:

1. No real model provider was exercised (timeout, malformed output, outage, prompt injection).
2. No hosted deployment, TLS termination, reverse proxy or multi-replica rolling upgrade.
3. Load was measured on a small dataset with a single instance and a default connection pool.
4. Rate limiting, login throttling and AI budget remain process-local; evidence packs are not
   WORM; chain receipts are not re-queried.
5. A misconfigured contract address degrades to `MOCK` instead of failing closed (T-32).

Do not describe this build as production-ready or security-certified.
