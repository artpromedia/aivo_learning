"use client";

import * as React from "react";
import { Sparkles, AlertTriangle } from "lucide-react";
import * as api from "@/lib/api";
import type { IepRecommendationRecord } from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { useToast } from "@/components/primitives/Toast";
import { Modal } from "@/components/primitives/Modal";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { diffContent, hasDiff, DiffSection, type VersionContentish, type ContentDiff } from "./diff";

type RecommendationDetail = {
  recommendation: IepRecommendationRecord;
  impact: { current: Record<string, unknown> | null; proposed: Record<string, unknown> | null; stale: boolean };
  decisions: Array<{ personId: string; personRole: string; decision: string; note: string; createdAt: string }>;
};

type Decision = "approve" | "modify" | "defer" | "reject" | "request_evidence";

const URGENCY_CHIP: Record<string, string> = {
  urgent: "bg-[#FFE4E6] text-[#9F1239]",
  high: "bg-[#FEF7E6] text-[#B45309]",
  normal: "bg-slate-100 text-slate-500",
  low: "bg-slate-100 text-slate-500",
};
const STATUS_LABEL: Record<string, string> = {
  open: "Awaiting decision",
  approved: "Approved",
  modified: "Modified",
  deferred: "Deferred",
  rejected: "Rejected",
  applied: "Applied",
  expired: "Expired",
};

const isExpired = (rec: IepRecommendationRecord): boolean =>
  rec.status === "expired" || (rec.expiresAt != null && new Date(rec.expiresAt).getTime() < Date.now());

const REQUIRES_LABEL: Array<[keyof IepRecommendationRecord["requires"], string]> = [
  ["amendment", "Amendment version"], ["meeting", "Team meeting"], ["consent", "Parent consent"],
  ["signature", "Signatures"], ["pwn", "Prior written notice"],
];

/**
 * Main Brain recommendation inbox (AivoIEPRecommendations.dc.html, ADR 0010 §5):
 * decision support only — typed-patch proposals with rationale, worded
 * sufficiency, evidence refs, and a Current-vs-Proposed impact preview. Every
 * decision routes through the policy-checked server; approval may start the
 * atomic apply saga. Expired recommendations are archived and actionless.
 */
