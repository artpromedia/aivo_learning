/**
 * The versioned example (`fixtures/v1/`) is a set of documents of this
 * contract. Every file parses with the schema its index entry names, holds
 * no server-held field name, and uses synthetic identifiers only.
 *
 * The files are built by learning-svc from the installed studio runtime
 * (`services/learning-svc/scripts/lesson-studio-fixtures.ts`); a learning-svc
 * test fails when they drift from what the runtime produces.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import type { ZodTypeAny } from "zod";
import {
  LESSON_ERROR_CODES,
  LESSON_ERROR_STATES,
  SERVED_PIN_NAMES,
  STUDIO_DISPOSITION_RECEIPT,
  findServerHeldFields,
  isServerHeldFieldName,
  lessonCheckRequestSchema,
  lessonCheckResponseSchema,
  lessonDeliveryDocumentSchema,
  lessonDeliveryRequestSchema,
  lessonErrorSchema,
  lessonJourneyAdvanceRequestSchema,
  lessonJourneyDocumentSchema,
  lessonJourneyLoadRequestSchema,
  lessonSequenceDocumentSchema,
  lessonWorkDocumentSchema,
  lessonWorkLoadRequestSchema,
  lessonWorkSaveRequestSchema,
  lessonWorkSaveResponseSchema,
  parseStudioStepKey,
  readLessonError,
  servedInstanceKey,
  studioDispositionOf,
  type LessonCheckResponse,
  type LessonDeliveryDocument,
  type LessonJourneyDocument,
  type LessonSequenceDocument,
  type LessonWorkDocument,
} from "../src/client.js";

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../fixtures/v1");
const read = <T = unknown>(file: string): T => JSON.parse(readFileSync(path.join(dir, file), "utf8")) as T;

const schemas: Record<string, ZodTypeAny> = {
  lessonSequenceDocument: lessonSequenceDocumentSchema,
  lessonDeliveryDocument: lessonDeliveryDocumentSchema,
  lessonDeliveryRequest: lessonDeliveryRequestSchema,
  lessonJourneyLoadRequest: lessonJourneyLoadRequestSchema,
  lessonJourneyAdvanceRequest: lessonJourneyAdvanceRequestSchema,
  lessonJourneyDocument: lessonJourneyDocumentSchema,
  lessonWorkLoadRequest: lessonWorkLoadRequestSchema,
  lessonWorkDocument: lessonWorkDocumentSchema,
  lessonWorkSaveRequest: lessonWorkSaveRequestSchema,
  lessonWorkSaveResponse: lessonWorkSaveResponseSchema,
  lessonCheckRequest: lessonCheckRequestSchema,
  lessonCheckResponse: lessonCheckResponseSchema,
  lessonError: lessonErrorSchema,
};

const index = read<{ version: string; notice: string; fixtures: { file: string; document: string; about: string }[] }>("index.json");

/** Every value under a pin name, an id-like name or a key-like name, anywhere in a document. */
function identifiers(value: unknown, out: string[] = []): string[] {
  if (Array.isArray(value)) value.forEach((item) => identifiers(item, out));
  else if (value && typeof value === "object") {
    for (const [name, child] of Object.entries(value)) {
      const named = (SERVED_PIN_NAMES as readonly string[]).includes(name) || /(Id|Key)$/.test(name) || name === "lessonSessionId";
      if (named && typeof child === "string" && !["objectiveVersion", "rubricVersion"].includes(name)) out.push(child);
      identifiers(child, out);
    }
  }
  return out;
}

