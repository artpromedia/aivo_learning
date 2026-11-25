/**
 * Builds the versioned example of the `aivo.lesson.v1` studio wire contract
 * (`packages/lesson-studio/fixtures/v1/`).
 *
 * The three sequences are produced by the installed studio runtime, not by
 * hand: each of the kit's `growth-table`, `growth-pieces` and `hat-retell`
 * (an `order` step, then an `observe` step) example lessons
 * goes through `createLessonGenerator` (validation, the plan check, the
 * review port, publication) with a synthetic `TrustedLessonPlan`, and the
 * compiled result goes through `requestForStep` and the wire projection.
 *
 * What is synthetic, and says so: every identifier, the learner entries, the
 * provider stand-in (it returns the kit's AUTHORED example; no model is
 * called and nothing here is model output) and the review stand-in (it
 * accepts; no review took place).
 *
 *   pnpm exec tsx scripts/lesson-studio-fixtures.ts           # rewrite the fixtures
 *   pnpm exec tsx scripts/lesson-studio-fixtures.ts --check   # fail if they differ
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { LearnerWorkReceipt } from "@aivo/lesson-shell";
import {
  LESSON_CHECK_CONTRACT,
  LESSON_DELIVERY_CONTRACT,
  LESSON_ERROR_CODES,
  LESSON_ERROR_CONTRACT,
  LESSON_ERROR_STATES,
  LESSON_JOURNEY_CONTRACT,
  LESSON_WORK_CONTRACT,
  STUDIO_DISPOSITION_RECEIPT,
  emptyStudioWork,
  findServerHeldFields,
  learnerWorkInputModeFor,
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
  studioCheckStatusFor,
  studioTransferOffered,
  type LessonCheckResponse,
  type LessonErrorCode,
  type StudioEvidenceCeiling,
  type StudioResponseMode,
  type StudioSession,
  type StudioSubmittedWork,
} from "@aivo/lesson-studio";
import {
  createLessonGenerator,
  type CompiledLesson,
  type GenerationPorts,
  type ModelLessonContext,
  type PublicLessonContext,
  type StoredGeneratedLesson,
  type TrustedLessonPlan,
} from "../src/services/generated-studio-v1/index.js";
import { lessonDeliveryDocument, lessonSequenceDocument, type AcceptedStudioGeneration } from "../src/services/generated-studio-wire.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const KIT_EXAMPLES = path.resolve(here, "../../../packages/lesson-studio/kit/examples");
export const FIXTURE_DIR = path.resolve(here, "../../../packages/lesson-studio/fixtures/v1");

const readJson = (file: string): unknown => JSON.parse(readFileSync(file, "utf8"));
const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

/* ------------------------------ Synthetic plans --------------------------- */

interface Presentation {
  stem: "growth-table" | "growth-pieces" | "hat-retell";
  plan: TrustedLessonPlan;
  generationId: string;
  lessonSessionId: string;
  /** The evidence ceiling of each step (default `EVIDENCE`). */
  evidence?: readonly StudioEvidenceCeiling[];
}

const shared = {
  assignmentId: "synthetic-assignment-plant-growth",
  objectiveId: "synthetic-objective-plant-growth",
  objectiveVersion: "1",
  rubricId: "synthetic-rubric-plant-growth",
  rubricVersion: "1",
} as const;

