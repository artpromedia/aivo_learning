"use client";

/**
 * PARENT-DIGEST-05 — the weekly digest, WEB RENDER ONLY (email delivery is a
 * separate capability this surface does not claim).
 *
 * Sections render only when they hold real evidence; every dimension with
 * none appears EXPLICITLY in the amber partial-data section — the design's
 * contract: "we say so rather than show zeros". Day counts appear only when
 * measured; there are no percentages here at all because none are measured
 * by the web-local stores.
 */
import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { AlertTriangle, ChevronRight } from "lucide-react";
import { dataStateTone, type SourceEnvelope } from "@aivo/adaptive-states";
import { StateChip } from "@/components/adaptive/StateChip";
import type { DigestSectionKey, WeeklyDigestVM } from "@/server/services/adaptive-family/types";
import { fetchWeeklyDigest } from "./api";

const SECTION_HEAD_CLASS: Record<DigestSectionKey, string> = {
  celebrations: "text-emerald-600",
  newLearning: "text-violet-600",
  rememberedLater: "text-teal-600",
  supportsHelped: "text-indigo-600",
  upcoming: "text-violet-600",
};

const fmtDay = (iso: string): string =>
  new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });

export function WeeklyDigestBody({ envelope }: { envelope: SourceEnvelope<WeeklyDigestVM> }) {
  const t = useTranslations("parentAdaptive.digest");
  const tCommon = useTranslations("parentAdaptive.common");
  const tData = useTranslations("states.data");

  if (envelope.data == null) {
    return (
      <div className="rounded-2xl border border-dashed border-default bg-card p-6 text-center">
        <p className="font-heading text-[16px] font-bold text-ink">{tCommon("unavailableTitle")}</p>
        <p className="mx-auto mt-1.5 max-w-md text-[13px] leading-relaxed text-muted">
          {tCommon("unavailableBody")}
        </p>
      </div>
    );
  }

  const d = envelope.data;
  const name = d.learnerFirstName;
  const live = d.sections.filter((s) => s.state === "live");

  return (
    <div className="mx-auto max-w-2xl" data-testid="parent-adaptive-digest">
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="flex-1">
          <h2 className="font-heading text-[20px] font-bold text-ink">{t("title", { name })}</h2>
          <p className="text-[13px] font-bold text-muted">
            {t("range", { from: fmtDay(d.weekStartISO), to: fmtDay(d.weekEndISO) })}
            {d.learningDays != null ? " · " + t("learningDays", { count: d.learningDays }) : null}
          </p>
        </div>
        <StateChip tone={dataStateTone(envelope.state)}>{tData(envelope.state)}</StateChip>
      </div>
      <p className="mt-1 text-[11.5px] font-bold text-muted-faint">{t("webOnlyNote")}</p>

      <div className="mt-4 flex flex-col gap-2.5">
        {live.length === 0 ? (
          <div className="rounded-2xl border border-default bg-card p-6 text-center">
            <p className="font-heading text-[15px] font-bold text-ink">{t("emptyTitle")}</p>
            <p className="mx-auto mt-1.5 max-w-md text-[13px] leading-relaxed text-muted">
              {t("emptyBody", { name })}
            </p>
          </div>
        ) : (
          live.map((section) => (
            <section
              key={section.key}
              className="rounded-2xl border border-default bg-card p-4 shadow-card"
            >
              <h3
                className={
                  "mb-1.5 text-[10.5px] font-extrabold uppercase tracking-[0.11em] " +
                  SECTION_HEAD_CLASS[section.key]
                }
              >
                {t(`sections.${section.key}`)}
              </h3>
              <ul className="space-y-1.5">
                {section.items.map((item) => (
                  <li
                    key={item.id}
                    className="text-[13px] font-semibold leading-relaxed text-ink-2"
                  >
                    {t(`items.${item.key}`, item.params)}
                  </li>
                ))}
              </ul>
            </section>
          ))
        )}

        {d.missing.length > 0 ? (
          <section
            className="rounded-2xl border border-amber-200 bg-amber-50 p-4"
            data-testid="digest-missing-section"
          >
            <h3 className="mb-1.5 flex items-center gap-1.5 text-[10.5px] font-extrabold uppercase tracking-[0.11em] text-amber-700">
              <AlertTriangle className="size-[13px]" aria-hidden />
              {t("missingTitle")}
            </h3>
            <p className="text-[13px] font-semibold leading-relaxed text-ink-2">
              {t("missingBody")}
            </p>
            <ul className="mt-1.5 flex flex-wrap gap-1.5">
              {d.missing.map((key) => (
                <li key={key}>
                  <StateChip tone="unknown">{t(`sections.${key}`)}</StateChip>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </div>
  );
}

export function WeeklyDigestView({ learnerId }: { learnerId: string }) {
  const tCommon = useTranslations("parentAdaptive.common");
  const [envelope, setEnvelope] = React.useState<SourceEnvelope<WeeklyDigestVM> | null>(null);
  React.useEffect(() => {
    let cancelled = false;
    setEnvelope(null);
    fetchWeeklyDigest(learnerId).then((env) => {
      if (!cancelled) setEnvelope(env);
    });
    return () => {
      cancelled = true;
    };
  }, [learnerId]);

  if (envelope === null) {
    return <div className="h-64 animate-pulse rounded-2xl bg-slate-100" aria-hidden />;
  }
  return (
    <div className="space-y-3.5">
      <WeeklyDigestBody envelope={envelope} />
      <div className="mx-auto max-w-2xl">
        <Link
          href={`/parent/learners/${learnerId}/this-week`}
          className="inline-flex min-h-11 items-center gap-2 rounded-full border border-default bg-card px-4 py-2 text-[13px] font-extrabold text-ink-2 shadow-card hover:bg-surface"
        >
          {tCommon("viewOverview")}
          <ChevronRight className="size-4 text-muted-faint" aria-hidden />
        </Link>
      </div>
    </div>
  );
}
