# Deployment Runbook — Release Candidate

Applies to branch `fix/security-audit-hardening`, commit `996ea29` plus the uncommitted
release-candidate changes, built as image `sampraan-app:rc`.

> **What was actually executed:** the full Linux container rehearsal below ran on
> 2026-11-30 against Docker Desktop (linux/amd64), with a **live Besu/QBFT chain**, a **live
> Kubo node**, and a **fresh MySQL 8.4 container**. Migration, start, readiness, the failure
> matrix, graceful `SIGTERM` and the two-organization acceptance suite were all performed in
> that container. Not performed: a hosted deployment (Railway/Render/Kubernetes), TLS
> termination, a managed database, or a multi-replica rollout.

## 1. Required configuration (fail-closed)

| Variable | Requirement | Behaviour when missing/invalid |
| --- | --- | --- |
| `NODE_ENV` | `production` | — |
| `DATABASE_URL` | `mysql://…` (MySQL 8.x) | **refuses to start** |
| `JWT_SECRET` | ≥ 32 random characters | **refuses to start** (`exit 1`) |
| `VITE_APP_ID` | deployment-unique app binding | **refuses to start** |
| `ASSET_CONTENT_MASTER_KEY` | 64 hex chars (32-byte AES key) | **refuses to start** (`exit 1`) |
| `IPFS_API_URL` | reachable self-hosted Kubo RPC | **refuses to start** |
| `PORT` | 1–65535, free | refuses to start in production |
| `APP_URL` | public origin | warning |
| `TRUST_PROXY=1` | **required behind a proxy/LB** | without it every client behind the proxy shares one rate-limit budget |
| `CORS_ORIGIN` | only for a cross-origin UI | fail-closed (no CORS headers) |
| `BLOCKCHAIN_RPC_URL`, `BLOCKCHAIN_CHAIN_ID` | Besu JSON-RPC + chain id | warning; reports `connected:false` |
| `BLOCKCHAIN_PRIVATE_KEY` | operator signer | warning; chain writes fall back to MOCK |
| `*_CONTRACT_ADDRESS` (identity, asset, access-control, governance) | deployed addresses | an **invalid address silently degrades to MOCK mode** — see §4.4, verify `/health` |
| `AI_PROVIDER`, `AI_BASE_URL`/`OLLAMA_BASE_URL`, `AI_API_KEY` | optional | deterministic narrative only |
| `TINYFISH_API_KEY` | optional, server-side only | Asset Intelligence disabled |

Generate secrets on the target host; never commit them and never paste them into chat:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"   # JWT_SECRET
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"         # ASSET_CONTENT_MASTER_KEY
```

Inspect the effective configuration without printing secrets: `pnpm run check:env`.

## 2. Deploy sequence (verified in the container)

```bash
# 1. Build the image (multi-stage; runtime user is non-root)
docker build -f Dockerfile -t sampraan-app:rc .

# 2. Apply migrations AND seed the RBAC baseline with the bundled runner.
#    NEVER use drizzle-kit here: it is a devDependency and absent from the image.
docker run --rm --network <net> \
  -e NODE_ENV=production \
  -e DATABASE_URL='mysql://user:pass@mysql:3306/sampraan' \
  sampraan-app:rc node dist/migrate.js
#   [Migrate] All pending migrations applied successfully.
#   [Migrate] RBAC baseline ready: 4 role(s), 14 permission(s), 24 grant(s).

# 3. Start
docker run -d --name sampraan --network <net> -p 3000:3000 \
  -e NODE_ENV=production -e PORT=3000 -e DATABASE_URL=… -e JWT_SECRET=… \
  -e VITE_APP_ID=… -e ASSET_CONTENT_MASTER_KEY=… -e IPFS_API_URL=… \
  -e BLOCKCHAIN_RPC_URL=… -e BLOCKCHAIN_CHAIN_ID=… -e BLOCKCHAIN_PRIVATE_KEY=… \
  -e BLOCKCHAIN_IDENTITY_CONTRACT_ADDRESS=… -e BLOCKCHAIN_ASSET_CONTRACT_ADDRESS=… \
  -e BLOCKCHAIN_ACCESS_CONTROL_CONTRACT_ADDRESS=… -e BLOCKCHAIN_GOVERNANCE_CONTRACT_ADDRESS=… \
  -e APP_URL=https://… -e TRUST_PROXY=1 \
  sampraan-app:rc

