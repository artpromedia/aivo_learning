/**
 * task-support@v1 runtime for the lesson shell (learning-svc).
 *
 * Owns, inside the EXISTING session row and item bank (no parallel store):
 *   - the per-step ledger in shell state (`state.taskSupport`): saved
 *     partial work (drafts) and every support the server served, with the
 *     server's own classification;
 *   - binding an APPROVED, objective-aligned item into a prepared lesson
 *     (flag-gated; nothing binds by vocabulary coincidence or to an
 *     unrelated objective);
 *   - merging the older evidence owners into one assistance history
 *     (adaptive exposure, explainer narration / co-learning practice);
 *   - persisting the per-attempt receipt on `domain_item_responses` in the
 *     answer transaction (and the adult-review row when the item routes
 *     uncertain work to review).
 */
import { and, desc, eq, inArray } from "drizzle-orm";
import { domainItemResponses, domainItems, domainResponseReviews } from "@aivo/db";
import { killSwitchEnvVar, readBooleanFromSource, resolveEnterpriseFlags } from "@aivo/feature-flags";
import {
  adaptiveLedgerOf,
  entryStageFromHistory,
  isItemExposed,
  resolveTaskSupportCapability,
  scoreTaskSupportAttempt,
  TASK_SUPPORT_CONTRACT_VERSION,
  TASK_SUPPORT_KEY_SCHEMAS,
  TASK_SUPPORT_PAYLOAD_SCHEMAS,
  TASK_SUPPORT_SCHEMAS,
  FAMILY_FOR_SCHEMA,
  isTaskSupportSchema,
  type AssistanceRecord,
  type CompositionMethod,
  type DomainTaskSupportBinding,
  type Lesson,
  type LessonShellState,
  type Step,
  type StepOutcome,
  demandRank,
  type TaskDraftRecord,
  type TaskEvidenceReceipt,
  type TaskFamily,
  type TaskSupportLedger,
  type TaskSupportSchema,
  type WordProblemPayload,
} from "@aivo/lesson-shell";
import type { DomainItemRow } from "../domain-item-bank.js";
import { isTenantFlagEnabled } from "../../lib/tenant-flags.js";

const EMPTY_LEDGER: TaskSupportLedger = { drafts: {}, assistance: {} };

export function taskSupportBindingEnabled(): boolean {
  return resolveEnterpriseFlags().taskSupportBinding;
}

export async function taskSupportBindingEnabledForTenant(
  db: any,
  tenantId: string | null | undefined,
): Promise<boolean> {
  return isTenantFlagEnabled(db, tenantId, "taskSupportBinding");
}

export function taskLedgerOf(state: Pick<LessonShellState, "taskSupport">): TaskSupportLedger {
  return state.taskSupport ?? EMPTY_LEDGER;
}

/** Append one served support to the step's ledger (idempotent on requestId). */
export function withAssistanceRecord(state: LessonShellState, stepId: string, record: AssistanceRecord): LessonShellState {
  const ledger = taskLedgerOf(state);
  const existing = ledger.assistance[stepId] ?? [];
  if (existing.some((r) => r.requestId === record.requestId)) return state;
  return { ...state, taskSupport: { ...ledger, assistance: { ...ledger.assistance, [stepId]: [...existing, record] } } };
}

export function withDraft(state: LessonShellState, stepId: string, draft: TaskDraftRecord): LessonShellState {
  const ledger = taskLedgerOf(state);
  return { ...state, taskSupport: { ...ledger, drafts: { ...ledger.drafts, [stepId]: draft } } };
}

/** The task-support step's schema, or null for every other step. */
export function taskSchemaOf(step: Pick<Step, "domainTask"> | undefined | null): TaskSupportSchema | null {
  const schema = step?.domainTask?.schema;
  return isTaskSupportSchema(schema) && step?.domainTask?.itemRef ? schema : null;
}

/**
 * Everything the server knows was shown or done for this step, merged into
 * one assistance history: the task-support ledger plus the older owners —
 * an adaptive action that modelled the answer (exposure ledger) and the
 * explainer / co-learning practice classification.
 */
