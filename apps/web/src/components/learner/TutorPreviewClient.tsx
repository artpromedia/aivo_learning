"use client";

/**
 * Tutor preview + locked-tutor screens — Aivo redesign W1 §7.4/§7.5.
 *
 * · Preview (unlocked): hero band, identity from the canonical registries,
 *   capability tiles derived from the tutor's shell definition (never
 *   invented), Start CTA → the tutor's lesson shell.
 * · Locked: the branded, non-manipulative ask-my-grown-up flow. The request
 *   goes through the REAL billing-svc upgrade-request API (idempotent,
 *   parent-notified); "sent" renders ONLY on server confirmation, failure is
 *   visible and retryable (W1 §11 lock machine — real, not simulated).
 */

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { getTutorShell } from "@aivo/lesson-shell";
import { TutorAvatar } from "@aivo/learner-ui";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import {
  ageBandFromGradeBand,
  learnerHomePresentation,
  SUPPORT_PROFILE_BY_LEVEL,
  type LearnerSupportLevel,
} from "@/components/home/contract";

function relativeDay(iso?: string): string {
  const at = iso ? Date.parse(iso) : Number.NaN;
  if (Number.isNaN(at)) return "";
  const days = Math.round((Date.now() - at) / 86_400_000);
  try {
    return new Intl.RelativeTimeFormat(undefined, { numeric: "auto" }).format(-days, "day");
  } catch {
    return new Date(at).toLocaleDateString();
  }
}

