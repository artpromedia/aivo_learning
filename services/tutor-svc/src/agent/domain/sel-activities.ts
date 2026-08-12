/**
 * All-Tutors Agentic Program — select_regulation_activity (tutor: harmony, SEL).
 *
 * Harmony's activity menu is the physical/reflective counterpart to the
 * reviewed SEL_PHRASE_BANK (sel-phrase-bank.ts) and carries the same
 * posture: every step is a reviewed, child-directed OFFER ("want to…",
 * "if you'd like…") — never an emotional diagnosis, never a "you feel X"
 * claim. The tool selects from this fixed menu; it composes no new
 * emotional language of its own.
 *
 * Two guardrails the code alone can't show:
 *   - No emotion inference: when the model names no `need`, the tool does
 *     NOT read one out of the observation (frustrationEvent etc.) — it
 *     offers a universally-safe regulation reset instead. Naming a feeling
 *     is the learner's (or the model's explicit) call, never this tool's.
 *   - No crisis handling: crisis/escalation language is detected by the
 *     deterministic safety layer upstream of the agent loop. This module
 *     deliberately contains no escalation content, and any `need` outside
 *     the reviewed enum is refused rather than approximated.
 *
 * Deterministic: bank order is the tie-break, so identical args + brain
 * always select the same activity. Unknown functioning level narrows the
 * menu to activities safe at EVERY level — the tool never guesses upward.
 */
import type { DomainToolContext } from "../tools.js";

type RegulationNeed =
  | "frustration"
  | "fatigue"
  | "overstimulation"
  | "disappointment"
  | "restlessness";

type ActivityKind = "regulation" | "reflection";

type FunctioningLevel =
  | "STANDARD"
  | "SUPPORTED"
  | "LOW_VERBAL"
  | "NON_VERBAL"
  | "PRE_SYMBOLIC";

const NEEDS: readonly RegulationNeed[] = [
  "frustration",
  "fatigue",
  "overstimulation",
  "disappointment",
  "restlessness",
];

const FUNCTIONING_LEVELS: readonly FunctioningLevel[] = [
  "STANDARD",
  "SUPPORTED",
  "LOW_VERBAL",
  "NON_VERBAL",
  "PRE_SYMBOLIC",
];

export const SELECT_REGULATION_ACTIVITY_SCHEMA: {
  description: string;
  parameters: Record<string, unknown>;
} = {
  description:
    "Select a short reviewed regulation or reflection activity from Harmony's fixed SEL menu, matched " +
    "to a named need, activity kind, time budget, and the learner's functioning level. Menu selection " +
    "only: crisis or escalation language is detected by the deterministic safety layer upstream — this " +
    "tool carries no escalation content and refuses any need outside its reviewed enum. When no need is " +
    "named it offers a universally-safe reset rather than inferring an emotion from the lesson.",
  parameters: {
    type: "object",
    properties: {
      need: {
        type: "string",
        enum: NEEDS as unknown as string[],
        description:
          "What the activity should help with. Omit to get a universally-safe regulation reset — the tool never infers an emotion.",
      },
      kind: {
        type: "string",
        enum: ["regulation", "reflection"],
        description: "regulation = body/breath reset; reflection = gentle noticing or naming.",
      },
      max_duration_sec: {
        type: "number",
        description: "Only offer activities that fit in this many seconds.",
      },
    },
    additionalProperties: false,
  },
};

export interface RegulationActivity {
  id: string;
  name: string;
  kind: ActivityKind;
  needs: readonly RegulationNeed[];
  durationSec: number;
  functioningLevels: readonly FunctioningLevel[];
  /** 2-4 reviewed, child-directed phrases: offers and body directions
   *  only — no emotional claims about the learner. */
  steps: readonly string[];
}

const ALL_LEVELS = FUNCTIONING_LEVELS;
const ALL_NEEDS = NEEDS;

/**
 * Reviewed activity bank. Array order IS selection priority (the
 * deterministic tie-break), so new entries append or consciously reorder.
 * Entries listing ALL_NEEDS are the "universal resets" offered when the
 * model names no need; entries listing ALL_LEVELS are the only ones
 * offered when the learner's functioning level is unknown.
 */
