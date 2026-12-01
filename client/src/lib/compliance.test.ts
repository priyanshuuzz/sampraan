/**
 * Compliance evidence UI helpers.
 *
 * These run in the existing node-environment vitest setup: the helpers are
 * DOM-free by design, so no jsdom or component-testing dependency was added.
 * Component rendering is verified in the browser instead — see the release
 * readiness report for the routes exercised.
 */
import { describe, expect, it } from "vitest";
import {
  advisoryHeading, countsSummary, dayToIso, declaresNoChainVerification, exportFilename,
  formatIso, gapSummary, verificationLabel, verificationTone,
  type AdvisoryNarrative, type PackContents,
} from "./compliance";

const counts = { items: 7, anchored: 3, recorded: 4, assets: 2, unavailableCategories: 1 };
const contents = { unavailable: [] } as unknown as Pick<PackContents, "unavailable">;

describe("verification vocabulary", () => {
  it("never renders a recorded chain receipt as verified", () => {
    expect(verificationLabel("ANCHORED")).toBe("ANCHORED");
    expect(verificationLabel("RECORDED")).toBe("RECORDED");
    expect(verificationTone("ANCHORED")).toBe("mint");
    expect(verificationTone("RECORDED")).toBe("amber");
    // The UI must not have a "VERIFIED" item label at all.
    const labels = (["ANCHORED", "RECORDED", "UNAVAILABLE", "AI_INTERPRETATION"] as const).map(verificationLabel);
    expect(labels).not.toContain("VERIFIED");
  });

  it("surfaces the pack's own no-chain-verification declaration", () => {
    expect(
      declaresNoChainVerification({ chainVerification: { performed: false, method: "RECORDED_RECEIPT_ONLY", note: "n" } }),
    ).toBe(true);
  });
});

describe("pack summaries", () => {
  it("summarises counts without implying verification", () => {
    const summary = countsSummary(counts);
    expect(summary).toBe("7 items · 3 anchored · 4 recorded · 1 gaps");
    expect(summary).not.toContain("verified");
  });

  it("names every unavailable category and frames it as a gap", () => {
    expect(gapSummary(contents)).toBe("Every selected category returned at least one record.");
    expect(
      gapSummary({
        unavailable: [
          { category: "APPROVAL", status: "UNAVAILABLE", reason: "none" },
          { category: "CUSTODY", status: "UNAVAILABLE", reason: "none" },
        ],
      }),
    ).toBe("No records found for: approval, custody. Listed as gaps, never as evidence.");
  });

  it("formats missing timestamps as an explicit dash", () => {
    expect(formatIso(null)).toBe("—");
    expect(formatIso("not-a-date")).toBe("—");
    expect(formatIso("2026-11-28T12:00:00.000Z")).not.toBe("—");
  });
});

describe("export filenames", () => {
  it("uses the pack id and the correct extension", () => {
    expect(exportFilename("EVP-ABC123DEF456-9F2A", "json")).toBe("EVP-ABC123DEF456-9F2A.json");
    expect(exportFilename("EVP-ABC123DEF456-9F2A", "markdown")).toBe("EVP-ABC123DEF456-9F2A.md");
  });

  it("sanitises path separators so a download cannot escape its name", () => {
    const traversal = exportFilename("../../etc/passwd", "json");
    expect(traversal).not.toContain("/");
    expect(traversal).not.toContain("..");
    expect(traversal).toBe("etc-passwd.json");
    expect(exportFilename("a b/c", "markdown")).toBe("a-b-c.md");
    expect(exportFilename("", "json")).toBe("evidence-pack.json");
  });
});

describe("date scope", () => {
  it("converts a day input to the inclusive ISO instant", () => {
    expect(dayToIso("2026-11-01", "start")).toBe("2026-11-01T00:00:00.000Z");
    expect(dayToIso("2026-11-30", "end")).toBe("2026-11-30T23:59:59.999Z");
  });

  it("rejects malformed and empty day inputs instead of sending them", () => {
    expect(dayToIso("", "start")).toBeUndefined();
    expect(dayToIso("11/01/2026", "start")).toBeUndefined();
    expect(dayToIso("2026-13-45", "start")).toBeUndefined();
  });
});

describe("advisory labelling", () => {
  const base: AdvisoryNarrative = {
    advisory: true,
    text: "text",
    deterministic: true,
    providerId: "deterministic",
    model: "none",
    degraded: true,
    grounding: "not_attempted",
    latencyMs: 0,
    note: "advisory",
  };

  it("marks every narrative as not evidence", () => {
    expect(advisoryHeading(base)).toContain("NOT EVIDENCE");
    expect(advisoryHeading({ ...base, deterministic: false, degraded: false })).toContain("MODEL INTERPRETATION");
    expect(advisoryHeading({ ...base, deterministic: false, degraded: true })).toContain("DEGRADED PROVIDER");
  });
});
