"use client";

import { useMemo, useState } from "react";
import { Drawer, DrawerHeader, DrawerSection, FieldList } from "@/components/ui/Drawer";
import { ConsoleFooter, IntelBadge, MonoCode, type IntelTone } from "@/components/intel/IntelChrome";
import { StagePills } from "@/components/intel/StagePills";
import { GatedButton, IntelReceiptHost, useIntelReceipts } from "@/components/intel/IntelActions";
import { bffMutate } from "@/lib/platform-api/client";
import { requiresCaption, type IntelRole } from "@/lib/rbac/intel";
import { stageVerdicts, type IntelSyncRun } from "@/lib/platform-api/intel-shared";
import { cn } from "@/lib/cn";

const CHIPS = [
  { key: "all", label: "All" },
  { key: "failed", label: "Failed" },
  { key: "dead_letter", label: "Dead letter" },
  { key: "running", label: "Running" },
  { key: "completed", label: "Completed" },
  { key: "changed", label: "Changed only" },
] as const;
type ChipKey = (typeof CHIPS)[number]["key"];

const STATUS_TONE: Record<IntelSyncRun["status"], IntelTone> = {
  pending: "info",
  running: "info",
  unchanged: "neutral",
  succeeded: "ok",
  blocked: "warn",
  failed: "danger",
  dead_letter: "danger",
};

function matchesChip(run: IntelSyncRun, chip: ChipKey): boolean {
  switch (chip) {
    case "all": return true;
    case "failed": return run.status === "failed";
    case "dead_letter": return run.status === "dead_letter";
    case "running": return run.status === "running" || run.status === "pending";
    case "completed": return run.status === "succeeded" || run.status === "unchanged";
    case "changed": return run.changeDetected;
  }
}