export function RecommendationInbox({ readOnly }: { readOnly: boolean }) {
  const { toast } = useToast();
  const list = useResult(() => api.listIepRecommendations(), []);
  // Learner names resolve via the staff roster (iep:write); read-only viewers
  // skip the call and fall back to the raw id — the list is already
  // relationship-scoped server-side.
  const roster = useResult(() => (readOnly ? Promise.resolve({ status: "success" as const, data: [] }) : api.listAuthorableLearners()), [readOnly]);
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [detail, setDetail] = React.useState<RecommendationDetail | null>(null);
  const [detailBusy, setDetailBusy] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [outcome, setOutcome] = React.useState<{ status: string; applied: boolean; awaiting: string[] } | null>(null);
  const [noteFor, setNoteFor] = React.useState<null | { decision: Decision; title: string }>(null);
  const [note, setNote] = React.useState("");
  const [modifying, setModifying] = React.useState(false);
  const [editedPatch, setEditedPatch] = React.useState<Array<Record<string, unknown>>>([]);

  const learnerName = React.useMemo(() => {
    const byId = new Map((roster.status === "success" ? (roster.data ?? []) : []).map((l) => [l.id, l.name]));
    return (id: string) => byId.get(id) ?? id;
  }, [roster.status, roster.data]);

  const select = async (rec: IepRecommendationRecord) => {
    setSelectedId(rec.id); setDetail(null); setOutcome(null); setModifying(false);
    setDetailBusy(true);
    const res = await api.getIepRecommendation(rec.id);
    setDetailBusy(false);
    if (res.status === "success" && res.data) setDetail(res.data as RecommendationDetail);
    else toast(res.error?.message ?? "The recommendation could not be loaded.", { tone: "error" });
  };

  const decide = async (decision: Decision, why?: string, modifiedPatch?: unknown) => {
    if (!detail) return;
    setBusy(true);
    const res = await api.decideIepRecommendation(detail.recommendation.id, decision, why, modifiedPatch);
    setBusy(false);
    if (res.status === "success" && res.data) {
      setOutcome(res.data);
      setNoteFor(null); setNote(""); setModifying(false);
      list.reload();
      const refreshed = await api.getIepRecommendation(detail.recommendation.id);
      if (refreshed.status === "success" && refreshed.data) setDetail(refreshed.data as RecommendationDetail);
    } else {
      toast(res.error?.message ?? "The decision could not be recorded.", { tone: "error" });
    }
  };

  if (list.status === "loading") return <div className="mx-auto max-w-[1360px] p-7"><Loading label="Loading recommendations…" /></div>;
  if (list.status === "error") {
    return <div className="mx-auto max-w-[1360px] p-7"><ErrorState title="Recommendations could not be loaded" onRetry={list.reload} retryLabel="Try again" /></div>;
  }
  const recs = list.data ?? [];

  return (
    <div className="-mx-5 -my-7 min-h-screen bg-[#F7F8FB] sm:-mx-6 sm:-my-8">
      <header className="border-b border-[#ECECF3] bg-white">
        <div className="mx-auto max-w-[1360px] px-7 py-4">
          <div className="flex items-center gap-2.5">
            <span className="grid size-10 place-items-center rounded-[12px] bg-brand-wash"><Sparkles className="size-5 text-primary" aria-hidden /></span>
            <div>
              <h1 className="font-heading text-2xl font-bold text-slate-900">Main Brain recommendations</h1>
              <p className="text-[13px] text-slate-400">Decision support only — every recommendation shows its impact and waits for the right people to approve.</p>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-[1360px] items-start gap-[18px] px-7 pb-16 pt-6 lg:grid-cols-[380px_minmax(0,1fr)]">
        <div className="flex flex-col gap-2.5">
          {recs.length === 0 && (
            <div className="rounded-[16px] border border-[#EEF0F4] bg-white p-5 text-[13px] text-slate-500 shadow-[0_4px_14px_rgba(15,23,42,0.03)]">
              No recommendations right now — the Main Brain proposes changes only when the evidence supports them.
            </div>
          )}
          {recs.map((rec) => {
            const expired = isExpired(rec);
            return (
              <button key={rec.id} type="button" onClick={() => void select(rec)} aria-pressed={selectedId === rec.id}
                className={cn(
                  "rounded-[16px] border bg-white p-4 text-left shadow-[0_4px_14px_rgba(15,23,42,0.03)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
                  selectedId === rec.id ? "border-[#B79CF0]" : "border-[#EEF0F4] hover:border-violet-200",
                  expired && "opacity-[0.66]",
                )}>
                <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                  <span className="rounded-pill bg-brand-wash px-2 py-[2px] text-[10.5px] font-extrabold text-violet-700">{rec.type.replace(/_/g, " ")}</span>
                  <span className={cn("rounded-pill px-2 py-[2px] text-[10.5px] font-extrabold", URGENCY_CHIP[rec.urgency] ?? URGENCY_CHIP.normal)}>{rec.urgency}</span>
                  <span className="rounded-pill bg-slate-100 px-2 py-[2px] text-[10.5px] font-extrabold text-slate-500">{rec.materiality}</span>
                  {expired && <span className="rounded-pill bg-slate-100 px-2 py-[2px] text-[10.5px] font-extrabold text-slate-500">🗄 Archived</span>}
                </div>
                <div className="text-[13.5px] font-bold leading-snug text-slate-800">{rec.title}</div>
                <div className="mt-0.5 text-[11.5px] text-slate-400">
                  {learnerName(rec.learnerId)} · {STATUS_LABEL[rec.status] ?? rec.status}
                  {rec.expiresAt && !expired && ` · expires ${new Date(rec.expiresAt).toLocaleDateString()}`}
                </div>
                {rec.sufficiencyText && <div className="mt-1 text-[11.5px] leading-relaxed text-slate-500">{rec.sufficiencyText}</div>}
              </button>
            );
          })}
          <p className="px-1 text-[11.5px] text-slate-400">Expired recommendations are archived with their evidence — they never auto-apply.</p>
        </div>

        <div aria-live="polite">
          {!selectedId && (
            <div className="rounded-[16px] border border-[#EEF0F4] bg-white p-6 text-center text-[13px] text-slate-500 shadow-[0_4px_14px_rgba(15,23,42,0.03)]">
              Select a recommendation to see its rationale, evidence, and exact impact.
            </div>
          )}
          {selectedId && detailBusy && <Loading label="Loading recommendation…" />}
          {detail && (
            <RecommendationDetailPanel detail={detail} readOnly={readOnly} busy={busy} outcome={outcome}
              learnerName={learnerName}
              onApprove={() => void decide("approve")}
              onModify={() => {
                setEditedPatch((detail.recommendation.patch as Array<Record<string, unknown>>).map((op) => ({ ...op })));
                setModifying(true);
              }}
              onDefer={() => { setNote(""); setNoteFor({ decision: "defer", title: "Defer to meeting" }); }}
              onRequestEvidence={() => { setNote(""); setNoteFor({ decision: "request_evidence", title: "Request more evidence" }); }}
              onReject={() => { setNote(""); setNoteFor({ decision: "reject", title: "Reject recommendation" }); }} />
          )}
        </div>
      </main>

      <Modal open={noteFor !== null} onClose={() => setNoteFor(null)} title={noteFor?.title}
        footer={
          <button type="button" disabled={busy || !note.trim()} onClick={() => noteFor && void decide(noteFor.decision, note.trim())}
            className="w-full rounded-[11px] bg-gradient-primary px-4 py-2.5 text-[13px] font-extrabold text-white shadow-purple disabled:opacity-60">
            {noteFor?.title}
          </button>
        }>
        <label className="block">
          <span className="mb-1 block text-xs font-bold text-muted-faint">Note (required — kept with the decision)</span>
          <textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)}
            className="w-full resize-y rounded-[10px] border border-subtle bg-surface px-3.5 py-2.5 text-[14px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary" />
        </label>
      </Modal>

      <Modal open={modifying} onClose={() => setModifying(false)} title="Suggest modification" size="lg"
        description="Edit the proposed values — the modified patch routes through the same approval policy."
        footer={
          <button type="button" disabled={busy} onClick={() => void decide("modify", note.trim() || undefined, editedPatch)}
            className="w-full rounded-[11px] bg-gradient-primary px-4 py-2.5 text-[13px] font-extrabold text-white shadow-purple disabled:opacity-60">
            Submit modified patch
          </button>
        }>
        <div className="flex max-h-[50vh] flex-col gap-3 overflow-y-auto">
          {editedPatch.map((op, i) => (
            <div key={i} className="rounded-[12px] border border-[#EEF0F4] bg-slate-50 p-3">
              <div className="mb-1.5 text-[11px] font-extrabold uppercase tracking-wide text-slate-400">
                {String(op.op ?? "op").replace(/_/g, " ")}
                {typeof op.field === "string" && ` · ${op.field}`}
              </div>
              {typeof op.to === "string" ? (
                <textarea rows={2} value={op.to} aria-label={`Proposed value ${i + 1}`}
                  onChange={(e) => setEditedPatch((prev) => prev.map((p, j) => (j === i ? { ...p, to: e.target.value } : p)))}
                  className="w-full resize-y rounded-[10px] border border-subtle bg-surface px-3 py-2 text-[13px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary" />
              ) : (
                <div className="text-[12px] text-slate-500">This step has no editable text value; it is applied as proposed.</div>
              )}
            </div>
          ))}
          <label className="block">
            <span className="mb-1 block text-xs font-bold text-muted-faint">Note (optional)</span>
            <input value={note} onChange={(e) => setNote(e.target.value)}
              className="w-full rounded-[10px] border border-subtle bg-surface px-3.5 py-2.5 text-[14px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary" />
          </label>
        </div>
      </Modal>
    </div>
  );
}

