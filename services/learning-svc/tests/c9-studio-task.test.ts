/**
 * C9 — `studioTask` (aivo.studio-task.v1), the client-facing projection of a
 * generated activity.
 *
 * Every lesson here is a STUB GENERATION (canned content, no model), run
 * through the real generation path so the projection under test is the one
 * the realizer writes, the gates accept, the store keeps and the cache read
 * serves.
 *
 * The walk: every emitted task is the declared wire shape; no field name or
 * value in it bears the key, a rubric line or the success feedback; choice
 * order does not encode the answer; an ordering is never served in its keyed
 * order; hints are sent only where a hint cannot change a verdict; the
 * transfer is a different task with a different prompt and stimulus; and the
 * task id is stable for the served content and changes when the content does.
 *
 * NOT covered here: the front end's own `parseStudioTaskV1`. It is not in
 * this tree, so the shape is checked against `studioTaskV1Schema`, which was
 * written from the interface the front end published.
 */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  STUDIO_ACTIONS,
  STUDIO_ACTION_BY_TEMPLATE,
  ACTIVITY_TEMPLATES,
  composeLesson,
  deriveAdaptationProfile,
  projectLessonForClient,
  studioTaskProblems,
  studioTaskV1Schema,
  type Step,
  type StudioAction,
  type StudioTaskV1,
} from "@aivo/lesson-shell";
import { activityPlanForCell } from "../src/services/generated-activity.js";
import { resolveLeveledTemplate, scriptGroundingKey, type LeveledCell, type ScriptStore } from "../src/services/lesson-script-generator.js";
import { stubGenerateFor } from "./helpers/c9-stub-lesson.js";

const LOG = { warn: () => {}, info: () => {} };

function keyedStore() {
  const rows = new Map<string, any>();
  const store: ScriptStore = {
    loadActive: async (c) => rows.get(scriptGroundingKey(c)) ?? null,
    save: async (c, row) => {
      rows.set(row.groundingKey ?? scriptGroundingKey(c), {
        id: `row-${rows.size + 1}`, template: JSON.parse(JSON.stringify(row.template)), model: row.model, qualityLog: row.qualityLog,
        safetyGateResult: row.safetyGateResult, contentHash: row.contentHash, createdAt: new Date("2026-11-01T00:00:00Z"), generationInputs: row.generationInputs,
      });
      return { id: `row-${rows.size}` };
    },
  };
  return { store, rows };
}

function cell(over: Partial<LeveledCell> = {}): LeveledCell {
  return {
    tutorSlug: "nova", subject: "Mathematics", skillCode: "4.NF.2", topic: "Comparing fractions", gradeTarget: "4", deliveryLevel: "4",
    functioningLevel: "STANDARD", difficultyBand: "on_grade", locale: "en", accessPlanClass: "standard", brainContext: {}, ...over,
  };
}

const TUTORS: Array<[string, string, string]> = [
  ["nova", "Mathematics", "Comparing fractions"],
  ["sage", "Reading & Writing", "Finding the main idea"],
  ["spark", "Science", "What plants need"],
  ["harmony", "Feelings & SEL", "Naming big feelings"],
];
const GRADES = ["K", "2", "5", "7", "10"];
const ACCESS = ["standard", "reduced_choices", "aac_first"] as const;
const SEEDS = ["A", "B", "C", "D", "E", "F"];

interface Served {
  where: string;
  stored: Step;
  task: StudioTaskV1 | undefined;
  wireTask: unknown;
  steps: Step[];
  checkId: string;
}

