/**
 * P6 R6 wiring: buildDomainDetail classifies the governed external
 * evidence ONCE server-side — a verified instrumented SLP record surfaces
 * as measured/external; an unverified row as reported; no row stays null
 * (clients render the class verbatim, never re-derive).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildDomainDetail } from "../src/services/adaptive-domain-view.js";

const base = {
  tutorSlug: "echo" as const,
  subject: "Speech",
  subjectKey: "speech",
  scoringMode: "graded" as const,
  latestPlan: null,
  masteryRows: [],
  skillEvidence: {},
  academic: null,
  sessions: [],
  explanations: [],
  entryCheck: { policyVersion: null, session: null, evidence: [] },
  revisions: null,
  now: new Date("2026-10-15T00:00:00Z"),
};

test("verified instrumented external evidence classifies as measured", () => {
  const d = buildDomainDetail({
    ...base,
    externalEvidence: { instrument: "slp_record", measuredAt: "2026-09-01T00:00:00Z", verified: true },
  });
  assert.equal(d.externalEvidence?.evidenceClass, "measured");
  assert.equal(d.externalEvidence?.basis, "external");
  assert.equal(d.externalEvidence?.instrument, "slp_record");
});

test("unverified external row classifies as reported", () => {
  const d = buildDomainDetail({
    ...base,
    externalEvidence: { instrument: null, measuredAt: null, verified: false },
  });
  assert.equal(d.externalEvidence?.evidenceClass, "reported");
  assert.equal(d.externalEvidence?.basis, "external_report");
});

test("no external source stays null — never fabricated", () => {
  const d = buildDomainDetail({ ...base, externalEvidence: null });
  assert.equal(d.externalEvidence, null);
});
