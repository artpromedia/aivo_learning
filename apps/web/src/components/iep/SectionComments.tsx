"use client";

import * as React from "react";
import { AlertTriangle, MessageCircle, Check } from "lucide-react";
import * as api from "@/lib/api";
import type { IepComment } from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { useToast } from "@/components/primitives/Toast";
import { Modal } from "@/components/primitives/Modal";
import { InsDel } from "./diff";

export type IepCommentSection = "plaafp" | "goals" | "accommodations" | "services";

const KIND_CHIP: Record<IepComment["kind"], { label: string; cls: string }> = {
  comment: { label: "Comment", cls: "bg-[#F1F5F9] text-[#64748B]" },
  request_clarification: { label: "Clarification requested", cls: "bg-[#E0F2FE] text-[#075985]" },
  change_request: { label: "Change request — blocking", cls: "bg-[#FEF7E6] text-[#B45309]" },
  suggest_edit: { label: "Suggested edit", cls: "bg-[#F3EEFE] text-[#6D28D9]" },
};
const STATUS_CHIP: Record<IepComment["status"], { label: string; cls: string }> = {
  open: { label: "Open", cls: "bg-[#FEF7E6] text-[#B45309]" },
  resolved: { label: "Resolved", cls: "bg-[#ECFDF5] text-emerald-700" },
  accepted: { label: "Accepted", cls: "bg-[#ECFDF5] text-emerald-700" },
  rejected: { label: "Rejected", cls: "bg-[#FEECEB] text-[#B91C1C]" },
  withdrawn: { label: "Withdrawn", cls: "bg-[#F1F5F9] text-[#64748B]" },
};

interface SuggestedGoalFieldOp {
  op: "set_goal_field"; goalId: string; field: string; from?: string; to: string;
}

/**
 * Per-section review discussion (ADR 0010 review workflow): threaded comments,
 * clarification requests, BLOCKING change requests, and typed suggested edits.
 * Accepting a suggested edit creates a NEW immutable version server-side; the
 * whole record reloads so the UI reflects it. Team membership and authority are
 * enforced server-side — errors surface as toasts.
 */
