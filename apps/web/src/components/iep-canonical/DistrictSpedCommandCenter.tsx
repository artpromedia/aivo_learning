"use client";

/**
 * District SPED command center —
 * design_handoff_iep_agent/01-information-architecture.md `/admin/district/sped`.
 *
 * Reads `getIepDistrictSummary` + `getIepDistrictRecommendationPipeline`
 * (services/iep-svc/src/routes/read-models.ts) — both server-side
 * cohort-suppressed (`suppressSmallCohort`) and free of learner identifiers
 * by construction (the SQL never selects a name/id column for these
 * projections). This component adds no client-side redaction because there
 * is nothing to redact — it only has to never INVENT an identifier where the
 * wire has none.
 *
 * IRON RULES enforced here (see the co-located test file):
 *   1. Every count renders through `WorkQueueTile` and links to its queue.
 *   2. `count === null` renders the unavailable reason, never 0.
 *   3. The recommendation-pipeline drilldown fails CLOSED: a 403 from that
 *      specific canonical read renders a named permission-denied panel in
 *      its own section — it does not blank the KPI tiles that already
 *      loaded successfully.
 *   4. The per-learner roster affordance only appears once the district's
 *      `perLearnerDrilldown` setting is confirmed on (same gate as the
 *      existing `/admin/district/iep` compliance page).
 */
import * as React from "react";
import Link from "next/link";
import { Lock } from "lucide-react";
import { IEP_LIFECYCLE_STATES } from "@aivo/iep-contracts";
import {
  getDistrictSpedSummary,
  getDistrictRecommendationPipeline,
  isCanonicalNotEnabled,
  isCanonicalRetired,
  type DistrictSpedSummaryWire,
  type DistrictRecommendationPipelineWire,
} from "@/lib/api/iepCanonical";
import { getDistrictSettings, type DistrictSettings } from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { ErrorState } from "@/components/states/ErrorState";
import { PermissionDenied } from "@/components/states/PermissionDenied";
import { NotEnabledState } from "./NotEnabledState";
import { WorkQueueTile, QueueTable, type QueueRow } from "./WorkQueueTile";
import { Freshness } from "./Freshness";
import { LIFECYCLE_STATE_META } from "./tokens";

/** Same key + resolution order as `/admin/district/iep/page.tsx` — the district's per-learner-drilldown feature toggle. Absent/unreadable fails CLOSED. */
const PER_LEARNER_DRILLDOWN_KEY = "perLearnerDrilldown";
function perLearnerDrilldownEnabled(d: DistrictSettings): boolean {
  const f = d.features.find((x) => x.key === PER_LEARNER_DRILLDOWN_KEY);
  if (f) return f.enabled;
  const raw = d.featureOverrides?.[PER_LEARNER_DRILLDOWN_KEY];
  return raw === true || raw === "true";
}

function isUnauthorized(error?: { code: string; ref?: string }): boolean {
  if (!error) return false;
  return (
    error.code === "SVC_401" ||
    error.code === "UNAUTHENTICATED" ||
    error.code === "UNAUTHORIZED" ||
    error.ref === "AIVO-IEP-CANONICAL-401"
  );
}

function isForbidden(error?: { code: string; message?: string; ref?: string }): boolean {
  if (!error) return false;
  if (/^SVC_403$/.test(error.code) || error.code === "FORBIDDEN" || error.code === "IEP_CAPABILITY_REQUIRED" || error.ref === "AIVO-IEP-CANONICAL-403") return true;
  return /forbidden/i.test(error.message ?? "");
}

const LIFECYCLE_ORDER = [...IEP_LIFECYCLE_STATES];

function lifecycleRows(summary: DistrictSpedSummaryWire): QueueRow[] {
  const keys = new Set([...LIFECYCLE_ORDER, ...Object.keys(summary.byLifecycle)]);
  const ordered = [...keys].sort((a, b) => {
    const ai = LIFECYCLE_ORDER.indexOf(a as (typeof LIFECYCLE_ORDER)[number]);
    const bi = LIFECYCLE_ORDER.indexOf(b as (typeof LIFECYCLE_ORDER)[number]);
    if (ai === -1 && bi === -1) return a.localeCompare(b);
    if (ai === -1) return 1;
    if (bi === -1) return -1;
    return ai - bi;
  });
  return ordered.map((state) => {
    // A state absent from `byLifecycle` means the GROUP BY produced no row
    // for it — a genuine zero, not a suppressed one (suppression only ever
    // applies to a row that WAS returned). Absence therefore renders 0, not
    // "unavailable" — the two are different facts and must stay visually
    // distinct.
    const cohort = summary.byLifecycle[state] ?? { count: 0 };
    return {
      key: state,
      label: LIFECYCLE_STATE_META[state]?.label ?? state,
      count: cohort.count,
      unavailableReason: cohort.unavailableReason === "suppressed_small_cohort" ? "suppressed (fewer than 10 learners)" : undefined,
      detail: cohort.unavailableReason ? "Counts under 10 are suppressed to protect learner privacy." : undefined,
    };
  });
}

