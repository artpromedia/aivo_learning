"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { AdminPermissionDeniedPanel, AdminUnavailablePanel, AdminEmptyPanel } from "@/components/admin/ui/AdminStatePanels";
import { ADMIN_PANEL, ADMIN_PANEL_TITLE, ADMIN_SECONDARY_BUTTON } from "@/components/admin/ui/admin-console-classes";
import {
  acknowledgeSupportCase,
  assignSupportCase,
  closeSupportCase,
  getSupportCase,
  handoffSupportCase,
  recordSupportCaseAction,
  recordSupportCaseOutcome,
  reopenSupportCase,
  resolveSupportCase,
} from "@/lib/api";
import {
  SUPPORT_CASE_ACTION_KINDS,
  SUPPORT_CASE_CLOSURE_REASONS,
  SUPPORT_CASE_OUTCOME_VERDICTS,
  SUPPORT_CASE_TRANSITIONS,
  type SupportCaseAction,
  type SupportCaseDetail as SupportCaseDetailData,
} from "@/lib/contracts/support-cases";
import type { Result } from "@/lib/contracts/types";
import { supportCaseBodies, supportCaseErrorCode } from "./support-case-workflows";

const REVIEWER_ROLES = ["teacher", "therapist", "case_manager", "sped_lead", "school_admin", "district_admin"] as const;

/** Timeline event kinds the case service appends; unknown kinds get the unknown label. */
const EVENT_KIND_KEYS: Record<string, string> = {
  created: "values.eventKinds.created",
  assigned: "values.eventKinds.assigned",
  reassigned: "values.eventKinds.reassigned",
  deadline_set: "values.eventKinds.deadline_set",
  acknowledged: "values.eventKinds.acknowledged",
  action_recorded: "values.eventKinds.action_recorded",
  outcome_recorded: "values.eventKinds.outcome_recorded",
  handoff: "values.eventKinds.handoff",
  escalated: "values.eventKinds.escalated",
  resolved: "values.eventKinds.resolved",
  closed: "values.eventKinds.closed",
  reopened: "values.eventKinds.reopened",
  reviewer_unavailable: "values.eventKinds.reviewer_unavailable",
  safe_policy_applied: "values.eventKinds.safe_policy_applied",
  signal_merged: "values.eventKinds.signal_merged",
};

function errorCodeIsKnown(code: string): boolean {
  return ["NOT_FOUND", "STALE_VERSION", "ILLEGAL_TRANSITION", "CLOSURE_CRITERIA_UNMET", "ASSIGNEE_HAS_NO_ACCESS", "RECEIPT_REQUIRED", "VALIDATION_FAILED", "FORBIDDEN", "UNAUTHENTICATED", "SERVICE_UNREACHABLE"].includes(code);
}

