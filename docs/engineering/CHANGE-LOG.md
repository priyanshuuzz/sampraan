# Change Log — Module Implementation Records

Format defined in `HARNESS.md` §7. Most recent first.

---

## 2026-11-30 — Integration closure: live chain/Kubo, four authorization defects, production container rehearsal

**Changed**
- `server/modules/asset-content/asset-content.router.ts` — **SEC-04**: `authorizeContentOperation` resolves the tenant scope and applies `assetVisibleToScope` before any storage read or decrypt; denials emit `ASSET_CONTENT_TENANT_DENIED` and return `NOT_FOUND`.
- `server/modules/ai/ai.router.ts` — **SEC-05**: `requireAssetVisible` before `canExplainProvenance`.
- `server/routers.ts` — **SEC-06**: tenant guard in `stepup.requestChallenge`/`verify`, ordered before the operator-key precondition.
- `server/modules/asset-content/storage.ts` — Kubo `stat` read a non-existent `Size` (now `BlockSize ?? CumulativeSize ?? DataSize ?? Size`); `cat` blocked >60 s on a missing CID (now a Kubo `timeout=` argument + `AbortSignal`, normalized to `ContentUnavailableError`).
- `server/modules/db/schema-readiness.ts`, `server/_core/index.ts` — **SEC-07**: `/ready` reports a stable category plus an allow-listed driver code instead of raw driver text (it published the probe SQL to anonymous callers).
- `server/db/rbac-baseline.ts` (new), `server/migrate.ts` — **SEC-08**: the canonical roles/permissions/grants matrix is seeded by the release runner, idempotently and additively. Previously only `server/seed-demo.mjs` created it, so a fresh deployment had no RBAC at all.
- Tests (new): `server/content-tenant-isolation.test.ts` (14), `server/ai.provenance-tenant.test.ts` (4), `server/modules/asset-content/storage.live-ipfs.test.ts` (16 live Kubo), `server/modules/db/schema-readiness.test.ts` (5), `server/db/rbac-baseline.test.ts` (4). `server/tenant-isolation.test.ts` 11 → 13.
- Harness: `scripts/acceptance/two-org-live.mjs` (two real organizations, real password logins, live chain minting, real secp256k1 step-up signatures, 95 checks), `scripts/acceptance/browser-e2e.py` (51 browser assertions across three journeys), `scripts/acceptance/load-test.mjs` (concurrency sweep with per-request client addresses), `scripts/harness/gate.mjs` + `package.json` (`--release` / `harness:gate:release`, `SAMPRAAN_REQUIRE_LIVE_IPFS`).
- Docs: `INTEGRATION-CLOSURE-PLAN.md` (new), and rewritten `RELEASE-ACCEPTANCE-REPORT.md`, `SECURITY-VALIDATION-REPORT.md`, `PERFORMANCE-VALIDATION.md`, `DEPLOYMENT-RUNBOOK.md`, `RELEASE-READINESS.md`, `TECH-DEBT.md`.

**Why**
The release candidate had three unvalidated claims (live chain, live Kubo, cross-tenant content isolation) and no browser, load or container evidence. Running those validations surfaced four real defects that no unit test could have found: encrypted plaintext was readable across tenants, AI provenance crossed tenants, step-up leaked cross-tenant existence, and a fresh production database had no roles at all. A public readiness endpoint was also disclosing its own SQL. Each fix has a regression test, and none weakens an existing guard.

**Verified**
`pnpm run harness:gate:release` → **PASS in 332.2 s**, profile `release-live`, all four steps (typecheck, inventory, tests, build). Gate test run: 50 files passed / 5 skipped, **711 passed / 52 skipped (711 of 763)**. The 52 skipped are the five DB-backed suites (they auto-skip without `DATABASE_URL`); they were then executed against a freshly migrated and demo-seeded MySQL 8.4 database — **52/52 passed** — giving **763 executed / 763 passed / 0 failed**. Also: two-organization acceptance **95/95**, browser E2E **51/51** (0 × 429), load sweep **3,600 requests / 0 failures** against the production container. New debt **T-35** records that the gate itself does not provision a test database.

**Dependencies affected**
None added. Docker image `sampraan-app:rc` (multi-stage, non-root) is the deployment artifact exercised in the rehearsal.

