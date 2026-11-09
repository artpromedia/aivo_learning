/**
 * R15 — replay hooks the rail ROUTE MODULES register for the scheduled
 * inbox-replay job.
 *
 * The Apple and Google domain appliers live inside their route registrars
 * (they close over the rail's verifier factory). The boot-scheduled replay
 * job previously had no way to reach them, so its wrapper ran with no Apple
 * dispatcher and no Google hook — every due row on those rails was reported
 * unrecoverable forever. Each registrar now publishes its verified replay
 * function here at registration time, and the scheduler-facing entry point
 * picks them up. Nothing here weakens verification: each hook re-verifies
 * provider truth (a fresh purchases.subscriptionsv2.get for Google; the
 * stored Apple-signed JWS re-verified through the cert-chain verifier for
 * Apple) before any application.
 */

/** Per-rail replay: fetch/verify authoritative state, re-dispatch, record. */
export type ReplayOne = (
  db: any,
  row: Record<string, any>,
) => Promise<"replayed" | "unrecoverable">;

let appleReplayHook: ReplayOne | null = null;
let googleReplayHook: ReplayOne | null = null;

export function setAppleReplayHook(hook: ReplayOne | null): void {
  appleReplayHook = hook;
}

export function getAppleReplayHook(): ReplayOne | null {
  return appleReplayHook;
}

export function setGoogleReplayHook(hook: ReplayOne | null): void {
  googleReplayHook = hook;
}

export function getGoogleReplayHook(): ReplayOne | null {
  return googleReplayHook;
}

/** Test seam: forget registered hooks between cases. */
export function clearReplayHooksForTest(): void {
  appleReplayHook = null;
  googleReplayHook = null;
}
