/**
 * aivo.studio-response.v1: the request value, its mapping onto
 * learner-work/v1 and back, what a response holds as evidence, and the
 * projection of a receipt onto the four studio dispositions.
 *
 * The route behaviour (draft, resume, review, refusals) is exercised over
 * Postgres in learning-svc (`tests/c17-studio-response.integration.test.ts`).
 */
import { describe, expect, it } from "vitest";
import { canonicalLearnerWorkResponse, learnerWorkSchema, learnerWorkShape, LEARNER_WORK_PART_KINDS } from "../src/learner-work.js";
import {
  STUDIO_RESPONSE_CONTRACT,
  learnerWorkToStudioResponse,
  studioDispositionOf,
  studioDraftSchema,
  studioObservationReading,
  studioResponseFacts,
  studioResponseSchema,
  studioResponseShape,
  studioResponseToLearnerWork,
  studioScoringResponse,
  studioSubmissionSchema,
  type StudioResponse,
  type StudioTaskFacts,
} from "../src/studio-response.js";
import type { StudioTaskV1 } from "../src/generated-activity-contract.js";

type Task = StudioTaskFacts & { board?: StudioTaskV1["board"] };
const SURFACE = "s5:studio";

const TASKS: Record<StudioResponse["action"], Task> = {
  mark: { action: "mark", options: [{ id: "option:1", label: "B" }, { id: "option:0", label: "A" }, { id: "option:2", label: "C" }] },
  order: { action: "order", options: [{ id: "item:0", label: "third" }, { id: "item:1", label: "first" }, { id: "item:2", label: "second" }] },
  model: { action: "model", options: [{ id: "mass", label: "Mass" }, { id: "push", label: "Push" }], model: { mass: { min: 1, max: 10, step: 1, unit: "kg" }, push: { min: 0, max: 50, unit: "N" } } },
  compose: { action: "compose", options: [{ id: "frame-1", label: "I think ___ because ___." }, { id: "frame-2", label: "One example is ___." }] },
  sketch: { action: "sketch", options: [{ id: "sun", label: "Sun" }, { id: "plant", label: "Plant" }], board: { cols: 4, rows: 3 } },
  board: { action: "board", options: [{ id: "red", label: "Red tile" }, { id: "blue", label: "Blue tile" }], board: { cols: 3, rows: 3 } },
  observe: { action: "observe", options: [{ id: "spoken", label: "Said aloud" }, { id: "pointed", label: "Pointed" }] },
};

const RESPONSES: Record<StudioResponse["action"], StudioResponse> = {
  mark: { action: "mark", selectedIds: ["option:2"] },
  order: { action: "order", orderedIds: ["item:1", "item:2", "item:0"] },
  model: { action: "model", values: { mass: 4, push: null } },
  compose: { action: "compose", fields: { "frame-1": "I think it sinks because it is dense.", "frame-2": "One example is a stone." }, inputMode: "aac" },
  sketch: { action: "sketch", strokeCount: 37, placements: [{ tokenId: "sun", col: 3, row: 0 }, { tokenId: "plant", col: 1, row: 2 }], description: "The sun is above the plant." },
  board: { action: "board", placements: [{ pieceId: "red", col: 0, row: 0 }, { pieceId: "blue", col: 2, row: 1 }, { pieceId: "red", col: 1, row: 1 }] },
  observe: { action: "observe", observerRole: "adult", status: "prompted", mode: "spoken", note: "Needed one reminder to start." },
};

const ACTIONS = Object.keys(RESPONSES) as Array<StudioResponse["action"]>;

describe("aivo.studio-response.v1: the value", () => {
  it("accepts the front end's seven bodies and nothing wider", () => {
    for (const action of ACTIONS) expect(studioResponseSchema.safeParse(RESPONSES[action]).success, action).toBe(true);
    // Strict: an extra field (a client verdict, a score) is refused, not ignored.
    expect(studioResponseSchema.safeParse({ ...RESPONSES.mark, correct: true }).success).toBe(false);
    expect(studioResponseSchema.safeParse({ ...RESPONSES.observe, status: "mastered" }).success).toBe(false);
    expect(studioResponseSchema.safeParse({ ...RESPONSES.compose, inputMode: "telepathy" }).success).toBe(false);
    expect(studioResponseSchema.safeParse({ action: "model", values: { mass: Number.POSITIVE_INFINITY } }).success).toBe(false);
    expect(studioResponseSchema.safeParse({ action: "erase" }).success).toBe(false);
  });

  it("is versioned: a draft and a submission name the contract and the served task", () => {
    const binding = { contract: STUDIO_RESPONSE_CONTRACT, taskId: "put-in-order.s5.0a1b2c3d", version: 1, response: RESPONSES.order };
    expect(studioDraftSchema.safeParse(binding).success).toBe(true);
    expect(studioSubmissionSchema.parse(binding).baseRevision).toBe(0);
    expect(studioDraftSchema.safeParse({ ...binding, contract: "aivo.studio-response.v2" }).success).toBe(false);
    // The client's own bookkeeping is not part of the contract: the server owns hints and history.
    expect(studioDraftSchema.safeParse({ ...binding, hintLevel: 2 }).success).toBe(false);
    expect(studioSubmissionSchema.safeParse({ ...binding, transfer: true }).success).toBe(false);
  });
});

