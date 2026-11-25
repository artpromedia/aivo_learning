/**
 * B16-B18 (studio templates): sort-into-groups and build-the-model served as
 * `aivo.studio-task.v1` `board` tasks with named columns, through the real
 * draft, resume and answer routes over migrated Postgres. DB-gated like
 * every learning-svc route suite (skips without DATABASE_URL, REQUIRED under
 * AIVO_REQUIRE_DB_CERTIFICATION=1).
 *
 * What it shows:
 *   - the learner-facing session read carries the studio task and a Stage
 *     scene with no grouping in it: no category, no zone rule, no capacity,
 *     sources in piece-id order;
 *   - a board draft is saved as a learner-work/v1 envelope with a draft
 *     receipt and restored on resume as the value that was sent;
 *   - the server checks the learner's grouping against the key it holds:
 *     every board that keeps the constraints is right (the row is free),
 *     anything else is a miss whose cue points at the learner's own piece,
 *     on the keyed ladder's tiers (a miss first, a right board after it is
 *     supported, an unaided right board on the fresh check is independent);
 *   - an incomplete board and a piece placed twice are held, never a miss;
 *   - a Stage client's placement, in served order, is mapped back to the
 *     stored scene and scored the same way.
 *
 * Generated steps are STUB GENERATIONS (canned content, no model).
 * Synthetic identities and work only.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import {
  STUDIO_RESPONSE_CONTRACT,
  STUDIO_TASK_FORBIDDEN_KEYS,
  groupedBoardOf,
  groupedBoardWireOrder,
  groupedPlacementsToWire,
  learnerWorkReceiptSchema,
  workEvidenceSchema,
  type Step,
  type StudioResponse,
} from "@aivo/lesson-shell";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { call, seedFamily, type CallResult } from "./helpers/k12-7-harness.js";
import { answer, base, bootC17, draft, sample, sessionAt, settleSamples, type C17Harness } from "./helpers/c17-harness.js";
import { modelLesson, realizedLesson, stepOf } from "./helpers/c17-fixtures.js";

const SKIP = dbSuiteSkip();
let c: C17Harness;

before(async () => {
  if (SKIP) return;
  c = await bootC17();
});

after(async () => {
  if (SKIP) return;
  try {
    settleSamples();
  } finally {
    await c?.close();
  }
});

const family = () => seedFamily(c.h, { grade: "3", label: "b16" });
const sortLesson = () => realizedLesson({ tutorSlug: "nova", gradeTarget: "3", objective: "Sort shapes by their attributes" });

const studio = (step: Step, response: StudioResponse, over: Record<string, unknown> = {}) => ({ contract: STUDIO_RESPONSE_CONTRACT, taskId: step.studioTask!.taskId, version: step.studioTask!.version, response, ...over });
const review = (token: string, sessionId: string, step: Step, response: StudioResponse, baseRevision = 0) => answer(c.h, token, sessionId, step, { studio: studio(step, response, { baseRevision }) });

/** The board the stored scene keys: each piece in the column of its group, on the rows given. */
function keyedBoard(step: Step, rowOf: (k: number) => number = (k) => k): Extract<StudioResponse, { action: "board" }> {
  const grouped = groupedBoardOf(step)!;
  const sources = step.scene!.sources!;
  const zones = step.scene!.zones!;
  return { action: "board", placements: grouped.pieces.map((piece, k) => ({ pieceId: piece.id, col: zones.findIndex((zone) => zone.accepts === sources[piece.sourceIndex]!.category), row: rowOf(k) })) };
}

/** Everything a learner client is sent in an answer reply, as text. */
const replyText = (res: CallResult) => JSON.stringify(res.body);

function assertKeyFree(text: string, step: Step) {
  // A zone takes any item and every source is a plain item: no group rule is sent.
  assert.doesNotMatch(text, /"accepts":"(?!\*")/);
  assert.doesNotMatch(text, /"category":"(?!item")/);
  const content = step.activity!.content;
  // No item is ever sent beside the group it belongs to.
  for (const item of content.items ?? []) {
    const group = content.groups!.find((g) => g.id === item.group)!;
    assert.ok(!text.includes(`${item.label}: ${group.label}`) && !text.includes(`"group":"${item.group}"`), "no grouping is sent");
  }
  for (const part of content.parts ?? []) assert.ok(!text.includes(`${part.label}: ${part.role}`), "no pairing is sent");
}

