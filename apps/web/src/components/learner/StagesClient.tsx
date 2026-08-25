"use client";

/**
 * Tutor discovery — Aivo redesign W1 §7.3 (design_handoff_aivo_redesign).
 * Section order matches the prototype exactly: Continue-with card → Made for
 * you today → Recently visited → intent chips → All tutors (collapsible for
 * younger/higher-support profiles, always open on ?all=1).
 *
 * Truthfulness rules:
 *   · The tutor list is the server's entitlement read ordered by the
 *     backend-authoritative shell registry — never a hand-written list.
 *   · "For you" badges come from REAL ready lesson runs; "Recent" from real
 *     run history. No invented recommendation reasons.
 *   · An "unavailable" presentation exists only when the wire marks a tutor
 *     unavailable (none does today — recorded in the dependency ledger);
 *     nothing is ever shown as resting without a real signal.
 *   · Registry failure renders the truthful recovery card (retry + real
 *     last-attempt time), never a fabricated catalog.
 */

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { getTutorShell } from "@aivo/lesson-shell";
import { TutorAvatar } from "@aivo/learner-ui";
import type { LessonRun, Tutor } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { listLessonShellTutors } from "@/lib/api/lesson-shell";
import { useResult } from "@/lib/api/useResult";
import { openHelp } from "@/lib/help";
import { EmptyState } from "@/components/states/EmptyState";
import {
  ageBandFromGradeBand,
  learnerHomePresentation,
  SUPPORT_PROFILE_BY_LEVEL,
  type LearnerSupportLevel,
} from "@/components/home/contract";

const tutorAvatarSrc = (id: string) => `/images/tutors/${id}.png`;
const tutorTint = (id: string) => getTutorShell(id)?.tint ?? "var(--brand-wash, #F3EEFE)";

/** W1 §7.3.4 — intent chip → canonical tutor (deterministic navigation). */
const INTENTS: { key: string; emoji: string; tutorId: string }[] = [
  { key: "intentNumbers", emoji: "🔢", tutorId: "nova" },
  { key: "intentRead", emoji: "📖", tutorId: "sage" },
  { key: "intentScience", emoji: "🔬", tutorId: "spark" },
  { key: "intentMake", emoji: "🛠️", tutorId: "forge" },
  { key: "intentSpeak", emoji: "🗣️", tutorId: "echo" },
  { key: "intentFeelings", emoji: "💜", tutorId: "harmony" },
  { key: "intentPlanWork", emoji: "🗓️", tutorId: "compass" },
  { key: "intentMove", emoji: "🏃", tutorId: "vigor" },
  { key: "intentArt", emoji: "🎨", tutorId: "muse" },
];

