"use client";

/**
 * Learner home. Composition, copy and register follow the redesign boards
 * 1a (grades 3 to 5), 1b (grades 9 to 12), 1c (safe_unknown) and 1d
 * (offline); presentation deltas come from the shared contract
 * (learnerHomePresentation) so web and native cannot drift.
 *
 * Every module reads REAL learner state, audited by the no-fabrication gates:
 *   · mission card    <- GET /learner/mission (server-derived). Progress
 *     renders only from currentStepIndex + totalSteps, minutes are never
 *     computed here, and the due chip needs a real dueAt. See MissionCard.
 *   · also today      <- classwork entries and open homework, real rows only.
 *     Empty hides the whole section rather than padding it.
 *   · made for you    <- real READY runs beyond the mission; the "why" line is
 *     the tutor's identity promise, never an invented learner claim.
 *   · journey strip   <- real run trail (done, now, up next) plus real stars.
 *
 * The profile read no longer falls back to the least supported presentation.
 * useLearnerPresentation resolves a pending, failed or forbidden read to
 * cached_safe or safe_unknown (board 1c: every support on, low density, 72px
 * targets, zero motion), and while the profile is not known this home shows
 * NO deadlines and NO interest personalization: timed pressure and
 * personalization both wait for identity integrity.
 *
 * NO adult metrics anywhere on this page: no mastery percentage, no
 * probabilities, no deltas (acceptance probes the DOM for "%").
 */

import * as React from "react";
import { WEB_VARS } from "@aivo/design-tokens";
import { displayNameFor } from "@aivo/identity-display";
import {
  ArrowRight,
  Check,
  Circle,
  CircleCheck,
  CircleDot,
  Hand,
  Save,
  Star,
  Type,
  UserRound,
  Volume2,
  Waves,
  WifiOff,
  X,
} from "lucide-react";
import { TopicIntake } from "@/components/learner/TopicIntake";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { CONTRAST_AA_NORMAL, contrastRatio, TUTOR_THEMES } from "@aivo/brand";
import { getTutorShell } from "@aivo/lesson-shell/client";
import { AacQuickBar, StateBanner, TutorAvatar } from "@aivo/learner-ui";
import type { LessonRun } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { getLearnerMission, type MissionDTO } from "@/lib/api/learner-home";
import { getLearnerClasswork } from "@/lib/api/classroom-sync";
import { useResult } from "@/lib/api/useResult";
import { useMediaFlag } from "@/hooks/useMediaFlag";
import { useLearnerPresentation } from "@/hooks/useLearnerPresentation";
import { HolidayTodayCard } from "@/components/learner/HolidayTodayCard";
import { cn } from "@/lib/cn";
import { openHelp } from "@/lib/help";
import { trackLearnerEvent } from "@/lib/learner-analytics";
import { ErrorState, isConnectionError } from "@/components/states/ErrorState";
import { HomeSkeleton } from "@/components/home";
import { ReadAloudButton } from "./ReadAloudButton";
import {
  MISSION_KIND_EVENT_ID,
  MissionCard,
  missionHref,
} from "@/components/learner/home/MissionCard";
import { HomePrimaryAction } from "@/components/home/HomePrimaryAction";
import { AlsoTodayList, buildAlsoTodayRows } from "@/components/learner/home/AlsoTodayList";
import { AssignedToYou } from "@/components/learner/assignments/AssignedToYou";
import {
  cacheableMission,
  isMissionCacheStale,
  isMissionCacheUsable,
  missionFromCache,
  readCachedMission,
  writeCachedMission,
  type CachedMission,
} from "@/components/learner/home/missionCache";
import type { LearnerHomePresentation } from "@/components/home/contract";
import type { TodayScope } from "@aivo/stage-runtime/learner/today";
import { useLearnerStageFlag } from "@/hooks/useLearnerStageFlag";
import { TodayTasksEntry } from "./today/TodayTasksEntry";

/** Canonical tutor display name from the registry (never a hand-written map). */
const tutorName = (tutorId: string) => getTutorShell(tutorId)?.name ?? tutorId;
const tutorAvatarSrc = (tutorId: string) => `/images/tutors/${tutorId}.png`;
const tutorTint = (tutorId: string) => getTutorShell(tutorId)?.tint ?? "var(--brand-wash)";