/** The same grade, objective and rubric; two approved presentations for two synthetic learner scopes. */
export const PRESENTATIONS: readonly Presentation[] = [
  {
    stem: "growth-table",
    generationId: "synthetic-generation-table-0001",
    lessonSessionId: "synthetic-lesson-session-a",
    plan: {
      request: { ...shared, learnerKey: "synthetic-learner-scope-a", occurrenceId: "synthetic-occurrence-a", profileRevision: "synthetic-profile-revision-a1" },
      grade: "4",
      subject: "Mathematics",
      subjectSlug: "math",
      presentation: { chunkSize: 2, readAloud: false, reducedMotion: false, focusMode: false, inputModes: ["manipulate", "type"] },
      allowedModes: ["manipulate", "type"],
      allowedTools: ["model", "compose"],
      stepOccurrences: ["synthetic-occurrence-a-step-1", "synthetic-occurrence-a-step-2"],
    },
  },
  {
    stem: "growth-pieces",
    generationId: "synthetic-generation-pieces-0001",
    lessonSessionId: "synthetic-lesson-session-b",
    plan: {
      request: { ...shared, learnerKey: "synthetic-learner-scope-b", occurrenceId: "synthetic-occurrence-b", profileRevision: "synthetic-profile-revision-b1" },
      grade: "4",
      subject: "Mathematics",
      subjectSlug: "math",
      presentation: { chunkSize: 1, readAloud: true, reducedMotion: false, focusMode: false, inputModes: ["manipulate", "partner", "type"] },
      allowedModes: ["manipulate", "partner", "type"],
      allowedTools: ["board", "compose"],
      stepOccurrences: ["synthetic-occurrence-b-step-1", "synthetic-occurrence-b-step-2"],
    },
  },
];

/** Both presentations carry the same ceilings: step 1 is practice, step 2 can be reviewed. */
export const EVIDENCE: readonly StudioEvidenceCeiling[] = ["practice", "review"];

/**
 * The `observe` example: the kit's hat-retell lesson (order the events,
 * then tell or show them while an adult or partner watches) for a third
 * synthetic learner scope, on its own synthetic assignment. Step 2 is the
 * `observed` ceiling: an adult's record is supported at most.
 */
export const OBSERVE_PRESENTATION: Presentation = {
  stem: "hat-retell",
  generationId: "synthetic-generation-retell-0001",
  lessonSessionId: "synthetic-lesson-session-c",
  evidence: ["review", "observed"],
  plan: {
    request: {
      assignmentId: "synthetic-assignment-hat-retell",
      objectiveId: "synthetic-objective-hat-retell",
      objectiveVersion: "1",
      rubricId: "synthetic-rubric-hat-retell",
      rubricVersion: "1",
      learnerKey: "synthetic-learner-scope-c",
      occurrenceId: "synthetic-occurrence-c",
      profileRevision: "synthetic-profile-revision-c1",
    },
    grade: "K",
    subject: "English language arts",
    subjectSlug: "ela",
    presentation: { chunkSize: 1, readAloud: true, reducedMotion: false, focusMode: false, inputModes: ["manipulate", "partner"] },
    allowedModes: ["manipulate", "partner"],
    allowedTools: ["order", "observe"],
    stepOccurrences: ["synthetic-occurrence-c-step-1", "synthetic-occurrence-c-step-2"],
  },
};

const MODEL_FIELDS = ["objective", "rubricCriteria", "instructionalLevel", "language", "supports", "priorEvidence", "audienceBand", "sourceMaterials"] as const;

/** The kit request's model-facing fields: what a host passes as `ModelLessonContext`. */
function modelContextOf(publicContext: Record<string, unknown>): ModelLessonContext {
  return Object.fromEntries(MODEL_FIELDS.flatMap((field) => (publicContext[field] !== undefined ? [[field, publicContext[field]]] : []))) as unknown as ModelLessonContext;
}

export interface BuiltPresentation extends Presentation {
  accepted: AcceptedStudioGeneration;
  compiled: CompiledLesson;
  stored: StoredGeneratedLesson;
  /** The context the provider stand-in received. */
  publicContext: PublicLessonContext;
}

