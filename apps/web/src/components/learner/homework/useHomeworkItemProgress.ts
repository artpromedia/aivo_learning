"use client";

/**
 * Per-item homework progress + session draft/phase synchronization over the
 * server-authoritative reducer & tutor-svc runtimeState ledger (HWF-03, MHW-04).
 *
 * Honesty rules (W3 §5.10/§5.15/§5.16):
 *  - Hydration failure degrades to all-`not_seen` — chips simply start
 *    fresh; nothing is fabricated.
 *  - Events mirror the SHARED reducer (`nextItemState`) locally so the
 *    chips reflect what the learner really just did, and fire the real
 *    event to the server.
 *  - `syncSessionState` persists per-question drafts, studio phases, and active
 *    question number to `PATCH /api/tutors/homework/session/:id/state` with
 *    monotonic `clientRevision` + `clientEventId`.
 *  - `flush()` awaits all in-flight item-event and session-state writes so
 *    "Save & Exit" only claims saved after server acknowledgement.
 */
import * as React from "react";
import {
  applyHomeworkItemEvent,
  isHomeworkItemState,
  summarizeItems,
  type HomeworkItemEvent,
  type HomeworkItemProgress,
  type HomeworkItemState,
  type HomeworkJourneySummary,
} from "@aivo/lesson-shell/client";
import type { HomeworkSessionRuntimeState } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { discoveryFailure } from "@/lib/discovery-hold";

export type HomeworkSaveStatus = "idle" | "saving" | "saved" | "device_only" | "failed";

function nextClientEventId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function homeworkProgressCacheKey(
  learnerId: string,
  assignmentId: string,
  assignmentVersion = 1,
): string {
  return `aivo.homework-progress.v2:${learnerId}:${assignmentId}:v${assignmentVersion}`;
}

export function purgeHomeworkLocalCache(learnerId?: string): void {
  try {
    if (typeof window === "undefined" || !window.localStorage) return;
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (!k) continue;
      if (
        k.startsWith("aivo.homework-progress.") ||
        k.startsWith("aivo.homework-scratchpad.")
      ) {
        if (!learnerId || k.includes(learnerId) || k.startsWith("aivo.homework-scratchpad.v1.")) {
          keysToRemove.push(k);
        }
      }
    }
    for (const k of keysToRemove) window.localStorage.removeItem(k);
  } catch {
    // Best-effort storage hygiene.
  }
}

/**
 * Defensive row normalizer: the wire payload is whatever the progress BFF
 * returns (a rows array, or an object wrapping one). Anything that does not
 * validate against the shared contract is dropped, never guessed at.
 */
export function normalizeProgressRows(payload: unknown): HomeworkItemProgress[] {
  const arr: unknown = Array.isArray(payload)
    ? payload
    : payload && typeof payload === "object"
      ? ((payload as Record<string, unknown>).items ?? (payload as Record<string, unknown>).progress)
      : null;
  if (!Array.isArray(arr)) return [];
  const rows: HomeworkItemProgress[] = [];
  for (const raw of arr) {
    if (!raw || typeof raw !== "object") continue;
    const r = raw as Record<string, unknown>;
    const itemIndex = typeof r.itemIndex === "number" ? r.itemIndex : Number.NaN;
    const state = typeof r.state === "string" && isHomeworkItemState(r.state) ? r.state : null;
    if (!Number.isInteger(itemIndex) || itemIndex < 0 || !state) continue;
    rows.push({
      itemIndex,
      state,
      hintStep: typeof r.hintStep === "number" && r.hintStep > 0 ? Math.floor(r.hintStep) : 0,
      updatedAt: typeof r.updatedAt === "string" ? r.updatedAt : "",
      // C1: the recorded check count, when the store sends one. Without it a
      // "done" or "got_help" row cannot be told apart from a row that was
      // really checked, and is not counted as tried.
      ...(typeof r.checks === "number" && r.checks >= 0 ? { checks: Math.floor(r.checks) } : {}),
    });
  }
  return rows;
}