async function serveMatrix(): Promise<Served[]> {
  const served: Served[] = [];
  for (const [tutorSlug, subject, topic] of TUTORS)
    for (const gradeTarget of GRADES)
      for (const accessPlanClass of ACCESS)
        for (const seed of SEEDS) {
          const c = cell({ tutorSlug, subject, topic, gradeTarget, deliveryLevel: gradeTarget, accessPlanClass, skillCode: `C9.STUDIO.${tutorSlug}.${gradeTarget}.${seed}` });
          const { store } = keyedStore();
          const fresh = await resolveLeveledTemplate(store, c, LOG, stubGenerateFor().generate);
          // The cache read serves exactly the stored projection.
          const cached = await resolveLeveledTemplate(store, c, LOG, stubGenerateFor().generate);
          assert.equal(fresh.outcome, "generated", JSON.stringify(fresh));
          assert.equal(cached.outcome, "generated", JSON.stringify(cached));
          if (fresh.outcome !== "generated" || cached.outcome !== "generated") continue;
          assert.deepEqual(cached.template.lesson.steps.map((s) => s.studioTask ?? null), fresh.template.lesson.steps.map((s) => s.studioTask ?? null));
          const wire = projectLessonForClient(cached.template.lesson);
          cached.template.lesson.steps.forEach((stored, index) => {
            if (!stored.activity) return;
            served.push({ where: `${tutorSlug} g${gradeTarget} ${accessPlanClass} ${seed} ${stored.id}`, stored, task: stored.studioTask, wireTask: wire.steps[index]!.studioTask, steps: cached.template.lesson.steps, checkId: activityPlanForCell(c).checkSlotId });
          });
        }
  return served;
}

/** Every string anywhere inside a value, with its path. */
function strings(value: unknown, path = "$"): Array<[string, string]> {
  if (typeof value === "string") return [[path, value]];
  if (Array.isArray(value)) return value.flatMap((v, i) => strings(v, `${path}[${i}]`));
  if (value && typeof value === "object") return Object.entries(value).flatMap(([k, v]) => strings(v, `${path}.${k}`));
  return [];
}
function keys(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(keys);
  if (value && typeof value === "object") return Object.entries(value).flatMap(([k, v]) => [k, ...keys(v)]);
  return [];
}
const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

beforeEach(() => {
  process.env.AIVO_LESSON_SCRIPT_MODE = "llm_required";
  delete process.env.AIVO_FEATURE_GENERATED_LESSONS;
});

test("template kind → studio action: every kind maps, and a sort or a model is a grouped board", async () => {
  assert.deepEqual(STUDIO_ACTION_BY_TEMPLATE, {
    "choose-answer": "mark", "work-it-together": "mark", "find-the-evidence": "mark", "read-the-results": "mark", "predict-first": "mark", "look-back": "mark",
    "put-in-order": "order", "explain-your-thinking": "compose", "draw-to-show": "sketch",
    "sort-into-groups": "board", "build-the-model": "board",
  });
  // Every registered template has a decision, mapped or not.
  for (const template of ACTIVITY_TEMPLATES) assert.ok(template.id in STUDIO_ACTION_BY_TEMPLATE, template.id);
  const served = await serveMatrix();
  for (const s of served) {
    const action: StudioAction | null | undefined = STUDIO_ACTION_BY_TEMPLATE[s.stored.activity!.template.id];
    if (action === null) assert.equal(s.task, undefined, `${s.where}: an unmapped kind fails closed to the existing renderer`);
    else assert.equal(s.task?.action, action, s.where);
  }
  const produced = new Set(served.flatMap((s) => (s.task ? [s.task.action] : [])));
  assert.deepEqual([...produced].sort(), ["board", "compose", "mark", "order", "sketch"]);
  // Numeric counters and an observer's record are aivo.lesson.v1 studio tools; no lesson-shell template serves them.
  assert.deepEqual(STUDIO_ACTIONS.filter((a) => !produced.has(a)), ["model", "observe"]);
  for (const s of served) {
    if (s.task?.action !== "board") continue;
    // A grouped board names its columns, never which piece goes where.
    assert.ok(s.task.board?.groups && s.task.board.groups.length === s.task.board.cols, s.where);
    const content = s.stored.activity!.content;
    const groupLabels = s.task.board.groups.map((g) => g.label).sort();
    if (s.stored.activity!.template.id === "sort-into-groups") assert.deepEqual(groupLabels, content.groups!.map((g) => g.label).sort(), s.where);
    else assert.deepEqual(groupLabels, content.parts!.map((p) => p.role).sort(), s.where);
    for (const option of s.task.options) assert.match(option.id, /^piece:[0-9a-f]{8}$/, s.where);
  }
});