export function SupportCaseDetail({
  caseId,
  actorId,
  role,
}: {
  caseId: string;
  actorId: string;
  role: "school_admin" | "sped_lead";
}) {
  const t = useTranslations("supportCases");
  const ts = useTranslations("admin.schoolConsole");
  const locale = useLocale();
  const formatDate = (iso: string) =>
    new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
  const crumbs = [
    { label: t("title"), href: "/admin/school/support-cases" },
    { label: ts("supportCaseDetail.crumb") },
  ];
  const [detail, setDetail] = useState<SupportCaseDetailData | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const [notice, setNotice] = useState("");
  const inFlight = useRef(false);

  const loadLatest = useCallback(async () => {
    setLoading(true);
    setErrorCode(null);
    const result = await getSupportCase(caseId);
    if (result.status === "success" && result.data) {
      setDetail(result.data);
      setStale(false);
    } else {
      setDetail(null);
      setErrorCode(supportCaseErrorCode(result.error));
    }
    setLoading(false);
  }, [caseId]);

  useEffect(() => {
    void loadLatest();
  }, [loadLatest]);

  const mutate = async (action: () => Promise<Result<unknown>>) => {
    if (inFlight.current || !detail) return;
    inFlight.current = true;
    setBusy(true);
    setErrorCode(null);
    setNotice("");
    try {
      const result = await action();
      if (result.status === "success") {
        await loadLatest();
        setNotice("saved");
      } else {
        const code = supportCaseErrorCode(result.error);
        setErrorCode(code);
        if (code === "STALE_VERSION") setStale(true);
      }
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  if (loading)
    return (
      <div className="flex flex-col gap-4">
        <AdminPageHeader crumbs={crumbs} crumbsLabel={ts("breadcrumb")} title={ts("supportCaseDetail.crumb")} className="mb-0" />
        <p role="status" className="text-sm text-ink-2">{t("loading")}</p>
      </div>
    );
  if (!detail) {
    const code = errorCode ?? "NOT_FOUND";
    const reason = t(`errors.${errorCodeIsKnown(code) ? code : "SERVICE_UNREACHABLE"}`);
    return (
      <div className="flex flex-col gap-4">
        <AdminPageHeader crumbs={crumbs} crumbsLabel={ts("breadcrumb")} title={ts("supportCaseDetail.crumb")} className="mb-0" />
        {code === "FORBIDDEN" || code === "SVC_403" ? (
          <AdminPermissionDeniedPanel title={t("forbidden")} body={reason} backHref="/admin/school/support-cases" backLabel={t("backToQueue")} />
        ) : code === "NOT_FOUND" || code === "SVC_404" ? (
          <AdminEmptyPanel title={t("notFound")} body={reason} action={{ label: t("backToQueue"), href: "/admin/school/support-cases" }} />
        ) : (
          <AdminUnavailablePanel title={t("unavailable")} reason={reason} onRetry={() => void loadLatest()} />
        )}
      </div>
    );
  }

  const c = detail.case;
  const isOwner = c.ownerUserId === actorId;
  const canAdminister = role === "school_admin" || role === "sped_lead";
  const canAssign = SUPPORT_CASE_TRANSITIONS[c.status].includes("assigned");
  const canAcknowledge = isOwner && SUPPORT_CASE_TRANSITIONS[c.status].includes("acknowledged");
  const canRecordAction = isOwner && c.status !== "closed";
  const canHandoff = (isOwner || canAdminister) && SUPPORT_CASE_TRANSITIONS[c.status].includes("assigned");
  const canResolve = (isOwner || canAdminister) && SUPPORT_CASE_TRANSITIONS[c.status].includes("resolved");
  const canClose = (isOwner || canAdminister) && SUPPORT_CASE_TRANSITIONS[c.status].includes("closed");
  const canReopen = (isOwner || canAdminister) && SUPPORT_CASE_TRANSITIONS[c.status].includes("open");
  return (
    <div className="flex flex-col gap-4">
      <AdminPageHeader
        crumbs={crumbs}
        crumbsLabel={ts("breadcrumb")}
        title={t(`values.categories.${c.category}`)}
        lede={<span className="break-all">{t("caseId")}: <span className="font-mono text-sm">{c.id}</span></span>}
        actions={<span className="rounded-sm border border-default bg-ws-panel px-3 py-1 text-sm font-bold text-ink">{t(`values.statuses.${c.status}`)}</span>}
        className="mb-0"
      />
      <section aria-label={ts("supportCaseDetail.summaryLabel")} className={ADMIN_PANEL}>
        <dl className="grid gap-4 text-sm min-[834px]:grid-cols-3">
          <div><dt className="text-xs font-bold text-ink-2">{t("learnerId")}</dt><dd className="mt-1 break-all font-mono text-sm font-bold">{c.learnerId}</dd></div>
          <div><dt className="text-xs font-bold text-ink-2">{t("category")}</dt><dd className="mt-1 font-bold">{t(`values.categories.${c.category}`)}</dd></div>
          <div><dt className="text-xs font-bold text-ink-2">{t("urgency")}</dt><dd className="mt-1 font-bold">{t(`values.urgencies.${c.urgency}`)}</dd></div>
          <div><dt className="text-xs font-bold text-ink-2">{t("owner")}</dt><dd className="mt-1 font-bold">{c.ownerUserId ?? t("unassigned")}</dd></div>
          <div><dt className="text-xs font-bold text-ink-2">{t("version")}</dt><dd className="mt-1 font-bold">{c.version}</dd></div>
          <div><dt className="text-xs font-bold text-ink-2">{t("sla")}</dt><dd className="mt-1 font-bold">{(c.nextActionDueAt ?? c.reviewDeadlineAt) ? formatDate((c.nextActionDueAt ?? c.reviewDeadlineAt)!) : t("noDeadline")}</dd></div>
        </dl>
      </section>

      {(stale || errorCode) && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-400 bg-amber-50 p-4 text-sm text-ink">
          <span>{stale ? t("stale") : t(`errors.${errorCodeIsKnown(errorCode ?? "") ? errorCode : "SERVICE_UNREACHABLE"}`)}</span>
          {stale && <button type="button" onClick={() => void loadLatest()} className={ADMIN_SECONDARY_BUTTON}>{t("reload")}</button>}
        </div>
      )}
      {notice && <p role="status" className="text-sm font-bold text-emerald-800">{t("saved")}</p>}
      {busy && <p role="status" className="text-sm text-ink-2">{t("pending")}</p>}

      <section className={ADMIN_PANEL}>
        <h2 className={ADMIN_PANEL_TITLE}>{t("timeline")}</h2>
        {detail.events.length === 0 ? <p className="mt-3 text-sm text-ink-2">{t("noEvents")}</p> : (
          <ol className="mt-4 space-y-4 border-l-2 border-line pl-4">
            {detail.events.map((event) => (
              <li key={event.id} className="relative text-sm">
                <span className="absolute -left-[1.38rem] top-1 h-2 w-2 rounded-full bg-primary" />
                <p className="font-bold">{t(EVENT_KIND_KEYS[event.kind] ?? "values.eventKinds.unknown")}</p>
                <p className="mt-1 text-xs text-ink-2"><time dateTime={event.createdAt}>{formatDate(event.createdAt)}</time> · {event.actorRole}</p>
                <pre className="mt-2 whitespace-pre-wrap break-words rounded-lg bg-canvas p-3 font-mono text-xs">{JSON.stringify(event.detail, null, 2)}</pre>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section className={ADMIN_PANEL}>
        <h2 className={ADMIN_PANEL_TITLE}>{t("actionsTitle")}</h2>
        <div className="mt-4 space-y-5">
            {canAssign && <AssignForm busy={busy} t={t} onSubmit={(data) => mutate(() => assignSupportCase(c.id, supportCaseBodies.assign(c.version, data.ownerUserId, data.ownerRole)))} />}
            {canAcknowledge && <AcknowledgeForm busy={busy} t={t} onSubmit={(data) => mutate(() => acknowledgeSupportCase(c.id, supportCaseBodies.acknowledge(c.version, data.nextAction, data.dueAt)))} />}
            {canRecordAction && <ActionForm busy={busy} t={t} onSubmit={(data) => mutate(() => recordSupportCaseAction(c.id, supportCaseBodies.recordAction(c.version, data.kind, data.receipt, data.appliedAt, data.outcomeDueAt)))} />}
            {canHandoff && <HandoffForm busy={busy} t={t} onSubmit={(data) => mutate(() => handoffSupportCase(c.id, supportCaseBodies.handoff(c.version, data.toUserId, data.toRole, data.reason)))} />}
            {canResolve && <TerminalForm kind="resolve" busy={busy} t={t} onSubmit={(data) => mutate(() => resolveSupportCase(c.id, supportCaseBodies.terminal(c.version, data.reason, data.evidenceIds)))} />}
            {canClose && <TerminalForm kind="close" busy={busy} t={t} acceptedReasons={c.closureCriteria.acceptedReasons} onSubmit={(data) => mutate(() => closeSupportCase(c.id, supportCaseBodies.terminal(c.version, data.reason, data.evidenceIds, data.extras)))} />}
            {canReopen && <TerminalForm kind="reopen" busy={busy} t={t} onSubmit={(data) => mutate(() => reopenSupportCase(c.id, supportCaseBodies.terminal(c.version, data.reason, data.evidenceIds)))} />}
            {!canAssign && !canAcknowledge && !canRecordAction && !canHandoff && !canResolve && !canClose && !canReopen && <p className="text-sm text-ink-2">{t("noAvailableActions")}</p>}
        </div>
      </section>

      <section className={ADMIN_PANEL}>
        <h2 className={ADMIN_PANEL_TITLE}>{t("actionHistory")}</h2>
        {detail.actions.length === 0 ? <p className="mt-3 text-sm text-ink-2">{t("noActions")}</p> : (
          <ol className="mt-4 space-y-4">
            {detail.actions.map((action) => (
              <li key={action.id} className="rounded-xl border border-line p-4">
                <p className="font-bold">{t(`values.actionKinds.${action.kind}`)}</p>
                <p className="mt-1 text-xs text-ink-2">{t("appliedAt")}: {action.appliedAt}; {t("outcomeDueAt")}: {action.outcomeCheckDueAt}</p>
                <p className="mt-2 text-sm">{t("receipt")}: <code>{JSON.stringify(action.receipt)}</code></p>
                <p className="mt-2 text-sm">{t("outcome")}: {action.outcome ? <code>{JSON.stringify(action.outcome)}</code> : t("notRecorded")}</p>
                {isOwner && !action.outcome && <OutcomeForm action={action} busy={busy} t={t} onSubmit={(data) => mutate(() => recordSupportCaseOutcome(c.id, action.id, supportCaseBodies.outcome(c.version, data.observedAt, data.evidenceIds, data.verdict)))} />}
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}

type TFunction = ReturnType<typeof useTranslations<"supportCases">>;
function Field({ label, name, required = true, type = "text" }: { label: string; name: string; required?: boolean; type?: string }) {
  return <label className="grid gap-1 text-sm font-bold">{label}<input name={name} required={required} type={type} className="min-h-10 rounded-lg border border-line bg-white px-3 text-sm font-normal" /></label>;
}

function FormShell({ title, busy, onSubmit, children }: { title: string; busy: boolean; onSubmit: (event: FormEvent<HTMLFormElement>) => void; children: ReactNode }) {
  const t = useTranslations("supportCases");
  return <form onSubmit={onSubmit} className="space-y-3 border-t border-line pt-4">
    <h3 className="font-bold">{title}</h3>
    {children}
    <button type="submit" disabled={busy} className="min-h-10 rounded-lg bg-primary px-4 text-sm font-extrabold text-white disabled:opacity-60">{busy ? t("pending") : t("submit")}</button>
  </form>;
}

function readForm(event: FormEvent<HTMLFormElement>): Record<string, string> {
  const form = new FormData(event.currentTarget);
  return Object.fromEntries([...form.entries()].map(([key, value]) => [key, String(value)]));
}

function AssignForm({ busy, t, onSubmit }: { busy: boolean; t: TFunction; onSubmit: (data: { ownerUserId: string; ownerRole: string }) => void }) {
  return <FormShell title={t("assign")} busy={busy} onSubmit={(event) => { event.preventDefault(); onSubmit(readForm(event) as { ownerUserId: string; ownerRole: string }); }}>
    <Field label={t("ownerUserId")} name="ownerUserId" />
    <label className="grid gap-1 text-sm font-bold">{t("ownerRole")}<select name="ownerRole" className="min-h-10 rounded-lg border border-line bg-white px-3 text-sm font-normal">{REVIEWER_ROLES.map((value) => <option key={value} value={value}>{t(`values.roles.${value}`)}</option>)}</select></label>
  </FormShell>;
}

function AcknowledgeForm({ busy, t, onSubmit }: { busy: boolean; t: TFunction; onSubmit: (data: { nextAction: string; dueAt: string }) => void }) {
  return <FormShell title={t("acknowledge")} busy={busy} onSubmit={(event) => { event.preventDefault(); const data = readForm(event); onSubmit({ nextAction: data.nextAction, dueAt: data.dueAt }); }}>
    <Field label={t("nextAction")} name="nextAction" />
    <Field label={t("nextActionDueAt")} name="dueAt" type="datetime-local" />
  </FormShell>;
}

function ActionForm({ busy, t, onSubmit }: { busy: boolean; t: TFunction; onSubmit: (data: { kind: string; receipt: { recommendationId?: string; sessionRef?: string; requestId?: string }; appliedAt: string; outcomeDueAt: string }) => void }) {
  return <FormShell title={t("recordAction")} busy={busy} onSubmit={(event) => {
    event.preventDefault();
    const data = readForm(event);
    onSubmit({
      kind: data.kind,
      receipt: {
        ...(data.recommendationId ? { recommendationId: data.recommendationId } : {}),
        ...(data.sessionRef ? { sessionRef: data.sessionRef } : {}),
        ...(data.requestId ? { requestId: data.requestId } : {}),
      },
      appliedAt: data.appliedAt,
      outcomeDueAt: data.outcomeDueAt,
    });
  }}>
    <label className="grid gap-1 text-sm font-bold">{t("actionKind")}<select name="kind" className="min-h-10 rounded-lg border border-line bg-white px-3 text-sm font-normal">{SUPPORT_CASE_ACTION_KINDS.map((kind) => <option key={kind} value={kind}>{t(`values.actionKinds.${kind}`)}</option>)}</select></label>
    <Field label={t("recommendationId")} name="recommendationId" required={false} />
    <Field label={t("sessionRef")} name="sessionRef" required={false} />
    <Field label={t("requestId")} name="requestId" required={false} />
    <Field label={t("appliedAt")} name="appliedAt" type="datetime-local" />
    <Field label={t("outcomeDueAt")} name="outcomeDueAt" type="datetime-local" />
  </FormShell>;
}

function HandoffForm({ busy, t, onSubmit }: { busy: boolean; t: TFunction; onSubmit: (data: { toUserId: string; toRole: string; reason: string }) => void }) {
  return <FormShell title={t("handoff")} busy={busy} onSubmit={(event) => { event.preventDefault(); const data = readForm(event); onSubmit({ toUserId: data.toUserId, toRole: data.toRole, reason: data.reason }); }}>
    <Field label={t("toUserId")} name="toUserId" />
    <label className="grid gap-1 text-sm font-bold">{t("toRole")}<select name="toRole" className="min-h-10 rounded-lg border border-line bg-white px-3 text-sm font-normal">{REVIEWER_ROLES.map((value) => <option key={value} value={value}>{t(`values.roles.${value}`)}</option>)}</select></label>
    <Field label={t("reason")} name="reason" />
  </FormShell>;
}

function TerminalForm({ kind, busy, t, acceptedReasons, onSubmit }: { kind: "resolve" | "close" | "reopen"; busy: boolean; t: TFunction; acceptedReasons?: string[]; onSubmit: (data: { reason: string; evidenceIds: string; extras: { duplicateOf?: string; safeguardingRef?: string } }) => void }) {
  return <FormShell title={t(kind)} busy={busy} onSubmit={(event) => { event.preventDefault(); const data = readForm(event); onSubmit({ reason: data.reason, evidenceIds: data.evidenceIds ?? "", extras: { ...(data.duplicateOf ? { duplicateOf: data.duplicateOf } : {}), ...(data.safeguardingRef ? { safeguardingRef: data.safeguardingRef } : {}) } }); }}>
    {kind === "close" ? (
      <label className="grid gap-1 text-sm font-bold">{t("reason")}<select name="reason" className="min-h-10 rounded-lg border border-line bg-white px-3 text-sm font-normal">{(acceptedReasons?.length ? acceptedReasons : SUPPORT_CASE_CLOSURE_REASONS).map((reason) => <option key={reason} value={reason}>{t(`values.closureReasons.${reason}`)}</option>)}</select></label>
    ) : <Field label={t("reason")} name="reason" />}
    <Field label={t("evidenceIds")} name="evidenceIds" required={false} />
    {kind === "close" && <>
      <Field label={t("duplicateOf")} name="duplicateOf" required={false} />
      <Field label={t("safeguardingRef")} name="safeguardingRef" required={false} />
    </>}
  </FormShell>;
}

function OutcomeForm({ action, busy, t, onSubmit }: { action: SupportCaseAction; busy: boolean; t: TFunction; onSubmit: (data: { observedAt: string; evidenceIds: string; verdict: string }) => void }) {
  return <FormShell title={t("recordOutcome")} busy={busy} onSubmit={(event) => { event.preventDefault(); const data = readForm(event); onSubmit({ observedAt: data.observedAt, evidenceIds: data.evidenceIds ?? "", verdict: data.verdict }); }}>
    <Field label={t("observedAt")} name="observedAt" type="datetime-local" />
    <Field label={t("evidenceIds")} name="evidenceIds" required={false} />
    <label className="grid gap-1 text-sm font-bold">{t("verdict")}<select name="verdict" className="min-h-10 rounded-lg border border-line bg-white px-3 text-sm font-normal">{SUPPORT_CASE_OUTCOME_VERDICTS.map((verdict) => <option key={verdict} value={verdict}>{t(`values.outcomeVerdicts.${verdict}`)}</option>)}</select></label>
    <p className="text-xs text-ink-2">{t("actionId")}: {action.id}</p>
  </FormShell>;
}
