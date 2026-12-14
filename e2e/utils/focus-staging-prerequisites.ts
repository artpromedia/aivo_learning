import { fixtureManifest, resolvedId, type FixtureManifest } from "./fixture-manifest.ts";

/**
 * Manifest alias the lead's fixture controller verifies for a servable lesson
 * on staging. Kept behind one constant so an alias rename touches one line.
 */
export const LESSON_SERVABLE_ALIAS = "lesson.servable";

/**
 * First-line prefix for every lesson-prepare failure in the staging Focus spec
 * so the run summary immediately distinguishes a refused/failed lesson from a
 * Focus lock defect.
 */
export const LESSON_PREREQUISITE_PREFIX = "lesson prerequisite, not the Focus lock:";

export function hasVerifiedManifestAlias(
  manifest: Pick<FixtureManifest, "entries"> | null,
  alias: string,
): boolean {
  return Boolean(
    manifest?.entries.some(
      (entry) => entry.alias === alias && entry.verification.status === "verified",
    ),
  );
}

export function hasVerifiedServableLesson(
  manifest: Pick<FixtureManifest, "entries"> | null = fixtureManifest(),
): boolean {
  return hasVerifiedManifestAlias(manifest, LESSON_SERVABLE_ALIAS);
}

/**
 * Read the tutor slug resolved by the verified `lesson.servable` fixture alias.
 * Throws a prerequisite-prefixed error if the manifest did not provide one.
 */
export function resolveServableTutorSlug(
  readResolvedId: (alias: string, key: string) => string | null = resolvedId,
): string {
  const slug = readResolvedId(LESSON_SERVABLE_ALIAS, "tutorSlug")?.trim() ?? "";
  if (!slug) {
    throw new Error(
      formatLessonPrerequisiteError(
        `fixture alias "${LESSON_SERVABLE_ALIAS}" did not resolve a tutorSlug`,
      ),
    );
  }
  return slug;
}

/**
 * Prefix a prepare-failure detail with `lesson prerequisite, not the Focus lock:`
 * without duplicating the prefix if it is already present.
 */
export function formatLessonPrerequisiteError(detail: string): string {
  const trimmed = detail.trim();
  if (trimmed.startsWith(LESSON_PREREQUISITE_PREFIX)) return trimmed;
  return `${LESSON_PREREQUISITE_PREFIX} ${trimmed}`;
}

/**
 * Choose which resume-offer control to press when staging opens a lesson.
 * On a serial-block retry (FC-10), setup reuses the first attempt's session
 * ("Keep going") so a retry never consumes an extra fresh lesson beyond the
 * served-lesson floor.
 */
export function resumeChoiceTestId(
  allowResumeOnRetry: boolean,
): "lesson-resume-keep-going" | "lesson-resume-start-fresh" {
  return allowResumeOnRetry ? "lesson-resume-keep-going" : "lesson-resume-start-fresh";
}

/**
 * Await a lesson-prepare promise and re-prefix any thrown error (such as a
 * prepare answer/reconcile timeout) as a lesson prerequisite failure.
 */
export async function awaitLessonPrepare<T>(pending: Promise<T>): Promise<T> {
  try {
    return await pending;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(formatLessonPrerequisiteError(message), { cause: error });
  }
}
