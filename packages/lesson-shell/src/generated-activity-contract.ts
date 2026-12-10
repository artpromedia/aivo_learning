/**
 * generated-activity/v1: what a generated lesson step says about the work it
 * asks for.
 *
 * A generated lesson used to be a fixed run of multiple-choice questions. It
 * is now a run of TEMPLATES (see `generated-activity.ts`), each chosen for
 * the objective and the kind of evidence the objective asks for, and each
 * step that asks the learner for a response carries this block:
 *
 *   - `task`: the bounded task (one goal, a cap on parts and on text);
 *   - `starter`: the editable starter state, as learner-work/v1 parts. It is
 *     what a workspace opens with, never an answer;
 *   - `accessibleEquivalent`: the same task through keyboard, switch or AAC
 *     input when the primary surface needs a pointer, a pen or a voice;
 *   - `responseBinding`: where the response goes (the learner-work surface
 *     and part kinds), which response modes the step accepts on BOTH clients
 *     today, whether the server scores it, and whether it may be passed;
 *   - `rubric`: what a response is read against and the feedback for it.
 *     SERVER-HELD, with `content`: `projectStepForClient` removes both;
 *   - `supportLadder`: the rungs the step's own fields supply, in the order
 *     support is given;
 *   - `independentCheck`: the fresh check this practice leads to, by step id.
 *
 * The block is written by the realizer from a template and the model's
 * content. A model never writes it directly, and a stored block that is not
 * what the template derives is rejected when the lesson is read back.
 *
 * Client-safe: zod and the learner-work/v1 part schema.
 */
import { z } from "zod";
import { LEARNER_WORK_CONTRACT_VERSION, LEARNER_WORK_PART_KINDS, LEARNER_WORK_RESPONSE_MODES, learnerWorkPartSchema } from "./learner-work.js";

export const GENERATED_ACTIVITY_CONTRACT_VERSION = "generated-activity/v1" as const;

/** Grade bands a template is written for. The same bands the Stage uses. */
export const ACTIVITY_BANDS = ["k5", "6-8", "9-12"] as const;
export type ActivityBand = (typeof ACTIVITY_BANDS)[number];

/** What kind of evidence of the objective the activity collects. */
export const ACTIVITY_EVIDENCE_TYPES = [
  "select",
  "sort",
  "sequence",
  "draw",
  "explain",
  "cite_evidence",
  "investigate",
  "model",
  "reflect",
] as const;
export type ActivityEvidenceType = (typeof ACTIVITY_EVIDENCE_TYPES)[number];

/**
 * What the learner has to DO to respond. `demand` on a block is what the
 * construct asks for; `responseForm` is how this step collects it. The two
 * differ only on an access alternate (a drawing task answered by choosing).
 */
export const ACTIVITY_DEMANDS = ["selection", "manipulation", "drawing", "explanation", "reflection"] as const;
export type ActivityDemand = (typeof ACTIVITY_DEMANDS)[number];

/** The three demands a portfolio of generated lessons has to exercise. */
export const ACTIVITY_PORTFOLIO_DEMANDS = ["drawing", "manipulation", "explanation"] as const satisfies readonly ActivityDemand[];

export const ACTIVITY_ROLES = ["warmup", "guided", "practice", "independent_check", "reflection"] as const;
export type ActivityRole = (typeof ACTIVITY_ROLES)[number];

/** Step kinds a generated activity may be carried by (see ACTIVITY_CARRIER_CAPABILITIES). */
export const ACTIVITY_CARRIERS = ["mcq", "guided", "checkin", "reflect", "order", "manipulate", "ink", "speak"] as const;
export type ActivityCarrier = (typeof ACTIVITY_CARRIERS)[number];

/** Why a step is an alternate of another template. */
export const ACTIVITY_ALTERNATE_REASONS = [
  /** Switch, AAC, eye-gaze or partner access cannot reach the template's work surface. */
  "access_surface_unavailable",
  /** The tutor has no Stage for the template's carrier. */
  "carrier_unavailable",
  /** The construct is one the server cannot score, and this slot has to be scored (the independent check). */
  "unscored_construct",
] as const;
export type ActivityAlternateReason = (typeof ACTIVITY_ALTERNATE_REASONS)[number];

