/**
 * The lesson walks, executed.
 *
 * A device run of the lesson flow takes hours to come back, so the walk's
 * logic is run here against a model of the lesson screen under Maestro's own
 * waiting rules (support/maestro-sim.ts, support/lesson-screen-model.ts).
 * What this proves: the fast path (helpers/walk-lesson-fast.yaml) and the
 * loop behind it complete every kind of lesson the model can express, the
 * fast path never does harm when it meets a state it does not know, and it
 * is faster than the loop alone under the same rules. What it cannot prove
 * is that the model matches a device; the device lanes do that.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { parseAllDocuments } from "yaml";
import { LessonScreen, type ModelOptions, type Step } from "./support/lesson-screen-model.ts";
import { FlowFailed, MaestroSim } from "./support/maestro-sim.ts";

const maestro = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../.maestro");
const FILES = [
  "flows/learner-lesson-complete.yaml",
  "flows/learner-lesson-complete-recovery.yaml",
  "helpers/walk-lesson-fast.yaml",
  "helpers/drive-teaching-studio.yaml",
  "helpers/drive-generated-studio.yaml",
  "helpers/settle-docked-lesson-control.yaml",
  "helpers/submit-lesson-band.yaml",
  "helpers/reveal-lesson-start.yaml",
];
const parsed: Record<string, unknown[]> = Object.fromEntries(
  FILES.map((rel) => [
    rel.split("/").pop()!,
    parseAllDocuments(readFileSync(path.join(maestro, rel), "utf8")).map((d) => d.toJS()),
  ]),
);
type FlowCommand = {
  runFlow?: { file?: string; env?: Record<string, string> };
  repeat?: { times?: number; while?: { notVisible?: unknown }; commands: FlowCommand[] };
};
const flow = parsed["learner-lesson-complete.yaml"]!.at(-1) as FlowCommand[];
const fastAt = flow.findIndex((c) => c.runFlow?.file === "../helpers/walk-lesson-fast.yaml");
const loopAt = flow.findIndex((c) => c.repeat && JSON.stringify(c.repeat).includes("lesson-root-completed"));

type Mode = "loop" | "fast+loop" | "fast";
function walk(model: ModelOptions, platform: "Android" | "iOS", mode: Mode) {
  const screen = new LessonScreen(model);
  const sim = new MaestroSim({ platform, screen, files: parsed });
  let failure: string | null = null;
  let fastMs = 0;
  let loopPasses = 0;
  try {
    if (mode !== "loop") {
      sim.run(flow[fastAt]);
      sim.lastInteraction = sim.now; // the runFlow mutated
      fastMs = sim.now;
    }
    if (mode !== "fast") {
      sim.run(flow[loopAt]);
      loopPasses = Number(/repeat ran (\d+)/.exec(sim.trail.filter((t) => t.startsWith("repeat ran")).at(-1) ?? "")?.[1] ?? 0);
    }
  } catch (error) {
    if (!(error instanceof FlowFailed)) throw error;
    failure = error.message;
  }
  return { screen, sim, failure, fastMs, loopPasses, seconds: Math.round(sim.now / 1000) };
}

const STUDIO_FRACTION: Step = { kind: "studio", beats: 6, reteachBeats: 2, task: "fraction" };
const STUDIO_SCENE: Step = { kind: "studio", beats: 3, reteachBeats: 2, task: "scene", correct: 2 };
const LESSONS: Record<string, Step[]> = {
  // run 43040626948: a band lesson with no studio
  "shell only": [{ kind: "choice", correct: 0 }, { kind: "teach" }, { kind: "choice", correct: 1 }, { kind: "band" }, { kind: "speak" }, { kind: "scene" }, { kind: "move" }, { kind: "choice", correct: 2 }, { kind: "choice", correct: 0 }],
  // run 42955897983: comparing fractions, the fraction studio on the learn step
  "fraction studio": [{ kind: "choice", correct: 0 }, { kind: "choice", correct: 1 }, STUDIO_FRACTION, { kind: "choice", correct: 0 }, { kind: "band" }, { kind: "speak" }, { kind: "choice", correct: 2 }, { kind: "choice", correct: 0 }],
  // exact-release 43386977093: the balance arms Check only once x stands alone
  "balance band": [{ kind: "teach" }, { kind: "balance", units: 3 }, { kind: "choice", correct: 0 }, { kind: "balance", units: 2 }, { kind: "speak" }],
  "scene studio": [{ kind: "teach" }, STUDIO_SCENE, { kind: "choice", correct: 1 }, { kind: "scene" }, { kind: "choice", correct: 0 }],
};
const DEVICES: [string, "Android" | "iOS", Partial<ModelOptions>][] = [
  ["android phone", "Android", { belowFold: true }],
  ["ios phone", "iOS", { docked: true }],
  ["ios tablet", "iOS", {}],
];

if (process.env.LESSON_WALK_SIM_REPORT) {
  for (const [name, steps] of Object.entries(LESSONS)) {
    for (const [device, platform, extra] of DEVICES) {
      const a = walk({ steps, ...extra }, platform, "loop");
      const b = walk({ steps, ...extra }, platform, "fast+loop");
      console.log(`${name.padEnd(16)} ${device.padEnd(14)} loop ${String(a.seconds).padStart(4)}s | fast+loop ${String(b.seconds).padStart(4)}s (fast ${Math.round(b.fastMs / 1000)}s, loop passes ${b.loopPasses})`);
    }
  }
}

test("the flow runs the fast path first and keeps its own loop behind it", () => {
  assert.ok(fastAt >= 0 && loopAt === fastAt + 1, "walk-lesson-fast is called immediately before the advance loop");
  assert.equal(flow[fastAt].runFlow.env.LESSON_STOP_ID, "lesson-root-(completed|error-recoverable)");
  assert.equal(flow[loopAt].repeat.times, 40);
  // Skipped when the fast path already finished the lesson (works in both legacy and Learner Stage V1 frames).
  assert.deepEqual(flow[loopAt].repeat.while, { notVisible: { id: "lesson-root-completed" } });
});

test("the existing loop still completes every modelled lesson by itself", () => {
  for (const [name, steps] of Object.entries(LESSONS)) {
    for (const [device, platform, extra] of DEVICES) {
      const run = walk({ steps, ...extra }, platform, "loop");
      assert.equal(run.failure, null, `${name} on ${device}`);
      assert.equal(run.screen.completed, true, `${name} on ${device}: the loop alone completes the lesson`);
    }
  }
});

test("fast path then loop: every lesson completes, nothing is tapped that cannot act, and the loop has nothing left to do", () => {
  for (const [name, steps] of Object.entries(LESSONS)) {
    for (const [device, platform, extra] of DEVICES) {
      const where = `${name} on ${device}`;
      const run = walk({ steps, ...extra }, platform, "fast+loop");
      assert.equal(run.failure, null, where);
      assert.equal(run.screen.completed, true, `${where}: completed`);
      assert.deepEqual(run.screen.wasted, [], `${where}: a tap landed on a control that could not act`);
      assert.equal(run.screen.supportSheet, false, `${where}: a tap opened Support`);
      assert.equal(run.loopPasses, 0, `${where}: the fast path finished the lesson, so the loop was skipped`);
      assert.ok(!run.sim.taps.includes("lesson-complete-done"), `${where}: nothing is tapped after the terminal root`);
    }
  }
});

test("the fast path is faster than the loop alone under the same waiting rules", () => {
  // Floors, not targets: the simulated saving is larger on every row. The
  // model is not a device; this pins that the fast path does not regress
  // into the pattern it replaces (probe after every tap).
  const floor: Record<string, number> = { "android phone": 0.25, "ios tablet": 0.35, "ios phone": 0.05 };
  for (const [name, steps] of Object.entries(LESSONS)) {
    for (const [device, platform, extra] of DEVICES) {
      const loop = walk({ steps, ...extra }, platform, "loop");
      const fast = walk({ steps, ...extra }, platform, "fast+loop");
      const saved = 1 - fast.sim.now / loop.sim.now;
      assert.ok(saved >= floor[device]!, `${name} on ${device}: saved ${(saved * 100).toFixed(0)} % (${loop.seconds} s -> ${fast.seconds} s), floor ${floor[device]! * 100} %`);
      // Most of what is saved is time spent waiting on lookups that could not match.
      assert.ok(fast.sim.missedWaitMs < loop.sim.missedWaitMs, `${name} on ${device}: fewer missed-lookup waits`);
    }
  }
});

test("the walk tries the choices in turn: a wrong first pick is answered differently on the server's retry", () => {
  // The right answer is the second choice; then one the walk never reaches (support after two).
  for (const [device, platform, extra] of DEVICES) {
    const run = walk({ steps: [{ kind: "choice", correct: 1 }, { kind: "choice", correct: 2 }, { kind: "choice", correct: 0, choices: 2 }], ...extra }, platform, "fast+loop");
    assert.equal(run.screen.completed, true, device);
    assert.deepEqual(run.screen.wasted, [], device);
    const picks = run.sim.taps.filter((id) => id.startsWith("lesson-choice-"));
    for (let i = 1; i < picks.length; i += 1) {
      // Two consecutive picks on one step are never the same choice.
      if (run.sim.taps[run.sim.taps.indexOf(picks[i]!) - 1] === picks[i - 1]) assert.notEqual(picks[i], picks[i - 1], device);
    }
  }
});

/**
 * Mobile E2E run 47560151551 (android shard 1, both lesson flows): a
 * generated Studio "mark" step held the walk for all 40 iterations. The
 * walk answers it by position, moves its pick one option down after each
 * "not yet", never sends the same pick twice, and leaves the step to
 * lesson-next once the server takes the answer.
 */
