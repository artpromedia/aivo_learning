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

/** §5 governance strip — verbatim strings (design doc 11 §governance); components own no copy. */
export const GOV_PERSONALIZE_ONLY =
  "AIVO uses these insights to personalize instruction — nothing more.";
export const GOV_REVIEW_REQUIRED =
  "Parent and team review is required before governed profile or IEP changes take effect.";
export const GOV_AUDITED = "Every read and change is audited.";

/** Static, reusable parent-facing copy blocks (prompt §18). `{name}` is replaced with first name. */
export const COPY = {
  sourceBrainLabel: "AIVO Main Brain",
  sourceBrainSub: "The shared teaching foundation",
  learnerBrainLabel: "{name}'s Learning Brain",
  learnerBrainSubForming: "Becoming personalized",
  learnerBrainSubDone: "Personalized & distinct",
  learnerBrainSub:
    "A personalized profile shaped by {name}'s strengths, starting points, communication, " +
    "interests, and supports.",
  /** The stream microlabel — design doc 11 §vocabulary (replaces "copies & personalizes →"). */
  streamCaption: "synthesizes & personalizes →",
  transferTitle: "Personalizing the foundation",
  transferBody:
    "AIVO is synthesizing its teaching foundation into a learning profile for {name} and adjusting " +
    "it to fit the evidence you provided.",
  completionTitle: "{name}'s learning brain is ready",
  completionBody:
    "Review what AIVO learned and how it will change lessons before approving it.",
} as const;

/**
 * The learner-brain label ("{name}'s Learning Brain"). Locales without possessive clitics use the
 * `Learning Brain for {name}` pattern via i18n (design doc 10 §label) — this is the en default.
 */
export function learnerLabel(firstName: string): string {
  const name = firstName.trim() || "your learner";
  return `${name}'s Learning Brain`;
}

/** Canonical helper line under the hero title (design doc 11 §canonical). */
export function helperSynthesis(firstName: string): string {
  const name = firstName.trim() || "your learner";
  return (
    `AIVO is combining assessment results, support needs, and learning evidence to create a ` +
    `learning profile just for ${name} — nothing is copied from anyone.`
  );
}

/**
 * Opening copy. In live mode the build is genuinely running; in replay mode the profile already
 * exists and we explain how it was built — never implying live computation (prompt §7).
 * `ready` marks a completed build awaiting review ("{label} is ready to review", doc 11).
 */
export function openingCopy(
  firstName: string,
  mode: WatchMode,
  opts: { ready?: boolean } = {},
): { title: string; body: string } {
  const name = firstName.trim() || "your learner";
  const label = learnerLabel(firstName);
  if (mode === "replay") {
    if (opts.ready) {
      return { title: `${label} is ready to review`, body: helperSynthesis(name) };
    }
    return {
      title: `How AIVO built ${label}`,
      body:
        `Here's how AIVO used the assessments and support information you authorized to create a ` +
        `learning profile for ${name}. This is an educational model—not a copy of their biological brain.`,
    };
  }
  return { title: `Creating ${label}`, body: helperSynthesis(name) };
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

/**
 * Vocabulary banned in parent-facing copy (design doc 11 §vocabulary): clone, copy/copies,
 * replicate, scan, extract, upload, mind-modeling. "Brain Clone" stays an internal/code name only.
 * Negated uses remain allowed ("nothing is copied from anyone", "not a copy of their biological
 * brain") so the disclosures can state clearly what AIVO does NOT do. "switch scanning" is a real
 * access support name and is exempt.
 */
export const BANNED_VOCABULARY_PATTERNS: { id: string; pattern: RegExp }[] = [
  { id: "clone", pattern: /\bclon(e[sd]?|ing)\b/i },
  { id: "copy", pattern: /\bcop(y|ies|ied|ying)\b/i },
  { id: "replicate", pattern: /\breplicat\w+\b/i },
  { id: "scan", pattern: /(?<!switch[ -])\bscan(s|ned|ning)?\b/i },
  { id: "extract", pattern: /\bextract\w*\b/i },
  { id: "upload", pattern: /\bupload\w*\b/i },
  { id: "mind_model", pattern: /\b(their|your) (child'?s )?mind\b/i },
];

export interface CopyCheck {
  ok: boolean;
  violations: {
    id: string;
    category: "forbidden" | "stigmatizing" | "fabricated_progress" | "banned_vocabulary";
    match: string;
  }[];
}

/** Allow explicit negations like "not a copy of their biological brain" / "nothing is copied". */
function isNegated(text: string, index: number): boolean {
  const before = text.slice(Math.max(0, index - 28), index).toLowerCase();
  return /\b(not|never|isn'?t|aren'?t|no|nothing)\b[^.]*$/.test(before);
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
    ...scan(text, BANNED_VOCABULARY_PATTERNS, "banned_vocabulary", true),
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
  const opening = [
    openingCopy("Sam", "live"),
    openingCopy("Sam", "replay"),
    openingCopy("Sam", "replay", { ready: true }),
  ];
  return [
    DISCLOSURE,
    PRIVACY_NOTE,
    PROFILE_CAN_CHANGE,
    GOV_PERSONALIZE_ONLY,
    GOV_REVIEW_REQUIRED,
    GOV_AUDITED,
    ...Object.values(COPY).map((t) => withName(t, "Sam")),
    ...opening.flatMap((o) => [o.title, o.body]),
    learnerLabel("Sam"),
    helperSynthesis("Sam"),
  ];
}
