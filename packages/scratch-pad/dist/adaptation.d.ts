/**
 * Learner adaptation resolver.
 *
 * Maps the learner's profile slice to render-ready canvas adaptations.
 * Subscription plan is deliberately NOT an input: if a learner can access a
 * subject/tutor at all, the scratch pad personalizes identically on Free,
 * Pro, Premium, and Enterprise.
 */
import type { ScratchPadAdaptation, ScratchPadLearnerProfile, ScratchPadModeDefinition, ScratchPadTemplateDefinition } from "./types.js";
export declare const DEFAULT_AUTOSAVE_INTERVAL_MS = 4000;
export declare function resolveAdaptation(profile: ScratchPadLearnerProfile, mode: ScratchPadModeDefinition, template: ScratchPadTemplateDefinition): ScratchPadAdaptation;
/**
 * Extended-time policy: a learner with extendedTime never gets a hard cap;
 * otherwise the tutor-requested cap applies with a floor so no task is
 * impossibly short.
 */
export declare function resolveTaskTimeLimit(profile: ScratchPadLearnerProfile, requestedMaxSeconds: number | undefined): number | null;
//# sourceMappingURL=adaptation.d.ts.map