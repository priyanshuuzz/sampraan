# Generated repository inventory

_Generated 2026-11-30T09:22:50.227Z by `pnpm run harness:inventory`. Do not edit by hand — the source of truth is the code._

## Router modules mounted on `appRouter`

- `system`
- `ai`
- `compliance`
- `content`
- `response`
- `did`
- `stepup`
- `health`
- `observatory`
- `demo`
- `auth`
- `identities`
- `assets`
- `audit`
- `alerts`
- `intelligence`
- `policies`
- `blockchain`
- `approvals`
- `provenance`
- `simulator`
- `graph`
- `governance`
- `algorithm`
- `assurance`
- `asset`
- `research`

## Procedure surface

- **133** procedures across 131 server files (10 router files).
- Guard distribution: protectedProcedure=110, publicProcedure=15, adminProcedure=8.

## Database

- **37** tables in `drizzle/schema.ts`.
- **11** journaled migrations (11 SQL files).

- `asset_access_grants`
- `asset_approvals`
- `asset_content_versions`
- `asset_custody`
- `asset_disputes`
- `asset_ownership`
- `asset_transfer_requests`
- `assets`
- `assurance_challenges`
- `audit_events`
- `audit_report_hashes`
- `authorization_decisions`
- `consent_grants`
- `did_challenges`
- `did_document_versions`
- `did_key_records`
- `did_records`
- `evidence_packs`
- `identities`
- `identity_anomalies`
- `identity_roles`
- `key_recovery_requests`
- `mint_requests`
- `ownership_presentations`
- `permissions`
- `policies`
- `pqc_key_records`
- `public_keys`
- `research_briefs`
- `research_requests`
- `research_sources`
- `role_permissions`
- `roles`
- `security_alerts`
- `sessions`
- `step_up_sessions`
- `users`

## Verification assets

- 55 test files, ~706 declared cases.

## Frontend surface

- Pages: `CompliancePage.tsx`, `GovernancePage.tsx`, `Home.tsx`, `LandingPage.tsx`, `NotFound.tsx`, `OverviewPage.tsx`
- Components: 60 (7 product, 53 primitives)
- Hooks: `useComposition.ts`, `useMobile.tsx`, `usePersistFn.ts`, `useSampraanData.ts`

## Smart contracts

- `contracts/interfaces/ISampraanAccessControl.sol`
- `contracts/interfaces/ISampraanGovernanceTarget.sol`
- `contracts/interfaces/ISampraanIdentityRegistry.sol`
- `contracts/SampraanAccessControl.sol`
- `contracts/SampraanAssetRegistry.sol`
- `contracts/SampraanGovernance.sol`
- `contracts/SampraanIdentityRegistry.sol`

## Environment contract

- `NODE_ENV`
- `PORT`
- `APP_URL`
- `APP_VERSION`
- `APP_COMMIT`
- `DATABASE_URL`
- `JWT_SECRET`
- `VITE_APP_ID`
- `TRUST_PROXY`
- `BLOCKCHAIN_RPC_URL`
- `BLOCKCHAIN_CHAIN_ID`
- `BLOCKCHAIN_PRIVATE_KEY`
- `ASSET_CONTENT_MASTER_KEY`
- `ASSET_CONTENT_STORAGE_DIR`
- `IPFS_API_URL`
- `TINYFISH_API_KEY`
