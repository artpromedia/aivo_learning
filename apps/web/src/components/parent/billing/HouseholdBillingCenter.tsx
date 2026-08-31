"use client";

import * as React from "react";
import Link from "next/link";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { Card } from "@/components/primitives/Card";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { formatCents, ordinal } from "@/lib/billing/householdEstimator";

/**
 * Household billing center (design 04) + cancellation impact preview
 * (design 05).
 *
 * Server-authoritative throughout: one row per learner subscription from
 * GET /billing/households/mine/summary — position, discount, net, and the
 * household total are SERVER fields (the client never sums rows or derives
 * ladder positions). Cancels fetch the server impact preview first and are
 * honest UI: equal-weight buttons, deltas shown before confirming, restore
 * window stated, no guilt copy.
 */

/** Learner avatar palette (tutor palette colors, keyed by row order). */
const AVATAR_COLORS = ["#7C3AED", "#06B6D4", "#EC4899", "#F59E0B", "#10B981"];

const PLAN_LABELS: Record<string, string> = { pro: "Pro", premium: "Premium" };

function planLabel(planId: string): string {
  return PLAN_LABELS[planId] ?? planId;
}

/** Sponsor funding source → parent-facing label. */
const SPONSOR_LABELS: Record<string, string> = {
  district: "school district",
  school: "school",
  enterprise: "organization",
  pilot: "pilot program",
  scholarship: "scholarship",
  ngo: "sponsoring organization",
};

function sponsorLabel(fundingSource: string): string {
  return SPONSOR_LABELS[fundingSource] ?? "sponsor";
}

/** E11 — store-owned subscriptions are managed (and priced) in the store. */
const STORE_MANAGE: Record<string, { name: string; href: string }> = {
  apple: { name: "App Store", href: "https://apps.apple.com/account/subscriptions" },
  google: { name: "Google Play", href: "https://play.google.com/store/account/subscriptions" },
};

function Spinner({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={[
        "inline-block size-3.5 shrink-0 animate-spin rounded-full border-2 border-primary/30 border-t-primary motion-reduce:animate-none",
        className ?? "",
      ].join(" ")}
    />
  );
}

function intervalLabel(interval: string): string {
  return interval === "annual" ? "Annual" : "Monthly";
}

function perSuffix(interval: string): string {
  return interval === "annual" ? "/yr" : "/mo";
}

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  } catch {
    return "—";
  }
}

interface LearnerLite {
  id: string;
  name: string;
  age: number | null;
}

function learnerName(learners: LearnerLite[], learnerId: string): LearnerLite {
  return (
    learners.find((l) => l.id === learnerId) ?? { id: learnerId, name: "Learner", age: null }
  );
}

