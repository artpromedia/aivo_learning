"use client";

/**
 * Per-item homework progress over the server-authoritative reducer
 * (BFF routes surfaced as api.listHomeworkItemProgress /
 * api.sendHomeworkItemEvent).
 *
 * Honesty rules (W3 §5.10/§5.15/§5.16):
 *  - Hydration failure degrades to all-`not_seen` — chips simply start
 *    fresh; nothing is fabricated.
 *  - Events mirror the SHARED reducer (`nextItemState`) locally so the
 *    chips reflect what the learner really just did, and fire the real
 *    event to the server. A failed write is logged and remembered
 *    (`persisted:false`) so Save & exit can tell the truth — it never
 *    blocks the learner.
 *  - `hadPriorWork` is true only when the server actually returned rows
 *    with activity (drives the honest "Welcome back" resume banner).
 */
import * as React from "react";
import {
  isHomeworkItemState,
  nextItemState,
  summarizeItems,
  type HomeworkItemEvent,
  type HomeworkItemProgress,
  type HomeworkItemState,
  type HomeworkJourneySummary,
} from "@aivo/lesson-shell/client";
import * as api from "@/lib/api";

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
    });
  }
  return rows;
}

export interface HomeworkProgressStore {
  /** True once the hydration read settled (success OR failure). */
  hydrated: boolean;
  /** Server rows really carried prior activity (drives the resume banner). */
  hadPriorWork: boolean;
  /**
   * null = no write attempted/answered yet; true = the latest progress write
   * (or the hydration read) reached the service; false = the latest write
   * failed. Save & exit words its claim from this — never from hope.
   */
  persisted: boolean | null;
  stateOf: (itemIndex: number) => HomeworkItemState;
  hintStepOf: (itemIndex: number) => number;
  /** The server row set (hydrated + locally-mirrored events). */
  rows: HomeworkItemProgress[];
  summary: () => HomeworkJourneySummary;
  /**
   * Apply a REAL event: local mirror via the shared reducer + fire-and-log
   * to the server. `hintStep` = max ladder step really shown for the item.
   */
  send: (itemIndex: number, event: HomeworkItemEvent["type"], hintStep?: number) => void;
  /** The item to land on when resuming (latest in-progress row, else 0). */
  resumeIndex: () => number;
}

export function useHomeworkItemProgress(
  learnerId: string,
  assignmentId: string,
  totalItems: number,
): HomeworkProgressStore {
  const [rowsByIndex, setRowsByIndex] = React.useState<Map<number, HomeworkItemProgress>>(
    () => new Map(),
  );
  const [hydrated, setHydrated] = React.useState(false);
  const [hadPriorWork, setHadPriorWork] = React.useState(false);
  const [persisted, setPersisted] = React.useState<boolean | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    setHydrated(false);
    setHadPriorWork(false);
    void (async () => {
      try {
        const res = await api.listHomeworkItemProgress(learnerId, assignmentId);
        if (cancelled) return;
        if (res.status === "success") {
          const rows = normalizeProgressRows(res.data as unknown).filter(
            (r) => r.itemIndex < totalItems,
          );
          setRowsByIndex(new Map(rows.map((r) => [r.itemIndex, r])));
          setHadPriorWork(rows.some((r) => r.state !== "not_seen"));
          setPersisted(true);
        }
        // error → keep the all-not_seen default; chips start fresh.
      } catch (err) {
        // Progress API absent/unreachable — degrade without fabricating.
        console.warn("homework item progress hydration failed", err);
      } finally {
        if (!cancelled) setHydrated(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [learnerId, assignmentId, totalItems]);

  const stateOf = React.useCallback(
    (itemIndex: number): HomeworkItemState => rowsByIndex.get(itemIndex)?.state ?? "not_seen",
    [rowsByIndex],
  );
  const hintStepOf = React.useCallback(
    (itemIndex: number): number => rowsByIndex.get(itemIndex)?.hintStep ?? 0,
    [rowsByIndex],
  );

  const send = React.useCallback(
    (itemIndex: number, event: HomeworkItemEvent["type"], hintStep?: number) => {
      // Local mirror through the SHARED reducer — same semantics the server
      // applies, so the chips can never say something the ledger would not.
      setRowsByIndex((prev) => {
        const current = prev.get(itemIndex);
        const next = new Map(prev);
        next.set(itemIndex, {
          itemIndex,
          state: nextItemState(current?.state ?? "not_seen", { type: event } as HomeworkItemEvent),
          hintStep: Math.max(current?.hintStep ?? 0, hintStep ?? 0),
          updatedAt: new Date().toISOString(),
        });
        return next;
      });
      void (async () => {
        try {
          const res = await api.sendHomeworkItemEvent(
            learnerId,
            assignmentId,
            itemIndex,
            { type: event } as HomeworkItemEvent,
            hintStep,
          );
          setPersisted(res.status === "success");
          if (res.status === "success") {
            // The server applied the SAME shared reducer — adopt its row so
            // the chips always show the authoritative ledger state.
            const [row] = normalizeProgressRows([res.data as unknown]);
            if (row) {
              setRowsByIndex((prev) => {
                const next = new Map(prev);
                next.set(row.itemIndex, row);
                return next;
              });
            }
          } else {
            console.warn("homework item event not persisted", event, res.error?.code);
          }
        } catch (err) {
          // Never blocks the learner; Save & exit reads `persisted`.
          setPersisted(false);
          console.warn("homework item event failed", event, err);
        }
      })();
    },
    [learnerId, assignmentId],
  );

  const rows = React.useMemo(() => [...rowsByIndex.values()], [rowsByIndex]);
  const summary = React.useCallback(() => summarizeItems(rows, totalItems), [rows, totalItems]);

  const resumeIndex = React.useCallback((): number => {
    // Latest actively-worked row (not done / parked) wins; else the first
    // untouched item; else item 0. Only ever derived from REAL rows.
    const active = rows
      .filter((r) => r.state === "seen" || r.state === "tried" || r.state === "got_help")
      .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
    if (active.length > 0) return active[0].itemIndex;
    for (let i = 0; i < totalItems; i += 1) {
      if ((rowsByIndex.get(i)?.state ?? "not_seen") === "not_seen") return i;
    }
    return 0;
  }, [rows, rowsByIndex, totalItems]);

  return { hydrated, hadPriorWork, persisted, stateOf, hintStepOf, rows, summary, send, resumeIndex };
}
