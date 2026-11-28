# SAMPRAAN — Engineering Harness

Every module, fix or refactor in this repository follows the process below. The harness is deliberately boring: it exists so that a security-critical platform can accept new features without re-litigating the same questions.

**Loop:** Discover → Specify → Impact Analysis → Design → Implement → Integrate → Test → Review → Refine → Verify.

---

## 1. Repository context engine

```bash
pnpm run harness:inventory   # regenerate docs/architecture/generated-inventory.{md,json}
```

The generator reads the actual sources — `server/routers.ts` mount tree, `*.router.ts` guard usage, `drizzle/schema.ts`, the migration journal, test files, contracts, `.env.example` — and writes both a human and a machine inventory. Treat a diff in that file as a signal: new router, new table, new migration, or lost coverage.

Before writing code, answer from the inventory, not memory:

1. Does a procedure already do this? (124 procedures today)
2. Does a table already own this data? (36 tables)
3. Is there an existing service, interface or event flow to extend?
4. Is a migration already pending that touches these tables?

## 2. Feature specification (required before implementation)

Copy this block into the change record (section 8) and fill every field. An "n/a" is a decision, an empty field is a defect.

```
### Feature: <name>
- Business objective:
- Primary users / roles:            (ADMIN, MANAGER, AUDITOR, USER, partner)
- Functional requirements:          (numbered, testable)
- Non-functional:                   (latency, volume, availability, retention)
- Data model impact:                (tables, columns, indexes, migration id)
- API contract:                     (router.procedure, input schema, output, error codes)
- Frontend integration:             (route/section, permission-aware states)
- Blockchain requirement:           (none | commitment | governance action + receipt handling)
- Security implications:            (authorization rule, new trust boundary, secrets)
- Failure scenarios:                (chain down, storage down, DB conflict, partial write)
- Acceptance criteria:              (observable, each mapped to a test)
```

## 3. Impact analysis (before editing)

```
Files/areas affected:
Existing APIs impacted:              (and whether their contract changes)
Migrations required:                (backward compatible? defaults? backfill?)
Contract changes:                   (deployment + compatibility note)
Authorization changes:              (which procedure guards change, and why)
Backward compatibility:             (old clients, existing rows, env vars)
Regression risk + mitigations:
Rollback plan:
```

Rules that are not negotiable:

- No new authorization path. Extend `authorization.service` / existing guards.
- No schema change without a journaled migration and a cold-start check.
- No on-chain write reported as success without a receipt.
- No confidential content or personal data on chain.
- No contract change without a documented deployment plan and tests.

## 4. Security impact assessment (every module)

- [ ] Actor is resolved server-side from the session, never from input.
- [ ] Organization/custody scope checked in the query, not only in the UI.
- [ ] New procedure has the least-privileged guard (`protected` vs `admin`).
- [ ] Response contains no secrets, keys, storage paths or other actors' data.
- [ ] Input is zod-validated; identifiers are format-checked.
- [ ] Failure returns a typed error (403/404/409/412/429), not a 500.
- [ ] Deny and failure paths write an audit row where the resource is sensitive.
- [ ] Decryption/tamper failure returns no partial plaintext.
- [ ] New env var is in `.env.example` and validated by `check:env`.
- [ ] Rate/size limits exist for anything user-supplied or externally fetched.

## 5. Test layers (map every acceptance criterion to one)

| Layer | Where | Command |
| --- | --- | --- |
| Unit | pure services, policies, sanitizers | `npx vitest run <file>` |
| Router/integration (mocked DB + chain) | `server/*.security.test.ts`, `*.router.test.ts` | `npx vitest run server/<file>` |
| Database/migrations | `scripts/verify-migrations.mjs` | `FRESH_DATABASE_URL=… pnpm run verify:migrations` |
| Live chain/storage | `besu-contracts.test.ts` etc. | `SAMPRAAN_REQUIRE_CHAIN=1` with services up |
| Runtime smoke | HTTP surface | `pnpm run health:smoke` |
| UI | manual (no Playwright in repo) | record what was inspected |

Never report skipped as passed. `harness:gate` prints which profile it ran.

## 6. Definition of done / quality gate

```bash
pnpm run harness:gate
# typecheck → inventory → tests (offline profile) → build
# with infrastructure available:
SAMPRAAN_REQUIRE_CHAIN=1 pnpm run harness:gate
```

Severity classification for anything found: **Critical** (auth bypass, key/secret exposure, data loss) · **High** (IDOR, unchecked scope, false success on chain write) · **Medium** (missing limit, misleading state, unavailable-error masking) · **Low** (cosmetic, defence-in-depth) · **Informational**.

A module ships only when: acceptance criteria met; existing suites still pass; server-side authorization proven by a test or probe; no Critical/High open; documentation and inventory regenerated.

## 7. Change record (append per module)

```
## <date> — <module/feature>
Changed:
Why:
Dependencies affected:
Migrations:
Tests executed (actual):        command → counts
Verification (UI/runtime):
Incomplete / follow-ups:
```

## 8. Current harness assets

| Asset | Purpose |
| --- | --- |
| `scripts/harness/inventory.mjs` | repository context engine (read-only) |
| `scripts/harness/gate.mjs` | typecheck + inventory + tests + build, with offline/chain profiles |
| `.github/workflows/ci.yml` | runs the gate on every push/PR, uploads the inventory |
| `docs/architecture/ARCHITECTURE-MAP.md` | boundaries, data ownership, enforcement points, risks |
| `docs/architecture/generated-inventory.md` | regenerated snapshot of routers/tables/migrations/tests |
| `docs/engineering/MODULE-CATALOG.md` | existing vs proposed capability, prioritisation |
| `docs/engineering/TECH-DEBT.md` | debt register with severity and status |
| `docs/engineering/OPEN-SOURCE-EVALUATION.md` | verified licenses + technology decisions |
| `docs/engineering/AI-THREAT-MODEL.md` | AI threats, controls and open risks |
| `docs/engineering/CHANGE-LOG.md` | per-module implementation records |
| `docs/security-audit-2026-11.md` | security findings and evidence |
| `docs/DEMO-RUNBOOK.md` | repeatable environment + demo procedure |
