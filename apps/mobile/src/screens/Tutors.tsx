import * as React from "react";
import { AppState, View, Pressable, ScrollView, StyleSheet } from "react-native";
import { Text } from "../components/ApprovedType";
import { getTutorShell } from "@aivo/lesson-shell/client";
import { C, FONT, RADIUS, shadow } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Learner, LearnerUsageInfo, LessonRun, Tutor, TutorLevel } from "@mobile/shared";
import { describeLevel } from "@aivo/learner-ui/level-vocabulary";
import { listLessonShellTutors } from "@/lib/api/lesson-shell";
import type { TutorShellDefinition } from "@aivo/lesson-shell/client";
import { useApp, useLearnerApiId, useRouteIntent, useSessionUserId } from "@mobile/AppContext";
import { navIntent } from "@mobile/routeParity";
import { useData } from "@mobile/useData";
import { tutorCardEntitlementTestId } from "@mobile/lib/tutorEntitlement";
import { Icon } from "@mobile/icons";
import { useTranslations, useLocale } from "@mobile/i18n";
import { relativeDay } from "@mobile/presentation";
import { speak } from "@mobile/speak";
import { EmptyState } from "@mobile/components/StateKit";
import { effectiveReadiness, getTutorReadiness, PREPARATION_STATUS_KEYS, type TutorReadiness } from "@/lib/api/tutor-readiness";
import { learnerHomePresentation } from "@/components/home/contract";
import { useLearnerPresentationResolution } from "@mobile/presentationResolution";
import { useEffectiveAvailability } from "@/lib/api/useEffectiveAvailability";
import { availabilityNotice } from "@/lib/api/effective-availability";
import { NativeTutorAvailability } from "@mobile/components/NativeTutorAvailability";
import { LearnerNextStepNative } from "@mobile/components/LearnerNextStepNative";
import { registerForGrade, resolveLearnerOutcome } from "@/lib/lesson-shell/learnerOutcome";
import { ScanTarget } from "@mobile/components/SwitchScan";
import { DirArrow } from "@mobile/components/DirArrow";
import { CloudCoachArt } from "@mobile/components/CloudCoachArt";
import { SubjectIconBox } from "@mobile/components/learner-stage/SubjectIconNative";
import { SubjectsBrowserNative } from "@mobile/components/learner-stage/SubjectsBrowserNative";
import { subjectKeyForTutor } from "@/components/learner/stage/subject-identity";
import { subjectDisplayName } from "@/lib/subjects/canonical";
import { useLearnerProfile } from "@mobile/learnerProfile";

/** W1 §7.3.4 · intent chip → canonical tutor (same deterministic mapping as
 *  web StagesClient; colors/identity still resolve through the registry). */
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

export function Tutors({
  tablet,
  subjectsEnabled = process.env.EXPO_PUBLIC_AIVO_FEATURE_LEARNER_SUBJECTS_V1 === "true",
}: {
  tablet?: boolean;
  subjectsEnabled?: boolean;
}) {
  return <TutorsCatalog tablet={tablet} subjectsEnabled={subjectsEnabled} />;
}