test("the learner-facing read: the studio task and a Stage scene that say nothing about the grouping", { skip: SKIP }, async () => {
  const fam = await family();
  const step = stepOf(sortLesson(), "sort-into-groups", "practice", "b16-sort-wire");
  const sessionId = await sessionAt(c.h, fam, step);
  const read = await call(c.h, fam.learnerToken, "GET", base(sessionId));
  assert.equal(read.status, 200, read.raw.slice(0, 300));
  const wire = (read.body.lesson?.steps ?? read.body.steps ?? []).find((s: Step) => s.id === step.id) as Step;
  assert.ok(wire, read.raw.slice(0, 300));
  assert.deepEqual(wire.studioTask, step.studioTask);
  assert.equal(wire.studioTask!.action, "board");
  const keys: string[] = [];
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object") for (const [k, child] of Object.entries(v)) (keys.push(k), walk(child));
  };
  walk(wire.studioTask);
  assert.deepEqual(keys.filter((k) => (STUDIO_TASK_FORBIDDEN_KEYS as readonly string[]).includes(k)), []);
  assert.ok(wire.scene!.sources!.every((s) => s.category === "item"));
  assert.ok(wire.scene!.zones!.every((z) => z.accepts === "*" && z.capacity === step.scene!.sources!.length));
  const order = groupedBoardWireOrder(step)!;
  assert.deepEqual(wire.scene!.sources!.map((s) => s.label), order.map((i) => step.scene!.sources![i]!.label));
  assert.equal((wire as any).activity?.content, undefined);
  assert.equal((wire as any).activity?.rubric, undefined);
  assertKeyFree(JSON.stringify(wire), step);
});

test("sort-into-groups: draft and resume, a held incomplete board, a miss on the learner's own piece, then a supported right board", { skip: SKIP }, async () => {
  const fam = await family();
  const step = stepOf(sortLesson(), "sort-into-groups", "practice", "b16-sort-practice");
  const sessionId = await sessionAt(c.h, fam, step);
  const right = keyedBoard(step);

  // Draft: one piece placed. Restored on resume as it was sent.
  const partial: StudioResponse = { action: "board", placements: right.placements.slice(0, 1) };
  const saved = await draft(c.h, fam.learnerToken, sessionId, step, 0, { studio: studio(step, partial) });
  assert.equal(saved.status, 200, saved.raw.slice(0, 400));
  assert.equal(saved.body.receipt.status, "draft");
  const read = await call(c.h, fam.parentToken, "GET", base(sessionId));
  assert.deepEqual(read.body.taskSupport.studio[step.id].response, partial);

  // Review the incomplete board: held, nothing scored, not a miss.
  const held = await review(fam.learnerToken, sessionId, step, partial, saved.body.revision);
  assert.equal(held.status, 200, held.raw.slice(0, 400));
  assert.equal(held.body.advance, false);
  assert.notEqual(held.body.result, "incorrect");
  assert.equal(learnerWorkReceiptSchema.parse(held.body.workReceipt).status, "unassessed");
  assert.equal(held.body.workReceipt.reasonCode, "incomplete_response");
  sample("studio.board.sort-incomplete-held", held);

  // One piece in the other column: a miss, pointing at that piece.
  const moved = right.placements[0]!;
  const wrong: StudioResponse = { action: "board", placements: right.placements.map((p, k) => (k === 0 ? { ...p, col: p.col === 0 ? 1 : 0 } : p)) };
  const miss = await review(fam.learnerToken, sessionId, step, wrong, held.body.workReceipt.revision);
  assert.equal(miss.status, 200, miss.raw.slice(0, 400));
  assert.equal(miss.body.result, "incorrect");
  assert.equal(miss.body.advance, false);
  const evidence = workEvidenceSchema.parse(miss.body.workEvidence);
  assert.deepEqual(evidence.feedback?.target, { kind: "item", id: moved.pieceId });
  assert.deepEqual(evidence.criteria, [{ id: "keyed", outcome: "not_met" }]);
  assert.equal(evidence.studio?.disposition, "practice");
  assertKeyFree(replyText(miss), step);
  sample("studio.board.sort-misplaced-piece", miss);

  // The learner moves it back, every piece on row 0: right, after feedback, so supported.
  const fixed = keyedBoard(step, () => 0);
  const ok = await review(fam.learnerToken, sessionId, step, fixed, miss.body.workReceipt.revision);
  assert.equal(ok.status, 200, ok.raw.slice(0, 400));
  assert.equal(ok.body.result, "correct");
  const receipt = learnerWorkReceiptSchema.parse(ok.body.workReceipt);
  assert.equal(receipt.status, "supported");
  assert.equal(receipt.evidence?.content.kind, "studio_task");
  assert.equal(receipt.evidence?.scorer, "keyed-step/1");
  assert.ok(ok.body.masteryDelta > 0 && ok.body.masteryDelta < (step.masteryDelta ?? 10));
  sample("studio.board.sort-right-after-feedback", ok);
});