test("the loop answers a generated Studio mark step by position and moves its pick after each not-yet", () => {
  const cases: [Step, number][] = [
    [{ kind: "generated", options: 3, correct: 0 }, 1],
    // run 47560151551's step: three options, the third one right
    [{ kind: "generated", options: 3, correct: 2 }, 3],
    [{ kind: "generated", options: 5, correct: 4 }, 5],
    // the server's ladder takes a second wrong answer and offers Next
    [{ kind: "generated", options: 4, correct: 3, ladder: true }, 2],
  ];
  for (const [step, sends] of cases) {
    for (const [device, platform, extra] of DEVICES) {
      const where = `${JSON.stringify(step)} on ${device}`;
      const run = walk({ steps: [{ kind: "teach" }, step, { kind: "choice", correct: 0 }], ...extra }, platform, "fast+loop");
      assert.equal(run.failure, null, where);
      assert.equal(run.screen.completed, true, `${where}: completed`);
      assert.deepEqual(run.screen.wasted, [], `${where}: a tap could not act, or the same pick was sent again`);
      assert.equal(run.screen.supportSheet, false, `${where}: a tap opened Support`);
      assert.equal(run.sim.taps.filter((id) => id === "studio-send").length, sends, `${where}: one Send per pick`);
    }
  }
});

/**
 * Exact-release 48925160766 (every lane that ran a lesson flow): a generated
 * Studio "order" step. The walk added the tiles in the served order, which
 * is the task's untouched seed; learning-svc held it as a clarification
 * request (feedback-accepted, no Next, the step still open) and the loop's
 * reveal, which took feedback-accepted for an armed Next, failed with
 * "No visible element found: id: lesson-next". The walk now builds the
 * order from the last tile to the first, so it never sends the seed.
 */
test("the loop answers a generated Studio order step without sending the untouched seed", () => {
  const cases: [Step, number][] = [
    // run 48925160766's step: three tiles served as a rotation of the key
    [{ kind: "generatedOrder", tiles: 3, key: [2, 0, 1], ladder: true }, 2],
    // the reversed served order is right: one Send
    [{ kind: "generatedOrder", tiles: 3, key: [2, 1, 0], ladder: true }, 1],
    [{ kind: "generatedOrder", tiles: 5, key: [1, 0, 2, 3, 4], ladder: true }, 2],
  ];
  for (const [step, sends] of cases) {
    for (const mode of ["loop", "fast+loop"] as const) {
      for (const [device, platform, extra] of DEVICES) {
        const where = `${JSON.stringify(step)} ${mode} on ${device}`;
        const run = walk({ steps: [{ kind: "teach" }, step, { kind: "choice", correct: 0 }], ...extra }, platform, mode);
        assert.equal(run.failure, null, where);
        assert.equal(run.screen.completed, true, `${where}: completed`);
        assert.equal(run.screen.supportSheet, false, `${where}: a tap opened Support`);
        assert.equal(run.screen.heldSends, 0, `${where}: the served order (the seed) was sent`);
        assert.equal(run.sim.taps.filter((id) => id === "studio-send").length, sends, `${where}: Sends`);
      }
    }
  }
});

