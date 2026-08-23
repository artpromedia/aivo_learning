"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { OctagonX, Pause, ShieldCheck } from "lucide-react";
import { MonoCode, ConsoleFooter } from "@/components/intel/IntelChrome";
import {
  ControlChip,
  GateChip,
  NotInstrumented,
  ReadinessChip,
  ReadinessLegend,
} from "@/components/tutor-ops/TutorOpsBits";
import {
  TutorControlConfirm,
  type GuardedConfirmFields,
} from "@/components/tutor-ops/TutorControlConfirm";
import { useStepUp } from "@/components/auth/useStepUp";
import { bffMutate } from "@/lib/platform-api/client";
import {
  deriveTutorOpsBanner,
  stepUpOperationKeyFor,
  type TutorControlAction,
  type TutorOpsControl,
  type TutorOpsGate,
  type TutorOpsLifecycle,
  type TutorOpsMatrix,
  type TutorOpsRow,
} from "@/lib/platform-api/tutor-ops-shared";
import { cn } from "@/lib/cn";

/**
 * Tutor Agent Operations matrix island.
 * Design: Tutor Agent Operations console (Spec 5 — persisted lifecycle,
 * real signals, guarded actions). Sticky tutor column; every state cell is
 * icon + word; the Spec-5 signals are REAL reads (persisted stage/rollout,
 * p95, fallback rate, active sessions, open incidents, per-tool kills) and
 * the one signal the store cannot support (per-tool failure rate — traces
 * do not record tool results) renders an em-dash naming why. Kill/restore
 * are step-up guarded via the shared useStepUp flow; the global status
 * banner stays DERIVED from the real per-tutor control states, and there is
 * deliberately NO global-shutdown button — the backend has none.
 */

interface ControlWriteResponse {
  tutorKey?: string;
  action?: string;
  control?: Partial<TutorOpsControl> & { updatedAt?: string };
  gate?: TutorOpsGate;
  receipt?: { event?: string; actor?: string; at?: string };
}

export interface TutorOpsReceipt {
  action: string;
  tutorKey: string;
  tutorName: string;
  gateReasonCode: string;
  updatedBy: string;
  updatedAt: string;
  /** The server's own receipt (event · actor · at) when it sent one. */
  event?: string;
  error?: string;
}

function initialsOf(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? "")
      .join("") || "OP"
  );
}

function LifecycleCell({ lifecycle }: { lifecycle: TutorOpsLifecycle }) {
  return (
    <div>
      <ReadinessChip state={lifecycle.stage} />
      <div className="mt-1 text-[11.5px] font-semibold tabular-nums text-slate-400">
        {lifecycle.rolloutPercent}% rollout ·{" "}
        <span title={lifecycle.persisted ? `persisted lifecycle row (updated by ${lifecycle.updatedBy ?? "unknown"})` : "no persisted lifecycle row — the profile registry's compile-time state governs"}>
          {lifecycle.persisted ? "persisted" : "registry default"}
        </span>
        {lifecycle.recertRequired ? (
          <span className="ml-1 font-extrabold text-amber-700" title="recertification hold — stage advances blocked until a second approver clears it">
            · recert hold
          </span>
        ) : null}
      </div>
    </div>
  );
}

