# Productization Plan — SAMPRAAN

Status: living document. Updated 2026-11-29.
Source of truth for *what is being productized next*, not a claim that everything below is done.
Implementation evidence lives in `IMPLEMENTATION-STATUS.md` and `RELEASE-READINESS.md`.

## 1. Baseline (verified in this repository, 2026-11-29)

Stack: React 19 + Vite + Tailwind 4 (client), Express 5 + tRPC 11 (server), MySQL + Drizzle,
Hyperledger Besu QBFT + Solidity contracts, `did:sampraan` identities, AES-256-GCM envelope
encryption with Kubo/IPFS content storage, a provider-independent AI gateway (advisory only),
and the M1 compliance evidence pack module.

Verified numbers at the start of this pass:

| Signal | Value |
| --- | --- |
| Routers / procedures | 27 / 133 |
| Tables / migrations | 37 / 10 applied (11 with `0010`) |
| Test files / cases | 48 / 695 (621 passed, 74 skipped with no live Besu/Kubo) |
| `harness:gate` | PASS (offline profile) |
| Client pages | Landing, auth gate, and an authenticated workspace (`Overview`, `Assets`, `Governance`, `Access Control`, `Audit Evidence`, `Identity`, `Intelligence`, `Alerts`, `Administration`, `Settings`) |

The workspace was already dense and real: nearly every screen calls a tRPC procedure, and the
server (not the client) enforces RBAC/ABAC.

## 2. Gaps found in this pass

1. **Compliance evidence packs had no frontend.** The M1 API (`compliance.*`) was complete and
   tested but unreachable from the product. An auditor could not preview, create, verify or
   export without a terminal.
2. **The evidence vocabulary over-claimed.** Items were labelled `VERIFIED` when a transaction
   hash and block number had merely been recorded. Nothing was re-queried. That contradicts the
   product rule that `VERIFIED` is reserved for evidence that actually passed verification.
3. **No productization context.** `PRODUCTIZATION-PLAN`, `IMPLEMENTATION-STATUS` and
   `RELEASE-READINESS` did not exist, so each pass re-derived the same architecture.
4. **No browser/component test harness.** Only node-environment logic tests exist. No Playwright,
   no jsdom, no testing-library.

## 3. Work selected for this pass (frontend-first, smallest complete vertical slices)

| # | Slice | Why now | Depends on |
| --- | --- | --- | --- |
| S1 | Correct the evidence verification vocabulary end-to-end (API, export, narrative, DB column, docs, regression test) | Compliance artifact must not over-claim; explicitly required | `compliance` module |
| S2 | Compliance evidence workspace in the existing design system: category scope, preview, gaps, create, list, detail, integrity verify, JSON/Markdown export, advisory narrative separation, role-aware denial | The only fully-tested module with zero UI | S1 |
| S3 | Node-environment tests for the new UI logic (pure helpers) | Cheap, no new dependency, matches repo convention | S2 |
| S4 | Productization/release context documents | Prevent re-discovery; evidence for the release claim | S1–S3 |

Deliberately **not** built in this pass (see §6): a browser E2E harness, PDF export, pack
retention/WORM, scheduled generation, organization switching/membership changes, a new dashboard.

## 4. User journeys and their backend contract

| Journey | UI surface | Procedures | Authorization |
| --- | --- | --- | --- |
| Sign in / session | Auth gate | `auth.login`, `auth.me`, `auth.logout` | session cookie (httpOnly) |
| Asset registration | Assets → Register asset | `assets.create` | admin |
| Version lifecycle | Asset workspace | `content.*` | identity + grants |
| Access decision | Access Control | `assets.authorizeTransfer` | policy engine |
| Custody governance | Approvals / Assets | `governance.*`, `assets.assign` | maker–checker |
| Audit trail | Audit History | `audit.list` | authenticated |
| **Evidence pack scope → preview → create → verify → export** | **Evidence Packs** | **`compliance.categories/preview/create/list/get/verify/export`** | **ADMIN or AUDITOR + non-empty organization** |

The organization for every evidence call comes from the authenticated actor's identity record.
No procedure accepts an organization from client input; a foreign pack id returns `NOT_FOUND`.

## 5. Testing strategy and the E2E decision

Repository convention is node-environment tests (`vitest`, `environment: "node"`) covering server
behaviour and pure client logic. There is no DOM test stack and no Playwright.

Decision: **do not add jsdom/testing-library or Playwright in this pass.**

- New UI logic was extracted into DOM-free helpers (`client/src/lib/compliance.ts`) and tested
  in the existing setup (10 tests).
- The rendered surface was exercised manually in the project browser against the live dev
  server, with the exact routes and outcomes recorded in `IMPLEMENTATION-STATUS.md`.
- Rationale: a component/E2E harness is a real dependency and maintenance commitment; adding it
  silently would contradict "add dependencies only with justification". It is recorded as T-4
  with the concrete option (Playwright against the loopback dev server + seeded demo data).

## 6. Decisions and trade-offs

| Decision | Trade-off |
| --- | --- |
| `ANCHORED` replaces `VERIFIED` for recorded chain receipts; `VERIFIED` now only describes the pack's own recomputed hash | Existing packs (a fresh dev table, no production data) change vocabulary; the exported artifact gains `chainVerification.performed = false`, which is inside the integrity hash |
| Pack `anchoredCount` column renamed from `verifiedCount` | Migration `0010` was edited in place because it has never been released; no data migration path needed |
| Compliance UI lives in a new `CompliancePage.tsx` rather than inside `Home.tsx` | Follows T-5 mitigation; `Home.tsx` remains dense for older pages |
| No PDF export | No renderer in the project; adding one was not justified (T-22) |
| Evidence pack tenancy stays asset-ownership based | Cross-org custody is not modelled (T-24); documented rather than silently guessed |
| No chain re-query during pack generation | A pack must be generatable while the ledger is down; `chainVerification` makes the omission explicit (T-26) |
| No new runtime dependency at all | The surface reuses the existing design system and tRPC client |

## 7. Security constraints (non-negotiable)

1. Every protected procedure validates the session and derives scope from identity — never from
   client input.
2. Organization isolation is enforced at SQL (owner identity join) and re-checked in normalization.
3. Foreign evidence packs answer `NOT_FOUND`, not `FORBIDDEN`, so existence is not revealed.
4. AI output is advisory, structurally separate, and excluded from counts and the integrity hash.
5. No asset content, storage reference, wrapped key, IV or tag is ever included in a pack/export.
6. The client is never an authorization boundary: the page's role check only improves messaging.
7. No confidential content, PII or keys on-chain; no chain write is introduced by this pass.

## 8. Acceptance criteria for this pass

- [x] Evidence vocabulary corrected, with a regression test asserting no item is `VERIFIED`.
- [x] Evidence workspace performs the full journey against real procedures, with loading, empty,
      error and role-denied states.
- [x] Exports are generated server-side and downloadable from the UI; export bookkeeping is audited.
- [x] Typecheck, focused tests, full suite and `harness:gate` pass on the final tree.
- [x] Browser verification recorded for the auditor journey and the USER denial.
- [x] Context and release documents written from measured results.
