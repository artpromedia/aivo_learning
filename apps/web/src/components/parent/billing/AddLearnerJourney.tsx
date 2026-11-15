"use client";

import * as React from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import * as api from "@/lib/api";
import { householdBillingErrorCode } from "@/lib/api/householdBillingErrorCode";
import { useResult } from "@/lib/api/useResult";
import { knownAge } from "@/lib/family/learner-placement-text";
import { Card } from "@/components/primitives/Card";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import {
  discountCentsHalfUp,
  formatCents,
  ordinalFor,
  percentForPosition,
} from "@/lib/billing/householdEstimator";

/**
 * Add-another-learner journey (design 03).
 *
 *   1. Pick the SPECIFIC learner (avatar chips — never a quantity).
 *   2. Pick their plan + billing interval (position-discounted preview
 *      price, derived from the served ladder; preview only).
 *   3. Review the signed server quote — list price, household position,
 *      discount, the learner's price, household total today and after —
 *      and give explicit price consent. The pay button stays disabled
 *      until the consent checkbox is checked, and consent resets whenever
 *      the plan, interval, or quote changes.
 *
 * P12 (owner accepted the recommended default on 2026-11-15): the annual
 * interval is offered only when billing-svc reports an annual Stripe Price
 * for every plan shown (STRIPE_PRICE_PRO_ANNUAL and
 * STRIPE_PRICE_PREMIUM_ANNUAL); until then the journey is monthly only and
 * the toggle is not rendered. Setting the prices re-enables it with no code
 * change.
 *
 * Checkout submits ONLY the signed previewId + the real consent flag.
 * A stale/changed quote (E6) re-fetches and shows old vs new price with
 * fresh consent required — never a silent re-price. A duplicate live
 * subscription (E1) is a clear, non-retriable message.
 */

const AVATAR_COLORS = ["#7C3AED", "#06B6D4", "#EC4899", "#F59E0B", "#10B981"];
const PLAN_LABELS: Record<string, string> = { pro: "Pro", premium: "Premium" };
type PaidPlanId = "pro" | "premium";
type Interval = "monthly" | "annual";

interface RosterEntry {
  id: string;
  name: string;
  age: number | null;
  subscribedPlanId: string | null;
  /** E2 — non-consumer funding: the sponsor covers this learner's access. */
  sponsoredBy: string | null;
}

const SPONSOR_KEYS = new Set(["district", "school", "enterprise", "pilot", "scholarship", "ngo"]);

/** Locale-bound copy for the add-learner journey (billing.addLearner.*). */
function useJourneyCopy() {
  const t = useTranslations("billing.addLearner");
  const th = useTranslations("billing.household");
  const locale = useLocale();
  return {
    t,
    ord: (n: number) => ordinalFor(locale, n),
    per: (interval: Interval) => (interval === "annual" ? th("perYear") : th("perMonth")),
    sponsorLabel: (src: string | null) =>
      src && SPONSOR_KEYS.has(src) ? th(`sponsor.${src}` as "sponsor.district") : th("sponsor.other"),
  };
}

