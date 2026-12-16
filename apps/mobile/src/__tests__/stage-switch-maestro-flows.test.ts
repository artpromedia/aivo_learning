/**
 * Dual-state (`AIVO_FEATURE_LEARNER_STAGE_V1` OFF and ON) simulator proof for
 * every Mobile E2E Maestro flow affected by the bounded Learner Stage frame
 * (D23).
 *
 * Each case parses the real YAML commands from `apps/mobile/.maestro/**` and
 * runs them through `MaestroSim` against two screen models derived from
 * `TutorStage.tsx`, `LearnerStageFrame.native.tsx`, `LearnerStageHost.native.tsx`,
 * `LearnerAppLayout.tsx`, `TodayTasks.tsx`, `MasteryCeremony.tsx`, and
 * `Complete.tsx`:
 *   - `stageEnabled = false` (legacy frame: `lesson-exit`, `"Step X of Y"`,
 *     `today-plan-root`, `lesson-next`, `You did it!`, `lesson-complete-done`,
 *     `learner-session-complete`, `complete-back-to-today`, `nav-tab-home`)
 *   - `stageEnabled = true` (bounded stage frame: `learner-stage-frame`, `exit`,
 *     `"X / Y"`, `today-tasks`, `learner-stage-runtime` + `stage-choice-*` +
 *     `stage-submit` on eligible steps, `mastery-ceremony` + `ceremony-done`,
 *     and `stageOnly = true` hiding `nav-tab-home` during a lesson)
 *
 * This proves flow logic in both switch states without deleting flows or
 * weakening assertions. It does NOT replace an Android emulator or iOS
 * simulator run (documented in the handoff report).
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { parseAllDocuments } from "yaml";
import { FlowFailed, MaestroSim, type Element, type Screen } from "./support/maestro-sim.ts";

const maestro = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../.maestro");
const FILES = [
  "flows/deeplink-stage-homework-mode.yaml",
  "flows/lesson-explainer-preview.yaml",
  "flows/lesson-explainer-video.yaml",
  "flows/learner-lesson-complete.yaml",
  "flows/learner-lesson-complete-recovery.yaml",
  "flows/learner-lesson-lock.yaml",
  "flows/learner-focus-switch-guard.yaml",
  "helpers/walk-lesson-fast.yaml",
  "helpers/drive-teaching-studio.yaml",
  "helpers/drive-generated-studio.yaml",
  "helpers/settle-docked-lesson-control.yaml",
  "helpers/submit-lesson-band.yaml",
  "helpers/certification-open-link.yaml",
];

const parsed: Record<string, unknown[]> = Object.fromEntries(
  FILES.map((rel) => {
    const raw = readFileSync(path.join(maestro, rel), "utf8");
    return [rel.split("/").pop()!, parseAllDocuments(raw).map((d) => d.toJS())];
  }),
);

function commandsOf(fileName: string): unknown[] {
  return parsed[fileName]!.at(-1) as unknown[];
}

function indexOfCommand(commands: unknown[], predicate: (cmd: unknown) => boolean): number {
  const idx = commands.findIndex(predicate);
  assert.ok(idx >= 0, "expected anchor command in flow");
  return idx;
}

/**
 * Models `deeplink-stage-homework-mode.yaml`: starts on learner home
 * (`today-plan-root` when stage OFF, `today-tasks` when stage ON) and moves
 * into `TutorStage` on `openLink(".../learner/stage/nova?mode=homework")`.
 */
class DeepLinkHomeworkScreen implements Screen {
  inStage = false;
  private readonly stageEnabled: boolean;
  private readonly stuckOnHome: boolean;
  constructor(stageEnabled: boolean, stuckOnHome = false) {
    this.stageEnabled = stageEnabled;
    this.stuckOnHome = stuckOnHome;
  }

