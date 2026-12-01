# Implementation Status

Updated 2026-11-29. Labels: **PASS** (directly tested) · **PARTIAL** · **FAIL** · **BLOCKED** ·
**NOT RUN**. A skipped test is never a PASS.

## Surfaces, newest change first

| Surface | Route / entry | Backend | Status | Evidence |
| --- | --- | --- | --- | --- |
| Compliance evidence packs | Workspace → Governance → **Evidence Packs** (`CompliancePage.tsx`) | `compliance.categories/preview/create/list/get/verify/export` | **PASS** (browser, auditor) | Preview → create → `EVP-CE71396E612A-2374`, 67 items / 0 anchored / 67 recorded / 4 gaps; `verify` returned `valid: true`; JSON + Markdown downloaded (export count 3×); audit row `EVIDENCE_PACK_CREATED`; detail header refreshed after export |
| Compliance role denial | same route, USER session | same | **PASS** (browser + API) | UI: badge `ROLE REQUIRED`, alert "requires the ADMIN or AUDITOR role", no pack list rendered. API: `compliance.list` and `compliance.create` → HTTP 403 `FORBIDDEN`; anonymous → 401 |
| Compliance API contract | `server/modules/compliance/*` | — | **PASS** (tests) | `server/compliance.evidence-packs.test.ts` — 24 passed, incl. two-tenant isolation, cross-org get/export/verify → `NOT_FOUND`, hash determinism/tamper, AI outage/hallucination/compliance-claim rejection, and "never labels a recorded chain receipt as VERIFIED" |
| Compliance UI logic | `client/src/lib/compliance.ts` | — | **PASS** (tests) | `client/src/lib/compliance.test.ts` — 10 passed |
| Overview / Assets / Governance / Access / Audit / Identity / Alerts / Settings | existing workspace pages | existing procedures | **PARTIAL** — pre-existing, not re-verified this pass | Rendered during navigation; not re-tested end-to-end here |
| Asset registration, versions, custody transfer (live chain) | Assets / Approvals | `assets.*`, `content.*`, `governance.*` | **BLOCKED** — no Besu/QBFT node in this environment (74 tests skipped, ledger `standby`, block 0) | Gate note: live suites skipped, not passed |
| AI advisory narrative | inside pack creation | AI gateway | **PARTIAL** — deterministic path exercised in the live run (no provider configured); model path covered by mocked-HTTP tests | `advisory.providerId = deterministic`, `degraded: true` |
| Browser E2E harness | — | — | **NOT RUN** — no harness exists; decision recorded in PRODUCTIZATION-PLAN §5 (T-4) | — |
| PDF evidence export | — | — | **NOT RUN** — no renderer in project (T-22) | — |

## Changed in this pass

1. **Verification vocabulary.** `VERIFIED` → `ANCHORED` for items carrying a recorded receipt;
   `PackContents.chainVerification` (`performed: false`, `RECORDED_RECEIPT_ONLY`) added and hashed;
   `counts.verified` → `counts.anchored`; DB column `verifiedCount` → `anchoredCount`; advisory
   `grounding: "verified"` → `"grounded"`; export disclaimer and narrative updated.
2. **Evidence workspace.** New `CompliancePage.tsx` + `client/src/lib/compliance.ts` + scoped styles
   in `enterprise-app.css`; nav entry and breadcrumb in `AppShell.tsx`; page wiring in `Home.tsx`.
3. **Tests.** New `client/src/lib/compliance.test.ts` (10); `compliance.evidence-packs.test.ts`
   extended to 24.
4. **Docs.** This file, `PRODUCTIZATION-PLAN.md`, `RELEASE-READINESS.md`,
   `COMPLIANCE-EVIDENCE-PACKS.md` (vocabulary), `TECH-DEBT.md` (T-4/T-5 updated, T-25/T-26 added),
   `CHANGE-LOG.md`.
5. **Local operations.** Migration `0010` applied to the local dev database
   (`mysql://root@127.0.0.1:3307/sampraan`) — additive table only; dev server restarted to load
   the new server code.

## Known inconsistencies fixed during verification

- Pack detail kept saying "never exported" after a successful export. The export handler now
  invalidates `compliance.get` as well as `compliance.list`; re-checked in the browser
  (`last exported … (3×)`).
