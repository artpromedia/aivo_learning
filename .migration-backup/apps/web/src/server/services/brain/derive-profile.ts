/**
 * Derive a BrainProfile from what we actually know about a learner: their saved
 * parent-assessment answers and (when present) their brain_states row. This is
 * what lets the onboarding Brain Review render a real, learner-specific profile
 * for a brand-new web-DB learner — instead of erroring because an external
 * service hasn't built a brain yet. brain_states (seeded/AI-built) takes
 * precedence where it has data; the assessment fills the rest.
 *
 * Pure + side-effect free so it unit-tests without a DB.
 */
import type { BrainProfile, MasteryLevel } from "@/lib/contracts/types";

type Answers = Record<string, unknown>;

export interface BrainStateInput {
  functioningLevel?: string;
  masteryLevels?: Record<string, unknown>;
  accommodations?: unknown;
  activeTutors?: unknown;
  sensoryProfile?: { pattern?: string; sensitivities?: string[] } | null;
  approvalStatus?: string;
}

const LABELS: Record<string, string> = {
  // sensory sensitivities
  loudNoises: "Loud noises", brightLights: "Bright lights", crowds: "Crowded spaces",
  textures: "Certain textures", smells: "Strong smells", touch: "Unexpected touch",
  // energy supports
  movementBreaks: "Movement breaks", quietSpace: "Quiet space", shortTasks: "Short tasks",
  visualTimer: "Visual timer", fidgetToy: "Fidget tool", rewards: "Earning rewards",
  // interests
  booksStories: "Books & stories", building: "Building", artDrawing: "Art & drawing",
  music: "Music", space: "Space", sports: "Sports",
  // focus subjects
  math: "Math", reading: "Reading", writing: "Writing", science: "Science",
  social: "Social skills", coding: "Coding",
  // goals
  readingConfidence: "Reading confidence", stayingFocused: "Staying focused",
  enjoyingMath: "Enjoying math", writingSpelling: "Writing & spelling",
  makingFriends: "Making friends", independence: "Independence",
};
const label = (id: string): string => LABELS[id] ?? id;

const TUTOR_FOR_SUBJECT: Record<string, string> = {
  math: "Nova", reading: "Sage", writing: "Sage", science: "Spark", social: "Harmony", coding: "Pixel",
};

const COMFORT_MAP: Record<string, MasteryLevel> = {
  new: "new", buildingLevel: "building", ongrade: "on_grade", loves: "advanced",
};

function arr(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
}

/** Map a 0..1 mastery score to the BrainProfile comfort band. */
function bandFromScore(score: number): MasteryLevel {
  if (score < 0.4) return "new";
  if (score < 0.7) return "building";
  if (score < 0.9) return "on_grade";
  return "advanced";
}

function subjectAvg(levels: Record<string, unknown> | undefined, subject: string): number | null {
  const v = levels?.[subject];
  if (typeof v === "number") return v;
  if (v && typeof v === "object") {
    const nums = Object.values(v).filter((n): n is number => typeof n === "number");
    if (nums.length) return nums.reduce((a, b) => a + b, 0) / nums.length;
  }
  return null;
}

export function deriveBrainProfile(
  learnerId: string,
  opts: { answers?: Answers; brainState?: BrainStateInput | null },
): BrainProfile {
  const a = opts.answers ?? {};
  const bs = opts.brainState ?? null;

  const sensoryIds = arr(a["sensory.sensory"]);
  const energyIds = arr(a["energy.focus"]);
  const interestIds = arr(a["interests.interests"]);
  const focusIds = arr(a["focus.subjects"]);
  const goalIds = arr(a["goals.goals"]);

  // Sensory — prefer a stored profile, else derive from the assessment.
  const sensitivities = bs?.sensoryProfile?.sensitivities?.length
    ? bs.sensoryProfile.sensitivities
    : sensoryIds.map(label);
  const pattern =
    bs?.sensoryProfile?.pattern ??
    (sensitivities.length >= 4 ? "Highly sensitive"
      : sensitivities.length >= 2 ? "Sensitive"
      : sensitivities.length === 1 ? "Mild" : "Balanced");

  // Attention — from the energy section.
  const movementHelps = energyIds.includes("movementBreaks");
  const breakStyle = movementHelps ? "Movement break" : energyIds.includes("quietSpace") ? "Quiet break" : "Short break";
  const focusWindowMin = energyIds.includes("shortTasks") ? 10 : 20;

  // Comfort — prefer brain_states mastery, else the parent's self-report.
  const readingScore = subjectAvg(bs?.masteryLevels, "ela") ?? subjectAvg(bs?.masteryLevels, "reading");
  const mathScore = subjectAvg(bs?.masteryLevels, "math");
  const comfort = {
    reading: readingScore != null ? bandFromScore(readingScore) : COMFORT_MAP[String(a["comfort.reading_comfort"])] ?? "building",
    math: mathScore != null ? bandFromScore(mathScore) : COMFORT_MAP[String(a["comfort.math_comfort"])] ?? "building",
  };

  const supportsFromAssessment = energyIds.map(label);
  const supports = arr(bs?.accommodations).length ? arr(bs?.accommodations) : supportsFromAssessment;

  const modalities = Array.from(new Set([
    "Visual",
    ...(interestIds.some((i) => ["building", "artDrawing", "sports"].includes(i)) ? ["Hands-on"] : []),
    ...(interestIds.includes("music") ? ["Auditory"] : []),
    ...(interestIds.includes("booksStories") ? ["Reading"] : []),
  ]));

  const status: BrainProfile["status"] =
    bs?.approvalStatus === "approved" ? "approved"
    : bs?.approvalStatus === "pending_parent_review" ? "pending_review"
    : bs ? "pending_review" : "pending_review";

  const tutorPersona = arr(bs?.activeTutors)[0] ?? TUTOR_FOR_SUBJECT[focusIds[0] ?? ""] ?? "Nova";

  return {
    learnerId,
    tutorPersona,
    sensory: { pattern, sensitivities },
    attention: { focusWindowMin, breakStyle, movementHelps },
    comfort,
    modalities,
    supports,
    motivators: interestIds.map(label),
    superpowers: interestIds.map(label),
    supportAreas: goalIds.length ? goalIds.map(label) : focusIds.map(label),
    status,
    // M04: what actually rests on reported evidence for THIS learner. The
    // attention/pacing numbers and the tutor persona above fall back to
    // engine defaults when the matching answers are absent — surfaces must
    // render those defaults as labeled suggestions or not-assessed states,
    // never as individualized findings.
    evidence: {
      sensoryReported: Boolean(bs?.sensoryProfile?.sensitivities?.length) || sensoryIds.length > 0,
      energyReported: energyIds.length > 0,
      interestsReported: interestIds.length > 0 || focusIds.length > 0,
      guideChosen: arr(bs?.activeTutors).length > 0 || Boolean(TUTOR_FOR_SUBJECT[focusIds[0] ?? ""]),
    },
  };
}