export function DistrictSpedCommandCenter({ districtId }: { districtId: string }) {
  const summaryR = useResult(() => getDistrictSpedSummary(districtId), [districtId], { identity: districtId });
  const pipelineR = useResult(() => getDistrictRecommendationPipeline(districtId), [districtId], { identity: districtId });
  const settingsR = useResult(() => getDistrictSettings(), []);
  const [summaryFetchedAt, setSummaryFetchedAt] = React.useState<number | null>(null);

  React.useEffect(() => {
    if (summaryR.status === "success") setSummaryFetchedAt(Date.now());
  }, [summaryR.status]);

  if (summaryR.status === "loading") {
    return (
      <div className="mx-auto max-w-[1040px] p-5">
        <TileSkeleton count={6} />
      </div>
    );
  }

  if (summaryR.status === "error") {
    if (isCanonicalNotEnabled(summaryR.error)) return <NotEnabledState />;
    if (isCanonicalRetired(summaryR.error)) {
      return (
        <div className="mx-auto max-w-lg p-5">
          <div role="alert" className="rounded-lg border border-default bg-card p-5">
            <h1 className="text-sm font-extrabold text-ink">This district SPED summary route has been retired</h1>
            <p className="mt-1.5 text-xs text-ink-2">
              {summaryR.error?.message || "This canonical route has been retired."}
            </p>
          </div>
        </div>
      );
    }
    if (isUnauthorized(summaryR.error)) {
      return (
        <div className="mx-auto max-w-lg p-5">
          <div role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-5">
            <h1 className="text-sm font-extrabold text-amber-950">Your session has expired</h1>
            <p className="mt-1.5 text-xs text-amber-900">
              Please log in again to load the district SPED command center.
            </p>
            <Link
              href="/signin"
              className="mt-3 inline-flex min-h-[40px] items-center rounded-pill bg-action px-4 text-xs font-extrabold text-white"
            >
              Log in again
            </Link>
          </div>
        </div>
      );
    }
    if (isForbidden(summaryR.error)) {
      return (
        <div className="mx-auto max-w-lg p-5">
          <PermissionDenied
            title="District SPED oversight isn't available to your role"
            body="This dashboard requires the district administrator role on this canonical read. Ask a district administrator to confirm your role, or contact AIVO support if you believe this is an error."
            icon={<Lock className="size-7" aria-hidden />}
          />
        </div>
      );
    }
    return (
      <div className="mx-auto max-w-lg p-5">
        <ErrorState
          title="Could not load the district SPED summary"
          onRetry={summaryR.reload}
        />
      </div>
    );
  }

  const summary = summaryR.data;
  if (!summary) return null;

  const drilldown =
    settingsR.status === "success" && !!settingsR.data && perLearnerDrilldownEnabled(settingsR.data);
  const drilldownPending = settingsR.status === "loading";

  const lifecycle = lifecycleRows(summary);
  const reviewsDue30 = summary.reviewsDueIn30Days;
  const complianceRows: QueueRow[] = [
    {
      key: "overdue-annual-reviews",
      label: "Overdue annual reviews",
      count: summary.overdueAnnualReviews.count,
      unavailableReason: summary.overdueAnnualReviews.unavailableReason === "suppressed_small_cohort" ? "suppressed (fewer than 10 learners)" : undefined,
      detail: summary.overdueAnnualReviews.unavailableReason ? "Counts under 10 are suppressed to protect learner privacy." : undefined,
    },
    {
      key: "reviews-due-in-30-days",
      label: "Annual reviews due in 30 days",
      count: reviewsDue30 ? reviewsDue30.count : null,
      unavailableReason: reviewsDue30
        ? reviewsDue30.unavailableReason === "suppressed_small_cohort"
          ? "suppressed (fewer than 10 learners)"
          : undefined
        : "not reported by this service",
      detail: reviewsDue30?.unavailableReason ? "Counts under 10 are suppressed to protect learner privacy." : undefined,
    },
    {
      key: "unsigned-active-versions",
      label: "Unsigned active versions",
      count: summary.unsignedActiveVersions.count,
      unavailableReason: summary.unsignedActiveVersions.unavailableReason === "suppressed_small_cohort" ? "suppressed (fewer than 10 learners)" : undefined,
      detail: summary.unsignedActiveVersions.unavailableReason ? "Counts under 10 are suppressed to protect learner privacy." : undefined,
    },
    {
      key: "consents-pending",
      label: "Consents pending",
      count: summary.consentsPending.count,
      unavailableReason: summary.consentsPending.unavailableReason === "suppressed_small_cohort" ? "suppressed (fewer than 10 learners)" : undefined,
      detail: summary.consentsPending.unavailableReason ? "Counts under 10 are suppressed to protect learner privacy." : undefined,
    },
  ];

  return (
    <div className="mx-auto flex max-w-[1040px] flex-col gap-6 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-bold text-ink">District SPED command center</h1>
          <p className="text-sm text-ink-2">
            District {districtId} — aggregate counts only. No learner names appear on this screen.
          </p>
        </div>
        <Freshness fetchedAt={summaryFetchedAt} onRefresh={summaryR.reload} />
      </div>

      {/* Per-learner drilldown affordance — fails closed until the setting is confirmed on. */}
      {!drilldownPending && (
        <div className="flex items-start gap-2.5 rounded-md border border-default bg-surface px-4 py-3">
          <Lock className="mt-0.5 size-4 shrink-0 text-muted-faint" aria-hidden />
          {drilldown ? (
            <p className="text-sm text-muted-strong">
              Per-learner drilldown is on for this district.{" "}
              <Link href="/admin/district/learners" className="font-bold text-action hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action">
                Open the district learner roster
              </Link>{" "}
              to reach individual records — this dashboard itself never shows one.
            </p>
          ) : (
            <p className="text-sm text-muted-strong">
              Per-learner drilldown is off for this district — the tiles below stay aggregate-only.{" "}
              <Link href="/admin/district/settings" className="font-bold text-action hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action">
                A district administrator can enable it in Settings
              </Link>
              .
            </p>
          )}
        </div>
      )}

      {/* Explicit governance boundaries: Invitations vs Professional Assignments vs IEP Decision Rights */}
      <section aria-labelledby="governance-boundaries-heading" className="rounded-md border border-default bg-card p-4">
        <h2 id="governance-boundaries-heading" className="font-heading text-sm font-bold text-ink">
          Governance &amp; authority boundaries
        </h2>
        <p className="mt-1 text-xs text-muted-strong">
          Account access, school administration, and legal IEP decision authority are managed separately and never conflated:
        </p>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-input border border-default bg-surface p-3 text-xs">
            <div className="font-extrabold text-ink">Invitations</div>
            <p className="mt-1 text-muted-strong">
              Onboards staff accounts only. Accepting an invitation does not grant school caseload scope or IEP decision rights.
            </p>
            <Link
              href="/admin/district/invitations"
              className="mt-2 inline-block font-bold text-action underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
            >
              Manage invitations →
            </Link>
          </div>
          <div className="rounded-input border border-default bg-surface p-3 text-xs">
            <div className="font-extrabold text-ink">Professional Assignments</div>
            <p className="mt-1 text-muted-strong">
              Grants durable school or district administrative assignments. Oversight scope alone never grants IEP signing or approval authority.
            </p>
            <Link
              href="/admin/district/admins"
              className="mt-2 inline-block font-bold text-action underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
            >
              Manage professional assignments →
            </Link>
          </div>
          <div className="rounded-input border border-default bg-surface p-3 text-xs">
            <div className="font-extrabold text-ink">IEP Decision Rights</div>
            <p className="mt-1 text-muted-strong">
              Plan team memberships govern who may review, approve, sign, or consent on an individual plan — assigned per plan, never inherited from district admin roles.
            </p>
          </div>
        </div>
      </section>

      <section aria-labelledby="lifecycle-heading" className="flex flex-col gap-2.5">
        <h2 id="lifecycle-heading" className="font-heading text-base font-bold text-ink">IEP lifecycle pipeline</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {lifecycle.map((r) => (
            <WorkQueueTile key={r.key} label={r.label} count={r.count} unavailableReason={r.unavailableReason} deepLink="#lifecycle-detail" />
          ))}
        </div>
        <QueueTable id="lifecycle-detail" rows={lifecycle} caption="IEP lifecycle pipeline detail" />
      </section>

      <section aria-labelledby="compliance-heading" className="flex flex-col gap-2.5">
        <h2 id="compliance-heading" className="font-heading text-base font-bold text-ink">Compliance &amp; consent</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {complianceRows.map((r) => (
            <WorkQueueTile
              key={r.key}
              label={r.label}
              count={r.count}
              unavailableReason={r.unavailableReason}
              deepLink="#compliance-detail"
              tone={r.count !== null && r.count > 0 ? "amber" : "neutral"}
            />
          ))}
        </div>
        <QueueTable id="compliance-detail" rows={complianceRows} caption="Compliance and consent detail" />
      </section>

      <RecommendationPipelineSection districtId={districtId} pipelineR={pipelineR} />
    </div>
  );
}