# 4. Verify (bounded; the container reached ready in 8 s)
curl -fsS http://127.0.0.1:3000/health
curl -fsS http://127.0.0.1:3000/ready
```

Rehearsal timing: image build 553 MB; fresh-database migration 38 tables; `/ready` **200**
after 8 s; `/health` reports `mode:BESU`, `ipfs:true`, `productionSafe:true`.

## 3. Health vs readiness

- `GET /health` — liveness. `200` while the process is up; reports database presence, chain
  status and integration *presence booleans* (no secrets).
- `GET /ready` — readiness. `503` until the database **and its schema** are usable. Kubo and
  the chain are reported but deliberately do **not** gate readiness: a chain/Kubo outage must
  not drain every instance from the load balancer.

Real rehearsal response (live chain + live Kubo):

```json
{ "ready": true, "database": "CONNECTED", "schema": "MIGRATED",
  "kubo": { "configured": true, "reachable": true, "cid": "bafkrei…" },
  "blockchain": { "connected": true, "mode": "BESU", "network": "SAMPRAAN-LOCAL-QBFT",
                  "latestBlock": 229585, "chainId": 4224,
                  "nodeVersion": "besu/v25.10.0/linux-x86_64/openjdk-java-21" },
  "cryptoAssurance": { "provider": "registered", "postQuantum": "REGISTERED_ONLY" },
  "environment": { "nodeEnv": "production", "version": "1.0.0",
                   "integrations": { "database": true, "ipfs": true,
                                     "blockchainRpc": true, "blockchainOperatorKey": true,
                                     "assetContentMasterKey": true, "llmProvider": false } } }