function useNarrow(): boolean {
  const [narrow, setNarrow] = React.useState(false);
  React.useEffect(() => {
    const mq = window.matchMedia("(max-width: 699px)");
    const update = () => setNarrow(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return narrow;
}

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

export function StagesClient({ learnerId }: { learnerId: string }) {
  const t = useTranslations("learner.stages");
  const tt = useTranslations("tutors");
  const tc = useTranslations("common");
  const th = useTranslations("learner.lesson.homework");
  const params = useSearchParams();
  const allView = params.get("all") === "1";
  const narrow = useNarrow();

  const learner = useResult(() => api.getLearner(learnerId), [learnerId]);
  const tutors = useResult(() => api.listTutorsForLearner(learnerId), [learnerId]);
  const shellRegistry = useResult(() => listLessonShellTutors(), []);
  const runs = useResult(() => api.listLessonRuns(learnerId), [learnerId]);
  const usage = useResult(() => api.getLearnerUsage(learnerId), [learnerId]);
  const [allOpen, setAllOpen] = React.useState(false);
  const [lastTriedAt, setLastTriedAt] = React.useState<Date | null>(null);
  React.useEffect(() => {
    if (tutors.status === "error" || tutors.status === "success") setLastTriedAt(new Date());
  }, [tutors.status]);

  const level: LearnerSupportLevel =
    learner.status === "success" && learner.data ? learner.data.functioningLevel : 1;
  const profile = SUPPORT_PROFILE_BY_LEVEL[level];
  const ageBand = ageBandFromGradeBand(
    learner.status === "success" ? learner.data?.gradeBand : undefined,
  );
  const p = learnerHomePresentation(profile, ageBand, { narrow });

  const lessonRuns = runs.status === "success" ? (runs.data ?? []) : [];
  const inProgress = lessonRuns.find((r) => r.status === "in_progress");
  const readyTutorIds = new Set(
    lessonRuns.filter((r) => r.status === "ready").map((r) => r.tutorId as string),
  );
  // Recently visited = real run history (started/completed), newest first,
  // one entry per tutor, capped at 3 (W1 §7.3.3).
  const recents = React.useMemo(() => {
    const seen = new Set<string>();
    return lessonRuns
      .filter((r) => r.status !== "ready" && (r.startedAt || r.completedAt))
      .sort(
        (a, b) =>
          Date.parse(b.completedAt ?? b.startedAt ?? "") - Date.parse(a.completedAt ?? a.startedAt ?? ""),
      )
      .filter((r) => (seen.has(r.tutorId) ? false : (seen.add(r.tutorId), true)))
      .slice(0, 3);
  }, [lessonRuns]);
  const recentTutorIds = new Set(recents.map((r) => r.tutorId as string));

  const promiseFor = (id: string): string =>
    (shellRegistry.status === "success"
      ? shellRegistry.data?.tutors.find((entry) => entry.slug === id)?.promise
      : undefined) ??
    getTutorShell(id)?.promise ??
    "";

  const orderedTutors: Tutor[] = React.useMemo(() => {
    const list = tutors.status === "success" ? (tutors.data ?? []) : [];
    const registry = shellRegistry.status === "success" ? shellRegistry.data?.tutors : undefined;
    if (!registry || registry.length === 0) return list;
    const bySlug = new Map(list.map((tut) => [tut.id as string, tut]));
    const ordered = registry
      .map((entry) => bySlug.get(entry.slug))
      .filter((tut): tut is Tutor => tut !== undefined);
    return ordered.length > 0 ? ordered : list;
  }, [tutors, shellRegistry]);

  const discTitle =
    profile === "low_verbal" || profile === "non_verbal"
      ? t("titleSimple")
      : ageBand === "prek2"
        ? t("titleYoung")
        : t("title");

  const collapsed = !allView && p.collapseCatalog && !allOpen;
  const tutorCols = narrow ? "1fr" : "repeat(3, 1fr)";
  const recCols = narrow ? "1fr" : "repeat(3, 1fr)";

  const madeForYou = lessonRuns
    .filter((r) => r.status === "ready" && r !== inProgress)
    .slice(0, Math.max(p.recCount, 1));

  return (
    <main
      id="main"
      className="min-h-[60vh]"
      style={{ background: "var(--learner-warm-page, #FAF7F4)" }}
    >
      <div
        className="mx-auto flex max-w-[980px] flex-col"
        style={{ padding: `${narrow ? 16 : 26}px ${narrow ? 16 : 26}px 90px`, gap: p.vars.gap }}
      >
        {/* Header row — back, title, read aloud (W1 §7.3). */}
        <div className="flex items-center gap-3.5">
          <Link
            href="/learner"
            aria-label={t("backAria")}
            className="grid size-12 shrink-0 place-items-center rounded-full bg-white text-lg"
            style={{ border: "1.5px solid var(--learner-warm-control-border, #E4DCD2)" }}
          >
            <span aria-hidden>←</span>
          </Link>
          <h1
            className="flex-1 font-heading font-semibold"
            style={{ fontSize: p.vars.h2, color: "var(--learner-warm-ink, #1F1B16)" }}
          >
            {discTitle}
          </h1>
          <button
            type="button"
            aria-label={t("readAloudAria")}
            onClick={() => {
              try {
                window.speechSynthesis?.speak(new SpeechSynthesisUtterance(discTitle));
              } catch {
                /* silence stays silent */
              }
            }}
            className="grid size-12 shrink-0 place-items-center rounded-full bg-white text-[19px]"
            style={{ border: "1.5px solid var(--learner-warm-control-border, #E4DCD2)" }}
          >
            <span aria-hidden>🔊</span>
          </button>
        </div>

        {/* Weekly usage limit — real entitlement read, only when limited. */}
        {usage.status === "success" && usage.data?.usageLimited && usage.data.remainingSeconds != null && (
          <div
            role="status"
            className="flex items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3 text-sm"
            style={{ border: "1px solid var(--learner-warm-card-border, #EFE8DF)" }}
          >
            <span className="font-semibold" style={{ color: "var(--learner-warm-ink, #1F1B16)" }}>
              {Math.max(0, Math.floor(usage.data.remainingSeconds / 60)) > 0
                ? t("minutesLeft", { count: Math.floor(usage.data.remainingSeconds / 60) })
                : t("minutesNone")}
            </span>
            {usage.data.resetsAt && (
              <span className="text-[12.5px]" style={{ color: "var(--learner-warm-ink-faint, #8A8378)" }} data-visual-mask>
                {t("minutesResets", { date: new Date(usage.data.resetsAt).toLocaleDateString() })}
              </span>
            )}
          </div>
        )}

        {/* Loading skeleton (W1 §7.3 discLoading). */}
        {tutors.status === "loading" && (
          <div role="status" aria-label={t("loadingTutors")}>
            <div className="grid gap-3" style={{ gridTemplateColumns: recCols }}>
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className="h-[104px] animate-pulse"
                  style={{
                    borderRadius: p.vars.radius,
                    background: "var(--learner-warm-stage-idle, #E7DFD4)",
                    opacity: 0.5,
                  }}
                />
              ))}
            </div>
            <p
              className="mt-3 text-center text-[13px] font-bold"
              style={{ color: "var(--learner-warm-ink-soft, #6B6459)" }}
            >
              {t("loadingTutors")}
            </p>
          </div>
        )}

        {/* Registry unavailable (W1 §7.3 discEmpty) — truthful recovery. */}
        {tutors.status === "error" && (
          <div
            className="mx-auto flex w-full max-w-[520px] flex-col items-center gap-3 bg-white px-6 py-[34px] text-center"
            style={{
              borderRadius: p.vars.radius,
              border: "1px solid var(--learner-warm-card-border, #EFE8DF)",
            }}
          >
            <img src="/assets/cloud-coach.png" alt="" aria-hidden className="h-[76px] w-auto opacity-90" />
            <h2 className="font-heading text-[22px] font-semibold" style={{ color: "var(--learner-warm-ink, #1F1B16)" }}>
              {t("registryDownTitle")}
            </h2>
            <p
              className="max-w-[380px] text-[14.5px] font-semibold leading-relaxed"
              style={{ color: "var(--learner-warm-ink-soft, #6B6459)" }}
            >
              {t("registryDownBody")}
            </p>
            <div className="mt-1 flex flex-wrap justify-center gap-2.5">
              <button
                type="button"
                onClick={tutors.reload}
                className="inline-flex min-h-12 items-center rounded-pill px-6 text-[14.5px] font-extrabold text-white"
                style={{ background: "var(--aivo-primary, #7C3AED)" }}
              >
                {tc("actions.tryAgain")}
              </button>
              <button
                type="button"
                onClick={() => openHelp()}
                className="inline-flex min-h-12 items-center rounded-pill bg-white px-6 text-[14.5px] font-extrabold"
                style={{
                  border: "1.5px solid var(--learner-warm-control-border, #E4DCD2)",
                  color: "var(--learner-warm-ink-soft, #6B6459)",
                }}
              >
                {t("tellGrownup")}
              </button>
            </div>
            {lastTriedAt && (
              <p className="text-xs font-semibold" style={{ color: "var(--learner-warm-ink-soft, #6B6459)" }} data-visual-mask>
                {t("lastTried", { time: lastTriedAt.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) })}
              </p>
            )}
          </div>
        )}

        {tutors.status === "success" && (tutors.data?.length ?? 0) === 0 && (
          <EmptyState title={t("empty")} body={t("emptyBody")} illustration="coach" />
        )}

        {tutors.status === "success" && (tutors.data?.length ?? 0) > 0 && (
          <>
            {/* 1 · Continue with… (W1 §7.3 body §1) — real in-progress run. */}
            {inProgress && (
              <section aria-label={t("continueWith")}>
                <h3 className="mb-2 font-heading font-semibold" style={{ fontSize: p.vars.h3, color: "var(--learner-warm-ink, #1F1B16)" }}>
                  {t("continueWith")}
                </h3>
                <Link
                  href={`/learner/stage/${inProgress.tutorId}`}
                  className="flex w-full items-center gap-4 bg-white p-4 shadow-[0_6px_18px_rgba(124,58,237,0.10)] hover:border-[#C4B5FD]"
                  style={{ borderRadius: p.vars.radius, border: "1.5px solid #DDD1FB" }}
                >
                  <TutorAvatar
                    name={getTutorShell(inProgress.tutorId)?.name ?? inProgress.tutorId}
                    src={tutorAvatarSrc(inProgress.tutorId)}
                    tintColor={tutorTint(inProgress.tutorId)}
                    size={60}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[16px] font-extrabold" style={{ color: "var(--learner-warm-ink, #1F1B16)" }}>
                      {getTutorShell(inProgress.tutorId)?.name} · {inProgress.title}
                    </span>
                    <span className="block text-[13px] font-semibold" style={{ color: "var(--learner-warm-ink-soft, #6B6459)" }}>
                      {t("continueMeta")}
                    </span>
                  </span>
                  <span
                    className="inline-flex min-h-12 shrink-0 items-center rounded-pill px-5 text-[14px] font-extrabold text-white"
                    style={{ background: "var(--aivo-primary, #7C3AED)" }}
                  >
                    {t("continueChip")}
                  </span>
                </Link>
              </section>
            )}

            {/* 2 · Made for you today — real ready runs (W1 §7.3 body §2). */}
            {madeForYou.length > 0 && (
              <section aria-label={t("madeToday")}>
                <h3 className="mb-2 font-heading font-semibold" style={{ fontSize: p.vars.h3, color: "var(--learner-warm-ink, #1F1B16)" }}>
                  {t("madeToday")}
                </h3>
                <div className="grid gap-3" style={{ gridTemplateColumns: madeForYou.length > 1 ? recCols : "1fr" }}>
                  {madeForYou.map((run) => (
                    <MadeForYouCard key={run.id} run={run} radius={p.vars.radius} />
                  ))}
                </div>
              </section>
            )}

            {/* 3 · Recently visited (W1 §7.3 body §3). */}
            {p.showRecentlyVisited && recents.length > 0 && (
              <section aria-label={t("recent")}>
                <h3 className="mb-2 font-heading font-semibold" style={{ fontSize: p.vars.h3, color: "var(--learner-warm-ink, #1F1B16)" }}>
                  {t("recent")}
                </h3>
                <div className="flex gap-2.5 overflow-x-auto pb-1">
                  {recents.map((run) => (
                    <Link
                      key={run.id}
                      href={`/learner/stages/${run.tutorId}`}
                      className="inline-flex flex-none items-center gap-2.5 rounded-pill bg-white py-2 pl-2 pr-4 text-[13.5px] font-extrabold hover:border-[#DDD2C4]"
                      style={{
                        border: "1.5px solid var(--learner-warm-card-border, #EFE8DF)",
                        color: "var(--learner-warm-ink, #1F1B16)",
                      }}
                    >
                      <TutorAvatar
                        name={getTutorShell(run.tutorId)?.name ?? run.tutorId}
                        src={tutorAvatarSrc(run.tutorId)}
                        tintColor={tutorTint(run.tutorId)}
                        size={36}
                        shape="circle"
                      />
                      {getTutorShell(run.tutorId)?.name}
                      <span className="text-[11.5px] font-bold" style={{ color: "var(--learner-warm-ink-faint, #8A8378)" }} data-visual-mask>
                        {relativeDay(run.completedAt ?? run.startedAt)}
                      </span>
                    </Link>
                  ))}
                </div>
              </section>
            )}

            {/* 4 · What do you want to do? (W1 §7.3 body §4). */}
            {p.showIntentChips && (
              <section aria-label={t("intentsAria")}>
                <h3 className="mb-2 font-heading font-semibold" style={{ fontSize: p.vars.h3, color: "var(--learner-warm-ink, #1F1B16)" }}>
                  {t("intentsTitle")}
                </h3>
                <div className="flex flex-wrap gap-2.5">
                  {INTENTS.filter((intent) => orderedTutors.some((tut) => tut.id === intent.tutorId)).map(
                    (intent) => {
                      const shell = getTutorShell(intent.tutorId);
                      return (
                        <Link
                          key={intent.key}
                          href={`/learner/stages/${intent.tutorId}`}
                          className="inline-flex min-h-12 items-center gap-2 rounded-pill px-4 text-[14px] font-extrabold transition-transform hover:-translate-y-px"
                          style={{
                            background: shell?.tint ?? "var(--brand-wash, #F3EEFE)",
                            border: `1.5px solid ${shell?.color ?? "var(--aivo-primary, #7C3AED)"}55`,
                            color: "var(--learner-warm-ink, #1F1B16)",
                          }}
                        >
                          <span aria-hidden className="text-[17px]">{intent.emoji}</span>
                          {t(intent.key as never)}
                        </Link>
                      );
                    },
                  )}
                </div>
              </section>
            )}

            {/* 5 · All tutors (W1 §7.3 body §5). */}
            <section aria-label={t("allTutors")}>
              <div className="mb-2 flex items-center justify-between gap-3">
                <h3 className="font-heading font-semibold" style={{ fontSize: p.vars.h3, color: "var(--learner-warm-ink, #1F1B16)" }}>
                  {t("allTutors")}
                </h3>
                <span className="text-[12.5px] font-bold" style={{ color: "var(--learner-warm-ink-faint, #8A8378)" }}>
                  {t("tutorCount", { count: orderedTutors.length })}
                </span>
              </div>
              {collapsed ? (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setAllOpen(true)}
                    className="inline-flex min-h-12 items-center rounded-pill bg-white px-5 text-[14px] font-extrabold hover:bg-[#F8F5FF]"
                    style={{
                      border: "1.5px solid var(--learner-warm-control-border, #E4DCD2)",
                      color: "#5B4B8A",
                    }}
                  >
                    {t("showAll")}
                  </button>
                </div>
              ) : (
                <div className="grid gap-3" style={{ gridTemplateColumns: tutorCols }}>
                  {orderedTutors.map((tut) => (
                    <TutorCard
                      key={tut.id}
                      tutor={tut}
                      promise={promiseFor(tut.id)}
                      forYou={readyTutorIds.has(tut.id)}
                      recent={recentTutorIds.has(tut.id)}
                      radius={p.vars.radius}
                    />
                  ))}
                </div>
              )}
            </section>

            {/* Homework mode entry — never entitlement-gated (mode, not a tutor). */}
            <Link
              href="/learner/homework"
              className="flex items-center gap-4 rounded-[24px] px-5 py-4 transition-transform hover:-translate-y-0.5"
              style={{ border: "1px solid #99F6E4", background: "#F0FDFA" }}
            >
              <span aria-hidden className="grid size-[54px] shrink-0 place-items-center rounded-[18px] bg-white text-[28px]" style={{ border: "1px solid #99F6E4" }}>
                🎒
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-heading text-[19px] font-semibold" style={{ color: "#0F766E" }}>
                  {th("title")}
                </span>
                <span className="block text-[14px] font-semibold" style={{ color: "#115E59" }}>
                  {th("promise")}
                </span>
              </span>
            </Link>
          </>
        )}
      </div>
    </main>
  );
}

