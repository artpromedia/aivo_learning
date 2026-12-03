/**
 * What the public `/focus` page shows on the environment a run targets.
 *
 * The page follows three settings of its environment
 * (apps/web/src/app/(marketing)/focus/page.tsx): the fleet flag
 * AIVO_FEATURE_FOCUS_SESSIONS, the global kill switch AIVO_KILL_FOCUS and the
 * flag's own kill switch AIVO_KILL_FOCUS_SESSIONS. Flag on and neither switch
 * pulled, it is the product page; otherwise it says Focus is not available.
 * The flag differs by environment on purpose. The staging overlay turns it
 * on because the strict-lock journey needs real browser Focus starts; the
 * production values keep it off. A check of that page therefore has to be
 * told which state its target is in. It must not guess from the host name,
 * and it must not accept either state.
 */
export type FocusPublicState = "available" | "unavailable";

export const FOCUS_PUBLIC_STATE_ENV = "E2E_FOCUS_PUBLIC_STATE";

const STATES: readonly FocusPublicState[] = ["available", "unavailable"];

/**
 * The declared state, read when the check runs. Throws when the variable is
 * unset or holds anything but the two states, so a run that was never told
 * what to expect fails on that, not on a page assertion.
 */
export function focusPublicState(env: Record<string, string | undefined> = process.env): FocusPublicState {
  const raw = env[FOCUS_PUBLIC_STATE_ENV];
  const value = raw?.trim().toLowerCase();
  if (value && (STATES as readonly string[]).includes(value)) return value as FocusPublicState;
  throw new Error(
    `${FOCUS_PUBLIC_STATE_ENV} must be "available" or "unavailable": what the public /focus page shows on the ` +
      `environment under test (available where the fleet Focus flag is on, unavailable where it is off). ` +
      (raw === undefined || raw.trim() === "" ? "It is not set." : "The value given is neither."),
  );
}
