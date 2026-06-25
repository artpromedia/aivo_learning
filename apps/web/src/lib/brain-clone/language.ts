/**
 * Brain Clone — parent-facing language + truthfulness guards (prompt §1, §18).
 *
 * "Brain Clone" is an AIVO product metaphor. The surrounding copy MUST make the educational meaning
 * clear and must never imply medical brain imaging, biological replication, consciousness transfer,
 * diagnosis, clinical certainty, genetic/neurological profiling, or permanent conclusions.
 *
 * This module is the single source of truth for that copy AND ships machine-checkable guards so tests
 * can prove every string we render is compliant. Other surfaces (mobile, emails) can import the same
 * guard to validate their own copy.
 */

import type { WatchMode } from "./types";

/** The disclosure shown near the beginning of the experience (prompt §1). */
export const DISCLOSURE =
  "This is an AIVO learning profile—not a medical or neurological model. " +
  "You can review and correct what AIVO has learned before it is used.";

/** The privacy assurance (prompt §14). Only render where backend authorization actually enforces it. */
export const PRIVACY_NOTE =
  "This learning profile is visible only to your family and the care-team members you authorize.";

/** "This profile can change" reassurance for the post-clone summary (prompt §10). */
export const PROFILE_CAN_CHANGE =
  "This profile can change. AIVO updates its recommendations as it sees more of how your learner " +
  "learns, and any significant change is shown to you for review.";

/** Static, reusable parent-facing copy blocks (prompt §18). `{name}` is replaced with first name. */
export const COPY = {
  sourceBrainLabel: "AIVO Learning Brain",
  sourceBrainSub: "The teaching foundation shared by every AIVO tutor.",
  learnerBrainLabel: "{name}'s AIVO Learning Brain",
  learnerBrainSub:
    "A personalized version shaped by {name}'s strengths, starting points, communication, " +
    "interests, and supports.",
  transferTitle: "Personalizing the foundation",
  transferBody:
    "AIVO is copying its teaching framework into {name}'s learning model and adjusting it to fit the " +
    "evidence you provided.",
  completionTitle: "{name}'s learning brain is ready",
  completionBody:
    "Review what AIVO learned and how it will change lessons before approving it.",
} as const;

/**
 * Opening copy. In live mode the build is genuinely running; in replay mode the profile already
 * exists and we explain how it was built — never implying live computation (prompt §7).
 */
export function openingCopy(firstName: string, mode: WatchMode): { title: string; body: string } {
  const name = firstName.trim() || "your learner";
  if (mode === "replay") {
    return {
      title: `How AIVO built ${name}'s learning brain`,
      body:
        `Here's how AIVO used the assessments and support information you authorized to create a ` +
        `learning profile for ${name}. This is an educational model—not a copy of their biological brain.`,
    };
  }
  return {
    title: `Building ${name}'s AIVO learning brain`,
    body:
      `AIVO is using the assessments and support information you authorized to create a learning ` +
      `profile for ${name}. This is an educational model—not a copy of their biological brain.`,
  };
}

/** Replace `{name}` placeholders with the learner's first name (falls back to "your learner"). */
export function withName(template: string, firstName: string): string {
  return template.replace(/\{name\}/g, firstName.trim() || "your learner");
}

/* --------------------------------------------------------------------------------------------------
 * Truthfulness guard
 * ------------------------------------------------------------------------------------------------ */

/**
 * Phrases that imply medical/biological/diagnostic/permanent meaning. Matched case-insensitively as
 * whole-word/substring patterns. Kept conservative and specific to avoid false positives on benign
 * educational copy (e.g. "model" alone is fine; "biological brain" is not — unless explicitly negated).
 */
