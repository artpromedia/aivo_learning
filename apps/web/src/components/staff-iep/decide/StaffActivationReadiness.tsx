"use client";

/**
 * W4 §7.4 — Activation readiness, over the REAL canonical activation gate:
 *
 *   - Gate READ: `POST /plans/:id/activate` with `dryRun:true` — iep-svc
 *     evaluates every legal condition (lifecycle transition, latest-version
 *     draft state, content-hash integrity, the federal-baseline compliance
 *     pack, hash-bound signatures) and returns the full check report
 *     without activating anything.
 *   - Activate: the same route without `dryRun` — the ONLY draft → active
 *     path. A blocked attempt returns `canActivate:false` with the report;
 *     it is re-rendered from the wire, never overridden.
 *
 * Legal-state safeguards:
 *   - Every gate row renders a server-evaluated check (`ruleId`, severity,
 *     passed, finding verbatim). Nothing is computed client-side.
 *   - The activate button is enabled only when the SERVER's latest report
 *     said `canActivate:true`, and the server re-evaluates on the real call
 *     anyway — there is no client override, and no override exists
 *     server-side either.
 *   - Activation success is asserted only from the activation response's
 *     own plan/version states.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { NotEnabledState } from "@/components/iep-canonical/NotEnabledState";
import { usePlanVersions } from "./usePlanVersions";
import { StaffIepPermissionDenied } from "./StaffIepPermissionDenied";
import { activatePlan, evaluateActivationGate, type ActivationCheckWire, type ActivationReportWire } from "./canonicalWire";

function checkVisual(check: ActivationCheckWire): { dot: string; label: string; text: string; bg: string } {
  if (check.passed) return { dot: "#10B981", label: "clear", text: "#047857", bg: "#ECFDF5" };
  if (check.severity === "blocking") return { dot: "#EF4444", label: "blocking", text: "#B91C1C", bg: "#FEF2F2" };
  if (check.severity === "required") return { dot: "#F59E0B", label: "required", text: "#92400E", bg: "#FFFBEB" };
  return { dot: "#94A3B8", label: "advisory", text: "#475569", bg: "#F1F5F9" };
}

export function StaffActivationReadiness({ learnerId }: { learnerId: string }) {
  const t = useTranslations("staffIep.author.activate");
  const { state } = usePlanVersions(learnerId);

  if (state.status === "loading") return <div className="p-6"><Loading label={t("loading")} /></div>;
  if (state.status === "not_enabled") return <NotEnabledState backHref={`/learners/${encodeURIComponent(learnerId)}/iep`} />;
  if (state.status === "denied") return <StaffIepPermissionDenied />;
  if (state.status === "no_plan") return <div className="p-6"><EmptyState title={t("noPlan")} body={t("noPlanBody")} /></div>;
  if (state.status === "error") return <div className="p-6"><ErrorState title={t("loadFailed")} body={state.message} /></div>;

  return <ActivationGate planId={state.plan.id} />;
}

function ActivationGate({ planId }: { planId: string }) {
  const t = useTranslations("staffIep.author.activate");
  const [report, setReport] = React.useState<ActivationReportWire | null>(null);
  const [loadState, setLoadState] = React.useState<"loading" | "ready" | "error">("loading");
  const [loadMessage, setLoadMessage] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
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

  const activate = async () => {
    setActivateError(null);
    setBusy(true);
    const result = await activatePlan(planId);
    setBusy(false);
    if (result.status === "success" && result.data) {
      // The server's own report is the truth for both outcomes — a blocked
      // attempt re-renders its checks; a successful one renders the
      // activated version state from the response.
      setReport(result.data);
      if (!result.data.canActivate) setActivateError(t("blockedByGates"));
      return;
    }
    setActivateError(result.error?.message ?? t("activateFailed"));
  };

  return (
    <div className="mx-auto flex max-w-[720px] flex-col gap-4 p-6">
      <header>
        <h1 className="font-heading text-xl font-extrabold text-ink">
          {versionNumber != null ? t("title", { version: versionNumber }) : t("titleNoVersion")}
        </h1>
        <p className="mt-1 text-[13px] text-muted">{t("subtitle")}</p>
      </header>

      <div className="flex flex-col gap-2" aria-live="polite">
        {report.checks.length === 0 && <EmptyState title={t("noChecks")} body={t("noChecksBody")} variant="compact" />}
        {report.checks.map((check, i) => {
          const v = checkVisual(check);
          return (
            <div key={`${check.ruleId}-${i}`} className="flex flex-wrap items-start gap-3 rounded-[14px] border border-default bg-card p-3.5">
              <span aria-hidden className="mt-1.5 size-[9px] shrink-0 rounded-full" style={{ background: v.dot }} />
              <div className="min-w-[200px] flex-1">
                <div className="font-mono text-[11px] font-bold text-muted">{check.ruleId}</div>
                {check.finding ? (
                  <p className="mt-0.5 text-[12.5px] font-bold leading-relaxed text-ink-2">{check.finding}</p>
                ) : (
                  <p className="mt-0.5 text-[12.5px] font-bold text-ink-2">{t("checkPassed")}</p>
                )}
                <div className="mt-0.5 text-[11px] text-muted">{check.ruleLayer.replace(/_/g, " ")}</div>
              </div>
              <span
                className="self-center rounded-pill px-2.5 py-1 text-[11px] font-extrabold"
                style={{ color: v.text, backgroundColor: v.bg }}
              >
                {check.passed ? t("tag.clear") : t(`tag.${v.label}`)}
              </span>
            </div>
          );
        })}
      </div>

      <div className="rounded-[12px] border border-[#FDE68A] bg-[#FFFBEB] px-4 py-3 text-[12.5px] font-bold text-[#92400E]">
        {t("humanTriggered")}
      </div>

      {activateError && (
        <p role="alert" className="text-[12.5px] font-bold text-[#B91C1C]">{activateError}</p>
      )}

      {activated ? (
        <div role="status" className="rounded-[12px] border border-emerald-200 bg-emerald-50 px-4 py-3 text-[13px] font-extrabold text-emerald-700">
          {t("activated", { version: versionNumber ?? "" })}
        </div>
      ) : (
        <button
          type="button"
          disabled={!report.canActivate || busy}
          aria-disabled={!report.canActivate || busy}
          onClick={() => void activate()}
          className={`inline-flex min-h-[48px] items-center justify-center rounded-pill px-6 text-[14px] font-extrabold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ${
            report.canActivate && !busy ? "bg-primary text-white hover:bg-primary-dark" : "cursor-not-allowed bg-default text-ink-2"
          }`}
        >
          {busy ? t("activating") : versionNumber != null ? t("activateCta", { version: versionNumber }) : t("activateCtaNoVersion")}
        </button>
      )}
    </div>
  );
}
