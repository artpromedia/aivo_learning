"use client";

import { useEffect, useState } from "react";
import { Badge, Card } from "@/components/primitives";
import { bffGet, bffMutate } from "@/lib/platform-api/client";

/**
 * D06/R15 — ProviderRecoveryQueue + ReconciliationProgress. Everything on
 * this screen is the durable inbox truth: per-rail status counts, stale
 * leases, backlog age and the rail's ACTUAL replay capability. A global
 * "ok" never hides unrecoverable events; replays report per-rail effects
 * with nothing optimistically cleared; the reconciliation panel shows the
 * persisted sweep cursor (mid-sweep resumes where it stopped, never from
 * the start).
 */

interface RailView {
  rail: string;
  counts: Record<string, number>;
  staleLeases: number;
  oldestUnappliedAt: string | null;
  replay: { canReplay: boolean; note: string };
}

interface RecoveryView {
  ok: boolean;
  /** B15: the rail picture alone — ok additionally requires a KNOWN
   *  reconciliation cursor, so railsOk true + ok false means degraded
   *  cursor durability, not payment backlog. */
  railsOk?: boolean;
  rails: RailView[];
  reconciliation: {
    state: "unknown" | "never_ran" | "mid_sweep" | "tail_reached";
    degraded?: boolean;
    sweepEpoch?: number;
    resumeCursorPresent?: boolean;
    updatedAt?: string;
  };
  generatedAt: string;
}

interface ReplayOutcome {
  ok: boolean;
  replayed: number;
  failed: number;
  unrecoverable: number;
  /** B15: domain effect ran but the durable applied transition was another
   *  worker's — pending, never counted as this pass's success. */
  leaseLost?: number;
  rails: Array<{
    rail: string;
    due: number;
    replayed: number;
    failed: number;
    unrecoverable: number;
    leaseLost?: number;
    skipped?: string;
  }>;
}

const getRecovery = () =>
  bffGet<RecoveryView | null>("billing/api/billing/ops/recovery", () => null, (w) => w as RecoveryView);

