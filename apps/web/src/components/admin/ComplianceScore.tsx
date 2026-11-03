"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { ArrowRight, BadgeCheck, CircleAlert, CircleSlash, ExternalLink, Info, TriangleAlert, X } from "lucide-react";
import {
  computeScore, effectiveStatus, isCustomerVisibleTier,
  type ComplianceControl, type ComplianceScore as Score, type ControlStatus,
} from "@aivo/admin-contracts/compliance";
import { useFocusTrap } from "@/lib/a11y/useFocusTrap";
import { cn } from "@/lib/cn";

/**
 * ComplianceScoreCard + MethodologyDrawer (admin design docs 06 §G / 07;
 * packet A9; journey DA-06; board 1h).
 *
 * A score whose method is invisible is a vibe, not a compliance posture — so
 * the drawer is not optional chrome: every score renders with "How this is
 * calculated" one tap away, listing included controls with weights, excluded
 * controls with why, the evidence rows behind each, what evidence is missing,
 * and when + with which calculation version the number was produced.
 *
 * Two rules enforced structurally:
 *   · a control with missing evidence renders `partial`, never silently green
 *     (effectiveStatus);
 *   · the PLATFORM tier never renders here — this component throws in
 *     development if handed one, and the customer console shows the
 *     "managed by AIVO" note with a trust-center link instead.
 */
export function ComplianceScoreCard({
  score,
  trustCenterHref = "https://trust.aivolearning.com",
  className,
}: {
  score: Score;
  trustCenterHref?: string;
  className?: string;
}) {
  const t = useTranslations("admin.compliance");
  const [drawerOpen, setDrawerOpen] = React.useState(false);

  if (!isCustomerVisibleTier(score.tier)) {
    // The platform score must never reach a customer browser (acceptance:
    // "score-never-platform"). Fail loudly in dev; render nothing in prod.
    if (process.env.NODE_ENV !== "production") {
      throw new Error("ComplianceScoreCard: the platform tier never renders in the customer app");
    }
    return null;
  }

  const value = score.value ?? computeScore(score.controls);

  return (
    <section aria-label={t("scoreTitle")} className={cn("rounded-card border border-default bg-card p-5 shadow-card", className)}>
      <div className="flex flex-wrap items-center gap-4">
        <div>
          {value === null ? (
            <p className="text-lg font-extrabold text-muted" title={t("scoreUnavailableHint")}>
              {t("scoreUnavailable")}
            </p>
          ) : (
            <p className="font-heading text-4xl font-bold leading-none text-ink">
              {value}
              <span className="text-lg text-muted">/100</span>
            </p>
          )}
          <p className="mt-1 text-xs font-semibold text-muted">
            {t("calculatedAt", { when: score.calculatedAt, version: score.calculationVersion })}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="ml-auto inline-flex items-center gap-1.5 rounded-pill border border-default px-3.5 py-2 text-xs font-extrabold text-ink-2 hover:bg-surface"
        >
          <Info className="size-4" aria-hidden />
          {t("methodology")}
        </button>
      </div>

      {/* Control roll-up strip: glyph + word, never colour alone. */}
      <ul className="mt-4 flex flex-wrap gap-1.5" aria-label={t("includedControls")}>
        {score.controls.filter((c) => c.status !== "excluded").map((control) => {
          const status = effectiveStatus(control);
          return (
            <li key={control.id}>
              <StatusChip status={status} label={control.labelKey} />
            </li>
          );
        })}
      </ul>

      <p className="mt-4 border-t border-subtle pt-3 text-xs font-semibold text-muted">
        {t("platformNote")}{" "}
        <a href={trustCenterHref} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 font-extrabold text-primary underline-offset-2 hover:underline">
          {t("platformLink")} <ExternalLink className="size-3" aria-hidden />
        </a>
      </p>

      {drawerOpen ? <MethodologyDrawer score={score} onClose={() => setDrawerOpen(false)} /> : null}
    </section>
  );
}

