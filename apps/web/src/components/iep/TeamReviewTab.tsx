"use client";

import * as React from "react";
import { Check } from "lucide-react";
import * as api from "@/lib/api";
import type { IepApprovalState, IepTeamMemberState } from "@/lib/api";
import { cn } from "@/lib/cn";
import { useToast } from "@/components/primitives/Toast";
import { Modal } from "@/components/primitives/Modal";
import { ReviewStatusPill, CheckRow } from "./lifecycle";

/**
 * Team review tab (ADR 0010): roster with EXPLICIT authority per member
 * (consent is parent-only; caregivers are advisory), server-computed approval
 * chain, and the caller's decision actions. Membership/authority is enforced
 * server-side — a 403 surfaces as a toast, never a fabricated success.
 */
export function TeamReviewTab({
  learnerId,
  versionId,
  approval,
  readOnly,
  onChanged,
}: {
  learnerId: string;
  versionId: string | null;
  approval: IepApprovalState | null | undefined;
  readOnly: boolean;
  onChanged: () => void;
}) {
  const { toast } = useToast();
  const [busy, setBusy] = React.useState(false);
  const [reasonFor, setReasonFor] = React.useState<null | { decision: "changes_requested" | "declined"; title: string }>(null);
  const [reason, setReason] = React.useState("");

  const decide = async (authority: "review" | "approval", decision: string, why?: string) => {
    if (!versionId) return;
    setBusy(true);
    const res = await api.recordIepDecision(learnerId, { versionId, authority, decision, reason: why });
    setBusy(false);
    if (res.status === "success") {
      toast(res.data?.advanced ? `Recorded — workflow advanced to ${res.data.advanced.to.replace(/_/g, " ")}.` : "Decision recorded.", { tone: "success" });
      setReasonFor(null); setReason("");
      onChanged();
    } else {
      toast(res.error?.message ?? "The decision could not be recorded.", { tone: "error" });
    }
  };

  if (!approval || !versionId) {
    return (
      <div className="rounded-[16px] border border-[#EEF0F4] bg-white p-5 text-[13px] text-[#64748B] shadow-[0_4px_14px_rgba(15,23,42,0.03)]">
        Team review opens once a draft version exists for this IEP.
      </div>
    );
  }

  return (
    <div className="grid items-start gap-[18px] lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="rounded-[16px] border border-[#EEF0F4] bg-white p-5 shadow-[0_4px_14px_rgba(15,23,42,0.03)]">
        <div className="mb-1 font-heading text-base font-bold text-[#0F172A]">Team review</div>
        <p className="mb-3.5 text-[12.5px] text-[#94A3B8]">
          Advisory input and legal consent are different things — each member&apos;s authority is explicit.
          Policy: {approval.policy.name} v{approval.policy.version}.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-left">
            <thead>
              <tr className="border-b border-[#EEF0F4] text-[11px] font-extrabold uppercase tracking-wide text-[#94A3B8]">
                <th className="py-2.5 pr-3 font-extrabold">Member</th>
                <th className="py-2.5 pr-3 font-extrabold">Authority</th>
                <th className="py-2.5 pr-3 font-extrabold">Review status</th>
                <th className="py-2.5 font-extrabold">Signature</th>
              </tr>
            </thead>
            <tbody>
              {approval.members.map((m) => <MemberRow key={m.personId} m={m} />)}
            </tbody>
          </table>
        </div>

        {!readOnly && (
          <div className="mt-4 border-t border-[#F4F5F8] pt-3.5">
            <div className="mb-2 text-[11px] font-extrabold uppercase tracking-wide text-[#94A3B8]">Your decision on this version</div>
            <div className="flex flex-wrap gap-2">
              <ActionBtn label="Mark reviewed" disabled={busy} onClick={() => void decide("review", "reviewed")} />
              <ActionBtn label="Request changes…" disabled={busy} onClick={() => { setReason(""); setReasonFor({ decision: "changes_requested", title: "Request changes" }); }} />
              <ActionBtn label="Approve" tone="primary" disabled={busy} onClick={() => void decide("approval", "approved")} />
              <ActionBtn label="Decline…" tone="danger" disabled={busy} onClick={() => { setReason(""); setReasonFor({ decision: "declined", title: "Decline this version" }); }} />
              <ActionBtn label="Abstain" disabled={busy} onClick={() => void decide("approval", "abstained")} />
            </div>
            <p className="mt-2 text-[11.5px] text-[#94A3B8]">
              The server checks your team membership and authority for each action.
            </p>
          </div>
        )}
      </div>

      <div className="rounded-[16px] border border-[#EEF0F4] bg-white p-5 shadow-[0_4px_14px_rgba(15,23,42,0.03)] lg:sticky lg:top-[150px]">
        <div className="mb-3 font-heading text-[15px] font-bold text-[#0F172A]">Approval chain</div>
        <div className="flex flex-col" aria-live="polite">
          <CheckRow passed={approval.reviewersComplete} label="All required reviewers complete" />
          <CheckRow passed={approval.approversComplete} label={approval.unanimousMet ? "Approvals complete (unanimous)" : "Approvals complete"} detail={approval.declines > 0 ? `${approval.declines} decline(s) blocking` : undefined} />
          <CheckRow passed={approval.consentComplete} label="Parent consent recorded" />
          <CheckRow passed={approval.signaturesComplete} label="All required signatures on this exact version" />
          <CheckRow passed={approval.openBlockingDiscussions === 0} label="No open blocking discussions" detail={approval.openBlockingDiscussions > 0 ? `${approval.openBlockingDiscussions} open change request(s)` : undefined} />
        </div>
      </div>

      <Modal open={reasonFor !== null} onClose={() => setReasonFor(null)} title={reasonFor?.title}
        footer={
          <button type="button" disabled={busy || !reason.trim()}
            onClick={() => reasonFor && void decide(reasonFor.decision === "declined" ? "approval" : "review", reasonFor.decision, reason.trim())}
            className="w-full rounded-[11px] bg-gradient-primary px-4 py-2.5 text-[13px] font-extrabold text-white shadow-purple disabled:opacity-60">
            {reasonFor?.title}
          </button>
        }>
        <label className="block">
          <span className="mb-1 block text-xs font-bold text-muted-faint">Reason (required — shared with the team)</span>
          <textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)}
            className="w-full resize-y rounded-[10px] border border-subtle bg-surface px-3.5 py-2.5 text-[14px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary" />
        </label>
      </Modal>
    </div>
  );
}

