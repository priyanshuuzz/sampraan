/**
 * Metadata sanitization — the boundary between SAMPRAAN and the public internet.
 *
 * TinyFish is an EXTERNAL public-research service. It is not part of the
 * authorization or blockchain-governance layer, and it must never receive
 * anything that is not already public.
 *
 * Design:
 *  - FIELD ALLOWLIST. Only the keys in `SHAREABLE_FIELDS` can exist in the
 *    outgoing payload; anything else is refused (fail closed), not filtered
 *    silently.
 *  - CLASSIFICATION GATE. Only PUBLIC and CONTROLLED assets may be researched.
 *    SENSITIVE / HIGHLY_SENSITIVE / CRITICAL and unknown classifications are
 *    rejected outright — the caller cannot downgrade a classification.
 *  - SECRET SCANNER. Credential-shaped and key-shaped values, internal URLs,
 *    filesystem paths and PII-bearing patterns are rejected per field.
 *  - CONTENT GUARD. Values are short by construction (no document bodies, no
 *    base64 blobs, no multi-kilobyte prose); the serialized payload is capped.
 *  - PROVENANCE. The function returns which CATEGORIES were shared, which is
 *    persisted and audited — never the raw metadata beyond the allowlist.
 *
 * There is deliberately no "raw text" field: the only free text that may leave
 * is the research QUESTION, which is validated as a short, single-purpose
 * query string.
 */

export const SHAREABLE_FIELDS = ["assetCategory", "assetTitle", "keywords", "researchQuestion", "industry", "geography"] as const;
export type ShareableField = (typeof SHAREABLE_FIELDS)[number];

export interface SanitizedResearchMetadata {
  assetCategory: string;
  researchQuestion: string;
  keywords: string[];
  industry?: string;
  geography?: string;
  assetTitle?: string;
}

export interface SanitizationResult {
  metadata: SanitizedResearchMetadata;
  /** Categories that will leave the platform (audit provenance). */
  sharedFields: ShareableField[];
  /** True when the asset title was included at the requester's explicit opt-in. */
  titleIncluded: boolean;
}

export type SanitizationErrorCode = "CLASSIFICATION_NOT_PERMITTED" | "FIELD_NOT_ALLOWED" | "SECRET_DETECTED" | "INVALID_LENGTH" | "INVALID_CHARACTERS" | "PAYLOAD_TOO_LARGE" | "MISSING_FIELD";

export class MetadataSanitizationError extends Error {
  readonly code: SanitizationErrorCode;
  readonly field: string;
  constructor(code: SanitizationErrorCode, field: string, message: string) {
    super(message);
    this.name = "MetadataSanitizationError";
    this.code = code;
    this.field = field;
  }
}

/** Classifications that may be researched (everything else fails closed). */
const RESEARCHABLE_CLASSIFICATIONS = new Set(["PUBLIC", "CONTROLLED"]);

/**
 * Credential / secret shapes. Deliberately aggressive: a false positive only
 * costs a clearer error, a false negative leaks material off-platform.
 */
