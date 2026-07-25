import * as React from "react";
// Aliased: this file's context-state interface is already named AppState.
import { AppState as RNAppState } from "react-native";
import * as SecureStore from "expo-secure-store";
import type { Role } from "@mobile/shared";
import { signIn as authSignIn, verifyMfa as authVerifyMfa, pinLogin as authPinLogin, signOut as authSignOut, restoreSession, ensureFreshToken, setActiveRole as authSetActiveRole, currentActiveRole, acceptInviteWithPassword as authAcceptInvite, type AuthUser, type SignInResult, type AcceptInviteResult } from "@mobile/auth";
import { rememberDeviceFamily } from "@mobile/familyDevice";
import { resetPushRegistration } from "@mobile/push";

export type Scenario = "populated" | "empty" | "error";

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

/** A detail target (e.g. the learner whose profile is open), set when drilling in from a roster. */
export interface DetailRef { kind: "learner"; id: string; title: string }

interface AppState {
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
  logout: () => void;
  /** All roles the signed-in user may act as (ADR 0020 multi-role). One entry when single-role. */
  availableRoles: Role[];
  /** Switch the active role (sends the x-aivo-active-role header; server re-validates + re-scopes). */
  switchRole: (r: Role) => Promise<void>;
  role: Role; // convenience: authRole ?? "learner" (never read before login)
  screen: string;
  setScreen: (s: string) => void;
  detail: DetailRef | null;
  setDetail: (d: DetailRef | null) => void;
  /** Token from an `accept-invite` deep link, pending acceptance. Cleared after the invite surface handles it. */
  pendingInviteToken: string | null;
  setPendingInviteToken: (t: string | null) => void;
  /** Token from a `reset-password` deep link, pending redemption. Cleared after the reset surface handles it. */
  pendingResetToken: string | null;
  setPendingResetToken: (t: string | null) => void;
  /** Accept a password-based identity invite (new staff/guardian): create/activate
   *  the account + sign in, then route a guardian into onboarding for their child. */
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
  scenario: Scenario;
  setScenario: (s: Scenario) => void;
}

