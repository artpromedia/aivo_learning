/**
 * useResult — consume the data layer uniformly, with loading / error / empty
 * / success for free.
 *
 *   const r = useResult(() => api.listConversations(), []);
 *   if (r.status === "loading") return <Loading />;
 *   if (r.status === "error")   return <ErrorState onRetry={r.reload} />;
 *   if (!r.data?.length)        return <EmptyState />;
 *   return <List items={r.data} />;
 *
 * GL-F10 — the previous 26-line version let stale async state win:
 *
 *   1. `alive` was scoped to one `load()` call and its cleanup was RETURNED
 *      from load. `useEffect` wired that up for dependency changes, but the
 *      `reload` the hook hands out is the same function — so every manual
 *      reload (a retry button, or FocusPairingPanel's poll interval) dropped
 *      its cleanup on the floor and could no longer be cancelled. Two
 *      overlapping reloads raced and the SLOWER response won, rendering
 *      older data over newer.
 *   2. `fetcher().then(...)` had no `.catch()`. A rejection — a network
 *      failure, or anything thrown inside the fetcher — became an unhandled
 *      rejection and the state stayed "loading" FOREVER: a spinner with no
 *      error, no retry, and nothing in the UI to say so.
 *   3. Nothing tied the request to the identity it was made for. If a caller
 *      omitted the learner from `deps`, learner A's data kept rendering
 *      under learner B after a switch.
 *   4. Callers with nothing to fetch yet passed `new Promise<never>(() => {})`
 *      — a promise that never settles — to stay in loading. 23 files did
 *      this; each render created another permanently pending promise.
 *
 * This version tracks a request GENERATION: every settle is checked against
 * the generation current at the time it resolves, and a stale one is
 * discarded rather than written to state. Generations advance on dependency
 * change, on identity change, on manual reload, and on unmount, so the
 * newest request always wins regardless of completion order. Fetchers that
 * accept an AbortSignal also get their HTTP request aborted.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Result } from "../contracts/types";
import { timeoutError } from "./wire/timeout";

/** A fetcher may ignore the signal (existing callers) or honour it. */
export type ResultFetcher<T> = (signal?: AbortSignal) => Promise<Result<T>>;

export interface UseResultOptions {
  /**
   * The identity this request belongs to — tenant, learner, role, grant, or
   * any combination. A change DISCARDS in-flight responses and resets state
   * to loading, so data fetched for one identity can never be presented
   * under another. Pass a stable primitive or an array of primitives.
   */
  identity?: unknown;
  /**
   * False when there is nothing to fetch yet (an unresolved learner id, a
   * closed panel). The hook reports `loading` and issues no request — the
   * honest replacement for passing a promise that never settles.
   */
  enabled?: boolean;
  /** Bound a read whose promise does not settle, including a mocked fetcher. */
  timeoutMs?: number;
}

export interface UseResultState<T> extends Result<T> {
  /**
   * Re-run the fetcher, cancelling anything already in flight.
   *
   * A reload over data already in hand does NOT drop back to `loading`: it
   * keeps the current data and raises `isFetching`. Resetting to loading
   * unmounts everything under the caller's `status === "loading"` branch, so
   * a refresh would destroy local state inside it — an acknowledgment
   * receipt, an open composer, a scroll position — and flash a skeleton over
   * a screen that already had content.
   */
  reload: () => void;
  /** True while a request is in flight, including a reload over existing data. */
  isFetching: boolean;
  /** False while `enabled` is false — loading, but nothing was requested. */
  isEnabled: boolean;
}

/** Everything a rejection can be, normalized into the house error shape. */
function normalizeRejection(err: unknown): Result<never> {
  // An abort is this hook cancelling its own request; it is never an error to
  // show. The generation check usually drops it first — this only shapes the
  // value for the case where no replacement request followed.
  const isAbort =
    (typeof DOMException === "function" &&
      err instanceof DOMException &&
      err.name === "AbortError") ||
    (err instanceof Error && err.name === "AbortError");
  if (isAbort) return { status: "loading" };

  const message =
    err instanceof Error
      ? err.message
      : typeof err === "string"
        ? err
        : "The request could not be completed.";
  return {
    status: "error",
    error: {
      code: err instanceof Error && err.name ? `client_${err.name}` : "client_exception",
      message,
    },
  };
}

/** Stable string key for an identity value, so an array or object works. */
function identityKey(identity: unknown): string {
  if (identity === undefined) return "";
  if (identity === null) return "null";
  // A separator that cannot appear inside a uuid, slug or role name, so
  // ["a", "b"] and ["a:b"] never collide.
  if (Array.isArray(identity)) return identity.map(identityKey).join("|␟|");
  if (typeof identity === "object") {
    try {
      return JSON.stringify(identity);
    } catch {
      return String(identity);
    }
  }
  return String(identity);
}

