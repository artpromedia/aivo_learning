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
 *   3. TherapistSessions persists notes through the CANONICAL
 *      api.saveSessionNote (GL-F06 — it used to write to the web BFF's own
 *      separate database, which could not clear family-svc's notes-due
 *      obligation and was invisible to the Notes page), and only appends to
 *      the list AFTER server success, with a retry affordance that preserves
 *      the draft on failure and reuses its idempotency key.
 *   4. TeacherIep branches on hasIep: no more "Import IEP" tag that
 *      dead-ends on the read-only learner detail; the no-IEP path opens the
 *      REAL native authoring/import flows (PR3-P1-02 — the former "author it
 *      on the web" notice is gone for good, not swapped for another link).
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
  assert.match(src, /api\.saveSessionNote\(/);
  // GL-F06: the retired path wrote to a store that could not clear the
  // notes-due obligation — it must not come back.
  assert.doesNotMatch(src, /api\.createTherapySessionNote\(/);
  // A retry must carry the SAME idempotency key, or a second tap files a
  // second clinical record.
  assert.match(src, /clientRequestId/);
  // The append to the visible list happens strictly AFTER the server
  // confirms — the success check must precede the setSaved append in source.
  const successIdx = src.indexOf('res.status === "success"');
  const appendIdx = src.indexOf("setSaved(");
  assert.ok(successIdx > -1, "must gate on the Result envelope's success status");
  assert.ok(appendIdx > successIdx, "the note may only be appended after server success");
  // Failure path: inline error with a retry that re-submits the preserved draft.
  // Retry copy is localized — assert the t() wiring and the honest English.
  assert.match(src, /t\("retry"\)/);
  assert.equal(
    JSON.parse(read("apps/web/messages/en.json")).mobile.pages.therapistSessions.retry,
    "Retry",
  );
  assert.match(src, /setSaveErr\(\{/);
});

test("TeacherIep opens the NATIVE IEP flows (no web-only deferral)", () => {
  const src = screen("TeacherIep.tsx");
  // The tap handler branches on the student actually having an IEP…
  assert.match(src, /student\.hasIep/);
  // …an existing IEP opens the native Living-IEP hub…
  assert.match(src, /setScreen\("iep-living"\)|goTo\(student, "iep-living"\)/);
  // …and the no-IEP path offers the REAL native authoring + import flows.
  assert.match(src, /"iep-create"/);
  assert.match(src, /"iep-import"/);
  // The web-only notice is gone for good — no pointer back to the website
  // (PR3-P1-02 forbids replacing the deferral with another link).
  assert.ok(!src.includes("aivolearning.com"), "the web-only IEP notice must be gone");
  assert.ok(!/web[- ]only/i.test(src), "no web-only copy may remain");
});

test("native IEP screens are registered and reachable for teacher + therapist", () => {
  const app = read("apps/mobile/App.tsx");
  for (const id of ["iep-living", "iep-create", "iep-import"]) {
    assert.match(app, new RegExp(`screen === "${id}"`), `App.tsx must route ${id}`);
  }
  assert.match(app, /import \{ IepLiving \} from "@mobile\/screens\/IepLiving"/);
  assert.match(app, /import \{ IepCreate \} from "@mobile\/screens\/IepCreate"/);
  assert.match(app, /import \{ IepImport \} from "@mobile\/screens\/IepImport"/);
  // The hub drives the real Living-IEP backend surface end-to-end.
  const living = screen("IepLiving.tsx");
  for (const call of [
    "api.getLivingIep(", "api.editIepPlaafp(", "api.addIepGoal(", "api.logIepGoalProgress(",
    "api.getIepGoalTimeline(", "api.listGoalBank(", "api.addIepAccommodation(", "api.toggleIepAccommodation(",
    "api.scheduleIepMeeting(", "api.generatePwn(", "api.captureIepSignature(", "api.agreeProposal(",
    // ADR 0010: activation goes through the server-enforced gate — the
    // checklist read + the gated activate command replace the direct promote.
    "api.amendIep(", "api.getActivationGate(", "api.activateIep(", "api.exportIep(",
  ]) {
    assert.ok(living.includes(call), `IepLiving must call ${call}...)`);
  }
  // The ungated promote path is retired from the surface entirely.
  assert.ok(!living.includes("api.promoteIepToActive("), "IepLiving must not call the retired promote path");
  // The wizard persists a durable server draft (save + submit are the same
  // real write) and mirrors the in-progress form to the device store.
  const create = screen("IepCreate.tsx");
  assert.match(create, /api\.createIepDraft\(/);
  assert.match(create, /api\.listAuthorableLearners\(/);
  assert.match(create, /api\.listIepPeople\(/);
  assert.match(create, /secureKeyValueStore/);
  // Import runs the human-review ingestion pipeline; nothing auto-finalizes.
  const imp = screen("IepImport.tsx");
  assert.match(imp, /api\.createIepIngestion\(/);
  assert.match(imp, /api\.decideIngestionItem\(/);
  assert.match(imp, /api\.finalizeIepIngestion\(/);
  assert.match(imp, /counts\.accepted > 0 && ing\.counts\.pending === 0/);
});

test("therapist goal, session, and note consumers retain exact route intent context", () => {
  for (const name of ["TherapistGoals.tsx", "TherapistSessions.tsx", "TherapistNotes.tsx"]) {
    const src = screen(name);
    assert.match(src, /useRouteIntent\(/, `${name} must consume both cold and warm route intents`);
    assert.match(src, /learnerId/, `${name} must retain the exact learner id`);
    assert.match(src, /goalId|sessionId|noteId/, `${name} must retain exact record context`);
    assert.match(src, /notAvailable|unavailable|missing|expired|ended/i, `${name} must provide named recovery`);
  }
});

test("caregiver task consumer scopes exact task reads to its learner and discards obsolete reads", () => {
  const src = screen("CaregiverTasks.tsx");
  assert.match(src, /useRouteIntent\(/);
  assert.match(src, /learnerId/);
  assert.match(src, /requestId|assignmentId|sessionId/);
  assert.match(src, /requestId|assignmentId|sessionId/);
  assert.match(src, /active|current|sequence|request/i, "learner switching must invalidate stale requests");
});
