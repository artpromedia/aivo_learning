"use client";

import { createContext, useContext, type ReactNode } from "react";

const ControlPlaneMode = createContext(false);

/** The server decides the layout. This value only selects presentation. */
export function ControlPlaneProvider({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  return <ControlPlaneMode.Provider value={enabled}>{children}</ControlPlaneMode.Provider>;
}
export const useControlPlane = () => useContext(ControlPlaneMode);