export function assistanceForAttempt(
  state: LessonShellState,
  step: Step,
  opts: { practiceGuided: boolean; now: string },
): AssistanceRecord[] {
  const records = [...(taskLedgerOf(state).assistance[step.id] ?? [])];
  const planVersion = adaptiveLedgerOf(state).planVersion;
  if (isItemExposed(state, step.id)) {
    records.push({ requestId: "adaptive-exposure", supportId: "adaptive.exposed", category: null, kind: "complete_model", affects: "all", planVersion, at: opts.now, source: "adaptive_exposure" });
  }
  if (opts.practiceGuided) {
    records.push({ requestId: "practice-classification", supportId: "practice.guided", category: null, kind: "complete_model", affects: "all", planVersion, at: opts.now, source: "practice_classification" });
  }
  return records;
}

/* ------------------------------- Binding -------------------------------- */

export type ProductGradeBand = "K-2" | "3-5" | "6-8" | "9-12";

export function gradeBandFor(grade: string | null | undefined): ProductGradeBand | null {
  if (grade == null) return null;
  const g = String(grade).trim().toUpperCase().replace(/^GRADE\s*/, "");
  if (g === "K" || g === "PK" || g === "TK" || g === "0") return "K-2";
  const n = Number.parseInt(g, 10);
  if (!Number.isFinite(n)) return null;
  if (n <= 2) return "K-2";
  if (n <= 5) return "3-5";
  if (n <= 8) return "6-8";
  if (n <= 12) return "9-12";
  return null;
}

/** "ccss-math.1.OA.A.1 — Word problems" → "1.OA.A.1". */
export function normalizeSkillCode(code: string): string {
  return code
    .split(/\s+[—–-]\s+/)[0]!
    .trim()
    .replace(/^ccss[-_](math|ela|ela-literacy|writing|reading)\./i, "")
    .toUpperCase();
}

/** Exact standard, or the lesson's code is a sub-standard of an aligned code. */
export function alignmentMatches(lessonSkillCode: string, alignment: readonly string[]): boolean {
  const lesson = normalizeSkillCode(lessonSkillCode);
  return alignment.some((a) => {
    const n = normalizeSkillCode(a);
    return lesson === n || lesson.startsWith(`${n}.`);
  });
}

interface ParsedTaskItem {
  row: DomainItemRow;
  schema: TaskSupportSchema;
  family: TaskFamily;
  payload: Record<string, unknown> & { subjects: string[]; gradeBand: string; language: { target: string | null; instruction: string }; responseMethods: CompositionMethod[] };
  alignment: string[];
}

function parseTaskItem(row: DomainItemRow): ParsedTaskItem | null {
  if (!isTaskSupportSchema(row.schema)) return null;
  const payload = TASK_SUPPORT_PAYLOAD_SCHEMAS[row.schema].safeParse(row.payload);
  const key = TASK_SUPPORT_KEY_SCHEMAS[row.schema].safeParse(row.answerKey);
  if (!payload.success || !key.success) return null;
  return {
    row,
    schema: row.schema,
    family: FAMILY_FOR_SCHEMA[row.schema],
    payload: payload.data as ParsedTaskItem["payload"],
    alignment: key.data.alignment,
  };
}

export function hasRegisteredTaskSupportScorer(schema: unknown): boolean {
  return isTaskSupportSchema(schema) && typeof scoreTaskSupportAttempt === "function";
}

/**
 * Derive a learner's required/governing task-support CompositionMethod from
 * their session support plan, governing accessProfile, or accommodation list.
 * Neutral touch/default profiles return `null` so any item-offered method may
 * be used; explicit AAC, switch/eye-gaze, speech-to-text, or typing mandates
 * constrain binding to items that offer that method.
 */
