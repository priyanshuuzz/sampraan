# Security Validation Report — Release Candidate

Scope: branch `fix/security-audit-hardening`, base commit `996ea29` plus the uncommitted
release-candidate changes. Validated on 2026-11-29/30 against a **live** Besu/QBFT chain,
a **live** Kubo node, MySQL, and the **production container image**.

Evidence is labelled three ways and never conflated:

- **Tested live** — exercised against the running application over HTTP or a real browser.
- **Tested by regression test** — executed in the suite.
- **Not tested** — listed explicitly; never counted as a pass.

## 1. Findings

| ID | Severity | Finding | Status |
| --- | --- | --- | --- |
| SEC-01 | **P0** | Cross-organization read/write exposure across assets, provenance, approvals, audit, identities, alerts, observatory. | **FIXED** — session-derived tenant scope, DB-level scoping, foreign resources `NOT_FOUND`. `server/tenant-isolation.test.ts` (13 tests) + live two-organization probes. |
| SEC-02 | P1 | Public observatory disclosed platform-wide counts. | **FIXED** — protected and organization-scoped; anonymous → `401` (live). |
| SEC-03 | P1 | Fail-closed startup error exited **0**. | **FIXED** — exits `1`; verified in the container image for two independent misconfigurations. |
| SEC-04 | **P0** | **Encrypted asset content had no tenant guard.** `content.view` authorized on `asset:read` + ownership/policy only, so an identity holding `asset:read` could fetch **another organization's decrypted plaintext** by uuid — the metadata path was fixed under SEC-01 but the plaintext path was not. | **FIXED** — `authorizeContentOperation` now resolves the tenant scope and applies `assetVisibleToScope` before any storage read or decrypt; denials emit `ASSET_CONTENT_TENANT_DENIED` and return `NOT_FOUND`. `server/content-tenant-isolation.test.ts` (14 tests). |
| SEC-05 | **P0** | **AI provenance explanation crossed organizations.** `ai.provenanceExplain` required only the AUDITOR capability, so any auditor could obtain another tenant's provenance narrative. | **FIXED** — `requireAssetVisible` runs before `canExplainProvenance`. `server/ai.provenance-tenant.test.ts` (4 tests). |
| SEC-06 | P1 | `stepup.requestChallenge` / `stepup.verify` issued and validated challenges for **foreign** assets — an existence oracle, and it polluted the other organization's audit stream with step-up events. | **FIXED** — tenant guard ordered **before** the operator-key precondition so the response cannot distinguish "no such asset" from "not your asset". 2 further tests in `server/tenant-isolation.test.ts`. |
| SEC-07 | P2 | **`/ready` is unauthenticated and echoed raw driver text**, publishing the schema-probe SQL (`information_schema` query with table names) and connection details to any anonymous caller. | **FIXED** — stable category plus an allow-listed driver code (`SCHEMA_PROBE_FAILED (ER_…)`), never the message. `server/modules/db/schema-readiness.test.ts` (5 tests). Verified in the image: `503` + `"SCHEMA_PROBE_FAILED"`. |
| SEC-08 | P1 | **A freshly migrated database had no RBAC baseline.** `roles`, `permissions` and `role_permissions` were seeded only by `server/seed-demo.mjs` (demo data), so a real deployment could mint identities but could not grant ADMIN/MANAGER/AUDITOR/USER — every non-platform-admin authorization decision denied. Found by running the acceptance suite against a fresh production database. | **FIXED** — `server/db/rbac-baseline.ts` runs from the release runner (`node dist/migrate.js`): idempotent, non-destructive, resolves both sides by natural key so pre-existing UUIDs are preserved. `server/db/rbac-baseline.test.ts` (4 tests, live DB incl. drift repair). |
| SEC-09 | P2 | Rate limiting and login throttling are process-local. | **OPEN** (T-3, T-8) — documented; per-IP semantics verified, cross-instance budget not. |
| SEC-10 | P2 | Evidence packs are mutable rows; chain receipts are recorded but not re-queried. | **OPEN** (T-23/T-26) — every pack states `chainVerification.performed=false`. |
| SEC-11 | P3 | `policies.list` exposes the global policy catalog (configuration only, no tenant data). | **ACCEPTED** — intentional read-only surface. |

No authorization rule was weakened and no tenant-scope guard was removed to make a test pass.
Two legacy unit tests that asserted `DENY` for a session with no linked identity now assert
`NOT_FOUND` (strictly stronger: no tenant scope exists), and were updated — not deleted.

## 2. Live adversarial probes (two real organizations, real logins)

