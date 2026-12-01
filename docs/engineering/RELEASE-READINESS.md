# Release Readiness — Release Candidate Validation (2026-11-30)

Summary of the current readiness state. Full evidence is in `RELEASE-ACCEPTANCE-REPORT.md`;
security and performance details are in `SECURITY-VALIDATION-REPORT.md` and
`PERFORMANCE-VALIDATION.md`.

## Release label

**CONDITIONAL RELEASE CANDIDATE** — no known unresolved P0/P1 defect, and every previously
BLOCKED integration gap (live Besu/QBFT, live Kubo/IPFS, browser E2E, container deployment,
load) is now closed with live evidence. Not production-ready and not security-certified: a
real model provider, a hosted/TLS/multi-replica deployment and volume testing remain
unperformed.

## Baseline

| Item | Value |
| --- | --- |
| Branch / commit | `fix/security-audit-hardening` / `996ea29` + uncommitted RC change set |
| Tested artifact | container image `sampraan-app:rc` (553 MB, non-root), `127.0.0.1:3210` |
| Release gate | `pnpm run harness:gate:release` (typecheck, inventory, tests with **live Besu + live Kubo**, production build) — **PASS in 332.2 s**, all four steps |
| Tests | **763 executed, 763 passed, 0 failed, 0 skipped** — 711 inside the gate (50 files, 52 DB-backed skipped there) + those 52 run separately against a fresh migrated + seeded MySQL 8.4 database |
| Inventory | 27 routers, 133 procedures, 37 tables, 11 migrations, 55 test files (~706 cases), 7 contracts |
| Live two-organization acceptance | **PASS 95/95** (isolation 51/51) against the container |
| Browser E2E | **PASS 51/51**, 0 × 429, desktop + mobile |
| Load sweep | **PASS** — 3,600 requests, 0 failures, 0 × 429/401 |
| Fresh-database migration (MySQL 8.4) | **PASS** — 37 application tables + journal, RBAC baseline, idempotent re-run, exit 1 on failure |
| Deployment rehearsal | **PASS** — `/ready` 200 in 8 s, fail-closed config, SIGTERM **exit 0 in 1 s** |
| Committed / pushed / deployed | **No / No / No** |

## What changed in this pass

1. **SEC-04 (P0) — encrypted content had no tenant guard.** `content.view` authorized on
   `asset:read` + ownership only, so an identity could fetch **another organization's
   decrypted plaintext** by uuid. `authorizeContentOperation` now resolves the tenant scope
   and checks `assetVisibleToScope` before any storage read or decrypt; denials emit
   `ASSET_CONTENT_TENANT_DENIED` and return `NOT_FOUND`. 14 regression tests.
2. **SEC-05 (P0) — cross-tenant AI provenance.** `ai.provenanceExplain` now calls
   `requireAssetVisible` before the capability check. 4 regression tests.
3. **SEC-06 (P1) — step-up existence oracle.** Tenant guard moved ahead of the operator-key
   precondition so a foreign asset is indistinguishable from a missing one.
4. **SEC-07 (P2) — `/ready` leaked probe SQL** to anonymous callers. Now a stable
   `SCHEMA_PROBE_FAILED` category plus an allow-listed driver code. 5 tests.
5. **SEC-08 (P1) — fresh databases had no RBAC rows.** `server/db/rbac-baseline.ts` runs from
   the release runner: idempotent, additive, natural-key resolution. 4 tests.
6. **Kubo 0.27 provider fix** — object size resolved from `BlockSize ?? CumulativeSize ??
   DataSize ?? Size`; `cat` bounded by timeout/`AbortSignal`.
7. **Harness corrections** — distinct client address per load request; browser `click_text`
   now clicks the *visible* duplicate; release profile supplies the documented
   `IPFS_API_URL` default; gate RBAC test initialises `drizzle()` lazily.

No schema change was required for the tenant fixes. No new runtime dependency.

## Gate composition (actual)

`scripts/harness/gate.mjs` runs, in order: typecheck → repository inventory → test suite →
production build, stopping at the first failure with the real exit code.

| Profile | Command | Behaviour |
| --- | --- | --- |
| Offline | `pnpm run harness:gate` | Sets `SAMPRAAN_SKIP_LIVE_CHAIN=1` / `SAMPRAAN_SKIP_LIVE_IPFS=1`; skips are labelled |
| Release | `pnpm run harness:gate:release` | Requires live Besu **and** live Kubo; fails if either is unreachable |

A skipped suite is never counted as a pass.

## Integration status

| Integration | Status |
| --- | --- |
| MySQL 8.4 | **Live — PASS** (fresh container, 38 tables, idempotent re-run) |
| Besu/QBFT write path | **Live — PASS** (mints, registration, approvals, step-up; real tx hashes) |
| Kubo/IPFS | **Live — PASS** (add → CID → cat; encrypted content read) |
| AES-256-GCM content path | **Live — PASS** |
| DID signing / verification | **Live — PASS** |
| AI provider | **PARTIAL** — deterministic path only; no model credential |
| TinyFish | **BLOCKED** — `TINYFISH_API_KEY` unset |
| Subgraph indexing | **BLOCKED** — graph node absent from the composition |
| Hosted deployment / TLS / multi-replica | **NOT RUN** — not authorized |

## Remaining blockers before an unconditional production claim

1. Real model-provider behaviour: timeout, malformed output, refusal, outage, prompt
   injection through evidence.
2. Hosted deployment on the production target: TLS termination, reverse proxy, rolling
   upgrade, multi-replica session and rate-limit behaviour.
3. Volume/soak testing beyond single-digit assets, and a frontend Web Vitals measurement.
4. Key management (KMS/HSM + rotation); shared rate limiting and login throttling;
   metrics/alerting.
5. Evidence-pack retention/WORM and independent timestamping; re-querying chain receipts.
6. Making a misconfigured contract address fail closed instead of degrading to `MOCK` (T-32).