/** How the accessible equivalent collects the same response. */
export const ACTIVITY_EQUIVALENT_FORMS = [
  /** The step's own controls are reachable by keyboard, switch scan and AAC. */
  "same_controls",
  /** One item at a time: choose its group, its position or its match. */
  "choose_per_item",
  /** Describe the drawing or the model in words instead of making it. */
  "describe",
  /** Complete or choose a sentence frame instead of composing free text. */
  "complete_frame",
] as const;
export type ActivityEquivalentForm = (typeof ACTIVITY_EQUIVALENT_FORMS)[number];

export const ACTIVITY_SUPPORT_RUNGS = ["simplify", "hint", "reduce", "another_way", "starter"] as const;
export type ActivitySupportRung = (typeof ACTIVITY_SUPPORT_RUNGS)[number];

const templateId = z.string().regex(/^[a-z][a-z0-9-]{2,40}$/);
const templateRefSchema = z.object({ id: templateId, version: z.number().int().min(1).max(999) }).strict();
export type ActivityTemplateRef = z.infer<typeof templateRefSchema>;

const line = (max: number) => z.string().trim().min(1).max(max);

/**
 * The model's own content for a template: the slots the realizer compiled
 * the step from. Kept on the block so a stored step can be re-derived and
 * compared when it is read back from the cache.
 */
export const activityContentSchema = z
  .object({
    /** sort-into-groups: the groups and the items that belong in them. */
    groups: z.array(z.object({ id: z.string().regex(/^[a-w]$/), label: line(40) }).strict()).min(2).max(3).optional(),
    items: z.array(z.object({ label: line(40), group: z.string().regex(/^[a-w]$/) }).strict()).min(2).max(6).optional(),
    /** build-the-model: each part and what it is or does in the model. */
    parts: z.array(z.object({ label: line(40), role: line(80) }).strict()).min(2).max(5).optional(),
    /** draw-to-show, explain-your-thinking: what a finished response shows. */
    lookFor: z.array(line(140)).min(1).max(3).optional(),
    /** explain-your-thinking: sentence frames the learner may start from. */
    frames: z.array(line(140)).min(1).max(3).optional(),
    /** draw-to-show: the same task in words, for a learner who does not draw. */
    describeInstead: line(200).optional(),
    /** find-the-evidence: the claim the evidence has to support. */
    claim: line(200).optional(),
  })
  .strict();
export type ActivityContent = z.infer<typeof activityContentSchema>;

