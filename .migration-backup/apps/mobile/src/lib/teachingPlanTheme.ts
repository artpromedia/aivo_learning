/**
 * Native D01 interest-theme controls for the "My plan today" chip.
 *
 * Thin wrapper over the web learner-interests client (family-svc, LEARNER
 * token only), with no extra state. A control is saved only when the
 * service's re-ranked list shows the requested state for that slug. A
 * transport error, a thrown request or a 200 whose list says otherwise is
 * `failed`, and the caller keeps the previous state. Nothing is cached here:
 * the actor's token decides whose list is read, on every call.
 */
import {
  actOnLearnerInterest,
  getLearnerInterests,
  interestEntryFor,
  usableInterestTheme,
  type LearnerInterestAction,
  type LearnerInterestState,
  type LearnerInterestTheme,
} from "@/lib/api/learner-interests";

export type ThemeControlAction = Extract<LearnerInterestAction, "not_today" | "stop" | "use">;
export type ThemeSaveResult = "paused" | "stopped" | "restored";

const EXPECTED_STATE: Record<ThemeControlAction, LearnerInterestState> = {
  not_today: "paused",
  stop: "stopped",
  use: "active",
};

const RESULT_FOR: Record<LearnerInterestState, ThemeSaveResult> = {
  paused: "paused",
  stopped: "stopped",
  active: "restored",
};

/** The theme the engine may use right now, or null (unreadable, not a learner, none usable). */
export async function readUsableTheme(): Promise<LearnerInterestTheme | null> {
  try {
    const res = await getLearnerInterests();
    return res.status === "success" && res.data ? usableInterestTheme(res.data) : null;
  } catch {
    return null;
  }
}

export async function confirmThemeAction(
  slug: string,
  action: ThemeControlAction,
): Promise<{ kind: "saved"; result: ThemeSaveResult } | { kind: "failed" }> {
  try {
    const res = await actOnLearnerInterest(slug, action);
    const entry = res.status === "success" ? interestEntryFor(res.data, slug) : null;
    if (!entry || entry.state !== EXPECTED_STATE[action]) return { kind: "failed" };
    return { kind: "saved", result: RESULT_FOR[entry.state] };
  } catch {
    return { kind: "failed" };
  }
}
