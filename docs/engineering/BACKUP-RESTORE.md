# Backup and Restore — Tested Procedure

This document records an **actual restore drill**, not a plan. It was executed on 2026-11-29
against MySQL 8.0.46 (`127.0.0.1:3307`) using the release-candidate schema (11 migrations).

## 1. What is backed up

| Data | Location | Backed up by this procedure? |
| --- | --- | --- |
| Identities, users, roles, policies, assets, custody, approvals, audit events, authorization decisions, sessions, evidence packs, assurance/step-up state | MySQL `sampraan` | **Yes** — logical dump |
| DID documents and key lifecycle metadata | MySQL | Yes |
| Encrypted asset content blobs | Self-hosted Kubo/IPFS (CIDs stored in MySQL) | **No** — Kubo is a separate backup domain |
| Content master key / wrapped data keys | `ASSET_CONTENT_MASTER_KEY` + DB rows | Key is **not** in the dump; store it in a secret manager |
| Chain state | Besu QBFT ledger | **No** — chain has its own snapshot/backup procedure |
| Application build | Container image / `dist/` | Image registry, not this dump |

**A database restore alone does not restore the platform.** Content blobs and the master key are
required to read asset content, and the chain remains the authority for on-chain state.

## 2. Drill commands and results

Environment: MySQL client and `mysqldump` 8.0.46, Windows host, source database `sampraan`.

```bash
MYSQL="/c/Program Files/MySQL/MySQL Server 8.0/bin/mysql"
DUMP="/c/Program Files/MySQL/MySQL Server 8.0/bin/mysqldump"

# 1. Consistent logical dump
"$DUMP" -h 127.0.0.1 -P 3307 -u root --single-transaction --routines --triggers \
  --set-gtid-purged=OFF sampraan > .tmp/sampraan-backup.sql

# 2. Restore into an ISOLATED database (never over the source)
"$MYSQL" -h 127.0.0.1 -P 3307 -u root -e \
  "DROP DATABASE IF EXISTS sampraan_restore_test; CREATE DATABASE sampraan_restore_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
"$MYSQL" -h 127.0.0.1 -P 3307 -u root sampraan_restore_test < .tmp/sampraan-backup.sql

# 3. Verify row counts
for t in identities assets audit_events evidence_packs sessions users __drizzle_migrations; do
  "$MYSQL" -h 127.0.0.1 -P 3307 -u root -N -e "SELECT COUNT(*) FROM sampraan.$t;"
  "$MYSQL" -h 127.0.0.1 -P 3307 -u root -N -e "SELECT COUNT(*) FROM sampraan_restore_test.$t;"
done
```

Result:

| Check | Result |
| --- | --- |
| Dump exit code | **0** |
| Dump size | 181,348 bytes |
| Restore exit code | **0** |
| `identities` | 4 → 4 |
| `assets` | 4 → 4 |
| `audit_events` | 80 → 80 |
| `evidence_packs` | 1 → 1 |
| `sessions` | 11 → 11 |
| `users` | 4 → 4 |
| `__drizzle_migrations` | 11 → 11 |
| `assets` content checksum (MD5 over every column, ordered by id) | **identical** (`1172482a81d9fddac33f229918c3f525`) |

The checksum covers asset identity, classification, ownership, status, token id, integrity hash
and timestamps — not just row counts.

## 3. Recovery procedure for production

1. Stop application instances (or remove them from the load balancer) so no writes race the
   restore.
2. Take a final safety dump of the failed database if it is still readable.
3. Create a **new** database and restore the chosen dump into it.
4. Point `DATABASE_URL` at the restored database, or rename databases after verifying.
5. Run `node dist/migrate.js` — it is idempotent and records nothing twice (proved by the
   migration verifier's re-run check).
6. Start the app and require `GET /ready` → `200` with `schema: "MIGRATED"`.
7. Verify integrity: open an evidence pack and run **Verify integrity** (recomputes the stored
   pack hash); inspect the latest audit events; confirm the expected assets and custody rows.
8. Restore Kubo content separately and confirm one known asset version decrypts (requires the
   original `ASSET_CONTENT_MASTER_KEY`).

## 4. What was NOT tested — do not claim otherwise

- **No point-in-time recovery.** Binary-log-based PITR was not configured or tested; only a
  logical dump at one instant.
- **No restore into a running production-like app.** The restore target was a separate database;
  the app was not pointed at it in this drill.
- **No Kubo/IPFS backup or restore.** Content blobs were not backed up.
- **No chain snapshot/restore.** Besu backup is outside this document.
- **No measured RPO/RTO.** No timing target was established; the drill took seconds because the
  dataset is tiny (4 assets, 80 audit events). Large-database restore time is unknown.
- **No encrypted-at-rest backup.** The dump is plaintext; it must be encrypted and access
  controlled in a real deployment.
- **No key-escrow test.** Losing `ASSET_CONTENT_MASTER_KEY` makes existing content unreadable;
  no recovery path exists (T-1).

## 5. Recommended operational policy (proposal, not implemented)

- Nightly logical dump + continuous binlog archiving for PITR; retain 30 days.
- Encrypt dumps with a KMS-held key; store off-host in a separate failure domain.
- Kubo: repository pin backup or node-level volume snapshot, tested quarterly.
- Quarterly restore drill into an isolated environment, including one content decryption check.
- Never run `mysqldump` against a primary without `--single-transaction`; never restore over the
  live schema.