export const stepActivitySchema = z
  .object({
    contractVersion: z.literal(GENERATED_ACTIVITY_CONTRACT_VERSION),
    template: templateRefSchema,
    role: z.enum(ACTIVITY_ROLES),
    evidenceType: z.enum(ACTIVITY_EVIDENCE_TYPES),
    demand: z.enum(ACTIVITY_DEMANDS),
    responseForm: z.enum(ACTIVITY_DEMANDS),
    /** Set when this step stands in for another template; null otherwise. */
    alternateOf: z
      .object({ template: templateRefSchema, demand: z.enum(ACTIVITY_DEMANDS), reason: z.enum(ACTIVITY_ALTERNATE_REASONS) })
      .strict()
      .nullable(),
    content: activityContentSchema,
    task: z
      .object({
        /** The one thing the learner is asked to do. The step's prompt. */
        goal: line(400),
        /** The most parts a response has. */
        maxParts: z.number().int().min(1).max(12),
        /** The most characters of free text a response has; 0 when it has none. */
        maxResponseChars: z.number().int().min(0).max(2000),
      })
      .strict(),
    starter: z
      .object({ contractVersion: z.literal(LEARNER_WORK_CONTRACT_VERSION), parts: z.array(learnerWorkPartSchema).max(12) })
      .strict(),
    accessibleEquivalent: z
      .object({
        form: z.enum(ACTIVITY_EQUIVALENT_FORMS),
        modes: z.array(z.enum(LEARNER_WORK_RESPONSE_MODES)).min(1),
        /** The learner's own response method when the equivalent takes it and the carrier does not; null otherwise. */
        preferredMode: z.enum(LEARNER_WORK_RESPONSE_MODES).nullable(),
        /** Learner-facing wording of the equivalent, when it differs from the prompt. */
        prompt: z.string().max(200).nullable(),
      })
      .strict(),
    responseBinding: z
      .object({
        /** The learner-work surface the response is saved and submitted on. */
        surfaceId: z.string().min(1).max(160),
        carrier: z.enum(ACTIVITY_CARRIERS),
        partKinds: z.array(z.enum(LEARNER_WORK_PART_KINDS)).min(1),
        /** Response modes both clients accept on this carrier today. */
        modes: z.array(z.enum(LEARNER_WORK_RESPONSE_MODES)).min(1),
        /** The learner's own response method when this carrier takes it; null when it does not or none is known. */
        preferredMode: z.enum(LEARNER_WORK_RESPONSE_MODES).nullable(),
        keyboardOperable: z.boolean(),
        /**
         * `keyed`: the server scores the response against a held key.
         * `unscored`: no approved scorer reads this response; it is saved
         * and stays unassessed.
         */
        scoring: z.enum(["keyed", "unscored"]),
        /** Whether the learner may pass the step without a response. */
        skip: z.boolean(),
      })
      .strict(),
    rubric: z
      .object({
        id: z.string().min(1).max(120),
        criteria: z.array(z.object({ id: z.string().min(1).max(40), text: line(200) }).strict()).min(1).max(4),
        /** Feedback lines taken from the step; null when the step has none. */
        feedback: z.object({ met: z.string().max(400).nullable(), notYet: z.string().max(400).nullable() }).strict(),
      })
      .strict(),
    supportLadder: z.array(z.object({ rung: z.enum(ACTIVITY_SUPPORT_RUNGS), count: z.number().int().min(1).max(3) }).strict()).max(5),
    /** The fresh independent check this practice leads to; null on the check itself and on unscored reflection. */
    independentCheck: z.object({ stepId: z.string().min(1), fresh: z.literal(true) }).strict().nullable(),
  })
  .strict();
export type StepActivity = z.infer<typeof stepActivitySchema>;

/**
 * The block as a learner client receives it. Two fields stay on the server:
 * the rubric, and the model's content slots (which hold the key of a sort or
 * a model: which group an item belongs to, what each part does). What a
 * client needs from the content reaches it another way: sentence frames in
 * `starter`, the spoken or typed equivalent in `accessibleEquivalent.prompt`.
 */
export const ACTIVITY_SERVER_HELD_FIELDS = ["rubric", "content"] as const;
export type ClientStepActivity = Omit<StepActivity, (typeof ACTIVITY_SERVER_HELD_FIELDS)[number]>;

/** The templates whose response is a placement into named groups: the items of a sort, the parts of a model. */
export const GROUPED_BOARD_TEMPLATES: readonly string[] = ["sort-into-groups", "build-the-model"];

/**
 * The served id of a grouped-board piece: FNV-1a (32-bit) over the piece's
 * own label (the labels of one board are distinct). It reads nothing about
 * the group the piece belongs to, and it does not move when a runtime
 * re-identifies the step. An identity for content, not a secret.
 */
export function groupedBoardPieceId(label: string): string {
  const value = `aivo.grouped-board.piece|${label.trim().toLowerCase().replace(/\s+/g, " ")}`;
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `piece:${hash.toString(16).padStart(8, "0")}`;
}

/**
 * The order a grouped-board step's scene sources are served in: wire
 * position -> stored source index, sorted by piece id. The compiled scene
 * lists its sources in the model's own order (a model may list a sort's
 * items group by group, and a model's slots are a fixed rotation of its
 * parts), so the stored order can carry the key; the served order cannot.
 * Null when the step is not a grouped board.
 */
export function groupedBoardWireOrder(step: { id: string; activity?: { template: { id: string } } | null; scene?: { primitive?: string; sources?: Array<{ label: string }>; zones?: unknown[] } | null }): number[] | null {
  if (!step.activity || !GROUPED_BOARD_TEMPLATES.includes(step.activity.template.id)) return null;
  const sources = step.scene?.primitive === "manipulate" ? step.scene.sources : undefined;
  if (!sources?.length || !step.scene?.zones?.length) return null;
  const ids = sources.map((source, index) => ({ id: groupedBoardPieceId(source.label), index }));
  return ids.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : a.index - b.index)).map((entry) => entry.index);
}