function MemberRow({ m }: { m: IepTeamMemberState }) {
  return (
    <tr className="border-b border-[#F4F5F8] last:border-0">
      <td className="py-3 pr-3">
        <div className="flex items-center gap-2.5">
          <span className="grid size-8 shrink-0 place-items-center rounded-full text-[11px] font-extrabold text-white" style={{ background: m.avatarColor }}>
            {m.name.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase()}
          </span>
          <div>
            <div className="text-[13px] font-extrabold text-[#1E293B]">{m.name}</div>
            <div className="text-[11.5px] text-[#94A3B8]">{m.role.replace(/_/g, " ")}</div>
          </div>
        </div>
      </td>
      <td className="py-3 pr-3"><AuthorityLabel m={m} /></td>
      <td className="py-3 pr-3"><ReviewStatusPill status={m.reviewStatus} /></td>
      <td className="py-3">
        {m.signed ? (
          <span className="inline-flex items-center gap-1 text-[11.5px] font-extrabold text-emerald-600"><Check className="size-3.5" strokeWidth={2.6} aria-hidden /> Signed</span>
        ) : m.signatureRequired ? (
          <span className="text-[11.5px] font-extrabold text-[#B45309]">✍ Required</span>
        ) : (
          <span className="text-[11.5px] text-[#94A3B8]">Not required</span>
        )}
      </td>
    </tr>
  );
}

function AuthorityLabel({ m }: { m: IepTeamMemberState }) {
  // Authority is explicit per member (ADR 0010): consent is parent-only;
  // advisory members carry no consent or blocking weight.
  if (m.advisory) {
    return <span className="rounded-pill bg-[#F1F5F9] px-2.5 py-[3px] text-[11px] font-extrabold text-[#64748B]">Advisory — no consent authority</span>;
  }
  const parts: string[] = [];
  if (m.canConsent) parts.push(m.signatureRequired ? "Consent + sign" : "Consent");
  else {
    if (m.canApprove) parts.push("Approve");
    else if (m.canReview) parts.push("Review");
    if (m.signatureRequired) parts.push("sign");
  }
  return (
    <span className={cn("rounded-pill px-2.5 py-[3px] text-[11px] font-extrabold", m.canConsent ? "bg-[#FCE7F3] text-[#9D174D]" : "bg-[#E0E7FF] text-[#3730A3]")}>
      {parts.join(" + ") || "Member"}
    </span>
  );
}

function ActionBtn({ label, onClick, disabled, tone = "neutral" }: { label: string; onClick: () => void; disabled?: boolean; tone?: "neutral" | "primary" | "danger" }) {
  return (
    <button type="button" disabled={disabled} onClick={onClick}
      className={cn(
        "rounded-[10px] px-3.5 py-2.5 text-[12.5px] font-extrabold disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
        tone === "primary" && "bg-gradient-primary text-white shadow-purple",
        tone === "danger" && "border border-[#FECACA] bg-[#FEECEB] text-[#B91C1C] hover:bg-[#FEE2E2]",
        tone === "neutral" && "border border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F8FAFC]",
      )}>
      {label}
    </button>
  );
}
