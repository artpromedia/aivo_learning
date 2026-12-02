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
import {
  STAFF_PRIMARY_BUTTON,
  STAFF_SECONDARY_BUTTON,
  StaffNotice,
  StaffPage,
  StaffPageHeader,
  StaffSection,
  StaffStateBlock,
} from "@/components/staff-iep/ui/StaffPage";
import { NotEnabledState } from "@/components/iep-canonical/NotEnabledState";
import { GateChecklist } from "@/components/iep-canonical/GateChecklist";
import { ReceiptChip } from "@/components/iep-canonical/ReceiptChip";
import { usePlanVersions } from "./usePlanVersions";
import { StaffIepPermissionDenied } from "./StaffIepPermissionDenied";
import { activatePlan, evaluateActivationGate, type ActivationReportWire } from "./canonicalWire";

export function StaffActivationReadiness({ learnerId }: { learnerId: string }) {
  const t = useTranslations("staffIep.author.activate");
  const { state } = usePlanVersions(learnerId);

  if (state.status === "loading") return <StaffPage><StaffPageHeader title={t("titleNoVersion")} purpose={t("subtitle")} /><StaffStateBlock kind="loading" title={t("loading")} /></StaffPage>;
  if (state.status === "not_enabled") return <StaffPage><StaffPageHeader title={t("titleNoVersion")} purpose={t("subtitle")} /><NotEnabledState backHref={`/learners/${encodeURIComponent(learnerId)}/iep`} /></StaffPage>;
  if (state.status === "denied") return <StaffPage><StaffPageHeader title={t("titleNoVersion")} purpose={t("subtitle")} /><StaffIepPermissionDenied /></StaffPage>;
  if (state.status === "no_plan") return <StaffPage><StaffPageHeader title={t("titleNoVersion")} purpose={t("subtitle")} /><StaffStateBlock kind="empty" title={t("noPlan")} body={t("noPlanBody")} /></StaffPage>;
  if (state.status === "error") return <StaffPage><StaffPageHeader title={t("titleNoVersion")} purpose={t("subtitle")} /><StaffStateBlock kind="unavailable" title={t("loadFailed")} body={state.message} /></StaffPage>;

  return <ActivationGate planId={state.plan.id} learnerId={learnerId} />;
}

function fmtDate(d: string | null | undefined): string {
  if (!d) return "—";
  const parsed = new Date(d);
  return Number.isNaN(parsed.getTime()) ? d : parsed.toLocaleDateString();
}

function ActivationGate({ planId, learnerId }: { planId: string; learnerId: string }) {
  const t = useTranslations("staffIep.author.activate");
  const tCommon = useTranslations("common");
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

  if (loadState === "loading") return <StaffPage><StaffPageHeader title={t("titleNoVersion")} purpose={t("subtitle")} /><StaffStateBlock kind="loading" title={t("evaluating")} /></StaffPage>;
  if (loadState === "error" || !report) {
    return <StaffPage><StaffPageHeader title={t("titleNoVersion")} purpose={t("subtitle")} /><StaffStateBlock kind="unavailable" title={t("loadFailed")} body={loadMessage ?? undefined} retryLabel="Retry" onRetry={() => setTick((n) => n + 1)} /></StaffPage>;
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
    <StaffPage width="wide">
      <StaffPageHeader
        title={versionNumber != null ? t("title", { version: versionNumber }) : t("titleNoVersion")}
        purpose={t("subtitle")}
      />

      {!activated && !report.canActivate && (
        <StaffNotice role="status" tone="danger">
          {t("blockedHeading", { count: outstanding })}
        </StaffNotice>
      )}

      <StaffSection title={t("subtitle")} bodyClassName="min-w-0">
      <div aria-live="polite">
        {report.checks.length === 0 ? (
          <StaffStateBlock kind="empty" title={t("noChecks")} body={t("noChecksBody")} compact />
        ) : (
          <GateChecklist checks={report.checks} blockers={blockers} learnerId={learnerId} />
        )}
      </div>

      <StaffNotice tone="warning">
        {t("humanTriggered")}
      </StaffNotice>

      {activateError && (
        <StaffNotice role="alert" tone="danger">{activateError}</StaffNotice>
      )}

      {activated ? (
        <StaffNotice role="status" tone="success" className="flex flex-col gap-2">
          <span data-testid="iep-activation-confirmed" data-version={versionNumber ?? undefined}>{t("activated", { version: versionNumber ?? "" })}</span>
          {report.receipt && (
            <ReceiptChip
              id={report.receipt.id}
              at={report.receipt.at}
              authorityBasis={report.receipt.authorityBasis}
              label={t("receiptLabel", { count: report.receipt.responsibilitiesDelivered })}
            />
          )}
        </StaffNotice>
      ) : report.canActivate ? (
        reviewing ? (
          <section aria-labelledby="activation-review" className="flex flex-col gap-3 rounded-card border border-default bg-card p-4">
            <h2 id="activation-review" className="text-base font-extrabold text-ink">{t("reviewHeading", { version: versionNumber ?? "" })}</h2>
            <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1.5 text-xs">
              <dt className="font-bold text-muted-strong">{t("review.version")}</dt>
              <dd className="text-ink-2">v{versionNumber ?? "—"}</dd>
              <dt className="font-bold text-muted-strong">{t("review.hash")}</dt>
              <dd className="font-mono text-ink-2">sha256 · {hash8 || "—"}</dd>
              <dt className="font-bold text-muted-strong">{t("review.effective")}</dt>
              <dd className="text-ink-2">{fmtDate(report.version?.effectiveStart)} → {fmtDate(report.version?.effectiveEnd)}</dd>
              <dt className="font-bold text-muted-strong">{t("review.delivers")}</dt>
              <dd className="text-ink-2">{delivers === null ? t("review.deliversUnavailable") : t("review.deliversCount", { count: delivers })}</dd>
              <dt className="font-bold text-muted-strong">{t("review.replaces")}</dt>
              <dd className="text-ink-2">{report.plan?.activeVersionId ? t("review.replacesActive") : t("review.replacesNone")}</dd>
            </dl>
            <p className="text-xs font-bold leading-relaxed text-ink-2">
              {t("confirmCopy", { version: versionNumber ?? "", hash8: hash8 || "—", startDate: fmtDate(report.version?.effectiveStart), count: delivers ?? 0 })}
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void activate()}
                className={`${STAFF_PRIMARY_BUTTON} min-h-[48px] disabled:cursor-wait`}
              >
                {busy ? t("activating") : t("activateCta", { version: versionNumber ?? "" })}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => setReviewing(false)}
                className={`${STAFF_SECONDARY_BUTTON} min-h-[48px]`}
              >
                {t("goBack")}
              </button>
            </div>
          </section>
        ) : (
          <button
            type="button"
            onClick={() => setReviewing(true)}
            className={`${STAFF_PRIMARY_BUTTON} min-h-[48px]`}
          >
            {t("reviewCta", { version: versionNumber ?? "" })}
          </button>
        )
      ) : null}
      </StaffSection>
    </StaffPage>
  );
}
