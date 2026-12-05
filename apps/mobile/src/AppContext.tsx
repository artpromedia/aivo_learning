import * as React from "react";
// Aliased: this file's context-state interface is already named AppState.
import { AppState as RNAppState, BackHandler } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import type { Role } from "@mobile/shared";
import { useLaunch } from "./launch/launchContext";
import { signIn as authSignIn, verifyMfa as authVerifyMfa, pinLogin as authPinLogin, signOut as authSignOut, restoreSession, whenClerkReady, consumePersistenceCleared, ensureFreshToken, accessTokenExpiresAt, setActiveRole as authSetActiveRole, currentActiveRole, acceptInviteWithPassword as authAcceptInvite, type AuthUser, type SignInResult, type AcceptInviteResult } from "@mobile/auth";
import { todayHintCache } from "@mobile/lib/todayCache";
import { purgeNativeStageJournals } from "@mobile/lib/stageJournalStorage";
import { rememberDeviceFamily } from "@mobile/familyDevice";
import { resetPushRegistration } from "@mobile/push";
import { noteScreenContext } from "@mobile/crashReport";
import { beginSignOutTeardown, flushAccountDurableQueues, iepCanonicalCache, learningProfileCache, setDurableAccount, startOutboxAutoFlush } from "@mobile/lib/offline";
import { IEP_CREATE_DRAFT_KEY } from "@mobile/lib/iepCanonicalCache";
import {
  activeDestination,
  canGoBack as canGoBackOf,
  currentEntry,
  goBack as goBackIn,
  initialNavState,
  navigate as navigateIn,
  serializeNav,
  type NavigateOptions,
  type NavState,
} from "@mobile/navigation/navState";
import { contextualScreens, topLevelScreens } from "@mobile/navigation/destinations";
import {
  attemptNavRestore,
  invalidatePersistedNav,
  isPersistableNav,
  navStateKey,
  SessionNavAuthority,
  type SessionOrigin,
} from "@mobile/navigation/sessionLifecycle";
import { accountEntryEnabled } from "@mobile/accountEntry";
import { activationV2Enabled } from "@mobile/features/activation-v2/flag";
import { navIntent, type RouteIntent } from "@mobile/routeParity";
import { commandLedger } from "@mobile/routeCommand";
import {
  savePendingLink,
  clearPendingLink,
  savePendingInviteToken,
  clearPendingInviteToken,
  type PendingDeepLink,
} from "@mobile/pendingLink";
import { emitNavEvent } from "@mobile/navTelemetry";
import { normalizeLaunchState, launchDecisionEvent, type LaunchInput } from "@aivo/ui-state-contracts";
// Type-only import (erased at runtime) — the guard decision logic itself
// lives in src/focus/focusGuard.ts and registers through the interceptor.
import type { FocusNavAttempt } from "@mobile/focus/focusGuard";

export type { FocusNavAttempt } from "@mobile/focus/focusGuard";

/** P04: how often a signed-in app replays its durable outbox while it stays in the foreground. */
const OUTBOX_REPLAY_INTERVAL_MS = 20_000;
export const LEARNING_EXPERIENCE_HANDOFF_KEY = "lx:adult-handoff";

/**
 * A deep link that arrived before it could be routed (signed out, or awaiting
 * a role switch). The ENTIRE link context is held — segments, query, fragment,
 * source, receipt time — so the post-auth resolution builds the same
 * RouteIntent the link would have produced had the user been signed in
 * (ADR 0021; nothing is reduced to bare segments). The canonical shape lives
 * in pendingLink.ts, which also persists the hold across process death
 * (rule R6): single-use, TTL-bounded, cleared on sign-out.
 */
export type { PendingDeepLink } from "@mobile/pendingLink";

export type Scenario = "populated" | "empty" | "error";

// The per-user+role persisted-trail key (`navStateKey`) and the session
// lifecycle rules that govern it live in navigation/sessionLifecycle.ts.

/**
 * The guardian's learner choice survives app restarts.
 *
 * It used to be plain state: a parent of two children picked their second
 * child, backgrounded the app, came back, and was silently reading the first
 * child's sessions again. Stored per user so two guardians sharing a device
 * never inherit each other's selection, and re-checked against the server's
 * authorized list on every scoped read.
 */
const activeLearnerKey = (userId: string) => `aivo.activeLearner.${userId}`;

/** Care-team roles an assessment invite can be accepted under — "parent" is a
 *  co-parent/guardian seat, routed to the PARENT instrument. */
export type AssessInviteRole = "parent" | "teacher" | "caregiver" | "therapist";

/** A detail target (e.g. the learner whose profile is open), set when drilling in from a roster. */
export interface DetailRef {
  kind: "learner";
  id: string;
  title: string;
  /** The role an assessment invite was accepted under — carried to the
   *  assessment screen so the submission's `relationship` reflects the invited
   *  role rather than whatever the session's active role happens to be. */
  assessRole?: AssessInviteRole;
  startAt?: "consent";
}

