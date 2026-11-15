"use client";

import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Badge, Button } from "@/components/primitives";
import { AdminDataGrid, type GridColumn } from "@/components/ui/AdminDataGrid";
import { SOURCE_IDS } from "@/lib/platform-api/source-ids";
import { Drawer, DrawerHeader } from "@/components/ui/Drawer";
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

const FIELD =
  "mt-1 w-full rounded-xl border border-plane-200 px-3.5 py-2.5 text-sm text-ink outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action";

const STATUSES: SupportStatus[] = ["open", "in_progress", "escalated", "resolved", "closed"];
const EDITABLE_STATUSES: SupportStatus[] = ["open", "in_progress", "escalated"];
const PRIORITIES: SupportPriority[] = ["low", "normal", "high", "urgent"];
const priorityTone = (p: SupportPriority) => (p === "urgent" || p === "high" ? "danger" : "neutral");
const statusTone = (s: SupportStatus) =>
  s === "escalated" ? "danger" : s === "resolved" || s === "closed" ? "ok" : "warn";
const RESOLVED_STATES = new Set<SupportStatus>(["resolved", "closed"]);
const WIRE_STATUSES = new Set<string>(STATUSES);
const WIRE_PRIORITIES = new Set<string>(PRIORITIES);

type Authority = "ok" | "denied" | "signed_out";
type DetailFailure = "not_found" | "denied" | "signed_out" | "unavailable";

const adaptCase = (wire: unknown): SupportTicketRow => {
  const r = wire as Record<string, unknown>;
  const status = String(r?.status ?? "").toLowerCase();
  const priority = String(r?.priority ?? "normal").toLowerCase();
  return {
    id: String(r?.id ?? ""),
    subject: String(r?.subject ?? ""),
    tenant: r?.tenantId ? String(r.tenantId) : "—",
    tenantId: r?.tenantId ? String(r.tenantId) : null,
    priority: (WIRE_PRIORITIES.has(priority) ? priority : "normal") as SupportPriority,
    status: (WIRE_STATUSES.has(status) ? status : "open") as SupportStatus,
    assigneeId: r?.assigneeId ? String(r.assigneeId) : null,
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
  selfId,
  initialCaseId = null,
}: {
  canManage: boolean;
  selfId: string;
  initialCaseId?: string | null;
}) {
  const t = useTranslations("platformB.support");
  const common = useTranslations("platformB.common");
  const router = useRouter();
  const [authority, setAuthority] = useState<Authority>("ok");
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState<string | null>(initialCaseId);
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
    if (state !== "ok") setCreating(false);
  }, []);

  const closeCase = useCallback(() => {
    setOpenId(null);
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
        return await fetchPage(...args);
      } catch (error) {
        const message = error instanceof Error ? error.message : "";
        if (message === "HTTP_403") changeAuthority("denied");
        if (message === "HTTP_401") changeAuthority("signed_out");
        throw error;
      }
    };
  }, [changeAuthority]);

  const mutated = useCallback(() => {
    setReload((n) => n + 1);
    router.refresh();
  }, [router]);

  const columns: GridColumn<SupportTicketRow>[] = [
    { key: "id", label: t("columns.ticket"), sortable: true, cell: (r) => <code className="text-xs text-slate-600">{r.id.slice(0, 8)}</code> },
    { key: "subject", label: t("columns.subject"), sortable: true, cardRole: "title", cell: (r) => <span className="font-bold text-ink">{r.subject}</span> },
    { key: "tenant", label: t("columns.tenant"), sortable: true, cell: (r) => <span className="text-slate-700">{r.tenant}</span> },
    { key: "priority", label: t("columns.priority"), sortable: true, cardRole: "badge", cell: (r) => <Badge tone={priorityTone(r.priority)}>{priorityLabels[r.priority]}</Badge> },
    { key: "status", label: t("columns.status"), sortable: true, cardRole: "badge", cell: (r) => <Badge tone={statusTone(r.status)}>{statusLabels[r.status]}</Badge> },
    { key: "updatedAt", label: t("columns.updated"), sortable: true, cell: (r) => <span className="text-slate-500">{r.updatedAt.slice(0, 10)}</span> },
  ];

  return (
    <>
      {authority === "denied" ? (
        <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
          {t("errors.denied")}
        </p>
      ) : authority === "signed_out" ? (
        <p role="alert" className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800">
          {t("errors.sessionEnded")} <Link href="/login" className="underline">{t("errors.signInAgain")}</Link>
        </p>
      ) : null}

      {effectiveManage ? (
        <div className="mb-3 flex justify-end">
          <Button onClick={() => setCreating(true)}>{t("actions.newCase")}</Button>
        </div>
      ) : null}

      <AdminDataGrid
        sourceId={SOURCE_IDS.supportTickets}
        heading={t("gridHeading")}
        columns={columns}
        fetcher={fetcher}
        rowName={(r) => r.subject}
        canManage={effectiveManage}
        onRowClick={(r) => setOpenId(r.id)}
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

      {creating && effectiveManage ? (
        <NewCaseDialog
          onClose={() => setCreating(false)}
          setAuthority={changeAuthority}
          messages={messages}
          onCreated={(id) => {
            setCreating(false);
            mutated();
            setOpenId(id);
          }}
        />
      ) : null}

      {openId ? (
        <CaseDrawer
          id={openId}
          canManage={effectiveManage}
          selfId={selfId}
          setAuthority={changeAuthority}
          messages={messages}
          onClose={closeCase}
          onChanged={mutated}
        />
      ) : null}
    </>
  );
}