/** Run one kit example through the installed generator with in-memory ports. */
export async function acceptKitExample(presentation: Presentation): Promise<BuiltPresentation> {
  const lesson = readFileSync(path.join(KIT_EXAMPLES, `${presentation.stem}.lesson.json`), "utf8");
  const request = readJson(path.join(KIT_EXAMPLES, `${presentation.stem}.request.json`)) as { context: Record<string, unknown> };
  const rows = new Map<string, StoredGeneratedLesson>();
  let sent: PublicLessonContext | undefined;
  const ports: GenerationPorts = {
    lookup: async (scope) => rows.get(scope) ?? null,
    publishOnce: async (scope, candidate) => {
      if (!rows.has(scope)) rows.set(scope, structuredClone(candidate));
      return rows.get(scope)!;
    },
    // A stand-in for the provider: it returns the kit's authored example. No model is called.
    invoke: async (messages) => {
      sent = (JSON.parse(messages.user) as { context: PublicLessonContext }).context;
      return { json: lesson, modelVersion: "synthetic-no-model-authored-kit-example", providerRequestId: `synthetic-request-${presentation.stem}` };
    },
    // A stand-in for the review: it accepts. No review took place.
    review: async () => ({ accepted: true, receipt: "synthetic-receipt-no-review-took-place" }),
    newGenerationId: () => presentation.generationId,
  };
  const compiled = await createLessonGenerator(ports)(presentation.plan, modelContextOf(request.context));
  const stored = [...rows.values()][0];
  assert.ok(stored && sent, "the generator published one record");
  // The plan and the model context reproduce the kit's paired public request.
  assert.deepEqual(sent, request.context);
  return { ...presentation, compiled, stored, publicContext: sent, accepted: { plan: presentation.plan, compiled, stored, evidence: presentation.evidence ?? EVIDENCE } };
}

/* -------------------------------- Documents ------------------------------- */

const at = (minute: number) => `2026-11-24T10:${String(minute).padStart(2, "0")}:00.000Z`;

function receipt(
  built: BuiltPresentation,
  stepIndex: number,
  fields: Pick<LearnerWorkReceipt, "status" | "revision" | "recordedAt"> & Partial<LearnerWorkReceipt> & { work: StudioSubmittedWork },
): LearnerWorkReceipt {
  const { work, ...rest } = fields;
  return {
    contractVersion: "learner-work/v1",
    lessonSessionId: built.lessonSessionId,
    stepId: built.compiled.steps[stepIndex]!.occurrenceId,
    binding: { itemKey: null, itemVersion: null, planVersion: 1 },
    // Illustrative: the store computes its own digest of the saved work.
    workDigest: `sha256:${sha256(JSON.stringify(work))}`,
    stimulus: null,
    attemptKey: null,
    revisedFrom: null,
    countsTowardMastery: false,
    reasonCode: null,
    ...rest,
  };
}

const inputMode = (mode: StudioResponseMode) => ({ inputMode: learnerWorkInputModeFor(mode) });

function checkResponse(draftKey: string, message: string, workReceipt: LearnerWorkReceipt): LessonCheckResponse {
  const status = studioCheckStatusFor(workReceipt);
  return { contract: LESSON_CHECK_CONTRACT, draftKey, check: { status, message }, workReceipt, transferOffered: studioTransferOffered(status), replayed: false, revision: workReceipt.revision };
}

type Fixture = { file: string; document: string; about: string; value: unknown };