describe("the versioned example", () => {
  it("lists every file in the directory, and each file parses with its schema", () => {
    expect(index.version).toBe("v1");
    expect(index.notice).toMatch(/authored fixtures and not model output/);
    expect(readdirSync(dir).sort()).toEqual([...index.fixtures.map((fixture) => fixture.file), "index.json"].sort());
    for (const fixture of index.fixtures) {
      const schema = schemas[fixture.document];
      expect(schema, fixture.file).toBeDefined();
      const result = schema!.safeParse(read(fixture.file));
      expect(result.success ? [] : result.error.issues, fixture.file).toEqual([]);
      // Parsing changes nothing: there are no defaults and no stripped keys.
      expect(result.success && result.data, fixture.file).toEqual(read(fixture.file));
    }
  });

  it("covers every part of the walk-through", () => {
    const count = (document: string) => index.fixtures.filter((fixture) => fixture.document === document).length;
    expect(count("lessonSequenceDocument")).toBe(3);
    expect(count("lessonDeliveryDocument")).toBe(6);
    expect(count("lessonJourneyDocument")).toBe(3);
    expect(count("lessonWorkSaveRequest")).toBeGreaterThanOrEqual(1);
    expect(count("lessonWorkSaveResponse")).toBeGreaterThanOrEqual(1);
    expect(count("lessonCheckRequest")).toBe(count("lessonCheckResponse"));
    expect(index.fixtures.filter((fixture) => fixture.document === "lessonError").map((fixture) => fixture.file).sort()).toEqual(LESSON_ERROR_CODES.map((code) => `error.${code}.json`).sort());
  });

  it("holds no server-held field name", () => {
    for (const fixture of index.fixtures) expect(findServerHeldFields(read(fixture.file)), fixture.file).toEqual([]);
  });

  it("uses synthetic identifiers only", () => {
    for (const fixture of index.fixtures) {
      for (const value of identifiers(read(fixture.file))) {
        // A step key and an instance key are built from pins; the pins inside them are checked on their own.
        if (value.startsWith("aivo-studio/") || value.startsWith('["served"')) continue;
        if (/^generated-step-\d$/.test(value) || /^p\d+$/.test(value)) continue; // the compiler's step and option ids
        expect(value, `${fixture.file}: ${value}`).toMatch(/^synthetic-/);
      }
    }
  });
});

describe("the server-held field scan", () => {
  it("flags each kind of server-held name, in any spelling, at any depth", () => {
    for (const name of ["key", "answerKey", "answer_key", "answers", "correct", "rubric", "rubricCriteria", "criteria", "threshold", "passThreshold", "score", "scoringRule", "learnerId", "learner_id", "profileId", "prompt", "systemPrompt", "promptSha256", "reviewReceipt", "modelVersion"]) {
      expect(isServerHeldFieldName(name), name).toBe(true);
    }
    for (const name of ["learnerKey", "draftKey", "stepKey", "attemptKey", "instanceKey", "itemKey", "rubricId", "rubricVersion", "expectedGenerationId", "countsTowardMastery", "feedback", "label", "check"]) {
      expect(isServerHeldFieldName(name), name).toBe(false);
    }
    expect(findServerHeldFields({ steps: [{ studio: { options: [{ id: "p1", label: "A", answer: true }] } }] })).toEqual(["$.steps[0].studio.options[0].answer"]);
  });

  it("fails a fixture that gains a server-held field, and the strict schema refuses it too", () => {
    const planted = ["key", "answer", "rubric", "threshold", "learnerId", "profileId", "prompt"];
    for (const fixture of index.fixtures.filter((entry) => entry.document === "lessonSequenceDocument" || entry.document === "lessonDeliveryDocument")) {
      for (const name of planted) {
        const top = { ...read<Record<string, unknown>>(fixture.file), [name]: "planted" };
        expect(findServerHeldFields(top), `${fixture.file} + ${name}`).toEqual([`$.${name}`]);
        expect(schemas[fixture.document]!.safeParse(top).success, `${fixture.file} + ${name}`).toBe(false);
      }
    }
    for (const fixture of index.fixtures.filter((entry) => entry.document === "lessonDeliveryDocument")) {
      for (const name of planted) {
        const doc = read<LessonDeliveryDocument>(fixture.file);
        const nested = { ...doc, delivery: { ...doc.delivery, studio: { ...doc.delivery.studio, options: doc.delivery.studio.options.map((option) => ({ ...option, [name]: "planted" })) } } };
        expect(findServerHeldFields(nested).length, `${fixture.file} + ${name}`).toBeGreaterThan(0);
        expect(lessonDeliveryDocumentSchema.safeParse(nested).success, `${fixture.file} + ${name}`).toBe(false);
      }
    }
  });
});