  elements(): Element[] {
    if (!this.inStage) {
      return this.stageEnabled
        ? [{ id: "shell-body-learner" }, { id: "today-tasks" }, { id: "today-primary" }]
        : [{ id: "shell-body-learner" }, { id: "today-plan-root" }];
    }
    return this.stageEnabled
      ? [
          { id: "learner-stage-frame" },
          { id: "exit", text: "Exit", enabled: true },
          { id: "lesson-shell-root" },
          { id: "lesson-root-welcome" },
        ]
      : [
          { id: "lesson-exit", text: "Exit", enabled: true },
          { id: "lesson-shell-root" },
          { id: "lesson-root-welcome" },
        ];
  }
  tap() {}
  scroll() {}
  swipe() {}
  openLink(link: string) {
    if (!this.stuckOnHome && link.includes("/learner/stage/nova?mode=homework")) {
      this.inStage = true;
    }
  }
}

test("deeplink-stage-homework-mode passes with learner stage OFF and ON, and fails if stuck on today-tasks", () => {
  const cmds = commandsOf("deeplink-stage-homework-mode.yaml");
  const openAt = indexOfCommand(cmds, (c) => typeof c === "object" && c !== null && "openLink" in c);
  const tail = cmds.slice(openAt);

  for (const stageEnabled of [false, true]) {
    const screen = new DeepLinkHomeworkScreen(stageEnabled);
    const sim = new MaestroSim({ platform: "Android", screen, files: parsed });
    sim.runCommands(tail);
    assert.equal(screen.inStage, true, `stageEnabled=${stageEnabled}: deep link reached stage`);
  }

  // Negative check: staying on today-tasks when stageEnabled=true must fail!
  const stuckScreen = new DeepLinkHomeworkScreen(true, true);
  const stuckSim = new MaestroSim({ platform: "Android", screen: stuckScreen, files: parsed });
  assert.throws(() => stuckSim.runCommands(tail), FlowFailed);
});

/** Models the post-explainer "Start lesson" transition in both stage states. */
class ExplainerStartScreen implements Screen {
  started = false;
  private readonly stageEnabled: boolean;
  constructor(stageEnabled: boolean) {
    this.stageEnabled = stageEnabled;
  }
  elements(): Element[] {
    if (!this.started) {
      return [
        { id: "lesson-shell-root" },
        { id: "lesson-root-welcome" },
        { id: "lesson-start", text: "Start lesson", enabled: true },
      ];
    }
    return this.stageEnabled
      ? [
          { id: "learner-stage-frame" },
          { id: "exit", text: "Exit", enabled: true },
          { text: "2 / 8" },
          { id: "lesson-shell-root" },
          { id: "lesson-root-step" },
        ]
      : [
          { id: "lesson-exit", text: "Exit", enabled: true },
          { text: "Step 2 of 8" },
          { id: "lesson-shell-root" },
          { id: "lesson-root-step" },
        ];
  }
  tap(el: Element) {
    if (el.text === "Start lesson" || el.id === "lesson-start") this.started = true;
  }
  scroll() {}
  swipe() {}
}

for (const flowName of ["lesson-explainer-preview.yaml", "lesson-explainer-video.yaml"]) {
  test(`${flowName} starts the lesson with learner stage OFF and ON`, () => {
    const cmds = commandsOf(flowName);
    const startAt = indexOfCommand(
      cmds,
      (c) => typeof c === "object" && c !== null && (c as Record<string, unknown>).tapOn === "Start lesson",
    );
    const tail = cmds.slice(startAt);

    for (const stageEnabled of [false, true]) {
      const screen = new ExplainerStartScreen(stageEnabled);
      const sim = new MaestroSim({ platform: "Android", screen, files: parsed });
      sim.runCommands(tail);
      assert.equal(screen.started, true, `${flowName} stageEnabled=${stageEnabled}`);
    }
  });
}

