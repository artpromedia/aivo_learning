"use client";

import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Badge, Button } from "@/components/primitives";
import { AdminDataGrid, type GridColumn } from "@/components/ui/AdminDataGrid";
import { Drawer, DrawerHeader } from "@/components/ui/Drawer";
import { cursorFetcher } from "@/lib/platform-api/grid";
import {
  createSupportCase,
  updateSupportCase,
  addSupportComment,
  fetchSupportCase,
} from "@/lib/platform-api";
import type {
  SupportTicketRow,
  SupportTicketDetail,
  SupportStatus,
  SupportPriority,
} from "@/lib/platform-api/types";
import { DialogTrap } from "@aivo/overlay-kit";
import { RECORD_PARAM } from "@aivo/admin-contracts/record-links";

const FIELD =
  "mt-1 w-full rounded-xl border border-plane-200 px-3.5 py-2.5 text-[13.5px] text-ink outline-none focus:border-aivo-primary-light focus:ring-[3px] focus:ring-aivo-primary/20";

const STATUSES: SupportStatus[] = ["open", "in_progress", "escalated", "resolved", "closed"];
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

// Client-safe mirror of server.ts's mapSupportRow: the backend speaks the
// canonical enums; anything else falls back rather than crashing a cell.
const WIRE_STATUSES = new Set<string>(STATUSES);
const WIRE_PRIORITIES = new Set<string>(PRIORITIES);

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

/**
 * Support console island: the server-cursor case grid plus the two mutation
 * surfaces — a "New case" create dialog and a per-case detail drawer (status /
 * priority / assignee / resolution transitions + a threaded comment timeline).
 * Every mutation is a real admin-svc call; on success we bump reloadKey so the
 * grid re-fetches its page, and router.refresh() so the stat strip follows.
 * Tab keys equal the old DataTable labels — ?tab= deep links keep resolving.
 */
export function SupportClient({
  canManage,
  initialCaseId = null,
}: {
  canManage: boolean;
  /** Case named by `?record=` (validated server-side) — its drawer opens on arrival. */
  initialCaseId?: string | null;
}) {
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState<string | null>(initialCaseId);
  // Closing the drawer clears `?record=` so a reload or shared link does not
  // reopen it; every other parameter (tab, filters, ?from=) is kept.
  const closeCase = useCallback(() => {
    setOpenId(null);
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (!params.has(RECORD_PARAM)) return;
    params.delete(RECORD_PARAM);
    const qs = params.toString();
    window.history.replaceState(window.history.state, "", `${window.location.pathname}${qs ? `?${qs}` : ""}`);
  }, []);
  const [reload, setReload] = useState(0);

  const fetcher = useMemo(() => cursorFetcher("admin/api/admin-svc/support/tickets", adaptCase), []);
  const mutated = () => {
    setReload((n) => n + 1);
    router.refresh();
  };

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
      {canManage && (
        <div className="mb-3 flex justify-end">
          <Button onClick={() => setCreating(true)}>New case</Button>
        </div>
      )}

      <AdminDataGrid
        heading="All cases"
        columns={columns}
        fetcher={fetcher}
        rowName={(r) => r.subject}
        canManage={canManage}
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

      {creating && (
        <NewCaseDialog
          onClose={() => setCreating(false)}
          onCreated={(id) => {
            setCreating(false);
            mutated();
            setOpenId(id);
          }}
        />
      )}

      {openId && (
        <CaseDrawer
          id={openId}
          canManage={canManage}
          onClose={closeCase}
          onChanged={mutated}
        />
      )}
    </>
  );
}

// ── New case ──────────────────────────────────────────────────────────────────

function NewCaseDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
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
      else setError(res.status === "error" ? res.error : "Could not create the case.");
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
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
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

        {error && <p role="alert" className="mt-3 text-[13px] font-semibold text-red-600">{error}</p>}

        <div className="mt-5 flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={pending}>Cancel</Button>
          <Button onClick={submit} disabled={pending || !subject.trim()}>{pending ? "Creating…" : "Create case"}</Button>
        </div>
      </div>
    </div>
  );
}

// ── Case detail drawer ────────────────────────────────────────────────────────