export const SEL_ACTIVITY_BANK: readonly RegulationActivity[] = [
  {
    id: "box-breathing",
    name: "Box Breathing",
    kind: "regulation",
    needs: ["frustration", "overstimulation", "restlessness"],
    durationSec: 60,
    functioningLevels: ALL_LEVELS,
    steps: [
      "Breathe in slowly while we count to four.",
      "Hold the air softly for four.",
      "Breathe out slowly for four.",
      "Want to go around the box three more times?",
    ],
  },
  {
    id: "finger-trace-breathing",
    name: "Finger-Trace Breathing",
    kind: "regulation",
    needs: ["frustration", "overstimulation", "fatigue"],
    durationSec: 60,
    functioningLevels: ALL_LEVELS,
    steps: [
      "Hold one hand out wide like a star.",
      "Trace up a finger as you breathe in.",
      "Trace down the other side as you breathe out.",
      "Keep going until you have traced the whole hand.",
    ],
  },
  {
    id: "grounding-5-4-3-2-1",
    name: "5-4-3-2-1 Grounding",
    kind: "regulation",
    needs: ["overstimulation", "frustration"],
    durationSec: 90,
    functioningLevels: ["STANDARD", "SUPPORTED"],
    steps: [
      "Find five things you can see.",
      "Find four things you can touch, and three sounds you can hear.",
      "Notice two things you can smell and one you could taste.",
      "Finish with one slow breath.",
    ],
  },
  {
    id: "hand-squeeze",
    name: "Hand Squeeze",
    kind: "regulation",
    needs: ["frustration", "restlessness", "overstimulation"],
    durationSec: 30,
    functioningLevels: ALL_LEVELS,
    steps: [
      "Squeeze your hands into gentle fists.",
      "Hold while we count to five.",
      "Open your hands slowly and let them rest.",
    ],
  },
  {
    id: "wall-push",
    name: "Wall Push",
    kind: "regulation",
    needs: ["restlessness", "frustration"],
    durationSec: 45,
    functioningLevels: ALL_LEVELS,
    steps: [
      "Stand up and put both hands flat on the wall.",
      "Push like you are trying to move it while we count to five.",
      "Rest your arms, then push one more time.",
    ],
  },
  {
    id: "chair-stretch",
    name: "Chair Stretch",
    kind: "regulation",
    needs: ["fatigue", "restlessness"],
    durationSec: 45,
    functioningLevels: ALL_LEVELS,
    steps: [
      "Sit tall and reach both arms up high.",
      "Lean gently to one side, then the other.",
      "Let your arms float back down.",
    ],
  },
  {
    id: "water-break",
    name: "Water Break",
    kind: "regulation",
    needs: ALL_NEEDS,
    durationSec: 60,
    functioningLevels: ALL_LEVELS,
    steps: [
      "Time for a sip of water, if you'd like one.",
      "Take slow sips — there is no rush.",
      "Come back whenever you are ready.",
    ],
  },
  {
    id: "shoulder-rolls",
    name: "Shoulder Rolls",
    kind: "regulation",
    needs: ALL_NEEDS,
    durationSec: 30,
    functioningLevels: ALL_LEVELS,
    steps: [
      "Lift your shoulders up toward your ears.",
      "Roll them back slowly three times.",
      "Let them drop and rest.",
    ],
  },
  {
    id: "countdown-reset",
    name: "Count-Down Reset",
    kind: "regulation",
    needs: ["frustration", "restlessness"],
    durationSec: 30,
    functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
    steps: [
      "Let's count down slowly from ten together.",
      "Make each number a little softer.",
      "At one, take a slow breath.",
    ],
  },
  {
    id: "quiet-count",
    name: "Quiet Count",
    kind: "regulation",
    needs: ["overstimulation", "restlessness"],
    durationSec: 45,
    functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
    steps: [
      "Let's be still and quiet together for a moment.",
      "Count ten slow breaths in your head.",
      "Wiggle your fingers when you finish.",
    ],
  },
  {
    id: "shake-it-out",
    name: "Shake It Out",
    kind: "regulation",
    needs: ["restlessness", "fatigue"],
    durationSec: 30,
    functioningLevels: ALL_LEVELS,
    steps: [
      "Stand up if you can.",
      "Shake your hands, then arms, then your whole body.",
      "Freeze like a statue, then settle back in.",
    ],
  },
  {
    id: "feelings-check-in-card",
    name: "Feelings Check-In Card",
    kind: "reflection",
    needs: ALL_NEEDS,
    durationSec: 60,
    functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
    steps: [
      "Look at the feelings cards.",
      "Point to any card that fits right now, if you want to.",
      "Any pick is okay — thanks for checking in.",
    ],
  },
  {
    id: "draw-your-feeling",
    name: "Draw Your Feeling",
    kind: "reflection",
    needs: ["disappointment", "frustration", "overstimulation"],
    durationSec: 120,
    functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
    steps: [
      "Get some paper or the drawing pad.",
      "Draw shapes or colors that match this moment.",
      "You can show me, or keep it just for you.",
    ],
  },
  {
    id: "gratitude-pair",
    name: "Gratitude Pair",
    kind: "reflection",
    needs: ["disappointment", "fatigue"],
    durationSec: 60,
    functioningLevels: ["STANDARD", "SUPPORTED"],
    steps: [
      "Think of two things that went okay today.",
      "Tiny things count — a snack, a song, anything.",
      "Want to share one of them with me?",
    ],
  },
  {
    id: "proud-moment",
    name: "Proud Moment",
    kind: "reflection",
    needs: ["disappointment", "frustration"],
    durationSec: 60,
    functioningLevels: ["STANDARD", "SUPPORTED"],
    steps: [
      "Think of one thing you tried hard at today.",
      "Trying counts, even when it is tricky.",
      "Want to tell me about it?",
    ],
  },
];

