"use client";

/**
 * Case-manager command center —
 * design_handoff_iep_agent/01-information-architecture.md `/staff/me/caseload`.
 *
 * Composes `getIepStaffCaseloadActions` (next-required-action list — open
 * timeline deadlines, pending consents, missing signatures, undecided
 * recommendations) with `getIepStaffCaseload` (per-learner lifecycle state)
 * and, per learner, `getIepEvidenceReadiness` (goal-level evidence gaps).
 * Each sub-read degrades independently: a learner whose evidence-readiness
 * call fails still shows their actions and lifecycle, with the evidence
 * panel naming the failure instead of silently omitting the learner.
 *
 * IRON RULES enforced here (see the co-located test file):
 *   1. Empty-day state: caseload non-empty but zero open actions anywhere.
 *   2. Every condition (deadline / consent / signature / decision) is its
 *      own listed row with the backend's own categorical `severity` — there
 *      is NO composite/blended risk score anywhere on this screen.
 *   3. Deep links into the learner IEP screens for every row.
 */
import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import {
  STAFF_LINK,
  STAFF_PRIMARY_BUTTON,
  StaffChip,
  StaffNotice,
  StaffPage,
  StaffPageHeader,
  StaffSection,
  StaffStateBlock,
  type StaffTone,
} from "@/components/staff-iep/ui/StaffPage";
import {
  getEvidenceReadiness,
  getStaffCaseload,
  getStaffCaseloadActions,
  isCanonicalNotEnabled,
  isCanonicalRetired,
  type EvidenceReadinessWire,
  type StaffCaseloadActionWire,
} from "@/lib/api/iepCanonical";
import { PermissionDenied } from "@/components/states/PermissionDenied";
import { NotEnabledState } from "./NotEnabledState";
import { LifecycleStateChip } from "./LifecycleStateChip";
import { Freshness } from "./Freshness";

function isUnauthorizedError(error?: { code: string; ref?: string }): boolean {
  if (!error) return false;
  return (
    error.code === "SVC_401" ||
    error.code === "UNAUTHENTICATED" ||
    error.code === "UNAUTHORIZED" ||
    error.ref === "AIVO-IEP-CANONICAL-401"
  );
}

function isForbiddenError(error?: { code: string; ref?: string }): boolean {
  if (!error) return false;
  return (
    error.code === "SVC_403" ||
    error.code === "FORBIDDEN" ||
    error.code === "IEP_CAPABILITY_REQUIRED" ||
    error.ref === "AIVO-IEP-CANONICAL-403"
  );
}

const SEVERITY_TONE: Record<string, StaffTone> = {
  blocking: "danger",
  required: "warning",
  advisory: "info",
};
const SEVERITY_RANK: Record<string, number> = { blocking: 0, required: 1, advisory: 2 };

interface LearnerRow {
  learnerId: string;
  learnerName: string | null;
  planId: string;
  lifecycleState: string | null;
  actions: StaffCaseloadActionWire[];
  evidence: EvidenceReadinessWire | null;
  evidenceUnavailable: string | null;
}

type Boot = "loading" | "ready" | "not_enabled" | "retired" | "unauthenticated" | "denied" | "error";