test("every emitted studioTask is the wire shape, bears no key, and its option order does not encode the answer", async () => {
  const served = (await serveMatrix()).filter((s) => s.task);
  assert.ok(served.length > 1500, `walked ${served.length} tasks`);
  const keyedPositions = new Map<number, number>();
  let ordered = 0;
  let scored = 0;
  let unscoredWithHints = 0;

  for (const { where, stored, task: maybeTask, wireTask } of served) {
    const task = maybeTask!;
    // 1. The declared shape, and the client receives it unchanged.
    assert.deepEqual(studioTaskV1Schema.parse(task), task, where);
    assert.deepEqual(wireTask, task, where);
    assert.equal(task.contract, "aivo.studio-task.v1", where);
    assert.deepEqual([task.subject.length > 0, /^(Grade \d+|Kindergarten|Pre-K)$/.test(task.gradeLabel)], [true, true], where);

    // 2. No key-bearing field name anywhere inside it.
    const forbidden = keys(task).filter((k) => /^(correct|answer|answers|key|rubric|criteria|lookFor|content|masteryDelta|reduced|misconception|threshold|score|feedbackRight|anotherWay)$/.test(k));
    assert.deepEqual(forbidden, [], where);

    // 3. No value in it is a rubric line, the success feedback or another-way copy.
    const all = strings(task);
    const held = [
      ...stored.activity!.rubric.criteria.map((c) => c.text),
      ...(stored.activity!.content.lookFor ?? []),
      ...(stored.feedbackRight ? [stored.feedbackRight] : []),
      ...(stored.anotherWay ? [stored.anotherWay] : []),
    ].map(norm);
    for (const [path, value] of all) assert.ok(!held.includes(norm(value)), `${where} ${path} carries server-held copy`);

    const keyed = (stored.choices ?? []).filter((c) => c.correct).map((c) => c.t);
    const isScored = stored.activity!.responseBinding.scoring === "keyed";
    if (isScored) {
      scored += 1;
      // 4. Hints stay on the charged ladder for a scored task.
      assert.equal(task.hints, undefined, where);
      assert.equal(task.evidence, "review", where);
    } else {
      // 5. On an unscored task the hints are the ladder's own, in order.
      if (stored.hints.length > 0) {
        unscoredWithHints += 1;
        assert.deepEqual(task.hints, stored.hints.slice(0, 3), where);
      } else assert.equal(task.hints, undefined, where);
      assert.equal(task.evidence, stored.kind === "ink" || stored.kind === "speak" ? "review" : "practice", where);
    }

    if (task.action === "mark") {
      // The options are the step's choices, each still naming its original index.
      assert.deepEqual([...task.options].sort((a, b) => a.id.localeCompare(b.id)).map((o) => [o.id, o.label]), (stored.choices ?? []).map((c, i) => [`option:${i}`, c.t]).sort((a, b) => a[0]!.localeCompare(b[0]!)), where);
      if (keyed.length === 1) {
        const position = task.options.findIndex((o) => o.label === keyed[0]);
        keyedPositions.set(position, (keyedPositions.get(position) ?? 0) + 1);
        // No cue names the keyed choice alone.
        for (const cue of [task.feedbackCue, ...(task.hints ?? []), task.access ?? ""]) {
          const namesKey = norm(cue).includes(norm(keyed[0]!));
          const namesOther = (stored.choices ?? []).some((c) => !c.correct && norm(cue).includes(norm(c.t)));
          assert.ok(!namesKey || namesOther, `${where}: a cue names the keyed choice`);
        }
      }
    }
    if (task.action === "order") {
      ordered += 1;
      const keyedOrder = stored.answer!.map((i) => stored.items![i]!.t);
      assert.notDeepEqual(task.options.map((o) => o.label), keyedOrder, `${where}: served in the keyed order`);
      assert.deepEqual(task.options.map((o) => o.id), stored.items!.map((_, i) => `item:${i}`), where);
    }
    assert.deepEqual(studioTaskProblems(task, stored), [], where);
  }

  // The keyed choice is not at a fixed position. (The stub always WRITES it
  // first, so a projection that kept the written order would put it at 0
  // every time.)
  const total = [...keyedPositions.values()].reduce((a, b) => a + b, 0);
  assert.ok(keyedPositions.size >= 2, `keyed positions seen: ${JSON.stringify([...keyedPositions])}`);
  for (const [position, count] of keyedPositions) assert.ok(count / total < 0.8, `the keyed choice sits at position ${position} in ${count} of ${total} tasks`);
  assert.ok(ordered > 0 && scored > 0 && unscoredWithHints > 0);
});