export function TutorPreviewClient({ learnerId, tutorId }: { learnerId: string; tutorId: string }) {
  const t = useTranslations("learner.stages");
  const tt = useTranslations("tutors");
  const tc = useTranslations("common");

  const learner = useResult(() => api.getLearner(learnerId), [learnerId]);
  const tutors = useResult(() => api.listTutorsForLearner(learnerId), [learnerId]);
  const runs = useResult(() => api.listLessonRuns(learnerId), [learnerId]);
  const [askState, setAskState] = React.useState<"idle" | "sending" | "sent" | "failed">("idle");

  const shell = getTutorShell(tutorId)!;
  const level: LearnerSupportLevel =
    learner.status === "success" && learner.data ? learner.data.functioningLevel : 1;
  const p = learnerHomePresentation(
    SUPPORT_PROFILE_BY_LEVEL[level],
    ageBandFromGradeBand(learner.status === "success" ? learner.data?.gradeBand : undefined),
  );

  if (tutors.status === "loading") {
    return (
      <main id="main" className="mx-auto max-w-[760px] px-6 py-8">
        <Loading label={tc("states.loading")} />
      </main>
    );
  }
  if (tutors.status === "error") {
    return (
      <main id="main" className="mx-auto max-w-[760px] px-6 py-8">
        <ErrorState onRetry={tutors.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />
      </main>
    );
  }

  const entry = (tutors.data ?? []).find((tut) => tut.id === tutorId);
  const locked = entry ? !entry.unlocked : false;
  const subjectLabel = entry ? tt(`subjects.${entry.subject}` as never) : shell.subject;

  async function askGrownup() {
    if (askState === "sending") return;
    setAskState("sending");
    const res = await api.requestParentUpgrade(learnerId, { tutorKey: tutorId });
    // Server-confirmed only: "sent" never renders optimistically.
    setAskState(res.status === "success" ? "sent" : "failed");
  }

  if (locked) {
    return (
      <main
        id="main"
        className="min-h-[60vh]"
        style={{ background: "var(--learner-warm-page, #FAF7F4)" }}
      >
        <div className="mx-auto flex max-w-[640px] flex-col gap-4 px-6 py-7">
          <div className="flex items-center gap-3.5">
            <Link
              href="/learner/stages"
              aria-label={t("previewBackAria")}
              className="grid size-12 shrink-0 place-items-center rounded-full bg-white text-lg"
              style={{ border: "1.5px solid var(--learner-warm-control-border, #E4DCD2)" }}
            >
              <span aria-hidden>←</span>
            </Link>
            <span className="text-[13px] font-extrabold uppercase tracking-[0.04em]" style={{ color: "var(--learner-warm-ink-faint, #8A8378)" }}>
              {shell.name} · {subjectLabel}
            </span>
          </div>

          <div
            className="flex flex-col items-center gap-3 bg-white px-6 py-[30px] text-center"
            style={{ borderRadius: p.vars.radius, border: "1px solid var(--learner-warm-card-border, #EFE8DF)" }}
          >
            <TutorAvatar
              name={shell.name}
              src={`/images/tutors/${tutorId}.png`}
              tintColor={shell.tint}
              size={96}
              locked
              lockBadgeLabel={t("badgeAskUnlock")}
            />
            {askState === "idle" && (
              <>
                <h1 className="font-heading text-2xl font-semibold" style={{ color: "var(--learner-warm-ink, #1F1B16)" }}>
                  {t("lockedNotInPlan", { name: shell.name })}
                </h1>
                <p className="max-w-[400px] text-[15px] font-semibold leading-relaxed" style={{ color: "var(--learner-warm-ink-soft, #6B6459)" }}>
                  {t("lockedExpansion", { name: shell.name, subject: subjectLabel })}
                </p>
                <div className="mt-1 flex flex-wrap justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={askGrownup}
                    className="inline-flex min-h-[52px] items-center rounded-pill px-6 font-heading text-[16.5px] font-semibold text-white hover:bg-[var(--brand-700,#6D28D9)]"
                    style={{ background: "var(--aivo-primary, #7C3AED)" }}
                  >
                    {t("askGrownupCta")}
                  </button>
                  <Link
                    href="/learner/stages"
                    className="inline-flex min-h-12 items-center rounded-pill bg-white px-5 text-[14px] font-extrabold"
                    style={{ border: "1.5px solid var(--learner-warm-control-border, #E4DCD2)", color: "var(--learner-warm-ink-soft, #6B6459)" }}
                  >
                    {t("backToTutors")}
                  </Link>
                </div>
              </>
            )}
            {askState === "sending" && (
              <>
                <h1 className="font-heading text-2xl font-semibold" style={{ color: "var(--learner-warm-ink, #1F1B16)" }} role="status">
                  {t("lockSending")}
                </h1>
                <span
                  aria-hidden
                  className="h-3 w-[180px] animate-pulse rounded-pill"
                  style={{ background: "var(--learner-warm-stage-idle, #E7DFD4)" }}
                />
              </>
            )}
            {askState === "sent" && (
              <>
                <h1 className="font-heading text-2xl font-semibold" style={{ color: "var(--session-saved-fg, #047857)" }} role="status">
                  {t("lockSentTitle")} <span aria-hidden>✓</span>
                </h1>
                <p className="max-w-[400px] text-[15px] font-semibold leading-relaxed" style={{ color: "var(--learner-warm-ink-soft, #6B6459)" }}>
                  {t("lockSentBody", { name: shell.name })}
                </p>
                <div className="mt-1 flex flex-wrap justify-center gap-2.5">
                  <Link
                    href="/learner/stages"
                    className="inline-flex min-h-[52px] items-center rounded-pill px-6 text-[15px] font-extrabold text-white"
                    style={{ background: "var(--aivo-primary, #7C3AED)" }}
                  >
                    {t("keepExploring")}
                  </Link>
                  <Link
                    href="/learner"
                    className="inline-flex min-h-12 items-center rounded-pill bg-white px-5 text-[14px] font-extrabold"
                    style={{ border: "1.5px solid var(--learner-warm-control-border, #E4DCD2)", color: "var(--learner-warm-ink-soft, #6B6459)" }}
                  >
                    {t("back")}
                  </Link>
                </div>
              </>
            )}
            {askState === "failed" && (
              <>
                <h1 className="font-heading text-2xl font-semibold" style={{ color: "var(--session-saving-fg, #8A5A00)" }} role="status">
                  {t("lockFailedTitle")}
                </h1>
                <p className="max-w-[400px] text-[15px] font-semibold leading-relaxed" style={{ color: "var(--learner-warm-ink-soft, #6B6459)" }}>
                  {t("lockFailedBody")}
                </p>
                <div className="mt-1 flex flex-wrap justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={askGrownup}
                    className="inline-flex min-h-[52px] items-center rounded-pill px-6 text-[15px] font-extrabold text-white"
                    style={{ background: "var(--aivo-primary, #7C3AED)" }}
                  >
                    {tc("actions.tryAgain")}
                  </button>
                  <Link
                    href="/learner/stages"
                    className="inline-flex min-h-12 items-center rounded-pill bg-white px-5 text-[14px] font-extrabold"
                    style={{ border: "1.5px solid var(--learner-warm-control-border, #E4DCD2)", color: "var(--learner-warm-ink-soft, #6B6459)" }}
                  >
                    {t("backToTutors")}
                  </Link>
                </div>
              </>
            )}
          </div>
        </div>
      </main>
    );
  }

  // Real recency meta — only when a run with this tutor actually exists.
  const lastVisit =
    runs.status === "success"
      ? (runs.data ?? [])
          .filter((r) => r.tutorId === tutorId && (r.startedAt || r.completedAt))
          .sort((a, b) => Date.parse(b.completedAt ?? b.startedAt ?? "") - Date.parse(a.completedAt ?? a.startedAt ?? ""))[0]
      : undefined;
  const recommended =
    runs.status === "success" && (runs.data ?? []).some((r) => r.tutorId === tutorId && r.status === "ready");

  return (
    <main
      id="main"
      className="min-h-[60vh]"
      style={{ background: "var(--learner-warm-page, #FAF7F4)" }}
    >
      <div className="mx-auto flex max-w-[760px] flex-col gap-4 px-6 py-7">
        <div className="flex items-center gap-3.5">
          <Link
            href="/learner/stages"
            aria-label={t("previewBackAria")}
            className="grid size-12 shrink-0 place-items-center rounded-full bg-white text-lg"
            style={{ border: "1.5px solid var(--learner-warm-control-border, #E4DCD2)" }}
          >
            <span aria-hidden>←</span>
          </Link>
          <span className="text-[13px] font-extrabold uppercase tracking-[0.06em]" style={{ color: "var(--learner-warm-ink-faint, #8A8378)" }}>
            {t("previewKicker")}
          </span>
        </div>

        <div
          className="overflow-hidden bg-white"
          style={{ borderRadius: p.vars.radius, border: "1px solid var(--learner-warm-card-border, #EFE8DF)" }}
        >
          {/* Hero band */}
          <div
            className="flex flex-col items-start gap-3 p-[26px]"
            style={{ background: `linear-gradient(140deg, ${shell.tint}, var(--brand-wash, #F3EEFE) 60%, #FFFFFF)` }}
          >
            <TutorAvatar name={shell.name} src={`/images/tutors/${tutorId}.png`} tintColor={shell.tint} size={110} />
            <h1 className="font-heading text-[32px] font-semibold" style={{ color: "var(--learner-warm-ink, #1F1B16)" }}>
              {shell.name}
            </h1>
            <span
              className="rounded-pill px-3 py-1 text-xs font-extrabold uppercase"
              style={{ color: "var(--brand-800, #5B21B6)", background: "var(--brand-wash, #F3EEFE)" }}
            >
              {subjectLabel}
            </span>
            <p className="text-[16.5px] font-bold" style={{ color: "#5B4B8A" }}>
              “{shell.promise}”
            </p>
            {(recommended || lastVisit) && (
              <p className="text-[13px] font-semibold" style={{ color: "var(--learner-warm-ink-soft, #6B6459)" }} data-visual-mask>
                {[
                  recommended ? t("metaRecommended") : null,
                  lastVisit ? t("metaRecent", { name: shell.name, when: relativeDay(lastVisit.completedAt ?? lastVisit.startedAt) }) : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            )}
          </div>

          {/* Body */}
          <div className="flex flex-col gap-3.5 px-[26px] pb-[26px] pt-5">
            <h2 className="font-heading text-lg font-semibold" style={{ color: "var(--learner-warm-ink, #1F1B16)" }}>
              {t("whatTogether")}
            </h2>
            <div className="grid gap-2.5" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))" }}>
              {/* Capability tiles from the canonical shell definition. */}
              <CapabilityTile emoji={shell.emoji} title={shell.shellName ?? shell.shell} body={shell.purpose} />
              <CapabilityTile emoji="✏️" title={t("capScratchTitle")} body={t("capScratchBody")} />
              <CapabilityTile emoji="💡" title={t("capAnotherTitle")} body={t("capAnotherBody")} />
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-2.5">
              <Link
                href={`/learner/stage/${tutorId}`}
                className="inline-flex min-h-14 items-center rounded-pill px-[26px] font-heading text-lg font-semibold text-white transition-transform active:scale-[0.98]"
                style={{
                  background: "linear-gradient(135deg, var(--aivo-primary, #7C3AED), var(--brand-700, #6D28D9))",
                  boxShadow: "0 8px 20px rgba(91,33,182,0.35)",
                }}
              >
                {t("startWith", { name: shell.name })}
              </Link>
              <button
                type="button"
                onClick={() => {
                  try {
                    window.speechSynthesis?.speak(
                      new SpeechSynthesisUtterance(`${shell.name}. ${shell.promise} ${shell.purpose}`),
                    );
                  } catch {
                    /* silence stays silent */
                  }
                }}
                className="inline-flex min-h-12 items-center gap-1.5 rounded-pill bg-white px-4 text-[14px] font-extrabold"
                style={{ border: "1.5px solid var(--learner-warm-control-border, #E4DCD2)", color: "var(--learner-warm-ink-soft, #6B6459)" }}
              >
                <span aria-hidden>🔊</span> {t("hearAbout", { name: shell.name })}
              </button>
            </div>
            <p className="text-[12.5px] font-semibold" style={{ color: "var(--learner-warm-ink-faint, #8A8378)" }}>
              {t("picksUp")}
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}

function CapabilityTile({ emoji, title, body }: { emoji: string; title: string; body: string }) {
  return (
    <div
      className="flex flex-col gap-1 rounded-2xl px-3.5 py-3"
      style={{
        background: "var(--learner-warm-soft-bg, #FAF7F2)",
        border: "1px solid var(--learner-warm-soft-border, #F0E9DF)",
      }}
    >
      <span aria-hidden className="text-xl">{emoji}</span>
      <span className="text-[13.5px] font-extrabold" style={{ color: "var(--learner-warm-ink, #1F1B16)" }}>
        {title}
      </span>
      <span className="text-xs font-semibold" style={{ color: "var(--learner-warm-ink-soft, #6B6459)" }}>
        {body}
      </span>
    </div>
  );
}
