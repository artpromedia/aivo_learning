/**
 * Mutation tests for check-route-intent-contract.mjs (phase 18).
 *
 * Same philosophy as auditor-mutation.test.mjs: plant a known defect, run the
 * auditor, assert it FAILS with the right finding — so the contract audit can
 * never rot into "passes because it stopped looking". The defects here live
 * INSIDE existing files (a contract losing its evidence, a type growing a
 * one-off field, a screen losing its success guard), so instead of probe
 * files the suite copies the audited slice of the repo into a temp tree once,
 * mutates the COPIES per test (restoring in a finally), and points the
 * auditor at the copy with --repo. The real working tree is never edited.
 *
 * Planted defect classes:
 *   1. destination-contract evidence string no longer in the component source
 *   2. one-off `quizId:` field on the resolution type (P-01 regression)
 *   3. undeclared intent.query.<key> read in a mapped screen
 *   4. removed `status === "success"` guard around a mutating write
 *   5. web side of a declared write capability gone (table/page rot)
 *   6. ROUTE_ALIASES target that no longer resolves to a parity pattern
 *   7. serializeNav no longer writing persistence v2
 *   8. two dynamic workflows collapsed onto one screen (subview dropped)
 *   9. navIntent CTA minting an intent for an undeclared route
 *  10. required global route (reset-password) dropped from the table
 * plus the baseline: the pristine copy PASSES (exit 0).
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const AUDITOR = path.join(ROOT, "scripts", "check-route-intent-contract.mjs");

const COPY_SET = [
  "apps/mobile/App.tsx",
  "apps/mobile/src/linking.ts",
  "apps/mobile/src/routeParity.ts",
  "apps/mobile/src/navigation",
  "apps/mobile/src/screens",
  "apps/mobile/src/components",
  "packages/nav-registry/src/registry.ts",
  "docs/product/admin-platform-scope.json",
  "apps/web/src/app/learner",
  "apps/web/src/app/parent",
  "apps/web/src/app/caregiver",
  "apps/web/src/app/teacher",
  "apps/web/src/app/therapist",
  "apps/web/src/app/quiz",
  // Whole teacher components dir: curriculum evidence files PLUS the WS5
  // write-capability hosts (QuizDeleteFlow / CategoryEditorRow /
  // AssignmentEditModal) the CAPABILITY_EQUIVALENCE table now points at.
  "apps/web/src/components/teacher",
  "apps/web/src/components/learner/HomeworkSessionClient.tsx",
  // W3 workspace: hosts the homework-session send/complete capabilities the
  // equivalence table points at.
  "apps/web/src/components/learner/homework/HomeworkWorkspace.tsx",
  // Quiz runner: hosts the learner-quiz-submit write capability.
  "apps/web/src/components/learner/work/QuizRunnerClient.tsx",
];

// Every web evidence file the auditor's capability table declares literally
// (`web: ["apps/web/src/...", ...]`) must be inside the copied slice, or the
// pristine copy fails for a reason that has nothing to do with the planted
// defects. Checked before anything is created, so a table edit fails HERE,
// by name, and leaves nothing behind. (Directories the auditor walks by role
// are covered by the app-dir entries above; this check is about the table.)
const auditorSource = fs.readFileSync(AUDITOR, "utf8");
const declaredWebEvidence = [...auditorSource.matchAll(/web:\s*\[\s*"(apps\/web\/src\/[^"]+)"/g)].map((m) => m[1]);
for (const rel of new Set(declaredWebEvidence)) {
  const covered = COPY_SET.some((entry) => rel === entry || rel.startsWith(`${entry}/`));
  if (!covered) {
    throw new Error(`COPY_SET does not cover "${rel}" — add it so the pristine baseline can pass`);
  }
}

// ---------------------------------------------------------------------------
// One temp copy of exactly the tree slice the auditor reads.
// ---------------------------------------------------------------------------
const SCRATCH = fs.mkdtempSync(path.join(os.tmpdir(), "route-intent-audit-"));
after(() => { try { fs.rmSync(SCRATCH, { recursive: true, force: true }); } catch { /* best effort */ } });

