/**
 * studio-practice-turn/v1: what a step of the compiled studio practice
 * wrapper (studio-practice/v1) asks the learner for, how the learner's own
 * work reaches it, and how a runtime reads what was sent.
 *
 * Before this contract the wrapper's independent try ("Your turn, your way")
 * invited a try away from the screen and accepted an acknowledgement, and the
 * two steps after it asked how it went. Nothing the learner made was taken
 * in. The try can now receive the learner's own draft, a short explanation,
 * a directed action or an adult's observation, and hand it back with one
 * cue.
 *
 * It is not a second response format. Work arrives as a learner-work/v1
 * envelope through the two routes that already carry one (the draft save and
 * the answer attempt), is kept in the one work store, and gets the one
 * receipt. This module only says what the wrapper's steps are
 * (`step.practiceTurn`, set by the compiler) and reads an envelope against
 * the served step.
 *
 * What never changes:
 *   - every step of the wrapper is practice. `evidence` is the literal
 *     "practice": there is no other value to compile or to store;
 *   - nothing the learner sends here is checked against a key, because the
 *     wrapper holds none. A self-rating ("It worked") and the closing
 *     preference are the learner's word and are recorded as that;
 *   - an unchanged starter is not the learner's work. It is not kept as work
 *     and the learner stays on the step;
 *   - an observation is an adult's record of what they saw. It is read only
 *     from an envelope an adult submits, never from a saved draft, and it is
 *     supported practice at most;
 *   - the try keeps three explicit ways out that need no work on the screen:
 *     "I did it away from the screen" (a self-report that closes
 *     participation), "Not now" (a pass), and the plain acknowledgement an
 *     older client sends;
 *   - the try leads to no check (`independentCheck` is the literal null). A
 *     later fresh check is another step of another lesson, with its own
 *     eligible objective and its own evidence rules. This turn never becomes
 *     one.
 *
 * Client-safe: zod and the learner-work/v1 schemas. Nothing here holds a key.
 */
import { z } from "zod";
import { stableStringify } from "./answer-receipt.js";
import {
  LEARNER_WORK_CONTRACT_VERSION,
  LEARNER_WORK_PART_KINDS,
  LEARNER_WORK_RESPONSE_MODES,
  learnerWorkPartSchema,
  type LearnerWork,
  type LearnerWorkPart,
  type LearnerWorkVerdictFacts,
} from "./learner-work.js";

export const STUDIO_PRACTICE_TURN_CONTRACT_VERSION = "studio-practice-turn/v1" as const;

/** The compiled wrapper's step ids. Stable across wrapper versions. */
export const STUDIO_PRACTICE_STEP_IDS = {
  ready: "sp-ready",
  checkin: "sp-checkin",
  model: "sp-model",
  together: "sp-together",
  try: "sp-try",
  show: "sp-show",
  reflect: "sp-reflect",
} as const;

/** What a wrapper step is. Set by the compiler only. */
export const PRACTICE_TURN_ROLES = [
  /** The learner's own try. It can take work. */
  "independent_try",
  /** "How did it go?": the learner's word for it. Never a check. */
  "self_rating",
  /** "What would help most next time?": a preference. Never a check. */
  "exit_preference",
] as const;
export type PracticeTurnRole = (typeof PRACTICE_TURN_ROLES)[number];

/** What the independent try can receive. */
export const PRACTICE_TURN_WORK_FORMS = [
  /** The learner's own draft: an edit of the starter, or work held by reference (ink, voice, a photo of paper work). */
  "draft",
  /** A short explanation in the learner's words. */
  "explanation",
  /** A directed action: placements or selections on a surface (a symbol or AAC board included). */
  "action",
  /** An adult's observation of the try. */
  "observation",
] as const;
export type PracticeTurnWorkForm = (typeof PRACTICE_TURN_WORK_FORMS)[number];

/** The two explicit ways out of the try that need no work on the screen. */
export const PRACTICE_TURN_ACTIONS = ["practiced_offscreen", "defer"] as const;
export type PracticeTurnAction = (typeof PRACTICE_TURN_ACTIONS)[number];

