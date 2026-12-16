"use client";

import { useLocale, useTranslations } from "next-intl";
import { SponsorVoucher } from "./SponsorVoucher";
import { FamilyTrialButton } from "./FamilyTrialButton";
import * as React from "react";
import { FAMILY_TRIAL_OFFER_VERSION, PLAN_CATALOG } from "@aivo/billing-entitlements";
import * as api from "@/lib/api";
import type { LearnerSubjectsInfo } from "@/lib/contracts/types";
import { useResult } from "@/lib/api/useResult";
import { Card } from "@/components/primitives/Card";
import { Button } from "@/components/primitives/Button";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { CouponRedemptionCard } from "@/components/parent/CouponRedemptionCard";
import { FocusAddonCard } from "@/components/parent/FocusAddonCard";
import { useCheckoutRedirect } from "./billing/useCheckoutRedirect";
import { useErrorText } from "@/lib/errors/useErrorText";

function formatLocalDateTime(iso: string | null | undefined, locale: string): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  try {
    return new Intl.DateTimeFormat(locale, { dateStyle: "long", timeStyle: "short" }).format(date);
  } catch {
    return date.toLocaleString();
  }
}

/**
 * Parent-facing, learner-scoped plan & Pro subject management.
 *
 * Reachable from the upgrade email deep link
 * (/parent/billing/upgrade?learnerId=…&plan=…). Shows the learner's plan,
 * Free weekly usage, the Pro additional-subject picker (exactly two; the
 * server is authoritative), and per-learner checkout CTAs.
 */
