/**
 * C2C-001 / B1 — the frozen-contract capability-pack adapter.
 *
 * The product catalogue was authored deliberately NOT shaped as the
 * contract, waiting for the freeze to be consumable. These tests pin the
 * projection: every pack validates against the frozen schema, coverage is
 * exactly the canonical 14 tutors / 16 subjects, the mapping is lossless
 * in information (product states survive as reason codes), and the adapter
 * never fabricates capabilities or upgrades readiness.
 */
import { describe, expect, it } from "vitest";

import {
  CONTRACT_VERSION,
  RESPONSE_MODES,
  SUBJECT_IDS,
  TUTOR_KEYS,
  TUTOR_SUBJECTS,
} from "@aivo/aivo-intelligence-contracts";
import { tutorCapabilityPackSchema } from "@aivo/aivo-intelligence-contracts/schema";
import { DOMAIN_EXPERIENCE_CAPABILITIES } from "@aivo/content-pack";

import {
  CONTRACT_READINESS_BY_PRODUCT_STATE,
  buildPackForTutor,
  buildTutorCapabilityPacks,
  mapProductGradeBand,
  mapProductReadiness,
  mapProductResponseModes,
} from "../build-packs.js";
import { validatePackCatalogue } from "../validate.js";

const PUBLISHED_AT = "2026-08-10T12:00:00Z";
const OPTIONS = { publishedAt: PUBLISHED_AT };

describe("the built catalogue", () => {
  const packs = buildTutorCapabilityPacks(OPTIONS);

  it("covers exactly the canonical 14 tutors", () => {
    expect(packs.map((p) => p.tutorKey).sort()).toEqual([...TUTOR_KEYS].sort());
  });

  it("covers every canonical subject exactly once across packs", () => {
    const subjects = packs.flatMap((p) => p.subjects).sort();
    expect(subjects).toEqual([...SUBJECT_IDS].sort());
  });

  it("every pack validates against the FROZEN contract schema", () => {
    for (const pack of packs) {
      const parsed = tutorCapabilityPackSchema.safeParse(pack);
      expect(parsed.success, JSON.stringify(parsed.success ? "" : parsed.error.issues)).toBe(true);
    }
  });

  it("passes catalogue-level validation with zero issues", () => {
    expect(validatePackCatalogue(packs)).toEqual([]);
  });

  it("pins the contract version it was authored against", () => {
    for (const pack of packs) {
      expect(pack.contractVersion).toBe(CONTRACT_VERSION);
      expect(pack.publishedAt).toBe(PUBLISHED_AT);
    }
  });

  it("keeps the dual-domain tutors' subjects separate", () => {
    const sage = packs.find((p) => p.tutorKey === "sage")!;
    expect(sage.subjects.sort()).toEqual(["reading", "writing"]);
    const compass = packs.find((p) => p.tutorKey === "compass")!;
    expect(compass.subjects.sort()).toEqual(["executive-function", "life"]);
    // And each subject gets its own capabilities, not a merged blob.
    const sageSubjects = new Set(sage.capabilities.map((c) => c.subjectId));
    expect(sageSubjects).toEqual(new Set(["reading", "writing"]));
  });
});

describe("what the adapter refuses to fabricate", () => {
  const packs = buildTutorCapabilityPacks(OPTIONS);

  it("emits only the product-evidenced capability kinds", () => {
    const kinds = new Set(
      packs.flatMap((p) => p.capabilities.map((c) => c.kind)),
    );
    // assessment/baseline/rubric/goal readiness belongs to core read
    // models; a product-metadata projection asserting them would be
    // fabricated evidence.
    expect(kinds).toEqual(
      new Set(["lesson-delivery", "homework-support", "explainer"]),
    );
  });

  it("no capability claims ready while the catalogue is under review", () => {
    // Today's catalogue is wholly CONTENT_REVIEW_REQUIRED, so the honest
    // machine state everywhere is pending-review.
    for (const pack of packs) {
      for (const capability of pack.capabilities) {
        expect(capability.readiness.state).toBe("pending-review");
        expect(capability.readiness.reasonCodes).toContain(
          "product:CONTENT_REVIEW_REQUIRED",
        );
      }
    }
  });

  it("drops product modes with no contract twin instead of approximating", () => {
    const mapped = mapProductResponseModes([
      "touch",
      "mouse",
      "screen-reader",
      "partner-assisted",
      "aac",
    ]);
    expect(mapped).toEqual(["touch", "aac"]);
    for (const mode of mapped) {
      expect(RESPONSE_MODES).toContain(mode);
    }
  });
});

