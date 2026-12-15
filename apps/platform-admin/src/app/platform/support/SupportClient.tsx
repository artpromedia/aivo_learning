"use client";

import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ComposeLog, Field, RecordHeader, StatusPill } from "@aivo/admin-ui";
import { Button } from "@/components/primitives";
import { AdminDataGrid, type GridColumn } from "@/components/ui/AdminDataGrid";
import { SOURCE_IDS } from "@/lib/platform-api/source-ids";
import { ReadOnlyPill } from "@/components/ui/StatStrip";
import { Drawer } from "@/components/ui/Drawer";
import { cursorFetcher } from "@/lib/platform-api/grid";
import { addSupportComment, createSupportCase, fetchSupportCase, updateSupportCase } from "@/lib/platform-api";
import { classifyMutation } from "@/lib/platform-api/operator-access";
import type {
  SupportTicketRow,
  SupportTicketDetail,
  SupportStatus,
  SupportPriority,
  Result,
} from "@/lib/platform-api/types";
import { DialogTrap } from "@aivo/overlay-kit";
import { RECORD_PARAM } from "@aivo/admin-contracts/record-links";
import { CaseAge, CaseHistory, CaseTime } from "./CaseHistory";
import "./Support.css";

type Intake = { requesterName?: string | null; requesterEmail?: string | null; caseNumber?: string | null };

function CaseNumber({ value }: { value?: string | null }) {
  const labels = useTranslations("platformB.support.casework");
  return value && /^SUP-\d+$/.test(value) ? <bdi dir="ltr">{value}</bdi> : <>{labels("unavailable")}</>;
}

// Intake prefixes the subject with the help topic's machine key.
function caseSubject(subject: string, channel?: string) {
  return channel === "help_center" ? subject.replace(/^\[[a-z0-9_-]+\] /i, "") : subject;
}

type QueueCase = SupportTicketRow & Intake & { createdAt: string };

function Requester({ requesterName, requesterEmail }: Intake) {
  const labels = useTranslations("platformB.support.casework");
  return requesterName || requesterEmail ? (
    <div className="support-requester">
      {requesterName ? <bdi>{requesterName}</bdi> : null}
      {requesterEmail ? <bdi dir="ltr">{requesterEmail}</bdi> : null}
    </div>
  ) : <>{labels("unavailable")}</>;
}

const STATUSES: SupportStatus[] = ["open", "in_progress", "escalated", "resolved", "closed"];
const EDITABLE_STATUSES: SupportStatus[] = ["open", "in_progress", "escalated"];
const PRIORITIES: SupportPriority[] = ["low", "normal", "high", "urgent"];
const priorityTone = (p: SupportPriority) => (p === "urgent" || p === "high" ? "danger" : "neutral");
const statusTone = (s: SupportStatus) =>
  s === "escalated" ? "danger" : s === "resolved" || s === "closed" ? "ok" : "warn";
const RESOLVED_STATES = new Set<SupportStatus>(["resolved", "closed"]);
const WIRE_STATUSES = new Set<string>(STATUSES);
const WIRE_PRIORITIES = new Set<string>(PRIORITIES);

type Authority = "ok" | "denied" | "case_denied" | "signed_out";
type DetailFailure = "not_found" | "denied" | "signed_out" | "unavailable";

const adaptCase = (wire: unknown): QueueCase => {
  const r = wire as Record<string, unknown>;
  const status = String(r?.status ?? "").toLowerCase();
  const priority = String(r?.priority ?? "normal").toLowerCase();
  return {
    id: String(r?.id ?? ""),
    subject: caseSubject(String(r?.subject ?? ""), String(r?.sourceChannel ?? "")),
    caseNumber: typeof r?.caseNumber === "string" ? r.caseNumber : null,
    requesterName: typeof r?.requesterName === "string" ? r.requesterName.trim() : null,
    requesterEmail: typeof r?.requesterEmail === "string" ? r.requesterEmail.trim() : null,
    tenant: r?.tenantId ? String(r.tenantId) : "—",
    tenantId: r?.tenantId ? String(r.tenantId) : null,
    priority: (WIRE_PRIORITIES.has(priority) ? priority : "normal") as SupportPriority,
    status: (WIRE_STATUSES.has(status) ? status : "open") as SupportStatus,
    assigneeId: r?.assigneeId ? String(r.assigneeId) : null,
    createdAt: String(r?.createdAt ?? ""),
    updatedAt: String(r?.updatedAt ?? r?.createdAt ?? ""),
    version: typeof r?.version === "string" && r.version ? r.version : null,
  };
};

