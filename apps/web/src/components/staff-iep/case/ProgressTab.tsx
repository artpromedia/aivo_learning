"use client";

/**
 * W4 §5.7 Progress & Evidence tab — the goal-list grammar over the
 * canonical per-goal progress snapshots (worded statuses, channel-separated
 * levels, honest insufficient-data panels — all via the existing
 * `GoalProgressStatusCard`, which links each goal into the full
 * `GoalProgressDetail` route), plus the Evidence Map entry.
 *
 * Evidence freshness renders ONLY where the wire provides it
 * (`GoalProgressSnapshotWire.dataFreshAsOf`); a failed progress read shows
 * as its own honest line, never as an empty chart or a zero.
 */
import * as React from "react";
import Link from "next/link";
import { useTranslations, useLocale } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import { GoalProgressStatusCard } from "@/components/iep-canonical/GoalProgress";
import { ErrorState } from "@/components/states/ErrorState";
import type { CaseRecord } from "./caseRecord";
import { fmtDateTime } from "./fmt";
import { StaffProgressReports } from "./StaffProgressReports";

export function ProgressTab({ record, onRetry }: { record: CaseRecord; onRetry: () => void }) {
  const t = useTranslations("staffIep.case.progress");
  const locale = useLocale();
  const tCommon = useTranslations("common");
  const errorText = useErrorText();

  if (record.renderedVersion === null) {
    return (
      <p className="rounded-input border border-default bg-surface px-4 py-3 text-sm font-bold text-muted" role="status">
        {t("noVersion")}
      </p>
    );
  }
  if (!record.renderedVersion.ok) {
    return <ErrorState title={t("versionLoadFailed")} onRetry={onRetry} />;
  }

  const goals = record.renderedVersion.data.goals;
  const scheduledVersion = record.implementation.ok ? record.implementation.data.scheduledVersion : null;

  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xs font-extrabold uppercase tracking-wide text-muted">{t("heading")}</h2>
          <p className="text-xs font-semibold text-muted">{t("subheading", { count: goals.length })}</p>
        </div>
        <Link
          href={`/learners/${encodeURIComponent(record.learnerId)}/iep/evidence`}
          className="rounded-pill border border-default bg-card px-3 py-1.5 text-xs font-extrabold text-ink-2 hover:bg-surface"
        >
          {t("openEvidenceMap")}
        </Link>
      </div>

      {scheduledVersion && (
        <div role="status" className="rounded-input border border-sky-200 bg-sky-50 px-3.5 py-2 text-xs font-semibold text-sky-950">
          Scheduled amendment Version {scheduledVersion.versionNumber} takes effect{" "}
          {scheduledVersion.effectiveStart ?? "on its scheduled date"}. Goal progress below reflects the currently rendered version.
        </div>
      )}

      {record.renderedVersion.data.state === "active" && record.renderedVersion.data.id === record.plan.activeVersionId && (
        <StaffProgressReports
          key={record.plan.activeVersionId}
          planId={record.plan.id}
          learnerId={record.learnerId}
          goals={goals}
        />
      )}

      {goals.length === 0 ? (
        <p className="rounded-input border border-default bg-surface px-4 py-3 text-sm font-bold text-muted">
          {t("noGoals")}
        </p>
      ) : (
        goals.map((g) => (
          <div key={g.id} className="flex flex-col gap-1">
            <GoalProgressStatusCard
              statement={g.statement}
              domain={g.domain}
              progress={g.progress?.ok ? g.progress.data : null}
              learnerId={record.learnerId}
              goalId={g.id}
            />
            {g.progress?.ok && g.progress.data.dataFreshAsOf ? (
              <p className="px-1 text-xs font-semibold text-muted">
                {t("dataFreshAsOf", { time: fmtDateTime(g.progress.data.dataFreshAsOf, locale) ?? g.progress.data.dataFreshAsOf })}
              </p>
            ) : null}
            {g.progress && !g.progress.ok ? (
              <p className="px-1 text-xs font-semibold text-muted" role="status">
                {t("progressReadFailed", { reason: errorText(g.progress.error, tCommon("states.errorBody")) })}
              </p>
            ) : null}
          </div>
        ))
      )}
    </div>
  );
}