for (const rel of COPY_SET) {
  const src = path.join(ROOT, rel);
  const dst = path.join(SCRATCH, rel);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.cpSync(src, dst, { recursive: true });
}

/** Run the auditor against the scratch repo; never throws on nonzero exit. */
function runAuditor() {
  try {
    const stdout = execFileSync("node", [AUDITOR, "--repo", SCRATCH], { cwd: ROOT, encoding: "utf8" });
    return { code: 0, stdout };
  } catch (err) {
    return { code: err.status ?? 1, stdout: `${err.stdout ?? ""}${err.stderr ?? ""}` };
  }
}

/** Mutate one scratch file (string transform), run `fn`, always restore. */
function withMutation(relPath, transform, fn) {
  const abs = path.join(SCRATCH, relPath);
  const original = fs.readFileSync(abs, "utf8");
  const mutated = transform(original);
  assert.notEqual(mutated, original, `mutation of ${relPath} must actually change the file`);
  fs.writeFileSync(abs, mutated, "utf8");
  try {
    return fn();
  } finally {
    fs.writeFileSync(abs, original, "utf8");
  }
}

// ---------------------------------------------------------------------------
// Baseline: the pristine copy passes, so every failure below is caused by the
// planted defect and nothing else.
// ---------------------------------------------------------------------------
test("baseline: the contract auditor PASSES on the pristine tree copy", () => {
  const { code, stdout } = runAuditor();
  assert.equal(code, 0, `expected exit 0 on pristine copy, got ${code}:\n${stdout}`);
  assert.match(stdout, /\bPASS:/);
});

test("FAILS when a destination contract's consumption evidence leaves the component source", () => {
  // The screen stops consuming params.assignmentId — the contract now
  // overclaims and the assignment-specific session is a dead link again.
  const { code, stdout } = withMutation(
    "apps/mobile/src/screens/HomeworkSession.tsx",
    (s) => s.replaceAll("params.assignmentId", "params.assignmentRecordId"),
    runAuditor,
  );
  assert.equal(code, 1, `auditor must exit nonzero:\n${stdout}`);
  assert.match(stdout, /consumption evidence "params\.assignmentId" is missing/);
  assert.match(stdout, /HomeworkSession/);
});

test("FAILS when a one-off quizId field lands on the resolution type (P-01 regression)", () => {
  const { code, stdout } = withMutation(
    "apps/mobile/src/routeParity.ts",
    (s) => s.replace(
      "export interface RouteIntent {\n  v: 1;",
      "export interface RouteIntent {\n  v: 1;\n  quizId: string;",
    ),
    runAuditor,
  );
  assert.equal(code, 1, `auditor must exit nonzero:\n${stdout}`);
  assert.match(stdout, /one-off param field "quizId" declared on RouteIntent/);
});

test("FAILS when a mapped screen reads an undeclared query key", () => {
  const { code, stdout } = withMutation(
    "apps/mobile/src/screens/Billing.tsx",
    (s) => s.replace(
      'const intent = useRouteIntent("billing");',
      'const intent = useRouteIntent("billing");\n  const probeRead = intent?.query.mysteryKey;',
    ),
    runAuditor,
  );
  assert.equal(code, 1, `auditor must exit nonzero:\n${stdout}`);
  assert.match(stdout, /Billing reads query key "mysteryKey"/);
  assert.match(stdout, /undeclared consumption/);
});

test("FAILS when a mutating screen loses its success guard (fake-success risk)", () => {
  const { code, stdout } = withMutation(
    "apps/mobile/src/screens/EditLearner.tsx",
    (s) => s.replaceAll('status === "success"', 'status !== "error_probe"'),
    runAuditor,
  );
  assert.equal(code, 1, `auditor must exit nonzero:\n${stdout}`);
  assert.match(stdout, /no 'status === "success"' \(or res\.ok\) guard/);
  assert.match(stdout, /EditLearner/);
});

