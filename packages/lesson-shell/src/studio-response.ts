/**
 * aivo.studio-response.v1: what a learner client sends back from a studio
 * task (`aivo.studio-task.v1`), one body per on-screen action.
 *
 * It is a REQUEST value, not a store. A runtime validates it, maps it onto
 * the learner-work/v1 envelope with `studioResponseToLearnerWork`, and saves
 * and submits that envelope through the draft and answer transactions that
 * already exist. The receipt is the learner-work/v1 receipt. There is no
 * second draft store and no second receipt vocabulary.
 *
 * The mapping, by action:
 *   - `mark`    -> one `selection` part (`pick`) on the step's surface;
 *   - `order`   -> one `placement` part (`order`) holding an `order` operation;
 *   - `model`   -> one `placement` part (`model`) holding a `set-value`
 *                  operation per quantity that has a value. A quantity set
 *                  to null is left out, and reads back as null;
 *   - `compose` -> one `typed_step` part per field (the field id is the part
 *                  id); `inputMode` is the envelope's `responseMode`. A
 *                  field longer than one typed line holds (2000 characters)
 *                  continues in `<id>~2`, `<id>~3`; a field id never holds
 *                  `~`, so the continuation is read back unambiguously;
 *   - `sketch`  -> a `placement` part (`tokens`) holding a `place` operation
 *                  per token (target `cell:<col>:<row>`) and a `typed_step`
 *                  part (`description`). The stroke count is the envelope's
 *                  `inkStrokeCount`: view state for the client that drew
 *                  the strokes, outside the work's identity (it is not in
 *                  the work digest). It is never evidence:
 *                  `studioResponseFacts` does not read it;
 *   - `board`   -> one `placement` part (`pieces`), a `place` per piece;
 *   - `observe` -> one `observation` part (`observation`) and, when the
 *                  observer wrote one, a `typed_step` part (`note`).
 * Every action maps onto part kinds learner-work/v1 already had except
 * `observe`, which needed the one added kind (`observation`).
 *
 * `learnerWorkToStudioResponse` is the inverse, so a saved draft is restored
 * as the value the client sent. Free text (`compose` fields, a sketch
 * `description`, an observer's `note`) lives only in `typed_step` parts, the
 * same parts every other typed work lives in, and `studioResponseShape` (the
 * only thing here meant for a log line) carries counts and codes only.
 *
 * Client-safe: zod, the studio-task contract and the learner-work contract.
 */
import { z } from "zod";
import { stableStringify } from "./answer-receipt.js";
import type { StudioAction, StudioTaskV1 } from "./generated-activity-contract.js";
import {
  LEARNER_WORK_CONTRACT_VERSION,
  LEARNER_WORK_OBSERVATION_REASONS,
  LEARNER_WORK_OBSERVATION_STATUSES,
  LEARNER_WORK_OBSERVER_ROLES,
  LEARNER_WORK_RESPONSE_MODES,
  LEARNER_WORK_REVIEW_PENDING_REASONS,
  learnerWorkSchema,
  type LearnerWork,
  type LearnerWorkPart,
  type LearnerWorkResponseMode,
  type LearnerWorkStatus,
} from "./learner-work.js";

export const STUDIO_RESPONSE_CONTRACT = "aivo.studio-response.v1" as const;

/** Ids a response may name: the characters a learner-work operation accepts. */
const responseId = z.string().min(1).max(160).regex(/^[A-Za-z0-9_.:-]+$/);
const cell = z.number().int().min(0).max(11);
const freeText = z.string().max(2000);

/**
 * The bounds of a composed response. They are the widest either published
 * source produces: the lesson studio's `Work.fields` holds up to 16 fields
 * of up to 4000 characters, and a generated compose task serves at most 12
 * frames of at most 2000.
 */
export const STUDIO_COMPOSE_FIELD_MAX_CHARS = 4000;
export const STUDIO_COMPOSE_MAX_FIELDS = 16;
/** One learner-work typed line. A longer composed field continues in the next part. */
const TYPED_LINE_MAX_CHARS = 2000;
const composeFields = z
  .record(responseId, z.string().max(STUDIO_COMPOSE_FIELD_MAX_CHARS))
  .refine((record) => Object.keys(record).length <= STUDIO_COMPOSE_MAX_FIELDS, { message: `at most ${STUDIO_COMPOSE_MAX_FIELDS} fields` });