test("transfer is the fresh independent check: another task, another prompt, another stimulus", async () => {
  const served = await serveMatrix();
  let withTransfer = 0;
  for (const { where, stored, task, steps, checkId } of served) {
    if (!task) continue;
    const check = steps.find((s) => s.id === checkId)!;
    if (stored.id === checkId) {
      assert.equal(task.transfer, undefined, `${where}: the check has no transfer of its own`);
      continue;
    }
    const supported = stored.activity!.role === "guided" || stored.activity!.role === "practice";
    if (!supported || !check.studioTask) {
      // The warm-up and the reflection lead nowhere; a check of an unmapped kind cannot be described.
      assert.equal(task.transfer, undefined, where);
      continue;
    }
    withTransfer += 1;
    assert.deepEqual(task.transfer, { taskId: check.studioTask.taskId, prompt: check.prompt, ...(check.studioTask.stimulus.length ? { stimulus: check.studioTask.stimulus } : {}) }, where);
    assert.notEqual(task.transfer!.taskId, task.taskId, where);
    assert.notEqual(norm(task.transfer!.prompt), norm(task.prompt), where);
    if (task.stimulus.length && task.transfer!.stimulus) assert.notDeepEqual(task.transfer!.stimulus, task.stimulus, where);
    // The transfer describes the check and gives nothing of its key away.
    const checkKey = (check.choices ?? []).filter((c) => c.correct).map((c) => norm(c.t));
    assert.ok(!checkKey.includes(norm(task.transfer!.prompt)), where);
    assert.deepEqual(Object.keys(task.transfer!).sort(), task.transfer!.stimulus ? ["prompt", "stimulus", "taskId"] : ["prompt", "taskId"], where);
  }
  assert.ok(withTransfer > 500, `tasks with a transfer: ${withTransfer}`);
});

test("taskId and version are stable for the served content and change when the content does", async () => {
  const c = cell({ gradeTarget: "7", deliveryLevel: "7", tutorSlug: "sage", subject: "Reading & Writing", topic: "Reading closely", skillCode: "C9.STUDIO.STABLE" });
  const run = async (edit?: Parameters<typeof stubGenerateFor>[0]) => {
    const out = await resolveLeveledTemplate(keyedStore().store, c, LOG, stubGenerateFor(edit).generate);
    assert.equal(out.outcome, "generated", JSON.stringify(out));
    return (out as Extract<typeof out, { outcome: "generated" }>).template.lesson.steps;
  };
  const first = await run();
  const again = await run();
  const ids = (steps: Step[]) => steps.map((s) => (s.studioTask ? [s.studioTask.taskId, s.studioTask.version] : null));
  assert.deepEqual(ids(again), ids(first), "the same content is the same task, in any process");
  for (const step of first) {
    if (!step.studioTask) continue;
    assert.match(step.studioTask.taskId, new RegExp(`^${step.activity!.template.id}\\.${step.id}\\.[0-9a-f]{8}$`));
    assert.equal(step.studioTask.version, step.activity!.template.version);
  }
  // One changed prompt: that task is a different id; every other task keeps its own.
  const changed = await run({ edit: (lesson) => { lesson.steps[1]!.prompt = "A reworded warm-up question about the same idea?"; } });
  assert.notEqual(changed[1]!.studioTask!.taskId, first[1]!.studioTask!.taskId);
  assert.equal(changed[3]!.studioTask!.taskId, first[3]!.studioTask!.taskId);
});