export function requiredTaskSupportResponseMethod(input: {
  earlySupports?: { requirements?: ReadonlyArray<{ key: string; level: string }> } | null;
  accessProfile?: { requiresAAC?: boolean; responseMode?: string } | null;
  requiredAccommodations?: readonly string[] | null;
  sessionResponseMethod?: string | null;
}): CompositionMethod | null {
  const reqs = input.earlySupports?.requirements ?? [];
  const accs = new Set((input.requiredAccommodations ?? []).map((a) => a.toLowerCase()));
  const hasSupport = (key: string, levels: readonly string[]) =>
    reqs.some((r) => r.key === key && levels.includes(r.level));

  if (
    hasSupport("aac", ["required", "recommended", "learner_selected"]) ||
    input.accessProfile?.requiresAAC === true ||
    input.accessProfile?.responseMode === "aac" ||
    accs.has("aac") ||
    accs.has("aac_support") ||
    input.sessionResponseMethod === "aac"
  ) {
    return "aac";
  }
  if (
    hasSupport("switch_access", ["required", "recommended"]) ||
    input.accessProfile?.responseMode === "switch" ||
    input.accessProfile?.responseMode === "eye_gaze" ||
    accs.has("switch_access") ||
    input.sessionResponseMethod === "switch"
  ) {
    return "choice";
  }
  if (
    hasSupport("speech_to_text", ["required"]) ||
    input.accessProfile?.responseMode === "speech" ||
    accs.has("speech_to_text") ||
    accs.has("dictation") ||
    input.sessionResponseMethod === "voice"
  ) {
    return "dictation";
  }
  if (
    hasSupport("keyboard_input", ["required"]) ||
    input.accessProfile?.responseMode === "typing" ||
    accs.has("keyboard_input")
  ) {
    return "text";
  }
  return null;
}

/** Item-bank facts for the capability resolver at one subject × family × band. */
export async function contentFactsFor(
  db: any,
  scope: { subject: string; family: TaskFamily; gradeBand: string | null; targetLanguage: string | null; method?: CompositionMethod | null },
): Promise<{ approved: number; inReview: number; scoredApproved: number; methods: CompositionMethod[] }> {
  const schemas = TASK_SUPPORT_SCHEMAS.filter((s) => FAMILY_FOR_SCHEMA[s] === scope.family);
  const rows = (await db
    .select()
    .from(domainItems)
    .where(and(inArray(domainItems.schema, schemas as unknown as string[]), inArray(domainItems.status, ["approved", "in_review", "draft"])))) as DomainItemRow[];
  let approved = 0;
  let inReview = 0;
  let scoredApproved = 0;
  const methods = new Set<CompositionMethod>();
  const matching: ParsedTaskItem[] = [];
  for (const row of rows) {
    const parsed = parseTaskItem(row);
    if (!parsed) continue;
    if (!parsed.payload.subjects.includes(scope.subject)) continue;
    if (scope.gradeBand && parsed.payload.gradeBand !== scope.gradeBand) continue;
    const lang = (parsed.payload.language.target ?? parsed.payload.language.instruction).split("-")[0];
    if (scope.targetLanguage && lang !== scope.targetLanguage.split("-")[0]) continue;
    for (const m of parsed.payload.responseMethods) methods.add(m);
    matching.push(parsed);
  }
  for (const parsed of matching) {
    if (scope.method && methods.has(scope.method) && !parsed.payload.responseMethods.includes(scope.method)) {
      continue;
    }
    if (parsed.row.status === "approved") {
      approved++;
      if (parsed.row.scoringMode !== "unscored" && hasRegisteredTaskSupportScorer(parsed.schema)) {
        scoredApproved++;
      }
    } else {
      inReview++;
    }
  }
  return { approved, inReview, scoredApproved, methods: [...methods].sort() };
}

/** The learner's most recent receipt dimensions on any item of this construct. */
async function priorVerdictsFor(db: any, scope: { tenantId: string; learnerId: string; construct: string }) {
  const rows = await db
    .select({ evidence: domainItemResponses.evidence })
    .from(domainItemResponses)
    .innerJoin(domainItems, eq(domainItems.id, domainItemResponses.itemId))
    .where(
      and(
        eq(domainItemResponses.tenantId, scope.tenantId),
        eq(domainItemResponses.learnerId, scope.learnerId),
        eq(domainItems.construct, scope.construct),
      ),
    )
    .orderBy(desc(domainItemResponses.createdAt))
    .limit(1);
  const receipt = rows[0]?.evidence as TaskEvidenceReceipt | null | undefined;
  return receipt?.dimensions?.map((d) => ({ dimension: d.dimension, status: d.status })) ?? null;
}

export interface BindingOutcome {
  lesson: Lesson;
  bound: { stepId: string; itemKey: string; itemVersion: number; schema: TaskSupportSchema } | null;
  /** Why nothing was bound (operator-facing; never learner copy). */
  reason: string;
  /**
   * SERVER-ONLY: the bound item's keyed answers (`boundItemAnswers`), for
   * the final teaching answer-isolation check.
   * The key itself stays in the item bank; these never go on the lesson, a
   * response or a log.
   */
  serverHeldAnswers?: string[];
}

