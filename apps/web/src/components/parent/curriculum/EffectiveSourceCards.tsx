"use client";

/**
 * Parent hub — "this week" per subject (contract §4, SG09 / SC11).
 *
 * One card per subject from the server-resolved effective view: which
 * source leads the week (class plan, weekly plan, or none), its unit and
 * goals, and the reason it leads. Content that starts later is listed only
 * under "Coming next". The client never picks a source: there is no
 * "first active plan" fallback, and a `degraded` answer says so above
 * whatever did resolve.
 */
import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import { AlertTriangle, Plus } from "lucide-react";
import type { EffectiveSource, EffectiveSourcesResponse } from "@/lib/api/curriculum-effective-sources";
import { formatDate } from "@/lib/time";
import { cn } from "@/lib/cn";
import { Badge } from "@/components/primitives";
import { useSubjectLabel } from "./CurriculumRequestComposer";
import {
  reasonPointsAtPlans,
  sourceCarriesContent,
  sourceKindDisplay,
  sourceReasonDisplay,
} from "./sourceDisplay";

const PREVIEW_GOALS = 3;

export function EffectiveSourcesDegraded({
  learnerName,
  partial,
  onRetry,
}: {
  learnerName: string;
  /** True when some subjects did resolve and are shown below the banner. */
  partial: boolean;
  onRetry: () => void;
}) {
  const t = useTranslations("parent.curriculum.effectiveSources");
  return (
    <div
      role="status"
      data-testid="effective-sources-degraded"
      className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3"
    >
      <p className="flex items-center gap-1.5 text-sm font-extrabold text-amber-900">
        <AlertTriangle className="size-4 shrink-0" aria-hidden /> {t("degradedTitle")}
      </p>
      <p className="mt-0.5 text-sm leading-relaxed text-amber-900">
        {partial ? t("degradedPartial") : t("degradedBody", { name: learnerName })}
      </p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-1 inline-flex min-h-[44px] items-center text-sm font-extrabold text-amber-900 underline"
      >
        {t("retry")}
      </button>
    </div>
  );
}

function SourceCard({
  source,
  learnerName,
  canAdd,
  onAddPlan,
  planRevision,
  versionNumber,
  plansAnchorId,
}: {
  source: EffectiveSource;
  learnerName: string;
  canAdd: boolean;
  onAddPlan: (subject: string) => void;
  planRevision: number | undefined;
  versionNumber: number | undefined;
  plansAnchorId: string;
}) {
  const t = useTranslations("parent.curriculum.effectiveSources");
  const tHub = useTranslations("parent.curriculum");
  const subjectLabel = useSubjectLabel();
  const [expanded, setExpanded] = React.useState(false);
  const kind = sourceKindDisplay(source.kind);
  const reason = sourceReasonDisplay(source.reason);
  const carriesContent = sourceCarriesContent(source.kind);
  const goals = carriesContent ? source.objectives : [];
  const shown = expanded ? goals : goals.slice(0, PREVIEW_GOALS);

  return (
    <li
      data-testid="effective-source-card"
      data-subject={source.subject}
      data-source-kind={source.kind}
      data-source-reason={source.reason}
      className="flex flex-col rounded-lg border border-default bg-surface px-4 py-3.5"
    >
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-sm font-extrabold text-ink">{subjectLabel(source.subject)}</h3>
        <Badge tone={kind.tone} dot>
          {source.kind === "class_source" && source.classroomName
            ? t("kind.class_source_named", { classroom: source.classroomName })
            : t(kind.messageKey)}
        </Badge>
      </div>

      {carriesContent && (source.title || source.unit) && (
        <div className="mt-2">
          {source.title && <p className="text-xs font-bold text-muted">{source.title}</p>}
          {source.unit && <p className="text-sm font-bold text-ink">{source.unit.title}</p>}
        </div>
      )}

      {shown.length > 0 && (
        <ul className="mt-1.5 list-disc space-y-0.5 ps-5">
          {shown.map((o) => (
            <li key={o.id} className="text-sm leading-snug text-muted-strong">
              {o.text}
            </li>
          ))}
        </ul>
      )}
      {goals.length > PREVIEW_GOALS && (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((v) => !v)}
          className="mt-1 inline-flex min-h-[44px] items-center self-start text-xs font-extrabold text-action hover:underline"
        >
          {expanded ? t("showFewer") : t("showAll", { count: goals.length })}
        </button>
      )}

      <div className="mt-auto pt-2.5">
        <p
          data-testid="effective-source-reason"
          className="border-t border-subtle pt-2.5 text-xs font-semibold leading-relaxed text-muted"
        >
          {t(reason.messageKey, { name: learnerName })}
        </p>
        {(planRevision !== undefined || versionNumber !== undefined) && (
          <p className="mt-1 text-xs font-semibold text-muted-faint">
            {source.kind === "class_source" && versionNumber !== undefined
              ? tHub("versionLabel", { number: versionNumber })
              : planRevision !== undefined
                ? t("planRevision", { revision: planRevision })
                : null}
          </p>
        )}
        {reasonPointsAtPlans(source.reason) && (
          <a
            href={`#${plansAnchorId}`}
            className="mt-1 inline-flex min-h-[44px] items-center text-xs font-extrabold text-action hover:underline"
          >
            {t("seePlans")}
          </a>
        )}
        {source.kind === "none" && canAdd && !reasonPointsAtPlans(source.reason) && (
          <button
            type="button"
            data-testid="effective-source-add"
            onClick={() => onAddPlan(source.subject)}
            className="mt-1 inline-flex min-h-[44px] items-center gap-1.5 text-xs font-extrabold text-action hover:underline"
          >
            <Plus className="size-3.5" aria-hidden /> {t("addPlan")}
          </button>
        )}
      </div>
    </li>
  );
}

