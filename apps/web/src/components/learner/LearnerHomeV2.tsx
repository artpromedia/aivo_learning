"use client";

/**
 * Learner home — Aivo redesign W1 (design_handoff_aivo_redesign, "W1 Learner
 * Home & Tutor Discovery"). Composition, copy, spacing, and register/profile
 * behavior follow the W1 prototype exactly (docs/design-implementation/specs/
 * w1-spec.md); presentation deltas come from the shared contract
 * (learnerHomePresentation) so web and native cannot drift.
 *
 * Every module reads REAL learner state (no fabricated values — audited by
 * the no-fabrication gates):
 *   · mission card    ← resolveLearnerMission(listLessonRuns); deep-links the
 *     EXACT run's tutor shell (/learner/stage/:tutorId — the runtime resumes
 *     the saved step server-side). No generic-catalog "Continue".
 *   · stage meter     ← renders ONLY when the wire carries the run's saved
 *     stage (it does not yet — backend-dependency ledger row; omitted, never
 *     invented).
 *   · homework card   ← listHomework, only when open work exists.
 *   · "Made for you"  ← real READY runs beyond the mission; the "why" line is
 *     the tutor's identity promise, never an invented learner claim
 *     (recommender reason codes are a ledger dependency).
 *   · journey strip   ← real run trail (✓ done · now · up next) + real stars.
 *
 * NO adult metrics anywhere on this page: no mastery %, no probabilities,
 * no deltas (acceptance probes the DOM for "%" signs).
 */

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { CONTRAST_AA_NORMAL, contrastRatio, TUTOR_THEMES } from "@aivo/brand";
import { getTutorShell } from "@aivo/lesson-shell";
import { AacQuickBar, SessionChip, StateBanner, TutorAvatar } from "@aivo/learner-ui";
import type { HomeworkAssignment, LessonRun } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { useMediaFlag } from "@/hooks/useMediaFlag";
import { HolidayTodayCard } from "@/components/learner/HolidayTodayCard";
import { cn } from "@/lib/cn";
import { openHelp } from "@/lib/help";
import { ErrorState } from "@/components/states/ErrorState";
import { HomeSkeleton } from "@/components/home";
import {
  ageBandFromGradeBand,
  isOpenHomework,
  learnerHomeDensity,
  learnerHomePresentation,
  resolveLearnerMission,
  SUPPORT_PROFILE_BY_LEVEL,
  trackHomeEvent,
  type LearnerHomePresentation,
  type LearnerSupportLevel,
} from "@/components/home/contract";

/** Canonical tutor display name from the registry (never a hand-written map). */
const tutorName = (tutorId: string) => getTutorShell(tutorId)?.name ?? tutorId;
const tutorAvatarSrc = (tutorId: string) => `/images/tutors/${tutorId}.png`;
const tutorTint = (tutorId: string) => getTutorShell(tutorId)?.tint ?? "var(--brand-wash, #F3EEFE)";
const tutorColor = (tutorId: string) => getTutorShell(tutorId)?.color ?? "var(--aivo-primary, #7C3AED)";
/**
 * Tutor-accented SMALL TEXT ink: most raw tutor hues fail WCAG AA on light
 * surfaces (Sage's #10B981 on white is 2.5:1), so text keeps the raw hue only
 * when it already passes and otherwise uses the brand's contrast-guarded
 * per-tutor accentInk — the same rule the lesson shell's tutorInk applies.
 */
const tutorTextInk = (tutorId: string): string => {
  const shell = getTutorShell(tutorId);
  if (!shell) return "var(--aivo-primary, #7C3AED)";
  if ((contrastRatio(shell.color, "#FFFFFF") ?? 0) >= CONTRAST_AA_NORMAL) return shell.color;
  return (TUTOR_THEMES as Record<string, { accentInk: string } | undefined>)[shell.slug]?.accentInk ?? "#1F1B16";
};

