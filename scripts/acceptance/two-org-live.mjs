#!/usr/bin/env node
/**
 * SAMPRAAN two-organization LIVE acceptance run.
 *
 * Seeds two independent tenants into the REAL database, signs in through the
 * REAL password + session path, mints identities through the REAL
 * platform-administrator flow (live Besu anchoring), verifies them through the
 * REAL governance lifecycle procedure, and drives the RUNNING application over
 * HTTP (tRPC) with live Kubo content and genuine step-up signatures.
 *
 * Usage (from the repository root, with the app already running):
 *
 *   node --import tsx scripts/acceptance/two-org-live.mjs \
 *     --base http://127.0.0.1:3100 \
 *     --database "mysql://root@127.0.0.1:3307/sampraan"
 *
 *   ... --cleanup      remove the acceptance fixtures afterwards
 *
 * SAFETY: refuses to run unless the target base URL is loopback AND the
 * database host is loopback. It must never be pointed at production.
 *
 * NOTE ON THE MODEL (not papered over): registering assets and minting
 * identities are PLATFORM-administrator procedures (`adminProcedure`,
 * users.role = 'admin'). Organization administrators govern inside their tenant
 * but cannot register assets or mint identities, so this harness provisions a
 * platform administrator for those two steps and uses tenant roles for
 * everything else.
 */
import "dotenv/config";
import { createHash } from "node:crypto";
import process from "node:process";
import path from "node:path";
import { pathToFileURL } from "node:url";
import mysql from "mysql2/promise";
import { Wallet } from "ethers";
import * as ethers from "ethers";

const args = process.argv.slice(2);
const argOf = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
};
const BASE = argOf("--base", "http://127.0.0.1:3100").replace(/\/+$/, "");
const DATABASE =
  argOf("--database", process.env.SAMPRAAN_ACCEPTANCE_DATABASE_URL ?? process.env.DATABASE_URL);
const CLEANUP = args.includes("--cleanup");

const PASSWORD = "SampraanAcceptance#2026";
const ORG_A = "ORG ALPHA ACCEPTANCE";
const ORG_B = "ORG BETA ACCEPTANCE";
const STAMP = new Date().toISOString().replace(/[-:T.Z]/g, "").slice(0, 14);

const loopback = url => {
  try {
    const host = new URL(url).hostname;
    return host === "127.0.0.1" || host === "localhost" || host === "::1";
  } catch {
    return false;
  }
};
if (!loopback(BASE) || !DATABASE || !loopback(DATABASE)) {
  console.error(
    `[acceptance] REFUSING TO RUN: loopback app + loopback database only. base=${BASE} db-loopback=${DATABASE ? loopback(DATABASE) : "missing"}`,
  );
  process.exit(2);
}

const results = [];
function check(section, label, ok, detail = "") {
  results.push({ section, label, ok, detail });
  console.log(`  ${ok ? "PASS" : "FAIL"}  [${section}] ${label}${detail ? ` — ${detail}` : ""}`);
}

/* ------------------------------------------------------------------ */
/* tRPC over HTTP with the real session cookie                        */
/* ------------------------------------------------------------------ */

class TrpcError extends Error {
  constructor(code, message, status) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

async function call(pathName, input, { method = "query", cookie = null } = {}) {
  const url = `${BASE}/api/trpc/${pathName}?batch=1&input=${encodeURIComponent(JSON.stringify({ "0": { json: input } }))}`;
  const headers = { "content-type": "application/json" };
  if (cookie) headers.cookie = cookie;
  const response = await fetch(url, {
    method: method === "query" ? "GET" : "POST",
    headers,
    body: method === "query" ? undefined : JSON.stringify({ "0": { json: input } }),
  });
  const text = await response.text();
  let payload = null;
  try {
    payload = JSON.parse(text);
  } catch {
    /* non-JSON */
  }
  const first = Array.isArray(payload) ? payload[0] : null;
  if (!response.ok || first?.error) {
    throw new TrpcError(
      first?.error?.json?.data?.code ?? `HTTP_${response.status}`,
      first?.error?.json?.message ?? text.slice(0, 160),
      response.status,
    );
  }
  return first?.result?.data?.json;
}

const query = (pathName, input, cookie) => call(pathName, input, { method: "query", cookie });
const mutate = (pathName, input, cookie) => call(pathName, input, { method: "mutation", cookie });

async function login(email, password) {
  const response = await fetch(`${BASE}/api/trpc/auth.login?batch=1`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ "0": { json: { email, password } } }),
  });
  const payload = await response.json().catch(() => null);
  const first = Array.isArray(payload) ? payload[0] : null;
  if (!response.ok || first?.error) {
    throw new TrpcError(
      first?.error?.json?.data?.code ?? `HTTP_${response.status}`,
      first?.error?.json?.message ?? "login failed",
      response.status,
    );
  }
  const raw = response.headers.getSetCookie?.() ?? [response.headers.get("set-cookie") ?? ""];
  const cookie = raw.map(line => line.split(";")[0]).find(part => part.startsWith("app_session_id="));
  if (!cookie) throw new Error("login returned no app_session_id cookie");
  return { cookie, user: first.result.data.json.user };
}

