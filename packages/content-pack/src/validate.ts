/**
 * Content-pack validator. Pure function, no I/O. Returns a list of issues;
 * an empty list means the pack is structurally well-formed. These rules
 * apply to EVERY pack at every lifecycle stage (drafts included); the
 * additional publishable floor lives in `validateAuthoredPackFloor`
 * (validate-floor.ts).
 *
 * The schema is enforced by the type system at the call site; this function
 * adds the *integrity* checks that TypeScript can't express:
 *   - no duplicate activity / asset ids
 *   - every assetRef resolves to a real asset
 *   - every image/video asset has alt text
 *   - multiple_choice activities have exactly one correct choice
 *   - assessed voice activities have a non-empty expectedAnswer
 *     (`freeForm: true` is the only escape hatch)
 *   - required string fields are non-empty; publisher.name is non-empty
 *   - version is strict semver (x.y.z with optional prerelease)
 *   - no duplicate activity prompts (normalized text compare)
 *   - no template distractors: the known authoring-scaffold choice strings
 *     are rejected, and two activities may not share an identical full
 *     distractor set
 */
import type { Activity, Asset, ContentPack, ContentPackIssue } from "./types.js";
import { isValidSemver } from "./semver.js";

const REQUIRED_PACK_STRING_FIELDS: (keyof ContentPack)[] = [
  "id",
  "title",
  "version",
  "publishedAt",
  "license",
];

/**
 * Choice labels from the retired `authoredPack()` authoring scaffold. The
 * production-readiness audit flagged packs shipping these verbatim in every
 * subject; they may never appear as choices in any pack again.
 */
const TEMPLATE_SCAFFOLD_CHOICE_LABELS = [
  "observe, explain, then choose",
  "guess without checking",
  "skip every step",
];

function nonEmpty(value: unknown): boolean {
  return typeof value === "string" && value.trim().length > 0;
}