/** W1 §7.1.5 — deterministic identity-flavored action verb per tutor. */
function recVerbKey(tutorId: string): "recRead" | "recExplore" | "recPlan" | "recStart" {
  if (tutorId === "sage") return "recRead";
  if (tutorId === "spark") return "recExplore";
  if (tutorId === "compass") return "recPlan";
  return "recStart";
}

/** Real connectivity state for the offline banner + rec gating (W1 §7.1). */
function useOnline(): boolean {
  const [online, setOnline] = React.useState(true);
  React.useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  return online;
}

/** 48px round read-aloud button (W1 §7.1.2). */
function ReadAloudButton({ label, text, size = 48 }: { label: string; text: string; size?: number }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={() => {
        try {
          window.speechSynthesis?.speak(new SpeechSynthesisUtterance(text));
        } catch {
          // Speech synthesis unavailable — the button is still honest: it
          // does nothing louder than silence and never fakes audio state.
        }
      }}
      className="grid shrink-0 place-items-center rounded-full bg-white"
      style={{
        width: size,
        height: size,
        border: "1.5px solid var(--learner-warm-control-border, #E4DCD2)",
        fontSize: size >= 64 ? 26 : 19,
      }}
    >
      <span aria-hidden>🔊</span>
    </button>
  );
}