test("a stored studioTask that gives the key away, or is not the derived one, is refused on the cache read", async () => {
  const c = (() => {
    for (let n = 0; n < 4000; n += 1) {
      const candidate = cell({ gradeTarget: "2", deliveryLevel: "2", skillCode: `C9.STUDIO.ORDER.${n}` });
      const ids = activityPlanForCell(candidate).slots.map((slot) => slot.template?.id ?? slot.kind);
      if (ids[4] === "put-in-order") return candidate;
    }
    throw new Error("no ordering cell");
  })();
  const tampers: Array<[string, (steps: any[]) => void, RegExp]> = [
    ["an ordering re-served in its keyed order", (steps) => { const s = steps[4]; s.studioTask.options = s.answer.map((i: number) => ({ id: `item:${i}`, label: s.items[i].t })); }, /step s5: the stored studioTask is not what the template derives.*step s5: studioTask the options are served in the keyed order/],
    ["hints added to a scored task", (steps) => { steps[1].studioTask.hints = ["The answer is one half."]; }, /step s2: studioTask hints are sent on a scored task/],
    ["a cue that names the keyed choice", (steps) => { const s = steps[1]; s.studioTask.feedbackCue = `Pick ${s.choices.find((ch: any) => ch.correct).t}.`; }, /step s2: studioTask feedbackCue names the keyed choice and no other/],
    ["a key smuggled in as a field", (steps) => { steps[1].studioTask.correct = "option:0"; }, /cached_invalid/],
    ["a transfer that repeats the practice task", (steps) => { steps[4].studioTask.transfer = { taskId: steps[4].studioTask.taskId, prompt: steps[4].prompt }; }, /studioTask transfer names the same task.*studioTask transfer repeats the prompt/],
    ["a studioTask on a kind that has none", (steps) => { steps[5].studioTask = steps[1].studioTask; }, /the stored studioTask is not what the template derives/],
  ];
  for (const [name, tamper, detail] of tampers) {
    const { store, rows } = keyedStore();
    assert.equal((await resolveLeveledTemplate(store, c, LOG, stubGenerateFor().generate)).outcome, "generated", name);
    tamper([...rows.values()][0].template.lesson.steps);
    const read = await resolveLeveledTemplate(store, c, LOG, stubGenerateFor().generate);
    assert.equal(read.outcome, "failed", name);
    assert.match(`${(read as { reason?: string }).reason} ${(read as { detail?: string }).detail ?? ""}`, detail, name);
  }
});