describe("aivo.studio-response.v1: mapping onto learner-work/v1", () => {
  it("every action round-trips through the envelope", () => {
    for (const action of ACTIONS) {
      const work = studioResponseToLearnerWork(TASKS[action], RESPONSES[action], { surfaceId: SURFACE });
      expect(learnerWorkSchema.safeParse(work).success, action).toBe(true);
      expect(learnerWorkToStudioResponse(TASKS[action], work), action).toEqual(RESPONSES[action]);
    }
  });

  it("survives storage as JSON (what the draft record holds)", () => {
    for (const action of ACTIONS) {
      const stored = JSON.parse(JSON.stringify(studioResponseToLearnerWork(TASKS[action], RESPONSES[action], { surfaceId: SURFACE })));
      expect(learnerWorkToStudioResponse(TASKS[action], stored), action).toEqual(RESPONSES[action]);
    }
  });

  it("uses part kinds learner-work/v1 already had, and one added kind for an observation", () => {
    const kinds = (action: StudioResponse["action"]) => Object.keys(learnerWorkShape(studioResponseToLearnerWork(TASKS[action], RESPONSES[action], { surfaceId: SURFACE })).partKinds).sort();
    expect(kinds("mark")).toEqual(["selection"]);
    expect(kinds("order")).toEqual(["placement"]);
    // Numeric model values ride the existing `set-value` operation: no new kind.
    expect(kinds("model")).toEqual(["placement"]);
    expect(kinds("compose")).toEqual(["typed_step"]);
    expect(kinds("sketch")).toEqual(["placement", "typed_step"]);
    // The stroke count is view state on the envelope: it is in no part and not in the work's identity.
    const sketch = (strokeCount: number) => studioResponseToLearnerWork(TASKS.sketch, { ...(RESPONSES.sketch as Extract<StudioResponse, { action: "sketch" }>), strokeCount }, { surfaceId: SURFACE });
    expect(sketch(37).inkStrokeCount).toBe(37);
    expect(JSON.stringify(sketch(37).parts)).not.toContain("37");
    expect(canonicalLearnerWorkResponse(sketch(37))).toBe(canonicalLearnerWorkResponse(sketch(9000)));
    expect(kinds("board")).toEqual(["placement"]);
    expect(kinds("observe")).toEqual(["observation", "typed_step"]);
    expect([...LEARNER_WORK_PART_KINDS]).toEqual(["typed_step", "edit", "placement", "selection", "artifact", "capture_denied", "observation"]);
  });

  it("a model quantity set to null is left out and reads back as null", () => {
    const work = studioResponseToLearnerWork(TASKS.model, { action: "model", values: { mass: null, push: 12.5 } }, { surfaceId: SURFACE });
    expect(work.parts).toEqual([{ kind: "placement", id: "model", surfaceId: SURFACE, operations: [{ kind: "set-value", objectId: "push", value: 12.5 }] }]);
    expect(learnerWorkToStudioResponse(TASKS.model, work)).toEqual({ action: "model", values: { mass: null, push: 12.5 } });
  });

  it("compose carries its input mode as the envelope's response mode, and an empty response still round-trips", () => {
    const work = studioResponseToLearnerWork(TASKS.compose, RESPONSES.compose, { surfaceId: SURFACE, responseMode: "tap" });
    expect(work.responseMode).toBe("aac");
    const dictated = studioResponseToLearnerWork(TASKS.compose, { action: "compose", fields: { "frame-1": "x" }, inputMode: "dictated" }, { surfaceId: SURFACE });
    expect(dictated.responseMode).toBe("voice");
    const empty: StudioResponse = { action: "compose", fields: {}, inputMode: "typed" };
    expect(learnerWorkToStudioResponse(TASKS.compose, studioResponseToLearnerWork(TASKS.compose, empty, { surfaceId: SURFACE }))).toEqual(empty);
  });

  it("an envelope the mapping did not write is not guessed into a studio response", () => {
    const typed = learnerWorkSchema.parse({ contractVersion: "learner-work/v1", parts: [{ kind: "typed_step", id: "s1", text: "my own working" }] });
    expect(learnerWorkToStudioResponse(TASKS.mark, typed)).toBeNull();
    expect(learnerWorkToStudioResponse(TASKS.order, typed)).toBeNull();
    expect(learnerWorkToStudioResponse(TASKS.observe, typed)).toBeNull();
    // Saved for one action, read for another.
    expect(learnerWorkToStudioResponse(TASKS.board, studioResponseToLearnerWork(TASKS.mark, RESPONSES.mark, { surfaceId: SURFACE }))).toBeNull();
  });
});