/** Normalize learner-facing text for duplicate comparison. */
function normalizeText(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function checkAsset(asset: Asset, issues: ContentPackIssue[]): void {
  if (!nonEmpty(asset.id)) {
    issues.push({ code: "missing_required_field", detail: "Asset is missing 'id'." });
  }
  if (!nonEmpty(asset.src)) {
    issues.push({
      code: "missing_required_field",
      refId: asset.id,
      detail: `Asset "${asset.id}" is missing 'src'.`,
    });
  }
  if ((asset.kind === "image" || asset.kind === "video") && !nonEmpty(asset.alt)) {
    issues.push({
      code: "missing_asset_alt",
      refId: asset.id,
      detail: `${asset.kind} asset "${asset.id}" is missing alt text (WCAG 1.1.1).`,
    });
  }
}

function checkActivity(
  activity: Activity,
  knownAssets: Map<string, Asset>,
  issues: ContentPackIssue[],
): void {
  if (!nonEmpty(activity.id)) {
    issues.push({ code: "missing_required_field", detail: "Activity is missing 'id'." });
  }
  if (!nonEmpty(activity.prompt)) {
    issues.push({
      code: "missing_required_field",
      refId: activity.id,
      detail: `Activity "${activity.id}" is missing 'prompt'.`,
    });
  }
  if (!nonEmpty(activity.skillId)) {
    issues.push({
      code: "missing_required_field",
      refId: activity.id,
      detail: `Activity "${activity.id}" is missing 'skillId'.`,
    });
  }

  for (const ref of activity.assetRefs ?? []) {
    if (!knownAssets.has(ref)) {
      issues.push({
        code: "unknown_asset_ref",
        refId: activity.id,
        detail: `Activity "${activity.id}" references unknown asset "${ref}".`,
      });
    }
  }

  // multiple_choice: exactly one `correct: true`
  if (activity.type === "multiple_choice") {
    const correctCount = (activity.choices ?? []).filter((c) => c.correct).length;
    if (correctCount === 0) {
      issues.push({
        code: "no_correct_choice",
        refId: activity.id,
        detail: `multiple_choice activity "${activity.id}" has no choice marked correct.`,
      });
    } else if (correctCount > 1) {
      issues.push({
        code: "multiple_correct_in_single_choice",
        refId: activity.id,
        detail: `multiple_choice activity "${activity.id}" has ${correctCount} correct choices; expected 1. Use type 'tap' for multi-select.`,
      });
    }
  }

  // voice: assessed activities must carry a non-empty expectedAnswer.
  // `freeForm: true` is the explicit opt-out for non-assessed talking
  // practice (the old "empty string means practice" convention is gone —
  // it hid unauthored packs).
  if (activity.type === "voice" && activity.freeForm !== true) {
    if (activity.expectedAnswer === undefined) {
      issues.push({
        code: "voice_missing_expected",
        refId: activity.id,
        detail: `voice activity "${activity.id}" must define expectedAnswer (or set freeForm: true for non-assessed talking practice).`,
      });
    } else if (!nonEmpty(activity.expectedAnswer)) {
      issues.push({
        code: "voice_expected_answer_empty",
        refId: activity.id,
        detail: `voice activity "${activity.id}" is assessed but expectedAnswer is empty; author the expected answer or set freeForm: true.`,
      });
    }
  }

  if (activity.type === "video" || activity.type === "audio") {
    const hasCaptions = (activity.assetRefs ?? []).some(
      (ref) => knownAssets.get(ref)?.kind === "captions",
    );
    if (!hasCaptions) {
      issues.push({
        code: "missing_captions_asset",
        refId: activity.id,
        detail: `${activity.type} activity "${activity.id}" must reference at least one captions asset.`,
      });
    }
  }

  if (activity.targetPhonemes !== undefined) {
    if (
      !Array.isArray(activity.targetPhonemes) ||
      activity.targetPhonemes.length === 0 ||
      activity.targetPhonemes.some((p) => !nonEmpty(p))
    ) {
      issues.push({
        code: "missing_required_field",
        refId: activity.id,
        detail: `Activity "${activity.id}" defines targetPhonemes but it must be a non-empty array of phoneme strings.`,
      });
    }
  }
}

export function validateContentPack(pack: ContentPack): ContentPackIssue[] {
  const issues: ContentPackIssue[] = [];

  if (pack.schemaVersion !== 1) {
    issues.push({
      code: "unsupported_schema_version",
      detail: `Pack schemaVersion=${String(pack.schemaVersion)}; this validator supports schemaVersion=1.`,
    });
  }

  for (const field of REQUIRED_PACK_STRING_FIELDS) {
    if (!nonEmpty(pack[field] as unknown)) {
      issues.push({
        code: "missing_required_field",
        detail: `Pack is missing '${String(field)}'.`,
      });
    }
  }

  if (nonEmpty(pack.version) && !isValidSemver(pack.version.trim())) {
    issues.push({
      code: "invalid_version",
      detail: `Pack version "${pack.version}" is not strict semver (x.y.z with optional -prerelease).`,
    });
  }

  if (!nonEmpty(pack.publisher?.name)) {
    issues.push({
      code: "missing_required_field",
      detail: "Pack is missing 'publisher.name'.",
    });
  }

  if (!Array.isArray(pack.activities) || pack.activities.length === 0) {
    issues.push({
      code: "empty_pack",
      detail: `Pack "${pack.id}" has no activities.`,
    });
    // Continue — still surface other issues (e.g. asset duplicates).
  }

  // Asset integrity
  const assetsById = new Map<string, Asset>();
  for (const asset of pack.assets ?? []) {
    if (assetsById.has(asset.id)) {
      issues.push({
        code: "duplicate_asset_id",
        refId: asset.id,
        detail: `Asset id "${asset.id}" appears more than once.`,
      });
    }
    assetsById.set(asset.id, asset);
    checkAsset(asset, issues);
  }

  // Activity integrity
  const activityIds = new Set<string>();
  for (const activity of pack.activities ?? []) {
    if (activityIds.has(activity.id)) {
      issues.push({
        code: "duplicate_activity_id",
        refId: activity.id,
        detail: `Activity id "${activity.id}" appears more than once.`,
      });
    }
    activityIds.add(activity.id);
    checkActivity(activity, assetsById, issues);
  }

  checkDuplicatePrompts(pack.activities ?? [], issues);
  checkTemplateDistractors(pack.activities ?? [], issues);
  checkAnswerRevealingChoices(pack.activities ?? [], issues);
  checkVariantStimulusPreservation(pack.activities ?? [], issues);
  for (const activity of pack.activities ?? []) checkEvidenceClaim(activity, pack.subject, issues);

  return issues;
}

/* ------------------------- task-support@v1 claims ------------------------ */

/** Phases whose label claims the learner's own, unaided work. */
const INDEPENDENT_PHASES = new Set(["independent_practice", "transfer", "summative"]);
/** Claims an activity that supplies its own answer can honestly make. */
const SUPPLIED_ANSWER_CLAIMS = new Set(["recognition", "reconstruction"]);
/** Response modes that cannot carry a full sentence. */
const NON_SENTENCE_MODES = new Set([
  "single_word",
  "selection",
  "pointing",
  "eye_gaze",
  "switch_scan",
  "gesture",
]);
/** Packs whose construct is language itself. */
const LANGUAGE_TARGET_SUBJECTS = new Set(["ela", "writing", "world_languages"]);
/**
 * Speech skills whose construct is sentence-level language (syntax,
 * grammar, morphology, semantics, narrative, vocabulary, register) — not
 * articulation, fluency, AAC request function or turn-taking, where a
 * single word still evidences the target.
 */
const SPEECH_LANGUAGE_SKILL = /\.(syn|gram|grammar|morph|sem|narr|sentence|vocab|audience)(\.|$)/;

/**
 * Whether narrowing a sentence response to a word/selection changes the
 * claim: only when language is the construct. Where language is an access
 * layer (science, SEL, music…), a single-word answer still evidences the
 * concept and the concept claim stands.
 */
function languageIsTarget(subject: string | undefined, activity: Activity): boolean {
  if (subject && LANGUAGE_TARGET_SUBJECTS.has(subject)) return true;
  return subject === "speech" && SPEECH_LANGUAGE_SKILL.test(activity.skillId);
}

function normClaimText(s: string): string {
  return s.normalize("NFC").toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
}

/** The sentence an activity builds from ordered slots (drag_drop "slot-N" values), if any. */
function slottedSentence(activity: Activity): string | null {
  const slotted = (activity.choices ?? [])
    .map((c) => ({ c, n: /^slot-(\d+)$/.exec(c.value ?? "")?.[1] }))
    .filter((x): x is { c: NonNullable<Activity["choices"]>[number]; n: string } => x.n !== undefined)
    .sort((a, b) => Number(a.n) - Number(b.n));
  return slotted.length >= 3 ? normClaimText(slotted.map((x) => x.c.label).join(" ")) : null;
}

/** Multi-word accepted answers (sentences) the activity elicits. */
function sentenceAnswers(activity: Activity): string[] {
  const slotted = slottedSentence(activity);
  const voiced = activity.type === "voice" && activity.expectedAnswer
    ? activity.expectedAnswer.split("|").map(normClaimText).filter((a) => a.split(" ").length >= 3)
    : [];
  return [...(slotted ? [slotted] : []), ...voiced];
}

/**
 * An activity whose prompt prints its own answer (the ordered words of the
 * sentence to build, or an accepted spoken answer) practises reconstruction
 * or recognition. In an independent phase it must SAY so; and no activity
 * that supplies its answer may claim independent generation or transfer.
 * A variant that narrows a sentence task to a single word / selection must
 * declare what it now elicits (the access mode is fine; the demand moved).
 */
function checkEvidenceClaim(activity: Activity, subject: string | undefined, issues: ContentPackIssue[]): void {
  const prompt = ` ${normClaimText(activity.prompt ?? "")} `;
  const supplied = sentenceAnswers(activity).find((a) => prompt.includes(` ${a} `)) ?? null;
  const claim = activity.evidenceClaim;
  if (supplied) {
    if (claim && !SUPPLIED_ANSWER_CLAIMS.has(claim.demand)) {
      issues.push({
        code: "claim_exceeds_elicited_demand",
        refId: activity.id,
        detail: `Activity "${activity.id}" prints its answer ("${supplied}") but claims ${claim.demand}; it can evidence reconstruction or recognition only.`,
      });
    } else if (!claim && activity.phase && INDEPENDENT_PHASES.has(activity.phase)) {
      issues.push({
        code: "answer_supplied_in_prompt",
        refId: activity.id,
        detail: `Activity "${activity.id}" is ${activity.phase} but its prompt supplies the answer ("${supplied}"): declare evidenceClaim reconstruction/recognition, or remove the answer to elicit generation.`,
      });
    }
  }
  if (sentenceAnswers(activity).length === 0 || !languageIsTarget(subject, activity)) return;
  for (const [level, variant] of Object.entries(activity.adaptations?.variants ?? {})) {
    if (!variant || !NON_SENTENCE_MODES.has(variant.responseMode)) continue;
    if (!variant.evidenceClaim) {
      issues.push({
        code: "variant_changes_demand_unclaimed",
        refId: activity.id,
        detail: `Activity "${activity.id}" elicits a sentence, but its ${level} variant answers by ${variant.responseMode}: declare the variant's evidenceClaim (what it elicits instead).`,
      });
    } else if (variant.evidenceClaim.demand === "independent_generation" || variant.evidenceClaim.demand === "transfer") {
      issues.push({
        code: "claim_exceeds_elicited_demand",
        refId: activity.id,
        detail: `Activity "${activity.id}" ${level} variant answers by ${variant.responseMode} and cannot claim ${variant.evidenceClaim.demand}.`,
      });
    }
  }
}

/** Duplicate learner-facing prompts (normalized) indicate copy-paste
 * authoring; every activity must ask its own question. */
function checkDuplicatePrompts(activities: Activity[], issues: ContentPackIssue[]): void {
  const seen = new Map<string, string>(); // normalized prompt -> first activity id
  for (const activity of activities) {
    if (!nonEmpty(activity.prompt)) continue; // missing prompt reported elsewhere
    const key = normalizeText(activity.prompt);
    const first = seen.get(key);
    if (first !== undefined) {
      issues.push({
        code: "duplicate_activity_prompt",
        refId: activity.id,
        detail: `Activity "${activity.id}" repeats the prompt of activity "${first}" ("${activity.prompt.trim()}").`,
      });
    } else {
      seen.set(key, activity.id);
    }
  }
}

/**
 * Template-distractor rejection. Two signals:
 *   1. any choice label matching the known authoring-scaffold strings
 *      ("Observe, explain, then choose" / "Guess without checking" /
 *      "Skip every step") — the recognised 3-activity stub signature;
 *   2. two or more choice-driven activities (multiple_choice/tap) sharing
 *      an identical full distractor set (2+ distractors, normalized) —
 *      distractors must be plausible wrong answers for THEIR prompt, so
 *      identical sets across prompts mean the wrong answers were stamped
 *      from a template.
 */
function checkTemplateDistractors(activities: Activity[], issues: ContentPackIssue[]): void {
  const distractorSets = new Map<string, string>(); // set key -> first activity id
  for (const activity of activities) {
    const choices = activity.choices ?? [];

    for (const choice of choices) {
      if (TEMPLATE_SCAFFOLD_CHOICE_LABELS.includes(normalizeText(choice.label ?? ""))) {
        issues.push({
          code: "template_distractors",
          refId: activity.id,
          detail: `Activity "${activity.id}" uses the retired authoring-scaffold choice "${choice.label}"; author real, prompt-specific choices.`,
        });
      }
    }

    // Full-distractor-set comparison only applies to answer-keyed types.
    if (activity.type !== "multiple_choice" && activity.type !== "tap") continue;
    const distractors = choices
      .filter((c) => c.correct !== true)
      .map((c) => normalizeText(c.label ?? ""))
      .filter((label) => label.length > 0)
      .sort();
    if (distractors.length < 2) continue; // single-distractor overlap is not a template signal
    const key = distractors.join("\u0000");
    const first = distractorSets.get(key);
    if (first !== undefined) {
      issues.push({
        code: "template_distractors",
        refId: activity.id,
        detail: `Activity "${activity.id}" shares an identical distractor set with activity "${first}" (${distractors.join(", ")}); distractors must be plausible wrong answers for their own prompt.`,
      });
    } else {
      distractorSets.set(key, activity.id);
    }
  }
}

/**
 * R11: Answer-revealing choice-label rejection.
 * Choices on scored selection items must present plausible learner-facing
 * answers — never rubric verdicts, misconception labels, or truncated prose.
 */
const ANSWER_REVEALING_CHOICE_PATTERNS: readonly RegExp[] = [
  /^(misconception draft|incomplete draft|guided step|guided slip|incomplete guided attempt|repeat the same habit|bypass the check|fresh-form slip|unverified shortcut|verifies transfer and fresh-form criteria)\s*:/i,
  /^(relies on adult answer modeling|stops before adjusting for|ignores what changed|carries over earlier error)\b/i,
];

function checkAnswerRevealingChoices(activities: Activity[], issues: ContentPackIssue[]): void {
  for (const activity of activities) {
    if (activity.type !== "multiple_choice" && activity.type !== "tap") continue;
    for (const choice of activity.choices ?? []) {
      const label = (choice.label ?? "").trim();
      if (!label) continue;
      if (ANSWER_REVEALING_CHOICE_PATTERNS.some((re) => re.test(label))) {
        issues.push({
          code: "answer_revealing_choice_label",
          refId: activity.id,
          detail: `Activity "${activity.id}" choice "${choice.id}" contains an answer-revealing label ("${label.slice(0, 80)}"); rewrite as a neutral, plausible learner-facing answer.`,
        });
      }
      if (label.endsWith("…")) {
        issues.push({
          code: "answer_revealing_choice_label",
          refId: activity.id,
          detail: `Activity "${activity.id}" choice "${choice.id}" ends with a truncation ellipsis ("…"); author the complete learner-facing choice text.`,
        });
      }
    }
  }
}

/**
 * R13: Accessible variant stimulus preservation.
 * Functioning-level variants may simplify directions or response demands,
 * never silently truncate prompts with "…" or drop required passages /
 * `[Source note: ...]` blocks needed to answer the item.
 */
function checkVariantStimulusPreservation(
  activities: Activity[],
  issues: ContentPackIssue[],
): void {
  const sourceNoteRe = /\[source note:/i;
  for (const activity of activities) {
    const variants = activity.adaptations?.variants;
    if (!variants) continue;
    const basePrompt = (activity.prompt ?? "").trim();
    const baseHasSourceNote = sourceNoteRe.test(basePrompt);
    const stimulusHasSourceNote = sourceNoteRe.test(activity.stimulus ?? "");
    const baseEndsWithEllipsis = basePrompt.endsWith("…");

    for (const [level, variant] of Object.entries(variants)) {
      if (!variant || !nonEmpty(variant.prompt)) continue;
      const vPrompt = variant.prompt.trim();
      if (!baseEndsWithEllipsis && vPrompt.endsWith("…")) {
        issues.push({
          code: "variant_omits_stimulus",
          refId: activity.id,
          detail: `Activity "${activity.id}" ${level} variant truncates the prompt with "…"; preserve required passages/evidence in full (or in activity.stimulus) and simplify only directions.`,
        });
      }
      if (baseHasSourceNote && !stimulusHasSourceNote && !sourceNoteRe.test(vPrompt)) {
        issues.push({
          code: "variant_omits_stimulus",
          refId: activity.id,
          detail: `Activity "${activity.id}" ${level} variant drops the required [Source note: ...] block from the base prompt; store it in activity.stimulus or retain it in the variant.`,
        });
      }
    }
  }
}

/** Convenience: returns true iff the pack has no validation issues. */
export function isContentPackValid(pack: ContentPack): boolean {
  return validateContentPack(pack).length === 0;
}
