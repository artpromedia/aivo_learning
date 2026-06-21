import * as React from "react";
import type { Role } from "@mobile/shared";

export type Scenario = "populated" | "empty" | "error";

/** A detail target (e.g. the learner whose profile is open), set when drilling in from a roster. */
export interface DetailRef { kind: "learner"; id: string; title: string }

interface AppState {
  /** The signed-in role, or null when on the login screen. The app is gated to this one role. */
  authRole: Role | null;
  login: (r: Role) => void;
  logout: () => void;
  role: Role; // convenience: authRole ?? "learner" (never read before login)
  screen: string;
  setScreen: (s: string) => void;
  detail: DetailRef | null;
  setDetail: (d: DetailRef | null) => void;
  scenario: Scenario;
  setScenario: (s: Scenario) => void;
}

const Ctx = React.createContext<AppState | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [authRole, setAuthRole] = React.useState<Role | null>(null);
  const [screen, setScreen] = React.useState("home");
  const [detail, setDetail] = React.useState<DetailRef | null>(null);
  const [scenario, setScenario] = React.useState<Scenario>("populated");

  const login = React.useCallback((r: Role) => { setAuthRole(r); setScreen("home"); }, []);
  const logout = React.useCallback(() => { setAuthRole(null); setScreen("home"); }, []);

  const value = React.useMemo<AppState>(
    () => ({ authRole, login, logout, role: authRole ?? "learner", screen, setScreen, detail, setDetail, scenario, setScenario }),
    [authRole, login, logout, screen, detail, scenario],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppState {
  const v = React.useContext(Ctx);
  if (!v) throw new Error("useApp must be used within AppProvider");
  return v;
}
