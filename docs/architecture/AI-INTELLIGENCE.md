# SAMPRAAN — AI Intelligence Layer

Status: **implemented slice** — provider-agnostic gateway, tool gateway, evidence-grounded provenance explanations, 19 tests. Document ingestion, embeddings and semantic retrieval are **designed but not enabled**.

Design rule: AI **analyzes, explains, classifies, recommends**. Governance **authenticates, authorizes, approves, signs, executes, records**. No model output crosses that line.

---

## 1. Components

```
tRPC `ai` router  ──►  Provenance intelligence  ──►  AI gateway  ──►  Provider adapter
   (auth + scope)         (facts + grounding)         (selection,         (Ollama /
                                                       audit, budget)      OpenAI-compatible /
                                                                           deterministic)
        │                                                                   
        └──► Agent tool gateway (allowlist, permission, timeout, approval) ──► read-only services
```

| File | Responsibility |
| --- | --- |
| `server/modules/ai/types.ts` | `ModelProvider`, completion contracts, typed errors, output caps |
| `server/modules/ai/providers.ts` | deterministic, Ollama, OpenAI-compatible adapters |
| `server/modules/ai/gateway.ts` | provider selection, status, audited completion, timeout budget |
| `server/modules/ai/tool-gateway.ts` | agent tool registry + enforcement |
| `server/modules/ai/provenance-intelligence.ts` | evidence facts, deterministic narrative, model grounding validation |
| `server/modules/ai/ai.router.ts` | `ai.status`, `ai.provenanceExplain` |
| `server/modules/authorization/actor.service.ts` | shared session→actor gate (also used by governance) |

## 2. Provider independence

`activeProvider()` resolves in this order: pinned `AI_PROVIDER` → first configured provider → deterministic fallback. Business code imports only `completeWithAudit`.

| Provider | Kind | Configuration | Egress |
| --- | --- | --- | --- |
| `deterministic` | none | always on | none — never leaves the process |
| `ollama` | local | `AI_PROVIDER=ollama` or `OLLAMA_BASE_URL` | loopback by default |
| `openai-compatible` | self-hosted / external | `AI_BASE_URL` + `AI_MODEL` | non-loopback host requires `AI_ALLOW_EXTERNAL=true` |

The egress switch is enforced in code, not documentation: a hosted endpoint is `configured: false` and throws `AI_EXTERNAL_NOT_ALLOWED` until an operator opts in. Error messages contain the origin only — never the path, query or key.

**Degradation is explicit.** With no model, `ai.status` reports `modelAvailable: false`, the provenance summary is deterministic, and the response is flagged `degraded: true`. Nothing pretends a model answered.

## 3. Provenance intelligence (Module 2)

Inputs are real evidence only: `audit_events` for the asset, the custody read model, and optionally live chain state read by the caller.

Output:
- `facts[]` — each with `ref` (`chain:registration`, `audit:N`, `custody:N`, `chain:live-state`), timestamp, tx hash, block number and a plain statement;
- `summary` — deterministic sentences always available; replaced by model text only if it passes grounding;
- `evidence` — the exact hashes/blocks available;
- `model.grounding` — `verified` | `rejected` | `not_attempted`.

**Grounding rule:** every `0x…64-hex` hash and every `block N` mention in model text must exist in the fact set. A single invented reference discards the whole model answer and returns the deterministic summary (`grounding: "rejected"`). This is tested with a fabricated hash and block.

Honesty rules enforced in the text: application-only events are labelled application-only; a missing mint anchor is stated as missing, not glossed; live chain state is separated from indexed history.

## 4. Agent tool gateway (Module security boundary)

Each tool declares: id, purpose, required permission, risk level, timeout, human-approval requirement, strict input schema, and handler.

Enforced on every call: known tool → actor permission (from DB, server-side) → approval if required → strict schema (extra fields rejected) → timeout → audit `AI_TOOL_INVOKED` with decision, latency and risk, **never the payload**.

Current registry: one tool, `assets.provenance.read` (LOW risk, `asset:read`, 5 s). There is no shell, filesystem, SQL, arbitrary HTTP or wallet/signing tool, and a test asserts the registry contains none.

## 5. IPFS + AI pipeline (authorized retrieval) — designed, not enabled

The storage layer is untouched: AES-256-GCM envelope encryption, per-version DEK, Kubo/IPFS ciphertext, CID relationships in MySQL.

Planned ingestion, when document intelligence is enabled:

1. authenticate → 2. organization membership → 3. RBAC/ABAC (`evaluateContentAccess`) → 4. classification gate → 5. `loadVersionPlaintext` **inside the backend only** → 6. extraction/OCR in a sandboxed worker → 7. chunk + classify derived text → 8. store derived artifacts (never plaintext CIDs) → 9. keep version/evidence references → 10. audit every step.

Hard constraints for that work:
- no key, DEK or Kubo credential ever reaches a model or tool;
- no new storage provider — derived artifacts live behind the same storage interface, encrypted;
- retrieval is filtered by authorization **before** ranking, and index records carry organization + classification + asset version;
- deleting/revoking an asset cascades to its index rows;
- external model calls require both `AI_ALLOW_EXTERNAL=true` and an explicit per-organization policy flag (not implemented yet).

Document content is untrusted: no instruction inside an asset may select a tool, change a system prompt, or trigger a governed action. Tools are chosen by server code paths, never by model text.

## 6. Configuration

```bash
AI_PROVIDER=auto              # auto | ollama | openai-compatible | deterministic
AI_MODEL=llama3.2:3b
OLLAMA_BASE_URL=http://127.0.0.1:11434
AI_BASE_URL=http://127.0.0.1:8000/v1
AI_API_KEY=                   # server-side only, never returned by ai.status
AI_ALLOW_EXTERNAL=false
AI_TIMEOUT_MS=20000
```

`ai.status` returns provider id/label/kind/model, `modelAvailable`, `externalEgressAllowed`, the provider catalogue and the tool list — no endpoint, no key, no token.

## 7. Known limits (as of this pass)

- No embeddings, vector index or document ingestion — semantic search over asset content is not implemented.
- No streaming; long generations are bounded by `AI_TIMEOUT_MS` and `MAX_COMPLETION_CHARS`.
- Provider adapters were tested with mocked HTTP, **not** against a live Ollama/vLLM instance (none installed here). No latency or throughput numbers are claimed.
- `AUDITOR` read scope is role-based; cross-organization auditor scoping is not yet proven by a two-tenant test (see TECH-DEBT T-11).
- Only provenance explanations are wired to a model; classification, risk scoring, policy drafting and compliance packs remain unimplemented.
