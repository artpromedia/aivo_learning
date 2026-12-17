"use client";

import { createContext, useContext, type ReactNode } from "react";

// Share the shell's presentation choice. The profile layout still authorizes
// the requested learner, without a second identity-service flag lookup.
const FamilyChoice = createContext(false);

export function FamilyChoiceProvider({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  return <FamilyChoice.Provider value={enabled}>{children}</FamilyChoice.Provider>;
}

export function useFamilyChoice() {
  return useContext(FamilyChoice);
}