export function CaseManagerCenter({ showBrainReviewLink = false }: { showBrainReviewLink?: boolean }) {
  const t = useTranslations("iep.canonical.caseManager");
  const tCommon = useTranslations("common");
  const errorText = useErrorText();
  const [boot, setBoot] = React.useState<Boot>("loading");
  const [bootError, setBootError] = React.useState<string | null>(null);
  const [actionsUnavailable, setActionsUnavailable] = React.useState<string | null>(null);
  const [rows, setRows] = React.useState<LearnerRow[]>([]);
  const [fetchedAt, setFetchedAt] = React.useState<number | null>(null);

  const load = React.useCallback(async () => {
    setBoot("loading");
    setBootError(null);
    setActionsUnavailable(null);

    const [caseloadR, actionsR] = await Promise.all([getStaffCaseload(), getStaffCaseloadActions()]);

    if (caseloadR.status !== "success") {
      if (isCanonicalNotEnabled(caseloadR.error)) {
        setBoot("not_enabled");
        return;
      }
      if (isCanonicalRetired(caseloadR.error)) {
        setBoot("retired");
        setBootError(caseloadR.error?.message ?? null);
        return;
      }
      if (isUnauthorizedError(caseloadR.error)) {
        setBoot("unauthenticated");
        return;
      }
      if (isForbiddenError(caseloadR.error)) {
        setBoot("denied");
        return;
      }
      setBoot("error");
      setBootError(errorText(caseloadR.error, t("loadErrorTitle")));
      return;
    }

    const caseload = caseloadR.data ?? [];
    if (actionsR.status !== "success" && isCanonicalRetired(actionsR.error)) {
      setBoot("retired");
      setBootError(actionsR.error?.message ?? null);
      return;
    }
    if (actionsR.status !== "success" && isUnauthorizedError(actionsR.error)) {
      setBoot("unauthenticated");
      return;
    }
    const actions = actionsR.status === "success" ? (actionsR.data ?? []) : [];
    if (actionsR.status !== "success" && !isCanonicalNotEnabled(actionsR.error)) {
      setActionsUnavailable(errorText(actionsR.error, t("reasonUnavailable")));
    }

    const byLearner = new Map<string, StaffCaseloadActionWire[]>();
    for (const a of actions) byLearner.set(a.learnerId, [...(byLearner.get(a.learnerId) ?? []), a]);

    const evidenceResults = await Promise.all(caseload.map((c) => getEvidenceReadiness(c.learnerId)));

    const nextRows: LearnerRow[] = caseload.map((c, i) => {
      const evR = evidenceResults[i];
      return {
        learnerId: c.learnerId,
        learnerName: c.learnerName,
        planId: c.planId,
        lifecycleState: c.lifecycleState,
        actions: byLearner.get(c.learnerId) ?? [],
        evidence: evR?.status === "success" ? (evR.data ?? null) : null,
        evidenceUnavailable: evR?.status === "success" ? null : (evR?.error?.message ?? "evidence readiness unavailable"),
      };
    });

    // An action naming a learner not in the roster fan-out (e.g. a
    // membership change raced this load) still surfaces — never silently
    // dropped just because it fell outside the caseload snapshot.
    for (const a of actions) {
      if (!nextRows.some((r) => r.learnerId === a.learnerId)) {
        nextRows.push({
          learnerId: a.learnerId,
          learnerName: a.learnerName,
          planId: a.planId,
          lifecycleState: null,
          actions: byLearner.get(a.learnerId) ?? [],
          evidence: null,
          evidenceUnavailable: null,
        });
      }
    }

    setRows(nextRows);
    setFetchedAt(Date.now());
    setBoot("ready");
    // `t` intentionally excluded: it is only read for rare fallback error
    // copy, and depending on it would re-run this load on every render
    // whose translator function identity isn't referentially stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  React.useEffect(() => {
    load();
  }, [load]);

  if (boot === "loading") {
    return (
      <StaffPage>
        <StaffPageHeader title={t("title")} purpose={t("subtitle")} />
        <StaffStateBlock kind="loading" title={t("title")} body={t("subtitle")} />
      </StaffPage>
    );
  }
  if (boot === "not_enabled") {
    return (
      <StaffPage>
        <StaffPageHeader title={t("title")} purpose={t("subtitle")} />
        <NotEnabledState />
      </StaffPage>
    );
  }
  if (boot === "retired") {
    return (
      <StaffPage width="default">
        <StaffPageHeader title={t("title")} purpose={t("subtitle")} />
        <StaffNotice role="alert" tone="warning">
          {bootError || "This canonical case-manager command center route has been retired."}
        </StaffNotice>
      </StaffPage>
    );
  }
  if (boot === "unauthenticated") {
    return (
      <StaffPage width="default">
        <StaffPageHeader title={t("title")} purpose={t("subtitle")} />
        <StaffNotice
          role="alert"
          tone="warning"
          action={
            <Link href="/signin" className={STAFF_PRIMARY_BUTTON}>
              Log in again
            </Link>
          }
        >
          Your session has expired. Please log in again to load your caseload.
        </StaffNotice>
      </StaffPage>
    );
  }
  if (boot === "denied") {
    return (
      <StaffPage width="default">
        <StaffPageHeader title={t("title")} purpose={t("subtitle")} />
        <PermissionDenied
          title="You don't have access to the case-manager command center"
          body="Your account does not currently hold case-manager caseload access. Contact your school administrator if you believe this is an error."
        />
      </StaffPage>
    );
  }
  if (boot === "error") {
    return (
      <StaffPage width="default">
        <StaffPageHeader title={t("title")} purpose={t("subtitle")} />
        <StaffStateBlock kind="unavailable" title={t("loadErrorTitle")} body={bootError ?? undefined} retryLabel="Retry" onRetry={load} />
      </StaffPage>
    );
  }

  const sorted = [...rows].sort((a, b) => {
    const aTop = a.actions[0];
    const bTop = b.actions[0];
    if (!aTop && !bTop) return 0;
    if (!aTop) return 1;
    if (!bTop) return -1;
    const rankDiff = (SEVERITY_RANK[aTop.severity] ?? 3) - (SEVERITY_RANK[bTop.severity] ?? 3);
    if (rankDiff !== 0) return rankDiff;
    return (aTop.dueAt ?? "9999-99-99").localeCompare(bTop.dueAt ?? "9999-99-99");
  });

  const totalActions = rows.reduce((n, r) => n + r.actions.length, 0);

  return (
    <StaffPage>
      <StaffPageHeader
        title={t("title")}
        purpose={t("subtitle")}
        meta={<Freshness fetchedAt={fetchedAt} onRefresh={load} />}
      />

      {actionsUnavailable && (
        <div role="status" className="rounded-card border border-default bg-surface px-4 py-3 text-sm font-semibold text-ink-2">
          {t("actionsUnavailable", { reason: actionsUnavailable })}
        </div>
      )}

      <StaffSection id="staff-center-queue" headingId="staff-center-queue-heading" title={t("subtitle")} bodyClassName="min-w-0">
        {rows.length === 0 ? (
          <StaffStateBlock kind="empty" title={t("emptyCaseloadTitle")} body={t("emptyCaseloadBody")} />
        ) : totalActions === 0 ? (
          <StaffStateBlock kind="empty" title={t("allClearTitle")} body={t("allClearBody", { count: rows.length })} />
        ) : null}

        {rows.length > 0 && (
          <ul className="flex min-w-0 flex-col gap-3">
            {sorted.map((r) => (
              <LearnerActionCard key={r.learnerId} row={r} showBrainReviewLink={showBrainReviewLink} />
            ))}
          </ul>
        )}
      </StaffSection>
    </StaffPage>
  );
}

