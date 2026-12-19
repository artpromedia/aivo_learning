"use client";

/**
 * Tutor discovery, boards 1e and 1f (Aivo redesign W1 §7.3, handoff slice D3).
 * Section order matches the prototype exactly: Continue-with card, Made for
 * you, Recently visited, intent chips, then the whole 14-tutor team
 * (collapsible for younger/higher-support profiles, always open on ?all=1).
 *
 * Truthfulness rules:
 *   · The tutor list is the server's entitlement read ordered by the
 *     backend-authoritative shell registry, never a hand-written list.
 *   · "For you" badges come from REAL ready lesson runs; "Recent" from real
 *     run history. No invented recommendation reasons: a recommendation card's
 *     why line names the ready run that produced it, and the interest half of
 *     that line is the server's honest reasonCode (who put this interest
 *     here), never a guess about what the learner might enjoy.
 *   · Interest personalization requires resolution.state === "known". A
 *     pending, cached or forbidden profile read gets NO interest theming and
 *     NO interest controls: identity integrity comes first, and theming a
 *     surface for a learner we have not established is exactly the mistake the
 *     stop control exists to undo.
 *   · recCount is honored literally, including 0. An empty recommendation row
 *     is hidden, never padded with a card the profile did not ask for.
 *   · An "unavailable" presentation exists only when the wire marks a tutor
 *     unavailable (none does today, recorded in the dependency ledger);
 *     nothing is ever shown as resting without a real signal.
 *   · Registry failure renders the truthful recovery card (retry + real
 *     last-attempt time), never a fabricated catalog.
 *
 * Routing is load-bearing and singular vs plural carries it: a recommendation
 * or catalog card links to /learner/stages/{tutorId} (the PREVIEW), a resume
 * links to /learner/stage/{tutorId} (the lesson SHELL).
 */

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { getTutorShell } from "@aivo/lesson-shell/client";
import { SubjectIcon } from "@/components/learner/stage/SubjectIcon";
import { subjectKeyForTutor } from "@/components/learner/stage/subject-identity";
import { subjectDisplayName } from "@/lib/subjects/canonical";
import type { LessonRun, Result, Tutor } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { listLessonShellTutors } from "@/lib/api/lesson-shell";
import {
  actOnLearnerInterest,
  getLearnerInterests,
  interestEntryFor,
  usableInterestTheme,
  type LearnerInterestAction,
  type LearnerInterestsPayload,
  type LearnerInterestTheme,
} from "@/lib/api/learner-interests";
import { useResult } from "@/lib/api/useResult";
import { useLearnerPresentation } from "@/hooks/useLearnerPresentation";
import { useMediaFlag } from "@/hooks/useMediaFlag";
import { trackLearnerEvent } from "@/lib/learner-analytics";
import { TUTOR_IDS } from "@aivo/ui-state-contracts";
import { openHelp } from "@/lib/help";
import { EmptyState } from "@/components/states/EmptyState";
import {
  INTEREST_EMOJI,
  InterestControlSheet,
  type InterestActionOutcome,
  type InterestControlSubject,
} from "@/components/learner/discovery/InterestControlSheet";
import { LevelChip } from "@/components/learner/LevelChip";
import type { TutorLevel } from "@/lib/api";
import { effectiveReadiness, getTutorReadiness, PREPARATION_STATUS_KEYS, type TutorReadiness } from "@/lib/api/tutor-readiness";
import { TopicIntake } from "@/components/learner/TopicIntake";
import { useEffectiveAvailability } from "@/lib/api/useEffectiveAvailability";
import { availabilityNotice, tutorAvailabilityState, type AvailabilityResult } from "@/lib/api/effective-availability";
import { TutorAvailability } from "./TutorAvailability";
import { LearnerNextStep } from "./lesson-shell/LearnerNextStep";
import { registerForGrade, resolveLearnerOutcome, type LearnerRegister } from "@/lib/lesson-shell/learnerOutcome";
import { LearnerUiIcon, type LearnerUiIconName } from "@/components/learner/LearnerUiIcon";
import { SubjectsBrowser } from "@/components/learner/subjects/SubjectsBrowser";

const tutorTint = (id: string) => getTutorShell(id)?.tint ?? "var(--brand-wash)";

/**
 * The stand-in for "we deliberately did not ask". Same device
 * useLearnerPresentation uses for an inherited read: a settled Result that
 * stays in the loading state, so no interest content renders and no request
 * is made.
 */
const INTERESTS_NOT_ASKED: Result<LearnerInterestsPayload> = { status: "loading" };

/** Which confirmation line each control earns once the server has answered. */
const ACTION_NOTICE_KEY: Readonly<Record<LearnerInterestAction, string>> = {
  use: "savedUse",
  not_today: "savedNotToday",
  swap: "savedSwap",
  stop: "savedStop",
};

/** W1 §7.3.4: intent chip to canonical tutor (deterministic navigation). */
const INTENTS: { key: string; icon: LearnerUiIconName; tutorId: string }[] = [
  { key: "intentNumbers", icon: "numbers", tutorId: "nova" },
  { key: "intentRead", icon: "book", tutorId: "sage" },
  { key: "intentScience", icon: "microscope", tutorId: "spark" },
  { key: "intentMake", icon: "wrench", tutorId: "forge" },
  { key: "intentSpeak", icon: "hand", tutorId: "echo" },
  { key: "intentFeelings", icon: "heart", tutorId: "harmony" },
  { key: "intentPlanWork", icon: "calendar", tutorId: "compass" },
  { key: "intentMove", icon: "activity", tutorId: "vigor" },
  { key: "intentArt", icon: "palette", tutorId: "muse" },
];

