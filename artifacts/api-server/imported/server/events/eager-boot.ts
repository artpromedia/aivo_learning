/**
 * C10 — eager event-transport boot.
 *
 * The durable transport connects and binds inside getDb() (db/client.ts →
 * bootstrapTransport). Nothing else calls getDb() at process start, so on a
 * fresh pod the transport was only attempted by the first request that touched
 * the database — and /api/ready (the k8s readinessProbe) never does. Readiness
 * now judges the DECLARED mode from the environment (transport.ts), which
 * refuses such a pod; this module makes sure the bind is actually ATTEMPTED
 * without waiting for user traffic, otherwise a pod that receives none would
 * never become ready:
 *
 *   - `register()` in src/instrumentation.ts starts it when the Node server
 *     boots (never during `next build`);
 *   - /api/ready starts it too (idempotent) and waits a bounded time for the
 *     in-flight attempt, so the first probe after the bind reports 200 instead
 *     of waiting a full probe period.
 *
 * Only active when a durable transport is declared (NATS_URL). A failed attempt
 * (database not yet reachable) is retried on a bounded, unref'd timer; getDb()
 * itself un-caches a rejected init, so every retry is a fresh connect. Disabled
 * under NODE_ENV=test like the bootstrap timers: tests drive bootstrapTransport
 * directly or inject `loadDb`.
 */
import { durableTransportRequested, getTransportStatus } from "./transport";

interface EagerBootState {
  /** The attempt currently in flight (resolves true once getDb() succeeded, false when it failed). */
  attempt: Promise<boolean> | null;
  /** getDb() succeeded once: the transport bootstrap ran (its own reconnect timer takes over). */
  done: boolean;
  retryTimer: ReturnType<typeof setTimeout> | null;
  attempts: number;
}

// globalThis, like the bus/transport status: `next dev` can hold several module copies.
const state: EagerBootState = ((globalThis as { __aivoWebEagerBoot?: EagerBootState }).__aivoWebEagerBoot ??= {
  attempt: null,
  done: false,
  retryTimer: null,
  attempts: 0,
});

export interface EagerBootOptions {
  /** Injectable for tests. Default: getDb() (which runs bootstrapSubscribers + bootstrapTransport). */
  loadDb?: () => Promise<unknown>;
  /** Delay before re-attempting after a failure. Default EVENTS_BOOT_RETRY_MS (5 s, floor 1 s). */
  retryMs?: number;
  env?: Record<string, string | undefined>;
}

export interface EagerBootResult {
  /** True when THIS call started a new attempt. */
  started: boolean;
  /** The attempt in flight (this call's or an earlier one), or null when nothing runs. */
  attempt: Promise<boolean> | null;
  reason?: "not_requested" | "already_booted" | "test_env" | "in_flight";
}

const defaultLoadDb = (): Promise<unknown> => import("../db/client").then((m) => m.getDb());

/**
 * Start (or join) the eager boot. Idempotent: a second call while an attempt
 * is in flight returns that attempt; after success it is a no-op.
 */
export function startEagerTransportBoot(options: EagerBootOptions = {}): EagerBootResult {
  const env = options.env ?? process.env;
  if (!durableTransportRequested(env)) return { started: false, attempt: null, reason: "not_requested" };
  if (state.done || getTransportStatus().attempted) {
    state.done = true;
    return { started: false, attempt: null, reason: "already_booted" };
  }
  if (env.NODE_ENV === "test" && !options.loadDb) return { started: false, attempt: null, reason: "test_env" };
  if (state.attempt) return { started: false, attempt: state.attempt, reason: "in_flight" };
  if (state.retryTimer) {
    clearTimeout(state.retryTimer);
    state.retryTimer = null;
  }
  const loadDb = options.loadDb ?? defaultLoadDb;
  const retryMs = Math.max(1_000, Number(options.retryMs ?? env.EVENTS_BOOT_RETRY_MS ?? 5_000));
  state.attempts += 1;
  const attemptNo = state.attempts;
  const attempt = loadDb().then(
    () => {
      state.done = true;
      state.attempt = null;
      console.log(`[events] eager transport boot: database connected and transport bootstrap ran (attempt ${attemptNo})`);
      return true;
    },
    (err: unknown) => {
      state.attempt = null;
      console.error(`[events] eager transport boot attempt ${attemptNo} failed; retrying in ${retryMs}ms:`, err);
      const timer = setTimeout(() => {
        state.retryTimer = null;
        startEagerTransportBoot(options);
      }, retryMs);
      if (typeof timer.unref === "function") timer.unref();
      state.retryTimer = timer;
      return false;
    },
  );
  state.attempt = attempt;
  return { started: true, attempt };
}

/**
 * Readiness helper: start/join the eager boot and wait at most `waitMs` for
 * the in-flight attempt to settle (success or failure). Never throws; the
 * caller reads the transport status afterwards.
 */
export async function awaitEagerTransportBoot(waitMs: number, options: EagerBootOptions = {}): Promise<boolean> {
  const { attempt } = startEagerTransportBoot(options);
  if (!attempt) return state.done;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const timeout = new Promise<"timeout">((resolve) => {
    timer = setTimeout(() => resolve("timeout"), Math.max(0, waitMs));
  });
  try {
    const outcome = await Promise.race([attempt, timeout]);
    return outcome === true;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** Test hook — forget any in-flight/done state. */
export function _resetEagerBootForTests(): void {
  if (state.retryTimer) clearTimeout(state.retryTimer);
  state.attempt = null;
  state.done = false;
  state.retryTimer = null;
  state.attempts = 0;
}