export function RecoveryClient() {
  const [view, setView] = useState<RecoveryView | null>(null);
  const [failed, setFailed] = useState(false);
  const [replaying, setReplaying] = useState(false);
  const [outcome, setOutcome] = useState<ReplayOutcome | null>(null);

  async function load() {
    const result = await getRecovery();
    if (result.status === "success" && result.data) {
      setView(result.data);
      setFailed(false);
    } else {
      setFailed(true);
    }
  }
  useEffect(() => {
    void load();
  }, []);

  async function replay() {
    setReplaying(true);
    const result = await bffMutate<ReplayOutcome>("POST", "billing/api/billing/ops/recovery/replay", { limit: 50 });
    setReplaying(false);
    if (result.status === "success") {
      setOutcome(result.data);
      await load();
    } else {
      setFailed(true);
    }
  }

  if (failed && !view) {
    return (
      <Card>
        <p className="py-6 text-center text-sm font-bold text-ink">◌ Recovery state couldn&apos;t be read</p>
        <p className="pb-4 text-center text-[12.5px] text-slate-500">
          The billing inbox source is unreachable — queue depths are unknown right now, not zero.
        </p>
      </Card>
    );
  }
  if (!view) {
    return <Card><p className="py-6 text-center text-sm text-slate-400">Loading…</p></Card>;
  }

  return (
    <div className="space-y-4">
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[14px] font-bold text-ink">
            {view.ok
              ? "✓ All rails clean"
              : view.railsOk && view.reconciliation.state === "unknown"
                ? "◐ Rails clean — reconciliation durability degraded"
                : "⚠ Unrecovered payment events exist"}
          </p>
          <button
            type="button"
            disabled={replaying}
            onClick={() => void replay()}
            className="min-h-[40px] rounded-lg bg-aivo-primary px-4 text-[13px] font-bold text-white disabled:opacity-50"
          >
            {replaying ? "Replaying…" : "Run replay pass"}
          </button>
        </div>
        {!view.ok && view.railsOk && view.reconciliation.state === "unknown" && (
          <p className="mt-1 text-[12.5px] text-slate-500">
            The sweep cursor could not be read — resumability is unknown, so this screen is not green (B15).
          </p>
        )}
        {!view.ok && !(view.railsOk && view.reconciliation.state === "unknown") && (
          <p className="mt-1 text-[12.5px] text-slate-500">
            A green banner never hides dead-letter or unrecoverable rows — the per-rail truth is below.
          </p>
        )}
      </Card>

      <Card className="!p-0">
        <table className="w-full text-left text-[13px]">
          <thead>
            <tr className="text-[11px] uppercase tracking-wide text-slate-400">
              <th className="px-5 py-3 font-bold">Rail</th>
              <th className="px-4 py-3 font-bold">Retryable</th>
              <th className="px-4 py-3 font-bold">Dead-letter</th>
              <th className="px-4 py-3 font-bold">Stale leases</th>
              <th className="px-4 py-3 font-bold">Oldest unapplied</th>
              <th className="px-4 py-3 font-bold">Replay capability</th>
            </tr>
          </thead>
          <tbody>
            {view.rails.map((rail) => {
              const retryable = rail.counts.retryable ?? 0;
              const dead = rail.counts.dead_letter ?? 0;
              const clean = retryable === 0 && dead === 0 && rail.staleLeases === 0;
              return (
                <tr key={rail.rail} className="border-t border-plane-100 align-top">
                  <td className="px-5 py-3 font-semibold capitalize text-ink">{rail.rail}</td>
                  <td className="px-4 py-3">{retryable}</td>
                  <td className="px-4 py-3">
                    {dead > 0 ? <Badge tone="danger">⚠ {dead}</Badge> : "0"}
                  </td>
                  <td className="px-4 py-3">{rail.staleLeases}</td>
                  <td className="px-4 py-3 text-slate-500">
                    {clean ? "—" : (rail.oldestUnappliedAt ?? "unknown")}
                  </td>
                  <td className="px-4 py-3 text-[12px] text-slate-500">
                    {rail.replay.canReplay ? "✓" : "○"} {rail.replay.note}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>

      {outcome && (
        <Card>
          <h3 className="text-[14px] font-bold text-ink">Replay pass result</h3>
          <p className="mt-1 text-[12.5px] text-slate-600">
            {outcome.replayed} durably applied · {outcome.failed} failed · {outcome.unrecoverable} unrecoverable
            {(outcome.leaseLost ?? 0) > 0 ? ` · ${outcome.leaseLost} lease lost (owned by another worker — pending, not applied here)` : ""}
            {" "}— failures, unrecoverable and lease-lost rows stay in the queue; nothing was cleared optimistically.
          </p>
          <ul className="mt-2 space-y-1 font-mono text-[11.5px] text-slate-500">
            {outcome.rails.map((r) => (
              <li key={r.rail}>
                {r.rail}: due {r.due}, replayed {r.replayed}, failed {r.failed}, unrecoverable {r.unrecoverable}
                {(r.leaseLost ?? 0) > 0 ? `, lease lost ${r.leaseLost}` : ""}
                {r.skipped ? ` (skipped: ${r.skipped})` : ""}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card>
        <h3 className="text-[14px] font-bold text-ink">Reconciliation sweep</h3>
        {view.reconciliation.state === "unknown" && (
          <p className="mt-1 text-[12.5px] text-amber-700">
            ◌ Cursor state couldn&apos;t be read — DEGRADED durability: the sweep may not resume where it left
            off. Unknown is never shown as fresh.
          </p>
        )}
        {view.reconciliation.state === "never_ran" && (
          <p className="mt-1 text-[12.5px] text-slate-500">○ No reconciliation sweep has recorded a cursor yet.</p>
        )}
        {view.reconciliation.state === "mid_sweep" && (
          <p className="mt-1 text-[12.5px] text-slate-600">
            ◐ Sweep {view.reconciliation.sweepEpoch} is mid-run with a persisted resume cursor — the next budgeted
            tick continues where it stopped, never from the start. Updated {view.reconciliation.updatedAt}.
          </p>
        )}
        {view.reconciliation.state === "tail_reached" && (
          <p className="mt-1 text-[12.5px] text-slate-600">
            ✓ Sweep {view.reconciliation.sweepEpoch} reached the tail; the next run starts sweep{" "}
            {(view.reconciliation.sweepEpoch ?? 0) + 1}. Updated {view.reconciliation.updatedAt}.
          </p>
        )}
      </Card>
    </div>
  );
}