type LaunchSession = "pending" | "provider" | "renewing" | "ready" | "storage" | "unavailable";
interface AppState {
  launchSession: LaunchSession;
  launchNavigationReady: boolean;
  restartSignIn: () => void;
  /** The signed-in role, or null when on the login screen. The app is gated to this one role. */
  authRole: Role | null;
  /** Real authenticated user (id / role / tenant). Set by every sign-in path;
   *  null only while signed out — there is no tokenless session. */
  currentUser: AuthUser | null;
  /** Real sign-in (adult email/password). Resolves the Result so the screen can surface errors
   *  — including `mfaPending`, which the Login screen turns into the code-entry step. */
  signIn: (email: string, password: string) => Promise<SignInResult>;
  /** Step 2 of an MFA sign-in: verify the code for the pending challenge. Establishes the
   *  session (identical to signIn success) ONLY when identity-svc accepts the code. */
  verifyMfa: (mfaToken: string, code: string) => Promise<SignInResult>;
  /** Real learner PIN sign-in (identity-svc via BFF). Fails closed — no demo entry. */
  signInLearner: (parentId: string, learnerId: string, pin: string) => Promise<SignInResult>;
  /**
   * Final hand-off from the Clerk flow (ADR 0022): the exchange interstitial
   * has ALREADY established + persisted the AIVO session via
   * `exchangeClerkSession`; this flips the app into the signed-in state with
   * the exact same nav/role/family bootstrapping as `signIn` — a Clerk session
   * and a password session are indistinguishable from here on.
   * `parentOnboarding` routes a brand-new parent into onboarding.
   */
  completeClerkSignIn: (user: AuthUser, opts?: { parentOnboarding?: boolean }) => void;
  logout: () => void;
  /** Sign-out lifecycle (doc 04): true while the local teardown runs — the
   *  scrim (auth-signout-progress) blocks double-taps, then signed-out. */
  signingOut: boolean;
  /** One-time secure-persistence-cleared note (doc 04): the cold launch found
   *  unreadable persisted state and treated it as signed out. Cleared by
   *  ackPersistenceCleared once the sign-in screen has said so. */
  persistenceCleared: boolean;
  ackPersistenceCleared: () => void;
  /** All roles the signed-in user may act as (ADR 0020 multi-role). One entry when single-role. */
  availableRoles: Role[];
  /** Switch the active role (sends the x-aivo-active-role header; server re-validates + re-scopes). */
  switchRole: (r: Role) => Promise<void>;
  role: Role; // convenience: authRole ?? "learner" (never read before login)
  /** The screen on top of the active destination's stack. */
  screen: string;
  /** Navigate to `s`, inheriting the current entry's learner/tutor context.
   *  Compatibility surface for the many call sites that pair it with
   *  `setDetail`; new code should prefer `navigate` and pass context in one go. */
  setScreen: (s: string) => void;
  /**
   * Push (or switch to) `screen` with an explicit context.
   *
   * Preferred over setScreen+setDetail because the context travels WITH the
   * history entry: popping back restores the learner that entry was rendered
   * for instead of whatever was set globally afterwards.
   */
  navigate: (screen: string, options?: NavigateOptions) => void;
  /** Pop one level. Returns false when there was nothing to pop (Android then
   *  lets the OS close the app). */
  goBack: () => boolean;
  /** Whether a back affordance should render / hardware back is consumed. */
  canGoBack: boolean;
  /** The active top-level destination — what the tab bar and rail highlight,
   *  so a contextual screen keeps its parent tab selected. */
  activeTab: string;
  /**
   * Block back navigation while a screen holds unsaved work.
   *
   * The screen registers a predicate; when it returns a message, `goBack`
   * (including Android hardware back) hands that message to the confirm
   * handler instead of discarding the edit silently.
   */
  /** `onBlocked`, when given, replaces the shared confirm sheet for this
   *  guard (e.g. the lesson's own end-early sheet). */
  registerNavGuard: (id: string, guard: () => string | null, onBlocked?: (proceed: () => void) => void) => () => void;
  /** Set by the shell: shows the "discard changes?" prompt for a blocked back. */
  setNavConfirm: (fn: ((message: string, proceed: () => void) => void) | null) => void;
  /**
   * AIVO Focus route interceptor (Phase 13). ONE registered function is
   * consulted before every navigation-shaped action — navigate/setScreen
   * (incl. deep-link and push-routed intents), goBack (hardware/predictive
   * back included), logout, role switch and session-expiry routing.
   * Returning false consumes the attempt (the guard emits its own blocked
   * event); with no interceptor registered everything proceeds unchanged.
   */
  registerRouteInterceptor: (fn: (attempt: FocusNavAttempt) => boolean) => () => void;
  /** Consult the interceptor directly (the shell uses this for external links). */
  interceptNav: (attempt: FocusNavAttempt) => boolean;
  /**
   * Re-issue the ROUTED intent (deep link / push tap) the interceptor last
   * parked. The Focus agent blocks routed intents while its boot recovery is
   * still settling (focusGuard `recovery_pending`); the shell's cold-start
   * replay of a held link can land inside that window, and a parked intent
   * that is merely dropped is the nightly's "cold /quiz/<id> → learner home"
   * (run 34434510318). The agent calls this once recovery has settled; the
   * re-issued navigation goes through the interceptor again, so a genuinely
   * protected session still parks it for good. No-op when nothing is parked.
   */
  replayParkedRoutedIntent: () => void;
  detail: DetailRef | null;
  setDetail: (d: DetailRef | null) => void;
  /** The RouteIntent the current entry was opened for (null for plain nav). */
  intent: RouteIntent | null;
  /** A link held for after sign-in / role switch — full context, not segments. */
  pendingDeepLink: PendingDeepLink | null;
  setPendingDeepLink: (l: PendingDeepLink | null) => void;
  /** Token from an `accept-invite` deep link, pending acceptance. Cleared after the invite surface handles it. */
  pendingInviteToken: string | null;
  setPendingInviteToken: (t: string | null, receivedAt?:string, revision?:string) => void;
  /** Token from a `reset-password` deep link, pending redemption. Cleared after the reset surface handles it. */
  pendingResetToken: string | null;
  setPendingResetToken: (t: string | null) => void;
  /** Accept a password-based identity invite (new staff/guardian): create/activate
   *  the account and sign in, then send guardians to their verified workspaces. */
  acceptPasswordInvite: (token: string, password: string) => Promise<AcceptInviteResult>;
  /** Tutor key for the next TutorStage open (set when a learner taps a tutor). */
  stageTutor: string;
  setStageTutor: (t: string) => void;
  /** Multi-learner families: the learner currently in view on guardian
   *  surfaces (Sessions/Calendar/Reports/Progress/…). Null → first learner.
   *  Selection follows the guardian across screens; reads stay re-authorized
   *  server-side per learner. */
  activeLearnerId: string | null;
  setActiveLearnerId: (id: string | null) => void;
  /** True when the last foreground token check returned "stale" or could not verify current authority (offline/transient refresh failure). Sensitive legal/IEP/profile writes require reconnection while true. */
  authorityUnverified: boolean;
  scenario: Scenario;
  setScenario: (s: Scenario) => void;
}

