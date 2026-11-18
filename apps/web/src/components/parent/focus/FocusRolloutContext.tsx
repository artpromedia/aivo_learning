"use client";

import * as React from "react";

export interface FocusRolloutUiState {
  focusSessions: boolean;
  focusSessionV2Protocol: boolean;
  focusIosShields: boolean;
  focusAndroidPinning: boolean;
  focusManagedAndroid: boolean;
  checkoutConfigured: boolean;
}

const DEFAULT_FOCUS_ROLLOUT_UI_STATE: FocusRolloutUiState = {
  focusSessions: true,
  focusSessionV2Protocol: true,
  focusIosShields: true,
  focusAndroidPinning: true,
  focusManagedAndroid: true,
  checkoutConfigured: true,
};

const FocusRolloutContext = React.createContext<FocusRolloutUiState>(DEFAULT_FOCUS_ROLLOUT_UI_STATE);

export function FocusRolloutProvider({
  value,
  children,
}: {
  value: FocusRolloutUiState;
  children: React.ReactNode;
}) {
  return <FocusRolloutContext.Provider value={value}>{children}</FocusRolloutContext.Provider>;
}

export function useFocusRollout(): FocusRolloutUiState {
  return React.useContext(FocusRolloutContext);
}