describe("aivo.studio-response.v1: what a response holds", () => {
  const facts = (action: StudioResponse["action"], response: StudioResponse) => studioResponseFacts(TASKS[action], response);

  it("a complete response is neither blank nor the seed", () => {
    for (const action of ACTIONS) expect(facts(action, RESPONSES[action]), action).toMatchObject({ blank: false, unchangedSeed: false, mismatch: null });
  });

  it("the served order submitted as it was served is the seed, not an answer", () => {
    expect(facts("order", { action: "order", orderedIds: ["item:0", "item:1", "item:2"] })).toMatchObject({ unchangedSeed: true, blank: false });
    expect(facts("order", { action: "order", orderedIds: [] })).toMatchObject({ blank: true });
  });

  it("a composed field that is still its served frame, or only spaces, is not the learner's writing", () => {
    expect(facts("compose", { action: "compose", fields: { "frame-1": "I think ___ because ___.", "frame-2": "  One example is ___.  " }, inputMode: "typed" })).toMatchObject({ unchangedSeed: true, blank: false });
    expect(facts("compose", { action: "compose", fields: { "frame-1": "   ", "frame-2": "\n\t" }, inputMode: "typed" })).toMatchObject({ blank: true, unchangedSeed: false });
    expect(facts("compose", { action: "compose", fields: {}, inputMode: "typed" })).toMatchObject({ blank: true });
    // One frame completed is the learner's own writing, whatever the other still says.
    expect(facts("compose", { action: "compose", fields: { "frame-1": "I think it floats because it is hollow.", "frame-2": "One example is ___." }, inputMode: "typed" })).toMatchObject({ blank: false, unchangedSeed: false });
  });

  it("strokeCount is never evidence: strokes with nothing else are blank, and the count never changes a reading", () => {
    expect(facts("sketch", { action: "sketch", strokeCount: 5000, placements: [], description: "  " })).toMatchObject({ blank: true });
    const few = facts("sketch", { ...(RESPONSES.sketch as Extract<StudioResponse, { action: "sketch" }>), strokeCount: 0 });
    const many = facts("sketch", { ...(RESPONSES.sketch as Extract<StudioResponse, { action: "sketch" }>), strokeCount: 99_999 });
    expect(few).toEqual(many);
  });

  it("a model or a board that still equals the step's starter is the seed", () => {
    const starter = { surfaceId: SURFACE, parts: studioResponseToLearnerWork(TASKS.model, { action: "model", values: { mass: 5, push: 10 } }, { surfaceId: SURFACE }).parts };
    expect(studioResponseFacts(TASKS.model, { action: "model", values: { mass: 5, push: 10 } }, starter)).toMatchObject({ unchangedSeed: true });
    expect(studioResponseFacts(TASKS.model, { action: "model", values: { mass: 6, push: 10 } }, starter)).toMatchObject({ unchangedSeed: false });
    expect(facts("model", { action: "model", values: { mass: null, push: null } })).toMatchObject({ blank: true });
  });

  it("something the served task does not have is a mismatch, never a wrong answer", () => {
    expect(facts("mark", { action: "mark", selectedIds: ["option:9"] }).mismatch).toBe("unknown_option");
    expect(facts("mark", { action: "mark", selectedIds: ["option:1", "option:1"] }).mismatch).toBe("duplicate_option");
    expect(facts("order", { action: "order", orderedIds: ["item:0", "item:7", "item:2"] }).mismatch).toBe("unknown_option");
    expect(facts("model", { action: "model", values: { speed: 3 } }).mismatch).toBe("unknown_quantity");
    expect(facts("model", { action: "model", values: { mass: 500 } }).mismatch).toBe("out_of_range");
    expect(facts("board", { action: "board", placements: [{ pieceId: "red", col: 3, row: 0 }] }).mismatch).toBe("off_board");
    expect(facts("sketch", { action: "sketch", strokeCount: 1, placements: [{ tokenId: "sun", col: 0, row: 5 }], description: "" }).mismatch).toBe("off_board");
    expect(facts("observe", { action: "observe", observerRole: "adult", status: "prompted", mode: "danced" }).mismatch).toBe("unknown_option");
    expect(facts("mark", RESPONSES.order).mismatch).toBe("action_mismatch");
  });

  it("an observation is supported at most, and a declined one is not a response at all", () => {
    const read = (status: string, observerRole = "adult") => studioObservationReading({ action: "observe", observerRole, status } as Extract<StudioResponse, { action: "observe" }>);
    expect(read("independent")).toEqual({ observed: true, reasonCode: "adult_observation" });
    expect(read("prompted", "partner")).toEqual({ observed: true, reasonCode: "partner_observation" });
    expect(read("partner_assisted")).toEqual({ observed: true, reasonCode: "adult_observation" });
    expect(read("declined")).toEqual({ observed: false, reasonCode: "observation_declined" });
    expect(read("not_observed")).toEqual({ observed: false, reasonCode: "not_observed" });
  });

  it("derives the keyed scorer's input only from exactly one mark or a complete order", () => {
    expect(studioScoringResponse({ action: "mark", selectedIds: ["option:2"] }, { optionCount: 3 })).toEqual({ choiceIndex: 2 });
    expect(studioScoringResponse({ action: "mark", selectedIds: [] }, { optionCount: 3 })).toBeNull();
    expect(studioScoringResponse({ action: "mark", selectedIds: ["option:0", "option:1"] }, { optionCount: 3 })).toBeNull();
    expect(studioScoringResponse({ action: "mark", selectedIds: ["option:3"] }, { optionCount: 3 })).toBeNull();
    expect(studioScoringResponse({ action: "order", orderedIds: ["item:1", "item:2", "item:0"] }, { optionCount: 3 })).toEqual({ order: [1, 2, 0] });
    expect(studioScoringResponse({ action: "order", orderedIds: ["item:1", "item:2"] }, { optionCount: 3 })).toBeNull();
    expect(studioScoringResponse({ action: "order", orderedIds: ["item:1", "item:1", "item:0"] }, { optionCount: 3 })).toBeNull();
    expect(studioScoringResponse(RESPONSES.compose, { optionCount: 2 })).toBeNull();
  });

  it("the loggable shape holds an action and counts, never an id or a word the learner or an adult wrote", () => {
    for (const action of ACTIONS) {
      const shape = JSON.stringify(studioResponseShape(RESPONSES[action]));
      expect(shape).not.toMatch(/dense|stone|above the plant|reminder|option:|item:|frame-|sun|red/);
    }
    expect(studioResponseShape(RESPONSES.sketch)).toEqual({ action: "sketch", entries: 2, textFields: 1 });
  });
});

