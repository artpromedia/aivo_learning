/**
 * `aivo.studio-response.v1`: the seven response shapes the front end sent
 * the backend earlier (request R14), one per action, kept verbatim.
 *
 * The studio screens do NOT send this union. Their ports hand over the
 * runtime's `Work` (`work.ts`), and that is the wire body of a save and a
 * check. This module is the mapping from that body to the union, for the
 * evidence adapter that stores studio work through the `learner-work/v1`
 * transactions. The mapping loses nothing a scorer may use: what has no
 * place in the union stays in the stored `Work`, and this file says where.
 *
 * Client-safe: zod only.
 */
import { z } from "zod";
import { servedIdentifierSchema, type StudioResponseMode, type StudioTool } from "./served.js";
import { studioCellPosition, type StudioSubmittedWork } from "./work.js";

export const STUDIO_RESPONSE_CONTRACT = "aivo.studio-response.v1" as const;

const id = servedIdentifierSchema;
const col = z.number().int().min(0).max(5);
const row = z.number().int().min(0).max(3);

export const STUDIO_COMPOSE_INPUT_MODES = ["typed", "aac", "dictated"] as const;
export type StudioComposeInputMode = (typeof STUDIO_COMPOSE_INPUT_MODES)[number];
export const STUDIO_OBSERVER_ROLES = ["adult", "partner"] as const;
export type StudioObserverRole = (typeof STUDIO_OBSERVER_ROLES)[number];
export const STUDIO_OBSERVATION_STATUSES = ["independent", "prompted", "partner_assisted", "not_observed", "declined"] as const;
export type StudioObservationStatus = (typeof STUDIO_OBSERVATION_STATUSES)[number];

export const studioResponseSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("mark"), selectedIds: z.array(id).max(10) }).strict(),
  z.object({ action: z.literal("order"), orderedIds: z.array(id).max(10) }).strict(),
  z.object({ action: z.literal("model"), values: z.record(id, z.number().int().min(0).max(100).nullable()) }).strict(),
  z.object({ action: z.literal("compose"), fields: z.record(id, z.string().max(4000)), inputMode: z.enum(STUDIO_COMPOSE_INPUT_MODES) }).strict(),
  z
    .object({
      action: z.literal("sketch"),
      /** Never evidence. It says only that something was drawn. */
      strokeCount: z.number().int().min(0),
      placements: z.array(z.object({ tokenId: id, col, row }).strict()).max(24),
      description: z.string().max(2000),
    })
    .strict(),
  z.object({ action: z.literal("board"), placements: z.array(z.object({ pieceId: id, col, row }).strict()).max(24) }).strict(),
  z
    .object({
      action: z.literal("observe"),
      observerRole: z.enum(STUDIO_OBSERVER_ROLES),
      status: z.enum(STUDIO_OBSERVATION_STATUSES),
      mode: z.string().max(512).optional(),
      /** Adult or partner free text. Never logged. */
      note: z.string().max(2000).optional(),
    })
    .strict(),
]);
export type StudioResponse = z.infer<typeof studioResponseSchema>;

/** A versioned studio response value. */
export const versionedStudioResponseSchema = z.object({ contract: z.literal(STUDIO_RESPONSE_CONTRACT), response: studioResponseSchema }).strict();
export type VersionedStudioResponse = z.infer<typeof versionedStudioResponseSchema>;

/** The union's compose input mode for a runtime response mode; null when the mode is not a way of writing. */
export function composeInputModeFor(mode: StudioResponseMode | undefined): StudioComposeInputMode | null {
  if (mode === "type") return "typed";
  if (mode === "aac") return "aac";
  if (mode === "dictate") return "dictated";
  return null;
}

/**
 * The `learner-work/v1` input mode (the receipt's `inputMode`) for a runtime
 * response mode. `manipulate` is recorded as `tap`: the receipt vocabulary
 * has no closer word for choosing and placing with a pointer or keys.
 */