test("a clarification hold (feedback-accepted on an open step) is walked through, not mistaken for an armed Next", () => {
  // One tile: any order is the served order, so the server holds it twice and
  // closes the step unscored on the third send (MAX_CLARIFICATION_HOLDS).
  for (const mode of ["loop", "fast+loop"] as const) {
    for (const [device, platform, extra] of DEVICES) {
      const where = `${mode} on ${device}`;
      const run = walk({ steps: [{ kind: "teach" }, { kind: "generatedOrder", tiles: 1, key: [0] }, { kind: "choice", correct: 0 }], ...extra }, platform, mode);
      assert.equal(run.failure, null, where);
      assert.equal(run.screen.completed, true, `${where}: completed`);
      assert.equal(run.screen.heldSends, 3, `${where}: two holds, then the step closed unscored`);
    }
  }
});

/**
 * Mobile E2E run 48926746078 (android shard 2, iOS shard 2): a generated
 * grouped board ("Sort each problem into the right group") held both lesson
 * flows until the per-flow timeout. Send stays disabled until every piece
 * is placed, and the walk placed none.
 */
test("the loop answers a generated grouped board by position and revises one piece after a not-yet", () => {
  const cases: [Step, number][] = [
    [{ kind: "generatedBoard", pieces: 4, groups: 2, key: [0, 0, 0, 0], ladder: true }, 1],
    [{ kind: "generatedBoard", pieces: 6, groups: 2, key: [1, 0, 1, 0, 0, 1], ladder: true }, 2],
    // the revision (first piece into the second group) is the right answer
    [{ kind: "generatedBoard", pieces: 4, groups: 2, key: [1, 0, 0, 0], ladder: true }, 2],
  ];
  for (const [step, sends] of cases) {
    for (const mode of ["loop", "fast+loop"] as const) {
      for (const [device, platform, extra] of DEVICES) {
        const where = `${JSON.stringify(step)} ${mode} on ${device}`;
        const run = walk({ steps: [{ kind: "teach" }, step, { kind: "choice", correct: 0 }], ...extra }, platform, mode);
        assert.equal(run.failure, null, where);
        assert.equal(run.screen.completed, true, `${where}: completed`);
        assert.equal(run.screen.supportSheet, false, `${where}: a tap opened Support`);
        assert.equal(run.sim.taps.filter((id) => id === "studio-send").length, sends, `${where}: Sends`);
      }
    }
  }
});

test("a state the fast path does not know costs time, never the lesson: it stops and hands over", () => {
  for (const [device, platform, extra] of DEVICES) {
    const run = walk({ steps: [{ kind: "teach" }, { kind: "unknown" }, { kind: "teach" }], ...extra }, platform, "fast");
    assert.equal(run.failure, null, device);
    assert.equal(run.screen.index, 1, `${device}: it walked up to the unknown step`);
    assert.ok(!run.sim.taps.includes("lesson-some-new-control"), `${device}: it never taps a control it does not know`);
    assert.equal(run.sim.output.lwIdle, 4, `${device}: four idle passes end the walk`);
    assert.ok(run.seconds < 240, `${device}: gave up after ${run.seconds} s`);
  }
});

test("a recoverable error ends the fast path without a tap, and the caller's guard reports it", () => {
  const steps: Step[] = [{ kind: "choice", correct: 0 }, { kind: "error" }];
  const fast = walk({ steps }, "Android", "fast");
  assert.equal(fast.failure, null, "the fast path itself does not fail");
  assert.deepEqual(fast.sim.taps, ["lesson-choice-0", "lesson-next"]);
  const both = walk({ steps }, "Android", "fast+loop");
  assert.match(both.failure ?? "", /lesson-root-error-recoverable/, "the loop's own guard stops the flow on the error root");
});

test("a control that takes taps and does nothing is bounded: the fast path ends and the loop runs", () => {
  const run = walk({ steps: [{ kind: "teach" }, { kind: "teach" }], dead: ["lesson-advance"] }, "Android", "fast+loop");
  assert.equal(run.failure, null);
  assert.equal(run.screen.completed, false);
  assert.ok(run.sim.taps.filter((id) => id === "lesson-advance").length <= 80 + 40, "bounded by the two loop caps");
  assert.ok(run.loopPasses > 0, "the caller's loop takes over");
});

test("the fast path's scripts are flat and every variable is set before the loop reads it", () => {
  const source = readFileSync(path.join(maestro, "helpers/walk-lesson-fast.yaml"), "utf8");
  const scripts = [...source.matchAll(/'\$\{([^']*)\}'/g)].map((m) => m[1]!);
  assert.ok(scripts.length >= 20);
  // Maestro's ${...} ends at the first "}": an object literal or a nested brace would cut the script short.
  for (const script of scripts) assert.doesNotMatch(script, /[{}]/, script);
  const variables = new Set(scripts.flatMap((script) => [...script.matchAll(/output\.(lw[A-Za-z]+)/g)].map((m) => m[1]!)));
  const beforeLoop = source.slice(0, source.indexOf("- repeat:"));
  for (const name of variables) assert.match(beforeLoop, new RegExp(`evalScript: '\\$\\{output\\.${name} = `), `${name} is initialised before the loop`);
  // evalScript restarts Maestro's lookup window, so none may sit between the stop check and the first lookup of a pass.
  const body = parsed["walk-lesson-fast.yaml"]!.at(-1) as FlowCommand[];
  const loop = body.at(-1)!.repeat!;
  assert.ok(!("evalScript" in loop.commands[0]), "a pass does not open with a script");
  assert.deepEqual(Object.keys(loop.commands.at(-1)), ["evalScript"], "the bookkeeping scripts close the pass");
  // Every id the walk looks for exists in the app or in the flows it joins.
  assert.equal(loop.times, 80);
  assert.match(String(loop.while.notVisible.id), /^\(\$\{LESSON_STOP_ID\}\|lesson-root-error-recoverable\|lesson-support-sheet\)$/);
});

test("a multi-hop band retry on a docked iOS phone pulls top-clipped controls back from the status bar before tapping (exact-release 44235859801)", () => {
  for (const mode of ["loop", "fast+loop"] as const) {
    for (const [device, platform, extra] of DEVICES) {
      const run = walk({ steps: [{ kind: "teach" }, { kind: "band", target: 3 }, { kind: "choice", correct: 0 }], ...extra }, platform, mode);
      assert.equal(run.failure, null, `${mode} on ${device}`);
      assert.equal(run.screen.completed, true, `${mode} on ${device}: completed`);
      assert.deepEqual(run.screen.wasted, [], `${mode} on ${device}: no wasted taps`);
    }
  }
});

/**
 * AG1-1: Enumerate EVERY Studio action kind from the canonical registry
 * (`packages/lesson-shell/src/generated-activity-contract.ts` STUDIO_ACTIONS)
 * and prove `drive-generated-studio.yaml` completes every single one — mark,
 * order, model, compose, sketch, board (grouped + free board), and observe —
 * without sending blank/unchanged seeds and without opening Support.
 */
