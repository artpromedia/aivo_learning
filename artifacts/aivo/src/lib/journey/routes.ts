/**
 * Checklist action → existing web surface.
 *
 * Every target below is a route that already ships; this module never invents
 * a destination, and returns null when a row's action has no surface yet so
 * the caller can decline to render a button rather than route a family into a
 * 404 (the "no dead ends" rule, Station 1 acceptance).
 *
 * Where the mutation lives decides the target, not where the row is drawn:
 * remind / resend / replace / waive / requirement toggles are all policy
 * writes owned by the Baseline Readiness Center, so those actions route
 * there instead of duplicating the write on the setup home.
 *
 * PURE. Shared verbatim with apps/mobile through the `@/` alias — native maps
 * these same paths onto its own stack in one place.
 */
import type { ChecklistAction, ChecklistItem } from "./setup-checklist";

const q = (learnerId: string, learnerName: string): string =>
  `learnerId=${encodeURIComponent(learnerId)}&name=${encodeURIComponent(learnerName)}`;

/** Actions whose write lives in the Readiness Center's requirement policy UI. */
const READINESS_CENTER_ACTIONS: ReadonlySet<ChecklistAction> = new Set([
  "remind",
  "resend",
  "replace",
  "revoke",
  "waive",
  "make_required",
  "remove_requirement",
]);

export function checklistActionHref(
  action: ChecklistAction,
  item: ChecklistItem,
  learnerId: string,
  learnerName: string,
): string | null {
  if (READINESS_CENTER_ACTIONS.has(action)) return `/parent/learners/${encodeURIComponent(learnerId)}/readiness`;

  switch (item.kind) {
    case "official_record":
      return `/onboarding/official-record?${q(learnerId, learnerName)}`;
    case "stage":
      switch (item.id) {
        case "stage:add_learner":
          return action === "edit" ? `/parent/learners/${encodeURIComponent(learnerId)}/edit` : "/onboarding/learner/new";
        case "stage:parent_assessment":
          return `/onboarding/assessment?${q(learnerId, learnerName)}`;
        case "stage:official_record":
          return `/onboarding/official-record?${q(learnerId, learnerName)}`;
        case "stage:contributors":
          return `/onboarding/contributors?${q(learnerId, learnerName)}`;
        default:
          return null;
      }
    case "requirement":
      if (item.evidenceType === "iep_document") return `/onboarding/official-record?${q(learnerId, learnerName)}`;
      if (action === "view") return `/parent/learners/${encodeURIComponent(learnerId)}/team`;
      if (action === "invite") return `/onboarding/contributors?${q(learnerId, learnerName)}`;
      // The signed-in adult's own instrument is the only requirement row with
      // a "do it now" surface; everyone else's row is a policy action.
      if ((action === "resume" || action === "start") && item.memberName === null) {
        return `/onboarding/assessment?${q(learnerId, learnerName)}`;
      }
      return `/parent/learners/${encodeURIComponent(learnerId)}/readiness`;
    default:
      return null;
  }
}