function RecommendationDetailPanel({
  detail, readOnly, busy, outcome, learnerName,
  onApprove, onModify, onDefer, onRequestEvidence, onReject,
}: {
  detail: RecommendationDetail;
  readOnly: boolean;
  busy: boolean;
  outcome: { status: string; applied: boolean; awaiting: string[] } | null;
  learnerName: (id: string) => string;
  onApprove: () => void; onModify: () => void; onDefer: () => void; onRequestEvidence: () => void; onReject: () => void;
}) {
  const rec = detail.recommendation;
  const expired = isExpired(rec);
  const decidable = !expired && ["open", "deferred"].includes(rec.status);
  const diff: ContentDiff = React.useMemo(
    () => diffContent(detail.impact.current as VersionContentish | null, detail.impact.proposed as VersionContentish | null),
    [detail],
  );
  const requires = REQUIRES_LABEL.filter(([k]) => rec.requires?.[k]);

  return (
    <div className="rounded-[16px] border border-[#EEF0F4] bg-white p-5 shadow-[0_4px_14px_rgba(15,23,42,0.03)]">
      <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
        <span className="rounded-pill bg-brand-wash px-2 py-[2px] text-[10.5px] font-extrabold text-violet-700">{rec.type.replace(/_/g, " ")}</span>
        <span className={cn("rounded-pill px-2 py-[2px] text-[10.5px] font-extrabold", URGENCY_CHIP[rec.urgency] ?? URGENCY_CHIP.normal)}>{rec.urgency}</span>
        <span className="rounded-pill bg-[#F1F5F9] px-2 py-[2px] text-[10.5px] font-extrabold text-[#64748B]">{STATUS_LABEL[rec.status] ?? rec.status}</span>
        {rec.expiresAt && <span className="text-[11px] text-slate-400">{expired ? "expired" : "expires"} {new Date(rec.expiresAt).toLocaleDateString()}</span>}
      </div>
      <h2 className="font-heading text-[19px] font-bold text-slate-900">{rec.title}</h2>
      <div className="mb-3 text-[12px] text-slate-400">{learnerName(rec.learnerId)} · generated {new Date(rec.createdAt).toLocaleDateString()}</div>

      {detail.impact.stale && (
        <div className="mb-3 flex items-start gap-2.5 rounded-[12px] border border-[#F6E2B8] bg-[#FEF7E6] px-3.5 py-3">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-[#B45309]" aria-hidden />
          <div className="text-[12.5px] leading-relaxed text-[#8A6A2C]">
            The IEP changed since this was proposed — the patch no longer matches the current version exactly. Review the impact carefully before deciding.
          </div>
        </div>
      )}

      <div className="mb-3.5 rounded-[14px] border border-[#E4DDF4] bg-[linear-gradient(120deg,var(--brand-wash),#EAF7F4)] px-4 py-3.5">
        <div className="mb-1 text-[11px] font-extrabold uppercase tracking-wide text-primary">Why AIVO generated this</div>
        <p className="text-[13px] leading-relaxed text-[#241E38]">{rec.rationale}</p>
        {rec.sufficiencyText && <p className="mt-1.5 text-[12px] leading-relaxed text-[#6B6256]">{rec.sufficiencyText}</p>}
      </div>

      <div className="mb-3.5">
        <div className="mb-1.5 text-[11px] font-extrabold uppercase tracking-wide text-slate-400">If the team approves — exactly what changes</div>
        {hasDiff(diff) ? (
          <>
            <DiffSection title="Present levels" items={diff.plaafp} />
            <DiffSection title="Goals" items={diff.goals} />
            <DiffSection title="Accommodations" items={diff.accommodations} />
            <DiffSection title="Services" items={diff.services} />
          </>
        ) : (
          <div className="text-[12.5px] text-slate-400">
            This proposal does not change present levels, goals, accommodations, or services directly (it may adjust monitoring, profile cells, or tutor directives).
          </div>
        )}
      </div>

      {rec.evidenceRefs.length > 0 && (
        <div className="mb-3.5">
          <div className="mb-1.5 text-[11px] font-extrabold uppercase tracking-wide text-slate-400">Evidence</div>
          <div className="flex flex-wrap gap-1.5">
            {rec.evidenceRefs.map((e, i) => (
              <span key={`${e.sourceId}:${i}`} className="inline-flex items-center gap-1.5 rounded-[7px] bg-slate-100 px-2.5 py-1 text-[11px] font-extrabold text-slate-600">
                {e.kind.replace(/_/g, " ")}{e.note ? ` — ${e.note}` : ""}
              </span>
            ))}
          </div>
        </div>
      )}

      {requires.length > 0 && (
        <div className="mb-3.5">
          <div className="mb-1.5 text-[11px] font-extrabold uppercase tracking-wide text-slate-400">To apply this</div>
          <div className="flex flex-wrap gap-1.5">
            {requires.map(([k, label]) => (
              <span key={k} className="rounded-pill bg-[#E0E7FF] px-2.5 py-[3px] text-[11px] font-extrabold text-[#3730A3]">{label}</span>
            ))}
          </div>
        </div>
      )}

      {detail.decisions.length > 0 && (
        <div className="mb-3.5">
          <div className="mb-1.5 text-[11px] font-extrabold uppercase tracking-wide text-slate-400">Decision log</div>
          {detail.decisions.map((d, i) => (
            <div key={i} className="border-b border-[#F4F5F8] py-1.5 text-[12.5px] text-slate-600 last:border-0">
              <b className="text-slate-800">{d.personRole.replace(/_/g, " ")}</b> — {d.decision.replace(/_/g, " ")}
              {d.note && ` · ${d.note}`} · {new Date(d.createdAt).toLocaleDateString()}
            </div>
          ))}
        </div>
      )}

      {outcome && (
        <div className={cn("mb-3.5 rounded-[12px] border px-3.5 py-3 text-[13px] font-bold", outcome.applied ? "border-[#C7F0DE] bg-[#ECFDF5] text-emerald-700" : "border-[#E0E7FF] bg-[#EEF2FF] text-[#3730A3]")}>
          {outcome.applied
            ? "Applied — an immutable amendment version was created and the learning profile updated atomically."
            : outcome.awaiting.length > 0
              ? `Recorded — awaiting ${outcome.awaiting.join(" and ")}.`
              : `Recorded — status: ${STATUS_LABEL[outcome.status] ?? outcome.status}.`}
        </div>
      )}

      {!readOnly && decidable && (
        <div className="flex flex-wrap gap-2 border-t border-[#F4F5F8] pt-3.5">
          <button type="button" disabled={busy} onClick={onApprove}
            className="rounded-[10px] bg-gradient-primary px-4 py-2.5 text-[12.5px] font-extrabold text-white shadow-purple disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
            {rec.requires?.consent ? "Approve & route for consent" : "Approve"}
          </button>
          <DetailBtn label="Suggest modification" disabled={busy} onClick={onModify} />
          <DetailBtn label="Defer to meeting" disabled={busy} onClick={onDefer} />
          <DetailBtn label="Request more evidence" disabled={busy} onClick={onRequestEvidence} />
          <DetailBtn label="Reject" disabled={busy} onClick={onReject} danger />
        </div>
      )}
    </div>
  );
}

function DetailBtn({ label, onClick, disabled, danger }: { label: string; onClick: () => void; disabled?: boolean; danger?: boolean }) {
  return (
    <button type="button" disabled={disabled} onClick={onClick}
      className={cn(
        "rounded-[10px] border px-3.5 py-2.5 text-[12.5px] font-extrabold disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
        danger ? "border-[#FECACA] bg-[#FEECEB] text-[#B91C1C] hover:bg-[#FEE2E2]" : "border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F8FAFC]",
      )}>
      {label}
    </button>
  );
}
