"use client";

import * as React from "react";
import { Card } from "@/components/primitives/Card";
import { Button } from "@/components/primitives/Button";

export interface SponsorDashboardData {
  tenantId: string;
  organizationName: string;
  planId: string;
  privacyMode: "aggregate_only";
  minCellSize: number;
  seats: {
    bought: number;
    assigned: number;
    active: number | null;
    dormant: number | null;
    available: number;
    waitlisted: number;
    activityState?: "ok" | "suppressed" | "unavailable";
    activitySuppressed?: boolean;
    activitySuppressionReason?: string | null;
  };
  economics: {
    currency: string;
    perSeatCents: number;
    totalContractCents: number;
    costPerActiveLearnerCents: number | null;
    costPerActiveLearnerState?: "ok" | "empty" | "suppressed" | "unavailable";
  };
  term: {
    status: string;
    startsAt: string | null;
    endsAt: string | null;
    graceEndsAt: string | null;
    daysRemaining: number | null;
  };
  pendingRenewalRequests: number;
  asOf: string;
}

interface ImpactRow {
  learnerCount: number | null;
  suppressed: boolean;
  suppressionReason?: string | null;
  state?: "ok" | "empty" | "suppressed" | "unavailable";
  usageState?: "ok" | "empty" | "suppressed" | "unavailable";
  usageSuppressionReason?: string | null;
  learningMinutes: number | null;
  attendanceRatePct: number | null;
  masteryGrowthPct: number | null;
}

export interface SponsorImpactData {
  privacyPosture: string;
  minCellSize: number;
  windowDays: number;
  usageState?: "ok" | "unavailable";
  cohortsState?: "ok" | "unavailable";
  overall: ImpactRow;
  cohorts: Array<ImpactRow & {
    cohortId: string;
    cohortName: string;
    siteLabel: string;
  }>;
}

function withheld(reason: string | null | undefined, minCellSize: number) {
  return reason === `small_cell_n_lt_${minCellSize}`
    ? `< ${minCellSize} (suppressed)`
    : "Withheld for privacy";
}

// A count may be visible even when the service withholds both usage metrics.
function ImpactCells({ row, minCellSize }: { row: ImpactRow; minCellSize: number }) {
  function usage(value: number | null, unit: string) {
    switch (row.usageState) {
      case "suppressed":
        return withheld(row.usageSuppressionReason, minCellSize);
      case "empty":
        return "No learners";
      case "ok":
        break;
      case undefined: // Earlier services only reported suppression on the row.
        if (row.suppressed) return "Suppressed";
        if (row.state === "unavailable") return "Unavailable";
        break;
      default:
        return "Unavailable";
    }
    return value == null ? "Unavailable" : `${value}${unit}`;
  }

  return (
    <>
      <td className="py-2 pr-4">
        {row.suppressed ? withheld(row.suppressionReason, minCellSize) : row.learnerCount ?? "Unavailable"}
      </td>
      <td className="py-2 pr-4">{usage(row.learningMinutes, " min")}</td>
      <td className="py-2 pr-4">{usage(row.attendanceRatePct, "%")}</td>
    </>
  );
}