/**
 * The answers a bank item scores, read from its key BY SHAPE (server-only):
 *   - word problem: the numeric answer (bare and with its unit), every
 *     accepted relationship equation, and accepted explanation sentences;
 *   - sentence / tense: accepted sentences and accepted token orders.
 * Everything else in a key is not an answer and is left out on purpose:
 * choice, segment and feedback ids, role and dimension names, alignment
 * codes, the givens (they are printed in the problem) and the known WRONG
 * forms. Reading every leaf instead withheld a word problem from a lesson
 * because the key's structure name matched a word in the lesson's model.
 * A key that does not parse yields nothing; such an item never binds.
 */
export function boundItemAnswers(schema: TaskSupportSchema, answerKey: unknown): string[] {
  const parsed = TASK_SUPPORT_KEY_SCHEMAS[schema].safeParse(answerKey);
  if (!parsed.success) return [];
  const out = new Set<string>();
  const add = (value: string | number | null | undefined) => {
    const text = value === null || value === undefined ? "" : String(value).trim();
    if (text) out.add(text);
  };
  const rubricAnswers = (rubric: { accepted?: string[]; reconstruction?: { sequences: string[][] } } | undefined) => {
    for (const sentence of rubric?.accepted ?? []) add(sentence);
    for (const sequence of rubric?.reconstruction?.sequences ?? []) add(sequence.join(" "));
  };
  const key = parsed.data;
  if (key.family === "word_problem") {
    if ("value" in key.answer) {
      add(key.answer.value);
      if (key.answer.unit) add(`${key.answer.value} ${key.answer.unit}`);
    }
    for (const form of key.relationship.acceptedForms) {
      for (const equation of form) {
        add(equation);
        // The known side of the equation ("7 + 5 = ?" → "7 + 5"): a model
        // that works the same expression gives the relationship away even
        // though it never prints the unknown.
        for (const side of equation.split("=")) if (!side.includes("?") && /\d\s*[+×÷*-]\s*\d/.test(side)) add(side);
      }
    }
    rubricAnswers(key.explanation);
  } else {
    rubricAnswers(key.rubric);
  }
  return [...out];
}

/**
 * Bind ONE approved, objective-aligned task-support item into a prepared
 * lesson, before the "show what you know" stage. The item must serve the
 * lesson's subject, the learner's grade band, a reviewed target language
 * for that subject, and be aligned with the lesson's own skill code — so
 * the step credits the objective the lesson actually teaches. Items the
 * learner has not answered yet are preferred.
 */