/** Page notices whose copy offers "check again" (tutorAvailability.*). */
const RETRYABLE_NOTICES: ReadonlySet<string> = new Set(["unauthorized", "unavailable", "stale", "invalid"]);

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

type StagesClientProps = {
  learnerId: string;
  sessionUserId?: string | null;
  language?: string;
  subjectsEnabled?: boolean;
};

export function StagesClient(props: StagesClientProps) {
  // On a shared device, dispose of the previous learner's open sheet, notices
  // and pending callbacks before the next learner's first render.
  return <LearnerStages key={JSON.stringify([props.sessionUserId, props.learnerId])} {...props} />;
}

function LearnerStages({ learnerId, sessionUserId, subjectsEnabled = false }: StagesClientProps) {
  const ta = useTranslations("tutorAvailability");
  const t = useTranslations("learner.stages");
  const td = useTranslations("learner.discovery");
  const tc = useTranslations("common");
  const th = useTranslations("learner.lesson.homework");
  const tSubjects = useTranslations("learner.subjects");
  const tPaused = useTranslations("learner.lesson.servingPaused");
  const tSubject = useTranslations("subjectNames");
  const subjectForTutor = (tutorId: string, fallback?: string) => {
    const raw = subjectKeyForTutor(tutorId) ?? fallback ?? getTutorShell(tutorId)?.subject ?? tutorId;
    return subjectDisplayName(raw, tSubject);
  };
  const params = useSearchParams();
  const allView = params.get("all") === "1";
  const router = useRouter();
  const narrow = useMediaFlag("(max-width: 699px)", false);

  // The ONE seam between "what did the profile read say" and how this surface
  // presents itself. A pending, failed or forbidden read resolves to
  // cached_safe or safe_unknown, never to the least-supported rendering.
  const presentation = useLearnerPresentation(learnerId);
  const { ageBand, resolution } = presentation;
  const profile = presentation.learner;
  const gradeBand = profile?.status === "success" && profile.data?.id === learnerId ? profile.data.gradeBand || null : null;
  const availability = useEffectiveAvailability({ sessionUserId, learnerId, gradeBand }, profile?.status !== "loading" && !(profile?.status === "success" && profile.data && profile.data.id !== learnerId));

  const notice = availabilityNotice(availability.result);
  const tutors = useResult(() => api.listTutorsForLearner(learnerId), [learnerId]);
  const shellRegistry = useResult(() => listLessonShellTutors(learnerId), [learnerId]);
  const lessonServingPaused = shellRegistry.data?.lessonServing?.state === "paused";
  const runs = useResult(() => api.listLessonRuns(learnerId), [learnerId]);
  const levels = useResult(() => api.getLearnerLevels(learnerId), [learnerId]);
  // Readiness is learner-scoped and refreshed when the app becomes visible.
  const [readinessSnapshot, setReadinessSnapshot] = React.useState<{ learnerId: string; rows: TutorReadiness[] } | null>(null);
  React.useEffect(() => {
    let live = true;
    let request = 0;
    setReadinessSnapshot({ learnerId, rows: [] });
    const refresh = () => {
      const current = ++request;
      void getTutorReadiness(learnerId).then(({ rows }) => {
        if (live && current === request) setReadinessSnapshot({ learnerId, rows });
      });
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") refresh();
    };
    refresh();
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      live = false;
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [learnerId]);
  const readinessRows = React.useMemo(
    () => readinessSnapshot?.learnerId === learnerId ? readinessSnapshot.rows : [],
    [readinessSnapshot, learnerId],
  );
  const readinessByTutor = React.useMemo(
    () => new Map(readinessRows.map((r) => [r.tutorSlug, r] as const)),
    [readinessRows],
  );
  const levelByTutor = React.useMemo(
    () => new Map((levels.status === "success" ? levels.data ?? [] : []).map((l) => [l.tutorSlug, l])),
    [levels.status, levels.data],
  );
  const deliveryBandByTutor = React.useMemo(
    () => new Map([...levelByTutor.entries()].map(([slug, l]) => [slug, l.deliveryBand ?? null])),
    [levelByTutor],
  );
  const usage = useResult(() => api.getLearnerUsage(learnerId), [learnerId]);
  const [allOpen, setAllOpen] = React.useState(false);
  const [lastTriedAt, setLastTriedAt] = React.useState<Date | null>(null);
  React.useEffect(() => {
    if (tutors.status === "error" || tutors.status === "success") setLastTriedAt(new Date());
  }, [tutors.status]);

  const p = presentation.homePresentation({ narrow });
  const mode = p.mode;

  /* ---------------- interest personalization (D3) ---------------- */

  // Gate 1: the request itself. Personalization waits for identity integrity,
  // so outside "known" this surface does not even ask for the interest list.
  const personalizationAllowed = resolution.state === "known";
  const interestsRead = useResult<LearnerInterestsPayload>(
    () => (personalizationAllowed ? getLearnerInterests() : Promise.resolve(INTERESTS_NOT_ASKED)),
    [personalizationAllowed],
  );
  // The action POST answers with the whole re-ranked list, so it replaces the
  // read outright. That is what makes a "stop" visible in the same frame
  // instead of after a round trip nobody waited for.
  const [interestsAfterAction, setInterestsAfterAction] =
    React.useState<LearnerInterestsPayload | null>(null);
  React.useEffect(() => {
    if (!personalizationAllowed) setInterestsAfterAction(null);
  }, [personalizationAllowed]);

  const interestPayload =
    interestsAfterAction ?? (interestsRead.status === "success" ? interestsRead.data : undefined);
  const interests = interestPayload?.learnerId === learnerId ? interestPayload : undefined;
  // Gate 2: the render. Both gates are checked, so a stale payload left over
  // from a "known" frame can never theme a safe_unknown one.
  const theme: LearnerInterestTheme | null = personalizationAllowed
    ? usableInterestTheme(interests)
    : null;

  const [sheetSubject, setSheetSubject] = React.useState<InterestControlSubject | null>(null);
  const [actionNotice, setActionNotice] = React.useState<string | null>(null);

  const openInterestSheet = React.useCallback(() => {
    if (!theme) return;
    const entry = interestEntryFor(interests, theme.slug);
    setActionNotice(null);
    setSheetSubject({
      slug: theme.slug,
      label: theme.label,
      state: entry?.state ?? "active",
      active: entry?.active ?? true,
      reasonCode: entry?.reasonCode ?? theme.reasonCode,
    });
  }, [theme, interests]);

  const runInterestAction = React.useCallback(
    async (action: LearnerInterestAction): Promise<InterestActionOutcome> => {
      const subject = sheetSubject;
      if (!subject || !personalizationAllowed) return { ok: false };
      const res = await actOnLearnerInterest(subject.slug, action);
      if (res.status !== "success" || res.data?.learnerId !== learnerId) return { ok: false };
      const payload = res.data;
      setInterestsAfterAction(payload);
      const entry = interestEntryFor(payload, subject.slug);
      setSheetSubject({
        slug: subject.slug,
        label: subject.label,
        state: entry?.state ?? subject.state,
        active: entry?.active ?? false,
        reasonCode: entry?.reasonCode ?? subject.reasonCode,
      });
      // "use" on an interest an adult turned off succeeds and changes nothing
      // the learner can see. The sheet says so rather than closing on a lie.
      const stillOff = action === "use" && !(entry?.active ?? false);
      setActionNotice(
        stillOff
          ? null
          : td(`interest.${ACTION_NOTICE_KEY[action]}` as never, { interest: subject.label }),
      );
      return { ok: true, stillOff };
    },
    [sheetSubject, td, learnerId, personalizationAllowed],
  );

  const closeInterestSheet = React.useCallback(() => setSheetSubject(null), []);

  // Memoized so the derived rows below keep a stable identity between renders
  // (the interest sheet re-renders this tree on every action).
  const lessonRuns = React.useMemo(
    () => (runs.status === "success" ? (runs.data ?? []) : []),
    [runs.status, runs.data],
  );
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

  const discTitle = subjectsEnabled
    ? tSubjects("title")
    : mode === "low_verbal" || mode === "non_verbal"
      ? t("titleSimple")
      : ageBand === "prek2"
        ? t("titleYoung")
        : t("title");

  const collapsed = !allView && p.collapseCatalog && !allOpen;
  const tutorCols = narrow ? "1fr" : "repeat(3, 1fr)";
  const recCols = narrow ? "1fr" : "repeat(3, 1fr)";

  // recCount is the profile's answer, and 0 is a real answer. A profile that
  // asked for no recommendation cards gets none, and the row disappears rather
  // than being padded to look occupied. Deduplicate by subject and title so
  // multiple ready runs for the same subject never repeat identical cards (P5).
  const madeForYou = React.useMemo(() => {
    if (lessonServingPaused) return [];
    const seenSubject = new Set<string>();
    const seenTitle = new Set<string>();
    const out: LessonRun[] = [];
    for (const r of lessonRuns) {
      if (out.length >= p.recCount) break;
      if (r.status !== "ready" || r === inProgress) continue;
      const subjectId = subjectKeyForTutor(r.tutorId) ?? r.tutorId;
      const titleKey = (r.title ?? "").trim().toLowerCase();
      if (seenSubject.has(subjectId) || (titleKey && seenTitle.has(titleKey))) continue;
      seenSubject.add(subjectId);
      if (titleKey) seenTitle.add(titleKey);
      out.push(r);
    }
    return out;
  }, [lessonRuns, inProgress, p.recCount, lessonServingPaused]);

  // P5: surface at most ONE LearnerNextStep card for the page (the most relevant
  // non-ready outcome across unlocked subjects) instead of repeating one under every card.
  const pageNextStep = React.useMemo(() => {
    const priority: Record<string, number> = {
      unavailable: 1,
      limited_evidence: 2,
      bridge: 3,
      phase: 4,
      interrupted: 5,
      prek_not_observed: 6,
    };
    const reg = registerForGrade(gradeBand);
    let best: { tutorId: string; outcome: ReturnType<typeof resolveLearnerOutcome>; rank: number } | null = null;
    for (const tut of orderedTutors) {
      if (!tut.unlocked) continue;
      const r = readinessByTutor.get(tut.id);
      if (!r?.readinessV2) continue;
      const outcome = resolveLearnerOutcome({ readiness: r.readinessV2, register: reg });
      if (outcome.kind === "ready") continue;
      const rank = priority[outcome.kind] ?? 99;
      if (!best || rank < best.rank) {
        best = { tutorId: tut.id, outcome, rank };
      }
    }
    return best;
  }, [orderedTutors, readinessByTutor, gradeBand]);

  /* Report the reason the learner is actually shown, once per distinct row. */
  const reasonReported = React.useRef<string | null>(null);
  const shownReason = theme?.reasonCode ?? "ready_run";
  React.useEffect(() => {
    if (madeForYou.length === 0) {
      reasonReported.current = null;
      return;
    }
    const signature = `${shownReason}:${madeForYou.length}`;
    if (reasonReported.current === signature) return;
    reasonReported.current = signature;
    trackLearnerEvent("recommendation_reason_shown", {
      why: shownReason,
      count: madeForYou.length,
    });
  }, [madeForYou.length, shownReason]);

  return (
    <main
      id="main"
      className="min-h-[60vh]"
      style={{ background: "var(--learner-warm-page)" }}
    >
      <div
        className="mx-auto flex max-w-[1120px] flex-col"
        style={{ padding: `${narrow ? 16 : 26}px ${narrow ? 16 : 26}px 90px`, gap: p.vars.gap }}
      >
        {notice && (
          // Semantic state contract (doc 09): the notice names its state by
          // id, so a journey waits on the state, never on the copy.
          <div className="flex flex-wrap items-center gap-2.5">
            <p role="status" aria-live="polite" data-testid="tutors-availability-notice" data-state={notice}>
              {ta(notice)}
            </p>
            {/* These states' copy offers "check again": it must be a control
                the learner can actually press. */}
            {RETRYABLE_NOTICES.has(notice) && (
              <button
                type="button"
                data-testid="tutors-availability-retry"
                onClick={() => availability.retry()}
                className="min-h-12 px-4 font-extrabold focus-visible:outline"
              >
                {ta("retry")}
              </button>
            )}
          </div>
        )}
        {/* Header row: back, title, read aloud (W1 §7.3). */}
        <div className="flex items-center gap-3.5">
          <Link
            href="/learner"
            aria-label={t("backAria")}
            className="grid size-[64px] shrink-0 place-items-center rounded-full bg-white text-lg"
            style={{ border: "1.5px solid var(--learner-warm-control-border)" }}
          >
            <span aria-hidden>←</span>
          </Link>
          <h1
            className="min-w-0 flex-1 font-heading font-semibold"
            style={{ fontSize: p.vars.h2, color: "var(--learner-warm-ink)" }}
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
            className="grid size-[64px] shrink-0 place-items-center rounded-full bg-white text-lg"
            style={{ border: "1.5px solid var(--learner-warm-control-border)" }}
          >
                <LearnerUiIcon name="volume" className="size-4" />
          </button>
        </div>
        {/* FX04: bring your own topic (hidden until BX03 intake is live). */}
        {!lessonServingPaused && <TopicIntake learnerId={learnerId} compact />}
        {lessonServingPaused && (
          <section role="status" data-testid="lesson-serving-paused" className="rounded-2xl border border-teal-200 bg-teal-50 px-4 py-3">
            <h2 className="font-bold text-teal-950">{tPaused("title")}</h2>
            <p className="text-sm font-semibold text-teal-900">{tPaused("savedWork")}</p>
          </section>
        )}

        {/* Weekly usage limit: a real entitlement read, only when limited. */}
        {usage.status === "success" && usage.data?.usageLimited && usage.data.remainingSeconds != null && (
          <div
            role="status"
            className="flex items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3 text-sm"
            style={{ border: "1px solid var(--learner-warm-card-border)" }}
          >
            <span className="font-semibold" style={{ color: "var(--learner-warm-ink)" }}>
              {Math.max(0, Math.floor(usage.data.remainingSeconds / 60)) > 0
                ? t("minutesLeft", { count: Math.floor(usage.data.remainingSeconds / 60) })
                : t("minutesNone")}
            </span>
            {usage.data.resetsAt && (
              <span className="text-xs" style={{ color: "var(--learner-warm-ink-soft)" }} data-visual-mask>
                {t("minutesResets", { date: new Date(usage.data.resetsAt).toLocaleDateString() })}
              </span>
            )}
          </div>
        )}

        {/* Loading skeleton (W1 §7.3 discLoading). */}
        {tutors.status === "loading" && (
          <div role="status" aria-label={t("loadingTutors")} data-testid={TUTOR_IDS.rootFor("loading")} data-state="loading">
            <div className="grid gap-3" style={{ gridTemplateColumns: recCols }}>
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className="h-[104px] animate-pulse"
                  style={{
                    borderRadius: 8,
                    background: "var(--learner-warm-stage-idle)",
                    opacity: 0.5,
                  }}
                />
              ))}
            </div>
            <p
              className="mt-3 text-center text-sm font-bold"
              style={{ color: "var(--learner-warm-ink-soft)" }}
            >
              {t("loadingTutors")}
            </p>
          </div>
        )}

        {/* Registry unavailable (W1 §7.3 discEmpty): truthful recovery. */}
        {tutors.status === "error" && (
          <div
            role="alert"
            aria-live="polite"
            data-testid={TUTOR_IDS.rootFor("registry-unavailable")}
            data-state="registry-unavailable"
            className="mx-auto flex w-full max-w-[520px] flex-col items-center gap-3 bg-white px-6 py-[34px] text-center"
            style={{
              borderRadius: 8,
              border: "1px solid var(--learner-warm-card-border)",
            }}
          >
            <img src={ageBand === "g912" ? "/assets/cloud-coach/teen.svg" : "/assets/cloud-coach/presenting.svg"} alt="" aria-hidden className="h-[76px] w-auto" />
            <h2 className="font-heading text-xl font-semibold" style={{ color: "var(--learner-warm-ink)" }}>
              {t("registryDownTitle")}
            </h2>
            <p
              className="max-w-[380px] text-sm font-semibold leading-relaxed"
              style={{ color: "var(--learner-warm-ink-soft)" }}
            >
              {t("registryDownBody")}
            </p>
            <div className="mt-1 flex flex-wrap justify-center gap-2.5">
              <button
                type="button"
                data-testid={TUTOR_IDS.retry}
                onClick={tutors.reload}
                className="inline-flex min-h-12 items-center rounded-input px-6 text-sm font-extrabold text-white"
                style={{ background: "var(--brand-600)" }}
              >
                {tc("actions.tryAgain")}
              </button>
              <button
                type="button"
                onClick={() => openHelp()}
                className="inline-flex min-h-12 items-center rounded-input bg-white px-6 text-sm font-extrabold"
                style={{
                  border: "1.5px solid var(--learner-warm-control-border)",
                  color: "var(--learner-warm-ink-soft)",
                }}
              >
                {t("tellGrownup")}
              </button>
            </div>
            {lastTriedAt && (
              <p className="text-xs font-semibold" style={{ color: "var(--learner-warm-ink-soft)" }} data-visual-mask>
                {t("lastTried", { time: lastTriedAt.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) })}
              </p>
            )}
          </div>
        )}

        {tutors.status === "success" && (tutors.data?.length ?? 0) === 0 && (
          <div role="status" data-testid={TUTOR_IDS.rootFor("empty")} data-state="empty">
            <EmptyState title={t("empty")} body={t("emptyBody")} illustration="coach" />
          </div>
        )}

        {tutors.status === "success" && (tutors.data?.length ?? 0) > 0 && (
          <div className="contents" data-testid={TUTOR_IDS.rootFor("ready")} data-state="ready">
            {/* 1 · Continue with… (W1 §7.3 body §1), a real in-progress run.
                The resume link is the SHELL route (singular "stage"). */}
            {inProgress && (
              <section aria-label={t("continueWith")}>
                <h3 className="mb-2 font-heading font-semibold" style={{ fontSize: p.vars.h3, color: "var(--learner-warm-ink)" }}>
                  {t("continueWith")}
                </h3>
                <Link
                  href={`/learner/stage/${inProgress.tutorId}`}
                  className="flex min-h-16 w-full items-center gap-4 bg-white p-4 shadow-[0_6px_18px_rgb(var(--brand-600-rgb)/0.10)]"
                  style={{ borderRadius: 8, border: "1.5px solid var(--stage-color-coachBorder, var(--brand-200))" }}
                >
                  <span
                    aria-hidden
                    className="flex size-[60px] shrink-0 items-center justify-center rounded-xl border border-subtle bg-surface text-ink"
                  >
                    <SubjectIcon tutorId={inProgress.tutorId} className="size-7" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-base font-extrabold" style={{ color: "var(--learner-warm-ink)" }}>
                      {subjectForTutor(inProgress.tutorId, inProgress.subject)} · {inProgress.title}
                    </span>
                    <span className="block text-sm font-semibold" style={{ color: "var(--learner-warm-ink-soft)" }}>
                      {t("continueMeta")}
                    </span>
                  </span>
                  <span
                    data-testid={TUTOR_IDS.startCta}
                    data-cta-kind="continue"
                    className="inline-flex min-h-12 shrink-0 items-center rounded-input px-5 text-sm font-extrabold text-white"
                    style={{ background: "var(--brand-600)" }}
                  >
                    {t("continueChip")}
                  </span>
                </Link>
              </section>
            )}

            {/* 2 · Made for you (board 1e), from real ready runs. Hidden
                outright when the profile asked for no cards or none are
                ready: an empty row is never padded. */}
            {madeForYou.length > 0 && (
              <section aria-label={t("madeToday")} data-testid="made-for-you">
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <h3 className="font-heading font-semibold" style={{ fontSize: p.vars.h3, color: "var(--learner-warm-ink)" }}>
                    {t("madeToday")}
                  </h3>
                  {/* Only when an interest is genuinely in rotation for a
                      learner whose profile read landed. */}
                  {theme && (
                    <span
                      data-testid="interest-theme-chip"
                      className="inline-flex items-center gap-1.5 rounded-input px-3 py-1 text-xs font-extrabold"
                      style={{ background: "var(--brand-wash)", color: "var(--brand-800)" }}
                    >
                      {INTEREST_EMOJI[theme.slug] && <span aria-hidden>{INTEREST_EMOJI[theme.slug]}</span>}
                      {td("themeChip", { interest: theme.label })}
                    </span>
                  )}
                </div>
                {/* What the last interest control actually did. Empty until a
                    server answer says otherwise. */}
                <p
                  role="status"
                  aria-live="polite"
                  data-testid="interest-action-notice"
                  className="mb-2 min-h-[1.1rem] text-xs font-bold"
                  style={{ color: "var(--learner-warm-ink-soft)" }}
                >
                  {personalizationAllowed && actionNotice}
                </p>
                <div className="grid gap-3" style={{ gridTemplateColumns: madeForYou.length > 1 ? recCols : "1fr" }}>
                  {madeForYou.map((run) => (
                    <MadeForYouCard
                      key={run.id}
                      run={run}
                      radius={8}
                      hitTarget={p.vars.hitTarget}
                      theme={theme}
                      sheetOpen={sheetSubject !== null}
                      onOpenInterestSheet={openInterestSheet}
                    />
                  ))}
                </div>
              </section>
            )}

            {subjectsEnabled ? (
              !lessonServingPaused && (
                <>
                  {pageNextStep && (
                    <div className="mb-3">
                      <LearnerNextStep
                        outcome={pageNextStep.outcome}
                        availableActions={["practice", "start_lesson", "request_adult_help", "check_later", ...(learnerId ? ["baseline" as const] : [])]}
                        onAction={(action) => {
                          if (action === "request_adult_help") openHelp();
                          else if (action === "baseline" && learnerId) router.push(`/learner/baseline?learnerId=${encodeURIComponent(learnerId)}`);
                          else router.push(`/learner/stages/${pageNextStep.tutorId}`);
                        }}
                      />
                    </div>
                  )}
                  <SubjectsBrowser
                    embedded
                    learnerId={learnerId}
                    gradeBand={gradeBand}
                    ageBand={ageBand}
                    deliveryBandByTutor={deliveryBandByTutor}
                    tutors={orderedTutors}
                    availability={availability.result}
                    readinessByTutor={readinessByTutor}
                  />
                </>
              )
            ) : (
              <>
                {/* 3 · Recently visited (W1 §7.3 body §3). */}
                {!lessonServingPaused && p.showRecentlyVisited && recents.length > 0 && (
                  <section aria-label={t("recent")}>
                    <h3 className="mb-2 font-heading font-semibold" style={{ fontSize: p.vars.h3, color: "var(--learner-warm-ink)" }}>
                      {t("recent")}
                    </h3>
                    <div className="flex gap-2.5 overflow-x-auto pb-1">
                      {recents.map((run) => (
                        <Link
                          key={run.id}
                          href={`/learner/stages/${run.tutorId}`}
                          className="inline-flex min-h-16 flex-none items-center gap-2.5 rounded-input bg-white py-2 pl-2 pr-4 text-sm font-extrabold"
                          style={{
                            border: "1.5px solid var(--learner-warm-card-border)",
                            color: "var(--learner-warm-ink)",
                          }}
                        >
                          <span
                            aria-hidden
                            className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-subtle bg-surface text-ink"
                          >
                            <SubjectIcon tutorId={run.tutorId} className="size-4" />
                          </span>
                          {subjectForTutor(run.tutorId, run.subject)}
                          <span className="text-xs font-bold" style={{ color: "var(--learner-warm-ink-soft)" }} data-visual-mask>
                            {relativeDay(run.completedAt ?? run.startedAt)}
                          </span>
                        </Link>
                      ))}
                    </div>
                  </section>
                )}

                {/* 4 · What do you want to do? (W1 §7.3 body §4). */}
                {!lessonServingPaused && p.showIntentChips && (
                  <section aria-label={t("intentsAria")}>
                    <h3 className="mb-2 font-heading font-semibold" style={{ fontSize: p.vars.h3, color: "var(--learner-warm-ink)" }}>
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
                              className="inline-flex min-h-16 items-center gap-2 rounded-input px-4 text-sm font-extrabold transition-transform hover:-translate-y-px"
                              style={{
                                background: shell?.tint ?? "var(--brand-wash)",
                                border: `1.5px solid ${shell?.color ?? "var(--brand-600)"}55`,
                                color: "var(--learner-warm-ink)",
                              }}
                            >
                              <LearnerUiIcon name={intent.icon} className="size-5" />
                              {t(intent.key as never)}
                            </Link>
                          );
                        },
                      )}
                    </div>
                  </section>
                )}

                {/* 5 · Subject catalog (P5: single page-level LearnerNextStep instead of repeating under every card). */}
                {!lessonServingPaused && <section aria-label={td("catalogTitle")} data-testid="tutor-catalog">
                  <div className="mb-2 flex flex-wrap items-baseline justify-between gap-3">
                    <h3 className="font-heading font-semibold" style={{ fontSize: p.vars.h3, color: "var(--learner-warm-ink)" }}>
                      {td("catalogTitle")}
                    </h3>
                    <span className="text-xs font-bold" style={{ color: "var(--learner-warm-ink-soft)" }}>
                      {td("catalogNote", { count: orderedTutors.length })}
                    </span>
                  </div>
                  {pageNextStep && (
                    <div className="mb-3">
                      <LearnerNextStep
                        outcome={pageNextStep.outcome}
                        availableActions={["practice", "start_lesson", "request_adult_help", "check_later", ...(learnerId ? ["baseline" as const] : [])]}
                        onAction={(action) => {
                          if (action === "request_adult_help") openHelp();
                          else if (action === "baseline" && learnerId) router.push(`/learner/baseline?learnerId=${encodeURIComponent(learnerId)}`);
                          else router.push(`/learner/stages/${pageNextStep.tutorId}`);
                        }}
                      />
                    </div>
                  )}
                  {collapsed ? (
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => setAllOpen(true)}
                        className="inline-flex min-h-16 items-center rounded-input bg-white px-5 text-sm font-extrabold"
                        style={{
                          border: "1.5px solid var(--learner-warm-control-border)",
                          color: "var(--stage-color-accent, var(--brand-700))",
                        }}
                      >
                        {td("seeAll", { count: orderedTutors.length })}
                      </button>
                    </div>
                  ) : (
                    <div className="grid gap-3" style={{ gridTemplateColumns: tutorCols }}>
                      {orderedTutors.map((tut) => (
                        <TutorCard
                          key={tut.id}
                          tutor={tut}
                          availability={availability.result}
                          promise={promiseFor(tut.id)}
                          forYou={readyTutorIds.has(tut.id)}
                          recent={recentTutorIds.has(tut.id)}
                          radius={8}
                          level={levelByTutor.get(tut.id)}
                          readiness={readinessByTutor.get(tut.id)}
                          register={registerForGrade(gradeBand)}
                          learnerId={learnerId}
                        />
                      ))}
                    </div>
                  )}
                </section>}
              </>
            )}

            {/* Homework mode entry: never entitlement-gated (a mode, not a tutor). */}
            <Link
              href="/learner/homework"
              className="flex min-h-16 items-center gap-4 rounded-lg px-5 py-4 transition-transform hover:-translate-y-0.5"
              style={{
                border: "1px solid var(--stage-color-border, var(--learner-warm-card-border))",
                background: "var(--stage-color-card, var(--surface))",
              }}
            >
              <span
                aria-hidden
                className="grid size-[54px] shrink-0 place-items-center rounded-lg bg-white"
                style={{ border: "1px solid var(--stage-color-border, var(--learner-warm-card-border))" }}
              >
                <LearnerUiIcon name="backpack" className="size-7" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-heading text-lg font-semibold" style={{ color: "var(--stage-color-ink, var(--learner-warm-ink))" }}>
                  {th("title")}
                </span>
                <span className="block text-sm font-semibold" style={{ color: "var(--stage-color-muted, var(--learner-warm-ink-soft))" }}>
                  {th("promise")}
                </span>
              </span>
            </Link>
          </div>
        )}
      </div>

      {/* One sheet for the one interest the row is themed with. Escape, the
          close button and the backdrop all leave that interest untouched. */}
      {personalizationAllowed && sheetSubject && (
        <InterestControlSheet
          open
          interest={sheetSubject}
          onClose={closeInterestSheet}
          onAction={runInterestAction}
        />
      )}
    </main>
  );
}