/** The adult observation ladder: the four shared levels, plus a declined observation. */
export const PRACTICE_OBSERVATION_LEVELS = ["independent", "prompted", "partner_assisted", "not_observed", "declined"] as const;
export type PracticeObservationLevel = (typeof PRACTICE_OBSERVATION_LEVELS)[number];

const OBSERVED_LEVELS: readonly PracticeObservationLevel[] = ["independent", "prompted", "partner_assisted"];

const surfaceId = z.string().min(1).max(160).regex(/^[A-Za-z0-9_.:~-]+$/);

/** How the independent try takes work. Everything a client needs to mount a work surface on it. */
export const practiceTurnWorkSchema = z
  .object({
    /** The contract the work is saved and submitted in. There is no other. */
    contractVersion: z.literal(LEARNER_WORK_CONTRACT_VERSION),
    /** The surface the learner's own placements and selections are made on. */
    surfaceId,
    forms: z.array(z.enum(PRACTICE_TURN_WORK_FORMS)).min(1),
    partKinds: z.array(z.enum(LEARNER_WORK_PART_KINDS)).min(1),
    /** Every response mode is taken: typed, tapped, AAC, switch, partner-entered, drawn, spoken. */
    modes: z.array(z.enum(LEARNER_WORK_RESPONSE_MODES)).min(1),
    /** Every control is a button or a field. */
    keyboardOperable: z.literal(true),
    /** What the work surface opens with. Never an answer, and never the learner's work while unchanged. */
    starter: z.object({ contractVersion: z.literal(LEARNER_WORK_CONTRACT_VERSION), parts: z.array(learnerWorkPartSchema).max(4) }).strict(),
    /**
     * The explicit ways out. A learner takes one with a `selection` part on
     * `surfaceId` holding the option's id (a pass may also be sent as the
     * envelope's `skipped` disposition).
     */
    actions: z
      .object({
        surfaceId,
        options: z.array(z.object({ id: z.enum(PRACTICE_TURN_ACTIONS), label: z.string().min(1).max(80) }).strict()).min(2).max(4),
      })
      .strict(),
    /**
     * An adult's observation: a `selection` part on `surfaceId` holding one
     * level. Accepted only in an envelope an adult submits.
     */
    observation: z.object({ surfaceId, levels: z.array(z.enum(PRACTICE_OBSERVATION_LEVELS)).min(1), observer: z.literal("adult") }).strict(),
    /** The try may always be passed. */
    skip: z.literal(true),
  })
  .strict();
export type PracticeTurnWork = z.infer<typeof practiceTurnWorkSchema>;

/** `step.practiceTurn`: set by the studio-practice compiler only. */
export const studioPracticeTurnSchema = z
  .object({
    contractVersion: z.literal(STUDIO_PRACTICE_TURN_CONTRACT_VERSION),
    role: z.enum(PRACTICE_TURN_ROLES),
    /** The ceiling of anything recorded on this step. There is no other value. */
    evidence: z.literal("practice"),
    /** The independent try only: how it takes work. */
    work: practiceTurnWorkSchema.optional(),
    /** No check follows from this step. A fresh check has its own objective and evidence rules. */
    independentCheck: z.null(),
  })
  .strict()
  .superRefine((turn, ctx) => {
    if ((turn.role === "independent_try") !== (turn.work !== undefined)) {
      ctx.addIssue({ code: "custom", path: ["work"], message: "work is given on the independent try, and only on it" });
    }
  });
export type StudioPracticeTurn = z.infer<typeof studioPracticeTurnSchema>;

/* ------------------------------ Learner copy ------------------------------ */

/** The one sentence starter the work surface opens with. */
export const STUDIO_PRACTICE_TURN_STARTER = { id: "my-try", text: "I tried it by" } as const;

/** The labels of the two explicit ways out. */
export const STUDIO_PRACTICE_TURN_ACTION_LABELS: Readonly<Record<PracticeTurnAction, string>> = {
  practiced_offscreen: "I did it away from the screen",
  defer: "Not now",
};