describe("the two accepted sequences", () => {
  const table = read<LessonSequenceDocument>("growth-table.sequence.json");
  const pieces = read<LessonSequenceDocument>("growth-pieces.sequence.json");
  const delivery = (stem: string, step: number) => read<LessonDeliveryDocument>(`${stem}.delivery.step-${step}.json`);

  it("share the objective, the rubric and the grade, and differ in presentation", () => {
    for (const pin of ["objectiveId", "objectiveVersion", "rubricId", "rubricVersion", "assignmentId"] as const) {
      expect(new Set([...table.sequence.steps, ...pieces.sequence.steps].map((step) => step[pin])).size, pin).toBe(1);
    }
    expect(delivery("growth-table", 1).delivery.studio.grade).toBe("4");
    expect(delivery("growth-pieces", 1).delivery.studio.grade).toBe("4");
    expect(table.stepSummaries.map((step) => step.tool)).toEqual(["model", "compose"]);
    expect(pieces.stepSummaries.map((step) => step.tool)).toEqual(["board", "compose"]);
    expect(table.stepSummaries.map((step) => step.evidence)).toEqual(pieces.stepSummaries.map((step) => step.evidence));
    expect(delivery("growth-table", 1).delivery.presentation).not.toEqual(delivery("growth-pieces", 1).delivery.presentation);
    expect(table.generationId).not.toBe(pieces.generationId);
    expect(table.contentSha256).not.toBe(pieces.contentSha256);
  });

  it("give every step an identity that pins the generation and reads back from its step key", () => {
    const keys = new Set<string>();
    for (const [stem, sequence] of [["growth-table", table], ["growth-pieces", pieces]] as const) {
      expect(new Set(sequence.sequence.steps.map((step) => step.occurrenceId)).size).toBe(sequence.sequence.steps.length);
      sequence.sequence.steps.forEach((request, index) => {
        const doc = delivery(stem, index + 1);
        expect(doc.stepIndex).toBe(index);
        expect(request.expectedGenerationId).toBe(sequence.generationId);
        expect(doc.delivery.generationId).toBe(sequence.generationId);
        expect(doc.delivery.occurrenceId).toBe(request.occurrenceId);
        expect(doc.delivery.occurrenceId).not.toBe(sequence.assignment.occurrenceId);
        expect(doc.delivery.studio.instanceKey).toBe(servedInstanceKey(doc.delivery));
        const parsed = parseStudioStepKey(doc.stepKey);
        expect(parsed?.identity).toEqual(doc.delivery.studio.served);
        expect(parsed?.studioId).toBe(doc.delivery.studio.id);
        expect(parsed?.studioVersion).toBe(sequence.generationId);
        expect(doc.evidence).toBe(sequence.stepSummaries[index]!.evidence);
        keys.add(doc.stepKey);
      });
    }
    expect(keys.size).toBe(4);
  });

  it("serve learner-facing fields and nothing the model or the host keeps", () => {
    for (const stem of ["growth-table", "growth-pieces"]) {
      for (const step of [1, 2]) {
        const { studio } = delivery(stem, step).delivery;
        expect(Object.keys(studio).filter((name) => !["id", "version", "instanceKey", "served", "grade", "subject", "slug", "skill", "title", "goal", "stimulus", "tool", "label", "options", "hint", "feedback", "transfer", "access", "table"].includes(name))).toEqual([]);
        expect(studio.options.map((option) => option.id)).toEqual(studio.options.map((_, index) => `p${index + 1}`));
      }
    }
  });
});