function TutorsCatalog({ tablet, subjectsEnabled = false }: { tablet?: boolean; subjectsEnabled?: boolean }) {
  const { navigate } = useApp();
  const t = useTranslations("learner.stages");
  const tSubjects = useTranslations("learner.subjects");
  const tSubject = useTranslations("subjectNames");
  const th = useTranslations("learner.lesson.homework");
  const subjectForTutor = (tutorId: string, fallback?: string) => {
    const raw = subjectKeyForTutor(tutorId) ?? fallback ?? getTutorShell(tutorId)?.subject ?? tutorId;
    return subjectDisplayName(raw, tSubject);
  };
  // Rec verbs are shared with the home "Made for you" cards (learner.home.*).
  const tHome = useTranslations("learner.home");
  const { locale } = useLocale();
  const sessionUserId = useSessionUserId();
  const learnerId = useLearnerApiId() ?? "";
  const ta = useTranslations("tutorAvailability");
  const tr = useTranslations();
  const tp = useTranslations("learner.progress");

  // /learner/stages?all=1 (ADR 0021): the intent's query is consumed here -
  // the all-tutors catalog opens expanded, collapse bypassed (web parity).
  const intent = useRouteIntent("tutors");
  const allView = intent?.query.all === "1";

  const learner = useData<Learner | undefined>(() => api.getLearner(learnerId), [learnerId], undefined as never);
  const gradeBand = learner.status === "success" && learner.data?.id === learnerId ? learner.data.gradeBand || null : null;
  const availability = useEffectiveAvailability({ sessionUserId, learnerId, gradeBand }, !!learnerId && learner.status !== "loading" && !(learner.status === "success" && learner.data && learner.data.id !== learnerId));
  const notice = availabilityNotice(availability.result);
  const tutors = useData<Tutor[]>(() => api.listTutorsForLearner(learnerId), [learnerId], []);
  const shellRegistry = useData<{ tutors: TutorShellDefinition[]; homework: TutorShellDefinition; lessonServing?: { state: "paused"; code: "lesson_generation_paused"; retryable: true } } | undefined>(
    () => listLessonShellTutors(learnerId),
    [learnerId],
    undefined as never,
  );
  const lessonServingPaused = shellRegistry.data?.lessonServing?.state === "paused";
  const runs = useData<LessonRun[]>(() => api.listLessonRuns(learnerId), [learnerId], []);
  // FX02: per-tutor level from BX04 (server-derived from progress toward grade).
  const levels = useData<TutorLevel[]>(() => api.getLearnerLevels(learnerId), [learnerId], []);
  const levelByTutor = React.useMemo(
    () => new Map((levels.status === "success" ? levels.data ?? [] : []).map((l) => [l.tutorSlug, l])),
    [levels.status, levels.data],
  );
  const deliveryBandByTutor = React.useMemo(
    () => new Map([...levelByTutor.entries()].map(([slug, l]) => [slug, l.deliveryBand ?? null])),
    [levelByTutor],
  );
  // Readiness is scoped to this learner and refreshed when the app resumes.
  const [readinessSnapshot, setReadinessSnapshot] = React.useState<{ learnerId: string; rows: TutorReadiness[] } | null>(null);
  React.useEffect(() => {
    let live = true;
    let request = 0;
    setReadinessSnapshot({ learnerId, rows: [] });
    const refresh = () => {
      const current = ++request;
      void getTutorReadiness(learnerId).then((result) => {
        if (live && current === request) setReadinessSnapshot({ learnerId, rows: result.status === "ok" ? result.rows : [] });
      });
    };
    refresh();
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") refresh();
    });
    return () => { live = false; sub.remove(); };
  }, [learnerId]);
  const readinessRows = React.useMemo(() => readinessSnapshot?.learnerId === learnerId ? readinessSnapshot.rows : [], [readinessSnapshot, learnerId]);
  const readinessByTutor = React.useMemo(() => new Map(readinessRows.map((r) => [r.tutorSlug, r] as const)), [readinessRows]);
  const trd = useTranslations("learner.readiness");
  // Weekly usage limit · real entitlement read, surfaced only when limited.
  const usage = useData<LearnerUsageInfo | undefined>(() => api.getLearnerUsage(learnerId), [learnerId], undefined as never);
  const [allOpen, setAllOpen] = React.useState(false);
  const [lastTriedAt, setLastTriedAt] = React.useState<Date | null>(null);
  React.useEffect(() => {
    if (tutors.status === "error" || tutors.status === "success") setLastTriedAt(new Date());
  }, [tutors.status]);

  // D0: safe profile resolution · a failed or slow read degrades to the
  // cached envelope (cached_safe) and then to safe_unknown, never to the
  // retired `: 1` standard fallback.
  const { lowStimulation } = useLearnerProfile();
  const resolution = useLearnerPresentationResolution(learnerId, learner);
  const mode = resolution.mode;
  const ageBand = resolution.ageBand ?? "g35";
  const p = learnerHomePresentation(mode, ageBand, { narrow: !tablet, sideNavCapable: tablet });

  const lessonRuns = React.useMemo(() => runs.status === "success" ? runs.data ?? [] : [], [runs.status, runs.data]);
  const inProgress = lessonRuns.find((r) => r.status === "in_progress");
  const readyTutorIds = new Set(lessonRuns.filter((r) => r.status === "ready").map((r) => r.tutorId as string));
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
    shellRegistry.data?.tutors.find((entry) => entry.slug === id)?.promise ?? getTutorShell(id)?.promise ?? "";

  // The backend-authoritative shell registry orders the catalog; the
  // entitlement read decides what exists/unlocks for THIS learner.
  const orderedTutors: Tutor[] = React.useMemo(() => {
    const list = tutors.status === "success" ? tutors.data ?? [] : [];
    const registry = shellRegistry.data?.tutors;
    if (!registry || registry.length === 0) return list;
    const bySlug = new Map(list.map((tut) => [tut.id as string, tut]));
    const ordered = registry
      .map((entry) => bySlug.get(entry.slug))
      .filter((tut): tut is Tutor => tut !== undefined);
    return ordered.length > 0 ? ordered : list;
  }, [tutors, shellRegistry.data]);

  const discTitle = subjectsEnabled
    ? tSubjects("title")
    : mode === "low_verbal" || mode === "non_verbal"
      ? t("titleSimple")
      : ageBand === "prek2"
        ? t("titleYoung")
        : t("title");

  const collapsed = !allView && p.collapseCatalog && !allOpen;

  // recCount 0 means ZERO cards (the old Math.max(…, 1) padding is retired
  // with the redesign), and recommendation content renders only when the
  // profile is actually known: safe_unknown and cached_safe both suppress it
  // because identity integrity is not confirmed (D0). Deduplicate by subject
  // and title so repeated ready runs for the same subject never duplicate cards (P5).
  const madeForYou = React.useMemo(() => {
    if (resolution.state !== "known" || lessonServingPaused) return [];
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
  }, [resolution.state, lessonServingPaused, lessonRuns, inProgress, p.recCount]);

  // P5: render at most ONE LearnerNextStepNative for the whole page instead of
  // repeating one under every subject card.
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

  const remaining = usage.data?.remainingSeconds;
  const remainingLabel =
    usage.data?.usageLimited && typeof remaining === "number"
      ? Math.max(0, Math.floor(remaining / 60)) > 0
        ? t("minutesLeft", { count: Math.floor(remaining / 60) })
        : t("minutesNone")
      : null;

  const goHome = () => navigate("home");
  const openPreview = (tutorId: string) =>
    navigate("tutor-preview", {
      intent: navIntent({
        canonicalPath: `/learner/stages/${tutorId}`,
        role: "learner",
        screen: "tutor-preview",
        params: { tutorId },
        parentDestination: "tutors",
      }),
      stageTutor: tutorId,
    });
  const continueRun = (run: LessonRun) =>
    navigate("stage", {
      intent: navIntent({
        canonicalPath: `/learner/stage/${run.tutorId}`,
        role: "learner",
        screen: "stage",
        params: { tutorId: run.tutorId },
        parentDestination: "tutors",
      }),
      stageTutor: run.tutorId,
    });

  const cols = tablet ? 3 : 1;

  return (
      <View style={{ gap: p.vars.gap }} testID="tutors-root">
      {notice && <Text accessibilityLiveRegion="polite">{ta(notice)}</Text>}
      {/* Header row · back, title, read aloud (W1 §7.3). */}
      <View style={s.headerRow}>
        <ScanTarget onActivate={goHome} label={t("backAria")} radius={22}>
          <Pressable onPress={goHome} accessibilityRole="button" accessibilityLabel={t("backAria")} style={s.roundBtn}>
            <Text accessibilityElementsHidden style={{ fontSize: 18, color: C.warmInk }}><DirArrow dir="back" /></Text>
          </Pressable>
        </ScanTarget>
        <Text style={[s.title, { fontSize: p.vars.h2 }]}>{discTitle}</Text>
        <ScanTarget onActivate={() => speak(discTitle)} label={t("readAloudAria")} radius={22}>
          <Pressable
            onPress={() => speak(discTitle)}
            accessibilityRole="button"
            accessibilityLabel={t("readAloudAria")}
            style={s.roundBtn}
          >
            <Text accessibilityElementsHidden style={{ fontSize: 19 }}>🔊</Text>
          </Pressable>
        </ScanTarget>
      </View>

      {lessonServingPaused ? (
        <View testID="lesson-serving-paused" accessibilityRole="alert" style={[s.card, { borderRadius: p.vars.radius, backgroundColor: C.focusScopeBg, borderColor: C.focusScopeBorder }]}>
          <Text style={s.tutorName}>{tr("learner.lesson.servingPaused.title")}</Text>
          <Text style={s.tutorSubject}>{tr("learner.lesson.servingPaused.savedWork")}</Text>
        </View>
      ) : null}

      {remainingLabel ? (
        <View accessibilityRole="alert" style={[s.usageCard, { borderRadius: RADIUS.lg }]}>
          <Text style={s.usageText}>⏳ {remainingLabel}</Text>
          {usage.data?.resetsAt ? (
            <Text style={s.usageMeta}>{t("minutesResets", { date: new Date(usage.data.resetsAt).toLocaleDateString() })}</Text>
          ) : null}
        </View>
      ) : null}

      {/* Loading skeleton (W1 §7.3 discLoading). */}
      {tutors.status === "loading" ? (
        <View accessibilityRole="progressbar" accessibilityLabel={t("loadingTutors")} testID="tutors-loading">
          <View style={s.grid}>
            {Array.from({ length: 6 }).map((_, i) => (
              <View
                key={i}
                accessibilityElementsHidden
                style={[s.skelBlock, { borderRadius: p.vars.radius, width: tablet ? "31%" : "100%" }]}
              />
            ))}
          </View>
          <Text style={s.loadingCaption}>{t("loadingTutors")}</Text>
        </View>
      ) : null}

      {/* Registry unavailable (W1 §7.3 discEmpty) · truthful recovery: retry
          + the REAL last-attempt time, never a fabricated catalog. */}
      {tutors.status === "error" ? (
        <View style={[s.card, s.downCard, { borderRadius: p.vars.radius }]} testID="tutors-registry-down">
          <CloudCoachArt pose="presenting" size={76} quiet={lowStimulation} teen={ageBand === "g912"} />
          <Text accessibilityRole="alert" style={s.downTitle}>{t("registryDownTitle")}</Text>
          <Text style={s.downBody}>{t("registryDownBody")}</Text>
          <ScanTarget onActivate={tutors.reload} label={t("lockedRetry")} radius={RADIUS.pill}>
            <Pressable onPress={tutors.reload} accessibilityRole="button" testID="tutors-retry" style={s.solidBtn}>
              <Text style={s.solidBtnText}>{t("lockedRetry")}</Text>
            </Pressable>
          </ScanTarget>
          {lastTriedAt ? (
            <Text style={s.downMeta}>
              {t("lastTried", { time: lastTriedAt.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) })}
            </Text>
          ) : null}
        </View>
      ) : null}

      {tutors.status === "success" && (tutors.data?.length ?? 0) === 0 ? (
        <EmptyState title={t("empty")} body={t("emptyBody")} />
      ) : null}

      {tutors.status === "success" && (tutors.data?.length ?? 0) > 0 ? (
        <>
          {/* 1 · Continue with… · the real in-progress run (W1 §7.3 body §1). */}
          {inProgress ? (
            <View accessibilityLabel={t("continueWith")}>
              <Text style={[s.h3, { fontSize: p.vars.h3 }]}>{t("continueWith")}</Text>
              <ScanTarget
                onActivate={() => continueRun(inProgress)}
                label={`${subjectForTutor(inProgress.tutorId, inProgress.subject)} · ${inProgress.title}`}
                radius={p.vars.radius}
              >
                <Pressable
                  onPress={() => continueRun(inProgress)}
                  accessibilityRole="button"
                  testID="tutors-continue"
                  style={[s.card, s.continueCard, { borderRadius: p.vars.radius }]}
                >
                  <SubjectIconBox tutorId={inProgress.tutorId} size={56} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={s.continueTitle} numberOfLines={2}>
                      {subjectForTutor(inProgress.tutorId, inProgress.subject)} · {inProgress.title}
                    </Text>
                    <Text style={s.continueMeta}>{t("continueMeta")}</Text>
                  </View>
                  <View style={s.continueChip}>
                    <Text style={s.continueChipText}>{t("continueChip")}</Text>
                  </View>
                </Pressable>
              </ScanTarget>
            </View>
          ) : null}

          {/* 2 · Made for you today · real READY runs (W1 §7.3 body §2). */}
          {madeForYou.length > 0 ? (
            <View accessibilityLabel={t("madeToday")}>
              <Text style={[s.h3, { fontSize: p.vars.h3 }]}>{t("madeToday")}</Text>
              <View style={s.grid}>
                {madeForYou.map((run) => {
                  const shell = getTutorShell(run.tutorId);
                  return (
                    <ScanTarget
                      key={run.id}
                      onActivate={() => openPreview(run.tutorId)}
                      label={run.title}
                      radius={p.vars.radius}
                      style={{ width: tablet ? "31%" : "100%" }}
                    >
                      <Pressable
                        onPress={() => openPreview(run.tutorId)}
                        accessibilityRole="button"
                        testID={`tutors-made-${run.tutorId}`}
                        style={[s.card, s.madeCard, { borderRadius: p.vars.radius, width: "100%" }]}
                      >
                        <SubjectIconBox tutorId={run.tutorId} size={52} />
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={s.madeTitle} numberOfLines={2}>{run.title}</Text>
                          <Text style={s.madeWhy} numberOfLines={2}>{subjectForTutor(run.tutorId, run.subject)}</Text>
                          <Text style={[s.madeVerb, { color: shell?.color ?? C.primary }]}>
                            {tHome(recVerbKey(run.tutorId))} <Text accessibilityElementsHidden><DirArrow dir="forward" /></Text>
                          </Text>
                        </View>
                      </Pressable>
                    </ScanTarget>
                  );
                })}
              </View>
            </View>
          ) : null}

          {subjectsEnabled ? (
            !lessonServingPaused ? (
              <>
                {pageNextStep ? (
                  <View style={{ marginTop: 8 }}>
                    <LearnerNextStepNative
                      outcome={pageNextStep.outcome}
                      availableActions={["practice", "start_lesson", "check_later", "baseline"]}
                      onAction={(action) => (action === "baseline" ? navigate("baseline") : openPreview(pageNextStep.tutorId))}
                      onReadAloud={speak}
                    />
                  </View>
                ) : null}
                <SubjectsBrowserNative
                  embedded
                  gradeBand={gradeBand}
                  ageBand={ageBand}
                  deliveryBandByTutor={deliveryBandByTutor}
                  tutors={orderedTutors}
                  availability={availability.result}
                  onOpenPreview={openPreview}
                />
              </>
            ) : null
          ) : (
            <>
              {/* 3 · Recently visited (W1 §7.3 body §3). */}
              {!lessonServingPaused && p.showRecentlyVisited && recents.length > 0 ? (
                <View accessibilityLabel={t("recent")}>
                  <Text style={[s.h3, { fontSize: p.vars.h3 }]}>{t("recent")}</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingBottom: 2 }}>
                    {recents.map((run) => {
                      const when = relativeDay(run.completedAt ?? run.startedAt, locale);
                      const recentName = subjectForTutor(run.tutorId, run.subject);
                      return (
                        <ScanTarget key={run.id} onActivate={() => openPreview(run.tutorId)} label={recentName} radius={RADIUS.pill}>
                          <Pressable
                            onPress={() => openPreview(run.tutorId)}
                            accessibilityRole="button"
                            style={s.recentPill}
                          >
                            <SubjectIconBox tutorId={run.tutorId} size={36} />
                            <Text style={s.recentName}>{recentName}</Text>
                            {when ? <Text style={s.recentWhen}>{when}</Text> : null}
                          </Pressable>
                        </ScanTarget>
                      );
                    })}
                  </ScrollView>
                </View>
              ) : null}

              {/* 4 · What do you want to do? (W1 §7.3 body §4). */}
              {!lessonServingPaused && p.showIntentChips ? (
                <View accessibilityLabel={t("intentsAria")}>
                  <Text style={[s.h3, { fontSize: p.vars.h3 }]}>{t("intentsTitle")}</Text>
                  <View style={s.chipWrap}>
                    {INTENTS.filter((chip) => orderedTutors.some((tut) => tut.id === chip.tutorId)).map((chip) => {
                      const shell = getTutorShell(chip.tutorId);
                      return (
                        <ScanTarget key={chip.key} onActivate={() => openPreview(chip.tutorId)} label={t(chip.key)} radius={RADIUS.pill}>
                          <Pressable
                            onPress={() => openPreview(chip.tutorId)}
                            accessibilityRole="button"
                            style={[s.intentChip, { backgroundColor: shell?.tint ?? C.primaryWash, borderColor: shell?.border ?? C.primaryBorderSoft }]}
                          >
                            <Icon name="resources" size={18} color={C.ink} strokeWidth={1.75} />
                            <Text style={s.intentChipText}>{t(chip.key)}</Text>
                          </Pressable>
                        </ScanTarget>
                      );
                    })}
                  </View>
                </View>
              ) : null}

              {/* 5 · All subjects (W1 §7.3 body §5). */}
              {!lessonServingPaused ? <View accessibilityLabel={t("allTutors")}>
                <View style={s.allHead}>
                  <Text style={[s.h3, { fontSize: p.vars.h3, marginBottom: 0 }]}>{t("allTutors")}</Text>
                  <Text style={s.allCount}>{t("tutorCount", { count: orderedTutors.length })}</Text>
                </View>
                {pageNextStep ? (
                  <View style={{ marginTop: 8 }}>
                    <LearnerNextStepNative
                      outcome={pageNextStep.outcome}
                      availableActions={["practice", "start_lesson", "check_later", "baseline"]}
                      onAction={(action) => (action === "baseline" ? navigate("baseline") : openPreview(pageNextStep.tutorId))}
                      onReadAloud={speak}
                    />
                  </View>
                ) : null}
                {collapsed ? (
                  <View style={{ alignItems: "flex-end", marginTop: 8 }}>
                    <ScanTarget onActivate={() => setAllOpen(true)} label={t("showAll")} radius={RADIUS.pill}>
                      <Pressable onPress={() => setAllOpen(true)} accessibilityRole="button" testID="tutors-show-all" style={s.outlineBtn}>
                        <Text style={[s.outlineBtnText, { color: C.primaryDeeper }]}>{t("showAll")}</Text>
                      </Pressable>
                    </ScanTarget>
                  </View>
                ) : (
                  <View style={[s.grid, { marginTop: 8 }]}>
                    {orderedTutors.map((tut) => {
                      const shell = getTutorShell(tut.id);
                      const locked = !tut.unlocked;
                      const forYou = readyTutorIds.has(tut.id);
                      const recent = recentTutorIds.has(tut.id);
                      const subjectLabel = subjectForTutor(tut.id, tut.subject);
                      const badge = locked
                        ? { text: t("badgeAskUnlock"), fg: C.warmInkSoft, bg: C.warmSoftBg }
                        : forYou
                          ? { text: t("badgeForYou"), fg: C.primaryDeeper, bg: C.primaryWash }
                          : recent
                            ? { text: t("badgeRecent"), fg: C.primaryDeeper, bg: C.primaryWash }
                            : null;
                      const ready = locked ? undefined : readinessByTutor.get(tut.id);
                      const readinessState = ready ? effectiveReadiness(ready) : undefined;
                      const preparation = ready?.readinessV2?.preparation;
                      const readinessLine = !ready
                        ? null
                        : readinessState === "practice_only"
                          ? trd("practiceOnly")
                          : readinessState === "unavailable" || readinessState === "preparing"
                            ? preparation
                              ? trd(PREPARATION_STATUS_KEYS[preparation.status])
                              : trd("notReadyAtLevel")
                              : ready.nextLessonTitle
                                ? ready.nextBasis === "learner_evidence"
                                  ? trd("nextLesson", { title: ready.nextLessonTitle })
                                  : trd("startsWith", { title: ready.nextLessonTitle })
                                : null;
                      const verb = locked || readinessState === "unavailable"
                        ? t("verbSeeWhy")
                        : forYou || recent
                          ? t("verbJumpBack")
                          : t("verbMeet", { name: subjectLabel });
                      const cardLabel = locked
                        ? t("cardLocked", { name: subjectLabel, subject: subjectLabel })
                        : t("cardAria", { name: subjectLabel, subject: subjectLabel });
                      return (
                        <View key={tut.id} style={{ width: cols === 1 ? "100%" : "31%", gap: 8 }}>
                        <ScanTarget onActivate={() => openPreview(tut.id)} label={cardLabel} radius={p.vars.radius}>
                          <Pressable
                            onPress={() => openPreview(tut.id)}
                            accessibilityRole="button"
                            accessibilityLabel={cardLabel}
                            testID={`tutors-card-${tut.id}`}
                            style={[
                              s.card,
                              s.tutorCard,
                              { borderRadius: p.vars.radius, width: "100%" },
                              locked && { backgroundColor: C.warmSoftBg },
                            ]}
                          >
                            <SubjectIconBox tutorId={tut.id} size={56} locked={locked} />
                            <View style={{ flex: 1, minWidth: 0 }}>
                              <NativeTutorAvailability result={availability.result} tutorKey={tut.id} />
                              <View style={s.tutorNameRow}>
                                <Text style={s.tutorName}>{subjectLabel}</Text>
                                {badge ? (
                                  <View style={[s.badge, { backgroundColor: badge.bg }]}>
                                    <Text style={[s.badgeText, { color: badge.fg }]}>{badge.text}</Text>
                                  </View>
                                ) : null}
                              </View>
                              {(() => {
                                const lvl = levelByTutor.get(tut.id);
                                if (!lvl || locked) return null;
                                const copy = describeLevel({ deliveryBand: lvl.deliveryBand, gradeBand: lvl.gradeBand }, "learner");
                                return (
                                  <Text testID={`level-chip-${tut.id}`} style={[s.tutorSubject, { color: lvl.caughtUp ? C.teal : C.primaryDeeper }]} numberOfLines={1}>
                                    {lvl.caughtUp ? `${tr(copy.primary.key, copy.primary.values)} · ${tp("caughtUp")}` : tr(copy.primary.key, copy.primary.values)}
                                  </Text>
                                );
                              })()}
                              <Text style={s.tutorPromise} numberOfLines={2}>{promiseFor(tut.id)}</Text>
                              {readinessLine ? (
                                <Text testID={`tutors-card-${tut.id}-readiness-${ready!.readiness}`} style={s.tutorPromise} numberOfLines={2}>
                                  {readinessLine}
                                </Text>
                              ) : null}
                              {/* Semantic entitlement state (WS2): the flows assert
                                  tutors-card-<slug>-unlocked/-locked by id on the
                                  EXISTING verb line — a locked manifest tutor fails
                                  as a named entitlement verdict, never an anonymous
                                  "(Jump back in|Meet .*)" scroll timeout. */}
                              <Text
                                testID={tutorCardEntitlementTestId(tut)}
                                style={[s.tutorVerb, { color: locked ? C.warmInkSoft : shell?.color ?? C.primary }]}
                              >
                                {verb} <Text accessibilityElementsHidden><DirArrow dir="forward" /></Text>
                              </Text>
                            </View>
                          </Pressable>
                        </ScanTarget>
                        </View>
                      );
                    })}
                  </View>
                )}
              </View> : null}
            </>
          )}

          {/* Homework mode entry · never entitlement-gated (a mode, not a tutor). */}
          <ScanTarget onActivate={() => navigate("homework")} label={th("title")} radius={RADIUS.lg}>
            <Pressable onPress={() => navigate("homework")} accessibilityRole="button" testID="tutors-homework" style={s.hwEntry}>
              <View style={s.hwEntryIcon} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                <Text style={{ fontSize: 28 }}>🎒</Text>
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={s.hwEntryTitle}>{th("title")}</Text>
                <Text style={s.hwEntryBody}>{th("promise")}</Text>
              </View>
            </Pressable>
          </ScanTarget>
        </>
      ) : null}
    </View>
  );
}

