/**
 * B16-B18 (studio templates): the two grouped-board kinds, sort-into-groups
 * and build-the-model, as `aivo.studio-task.v1` `board` tasks.
 *
 * What is pinned here, on the realizer's own output (the lesson examples
 * ai-svc's prompt shows, from the shared fixture; no model is involved):
 *   - the projection: named columns (`board.groups`), pieces named and
 *     ordered by a hash of their own label;
 *   - ANSWER ISOLATION: two lessons whose items (or parts) belong to
 *     different groups (or roles) project to the SAME studio task, byte for
 *     byte, so nothing in the task can say where a piece goes; the Stage
 *     scene on the wire says nothing about it either;
 *   - the server-side reading: a board maps onto the stored scene's
 *     placement, the keyed scorer accepts every board that keeps the held
 *     constraints (any row, any order) and nothing else, an incomplete or
 *     double-placed board is not scored, and a miss points at the learner's
 *     own piece;
 *   - a lesson stored before the projection existed is still read as it was.
 */
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  checkGeneratedActivities,
  groupedBoardOf,
  realizeGeneratedLesson,
  studioTaskProblems,
  type LessonActivityPlan,
} from "../src/generated-activity.js";
import { STUDIO_TASK_FORBIDDEN_KEYS, groupedBoardPieceId, groupedBoardWireOrder, groupedPlacementsToWire, studioTaskV1Schema, type StudioTaskV1 } from "../src/generated-activity-contract.js";
import { correctAnswerFor, projectStepForClient, revealFor } from "../src/answer-key.js";
import { scoreAnswer } from "../src/score.js";
import { studioResponseFacts, studioResponseToLearnerWork, learnerWorkToStudioResponse, type StudioResponse } from "../src/studio-response.js";
import { groupedResponseFromWire, keyedMissTarget, studioKeyedResponse, studioMissTarget } from "../src/work-evidence.js";
import { lessonSchema, type Step } from "../src/types.js";
import { modelExample, sortExample } from "./helpers/grouped-board-examples.js";
import { FIXTURE_STUDIO_BOARD_SUBMISSION, FIXTURE_STUDIO_TASK_BUILD_THE_MODEL, FIXTURE_STUDIO_TASK_SORT_INTO_GROUPS } from "../../ui-state-contracts/src/payloads.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const FIXTURE = JSON.parse(readFileSync(resolve(HERE, "../fixtures/generated-activity-contract.json"), "utf8")) as {
  cases: Array<{ name: string; plan: LessonActivityPlan; example: { steps: Array<Record<string, any>> } & Record<string, unknown> }>;
};
const CTX = { tutorSlug: "nova", skillCode: "B16.FIXTURE", subject: "Mathematics" };
const GRADED = { scoringMode: "graded" as const };

function caseNamed(prefix: string) {
  const found = FIXTURE.cases.find((c) => c.name.startsWith(prefix));
  if (!found) throw new Error(`no fixture case ${prefix}`);
  return found;
}

function realize(prefix: string, edit?: (steps: Array<Record<string, any>>) => void): { steps: Step[]; plan: LessonActivityPlan; lesson: any } {
  const c = caseNamed(prefix);
  const raw = JSON.parse(JSON.stringify({ ...c.example, skillCode: CTX.skillCode }));
  edit?.(raw.steps);
  const realized = realizeGeneratedLesson(raw, c.plan, CTX);
  expect(realized.problems).toEqual([]);
  const lesson = lessonSchema.parse(realized.lesson);
  return { steps: lesson.steps, plan: c.plan, lesson };
}

const keysOf = (value: unknown): string[] =>
  Array.isArray(value) ? value.flatMap(keysOf) : value && typeof value === "object" ? Object.entries(value).flatMap(([k, v]) => [k, ...keysOf(v)]) : [];

/** A board that puts every piece in the column of the group the stored scene keys it to, on the given rows. */
function keyedBoard(step: Step, rowOf: (k: number) => number = (k) => k): StudioResponse {
  const grouped = groupedBoardOf(step)!;
  const sources = step.scene!.sources!;
  const zones = step.scene!.zones!;
  return {
    action: "board",
    placements: grouped.pieces.map((piece, k) => ({ pieceId: piece.id, col: zones.findIndex((zone) => zone.accepts === sources[piece.sourceIndex]!.category), row: rowOf(k) })),
  };
}