```

`kubo.cid` is the result of a **real bounded add→cat round-trip** against the node (15 s
memo) — not a configuration flag.

`/ready` never echoes driver or SQL text: a failed probe reports `SCHEMA_PROBE_FAILED`
optionally followed by an allow-listed driver code (e.g. `SCHEMA_PROBE_FAILED (ER_…)`).

## 4. Startup and failure behaviour (all verified in the image)

| Scenario | Observed | Exit |
| --- | --- | --- |
| Complete, correct configuration | starts, `/ready` 200 in 8 s | — |
| `JWT_SECRET=short` | `[Security] Refusing to start … JWT_SECRET is missing or shorter than 32 chars` | **1** |
| `ASSET_CONTENT_MASTER_KEY` missing (production) | `… encrypted asset content cannot be written or read in production` | **1** |
| Database unreachable | process serves; `/ready` **503**, `schema: "SCHEMA_PROBE_FAILED"`; no internals leaked | stays up |
| Invalid contract address | **degrades to `mode: MOCK`** (`connected:false`) — it does **not** refuse to start | stays up |
| `SIGTERM` (`docker stop`) | `[SIGTERM] shutting down gracefully…` → `[Shutdown] HTTP server closed; exiting` | **0** (1 s) |

**Operational note on §4.4:** a typo in a contract address produces a running service in MOCK
mode rather than a crash. Anchoring is then simulated in the read model. Treat
`/health.blockchain.mode !== "BESU"` as a deployment failure and alert on it.

## 5. Migrations

- Release command: `node dist/migrate.js` (bundled runner; uses `drizzle-orm` from
  `dependencies`, so it works in the runtime-only image).
- **Fresh install (container, empty database): PASS** — all migrations applied, 38 tables,
  `[Migrate] RBAC baseline ready: 4 role(s), 14 permission(s), 24 grant(s)`.
- **Idempotent re-run: PASS** — no duplicates, same RBAC counts.
- **RBAC baseline is structural, not demo data.** `roles`, `permissions` and
  `role_permissions` are written by the release runner on every deploy. Without them a fresh
  database cannot grant any tenant role (this was SEC-08). The seed is additive and
  idempotent: existing grants are never deleted, so a site that tightened a role keeps its
  change.
- Existing database: journal order is additive; migration `0010` only creates
  `evidence_packs` and its indexes.
- Rollback of `0010`: `DROP TABLE evidence_packs;` (no other table altered). Application code
  that references evidence packs must be rolled back in the same release.
- Failed migration: the runner stops at the failing entry and exits non-zero. Do **not** edit
  `__drizzle_migrations` manually; restore the pre-migration backup
  (`docs/engineering/BACKUP-RESTORE.md`) and fix forward.

## 6. Incident procedures

### Database unavailable
`/ready` returns 503 with `SCHEMA_PROBE_FAILED`. Check `DATABASE_URL`, network, credentials,
MySQL health. The API keeps serving but every authorized read fails; do not scale up to
"fix" it. Restore from backup only if data is lost.

### Besu unavailable / chain timeout
`/health.blockchain.connected=false`. Custody transfers, chain-anchored registration and
governance reads fail with `BAD_GATEWAY`/`PRECONDITION_FAILED`; the read model still serves.
Do not mark an operation as succeeded. Retry a transfer only after checking
`blockchain.transaction` / the read model — an uncertain submission may already be mined.

### Kubo unavailable
`/ready.kubo.reachable=false`; content upload/read fails closed. Metadata operations continue.
Recover the node, then retry the upload. Never fall back to an unencrypted store.

### Content verification failure
An invalid authentication tag or hash mismatch means the blob must not be served. Preserve the
row and the audit event, quarantine the version, investigate key rotation or storage
corruption. Do not "fix" by recomputing the stored hash.

### Key rotation or revocation
DID keys: rotate via `did.rotateKey` (self-service) or admin `did.setKeyStatus`. Outstanding
challenges become invalid. Content master key: rotating `ASSET_CONTENT_MASTER_KEY` makes
existing content unreadable unless wrapped data keys are re-wrapped first — there is no
automated rotation (T-1).

### Suspected tenant data exposure
1. Preserve logs and audit rows; do not delete anything.
2. Identify the affected `organization` scope and the procedure(s) involved.
3. Revoke the implicated session(s); rotate the session secret if forgery is suspected.
4. Verify the tenant guard: foreign resources must answer `NOT_FOUND`, never `FORBIDDEN`.
5. Record the incident and add a regression test before restoring service.

### Failed deployment
Keep the previous image. `/ready` 503 means "do not route traffic". Roll back the app image,
not the database, unless a migration must be reverted (then restore the pre-migration backup).

## 7. Observability available today

- Structured JSON request logs: `event=http_request`, method, path, status, durationMs.
- Structured internal-error log: `event=trpc_internal_error` with path and a 300-char cause.
- Chain indexer log lines for projected events and failures.
- Startup configuration warnings (`[Config] N deployment warning(s)`), e.g. `CORS_ORIGIN`
  unset, `TINYFISH_API_KEY` unset.
- `/health` and `/ready` integration indicators.
- **Not present:** metrics backend, tracing, alert delivery, correlation IDs (T-9).

Logs never include passwords, session tokens, private keys, wrapped keys, prompts/completions
or raw documents.

## 8. Shutdown

`SIGINT`/`SIGTERM` stop the indexer, close the HTTP server, then exit; a 10 s timer forces
exit. **Verified on Linux (container):** `docker stop` completed in 1 s, the log shows
`[SIGTERM] shutting down gracefully…` and `[Shutdown] HTTP server closed; exiting`, and the
container's exit code was **0** (`OOMKilled=false`). This closes the Windows limitation noted
in earlier revisions; Windows itself still cannot deliver POSIX signals.

## 9. What is still required before a production claim

1. Run this runbook on the real target (managed MySQL, Besu, Kubo, TLS termination, real LB)
   and with more than one replica.
2. Configure a real model provider and test degraded/timeout paths (no credential available
   in this environment).
3. Put rate limiting and login throttling on a shared store (T-3, T-8).
4. Provide KMS/HSM for the content master key and a rotation procedure (T-1).
5. Add metrics/alerting and correlation IDs (T-9), including an alert on
   `blockchain.mode !== "BESU"`.
6. Size the database pool explicitly (default 10 connections — see
   `PERFORMANCE-VALIDATION.md` §3.1).