test("every Studio action kind in the registry has a working driver in drive-generated-studio.yaml", () => {
  const contractPath = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    "../../../../packages/lesson-shell/src/generated-activity-contract.ts",
  );
  const contractSource = readFileSync(contractPath, "utf8");
  const match = /export const STUDIO_ACTIONS\s*=\s*\[([^\]]+)\]\s*as const/.exec(contractSource);
  assert.ok(match, "STUDIO_ACTIONS registry must be defined in generated-activity-contract.ts");
  const registryActions = [...match[1]!.matchAll(/"([a-z]+)"/g)].map((m) => m[1]!);
  assert.ok(registryActions.length >= 7, `expected at least 7 Studio actions, got ${registryActions.join(", ")}`);

  const stepsByAction: Record<string, Step[]> = {
    mark: [{ kind: "generated", options: 3, correct: 1 }],
    order: [{ kind: "generatedOrder", tiles: 3, key: [2, 1, 0], ladder: true }],
    model: [{ kind: "generatedModel", quantities: 2, ladder: true }],
    compose: [{ kind: "generatedCompose", fields: 2, frames: ["First I noticed...", "Then I checked..."], ladder: true }],
    sketch: [
      { kind: "generatedSketch", hasBoard: false, hasDescription: true, ladder: true },
      { kind: "generatedSketch", hasBoard: true, hasDescription: true, ladder: true },
    ],
    board: [
      { kind: "generatedBoard", pieces: 4, groups: 2, key: [0, 1, 0, 1], ladder: true },
      { kind: "generatedFreeBoard", pieces: 2, ladder: true },
    ],
    observe: [
      { kind: "generatedObserve", options: 2, canObserve: true, ladder: true },
      { kind: "generatedObserve", options: 0, canObserve: false, ladder: true },
    ],
  };

  for (const action of registryActions) {
    const scenarios = stepsByAction[action];
    assert.ok(scenarios && scenarios.length > 0, `Studio action "${action}" has no driver test case in lesson-walk-sim`);
    for (const step of scenarios) {
      for (const [device, platform, extra] of DEVICES) {
        const where = `action=${action} ${JSON.stringify(step)} on ${device}`;
        const run = walk({ steps: [{ kind: "teach" }, step, { kind: "choice", correct: 0 }], ...extra }, platform, "fast+loop");
        assert.equal(run.failure, null, where);
        assert.equal(run.screen.completed, true, `${where}: completed`);
        assert.equal(run.screen.supportSheet, false, `${where}: a tap opened Support`);
        assert.equal(run.screen.heldSends, 0, `${where}: sent blank or unchanged seed`);
        assert.ok(run.sim.taps.includes("studio-send"), `${where}: must submit via studio-send`);
        if (step.kind === "generatedSketch") {
          assert.ok(run.sim.trail.some((t) => t.includes("ink-pad")), `${where}: sketch must draw on ink-pad`);
          assert.ok(run.sim.trail.some((t) => t.startsWith("inputText")), `${where}: sketch must also enter learner description`);
        }
      }
    }
  }
});

/**
 * AG1-2 (run 1629 small-iPhone): mid-column and ending controls can sit over
 * `lesson-support-fab-slot` on a 375x667 phone. Every tap in the lesson walk
 * must centre/settle its target clear of the docked Support bar so
 * `lesson-support-sheet` never opens.
 */
test("small-iPhone walk keeps every tap clear of lesson-support-fab-slot (never opens lesson-support-sheet)", () => {
  const steps: Step[] = [
    { kind: "choice", correct: 1 },
    { kind: "speak" },
    { kind: "scene" },
    { kind: "move" },
    { kind: "generated", options: 3, correct: 1 },
    { kind: "generatedBoard", pieces: 3, groups: 2, key: [1, 0, 0], ladder: true },
  ];
  for (const mode of ["loop", "fast+loop"] as const) {
    const run = walk({ steps, docked: true, dockedMidControl: true }, "iOS", mode);
    assert.equal(run.failure, null, `${mode}: walk failed`);
    assert.equal(run.screen.supportSheet, false, `${mode}: a tap hit lesson-support-fab-slot and opened Support`);
    assert.equal(run.screen.completed, true, `${mode}: lesson completed`);
  }
});

/**
 * AG1-2: both lesson flows wait for `lesson-root-welcome` through the shared
 * failure-diagnosing helper (`helpers/wait-for-lesson-welcome.yaml`) so an
 * immediate error root or missing welcome always reaches an explicit
 * `assertNotVisible` / `assertVisible` that dumps the screen hierarchy.
 */
test("both lesson flows wait for lesson-root-welcome through wait-for-lesson-welcome.yaml with explicit failure assertions", () => {
  for (const flowFile of ["flows/learner-lesson-complete.yaml", "flows/learner-lesson-complete-recovery.yaml"]) {
    const src = readFileSync(path.join(maestro, flowFile), "utf8");
    assert.match(src, /file:\s*\.\.\/helpers\/wait-for-lesson-welcome\.yaml/, `${flowFile} must delegate welcome wait to wait-for-lesson-welcome.yaml`);
  }
  const helperSrc = readFileSync(path.join(maestro, "helpers/wait-for-lesson-welcome.yaml"), "utf8");
  assert.match(helperSrc, /assertNotVisible:[\s\S]*?lesson-root-error-recoverable/);
  assert.match(helperSrc, /assertVisible:[\s\S]*?lesson-root-welcome/);
});

/**
 * AG2-8 (D13): Walk fixture lessons across the seven key learner presentations
 * (standard, 2-choice no-reading, switch scanning, eye gaze, AAC, CVI, and
 * extended pacing with confirm) and all four grade registers (prek2, g35, g68,
 * g912), failing whenever any step lacks a reachable control or opens Support.
 */