export const STUDIO_COMPOSE_INPUT_MODES = ["typed", "aac", "dictated"] as const;
export type StudioComposeInputMode = (typeof STUDIO_COMPOSE_INPUT_MODES)[number];

/** Most quantities, fields, tokens or pieces one response carries. */
export const STUDIO_RESPONSE_MAX_ENTRIES = 48;

const boundedRecord = <T extends z.ZodTypeAny>(value: T) =>
  z.record(responseId, value).refine((record) => Object.keys(record).length <= STUDIO_RESPONSE_MAX_ENTRIES, { message: `at most ${STUDIO_RESPONSE_MAX_ENTRIES} entries` });

export const studioResponseSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("mark"), selectedIds: z.array(responseId).max(12) }).strict(),
  z.object({ action: z.literal("order"), orderedIds: z.array(responseId).max(12) }).strict(),
  z.object({ action: z.literal("model"), values: boundedRecord(z.number().finite().min(-1_000_000).max(1_000_000).nullable()) }).strict(),
  z.object({ action: z.literal("compose"), fields: composeFields, aacSymbols: z.record(responseId, z.array(z.object({ id: z.string().min(1).max(512), label: z.string().min(1).max(128) }).strict()).max(64)).refine(value => Object.keys(value).length <= STUDIO_COMPOSE_MAX_FIELDS).optional(), inputMode: z.enum(STUDIO_COMPOSE_INPUT_MODES) }).strict(),
  z
    .object({
      action: z.literal("sketch"),
      strokeCount: z.number().int().min(0).max(100_000),
      placements: z.array(z.object({ tokenId: responseId, col: cell, row: cell }).strict()).max(STUDIO_RESPONSE_MAX_ENTRIES),
      description: freeText,
    })
    .strict(),
  z.object({ action: z.literal("board"), placements: z.array(z.object({ pieceId: responseId, col: cell, row: cell }).strict()).max(STUDIO_RESPONSE_MAX_ENTRIES) }).strict(),
  z
    .object({
      action: z.literal("observe"),
      observerRole: z.enum(LEARNER_WORK_OBSERVER_ROLES),
      status: z.enum(LEARNER_WORK_OBSERVATION_STATUSES),
      mode: responseId.optional(),
      note: freeText.optional(),
    })
    .strict(),
]);
export type StudioResponse = z.infer<typeof studioResponseSchema>;

const studioBinding = {
  contract: z.literal(STUDIO_RESPONSE_CONTRACT),
  /** The served task this response is for (`studioTask.taskId`, `studioTask.version`). */
  taskId: z.string().min(1).max(160),
  version: z.number().int().min(1).max(999),
  response: studioResponseSchema,
};

/**
 * `taskDraftRequestSchema.studio`: a studio response saved as a draft. The
 * request's own `baseRevision` is the optimistic revision. `inputMode` is
 * restored as view state; it is not part of the work's identity.
 */
export const studioDraftSchema = z.object({ ...studioBinding, inputMode: z.enum(LEARNER_WORK_RESPONSE_MODES).optional() }).strict();
export type StudioDraft = z.infer<typeof studioDraftSchema>;

/** `answerRequestSchema.studio`: a studio response submitted for review. */
export const studioSubmissionSchema = z
  .object({
    ...studioBinding,
    /** The saved revision this submission was composed from (0 = never saved). */
    baseRevision: z.number().int().min(0).default(0),
  })
  .strict();
export type StudioSubmission = z.infer<typeof studioSubmissionSchema>;

/* ------------------------------- The mapping ------------------------------ */

/** The part ids the mapping writes. Stable: a saved draft is read back by them. */
export const STUDIO_PART_IDS = {
  mark: "pick",
  order: "order",
  model: "model",
  tokens: "tokens",
  description: "description",
  pieces: "pieces",
  observation: "observation",
  note: "note",
} as const;

const cellTarget = (col: number, row: number): string => `cell:${col}:${row}`;
const CELL_TARGET = /^cell:(\d{1,2}):(\d{1,2})$/;

const COMPOSE_MODE: Readonly<Record<StudioComposeInputMode, LearnerWorkResponseMode>> = { typed: "type", aac: "aac", dictated: "voice" };

/** What of the served task the mapping reads. */
export type StudioTaskFacts = Pick<StudioTaskV1, "action" | "options"> & { model?: StudioTaskV1["model"] };