export const FORBIDDEN_PATTERNS: { id: string; pattern: RegExp }[] = [
  { id: "brain_imaging", pattern: /\b(brain (scan|imaging|mri|scanning)|neuroimaging)\b/i },
  { id: "biological_replication", pattern: /\b(biological brain|replicat\w* (their|your|the) brain|copy of (their|your|the) (child'?s )?brain)\b/i },
  { id: "consciousness_transfer", pattern: /\b(consciousness transfer|upload\w* (their|your) (mind|brain)|mind upload)\b/i },
  { id: "diagnosis", pattern: /\b(diagnos\w+|diagnosis)\b/i },
  { id: "clinical_certainty", pattern: /\b(clinically (certain|proven)|medical(ly)? certain|definitive(ly)? (proves?|shows?))\b/i },
  { id: "genetic_neuro_profiling", pattern: /\b(genetic profil\w+|neurological profil\w+|dna|genome)\b/i },
  { id: "permanent_conclusion", pattern: /\b(permanent(ly)?|unchangeable|forever defines?|locked in for life)\b/i },
  { id: "cloned_child_brain", pattern: /\b(cloned (your|their) (child'?s )?brain|thinks exactly like (your|their) child)\b/i },
];

/**
 * Stigmatizing terms forbidden in strengths-first copy (prompt §6 Stage 3). AIVO never labels a
 * learner deficient, low-functioning, below normal, failed, or incapable.
 */
export const STIGMATIZING_PATTERNS: { id: string; pattern: RegExp }[] = [
  { id: "deficient", pattern: /\bdeficien\w+\b/i },
  { id: "low_functioning", pattern: /\blow[ -]?functioning\b/i },
  { id: "below_normal", pattern: /\bbelow[ -]?normal\b/i },
  { id: "failed", pattern: /\b(failed|failure|failing)\b/i },
  { id: "incapable", pattern: /\b(incapable|can'?t learn|unable to learn)\b/i },
];

/**
 * Patterns that imply a fabricated model-computation percentage or that backend computation is still
 * occurring during an explanatory replay (prompt §7). e.g. "Processing… 45%".
 */
export const FABRICATED_PROGRESS_PATTERNS: { id: string; pattern: RegExp }[] = [
  { id: "processing_percent", pattern: /\b(processing|computing|analy(s|z)ing|building)\b[^.]{0,40}\b\d{1,3}\s?%/i },
  { id: "model_percent", pattern: /\b\d{1,3}\s?%\s*(complete|processed|computed|trained|analy(s|z)ed)\b/i },
];

export interface CopyCheck {
  ok: boolean;
  violations: { id: string; category: "forbidden" | "stigmatizing" | "fabricated_progress"; match: string }[];
}

/** Allow explicit negations like "not a copy of their biological brain" / "is not a diagnosis". */
function isNegated(text: string, index: number): boolean {
  const before = text.slice(Math.max(0, index - 28), index).toLowerCase();
  return /\b(not|never|isn'?t|aren'?t|no)\b[^.]*$/.test(before);
}

function scan(
  text: string,
  patterns: { id: string; pattern: RegExp }[],
  category: CopyCheck["violations"][number]["category"],
  allowNegated: boolean,
): CopyCheck["violations"] {
  const out: CopyCheck["violations"] = [];
  for (const { id, pattern } of patterns) {
    const m = pattern.exec(text);
    if (m && (!allowNegated || !isNegated(text, m.index))) {
      out.push({ id, category, match: m[0] });
    }
  }
  return out;
}

/**
 * Assert a parent-facing string is truthful and non-stigmatizing. Negated mentions (e.g. explaining
 * what AIVO is NOT) are permitted for the medical/biological family, since the disclosure copy must
 * be able to say "this is not a copy of their biological brain".
 */
export function checkCopy(text: string): CopyCheck {
  const violations = [
    ...scan(text, FORBIDDEN_PATTERNS, "forbidden", true),
    ...scan(text, STIGMATIZING_PATTERNS, "stigmatizing", false),
    ...scan(text, FABRICATED_PROGRESS_PATTERNS, "fabricated_progress", false),
  ];
  return { ok: violations.length === 0, violations };
}

/** Throwing variant for use in tests/build-time assertions. */
export function assertTruthfulCopy(text: string): void {
  const { ok, violations } = checkCopy(text);
  if (!ok) {
    throw new Error(
      `Untruthful Brain Clone copy: ${violations.map((v) => `${v.category}:${v.id}("${v.match}")`).join(", ")}`,
    );
  }
}

/** Every static copy string this module exports — used by tests to prove the whole catalog is clean. */
export function allStaticCopy(): string[] {
  const opening = [openingCopy("Sam", "live"), openingCopy("Sam", "replay")];
  return [
    DISCLOSURE,
    PRIVACY_NOTE,
    PROFILE_CAN_CHANGE,
    ...Object.values(COPY).map((t) => withName(t, "Sam")),
    ...opening.flatMap((o) => [o.title, o.body]),
  ];
}
