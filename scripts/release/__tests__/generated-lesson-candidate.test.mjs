// C10 — the generated-lesson candidate manifest is an `aivo.journey-candidate/1`
// the C11 journey-evidence verifier accepts, its flags are read from the
// candidate overlay and the lesson version pins (never typed in), and the
// committed sample is labelled synthetic and awards nothing.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  CANDIDATE_OVERLAY_REL,
  LESSON_VERSIONS_REL,
  SYNTHETIC_NOTICE,
  buildCandidateManifest,
  candidateFlags,
  tenantRefOf,
} from "../generated-lesson-candidate.mjs";
import { CANDIDATE_SCHEMA, candidateProblems } from "../../curriculum/journey-evidence.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const overlayText = fs.readFileSync(path.join(ROOT, CANDIDATE_OVERLAY_REL), "utf8");
const versionsText = fs.readFileSync(path.join(ROOT, LESSON_VERSIONS_REL), "utf8");
const SAMPLE_REL = "docs/release/generated-lesson-candidate/candidate.synthetic.json";

const REAL_SHAPED = {
  candidateId: "glp-2026-11-a",
  commit: "1".repeat(40),
  environment: "aivo-candidate-glp",
  tenantId: "0f0e0d0c-0b0a-4908-8706-050403020100",
  // C12: the candidate's database, as journey-server-evidence-export.mjs --print-database-ref prints it.
  databaseRef: "d".repeat(64),
  builds: { web: "web 1.2.3 (456)" },
  notBefore: "2026-11-24T00:00:00Z",
  overlayText,
  versionsText,
};

test("the manifest is accepted by the journey-evidence verifier and carries the tenant only as its sha256", () => {
  const manifest = buildCandidateManifest(REAL_SHAPED);
  assert.equal(manifest.schema, CANDIDATE_SCHEMA);
  assert.deepEqual(candidateProblems(manifest), []);
  assert.equal(manifest.tenantRef, tenantRefOf(REAL_SHAPED.tenantId));
  assert.match(manifest.tenantRef, /^[0-9a-f]{64}$/);
  assert.equal(JSON.stringify(manifest).includes(REAL_SHAPED.tenantId), false, "the raw tenant id is never written");
  assert.equal(manifest.databaseRef, REAL_SHAPED.databaseRef);
  assert.deepEqual(manifest.builds, { web: "web 1.2.3 (456)", ios: null, android: null });
  assert.equal(manifest.maxReceiptAgeHours, 72);
  assert.equal(manifest.synthetic, undefined);
});

test("the pinned flags come from the candidate overlay and the lesson version pins", () => {
  const flags = candidateFlags({ overlayText, versionsText });
  assert.equal(flags.lessonScriptMode, "llm_required");
  assert.equal(flags.lessonServingState, "llm_required");
  assert.equal(flags.generatedLessonsKillSwitch, false);
  for (const [flag, constant] of [
    ["lessonPromptVersion", "LESSON_PROMPT_VERSION"],
    ["lessonModelPolicyVersion", "MODEL_POLICY_VERSION"],
    ["lessonSchemaVersion", "LESSON_SCHEMA_VERSION"],
  ]) {
    const inSource = new RegExp(`export const ${constant}\\s*=\\s*"([^"]+)"`).exec(versionsText)[1];
    assert.equal(flags[flag], inSource, constant);
  }
  // A pause rehearsal, or an overlay deployed with either switch engaged, pins the paused state.
  assert.deepEqual(
    [
      candidateFlags({ overlayText, versionsText, paused: true }),
      candidateFlags({ overlayText: overlayText.replace('AIVO_KILL_GENERATED_LESSONS: "false"', 'AIVO_KILL_GENERATED_LESSONS: "true"'), versionsText }),
      candidateFlags({ overlayText: overlayText.replace('AIVO_FEATURE_GENERATED_LESSONS: "true"', 'AIVO_FEATURE_GENERATED_LESSONS: "false"'), versionsText }),
    ].map((f) => [f.lessonServingState, f.generatedLessonsKillSwitch]),
    [["paused", true], ["paused", true], ["paused", true]],
  );
});

test("a candidate that is not llm_required, or not a real candidate, is refused", () => {
  assert.throws(
    () => candidateFlags({ overlayText: overlayText.replace('"llm_required"', '"llm_preferred"'), versionsText }),
    /serves llm_required/,
  );
  assert.throws(() => buildCandidateManifest({ ...REAL_SHAPED, commit: "0".repeat(40) }), /real commit/);
  assert.throws(() => buildCandidateManifest({ ...REAL_SHAPED, commit: "abc" }), /not a valid aivo\.journey-candidate\/1/);
  assert.throws(() => buildCandidateManifest({ ...REAL_SHAPED, builds: {} }), /at least one client build/);
  // C12: a real candidate names its database; without it no server-evidence export could verify.
  assert.throws(() => buildCandidateManifest({ ...REAL_SHAPED, databaseRef: undefined }), /names its database/);
  assert.throws(() => buildCandidateManifest({ ...REAL_SHAPED, databaseRef: "candidate-db" }), /not a valid aivo\.journey-candidate\/1/);
  assert.throws(() => buildCandidateManifest({ ...REAL_SHAPED, candidateId: "synthetic-1" }), /--synthetic/);
  assert.throws(() => buildCandidateManifest({ ...REAL_SHAPED, tenantId: undefined }), /not a valid/);
  assert.throws(() => buildCandidateManifest({ ...REAL_SHAPED, tenantRef: "a".repeat(64) }), /not both/);
  assert.throws(() => buildCandidateManifest({ ...REAL_SHAPED, notBefore: "yesterday" }), /not a valid/);
});

test("the committed sample is the labelled synthetic manifest the command writes, and is current", () => {
  const committed = JSON.parse(fs.readFileSync(path.join(ROOT, SAMPLE_REL), "utf8"));
  assert.equal(committed.synthetic, true);
  assert.equal(committed.notice, SYNTHETIC_NOTICE);
  assert.deepEqual(candidateProblems(committed), []);
  const regenerated = execFileSync(
    process.execPath,
    [
      path.join(ROOT, "scripts/release/generated-lesson-candidate.mjs"),
      "--synthetic",
      "--candidate-id", "SYNTHETIC-generated-lesson-candidate",
      "--commit", "0".repeat(40),
      "--environment", "SYNTHETIC-candidate-environment",
      "--tenant-id", "SYNTHETIC-tenant",
      "--web-build", "SYNTHETIC-web-build",
      "--not-before", "2026-11-24T00:00:00Z",
    ],
    { encoding: "utf8" },
  );
  assert.deepEqual(JSON.parse(regenerated), committed, "regenerate the sample after changing the overlay or the version pins");
});
