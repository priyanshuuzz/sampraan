# SAMPRAAN — Production Readiness & Security Audit

**Date:** 27 November 2026
**Scope:** the whole repository — client SPA, tRPC server, MySQL read model, Besu/QBFT contract layer, IPFS/Kubo content layer, TinyFish research module.
**Method:** source review, adversarial HTTP probes against a running instance, cold-start migration on an empty database, the project's own acceptance scripts, and the full Vitest suite. No production system was touched.

Legend: **Verified** (evidence captured below) · **Partial** (partially exercised) · **Blocked** (needs infrastructure that is not available here) · **Not implemented**.

---

## 1. Architecture

| Layer | Implementation |
| --- | --- |
| Frontend | React 19 + Vite SPA (`client/src`), tRPC v11 client, TanStack Query, Tailwind + four CSS layers (`index`, `enterprise`, `landing`, `app`, plus the new `enterprise-app`). Single entry `pages/Home.tsx` selects landing / auth / workspace. |
| API | Express + tRPC (`server/_core/index.ts`), procedure routers in `server/routers.ts` plus modules (identity, governance, asset-content, crypto-assurance, tinyfish, graph, trust-domain, security-intelligence). |
| Auth | Local scrypt password login **and** DID challenge/response (`server/modules/did`), session as a signed httpOnly cookie; platform role (`users.role`) gates admin procedures, domain roles live in `identity_roles`. |
| Data | MySQL via Drizzle (`drizzle/schema.ts`, 10 migrations, 37 tables on a cold install). |
| Chain | Hyperledger Besu QBFT, chain id 4224, 4 validators, contracts under `contracts/*.sol`, deployed through `scripts/deploy-contracts.ts`, indexed by `chain-event-indexer.ts`. |
| Content | AES-256-GCM envelope encryption (`asset-content/storage.ts`, `content.service.ts`), local encrypted storage provider; Kubo referenced through `IPFS_API_URL` and probed by `kubo.probe.ts`. |
| Research | TinyFish client with URL guard, sanitization, throttle, retry and a human-review store (`server/modules/tinyfish`). |

Data flow: browser → tRPC (cookie session) → authorization service (DB roles + ABAC context) → MySQL read model → optional Besu contract call (maker–checker) → indexer writes decisions back into `audit_events` → UI renders the read model, never the chain directly.

---

## 2. Authentication and DID

**Verified**

- Challenges are single-use and consumed atomically at the database (`UPDATE … WHERE consumed_at IS NULL AND expires_at > now`), so concurrent replays lose the race — `did-auth.service.ts:221-235`.
- Challenges are bound to DID + purpose + audience (app id) + key id + nonce + expiry; a signature for one purpose cannot satisfy another (`stepUpPurposeFor`, `did-auth.service.ts:9-23`).
- Nonces are 24 CSPRNG bytes (192-bit); `CHALLENGE_TTL_MS` bounds lifetime.
- Rotated keys are refused (`KEY_ROTATED`), and revoked/rotated key material is rejected before signature verification is trusted.
- Sessions: httpOnly, `SameSite=Lax`, `secure` derived from transport, signed with `JWT_SECRET`; startup refuses production boot with a missing/short secret (`server/_core/env.ts`).
- Login brute force: 5 failures / 15 min per email → 429 with retry hint (`server/common/login-throttle.ts`).

**Probe output**

```
1) anonymous assets.list                → 401 UNAUTHORIZED
2) admin login                          → 200 (session cookie issued)
3) admin assets.list                    → 200, rows returned
8) 7 bad passwords                      → 401 ×5, then 429 TOO_MANY_REQUESTS
```

**Finding A-1 · Medium · login throttle is also a lockout vector.** Five wrong passwords against a known email block that account for 15 minutes for everyone, and the limiter is process-local. For a live demo this means a mistyped password can stall the admin account; restart clears it. Recommended: exponential per-account delay plus per-IP budget, shared store when scaled out.

**Not implemented:** hardware-backed DID keys — signing happens with the operator key supplied in `BLOCKCHAIN_PRIVATE_KEY`/server-side DID provider (dev profile), not a user-held wallet.

---

## 3. Authorization (RBAC/ABAC)

**Verified by adversarial probes** (two real accounts, real assets):