/**
 * Models a multi-step lesson + completion flow for `learner-lesson-complete`,
 * `learner-lesson-complete-recovery`, and `learner-lesson-lock`:
 *   - Step 0: Teach step (`lesson-advance`)
 *   - Step 1: Multiple-choice step — legacy `lesson-choice-0`/`lesson-next`
 *     when `stageEnabled=false`, OR `LearnerStageWorkspace` (`stage-choice-a`,
 *     `stage-choice-b`, `stage-submit`) when `stageEnabled=true` and `eligibleStage=true`
 *   - Completion: `CompleteCard` + `LegacyComplete` when `stageEnabled=false`;
 *     `MasteryCeremony` (`mastery-ceremony` + `ceremony-done` -> `today-tasks`)
 *     when `stageEnabled=true`.
 */
class DualStateLessonScreen implements Screen {
  step = 0; // 0 = teach, 1 = choice, 2 = completed, 3 = legacy Complete screen, 4 = home
  selectedStageOption: string | null = null;
  awaitingNext = false;
  lockEngaged = true;
  private readonly stageEnabled: boolean;
  private readonly opts: { eligibleFinalStep?: boolean; finishArmed?: boolean; learnerName?: string };

  constructor(
    stageEnabled: boolean,
    opts: { eligibleFinalStep?: boolean; finishArmed?: boolean; learnerName?: string } = {},
  ) {
    this.stageEnabled = stageEnabled;
    this.opts = opts;
  }

  elements(): Element[] {
    const out: Element[] = [];
    if (this.step === 4) {
      out.push({ id: "shell-body-learner" });
      out.push(this.stageEnabled ? { id: "today-tasks" } : { id: "today-plan-root" });
      return out;
    }
    if (this.step === 3) {
      // Legacy Complete screen (stageEnabled=false only)
      out.push(
        { id: "learner-session-complete" },
        { text: "Here's what you worked through" },
        { text: `Great job, ${this.opts.learnerName ?? "Maya"}!` },
        { id: "complete-back-to-today", text: "Back to Today", enabled: true },
      );
      return out;
    }

    if (this.stageEnabled) {
      out.push({ id: "learner-stage-frame" }, { id: "exit", text: "Exit", enabled: true });
      if (this.step < 2) out.push({ text: `${this.step + 1} / 2` });
    } else {
      out.push({ id: "lesson-exit", text: "Exit", enabled: true });
      if (this.step < 2) out.push({ text: `Step ${this.step + 1} of 2` });
    }
    if (this.lockEngaged && this.step < 2) {
      out.push({ id: "lesson-lock-pill", text: "Lesson Lock on", enabled: true });
    }
    out.push({ id: "lesson-shell-root" });

    if (this.step === 2) {
      out.push({ id: "lesson-root-completed" });
      if (this.stageEnabled) {
        out.push(
          { id: "mastery-ceremony" },
          { id: "ceremony-done", text: "Done", enabled: true },
        );
      } else {
        out.push(
          { text: "You did it!" },
          { id: "complete-review-later", text: "Review this lesson later" },
          { id: "lesson-complete-done", text: "Done", enabled: true },
        );
      }
      return out;
    }

    out.push({ id: this.awaitingNext ? "lesson-root-feedback" : "lesson-root-step" });
    if (this.step === 0) {
      out.push({ id: "lesson-advance", text: "Got it, next", enabled: true });
      return out;
    }

    // Step 1: choice step (final step)
    const useStageWorkspace = this.stageEnabled && this.opts.eligibleFinalStep === true;
    if (useStageWorkspace) {
      out.push(
        { id: "learner-stage-runtime" },
        {
          id: "stage-choice-a",
          text: "Option A",
          enabled: !this.awaitingNext,
          selected: this.selectedStageOption === "a",
        },
        {
          id: "stage-choice-b",
          text: "Option B",
          enabled: !this.awaitingNext,
          selected: this.selectedStageOption === "b",
        },
      );
      if (this.awaitingNext && this.opts.finishArmed) {
        out.push({ id: "lesson-finish-armed" });
      }
      out.push({
        id: "stage-submit",
        text: this.awaitingNext ? "Next" : "Check",
        enabled: this.awaitingNext || this.selectedStageOption !== null,
      });
      return out;
    }

    out.push(
      { id: "lesson-choice-0", text: "Choice 0", enabled: !this.awaitingNext },
      { id: "lesson-choice-1", text: "Choice 1", enabled: !this.awaitingNext },
    );
    if (this.awaitingNext) {
      out.push({ id: "feedback-ok", text: "Nice work!" });
      if (this.opts.finishArmed) out.push({ id: "lesson-finish-armed" });
      out.push({ id: "lesson-next", text: "Next", enabled: true });
    }
    return out;
  }