/* ------------------------------------------------------------------ */
/* Cards                                                               */
/* ------------------------------------------------------------------ */

function MadeForYouCard({ run, radius }: { run: LessonRun; radius: number }) {
  const t = useTranslations("learner.home");
  const shell = getTutorShell(run.tutorId);
  const verbKey =
    run.tutorId === "sage" ? "recRead" : run.tutorId === "spark" ? "recExplore" : run.tutorId === "compass" ? "recPlan" : "recStart";
  return (
    <Link
      href={`/learner/stages/${run.tutorId}`}
      className="flex items-start gap-3 bg-white p-3.5 shadow-[0_2px_8px_rgba(31,27,22,0.05)] transition-shadow hover:shadow-[0_8px_22px_rgba(31,27,22,0.10)]"
      style={{ borderRadius: radius, border: "1px solid var(--learner-warm-card-border, #EFE8DF)" }}
    >
      <TutorAvatar
        name={shell?.name ?? run.tutorId}
        src={tutorAvatarSrc(run.tutorId)}
        tintColor={tutorTint(run.tutorId)}
        size={52}
      />
      <span className="min-w-0">
        <span className="block text-[14.5px] font-extrabold" style={{ color: "var(--learner-warm-ink, #1F1B16)" }}>
          {run.title}
        </span>
        <span className="block text-[12.5px] font-semibold" style={{ color: "var(--learner-warm-ink-soft, #6B6459)" }}>
          {shell?.promise ?? ""}
        </span>
        <span className="mt-0.5 block text-[12.5px] font-extrabold" style={{ color: shell?.color ?? "var(--aivo-primary, #7C3AED)" }}>
          {t(verbKey as never)} <span aria-hidden>→</span>
        </span>
      </span>
    </Link>
  );
}