/* ------------------------------------------------------------------ */
/* Cards                                                               */
/* ------------------------------------------------------------------ */

/**
 * A "Made for you" card (board 1e).
 *
 * The card is NOT one big link: the overflow control is a real button and a
 * button inside a link is not a thing browsers or assistive technology can
 * make sense of. The preview link owns navigation, the overflow button owns
 * the interest controls, and both are reachable by keyboard in that order.
 *
 * The why line is assembled from what is actually known:
 *   · this run is ready, which is the whole reason the card exists, and
 *   · when an interest is in rotation, WHO put that interest there, from the
 *     server's reasonCode.
 * Neither half is a guess, and when there is no interest the second half is
 * simply absent rather than replaced with something friendlier.
 */
function MadeForYouCard({
  run,
  radius,
  hitTarget,
  theme,
  sheetOpen,
  onOpenInterestSheet,
}: {
  run: LessonRun;
  radius: number;
  /** The register's minimum interactive target. Board 1e's sizes are floors. */
  hitTarget: number;
  theme: LearnerInterestTheme | null;
  sheetOpen: boolean;
  onOpenInterestSheet: () => void;
}) {
  const td = useTranslations("learner.discovery");
  const tSubject = useTranslations("subjectNames");
  const shell = getTutorShell(run.tutorId);
  const rawSubject = subjectKeyForTutor(run.tutorId) ?? run.subject ?? shell?.subject ?? "";
  const subjectLabel = rawSubject ? subjectDisplayName(rawSubject, tSubject) : "";

  return (
    <article
      data-testid="made-for-you-card"
      className="relative flex items-start gap-3 bg-white p-3.5 shadow-[0_2px_8px_rgba(31,27,22,0.05)]"
      style={{ borderRadius: radius, border: "1px solid var(--learner-warm-card-border)" }}
    >
      {/* Board 1e puts the overflow control at the card's top right. It exists
          only when there is an interest to control. */}
      {theme && (
        <button
          type="button"
          onClick={onOpenInterestSheet}
          aria-label={td("interest.trigger")}
          aria-haspopup="dialog"
          aria-expanded={sheetOpen}
          data-testid="interest-overflow"
          className="absolute right-2.5 top-2.5 grid place-items-center rounded-full bg-white text-lg leading-none"
          style={{
            // Board 1e draws it at 36px; a register that asks for bigger
            // targets wins, because the board size is a floor, not a cap.
            width: Math.max(36, hitTarget),
            height: Math.max(36, hitTarget),
            border: "1px solid var(--learner-warm-control-border)",
            color: "var(--learner-warm-ink-soft)",
          }}
        >
          <span aria-hidden>⋯</span>
        </button>
      )}

      <span
        aria-hidden
        className="flex size-[46px] shrink-0 items-center justify-center rounded-xl border border-subtle bg-surface text-ink"
      >
        <SubjectIcon subjectKey={rawSubject} tutorId={run.tutorId} className="size-6" />
      </span>

      <div className="min-w-0 flex-1 pr-9">
        <h4 className="text-sm font-extrabold" style={{ color: "var(--learner-warm-ink)" }}>
          {run.title}
        </h4>
        <p className="text-xs font-semibold" style={{ color: "var(--learner-warm-ink-soft)" }}>
          {subjectLabel}
        </p>

        <p
          data-testid="made-for-you-why"
          className="mt-2 rounded-lg px-2.5 py-2 text-xs font-semibold leading-snug"
          style={{ background: "var(--learner-warm-soft-bg)", color: "var(--learner-warm-ink-soft)" }}
        >
          <span className="font-extrabold">{td("why.label")}</span> {td("why.readyRun")}
          {/* Interest attribution, only from the server's own reasonCode. */}
          {theme?.reasonCode
            ? ` ${td(`why.interest.${theme.reasonCode}` as never, { interest: theme.label })}`
            : ""}
        </p>

        <Link
          href={`/learner/stages/${run.tutorId}`}
          aria-label={td("previewAria", { name: subjectLabel })}
          onClick={() => trackLearnerEvent("recommendation_accepted", { tutor: run.tutorId })}
          className="mt-2.5 inline-flex items-center rounded-input bg-white px-4 text-sm font-extrabold"
          style={{
            minHeight: Math.max(48, hitTarget),
            border: `1.5px solid ${shell?.color ?? "var(--brand-600)"}55`,
            color: shell?.color ?? "var(--brand-600)",
          }}
        >
          {td("preview")} <span aria-hidden>&nbsp;→</span>
        </Link>
      </div>
    </article>
  );
}

