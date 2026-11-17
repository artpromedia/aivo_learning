"use client";

/**
 * FX01 — "Here is where you start": one card per tutor from BX02
 * GET /api/baseline/:learnerId/placements. Learner copy never compares to a
 * grade (GoalCard dignity rule); parent copy adds "Working toward grade N".
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { getTutorShell } from "@aivo/lesson-shell/client";
import { normalizeLevelBand } from "@aivo/learner-ui/level-vocabulary";
import { getBaselinePlacements, type BaselinePlacementsResult } from "@/lib/api/baseline-new";
import type { Result } from "@/lib/contracts/types";
import { startingLevels, type StartingLevel } from "@/lib/baseline/startingLevels";
import { useLevelCopy } from "@/lib/levels/useLevelCopy";
import { TutorAvatar } from "@/components/brand/TutorAvatar";

export type BaselineResultAudience = "learner" | "parent";

export interface BaselineResultViewProps {
  status: "loading" | "ready" | "unavailable";
  rows: StartingLevel[];
  gradeBand: string | null;
  audience: BaselineResultAudience;
  name: string;
  /** Rendered inside another page (brain-review): no title card or CTA. */
  embedded?: boolean;
  onContinue?: () => void;
}

export function BaselineResultView({ status, rows, gradeBand, audience, name, embedded, onContinue }: BaselineResultViewProps) {
  const t = useTranslations("onboarding.baselineResult");
  const tpa = useTranslations("parent.adaptationExplainability");
  const levelCopy = useLevelCopy("learner");
  const parent = audience === "parent";
  const target = normalizeLevelBand(gradeBand);

  const line = (row: StartingLevel, tutor: string): string => {
    if (row.kind === "placed" && row.band) {
      const level = levelCopy({ deliveryBand: row.band, gradeBand: null }).label;
      return parent ? t("parentPlaced", { tutor, level }) : t("placed", { tutor, level });
    }
    if (row.kind === "provisional" && row.band) {
      const level = levelCopy({ deliveryBand: row.band, gradeBand: null }).label;
      return parent ? t("parentProvisional", { tutor, level }) : t("provisional", { tutor, level });
    }
    if (row.kind === "deferred") {
      return parent ? t("parentDeferred", { tutor }) : t("deferred", { tutor });
    }
    if (row.kind === "observation") return parent ? t("parentObservation", { tutor }) : t("observation", { tutor });
    return parent ? t("parentFinding", { tutor }) : t("finding", { tutor });
  };
  const parentDetail = (row: StartingLevel): string | null => {
    if (!parent || !target) return null;
    if ((row.kind === "placed" || row.kind === "provisional") && row.band) {
      return row.band === target
        ? tpa("onTrackLine", { target })
        : tpa("subjectLine", { target, delivery: row.band });
    }
    const base = t("workingToward", { target });
    if (row.kind === "finding" && row.status === "insufficient_items" && row.reason) {
      const reasonCopy =
        row.reason === "no_independent_evidence"
          ? t("parentInsufficientNoEvidence")
          : row.reason === "below_min_items"
            ? t("parentInsufficientFewItems")
            : null;
      return reasonCopy ? `${base} — ${reasonCopy}` : base;
    }
    return base;
  };

  return (
    <section
      aria-labelledby="baseline-result-title"
      data-testid="baseline-result"
      data-audience={audience}
      className={embedded ? "" : "mx-auto w-full max-w-[560px] rounded-lg bg-white px-7 py-9 "}
    >
      <h2 id="baseline-result-title" className={embedded ? "mb-3 font-heading text-lg font-bold text-ink" : "text-center font-heading text-2xl font-bold text-ink"}>
        {embedded ? t("sectionTitle") : parent ? t("parentTitle", { name }) : t("title")}
      </h2>
      {!embedded && (
        <p className="mx-auto mb-5 mt-2 max-w-md text-center text-base leading-relaxed text-muted">
          {parent ? t("parentBody", { name }) : t("learnerBody")}
        </p>
      )}
      {status === "loading" && (
        <p role="status" className="text-center text-sm font-bold text-muted">{t("loading")}</p>
      )}
      {status === "unavailable" && (
        <p role="status" data-testid="baseline-result-unavailable" className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-bold text-amber-800">
          {t("unavailable")}
        </p>
      )}
      {status === "ready" && (
        <ul className="grid gap-2.5">
          {rows.map((row) => {
            const shell = getTutorShell(row.tutorSlug);
            const tutor = shell?.name ?? row.tutorSlug;
            const detail = parentDetail(row);
            return (
              <li
                key={row.tutorSlug}
                data-testid={`baseline-result-${row.tutorSlug}-${row.status}`}
                data-kind={row.kind}
                data-reason={row.reason ?? undefined}
                className="flex items-center gap-3 rounded-lg border px-4 py-3"
                style={shell ? { background: shell.tint, borderColor: shell.border } : undefined}
              >
                {shell?.slug ? <TutorAvatar slug={shell.slug} size={28} /> : null}
                <div className="min-w-0">
                  <p className="font-heading text-base font-bold text-ink">{line(row, tutor)}</p>
                  {detail ? <p className="text-xs text-muted">{detail}</p> : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {!embedded && onContinue && (
        <div className="mt-6 text-center">
          <button
            type="button"
            data-testid="baseline-result-continue"
            onClick={onContinue}
            className="min-h-[48px] rounded-sm bg-action hover:bg-action-hover px-8 py-3 text-lg font-bold text-white  focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
          >
            {t("cta")}
          </button>
        </div>
      )}
    </section>
  );
}

export function BaselineResultCards({
  learnerId,
  audience,
  name,
  earlyDone,
  embedded,
  onContinue,
}: {
  learnerId: string;
  audience: BaselineResultAudience;
  name: string;
  earlyDone?: boolean;
  embedded?: boolean;
  onContinue?: () => void;
}) {
  const [res, setRes] = React.useState<Result<BaselinePlacementsResult> | null>(null);
  React.useEffect(() => {
    let live = true;
    setRes(null);
    void getBaselinePlacements(learnerId).then((r) => live && setRes(r));
    return () => { live = false; };
  }, [learnerId]);
  const ready = res?.status === "success" && res.data ? res.data : null;
  const rows = React.useMemo(
    () => (ready ? startingLevels(ready.placements, { earlyDone }) : []),
    [ready, earlyDone],
  );
  const status = !res ? "loading" : ready ? "ready" : "unavailable";
  return (
    <BaselineResultView
      status={status}
      rows={rows}
      gradeBand={ready?.gradeBand ?? null}
      audience={audience}
      name={name}
      embedded={embedded}
      onContinue={onContinue}
    />
  );
}