```
anon   content.list  asset …                                    → 401
user   content.list  admin-custodied HIGHLY_SENSITIVE asset     → 403 FORBIDDEN
user   content.list  manager-custodied asset                    → 403 FORBIDDEN
manager content.list own-custody asset, no step-up              → 412 PRECONDITION_FAILED
user   identities.create (adminProcedure)                       → 403
user   governance.proposals.propose                             → 403 "requires the ADMIN role"
```

Server-side controls reviewed:

- Every content read/write passes `authorizeContentOperation`, which resolves the actor from the session and evaluates classification + custody + grants; there is no client-supplied actor id.
- Governance enforces maker–checker in code: approver ≠ requester, approver ≠ sender/recipient, self-assignment refused (`governance.router.ts:228, 582, 615, 727`).
- Admin procedures are gated by `adminProcedure` on the server, not by hiding buttons.
- Cross-organization isolation is enforced in the query layer for managers (scope = their organization) and in content grants.

**Blocked:** cross-organization probes against a second seeded organization were not possible — the demo seed creates a single organization.

---

## 4. Encryption and content handling

**Verified (source + tests)**

- AES-256-GCM with a fresh 12-byte IV per operation; DEK is 32 random bytes, wrapped with the master key using GCM (`storage.ts:102-120`).
- Auth tag is always set before decryption; a tampered object fails `final()` and the router returns a generic `NOT_FOUND` ("Stored content is unavailable") with a DENY audit event — no partial plaintext is returned (`asset-content.router.ts:214-258`).
- Production boot refuses to start without a 32-byte `ASSET_CONTENT_MASTER_KEY`; malformed keys are rejected (`storage.ts:73-85`).
- No download endpoint and no public file URL exists by design; plaintext is streamed as base64 through the authenticated tRPC call.
- Storage references are validated against traversal before use (`storage.ts:161-167`).

**Production gap (Medium):** key material lives in an environment variable; there is no KMS/HSM or envelope key rotation service. The code isolates a `KeyProvider` interface (and a PQC provider stub), so a KMS implementation can be dropped in without touching call sites.

---

## 5. IPFS / Kubo

**Blocked.** `IPFS_API_URL=http://127.0.0.1:5001/api/v0`, probe result `kubo: {configured: true, reachable: false, error: "fetch failed"}` from `/ready`. Upload/retrieval, CID generation and availability could not be exercised here. The encrypted-content path itself is exercised through the local encrypted storage provider, and encryption happens before any storage reference is created.

---

## 6. Blockchain and contracts

**Blocked.** `eth_chainId` to `http://localhost:8545` fails: Docker Desktop's engine is not running, so `pnpm run blockchain:start` cannot bring up the four validators. Therefore: no registration, minting, transfer, quorum execution, receipt or event-indexing evidence in this environment. `governance.proposals.list` and `.status` return HTTP 500 while the node is unreachable (see finding B-1).

**Source review (Partial):** contracts are present (`SampraanAssetRegistry`, `SampraanGovernance`, `SampraanAccessControl`, `SampraanIdentityRegistry`), deployment is scripted, transaction confirmation is receipt-based (`anchoring.service.ts`), and the UI now reports governance state as unavailable instead of implying success.

---

## 7. Findings

| # | Severity | Component | Finding | Status |
| --- | --- | --- | --- | --- |
| A-1 | Medium | login throttle | Account lockout as DoS vector, process-local state | Open (documented) |
| B-1 | Medium | governance router | Contract-unreachable surfaced as HTTP 500 `INTERNAL_SERVER_ERROR` instead of a typed, retryable error | **Fixed** (see 7.1) |
| B-2 | Low | `/ready` | Exposes internal integration error strings and chain mode | Accepted (internal endpoint) |
| C-1 | Low | `client/src/components/ui/chart.tsx` | `dangerouslySetInnerHTML` used for a static generated style block | Accepted (no user input) |
| D-1 | Medium (production) | key management | No KMS/HSM; master key from env only | Open, by design for demo |
| E-1 | Low | rate limiting | In-memory limiter is per-process; horizontal scaling needs a shared store | Open |
| F-1 | Info | test coverage | No browser E2E harness (no Playwright dependency); UI verified manually | Open |

No critical or high-severity defect was found in the code paths that could be exercised. No credential, private key or plaintext was observed in logs or responses during probing.

### 7.1 B-1 — fixed in this pass

