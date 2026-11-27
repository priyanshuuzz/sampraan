/**
 * Metadata sanitization tests — the confidentiality boundary.
 *
 * Pins: only PUBLIC/CONTROLLED assets are researchable, only allowlisted fields
 * can be produced, credential-shaped and internal values are refused, document
 * bodies/newlines are refused, and the asset's identity (ID, DID, storage
 * reference) can never appear in the outgoing payload because it is not in the
 * input type at all.
 */
import { describe, expect, it } from "vitest";
import { MetadataSanitizationError, SHAREABLE_FIELDS, composeSearchQuery, sanitizeResearchMetadata } from "./sanitization";

const publicAsset = { classification: "PUBLIC", name: "Motor Controller Design Package", type: "FIRMWARE" };

describe("sanitizeResearchMetadata", () => {
  it("produces only allowlisted public metadata", () => {
    const result = sanitizeResearchMetadata({
      asset: publicAsset,
      question: "Which IEC standards apply to industrial motor controller design?",
      keywords: ["IEC 61800", "variable frequency drive"],
      industry: "Industrial automation",
    });

    expect(result.metadata).toEqual({
      assetCategory: "FIRMWARE",
      researchQuestion: "Which IEC standards apply to industrial motor controller design?",
      keywords: ["IEC 61800", "variable frequency drive"],
      industry: "Industrial automation",
    });
    expect(result.sharedFields).toEqual(["assetCategory", "researchQuestion", "keywords", "industry"]);
    for (const key of Object.keys(result.metadata)) {
      expect(SHAREABLE_FIELDS as readonly string[]).toContain(key);
    }
    // The asset title is NOT shared unless explicitly opted in.
    expect(result.metadata).not.toHaveProperty("assetTitle");
    expect(JSON.stringify(result.metadata)).not.toContain("Motor Controller Design Package");
  });

  it("includes the title only on explicit opt-in", () => {
    const result = sanitizeResearchMetadata({
      asset: publicAsset,
      question: "Which IEC standards apply to industrial motor controller design?",
      includeTitle: true,
    });
    expect(result.metadata.assetTitle).toBe("Motor Controller Design Package");
    expect(result.titleIncluded).toBe(true);
  });

  it.each(["SENSITIVE", "HIGHLY_SENSITIVE", "CRITICAL", "INTERNAL", ""])("refuses a %s asset (fail closed)", classification => {
    expect(() =>
      sanitizeResearchMetadata({
        asset: { ...publicAsset, classification },
        question: "Which IEC standards apply to industrial motor controller design?",
      })
    ).toThrow(MetadataSanitizationError);
  });

  it("allows a CONTROLLED asset but still refuses its classification being leaked", () => {
    const result = sanitizeResearchMetadata({
      asset: { ...publicAsset, classification: "CONTROLLED" },
      question: "Which IEC standards apply to industrial motor controller design?",
    });
    expect(JSON.stringify(result.metadata)).not.toContain("CONTROLLED");
  });

  it.each([
    "Please research this with password: hunter2 for the vendor portal",
    "Look up standards using api_key=ABCDEF123456",
    "Find docs at https://internal.corp.example/secret",
    "Reference /etc/passwd for the configuration",
    "Use the key 4f3c2b1a9e8d7c6b5a4938271605f4e3d2c1b0a99887766554433221100ff",
    "Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abcdefghijklmnop",
    "-----BEGIN PRIVATE KEY----- abc",
  ])("refuses credential-shaped input: %s", question => {
    expect(() => sanitizeResearchMetadata({ asset: publicAsset, question })).toThrow(/looks like|SECRET|single line/i);
  });

  it("refuses multi-line values (document-body vector)", () => {
    expect(() =>
      sanitizeResearchMetadata({
        asset: publicAsset,
        question: "Which IEC standards apply?\nFULL DOCUMENT BODY: confidential schematic …",
      })
    ).toThrow(/single line/i);
  });

  it("refuses a keyword that is actually a document dump", () => {
    expect(() =>
      sanitizeResearchMetadata({
        asset: publicAsset,
        question: "Which IEC standards apply to industrial motor controller design?",
        keywords: ["x".repeat(500)],
      })
    ).toThrow(/characters/i);
  });

  it("refuses too many keywords and out-of-bounds questions", () => {
    expect(() =>
      sanitizeResearchMetadata({
        asset: publicAsset,
        question: "Which IEC standards apply to industrial motor controller design?",
        keywords: Array.from({ length: 9 }, (_, i) => `keyword${i}`),
      })
    ).toThrow(/At most 8 keywords/);
    expect(() => sanitizeResearchMetadata({ asset: publicAsset, question: "too short" })).toThrow(/characters/i);
  });

  it("records the shared field categories for audit provenance", () => {
    const result = sanitizeResearchMetadata({
      asset: publicAsset,
      question: "Which IEC standards apply to industrial motor controller design?",
      geography: "IN",
    });
    expect(result.sharedFields).toContain("geography");
    expect(result.sharedFields).not.toContain("assetTitle");
  });
});

describe("composeSearchQuery", () => {
  it("uses only sanitized metadata — never asset identifiers", () => {
    const { metadata } = sanitizeResearchMetadata({
      asset: publicAsset,
      question: "Which IEC standards apply to industrial motor controller design?",
      keywords: ["IEC 61800"],
    });
    const { query, purpose } = composeSearchQuery(metadata);
    expect(query).toContain("IEC standards");
    expect(query).toContain("IEC 61800");
    expect(query).not.toContain("BEL-FW-2026-014");
    expect(query).not.toContain("did:");
    expect(query.length).toBeLessThanOrEqual(400);
    expect(purpose.length).toBeLessThanOrEqual(1_000);
  });
});
