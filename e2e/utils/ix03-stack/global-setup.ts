/**
 * IX03 journeys — Playwright globalSetup (playwright.ix03.config.ts).
 *
 * Boots the IX03 stack ONCE for the whole lane (journeys a, b and c share
 * it; each seeds its own tenant), writes e2e/ix03/output/stack.json for the
 * specs (`ix03Stack()`), and returns the teardown Playwright runs after the
 * last spec. With E2E_IX03_STACK unset the lane is off and nothing boots
 * (the specs skip themselves).
 *
 * Playwright loads this file as CommonJS: no `import.meta`.
 */
import { startIx03Stack } from "./client";

export default async function globalSetup(): Promise<() => Promise<void>> {
  if (process.env.E2E_IX03_STACK !== "1") return async () => {};
  const handle = await startIx03Stack();
  console.log(`[ix03] stack ready — sidecar ${handle.info.sidecarUrl}, launcher pid ${handle.info.launcherPid}`);
  return async () => {
    await handle.stop();
  };
}