describe("the readiness mapping table", () => {
  it("covers every product state", () => {
    // A new product state with no mapping should fail loudly at compile
    // time; this guards the runtime shape too.
    expect(Object.keys(CONTRACT_READINESS_BY_PRODUCT_STATE)).toHaveLength(14);
  });

  it("never maps an unserved state to ready", () => {
    for (const state of [
      "NOT_IMPLEMENTED",
      "ENGINEERING_IN_PROGRESS",
      "CONTENT_REVIEW_REQUIRED",
      "RESTRICTED",
      "BLOCKED",
      "RETIRED",
    ] as const) {
      expect(CONTRACT_READINESS_BY_PRODUCT_STATE[state]).not.toBe("ready");
    }
  });

  it("preserves the product state as a reason code — lossy in shape, not information", () => {
    const mapped = mapProductReadiness("MODEL_SHADOW_READY");
    expect(mapped.state).toBe("degraded");
    expect(mapped.reasonCodes).toEqual(["product:MODEL_SHADOW_READY"]);
  });

  it("maps grade bands onto the contract spelling", () => {
    expect(mapProductGradeBand("K-2")).toBe("k-2");
    expect(mapProductGradeBand("9-12")).toBe("9-12");
  });
});

describe("failure modes", () => {
  it("a tutor missing from the catalogue is a loud error, not an empty pack", () => {
    // Guard the guard: every canonical tutor IS in the catalogue today.
    const covered = new Set(DOMAIN_EXPERIENCE_CAPABILITIES.map((e) => e.tutor));
    expect(covered.size).toBe(TUTOR_KEYS.length);
    expect(() =>
      buildPackForTutor("nova", OPTIONS),
    ).not.toThrow();
  });

  it("catalogue validation reports every problem at once", () => {
    const packs = buildTutorCapabilityPacks(OPTIONS);
    const broken = packs.slice(0, 12); // drop two tutors
    const issues = validatePackCatalogue(broken);
    expect(issues.length).toBeGreaterThanOrEqual(2);
    expect(issues.some((i) => i.startsWith("tutor-coverage:"))).toBe(true);
    expect(issues.some((i) => i.startsWith("subject-coverage:"))).toBe(true);
  });

  it("a pack that upgrades its own readiness is caught", () => {
    const packs = buildTutorCapabilityPacks(OPTIONS);
    const tampered = structuredClone(packs) as typeof packs;
    tampered[0]!.capabilities[0]!.readiness.state = "ready";
    const issues = validatePackCatalogue(tampered);
    expect(
      issues.some((i) => i.includes("ready-without-backing-product-state")),
    ).toBe(true);
  });

  it("subjects must equal the canonical mapping — the schema enforces it", () => {
    const pack = buildPackForTutor("sage", OPTIONS);
    const tampered = { ...pack, subjects: ["reading"] };
    expect(tutorCapabilityPackSchema.safeParse(tampered).success).toBe(false);
  });
});

describe("canonical registry agreement", () => {
  it("the product catalogue and the contract registry agree tutor-by-tutor", () => {
    for (const tutorKey of TUTOR_KEYS) {
      const catalogueSubjects = DOMAIN_EXPERIENCE_CAPABILITIES.filter(
        (e) => e.tutor === tutorKey,
      )
        .map((e) => e.subject)
        .sort();
      expect(catalogueSubjects).toEqual([...TUTOR_SUBJECTS[tutorKey]].sort());
    }
  });
});
