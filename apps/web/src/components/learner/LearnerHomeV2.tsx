"use client";

/**
 * Learner home — Role Home Framework recomposition (design board 1c,
 * docs 03/05). The only learner home — the legacy static quest page was
 * retired in the W6 cleanup.
 *
 * Every module reads REAL learner state (audit defect L1 — the old home
 * pretended catalog strings were lesson state):
 *   · L1 mission card ← resolveLearnerMission(listLessonRuns)
 *   · homework banner ← listHomework (renders ONLY when tasks exist)
 *   · rewards tile    ← getLearnerRewards stars (generic copy when the read
 *     fails/loads/reads zero — never a fabricated count)
 *   · quest trail     ← listLessonRuns (✓ done · ★ you are here · ○ up next)
 *
 * Density gates (audit item L4) come from learnerHomeDensity(functioningLevel):
 * homework + tiles need showSecondary; trail + affirmation need showTertiary;
 * the L1 CTA and tiles carry the level's minimum hit target.
 *
 * NO adult metrics anywhere on this page: no mastery %, no probabilities,
 * no deltas (acceptance probes the DOM for "%" signs).
 */

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ArrowRight } from "lucide-react";
import type { LearnerRewards, LessonRun } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { ErrorState } from "@/components/states/ErrorState";
import { HomeSkeleton } from "@/components/home";
import {
  isOpenHomework,
  learnerHomeDensity,
  resolveLearnerMission,
  trackHomeEvent,
  type LearnerMission,
  type LearnerSupportLevel,
} from "@/components/home/contract";
import { HearMeButton } from "@/components/learner/HearMeButton";
import { badgeDisplay } from "@/components/learner/RewardsClient";

/** Tutor display name from the run's tutorId — same idiom as SessionsView. */
const tutorName = (tutorId: string) => tutorId.charAt(0).toUpperCase() + tutorId.slice(1);