  tap(el: Element) {
    if (el.id === "lesson-advance" && this.step === 0) {
      this.step = 1;
      return;
    }
    if (el.id === "lesson-choice-0" && this.step === 1 && !this.awaitingNext) {
      this.awaitingNext = true;
      return;
    }
    if (el.id === "stage-choice-a" || el.id === "stage-choice-b") {
      if (!this.awaitingNext) this.selectedStageOption = el.id.slice("stage-choice-".length);
      return;
    }
    if (el.id === "stage-submit" && this.step === 1) {
      if (!this.awaitingNext && this.selectedStageOption !== null) {
        this.awaitingNext = true;
      } else if (this.awaitingNext) {
        this.step = 2;
        this.lockEngaged = false;
      }
      return;
    }
    if (el.id === "lesson-next" && this.step === 1 && this.awaitingNext) {
      this.step = 2;
      this.lockEngaged = false;
      return;
    }
    if (el.id === "lesson-complete-done" && this.step === 2 && !this.stageEnabled) {
      this.step = 3;
      return;
    }
    if (el.id === "complete-back-to-today" && this.step === 3 && !this.stageEnabled) {
      this.step = 4;
      return;
    }
    if (el.id === "ceremony-done" && this.step === 2 && this.stageEnabled) {
      this.step = 4;
      return;
    }
  }
  scroll() {}
  swipe() {}
}

test("learner-lesson-complete walks and exits cleanly with stage OFF, stage ON (legacy step), and stage ON (eligible stage workspace)", () => {
  const cmds = commandsOf("learner-lesson-complete.yaml");
  const fastAt = indexOfCommand(
    cmds,
    (c) =>
      typeof c === "object" &&
      c !== null &&
      "runFlow" in c &&
      (c as { runFlow?: { file?: string } }).runFlow?.file === "../helpers/walk-lesson-fast.yaml",
  );
  const tail = cmds.slice(fastAt);

  for (const [label, stageEnabled, eligibleFinalStep] of [
    ["stage OFF", false, false],
    ["stage ON (non-eligible step)", true, false],
    ["stage ON (eligible stage workspace)", true, true],
  ] as const) {
    const screen = new DualStateLessonScreen(stageEnabled, { eligibleFinalStep, learnerName: "Maya" });
    const sim = new MaestroSim({
      platform: "Android",
      screen,
      files: parsed,
      env: { MAESTRO_LEARNER_NAME: "Maya" },
    });
    sim.runCommands(tail);
    assert.equal(screen.step, 4, `${label}: reached home after completion`);
  }
});

test("learner-lesson-complete-recovery walks to lesson-finish-armed and reconciles in stage OFF and stage ON", () => {
  const cmds = commandsOf("learner-lesson-complete-recovery.yaml");
  const fastAt = indexOfCommand(
    cmds,
    (c) =>
      typeof c === "object" &&
      c !== null &&
      "runFlow" in c &&
      (c as { runFlow?: { file?: string } }).runFlow?.file === "../helpers/walk-lesson-fast.yaml",
  );
  const airplaneAt = indexOfCommand(cmds, (c) => typeof c === "object" && c !== null && "setAirplaneMode" in c);
  const walkSlice = cmds.slice(fastAt, airplaneAt);

  const reconnectAt = indexOfCommand(
    cmds,
    (c) =>
      typeof c === "object" &&
      c !== null &&
      "setAirplaneMode" in c &&
      (c as { setAirplaneMode?: string }).setAirplaneMode === "disabled",
  );
  const reconcileSlice = cmds.slice(reconnectAt + 1);

  for (const [label, stageEnabled, eligibleFinalStep] of [
    ["stage OFF", false, false],
    ["stage ON (non-eligible)", true, false],
    ["stage ON (eligible stage workspace)", true, true],
  ] as const) {
    const screen = new DualStateLessonScreen(stageEnabled, { eligibleFinalStep, finishArmed: true });
    const sim = new MaestroSim({ platform: "Android", screen, files: parsed });
    sim.runCommands(walkSlice);
    assert.equal(screen.step, 1, `${label}: stopped before completing final step`);
    assert.equal(screen.awaitingNext, true, `${label}: final step is armed`);

    // Simulate final tap & reconnect completing the lesson on server.
    screen.step = 2;
    sim.runCommands(reconcileSlice);
    assert.equal(screen.step, 2, `${label}: reconciled terminal completion`);
  }
});

