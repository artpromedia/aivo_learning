import * as React from "react";
import { Check, X, Undo2 } from "lucide-react";
import { cn } from "@/lib/cn";
import { Pill } from "./Pill";
import { CONSENT_STATE_META } from "./tokens";
import type { ConsentWire } from "@/lib/api/iepCanonical";

const CONSENT_KIND_LABEL: Record<string, string> = {
  initial_evaluation: "Consent to initial evaluation",
  reevaluation: "Consent to reevaluation",
  initial_services: "Consent to initial services",
  amendment: "Consent to amendment",
  records_release: "Consent to release records",
  excusal: "Consent to member excusal",
  medicaid_billing: "Consent to Medicaid billing",
};

// Identical classes on both buttons — same size, weight, and border on
// EVERY state so grant/decline carry equal visual weight (04-components.md
// ConsentControl rule: "grant and decline are visually equal; no default
// selection; no dark patterns"). Color differs only enough to name the
// action, never to bias it toward one outcome.
const decisionButtonBase =
  "inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-input border-2 px-4 text-[13.5px] font-extrabold " +
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C4B5FD] focus-visible:ring-offset-2 disabled:opacity-60";

export interface ConsentControlProps {
  consent: ConsentWire;
  onGrant: () => void | Promise<void>;
  onDecline: () => void | Promise<void>;
  onRevoke?: (reason: string) => void | Promise<void>;
  busy?: boolean;
}

export function ConsentControl({ consent, onGrant, onDecline, onRevoke, busy }: ConsentControlProps) {
  const [revokeReason, setRevokeReason] = React.useState("");
  const [revoking, setRevoking] = React.useState(false);
  const meta = CONSENT_STATE_META[consent.state] ?? CONSENT_STATE_META.pending;
  const kindLabel = CONSENT_KIND_LABEL[consent.kind] ?? consent.kind;

  return (
    <div className="rounded-input border border-default bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="text-[14px] font-extrabold text-ink">{kindLabel}</div>
        <Pill visual={meta} />
      </div>
      <p className="mt-1.5 text-[13px] leading-relaxed text-muted">{consent.consentText}</p>

      {/* C7 binding truthfulness: a consent collected for one recommendation
          is bound to THAT change and the plan version it was drafted
          against — it never doubles as approval for anything else. */}
      {consent.linkedRecommendationId && (
        <p className="mt-1.5 rounded-md bg-[#FAF8FE] px-2.5 py-1.5 text-[12px] font-bold text-[#5B21B6]" data-consent-binding={consent.linkedRecommendationId}>
          For this specific change only — this consent is bound to one proposed change
          {consent.versionId ? " and the plan version it was drafted against" : ""}. It is never reused
          for a different proposal.
        </p>
      )}

      {consent.state === "pending" && (
        <div className="mt-3.5 flex flex-col gap-2 sm:flex-row" role="group" aria-label={`Decision for ${kindLabel}`}>
          <button
            type="button"
            className={cn(decisionButtonBase, "border-emerald-600 text-emerald-700 hover:bg-emerald-50")}
            style={{ borderColor: "#047857", color: "#047857" }}
            onClick={() => void onGrant()}
            disabled={busy}
          >
            <Check className="size-4" aria-hidden /> Grant consent
          </button>
          <button
            type="button"
            className={cn(decisionButtonBase, "border-slate-500 text-slate-700 hover:bg-slate-50")}
            style={{ borderColor: "#475569", color: "#334155" }}
            onClick={() => void onDecline()}
            disabled={busy}
          >
            <X className="size-4" aria-hidden /> Decline
          </button>
        </div>
      )}

      {consent.state === "granted" && onRevoke && (
        <div className="mt-3.5">
          {!revoking ? (
            <button
              type="button"
              className="inline-flex items-center gap-1.5 text-[12.5px] font-extrabold text-muted underline decoration-dotted underline-offset-2 hover:text-ink"
              onClick={() => setRevoking(true)}
            >
              <Undo2 className="size-3.5" aria-hidden /> Revoke this consent
            </button>
          ) : (
            <div className="rounded-md border border-default bg-surface p-3">
              <label htmlFor={`revoke-reason-${consent.id}`} className="block text-[12px] font-bold text-ink-2">
                Reason for revoking (required)
              </label>
              <textarea
                id={`revoke-reason-${consent.id}`}
                className="mt-1 w-full rounded-md border border-default bg-card p-2 text-[13px]"
                rows={2}
                value={revokeReason}
                onChange={(e) => setRevokeReason(e.target.value)}
              />
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  className="rounded-input border border-error px-3 py-1.5 text-[12.5px] font-extrabold text-error disabled:opacity-60"
                  disabled={!revokeReason.trim() || busy}
                  onClick={() => void onRevoke(revokeReason.trim())}
                >
                  Confirm revoke
                </button>
                <button
                  type="button"
                  className="rounded-input border border-default px-3 py-1.5 text-[12.5px] font-extrabold text-muted"
                  onClick={() => setRevoking(false)}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