function NewCaseDialog({
  onClose,
  onCreated,
  setAuthority,
  messages,
}: {
  onClose: () => void;
  onCreated: (id: string) => void;
  setAuthority: (state: Authority) => void;
  messages: { denied: string; signedOut: string; failed: string; unknown: string };
}) {
  const t = useTranslations("platformB.support");
  const common = useTranslations("platformB.common");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [tenantId, setTenantId] = useState("");
  const [userId, setUserId] = useState("");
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
        tenantId: tenantId.trim() || null,
        userId: userId.trim() || null,
        priority,
      });
      if (res.status === "success") onCreated(res.data.ticket.id);
      else setError(resultError(res, setAuthority, messages));
    });
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-slate-900/45 backdrop-blur-[2px]" onClick={onClose} />
      <div role="dialog" aria-modal="true" aria-label={t("dialog.title")} className="relative z-[1] w-full max-w-[520px] rounded-xl bg-white p-6 shadow-2xl">
        <DialogTrap onClose={onClose} />
        <h2 className="font-heading text-lg font-bold text-ink">{t("dialog.title")}</h2>
        <p className="mt-0.5 text-sm text-slate-500">{t("dialog.description")}</p>

        <label className="mt-4 block text-sm font-semibold text-slate-700">
          {t("dialog.subject")}
          <input className={FIELD} value={subject} onChange={(e) => setSubject(e.target.value)} placeholder={t("dialog.subjectPlaceholder")} autoFocus />
        </label>
        <label className="mt-3 block text-sm font-semibold text-slate-700">
          {t("dialog.descriptionLabel")}
          <textarea className={FIELD} rows={4} value={body} onChange={(e) => setBody(e.target.value)} placeholder={t("dialog.descriptionPlaceholder")} />
        </label>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <label className="block text-sm font-semibold text-slate-700">
            {t("columns.priority")}
            <select className={FIELD} value={priority} onChange={(e) => setPriority(e.target.value as SupportPriority)}>
              {PRIORITIES.map((p) => <option key={p} value={p}>{priorityLabels[p]}</option>)}
            </select>
          </label>
          <label className="block text-sm font-semibold text-slate-700">
            {t("dialog.tenantId")} <span className="font-normal text-slate-500">{t("dialog.optional")}</span>
            <input className={FIELD} value={tenantId} onChange={(e) => setTenantId(e.target.value)} placeholder={t("dialog.tenantPlaceholder")} />
          </label>
        </div>
        <label className="mt-3 block text-sm font-semibold text-slate-700">
          {t("dialog.userId")} <span className="font-normal text-slate-500">{t("dialog.optional")}</span>
          <input className={FIELD} value={userId} onChange={(e) => setUserId(e.target.value)} placeholder={t("dialog.userPlaceholder")} />
        </label>
        {error ? <p role="alert" className="mt-3 text-sm font-semibold text-red-700">{error}</p> : null}
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={pending}>{common("cancel")}</Button>
          <Button onClick={submit} disabled={pending || !subject.trim()}>{pending ? t("dialog.creating") : t("dialog.create")}</Button>
        </div>
      </div>
    </div>
  );
}