test("FAILS when the web side of a declared write capability disappears", () => {
  const { code, stdout } = withMutation(
    "apps/web/src/app/teacher/assignments/page.tsx",
    (s) => s.replaceAll("api.saveAssignmentScores(", "api.saveAssignmentScoresRenamed("),
    runAuditor,
  );
  assert.equal(code, 1, `auditor must exit nonzero:\n${stdout}`);
  assert.match(stdout, /capability "grade-scores-save": web side no longer shows/);
});

test("FAILS when a ROUTE_ALIASES target stops resolving to a parity pattern", () => {
  const { code, stdout } = withMutation(
    "packages/nav-registry/src/registry.ts",
    (s) => s.replace('"/therapist/clients": "/therapist/caseload"', '"/therapist/clients": "/therapist/case-load-archive"'),
    runAuditor,
  );
  assert.equal(code, 1, `auditor must exit nonzero:\n${stdout}`);
  assert.match(stdout, /ROUTE_ALIASES "\/therapist\/clients"/);
  assert.match(stdout, /does not resolve/);
});

test("FAILS when serializeNav stops writing persistence v2 (intent carriage regression)", () => {
  const { code, stdout } = withMutation(
    "apps/mobile/src/navigation/navState.ts",
    (s) => s.replace("JSON.stringify({ v: 2,", "JSON.stringify({ v: 1,"),
    runAuditor,
  );
  assert.equal(code, 1, `auditor must exit nonzero:\n${stdout}`);
  assert.match(stdout, /serializeNav no longer writes persistence v: 2/);
});

test("FAILS when two dynamic workflows collapse onto one screen with no distinguishing subview", () => {
  // Dropping the homework tab's subview leaves it indistinguishable from the
  // base learners/[learnerId] row — the exact collapse the check exists for.
  // (Was the brain-profile row until that route moved to its own dedicated
  // screen; the mutation must target a row that still shares LearnerDetail.)
  const { code, stdout } = withMutation(
    "apps/mobile/src/routeParity.ts",
    (s) => s.replace(
      '"learners/[learnerId]/homework": { mobileScreen: "learner-detail", component: "LearnerDetail", subview: "homework", queryKeys: ["run"] }',
      '"learners/[learnerId]/homework": { mobileScreen: "learner-detail", component: "LearnerDetail", queryKeys: ["run"] }',
    ),
    runAuditor,
  );
  assert.equal(code, 1, `auditor must exit nonzero:\n${stdout}`);
  assert.match(stdout, /collapsed into one generic screen/);
  assert.match(stdout, /learners\/\[learnerId\]/);
});

