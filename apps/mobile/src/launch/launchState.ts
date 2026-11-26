export const SLOW_LAUNCH_MS = 1500;
export const LAUNCH_RETRY_MS = 8000;
export type LaunchFrame = "waiting" | "slow" | "offline" | "failed" | "ready";

export function launchFrame(input: {
  ready: boolean;
  failed: boolean;
  offline: boolean;
  elapsedMs: number;
}): LaunchFrame {
  if (input.ready) return "ready";
  if (input.failed) return "failed";
  if (input.offline) return "offline";
  if (input.elapsedMs >= LAUNCH_RETRY_MS) return "failed";
  return input.elapsedMs >= SLOW_LAUNCH_MS ? "slow" : "waiting";
}