/** Scene placements as the client sent them (wire source order) in stored source order. Null when the length does not fit. */
export function groupedPlacementsFromWire(order: readonly number[], wire: readonly number[]): number[] | null {
  if (wire.length !== order.length) return null;
  const stored = new Array<number>(order.length).fill(-1);
  order.forEach((storedIndex, wireIndex) => {
    stored[storedIndex] = wire[wireIndex]!;
  });
  return stored;
}

/** Scene placements in stored source order, as the client holds them (wire source order). */
export function groupedPlacementsToWire(order: readonly number[], stored: readonly number[]): number[] {
  return order.map((storedIndex) => stored[storedIndex] ?? -1);
}

/**
 * The Stage scene of a grouped-board step as a learner client receives it.
 * The compiled scene says, for every source, the group it belongs to
 * (`category`) and, for every zone, which group it takes and how many
 * (`accepts`, `capacity`), and its source order is the model's own: that is
 * the key of the sort or the model. On the wire every source is a plain
 * item, every zone takes any item, no zone says how many it holds, and the
 * sources are in piece-id order (`groupedBoardWireOrder`). The client
 * places each source in a zone; the server maps the placement back and
 * scores it against the STORED scene.
 */
export function maskGroupedBoardScene<T extends { sources?: Array<{ category: string; label: string }>; zones?: Array<{ accepts: string; capacity?: number }> }>(scene: T, order: readonly number[] | null): T {
  const count = scene.sources?.length ?? 1;
  const sources = scene.sources ? (order && order.length === scene.sources.length ? order.map((index) => scene.sources![index]!) : scene.sources) : undefined;
  return {
    ...scene,
    ...(sources ? { sources: sources.map((source) => ({ ...source, category: "item" })) } : {}),
    ...(scene.zones ? { zones: scene.zones.map((zone) => ({ ...zone, accepts: "*", capacity: count })) } : {}),
  };
}

/** Remove the server-held fields from an activity block. */
export function projectActivityForClient(activity: StepActivity): ClientStepActivity {
  const { rubric: _rubric, content: _content, ...rest } = activity;
  return rest;
}

/**
 * May a learner pass this step without a response? True only for a
 * generated activity the server does not score (drawing, an explanation, a
 * prediction, a reflection). A keyed activity is never passed this way.
 */
export function activityAllowsSkip(step: { activity?: Pick<StepActivity, "responseBinding"> | null | undefined }): boolean {
  const binding = step.activity?.responseBinding;
  return !!binding && binding.scoring === "unscored" && binding.skip === true;
}

/* ------------------------------------------------------------------------ */
/* aivo.studio-task.v1: the client-facing projection                         */
/* ------------------------------------------------------------------------ */

/**
 * The projection of a generated activity a learner client mounts its studio
 * from (the front end's `parseStudioTaskV1` reads this shape). It is derived
 * from the same template, plan and content as the work contract above, is
 * stored on the step as `studioTask`, and is sent to the client as it is.
 *
 * It never carries a key, an answer, a rubric or a scoring threshold, in any
 * field:
 *   - `options` for a choice are ordered by a hash of their labels, computed
 *     without reading which one is keyed, and carry the choice's original
 *     index in their id (`option:<index>`) so a response still names the
 *     choice the server scores;
 *   - `options` for an ordering are the items as served, and the served
 *     order is never the keyed order;
 *   - `hints` are sent only on a task the server does not score. On a scored
 *     task a hint changes what a correct answer is worth, so hints stay on
 *     the charged ladder (`hint_requested`) and the client learns only how
 *     many there are (`ClientStep.hintCount`);
 *   - `feedbackCue` is the task restated in its simplest wording, never the
 *     success feedback (which can restate the answer).
 *
 * `evidence` is a ceiling the client may show, never a verdict: `practice`
 * (never counts), `observed` (an adult's or a partner's observation;
 * supported at most), `review` (kept for review, or scored by the server or
 * an approved rubric). The server decides the verdict.
 *
 * `taskId` and `version` are stable for the served content: the id ends in a
 * hash of the task's own content, so a draft saved against it is restored
 * onto exactly that task and a changed content version is a different id.
 */