export function LearnerHomeV2({ userId, name, holidayPlans = false }: { userId: string; name: string; holidayPlans?: boolean }) {
  const t = useTranslations("learner.home");
  const th = useTranslations("home.common");
  const tt = useTranslations("tutors");

  const learner = useResult(() => api.getLearner(userId), [userId]);
  const runs = useResult(() => api.listLessonRuns(userId), [userId]);
  const homework = useResult(() => api.listHomework(userId), [userId]);
  const rewards = useResult(() => api.getLearnerRewards(userId), [userId]);
  const narrow = useMediaFlag("(max-width: 699px)", false);
  const online = useOnline();
  const router = useRouter();

  React.useEffect(() => {
    trackHomeEvent({ event: "home.viewed", role: "learner", platform: "web" });
  }, []);

  const isLoading = runs.status === "loading" || learner.status === "loading";
  const isError = !isLoading && runs.status === "error";
  const isReady = !isLoading && !isError;

  const level: LearnerSupportLevel =
    learner.status === "success" && learner.data ? learner.data.functioningLevel : 1;
  const profile = SUPPORT_PROFILE_BY_LEVEL[level];
  const ageBand = ageBandFromGradeBand(
    learner.status === "success" ? learner.data?.gradeBand : undefined,
  );
  const p = learnerHomePresentation(profile, ageBand, { narrow });
  const density = learnerHomeDensity(level);
  // The bigger of the density hit floor and the register CTA height wins.
  const ctaMinHeight = Math.max(density.hitTarget, p.vars.ctaHeight);

  const lessonRuns = isReady ? (runs.data ?? []) : [];
  const mission = resolveLearnerMission(lessonRuns);
  const missionRun = mission.kind === "continue" || mission.kind === "start" ? mission.run : undefined;

  const openHw: HomeworkAssignment[] =
    homework.status === "success"
      ? (homework.data ?? []).filter((h) => isOpenHomework(h.status))
      : [];

  const recRuns = lessonRuns
    .filter((r) => r.status === "ready" && r !== missionRun)
    .slice(0, p.recCount);

  const greeting = t(
    p.greeting === "hi"
      ? "greetingHi"
      : p.greeting === "welcomeBack"
        ? "greetingBack"
        : p.greetingExclaim
          ? "greetingMorningExcited"
          : "greetingMorning",
    { name },
  );
  const sub = !online
    ? t("subOffline")
    : mission.kind === "chooseTutor" || mission.kind === "start"
      ? t("subEmpty")
      : ageBand === "g912"
        ? t("subBack")
        : t("subDefault");

  const avatarUrl = learner.status === "success" ? learner.data?.avatarUrl : undefined;

  if (isReady && p.bespokePreSymbolic) {
    return (
      <PreSymbolicHome
        name={name}
        avatarUrl={avatarUrl}
        missionRun={missionRun}
        trail={buildTrail(lessonRuns)}
        onBreak={() => router.push("/learner/calm")}
      />
    );
  }

  return (
    <main
      id="main"
      className="min-h-[60vh]"
      style={{ background: "var(--learner-warm-page, #FAF7F4)" }}
    >
      {!online && (
        <div className="mx-auto max-w-[920px]" style={{ padding: `14px ${narrow ? 16 : 26}px 0` }}>
          <StateBanner variant="offline" icon="📴">
            {t("offlineBanner")}
          </StateBanner>
        </div>
      )}

      <div
        className="mx-auto flex max-w-[920px] flex-col"
        style={{ padding: `${narrow ? 16 : 26}px ${narrow ? 16 : 26}px 90px`, gap: p.vars.gap }}
      >
        {/* Greeting row (W1 §7.1.2) */}
        <div className="flex items-center gap-4">
          <span
            aria-hidden
            className="shrink-0 rounded-full bg-cover bg-center"
            style={{
              width: p.vars.avatar,
              height: p.vars.avatar,
              border: "2.5px solid #FFFFFF",
              boxShadow: "0 2px 8px rgba(31,27,22,0.12)",
              background: avatarUrl
                ? `var(--brand-wash, #F3EEFE) url(${avatarUrl}) center/cover`
                : "var(--brand-wash, #F3EEFE)",
            }}
          />
          <div className="min-w-0 flex-1">
            <h1
              className="font-heading font-semibold"
              style={{ fontSize: p.vars.h1, color: "var(--learner-warm-ink, #1F1B16)" }}
            >
              {greeting}
            </h1>
            <p
              className="mt-0.5 font-semibold"
              style={{ fontSize: p.vars.sub, color: "var(--learner-warm-ink-soft, #6B6459)" }}
            >
              {sub}
            </p>
          </div>
          <ReadAloudButton label={t("readAloud")} text={`${greeting}. ${sub}`} />
        </div>

        {/* Syllabus-sync S5: today's holiday-plan card — renders only while
            the server says a parent-approved plan is ACTIVE with items for
            today; otherwise the home stays exactly as it was. */}
        {holidayPlans && <HolidayTodayCard learnerId={userId} />}

        {isLoading ? (
          <HomeSkeleton label={th("loadingHome")} />
        ) : isError ? (
          <ErrorState
            title={t("errorTitle")}
            body={t("errorBody")}
            retryLabel={t("errorRetry")}
            helpLabel={t("errorHelp")}
            onRetry={runs.reload}
          />
        ) : (
          <>
            <MissionCard
              mission={mission}
              presentation={p}
              ctaMinHeight={ctaMinHeight}
              narrow={narrow}
            />

            {/* Homework card — ONLY when real open homework exists (W1 §7.1.4). */}
            {density.showSecondary && openHw.length > 0 && (
              <HomeworkCard assignments={openHw} presentation={p} />
            )}

            {/* Made for you — real READY runs; hidden offline (W1 §7.1.5). */}
            {p.recCount > 0 && online && recRuns.length > 0 && (
              <section aria-label={t(profile === "low_verbal" ? "forYou" : "madeForYou")}>
                <h3
                  className="mb-2.5 font-heading font-semibold"
                  style={{ fontSize: p.vars.h3, color: "var(--learner-warm-ink, #1F1B16)" }}
                >
                  {t(profile === "low_verbal" ? "forYou" : "madeForYou")}
                </h3>
                <div
                  className="grid gap-3"
                  style={{
                    gridTemplateColumns: narrow ? "1fr" : `repeat(${Math.max(recRuns.length, 2)}, 1fr)`,
                  }}
                >
                  {recRuns.map((run) => (
                    <Link
                      key={run.id}
                      href={`/learner/stages/${run.tutorId}`}
                      className="flex items-start gap-3 bg-white p-3.5 shadow-[0_2px_8px_rgba(31,27,22,0.05)] transition-shadow hover:shadow-[0_8px_22px_rgba(31,27,22,0.10)]"
                      style={{
                        borderRadius: p.vars.radius,
                        border: "1px solid var(--learner-warm-card-border, #EFE8DF)",
                      }}
                    >
                      <TutorAvatar
                        name={tutorName(run.tutorId)}
                        src={tutorAvatarSrc(run.tutorId)}
                        tintColor={tutorTint(run.tutorId)}
                        size={52}
                      />
                      <span className="min-w-0">
                        <span className="block text-[14.5px] font-extrabold" style={{ color: "var(--learner-warm-ink, #1F1B16)" }}>
                          {run.title}
                        </span>
                        <span className="block text-[12.5px] font-semibold" style={{ color: "var(--learner-warm-ink-soft, #6B6459)" }}>
                          {getTutorShell(run.tutorId)?.promise ?? tt(`subjects.${run.subject}` as never)}
                        </span>
                        <span className="mt-0.5 block text-[12.5px] font-extrabold" style={{ color: tutorTextInk(run.tutorId) }}>
                          {t(recVerbKey(run.tutorId))} <span aria-hidden>→</span>
                        </span>
                      </span>
                    </Link>
                  ))}
                </div>
              </section>
            )}

            {/* Journey strip — Standard only, real trail (W1 §7.1.6). */}
            {p.showJourney && (
              <JourneyStrip
                trail={buildTrail(lessonRuns)}
                stars={rewards.status === "success" && rewards.data && rewards.data.stars > 0 ? rewards.data.stars : null}
                presentation={p}
              />
            )}
          </>
        )}
      </div>

      {/* AAC quick words — Non-Verbal home (W1 §7.1.7). */}
      {isReady && p.showAacStrip && (
        <div className="sticky bottom-3 mx-auto max-w-[920px] px-4">
          <AacQuickBar
            ariaLabel={t("aacAria")}
            items={[
              { id: "yes", emoji: "✅", label: t("aacYes"), onPress: () => speak(t("aacYes")) },
              { id: "no", emoji: "❌", label: t("aacNo"), onPress: () => speak(t("aacNo")) },
              { id: "help", emoji: "🖐️", label: t("aacHelp"), onPress: () => openHelp() },
              { id: "break", emoji: "🫧", label: t("aacBreak"), onPress: () => router.push("/learner/calm") },
            ]}
          />
        </div>
      )}
    </main>
  );
}

