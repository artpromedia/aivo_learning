import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

/**
 * Phase-4 phone lesson chrome, source contracts (Design: AIVO Learner Shell
 * spec §2 condensed chrome + target sizes, §5 AAC on every surface, §10 every
 * actionable control reachable). Same file-reading style-contract pattern as
 * contract.test.ts: these pin the structural wiring a component test can't
 * cheaply reach (chrome branches, style constants, retired-API absence, the
 * Maestro script's copy source).
 */
const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../../../.."); // apps/mobile/src/__tests__ → repo root
const read = (rel: string) => readFileSync(path.join(repo, rel), "utf8");

test("LearnerAppLayout: lesson mode suppresses the greeting header and keeps a stable stage slot", () => {
  const app = read("apps/mobile/App.tsx");
  const layout = read("apps/mobile/src/components/LearnerAppLayout.tsx");
  // The lesson-mode branch exists and keys on the stage screens.
  assert.match(app, /const lessonMode = screen === "stage" \|\| screen === "tutor"/);
  assert.match(app, /<LearnerAppLayout/);
  // Lesson mode keeps the same flex body while width changes only toggle chrome.
  assert.match(layout, /const shellBody = lessonMode \? \(\s*<View style=\{\{ flex: 1 \}\}>/);
  assert.match(layout, /\{lessonMode \? null : <LearnerHeader tablet=\{tablet\} \/>\}/);
  assert.match(layout, /tablet && showNav \? <NavRail role="learner" tier=\{theme\} \/> : null/);
  assert.match(layout, /!tablet && showNav && !lessonMode \? <LearnerTabBar \/> : null/);
  assert.match(layout, /<KeyboardAwareScrollView\s+testID="shell-body-learner"/);
});

test("TutorStage: one stable frame docks compact Support in a safe-area footer", () => {
  const stage = read("apps/mobile/src/screens/TutorStage.tsx");
  const frame = read("apps/mobile/src/components/PhoneLessonFrame.tsx");
  // The stage uses the same frame across size classes…
  assert.match(stage, /<PhoneLessonFrame\s/);
  // …with the W2 §4.7 Support FAB only in compact layout, below a
  // keyboard-aware column…
  assert.match(stage, /fab=\{compact && inLesson \? <SupportLauncher variant="fab"/);
  assert.match(frame, /<\/KeyboardAwareScrollView>\s*\{fab \? \(\s*<View\s+style=\{\[s\.fabSlot/);
  assert.match(frame, /<KeyboardAwareScrollView[\s\S]*?bottomOffset=\{24\}/);
  // …padded by the real safe-area insets (null-safe context, no throw).
  assert.match(frame, /SafeAreaInsetsContext/);
  assert.match(frame, /Math\.max\(insets\?\.bottom \?\? 0, 0\)/);
  assert.match(frame, /paddingBottom: bottomInset \+ FAB_EDGE_GAP/);
  assert.doesNotMatch(frame, /position: "absolute"/);
  // …and it reveals the scored step's Next when it arms.
  assert.match(stage, /revealEnd=\{inLesson && session\.awaitingNext\}/);
});

test("TutorStage: stage UI + AAC strip come from the SHARED presentation contract, never per-screen rules", () => {
  const stage = read("apps/mobile/src/screens/TutorStage.tsx");
  // The one resolver both platforms share (W2 §4.3/§7), fed by the D0 safe
  // presentation resolution (never a per-screen level fallback).
  assert.match(stage, /useLearnerPresentationResolution\(/);
  assert.match(stage, /shellPresentation = lessonShellPresentation\(/);
  assert.ok(!stage.includes("functioningLevel : 1"), "the retired ': 1' standard fallback must not come back");
  // Phone: top segment bar only when the contract says "top"…
  assert.match(stage, /shellPresentation\.stageUi === "top" \? \(\s*<StageRoadmap variant="top"/);
  // …expanded: the "My lesson" side rail only when the contract says "side".
  assert.match(
    stage,
    /expanded && shellPresentation\.stageUi === "side" \? \(\s*<StageRoadmap\s+variant="side"/,
  );
  // AAC quick words render per the contract's showAacStrip (W2 §4.8), or for
  // any learner who chose the AAC board as their way to answer (D1).
  assert.match(
    stage,
    /\(shellPresentation\.showAacStrip \|\| session\.responseMethod === "aac"\) && step\.kind !== "welcome"/,
  );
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
  assert.match(shellW2, /exitBtn: \{ minHeight: 48/);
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

test("the D1 Support sheet carries the board-2b fixed order, never filtered, drawn by representation", () => {
  const shellW2 = read("apps/mobile/src/components/lessonShellW2.tsx");
  // Canonical item ids, in the D1 fixed order (board 2b): the scratchpad is
  // a real in-lesson surface now, and "repeat" replays the step's prompt.
  const order = ["read_aloud", "show_differently", "hint", "scratchpad", "ask_tutor", "break", "repeat", "aac_input", "save_exit"];
  let last = -1;
  for (const id of order) {
    const at = shellW2.indexOf(`id: "${id}"`);
    assert.ok(at > last, `support item ${id} must appear in the D1 fixed order`);
    last = at;
  }
  // Rule 6: the sheet NEVER filters. hiddenSupportItems is retired; the
  // shared contract's representation record decides only how items DRAW.
  assert.ok(
    !shellW2.includes("hiddenSupportItems"),
    "the retired hiddenSupportItems filter must not come back",
  );
  assert.match(shellW2, /presentation\.supportRepresentation\[id\]/);
  // The CJK-breaking first-word label compaction is gone for good.
  assert.ok(!shellW2.includes("label.split"), "first-word label splitting must not come back");
  assert.ok(
    !shellW2.includes("compactSupportLabels"),
    "the sheet draws from supportRepresentation, not the deprecated compaction flag",
  );
  // The pinned emergency-help row: present, never gated, canonical id.
  assert.match(shellW2, /support-item-emergency_help/);
  assert.match(shellW2, /id: "emergency_help"/);
  // The ladder's final rung reviews with the tutor, never an answer.
  assert.match(shellW2, /finalRung \? onAskTutor : onHint/);
  // Pre-symbolic tile words come from the shared catalog, never a hardcoded
  // English module map (the audit's data-array blind spot, fixed not used).
  assert.ok(!/word: "/.test(shellW2), "PRESYM tile words must live in learner.lesson.presym.tiles.*");
  assert.match(shellW2, /tiles\.\$\{tutor\.slug\}/);
});

test("the D1 response-method sheet lists all eight methods and never leaves the lesson", () => {
  const shellW2 = read("apps/mobile/src/components/lessonShellW2.tsx");
  // Board 2c order, the shared wire enum's members.
  assert.match(shellW2, /"tap",\s*"voice",\s*"type",\s*"move",\s*"aac",\s*"switch",\s*"partner",\s*"look",/);
  // The Modal hosts its own scan bar (hoist pattern), counted with the
  // other sheets in the switch-scan test above.
  assert.match(shellW2, /testID="lesson-method-sheet"/);
  const stage = read("apps/mobile/src/screens/TutorStage.tsx");
  // aac_input opens the sheet IN the lesson; the old deep link to the
  // Settings screen is gone from the support wiring.
  assert.match(stage, /setMethodOpen\(true\)/);
  assert.ok(
    !/onAacInput=\{[^}]*setScreen\("settings"\)/s.test(stage),
    "aac_input must not deep-link to the Settings screen any more",
  );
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
    "apps/mobile/.maestro/flows/learner-lesson-complete-recovery.yaml",
    "apps/mobile/.maestro/flows/learner-lesson-lock.yaml",
  ]) {
    const flow = read(f);
    assert.ok(!/Beat /.test(flow), `${f} must not wait on the retired 'Beat N' copy`);
    assert.ok(!flow.includes("useBeatRunner"), `${f} must not describe the retired runner`);
    // The advance loop drives the shell's stable testIDs…
    for (const id of ["lesson-next", "lesson-advance", "lesson-choice-0", "lesson-choice-1", "lesson-scene-attest", "lesson-speak-attest"]) {
      assert.ok(flow.includes(id), `${f} must drive the shell testID ${id}`);
    }
    // …answering like a learner: no answer key ships in the lesson payload
    // (A06), so no flow may tap an id that names the right choice, and the
    // retry branch is keyed on the SERVER's verdict card, never on a key.
    assert.ok(!flow.includes("lesson-choice-correct"), `${f} must not tap a "correct" choice id — the client no longer knows the key`);
    assert.match(flow, /visible:\s*\n\s*id: "feedback-retry"\s*\n\s*notVisible:\s*\n\s*id: "lesson-next"/, `${f} must branch the retry on feedback-retry without lesson-next`);
    // …and completion is the SERVER-confirmed card's real copy.
    assert.match(flow, /You did it!/);
  }
  // Unscored scene acknowledgements remain separate from native band checks.
  assert.ok(
    read("apps/mobile/.maestro/flows/learner-lesson-complete.yaml").includes("lesson-scene-attest"),
    "learner-lesson-complete must drive the unscored scene attestation",
  );
  // Every helper MUST carry a config section (appId + ---): maestro
  // check-syntax accepts a headerless subflow, but a runtime runFlow include
  // fails it as "Config Section Required" and kills the calling flow in
  // seconds (run 33647870627 shard 1 — assert-lesson-tutor-unlocked.yaml
  // shipped headerless and took down learner-lesson-complete both attempts).
  for (const helper of readdirSync(path.join(repo, "apps/mobile/.maestro/helpers")).filter((f) => f.endsWith(".yaml"))) {
    const body = read(`apps/mobile/.maestro/helpers/${helper}`);
    assert.match(body, /^appId: /m, `${helper} must declare an appId config line`);
    assert.match(body, /^---$/m, `${helper} must separate config from commands with ---`);
  }
  // The testIDs the flows drive really exist on the shell surfaces.
  const shell = read("apps/mobile/src/components/lessonShell.tsx");
  for (const id of ["lesson-start", "lesson-advance", "lesson-speak-attest", "lesson-move", "lesson-scene-attest", "lesson-complete-done", "feedback-retry", "feedback-support"]) {
    assert.ok(shell.includes(`testID="${id}"`) || shell.includes(`"${id}"`), `lessonShell must expose testID ${id}`);
  }
  // Every choice is positional, the SAME template for every chip.
  assert.ok(shell.includes("testID={`lesson-choice-${i}`}"), "lessonShell must expose positional lesson-choice-<i> ids");
  const stage = read("apps/mobile/src/screens/TutorStage.tsx");
  assert.ok(stage.includes('testID="lesson-next"'), "TutorStage must expose the lesson-next testID");
});

test("Maestro lesson walks reveal the verdict below a saved or verified receipt and return to retry controls", () => {
  for (const file of [
    "apps/mobile/.maestro/flows/learner-lesson-complete.yaml",
    "apps/mobile/.maestro/flows/learner-lesson-complete-recovery.yaml",
    "apps/mobile/.maestro/flows/learner-lesson-lock.yaml",
  ]) {
    const flow = read(file);
    assert.match(
      flow,
      /visible:\s*\n\s*id: "attempt-sync-\(saved\|verified\)"\s*\n\s*notVisible:\s*\n\s*id: "\(lesson-next\|feedback-\(ok\|support\|accepted\|retry\)\)"\s*\n\s*commands:\s*\n\s*- scrollUntilVisible:\s*\n\s*element:\s*\n\s*id: "\(lesson-next\|feedback-\(ok\|support\|accepted\|retry\)\)"\s*\n\s*direction: DOWN/,
      `${file} must reveal the server verdict below a saved or verified receipt before choosing advance or retry`,
    );
    assert.match(
      flow,
      /visible:\s*\n\s*id: "feedback-\(ok\|accepted\)"\s*\n\s*notVisible:\s*\n\s*id: "lesson-next"/,
      `${file} must reveal Next for accepted feedback as well as correct feedback`,
    );
    assert.match(
      flow,
      /visible:\s*\n\s*id: "feedback-retry"\s*\n\s*notVisible:\s*\n\s*id: "lesson-next"\s*\n\s*commands:\s*\n(?:\s*#[^\n]*\n)*\s*- runFlow:\s*\n\s*when:\s*\n\s*notVisible:\s*\n\s*id: "generated-studio-workspace-native"\s*\n\s*commands:\s*\n\s*- scrollUntilVisible:\s*\n\s*element:\s*\n\s*id: "\(lesson-choice-1\|lesson-scene-attest\|band-check\|studio-send\)"\s*\n\s*direction: UP/,
      // A generated Studio step shows the retry banner too but has no shell
      // choices; it answers its own retry (iOS run 47707721442 shard 1). On
      // Android the banner's reveal can push the whole Studio above the fold,
      // so the scroll also stops on studio-send (#611 50187754080).
      `${file} must reveal an answer control before retrying from a scrolled verdict, except on a generated Studio step`,
    );
    // Next and Done are the column's last elements; centering them exhausts the iOS timeout.
    assert.doesNotMatch(
      flow,
      /- scrollUntilVisible:\s*\n\s*element:\s*\n\s*id: "(\(lesson-next[^"]*|lesson-next|lesson-complete-done)"(?:\s*\n\s*(?:direction|timeout): [^\n]*)*\s*\n\s*centerElement: true/,
      `${file} must not center the bottom-anchored lesson-next / lesson-complete-done reveals`,
    );
  }
});

/**
 * Run 39670593949 (ios small-iphone) and exact-release 42423454839 (android
 * shard 1): header content above the step (representation controls, Why-this-
 * lesson) pushes the step's own control — the Teach card's lesson-advance —
 * below the fold, every tap is visibility-gated, and the walk spins 40 no-op
 * iterations. Every lesson walk must scroll like a learner until a step
 * control shows, BEFORE its taps; never centred (the column's last control).
 * #611 Mobile E2E 50171992660 (android shard 1): under the Learner Stage a
 * long prompt pushed the whole step body, lesson-root-step included, below
 * the fold, so the reveal also opens on learner-stage-frame; steps the
 * Stage draws itself (stage-submit, stage-choice-*) are left out.
 */
test("Maestro lesson walks reveal the current step's control before their visibility-gated taps", () => {
  const reveal =
    /when:\s*\n\s*visible:\s*\n\s*id: "\(lesson-root-step\|learner-stage-frame\)"\s*\n\s*notVisible:\s*\n\s*id: "\(lesson-next\|lesson-advance\|lesson-choice-0\|lesson-speak-attest\|lesson-scene-attest\|lesson-move\|band-check\|feedback-\(ok\|support\|accepted\|retry\)\|teaching-studio-\.\*\|lesson-root-\(welcome\|completed\|error-recoverable\)\|stage-submit\|stage-choice-\.\*\)"\s*\n\s*commands:\s*\n\s*- scrollUntilVisible:\s*\n\s*element:\s*\n\s*id: "\(lesson-next\|lesson-advance\|lesson-choice-0\|lesson-speak-attest\|lesson-scene-attest\|lesson-move\|band-check\)"\s*\n\s*direction: DOWN\s*\n\s*timeout: 10000\s*\n\s*optional: true\s*\n/;
  for (const file of [
    "apps/mobile/.maestro/flows/learner-lesson-complete.yaml",
    "apps/mobile/.maestro/flows/learner-lesson-complete-recovery.yaml",
    "apps/mobile/.maestro/flows/learner-lesson-lock.yaml",
  ]) {
    const flow = read(file);
    const m = reveal.exec(flow);
    assert.ok(m, `${file} must reveal the current step's control when lesson-root-step shows none`);
    const firstAdvanceTap = flow.search(/- tapOn:\s*\n\s*id: "lesson-advance"/);
    assert.ok(firstAdvanceTap > 0, `${file} must tap lesson-advance`);
    assert.ok(m.index < firstAdvanceTap, `${file} must reveal the step control BEFORE the guarded taps`);
  }
});

/**
 * Exact-release 42955897983 (every Android and iOS lane): Nova's lesson
 * opened on the fraction teaching studio, which replaces the step's shell
 * controls. No walk knew the studio's ids, so each spent its 40 iterations
 * on no-ops and failed at the completion wait or the 1200 s cap. Every walk
 * now drives the studio first, through the controls the native studios
 * really expose, and never through an answer key.
 */
test("Maestro lesson walks drive a mounted teaching studio before the shell's own controls", () => {
  const helper = read("apps/mobile/.maestro/helpers/drive-teaching-studio.yaml");
  assert.match(helper, /when:\s*\n\s*visible:\s*\n\s*id: "teaching-studio-\.\*"/, "the helper is a no-op unless a studio is mounted");
  const driven = [
    "teaching-next",
    "teaching-your-turn",
    "teaching-part-0",
    "teaching-check",
    "teaching-guided-next",
    "teaching-claim-yes",
    "teaching-reteach",
    "teaching-done",
  ];
  const fraction = read("apps/mobile/src/components/TeachingStudioNative.tsx");
  const scene = read("apps/mobile/src/components/MathSceneStudioNative.tsx");
  for (const id of driven) {
    assert.ok(helper.includes(`id: "${id}"`), `the helper must drive ${id}`);
    const literal = `testID="${id}"`;
    const templated = "testID={`" + id.replace(/-0$/, "-${i}") + "`}";
    assert.ok(fraction.includes(literal) || fraction.includes(templated), `TeachingStudioNative must expose ${id}`);
  }
  for (const i of [0, 1, 2, 3]) assert.ok(helper.includes(`id: "teaching-choice-${i}"`), `the helper must try scene choice ${i}`);
  assert.ok(scene.includes("testID={`teaching-choice-${i}`}"), "MathSceneStudioNative must expose positional teaching-choice-<i> ids");
  for (const id of ["teaching-next", "teaching-your-turn", "teaching-guided-next", "teaching-claim-yes", "teaching-reteach", "teaching-done", "teaching-guided-right"]) {
    assert.ok(scene.includes(`testID="${id}"`), `MathSceneStudioNative must expose ${id}`);
  }
  // The studio is practice, not assessment: nothing here may skip it or read a key.
  assert.doesNotMatch(helper, /id: "teaching-skip"|inputText|correct/, "the walk works the studio; it never skips it or names a right answer");
  // Scene choices stop as soon as the studio itself says the task is right.
  assert.equal(helper.match(/notVisible:\s*\n\s*id: "\(teaching-check\|teaching-guided-right\)"/g)?.length, 4);
  // Column-ending studio controls are never centred (the same Maestro trap as lesson-next).
  assert.doesNotMatch(
    helper,
    /id: "\(?teaching-(?:next|check|guided-next|reteach|done|claim-yes)[^"]*"(?:\s*\n\s*(?:direction|timeout): [^\n]*)*\s*\n\s*centerElement: true/,
  );

  for (const name of ["learner-lesson-complete", "learner-lesson-complete-recovery", "learner-lesson-lock"]) {
    const flow = read(`apps/mobile/.maestro/flows/${name}.yaml`);
    const calls = flow.match(/- runFlow:\s*\n\s*file: \.\.\/helpers\/drive-teaching-studio\.yaml/g)?.length ?? 0;
    assert.equal(calls, 1, `${name}: the studio helper runs once per iteration`);
    const call = flow.indexOf("../helpers/drive-teaching-studio.yaml");
    const reveal = flow.indexOf('id: "(lesson-root-step|learner-stage-frame)"\n', flow.indexOf("- repeat:"));
    const firstTap = flow.search(/- tapOn:\s*\n\s*id: "lesson-(?:start|next)"\s*\n\s*optional: true/);
    assert.ok(call > flow.indexOf("- repeat:"), `${name}: the studio helper belongs inside the advance loop`);
    assert.ok(call < reveal && call < firstTap, `${name}: the studio is driven before the shell reveal and taps`);
  }
});

/**
 * Mobile E2E run 47560151551 (android shard 1): a generated Studio "mark"
 * step held both lesson walks for all 40 iterations. Its controls were a
 * switch-scan target around plain text, which no finger could press, and
 * carried no contract ids. Every walk now answers it by position, between
 * the teaching studio and the shell's own controls, and never by text.
 */
test("Maestro lesson walks answer a generated Studio task by positional contract ids", () => {
  const helper = read("apps/mobile/.maestro/helpers/drive-generated-studio.yaml");
  assert.match(helper, /when:\s*\n\s*visible:\s*\n\s*id: "generated-studio-workspace-native"/, "the helper is a no-op unless a generated Studio task is mounted");
  for (const id of ["studio-option-0", "studio-tile-.*", "studio-revise", "studio-send"]) assert.ok(helper.includes(`id: "${id}"`), `the helper must use ${id}`);
  assert.doesNotMatch(helper, /\btext:|correct/, "the walk picks by position; it never reads an option or names a right answer");
  // AG1-1: sketch/compose/observe tasks accept fixed learner-written text only — never dynamic env/answer keys.
  for (const m of helper.matchAll(/^\s*-\s*inputText:\s*(.+)$/gm)) {
    const val = m[1].trim();
    assert.match(val, /^"[^$]+"$/, `typed studio response must be a fixed learner string, got ${val}`);
  }
  // Send is only ever tapped armed, and a pick moves only after the server's "not yet".
  assert.match(helper, /- tapOn:\s*\n\s*id: "studio-send"\s*\n\s*enabled: true/);
  assert.match(helper, /visible:\s*\n\s*id: "studio-revise"/);
  const workspace = read("apps/mobile/src/components/lessonShellGeneratedActivity.tsx");
  const surface = read("packages/studio-slices/src/native/StudioWorkSurface.tsx");
  for (const id of ["studio-send", "studio-revise", "studio-hint", "studio-exit", "studio-start-fresh", "activity-send", "activity-skip", "activity-exit"]) {
    assert.ok(workspace.includes(`testID="${id}"`), `the generated workspace must expose ${id}`);
  }
  assert.ok(surface.includes("testID={`studio-option-${index}`}"), "StudioWorkSurface must expose positional studio-option-<i> ids");
  assert.ok(surface.includes("testID={`studio-tile-${studio.options.indexOf(o)}`}"), "StudioWorkSurface must expose positional studio-tile-<i> ids");
  // A ScanTarget is a View with accessibility handlers only: a control built
  // from one around plain Text cannot be pressed. Workspace controls are
  // studio Actions (Pressables) that register with scanning instead.
  assert.doesNotMatch(workspace, /<ScanTarget(?![^>]*asChild)[^>]*>\s*<Text/, "no workspace control may be a ScanTarget around Text");
  const settle = read("apps/mobile/.maestro/helpers/settle-docked-lesson-control.yaml");
  assert.ok(settle.includes("studio-send"), "Send is settled clear of the docked Support bar like every column-ending control");
  assert.match(helper, /- runFlow:\s*\n\s*file: settle-docked-lesson-control\.yaml\s*\n\s*- tapOn:\s*\n\s*id: "studio-send"/, "the Send tap follows the settle");

  for (const name of ["learner-lesson-complete", "learner-lesson-complete-recovery", "learner-lesson-lock"]) {
    const flow = read(`apps/mobile/.maestro/flows/${name}.yaml`);
    const calls = flow.match(/- runFlow:\s*\n\s*file: \.\.\/helpers\/drive-generated-studio\.yaml/g)?.length ?? 0;
    assert.equal(calls, 1, `${name}: the generated Studio helper runs once per iteration`);
    const call = flow.indexOf("../helpers/drive-generated-studio.yaml");
    const teaching = flow.indexOf("../helpers/drive-teaching-studio.yaml");
    const reveal = flow.indexOf('id: "(lesson-root-step|learner-stage-frame)"\n', flow.indexOf("- repeat:"));
    assert.ok(call > teaching, `${name}: after the teaching studio`);
    assert.ok(call < reveal, `${name}: before the shell reveal and taps`);
  }
});

test("all lesson walks submit native band controls initially and after a server retry", () => {
  for (const name of ["learner-lesson-complete", "learner-lesson-complete-recovery", "learner-lesson-lock"]) {
    const flow = read(`apps/mobile/.maestro/flows/${name}.yaml`);
    const calls = [...flow.matchAll(/file: \.\.\/helpers\/submit-lesson-band\.yaml/g)];
    assert.equal(calls.length, 2, `${name}: native band checks must run for first and retry attempts`);
    const retry = flow.indexOf('id: "feedback-retry"');
    assert.ok(calls[0].index! < retry && calls[1].index! > retry, `${name}: both attempt paths must use the helper`);
  }
  const helper = read("apps/mobile/.maestro/helpers/submit-lesson-band.yaml");
  assert.match(helper, /visible:\s*\n\s*id: "band-check"\s*\n\s*enabled: true/);
  assert.match(helper, /tapOn:\s*\n\s*id: "band-adjuster-\.\*-increment"\s*\n\s*enabled: true\s*\n\s*index: 0/);
  assert.match(helper, /tapOn:\s*\n\s*id: "band-check"\s*\n\s*enabled: true\s*\n\s*retryTapIfNoChange: false/);
  assert.doesNotMatch(helper, /lesson-next|lesson-finish-armed|band-revealed-answer/);
  // The helper types only into a band's own answer field, the way a learner
  // would (coordplot arms Check only once an area is typed: exact-release
  // 43492141321). It never types anything read from the screen or a key.
  const typed = [...helper.matchAll(/^\s*-\s*inputText:\s*(.+)$/gm)].map((m) => m[1].trim());
  assert.deepEqual(typed, ['"1"'], "the only typed answer is a fixed learner value");
  assert.match(helper, /tapOn:\s*\n\s*id: "band-coordinate-area-input"[\s\S]*?inputText: "1"\s*\n\s*- extendedWaitUntil:\s*\n\s*visible:\s*\n\s*id: "band-coordinate-area-input"\s*\n\s*text: "1"/);
});

test("the band helper arms every band whose Check starts disabled, and reveals Check from the column gutter", () => {
  const helper = read("apps/mobile/.maestro/helpers/submit-lesson-band.yaml");
  // coordplot: the typed area; evidence: a sentence; print reader: a word.
  for (const control of ["band-coordinate-area-input", "band-evidence-option-0", "band-reader-word-0-0"]) {
    assert.match(helper, new RegExp(`visible:\\s*\\n\\s*id: "${control}"`), `the helper works ${control}`);
  }
  // iOS: dismiss the decimal pad by the field's own label; Android: back.
  assert.match(helper, /platform: iOS\s*\n\s*commands:\s*\n\s*- tapOn:\s*\n\s*id: "band-coordinate-area-label"/);
  assert.match(helper, /platform: Android\s*\n\s*commands:\s*\n\s*- hideKeyboard/);
  // Drags start in the right gutter, never on a band field at the centre.
  assert.match(helper, /swipe:\s*\n\s*start: "97%, 70%"\s*\n\s*end: "97%, 40%"/);
  const walk = read("apps/mobile/.maestro/helpers/walk-lesson-fast.yaml");
  assert.match(walk, /id: "band-\(coordinate-area-input\|evidence-option-0\|reader-word-0-0\)"/, "the fast walk hands a disabled Check to the helper");
  assert.match(walk, /notVisible:\s*\n\s*id: "band-check"\s*\n\s*commands:\s*\n\s*- runFlow:\s*\n\s*when:\s*\n\s*visible:\s*\n\s*id: "band-\(adjuster/, "the fast walk hands a below-the-fold Check to the helper");
  for (const id of ["band-coordinate-area-label", "band-reader-word-"]) {
    const sources = [read("apps/mobile/src/components/stage/band/CoordinatePlaneNative.tsx"), read("apps/mobile/src/components/stage/literacy/ReadingNative.tsx")].join("\n");
    assert.ok(sources.includes(id), `${id} is rendered`);
  }
});

/**
 * Mobile E2E #1635 (49207841560):
 * - ios-shard2 attempt 2 completed the lesson and reached #learner-session-complete
 *   (step-1052), then tapped complete-back-to-today without scrolling it clear of
 *   the absolute-positioned #learner-tabbar, leaving #learner-session-complete on
 *   screen.
 * - ios-small-iphone failed on a tall generated Studio retry step because
 *   generated-studio-workspace-native scrolled above the viewport while
 *   studio-revise / studio-send remained visible, causing the shell-choice retry
 *   scroll to look for lesson-choice-1.
 */
test("Mobile E2E #1635: learner-lesson-complete scrolls complete-back-to-today clear of learner-tabbar and walk-lesson-fast drives generated Studio", () => {
  const flow = read("apps/mobile/.maestro/flows/learner-lesson-complete.yaml");
  assert.match(
    flow,
    /- scrollUntilVisible:\s*\n\s*element:\s*\n\s*id: "complete-back-to-today"\s*\n\s*direction: DOWN[\s\S]*?- scroll\s*\n(?:\s*#[^\n]*\n)*\s*- assertVisible:\s*\n\s*id: "complete-back-to-today"\s*\n\s*- tapOn:\s*\n\s*id: "complete-back-to-today"/,
    "complete-back-to-today must be scrolled clear of the absolute-positioned learner-tabbar before tapping",
  );
  const fast = read("apps/mobile/.maestro/helpers/walk-lesson-fast.yaml");
  assert.match(
    fast,
    /visible:\s*\n\s*id: "generated-studio-workspace-native"\s*\n\s*notVisible:\s*\n\s*id: "lesson-next"\s*\n\s*commands:\s*\n\s*- runFlow:\s*\n\s*file: drive-generated-studio\.yaml/,
    "walk-lesson-fast must drive generated-studio-workspace-native directly instead of bailing to the slow loop",
  );
});


test("lesson walks reveal Start through the shared helper, without a centring scroll that can fail a correct screen", () => {
  const helper = read("apps/mobile/.maestro/helpers/reveal-lesson-start.yaml");
  assert.match(helper, /tapOn:\s*\n\s*id: "lesson-resume-start-fresh"\s*\n\s*- extendedWaitUntil:\s*\n\s*notVisible:\s*\n\s*id: "lesson-resume-offer"\s*\n\s*timeout: 60000/);
  // The required reveal never centres; the centring one is optional.
  const scrolls = [...helper.matchAll(/- scrollUntilVisible:\s*\n\s*element:\s*\n\s*id: "lesson-start"\s*\n\s*direction: DOWN\s*\n\s*timeout: (\d+)((?:\s*\n\s*(?:centerElement|optional): true)*)/g)];
  assert.equal(scrolls.length, 2);
  assert.ok(Number(scrolls[0][1]) >= 60000 && !/centerElement/.test(scrolls[0][2]), "the required reveal is uncentred with a full budget");
  assert.match(scrolls[1][2], /centerElement: true/);
  assert.match(scrolls[1][2], /optional: true/);
  assert.match(helper, /- assertVisible:\s*\n\s*id: "lesson-start"\s*$/);
  for (const name of ["learner-lesson-complete", "learner-lesson-complete-recovery"]) {
    const flow = read(`apps/mobile/.maestro/flows/${name}.yaml`);
    assert.match(flow, /file: \.\.\/helpers\/reveal-lesson-start\.yaml/, `${name}: uses the helper`);
    assert.doesNotMatch(flow, /id: "lesson-start"\s*\n\s*direction: DOWN\s*\n\s*timeout: \d+\s*\n\s*centerElement: true/, `${name}: no required centring scroll for Start`);
    // The lesson still has to start: Start is tapped and the step root follows.
    assert.match(flow, /- tapOn:\s*\n\s*id: "lesson-start"\s*\n[\s\S]*?- extendedWaitUntil:\s*\n\s*visible:\s*\n\s*id: "lesson-root-step"/, `${name}: the lesson really starts`);
  }
});

/**
 * Exact-release 42525438724 (ios small-iphone, 375x667): the Teach card's
 * lesson-advance sat at [35,657][340,716], under the docked Support slot's
 * top edge (y=587). iOS reports clipped scroll rows as visible, so every
 * visibility-gated reveal was skipped and 37 taps landed on the bar. On iOS
 * phones, walks settle these column-ending controls above the slot first.
 */
test("iOS phone lesson walks settle column-ending controls clear of the docked Support bar before tapping", () => {
  const helper = read("apps/mobile/.maestro/helpers/settle-docked-lesson-control.yaml");
  const controls = String.raw`"\(lesson-next\|lesson-advance\|lesson-speak-attest\|lesson-scene-attest\|lesson-move\|band-check\|teaching-next\|teaching-your-turn\|teaching-check\|teaching-guided-next\|teaching-claim-yes\|teaching-reteach\|teaching-done\|studio-send\)"`;
  assert.match(helper, /when:\s*\n\s*platform: iOS\s*\n\s*visible:\s*\n\s*id: "lesson-support-fab-slot"/);
  assert.match(
    helper,
    new RegExp(String.raw`repeat:\s*\n\s*while:\s*\n\s*visible:\s*\n\s*id: ${controls}\s*\n\s*below:\s*\n\s*id: "lesson-support-fab-slot"\s*\n\s*times: 8`),
    "drag while a control's top is under the slot, bounded",
  );
  const drag = /- swipe:\s*\n\s*start: "97%, 75%"\s*\n\s*end: "97%, 45%"\s*\n\s*duration: 1500/g;
  assert.equal(helper.match(drag)?.length, 2, "slow right-gutter drags: one per loop pass plus one to clear a straddling control");
  assert.match(
    helper,
    new RegExp(String.raw`assertNotVisible:\s*\n\s*id: ${controls}\s*\n\s*below:\s*\n\s*id: "lesson-support-fab-slot"`),
  );
  assert.doesNotMatch(helper, /tapOn|childOf|platform: Android/);

  for (const name of ["learner-lesson-complete", "learner-lesson-complete-recovery", "learner-lesson-lock"]) {
    const flow = read(`apps/mobile/.maestro/flows/${name}.yaml`);
    const advanceTaps = flow.match(/- tapOn:\s*\n\s*id: "lesson-advance"/g)?.length ?? 0;
    const settledTaps =
      flow.match(/- runFlow:\s*\n\s*file: \.\.\/helpers\/settle-docked-lesson-control\.yaml\s*\n\s*- tapOn:\s*\n\s*id: "lesson-advance"/g)?.length ?? 0;
    assert.ok(advanceTaps > 0, `${name} must tap lesson-advance`);
    assert.equal(settledTaps, advanceTaps, `${name}: every lesson-advance tap must follow the docked-Support settle`);
  }
  assert.match(
    read("apps/mobile/.maestro/helpers/submit-lesson-band.yaml"),
    /id: "band-check"\s*\n\s*enabled: true\s*\n\s*commands:\s*\n(?:\s*#[^\n]*\n)*\s*- runFlow:\s*\n\s*file: settle-docked-lesson-control\.yaml/,
    "the band branch must settle band-check before its increment and check taps",
  );

  // Dragging to the column end is only safe because these controls END it.
  assert.match(
    read("apps/mobile/src/components/PhoneLessonFrame.tsx"),
    /testID="lesson-phone-column"[\s\S]*<\/KeyboardAwareScrollView>[\s\S]*testID="lesson-support-fab-slot"/,
    "the Support slot must dock below (outside) the lesson scroll column",
  );
  assert.match(
    read("apps/mobile/src/components/lessonShell.tsx"),
    /testID="lesson-advance"[\s\S]{0,300}<\/Pressable>\s*<\/ScanTarget>\s*<\/View>\s*\);\s*\}/,
    "lesson-advance must stay the Teach card's last control",
  );
  const bandDir = "apps/mobile/src/components/stage/band";
  const bandFiles = readdirSync(path.join(repo, bandDir)).filter((f) => f.endsWith(".tsx") && read(`${bandDir}/${f}`).includes('testID="band-check"'));
  assert.ok(bandFiles.length >= 6, `band renderers with band-check: ${bandFiles.length}`);
  for (const f of bandFiles) {
    assert.match(
      read(`${bandDir}/${f}`),
      /testID="band-check"[\s\S]{0,900}?(?:\/>|<\/Pressable>)\s*(?:<\/View>\s*)+\);\s*\}/,
      `${f}: band-check must stay the band card's last control`,
    );
  }
});

/**
 * P04 (nightly 35815707186): learner-lesson-complete sat on
 * lesson-root-error-recoverable while its loop kept tapping no-ops and its
 * completion wait burned another minute. The happy walk now stops at the
 * FIRST error; the adversarial walk makes that error its scenario.
 */
test("the happy lesson walk stops at the first recoverable error, before every step and at the claim", () => {
  const flow = read("apps/mobile/.maestro/flows/learner-lesson-complete.yaml");
  const guard = /- extendedWaitUntil:\s*\n\s*notVisible:\s*\n\s*id: "lesson-root-error-recoverable"\s*\n\s*timeout: 1000/g;
  // Once at the top of every loop iteration, once at the terminal root.
  assert.equal(flow.match(guard)?.length, 2, "the error guard must open the loop body and follow the terminal wait");
  assert.match(
    flow,
    /notVisible:\s*\n\s*id: "lesson-root-completed"\s*\n\s*commands:\s*\n\s*- extendedWaitUntil:\s*\n\s*notVisible:\s*\n\s*id: "lesson-root-error-recoverable"/,
    "the guard is the FIRST command of each iteration",
  );
  assert.match(
    flow,
    /id: "lesson-root-\(completed\|error-recoverable\)"[\s\S]{0,80}timeout: 60000\s*\n- extendedWaitUntil:\s*\n\s*notVisible:\s*\n\s*id: "lesson-root-error-recoverable"[\s\S]{0,700}id: "mastery-ceremony"[\s\S]{0,700}visible: "You did it!\.\*"/,
    "the claim resolves to a terminal root, and the error one fails at once before either completion surface",
  );
});

test("the recovery walk stops BEFORE the claim, then drives loss → retry → restart → reconciliation", () => {
  const flow = read("apps/mobile/.maestro/flows/learner-lesson-complete-recovery.yaml");
  const [header, body] = flow.split(/^---$/m);
  assert.match(header, /- android-only/, "setAirplaneMode is Android-only");
  assert.match(header, /onFlowComplete:\s*\n\s*- setAirplaneMode: disabled/, "the flow restores the radio however it ends");
  // The walk loops only while the SERVER has not armed the finishing Next,
  // and every tap is guarded by the same condition — it never sends the claim.
  assert.match(body, /- repeat:\s*\n\s*while:\s*\n\s*notVisible:\s*\n\s*id: "lesson-finish-armed"/);
  assert.match(
    body,
    /when:\s*\n\s*notVisible:\s*\n\s*id: "lesson-finish-armed"\s*\n\s*commands:\s*\n(?:\s*#[^\n]*\n)*\s*(?:- runFlow:\s*\n\s*when:\s*\n\s*visible:\s*\n\s*id: "lesson-next"\s*\n\s*file: \.\.\/helpers\/settle-docked-lesson-control\.yaml\s*\n\s*)?- tapOn:\s*\n\s*id: "lesson-next"/,
  );
  const at = (needle: string) => {
    const i = body.indexOf(needle);
    assert.ok(i >= 0, `missing step: ${needle}`);
    return i;
  };
  const order = [
    at('id: "lesson-finish-armed"\n    direction: DOWN'),
    at("- setAirplaneMode: enabled"),
    at('- tapOn:\n    id: "(lesson-next|stage-submit)"'),
    at('id: "lesson-complete-sync-queued"'),
    at('id: "lesson-complete-retry"'),
    at("- stopApp\n- launchApp"),
    at("- setAirplaneMode: disabled"),
    at('id: "lesson-root-completed"\n    timeout: 120000'),
    at('visible: "You did it!.*"'),
  ];
  assert.deepEqual([...order].sort((a, b) => a - b), order, "loss → retry → restart → reconciliation, in that order");
  // Queued is re-asserted AFTER the relaunch: the device claim survived the kill.
  assert.ok(body.lastIndexOf('id: "lesson-complete-sync-queued"') > at("- stopApp\n- launchApp"));
  // Never a celebration before the reconnect; never an answer key, never copy of an answer.
  assert.ok(body.indexOf("You did it!") > at("- setAirplaneMode: disabled"));
  assert.ok(!body.includes("lesson-choice-correct"));
  assert.ok(!/inputText/.test(body), "the flow types nothing — it reads no learner text");
});

/**
 * A06 regression tripwire (the behavioural proof lives in the jest suite,
 * components/lesson-shell-w2.test.tsx): the lesson a learner client receives
 * carries no answer key, so nothing in the shell may derive a testID or a
 * style from one. The ONLY key-shaped input a renderer reads is the server's
 * solve-together reveal, threaded from the shared machine by TutorStage.
 */
test("A06: the shell derives nothing from a step's answer key, and the scene fallback never submits one", () => {
  const shell = read("apps/mobile/src/components/lessonShell.tsx");
  assert.ok(!shell.includes("lesson-choice-correct"), "no id may name the right choice, the client no longer knows it");
  for (const keyRead of [/choice\.correct/, /answer\.correct/, /answer\.expected/, /step\.answer\b/, /masteryDelta/]) {
    assert.doesNotMatch(shell, keyRead, `lessonShell must not read the answer key ${keyRead}`);
  }
  // The reveal is read only through the verdict prop, per surface…
  assert.match(shell, /reveal\?\.choiceIndexes/);
  assert.match(shell, /reveal\?\.order/);
  assert.match(shell, /reveal\?\.sceneResponse\?\.value/);
  // …the scene fallback's one action submits an EMPTY scene response…
  assert.match(shell, /onAnswer\(\{ sceneResponse: \{\} \}, "tap"\)/);
  assert.doesNotMatch(shell, /sceneResponse: \{ values:/, "the values-scene fallback must never submit the expected values");
  // …and the stage threads the machine's reveal, never a client-built one.
  const stage = read("apps/mobile/src/screens/TutorStage.tsx");
  assert.match(stage, /reveal=\{session\.reveal\}/);
  assert.ok(!/revealFor\(|correctAnswerFor\(|correctChoiceIndexes\(/.test(stage + shell), "no client-side reveal construction");
});