function missionFromLessonRun(run: LessonRun): MissionDTO {
  return {
    kind: "continue",
    lessonId: null,
    tutorSlug: run.tutorId,
    title: run.title,
    currentStepIndex: null,
    totalSteps: null,
    estimatedMinutesRemaining: null,
    lastActivityAt: run.startedAt ?? null,
    resumeSessionId: run.id,
    nextExpectedAction: "resume_step",
    offlineAvailability: "unknown",
    dueAt: null,
    dueSource: null,
    recommendationReasonCode: null,
    whyKey: null,
    whyParams: null,
  };
}
/**
 * Tutor-accented SMALL TEXT ink: most raw tutor hues fail WCAG AA on light
 * surfaces (Sage's green on white is 2.5:1), so text keeps the raw hue only
 * when it already passes and otherwise uses the brand's contrast-guarded
 * per-tutor accentInk, the same rule the lesson shell's tutorInk applies.
 */
const tutorTextInk = (tutorId: string): string => {
  const shell = getTutorShell(tutorId);
  if (!shell) return "var(--access-accent)";
  const ratio = contrastRatio(shell.color, WEB_VARS["--access-surface"]);
  if (ratio !== null && ratio >= CONTRAST_AA_NORMAL) return shell.color;
  return (TUTOR_THEMES as Record<string, { accentInk: string } | undefined>)[shell.slug]?.accentInk ?? "var(--access-ink)";
};

/** Deterministic identity-flavored action verb per tutor. */
function recVerbKey(tutorId: string): "recRead" | "recExplore" | "recPlan" | "recStart" {
  if (tutorId === "sage") return "recRead";
  if (tutorId === "spark") return "recExplore";
  if (tutorId === "compass") return "recPlan";
  return "recStart";
}

/** Real connectivity state for the offline banner and rec gating. */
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

// 48px round read-aloud button (W1 §7.1.2) — extracted to ./ReadAloudButton,
// shared with the Today plan surface.

export function LearnerHomeV2(props: { userId: string; name: string; holidayPlans?: boolean; todayScope?: TodayScope }) {
  const enabled = useLearnerStageFlag(false, JSON.stringify(props.todayScope ?? null));
  return enabled && props.todayScope ? <TodayTasksEntry scope={props.todayScope} holidayPlans={props.holidayPlans} /> : <LegacyLearnerHomeV2 {...props} />;
}