function CaseDrawer({
  id,
  canManage,
  onClose,
  onChanged,
}: {
  id: string;
  canManage: boolean;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [detail, setDetail] = useState<SupportTicketDetail | null | "loading" | "error">("loading");
  const [comment, setComment] = useState("");
  const [resolution, setResolution] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const load = useCallback(() => {
    setDetail("loading");
    startTransition(async () => {
      const res = await fetchSupportCase(id);
      if (res.status === "success" && res.data) {
        setDetail(res.data);
        setResolution(res.data.resolution ?? "");
      } else if (res.status === "empty") setDetail(null);
      else setDetail("error");
    });
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const patch = (input: Parameters<typeof updateSupportCase>[1]) => {
    setError(null);
    startTransition(async () => {
      const res = await updateSupportCase(id, input);
      if (res.status === "success") {
        onChanged();
        load();
      } else setError(res.status === "error" ? res.error : "Update failed.");
    });
  };

  const postComment = () => {
    if (!comment.trim()) return;
    setError(null);
    startTransition(async () => {
      const res = await addSupportComment(id, comment.trim());
      if (res.status === "success") {
        setComment("");
        onChanged();
        load();
      } else setError(res.status === "error" ? res.error : "Comment failed.");
    });
  };

  const t = detail && typeof detail === "object" ? detail : null;

  return (
    <Drawer open onClose={onClose} width={620}>
      <DrawerHeader onClose={onClose}>
        <p className="text-[12px] font-semibold uppercase tracking-wide text-slate-400">Case {id.slice(0, 8)}</p>
        <h2 className="mt-0.5 font-heading text-lg font-bold text-ink">{t ? t.subject : "Support case"}</h2>
      </DrawerHeader>

      <div className="px-[22px] py-5">
        {detail === "loading" && <p className="text-[13px] text-slate-500">Loading…</p>}
        {detail === "error" && <p className="text-[13px] font-semibold text-red-600">Couldn’t load this case. It may have been removed or is outside your tenant.</p>}
        {detail === null && <p className="text-[13px] font-semibold text-red-600">Case not found.</p>}

        {t && (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={statusTone(t.status)}>{STATUS_LABEL[t.status]}</Badge>
              <Badge tone={priorityTone(t.priority)}>{t.priority}</Badge>
              <span className="text-[12px] text-slate-400">Tenant: {t.tenant}</span>
            </div>

            {t.body && <p className="mt-3 whitespace-pre-wrap rounded-xl bg-plane-50 p-3 text-[13.5px] text-slate-700">{t.body}</p>}

            {canManage && (
              <div className="mt-4 grid grid-cols-2 gap-3">
                <label className="block text-[13px] font-semibold text-slate-700">
                  Status
                  <select
                    className={FIELD}
                    value={t.status}
                    disabled={pending}
                    onChange={(e) => {
                      const next = e.target.value as SupportStatus;
                      if (RESOLVED_STATES.has(next) && !resolution.trim() && !(t.resolution ?? "").trim()) {
                        setError("Add a resolution note below before resolving or closing.");
                        return;
                      }
                      patch({ status: next, ...(RESOLVED_STATES.has(next) && resolution.trim() ? { resolution: resolution.trim() } : {}) });
                    }}
                  >
                    {STATUSES.map((s) => (
                      <option key={s} value={s}>{STATUS_LABEL[s]}</option>
                    ))}
                  </select>
                </label>
                <label className="block text-[13px] font-semibold text-slate-700">
                  Priority
                  <select className={FIELD} value={t.priority} disabled={pending} onChange={(e) => patch({ priority: e.target.value as SupportPriority })}>
                    {PRIORITIES.map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </label>
                <label className="col-span-2 block text-[13px] font-semibold text-slate-700">
                  Assignee ID
                  <input
                    className={FIELD}
                    defaultValue={t.assigneeId ?? ""}
                    disabled={pending}
                    placeholder="Operator user id"
                    onBlur={(e) => {
                      const v = e.target.value.trim();
                      if (v !== (t.assigneeId ?? "")) patch({ assigneeId: v || null });
                    }}
                  />
                </label>
                <label className="col-span-2 block text-[13px] font-semibold text-slate-700">
                  Resolution note
                  <textarea className={FIELD} rows={2} value={resolution} disabled={pending} onChange={(e) => setResolution(e.target.value)} placeholder="Required to resolve or close" />
                </label>
                {resolution.trim() !== (t.resolution ?? "") && (
                  <div className="col-span-2 -mt-1">
                    <Button variant="ghost" onClick={() => patch({ resolution: resolution.trim() })} disabled={pending}>Save resolution note</Button>
                  </div>
                )}
              </div>
            )}

            {error && <p role="alert" className="mt-3 text-[13px] font-semibold text-red-600">{error}</p>}

            {/* Timeline */}
            <h3 className="mt-6 text-[13px] font-bold uppercase tracking-wide text-slate-500">Activity</h3>
            <ul className="mt-2 space-y-2">
              {t.comments.length === 0 && <li className="text-[13px] text-slate-400">No activity yet.</li>}
              {t.comments.map((c) => (
                <li key={c.id} className={c.kind === "event" ? "text-[12.5px] text-slate-500" : "rounded-xl border border-plane-100 p-2.5"}>
                  {c.kind === "event" ? (
                    <span>• {c.body} <span className="text-slate-400">— {c.createdAt.slice(0, 16).replace("T", " ")}</span></span>
                  ) : (
                    <>
                      <p className="text-[12px] font-semibold text-slate-500">{c.authorEmail || c.authorRole || "operator"} · {c.createdAt.slice(0, 16).replace("T", " ")}</p>
                      <p className="mt-0.5 whitespace-pre-wrap text-[13.5px] text-slate-700">{c.body}</p>
                    </>
                  )}
                </li>
              ))}
            </ul>

            {canManage && (
              <div className="mt-4">
                <textarea className={FIELD} rows={2} value={comment} disabled={pending} onChange={(e) => setComment(e.target.value)} placeholder="Add a comment…" />
                <div className="mt-2 flex justify-end">
                  <Button onClick={postComment} disabled={pending || !comment.trim()}>Comment</Button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </Drawer>
  );
}