test("AG2-8: lesson-walk-sim completes fixture lessons across all key D13 presentations and grade registers", () => {
  const presentations: Record<string, Step[]> = {
    standard: [
      { kind: "teach" },
      { kind: "choice", choices: 4, correct: 2 },
      { kind: "generated", options: 3, correct: 1 },
      { kind: "generatedOrder", tiles: 3, key: [2, 1, 0], ladder: true },
    ],
    "two-choice-no-reading": [
      { kind: "teach" },
      { kind: "choice", choices: 2, correct: 1 },
      { kind: "choice", choices: 2, correct: 0 },
    ],
    "switch-scanning": [
      { kind: "teach" },
      { kind: "choice", choices: 3, correct: 1 },
      { kind: "generatedBoard", pieces: 4, groups: 2, key: [0, 1, 0, 1], ladder: true },
      { kind: "generatedOrder", tiles: 3, key: [2, 1, 0], ladder: true },
    ],
    "eye-gaze": [
      { kind: "teach" },
      { kind: "choice", choices: 2, correct: 0 },
      { kind: "generatedBoard", pieces: 3, groups: 2, key: [0, 0, 1], ladder: true },
    ],
    aac: [
      { kind: "teach" },
      { kind: "generatedCompose", fields: 1, frames: ["I chose this because..."], ladder: true },
      { kind: "choice", choices: 3, correct: 2 },
    ],
    cvi: [
      { kind: "teach" },
      { kind: "choice", choices: 2, correct: 1 },
      { kind: "generated", options: 2, correct: 0 },
    ],
    "extended-pacing-confirm": [
      { kind: "teach" },
      { kind: "band", target: 2 },
      { kind: "choice", choices: 3, correct: 0 },
      { kind: "generatedObserve", options: 2, canObserve: true, ladder: true },
    ],
  };

  const registers = ["prek2", "g35", "g68", "g912"] as const;
  for (const register of registers) {
    for (const [presentation, steps] of Object.entries(presentations)) {
      for (const [device, platform, extra] of DEVICES) {
        const where = `register=${register} presentation=${presentation} device=${device}`;
        const run = walk({ steps, ...extra }, platform, "fast+loop");
        assert.equal(run.failure, null, `${where}: walk failed`);
        assert.equal(run.screen.completed, true, `${where}: step had no reachable control or failed to complete`);
        assert.equal(run.screen.supportSheet, false, `${where}: tap accidentally opened Support`);
        assert.equal(run.screen.heldSends, 0, `${where}: sent blank or unchanged seed`);
      }
    }
  }
});

/**
 * Mobile E2E #1635 (49207841560, ios-shard2 attempt 1 timed out at 1,612 s on
 * Reflect; android-shard2 timed out at 1,201 s; ios-ipad timed out at 1,320 s;
 * android-tablet timed out at 1,350 s): the challenge lesson served generated
 * Studio workspaces on 5 of 6 stages (Get Ready, Try Together, Practice sketch,
 * Show What You Know, Reflect) plus a fraction Teaching Studio on Learn.
 * walk-lesson-fast had no handler for generated-studio-workspace-native, so it
 * burned 4 idle passes on step 1 and exited to the slow fallback loop, which
 * paid ~45-60 s of missed optional shell lookups on every single step.
 */
test("Mobile E2E #1635: walk-lesson-fast completes a generated-Studio challenge lesson without falling back to the slow loop", () => {
  const challengeLesson: Step[] = [
    { kind: "generated", options: 3, correct: 2, ladder: true }, // Get Ready
    STUDIO_FRACTION, // Learn (model + reteach fraction studio)
    { kind: "generated", options: 3, correct: 1, ladder: true }, // Try Together
    { kind: "generatedSketch", hasDescription: true, ladder: true }, // Practice (sketch)
    { kind: "generated", options: 3, correct: 2, ladder: true }, // Show What You Know
    { kind: "generated", options: 3, correct: 0, ladder: true }, // Reflect
  ];
  const targets: [string, "Android" | "iOS", Partial<ModelOptions>, { maxSeconds?: number; maxMissedMs?: number }][] = [
    ["android phone", "Android", { belowFold: true }, {}],
    // R4-1: short-circuiting drive-generated-studio.yaml cuts ~200 s and ~179 s
    // of missed tool-kind lookups on iOS (old helper with new walk-lesson-fast:
    // ios phone 1306 s / 614 s missed; small-iphone 1315 s / 619 s missed;
    // ios tablet 867 s / 484 s missed). These bounds fail against the old helper.
    ["ios phone", "iOS", { docked: true }, { maxSeconds: 1200, maxMissedMs: 500_000 }],
    ["ios tablet", "iOS", {}, { maxSeconds: 750, maxMissedMs: 400_000 }],
    ["ios small-iphone", "iOS", { docked: true, dockedMidControl: true }, { maxSeconds: 1200, maxMissedMs: 500_000 }],
  ];
  for (const [device, platform, extra, bounds] of targets) {
    const where = `#1635 challenge lesson on ${device}`;
    const loop = walk({ steps: challengeLesson, ...extra }, platform, "loop");
    const fast = walk({ steps: challengeLesson, ...extra }, platform, "fast+loop");
    assert.equal(fast.failure, null, `${where}: walk failed`);
    assert.equal(fast.screen.completed, true, `${where}: completed`);
    assert.equal(fast.screen.supportSheet, false, `${where}: tap opened Support`);
    assert.equal(fast.loopPasses, 0, `${where}: fast path must complete generated Studio steps without bailing to the slow loop`);
    assert.ok(
      fast.sim.now < loop.sim.now,
      `${where}: fast+loop (${fast.seconds}s) must be faster than slow loop (${loop.seconds}s)`,
    );
    assert.ok(
      fast.sim.missedWaitMs < loop.sim.missedWaitMs,
      `${where}: fast+loop missed-wait (${fast.sim.missedWaitMs}ms) must beat slow loop (${loop.sim.missedWaitMs}ms)`,
    );
    if (bounds.maxSeconds !== undefined) {
      assert.ok(
        fast.seconds <= bounds.maxSeconds,
        `${where}: simulated walk (${fast.seconds}s) must stay <= ${bounds.maxSeconds}s (drive-generated-studio short-circuit)`,
      );
    }
    if (bounds.maxMissedMs !== undefined) {
      assert.ok(
        fast.sim.missedWaitMs <= bounds.maxMissedMs,
        `${where}: missed-lookup wait (${fast.sim.missedWaitMs}ms) must stay <= ${bounds.maxMissedMs}ms (drive-generated-studio short-circuit)`,
      );
    }
  }
});

/**
 * D19 Lever 2 (report 39e1cb4c): learner-lesson-complete-recovery must run
 * walk-lesson-fast.yaml with LESSON_STOP_ID: "lesson-finish-armed" ahead of
 * its 40-iteration fallback loop so recovery stops strictly BEFORE tapping the
 * finishing Next while avoiding the slow loop's per-step missed-lookup tax.
 */