export function AddLearnerJourney({
  parentId,
  preselectedLearnerId,
}: {
  parentId: string;
  preselectedLearnerId?: string;
}) {
  const { t } = useJourneyCopy();
  const th = useTranslations("billing.household");
  const roster = useResult(() => api.listLearnersForParent(parentId), [parentId]);
  const summary = useResult(() => api.getHouseholdSummary(), []);
  const catalog = useResult(() => api.getHouseholdBillingCatalog(), []);

  const [learnerId, setLearnerId] = React.useState<string | null>(preselectedLearnerId ?? null);
  const [planId, setPlanId] = React.useState<PaidPlanId>("pro");
  const [chosenInterval, setInterval] = React.useState<Interval>("monthly");

  if (roster.status === "loading" || summary.status === "loading" || catalog.status === "loading") {
    return <Loading label={t("loading")} />;
  }
  if (roster.status === "error" || summary.status === "error" || catalog.status === "error") {
    const reload = () => {
      roster.reload();
      summary.reload();
      catalog.reload();
    };
    return <ErrorState onRetry={reload} retryLabel={th("tryAgain")} helpLabel={th("getHelp")} />;
  }
  const s = summary.data;
  const tiers = catalog.data?.policy?.tiers ?? [];
  const paidPlans = (catalog.data?.plans ?? []).filter(
    (p): p is typeof p & { amountCents: number } =>
      p.selfServeCheckout && p.amountCents != null && p.amountCents > 0,
  );
  // P12: annual only when every plan on offer can be checked out annually.
  const annualAvailable = paidPlans.length > 0 && paidPlans.every((p) => p.annualCheckoutAvailable);
  const interval: Interval = annualAvailable ? chosenInterval : "monthly";
  if (!s || tiers.length === 0 || paidPlans.length === 0) {
    return (
      <Card padding="lg">
        <p className="text-sm text-muted">
          {t("unavailable")}
        </p>
      </Card>
    );
  }

  const liveByLearner = new Map(
    s.subscriptions
      .filter((r) => ["pending_provider", "trialing", "active", "past_due"].includes(r.status))
      .map((r) => [r.learnerId, r]),
  );
  const entries: RosterEntry[] = (roster.data ?? []).map((l) => {
    const live = liveByLearner.get(l.id);
    return {
      id: l.id,
      name: [l.firstName, l.lastName].filter(Boolean).join(" ") || th("learnerFallback"),
      // An age that is not known (0, or a placement the roster could not read) is left out, never printed.
      age: knownAge(l),
      subscribedPlanId: live?.planId ?? null,
      sponsoredBy: live && live.fundingSource !== "consumer" ? live.fundingSource : null,
    };
  });
  // The next paid position: current eligible paid learners + this one.
  const paidCount = s.subscriptions.filter((r) => r.paidLearnerPosition != null).length;
  const nextPosition = paidCount + 1;
  const nextPercent = percentForPosition(nextPosition, tiers);
  const selected = entries.find((e) => e.id === learnerId && !e.subscribedPlanId) ?? null;

  return (
    <div className="flex flex-col gap-4">
      <StepLearner
        entries={entries}
        selectedId={selected?.id ?? null}
        onSelect={(id) => setLearnerId(id)}
      />
      {selected && (
        <StepPlan
          learner={selected}
          plans={paidPlans}
          planId={planId}
          interval={interval}
          annualAvailable={annualAvailable}
          nextPosition={nextPosition}
          nextPercent={nextPercent}
          onPlan={(p) => setPlanId(p)}
          onInterval={(iv) => setInterval(iv)}
        />
      )}
      {selected && (
        <StepQuote
          key={`${selected.id}:${planId}:${interval}`}
          learner={selected}
          planId={planId}
          interval={interval}
        />
      )}
    </div>
  );
}

