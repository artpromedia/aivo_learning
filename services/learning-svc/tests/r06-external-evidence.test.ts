/**
 * R6 — the ONE server-side provenance classifier for external evidence.
 * A governed, verified external measurement (instrument + measuredAt +
 * verified flag) is `measured`/`external`; a raw uploaded clinical report
 * is `reported`. The platform never upgrades a document by its upload path.
 *
 * Run: ./node_modules/.bin/tsx --test tests/r06-external-evidence.test.ts
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { classifyExternalEvidence } from "../src/services/adaptive-domain-view.js";

describe("classifyExternalEvidence (R6)", () => {
  it("a governed verified instrument reading is measured / external", () => {
    const c = classifyExternalEvidence({ instrument: "slp_record", measuredAt: "2026-09-30", verified: true });
    assert.equal(c.evidenceClass, "measured");
    assert.equal(c.basis, "external");
  });

  it("a raw uploaded report with no instrument anchors is reported", () => {
    const c = classifyExternalEvidence({ instrument: null, measuredAt: null, verified: false });
    assert.equal(c.evidenceClass, "reported");
    assert.equal(c.basis, "external_report");
  });

  it("an unverified record never becomes measured, even with instrument fields", () => {
    const c = classifyExternalEvidence({ instrument: "slp_record", measuredAt: "2026-09-30", verified: false });
    assert.equal(c.evidenceClass, "reported");
  });

  it("a verified record missing the measurement date stays reported", () => {
    const c = classifyExternalEvidence({ instrument: "slp_record", measuredAt: null, verified: true });
    assert.equal(c.evidenceClass, "reported");
  });
});