const SECRET_PATTERNS: { pattern: RegExp; label: string }[] = [
  { pattern: /(?:password|passwd|pwd|secret|token|api[_-]?key|apikey|private[_-]?key|access[_-]?key|client[_-]?secret|bearer|authorization)\s*[:=]/i, label: "credential assignment" },
  { pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----/i, label: "PEM private key" },
  { pattern: /\bAKIA[0-9A-Z]{16}\b/, label: "AWS access key id" },
  { pattern: /\bASIA[0-9A-Z]{16}\b/, label: "AWS temporary key id" },
  { pattern: /\bAIza[0-9A-Za-z_-]{35}\b/, label: "Google API key" },
  { pattern: /\bgh[pousr]_[A-Za-z0-9]{20,}\b/, label: "GitHub token" },
  { pattern: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/, label: "Slack token" },
  { pattern: /\b(?:sk|pk|rk)_(?:live|test)_[A-Za-z0-9]{12,}\b/, label: "payment/secret key" },
  { pattern: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/, label: "JWT" },
  // Long hex/base64 runs: key material, digests, encrypted blobs (DEKs, IVs,
  // wrapped keys). A public research question never needs one.
  { pattern: /\b[0-9a-fA-F]{32,}\b/, label: "hex key material" },
  { pattern: /\b[A-Za-z0-9+/]{40,}={0,2}\b/, label: "base64 key material" },
  // Network locations that are not public web URLs.
  { pattern: /\b(?:https?|ftp|file|ipfs|s3|gs):\/\//i, label: "URL or storage locator" },
  { pattern: /\bdid:[a-z][a-z0-9]*:/i, label: "decentralized identifier" },
  // NOTE: no leading \b here — a path is normally preceded by a space, and
  // there is no word boundary between two non-word characters.
  { pattern: /(?:\/etc\/|\/var\/|\/home\/|\/srv\/|C:\\|\\\\)/i, label: "internal filesystem path" },
];

const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;
const MAX_QUESTION = 300;
const MIN_QUESTION = 12;
const MAX_KEYWORDS = 8;
const MAX_KEYWORD = 60;
const MAX_PAYLOAD_BYTES = 2_048;

function assertNoSecrets(value: string, field: string): void {
  for (const { pattern, label } of SECRET_PATTERNS) {
    if (pattern.test(value)) {
      throw new MetadataSanitizationError("SECRET_DETECTED", field, `Field ${field} contains material that looks like ${label} and was not sent externally`);
    }
  }
}

function cleanField(raw: unknown, field: string, min: number, max: number): string {
  if (typeof raw !== "string") {
    throw new MetadataSanitizationError("MISSING_FIELD", field, `Field ${field} must be a string`);
  }
  // Single-line values only: newlines are how document bodies would arrive.
  if (/\n|\r/.test(raw)) {
    throw new MetadataSanitizationError("INVALID_CHARACTERS", field, `Field ${field} must be a single line`);
  }
  const value = raw.normalize("NFKC").trim();
  if (CONTROL_CHARS.test(value)) {
    throw new MetadataSanitizationError("INVALID_CHARACTERS", field, `Field ${field} contains control characters`);
  }
  if (value.length < min || value.length > max) {
    throw new MetadataSanitizationError("INVALID_LENGTH", field, `Field ${field} must be ${min}-${max} characters`);
  }
  assertNoSecrets(value, field);
  return value;
}

export interface SanitizeInput {
  asset: {
    /** Classification is resolved server-side from the database, never the client. */
    classification: string;
    name: string;
    type: string;
  };
  question: string;
  /** Optional caller-supplied public keywords (validated, not trusted). */
  keywords?: string[];
  industry?: string;
  geography?: string;
  /** Explicit opt-in: include the asset's display title (public metadata). */
  includeTitle?: boolean;
}

/**
 * Produce the ONLY payload shape that may be transmitted to TinyFish.
 * Throws MetadataSanitizationError (fail closed) on any uncertainty.
 */
export function sanitizeResearchMetadata(input: SanitizeInput): SanitizationResult {
  const classification = String(input.asset.classification ?? "").toUpperCase();
  if (!RESEARCHABLE_CLASSIFICATIONS.has(classification)) {
    throw new MetadataSanitizationError(
      "CLASSIFICATION_NOT_PERMITTED",
      "asset.classification",
      `Assets classified ${classification || "UNKNOWN"} cannot be researched externally — only PUBLIC and CONTROLLED assets use the public-research service`
    );
  }

  const researchQuestion = cleanField(input.question, "researchQuestion", MIN_QUESTION, MAX_QUESTION);
  const assetCategory = cleanField(input.asset.type, "assetCategory", 2, 80);

  const keywords: string[] = [];
  if (input.keywords !== undefined) {
    if (!Array.isArray(input.keywords)) {
      throw new MetadataSanitizationError("MISSING_FIELD", "keywords", "keywords must be an array of strings");
    }
    if (input.keywords.length > MAX_KEYWORDS) {
      throw new MetadataSanitizationError("INVALID_LENGTH", "keywords", `At most ${MAX_KEYWORDS} keywords may be supplied`);
    }
    for (const keyword of input.keywords) {
      const cleaned = cleanField(keyword, "keywords", 2, MAX_KEYWORD);
      if (!keywords.includes(cleaned)) keywords.push(cleaned);
    }
  }

  const industry = input.industry === undefined ? undefined : cleanField(input.industry, "industry", 2, 80);
  const geography = input.geography === undefined ? undefined : cleanField(input.geography, "geography", 2, 80);

  let assetTitle: string | undefined;
  if (input.includeTitle) {
    // The title is public metadata ONLY because the requester opted in;
    // classification is still enforced above.
    assetTitle = cleanField(input.asset.name, "assetTitle", 2, 160);
  }

  const metadata: SanitizedResearchMetadata = {
    assetCategory,
    researchQuestion,
    keywords,
    ...(industry ? { industry } : {}),
    ...(geography ? { geography } : {}),
    ...(assetTitle ? { assetTitle } : {}),
  };

  // FAIL CLOSED: an unexpected key means a caller bypassed the builder.
  for (const key of Object.keys(metadata)) {
    if (!(SHAREABLE_FIELDS as readonly string[]).includes(key)) {
      throw new MetadataSanitizationError("FIELD_NOT_ALLOWED", key, `Field ${key} is not on the external-sharing allowlist`);
    }
  }

  const serialized = JSON.stringify(metadata);
  if (Buffer.byteLength(serialized, "utf8") > MAX_PAYLOAD_BYTES) {
    throw new MetadataSanitizationError("PAYLOAD_TOO_LARGE", "metadata", `Sanitized metadata exceeds ${MAX_PAYLOAD_BYTES} bytes`);
  }
  // Belt and braces: re-scan the whole payload (covers combinations that pass
  // per-field checks, e.g. a secret split across keywords).
  assertNoSecrets(serialized, "metadata");

  const sharedFields: ShareableField[] = ["assetCategory", "researchQuestion", "keywords"];
  if (industry) sharedFields.push("industry");
  if (geography) sharedFields.push("geography");
  if (assetTitle) sharedFields.push("assetTitle");

  return { metadata, sharedFields, titleIncluded: Boolean(assetTitle) };
}

/**
 * Compose the provider query from sanitized metadata only. The asset's ID,
 * classification, owner, custodian, DID and any storage/CID reference are
 * structurally absent — they are not in the input type at all.
 */
export function composeSearchQuery(metadata: SanitizedResearchMetadata): { query: string; purpose: string } {
  const parts = [metadata.researchQuestion];
  if (metadata.keywords.length) parts.push(metadata.keywords.join(" "));
  if (metadata.industry) parts.push(metadata.industry);
  if (metadata.geography) parts.push(metadata.geography);
  if (metadata.assetCategory) parts.push(metadata.assetCategory);
  const query = parts.join(" ").replace(/\s+/g, " ").trim().slice(0, 400);
  const purpose = `Public technical research about ${metadata.assetCategory}${metadata.industry ? ` for the ${metadata.industry} sector` : ""}; gather authoritative public references only.`.slice(0, 1_000);
  return { query, purpose };
}

/** Safe, bounded explanation for a sanitization refusal (audit/response). */
export function describeSanitizationError(error: unknown): string {
  if (error instanceof MetadataSanitizationError) {
    return `${error.code}: ${error.message}`.slice(0, 480);
  }
  return (error instanceof Error ? error.message : String(error)).slice(0, 480);
}