export async function buildLessonStudioFixtures(): Promise<Fixture[]> {
  const [table, pieces] = await Promise.all(PRESENTATIONS.map(acceptKitExample)) as [BuiltPresentation, BuiltPresentation];
  const retell = await acceptKitExample(OBSERVE_PRESENTATION);
  const out: Fixture[] = [];
  const add = (file: string, document: string, about: string, value: unknown) => out.push({ file, document, about, value });

  /* Open: the accepted sequence and its steps. */
  for (const built of [table, pieces, retell]) {
    add(`${built.stem}.sequence.json`, "lessonSequenceDocument", `The accepted sequence built from the kit's ${built.stem} example.`, lessonSequenceDocument(built.accepted));
    built.compiled.steps.forEach((_, index) =>
      add(`${built.stem}.delivery.step-${index + 1}.json`, "lessonDeliveryDocument", `Step ${index + 1} of the ${built.stem} sequence, resolved.`, lessonDeliveryDocument(built.accepted, index)),
    );
  }
  const tableSequence = lessonSequenceDocument(table.accepted);
  const tableStep = [lessonDeliveryDocument(table.accepted, 0), lessonDeliveryDocument(table.accepted, 1)] as const;
  const piecesStep2 = lessonDeliveryDocument(pieces.accepted, 1);
  const [key1, key2] = [tableStep[0].stepKey, tableStep[1].stepKey];
  const [option1, option2] = tableStep[0].delivery.studio.options.map((option) => option.id) as [string, string];
  add("delivery.request.json", "lessonDeliveryRequest", "Resolve step 1 of the growth-table sequence.", { contract: LESSON_DELIVERY_CONTRACT, request: tableSequence.sequence.steps[0] });

  /* The journey before any work. */
  const journey = (minute: number, cursor: { stepIndex: number; complete: boolean }, outcome: string, steps: [string, number, string | null][]) => ({
    contract: LESSON_JOURNEY_CONTRACT,
    generationId: tableSequence.generationId,
    assignment: tableSequence.assignment,
    cursor,
    currentStep: { stepIndex: cursor.stepIndex, occurrenceId: tableSequence.sequence.steps[cursor.stepIndex]!.occurrenceId },
    steps: steps.map(([state, workRevision, checkStatus], stepIndex) => ({ stepIndex, occurrenceId: tableSequence.sequence.steps[stepIndex]!.occurrenceId, state, workRevision, checkStatus })),
    outcome,
    updatedAt: at(minute),
  });
  add("journey.load.request.json", "lessonJourneyLoadRequest", "journey.load for the growth-table sequence.", { contract: LESSON_JOURNEY_CONTRACT, sequence: tableSequence.sequence });
  add("journey.before.json", "lessonJourneyDocument", "The cursor before any work: step 1, nothing saved.", journey(0, { stepIndex: 0, complete: false }, "loaded", [["not_started", 0, null], ["not_started", 0, null]]));

  /* Step 1 (model, practice): load, save, check. */
  add("work.load.request.json", "lessonWorkLoadRequest", "ports.load for step 1.", { contract: LESSON_WORK_CONTRACT, draftKey: key1 });
  add("work.load.empty.response.json", "lessonWorkDocument", "Nothing is saved for step 1 yet.", { contract: LESSON_WORK_CONTRACT, draftKey: key1, revision: 0, savedAt: null, session: null, receipt: null });

  const counting: StudioSubmittedWork = { ...emptyStudioWork(), quantities: { [option1]: 2, [option2]: 5 } };
  const counted: StudioSubmittedWork = { ...counting, recordedCounts: true };
  const session = (work: StudioSubmittedWork, more: Partial<StudioSession> = {}): StudioSession => ({ work, hintUsed: false, transferOpen: false, transferText: "", transferSaved: false, ...more });
  add("work.save.request.json", "lessonWorkSaveRequest", "ports.save for step 1: two counters set, not yet recorded.", { contract: LESSON_WORK_CONTRACT, draftKey: key1, baseRevision: 0, session: session(counting), inputMode: "manipulate" });
  add("work.save.response.json", "lessonWorkSaveResponse", "The save is acknowledged as revision 1.", {
    contract: LESSON_WORK_CONTRACT,
    draftKey: key1,
    saved: true,
    replayed: false,
    revision: 1,
    savedAt: at(2),
    receipt: receipt(table, 0, { status: "draft", revision: 1, recordedAt: at(2), work: counting, ...inputMode("manipulate") }),
  });
  add("check.practice.request.json", "lessonCheckRequest", "ports.check for step 1 after the counts were recorded and saved as revision 2.", {
    contract: LESSON_CHECK_CONTRACT,
    draftKey: key1,
    attemptKey: "synthetic-attempt-a-step-1-1",
    baseRevision: 2,
    work: counted,
    hintUsed: false,
    inputMode: "manipulate",
  });
  const practice = receipt(table, 0, { ...STUDIO_DISPOSITION_RECEIPT.practice, revision: 2, recordedAt: at(4), attemptKey: "synthetic-attempt-a-step-1-1", assistance: "none", work: counted, ...inputMode("manipulate") });
  add("check.practice.response.json", "lessonCheckResponse", "A practice outcome: kept, not assessed.", checkResponse(key1, tableStep[0].delivery.studio.feedback, practice));

  /* Advance to step 2. */
  add("journey.advance.request.json", "lessonJourneyAdvanceRequest", "journey.advance from step 1 after its check.", {
    contract: LESSON_JOURNEY_CONTRACT,
    advance: { sequence: tableSequence.sequence, stepIndex: 0, step: tableSequence.sequence.steps[0], studioId: tableStep[0].delivery.studio.id, studioVersion: tableStep[0].delivery.studio.version, draftKey: key1, checkStatus: "review" },
  });
  add("journey.during.json", "lessonJourneyDocument", "The cursor during the sequence: step 1 checked, now on step 2.", journey(5, { stepIndex: 1, complete: false }, "advanced", [["submitted", 2, "review"], ["not_started", 0, null]]));

  /* Step 2 (compose, review): check, revise, check again. */
  const [field1, field2] = tableStep[1].delivery.studio.options.map((option) => option.id) as [string, string];
  const written: StudioSubmittedWork = { ...emptyStudioWork(), fields: { [field1]: "synthetic learner entry A", [field2]: "synthetic learner entry B" } };
  const rewritten: StudioSubmittedWork = { ...written, fields: { ...written.fields, [field2]: "synthetic learner entry B, revised" } };
  const cue = tableStep[1].delivery.studio.feedback;
  add("check.revise.request.json", "lessonCheckRequest", "ports.check for step 2, first attempt, saved as revision 1.", { contract: LESSON_CHECK_CONTRACT, draftKey: key2, attemptKey: "synthetic-attempt-a-step-2-1", baseRevision: 1, work: written, hintUsed: false, inputMode: "type" });
  const firstAttempt = receipt(table, 1, { status: "submitted", revision: 1, recordedAt: at(8), attemptKey: "synthetic-attempt-a-step-2-1", assistance: "none", work: written, ...inputMode("type") });
  add("check.revise.response.json", "lessonCheckResponse", "The attempt is recorded and the cue asks for a revision. No fresh task yet.", checkResponse(key2, cue, firstAttempt));
  add("check.pending-review.request.json", "lessonCheckRequest", "ports.check for step 2 after the learner revised and saved revision 2.", { contract: LESSON_CHECK_CONTRACT, draftKey: key2, attemptKey: "synthetic-attempt-a-step-2-2", baseRevision: 2, work: rewritten, hintUsed: false, inputMode: "type" });
  const pending = receipt(table, 1, {
    ...STUDIO_DISPOSITION_RECEIPT.pending_review,
    revision: 2,
    recordedAt: at(11),
    attemptKey: "synthetic-attempt-a-step-2-2",
    revisedFrom: { attemptKey: firstAttempt.attemptKey!, revision: firstAttempt.revision, workDigest: firstAttempt.workDigest },
    assistance: "none",
    work: rewritten,
    ...inputMode("type"),
  });
  const pendingResponse = checkResponse(key2, cue, pending);
  add("check.pending-review.response.json", "lessonCheckResponse", "A pending-review outcome: the revised work waits for a reviewer.", pendingResponse);

  /* The fresh task, saved with the session. */
  const reviseCheck = checkResponse(key2, cue, firstAttempt).check;
  const withTransfer = session(rewritten, {
    first: { work: written, check: reviseCheck, hintUsed: false },
    last: { work: rewritten, check: pendingResponse.check, hintUsed: false },
    check: pendingResponse.check,
    transferOpen: true,
    transferText: "synthetic fresh response",
    transferSaved: true,
  });
  add("work.save.transfer.request.json", "lessonWorkSaveRequest", "ports.save for step 2 with the fresh task answered.", { contract: LESSON_WORK_CONTRACT, draftKey: key2, baseRevision: 2, session: withTransfer, inputMode: "type" });
  add("work.save.transfer.response.json", "lessonWorkSaveResponse", "The fresh response is saved as revision 3. It is a draft: saving it scores nothing.", {
    contract: LESSON_WORK_CONTRACT,
    draftKey: key2,
    saved: true,
    replayed: false,
    revision: 3,
    savedAt: at(13),
    receipt: receipt(table, 1, { status: "draft", revision: 3, recordedAt: at(13), revisedFrom: { attemptKey: pending.attemptKey!, revision: pending.revision, workDigest: pending.workDigest }, work: rewritten, ...inputMode("type") }),
  });
  add("journey.after.json", "lessonJourneyDocument", "The cursor after the last step: complete.", journey(14, { stepIndex: 1, complete: true }, "advanced", [["submitted", 2, "review"], ["revised", 3, "review"]]));

  /* Resume on another device: the same generation, step and saved work. */
  add("work.load.resume.response.json", "lessonWorkDocument", "ports.load for step 2 on another device: the saved session, and the receipt of the checked work.", {
    contract: LESSON_WORK_CONTRACT,
    draftKey: key2,
    revision: 3,
    savedAt: at(13),
    session: withTransfer,
    receipt: pending,
  });

  /* An independent outcome, on the second presentation. */
  const [choice, reason] = piecesStep2.delivery.studio.options.map((option) => option.id) as [string, string];
  const explained: StudioSubmittedWork = { ...emptyStudioWork(), fields: { [choice]: "synthetic learner entry C", [reason]: "synthetic learner entry D" } };
  add("check.independent.request.json", "lessonCheckRequest", "ports.check for step 2 of the growth-pieces sequence.", { contract: LESSON_CHECK_CONTRACT, draftKey: piecesStep2.stepKey, attemptKey: "synthetic-attempt-b-step-2-1", baseRevision: 1, work: explained, hintUsed: false, inputMode: "type" });
  const independent = receipt(pieces, 1, { ...STUDIO_DISPOSITION_RECEIPT.independent, revision: 1, recordedAt: at(20), attemptKey: "synthetic-attempt-b-step-2-1", countsTowardMastery: true, assistance: "none", work: explained, ...inputMode("type") });
  add("check.independent.response.json", "lessonCheckResponse", "An independent outcome: the server verified the saved work and recorded no help.", checkResponse(piecesStep2.stepKey, piecesStep2.delivery.studio.feedback, independent));

  /* An observation, on the hat-retell sequence: an adult records what they saw. */
  const retellStep2 = lessonDeliveryDocument(retell.accepted, 1);
  const observed: StudioSubmittedWork = { ...emptyStudioWork(), fields: { learnerReport: "synthetic learner entry E" }, support: "prompted", observation: retellStep2.delivery.studio.options[0]!.id };
  add("check.observed.request.json", "lessonCheckRequest", "ports.check for the observe step of the hat-retell sequence, sent by the adult who watched.", { contract: LESSON_CHECK_CONTRACT, draftKey: retellStep2.stepKey, attemptKey: "synthetic-attempt-c-step-2-1", baseRevision: 1, work: observed, hintUsed: false, inputMode: "partner" });
  const observation = receipt(retell, 1, { ...STUDIO_DISPOSITION_RECEIPT.observed, revision: 1, recordedAt: at(30), attemptKey: "synthetic-attempt-c-step-2-1", assistance: "observation", work: observed, ...inputMode("partner") });
  add("check.observed.response.json", "lessonCheckResponse", "An observed outcome: the adult's record of what the learner did. Supported at most, never independent.", checkResponse(retellStep2.stepKey, retellStep2.delivery.studio.feedback, observation));

  /* One body per error state. */
  const extras: Partial<Record<LessonErrorCode, Record<string, unknown>>> = {
    lesson_generation_unavailable: { reason: "provider_unavailable" },
    lesson_generation_paused: { reason: "generation_paused" },
    lesson_generation_withheld: { reason: "generation_rejected" },
    stale_generation: { current: { generationId: "synthetic-generation-table-0002" } },
    stale_cursor: { cursor: { stepIndex: 1, complete: false }, currentStep: { stepIndex: 1, occurrenceId: tableSequence.sequence.steps[1]!.occurrenceId } },
    stale_work_revision: {
      current: { revision: 3, savedAt: at(13), session: withTransfer },
      receipt: receipt(table, 1, { status: "conflict", revision: 3, recordedAt: at(15), reasonCode: "newer_revision_saved", work: rewritten }),
    },
    work_interpretation_unconfirmed: { where: ["synthetic-part-1"] },
    work_artifact_not_authorized: { where: "synthetic-part-1" },
    response_mode_not_permitted: { permitted: [...table.plan.presentation.inputModes] },
    asset_unavailable: { asset: "audio", occurrenceId: tableSequence.sequence.steps[0]!.occurrenceId },
  };
  for (const code of LESSON_ERROR_CODES) {
    const state = LESSON_ERROR_STATES[code];
    add(`error.${code}.json`, "lessonError", `HTTP ${state.httpStatus}. ${state.meaning}`, { contract: LESSON_ERROR_CONTRACT, error: code, code, retryable: state.retryable, state: state.state, ...extras[code] });
  }

  /* Every example is a document of the contract, and holds no server-held field name. */
  const schemas = {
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
  } as const;
  for (const fixture of out) {
    const schema = schemas[fixture.document as keyof typeof schemas];
    assert.ok(schema, `unknown document ${fixture.document}`);
    fixture.value = JSON.parse(JSON.stringify(schema.parse(fixture.value)));
    assert.deepEqual(findServerHeldFields(fixture.value), [], fixture.file);
  }
  return out;
}

