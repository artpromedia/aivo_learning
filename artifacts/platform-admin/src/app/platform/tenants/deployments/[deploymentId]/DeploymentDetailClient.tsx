"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/primitives";
import { useTranslations } from "next-intl";
import { ConfirmDialog, type ConfirmConfig } from "@/components/ui/ConfirmDialog";
import { useStepUp, type Operator } from "@/components/auth/useStepUp";
import {
  attestMilestone, blockMilestone, createDeploymentTask, getDeployment, patchDeployment, patchDeploymentTask,
  previewDeploymentReview, refreshDeploymentSignals, submitDeploymentReview, unblockMilestone,
  type DeploymentDetail, type DeploymentOutcome, type DeploymentStatus, type Milestone,
  type ReviewKind,
} from "@/lib/platform-api/school-deployments";
import type { Result } from "@/lib/platform-api/types";

const inputClass = "mt-1 w-full rounded-xl border border-plane-200 px-3 py-2 text-sm";
const errorText = (r: { error?: string; code?: string }) => r.code ? `${r.code}: ${r.error ?? ""}` : r.error ?? "";
const errorKeys = {
  VALIDATION: "errorValidation",
  DEPLOYMENT_NOT_FOUND: "errorDeploymentNotFound",
  MILESTONE_NOT_FOUND: "errorMilestoneNotFound",
  MILESTONE_STATE: "errorMilestoneState",
  TASK_NOT_FOUND: "errorTaskNotFound",
  ILLEGAL_TRANSITION: "errorIllegalTransition",
  PREVIEW_REQUIRED: "errorPreviewRequired",
  STALE_VERSION: "errorStaleVersion",
  BILLING_UNAVAILABLE: "errorBillingUnavailable",
  FORBIDDEN: "forbidden",
  UNAUTHORIZED: "errorUnauthorized",
  SESSION_EXPIRED: "errorUnauthorized",
  NETWORK: "errorNetwork",
} as const;
// Mirrors services/admin-svc OPERATOR_TRANSITIONS — only statuses the
// backend accepts from the current one. The server is authoritative; this
// map exists so the page never offers an illegal transition.
const NEXT_STATUSES: Partial<Record<DeploymentStatus, DeploymentStatus[]>> = {
  planning: ["launching"],
  launching: ["active"],
  active: ["in_review"],
  renewal_pending: ["in_review"],
  in_review: ["active"],
  expanded: ["active"],
  revised: ["active"],
  extended: ["active"],
  paused: ["active"],
  ended: [],
};
// Mirrors REVIEWABLE_STATUSES: a review may be recorded only from these.
const REVIEWABLE = new Set<DeploymentStatus>(["active", "in_review", "renewal_pending", "expanded", "revised", "extended", "paused"]);
const countSignals = (signals: Record<string, unknown>): Record<string, number | Record<string, number>> => {
  const counts: Record<string, number | Record<string, number>> = {};
  for (const [key, value] of Object.entries(signals)) {
    if (typeof value === "number") counts[key] = value;
    else if (value && typeof value === "object" && !Array.isArray(value)) {
      const nested: Record<string, number> = {};
      for (const [name, item] of Object.entries(value as Record<string, unknown>)) {
        if (typeof item === "number") nested[name] = item;
      }
      if (Object.keys(nested).length) counts[key] = nested;
    }
  }
  return counts;
};