export const LEARNER_WORK_INPUT_MODE_BY_STUDIO_MODE = {
  type: "type",
  ink: "ink",
  aac: "aac",
  dictate: "voice",
  manipulate: "tap",
  partner: "partner",
} as const satisfies Record<StudioResponseMode, string>;

export function learnerWorkInputModeFor(mode: StudioResponseMode): (typeof LEARNER_WORK_INPUT_MODE_BY_STUDIO_MODE)[StudioResponseMode] {
  return LEARNER_WORK_INPUT_MODE_BY_STUDIO_MODE[mode];
}

export interface StudioResponseMappingContext {
  /** The step's option ids, in served order. */
  optionIds: readonly string[];
  /** The mode the work was given in (the request's `inputMode`). */
  inputMode?: StudioResponseMode;
  /** Who recorded an observation, from the host's own authorization. Never from the body. */
  observerRole?: StudioObserverRole;
}

function placements(work: StudioSubmittedWork): { id: string; col: number; row: number }[] {
  return Object.entries(work.cells)
    .flatMap(([cell, piece]) => {
      const at = studioCellPosition(cell);
      return at ? [{ id: piece, ...at }] : [];
    })
    .sort((a, b) => a.row - b.row || a.col - b.col);
}

const SUPPORT_TO_STATUS = {
  independent: "independent",
  prompted: "prompted",
  "partner-assisted": "partner_assisted",
  "not-observed": "not_observed",
} as const;

/**
 * The `aivo.studio-response.v1` value for a step's `Work`, or null when the
 * work has no faithful value in the union.
 *
 * What the union cannot carry, and where it stays:
 *   - `model`: counters the learner has not recorded map to `null` for every
 *     option. The draft quantities stay in `Work.quantities`;
 *   - `sketch`: the strokes themselves. The union has `strokeCount` only;
 *     the strokes stay in `Work.strokes`;
 *   - `board`: a written description (`Work.description`). A board answered
 *     only in words has no placements here and is kept for review;
 *   - `observe`: the learner's own report (`Work.fields.learnerReport`). The
 *     union describes an observer's record; a report with no observer record
 *     maps to null and is never an observation;
 *   - `compose`: a compose response needs a writing mode; with none known it
 *     maps to null.
 * `declined` has no source in `Work`: the screens have no control for it.
 */
export function studioResponseFromWork(tool: StudioTool, work: StudioSubmittedWork, context: StudioResponseMappingContext): StudioResponse | null {
  const known = new Set(context.optionIds);
  switch (tool) {
    case "mark":
      return { action: "mark", selectedIds: work.selected.filter((value) => known.has(value)) };
    case "order":
      return { action: "order", orderedIds: work.ordered.filter((value) => known.has(value)) };
    case "model":
      return { action: "model", values: Object.fromEntries(context.optionIds.map((option) => [option, work.recordedCounts ? (work.quantities[option] ?? 0) : null])) };
    case "compose": {
      const inputMode = composeInputModeFor(context.inputMode);
      if (!inputMode) return null;
      return { action: "compose", fields: Object.fromEntries(context.optionIds.flatMap((option) => (work.fields[option] !== undefined ? [[option, work.fields[option]!]] : []))), inputMode };
    }
    case "sketch":
      return {
        action: "sketch",
        strokeCount: work.strokes.filter((stroke) => stroke.length > 0).length,
        placements: placements(work).filter((placement) => known.has(placement.id)).map(({ id: tokenId, col: c, row: r }) => ({ tokenId, col: c, row: r })),
        description: work.description,
      };
    case "board":
      return { action: "board", placements: placements(work).filter((placement) => known.has(placement.id)).map(({ id: pieceId, col: c, row: r }) => ({ pieceId, col: c, row: r })) };
    case "observe": {
      if (work.support === "" || !context.observerRole) return null;
      return {
        action: "observe",
        observerRole: context.observerRole,
        status: SUPPORT_TO_STATUS[work.support],
        ...(work.observation && { mode: work.observation }),
        ...(work.description.trim() && { note: work.description }),
      };
    }
  }
}
