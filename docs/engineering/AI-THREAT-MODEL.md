# AI Threat Model

Assets protected: encrypted asset content (IPFS ciphertext + DEKs), DID private keys, session tokens, cross-organization metadata, the integrity of audit/chain evidence, and the authority of governance actions.

Trust boundaries: browser → tRPC → services → MySQL / Kubo / Besu; backend → model provider (crosses the host boundary when the provider is external).

---

## 1. Threats and controls

| # | Threat | Impact | Control (implemented) | Status |
| --- | --- | --- | --- | --- |
| A1 | Prompt injection in asset content or user text selects a tool / changes instructions | Agent performs unintended reads | Tools are selected by server code paths, never by model output; the model has no tool-calling surface in this slice; tool inputs are strict schemas (extra fields rejected) | **Controlled** |
| A2 | Confidential metadata sent to a third-party model | Data leak | External hosts are unusable unless `AI_ALLOW_EXTERNAL=true`; loopback default; `ai.status` exposes no endpoint/key; prompts contain only evidence already visible to the actor | **Controlled** |
| A3 | Hallucinated transaction hash / block number presented as fact | False provenance, reputational and compliance risk | Grounding validation rejects any hash/block absent from the evidence set; deterministic summary fallback; UI/API carries `grounding` + `degraded` | **Controlled, tested** |
| A4 | Cross-organization or cross-custody read through the AI endpoint | IDOR / data exposure | `requireActor` (session-derived) + `canExplainProvenance` (owner, custodian, AUDITOR, ADMIN) checked before any provenance build; DENY audited | **Controlled**; auditor org scoping still unproven (T-11) |
| A5 | Agent obtains keys, raw Kubo access or signing authority | Full compromise | No such tool exists; providers never see keys; decryption happens only in services the gateway does not expose | **Controlled by construction** |
| A6 | Model output triggers a governed action (transfer, mint, policy change) | Governance bypass | AI router exposes no mutation of governed state; only an audit-writing explanation; approvals remain maker-checker | **Controlled** |
| A7 | Prompt/response text leaks into logs or audit | Secondary data exposure | Audit rows store provider, model, latency, grounding, counts — never prompt or completion text; gateway errors carry origin only | **Controlled, tested** |
| A8 | Model endpoint tampering (MITM) on a remote host | Data theft / poisoned output | Remote endpoints must be HTTPS by operator configuration; output remains advisory and grounded; no key/token in URL | **Partial** — TLS pinning not implemented |
| A9 | Denial of service via slow model or huge output | Availability | `AI_TIMEOUT_MS`, `MAX_COMPLETION_CHARS`, per-call abort; tool timeouts; existing HTTP rate limiting | **Controlled**; no per-actor AI quota yet |
| A10 | Sensitive content indexed and later retrieved by an unauthorized user | Persistent leak | Ingestion not implemented; when built, authorization must filter **before** ranking and index rows must carry org/classification (design constraint) | **Not applicable yet** |
| A11 | Poisoned evidence (attacker writes misleading audit rows) | Wrong explanation | Explanations inherit audit integrity; audit writes are server-side and the chain indexer reconciles; explanation labels application-only vs chain rows | **Partial** — audit immutability is process-level |
| A12 | Model provider retains prompts (external) | Confidentiality | External egress off by default; when enabled it is an explicit operator decision that must be covered by a data-processing agreement | **Process control** |

## 2. Non-negotiable invariants

1. Model output is data, never an instruction to the platform.
2. The actor is derived from the session; the model never supplies identity, role, scope or asset ids that are trusted.
3. No key material, DEK, session token or storage credential enters a prompt, a tool input or an error message.
4. Every AI call and tool invocation writes an audit row without content.
5. A capability that requires governance (approve, sign, execute) is unreachable from the AI layer.
6. Anything presented as chain evidence must come from indexed chain data with a real tx hash; otherwise it is labelled application-only.
7. AI text inside a compliance evidence pack is stored in `advisory`, never in `evidence`; it is excluded from counts and the pack integrity hash, and may not assert compliance.

## 3. Open risks

- No per-actor or per-organization AI budget; a compromised account can spend model capacity (A9).
- No live-provider hardening test (TLS, proxy, provider outage under load) — adapters tested with mocked HTTP only.
- Embedding/ingestion pipeline is unbuilt, so A10 controls are design constraints rather than verified behaviour.
- Auditor scope relies on role semantics. M1 evidence packs now have an adversarial two-tenant suite; other auditor read surfaces remain unproven end to end (T-11).