/**
 * The typed refusals of PATCH /api/admin-svc/support/tickets/:id
 * (admin-svc routes/support.ts), read from the response `code`, never from
 * the error text. `changed` means the case is no longer the version the
 * operator acted on: the drawer re-reads it so the operator sees what is
 * there now.
 */
type PatchRefusal =
  | "resolution_required"
  | "invalid_resolution"
  | "invalid_assignee"
  | "assignee_not_eligible"
  | "changed"
  | "not_found";

function patchRefusal(result: Result<unknown>): PatchRefusal | null {
  if (result.status !== "error") return null;
  const status = result.httpStatus;
  if (status !== 400 && status !== 404 && status !== 409) return null;
  switch (result.code) {
    case "resolution_required":
    case "invalid_resolution":
    case "invalid_assignee":
    case "assignee_not_eligible":
      return status === 400 ? result.code : null;
    // invalid_version: the version the drawer sent could not be used, so it
    // re-reads the case exactly as for a stale one.
    case "ticket_changed":
    case "invalid_version":
      return "changed";
    case "ticket_not_found":
    case "support_case_not_found":
      return status === 404 ? "not_found" : null;
    default:
      return null;
  }
}

function resultError(
  result: Result<unknown>,
  setAuthority: (state: Authority) => void,
  messages: { denied: string; signedOut: string; failed: string; unknown: string },
): string {
  const classification = classifyMutation(result);
  if (classification === "denied") {
    setAuthority("denied");
    return messages.denied;
  }
  if (classification === "session_expired") {
    setAuthority("signed_out");
    return messages.signedOut;
  }
  if (result.status === "error") return messages.failed;
  return messages.unknown;
}

