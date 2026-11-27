/**
 * SAMPRAAN on-chain anchoring service (BUG-003 / QA finding #3).
 *
 * Identity and asset creation previously wrote ONLY to the read model
 * (MySQL). The Besu chain — the authoritative provenance/evidence layer —
 * never learned about them, so no IdentityRegistered / AssetRegistered
 * evidence existed for records the application itself created.
 *
 * Design decisions (verified against the live QBFT chain):
 *
 *  - Per-DID derived wallet: the identity contract keys identity records by
 *    wallet address. Anchoring every identity to the single operator wallet
 *    would make the second registration revert with AlreadyRegistered()
 *    (selector 0x3a81d6fc — observed live). We therefore derive a
 *    DETERMINISTIC wallet address per DID from the operator key
 *    (keccak256(keccak256(operatorKey), did)) so every SAMPRAAN identity
 *    gets its own stable on-chain reference wallet. The derivation never
 *    exposes the operator key and needs no signature authority — the
 *    operator still signs the registerIdentity transaction.
 *  - AlreadyRegistered() is treated as "already anchored" (idempotent),
 *    not as a failure.
 *  - Anchoring is BEST-EFFORT at the creation boundary: the database row is
 *    the source of truth for the application, and a chain outage must not
 *    make identity/asset creation impossible (fail-open for availability,
 *    never for authorization — the authorization path still requires the
 *    chain through authorizeTransfer).
 *  - Every attempt — success, skip or failure — is recorded as an audit
 *    event so operators can see and re-run pending anchors.
 *  - MOCK mode (no chain configured) records BLOCKCHAIN_ANCHOR_SKIPPED
 *    instead of pretending an anchor happened.
 */
import { keccak256, toUtf8Bytes, solidityPacked, Wallet } from "ethers";
import { describeError } from "../../common/error-handler";
import { createAuditEvent } from "../../db";
import { besuBlockchainService } from "./blockchain.service";
import type { TransactionEvidence } from "./blockchain.types";

export type AnchorOutcome =
  | { outcome: "ANCHORED"; evidence: TransactionEvidence }
  | { outcome: "SKIPPED"; reason: string }
  | { outcome: "FAILED"; reason: string };

export interface AnchorResult {
  outcome: AnchorOutcome["outcome"];
  walletAddress?: string;
  transactionHash?: string;
  blockNumber?: number;
  reason?: string;
}

/** Selector of the contracts' AlreadyRegistered() custom error. */
const ALREADY_REGISTERED_SELECTOR = "0x3a81d6fc";

function isAlreadyRegisteredError(reason: string): boolean {
  // ethers surfaces custom errors as "execution reverted (unknown custom
  // error)" with the selector embedded in the data field.
  return reason.includes(ALREADY_REGISTERED_SELECTOR) || /already registered/i.test(reason);
}

/**
 * Deterministically derive a stable on-chain reference wallet for a DID.
 * Purely derived from the operator key + DID; no separate secret is stored.
 */
export function deriveIdentityWallet(operatorKey: string, did: string): string {
  const seed = keccak256(
    solidityPacked(
      ["bytes32", "string"],
      [keccak256(toUtf8Bytes(operatorKey)), did]
    )
  );
  return new Wallet(seed).address;
}

