# SAMPRAAN — Architecture Map

Living document. Counts in `generated-inventory.md` are produced by `pnpm run harness:inventory`; this file explains the boundaries those counts sit inside.

_Last traced: 28 November 2026 — 27 routers, 133 procedures, 37 tables, 11 migrations._

---

## 1. Runtime topology

```
browser (React SPA, cookie session)
   │  tRPC over /api/trpc  (batch, zod-validated)
   ▼
Express  ── security middleware: CSP, nosniff, frame-deny, rate limit, CORS (fail-closed), request log
   │
   ├── routers.ts  → 27 mounted routers
   │        │
   │        ├── authorization.service   (RBAC + ABAC decision, actor resolved server-side)
   │        ├── audit / provenance      (read model: audit_events, chain events)
   │        ├── asset-content           (AES-256-GCM envelope, version gate)
   │        ├── governance              (multisig, lifecycle, transfer/dispute)
   │        ├── compliance              (organization-scoped, hashed evidence packs — read-only)
   │        ├── ai                      (provider gateway · tool allowlist · evidence-grounded provenance)
   │        └── tinyfish research       (sanitize → URL guard → search → fetch → brief → human review)
   │
   ├── MySQL 8 (Drizzle, 36 tables)   ← the system of record for identity, policy, assets, audit
   ├── Besu QBFT chain id 4224        ← commitments + governance, never content
   ├── encrypted object store         ← local provider today, Kubo/IPFS path behind the same interface
   └── TinyFish API                   ← public sources only, never confidential inputs
```

The chain is an **evidence layer**, not a database: `anchoring.service.ts` records commitments and transaction hashes, `chain-event-indexer.ts` folds chain events back into `audit_events`, and every UI surface reads the database. A chain outage degrades evidence, never correctness of the read model.

## 2. Module boundaries and data ownership

| Module | Owns (tables) | Entry points | Depends on |
| --- | --- | --- | --- |
| Identity & org | `users`, `identities`, `identity_roles`, `roles`, `permissions`, `did_challenges`, `step_up_sessions`, `did_documents`, `pqc_keys` | `auth`, `did`, `stepup`, `identities` routers | password/scrypt, signature verification, audit |
| Assets | `assets`, `asset_ownership`, `asset_custody`, `asset_versions`, `asset_grants`, `asset_disputes` | `assets`, `asset`, `content` routers | policy engine, chain registry |
| Secure content | `asset_content_versions`, storage refs | `content` router | master key provider, encryption service, audit |
| Access governance | `access_policies` (+ policy catalogue), `role_permissions` | `policies`, `algorithm`, `simulator` | authorization service |
| Approvals | `mint_requests`, `asset_transfer_requests`, `governance_proposals` (chain-backed) | `approvals`, `governance` | chain service, maker-checker rules |
| Blockchain provenance | `blockchain_anchors`, `chain_events` (indexed) | `blockchain`, `provenance`, `governance` | Besu RPC, operator key |
| Audit & compliance | `audit_events`, `security_alerts`, `evidence_packs` | `audit`, `alerts`, `observatory`, `compliance` | every module writes here; compliance only reads |
| Intelligence | `research_requests`, `research_sources`, `research_briefs` | `research`, `intelligence` | TinyFish, throttling, human review |
| AI intelligence | no tables (reads audit/provenance) | `ai` (`status`, `provenanceExplain`) | provider adapters, tool gateway, audit |
| Platform | `system`, `health`, settings | `system`, `health` | DB, Kubo probe, chain probe |

Rule: a module reads only its own tables plus published read-model views. Cross-module writes go through the owning module's service, not a direct table write.

## 3. Security enforcement points

