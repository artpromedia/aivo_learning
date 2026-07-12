import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

/**
 * Regression locks for the therapist/teacher fixes (RBAC + mobile IEP
 * surfaces). Same static source-contract style as contract.test.ts — the RN
 * component harness is dep-gated (see jest.config.cjs), so these pin the
 * wiring invariants the fixes depend on:
 *
 *   1. family-svc observations routes authorize via the CANONICAL
 *      verifyLearnerAccess in src/auth.ts (therapist/teacher care-team links
 *      included) — never a route-local shadow copy that 403s therapists.
 *   2. TherapistGoals has a client switcher over the whole caseload — no
 *      hard-pinned caseload[0].
 *   3. TherapistSessions persists notes through api.createTherapySessionNote
 *      and only appends to the list AFTER server success, with a retry
 *      affordance that preserves the draft on failure.
 *   4. TeacherIep branches on hasIep: no more "Import IEP" tag that
 *      dead-ends on the read-only learner detail; the no-IEP path points at
 *      the web flow.
 */
const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../../../.."); // apps/mobile/src/__tests__ → repo root
const read = (rel: string) => readFileSync(path.join(repo, rel), "utf8");
const screen = (name: string) => read(`apps/mobile/src/screens/${name}`);

test("observations routes use the canonical verifyLearnerAccess (no shadow helper)", () => {
  const src = read("services/family-svc/src/routes/observations.ts");
  // Imported from the one canonical resolver…
  assert.match(
    src,
    /import \{[^}]*verifyLearnerAccess[^}]*\} from ["']\.\.\/auth\.js["']/,
    "observations.ts must import verifyLearnerAccess from ../auth.js",
  );
  // …never re-declared locally (the old parent/caregiver-only shadow 403'd
  // therapists with valid ACCEPTED relationships).
  assert.ok(
    !/(async )?function verifyLearnerAccess/.test(src),
    "observations.ts must not define a local verifyLearnerAccess",
  );
  // And actually called with the canonical (db, claims, learnerId) shape at
  // both the list and create sites.
  const calls = src.match(/verifyLearnerAccess\(db, claims, /g) ?? [];
  assert.ok(calls.length >= 2, "both GET and POST must call the canonical resolver");
});

test("TherapistGoals switches between caseload clients (no caseload[0] pin)", () => {
  const src = screen("TherapistGoals.tsx");
  assert.ok(!src.includes("caseload.data?.[0]"), "must not hard-pin the first caseload client");
  // The TherapistNotes chip-row pattern: tab chips drive an activeId that
  // selects which client's goals load.
  assert.match(src, /setActiveId/);
  assert.match(src, /accessibilityRole="tab"/);
  assert.match(src, /api\.listTherapyGoals\(client\.id\)/);
});

test("TherapistSessions composer persists via the API and never fakes success", () => {
  const src = screen("TherapistSessions.tsx");
  assert.match(src, /api\.createTherapySessionNote\(/);
  // The append to the visible list happens strictly AFTER the server
  // confirms — the success check must precede the setSaved append in source.
  const successIdx = src.indexOf('res.status === "success"');
  const appendIdx = src.indexOf("setSaved(");
  assert.ok(successIdx > -1, "must gate on the Result envelope's success status");
  assert.ok(appendIdx > successIdx, "the note may only be appended after server success");
  // Failure path: inline error with a retry that re-submits the preserved draft.
  assert.match(src, /Retry/);
  assert.match(src, /setSaveErr\(\{/);
});

test("TeacherIep is honest about where IEP import/authoring lives", () => {
  const src = screen("TeacherIep.tsx");
  // The tap handler branches on the student actually having an IEP…
  assert.match(src, /student\.hasIep/);
  // …the RENDERED tag no longer promises an import flow mobile doesn't have
  // (the doc comment may still name the old label as history — only the JSX
  // Tag matters)…
  assert.ok(!/label=\{[^}]*Import IEP/.test(src), "the Import IEP tag promise must be gone");
  assert.match(src, /No IEP yet/);
  // …and the no-IEP path points at the real (web) flow.
  assert.match(src, /aivolearning\.com/);
});
