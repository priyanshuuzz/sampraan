# M1 — Compliance Evidence Packs

Status: **implemented (read-only), verified by 23 tests.** Owner module: `server/modules/compliance/`.
Last traced: 28 November 2026 — 27 routers, 133 procedures, 37 tables, 11 migrations.

---

## 1. What it is

An evidence pack is a **read-only, organization-scoped projection** of records SAMPRAAN already holds, assembled into one verifiable artifact an auditor can retain. It answers questions such as "show every recorded decision and chain reference for our CRITICAL assets in this period" without inventing data and without exposing another tenant's records.

It is explicitly **not**:

- a compliance certification (no control mapping, no regulatory attestation);
- a new system of record (the source tables remain authoritative);
- a blockchain write path (no transaction is created; confidential evidence never goes on-chain);
- an AI product (the model contributes an advisory narrative only).

## 2. Evidence model

| Field | Source of truth | Notes |
| --- | --- | --- |
| Evidence id | deterministic `sha256(sourceType, recordId, aspect)` | same record → same id, always |
| Organization | the actor's identity organization | never client-supplied |
| Category | see table below | one item belongs to exactly one category |
| Source reference | `table:rowId` | preserved verbatim for re-derivation |
| Asset reference | `assets.id` + business `assetId` | null only for non-asset records (none in v1) |
| Timestamp | the source row's own timestamp | never generation time |
| Transaction hash / block | `audit_events` / `asset_content_versions` columns | copied, never synthesised |
| Integrity reference | asset `integrityHash` or version `contentHash` | hash only; plaintext is never included |
| Verification | classification below | model cannot change it |
| Statement | built from the record's own fields | display text, hashed |

### Categories

| Category | Source | Status behaviour |
| --- | --- | --- |
| `ASSET_REGISTRATION` | `assets` (+ its registration audit event for the anchor) | ANCHORED when the registration event carries tx + block |
| `ASSET_VERSION` | `asset_content_versions` (metadata columns only) | ANCHORED when the version row carries tx + block |
| `PROVENANCE` | `audit_events` transfer/assign/status actions and chain-read-model rows | ANCHORED with tx + block, else RECORDED |
| `CUSTODY` | `asset_custody` | RECORDED (the row has no tx column) |
| `APPROVAL` | `asset_approvals` | RECORDED |
| `ACCESS_DECISION` | `authorization_decisions` scoped to asset ids | RECORDED |
| `AUDIT_EVENT` | remaining `audit_events` for scoped assets | ANCHORED with tx + block, else RECORDED |
| `BLOCKCHAIN_REFERENCE` | distinct `(tx, block)` pairs from scoped audit events | ANCHORED with tx + block |
| `INTEGRITY_VERIFICATION` | asset/version hashes | RECORDED — hash presence is not re-hashing of plaintext |

### Verification vocabulary (deliberately conservative)

- **ANCHORED** — a transaction hash **and** block number were recorded from a confirmed ledger receipt. The receipt is stored evidence; it is **not** a verification. The ledger is *not* re-queried and no transaction is independently re-checked during pack assembly, so no item is ever labelled `VERIFIED`.
- **RECORDED** — the application record exists but carries no chain anchor (or only a partial reference).
- **UNAVAILABLE** — a selected category returned no records. Represented in `unavailable[]` as a gap with a reason, never as an invented item.
- **AI_INTERPRETATION** — the advisory narrative, stored in a separate field. It is never an `EvidenceItem`, is excluded from counts, and is excluded from the integrity hash.

Every `PackContents` also carries `chainVerification: { performed: false, method: "RECORDED_RECEIPT_ONLY", note }`, which is part of the integrity hash. `VERIFIED` is reserved for the one check the platform actually performs: recomputing the pack's sha256 over its stored evidence set (`compliance.verify`), which proves the pack was not altered and says nothing about the underlying transactions.

**Regression test:** `server/compliance.evidence-packs.test.ts` → *never labels a recorded chain receipt as VERIFIED* asserts no item uses the word, that `chainVerification.performed === false`, and that the limitation text is present.

## 3. Lifecycle

1. `compliance.preview` — authenticate → shared `requireActor` → ADMIN/AUDITOR → organization; collect, normalize, hash. No persistence, no model, no audit row.
2. `compliance.create` — same authorization, then collect → advisory narrative (model or deterministic) → integrity hash → persist → `EVIDENCE_PACK_CREATED` audit row (counts + hash, no evidence text).
3. `compliance.get` / `compliance.list` — organization-scoped reads; a foreign pack is `NOT_FOUND`.
4. `compliance.export` — re-authorizes, loads the scoped pack, renders JSON or Markdown, increments export bookkeeping, writes `EVIDENCE_PACK_EXPORTED`.
5. `compliance.verify` — recomputes the hash over the stored contents and reports `valid`.

## 4. Authorization and tenant isolation

```
session user → requireActor (shared, server-resolved identity)
             → role includes ADMIN or AUDITOR
             → actor.organization non-empty
             → organization is the ONLY tenant boundary
```

- No client input can select an organization.
- Assets are selected by joining `assets.ownerIdentityId → identities.organization`.
- Child records are selected by the already-scoped asset ids.
- Normalization drops any item whose organization or asset is outside the resolved scope (defence in depth).
- Foreign pack ids return `NOT_FOUND`, not `FORBIDDEN` — existence is not disclosed.
- Export uses the same guard as creation; there is no second, weaker export path.

