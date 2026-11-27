/**
 * Brief builder tests.
 *
 * The brief must be honest: an EXTRACTIVE, cited, clearly-unapproved draft that
 * never claims an LLM produced it and never asserts a finding without a source.
 */
import { describe, expect, it } from "vitest";
import { BRIEF_GENERATOR, buildExtractiveBrief, computeBriefHash } from "./brief";

const source = (label: string, domain: string, text: string, publishedDate: string | null = "2024-04-01") => ({
  label,
  title: `${domain} reference`,
  domain,
  url: `https://${domain}/reference`,
  publishedDate,
  retrievedAt: new Date("2026-01-02T03:04:05.000Z"),
  contentHash: "a".repeat(64),
  text,
});

const longText =
  "The IEC 61800 series specifies adjustable speed electrical power drive systems for industrial use. " +
  "Motor controller designs must document electromagnetic compatibility limits and thermal derating. " +
  "Installers are required to verify protective earthing before commissioning any drive equipment.";

describe("buildExtractiveBrief", () => {
  it("labels itself as an unapproved extractive draft with no LLM", () => {
    const brief = buildExtractiveBrief({
      assetKey: "BEL-FW-2026-014",
      assetName: null,
      question: "Which IEC standards apply to industrial motor controller design?",
      sources: [source("S1", "iec.ch", longText), source("S2", "example.org", longText)],
      generatedAt: "2026-01-02T03:04:05.000Z",
    });

    expect(brief.generator).toBe(BRIEF_GENERATOR);
    expect(brief.content).toContain("DRAFT");
    expect(brief.content).toContain("NOT been approved");
    expect(brief.content).toContain("No generative model was used");
    expect(brief.content).not.toMatch(/LLM generated|AI-generated summary:/i);
    expect(brief.content).toContain("[S1]");
    expect(brief.content).toContain("[S2]");
    expect(brief.content).toContain("https://iec.ch/reference");
    expect(brief.briefHash).toMatch(/^[0-9a-f]{64}$/);
  });

  it("cites the exact source set and is deterministic", () => {
    const input = {
      assetKey: "BEL-FW-2026-014",
      assetName: null,
      question: "Which IEC standards apply to industrial motor controller design?",
      sources: [source("S1", "iec.ch", longText)],
      generatedAt: "2026-01-02T03:04:05.000Z",
    };
    const first = buildExtractiveBrief(input);
    const second = buildExtractiveBrief(input);
    expect(first.content).toBe(second.content);
    expect(first.briefHash).toBe(second.briefHash);
    expect(first.sourceReferences).toEqual([
      {
        label: "S1",
        title: "iec.ch reference",
        domain: "iec.ch",
        url: "https://iec.ch/reference",
        publishedDate: "2024-04-01",
        retrievedAt: "2026-01-02T03:04:05.000Z",
        contentHash: "a".repeat(64),
      },
    ]);
  });

  it("flags missing cross-source corroboration instead of implying agreement", () => {
    const single = buildExtractiveBrief({
      assetKey: "A",
      assetName: null,
      question: "Which IEC standards apply to industrial motor controller design?",
      sources: [source("S1", "iec.ch", longText)],
      generatedAt: "2026-01-02T03:04:05.000Z",
    });
    expect(single.content).toContain("NO INDEPENDENT CORROBORATION");
    expect(single.content).toContain("UNVERIFIED");
  });

  it("degrades truthfully when no source could be retrieved", () => {
    const empty = buildExtractiveBrief({
      assetKey: "A",
      assetName: null,
      question: "Which IEC standards apply to industrial motor controller design?",
      sources: [],
      generatedAt: "2026-01-02T03:04:05.000Z",
    });
    expect(empty.content).toContain("No public sources were retrieved");
    expect(empty.content).toContain("(none retrieved)");
    expect(empty.sourceReferences).toEqual([]);
  });

  it("changing content changes the hash (revisions are distinguishable)", () => {
    const references = buildExtractiveBrief({
      assetKey: "A",
      assetName: null,
      question: "Which IEC standards apply?",
      sources: [source("S1", "iec.ch", longText)],
      generatedAt: "2026-01-02T03:04:05.000Z",
    }).sourceReferences;
    const edited = computeBriefHash("edited body", references);
    const original = computeBriefHash("original body", references);
    expect(edited).not.toBe(original);
  });
});