export function TutorCard({
  tutor,
  promise,
  forYou,
  recent,
  radius,
  level,
  readiness,
  register,
  learnerId,
  availability = { status: "loading" },
}: {
  tutor: Tutor;
  promise: string;
  forYou: boolean;
  recent: boolean;
  radius: number;
  level?: TutorLevel;
  /** FX04: server readiness; absent = no claim either way. */
  readiness?: TutorReadiness;
  register?: LearnerRegister | null;
  learnerId?: string;
  availability?: AvailabilityResult;
}) {
  const t = useTranslations("learner.stages");
  const td = useTranslations("learner.discovery");
  const tSubject = useTranslations("subjectNames");
  const shell = getTutorShell(tutor.id);
  const locked = !tutor.unlocked;
  const rawSubject = subjectKeyForTutor(tutor.id) ?? tutor.subject ?? shell?.subject ?? "";
  const subjectLabel = rawSubject ? subjectDisplayName(rawSubject, tSubject) : "";

  const badge = locked
    ? { text: t("badgeAskUnlock"), fg: "var(--learner-warm-ink-soft)", bg: "var(--learner-warm-soft-bg)" }
    : forYou
      ? { text: t("badgeForYou"), fg: "var(--brand-800)", bg: "var(--brand-wash)" }
      : recent
        ? { text: t("badgeRecent"), fg: "var(--brand-800)", bg: "var(--brand-wash)" }
        : null;

  const tr = useTranslations("learner.readiness");
  // FX04: "preparing" never taps through to the no_lesson_for_grade state;
  // "none" stays visible and honest with the existing "See why" verb.
  const readinessState = readiness ? effectiveReadiness(readiness) : undefined;
  const preparation = readiness?.readinessV2?.preparation;
  const notReady = !locked && (readinessState === "unavailable" || readinessState === "preparing");
  // Onboarding decision 5 (docs/onboarding/dob-grade-wire-contract.md):
  // placement is deferred — the lesson serves at the enrolled grade's entry
  // level, so the line says that honestly instead of claiming a measured
  // level ("Next: …"). Never a block.
  const placementDeferred = !!readiness?.readinessV2?.reasons.includes("placement_deferred");
  const readinessLine = locked || !readiness
    ? null
    : readinessState === "practice_only"
      ? tr("practiceOnly")
      : notReady
        ? preparation
          ? tr(PREPARATION_STATUS_KEYS[preparation.status])
          : tr("notReadyAtLevel")
          : placementDeferred
            ? tr("placementDeferred")
            : readiness.nextLessonTitle
            ? readiness.nextBasis === "learner_evidence"
              ? tr("nextLesson", { title: readiness.nextLessonTitle })
              : tr("startsWith", { title: readiness.nextLessonTitle })
            : null;

  const verb = locked || readinessState === "unavailable"
    ? t("verbSeeWhy")
    : forYou || recent
      ? t("verbJumpBack")
      : t("verbMeet", { name: subjectLabel });

  return (
    <div className="min-w-0 space-y-2">
    <Link
      href={`/learner/stages/${tutor.id}`}
      data-readiness={readinessState}
      data-availability={tutorAvailabilityState(availability, tutor.id)}
      data-testid={`tutors-card-${tutor.id}`}
      aria-label={locked ? t("cardLocked", { name: subjectLabel, subject: subjectLabel }) : t("cardAria", { name: subjectLabel, subject: subjectLabel })}
      className="flex min-h-16 items-start gap-3 p-3.5 text-left transition-shadow hover:shadow-[0_8px_22px_rgba(31,27,22,0.10)]"
      style={{
        borderRadius: radius,
        border: "1px solid var(--learner-warm-card-border)",
        background: locked ? "var(--learner-warm-soft-bg)" : "var(--stage-color-card, var(--surface))",
      }}
    >
      <span
        aria-hidden
        className="flex size-14 shrink-0 items-center justify-center rounded-xl border border-subtle bg-surface text-ink"
        style={{ opacity: locked ? 0.55 : undefined }}
      >
        <SubjectIcon subjectKey={rawSubject} tutorId={tutor.id} className="size-7" />
      </span>
      <span className="min-w-0 flex-1">
        {/* A page-wide status (loading / unauthorized / unavailable) is said
            once, in the page notice above; the tile keeps its state id. */}
        <TutorAvailability result={availability} tutorKey={tutor.id} pageStatusCopy={false} />
        <span className="flex items-center gap-2">
          <span className="text-base font-extrabold" style={{ color: "var(--learner-warm-ink)" }}>
            {subjectLabel}
          </span>
          {badge && (
            <span
              className="rounded-input px-2 py-0.5 text-xs font-extrabold uppercase"
              style={{ color: badge.fg, background: badge.bg }}
            >
              {badge.text}
            </span>
          )}
        </span>
        <span className="block text-xs font-semibold leading-snug" style={{ color: "var(--learner-warm-ink-soft)" }}>
          {promise}
        </span>
        {level && !locked && <LevelChip level={level} />}
        {readinessLine && (
          <span
            data-testid={`tutors-card-${tutor.id}-readiness-${readiness!.readiness}`}
            className="mt-1 block text-xs font-bold"
            style={{ color: "var(--learner-warm-ink-soft)" }}
          >
            {readinessLine}
          </span>
        )}
        {/* Entitlement state contract (doc 03/09): exactly ONE of
            tutors-card-<slug>-unlocked / -locked mounts per card — an
            invisible hook on the EXISTING verb line, mobile testID parity. */}
        <span
          data-testid={`tutors-card-${tutor.id}-${locked ? "locked" : "unlocked"}`}
          className="mt-1 block text-xs font-extrabold"
          style={{ color: locked ? "var(--learner-warm-ink-soft)" : shell?.color ?? "var(--brand-600)" }}
        >
          <>{verb} <span aria-hidden>→</span></>
        </span>
      </span>
    </Link>
    </div>
  );
}