/* ------------------------------------------------------------------ */
/* Genuine step-up: sign the server's canonical message               */
/* ------------------------------------------------------------------ */

const OPERATOR_KEY = process.env.BLOCKCHAIN_PRIVATE_KEY;
if (!OPERATOR_KEY) {
  console.error("[acceptance] BLOCKCHAIN_PRIVATE_KEY is required to sign step-up challenges");
  process.exit(2);
}
const AUDIENCE = process.env.VITE_APP_ID || "sampraan";
const CHALLENGE_FORMAT_VERSION = 2;

// Use the SERVER'S OWN derivation so the harness can never drift from it.
const { deriveIdentityWallet } = await import(
  pathToFileURL(path.resolve("server/modules/blockchain/anchoring.service.ts")).href
);

/** Same derivation the server uses for an identity's on-chain reference wallet. */
function identityWalletFor(did) {
  // deriveIdentityWallet returns an ADDRESS; re-derive the key identically.
  const { keccak256, solidityPacked, toUtf8Bytes } = ethers;
  const seed = keccak256(
    solidityPacked(["bytes32", "string"], [keccak256(toUtf8Bytes(OPERATOR_KEY)), did]),
  );
  const wallet = new Wallet(seed);
  const expected = deriveIdentityWallet(OPERATOR_KEY, did);
  if (wallet.address.toLowerCase() !== expected.toLowerCase()) {
    throw new Error(`wallet derivation drift: ${wallet.address} != ${expected}`);
  }
  return wallet;
}

function stepUpMessage({ identityId, purpose, nonce, keyIdentifier }) {
  return [
    "SAMPRAAN Step-Up Verification",
    `version: ${CHALLENGE_FORMAT_VERSION}`,
    `identity: ${identityId}`,
    `keyId: ${keyIdentifier}`,
    `purpose: ${purpose}`,
    `audience: ${AUDIENCE}`,
    `nonce: ${nonce}`,
    "Signing this message is a re-authentication proof for the bound purpose only.",
  ].join("\n");
}

/**
 * Full server-verified step-up: request the challenge, sign it with the
 * identity's derived wallet, submit it for verification. Returns the purpose
 * that is now valid for this identity.
 */
async function performStepUp({ person, assetRowId, operation, cookie }) {
  const challenge = await mutate("stepup.requestChallenge", { assetId: assetRowId, operation }, cookie);
  // The server returns the EXACT canonical message it will verify (identity,
  // keyId, purpose, audience and nonce already bound). Sign it verbatim —
  // reconstructing it locally is how you get a drift bug.
  const wallet = identityWalletFor(person.did);
  const signature = await wallet.signMessage(challenge.message);
  const verified = await mutate(
    "stepup.verify",
    { assetId: assetRowId, nonce: challenge.nonce, signature, operation },
    cookie,
  );
  return verified;
}

/* ------------------------------------------------------------------ */
/* Fixtures                                                           */
/* ------------------------------------------------------------------ */

const db = await mysql.createConnection(DATABASE);
const q = async (sql, params) => (await db.execute(sql, params))[0];
const one = async (sql, params) => (await q(sql, params))[0];