export function DeploymentDetailClient({ id, canManage, operator }: { id: string; canManage: boolean; operator: Operator }) {
  const t = useTranslations("schoolDeployments");
  const localizedError = (r: { error?: string; code?: string }) => {
    if (r.code === "STALE_VERSION") return t("stale");
    if (r.error === "NETWORK" || /^HTTP_5\d\d$/.test(r.error ?? "")) return t("unavailable");
    const key = r.code && errorKeys[r.code as keyof typeof errorKeys];
    return key ? `${t(key)}${r.error ? `: ${r.error}` : ""}` : errorText(r);
  };
  const [data, setData] = useState<DeploymentDetail | null>(null);
  const [launchScopeText, setLaunchScopeText] = useState("{}");
  const [objectivesText, setObjectivesText] = useState("[]");
  const [milestonePlanText, setMilestonePlanText] = useState("{}");
  const [reviewScheduleText, setReviewScheduleText] = useState("[]");
  const [schoolContact, setSchoolContact] = useState({ name: "", email: "", role: "" });
  const [ownerId, setOwnerId] = useState("");
  const [ownerRole, setOwnerRole] = useState("");
  const [state, setState] = useState<"loading" | "success" | "empty" | "error">("loading");
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState("");
  const [confirmation, setConfirmation] = useState<ConfirmConfig | null>(null);
  const { run: runStepUp, node: stepUpNode } = useStepUp(operator);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [refs, setRefs] = useState("");
  const [blocker, setBlocker] = useState("");
  const [taskTitle, setTaskTitle] = useState("");
  const [outcome, setOutcome] = useState<DeploymentOutcome>("extend");
  const [reviewKind, setReviewKind] = useState<ReviewKind>("renewal");
  const [seatLimit, setSeatLimit] = useState("");
  const [extendDays, setExtendDays] = useState("");
  const [planId, setPlanId] = useState("");
  const [preview, setPreview] = useState<DeploymentDetail["reviews"][number]["entitlementPreview"] | null>(null);
  const [execute, setExecute] = useState(false);
  const load = async () => {
    setError(""); setState("loading");
    const r = await getDeployment(id);
    if (r.status === "success") {
      const dep = r.data.deployment;
      setData(r.data); setLaunchScopeText(JSON.stringify(dep.launchScope, null, 2));
      setObjectivesText(JSON.stringify(dep.objectives, null, 2)); setMilestonePlanText(JSON.stringify(dep.milestonePlan, null, 2));
      setReviewScheduleText(JSON.stringify(dep.reviewSchedule, null, 2)); setSchoolContact(dep.schoolContact);
      setOwnerId(dep.aivoOwnerUserId); setOwnerRole(dep.aivoOwnerRole); setState("success");
    } else {
      setState(r.status === "empty" ? "empty" : "error");
      setError(r.status === "error" && r.error.includes("403") ? t("forbidden") : r.status === "error" ? localizedError(r) : t("unavailable"));
    }
  };
  useEffect(() => { void load(); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (state === "loading") return <p className="text-sm text-slate-500">{t("loading")}</p>;
  if (state === "empty") return <p className="rounded-xl bg-plane-50 p-4 text-sm text-slate-600">{t("emptyBody")}</p>;
  if (!data) return <div className="rounded-xl bg-red-50 p-4 text-sm text-red-700">{error || t("unavailable")} <button className="ml-2 underline" onClick={load}>{t("reload")}</button></div>;
  const d = data.deployment;
  const deploymentStatusLabel = ({
    planning: t("planning"), launching: t("launching"), active: t("activeStatus"), in_review: t("inReview"),
    renewal_pending: t("renewalPending"), expanded: t("expandedStatus"), revised: t("revisedStatus"),
    extended: t("extendedStatus"), paused: t("pausedStatus"), ended: t("ended"),
  } as Record<DeploymentStatus, string>)[d.status];
  const proposedEntitlement = () => {
    const proposed: Record<string, unknown> = {};
    for (const [name, raw, min, max] of [["seatLimit", seatLimit, 0, Number.MAX_SAFE_INTEGER], ["extendDays", extendDays, 1, 3650]] as const) {
      if (!raw) continue;
      const value = Number(raw);
      if (!Number.isInteger(value) || value < min || value > max) throw new Error(t("validation"));
      proposed[name] = value;
    }
    if (planId && !/^[a-z0-9_-]{1,100}$/i.test(planId)) throw new Error(t("validation"));
    if (planId) proposed.planId = planId;
    return proposed;
  };
  const mutate = async (fn: () => Promise<Result<unknown>>) => {
    if (busy) return;
    setBusy(true); setError(""); setReceipt(""); const r = await fn(); setBusy(false);
    if (r.status === "success") load(); else if (r.status === "error") setError(localizedError(r));
  };
  const transitionStatus = async (to: DeploymentStatus) => {
    if (busy) return;
    const label = t(`to_${to}` as never);
    setConfirmation({
      operationKey: `status-${to}`,
      title: t("status"),
      body: t("transitionConfirm", { to: label }),
      confirmLabel: label,
      onConfirm: () => runStepUp("billing.mutate", label, async (stepUpToken) => {
        const result = await patchDeployment(id, { expectedVersion: d.version, status: to }, stepUpToken);
        if (result.status === "success") await load();
        return result;
      }),
    });
  };
  const milestoneAction = async (m: Milestone, action: "attest" | "block" | "unblock") => {
    if (busy) return; setBusy(true); setError("");
    const r = action === "attest" ? await attestMilestone(id, m.key, d.version, refs.split(",").map((x) => x.trim()).filter(Boolean), note)
      : action === "block" ? await blockMilestone(id, m.key, d.version, blocker)
        : await unblockMilestone(id, m.key, d.version);
    setBusy(false); if (r.status === "success") load(); else if (r.status === "error") setError(localizedError(r));
  };
  const runPreview = async () => {
    if (busy) return;
    let proposed: Record<string, unknown>;
    try { proposed = proposedEntitlement(); } catch { setError(t("validation")); return; }
    setBusy(true); const r = await previewDeploymentReview(id, d.version, outcome, proposed); setBusy(false);
    if (r.status === "success") setPreview(r.data.entitlementPreview); else if (r.status === "error") setError(localizedError(r));
  };
  const submitReview = async () => {
    if (!preview) return;
    let proposed: Record<string, unknown>;
    try { proposed = proposedEntitlement(); } catch { setError(t("validation")); return; }
    if (busy) return;
    const input = { expectedVersion: d.version, kind: reviewKind, outcome, reasons: [note || "Operator review"], evidence: {}, entitlementPreviewDigest: preview.digest, execute, proposedEntitlement: proposed };
    const commit = async (stepUpToken?: string) => {
      setBusy(true);
      const result = await submitDeploymentReview(id, input, stepUpToken);
      setBusy(false);
      if (result.status === "success") {
        setReceipt(`${t("receipt")}: ${JSON.stringify(result.data.review.billingReceipt ?? result.data.review)}`);
        setPreview(null);
        await load();
      } else if (result.status === "error") setError(localizedError(result));
      return result;
    };
    if (execute) {
      setConfirmation({
        operationKey: `review-${preview.digest}`,
        title: t("review"),
        body: t("executeConfirm"),
        confirmLabel: t("submit"),
        tone: "danger",
        onConfirm: () => runStepUp("billing.mutate", t("review"), commit),
      });
      return;
    }
    await commit();
  };
  return <div className="space-y-6">
    <ConfirmDialog config={confirmation} onClose={() => setConfirmation(null)} />
    {stepUpNode}
    {busy ? <p role="status" className="text-sm text-slate-500">{t("pending")}</p> : null}
    {error ? <div className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error} {error.includes(t("stale")) ? <button className="ml-2 underline" onClick={load}>{t("reloadLatest")}</button> : null}</div> : null}
    {receipt ? <div className="rounded-xl bg-green-50 p-3 text-sm text-green-800">{receipt}</div> : null}
    <section className="rounded-2xl border border-plane-200 bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-heading text-lg font-semibold">{d.schoolContact?.name || d.tenantId}</h2><p className="text-sm text-slate-500">{t("status")}: {deploymentStatusLabel} · {t("version")}: {d.version}</p>{canManage && (NEXT_STATUSES[d.status] ?? []).length > 0 ? <div className="mt-2 flex flex-wrap gap-2">{(NEXT_STATUSES[d.status] ?? []).map((to) => <Button key={to} disabled={busy} onClick={() => transitionStatus(to)}>{t(`to_${to}` as never)}</Button>)}</div> : null}</div>{canManage ? <Button disabled={busy} onClick={() => { try { const launchScope = JSON.parse(launchScopeText); const objectives = JSON.parse(objectivesText); const milestonePlan = JSON.parse(milestonePlanText); const reviewSchedule = JSON.parse(reviewScheduleText); void mutate(() => patchDeployment(id, { expectedVersion: d.version, launchScope, objectives, milestonePlan, reviewSchedule, schoolContact, aivoOwnerUserId: ownerId, aivoOwnerRole: ownerRole })); } catch { setError(t("validation")); } }}>{t("save")}</Button> : null}</div>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <label className="text-sm">{t("launchScope")}<textarea className={`${inputClass} font-mono`} rows={4} value={launchScopeText} disabled={!canManage} onChange={(e) => setLaunchScopeText(e.target.value)} /></label>
        <div><b>{t("signals")}</b><pre className="mt-1 overflow-auto rounded-lg bg-plane-50 p-3 text-xs">{JSON.stringify(countSignals(data.signals), null, 2)}</pre><Button className="mt-2" disabled={!canManage || busy} onClick={() => mutate(() => refreshDeploymentSignals(id, d.version))}>{t("refreshSignals")}</Button></div>
        <label className="text-sm">{t("objectives")}<textarea className={`${inputClass} font-mono`} rows={4} value={objectivesText} disabled={!canManage} onChange={(e) => setObjectivesText(e.target.value)} /></label>
        <label className="text-sm">{t("milestonePlan")}<textarea className={`${inputClass} font-mono`} rows={4} value={milestonePlanText} disabled={!canManage} onChange={(e) => setMilestonePlanText(e.target.value)} /></label>
        <label className="text-sm md:col-span-2">{t("reviewSchedule")}<textarea className={`${inputClass} font-mono`} rows={3} value={reviewScheduleText} disabled={!canManage} onChange={(e) => setReviewScheduleText(e.target.value)} /></label>
        <label className="text-sm">{t("contactName")}<input className={inputClass} value={schoolContact.name} disabled={!canManage} onChange={(e) => setSchoolContact({ ...schoolContact, name: e.target.value })} /></label>
        <label className="text-sm">{t("contactEmail")}<input className={inputClass} value={schoolContact.email} disabled={!canManage} onChange={(e) => setSchoolContact({ ...schoolContact, email: e.target.value })} /></label>
        <label className="text-sm">{t("contactRole")}<input className={inputClass} value={schoolContact.role} disabled={!canManage} onChange={(e) => setSchoolContact({ ...schoolContact, role: e.target.value })} /></label>
        <label className="text-sm">{t("ownerId")}<input className={inputClass} value={ownerId} disabled={!canManage} onChange={(e) => setOwnerId(e.target.value)} /></label>
        <label className="text-sm">{t("ownerRole")}<input className={inputClass} value={ownerRole} disabled={!canManage} onChange={(e) => setOwnerRole(e.target.value)} /></label>
      </div>
    </section>
    <section className="rounded-2xl border border-plane-200 bg-white p-5"><h2 className="font-heading text-lg font-semibold">{t("milestones")}</h2><div className="mt-3 grid gap-3 md:grid-cols-2">{data.milestones.map((m) => <div key={m.id} className="rounded-xl border border-plane-100 p-3"><b>{m.key}</b><p className="text-sm">{t("status")}: {({ not_started: t("milestoneNotStarted"), observed: t("milestoneObserved"), attested: t("milestoneAttested"), blocked: t("milestoneBlocked") } as Record<string, string>)[m.status] || m.status}</p><p className="text-xs text-slate-500">{t("observation")}: {m.observed?.status || t("noData")} · {m.observed?.at || t("noData")}</p><p className="text-xs text-slate-500">{t("attestation")}: {m.attested?.note || t("noData")} · {m.attested?.at || t("noData")}</p>{m.blocker ? <p className="mt-1 text-sm text-red-700">{t("blocker")}: {m.blocker}</p> : null}{canManage ? <div className="mt-2 flex flex-wrap gap-2"><Button disabled={busy || !refs.trim() || !note.trim()} onClick={() => milestoneAction(m, "attest")}>{t("attest")}</Button>{m.status === "blocked" ? <Button disabled={busy} onClick={() => milestoneAction(m, "unblock")}>{t("unblock")}</Button> : <Button disabled={busy || !blocker.trim()} onClick={() => milestoneAction(m, "block")}>{t("block")}</Button>}</div> : null}</div>)}</div><div className="mt-3 grid gap-2 md:grid-cols-2"><input className={inputClass} placeholder={t("evidenceRefs")} value={refs} onChange={(e) => setRefs(e.target.value)} /><input className={inputClass} placeholder={t("blocker")} value={blocker} onChange={(e) => setBlocker(e.target.value)} /><textarea className={`${inputClass} md:col-span-2`} placeholder={t("note")} value={note} onChange={(e) => setNote(e.target.value)} /></div></section>
    <section className="rounded-2xl border border-plane-200 bg-white p-5"><h2 className="font-heading text-lg font-semibold">{t("tasks")}</h2>{data.tasks.map((task) => { const history = Array.isArray(task.evidence?.history) ? task.evidence.history as Record<string, unknown>[] : []; const latest = history.at(-1); return <div key={task.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-plane-100 py-2 text-sm"><span>{task.title}</span><select aria-label={t("taskStatusFor", { title: task.title })} className={inputClass} value={task.status} disabled={!canManage || busy} onChange={(e) => mutate(() => patchDeploymentTask(id, task.id, { expectedVersion: d.version, status: e.target.value as never }))}><option value="open">{t("taskOpen")}</option><option value="in_progress">{t("taskInProgress")}</option><option value="done">{t("taskDone")}</option><option value="dismissed">{t("taskDismissed")}</option></select><span className="text-xs text-slate-500">{String(latest?.actorId ?? task.updatedBy ?? t("system"))} · {String(latest?.at ?? task.createdAt ?? task.updatedAt ?? t("noData"))}</span></div>; })}{canManage ? <div className="mt-3 flex gap-2"><input className={inputClass} placeholder={t("taskTitle")} value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)} /><Button disabled={busy || !taskTitle.trim()} onClick={() => mutate(() => createDeploymentTask(id, { expectedVersion: d.version, kind: "manual", title: taskTitle }))}>{t("addTask")}</Button></div> : null}</section>
    {REVIEWABLE.has(d.status) ? <section className="rounded-2xl border border-plane-200 bg-white p-5"><h2 className="font-heading text-lg font-semibold">{t("review")}</h2><div className="grid gap-3 md:grid-cols-3"><label className="text-sm">{t("reviewKind")}<select className={inputClass} value={reviewKind} disabled={!canManage} onChange={(e) => setReviewKind(e.target.value as ReviewKind)}><option value="midpoint">{t("midpoint")}</option><option value="final">{t("final")}</option><option value="renewal">{t("renewal")}</option></select></label><label className="text-sm">{t("outcome")}<select className={inputClass} value={outcome} disabled={!canManage} onChange={(e) => { setOutcome(e.target.value as DeploymentOutcome); setPreview(null); }}><option value="expand">{t("expand")}</option><option value="revise">{t("revise")}</option><option value="extend">{t("extend")}</option><option value="pause">{t("pause")}</option><option value="end">{t("end")}</option></select></label><label className="text-sm">{t("seatLimit")}<input type="number" min={0} step={1} className={inputClass} value={seatLimit} disabled={!canManage} onChange={(e) => { setSeatLimit(e.target.value); setPreview(null); }} /></label><label className="text-sm">{t("extendDays")}<input type="number" min={1} max={3650} step={1} className={inputClass} value={extendDays} disabled={!canManage} onChange={(e) => { setExtendDays(e.target.value); setPreview(null); }} /></label><label className="text-sm">{t("planId")}<input className={inputClass} value={planId} disabled={!canManage} onChange={(e) => { setPlanId(e.target.value); setPreview(null); }} /></label></div><div className="mt-3 flex flex-wrap gap-2">{canManage ? <Button disabled={busy} onClick={runPreview}>{t("preview")}</Button> : null}{preview ? <span className="rounded-lg bg-plane-50 p-2 text-xs">{t("digest")}: {preview.digest}<br />{t("previewBefore")}: {JSON.stringify(preview.before)}<br />{t("previewAfter")}: {JSON.stringify(preview.after)}<br />{t("learnersAffected")}: {preview.learnersAffected}</span> : null}</div>{preview ? <div className="mt-3 flex items-center gap-3"><label className="text-sm"><input type="checkbox" checked={execute} disabled={!canManage} onChange={(e) => setExecute(e.target.checked)} /> {t("execute")}</label><Button disabled={busy || !canManage} onClick={submitReview}>{t("submit")}</Button></div> : <p className="mt-2 text-sm text-slate-500">{t("noPreview")}</p>}</section> : <section className="rounded-2xl border border-plane-200 bg-white p-5"><h2 className="font-heading text-lg font-semibold">{t("review")}</h2><p className="mt-2 text-sm text-slate-500">{t("reviewUnavailable", { status: deploymentStatusLabel })}</p></section>}
  </div>;
}
