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
import { independentTryTurn, practiceTurnObservedLevels, practiceTurnOwnParts, practiceTurnReceiptFacts, readPracticeTurnSubmission } from "../src/studio-practice-turn.js";
import {
  STUDIO_COMPOSE_FIELD_MAX_CHARS,
  STUDIO_COMPOSE_MAX_FIELDS,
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

describe("aivo.studio-response.v1: one union for the lesson shell and the lesson studio", () => {
  it("takes what the studio runtime's Work can hold: a composed field of 4000 characters, sixteen fields", () => {
    const long = "é".repeat(STUDIO_COMPOSE_FIELD_MAX_CHARS);
    expect(studioResponseSchema.safeParse({ action: "compose", fields: { "frame-1": long }, inputMode: "typed" }).success).toBe(true);
    expect(studioResponseSchema.safeParse({ action: "compose", fields: { "frame-1": `${long}x` }, inputMode: "typed" }).success).toBe(false);
    const many = (count: number) => Object.fromEntries(Array.from({ length: count }, (_, index) => [`f${index}`, "x"]));
    expect(studioResponseSchema.safeParse({ action: "compose", fields: many(STUDIO_COMPOSE_MAX_FIELDS), inputMode: "typed" }).success).toBe(true);
    expect(studioResponseSchema.safeParse({ action: "compose", fields: many(STUDIO_COMPOSE_MAX_FIELDS + 1), inputMode: "typed" }).success).toBe(false);
  });

  it("a composed field longer than one typed line continues in the next part and reads back whole", () => {
    // 1999 characters, then a two-unit emoji straddling the 2000 boundary, then more.
    const text = `${"a".repeat(1999)}😀${"b".repeat(1500)}`;
    const response: StudioResponse = { action: "compose", fields: { "frame-1": text, "frame-2": "short" }, inputMode: "typed" };
    const work = studioResponseToLearnerWork(TASKS.compose, response, { surfaceId: SURFACE });
    expect(work.parts.map((part) => part.id)).toEqual(["frame-1", "frame-1~2", "frame-2"]);
    // No typed line is over the learner-work bound, and no surrogate pair is cut in two.
    for (const part of work.parts) if (part.kind === "typed_step") expect(part.text.length).toBeLessThanOrEqual(2000);
    expect(work.parts[0]!.kind === "typed_step" && work.parts[0]!.text.length).toBe(1999);
    expect(learnerWorkToStudioResponse(TASKS.compose, JSON.parse(JSON.stringify(work)))).toEqual(response);
    // Several fields at the bound still fit the envelope's part count.
    const widest: StudioResponse = { action: "compose", fields: Object.fromEntries(Array.from({ length: 4 }, (_, index) => [`f${index}`, "z".repeat(STUDIO_COMPOSE_FIELD_MAX_CHARS)])), inputMode: "typed" };
    expect(learnerWorkToStudioResponse({ action: "compose", options: [] }, studioResponseToLearnerWork({ action: "compose", options: [] }, widest, { surfaceId: SURFACE }))).toEqual(widest);
  });
});

describe("aivo.studio-response.v1 on a studio practice try (studio-practice-turn/v1)", () => {
  const turn = independentTryTurn("sp-try");
  const anyAction = (response: StudioResponse) => studioResponseToLearnerWork({ action: response.action, options: [] }, response, { surfaceId: turn.work!.surfaceId });
  const read = (response: StudioResponse, submittedBy: "learner" | "adult") => readPracticeTurnSubmission({ turn, submitted: anyAction(response), submittedBy });

  it("the try lists every learner-work part kind, the observation kind included", () => {
    expect(turn.work!.partKinds).toEqual([...LEARNER_WORK_PART_KINDS]);
    expect(turn.work!.partKinds).toContain("observation");
  });

  it("a learner's studio response is read as the learner's own work, and the starter sent back is not", () => {
    expect(read({ action: "compose", fields: { "my-try": "I tried it by counting on from seven." }, inputMode: "typed" }, "learner")).toMatchObject({ status: "work_received", form: "explanation", workKept: true, advance: true });
    expect(read({ action: "mark", selectedIds: ["a"] }, "learner")).toMatchObject({ status: "work_received", form: "action" });
    expect(read({ action: "model", values: { mass: 4 } }, "learner")).toMatchObject({ status: "work_received", form: "action" });
    expect(read({ action: "board", placements: [{ pieceId: "red", col: 0, row: 0 }] }, "learner")).toMatchObject({ status: "work_received", form: "action" });
    expect(read({ action: "sketch", strokeCount: 3, placements: [], description: "A number line with a jump of three." }, "learner")).toMatchObject({ status: "work_received", form: "explanation" });
    // The served starter, nothing at all, and strokes with nothing else: not work, and the learner stays on the try.
    expect(read({ action: "compose", fields: { "my-try": " I tried it by " }, inputMode: "typed" }, "learner")).toMatchObject({ status: "starter_unchanged", advance: false, workKept: false });
    expect(read({ action: "mark", selectedIds: [] }, "learner")).toMatchObject({ status: "starter_unchanged", advance: false });
    expect(read({ action: "sketch", strokeCount: 5000, placements: [], description: "" }, "learner")).toMatchObject({ status: "starter_unchanged", advance: false });
  });

  it("an observe response is an observer's record: refused from a learner, supported at most from an adult, and its note is never the learner's work", () => {
    const observed: StudioResponse = { action: "observe", observerRole: "adult", status: "independent", note: "Explained it to a partner." };
    expect(read(observed, "learner")).toEqual({ refused: true, status: 403, error: "practice_observation_requires_adult" });
    expect(read(observed, "adult")).toMatchObject({ status: "observed", form: "observation", observation: "independent" });
    expect(practiceTurnReceiptFacts(read(observed, "adult") as never)).toMatchObject({ result: "support", countsTowardMastery: false, practiceOnly: true });
    // Not seen, or declined, with a note: nothing closes, and the note is not read as the learner's explanation.
    expect(read({ action: "observe", observerRole: "adult", status: "not_observed", note: "Was out of the room." }, "adult")).toMatchObject({ status: "not_observed", advance: false, workKept: false });
    expect(read({ action: "observe", observerRole: "partner", status: "declined", note: "Not today." }, "adult")).toMatchObject({ status: "observation_declined", advance: false, workKept: false });
    expect(practiceTurnOwnParts(anyAction(observed), turn.work!)).toEqual([]);
    expect(practiceTurnObservedLevels(anyAction(observed), turn.work!)).toEqual(["independent"]);
    // The envelope form C16 defined (a selection on the observation surface) reads the same way.
    const selection = learnerWorkSchema.parse({ contractVersion: "learner-work/v1", parts: [{ kind: "selection", id: "seen", surfaceId: turn.work!.observation.surfaceId, ids: ["independent"] }] });
    expect(readPracticeTurnSubmission({ turn, submitted: selection, submittedBy: "learner" })).toEqual(read(observed, "learner"));
    expect(readPracticeTurnSubmission({ turn, submitted: selection, submittedBy: "adult" })).toMatchObject({ status: "observed", observation: "independent" });
    // An observation is never read from a saved draft.
    expect(readPracticeTurnSubmission({ turn, submitted: null, saved: anyAction(observed), submittedBy: "adult" })).toMatchObject({ status: "acknowledged" });
  });

  it("the receipt of an observed practice try projects to the observed disposition, and everything else to practice", () => {
    expect(studioDispositionOf({ status: "supported", reasonCode: "practice_adult_observation" })).toBe("observed");
    expect(studioDispositionOf({ status: "unassessed", reasonCode: "practice_work_received" })).toBe("practice");
    expect(studioDispositionOf({ status: "unassessed", reasonCode: "practice_starter_unchanged" })).toBe("practice");
    expect(studioDispositionOf({ status: "skipped", reasonCode: "practice_deferred" })).toBe("practice");
  });
});
