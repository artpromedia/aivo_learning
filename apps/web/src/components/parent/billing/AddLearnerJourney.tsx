"use client";

import * as React from "react";
import Link from "next/link";
import * as api from "@/lib/api";
import { householdBillingErrorCode } from "@/lib/api/householdBillingErrorCode";
import { useResult } from "@/lib/api/useResult";
import { Card } from "@/components/primitives/Card";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import {
  discountCentsHalfUp,
  formatCents,
  ordinal,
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

const SPONSOR_LABELS: Record<string, string> = {
  district: "school district",
  school: "school",
  enterprise: "organization",
  pilot: "pilot program",
  scholarship: "scholarship",
  ngo: "sponsoring organization",
};

export function AddLearnerJourney({
  parentId,
  preselectedLearnerId,
}: {
  parentId: string;
  preselectedLearnerId?: string;
}) {
  const roster = useResult(() => api.listLearnersForParent(parentId), [parentId]);
  const summary = useResult(() => api.getHouseholdSummary(), []);
  const catalog = useResult(() => api.getHouseholdBillingCatalog(), []);

  const [learnerId, setLearnerId] = React.useState<string | null>(preselectedLearnerId ?? null);
  const [planId, setPlanId] = React.useState<PaidPlanId>("pro");
  const [interval, setInterval] = React.useState<Interval>("monthly");

  if (roster.status === "loading" || summary.status === "loading" || catalog.status === "loading") {
    return <Loading label="Loading your household…" />;
  }
  if (roster.status === "error" || summary.status === "error" || catalog.status === "error") {
    const reload = () => {
      roster.reload();
      summary.reload();
      catalog.reload();
    };
    return <ErrorState onRetry={reload} retryLabel="Try again" helpLabel="Get help" />;
  }
  const s = summary.data;
  const tiers = catalog.data?.policy?.tiers ?? [];
  const paidPlans = (catalog.data?.plans ?? []).filter(
    (p): p is typeof p & { amountCents: number } =>
      p.selfServeCheckout && p.amountCents != null && p.amountCents > 0,
  );
  if (!s || tiers.length === 0 || paidPlans.length === 0) {
    return (
      <Card padding="lg">
        <p className="text-sm text-muted">
          Household billing is unavailable right now. Please try again shortly.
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
      name: [l.firstName, l.lastName].filter(Boolean).join(" ") || "Learner",
      age: l.age ?? null,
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
  return (
    <Card padding="lg">
      <div className="mb-1 font-heading text-base font-bold text-ink">Who&apos;s joining AIVO?</div>
      <p className="mb-4 text-[12.5px] text-muted">
        Each learner gets their own subscription and learner brain.
      </p>
      <div className="flex flex-col gap-2" role="radiogroup" aria-label="Choose the learner">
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
                "flex items-center gap-3 rounded-[14px] border px-3.5 py-2.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 motion-reduce:transition-none",
                subscribed
                  ? "cursor-not-allowed border-subtle bg-surface opacity-70"
                  : active
                    ? "border-2 border-primary bg-primary/5"
                    : "border-default bg-card hover:bg-surface",
              ].join(" ")}
            >
              <span
                aria-hidden
                className="grid size-9 shrink-0 place-items-center rounded-full font-heading text-[15px] font-bold text-white"
                style={{ backgroundColor: subscribed ? "#94A3B8" : AVATAR_COLORS[i % AVATAR_COLORS.length] }}
              >
                {e.name.charAt(0).toUpperCase()}
              </span>
              <span className="flex-1">
                <span className={`block text-[13.5px] font-extrabold ${subscribed ? "text-muted-faint" : "text-ink"}`}>
                  {e.name}
                  {e.age != null ? ` · ${e.age}` : ""}
                </span>
                <span className="block text-[11.5px] text-muted-faint">
                  {sponsored
                    ? // E2 — the sponsor covers full entitlements; a household
                      // subscription would double-purchase this learner.
                      `${e.name} doesn't need a household subscription — their ${SPONSOR_LABELS[e.sponsoredBy!] ?? "sponsor"} covers full access. You'll be notified if that changes.`
                    : subscribed
                      ? `Already subscribed — ${PLAN_LABELS[e.subscribedPlanId!] ?? e.subscribedPlanId}`
                      : "No subscription yet"}
                </span>
              </span>
              {sponsored && (
                <span className="shrink-0 rounded-pill border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[10.5px] font-bold text-indigo-700">
                  Sponsored
                </span>
              )}
              {active && !subscribed && (
                <span aria-hidden className="font-extrabold text-primary">
                  ✓
                </span>
              )}
            </button>
          );
        })}
        <Link
          href="/parent/learners"
          className="flex items-center gap-3 rounded-[14px] border border-dashed border-default px-3.5 py-2.5 text-[13px] font-bold text-muted-strong transition hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary motion-reduce:transition-none"
        >
          <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-surface font-extrabold text-muted">
            +
          </span>
          Create a new learner profile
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
  nextPosition,
  nextPercent,
  onPlan,
  onInterval,
}: {
  learner: RosterEntry;
  plans: { id: string; name: string; amountCents: number; annualAmountCents: number | null }[];
  planId: PaidPlanId;
  interval: Interval;
  nextPosition: number;
  nextPercent: number;
  onPlan: (p: PaidPlanId) => void;
  onInterval: (iv: Interval) => void;
}) {
  const per = interval === "annual" ? "/yr" : "/mo";
  return (
    <Card padding="lg">
      <div className="mb-1 font-heading text-base font-bold text-ink">A plan just for {learner.name}</div>
      <p className="mb-4 text-[12.5px] text-muted">
        {nextPercent > 0
          ? `As your ${ordinal(nextPosition)} paid learner, ${learner.name}'s plan gets ${nextPercent}% off — whichever plan you pick.`
          : `${learner.name} is your ${ordinal(nextPosition)} paid learner, at full list price. Each additional learner after that saves more.`}
      </p>
      <div className="flex flex-col gap-2.5" role="radiogroup" aria-label={`Choose ${learner.name}'s plan`}>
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
                "flex flex-col items-start gap-0.5 rounded-[14px] border px-4 py-3 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 motion-reduce:transition-none",
                active ? "border-2 border-primary bg-primary/5" : "border-default bg-card hover:bg-surface",
              ].join(" ")}
            >
              <span className="font-heading text-[15px] font-bold text-ink">{p.name}</span>
              <span className="text-[13px] font-extrabold text-emerald-600">
                {formatCents(net)}
                {per}{" "}
                {off > 0 && (
                  <span className="font-semibold text-muted-faint line-through">{formatCents(list)}</span>
                )}
              </span>
              <span className="text-[11.5px] text-muted-faint">
                Preview price — confirmed on the quote below.
              </span>
            </button>
          );
        })}
      </div>
      <div className="mt-3.5 flex gap-2" role="group" aria-label="Billing interval">
        {(["monthly", "annual"] as const).map((iv) => (
          <button
            key={iv}
            type="button"
            aria-pressed={interval === iv}
            onClick={() => onInterval(iv)}
            className={[
              "rounded-pill px-4 py-1.5 text-[12.5px] font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary motion-reduce:transition-none",
              interval === iv ? "bg-[#0F172A] text-white" : "border border-default bg-card text-muted-strong hover:bg-surface",
            ].join(" ")}
          >
            {iv === "monthly" ? "Monthly" : "Annual · 2 months free"}
          </button>
        ))}
      </div>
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

  const per = interval === "annual" ? "/yr" : "/mo";
  const q = quote.status === "success" ? quote.data : undefined;
  const quoteErrorCode = quote.status === "error" ? householdBillingErrorCode(quote) : undefined;
  const campaignError = appliedCode && quoteErrorCode ? campaignErrorMessage(quoteErrorCode) : null;
  const campaign = q?.campaignEvaluation?.selectedOffer === "campaign" ? q.campaignEvaluation : null;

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
    const t = setTimeout(() => {
      setConsent(false);
      setExpiredNotice(true);
      quote.reload();
    }, Math.max(0, Math.min(ms, 2_147_000_000)));
    return () => clearTimeout(t);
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
      setError(`${learner.name} already has a live subscription — nothing was charged.`);
      return;
    }
    if (code === "LEARNER_SPONSORED") {
      setError(
        `${learner.name}'s access is sponsored — they don't need a household subscription, and nothing was charged.`,
      );
      return;
    }
    if (code === "PROVIDER_CANNOT_REPRESENT_DISCOUNT") {
      setError(
        "Our payment provider can't apply this household discount automatically yet. Your account has been routed to our billing team — no incorrect amount was charged.",
      );
      return;
    }
    const campaignMsg = code ? campaignErrorMessage(code) : null;
    if (campaignMsg) {
      setError(`${campaignMsg} Nothing was charged.`);
      setConsent(false);
      quote.reload();
      return;
    }
    setError(res.error?.message ?? "Checkout is unavailable right now. Please try again.");
  }

  return (
    <Card padding="lg">
      <div className="mb-3 font-heading text-base font-bold text-ink">
        {learner.name}&apos;s individual learner subscription
      </div>

      {requoted && q && (
        <div role="alert" className="mb-3 rounded-[14px] border border-amber-200 bg-amber-50 px-4 py-3">
          <div className="text-[13px] font-extrabold text-amber-900">
            The price changed before checkout
          </div>
          <p className="mt-0.5 text-[12.5px] leading-relaxed text-amber-800">
            Your previous quote ({formatCents(requoted.oldNetCents)}
            {per}) is no longer valid — your household&apos;s paid learners changed. Review{" "}
            {learner.name}&apos;s new price ({formatCents(q.netAmountCents)}
            {per}) and approve it again below. Nothing has been charged.
          </p>
        </div>
      )}

      {quote.status === "loading" && (
        <div aria-busy="true">
          <Loading label="Household prices are updating. Totals will refresh shortly." />
        </div>
      )}
      <form onSubmit={applyCode} className="mb-3 flex flex-wrap items-end gap-2" aria-label="Promotion code">
        <label className="flex min-w-[12rem] flex-1 flex-col text-[12.5px] font-bold text-muted-strong">
          Promotion code (optional)
          <input
            value={codeDraft}
            onChange={(e) => setCodeDraft(e.target.value)}
            autoComplete="off"
            className="mt-1 rounded-[11px] border border-subtle bg-card px-3 py-2 text-[13.5px] font-normal text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          />
        </label>
        <button
          type="submit"
          disabled={!codeDraft.trim() || busy || quote.status === "loading"}
          className="rounded-pill border border-primary/40 px-4 py-2 text-[13px] font-bold text-primary disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          Apply
        </button>
        {appliedCode && (
          <button
            type="button"
            onClick={() => {
              setAppliedCode(null);
              setCodeDraft("");
            }}
            className="px-2 py-2 text-[12.5px] font-semibold text-muted underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            Remove code
          </button>
        )}
      </form>

      {expiredNotice && q && (
        <p role="status" className="mb-3 rounded-[14px] border border-amber-200 bg-amber-50 px-4 py-3 text-[12.5px] text-amber-800">
          Your previous quote expired, so we fetched a fresh price. Review it and approve again — nothing has been charged.
        </p>
      )}

      {quote.status === "error" &&
        (campaignError ? (
          <div role="alert" data-testid="campaign-code-error" className="mb-3 rounded-[14px] border border-amber-200 bg-amber-50 px-4 py-3 text-[12.5px] text-amber-900">
            {campaignError} Remove the code to see your price without it.
          </div>
        ) : (
          <ErrorState onRetry={quote.reload} retryLabel="Try again" helpLabel="Get help" />
        ))}

      {q && (
        <>
          {/* E3 — the household is unverified: this quote charges list; the
              held ladder value is shown, never silently dropped. */}
          {q.discountState === "held_pending_verification" && q.heldDiscountPercent != null && (
            <div className="mb-3 rounded-[14px] border border-amber-200 bg-amber-50 px-4 py-3">
              <p className="text-[12.5px] leading-relaxed text-amber-800">
                {learner.name} qualifies for the {q.heldDiscountPercent}% additional learner
                discount
                {q.heldDiscountAmountCents != null && (
                  <> (−{formatCents(q.heldDiscountAmountCents)}{per})</>
                )}
                . It applies — retroactively, as a credit — once your household is verified.
                Until then this quote is at list price.
              </p>
            </div>
          )}
          {appliedCode && !q.campaignEvaluation && (
            <p role="status" data-testid="campaign-not-applied" className="mb-3 rounded-[14px] border border-subtle bg-surface px-4 py-3 text-[12.5px] text-muted-strong">
              The code {appliedCode} isn&apos;t included in this price — household checkout can&apos;t apply promotion
              codes here yet. The price below is what you&apos;d pay.
            </p>
          )}
          {q.campaignEvaluation && q.campaignEvaluation.selectedOffer !== "campaign" && (
            <p role="status" data-testid="campaign-not-selected" className="mb-3 rounded-[14px] border border-subtle bg-surface px-4 py-3 text-[12.5px] text-muted-strong">
              {q.campaignEvaluation.code} isn&apos;t used in this price —{" "}
              {campaignReasonMessage(q.campaignEvaluation.reason) ?? q.campaignEvaluation.explanation} Offers aren&apos;t
              stacked; the price below is what you&apos;d pay.
            </p>
          )}
          <dl
            className="flex flex-col gap-2 text-[13.5px] text-muted-strong"
            aria-label={`${learner.name}, ${PLAN_LABELS[q.planId]} individual learner subscription. ${ordinal(q.paidLearnerPosition)} paid learner. List ${formatCents(q.listAmountCents)}${per}. Additional learner discount ${q.discountPercent} percent, minus ${formatCents(q.discountAmountCents)}. Net ${formatCents(q.netAmountCents)}${per}.`}
          >
            <div className="flex items-baseline justify-between">
              <dt>
                List price — {PLAN_LABELS[q.planId]}, {interval}
              </dt>
              <dd className="font-bold">{formatCents(q.listAmountCents)}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt>Household position</dt>
              <dd>
                <span
                  className="rounded-pill bg-surface px-2.5 py-0.5 text-[12px] font-bold"
                  aria-label={`${ordinal(q.paidLearnerPosition)} paid learner position. Positions can change when paid learners join or leave.`}
                >
                  {ordinal(q.paidLearnerPosition)} paid learner
                </span>
              </dd>
            </div>
            <div className="flex items-baseline justify-between text-emerald-600">
              <dt>
                Additional learner discount{q.discountPercent > 0 ? ` (${q.discountPercent}%)` : ""}
              </dt>
              <dd className="font-extrabold">
                {q.discountAmountCents > 0 ? `−${formatCents(q.discountAmountCents)}` : `— ${ordinal(q.paidLearnerPosition)} paid learner`}
              </dd>
            </div>
            <div className="flex items-baseline justify-between border-t border-subtle pt-2">
              <dt className="font-extrabold text-ink">{learner.name}&apos;s price</dt>
              <dd className="font-heading text-[20px] font-bold text-ink">
                {formatCents(q.netAmountCents)}
                <span className="text-[12px] font-semibold text-muted-faint">{per}</span>
              </dd>
            </div>
            {campaign && (
              <>
                <div className="flex items-baseline justify-between text-emerald-600" data-testid="campaign-line">
                  <dt>
                    {campaign.code}
                    {campaign.discountPercent != null ? ` (${campaign.discountPercent}% off the first charge)` : " (first charge only)"}
                  </dt>
                  <dd className="font-extrabold">
                    {campaign.firstChargeDiscountCents != null ? `−${formatCents(campaign.firstChargeDiscountCents)}` : "—"}
                  </dd>
                </div>
                {campaign.firstChargeNetAmountCents != null && (
                  <div className="flex items-baseline justify-between text-[12.5px]" data-testid="first-charge-line">
                    <dt>First charge</dt>
                    <dd className="font-bold">{formatCents(campaign.firstChargeNetAmountCents)}</dd>
                  </div>
                )}
                <div className="flex items-baseline justify-between text-[12.5px]" data-testid="renewal-line">
                  <dt>Then renews at</dt>
                  <dd className="font-bold">
                    {formatCents(campaign.renewalNetAmountCents)}
                    {per}
                  </dd>
                </div>
              </>
            )}
            <div className="flex items-baseline justify-between text-[12.5px] text-muted">
              <dt>Household total today</dt>
              <dd>
                {formatCents(q.currentHouseholdTotalCents)}/mo
                {(q.currentHouseholdAnnualTotalCents ?? 0) > 0 &&
                  ` + ${formatCents(q.currentHouseholdAnnualTotalCents)}/yr`}
              </dd>
            </div>
            <div className="flex items-baseline justify-between text-[12.5px]">
              <dt className="font-bold">Household total after adding {learner.name}</dt>
              <dd className="font-extrabold">
                {formatCents(q.projectedHouseholdTotalCents)}/mo
                {(q.projectedHouseholdAnnualTotalCents ?? 0) > 0 &&
                  ` + ${formatCents(q.projectedHouseholdAnnualTotalCents)}/yr`}
              </dd>
            </div>
          </dl>

          <button
            type="button"
            role="checkbox"
            aria-checked={consent}
            aria-label={`I approve ${learner.name}'s subscription at ${formatCents(q.netAmountCents)} per ${interval === "annual" ? "year" : "month"} with the ${q.discountPercent}% additional learner discount applied${campaign ? `, and ${campaign.code} on the first charge${campaign.firstChargeNetAmountCents != null ? ` (${formatCents(campaign.firstChargeNetAmountCents)})` : ""}` : ""}.`}
            onClick={() => setConsent((c) => !c)}
            className="mt-4 flex w-full items-start gap-2.5 rounded-[14px] border border-primary/25 bg-primary/5 px-3.5 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <span
              aria-hidden
              className={[
                "grid size-5 shrink-0 place-items-center rounded-[6px] border-2 text-[13px] font-black text-white",
                consent ? "border-primary bg-primary" : "border-primary/40 bg-card",
              ].join(" ")}
            >
              {consent ? "✓" : ""}
            </span>
            <span className="text-[12.5px] leading-relaxed text-muted-strong">
              I approve {learner.name}&apos;s subscription at{" "}
              <strong>
                {formatCents(q.netAmountCents)}
                {per}
              </strong>{" "}
              ({q.discountPercent}% additional learner discount applied
              {campaign
                ? `, plus ${campaign.code} on the first charge${campaign.firstChargeNetAmountCents != null ? ` — first charge ${formatCents(campaign.firstChargeNetAmountCents)}` : ""}`
                : ""}). Prices may shift if my
              household&apos;s paid learners change — I&apos;ll always be shown the change first.
            </span>
          </button>

          <button
            type="button"
            onClick={pay}
            disabled={!consent || busy}
            className={[
              "mt-3.5 w-full rounded-pill bg-gradient-primary py-3 font-heading text-[14px] font-bold text-white shadow-purple transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 motion-reduce:transition-none",
              !consent || busy ? "opacity-45" : "hover:-translate-y-0.5 motion-reduce:hover:translate-y-0",
            ].join(" ")}
          >
            {busy
              ? "Starting checkout…"
              : `Confirm and pay ${formatCents(q.netAmountCents)}${per}`}
          </button>
          {error && (
            <p role="alert" className="mt-3 text-sm font-semibold text-error">
              {error}
            </p>
          )}
          <p className="mt-2.5 text-center text-[11.5px] text-muted-faint">
            Quote {q.checkoutAttemptId} · expires{" "}
            {new Date(q.expiresAt).toLocaleString(undefined, {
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

const CAMPAIGN_REASON_COPY: Record<string, string> = {
  not_found: "we couldn't find that code — check the spelling.",
  not_a_price_campaign: "it grants access rather than a price discount; redeem it from your billing page instead.",
  inactive: "it is no longer available.",
  not_active_yet: "it isn't active yet.",
  expired: "it has expired.",
  exhausted: "it has reached its redemption limit.",
  per_user_limit_reached: "you've already used it the maximum number of times.",
  customer_restricted: "it is reserved for a different account.",
  household_discount_selected: "your recurring household discount applies instead, and it repeats every renewal.",
  household_pending_verification: "your household is still being verified, so no discount applies to this quote yet.",
};

/** Plain-language copy for a quote's campaign evaluation reason (lower-case clause). */
export function campaignReasonMessage(reason: string | null | undefined): string | null {
  return reason ? (CAMPAIGN_REASON_COPY[reason] ?? null) : null;
}

/** Checkout-time `campaign.<reason>` codes (422/409) → a full sentence; null for non-campaign errors. */
export function campaignErrorMessage(code: string): string | null {
  if (!code.startsWith("campaign.")) return null;
  const clause = campaignReasonMessage(code.slice("campaign.".length));
  return clause ? `This code can't be used: ${clause}` : "This code can't be applied.";
}
