"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { ConfirmDialog, type ConfirmConfig, type ConfirmOutcome } from "@/components/ui/ConfirmDialog";
import { useSectionSource } from "@/components/ui/SectionState";
import { WORKFLOW_SOURCE_IDS as SOURCE_IDS } from "@/lib/platform-api/source-ids";
import { WorkflowGap } from "@/components/platform-admin-a/WorkflowGap";
import { SnapshotGrid } from "@/components/platform-admin-a/SnapshotGrid";
import {
  cancelContinuityTransition,
  commitContinuityTransition,
  compensateContinuityTransition,
  continuityErrorKey,
  decideContinuityTransition,
  getContinuityTransition,
  isWaitingForSecondGuardian,
  isContinuityStaleError,
  pollContinuityCommit,
  previewContinuityTransition,
  type ContinuityTransitionResponse,
} from "@/lib/platform-api/continuity";

export default function ContinuityTransitionClient({ transitionId }: { transitionId: string }) {
  const copy = useTranslations("paA.continuityScreen");
  const t = useTranslations("paA.continuity");
  const boundaryCopy = useTranslations("paA.batchFive");
  const hasSnapshot = useRef(false);
  const [detail, setDetail] = useState<ContinuityTransitionResponse | null>(null);
  const [error, setError] = useState("");
  const [stale, setStale] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [verification, setVerification] = useState<"guardian_verification" | "admin_review">("admin_review");
  const [verificationRef, setVerificationRef] = useState("");
  const [reason, setReason] = useState("");
  const [confirm, setConfirm] = useState<ConfirmConfig | null>(null);
  useSectionSource(SOURCE_IDS.continuityTransition, { kind: "summary", status: loading ? "loading" : detail?.transition ? "ready" : "failed", freshness: stale ? "stale" : detail?.transition ? "live" : "unavailable" });

  const load = useCallback(async () => {
    setLoading(true);
    const result = await getContinuityTransition(transitionId);
    if (result.status === "success") {
      hasSnapshot.current = true;
      setDetail(result.data);
      setStale(false);
      setError("");
      if (result.data.transition?.status === "committing") {
        await pollContinuityCommit(result.data, () => getContinuityTransition(transitionId), setDetail);
      }
    } else {
      if (hasSnapshot.current) setStale(true);
      if (!hasSnapshot.current) setDetail(null);
      setError(result.status === "error" ? result.code ?? "UNAVAILABLE" : "NOT_FOUND");
    }
    setLoading(false);
    return result;
  }, [transitionId]);

  useEffect(() => { void load(); }, [load]);

  const mutate = async (operation: () => ReturnType<typeof previewContinuityTransition>): Promise<ConfirmOutcome> => {
    if (!detail || stale || busy) return { status: "failed", message: t("detail.staleBody") };
    setBusy(true); setError("");
    const result = await operation();
    if (result.status === "success") {
      setDetail(result.data);
      setStale(false);
      if (result.data.transition?.status === "committing") {
        setLoading(true);
        await pollContinuityCommit(result.data, () => getContinuityTransition(transitionId), setDetail);
        setLoading(false);
      }
    } else {
      const errorCode = result.status === "error" ? result.code : "NOT_FOUND";
      setError(errorCode ?? "UNAVAILABLE");
      if (isContinuityStaleError(errorCode)) {
        setStale(true);
        setConfirm(null);
      }
    }
    setBusy(false);
    return result.status === "success" ? { status: "succeeded" } : { status: "failed", message: t(continuityErrorKey(result.status === "error" ? result.code : undefined) ?? "errors.UNKNOWN") };
  };

  const ask = (label: string, operation: () => ReturnType<typeof previewContinuityTransition>) => {
    if (!detail?.transition || stale || busy) return;
    const transition = detail.transition;
    setConfirm({
      operationKey: `continuity:${transition.id}:${label}`,
      title: label,
      body: boundaryCopy("transitionScope", { resource: transition.id, version: transition.version, preview: transition.previewVersion ?? t("states.unavailableTitle"), reference: reason || verificationRef, notice: t("duplicate.linkIsNotMerge") }),
      confirmLabel: label,
      onConfirm: () => mutate(operation),
    });
  };

  if (loading && !detail) return <p role="status">{t("states.loading")}</p>;
  if (!detail) {
    const forbidden = error === "HTTP_403" || error === "FORBIDDEN";
    return <><StatusCard title={t(forbidden ? "states.forbiddenTitle" : "states.unavailableTitle")} body={t(forbidden ? "states.forbiddenBody" : "states.unavailableBody")} /><WorkflowGap retry={() => void load()} /></>;
  }
  const transition = detail.transition;
  if (!transition) return <WorkflowGap retry={() => void load()} />;
  const preview = transition.preview;
  const waiting = isWaitingForSecondGuardian(transition);
  const errorKey = continuityErrorKey(error);
  const terminal = ["committed", "cancelled", "compensated"].includes(transition.status);
  const committing = transition.status === "committing";
  const accountRecovery = transition.kind === "account_manager_recovery";

  return (
    <section className="space-y-6">
      <p>{t(`kinds.${transition.kind}`)} - {t(`statuses.${transition.status}`)}</p>
      {stale && <StatusCard title={t("detail.staleTitle")} body={t("detail.staleBody")}><button onClick={() => { void load(); }} className="underline">{t("detail.reloadLatest")}</button></StatusCard>}
      {error && !stale && <p role="alert" className="rounded-md border border-red-300 bg-red-50 p-3">{errorKey ? t(errorKey) : t("states.unavailableBody")}</p>}

      {transition.kind === "payer_change" ? (
        <div className="grid gap-2 rounded-md border p-4">
          <p><strong>{t("detail.learningRecords")}</strong> {t("detail.unchanged")}</p>
          <p><strong>{t("detail.sharingPermission")}</strong> {t("detail.unchanged")}</p>
          <p><strong>{t("detail.paymentResponsibility")}</strong> {t("detail.paymentChanges")}</p>
        </div>
      ) : ["family_to_school_link", "school_programme_exit", "school_change", "duplicate_review"].includes(transition.kind) ? (
        <div className="grid gap-2 rounded-md border p-4">
          <p><strong>{t("detail.learningRecords")}</strong> {t(`detail.kindCopy.${transition.kind}.records`)}</p>
          <p><strong>{t("detail.sharingPermission")}</strong> {t(`detail.kindCopy.${transition.kind}.sharing`)}</p>
        </div>
      ) : accountRecovery ? <p>{t("detail.managerOnly")}</p> : null}

      <div className="grid items-start gap-5 xl:grid-cols-2">{!preview ? <StatusCard title={t("detail.noPreviewTitle")} body={t("detail.noPreviewBody")} /> : (
        <div className="space-y-4">
          <h2 className="text-lg font-semibold">{t("detail.preview")}</h2>
          {([
            ["Shared", preview.willLink],
            ["Kept private", preview.staysPrivate],
            ["Requires review", preview.requiresReview],
            ["Unavailable", preview.unavailable],
          ] as const).map(([label, values]) => <section key={label} className="rounded-md border p-3"><h3 className="font-semibold">{t(`previewSections.${label}`)}</h3>{values.length ? <ul className="list-disc pl-5">{values.map((value, index) => <li key={`${value}-${index}`}>{value}</li>)}</ul> : <p>{t("states.none")}</p>}</section>)}
          <div className="grid gap-2 rounded-md border p-3">
            <p>{t("detail.evidenceCompatible")}: {preview.evidence.compatible.join(", ") || t("states.none")}</p>
            <p>{t("detail.evidenceIncompatible")}: {preview.evidence.incompatible.join(", ") || t("states.none")}</p>
            <p>{t("detail.evidenceStale")}: {preview.evidence.stale.join(", ") || t("states.none")}</p>
            <p>{t("detail.reassessment")}: {preview.reassessmentRouted ? t("states.yes") : t("states.no")}</p>
            {preview.irreversibleExternal.length > 0 && <p role="alert">{t("detail.irreversibleWarning")}: {preview.irreversibleExternal.join(", ")}</p>}
          </div>
        </div>
      )}

<div className="space-y-4">
        <SnapshotGrid sourceId={SOURCE_IDS.continuityTransition} rows={detail.decisions} asOf={detail.asOf ?? null} heading={t("detail.reviewerDecision")} emptyTitle={t("states.none")} emptyBody={t("detail.reviewerDecision")} columns={[
          { key: "createdAt", label: copy("when"), cell: (row) => row.createdAt ? new Date(row.createdAt).toLocaleString() : t("states.unavailableTitle") },
          { key: "decision", label: copy("decision"), cardRole: "title", cell: (row) => (row.decision === "approve" ? t("detail.approve") : t("detail.reject")) },
          { key: "party", label: copy("party"), cell: (row) => t(`parties.${row.party}`) },
          { key: "previewVersion", label: copy("previewVersion"), align: "right", cell: (row) => row.previewVersion ?? t("states.unavailableTitle") },
        ]} />
        <SnapshotGrid sourceId={SOURCE_IDS.continuityTransition} rows={detail.receipts} asOf={detail.asOf ?? null} heading={t("detail.receipts")} emptyTitle={t("states.none")} emptyBody={t("detail.receipts")} columns={[
          { key: "effectKey", label: copy("effect"), cardRole: "title", cell: (row) => row.effectKey },
          { key: "outcome", label: copy("outcome"), cardRole: "badge", cell: (row) => row.outcome },
          { key: "detail", label: copy("detail"), cell: (row) => <code className="break-all text-xs">{JSON.stringify(row.detail)}</code> },
        ]} />
      </div></div>
      {busy && <p role="status">{t("states.pending")}</p>}
      {transition.status === "failed" && <StatusCard title={t("statuses.failed")} body={errorKey ? t(errorKey) : t("states.unavailableBody")} />}
      {waiting ? <StatusCard title={t("detail.secondGuardianTitle")} body={t("detail.secondGuardianBody")} /> : null}
      {transition.status === "drafted" && <button disabled={busy || stale} onClick={() => void ask(t("detail.previewAction"), () => previewContinuityTransition(transitionId, transition.version))} className="rounded-md bg-indigo-700 px-4 py-2 text-white">{t("detail.previewAction")}</button>}
      {preview && !waiting && ["previewed", "awaiting_decisions"].includes(transition.status) && (
        <section className="space-y-3 rounded-md border p-4">
          <h2 className="font-semibold">{t("detail.reviewerDecision")}</h2>
          {accountRecovery && <><label>{t("detail.verification")}<select value={verification} onChange={(e) => setVerification(e.target.value as typeof verification)} className="ml-2 rounded-md border p-2"><option value="admin_review">{copy("adminReview")}</option><option value="guardian_verification">{copy("guardianVerification")}</option></select></label><label className="block">{t("detail.verificationRef")}<input required value={verificationRef} onChange={(e) => setVerificationRef(e.target.value)} className="rounded-md border p-2" /></label></>}
          {([
            ["approve", t("detail.approve")],
            ["reject", t("detail.reject")],
          ] as const).map(([decision, label]) => <button key={decision} disabled={busy || stale || (accountRecovery && !verificationRef.trim())} onClick={() => void ask(label, () => decideContinuityTransition(transitionId, { expectedVersion: transition.version, previewVersion: transition.previewVersion, party: "platform_reviewer", decision, ...(accountRecovery ? { verification: { method: verification, ref: verificationRef.trim() } } : {}) }))} className="mr-2 rounded-md border px-3 py-2">{label}</button>)}
        </section>
      )}
      {["authorized", "failed"].includes(transition.status) && <button disabled={busy || stale} onClick={() => void ask(t("detail.commit"), () => commitContinuityTransition(transitionId, transition.version))} className="rounded-md bg-indigo-700 px-4 py-2 text-white">{t("detail.commit")}</button>}
      {!terminal && !committing && <div className="space-y-2"><label>{t("detail.reason")}<input value={reason} onChange={(e) => setReason(e.target.value)} className="ml-2 rounded-md border p-2" /></label><button disabled={busy || stale || !reason.trim()} onClick={() => void ask(t("detail.cancel"), () => cancelContinuityTransition(transitionId, transition.version, reason.trim()))} className="mr-2 rounded-md border px-3 py-2">{t("detail.cancel")}</button></div>}
      {transition.status === "committed" && <div className="space-y-2"><label>{t("detail.reason")}<input value={reason} onChange={(e) => setReason(e.target.value)} className="ml-2 rounded-md border p-2" /></label><button disabled={busy || stale || !reason.trim()} onClick={() => void ask(t("detail.compensate"), () => compensateContinuityTransition(transitionId, transition.version, reason.trim()))} className="rounded-md border px-3 py-2">{t("detail.compensate")}</button></div>}

      <ConfirmDialog config={confirm} onClose={() => setConfirm(null)} />

    </section>
  );
}

function StatusCard({ title, body, children }: { title: string; body: string; children?: ReactNode }) {
  return <div role="status" className="rounded-md border bg-slate-50 p-4"><h2 className="font-semibold">{title}</h2><p>{body}</p>{children}</div>;
}