/** Same identity-flavored verb mapping as the home rec cards (W1 §7.1.5). */
function recVerbKey(tutorId: string): "recRead" | "recExplore" | "recPlan" | "recStart" {
  if (tutorId === "sage") return "recRead";
  if (tutorId === "spark") return "recExplore";
  if (tutorId === "compass") return "recPlan";
  return "recStart";
}

const s = StyleSheet.create({
  headerRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  roundBtn: {
    width: 48, height: 48, borderRadius: 24, backgroundColor: "#fff",
    borderWidth: 1.5, borderColor: C.warmControlBorder, alignItems: "center", justifyContent: "center",
  },
  title: { flex: 1, fontFamily: FONT.headingMd, color: C.warmInk },
  h3: { fontFamily: FONT.headingMd, color: C.warmInk, marginBottom: 8 },
  card: { backgroundColor: "#fff", borderWidth: 1, borderColor: C.warmCardBorder },

  usageCard: { backgroundColor: "#fff", borderWidth: 1, borderColor: C.warmCardBorder, paddingHorizontal: 14, paddingVertical: 10, gap: 2 },
  usageText: { fontSize: 14, color: C.warmInk, fontFamily: FONT.body },
  usageMeta: { fontSize: 12.5, color: C.warmInkFaint, fontFamily: FONT.body },

  grid: { flexDirection: "row", flexWrap: "wrap", gap: 11 },
  skelBlock: { height: 104, backgroundColor: C.warmStageIdle, opacity: 0.5 },
  loadingCaption: { marginTop: 10, textAlign: "center", fontSize: 13, color: C.warmInkSoft, fontFamily: FONT.body },

  downCard: { alignItems: "center", paddingHorizontal: 24, paddingVertical: 30, gap: 8 },
  downTitle: { fontFamily: FONT.headingMd, fontSize: 22, color: C.warmInk, textAlign: "center" },
  downBody: { fontSize: 14.5, color: C.warmInkSoft, textAlign: "center", lineHeight: 21, maxWidth: 380, fontFamily: FONT.body },
  downMeta: { fontSize: 12, color: C.warmInkFaint, fontFamily: FONT.body },
  solidBtn: {
    minHeight: 48, borderRadius: RADIUS.pill, backgroundColor: C.primary,
    paddingHorizontal: 24, alignItems: "center", justifyContent: "center", marginTop: 6,
  },
  solidBtnText: { color: "#fff", fontSize: 14.5, fontFamily: FONT.body },
  outlineBtn: {
    minHeight: 48, borderRadius: RADIUS.pill, backgroundColor: "#fff", borderWidth: 1.5, borderColor: C.warmControlBorder,
    paddingHorizontal: 18, alignItems: "center", justifyContent: "center",
  },
  outlineBtnText: { fontSize: 14, fontFamily: FONT.body },

  continueCard: { flexDirection: "row", alignItems: "center", gap: 14, padding: 16, borderColor: C.primaryBorderLight, borderWidth: 1.5, ...shadow(4) },
  continueTitle: { fontSize: 16, color: C.warmInk, fontFamily: FONT.body },
  continueMeta: { fontSize: 13, color: C.warmInkSoft, marginTop: 1, fontFamily: FONT.body },
  continueChip: { minHeight: 44, borderRadius: RADIUS.pill, backgroundColor: C.primary, paddingHorizontal: 18, alignItems: "center", justifyContent: "center" },
  continueChipText: { color: "#fff", fontSize: 14, fontFamily: FONT.body },

  madeCard: { flexDirection: "row", gap: 12, padding: 14, ...shadow(2) },
  madeTitle: { fontSize: 14.5, color: C.warmInk, fontFamily: FONT.body },
  madeWhy: { fontSize: 12.5, color: C.warmInkSoft, marginTop: 1, fontFamily: FONT.body },
  madeVerb: { fontSize: 12.5, marginTop: 3, fontFamily: FONT.body },

  recentPill: {
    flexDirection: "row", alignItems: "center", gap: 9, backgroundColor: "#fff",
    borderWidth: 1.5, borderColor: C.warmCardBorder, borderRadius: RADIUS.pill,
    paddingVertical: 6, paddingLeft: 7, paddingRight: 14,
  },
  recentName: { fontSize: 13.5, color: C.warmInk, fontFamily: FONT.body },
  recentWhen: { fontSize: 12, color: C.warmInkFaint, fontFamily: FONT.body },

  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 9 },
  intentChip: {
    minHeight: 48, flexDirection: "row", alignItems: "center", gap: 7, borderWidth: 1.5,
    borderRadius: RADIUS.pill, paddingHorizontal: 15,
  },
  intentChipText: { fontSize: 14, color: C.warmInk, fontFamily: FONT.body },

  allHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  allCount: { fontSize: 12.5, color: C.warmInkFaint, fontFamily: FONT.body },
  tutorCard: { flexDirection: "row", gap: 12, padding: 14, alignItems: "flex-start", ...shadow(2) },
  tutorNameRow: { flexDirection: "row", alignItems: "center", gap: 7, flexWrap: "wrap" },
  tutorName: { fontSize: 15, color: C.warmInk, fontFamily: FONT.body },
  badge: { borderRadius: RADIUS.pill, paddingHorizontal: 8, paddingVertical: 2 },
  badgeText: { fontSize: 12, textTransform: "uppercase", fontFamily: FONT.body },
  tutorSubject: { fontSize: 12, marginTop: 1, fontFamily: FONT.body },
  tutorPromise: { fontSize: 12.5, color: C.warmInkSoft, lineHeight: 17, marginTop: 1, fontFamily: FONT.body },
  tutorVerb: { fontSize: 12.5, marginTop: 4, fontFamily: FONT.body },

  hwEntry: {
    flexDirection: "row", alignItems: "center", gap: 14, borderRadius: RADIUS.card,
    borderWidth: 1, borderColor: C.tealDot, backgroundColor: C.tealWash, paddingHorizontal: 18, paddingVertical: 14,
  },
  hwEntryIcon: {
    width: 54, height: 54, borderRadius: RADIUS.xl, backgroundColor: "#fff",
    borderWidth: 1, borderColor: C.tealDot, alignItems: "center", justifyContent: "center",
  },
  hwEntryTitle: { fontFamily: FONT.headingMd, fontSize: 18, color: C.teal, marginBottom: 1 },
  hwEntryBody: { fontSize: 13.5, color: C.teal, opacity: 0.85, fontFamily: FONT.body },
});
