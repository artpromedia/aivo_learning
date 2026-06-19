import * as React from "react";
import type { Role } from "@mobile/shared";

export type Scenario = "populated" | "empty" | "error";

interface AppState {
  role: Role;
  setRole: (r: Role) => void;
  screen: string;
  setScreen: (s: string) => void;
  scenario: Scenario;
  setScenario: (s: Scenario) => void;
}

const Ctx = React.createContext<AppState | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [role, setRoleRaw] = React.useState<Role>("learner");
  const [screen, setScreen] = React.useState("home");
  const [scenario, setScenario] = React.useState<Scenario>("populated");

  const setRole = React.useCallback((r: Role) => {
    setRoleRaw(r);
    setScreen("home");
  }, []);

  const value = React.useMemo(
    () => ({ role, setRole, screen, setScreen, scenario, setScenario }),
    [role, setRole, screen, scenario],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppState {
  const v = React.useContext(Ctx);
  if (!v) throw new Error("useApp must be used within AppProvider");
  return v;
}
