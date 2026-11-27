/**
 * The learner's work on one studio step, as the screens hold it and hand it
 * to their ports: the runtime's `Work`, `Check`, `Attempt` and `Session`
 * (`core/types.ts` of the screens). `StudioPorts.save` receives a `Session`
 * and `StudioPorts.check` receives a `Work`; those two values are the save
 * and check bodies of this contract.
 *
 * The shapes are the runtime's. The bounds are this contract's: the runtime
 * types carry none, and a request body needs them.
 *
 * Client-safe: zod only.
 */
import { z } from "zod";
import { servedIdentifierSchema, type StudioTool } from "./served.js";

/** Bound on one serialized save or check body, strokes included. */
export const STUDIO_WORK_MAX_BYTES = 512 * 1024;
export const STUDIO_WORK_MAX_STROKES = 256;
export const STUDIO_WORK_MAX_POINTS_PER_STROKE = 1024;
export const STUDIO_WORK_MAX_POINTS = 16_384;

/** The board the renderers draw: six columns (A to F), four rows (1 to 4). */
export const STUDIO_BOARD = { cols: 6, rows: 4 } as const;
/** A board cell as the screens name it: column letter, then row number. */
export const studioCellSchema = z.string().regex(/^[A-F][1-4]$/);

/** `{ col, row }`, zero-based, for a cell name; null when it is not a cell. */
export function studioCellPosition(cell: string): { col: number; row: number } | null {
  if (!studioCellSchema.safeParse(cell).success) return null;
  return { col: cell.charCodeAt(0) - 65, row: Number(cell[1]) - 1 };
}

const optionId = servedIdentifierSchema;
const freeText = (max: number) => z.string().max(max);
const pointSchema = z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) }).strict();

/** The support an authorized observer recorded. Empty = no observer record. */
export const STUDIO_OBSERVED_SUPPORT = ["", "independent", "prompted", "partner-assisted", "not-observed"] as const;
export type StudioObservedSupport = (typeof STUDIO_OBSERVED_SUPPORT)[number];

const workShape = {
  /** mark: the chosen option ids. */
  selected: z.array(optionId).max(10),
  /** order: the option ids in the learner's order. */
  ordered: z.array(optionId).max(10),
  /** model: a whole number from 0 to 100 per option id. */
  quantities: z.record(optionId, z.number().int().min(0).max(100)).refine((value) => Object.keys(value).length <= 10, { message: "too many counters" }),
  /** model: true once the learner recorded the counts. Unrecorded counters are not work. */
  recordedCounts: z.boolean(),
  /**
   * compose: text per option id. observe: the learner's own report under
   * `learnerReport`. The fresh task keeps a sketch description under
   * `transferSketchDescription`.
   */
  fields: z.record(z.string().min(1).max(512), freeText(4000)).refine((value) => Object.keys(value).length <= 16, { message: "too many fields" }),
  aacSymbols: z.record(z.string().min(1).max(512), z.array(
    z.object({ id: z.string().min(1).max(512), label: z.string().min(1).max(128) }).strict(),
  ).max(64)).refine(value => Object.keys(value).length <= 16, { message: "too many AAC fields" }).optional(),
  /** sketch: strokes of normalized points (0 to 1 on each axis). */
  strokes: z
    .array(z.array(pointSchema).max(STUDIO_WORK_MAX_POINTS_PER_STROKE))
    .max(STUDIO_WORK_MAX_STROKES)
    .refine((strokes) => strokes.reduce((sum, stroke) => sum + stroke.length, 0) <= STUDIO_WORK_MAX_POINTS, { message: "too many points" }),
  /** board and sketch: the option id placed in each cell. */
  cells: z.record(studioCellSchema, optionId),
  /** sketch and board: the learner's description. observe: the observer's note. */
  description: freeText(2000),
  /** observe: the option id an authorized observer chose. Empty = none. */
  observation: z.union([z.literal(""), optionId]),
  /** observe: the support an authorized observer recorded. */
  support: z.enum(STUDIO_OBSERVED_SUPPORT),
};

const sourceMarkSchema = z
  .object({ sourceIndex: z.number().int().min(0).max(7), start: z.number().int().min(0), end: z.number().int().min(0), quote: freeText(1200), note: freeText(1000) })
  .strict();