export interface HomeworkProgressOptions {
  sessionId?: string;
  assignmentVersion?: number;
  initialRuntimeState?: HomeworkSessionRuntimeState;
  onDiscoveryGate?: (gate: "hold" | "unavailable", retry: () => Promise<boolean>) => void;
}

export interface HomeworkProgressStore {
  /** True once the hydration read settled (success OR failure). */
  hydrated: boolean;
  /** Server rows or resumed session state really carried prior activity. */
  hadPriorWork: boolean;
  /**
   * null = no write attempted/answered yet; true = the latest progress/state write
   * (or the hydration read) reached the service; false = the latest write failed.
   */
  persisted: boolean | null;
  /** Explicit truthful save state for UI banners and Save & Exit. */
  saveStatus: HomeworkSaveStatus;
  /** Next monotonic client revision for draft/phase saves. */
  nextRevision: () => number;
  stateOf: (itemIndex: number) => HomeworkItemState;
  hintStepOf: (itemIndex: number) => number;
  /** The server row set (hydrated + locally-mirrored events). */
  rows: HomeworkItemProgress[];
  summary: () => HomeworkJourneySummary;
  /**
   * Apply a REAL event: local mirror via the shared reducer + tracked server write.
   */
  send: (itemIndex: number, event: HomeworkItemEvent["type"], hintStep?: number) => void;
  /**
   * Persist draft answer, work notes, studio phase, or active question number
   * to tutor-svc with monotonic revision tracking.
   */
  syncSessionState: (patch: Omit<api.HomeworkSessionStatePatch, "clientRevision" | "clientEventId"> & { clientRevision?: number }) => Promise<boolean>;
  /**
   * Await all in-flight item-event and session-state writes; resolves true ONLY
   * when server persistence succeeded.
   */
  flush: () => Promise<boolean>;
  /** The item to land on when resuming (saved runtimeState or latest active row, else 0). */
  resumeIndex: () => number;
}