test("sort-into-groups: the fresh check right first time is independent; a piece placed twice is held", { skip: SKIP }, async () => {
  const fam = await family();
  const check = stepOf(sortLesson(), "sort-into-groups", "independent_check", "b16-sort-check");
  const sessionId = await sessionAt(c.h, fam, check);
  const right = keyedBoard(check, (k) => (k * 3) % (check.studioTask!.board!.rows));
  const doubled: StudioResponse = { action: "board", placements: [...right.placements, { ...right.placements[0]!, row: 0 }] };
  const held = await review(fam.learnerToken, sessionId, check, doubled);
  assert.equal(held.status, 200, held.raw.slice(0, 400));
  assert.equal(held.body.workReceipt.reasonCode, "response_not_on_served_task");
  assert.equal(held.body.advance, false);
  const fresh = await review(fam.learnerToken, sessionId, check, right, held.body.workReceipt.revision);
  assert.equal(fresh.status, 200, fresh.raw.slice(0, 400));
  // A clarification hold is not an attempt and not help: the fresh check stays independent.
  assert.equal(learnerWorkReceiptSchema.parse(fresh.body.workReceipt).status, "independent", fresh.raw.slice(0, 600));
  assert.equal(fresh.body.workEvidence.studio.disposition, "independent");
  sample("studio.board.sort-check-independent", fresh);
});

test("build-the-model: any board that keeps the held constraints is right; a swapped pair is a miss", { skip: SKIP }, async () => {
  const lesson = modelLesson();
  const step = stepOf(lesson, "build-the-model", "independent_check", "b16-model-check");
  assert.equal(step.studioTask?.action, "board");
  const rows = step.studioTask!.board!.rows;
  for (const rowOf of [(k: number) => k, (k: number) => rows - 1 - k, () => rows - 1]) {
    const fam = await family();
    const sessionId = await sessionAt(c.h, fam, step);
    const res = await review(fam.learnerToken, sessionId, step, keyedBoard(step, rowOf));
    assert.equal(res.status, 200, res.raw.slice(0, 400));
    assert.equal(res.body.result, "correct");
    assert.equal(res.body.workReceipt.status, "independent");
  }
  const fam = await family();
  const sessionId = await sessionAt(c.h, fam, step);
  const right = keyedBoard(step);
  const swapped: StudioResponse = { action: "board", placements: right.placements.map((p, k) => (k === 0 ? { ...p, col: right.placements[1]!.col } : k === 1 ? { ...p, col: right.placements[0]!.col } : p)) };
  const miss = await review(fam.learnerToken, sessionId, step, swapped);
  assert.equal(miss.body.result, "incorrect");
  assert.equal(miss.body.workEvidence.feedback.target.kind, "item");
  assertKeyFree(replyText(miss), step);
  sample("studio.board.model-swapped-pair", miss);
});

test("a Stage client's placement, in served order, is mapped back to the stored scene", { skip: SKIP }, async () => {
  const fam = await family();
  const step = stepOf(sortLesson(), "sort-into-groups", "independent_check", "b16-sort-stage");
  const sessionId = await sessionAt(c.h, fam, step);
  const stored = step.scene!.sources!.map((source) => step.scene!.zones!.findIndex((zone) => zone.accepts === source.category));
  const sent = groupedPlacementsToWire(groupedBoardWireOrder(step)!, stored);
  const res = await answer(c.h, fam.learnerToken, sessionId, step, { response: { sceneResponse: { placements: sent } } });
  assert.equal(res.status, 200, res.raw.slice(0, 400));
  assert.equal(res.body.result, "correct");
  assert.equal(res.body.workReceipt.status, "independent");
});
