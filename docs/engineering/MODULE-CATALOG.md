# SAMPRAAN — Module Catalog & Prioritisation

Purpose: record what already exists before proposing anything new. Every entry below was checked against `server/routers.ts` and the mounted modules, not against filenames.

Legend: **Exists** (usable today) · **Partial** (foundation present, workflow incomplete) · **Absent** · **Blocked** (needs infrastructure not present here).

---

## 1. Existing capability baseline

| Capability | State | Evidence |
| --- | --- | --- |
| DID auth + key lifecycle | Exists | `did` router, `did-auth.service`, atomic single-use challenges |
| Step-up proofs per purpose | Exists | `stepup` router, `step_up_sessions` |
| RBAC + ABAC decisions | Exists | `authorization.service`, `policies` + `algorithm` routers |
| Policy simulation | Exists | `simulator` router (dry-run without mutation) |
| Asset registry + lifecycle | Exists | `assets`, `asset`, `governance.lifecycle` |
| Versioned encrypted content | Exists | `content` router, AES-256-GCM envelope, no download path |
| Custody / ownership transfer | Exists | `approvals` router, chain execution, maker-checker |
| Multisig + timelock governance | Partial | `governance` router; requires Besu (blocked here) |
| Provenance + audit read model | Exists | `provenance`, `audit`, `audit_events`, indexer |
| Security alerts & risk score | Partial | `intelligence`, alerts with `riskScore`; scoring is advisory, not a trust engine |
| Public research (TinyFish) | Partial | full client/guard/throttle/review store; live calls blocked without key |
| Compliance exports | Exists | evidence packs (M1): organization-scoped, read-only, hashed JSON/Markdown export; no control mapping or certification |
| Cross-organization collaboration | Absent | `organization` is a scope field only; no partner model |
| Webhooks / integration management | Absent | no table, no signing, no retry queue |
| Analytics / operational reporting | Partial | `observatory` counters only |
| AI intelligence layer | Partial (new) | `ai` router, provider adapters, tool gateway, grounded provenance explanations — see `docs/architecture/AI-INTELLIGENCE.md` |
| Semantic retrieval / document ingestion | Absent | designed in `AI-INTELLIGENCE.md` §5; no index, no OCR, no embeddings |

---

## 2. Proposed modules — assessment

Scores: value / complexity / risk are relative (H/M/L). "Reuse" names what must not be rebuilt.

| # | Module | Value | Complexity | Security risk | Verdict |
| --- | --- | --- | --- | --- | --- |
| M1 | Compliance evidence packs | H | L | L | **Delivered** — read-only aggregation over existing audit/provenance/custody/approval records (`docs/architecture/COMPLIANCE-EVIDENCE-PACKS.md`) |
| M2 | Integration & webhook management | H | M | M | Build second — new table + HMAC signing + retries; isolated from auth |
| M3 | Policy lifecycle (draft → review → publish) | H | M | H | Build third — extends policy catalogue; needs maker-checker |
| M4 | Advanced classification & DLP rules | M | M | M | Defer — classification exists; DLP needs content inspection policy |
| M5 | Cross-organization collaboration | H | H | H | Defer — new trust boundary, needs a written threat model |
| M6 | Dynamic trust & risk scoring | M | H | M | Defer — requires behavioural data volume to be meaningful |
| M7 | Approval orchestration (multi-step chains, expiry, delegation) | H | M | H | Defer until M3 lands (shared approval primitives) |
| M8 | Lifecycle automation (scheduled transitions) | M | M | M | Defer — needs a scheduler; no background worker today |
| M9 | Partner intelligence | L | H | M | Skip — TinyFish already covers public research |
| M10 | Advanced analytics / operational intelligence | M | M | L | Defer — `observatory` + audit SQL is enough for now |

### Why not implement all of them

Each of these touches authorization or an external boundary. Implementing them in one pass would multiply the review surface with no trustworthy verification. The harness exists so they can be added one at a time, each with its own spec, impact analysis and tests.

---

## 3. Prioritised module specs

### M1 — Compliance evidence packs (recommended next)

