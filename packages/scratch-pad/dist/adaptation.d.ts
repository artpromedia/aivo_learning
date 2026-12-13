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
 * HW-AG1-2: Session-scoped pen/palm arbiter shared by web and native pads.
 * Once a pen pointer is seen, touch contacts are ignored for the session, and
 * a pen landing while a touch stroke is active pre-empts and discards the touch.
 */
export declare function createPenPalmArbiter(): {
    isPenLocked(): boolean;
    begin(pointerId: number, pointerType: "pen" | "touch" | "mouse"): {
        accept: boolean;
        preemptedTouch: boolean;
    };
    owns(pointerId: number): boolean;
    end(pointerId: number): boolean;
    cancel(): void;
};
/**
 * Extended-time policy: a learner with extendedTime never gets a hard cap;
 * otherwise the tutor-requested cap applies with a floor so no task is
 * impossibly short.
 */
export declare function resolveTaskTimeLimit(profile: ScratchPadLearnerProfile, requestedMaxSeconds: number | undefined): number | null;
//# sourceMappingURL=adaptation.d.ts.map