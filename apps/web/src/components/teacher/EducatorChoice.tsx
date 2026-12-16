"use client";

import { createContext, useContext, type ReactNode } from "react";

const EducatorChoice = createContext(false);

export function EducatorChoiceProvider({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  return <EducatorChoice.Provider value={enabled}>{children}</EducatorChoice.Provider>;
}

export function useEducatorChoice(): boolean {
  return useContext(EducatorChoice);
}
