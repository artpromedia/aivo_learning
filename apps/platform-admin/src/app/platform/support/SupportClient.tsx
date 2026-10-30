"use client";

import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Badge, Button } from "@/components/primitives";
import { AdminDataGrid, type GridColumn } from "@/components/ui/AdminDataGrid";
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
  "mt-1 w-full rounded-xl border border-plane-200 px-3.5 py-2.5 text-[13.5px] text-ink outline-none focus:border-aivo-primary-light focus:ring-[3px] focus:ring-aivo-primary/20";

const STATUSES: SupportStatus[] = ["open", "in_progress", "escalated", "resolved", "closed"];
const EDITABLE_STATUSES: SupportStatus[] = ["open", "in_progress", "escalated"];
const PRIORITIES: SupportPriority[] = ["low", "normal", "high", "urgent"];
const STATUS_LABEL: Record<SupportStatus, string> = {
  open: "Open",
  in_progress: "In progress",
  escalated: "Escalated",
  resolved: "Resolved",
  closed: "Closed",
};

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
  };
};

function resultError(
  result: Result<unknown>,
  setAuthority: (state: Authority) => void,
): string {
  const classification = classifyMutation(result);
  if (classification === "denied") {
    setAuthority("denied");
    return "The support service refused case access for your role.";
  }
  if (classification === "session_expired") {
    setAuthority("signed_out");
    return "Your session ended. Sign in again.";
  }
  if (result.status === "error") return result.error;
  return "The support service could not confirm this change.";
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
  const router = useRouter();
  const [authority, setAuthority] = useState<Authority>("ok");
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState<string | null>(initialCaseId);
  const [reload, setReload] = useState(0);
  const effectiveManage = canManage && authority === "ok";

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
    { key: "id", label: "Ticket", sortable: true, cell: (r) => <code className="text-[12px] text-slate-600">{r.id.slice(0, 8)}</code> },
    { key: "subject", label: "Subject", sortable: true, cardRole: "title", cell: (r) => <span className="font-bold text-ink">{r.subject}</span> },
    { key: "tenant", label: "Tenant", sortable: true, cell: (r) => <span className="text-slate-700">{r.tenant}</span> },
    { key: "priority", label: "Priority", sortable: true, cardRole: "badge", cell: (r) => <Badge tone={priorityTone(r.priority)}>{r.priority}</Badge> },
    { key: "status", label: "Status", sortable: true, cardRole: "badge", cell: (r) => <Badge tone={statusTone(r.status)}>{STATUS_LABEL[r.status]}</Badge> },
    { key: "updatedAt", label: "Updated", sortable: true, cell: (r) => <span className="text-slate-400">{r.updatedAt.slice(0, 10)}</span> },
  ];

  return (
    <>
      {authority === "denied" ? (
        <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[13px] font-semibold text-red-700">
          The support service refused case access for your role.
        </p>
      ) : authority === "signed_out" ? (
        <p role="alert" className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] font-semibold text-amber-800">
          Your session ended. <Link href="/login" className="underline">Sign in again.</Link>
        </p>
      ) : null}

      {effectiveManage ? (
        <div className="mb-3 flex justify-end">
          <Button onClick={() => setCreating(true)}>New case</Button>
        </div>
      ) : null}

      <AdminDataGrid
        heading="All cases"
        columns={columns}
        fetcher={fetcher}
        rowName={(r) => r.subject}
        canManage={effectiveManage}
        onRowClick={(r) => setOpenId(r.id)}
        tabs={[
          { key: "Open", label: "Open" },
          { key: "In progress", label: "In progress" },
          { key: "Escalated", label: "Escalated" },
          { key: "Resolved", label: "Resolved" },
        ]}
        emptyTitle="No support cases"
        emptyBody="Cases opened by tenants or operators appear here."
        reloadKey={reload}
      />

      {creating && effectiveManage ? (
        <NewCaseDialog
          onClose={() => setCreating(false)}
          setAuthority={changeAuthority}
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
}: {
  onClose: () => void;
  onCreated: (id: string) => void;
  setAuthority: (state: Authority) => void;
}) {
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [tenantId, setTenantId] = useState("");
  const [userId, setUserId] = useState("");
  const [priority, setPriority] = useState<SupportPriority>("normal");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const submit = () => {
    setError(null);
    if (!subject.trim()) {
      setError("A subject is required.");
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
      else setError(resultError(res, setAuthority));
    });
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-slate-900/45 backdrop-blur-[2px]" onClick={onClose} />
      <div role="dialog" aria-modal="true" aria-label="New support case" className="relative z-[1] w-full max-w-[520px] rounded-2xl bg-white p-6 shadow-2xl">
        <DialogTrap onClose={onClose} />
        <h2 className="font-heading text-lg font-bold text-ink">New support case</h2>
        <p className="mt-0.5 text-[13px] text-slate-500">Opens a durable case in the platform queue.</p>

        <label className="mt-4 block text-[13px] font-semibold text-slate-700">
          Subject
          <input className={FIELD} value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Short summary" autoFocus />
        </label>
        <label className="mt-3 block text-[13px] font-semibold text-slate-700">
          Description
          <textarea className={FIELD} rows={4} value={body} onChange={(e) => setBody(e.target.value)} placeholder="What happened, links, repro…" />
        </label>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <label className="block text-[13px] font-semibold text-slate-700">
            Priority
            <select className={FIELD} value={priority} onChange={(e) => setPriority(e.target.value as SupportPriority)}>
              {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </label>
          <label className="block text-[13px] font-semibold text-slate-700">
            Tenant ID <span className="font-normal text-slate-400">(optional)</span>
            <input className={FIELD} value={tenantId} onChange={(e) => setTenantId(e.target.value)} placeholder="Platform-level if blank" />
          </label>
        </div>
        <label className="mt-3 block text-[13px] font-semibold text-slate-700">
          User ID <span className="font-normal text-slate-400">(optional)</span>
          <input className={FIELD} value={userId} onChange={(e) => setUserId(e.target.value)} placeholder="Reporting user" />
        </label>
        {error ? <p role="alert" className="mt-3 text-[13px] font-semibold text-red-600">{error}</p> : null}
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={pending}>Cancel</Button>
          <Button onClick={submit} disabled={pending || !subject.trim()}>{pending ? "Creating…" : "Create case"}</Button>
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
  onClose,
  onChanged,
}: {
  id: string;
  canManage: boolean;
  selfId: string;
  setAuthority: (state: Authority) => void;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [detail, setDetail] = useState<SupportTicketDetail | null | "loading" | "error">("loading");
  const [detailFailure, setDetailFailure] = useState<DetailFailure | null>(null);
  const [comment, setComment] = useState("");
  const [commentUncertain, setCommentUncertain] = useState(false);
  const [resolution, setResolution] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [pending, startTransition] = useTransition();

  const load = useCallback((clearUncertain = false) => {
    setDetail("loading");
    setDetailFailure(null);
    startTransition(async () => {
      const res = await fetchSupportCase(id);
      if (res.status === "success" && res.data) {
        setDetail(res.data);
        setResolution(res.data.resolution ?? "");
        if (clearUncertain) setCommentUncertain(false);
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

  const patch = (input: Parameters<typeof updateSupportCase>[1], successMessage?: string) => {
    setError(null);
    setAnnouncement("");
    startTransition(async () => {
      const res = await updateSupportCase(id, input);
      if (res.status === "success") {
        if (successMessage) setAnnouncement(successMessage);
        onChanged();
        load();
      } else setError(resultError(res, setAuthority));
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
          setError("We couldn't confirm the comment was saved. Reload the activity before posting again.");
        } else setError(resultError(res, setAuthority));
      }
    });
  };

  const ticket = detail && typeof detail === "object" ? detail : null;
  const resolutionHint = "Add a resolution note before resolving or closing this case.";

  return (
    <Drawer open onClose={onClose} width={620}>
      <DrawerHeader onClose={onClose}>
        <p className="text-[12px] font-semibold uppercase tracking-wide text-slate-400">Case {id.slice(0, 8)}</p>
        <h2 className="mt-0.5 font-heading text-lg font-bold text-ink">{ticket ? ticket.subject : "Support case"}</h2>
      </DrawerHeader>

      <div className="px-[22px] py-5">
        {detail === "loading" ? <p className="text-[13px] text-slate-500">Loading…</p> : null}
        {detail === "error" && detailFailure === "not_found" ? <p role="alert" className="text-[13px] font-semibold text-red-600">Case not found or outside your tenant.</p> : null}
        {detail === "error" && detailFailure === "denied" ? <p role="alert" className="text-[13px] font-semibold text-red-600">The support service refused case access for your role.</p> : null}
        {detail === "error" && detailFailure === "signed_out" ? <p role="alert" className="text-[13px] font-semibold text-red-600">Your session ended. Sign in again.</p> : null}
        {detail === "error" && detailFailure === "unavailable" ? (
          <div role="alert" className="text-[13px] font-semibold text-red-600">
            <p>Support service unavailable.</p>
            <Button className="mt-2" variant="ghost" onClick={() => load()}>Retry</Button>
          </div>
        ) : null}
        {detail === null ? <p role="alert" className="text-[13px] font-semibold text-red-600">Case not found or outside your tenant.</p> : null}

        {ticket ? (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={statusTone(ticket.status)}>{STATUS_LABEL[ticket.status]}</Badge>
              <Badge tone={priorityTone(ticket.priority)}>{ticket.priority}</Badge>
              <span className="text-[12px] text-slate-400">Tenant: {ticket.tenant}</span>
            </div>
            {ticket.body ? <p className="mt-3 whitespace-pre-wrap rounded-xl bg-plane-50 p-3 text-[13.5px] text-slate-700">{ticket.body}</p> : null}

            {canManage ? (
              <div className="mt-4 grid grid-cols-2 gap-3">
                <label className="block text-[13px] font-semibold text-slate-700">
                  Status
                  <select
                    className={FIELD}
                    value={ticket.status}
                    disabled={pending}
                    onChange={(event) => patch({ status: event.target.value as SupportStatus })}
                  >
                    {RESOLVED_STATES.has(ticket.status) ? <option value={ticket.status} disabled>{STATUS_LABEL[ticket.status]}</option> : null}
                    {EDITABLE_STATUSES.map((status) => <option key={status} value={status}>{STATUS_LABEL[status]}</option>)}
                  </select>
                </label>
                <label className="block text-[13px] font-semibold text-slate-700">
                  Priority
                  <select className={FIELD} value={ticket.priority} disabled={pending} onChange={(event) => patch({ priority: event.target.value as SupportPriority })}>
                    {PRIORITIES.map((priority) => <option key={priority} value={priority}>{priority}</option>)}
                  </select>
                </label>
                <label className="col-span-2 block text-[13px] font-semibold text-slate-700">
                  Assignee ID
                  <input
                    className={FIELD}
                    defaultValue={ticket.assigneeId ?? ""}
                    disabled={pending}
                    placeholder="Operator user id"
                    onBlur={(event) => {
                      const value = event.target.value.trim();
                      if (value !== (ticket.assigneeId ?? "")) patch({ assigneeId: value || null });
                    }}
                  />
                </label>
                <div className="col-span-2 flex gap-2">
                  <Button variant="ghost" disabled={pending || ticket.assigneeId === selfId} onClick={() => patch({ assigneeId: selfId })}>Assign to me</Button>
                  <Button variant="ghost" disabled={pending || !ticket.assigneeId} onClick={() => patch({ assigneeId: null })}>Unassign</Button>
                </div>
                <label className="col-span-2 block text-[13px] font-semibold text-slate-700">
                  Resolution note
                  <textarea
                    id="support-resolution"
                    className={FIELD}
                    rows={2}
                    value={resolution}
                    disabled={pending}
                    onChange={(event) => setResolution(event.target.value)}
                    placeholder="Required to resolve or close"
                    aria-describedby={!resolution.trim() ? "support-resolution-hint" : undefined}
                  />
                </label>
                {!resolution.trim() ? <p id="support-resolution-hint" className="col-span-2 -mt-2 text-[12px] text-slate-500">{resolutionHint}</p> : null}
                <div className="col-span-2 flex gap-2">
                  <Button disabled={pending || !resolution.trim()} aria-describedby={!resolution.trim() ? "support-resolution-hint" : undefined} onClick={() => patch({ status: "resolved", resolution: resolution.trim() }, "Case resolved.")}>Resolve case</Button>
                  <Button variant="ghost" disabled={pending || !resolution.trim()} aria-describedby={!resolution.trim() ? "support-resolution-hint" : undefined} onClick={() => patch({ status: "closed", resolution: resolution.trim() }, "Case closed.")}>Close case</Button>
                </div>
              </div>
            ) : null}

            {error ? (
              <div className="mt-3">
                <p role="alert" className="text-[13px] font-semibold text-red-600">{error}</p>
                {commentUncertain ? <Button className="mt-2" variant="ghost" onClick={() => load(true)}>Reload activity</Button> : null}
              </div>
            ) : null}
            <p aria-live="polite" className="sr-only">{announcement}</p>

            <h3 className="mt-6 text-[13px] font-bold uppercase tracking-wide text-slate-500">Activity</h3>
            <ul className="mt-2 space-y-2">
              {ticket.comments.length === 0 ? <li className="text-[13px] text-slate-400">No activity yet.</li> : null}
              {ticket.comments.map((item) => (
                <li key={item.id} className={item.kind === "event" ? "text-[12.5px] text-slate-500" : "rounded-xl border border-plane-100 p-2.5"}>
                  {item.kind === "event" ? (
                    <span>• {item.body} <span className="text-slate-400">— {item.createdAt.slice(0, 16).replace("T", " ")}</span></span>
                  ) : (
                    <>
                      <p className="text-[12px] font-semibold text-slate-500">{item.authorEmail || item.authorRole || "operator"} · {item.createdAt.slice(0, 16).replace("T", " ")}</p>
                      <p className="mt-0.5 whitespace-pre-wrap text-[13.5px] text-slate-700">{item.body}</p>
                    </>
                  )}
                </li>
              ))}
            </ul>

            {canManage ? (
              <div className="mt-4">
                <textarea className={FIELD} rows={2} value={comment} disabled={pending} onChange={(event) => setComment(event.target.value)} placeholder="Add a comment…" />
                <div className="mt-2 flex justify-end">
                  <Button onClick={postComment} disabled={pending || !comment.trim() || commentUncertain}>Comment</Button>
                </div>
              </div>
            ) : null}
          </>
        ) : null}
      </div>
    </Drawer>
  );
}
