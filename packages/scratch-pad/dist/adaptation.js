export const DEFAULT_AUTOSAVE_INTERVAL_MS = 4000;
/** Tools kept when the profile asks for a reduced toolbar. */
const ESSENTIAL_TOOLS = ["pencil", "eraser", "undo", "redo"];
const RTL_LOCALES = new Set(["ar", "he", "fa", "ur"]);
function guideLevelForSupport(profile) {
    if (profile.guideLevel)
        return profile.guideLevel;
    switch (profile.motorSupportLevel) {
        case "high":
            return "model_and_trace";
        case "moderate":
            return "trace";
        case "light":
            return "dotted";
        default:
            return profile.ageTier === "K_2" ? "start_dot_only" : "freeform";
    }
}
export function resolveAdaptation(profile, mode, template) {
    const youngLearner = profile.ageTier === "K_2";
    const highSupport = profile.motorSupportLevel === "high" || profile.motorSupportLevel === "moderate";
    // Larger canvas scale + glyphs for young learners and high motor support.
    const canvasScale = youngLearner || highSupport ? 1.25 : 1;
    const glyphScale = youngLearner ? 1.5 : highSupport ? 1.25 : 1;
    const baseSpacing = template.guideSpacing ?? 48;
    const lineSpacing = Math.round(baseSpacing * (youngLearner ? 1.5 : highSupport ? 1.25 : 1));
    const guideLevel = mode.handwritingPractice ? guideLevelForSupport(profile) : "freeform";
    const visibleTools = profile.fewerTools
        ? mode.tools.filter((t) => ESSENTIAL_TOOLS.includes(t) || t === "clear")
        : mode.tools.filter((t) => template.allowedTools.includes(t));
    const locale = (profile.locale ?? "en").toLowerCase().split(/[-_]/)[0];
    return {
        canvasScale,
        lineSpacing,
        guideThickness: highSupport || youngLearner ? 3 : 2,
        glyphScale,
        gridSize: Math.round((template.guideSpacing ?? 32) * (youngLearner ? 1.5 : 1)),
        strokeWidth: youngLearner || highSupport ? 6 : 4,
        highContrast: profile.highContrast ?? false,
        reducedMotion: profile.reducedMotion ?? false,
        leftHandedLayout: profile.dominantHand === "left",
        palmRejection: true,
        touchTargetPx: profile.largerTargets || youngLearner ? 56 : 44,
        visibleTools: visibleTools.length > 0 ? visibleTools : [...ESSENTIAL_TOOLS],
        guideLevel,
        showStartDot: guideLevel !== "freeform",
        showDirectionArrows: guideLevel === "model_and_trace" || guideLevel === "trace",
        stepByStep: highSupport || profile.simplifiedPrompts === true,
        audioInstructions: profile.audioInstructions ?? youngLearner,
        simplifiedPrompt: profile.simplifiedPrompts ?? false,
        breakReminderMinutes: profile.breakRemindersMinutes ?? null,
        maxTaskSeconds: profile.extendedTime ? null : null,
        autosaveIntervalMs: DEFAULT_AUTOSAVE_INTERVAL_MS,
        alternatives: mode.accessibilityAlternatives,
        rtl: RTL_LOCALES.has(locale),
    };
}
/**
 * HW-AG1-2: Session-scoped pen/palm arbiter shared by web and native pads.
 * Once a pen pointer is seen, touch contacts are ignored for the session, and
 * a pen landing while a touch stroke is active pre-empts and discards the touch.
 */
export function createPenPalmArbiter() {
    let penSeen = false;
    let ownerId = null;
    let ownerType = null;
    return {
        isPenLocked() {
            return penSeen;
        },
        begin(pointerId, pointerType) {
            if (pointerType === "pen") {
                penSeen = true;
                if (ownerId !== null && ownerType === "touch") {
                    ownerId = pointerId;
                    ownerType = "pen";
                    return { accept: true, preemptedTouch: true };
                }
                if (ownerId !== null && ownerId !== pointerId) {
                    return { accept: false, preemptedTouch: false };
                }
                ownerId = pointerId;
                ownerType = "pen";
                return { accept: true, preemptedTouch: false };
            }
            if (pointerType === "touch" && penSeen) {
                return { accept: false, preemptedTouch: false };
            }
            if (ownerId !== null && ownerId !== pointerId) {
                return { accept: false, preemptedTouch: false };
            }
            ownerId = pointerId;
            ownerType = pointerType;
            return { accept: true, preemptedTouch: false };
        },
        owns(pointerId) {
            return ownerId === pointerId;
        },
        end(pointerId) {
            if (ownerId !== pointerId)
                return false;
            ownerId = null;
            ownerType = null;
            return true;
        },
        cancel() {
            ownerId = null;
            ownerType = null;
        },
    };
}
/**
 * Extended-time policy: a learner with extendedTime never gets a hard cap;
 * otherwise the tutor-requested cap applies with a floor so no task is
 * impossibly short.
 */
export function resolveTaskTimeLimit(profile, requestedMaxSeconds) {
    if (!requestedMaxSeconds)
        return null;
    if (profile.extendedTime)
        return null;
    return Math.max(60, requestedMaxSeconds);
}
//# sourceMappingURL=adaptation.js.map