describe("save, check and the journey in the example", () => {
  const response = (name: string) => read<LessonCheckResponse>(`check.${name}.response.json`);

  it("maps the three outcomes onto the published receipt statuses", () => {
    expect(studioDispositionOf(response("practice").workReceipt)).toBe("practice");
    expect(response("practice").workReceipt).toMatchObject(STUDIO_DISPOSITION_RECEIPT.practice);
    expect(response("practice").check.status).toBe("review");
    expect(studioDispositionOf(response("pending-review").workReceipt)).toBe("pending_review");
    expect(response("pending-review").workReceipt).toMatchObject(STUDIO_DISPOSITION_RECEIPT.pending_review);
    expect(response("pending-review").check.status).toBe("review");
    expect(studioDispositionOf(response("independent").workReceipt)).toBe("independent");
    expect(response("independent").workReceipt).toMatchObject({ status: "independent", countsTowardMastery: true, assistance: "none" });
    expect(response("independent").check.status).toBe("matched");
    expect(response("revise").check.status).toBe("revise");
    expect(response("revise").transferOffered).toBe(false);
    expect(studioDispositionOf(response("revise").workReceipt)).toBeNull();
  });

  it("says independent on the independent receipt and on no other", () => {
    for (const fixture of index.fixtures) {
      const text = JSON.stringify(read(fixture.file));
      const statuses = [...text.matchAll(/"status":"independent"/g)].length;
      expect(statuses, fixture.file).toBe(fixture.file === "check.independent.response.json" ? 1 : 0);
    }
    for (const name of ["practice", "pending-review", "revise"]) expect(response(name).workReceipt.countsTowardMastery).toBe(false);
  });

  it("gives one cue per check, taken from the step and never from the learner's entries", () => {
    const cueOf = (file: string) => read<LessonDeliveryDocument>(file).delivery.studio.feedback;
    expect(response("practice").check.message).toBe(cueOf("growth-table.delivery.step-1.json"));
    expect(response("revise").check.message).toBe(cueOf("growth-table.delivery.step-2.json"));
    expect(response("pending-review").check.message).toBe(cueOf("growth-table.delivery.step-2.json"));
    expect(response("independent").check.message).toBe(cueOf("growth-pieces.delivery.step-2.json"));
  });

  it("links the revision to the attempt it revises", () => {
    const first = response("revise").workReceipt;
    const second = response("pending-review").workReceipt;
    expect(second.revisedFrom).toEqual({ attemptKey: first.attemptKey, revision: first.revision, workDigest: first.workDigest });
    expect(second.workDigest).not.toBe(first.workDigest);
  });

  it("moves the cursor before, during and after, bound to one generation", () => {
    const [before, during, after] = ["before", "during", "after"].map((name) => read<LessonJourneyDocument>(`journey.${name}.json`)) as [LessonJourneyDocument, LessonJourneyDocument, LessonJourneyDocument];
    const sequence = read<LessonSequenceDocument>("growth-table.sequence.json");
    for (const doc of [before, during, after]) {
      expect(doc.generationId).toBe(sequence.generationId);
      expect(doc.assignment).toEqual(sequence.assignment);
      expect(doc.steps.map((step) => step.occurrenceId)).toEqual(sequence.sequence.steps.map((step) => step.occurrenceId));
    }
    expect(before.cursor).toEqual({ stepIndex: 0, complete: false });
    expect(before.steps.map((step) => step.state)).toEqual(["not_started", "not_started"]);
    expect(during.cursor).toEqual({ stepIndex: 1, complete: false });
    expect(during.steps[0]).toMatchObject({ state: "submitted", checkStatus: "review" });
    expect(after.cursor).toEqual({ stepIndex: 1, complete: true });
    expect(after.steps.map((step) => step.state)).toEqual(["submitted", "revised"]);
  });

  it("resumes on another device with the same step, generation and saved work", () => {
    const saved = read<{ draftKey: string; session: unknown; }>("work.save.transfer.request.json");
    const resumed = read<LessonWorkDocument>("work.load.resume.response.json");
    const after = read<LessonJourneyDocument>("journey.after.json");
    expect(resumed.draftKey).toBe(saved.draftKey);
    expect(resumed.session).toEqual(saved.session);
    expect(parseStudioStepKey(resumed.draftKey)?.identity.generationId).toBe(after.generationId);
    expect(parseStudioStepKey(resumed.draftKey)?.identity.occurrenceId).toBe(after.currentStep.occurrenceId);
    expect(resumed.revision).toBe(after.steps[after.cursor.stepIndex]!.workRevision);
    expect(resumed.receipt).toEqual(read<LessonCheckResponse>("check.pending-review.response.json").workReceipt);
  });
});