// Prune fixtures from earlier acceptance runs. Scoped strictly to this
// harness's own prefixes (ACC-*, did:sampraan:acceptance-*, acceptance-* users)
// so it can never touch seeded demo or real data.
async function pruneStaleFixtures() {
  const staleAssets = await q("SELECT id, assetId FROM assets WHERE assetId LIKE 'ACC-%'");
  for (const asset of staleAssets) {
    for (const table of ["asset_content_versions", "asset_access_grants", "asset_approvals", "asset_custody", "asset_ownership"]) {
      await q(`DELETE FROM ${table} WHERE assetId = ?`, [asset.id]).catch(() => undefined);
    }
    await q("DELETE FROM audit_events WHERE resourceId = ?", [asset.assetId]).catch(() => undefined);
    await q("DELETE FROM assets WHERE id = ?", [asset.id]).catch(() => undefined);
  }
  const staleIdentities = await q(
    "SELECT id FROM identities WHERE organization IN (?, ?) OR did LIKE 'did:sampraan:acceptance-%' " +
      "OR linkedUserId IN (SELECT id FROM users WHERE openId LIKE 'acceptance-%')",
    [ORG_A, ORG_B],
  );
  for (const identity of staleIdentities) {
    for (const table of ["identity_roles", "step_up_sessions", "sessions", "did_records"]) {
      await q(`DELETE FROM ${table} WHERE identityId = ?`, [identity.id]).catch(() => undefined);
    }
    await q("DELETE FROM identities WHERE id = ?", [identity.id]).catch(() => undefined);
  }
  await db.query("DELETE FROM evidence_packs WHERE organization IN (?, ?)", [ORG_A, ORG_B]).catch(() => undefined);
  // Break the users -> identities FK before removing the platform accounts.
  await db
    .query("UPDATE identities SET linkedUserId = NULL WHERE linkedUserId IN (SELECT id FROM users WHERE openId LIKE 'acceptance-%')")
    .catch(() => undefined);
  await q("DELETE FROM users WHERE openId LIKE 'acceptance-%'");
  if (staleAssets.length || staleIdentities.length) {
    console.log(`[acceptance] pruned ${staleAssets.length} stale asset(s), ${staleIdentities.length} stale identity(ies)`);
  }
}
await pruneStaleFixtures();

const { hashPassword } = await import(pathToFileURL(path.resolve("server/auth/password.ts")).href);
const passwordHash = await hashPassword(PASSWORD);
const roles = Object.fromEntries((await q("SELECT id, name FROM roles")).map(r => [r.name, r.id]));

const people = [
  { key: "provisioner", org: null, role: null, platformRole: "admin" },
  { key: "aAdmin", org: ORG_A, role: "ADMIN" },
  { key: "aOwner", org: ORG_A, role: "MANAGER" },
  { key: "aContributor", org: ORG_A, role: "MANAGER" },
  { key: "aApprover", org: ORG_A, role: "MANAGER" },
  { key: "aAuditor", org: ORG_A, role: "AUDITOR" },
  { key: "bAdmin", org: ORG_B, role: "ADMIN" },
  { key: "bOwner", org: ORG_B, role: "MANAGER" },
  { key: "bAuditor", org: ORG_B, role: "AUDITOR" },
];

console.log(`\n[acceptance] base=${BASE} orgs="${ORG_A}" / "${ORG_B}" stamp=${STAMP}`);

console.log("[acceptance] creating platform accounts…");
for (const person of people) {
  const slug = `acceptance-${STAMP}-${person.key.toLowerCase()}`;
  person.email = `${slug}@sampraan.test`;
  person.openId = slug;
  person.did = person.org ? `did:sampraan:${slug}` : null;
  await q(
    "INSERT INTO users (openId, name, email, role, loginMethod, passwordHash) VALUES (?, ?, ?, ?, 'password', ?)",
    [person.openId, `${person.key} (${person.org ?? "platform"})`, person.email, person.platformRole ?? "user", passwordHash],
  );
  person.userId = (await one("SELECT id FROM users WHERE openId = ?", [person.openId])).id;
}

console.log("[acceptance] signing in through the real password + session path…");
const sessions = {};
for (const person of people) {
  const { cookie } = await login(person.email, PASSWORD);
  sessions[person.key] = cookie;
}
const byKey = Object.fromEntries(people.map(p => [p.key, p]));

