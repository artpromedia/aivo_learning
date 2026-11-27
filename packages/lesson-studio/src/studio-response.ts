/**
 * `aivo.studio-response.v1`: the seven response shapes the front end sent
 * the backend earlier (request R14), one per action.
 *
 * The union has ONE definition, in `@aivo/lesson-shell`
 * (`studio-response.ts`), where it is validated on the lesson-shell draft
 * and answer routes and mapped onto the `learner-work/v1` envelope. This
 * module re-exports it and adds the one thing that belongs here: the mapping
 * from the studio runtime's `Work` to the union.
 *
 * The studio screens do NOT send this union. Their ports hand over the
 * runtime's `Work` (`work.ts`), and that is the wire body of a save and a
 * check. The mapping loses nothing a scorer may use: what has no place in
 * the union stays in the stored `Work`, and this file says where.
 *
 * Client-safe: zod and the client entry of `@aivo/lesson-shell`.
 */
import { z } from "zod";
import {
  LEARNER_WORK_OBSERVATION_STATUSES,
  LEARNER_WORK_OBSERVER_ROLES,
  STUDIO_COMPOSE_INPUT_MODES,
  STUDIO_RESPONSE_CONTRACT,
  studioResponseSchema,
  type LearnerWorkObservationStatus,
  type LearnerWorkObserverRole,
  type StudioComposeInputMode,
  type StudioResponse,
} from "@aivo/lesson-shell/client";
import type { StudioResponseMode, StudioTool } from "./served.js";
import { studioCellPosition, type StudioSubmittedWork } from "./work.js";

export { STUDIO_COMPOSE_INPUT_MODES, STUDIO_RESPONSE_CONTRACT, studioResponseSchema, type StudioComposeInputMode, type StudioResponse };

/** Who may record an observation, and what they may record: the learner-work/v1 vocabulary, under the names this package published. */
export const STUDIO_OBSERVER_ROLES = LEARNER_WORK_OBSERVER_ROLES;
export type StudioObserverRole = LearnerWorkObserverRole;
export const STUDIO_OBSERVATION_STATUSES = LEARNER_WORK_OBSERVATION_STATUSES;
export type StudioObservationStatus = LearnerWorkObservationStatus;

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
 * work has no faithful value in the union. The result always parses as
 * `studioResponseSchema`: a value the union's bounds do not take (an option
 * id outside the characters a learner-work operation stores, which an
 * authored lesson never serves) maps to null and stays in the stored `Work`.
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
  const mapped = mapWork(tool, work, context);
  const parsed = mapped ? studioResponseSchema.safeParse(mapped) : null;
  return parsed?.success ? parsed.data : null;
}

function mapWork(tool: StudioTool, work: StudioSubmittedWork, context: StudioResponseMappingContext): StudioResponse | null {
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
      const fields = Object.fromEntries(context.optionIds.flatMap(option => work.fields[option] !== undefined ? [[option, work.fields[option]!]] : []));
      const symbols = Object.fromEntries(Object.entries(work.aacSymbols ?? {}).filter(([field, sequence]) =>
        Object.hasOwn(fields, field) && sequence.length > 0));
      return { action: "compose", fields, inputMode, ...(Object.keys(symbols).length ? { aacSymbols: symbols } : {}) };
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
