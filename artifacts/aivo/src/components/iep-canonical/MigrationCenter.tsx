"use client";

/**
 * Integration/Migration Center — design_handoff_iep_agent
 * `01-information-architecture.md` `/admin/district/migration`.
 *
 * List (`listMigrationRuns`) → run detail (`getMigrationRun`, state stepper
 * + tallies + source-file digests + conflict queue) → resolve one conflict
 * (`resolveMigrationConflict` — the route exists, so it is wired) → apply
 * (`applyMigrationRun`, typed signer name) → rollback
 * (`rollbackMigrationRun`, typed reason).
 *
 * IRON RULES enforced here (see the co-located test file):
 *   1. APPLY-GATE-LOCKED-RENDERING: the apply gate's status is derived
 *      HONESTLY from the run's own `state` and its conflicts' own `state`
 *      field — "locked" always names every reason (open conflicts, dry run
 *      not yet passed) rather than a single collapsed "locked" word.
 *   2. A conflict resolution always records a chooser (`resolution`) AND a
 *      reason — never a silent auto-pick; the form blocks submit without
 *      both.
 *   3. A receipt's `signedBy` is the RAW actor id iep-svc returns — this
 *      screen never invents a display name for it.
 *   4. No Ed-Fi/integration-svc card is rendered — no existing apps/web
 *      pattern calls that surface, so this screen states plainly that Ed-Fi
 *      connector status lives in the ops console instead of fabricating one.
 */
import * as React from "react";
import {
  applyMigrationRun,
  getMigrationRun,
  listMigrationRuns,
  resolveMigrationConflict,
  rollbackMigrationRun,
  isCanonicalNotEnabled,
  type MigrationConflictWire,
  type MigrationRunDetailWire,
  type MigrationRunWire,
} from "@/lib/api/iepCanonical";
import { useResult } from "@/lib/api/useResult";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { NotEnabledState } from "./NotEnabledState";
import { Pill } from "./Pill";
import { Freshness } from "./Freshness";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { MIGRATION_CONFLICT_KIND_LABELS, MIGRATION_RUN_STATE_META } from "./tokens";
import type { StateVisual } from "./tokens";

const STEPPER_ORDER: (keyof typeof MIGRATION_RUN_STATE_META)[] = [
  "created", "inventory", "dry_run", "conflicts_pending", "ready_to_apply", "applying", "applied",
];
const TERMINAL_BRANCH = new Set(["rolled_back", "failed", "cancelled"]);

function runStateMeta(state: string): StateVisual {
  return (MIGRATION_RUN_STATE_META as Record<string, StateVisual>)[state] ?? { glyph: "○", label: state, text: "#64748B", bg: "#F1F5F9" };
}
function conflictKindLabel(kind: string): string {
  return (MIGRATION_CONFLICT_KIND_LABELS as Record<string, string>)[kind] ?? kind;
}