/** What a runtime recorded for one wrapper step. A stable vocabulary, never free text. */
export const PRACTICE_TURN_STATUSES = [
  /** The learner's own work was received and is kept. Unassessed. */
  "work_received",
  /** Nothing beyond the served starter was sent. Not work; the learner stays on the step. */
  "starter_unchanged",
  /** "I did it away from the screen": an unverifiable self-report. It closes participation. */
  "practiced_offscreen",
  /** An explicit pass. */
  "deferred",
  /** An adult recorded what they saw. Supported practice at most. */
  "observed",
  /** An adult recorded that they did not see the try. Nothing closes; the learner stays on the step. */
  "not_observed",
  /** The observation was declined. Never a wrong answer; the learner stays on the step. */
  "observation_declined",
  /** A plain acknowledgement with no work (an older client). It closes participation. */
  "acknowledged",
  /** A self-rating was recorded as the learner's word. */
  "self_rating_recorded",
  /** The closing preference was recorded. */
  "preference_recorded",
] as const;
export type PracticeTurnStatus = (typeof PRACTICE_TURN_STATUSES)[number];

/** The stable `reasonCode` each outcome is stamped with. Every one names practice. */
export const PRACTICE_TURN_REASON_CODES: Readonly<Record<PracticeTurnStatus, string>> = {
  work_received: "practice_work_received",
  starter_unchanged: "practice_starter_unchanged",
  practiced_offscreen: "practice_offscreen_self_report",
  deferred: "practice_deferred",
  observed: "practice_adult_observation",
  not_observed: "practice_not_observed",
  observation_declined: "practice_observation_declined",
  acknowledged: "practice_acknowledged",
  self_rating_recorded: "practice_self_rating",
  preference_recorded: "practice_exit_preference",
};

/** Outcomes of the independent try (the ones that carry a cue). */
export type PracticeTryStatus = Exclude<PracticeTurnStatus, "self_rating_recorded" | "preference_recorded">;

export interface PracticeTurnCue {
  id: string;
  text: string;
}

/**
 * The one cue each outcome of the independent try is answered with. A cue
 * names one next thing the learner can do. It never says the work is right
 * or wrong: nothing here is checked.
 */
export const STUDIO_PRACTICE_TURN_CUES: Readonly<Record<PracticeTryStatus, PracticeTurnCue>> = {
  work_received: { id: "sp-cue.work-received", text: "Your try is saved. Look at it next to the example. Pick one part you want to keep." },
  starter_unchanged: { id: "sp-cue.starter-unchanged", text: "These are still the starting words. Add your own idea, or pick another way to finish." },
  practiced_offscreen: { id: "sp-cue.practiced-offscreen", text: "You tried it away from the screen. Next time, you can show one part of it here." },
  deferred: { id: "sp-cue.deferred", text: "You can come back to this try when you are ready." },
  observed: { id: "sp-cue.observed", text: "An adult shared what they saw. Next, say how the try went for you." },
  not_observed: { id: "sp-cue.not-observed", text: "Nothing was noted this time. You can show your try here, or do it away from the screen." },
  observation_declined: { id: "sp-cue.not-observed", text: "Nothing was noted this time. You can show your try here, or do it away from the screen." },
  acknowledged: { id: "sp-cue.acknowledged", text: "Next, say how your own try went." },
};

/**
 * Every learner-facing string this contract adds to the wrapper, in one
 * place: the starter, the two action labels and the cues. The wrapper's own
 * frame (`studioPracticeFrameCopy`) is unchanged by it.
 */
export function studioPracticeTurnCopy() {
  const cues = new Map<string, string>();
  for (const cue of Object.values(STUDIO_PRACTICE_TURN_CUES)) cues.set(cue.id, cue.text);
  return {
    contractVersion: STUDIO_PRACTICE_TURN_CONTRACT_VERSION,
    stepId: STUDIO_PRACTICE_STEP_IDS.try,
    starter: STUDIO_PRACTICE_TURN_STARTER.text,
    actions: PRACTICE_TURN_ACTIONS.map((id) => ({ id, label: STUDIO_PRACTICE_TURN_ACTION_LABELS[id] })),
    cues: [...cues.entries()].map(([id, text]) => ({ id, text })),
  };
}

/* ------------------------- What the compiler serves ------------------------ */

