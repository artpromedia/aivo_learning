import { TUTOR_SUBJECTS, type SubjectId, type TutorKey } from "@aivo/aivo-intelligence-contracts";

/**
 * Resolve an internal tutor slug to its canonical subject key for learner
 * display (`subjectNames.*`). Multi-subject shells map to their combined or
 * primary subject key without ever exposing a tutor name.
 */
export function subjectKeyForTutor(tutorSlug: string | null | undefined): string | null {
  if (!tutorSlug) return null;
  const slug = tutorSlug.trim().toLowerCase();
  if (slug === "sage") return "ela";
  const subjects = (TUTOR_SUBJECTS as Readonly<Record<string, readonly SubjectId[]>>)[slug];
  return subjects?.[0] ?? null;
}

/**
 * Reverse lookup: map a canonical subject key back to the internal tutor slug
 * used by existing lesson-start and stage routes (D12 "Unchanged").
 */
export function internalTutorSlugForSubject(subjectKey: string | null | undefined): TutorKey | null {
  if (!subjectKey) return null;
  const normalized = subjectKey.trim().toLowerCase();
  if (normalized === "ela" || normalized === "reading" || normalized === "writing") return "sage";
  for (const [slug, subjects] of Object.entries(TUTOR_SUBJECTS)) {
    if ((subjects as readonly string[]).includes(normalized)) {
      return slug as TutorKey;
    }
  }
  return null;
}
