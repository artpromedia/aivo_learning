import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { NAV_REGISTRY, ROUTE_ALIASES } from "../../../../packages/nav-registry/src/registry.ts";
import { resolveDeepRoute, WEB_TO_MOBILE_ROUTE_PARITY } from "../routeParity.ts";

/**
 * Route wiring for the two new learner destinations (design handoff D10 +
 * D4): "My work" (/learner/work → screen "work" → LearnerMyWork) and "My
 * Learning Setup" (/learner/setup → screen "setup" → LearnerSetup), plus the
 * redirect parity that keeps YEARS of old deep links alive:
 *
 *   · web /learner/classwork now redirects to /learner/work, so the mobile
 *     classwork LIST row must resolve to the merged feed (the item detail is
 *     untouched);
 *   · web /learner/settings now redirects to /learner/setup, so the settings
 *     row must land on the new screen, never the adult-shaped Settings.
 *
 * Also pinned: the READ parity of both screens is inherited by construction.
 * Neither screen calls the api.* facade for its reads: the work feed goes
 * through the SAME shared lib/api/learner-work module the web WorkFeedClient
 * uses (getLearnerClasswork + listHomework + listQuizzesForLearner), and the
 * setup surface goes through the SAME lib/api/learner-preferences module the
 * web MyLearningSetup uses. A source drift here re-breaks the strict parity
 * audit AND these assertions.
 */
const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../../../..");
const read = (rel: string) => readFileSync(path.join(repo, rel), "utf8");

const learner = WEB_TO_MOBILE_ROUTE_PARITY.learner;

test("D10: /learner/work resolves to the LearnerMyWork screen", () => {
  assert.deepEqual(
    { mobileScreen: learner.work.mobileScreen, component: learner.work.component },
    { mobileScreen: "work", component: "LearnerMyWork" },
  );
  const r = resolveDeepRoute("learner", ["learner", "work"], { source: "universal_link" });
  assert.ok(r && r.status === "match");
  assert.equal(r.intent.screen, "work");
});

test("D10: the classwork LIST row mirrors the web redirect onto the merged feed", () => {
  assert.equal(learner.classwork.mobileScreen, "work");
  assert.equal(learner.classwork.component, "LearnerMyWork");
  const r = resolveDeepRoute("learner", ["classwork"]);
  assert.ok(r && r.status === "match");
  assert.equal(r.intent.screen, "work");
  // The registry carries the same fact for web links.
  assert.equal(ROUTE_ALIASES["/learner/classwork"], "/learner/work");
});

test("D10: the classwork ITEM detail is unchanged and its cold-stack parent is the feed", () => {
  const r = resolveDeepRoute("learner", ["classwork", "item-9"]);
  assert.ok(r && r.status === "match");
  assert.equal(r.intent.screen, "classwork-item");
  assert.equal(r.intent.params.itemId, "item-9");
  // Back from a cold deep link lands on the merged feed, not the retired list.
  assert.equal(r.intent.parentDestination, "work");
});

test("D10: /learner/homework stays the intake surface, never the feed", () => {
  assert.equal(learner.homework.mobileScreen, "homework");
  const r = resolveDeepRoute("learner", ["homework"]);
  assert.ok(r && r.status === "match");
  assert.equal(r.intent.screen, "homework");
});

test("D4: /learner/setup AND the /learner/settings redirect resolve to LearnerSetup", () => {
  assert.deepEqual(
    { mobileScreen: learner.setup.mobileScreen, component: learner.setup.component },
    { mobileScreen: "setup", component: "LearnerSetup" },
  );
  assert.deepEqual(
    { mobileScreen: learner.settings.mobileScreen, component: learner.settings.component },
    { mobileScreen: "setup", component: "LearnerSetup" },
  );
  for (const segments of [["setup"], ["settings"], ["learner", "settings"]]) {
    const r = resolveDeepRoute("learner", segments);
    assert.ok(r && r.status === "match", `${segments.join("/")} must resolve`);
    assert.equal(r!.intent.screen, "setup", `${segments.join("/")} must land on the setup screen`);
  }
});

test("registry: the learner work and settings destinations agree with the parity table", () => {
  const work = NAV_REGISTRY.find((d) => d.role === "learner" && d.id === "work");
  assert.ok(work, "registry must declare the learner work destination");
  assert.equal(work!.mobileScreen, "work");
  assert.equal(work!.route, "/learner/work");
  const settings = NAV_REGISTRY.find((d) => d.role === "learner" && d.id === "settings");
  assert.ok(settings, "registry must declare the learner settings destination");
  assert.equal(settings!.mobileScreen, "setup");
  assert.equal(settings!.route, "/learner/setup");
});

/* ------------------------------------------------------------------ */
/* Source contracts: reads mirrored by construction, honest states     */
/* ------------------------------------------------------------------ */

