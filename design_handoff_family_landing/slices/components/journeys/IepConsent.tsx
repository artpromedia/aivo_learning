"use client";
import { useTranslations } from "next-intl";
import type { IepState } from "../../lib/types";
import { Button } from "../_primitives";

/** Consent is bound to one recommendation id AND one base plan version. If the plan
 *  advances, the request goes stale rather than applying to the wrong version (A08). */
const REC = { learner: "Mia Ellis", plan: "IEP 2026 · Reading fluency", version: "v4 (active)", rec: "REC-2291",
  evidence: "3 progress checks over 4 weeks, all above the current target", proposer: "Ms. Rivera (Special Education Teacher)",
  recommendation: "Increase reading-goal target from 80 to 90 words per minute" };

const STATES: Record<IepState, { tagKey: string; color: string; bg: string; actionable: boolean; msg: string }> = {
  requested: { tagKey: "iepTagRequested", color: "var(--aivo-primary)", bg: "rgba(124,58,237,.08)", actionable: true, msg: "You are being asked to approve one specific change, tied to recommendation REC-2291 on version v4." },
  granted: { tagKey: "iepTagGranted", color: "var(--aivo-success)", bg: "#ECFDF5", actionable: false, msg: "You approved this exact change. It is queued to apply to version v4." },
  declined: { tagKey: "iepTagDeclined", color: "var(--fg-3)", bg: "#F1F5F9", actionable: false, msg: "You declined this change. Nothing was applied and the goal target is unchanged." },
  expired: { tagKey: "iepTagExpired", color: "var(--aivo-warning)", bg: "#FFFBEB", actionable: false, msg: "This consent request expired before a decision was recorded." },
  revoked: { tagKey: "iepTagRevoked", color: "var(--aivo-error)", bg: "#FEF2F2", actionable: false, msg: "Consent was revoked. The amendment will not apply and any pending apply is halted." },
  stale: { tagKey: "iepTagStale", color: "var(--aivo-warning)", bg: "#FFFBEB", actionable: false, msg: "The plan moved to v5 while you were reviewing. This request was bound to v4, so it can no longer apply as-is." },
  waiting: { tagKey: "iepTagWaiting", color: "var(--aivo-info)", bg: "#EFF6FF", actionable: false, msg: "A required measurement review must complete before this change can be applied." },
  failed: { tagKey: "iepTagFailed", color: "var(--aivo-error)", bg: "#FEF2F2", actionable: false, msg: "Your consent was recorded, but applying the amendment failed. The goal target is still unchanged." },
  applied: { tagKey: "iepTagApplied", color: "var(--aivo-success)", bg: "#ECFDF5", actionable: false, msg: "The reading-goal target is now 90 wpm on version v5, tied to your consent for REC-2291." },
};

export function IepConsent({ state = "requested", onGrant, onDecline }: { state?: IepState; onGrant?: () => void; onDecline?: () => void }) {
  const t = useTranslations("journeys");
  const s = STATES[state];
  const rows: [string, string][] = [
    [t("iepLearner"), REC.learner], [t("iepPlan"), REC.plan], [t("iepAppliesTo"), REC.version],
    [t("iepRec"), REC.rec], [t("iepEvidence"), REC.evidence], [t("iepProposedBy"), REC.proposer],
  ];
  return (
    <section className="min-h-[560px] bg-slate-50 p-8.5">
      <div className="mx-auto max-w-[600px] overflow-hidden rounded-card border border-slate-200/70 bg-white shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/70 px-6.5 py-5.5">
          <div><p className="mb-1 text-xs font-extrabold uppercase tracking-[.12em] text-primary">{t("iepEyebrow")}</p>
          <h2 className="font-heading text-[22px] font-bold text-ink">{t("iepTitle")}</h2></div>
          <span className="inline-flex items-center rounded-pill px-3 py-1.25 text-xs font-extrabold" style={{ color: s.color, background: s.bg }}>{t(s.tagKey)}</span>
        </div>
        <div className="px-6.5 py-6">
          <div className="rounded-input p-3.25 text-[13px] font-bold leading-snug" style={{ background: s.bg, border: `1px solid ${s.color}`, color: s.color }}>{s.msg}</div>
          <div className="my-5 overflow-hidden rounded-input border border-slate-200/70">
            <div className="border-b border-violet-100 bg-violet-50 px-4.5 py-4">
              <div className="mb-1.5 text-[11px] font-extrabold uppercase tracking-[.06em] text-primary-dark">{t("iepProposedChange")}</div>
              <div className="font-heading text-[16.5px] font-bold leading-tight text-ink">{REC.recommendation}</div>
            </div>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2.5 px-4.5 py-4 text-[13px]">
              {rows.map(([k, v]) => (<div key={k} className="contents"><dt className="font-bold text-muted">{k}</dt><dd className="font-semibold text-ink">{v}</dd></div>))}
            </dl>
          </div>
          <div className="mb-5 flex items-start gap-2.25 rounded-[12px] border border-slate-200/70 bg-slate-50 px-3.5 py-3">
            <span className="text-[15px]">🔒</span><span className="text-[12.5px] leading-snug text-ink-2">{t("iepScope", { version: REC.version })}</span>
          </div>
          {s.actionable && (
            <div className="flex gap-3">
              <Button onClick={onGrant} className="flex-1 py-3.25 text-[15px]">{t("iepGrant")}</Button>
              <Button variant="outline" onClick={onDecline} className="px-5.5 py-3.25 text-[15px]">{t("iepDecline")}</Button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