function speak(text: string): void {
  try {
    window.speechSynthesis?.speak(new SpeechSynthesisUtterance(text));
  } catch {
    // no-op — never fake audio
  }
}

/* ------------------------------------------------------------------ */
/* Mission card (W1 §7.1.3)                                            */
/* ------------------------------------------------------------------ */

function MissionCard({
  mission,
  presentation: p,
  ctaMinHeight,
  narrow,
}: {
  mission: ReturnType<typeof resolveLearnerMission<LessonRun>>;
  presentation: LearnerHomePresentation;
  ctaMinHeight: number;
  narrow: boolean;
}) {
  const t = useTranslations("learner.home");
  const run = mission.kind === "continue" || mission.kind === "start" ? mission.run : undefined;
  const resume = mission.kind === "continue";
  const accent = run ? tutorColor(run.tutorId) : "var(--aivo-primary, #7C3AED)";
  const accentInk = run ? tutorTextInk(run.tutorId) : "var(--aivo-primary, #7C3AED)";

  const ctaLabel = !run
    ? t("mission.pickTutorCta")
    : p.profile === "non_verbal"
      ? t("ctaGo")
      : resume
        ? p.ageBand === "g912"
          ? t("ctaResume")
          : t("ctaContinue", { tutor: tutorName(run.tutorId) })
        : p.ageBand === "g912"
          ? t("ctaStartUnit")
          : t("ctaStart", { tutor: tutorName(run.tutorId) });

  return (
    <section
      aria-label={t("missionAria")}
      className="relative overflow-hidden bg-white"
      style={{
        borderRadius: p.vars.radius,
        border: "1px solid var(--learner-warm-card-border, #EFE8DF)",
        boxShadow: "0 10px 28px rgba(124,58,237,0.10)",
        padding: narrow ? 16 : 22,
      }}
    >
      <span
        aria-hidden
        className="absolute inset-x-0 top-0 h-1.5 opacity-90"
        style={{ background: `linear-gradient(90deg, var(--aivo-primary, #7C3AED), ${accent})` }}
      />
      <div className="flex items-start gap-4">
        {run && (
          <TutorAvatar
            name={tutorName(run.tutorId)}
            src={tutorAvatarSrc(run.tutorId)}
            tintColor={tutorTint(run.tutorId)}
            size={p.vars.tutorAvatar}
          />
        )}
        <div className="min-w-0 flex-1">
          <div
            className="text-[12.5px] font-extrabold uppercase tracking-[0.06em]"
            style={{ color: accentInk }}
          >
            {t(resume ? "missionKickerResume" : "missionKickerNew")}
          </div>
          <h2
            className="my-1 font-heading font-semibold leading-tight"
            style={{ fontSize: p.vars.h2, color: "var(--learner-warm-ink, #1F1B16)" }}
          >
            {run ? run.title : t("mission.pickTutor")}
          </h2>
          {!run && (
            <p className="mb-1 text-[15px]" style={{ color: "var(--learner-warm-ink-soft, #6B6459)" }}>
              {t("mission.pickTutorBody")}
            </p>
          )}
          {resume && (
            <SessionChip state="saved" label={`✓ ${t("savedChip")}`} />
          )}
          {/* Stage meter (W1 §7.1.3): the wire does not carry the run's saved
              stage yet, so no meter renders — a fabricated "stage 4 of 6"
              would be a hard failure. Ledger: expose stage on LessonRun. */}
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Link
              href={run ? `/learner/stage/${run.tutorId}` : "/learner/stages"}
              style={{
                minHeight: ctaMinHeight,
                fontSize: p.vars.ctaFont,
                background: "linear-gradient(135deg, var(--aivo-primary, #7C3AED), var(--brand-700, #6D28D9))",
                boxShadow: "0 8px 20px rgba(91,33,182,0.35)",
              }}
              className="inline-flex items-center gap-2.5 rounded-pill px-[26px] font-heading font-semibold text-white transition-transform active:scale-[0.98]"
            >
              <span aria-hidden>{resume ? "▶" : "✦"}</span> {ctaLabel}
            </Link>
            <Link
              href="/learner/stages"
              className="inline-flex min-h-12 items-center rounded-pill bg-white px-[18px] text-[14.5px] font-extrabold hover:bg-[#F8F5FF]"
              style={{
                border: "1.5px solid var(--learner-warm-control-border, #E4DCD2)",
                color: "#5B4B8A",
              }}
            >
              {t("chooseDifferent")}
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Homework card (W1 §7.1.4) — real open assignments only              */
/* ------------------------------------------------------------------ */

function HomeworkCard({
  assignments,
  presentation: p,
}: {
  assignments: HomeworkAssignment[];
  presentation: LearnerHomePresentation;
}) {
  const t = useTranslations("learner.home");
  const tt = useTranslations("tutors");
  const latest = [...assignments].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))[0];
  const when = relativeDay(latest.createdAt);

  return (
    <section
      aria-label={t("hwAria")}
      className="flex flex-wrap items-center gap-4 bg-white px-[18px] py-4"
      style={{ borderRadius: p.vars.radius, border: "1.5px solid #BAE6FD" }}
    >
      <span
        aria-hidden
        className="grid size-11 shrink-0 place-items-center rounded-[14px] text-xl"
        style={{ background: "#E0F2FE" }}
      >
        📝
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15.5px] font-extrabold" style={{ color: "var(--learner-warm-ink, #1F1B16)" }}>
          {t("hwOpen", { count: assignments.length })}
        </span>
        <span
          className="block text-[13px] font-semibold"
          style={{ color: "var(--learner-warm-ink-soft, #6B6459)" }}
          data-visual-mask
        >
          {t("hwMeta", { subject: tt(`subjects.${latest.subject}` as never), when })}
        </span>
      </span>
      <span className="flex flex-wrap gap-2.5">
        <Link
          href={`/learner/homework/${latest.id}`}
          className="inline-flex min-h-12 items-center rounded-pill px-5 text-[14px] font-extrabold text-white hover:bg-[#0E7490]"
          style={{ background: "#0891B2" }}
        >
          {t("hwKeepGoing")}
        </Link>
        <Link
          href="/learner/homework"
          className="inline-flex min-h-12 items-center rounded-pill px-5 text-[14px] font-extrabold"
          style={{ border: "1.5px solid #BAE6FD", background: "#F0F9FF", color: "#0E7490" }}
        >
          {t("hwNewHelp")}
        </Link>
      </span>
    </section>
  );
}