function TutorCard({
  tutor,
  promise,
  forYou,
  recent,
  radius,
}: {
  tutor: Tutor;
  promise: string;
  forYou: boolean;
  recent: boolean;
  radius: number;
}) {
  const t = useTranslations("learner.stages");
  const tt = useTranslations("tutors");
  const shell = getTutorShell(tutor.id);
  const locked = !tutor.unlocked;

  const badge = locked
    ? { text: t("badgeAskUnlock"), fg: "var(--learner-warm-ink-soft, #6B6459)", bg: "#F1EBE2" }
    : forYou
      ? { text: t("badgeForYou"), fg: "var(--brand-800, #5B21B6)", bg: "var(--brand-wash, #F3EEFE)" }
      : recent
        ? { text: t("badgeRecent"), fg: "var(--brand-800, #5B21B6)", bg: "var(--brand-wash, #F3EEFE)" }
        : null;

  const verb = locked
    ? t("verbSeeWhy")
    : forYou || recent
      ? t("verbJumpBack")
      : t("verbMeet", { name: tutor.name });

  return (
    <Link
      href={`/learner/stages/${tutor.id}`}
      aria-label={locked ? t("cardLocked", { name: tutor.name, subject: tt(`subjects.${tutor.subject}` as never) }) : t("cardAria", { name: tutor.name, subject: tt(`subjects.${tutor.subject}` as never) })}
      className="flex items-start gap-3 p-3.5 text-left transition-shadow hover:shadow-[0_8px_22px_rgba(31,27,22,0.10)]"
      style={{
        borderRadius: radius,
        border: "1px solid var(--learner-warm-card-border, #EFE8DF)",
        background: locked ? "#FDFBF8" : "#FFFFFF",
      }}
    >
      <TutorAvatar
        name={tutor.name}
        src={tutorAvatarSrc(tutor.id)}
        tintColor={tutorTint(tutor.id)}
        size={56}
        locked={locked}
        lockBadgeLabel={locked ? t("badgeAskUnlock") : undefined}
      />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="text-[15px] font-extrabold" style={{ color: "var(--learner-warm-ink, #1F1B16)" }}>
            {tutor.name}
          </span>
          {badge && (
            <span
              className="rounded-pill px-2 py-0.5 text-[10.5px] font-extrabold uppercase"
              style={{ color: badge.fg, background: badge.bg }}
            >
              {badge.text}
            </span>
          )}
        </span>
        <span className="block text-xs font-bold" style={{ color: shell?.color ?? "var(--aivo-primary, #7C3AED)" }}>
          {tt(`subjects.${tutor.subject}` as never)}
        </span>
        <span className="block text-[12.5px] font-semibold leading-snug" style={{ color: "var(--learner-warm-ink-soft, #6B6459)" }}>
          {promise}
        </span>
        <span
          className="mt-1 block text-[12.5px] font-extrabold"
          style={{ color: locked ? "var(--learner-warm-ink-soft, #6B6459)" : shell?.color ?? "var(--aivo-primary, #7C3AED)" }}
        >
          {verb} <span aria-hidden>→</span>
        </span>
      </span>
    </Link>
  );
}