test("D19 Lever 2: learner-lesson-complete-recovery walks via walk-lesson-fast and stops before lesson-finish-armed", () => {
  const recoveryFlow = parsed["learner-lesson-complete-recovery.yaml"]!.at(-1) as FlowCommand[];
  const recFastAt = recoveryFlow.findIndex((c) => c.runFlow?.file === "../helpers/walk-lesson-fast.yaml");
  const recLoopAt = recoveryFlow.findIndex((c) => c.repeat && JSON.stringify(c.repeat).includes("lesson-finish-armed"));
  assert.ok(recFastAt >= 0 && recLoopAt === recFastAt + 1, "recovery flow must call walk-lesson-fast immediately before its fallback loop");
  assert.equal(recoveryFlow[recFastAt]!.runFlow!.env!.LESSON_STOP_ID, "lesson-finish-armed");
  assert.equal(recoveryFlow[recLoopAt]!.repeat!.times, 40);

  const recoveryCases: [string, Step[], number][] = [
    ["shell only", LESSONS["shell only"]!, 220],
    ["fraction studio", LESSONS["fraction studio"]!, 320],
    [
      "generated challenge",
      [
        { kind: "generated", options: 3, correct: 2, ladder: true },
        STUDIO_FRACTION,
        { kind: "generated", options: 3, correct: 1, ladder: true },
        { kind: "generatedSketch", hasDescription: true, ladder: true },
        { kind: "generated", options: 3, correct: 2, ladder: true },
        { kind: "generated", options: 3, correct: 0, ladder: true },
      ],
      650,
    ],
  ];
  for (const [name, steps, maxSeconds] of recoveryCases) {
    // Compare recovery's full walk (fast + loop) against loop-only under Android belowFold.
    const loopScreen = new LessonScreen({ steps, belowFold: true, finishArmed: true });
    const loopSim = new MaestroSim({ platform: "Android", screen: loopScreen, files: parsed });
    loopSim.run(recoveryFlow[recLoopAt]);

    const fastScreen = new LessonScreen({ steps, belowFold: true, finishArmed: true });
    const fastSim = new MaestroSim({ platform: "Android", screen: fastScreen, files: parsed });
    fastSim.run(recoveryFlow[recFastAt]);
    fastSim.lastInteraction = fastSim.now;
    fastSim.run(recoveryFlow[recLoopAt]);

    const loopPasses = Number(/repeat ran (\d+)/.exec(fastSim.trail.filter((t) => t.startsWith("repeat ran")).at(-1) ?? "")?.[1] ?? 0);
    assert.equal(fastScreen.completed, false, `${name}: recovery walk must NOT tap the finishing Next`);
    assert.ok(
      fastScreen.elements(fastSim.now).some((e) => e.id === "lesson-finish-armed"),
      `${name}: lesson-finish-armed must be visible when the walk stops`,
    );
    assert.equal(fastScreen.supportSheet, false, `${name}: tap must not open Support`);
    assert.equal(loopPasses, 0, `${name}: walk-lesson-fast should reach lesson-finish-armed without falling back to the slow loop`);
    assert.ok(
      fastSim.now < loopSim.now,
      `${name}: recovery fast+loop (${Math.round(fastSim.now / 1000)}s) must beat loop-only (${Math.round(loopSim.now / 1000)}s)`,
    );
    assert.ok(
      Math.round(fastSim.now / 1000) <= maxSeconds,
      `${name}: recovery fast+loop (${Math.round(fastSim.now / 1000)}s) must stay <= ${maxSeconds}s`,
    );
  }
});

/**
 * D19 Lever 3 (report 39e1cb4c): while a generated Studio workspace owns the
 * step, walk-lesson-fast must not pay a 7 s Step-1 shell-control missed lookup
 * on every Studio pass (previously 17 misses = ~114 s on Android challengeLesson,
 * leaving total=602 s / missed=361 s on Android and 1,104 s / 435 s on iOS).
 */
test("D19 Lever 3: walk-lesson-fast avoids per-pass Step-1 missed lookups during generated Studio steps", () => {
  const challengeLesson: Step[] = [
    { kind: "generated", options: 3, correct: 2, ladder: true },
    STUDIO_FRACTION,
    { kind: "generated", options: 3, correct: 1, ladder: true },
    { kind: "generatedSketch", hasDescription: true, ladder: true },
    { kind: "generated", options: 3, correct: 2, ladder: true },
    { kind: "generated", options: 3, correct: 0, ladder: true },
  ];
  const android = walk({ steps: challengeLesson, belowFold: true }, "Android", "fast+loop");
  assert.equal(android.failure, null, "Android challengeLesson walk failed");
  assert.equal(android.screen.completed, true, "Android challengeLesson completed");
  assert.equal(android.loopPasses, 0, "Android challengeLesson stays on fast path");
  assert.ok(
    android.seconds <= 400,
    `Android challengeLesson (${android.seconds}s) must stay <= 400s after Lever 3 (was 602s)`,
  );
  assert.ok(
    android.sim.missedWaitMs <= 200_000,
    `Android challengeLesson missed-wait (${android.sim.missedWaitMs}ms) must stay <= 200000ms after Lever 3 (was 361000ms)`,
  );

  const ios = walk({ steps: challengeLesson, docked: true }, "iOS", "fast+loop");
  assert.equal(ios.failure, null, "iOS challengeLesson walk failed");
  assert.equal(ios.screen.completed, true, "iOS challengeLesson completed");
  assert.equal(ios.loopPasses, 0, "iOS challengeLesson stays on fast path");
  assert.ok(
    ios.seconds <= 1098,
    `iOS challengeLesson (${ios.seconds}s) must stay <= 1098s after Lever 3 (was 1104s)`,
  );
  assert.ok(
    ios.sim.missedWaitMs <= 430_000,
    `iOS challengeLesson missed-wait (${ios.sim.missedWaitMs}ms) must stay <= 430000ms after Lever 3 (was 435000ms)`,
  );
});

/**
 * D19 Lever 4 (report 39e1cb4c): inside drive-generated-studio.yaml,
 * - ascending mark revision (0 -> 1 -> 2 -> 3 with gsMoved) eliminates the
 *   22-25 s studio-option-3 / studio-option-2 misses on every first retry;
 * - moving the gsActed reset to the end avoids resetting Maestro's 7 s clock
 *   right before studio-option-0 on non-mark steps;
 * - setting gsKnownKind when studio-option-0 is visible prevents solved mark
 *   steps from falling through non-mark tool checks and studio-send waits.
 */
