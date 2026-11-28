/**
 * Derive a BrainProfile from a learner's parent_assessments.responses bag and
 * (when present) their brain_states row — the canonical port of the web BFF's
 * derive-profile so onboarding Brain Review renders a real profile for a
 * brand-new learner before an AI brain exists. brain_states wins where it has
 * data; the assessment fills the rest. Pure + side-effect free.
 */
type MasteryLevel = "new" | "building" | "on_grade" | "advanced";
type Answers = Record<string, unknown>;

export interface BrainStateInput {
  masteryLevels?: Record<string, unknown> | null;
  activeAccommodations?: unknown;
  activeTutors?: unknown;
  sensoryProfile?: { pattern?: string; sensitivities?: string[] } | null;
  approvalStatus?: string | null;
  /** brain-svc's computed visual_identity (J4: the brain's look comes from the child's data). */
  visualIdentity?: unknown;
}

export interface BrainVisualIdentity {
  primaryHue: string;
  secondaryHues: string[];
  pulseRate: number | null;
}

export interface DerivedBrainProfile {
  learnerId: string;
  tutorPersona: string;
  sensory: { pattern: string; sensitivities: string[] };
  attention: { focusWindowMin: number; breakStyle: string; movementHelps: boolean };
  comfort: { reading: MasteryLevel; math: MasteryLevel };
  modalities: string[];
  supports: string[];
  motivators: string[];
  superpowers: string[];
  supportAreas: string[];
  status: "draft" | "pending_review" | "approved";
  visualIdentity?: BrainVisualIdentity;
}

const HEX = /^#[0-9a-f]{6}$/i;

function visualIdentityOf(raw: unknown): BrainVisualIdentity | null {
  if (!raw || typeof raw !== "object") return null;
  const v = raw as Record<string, unknown>;
  if (typeof v.primaryHue !== "string" || !HEX.test(v.primaryHue)) return null;
  const secondaryHues = Array.isArray(v.secondaryHues)
    ? v.secondaryHues.filter((h): h is string => typeof h === "string" && HEX.test(h)).slice(0, 3)
    : [];
  const pulseRate =
    typeof v.pulseRate === "number" && Number.isFinite(v.pulseRate) && v.pulseRate > 0 ? v.pulseRate : null;
  return { primaryHue: v.primaryHue, secondaryHues, pulseRate };
}

const LABELS: Record<string, string> = {
  loudNoises: "Loud noises", brightLights: "Bright lights", crowds: "Crowded spaces",
  textures: "Certain textures", smells: "Strong smells", touch: "Unexpected touch",
  movementBreaks: "Movement breaks", quietSpace: "Quiet space", shortTasks: "Short tasks",
  visualTimer: "Visual timer", fidgetToy: "Fidget tool", rewards: "Earning rewards",
  booksStories: "Books & stories", building: "Building", artDrawing: "Art & drawing",
  music: "Music", space: "Space", sports: "Sports",
  math: "Math", reading: "Reading", writing: "Writing", science: "Science",
  social: "Social skills", coding: "Coding",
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
function bandFromScore(score: number): MasteryLevel {
  if (score < 0.4) return "new";
  if (score < 0.7) return "building";
  if (score < 0.9) return "on_grade";
  return "advanced";
}
function subjectAvg(levels: Record<string, unknown> | undefined | null, subject: string): number | null {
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
): DerivedBrainProfile {
  const a = opts.answers ?? {};
  const bs = opts.brainState ?? null;

  const sensoryIds = arr(a["sensory.sensory"]);
  const energyIds = arr(a["energy.focus"]);
  const interestIds = arr(a["interests.interests"]);
  const focusIds = arr(a["focus.subjects"]);
  const goalIds = arr(a["goals.goals"]);

  const sensitivities = bs?.sensoryProfile?.sensitivities?.length
    ? bs.sensoryProfile.sensitivities
    : sensoryIds.map(label);
  const pattern =
    bs?.sensoryProfile?.pattern ??
    (sensitivities.length >= 4 ? "Highly sensitive"
      : sensitivities.length >= 2 ? "Sensitive"
      : sensitivities.length === 1 ? "Mild" : "Balanced");

  const movementHelps = energyIds.includes("movementBreaks");
  const breakStyle = movementHelps ? "Movement break" : energyIds.includes("quietSpace") ? "Quiet break" : "Short break";
  const focusWindowMin = energyIds.includes("shortTasks") ? 10 : 20;

  const readingScore = subjectAvg(bs?.masteryLevels, "ela") ?? subjectAvg(bs?.masteryLevels, "reading");
  const mathScore = subjectAvg(bs?.masteryLevels, "math");
  const comfort = {
    reading: readingScore != null ? bandFromScore(readingScore) : COMFORT_MAP[String(a["comfort.reading_comfort"])] ?? "building",
    math: mathScore != null ? bandFromScore(mathScore) : COMFORT_MAP[String(a["comfort.math_comfort"])] ?? "building",
  };

  const supportsFromAssessment = energyIds.map(label);
  const supports = arr(bs?.activeAccommodations).length ? arr(bs?.activeAccommodations) : supportsFromAssessment;

  const modalities = Array.from(new Set([
    "Visual",
    ...(interestIds.some((i) => ["building", "artDrawing", "sports"].includes(i)) ? ["Hands-on"] : []),
    ...(interestIds.includes("music") ? ["Auditory"] : []),
    ...(interestIds.includes("booksStories") ? ["Reading"] : []),
  ]));

  const status: DerivedBrainProfile["status"] =
    bs?.approvalStatus === "approved" ? "approved" : "pending_review";
  const tutorPersona = arr(bs?.activeTutors)[0] ?? TUTOR_FOR_SUBJECT[focusIds[0] ?? ""] ?? "Nova";

  const visualIdentity = visualIdentityOf(bs?.visualIdentity);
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
    ...(visualIdentity ? { visualIdentity } : {}),
  };
}