const Ctx = React.createContext<AppState | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [authRole, setAuthRole] = React.useState<Role | null>(null);
  const [currentUser, setCurrentUser] = React.useState<AuthUser | null>(null);
  const [screen, setScreen] = React.useState("home");
  const [detail, setDetail] = React.useState<DetailRef | null>(null);
  const [stageTutor, setStageTutor] = React.useState("sage");
  const [activeLearnerId, setActiveLearnerIdState] = React.useState<string | null>(null);
  const [scenario, setScenario] = React.useState<Scenario>("populated");
  const [pendingInviteToken, setPendingInviteToken] = React.useState<string | null>(null);
  const [pendingResetToken, setPendingResetToken] = React.useState<string | null>(null);

  // Rehydrate a persisted token on cold start (the Splash covers this latency).
  React.useEffect(() => {
    let alive = true;
    restoreSession().then((u) => {
      if (alive && u) { setCurrentUser(u); setAuthRole(currentActiveRole() ?? u.role); }
    });
    return () => { alive = false; };
  }, []);

  // Restore the persisted learner selection once we know who is signed in.
  React.useEffect(() => {
    const userId = currentUser?.userId;
    if (!userId) return;
    let alive = true;
    void SecureStore.getItemAsync(activeLearnerKey(userId))
      .then((stored) => {
        if (alive && stored) setActiveLearnerIdState(stored);
      })
      .catch(() => {
        /* storage unavailable — selection stays session-only, which still works */
      });
    return () => {
      alive = false;
    };
  }, [currentUser?.userId]);

  const setActiveLearnerId = React.useCallback(
    (id: string | null) => {
      setActiveLearnerIdState(id);
      const userId = currentUser?.userId;
      if (!userId) return;
      const write = id
        ? SecureStore.setItemAsync(activeLearnerKey(userId), id)
        : SecureStore.deleteItemAsync(activeLearnerKey(userId));
      void write.catch(() => {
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
  React.useEffect(() => {
    const sub = RNAppState.addEventListener("change", (state) => {
      if (state !== "active") return;
      void ensureFreshToken().then((status) => {
        if (status === "signed-out") { setCurrentUser(null); setAuthRole(null); }
      });
    });
    return () => sub.remove();
  }, []);

  const signIn = React.useCallback(async (email: string, password: string) => {
    const res = await authSignIn(email, password);
    if (res.ok) {
      setCurrentUser(res.user);
      setAuthRole(res.user.role);
      setScreen("home");
      // Remember the family on this device so the signed-out learner picker
      // can offer this parent's kids (each still PIN-verified server-side).
      if (res.user.role === "parent") void rememberDeviceFamily(res.user.userId);
    }
    return res;
  }, []);

  // Completes a pending MFA challenge. Only a verified code flips the app into
  // the signed-in state — a wrong/locked/expired result changes nothing here.
  const verifyMfa = React.useCallback(async (mfaToken: string, code: string) => {
    const res = await authVerifyMfa(mfaToken, code);
    if (res.ok) { setCurrentUser(res.user); setAuthRole(res.user.role); setScreen("home"); }
    return res;
  }, []);

  const signInLearner = React.useCallback(async (parentId: string, learnerId: string, pin: string) => {
    const res = await authPinLogin(parentId, learnerId, pin);
    if (res.ok) { setCurrentUser(res.user); setAuthRole("learner"); setScreen("home"); return res; }
    // NO fail-open. A network error / 503 must NOT grant a learner session — the
    // old "demo fallback" let anyone enter a sibling's stage by entering any PIN
    // in airplane mode. Every non-ok result (wrong PIN, locked, offline) is
    // surfaced to the screen so PIN verification is never bypassed.
    return res;
  }, []);
  const logout = React.useCallback(() => { void authSignOut(); resetPushRegistration(); setCurrentUser(null); setAuthRole(null); setScreen("home"); setActiveLearnerIdState(null); }, []);

  const acceptPasswordInvite = React.useCallback(async (token: string, password: string) => {
    const r = await authAcceptInvite(token, password);
    if (r.ok) {
      setPendingInviteToken(null);
      setCurrentUser(r.user);
      setAuthRole(r.user.role);
      // Guardian onboarding hand-off → assessment + baseline for their child;
      // everyone else lands on their role home.
      if (r.onboarding?.learnerId) {
        setDetail({ kind: "learner", id: r.onboarding.learnerId, title: r.onboarding.learnerName ?? "your child" });
        setScreen("onboarding");
      } else {
        setScreen("home");
      }
    }
    return r;
  }, []);

  const availableRoles = React.useMemo<Role[]>(
    () => currentUser?.availableRoles ?? (authRole ? [authRole] : []),
    [currentUser, authRole],
  );
  const switchRole = React.useCallback(async (r: Role) => {
    if (r === authRole) return;
    const ok = await authSetActiveRole(r, availableRoles);
    if (ok) { setDetail(null); setActiveLearnerIdState(null); setAuthRole(r); setScreen("home"); }
  }, [authRole, availableRoles]);

  const value = React.useMemo<AppState>(
    () => ({ authRole, currentUser, signIn, verifyMfa, signInLearner, logout, availableRoles, switchRole, role: authRole ?? "learner", screen, setScreen, detail, setDetail, pendingInviteToken, setPendingInviteToken, pendingResetToken, setPendingResetToken, acceptPasswordInvite, stageTutor, setStageTutor, activeLearnerId, setActiveLearnerId, scenario, setScenario }),
    [authRole, currentUser, signIn, verifyMfa, signInLearner, logout, availableRoles, switchRole, screen, detail, pendingInviteToken, pendingResetToken, acceptPasswordInvite, stageTutor, activeLearnerId, setActiveLearnerId, scenario],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppState {
  const v = React.useContext(Ctx);
  if (!v) throw new Error("useApp must be used within AppProvider");
  return v;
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
