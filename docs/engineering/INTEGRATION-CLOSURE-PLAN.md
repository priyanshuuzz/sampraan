# SAMPRAAN — Integration Closure Plan

**Purpose.** Convert the previous `CONDITIONAL RELEASE CANDIDATE` verdict into an
evidence-backed one by closing every infra-dependent validation gap.

**Rule for this pass.** A status is only ever one of PASS / FAIL / BLOCKED /
NOT RUN / PARTIAL. Mocks are not integration tests. A build is not deployment
certification. A skipped suite is never counted as passed.

**Baseline at the start of this pass**

| Item | Value |
| --- | --- |
| Branch | `fix/security-audit-hardening` |
| HEAD | `996ea2917947b09a8281694f79b5c4de9e9d6fd6` |
| Uncommitted work | 40 paths (preserved, nothing reset or discarded) |
| Offline gate | PASS (44 files, 644 passed / 74 skipped) |
| Live Besu | BLOCKED (no chain) |
| Live Kubo | BLOCKED (no node) |
| Container rehearsal | BLOCKED (no Docker engine) |

**Environment now available**

| Component | Value |
| --- | --- |
| Docker engine | 29.6.2, linux/amd64 (Docker Desktop, WSL2 backend) |
| Besu | `hyperledger/besu:25.10.0`, 4 QBFT validators, chain id 4224 |
| Kubo | `ipfs/kubo:v0.27.0` (self-hosted, no gateway) |
| MySQL | 8.0.46 on `127.0.0.1:3307` |
| App | dev server on `127.0.0.1:3100`, `mode=BESU`, `ipfs:true` |

---

## Blocker → test matrix

### B1 — Live Besu/QBFT integration

| Field | Value |
| --- | --- |
| Existing implementation | `blockchain/network/docker-compose.yml` (4 validators), `besu-blockchain.service.ts`, `contracts/*.sol`, `scripts/deploy-contracts.ts` |
| Missing before | No running chain; suite skipped behind `SAMPRAAN_SKIP_LIVE_CHAIN` |
| Required change | Start the real QBFT network, run the suites without the skip flag |
| Acceptance criteria | Blocks produced, chainId 4224, contracts deployed, real txs with receipts, governance/maker-checker enforced on-chain |
| Verification | `SAMPRAAN_SKIP_LIVE_CHAIN` unset + `pnpm vitest run server/modules/blockchain/` |
| Result | **PASS** — 6 files / 44 tests, 150.4 s. Block production observed (`0x36a6b` → 224,363), all four contracts had bytecode, concurrent submissions serialized (BUG-034), reverts rejected |
| Evidence | `.tmp/live-chain-suite.log` |

### B2 — Live Kubo/IPFS + encrypted content lifecycle

| Field | Value |
| --- | --- |
| Existing implementation | `storage.ts` (AES-256-GCM envelope + `IpfsStorageProvider`), `content.service.ts`, `kubo.probe.ts` |
| Missing before | Only URL-normalization and fake-fetch tests existed |
| Required change | Real `add`/`cat` against Kubo; full encrypt→store→retrieve→decrypt→hash-verify; negative crypto cases |
| Acceptance criteria | CIDv1 returned, byte-exact round trip, plaintext never on the node, tamper/corruption/missing-object/outage all fail closed |
| Verification | `IPFS_API_URL=… pnpm vitest run server/modules/asset-content/storage.live-ipfs.test.ts` |
| Result | **PASS** — 16 live tests (47 total in the content group) |
| Defects found & fixed | (1) `IpfsStorageProvider.stat` read a non-existent `Size` field → always 0 bytes; now `BlockSize ?? CumulativeSize ?? DataSize`. (2) `cat` on a missing CID blocked >60 s with no bound; now Kubo `timeout=` + AbortSignal, surfaced as `CONTENT_UNAVAILABLE` |

### B3 — Cross-organization content isolation (SEC-04, P0)

