"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { CircleAlert, OctagonX, Pause, ShieldCheck } from "lucide-react";
import { useTranslations } from "next-intl";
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
  const t = useTranslations("platformB.tutorOps");
  return (
    <div>
      <ReadinessChip state={lifecycle.stage} />
      <div className="mt-1 text-xs font-semibold tabular-nums text-slate-500">
        {t("rollout", { percent: lifecycle.rolloutPercent })} ·{" "}
        <span title={lifecycle.persisted ? t("persistedLifecycleTitle", { actor: lifecycle.updatedBy ?? t("unknown") }) : t("registryDefaultTitle")}>
          {lifecycle.persisted ? t("persisted") : t("registryDefault")}
        </span>
        {lifecycle.recertRequired ? (
          <span className="ml-1 font-extrabold text-amber-700" title={t("recertHoldTitle")}>
            · {t("recertHold")}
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
  const t = useTranslations("platformB.tutorOps");
  const common = useTranslations("platformB.common");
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
          const error = res.status === "error" ? res.error : t("writeFailed");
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
          await stepUp.run(operation, t("actionTitle", { action: t(`actions.${action}`), name: tutor.name }), mutate);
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
          "mb-3 flex flex-wrap items-center gap-2 rounded-xl border px-4 py-3 text-sm font-bold",
          readState !== "ok"
            ? "border-amber-300 bg-amber-50 text-amber-900"
            : banner.level === "killed"
              ? "border-red-200 bg-red-50 text-red-800"
              : banner.level === "paused"
                ? "border-amber-200 bg-amber-50 text-amber-800"
                : "border-emerald-200 bg-emerald-50 text-emerald-800",
        )}
      >
        {readState !== "ok" ? (
          <>
            <CircleAlert className="h-4 w-4 shrink-0" aria-hidden />
            <span>{t("controlsUnavailable")}</span>
          </>
        ) : banner.level === "killed" ? (
          <>
            <OctagonX className="h-4 w-4 shrink-0" aria-hidden />
            <span>
              {t("killSwitchEngaged", { tutors: banner.killed.join(", ") })}
              {banner.paused.length > 0 ? ` · paused: ${banner.paused.join(", ")}` : ""}
            </span>
          </>
        ) : banner.level === "paused" ? (
          <>
            <Pause className="h-4 w-4 shrink-0" aria-hidden />
            <span>{t("pausedBanner", { tutors: banner.paused.join(", ") })}</span>
          </>
        ) : (
          <>
            <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden />
            <span>
              {t("noSwitchEngaged")}
            </span>
          </>
        )}
      </div>

      {/* Honest note: there is NO runtime global shutdown to offer. */}
      <p className="mb-4 rounded-xl border border-dashed border-plane-200 bg-plane-50/50 px-4 py-2.5 text-xs font-semibold text-slate-500">
        {t("globalGateNote")}
      </p>

      {!canManage ? (
        <div
          data-testid="tutor-ops-readonly-escalation"
          className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-900"
        >
          <span>
            {t.has("escalationBanner")
              ? t("escalationBanner")
              : "Read-only monitoring view (AI read): tutor-svc restricts control, tool, and lifecycle writes to Platform Super Admin (PLATFORM_ADMIN). Escalate kill, pause, or rollback requests to Platform Super Admin."}
          </span>
          <Link href="/platform/audit" className="font-bold underline hover:text-amber-700">
            {t.has("escalationLink") ? t("escalationLink") : "Review audit log →"}
          </Link>
        </div>
      ) : null}

      {receipt ? (
        <div
          role="status"
          className={cn(
            "mb-4 rounded-xl border px-4 py-3 text-xs font-semibold",
            receipt.error ? "border-red-200 bg-red-50 text-red-800" : "border-plane-200 bg-white text-slate-600",
          )}
        >
          {receipt.error ? (
            <>
              {t("receiptFailed", {
                action: t(`actions.${receipt.action}`),
                name: receipt.tutorName,
                error: receipt.error,
              })}
            </>
          ) : (
            <>
              {t("receiptTitle")}: <b>{t(`actions.${receipt.action}`)}</b> {t("receiptLanded", { name: receipt.tutorName })}
              {receipt.event ? (
                <>
                  {" "}
                  · {t("event")} <MonoCode>{receipt.event}</MonoCode>
                </>
              ) : null}{" "}
              · {t("gateNow")} <MonoCode>{receipt.gateReasonCode}</MonoCode> · {t("by", { actor: receipt.updatedBy })} {t("at")} <MonoCode>{receipt.updatedAt}</MonoCode> — {t("auditEcho")}
            </>
          )}
        </div>
      ) : null}

      <section className="rounded-lg border border-plane-200 bg-white shadow-sm">
        {rows.length === 0 ? (
          <div className="px-5 py-10 text-center">
            <p className="text-sm font-semibold text-freshness-unavailable">
              {t("matrixUnavailable")}
              {reasonCode ? <MonoCode className="ml-1.5 text-red-700">{reasonCode.toUpperCase()}</MonoCode> : null}
              {readState === "empty" ? ` ${t("registryDrift")}` : ""}
              . {t("switchesUnknown")}
            </p>
          </div>
        ) : (
          <div
            tabIndex={0}
            role="region"
            aria-label={common("tableRegion")}
            className="overflow-x-auto rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
          >
            <table className="w-full min-w-[1560px] text-left text-sm">
              <thead>
                <tr className="border-b border-plane-100 text-xs font-extrabold text-slate-500">
                  <th className="sticky left-0 z-10 bg-white py-2.5 pl-5 pr-3">{t("columns.tutor")}</th>
                  <th className="py-2.5 pr-3">{t("columns.profile")}</th>
                  <th className="py-2.5 pr-3">{t("columns.stageRollout")}</th>
                  <th className="py-2.5 pr-3">{t("columns.latencyWindow", { days: 7 })}</th>
                  <th className="py-2.5 pr-3">{t("columns.fallbackWindow", { days: 7 })}</th>
                  <th className="py-2.5 pr-3">{t("columns.toolFailuresWindow", { days: 7 })}</th>
                  <th className="py-2.5 pr-3">{t("columns.sessions")}</th>
                  <th className="py-2.5 pr-3">{t("columns.incidents")}</th>
                  <th className="py-2.5 pr-3">{t("columns.tools")}</th>
                  <th className="py-2.5 pr-3">{t("columns.control")}</th>
                  <th className="py-2.5 pr-3">{t("columns.gate")}</th>
                  <th className="py-2.5 pr-5">{t("columns.actions")}</th>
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
                          className="flex items-center gap-2.5 rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
                        >
                          <span className="min-w-0">
                            <span className="block truncate font-bold text-ink">{row.name}</span>
                            <span className="block truncate text-xs font-semibold text-slate-500">
                              {row.subject} · <MonoCode>{row.tutorKey}</MonoCode>
                            </span>
                          </span>
                        </Link>
                      </td>
                      <td className="py-3 pr-3">
                        <MonoCode title={t("profileTitle", {
                          persona: row.personaVersion,
                          toolset: row.toolsetVersion,
                          policy: row.actionPolicyVersion,
                          readiness: row.readinessState,
                        })}>
                          {row.profileVersion}
                        </MonoCode>
                      </td>
                      {/* Spec 5: the stage the RUNTIME consumes (persisted row
                          or registry default), icon + word + rollout. */}
                      <td className="py-3 pr-3">
                        <LifecycleCell lifecycle={row.lifecycle} />
                      </td>
                      <td className="py-3 pr-3 text-xs font-semibold text-slate-500">
                        {row.metrics.noTraffic ? (
                          <span title={t("noTrafficTitle")}>
                            {t("noTraffic")}
                          </span>
                        ) : (
                          <div className="tabular-nums">
                            {row.metrics.p95LatencyMs != null ? (
                              <>{t("p95Latency", { milliseconds: row.metrics.p95LatencyMs })}</>
                            ) : (
                              <NotInstrumented label={t("p95Unavailable")} />
                            )}
                            <div className="text-slate-500">{t("avgLatency", { milliseconds: row.metrics.avgLatencyMs })}</div>
                          </div>
                        )}
                      </td>
                      <td className="py-3 pr-3 text-xs font-semibold text-slate-500">
                        {row.metrics.noTraffic ? (
                          <span>{t("noTraffic")}</span>
                        ) : (
                          <div className="tabular-nums">
                            {(row.metrics.fallbackRate * 100).toFixed(1)}%
                            <div className="text-slate-500">{t("turns", { count: row.metrics.turns })}</div>
                          </div>
                        )}
                      </td>
                      {/* Honestly absent: traces do not record per-tool results. */}
                      <td className="py-3 pr-3">
                        <NotInstrumented label={t("toolFailureUnavailable")} />
                      </td>
                      <td className="py-3 pr-3 text-xs font-semibold tabular-nums text-slate-500">
                        {row.activeSessions.state === "ok" ? (
                          <span title={row.activeSessions.basis ?? t("persistedOpenSessions")}>
                            {row.activeSessions.count}
                          </span>
                        ) : (
                          <NotInstrumented label={t("activeSessionsUnavailable")} />
                        )}
                      </td>
                      <td className="py-3 pr-3 text-xs font-semibold tabular-nums">
                        {row.openIncidents.state === "ok" ? (
                          <span className={cn(row.openIncidents.count > 0 ? "text-red-700" : "text-slate-500")}>
                            {t("openIncidents", { count: row.openIncidents.count })}
                          </span>
                        ) : (
                          <NotInstrumented label={t("incidentCountUnavailable")} />
                        )}
                      </td>
                      <td className="py-3 pr-3 text-xs font-semibold tabular-nums">
                        {disabledTools > 0 ? (
                          <span className="text-red-700" title={row.tools.filter((t) => t.disabled).map((t) => t.toolId).join(", ")}>
                            {t("toolsKilled", { disabled: disabledTools, total: row.tools.length })}
                          </span>
                        ) : (
                          <span className="text-slate-500" title={row.domainTools.join(", ") || t("noDomainTools")}>
                            {t("toolsArmed", { count: row.tools.length })}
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
                              <RowAction label={t("actions.resume")} onClick={() => setConfirm({ action: "resume", tutor: row })} />
                            ) : (
                              <RowAction label={t("actions.pause")} onClick={() => setConfirm({ action: "pause", tutor: row })} />
                            )}
                            {row.control.killSwitch ? (
                              <RowAction danger label={t("actions.restore")} onClick={() => setConfirm({ action: "restore", tutor: row })} />
                            ) : (
                              <RowAction danger label={t("actions.kill")} onClick={() => setConfirm({ action: "kill", tutor: row })} />
                            )}
                          </div>
                        ) : (
                          <span className="text-xs font-semibold text-slate-500" title={t("readOnlyTitle")}>
                            {t("readOnly")}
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
            {t("matrixFooter", { count: rows.length, total: 14 })}
            {matrix ? ` · ${t("windowDays", { days: matrix.windowDays })}` : ""}
          </span>
          <span>
            {t("controlFooter")}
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
        "rounded-lg border px-2 py-1 text-xs font-extrabold transition",
        danger
          ? "border-red-200 text-red-700 hover:bg-red-50"
          : "border-plane-200 text-slate-600 hover:bg-plane-50",
      )}
    >
      {label}
    </button>
  );
}
