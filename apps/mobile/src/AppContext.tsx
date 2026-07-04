import * as React from "react";
import type { Role } from "@mobile/shared";
import { signIn as authSignIn, verifyMfa as authVerifyMfa, pinLogin as authPinLogin, signOut as authSignOut, restoreSession, setActiveRole as authSetActiveRole, currentActiveRole, acceptInviteWithPassword as authAcceptInvite, type AuthUser, type SignInResult, type AcceptInviteResult } from "@mobile/auth";
import { resetPushRegistration } from "@mobile/push";

export type Scenario = "populated" | "empty" | "error";

/** A detail target (e.g. the learner whose profile is open), set when drilling in from a roster. */
export interface DetailRef { kind: "learner"; id: string; title: string }

interface AppState {
  /** The signed-in role, or null when on the login screen. The app is gated to this one role. */
  authRole: Role | null;
  /** Real authenticated user (id / role / tenant) after a password sign-in; null for demo logins. */
  currentUser: AuthUser | null;
  /** Real sign-in (adult email/password). Resolves the Result so the screen can surface errors
   *  — including `mfaPending`, which the Login screen turns into the code-entry step. */
  signIn: (email: string, password: string) => Promise<SignInResult>;
  /** Step 2 of an MFA sign-in: verify the code for the pending challenge. Establishes the
   *  session (identical to signIn success) ONLY when identity-svc accepts the code. */
  verifyMfa: (mfaToken: string, code: string) => Promise<SignInResult>;
  /** Demo/dev role entry (SSO, invite preview) — no real session or token. */
  login: (r: Role) => void;
  /** Learner entry (demo fallback): sets the chosen learner's id as currentUser (role=learner). */
  loginLearner: (learnerId: string) => void;
  /** Real learner PIN sign-in (identity-svc via BFF); falls back to demo entry when unconfigured. */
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

  const signIn = React.useCallback(async (email: string, password: string) => {
    const res = await authSignIn(email, password);
    if (res.ok) { setCurrentUser(res.user); setAuthRole(res.user.role); setScreen("home"); }
    return res;
  }, []);

  // Completes a pending MFA challenge. Only a verified code flips the app into
  // the signed-in state — a wrong/locked/expired result changes nothing here.
  const verifyMfa = React.useCallback(async (mfaToken: string, code: string) => {
    const res = await authVerifyMfa(mfaToken, code);
    if (res.ok) { setCurrentUser(res.user); setAuthRole(res.user.role); setScreen("home"); }
    return res;
  }, []);

  const login = React.useCallback((r: Role) => { setCurrentUser(null); setAuthRole(r); setScreen("home"); }, []);
  const loginLearner = React.useCallback((learnerId: string) => {
    setCurrentUser({ userId: learnerId, role: "learner" });
    setAuthRole("learner");
    setScreen("home");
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
  const logout = React.useCallback(() => { void authSignOut(); resetPushRegistration(); setCurrentUser(null); setAuthRole(null); setScreen("home"); }, []);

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
    if (ok) { setDetail(null); setAuthRole(r); setScreen("home"); }
  }, [authRole, availableRoles]);

  const value = React.useMemo<AppState>(
    () => ({ authRole, currentUser, signIn, verifyMfa, login, loginLearner, signInLearner, logout, availableRoles, switchRole, role: authRole ?? "learner", screen, setScreen, detail, setDetail, pendingInviteToken, setPendingInviteToken, pendingResetToken, setPendingResetToken, acceptPasswordInvite, stageTutor, setStageTutor, scenario, setScenario }),
    [authRole, currentUser, signIn, verifyMfa, login, loginLearner, signInLearner, logout, availableRoles, switchRole, screen, detail, pendingInviteToken, pendingResetToken, acceptPasswordInvite, stageTutor, scenario],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppState {
  const v = React.useContext(Ctx);
  if (!v) throw new Error("useApp must be used within AppProvider");
  return v;
}
