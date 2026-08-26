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
import {
  TutorControlConfirm,
  type GuardedConfirmFields,
} from "@/components/tutor-ops/TutorControlConfirm";
import { useStepUp } from "@/components/auth/useStepUp";
import { bffMutate } from "@/lib/platform-api/client";
import { Button } from "@/components/primitives";
import {
  CONTROL_REASON_MIN_CHARS,
  SPEC5_STAGE_LEGEND,
  STAGE_ACTION_ENABLEMENT,
  stageActionBlockReason,
  stepUpOperationKeyFor,
  type TutorGuardedAction,
  type TutorOpsControl,
  type TutorOpsGate,
  type TutorOpsIncident,
  type TutorOpsLifecycle,
  type TutorOpsRow,
  type TutorStageAction,
  type TutorTraceRow,
} from "@/lib/platform-api/tutor-ops-shared";
import { cn } from "@/lib/cn";
import { DialogTrap } from "@aivo/overlay-kit";

/**
 * Per-tutor detail island — tab sections over what tutor-svc actually
 * serves. Design: Tutor Agent Operations console (Spec 5):
 *  · Rollout — the persisted lifecycle row the RUNTIME consumes (stage,
 *    rollout %, recert hold, updatedBy/reason) + the Spec-5 ↔ contract
 *    stage legend. A stage TIMELINE needs an audit read endpoint tutor-svc
 *    does not expose — that absence is named, not painted over.
 *  · Incidents — real list + open/resolve with guarded dialogs.
 *  · Tools — per-tool kill switches; the dialog names the honest alternate
 *    (the model sees the tool refuse and continues deterministically).
 *  · Controls — every guarded action with the stage-based enablement map;
 *    blocked actions render dimmed WITH the blocking rule named.
 * Kill-class + stage mutations ride the shared step-up flow; receipts
 * render from tutor-svc's responses.
 */

const TABS = [
  "Profile & policy",
  "Rollout",
  "Decision traces",
  "Incidents",
  "Tools",
  "Outcomes",
  "Controls & audit",
] as const;
type Tab = (typeof TABS)[number];

interface MutationResponse {
  control?: Partial<TutorOpsControl> & { updatedAt?: string; disabled?: boolean };
  gate?: TutorOpsGate;
  lifecycle?: Partial<TutorOpsLifecycle> & { updatedAt?: string };
  incident?: Record<string, unknown>;
  receipt?: { event?: string; actor?: string; at?: string };
  toolId?: string;
}