test("studioTaskProblems catches each leak on its own (unit)", () => {
  const stored = {
    choices: [{ t: "one half", correct: true }, { t: "one fourth" }, { t: "one third" }],
    items: undefined, answer: undefined, feedbackRight: "Yes. One half is the biggest piece.",
  } as Pick<Step, "choices" | "items" | "answer" | "feedbackRight">;
  const base: StudioTaskV1 = {
    contract: "aivo.studio-task.v1", taskId: "choose-answer.s2.00000000", version: 1, subject: "Mathematics", gradeLabel: "Grade 4", title: "Fair shares",
    goal: "By the end you'll compare two parts.", stimulus: [], action: "mark", prompt: "Which part is the biggest piece of one whole pizza?",
    options: [{ id: "option:1", label: "one fourth" }, { id: "option:0", label: "one half" }, { id: "option:2", label: "one third" }],
    feedbackCue: "Which piece is biggest?", evidence: "review",
  };
  assert.deepEqual(studioTaskProblems(base, stored), []);
  // Naming every option is the question, not a leak; naming only the keyed one is.
  assert.deepEqual(studioTaskProblems({ ...base, feedbackCue: "Is it one half, one fourth or one third?" }, stored), []);
  assert.deepEqual(studioTaskProblems({ ...base, feedbackCue: "Remember: one half." }, stored), ["feedbackCue names the keyed choice and no other"]);
  assert.deepEqual(studioTaskProblems({ ...base, feedbackCue: stored.feedbackRight! }, stored), ["feedbackCue names the keyed choice and no other", "a cue is the success feedback"]);
  assert.deepEqual(studioTaskProblems({ ...base, hints: ["Think of a pizza."] }, stored), ["hints are sent on a scored task (they belong on the charged ladder)"]);
  assert.match(studioTaskProblems({ ...base, model: { correct: { min: 1 } } } as StudioTaskV1, stored)[0]!, /carries a key-bearing field \(studioTask\.model\.correct\)/);
  const ordering = { choices: undefined, items: [{ t: "second" }, { t: "first" }, { t: "third" }], answer: [1, 0, 2], feedbackRight: undefined } as Pick<Step, "choices" | "items" | "answer" | "feedbackRight">;
  const orderTask: StudioTaskV1 = { ...base, action: "order", options: [{ id: "item:0", label: "second" }, { id: "item:1", label: "first" }, { id: "item:2", label: "third" }] };
  assert.deepEqual(studioTaskProblems(orderTask, ordering), []);
  assert.deepEqual(studioTaskProblems({ ...orderTask, options: [{ id: "item:1", label: "first" }, { id: "item:0", label: "second" }, { id: "item:2", label: "third" }] }, ordering), ["the options are served in the keyed order"]);
  assert.deepEqual(
    studioTaskProblems({ ...base, stimulus: ["A.", "B."], transfer: { taskId: base.taskId, prompt: base.prompt, stimulus: ["A.", "B."] } }, stored),
    ["transfer names the same task", "transfer repeats the prompt", "transfer repeats the stimulus"],
  );
});

test("composition keeps the studio task in the words the learner is served (the working level sets the first prompt)", async () => {
  const c = cell({ gradeTarget: "4", deliveryLevel: "2", skillCode: "C9.STUDIO.COMPOSE" });
  const out = await resolveLeveledTemplate(keyedStore().store, c, LOG, stubGenerateFor().generate);
  assert.equal(out.outcome, "generated");
  if (out.outcome !== "generated") return;
  const adaptation = deriveAdaptationProfile({ learnerTenantId: "t", tutorSlug: "nova", brain: { functioning_level_profile: { level: "STANDARD" }, active_accommodations: [] } });
  // Scaffold level 2: the simple prompt is served on scored steps.
  const composed = composeLesson({ template: out.template, adaptation, mode: "lesson", scaffold: { level: 2 } }).lesson;
  const stored = out.template.lesson.steps;
  let simplified = 0;
  for (const [index, step] of composed.steps.entries()) {
    if (!step.studioTask) continue;
    assert.equal(step.studioTask.prompt, step.prompt, step.id);
    assert.equal(step.activity!.task.goal, step.prompt, step.id);
    // Identity and everything that bears on scoring are untouched.
    assert.equal(step.studioTask.taskId, stored[index]!.studioTask!.taskId, step.id);
    assert.deepEqual(step.studioTask.options, stored[index]!.studioTask!.options, step.id);
    assert.deepEqual(step.activity!.responseBinding, stored[index]!.activity!.responseBinding, step.id);
    if (step.prompt !== stored[index]!.prompt) simplified += 1;
    if (step.studioTask.transfer) {
      const check = composed.steps.find((s) => s.studioTask?.taskId === step.studioTask!.transfer!.taskId)!;
      assert.equal(step.studioTask.transfer.prompt, check.prompt, step.id);
      assert.notEqual(step.studioTask.transfer.prompt, step.studioTask.prompt, step.id);
    }
    assert.deepEqual(studioTaskProblems(step.studioTask, step), [], step.id);
  }
  assert.ok(simplified > 0, "the composer served at least one simple prompt");
});