export function SupportClient({
  canManage,
  canRequestView = false,
  selfId,
  initialCaseId = null,
}: {
  canManage: boolean;
  canRequestView?: boolean;
  selfId: string;
  initialCaseId?: string | null;
}) {
  const t = useTranslations("platformB.support");
  const labels = useTranslations("platformB.support.casework");
  const router = useRouter();
  const [authority, setAuthority] = useState<Authority>("ok");
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState<string | null>(initialCaseId);
  const [selection, setSelection] = useState<QueueCase | null>(null);
  const [reload, setReload] = useState(0);
  const effectiveManage = canManage && authority === "ok";
  const messages = {
    denied: t("errors.denied"),
    signedOut: t("errors.signedOut"),
    failed: t("errors.mutationFailed"),
    unknown: t("errors.unknownOutcome"),
  };
  const statusLabels: Record<SupportStatus, string> = {
    open: t("statuses.open"),
    in_progress: t("statuses.inProgress"),
    escalated: t("statuses.escalated"),
    resolved: t("statuses.resolved"),
    closed: t("statuses.closed"),
  };
  const priorityLabels: Record<SupportPriority, string> = {
    low: t("priorities.low"),
    normal: t("priorities.normal"),
    high: t("priorities.high"),
    urgent: t("priorities.urgent"),
  };

  const changeAuthority = useCallback((state: Authority) => {
    setAuthority(state);
    if (state !== "ok") {
      setCreating(false);
      setSelection(null);
      setOpenId(null);
    }
  }, []);

  const closeCase = useCallback(() => {
    setOpenId(null);
    setSelection(null);
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (!params.has(RECORD_PARAM)) return;
    params.delete(RECORD_PARAM);
    const qs = params.toString();
    window.history.replaceState(window.history.state, "", `${window.location.pathname}${qs ? `?${qs}` : ""}`);
  }, []);

  const fetcher = useMemo(() => {
    const fetchPage = cursorFetcher("admin/api/admin-svc/support/tickets", adaptCase);
    return async (...args: Parameters<typeof fetchPage>) => {
      try {
        const page = await fetchPage(...args);
        setSelection((selected) => {
          const target = selected?.id ?? initialCaseId;
          return page.rows.find((row) => row.id === target) ?? selected;
        });
        return page;
      } catch (error) {
        const message = error instanceof Error ? error.message : "";
        if (message === "HTTP_403") changeAuthority("denied");
        if (message === "HTTP_401") changeAuthority("signed_out");
        throw error;
      }
    };
  }, [changeAuthority, initialCaseId]);

  const mutated = useCallback((record?: SupportTicketRow) => {
    if (record) setSelection(adaptCase(record));
    setReload((n) => n + 1);
    router.refresh();
  }, [router]);

  if (authority === "denied" || authority === "case_denied") {
    return (
      <p role="alert" className="support-alert">
        {authority === "case_denied" ? labels("denied") : t("errors.denied")}
      </p>
    );
  }
  if (authority === "signed_out") {
    return (
      <p role="alert" className="support-alert">
        {t("errors.sessionEnded")} <Link href="/login" className="underline">{t("errors.signInAgain")}</Link>
      </p>
    );
  }

  // The list supports subject search and status tabs, ordered newest first.
  // Use the service-issued case number. IDs are for navigation only.
  const columns: GridColumn<QueueCase>[] = [
    { key: "subject", label: t("columns.subject"), cardRole: "title", cell: (r) => <strong><bdi>{r.subject}</bdi></strong> },
    { key: "caseNumber", label: labels("number"), cell: (r) => <CaseNumber value={r.caseNumber} /> },
    { key: "status", label: t("columns.status"), cardRole: "badge", cell: (r) => (
      <StatusPill tone={statusTone(r.status)} label={statusLabels[r.status]} />
    ) },
    { key: "priority", label: t("columns.priority"), cardRole: "badge", cell: (r) => (
      <StatusPill tone={priorityTone(r.priority)} label={priorityLabels[r.priority]} />
    ) },
    { key: "createdAt", label: labels("age"), cell: (r) => <CaseAge opened={r.createdAt} /> },
    { key: "assignee", label: t("drawer.assignee"), cell: (r) => (
      !r.assigneeId ? labels("unassigned") : r.assigneeId === selfId ? labels("you") : labels("assigned")
    ) },
    { key: "updatedAt", label: t("columns.updated"), cell: (r) => <CaseTime value={r.updatedAt} /> },
  ];

  return (
    <div className="support-work">
      {effectiveManage && (
        <div className="support-toolbar">
          <Button onClick={() => setCreating(true)}>{t("actions.newCase")}</Button>
        </div>
      )}

      <AdminDataGrid
        sourceId={SOURCE_IDS.supportTickets}
        heading={t("gridHeading")}
        columns={columns}
        fetcher={fetcher}
        rowName={(r) => r.caseNumber && /^SUP-\d+$/.test(r.caseNumber) ? `${r.caseNumber} · ${r.subject}` : r.subject}
        canManage={effectiveManage}
        onRowClick={(r) => { setSelection(r); setOpenId(r.id); }}
        tabs={[
          { key: "Open", label: t("tabs.open") },
          { key: "In progress", label: t("tabs.inProgress") },
          { key: "Escalated", label: t("tabs.escalated") },
          { key: "Resolved", label: t("tabs.resolved") },
        ]}
        emptyTitle={t("empty.title")}
        emptyBody={t("empty.body")}
        reloadKey={reload}
      />

      <section className="support-panel">
        <h2>{labels("inbox")}</h2>
        <p className="support-muted">{labels("handoffUnavailable")}</p>
      </section>

      {creating && effectiveManage ? (
        <NewCaseDialog
          onClose={() => setCreating(false)}
          setAuthority={changeAuthority}
          messages={messages}
          onCreated={(record) => {
            setCreating(false);
            mutated(record);
            setOpenId(record.id);
          }}
        />
      ) : null}

      {openId ? (
        <CaseDrawer
          key={openId}
          id={openId}
          selection={selection}
          canRequestView={effectiveManage && canRequestView}
          canManage={effectiveManage}
          selfId={selfId}
          setAuthority={changeAuthority}
          messages={messages}
          onClose={closeCase}
          onChanged={mutated}
        />
      ) : null}
    </div>
  );
}

