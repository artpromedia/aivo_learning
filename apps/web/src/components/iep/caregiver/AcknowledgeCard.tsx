"use client";

/**
 * AcknowledgeCard — the caregiver's advisory acknowledgement of the current
 * IEP version (ADR 0010). Acknowledging records that the caregiver has SEEN
 * the plan — it is explicitly NOT approval and NOT consent; those authorities
 * stay with the team and the parent, and no approve/consent/sign control ever
 * renders here. The decision binds to the exact version id server-side.
 */

import * as React from "react";
import { AlertTriangle, BookOpenCheck, CheckCircle2 } from "lucide-react";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { Card } from "@/components/primitives/Card";
import { useToast } from "@/components/primitives/Toast";

export function AcknowledgeCard({ learnerId }: { learnerId: string }) {
  const { toast } = useToast();
  const team = useResult(() => api.getIepTeam(learnerId), [learnerId]);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const [done, setDone] = React.useState(false);

  // No IEP (or no version yet) → nothing to acknowledge; render nothing
  // rather than a control with no target.
  const versionId = team.data?.currentVersionId || "";
  if (team.status !== "success" || !versionId) return null;

  const acknowledge = async () => {
    setBusy(true);
    setError("");
    const res = await api.recordIepDecision(learnerId, { versionId, authority: "acknowledgement", decision: "acknowledged" });
    setBusy(false);
    if (res.status === "success") {
      setDone(true);
      toast("Acknowledgement recorded.", { tone: "success" });
    } else {
      setError(res.error?.message || "Couldn't record that. Try again.");
    }
  };

  return (
    <Card className="rounded-[22px]">
      <div className="flex items-center gap-2">
        <BookOpenCheck className="size-[18px] text-primary" aria-hidden />
        <h3 className="font-heading text-[17px] font-semibold text-ink">Acknowledge you&rsquo;ve read this plan</h3>
      </div>
      <p className="mt-1.5 text-[13px] leading-[1.65] text-ink-2">
        Acknowledging means you&rsquo;ve seen the current plan — it is <strong>not</strong> approval and <strong>not</strong> consent.
        Those decisions stay with the team and the parent.
      </p>
      {done ? (
        <p role="status" className="mt-3 inline-flex items-center gap-1.5 rounded-[12px] bg-emerald-50 px-3.5 py-2.5 text-[13px] font-extrabold text-emerald-700">
          <CheckCircle2 className="size-4" aria-hidden /> Recorded — thank you for reading along.
        </p>
      ) : (
        <button
          type="button"
          disabled={busy}
          onClick={() => void acknowledge()}
          className="mt-3 inline-flex min-h-[44px] items-center gap-1.5 rounded-pill border-[1.5px] border-primary-light/60 bg-card px-5 text-[13.5px] font-extrabold text-primary hover:bg-primary/5 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          <BookOpenCheck className="size-4" aria-hidden /> Acknowledge
        </button>
      )}
      {error && (
        <p role="alert" className="mt-2.5 flex items-start gap-2 rounded-[12px] bg-rose-50 px-3.5 py-2.5 text-[13px] font-bold text-rose-700">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden /> {error}
        </p>
      )}
    </Card>
  );
}
