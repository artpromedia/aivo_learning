import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { reportText, reportMatches } from "../../discovery/report.ts";
import { resolveDeepRoute } from "../../routeParity.ts";
import type {
  DiscoveryEvidenceReport,
  DiscoveryReviewContext,
} from "@aivo/aivo-intelligence-contracts";

/** Resolve share-document copy exactly as the app does: from the English
 * overlay's `mobileDiscovery.review` group, with `{arg}` fill-in. A missing
 * key is a hard failure — the i18n shim throws for one in the real app. */
const catalog = JSON.parse(
  readFileSync(new URL("../../messages/en.json", import.meta.url), "utf8"),
).mobileDiscovery.review as Record<string, string>;
const translate = (key: string, values: Record<string, string | number> = {}) => {
  const message = catalog[key];
  assert.equal(typeof message, "string", "catalog key missing: " + key);
  return message.replace(/\{(\w+)\}/g, (hole, name) =>
    name in values ? String(values[name]) : hole,
  );
};

const report: DiscoveryEvidenceReport = {
  schemaVersion: "aivo.discovery.results/1",
  id: "report1",
  learnerId: "child1",
  sessionId: "session1",
  profileVersion: null,
  learnerName: "Zoë 李",
  enrolledGrade: "4",
  completedAt: "2026-01-01T00:00:00Z",
  supports: ["A communication device"],
  rows: Array.from({ length: 80 }, (_, i) => ({
    key: "strand" + i,
    domain: "ELA",
    strand: "Strand " + i,
    status: "insufficient",
    result: "More observations needed",
    evidence: "One response",
    confidence: "Low",
    nextStep: "Re-check",
    sourceRefs: ["observed-item"],
  })),
};
const context: DiscoveryReviewContext = {
  canCorrect: false,
  editable: { supports: [] },
  fields: [{ field: "Interest", source: "Learner choice", value: "Trains" }],
  conflicts: [
    {
      field: "Setting",
      values: [
        { value: "Railways", source: "Learner choice" },
        { value: "Bricks", source: "Parent report" },
      ],
    },
  ],
};
test("report-only export includes every tested strand, Unicode, evidence limits and sources", () => {
  const text = reportText(translate, report, context);
  for (const row of report.rows) assert.ok(text.includes(row.strand + "\n"));
  for (const label of [
    "Zoë 李",
    "Re-check",
    "Evidence only",
    "Low",
    "A communication device",
    "Parent report: Bricks",
    "observed-item",
  ])
    assert.ok(text.includes(label));
  assert.ok(!text.includes("Approve"));
});
test("report binding checks both child and targeted session", () => {
  assert.equal(reportMatches(report, "child1", "session1"), true);
  assert.equal(reportMatches(report, "child2", "session1"), false);
  assert.equal(reportMatches(report, "child1", "stale"), false);
});
test("parent and teacher result links preserve learner and session across mobile sign-in replay", () => {
  for (const role of ["parent", "teacher"]) {
    const r = resolveDeepRoute(role, ["profile-review", "child1"], {
      query: { sessionId: "session1", reportId: "report1" },
    });
    assert.equal(r?.status, "match");
    if (r?.status === "match") {
      assert.equal(r.intent.screen, "discovery-review");
      assert.equal(r.intent.learnerContext, "child1");
      assert.equal(r.intent.query.sessionId, "session1");
      assert.equal(r.intent.query.reportId, "report1");
    }
  }
});
test("learner, caregiver and therapist sessions cannot open the adult review route", () => {
  for (const role of ["learner", "caregiver", "therapist"])
    assert.notEqual(
      resolveDeepRoute(role, ["profile-review", "child1"])?.status,
      "match",
    );
});
test("the linked assessment and alternate review address carry the preparation cycle and child from the query", () => {
  for (const role of ["parent", "teacher"]) {
    const r = resolveDeepRoute(role, ["onboarding", "baseline-adaptive"], {
      query: {
        learnerId: "child1",
        preparationSource: "district",
        preparationCycle: "cycle1",
      },
    });
    assert.equal(r?.status, "match");
    if (r?.status === "match") {
      assert.equal(r.intent.learnerContext, "child1");
      assert.equal(r.intent.query.preparationCycle, "cycle1");
    }
    const review = resolveDeepRoute(role, ["onboarding", "brain-review"], {
      query: { learnerId: "child1", reportId: "report1" },
    });
    assert.equal(review?.status, "match");
    if (review?.status === "match") {
      assert.equal(review.intent.screen, "discovery-review");
      assert.equal(review.intent.query.reportId, "report1");
    }
  }
});