test("FAILS when a navIntent CTA mints an intent for an undeclared route", () => {
  const { code, stdout } = withMutation(
    "apps/mobile/src/screens/Homework.tsx",
    // The path prefix only: the call site appends an optional
    // `?confirmedItems=…` query inside the same template literal, so the
    // closing backtick no longer follows the assignment id.
    (s) => s.replace("canonicalPath: `/learner/homework/${assignmentId}", "canonicalPath: `/learner/homework-review/${assignmentId}"),
    runAuditor,
  );
  assert.equal(code, 1, `auditor must exit nonzero:\n${stdout}`);
  assert.match(stdout, /navIntent CTA mints canonicalPath "\/learner\/homework-review\//);
});

test("FAILS when a required global route is dropped from GLOBAL_ROUTE_PARITY", () => {
  const { code, stdout } = withMutation(
    "apps/mobile/src/routeParity.ts",
    (s) => s.replace('"reset-password": {', '"reset-password-legacy": {'),
    runAuditor,
  );
  assert.equal(code, 1, `auditor must exit nonzero:\n${stdout}`);
  assert.match(stdout, /missing the required global route "reset-password"/);
});

// ---------------------------------------------------------------------------
// WS5 promotion-scan + two-sided evidence coverage for the three formerly
// web-absent teacher writes (quiz-delete / grade-category-update /
// grade-assignment-update). Two mutation classes:
//
//   (a) the CAPABILITY_EQUIVALENCE entry is REVERTED to web:null while the
//       web call still exists → the promotion scan must fire its P2
//       ("promote … to two-sided evidence"). The table lives inside the
//       auditor itself, so this class mutates a COPY of the auditor script
//       and runs that copy against the pristine scratch tree. P2 does not
//       flip the exit code — the assertion reads the findings output.
//   (b) the web api call disappears while the entry claims two-sided → P1,
//       exit 1 (same class as the grade-scores-save test above).
// ---------------------------------------------------------------------------
const PROMOTED = [
  {
    id: "quiz-delete",
    apiCall: "api.deleteQuiz(",
    webFile: "apps/web/src/components/teacher/QuizDeleteFlow.tsx",
    webEvidenceLine: 'web: ["apps/web/src/components/teacher/QuizDeleteFlow.tsx", "api.deleteQuiz("],',
  },
  {
    id: "grade-category-update",
    apiCall: "api.updateGradeCategory(",
    webFile: "apps/web/src/components/teacher/CategoryEditorRow.tsx",
    webEvidenceLine: 'web: ["apps/web/src/components/teacher/CategoryEditorRow.tsx", "api.updateGradeCategory("],',
  },
  {
    id: "grade-assignment-update",
    apiCall: "api.updateGradeAssignment(",
    webFile: "apps/web/src/components/teacher/AssignmentEditModal.tsx",
    webEvidenceLine: 'web: ["apps/web/src/components/teacher/AssignmentEditModal.tsx", "api.updateGradeAssignment("],',
  },
];

/** Run a MUTATED COPY of the auditor (table defects live in the script itself). */
function runMutatedAuditor(transform) {
  const original = fs.readFileSync(AUDITOR, "utf8");
  const mutated = transform(original);
  assert.notEqual(mutated, original, "auditor mutation must actually change the script");
  const copyPath = path.join(SCRATCH, "check-route-intent-contract.mutated.mjs");
  fs.writeFileSync(copyPath, mutated, "utf8");
  try {
    const stdout = execFileSync("node", [copyPath, "--repo", SCRATCH], { cwd: ROOT, encoding: "utf8" });
    return { code: 0, stdout };
  } catch (err) {
    return { code: err.status ?? 1, stdout: `${err.stdout ?? ""}${err.stderr ?? ""}` };
  } finally {
    fs.rmSync(copyPath, { force: true });
  }
}

for (const cap of PROMOTED) {
  test(`P2 promotion finding when "${cap.id}" is reverted to web:null while the web call exists`, () => {
    const { code, stdout } = runMutatedAuditor((s) => {
      assert.ok(s.includes(cap.webEvidenceLine), `auditor must currently declare two-sided evidence for ${cap.id}`);
      return s.replace(
        cap.webEvidenceLine,
        `web: null,\n    webAbsent: "Planted regression for the mutation suite: pretends the web lost this write although the component still calls it.",\n    apiCall: "${cap.apiCall}",`,
      );
    });
    // P2 alone never flips the exit code — the finding itself is the assertion.
    assert.equal(code, 0, `promotion finding is P2 (non-exit-blocking), got exit ${code}:\n${stdout}`);
    assert.match(stdout, new RegExp(`capability "${cap.id}": the web now calls ${cap.apiCall.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\\\($/, "")}`));
    assert.match(stdout, /promote the CAPABILITY_EQUIVALENCE entry from webAbsent to two-sided evidence/);
    assert.match(stdout, /P2=[1-9]/);
  });

  test(`P1 when the web call behind two-sided "${cap.id}" disappears`, () => {
    const { code, stdout } = withMutation(
      cap.webFile,
      (s) => s.replaceAll(cap.apiCall, cap.apiCall.replace("api.", "api.renamedProbe_")),
      runAuditor,
    );
    assert.equal(code, 1, `auditor must exit nonzero:\n${stdout}`);
    assert.match(stdout, new RegExp(`capability "${cap.id}": web side no longer shows`));
  });
}