const NOTICE =
  "Versioned example of the aivo.lesson.v1 studio wire contract. Built by services/learning-svc/scripts/lesson-studio-fixtures.ts from the authoring kit's growth-table, growth-pieces and hat-retell examples, which are authored fixtures and not model output. Every identifier and learner entry is synthetic. No model was called and no review took place.";

/** The files of the example, by name, as they are written to disk. */
export async function renderLessonStudioFixtures(): Promise<Map<string, string>> {
  const fixtures = await buildLessonStudioFixtures();
  const files = new Map<string, string>();
  for (const fixture of fixtures) files.set(fixture.file, `${JSON.stringify(fixture.value, null, 2)}\n`);
  const index = { version: "v1", notice: NOTICE, fixtures: fixtures.map(({ file, document, about }) => ({ file, document, about })) };
  files.set("index.json", `${JSON.stringify(index, null, 2)}\n`);
  return files;
}

async function main(): Promise<void> {
  const files = await renderLessonStudioFixtures();
  if (process.argv.includes("--check")) {
    const onDisk = readdirSync(FIXTURE_DIR).sort();
    assert.deepEqual(onDisk, [...files.keys()].sort(), "the fixture directory holds exactly the built files");
    for (const [file, text] of files) assert.equal(readFileSync(path.join(FIXTURE_DIR, file), "utf8"), text, `${file} differs from the built example`);
    console.log(`${files.size} fixture files match.`);
    return;
  }
  rmSync(FIXTURE_DIR, { recursive: true, force: true });
  mkdirSync(FIXTURE_DIR, { recursive: true });
  for (const [file, text] of files) writeFileSync(path.join(FIXTURE_DIR, file), text);
  console.log(`Wrote ${files.size} fixture files to ${FIXTURE_DIR}.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