function RecommendationPipelineSection({
  districtId,
  pipelineR,
}: {
  districtId: string;
  pipelineR: ReturnType<typeof useResult<DistrictRecommendationPipelineWire>>;
}) {
  return (
    <section aria-labelledby="recommendation-pipeline-heading" className="flex flex-col gap-2.5">
      <h2 id="recommendation-pipeline-heading" className="font-heading text-base font-bold text-ink">
        Recommendation pipeline — district {districtId}
      </h2>

      {pipelineR.status === "loading" && <TileSkeleton count={3} />}

      {pipelineR.status === "error" && (
        isCanonicalNotEnabled(pipelineR.error) ? (
          <NotEnabledState />
        ) : isForbidden(pipelineR.error) ? (
          <PermissionDenied
            title="Recommendation pipeline drilldown isn't available to your role"
            body="This deeper view requires district-level recommendation-pipeline access. Ask a district administrator to confirm your role, or contact AIVO support."
            icon={<Lock className="size-6" aria-hidden />}
            className="px-6 py-7"
          />
        ) : (
          <ErrorState title="Could not load the recommendation pipeline" onRetry={pipelineR.reload} />
        )
      )}

      {pipelineR.status === "success" && pipelineR.data && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {pipelineR.data.byStateMateriality.length === 0 ? (
              <div className="col-span-full rounded-md border border-dashed border-default bg-surface p-4 text-xs text-muted">
                No recommendations recorded for this district yet.
              </div>
            ) : (
              pipelineR.data.byStateMateriality.map((row, i) => (
                <WorkQueueTile
                  key={`${row.state}-${row.materiality}-${i}`}
                  label={`${row.state.replace(/_/g, " ")} · ${row.materiality}`}
                  count={row.count}
                  unavailableReason={row.unavailableReason === "suppressed_small_cohort" ? "suppressed (fewer than 10 learners)" : undefined}
                  deepLink="#recommendation-detail"
                />
              ))
            )}
          </div>
          <div id="recommendation-detail" className="overflow-x-auto rounded-md border border-default">
            <table className="w-full min-w-[520px] text-left text-xs">
              <caption className="sr-only">Recommendation decision latency by materiality</caption>
              <thead className="bg-surface text-xs font-semibold text-muted">
                <tr>
                  <th className="px-3 py-2">Materiality</th>
                  <th className="px-3 py-2">Decided count</th>
                  <th className="px-3 py-2">Median time to decision</th>
                  <th className="px-3 py-2">90th percentile</th>
                </tr>
              </thead>
              <tbody>
                {pipelineR.data.decisionLatency.length === 0 ? (
                  <tr>
                    <td className="px-3 py-3 text-muted" colSpan={4}>No decided recommendations yet for this district.</td>
                  </tr>
                ) : (
                  pipelineR.data.decisionLatency.map((row) => (
                    <tr key={row.materiality} className="border-t border-default">
                      <td className="px-3 py-2 font-bold text-ink">{row.materiality}</td>
                      <td className="px-3 py-2 text-ink-2">
                        {row.decidedCount.count === null ? "suppressed (fewer than 10 learners)" : row.decidedCount.count.toLocaleString()}
                      </td>
                      <td className="px-3 py-2 text-ink-2">{row.p50Hours === null ? "unavailable" : `${row.p50Hours}h`}</td>
                      <td className="px-3 py-2 text-ink-2">{row.p90Hours === null ? "unavailable" : `${row.p90Hours}h`}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}

function TileSkeleton({ count }: { count: number }) {
  return (
    <div aria-hidden className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="h-[72px] animate-pulse rounded-md border border-default bg-surface" />
      ))}
    </div>
  );
}