export function SectionComments({
  learnerId,
  versionId,
  sectionKey,
  readOnly,
  onRecordChanged,
}: {
  learnerId: string;
  versionId: string | null;
  sectionKey: IepCommentSection;
  readOnly: boolean;
  onRecordChanged: () => void;
}) {
  const { toast } = useToast();
  const r = useResult(() => api.listIepComments(learnerId, { sectionKey }), [learnerId, sectionKey]);
  const [body, setBody] = React.useState("");
  const [kind, setKind] = React.useState<"comment" | "request_clarification" | "change_request">("comment");
  const [busy, setBusy] = React.useState(false);
  const [rejecting, setRejecting] = React.useState<IepComment | null>(null);
  const [note, setNote] = React.useState("");

  const comments = r.status === "success" ? (r.data ?? []) : [];
  const openBlocking = comments.filter((c) => c.blocking && c.status === "open");

  const submit = async () => {
    if (!versionId || !body.trim()) return;
    setBusy(true);
    const res = await api.addIepComment(learnerId, { versionId, sectionKey, kind, body: body.trim() });
    setBusy(false);
    if (res.status === "success") {
      toast(kind === "change_request" ? "Change request filed — it blocks activation until resolved." : "Posted.", { tone: "success" });
      setBody(""); setKind("comment");
      r.reload();
    } else {
      toast(res.error?.message ?? "Could not post.", { tone: "error" });
    }
  };

  const act = async (comment: IepComment, action: "accept" | "reject" | "resolve", actionNote?: string) => {
    setBusy(true);
    const res = await api.actOnIepComment(learnerId, comment.id, action, actionNote);
    setBusy(false);
    if (res.status === "success") {
      toast(action === "accept" ? "Edit accepted — a new immutable version was created." : action === "reject" ? "Suggestion rejected." : "Resolved.", { tone: "success" });
      setRejecting(null); setNote("");
      r.reload();
      if (action === "accept" || comment.blocking) onRecordChanged();
    } else {
      toast(res.error?.message ?? "Action failed.", { tone: "error" });
    }
  };

  const markReviewed = async () => {
    if (!versionId) return;
    setBusy(true);
    const res = await api.markIepSectionReviewed(learnerId, versionId, sectionKey);
    setBusy(false);
    if (res.status === "success") { toast("Section marked reviewed.", { tone: "success" }); onRecordChanged(); }
    else toast(res.error?.message ?? "Could not mark reviewed.", { tone: "error" });
  };

  return (
    <div className="mt-4 rounded-[16px] border border-[#EEF0F4] bg-white p-5 shadow-[0_4px_14px_rgba(15,23,42,0.03)]">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-heading text-[15px] font-bold text-[#0F172A]">
          <MessageCircle className="size-4 text-primary" aria-hidden /> Review discussion
        </div>
        {!readOnly && versionId && (
          <button type="button" disabled={busy} onClick={() => void markReviewed()}
            className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-[12.5px] font-extrabold text-[#475569] hover:bg-[#F8FAFC] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
            <Check className="size-3.5" strokeWidth={2.6} aria-hidden /> Mark section reviewed
          </button>
        )}
      </div>

      {openBlocking.length > 0 && (
        <div className="mb-3 flex items-start gap-2.5 rounded-[12px] border border-[#F6E2B8] bg-[#FEF7E6] px-3.5 py-3">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-[#B45309]" aria-hidden />
          <div className="text-[12.5px] leading-relaxed text-[#8A6A2C]">
            {openBlocking.length === 1 ? "1 open change request blocks" : `${openBlocking.length} open change requests block`} approval and activation until resolved.
          </div>
        </div>
      )}

      <div aria-live="polite" className="flex flex-col gap-2.5">
        {r.status === "loading" && <div className="text-[12.5px] text-[#94A3B8]">Loading discussion…</div>}
        {r.status === "error" && <div className="text-[12.5px] text-[#B91C1C]">The discussion could not be loaded.</div>}
        {r.status === "success" && comments.length === 0 && <div className="text-[12.5px] text-[#94A3B8]">No discussion on this section yet.</div>}
        {comments.map((c) => (
          <CommentCard key={c.id} c={c} readOnly={readOnly} busy={busy}
            onAccept={() => void act(c, "accept")}
            onReject={() => { setNote(""); setRejecting(c); }}
            onResolve={() => void act(c, "resolve")} />
        ))}
      </div>

      {versionId ? (
        <div className="mt-3.5 border-t border-[#F4F5F8] pt-3.5">
          <div className="flex flex-col gap-2">
            <textarea rows={2} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Add to the discussion…" aria-label="Add to the discussion"
              className="w-full resize-y rounded-[10px] border border-subtle bg-surface px-3.5 py-2.5 text-[14px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary" />
            <div className="flex flex-wrap items-center gap-2">
              <select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} aria-label="Comment kind"
                className="h-11 rounded-[10px] border border-subtle bg-surface px-3 text-[13px] font-bold text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary">
                <option value="comment">Comment</option>
                <option value="request_clarification">Request clarification</option>
                <option value="change_request">Request change (blocking)</option>
              </select>
              <button type="button" disabled={busy || !body.trim()} onClick={() => void submit()}
                className="rounded-[10px] bg-gradient-primary px-4 py-2.5 text-[12.5px] font-extrabold text-white shadow-purple disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
                Post
              </button>
            </div>
          </div>
        </div>
      ) : (
        <p className="mt-3 text-[12px] text-[#94A3B8]">Review discussion opens once a draft version exists.</p>
      )}

      <Modal open={rejecting !== null} onClose={() => setRejecting(null)} title="Reject this suggestion"
        footer={
          <button type="button" disabled={busy || !note.trim()} onClick={() => rejecting && void act(rejecting, "reject", note.trim())}
            className="w-full rounded-[11px] bg-gradient-primary px-4 py-2.5 text-[13px] font-extrabold text-white shadow-purple disabled:opacity-60">
            Reject with note
          </button>
        }>
        <label className="block">
          <span className="mb-1 block text-xs font-bold text-muted-faint">Why is this rejected? (shared with the suggester)</span>
          <textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)}
            className="w-full resize-y rounded-[10px] border border-subtle bg-surface px-3.5 py-2.5 text-[14px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary" />
        </label>
      </Modal>
    </div>
  );
}