function StatusChip({ status, label }: { status: ControlStatus; label: string }) {
  const t = useTranslations("admin.compliance");
  const spec = {
    met: { icon: BadgeCheck, cls: "bg-emerald-50 text-emerald-700", text: t("statusMet") },
    partial: { icon: TriangleAlert, cls: "bg-amber-50 text-amber-800", text: t("statusPartial") },
    missing: { icon: CircleAlert, cls: "bg-red-50 text-error", text: t("statusMissing") },
    excluded: { icon: CircleSlash, cls: "bg-surface text-muted", text: t("statusExcluded") },
  }[status];
  const Icon = spec.icon;
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-pill px-2 py-0.5 text-xs font-extrabold", spec.cls)}>
      <Icon className="size-3 shrink-0" aria-hidden />
      {label}
      <span className="sr-only"> — {spec.text}</span>
    </span>
  );
}

export function MethodologyDrawer({ score, onClose }: { score: Score; onClose: () => void }) {
  const t = useTranslations("admin.compliance");
  const ref = useFocusTrap<HTMLDivElement>({ active: true, onClose });
  const included = score.controls.filter((c) => c.status !== "excluded");
  const excluded = score.controls.filter((c) => c.status === "excluded");

  return (
    <div role="dialog" aria-modal="true" aria-label={t("methodology")} className="fixed inset-0 z-[120] flex justify-end">
      <div className="absolute inset-0 bg-ink/40" onClick={onClose} />
      <div ref={ref} className="relative flex h-full w-full max-w-lg flex-col overflow-hidden border-l border-default bg-card shadow-modal">
        <header className="flex items-center gap-2 border-b border-subtle px-5 py-3.5">
          <h2 className="text-base font-extrabold text-ink">{t("methodology")}</h2>
          <span className="text-xs font-semibold text-muted">
            {t("calculatedAt", { when: score.calculatedAt, version: score.calculationVersion })}
          </span>
          <button type="button" onClick={onClose} aria-label={t("close")}
            className="ml-auto grid size-8 place-items-center rounded-full text-muted hover:bg-surface hover:text-ink">
            <X className="size-4" aria-hidden />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          <h3 className="text-xs font-extrabold uppercase tracking-[0.07em] text-muted">{t("includedControls")}</h3>
          <ul className="mt-2 space-y-2.5">
            {included.map((control) => (
              <ControlRow key={control.id} control={control} />
            ))}
          </ul>

          {excluded.length > 0 ? (
            <>
              <h3 className="mt-5 text-xs font-extrabold uppercase tracking-[0.07em] text-muted">{t("excludedControls")}</h3>
              <ul className="mt-2 space-y-1.5">
                {excluded.map((control) => (
                  <li key={control.id} className="rounded-xl border border-default bg-surface px-3.5 py-2 text-xs">
                    <span className="font-bold text-ink-2">{control.labelKey}</span>
                    {/* Exclusion is a decision — the reason renders, always. */}
                    <span className="ml-2 text-muted">{control.excludedReason}</span>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function ControlRow({ control }: { control: ComplianceControl }) {
  const t = useTranslations("admin.compliance");
  const status = effectiveStatus(control);
  return (
    <li className="rounded-xl border border-default bg-card px-3.5 py-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <StatusChip status={status} label={control.labelKey} />
        <span className="text-xs font-bold text-muted">{t("weight")} {control.weight}</span>
        {control.remediationHref && status !== "met" ? (
          <a href={control.remediationHref} className="ml-auto text-xs font-extrabold text-primary underline-offset-2 hover:underline">
        {t("remediate")} <ArrowRight className="ms-1 inline size-4" aria-hidden="true" />
          </a>
        ) : null}
      </div>
      <div className="mt-1.5 text-xs text-ink-2">
        <span className="font-extrabold text-muted">{t("evidence")}: </span>
        {control.evidence.length === 0 ? (
          <span className="text-muted">{t("noEvidence")}</span>
        ) : (
          control.evidence.map((e, i) => (
            <span key={i}>
              {i > 0 ? " · " : ""}
              {e.artifact} ({e.date}, {e.owner})
            </span>
          ))
        )}
      </div>
      {control.missingEvidence.length > 0 ? (
        <p className="mt-1 text-xs font-bold text-amber-800">
          {t("missingEvidence")}: {control.missingEvidence.join(", ")}
        </p>
      ) : null}
    </li>
  );
}