describe("the error states in the example", () => {
  it("each carry the code, status, retry rule and state of the table", () => {
    for (const code of LESSON_ERROR_CODES) {
      const body = read<{ code: string; error: string; retryable: boolean; state: string }>(`error.${code}.json`);
      const state = LESSON_ERROR_STATES[code];
      expect(body).toMatchObject({ code, error: code, retryable: state.retryable, state: state.state });
      expect(readLessonError(state.httpStatus, body)).toMatchObject({ code, httpStatus: state.httpStatus, clientAction: state.clientAction });
    }
  });

  it("answers a foreign generation exactly as a missing one", () => {
    const body = read<Record<string, unknown>>("error.generation_not_found.json");
    expect(Object.keys(body).sort()).toEqual(["code", "contract", "error", "retryable", "state"]);
    expect(LESSON_ERROR_STATES.generation_not_found.httpStatus).toBe(404);
  });

  it("returns the stored work on a stale revision, with a conflict receipt, and no content on a stale generation", () => {
    const stale = read<{ current: { revision: number; session: unknown }; receipt: { status: string; revision: number } }>("error.stale_work_revision.json");
    expect(stale.receipt.status).toBe("conflict");
    expect(stale.receipt.revision).toBe(stale.current.revision);
    expect(stale.current.session).toEqual(read<LessonWorkDocument>("work.load.resume.response.json").session);
    expect(Object.keys(read<Record<string, unknown>>("error.stale_generation.json")).sort()).toEqual(["code", "contract", "current", "error", "retryable", "state"]);
    expect(Object.keys(read<Record<string, unknown>>("error.profile_revision_changed.json")).sort()).toEqual(["code", "contract", "error", "retryable", "state"]);
  });

  it("reads a body from a shared layer that has no contract field", () => {
    expect(readLessonError(503, { error: "lesson_generation_paused", code: "lesson_generation_paused", retryable: true, state: "paused", reason: "generation_paused" })?.state).toBe("paused");
    expect(readLessonError(401, { error: "Unauthorized" })?.code).toBe("unauthorized");
    expect(readLessonError(500, { error: "boom" })).toBeNull();
  });
});

describe("the observe example (hat-retell)", () => {
  const sequence = read<LessonSequenceDocument>("hat-retell.sequence.json");
  const step = (n: number) => read<LessonDeliveryDocument>(`hat-retell.delivery.step-${n}.json`);

  it("serves an order step, then an observe step whose ceiling is observed", () => {
    expect(sequence.stepSummaries.map((s) => [s.tool, s.evidence])).toEqual([["order", "review"], ["observe", "observed"]]);
    const observe = step(2);
    expect(observe.evidence).toBe("observed");
    expect(observe.delivery.studio.tool).toBe("observe");
    // The options are the observable actions; nothing says which one is expected.
    expect(observe.delivery.studio.options.map((o) => o.id)).toEqual(["p1", "p2"]);
    expect(findServerHeldFields(observe)).toEqual([]);
    expect(parseStudioStepKey(observe.stepKey)?.identity).toEqual(observe.delivery.studio.served);
  });

  it("an adult's record is an observation: supported at most, never independent, and offers the fresh task", () => {
    const reply = read<LessonCheckResponse>("check.observed.response.json");
    expect(reply.workReceipt).toMatchObject({ ...STUDIO_DISPOSITION_RECEIPT.observed, countsTowardMastery: false, assistance: "observation" });
    expect(studioDispositionOf(reply.workReceipt)).toBe("observed");
    expect(reply.check.status).toBe("review");
    expect(reply.check.message).toBe(step(2).delivery.studio.feedback);
    expect(reply.transferOffered).toBe(true);
    expect(reply.draftKey).toBe(step(2).stepKey);
  });
});