function CommentCard({
  c, readOnly, busy, onAccept, onReject, onResolve,
}: {
  c: IepComment; readOnly: boolean; busy: boolean;
  onAccept: () => void; onReject: () => void; onResolve: () => void;
}) {
  const kindChip = KIND_CHIP[c.kind] ?? KIND_CHIP.comment;
  const statusChip = STATUS_CHIP[c.status] ?? STATUS_CHIP.open;
  const ops = c.kind === "suggest_edit" ? extractGoalFieldOps(c.suggestedPatch) : [];
  return (
    <div className={cn("rounded-[12px] border px-3.5 py-3", c.blocking && c.status === "open" ? "border-[#F6E2B8] bg-[#FFFBF3]" : "border-[#F1F5F9]")}>
      <div className="mb-1 flex flex-wrap items-center gap-2">
        <span className={cn("rounded-pill px-2 py-[2px] text-[10.5px] font-extrabold", kindChip.cls)}>{kindChip.label}</span>
        <span className={cn("rounded-pill px-2 py-[2px] text-[10.5px] font-extrabold", statusChip.cls)}>{statusChip.label}</span>
        <span className="text-[11px] text-[#94A3B8]">{c.authorRole.replace(/_/g, " ")} · {new Date(c.createdAt).toLocaleDateString()}</span>
      </div>
      <div className="text-[13px] leading-relaxed text-[#1E293B]">{c.body}</div>
      {ops.length > 0 && (
        <div className="mt-2 flex flex-col gap-0.5 rounded-[10px] bg-[#F8FAFC] px-3 py-2">
          {ops.map((op, i) => <InsDel key={i} label={op.field} from={op.from ?? ""} to={op.to} />)}
        </div>
      )}
      {c.resolutionNote && <div className="mt-1.5 text-[12px] text-[#64748B]">Resolution: {c.resolutionNote}</div>}
      {!readOnly && c.status === "open" && (
        <div className="mt-2.5 flex flex-wrap gap-2">
          {c.kind === "suggest_edit" && (
            <>
              <button type="button" disabled={busy} onClick={onAccept}
                className="rounded-[9px] bg-primary px-3.5 py-2 text-[12px] font-extrabold text-white hover:bg-primary-dark disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
                Accept edit
              </button>
              <button type="button" disabled={busy} onClick={onReject}
                className="rounded-[9px] border border-[#E2E8F0] bg-white px-3.5 py-2 text-[12px] font-extrabold text-[#475569] hover:bg-[#F8FAFC] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
                Reject…
              </button>
            </>
          )}
          {(c.kind === "change_request" || c.kind === "request_clarification" || c.kind === "comment") && (
            <button type="button" disabled={busy} onClick={onResolve}
              className="rounded-[9px] border border-[#E2E8F0] bg-white px-3.5 py-2 text-[12px] font-extrabold text-[#475569] hover:bg-[#F8FAFC] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
              Resolve
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function extractGoalFieldOps(patch: Record<string, unknown> | unknown): SuggestedGoalFieldOp[] {
  if (!Array.isArray(patch)) return [];
  return patch.filter(
    (op): op is SuggestedGoalFieldOp =>
      typeof op === "object" && op !== null &&
      (op as { op?: unknown }).op === "set_goal_field" &&
      typeof (op as { to?: unknown }).to === "string",
  );
}