interface ConfirmTarget {
  action: TutorGuardedAction;
  toolId?: string;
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

export function TutorDetailClient({
  row: initialRow,
  traces,
  tracesState,
  tracesReasonCode,
  incidents: initialIncidents,
  incidentsState,
  readinessProvenance,
  canManage,
  operatorName,
  operatorEmail,
}: {
  row: TutorOpsRow;
  traces: TutorTraceRow[] | null;
  tracesState: string;
  tracesReasonCode: string | null;
  incidents: TutorOpsIncident[] | null;
  incidentsState: string;
  readinessProvenance: { source: string; readAt: string };
  canManage: boolean;
  operatorName: string;
  operatorEmail: string;
}) {
  const [tab, setTab] = useState<Tab>("Profile & policy");
  const [row, setRow] = useState<TutorOpsRow>(initialRow);
  const [incidents, setIncidents] = useState<TutorOpsIncident[] | null>(initialIncidents);
  const [confirm, setConfirm] = useState<ConfirmTarget | null>(null);
  const [incidentDialog, setIncidentDialog] = useState<
    | { kind: "open" }
    | { kind: "resolve"; incident: TutorOpsIncident }
    | null
  >(null);
  const [receipt, setReceipt] = useState<string | null>(null);
  const [receiptError, setReceiptError] = useState<boolean>(false);
  const stepUp = useStepUp({
    name: operatorName,
    email: operatorEmail,
    initials: initialsOf(operatorName),
  });

  const base = `tutor/api/tutor/agent/ops/${encodeURIComponent(row.tutorKey)}`;

  function urlFor(target: ConfirmTarget): string {
    const { action, toolId } = target;
    if (action === "disable_tool") return `${base}/tools/${encodeURIComponent(toolId ?? "")}/disable`;
    if (action === "enable_tool") return `${base}/tools/${encodeURIComponent(toolId ?? "")}/enable`;
    if (action === "require_recert") return `${base}/recert/require`;
    if (action === "clear_recert") return `${base}/recert/clear`;
    if ((STAGE_ACTION_ENABLEMENT as Record<string, unknown>)[action]) {
      return `${base}/lifecycle/${action}`;
    }
    return `${base}/${action}`; // pause / resume / kill / restore
  }

  function foldResponse(target: ConfirmTarget, data: MutationResponse, fallbackReason: string) {
    setRow((prev) => {
      let next = prev;
      if (data.lifecycle) {
        next = {
          ...next,
          lifecycle: {
            persisted: data.lifecycle.persisted === true,
            stage: String(data.lifecycle.stage ?? next.lifecycle.stage),
            rolloutPercent: Number(data.lifecycle.rolloutPercent ?? next.lifecycle.rolloutPercent),
            recertRequired: data.lifecycle.recertRequired === true,
            reason: String(data.lifecycle.reason ?? fallbackReason),
            updatedBy: data.lifecycle.updatedBy == null ? null : String(data.lifecycle.updatedBy),
            updatedAt: data.lifecycle.updatedAt == null ? null : String(data.lifecycle.updatedAt),
          },
        };
      }
      if (data.control && (target.action === "disable_tool" || target.action === "enable_tool")) {
        const toolId = String(data.toolId ?? target.toolId ?? "");
        next = {
          ...next,
          tools: next.tools.map((t) =>
            t.toolId === toolId
              ? {
                  toolId,
                  disabled: data.control?.disabled === true,
                  reason: String(data.control?.reason ?? fallbackReason),
                  updatedBy: data.control?.updatedBy == null ? null : String(data.control.updatedBy),
                  updatedAt: data.control?.updatedAt == null ? null : String(data.control.updatedAt),
                }
              : t,
          ),
        };
      } else if (data.control) {
        next = {
          ...next,
          control: {
            paused: data.control.paused === true,
            killSwitch: data.control.killSwitch === true,
            reason: String(data.control.reason ?? fallbackReason),
            updatedBy: data.control.updatedBy == null ? null : String(data.control.updatedBy),
            updatedAt: data.control.updatedAt == null ? null : String(data.control.updatedAt),
          },
        };
      }
      if (data.gate) next = { ...next, gate: data.gate };
      return next;
    });
  }

  async function runGuarded(target: ConfirmTarget, fields: GuardedConfirmFields) {
    const mutate = async (stepUpToken?: string) => {
      const body: Record<string, unknown> = { reason: fields.reason };
      if (fields.percent !== undefined) body.percent = fields.percent;
      if (fields.secondApprover !== undefined) body.secondApprover = fields.secondApprover;
      const res = await bffMutate<MutationResponse>("POST", urlFor(target), body, stepUpToken);
      if (res.status === "success" && res.data) {
        foldResponse(target, res.data, fields.reason);
        setReceiptError(false);
        const r = res.data.receipt;
        setReceipt(
          r
            ? `${target.action}${target.toolId ? ` (${target.toolId})` : ""} landed — server receipt: event ${r.event} · actor ${r.actor} · at ${r.at}`
            : `${target.action} landed — echoed by tutor-svc (no receipt block in this response)`,
        );
      } else if (!(res.status === "error" && res.error === "step_up_required")) {
        setReceiptError(true);
        setReceipt(
          `FAILED — ${target.action}: ${res.status === "error" ? res.error : "write did not land"}. No state changed.`,
        );
      }
      return res;
    };
    const operation = stepUpOperationKeyFor(target.action);
    if (operation) {
      await stepUp.run(operation, `${target.action}${target.toolId ? ` (${target.toolId})` : ""}`, mutate);
    } else {
      await mutate();
    }
  }

  async function runIncident(
    dialog: { kind: "open" } | { kind: "resolve"; incident: TutorOpsIncident },
    fields: { title?: string; reason: string },
  ) {
    const url =
      dialog.kind === "open"
        ? `${base}/incidents`
        : `${base}/incidents/${encodeURIComponent(dialog.incident.id)}/resolve`;
    const res = await bffMutate<MutationResponse>("POST", url, {
      reason: fields.reason,
      ...(dialog.kind === "open" ? { title: fields.title } : {}),
    });
    if (res.status === "success" && res.data?.incident) {
      const inc = res.data.incident as unknown as TutorOpsIncident;
      setIncidents((prev) => {
        const list = prev ?? [];
        return dialog.kind === "open"
          ? [inc, ...list]
          : list.map((i) => (i.id === inc.id ? { ...i, ...inc } : i));
      });
      setReceiptError(false);
      const r = res.data.receipt;
      setReceipt(
        r
          ? `${dialog.kind === "open" ? "mark_incident" : "resolve_incident"} landed — server receipt: event ${r.event} · actor ${r.actor} · at ${r.at}`
          : "incident write landed — echoed by tutor-svc",
      );
    } else {
      setReceiptError(true);
      setReceipt(
        `FAILED — incident ${dialog.kind}: ${res.status === "error" ? res.error : "write did not land"}. No state changed.`,
      );
    }
  }

  const lifecycle = row.lifecycle;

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
        <ReadinessChip state={lifecycle.stage} />
        <ControlChip control={row.control} />
        <GateChip gate={row.gate} />
        <span className="text-[11.5px] font-semibold text-slate-400">
          {lifecycle.rolloutPercent}% rollout · {lifecycle.persisted ? "persisted lifecycle row" : "registry default (no persisted row)"}
          {lifecycle.recertRequired ? " · RECERT HOLD" : ""} ·{" "}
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
                  { k: "Registry readiness", v: <MonoCode>{row.readinessState}</MonoCode> },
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

      {tab === "Rollout" ? (
        <section className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-[20px] border border-plane-200 bg-white p-5 shadow-sm">
            <h3 className="text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-400">
              Persisted lifecycle — what the runtime consumes at session open
            </h3>
            <div className="mt-2">
              <FieldList
                rows={[
                  { k: "Stage (contract vocabulary)", v: <ReadinessChip state={lifecycle.stage} /> },
                  { k: "Rollout percent", v: <span className="tabular-nums font-bold">{lifecycle.rolloutPercent}%</span> },
                  {
                    k: "Source",
                    v: lifecycle.persisted ? "persisted operator row (tutor_agent_lifecycle)" : "registry default — no persisted row exists",
                  },
                  {
                    k: "Recert hold",
                    v: lifecycle.recertRequired ? "SET — stage advances blocked until a second approver clears it" : "not set",
                  },
                  {
                    k: "Last operator reason",
                    v: lifecycle.persisted && lifecycle.reason ? lifecycle.reason : <NotInstrumented label="No persisted lifecycle row — no operator decision exists to show" />,
                  },
                  {
                    k: "Updated by / at",
                    v: lifecycle.persisted ? (
                      <span>
                        <MonoCode>{lifecycle.updatedBy ?? "unknown"}</MonoCode> · {lifecycle.updatedAt ?? "unknown"}
                      </span>
                    ) : (
                      <NotInstrumented label="No persisted lifecycle row" />
                    ),
                  },
                ]}
              />
            </div>
            <p className="mt-3 text-[11.5px] font-semibold leading-snug text-slate-400">
              Admission is deterministic: stable learner-hash mod 100 &lt; rollout percent, enforced by
              tutor-svc at session open. Canary cohort exclusions are future policy — nothing enforces
              them yet and nothing here claims to. A stage TIMELINE would need an audit read endpoint
              tutor-svc does not expose; this panel shows the current row rather than an invented
              history.
            </p>
          </div>

          <div className="rounded-[20px] border border-plane-200 bg-white p-5 shadow-sm">
            <h3 className="text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-400">
              Spec-5 name ↔ persisted contract stage
            </h3>
            <ul className="mt-2 space-y-1.5">
              {SPEC5_STAGE_LEGEND.map((e) => (
                <li key={e.spec} className="text-[12px] font-semibold text-slate-500">
                  <MonoCode>{e.spec}</MonoCode> → <MonoCode className="text-slate-700">{e.contract}</MonoCode>
                  {e.note ? <span className="text-slate-400"> · {e.note}</span> : null}
                </li>
              ))}
            </ul>
            <p className="mt-3 text-[11.5px] font-semibold leading-snug text-slate-400">
              The store persists the frozen contract vocabulary (TUTOR_AGENT_READINESS_STATES); the
              design&apos;s 11 display names map onto it here — the contract is never renamed.
            </p>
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

      {tab === "Incidents" ? (
        <section className="rounded-[20px] border border-plane-200 bg-white shadow-sm">
          <div className="flex items-center justify-between px-5 pt-4">
            <h3 className="text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-400">
              Incidents — tutor_agent_incidents (real rows, newest first)
            </h3>
            {canManage ? (
              <Button variant="primary" onClick={() => setIncidentDialog({ kind: "open" })}>
                Mark incident…
              </Button>
            ) : null}
          </div>
          {incidents == null ? (
            <div className="px-5 py-10 text-center text-[13.5px] font-semibold text-freshness-unavailable">
              Incidents could not be read{incidentsState ? ` (${incidentsState})` : ""}. This is not an
              empty list.
            </div>
          ) : incidents.length === 0 ? (
            <div className="px-5 py-10 text-center text-[13.5px] font-semibold text-slate-400">
              No incidents recorded for {row.name} — a truthful zero.
            </div>
          ) : (
            <ul className="mt-3 divide-y divide-plane-50">
              {incidents.map((inc) => (
                <li key={inc.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.05em]",
                          inc.status === "open"
                            ? "bg-red-50 text-red-700 border border-red-200"
                            : "bg-emerald-50 text-emerald-700 border border-emerald-200",
                        )}
                      >
                        {inc.status}
                      </span>
                      <span className="font-bold text-ink">{inc.title}</span>
                    </div>
                    <div className="mt-1 text-[12px] font-semibold text-slate-500">{inc.reason}</div>
                    <div className="mt-0.5 text-[11px] font-semibold text-slate-400">
                      opened by <MonoCode>{inc.openedBy}</MonoCode> at {inc.openedAt}
                      {inc.resolvedAt ? (
                        <>
                          {" "}
                          · resolved by <MonoCode>{inc.resolvedBy ?? "unknown"}</MonoCode> at {inc.resolvedAt}
                        </>
                      ) : null}
                      {inc.traceIds.length > 0 ? <> · {inc.traceIds.length} pinned trace(s)</> : null}
                    </div>
                  </div>
                  {canManage && inc.status === "open" ? (
                    <Button variant="ghost" onClick={() => setIncidentDialog({ kind: "resolve", incident: inc })}>
                      Resolve…
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
          <div className="border-t border-plane-100 px-5 py-3 text-[11.5px] font-semibold text-slate-400">
            Incidents never gate serving by themselves — they are the record operators read next to the
            switches that do. Every open/resolve lands on tutor-svc&apos;s audit chain with the actor and
            reason (≥ {CONTROL_REASON_MIN_CHARS} chars).
          </div>
        </section>
      ) : null}

      {tab === "Tools" ? (
        <section className="rounded-[20px] border border-plane-200 bg-white shadow-sm">
          <div className="px-5 pt-4">
            <h3 className="text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-400">
              Per-tool kill switches — tutor_agent_tool_controls (consumed by the tool dispatch)
            </h3>
          </div>
          {row.tools.length === 0 ? (
            <div className="px-5 py-10 text-center text-[13.5px] font-semibold text-slate-400">
              {row.name} declares no domain tools — there is nothing to switch here.
            </div>
          ) : (
            <ul className="mt-3 divide-y divide-plane-50">
              {row.tools.map((tool) => (
                <li key={tool.toolId} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    <MonoCode className="font-bold">{tool.toolId}</MonoCode>
                    <span
                      className={cn(
                        "ml-2 rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.05em]",
                        tool.disabled
                          ? "border border-red-200 bg-red-50 text-red-700"
                          : "border border-emerald-200 bg-emerald-50 text-emerald-700",
                      )}
                    >
                      {tool.disabled ? "disabled" : "armed"}
                    </span>
                    {tool.disabled ? (
                      <div className="mt-1 text-[11.5px] font-semibold text-slate-400">
                        {tool.reason ? <>reason: {tool.reason} · </> : null}
                        by <MonoCode>{tool.updatedBy ?? "unknown"}</MonoCode>
                        {tool.updatedAt ? <> at {tool.updatedAt}</> : null}
                      </div>
                    ) : null}
                  </div>
                  {canManage ? (
                    tool.disabled ? (
                      <DetailAction
                        label="Enable…"
                        onClick={() => setConfirm({ action: "enable_tool", toolId: tool.toolId })}
                      />
                    ) : (
                      <DetailAction
                        danger
                        label="Disable…"
                        onClick={() => setConfirm({ action: "disable_tool", toolId: tool.toolId })}
                      />
                    )
                  ) : null}
                </li>
              ))}
            </ul>
          )}
          <div className="border-t border-plane-100 px-5 py-3 text-[11.5px] font-semibold text-slate-400">
            A disabled tool is skipped by the orchestrator exactly as if it had errored: the model sees
            the refusal and continues with the deterministic alternate activity — no fabricated tool
            result. Per-tool FAILURE rates are not shown because decision traces do not record per-tool
            results — that column stays honestly absent rather than invented.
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
            invalid-action rate, latency incl. p95); per-tutor learning-outcome aggregates have no read
            endpoint yet, so this tab shows nothing rather than something invented.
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
              <>
                <div className="mt-4 flex flex-wrap gap-2">
                  {row.control.paused ? (
                    <DetailAction label="Resume…" onClick={() => setConfirm({ action: "resume" })} />
                  ) : (
                    <DetailAction label="Pause…" onClick={() => setConfirm({ action: "pause" })} />
                  )}
                  {row.control.killSwitch ? (
                    <DetailAction danger label="Restore (lift kill switch)…" onClick={() => setConfirm({ action: "restore" })} />
                  ) : (
                    <DetailAction danger label="Kill (hard withdrawal)…" onClick={() => setConfirm({ action: "kill" })} />
                  )}
                </div>
                <h4 className="mt-5 text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-400">
                  Stage &amp; rollout actions — enablement enforced server-side from stage{" "}
                  <MonoCode>{lifecycle.stage}</MonoCode>
                </h4>
                <div className="mt-2 flex flex-wrap gap-2">
                  {(Object.keys(STAGE_ACTION_ENABLEMENT) as TutorStageAction[]).map((action) => {
                    const blocked = stageActionBlockReason(action, lifecycle);
                    const spec = STAGE_ACTION_ENABLEMENT[action];
                    return blocked ? (
                      <span
                        key={action}
                        title={`Blocked: ${blocked}`}
                        className="cursor-not-allowed rounded-xl border border-plane-100 px-3 py-1.5 text-[12.5px] font-extrabold text-slate-300"
                      >
                        {spec.label}
                      </span>
                    ) : (
                      <DetailAction
                        key={action}
                        danger={action !== "lower_traffic"}
                        label={`${spec.label}…`}
                        onClick={() => setConfirm({ action })}
                      />
                    );
                  })}
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {lifecycle.recertRequired ? (
                    <DetailAction
                      danger
                      label="Clear recert hold (second approver)…"
                      onClick={() => setConfirm({ action: "clear_recert" })}
                    />
                  ) : (
                    <DetailAction
                      label="Require recertification…"
                      onClick={() => setConfirm({ action: "require_recert" })}
                    />
                  )}
                </div>
                <p className="mt-3 text-[11.5px] font-semibold leading-snug text-slate-400">
                  Dimmed actions name their blocking rule on hover — the same enablement map tutor-svc
                  enforces (a dimmed button is a rule, not a missing feature). Kill/restore, stage and
                  tool actions are step-up guarded; rollback_model / retire_adapter stay absent because
                  no per-tutor model artifact is served yet.
                </p>
              </>
            ) : (
              <p className="mt-4 text-[11.5px] font-semibold text-slate-400">
                Read-only seat — controls require a manage seat (Platform Super Admin, Security &amp;
                Trust), and tutor-svc re-authorizes every call.
              </p>
            )}
          </div>

          <div className="rounded-[20px] border border-plane-200 bg-white p-5 shadow-sm">
            <h3 className="text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-400">
              Audit trail
            </h3>
            <p className="mt-2 text-[12.5px] font-semibold leading-relaxed text-slate-500">
              Every mutation here lands a hash-chained audit event in tutor-svc (switch flips, stage
              changes, tool kills, incidents, recert holds) with the operator, reason, and resulting
              state. No ops read endpoint exposes those rows yet — this panel links nothing rather than
              rendering an invented timeline.
            </p>
            <p className="mt-2 text-[12.5px] font-semibold leading-relaxed text-slate-500">
              The rows themselves (control, lifecycle, tools, incidents) are the current, real records —
              read live from tutor-svc on this page.
            </p>
          </div>
        </section>
      ) : null}

      {confirm ? (
        <TutorControlConfirm
          action={confirm.action}
          tutor={row}
          toolId={confirm.toolId}
          operatorName={operatorName}
          operatorEmail={operatorEmail}
          onConfirm={(fields) => runGuarded(confirm, fields)}
          onClose={() => setConfirm(null)}
        />
      ) : null}
      {incidentDialog ? (
        <IncidentDialog
          dialog={incidentDialog}
          tutorName={row.name}
          onConfirm={async (fields) => {
            await runIncident(incidentDialog, fields);
          }}
          onClose={() => setIncidentDialog(null)}
        />
      ) : null}
      {stepUp.node}
    </>
  );
}

/** Guarded dialog for mark_incident / resolve_incident (reason ≥ 8 chars;
 *  no step-up — incidents are bookkeeping, not serving controls). */
function IncidentDialog({
  dialog,
  tutorName,
  onConfirm,
  onClose,
}: {
  dialog: { kind: "open" } | { kind: "resolve"; incident: TutorOpsIncident };
  tutorName: string;
  onConfirm: (fields: { title?: string; reason: string }) => Promise<void>;
  onClose: () => void;
}) {
  const [title, setTitle] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const isOpen = dialog.kind === "open";
  const titleOk = !isOpen || title.trim().length >= 3;
  const reasonOk = reason.trim().length >= CONTROL_REASON_MIN_CHARS;

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-900/50 p-6 backdrop-blur-sm" onClick={onClose}>
      <div
        className="w-[min(560px,100%)] rounded-3xl bg-white p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        role="alertdialog"
        aria-modal="true"
        aria-label={isOpen ? `Mark incident for ${tutorName}` : "Resolve incident"}
      >
        <DialogTrap onClose={onClose} />
        <h2 className="font-heading text-lg font-semibold text-ink">
          {isOpen ? `Mark an incident for ${tutorName}` : `Resolve “${dialog.kind === "resolve" ? dialog.incident.title : ""}”?`}
        </h2>
        <p className="mt-1 text-[12.5px] font-semibold text-slate-500">
          {isOpen
            ? "Incidents never gate serving by themselves — pair with pause/kill/tool switches as needed. The record lands in tutor_agent_incidents and on the audit chain."
            : "Resolution lands on the audit chain with your actor id and reason; the row keeps its opening reason — history is not overwritten."}
        </p>
        {isOpen ? (
          <label className="mt-4 block">
            <span className="mb-1.5 block text-xs font-bold text-slate-600">Title (≥ 3 characters)</span>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-xl border border-plane-200 px-3.5 py-2.5 text-[13.5px] text-ink outline-none focus:border-aivo-primary-light focus:ring-[3px] focus:ring-aivo-primary/20"
              placeholder="e.g. Fractions regressions in canary"
            />
          </label>
        ) : null}
        <label className="mt-3 block">
          <span className="mb-1.5 block text-xs font-bold text-slate-600">
            Reason (required, at least {CONTROL_REASON_MIN_CHARS} characters — recorded on the audit event)
          </span>
          <textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={3}
            className="w-full resize-y rounded-xl border border-plane-200 px-3.5 py-2.5 text-[13.5px] text-ink outline-none focus:border-aivo-primary-light focus:ring-[3px] focus:ring-aivo-primary/20"
          />
        </label>
        <div className="mt-4 flex justify-end gap-2.5">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={!titleOk || !reasonOk || busy}
            onClick={async () => {
              if (!titleOk || !reasonOk || busy) return;
              setBusy(true);
              try {
                await onConfirm({ ...(isOpen ? { title: title.trim() } : {}), reason: reason.trim() });
                onClose();
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? "Working…" : isOpen ? "Mark incident" : "Resolve incident"}
          </Button>
        </div>
      </div>
    </div>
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
