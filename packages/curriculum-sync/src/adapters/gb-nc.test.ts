import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  GB_PINNED_PROGRAMMES,
  GbNationalCurriculumConnector,
  bandsForHeading,
  extractStatements,
  removeNonStatutoryBlocks,
} from "./gb-nc.js";
import { validateCanonicalDraft } from "../normalize/gates.js";
import { testContext, VERIFIED_GB } from "../__tests__/helpers.js";
import type { ImmutableRawArtifact, RawArtifactPart } from "../types.js";

/** Recorded live GOV.UK content-API fixtures (2026-08-11). */
const FIXTURES = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../fixtures/gb");

function fixturePart(partKey: string, file: string): RawArtifactPart {
  const body = readFileSync(path.join(FIXTURES, file), "utf8");
  return {
    partKey,
    url: `https://www.gov.uk/api/content/x/${partKey}`,
    sha256: createHash("sha256").update(body).digest("hex"),
    byteSize: Buffer.byteLength(body),
    mediaType: "application/json",
    encoding: "utf8",
    body,
  };
}

function recordedBundle(): ImmutableRawArtifact {
  return {
    bundleVersion: 1,
    sourceId: "gb-national-curriculum",
    retrievedAt: "2026-08-11T00:00:00.000Z",
    parts: [
      fixturePart("mathematics-programmes-of-study", "mathematics-programmes-of-study.json"),
      fixturePart("english-programmes-of-study", "english-programmes-of-study.json"),
      fixturePart("science-programmes-of-study", "science-programmes-of-study.json"),
    ],
  };
}

describe("GOV.UK heading → band rules (pinned source anchors)", () => {
  it("resolves every observed heading form", () => {
    expect(bandsForHeading("Year 1 programme of study")).toEqual(["Year 1"]);
    expect(bandsForHeading("Years 3 and 4 programme of study")).toEqual(["Year 3", "Year 4"]);
    expect(bandsForHeading("Key stage 1 programme of study - years 1 and 2")).toEqual([
      "Year 1",
      "Year 2",
    ]);
    expect(bandsForHeading("Lower key stage 2 programme of study")).toEqual(["Year 3", "Year 4"]);
    expect(bandsForHeading("Upper key stage 2 programme of study")).toEqual(["Year 5", "Year 6"]);
    expect(bandsForHeading("Key stage 3")).toEqual(["KS3"]);
    expect(bandsForHeading("Key stage 4")).toEqual(["KS4"]);
    expect(bandsForHeading("Spoken language – years 1 to 6")).toEqual([
      "Year 1",
      "Year 2",
      "Year 3",
      "Year 4",
      "Year 5",
      "Year 6",
    ]);
  });

  it("non-band headings clear context rather than guessing", () => {
    expect(bandsForHeading("Purpose of study")).toBeNull();
    expect(bandsForHeading("Attainment targets")).toBeNull();
    expect(bandsForHeading("Key stage 1 - years 1 and 2")).toBeNull();
  });
});

describe("statutory statement extraction (recorded fixtures)", () => {
  const mathsBody = (
    JSON.parse(readFileSync(path.join(FIXTURES, "mathematics-programmes-of-study.json"), "utf8")) as {
      details: { body: string };
    }
  ).details.body;

  it("removes non-statutory notes blocks", () => {
    expect(mathsBody).toContain('class="call-to-action"');
    expect(removeNonStatutoryBlocks(mathsBody)).not.toContain('class="call-to-action"');
  });

  it("extracts Year 1 place-value statements verbatim", () => {
    const statements = extractStatements(mathsBody);
    const y1 = statements.filter(
      (s) => s.bands.join() === "Year 1" && s.unitId === "number---number-and-place-value",
    );
    expect(y1.length).toBe(5);
    expect(y1[0]!.text).toBe(
      "count to and across 100, forwards and backwards, beginning with 0 or 1, or from any given number",
    );
    // Non-statutory guidance ("Pupils practise counting…") never appears.
    expect(statements.some((s) => s.text.startsWith("Pupils practise counting"))).toBe(false);
  });

  it("is deterministic and yields statements for KS1-KS4", () => {
    const a = extractStatements(mathsBody);
    const b = extractStatements(mathsBody);
    expect(a).toEqual(b);
    const bandSets = new Set(a.map((s) => s.bands.join("+")));
    expect(bandSets.has("Year 1")).toBe(true);
    expect(bandSets.has("KS3")).toBe(true);
    expect(bandSets.has("KS4")).toBe(true);
    expect(a.length).toBeGreaterThan(300);
  });

  it("captures KS3/KS4 science ('taught about:'/'Students should be taught') — the lead-in forms beyond 'taught to:'", () => {
    const scienceBody = (
      JSON.parse(readFileSync(path.join(FIXTURES, "science-programmes-of-study.json"), "utf8")) as {
        details: { body: string };
      }
    ).details.body;
    const statements = extractStatements(scienceBody);
    const ks3 = statements.filter((s) => s.bands.join() === "KS3");
    const ks4 = statements.filter((s) => s.bands.join() === "KS4");
    expect(ks3.length).toBeGreaterThan(100);
    expect(ks4.length).toBeGreaterThan(100);
  });

  it("keeps nested sub-bullets inside their parent statement instead of truncating the outer list", () => {
    const englishBody = (
      JSON.parse(readFileSync(path.join(FIXTURES, "english-programmes-of-study.json"), "utf8")) as {
        details: { body: string };
      }
    ).details.body;
    const statements = extractStatements(englishBody);
    // Year 1 reading comprehension: the 'develop pleasure in reading…'
    // bullet carries a nested elaboration list — it must arrive as ONE
    // statement containing its sub-bullets, not as truncated fragments.
    const comp = statements.filter(
      (s) => s.bands.join() === "Year 1" && s.unitId.includes("comprehension"),
    );
    expect(comp.length).toBeGreaterThan(0);
    const nested = comp.find((s) => s.text.includes("develop pleasure in reading"));
    expect(nested).toBeDefined();
    expect(nested!.text).toContain("listening to and discussing");
  });
});

describe("GB connector parse + normalize (recorded fixtures)", () => {
  it("parses all three pinned programmes and passes every gate", async () => {
    const connector = new GbNationalCurriculumConnector();
    const ctx = testContext(VERIFIED_GB());
    const parsed = await connector.parse(recordedBundle(), ctx);
    expect(parsed.statements.length).toBeGreaterThan(500);
    expect(new Set(parsed.statements.map((s) => s.nativeSubject))).toEqual(
      new Set(["math", "ela", "science"]),
    );
    // upstream ids are stable anchors, unique across the document
    const ids = parsed.statements.map((s) => s.upstreamId);
    expect(new Set(ids).size).toBe(ids.length);

    const draft = await connector.normalize(parsed, ctx);
    const issues = validateCanonicalDraft(draft, {
      descriptor: ctx.descriptor,
      parsed,
      previousDraft: null,
      nowIso: "2026-08-11T00:00:00Z",
    });
    expect(issues).toEqual([]);
    const math = draft.subjects.find((s) => s.subject === "math")!;
    expect(math.gradeLevel).toBe("Year 1");
    expect(math.normalizedGradeBands).toContain("K"); // Year 1 age-anchors to K
  });

  it("pins exactly three programmes; discovery never invents links", () => {
    expect(GB_PINNED_PROGRAMMES.map((p) => p.partKey)).toEqual([
      "mathematics-programmes-of-study",
      "english-programmes-of-study",
      "science-programmes-of-study",
    ]);
  });
});