export interface StudioMappingContext {
  /** The learner-work surface of the step (`activity.responseBinding.surfaceId`, else `<stepId>:studio`). */
  surfaceId: string;
  /** View state to restore: how the work was being given. */
  responseMode?: LearnerWorkResponseMode;
}

/** A composed field as typed lines: split at 2000 characters, never inside a surrogate pair. */
function typedLines(text: string): string[] {
  const lines: string[] = [];
  let rest = text;
  while (rest.length > TYPED_LINE_MAX_CHARS) {
    const code = rest.charCodeAt(TYPED_LINE_MAX_CHARS - 1);
    const cut = code >= 0xd800 && code <= 0xdbff ? TYPED_LINE_MAX_CHARS - 1 : TYPED_LINE_MAX_CHARS;
    lines.push(rest.slice(0, cut));
    rest = rest.slice(cut);
  }
  lines.push(rest);
  return lines;
}

const CONTINUATION = /^(.+)~(\d+)$/;

/** Field order of a composed response: the task's own fields first, in served order, then any others by id. */
function composeFieldOrder(task: StudioTaskFacts, fields: Record<string, string>): string[] {
  const served = task.options.map((option) => option.id).filter((id) => id in fields);
  const others = Object.keys(fields)
    .filter((id) => !served.includes(id))
    .sort();
  return [...served, ...others];
}

/**
 * The learner-work/v1 envelope of a studio response. Pure. The envelope is
 * what is saved, digested and submitted; nothing of the response is kept
 * anywhere else.
 */
export function studioResponseToLearnerWork(task: StudioTaskFacts, response: StudioResponse, ctx: StudioMappingContext): LearnerWork {
  const surfaceId = ctx.surfaceId;
  let parts: LearnerWorkPart[];
  let responseMode = ctx.responseMode;
  let inkStrokeCount: number | undefined;
  switch (response.action) {
    case "mark":
      parts = [{ kind: "selection", id: STUDIO_PART_IDS.mark, surfaceId, ids: [...response.selectedIds] }];
      break;
    case "order":
      parts = [{ kind: "placement", id: STUDIO_PART_IDS.order, surfaceId, operations: [{ kind: "order", objectIds: [...response.orderedIds] }] }];
      break;
    case "model":
      parts = [
        {
          kind: "placement",
          id: STUDIO_PART_IDS.model,
          surfaceId,
          operations: Object.keys(response.values)
            .sort()
            .flatMap((objectId) => {
              const value = response.values[objectId];
              return typeof value === "number" ? [{ kind: "set-value" as const, objectId, value }] : [];
            }),
        },
      ];
      break;
    case "compose":
      parts = composeFieldOrder(task, response.fields).flatMap((id) =>
        typedLines(response.fields[id] ?? "").map((text, index) => ({ kind: "typed_step" as const, id: index === 0 ? id : `${id}~${index + 1}`, text })),
      );
      responseMode = COMPOSE_MODE[response.inputMode];
      break;
    case "sketch":
      parts = [
        {
          kind: "placement",
          id: STUDIO_PART_IDS.tokens,
          surfaceId,
          operations: response.placements.map((p) => ({ kind: "place" as const, objectId: p.tokenId, targetId: cellTarget(p.col, p.row) })),
        },
        { kind: "typed_step", id: STUDIO_PART_IDS.description, text: response.description },
      ];
      inkStrokeCount = response.strokeCount;
      break;
    case "board":
      parts = [
        {
          kind: "placement",
          id: STUDIO_PART_IDS.pieces,
          surfaceId,
          operations: response.placements.map((p) => ({ kind: "place" as const, objectId: p.pieceId, targetId: cellTarget(p.col, p.row) })),
        },
      ];
      break;
    case "observe":
      parts = [
        { kind: "observation", id: STUDIO_PART_IDS.observation, observerRole: response.observerRole, status: response.status, ...(response.mode !== undefined ? { mode: response.mode } : {}) },
        ...(response.note !== undefined ? [{ kind: "typed_step" as const, id: STUDIO_PART_IDS.note, text: response.note }] : []),
      ];
      break;
  }
  return learnerWorkSchema.parse({
    contractVersion: LEARNER_WORK_CONTRACT_VERSION,
    disposition: "response",
    ...(responseMode ? { responseMode } : {}),
    ...(inkStrokeCount !== undefined ? { inkStrokeCount } : {}),
    parts,
    stimulus: null,
  });
}

