import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

/**
 * Phase-4 phone lesson chrome — source contracts (Design: AIVO Learner Shell
 * spec §2 condensed chrome + target sizes, §5 AAC on every surface, §10 every
 * actionable control reachable). Same file-reading style-contract pattern as
 * contract.test.ts: these pin the structural wiring a component test can't
 * cheaply reach (chrome branches, style constants, retired-API absence, the
 * Maestro script's copy source).
 */
const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../../../.."); // apps/mobile/src/__tests__ → repo root
const read = (rel: string) => readFileSync(path.join(repo, rel), "utf8");

test("App.tsx: phone lesson mode suppresses the greeting header and hands the stage the full column", () => {
  const app = read("apps/mobile/App.tsx");
  // The lesson-mode branch exists and keys on the stage screens.
  assert.match(app, /const lessonMode = screen === "stage" \|\| screen === "tutor"/);
  // In lesson mode the stage gets a flex column (it owns scrolling + footer)…
  assert.match(app, /lessonMode \? \(\s*<View style=\{\{ flex: 1 \}\}>/);
  // …and the greeting header renders only on the non-lesson branch.
  const phoneBranch = app.slice(app.indexOf("const lessonMode"));
  const headerIdx = phoneBranch.indexOf("<LearnerHeader />");
  const elseIdx = phoneBranch.indexOf(") : (");
  assert.ok(headerIdx > elseIdx, "LearnerHeader must live on the non-lesson branch only");
});

test("TutorStage: phone owns its scroll, pins the support bar in a safe-area footer slot", () => {
  const stage = read("apps/mobile/src/screens/TutorStage.tsx");
  // The stage renders its own ScrollView on phone…
  assert.match(stage, /<ScrollView contentContainerStyle=\{s\.phoneScroll\}/);
  // …with the support bar OUTSIDE it, in the non-scrolling footer slot…
  assert.match(stage, /phoneFooter \? <PhoneFooterSlot>\{phoneFooter\}<\/PhoneFooterSlot> : null/);
  assert.match(stage, /phoneFooter = supports;/);
  // …padded by the real safe-area insets (null-safe context, no throw).
  assert.match(stage, /SafeAreaInsetsContext/);
  assert.match(stage, /Math\.max\(insets\?\.bottom \?\? 0, 10\)/);
});

test("TutorStage: phone gets the stage counter; tablet keeps the roadmap; AAC is no longer tablet-gated", () => {
  const stage = read("apps/mobile/src/screens/TutorStage.tsx");
  // Phone: one-line counter. Tablet: the six-dot row. Never both.
  assert.match(stage, /tablet \? <LessonRoadmap stageIndex=\{session\.stageIndex\} \/> : <StageCounter stageIndex=\{session\.stageIndex\} \/>/);
  // The described roadmap reaches the "⋯" sheet via stageIndex.
  assert.match(stage, /stageIndex=\{session\.stageIndex\}\s*\n\s*onStuck/);
  // AAC quick words on every surface: the old `tablet &&` gate is gone.
  assert.match(stage, /const aacStrip = session\.step\.kind !== "welcome" \?/);
  assert.doesNotMatch(stage, /tablet && session\.step\.kind !== "welcome"/);
});

test("48px target floor: phone support bar + chat composer (spec §2 target sizes)", () => {
  const shell = read("apps/mobile/src/components/lessonShell.tsx");
  assert.match(shell, /supportBarStuck: \{[^}]*minHeight: 48/);
  assert.match(shell, /supportBarIconBtn: \{[^}]*minHeight: 48/);
  assert.doesNotMatch(shell, /minHeight: 46/);
  const chat = read("apps/mobile/src/components/LessonChat.tsx");
  assert.match(chat, /chip: \{[^}]*minHeight: 48/);
  assert.match(chat, /input: \{[\s\S]{0,400}?minHeight: 48/);
  assert.match(chat, /sendBtn: \{[^}]*minHeight: 48/);
  assert.doesNotMatch(chat, /minHeight: 44/);
});

test("switch-scan hoist: ScanControlBar is exported and mounted inside both sheet Modals", () => {
  const scan = read("apps/mobile/src/components/SwitchScan.tsx");
  assert.match(scan, /export function ScanControlBar/);
  // The root placement stays: the provider mounts the bar once, floating.
  assert.match(scan, /<ScanControlBar \/>/);
  // Both native Modals host their own inline instance (their windows occlude
  // the root bar): the "⋯" supports sheet and the phone chat sheet.
  const shell = read("apps/mobile/src/components/lessonShell.tsx");
  assert.match(shell, /<ScanControlBar inline \/>/);
  const chat = read("apps/mobile/src/components/LessonChat.tsx");
  assert.match(chat, /<ScanControlBar inline \/>/);
});

test("the '⋯' sheet carries the described Today's-plan roadmap from the canonical stage plan", () => {
  const shell = read("apps/mobile/src/components/lessonShell.tsx");
  assert.match(shell, /ALL_TUTORS_STAGE_PLAN\.map/);
  assert.match(shell, /t\("todaysPlan"\)/);
  assert.match(shell, /t\(`stagePlan\.\$\{entry\.key\}`\)/);
  // And the phone summary line uses the existing catalog keys.
  assert.match(shell, /t\("stageOf", \{ current: clamped \+ 1, total: STAGE_KEYS\.length \}\)/);
});

test("homework surfaces: the dead legacy session pre-open is gone; handoff carries the homework-mode intent", () => {
  for (const f of ["apps/mobile/src/screens/Homework.tsx", "apps/mobile/src/screens/HomeworkSession.tsx"]) {
    const src = read(f);
    assert.ok(!src.includes("api.startLessonSession("), `${f} must not pre-open a legacy lesson session`);
    assert.ok(!src.includes("useBeatRunner"), `${f} must not describe the retired beat runner`);
    assert.match(src, /mode: "homework"/, `${f} handoff must carry the homework-mode intent`);
    assert.match(src, /navIntent\(/, `${f} handoff must ride the typed RouteIntent path`);
  }
});

test("Maestro lesson flows script the CANONICAL shell, not the retired beat runner", () => {
  for (const f of [
    "apps/mobile/.maestro/flows/learner-lesson-complete.yaml",
    "apps/mobile/.maestro/flows/learner-lesson-lock.yaml",
  ]) {
    const flow = read(f);
    assert.ok(!/Beat /.test(flow), `${f} must not wait on the retired 'Beat N' copy`);
    assert.ok(!flow.includes("useBeatRunner"), `${f} must not describe the retired runner`);
    // The advance loop drives the shell's stable testIDs…
    for (const id of ["lesson-next", "lesson-advance", "lesson-choice-correct", "lesson-speak-attest"]) {
      assert.ok(flow.includes(id), `${f} must drive the shell testID ${id}`);
    }
    // …and completion is the SERVER-confirmed card's real copy.
    assert.match(flow, /You did it!/);
  }
  // The testIDs the flows drive really exist on the shell surfaces.
  const shell = read("apps/mobile/src/components/lessonShell.tsx");
  for (const id of ["lesson-start", "lesson-advance", "lesson-choice-correct", "lesson-speak-attest", "lesson-move", "lesson-complete-done"]) {
    assert.ok(shell.includes(`"${id}"`) || shell.includes(`\`${id}\``) || shell.includes(id), `lessonShell must expose testID ${id}`);
  }
  const stage = read("apps/mobile/src/screens/TutorStage.tsx");
  assert.ok(stage.includes('testID="lesson-next"'), "TutorStage must expose the lesson-next testID");
});
