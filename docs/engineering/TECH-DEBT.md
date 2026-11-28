# SAMPRAAN — Technical Debt Register

Status values: **Open** · **Mitigated** (contained, still present) · **Fixed** · **Accepted** (deliberate, documented).

| ID | Area | Debt | Risk | Status |
| --- | --- | --- | --- | --- |
| T-1 | Key management | Master content key comes from `ASSET_CONTENT_MASTER_KEY`; no KMS/HSM or automated rotation | High in production | Open — `KeyProvider` interface exists for a drop-in adapter |
| T-2 | CI | No pipeline ran typecheck/tests/build automatically | High | **Fixed** — `.github/workflows/ci.yml` + `pnpm run harness:gate` |
| T-3 | Rate limiting | Login throttle and request limiter are process-local; horizontal scaling splits the budget | Medium | Open — needs Redis/shared store |
| T-4 | Test coverage | No browser E2E harness (no Playwright); UI verified manually | Medium | Open — inventory records 46 test files, all server-side |
| T-5 | Frontend structure | Most authenticated pages live in `pages/Home.tsx` as dense single-line components | Medium | Mitigated — new work lands in separate files (`OverviewPage.tsx`); extract when touched |
| T-6 | Background work | No scheduler/worker for retries, webhook delivery or lifecycle automation | Medium | Open — blocks modules M2/M8 |
| T-7 | Chain availability | Governance reads fail when Besu is down | Medium | **Fixed** — typed `PRECONDITION_FAILED` + honest UI (audit B-1) |
| T-8 | Auth lockout | Five bad passwords block an account for 15 minutes for everyone (DoS-by-lockout) | Medium | Accepted for demo; needs per-IP budget + backoff |
| T-9 | Observability | Structured request logs only; no metrics, tracing or alerting backend | Medium | Open |
| T-10 | Health disclosure | `/ready` returns integration error strings and chain mode | Low | Accepted — internal endpoint; restrict at the edge |
| T-11 | Tenant isolation | Organization is a scope field; cross-organization isolation is not proven by a two-tenant test | Medium | Open — single-org seed; add a second org fixture |
| T-12 | Contract change safety | Contract edits have no upgrade/migration runbook beyond redeploy | Medium | Open — document before any ABI change |
| T-13 | Migration drift | Verification requires an operator to supply `FRESH_DATABASE_URL` manually | Low | Mitigated — documented command; not in CI (no MySQL service job yet) |
| T-14 | Duplicate export logic | Audit JSON export lives inside a page component rather than a service | Low | Open — move to a server endpoint when compliance packs (M1) land |
| T-15 | Chart primitive | `client/src/components/ui/chart.tsx` injects a static style block with `dangerouslySetInnerHTML` | Low | Accepted — no user input reaches it |
| T-16 | Secrets in dev | `.env` carries a dev operator key and master key for local runs | Low | Accepted — dev-only values; production must inject its own |
| T-17 | AI providers | Adapters tested with mocked HTTP only; no live Ollama/vLLM run in this environment | Medium | Open — no latency/throughput claim until measured |
| T-18 | AI retrieval | No embeddings, vector index or document ingestion; semantic search over asset content absent | Medium | Open — MySQL FULLTEXT first, Qdrant only if justified |
| T-19 | AI egress policy | `AI_ALLOW_EXTERNAL` is process-wide; no per-organization authorization for external models | Medium | Open — must precede any external provider use with customer data |
| T-20 | AI quota | No per-actor/per-org model budget or concurrency cap | Medium | Open — relies on HTTP rate limiting today |
| T-21 | Actor helper | `requireActor` now shared via `authorization/actor.service`; AUDITOR organization scoping still role-based only | Medium | Mitigated — two-tenant proof still missing (see T-11) |

## Working rules

1. New debt must be added here **in the same change** that introduces it, with a status and a reason.
2. T-1, T-3, T-6 and T-11 are prerequisites for any production claim; none of them can be closed by a UI change.
3. Fixed items keep their row — the register is a history, not a to-do list.
