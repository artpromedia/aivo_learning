"use client";

/**
 * Parent explainability card (Correction Initiative §12/§17): the surface
 * that answers "why do my child's lessons look the way they do?" from
 * PERSISTED adaptation data — never from vibes.
 *
 * Two sections, both read-only:
 *
 *   Progress toward grade level — per subject, the three-concept truth:
 *   the curriculum TARGET is the enrolled grade (never lowered), material
 *   is PRESENTED at the current access level, and honest mastery counts
 *   distinguish "mastered independently" from "mastered with support".
 *
 *   Recent adaptation decisions — the parent-facing summary of each
 *   persisted adaptive_explainability_events row (scaffold fades, access
 *   plans, prerequisite bridges), newest first.
 *
 * Quiet-surface contract: while loading or on ANY error (503
 * SERVICE_UNCONFIGURED in the PGlite topology, unreachable svc, …) the card
 * renders NOTHING. Parents never see an error here.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { Compass } from "lucide-react";
import { useResult } from "@/lib/api/useResult";
import {
  getProgressToGradeLevel,
  listAdaptationExplainability,
  type AdaptationExplainabilityEvent,
  type ProgressToGradeLevel,
  type SubjectProgress,
} from "@/lib/api/adaptive-learning";

/** Canonical subject key → translation key (labels live in i18n). */
const SUBJECT_KEY: Record<string, string> = {
  math: "subjectMath",
  reading: "subjectReading",
  writing: "subjectWriting",
  science: "subjectScience",
  social: "subjectSocial",
  speech: "subjectSpeech",
  "executive-function": "subjectExecutiveFunction",
  "life-skills": "subjectLifeSkills",
  "social-studies": "subjectSocialStudies",
  coding: "subjectCoding",
  geography: "subjectGeography",
  music: "subjectMusic",
  art: "subjectArt",
  engineering: "subjectEngineering",
  "physical-education": "subjectPhysicalEducation",
  "world-languages": "subjectWorldLanguages",
};

function formatWhen(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function SubjectRow({ subject }: { subject: SubjectProgress }) {
  const t = useTranslations("parent.adaptationExplainability");
  const label = SUBJECT_KEY[subject.subjectKey]
    ? t(SUBJECT_KEY[subject.subjectKey])
    : subject.subjectKey;
  const target = subject.gradeBand;
  const delivery = subject.deliveryLevel;
  const atLevel = target != null && delivery != null && target === delivery;

  const { counts } = subject;
  const chips: Array<{ key: string; count: number; className: string }> = [
    { key: "countMasteredIndependent", count: counts.masteredIndependent, className: "bg-emerald-50 text-emerald-700" },
    { key: "countMasteredWithSupport", count: counts.masteredWithSupport, className: "bg-sky-50 text-sky-700" },
    { key: "countEmerging", count: counts.emerging, className: "bg-amber-50 text-amber-700" },
  ].filter((c) => c.count > 0);

  return (
    <li className="rounded-[14px] border border-default bg-surface p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-[13.5px] font-extrabold text-ink">{label}</span>
        {target && delivery && (
          <span className="text-[12.5px] font-bold text-primary-dark">
            {atLevel
              ? t("onTrackLine", { target })
              : t("subjectLine", { target, delivery })}
          </span>
        )}
      </div>
      {chips.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {chips.map((c) => (
            <span
              key={c.key}
              className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-bold ${c.className}`}
            >
              {t(c.key, { count: c.count })}
            </span>
          ))}
        </div>
      )}
    </li>
  );
}

export function AdaptationExplainabilityCard({ learnerId }: { learnerId: string }) {
  const t = useTranslations("parent.adaptationExplainability");

  // Stay pending until the learner id resolves — never emit /learners//… .
  const events = useResult<AdaptationExplainabilityEvent[]>(
    () => (learnerId ? listAdaptationExplainability(learnerId) : new Promise<never>(() => {})),
    [learnerId],
  );
  const progress = useResult<ProgressToGradeLevel | null>(
    () => (learnerId ? getProgressToGradeLevel(learnerId) : new Promise<never>(() => {})),
    [learnerId],
  );

  // Quiet surface: nothing while loading and nothing on ANY error.
  if (events.status !== "success" || progress.status !== "success") return null;

  const subjects = Object.values(progress.data?.subjects ?? {});
  const decisions = (events.data ?? []).filter((e) => e.parentFacingSummary);

  // Nothing recorded yet for this learner — the surface stays out of the way.
  if (subjects.length === 0 && decisions.length === 0) return null;

  return (
    <section className="rounded-[18px] border border-default bg-card p-5 shadow-card">
      <div className="mb-1 flex items-center gap-2.5 font-heading text-[15px] font-bold text-ink">
        <Compass className="size-[17px] text-primary" aria-hidden />
        {t("title")}
      </div>
      <p className="mb-3 text-[12.5px] text-muted-faint">{t("note")}</p>

      {subjects.length > 0 && (
        <ul className="flex flex-col gap-2.5">
          {subjects.map((s) => (
            <SubjectRow key={s.subjectKey} subject={s} />
          ))}
        </ul>
      )}

      {decisions.length > 0 && (
        <div className={subjects.length > 0 ? "mt-4" : undefined}>
          <div className="mb-2 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
            {t("decisionsTitle")}
          </div>
          <ul className="flex flex-col gap-2">
            {decisions.map((e) => (
              <li
                key={e.id}
                className="rounded-[11px] border border-subtle bg-surface px-3.5 py-2.5"
              >
                <p className="text-[13px] leading-relaxed text-muted">{e.parentFacingSummary}</p>
                {e.createdAt && (
                  <span className="mt-0.5 block text-[11.5px] text-muted-faint">
                    {formatWhen(e.createdAt)}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