Executed by `scripts/acceptance/two-org-live.mjs` against the **production container** with a
live chain and Kubo: **95/95 checks**, including 51 isolation assertions across
ADMIN/MANAGER/AUDITOR of ORG ALPHA and ORG BETA.

| Probe | Expected | Actual |
| --- | --- | --- |
| Anonymous `observatory` / `audit.list` | 401 | **401** |
| ORG B `assets.list` | Own assets only | **ORG A asset absent** |
| ORG B `assets.detail` on an ORG A uuid | No existence oracle | **404 `NOT_FOUND`** |
| ORG B `content.view` on an ORG A content version | No plaintext | **404 `NOT_FOUND`** — no CID read, no decrypt |
| ORG B `provenance` / `audit.forAsset` on ORG A | 404 | **404** |
| ORG B `ai.provenanceExplain` on ORG A | 404 | **404** |
| ORG B `stepup.requestChallenge` on ORG A | 404, no audit pollution | **404**, no event in ORG A's stream |
| ORG A AUDITOR (no content capability) reading own content | Denied by policy | **Denied** |
| Platform admin **without** a linked identity reading content | `FORBIDDEN` | **`FORBIDDEN`** |
| Step-up with a valid secp256k1 signature | Accepted once, replay rejected | **Accepted; replay/forged rejected** |
| Kubo blob inspection | Ciphertext only | **Ciphertext only** (no plaintext on the node) |
| Corrupt/truncated blob, missing CID, Kubo outage | Fail closed | **Fail closed** (`ContentUnavailableError`) |
| Production `/ready` with a dead database | 503, no internals | **503** + `"SCHEMA_PROBE_FAILED"` |
| Production start with `JWT_SECRET=short` | Refuse, exit ≠ 0 | **exit 1**, named reason |
| Production start without `ASSET_CONTENT_MASTER_KEY` | Refuse, exit ≠ 0 | **exit 1**, named reason |
| Security headers | Present | CSP, HSTS, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy` |
| Framework banner / stack traces | Absent | `x-powered-by` disabled; error JSON carries no `stack` |
| Foreign `Origin` on a mutation | Rejected | **Rejected** (same-origin check) |

Browser evidence (`scripts/acceptance/browser-e2e.py`, 51/51 against the production
container): ORG B's registry does not list ORG A assets, ORG B lists its own, the evidence
workspace is organization-scoped and role-gated, no uncaught page errors, no console errors,
no failed network requests.

## 3. Regression tests covering the boundaries

| Suite | Tests | Boundary |
| --- | ---: | --- |
| `server/tenant-isolation.test.ts` | 13 | metadata reads/writes, observatory, alerts, step-up challenge |
| `server/content-tenant-isolation.test.ts` | 14 | encrypted content: foreign read, missing identity, platform admin without identity, audit event |
| `server/ai.provenance-tenant.test.ts` | 4 | AI provenance narrative |
| `server/modules/db/schema-readiness.test.ts` | 5 | `/ready` information disclosure |
| `server/db/rbac-baseline.test.ts` | 4 | fresh-DB role/permission provisioning, idempotency, drift repair |
| `server/modules/asset-content/storage.live-ipfs.test.ts` | 16 (live) | Kubo round-trip, tamper, corruption, missing CID, outage |
| Existing DID/step-up/governance/session/error-masking suites | — | replay, rotation, maker-checker, app binding, masking |

## 4. Explictly NOT tested

- **Real model provider.** No credential was available; only the deterministic narrative path
  ran. Timeout, malformed output, outage and prompt-injection against a model are untested.
- **TinyFish** (public research): `TINYFISH_API_KEY` is unset.
- **Multi-instance rate limiting.** The 120 rpm/IP window is per process; N instances give
  N × 120 rpm. Verified per-instance only.
- **Independent penetration test.** None was performed.
- **Fuzzing** (SQLi, XSS, path traversal, SSRF) beyond existing unit coverage.
- **Hosted/WAN deployment.** Everything ran on one host; no TLS termination, WAF or CDN.
- **KMS/HSM.** The content master key is an environment variable with no rotation (T-1).

## 5. Residual risk statement

The release candidate fixes four authorization/integrity defects that each mattered on their
own — cross-tenant metadata reads (SEC-01), **cross-tenant plaintext reads (SEC-04)**,
cross-tenant AI provenance (SEC-05) and cross-tenant step-up (SEC-06) — plus two deployment
defects that fail safe or fail silent (SEC-07 disclosure, SEC-08 unusable RBAC on a fresh
database). All are covered by regression tests and by live two-organization probes.

It is still **not security-certified**: the untested areas above, process-local rate limiting,
mutable evidence packs, unverified chain receipts and the absence of KMS remain. Do not
describe this build as production-ready or certified.