/** Localized relative day for real timestamps ("yesterday"). */
function relativeDay(iso: string): string {
  const at = Date.parse(iso);
  if (Number.isNaN(at)) return "";
  const days = Math.round((Date.now() - at) / 86_400_000);
  try {
    const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
    return rtf.format(-days, "day");
  } catch {
    return new Date(at).toLocaleDateString();
  }
}

/* ------------------------------------------------------------------ */
/* Journey strip (W1 §7.1.6) — real trail + real stars                 */
/* ------------------------------------------------------------------ */

type TrailMarker = "done" | "current" | "upcoming";

function JourneyStrip({
  trail,
  stars,
  presentation: p,
}: {
  trail: { run: LessonRun; marker: TrailMarker }[];
  stars: number | null;
  presentation: LearnerHomePresentation;
}) {
  const t = useTranslations("learner.home");
  if (trail.length === 0 && stars === null) return null;
  const hs = p.ageBand === "g912";

  return (
    <section
      aria-label={t("journeyAria")}
      style={{
        background: "var(--learner-warm-journey-bg, #F6F1EA)",
        border: "1px solid var(--learner-warm-journey-border, #EDE4D8)",
        borderRadius: p.vars.radius,
        padding: "16px 18px",
      }}
    >
      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className="font-heading font-semibold" style={{ fontSize: p.vars.h3, color: "var(--learner-warm-ink, #1F1B16)" }}>
          {t(hs ? "journeyTitleHs" : "journeyTitle")}
        </h3>
        {stars !== null && (
          <span
            className="inline-flex items-center gap-1.5 rounded-pill bg-white px-3 py-1 text-[13px] font-extrabold"
            style={{ border: "1px solid #F1E4C8", color: "#946300" }}
          >
            <span aria-hidden>⭐</span> {t(hs ? "pts" : "stars", { count: stars })}
          </span>
        )}
      </div>
      {trail.length > 0 && (
        <ol className="flex gap-2.5 overflow-x-auto pb-1">
          {trail.map(({ run, marker }) => (
            <li
              key={run.id}
              className="w-[132px] flex-none rounded-[14px] px-3 py-2.5"
              style={
                marker === "current"
                  ? { background: "#FFFFFF", border: "2px solid var(--aivo-primary, #7C3AED)" }
                  : marker === "done"
                    ? { background: "#FFFFFF", border: "1px solid var(--learner-warm-stage-idle, #E7DFD4)" }
                    : { border: "1.5px dashed var(--learner-warm-dashed-idle, #DDD2C4)", color: "var(--learner-warm-ink-soft, #6B6459)" }
              }
            >
              <span aria-hidden className="text-[15px]">
                {marker === "done" ? "✅" : marker === "current" ? "🔵" : "⚪"}
              </span>
              <span className="block truncate text-[11.5px] font-bold" style={{ color: "var(--learner-warm-ink, #1F1B16)" }}>
                {run.title}
              </span>
              <span className="block text-[10.5px] font-bold opacity-75">
                {t(marker === "done" ? "tagDone" : marker === "current" ? "tagNow" : "tagUpNext")}
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

/**
 * Completed → current (in_progress, else first ready) → remaining ready.
 * Capped at 5 with the current step kept in view (W1 journey shows 5 nodes).
 */
function buildTrail(runs: LessonRun[]): { run: LessonRun; marker: TrailMarker }[] {
  const completed = runs.filter((r) => r.status === "completed");
  const ready = runs.filter((r) => r.status === "ready");
  const current = runs.find((r) => r.status === "in_progress") ?? ready[0];
  const upcoming = ready.filter((r) => r !== current);

  const ordered: { run: LessonRun; marker: TrailMarker }[] = [
    ...completed.map((run) => ({ run, marker: "done" as const })),
    ...(current ? [{ run: current, marker: "current" as const }] : []),
    ...upcoming.map((run) => ({ run, marker: "upcoming" as const })),
  ];
  if (ordered.length <= 5) return ordered;
  const currentIndex = ordered.findIndex((step) => step.marker === "current");
  const start =
    currentIndex === -1
      ? ordered.length - 5
      : Math.max(0, Math.min(currentIndex - 1, ordered.length - 5));
  return ordered.slice(start, start + 5);
}

/* ------------------------------------------------------------------ */
/* Pre-Symbolic home (W1 §7.2) — bespoke, motion budget 0              */
/* ------------------------------------------------------------------ */

function PreSymbolicHome({
  name,
  avatarUrl,
  missionRun,
  trail,
  onBreak,
}: {
  name: string;
  avatarUrl?: string;
  missionRun?: LessonRun;
  trail: { run: LessonRun; marker: TrailMarker }[];
  onBreak: () => void;
}) {
  const t = useTranslations("learner.home");
  const greeting = t("greetingHi", { name });

  // Today strip: last done → now → next, from the REAL trail.
  const done = trail.filter((s) => s.marker === "done").slice(-1)[0];
  const now = trail.find((s) => s.marker === "current");
  const then = trail.find((s) => s.marker === "upcoming");
  const tiles = [
    done && { emoji: getTutorShell(done.run.tutorId)?.emoji ?? "✅", tag: t("presymDone"), style: "done" as const },
    now && { emoji: getTutorShell(now.run.tutorId)?.emoji ?? "🔵", tag: t("presymNow"), style: "now" as const },
    then && { emoji: getTutorShell(then.run.tutorId)?.emoji ?? "⚪", tag: t("presymThen"), style: "then" as const },
  ].filter(Boolean) as { emoji: string; tag: string; style: "done" | "now" | "then" }[];

  return (
    <main
      id="main"
      className="flex min-h-[85vh] flex-col gap-5 p-[26px]"
      style={{ background: "var(--learner-warm-page, #FAF7F4)" }}
    >
      <div className="flex items-center gap-4">
        <span
          aria-hidden
          className="size-16 shrink-0 rounded-full bg-cover bg-center"
          style={{
            border: "3px solid #FFFFFF",
            boxShadow: "0 2px 10px rgba(31,27,22,0.14)",
            background: avatarUrl
              ? `var(--brand-wash, #F3EEFE) url(${avatarUrl}) center/cover`
              : "var(--brand-wash, #F3EEFE)",
          }}
        />
        <h1 className="flex-1 font-heading text-[30px] font-semibold" style={{ color: "var(--learner-warm-ink, #1F1B16)" }}>
          {greeting}
        </h1>
        <ReadAloudButton label={t("presymHear")} text={greeting} size={64} />
      </div>

      {tiles.length > 0 && (
        <div
          aria-label={t("presymToday")}
          className="flex items-center gap-3 rounded-[24px] bg-white px-4 py-3.5"
          style={{ border: "1px solid var(--learner-warm-card-border, #EFE8DF)" }}
        >
          {tiles.map((tile, i) => (
            <React.Fragment key={i}>
              {i > 0 && (
                <span aria-hidden className="text-[26px]" style={{ color: "#B9AFA2" }}>
                  →
                </span>
              )}
              <span className={cn("flex flex-1 flex-col items-center gap-1", tile.style === "then" && "opacity-65")}>
                <span
                  aria-hidden
                  className="grid aspect-[1.5] w-full place-items-center rounded-2xl text-[38px]"
                  style={{
                    background:
                      tile.style === "now" ? "#D1FAE5" : tile.style === "done" ? "var(--brand-wash, #F3EEFE)" : "#FEF3C7",
                    border: tile.style === "now" ? "3px solid var(--aivo-success, #10B981)" : undefined,
                  }}
                >
                  {tile.emoji}
                </span>
                <span
                  className="text-[15px] font-extrabold"
                  style={{
                    color:
                      tile.style === "done"
                        ? "var(--session-saved-fg, #047857)"
                        : tile.style === "now"
                          ? "var(--learner-warm-ink, #1F1B16)"
                          : "var(--learner-warm-ink-soft, #6B6459)",
                  }}
                >
                  {tile.style === "done" ? `✓ ${tile.tag}` : tile.tag}
                </span>
              </span>
            </React.Fragment>
          ))}
        </div>
      )}

      {/* Giant cause-effect CTA — deep-links the exact run's tutor shell. */}
      <Link
        href={missionRun ? `/learner/stage/${missionRun.tutorId}` : "/learner/stages"}
        className="flex min-h-[180px] flex-1 flex-col items-center justify-center gap-3 rounded-[28px] text-white transition-transform active:scale-[0.98]"
        style={{
          background: "linear-gradient(150deg, var(--aivo-primary, #7C3AED), var(--brand-700, #6D28D9))",
          boxShadow: "0 14px 34px rgba(91,33,182,0.35)",
        }}
      >
        {missionRun && (
          <TutorAvatar
            name={tutorName(missionRun.tutorId)}
            src={tutorAvatarSrc(missionRun.tutorId)}
            tintColor="rgba(255,255,255,0.2)"
            size={96}
          />
        )}
        <span className="font-heading text-[34px] font-semibold">
          {missionRun ? t("presymPlay", { tutor: tutorName(missionRun.tutorId) }) : t("mission.pickTutorCta")}
        </span>
      </Link>

      <div className="flex gap-4">
        <button
          type="button"
          onClick={() => openHelp()}
          className="flex min-h-24 flex-1 flex-col items-center justify-center gap-1 rounded-[24px] text-[19px] font-extrabold"
          style={{ border: "2.5px solid #F4D9A6", background: "#FFF7E6", color: "#8A5A00" }}
        >
          <span aria-hidden className="text-[32px]">🖐️</span> {t("presymHelp")}
        </button>
        <button
          type="button"
          onClick={onBreak}
          className="flex min-h-24 flex-1 flex-col items-center justify-center gap-1 rounded-[24px] text-[19px] font-extrabold"
          style={{
            border: "2.5px solid var(--learner-warm-calm-border, #BFE3E8)",
            background: "var(--learner-warm-calm-bg, #EBF7F8)",
            color: "var(--learner-warm-calm-fg, #0E7490)",
          }}
        >
          <span aria-hidden className="text-[32px]">🫧</span> {t("presymBreak")}
        </button>
      </div>
    </main>
  );
}