function StepLearner({
  entries,
  selectedId,
  onSelect,
}: {
  entries: RosterEntry[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const { t, sponsorLabel } = useJourneyCopy();
  return (
    <Card padding="lg">
      <div className="mb-1 font-heading text-base font-bold text-ink">{t("learner.title")}</div>
      <p className="mb-4 text-xs text-muted">
        {t("learner.sub")}
      </p>
      <div className="flex flex-col gap-2" role="radiogroup" aria-label={t("learner.choose")}>
        {entries.map((e, i) => {
          const subscribed = e.subscribedPlanId != null;
          const sponsored = e.sponsoredBy != null;
          const active = selectedId === e.id;
          return (
            <button
              key={e.id}
              type="button"
              role="radio"
              aria-checked={active}
              disabled={subscribed}
              onClick={() => onSelect(e.id)}
              className={[
                "flex items-center gap-3 rounded-lg border px-3.5 py-2.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-1 motion-reduce:transition-none",
                subscribed
                  ? "cursor-not-allowed border-subtle bg-surface opacity-70"
                  : active
                    ? "border-2 border-action bg-surface"
                    : "border-default bg-card hover:bg-surface",
              ].join(" ")}
            >
              <span
                aria-hidden
                className="grid size-9 shrink-0 place-items-center rounded-full font-heading text-base font-bold text-white"
                style={{ backgroundColor: subscribed ? "#94A3B8" : AVATAR_COLORS[i % AVATAR_COLORS.length] }}
              >
                {e.name.charAt(0).toUpperCase()}
              </span>
              <span className="flex-1">
                <span className={`block text-sm font-extrabold ${subscribed ? "text-muted-faint" : "text-ink"}`}>
                  {e.name}
                  {e.age != null ? ` · ${e.age}` : ""}
                </span>
                <span className="block text-xs text-muted-faint">
                  {sponsored
                    ? // E2 — the sponsor covers full entitlements; a household
                      // subscription would double-purchase this learner.
                      t("learner.sponsoredNote", { name: e.name, sponsor: sponsorLabel(e.sponsoredBy) })
                    : subscribed
                      ? t("learner.alreadySubscribed", { plan: PLAN_LABELS[e.subscribedPlanId!] ?? e.subscribedPlanId ?? "" })
                      : t("learner.noSubscription")}
                </span>
              </span>
              {sponsored && (
                <span className="shrink-0 rounded-pill border border-default bg-surface px-2.5 py-1 text-xs font-bold text-ink-2">
                  {t("learner.sponsored")}
                </span>
              )}
              {active && !subscribed && (
                <span aria-hidden className="font-extrabold text-action">
                  ✓
                </span>
              )}
            </button>
          );
        })}
        <Link
          href="/parent/learners"
          className="flex items-center gap-3 rounded-lg border border-dashed border-default px-3.5 py-2.5 text-sm font-bold text-muted-strong transition hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action motion-reduce:transition-none"
        >
          <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-surface font-extrabold text-muted">
            +
          </span>
          {t("learner.create")}
        </Link>
      </div>
    </Card>
  );
}

function StepPlan({
  learner,
  plans,
  planId,
  interval,
  annualAvailable,
  nextPosition,
  nextPercent,
  onPlan,
  onInterval,
}: {
  learner: RosterEntry;
  plans: { id: string; name: string; amountCents: number; annualAmountCents: number | null }[];
  planId: PaidPlanId;
  interval: Interval;
  annualAvailable: boolean;
  nextPosition: number;
  nextPercent: number;
  onPlan: (p: PaidPlanId) => void;
  onInterval: (iv: Interval) => void;
}) {
  const { t, ord, per: perOf } = useJourneyCopy();
  const per = perOf(interval);
  return (
    <Card padding="lg">
      <div className="mb-1 font-heading text-base font-bold text-ink">{t("plan.title", { name: learner.name })}</div>
      <p className="mb-4 text-xs text-muted">
        {nextPercent > 0
          ? t("plan.discounted", { pos: ord(nextPosition), name: learner.name, percent: nextPercent })
          : t("plan.fullPrice", { pos: ord(nextPosition), name: learner.name })}
      </p>
      <div className="flex flex-col gap-2.5" role="radiogroup" aria-label={t("plan.choose", { name: learner.name })}>
        {plans.map((p) => {
          const list = interval === "annual" && p.annualAmountCents != null ? p.annualAmountCents : p.amountCents;
          const off = discountCentsHalfUp(list, nextPercent);
          const net = list - off;
          const active = planId === p.id;
          return (
            <button
              key={p.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onPlan(p.id as PaidPlanId)}
              className={[
                "flex flex-col items-start gap-0.5 rounded-lg border px-4 py-3 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-1 motion-reduce:transition-none",
                active ? "border-2 border-action bg-surface" : "border-default bg-card hover:bg-surface",
              ].join(" ")}
            >
              <span className="font-heading text-base font-bold text-ink">{p.name}</span>
              <span className="text-sm font-extrabold text-emerald-600">
                {formatCents(net)}
                {per}{" "}
                {off > 0 && (
                  <span className="font-semibold text-muted-faint line-through">{formatCents(list)}</span>
                )}
              </span>
              <span className="text-xs text-muted-faint">
                {t("plan.preview")}
              </span>
            </button>
          );
        })}
      </div>
      {annualAvailable && (
        <div
          className="mt-3.5 flex gap-2"
          role="group"
          aria-label={t("plan.interval")}
          data-testid="add-learner-interval-toggle"
        >
          {(["monthly", "annual"] as const).map((iv) => (
            <button
              key={iv}
              type="button"
              aria-pressed={interval === iv}
              onClick={() => onInterval(iv)}
              className={[
                "rounded-pill px-4 py-1.5 text-xs font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action motion-reduce:transition-none",
                interval === iv ? "bg-[#0F172A] text-white" : "border border-default bg-card text-muted-strong hover:bg-surface",
              ].join(" ")}
            >
              {iv === "monthly" ? t("plan.monthly") : t("plan.annualFree")}
            </button>
          ))}
        </div>
      )}
    </Card>
  );
}

/**
 * Step 3 — the live signed quote. Remounted (via key) whenever the learner,
 * plan, or interval changes so the quote re-fetches and consent resets.
 */
function StepQuote({
  learner,
  planId,
  interval,
}: {
  learner: RosterEntry;
  planId: PaidPlanId;
  interval: Interval;
}) {
  const { t, ord, per: perOf } = useJourneyCopy();
  const th = useTranslations("billing.household");
  const locale = useLocale();
  const [codeDraft, setCodeDraft] = React.useState("");
  const [appliedCode, setAppliedCode] = React.useState<string | null>(null);
  const quote = useResult(
    () =>
      api.getLearnerPricePreview(learner.id, {
        planId,
        billingInterval: interval,
        ...(appliedCode ? { campaignCode: appliedCode } : {}),
      }),
    [learner.id, planId, interval, appliedCode],
  );
  const [consent, setConsent] = React.useState(false);
  const [expiredNotice, setExpiredNotice] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  /** E6 — the quote went stale at submit: show old vs new, fresh consent. */
  const [requoted, setRequoted] = React.useState<{ oldNetCents: number } | null>(null);

  const per = perOf(interval);
  const q = quote.status === "success" ? quote.data : undefined;
  const quoteErrorCode = quote.status === "error" ? householdBillingErrorCode(quote) : undefined;
  const campaignError = appliedCode && quoteErrorCode ? campaignErrorMessage(quoteErrorCode, t) : null;
  const campaign = q?.campaignEvaluation?.selectedOffer === "campaign" ? q.campaignEvaluation : null;
  const campaignClause = campaign
    ? campaign.firstChargeNetAmountCents != null
      ? t("quote.consentCampaignWithFirst", { code: campaign.code, amount: formatCents(campaign.firstChargeNetAmountCents) })
      : t("quote.consentCampaign", { code: campaign.code })
    : "";

  // Consent is for ONE signed quote: any new previewId (learner, plan, term,
  // code, or a re-quote) needs a fresh click.
  React.useEffect(() => {
    setConsent(false);
  }, [q?.previewId]);

  // A quote past its expiry can't be paid; re-quote and ask again rather
  // than letting checkout fail at the provider.
  React.useEffect(() => {
    if (!q?.expiresAt) return;
    const ms = new Date(q.expiresAt).getTime() - Date.now();
    if (!Number.isFinite(ms)) return;
    const timer = setTimeout(() => {
      setConsent(false);
      setExpiredNotice(true);
      quote.reload();
    }, Math.max(0, Math.min(ms, 2_147_000_000)));
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q?.previewId, q?.expiresAt]);

  function applyCode(e: React.FormEvent) {
    e.preventDefault();
    const code = codeDraft.trim().toUpperCase();
    if (!code || busy) return;
    setRequoted(null);
    setExpiredNotice(false);
    setAppliedCode(code);
  }

  async function pay() {
    if (!q || !consent) return;
    setBusy(true);
    setError(null);
    const res = await api.startHouseholdLearnerCheckout(learner.id, {
      previewId: q.previewId,
      termsAccepted: true,
      successUrl: `${window.location.origin}/parent/billing?learnerId=${encodeURIComponent(learner.id)}&added=1`,
      cancelUrl: `${window.location.origin}/parent/billing/add-learner?learnerId=${encodeURIComponent(learner.id)}&checkout=cancelled`,
    });
    if (res.status === "success" && res.data?.checkoutUrl) {
      window.location.assign(res.data.checkoutUrl);
      return; // navigating away — keep the button busy
    }
    setBusy(false);
    const code = householdBillingErrorCode(res);
    if (code === "QUOTE_STALE" || code === "QUOTE_EXPIRED" || code === "PREVIEW_CONSUMED" || code === "PREVIEW_INVALID") {
      // E6: the price changed (or the quote expired) before checkout. Fetch a
      // fresh quote, show the change, and require consent again — never a
      // silent re-price.
      setRequoted({ oldNetCents: q.netAmountCents });
      setConsent(false);
      quote.reload();
      return;
    }
    if (code === "DUPLICATE_SUBSCRIPTION") {
      setError(t("quote.err.duplicate", { name: learner.name }));
      return;
    }
    if (code === "LEARNER_SPONSORED") {
      setError(t("quote.err.sponsored", { name: learner.name }));
      return;
    }
    if (code === "PROVIDER_CANNOT_REPRESENT_DISCOUNT") {
      setError(t("quote.err.providerDiscount"));
      return;
    }
    const campaignMsg = code ? campaignErrorMessage(code, t) : null;
    if (campaignMsg) {
      setError(t("quote.err.campaign", { message: campaignMsg }));
      setConsent(false);
      quote.reload();
      return;
    }
    setError(res.error?.message ?? t("quote.err.unavailable"));
  }

  return (
    <Card padding="lg">
      <div className="mb-3 font-heading text-base font-bold text-ink">
        {t("quote.title", { name: learner.name })}
      </div>

      {requoted && q && (
        <div role="alert" className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3">
          <div className="text-sm font-extrabold text-amber-900">
            {t("quote.changed.title")}
          </div>
          <p className="mt-0.5 text-xs leading-relaxed text-amber-800">
            {t("quote.changed.body", {
              old: `${formatCents(requoted.oldNetCents)}${per}`,
              name: learner.name,
              next: `${formatCents(q.netAmountCents)}${per}`,
            })}
          </p>
        </div>
      )}

      {quote.status === "loading" && (
        <div aria-busy="true">
          <Loading label={th("updatingAria")} />
        </div>
      )}
      <form onSubmit={applyCode} className="mb-3 flex flex-wrap items-end gap-2" aria-label={t("quote.promo.aria")}>
        <label className="flex min-w-[12rem] flex-1 flex-col text-xs font-bold text-muted-strong">
          {t("quote.promo.label")}
          <input
            value={codeDraft}
            onChange={(e) => setCodeDraft(e.target.value)}
            autoComplete="off"
            className="mt-1 rounded-md border border-subtle bg-card px-3 py-2 text-sm font-normal text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
          />
        </label>
        <button
          type="submit"
          disabled={!codeDraft.trim() || busy || quote.status === "loading"}
          className="rounded-pill border border-default px-4 py-2 text-sm font-bold text-action disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
        >
          {t("quote.promo.apply")}
        </button>
        {appliedCode && (
          <button
            type="button"
            onClick={() => {
              setAppliedCode(null);
              setCodeDraft("");
            }}
            className="px-2 py-2 text-xs font-semibold text-muted underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
          >
            {t("quote.promo.remove")}
          </button>
        )}
      </form>

      {expiredNotice && q && (
        <p role="status" className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
          {t("quote.expired")}
        </p>
      )}

      {quote.status === "error" &&
        (campaignError ? (
          <div role="alert" data-testid="campaign-code-error" className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
            {campaignError} {t("quote.removeCodeHint")}
          </div>
        ) : (
          <ErrorState onRetry={quote.reload} retryLabel={th("tryAgain")} helpLabel={th("getHelp")} />
        ))}

      {q && (
        <>
          {/* E3 — the household is unverified: this quote charges list; the
              held ladder value is shown, never silently dropped. */}
          {q.discountState === "held_pending_verification" && q.heldDiscountPercent != null && (
            <div className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3">
              <p className="text-xs leading-relaxed text-amber-800">
                {q.heldDiscountAmountCents != null
                  ? t("quote.heldWithAmount", {
                      name: learner.name,
                      percent: q.heldDiscountPercent,
                      amount: `${formatCents(q.heldDiscountAmountCents)}${per}`,
                    })
                  : t("quote.held", { name: learner.name, percent: q.heldDiscountPercent })}
              </p>
            </div>
          )}
          {appliedCode && !q.campaignEvaluation && (
            <p role="status" data-testid="campaign-not-applied" className="mb-3 rounded-lg border border-subtle bg-surface px-4 py-3 text-xs text-muted-strong">
              {t("quote.notApplied", { code: appliedCode })}
            </p>
          )}
          {q.campaignEvaluation && q.campaignEvaluation.selectedOffer !== "campaign" && (
            <p role="status" data-testid="campaign-not-selected" className="mb-3 rounded-lg border border-subtle bg-surface px-4 py-3 text-xs text-muted-strong">
              {t("quote.notSelected", {
                code: q.campaignEvaluation.code,
                reason: campaignReasonMessage(q.campaignEvaluation.reason, t) ?? q.campaignEvaluation.explanation ?? "",
              })}
            </p>
          )}
          <dl
            className="flex flex-col gap-2 text-sm text-muted-strong"
            aria-label={th("rowAria.paid", {
              name: learner.name,
              plan: PLAN_LABELS[q.planId] ?? q.planId,
              pos: ord(q.paidLearnerPosition),
              list: `${formatCents(q.listAmountCents)}${per}`,
              percent: q.discountPercent,
              discount: formatCents(q.discountAmountCents),
              net: `${formatCents(q.netAmountCents)}${per}`,
            })}
          >
            <div className="flex items-baseline justify-between">
              <dt>
                {t("quote.listPrice", {
                  plan: PLAN_LABELS[q.planId] ?? q.planId,
                  interval: interval === "annual" ? th("annual") : th("monthly"),
                })}
              </dt>
              <dd className="font-bold">{formatCents(q.listAmountCents)}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt>{t("quote.position")}</dt>
              <dd>
                <span
                  className="rounded-pill bg-surface px-2.5 py-0.5 text-xs font-bold"
                  aria-label={th("positionAria", { pos: ord(q.paidLearnerPosition) })}
                >
                  {th("paidLearner", { pos: ord(q.paidLearnerPosition) })}
                </span>
              </dd>
            </div>
            <div className="flex items-baseline justify-between text-emerald-600">
              <dt>
                {t("quote.discount")}{q.discountPercent > 0 ? ` (${q.discountPercent}%)` : ""}
              </dt>
              <dd className="font-extrabold">
                {q.discountAmountCents > 0 ? `−${formatCents(q.discountAmountCents)}` : `— ${th("paidLearner", { pos: ord(q.paidLearnerPosition) })}`}
              </dd>
            </div>
            <div className="flex items-baseline justify-between border-t border-subtle pt-2">
              <dt className="font-extrabold text-ink">{t("quote.price", { name: learner.name })}</dt>
              <dd className="font-heading text-xl font-bold text-ink">
                {formatCents(q.netAmountCents)}
                <span className="text-xs font-semibold text-muted-faint">{per}</span>
              </dd>
            </div>
            {campaign && (
              <>
                <div className="flex items-baseline justify-between text-emerald-600" data-testid="campaign-line">
                  <dt>
                    {campaign.code}
                    {campaign.discountPercent != null ? ` (${t("quote.campaignPercent", { percent: campaign.discountPercent })})` : ` (${t("quote.firstChargeOnly")})`}
                  </dt>
                  <dd className="font-extrabold">
                    {campaign.firstChargeDiscountCents != null ? `−${formatCents(campaign.firstChargeDiscountCents)}` : "—"}
                  </dd>
                </div>
                {campaign.firstChargeNetAmountCents != null && (
                  <div className="flex items-baseline justify-between text-xs" data-testid="first-charge-line">
                    <dt>{t("quote.firstCharge")}</dt>
                    <dd className="font-bold">{formatCents(campaign.firstChargeNetAmountCents)}</dd>
                  </div>
                )}
                <div className="flex items-baseline justify-between text-xs" data-testid="renewal-line">
                  <dt>{t("quote.renewsAt")}</dt>
                  <dd className="font-bold">
                    {formatCents(campaign.renewalNetAmountCents)}
                    {per}
                  </dd>
                </div>
              </>
            )}
            <div className="flex items-baseline justify-between text-xs text-muted">
              <dt>{t("quote.totalToday")}</dt>
              <dd>
                {formatCents(q.currentHouseholdTotalCents)}{th("perMonth")}
                {(q.currentHouseholdAnnualTotalCents ?? 0) > 0 &&
                  ` + ${formatCents(q.currentHouseholdAnnualTotalCents)}${th("perYear")}`}
              </dd>
            </div>
            <div className="flex items-baseline justify-between text-xs">
              <dt className="font-bold">{t("quote.totalAfter", { name: learner.name })}</dt>
              <dd className="font-extrabold">
                {formatCents(q.projectedHouseholdTotalCents)}{th("perMonth")}
                {(q.projectedHouseholdAnnualTotalCents ?? 0) > 0 &&
                  ` + ${formatCents(q.projectedHouseholdAnnualTotalCents)}${th("perYear")}`}
              </dd>
            </div>
          </dl>

          <button
            type="button"
            role="checkbox"
            aria-checked={consent}
            aria-label={t("quote.consentAria", {
              name: learner.name,
              amount: `${formatCents(q.netAmountCents)}${per}`,
              percent: q.discountPercent,
              campaign: campaignClause,
            })}
            onClick={() => setConsent((c) => !c)}
            className="mt-4 flex w-full items-start gap-2.5 rounded-lg border border-default bg-surface px-3.5 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
          >
            <span
              aria-hidden
              className={[
                "grid size-5 shrink-0 place-items-center rounded-sm border-2 text-sm font-black text-white",
                consent ? "border-action bg-action" : "border-default bg-card",
              ].join(" ")}
            >
              {consent ? "✓" : ""}
            </span>
            <span className="text-xs leading-relaxed text-muted-strong">
              {t.rich("quote.consent", {
                name: learner.name,
                amount: `${formatCents(q.netAmountCents)}${per}`,
                percent: q.discountPercent,
                campaign: campaignClause,
                b: (chunks) => <strong>{chunks}</strong>,
              })}
            </span>
          </button>

          <button
            type="button"
            onClick={pay}
            disabled={!consent || busy}
            className={[
              "mt-3.5 w-full rounded-pill bg-action hover:bg-action-hover py-3 font-heading text-sm font-bold text-white transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2 motion-reduce:transition-none",
              !consent || busy ? "opacity-45" : "hover:-translate-y-0.5 motion-reduce:hover:translate-y-0",
            ].join(" ")}
          >
            {busy ? t("quote.starting") : t("quote.pay", { amount: `${formatCents(q.netAmountCents)}${per}` })}
          </button>
          {error && (
            <p role="alert" className="mt-3 text-sm font-semibold text-error">
              {error}
            </p>
          )}
          <p className="mt-2.5 text-center text-xs text-muted-faint">
            {t("quote.quote")} {q.checkoutAttemptId} · {t("quote.expires")}{" "}
            {new Date(q.expiresAt).toLocaleString(locale, {
              month: "short",
              day: "numeric",
              hour: "numeric",
              minute: "2-digit",
            })}{" "}
            · policy {q.policyVersion}
          </p>
        </>
      )}
    </Card>
  );
}

const CAMPAIGN_REASONS = new Set([
  "not_found",
  "not_a_price_campaign",
  "inactive",
  "not_active_yet",
  "expired",
  "exhausted",
  "per_user_limit_reached",
  "customer_restricted",
  "household_discount_selected",
  "household_pending_verification",
]);

/** Translator scoped to `billing.addLearner`. */
type JourneyTranslate = (key: string, values?: Record<string, string | number>) => string;

export function campaignReasonMessage(reason: string | null | undefined, t: JourneyTranslate): string | null {
  return reason && CAMPAIGN_REASONS.has(reason) ? t(`campaign.reason.${reason}`) : null;
}

export function campaignErrorMessage(code: string, t: JourneyTranslate): string | null {
  if (!code.startsWith("campaign.")) return null;
  const clause = campaignReasonMessage(code.slice("campaign.".length), t);
  return clause ? t("campaign.cantUse", { clause }) : t("campaign.cantApply");
}
