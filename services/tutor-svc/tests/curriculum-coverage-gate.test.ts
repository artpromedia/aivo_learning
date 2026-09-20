/**
 * F12-6 — unit tests for the honest-coverage gate policy
 * (scripts/curriculum-coverage-check.ts), plus a live-registry sweep.
 *
 * The old gate summed item counts across a tutor's subjects and accepted 3
 * items ANYWHERE in a band as "authored", counted ADULT as a silent zero,
 * and had no notion of content depth. These tests pin the corrected policy:
 * per-subject floors, an explicit not-measurable state, and a depth ladder
 * (registered / seed_content / full / production_qualified) on which
 * nothing may claim production_qualified without task-quality evidence.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  MIN_AUTHORED_ITEMS_PER_BAND,
  MIN_AUTHORED_ITEMS_PER_SUBJECT_BAND,
  MIN_FULL_ITEMS_PER_SUBJECT_BAND,
  bandIsMeasurable,
  bandVerdict,
  buildReports,
  contentDepth,
} from "../scripts/curriculum-coverage-check.js";

describe("coverage-gate thresholds", () => {
  it("names defensible floors and keeps the historical band floor", () => {
    assert.equal(MIN_AUTHORED_ITEMS_PER_BAND, 3); // one per difficulty rung
    assert.equal(MIN_AUTHORED_ITEMS_PER_SUBJECT_BAND, 1); // every subject backed
    assert.equal(MIN_FULL_ITEMS_PER_SUBJECT_BAND, 12); // one practice set, no repeats
  });

  it("knows which bands the item bank can measure", () => {
    assert.ok(bandIsMeasurable("K"));
    assert.ok(bandIsMeasurable("PRE_K"));
    assert.ok(bandIsMeasurable("12"));
    assert.ok(!bandIsMeasurable("ADULT"));
  });
});

describe("bandVerdict", () => {
  it("fails an authored band below the band floor", () => {
    const { verdict, detail } = bandVerdict("authored", { math: 2 }, true, true);
    assert.equal(verdict, "violation");
    assert.match(detail, /only 2 active items/);
  });

  it("fails an authored band when one subject has zero items even if the sum passes", () => {
    // The pre-fix gate summed to 4 >= 3 and passed this exact shape.
    const { verdict, detail } = bandVerdict(
      "authored",
      { ela: 4, writing: 0 },
      true,
      true,
    );
    assert.equal(verdict, "violation");
    assert.match(detail, /writing/);
    assert.match(detail, /per-subject floor/);
  });

  it("fails an authored band without a production-ready graph", () => {
    const { verdict, detail } = bandVerdict("authored", { math: 5 }, false, true);
    assert.equal(verdict, "violation");
    assert.match(detail, /graph/);
  });

  it("passes an authored band meeting both floors with a ready graph, at seed depth", () => {
    const { verdict, detail } = bandVerdict("authored", { math: 3 }, true, true);
    assert.equal(verdict, "ok");
    assert.match(detail, /seed_content/); // honest depth, not implied completeness
  });

  it("marks a scaffold band with sufficient evidence as promotable, never auto-promotes", () => {
    const { verdict } = bandVerdict("scaffold", { math: 3 }, true, true);
    assert.equal(verdict, "promotable");
    assert.equal(bandVerdict("scaffold", { math: 2 }, true, true).verdict, "scaffold");
    assert.equal(bandVerdict("scaffold", { math: 3 }, false, true).verdict, "scaffold");
  });

  it("makes an authored claim on an unmeasurable band a loud violation", () => {
    const { verdict, detail } = bandVerdict("authored", { life_skills: null }, true, false);
    assert.equal(verdict, "violation");
    assert.match(detail, /no counting authority/);
  });

  it("reports an unmeasurable scaffold band as not-measurable, not a silent zero", () => {
    const { verdict } = bandVerdict("scaffold", { life_skills: null }, true, false);
    assert.equal(verdict, "not-measurable");
  });

  it("treats a subject the bank cannot count as missing evidence, not zero-is-fine", () => {
    const { verdict } = bandVerdict("authored", { math: 5, newsubj: null }, true, true);
    assert.equal(verdict, "violation");
  });
});

describe("contentDepth", () => {
  it("grades below-seed evidence as registered", () => {
    assert.equal(contentDepth({ math: 2 }, true), "registered");
    assert.equal(contentDepth({ ela: 4, writing: 0 }, true), "registered");
  });

  it("grades seed-floor evidence as seed_content", () => {
    assert.equal(contentDepth({ math: 3 }, true), "seed_content");
    assert.equal(contentDepth({ ela: 2, writing: 2 }, true), "seed_content");
  });

  it("grades a full practice pool per subject as full", () => {
    assert.equal(contentDepth({ math: 12 }, true), "full");
    assert.equal(contentDepth({ ela: 12, writing: 11 }, true), "seed_content");
  });

  it("never grades production_qualified without task-quality evidence", () => {
    assert.equal(contentDepth({ math: 500 }, true), "full");
    // The rung exists only for a future evidence store.
    assert.equal(contentDepth({ math: 12 }, true, true), "production_qualified");
  });

  it("grades unmeasurable bands as not_measurable", () => {
    assert.equal(contentDepth({ life_skills: null }, false), "not_measurable");
  });
});

describe("live registry sweep", () => {
  it("today's bundled content passes the gate with zero violations", () => {
    const reports = buildReports();
    const violations = reports.filter((r) => r.verdict === "violation");
    assert.deepEqual(
      violations.map((r) => `${r.tutorKey}/${r.band}: ${r.detail}`),
      [],
    );
  });

  it("no band claims production_qualified today (no task-quality evidence exists)", () => {
    const reports = buildReports();
    assert.equal(
      reports.filter((r) => r.contentDepth === "production_qualified").length,
      0,
    );
    // ...and nothing bundled today reaches "full" either — every authored
    // band is honestly seed-level. If content growth flips a band to full,
    // update this pin deliberately alongside the coverage matrix.
    assert.equal(reports.filter((r) => r.contentDepth === "full").length, 0);
  });

  it("ADULT bands surface as not-measurable instead of a silent zero", () => {
    const adult = buildReports().filter((r) => r.band === "ADULT");
    assert.ok(adult.length > 0, "expected at least one tutor declaring ADULT");
    for (const r of adult) {
      assert.equal(r.contentDepth, "not_measurable");
      assert.equal(r.verdict, "not-measurable");
    }
  });

  it("every authored band reports per-subject counts meeting the floors", () => {
    for (const r of buildReports()) {
      if (r.declared !== "authored") continue;
      for (const [subject, n] of Object.entries(r.perSubjectItems)) {
        assert.ok(
          n !== null && n >= MIN_AUTHORED_ITEMS_PER_SUBJECT_BAND,
          `${r.tutorKey}/${r.band}/${subject}: ${n}`,
        );
      }
    }
  });
});