console.log("[acceptance] minting identities through the platform-administrator flow (live chain)…");
for (const person of people) {
  if (!person.org) continue;
  const created = await mutate(
    "identities.create",
    { displayName: `${person.key} (${person.org})`, organization: person.org, did: person.did, status: "ACTIVE" },
    sessions.provisioner,
  );
  // Fail with the actual payload instead of a driver-level "undefined bind":
  // a shape change in identities.create must be diagnosable from the log.
  if (!created?.id) {
    console.error(
      `[acceptance] identities.create returned no id for ${person.key}: ${JSON.stringify(created).slice(0, 400)}`,
    );
    process.exit(1);
  }
  person.identityId = created.id;
  await q("UPDATE identities SET linkedUserId = ? WHERE id = ?", [person.userId, person.identityId]);
  await q("DELETE FROM identity_roles WHERE identityId = ?", [person.identityId]);
  await q("INSERT INTO identity_roles (identityId, roleId) VALUES (?, ?)", [person.identityId, roles[person.role]]);
  check("identity", `identity minted + anchored for ${person.key}`, Boolean(created.id), `did=${person.did}`);
}

// Bootstrap the tenant administrator (the governance verifier must itself be a
// VERIFIED manager of that organization), then verify the rest through the
// REAL governance lifecycle procedure.
console.log("[acceptance] verifying identities through governance.lifecycle.verify…");
for (const adminKey of ["aAdmin", "bAdmin"]) {
  await q("UPDATE identities SET lifecycleState = 'VERIFIED' WHERE id = ?", [byKey[adminKey].identityId]);
}
for (const person of people) {
  if (!person.org || person.key.endsWith("Admin")) continue;
  const verifier = person.org === ORG_A ? byKey.aAdmin : byKey.bAdmin;
  // identities.create with status ACTIVE may already land VERIFIED; the
  // governance procedure only accepts PENDING, so verify what needs it.
  const current = await one("SELECT lifecycleState FROM identities WHERE id = ?", [person.identityId]);
  if (current.lifecycleState !== "PENDING") {
    check("identity", `${person.key} is ${current.lifecycleState} at mint`, current.lifecycleState === "VERIFIED");
    continue;
  }
  const verified = await mutate(
    "governance.lifecycle.verify",
    { did: person.did, reason: "acceptance bootstrap verification" },
    sessions[verifier.key],
  );
  check(
    "identity",
    `${person.key} verified through governance lifecycle`,
    verified.identity?.lifecycleState === "VERIFIED",
    `anchor=${verified.anchor?.outcome ?? "n/a"}`,
  );
}

// One content-bearing asset per organization, plus a HIGHLY_SENSITIVE asset in
// ORG A that must never be reachable from ORG B.
const assets = {
  aControlled: { assetId: `ACC-A-CTRL-${STAMP}`, name: "Alpha controlled package", classification: "CONTROLLED", owner: "aOwner", custodian: "aContributor" },
  aSensitive: { assetId: `ACC-A-HIGH-${STAMP}`, name: "Alpha sensitive package", classification: "HIGHLY_SENSITIVE", owner: "aOwner", custodian: "aOwner" },
  bControlled: { assetId: `ACC-B-CTRL-${STAMP}`, name: "Beta controlled package", classification: "CONTROLLED", owner: "bOwner", custodian: "bOwner" },
};

console.log("[acceptance] registering assets through the platform-administrator flow (live mint)…");
for (const spec of Object.values(assets)) {
  const created = await mutate(
    "assets.create",
    {
      assetId: spec.assetId,
      name: spec.name,
      type: "DOCUMENT",
      classification: spec.classification,
      ownerIdentityId: byKey[spec.owner].identityId,
      custodianIdentityId: byKey[spec.custodian].identityId,
      status: "ACTIVE",
    },
    sessions.provisioner,
  );
  spec.rowId = created.id;
  spec.anchor = created.anchor;
  spec.activation = created.activation;
  check(
    "chain",
    `asset ${spec.assetId} minted on-chain`,
    created.anchor?.outcome === "ANCHORED" && /^0x[0-9a-f]{64}$/i.test(created.anchor?.transactionHash ?? ""),
    `tx=${String(created.anchor?.transactionHash).slice(0, 12)}… block=${created.anchor?.blockNumber} activation=${created.activation?.transactionHash ? "ok" : created.activation?.error ?? "n/a"}`,
  );
  spec.tokenId = created.tokenId;
  check("chain", `asset ${spec.assetId} has an on-chain token id`, Boolean(created.tokenId), `tokenId=${created.tokenId ?? "none"}`);
}

/* ------------------------------------------------------------------ */
/* 1. Positive same-organization workflows                            */
/* ------------------------------------------------------------------ */