export function HouseholdBillingCenter({ parentId }: { parentId: string }) {
  const summary = useResult(() => api.getHouseholdSummary(), []);
  const roster = useResult(() => api.listLearnersForParent(parentId), [parentId]);
  // Cancellation flow state: which learner's preview modal is open, and
  // whether a mutation is refreshing the totals (aria-busy on the header).
  const [cancelLearnerId, setCancelLearnerId] = React.useState<string | null>(null);
  const [recalculating, setRecalculating] = React.useState(false);
  const [actionError, setActionError] = React.useState<string | null>(null);
  // E4 — while a recalculation is in flight we keep the LAST server summary
  // on screen, dimmed and aria-busy with a spinner, instead of swapping the
  // whole table for a spinner (a stale number is never shown unflagged).
  const lastGood = React.useRef<api.HouseholdSummary | null>(null);
  if (summary.status === "success" && summary.data) lastGood.current = summary.data;
  const refreshing = summary.status === "loading" && lastGood.current != null;

  if (summary.status === "loading" && !lastGood.current) {
    return <Loading label="Loading household billing…" />;
  }
  if (summary.status === "error" || (summary.status === "success" && !summary.data)) {
    return <ErrorState onRetry={summary.reload} retryLabel="Try again" helpLabel="Get help" />;
  }
  const s = (summary.status === "success" ? summary.data : lastGood.current)!;
  const busyView = recalculating || refreshing;
  const learners: LearnerLite[] =
    roster.status === "success" && roster.data
      ? roster.data.map((l) => ({
          id: l.id,
          name: [l.firstName, l.lastName].filter(Boolean).join(" ") || "Learner",
          age: l.age ?? null,
        }))
      : [];
  const rows = s.subscriptions;
  const hasScheduledCancel = rows.some((r) => r.cancelAtPeriodEnd);

  async function refreshAfterChange() {
    setRecalculating(true);
    // Positions recalculate server-side; re-read rather than patching rows.
    await Promise.resolve(summary.reload());
    setRecalculating(false);
  }

  async function restore(learnerId: string) {
    setActionError(null);
    setRecalculating(true);
    const res = await api.restoreHouseholdLearnerSubscription(learnerId);
    if (res.status !== "success") {
      setActionError(res.error?.message ?? "Couldn't restore this subscription. Please try again.");
    }
    await Promise.resolve(summary.reload());
    setRecalculating(false);
  }

  return (
    <div className="flex flex-col gap-4">
      {/* E3 — verification hold: learners are charged list; the ladder is
          held and credited retroactively once the household is verified. */}
      {s.priceState === "held_pending_verification" && (
        <div className="rounded-card border border-amber-200 bg-amber-50 p-5" data-testid="verification-hold-banner">
          <div className="text-[13.5px] font-extrabold text-amber-900">
            Verify your household to unlock savings
          </div>
          <p className="mt-1 text-[12.5px] leading-relaxed text-amber-800">
            Your learners qualify for the additional learner discount
            {s.heldMonthlySavingsCents != null && s.heldMonthlySavingsCents > 0 && (
              <> — {formatCents(s.heldMonthlySavingsCents)}/mo in household savings</>
            )}
            . Until your household is verified, each learner is charged their plan&apos;s list
            price; once verified, the discount applies and the difference is credited
            retroactively.
          </p>
          <Link
            href="/parent/messages"
            className="mt-2.5 inline-flex items-center rounded-pill bg-amber-500 px-4 py-2 text-[12.5px] font-extrabold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2"
          >
            Verify household
          </Link>
        </div>
      )}

      {/* E5 — a purchase is still being confirmed by its payment provider:
          totals exclude it until the verified event lands. */}
      {s.priceState === "provider_reconciling" && (
        <div
          className="flex items-center gap-2.5 rounded-card border border-default bg-surface px-5 py-3.5"
          role="status"
          data-testid="provider-reconciling-banner"
        >
          <Spinner />
          <p className="text-[12.5px] text-muted-strong">
            A subscription is waiting for its payment provider&apos;s confirmation — household
            totals exclude it until the provider confirms (usually under a minute).
          </p>
        </div>
      )}

      <Card padding="lg">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-subtle pb-5">
          <div>
            <h1 className="font-heading text-[22px] font-bold text-ink">Billing &amp; subscriptions</h1>
            <p className="mt-0.5 text-[13px] text-muted">
              Each learner keeps their own plan — manage them independently.
            </p>
            {busyView && (
              <p className="mt-1.5 flex items-center gap-2 text-[12.5px] font-bold text-primary-dark">
                <Spinner /> Updating household prices… nothing is charged meanwhile.
              </p>
            )}
          </div>
          <div
            className={busyView ? "flex items-center gap-5 opacity-50" : "flex items-center gap-5"}
            aria-busy={busyView}
            role="status"
            aria-live="polite"
            aria-label={
              busyView
                ? "Household prices are updating. Totals will refresh shortly."
                : `Your household monthly total ${formatCents(s.householdTotalCents)}.`
            }
          >
            <div className="text-right">
              <div className="text-[11px] font-extrabold uppercase tracking-[0.08em] text-muted-faint">
                Your household monthly total
              </div>
              <div className="font-heading text-[26px] font-bold text-ink">
                {formatCents(s.householdTotalCents)}
                <span className="text-[13px] text-muted-faint">/mo</span>
              </div>
              {(s.annualHouseholdTotalCents ?? 0) > 0 && (
                <div className="text-[12.5px] font-bold text-muted-strong">
                  + {formatCents(s.annualHouseholdTotalCents)}
                  <span className="text-muted-faint">/yr billed annually</span>
                </div>
              )}
            </div>
            {hasScheduledCancel && (
              <div className="max-w-[220px] border-l border-subtle pl-5 text-right">
                {/* Renewal amounts after a scheduled cancel depend on the
                    server rebalance (remaining learners shift to lower
                    discounts) — the exact numbers live in each learner's
                    cancel preview, never a client-side sum of rows. */}
                <div className="text-[11px] font-extrabold uppercase tracking-[0.08em] text-amber-800">
                  Scheduled change
                </div>
                <div className="text-[12px] leading-snug text-muted">
                  A cancellation is scheduled — remaining learners&apos; positions and prices
                  rebalance at period end (see the cancel preview for exact amounts).
                </div>
              </div>
            )}
          </div>
        </div>

        {rows.length === 0 ? (
          <div className="py-10 text-center">
            <p className="font-heading text-base font-bold text-ink">No learner subscriptions yet</p>
            <p className="mx-auto mt-1 max-w-[420px] text-sm text-muted">
              Each learner gets an individual learner subscription. Additional learners earn your
              household an automatic discount.
            </p>
            <Link
              href="/parent/billing/add-learner"
              className="mt-4 inline-flex items-center rounded-pill bg-gradient-primary px-5 py-2.5 font-heading text-sm font-semibold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              Add a learner subscription
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] border-collapse text-left">
              <thead>
                <tr className="text-[10.5px] font-extrabold uppercase tracking-[0.07em] text-muted-faint">
                  <th className="py-3 pr-3 font-extrabold">Learner</th>
                  <th className="py-3 pr-3 font-extrabold">Plan</th>
                  <th className="py-3 pr-3 font-extrabold">Interval</th>
                  <th className="py-3 pr-3 text-right font-extrabold">List</th>
                  <th className="py-3 pr-3 font-extrabold">Position</th>
                  <th className="py-3 pr-3 text-right font-extrabold">Discount</th>
                  <th className="py-3 pr-3 text-right font-extrabold">Net price</th>
                  <th className="py-3 pr-3 font-extrabold">Renews</th>
                  <th className="py-3 pr-3 font-extrabold">Status</th>
                  <th className="py-3 font-extrabold">Actions</th>
                </tr>
              </thead>
              <tbody className={busyView ? "opacity-50" : undefined} aria-busy={busyView}>
                {rows.map((r, i) => {
                  const who = learnerName(learners, r.learnerId);
                  const per = perSuffix(r.billingInterval);
                  const sponsored = r.fundingSource !== "consumer";
                  const store = STORE_MANAGE[r.provider];
                  const pendingProvider = r.status === "pending_provider";
                  const positionText = sponsored
                    ? "Sponsored"
                    : r.paidLearnerPosition != null
                      ? `${ordinal(r.paidLearnerPosition)} paid learner`
                      : "—";
                  const rowAria = sponsored
                    ? `${who.name}, sponsored access covered by their ${sponsorLabel(r.fundingSource)}. Not a paid position.`
                    : r.paidLearnerPosition != null
                      ? `${who.name}, ${planLabel(r.planId)} individual learner subscription. ${ordinal(r.paidLearnerPosition)} paid learner. List ${formatCents(r.listAmountCents)}${per}. Additional learner discount ${r.discountPercent} percent, minus ${formatCents(r.discountAmountCents)}. Net ${formatCents(r.netAmountCents)}${per}.`
                      : `${who.name}, ${planLabel(r.planId)} individual learner subscription.`;
                  return (
                    <tr key={r.learnerSubscriptionId} aria-label={rowAria} className="border-t border-subtle text-[12.5px] text-muted-strong">
                      <td className="py-3.5 pr-3">
                        <span className="flex items-center gap-2.5">
                          <span
                            aria-hidden
                            className="grid size-9 shrink-0 place-items-center rounded-full font-heading text-[15px] font-bold text-white"
                            style={{ backgroundColor: AVATAR_COLORS[i % AVATAR_COLORS.length] }}
                          >
                            {who.name.charAt(0).toUpperCase()}
                          </span>
                          <span>
                            <span className="block font-extrabold text-ink">{who.name}</span>
                            <span className="block text-[11px] text-muted-faint">
                              {who.age != null ? `age ${who.age} · ` : ""}
                              {r.learnerSubscriptionId.slice(0, 8)}
                            </span>
                          </span>
                        </span>
                      </td>
                      <td className="py-3.5 pr-3 font-bold text-ink">{planLabel(r.planId)}</td>
                      <td className="py-3.5 pr-3">{intervalLabel(r.billingInterval)}</td>
                      <td className="py-3.5 pr-3 text-right">
                        {sponsored ? <span className="text-muted-faint">—</span> : formatCents(r.listAmountCents)}
                        {store && !sponsored && (
                          <span className="block text-[10.5px] text-muted-faint">set by the store</span>
                        )}
                      </td>
                      <td className="py-3.5 pr-3">
                        <span
                          className={
                            sponsored
                              ? "rounded-pill border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-bold text-indigo-700"
                              : "rounded-pill bg-surface px-2.5 py-1 text-[11px] font-bold text-muted-strong"
                          }
                          aria-label={
                            sponsored
                              ? "Sponsored — not a paid position."
                              : r.paidLearnerPosition != null
                                ? `${ordinal(r.paidLearnerPosition)} paid learner position. Positions can change when paid learners join or leave.`
                                : undefined
                          }
                        >
                          {positionText}
                        </span>
                      </td>
                      <td className="py-3.5 pr-3 text-right font-bold text-emerald-600">
                        {!sponsored && r.discountPercent > 0
                          ? `−${formatCents(r.discountAmountCents)} (${r.discountPercent}%)`
                          : "— "}
                      </td>
                      <td className="py-3.5 pr-3 text-right font-extrabold text-ink">
                        {sponsored ? (
                          <span className="text-muted-faint">
                            {formatCents(0)}
                            <span className="text-[11px] font-semibold">{per}</span>
                          </span>
                        ) : (
                          <>
                            {formatCents(r.netAmountCents)}
                            <span className="text-[11px] font-semibold text-muted-faint">{per}</span>
                          </>
                        )}
                      </td>
                      <td className="py-3.5 pr-3">{sponsored ? "—" : formatDate(r.renewalDate)}</td>
                      <td className="py-3.5 pr-3">
                        {pendingProvider ? (
                          <span className="flex items-center gap-1.5 text-[11px] font-bold text-muted">
                            <Spinner />
                            Waiting for {store?.name ?? "provider"} confirmation
                          </span>
                        ) : sponsored ? (
                          <span className="rounded-pill border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-bold text-indigo-700">
                            Covered by {sponsorLabel(r.fundingSource)}
                          </span>
                        ) : (
                          <StatusChip status={r.status} cancelAtPeriodEnd={r.cancelAtPeriodEnd} renewalDate={r.renewalDate} />
                        )}
                      </td>
                      <td className="py-3.5">
                        <span className="flex flex-wrap items-center gap-3">
                          {sponsored || pendingProvider ? (
                            <span className="text-[11.5px] text-muted-faint">
                              {sponsored ? "Managed by the sponsor" : "—"}
                            </span>
                          ) : store ? (
                            // E11 — the owning store sets the price and owns
                            // the lifecycle; deep-link there, never a local
                            // cancel/change that couldn't take effect.
                            <a
                              href={store.href}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[12px] font-bold text-primary hover:text-primary-dark"
                            >
                              Manage in {store.name}
                            </a>
                          ) : r.cancelAtPeriodEnd ? (
                            <button
                              type="button"
                              onClick={() => restore(r.learnerId)}
                              disabled={busyView}
                              className="text-[12px] font-extrabold text-primary hover:text-primary-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50"
                            >
                              Restore
                            </button>
                          ) : (
                            <>
                              <Link
                                href={`/parent/billing/upgrade?learnerId=${encodeURIComponent(r.learnerId)}`}
                                className="text-[12px] font-bold text-primary hover:text-primary-dark"
                              >
                                Change plan
                              </Link>
                              <button
                                type="button"
                                onClick={() => setCancelLearnerId(r.learnerId)}
                                disabled={busyView}
                                className="text-[12px] font-bold text-muted-faint hover:text-muted-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50"
                              >
                                Cancel
                              </button>
                            </>
                          )}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {actionError && (
          <p role="alert" className="mt-3 text-sm font-semibold text-error">
            {actionError}
          </p>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-subtle pt-4">
          <span className="text-[12px] text-muted">
            Positions follow subscription start order and recalculate automatically when a paid
            learner leaves, joins, or becomes sponsored.
          </span>
          <span className="font-mono text-[11px] text-muted-faint">
            policy {s.discountPolicyVersion} · calculated_at {s.calculatedAt}
          </span>
        </div>
      </Card>

      {rows.length > 0 && (
        <div>
          <Link
            href="/parent/billing/add-learner"
            className="inline-flex items-center rounded-pill border-2 border-dashed border-primary/40 bg-primary/5 px-5 py-2.5 font-heading text-sm font-bold text-primary transition hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 motion-reduce:transition-none"
          >
            + Add another learner
          </Link>
        </div>
      )}

      {cancelLearnerId && (
        <CancellationImpactModal
          learner={learnerName(learners, cancelLearnerId)}
          allLearners={learners}
          onClose={() => setCancelLearnerId(null)}
          onCancelled={async () => {
            setCancelLearnerId(null);
            await refreshAfterChange();
          }}
        />
      )}
    </div>
  );
}

function StatusChip({
  status,
  cancelAtPeriodEnd,
  renewalDate,
}: {
  status: string;
  cancelAtPeriodEnd: boolean;
  renewalDate: string | null;
}) {
  if (cancelAtPeriodEnd) {
    return (
      <span className="rounded-pill border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-800">
        Cancels {formatDate(renewalDate)}
      </span>
    );
  }
  switch (status) {
    case "active":
      return <span className="rounded-pill bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-600">Paid</span>;
    case "trialing":
      return <span className="rounded-pill bg-sky-50 px-2.5 py-1 text-[11px] font-bold text-sky-700">Trial</span>;
    case "past_due":
      return <span className="rounded-pill border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-800">Payment issue</span>;
    case "pending_provider":
      return <span className="rounded-pill bg-surface px-2.5 py-1 text-[11px] font-bold text-muted">Confirming…</span>;
    default:
      return <span className="rounded-pill bg-surface px-2.5 py-1 text-[11px] font-bold text-muted">{status}</span>;
  }
}

/**
 * Cancellation impact preview (design 05). Fetches the SERVER preview before
 * any confirm: remaining learners' position shifts, per-learner price
 * changes, and both household totals. Honest patterns only — equal-weight
 * buttons, no pre-selected retention, restore window stated.
 */
function CancellationImpactModal({
  learner,
  allLearners,
  onClose,
  onCancelled,
}: {
  learner: LearnerLite;
  allLearners: LearnerLite[];
  onClose: () => void;
  onCancelled: () => void | Promise<void>;
}) {
  const preview = useResult(() => api.getLearnerCancellationPreview(learner.id), [learner.id]);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function confirm() {
    setBusy(true);
    setError(null);
    const res = await api.cancelHouseholdLearnerSubscription(learner.id);
    setBusy(false);
    if (res.status === "success") {
      await onCancelled();
      return;
    }
    setError(res.error?.message ?? "Couldn't schedule the cancellation. Please try again.");
  }

  const p = preview.status === "success" ? preview.data : undefined;
  const endDate = p?.effectiveAt ? formatDate(p.effectiveAt) : null;

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-[#0F172A]/55 p-4"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="cancel-preview-h"
        className="w-full max-w-[640px] rounded-card bg-card p-6 shadow-modal sm:p-8"
      >
        <h2 id="cancel-preview-h" className="font-heading text-[20px] font-bold text-ink">
          Cancel {learner.name}&apos;s subscription?
        </h2>

        {preview.status === "loading" && <Loading label="Checking the impact on your household…" />}
        {preview.status === "error" && (
          <ErrorState onRetry={preview.reload} retryLabel="Try again" helpLabel="Get help" />
        )}

        {p && (
          <>
            <p className="mt-2 text-[13.5px] leading-relaxed text-muted-strong">
              {learner.name} keeps full access until{" "}
              <strong>{endDate ?? "the end of the current period"}</strong>, then their plan ends.
              {p.projectedRemainingLearners.length > 0 && (
                <>
                  {" "}
                  Because {learner.name} holds a paid position, the other learners&apos; positions —
                  and prices — will shift at their next renewal:
                </>
              )}
            </p>

            {p.projectedRemainingLearners.length > 0 && (
              <div className="mt-4 overflow-hidden rounded-[16px] border border-default">
                <table className="w-full border-collapse text-left">
                  <caption className="sr-only">
                    Price changes for remaining learners if {learner.name}&apos;s plan ends
                  </caption>
                  <thead>
                    <tr className="bg-surface text-[10.5px] font-extrabold uppercase tracking-[0.07em] text-muted-faint">
                      <th className="px-4 py-2.5 font-extrabold">Learner</th>
                      <th className="px-4 py-2.5 font-extrabold">Position</th>
                      <th className="px-4 py-2.5 text-right font-extrabold">Now</th>
                      <th className="px-4 py-2.5 text-right font-extrabold">After</th>
                      <th className="px-4 py-2.5 text-right font-extrabold">Change</th>
                    </tr>
                  </thead>
                  <tbody>
                    {p.projectedRemainingLearners.map((r) => {
                      const who = allLearners.find((l) => l.id === r.learnerId);
                      const rises = r.deltaCents > 0;
                      const falls = r.deltaCents < 0;
                      return (
                        <tr key={r.learnerId} className="border-t border-subtle text-[13px] text-muted-strong">
                          <td className="px-4 py-2.5 font-bold text-ink">{who?.name ?? "Learner"}</td>
                          <td className="px-4 py-2.5 text-[12px] text-muted">
                            {r.fromPosition === r.toPosition
                              ? `stays ${ordinal(r.toPosition)}`
                              : `${ordinal(r.fromPosition)} → ${ordinal(r.toPosition)}`}
                          </td>
                          <td className="px-4 py-2.5 text-right">{formatCents(r.fromNetAmountCents)}</td>
                          <td className="px-4 py-2.5 text-right font-bold">{formatCents(r.toNetAmountCents)}</td>
                          <td className="px-4 py-2.5 text-right">
                            <span
                              className={
                                rises
                                  ? "rounded-pill bg-amber-50 px-2 py-0.5 text-[11.5px] font-extrabold text-amber-800"
                                  : falls
                                    ? "rounded-pill bg-emerald-50 px-2 py-0.5 text-[11.5px] font-extrabold text-emerald-600"
                                    : "text-[11.5px] font-bold text-muted-faint"
                              }
                            >
                              {r.deltaCents === 0 ? "no change" : `${rises ? "+" : "−"}${formatCents(Math.abs(r.deltaCents))}`}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <div className="mt-4 flex flex-col gap-3 sm:flex-row">
              <div className="flex-1 rounded-[14px] border border-default bg-surface px-4 py-3">
                <div className="text-[11px] font-extrabold uppercase tracking-[0.07em] text-muted-faint">
                  Your household monthly total now
                </div>
                <div className="font-heading text-[19px] font-bold text-ink">
                  {formatCents(p.currentHouseholdTotalCents)}/mo
                </div>
                {(p.currentHouseholdAnnualTotalCents ?? 0) > 0 && (
                  <div className="text-[12px] font-bold text-muted-strong">
                    + {formatCents(p.currentHouseholdAnnualTotalCents)}/yr
                  </div>
                )}
              </div>
              <div className="flex-1 rounded-[14px] border border-primary/25 bg-primary/5 px-4 py-3">
                <div className="text-[11px] font-extrabold uppercase tracking-[0.07em] text-primary">
                  After {learner.name}&apos;s plan ends
                </div>
                <div className="font-heading text-[19px] font-bold text-ink">
                  {formatCents(p.projectedHouseholdTotalCents)}/mo
                </div>
                {(p.projectedHouseholdAnnualTotalCents ?? 0) > 0 && (
                  <div className="text-[12px] font-bold text-muted-strong">
                    + {formatCents(p.projectedHouseholdAnnualTotalCents)}/yr
                  </div>
                )}
              </div>
            </div>

            {/* Equal-weight actions: cancel is a plain, one-step action. */}
            <div className="mt-5 flex flex-col gap-3 sm:flex-row">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 rounded-pill border-2 border-default bg-card py-3 font-heading text-[14px] font-bold text-muted-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              >
                Keep {learner.name}&apos;s plan
              </button>
              <button
                type="button"
                onClick={confirm}
                disabled={busy}
                className="flex-1 rounded-pill bg-[#0F172A] py-3 font-heading text-[14px] font-bold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-60"
              >
                {busy ? "Scheduling…" : "Cancel at period end"}
              </button>
            </div>
            {error && (
              <p role="alert" className="mt-3 text-sm font-semibold text-error">
                {error}
              </p>
            )}
            <p className="mt-3 text-center text-[11.5px] text-muted-faint">
              No fees, no partial-month charge. You can restore {learner.name}&apos;s plan until{" "}
              {endDate ?? "the period ends"} and nothing changes.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