| Field | Value |
| --- | --- |
| Existing implementation | `evaluateContentAccess` gated content on role/classification/ownership only |
| Defect | The content router never applied the organization guard. Any identity holding `asset:read` (e.g. an auditor) could name a foreign asset/version id and receive **another tenant's decrypted plaintext** |
| Required change | Apply `resolveTenantScope` + `assetVisibleToScope` in `authorizeContentOperation` before any authorization/decrypt; audit the refusal; return `NOT_FOUND` |
| Acceptance criteria | ORG B (owner, auditor, admin) denied `list/detail/view/verifyIntegrity/createVersion/grants/grant/revokeGrant` on ORG A; same-org still works; platform admin break-glass retained |
| Verification | `server/content-tenant-isolation.test.ts` (14 tests) + live HTTP matrix |
| Result | **PASS** |

### B4 — Cross-organization AI provenance (SEC-05, P0)

| Field | Value |
| --- | --- |
| Existing implementation | `canExplainProvenance` grants ADMIN **and any AUDITOR** access to any asset |
| Defect | No organization check: an ORG B auditor could exfiltrate an ORG A asset's custodian, history and transaction hashes from a row id; `FORBIDDEN` vs `NOT_FOUND` was also an existence oracle |
| Required change | `requireAssetVisible` before the role gate |
| Acceptance criteria | Foreign asset → `NOT_FOUND` identical to a missing asset; model never invoked; own-org still explains |
| Verification | `server/ai.provenance-tenant.test.ts` (4 tests) |
| Result | **PASS** |

### B5 — Step-up challenge tenant scope (SEC-06, P1)

| Field | Value |
| --- | --- |
| Defect found live | `stepup.requestChallenge` / `verify` issued and verified challenges for **foreign** assets: an existence oracle plus a server-signed challenge bound to `content-edit:<foreign asset row id>`. The same bug wrote ORG A business keys into ORG B's audit stream |
| Required change | Tenant guard before challenge issuance/verification, ahead of the operator-key precondition |
| Acceptance criteria | Foreign asset → `NOT_FOUND` for both procedures, for owner/auditor/admin |
| Verification | `server/tenant-isolation.test.ts` (+2 tests) and the live matrix |
| Result | **PASS** |

### B6 — Two-organization live acceptance

| Field | Value |
| --- | --- |
| Approach | `scripts/acceptance/two-org-live.mjs`: real users, real password login, identities minted via `identities.create` (live anchoring), verified via `governance.lifecycle.verify`, assets minted on-chain, genuine secp256k1 step-up signatures, content through live Kubo |
| Roles | ORG A: admin, owner, contributor, approver, auditor. ORG B: admin, owner, auditor. Plus a platform administrator for the two platform-gated provisioning procedures |
| Result | **PASS** — 95/95 assertions (identity 14, chain 9, org-a 3, stepup 1, content 7, provenance 1, audit 1, compliance 6, ai 2, isolation 51) |
| Notable evidence | token ids 173–175, real mint/activation tx hashes, pack `EVP-…` sealed + verified, JSON (7,567 B) and Markdown (5,205 B) exports |
| Recorded model note | Asset registration and identity minting are **platform-admin** procedures; organization admins govern inside their tenant. The harness provisions a platform administrator rather than granting tenant users platform rights |

### B7 — Browser E2E

| Field | Value |
| --- | --- |
| Tooling | Existing Python Playwright (no new dependency) |
| Coverage | Auth, shell, 8 nav surfaces, registry, detail, content view, AI explanation, role-gated evidence refusal, evidence create/verify/JSON+Markdown export, mobile collapsed-nav navigation, cross-org absence, overflow, console/page/network hygiene |
| Result | **PASS** — **51/51** assertions against the production container (`127.0.0.1:3210`), 0 × 429. Nine sections: auth 3, shell 3, nav 11, assets 3, ai 2, content 2, compliance 12, layout 4, hygiene 9, isolation 2 |
| Defect found & fixed | Two sidebars (desktop + mobile) render the same labels, so a `.first` locator resolved to the hidden copy and the mobile suite passed **without navigating**. The helper now scans every match and clicks the visible one |
| Harness corrections | (a) Evidence packs are correctly role-gated — the journey runs on an ADMIN. (b) Mobile nav is collapsed behind `Open navigation`; the first mobile run was passing *without navigating* and was corrected |
| Rate limit | The app enforces 120 req/min/IP with no override; the harness paces itself and cools down between contexts (0 × 429 observed) |

### B8 — Linux/container deployment rehearsal