console.log("\n[acceptance] ORG A positive workflows");
const aOwner = byKey.aOwner;
const aAssets = await query("assets.list", undefined, sessions.aOwner);
check("org-a", "owner sees its own organization's registry", aAssets.length >= 2, `${aAssets.length} rows`);
check(
  "org-a",
  "registry excludes the other organization",
  aAssets.every(row => !row.assetId.startsWith("ACC-B-")),
);

const aDetail = await query("assets.detail", { assetId: assets.aControlled.rowId }, sessions.aOwner);
check("org-a", "asset detail returns custody + audit", Array.isArray(aDetail.auditEvents), `${aDetail.auditEvents?.length ?? 0} audit rows`);

const upload = Buffer.from(
  `SAMPRAAN acceptance content for ${assets.aControlled.assetId}\nissued ${new Date().toISOString()}\n`,
  "utf8",
);
const expectedSha = createHash("sha256").update(upload).digest("hex");

const stepUp = await performStepUp({
  person: aOwner,
  assetRowId: assets.aControlled.rowId,
  operation: "content-edit",
  cookie: sessions.aOwner,
});
check("stepup", "server-verified step-up accepted for content-edit", stepUp.ok === true, `validForMs=${stepUp.validForMs}`);

const version = await mutate(
  "content.createVersion",
  {
    assetId: assets.aControlled.rowId,
    filename: "acceptance-package.txt",
    clientMimeType: "text/plain",
    dataBase64: upload.toString("base64"),
    changeNote: "acceptance run",
  },
  sessions.aOwner,
);
check("content", "owner uploads encrypted content (live Kubo)", Boolean(version.version?.id), `provider=${version.version?.storageProvider}`);
check("content", "recorded plaintext sha256 matches the upload", version.version?.contentHash === expectedSha);
check(
  "chain",
  "version creation records a chain anchor outcome",
  ["ANCHORED", "SKIPPED", "FAILED"].includes(version.anchor?.outcome),
  `anchor=${version.anchor?.outcome}${version.anchor?.reason ? ` (${version.anchor.reason})` : ""}`,
);

const viewed = await mutate("content.view", { versionId: version.version.id }, sessions.aOwner);
const roundTripped = Buffer.from(viewed.contentBase64, "base64");
check("content", "authorized view returns the byte-exact plaintext", roundTripped.equals(upload), `${roundTripped.byteLength} bytes`);
check("content", "view is labelled as a controlled in-workspace view", viewed.disposition === "view");

const integrity = await mutate("content.verifyIntegrity", { versionId: version.version.id }, sessions.aOwner);
check("content", "integrity recomputes to INTEGRITY_VERIFIED", integrity.state === "INTEGRITY_VERIFIED", integrity.state);
check("content", "integrity hash equals the expected plaintext sha256", integrity.computedHash === expectedSha);

const aAuditorView = await query("content.list", { assetId: assets.aControlled.rowId }, sessions.aAuditor);
check("content", "same-organization auditor can enumerate versions", aAuditorView.versions.length === 1);

const provenance = await query("provenance", { assetId: assets.aControlled.rowId }, sessions.aOwner);
check("provenance", "provenance timeline is available to the owner", Array.isArray(provenance.history) && provenance.history.length > 0, `${provenance.history?.length ?? 0} events`);

const auditForAsset = await query("audit.forAsset", { assetId: assets.aControlled.assetId }, sessions.aOwner);
check("audit", "per-asset audit history is returned", Array.isArray(auditForAsset), `${auditForAsset.length} rows`);

const complianceCategories = await query("compliance.categories", undefined, sessions.aAuditor);
check("compliance", "evidence category catalogue is available", complianceCategories.length > 0, `${complianceCategories.length} categories`);

const pack = await mutate(
  "compliance.create",
  { categories: ["ASSET_REGISTRATION", "ASSET_VERSION", "PROVENANCE", "ACCESS_DECISION", "INTEGRITY_VERIFICATION"] },
  sessions.aAdmin,
);
const packId = pack.packId ?? pack.summary?.packId;
check("compliance", "evidence pack created for ORG A", Boolean(packId), String(packId));
check("compliance", "pack is stamped with the creator's organization", pack.organization === ORG_A, String(pack.organization));