Known scope limits (also in `TECH-DEBT.md`):

- Tenancy is **ownership**: an asset whose custodian belongs to another organization is still in the owner's pack. Cross-organization custody is not modelled anywhere in the platform (T-24).
- Identity-registry lifecycle events are out of scope for v1 unless attached to a scoped asset.

## 5. Integrity hash

```
sha256( canonicalJSON({
  format, organization,
  scope: { categories, assetRowIds, assetIds, from, to },
  items: [ full normalized items, sorted by occurredAt then evidenceId ],
  unavailable: [ sorted gaps ],
  counts
}) )
```

- Canonical JSON: object keys sorted, arrays preserved, no whitespace.
- Excluded: pack id, generation timestamp, AI narrative, export bookkeeping. Therefore the **same evidence always hashes identically**, and later regeneration can be compared.
- Included: statements, actor pseudonyms and verification statuses — anything an auditor reads is tamper-evident.
- The hash is **not** anchored on-chain. Doing so would create a new transaction class and a governance requirement that this module does not need (see T-23).

## 6. Export

- **JSON** — `sampraan.evidence-pack/v1`; organization, pack id, generation time, scope, inventory counts, every evidence item with source references and statuses, gaps, advisory narrative, limitations, disclaimer.
- **Markdown** — human-readable report with the same content (inventory table, detail, gaps, limitations).
- **PDF** — not implemented. No PDF renderer is present in the project, and adding one was not justified for this pass (T-22). The Markdown report is the printable form.
- No export includes asset content, storage references, wrapped keys, IVs, tags or storage providers. This is asserted by a test.
- Every export is an audited event with the export content hash.

## 7. AI rules

| May | May not |
| --- | --- |
| Summarize collected items | Modify an item, status or count |
| Explain provenance in prose | Invent a transaction hash or block |
| Listing missing categories (from gaps) | Certify compliance / claim an audit passed |
| Draft an audit narrative | Approve its own output |

Enforcement:

- Output is validated against the pack's own tx hashes and block numbers; any ungrounded reference rejects the whole narrative.
- A prohibited-claim regex rejects certification language.
- Rejection returns the deterministic narrative (`grounding: "rejected"`), and the pack is still generated.
- A provider outage returns the deterministic narrative (`grounding: "not_attempted"`), so generation never depends on a model.
- The narrative is stored in `advisory`, never in `evidence`, and is excluded from the integrity hash and counts.
- AI calls go through the existing audited gateway (`AI_COMPLETION`), never a provider directly.

## 8. Threat model (module delta)

| Threat | Control | Test |
| --- | --- | --- |
| Cross-tenant evidence retrieval | organization from actor only; SQL join on owner organization; scope filter in normalization | two-tenant suite |
| Authenticated-but-unauthorized access | ADMIN/AUDITOR gate on every procedure | USER denied, no pack written |
| Pack enumeration via ids | foreign pack → `NOT_FOUND` | get/export/verify denied |
| Evidence tampering after export | canonical hash covers items, statements, statuses, scope, gaps, counts | verify fails after mutation |
| Evidence fabrication | only source records become items; gaps for absences; no synthetic fields | missing-category test |
| Duplicate/cross-joined rows inflating a pack | deterministic ids + dedupe with strongest-status preference | duplicate test |
| Confidential content leakage | version queries project metadata columns only; export assertion | forbidden-key test |
| Model hallucination / over-claim | grounding validation + prohibited-claim rejection | both tests |
| Model outage blocking evidence | deterministic path always available | outage test |
| Actor PII leakage to auditors | salted pseudonym `idn_…`; no DID/email/display name | reference test |
| Evidence text in the audit trail | audit metadata limited to counts, categories, hashes | audit test |

Residual risks: owner-based tenancy (T-24); no pack retention/WORM policy (T-23); packs are not independently time-stamped.

## 9. Acceptance criteria → evidence

| Criterion | Where proven |
| --- | --- |
| Preview returns only in-scope rows for an AUDITOR | `organization isolation` suite |
| USER receives 403 | `authorization` suite |
| Export contains hash, timestamp, verifies against regenerated preview | `evidence integrity` + `audit trail` suites |
| Unanchored event labelled, never "confirmed" | `evidence integrity` reference test |
| Authorization, redaction, empty range covered | all suites |
| Two-tenant adversarial tests exist before enablement | `organization isolation` + `authorization` suites |
| AI provider unavailable still generates | `AI advisory layer` outage test |
| AI hallucinated references rejected | `AI advisory layer` rejection test |
| Pack verification after export | `verify` + tamper test |

Actual run: `npx vitest run server/compliance.evidence-packs.test.ts` → **24 passed** (23 original + the verification-vocabulary regression test).

## 10. Limitations stated inside every pack

1. Read-only projection at generation time; not a legal opinion and not compliance certification.
2. ANCHORED means a recorded receipt's tx + block, not a live ledger re-query; no item is labelled VERIFIED.
3. RECORDED means SAMPRAAN recorded the event, not that a chain transaction occurred.
4. Asset content is never included; plaintext is not re-hashed.
5. Identity-registry lifecycle events are outside v1 scope unless asset-attached.
6. Evidence created after generation is not included; regenerate to capture it.