export function TutorOpsClient({
  matrix,
  readState,
  reasonCode,
  canManage,
  operatorName,
  operatorEmail,
}: {
  matrix: TutorOpsMatrix | null;
  readState: string;
  reasonCode: string | null;
  canManage: boolean;
  operatorName: string;
  operatorEmail: string;
}) {
  // Rows live in state so a control write can fold the API's post-write
  // control+gate echo back into the matrix without a full reload.
  const [rows, setRows] = useState<TutorOpsRow[]>(matrix?.tutors ?? []);
  const [confirm, setConfirm] = useState<{ action: TutorControlAction; tutor: TutorOpsRow } | null>(null);
  const [receipt, setReceipt] = useState<TutorOpsReceipt | null>(null);
  const stepUp = useStepUp({
    name: operatorName,
    email: operatorEmail,
    initials: initialsOf(operatorName),
  });

  const banner = useMemo(() => deriveTutorOpsBanner(rows), [rows]);

  async function runControl(action: TutorControlAction, tutor: TutorOpsRow, fields: GuardedConfirmFields) {
    const mutate = async (stepUpToken?: string) => {
      const res = await bffMutate<ControlWriteResponse>(
        "POST",
        `tutor/api/tutor/agent/ops/${encodeURIComponent(tutor.tutorKey)}/${action}`,
        { reason: fields.reason },
        stepUpToken,
      );
      if (res.status === "success" && res.data?.control) {
        const control: TutorOpsControl = {
          paused: res.data.control.paused === true,
          killSwitch: res.data.control.killSwitch === true,
          reason: String(res.data.control.reason ?? fields.reason),
          updatedBy: res.data.control.updatedBy == null ? null : String(res.data.control.updatedBy),
          updatedAt: res.data.control.updatedAt == null ? null : String(res.data.control.updatedAt),
        };
        const gate = res.data.gate ?? tutor.gate;
        setRows((prev) => prev.map((r) => (r.tutorKey === tutor.tutorKey ? { ...r, control, gate } : r)));
        // 8 — post-execution receipt rendered from the API response (the
        // server's own {event, actor, at} when present), never assumed.
        setReceipt({
          action,
          tutorKey: tutor.tutorKey,
          tutorName: tutor.name,
          gateReasonCode: gate.reasonCode,
          updatedBy: control.updatedBy ?? "unknown",
          updatedAt: res.data.receipt?.at ?? control.updatedAt ?? new Date().toISOString(),
          event: res.data.receipt?.event,
        });
      } else if (!(res.status === "error" && res.error === "step_up_required")) {
        // step_up_required is NOT a failure — the step-up dialog opens and
        // retries; anything else is reported as the failure it is.
        const error = res.status === "error" ? res.error : "control write did not land";
        setReceipt({
          action,
          tutorKey: tutor.tutorKey,
          tutorName: tutor.name,
          gateReasonCode: tutor.gate.reasonCode,
          updatedBy: "—",
          updatedAt: new Date().toISOString(),
          error,
        });
      }
      return res;
    };
    // kill/restore are step-up guarded server-side; the shared flow opens
    // the StepUpDialog on step_up_required and retries after elevation with
    // the exact identity grant. Actions with no registered operation are
    // not step-up guarded — run them directly (an invented fallback key
    // would 400 the exchange as unknown_operation).
    const operation = stepUpOperationKeyFor(action);
    if (operation) {
      await stepUp.run(operation, `${action} — ${tutor.name}`, mutate);
    } else {
      await mutate();
    }
  }

  return (
    <>
      {/* Global status banner — derived from the REAL per-tutor switches. */}
      <div
        data-e2e="tutor-ops-banner"
        className={cn(
          "mb-3 flex flex-wrap items-center gap-2 rounded-2xl border px-4 py-3 text-[13px] font-bold",
          banner.level === "killed"
            ? "border-red-200 bg-red-50 text-red-800"
            : banner.level === "paused"
              ? "border-amber-200 bg-amber-50 text-amber-800"
              : "border-emerald-200 bg-emerald-50 text-emerald-800",
        )}
      >
        {banner.level === "killed" ? (
          <>
            <OctagonX className="h-4 w-4 shrink-0" aria-hidden />
            <span>
              Kill switch engaged: {banner.killed.join(", ")}
              {banner.paused.length > 0 ? ` · paused: ${banner.paused.join(", ")}` : ""}
            </span>
          </>
        ) : banner.level === "paused" ? (
          <>
            <Pause className="h-4 w-4 shrink-0" aria-hidden />
            <span>Paused: {banner.paused.join(", ")} — remaining tutors unaffected</span>
          </>
        ) : (
          <>
            <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden />
            <span>
              {rows.length > 0
                ? "No operator switch engaged on any tutor"
                : "Control states unavailable — this is not an all-clear"}
            </span>
          </>
        )}
      </div>

      {/* Honest note: there is NO runtime global shutdown to offer. */}
      <p className="mb-4 rounded-2xl border border-dashed border-plane-200 bg-plane-50/50 px-4 py-2.5 text-[12px] font-semibold text-slate-500">
        Global agent gates are environment-controlled (AIVO_FEATURE_TUTOR_AGENTIC_MODE); no runtime
        global shutdown exists yet. Per-tutor pause/kill and the persisted lifecycle actions below are
        the real, audited controls. rollback_model / retire_adapter stay absent: no per-tutor model
        artifact is served yet, so those buttons would affect nothing.
      </p>

      {receipt ? (
        <div
          role="status"
          className={cn(
            "mb-4 rounded-2xl border px-4 py-3 text-[12.5px] font-semibold",
            receipt.error ? "border-red-200 bg-red-50 text-red-800" : "border-plane-200 bg-white text-slate-600",
          )}
        >
          {receipt.error ? (
            <>
              FAILED — {receipt.action} on {receipt.tutorName}: {receipt.error}. No control state changed.
            </>
          ) : (
            <>
              Receipt: <b>{receipt.action}</b> landed on {receipt.tutorName}
              {receipt.event ? (
                <>
                  {" "}
                  · event <MonoCode>{receipt.event}</MonoCode>
                </>
              ) : null}{" "}
              · gate now <MonoCode>{receipt.gateReasonCode}</MonoCode> · by{" "}
              <MonoCode>{receipt.updatedBy}</MonoCode> at <MonoCode>{receipt.updatedAt}</MonoCode> —
              echoed by tutor-svc, recorded on its audit chain.
            </>
          )}
        </div>
      ) : null}

      <section className="rounded-[20px] border border-plane-200 bg-white shadow-sm">
        {rows.length === 0 ? (
          <div className="px-5 py-10 text-center">
            <p className="text-[13.5px] font-semibold text-freshness-unavailable">
              The readiness matrix could not be read
              {reasonCode ? <MonoCode className="ml-1.5 text-red-600">{reasonCode.toUpperCase()}</MonoCode> : null}
              {readState === "empty" ? " (the backend returned zero tutors — registry drift)" : ""}
              . Nothing below is real data — control switches are NOT known to be off.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1560px] text-left text-[13px]">
              <thead>
                <tr className="border-b border-plane-100 text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-slate-400">
                  <th className="sticky left-0 z-10 bg-white py-2.5 pl-5 pr-3">Tutor</th>
                  <th className="py-2.5 pr-3">Profile</th>
                  <th className="py-2.5 pr-3">Stage · rollout</th>
                  <th className="py-2.5 pr-3">Latency (7d)</th>
                  <th className="py-2.5 pr-3">Fallback (7d)</th>
                  <th className="py-2.5 pr-3">Tool failures (7d)</th>
                  <th className="py-2.5 pr-3">Sessions</th>
                  <th className="py-2.5 pr-3">Incidents</th>
                  <th className="py-2.5 pr-3">Tools</th>
                  <th className="py-2.5 pr-3">Control</th>
                  <th className="py-2.5 pr-3">Gate</th>
                  <th className="py-2.5 pr-5">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const disabledTools = row.tools.filter((t) => t.disabled).length;
                  return (
                    <tr key={row.tutorKey} className="border-b border-plane-50 transition hover:bg-aivo-primary/[0.03]">
                      <td className="sticky left-0 z-10 bg-white py-3 pl-5 pr-3">
                        <Link
                          href={`/platform/tutor-ops/${row.tutorKey}`}
                          className="flex items-center gap-2.5 rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-aivo-primary"
                        >
                          <span aria-hidden className="text-[18px]">{row.emoji}</span>
                          <span className="min-w-0">
                            <span className="block truncate font-bold text-ink">{row.name}</span>
                            <span className="block truncate text-[11.5px] font-semibold text-slate-400">
                              {row.subject} · <MonoCode>{row.tutorKey}</MonoCode>
                            </span>
                          </span>
                        </Link>
                      </td>
                      <td className="py-3 pr-3">
                        <MonoCode title={`persona ${row.personaVersion} · toolset ${row.toolsetVersion} · policy ${row.actionPolicyVersion} · registry readiness ${row.readinessState}`}>
                          {row.profileVersion}
                        </MonoCode>
                      </td>
                      {/* Spec 5: the stage the RUNTIME consumes (persisted row
                          or registry default), icon + word + rollout. */}
                      <td className="py-3 pr-3">
                        <LifecycleCell lifecycle={row.lifecycle} />
                      </td>
                      <td className="py-3 pr-3 text-[12px] font-semibold text-slate-500">
                        {row.metrics.noTraffic ? (
                          <span title="tutor-svc reported zero traces in the window (explicit no_traffic note)">
                            no traffic
                          </span>
                        ) : (
                          <div className="tabular-nums">
                            {row.metrics.p95LatencyMs != null ? (
                              <>p95 {row.metrics.p95LatencyMs} ms</>
                            ) : (
                              <NotInstrumented label="p95 could not be computed from the trace store on this read" />
                            )}
                            <div className="text-slate-400">avg {row.metrics.avgLatencyMs} ms</div>
                          </div>
                        )}
                      </td>
                      <td className="py-3 pr-3 text-[12px] font-semibold text-slate-500">
                        {row.metrics.noTraffic ? (
                          <span>no traffic</span>
                        ) : (
                          <div className="tabular-nums">
                            {(row.metrics.fallbackRate * 100).toFixed(1)}%
                            <div className="text-slate-400">{row.metrics.turns} turns</div>
                          </div>
                        )}
                      </td>
                      {/* Honestly absent: traces do not record per-tool results. */}
                      <td className="py-3 pr-3">
                        <NotInstrumented label="Decision traces do not record per-tool results — a per-tool failure rate cannot be computed honestly yet" />
                      </td>
                      <td className="py-3 pr-3 text-[12px] font-semibold tabular-nums text-slate-500">
                        {row.activeSessions.state === "ok" ? (
                          <span title={row.activeSessions.basis ?? "persisted open agent sessions"}>
                            {row.activeSessions.count}
                          </span>
                        ) : (
                          <NotInstrumented label="Active-session read failed — not a zero" />
                        )}
                      </td>
                      <td className="py-3 pr-3 text-[12px] font-semibold tabular-nums">
                        {row.openIncidents.state === "ok" ? (
                          <span className={cn(row.openIncidents.count > 0 ? "text-red-700" : "text-slate-500")}>
                            {row.openIncidents.count} open
                          </span>
                        ) : (
                          <NotInstrumented label="Incident read failed — not a zero" />
                        )}
                      </td>
                      <td className="py-3 pr-3 text-[12px] font-semibold tabular-nums">
                        {disabledTools > 0 ? (
                          <span className="text-red-700" title={row.tools.filter((t) => t.disabled).map((t) => t.toolId).join(", ")}>
                            {disabledTools}/{row.tools.length} killed
                          </span>
                        ) : (
                          <span className="text-slate-500" title={row.domainTools.join(", ") || "no domain tools"}>
                            {row.tools.length} armed
                          </span>
                        )}
                      </td>
                      <td className="py-3 pr-3">
                        <ControlChip control={row.control} />
                      </td>
                      <td className="py-3 pr-3">
                        <GateChip gate={row.gate} />
                      </td>
                      <td className="py-3 pr-5">
                        {canManage ? (
                          <div className="flex flex-wrap gap-1.5">
                            {row.control.paused ? (
                              <RowAction label="Resume" onClick={() => setConfirm({ action: "resume", tutor: row })} />
                            ) : (
                              <RowAction label="Pause" onClick={() => setConfirm({ action: "pause", tutor: row })} />
                            )}
                            {row.control.killSwitch ? (
                              <RowAction danger label="Restore" onClick={() => setConfirm({ action: "restore", tutor: row })} />
                            ) : (
                              <RowAction danger label="Kill" onClick={() => setConfirm({ action: "kill", tutor: row })} />
                            )}
                          </div>
                        ) : (
                          <span className="text-[11px] font-semibold text-slate-300" title="Read-only seat — pause/kill require a manage seat">
                            read-only
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <ConsoleFooter>
          <span>
            {rows.length} of 14 tutor agents · matrix read server-side from tutor-svc
            {matrix ? ` · ${matrix.windowDays}-day trace window` : ""}
          </span>
          <span>
            Kill / restore and stage actions are step-up guarded; pause / resume are role-gated soft
            stops · read-only elsewhere
          </span>
        </ConsoleFooter>
      </section>

      <div className="mt-4">
        <ReadinessLegend />
      </div>

      {confirm ? (
        <TutorControlConfirm
          action={confirm.action}
          tutor={confirm.tutor}
          operatorName={operatorName}
          operatorEmail={operatorEmail}
          onConfirm={(fields) => runControl(confirm.action, confirm.tutor, fields)}
          onClose={() => setConfirm(null)}
        />
      ) : null}
      {stepUp.node}
    </>
  );
}

function RowAction({ label, onClick, danger }: { label: string; onClick: () => void; danger?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "rounded-lg border px-2 py-1 text-[11.5px] font-extrabold transition",
        danger
          ? "border-red-200 text-red-700 hover:bg-red-50"
          : "border-plane-200 text-slate-600 hover:bg-plane-50",
      )}
    >
      {label}
    </button>
  );
}