export function LearnerPlanManager({
  learnerId,
  tenantId,
  targetPlan,
  voucherCode,
}: {
  learnerId: string;
  tenantId?: string;
  voucherCode?: string;
  targetPlan?: "pro" | "premium";
}) {
  const tv = useTranslations("familyVoucher");
  const td = useTranslations("billing.household.downgrade");
  const tf = useTranslations("billing.familyTrial");
  const tb = useTranslations("mobile.pages.billing");
  const tErrors = useTranslations("errors");
  const errorText = useErrorText();
  const locale = useLocale();
  const plan = useResult(() => api.getLearnerPlan(learnerId), [learnerId]);
  const usage = useResult(() => api.getLearnerUsage(learnerId), [learnerId]);
  const subjects = useResult(() => api.getLearnerSubjects(learnerId), [learnerId]);
  // All hooks must run before any early return (react-hooks/rules-of-hooks):
  // the checkout UI state is declared here, above the loading/error guards.
  const [checkoutBusy, setCheckoutBusy] = React.useState<"pro" | "premium" | null>(null);
  const resetCheckout = React.useCallback(() => setCheckoutBusy(null), []);
  const checkoutRedirect = useCheckoutRedirect(learnerId, tenantId, resetCheckout);
  const [checkoutError, setCheckoutError] = React.useState<string | null>(null);
  const [reservedCouponCode, setReservedCouponCode] = React.useState<string | null>(null);
  // Per-plan trial/price consent — the checkout CTA stays disabled until the
  // parent explicitly accepts the terms for THAT plan.
  const [consent, setConsent] = React.useState<{ pro: boolean; premium: boolean }>({ pro: false, premium: false });

  if (plan.status === "loading") return <Loading label="Loading plan…" />;
  if (plan.status === "error" || !plan.data) {
    return (
      <ErrorState
        title={tb("learnerPlanLoadFailed")}
        headingLevel={2}
        body={errorText(plan.error, tErrors("unavailable"))}
        code={plan.error?.code}
        onRetry={plan.reload}
      />
    );
  }
  const p = plan.data;
  const limitMins =
    usage.status === "success" && usage.data?.weeklyLimitSeconds != null
      ? Math.round(usage.data.weeklyLimitSeconds / 60)
      : null;
  const usedMins =
    usage.status === "success" && usage.data ? Math.round(usage.data.usedSeconds / 60) : 0;
  const pct = limitMins ? Math.min(100, Math.round((usedMins / limitMins) * 100)) : 0;
  const periodEndDate = p.currentPeriodEnd ? new Date(p.currentPeriodEnd).toLocaleDateString(locale) : null;
  const periodEndDateTime = formatLocalDateTime(p.currentPeriodEnd, locale);
  const canManage = p.canManagePlan !== false;
  const hasSeparateCoverage = p.sponsorshipType === "enterprise";

  async function checkout(planId: "pro" | "premium") {
    if (!tenantId || !consent[planId] || !canManage || hasSeparateCoverage) return;
    setCheckoutError(null);
    setCheckoutBusy(planId);
    const sel =
      subjects.status === "success" ? (subjects.data?.selectedSubjects.map((s) => s.id) ?? []) : [];
    const finishCheckout = checkoutRedirect.begin();
    const res = await api.startLearnerCheckout(tenantId, {
      planId,
      learnerId,
      selectedSubjects: sel,
      // The parent's REAL consent from the checkbox above — never hardcoded.
      termsAccepted: consent[planId],
      ...(reservedCouponCode ? { couponCode: reservedCouponCode } : {}),
    });
    if (res.status === "success" && res.data?.checkoutUrl) {
      finishCheckout(res.data.checkoutUrl, res.data.unappliedDiscount);
      return; // stay busy until navigation or dismissal
    }
    // Fail LOUD: never leave the parent staring at an unresponsive button.
    setCheckoutBusy(null);
    setCheckoutError(
      res.error?.message ??
        "Checkout is unavailable right now. Please try again or contact support.",
    );
  }

  const upgradeTargets: ("pro" | "premium")[] =
    hasSeparateCoverage
      ? []
      : p.planId === "free" || p.isFamilyTrial
        ? ["pro", "premium"]
        : p.planId === "pro"
          ? ["premium"]
          : [];

  return (
    <div className="flex flex-col gap-4">
      <Card padding="lg">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-xs font-bold uppercase tracking-wide text-muted">Current plan</div>
            <div className="font-heading text-xl font-bold text-ink">{p.displayName}</div>
            <div className="text-sm text-muted">{p.isFamilyTrial ? tf("freeDuringTrial") : p.priceLabel}</div>
          </div>
          <span className="rounded-pill bg-surface px-3 py-1 text-xs font-bold text-muted-strong">
            {p.status === "trialing" ? tb("trial") : p.status}
          </span>
        </div>
        {p.status === "trialing" && (
          <p className="mt-3 text-sm font-semibold text-sky-700">
            {p.isFamilyTrial
              ? tf("activeNotice", {
                  plan: p.displayName,
                  endsAt: periodEndDateTime ?? periodEndDate ?? tb("trialEndFallback"),
                })
              : tb("trialNote", { date: periodEndDate ?? tb("trialEndFallback") })}
          </p>
        )}
        {p.cancelAtPeriodEnd && (
          <p className="mt-3 text-sm font-semibold text-amber-700">
            {tb("cancelNote", { date: periodEndDate ?? tb("currentPeriodFallback") })}
          </p>
        )}
        {hasSeparateCoverage && (
          <div
            data-testid="sponsor-coverage-summary"
            className="mt-3 space-y-2 rounded-xl border border-default bg-surface p-3.5 text-sm"
          >
            <p className="font-semibold text-ink">
              {tv("coverage", { name: p.sponsor?.name ?? tv("organization"), tier: p.sponsor?.tierDisplayName ?? p.displayName })}
            </p>
            {p.collaborationLimits && (
              <p className="text-muted">
                {tv("seats", Object.fromEntries(Object.entries(p.collaborationLimits).map(([role, count]) => [role, count ?? tv("unlimited")])))}
              </p>
            )}
            <div className="border-t border-default pt-2">
              <div className="text-xs font-bold uppercase tracking-wide text-muted">
                {tv("privacyTitle")}
              </div>
              <p className="mt-0.5 text-muted">
                {p.sponsor?.whatSponsorSees === "consented_summary"
                  ? tv("consented", { name: p.sponsor.name })
                  : tv("privacy")}
              </p>
              {p.sponsor?.termEndsAt && (
                <p className="mt-1 text-xs text-muted">
                  {tv("term", { date: new Date(p.sponsor.termEndsAt).toLocaleDateString(locale) })}
                </p>
              )}
            </div>
          </div>
        )}
        {!canManage && !hasSeparateCoverage && (
          <p className="mt-3 text-sm text-muted">{tf("coParentNotice")}</p>
        )}
      </Card>

      {usage.status === "success" && usage.data?.usageLimited && limitMins != null && (
        <Card padding="lg">
          <div className="mb-2 flex justify-between text-sm">
            <span className="font-bold text-ink">This week&apos;s learning time</span>
            <span className="text-muted">
              {usedMins} / {limitMins} min
            </span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-surface">
            <div className="h-full rounded-action bg-action" style={{ width: `${pct}%` }} />
          </div>
          {usage.data.resetsAt && (
            <div className="mt-2 text-xs text-muted-faint">
              Resets {new Date(usage.data.resetsAt).toLocaleDateString()}
            </div>
          )}
        </Card>
      )}

      {/* Weekly usage metering lives in billing-svc; without it the rest of this
          page still renders real local plan state — say so instead of erroring. */}
      {usage.status === "error" && (
        <Card padding="lg">
          <p className="text-sm text-muted">
            Weekly usage tracking isn&apos;t available right now. Your plan and subjects below are
            up to date.
          </p>
        </Card>
      )}

      {p.planId === "pro" && subjects.status === "success" && subjects.data && (
        <ProSubjectPicker
          learnerId={learnerId}
          data={subjects.data}
          onSaved={() => subjects.reload()}
        />
      )}

      {canManage && !hasSeparateCoverage && p.planId === "premium" && !p.isFamilyTrial && !p.cancelAtPeriodEnd && (
        <Card padding="lg">
          <h2 className="font-heading text-base font-bold text-ink">{td("title")}</h2>
          <p className="my-2 text-sm text-muted">{td("impact")}</p>
          <Button disabled={checkoutBusy !== null} onClick={async () => {
            setCheckoutBusy("pro"); setCheckoutError(null);
            const result = await api.reviewLearnerDowngrade(learnerId);
            if (result.status === "success" && result.data?.portalUrl) {
              window.location.assign(result.data.portalUrl);
              return;
            }
            setCheckoutBusy(null);
            setCheckoutError(td("unavailable"));
          }}>{td("review")}</Button>
          {checkoutError && <p role="alert">{checkoutError}</p>}
        </Card>
      )}

      {upgradeTargets.length > 0 && tenantId && canManage && (
        <Card padding="lg">
          <div className="mb-1 font-heading text-base font-bold text-ink">Upgrade options</div>
          <p className="mb-3 text-sm text-muted">
            Pro adds two subjects you choose. Premium unlocks all 14 tutors, including Speech and
            Social-Emotional learning.
          </p>
          <div className="flex flex-col gap-3">
            {upgradeTargets.map((planId) => {
              // Trial terms + price come from the canonical catalog — never a
              // hardcoded amount.
              const def = PLAN_CATALOG[planId];
              const price = def.amountCents != null ? `$${(def.amountCents / 100).toFixed(2)}` : def.displayName;
              const agreed = consent[planId];
              return (
                <div
                  key={planId}
                  data-testid={`billing-plan-${planId}`}
                  aria-selected={targetPlan === planId}
                  className={[
                    "rounded-xl border p-4",
                    targetPlan === planId ? "border-action" : "border-default",
                  ].join(" ")}
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div className="font-heading text-base font-bold text-ink">{def.displayName}</div>
                    <div className="text-sm font-bold text-ink">
                      {price}
                      <span className="text-xs font-semibold text-muted">/learner/month</span>
                    </div>
                  </div>
                  {p.planId === "free" && p.offerVersion === FAMILY_TRIAL_OFFER_VERSION && (
                    <FamilyTrialButton
                      key={learnerId + planId}
                      learnerId={learnerId}
                      planId={planId}
                      canManagePlan={canManage}
                      hasSeparateCoverage={hasSeparateCoverage}
                      onContinue={plan.reload}
                    />
                  )}
                  {def.trialDays > 0 && (
                    <p className="mt-1 text-xs text-muted">
                      {def.requiresPaymentMethodForTrial
                        ? `${def.trialDays}-day free trial — card required, you won't be charged until the trial ends.`
                        : `${def.trialDays}-day free trial — no card required to start.`}
                    </p>
                  )}
                  <label className="mt-2.5 flex items-start gap-2.5 text-sm font-semibold text-ink">
                    <input
                      type="checkbox"
                      checked={agreed}
                      disabled={checkoutBusy !== null}
                      onChange={(e) => setConsent((c) => ({ ...c, [planId]: e.target.checked }))}
                      className="mt-0.5 size-4 shrink-0 accent-action"
                    />
                    <span>
                      {def.trialDays > 0 && !def.requiresPaymentMethodForTrial
                        ? `I agree to start a ${def.trialDays}-day free trial for this learner. No card is needed now; ${price}/learner/month applies only if I add a payment method and continue after the trial.`
                        : def.trialDays > 0
                          ? `I agree that my card will be charged ${price}/learner/month when my ${def.trialDays}-day trial ends unless I cancel.`
                          : `I agree to be charged ${price}/learner/month for this learner until I cancel.`}
                    </span>
                  </label>
                  <div className="mt-3">
                    <Button
                      onClick={() => checkout(planId)}
                      disabled={!agreed || checkoutBusy !== null}
                      variant={targetPlan === planId ? "primary" : "secondary"}
                      // §04.7: the deep link's target plan is the selected plan,
                      // and its checkout button is the surface's primary CTA.
                      {...(targetPlan === planId
                        ? { "data-testid": "billing-cta", "data-record": planId }
                        : {})}
                    >
                      {checkoutBusy === planId
                        ? "Starting checkout…"
                        : `Upgrade to ${planId === "pro" ? "Pro" : "Premium"}`}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
          {checkoutRedirect.dialog}
          {checkoutError && (
            <p role="alert" className="mt-3 text-sm font-semibold text-error">
              {checkoutError}
            </p>
          )}
        </Card>
      )}

      {/* AIVO Focus add-on — its own card, visually separate from the plan
          tiers above (never a fourth pricing column). Purchase/cancel is
          fully independent of the plan; enterprise-sponsored learners get
          Focus via contract, so the consumer card hides for them. */}
      {tenantId && p.sponsorshipType !== "enterprise" && (
        <FocusAddonCard learnerId={learnerId} tenantId={tenantId} />
      )}

      {/* Pilot / promo code entry. Redemption is tenant-scoped server-side;
          a PROVISIONING (pilot) code activates the entitlement immediately,
          so we don't gate this on the current plan. Hidden for org-sponsored
          learners, whose access is managed by the sponsoring organization. */}
      {tenantId && p.sponsorshipType !== "enterprise" && (
        <>
          {canManage && <SponsorVoucher key={learnerId} learnerId={learnerId} refresh={plan.reload} initialCode={voucherCode} />}
          <CouponRedemptionCard
            tenantId={tenantId}
            onDiscountReserved={(reservedCode) => setReservedCouponCode(reservedCode)}
          />
        </>
      )}
    </div>
  );
}

function ProSubjectPicker({
  learnerId,
  data,
  onSaved,
}: {
  learnerId: string;
  data: LearnerSubjectsInfo;
  onSaved: () => void;
}) {
  const initial = data.selectedSubjects.map((s) => s.id);
  const [pending, setPending] = React.useState<string[]>(initial);
  const [saving, setSaving] = React.useState(false);
  const [saveError, setSaveError] = React.useState<string | null>(null);
  const initialKey = initial.slice().sort().join(",");
  React.useEffect(() => {
    setPending(data.selectedSubjects.map((s) => s.id));
    // re-init when the saved selection changes
  }, [initialKey]);

  const limit = data.selectableSubjectLimit;
  const set = new Set(pending);

  function toggle(id: string) {
    setPending((prev) => {
      const cur = new Set(prev);
      if (cur.has(id)) cur.delete(id);
      else if (cur.size < limit) cur.add(id);
      return [...cur];
    });
  }

  const changed = [...set].sort().join(",") !== initialKey;

  async function save() {
    setSaving(true);
    setSaveError(null);
    const res = await api.setLearnerSubjects(learnerId, pending);
    setSaving(false);
    if (res.status === "success") {
      // Only claim saved once the server confirmed the write.
      onSaved();
      return;
    }
    // Fail LOUD: surface the server's rejection (400/403/409/503) instead of
    // silently reloading as if the selection had been applied.
    setSaveError(
      res.error?.message ?? "Your subject selection couldn't be saved. Please try again.",
    );
  }

  return (
    <Card padding="lg">
      <div className="mb-1 flex items-center justify-between">
        <div className="font-heading text-base font-bold text-ink">Additional subjects (Pro)</div>
        <span className="text-xs font-bold text-muted">
          {set.size} / {limit} chosen
        </span>
      </div>
      <p className="mb-3 text-sm text-muted">
        Choose up to {limit} subjects for this learner. Speech and Social-Emotional are Premium-only.
      </p>
      <div className="flex flex-wrap gap-2">
        {data.eligibleSubjects.map((s) => {
          const on = set.has(s.id);
          const atLimit = !on && set.size >= limit;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => toggle(s.id)}
              disabled={atLimit}
              aria-pressed={on}
              className={[
                "rounded-pill border px-3.5 py-1.5 text-sm font-bold transition-colors",
                on
                  ? "border-action bg-action text-white"
                  : atLimit
                    ? "border-default bg-surface text-muted-faint opacity-60"
                    : "border-default bg-card text-muted-strong hover:bg-surface",
              ].join(" ")}
            >
              {s.name}
            </button>
          );
        })}
      </div>
      <div className="mt-4 flex items-center gap-3">
        <Button onClick={save} disabled={!changed || saving}>
          {saving ? "Saving…" : "Save subjects"}
        </Button>
        {changed && <span className="text-xs text-muted">Unsaved changes</span>}
      </div>
      {saveError && (
        <p role="alert" className="mt-3 text-sm font-semibold text-error">
          {saveError}
        </p>
      )}
    </Card>
  );
}
