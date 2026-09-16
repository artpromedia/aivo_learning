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
  getEvidenceReadiness,
  getStaffCaseload,
  getStaffCaseloadActions,
  isCanonicalNotEnabled,
  type EvidenceReadinessWire,
  type StaffCaseloadActionWire,
} from "@/lib/api/iepCanonical";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { NotEnabledState } from "./NotEnabledState";
import { LifecycleStateChip } from "./LifecycleStateChip";
import { Freshness } from "./Freshness";

const SEVERITY_COLOR: Record<string, { text: string; bg: string }> = {
  blocking: { text: "#B91C1C", bg: "#FEECEB" },
  required: { text: "#B45309", bg: "#FEF7E6" },
  advisory: { text: "#075985", bg: "#E0F2FE" },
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

type Boot = "loading" | "ready" | "not_enabled" | "error";

export function CaseManagerCenter() {
  const t = useTranslations("iep.canonical.caseManager");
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
      setBoot("error");
      setBootError(errorText(caseloadR.error, t("loadErrorTitle")));
      return;
    }

    const caseload = caseloadR.data ?? [];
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
      <div className="mx-auto max-w-[980px] p-5">
        <RowSkeleton />
      </div>
    );
  }
  if (boot === "not_enabled") return <NotEnabledState />;
  if (boot === "error") {
    return (
      <div className="mx-auto max-w-lg p-5">
        <ErrorState title={t("loadErrorTitle")} body={bootError ?? undefined} onRetry={load} />
      </div>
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
    <div className="mx-auto flex max-w-[980px] flex-col gap-5 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-xl font-bold text-ink">{t("title")}</h1>
          <p className="text-[13px] text-muted-faint">{t("subtitle")}</p>
        </div>
        <Freshness fetchedAt={fetchedAt} onRefresh={load} />
      </div>

      {actionsUnavailable && (
        <div role="status" className="rounded-input border border-default bg-surface px-4 py-3 text-[12.5px] font-semibold text-muted-strong">
          {t("actionsUnavailable", { reason: actionsUnavailable })}
        </div>
      )}

      {rows.length === 0 ? (
        <EmptyState title={t("emptyCaseloadTitle")} body={t("emptyCaseloadBody")} />
      ) : totalActions === 0 ? (
        <EmptyState title={t("allClearTitle")} body={t("allClearBody", { count: rows.length })} />
      ) : null}

      {rows.length > 0 && (
        <ul className="flex flex-col gap-3">
          {sorted.map((r) => (
            <LearnerActionCard key={r.learnerId} row={r} />
          ))}
        </ul>
      )}
    </div>
  );
}

function LearnerActionCard({ row }: { row: LearnerRow }) {
  const t = useTranslations("iep.canonical.caseManager");
  const tName = useTranslations("iep.canonical");
  return (
    <li className="rounded-[16px] border border-default bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-[12px] font-bold text-ink-2">{row.learnerName ?? tName("nameUnavailable")}</span>
          {row.lifecycleState ? (
            <LifecycleStateChip state={row.lifecycleState} />
          ) : (
            <span className="text-[11px] font-bold text-muted-faint">{t("lifecycleUnavailable")}</span>
          )}
        </div>
        <Link href={`/learners/${encodeURIComponent(row.learnerId)}/iep`} className="text-[12px] font-extrabold text-primary underline underline-offset-2">
          {t("openLearnerIep")}
        </Link>
      </div>

      {row.actions.length === 0 ? (
        <p className="mt-2 text-[12.5px] text-muted">{t("noOpenActions")}</p>
      ) : (
        <ul className="mt-2.5 flex flex-col gap-1.5">
          {row.actions.map((a, i) => {
            const sev = SEVERITY_COLOR[a.severity] ?? SEVERITY_COLOR.advisory;
            return (
              <li key={`${a.kind}-${i}`} className="flex flex-wrap items-center gap-2 text-[12.5px]">
                <span className="inline-flex items-center rounded-pill px-2 py-0.5 text-[10.5px] font-extrabold" style={{ color: sev.text, backgroundColor: sev.bg }}>
                  {t(`severity.${a.severity}` as "severity.advisory")}
                </span>
                <span className="text-[10.5px] font-extrabold uppercase tracking-wide text-muted-faint">
                  {t(`kind.${a.kind}` as "kind.deadline")}
                </span>
                <span className="text-ink-2">{a.description}</span>
                {a.dueAt && <span className="text-muted-faint">{t("dueDate", { date: new Date(a.dueAt).toLocaleDateString() })}</span>}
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
    return <p className="mt-2.5 border-t border-default pt-2 text-[11.5px] text-muted-faint">{t("evidenceUnavailable", { reason: unavailable })}</p>;
  }
  if (!evidence) return null;
  const gaps = evidence.goals.filter((g) => g.observations.state === "missing" || g.freshness.state !== "ok");
  if (gaps.length === 0) {
    return <p className="mt-2.5 border-t border-default pt-2 text-[11.5px] font-semibold text-emerald-700">{t("noEvidenceGaps")}</p>;
  }
  return (
    <div className="mt-2.5 border-t border-default pt-2">
      <div className="text-[11px] font-extrabold uppercase tracking-wide text-muted">{t("evidenceGapsHeading", { count: gaps.length })}</div>
      <ul className="mt-1 flex flex-col gap-1">
        {gaps.map((g) => (
          <li key={g.goalId} className="text-[11.5px] text-muted-strong">
            <span className="font-bold text-ink-2">{g.statement}</span>
            {g.observations.state === "missing" && <span> — {g.observations.reason ?? t("insufficientObservations")}</span>}
            {g.freshness.state !== "ok" && g.freshness.reason && <span> — {g.freshness.reason}</span>}
          </li>
        ))}
      </ul>
      <Link href={`/learners/${encodeURIComponent(learnerId)}/iep/readiness`} className="mt-1 inline-block text-[11.5px] font-extrabold text-primary underline underline-offset-2">
        {t("openEvidenceReadiness")}
      </Link>
    </div>
  );
}

function RowSkeleton() {
  return (
    <div aria-hidden className="flex flex-col gap-3">
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-[92px] animate-pulse rounded-[16px] bg-slate-100" />
      ))}
    </div>
  );
}