/** The `practiceTurn` block of the wrapper's independent try. */
export function independentTryTurn(stepId: string): StudioPracticeTurn {
  return {
    contractVersion: STUDIO_PRACTICE_TURN_CONTRACT_VERSION,
    role: "independent_try",
    evidence: "practice",
    work: {
      contractVersion: LEARNER_WORK_CONTRACT_VERSION,
      surfaceId: `${stepId}:work`,
      forms: [...PRACTICE_TURN_WORK_FORMS],
      partKinds: [...LEARNER_WORK_PART_KINDS],
      modes: [...LEARNER_WORK_RESPONSE_MODES],
      keyboardOperable: true,
      starter: { contractVersion: LEARNER_WORK_CONTRACT_VERSION, parts: [{ kind: "typed_step", id: STUDIO_PRACTICE_TURN_STARTER.id, text: STUDIO_PRACTICE_TURN_STARTER.text }] },
      actions: { surfaceId: `${stepId}:way-out`, options: PRACTICE_TURN_ACTIONS.map((id) => ({ id, label: STUDIO_PRACTICE_TURN_ACTION_LABELS[id] })) },
      observation: { surfaceId: `${stepId}:observation`, levels: [...PRACTICE_OBSERVATION_LEVELS], observer: "adult" },
      skip: true,
    },
    independentCheck: null,
  };
}

/** The `practiceTurn` block of a self-rating or of the closing preference. */
export function selfReportTurn(role: Exclude<PracticeTurnRole, "independent_try">): StudioPracticeTurn {
  return { contractVersion: STUDIO_PRACTICE_TURN_CONTRACT_VERSION, role, evidence: "practice", independentCheck: null };
}

/* ------------------------- What the learner sent -------------------------- */

const normalized = (text: string): string => text.trim().replace(/\s+/g, " ").toLowerCase();

/** The parts of an envelope that are the learner's own: not the served starter, not a way out, not an observation. */
export function practiceTurnOwnParts(work: Pick<LearnerWork, "parts"> | null | undefined, turnWork: PracticeTurnWork): LearnerWorkPart[] {
  // C17: an envelope that holds an `observation` part (learner-work/v1) is an
  // observer's record, its note included. None of it is the learner's own work.
  if ((work?.parts ?? []).some((part) => part.kind === "observation")) return [];
  const reserved = new Set([turnWork.actions.surfaceId, turnWork.observation.surfaceId]);
  const starterTexts = new Set<string>();
  const starterById = new Map<string, string>();
  for (const part of turnWork.starter.parts) {
    if (part.kind === "typed_step" || part.kind === "edit") starterTexts.add(normalized(part.text));
    starterById.set(part.id, stableStringify(part));
  }
  return (work?.parts ?? []).filter((part) => {
    if (part.kind === "capture_denied") return false;
    if (part.kind === "typed_step" || part.kind === "edit") {
      const text = normalized(part.text);
      return text.length > 0 && !starterTexts.has(text);
    }
    if (part.kind === "selection") return !reserved.has(part.surfaceId) && part.ids.length > 0 && starterById.get(part.id) !== stableStringify(part);
    if (part.kind === "placement") return !reserved.has(part.surfaceId) && part.operations.length > 0 && starterById.get(part.id) !== stableStringify(part);
    // An artifact reference, and any part kind added to learner-work/v1 later: something the learner made.
    return starterById.get(part.id) !== stableStringify(part);
  });
}

function formOf(parts: readonly LearnerWorkPart[]): Exclude<PracticeTurnWorkForm, "observation"> {
  if (parts.some((part) => part.kind === "artifact" || part.kind === "edit")) return "draft";
  if (parts.some((part) => part.kind === "typed_step")) return "explanation";
  return "action";
}

const selectedOn = (work: Pick<LearnerWork, "parts">, surface: string): string[] =>
  work.parts.flatMap((part) => (part.kind === "selection" && part.surfaceId === surface ? part.ids : []));

/**
 * Every observation level an envelope records: a selection on the try's
 * observation surface, or (C17) an `observation` part, the form an
 * `aivo.studio-response.v1` observe response is saved in. Both are an
 * observer's record and both are read by the same rules.
 */
export function practiceTurnObservedLevels(work: Pick<LearnerWork, "parts">, turnWork: PracticeTurnWork): string[] {
  return [...selectedOn(work, turnWork.observation.surfaceId), ...work.parts.flatMap((part) => (part.kind === "observation" ? [part.status] : []))];
}