1. **Session** — `_core/trpc.ts`: `protectedProcedure` requires a verified session; `adminProcedure` re-checks `users.role`; there is no client-trusted role.
2. **Actor resolution** — `requireActor(ctx.user)` maps session → identity → roles; used by every governance path.
3. **Content gate** — `authorizeContentOperation` evaluates classification, custody, grants and step-up validity before any decryption; failures return 403/412 and an audit row.
4. **Maker–checker** — approver ≠ requester, approver ≠ sender/recipient; enforced in `governance.router.ts`, not in the UI.
5. **Ledger boundary** — reads/writes go through `besuBlockchainService`; a receipt is required before success is reported. Ledger unavailability is `PRECONDITION_FAILED` (see audit B-1).
6. **Input contracts** — zod schemas on every procedure; DID format regex shared across identity and auth paths.
7. **Rate limiting / login throttle** — process-local today (see TECH-DEBT T-3).
8. **Secrets** — env only, fail-closed in production (`_core/env.ts`), never returned by API or logged.

## 4. Event flows

**Asset registration:** UI → `assets.create` → policy evaluation → DB row (`PENDING`) → optional chain `registerAsset` → receipt → `blockchain_anchors` → indexer → `audit_events` → observatory metrics.

**Content view:** `content.list` (VIEW gate) → `content.view` (VIEW + step-up where required) → decrypt → base64 over tRPC → `ASSET_CONTENT_VIEWED` audit row (or `ASSET_CONTENT_UNAVAILABLE` DENY on decryption failure).

**Approval:** request row → reviewer decision (`PENDING`→`ACCEPTED`) → chain proposal/execution → receipt → request `EXECUTED` + audit. A failed chain call leaves the request in its prior state with an explicit error.

**Research:** request → sanitize/size/classification gate → TinyFish search + fetch (URL guard) → brief with source links → human review → approved artifact. No governance side effects are reachable from this module.

**Evidence pack (M1):** `compliance.create` → shared actor gate → ADMIN/AUDITOR + actor organization → scoped collection over assets/audit/custody/versions/approvals/decisions → normalization + deterministic sha256 → `evidence_packs` row + `EVIDENCE_PACK_CREATED` audit → `compliance.export` re-authorizes, renders JSON/Markdown and audits `EVIDENCE_PACK_EXPORTED`. No chain write, no content, no model inside the evidence set.

## 5. Extension points (reuse before adding)

- `KeyProvider` interface (`asset-content/storage.ts`) — swap env master key for KMS/HSM without touching call sites.
- `StorageProvider` interface — local encrypted provider vs Kubo, same contract.
- `blockchainService` interface with `besu` and `mock` implementations.
- Audit writer (`createAuditEvent`) — every module should emit evidence here rather than inventing a log.
- Policy catalogue + `simulator` router — evaluate a hypothetical decision without mutating state.
- `docs/openapi.yaml` — declared HTTP surface for non-tRPC consumers.

## 6. Architectural risks

| Risk | Impact | Mitigation / status |
| --- | --- | --- |
| Content encryption key in env, no KMS | High in production | Interface ready; KMS adapter missing (T-1) |
| Chain outage degrades governance reads | Medium | Typed 412 + honest UI (fixed) |
| In-memory rate limit & login throttle | Medium | Single-instance only (T-3) |
| No CI before this change | High (regressions) | `.github/workflows/ci.yml` + `harness:gate` (added) |
| AI egress / prompt-driven tool abuse | High | external hosts gated by `AI_ALLOW_EXTERNAL`; server-selected tools; grounded output (`docs/engineering/AI-THREAT-MODEL.md`) |
| Frontend concentrated in `pages/Home.tsx` (~300 dense lines) | Medium | Extract per-page modules when touched; do not rewrite wholesale |
| No browser E2E suite | Medium | Manual verification only (T-4) |
| Cross-org collaboration is data-model-only | Medium | Requires explicit design before implementation |
| Evidence pack tenancy follows asset ownership; packs are not WORM or chain-anchored | Medium | Documented limits in every pack (T-23, T-24) |

## 7. Where to look first

- Request pipeline: `server/_core/index.ts` → `server/_core/trpc.ts` → `server/routers.ts`.
- Authorization truth: `server/modules/authorization/authorization.service.ts`.
- Content security: `server/modules/asset-content/{storage,content.service,asset-content.router}.ts`.
- Governance: `server/modules/governance/governance.router.ts`, `contracts/SampraanGovernance.sol`.
- Evidence: `server/modules/blockchain/{anchoring.service,chain-event-indexer}.ts`, `audit_events`.
- Intelligence: `server/modules/tinyfish/*`.