test("learner-lesson-lock checks active lesson, walks to completion, and exits with stage OFF and ON", () => {
  const cmds = commandsOf("learner-lesson-lock.yaml");
  const pressHomeAt = indexOfCommand(cmds, (c) => typeof c === "object" && c !== null && "pressKey" in c);
  const pillTapAt = indexOfCommand(
    cmds,
    (c) =>
      typeof c === "object" &&
      c !== null &&
      "tapOn" in c &&
      typeof (c as { tapOn?: { id?: string } }).tapOn === "object" &&
      (c as { tapOn?: { id?: string } }).tapOn?.id === "lesson-lock-pill",
  );
  const headerAssertSlice = cmds.slice(pressHomeAt + 1, pillTapAt);

  const repeatAt = indexOfCommand(cmds, (c) => typeof c === "object" && c !== null && "repeat" in c);
  const walkAndFinishSlice = cmds.slice(repeatAt);

  for (const [label, stageEnabled, eligibleFinalStep] of [
    ["stage OFF", false, false],
    ["stage ON (non-eligible)", true, false],
    ["stage ON (eligible stage workspace)", true, true],
  ] as const) {
    const screen = new DualStateLessonScreen(stageEnabled, { eligibleFinalStep });
    const sim = new MaestroSim({ platform: "Android", screen, files: parsed });
    sim.runCommands(headerAssertSlice);
    sim.runCommands(walkAndFinishSlice);
    assert.equal(screen.lockEngaged, false, `${label}: completion released lock`);
    assert.ok(screen.step >= 3, `${label}: tapped completion Done`);
  }
});

/** Models `learner-focus-switch-guard.yaml` with stage OFF (`nav-tab-home` visible) and stage ON (`stageOnly` hides nav bar). */
class FocusGuardLessonScreen implements Screen {
  blockedOpen = false;
  hintShown = false;
  iosOpenDialog = false;
  scanIdx = 0;
  private readonly stageEnabled: boolean;
  private readonly requireIosOpenDialog: boolean;

  constructor(stageEnabled: boolean, requireIosOpenDialog = false) {
    this.stageEnabled = stageEnabled;
    this.requireIosOpenDialog = requireIosOpenDialog;
  }

  elements(): Element[] {
    if (this.iosOpenDialog) {
      return [
        { text: 'Open in "Aivo Learning"?' },
        { text: "Cancel", enabled: true },
        { text: "Open", enabled: true },
      ];
    }
    const out: Element[] = [
      { id: "focus-status-chip", text: "Focus active" },
      { id: "lesson-shell-root" },
      { id: "lesson-root-step" },
    ];
    if (!this.stageEnabled) {
      out.push({ id: "nav-tab-home", text: "Today", enabled: true });
    } else {
      out.push({ id: "learner-stage-frame" }, { id: "exit", text: "Exit", enabled: true });
    }
    if (this.blockedOpen) {
      out.push(
        { id: "focus-blocked-card" },
        { id: "switch-scan-bar-inline" },
        { id: "switch-scan-next", enabled: true },
        { id: "switch-scan-select", enabled: true },
      );
      if (this.hintShown) out.push({ id: "focus-blocked-hint" });
    }
    return out;
  }