function NewCaseDialog({
  onClose,
  onCreated,
  setAuthority,
  messages,
}: {
  onClose: () => void;
  onCreated: (record: SupportTicketRow) => void;
  setAuthority: (state: Authority) => void;
  messages: { denied: string; signedOut: string; failed: string; unknown: string };
}) {
  const t = useTranslations("platformB.support");
  const common = useTranslations("platformB.common");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [priority, setPriority] = useState<SupportPriority>("normal");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const priorityLabels: Record<SupportPriority, string> = {
    low: t("priorities.low"),
    normal: t("priorities.normal"),
    high: t("priorities.high"),
    urgent: t("priorities.urgent"),
  };

  const submit = () => {
    setError(null);
    if (!subject.trim()) {
      setError(t("dialog.errors.subjectRequired"));
      return;
    }
    startTransition(async () => {
      const res = await createSupportCase({
        subject: subject.trim(),
        body: body.trim() || undefined,
        tenantId: null,
        userId: null,
        priority,
      });
      if (res.status === "success") onCreated(res.data.ticket);
      else setError(resultError(res, setAuthority, messages));
    });
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-slate-900/45 backdrop-blur-[2px]" onClick={onClose} />
      <div role="dialog" aria-modal="true" aria-labelledby="support-create-title" className="support-panel support-create">
        <DialogTrap onClose={onClose} />
        <h2 id="support-create-title">{t("dialog.title")}</h2>
        <p>{t("dialog.description")}</p>
        <Field htmlFor="support-subject" label={t("dialog.subject")}>
          <input id="support-subject" value={subject} disabled={pending} onChange={(e) => setSubject(e.target.value)}
            placeholder={t("dialog.subjectPlaceholder")} autoFocus />
        </Field>
        <Field htmlFor="support-body" label={t("dialog.descriptionLabel")}>
          <textarea id="support-body" rows={4} value={body} disabled={pending}
            onChange={(e) => setBody(e.target.value)} placeholder={t("dialog.descriptionPlaceholder")} />
        </Field>
        <Field htmlFor="support-priority" label={t("columns.priority")}>
          <select id="support-priority" value={priority} disabled={pending}
            onChange={(e) => setPriority(e.target.value as SupportPriority)}>
            {PRIORITIES.map((p) => <option key={p} value={p}>{priorityLabels[p]}</option>)}
          </select>
        </Field>
        <p className="support-muted">{t("casework.lookupUnavailable")} {t("casework.lookupHint")}</p>
        {error ? <p role="alert" className="support-alert">{error}</p> : null}
        <div className="support-actions">
          <Button variant="ghost" onClick={onClose} disabled={pending}>{common("cancel")}</Button>
          <Button onClick={submit} disabled={pending || !subject.trim()}>{pending ? t("dialog.creating") : t("dialog.create")}</Button>
        </div>
      </div>
    </div>
  );
}