export interface PracticeTurnInput {
  turn: StudioPracticeTurn;
  /** The learner-work/v1 envelope THIS attempt submits, when it carries one. */
  submitted: LearnerWork | null | undefined;
  /** The step's saved work an attempt without an envelope settles (a draft saved before the answer). */
  saved?: LearnerWork | null;
  /** Who the runtime authenticated as the sender. Never a client claim. */
  submittedBy: "learner" | "adult";
}

/** A submission that cannot be recorded as sent. Nothing is saved. */
export interface PracticeTurnRefusal {
  refused: true;
  status: 403 | 409;
  /** `practice_observation_requires_adult` | `practice_observation_invalid`. */
  error: string;
}

export interface PracticeTurnReading {
  refused?: false;
  role: PracticeTurnRole;
  status: PracticeTurnStatus;
  /** False for `starter_unchanged`, `not_observed` and `observation_declined`: the learner stays on the step. */
  advance: boolean;
  /** What kind of work was received; null when none was. */
  form: PracticeTurnWorkForm | null;
  observation: PracticeObservationLevel | null;
  /** True when the envelope this attempt carried (or the saved one it settles) is kept and handed back. */
  workKept: boolean;
}

/**
 * Read what was sent on a step of the practice wrapper. Pure, and shared so
 * every runtime reads a submission the same way. It never grades: there is
 * nothing to grade against. In order, on the independent try:
 *   1. no envelope at all is the acknowledgement an older client sends. It
 *      closes participation, and work saved earlier on the step is kept
 *      (an observation is never read from a saved draft);
 *   2. the envelope's `skipped` disposition is a pass, whatever else rides
 *      with it;
 *   3. an observation is read only from an adult's own submission. From a
 *      learner it is refused, so a learner cannot record what an adult saw.
 *      A level on the ladder that says the try was seen is an observation.
 *      It is read from a selection on the observation surface or from an
 *      `observation` part, alike;
 *   4. anything the learner made beyond the served starter is their work;
 *   5. the explicit ways out: "Not now" is a pass, and "I did it away from
 *      the screen" is a self-report that closes participation;
 *   6. an adult's record that the try was not seen, or that the observation
 *      was declined, closes nothing: the learner stays on the step;
 *   7. an envelope with nothing of the learner's in it (the unchanged
 *      starter, or nothing at all) is not work. The learner stays on the
 *      step.
 */
export function readPracticeTurnSubmission(input: PracticeTurnInput): PracticeTurnReading | PracticeTurnRefusal {
  const { turn } = input;
  const done = (status: PracticeTurnStatus, extra: Partial<PracticeTurnReading> = {}): PracticeTurnReading => ({
    role: turn.role,
    status,
    advance: status !== "starter_unchanged" && status !== "not_observed" && status !== "observation_declined",
    form: null,
    observation: null,
    workKept: false,
    ...extra,
  });
  if (turn.role === "self_rating") return done("self_rating_recorded");
  if (turn.role === "exit_preference") return done("preference_recorded");
  const turnWork = turn.work;
  if (!turnWork) return done("acknowledged");

  const submitted = input.submitted ?? null;
  if (!submitted) {
    const savedOwn = practiceTurnOwnParts(input.saved ?? null, turnWork);
    return savedOwn.length > 0 ? done("work_received", { form: formOf(savedOwn), workKept: true }) : done("acknowledged");
  }
  if (submitted.disposition === "skipped") return done("deferred");

  const observed = practiceTurnObservedLevels(submitted, turnWork);
  let level: PracticeObservationLevel | null = null;
  if (observed.length > 0) {
    if (input.submittedBy !== "adult") return { refused: true, status: 403, error: "practice_observation_requires_adult" };
    const only = observed.length === 1 ? (observed[0] as PracticeObservationLevel) : null;
    if (!only || !turnWork.observation.levels.includes(only)) return { refused: true, status: 409, error: "practice_observation_invalid" };
    level = only;
  }
  const own = practiceTurnOwnParts(submitted, turnWork);
  if (level && OBSERVED_LEVELS.includes(level)) return done("observed", { form: "observation", observation: level, workKept: true });
  if (own.length > 0) return done("work_received", { form: formOf(own), observation: level, workKept: true });

  const ways = selectedOn(submitted, turnWork.actions.surfaceId);
  if (ways.includes("defer")) return done("deferred");
  if (ways.includes("practiced_offscreen")) return done("practiced_offscreen");
  if (level === "not_observed") return done("not_observed", { observation: level });
  if (level === "declined") return done("observation_declined", { observation: level });
  return done("starter_unchanged");
}

