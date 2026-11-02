"use client";

/**
 * D03 — corrections for EXCEPTIONS ONLY. There is no approval queue:
 * matched classwork never waits here. Each card is one genuinely ambiguous
 * item; the teacher picks between READABLE unit labels (server-resolved —
 * IDs are never typed, R11) and the correction goes through the single
 * class-scope-authorized review mutation (R04). Nothing here blocks
 * learning: learners keep practicing their last valid objective meanwhile.
 */
import * as React from "react";
import { AlertTriangle, Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { reviewItemAlignment } from "@/lib/api/classroom-sync";
import type { ClassSyncOverviewData } from "@/lib/api/class-sync";
import { cn } from "@/lib/cn";

export interface UnitChoice {
  id: string;
  title: string;
  /** e.g. the pacing hint "in two weeks" — display only. */
  hint?: string | null;
}

type CardState = { kind: "idle" } | { kind: "saving"; unitId: string } | { kind: "saved" } | { kind: "failed" };

function CorrectionCard({
  exception,
  units,
  versionId,
  onCorrected,
}: {
  exception: ClassSyncOverviewData["exceptions"][number];
  units: UnitChoice[];
  versionId: string | null;
  onCorrected?: () => void;
}) {
  const t = useTranslations("teacher.classSync.corrections");
  const [state, setState] = React.useState<CardState>({ kind: "idle" });

  async function pick(unitId: string) {
    if (state.kind === "saving") return;
    setState({ kind: "saving", unitId });
    const result = await reviewItemAlignment(exception.alignmentId, {
      action: "edit",
      edit: { unitId, ...(versionId ? { curriculumVersionId: versionId } : {}) },
    });
    if (result.status === "success" && result.data) {
      setState({ kind: "saved" });
      onCorrected?.();
    } else {
      setState({ kind: "failed" });
    }
  }

  if (state.kind === "saved") {
    return (
      <div role="status" className="rounded-card border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
        <Check className="me-1 inline size-4" aria-hidden /> {t("matchedNote")}
      </div>
    );
  }

  return (
    <div className="rounded-card border border-amber-200 bg-card p-4">
      <p className="text-sm font-bold text-ink">
        <AlertTriangle className="me-1 inline size-4" aria-hidden /> {t("ambiguousTitle")}
      </p>
      <p className="mt-0.5 text-sm text-muted-strong">“{exception.title}”</p>
      <p className="mt-2 text-xs leading-5 text-muted-strong">{t("pickUnit")}</p>
      <div className="mt-3 grid gap-2">
        {units.map((unit) => (
          <button
            key={unit.id}
            type="button"
            disabled={state.kind === "saving"}
            onClick={() => void pick(unit.id)}
            className={cn(
              "min-h-[44px] rounded-input border border-default bg-card px-4 text-left text-sm font-bold text-ink hover:bg-slate-50",
              state.kind === "saving" && state.unitId === unit.id && "opacity-60",
            )}
          >
            {unit.title}
            {unit.hint ? <span className="ml-2 font-normal text-muted-strong">{unit.hint}</span> : null}
          </button>
        ))}
      </div>
      {state.kind === "failed" && (
        <p role="alert" className="mt-2 text-xs font-bold text-rose-700">
          {t("failed")}
        </p>
      )}
    </div>
  );
}

export function OptionalMatchCorrection({
  exceptions,
  units,
  versionId,
  onCorrected,
}: {
  exceptions: ClassSyncOverviewData["exceptions"];
  units: UnitChoice[];
  versionId: string | null;
  onCorrected?: () => void;
}) {
  const t = useTranslations("teacher.classSync.corrections");
  return (
    <section aria-labelledby="corrections-title" className="space-y-3">
      <div>
        <h2 id="corrections-title" className="text-base font-bold text-ink">
          {t("title")}
        </h2>
        <p className="mt-0.5 text-xs leading-5 text-muted-strong">{t("lead")}</p>
      </div>
      {exceptions.length === 0 ? (
        <p className="rounded-card border border-default bg-card p-4 text-sm text-muted-strong">{t("empty")}</p>
      ) : (
        <>
          {exceptions.map((e) => (
            <CorrectionCard key={e.alignmentId} exception={e} units={units} versionId={versionId} onCorrected={onCorrected} />
          ))}
          <p className="text-xs leading-5 text-muted-strong">{t("noneBlockers")}</p>
        </>
      )}
      <p className="text-xs leading-5 text-muted-faint">{t("noQueue")}</p>
    </section>
  );
}