| Field | Value |
| --- | --- |
| Existing implementation | `Dockerfile` (multi-stage, non-root), `docker-compose.production.yml`, `scripts/ops/*` |
| Required change | Build the image, run a production-like composition, verify fresh install, upgrade path, failure behaviour and graceful shutdown **on Linux** |
| Acceptance criteria | `/ready` 200 after migrations; invalid JWT secret / missing master key / DB unavailable exit non-zero; SIGTERM drains and exits 0 |
| Result | **PASS** — image `sampraan-app:rc` (553 MB, non-root). Fresh MySQL 8.4 container → migrations 38 tables → `/ready` **200 in 8 s** with `mode:BESU`, `ipfs:true`, `productionSafe:true`. Idempotent re-run clean. `JWT_SECRET=short` → exit **1**; missing `ASSET_CONTENT_MASTER_KEY` → exit **1**; database unreachable → process stays up, `/ready` **503** with a sanitized reason; invalid contract address → **degrades to `mode: MOCK`** (documented, T-32); `docker stop` → graceful `SIGTERM`, **exit 0 in 1 s** |
| Tests against the container | Two-organization acceptance **95/95** and browser E2E **51/51** both executed against this container, not the dev server |
| Defects found & fixed | (1) A fresh database had **no RBAC rows** at all → SEC-08. (2) `/ready` published its probe SQL to anonymous callers → SEC-07 |

### B9 — Realistic load

| Field | Value |
| --- | --- |
| Existing implementation | `.tmp/perf2.mjs` (50 req/endpoint, concurrency 5) |
| Required change | Larger controlled dataset, multiple concurrency levels, p50/p95/p99, throughput, separation of API / DB / chain / storage paths, 429/401 excluded from latency |
| Result | **PASS (measured)** — 6 workloads × 4 concurrency levels (1/5/20/50) × 150 requests = **3,600 requests, 0 failures, 0 × 429/401**. Throughput ceilings: scoped reads ~168 rps, encrypted content **77 rps**, audit 48 rps, provenance 43 rps, evidence aggregation 15 rps. The plateau is the default 10-connection mysql2 pool (T-31), not CPU |
| Evidence | `scripts/acceptance/load-test.mjs`, `.tmp/load-run.log`, full tables in `PERFORMANCE-VALIDATION.md` |

### B10 — AI provider (real adapter)

| Field | Value |
| --- | --- |
| Status | **BLOCKED** — no model provider credential in this environment |
| What is verified | Deterministic evidence-grounded path, degraded labelling, advisory-only contract, tenant scoping, no tool exposure of shell/SQL/signer |
| What is not | Live model latency, malformed JSON, provider timeout/refusal, prompt-injection through evidence |

### B11 — Remaining environment limits

| Item | Status | Reason |
| --- | --- | --- |
| Graceful SIGTERM | **PASS (Linux container)** | `docker stop` → `[SIGTERM] shutting down gracefully…` → exit **0** in 1 s. Windows host itself still cannot deliver POSIX signals; the production target is the container |
| TinyFish research integration | BLOCKED | `TINYFISH_API_KEY` unset |
| Subgraph indexing | BLOCKED | Graph node not part of this composition |
| Cross-org custody transfer | NOT RUN | Not modelled (documented T-24) |

---

## Gate design (Phase 9)

| Profile | Command | Behaviour |
| --- | --- | --- |
| Offline | `pnpm run harness:gate` | Sets `SAMPRAAN_SKIP_LIVE_CHAIN=1` and `SAMPRAAN_SKIP_LIVE_IPFS=1`; skips are labelled, never counted as passes |
| Release | `pnpm run harness:gate:release` | Requires live Besu **and** live Kubo; fails if either is unreachable |
| E2E | `python scripts/acceptance/browser-e2e.py` | Requires the running app + `.tmp/acceptance-fixtures.json` |
| Live two-org | `node --import tsx scripts/acceptance/two-org-live.mjs` | Requires loopback app + loopback DB (refuses otherwise) |

## Traceability

Every P0/P1 fixed in this pass has: the reproduction, the code change, a
regression test, and a live re-verification. See SECURITY-VALIDATION-REPORT.md
(SEC-01…SEC-06) and CHANGE-LOG.md.