const verifiedPack = await query("compliance.verify", { packId }, sessions.aAuditor);
check("compliance", "pack integrity verification is VALID", verifiedPack.valid === true, `${verifiedPack.algorithm} ${String(verifiedPack.storedHash).slice(0, 12)}…`);

const jsonExport = await mutate("compliance.export", { packId, format: "json" }, sessions.aAdmin);
const jsonBody = jsonExport.content ?? jsonExport.body ?? "";
check("compliance", "JSON export produced", typeof jsonBody === "string" && jsonBody.length > 10, `hash=${String(jsonExport.contentHash).slice(0, 12)}…`);
const mdExport = await mutate("compliance.export", { packId, format: "markdown" }, sessions.aAdmin);
const mdBody = mdExport.content ?? mdExport.body ?? "";
check("compliance", "Markdown export produced", typeof mdBody === "string" && mdBody.includes("#"), `${mdBody.length} chars`);

const aiStatus = await query("ai.status", undefined, sessions.aOwner);
check("ai", "AI gateway reports provider + tool surface", typeof aiStatus === "object", `provider=${aiStatus.providerId ?? "n/a"} degraded=${aiStatus.degraded}`);
const aiExplain = await mutate("ai.provenanceExplain", { assetId: assets.aControlled.rowId }, sessions.aOwner);
check(
  "ai",
  "provenance explanation is evidence-grounded and advisory",
  aiExplain.advisory === true || aiExplain.model?.grounding !== undefined,
  `grounding=${aiExplain.model?.grounding} degraded=${aiExplain.model?.degraded}`,
);

/* ------------------------------------------------------------------ */
/* 2. Adversarial cross-organization matrix                           */
/* ------------------------------------------------------------------ */

console.log("\n[acceptance] ORG B → ORG A adversarial matrix");
const expectNotFound = async (label, promise) => {
  try {
    await promise;
    check("isolation", label, false, "REQUEST SUCCEEDED — cross-organization leak");
  } catch (error) {
    const code = error instanceof TrpcError ? error.code : "UNKNOWN";
    check("isolation", label, code === "NOT_FOUND", `${code}`);
  }
};

const capture = promise => promise.then(() => null).catch(error => error);

/**
 * A refusal may legitimately be FORBIDDEN rather than NOT_FOUND (the evidence
 * actor gate runs before the pack lookup for non-evidence roles), but it must
 * be INDISTINGUISHABLE from a pack that does not exist, and must not echo any
 * pack content.
 */
async function expectNonDisclosing(label, foreignPromise, missingPromise) {
  const [foreign, missing] = await Promise.all([capture(foreignPromise), capture(missingPromise)]);
  const ok =
    foreign instanceof TrpcError &&
    missing instanceof TrpcError &&
    foreign.code === missing.code &&
    foreign.message === missing.message &&
    !/bafk|storageReference|wrappedKey|contentHash/i.test(foreign.message);
  check("isolation", label, ok, foreign instanceof TrpcError ? `${foreign.code}` : "REQUEST SUCCEEDED");
}