- **Business value:** an auditor requests "all decisions on CRITICAL assets in Q3 with chain confirmation status". Today that means manual export + spreadsheet; an evidence pack is the artefact enterprises actually buy.
- **Architecture:** read-only aggregation in a new `server/modules/compliance/` service over `audit_events`, `assets`, `blockchain_anchors`. New procedures `compliance.preview` / `compliance.export` on a `protectedProcedure` guarded by AUDITOR/ADMIN. No new tables in v1 (optional `evidence_packs` later for immutability).
- **Dependencies:** audit read model, asset classification, chain anchor status. Reuse `toAuditRows`-equivalent server helpers; do not duplicate audit queries.
- **Security:** scope by organization and role; redact actor DIDs where policy requires; export must never include content, keys or storage refs; every export is itself an audit event.
- **Acceptance criteria:** (1) preview returns only in-scope rows for an AUDITOR; (2) USER receives 403; (3) export contains hash + generation timestamp and verifies against regenerated preview; (4) an unanchored event is labelled unanchored, never "confirmed"; (5) tests cover authorization, redaction and empty range.
- **Complexity:** low. **Risk:** low.

### M2 — Integration & webhook management

- **Business value:** lets an organization push `ASSET_TRANSFER_EXECUTED`, `MINT_APPROVED`, `POLICY_DENIED` into its SIEM/ticketing without polling.
- **Architecture:** `webhook_endpoints` + `webhook_deliveries` tables; HMAC-SHA256 signature with per-endpoint secret; outbox written in the same transaction as the audit event; delivery worker with exponential backoff and dead-letter state. Router `webhooks` (admin for CRUD, system for delivery status).
- **Dependencies:** audit event writer (single hook point), secret storage, retry scheduler (see debt T-6).
- **Security:** SSRF guard on endpoint URLs (reuse TinyFish `url-guard`), secrets returned once and never re-readable, no content payloads — metadata only, delivery attempts audited.
- **Acceptance criteria:** signed delivery verified by a test receiver; 5xx retries then dead-letters; disabled endpoint stops delivery; cross-org endpoint ids cannot be read or triggered; no secret in logs or list responses.
- **Complexity:** medium. **Risk:** medium (egress).

### M3 — Policy lifecycle

- **Business value:** today policies exist as catalogue entries; enterprises need draft → review → publish with an audit trail, otherwise policy changes are untracked.
- **Architecture:** versioned `access_policies` rows (`status`, `version`, `publishedAt`, `reviewedBy`); procedures to draft/publish using the existing maker-checker primitives; the evaluator keeps reading only the published version.
- **Dependencies:** authorization service, approvals primitives, audit.
- **Security:** publishing requires ADMIN + second reviewer; a draft must never influence a decision; rollback creates a new version rather than mutating history.
- **Acceptance criteria:** draft policy is never evaluated; publish requires two distinct identities; superseded version remains readable; denied publish writes DENY evidence; evaluation results unchanged for existing policies after migration.
- **Complexity:** medium. **Risk:** high (changes the authorization input).

---

## 4. Delivered out of catalog order

**AI intelligence layer (Modules 2 + 7 foundation)** shipped before M1 because it required no schema change and reused existing audit/provenance evidence. Delivered: provider-agnostic gateway, egress-gated adapters, allowlisted tool gateway, evidence-grounded provenance explanations, 19 tests. Module 2 is now "Partial": lifecycle explanation exists, anomaly detection does not. Classification (Module 1), risk engine (Module 3), policy drafting (Module 4), knowledge retrieval (Module 8) and automation (Module 9) remain unbuilt.

## 4a. M1 delivered (2026-11-28)

`server/modules/compliance/` now provides `compliance.{categories,preview,create,list,get,verify,export}` with a new `evidence_packs` table (migration `0010`). Read-only: no governance mutation, no contract change, no on-chain write. Organization is taken from the actor's identity and never from input. Nine evidence categories, four verification states (VERIFIED / RECORDED / UNAVAILABLE / AI_INTERPRETATION), deterministic sha256 pack hash, JSON + Markdown export, advisory-only AI narrative that is rejected when it cites unknown references or claims compliance. 23 tests cover two-tenant isolation, unauthorized creation/export, source reference integrity, hashing determinism, missing records, duplicates, AI outage, AI hallucination, auditor scope and post-export verification. Full spec, threat model and acceptance mapping: `docs/architecture/COMPLIANCE-EVIDENCE-PACKS.md`.

## 5. Module acceptance gate (all modules)

Before a module is marked complete it must satisfy `docs/engineering/HARNESS.md` §6 and add: one spec entry, one change record, migration journal update (if any), inventory regeneration, and at least one negative security test.