export function MigrationCenter() {
  const r = useResult(() => listMigrationRuns(), []);
  const [fetchedAt, setFetchedAt] = React.useState<number | null>(null);
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  React.useEffect(() => {
    if (r.status === "success") setFetchedAt(Date.now());
  }, [r.status, r.data]);

  if (r.status === "loading") {
    return (
      <div className="mx-auto max-w-[1120px] p-5">
        <AdminPageHeader title="Integration / migration center" />
        <div aria-hidden className="flex flex-col gap-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-20 animate-pulse rounded-md border border-default bg-surface" />
          ))}
        </div>
      </div>
    );
  }
  if (r.status === "error") {
    return (
      <div className="mx-auto max-w-[1120px] p-5">
        <AdminPageHeader title="Integration / migration center" />
        {isCanonicalNotEnabled(r.error) ? (
          <NotEnabledState />
        ) : (
          <div className="max-w-lg">
            <ErrorState title="Could not load migration runs" onRetry={r.reload} />
          </div>
        )}
      </div>
    );
  }

  const runs = r.data ?? [];

  return (
    <div className="mx-auto flex max-w-[1120px] flex-col gap-5 p-5">
      <AdminPageHeader
        title="Integration / migration center"
        description="Vendor migration runs, conflict queue, apply gate, and receipts."
        actions={<Freshness fetchedAt={fetchedAt} onRefresh={r.reload} />}
      />

      <div role="note" className="rounded-md border border-default bg-surface px-4 py-2.5 text-xs font-semibold text-muted-strong">
        No Ed-Fi connector card is shown here — apps/web has no existing integration-svc call pattern for Ed-Fi.
        Ed-Fi connector status lives in the ops console.
      </div>

      {runs.length === 0 ? (
        <EmptyState title="No migration runs yet" body="A migration run appears here once a district administrator starts one from the source-adapter tooling." />
      ) : (
        <div className={selectedId ? "grid gap-4 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]" : ""}>
          <ul className="overflow-hidden rounded-md border border-default bg-card divide-y divide-default">
            {runs.map((run) => (
              <RunRow key={run.id} run={run} selected={run.id === selectedId} onSelect={() => setSelectedId(run.id === selectedId ? null : run.id)} />
            ))}
          </ul>
          {selectedId && <RunDetail id={selectedId} onChanged={r.reload} />}
        </div>
      )}
    </div>
  );
}

function RunRow({ run, selected, onSelect }: { run: MigrationRunWire; selected: boolean; onSelect: () => void }) {
  return (
    <li className={selected ? "bg-surface" : "bg-card"}>
      <button
        type="button"
        onClick={onSelect}
        className="w-full rounded-sm px-4 py-3 text-left hover:bg-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-action"
        aria-expanded={selected}
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-sm font-extrabold text-ink">{run.sourceSystem}</span>
          <Pill visual={runStateMeta(run.state)} />
          {run.dryRun && <span className="rounded-sm bg-surface px-2 py-0.5 text-xs font-bold text-muted">dry run</span>}
          <span className="text-xs text-muted-faint">{new Date(run.createdAt).toLocaleString()}</span>
        </div>
        <div className="mt-1.5 flex flex-wrap gap-3 text-xs text-muted-strong">
          <span>{run.tallies.imported} imported</span>
          <span>{run.tallies.conflicts} conflict(s)</span>
          <span>{run.tallies.rejected} rejected</span>
        </div>
      </button>
    </li>
  );
}

function MigrationStepper({ state }: { state: string }) {
  const terminal = TERMINAL_BRANCH.has(state);
  const currentIndex = STEPPER_ORDER.indexOf(state as (typeof STEPPER_ORDER)[number]);
  return (
    <div role="list" aria-label="Migration run progress" className="flex flex-wrap items-center gap-1.5">
      {STEPPER_ORDER.map((step, i) => {
        const meta = runStateMeta(step);
        const done = !terminal && currentIndex >= 0 && i < currentIndex;
        const current = !terminal && i === currentIndex;
        return (
          <React.Fragment key={step}>
            {i > 0 && <span aria-hidden className="text-muted-faint">→</span>}
            <span
              role="listitem"
              className="inline-flex items-center gap-1 rounded-sm border px-2 py-1 text-xs font-extrabold"
              style={{
                color: meta.text,
                backgroundColor: current || done ? meta.bg : "#F8FAFC",
                borderColor: current ? meta.text : `${meta.text}30`,
                opacity: done || current ? 1 : 0.55,
              }}
            >
              {current ? "● " : done ? "✓ " : ""}
              {meta.label}
            </span>
          </React.Fragment>
        );
      })}
      {terminal && (
        <>
          <span aria-hidden className="text-muted-faint">→</span>
          <Pill visual={runStateMeta(state)} />
        </>
      )}
    </div>
  );
}

