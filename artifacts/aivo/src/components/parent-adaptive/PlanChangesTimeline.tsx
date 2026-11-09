"use client";

/**
 * PARENT-TIMELINE-04 — "Why AIVO changed the plan".
 *
 * Every row is a REAL recorded event rendered as: what changed (catalog
 * key), why (catalog key + real params — days/subject/tutor/title), the
 * evidence timestamp, and what did NOT change ("Stayed the same: …" — the
 * curriculum target never silently moves). Support restoration renders as
 * the system working, never as a setback; no diagnosis language.
 *
 * `PlanChangesTimelineView` is the pure renderer (component-tested);
 * `PlanChangesTimeline` wires the fetch.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { dataStateTone, type ChipTone, type SourceEnvelope } from "@aivo/adaptive-states";
import { StateChip } from "@/components/adaptive/StateChip";
import type { PlanChangeKind, PlanChangesVM } from "@/server/services/adaptive-family/types";
import { fetchPlanChanges } from "./api";

const KIND_TONE: Record<PlanChangeKind, ChipTone> = {
  reviewScheduled: "supported",
  supportRestored: "positive",
  reviewVerified: "positive",
  choiceApplied: "brand",
  planComposed: "governed",
};

const DOT_CLASS: Record<ChipTone, string> = {
  positive: "bg-emerald-500",
  supported: "bg-teal-500",
  brand: "bg-action/50",
  early: "bg-amber-500",
  checking: "bg-orange-500",
  blocked: "bg-red-500",
  unknown: "bg-slate-400",
  governed: "bg-action",
};

const fmtDay = (iso: string): string =>
  new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });

export function PlanChangesTimelineView({
  envelope,
}: {
  envelope: SourceEnvelope<PlanChangesVM>;
}) {
  const t = useTranslations("parentAdaptive.planChanges");
  const tCommon = useTranslations("parentAdaptive.common");
  const tData = useTranslations("states.data");

  if (envelope.data == null) {
    return (
      <div
        className="rounded-card border border-dashed border-default bg-card p-6 text-center"
        data-testid="plan-changes-unavailable"
      >
        <p className="font-heading text-base font-bold text-ink">{tCommon("unavailableTitle")}</p>
        <p className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed text-muted">
          {tCommon("unavailableBody")}
        </p>
      </div>
    );
  }

  const { learnerFirstName: name, rows } = envelope.data;

  return (
    <div data-testid="plan-changes-timeline">
      <div className="flex flex-wrap items-center gap-3 border-b border-default pb-5">
        <div className="flex-1">
          <h1 className="font-heading text-3xl font-bold text-ink">{t("title")}</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted">{t("subtitle", { name })}</p>
        </div>
        <StateChip tone={dataStateTone(envelope.state)}>{tData(envelope.state)}</StateChip>
      </div>

      {rows.length === 0 ? (
        <div className="mt-4 rounded-card border border-default bg-card p-6 text-center">
          <p className="font-heading text-base font-bold text-ink">{t("emptyTitle")}</p>
          <p className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed text-muted">
            {t("emptyBody", { name })}
          </p>
        </div>
      ) : (
        <ol className="mt-4 flex flex-col">
          {rows.map((row) => {
            const tone = KIND_TONE[row.kind];
            return (
              <li key={row.id} className="flex gap-4">
                <div className="flex w-5 shrink-0 flex-col items-center" aria-hidden>
                  <span className={"mt-1 size-3 shrink-0 rounded-full " + DOT_CLASS[tone]} />
                  <span className="w-0.5 flex-1 bg-surface" />
                </div>
                <div className="mb-3 min-w-0 flex-1 rounded-card border border-default bg-card p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-extrabold text-ink">
                      {t(`rows.${row.kind}.what`)}
                    </span>
                    <StateChip tone={tone}>{t(`rows.${row.kind}.tag`)}</StateChip>
                    <span className="flex-1" />
                    <span className="text-xs font-bold text-muted">
                      {fmtDay(row.atISO)}
                    </span>
                  </div>
                  <p className="mt-1 text-sm font-semibold leading-relaxed text-ink-2">
                    {t(`rows.${row.kind}.why`, row.whyParams)}
                  </p>
                  <p className="mt-1 text-xs font-bold text-muted">
                    {t("stayedSame", { what: t(`unchanged.${row.unchangedKey}`) })}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}

export function PlanChangesTimeline({ learnerId }: { learnerId: string }) {
  const [envelope, setEnvelope] = React.useState<SourceEnvelope<PlanChangesVM> | null>(null);
  React.useEffect(() => {
    let cancelled = false;
    setEnvelope(null);
    fetchPlanChanges(learnerId).then((env) => {
      if (!cancelled) setEnvelope(env);
    });
    return () => {
      cancelled = true;
    };
  }, [learnerId]);

  if (envelope === null) {
    return <div className="h-48 animate-pulse rounded-card bg-slate-100" aria-hidden />;
  }
  return <PlanChangesTimelineView envelope={envelope} />;
}
