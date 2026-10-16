"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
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

  if (loading) return <main className="mx-auto max-w-5xl px-4 py-8" role="status">{t("loading")}</main>;
  if (errorCode || !detail) {
    const code = errorCode ?? "NOT_FOUND";
    return (
      <main className="mx-auto max-w-5xl px-4 py-8">
        <Link href="/admin/school/support-cases" className="text-sm font-bold text-primary underline-offset-2 hover:underline">{t("backToQueue")}</Link>
        <div role="alert" className="mt-5 rounded-xl border border-amber-300 bg-amber-50 p-5">
          <h1 className="font-extrabold">{code === "FORBIDDEN" || code === "SVC_403" ? t("forbidden") : code === "NOT_FOUND" || code === "SVC_404" ? t("notFound") : t("unavailable")}</h1>
          <p className="mt-2 text-sm">{t(`errors.${errorCodeIsKnown(code) ? code : "SERVICE_UNREACHABLE"}`)}</p>
          <button type="button" onClick={() => void loadLatest()} className="mt-4 rounded-lg border border-line bg-white px-4 py-2 font-bold">{t("reload")}</button>
        </div>
      </main>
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
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <Link href="/admin/school/support-cases" className="text-sm font-bold text-primary underline-offset-2 hover:underline">{t("backToQueue")}</Link>
      <header className="mt-4 rounded-2xl border border-line bg-surface p-5 shadow-sm sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-muted">{t("caseId")}</p>
            <h1 className="mt-1 break-all text-xl font-black text-ink">{c.id}</h1>
          </div>
          <span className="rounded-full bg-canvas px-3 py-1 text-sm font-bold">{t(`values.statuses.${c.status}`)}</span>
        </div>
        <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-3">
          <div><dt className="text-muted">{t("learnerId")}</dt><dd className="mt-1 font-bold">{c.learnerId}</dd></div>
          <div><dt className="text-muted">{t("category")}</dt><dd className="mt-1 font-bold">{t(`values.categories.${c.category}`)}</dd></div>
          <div><dt className="text-muted">{t("urgency")}</dt><dd className="mt-1 font-bold">{t(`values.urgencies.${c.urgency}`)}</dd></div>
          <div><dt className="text-muted">{t("owner")}</dt><dd className="mt-1 font-bold">{c.ownerUserId ?? t("unassigned")}</dd></div>
          <div><dt className="text-muted">{t("version")}</dt><dd className="mt-1 font-bold">{c.version}</dd></div>
          <div><dt className="text-muted">{t("sla")}</dt><dd className="mt-1 font-bold">{c.nextActionDueAt ?? c.reviewDeadlineAt ?? t("noDeadline")}</dd></div>
        </dl>
      </header>

      {(stale || errorCode) && (
        <div role="alert" className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400 bg-amber-50 p-4 text-sm">
          <span>{stale ? t("stale") : t(`errors.${errorCodeIsKnown(errorCode ?? "") ? errorCode : "SERVICE_UNREACHABLE"}`)}</span>
          {stale && <button type="button" onClick={() => void loadLatest()} className="rounded-lg bg-white px-4 py-2 font-bold">{t("reload")}</button>}
        </div>
      )}
      {notice && <p role="status" className="mt-3 text-sm font-bold text-emerald-700">{t("saved")}</p>}
      {busy && <p role="status" className="mt-3 text-sm text-muted">{t("pending")}</p>}

      <section className="mt-6 rounded-2xl border border-line bg-surface p-5 sm:p-7">
        <h2 className="text-lg font-extrabold">{t("timeline")}</h2>
        {detail.events.length === 0 ? <p className="mt-3 text-sm text-muted">{t("noEvents")}</p> : (
          <ol className="mt-4 space-y-4 border-l-2 border-line pl-4">
            {detail.events.map((event) => (
              <li key={event.id} className="relative text-sm">
                <span className="absolute -left-[1.38rem] top-1 h-2 w-2 rounded-full bg-primary" />
                <p className="font-bold">{event.kind}</p>
                <p className="mt-1 text-xs text-muted">{event.createdAt} · {event.actorRole}</p>
                <pre className="mt-2 whitespace-pre-wrap break-words rounded-lg bg-canvas p-3 font-mono text-xs">{JSON.stringify(event.detail, null, 2)}</pre>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section className="mt-6 rounded-2xl border border-line bg-surface p-5 sm:p-7">
        <h2 className="text-lg font-extrabold">{t("actionsTitle")}</h2>
        <div className="mt-4 space-y-5">
            {canAssign && <AssignForm busy={busy} t={t} onSubmit={(data) => mutate(() => assignSupportCase(c.id, supportCaseBodies.assign(c.version, data.ownerUserId, data.ownerRole)))} />}
            {canAcknowledge && <AcknowledgeForm busy={busy} t={t} onSubmit={(data) => mutate(() => acknowledgeSupportCase(c.id, supportCaseBodies.acknowledge(c.version, data.nextAction, data.dueAt)))} />}
            {canRecordAction && <ActionForm busy={busy} t={t} onSubmit={(data) => mutate(() => recordSupportCaseAction(c.id, supportCaseBodies.recordAction(c.version, data.kind, data.receipt, data.appliedAt, data.outcomeDueAt)))} />}
            {canHandoff && <HandoffForm busy={busy} t={t} onSubmit={(data) => mutate(() => handoffSupportCase(c.id, supportCaseBodies.handoff(c.version, data.toUserId, data.toRole, data.reason)))} />}
            {canResolve && <TerminalForm kind="resolve" busy={busy} t={t} onSubmit={(data) => mutate(() => resolveSupportCase(c.id, supportCaseBodies.terminal(c.version, data.reason, data.evidenceIds)))} />}
            {canClose && <TerminalForm kind="close" busy={busy} t={t} acceptedReasons={c.closureCriteria.acceptedReasons} onSubmit={(data) => mutate(() => closeSupportCase(c.id, supportCaseBodies.terminal(c.version, data.reason, data.evidenceIds, data.extras)))} />}
            {canReopen && <TerminalForm kind="reopen" busy={busy} t={t} onSubmit={(data) => mutate(() => reopenSupportCase(c.id, supportCaseBodies.terminal(c.version, data.reason, data.evidenceIds)))} />}
            {!canAssign && !canAcknowledge && !canRecordAction && !canHandoff && !canResolve && !canClose && !canReopen && <p className="text-sm text-muted">{t("noAvailableActions")}</p>}
        </div>
      </section>

      <section className="mt-6 rounded-2xl border border-line bg-surface p-5 sm:p-7">
        <h2 className="text-lg font-extrabold">{t("actionHistory")}</h2>
        {detail.actions.length === 0 ? <p className="mt-3 text-sm text-muted">{t("noActions")}</p> : (
          <ol className="mt-4 space-y-4">
            {detail.actions.map((action) => (
              <li key={action.id} className="rounded-xl border border-line p-4">
                <p className="font-bold">{t(`values.actionKinds.${action.kind}`)}</p>
                <p className="mt-1 text-xs text-muted">{t("appliedAt")}: {action.appliedAt}; {t("outcomeDueAt")}: {action.outcomeCheckDueAt}</p>
                <p className="mt-2 text-sm">{t("receipt")}: <code>{JSON.stringify(action.receipt)}</code></p>
                <p className="mt-2 text-sm">{t("outcome")}: {action.outcome ? <code>{JSON.stringify(action.outcome)}</code> : t("notRecorded")}</p>
                {isOwner && !action.outcome && <OutcomeForm action={action} busy={busy} t={t} onSubmit={(data) => mutate(() => recordSupportCaseOutcome(c.id, action.id, supportCaseBodies.outcome(c.version, data.observedAt, data.evidenceIds, data.verdict)))} />}
              </li>
            ))}
          </ol>
        )}
      </section>
    </main>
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
    <p className="text-xs text-muted">{t("actionId")}: {action.id}</p>
  </FormShell>;
}