export function useHomeworkItemProgress(
  learnerId: string,
  assignmentId: string,
  totalItems: number,
  options?: HomeworkProgressOptions,
): HomeworkProgressStore {
  const sessionId = options?.sessionId;
  const assignmentVersion = options?.assignmentVersion ?? 1;
  const initialRuntimeState = options?.initialRuntimeState;

  const [rowsByIndex, setRowsByIndex] = React.useState<Map<number, HomeworkItemProgress>>(
    () => new Map(),
  );
  const [hydrated, setHydrated] = React.useState(false);
  const [hadPriorWork, setHadPriorWork] = React.useState(false);
  const [persisted, setPersisted] = React.useState<boolean | null>(null);
  const [saveStatus, setSaveStatus] = React.useState<HomeworkSaveStatus>("idle");

  const persistedRef = React.useRef<boolean | null>(null);
  const revisionRef = React.useRef<number>(
    typeof initialRuntimeState?.lastSavedRevision === "number"
      ? initialRuntimeState.lastSavedRevision
      : 0,
  );
  const pendingWritesRef = React.useRef<Set<Promise<boolean>>>(new Set());

  React.useEffect(() => {
    if (
      typeof initialRuntimeState?.lastSavedRevision === "number" &&
      initialRuntimeState.lastSavedRevision > revisionRef.current
    ) {
      revisionRef.current = initialRuntimeState.lastSavedRevision;
    }
  }, [initialRuntimeState?.lastSavedRevision]);

  const trackWrite = React.useCallback((work: () => Promise<boolean>): Promise<boolean> => {
    setSaveStatus("saving");
    const p = work()
      .then((ok) => {
        persistedRef.current = ok;
        setPersisted(ok);
        setSaveStatus(ok ? "saved" : "device_only");
        return ok;
      })
      .catch(() => {
        persistedRef.current = false;
        setPersisted(false);
        setSaveStatus("failed");
        return false;
      })
      .finally(() => {
        pendingWritesRef.current.delete(p);
      });
    pendingWritesRef.current.add(p);
    return p;
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    setHydrated(false);
    const hasRuntimeDrafts = Boolean(
      initialRuntimeState?.drafts && Object.keys(initialRuntimeState.drafts).length > 0,
    );
    setHadPriorWork(hasRuntimeDrafts);
    void (async () => {
      try {
        const res = await api.listHomeworkItemProgress(learnerId, assignmentId);
        if (cancelled) return;
        if (res.status === "success") {
          const rows = normalizeProgressRows(res.data as unknown).filter(
            (r) => r.itemIndex < totalItems,
          );
          setRowsByIndex(new Map(rows.map((r) => [r.itemIndex, r])));
          setHadPriorWork(hasRuntimeDrafts || rows.some((r) => r.state !== "not_seen"));
          persistedRef.current = true;
          setPersisted(true);
          setSaveStatus("saved");
        } else if (res.status === "error") {
          const discovery = discoveryFailure(res.error);
          if (discovery) {
            options?.onDiscoveryGate?.(discovery, async () => {
              const retried = await api.listHomeworkItemProgress(learnerId, assignmentId);
              if (retried.status !== "success") return false;
              const rows = normalizeProgressRows(retried.data as unknown).filter(
                (r) => r.itemIndex < totalItems,
              );
              setRowsByIndex(new Map(rows.map((r) => [r.itemIndex, r])));
              setHadPriorWork(hasRuntimeDrafts || rows.some((r) => r.state !== "not_seen"));
              persistedRef.current = true;
              setPersisted(true);
              setSaveStatus("saved");
              return true;
            });
          }
        }
      } catch (err) {
        console.warn("homework item progress hydration failed", err);
      } finally {
        if (!cancelled) setHydrated(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [learnerId, assignmentId, totalItems, initialRuntimeState, options?.onDiscoveryGate]);

  const stateOf = React.useCallback(
    (itemIndex: number): HomeworkItemState => rowsByIndex.get(itemIndex)?.state ?? "not_seen",
    [rowsByIndex],
  );
  const hintStepOf = React.useCallback(
    (itemIndex: number): number => rowsByIndex.get(itemIndex)?.hintStep ?? 0,
    [rowsByIndex],
  );

  const nextRevision = React.useCallback((): number => {
    revisionRef.current += 1;
    return revisionRef.current;
  }, []);

  const send = React.useCallback(
    (itemIndex: number, event: HomeworkItemEvent["type"], hintStep?: number) => {
      setRowsByIndex((prev) => {
        const next = new Map(prev);
        // C1: the shared row reducer keeps the check count next to the state,
        // so a done tap is never mirrored as a try.
        next.set(
          itemIndex,
          applyHomeworkItemEvent(prev.get(itemIndex), itemIndex, { type: event } as HomeworkItemEvent, { hintStep }),
        );
        return next;
      });
      const clientEventId = nextClientEventId("hw-item");
      void trackWrite(async () => {
        const payload = { type: event } as HomeworkItemEvent;
        const res = await api.sendHomeworkItemEvent(
          learnerId,
          assignmentId,
          itemIndex,
          payload,
          hintStep,
          clientEventId,
        );
        if (res.status === "success") {
          const [row] = normalizeProgressRows([res.data as unknown]);
          if (row) {
            setRowsByIndex((prev) => {
              const next = new Map(prev);
              // A store that does not send `checks` must not erase the count
              // this device recorded for its own check events.
              const localChecks = prev.get(row.itemIndex)?.checks;
              next.set(
                row.itemIndex,
                row.checks === undefined && localChecks !== undefined ? { ...row, checks: localChecks } : row,
              );
              return next;
            });
          }
          return true;
        }
        const discovery = res.status === "error" ? discoveryFailure(res.error) : null;
        if (discovery) {
          options?.onDiscoveryGate?.(discovery, async () => {
            const retried = await api.sendHomeworkItemEvent(
              learnerId,
              assignmentId,
              itemIndex,
              payload,
              hintStep,
              clientEventId,
            );
            return retried.status === "success";
          });
        }
        console.warn("homework item event not persisted", event, res.error?.code);
        return false;
      });
    },
    [learnerId, assignmentId, trackWrite, options?.onDiscoveryGate],
  );

  const syncSessionState = React.useCallback(
    async (
      patch: Omit<api.HomeworkSessionStatePatch, "clientRevision" | "clientEventId"> & {
        clientRevision?: number;
      },
    ): Promise<boolean> => {
      const clientRevision = patch.clientRevision ?? nextRevision();
      try {
        if (typeof window !== "undefined" && window.localStorage) {
          const cacheKey = homeworkProgressCacheKey(learnerId, assignmentId, assignmentVersion);
          window.localStorage.setItem(
            cacheKey,
            JSON.stringify({
              learnerId,
              assignmentId,
              assignmentVersion,
              clientRevision,
              patch,
              savedAt: new Date().toISOString(),
            }),
          );
        }
      } catch {
        // Storage unavailable; server state remains primary.
      }
      if (
        !sessionId ||
        !("patchHomeworkSessionState" in api) ||
        typeof api.patchHomeworkSessionState !== "function"
      ) {
        persistedRef.current = false;
        setPersisted(false);
        setSaveStatus("device_only");
        return false;
      }
      const clientEventId = nextClientEventId("hw-state");
      return trackWrite(async () => {
        const payload = {
          ...patch,
          clientRevision,
          clientEventId,
        };
        const res = await api.patchHomeworkSessionState(sessionId, payload);
        if (res.status === "success" && res.data?.acknowledged) {
          if (typeof res.data.revision === "number" && res.data.revision > revisionRef.current) {
            revisionRef.current = res.data.revision;
          }
          return true;
        }
        const discovery = res.status === "error" ? discoveryFailure(res.error) : null;
        if (discovery) {
          options?.onDiscoveryGate?.(discovery, async () => {
            const retried = await api.patchHomeworkSessionState(sessionId, payload);
            return retried.status === "success" && !!retried.data?.acknowledged;
          });
        }
        return false;
      });
    },
    [learnerId, assignmentId, assignmentVersion, sessionId, nextRevision, trackWrite, options?.onDiscoveryGate],
  );

  const flush = React.useCallback(async (): Promise<boolean> => {
    const pending = [...pendingWritesRef.current];
    if (pending.length > 0) {
      const results = await Promise.all(pending);
      if (results.some((ok) => !ok)) return false;
    }
    return persistedRef.current !== false;
  }, []);

  const rows = React.useMemo(() => [...rowsByIndex.values()], [rowsByIndex]);
  const summary = React.useCallback(() => summarizeItems(rows, totalItems), [rows, totalItems]);

  const resumeIndex = React.useCallback((): number => {
    if (initialRuntimeState?.currentProblemNumber != null) {
      const parsed = Number(initialRuntimeState.currentProblemNumber);
      if (Number.isInteger(parsed) && parsed >= 1 && parsed <= totalItems) {
        return parsed - 1;
      }
    }
    const active = rows
      .filter((r) => r.state === "seen" || r.state === "tried" || r.state === "got_help")
      .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
    if (active.length > 0) return active[0].itemIndex;
    for (let i = 0; i < totalItems; i += 1) {
      if ((rowsByIndex.get(i)?.state ?? "not_seen") === "not_seen") return i;
    }
    return 0;
  }, [initialRuntimeState?.currentProblemNumber, rows, rowsByIndex, totalItems]);

  return {
    hydrated,
    hadPriorWork,
    persisted,
    saveStatus,
    nextRevision,
    stateOf,
    hintStepOf,
    rows,
    summary,
    send,
    syncSessionState,
    flush,
    resumeIndex,
  };
}
