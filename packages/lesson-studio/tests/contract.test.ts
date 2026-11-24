/**
 * The rules of the contract that are not visible in one example: what the
 * schemas refuse, how a check status and an outcome are read from a receipt,
 * how a step key is built and read back, and how the screens' `Work` maps
 * onto the `aivo.studio-response.v1` union.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { LEARNER_WORK_RESPONSE_MODES, LEARNER_WORK_STATUSES, type LearnerWorkReceipt } from "@aivo/lesson-shell/client";
import * as shell from "@aivo/lesson-shell/client";
import {
  LEARNER_WORK_INPUT_MODE_BY_STUDIO_MODE,
  STUDIO_COMPOSE_INPUT_MODES,
  STUDIO_DISPOSITIONS,
  STUDIO_DISPOSITION_RECEIPT,
  STUDIO_OBSERVATION_STATUSES,
  STUDIO_OBSERVER_ROLES,
  STUDIO_RESPONSE_CONTRACT,
  STUDIO_RESPONSE_MODES,
  STUDIO_TOOLS,
  emptyStudioWork,
  journeyStepStateFor,
  lessonCheckRequestSchema,
  lessonCheckResponseSchema,
  lessonDeliveryDocumentSchema,
  lessonJourneyAdvanceRequestSchema,
  lessonJourneyDocumentSchema,
  lessonSequenceDocumentSchema,
  lessonWorkDocumentSchema,
  lessonWorkSaveRequestSchema,
  lessonWorkSaveResponseSchema,
  parseStudioStepKey,
  servedLessonRequestSchema,
  studioCellPosition,
  studioCheckStatusFor,
  studioDispositionOf,
  studioResponseFromWork,
  studioResponseSchema,
  studioStepKey,
  studioSubmittedWorkSchema,
  studioTransferOffered,
  studioWorkSchema,
  studioWorkShowsWork,
  type LessonCheckResponse,
  type LessonDeliveryDocument,
  type LessonJourneyDocument,
  type LessonSequenceDocument,
  type StudioSubmittedWork,
} from "../src/client.js";

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../fixtures/v1");
const read = <T>(file: string): T => JSON.parse(readFileSync(path.join(dir, file), "utf8")) as T;
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

const sequence = read<LessonSequenceDocument>("growth-table.sequence.json");
const delivery = read<LessonDeliveryDocument>("growth-table.delivery.step-1.json");

describe("pins", () => {
  const request = sequence.sequence.steps[0]!;

  it("refuses a learner or profile pin that is a record id or an address", () => {
    for (const [pin, value] of [
      ["learnerKey", "0f8fad5b-d9cb-469f-a165-70867728950e"],
      ["learnerKey", "tenant-1/0F8FAD5B-D9CB-469F-A165-70867728950E"],
      ["learnerKey", "pupil@school.example"],
      ["profileRevision", "0f8fad5b-d9cb-469f-a165-70867728950e"],
    ] as const) {
      expect(servedLessonRequestSchema.safeParse({ ...request, [pin]: value }).success, `${pin}=${value}`).toBe(false);
    }
    // Assignment and occurrence ids are the ones Today already shows the client.
    expect(servedLessonRequestSchema.safeParse({ ...request, assignmentId: "0f8fad5b-d9cb-469f-a165-70867728950e", occurrenceId: "0f8fad5b-d9cb-469f-a165-70867728950f" }).success).toBe(true);
  });

  it("refuses a blank, padded or over-long pin and any extra field", () => {
    for (const value of ["", " padded", "line\nbreak", "x".repeat(513)]) expect(servedLessonRequestSchema.safeParse({ ...request, occurrenceId: value }).success).toBe(false);
    expect(servedLessonRequestSchema.safeParse({ ...request, learnerId: "raw" }).success).toBe(false);
    expect(servedLessonRequestSchema.safeParse({ ...request, iep: { note: "raw" } }).success).toBe(false);
  });
});

describe("the step key", () => {
  it("is the same for the same step of the same generation, and different for any other", () => {
    const key = studioStepKey(delivery.delivery);
    expect(key).toBe(delivery.stepKey);
    expect(studioStepKey(clone(delivery.delivery))).toBe(key);
    for (const pin of ["learnerKey", "assignmentId", "occurrenceId", "profileRevision", "objectiveId", "objectiveVersion", "rubricId", "rubricVersion", "generationId"] as const) {
      expect(studioStepKey({ ...delivery.delivery, [pin]: `${delivery.delivery[pin]}-other` }), pin).not.toBe(key);
    }
    // Punctuation inside a pin cannot make two steps collide.
    const a = studioStepKey({ ...delivery.delivery, assignmentId: "a/b", occurrenceId: "c" });
    const b = studioStepKey({ ...delivery.delivery, assignmentId: "a", occurrenceId: "b/c" });
    expect(a).not.toBe(b);
    expect(parseStudioStepKey(a)?.identity.assignmentId).toBe("a/b");
  });

  it("reads back only a canonical key of a served step", () => {
    const key = delivery.stepKey;
    expect(parseStudioStepKey(key)).toEqual({ identity: delivery.delivery.studio.served, studioId: "generated-step-1", studioVersion: delivery.delivery.generationId });
    for (const bad of [null, 7, "", "aivo-studio/1/a/b/c", key.replace("aivo-studio/1/", "aivo-studio/2/"), key.replace("generated-step-1", "generated%2Dstep-1"), `${key}/extra`, key.replace("synthetic-learner-scope-a/", "synthetic-learner-scope-b/"), "aivo-studio/1/a/b/c/practice", "aivo-studio/1/a/b/c/%E0%A4%A"]) {
      expect(parseStudioStepKey(bad), String(bad)).toBeNull();
    }
  });
});

describe("the served documents", () => {
  it("refuse a sequence whose steps do not share the scope and the generation", () => {
    for (const change of [{ learnerKey: "synthetic-learner-scope-z" }, { profileRevision: "synthetic-profile-revision-z" }, { expectedGenerationId: "synthetic-generation-other" }, { assignmentId: "synthetic-assignment-other" }, { occurrenceId: sequence.sequence.steps[0]!.occurrenceId }]) {
      const doc = clone(sequence);
      Object.assign(doc.sequence.steps[1]!, change);
      expect(lessonSequenceDocumentSchema.safeParse(doc).success, JSON.stringify(change)).toBe(false);
    }
    const nine = clone(sequence);
    nine.sequence.steps = Array.from({ length: 9 }, (_, index) => ({ ...sequence.sequence.steps[0]!, occurrenceId: `synthetic-step-${index}` }));
    expect(lessonSequenceDocumentSchema.safeParse(nine).success).toBe(false);
    const summary = clone(sequence);
    summary.stepSummaries[1]!.occurrenceId = "synthetic-other";
    expect(lessonSequenceDocumentSchema.safeParse(summary).success).toBe(false);
    expect(lessonSequenceDocumentSchema.safeParse({ ...sequence, contentSha256: "DE6C" }).success).toBe(false);
  });

  it("refuse a delivery that is not bound to its objective, generation and step key", () => {
    const change = (edit: (doc: LessonDeliveryDocument) => void) => {
      const doc = clone(delivery);
      edit(doc);
      return lessonDeliveryDocumentSchema.safeParse(doc).success;
    };
    expect(change(() => {})).toBe(true);
    expect(change((doc) => (doc.delivery.studio.skill = "synthetic-objective-other"))).toBe(false);
    expect(change((doc) => (doc.delivery.studio.version = "synthetic-generation-other"))).toBe(false);
    expect(change((doc) => (doc.delivery.generationId = "synthetic-generation-other"))).toBe(false);
    expect(change((doc) => (doc.delivery.studio.instanceKey = "wrong"))).toBe(false);
    expect(change((doc) => (doc.stepKey = read<LessonDeliveryDocument>("growth-table.delivery.step-2.json").stepKey))).toBe(false);
    expect(change((doc) => (doc.delivery.presentation.inputModes = ["ink"]))).toBe(false);
    expect(change((doc) => (doc.delivery.allowedModes = []))).toBe(false);
    expect(change((doc) => (doc.delivery.studio.options = [{ id: "same", label: "A" }, { id: "same", label: "B" }]))).toBe(false);
    expect(change((doc) => (doc.delivery.studio.options = []))).toBe(false);
    expect(change((doc) => (doc.delivery.studio.tool = "tap" as never))).toBe(false);
  });

  it("carry resources only as an approved location with a description, never a location of another kind", () => {
    const withVisual = (uri: string, alt = "A measuring tape") => {
      const doc = clone(delivery);
      doc.delivery.studio.visual = { uri, alt, width: 60, height: 20 };
      return lessonDeliveryDocumentSchema.safeParse(doc).success;
    };
    expect(withVisual("/media/synthetic/meter.png")).toBe(true);
    expect(withVisual("https://assets.invalid/meter.png")).toBe(true);
    for (const uri of ["http://assets.invalid/meter.png", "//assets.invalid/meter.png", "javascript:alert(1)", "data:image/png;base64,AAAA", "file:///etc/passwd", "meter.png", "/media/ meter.png", "/media\\meter.png"]) expect(withVisual(uri), uri).toBe(false);
    expect(withVisual("/media/synthetic/meter.png", " ")).toBe(false);
    const withAudio = (clip: Record<string, unknown>) => {
      const doc = clone(delivery) as unknown as { delivery: { studio: Record<string, unknown> } };
      doc.delivery.studio.audio = [clip];
      return lessonDeliveryDocumentSchema.safeParse(doc).success;
    };
    expect(withAudio({ label: "Play", uri: "/media/synthetic/a.wav" })).toBe(true);
    expect(withAudio({ label: "Hear", text: "Words to speak." })).toBe(true);
    expect(withAudio({ label: "Play" })).toBe(false);
    expect(withAudio({ uri: "/media/synthetic/a.wav" })).toBe(false);
    expect(withAudio({ label: "Play", uri: "/media/synthetic/a.wav", transcriptKey: "x" })).toBe(false);
  });
});

describe("work", () => {
  it("keeps source marks with a draft and out of a check", () => {
    const marked = { ...emptyStudioWork(), sourceMarks: [{ sourceIndex: 0, start: 0, end: 4, quote: "Mint", note: "synthetic note" }] };
    expect(studioWorkSchema.safeParse(marked).success).toBe(true);
    expect(studioSubmittedWorkSchema.safeParse(marked).success).toBe(false);
    const request = read<Record<string, unknown>>("check.practice.request.json");
    expect(lessonCheckRequestSchema.safeParse({ ...request, work: marked }).success).toBe(false);
  });

  it("bounds what a body can hold", () => {
    const base = emptyStudioWork();
    expect(studioWorkSchema.safeParse({ ...base, quantities: { p1: 101 } }).success).toBe(false);
    expect(studioWorkSchema.safeParse({ ...base, quantities: { p1: 1.5 } }).success).toBe(false);
    expect(studioWorkSchema.safeParse({ ...base, cells: { G1: "p1" } }).success).toBe(false);
    expect(studioWorkSchema.safeParse({ ...base, cells: { A5: "p1" } }).success).toBe(false);
    expect(studioWorkSchema.safeParse({ ...base, cells: { F4: "p1" } }).success).toBe(true);
    expect(studioWorkSchema.safeParse({ ...base, strokes: [[{ x: 0.5, y: 1.5 }]] }).success).toBe(false);
    expect(studioWorkSchema.safeParse({ ...base, strokes: Array.from({ length: 257 }, () => [{ x: 0, y: 0 }]) }).success).toBe(false);
    expect(studioWorkSchema.safeParse({ ...base, strokes: Array.from({ length: 17 }, () => Array.from({ length: 1024 }, () => ({ x: 0, y: 0 }))) }).success).toBe(false);
    expect(studioWorkSchema.safeParse({ ...base, support: "helped" }).success).toBe(false);
    expect(studioWorkSchema.safeParse({ ...base, grade: "A" }).success).toBe(false);
    expect(studioCellPosition("A1")).toEqual({ col: 0, row: 0 });
    expect(studioCellPosition("F4")).toEqual({ col: 5, row: 3 });
    expect(studioCellPosition("G1")).toBeNull();
  });

  it("counts work the way the screens do", () => {
    const base = emptyStudioWork();
    for (const tool of STUDIO_TOOLS) expect(studioWorkShowsWork(tool, base), tool).toBe(false);
    expect(studioWorkShowsWork("model", { ...base, quantities: { p1: 3 } })).toBe(false);
    expect(studioWorkShowsWork("model", { ...base, recordedCounts: true })).toBe(true);
    expect(studioWorkShowsWork("compose", { ...base, fields: { p1: "  " } })).toBe(false);
    expect(studioWorkShowsWork("sketch", { ...base, strokes: [[]] })).toBe(false);
    expect(studioWorkShowsWork("sketch", { ...base, description: "a plan" })).toBe(true);
    expect(studioWorkShowsWork("observe", { ...base, support: "not-observed" })).toBe(true);
  });

  it("refuses a save or a check without a revision, an attempt name or a known mode", () => {
    const save = read<Record<string, unknown>>("work.save.request.json");
    const { baseRevision: _dropped, ...withoutRevision } = save;
    expect(lessonWorkSaveRequestSchema.safeParse(withoutRevision).success).toBe(false);
    expect(lessonWorkSaveRequestSchema.safeParse({ ...save, inputMode: "tap" }).success).toBe(false);
    expect(lessonWorkSaveRequestSchema.safeParse({ ...save, draftKey: "aivo-studio/1/a/b/c/practice" }).success).toBe(false);
    const check = read<Record<string, unknown>>("check.practice.request.json");
    expect(lessonCheckRequestSchema.safeParse({ ...check, attemptKey: "has space" }).success).toBe(false);
    expect(lessonCheckRequestSchema.safeParse({ ...check, studioKey: ["p1"] }).success).toBe(false);
  });

  it("ties a load and a save reply to the revision they describe", () => {
    const empty = read<Record<string, unknown>>("work.load.empty.response.json");
    const resumed = read<Record<string, unknown>>("work.load.resume.response.json");
    expect(lessonWorkDocumentSchema.safeParse({ ...empty, revision: 1 }).success).toBe(false);
    expect(lessonWorkDocumentSchema.safeParse({ ...resumed, revision: 0 }).success).toBe(false);
    expect(lessonWorkDocumentSchema.safeParse({ ...resumed, revision: 1 }).success).toBe(false);
    const saved = read<{ receipt: LearnerWorkReceipt; revision: number }>("work.save.response.json");
    expect(lessonWorkSaveResponseSchema.safeParse({ ...saved, receipt: { ...saved.receipt, status: "independent" } }).success).toBe(false);
    expect(lessonWorkSaveResponseSchema.safeParse({ ...saved, revision: saved.revision + 1 }).success).toBe(false);
  });
});

describe("reading a receipt", () => {
  const facts = (status: LearnerWorkReceipt["status"], reasonCode: string | null = null, assistance?: LearnerWorkReceipt["assistance"]) => ({ status, reasonCode, assistance });

  it("gives every receipt status exactly one check status", () => {
    expect(studioCheckStatusFor(facts("independent"))).toBe("matched");
    expect(studioCheckStatusFor(facts("supported", "hint_used", "cue"))).toBe("matched");
    expect(studioCheckStatusFor(facts("supported", "revised_after_feedback", "cue"))).toBe("matched");
    expect(studioCheckStatusFor(facts("supported", "assisted_observation", "observation"))).toBe("review");
    expect(studioCheckStatusFor(facts("supported", null, "observation"))).toBe("review");
    expect(studioCheckStatusFor(facts("submitted", "adult_review_pending"))).toBe("review");
    expect(studioCheckStatusFor(facts("submitted"))).toBe("revise");
    expect(studioCheckStatusFor(facts("unassessed", "practice_only"))).toBe("review");
    expect(studioCheckStatusFor(facts("unassessed", "capture_denied"))).toBe("review");
    for (const status of ["draft", "conflict", "skipped"] as const) expect(studioCheckStatusFor(facts(status))).toBe("empty");
    expect(LEARNER_WORK_STATUSES.map((status) => studioCheckStatusFor(facts(status))).every(Boolean)).toBe(true);
  });

  it("maps the four published outcomes onto receipts and back", () => {
    for (const disposition of STUDIO_DISPOSITIONS) expect(studioDispositionOf(STUDIO_DISPOSITION_RECEIPT[disposition])).toBe(disposition);
    expect(STUDIO_DISPOSITION_RECEIPT).toEqual({
      practice: { status: "unassessed", reasonCode: "practice_only" },
      observed: { status: "supported", reasonCode: "assisted_observation" },
      pending_review: { status: "submitted", reasonCode: "adult_review_pending" },
      independent: { status: "independent", reasonCode: null },
    });
    // Help, an observation or a wait for review is never the independent outcome.
    for (const receipt of [facts("supported", "hint_used", "cue"), facts("supported", "assisted_observation", "observation"), facts("submitted", "adult_review_pending"), facts("unassessed", "practice_only"), facts("draft"), facts("skipped", "learner_skipped")]) {
      expect(studioDispositionOf(receipt)).not.toBe("independent");
    }
    expect(studioDispositionOf(facts("supported", "hint_used", "cue"))).toBeNull();
  });

  it("refuses a check reply whose status, fresh-task flag or revision disagrees with its receipt", () => {
    const ok = read<LessonCheckResponse>("check.pending-review.response.json");
    expect(lessonCheckResponseSchema.safeParse(ok).success).toBe(true);
    expect(lessonCheckResponseSchema.safeParse({ ...ok, check: { ...ok.check, status: "matched" } }).success).toBe(false);
    expect(lessonCheckResponseSchema.safeParse({ ...ok, transferOffered: false }).success).toBe(false);
    expect(lessonCheckResponseSchema.safeParse({ ...ok, revision: ok.revision + 1 }).success).toBe(false);
    expect(lessonCheckResponseSchema.safeParse({ ...ok, check: { ...ok.check, message: " " } }).success).toBe(false);
    expect(lessonCheckResponseSchema.safeParse({ ...ok, disposition: "independent" }).success).toBe(false);
    const independent = read<LessonCheckResponse>("check.independent.response.json");
    expect(lessonCheckResponseSchema.safeParse({ ...independent, workReceipt: { ...independent.workReceipt, status: "supported", reasonCode: "assisted_observation", assistance: "observation" } }).success).toBe(false);
    expect(studioTransferOffered("matched") && studioTransferOffered("review")).toBe(true);
    expect(studioTransferOffered("revise") || studioTransferOffered("empty")).toBe(false);
  });

  it("names a step's journey state from its latest receipt", () => {
    expect(journeyStepStateFor(null)).toBe("not_started");
    expect(journeyStepStateFor({ status: "draft", revisedFrom: null })).toBe("draft_saved");
    expect(journeyStepStateFor({ status: "conflict", revisedFrom: null })).toBe("draft_saved");
    expect(journeyStepStateFor({ status: "skipped", revisedFrom: null })).toBe("skipped");
    expect(journeyStepStateFor({ status: "unassessed", revisedFrom: null })).toBe("submitted");
    expect(journeyStepStateFor({ status: "submitted", revisedFrom: { attemptKey: "a", revision: 1, workDigest: null } })).toBe("revised");
  });
});

describe("the journey documents", () => {
  const during = read<LessonJourneyDocument>("journey.during.json");

  it("refuse a cursor outside the sequence, a current step that is not the cursor's, and a check on unchecked work", () => {
    const change = (edit: (doc: LessonJourneyDocument) => void) => {
      const doc = clone(during);
      edit(doc);
      return lessonJourneyDocumentSchema.safeParse(doc).success;
    };
    expect(change(() => {})).toBe(true);
    expect(change((doc) => (doc.cursor.stepIndex = 2))).toBe(false);
    expect(change((doc) => (doc.cursor = { stepIndex: 0, complete: true }))).toBe(false);
    expect(change((doc) => (doc.currentStep.occurrenceId = doc.steps[0]!.occurrenceId))).toBe(false);
    expect(change((doc) => (doc.steps[1]!.checkStatus = "review"))).toBe(false);
    expect(change((doc) => (doc.steps[1]!.workRevision = 3))).toBe(false);
    expect(change((doc) => (doc.steps[0]!.workRevision = 0))).toBe(false);
    expect(change((doc) => (doc.outcome = "held"))).toBe(false);
    expect(change((doc) => Object.assign(doc, { outcome: "held", heldReason: "evidence_not_verified" }))).toBe(true);
    expect(change((doc) => Object.assign(doc, { heldReason: "next_step_not_released" }))).toBe(false);
    expect(change((doc) => Object.assign(doc, { learnerKey: "synthetic-learner-scope-a" }))).toBe(false);
  });

  it("refuse an advance whose step, key or claimed check does not belong together", () => {
    const request = read<{ contract: string; advance: Record<string, unknown> }>("journey.advance.request.json");
    const change = (advance: Record<string, unknown>) => lessonJourneyAdvanceRequestSchema.safeParse({ ...request, advance: { ...request.advance, ...advance } }).success;
    expect(change({})).toBe(true);
    expect(change({ stepIndex: 1 })).toBe(false);
    expect(change({ draftKey: read<LessonDeliveryDocument>("growth-table.delivery.step-2.json").stepKey })).toBe(false);
    expect(change({ studioVersion: "synthetic-generation-other" })).toBe(false);
    expect(change({ checkStatus: "revise" })).toBe(false);
    expect(change({ checkStatus: "empty" })).toBe(false);
  });
});

describe("the mapping to aivo.studio-response.v1", () => {
  const base = emptyStudioWork();
  const options = { optionIds: ["p1", "p2"] };
  const map = (tool: (typeof STUDIO_TOOLS)[number], work: Partial<StudioSubmittedWork>, context: Partial<Parameters<typeof studioResponseFromWork>[2]> = {}) => {
    const response = studioResponseFromWork(tool, { ...base, ...work }, { ...options, ...context });
    if (response) expect(studioResponseSchema.safeParse(response).success).toBe(true);
    return response;
  };

  it("maps each tool's work onto its action", () => {
    expect(map("mark", { selected: ["p2", "px"] })).toEqual({ action: "mark", selectedIds: ["p2"] });
    expect(map("order", { ordered: ["p2", "p1"] })).toEqual({ action: "order", orderedIds: ["p2", "p1"] });
    expect(map("model", { quantities: { p1: 4 }, recordedCounts: true })).toEqual({ action: "model", values: { p1: 4, p2: 0 } });
    expect(map("model", { quantities: { p1: 4 } })).toEqual({ action: "model", values: { p1: null, p2: null } });
    expect(map("compose", { fields: { p1: "words", learnerReport: "kept out" } }, { inputMode: "dictate" })).toEqual({ action: "compose", fields: { p1: "words" }, inputMode: "dictated" });
    expect(map("compose", { fields: { p1: "words" } }, { inputMode: "manipulate" })).toBeNull();
    expect(map("compose", { fields: { p1: "words" } })).toBeNull();
    expect(map("sketch", { strokes: [[{ x: 0, y: 0 }], []], cells: { B2: "p1" }, description: "a plan" })).toEqual({ action: "sketch", strokeCount: 1, placements: [{ tokenId: "p1", col: 1, row: 1 }], description: "a plan" });
    expect(map("board", { cells: { F4: "p2", A1: "p1", C1: "px" }, description: "in words" })).toEqual({ action: "board", placements: [{ pieceId: "p1", col: 0, row: 0 }, { pieceId: "p2", col: 5, row: 3 }] });
  });

  it("makes an observation only from an observer's record and the host's own role", () => {
    expect(map("observe", { fields: { learnerReport: "p1" } }, { observerRole: "adult" })).toBeNull();
    expect(map("observe", { support: "prompted", observation: "p1", description: "synthetic note" })).toBeNull();
    expect(map("observe", { support: "prompted", observation: "p1", description: "synthetic note" }, { observerRole: "adult" })).toEqual({ action: "observe", observerRole: "adult", status: "prompted", mode: "p1", note: "synthetic note" });
    expect(map("observe", { support: "partner-assisted" }, { observerRole: "partner" })).toEqual({ action: "observe", observerRole: "partner", status: "partner_assisted" });
    expect(map("observe", { support: "not-observed" }, { observerRole: "adult" })).toEqual({ action: "observe", observerRole: "adult", status: "not_observed" });
  });

  it("names every runtime mode in the receipt's vocabulary", () => {
    expect(Object.keys(LEARNER_WORK_INPUT_MODE_BY_STUDIO_MODE).sort()).toEqual([...STUDIO_RESPONSE_MODES].sort());
    for (const mode of Object.values(LEARNER_WORK_INPUT_MODE_BY_STUDIO_MODE)) expect(LEARNER_WORK_RESPONSE_MODES).toContain(mode);
  });
});

describe("aivo.studio-response.v1 has one definition", () => {
  const widest: StudioSubmittedWork = {
    ...emptyStudioWork(),
    selected: Array.from({ length: 10 }, (_, index) => `p${index}`),
    ordered: Array.from({ length: 10 }, (_, index) => `p${9 - index}`),
    quantities: Object.fromEntries(Array.from({ length: 10 }, (_, index) => [`p${index}`, 100])),
    recordedCounts: true,
    fields: Object.fromEntries(Array.from({ length: 3 }, (_, index) => [`p${index}`, "w".repeat(4000)])),
    strokes: [[{ x: 0, y: 0 }]],
    cells: Object.fromEntries(["A1", "B2", "C3", "D4", "E1", "F4"].map((cell, index) => [cell, `p${index}`])),
    description: "d".repeat(2000),
    observation: "p1",
    support: "prompted",
  };
  const optionIds = Array.from({ length: 10 }, (_, index) => `p${index}`);

  it("is the lesson runtime's union, re-exported, under the names this package published", () => {
    expect(studioResponseSchema).toBe(shell.studioResponseSchema);
    expect(STUDIO_RESPONSE_CONTRACT).toBe(shell.STUDIO_RESPONSE_CONTRACT);
    expect(STUDIO_COMPOSE_INPUT_MODES).toBe(shell.STUDIO_COMPOSE_INPUT_MODES);
    expect(STUDIO_OBSERVER_ROLES).toBe(shell.LEARNER_WORK_OBSERVER_ROLES);
    expect(STUDIO_OBSERVATION_STATUSES).toBe(shell.LEARNER_WORK_OBSERVATION_STATUSES);
  });

  it("takes everything the widest Work maps to, for every tool, and each value is stored and read back through learner-work/v1", () => {
    expect(studioSubmittedWorkSchema.safeParse(widest).success).toBe(true);
    for (const tool of STUDIO_TOOLS) {
      const response = studioResponseFromWork(tool, widest, { optionIds, inputMode: "type", observerRole: "adult" });
      expect(response, tool).not.toBeNull();
      expect(shell.studioResponseSchema.safeParse(response).success, tool).toBe(true);
      const task = { action: response!.action, options: optionIds.map((id) => ({ id, label: id })), model: Object.fromEntries(optionIds.map((id) => [id, {}])) };
      const work = shell.studioResponseToLearnerWork(task, response!, { surfaceId: "step:studio" });
      expect(shell.learnerWorkToStudioResponse(task, JSON.parse(JSON.stringify(work))), tool).toEqual(response);
    }
  });

  it("maps to null, never to an unparseable value, when an option id is not one a learner-work operation stores", () => {
    expect(studioResponseFromWork("mark", { ...emptyStudioWork(), selected: ["two words"] }, { optionIds: ["two words"] })).toBeNull();
    expect(studioResponseFromWork("mark", { ...emptyStudioWork(), selected: ["p1"] }, { optionIds: ["p1"] })).toEqual({ action: "mark", selectedIds: ["p1"] });
  });

  it("the lesson runtime reads this contract's four receipts as the same four outcomes", () => {
    for (const disposition of STUDIO_DISPOSITIONS) {
      expect(shell.studioDispositionOf(STUDIO_DISPOSITION_RECEIPT[disposition]), disposition).toBe(disposition);
      expect(studioDispositionOf(STUDIO_DISPOSITION_RECEIPT[disposition]), disposition).toBe(disposition);
    }
  });
});
