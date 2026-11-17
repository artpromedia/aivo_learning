"use client";

import { useState } from "react";
import { CrossServiceRead } from "@/components/platform-admin-b/CrossServiceRead";
import { useTranslations } from "next-intl";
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
  "profile",
  "rollout",
  "traces",
  "incidents",
  "tools",
  "outcomes",
  "controls",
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
  const d = useTranslations("platformB.tutorOps.detail");
  const ops = useTranslations("platformB.tutorOps");
  const common = useTranslations("platformB.common");
  const [tab, setTab] = useState<Tab>("profile");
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

  function actionLabel(action: TutorGuardedAction): string {
    if (action === "mark_incident") return d("markIncident");
    if (action === "resolve_incident") return d("resolveIncident");
    return ops(`actions.${action}`);
  }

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
            ? d("landedReceipt", { action: `${actionLabel(target.action)}${target.toolId ? ` (${target.toolId})` : ""}`, event: r.event ?? ops("unknown"), actor: r.actor ?? ops("unknown"), at: r.at ?? ops("unknown") })
            : d("landedNoReceipt", { action: actionLabel(target.action) }),
        );
      } else if (!(res.status === "error" && res.error === "step_up_required")) {
        setReceiptError(true);
        setReceipt(
          d("failed", { action: actionLabel(target.action), error: res.status === "error" ? res.error : d("writeDidNotLand") }),
        );
      }
      return res;
    };
    const operation = stepUpOperationKeyFor(target.action);
    if (operation) {
      await stepUp.run(operation, `${actionLabel(target.action)}${target.toolId ? ` (${target.toolId})` : ""}`, mutate);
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
          ? d("landedReceipt", { action: actionLabel(dialog.kind === "open" ? "mark_incident" : "resolve_incident"), event: r.event ?? ops("unknown"), actor: r.actor ?? ops("unknown"), at: r.at ?? ops("unknown") })
          : d("incidentLanded"),
      );
    } else {
      setReceiptError(true);
      setReceipt(
        d("failed", { action: actionLabel(dialog.kind === "open" ? "mark_incident" : "resolve_incident"), error: res.status === "error" ? res.error : d("writeDidNotLand") }),
      );
    }
  }

  const lifecycle = row.lifecycle;

  return (
    <>
      <Link
        href="/platform/tutor-ops"
        className="mb-3 inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-slate-600"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> {d("allTutors")}
      </Link>

      {/* Standing state strip: icon+word chips for the row's real states. */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <ReadinessChip state={lifecycle.stage} />
        <ControlChip control={row.control} />
        <GateChip gate={row.gate} />
        <span className="text-xs font-semibold text-slate-500">
          {ops("rollout", { percent: lifecycle.rolloutPercent })} · {lifecycle.persisted ? d("persistedRow") : d("registryFallback")}
          {lifecycle.recertRequired ? ` · ${ops("recertHold")}` : ""} ·{" "}
          <MonoCode>{readinessProvenance.source}</MonoCode> {d("readAt", { at: readinessProvenance.readAt })}
        </span>
      </div>

      {receipt ? (
        <div
          role="status"
          className={cn(
            "mb-4 rounded-xl border px-4 py-3 text-xs font-semibold",
            receiptError ? "border-red-200 bg-red-50 text-red-800" : "border-plane-200 bg-white text-slate-600",
          )}
        >
          {receiptError ? receipt : <>{d("receipt", { receipt })}</>}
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
              "rounded-md px-3.5 py-1.5 text-xs font-bold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action",
              tab === t ? "bg-aivo-primary/10 text-aivo-primary" : "text-slate-500 hover:text-slate-600",
            )}
          >
            {t === "tools" ? ops("columns.tools") : d(`tab${TABS.indexOf(t)}`)}
          </button>
        ))}
      </div>

      {tab === "profile" ? (
        <section className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-lg border border-plane-200 bg-white p-5 shadow-sm">
            <h3 className="text-xs font-extrabold text-slate-500">{d("versionedIdentityReadinessRow")}</h3>
            <div className="mt-2">
              <FieldList
                rows={[
                  { k: d("profileVersion"), v: <MonoCode>{row.profileVersion}</MonoCode> },
                  { k: d("personaVersion"), v: <MonoCode>{row.personaVersion}</MonoCode> },
                  { k: d("actionPolicy"), v: <MonoCode>{row.actionPolicyVersion}</MonoCode> },
                  { k: d("toolsetVersion"), v: <MonoCode>{row.toolsetVersion}</MonoCode> },
                  { k: d("modelFamilyBinding"), v: <MonoCode>{row.modelFamilyBinding}</MonoCode> },
                  { k: d("registryReadiness"), v: <MonoCode>{row.readinessState}</MonoCode> },
                  {
                    k: d("memoryPolicy"),
                    v: <NotInstrumented label={d("memoryPolicyContentsAreNotExposedByTutorSvc")} />,
                  },
                ]}
              />
            </div>
            <p className="mt-3 text-xs font-semibold leading-snug text-slate-500">{d("thePerLevelActionPolicyAndMemoryPolicyDocuments")}</p>
          </div>

          <div className="rounded-lg border border-plane-200 bg-white p-5 shadow-sm">
            <h3 className="text-xs font-extrabold text-slate-500">
              {d("domainToolCount", { count: row.domainTools.length })}
            </h3>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {row.domainTools.length === 0 ? (
                <span className="text-xs font-semibold text-slate-500">{d("noDomainToolsDeclaredCoreReadBeltOnly")}</span>
              ) : (
                row.domainTools.map((tool) => (
                  <MonoCode key={tool} className="rounded-md bg-plane-100 px-1.5 py-0.5">
                    {tool}
                  </MonoCode>
                ))
              )}
            </div>

            <h3 className="mt-5 text-xs font-extrabold text-slate-500">
              {d("manifestCount", { count: row.trainingDatasetManifestIds.length })}
            </h3>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {row.trainingDatasetManifestIds.map((id) => (
                <MonoCode key={id} className="rounded-md bg-plane-100 px-1.5 py-0.5">
                  {id}
                </MonoCode>
              ))}
            </div>

            <h3 className="mt-5 text-xs font-extrabold text-slate-500">
              {d("reasonCodeCount", { count: row.reasonCodes.length })}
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

      {tab === "rollout" ? (
        <section className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-lg border border-plane-200 bg-white p-5 shadow-sm">
            <h3 className="text-xs font-extrabold text-slate-500">{d("persistedLifecycleWhatTheRuntimeConsumesAtSessionOpen")}</h3>
            <div className="mt-2">
              <FieldList
                rows={[
                  { k: d("stageContractVocabulary"), v: <ReadinessChip state={lifecycle.stage} /> },
                  { k: d("rolloutPercent"), v: <span className="tabular-nums font-bold">{lifecycle.rolloutPercent}%</span> },
                  {
                    k: d("source"),
                    v: lifecycle.persisted ? d("operatorRow") : d("noPersistedRow"),
                  },
                  {
                    k: d("recertHold"),
                    v: lifecycle.recertRequired ? d("holdSet") : d("holdNotSet"),
                  },
                  {
                    k: d("lastOperatorReason"),
                    v: lifecycle.persisted && lifecycle.reason ? lifecycle.reason : <NotInstrumented label={d("noPersistedLifecycleRowNoOperatorDecisionExistsTo")} />,
                  },
                  {
                    k: d("updatedByAt"),
                    v: lifecycle.persisted ? (
                      <span>
                        <MonoCode>{lifecycle.updatedBy ?? ops("unknown")}</MonoCode> · {lifecycle.updatedAt ?? ops("unknown")}
                      </span>
                    ) : (
                      <NotInstrumented label={d("noPersistedLifecycleRow")} />
                    ),
                  },
                ]}
              />
            </div>
            <p className="mt-3 text-xs font-semibold leading-snug text-slate-500">{d("admissionIsDeterministicStableLearnerHashMod100Rollout")}</p>
          </div>

          <div className="rounded-lg border border-plane-200 bg-white p-5 shadow-sm">
            <h3 className="text-xs font-extrabold text-slate-500">{d("spec5NamePersistedContractStage")}</h3>
            <ul className="mt-2 space-y-1.5">
              {SPEC5_STAGE_LEGEND.map((e) => (
                <li key={e.spec} className="text-xs font-semibold text-slate-500">
                  <MonoCode>{e.spec}</MonoCode> → <MonoCode className="text-slate-700">{e.contract}</MonoCode>
                  {e.descKey ? <span className="text-slate-500"> · {ops(e.descKey)}</span> : null}
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs font-semibold leading-snug text-slate-500">{d("theStorePersistsTheFrozenContractVocabularyTUTORAGENT")}</p>
          </div>
        </section>
      ) : null}

      {tab === "traces" ? (
        <section className="rounded-lg border border-plane-200 bg-white shadow-sm">
          {traces == null ? (
            <div className="px-5 py-10 text-center text-sm font-semibold text-freshness-unavailable">
              {d("tracesUnavailable")}
              {tracesReasonCode ? (
                <MonoCode className="ml-1.5 text-red-700">{tracesReasonCode.toUpperCase()}</MonoCode>
              ) : null}
              {d("notEmptyTimeline")}
            </div>
          ) : traces.length === 0 ? (
            <div className="px-5 py-10 text-center text-sm font-semibold text-slate-500">
              {d("noTraces", { name: row.name })}
              {tracesState === "empty" ? "" : d("readState", { state: tracesState })}
            </div>
          ) : (
            <div
              tabIndex={0}
              role="region"
              aria-label={common("tableRegion")}
              className="overflow-x-auto rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
            >
              <table className="w-full min-w-[860px] text-left text-sm">
                <thead>
                  <tr className="border-b border-plane-100 text-xs font-extrabold text-slate-500">
                    <th className="py-2.5 pl-5 pr-3">{d("trace")}</th>
                    <th className="py-2.5 pr-3">{d("seq")}</th>
                    <th className="py-2.5 pr-3">{d("decision")}</th>
                    <th className="py-2.5 pr-3">{d("actionKind")}</th>
                    <th className="py-2.5 pr-3">{d("rung")}</th>
                    <th className="py-2.5 pr-3">{d("servingMode")}</th>
                    <th className="py-2.5 pr-3">{d("latency")}</th>
                    <th className="py-2.5 pr-5">{ops("at")}</th>
                  </tr>
                </thead>
                <tbody>
                  {traces.map((t) => (
                    <tr key={t.id} className="border-b border-plane-50 transition hover:bg-aivo-primary/[0.03]">
                      <td className="py-2.5 pl-5 pr-3">
                        <Link
                          href={`/platform/tutor-ops/${row.tutorKey}/traces/${encodeURIComponent(t.id)}`}
                          className="font-mono text-xs font-bold text-aivo-primary hover:underline"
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
                          <NotInstrumented label={d("noValidatedActionOnThisTurnFallbackRejectedAn")} />
                        )}
                      </td>
                      <td className="py-2.5 pr-3 font-semibold text-slate-600">{t.rung}</td>
                      <td className="py-2.5 pr-3">
                        {t.servingMode ? (
                          <MonoCode>{t.servingMode}</MonoCode>
                        ) : (
                          <NotInstrumented label={d("servingModeNotRecordedPreProgramTraceRow")} />
                        )}
                      </td>
                      <td className="py-2.5 pr-3 tabular-nums font-semibold text-slate-600">{d("latencyMs", { milliseconds: t.latencyMs })}</td>
                      <td className="py-2.5 pr-5 text-xs font-semibold text-slate-500">
                        {t.createdAt.slice(0, 19).replace("T", " ")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="border-t border-plane-100 px-5 py-3 text-xs font-semibold text-slate-500">{d("sanitisedByTutorSvcRationaleActionPayloadsAndObservation")}</div>
        </section>
      ) : null}

      {tab === "incidents" ? (
        <section className="rounded-lg border border-plane-200 bg-white shadow-sm">
          <div className="flex items-center justify-between px-5 pt-4">
            <h3 className="text-xs font-extrabold text-slate-500">{d("incidentsTutorAgentIncidentsRealRowsNewestFirst")}</h3>
            {canManage ? (
              <Button variant="primary" onClick={() => setIncidentDialog({ kind: "open" })}>{d("markIncidentEllipsis")}</Button>
            ) : null}
          </div>
          {incidents == null ? (
            <div className="px-5 py-10 text-center text-sm font-semibold text-freshness-unavailable">
              {d("incidentsUnavailable", { state: incidentsState ? ` (${incidentsState})` : "" })}
            </div>
          ) : incidents.length === 0 ? (
            <div className="px-5 py-10 text-center text-sm font-semibold text-slate-500">
              {d("noIncidents", { name: row.name })}
            </div>
          ) : (
            <ul className="mt-3 divide-y divide-plane-50">
              {incidents.map((inc) => (
                <li key={inc.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={cn(
                          "rounded-md px-2 py-0.5 text-xs font-extrabold",
                          inc.status === "open"
                            ? "bg-red-50 text-red-700 border border-red-200"
                            : "bg-emerald-50 text-emerald-700 border border-emerald-200",
                        )}
                      >
                        {inc.status === "open" || inc.status === "resolved" ? d(`incidentStatus.${inc.status}`) : inc.status}
                      </span>
                      <span className="font-bold text-ink">{inc.title}</span>
                    </div>
                    <div className="mt-1 text-xs font-semibold text-slate-500">{inc.reason}</div>
                    <div className="mt-0.5 text-xs font-semibold text-slate-500">
                      {d("openedBy", { actor: inc.openedBy, at: inc.openedAt })}
                      {inc.resolvedAt ? (
                        <>
                          {" "}
                          · {d("resolvedBy", { actor: inc.resolvedBy ?? ops("unknown"), at: inc.resolvedAt })}
                        </>
                      ) : null}
                      {inc.traceIds.length > 0 ? <> · {d("pinnedTraces", { count: inc.traceIds.length })}</> : null}
                    </div>
                  </div>
                  {canManage && inc.status === "open" ? (
                    <Button variant="ghost" onClick={() => setIncidentDialog({ kind: "resolve", incident: inc })}>{d("resolve")}</Button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
          <div className="border-t border-plane-100 px-5 py-3 text-xs font-semibold text-slate-500">
            {d("incidentNote", { min: CONTROL_REASON_MIN_CHARS })}
          </div>
        </section>
      ) : null}

      {tab === "tools" ? (
        <section className="rounded-lg border border-plane-200 bg-white shadow-sm">
          <div className="px-5 pt-4">
            <h3 className="text-xs font-extrabold text-slate-500">{d("perToolKillSwitchesTutorAgentToolControlsConsumed")}</h3>
          </div>
          {row.tools.length === 0 ? (
            <div className="px-5 py-10 text-center text-sm font-semibold text-slate-500">
              {d("noTools", { name: row.name })}
            </div>
          ) : (
            <ul className="mt-3 divide-y divide-plane-50">
              {row.tools.map((tool) => (
                <li key={tool.toolId} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    <MonoCode className="font-bold">{tool.toolId}</MonoCode>
                    <span
                      className={cn(
                        "ml-2 rounded-md px-2 py-0.5 text-xs font-extrabold",
                        tool.disabled
                          ? "border border-red-200 bg-red-50 text-red-700"
                          : "border border-emerald-200 bg-emerald-50 text-emerald-700",
                      )}
                    >
                      {tool.disabled ? d("toolDisabled") : d("toolArmed")}
                    </span>
                    {tool.disabled ? (
                      <div className="mt-1 text-xs font-semibold text-slate-500">
                        {tool.reason ? <>{d("toolReason", { reason: tool.reason })} · </> : null}
                        {ops("by", { actor: tool.updatedBy ?? ops("unknown") })}
                        {tool.updatedAt ? <>{d("updatedAt", { at: tool.updatedAt })}</> : null}
                      </div>
                    ) : null}
                  </div>
                  {canManage ? (
                    tool.disabled ? (
                      <DetailAction
                        label={d("enable")}
                        onClick={() => setConfirm({ action: "enable_tool", toolId: tool.toolId })}
                      />
                    ) : (
                      <DetailAction
                        danger
                        label={d("disable")}
                        onClick={() => setConfirm({ action: "disable_tool", toolId: tool.toolId })}
                      />
                    )
                  ) : null}
                </li>
              ))}
            </ul>
          )}
          <div className="border-t border-plane-100 px-5 py-3 text-xs font-semibold text-slate-500">{d("aDisabledToolIsSkippedByTheOrchestratorExactly")}</div>
        </section>
      ) : null}

      {tab === "outcomes" ? (
        <CrossServiceRead kind="outcomes" id={row.tutorKey} />
      ) : null}

      {tab === "controls" ? (
        <section className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-lg border border-plane-200 bg-white p-5 shadow-sm">
            <h3 className="text-xs font-extrabold text-slate-500">{d("currentControlState")}</h3>
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <ControlChip control={row.control} />
              <GateChip gate={row.gate} />
            </div>
            <div className="mt-3">
              <FieldList
                rows={[
                  { k: d("paused"), v: row.control.paused ? d("yes") : d("no") },
                  { k: d("killSwitch"), v: row.control.killSwitch ? d("engaged") : d("off") },
                  {
                    k: d("lastOperatorReason"),
                    v: row.control.reason ? row.control.reason : <NotInstrumented label={d("noControlRowExistsYetThisTutorHasNever")} />,
                  },
                  {
                    k: d("updatedBy"),
                    v: row.control.updatedBy ? <MonoCode>{row.control.updatedBy}</MonoCode> : <NotInstrumented label={d("noControlRowExistsYet")} />,
                  },
                  {
                    k: d("updatedAtLabel"),
                    v: row.control.updatedAt ?? <NotInstrumented label={d("noControlRowExistsYet")} />,
                  },
                  { k: d("gateReason"), v: <MonoCode>{row.gate.reasonCode}</MonoCode> },
                ]}
              />
            </div>
            {canManage ? (
              <>
                <div className="mt-4 flex flex-wrap gap-2">
                  {row.control.paused ? (
                    <DetailAction label={d("resume")} onClick={() => setConfirm({ action: "resume" })} />
                  ) : (
                    <DetailAction label={d("pause")} onClick={() => setConfirm({ action: "pause" })} />
                  )}
                  {row.control.killSwitch ? (
                    <DetailAction danger label={d("restoreLiftKillSwitch")} onClick={() => setConfirm({ action: "restore" })} />
                  ) : (
                    <DetailAction danger label={d("killHardWithdrawal")} onClick={() => setConfirm({ action: "kill" })} />
                  )}
                </div>
                <h4 className="mt-5 text-xs font-extrabold text-slate-500">
                  {d("stageActions")}{" "}
                  <MonoCode>{lifecycle.stage}</MonoCode>
                </h4>
                <div className="mt-2 flex flex-wrap gap-2">
                  {(Object.keys(STAGE_ACTION_ENABLEMENT) as TutorStageAction[]).map((action) => {
                    const blockMessage = stageActionBlockReason(action, lifecycle);
                    const blocked = blockMessage ? ops(blockMessage.key, blockMessage.values) : null;
                    const spec = STAGE_ACTION_ENABLEMENT[action];
                    return blocked ? (
                      <span
                        key={action}
                        title={d("blocked", { reason: blocked })}
                        className="cursor-not-allowed rounded-xl border border-plane-100 px-3 py-1.5 text-xs font-extrabold text-slate-500"
                      >
                        {ops(spec.labelKey)}
                      </span>
                    ) : (
                      <DetailAction
                        key={action}
                        danger={action !== "lower_traffic"}
                        label={`${ops(spec.labelKey)}…`}
                        onClick={() => setConfirm({ action })}
                      />
                    );
                  })}
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {lifecycle.recertRequired ? (
                    <DetailAction
                      danger
                      label={d("clearRecertHoldSecondApprover")}
                      onClick={() => setConfirm({ action: "clear_recert" })}
                    />
                  ) : (
                    <DetailAction
                      label={d("requireRecertification")}
                      onClick={() => setConfirm({ action: "require_recert" })}
                    />
                  )}
                </div>
                <p className="mt-3 text-xs font-semibold leading-snug text-slate-500">{d("dimmedActionsNameTheirBlockingRuleOnHoverThe")}</p>
              </>
            ) : (
              <div data-testid="tutor-detail-readonly-escalation" className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-semibold text-amber-900">
                <p>
                  {d.has("readOnlyEscalation")
                    ? d("readOnlyEscalation")
                    : "Read-only seat — tutor-svc restricts control, tool, and lifecycle writes strictly to Platform Super Admin (PLATFORM_ADMIN). Escalate urgent pause, kill, or rollback requests to Platform Super Admin."}
                </p>
              </div>
            )}
          </div>

          <div className="rounded-lg border border-plane-200 bg-white p-5 shadow-sm">
            <h3 className="text-xs font-extrabold text-slate-500">{d("auditTrail")}</h3>
            <CrossServiceRead kind="audit" id={row.tutorKey} />
            <p className="mt-2 text-xs font-semibold leading-relaxed text-slate-500">{d("theRowsThemselvesControlLifecycleToolsIncidentsAreThe")}</p>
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
  const d = useTranslations("platformB.tutorOps.detail");
  const ops = useTranslations("platformB.tutorOps");
  const common = useTranslations("platformB.common");
  const [title, setTitle] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const isOpen = dialog.kind === "open";
  const titleOk = !isOpen || title.trim().length >= 3;
  const reasonOk = reason.trim().length >= CONTROL_REASON_MIN_CHARS;

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-900/50 p-6 backdrop-blur-sm" onClick={onClose}>
      <div
        className="w-[min(560px,100%)] rounded-xl bg-white p-6"
        onClick={(e) => e.stopPropagation()}
        role="alertdialog"
        aria-modal="true"
        aria-label={isOpen ? d("markIncidentFor", { name: tutorName }) : d("resolveIncident")}
      >
        <DialogTrap onClose={onClose} />
        <h2 className="font-heading text-lg font-semibold text-ink">
          {isOpen ? d("markAnIncidentFor", { name: tutorName }) : d("resolveTitle", { title: dialog.kind === "resolve" ? dialog.incident.title : "" })}
        </h2>
        <p className="mt-1 text-xs font-semibold text-slate-500">
          {isOpen
            ? d("incidentOpenNote")
            : d("incidentResolveNote")}
        </p>
        {isOpen ? (
          <label className="mt-4 block">
            <span className="mb-1.5 block text-xs font-bold text-slate-600">{d("title3Characters")}</span>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-xl border border-plane-200 px-3.5 py-2.5 text-sm text-ink outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
              placeholder={d("eGFractionsRegressionsInCanary")}
            />
          </label>
        ) : null}
        <label className="mt-3 block">
          <span className="mb-1.5 block text-xs font-bold text-slate-600">
            {d("incidentReason", { min: CONTROL_REASON_MIN_CHARS })}
          </span>
          <textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={3}
            className="w-full resize-y rounded-xl border border-plane-200 px-3.5 py-2.5 text-sm text-ink outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
          />
        </label>
        <div className="mt-4 flex justify-end gap-2.5">
          <Button variant="ghost" onClick={onClose}>{common("cancel")}</Button>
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
            {busy ? d("working") : isOpen ? d("markIncident") : d("resolveIncident")}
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
        "rounded-xl border px-3 py-1.5 text-xs font-extrabold transition",
        danger ? "border-red-200 text-red-700 hover:bg-red-50" : "border-plane-200 text-slate-600 hover:bg-plane-50",
      )}
    >
      {label}
    </button>
  );
}