export function EffectiveSourceCards({
  data,
  learnerName,
  canAdd,
  onAddPlan,
  planRevisions,
  versionNumbers,
  plansAnchorId,
  onRetry,
}: {
  data: EffectiveSourcesResponse;
  learnerName: string;
  /** The viewer holds a real authoring context AND may mutate. */
  canAdd: boolean;
  onAddPlan: (subject: string) => void;
  /** Weekly-plan id → revision, from the plan list when it is readable. */
  planRevisions: ReadonlyMap<string, number>;
  /** Curriculum version id → version number, from the hub when known. */
  versionNumbers: ReadonlyMap<string, number>;
  plansAnchorId: string;
  onRetry: () => void;
}) {
  const t = useTranslations("parent.curriculum.effectiveSources");
  const tPanel = useTranslations("parent.curriculum.sourcesPanel");
  const locale = useLocale();
  const subjectLabel = useSubjectLabel();
  const headingId = React.useId();
  const range = tPanel("weekRange", {
    start: formatDate(data.weekStart, locale),
    end: formatDate(data.weekEnd, locale),
  });
  const upcoming = data.sources.flatMap((s) => s.comingNext.map((next) => ({ subject: s.subject, next })));

  return (
    <div data-testid="effective-sources" className="space-y-3">
      <p id={headingId} className="text-xs font-extrabold uppercase tracking-wide text-action">
        {tPanel("thisWeekKicker")} · {range}
      </p>
      {data.degraded && (
        <EffectiveSourcesDegraded learnerName={learnerName} partial={data.sources.length > 0} onRetry={onRetry} />
      )}
      {data.sources.length > 0 ? (
        <ul aria-labelledby={headingId} className="grid gap-3 sm:grid-cols-2">
          {data.sources.map((source) => (
            <SourceCard
              key={source.subject}
              source={source}
              learnerName={learnerName}
              canAdd={canAdd}
              onAddPlan={onAddPlan}
              planRevision={source.weeklyPlanId ? planRevisions.get(source.weeklyPlanId) : undefined}
              versionNumber={source.versionId ? versionNumbers.get(source.versionId) : undefined}
              plansAnchorId={plansAnchorId}
            />
          ))}
        </ul>
      ) : (
        !data.degraded && (
          <p data-testid="effective-sources-none" className="text-sm font-semibold text-muted-strong">
            {t("noSubjects")}
          </p>
        )
      )}
      {upcoming.length > 0 && (
        <div
          data-testid="effective-sources-coming-next"
          className={cn("rounded-lg border border-dashed border-default px-4 py-3")}
        >
          <p className="text-xs font-extrabold uppercase tracking-wide text-muted">{t("comingNextKicker")}</p>
          <ul className="mt-1 space-y-1">
            {upcoming.map(({ subject, next }) => (
              <li
                key={`${subject}:${next.versionId ?? next.weeklyPlanId ?? ""}:${next.effectiveFrom}`}
                className="text-sm leading-snug text-muted-strong"
              >
                <span className="font-extrabold text-ink">{subjectLabel(subject)}</span>{" "}
                {t("comingNextItem", {
                  title: next.title ?? t("comingNextUntitled"),
                  date: formatDate(next.effectiveFrom, locale),
                })}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
