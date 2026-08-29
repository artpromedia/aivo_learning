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

test("TutorStage: phone owns its scroll and floats the ONE Support control in a safe-area slot", () => {
  const stage = read("apps/mobile/src/screens/TutorStage.tsx");
  // The stage renders its own ScrollView on phone…
  assert.match(stage, /<ScrollView contentContainerStyle=\{s\.phoneScroll\}/);
  // …with the W2 §4.7 Support FAB OUTSIDE it, floating over the column…
  assert.match(stage, /<SupportFabSlot>\s*<SupportLauncher variant="fab"/);
  // …padded by the real safe-area insets (null-safe context, no throw).
  assert.match(stage, /SafeAreaInsetsContext/);
  assert.match(stage, /Math\.max\(insets\?\.bottom \?\? 0, 0\) \+ 16/);
});

test("TutorStage: stage UI + AAC strip come from the SHARED presentation contract, never per-screen rules", () => {
  const stage = read("apps/mobile/src/screens/TutorStage.tsx");
  // The one resolver both platforms share (W2 §4.3/§7).
  assert.match(stage, /lessonShellPresentation\(\s*SUPPORT_PROFILE_BY_LEVEL\[supportLevel\],\s*ageBandFromGradeBand\(learner\.data\?\.gradeBand\)/);
  // Phone: top segment bar only when the contract says "top"…
  assert.match(stage, /shellPresentation\.stageUi === "top" \? \(\s*<StageRoadmap variant="top"/);
  // …tablet: the "My lesson" side rail only when it says "side".
  assert.match(stage, /shellPresentation\.stageUi === "side" \? \(/);
  assert.match(stage, /<StageRoadmap variant="side"/);
  // AAC quick words render per the contract's showAacStrip (W2 §4.8).
  assert.match(stage, /shellPresentation\.showAacStrip && step\.kind !== "welcome"/);
  // Pre-Symbolic replaces the shell (W2 §3) through the same contract.
  assert.match(stage, /shellPresentation\.bespokePreSymbolic && inLesson/);
});

test("48px target floor: W2 shell controls + chat composer (spec §2 target sizes)", () => {
  const shell = read("apps/mobile/src/components/lessonShell.tsx");
  // Primary CTA fill + the retry card's "Try a hint" sit on the 48px floor.
  assert.match(shell, /primaryBtnFill: \{ minHeight: 48/);
  assert.match(shell, /tryHintBtn: \{[^}]*minHeight: 48/);
  assert.doesNotMatch(shell, /minHeight: 46/);
  const shellW2 = read("apps/mobile/src/components/lessonShellW2.tsx");
  // The Support launcher (56), sheet items (72), exit + read-aloud (44).
  assert.match(shellW2, /supportLauncher: \{[^}]*minHeight: 56/);
  assert.match(shellW2, /sheetItem: \{ minHeight: 72/);
  assert.match(shellW2, /exitBtn: \{ minHeight: 44/);
  assert.match(shellW2, /readAloudBtn: \{ width: 44, height: 44/);
  const chat = read("apps/mobile/src/components/LessonChat.tsx");
  assert.match(chat, /chip: \{[^}]*minHeight: 48/);
  assert.match(chat, /input: \{[\s\S]{0,400}?minHeight: 48/);
  assert.match(chat, /sendBtn: \{[^}]*minHeight: 48/);
  assert.doesNotMatch(chat, /minHeight: 44/);
});

test("switch-scan hoist: ScanControlBar is exported and mounted inside every sheet Modal", () => {
  const scan = read("apps/mobile/src/components/SwitchScan.tsx");
  assert.match(scan, /export function ScanControlBar/);
  // The root placement stays: the provider mounts the bar once, floating.
  assert.match(scan, /<ScanControlBar \/>/);
  // Every native Modal hosts its own inline instance (their windows occlude
  // the root bar): the agent offer sheet, the W2 Support sheet, the chat.
  const shell = read("apps/mobile/src/components/lessonShell.tsx");
  assert.match(shell, /<ScanControlBar inline \/>/);
  const shellW2 = read("apps/mobile/src/components/lessonShellW2.tsx");
  assert.match(shellW2, /<ScanControlBar inline \/>/);
  const chat = read("apps/mobile/src/components/LessonChat.tsx");
  assert.match(chat, /<ScanControlBar inline \/>/);
});

test("the W2 Support sheet carries the prototype-ordered supports, never filtered", () => {
  const shellW2 = read("apps/mobile/src/components/lessonShellW2.tsx");
  // Canonical item ids, in W2 §4.7 order (scratchpad not composed here: no
  // in-lesson scratchpad surface exists on native yet, and a dead control is
  // worse than a missing one).
  const order = ["read_aloud", "show_differently", "hint", "ask_tutor", "break", "aac_input", "save_exit"];
  let last = -1;
  for (const id of order) {
    const at = shellW2.indexOf(`id: "${id}"`);
    assert.ok(at > last, `support item ${id} must appear in W2 §4.7 order`);
    last = at;
  }
  // Rule 6: the sheet NEVER filters. hiddenSupportItems is retired, and
  // compaction (how an item is drawn) still comes from the shared contract.
  assert.ok(
    !shellW2.includes("hiddenSupportItems"),
    "the retired hiddenSupportItems filter must not come back",
  );
  assert.match(shellW2, /const items = all;/);
  assert.match(shellW2, /presentation\.compactSupportLabels/);
  // The ladder's final rung reviews with the tutor — never an answer.
  assert.match(shellW2, /finalRung \? onAskTutor : onHint/);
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
