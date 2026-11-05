import { readFileSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { CcssConnector, CCSS_PINNED_SETS } from "./ccss.js";
import { validateCanonicalDraft } from "../normalize/gates.js";
import { testContext, VERIFIED_CCSS } from "../__tests__/helpers.js";
import type { ImmutableRawArtifact, RawArtifactPart } from "../types.js";

/**
 * The recorded fixtures are the repository's VENDORED official CCSS
 * artifacts (packages/content-pack/data/sources/ccss — the same bytes
 * import_ccss.py compiles), so the connector is exercised against the real
 * upstream shape without any live dependency.
 */
const VENDORED = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../content-pack/data/sources/ccss",
);

function vendoredBundle(): ImmutableRawArtifact {
  const parts: RawArtifactPart[] = [];
  for (const pinned of CCSS_PINNED_SETS) {
    const file = path.join(VENDORED, `${pinned.partKey.replace(/^(math|ela)-grade-0?/, "$1-grade-")}.json`);
    const body = readFileSync(file, "utf8");
    parts.push({
      partKey: pinned.partKey,
      url: `https://api.commonstandardsproject.com/api/v1/standard_sets/${pinned.setId}`,
      sha256: createHash("sha256").update(body).digest("hex"),
      byteSize: Buffer.byteLength(body),
      mediaType: "application/json",
      encoding: "utf8",
      body,
    });
  }
  return {
    bundleVersion: 1,
    sourceId: "us-ccss-csp",
    retrievedAt: "2026-08-11T00:00:00.000Z",
    parts,
  };
}

describe("CCSS connector (vendored official fixtures)", () => {
  it("fixture files exist for all 18 pinned sets, and the directory holds nothing unaccounted", () => {
    // The vendored directory is shared: besides this connector's 18 pinned
    // K-8 sets it holds the K12-0 program's HS reference retrievals, which
    // this connector deliberately does NOT ingest (expanding its scope is a
    // sync-pipeline decision, not a vendoring side effect). Every file must
    // still be accounted for by name so strays keep failing here.
    const K12_0_HS_REFERENCES = [
      "ela-grades-09-10.json",
      "ela-grades-11-12.json",
      "math-hs-algebra.json",
      "math-hs-functions.json",
      "math-hs-geometry.json",
      "math-hs-number-and-quantity.json",
      "math-hs-statistics-and-probability.json",
    ];
    expect(CCSS_PINNED_SETS.length).toBe(18);
    const pinnedFiles = CCSS_PINNED_SETS.map(
      (p) => `${p.partKey.replace(/^(math|ela)-grade-0?/, "$1-grade-")}.json`,
    );
    const files = readdirSync(VENDORED).filter((f) => f.endsWith(".json")).sort();
    expect(files).toEqual([...pinnedFiles, ...K12_0_HS_REFERENCES].sort());
    for (const pinned of CCSS_PINNED_SETS) {
      const file = `${pinned.partKey.replace(/^(math|ela)-grade-0?/, "$1-grade-")}.json`;
      expect(files).toContain(file);
      expect(JSON.parse(readFileSync(path.join(VENDORED, file), "utf8")).data.id).toBe(pinned.setId);
    }
  });

  it("parses every pinned set deterministically with verbatim official text", async () => {
    const connector = new CcssConnector();
    const ctx = testContext(VERIFIED_CCSS());
    const bundle = vendoredBundle();
    const a = await connector.parse(bundle, ctx);
    const b = await connector.parse(bundle, ctx);
    expect(a).toEqual(b); // deterministic

    expect(a.statements.length).toBeGreaterThan(1000);
    // Practice standards + skipped ELA strands never appear.
    for (const st of a.statements) {
      expect(st.upstreamId.toLowerCase()).toMatch(/^ccss\.(math\.content|ela-literacy)\./);
      expect(st.upstreamId.toLowerCase()).not.toMatch(/ela-literacy\.(ccra|rh|rst|whst)\./);
      expect(st.officialText.length).toBeGreaterThan(0);
    }
    // Verbatim: a known Grade 3 fractions standard carries its official text.
    const nf1 = a.statements.find(
      (s) => s.upstreamId === "CCSS.Math.Content.3.NF.A.1",
    );
    expect(nf1).toBeDefined();
    const raw = JSON.parse(
      bundle.parts.find((p) => p.partKey === "math-grade-03")!.body,
    ) as { data: { standards: Record<string, { statementNotation?: string; description?: string }> } };
    const official = Object.values(raw.data.standards).find(
      (s) => s.statementNotation === "CCSS.Math.Content.3.NF.A.1",
    );
    expect(nf1!.officialText).toBe(official!.description!.replace(/\s+/g, " ").trim());
  });

  it("declares only authority-declared hierarchy as prerequisites", async () => {
    const connector = new CcssConnector();
    const parsed = await connector.parse(vendoredBundle(), testContext(VERIFIED_CCSS()));
    const sub = parsed.statements.find((s) => /\.1a$/i.test(s.upstreamId));
    if (sub) {
      // A sub-standard's declared prerequisite is its own parent.
      expect(sub.prerequisiteUpstreamIds.length).toBeLessThanOrEqual(1);
    }
    // No invented cross-domain ordering.
    for (const st of parsed.statements) {
      expect(st.prerequisiteUpstreamIds.length).toBeLessThanOrEqual(1);
    }
  });

  it("normalizes into a draft that passes every gate", async () => {
    const connector = new CcssConnector();
    const ctx = testContext(VERIFIED_CCSS());
    const parsed = await connector.parse(vendoredBundle(), ctx);
    const draft = await connector.normalize(parsed, ctx);
    expect(draft.subjects.map((s) => s.subject).sort()).toEqual(["ela", "math"]);
    const math = draft.subjects.find((s) => s.subject === "math")!;
    expect(math.gradeLevel).toBe("Kindergarten");
    expect(math.gradeLevelHigh).toBe("Grade 8");
    expect(math.normalizedGradeBands).toContain("K");
    expect(math.normalizedGradeBands).toContain("8");

    const issues = validateCanonicalDraft(draft, {
      descriptor: ctx.descriptor,
      parsed,
      previousDraft: null,
      nowIso: "2026-08-11T00:00:00Z",
    });
    expect(issues).toEqual([]);
  });

  it("discover pins exactly the 18 official set URLs — nothing is crawled", async () => {
    const connector = new CcssConnector();
    const discovered = await connector.discover(testContext(VERIFIED_CCSS()));
    expect(discovered.length).toBe(18);
    for (const d of discovered) {
      expect(d.url).toMatch(
        /^https:\/\/api\.commonstandardsproject\.com\/api\/v1\/standard_sets\/67810E9EF6944F9383DCC602A3484C23_D10003F[BC]_grade-(k|0[1-8])$/,
      );
    }
  });
});