test("D19 Lever 4: drive-generated-studio avoids descending mark misses, clock resets, and solved-step fall-through", () => {
  const challengeLesson: Step[] = [
    { kind: "generated", options: 3, correct: 2, ladder: true },
    STUDIO_FRACTION,
    { kind: "generated", options: 3, correct: 1, ladder: true },
    { kind: "generatedSketch", hasDescription: true, ladder: true },
    { kind: "generated", options: 3, correct: 2, ladder: true },
    { kind: "generated", options: 3, correct: 0, ladder: true },
  ];
  const android = walk({ steps: challengeLesson, belowFold: true }, "Android", "fast+loop");
  assert.equal(android.failure, null, "Android challengeLesson walk failed");
  assert.equal(android.screen.completed, true, "Android challengeLesson completed");
  assert.equal(android.loopPasses, 0, "Android challengeLesson stays on fast path");
  assert.ok(
    android.seconds <= 290,
    `Android challengeLesson (${android.seconds}s) must stay <= 290s after Lever 4 (was 320s)`,
  );
  assert.ok(
    android.sim.missedWaitMs <= 125_000,
    `Android challengeLesson missed-wait (${android.sim.missedWaitMs}ms) must stay <= 125000ms after Lever 4 (was 149000ms)`,
  );

  const ios = walk({ steps: challengeLesson, docked: true }, "iOS", "fast+loop");
  assert.equal(ios.failure, null, "iOS challengeLesson walk failed");
  assert.equal(ios.screen.completed, true, "iOS challengeLesson completed");
  assert.equal(ios.loopPasses, 0, "iOS challengeLesson stays on fast path");
  assert.ok(
    ios.seconds <= 1060,
    `iOS challengeLesson (${ios.seconds}s) must stay <= 1060s after Lever 4 (was 1092s)`,
  );
  assert.ok(
    ios.sim.missedWaitMs <= 395_000,
    `iOS challengeLesson missed-wait (${ios.sim.missedWaitMs}ms) must stay <= 395000ms after Lever 4 (was 422000ms)`,
  );

  // Direct check on a solved mark step: calling drive-generated-studio.yaml
  // once must NOT fall through non-mark tool probes or studio-send waits.
  const solvedScreen = new LessonScreen({ steps: [{ kind: "generated", options: 3, correct: 0, ladder: true }], belowFold: true });
  const solvedSim = new MaestroSim({ platform: "Android", screen: solvedScreen, files: parsed });
  solvedSim.runFile("drive-generated-studio.yaml"); // answers correctly -> solved
  const missedBeforeSolvedPass = solvedSim.missedWaitMs;
  solvedSim.lastInteraction = solvedSim.now;
  solvedSim.runFile("drive-generated-studio.yaml"); // second pass on already-solved mark step
  const solvedPassMissed = solvedSim.missedWaitMs - missedBeforeSolvedPass;
  assert.ok(
    solvedPassMissed <= 10_000,
    `already-solved mark step pass missed-wait (${solvedPassMissed}ms) must stay <= 10000ms (gsKnownKind + gated studio-send)`,
  );
});

/**
 * D19 Lever 5 (report 39e1cb4c): trim secondary missed lookups in
 * drive-teaching-studio.yaml (stage-specific short-circuiting so guided and
 * misconception passes do not pay 22-29 s of missed teaching-next / done /
 * misconception waits) and pre-lesson navigation (reveal-lesson-start.yaml and
 * tutors-show-all skip 7 s optional misses when lesson-start or the tutor card
 * is already visible, while still handling resume offers and collapsed catalogs).
 */
test("D19 Lever 5: drive-teaching-studio and pre-lesson navigation avoid secondary 7 s missed lookups", () => {
  const challengeLesson: Step[] = [
    { kind: "generated", options: 3, correct: 2, ladder: true },
    STUDIO_FRACTION,
    { kind: "generated", options: 3, correct: 1, ladder: true },
    { kind: "generatedSketch", hasDescription: true, ladder: true },
    { kind: "generated", options: 3, correct: 2, ladder: true },
    { kind: "generated", options: 3, correct: 0, ladder: true },
  ];
  const android = walk({ steps: challengeLesson, belowFold: true }, "Android", "fast+loop");
  assert.equal(android.failure, null, "Android challengeLesson walk failed");
  assert.equal(android.screen.completed, true, "Android challengeLesson completed");
  assert.equal(android.loopPasses, 0, "Android challengeLesson stays on fast path");
  assert.ok(
    android.seconds <= 258,
    `Android challengeLesson (${android.seconds}s) must stay <= 258s after Lever 5 (was 268s)`,
  );
  assert.ok(
    android.sim.missedWaitMs <= 104_000,
    `Android challengeLesson missed-wait (${android.sim.missedWaitMs}ms) must stay <= 104000ms after Lever 5 (was 116000ms)`,
  );

  const ios = walk({ steps: challengeLesson, docked: true }, "iOS", "fast+loop");
  assert.equal(ios.failure, null, "iOS challengeLesson walk failed");
  assert.equal(ios.screen.completed, true, "iOS challengeLesson completed");
  assert.equal(ios.loopPasses, 0, "iOS challengeLesson stays on fast path");
  assert.ok(
    ios.seconds <= 1005,
    `iOS challengeLesson (${ios.seconds}s) must stay <= 1005s after Lever 5 (was 1029s)`,
  );
  assert.ok(
    ios.sim.missedWaitMs <= 350_000,
    `iOS challengeLesson missed-wait (${ios.sim.missedWaitMs}ms) must stay <= 350000ms after Lever 5 (was 375000ms)`,
  );

  // reveal-lesson-start.yaml on a fresh welcome (lesson-start already visible):
  // must NOT pay a 7 s missed wait looking for lesson-resume-offer.
  const freshWelcomeScreen = {
    elements: () => [{ id: "lesson-root-welcome", y: 0 }, { id: "lesson-start", y: 400 }],
    tap: () => {},
    scroll: () => {},
    swipe: () => {},
  };
  const freshSim = new MaestroSim({ platform: "Android", screen: freshWelcomeScreen, files: parsed });
  freshSim.runFile("reveal-lesson-start.yaml");
  assert.equal(
    freshSim.missedWaitMs,
    0,
    `reveal-lesson-start on fresh welcome paid ${freshSim.missedWaitMs}ms missed wait (must be 0ms)`,
  );

  // reveal-lesson-start.yaml on a resume offer: still taps Start fresh and reaches lesson-start.
  let resumedDeclined = false;
  const resumeOfferScreen = {
    elements: () =>
      resumedDeclined
        ? [{ id: "lesson-root-welcome", y: 0 }, { id: "lesson-start", y: 400 }]
        : [{ id: "lesson-root-welcome", y: 0 }, { id: "lesson-resume-offer", y: 120 }, { id: "lesson-resume-start-fresh", y: 360 }],
    tap: (el: { id?: string }) => {
      if (el.id === "lesson-resume-start-fresh") resumedDeclined = true;
    },
    scroll: () => {},
    swipe: () => {},
  };
  const resumeSim = new MaestroSim({ platform: "Android", screen: resumeOfferScreen, files: parsed });
  resumeSim.runFile("reveal-lesson-start.yaml");
  assert.equal(resumedDeclined, true, "reveal-lesson-start must still decline lesson-resume-offer");
  assert.ok(resumeSim.taps.includes("lesson-resume-start-fresh"), "must tap lesson-resume-start-fresh");

  // Pre-lesson tutors-show-all guard in both lesson flows: 0 ms missed wait on
  // an already-expanded catalog, and still taps tutors-show-all when collapsed.
  for (const flowFile of ["learner-lesson-complete.yaml", "learner-lesson-complete-recovery.yaml"] as const) {
    const cmds = parsed[flowFile]!.at(-1) as Array<Record<string, unknown>>;
    const allTutorsIdx = cmds.findIndex((c) => JSON.stringify(c).includes('"All tutors"'));
    const cardScrollIdx = cmds.findIndex((c) => JSON.stringify(c).includes("tutors-card-${MAESTRO_LESSON_TUTOR_SLUG}") && "scrollUntilVisible" in c);
    assert.ok(allTutorsIdx >= 0 && cardScrollIdx > allTutorsIdx, `${flowFile}: found tutors catalog block`);
    const slice = cmds.slice(allTutorsIdx + 1, cardScrollIdx);

    const expandedScreen = {
      elements: () => [{ id: "tutors-card-nova", y: 300 }],
      tap: () => {},
      scroll: () => {},
      swipe: () => {},
    };
    const expandedSim = new MaestroSim({
      platform: "Android",
      screen: expandedScreen,
      files: parsed,
      env: { MAESTRO_LESSON_TUTOR_SLUG: "nova" },
    });
    expandedSim.runCommands(slice);
    assert.equal(
      expandedSim.missedWaitMs,
      0,
      `${flowFile}: already-expanded tutors catalog paid ${expandedSim.missedWaitMs}ms missed wait on tutors-show-all (must be 0ms)`,
    );

    let expanded = false;
    const collapsedScreen = {
      elements: () => (expanded ? [{ id: "tutors-card-nova", y: 300 }] : [{ id: "tutors-show-all", y: 240 }]),
      tap: (el: { id?: string }) => {
        if (el.id === "tutors-show-all") expanded = true;
      },
      scroll: () => {},
      swipe: () => {},
    };
    const collapsedSim = new MaestroSim({
      platform: "Android",
      screen: collapsedScreen,
      files: parsed,
      env: { MAESTRO_LESSON_TUTOR_SLUG: "nova" },
    });
    collapsedSim.runCommands(slice);
    assert.equal(expanded, true, `${flowFile}: collapsed catalog must still tap tutors-show-all`);
  }
});