function durationOf(run: IntelSyncRun): string {
  if (!run.startedAt) return "—";
  const end = run.finishedAt ? new Date(run.finishedAt).getTime() : Date.now();
  const s = Math.max(0, Math.round((end - new Date(run.startedAt).getTime()) / 1000));
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`;
}

export function SyncRunsClient(props: {
  initial: IntelSyncRun[];
  connectorNames: Record<string, string>;
  readState: string;
  reasonCode: string | null;
  intelRole: IntelRole;
  operatorName: string;
}) {
  return (
    <IntelReceiptHost>
      <SyncRunsInner {...props} />
    </IntelReceiptHost>
  );
}

function SyncRunsInner({ initial, connectorNames, readState, reasonCode, intelRole, operatorName }: {
  initial: IntelSyncRun[];
  connectorNames: Record<string, string>;
  readState: string;
  reasonCode: string | null;
  intelRole: IntelRole;
  operatorName: string;
}) {
  const [chip, setChip] = useState<ChipKey>("all");
  const [openRun, setOpenRun] = useState<IntelSyncRun | null>(null);
  const [busy, setBusy] = useState(false);
  const { push } = useIntelReceipts();

  const rows = useMemo(() => initial.filter((r) => matchesChip(r, chip)), [initial, chip]);

  async function retryOrRequeue(run: IntelSyncRun) {
    const action = run.status === "dead_letter" ? "requeue" : "retry";
    setBusy(true);
    try {
      const res = await bffMutate("POST", `identity/api/platform/curriculum-sync/runs/${run.id}/${action}`, {});
      push({
        action:
          res.status === "success" || res.status === "empty"
            ? action === "retry" ? "Run retry queued" : "Run requeued from dead letter"
            : `FAILED — ${action}`,
        target: `run ${run.id.slice(0, 8)} · ${connectorNames[run.connectorId] ?? run.connectorId.slice(0, 8)}`,
        receiptId: `op_${Date.now().toString(36)}`,
        atUtc: new Date().toISOString().replace("T", " ").slice(0, 19) + " UTC",
        actor: operatorName,
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="mb-3 flex flex-wrap gap-1.5">
        {CHIPS.map((c) => (
          <button
            key={c.key}
            type="button"
            onClick={() => setChip(c.key)}
            aria-pressed={chip === c.key}
            className={cn(
              "rounded-full px-3.5 py-1.5 text-[12.5px] font-bold transition",
              chip === c.key
                ? "bg-aivo-primary/10 text-aivo-primary-dark ring-1 ring-inset ring-aivo-primary/25"
                : "text-slate-400 ring-1 ring-inset ring-plane-200 hover:text-slate-600",
            )}
          >
            {c.label}{" "}
            <span className="tabular-nums opacity-60">{initial.filter((r) => matchesChip(r, c.key)).length}</span>
          </button>
        ))}
      </div>

      <section className="rounded-[20px] border border-plane-200 bg-white shadow-sm">
        {initial.length === 0 ? (
          <div className="px-5 py-10 text-center">
            {readState === "empty" ? (
              <p className="text-[13.5px] font-semibold text-slate-400">
                No sync runs recorded yet — runs appear when a connector&apos;s schedule fires or an
                operator queues one from Curriculum Sources.
              </p>
            ) : (
              <p className="text-[13.5px] font-semibold text-freshness-unavailable">
                The run ledger could not be read
                {reasonCode ? <MonoCode className="ml-1.5 text-red-600">{reasonCode.toUpperCase()}</MonoCode> : null}
                . This is not an empty queue.
              </p>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-left text-[13px]">
              <thead>
                <tr className="border-b border-plane-100 text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-slate-400">
                  <th className="py-2.5 pl-5 pr-3">Run</th>
                  <th className="py-2.5 pr-3">Source</th>
                  <th className="py-2.5 pr-3">Trigger</th>
                  <th className="py-2.5 pr-3">Stage reached</th>
                  <th className="py-2.5 pr-3">Status</th>
                  <th className="py-2.5 pr-3">Attempt</th>
                  <th className="py-2.5 pr-3">Started · duration</th>
                  <th className="py-2.5 pr-3">Change</th>
                  <th className="py-2.5 pr-5">Draft</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((run) => (
                  <tr
                    key={run.id}
                    onClick={() => setOpenRun(run)}
                    role="button"
                    tabIndex={0}
                    aria-label={`Open sync run ${run.id.slice(0, 8)}`}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setOpenRun(run);
                      }
                    }}
                    className="cursor-pointer border-b border-plane-50 transition hover:bg-aivo-primary/[0.03] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-aivo-primary"
                  >
                    <td className="py-3 pl-5 pr-3">
                      <MonoCode>{run.id.slice(0, 8)}</MonoCode>
                    </td>
                    <td className="max-w-[220px] truncate py-3 pr-3 font-semibold text-slate-600">
                      {connectorNames[run.connectorId] ?? <MonoCode>{run.connectorId.slice(0, 8)}</MonoCode>}
                    </td>
                    <td className="py-3 pr-3 text-[12.5px] font-semibold capitalize text-slate-500">{run.trigger}</td>
                    <td className="py-3 pr-3">
                      <StagePills run={run} />
                    </td>
                    <td className="py-3 pr-3">
                      <IntelBadge tone={STATUS_TONE[run.status]}>{run.status.replace(/_/g, " ")}</IntelBadge>
                    </td>
                    <td className="py-3 pr-3 tabular-nums text-slate-500">
                      {run.attempts} of {run.maxAttempts}
                    </td>
                    <td className="py-3 pr-3 text-[12px] font-semibold text-slate-500">
                      <div>{run.startedAt ? run.startedAt.slice(0, 16).replace("T", " ") : "not started"}</div>
                      <div className="text-slate-400">{durationOf(run)}</div>
                    </td>
                    <td className="py-3 pr-3 font-semibold text-slate-500">{run.changeDetected ? "yes" : "no"}</td>
                    <td className="py-3 pr-5">
                      {run.draftVersionId ? (
                        <IntelBadge tone="info">draft produced</IntelBadge>
                      ) : run.status === "blocked" ? (
                        <IntelBadge tone="warn">held</IntelBadge>
                      ) : (
                        <span className="text-slate-300">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <ConsoleFooter>
          <span>{rows.length} of {initial.length} runs · newest first · server-side ledger</span>
          <span>Retry / requeue: Platform Admin, Curriculum Ops Manager</span>
        </ConsoleFooter>
      </section>

      {/* Run drawer: the vertical 5-stage timeline */}
      <Drawer open={openRun != null} onClose={() => setOpenRun(null)} width={620}>
        {openRun ? (
          <>
            <DrawerHeader onClose={() => setOpenRun(null)}>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-heading text-[16px] font-semibold text-ink">Sync run</span>
                <MonoCode className="rounded-md bg-plane-100 px-1.5 py-0.5">{openRun.id}</MonoCode>
                <IntelBadge tone={STATUS_TONE[openRun.status]}>{openRun.status.replace(/_/g, " ")}</IntelBadge>
              </div>
              <div className="mt-0.5 text-[12px] font-semibold text-slate-400">
                {connectorNames[openRun.connectorId] ?? openRun.connectorId}
              </div>
            </DrawerHeader>
            <div className="space-y-5 px-[22px] py-5">
              <DrawerSection title="Stages">
                <ol className="space-y-0">
                  {stageVerdicts(openRun).map((v, i, arr) => (
                    <li key={v.stage} className="relative flex gap-3 pb-4">
                      {i < arr.length - 1 ? (
                        <span aria-hidden className="absolute left-[9px] top-6 h-full w-px bg-plane-100" />
                      ) : null}
                      <span
                        className={cn(
                          "z-[1] flex h-[19px] w-[19px] shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold text-white",
                          v.verdict === "completed" && "bg-emerald-500",
                          v.verdict === "failed" && "bg-red-500",
                          v.verdict === "running" && "bg-aivo-primary",
                          v.verdict === "did_not_run" && "bg-plane-200 text-slate-500",
                        )}
                      >
                        {v.verdict === "completed" ? "✓" : v.verdict === "failed" ? "✕" : "·"}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-[13.5px] font-extrabold capitalize text-ink">{v.stage}</span>
                          <IntelBadge
                            tone={
                              v.verdict === "completed" ? "ok" : v.verdict === "failed" ? "danger" : v.verdict === "running" ? "violet" : "neutral"
                            }
                          >
                            {v.verdict === "did_not_run" ? "Did not run" : v.verdict}
                          </IntelBadge>
                        </div>
                        {v.verdict === "failed" ? (
                          <div className="mt-2 rounded-xl border border-red-200 bg-red-50 p-3 text-[12.5px] font-semibold leading-relaxed text-red-800">
                            {openRun.errorCode ? (
                              <MonoCode className="text-red-700">{openRun.errorCode}</MonoCode>
                            ) : null}
                            {openRun.blockers.length > 0 ? (
                              <ul className="mt-1 list-disc pl-4">
                                {openRun.blockers.map((b) => (
                                  <li key={b.code}>
                                    <MonoCode className="text-red-700">{b.code}</MonoCode>
                                    {b.detail ? ` — ${b.detail}` : null}
                                  </li>
                                ))}
                              </ul>
                            ) : null}
                            <div className="mt-1">
                              {openRun.status === "dead_letter"
                                ? `Exhausted ${openRun.maxAttempts} attempts — dead-lettered. Requeue after the cause is fixed.`
                                : openRun.nextAttemptAt
                                  ? `Next retry ${openRun.nextAttemptAt.slice(11, 16)}Z with exponential backoff; dead-letters after attempt ${openRun.maxAttempts}.`
                                  : "Awaiting operator retry."}
                            </div>
                          </div>
                        ) : null}
                      </div>
                    </li>
                  ))}
                </ol>
              </DrawerSection>
              <DrawerSection title="Facts">
                <FieldList
                  rows={[
                    { k: "Trigger", v: openRun.trigger },
                    { k: "Attempt", v: `${openRun.attempts} of ${openRun.maxAttempts}` },
                    { k: "Started", v: openRun.startedAt ?? "not started" },
                    { k: "Duration", v: durationOf(openRun) },
                    { k: "Change detected", v: openRun.changeDetected ? "yes" : "no" },
                    {
                      k: "Draft",
                      v: openRun.draftVersionId ? <MonoCode>{openRun.draftVersionId.slice(0, 8)}</MonoCode> : "none",
                    },
                    { k: "Correlation", v: <MonoCode>{openRun.correlationId}</MonoCode> },
                  ]}
                />
              </DrawerSection>
              <p className="text-[11.5px] font-semibold leading-relaxed text-slate-400">
                Diagnostics are redacted — credentials and signed URLs are stripped at write time.
                Unredacted diagnostics exist only through a Legal/Compliance-approved export, and the
                request itself is logged.
              </p>
            </div>
            {openRun.status === "failed" || openRun.status === "dead_letter" ? (
              <div className="sticky bottom-0 flex items-center justify-between gap-2 border-t border-plane-100 bg-white px-[22px] py-3.5">
                <span className="text-[11px] font-semibold text-slate-400">{requiresCaption("sync.operate")}</span>
                <GatedButton
                  role={intelRole}
                  capability="sync.operate"
                  variant="primary"
                  disabled={busy}
                  onClick={() => { void retryOrRequeue(openRun); }}
                >
                  {busy ? "Queueing…" : openRun.status === "dead_letter" ? "Requeue run" : "Retry now"}
                </GatedButton>
              </div>
            ) : null}
          </>
        ) : null}
      </Drawer>
    </>
  );
}