const clip = (v: unknown, max = 200): string => String(v ?? "").slice(0, max);

/** Unknown or unrecognised level resolves to null — the caller then only
 *  offers activities safe at EVERY level, never a guessed one. */
function functioningLevelOf(brain: Record<string, unknown> | undefined): FunctioningLevel | null {
  const profile = brain?.functioning_level_profile;
  if (profile === null || typeof profile !== "object" || Array.isArray(profile)) return null;
  const level = (profile as Record<string, unknown>).level;
  if (typeof level !== "string") return null;
  const upper = level.toUpperCase();
  return (FUNCTIONING_LEVELS as readonly string[]).includes(upper)
    ? (upper as FunctioningLevel)
    : null;
}

const coversAllLevels = (a: RegulationActivity): boolean =>
  FUNCTIONING_LEVELS.every((l) => a.functioningLevels.includes(l));

const coversAllNeeds = (a: RegulationActivity): boolean =>
  NEEDS.every((n) => a.needs.includes(n));

export function selectRegulationActivity(
  args: Record<string, unknown>,
  ctx: DomainToolContext,
): Record<string, unknown> {
  const needArg = args.need;
  if (
    needArg !== undefined &&
    (typeof needArg !== "string" || !(NEEDS as readonly string[]).includes(needArg))
  ) {
    // Anything outside the reviewed enum — including anything that smells
    // like a crisis flag — is refused, not approximated. Escalation is the
    // upstream deterministic safety layer's job, never this menu's.
    return {
      error:
        "unsupported need — regulation menu only; safety concerns are handled by the deterministic safety layer",
    };
  }
  const kindArg = args.kind;
  if (kindArg !== undefined && kindArg !== "regulation" && kindArg !== "reflection") {
    return { error: 'kind must be "regulation" or "reflection"' };
  }
  const maxArg = args.max_duration_sec;
  if (
    maxArg !== undefined &&
    (typeof maxArg !== "number" || !Number.isFinite(maxArg) || maxArg <= 0)
  ) {
    return { error: "max_duration_sec must be a positive number of seconds" };
  }

  const need = needArg as RegulationNeed | undefined;
  // No need named → no emotion inference from the observation. Default to
  // the universal regulation resets unless the model asked for reflection.
  const kind =
    (kindArg as ActivityKind | undefined) ?? (need === undefined ? "regulation" : undefined);
  const level = functioningLevelOf(ctx.brain);

  const candidates = SEL_ACTIVITY_BANK.filter((a) => {
    if (level ? !a.functioningLevels.includes(level) : !coversAllLevels(a)) return false;
    if (kind !== undefined && a.kind !== kind) return false;
    if (need !== undefined ? !a.needs.includes(need) : !coversAllNeeds(a)) return false;
    if (maxArg !== undefined && a.durationSec > (maxArg as number)) return false;
    return true;
  });

  if (candidates.length === 0) {
    return {
      error:
        "no reviewed activity fits those filters at this learner's functioning level — raise max_duration_sec, change kind, or omit need for a universal reset",
    };
  }

  const [chosen, ...rest] = candidates;
  return {
    activity: {
      id: chosen.id,
      name: clip(chosen.name, 60),
      kind: chosen.kind,
      duration_sec: chosen.durationSec,
      steps: chosen.steps.map((s) => clip(s, 200)),
    },
    alternatives: rest.slice(0, 2).map((a) => ({ id: a.id, name: clip(a.name, 60) })),
  };
}