function CaseDrawer({
  id,
  canManage,
  selfId,
  setAuthority,
  messages,
  onClose,
  onChanged,
}: {
  id: string;
  canManage: boolean;
  selfId: string;
  setAuthority: (state: Authority) => void;
  messages: { denied: string; signedOut: string; failed: string; unknown: string };
  onClose: () => void;
  onChanged: () => void;
}) {
  const t = useTranslations("platformB.support");
  const common = useTranslations("platformB.common");
  const [detail, setDetail] = useState<SupportTicketDetail | null | "loading" | "error">("loading");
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
      if (res.status === "success" && res.data) {
        const stored = res.data.resolution ?? "";
        setDetail(res.data);
        // After a refused write the operator's unsaved note is kept, so a
        // re-read never throws away what they typed.
        setResolution((draft) => (options.keepDraft && draft.trim() ? draft : stored));
        if (options.clearUncertain) setCommentUncertain(false);
      } else if (res.status === "empty") {
        setDetail(null);
        setDetailFailure("not_found");
      } else {
        const err = res.status === "error" ? res.error : "";
        const failure: DetailFailure = err === "HTTP_404"
          ? "not_found"
          : err === "HTTP_403"
            ? "denied"
            : err === "HTTP_401" || err === "SESSION_EXPIRED"
              ? "signed_out"
              : "unavailable";
        setDetail("error");
        setDetailFailure(failure);
        if (failure === "denied") setAuthority("denied");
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
        onChanged();
        load();
        return;
      }
      const refusal = patchRefusal(res);
      if (refusal === null) {
        setError(resultError(res, setAuthority, messages));
        return;
      }
      setError(refusalMessage(refusal));
      if (refusal === "changed") {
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
  const resolutionHint = t("drawer.resolutionHint");

  return (
    <Drawer open onClose={onClose} width={620}>
      <DrawerHeader onClose={onClose}>
        <p className="text-xs font-semibold text-slate-500">{t("drawer.caseId", { id: id.slice(0, 8) })}</p>
        <h2 className="mt-0.5 font-heading text-lg font-bold text-ink">{ticket ? ticket.subject : t("drawer.title")}</h2>
      </DrawerHeader>

      <div className="px-[22px] py-5">
        {detail === "loading" ? <p className="text-sm text-slate-500">{common("loading")}</p> : null}
        {detail === "error" && detailFailure === "not_found" ? <p role="alert" className="text-sm font-semibold text-red-700">{t("errors.notFound")}</p> : null}
        {detail === "error" && detailFailure === "denied" ? <p role="alert" className="text-sm font-semibold text-red-700">{t("errors.denied")}</p> : null}
        {detail === "error" && detailFailure === "signed_out" ? <p role="alert" className="text-sm font-semibold text-red-700">{t("errors.sessionEnded")} {t("errors.signInAgain")}</p> : null}
        {detail === "error" && detailFailure === "unavailable" ? (
          <div role="alert" className="text-sm font-semibold text-red-700">
            <p>{t("errors.unavailable")}</p>
            <Button className="mt-2" variant="ghost" onClick={() => load()}>{common("retry")}</Button>
          </div>
        ) : null}
        {detail === null ? <p role="alert" className="text-sm font-semibold text-red-700">{t("errors.notFound")}</p> : null}

        {ticket ? (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={statusTone(ticket.status)}>{statusLabels[ticket.status]}</Badge>
              <Badge tone={priorityTone(ticket.priority)}>{priorityLabels[ticket.priority]}</Badge>
              <span className="text-xs text-slate-500">{t("drawer.tenant", { tenant: ticket.tenant })}</span>
            </div>
            {ticket.body ? <p className="mt-3 whitespace-pre-wrap rounded-xl bg-plane-50 p-3 text-sm text-slate-700">{ticket.body}</p> : null}

            {canManage ? (
              <div className="mt-4 grid grid-cols-2 gap-3">
                <label className="block text-sm font-semibold text-slate-700">
                  {t("columns.status")}
                  <select
                    className={FIELD}
                    value={ticket.status}
                    disabled={pending}
                    onChange={(event) => patch({ status: event.target.value as SupportStatus })}
                  >
                    {RESOLVED_STATES.has(ticket.status) ? <option value={ticket.status} disabled>{statusLabels[ticket.status]}</option> : null}
                    {EDITABLE_STATUSES.map((status) => <option key={status} value={status}>{statusLabels[status]}</option>)}
                  </select>
                </label>
                <label className="block text-sm font-semibold text-slate-700">
                  {t("columns.priority")}
                  <select className={FIELD} value={ticket.priority} disabled={pending} onChange={(event) => patch({ priority: event.target.value as SupportPriority })}>
                    {PRIORITIES.map((priority) => <option key={priority} value={priority}>{priorityLabels[priority]}</option>)}
                  </select>
                </label>
                <label className="col-span-2 block text-sm font-semibold text-slate-700">
                  {t("drawer.assignee")}
                  <input
                    // Remounted when the case is re-read, so the field never
                    // keeps showing an assignee the case no longer has.
                    key={`${ticket.version ?? ticket.updatedAt}:${ticket.assigneeId ?? ""}`}
                    className={FIELD}
                    defaultValue={ticket.assigneeId ?? ""}
                    disabled={pending}
                    placeholder={t("drawer.assigneePlaceholder")}
                    onBlur={(event) => {
                      const value = event.target.value.trim();
                      if (value !== (ticket.assigneeId ?? "")) patch({ assigneeId: value || null });
                    }}
                  />
                </label>
                <div className="col-span-2 flex gap-2">
                  <Button variant="ghost" disabled={pending || ticket.assigneeId === selfId} onClick={() => patch({ assigneeId: selfId })}>{t("drawer.assignToMe")}</Button>
                  <Button variant="ghost" disabled={pending || !ticket.assigneeId} onClick={() => patch({ assigneeId: null })}>{t("drawer.unassign")}</Button>
                </div>
                <label className="col-span-2 block text-sm font-semibold text-slate-700">
                  {t("drawer.resolutionNote")}
                  <textarea
                    id="support-resolution"
                    className={FIELD}
                    rows={2}
                    value={resolution}
                    disabled={pending}
                    onChange={(event) => setResolution(event.target.value)}
                    placeholder={t("drawer.resolutionPlaceholder")}
                    aria-describedby={!resolution.trim() ? "support-resolution-hint" : undefined}
                  />
                </label>
                {!resolution.trim() ? <p id="support-resolution-hint" className="col-span-2 -mt-2 text-xs text-slate-500">{resolutionHint}</p> : null}
                <div className="col-span-2 flex gap-2">
                  <Button disabled={pending || !resolution.trim()} aria-describedby={!resolution.trim() ? "support-resolution-hint" : undefined} onClick={() => patch({ status: "resolved", resolution: resolution.trim() }, t("announcements.resolved"))}>{t("drawer.resolve")}</Button>
                  <Button variant="ghost" disabled={pending || !resolution.trim()} aria-describedby={!resolution.trim() ? "support-resolution-hint" : undefined} onClick={() => patch({ status: "closed", resolution: resolution.trim() }, t("announcements.closed"))}>{t("drawer.close")}</Button>
                </div>
              </div>
            ) : null}

            {error ? (
              <div className="mt-3">
                <p role="alert" className="text-sm font-semibold text-red-700">{error}</p>
                {commentUncertain ? <Button className="mt-2" variant="ghost" onClick={() => load({ clearUncertain: true })}>{t("drawer.reloadActivity")}</Button> : null}
              </div>
            ) : null}
            <p aria-live="polite" className="sr-only">{announcement}</p>

            <h3 className="mt-6 text-sm font-bold text-slate-500">{t("drawer.activity")}</h3>
            <ul className="mt-2 space-y-2">
              {ticket.comments.length === 0 ? <li className="text-sm text-slate-500">{t("drawer.emptyActivity")}</li> : null}
              {ticket.comments.map((item) => (
                <li key={item.id} className={item.kind === "event" ? "text-xs text-slate-500" : "rounded-xl border border-plane-100 p-2.5"}>
                  {item.kind === "event" ? (
                    <span>{t("drawer.activityLine", { body: item.body, time: item.createdAt.slice(0, 16).replace("T", " ") })}</span>
                  ) : (
                    <>
                      <p className="text-xs font-semibold text-slate-500">{t("drawer.commentBy", { author: item.authorEmail || item.authorRole || t("drawer.operator"), time: item.createdAt.slice(0, 16).replace("T", " ") })}</p>
                      <p className="mt-0.5 whitespace-pre-wrap text-sm text-slate-700">{item.body}</p>
                    </>
                  )}
                </li>
              ))}
            </ul>

            {canManage ? (
              <div className="mt-4">
                <label className="block text-sm font-semibold text-slate-700">
                  {t("drawer.comment")}
                  <textarea className={FIELD} rows={2} value={comment} disabled={pending} onChange={(event) => setComment(event.target.value)} placeholder={t("drawer.commentPlaceholder")} />
                </label>
                <div className="mt-2 flex justify-end">
                  <Button onClick={postComment} disabled={pending || !comment.trim() || commentUncertain}>{t("drawer.postComment")}</Button>
                </div>
              </div>
            ) : null}
          </>
        ) : null}
      </div>
    </Drawer>
  );
}
