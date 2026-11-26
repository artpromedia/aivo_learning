import React from "react";
import type { Text } from "react-native";

export type LaunchProblem = "pending" | "failed" | "offline";
type Launch = {
  attempt: number;
  opened: boolean;
  setProblem: (state: LaunchProblem) => void;
  setSignIn: (action: (() => void) | null) => void;
  destinationLayout: () => void;
};
const noop = () => {};
export const LaunchContext = React.createContext<Launch>({
  attempt: 0, opened: false, setProblem: noop, setSignIn: noop, destinationLayout: noop,
});
export const useLaunch = () => React.useContext(LaunchContext);
export const LaunchHeading = React.createContext<((node: Text | null) => void) | null>(null);