export async function bindTaskSupportStep(
  db: any,
  input: {
    lesson: Lesson;
    /** Canonical subject ids the serving tutor teaches (TUTOR_SUBJECTS). */
    subjects: readonly string[];
    gradeLevel: string | null;
    tenantId: string;
    learnerId: string;
    enabled?: boolean;
    /** Optional learner accessibility/IEP response method preference. */
    preferredResponseMethod?: CompositionMethod | null;
  },
): Promise<BindingOutcome> {
  if (readBooleanFromSource(process.env as Record<string, string | undefined>, killSwitchEnvVar("taskSupportBinding"), false)) {
    return { lesson: input.lesson, bound: null, reason: "binding_flag_off" };
  }
  const bindingEnabled = input.enabled ?? (await taskSupportBindingEnabledForTenant(db, input.tenantId));
  if (!bindingEnabled) return { lesson: input.lesson, bound: null, reason: "binding_flag_off" };
  if (input.lesson.steps.some((s) => taskSchemaOf(s))) return { lesson: input.lesson, bound: null, reason: "already_bound" };
  const band = gradeBandFor(input.gradeLevel);
  if (!band) return { lesson: input.lesson, bound: null, reason: "grade_band_unknown" };
  const rows = (await db
    .select()
    .from(domainItems)
    .where(and(inArray(domainItems.schema, TASK_SUPPORT_SCHEMAS as unknown as string[]), eq(domainItems.status, "approved")))) as DomainItemRow[];
  const candidates = rows
    .map(parseTaskItem)
    .filter((p): p is ParsedTaskItem => p !== null)
    .filter((p) => p.payload.gradeBand === band && p.payload.subjects.some((s) => input.subjects.includes(s)))
    .filter((p) => alignmentMatches(input.lesson.skillCode, p.alignment))
    .filter((p) => {
      const lang = p.payload.language.target ?? p.payload.language.instruction;
      const subject = p.payload.subjects.find((s) => input.subjects.includes(s))!;
      const scorerQualified = hasRegisteredTaskSupportScorer(p.schema);
      const cap = resolveTaskSupportCapability({
        subject,
        family: p.family,
        targetLanguage: lang,
        method: input.preferredResponseMethod ?? null,
        content: {
          approved: 1,
          inReview: 0,
          scoredApproved: p.row.scoringMode !== "unscored" && scorerQualified ? 1 : 0,
          methods: p.payload.responseMethods,
        },
        bindingEnabled: true,
        scoringMode: p.row.scoringMode,
        scorerQualified,
      });
      return cap.state === "usable";
    })
    .sort((a, b) => a.row.itemKey.localeCompare(b.row.itemKey) || a.row.version - b.row.version);
  if (candidates.length === 0) return { lesson: input.lesson, bound: null, reason: "no_approved_aligned_item" };

  const answered = new Set<string>(
    (
      await db
        .select({ itemId: domainItemResponses.itemId })
        .from(domainItemResponses)
        .where(
          and(
            eq(domainItemResponses.tenantId, input.tenantId),
            eq(domainItemResponses.learnerId, input.learnerId),
            inArray(domainItemResponses.itemId, candidates.map((c) => c.row.id)),
          ),
        )
    ).map((r: { itemId: string }) => r.itemId),
  );
  const chosen = candidates.find((c) => !answered.has(c.row.id)) ?? candidates[0]!;

  let entryStage: DomainTaskSupportBinding["entryStage"] = null;
  if (chosen.family === "word_problem") {
    const prior = await priorVerdictsFor(db, { tenantId: input.tenantId, learnerId: input.learnerId, construct: chosen.row.construct });
    entryStage = entryStageFromHistory((chosen.payload as unknown as WordProblemPayload).stages, prior);
  }
  const step = buildTaskStep(chosen, entryStage);
  const steps = [...input.lesson.steps];
  const showAt = steps.findIndex((s) => s.stage === "show" || s.stage === "reflect");
  steps.splice(showAt >= 0 ? showAt : steps.length, 0, step);
  return {
    lesson: { ...input.lesson, steps },
    bound: { stepId: step.id, itemKey: chosen.row.itemKey, itemVersion: chosen.row.version, schema: chosen.schema },
    reason: "bound",
    serverHeldAnswers: boundItemAnswers(chosen.schema, chosen.row.answerKey),
  };
}

/**
 * The lesson step a bound item becomes (also used by assignment/test
 * binding paths that already resolved the item). Null when the stored row
 * does not parse as a task-support item.
 */
export function taskSupportStepFor(row: DomainItemRow, entryStage: DomainTaskSupportBinding["entryStage"] = null): Step | null {
  const parsed = parseTaskItem(row);
  return parsed ? buildTaskStep(parsed, entryStage) : null;
}

function buildTaskStep(item: ParsedTaskItem, entryStage: DomainTaskSupportBinding["entryStage"]): Step {
  const payload = item.payload as Record<string, unknown>;
  const prompt =
    item.family === "word_problem"
      ? String((payload.problem as { text: string }).text)
      : String(payload.prompt);
  const usable =
    item.row.status === "approved" &&
    item.row.scoringMode !== "unscored" &&
    hasRegisteredTaskSupportScorer(item.schema);
  return {
    id: `ts-${item.row.itemKey}@${item.row.version}`,
    stage: "practice",
    // The shell renders the task workspace from `domainTask`; a client that
    // does not know the schema falls back to a readable card whose plain
    // acknowledgement is recorded as "not attempted" (never evidence).
    kind: "teach",
    title: item.family === "word_problem" ? "Story problem" : "Build a sentence",
    prompt,
    readAloud: item.payload.readAloud === "permitted" ? prompt : undefined,
    hints: [],
    masteryDelta: 8,
    purpose: "practice",
    constructId: item.row.construct,
    objectiveRole: "target",
    domainTask: {
      schema: item.schema,
      construct: item.row.construct,
      scored: item.row.scoringMode !== "unscored",
      payload: item.row.payload as Record<string, unknown>,
      itemRef: { itemKey: item.row.itemKey, version: item.row.version },
      taskSupport: {
        contractVersion: TASK_SUPPORT_CONTRACT_VERSION,
        capability: usable ? "usable" : "practice_only",
        entryStage,
        role: "target",
      },
    },
  };
}