function placementsOf(part: LearnerWorkPart | undefined): Array<{ id: string; col: number; row: number }> | null {
  if (!part || part.kind !== "placement") return null;
  const out: Array<{ id: string; col: number; row: number }> = [];
  for (const operation of part.operations) {
    if (operation.kind !== "place") return null;
    const match = CELL_TARGET.exec(operation.targetId);
    if (!match) return null;
    out.push({ id: operation.objectId, col: Number(match[1]), row: Number(match[2]) });
  }
  return out;
}

/**
 * The studio response a saved envelope holds, for the served task's action.
 * Null when the envelope is not one this mapping wrote for that action (work
 * saved through the plain `work` field, or for another action): a client
 * then restores from the envelope itself and never guesses.
 */
export function learnerWorkToStudioResponse(task: StudioTaskFacts, work: Pick<LearnerWork, "parts" | "responseMode" | "inkStrokeCount">): StudioResponse | null {
  const part = (id: string): LearnerWorkPart | undefined => work.parts.find((p) => p.id === id);
  let candidate: unknown = null;
  switch (task.action) {
    case "mark": {
      const pick = part(STUDIO_PART_IDS.mark);
      if (pick?.kind === "selection") candidate = { action: "mark", selectedIds: [...pick.ids] };
      break;
    }
    case "order": {
      const order = part(STUDIO_PART_IDS.order);
      const operation = order?.kind === "placement" && order.operations.length === 1 ? order.operations[0] : null;
      if (operation?.kind === "order") candidate = { action: "order", orderedIds: [...operation.objectIds] };
      break;
    }
    case "model": {
      const model = part(STUDIO_PART_IDS.model);
      if (model?.kind !== "placement" || model.operations.some((operation) => operation.kind !== "set-value")) break;
      const values: Record<string, number | null> = {};
      for (const quantity of Object.keys(task.model ?? {})) values[quantity] = null;
      for (const operation of model.operations) if (operation.kind === "set-value") values[operation.objectId] = operation.value;
      candidate = { action: "model", values };
      break;
    }
    case "compose": {
      if (work.parts.some((p) => p.kind !== "typed_step")) break;
      const fields: Record<string, string> = {};
      for (const p of work.parts) {
        if (p.kind !== "typed_step") continue;
        const continued = CONTINUATION.exec(p.id);
        if (continued && continued[1]! in fields) fields[continued[1]!] += p.text;
        else fields[p.id] = p.text;
      }
      const inputMode: StudioComposeInputMode = work.responseMode === "aac" ? "aac" : work.responseMode === "voice" ? "dictated" : "typed";
      candidate = { action: "compose", fields, inputMode };
      break;
    }
    case "sketch": {
      const tokens = placementsOf(part(STUDIO_PART_IDS.tokens));
      const description = part(STUDIO_PART_IDS.description);
      if (!tokens || description?.kind !== "typed_step") break;
      candidate = {
        action: "sketch",
        strokeCount: work.inkStrokeCount ?? 0,
        placements: tokens.map((p) => ({ tokenId: p.id, col: p.col, row: p.row })),
        description: description.text,
      };
      break;
    }
    case "board": {
      const pieces = placementsOf(part(STUDIO_PART_IDS.pieces));
      if (pieces) candidate = { action: "board", placements: pieces.map((p) => ({ pieceId: p.id, col: p.col, row: p.row })) };
      break;
    }
    case "observe": {
      const observation = part(STUDIO_PART_IDS.observation);
      const note = part(STUDIO_PART_IDS.note);
      if (observation?.kind !== "observation") break;
      candidate = {
        action: "observe",
        observerRole: observation.observerRole,
        status: observation.status,
        ...(observation.mode !== undefined ? { mode: observation.mode } : {}),
        ...(note?.kind === "typed_step" ? { note: note.text } : {}),
      };
      break;
    }
  }
  const parsed = studioResponseSchema.safeParse(candidate);
  return parsed.success ? parsed.data : null;
}

/* ------------------------- What a response contains ----------------------- */

/** Why a response does not belong to the served task. Codes only. */
export type StudioResponseMismatch = "action_mismatch" | "unknown_option" | "duplicate_option" | "unknown_quantity" | "out_of_range" | "off_board";

export interface StudioResponseFacts {
  action: StudioAction;
  /** Nothing that could be evidence: no selection, no order, no value, no text, no placement. */
  blank: boolean;
  /** Exactly what the task was served with (the served order, the served sentence frames). */
  unchangedSeed: boolean;
  /** The first way the response names something the served task does not have; null when it fits. */
  mismatch: StudioResponseMismatch | null;
}

