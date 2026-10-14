import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  ALL_SUBJECT_IDS,
  ALL_TUTOR_KEYS,
  SUBJECT_CATALOG,
} from "../../../packages/billing-entitlements/src/index.js";
import {
  ENTRY_CONSTRUCTS,
  entryWire,
} from "../src/services/subject-entry-diagnostic.js";
import { itemReviewManifest } from "../src/services/item-review-manifest.js";
import { withCurrentMeasurementClaims } from "../src/services/current-measurement-claims.js";
import { profileUpdateProposal } from "../src/services/profile-update-proposal.js";

test("entry constructs cover the canonical subject and fourteen-tutor catalog, without another roster", () => {
  assert.equal(ALL_TUTOR_KEYS.length, 14);
  assert.deepEqual(
    Object.keys(ENTRY_CONSTRUCTS).sort(),
    [...ALL_SUBJECT_IDS].sort(),
  );
  assert.equal(
    new Set(ALL_SUBJECT_IDS.map((s) => SUBJECT_CATALOG[s].tutorKey)).size,
    14,
  );
  for (const spec of Object.values(ENTRY_CONSTRUCTS))
    assert.ok(spec.task && spec.construct && spec.rubric.length >= 3);
  for (const s of [
    "speech",
    "social",
    "music",
    "physical-education",
    "art",
    "life",
  ]) {
    assert.doesNotMatch(
      ENTRY_CONSTRUCTS[s]!.construct,
      /academic theta|grade equivalent/,
    );
  }
});

test("saved work samples remain provisional pending review, never an exact grade", () => {
  const wire = entryWire({
    id: "sample",
    status: "COMPLETED",
    metadata: { descriptor: { subject: "music", boundedInstruction: true } },
  });
  assert.equal(wire.measurement, "provisional");
  assert.equal(wire.pendingReview, true);
  assert.equal(wire.exactGradeEquivalent, null);
  assert.equal((wire as any).theta, undefined);
});

test("bank audit includes every canonical subject × K–12, reports missing depth and never certifies labels", () => {
  const bank = JSON.parse(
    readFileSync(
      new URL(
        "../../../packages/item-bank/data/assessment-bank-v2.json",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  const manifest = itemReviewManifest(bank, ALL_SUBJECT_IDS);
  assert.equal(manifest.coverage.length, ALL_SUBJECT_IDS.length * 13);
  assert.equal(manifest.items.length, 321);
  assert.ok(
    manifest.items.some(
      (i) => i.reportedCalibrationMethod === "field_calibrated_2pl",
    ),
  );
  assert.ok(
    manifest.items.every(
      (i) => !i.fieldCalibrationVerified && i.exposureCount === null,
    ),
  );
  assert.ok(
    manifest.coverage
      .filter((c) => c.subject === "coding")
      .every((c) => c.count === 0),
  );
});

test("legacy stored exact label cannot bypass measurement lineage, and missing domains are not backfilled", async () => {
  const revision = {
    academicPlacements: {
      math: {
        calibration: "point",
        exactGradeEquivalent: "8.2",
        targetGrade: "3",
      },
    },
  };
  const projected = await withCurrentMeasurementClaims({}, revision, "3");
  assert.equal(
    (projected.academicPlacements as any).math.exactGradeEquivalent,
    null,
  );
  assert.equal((projected.academicPlacements as any).music, undefined);
  assert.equal(
    revision.academicPlacements.math.exactGradeEquivalent,
    "8.2",
    "historical source remains immutable",
  );
});

test("late adult evidence produces explicit affected fields against the governing revision, never a placement change", () => {
  const before = {
    id: "approved",
    academicPlacements: { math: { currentIndependentLevel: "3" } },
    accessProfile: { responseMode: "tap" },
    synthesisProfile: { contradictions: [] },
  };
  const next = {
    ...before,
    accessProfile: { responseMode: "AAC" },
    synthesisProfile: {
      contradictions: ["different settings"],
      missingEvidence: ["speech performance"],
    },
  };
  const proposal = profileUpdateProposal(before, next, [
    "late-caregiver",
    "teacher-v2",
    "late-caregiver",
  ]);
  assert.equal(proposal.requiresReview, true);
  assert.equal(proposal.basedOnRevisionId, before.id);
  assert.deepEqual(proposal.affectedFields, [
    "accessProfile.responseMode",
    "synthesisProfile.contradictions",
    "synthesisProfile.missingEvidence",
  ]);
  assert.deepEqual(proposal.evidenceIds, ["late-caregiver", "teacher-v2"]);
  assert.equal(before.accessProfile.responseMode, "tap");
});
