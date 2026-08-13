"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { MonoCode } from "@/components/intel/IntelChrome";
import { FieldList } from "@/components/ui/Drawer";
import {
  ControlChip,
  GateChip,
  NotInstrumented,
  ReadinessChip,
} from "@/components/tutor-ops/TutorOpsBits";
import { TutorControlConfirm } from "@/components/tutor-ops/TutorControlConfirm";
import { bffMutate } from "@/lib/platform-api/client";
import type {
  TutorControlAction,
  TutorOpsControl,
  TutorOpsGate,
  TutorOpsRow,
  TutorTraceRow,
} from "@/lib/platform-api/tutor-ops-shared";
import { cn } from "@/lib/cn";

/**
 * Per-tutor detail island — tab sections over what tutor-svc actually serves.
 * Design: Tutor Agent Operations console (design program Phase 5, honest MVP):
 * tabs the backend cannot feed yet render as named empty sections ("Outcome
 * aggregates not yet exposed by tutor-svc"), never silently omitted; fields
 * the readiness row does not carry (full action policy, memory policy) say so
 * instead of pretending the version string is the document.
 */

const TABS = ["Profile & policy", "Decision traces", "Outcomes", "Controls & audit"] as const;
type Tab = (typeof TABS)[number];

interface ControlWriteResponse {
  control?: Partial<TutorOpsControl> & { updatedAt?: string };
  gate?: TutorOpsGate;
}