const collapsed = (text: string): string => text.replace(/\s+/g, " ").trim();
const distinctIds = (ids: readonly string[]): boolean => new Set(ids).size === ids.length;

/**
 * What a response holds, read against the served task. Pure, and it reads
 * only what can be evidence:
 *   - `strokeCount` is never read. A sketch with strokes and nothing else is
 *     blank here: the strokes are on the device, the server holds none;
 *   - an order equal to the served order is the seed, not an answer;
 *   - a composed field equal to its served frame, or holding only spaces, is
 *     not the learner's writing;
 *   - an observation is never blank and never a seed. It is not the
 *     learner's response at all (see `studioObservationReading`).
 * `starter` is the step's own starter parts when it has any (a model or a
 * board opened with values in place): a response that maps to exactly those
 * parts is the seed.
 */
export function studioResponseFacts(task: StudioTaskFacts & { board?: StudioTaskV1["board"] }, response: StudioResponse, starter?: { parts: readonly LearnerWorkPart[]; surfaceId: string } | null): StudioResponseFacts {
  const facts = (blank: boolean, unchangedSeed: boolean, mismatch: StudioResponseMismatch | null): StudioResponseFacts => ({ action: response.action, blank, unchangedSeed, mismatch });
  if (response.action !== task.action) return facts(false, false, "action_mismatch");
  const optionIds = task.options.map((option) => option.id);
  const equalsStarter = (): boolean => {
    if (!starter || starter.parts.length === 0) return false;
    const mapped = studioResponseToLearnerWork(task, response, { surfaceId: starter.surfaceId }).parts;
    return stableStringify(mapped) === stableStringify(starter.parts);
  };
  const offBoard = (placements: ReadonlyArray<{ col: number; row: number }>): boolean => !!task.board && placements.some((p) => p.col >= task.board!.cols || p.row >= task.board!.rows);
  switch (response.action) {
    case "mark": {
      const ids = response.selectedIds;
      if (ids.some((id) => !optionIds.includes(id))) return facts(false, false, "unknown_option");
      if (!distinctIds(ids)) return facts(false, false, "duplicate_option");
      return facts(ids.length === 0, false, null);
    }
    case "order": {
      const ids = response.orderedIds;
      if (ids.some((id) => !optionIds.includes(id))) return facts(false, false, "unknown_option");
      if (!distinctIds(ids)) return facts(false, false, "duplicate_option");
      return facts(ids.length === 0, ids.length === optionIds.length && ids.every((id, index) => id === optionIds[index]), null);
    }
    case "model": {
      const quantities = task.model ?? {};
      const entries = Object.entries(response.values);
      if (entries.some(([id]) => !(id in quantities))) return facts(false, false, "unknown_quantity");
      const outOfRange = entries.some(([id, value]) => {
        const range = quantities[id];
        return typeof value === "number" && !!range && ((range.min !== undefined && value < range.min) || (range.max !== undefined && value > range.max));
      });
      if (outOfRange) return facts(false, false, "out_of_range");
      return facts(entries.every(([, value]) => value === null), equalsStarter(), null);
    }
    case "compose": {
      const frames = new Map(task.options.map((option) => [option.id, collapsed(option.label)]));
      const texts = Object.entries(response.fields).map(([id, text]) => ({ id, text: collapsed(text) }));
      const written = texts.filter((field) => field.text.length > 0);
      // The learner's own writing: text that is not the served frame as it was served.
      const own = written.filter((field) => frames.get(field.id) !== field.text);
      return facts(written.length === 0, written.length > 0 && own.length === 0, null);
    }
    case "sketch": {
      if (offBoard(response.placements)) return facts(false, false, "off_board");
      return facts(response.placements.length === 0 && collapsed(response.description).length === 0, false, null);
    }
    case "board": {
      if (offBoard(response.placements)) return facts(false, false, "off_board");
      if (response.placements.some((p) => optionIds.length > 0 && !optionIds.includes(p.pieceId))) return facts(false, false, "unknown_option");
      // A grouped board places each piece once: a piece is in one group.
      if (task.board?.groups && !distinctIds(response.placements.map((p) => p.pieceId))) return facts(false, false, "duplicate_option");
      return facts(response.placements.length === 0, equalsStarter(), null);
    }
    case "observe": {
      if (response.mode !== undefined && optionIds.length > 0 && !optionIds.includes(response.mode)) return facts(false, false, "unknown_option");
      return facts(false, false, null);
    }
  }
}

