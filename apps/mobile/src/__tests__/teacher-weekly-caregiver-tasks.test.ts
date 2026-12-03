import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { WEB_TO_MOBILE_ROUTE_PARITY } from "../routeParity.ts";

/**
 * Wiring for the 2026-09-17 handoff's two mobile role screens:
 *
 *   · Teacher — the "classroom-sync" destination now renders TeacherWeekly
 *     (context chips + planned focus card + weekly-plan quick add),
 *     replacing the course-summary-only TeacherClassroomSync. The web
 *     handoff must be a WORKING link that carries the class context
 *     (`?classId=`), never a dead "review on the web" instruction.
 *
 *   · Caregiver — "tasks" is the respond flow for the durable task feed
 *     (GL-F08/R19). It must be navigable for the caregiver (flow screen —
 *     the web renders the same feed inline on home, so no parity row
 *     exists to derive it from), and its completion path must be the two
 *     authoritative writes: createObservation THEN completeTaskRequest.
 */
const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../../../..");
const read = (rel: string) => readFileSync(path.join(repo, rel), "utf8");

test("teacher classroom-sync parity row renders TeacherWeekly", () => {
  const row = WEB_TO_MOBILE_ROUTE_PARITY.teacher["classroom-sync"];
  assert.deepEqual(
    { mobileScreen: row.mobileScreen, component: row.component },
    { mobileScreen: "classroom-sync", component: "TeacherWeekly" },
  );
  // The replaced screen is gone — a stale import would resurrect it.
  assert.throws(() => read("apps/mobile/src/screens/TeacherClassroomSync.tsx"));
});

test("TeacherWeekly web handoff is a working link carrying the class context", () => {
  const src = read("apps/mobile/src/screens/TeacherWeekly.tsx");
  assert.match(src, /WebBrowser\.openBrowserAsync/);
  assert.match(src, /\/teacher\/classroom-sync\?classId=/);
  // Refresh-on-return: the screen re-reads after the web hop.
  assert.match(src, /AppState\.addEventListener/);
});

test("caregiver tasks screen is navigable and uses the two authoritative writes", () => {
  // Declared as a caregiver FLOW screen (destinations.ts derives
  // navigability from this list — no parity row exists for it), and the
  // shell renders it role-gated, so no other role's "tasks" id collides.
  const destinations = read("apps/mobile/src/navigation/destinations.ts");
  assert.match(destinations, /caregiver:\s*\[[^\]]*"tasks"/);
  const app = read("apps/mobile/App.tsx");
  assert.match(app, /role === "caregiver" && screen === "tasks" \? <CaregiverTasks/);
  const src = read("apps/mobile/src/screens/CaregiverTasks.tsx");
  const observationAt = src.indexOf("createObservation");
  const completeAt = src.indexOf("completeTaskRequest");
  assert.ok(observationAt > 0 && completeAt > 0, "both writes present");
  assert.ok(observationAt < completeAt, "observation saved before the request completes");
});