const Ctx = React.createContext<AppState | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const { attempt } = useLaunch();
  const [launchSession, setLaunchSession] = React.useState<LaunchSession>("pending");
  const sessionComplete = React.useRef(false);
  const [providerRevision, setProviderRevision] = React.useState(0);
  const [resolvedNav, setResolvedNav] = React.useState<string | null>(null);
  const [resolvedLearner, setResolvedLearner] = React.useState<string | null>(null);
  const [authRole, setAuthRole] = React.useState<Role | null>(null);
  const [currentUser, setCurrentUser] = React.useState<AuthUser | null>(null);
  const [nav, setNav] = React.useState<NavState>(() => initialNavState("home"));
  const [learnerSelection, setLearnerSelection] = React.useState<{ userId: string; id: string } | null>(null);
  const activeLearnerId = learnerSelection?.userId === currentUser?.userId ? learnerSelection?.id ?? null : null;
  const activeLearnerIdRef = React.useRef<string | null>(null);
  activeLearnerIdRef.current = activeLearnerId;
  const learnerSelectionRevision = React.useRef(0);
  const learnerSelectionWrites = React.useRef<Promise<void>>(Promise.resolve());
  const resetLearnerSelection = React.useCallback(() => {
    learnerSelectionRevision.current += 1;
    setLearnerSelection(null);
  }, []);
  const [authorityUnverified, setAuthorityUnverified] = React.useState(false);
  const [scenario, setScenario] = React.useState<Scenario>("populated");
  const [signingOut, setSigningOut] = React.useState(false);
  const [persistenceCleared, setPersistenceCleared] = React.useState(false);
  const ackPersistenceCleared = React.useCallback(() => setPersistenceCleared(false), []);
  const [pendingInviteToken, setPendingInviteTokenState] = React.useState<string | null>(null);
  const [pendingResetToken, setPendingResetToken] = React.useState<string | null>(null);
  const [pendingDeepLink, setPendingDeepLinkState] = React.useState<PendingDeepLink | null>(null);

  // Rule R6 (handoff §01.1): the pre-auth hold must survive process death.
  // Both setters mirror the in-memory hold into SecureStore; the persisted
  // copy is single-use + TTL-bounded (pendingLink.ts) and cleared on sign-out.
  const setPendingDeepLink = React.useCallback((l: PendingDeepLink | null) => {
    setPendingDeepLinkState(l);
    if (l) void savePendingLink(l);
    else void clearPendingLink();
  }, []);
  const inviteHold=React.useRef<{token:string;receivedAt:string;revision?:string}|null>(null);
  const setPendingInviteToken = React.useCallback((t: string | null, receivedAt?:string, revision?:string) => {
    setPendingInviteTokenState(t);
    if(t) {
      const previous=inviteHold.current?.token===t?inviteHold.current:null;
      const hold={token:t,receivedAt:receivedAt??previous?.receivedAt??new Date().toISOString(),revision:revision??previous?.revision};
      inviteHold.current=hold;void savePendingInviteToken(t,hold.receivedAt,hold.revision);
    } else {inviteHold.current=null;void clearPendingInviteToken();}

  }, []);
  React.useEffect(() => {
    if (!authRole) return;
    void AsyncStorage.getItem(LEARNING_EXPERIENCE_HANDOFF_KEY).then((raw) => {
      if (!raw) return;
      void AsyncStorage.removeItem(LEARNING_EXPERIENCE_HANDOFF_KEY);
      try {
        const handoff = JSON.parse(raw) as PendingDeepLink;
        const age = Date.now() - Date.parse(handoff.receivedAt);
        if (!Array.isArray(handoff.segments) || age < 0 || age > 15 * 60 * 1000) return;
        setPendingDeepLink(handoff);
      } catch {
        return;
      }
    }).catch(() => undefined);
  }, [authRole, currentUser?.userId, setPendingDeepLink]);
  // Ref mirror for the launch-decision emission below: the restore effect must
  // read the CURRENT hold without re-running on hold changes.
  const pendingInviteTokenRef = React.useRef<string | null>(null);
  React.useEffect(() => {
    pendingInviteTokenRef.current = pendingInviteToken;
  }, [pendingInviteToken]);

  /**
   * S5 launch normalizer (design/e2e-state-contracts doc 07/08 §5): the same
   * pure decision table the suites verify, evaluated on the REAL inputs at
   * the moment a signed-in launch decision concludes, and emitted as the
   * `launch_decision` breadcrumb — so tests and crash reports read the
   * decision instead of inferring it from rendered pixels. The normalizer
   * adds no surface: the landing screen's existing root id is the proof.
   */
  const emitLaunchDecision = React.useCallback(
    (i: { origin: SessionOrigin | null; role: Role; heldInvite: string | null; restoreOutcome: LaunchInput["restoreOutcome"] }) => {
      const input: LaunchInput<Role> = {
        session: { valid: true, role: i.role },
        origin: (i.origin ?? null) as LaunchInput["origin"],
        heldInvite: i.heldInvite ? { token: i.heldInvite } : null,
        restoreOutcome: i.restoreOutcome,
        online: true,
      };
      const e = launchDecisionEvent(input, normalizeLaunchState(input));
      emitNavEvent("launch_decision", { origin: e.origin, decision: e.decision, restoreOutcome: e.restoreOutcome });
    },
    [],
  );

  // ── Navigation ───────────────────────────────────────────────────────────
  // `screen`/`detail`/`stageTutor` are DERIVED from the stack's top entry, so a
  // pop restores the context that entry was rendered with rather than whatever
  // was assigned globally afterwards.
  const entry = currentEntry(nav);
  const screen = entry.screen;
  const detail = entry.detail;
  const intent = entry.intent;
  const stageTutor = entry.stageTutor ?? "sage";
  const activeTab = activeDestination(nav);
  const canGoBack = canGoBackOf(nav);

  const navRole: Role = authRole ?? "learner";
  const topLevel = React.useMemo(() => topLevelScreens(navRole), [navRole]);

  // Keep the crash reporter's ambient context current so a global (non-render)
  // error still says WHICH surface it fired on. Code-owned identifiers only —
  // the screen id and the coarse role label, never a user id.
  React.useEffect(() => {
    noteScreenContext(screen, authRole);
  }, [screen, authRole]);

  // ── AIVO Focus route interceptor (single slot; see AppState docs) ────────
  const routeInterceptor = React.useRef<((attempt: FocusNavAttempt) => boolean) | null>(null);
  /** The routed intent the interceptor last parked — see replayParkedRoutedIntent. */
  const parkedRoutedIntentRef = React.useRef<{ target: string; options: NavigateOptions } | null>(null);
  /** True only inside a replay: an intent the guard parks AGAIN is dropped, not re-held. */
  const replayingParkedRef = React.useRef(false);
  const registerRouteInterceptor = React.useCallback(
    (fn: (attempt: FocusNavAttempt) => boolean) => {
      routeInterceptor.current = fn;
      return () => {
        if (routeInterceptor.current === fn) routeInterceptor.current = null;
      };
    },
    [],
  );
  const interceptNav = React.useCallback((attempt: FocusNavAttempt): boolean => {
    const fn = routeInterceptor.current;
    if (!fn) return true;
    try {
      return fn(attempt);
    } catch {
      return true; // a broken guard must never brick navigation
    }
  }, []);

  // ── Session/navigation authority (run 33147208992 repair) ────────────────
  // Every session declares its ORIGIN (cold restore vs explicit sign-in vs
  // role switch) and every change of navigation authority bumps a monotonic
  // EPOCH; every explicit navigation bumps a monotonic GENERATION. The async
  // persisted-nav restore below captures both at start and only applies when
  // neither has moved — the structural guarantee that a delayed SecureStore
  // read can never overwrite a newer route, and that ONLY a cold restore may
  // resume a persisted trail. Precedence is decided by data, not by effect
  // ordering (handoff §01.3 / Prompt 3 defect 1).
  const authority = React.useRef(new SessionNavAuthority());

  // Unsaved-work guards. A screen registers a predicate; a blocked back is
  // handed to the shell's confirm handler rather than dropping the edit.
  const guards = React.useRef(new Map<string, { guard: () => string | null; onBlocked?: (proceed: () => void) => void }>());
  const navConfirm = React.useRef<((message: string, proceed: () => void) => void) | null>(null);
  const registerNavGuard = React.useCallback((id: string, guard: () => string | null, onBlocked?: (proceed: () => void) => void) => {
    const entry = { guard, onBlocked };
    guards.current.set(id, entry);
    return () => { if (guards.current.get(id) === entry) guards.current.delete(id); };
  }, []);
  // RT-12: ONE leave check for back, tab/rail/drawer taps, sign-out and role
  // switch. A fired guard asks first and runs `then` only on confirm; the
  // confirmed `then` runs with guards bypassed so it cannot re-prompt.
  // Without a confirm handler mounted we refuse rather than drop the edit.
  const leaveConfirmed = React.useRef(false);
  /** True when a guard fired: `then` now waits for the confirm. */
  const leaveBlocked = React.useCallback((then: () => void): boolean => {
    if (leaveConfirmed.current) return false;
    for (const { guard, onBlocked } of guards.current.values()) {
      const message = guard();
      if (!message) continue;
      const proceed = () => {
        leaveConfirmed.current = true;
        try { then(); } finally { leaveConfirmed.current = false; }
      };
      if (onBlocked) onBlocked(proceed);
      else navConfirm.current?.(message, proceed);
      return true;
    }
    return false;
  }, []);
  const confirmLeave = React.useCallback((then: () => void): boolean => {
    if (leaveBlocked(then)) return false;
    then();
    return true;
  }, [leaveBlocked]);
  const setNavConfirm = React.useCallback((fn: ((message: string, proceed: () => void) => void) | null) => {
    navConfirm.current = fn;
  }, []);

  const navigate = React.useCallback(
    (target: string, options: NavigateOptions = {}) => {
      // Routed intents (deep links, push taps) declare their source; plain
      // in-app navigation is "navigate". The Focus guard fails closed on all.
      const source = options.intent?.source;
      const kind =
        source === "push"
          ? ("push_route" as const)
          : source === "universal_link" || source === "custom_scheme"
            ? ("deep_link" as const)
            : ("navigate" as const);
      if (!interceptNav({ kind, targetScreen: target })) {
        emitNavEvent("route_intent_parked", { reason: "focus_mode", screen: target });
        // A ROUTED intent is held (latest wins) so the Focus agent can re-issue
        // it once its boot recovery settles; plain in-app navigation is not,
        // and a re-issued intent the guard parks again is dropped for good.
        if (options.intent && kind !== "navigate" && !replayingParkedRef.current) {
          parkedRoutedIntentRef.current = { target, options };
        }
        return;
      }
      if (kind === "navigate" && leaveBlocked(() => navigate(target, options))) return;
      authority.current.noteExplicitNavigation();
      if (options.intent) {
        emitNavEvent("route_intent_applied", { source: options.intent.source, screen: target });
        const ageDays = (Date.now() - Date.parse(options.intent.receivedAt)) / 86_400_000;
        if (Number.isFinite(ageDays) && ageDays > 30) {
          emitNavEvent("route_intent_stale", { ageDays: Math.round(ageDays) });
        }
      }
      setNav((prev) => {
        const next = navigateIn(prev, target, topLevel, options);
        if (next === prev && options.intent) emitNavEvent("route_intent_deduped", { screen: target });
        return next;
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `navigate` re-enters itself only after confirm
    [topLevel, interceptNav, leaveBlocked],
  );

  const replayParkedRoutedIntent = React.useCallback(() => {
    const held = parkedRoutedIntentRef.current;
    if (!held) return;
    parkedRoutedIntentRef.current = null;
    if (!authRole) return; // the session that received the link is gone
    replayingParkedRef.current = true;
    try {
      navigate(held.target, held.options);
    } finally {
      replayingParkedRef.current = false;
    }
  }, [authRole, navigate]);

  // Compatibility: setScreen carries the CURRENT entry's context forward, which
  // is what the long-standing `setDetail(...); setScreen(...)` pairing relies on.
  const setScreen = React.useCallback(
    (target: string) => {
      if (!interceptNav({ kind: "navigate", targetScreen: target })) return;
      confirmLeave(() => {
        authority.current.noteExplicitNavigation();
        setNav((prev) => {
          const top = currentEntry(prev);
          return navigateIn(prev, target, topLevel, { detail: top.detail, stageTutor: top.stageTutor });
        });
      });
    },
    [topLevel, interceptNav, confirmLeave],
  );

  const setDetail = React.useCallback((d: DetailRef | null) => {
    setNav((prev) => {
      const active = activeDestination(prev);
      const stack = prev.stacks[active];
      const top = stack[stack.length - 1];
      if (
        top.detail?.id === d?.id &&
        top.detail?.title === d?.title &&
        top.detail?.assessRole === d?.assessRole &&
        top.detail?.startAt === d?.startAt
      ) return prev;
      return {
        trail: prev.trail,
        stacks: { ...prev.stacks, [active]: [...stack.slice(0, -1), { ...top, detail: d }] },
      };
    });
  }, []);

  const setStageTutor = React.useCallback((tutor: string) => {
    setNav((prev) => {
      const active = activeDestination(prev);
      const stack = prev.stacks[active];
      const top = stack[stack.length - 1];
      if (top.stageTutor === tutor) return prev;
      return {
        trail: prev.trail,
        stacks: { ...prev.stacks, [active]: [...stack.slice(0, -1), { ...top, stageTutor: tutor }] },
      };
    });
  }, []);

  const popNow = React.useCallback(() => {
    authority.current.noteExplicitNavigation();
    setNav((prev) => goBackIn(prev) ?? prev);
  }, []);

  /** Drop ALL history and start again at home. Every session transition
   *  (sign-in, sign-out, role switch) uses this: pushing "home" onto the
   *  previous session's stack would leave another user's — or another role's —
   *  screens one back-press away. Bumps the authority epoch: a nav reset IS a
   *  new navigation authority, so any in-flight persisted-trail read dies. */
  const resetNav = React.useCallback(() => {
    authority.current.noteNavigationReset();
    guards.current.clear();
    setNav(initialNavState("home"));
  }, []);

  const goBack = React.useCallback((): boolean => {
    if (!canGoBackOf(nav)) return false;
    // Focus guard first (hardware/predictive back included): a blocked back
    // is CONSUMED (never falls through to the OS closing the app) and the
    // guard surfaces its own supportive event.
    const popped = goBackIn(nav);
    const backTarget = popped ? currentEntry(popped).screen : null;
    if (!interceptNav({ kind: "back", targetScreen: backTarget })) return true;
    confirmLeave(popNow);
    return true;
  }, [nav, popNow, interceptNav, confirmLeave]);

  // Android hardware back. Returning true consumes the press; returning false
  // at the root lets the OS close the app, which is the behaviour users expect.
  React.useEffect(() => {
    if (!authRole) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => goBack());
    return () => sub.remove();
  }, [authRole, goBack]);

  // Restore the last route for this user+role — but ONLY when this session is
  // a cold restore. An explicit sign-in (password, PIN, MFA, invite accept) and
  // a role switch start at the canonical role home: restoring the previous
  // session's trail after an explicit sign-in is exactly how unrelated E2E
  // journeys — and real household members sharing a device — all began on the
  // same stale homework-session screen (run 33147208992; iOS Keychain survives
  // clearState).
  //
  // PRECEDENCE (handoff §01.3, R3): a persisted restore is rung P3. Rungs P1
  // (launch intent) and P2 (held pre-auth link) apply through `navigate`,
  // which bumps the authority's generation — so if ANY explicit navigation
  // landed while the SecureStore read was in flight, or the session itself
  // changed (epoch), the read's result is stale and is DROPPED rather than
  // merged. Role home (P4) is simply the initial state when neither an intent
  // nor a restorable trail exists.
  //
  // `restoreDecision` additionally gates PERSISTENCE: nothing is written for a
  // key until the restore decision for that key has completed, so the initial
  // "home" state can never overwrite a trail we are still deciding whether to
  // restore.
  const restoreDecision = React.useRef<{ key: string; decided: boolean } | null>(null);
  React.useEffect(() => {
    const userId = currentUser?.userId;
    if (!userId || !authRole) return;
    const key = navStateKey(userId, authRole);
    if (restoreDecision.current?.key === key && restoreDecision.current.decided) return;
    if (!authority.current.mayRestorePersistedNav()) {
      // Explicit sign-in / role switch: the fresh role home IS the navigation
      // authority. The decision is complete without touching storage, and the
      // persist effect below may begin (overwriting the stale trail is the
      // correct outcome for a new explicit session).
      restoreDecision.current = { key, decided: true };
      setResolvedNav(key);
      emitNavEvent("nav_source", { rung: "P4" });
      emitLaunchDecision({ origin: authority.current.origin, role: authRole, heldInvite: pendingInviteTokenRef.current, restoreOutcome: null });
      return;
    }
    if (restoreDecision.current?.key === key) return; // read already in flight
    restoreDecision.current = { key, decided: false };
    let alive = true;
    void attemptNavRestore({
      authority: authority.current,
      key,
      read: (k) => SecureStore.getItemAsync(k),
      topLevel: topLevelScreens(authRole),
      contextual: contextualScreens(authRole),
    }).then((outcome) => {
      // The decision completed — persistence may begin — even when the result
      // itself is stale (`alive` false / superseded).
      if (restoreDecision.current?.key === key) restoreDecision.current = { key, decided: true };
      if (!alive) return;
      setResolvedNav(key);
      if (outcome.kind === "restored") {
        setNav(outcome.nav);
        emitNavEvent("nav_source", { rung: "P3" });
        emitLaunchDecision({ origin: authority.current.origin, role: authRole, heldInvite: pendingInviteTokenRef.current, restoreOutcome: outcome });
      } else if (outcome.kind === "superseded") {
        // A newer route (launch intent, held link, user tap) or a newer
        // session won while the read was in flight — restoring now would
        // overwrite it (the cold-quiz-link → learner-home defect from E2E
        // run 111, and the stale-homework-session defect from run 33147208992).
        emitNavEvent("route_intent_dropped", { reason: "restore_superseded" });
      } else if (outcome.kind === "nothing_persisted") {
        emitNavEvent("nav_source", { rung: "P4" });
      }
      // "unavailable": storage unreadable — start at home, which is always valid.
      if (outcome.kind !== "restored") {
        emitLaunchDecision({ origin: authority.current.origin, role: authRole, heldInvite: pendingInviteTokenRef.current, restoreOutcome: outcome });
      }
    });
    return () => { alive = false; };
  }, [currentUser?.userId, authRole, emitLaunchDecision]);

  // Persist it. Skipped until the restore DECISION for this key has completed
  // (never overwrite a trail we may be about to restore), and skipped while a
  // transient surface (deep-link recovery) is on top — those must never become
  // a relaunch destination.
  React.useEffect(() => {
    const userId = currentUser?.userId;
    if (!userId || !authRole) return;
    const key = navStateKey(userId, authRole);
    if (restoreDecision.current?.key !== key || !restoreDecision.current.decided) return;
    if (!isPersistableNav(nav)) return;
    void SecureStore.setItemAsync(key, serializeNav(nav)).catch(() => {});
  }, [nav, currentUser?.userId, authRole]);

  // Cold restoration never exposes an expired token or a prior user's trail.
  React.useEffect(() => {
    if (sessionComplete.current) return;
    let alive = true;
    let issue: "storage" | "provider" | "unavailable" | null = null;
    setLaunchSession("pending");
    restoreSession((reason) => {
      if (!alive) return;
      if (reason === "renewing") setLaunchSession("renewing");
      else issue = reason;
    }, () => alive).then((u) => {
      if (!alive) return;
      if (!u && consumePersistenceCleared()) setPersistenceCleared(true);
      if (issue) { setLaunchSession(issue); return; }
      sessionComplete.current = true;
      if (u && authority.current.origin === null) {
        authority.current.beginSession("cold_restore");
        setCurrentUser(u);
        setAuthRole(currentActiveRole() ?? u.role);
        // RT-02: a restored parent session refreshes the learner picker's family.
        if (u.role === "parent") void rememberDeviceFamily(u.userId);
      }
      setLaunchSession("ready");
    }).catch(() => { if (alive) setLaunchSession("storage"); });
    return () => { alive = false; };
  }, [attempt, providerRevision]);
  React.useEffect(() => {
    if (launchSession !== "provider") return;
    return whenClerkReady(() => setProviderRevision(revision => revision + 1));
  }, [launchSession]);

  const restartSignIn = React.useCallback(() => {
    // Only a settled, failed restore can be expressly abandoned. The existing
    // interceptor still governs protected sessions. Held links remain intact.
    if ((launchSession !== "storage" && launchSession !== "unavailable") ||
      !interceptNav({ kind: "logout", targetScreen: null })) return;
    setLaunchSession("pending");
    void authSignOut().then(() => {
      sessionComplete.current = true;
      setLaunchSession("ready");
    }).catch(() => setLaunchSession("storage"));
  }, [launchSession, interceptNav]);

  // Restore the persisted learner selection once we know who is signed in.
  React.useEffect(() => {
    const userId = currentUser?.userId;
    if (!userId) return;
    let alive = true;
    const revision = learnerSelectionRevision.current;
    void SecureStore.getItemAsync(activeLearnerKey(userId))
      .then((stored) => {
        if (alive && stored && revision === learnerSelectionRevision.current) {
          setLearnerSelection({ userId, id: stored });
        }
      })
      .catch(() => {
        /* storage unavailable — selection stays session-only, which still works */
      }).finally(() => { if (alive) setResolvedLearner(userId); });
    return () => {
      alive = false;
    };
  }, [currentUser?.userId]);

  const setActiveLearnerId = React.useCallback(
    (id: string | null) => {
      const previousLearnerId = activeLearnerIdRef.current;
      learnerSelectionRevision.current += 1;
      const userId = currentUser?.userId;
      setLearnerSelection(userId && id ? { userId, id } : null);
      if (previousLearnerId !== id) {
        // Purge learner-scoped offline caches on learner switch so another child's
        // protected IEP or learning-profile snapshot never survives a context change.
        void iepCanonicalCache?.clear?.().catch(() => undefined);
        if (previousLearnerId) {
          void learningProfileCache?.remove?.(previousLearnerId).catch(() => undefined);
        } else {
          void learningProfileCache?.clear?.().catch(() => undefined);
        }
      }
      if (!userId) return;
      // Serialize device writes so a slow earlier selection cannot win on relaunch.
      learnerSelectionWrites.current = learnerSelectionWrites.current.then(() => id
        ? SecureStore.setItemAsync(activeLearnerKey(userId), id)
        : SecureStore.deleteItemAsync(activeLearnerKey(userId))).catch(() => {
        /* selection still applies for this session */
      });
    },
    [currentUser?.userId],
  );

  // Keep the access token alive across foreground transitions: tokens expire
  // in 15m (2h for learners) and a phone routinely sleeps longer than that.
  // Each return to 'active' lets the auth layer refresh if the token is at or
  // near expiry. "signed-out" is terminal — the refresh token was rejected and
  // auth already cleared all credentials — so drop the app back to Login
  // instead of letting a dead session silently fail every write with 401s.
  // "stale" (offline / transient refresh failure) keeps the session readable
  // but flags `authorityUnverified` so sensitive writes require reconnection.
  const applyFreshness = React.useCallback((status: Awaited<ReturnType<typeof ensureFreshToken>>) => {
    if (status === "stale") {
      setAuthorityUnverified(true);
      return;
    }
    if (status === "fresh" || status === "refreshed") {
      setAuthorityUnverified(false);
      return;
    }
    if (status === "signed-out") {
      setAuthorityUnverified(false);
      // Session-expiry routing is interceptable (Phase 13): while a Focus
      // session is protected, dropping a learner to Login mid-activity is
      // blocked; the next foreground re-checks and completes the drop
      // once the protected session has ended. Tokens are already cleared
      // by the auth layer either way — nothing here extends a session.
      if (!interceptNav({ kind: "session_expiry", targetScreen: null })) return;
      authority.current.endSession();
      setCurrentUser(null); setAuthRole(null);
    }
  }, [interceptNav]);
  React.useEffect(() => {
    const sub = RNAppState.addEventListener("change", (state) => {
      if (state !== "active") return;
      void ensureFreshToken().then(applyFreshness).catch(() => {
        setAuthorityUnverified(true);
      });
    });
    return () => sub.remove();
  }, [applyFreshness]);
  // RT-27: a token that expires while the app stays in the foreground is
  // refreshed ~60s before `exp`. Only a successful refresh re-arms the timer,
  // so a failed refresh ends in the paths above and never loops.
  const signedInUserId = currentUser?.userId ?? null;
  React.useEffect(() => {
    if (!signedInUserId) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let live = true;
    const arm = () => {
      const exp = accessTokenExpiresAt();
      if (!live || exp === null) return;
      timer = setTimeout(() => {
        if (!live || RNAppState.currentState !== "active") return;
        void ensureFreshToken().then((status) => {
          applyFreshness(status);
          if (status === "fresh" || status === "refreshed") arm();
        }).catch(() => setAuthorityUnverified(true));
      }, Math.max(5_000, exp - Date.now() - 60_000));
    };
    arm();
    return () => { live = false; if (timer) clearTimeout(timer); };
  }, [signedInUserId, applyFreshness]);

  // P04: replay the durable outbox — a finished lesson's write-ahead
  // completion intent included — as soon as a signed-in session exists, not
  // only when a lesson screen mounts: a completion queued before an app kill
  // must reach the server on relaunch wherever the app lands. Armed after
  // sign-in / cold restore so the first replay carries a bearer token; the
  // foreground listener it arms replays on every return to 'active', and a
  // slow interval covers connectivity that returns while the app stays in
  // the foreground (no NetInfo dependency). An empty queue is one local read.
  //
  // P04 (review round): the queue is OWNER-SCOPED. Every op records the
  // account that queued it and a replay sends only the signed-in account's
  // ops — a queue left behind by one account (a killed app; the iOS
  // Keychain survives reinstall and Maestro's clearState) is never replayed
  // under another account's bearer token. Signed out: nothing replays.
  // The same holds for the offline assessment-submit and profile-correction
  // queues, which a sign-out KEEPS for their account (the UI promised to
  // send them): they replay here as soon as that account is back.
  React.useEffect(() => {
    setDurableAccount(currentUser?.userId ?? null);
    if (!currentUser?.userId) return;
    startOutboxAutoFlush();
    void flushAccountDurableQueues();
    const replay = setInterval(() => void flushAccountDurableQueues(), OUTBOX_REPLAY_INTERVAL_MS);
    return () => clearInterval(replay);
  }, [currentUser?.userId]);

  const signIn = React.useCallback(async (email: string, password: string) => {
    const res = await authSignIn(email, password);
    if (res.ok) {
      authority.current.beginSession("explicit_password_sign_in");
      setAuthorityUnverified(false);
      setCurrentUser(res.user);
      setAuthRole(res.user.role);
      resetNav();
      // Remember the family on this device so the signed-out learner picker
      // can offer this parent's kids (each still PIN-verified server-side).
      // AWAITED, not fire-and-forget: the write is the promise this device
      // makes to the household, and a parent who signs in and straight back
      // out must still leave the picker populated. Un-awaited, that write
      // raced the sign-out and the picker came up empty (Mobile E2E run #83,
      // iOS login-learner landed on auth-learner-empty).
      if (res.user.role === "parent") await rememberDeviceFamily(res.user.userId);
    }
    return res;
  }, [resetNav]);

  // Completes a pending MFA challenge. Only a verified code flips the app into
  // the signed-in state — a wrong/locked/expired result changes nothing here.
  const verifyMfa = React.useCallback(async (mfaToken: string, code: string) => {
    const res = await authVerifyMfa(mfaToken, code);
    if (res.ok) {
      authority.current.beginSession("explicit_mfa_sign_in");
      setAuthorityUnverified(false);
      setCurrentUser(res.user); setAuthRole(res.user.role); resetNav();
    }
    return res;
  }, [resetNav]);

  // Clerk-flow hand-off: identical post-auth bootstrapping to signIn — the
  // family device memory (signed-out learner picker) and nav reset must not
  // depend on WHICH provider authenticated the adult.
  const completeClerkSignIn = React.useCallback(
    (user: AuthUser, opts?: { parentOnboarding?: boolean }) => {
      // A Clerk session and a password session are indistinguishable from here
      // on — including their navigation authority.
      authority.current.beginSession("explicit_password_sign_in");
      setAuthorityUnverified(false);
      setCurrentUser(user);
      setAuthRole(user.role);
      resetNav();
      if (user.role === "parent") {
        // Same contract as the legacy path — see signIn above. This callback
        // is not async, so the write is chained rather than awaited; it still
        // starts before any navigation runs.
        void rememberDeviceFamily(user.userId);
        // A brand-new parent (identity-svc onboarding.state="parent_onboarding")
        // goes straight into adding their learner. Behind the activation_v2
        // flag that is the redesigned activation journey (consent → quick
        // start → starter profile → first activity → plans AFTER the
        // preview); the legacy wizard remains the default and the rollback.
        if (opts?.parentOnboarding) navigate((activationV2Enabled() || accountEntryEnabled()) ? "activation" : "onboarding");
      }
    },
    [resetNav, navigate],
  );

  const signInLearner = React.useCallback(async (parentId: string, learnerId: string, pin: string) => {
    const res = await authPinLogin(parentId, learnerId, pin);
    if (res.ok) {
      authority.current.beginSession("explicit_pin_sign_in");
      setAuthorityUnverified(false);
      setDurableAccount(res.user.userId);
      setCurrentUser(res.user); setAuthRole("learner"); resetNav();
      return res;
    }
    // NO fail-open. A network error / 503 must NOT grant a learner session — the
    // old "demo fallback" let anyone enter a sibling's stage by entering any PIN
    // in airplane mode. Every non-ok result (wrong PIN, locked, offline) is
    // surfaced to the screen so PIN verification is never bypassed.
    return res;
  }, [resetNav]);
  const doLogout = React.useCallback(() => {
    if (!interceptNav({ kind: "logout", targetScreen: null })) return;
    // Invalidate the signed-out user+role's persisted trail (and ONLY that
    // key — never a global wipe): the next sign-in on this device, by the same
    // household member or another, must start at its role home rather than
    // this session's last screen. The epoch bump kills any in-flight restore.
    const userId = currentUser?.userId;
    if (userId && authRole) {
      void invalidatePersistedNav((k) => SecureStore.deleteItemAsync(k), userId, authRole);
    }
    authority.current.endSession();
    setAuthorityUnverified(false);
    // Sign-out lifecycle (doc 04): the scrim shows while the local teardown
    // (secure-store deletes + Clerk teardown) runs, so a second tap cannot
    // race it; local state clears REGARDLESS of any server-side outcome —
    // a user is never trapped signed-in.
    setSigningOut(true);
    // P04: learner caches never outlive a sign-out on a shared device. The
    // teardown captures the signing-out credential FIRST (one bounded replay
    // of that account's queues), then purges the learner-scoped durable
    // stores — except an undelivered offline assessment submit / profile
    // correction, which the UI promised to send: it stays owner-scoped on the
    // device and is sent when this account signs in again. It never delays
    // the token deletion below.
    void beginSignOutTeardown();
    setDurableAccount(null);
    // RT-20: de-register push with the signed-in headers BEFORE the token is
    // cleared (bounded inside resetPushRegistration).
    void resetPushRegistration().then(() => authSignOut()).finally(() => setSigningOut(false));
    setCurrentUser(null); setAuthRole(null); resetNav(); resetLearnerSelection();
    // A held link must never apply to the next user (handoff §01.1): drop the
    // in-memory route hold and both persisted holds. The in-memory INVITE
    // token deliberately survives — the account-mismatch "Switch account"
    // action re-holds it right before logout so the gate can reopen it for
    // the correct account (§02.4); it never routes anywhere by itself.
    setPendingDeepLinkState(null);
    void clearPendingLink();
    void clearPendingInviteToken();
  }, [resetNav, interceptNav, currentUser?.userId, authRole, resetLearnerSelection]);
  // RT-12/RT-41: unsaved work asks before a sign-out drops it.
  const logout = React.useCallback(() => { confirmLeave(doLogout); }, [confirmLeave, doLogout]);

  const acceptPasswordInvite = React.useCallback(async (token: string, password: string) => {
    const r = await authAcceptInvite(token, password);
    if (r.ok) {
      authority.current.beginSession("explicit_password_sign_in");
      setAuthorityUnverified(false);
      setPendingInviteToken(null);
      setCurrentUser(r.user);
      setAuthRole(r.user.role);
      // Setting an identity password does not establish or extend a family relationship.
      // Only an already verified grant may open a child workspace from account access.
      resetNav();
      if (r.onboarding?.learnerId && r.user.role==="parent") {
        navigate("adult-workspace", {intent:navIntent({role:"parent",screen:"adult-workspace",
          canonicalPath:"/adult-workspace?screen=AC1",query:{screen:"AC1"}})});
      }
    }
    return r;
  }, [resetNav, navigate, setPendingInviteToken]);

  const availableRoles = React.useMemo<Role[]>(
    () => currentUser?.availableRoles ?? (authRole ? [authRole] : []),
    [currentUser, authRole],
  );
  const doSwitchRole = React.useCallback(async (r: Role) => {
    if (r === authRole) return;
    if (!interceptNav({ kind: "role_switch", targetScreen: null })) return;
    const ok = await authSetActiveRole(r, availableRoles);
    if (ok) {
      if (currentUser) await todayHintCache.purge(currentUser.userId);
      await purgeNativeStageJournals(currentUser?.userId);
      // Purge protected IEP/learning-profile caches and any in-progress IEP draft
      // across role transitions so a previous role's authority scope never leaks.
      await Promise.all([
        iepCanonicalCache?.clear?.().catch(() => undefined),
        learningProfileCache?.clear?.().catch(() => undefined),
        SecureStore.deleteItemAsync(IEP_CREATE_DRAFT_KEY).catch(() => undefined),
      ]);
      // A role switch starts at the selected role's home — it may not restore
      // even the NEW role's persisted trail, let alone the old role's.
      authority.current.beginSession("role_switch");
      setAuthorityUnverified(false);
      resetLearnerSelection(); setAuthRole(r); resetNav();
      // Clear the PERSISTED holds on a role switch (handoff §01.1). The
      // in-memory pendingDeepLink survives on purpose: the wrong-role
      // "switch & retry" flow re-holds the link with `heldWhileRole` set and
      // relies on the in-memory replay after this switch lands.
      void clearPendingLink();
      void clearPendingInviteToken();
    }
  }, [authRole, availableRoles, currentUser, resetNav, interceptNav, resetLearnerSelection]);
  // RT-12/RT-41: a role switch deletes the IEP draft, so unsaved work asks first.
  const switchRole = React.useCallback((r: Role) => new Promise<void>((resolve) => {
    if (r === authRole) { resolve(); return; }
    const proceeded = confirmLeave(() => { void doSwitchRole(r).finally(resolve); });
    if (!proceeded) resolve();
  }), [authRole, confirmLeave, doSwitchRole]);

  const launchNavigationReady = !authRole || (!!currentUser && resolvedNav === navStateKey(currentUser.userId, authRole) && resolvedLearner === currentUser.userId);
  const value = React.useMemo<AppState>(
    () => ({ launchSession, launchNavigationReady, restartSignIn, authRole, currentUser, signIn, verifyMfa, signInLearner, completeClerkSignIn, logout, signingOut, persistenceCleared, ackPersistenceCleared, availableRoles, switchRole, role: authRole ?? "learner", screen, setScreen, navigate, goBack, canGoBack, activeTab, registerNavGuard, setNavConfirm, registerRouteInterceptor, interceptNav, replayParkedRoutedIntent, detail, setDetail, intent, pendingDeepLink, setPendingDeepLink, pendingInviteToken, setPendingInviteToken, pendingResetToken, setPendingResetToken, acceptPasswordInvite, stageTutor, setStageTutor, activeLearnerId, setActiveLearnerId, authorityUnverified, scenario, setScenario }),
    [launchSession, launchNavigationReady, restartSignIn, authRole, currentUser, signIn, verifyMfa, signInLearner, completeClerkSignIn, logout, signingOut, persistenceCleared, ackPersistenceCleared, availableRoles, switchRole, screen, setScreen, navigate, goBack, canGoBack, activeTab, registerNavGuard, setNavConfirm, registerRouteInterceptor, interceptNav, replayParkedRoutedIntent, detail, setDetail, intent, pendingDeepLink, setPendingDeepLink, pendingInviteToken, setPendingInviteToken, pendingResetToken, acceptPasswordInvite, stageTutor, setStageTutor, activeLearnerId, setActiveLearnerId, authorityUnverified, scenario],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppState {
  const v = React.useContext(Ctx);
  if (!v) throw new Error("useApp must be used within AppProvider");
  return v;
}

/**
 * The RouteIntent addressed to THIS screen, or null.
 *
 * A destination reads its requested record/subview/query through this hook —
 * never by re-parsing a URL. The screen check keeps a stale intent from one
 * surface from leaking into another that happens to render next; an intent
 * whose screen doesn't match the caller is simply not that screen's command.
 */
export function useRouteIntent(screen: string): RouteIntent | null {
  const { intent } = useApp();
  return intent && intent.screen === screen ? intent : null;
}

/** Test-only reset of the consumed-command ledger. */
export function _resetConsumedCommands(): void {
  commandLedger.reset();
}

/**
 * The CONSUMED-ONCE variant of useRouteIntent (rule R1/R2, handoff §01.2) for
 * the intent's COMMAND aspect — open the take view, enter the requested tab,
 * re-address a mounted session. A screen gets its command exactly once per
 * delivery: re-render, refresh, and Back never re-apply a stale command; a
 * genuine re-delivery (new receivedAt) issues a fresh one. Consumers:
 * Quizzes, LearnerDetail, HomeworkSession (each seeds its OWN state from the
 * command and keeps rendering from that state afterwards).
 *
 * Deliberate deviation from the handoff snippet: `useRouteIntent` keeps its
 * ADDRESS semantics (which record this entry shows) because intents travel
 * WITH history entries here — consuming addresses would blank the record when
 * Back restores an entry, the exact context loss ADR 0021 forbids. Only the
 * command aspect is single-use. Ledger semantics live in routeCommand.ts,
 * pinned by src/__tests__/route-command.test.ts.
 */
export function useRouteCommand(screen: string): RouteIntent | null {
  const { intent } = useApp();
  const addressed = intent && intent.screen === screen ? intent : null;
  const fresh = commandLedger.isFresh(screen, addressed);
  React.useEffect(() => {
    if (addressed && fresh) commandLedger.consume(screen, addressed);
  }, [addressed, fresh, screen]);
  return fresh ? addressed : null;
}

/**
 * The signed-in user's id, fail-closed.
 *
 * Every sign-in path (password, MFA, PIN, invite accept, session restore)
 * sets `currentUser` together with `authRole`, and the tokenless demo
 * entries were removed — so inside the authenticated shell this can never
 * be null. If it ever is, something upstream fabricated a session: we THROW
 * (caught by the app-level ErrorBoundary) instead of silently querying the
 * backend as a hardcoded demo persona, which is how the old
 * `currentUser?.userId ?? "liam"` fallbacks failed.
 */
export function useSessionUserId(): string {
  const { currentUser } = useApp();
  if (!currentUser) throw new Error("useSessionUserId used outside an authenticated session");
  return currentUser.userId;
}

/**
 * The learner id for learner-scoped API paths (`/learners/:learnerId/…`).
 * In a learner session the authenticated user IS the learner, so the id
 * comes from the session — `activeLearnerId` is only ever set for adult
 * views and stays null for a PIN learner, which is how a learner-mode
 * screen could call `learners//entry-check/…` and 404.
 */
export function useLearnerApiId(): string | null {
  const { role, currentUser, activeLearnerId } = useApp();
  return role === "learner" ? (currentUser?.userId ?? null) : (activeLearnerId ?? null);
}

/**
 * The signed-in user's tenant id, fail-closed.
 *
 * For genuinely tenant-scoped surfaces (billing, tenant invoices, tenant team
 * management) a real tenant is REQUIRED. If the session carries no tenant we
 * THROW (caught by the app-level ErrorBoundary → reauthenticate) instead of
 * substituting a synthetic tenant such as `"family"`, which is how the old
 * `currentUser?.tenantId ?? "family"` fallbacks silently issued billing/invoice
 * calls against a fabricated tenant (RS-P1-04). Screens shared with roles that
 * may legitimately have no tenant (e.g. a learner opening Settings) must NOT
 * call this unconditionally — read `currentUser?.tenantId ?? null` and gate the
 * tenant-scoped reads on its presence instead.
 */
export function useSessionTenantId(): string {
  const { currentUser } = useApp();
  if (!currentUser) throw new Error("useSessionTenantId used outside an authenticated session");
  if (!currentUser.tenantId) throw new Error("useSessionTenantId used outside an authenticated tenant session");
  return currentUser.tenantId;
}