function RunDetail({ id, onChanged }: { id: string; onChanged: () => void }) {
  const r = useResult(() => getMigrationRun(id), [id]);
  const [receipt, setReceipt] = React.useState<Record<string, unknown> | null>(null);

  if (r.status === "loading") return <p className="text-xs text-muted">Loading run detail…</p>;
  if (r.status === "error" || !r.data) {
    return (
      <div className="max-w-md">
        <ErrorState title="Could not load run detail" onRetry={r.reload} />
      </div>
    );
  }
  const run = r.data;
  const openConflicts = run.conflicts.filter((c) => c.state === "open");
  const gateReasons: string[] = [];
  if (openConflicts.length > 0) gateReasons.push(`${openConflicts.length} open conflict(s) must be resolved`);
  if (run.state !== "ready_to_apply" && run.state !== "applied") {
    gateReasons.push(`run state is "${run.state}" — a dry run must reach "ready_to_apply" before apply is offered`);
  }
  const gateOpen = gateReasons.length === 0 && run.state !== "applied";

  return (
    <section aria-labelledby="run-detail-heading" className="rounded-md border border-default bg-card p-4">
      <h2 id="run-detail-heading" className="text-base font-extrabold text-ink">
        {run.sourceSystem} — run {run.id.slice(0, 8)}…
      </h2>

      <div className="mt-3">
        <MigrationStepper state={run.state} />
      </div>

      <div className="mt-4 grid grid-cols-[repeat(auto-fit,minmax(6.5rem,1fr))] gap-2.5">
        {(["inventoried", "mapped", "imported", "rejected", "conflicts", "reconciled"] as const).map((key) => (
          <div key={key} className="rounded-input border border-default bg-surface px-2.5 py-2 text-center">
            <div className="text-xs font-semibold text-muted-faint">{key}</div>
            <div className="font-heading text-lg font-bold text-ink">{run.tallies[key]}</div>
          </div>
        ))}
      </div>

      <div className="mt-4">
        <h3 className="text-xs font-extrabold text-ink">Source-file digests</h3>
        {run.sourceFiles.length === 0 ? (
          <p className="mt-1 text-xs text-muted-faint">No source files were recorded on this run.</p>
        ) : (
          <ul className="mt-1.5 flex flex-col gap-1">
            {run.sourceFiles.map((f, i) => (
              <li key={i} className="font-mono text-xs text-muted-strong">
                {(f.name as string) ?? `file ${i + 1}`} — digest {(f.digest as string) ?? "unavailable"}
              </li>
            ))}
          </ul>
        )}
      </div>

      <ConflictQueue conflicts={run.conflicts} runId={run.id} onResolved={() => { r.reload(); onChanged(); }} />

      <ApplyGateStatus gateOpen={gateOpen} reasons={gateReasons} run={run} />

      {gateOpen && (
        <ApplyForm
          runId={run.id}
          onApplied={(rec) => {
            setReceipt(rec);
            r.reload();
            onChanged();
          }}
        />
      )}

      {run.state === "applied" && (
        <RollbackForm
          runId={run.id}
          onRolledBack={(rec) => {
            setReceipt(rec);
            r.reload();
            onChanged();
          }}
        />
      )}

      <ReceiptCard run={run} receipt={receipt} />
    </section>
  );
}

function ConflictQueue({
  conflicts,
  runId,
  onResolved,
}: {
  conflicts: MigrationConflictWire[];
  runId: string;
  onResolved: () => void;
}) {
  return (
    <div className="mt-4 border-t border-default pt-4">
      <h3 className="text-xs font-extrabold text-ink">Conflict queue ({conflicts.length})</h3>
      {conflicts.length === 0 ? (
        <p className="mt-1 text-xs font-semibold text-emerald-700">No conflicts on this run.</p>
      ) : (
        <ul className="mt-2 flex flex-col gap-2.5">
          {conflicts.map((c) => (
            <ConflictRow key={c.id} conflict={c} runId={runId} onResolved={onResolved} />
          ))}
        </ul>
      )}
    </div>
  );
}