describe("sort-into-groups as a grouped board", () => {
  const { steps, plan, lesson } = realize("1-nova-gK-standard-standard");
  const sort = steps.find((s) => s.id === "s5")!;
  const task = sort.studioTask!;

  it("is a board task with named columns and hashed pieces", () => {
    expect(studioTaskV1Schema.parse(task)).toEqual(task);
    expect(task.action).toBe("board");
    expect(task.evidence).toBe("review");
    expect(task.hints).toBeUndefined();
    const groups = sort.activity!.content.groups!;
    expect(task.board).toEqual({ cols: groups.length, rows: sort.activity!.content.items!.length, groups: groups.map((g, col) => ({ id: `group:${col}`, label: g.label, col })) });
    expect(task.options.map((o) => o.label).sort()).toEqual(sort.activity!.content.items!.map((i) => i.label).sort());
    for (const option of task.options) expect(option.id).toMatch(/^piece:[0-9a-f]{8}$/);
    expect([...task.options].sort((a, b) => a.id.localeCompare(b.id))).toEqual(task.options);
    expect(studioTaskProblems(task, sort)).toEqual([]);
    expect(checkGeneratedActivities(lesson, plan, CTX)).toEqual([]);
  });

  it("carries no key: a different grouping of the same items projects to the identical task", () => {
    expect(keysOf(task).filter((k) => (STUDIO_TASK_FORBIDDEN_KEYS as readonly string[]).includes(k))).toEqual([]);
    // Swap the group of every item: the key is inverted, the task is not.
    const swapped = realize("1-nova-gK-standard-standard", (raw) => {
      for (const item of raw[4]!.activity.items) item.group = item.group === "a" ? "b" : "a";
    }).steps.find((s) => s.id === "s5")!;
    expect(swapped.scene!.sources!.map((s) => s.category)).not.toEqual(sort.scene!.sources!.map((s) => s.category));
    expect(swapped.studioTask).toEqual(task);
    // The Stage scene a client receives says nothing about the groups either.
    for (const step of [sort, swapped]) {
      const wire = projectStepForClient(step);
      expect(wire.scene!.sources!.every((s) => s.category === "item")).toBe(true);
      expect(wire.scene!.zones!.every((z) => z.accepts === "*" && z.capacity === step.scene!.sources!.length)).toBe(true);
      expect(JSON.stringify(wire)).not.toMatch(/"(group|category|accepts)":"[a-w]"/);
      expect(wire).not.toHaveProperty("answer");
      expect(wire.activity).not.toHaveProperty("content");
    }
    expect(projectStepForClient(swapped).scene).toEqual(projectStepForClient(sort).scene);
  });

  it("is scored against the held key: any rows, any order; a wrong column is a miss pointing at the learner's own piece", () => {
    const right = keyedBoard(sort);
    const keyed = studioKeyedResponse(sort, right);
    expect(keyed).toHaveProperty("sceneResponse");
    expect(scoreAnswer({ step: sort, shell: GRADED, answer: keyed as never, priorAttempts: 0, hintsUsed: 0 }).result).toBe("correct");
    // Every piece on row 0, or in reverse order: the same groups, the same verdict.
    for (const variant of [keyedBoard(sort, () => 0), { action: "board" as const, placements: [...(right as Extract<StudioResponse, { action: "board" }>).placements].reverse() }]) {
      expect(scoreAnswer({ step: sort, shell: GRADED, answer: studioKeyedResponse(sort, variant) as never, priorAttempts: 0, hintsUsed: 0 }).result).toBe("correct");
    }
    // One piece in the other column.
    const wrongBoard: StudioResponse = { action: "board", placements: (right as Extract<StudioResponse, { action: "board" }>).placements.map((p, k) => (k === 0 ? { ...p, col: p.col === 0 ? 1 : 0 } : p)) };
    const wrong = studioKeyedResponse(sort, wrongBoard)!;
    const first = scoreAnswer({ step: sort, shell: GRADED, answer: wrong as never, priorAttempts: 0, hintsUsed: 0 });
    expect(first).toMatchObject({ result: "incorrect", advance: false, masteryDelta: 0 });
    // A second miss is solved together at the quarter tier, as every keyed step.
    expect(scoreAnswer({ step: sort, shell: GRADED, answer: wrong as never, priorAttempts: 1, hintsUsed: 0 })).toMatchObject({ result: "support", advance: true });
    // A right board after a hint is half credit.
    const full = scoreAnswer({ step: sort, shell: GRADED, answer: keyed as never, priorAttempts: 0, hintsUsed: 0 }).masteryDelta;
    expect(scoreAnswer({ step: sort, shell: GRADED, answer: keyed as never, priorAttempts: 0, hintsUsed: 1 }).masteryDelta).toBe(Math.round(full * 0.5));
    const target = studioMissTarget(sort, keyedMissTarget(sort, wrong as never));
    expect(target).toEqual({ kind: "item", id: (wrongBoard as Extract<StudioResponse, { action: "board" }>).placements[0]!.pieceId });
  });

  it("an incomplete or double-placed board is not scored, and is never a miss", () => {
    const right = keyedBoard(sort) as Extract<StudioResponse, { action: "board" }>;
    expect(studioKeyedResponse(sort, { action: "board", placements: right.placements.slice(1) })).toBeNull();
    const doubled = { action: "board" as const, placements: [...right.placements, { ...right.placements[0]!, row: 1 }] };
    expect(studioKeyedResponse(sort, doubled)).toBeNull();
    expect(studioResponseFacts(task, doubled).mismatch).toBe("duplicate_option");
    expect(studioResponseFacts(task, { action: "board", placements: [{ pieceId: "piece:00000000", col: 0, row: 0 }] }).mismatch).toBe("unknown_option");
    expect(studioResponseFacts(task, { action: "board", placements: [{ pieceId: right.placements[0]!.pieceId, col: task.board!.cols, row: 0 }] }).mismatch).toBe("off_board");
    expect(studioResponseFacts(task, { action: "board", placements: [] }).blank).toBe(true);
    // The draft round-trips through learner-work/v1.
    const work = studioResponseToLearnerWork(task, right, { surfaceId: sort.activity!.responseBinding.surfaceId });
    expect(learnerWorkToStudioResponse(task, work)).toEqual(right);
  });

  it("a lesson stored before the projection is read as it was stored; a tampered projection is refused", () => {
    const legacy = JSON.parse(JSON.stringify(lesson));
    for (const step of legacy.steps) {
      if (step.activity?.template.id === "sort-into-groups") delete step.studioTask;
      // Before the projection the check had no task, so no practice task led to it.
      if (step.studioTask?.transfer) delete step.studioTask.transfer;
    }
    expect(checkGeneratedActivities(legacy, plan, CTX)).toEqual([]);
    const tampered = JSON.parse(JSON.stringify(lesson));
    const s5 = tampered.steps.find((s: Step) => s.id === "s5");
    s5.studioTask.board.groups[0].label = "Things that belong here: " + s5.activity.content.items[0].label;
    expect(checkGeneratedActivities(tampered, plan, CTX).join("; ")).toMatch(/step s5: the stored studioTask is not what the template derives/);
    const reordered = JSON.parse(JSON.stringify(lesson));
    reordered.steps.find((s: Step) => s.id === "s5").studioTask.options.reverse();
    expect(checkGeneratedActivities(reordered, plan, CTX).join("; ")).toMatch(/studioTask the board pieces are not in id order/);
  });
});

