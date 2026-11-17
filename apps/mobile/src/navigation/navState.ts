/**
 * Native navigation state — a real stack, not a single current-screen string.
 *
 * The shell used to hold `screen: string`. That meant there was no history at
 * all: Android's hardware back button did nothing (the OS closed the app from
 * anywhere, mid-form included), the iOS back affordance had nothing to pop, a
 * push notification that deep-linked three levels in left no way back, and
 * drilling parent → learner → care team → back landed on whatever screen id was
 * set last rather than where the user came from.
 *
 * The model here is the one native users already have in their fingers:
 *
 *   • Every TOP-LEVEL destination (the role's four phone tabs plus everything
 *     in the More menu — i.e. every row the nav registry declares) owns its own
 *     stack, so leaving Messages for Progress and coming back returns to the
 *     thread you had open.
 *   • `trail` is the order those destinations were visited. It is the back
 *     path BETWEEN destinations, so back from a More-menu screen returns to the
 *     tab you launched it from instead of dead-ending.
 *   • Contextual screens (learner detail, tutor stage, IEP create, …) push onto
 *     the ACTIVE destination's stack and pop off it.
 *
 * Every entry carries the context the screen needs (`detail`, `stageTutor`), so
 * popping restores the learner/tutor that entry was rendered with. Restoring
 * only the screen id was the other half of the old bug: back could land on
 * `learner-detail` with a different learner's id still in context.
 *
 * This module is deliberately pure — no React, no storage, no navigation
 * library — so the whole thing is unit-testable and the shell can adopt it
 * without a framework migration that would invalidate the route-parity
 * contract, the deep-link table, or the Maestro flows.
 */
import type { AssessInviteRole, DetailRef } from "@mobile/AppContext";
// Relative + extensioned so the pure node test runner (no Metro alias
// resolution) can load this module — same pattern the __tests__ files use.
import { isValidRouteIntent, routeIntentKey, type RouteIntent } from "../routeParity.ts";

/** Valid values for a restored `detail.assessRole` — anything else is dropped. */
const ASSESS_INVITE_ROLES: ReadonlySet<string> = new Set(["parent", "teacher", "caregiver", "therapist"]);

/** One screen occurrence, with the context it was opened for. */
export interface NavEntry {
  screen: string;
  detail: DetailRef | null;
  stageTutor: string | null;
  /** The full RouteIntent this entry was opened for (ADR 0021), or null for
   *  plain in-app navigation. Persisted (nav v2) and restored by Back, so the
   *  destination re-renders with the exact requested record/subview/query. */
  intent: RouteIntent | null;
}

export interface NavState {
  /** Top-level destination ids, least-recent first. Never empty. */
  trail: string[];
  /** Per-destination screen stacks. Every id in `trail` has a non-empty stack. */
  stacks: Record<string, NavEntry[]>;
}

/** How a navigation is performed. */
export type NavMode =
  /** Default: push onto the active stack (or switch destination for a top-level id). */
  | "push"
  /** Replace the top entry — used when a screen redirects to its real target. */
  | "replace"
  /** Clear all history and start over at this screen (login, logout, role switch). */
  | "reset";

export interface NavigateOptions {
  detail?: DetailRef | null;
  stageTutor?: string | null;
  intent?: RouteIntent | null;
  mode?: NavMode;
  /**
   * Seed-parent semantics for contextual deep links (ADR 0021 R4, handoff
   * §01.4): ensure `screen` is the active destination WITHOUT destroying the
   * history it already holds. Re-tapping the active destination normally pops
   * it to root — correct for a tab tap, catastrophic for a router that only
   * wants "this destination exists under the entry I'm about to push". With
   * `preserveStack`, navigating to the ACTIVE destination is a no-op and
   * switching destinations never re-roots an existing stack.
   */
  preserveStack?: boolean;
}

const entry = (screen: string, o: NavigateOptions = {}): NavEntry => ({
  screen,
  detail: o.detail ?? null,
  stageTutor: o.stageTutor ?? (o.intent?.screen === "stage" ? o.intent.params.tutorId ?? null : null),
  intent: o.intent ?? null,
});

/** A fresh state rooted at `screen` (the role's home). */
export function initialNavState(screen = "home"): NavState {
  return { trail: [screen], stacks: { [screen]: [entry(screen)] } };
}

/** The active top-level destination id. */
export function activeDestination(state: NavState): string {
  return state.trail[state.trail.length - 1];
}