**Migrations**
No new schema migration. The release runner additionally seeds the RBAC baseline (`4 roles / 14 permissions / 24 grants`), idempotent and additive.

## 2026-11-29 — Compliance evidence frontend + verification vocabulary correction

**Changed**
- `client/src/pages/CompliancePage.tsx` (new) — organization-scoped evidence workspace: category scope, preview, gaps, create, registry, detail, integrity verification, JSON/Markdown export, advisory block, role-aware denial.
- `client/src/lib/compliance.ts` (new) — DOM-free UI helpers (status tone/label, count and gap summaries, safe export filename, date-scope conversion, advisory heading).
- `client/src/lib/compliance.test.ts` (new) — 10 node-environment tests.
- `client/src/components/AppShell.tsx`, `client/src/pages/Home.tsx`, `client/src/styles/enterprise-app.css` — nav entry, breadcrumb, page wiring, scoped `.ev-*` styles on the existing design tokens.
- `server/modules/compliance/*` — items with a stored receipt are `ANCHORED`, never `VERIFIED`; `PackContents.chainVerification` (`performed: false`, `RECORDED_RECEIPT_ONLY`) added and included in the hash; `counts.verified → counts.anchored`; advisory `grounding: "verified" → "grounded"`; export disclaimer/narrative/limitations updated.
- `drizzle/schema.ts`, `drizzle/0010_compliance_evidence_packs.sql` — `verifiedCount → anchoredCount` (migration `0010` is unreleased, so it was corrected in place).
- `server/compliance.evidence-packs.test.ts` — 23 → 24 tests; new regression asserts no item is `VERIFIED`.
- Docs: `PRODUCTIZATION-PLAN.md`, `IMPLEMENTATION-STATUS.md`, `RELEASE-READINESS.md` (new); `COMPLIANCE-EVIDENCE-PACKS.md`, `TECH-DEBT.md` (T-4/T-5 updated, T-25/T-26 added); regenerated inventory.

**Why**
The M1 module was complete and tested but unreachable from the product, and it labelled a recorded chain receipt `VERIFIED` even though nothing was re-queried. An auditor could not produce or verify a pack without a terminal, and the artifact over-claimed. This pass makes the workflow usable and makes the claim honest, without adding a dependency, a chain write or a second authorization path.

**Dependencies affected**
Compliance router and module, audit write path, existing tRPC client and design system. No npm change, no contract change. Organization scope still comes from the actor identity.

**Migrations**
`0010` corrected in place and applied to the local dev database (11 migrations total). Rollback: drop `evidence_packs`; no other table altered.

## 2026-11-28 — M1 compliance evidence packs

**Changed**
- `server/modules/compliance/evidence.types.ts` — categories, verification vocabulary, evidence/gap/pack contracts.
- `server/modules/compliance/evidence.pack.ts` — canonical JSON, deterministic evidence ids, actor pseudonyms, chain-evidence classification, dedupe/scope normalization, integrity hash.
- `server/modules/compliance/evidence.collect.ts` — source port + collection over assets, audit events, custody, content versions, approvals and authorization decisions; gaps for absent categories.
- `server/modules/compliance/evidence.source.ts` — SQL adapter scoped by `assets.ownerIdentityId → identities.organization`; version projection excludes storage/key columns.
- `server/modules/compliance/evidence.store.ts` — `evidence_packs` persistence, organization-scoped reads, export bookkeeping.
- `server/modules/compliance/evidence.narrative.ts` — deterministic summary, grounding validation, prohibited-claim rejection, provider-outage fallback.
- `server/modules/compliance/evidence.export.ts` — JSON (`sampraan.evidence-pack/v1`) and Markdown export.
- `server/modules/compliance/evidence.authorization.ts` — ADMIN/AUDITOR gate on top of the shared `requireActor`; organization from the actor only.
- `server/modules/compliance/compliance.router.ts` — `categories`, `preview`, `create`, `list`, `get`, `verify`, `export`; mounted as `compliance` on `appRouter`.
- `drizzle/schema.ts` + `drizzle/0010_compliance_evidence_packs.sql` + journal — `evidence_packs` (37th table, 11th migration).
- `server/compliance.evidence-packs.test.ts` — 23 tests.
- Docs: `docs/architecture/COMPLIANCE-EVIDENCE-PACKS.md`; updates to the architecture map, module catalog, tech-debt register and AI threat model.