function CaseDrawer({
  id,
  selection,
  canManage,
  canRequestView = false,
  selfId,
  setAuthority,
  messages,
  onClose,
  onChanged,
}: {
  id: string;
  selection: QueueCase | null;
  canManage: boolean;
  canRequestView?: boolean;
  selfId: string;
  setAuthority: (state: Authority) => void;
  messages: { denied: string; signedOut: string; failed: string; unknown: string };
  onClose: () => void;
  onChanged: (record?: SupportTicketRow) => void;
}) {
  const t = useTranslations("platformB.support");
  const common = useTranslations("platformB.common");
  const labels = useTranslations("platformB.support.casework");
  const [detail, setDetail] = useState<(SupportTicketDetail & Intake) | null | "loading" | "error">("loading");
  const [detailFailure, setDetailFailure] = useState<DetailFailure | null>(null);
  const [comment, setComment] = useState("");
  const [commentUncertain, setCommentUncertain] = useState(false);
  const [resolution, setResolution] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [pending, startTransition] = useTransition();
  const statusLabels: Record<SupportStatus, string> = {
    open: t("statuses.open"),
    in_progress: t("statuses.inProgress"),
    escalated: t("statuses.escalated"),
    resolved: t("statuses.resolved"),
    closed: t("statuses.closed"),
  };
  const priorityLabels: Record<SupportPriority, string> = {
    low: t("priorities.low"),
    normal: t("priorities.normal"),
    high: t("priorities.high"),
    urgent: t("priorities.urgent"),
  };

  const load = useCallback((options: { clearUncertain?: boolean; keepDraft?: boolean } = {}) => {
    setDetail("loading");
    setDetailFailure(null);
    startTransition(async () => {
      const res = await fetchSupportCase(id);
      if (res.status === "success" && res.data && res.data.id === id) {
        const stored = res.data.resolution ?? "";
        setDetail(res.data);
        // After a refused write the operator's unsaved note is kept, so a
        // re-read never throws away what they typed.
        setResolution((draft) => (options.keepDraft && draft.trim() ? draft : stored));
        if (options.clearUncertain) {
          setCommentUncertain(false);
          setError(null);
        }
      } else if (res.status === "empty" || (res.status === "success" && !res.data)) {
        setDetail(null);
        setDetailFailure("not_found");
      } else {
        const err = res.status === "error" ? res.httpStatus ? `HTTP_${res.httpStatus}` : res.error : "";
        const failure: DetailFailure = err === "HTTP_404"
          ? "not_found"
          : err === "HTTP_403"
            ? "denied"
            : err === "HTTP_401" || err === "SESSION_EXPIRED"
              ? "signed_out"
              : "unavailable";
        setDetail("error");
        setDetailFailure(failure);
        if (failure === "denied") setAuthority("case_denied");
        if (failure === "signed_out") setAuthority("signed_out");
      }
    });
  }, [id, setAuthority]);

  useEffect(() => {
    load();
  }, [load]);

  const refusalMessage = (refusal: PatchRefusal): string => {
    switch (refusal) {
      case "resolution_required":
        return t("errors.resolutionRequired");
      case "invalid_resolution":
        return t("errors.invalidResolution");
      case "invalid_assignee":
        return t("errors.invalidAssignee");
      case "assignee_not_eligible":
        return t("errors.assigneeNotEligible");
      case "changed":
        return t("errors.ticketChanged");
      case "not_found":
        return t("errors.notFound");
    }
  };

  const patch = (input: Parameters<typeof updateSupportCase>[1], successMessage?: string) => {
    setError(null);
    setAnnouncement("");
    // The version the operator is looking at: admin-svc refuses the write
    // with 409 ticket_changed if the case has moved on since.
    const seen = detail && typeof detail === "object" ? detail.version : null;
    startTransition(async () => {
      const res = await updateSupportCase(id, seen ? { ...input, expectedVersion: seen } : input);
      if (res.status === "success") {
        if (successMessage) setAnnouncement(successMessage);
        onChanged(res.data?.ticket);
        load();
        return;
      }
      const refusal = patchRefusal(res);
      if (refusal === null) {
        setError(resultError(res, setAuthority, messages));
        return;
      }
      setError(refusalMessage(refusal));
      if (refusal === "not_found") {
        setDetail(null);
        setDetailFailure("not_found");
        onChanged();
      } else if (refusal === "changed") {
        // Show the case as it is now (the queue row too), keeping the draft.
        onChanged();
        load({ keepDraft: true });
      }
    });
  };

  const postComment = () => {
    if (!comment.trim() || commentUncertain) return;
    setError(null);
    startTransition(async () => {
      const res = await addSupportComment(id, comment.trim());
      if (res.status === "success") {
        setComment("");
        onChanged();
        load();
      } else {
        const classification = classifyMutation(res);
        if (classification === "uncertain") {
          setCommentUncertain(true);
          setError(t("errors.commentUncertain"));
        } else setError(resultError(res, setAuthority, messages));
      }
    });
  };

  const ticket = detail && typeof detail === "object" ? detail : null;
  // The list includes intake details. Only use the selected row when the
  // authorized detail confirms the exact same case and version. Never infer
  // identity from a free-text message or use an account ID as a display name.
  const matched = ticket?.version && selection?.id === ticket.id && selection.version === ticket.version
    ? selection : null;
  const requester = ticket?.requesterName || ticket?.requesterEmail ? ticket : matched;
  const caseNumber = ticket?.caseNumber ?? matched?.caseNumber;
  const fromHelpCenter = ticket?.comments.some((entry) =>
    entry.kind === "event" && entry.body.startsWith("Case received via help_center"),
  );
  const title = ticket ? caseSubject(ticket.subject, fromHelpCenter ? "help_center" : undefined) : t("drawer.title");
  const assignee = !ticket?.assigneeId ? "unassigned" : ticket.assigneeId === selfId ? "you" : "assigned";
  const resolutionHint = resolution.trim() ? undefined : "support-resolution-hint";

  return (
    <Drawer open onClose={onClose} width={1080} label={title}>
      <div className="support-record">
        <RecordHeader
          title={title}
          eyebrow={ticket ? <span><span>{labels("number")}</span> · <CaseNumber value={caseNumber} /></span> : null}
          meta={ticket ? (
            <>
              <StatusPill tone={statusTone(ticket.status)} label={statusLabels[ticket.status]} />
              <StatusPill tone={priorityTone(ticket.priority)} label={priorityLabels[ticket.priority]} />
              {!canManage && <ReadOnlyPill />}
            </>
          ) : null}
          actions={<Button variant="ghost" aria-label={common("drawer.close")} onClick={onClose}>{common("drawer.close")}</Button>}
        />
        {detail === "loading" && <p role="status">{common("loading")}</p>}
        {detailFailure === "not_found" && <p role="alert" className="support-alert">{t("errors.notFound")}</p>}
        {detailFailure === "unavailable" && (
          <div role="alert" className="support-alert">
            <p>{t("errors.unavailable")}</p>
            <Button variant="ghost" onClick={() => load()}>{common("retry")}</Button>
          </div>
        )}
        {ticket && error && (
          <div className="support-alert">
            <p role="alert">{error}</p>
            {commentUncertain && (
              <Button variant="ghost" disabled={pending} onClick={() => load({ clearUncertain: true })}>
                {t("drawer.reloadActivity")}
              </Button>
            )}
          </div>
        )}
        <p aria-live="polite" className="sr-only">{announcement}</p>
        {ticket && (
          <div className="support-columns">
            <div className="support-stack">
              <CaseHistory fromHelpCenter={fromHelpCenter} ticket={ticket} statusLabels={statusLabels} priorityLabels={priorityLabels} />
              {canManage && (
                <>
                  <ComposeLog
                    mode="note"
                    title={labels("internal")}
                    description={<p id="support-note-hint">{labels("privateHint")}</p>}
                    actions={
                      <Button onClick={postComment} disabled={pending || !comment.trim() || commentUncertain}>
                        {t("drawer.postComment")}
                      </Button>
                    }
                  >
                    <Field htmlFor="support-note" label={t("drawer.comment")}>
                      <textarea id="support-note" rows={3} value={comment} disabled={pending}
                        aria-describedby="support-note-hint" onChange={(event) => setComment(event.target.value)}
                        placeholder={t("drawer.commentPlaceholder")} />
                    </Field>
                  </ComposeLog>
                  <section className="support-panel">
                    <h3>{labels("reply")}</h3>
                    <p className="support-muted">{labels("replyUnavailable")}</p>
                  </section>
                </>
              )}
              <section className="support-panel">
                <h3>{labels("handoffs")}</h3>
                <p className="support-muted">{labels("handoffUnavailable")}</p>
              </section>
            </div>
            <aside className="support-stack" aria-label={labels("caseInfo")}>
              <section className="support-panel">
                <h3>{labels("caseInfo")}</h3>
                <dl className="support-facts">
                  <div><dt>{labels("requester")}</dt><dd><Requester {...requester} /></dd></div>
                  <div><dt>{t("columns.tenant")}</dt><dd>{ticket.tenantId ? labels("unavailable") : labels("notLinked")}</dd></div>
                  <div><dt>{t("drawer.assignee")}</dt><dd>{labels(assignee)}</dd></div>
                  <div><dt>{labels("opened")}</dt><dd><CaseTime value={ticket.createdAt} /></dd></div>
                  <div><dt>{t("columns.updated")}</dt><dd><CaseTime value={ticket.updatedAt} /></dd></div>
                  {ticket.resolution && (
                    <div><dt>{labels("resolution")}</dt><dd><bdi>{ticket.resolution}</bdi></dd></div>
                  )}
                </dl>
              </section>
              {canManage && (
                <section className="support-panel">
                  <h3>{labels("caseActions")}</h3>
                  <fieldset className="support-assignment" aria-describedby="support-assignee-hint">
                    <legend>{t("drawer.assignee")}</legend>
                    <div className="support-actions">
                      <Button variant="ghost" disabled={pending || assignee === "you" || !selfId}
                        onClick={() => patch({ assigneeId: selfId })}>
                        {t("drawer.assignToMe")}
                      </Button>
                      <Button variant="ghost" disabled={pending || assignee === "unassigned"}
                        onClick={() => patch({ assigneeId: null })}>
                        {t("drawer.unassign")}
                      </Button>
                    </div>
                    <p id="support-assignee-hint" className="support-muted">{labels("directory")}</p>
                  </fieldset>
                  <Field htmlFor="support-status" label={t("columns.status")}>
                    <select id="support-status" value={ticket.status} disabled={pending}
                      onChange={(event) => patch({ status: event.target.value as SupportStatus })}>
                      {RESOLVED_STATES.has(ticket.status) && (
                        <option value={ticket.status} disabled>{statusLabels[ticket.status]}</option>
                      )}
                      {EDITABLE_STATUSES.map((status) => <option key={status} value={status}>{statusLabels[status]}</option>)}
                    </select>
                  </Field>
                  <Field htmlFor="support-case-priority" label={t("columns.priority")}>
                    <select id="support-case-priority" value={ticket.priority} disabled={pending}
                      onChange={(event) => patch({ priority: event.target.value as SupportPriority })}>
                      {PRIORITIES.map((priority) => <option key={priority} value={priority}>{priorityLabels[priority]}</option>)}
                    </select>
                  </Field>
                  <Field htmlFor="support-resolution" label={t("drawer.resolutionNote")}
                    hint={resolutionHint ? t("drawer.resolutionHint") : undefined}>
                    <textarea id="support-resolution" rows={3} value={resolution} disabled={pending}
                      onChange={(event) => setResolution(event.target.value)}
                      placeholder={t("drawer.resolutionPlaceholder")} aria-describedby={resolutionHint} />
                  </Field>
                  <div className="support-actions">
                    <Button disabled={pending || !resolution.trim()} aria-describedby={resolutionHint}
                      onClick={() => patch({ status: "resolved", resolution: resolution.trim() }, t("announcements.resolved"))}>
                      {t("drawer.resolve")}
                    </Button>
                    <Button variant="ghost" disabled={pending || !resolution.trim()} aria-describedby={resolutionHint}
                      onClick={() => patch({ status: "closed", resolution: resolution.trim() }, t("announcements.closed"))}>
                      {t("drawer.close")}
                    </Button>
                  </div>
                </section>
              )}
              <section className="support-panel">
                <h3>{labels("lookup")}</h3>
                <p className="support-muted">{labels("lookupUnavailable")}</p>
              </section>
              {canManage && canRequestView && (
                <section className="support-panel">
                  <h3>{labels("supportView")}</h3>
                  <p className="support-muted">{labels("consentUnavailable")}</p>
                </section>
              )}
            </aside>
          </div>
        )}
      </div>
    </Drawer>
  );
}
