/**
 * Request deadlines for the shared API layer (F02 / G-082). Without one, a
 * stalled school Wi-Fi or mobile connection left views in "loading" until the
 * OS TCP timeout (minutes). Dependency-free so apps/mobile (React Native, no
 * `AbortSignal.any`) consumes it through the same aliases as the web app.
 */
export const READ_TIMEOUT_MS = 15_000;
export const WRITE_TIMEOUT_MS = 30_000;
export const RETRY_JITTER_MS = 500;
const RETRYABLE_STATUSES = new Set([502, 503, 504]);

export type FetchOutcome =
  | { kind: "response"; res: Response }
  | { kind: "timeout" }
  | { kind: "network" }
  | { kind: "aborted" };

/**
 * A signal that aborts after `ms` or when `caller` aborts, whichever is first.
 * Uses `AbortSignal.any` where the runtime has it; otherwise forwards the
 * caller's abort onto the deadline controller by hand.
 */
export function deadlineSignal(
  ms: number,
  caller?: AbortSignal | null,
): { signal: AbortSignal; timedOut: () => boolean; clear: () => void } {
  const deadline = new AbortController();
  let fired = false;
  const timer = setTimeout(() => {
    fired = true;
    deadline.abort();
  }, ms);
  let signal: AbortSignal = deadline.signal;
  let detach = () => {};
  if (caller) {
    const any = (AbortSignal as { any?: (signals: AbortSignal[]) => AbortSignal }).any;
    if (typeof any === "function") {
      signal = any([caller, deadline.signal]);
    } else if (caller.aborted) {
      deadline.abort();
    } else {
      const forward = () => deadline.abort();
      caller.addEventListener("abort", forward, { once: true });
      detach = () => caller.removeEventListener("abort", forward);
    }
  }
  return {
    signal,
    timedOut: () => fired,
    clear: () => {
      clearTimeout(timer);
      detach();
    },
  };
}

/**
 * `fetch` with a deadline. Never throws: the outcome says whether a response
 * arrived, the deadline passed, the network failed, or the caller aborted.
 * With `retry`, a read is attempted once more after up to 500 ms of jitter on
 * a timeout, network failure or 502/503/504. Writes must not pass `retry`
 * (the mobile outbox owns write retry).
 */
export async function fetchWithDeadline(
  url: string,
  init: RequestInit,
  opts: { timeoutMs: number; retry: boolean; retryOnStatus?: boolean },
): Promise<FetchOutcome> {
  const attempt = async (): Promise<FetchOutcome> => {
    const deadline = deadlineSignal(opts.timeoutMs, init.signal);
    try {
      return { kind: "response", res: await fetch(url, { ...init, signal: deadline.signal }) };
    } catch {
      if (deadline.timedOut()) return { kind: "timeout" };
      if (init.signal?.aborted) return { kind: "aborted" };
      return { kind: "network" };
    } finally {
      deadline.clear();
    }
  };
  const first = await attempt();
  if (!opts.retry || init.signal?.aborted) return first;
  const retryable =
    first.kind === "timeout" || first.kind === "network" ||
    (first.kind === "response" && opts.retryOnStatus !== false && (await transientStatus(first.res)));
  if (!retryable) return first;
  await new Promise((resolve) => setTimeout(resolve, Math.round(Math.random() * RETRY_JITTER_MS)));
  if (init.signal?.aborted) return first;
  return attempt();
}

/** 502/503/504, except a service that is simply not configured here (retrying cannot help). */
async function transientStatus(res: Response): Promise<boolean> {
  if (!RETRYABLE_STATUSES.has(res.status)) return false;
  try {
    const body = (await res.clone().json()) as { error?: { code?: unknown } } | null;
    const code = body?.error?.code;
    return !(typeof code === "string" && /UNCONFIGURED$/.test(code));
  } catch {
    return true;
  }
}

export function timeoutError(): { code: "REQUEST_TIMEOUT"; message: string; ref: string; details: { retryable: true } } {
  return { code: "REQUEST_TIMEOUT", message: "The request took too long", ref: "AIVO-TIMEOUT", details: { retryable: true } };
}
