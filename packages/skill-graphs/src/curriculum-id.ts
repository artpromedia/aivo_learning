/**
 * Canonical curriculum-authority id for a seed skill id (GL-A4-7).
 *
 * The curriculum authority stores dotted all-lowercase slugs
 * ("ccss.math.k.cc.a.1") while seed graphs historically kept the
 * framework's ORIGINAL casing behind a hyphenated prefix
 * ("ccss-math.K.CC.A.1") — the same standard carried two ids. This is the
 * single conversion both sides use: lowercase everything and fold the
 * hyphenated framework prefix into the dotted form. Ids already in dotted
 * lowercase pass through unchanged.
 *
 * Lives outside `index.ts` so the client entry can offer it without the
 * seed registry (BK-F1).
 */
export function normalizeCurriculumSkillId(id: string): string {
  return id.trim().toLowerCase().replace(/^([a-z0-9]+)-/, "$1.");
}
