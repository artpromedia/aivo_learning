/**
 * D15 B1.B2 (AU-10): Stable learner sign-in picture resolution.
 *
 * Pre-readers identify their tile by picture. A learner's picture MUST come
 * from a stored `picture:<key>` token (zero-migration reuse of an existing
 * learner field) or, when unset, a deterministic hash of `learner.id` — NEVER
 * the learner's position `i` in a device cookie list.
 */

export const LEARNER_PICTURE_KEYS = [
  "cat",
  "dog",
  "bird",
  "fish",
  "turtle",
  "rabbit",
  "snail",
  "flower",
  "star",
  "sun",
  "moon",
  "cloud",
] as const;

export type LearnerPictureKey = (typeof LEARNER_PICTURE_KEYS)[number];

const PICTURE_KEY_SET: ReadonlySet<string> = new Set(LEARNER_PICTURE_KEYS);

export function isLearnerPictureKey(value: unknown): value is LearnerPictureKey {
  return typeof value === "string" && PICTURE_KEY_SET.has(value);
}

/** Extract `picture:<key>` from an existing stored learner string field. */
export function extractStoredPictureKey(raw: string | null | undefined): LearnerPictureKey | null {
  if (!raw) return null;
  const trimmed = raw.trim().toLowerCase();
  if (trimmed.startsWith("picture:")) {
    const token = trimmed.slice("picture:".length);
    return isLearnerPictureKey(token) ? token : null;
  }
  return isLearnerPictureKey(trimmed) ? trimmed : null;
}

/** Deterministic FNV-1a hash of `learnerId` so pictures never shift when list order changes. */
export function stableFallbackPictureKey(learnerId: string): LearnerPictureKey {
  let hash = 0x811c9dc5;
  for (let i = 0; i < learnerId.length; i += 1) {
    hash ^= learnerId.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return LEARNER_PICTURE_KEYS[hash % LEARNER_PICTURE_KEYS.length]!;
}

export function resolveLearnerPictureKey(learner: {
  id: string;
  pictureKey?: string | null;
  avatarUrl?: string | null;
  avatarColor?: string | null;
}): LearnerPictureKey {
  const fromExplicit = extractStoredPictureKey(learner.pictureKey);
  if (fromExplicit) return fromExplicit;
  const fromAvatarUrl = extractStoredPictureKey(learner.avatarUrl);
  if (fromAvatarUrl) return fromAvatarUrl;
  const fromAvatarColor = extractStoredPictureKey(learner.avatarColor);
  if (fromAvatarColor) return fromAvatarColor;
  return stableFallbackPictureKey(learner.id);
}