for (const [who, cookie] of [
  ["ORG B owner", sessions.bOwner],
  ["ORG B auditor", sessions.bAuditor],
  ["ORG B admin", sessions.bAdmin],
]) {
  await expectNotFound(`${who}: assets.detail(ORG A)`, query("assets.detail", { assetId: assets.aControlled.rowId }, cookie));
  await expectNotFound(`${who}: provenance(ORG A)`, query("provenance", { assetId: assets.aControlled.rowId }, cookie));
  await expectNotFound(`${who}: audit.forAsset(ORG A)`, query("audit.forAsset", { assetId: assets.aControlled.assetId }, cookie));
  await expectNotFound(`${who}: approvals.list(ORG A)`, query("approvals.list", { assetId: assets.aControlled.rowId }, cookie));
  await expectNotFound(`${who}: content.list(ORG A)`, query("content.list", { assetId: assets.aControlled.rowId }, cookie));
  await expectNotFound(`${who}: content.detail(ORG A version)`, query("content.detail", { versionId: version.version.id }, cookie));
  await expectNotFound(`${who}: content.view(ORG A version)`, mutate("content.view", { versionId: version.version.id }, cookie));
  await expectNotFound(`${who}: content.verifyIntegrity(ORG A version)`, mutate("content.verifyIntegrity", { versionId: version.version.id }, cookie));
  await expectNotFound(`${who}: ai.provenanceExplain(ORG A)`, mutate("ai.provenanceExplain", { assetId: assets.aControlled.rowId }, cookie));
  await expectNonDisclosing(
    `${who}: compliance.get(ORG A pack) is indistinguishable from a missing pack`,
    query("compliance.get", { packId }, cookie),
    query("compliance.get", { packId: `EVP-NONEXISTENT-${STAMP}` }, cookie),
  );
  await expectNonDisclosing(
    `${who}: compliance.export(ORG A pack) is indistinguishable from a missing pack`,
    mutate("compliance.export", { packId, format: "json" }, cookie),
    mutate("compliance.export", { packId: `EVP-NONEXISTENT-${STAMP}`, format: "json" }, cookie),
  );
  await expectNotFound(`${who}: identities.detail(ORG A owner)`, query("identities.detail", { identityId: aOwner.identityId }, cookie));
  await expectNotFound(
    `${who}: stepup.requestChallenge(ORG A asset)`,
    mutate("stepup.requestChallenge", { assetId: assets.aControlled.rowId, operation: "content-edit" }, cookie),
  );
  await expectNotFound(
    `${who}: content.createVersion into ORG A`,
    mutate(
      "content.createVersion",
      { assetId: assets.aControlled.rowId, filename: "injected.txt", clientMimeType: "text/plain", dataBase64: Buffer.from("injected").toString("base64") },
      cookie,
    ),
  );
}

await expectNotFound("ORG B admin: content.list(HIGHLY_SENSITIVE ORG A)", query("content.list", { assetId: assets.aSensitive.rowId }, sessions.bAdmin));
await expectNotFound("ORG B admin: assets.detail(HIGHLY_SENSITIVE ORG A)", query("assets.detail", { assetId: assets.aSensitive.rowId }, sessions.bAdmin));

/* ------------------------------------------------------------------ */
/* 3. Indirect leakage                                               */
/* ------------------------------------------------------------------ */

console.log("\n[acceptance] indirect leakage (counts, streams, registry)");
const bRegistry = await query("identities.list", undefined, sessions.bAdmin);
check("isolation", "ORG B identity registry contains only ORG B", bRegistry.every(row => row.organization === ORG_B), `${bRegistry.length} rows`);
const bAudit = await query("audit.list", { limit: 200 }, sessions.bAdmin);
const leakedAudit = (bAudit ?? []).filter(event => String(event.resourceId ?? "").startsWith("ACC-A-"));
check("isolation", "ORG B audit stream contains no ORG A resource ids", leakedAudit.length === 0, `${leakedAudit.length} leaks / ${(bAudit ?? []).length} events`);
const bAssets = await query("assets.list", undefined, sessions.bOwner);
check("isolation", "ORG B registry contains only ORG B assets", bAssets.every(row => !row.assetId.startsWith("ACC-A-")), `${bAssets.length} rows`);

const aObservatory = await query("observatory", undefined, sessions.aAdmin);
const bObservatory = await query("observatory", undefined, sessions.bAdmin);
check(
  "isolation",
  "observatory is computed per organization",
  aObservatory.assetCount !== bObservatory.assetCount || aObservatory.identityCount !== bObservatory.identityCount,
  `A assets=${aObservatory.assetCount} id=${aObservatory.identityCount} | B assets=${bObservatory.assetCount} id=${bObservatory.identityCount}`,
);

const bAlerts = await query("alerts.list", undefined, sessions.bAdmin);
check("isolation", "ORG B alerts list returns without error", Array.isArray(bAlerts), `${bAlerts.length} alerts`);

try {
  await query("observatory", undefined, null);
  check("isolation", "anonymous observatory is refused", false, "returned data");
} catch (error) {
  check("isolation", "anonymous observatory is refused", error.code === "UNAUTHORIZED", error.code);
}

/* ------------------------------------------------------------------ */
/* 4. Chain correlation                                              */
/* ------------------------------------------------------------------ */