/**
 * What an observation is, as a verdict reason. An observation never yields
 * `independent`, whatever level the observer chose: it is somebody else's
 * record, supported at most. `declined` and `not_observed` are not a
 * response and never a miss.
 */
export function studioObservationReading(response: Extract<StudioResponse, { action: "observe" }>): { observed: boolean; reasonCode: string } {
  if (response.status === "declined") return { observed: false, reasonCode: "observation_declined" };
  if (response.status === "not_observed") return { observed: false, reasonCode: "not_observed" };
  return { observed: true, reasonCode: response.observerRole === "adult" ? "adult_observation" : "partner_observation" };
}

/**
 * The legacy `response` payload the keyed scorer reads, for the two actions
 * a key exists for. `option:<index>` and `item:<index>` are the ids the
 * studio task was served with. Null when the response does not name exactly
 * what the scorer needs (the caller asks for clarification; nothing is
 * scored as a miss).
 */
export function studioScoringResponse(response: StudioResponse, served: { optionCount: number }): { choiceIndex: number } | { order: number[] } | null {
  const indexOf = (id: string, prefix: string): number | null => {
    const match = new RegExp(`^${prefix}:(\\d{1,3})$`).exec(id);
    const index = match ? Number(match[1]) : NaN;
    return Number.isInteger(index) && index >= 0 && index < served.optionCount ? index : null;
  };
  if (response.action === "mark") {
    if (response.selectedIds.length !== 1) return null;
    const index = indexOf(response.selectedIds[0]!, "option");
    return index === null ? null : { choiceIndex: index };
  }
  if (response.action === "order") {
    if (response.orderedIds.length !== served.optionCount) return null;
    const order = response.orderedIds.map((id) => indexOf(id, "item"));
    return order.every((index): index is number => index !== null) && distinctIds(order.map(String)) ? { order: order as number[] } : null;
  }
  return null;
}

/** A description of a response that is safe to log: the action and counts. No id, no text. */
export function studioResponseShape(response: StudioResponse): { action: StudioAction; entries: number; textFields: number } {
  switch (response.action) {
    case "mark":
      return { action: "mark", entries: response.selectedIds.length, textFields: 0 };
    case "order":
      return { action: "order", entries: response.orderedIds.length, textFields: 0 };
    case "model":
      return { action: "model", entries: Object.values(response.values).filter((value) => value !== null).length, textFields: 0 };
    case "compose":
      return { action: "compose", entries: 0, textFields: Object.keys(response.fields).length };
    case "sketch":
      return { action: "sketch", entries: response.placements.length, textFields: 1 };
    case "board":
      return { action: "board", entries: response.placements.length, textFields: 0 };
    case "observe":
      return { action: "observe", entries: 1, textFields: response.note === undefined ? 0 : 1 };
  }
}

/* ------------------------------ Dispositions ------------------------------ */

/**
 * The four words a studio screen shows. They are a projection of the
 * learner-work receipt, never a second verdict; the receipt stays the
 * authority (`status`, `reasonCode`, `assistance`):
 *   - `independent`    <- `status: "independent"`;
 *   - `observed`       <- `status: "supported"` with an observation reason
 *                         (`adult_observation`, `partner_observation`);
 *   - `pending_review` <- `status: "submitted"` with a review-pending reason
 *                         (`rubric_review_pending`, `outside_rubric_review`,
 *                         `scorer_unavailable`, `adult_review_pending`);
 *   - `practice`       <- everything else: `unassessed` (practice only, a
 *                         clarification request, a declined observation), a
 *                         success reached with help, a miss the learner may
 *                         revise, a pass.
 */
export const STUDIO_DISPOSITIONS = ["practice", "observed", "pending_review", "independent"] as const;
export type StudioDisposition = (typeof STUDIO_DISPOSITIONS)[number];

export function studioDispositionOf(receipt: { status: LearnerWorkStatus; reasonCode?: string | null }): StudioDisposition {
  const reason = receipt.reasonCode ?? "";
  if (receipt.status === "independent") return "independent";
  if (receipt.status === "supported" && (LEARNER_WORK_OBSERVATION_REASONS as readonly string[]).includes(reason)) return "observed";
  if (receipt.status === "submitted" && (LEARNER_WORK_REVIEW_PENDING_REASONS as readonly string[]).includes(reason)) return "pending_review";
  return "practice";
}