export const STUDIO_TASK_CONTRACT = "aivo.studio-task.v1" as const;
export const STUDIO_ACTIONS = ["mark", "order", "model", "compose", "sketch", "board", "observe"] as const;
export type StudioAction = (typeof STUDIO_ACTIONS)[number];
export const STUDIO_EVIDENCE = ["practice", "observed", "review"] as const;
export type StudioEvidence = (typeof STUDIO_EVIDENCE)[number];

const studioId = z.string().min(1).max(160).regex(/^[A-Za-z0-9_.:~-]+$/);

export const studioTaskV1Schema = z
  .object({
    contract: z.literal(STUDIO_TASK_CONTRACT),
    taskId: studioId,
    version: z.number().int().min(1).max(999),
    subject: z.string().min(1).max(80),
    gradeLabel: z.string().min(1).max(40),
    title: z.string().min(1).max(300),
    goal: z.string().min(1).max(400),
    stimulus: z.array(z.string().min(1).max(600)).max(12),
    action: z.enum(STUDIO_ACTIONS),
    prompt: z.string().min(1).max(400),
    /** items | quantities | fields | tokens | pieces | observe modes, by action. A grouped board's pieces are `piece:<8 hex>`, ordered by that id. */
    options: z.array(z.object({ id: studioId, label: z.string().min(1).max(300) }).strict()).max(12),
    hints: z.array(z.string().min(1).max(400)).min(1).max(3).optional(),
    feedbackCue: z.string().min(1).max(400),
    access: z.string().min(1).max(200).optional(),
    model: z.record(z.object({ min: z.number().optional(), max: z.number().optional(), step: z.number().optional(), unit: z.string().max(20).optional() }).strict()).optional(),
    board: z
      .object({
        cols: z.number().int().min(1).max(12),
        rows: z.number().int().min(1).max(12),
        /**
         * A board whose pieces are placed BY GROUP (sort-into-groups, and
         * build-the-model, whose groups are what each part is or does):
         * column `col` is the group `label`. Only a placement's column is
         * read; its row is free. Never says which piece belongs where, and
         * never how many pieces a group takes.
         */
        groups: z.array(z.object({ id: studioId, label: z.string().min(1).max(300), col: z.number().int().min(0).max(11) }).strict()).min(2).max(12).optional(),
      })
      .strict()
      .optional(),
    /** The fresh independent check this practice leads to: another task, another prompt, another stimulus. */
    transfer: z.object({ taskId: studioId, prompt: z.string().min(1).max(400), stimulus: z.array(z.string().min(1).max(600)).max(12).optional() }).strict().optional(),
    evidence: z.enum(STUDIO_EVIDENCE),
  })
  .strict();
export type StudioTaskV1 = z.infer<typeof studioTaskV1Schema>;

/** V1 stays immutable for saved lessons, content hashes and legacy clients.
 * V2 has no placement metadata. The task identity still names the same work. */
const studioTaskV2Schema = studioTaskV1Schema
  .omit({ gradeLabel: true })
  .extend({ contract: z.literal("aivo.studio-task.v2") })
  .strict();
export type StudioTaskV2 = z.infer<typeof studioTaskV2Schema>;
export type ClientStudioTask = StudioTaskV1 | StudioTaskV2;

export function learnerStudioTask(task: ClientStudioTask): StudioTaskV2 {
  if (task.contract === "aivo.studio-task.v2") return studioTaskV2Schema.parse(task);
  const { gradeLabel: _grade, ...work } = studioTaskV1Schema.parse(task);
  return studioTaskV2Schema.parse({ ...work, contract: "aivo.studio-task.v2" });
}

/** Field names that must never appear anywhere inside a studio task. */
export const STUDIO_TASK_FORBIDDEN_KEYS = ["correct", "answer", "answers", "key", "rubric", "criteria", "lookFor", "content", "masteryDelta", "reduced", "misconception", "threshold", "score", "category", "accepts", "capacity", "role", "members"] as const;
