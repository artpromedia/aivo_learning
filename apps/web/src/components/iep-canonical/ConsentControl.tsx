import * as React from "react";
import { useTranslations } from "next-intl";
import { Check, X, Undo2 } from "lucide-react";
import { cn } from "@/lib/cn";
import { Pill } from "./Pill";
import { CONSENT_STATE_META } from "./tokens";
import { CONSENT_STATES_WITH_LABEL } from "@/lib/iep/consentBindingView";
import type { ConsentWire } from "@/lib/api/iepCanonical";

/**
 * The consent kinds this control has reviewed copy for
 * (`familyIep.decide.consent.control.kind.*`, translated in every catalog).
 * A kind the catalog does not know renders as its raw wire value rather
 * than as a guessed label.
 */
const CONSENT_KINDS_WITH_LABEL = new Set([
  "initial_evaluation",
  "reevaluation",
  "initial_services",
  "amendment",
  "records_release",
  "excusal",
  "medicaid_billing",
]);

/**
 * The state pill's visual (glyph + colours from `CONSENT_STATE_META`) with
 * its WORD from the catalog (`familyIep.decide.consent.control.state.*`,
 * translated in every catalog — D01 fix round 3, verify-2 F1: the state pill
 * was the one word inside this component still rendered from the English
 * `CONSENT_STATE_META.label`). Shared by this control and the family
 * record's prior-consent rows, so the glyph + word pairing (never colour
 * alone) stays one thing. A state the catalog does not know
 * (`CONSENT_STATES_WITH_LABEL`, shared with mobile) renders as an UNKNOWN
 * state (`state.unknown`, neutral glyph + colours) — never as its raw wire
 * value and never as a guessed known state.
 */
export function consentStateVisual(state: string, t: (key: string) => string) {
  if (!CONSENT_STATES_WITH_LABEL.has(state)) return { glyph: "◌", label: t("state.unknown"), text: "#475569", bg: "#F1F5F9" };
  return { ...CONSENT_STATE_META[state], label: t(`state.${state}`) };
}

// Identical classes on both buttons — same size, weight, and border on
// EVERY state so grant/decline carry equal visual weight (04-components.md
// ConsentControl rule: "grant and decline are visually equal; no default
// selection; no dark patterns"). Color differs only enough to name the
// action, never to bias it toward one outcome.
const decisionButtonBase =
  "inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-input border-2 px-4 text-[13.5px] font-extrabold " +
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300 focus-visible:ring-offset-2 disabled:opacity-60";

export interface ConsentControlProps {
  consent: ConsentWire;
  onGrant: () => void | Promise<void>;
  onDecline: () => void | Promise<void>;
  onRevoke?: (reason: string) => void | Promise<void>;
  busy?: boolean;
}

export function ConsentControl({ consent, onGrant, onDecline, onRevoke, busy }: ConsentControlProps) {
  // All copy through next-intl (D01 handoff rule: no hard-coded copy in the
  // named components) — shared by the family consent page and the plan's
  // current record, so both surfaces name the controls identically.
  const t = useTranslations("familyIep.decide.consent.control");
  const [revokeReason, setRevokeReason] = React.useState("");
  const [revoking, setRevoking] = React.useState(false);
  const meta = consentStateVisual(consent.state, t);
  const kindLabel = CONSENT_KINDS_WITH_LABEL.has(consent.kind) ? t(`kind.${consent.kind}`) : consent.kind;

  return (
    // `aria-busy` / `data-consent-busy`: the page-wide in-flight lock is
    // VISIBLE on every control (D01 fix round 3, verify-2 F2) — a click that
    // cannot go out is a disabled button, never a silently dropped one.
    <div className="rounded-input border border-default bg-card p-4" aria-busy={busy || undefined} data-consent-busy={busy ? "true" : undefined}>
      <div className="flex items-start justify-between gap-3">
        <div className="text-[14px] font-extrabold text-ink">{kindLabel}</div>
        <Pill visual={meta} />
      </div>
      <p className="mt-1.5 text-[13px] leading-relaxed text-muted">{consent.consentText}</p>

      {/* C7 binding truthfulness: a consent collected for one recommendation
          is bound to THAT change and the plan version it was drafted
          against — it never doubles as approval for anything else. */}
      {consent.linkedRecommendationId && (
        <p className="mt-1.5 rounded-md bg-[#FAF8FE] px-2.5 py-1.5 text-[12px] font-bold text-violet-800" data-consent-binding={consent.linkedRecommendationId}>
          {consent.versionId ? t("bindingNoteVersioned") : t("bindingNote")}
        </p>
      )}

      {consent.state === "pending" && (
        <div className="mt-3.5 flex flex-col gap-2 sm:flex-row" role="group" aria-label={t("decisionGroup", { kind: kindLabel })}>
          <button
            type="button"
            className={cn(decisionButtonBase, "border-emerald-600 text-emerald-700 hover:bg-emerald-50")}
            style={{ borderColor: "#047857", color: "#047857" }}
            onClick={() => void onGrant()}
            disabled={busy}
          >
            <Check className="size-4" aria-hidden /> {t("grant")}
          </button>
          <button
            type="button"
            className={cn(decisionButtonBase, "border-slate-500 text-slate-700 hover:bg-slate-50")}
            style={{ borderColor: "var(--slate-600)", color: "var(--slate-700)" }}
            onClick={() => void onDecline()}
            disabled={busy}
          >
            <X className="size-4" aria-hidden /> {t("decline")}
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
              <Undo2 className="size-3.5" aria-hidden /> {t("revoke")}
            </button>
          ) : (
            <div className="rounded-md border border-default bg-surface p-3">
              <label htmlFor={`revoke-reason-${consent.id}`} className="block text-[12px] font-bold text-ink-2">
                {t("revokeReason")}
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
                  {t("confirmRevoke")}
                </button>
                <button
                  type="button"
                  className="rounded-input border border-default px-3 py-1.5 text-[12.5px] font-extrabold text-muted"
                  onClick={() => setRevoking(false)}
                >
                  {t("cancel")}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