function LearnerActionCard({ row, showBrainReviewLink }: { row: LearnerRow; showBrainReviewLink: boolean }) {
  const t = useTranslations("iep.canonical.caseManager");
  const tName = useTranslations("iep.canonical");
  const tBrain = useTranslations("brain.districtReview");
  return (
    <li className="rounded-lg border border-default bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="text-sm font-bold text-ink">{row.learnerName ?? tName("nameUnavailable")}</span>
          {row.lifecycleState ? (
            <LifecycleStateChip state={row.lifecycleState} />
          ) : (
            <span className="text-xs font-bold text-muted-strong">{t("lifecycleUnavailable")}</span>
          )}
        </div>
        <div className="flex flex-wrap gap-3">
          <Link href={`/learners/${encodeURIComponent(row.learnerId)}/iep`} className={STAFF_LINK}>
            {t("openLearnerIep")}
          </Link>
          {showBrainReviewLink && (
            <Link href={`/staff/me/caseload/${encodeURIComponent(row.learnerId)}/brain`} className={STAFF_LINK}>
              {tBrain("reviewLink")}
            </Link>
          )}
        </div>
      </div>

      {row.actions.length === 0 ? (
        <p className="mt-2 text-xs text-muted">{t("noOpenActions")}</p>
      ) : (
        <ul className="mt-2.5 flex flex-col gap-1.5">
          {row.actions.map((a, i) => {
            return (
              <li key={`${a.kind}-${i}`} className="flex flex-wrap items-center gap-2 text-xs">
              <StaffChip tone={SEVERITY_TONE[a.severity] ?? "info"}>
                {t(`severity.${a.severity}` as "severity.advisory")}
              </StaffChip>
              <span className="min-w-0 break-words text-xs font-bold text-muted-strong">
                  {t(`kind.${a.kind}` as "kind.deadline")}
                </span>
              <span className="min-w-0 break-words text-ink-2">{a.description}</span>
              {a.dueAt && <span className="text-muted-strong">{t("dueDate", { date: new Date(a.dueAt).toLocaleDateString() })}</span>}
              </li>
            );
          })}
        </ul>
      )}

      <EvidenceGaps evidence={row.evidence} unavailable={row.evidenceUnavailable} learnerId={row.learnerId} />
    </li>
  );
}

function EvidenceGaps({
  evidence,
  unavailable,
  learnerId,
}: {
  evidence: EvidenceReadinessWire | null;
  unavailable: string | null;
  learnerId: string;
}) {
  const t = useTranslations("iep.canonical.caseManager");
  if (unavailable) {
    return <p className="mt-2.5 border-t border-default pt-2 text-xs text-muted-faint">{t("evidenceUnavailable", { reason: unavailable })}</p>;
  }
  if (!evidence) return null;
  const gaps = evidence.goals.filter((g) => g.observations.state === "missing" || g.freshness.state !== "ok");
  if (gaps.length === 0) {
    return <p className="mt-2.5 border-t border-default pt-2 text-xs font-semibold text-emerald-700">{t("noEvidenceGaps")}</p>;
  }
  return (
    <div className="mt-2.5 border-t border-default pt-2">
      <div className="text-xs font-extrabold uppercase tracking-wide text-muted">{t("evidenceGapsHeading", { count: gaps.length })}</div>
      <ul className="mt-1 flex flex-col gap-1">
        {gaps.map((g) => (
          <li key={g.goalId} className="text-xs text-muted-strong">
            <span className="font-bold text-ink-2">{g.statement}</span>
            {g.observations.state === "missing" && <span> — {g.observations.reason ?? t("insufficientObservations")}</span>}
            {g.freshness.state !== "ok" && g.freshness.reason && <span> — {g.freshness.reason}</span>}
          </li>
        ))}
      </ul>
      <Link href={`/learners/${encodeURIComponent(learnerId)}/iep/readiness`} className={STAFF_LINK}>
        {t("openEvidenceReadiness")}
      </Link>
    </div>
  );
}

function RowSkeleton() {
  return (
    <div aria-hidden className="flex flex-col gap-3">
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-[92px] animate-pulse rounded-lg bg-slate-100" />
      ))}
    </div>
  );
}
