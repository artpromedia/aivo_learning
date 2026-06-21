import "server-only";
import { getTranslations } from "next-intl/server";
import { TUTORS, tutorBySlug, type Tutor } from "./tutors";

/** The per-tutor fields that carry display copy (everything else in Tutor is structural). */
type LocalizableTutorFields = Pick<Tutor, "subject" | "tagline" | "summary" | "adapts" | "focus" | "example">;

/**
 * Overlay the active locale's translations (marketing.tutorsData.<slug>) onto a structural tutor
 * record. The English values in messages/en.json mirror src/lib/tutors.ts (a drift-guard test keeps
 * them in sync), and next-intl's deep-merge falls back to English for any locale missing a string.
 */
export async function localizedTutors(): Promise<Tutor[]> {
  const t = await getTranslations("marketing.tutorsData");
  return TUTORS.map((tutor) => ({ ...tutor, ...(t.raw(tutor.slug) as LocalizableTutorFields) }));
}

/** Localized single tutor by slug (undefined if the slug is unknown). */
export async function localizedTutor(slug: string): Promise<Tutor | undefined> {
  const base = tutorBySlug(slug);
  if (!base) return undefined;
  const t = await getTranslations("marketing.tutorsData");
  return { ...base, ...(t.raw(slug) as LocalizableTutorFields) };
}
