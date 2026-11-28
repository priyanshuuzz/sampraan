# Change Log — Module Implementation Records

Format defined in `HARNESS.md` §7. Most recent first.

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