export function LearnerHomeV2({ userId, name }: { userId: string; name: string }) {
  const t = useTranslations("learner.home");
  const tq = useTranslations("learner.quizzes");
  const tr = useTranslations("learner.rewards");
  const th = useTranslations("home.common");

  const learner = useResult(() => api.getLearner(userId), [userId]);
  const runs = useResult(() => api.listLessonRuns(userId), [userId]);
  const homework = useResult(() => api.listHomework(userId), [userId]);
  const rewards = useResult(() => api.getLearnerRewards(userId), [userId]);

  React.useEffect(() => {
    trackHomeEvent({ event: "home.viewed", role: "learner", platform: "web" });
  }, []);

  // Badge keys carry no title on the wire — resolve the same localized label
  // the rewards page shows (learner.rewards.badges_list.<key>).
  const badgeLabel = React.useCallback(
    (key: string) => {
      const display = badgeDisplay(key);
      return display.known ? tr(`badges_list.${key}` as never) : display.fallbackLabel;
    },
    [tr],
  );

  // Derived state — computed with safe defaults so the greeting header always
  // renders regardless of the data-fetch outcome (the learner is already
  // authenticated at this point, so their name must always be visible).
  const isLoading = runs.status === "loading" || learner.status === "loading";
  const isError = !isLoading && runs.status === "error";
  const isReady = !isLoading && !isError;

  const lessonRuns = isReady ? (runs.data ?? []) : [];
  const mission = resolveLearnerMission(lessonRuns);
  // Unknown level (failed read / learner not yet synced) falls back to full
  // density — the same composition the legacy home showed everyone.
  const level: LearnerSupportLevel =
    learner.status === "success" && learner.data ? learner.data.functioningLevel : 1;
  const density = learnerHomeDensity(level);

  // Only workable assignments count as "waiting" — a COMPLETED or FAILED
  // task must never inflate the banner (doc 13 genuine values only).
  const hwCount =
    homework.status === "success"
      ? (homework.data ?? []).filter((h) => isOpenHomework(h.status)).length
      : 0;
  // Real stars only: a failed/loading read (or the degrade-to-empty zero)
  // falls back to the generic subtitle — never a rendered "0".
  const starsSubtitle =
    rewards.status === "success" && rewards.data && rewards.data.stars > 0
      ? t("tiles.rewardsStars", { stars: rewards.data.stars })
      : undefined;

  // L4 — exactly four tiles. Surfaces and Special-needs moved off the home
  // (still reachable via nav); quiz strings live under learner.quizzes.*.
  const tiles = [
    { emoji: "📚", title: t("tutors"), sub: t("tutorsBody"), href: "/learner/stages" },
    { emoji: "📝", title: tq("homeTitle"), sub: tq("homeBody"), href: "/learner/quizzes" },
    { emoji: "🏆", title: t("rewards"), sub: starsSubtitle ?? t("rewardsBody"), href: "/learner/rewards" },
    { emoji: "🫧", title: t("calmSpace"), sub: t("calmBody"), href: "/learner/calm" },
  ];

  const trail = buildTrail(lessonRuns);
  const rewardTitle =
    rewards.status === "success" && rewards.data
      ? latestRewardTitle(rewards.data, badgeLabel)
      : null;
  const showRail = density.showTertiary && (trail.length > 0 || rewardTitle !== null);

  return (
    <>
      <div className="mx-auto grid max-w-[1200px] items-start gap-6 px-6 pb-4 pt-2 sm:px-8 lg:grid-cols-[1.5fr_1fr]">
        <div>
          {/* Greeting header — always rendered regardless of data-fetch state,
              so the learner's name is visible immediately after sign-in. */}
          <div className="flex items-center justify-between gap-4">
            <div>
              <h1 className="font-heading text-[40px] font-bold text-ink">{t("greeting", { name })}</h1>
              <p className="mb-3 mt-1.5 text-base text-muted">{t("cloudIntro")}</p>
              <HearMeButton label={t("hearMe")} said={t("cloudIntro")} />
            </div>
            {/* The mascot bob is a LOOP: legal only where the learner's
                profile allows loops (doc 16 — none from level 3 down), and
                motion-safe covers the OS reduced-motion setting. */}
            <img
              src="/assets/cloud-coach.png"
              alt=""
              className={cn(
                "h-[140px] w-auto shrink-0",
                density.loopsAllowed && "motion-safe:animate-floaty",
              )}
              aria-hidden
            />
          </div>

          {/* Content below the greeting: skeleton while loading, mascot-friendly
              error with retry when the lesson-runs fetch fails, or the full home
              composition once data is ready. */}
          {isLoading ? (
            <HomeSkeleton label={th("loadingHome")} />
          ) : isError ? (
            // Mascot-friendly failure: warm copy + one retry, never an error code.
            <ErrorState
              title={t("errorTitle")}
              body={t("errorBody")}
              retryLabel={t("errorRetry")}
              helpLabel={t("errorHelp")}
              onRetry={runs.reload}
            />
          ) : (
            <>
              <MissionCard mission={mission} hitTarget={density.hitTarget} />

              {/* Homework banner — ONLY when real homework exists (no empty banner). */}
              {density.showSecondary && hwCount > 0 && (
                <Link
                  href="/learner/homework"
                  style={{ minHeight: density.hitTarget }}
                  className="mb-3.5 flex items-center gap-4 rounded-[20px] border border-default bg-card px-[22px] py-[18px] shadow-card hover:border-primary-light"
                >
                  <span className="text-[34px]" aria-hidden>📸</span>
                  <span className="flex-1">
                    <span className="block font-heading text-[19px] font-bold text-ink">{t("homeworkHelper")}</span>
                    {/* No dueAt on HomeworkAssignment — count only, never a due time. */}
                    <span className="block text-[13.5px] text-muted">{t("homework.waiting", { count: hwCount })}</span>
                  </span>
                  <span className="grid size-[42px] place-items-center rounded-full bg-teal-600">
                    <ArrowRight className="size-5 text-white" aria-hidden />
                  </span>
                </Link>
              )}

              {density.showSecondary && (
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  {tiles.map((q) => (
                    <Link
                      key={q.href}
                      href={q.href}
                      style={{ minHeight: density.hitTarget }}
                      className="flex items-center gap-3.5 rounded-[18px] border border-subtle bg-card p-[18px] shadow-card hover:border-primary-light"
                    >
                      <span className="text-[30px]" aria-hidden>{q.emoji}</span>
                      <span>
                        <span className="block font-heading text-base font-semibold text-ink">{q.title}</span>
                        <span className="block text-[12.5px] text-muted-faint">{q.sub}</span>
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        {/* L3 rail — REAL quest trail (replaces the decorative 🏔️). Omitted
            entirely when there is nothing true to show. */}
        {isReady && showRail && (
          <div className="rounded-3xl border border-subtle bg-card p-6 shadow-card">
            <div className="mb-4 flex items-center gap-2.5">
              <span className="text-primary" aria-hidden>✦</span>
              <span className="font-heading text-lg font-bold text-ink">{t("trail.title")}</span>
            </div>
            {trail.length > 0 && (
              <ol className="flex flex-col gap-2.5">
                {trail.map(({ run, marker }) => (
                  <li key={run.id} className="flex items-center gap-3 rounded-[14px] bg-surface px-3.5 py-3">
                    <span
                      aria-hidden
                      className={cn(
                        "grid size-9 shrink-0 place-items-center rounded-full text-[15px] font-extrabold",
                        marker === "done" && "bg-emerald-50 text-emerald-600",
                        marker === "current" && "bg-primary/10 text-primary",
                        marker === "upcoming" && "bg-card text-muted-faint",
                      )}
                    >
                      {marker === "done" ? "✓" : marker === "current" ? "★" : "○"}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span
                        className={cn(
                          "block truncate text-sm",
                          marker === "current" ? "font-extrabold text-ink" : "font-bold text-muted",
                        )}
                      >
                        {run.title}
                      </span>
                      {marker === "current" ? (
                        <span className="block text-[12.5px] font-extrabold text-primary">{t("trail.youAreHere")}</span>
                      ) : (
                        <span className="sr-only">{marker === "done" ? t("trail.done") : t("trail.upNext")}</span>
                      )}
                    </span>
                  </li>
                ))}
              </ol>
            )}
            {/* Recent reward — the REAL earned title; omitted when none. */}
            {rewardTitle !== null && (
              <div className={cn("flex items-center gap-3 rounded-[14px] bg-surface p-3.5", trail.length > 0 && "mt-4")}>
                <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-amber-50 text-lg">🏅</span>
                <div className="text-sm font-extrabold text-ink">{t("trail.newReward", { name: rewardTitle })}</div>
              </div>
            )}
          </div>
        )}
      </div>

      {isReady && density.showTertiary && (
        <div className="mx-auto max-w-[1200px] px-6 pb-10 sm:px-8">
          <div className="flex items-center gap-3 rounded-[16px] border border-subtle bg-card px-5 py-3.5">
            <span className="grid size-[34px] shrink-0 place-items-center rounded-full bg-primary/10" aria-hidden>💜</span>
            <span className="text-sm font-semibold text-muted">{t("affirmation")}</span>
          </div>
        </div>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* L1 — mission card (doc 05 ladder via the shared resolver)           */
/* ------------------------------------------------------------------ */

function MissionCard({ mission, hitTarget }: { mission: LearnerMission<LessonRun>; hitTarget: number }) {
  const t = useTranslations("learner.home");

  // `homeworkFirst` is unreachable here: HomeworkAssignment carries no dueAt,
  // so homeworkDueImminently is never passed to the resolver. Any non-run
  // outcome falls through to the tutor chooser — an empty hero is forbidden.
  const run = mission.kind === "continue" || mission.kind === "start" ? mission.run : undefined;

  if (run) {
    return (
      <section className="my-4 overflow-hidden rounded-3xl border border-primary/20 bg-gradient-to-br from-primary/10 via-card to-card px-7 py-7">
        <div className="flex items-start justify-between gap-5">
          <div className="min-w-0">
            <div className="text-xs font-extrabold uppercase tracking-[0.1em] text-primary">{t("nextStepEyebrow")}</div>
            {/* G4c: step x/y and duration do NOT exist on LessonRun yet —
                render only title + tutor; eta/steps stay hidden until the
                fields ship on the wire. */}
            <h2 className="my-1.5 font-heading text-[34px] font-bold leading-tight text-ink">{run.title}</h2>
            <span className="inline-flex items-center gap-1.5 rounded-pill border border-subtle bg-card px-3 py-1 text-[13px] font-bold text-muted">
              <span aria-hidden>🤝</span> {t("mission.withTutor", { tutor: tutorName(run.tutorId) })}
            </span>
            <div className="mt-4">
              <Link
                href="/learner/stages"
                style={{ minHeight: hitTarget }}
                className="inline-flex items-center gap-2.5 rounded-pill bg-gradient-primary px-6 py-3.5 font-heading text-base font-semibold text-white shadow-purple"
              >
                {mission.kind === "continue" ? t("mission.continue") : t("mission.start", { title: run.title })}
                <ArrowRight className="size-[18px]" aria-hidden />
              </Link>
            </div>
            <Link
              href="/learner/stages"
              className="mt-1 inline-flex min-h-12 items-center text-[13px] font-bold text-primary hover:underline"
            >
              {t("mission.orDifferentTutor")}
            </Link>
          </div>
          <span className="shrink-0 text-[72px]" aria-hidden>📖</span>
        </div>
      </section>
    );
  }

  return (
    <section className="my-4 overflow-hidden rounded-3xl border border-primary/20 bg-gradient-to-br from-primary/10 via-card to-card px-7 py-7">
      <div className="flex items-start justify-between gap-5">
        <div className="min-w-0">
          <div className="text-xs font-extrabold uppercase tracking-[0.1em] text-primary">{t("nextStepEyebrow")}</div>
          <h2 className="my-1.5 font-heading text-[34px] font-bold leading-tight text-ink">{t("mission.pickTutor")}</h2>
          <p className="mb-4 text-[15px] text-muted">{t("mission.pickTutorBody")}</p>
          <Link
            href="/learner/stages"
            style={{ minHeight: hitTarget }}
            className="inline-flex items-center gap-2.5 rounded-pill bg-gradient-primary px-6 py-3.5 font-heading text-base font-semibold text-white shadow-purple"
          >
            {t("mission.pickTutorCta")}
            <ArrowRight className="size-[18px]" aria-hidden />
          </Link>
        </div>
        <span className="shrink-0 text-[72px]" aria-hidden>🧭</span>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* L3 helpers — trail + latest reward, from real reads only            */
/* ------------------------------------------------------------------ */

type TrailMarker = "done" | "current" | "upcoming";

/**
 * Completed → current (in_progress, else first ready) → remaining ready.
 * Capped at 4 with the current step kept in view (one done step of context
 * before it when the list overflows).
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
  if (ordered.length <= 4) return ordered;
  const currentIndex = ordered.findIndex((step) => step.marker === "current");
  const start =
    currentIndex === -1
      ? ordered.length - 4
      : Math.max(0, Math.min(currentIndex - 1, ordered.length - 4));
  return ordered.slice(start, start + 4);
}

/**
 * Most recently earned badge/milestone title, or null when the learner has
 * none — the caller omits the row entirely (never an empty reward row).
 */
function latestRewardTitle(
  rewards: LearnerRewards,
  badgeLabel: (key: string) => string,
): string | null {
  const at = (iso?: string) => {
    const parsed = iso ? Date.parse(iso) : Number.NaN;
    return Number.isNaN(parsed) ? 0 : parsed;
  };
  const candidates = [
    ...rewards.milestones.map((m) => ({ title: m.title, at: at(m.createdAt) })),
    ...rewards.badges.map((b) => ({ title: badgeLabel(b.key), at: at(b.earnedAt) })),
  ].filter((c) => c.title.trim().length > 0);
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.at - a.at);
  return candidates[0].title;
}