describe("build-the-model as a grouped board", () => {
  const { steps, plan, lesson } = realize("29-nova-g10-standard-standard");
  const model = steps.find((s) => s.id === "s5")!;
  const task = model.studioTask as StudioTaskV1;

  it("pieces are the parts, columns are what each part is or does", () => {
    expect(task.action).toBe("board");
    const parts = model.activity!.content.parts!;
    expect(task.options.map((o) => o.label).sort()).toEqual(parts.map((p) => p.label).sort());
    expect(task.board!.groups!.map((g) => g.label).sort()).toEqual(parts.map((p) => p.role).sort());
    expect(task.board!.rows).toBe(parts.length);
    expect(checkGeneratedActivities(lesson, plan, CTX)).toEqual([]);
  });

  it("carries no key: re-pairing the parts with the roles projects to the identical task", () => {
    const repaired = realize("29-nova-g10-standard-standard", (raw) => {
      const parts = raw[4]!.activity.parts as Array<{ label: string; role: string }>;
      const labels = parts.map((p) => p.label);
      // Rotate the labels over the roles: every part now does something else.
      parts.forEach((p, i) => { p.label = labels[(i + 1) % labels.length]!; });
    }).steps.find((s) => s.id === "s5")!;
    expect(repaired.studioTask).toEqual(task);
    expect(projectStepForClient(repaired).scene).toEqual(projectStepForClient(model).scene);
  });

  it("every board that keeps the held constraints is right; one swapped pair is a miss", () => {
    expect(scoreAnswer({ step: model, shell: GRADED, answer: studioKeyedResponse(model, keyedBoard(model)) as never, priorAttempts: 0, hintsUsed: 0 }).result).toBe("correct");
    expect(scoreAnswer({ step: model, shell: GRADED, answer: studioKeyedResponse(model, keyedBoard(model, (k) => 3 - (k % 4))) as never, priorAttempts: 0, hintsUsed: 0 }).result).toBe("correct");
    const right = keyedBoard(model) as Extract<StudioResponse, { action: "board" }>;
    const swapped: StudioResponse = { action: "board", placements: right.placements.map((p, k) => (k === 0 ? { ...p, col: right.placements[1]!.col } : k === 1 ? { ...p, col: right.placements[0]!.col } : p)) };
    expect(scoreAnswer({ step: model, shell: GRADED, answer: studioKeyedResponse(model, swapped) as never, priorAttempts: 0, hintsUsed: 0 }).result).toBe("incorrect");
  });
});