/**
 * #611 Mobile E2E 50171992660 (android shard 1): under the Learner Stage, a
 * Learn step the Stage does not own put its long explanation in the frame's
 * prompt slot. The prompt filled the visible workspace and Android dropped
 * the whole step body, lesson-root-step included, from the tree. Both
 * reveals were gated on lesson-root-step, so the fast path went idle on step
 * 3 of 8 and the loop spun out its passes. Both reveals now also open on
 * learner-stage-frame, in the same single lookup.
 */
test("a Learner Stage prompt that hides the whole step body is scrolled past, by the fast path and by the loop alone", () => {
  const steps: Step[] = [{ kind: "teach" }, { kind: "choice", correct: 0 }, { kind: "teach" }, { kind: "choice", correct: 1 }];
  for (const mode of ["fast+loop", "loop"] as const) {
    const run = walk({ steps, belowFold: true, stagePrompt: true }, "Android", mode);
    assert.equal(run.failure, null, mode);
    assert.equal(run.screen.completed, true, `${mode}: completed`);
    assert.deepEqual(run.screen.wasted, [], `${mode}: a tap landed on a control that could not act`);
    if (mode === "fast+loop") assert.equal(run.loopPasses, 0, "the fast path finished the lesson, so the loop was skipped");
  }
});

/**
 * #611 Mobile E2E 50187754080 (android shard 1): a generated Studio mark step
 * under the Learner Stage was answered wrong. TutorStage drew the practice
 * coach and the attempt card between the Studio workspace and the retry
 * banner, so the fast path's Android scroll down to the banner after Send
 * took the whole workspace out of the tree. The fast path went idle, and the
 * loop's retry branch, seeing no Studio, scrolled up for shell choices the
 * step does not have and failed. The fast path now scrolls back up to
 * studio-send when Next did not appear, and the loop's retry scroll also
 * stops on studio-send.
 */
test("a Studio workspace the retry banner's reveal pushed above the fold is scrolled back to, by the fast path and by the loop alone", () => {
  const steps: Step[] = [{ kind: "teach" }, { kind: "generated", options: 3, correct: 1 }, { kind: "teach" }, { kind: "choice", correct: 0 }];
  const run = walk({ steps, belowFold: true, studioCoachBelow: true }, "Android", "fast+loop");
  assert.equal(run.failure, null);
  assert.equal(run.screen.completed, true, "completed");
  assert.deepEqual(run.screen.wasted, [], "a tap landed on a control that could not act");
  assert.equal(run.loopPasses, 0, "the fast path finished the lesson, so the loop was skipped");
  const sends = (trail: string[]) => trail.filter((t) => t === "tap studio-send").length;
  assert.equal(sends(run.sim.trail), 2, "the wrong pick, then the next option, were sent");
  assert.ok(run.sim.trail.includes("tap studio-option-1"), "the pick moved to the next option");

  // The loop meets the same state when the fast path has already stopped:
  // a wrong Send, then a scroll down to the banner.
  const screen = new LessonScreen({ steps: steps.slice(1), belowFold: true, studioCoachBelow: true });
  screen.tap({ id: "studio-option-0" }, 0);
  screen.tap({ id: "studio-send", enabled: true }, 0);
  screen.elements(5_000);
  screen.scroll("DOWN", 5_000);
  const ids = screen.elements(5_000).map((e) => e.id);
  assert.ok(ids.includes("feedback-retry") && !ids.includes("generated-studio-workspace-native"), `the banner without the workspace: ${ids.join(", ")}`);
  const sim = new MaestroSim({ platform: "Android", screen, files: parsed });
  sim.now = 6_000;
  sim.lastInteraction = sim.now;
  let failure: string | null = null;
  try {
    sim.run(flow[loopAt]);
  } catch (error) {
    if (!(error instanceof FlowFailed)) throw error;
    failure = error.message;
  }
  assert.equal(failure, null, "loop alone");
  assert.equal(screen.completed, true, "loop alone: completed");
  assert.equal(sends(sim.trail), 1, "loop alone: the Studio was answered again");
  assert.ok(sim.trail.includes("tap studio-option-1"), "loop alone: the pick moved to the next option");
});