/**
 * `Work` as it is SAVED. `sourceMarks` are the learner's private highlights
 * and margin notes: kept with the draft, never part of a submission.
 */
export const studioWorkSchema = z.object({ sourceMarks: z.array(sourceMarkSchema).max(64).optional(), ...workShape }).strict();
export type StudioWork = z.infer<typeof studioWorkSchema>;

/**
 * `Work` as it is CHECKED: the same value without `sourceMarks`, which the
 * screens remove before they call `check`. Strict, so a body that still
 * carries them is refused instead of being scored with them.
 */
export const studioSubmittedWorkSchema = z.object(workShape).strict();
export type StudioSubmittedWork = z.infer<typeof studioSubmittedWorkSchema>;

/**
 * `Check.status`:
 *   - `empty`: nothing to check; no attempt was recorded;
 *   - `revise`: the attempt was recorded and the cue names something to look at again;
 *   - `matched`: the server's scorer verified the saved work;
 *   - `review`: the work is kept and nothing was verified (practice, an
 *     observation, or work waiting for a reviewer).
 * `matched` is not "independent". Read that from the receipt.
 */
export const STUDIO_CHECK_STATUSES = ["empty", "revise", "matched", "review"] as const;
export type StudioCheckStatus = (typeof STUDIO_CHECK_STATUSES)[number];

/** `Check`: the status and the one cue shown to the learner. */
export const studioCheckSchema = z
  .object({
    status: z.enum(STUDIO_CHECK_STATUSES),
    message: freeText(800),
    /** LS2: a subject-native checker's misconception code and revision prompt. Optional: older checks omit it. */
    subject: z.object({ misconception: z.string().max(64).nullable(), revisionPrompt: freeText(800).nullable() }).strict().optional(),
  })
  .strict();
export type StudioCheck = z.infer<typeof studioCheckSchema>;

/** `Attempt`: the work that was checked, the check, and whether the hint was open. */
export const studioAttemptSchema = z.object({ work: studioWorkSchema, check: studioCheckSchema, hintUsed: z.boolean() }).strict();
export type StudioAttempt = z.infer<typeof studioAttemptSchema>;

/**
 * `Session`: everything the screens keep for one step. It is the body of a
 * save and the value a load returns.
 *
 * What the learner owns: `work`, `hintUsed` (it only ever turns on),
 * `transferOpen`, `transferText`, `transferWork` and `transferSaved`.
 * What the server owns: `check`, `first` and `last`. The screens send them
 * back as they hold them; a server stores its own attempt records and
 * returns those on load, so a client cannot write itself a check.
 */
export const studioSessionSchema = z
  .object({
    work: studioWorkSchema,
    hintUsed: z.boolean(),
    first: studioAttemptSchema.optional(),
    last: studioAttemptSchema.optional(),
    check: studioCheckSchema.optional(),
    transferOpen: z.boolean(),
    transferText: freeText(4000),
    transferWork: studioWorkSchema.optional(),
    transferSaved: z.boolean(),
  })
  .strict();
export type StudioSession = z.infer<typeof studioSessionSchema>;

/** The runtime's `emptyWork()`. */
export function emptyStudioWork(): StudioWork {
  return { selected: [], ordered: [], quantities: {}, recordedCounts: false, fields: {}, strokes: [], cells: {}, description: "", observation: "", support: "" };
}

/** The runtime's `hasWork(tool, work)`: whether the work shows anything for this tool. */
export function studioWorkShowsWork(tool: StudioTool, work: StudioSubmittedWork): boolean {
  switch (tool) {
    case "mark":
      return work.selected.length > 0;
    case "order":
      return work.ordered.length > 0;
    case "model":
      return work.recordedCounts;
    case "compose":
      return Object.values(work.fields).some((value) => value.trim().length > 0);
    case "sketch":
      return work.strokes.some((stroke) => stroke.length > 0) || Object.keys(work.cells).length > 0 || work.description.trim().length > 0;
    case "board":
      return Object.keys(work.cells).length > 0 || work.description.trim().length > 0;
    case "observe":
      return Boolean(work.fields.learnerReport?.trim() || work.observation || work.description.trim() || work.support);
  }
}
