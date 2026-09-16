"use client";

/**
 * Readiness & activation (design handoff 2026-09, Surface E2; W4 §7.4) —
 * over the REAL canonical activation gate:
 *
 *   - Gate READ: `POST /plans/:id/activate` with `dryRun:true` — iep-svc
 *     evaluates every legal condition (lifecycle transition, latest-version
 *     draft state, content-hash integrity, the compliance pack, hash-bound
 *     signatures, implementation coverage) and returns the full report plus
 *     structured `readinessBlockers` without activating anything.
 *   - Activate: the same route without `dryRun` — the ONLY draft → active
 *     path. The confirm RE-RUNS the server gate; a stale gate fails closed
 *     with a fresh blocker list, and a retry cannot double-activate.
 *
 * Legal-state safeguards (red-team P0-01 / P0-08):
 *   - `GateChecklist` renders the server payload verbatim; blockers deep-link
 *     to the owning section. Nothing is computed client-side.
 *   - While the server says `canActivate:false`, NO activation control
 *     renders — the action is absent, not disabled.
 *   - When every gate passes, the activation REVIEW names the exact version,
 *     content hash, effective dates, delivery count and replacement
 *     consequence before the human confirms, with the exact confirmation copy.
 *   - Success renders the server's receipt (actor, authority, timestamp, id).
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { NotEnabledState } from "@/components/iep-canonical/NotEnabledState";
import { GateChecklist } from "@/components/iep-canonical/GateChecklist";
import { ReceiptChip } from "@/components/iep-canonical/ReceiptChip";
import { usePlanVersions } from "./usePlanVersions";
import { StaffIepPermissionDenied } from "./StaffIepPermissionDenied";
import { activatePlan, evaluateActivationGate, type ActivationReportWire } from "./canonicalWire";

export function StaffActivationReadiness({ learnerId }: { learnerId: string }) {
  const t = useTranslations("staffIep.author.activate");
  const { state } = usePlanVersions(learnerId);

  if (state.status === "loading") return <div className="p-6"><Loading label={t("loading")} /></div>;
  if (state.status === "not_enabled") return <NotEnabledState backHref={`/learners/${encodeURIComponent(learnerId)}/iep`} />;
  if (state.status === "denied") return <StaffIepPermissionDenied />;
  if (state.status === "no_plan") return <div className="p-6"><EmptyState title={t("noPlan")} body={t("noPlanBody")} /></div>;
  if (state.status === "error") return <div className="p-6"><ErrorState title={t("loadFailed")} body={state.message} /></div>;

  return <ActivationGate planId={state.plan.id} learnerId={learnerId} />;
}

function fmtDate(d: string | null | undefined): string {
  if (!d) return "—";
  const parsed = new Date(d);
  return Number.isNaN(parsed.getTime()) ? d : parsed.toLocaleDateString();
}

function ActivationGate({ planId, learnerId }: { planId: string; learnerId: string }) {
  const t = useTranslations("staffIep.author.activate");
  const errorText = useErrorText();
  const [report, setReport] = React.useState<ActivationReportWire | null>(null);
  const [loadState, setLoadState] = React.useState<"loading" | "ready" | "error">("loading");
  const [loadMessage, setLoadMessage] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [reviewing, setReviewing] = React.useState(false);
  const [activateError, setActivateError] = React.useState<string | null>(null);
  const [tick, setTick] = React.useState(0);

  React.useEffect(() => {
    let alive = true;
    setLoadState("loading");
    void (async () => {
      const result = await evaluateActivationGate(planId);
      if (!alive) return;
      if (result.status !== "success" || !result.data) {
        setLoadMessage(result.status === "error" ? (result.error?.message ?? null) : null);
        setLoadState("error");
        return;
      }
      setReport(result.data);
      setLoadState("ready");
    })();
    return () => {
      alive = false;
    };
  }, [planId, tick]);

  if (loadState === "loading") return <div className="p-6"><Loading label={t("evaluating")} /></div>;
  if (loadState === "error" || !report) {
    return <div className="p-6"><ErrorState title={t("loadFailed")} body={loadMessage ?? undefined} onRetry={() => setTick((n) => n + 1)} /></div>;
  }

  const activated = report.version?.state === "active";
  const versionNumber = report.version?.versionNumber;
  const blockers = report.readinessBlockers ?? [];
  const outstanding = report.checks.filter((c) => c.severity === "blocking" && !c.passed).length;
  const hash8 = report.version?.contentHash?.slice(0, 8) ?? "";
  const delivers = report.implementation ? report.implementation.liveResponsibilityCount + report.implementation.namedProviderAssignments : null;

  const activate = async () => {
    setActivateError(null);
    setBusy(true);
    const result = await activatePlan(planId);
    setBusy(false);
    if (result.status === "success" && result.data) {
      // The server's own report is the truth for both outcomes — a blocked
      // attempt re-renders its fresh checks/blockers (stale gate fails
      // closed); a successful one renders the activated state + receipt.
      setReport(result.data);
      setReviewing(false);
      if (!result.data.canActivate) setActivateError(t("blockedByGates"));
      return;
    }
    setActivateError(errorText(result.error, t("activateFailed")));
  };

  return (
    <div className="mx-auto flex max-w-[720px] flex-col gap-4 p-6">
      <header>
        <h1 className="font-heading text-xl font-extrabold text-ink">
          {versionNumber != null ? t("title", { version: versionNumber }) : t("titleNoVersion")}
        </h1>
        <p className="mt-1 text-[13px] text-muted">{t("subtitle")}</p>
      </header>

      {!activated && !report.canActivate && (
        <p role="status" className="rounded-[12px] border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-[12.5px] font-bold text-[#B91C1C]">
          {t("blockedHeading", { count: outstanding })}
        </p>
      )}

      <div aria-live="polite">
        {report.checks.length === 0 ? (
          <EmptyState title={t("noChecks")} body={t("noChecksBody")} variant="compact" />
        ) : (
          <GateChecklist checks={report.checks} blockers={blockers} learnerId={learnerId} />
        )}
      </div>

      <div className="rounded-[12px] border border-[#FDE68A] bg-[#FFFBEB] px-4 py-3 text-[12.5px] font-bold text-[#92400E]">
        {t("humanTriggered")}
      </div>

      {activateError && (
        <p role="alert" className="text-[12.5px] font-bold text-[#B91C1C]">{activateError}</p>
      )}

      {activated ? (
        <div role="status" className="flex flex-col gap-2 rounded-[12px] border border-emerald-200 bg-emerald-50 px-4 py-3 text-[13px] font-extrabold text-emerald-700">
          <span>{t("activated", { version: versionNumber ?? "" })}</span>
          {report.receipt && (
            <ReceiptChip
              id={report.receipt.id}
              at={report.receipt.at}
              authorityBasis={report.receipt.authorityBasis}
              label={t("receiptLabel", { count: report.receipt.responsibilitiesDelivered })}
            />
          )}
        </div>
      ) : report.canActivate ? (
        reviewing ? (
          <section aria-labelledby="activation-review" className="flex flex-col gap-3 rounded-[16px] border border-default bg-card p-4">
            <h2 id="activation-review" className="text-[15px] font-extrabold text-ink">{t("reviewHeading", { version: versionNumber ?? "" })}</h2>
            <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1.5 text-[12.5px]">
              <dt className="font-bold text-muted">{t("review.version")}</dt>
              <dd className="text-ink-2">v{versionNumber ?? "—"}</dd>
              <dt className="font-bold text-muted">{t("review.hash")}</dt>
              <dd className="font-mono text-ink-2">sha256 · {hash8 || "—"}</dd>
              <dt className="font-bold text-muted">{t("review.effective")}</dt>
              <dd className="text-ink-2">{fmtDate(report.version?.effectiveStart)} → {fmtDate(report.version?.effectiveEnd)}</dd>
              <dt className="font-bold text-muted">{t("review.delivers")}</dt>
              <dd className="text-ink-2">{delivers === null ? t("review.deliversUnavailable") : t("review.deliversCount", { count: delivers })}</dd>
              <dt className="font-bold text-muted">{t("review.replaces")}</dt>
              <dd className="text-ink-2">{report.plan?.activeVersionId ? t("review.replacesActive") : t("review.replacesNone")}</dd>
            </dl>
            <p className="text-[12.5px] font-bold leading-relaxed text-ink-2">
              {t("confirmCopy", { version: versionNumber ?? "", hash8: hash8 || "—", startDate: fmtDate(report.version?.effectiveStart), count: delivers ?? 0 })}
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void activate()}
                className="inline-flex min-h-[48px] items-center justify-center rounded-pill bg-primary px-6 text-[14px] font-extrabold text-white hover:bg-primary-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-70"
              >
                {busy ? t("activating") : t("activateCta", { version: versionNumber ?? "" })}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => setReviewing(false)}
                className="inline-flex min-h-[48px] items-center justify-center rounded-pill border border-default bg-card px-5 text-[14px] font-extrabold text-ink-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                {t("goBack")}
              </button>
            </div>
          </section>
        ) : (
          <button
            type="button"
            onClick={() => setReviewing(true)}
            className="inline-flex min-h-[48px] items-center justify-center rounded-pill bg-primary px-6 text-[14px] font-extrabold text-white hover:bg-primary-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            {t("reviewCta", { version: versionNumber ?? "" })}
          </button>
        )
      ) : null}
    </div>
  );
}