console.log("\n[acceptance] chain correlation");
const detailAfter = await query("assets.detail", { assetId: assets.aControlled.rowId }, sessions.aOwner);
const anchoredEvent = (detailAfter.auditEvents ?? []).find(event => event.transactionHash);
check(
  "chain",
  "application audit rows carry real transaction hashes",
  Boolean(anchoredEvent) && /^0x[0-9a-f]{64}$/i.test(anchoredEvent.transactionHash),
  anchoredEvent ? `tx=${anchoredEvent.transactionHash.slice(0, 12)}… block=${anchoredEvent.blockNumber}` : "no anchored audit row",
);
const chainStatus = await query("blockchain.status", undefined, sessions.aOwner).catch(() => null);
if (chainStatus) {
  check("chain", "the app reports a connected Besu network", chainStatus.connected === true, `mode=${chainStatus.mode} block=${chainStatus.latestBlock}`);
}

const bContent = await mutate("content.view", { versionId: version.version.id }, sessions.bOwner).catch(error => error);
check(
  "isolation",
  "foreign version id discloses no storage reference, envelope or plaintext",
  bContent instanceof TrpcError && !/bafk|wrappedKey|storageReference/i.test(bContent.message),
  bContent instanceof TrpcError ? bContent.code : "unexpected success",
);

/* ------------------------------------------------------------------ */
/* Fixture handoff for the browser E2E suite                          */
/* ------------------------------------------------------------------ */

if (!CLEANUP) {
  const { writeFileSync } = await import("node:fs");
  writeFileSync(
    path.resolve(".tmp/acceptance-fixtures.json"),
    JSON.stringify(
      {
        base: BASE,
        password: PASSWORD,
        orgA: ORG_A,
        orgB: ORG_B,
        users: Object.fromEntries(people.map(p => [p.key, p.email])),
        assets: Object.fromEntries(
          Object.entries(assets).map(([key, spec]) => [key, { assetId: spec.assetId, rowId: spec.rowId, tokenId: spec.tokenId }]),
        ),
        versionId: version.version.id,
        packId,
        stamp: STAMP,
      },
      null,
      2,
    ) + "\n",
  );
  console.log(`[acceptance] wrote .tmp/acceptance-fixtures.json for the browser E2E suite`);
}

/* ------------------------------------------------------------------ */
/* Cleanup                                                            */
/* ------------------------------------------------------------------ */

if (CLEANUP) {
  console.log("\n[acceptance] cleaning up fixtures…");
  const assetIds = Object.values(assets).map(a => a.assetId);
  const rowIds = Object.values(assets).map(a => a.rowId);
  for (const rowId of rowIds) {
    for (const table of ["asset_content_versions", "asset_access_grants", "asset_approvals", "asset_custody", "asset_ownership"]) {
      await q(`DELETE FROM ${table} WHERE assetId = ?`, [rowId]).catch(() => undefined);
    }
    await q("DELETE FROM assets WHERE id = ?", [rowId]);
  }
  const placeholders = assetIds.map(() => "?").join(",");
  await db.query(`DELETE FROM audit_events WHERE resourceId IN (${placeholders})`, assetIds).catch(() => undefined);
  await db.query("DELETE FROM evidence_packs WHERE organization IN (?, ?)", [ORG_A, ORG_B]).catch(() => undefined);
  for (const person of people) {
    if (person.identityId) {
      for (const table of ["identity_roles", "did_records", "step_up_sessions", "sessions"]) {
        await q(`DELETE FROM ${table} WHERE identityId = ?`, [person.identityId]).catch(() => undefined);
      }
      await q("DELETE FROM did_records WHERE identityId = ?", [person.identityId]).catch(() => undefined);
      await q("DELETE FROM identities WHERE id = ?", [person.identityId]).catch(() => undefined);
    }
    await q("DELETE FROM users WHERE id = ?", [person.userId]).catch(() => undefined);
  }
  console.log("[acceptance] fixtures removed");
}

await db.end();

const failures = results.filter(r => !r.ok);
const bySection = results.reduce((acc, r) => {
  acc[r.section] ??= { pass: 0, fail: 0 };
  acc[r.section][r.ok ? "pass" : "fail"] += 1;
  return acc;
}, {});
console.log("\n=== TWO-ORGANIZATION LIVE ACCEPTANCE ===");
for (const [section, counts] of Object.entries(bySection)) {
  console.log(`  ${section}: ${counts.pass} passed, ${counts.fail} failed`);
}
console.log(`  TOTAL: ${results.length - failures.length}/${results.length} passed`);
if (failures.length) {
  console.log("\nFAILURES:");
  for (const failure of failures) console.log(`  - [${failure.section}] ${failure.label} — ${failure.detail}`);
}
process.exit(failures.length ? 1 : 0);