/** The entry currently on screen. */
export function currentEntry(state: NavState): NavEntry {
  const stack = state.stacks[activeDestination(state)];
  return stack[stack.length - 1];
}

/** True when there is anywhere to go back to — a deeper entry, or a previous
 *  destination in the trail. Drives whether a back affordance is rendered and
 *  whether Android's hardware back is consumed rather than closing the app. */
export function canGoBack(state: NavState): boolean {
  return state.stacks[activeDestination(state)].length > 1 || state.trail.length > 1;
}

/**
 * Navigate to `screen`.
 *
 * `topLevel` is the set of destination ids the signed-in role's nav registry
 * declares. Membership decides the semantics, which is what makes back feel
 * native: a top-level id SWITCHES destination (preserving that destination's
 * own stack), anything else PUSHES onto the current destination.
 */
export function navigate(
  state: NavState,
  screen: string,
  topLevel: ReadonlySet<string>,
  options: NavigateOptions = {},
): NavState {
  const mode = options.mode ?? "push";
  if (mode === "reset") return { trail: [screen], stacks: { [screen]: [entry(screen, options)] } };

  const active = activeDestination(state);

  if (mode === "replace") {
    const stack = state.stacks[active];
    return {
      trail: state.trail,
      stacks: { ...state.stacks, [active]: [...stack.slice(0, -1), entry(screen, options)] },
    };
  }

  if (topLevel.has(screen)) {
    // Re-tapping the active destination pops it to its root — the standard
    // "tap the tab you're on to go back to the top" gesture. A seed-parent
    // navigation (`preserveStack`) must NOT trigger that gesture: E2E run 111's
    // deeplink-back-restores-context failed exactly because the router
    // re-selected the active roster destination before every contextual link,
    // popping the prior learner's entry before pushing the next one.
    if (screen === active) {
      if (options.preserveStack) return state;
      const root = state.stacks[screen][0];
      return { trail: state.trail, stacks: { ...state.stacks, [screen]: [root] } };
    }
    // Switching destinations: move it to the end of the trail (so back returns
    // to where we came from) and keep whatever stack it already had. A fresh
    // destination starts at its own root.
    const trail = [...state.trail.filter((id) => id !== screen), screen];
    const existing = state.stacks[screen];
    const stacks = existing ? state.stacks : { ...state.stacks, [screen]: [entry(screen, options)] };
    // An explicit context (e.g. a deep link naming a learner) re-roots the
    // destination so it renders for THAT learner rather than a stale one —
    // unless this is a preserve-stack seed, which only establishes presence.
    if (
      existing &&
      !options.preserveStack &&
      (options.detail !== undefined || options.stageTutor !== undefined || options.intent !== undefined)
    ) {
      return { trail, stacks: { ...state.stacks, [screen]: [entry(screen, options)] } };
    }
    return { trail, stacks };
  }

  // Contextual screen → push onto the active destination.
  const stack = state.stacks[active];
  const top = stack[stack.length - 1];
  const next = entry(screen, options);
  // Re-navigating to the identical screen+context is a no-op rather than a
  // duplicate history entry (double-taps, re-delivered notifications). The
  // intent KEY is part of the identity: quiz A and quiz B — or the same screen
  // with a different subview/query — are DISTINCT entries (ADR 0021).
  if (
    top.screen === next.screen &&
    top.detail?.id === next.detail?.id &&
    top.stageTutor === next.stageTutor &&
    routeIntentKey(top.intent) === routeIntentKey(next.intent)
  ) {
    return state;
  }
  return { trail: state.trail, stacks: { ...state.stacks, [active]: [...stack, next] } };
}

/**
 * Pop one level. Returns null when there is nothing to go back to, which is the
 * signal for Android to let the OS close the app.
 *
 * Leaving a destination discards its stack: coming back to it later should show
 * its root, not a screen the user explicitly backed out of.
 */
export function goBack(state: NavState): NavState | null {
  const active = activeDestination(state);
  const stack = state.stacks[active];
  if (stack.length > 1) {
    return { trail: state.trail, stacks: { ...state.stacks, [active]: stack.slice(0, -1) } };
  }
  if (state.trail.length > 1) {
    const trail = state.trail.slice(0, -1);
    const stacks = { ...state.stacks };
    delete stacks[active];
    return { trail, stacks };
  }
  return null;
}

