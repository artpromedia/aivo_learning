/**
 * One answer to "which support profile does the homework surface compose
 * for?", for the two homework clients (design handoff D0 + D10).
 *
 * Both used to read `learner.functioningLevel` and fall back to 1 while the
 * profile read was in flight or had failed. That fallback answered "we do not
 * know yet" with the LEAST supported rendering, which is the one mistake this
 * redesign exists to remove: not knowing is not evidence that a learner needs
 * less. The presentation resolution (@aivo/learner-ui/presentation, through
 * useLearnerPresentation) now answers with a mode, including the honest
 * "safe_unknown".
 *
 * The homework capture and workspace resolvers are keyed to the five known
 * profiles, so safe_unknown has to land on one of them. It lands on
 * "supported", the same choice the server already makes for an unknown level
 * (server/services/family/learner-dto.ts): being more supportive than needed
 * costs a learner nothing they cannot undo, being less supportive can cost
 * them the session. It deliberately does NOT land on a profile that TRIMS
 * (non_verbal drops choices, pre_symbolic drops the action bar): trimming a
 * learner's options on a guess is its own kind of harm.
 */
import type { LearnerPresentationMode } from "@aivo/learner-ui/presentation";
import { isKnownSupportProfile, type LearnerSupportProfile } from "@/components/home/contract";

export function supportProfileForMode(mode: LearnerPresentationMode): LearnerSupportProfile {
  return isKnownSupportProfile(mode) ? mode : "supported";
}