/* ------------------------- Mastery observation -------------------------- */

/**
 * The task-support part of a step's mastery observation (one writer: the
 * existing emitter → mastery-svc). The observation stays on the lesson's
 * skill; it is SUPPORTED when assistance touched a target dimension (already
 * `practice: guided`) or when the attempt evidenced a weaker demand than the
 * item claims (a copied model, a connector-only answer) — so selection or
 * reconstruction is never sent as independent production. The per-dimension
 * receipt rides along as metadata for the record; mastery-svc ignores it.
 */
export function taskObservationFields(o: Pick<StepOutcome, "taskEvidence">): { supported?: true; meta?: Record<string, unknown> } {
  const ev = o.taskEvidence;
  if (!ev) return {};
  const weaker = demandRank(ev.evidencedDemand) >= 0 && demandRank(ev.evidencedDemand) < demandRank(ev.declaredDemand);
  return {
    ...(weaker ? { supported: true as const } : {}),
    meta: {
      task_evidence: {
        contract: ev.contractVersion,
        schema: ev.schema,
        item_key: ev.itemKey,
        item_version: ev.itemVersion,
        response_id: ev.responseId,
        declared_demand: ev.declaredDemand,
        evidenced_demand: ev.evidencedDemand,
        result: ev.result,
        dimensions: ev.dimensions,
      },
    },
  };
}

/* ----------------------------- Persistence ------------------------------ */

/** The `domain_item_responses.result` vocabulary for a receipt. */
export function storedResultFor(receipt: TaskEvidenceReceipt, reviewQueued: boolean): string {
  switch (receipt.result) {
    case "correct":
    case "incorrect":
      return receipt.result;
    case "needs_review":
      return reviewQueued ? "pending_review" : "inconclusive";
    case "needs_clarification":
      return "inconclusive";
    case "not_scored":
      return "recorded";
  }
}

/**
 * Persist the attempt's response + receipt (scoped idempotency, like every
 * banked response) and, when the item routes uncertain work to adult
 * review, the pending review row. Called inside the answer transaction.
 */
export async function persistTaskResponse(
  tx: any,
  input: {
    tenantId: string;
    learnerId: string;
    sessionId: string;
    stepId: string;
    item: DomainItemRow;
    response: unknown;
    receipt: TaskEvidenceReceipt;
    idempotencyKey: string;
    planVersion: number;
  },
): Promise<{ responseId: string; replayed: boolean; reviewQueued: boolean }> {
  const [prior] = await tx
    .select({ id: domainItemResponses.id, result: domainItemResponses.result })
    .from(domainItemResponses)
    .where(
      and(
        eq(domainItemResponses.tenantId, input.tenantId),
        eq(domainItemResponses.sessionId, input.sessionId),
        eq(domainItemResponses.stepId, input.stepId),
        eq(domainItemResponses.idempotencyKey, input.idempotencyKey),
      ),
    )
    .limit(1);
  if (prior) return { responseId: prior.id, replayed: true, reviewQueued: prior.result === "pending_review" };

  const reviewQueued = input.receipt.result === "needs_review" && input.item.scoringMode === "adult_review" && input.item.status === "approved";
  const scored = input.receipt.result === "correct" || input.receipt.result === "incorrect";
  const [row] = await tx
    .insert(domainItemResponses)
    .values({
      tenantId: input.tenantId,
      learnerId: input.learnerId,
      sessionId: input.sessionId,
      stepId: input.stepId,
      itemId: input.item.id,
      itemVersion: input.item.version,
      scorerVersion: input.receipt.scorer.version,
      response: input.response ?? {},
      result: storedResultFor(input.receipt, reviewQueued),
      scoredAt: scored ? new Date() : null,
      idempotencyKey: input.idempotencyKey,
      evidence: input.receipt,
      planVersion: input.planVersion,
    })
    .returning({ id: domainItemResponses.id });
  if (reviewQueued) {
    await tx.insert(domainResponseReviews).values({
      responseId: row.id,
      rubricVersion: input.receipt.scorer.rubricVersion,
      aiSuggestion: null,
      status: "pending",
    });
  }
  return { responseId: row.id as string, replayed: false, reviewQueued };
}

export { isTaskSupportSchema };