**Why**
Auditors ask for "all decisions on CRITICAL assets with chain confirmation status". The platform held the records but had no verifiable artifact. This module adds a read-only, organization-scoped projection with a deterministic hash so an export can be re-verified, without creating a new trust boundary, a chain write, or a route for AI output to become evidence.

**Dependencies affected**
Audit read model, asset registry, custody read model, content version metadata, approvals, authorization decisions, shared actor gate, AI gateway (advisory only). No new npm dependency. No contract change. Kubo/IPFS, Besu and TinyFish untouched.

**Migrations**
`0010_compliance_evidence_packs` — additive table + organization index. Applied to a freshly created throwaway MySQL 8 database (`sampraan_m1_migrate_check`): 11/11 migrations applied, table columns and indexes verified, database dropped afterwards. No existing table altered.

**Tests executed (actual)**
- `npx tsc --noEmit` → exit 0.
- `npx vitest run server/compliance.evidence-packs.test.ts` → **23 passed**.
- `SAMPRAAN_SKIP_LIVE_CHAIN=1 npx vitest run --reporter=json` → 48 files (42 passed, 6 skipped), 695 tests: **621 passed, 0 failed, 74 skipped**.
- `pnpm run harness:gate` (offline profile) → **PASS** in 112.0s on the final code (an earlier run also passed in 167.2s): typecheck, inventory (27 routers / 133 procedures / 37 tables / 11 migrations / 48 test files), full suite, build.
- Live Besu/IPFS suites: **not run** (engine unavailable). No chain evidence is claimed by this module.

**Verification (UI/runtime)**
No UI was added or inspected; the module is API-only in this pass. Export rendering was verified by tests (JSON shape, Markdown sections), not by a browser download.

**Incomplete / follow-ups**
PDF export (T-22); pack retention/WORM and optional anchoring (T-23); owner-based tenancy and cross-org custody (T-24); frontend evidence-pack panel; identity-registry events outside asset scope; no independent timestamp for packs.

---

## 2026-11-28 — AI intelligence layer (foundation, Modules 2 + 7)

**Changed**
- `server/modules/ai/types.ts` — provider contracts, typed errors, output cap, safe URL formatting.
- `server/modules/ai/providers.ts` — deterministic fallback, Ollama, OpenAI-compatible adapters.
- `server/modules/ai/gateway.ts` — provider selection, `aiStatus`, audited `completeWithAudit`.
- `server/modules/ai/tool-gateway.ts` — agent tool registry + permission/approval/schema/timeout enforcement + audit.
- `server/modules/ai/provenance-intelligence.ts` — evidence facts, deterministic narrative, model grounding validation.
- `server/modules/ai/ai.router.ts` — `ai.status`, `ai.provenanceExplain`; mounted as `ai` on `appRouter`.
- `server/modules/authorization/actor.service.ts` — extracted the shared session→actor gate; governance now imports it (no behaviour change, 35 governance tests still pass).
- `.env.example` — documented optional AI variables.
- Docs: `docs/architecture/AI-INTELLIGENCE.md`, `docs/engineering/OPEN-SOURCE-EVALUATION.md`, `docs/engineering/AI-THREAT-MODEL.md`, updates to the architecture map, module catalog and tech-debt register.

**Why**
SAMPRAAN had no AI layer, and adding one naively would have introduced provider lock-in, an egress path for confidential metadata, and a route for model output to influence governance. This slice establishes the boundary first: provider-agnostic gateway, read-only tool allowlist, and explanations that are rejected when they cite evidence the platform does not have.

**Dependencies affected**
Provenance read model (consumed read-only), audit writer (new event types `AI_COMPLETION`, `AI_COMPLETION_FAILED`, `AI_TOOL_INVOKED`, `AI_PROVENANCE_EXPLAINED`), authorization actor gate (shared). No new npm dependency. No table, migration or contract change. IPFS/Kubo, Besu and TinyFish untouched; TinyFish is now strictly optional for AI features.

**Migrations**
None.