function ConflictRow({ conflict, runId, onResolved }: { conflict: MigrationConflictWire; runId: string; onResolved: () => void }) {
  const [resolution, setResolution] = React.useState("");
  const [reason, setReason] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const open = conflict.state === "open";

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolution.trim() || !reason.trim()) return;
    setBusy(true);
    setError(null);
    const res = await resolveMigrationConflict(runId, conflict.id, resolution.trim(), reason.trim());
    setBusy(false);
    if (res.status === "success") {
      onResolved();
    } else {
      setError(res.error?.message ?? "Could not resolve this conflict.");
    }
  };

  return (
    <li className={`rounded-input border p-3.5 ${open ? "border-amber-300 bg-amber-50" : "border-default bg-surface"}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-sm bg-white px-2 py-0.5 text-xs font-extrabold text-amber-800">{conflictKindLabel(conflict.kind)}</span>
        <span className={`text-xs font-extrabold ${open ? "text-amber-800" : "text-emerald-700"}`}>{open ? "Open" : "Resolved"}</span>
      </div>
      <p className="mt-1.5 text-xs text-ink-2">{conflict.description}</p>
      {!open && (
        <p className="mt-1 text-xs text-muted-faint">
          Resolved as &quot;{conflict.resolution}&quot; — {conflict.resolvedReason}
        </p>
      )}
      {open && (
        <form onSubmit={submit} className="mt-2.5 flex flex-wrap items-end gap-2">
          <div>
            <label htmlFor={`res-${conflict.id}`} className="block text-xs font-bold text-ink-2">
              Resolution (required)
            </label>
            <input
              id={`res-${conflict.id}`}
              value={resolution}
              onChange={(e) => setResolution(e.target.value)}
              placeholder="e.g. keep_canonical"
            className="mt-1 w-48 rounded-sm border border-default bg-card px-2.5 py-1.5 text-xs text-ink outline-none focus:border-action"
            />
          </div>
          <div>
            <label htmlFor={`reason-${conflict.id}`} className="block text-xs font-bold text-ink-2">
              Reason (required)
            </label>
            <input
              id={`reason-${conflict.id}`}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            className="mt-1 w-56 rounded-sm border border-default bg-card px-2.5 py-1.5 text-xs text-ink outline-none focus:border-action"
            />
          </div>
          <button
            type="submit"
            disabled={busy || !resolution.trim() || !reason.trim()}
            className="rounded-sm bg-action px-3 py-1.5 text-xs font-extrabold text-action-fg hover:bg-action-hover disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
          >
            {busy ? "Resolving…" : "Resolve"}
          </button>
        </form>
      )}
      {error && <p role="alert" className="mt-1.5 text-xs font-bold text-journey-status-failure-fg">{error}</p>}
    </li>
  );
}

function ApplyGateStatus({ gateOpen, reasons, run }: { gateOpen: boolean; reasons: string[]; run: MigrationRunDetailWire }) {
  if (run.state === "applied") {
    return (
      <div role="status" className="mt-4 rounded-input border border-default bg-surface px-3.5 py-2.5 text-xs font-semibold text-muted-strong">
        Applied {run.appliedAt ? `on ${new Date(run.appliedAt).toLocaleString()}` : ""}
        {run.signedBy ? ` — signed by ${run.signedBy}` : ""}.
      </div>
    );
  }
  return (
    <div
      role="status"
      className={`mt-4 rounded-input border px-3.5 py-2.5 text-xs font-semibold ${gateOpen ? "border-emerald-300 bg-emerald-50 text-emerald-800" : "border-amber-300 bg-amber-50 text-amber-800"}`}
    >
      {gateOpen ? (
        "Apply gate open — zero open conflicts and the run has reached ready_to_apply."
      ) : (
        <>
          Apply gate locked:
          <ul className="mt-1 list-disc pl-5">
            {reasons.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function ApplyForm({ runId, onApplied }: { runId: string; onApplied: (receipt: Record<string, unknown>) => void }) {
  const [signedByName, setSignedByName] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!signedByName.trim()) return;
    setBusy(true);
    setError(null);
    const res = await applyMigrationRun(runId, signedByName.trim());
    setBusy(false);
    if (res.status === "success" && res.data) {
      onApplied(res.data.receipt);
    } else {
      setError(res.error?.message ?? "Could not apply this run.");
    }
  };

  return (
    <form onSubmit={submit} className="mt-4 border-t border-default pt-4">
      <h3 className="text-xs font-extrabold text-ink">Apply</h3>
      <p className="mt-1 text-xs text-muted-faint">
        iep-svc requires an authenticated human district administrator — a service account or AI actor is rejected
        regardless of what this form submits.
      </p>
      <div className="mt-2 flex flex-wrap items-end gap-2.5">
        <div>
          <label htmlFor="mg-signer" className="block text-xs font-bold text-ink-2">
            Signed by (type your own name)
          </label>
          <input
            id="mg-signer"
            value={signedByName}
            onChange={(e) => setSignedByName(e.target.value)}
            autoComplete="off"
            className="mt-1 w-64 rounded-sm border border-default bg-surface px-2.5 py-1.5 text-xs text-ink outline-none focus:border-action"
          />
        </div>
        <button type="submit" disabled={busy || !signedByName.trim()} className="rounded-sm bg-action px-3.5 py-2 text-xs font-extrabold text-action-fg hover:bg-action-hover disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action">
          {busy ? "Applying…" : "Apply run"}
        </button>
      </div>
      {error && <p role="alert" className="mt-1.5 text-xs font-bold text-journey-status-failure-fg">{error}</p>}
    </form>
  );
}

function RollbackForm({ runId, onRolledBack }: { runId: string; onRolledBack: (receipt: Record<string, unknown>) => void }) {
  const [reason, setReason] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) return;
    setBusy(true);
    setError(null);
    const res = await rollbackMigrationRun(runId, reason.trim());
    setBusy(false);
    if (res.status === "success" && res.data) {
      onRolledBack(res.data.receipt);
    } else {
      setError(res.error?.message ?? "Could not roll back this run.");
    }
  };

  return (
    <form onSubmit={submit} className="mt-4 border-t border-default pt-4">
      <h3 className="text-xs font-extrabold text-ink">Roll back</h3>
      <div className="mt-2 flex flex-wrap items-end gap-2.5">
        <div>
          <label htmlFor="mg-rollback-reason" className="block text-xs font-bold text-ink-2">
            Reason (required)
          </label>
          <input
            id="mg-rollback-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="mt-1 w-64 rounded-sm border border-default bg-surface px-2.5 py-1.5 text-xs text-ink outline-none focus:border-action"
          />
        </div>
        <button type="submit" disabled={busy || !reason.trim()} className="rounded-input border border-journey-status-failure-border px-3.5 py-2 text-xs font-extrabold text-journey-status-failure-fg disabled:opacity-50">
          {busy ? "Rolling back…" : "Roll back run"}
        </button>
      </div>
      {error && <p role="alert" className="mt-1.5 text-xs font-bold text-journey-status-failure-fg">{error}</p>}
    </form>
  );
}

function ReceiptCard({ run, receipt }: { run: MigrationRunWire; receipt: Record<string, unknown> | null }) {
  if (!receipt && !run.signedBy) return null;
  return (
    <div className="mt-4 rounded-md border border-default bg-surface p-3.5 text-ink-2">
      <div className="text-xs font-semibold text-muted-faint">Receipt</div>
      <p className="mt-1 text-xs">
        Signed by <span className="font-mono font-bold text-ink">{(receipt?.signedBy as string) ?? run.signedBy}</span>
        {run.signedAt ? ` at ${new Date(run.signedAt).toLocaleString()}` : ""}.
      </p>
      {!receipt && (
        <p className="mt-1 text-xs opacity-80">
          Full receipt detail (tallies, conflict summary) is only shown when returned live from an apply/rollback
          action taken in this session — iep-svc has no route yet that lists past receipts independently.
        </p>
      )}
    </div>
  );
}
