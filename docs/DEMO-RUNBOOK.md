# SAMPRAAN — Hackathon Demo Runbook

Repeatable, safe demo of the authenticated platform. Uses invented demo data only; never load real confidential material.

---

## 1. Services and startup order

| # | Service | Why | Command |
| --- | --- | --- | --- |
| 1 | MySQL 8 | read model, identity, audit | your own instance, or a throwaway: `mysqld --datadir=<tmp> --port=3307 --console` |
| 2 | Besu QBFT (4 validators) | anchoring, mint/transfer quorum | `pnpm run blockchain:start` (Docker must be running) |
| 3 | Contracts (once per network) | registry + governance | `pnpm run contracts:compile` then `pnpm run blockchain:deploy` |
| 4 | Kubo (IPFS) | encrypted content objects | `ipfs daemon` (RPC on `127.0.0.1:5001`) |
| 5 | Schema | create/upgrade tables | `pnpm run db:migrate` |
| 6 | Demo data | accounts, identities, assets | `pnpm run seed:demo` (idempotent upserts) |
| 7 | App | SPA + API | `pnpm run dev` (or `pnpm run build && pnpm run start`) |

Health gate before presenting: `pnpm run health:smoke` must print **PASS (14/14)**. Check `/ready` for `database: CONNECTED`, `schema: MIGRATED`, `kubo.reachable`, `blockchain.connected`.

Degraded demo (no Docker/Kubo/TinyFish): steps 2–4 are skipped. The app still runs and every screen honestly reports `Ledger standby`, `Content unavailable`, `Governance contract unreachable`. Do not present chain or IPFS claims in that mode.

---

## 2. Environment variables

Required: `DATABASE_URL`, `JWT_SECRET` (≥32 chars), `VITE_APP_ID`, `ASSET_CONTENT_MASTER_KEY` (64 hex chars).
For chain: `BLOCKCHAIN_RPC_URL`, `BLOCKCHAIN_CHAIN_ID=4224`, `BLOCKCHAIN_PRIVATE_KEY`.
For storage: `IPFS_API_URL`.
For research: `TINYFISH_API_KEY` (server-side only).
Production extras: `APP_URL`, `TRUST_PROXY=1` behind a proxy, `NODE_ENV=production`.

Verify with `pnpm run check:env` — it must end in `CONFIGURATION OK`.

---

## 3. Accounts (dev seed)

| Account | Password | Platform role | Domain role |
| --- | --- | --- | --- |
| admin@sampraan.dev | `SampraanAdmin#2026` | admin | ADMIN |
| manager@sampraan.dev | `SampraanManager#2026` | user | MANAGER (own-org scope) |
| auditor@sampraan.dev | `SampraanAuditor#2026` | user | AUDITOR |
| user@sampraan.dev | `SampraanUser#2026` | user | USER |

Renew the set at any time with `pnpm run seed:demo`; no manual SQL is needed.

**Watch the login throttle:** five wrong passwords lock that email for 15 minutes (HTTP 429). Rehearse passwords, or restart the server to clear the in-memory limiter. Never demo with a locked admin account.

---

## 4. Assets used in the demo

`DEV-FIRMWARE-001` Restricted Firmware Package (HIGHLY_SENSITIVE, manager custody) · `DEV-SPEC-003` Radar Interface Specification (SENSITIVE) · `DEV-INSTRUMENT-002` Environmental Test Instrument (CONTROLLED) · `DEV-KEYMAT-004` Signing Key Material Reference (CRITICAL, admin custody).

---

## 5. Script (≈8 minutes)

1. **Sign in** as admin → Workspace opens on *Your Organization. Under Control.*
2. **Overview** — point at the six metrics: all are server reads; the approvals tile says *unreachable* if the node is down.
3. **Identity Management** — DID, key status, roles, permission list. Say plainly: keys are server-side in this deployment.
4. **Assets** — search, select `DEV-FIRMWARE-001`, show classification and *not minted* state without claiming a token exists.
5. **Register an asset** — fill name/classification, attach a small **test** file (never real data), submit; confirm success appears only after the server responds.
6. **Content gate** — open content: the server demands a step-up proof for protected actions; explain the 412 response rather than clicking through it if no signer is available.
7. **Approvals** — show the quorum/timelock panel; if the chain is up, propose a pause as admin, approve from a second signer, execute, then open *Audit history* to show the decision row and its transaction hash. If the node is down, show that the UI refuses to invent state.
8. **Audit History** — filter by decision, expand a row, export evidence JSON.
9. **Access Policies** — actor/request/decision explanation with the policy catalogue.
10. **Asset Intelligence** — submit a non-confidential research question; show sources, the AI-generated marker, and the human review/approve step. Without `TINYFISH_API_KEY` the page stays in its setup state — say so.
11. **Settings** — network, chain id, mode, session facts.

Optional negative proof (30 s): sign in as `user@sampraan.dev`, try to open a CRITICAL asset, show **403**; try an admin action, show **403**.

---

## 6. Expected outputs

- Fresh install: 37 tables, 10 migration rows, `MIGRATION ACCEPTANCE: PASS (18/18)`.
- Suite: 577 passed / 74 skipped with `SAMPRAAN_SKIP_LIVE_CHAIN=1`; without it, two chain suites fail until Besu answers on `:8545`.
- Health: 14/14, anonymous tRPC = 401, CSP present.
- On-chain actions: success text only after a receipt; otherwise an explicit failure.

---

## 7. Recovery

| Symptom | Cause | Action |
| --- | --- | --- |
| Login returns 429 | 5 failed attempts | wait 15 min or restart the API (in-memory limiter) |
| `Ledger standby`, approvals "unreachable" | Besu down | start Docker engine, `pnpm run blockchain:start`, redeploy contracts if the chain was reset |
| Content "Stored content is unavailable" | Kubo down or object missing | start `ipfs daemon`, re-upload the version |
| Research setup card | `TINYFISH_API_KEY` unset | set it server-side and restart; re-run `pnpm run verify:tinyfish` |
| Empty workspace | migrations/seed missing | `pnpm run db:migrate && pnpm run seed:demo` |
| Reset the demo | polluted data | `pnpm run seed:demo` re-upserts; for a clean chain also `blockchain:stop` + delete `blockchain/network/nodedata/*` |

Never run destructive migrations against a database you did not create for the demo.