**Tests executed (actual)**
- `npx tsc --noEmit` → exit 0.
- `npx vitest run server/ai.gateway.security.test.ts` → 19 passed.
- `npx vitest run server/ai.gateway.security.test.ts server/governance.router.security.test.ts` → 54 passed.
- `pnpm run harness:gate` (offline profile) → PASS: typecheck, inventory (26 routers / 126 procedures / 36 tables / 10 migrations / 47 test files), full suite, build.
- Full suite (`SAMPRAAN_SKIP_LIVE_CHAIN=1 npx vitest run --reporter=json`) → 47 files, 672 tests: **598 passed, 0 failed, 74 skipped**.
- Live Besu/IPFS suites: **not run** (Docker engine and Kubo unavailable in this environment).

**Verification**
No UI was added or inspected; the module is API-only in this pass.

**Incomplete / follow-ups**
Document ingestion, OCR, embeddings and semantic retrieval (designed, not built); per-organization external-model policy; per-actor AI quota; live-provider latency measurements; frontend surface for `ai.provenanceExplain`; auditor organization scoping proof.

---

## 2026-11-29 — Release candidate validation: cross-organization isolation fixed

**Summary**
A release-readiness pass treated the build as a multi-organization product and found that the
record-level authorization boundary was organization-blind: any authenticated user could list,
read, and in the transfer path evaluate, another organization's assets, identities, audit events
and alerts. This change makes the session's linked identity the only source of organization
scope, adds database-level scoped queries, and closes two adjacent deployment issues.

**Changed files**
- `server/modules/authorization/tenant-scope.ts` (new) — `resolveTenantScope`,
  asset/identity/alert visibility; organization always from the session, never from input.
- `server/db.ts` — `getIdentitiesWithRoles(organization?)`, `getOrganizationIdentityIds`,
  `listAssetsForOrganization`, `listAuditEventsForOrganization`,
  `listSecurityAlertsForOrganization`, `getSecurityAlertById`.
- `server/routers.ts` — tenant scope on `assets.list/detail/authorizeTransfer`, `provenance`,
  `approvals.list/request/decide`, `policies.evaluateTransfer`, `audit.list/forAsset`,
  `identities.list/detail/history`, `alerts.list/setStatus`, and `observatory` (now protected).
- `server/_core/index.ts` — startup failure exits non-zero instead of 0.
- `client/src/hooks/useSampraanData.ts` — observatory queried only when authenticated.
- `server/tenant-isolation.test.ts` (new) — 11 adversarial isolation tests.
- Existing router suites updated with organization-bearing fixtures and the stricter
  `NOT_FOUND` outcome for an unscoped session.
- New docs: `RELEASE-ACCEPTANCE-REPORT.md`, `SECURITY-VALIDATION-REPORT.md`,
  `PERFORMANCE-VALIDATION.md`, `DEPLOYMENT-RUNBOOK.md`, `BACKUP-RESTORE.md`;
  `RELEASE-READINESS.md` and `TECH-DEBT.md` updated.

**Why**
Hiding a button is not authorization. The compliance module was correctly scoped, but the rest
of the API returned every tenant's rows, so the platform could not be offered to two
organizations on one deployment.

**Migrations**
None. The fix uses existing ownership columns and indexes.

**Tests executed (actual)**
- `npx tsc --noEmit` → exit 0.
- `SAMPRAAN_SKIP_LIVE_CHAIN=1 npx vitest run` → 50 files (44 passed, 6 skipped),
  **644 passed, 74 skipped, 0 failed**.
- `pnpm run harness:gate` → **PASS in 93.5 s** (typecheck, inventory, tests, build).
- `FRESH_DATABASE_URL=… node scripts/verify-migrations.mjs` → **PASS 18/18**.
- Backup/restore drill: counts matched and asset checksum identical.
- Live probes: anonymous observatory `401`; foreign asset absent from the list, detail and
  `audit.forAsset` return `404`; production start with a short `JWT_SECRET` exits `1`.
- Live Besu/Kubo/model suites: **not run** (not available).

**Incomplete / follow-ups**
Content-version tenancy still needs a two-tenant test; live chain/Kubo validation remains
blocked; rate limiting and login throttling remain process-local.