describe("the Stage scene of a grouped board (clients that do not mount the studio task)", () => {
  it("serves the sources in piece-id order and maps a Stage placement back to the stored scene", () => {
    for (const prefix of ["1-nova-gK-standard-standard", "29-nova-g10-standard-standard"]) {
      const step = realize(prefix).steps.find((s) => s.id === "s5")!;
      const order = groupedBoardWireOrder(step)!;
      const wire = projectStepForClient(step).scene!;
      expect(wire.sources!.map((s) => s.label)).toEqual(order.map((index) => step.scene!.sources![index]!.label));
      expect(wire.sources!.map((s) => groupedBoardPieceId(s.label))).toEqual(step.studioTask!.options.map((o) => o.id));
      // The keyed placement, in stored order, as a Stage client would send it (served order).
      const stored = step.scene!.sources!.map((source) => step.scene!.zones!.findIndex((zone) => zone.accepts === source.category));
      const sent = groupedPlacementsToWire(order, stored);
      const mapped = groupedResponseFromWire(step, { sceneResponse: { placements: sent } });
      expect(mapped.sceneResponse.placements).toEqual(stored);
      expect(scoreAnswer({ step, shell: GRADED, answer: mapped as never, priorAttempts: 0, hintsUsed: 0 }).result).toBe("correct");
      // The solve-together reveal, and the answer as a client submits it, are in served order too.
      expect(revealFor(step)).toEqual({ sceneResponse: { placements: sent } });
      expect(correctAnswerFor(step)).toEqual({ sceneResponse: { placements: sent } });
      // A Stage miss points at the source by its served position.
      const wrongStored = stored.map((zone, i) => (i === order[0] ? (zone === 0 ? 1 : 0) : zone));
      const target = studioMissTarget(step, keyedMissTarget(step, { sceneResponse: { placements: wrongStored } }), { studio: false });
      expect(target).toEqual({ kind: "source", id: "source:0" });
    }
  });
});

describe("the front-end fixtures (@aivo/ui-state-contracts)", () => {
  it("FIXTURE_STUDIO_TASK_* are exactly what the realizer emits for the synthetic examples", () => {
    const sort = sortExample().find((s) => s.id === "s5")!;
    const model = modelExample().find((s) => s.id === "s5")!;
    expect(sort.studioTask).toEqual(FIXTURE_STUDIO_TASK_SORT_INTO_GROUPS);
    expect(model.studioTask).toEqual(FIXTURE_STUDIO_TASK_BUILD_THE_MODEL);
    // The sample submission is the keyed board, and it scores as right on the stored step.
    const submission = FIXTURE_STUDIO_BOARD_SUBMISSION.response as unknown as StudioResponse;
    expect(scoreAnswer({ step: sort, shell: GRADED, answer: studioKeyedResponse(sort, submission) as never, priorAttempts: 0, hintsUsed: 0 }).result).toBe("correct");
    expect(studioResponseFacts(sort.studioTask!, submission).mismatch).toBeNull();
  });
});