export function useResult<T>(
  fetcher: ResultFetcher<T>,
  deps: unknown[] = [],
  options: UseResultOptions = {},
): UseResultState<T> {
  const { identity, enabled = true, timeoutMs } = options;
  const key = identityKey(identity);

  // A dependency change renders before the effect below can clear the old
  // result. Bind data to its request scope so even that first frame is safe.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const scope = useMemo(() => ({}), [...deps, key, enabled, timeoutMs]);
  const [snapshot, setSnapshot] = useState<{
    scope: object;
    result: Result<T>;
    isFetching: boolean;
  }>({ scope, result: { status: "loading" }, isFetching: enabled });
  const activeScope = useRef<object | null>(scope);

  /**
   * The generation a settle must still belong to in order to be written.
   * A ref, not state: it has to be readable by callbacks that closed over an
   * earlier render, and bumping it must not itself trigger a render.
   */
  const generation = useRef(0);
  const controller = useRef<AbortController | null>(null);
  const deadline = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Kept in a ref so `load` stays stable when the fetcher identity changes. */
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  /**
   * `reset` clears any data first — the request is for a DIFFERENT identity
   * or dependency set, so showing what we already have would be showing it
   * under the wrong subject. `refresh` keeps data already in hand for the
   * same identity, because a re-read of the same thing is not a reason to
   * blank the screen.
   */
  const load = useCallback(
    (mode: "reset" | "refresh" = "reset") => {
      // A delayed callback from a previous screen must not abort the new read.
      if (mode === "refresh" && activeScope.current !== scope) return;
      // Anything in flight belongs to an older generation from here on, and
      // its HTTP request is aborted if the fetcher honoured the signal.
      const mine = ++generation.current;
      if (deadline.current) clearTimeout(deadline.current);
      deadline.current = null;
      controller.current?.abort();
      if (!enabled) {
        controller.current = null;
        setSnapshot({ scope, result: { status: "loading" }, isFetching: false });
        return;
      }
      const ac = typeof AbortController === "function" ? new AbortController() : null;
      controller.current = ac;
      // A refresh only keeps state that actually holds data; an error state
      // has nothing worth preserving, so that falls back to loading.
      setSnapshot((prev) => ({
        scope,
        result: mode === "refresh" && prev.scope === scope && prev.result.status === "success"
          ? prev.result
          : { status: "loading" },
        isFetching: true,
      }));

      let settled = false;
      const settle = (result: Result<T>) => {
        if (settled) return;
        if (generation.current !== mine) return; // a newer request owns the state
        settled = true;
        if (deadline.current) clearTimeout(deadline.current);
        deadline.current = null;
        setSnapshot({ scope, result, isFetching: false });
      };
      const fail = (err: unknown) => {
        if (settled) return;
        if (generation.current !== mine) return;
        settled = true;
        if (deadline.current) clearTimeout(deadline.current);
        deadline.current = null;
        setSnapshot({ scope, result: normalizeRejection(err) as Result<T>, isFetching: false });
      };

      // Called SYNCHRONOUSLY, so a fetcher that resolves immediately settles
      // in the same batch as the state above and no intermediate `loading`
      // render is ever committed. A synchronous throw is caught here and
      // normalized exactly like a rejection — it used to escape as an
      // exception and leave the hook stuck in loading forever.
      try {
        const pending = fetcherRef.current(ac?.signal);
        if (timeoutMs != null && timeoutMs > 0) {
          deadline.current = setTimeout(() => {
            ac?.abort();
            settle({ status: "error", error: timeoutError() });
          }, timeoutMs);
        }
        Promise.resolve(pending).then(
          (result) => settle(result ?? { status: "loading" }),
          fail,
        );
      } catch (err) {
        fail(err);
      }
    },
    [scope, enabled, timeoutMs],
  );

  useEffect(() => {
    activeScope.current = scope;
    load("reset");
    // Unmount (or a re-run) invalidates the generation, so a response that
    // arrives afterwards is dropped instead of being written for a stale
    // identity — and its request is aborted.
    return () => {
      activeScope.current = null;
      generation.current += 1;
      if (deadline.current) clearTimeout(deadline.current);
      deadline.current = null;
      controller.current?.abort();
      controller.current = null;
    };
  }, [load, scope]);

  const reload = useCallback(() => load("refresh"), [load]);

  return useMemo<UseResultState<T>>(() => {
    if (snapshot.scope !== scope) {
      return { status: "loading", reload, isFetching: enabled, isEnabled: enabled };
    }
    return { ...snapshot.result, reload, isFetching: snapshot.isFetching, isEnabled: enabled };
  }, [snapshot, scope, reload, enabled]);
}