function fmtUsd(cents: number | null): string {
  if (cents == null) return "—";
  return `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function SponsorDashboard({ tenantId }: { tenantId: string }) {
  const [dashboard, setDashboard] = React.useState<SponsorDashboardData | null>(null);
  const [impact, setImpact] = React.useState<SponsorImpactData | "unavailable" | null>(null);
  const [reportRevision, refreshReport] = React.useReducer((n: number) => n + 1, 0);
  const [issuedVouchers, setIssuedVouchers] = React.useState<Array<{ code: string; redeemUrl: string }>>([]);
  const [voucherCount, setVoucherCount] = React.useState(1);
  const [requireAttestation, setRequireAttestation] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [statusMessage, setStatusMessage] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    setError(null);
    try {
      const dashRes = await fetch(
        `/api/bff/billing/api/billing/sponsors/${encodeURIComponent(tenantId)}/dashboard`,
        { cache: "no-store" },
      );
      if (!dashRes.ok) throw new Error(`Unable to load sponsor dashboard (${dashRes.status})`);
      setDashboard((await dashRes.json()) as SponsorDashboardData);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load sponsor dashboard.");
    }
  }, [tenantId]);

  React.useEffect(() => {
    void load();
  }, [load]);

  React.useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function loadReport() {
      setImpact(null);
      try {
        const response = await fetch(
          `/api/bff/billing/api/billing/sponsors/${encodeURIComponent(tenantId)}/impact-report`,
          { cache: "no-store", signal },
        );
        if (!response.ok) throw new Error("Report unavailable");
        const report: SponsorImpactData = await response.json();
        if (!report?.overall || !Array.isArray(report.cohorts)) throw new Error("Invalid report");
        if (!signal.aborted) setImpact(report);
      } catch {
        if (!signal.aborted) setImpact("unavailable");
      }
    }
    void loadReport();
    return () => controller.abort();
  }, [tenantId, reportRevision]);

  async function handleIssueVouchers() {
    setBusy(true);
    setStatusMessage(null);
    setError(null);
    try {
      const res = await fetch(
        `/api/bff/billing/api/billing/sponsors/${encodeURIComponent(tenantId)}/vouchers`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            count: voucherCount,
            requireEligibilityAttestation: requireAttestation,
          }),
        },
      );
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body?.error || "Could not issue vouchers.");
      }
      const json = (await res.json()) as { vouchers: Array<{ code: string; redeemUrl: string }> };
      setIssuedVouchers(json.vouchers ?? []);
      setStatusMessage(`Issued ${json.vouchers?.length ?? 0} single-use family voucher(s).`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not issue vouchers.");
    } finally {
      setBusy(false);
    }
  }

  async function handleRenewalRequest() {
    if (!dashboard) return;
    setBusy(true);
    setStatusMessage(null);
    setError(null);
    try {
      const res = await fetch(
        `/api/bff/billing/api/billing/sponsors/${encodeURIComponent(tenantId)}/renewal-request`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ requestedSeats: Math.max(1, dashboard.seats.bought) }),
        },
      );
      if (!res.ok) throw new Error("Could not submit renewal request.");
      setStatusMessage("Renewal request submitted to AIVO billing.");
      refreshReport();
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not submit renewal request.");
    } finally {
      setBusy(false);
    }
  }

  if (error && !dashboard) {
    return (
      <Card padding="lg">
        <div className="flex flex-col gap-3">
          <h1 className="font-heading text-2xl font-bold text-ink">Sponsor Program</h1>
          <p role="alert" className="text-sm font-semibold text-error">
            {error}
          </p>
          <div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                void load();
              }}
            >
              Retry
            </Button>
          </div>
        </div>
      </Card>
    );
  }
  if (!dashboard) {
    return (
      <Card padding="lg">
        <div className="flex flex-col gap-2">
          <h1 className="font-heading text-2xl font-bold text-ink">Sponsor Program</h1>
          <p className="text-sm text-muted">Loading sponsor dashboard…</p>
        </div>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-5" data-testid="sponsor-dashboard">
      <Card padding="lg">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="text-xs font-bold uppercase tracking-wide text-muted">
              Sponsor Program · Aggregate-Only Privacy
            </div>
            <h1 className="font-heading text-2xl font-bold text-ink">
              {dashboard.organizationName}
            </h1>
            <p className="mt-1 text-sm text-muted">
              Families keep ownership of their accounts and data. Impact metrics suppress any group smaller than {dashboard.minCellSize} learners.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button onClick={handleRenewalRequest} disabled={busy} variant="secondary">
              Request renewal
            </Button>
            <a
              href={`/api/bff/billing/api/billing/sponsors/${encodeURIComponent(tenantId)}/impact-report?format=csv`}
              className="inline-flex items-center rounded-action border border-default bg-card px-4 py-2 text-sm font-bold text-ink hover:bg-surface"
            >
              Export impact CSV
            </a>
          </div>
        </div>
        {statusMessage && (
          <p role="status" className="mt-3 text-sm font-semibold text-emerald-700">
            {statusMessage}
          </p>
        )}
        {error && (
          <p role="alert" className="mt-3 text-sm font-semibold text-error">
            {error}
          </p>
        )}
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card padding="md">
          <div className="text-xs font-bold uppercase text-muted">Seats bought / assigned</div>
          <div className="mt-1 font-heading text-2xl font-bold text-ink">
            {dashboard.seats.assigned} / {dashboard.seats.bought}
          </div>
          <div className="mt-1 text-xs text-muted">
            {dashboard.seats.available} available · {dashboard.seats.waitlisted} waitlisted
          </div>
        </Card>
        <Card padding="md">
          <div className="text-xs font-bold uppercase text-muted">Active / dormant (30d)</div>
          <div className="mt-1 font-heading text-2xl font-bold text-ink">
            {dashboard.seats.activityState === "unavailable"
              ? "Unavailable"
              : dashboard.seats.activityState === "suppressed" ||
                  dashboard.seats.activitySuppressed ||
                  dashboard.seats.active == null ||
                  dashboard.seats.dormant == null
                ? dashboard.seats.activitySuppressionReason &&
                  dashboard.seats.activitySuppressionReason !== `small_cell_n_lt_${dashboard.minCellSize}`
                  ? "Withheld for privacy"
                  : `Withheld (< ${dashboard.minCellSize} learners)`
                : `${dashboard.seats.active} active · ${dashboard.seats.dormant} dormant`}
          </div>
        </Card>
        <Card padding="md">
          <div className="text-xs font-bold uppercase text-muted">Cost per active learner</div>
          <div className="mt-1 font-heading text-2xl font-bold text-ink">
            {dashboard.economics.costPerActiveLearnerState === "unavailable"
              ? "Unavailable"
              : dashboard.economics.costPerActiveLearnerState === "suppressed" ||
                  dashboard.seats.activitySuppressed
                ? "Withheld for privacy"
                : fmtUsd(dashboard.economics.costPerActiveLearnerCents)}
          </div>
          <div className="mt-1 text-xs text-muted">
            Contract total: {fmtUsd(dashboard.economics.totalContractCents)}/mo
          </div>
        </Card>
        <Card padding="md">
          <div className="text-xs font-bold uppercase text-muted">Term countdown</div>
          <div className="mt-1 font-heading text-2xl font-bold text-ink">
            {dashboard.term.daysRemaining != null ? `${dashboard.term.daysRemaining} days` : "Ongoing"}
          </div>
          <div className="mt-1 text-xs text-muted">
            Status: {dashboard.term.status}
          </div>
        </Card>
      </div>

      <Card padding="lg">
        <h2 className="font-heading text-lg font-bold text-ink">Issue family vouchers</h2>
        <p className="mt-1 text-sm text-muted">
          Single-use codes and links let families redeem a sponsored seat while keeping their own family account.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-4">
          <label className="flex items-center gap-2 text-sm font-semibold text-ink">
            <span>Count</span>
            <input
              type="number"
              min={1}
              max={100}
              value={voucherCount}
              onChange={(e) => setVoucherCount(Math.max(1, Number(e.target.value) || 1))}
              className="w-20 rounded-lg border border-default bg-card px-2 py-1 text-sm"
            />
          </label>
          <label className="flex items-center gap-2 text-sm text-ink">
            <input
              type="checkbox"
              checked={requireAttestation}
              onChange={(e) => setRequireAttestation(e.target.checked)}
            />
            <span>Require eligibility attestation</span>
          </label>
          <Button onClick={handleIssueVouchers} disabled={busy}>
            Issue voucher{voucherCount > 1 ? "s" : ""}
          </Button>
        </div>
        {issuedVouchers.length > 0 && (
          <ul className="mt-3 space-y-1.5 rounded-xl bg-surface p-3 text-xs font-mono">
            {issuedVouchers.map((v) => (
              <li key={v.code}>
                <strong>{v.code}</strong> — {v.redeemUrl}
              </li>
            ))}
          </ul>
        )}
      </Card>

      {impact === "unavailable" ? (
        <Card padding="lg">
          <h2 className="font-heading text-lg font-bold text-ink">Funder impact report</h2>
          <p className="my-3 text-sm text-muted" role="alert">Unavailable</p>
          <Button variant="secondary" onClick={refreshReport}>Retry</Button>
        </Card>
      ) : impact && (
        <Card padding="lg">
          <h2 className="font-heading text-lg font-bold text-ink">
            Funder impact report ({impact.windowDays} days)
          </h2>
          <p className="mt-1 text-sm text-muted">
            Aggregate-only reporting. Cells with fewer than {impact.minCellSize} learners are suppressed for family privacy.
          </p>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-default text-xs uppercase text-muted">
                  <th className="py-2 pr-4">Cohort</th>
                  <th className="py-2 pr-4">Learners</th>
                  <th className="py-2 pr-4">Learning min</th>
                  <th className="py-2 pr-4">Attendance</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-default font-semibold">
                  <td className="py-2 pr-4">All sponsored learners</td>
                  <ImpactCells row={impact.overall} minCellSize={impact.minCellSize} />
                </tr>
                {impact.cohortsState === "unavailable" && (
                  <tr className="border-b border-default text-muted">
                    <td className="py-2 pr-4" colSpan={4}>
                      Cohort breakdown is temporarily unavailable.
                    </td>
                  </tr>
                )}
                {impact.cohorts.map((c) => (
                  <tr key={c.cohortId} className="border-b border-default">
                    <td className="py-2 pr-4">{c.cohortName}</td>
                    <ImpactCells row={c} minCellSize={impact.minCellSize} />
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