**Root cause:** `governance.proposals.get/list/status` called the Besu client directly, so an RPC connection failure propagated as an untyped exception and tRPC rendered it as `INTERNAL_SERVER_ERROR` ("The request could not be completed safely"). Operators saw an application-bug message for an availability condition, and the UI had no way to distinguish "denied" from "ledger down".

**Fix:** reads now go through `governanceRead()` (`server/modules/governance/governance.router.ts`), which converts infrastructure failures into `PRECONDITION_FAILED` with an explicit retry message while letting deliberate `TRPCError`s (authorization, validation) pass through untouched.

**Evidence (live, admin session, node still down):**

```
GET governance.proposals.list   →  412
PRECONDITION_FAILED | Governance contract is unreachable — the ledger returned no state.
                       Retry once the node is available.
```

**Regression tests:** `server/governance.router.security.test.ts` → "governance: ledger availability" (2 cases: ECONNREFUSED maps to 412; an intentional FORBIDDEN is not masked). Suite: 35/35 in that file, 579/579 overall.

---

## 8. Test and verification results

| Check | Command | Result |
| --- | --- | --- |
| Type safety | `pnpm run check` | PASS (exit 0) |
| Build | `pnpm run build` | PASS (exit 0) |
| Full unit/integration suite | `SAMPRAAN_SKIP_LIVE_CHAIN=1 pnpm test` | **579 passed, 74 skipped, 40 files passed, 6 skipped, exit 0** (577 + 2 new regression tests) |
| Full suite, chain required | `pnpm test` | 579 passed; 2 suites fail by design because Besu is unreachable |
| Cold-start migrations | `FRESH_DATABASE_URL=… pnpm run verify:migrations` | **PASS 18/18** (10 migration rows, idempotent re-run, unique constraints) |
| Migration apply | `pnpm run db:migrate` on empty DB | PASS, 37 tables |
| Environment | `pnpm run check:env` | `CONFIGURATION OK` |
| Health/security headers | `PORT=3100 pnpm run health:smoke` | **PASS 14/14** (CSP, nosniff, frame DENY, no x-powered-by, anonymous 401) |
| TinyFish live | `pnpm run verify:tinyfish` | BLOCKED: `TINYFISH_API_KEY` not set — nothing claimed |
| Blockchain live | `eth_chainId` probe | BLOCKED: node unreachable (Docker engine down) |
| Kubo live | `POST /api/v0/version` | BLOCKED: connection refused |

Unit suites cover auth/DID (`did.router.security.test.ts`), governance (`governance.router.security.test.ts`), routers (`routers.security.test.ts`), TinyFish (`research.router.security.test.ts`, sanitization, URL guard, client, brief, throttle, service) and security middleware (`common/security.test.ts`).

---

## 9. Deployment readiness checklist

| Item | State |
| --- | --- |
| Production build artefact | ✅ `dist/index.js`, `dist/migrate.js` build clean |
| Env validation fail-closed | ✅ refuses weak `JWT_SECRET`, missing `VITE_APP_ID`/`DATABASE_URL`, postgres URLs |
| Schema migrations | ✅ idempotent, verified on a cold database |
| Security headers | ✅ CSP, nosniff, frame-deny, hidden x-powered-by |
| Session cookie | ✅ httpOnly, SameSite=Lax, Secure on HTTPS |
| Rate limiting | ⚠️ in-process only |
| Content encryption | ✅ AES-256-GCM envelope, master key required in production |
| Key management | ❌ no KMS/HSM |
| Chain | ❌ needs a running Besu QBFT network + deployed contracts + operator key |
| Decentralised storage | ❌ needs a running Kubo node |
| Research | ❌ needs `TINYFISH_API_KEY` |
| Observability | ⚠️ structured request logs; no metrics/tracing backend |
| Backup/restore | ❌ not implemented in-repo |

---

## 10. Honest gaps

1. Besu, Kubo and TinyFish were **not** exercised end to end here; every claim about them in this report is source review plus failure handling, not live proof.
2. No browser E2E suite exists, so UI regressions are caught by typecheck/build/manual review only.
3. The demo dataset is a dev seed; it is not a model of a multi-tenant production organization.
4. Cross-organization isolation was reviewed in code but not probed with two seeded organizations.
5. Contract behaviour was not migrated or changed in this audit.