  tap(el: Element) {
    if (this.iosOpenDialog && el.text === "Open") {
      this.iosOpenDialog = false;
      this.blockedOpen = true;
      return;
    }
    if (el.id === "nav-tab-home") {
      this.blockedOpen = true;
      return;
    }
    if (el.id === "switch-scan-next") {
      this.scanIdx = (this.scanIdx + 1) % 2;
      return;
    }
    if (el.id === "switch-scan-select") {
      if (!this.hintShown && this.scanIdx === 1) {
        this.hintShown = true;
      } else {
        this.blockedOpen = false;
      }
    }
  }

  openLink(link: string) {
    if (link.startsWith("aivo://learner")) {
      if (this.requireIosOpenDialog) {
        this.iosOpenDialog = true;
      } else {
        this.blockedOpen = true;
      }
    }
  }

  scroll() {}
  swipe() {}
}

test("E4: walk-lesson-fast picks the second stage choice (index 1) on retry when choice 0 is wrong", () => {
  const cmds = commandsOf("walk-lesson-fast.yaml");
  let attempts = 0;
  let picked: string[] = [];
  let selected: string | null = null;
  let awaitingNext = false;
  let done = false;
  const screen: Screen = {
    elements() {
      if (done) return [{ id: "lesson-root-completed" }];
      const out: Element[] = [
        { id: "learner-stage-frame" },
        { id: "lesson-shell-root" },
        { id: "lesson-root-step" },
        { id: "learner-stage-runtime" },
        { id: "stage-choice-a", text: "Choice A", enabled: !awaitingNext },
        { id: "stage-choice-b", text: "Choice B", enabled: !awaitingNext },
        {
          id: "stage-submit",
          text: awaitingNext ? "Next" : "Check",
          enabled: awaitingNext || selected !== null,
        },
      ];
      return out;
    },
    tap(el) {
      if (el.id === "stage-choice-a" || el.id === "stage-choice-b") {
        selected = el.id;
        picked.push(el.id);
        return;
      }
      if (el.id === "stage-submit") {
        if (awaitingNext) {
          done = true;
        } else if (selected === "stage-choice-b") {
          awaitingNext = true;
        } else {
          attempts += 1;
          selected = null;
        }
      }
    },
    scroll() {},
    swipe() {},
  };
  const sim = new MaestroSim({
    platform: "Android",
    screen,
    files: parsed,
    env: { LESSON_STOP_ID: "lesson-root-completed" },
  });
  sim.runCommands(cmds);
  assert.equal(done, true, "walk-lesson-fast must complete after retrying with choice 1");
  assert.equal(attempts, 1, "first choice was wrong once");
  assert.deepEqual(picked, ["stage-choice-a", "stage-choice-b"], "retry must tap choice index 1, not index 0 again");
});

test("learner-focus-switch-guard triggers FocusBlockedCard with stage OFF and stage ON on Android and iOS (E4)", () => {
  const cmds = commandsOf("learner-focus-switch-guard.yaml");
  const focusChipAt = indexOfCommand(
    cmds,
    (c) =>
      typeof c === "object" &&
      c !== null &&
      "extendedWaitUntil" in c &&
      JSON.stringify(c).includes("focus-status-chip"),
  );
  const tail = cmds.slice(focusChipAt);

  for (const platform of ["Android", "iOS"] as const) {
    for (const stageEnabled of [false, true]) {
      const screen = new FocusGuardLessonScreen(stageEnabled, platform === "iOS");
      const sim = new MaestroSim({ platform, screen, files: parsed });
      sim.runCommands(tail);
      assert.equal(screen.hintShown, true, `${platform} stageEnabled=${stageEnabled}: visited grown-up hint`);
      assert.equal(screen.blockedOpen, false, `${platform} stageEnabled=${stageEnabled}: dismissed focus guard`);
    }
  }
});
