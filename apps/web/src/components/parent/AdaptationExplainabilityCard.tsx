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
import Link from "next/link";
import { useTranslations } from "next-intl";
import { LevelLabel } from "@aivo/learner-ui";
import { useLevelCopy } from "@/lib/levels/useLevelCopy";
import { Compass, MessageCircleQuestion } from "lucide-react";
import { useResult } from "@/lib/api/useResult";
import {
  getProgressToGradeLevel,
  listAdaptationExplainability,
  type AdaptationExplainabilityEvent,
  type ProgressToGradeLevel,
  type SubjectProgress,
} from "@/lib/api/adaptive-learning";
import { getAdaptationExplanation, type AdaptationExplanation } from "@/lib/api/explanations";
import { RepresentationExplanationPanel } from "./RepresentationExplanationPanel";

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
  const levelCopy = useLevelCopy("parent");
  const label = SUBJECT_KEY[subject.subjectKey]
    ? t(SUBJECT_KEY[subject.subjectKey])
    : subject.subjectKey;
  const target = subject.gradeBand;
  const delivery = subject.deliveryLevel;
  const level = levelCopy({ deliveryBand: delivery, gradeBand: target });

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
          <LevelLabel
            label={level.label}
            caughtUp={subject.caughtUp ?? level.caughtUp}
            data-testid={`explainability-level-${subject.subjectKey}`}
          />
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

/**
 * The session adaptation receipt (design AIVO-TR-005, adult register): the
 * latest persisted decision rendered from the shared AdaptationExplanation
 * contract — the adult explanation with provenance, closed-library reason
 * codes, text-label confidence, evidence freshness, uncertainty, and the pins
 * to the exact persisted profile/curriculum/model revisions. Includes the
 * "this doesn't look right" pathway into the governed correction flow
 * (a review request, never a direct edit).
 */
function AdaptationReceipt({ learnerId, explanation }: { learnerId: string; explanation: AdaptationExplanation }) {
  const t = useTranslations("parent.adaptationExplainability");
  return (
    <div
      className="mt-4 rounded-[14px] border border-primary/25 bg-primary/[0.04] p-4"
      data-claim-decision-id={process.env.NODE_ENV !== "production" ? explanation.decisionId : undefined}
    >
      <div className="mb-1.5 text-[11px] font-extrabold uppercase tracking-wide text-primary-dark">
        {t("receiptTitle")}
      </div>
      <p className="text-[13.5px] leading-relaxed text-ink-2">{explanation.adultExplanation}</p>

      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {explanation.reasonCodes.map((code: string) => (
          <span key={code} className="rounded-full bg-violet-50 px-2.5 py-0.5 font-mono text-[10.5px] font-bold text-violet-800 ring-1 ring-violet-200">
            {code}
          </span>
        ))}
        <span className="rounded-full bg-[#ECFEFF] px-2.5 py-0.5 text-[11px] font-bold text-[#155E75] ring-1 ring-[#A5F3FC]">
          {t(`receiptConfidence_${explanation.confidence}`)}
        </span>
        <span className="rounded-full bg-[#FFFBEB] px-2.5 py-0.5 text-[11px] font-bold text-[#92400E] ring-1 ring-[#FDE68A]">
          {t(`receiptFreshness_${explanation.freshness}`)}
        </span>
      </div>

      {explanation.uncertainty && (
        <p className="mt-2 text-[12.5px] leading-relaxed text-muted">{explanation.uncertainty}</p>
      )}

      <p className="mt-2 text-[11.5px] text-muted-faint">
        {t("receiptPins", {
          profile: explanation.profileRevision ?? t("receiptPinUnknown"),
          model: explanation.modelVersion ?? t("receiptPinUnknown"),
          target: explanation.curriculumTarget ?? t("receiptPinUnknown"),
        })}
      </p>

      <Link
        href={`/parent/learners/${learnerId}/brain-profile`}
        className="mt-2.5 inline-flex min-h-[44px] items-center gap-1.5 text-[12.5px] font-extrabold text-primary hover:underline"
      >
        <MessageCircleQuestion className="size-4" aria-hidden />
        {t("receiptDispute")}
      </Link>
    </div>
  );
}

export function AdaptationExplainabilityCard({ learnerId }: { learnerId: string }) {
  const t = useTranslations("parent.adaptationExplainability");

  // Stay pending until the learner id resolves — never emit /learners//… .
  const events = useResult<AdaptationExplainabilityEvent[]>(
    () => listAdaptationExplainability(learnerId),
    [learnerId],
    { enabled: Boolean(learnerId), identity: learnerId },
  );
  const progress = useResult<ProgressToGradeLevel | null>(
    () => getProgressToGradeLevel(learnerId),
    [learnerId],
    { enabled: Boolean(learnerId), identity: learnerId },
  );

  // The latest session with a decision gets the contract-shaped receipt.
  const [receiptState, setReceiptState] = React.useState<{ key: string; receipt: AdaptationExplanation | null } | null>(null);
  const latestSessionId =
    events.status === "success"
      ? (events.data ?? []).find((e) => e.lessonSessionId)?.lessonSessionId ?? null
      : null;
  const receiptKey = JSON.stringify([learnerId, latestSessionId]);
  React.useEffect(() => {
    let alive = true;
    if (learnerId && latestSessionId) {
      void getAdaptationExplanation(learnerId, latestSessionId).then((r) => {
        if (!alive) return;
        setReceiptState({ key: receiptKey, receipt: r.status === "success" ? r.data ?? null : null });
      }).catch(() => { if (alive) setReceiptState({ key: receiptKey, receipt: null }); });
    }
    return () => {
      alive = false;
    };
  }, [learnerId, latestSessionId, receiptKey]);

  // Quiet surface: nothing while loading and nothing on ANY error.
  if (events.status !== "success" || progress.status !== "success") return null;

  const subjects = Object.values(progress.data?.subjects ?? {});
  const decisions = (events.data ?? []).filter((e) => e.parentFacingSummary);

  // Nothing recorded yet for this learner — the surface stays out of the way.
  if (subjects.length === 0 && decisions.length === 0 && !latestSessionId) return null;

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
      {latestSessionId && receiptState?.key === receiptKey ? <RepresentationExplanationPanel value={receiptState.receipt?.representations ?? null} /> : null}
    </section>
  );
}
