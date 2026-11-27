# SAMPRAAN Asset Intelligence — TinyFish Integration

**Feature:** authorized users can research *public* technical information about a registered
SAMPRAAN asset (standards, supplier/component references, industry documentation) and receive a
**source-linked draft brief** that a *different* authorized human must approve.

**Status:** implemented and covered by mocked automated tests. **Live provider verification is
BLOCKED in this environment** because `TINYFISH_API_KEY` is not provisioned (see
[Live verification](#live-verification)).

---

## 1. Architecture discovered (reused, not duplicated)

| Concern | Existing SAMPRAAN module reused | How this feature uses it |
| --- | --- | --- |
| Session / auth | `server/_core/trpc.ts` `protectedProcedure`, `server/_core/sdk.ts` | Every route is a protected procedure; no new auth path |
| Identity (DID) | `identities` + `did_records` (read model) | Requester/reviewer are SAMPRAAN identities resolved server-side from the session; their DID is recorded in evidence |
| RBAC/ABAC | `modules/authorization/authorization.service.ts`, `modules/asset-content/content.service.ts` `evaluateContentAccess` | Research reuse the same VIEW gate (identity status, lifecycle, role/permission, classification, custody/ownership/grants, step-up probe) |
| Asset registry & versions | `assets`, `asset_content_versions` | Research is linked to an asset row and optionally a content version (FKs) |
| Audit / provenance | `createAuditEvent`, `audit_events` | Every stage, refusal, edit, approval and rejection is an audit event |
| Blockchain anchoring | `modules/blockchain/anchoring.service.ts` | Approved brief **hash only** is offered to the existing best-effort anchoring workflow |
| Storage / encryption | AES-256-GCM content module | **Not used** — no asset content is read, transmitted or copied by this feature |
| Approval workflow | `approvals` router (separation of duties) | Same rule applied: the requester can never approve their own research |
| Rate limiting | `common/security.ts` (global), `common/login-throttle.ts` (pattern) | Added a per-identity research throttle modelled on the login throttle |

**LLM provider:** none is configured in this build (`server/_core/systemRouter.ts` records that the
template `llm` router was removed; `BUILT_IN_FORGE_API_*` is unused). The brief is therefore
**extractive**, never generative — see §5.

---

## 2. What was added

### Backend (`server/modules/tinyfish/`)

| File | Responsibility |
| --- | --- |
| `tinyfish.config.ts` | Server-only credential/config; presence-only description for `/health`-style surfaces |
| `tinyfish.errors.ts` | Typed error codes + status→code mapping + secret-free descriptions |
| `tinyfish.schemas.ts` | Zod schemas for the documented Search/Fetch responses (bounded, unknown fields dropped) |
| `tinyfish.client.ts` | The only place the key is attached. Timeout, retries with jittered backoff + `Retry-After`, response-size cap, correlation id, safe logging |
| `url-guard.ts` | Structural + DNS SSRF guard for every URL that may reach the provider |
| `sanitization.ts` | Fail-closed metadata allowlist/classification/secret scanner; composes the search query |
| `brief.ts` | Deterministic extractive brief with citations, corroboration flag and hash |
| `research.store.ts` | Persistence for the three research tables (guarded status transitions) |
| `research.service.ts` | Orchestration (`startAssetResearch`), review (`decideResearchBrief`), revisioning (`editResearchBrief`), read gate (`assertResearchAccess`) |
| `research-throttle.ts` | Per-identity initiation throttle (5 / 10 min, 12 / hour) |
| `asset-intelligence.router.ts` | tRPC `research.*` router |

Also modified: `server/routers.ts` (mounts `research`), `server/modules/blockchain/anchoring.service.ts`
(adds `anchorResearchBrief` — hash-only, honest contract-gap reporting), `server/_core/env.ts`
(presence booleans + a startup warning), `drizzle/schema.ts` (three tables).

### Frontend

- `client/src/components/AssetIntelligence.tsx` — **Asset Intelligence** panel.
- `client/src/pages/Home.tsx` — rendered inside the existing **Assets** page under the selected
  asset (below the controlled-content workspace). No separate dashboard, no new route.

---

## 3. API

All routes are `protectedProcedure` and resolve the actor, asset and organization server-side.

| Procedure | Kind | Purpose |
| --- | --- | --- |
| `research.capabilities` | query | Provider presence (`configured` boolean only), stage list, shareable field list, approval policy |
| `research.start` | mutation | `{ assetId, question, keywords?, industry?, geography?, includeTitle?, assetVersionId? }` → runs Search → Fetch → draft |
| `research.status` | query | `{ requestId }` → status, stage, stage timeline, counts, failure reason |
| `research.result` | query | `{ requestId }` → request + sources + every brief revision |
| `research.source` | query | `{ sourceId }` → one public source (parent request authorized) |
| `research.editDraft` | mutation | `{ briefId, content }` → new revision, previous superseded |
| `research.approve` | mutation | `{ briefId, note? }` → APPROVED + hash anchoring attempt |
| `research.reject` | mutation | `{ briefId, reason }` → REJECTED |
| `research.history` | query | `{ assetId, limit? }` → runs with requester, version, status, brief, reviewer |

### Authorization rules

1. A SAMPRAAN identity must be linked to the session, `ACTIVE` **and** `lifecycleState = VERIFIED`.
2. The existing content gate must return ALLOW for `VIEW` on that asset (RBAC permission,
   classification restrictions, custody/ownership/grants, step-up probe where policy requires it).
3. **Organization isolation:** the actor's organization must equal the asset owner's organization.
   An unresolvable owner organization fails closed. Platform admins are exempt.
4. **Classification gate:** only `PUBLIC` and `CONTROLLED` assets may be researched.
5. **Initiation is a mutation:** it writes research rows and spends provider quota, so a read-only
   role (`AUDITOR`) may read results but cannot start a run. ADMIN/MANAGER, or a holder of
   `asset:edit` / `asset:create` / `administration:manage`, may initiate.
6. Review requires ADMIN/MANAGER (or `administration:manage` / `asset:edit`), plus rules 1–3.
7. **Separation of duties:** `request.requestedByIdentityId !== reviewer.identity.id`.
8. Denials are persisted as audit events (`RESEARCH_DENIED`, `RESEARCH_REVIEW_DENIED`).

---

## 4. Data flow

```
User opens asset (Assets page)
  └─ Asset Intelligence panel
      ├─ research.capabilities             (configured? stages? shareable fields?)
      ├─ privacy notice                    (what may/may not leave SAMPRAAN)
      └─ "Research This Asset" + question
            │
            ▼
   protectedProcedure → session → linked SAMPRAAN identity (ACTIVE + VERIFIED)
            │
            ▼
   evaluateContentAccess(VIEW)  ── DENY/CHALLENGE → 403 + audit, stop
            │
            ▼
   organization isolation check ── mismatch → 403 + audit, stop
            │
            ▼
   classification gate (PUBLIC | CONTROLLED) ── else → 400 + audit, stop
            │
            ▼
   sanitizeResearchMetadata()  ── credential/path/newline/oversize → 400 + audit, stop
            │  (allowlist: assetCategory, researchQuestion, keywords, industry, geography, [assetTitle])
            ▼
   TinyFish Search (GET api.search.tinyfish.ai, X-API-Key)      ── correlationId ──► audit
            │
            ▼
   filter results: public-URL guard + de-duplicate (max 2/domain, max 4)
            │
            ▼
   TinyFish Fetch (POST api.fetch.tinyfish.ai, format=markdown)  ── per-URL errors tolerated
            │
            ▼
   normalize + bound text, sha256 per page → research_sources
            │
            ▼
   buildExtractiveBrief()  → research_briefs (revision 1, status DRAFT, hash)
            │
            ▼
   request DRAFT_READY  →  UI: "Ready for review" + sources + findings
            │
            ▼
   distinct authorized reviewer → EDIT (new revision) | APPROVE | REJECT
            │
            ▼
   APPROVED → briefHash offered to anchoring (hash only) → request APPROVED
```

Stage timeline (persisted per run, rendered in the UI):
`VALIDATING_PERMISSIONS → PREPARING_PUBLIC_METADATA → SEARCHING_PUBLIC_SOURCES →
FETCHING_SELECTED_PAGES → PREPARING_RESEARCH_BRIEF → READY_FOR_REVIEW`
(terminal alternative `FAILED`).

Status lifecycle: `PENDING → PROCESSING → DRAFT_READY → APPROVED`, with terminal
`REJECTED | FAILED | CANCELLED`.

---

## 5. Honesty constraints (no fabricated intelligence)

- **No LLM is configured**, so `brief.generator = EXTRACTIVE_NO_LLM` and the document states that no
  generative model was used. Findings are **verbatim excerpts** with `[S1]…[Sn]` citations.
- **No cross-source agreement is implied.** Corroboration is a mechanical term match; when fewer than
  two domains match, the brief prints `NO INDEPENDENT CORROBORATION` and the UI shows an
  `UNVERIFIED` badge.
- A run that retrieves nothing is `FAILED` with a reason — no empty "successful" brief.
- Edits are labelled `HUMAN_EDITED_DRAFT` (never attributed to extraction or an LLM).
- Anchoring that cannot happen (contract gap) is recorded as `SKIPPED` with the reason; no fake
  transaction hash is ever written.

---

## 6. Security and privacy boundaries

**Never sent to TinyFish:** asset content (encrypted or decrypted), CAD/engineering files, source code,
datasets, AES keys/DEKs, DID private keys, credentials or session tokens, RBAC/ABAC policies,
confidential partner data, internal-only URLs, private storage locations.

Enforced by construction and by tests:

- `SanitizedResearchMetadata` has **no field** for an asset ID, DID, classification, owner, storage
  reference or CID — they cannot be added by a caller.
- Values must be single-line, length-bounded, and free of credential-shaped material (password
  assignments, PEM blocks, AWS/Google/GitHub/Slack/payment keys, JWTs, long hex/base64 runs,
  `did:` identifiers, filesystem paths, URLs). Failure is a hard refusal, audited.
- **SSRF:** every URL reaching the provider passes `assertPublicHttpUrl` — http/https only, no
  credentials, ports 80/443, no IP literals in private/reserved ranges, no internal hostnames, no IPv6
  literals, and DNS must resolve **only** to public addresses (resolution failure = refusal). Search
  results are filtered through the same guard before they can be fetched.
- **Response bounds:** 2 MiB response cap (checked before JSON parsing), 24 000 chars per page,
  4 000 chars per stored excerpt, maximum 5 URLs per Fetch call.
- **Credential hygiene:** the key is read from `process.env` inside the client only, attached as
  `X-API-Key`, never returned by a route, never logged (`tinyfish_request_failed` logs carry
  operation/status/code/correlationId only), and never present in an error message (test-asserted).
- **TinyFish authority:** none. It cannot grant access, change policy, approve a version, move custody
  or ownership, sign a transaction, hold a key, or approve its own output.

---

## 7. TinyFish API surface used (verified against the official docs)

| Service | Request | Documented fields used |
| --- | --- | --- |
| Search | `GET https://api.search.tinyfish.ai` + `X-API-Key` | `query`, `purpose`, `language`, `page`, `include_domains`/`exclude_domains` (optional) |
| Search response | — | `query`, `results[]` (`position`, `site_name`, `title`, `snippet`, `url`, `date`), `total_results`, `page` |
| Fetch | `POST https://api.fetch.tinyfish.ai` + `X-API-Key` | `urls` (≤10; we cap at 5), `format: "markdown"`, `purpose`, `per_url_timeout_ms` |
| Fetch response | — | `results[]` (`url`, `final_url`, `title`, `description`, `language`, `published_date`, `text`, `format`), `errors[]` (`url`, `error`, `status`) |
| Errors | — | `{ error: { code, message, details } }`; 400/401/402/403/422/429/500/503 mapped to typed codes |

Documented limits respected: Search 30 req/min (12 000/day), Fetch 150 URLs/min (1 000/day),
max 10 URLs/request, 110 s per-URL backend timeout. We retry only retryable statuses
(429/5xx/network/timeout) with jittered exponential backoff, honouring `Retry-After`.

---

## 8. Database

Migration: `drizzle/0009_tinyfish_asset_intelligence.sql` (generated by `drizzle-kit`; additive only).

| Table | Purpose | Notes |
| --- | --- | --- |
| `research_requests` | One run per asset/version | FK `assets`, `asset_content_versions`, `identities`; stores `sharedContext` (the sanitized payload actually sent) and `sharedFields` (categories) |
| `research_sources` | Retrieved public pages | FK `research_requests`; unique `(requestId, position)`; bounded excerpt + sha256 |
| `research_briefs` | Immutable brief revisions | FK `research_requests`, `assets`, `asset_content_versions`, `identities`; unique `(requestId, revision)`; `status`, `briefHash`, reviewer, `onChainTxHash`/`onChainBlockNumber` |

Apply:

```bash
pnpm run db:generate     # regenerates from drizzle/schema.ts (already committed)
pnpm run db:migrate      # or: pnpm run db:push
```

No existing table was altered. Organization/asset isolation is enforced in the service and re-checked
on every read/write path.

---

## 9. Environment

| Variable | Required | Meaning |
| --- | --- | --- |
| `TINYFISH_API_KEY` | optional (feature-gating) | Server-side credential. Unset ⇒ panel shows "not configured", routes fail closed with `PRECONDITION_FAILED` |
| `TINYFISH_TIMEOUT_MS` | optional (30 000) | Per-request network deadline |
| `TINYFISH_MAX_RETRIES` | optional (2) | Retries after the first attempt |
| `TINYFISH_MAX_RESPONSE_BYTES` | optional (2 097 152) | Response cap |
| `TINYFISH_MAX_FETCH_URLS` | optional (5, max 10) | URLs per Fetch call |
| `TINYFISH_SEARCH_URL` / `TINYFISH_FETCH_URL` | optional | Override only for a local proxy/test harness |

`.env.example` ships `TINYFISH_API_KEY=replace_with_your_key` — never a real key. There is no
`VITE_`-prefixed variant by design.

---

## 10. Running and verifying locally

```bash
pnpm install --frozen-lockfile
pnpm run db:migrate                                   # applies 0009
# set TINYFISH_API_KEY in .env (server-side only)

pnpm run check                                        # typecheck
pnpm exec vitest run server/modules/tinyfish server/research.router.security.test.ts
pnpm test                                             # full suite

pnpm run dev                                          # http://127.0.0.1:3000
```

Manual walkthrough: sign in as a manager whose identity belongs to the asset's organization →
**Assets** → select a `PUBLIC`/`CONTROLLED` asset → **Asset Intelligence** → enter a public research
question → **Research This Asset** → review sources and the draft → sign in as a **different**
ADMIN/MANAGER → **Approve Brief** → confirm the history row and the audit events.

### Live verification

```bash
node --env-file=.env scripts/verify-tinyfish.mjs           # or: pnpm run verify:tinyfish
node --env-file=.env scripts/verify-tinyfish.mjs "query"
```

Exit codes: `0` = Search **and** Fetch returned usable content; `2` = key missing (BLOCKED, nothing
faked); `1` = a real call failed. The key is never printed.

**Current result in this environment: BLOCKED — `TINYFISH_API_KEY` is not set.** No live API call has
been executed, and none is claimed.

### Tests (mocked vs live)

| Suite | Type | Proves |
| --- | --- | --- |
| `server/modules/tinyfish/tinyfish.client.test.ts` | mocked HTTP | auth header, documented params, normalization, timeout, 429 retry, size cap, schema validation, SSRF refusal, key never echoed |
| `server/modules/tinyfish/url-guard.test.ts` | unit | 20+ SSRF cases, DNS-private rejection, fail-closed resolution |
| `server/modules/tinyfish/sanitization.test.ts` | unit | allowlist, classification gate, secret/path/newline refusal, provenance fields |
| `server/modules/tinyfish/brief.test.ts` | unit | extractive/no-LLM labelling, citations, corroboration flag, determinism, hash |
| `server/modules/tinyfish/research.service.test.ts` | mocked provider + in-memory store | authority, cross-org refusal, classification, sanitization, duplicate prevention, throttle, failure handling, approval/rejection/edit revisions, hash-only anchoring |
| `server/research.router.security.test.ts` | mocked provider + mocked DB | procedure auth, validation, cross-org isolation, E2E journey (start → sources → draft → approve → history), audit attribution, capability response leaks nothing |
| `scripts/verify-tinyfish.mjs` | **live** | real Search + Fetch (credential-gated) |

---

## 11. Known limitations

1. **Live provider verification is blocked** in this environment (no `TINYFISH_API_KEY`). All automated
   tests use mocked HTTP.
2. **No LLM synthesis.** The brief is extractive by design. Wiring an approved provider later must be
   a separate, reviewed change (server-side key, allowlisted model, per-user limits) and must keep the
   `generator` provenance honest.
3. **Blockchain commitment is a documented contract gap.** `SampraanAssetRegistry` has no
   research-brief method and re-minting is forbidden, so `anchorResearchBrief` reports `SKIPPED` with a
   reason and the approved hash stays in the read model + audit trail. The smallest safe change would
   be one new authorized method (see §12).
4. **The pipeline runs synchronously inside the mutation** (bounded by provider timeouts). It is
   awaited deliberately so failures are returned truthfully; a long-running job queue would be a
   separate change. The stored stage timeline and the `status` route already support polling.
5. **Rate limiting is in-process** (like the rest of the platform) — per replica, not shared.
6. Research rows are retained; there is no retention/purge job yet.
7. `pnpm run check` currently also reports **two pre-existing type errors** in the untracked file
   `server/modules/security-intelligence/demo-operations.service.ts`, which is not imported anywhere
   and is not part of this change.

---

## 12. Proposed contract change (not implemented)

Add ONE authorized, hash-only method to `SampraanAssetRegistry` (or a small companion contract):

```solidity
event ResearchBriefCommitted(bytes32 indexed assetKey, bytes32 briefHash, bytes32 reviewerDidHash, uint64 approvedAt);

function commitResearchBrief(bytes32 assetKey, bytes32 briefHash, bytes32 reviewerDidHash)
    external onlyRole(ASSET_MANAGER_ROLE); // reverts if the asset is unknown
```

- Stores a digest only: no brief text, no page content, no keys, no metadata beyond hashes.
- Callable solely through the existing authorized backend workflow; no new role.
- Would be an additive deployment (contracts are non-upgradeable), so `anchorResearchBrief` would be
  pointed at the new address and would then return `ANCHORED` with a real receipt.