describe("aivo.studio-response.v1: dispositions are a projection of the receipt", () => {
  it("maps the four requested words onto receipt statuses", () => {
    // practice -> unassessed with a practice reason
    expect(studioDispositionOf({ status: "unassessed", reasonCode: "studio_practice" })).toBe("practice");
    // observed -> supported with an observation reason
    expect(studioDispositionOf({ status: "supported", reasonCode: "adult_observation" })).toBe("observed");
    expect(studioDispositionOf({ status: "supported", reasonCode: "partner_observation" })).toBe("observed");
    // pending_review -> submitted with a review-pending reason
    for (const reasonCode of ["rubric_review_pending", "outside_rubric_review", "scorer_unavailable", "adult_review_pending"]) {
      expect(studioDispositionOf({ status: "submitted", reasonCode }), reasonCode).toBe("pending_review");
    }
    // independent -> independent
    expect(studioDispositionOf({ status: "independent", reasonCode: null })).toBe("independent");
  });

  it("everything else is practice: help, a miss, a clarification request, a declined observation, a pass", () => {
    expect(studioDispositionOf({ status: "supported", reasonCode: "hint_used" })).toBe("practice");
    expect(studioDispositionOf({ status: "supported", reasonCode: "guided_practice" })).toBe("practice");
    expect(studioDispositionOf({ status: "submitted", reasonCode: null })).toBe("practice");
    expect(studioDispositionOf({ status: "unassessed", reasonCode: "unchanged_starter" })).toBe("practice");
    expect(studioDispositionOf({ status: "unassessed", reasonCode: "observation_declined" })).toBe("practice");
    expect(studioDispositionOf({ status: "skipped", reasonCode: "learner_skipped" })).toBe("practice");
    expect(studioDispositionOf({ status: "draft" })).toBe("practice");
  });
});
