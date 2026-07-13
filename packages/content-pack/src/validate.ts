/**
 * Content-pack validator. Pure function, no I/O. Returns a list of issues;
 * an empty list means the pack is well-formed and safe to publish.
 *
 * The schema is enforced by the type system at the call site; this function
 * adds the *integrity* checks that TypeScript can't express:
 *   - no duplicate activity / asset ids
 *   - every assetRef resolves to a real asset
 *   - every image/video asset has alt text
 *   - multiple_choice activities have exactly one correct choice
 *   - voice activities have an expectedAnswer
 *   - required string fields are non-empty
 */
import type {
  Activity,
  Asset,
  ContentPack,
  ContentPackIssue,
  ContentPackReviewStatus,
  DifficultyLevel,
} from "./types.js";

const REVIEW_STATUSES: ContentPackReviewStatus[] = ["draft", "in_review", "approved"];

const REQUIRED_PACK_STRING_FIELDS: (keyof ContentPack)[] = [
  "id",
  "title",
  "version",
  "publishedAt",
  "license",
];

function nonEmpty(value: unknown): boolean {
  return typeof value === "string" && value.trim().length > 0;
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

  // voice: must have an expectedAnswer (or "" to opt into talking-practice)
  if (activity.type === "voice" && activity.expectedAnswer === undefined) {
    issues.push({
      code: "voice_missing_expected",
      refId: activity.id,
      detail: `voice activity "${activity.id}" must define expectedAnswer (use "" for free-form talking practice).`,
    });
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

  if (pack.review !== undefined && !REVIEW_STATUSES.includes(pack.review.status)) {
    issues.push({
      code: "invalid_review_status",
      detail: `Pack "${pack.id}" has review.status="${String(
        pack.review.status,
      )}"; expected one of ${REVIEW_STATUSES.join(", ")}.`,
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

  return issues;
}

/** Convenience: returns true iff the pack has no validation issues. */
export function isContentPackValid(pack: ContentPack): boolean {
  return validateContentPack(pack).length === 0;
}

// ---------------------------------------------------------------------------
// Authoring floor — the production authoring contract.
// ---------------------------------------------------------------------------

/** Minimum activity count for a production-authored pack. */
export const AUTHORED_PACK_MIN_ACTIVITIES = 5;
/** Minimum number of distinct activity types for a production-authored pack. */
export const AUTHORED_PACK_MIN_ACTIVITY_TYPES = 2;

/**
 * The distractor set the retired `authoredPack()` template factory stamped on
 * every subject. Its presence is definitive proof of unauthored template
 * content, so the floor rejects it outright.
 */
const TEMPLATE_DISTRACTOR_LABELS = [
  "Observe, explain, then choose",
  "Guess without checking",
  "Skip every step",
];

const REQUIRED_DIFFICULTIES: DifficultyLevel[] = ["intro", "core", "stretch"];

function choiceLabelKey(activity: Activity): string {
  return (activity.choices ?? [])
    .map((c) => c.label.trim().toLowerCase())
    .sort()
    .join("");
}

/**
 * Production authoring contract for seeded / published packs — the floor that
 * makes template stubs impossible to ship:
 *
 *   (a) at least {@link AUTHORED_PACK_MIN_ACTIVITIES} activities spanning at
 *       least {@link AUTHORED_PACK_MIN_ACTIVITY_TYPES} distinct activity types;
 *   (b) the difficulty spread covers intro, core AND stretch;
 *   (c) every voice activity has a non-empty `expectedAnswer`;
 *   (d) no two multiple_choice activities share an identical choice-label
 *       set, and the generic template distractor set is rejected;
 *   (e) the publisher email is a real production identity (not @aivo.local).
 *
 * This is deliberately a separate pass from `validateContentPack`: the base
 * validator checks *integrity* (safe to load), while this checks *authoring
 * quality* (fit to publish). Scaffolds like tutor-svc starter packs and
 * admin-svc draft generations are integrity-valid but do not meet the floor.
 */
export function validateAuthoredPackFloor(pack: ContentPack): ContentPackIssue[] {
  const issues: ContentPackIssue[] = [];
  const activities = pack.activities ?? [];

  // (a) volume + variety
  if (activities.length < AUTHORED_PACK_MIN_ACTIVITIES) {
    issues.push({
      code: "too_few_activities",
      detail: `Pack "${pack.id}" has ${activities.length} activities; authored packs need at least ${AUTHORED_PACK_MIN_ACTIVITIES}.`,
    });
  }
  const types = new Set(activities.map((a) => a.type));
  if (types.size < AUTHORED_PACK_MIN_ACTIVITY_TYPES) {
    issues.push({
      code: "insufficient_activity_variety",
      detail: `Pack "${pack.id}" uses ${types.size} activity type(s); authored packs need at least ${AUTHORED_PACK_MIN_ACTIVITY_TYPES} distinct types.`,
    });
  }

  // (b) difficulty spread
  const difficulties = new Set(activities.map((a) => a.difficulty));
  const missing = REQUIRED_DIFFICULTIES.filter((d) => !difficulties.has(d));
  if (missing.length > 0) {
    issues.push({
      code: "missing_difficulty_spread",
      detail: `Pack "${pack.id}" is missing difficulty level(s): ${missing.join(", ")}. Authored packs must span intro, core and stretch.`,
    });
  }

  // (c) voice activities carry a real expected answer
  for (const activity of activities) {
    if (activity.type === "voice" && !(activity.expectedAnswer ?? "").trim()) {
      issues.push({
        code: "empty_voice_expected",
        refId: activity.id,
        detail: `voice activity "${activity.id}" has an empty expectedAnswer; authored packs must list accepted variants ("|"-separated).`,
      });
    }
  }

  // (d) multiple_choice: unique per-pack choice sets, no template distractors
  const seenChoiceSets = new Map<string, string>();
  for (const activity of activities) {
    if (activity.type !== "multiple_choice") continue;
    const key = choiceLabelKey(activity);
    const labels = (activity.choices ?? []).map((c) => c.label.trim().toLowerCase());
    if (
      TEMPLATE_DISTRACTOR_LABELS.every((generic) => labels.includes(generic.toLowerCase()))
    ) {
      issues.push({
        code: "placeholder_distractors",
        refId: activity.id,
        detail: `multiple_choice activity "${activity.id}" uses the generic template distractor set (${TEMPLATE_DISTRACTOR_LABELS.map((l) => `"${l}"`).join(", ")}); write subject-specific, misconception-based distractors.`,
      });
    }
    const firstWithSet = seenChoiceSets.get(key);
    if (firstWithSet !== undefined) {
      issues.push({
        code: "duplicate_choice_set",
        refId: activity.id,
        detail: `multiple_choice activities "${firstWithSet}" and "${activity.id}" share an identical choice-label set; each item needs its own distractors.`,
      });
    } else {
      seenChoiceSets.set(key, activity.id);
    }
  }

  // (e) production publisher identity
  const email = pack.publisher?.email ?? "";
  if (email.trim().toLowerCase().endsWith("@aivo.local")) {
    issues.push({
      code: "placeholder_publisher_email",
      detail: `Pack "${pack.id}" publisher email "${email}" is a placeholder (@aivo.local); use the production curriculum identity.`,
    });
  }

  return issues;
}