/**
 * Drop every destination whose screen the role may no longer reach, and
 * re-root if the active one went away.
 *
 * Called after a role switch, a learner-access revocation, and on restoring a
 * persisted route: a stack entry is not authority, so anything that is no
 * longer a declared destination for the CURRENT role is removed rather than
 * rendered. `contextual` are the non-registry screens the role can legitimately
 * push (learner detail, stage, IEP editors …).
 */
export function pruneForRole(
  state: NavState,
  topLevel: ReadonlySet<string>,
  contextual: ReadonlySet<string>,
  home = "home",
): NavState {
  const stacks: Record<string, NavEntry[]> = {};
  const trail: string[] = [];
  for (const id of state.trail) {
    if (!topLevel.has(id)) continue;
    const kept = (state.stacks[id] ?? []).filter(
      (e, i) => i === 0 || topLevel.has(e.screen) || contextual.has(e.screen),
    );
    if (kept.length === 0) continue;
    stacks[id] = kept;
    trail.push(id);
  }
  if (trail.length === 0) return initialNavState(home);
  return { trail, stacks };
}

// ---------------------------------------------------------------------------
// Persistence
// ---------------------------------------------------------------------------

/** The serializable shape written to storage. Versioned so a change to the
 *  model migrates (v1 → v2) or discards old state instead of mis-restoring it.
 *  v2 added the per-entry RouteIntent (ADR 0021). */
interface PersistedNav {
  v: 1 | 2;
  trail: string[];
  stacks: Record<string, NavEntry[]>;
}

export function serializeNav(state: NavState): string {
  return JSON.stringify({ v: 2, trail: state.trail, stacks: state.stacks } satisfies PersistedNav);
}

/**
 * Parse persisted navigation. Returns null for anything unrecognised — a
 * restore is a convenience, never a reason to render an unvalidated screen.
 * The caller must still run `pruneForRole` against the CURRENT session's role.
 *
 *   • v1 payloads migrate safely: entries restore with `intent: null` (the
 *     screens fall back to their in-screen context exactly as they did
 *     before intents existed).
 *   • v2 payloads validate every persisted intent structurally
 *     (isValidRouteIntent). ANY invalid/tampered intent rejects the whole
 *     restore — the shell then starts at the signed-in role's home, which is
 *     always safe, rather than rendering unvalidated route context.
 */
export function deserializeNav(raw: string | null | undefined): NavState | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as PersistedNav;
    if (!parsed || (parsed.v !== 1 && parsed.v !== 2) || !Array.isArray(parsed.trail) || parsed.trail.length === 0) return null;
    if (!parsed.stacks || typeof parsed.stacks !== "object") return null;
    const stacks: Record<string, NavEntry[]> = {};
    for (const id of parsed.trail) {
      const stack = parsed.stacks[id];
      if (!Array.isArray(stack) || stack.length === 0) return null;
      const restored: NavEntry[] = [];
      for (const e of stack) {
        const rawDetail = e?.detail as DetailRef | null | undefined;
        const assessRole =
          rawDetail && typeof rawDetail.assessRole === "string" && ASSESS_INVITE_ROLES.has(rawDetail.assessRole)
            ? (rawDetail.assessRole as AssessInviteRole)
            : undefined;
        const startAt = rawDetail?.startAt === "consent" ? "consent" : undefined;
        const rawIntent = (e as { intent?: unknown } | null | undefined)?.intent ?? null;
        if (parsed.v === 2 && rawIntent !== null && !isValidRouteIntent(rawIntent)) {
          // Tampered or structurally stale route context: collapse the whole
          // restore to home instead of guessing at a partial trail.
          return null;
        }
        restored.push({
          screen: String(e?.screen ?? ""),
          detail:
            rawDetail && typeof rawDetail === "object" && typeof rawDetail.id === "string"
              ? {
                  kind: "learner" as const,
                  id: rawDetail.id,
                  title: String(rawDetail.title ?? ""),
                  ...(assessRole ? { assessRole } : {}),
                  ...(startAt ? { startAt } : {}),
                }
              : null,
          stageTutor: typeof e?.stageTutor === "string" ? e.stageTutor : null,
          intent: parsed.v === 2 && isValidRouteIntent(rawIntent) ? rawIntent : null,
        });
      }
      stacks[id] = restored;
      if (stacks[id].some((e) => !e.screen)) return null;
    }
    return { trail: [...parsed.trail], stacks };
  } catch {
    return null;
  }
}