async function persistAnchorAudit(input: {
  action: string;
  resourceId: string;
  result: AnchorResult;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  const auditByOutcome: Record<AnchorResult["outcome"], string> = {
    ANCHORED: "BLOCKCHAIN_ANCHOR_CONFIRMED",
    SKIPPED: "BLOCKCHAIN_ANCHOR_SKIPPED",
    FAILED: "BLOCKCHAIN_ANCHOR_FAILED",
  };
  const decisionByOutcome: Record<AnchorResult["outcome"], "ALLOW" | "CHALLENGE" | "DENY"> = {
    ANCHORED: "ALLOW",
    SKIPPED: "CHALLENGE",
    FAILED: "DENY",
  };
  await createAuditEvent({
    actorIdentityId: null,
    action: auditByOutcome[input.result.outcome],
    resourceType: "IDENTITY_OR_ASSET",
    resourceId: input.resourceId,
    decision: decisionByOutcome[input.result.outcome],
    reason: input.result.reason ?? `On-chain anchor ${input.result.outcome.toLowerCase()}`,
    transactionHash: input.result.transactionHash ?? null,
    blockNumber: input.result.blockNumber ?? null,
    metadata: { source: "blockchain-anchoring", ...input.metadata },
  }).catch((error: unknown) => {
    // Evidence persistence failure must never break the primary operation,
    // but it must be visible in the server log.
    console.error("[Anchoring] Failed to persist anchor audit event:", error);
  });
}

export class AnchoringService {
  /**
   * Anchor a newly created SAMPRAAN identity on the Besu chain under a
   * deterministic per-DID reference wallet. Idempotent by construction.
   */
  async anchorIdentity(input: {
    did: string;
    displayName: string;
  }): Promise<AnchorResult> {
    if (!besuBlockchainService) {
      const result: AnchorResult = { outcome: "SKIPPED", reason: "Blockchain is not configured (MOCK mode); identity is not anchored on-chain" };
      await persistAnchorAudit({ action: "IDENTITY", resourceId: input.did, result });
      return result;
    }

    let result: AnchorResult;
    try {
      const operatorKey = this.requireOperatorKey();
      const walletAddress = deriveIdentityWallet(operatorKey, input.did);
      let evidence: TransactionEvidence | null = null;
      let alreadyAnchored = false;
      try {
        evidence = await besuBlockchainService.registerIdentity({
          did: input.did,
          walletAddress,
        });
      } catch (error) {
        const reason = describeError(error);
        if (!isAlreadyRegisteredError(reason)) throw error;
        // Same DID (digest) already anchored — an idempotent re-creation in
        // the read model, not a chain failure.
        alreadyAnchored = true;
      }

      // The registry registers identities as PENDING and refuses to treat a
      // PENDING identity as an asset custodian or transfer recipient
      // (CustodianNotActive / RecipientNotActive — observed live). Promote it
      // to VERIFIED so the identity is genuinely usable on-chain. This is a
      // no-op unless the on-chain state is exactly PENDING, so an identity
      // that is SUSPENDED on-chain is never silently re-activated here.
      const promotion = await besuBlockchainService.verifyIdentityOnChain({
        walletAddress,
        reason: `platform identity provisioning: ${input.displayName}`,
      });

      if (alreadyAnchored && !promotion) {
        const skipped: AnchorResult = { outcome: "SKIPPED", reason: `Identity ${input.did} is already anchored on-chain`, walletAddress };
        await persistAnchorAudit({ action: "IDENTITY", resourceId: input.did, result: skipped, metadata: { displayName: input.displayName, alreadyAnchored: true } });
        return skipped;
      }
      result = {
        outcome: "ANCHORED",
        walletAddress,
        transactionHash: promotion?.transactionHash ?? evidence?.transactionHash,
        blockNumber: promotion?.blockNumber ?? evidence?.blockNumber,
      };
    } catch (error) {
      const reason = describeError(error);
      result = { outcome: "FAILED", reason };
    }
    await persistAnchorAudit({
      action: "IDENTITY",
      resourceId: input.did,
      result,
      metadata: { displayName: input.displayName },
    });
    return result;
  }

  /**
   * Anchor a newly created enterprise asset on the Besu chain (controlled
   * mint to the custodian). AssetAlreadyRegistered is an idempotent no-op.
   */
  async anchorAsset(input: {
    assetId: string;
    classification: string;
    integrityHash?: string | null;
  }): Promise<AnchorResult> {
    if (!besuBlockchainService) {
      const result: AnchorResult = { outcome: "SKIPPED", reason: "Blockchain is not configured (MOCK mode); asset is not anchored on-chain" };
      await persistAnchorAudit({ action: "ASSET", resourceId: input.assetId, result });
      return result;
    }

    let result: AnchorResult;
    try {
      const custodianWallet = besuBlockchainService.operatorAddress;
      const evidence = await besuBlockchainService.registerAsset({
        assetId: input.assetId,
        custodianWallet,
        classification: input.classification,
        metadataReference: input.integrityHash ?? `asset:${input.assetId}`,
      });
      result = { outcome: "ANCHORED", transactionHash: evidence.transactionHash, blockNumber: evidence.blockNumber };
    } catch (error) {
      const reason = describeError(error);
      if (isAlreadyRegisteredError(reason)) {
        result = { outcome: "SKIPPED", reason: `Asset ${input.assetId} is already anchored on-chain` };
      } else {
        result = { outcome: "FAILED", reason };
      }
    }
    await persistAnchorAudit({
      action: "ASSET",
      resourceId: input.assetId,
      result,
      metadata: { classification: input.classification },
    });
    return result;
  }

  /**
   * Anchor an asset CONTENT VERSION event on-chain. The chain stores only
   * digests — assetId digest + content hash digest — never content, never
   * CIDs (they are provider-specific and the ciphertext reference is NOT a
   * secret, but the chain evidence model keeps to minimal digests).
   *
   * Best-effort: version creation never depends on the chain being up; the
   * audit event records the anchor outcome either way.
   */
  async anchorAssetVersion(input: {
    assetId: string;
    contentHash: string;
    versionNumber: number;
  }): Promise<AnchorResult | null> {
    if (!besuBlockchainService) {
      const result: AnchorResult = { outcome: "SKIPPED", reason: "Blockchain is not configured (MOCK mode); version is not anchored on-chain" };
      await persistAnchorAudit({ action: "ASSET_VERSION", resourceId: input.assetId, result, metadata: { versionNumber: input.versionNumber } });
      return result;
    }

    // The current contract surface stores one metadata digest per asset and
    // re-minting is forbidden (AssetAlreadyRegistered), so version anchoring
    // today is EVIDENCE-ONLY: it records a BLOCKCHAIN_ANCHOR_SKIPPED audit
    // row explaining that the deployed contract has no version-reference
    // call, while the version's own audit row carries the tx hash once a
    // version-aware contract method is deployed. This keeps the read model
    // honest: no fabricated chain evidence is ever written.
    const result: AnchorResult = {
      outcome: "SKIPPED",
      reason: "The deployed SampraanAssetRegistry has no version-reference method; version evidence is recorded in the application audit trail (content hash + audit event) until a version-aware contract upgrade",
    };
    await persistAnchorAudit({
      action: "ASSET_VERSION",
      resourceId: input.assetId,
      result,
      metadata: { versionNumber: input.versionNumber, contentHashDigest: input.contentHash },
    });
    return result;
  }

  /**
   * Anchor an APPROVED research brief by HASH only.
   *
   * CONTRACT GAP (documented, not bypassed): the deployed
   * SampraanAssetRegistry exposes no research-brief commitment method, and
   * re-minting is forbidden, so there is no authorized contract call that can
   * carry this digest today. Rather than fabricate a transaction hash, the
   * outcome is reported honestly as SKIPPED and recorded in the audit trail —
   * exactly like anchorAssetVersion. The brief's hash remains in the read model
   * (research_briefs.briefHash) and will be anchorable once the smallest safe
   * contract change ships (see docs/tinyfish-integration.md).
   *
   * The full brief text, fetched page content, keys and credentials are never
   * passed to this method — only the digest.
   */
  async anchorResearchBrief(input: {
    assetKey: string;
    briefHash: string;
    reviewerDid: string;
  }): Promise<AnchorResult> {
    if (!/^[0-9a-f]{64}$/i.test(input.briefHash)) {
      const result: AnchorResult = { outcome: "FAILED", reason: "Refusing to anchor a research brief without a valid sha256 digest" };
      await persistAnchorAudit({ action: "RESEARCH_BRIEF", resourceId: input.assetKey, result });
      return result;
    }
    const result: AnchorResult = {
      outcome: "SKIPPED",
      reason: besuBlockchainService
        ? "The deployed SampraanAssetRegistry has no research-brief commitment method; the approved hash is recorded in the read model and audit trail until an authorized contract upgrade"
        : "Blockchain is not configured (MOCK mode); the approved research hash is not anchored on-chain",
    };
    await persistAnchorAudit({
      action: "RESEARCH_BRIEF",
      resourceId: input.assetKey,
      result,
      metadata: { briefHash: input.briefHash, reviewerDid: input.reviewerDid, hashOnly: true },
    });
    return result;
  }

  private requireOperatorKey(): string {
    const config = besuBlockchainService?.config;
    if (!config?.privateKey) {
      throw new Error("Operator key is not configured; cannot derive identity wallets");
    }
    return config.privateKey;
  }
}

export const anchoringService = new AnchoringService();