export function TutorDetailClient({
  row: initialRow,
  traces,
  tracesState,
  tracesReasonCode,
  readinessProvenance,
  canManage,
  operatorName,
  operatorEmail,
}: {
  row: TutorOpsRow;
  traces: TutorTraceRow[] | null;
  tracesState: string;
  tracesReasonCode: string | null;
  readinessProvenance: { source: string; readAt: string };
  canManage: boolean;
  operatorName: string;
  operatorEmail: string;
}) {
  const [tab, setTab] = useState<Tab>("Profile & policy");
  const [row, setRow] = useState<TutorOpsRow>(initialRow);
  const [confirm, setConfirm] = useState<TutorControlAction | null>(null);
  const [receipt, setReceipt] = useState<string | null>(null);
  const [receiptError, setReceiptError] = useState<boolean>(false);

  async function runControl(action: TutorControlAction, reason: string) {
    const res = await bffMutate<ControlWriteResponse>(
      "POST",
      `tutor/api/tutor/agent/ops/${encodeURIComponent(row.tutorKey)}/${action}`,
      { reason },
    );
    if (res.status === "success" && res.data?.control) {
      const control: TutorOpsControl = {
        paused: res.data.control.paused === true,
        killSwitch: res.data.control.killSwitch === true,
        reason: String(res.data.control.reason ?? reason),
        updatedBy: res.data.control.updatedBy == null ? null : String(res.data.control.updatedBy),
        updatedAt: res.data.control.updatedAt == null ? null : String(res.data.control.updatedAt),
      };
      const gate = res.data.gate ?? row.gate;
      setRow((prev) => ({ ...prev, control, gate }));
      setReceiptError(false);
      setReceipt(
        `${action} landed — gate now ${gate.reasonCode} · control row updated by ${control.updatedBy ?? "unknown"} at ${control.updatedAt ?? "unknown"} (echoed by tutor-svc, recorded on its audit chain)`,
      );
    } else {
      setReceiptError(true);
      setReceipt(
        `FAILED — ${action}: ${res.status === "error" ? res.error : "control write did not land"}. No control state changed.`,
      );
    }
  }

  return (
    <>
      <Link
        href="/platform/tutor-ops"
        className="mb-3 inline-flex items-center gap-1.5 text-[12.5px] font-bold text-slate-400 hover:text-slate-600"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> All tutors
      </Link>

      {/* Standing state strip: icon+word chips for the row's real states. */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <ReadinessChip state={row.readinessState} />
        <ControlChip control={row.control} />
        <GateChip gate={row.gate} />
        <span className="text-[11.5px] font-semibold text-slate-400">
          stage {row.deploymentStage} · {row.rolloutPercent}% rollout ·{" "}
          <MonoCode>{readinessProvenance.source}</MonoCode> read {readinessProvenance.readAt}
        </span>
      </div>

      {receipt ? (
        <div
          role="status"
          className={cn(
            "mb-4 rounded-2xl border px-4 py-3 text-[12.5px] font-semibold",
            receiptError ? "border-red-200 bg-red-50 text-red-800" : "border-plane-200 bg-white text-slate-600",
          )}
        >
          {receiptError ? receipt : <>Receipt: {receipt}</>}
        </div>
      ) : null}

      <div className="mb-4 flex flex-wrap gap-1">
        {TABS.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            aria-pressed={tab === t}
            className={cn(
              "rounded-full px-3.5 py-1.5 text-[12.5px] font-bold transition",
              tab === t ? "bg-aivo-primary/10 text-aivo-primary" : "text-slate-400 hover:text-slate-600",
            )}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === "Profile & policy" ? (
        <section className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-[20px] border border-plane-200 bg-white p-5 shadow-sm">
            <h3 className="text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-400">
              Versioned identity (readiness row)
            </h3>
            <div className="mt-2">
              <FieldList
                rows={[
                  { k: "Profile version", v: <MonoCode>{row.profileVersion}</MonoCode> },
                  { k: "Persona version", v: <MonoCode>{row.personaVersion}</MonoCode> },
                  { k: "Action policy", v: <MonoCode>{row.actionPolicyVersion}</MonoCode> },
                  { k: "Toolset version", v: <MonoCode>{row.toolsetVersion}</MonoCode> },
                  { k: "Model family binding", v: <MonoCode>{row.modelFamilyBinding}</MonoCode> },
                  {
                    k: "Memory policy",
                    v: <NotInstrumented label="Memory policy contents are not exposed by tutor-svc's ops readiness row yet" />,
                  },
                ]}
              />
            </div>
            <p className="mt-3 text-[11.5px] font-semibold leading-snug text-slate-400">
              The per-level action policy and memory policy documents are enforced inside tutor-svc;
              the ops API exposes their version pins only — the console does not restate documents it
              cannot read.
            </p>
          </div>

          <div className="rounded-[20px] border border-plane-200 bg-white p-5 shadow-sm">
            <h3 className="text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-400">
              Domain toolset ({row.domainTools.length})
            </h3>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {row.domainTools.length === 0 ? (
                <span className="text-[12.5px] font-semibold text-slate-400">
                  No domain tools declared (core read belt only).
                </span>
              ) : (
                row.domainTools.map((tool) => (
                  <MonoCode key={tool} className="rounded-md bg-plane-100 px-1.5 py-0.5">
                    {tool}
                  </MonoCode>
                ))
              )}
            </div>

            <h3 className="mt-5 text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-400">
              Training dataset manifests ({row.trainingDatasetManifestIds.length})
            </h3>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {row.trainingDatasetManifestIds.map((id) => (
                <MonoCode key={id} className="rounded-md bg-plane-100 px-1.5 py-0.5">
                  {id}
                </MonoCode>
              ))}
            </div>

            <h3 className="mt-5 text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-400">
              Reason codes ({row.reasonCodes.length}) — the load-bearing caveats
            </h3>
            <ul className="mt-2 space-y-1">
              {row.reasonCodes.map((code) => (
                <li key={code}>
                  <MonoCode className="text-amber-700">{code}</MonoCode>
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}

      {tab === "Decision traces" ? (
        <section className="rounded-[20px] border border-plane-200 bg-white shadow-sm">
          {traces == null ? (
            <div className="px-5 py-10 text-center text-[13.5px] font-semibold text-freshness-unavailable">
              Decision traces could not be read
              {tracesReasonCode ? (
                <MonoCode className="ml-1.5 text-red-600">{tracesReasonCode.toUpperCase()}</MonoCode>
              ) : null}
              . This is not an empty timeline.
            </div>
          ) : traces.length === 0 ? (
            <div className="px-5 py-10 text-center text-[13.5px] font-semibold text-slate-400">
              No decision traces recorded for {row.name} — a truthful zero
              {tracesState === "empty" ? "" : ` (read state: ${tracesState})`}.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] text-left text-[13px]">
                <thead>
                  <tr className="border-b border-plane-100 text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-slate-400">
                    <th className="py-2.5 pl-5 pr-3">Trace</th>
                    <th className="py-2.5 pr-3">Seq</th>
                    <th className="py-2.5 pr-3">Decision</th>
                    <th className="py-2.5 pr-3">Action kind</th>
                    <th className="py-2.5 pr-3">Rung</th>
                    <th className="py-2.5 pr-3">Serving mode</th>
                    <th className="py-2.5 pr-3">Latency</th>
                    <th className="py-2.5 pr-5">At</th>
                  </tr>
                </thead>
                <tbody>
                  {traces.map((t) => (
                    <tr key={t.id} className="border-b border-plane-50 transition hover:bg-aivo-primary/[0.03]">
                      <td className="py-2.5 pl-5 pr-3">
                        <Link
                          href={`/platform/tutor-ops/${row.tutorKey}/traces/${encodeURIComponent(t.id)}`}
                          className="font-mono text-[11.5px] font-bold text-aivo-primary hover:underline"
                        >
                          {t.id.slice(0, 8)}…
                        </Link>
                      </td>
                      <td className="py-2.5 pr-3 tabular-nums font-semibold text-slate-600">{t.seq}</td>
                      <td className="py-2.5 pr-3">
                        <MonoCode>{t.decision}</MonoCode>
                      </td>
                      <td className="py-2.5 pr-3">
                        {t.actionKind ? (
                          <MonoCode>{t.actionKind}</MonoCode>
                        ) : (
                          <NotInstrumented label="No validated action on this turn (fallback/rejected) — an honest null, not a gap" />
                        )}
                      </td>
                      <td className="py-2.5 pr-3 font-semibold text-slate-600">{t.rung}</td>
                      <td className="py-2.5 pr-3">
                        {t.servingMode ? (
                          <MonoCode>{t.servingMode}</MonoCode>
                        ) : (
                          <NotInstrumented label="Serving mode not recorded (pre-program trace row)" />
                        )}
                      </td>
                      <td className="py-2.5 pr-3 tabular-nums font-semibold text-slate-600">{t.latencyMs} ms</td>
                      <td className="py-2.5 pr-5 text-[12px] font-semibold text-slate-500">
                        {t.createdAt.slice(0, 19).replace("T", " ")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="border-t border-plane-100 px-5 py-3 text-[11.5px] font-semibold text-slate-400">
            Sanitised by tutor-svc: rationale, action payloads, and observation digests never leave the
            service — only action kinds (policy vocabulary) and version/serving metadata.
          </div>
        </section>
      ) : null}

      {tab === "Outcomes" ? (
        <section className="rounded-[20px] border border-dashed border-plane-200 bg-plane-50/50 px-5 py-8 text-center">
          <p className="text-[13.5px] font-semibold text-slate-500">
            Outcome aggregates not yet exposed by tutor-svc.
          </p>
          <p className="mt-1 text-[12px] font-semibold text-slate-400">
            The ops API serves 7-day decision-trace aggregates on the matrix (turns, fallback rate,
            invalid-action rate, latency); per-tutor learning-outcome aggregates have no read endpoint
            yet, so this tab shows nothing rather than something invented.
          </p>
        </section>
      ) : null}

      {tab === "Controls & audit" ? (
        <section className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-[20px] border border-plane-200 bg-white p-5 shadow-sm">
            <h3 className="text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-400">
              Current control state
            </h3>
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <ControlChip control={row.control} />
              <GateChip gate={row.gate} />
            </div>
            <div className="mt-3">
              <FieldList
                rows={[
                  { k: "Paused", v: row.control.paused ? "yes" : "no" },
                  { k: "Kill switch", v: row.control.killSwitch ? "engaged" : "off" },
                  {
                    k: "Last operator reason",
                    v: row.control.reason ? row.control.reason : <NotInstrumented label="No control row exists yet — this tutor has never been paused or killed" />,
                  },
                  {
                    k: "Updated by",
                    v: row.control.updatedBy ? <MonoCode>{row.control.updatedBy}</MonoCode> : <NotInstrumented label="No control row exists yet" />,
                  },
                  {
                    k: "Updated at",
                    v: row.control.updatedAt ?? <NotInstrumented label="No control row exists yet" />,
                  },
                  { k: "Gate reason", v: <MonoCode>{row.gate.reasonCode}</MonoCode> },
                ]}
              />
            </div>
            {canManage ? (
              <div className="mt-4 flex flex-wrap gap-2">
                {row.control.paused ? (
                  <DetailAction label="Resume…" onClick={() => setConfirm("resume")} />
                ) : (
                  <DetailAction label="Pause…" onClick={() => setConfirm("pause")} />
                )}
                {row.control.killSwitch ? (
                  <DetailAction danger label="Restore (lift kill switch)…" onClick={() => setConfirm("restore")} />
                ) : (
                  <DetailAction danger label="Kill (hard withdrawal)…" onClick={() => setConfirm("kill")} />
                )}
              </div>
            ) : (
              <p className="mt-4 text-[11.5px] font-semibold text-slate-400">
                Read-only seat — pause/resume/kill/restore require a manage seat (Platform Super Admin,
                Security &amp; Trust), and tutor-svc re-authorizes every call.
              </p>
            )}
          </div>

          <div className="rounded-[20px] border border-plane-200 bg-white p-5 shadow-sm">
            <h3 className="text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-400">
              Audit trail
            </h3>
            <p className="mt-2 text-[12.5px] font-semibold leading-relaxed text-slate-500">
              Every switch flip lands a hash-chained audit event in tutor-svc
              (TUTOR_AGENT_OPS_PAUSED / RESUMED / KILLED / RESTORED) with the operator, reason, and
              resulting switch state. No ops read endpoint exposes those rows yet — this panel links
              nothing rather than rendering an invented timeline.
            </p>
            <p className="mt-2 text-[12.5px] font-semibold leading-relaxed text-slate-500">
              The control row itself (left) is the current, real record: reason, updated-by, updated-at
              are read live from tutor_agent_controls.
            </p>
          </div>
        </section>
      ) : null}

      {confirm ? (
        <TutorControlConfirm
          action={confirm}
          tutor={row}
          operatorName={operatorName}
          operatorEmail={operatorEmail}
          onConfirm={(reason) => runControl(confirm, reason)}
          onClose={() => setConfirm(null)}
        />
      ) : null}
    </>
  );
}

function DetailAction({ label, onClick, danger }: { label: string; onClick: () => void; danger?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "rounded-xl border px-3 py-1.5 text-[12.5px] font-extrabold transition",
        danger ? "border-red-200 text-red-700 hover:bg-red-50" : "border-plane-200 text-slate-600 hover:bg-plane-50",
      )}
    >
      {label}
    </button>
  );
}