test("LearnerMyWork reads through the shared learner-work module, exactly like web", () => {
  const src = read("apps/mobile/src/screens/LearnerMyWork.tsx");
  assert.match(src, /from "@\/lib\/api\/learner-work"/);
  assert.match(src, /\bgetLearnerWork\s*\(/, "the merged feed must be the ONE shared read");
  // No api.* facade reads: the web page performs none either, so any here
  // would be exactly the drift the strict parity audit flags.
  assert.ok(
    !/\bapi\.(get|list|fetch|load|search|count|read|find)/.test(src),
    "LearnerMyWork must not add api.* reads its web twin does not perform",
  );
  // The shared module IS the web read set: classwork + homework + quizzes.
  const shared = read("apps/web/src/lib/api/learner-work.ts");
  for (const call of ["getLearnerClasswork(", "listHomework(", "listQuizzesForLearner("]) {
    assert.ok(shared.includes(call), `learner-work module must call ${call})`);
  }
});

test("LearnerMyWork keeps the dual-status truth rule and honest due chips", () => {
  const src = read("apps/mobile/src/screens/LearnerMyWork.tsx");
  // Source chip ONLY from a non-null sourceStatus; null offers the outlink.
  assert.match(src, /row\.sourceStatus \?/);
  assert.match(src, /work-check-in-source/);
  assert.match(src, /!row\.sourceStatus && row\.source === "classwork" && row\.alternateUrl && row\.provider/);
  // Due chips only from a real server dueAt, through the shared descriptor.
  assert.match(src, /dueDescriptor\(row\.dueAt\)/);
  assert.ok(!/new Date\(\)\.toISOString|Date\.now\(\).*dueAt\s*=/.test(src), "no fabricated due dates");
});

test("LearnerSetup reads and writes through the shared learner-preferences module", () => {
  const src = read("apps/mobile/src/screens/LearnerSetup.tsx");
  assert.match(src, /from "@\/lib\/api\/learner-preferences"/);
  for (const call of [
    "getLearnerPreferences(",
    "saveLearnerPreferences(",
    "listAccommodationRequests(",
    "createAccommodationRequest(",
    "cancelAccommodationRequest(",
    "classifyPreferenceWriteFailure(",
  ]) {
    assert.ok(src.includes(call), `LearnerSetup must use the shared ${call})`);
  }
  assert.ok(
    !/\bapi\.(get|list|fetch|load|search|count|read|find)/.test(src),
    "LearnerSetup must not add api.* reads its web twin does not perform",
  );
  // The floor rule verbatim: a switch-off is never optimistic.
  assert.match(src, /\{ optimistic: false \}/);
  // The floor list comes from the shared catalog, never a second list.
  assert.match(src, /FLOOR_IDS/);
  assert.match(src, /from "@\/components\/learner\/setup\/catalog"/);
});

test("App.tsx wires the two new screens and clears session-only chips at session end", () => {
  const app = read("apps/mobile/App.tsx");
  assert.match(app, /case "work": body = <LearnerMyWork/);
  assert.match(app, /case "setup": body = <LearnerSetup/);
  // The teardown of the learner session (sign-out or role switch) drops the
  // "just for today" chips; the cleanup lives NEXT TO the analytics reset so
  // one session-end path owns both.
  assert.match(app, /_resetLearnerAnalytics\(\);[\s\S]{0,400}clearSessionPrefsNative\(\)/);
});

test("the learner-surface setup links target the dedicated setup screen", () => {
  const header = read("apps/mobile/src/components/LearnerHeader.tsx");
  assert.match(header, /testID="learner-setup-link"/);
  assert.match(header, /go\("setup"\)/);
  assert.ok(!/go\("settings"\)/.test(header), "the header must not send a learner to the adult Settings surface");
  const rewards = read("apps/mobile/src/screens/Rewards.tsx");
  assert.match(rewards, /testID="recognition-manage"/);
  assert.match(rewards, /setScreen\("setup"\)/);
  const stage = read("apps/mobile/src/screens/TutorStage.tsx");
  assert.match(stage, /setScreen\("setup"\)/);
});

test("no banned vocabulary and no em-dashes in the new learner screens", () => {
  for (const rel of [
    "apps/mobile/src/screens/LearnerMyWork.tsx",
    "apps/mobile/src/screens/LearnerSetup.tsx",
    "apps/mobile/src/lib/learnerSetupStore.ts",
  ]) {
    const src = read(rel);
    assert.ok(!src.includes("—"), `${rel} must not contain em-dashes`);
    for (const banned of [/level [1-5]/i, /functioning/i, /deficit/i, /disorder/i, /falling behind/i, /streak/i]) {
      assert.ok(!banned.test(src), `${rel} must not contain banned vocabulary ${banned}`);
    }
  }
});
