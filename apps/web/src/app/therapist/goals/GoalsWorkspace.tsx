"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { initialsFrom } from "@aivo/identity-display";
import { coerceToSupported, type SupportedLocale } from "@aivo/i18n-contract";
import {
  LearnerIdentity,
  Provenance,
  WorkspaceState,
} from "@/components/adult-workspace/patterns/WorkspaceParts";
import { ErrorState } from "@/components/states/ErrorState";
import { TherapistContextSwitcher } from "@/components/therapist/TherapistContextSwitcher";
import type { UseResultState } from "@/lib/api/useResult";
import type { IEPGoal, RosterStudent } from "@/lib/contracts/types";
import messages from "./goals.json";
import style from "./goals.module.css";

const catalog: Record<SupportedLocale, typeof messages.en> = messages;

type Props = {
  onContextChange: () => void;
  emptyWorkspace: boolean;
  scopeLoading: boolean;
  scopeError?: { code?: string; retry: () => void };
  clientId: string | null;
  name: string | null;
  requestedLearner: boolean;
  exact: boolean;
  caseload: UseResultState<RosterStudent[]>;
  goals: UseResultState<IEPGoal[]>;
  rows: IEPGoal[];
};

function Goal({ goal }: { goal: IEPGoal }) {
  const t = useTranslations("therapist.goals");
  const locale = useLocale();
  const w = catalog[coerceToSupported(locale)];
  const stamp = new Intl.DateTimeFormat(locale, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  });
  const m = goal.measurement;
  const observed = m && m.kind !== "insufficient_evidence" ? m.observedAt : null;
  const asOf = observed || goal.updatedAt;
  const baseline = m?.baseline ?? goal.baseline;
  const target = m?.target ?? goal.targetCriteria;
  return (
    <article className={style.card}>
      <p className={style.domain}>
        <bdi>{goal.area ?? t("areaUnrecorded")}</bdi>
      </p>
      <h2>
        <bdi>{goal.title}</bdi>
      </h2>
      {goal.description && goal.description !== goal.title && (
        <p>
          <bdi>{goal.description}</bdi>
        </p>
      )}
      {(baseline || target) && (
        <dl>
          {baseline && (
            <div>
              <dt>{w.baseline}</dt>
              <dd>
                <bdi>{baseline}</bdi>
              </dd>
            </div>
          )}
          {target && (
            <div>
              <dt>{w.target}</dt>
              <dd>
                <bdi>{target}</bdi>
              </dd>
            </div>
          )}
        </dl>
      )}
      <div className={style.measurement}>
        <p>
          {goal.sessionsTotal == null
            ? t("trialsDone", { done: goal.sessionsDone })
            : t("trialsOf", { done: goal.sessionsDone, total: goal.sessionsTotal })}
        </p>
        {goal.progressPct == null ? (
          <strong>
            {m?.kind === "insufficient_evidence" && m.recorded
              ? t("progressRecordedNotQuantified", { recorded: m.recorded })
              : t("progressNotMeasured")}
          </strong>
        ) : (
          <strong
            role="progressbar"
            aria-label={t("progressLabel", { title: goal.title })}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={goal.progressPct}
          >
            {new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 2 }).format(
              goal.progressPct / 100,
            )}
          </strong>
        )}
      </div>
      {m?.kind === "stale" && <p className={style.stale}>{t("progressStale", { days: m.staleAfterDays })}</p>}
      {asOf && Number.isFinite(Date.parse(asOf)) && (
        <Provenance
          source={w.source}
          period={observed ? w.observed : w.updated}
          asOf={{ at: asOf, label: stamp.format(new Date(asOf)) }}
        />
      )}
    </article>
  );
}

export function GoalsWorkspace({
  onContextChange,
  emptyWorkspace,
  scopeLoading,
  scopeError,
  clientId,
  name,
  requestedLearner,
  exact,
  caseload,
  goals,
  rows,
}: Props) {
  const t = useTranslations("therapist.goals");
  const tc = useTranslations("common");
  const profiles = useTranslations("therapist.caseload");
  const w = catalog[coerceToSupported(useLocale())];
  const loading = <WorkspaceState state="loading" message={tc("states.loading")} />;
  function content() {
    if (scopeLoading) return loading;
    if (scopeError)
      return <ErrorState code={scopeError.code} title={t("errorTitle")} onRetry={scopeError.retry} />;
    if (emptyWorkspace) return null;
    if (!clientId)
      return (
        <WorkspaceState
          state="empty"
          message={requestedLearner ? tc("states.notFoundTitle") : t("noClient")}
        />
      );
    if (goals.status === "loading") return loading;
    if (goals.status === "error" || !goals.data)
      return <ErrorState code={goals.error?.code} title={t("errorTitle")} onRetry={goals.reload} />;
    if (!rows.length)
      return <WorkspaceState state="empty" message={exact ? tc("states.notFoundTitle") : t("empty")} />;
    return (
      <>
        <div className={style.header}>
          {name ? (
            <LearnerIdentity name={name} portrait={{ initials: initialsFrom(name) }} />
          ) : (
            <span>{tc("nameUnavailable")}</span>
          )}
          <Link href={"/therapist/clients/" + encodeURIComponent(clientId) + "/adaptive-care"}>
            {w.record}
          </Link>
        </div>
        <div className={style.columns}>
          <div className={style.stack}>
            {rows.map((row) => (
              <Goal key={row.id} goal={row} />
            ))}
          </div>
          {/* The scoped read exposes aggregate sessions, not support observations.
          The legacy empty-body contribution cannot submit a proposal. */}
          <aside className={style.stack}>
            <p role="status" className={style.note}>
              {w.unavailable}
            </p>
            <section className={style.card}>
              <h2>{w.proposal}</h2>
              <p>{w.pending}</p>
            </section>
          </aside>
        </div>
      </>
    );
  }
  return (
    <div className={style.page}>
      <h1>{w.title}</h1>
      <TherapistContextSwitcher workspaceLabel={w.context} onContextChange={onContextChange} />
      {clientId && caseload.status === "error" && (
        <ErrorState title={profiles("errorTitle")} code={caseload.error?.code} onRetry={caseload.reload} />
      )}
      {content()}
    </div>
  );
}