/* ------------------------------- The verdict ------------------------------ */

/**
 * The two receipt dispositions a practice step can have: `practice` (never
 * counts) and `observed` (an adult's observation; supported at most). It is
 * never `pending_review` and never `independent`.
 */
export type PracticeTurnDisposition = "practice" | "observed";

/**
 * `AnswerResponse.practiceTurn`: what a wrapper step's submission was
 * recorded as, the learner's work handed back, and one cue. Codes,
 * identifiers and reviewed copy; the only learner content is the learner's
 * own work in `returnedWork.value`.
 */
export interface PracticeTurnVerdict {
  contractVersion: typeof STUDIO_PRACTICE_TURN_CONTRACT_VERSION;
  role: PracticeTurnRole;
  status: PracticeTurnStatus;
  disposition: PracticeTurnDisposition;
  /** Always "practice". */
  evidence: "practice";
  /** Always false: nothing on a practice step is checked against a key. */
  checked: false;
  /** Always false. */
  countsTowardMastery: false;
  form: PracticeTurnWorkForm | null;
  observation: PracticeObservationLevel | null;
  /** The independent try: exactly one cue. Null on a self-rating and on the closing preference. */
  feedbackCue: PracticeTurnCue | null;
  /**
   * The independent try: the work that was kept, handed back. `value` is the
   * envelope as it is saved; a stored verdict keeps only the revision and the
   * digest, and a runtime fills `value` from the attempt it belongs to. Null
   * when nothing was kept as work.
   */
  returnedWork: { revision: number; workDigest: string | null; value?: LearnerWork } | null;
  /** Always null. A fresh check is another step with its own objective and evidence rules. */
  independentCheck: null;
}

export function practiceTurnVerdict(reading: PracticeTurnReading, kept: { revision: number; workDigest: string | null; value?: LearnerWork | null } | null): PracticeTurnVerdict {
  const onTry = reading.role === "independent_try";
  return {
    contractVersion: STUDIO_PRACTICE_TURN_CONTRACT_VERSION,
    role: reading.role,
    status: reading.status,
    disposition: reading.status === "observed" ? "observed" : "practice",
    evidence: "practice",
    checked: false,
    countsTowardMastery: false,
    form: reading.form,
    observation: reading.observation,
    feedbackCue: onTry ? STUDIO_PRACTICE_TURN_CUES[reading.status as PracticeTryStatus] : null,
    returnedWork:
      onTry && reading.workKept && kept ? { revision: kept.revision, workDigest: kept.workDigest, ...(kept.value ? { value: kept.value } : {}) } : null,
    independentCheck: null,
  };
}

/**
 * The verdict facts a practice step's receipt is classified from
 * (`classifyLearnerWork`). They can only narrow: an observation is
 * `supported` and never counts, a pass is `skipped`, everything else is
 * `unassessed`. `practiceOnly` is forced, whatever the session says.
 */
export function practiceTurnReceiptFacts(reading: PracticeTurnReading): Pick<LearnerWorkVerdictFacts, "result" | "masteryDelta" | "validity" | "reasonCode" | "countsTowardMastery" | "practiceOnly" | "practice"> & {
  skipReason?: string;
} {
  const reasonCode = PRACTICE_TURN_REASON_CODES[reading.status];
  const base = { masteryDelta: 0, countsTowardMastery: false, practiceOnly: true, practice: null, reasonCode } as const;
  if (reading.status === "observed") return { ...base, result: "support", validity: null };
  if (reading.status === "deferred") return { ...base, result: "accepted", validity: "unscored", skipReason: reasonCode };
  return { ...base, result: "accepted", validity: "unscored" };
}

/** The verdict-level stamp of a practice step: unscored, a practice reason, never toward mastery. */
export function practiceTurnStamp(reading: PracticeTurnReading): { validity: "unscored"; reasonCode: string; countsTowardMastery: false } {
  return { validity: "unscored", reasonCode: PRACTICE_TURN_REASON_CODES[reading.status], countsTowardMastery: false };
}