function LegacyLearnerHomeV2({ userId, name, holidayPlans = false }: { userId: string; name: string; holidayPlans?: boolean }) {
  const t = useTranslations("learner.home");
  const th = useTranslations("home.common");
  const tSafe = useTranslations("learner.safeUnknown");
  const tt = useTranslations("tutors");
  const format = useFormatter();

  // ONE profile read for the whole learner tree: LearnerAppShell publishes it
  // and this hook inherits it, so the chrome and the page cannot disagree.
  const presentation = useLearnerPresentation(userId);
  const { density, resolution } = presentation;
  const learner = presentation.learner;
  const displayName =
    displayNameFor({ name, userId }) ??
    displayNameFor({
      name: learner.status === "success" ? learner.data?.firstName : undefined,
      userId,
    }) ??
    "";

  const missionRead = useResult(() => getLearnerMission(userId), [userId]);
  const runs = useResult(() => api.listLessonRuns(userId), [userId]);
  const homework = useResult(() => api.listHomework(userId), [userId]);
  const rewards = useResult(() => api.getLearnerRewards(userId), [userId]);
  const classwork = useResult(() => getLearnerClasswork(userId, "today"), [userId]);
  const narrow = useMediaFlag("(max-width: 699px)", false);
  const online = useOnline();
  const router = useRouter();

  const p = presentation.homePresentation({ narrow });
  // The bigger of the density hit floor and the register CTA height wins.
  const ctaMinHeight = Math.max(density.hitTarget, p.vars.ctaHeight);
  const safeUnknown = p.mode === "safe_unknown";
  // Timed pressure and personalization both wait for a known profile.
  const identityKnown = resolution.state === "known";

  /* ---- last-good mission, for board 1d ---- */
  const [cached, setCached] = React.useState<CachedMission | null>(null);
  React.useEffect(() => {
    setCached(readCachedMission(userId));
  }, [userId]);

  const liveMission = missionRead.status === "success" ? (missionRead.data?.mission ?? null) : null;
  const lessonRuns = runs.status === "success" ? (runs.data ?? []) : [];
  const inProgressRun = lessonRuns.find((run) => run.status === "in_progress");
  React.useEffect(() => {
    if (liveMission === null) return;
    const next = cacheableMission(liveMission, new Date().toISOString());
    writeCachedMission(userId, next);
    setCached(next);
  }, [userId, liveMission]);

  const now = Date.now();
  const usableCache = cached && isMissionCacheUsable(cached, now) ? cached : null;
  const fromCache = liveMission === null && inProgressRun === undefined && usableCache !== null;
  const mission =
    (inProgressRun ? missionFromLessonRun(inProgressRun) : null) ??
    liveMission ??
    (usableCache ? missionFromCache(usableCache) : null);
  const stale = fromCache && usableCache !== null && isMissionCacheStale(usableCache, now);
  const staleAsOf =
    stale && usableCache ? format.relativeTime(new Date(usableCache.cachedAt), now) : null;

  const isLoading =
    missionRead.status === "loading" || runs.status === "loading" || learner.status === "loading";
  const isError = !isLoading && mission === null;
  const isReady = !isLoading && !isError;
  const missionErrorCode = missionRead.status === "error" ? missionRead.error?.code : undefined;
  const connectionFailure = isConnectionError(missionErrorCode);

  /* ---- analytics: one mission_shown per rendered mission state ---- */
  const missionState = !online
    ? "offline"
    : stale
      ? "stale"
      : mission?.kind === "chooseTutor"
        ? "empty"
        : mission?.resumeSessionId
          ? "resume"
          : "ready";
  const shownRef = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (!isReady || mission === null) return;
    const signature = `${mission.kind}:${missionState}:${p.mode}`;
    if (shownRef.current === signature) return;
    shownRef.current = signature;
    trackLearnerEvent("mission_shown", {
      state: missionState,
      kind: MISSION_KIND_EVENT_ID[mission.kind],
      mode: p.mode,
    });
  }, [isReady, mission, missionState, p.mode]);

  const missionRun = lessonRuns.find(
    (r) => mission?.tutorSlug != null && r.tutorId === mission.tutorSlug && r.status !== "completed",
  );

  const alsoTodayRows = identityKnown
    ? buildAlsoTodayRows({
        classwork: classwork.status === "success" ? (classwork.data ?? []) : [],
        homework: homework.status === "success" ? (homework.data ?? []) : [],
        excludeIds: mission?.lessonId ? [mission.lessonId] : [],
      })
    : [];

  const recRuns = identityKnown
    ? lessonRuns.filter((r) => r.status === "ready" && r !== missionRun).slice(0, p.recCount)
    : [];

  const greeting = displayName
    ? t(
        p.greeting === "hi"
          ? "greetingHi"
          : p.greeting === "welcomeBack"
            ? "greetingBack"
            : p.greetingExclaim
              ? "greetingMorningExcited"
              : "greetingMorning",
        { name: displayName },
      )
    : t("greetingNoName");
  const sub = !online
    ? t("subOffline")
    : mission && (mission.kind === "continue" || mission.kind === "start")
      ? t("subOneThing")
      : mission?.kind === "chooseTutor"
        ? t("subEmpty")
        : p.ageBand === "g912"
          ? t("subBack")
          : t("subDefault");

  const avatarUrl = learner.status === "success" ? learner.data?.avatarUrl : undefined;

  if (isReady && p.bespokePreSymbolic) {
    return (
      <PreSymbolicHome
      name={displayName}
        avatarUrl={avatarUrl}
        missionTutorSlug={mission?.tutorSlug ?? null}
        missionHref={mission ? missionHref(mission) : "/learner/stages"}
        trail={buildTrail(lessonRuns)}
        onBreak={() => router.push("/learner/calm")}
      />
    );
  }

  return (
    <main
      id="main"
      className="min-h-[60vh]"
      style={{ background: "var(--learner-warm-page)" }}
    >
      {!online && (
        <div className="mx-auto max-w-[920px]" style={{ padding: `14px ${narrow ? 16 : 26}px 0` }}>
          <StateBanner variant="offline" icon={<WifiOff className="size-4" aria-hidden />}>
            {t("offline.banner")} {t("offline.willSync")}
          </StateBanner>
        </div>
      )}

      <div
        className="mx-auto flex max-w-[920px] flex-col"
        style={{ padding: `${narrow ? 16 : 26}px ${narrow ? 16 : 26}px 90px`, gap: p.vars.gap }}
      >
        {/* Board 1c: the profile read has not landed, so every support is on
            and the learner is told so in plain words. No clinical label, no
            level, no explanation the learner has to decode. */}
        {safeUnknown && (
          <p
            role="status"
            data-testid="safe-unknown-banner"
            className="rounded-lg px-4 py-3 text-base font-bold"
            style={{
              background: "var(--brand-wash)",
              border: "1px solid var(--brand-400)",
              color: "var(--brand-900)",
            }}
          >
            {tSafe("banner")}
          </p>
        )}

        {/* Greeting row */}
        <div className="flex items-center gap-4">
          <span
            aria-hidden
            className="grid shrink-0 place-items-center rounded-full bg-cover bg-center"
            style={{
              width: p.vars.avatar,
              height: p.vars.avatar,
              border: "2.5px solid var(--access-surface)",
              boxShadow: "var(--shadow-card)",
              background: avatarUrl
                ? `var(--brand-wash) url(${avatarUrl}) center/cover`
                : "var(--brand-wash)",
            }}
          >
            {!avatarUrl && <UserRound size={Math.round(p.vars.avatar * 0.45)} color="var(--learner-warm-ink-soft)" />}
          </span>
          <div className="min-w-0 flex-1">
            <h1
              className="font-heading font-semibold"
              style={{ fontSize: p.vars.h1, color: "var(--learner-warm-ink)" }}
            >
              {greeting}
            </h1>
            <p
              className="mt-0.5 font-semibold"
              style={{ fontSize: p.vars.sub, color: "var(--learner-warm-ink-soft)" }}
            >
              {sub}
            </p>
          </div>
          <ReadAloudButton label={t("readAloud")} text={`${greeting}. ${sub}`} />
        </div>

        {/* Today's holiday-plan card renders only while the server says a
            parent-approved plan is ACTIVE with items for today. */}
        {holidayPlans && density.showSecondary && <HolidayTodayCard learnerId={userId} />}

        {isLoading ? (
          <HomeSkeleton label={th("loadingHome")} />
        ) : isError ? (
          <>
            <ErrorState
              code={missionErrorCode}
              variant="learner"
              title={connectionFailure ? undefined : t("errorTitle")}
              body={connectionFailure ? undefined : t("errorBody")}
              retryLabel={t("errorRetry")}
              helpLabel={t("errorHelp")}
              onRetry={() => {
                missionRead.reload();
                runs.reload();
              }}
            />
            <HomePrimaryAction href="/learner/stages">{t("chooseLesson")}</HomePrimaryAction>
          </>
        ) : (
          mission && (
            <>
              <MissionCard
                mission={mission}
                presentation={p}
                ctaMinHeight={ctaMinHeight}
                motionBudget={density.motionBudget}
                narrow={narrow}
                allowDueChip={identityKnown}
                staleAsOf={staleAsOf}
                offline={!online}
              />

              {/* Board 1c: the four always-on supports, at the safe density
                  floor. Nothing here is gated on a profile. */}
              {safeUnknown && (
                <SafeUnknownSupports
                  hitTarget={density.hitTarget}
                  labels={{
                    aria: tSafe("supportsAria"),
                    breakLabel: tSafe("supports.break"),
                    readAloud: tSafe("supports.readAloud"),
                    iNeed: tSafe("supports.iNeed"),
                    saveExit: tSafe("supports.saveExit"),
                  }}
                  onReadAloud={() => speak(`${greeting}. ${sub}`)}
                />
              )}

              {density.showSecondary && alsoTodayRows.length > 0 && (
                <AlsoTodayList
                  rows={alsoTodayRows}
                  presentation={p}
                  hitTarget={density.hitTarget}
                />
              )}

              {/* Made for you: real READY runs, hidden offline. */}
              {p.recCount > 0 && online && recRuns.length > 0 && (
                <section aria-label={t(p.profile === "low_verbal" ? "forYou" : "madeForYou")}>
                  <h3
                    className="mb-2.5 font-heading font-semibold"
                    style={{ fontSize: p.vars.h3, color: "var(--learner-warm-ink)" }}
                  >
                    {t(p.profile === "low_verbal" ? "forYou" : "madeForYou")}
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
                        className={cn(
                          "flex items-start gap-3 bg-white p-3.5 shadow-[0_2px_8px_rgb(var(--access-ink-rgb)/0.05)]",
                          density.motionBudget > 0 &&
                            "transition-shadow hover:shadow-[0_8px_22px_rgb(var(--access-ink-rgb)/0.10)] motion-reduce:transition-none",
                        )}
                        style={{
                          borderRadius: p.vars.radius,
                          border: "1px solid var(--learner-warm-card-border)",
                          minHeight: density.hitTarget,
                        }}
                      >
                        <TutorAvatar
                          name={tutorName(run.tutorId)}
                          src={tutorAvatarSrc(run.tutorId)}
                          tintColor={tutorTint(run.tutorId)}
                          size={52}
                        />
                        <span className="min-w-0">
                          <span className="block text-sm font-extrabold" style={{ color: "var(--learner-warm-ink)" }}>
                            {run.title}
                          </span>
                          <span className="block text-xs font-semibold" style={{ color: "var(--learner-warm-ink-soft)" }}>
                            {getTutorShell(run.tutorId)?.promise ?? tt(`subjects.${run.subject}` as never)}
                          </span>
                          <span className="mt-0.5 block text-xs font-extrabold" style={{ color: tutorTextInk(run.tutorId) }}>
                            {t(recVerbKey(run.tutorId))}{" "}
                            <ArrowRight className="inline size-3.5 rtl:-scale-x-100" aria-hidden />
                          </span>
                        </span>
                      </Link>
                    ))}
                  </div>
                </section>
              )}

              {/* D05: teacher assignments, read-only when withdrawn. */}
              <AssignedToYou learnerId={userId} />

              {/* FX04: "What do you want to learn?" (BX03 intake; hidden until the route is live). */}
              <TopicIntake learnerId={userId} />

              {/* Journey strip: Standard only, real trail. */}
              {p.showJourney && (
                <JourneyStrip
                  trail={buildTrail(lessonRuns)}
                  stars={rewards.status === "success" && rewards.data && rewards.data.stars > 0 ? rewards.data.stars : null}
                  presentation={p}
                />
              )}
            </>
          )
        )}
      </div>

      {/* AAC quick words: Non-Verbal home and safe_unknown. */}
      {isReady && p.showAacStrip && (
        <div className="sticky bottom-3 mx-auto max-w-[920px] px-4">
          <AacQuickBar
            ariaLabel={t("aacAria")}
            items={[
              { id: "yes", emoji: <Check className="size-5" aria-hidden />, label: t("aacYes"), onPress: () => speak(t("aacYes")) },
              { id: "no", emoji: <X className="size-5" aria-hidden />, label: t("aacNo"), onPress: () => speak(t("aacNo")) },
              { id: "help", emoji: <Hand className="size-5" aria-hidden />, label: t("aacHelp"), onPress: () => openHelp() },
              { id: "break", emoji: <Waves className="size-5" aria-hidden />, label: t("aacBreak"), onPress: () => router.push("/learner/calm") },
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
    // Speech synthesis unavailable. The control stays honest: it does nothing
    // louder than silence and never fakes an audio state.
  }
}

/* ------------------------------------------------------------------ */
/* safe_unknown support floor (board 1c)                               */
/* ------------------------------------------------------------------ */

/**
 * The four supports board 1c pins to the home when the profile is unknown.
 * They are real controls, every one of them, and every label is a word: an
 * emoji never carries the meaning on its own.
 */
function SafeUnknownSupports({
  hitTarget,
  labels,
  onReadAloud,
}: {
  hitTarget: number;
  labels: { aria: string; breakLabel: string; readAloud: string; iNeed: string; saveExit: string };
  onReadAloud: () => void;
}) {
  const cell =
    "flex items-center justify-center gap-2.5 rounded-lg bg-white text-lg font-extrabold";
  const cellStyle: React.CSSProperties = {
    minHeight: Math.max(72, hitTarget),
    border: "2px solid var(--learner-floor-border)",
    background: "var(--learner-floor-bg)",
    color: "var(--learner-floor-fg)",
  };
  return (
    <section aria-label={labels.aria} data-testid="safe-unknown-supports">
      <div className="grid grid-cols-2 gap-3">
        <Link href="/learner/calm" className={cell} style={cellStyle}>
          <Waves className="size-6" aria-hidden /> {labels.breakLabel}
        </Link>
        <button type="button" onClick={onReadAloud} className={cell} style={cellStyle}>
          <Volume2 className="size-6" aria-hidden /> {labels.readAloud}
        </button>
        <Link href="/learner/calm" className={cell} style={cellStyle}>
          <Type className="size-6" aria-hidden /> {labels.iNeed}
        </Link>
        <Link href="/learner/exit" className={cell} style={cellStyle}>
          <Save className="size-6" aria-hidden /> {labels.saveExit}
        </Link>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Journey strip: real trail plus real stars                           */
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
        background: "var(--learner-warm-journey-bg)",
        border: "1px solid var(--learner-warm-journey-border)",
        borderRadius: p.vars.radius,
        padding: "16px 18px",
      }}
    >
      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className="font-heading font-semibold" style={{ fontSize: p.vars.h3, color: "var(--learner-warm-ink)" }}>
          {t(hs ? "journeyTitleHs" : "journeyTitle")}
        </h3>
        {stars !== null && (
          <span
            className="inline-flex items-center gap-1.5 rounded-pill bg-white px-3 py-1 text-sm font-extrabold"
            style={{ border: "1px solid var(--access-line)", color: "var(--access-warning)" }}
          >
            <Star className="size-4 fill-current" aria-hidden /> {t(hs ? "pts" : "stars", { count: stars })}
          </span>
        )}
      </div>
      {trail.length > 0 && (
        <ol className="flex gap-2.5 overflow-x-auto pb-1">
          {trail.map(({ run, marker }) => (
            <li
              key={run.id}
              className="w-[132px] flex-none rounded-lg px-3 py-2.5"
              style={
                marker === "current"
                  ? { background: "var(--card)", border: "2px solid var(--access-accent)" }
                  : marker === "done"
                    ? { background: "var(--card)", border: "1px solid var(--learner-warm-stage-idle)" }
                    : { border: "1.5px dashed var(--learner-warm-dashed-idle)", color: "var(--learner-warm-ink-soft)" }
              }
            >
              <span aria-hidden className="text-base">
                {marker === "done" ? (
                  <CircleCheck className="size-4" />
                ) : marker === "current" ? (
                  <CircleDot className="size-4" />
                ) : (
                  <Circle className="size-4" />
                )}
              </span>
              <span className="block truncate text-xs font-bold" style={{ color: "var(--learner-warm-ink)" }}>
                {run.title}
              </span>
              <span className="block text-xs font-bold opacity-75">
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
 * Completed, then current (in_progress, else first ready), then remaining
 * ready. Capped at 5 with the current step kept in view.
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
/* Pre-Symbolic home: bespoke, motion budget 0                         */
/* ------------------------------------------------------------------ */

function PreSymbolicHome({
  name,
  avatarUrl,
  missionTutorSlug,
  missionHref: href,
  trail,
  onBreak,
}: {
  name: string;
  avatarUrl?: string;
  missionTutorSlug: string | null;
  missionHref: string;
  trail: { run: LessonRun; marker: TrailMarker }[];
  onBreak: () => void;
}) {
  const t = useTranslations("learner.home");
  const greeting = name ? t("greetingHi", { name }) : t("greetingNoName");

  // Today strip: last done, now, next, from the REAL trail.
  const done = trail.filter((s) => s.marker === "done").slice(-1)[0];
  const now = trail.find((s) => s.marker === "current");
  const then = trail.find((s) => s.marker === "upcoming");
  const tiles = [
    done && { icon: CircleCheck, tag: t("presymDone"), style: "done" as const },
    now && { icon: CircleDot, tag: t("presymNow"), style: "now" as const },
    then && { icon: Circle, tag: t("presymThen"), style: "then" as const },
  ].filter(Boolean) as { icon: typeof Circle; tag: string; style: "done" | "now" | "then" }[];

  return (
    <main
      id="main"
      className="flex min-h-[85vh] flex-col gap-5 p-[26px]"
      style={{ background: "var(--learner-warm-page)" }}
    >
      <div className="flex items-center gap-4">
        <span
          aria-hidden
          className="size-16 shrink-0 rounded-full bg-cover bg-center"
          style={{
            border: "3px solid var(--access-surface)",
            boxShadow: "var(--shadow-card)",
            background: avatarUrl
              ? `var(--brand-wash) url(${avatarUrl}) center/cover`
              : "var(--brand-wash)",
          }}
        />
        <h1 className="flex-1 font-heading text-2xl font-semibold" style={{ color: "var(--learner-warm-ink)" }}>
          {greeting}
        </h1>
        <ReadAloudButton label={t("presymHear")} text={greeting} size={64} />
      </div>

      {tiles.length > 0 && (
        <div
          aria-label={t("presymToday")}
          className="flex items-center gap-3 rounded-lg bg-white px-4 py-3.5"
          style={{ border: "1px solid var(--learner-warm-card-border)" }}
        >
          {tiles.map((tile, i) => {
            const Icon = tile.icon;
            return (
              <React.Fragment key={i}>
              {i > 0 && (
                <ArrowRight
                  className="size-5 shrink-0 rtl:-scale-x-100"
                  style={{ color: "var(--access-muted)" }}
                  aria-hidden
                />
              )}
              <span className={cn("flex flex-1 flex-col items-center gap-1", tile.style === "then" && "opacity-65")}>
                <span
                  aria-hidden
                  className="grid aspect-[1.5] w-full place-items-center rounded-2xl text-4xl"
                  style={{
                    background:
                      tile.style === "now"
                        ? "var(--session-saved-bg)"
                        : tile.style === "done"
                          ? "var(--brand-wash)"
                          : "var(--session-saving-bg)",
                    border: tile.style === "now" ? "3px solid var(--aivo-success)" : undefined,
                  }}
                >
                  <Icon className="size-8" aria-hidden />
                </span>
                <span
                  className="text-base font-extrabold"
                  style={{
                    color:
                      tile.style === "done"
                        ? "var(--session-saved-fg)"
                        : tile.style === "now"
                          ? "var(--learner-warm-ink)"
                          : "var(--learner-warm-ink-soft)",
                  }}
                >
                  {tile.tag}
                </span>
              </span>
              </React.Fragment>
            );
          })}
        </div>
      )}

      {/* Giant cause-effect CTA: deep-links the exact saved session. */}
      <Link
        href={href}
        className="flex min-h-[180px] flex-1 flex-col items-center justify-center gap-3 rounded-lg text-white"
        style={{
          backgroundColor: "var(--access-accent)",
          boxShadow: "0 4px 10px rgb(var(--access-ink-rgb) / 0.11)",
        }}
      >
        {missionTutorSlug && (
          <TutorAvatar
            name={tutorName(missionTutorSlug)}
            src={tutorAvatarSrc(missionTutorSlug)}
            tintColor="rgb(var(--access-surface-rgb) / 0.2)"
            size={96}
          />
        )}
        <span className="font-heading text-3xl font-semibold">
          {missionTutorSlug ? t("presymPlay", { tutor: tutorName(missionTutorSlug) }) : t("mission.pickTutorCta")}
        </span>
      </Link>

      <div className="flex gap-4">
        <button
          type="button"
          onClick={() => openHelp()}
          className="flex min-h-24 flex-1 flex-col items-center justify-center gap-1 rounded-lg text-lg font-extrabold"
          style={{
            border: "2.5px solid var(--session-offline-border)",
            background: "var(--session-offline-bg)",
            color: "var(--session-offline-fg)",
          }}
        >
          <Hand className="size-8" aria-hidden /> {t("presymHelp")}
        </button>
        <button
          type="button"
          onClick={onBreak}
          className="flex min-h-24 flex-1 flex-col items-center justify-center gap-1 rounded-lg text-lg font-extrabold"
          style={{
            border: "2.5px solid var(--learner-warm-calm-border)",
            background: "var(--learner-warm-calm-bg)",
            color: "var(--learner-warm-calm-fg)",
          }}
        >
          <Waves className="size-8" aria-hidden /> {t("presymBreak")}
        </button>
      </div>
    </main>
  );
}
