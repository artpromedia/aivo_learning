"use client";

import * as React from "react";
import * as api from "@/lib/api";
import type { LearnerSubjectsInfo } from "@/lib/contracts/types";
import { useResult } from "@/lib/api/useResult";
import { Card } from "@/components/primitives/Card";
import { Button } from "@/components/primitives/Button";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { CouponRedemptionCard } from "@/components/parent/CouponRedemptionCard";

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
}: {
  learnerId: string;
  tenantId?: string;
  targetPlan?: "pro" | "premium";
}) {
  const plan = useResult(() => api.getLearnerPlan(learnerId), [learnerId]);
  const usage = useResult(() => api.getLearnerUsage(learnerId), [learnerId]);
  const subjects = useResult(() => api.getLearnerSubjects(learnerId), [learnerId]);
  // All hooks must run before any early return (react-hooks/rules-of-hooks):
  // the checkout UI state is declared here, above the loading/error guards.
  const [checkoutBusy, setCheckoutBusy] = React.useState<"pro" | "premium" | null>(null);
  const [checkoutError, setCheckoutError] = React.useState<string | null>(null);

  if (plan.status === "loading") return <Loading label="Loading plan…" />;
  if (plan.status === "error" || !plan.data) {
    return <ErrorState onRetry={plan.reload} retryLabel="Try again" helpLabel="Get help" />;
  }
  const p = plan.data;
  const limitMins =
    usage.status === "success" && usage.data?.weeklyLimitSeconds != null
      ? Math.round(usage.data.weeklyLimitSeconds / 60)
      : null;
  const usedMins =
    usage.status === "success" && usage.data ? Math.round(usage.data.usedSeconds / 60) : 0;
  const pct = limitMins ? Math.min(100, Math.round((usedMins / limitMins) * 100)) : 0;

  async function checkout(planId: "pro" | "premium") {
    if (!tenantId) return;
    setCheckoutError(null);
    setCheckoutBusy(planId);
    const sel =
      subjects.status === "success" ? (subjects.data?.selectedSubjects.map((s) => s.id) ?? []) : [];
    const res = await api.startLearnerCheckout(tenantId, { planId, learnerId, selectedSubjects: sel });
    if (res.status === "success" && res.data?.checkoutUrl) {
      window.location.assign(res.data.checkoutUrl);
      return; // navigating away — keep the button in its busy state
    }
    // Fail LOUD: never leave the parent staring at an unresponsive button.
    setCheckoutBusy(null);
    setCheckoutError(
      res.error?.message ??
        "Checkout is unavailable right now. Please try again or contact support.",
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <Card padding="lg">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-xs font-bold uppercase tracking-wide text-muted">Current plan</div>
            <div className="font-heading text-xl font-bold text-ink">{p.displayName}</div>
            <div className="text-sm text-muted">{p.priceLabel}</div>
          </div>
          <span className="rounded-pill bg-surface px-3 py-1 text-xs font-bold text-muted-strong">
            {p.status}
          </span>
        </div>
        {p.sponsorshipType === "enterprise" && (
          <p className="mt-3 text-sm text-muted">
            This learner is sponsored by an organization. Contact your school or district
            administrator to change access.
          </p>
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
            <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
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

      {(p.planId === "free" || p.planId === "pro") && tenantId && (
        <Card padding="lg">
          <div className="mb-1 font-heading text-base font-bold text-ink">Upgrade options</div>
          <p className="mb-3 text-sm text-muted">
            Pro adds two subjects you choose. Premium unlocks all 14 tutors, including Speech and
            Social-Emotional learning.
          </p>
          <div className="flex flex-wrap gap-2">
            {p.planId === "free" && (
              <Button
                onClick={() => checkout("pro")}
                disabled={checkoutBusy !== null}
                variant={targetPlan === "pro" ? "primary" : "secondary"}
              >
                {checkoutBusy === "pro" ? "Starting checkout…" : "Upgrade to Pro"}
              </Button>
            )}
            <Button
              onClick={() => checkout("premium")}
              disabled={checkoutBusy !== null}
              variant={targetPlan === "premium" ? "primary" : "secondary"}
            >
              {checkoutBusy === "premium" ? "Starting checkout…" : "Upgrade to Premium"}
            </Button>
          </div>
          {checkoutError && (
            <p role="alert" className="mt-3 text-sm font-semibold text-error">
              {checkoutError}
            </p>
          )}
        </Card>
      )}

      {/* Pilot / promo code entry. Redemption is tenant-scoped server-side;
          a PROVISIONING (pilot) code activates the entitlement immediately,
          so we don't gate this on the current plan. Hidden for org-sponsored
          learners, whose access is managed by the sponsoring organization. */}
      {tenantId && p.sponsorshipType !== "enterprise" && (
        <CouponRedemptionCard tenantId={tenantId} />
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
                "rounded-pill border px-3.5 py-1.5 text-[13px] font-bold transition-colors",
                on
                  ? "border-primary bg-primary text-white"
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
