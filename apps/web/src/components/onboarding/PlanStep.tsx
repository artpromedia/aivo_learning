"use client";

import { SetupFrame, useSetupPresentation } from "@/components/onboarding/SetupFrame";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { ArrowRight, BadgeDollarSign, Building2, CalendarClock, Check, CreditCard, Info, ShieldCheck, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/cn";
import { Button } from "@/components/primitives/Button";
import { StepperRow, type Step } from "@/components/onboarding/Stepper";
import { PlanCard, formatMonthlyPrice } from "@/components/onboarding/PlanCard";
import { FirstPurchaseOrderSummary } from "@/components/onboarding/FirstPurchaseOrderSummary";
import {
  activateFreePlan,
  clearSignupPlan,
  fetchSignupPlans,
  isCheckoutUnavailable,
  isSignupPlanId,
  recallSignupPlan,
  recallSignupTrialIntent,
  rememberSignupTrialIntent,
  startSignupCheckout,
  type SignupPlanConsistency,
  type SignupPlanId,
  type SignupPlanView,
} from "@/lib/api/signupPlan";
import { getLearnerPlan } from "@/lib/api";
import { subscriptionActiveVerdict } from "@/lib/api/wire/free-activation";
import { isLivePaidCoverage, PLAN_CATALOG_VERSION } from "@aivo/billing-entitlements";
import { useCheckoutRedirect } from "@/components/parent/billing/useCheckoutRedirect";
import { FamilyTrialButton } from "@/components/parent/FamilyTrialButton";
import { AivoLogo } from "@/components/brand/AivoLogo";

/**
 * choose    — the parent has not made a server-confirmed choice yet
 * freeDone  — Free was recorded ($0, no card)
 * covered   — the server confirmed THIS learner already holds a live paid or
 *             sponsored plan: Free was not applied (nothing downgraded) and
 *             the step continues on that plan
 */
type Phase = "choose" | "freeDone" | "covered";
type PaidError = null | "unavailable" | "generic";

/**
 * Onboarding step 3 — "Choose your plan". Runs right after Add-learner (so a
 * learnerId exists for per-learner checkout) and before the Assessment.
 *
 * Product rules enforced here:
 *   - No silent default: the parent must explicitly pick a plan (the plan
 *     carried from /signup?plan=… is preselected but still confirmed by the
 *     parent's own CTA click).
 *   - Free path: POST /api/billing/free/activate, then show exactly what Free
 *     includes before continuing.
 *   - Paid path: full trial-terms block + explicit consent checkbox before the
 *     Stripe checkout POST (termsAccepted:true). Card required, NOT charged
 *     today; billing starts at trial end unless cancelled.
 *   - Checkout unavailable (503) → honest error offering "Continue on Free".
 */
export function PlanStep({ tenantId }: { tenantId?: string }) {
  const switched = useSetupPresentation();
  const t = useTranslations("onboarding");
  const tp = useTranslations("onboarding.plan");
  // The "already on a plan" copy the activation flow ships in every locale.
  const tr = useTranslations("activation.plan");
  const locale = useLocale();
  const router = useRouter();
  const params = useSearchParams();

  const learnerId = params.get("learnerId") ?? "";
  const learnerName = params.get("name") ?? "";
  const qpPlan = params.get("plan");
  const qpIntent = params.get("intent");
  const qpOfferVersion = params.get("offerVersion");
  const checkoutCancelled = params.get("checkout") === "cancelled";
  const staleOfferVersion = Boolean(qpOfferVersion && qpOfferVersion !== PLAN_CATALOG_VERSION);

  const [plans, setPlans] = React.useState<SignupPlanView[] | null>(null);
  const [live, setLive] = React.useState(true);
  const [consistency, setConsistency] = React.useState<SignupPlanConsistency>("live");
  const [selected, setSelected] = React.useState<SignupPlanId | null>(null);
  const [phase, setPhase] = React.useState<Phase>("choose");
  const [consented, setConsented] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const resetCheckout = React.useCallback(() => setBusy(false), []);
  const checkoutRedirect = useCheckoutRedirect(learnerId, tenantId, resetCheckout, clearSignupPlan);
  const [freeError, setFreeError] = React.useState(false);
  const [paidError, setPaidError] = React.useState<PaidError>(null);

  // Preselect the plan carried from signup (query param wins; sessionStorage
  // covers journeys where the param was lost across the verify/sign-in hops).
  // Resolved in an effect so SSR and hydration render identically.
  const [carriedPlan, setCarriedPlan] = React.useState<SignupPlanId | null>(null);
  const [carriedTrialIntent, setCarriedTrialIntent] = React.useState(false);
  React.useEffect(() => {
    const carried = qpPlan && isSignupPlanId(qpPlan) ? qpPlan : recallSignupPlan();
    if (carried) {
      setCarriedPlan(carried);
      setSelected((cur) => cur ?? carried);
    }
    if (qpIntent === "trial") {
      rememberSignupTrialIntent("trial");
      setCarriedTrialIntent(true);
    } else if (recallSignupTrialIntent() === "trial") {
      setCarriedTrialIntent(true);
    }
  }, [qpPlan, qpIntent]);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      const res = await fetchSignupPlans();
      if (cancelled) return;
      setPlans(res.plans);
      setLive(res.live);
      setConsistency(res.consistency);
      if (res.consistency === "catalog_mismatch") {
        setSelected((current) => (current === "free" ? current : null));
        setConsented(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const selectable = (plans ?? []).filter((p) => !p.contactSales);
  const enterprise = (plans ?? []).find((p) => p.contactSales);
  const catalogMismatch = consistency === "catalog_mismatch";
  const selectedPlan = catalogMismatch && selected !== "free" ? undefined : selectable.find((p) => p.id === selected);
  const isPaid = !catalogMismatch && !!selectedPlan && (selectedPlan.id === "pro" || selectedPlan.id === "premium");
  const freePlan = selectable.find((p) => p.id === "free");

  const trialDays = selectedPlan?.trialDays;
  const billingStart = React.useMemo(() => {
    if (trialDays === undefined) return null;
    const d = new Date();
    d.setDate(d.getDate() + trialDays);
    return d;
  }, [trialDays]);
  const billingStartLabel = React.useMemo(
    () => (billingStart ? new Intl.DateTimeFormat(locale, { dateStyle: "long" }).format(billingStart) : null),
    [locale, billingStart],
  );

  const assessmentHref = `/onboarding/assessment?learnerId=${encodeURIComponent(learnerId)}&name=${encodeURIComponent(learnerName)}`;

  const pick = (id: SignupPlanId) => {
    if (catalogMismatch && id !== "free") return;
    setSelected(id);
    setConsented(false);
    setFreeError(false);
    setPaidError(null);
  };

  const continueFree = async () => {
    if (busy) return;
    setBusy(true);
    setFreeError(false);
    setPaidError(null);
    // Name the child: coverage is decided per learner, so a family whose
    // OTHER child is on a paid plan can still start this one on Free.
    const res = await activateFreePlan(tenantId, learnerId || undefined);
    if (res.status === "success") {
      setBusy(false);
      clearSignupPlan();
      setSelected("free");
      setPhase("freeDone");
      return;
    }
    // Parity with the mobile PlanStep (h4, P05 review): billing-svc answers
    // a learner who is ALREADY covered by a live paid/sponsored plan with a
    // typed SUBSCRIPTION_ACTIVE. That is a state answer, not a failure — but
    // only a verdict that names THIS learner says so. A tenant-level verdict
    // (a service that predates per-learner coverage) says nothing about this
    // child, so THIS learner's plan is re-read and only live coverage there
    // counts. Anything else is the honest "Free was not saved" error.
    const verdict = subscriptionActiveVerdict(res.error);
    if (verdict && learnerId && verdict.learnerId === learnerId && verdict.plan) {
      setBusy(false);
      clearSignupPlan();
      setPhase("covered");
      return;
    }
    if (verdict && learnerId && verdict.learnerId === null) {
      const lp = await getLearnerPlan(learnerId);
      if (lp.status === "success" && lp.data && isLivePaidCoverage(lp.data.planId, lp.data.status)) {
        setBusy(false);
        clearSignupPlan();
        setPhase("covered");
        return;
      }
    }
    setBusy(false);
    setFreeError(true);
  };

  const continuePaid = async () => {
    if (busy || catalogMismatch || !selectedPlan || !isPaid || !consented) return;
    if (selectedPlan.id !== "pro" && selectedPlan.id !== "premium") return;
    setBusy(true);
    setPaidError(null);
    const origin = window.location.origin;
    const planQuery = `learnerId=${encodeURIComponent(learnerId)}&name=${encodeURIComponent(learnerName)}`;
    const finishCheckout = checkoutRedirect.begin();
    const res = await startSignupCheckout({
      tenantId,
      planId: selectedPlan.id,
      learnerId,
      // Returning from Stripe resumes onboarding at the step after this one.
      successUrl: `${origin}${assessmentHref}`,
      cancelUrl: `${origin}/onboarding/plan?${planQuery}&plan=${selectedPlan.id}&checkout=cancelled`,
    });
    if (res.status === "success" && res.data?.checkoutUrl) {
      finishCheckout(res.data.checkoutUrl, res.data.unappliedDiscount);
      return; // stay busy until navigation or dismissal
    }
    setBusy(false);
    setPaidError(isCheckoutUnavailable(res) ? "unavailable" : "generic");
  };

  const steps: Step[] = [
    // The parent account is provable here: the onboarding layout admits only an
    // authenticated parent. The learner is NOT — this page is reachable by URL
    // without one — so a missing learnerId reads `visited`, not a ✓ for work
    // nothing confirms.
    { label: t("steps.aboutYou"), state: "done" },
    { label: t("steps.addLearner"), state: learnerId ? "done" : "visited" },
    { label: t("steps.plan"), state: phase === "choose" ? "active" : "done", num: "3" },
    { label: t("steps.assessment"), state: phase === "choose" ? "todo" : "active", num: "4" },
    { label: t("steps.ready"), state: "todo", num: "5" },
  ];

  const content = (
    <div
      className="theme-warm flex min-h-screen flex-col items-center px-5 text-ink"
      style={switched ? undefined : {
        background:
          "radial-gradient(ellipse 100% 60% at 50% 0%, var(--brand-wash) 0%, transparent 55%), #FBF8F2",
      }}
    >
      {!switched && (
        <header className="flex w-full max-w-[720px] items-center justify-between py-5">
          <AivoLogo className="h-[30px] w-auto" />
          <Link href="/parent/home" className="text-sm font-extrabold text-muted">
            {t("maybeLater")}
          </Link>
        </header>
      )}

      <main className="flex w-full max-w-[720px] flex-1 flex-col justify-center pb-10">
        {!switched && (
          <div className="mb-[22px]">
            <StepperRow steps={steps} />
          </div>
        )}

        {phase === "covered" ? (
          <div
            className="rounded-3xl border border-default bg-card px-8 py-9 shadow-[0_14px_40px_rgba(42,39,35,0.06)]"
            data-testid="onboarding-plan-active"
          >
            <span className="mb-4 inline-flex size-[52px] items-center justify-center rounded-lg bg-teal-50">
              <ShieldCheck className="size-[26px] text-teal-600" aria-hidden />
            </span>
            <h1 className="font-heading text-2xl font-bold text-ink">{tr("resolvedTitle")}</h1>
            <p className="mb-7 mt-1.5 text-sm leading-relaxed text-muted">
              {tr("resolvedBody", { name: learnerName || tp("summaryYourLearner") })}
            </p>
            <Button
              shape="rounded"
              fullWidth
              rightIcon={<ArrowRight className="size-[18px]" aria-hidden />}
              onClick={() => router.push(assessmentHref)}
            >
              {tp("freeDoneCta")}
            </Button>
          </div>
        ) : phase === "freeDone" && freePlan ? (
          <div className="rounded-3xl border border-default bg-card px-8 py-9 shadow-[0_14px_40px_rgba(42,39,35,0.06)]">
            <span className="mb-4 inline-flex size-[52px] items-center justify-center rounded-lg bg-teal-50">
              <ShieldCheck className="size-[26px] text-teal-600" aria-hidden />
            </span>
            <h1 className="font-heading text-2xl font-bold text-ink">{tp("freeDoneTitle")}</h1>
            <p className="mb-5 mt-1.5 text-sm leading-relaxed text-muted">{tp("freeDoneBody")}</p>
            <ul className="mb-7 flex flex-col gap-2">
              {[
                // Free has no learner cap — each learner you add starts on
                // Free with their own profile (per-learner billing model).
                tp("learnerUncappedFree"),
                tp("freeTutors"),
                ...(freePlan.weeklyInstructionMinutes != null
                  ? [tp("weeklyMinutes", { minutes: freePlan.weeklyInstructionMinutes })]
                  : []),
                tp("noCardNote"),
              ].map((f) => (
                <li key={f} className="flex items-start gap-2.5 text-sm text-muted-strong">
                  <Check className="mt-0.5 size-[17px] shrink-0 text-emerald-500" strokeWidth={2.6} aria-hidden />
                  {f}
                </li>
              ))}
            </ul>
            <Button
              shape="rounded"
              fullWidth
              rightIcon={<ArrowRight className="size-[18px]" aria-hidden />}
              onClick={() => router.push(assessmentHref)}
            >
              {tp("freeDoneCta")}
            </Button>
          </div>
        ) : (
          <div className="rounded-3xl border border-default bg-card p-8 shadow-[0_14px_40px_rgba(42,39,35,0.06)]">
            <span className="mb-4 inline-flex size-[52px] items-center justify-center rounded-lg bg-primary/10">
              <BadgeDollarSign className="size-[26px] text-primary" aria-hidden />
            </span>
            <div className="mb-1 text-xs font-extrabold uppercase tracking-[0.1em] text-muted-faint">
              {tp("eyebrow")}
            </div>
            <h1 className="font-heading text-2xl font-bold text-ink">{tp("title")}</h1>
            <p className="mb-[22px] mt-1.5 text-sm leading-relaxed text-muted">{tp("subtitle")}</p>

            {checkoutCancelled && (
              <p className="mb-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-bold leading-relaxed text-amber-900">
                <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
                {tp("canceledNotice")}
              </p>
            )}
            {staleOfferVersion && (
              <p
                data-testid="stale-offer-version-notice"
                className="mb-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold leading-relaxed text-amber-900"
              >
                <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
                Plan details have been refreshed to the latest offer ({PLAN_CATALOG_VERSION}). Please review the current pricing and inclusions below before confirming.
              </p>
            )}
            {!live && plans && (
              <p className="mb-4 flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm leading-relaxed text-slate-600">
                <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
                {tp("fallbackNotice")}
              </p>
            )}

            {plans === null ? (
              <div className="grid gap-3 sm:grid-cols-3" aria-hidden>
                {[0, 1, 2].map((i) => (
                  <div key={i} className="h-[220px] animate-pulse rounded-2xl border border-default bg-white/70" />
                ))}
              </div>
            ) : (
              <>
                <div role="radiogroup" aria-label={tp("eyebrow")} className="grid gap-3 sm:grid-cols-3">
                  {selectable.map((p) => (
                    <PlanCard
                      key={p.id}
                      plan={p}
                      selected={selected === p.id}
                      carried={carriedPlan === p.id && selected === p.id}
                      disabled={busy || (catalogMismatch && p.id !== "free")}
                      priceUnavailable={catalogMismatch && p.id !== "free"}
                      onSelect={() => pick(p.id as SignupPlanId)}
                    />
                  ))}
                </div>
                {catalogMismatch ? (
                  <p role="status" className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900">
                    {tp("catalogMismatch")}
                  </p>
                ) : null}

                {enterprise && (
                  <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl border border-dashed border-default bg-white/60 px-4 py-3">
                    <span className="flex items-center gap-2.5 text-sm text-muted">
                      <Building2 className="size-4 shrink-0 text-muted-faint" aria-hidden />
                      <span>
                        <span className="font-extrabold text-muted-strong">{enterprise.name}</span> — {tp("enterpriseBody")}
                      </span>
                    </span>
                    <Link href="/contact" className="shrink-0 text-sm font-extrabold text-primary hover:underline">
                      {tp("enterpriseCta")}
                    </Link>
                  </div>
                )}

                {!selected && <p className="mt-4 text-center text-sm font-bold text-muted">{tp("choosePrompt")}</p>}

                {selected === "free" && (
                  <div className="mt-5">
                    <Button
                      shape="rounded"
                      fullWidth
                      disabled={busy}
                      rightIcon={<ArrowRight className="size-[18px]" aria-hidden />}
                      onClick={continueFree}
                    >
                      {busy ? tp("freeActivating") : tp("freeCta")}
                    </Button>
                    {freeError && (
                      <div role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
                        <p className="font-bold">{tp("freeErr")}</p>
                        <p className="mt-1 font-semibold">{tp("freeErrContinueNote")}</p>
                        <button
                          type="button"
                          data-testid="plan-free-error-continue"
                          onClick={() => router.push(assessmentHref)}
                          className="mt-2 min-h-11 font-extrabold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                        >
                          {tp("continueFreeInstead")}
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {isPaid && selectedPlan && (
                  <div
                    className="mt-5 rounded-2xl border border-primary/20 bg-primary/5 p-5"
                    data-trial-intent={carriedTrialIntent ? "trial" : undefined}
                  >
                    {selectedPlan.trialDays === 0 && (selectedPlan.id === "pro" || selectedPlan.id === "premium") ? (
                      <FamilyTrialButton
                        key={learnerId + selectedPlan.id}
                        learnerId={learnerId}
                        planId={selectedPlan.id}
                        serviceUnavailable={!live}
                        onContinue={() => {
                          clearSignupPlan();
                          router.push(assessmentHref);
                        }}
                      />
                    ) : <>
                    <h2 className="font-heading text-lg font-bold text-ink">
                      {tp("trialTitle", { plan: selectedPlan.name })}
                    </h2>
                    <ul className="mt-3 flex flex-col gap-2 text-sm leading-relaxed text-muted-strong">
                      {selectedPlan.trialDays > 0 ? (
                        <li className="flex items-start gap-2">
                          <CalendarClock className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                          {tp("trialLength", { days: selectedPlan.trialDays })}
                        </li>
                      ) : null}
                      <li className="flex items-start gap-2">
                        <Check className="mt-0.5 size-4 shrink-0 text-emerald-500" strokeWidth={2.6} aria-hidden />
                        {tp("trialIncludes", { plan: selectedPlan.name })}
                      </li>
                      {/* Trial payment terms derive from the catalog (v2026-11-21.1:
                          no card required). The card-required copy renders only if the
                          catalog flag ever flips back. */}
                      <li className="flex items-start gap-2 font-bold text-ink">
                        <CreditCard className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                        {selectedPlan.requiresPaymentMethodForTrial ? tp("trialCard") : tp("trialNoCard")}
                      </li>
                      {billingStartLabel ? (
                        <li className="flex items-start gap-2">
                          <BadgeDollarSign className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                          {selectedPlan.requiresPaymentMethodForTrial
                            ? tp("trialBilling", { date: billingStartLabel })
                            : tp("trialBillingNoCard", { date: billingStartLabel })}
                        </li>
                      ) : null}
                      <li className="flex items-start gap-2">
                        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-teal-600" aria-hidden />
                        {tp("trialCancel")}
                      </li>
                    </ul>

                    </>}
                    <h3 className="mt-4 font-bold">Subscribe separately</h3>
                    {/* Order summary with the additional-learner discount row
                        (rendered even at position 1 / 0%, never hidden) and
                        the served household ladder — no quantity stepper
                        exists: this checkout is for ONE named learner. */}
                    {(selectedPlan.id === "pro" || selectedPlan.id === "premium") && (
                      <FirstPurchaseOrderSummary
                        learnerId={learnerId}
                        learnerName={learnerName}
                        planId={selectedPlan.id}
                        planName={selectedPlan.name}
                      />
                    )}

                    <label className="mt-4 flex cursor-pointer items-start gap-2.5 rounded-lg border border-default bg-white px-4 py-3">
                      <input
                        type="checkbox"
                        checked={consented}
                        disabled={busy}
                        onChange={(e) => setConsented(e.target.checked)}
                        className="mt-0.5 size-4 shrink-0 accent-brand-600"
                      />
                      <span className="text-sm leading-relaxed text-muted-strong">
                        {selectedPlan.trialDays === 0 ? `I agree to start a paid subscription at the price and billing interval shown at checkout.` : billingStartLabel
                          ? selectedPlan.requiresPaymentMethodForTrial
                            ? tp("consentLabel", {
                                price: formatMonthlyPrice(selectedPlan.amountCents),
                                date: billingStartLabel,
                              })
                            : tp("consentLabelNoCard", { date: billingStartLabel })
                          : null}
                      </span>
                    </label>

                    <Button
                      shape="rounded"
                      fullWidth
                      className="mt-4"
                      disabled={!consented || busy}
                      rightIcon={<ArrowRight className="size-[18px]" aria-hidden />}
                      onClick={continuePaid}
                    >
                      {busy ? tp("paidRedirecting") : selectedPlan.trialDays === 0 ? "Continue to paid checkout" : tp("paidCta")}
                    </Button>

                    {checkoutRedirect.dialog}
                    {paidError === "generic" && (
                      <p role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-bold text-red-700">
                        {tp("checkoutErr")}
                      </p>
                    )}
                    {paidError === "unavailable" && (
                      <div role="alert" className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3.5">
                        <p className="flex items-start gap-2 text-sm font-extrabold text-amber-900">
                          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                          {tp("unavailableTitle")}
                        </p>
                        <p className="mt-1.5 text-sm leading-relaxed text-amber-900">{tp("unavailableBody")}</p>
                        <div className="mt-3 flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={continuePaid}
                            disabled={busy}
                            className={cn(
                              "rounded-pill border-[1.5px] border-amber-300 bg-white px-4 py-1.5 text-sm font-extrabold text-amber-900",
                              busy && "opacity-60",
                            )}
                          >
                            {tp("retry")}
                          </button>
                          <button
                            type="button"
                            onClick={continueFree}
                            disabled={busy}
                            className={cn(
                              "rounded-pill bg-gradient-primary px-4 py-1.5 text-sm font-extrabold text-white",
                              busy && "opacity-60",
                            )}
                          >
                            {tp("continueFreeInstead")}
                          </button>
                        </div>
                        {freeError && (
                          <p role="alert" className="mt-2 text-xs font-bold text-red-700">{tp("freeErr")}</p>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}

            <p className="mt-3.5 text-center text-sm">
              <Link href="/parent/home" className="font-bold text-muted">
                {t("back")}
              </Link>
            </p>
          </div>
        )}
      </main>
    </div>
  );

  return (
    <SetupFrame progress={{ current: phase === "choose" ? "plan" : "assessment", planConfirmed: phase !== "choose" }}>
      {content}
    </SetupFrame>
  );
}
