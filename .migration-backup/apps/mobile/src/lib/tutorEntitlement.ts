/**
 * tutorEntitlement — the stable semantic ENTITLEMENT-STATE contract on the
 * tutor cards (mobile E2E state-contract response, WS2).
 *
 * WHY: iOS run 33433327407's learner-lesson-complete tapped the first card
 * matching "(Jump back in|Meet .*)" — a broad copy first-match that silently
 * excludes locked cards, so "every tutor locked" surfaced as a 20-second
 * scroll timeout with no entitlement evidence. The flows now:
 *   1. address the EXACT manifest-selected tutor: tutors-card-<slug>
 *      (slug = MAESTRO_LESSON_TUTOR_SLUG from the leased fixture manifest);
 *   2. assert its semantic entitlement state by id:
 *      tutors-card-<slug>-unlocked | tutors-card-<slug>-locked —
 *      so a locked card fails as an ENTITLEMENT verdict naming the state,
 *      never as an anonymous copy-match timeout.
 *
 * The state derives from the SAME `unlocked` flag the card renders from
 * (tutor-svc GET /api/tutors/entitlements/:learnerId → adaptTutorEntitlements
 * → tut.unlocked). Unknown/absent stays LOCKED — the truthful default: the
 * client never fakes an unlocked tutor.
 */

/** The card's semantic entitlement state. Unknown/absent is truthfully locked. */
export function tutorCardEntitlementState(tut: { unlocked?: boolean } | null | undefined): "unlocked" | "locked" {
  return tut?.unlocked === true ? "unlocked" : "locked";
}

/** The invisible semantic id carried on the card's existing verb line. */
export function tutorCardEntitlementTestId(tut: { id: string; unlocked?: boolean }): string {
  return `tutors-card-${tut.id}-${tutorCardEntitlementState(tut)}`;
}

/**
 * Does the loaded catalog satisfy the manifest's tutor selection? Returns a
 * machine-readable verdict for evidence and tests:
 *   ok               — the manifest tutor is present and unlocked.
 *   locked           — present but locked (entitlement projection defect;
 *                      the health gate's tutor check names the store).
 *   missing          — the slug is not in the catalog at all
 *                      (manifest/registry mismatch).
 *   empty-catalog    — the entitlements read returned no tutors.
 *   no-selection     — no manifest slug was provided (bootstrap/local runs).
 */
export function manifestTutorVerdict(
  tutors: ReadonlyArray<{ id: string; unlocked?: boolean }> | null | undefined,
  manifestSlug: string | null | undefined,
): "ok" | "locked" | "missing" | "empty-catalog" | "no-selection" {
  if (!manifestSlug) return "no-selection";
  if (!tutors || tutors.length === 0) return "empty-catalog";
  const hit = tutors.find((t) => t.id === manifestSlug);
  if (!hit) return "missing";
  return hit.unlocked === true ? "ok" : "locked";
}
