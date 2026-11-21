import * as React from "react";
import { View, Text, Pressable, Image, ScrollView, StyleSheet } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { getTutorShell } from "@aivo/lesson-shell/client";
import { C, FONT, GRADIENT_CTA, WARM_CHROME } from "@mobile/theme";
import { useApp, useSessionUserId } from "@mobile/AppContext";
import { api } from "@mobile/shared";
import type { HomeworkAssignment, Learner, LearnerRewards, LessonRun } from "@mobile/shared";
import { navIntent } from "@mobile/routeParity";
import { useData } from "@mobile/useData";
import { useLearnerProfile } from "@mobile/learnerProfile";
import { useTranslations, useLocale, type TFn } from "@mobile/i18n";
import { relativeDay } from "@mobile/presentation";
import { ScanTarget } from "@mobile/components/SwitchScan";
import { HolidayTodayCard } from "@mobile/components/HolidayTodayCard";
import { DiscoveryReadyCard } from "@mobile/components/DiscoveryReadyCard";
import { speak } from "@mobile/speak";
import { TutorTileBox } from "@mobile/components/TutorTile";
import { AssignedToYou } from "@mobile/components/assignedToYou";
import { Skeleton } from "@mobile/components/StateKit";
import {
  isOpenHomework,
  learnerDensityForMode,
  learnerHomePresentation,
  resolveLearnerMission,
  type LearnerHomePresentation,
} from "@/components/home/contract";
import { useLearnerPresentationResolution } from "@mobile/presentationResolution";
import { Icon } from "@mobile/icons";
import { MobileThemeProvider } from "@mobile/components/mobile-foundation";
import { useLearnerStageFlag } from "@/hooks/useLearnerStageFlag";
import { TodayTasksEntry } from "@mobile/components/today/TodayTasksEntry";

/**
 * Learner home · Aivo redesign W1 (w1-spec.md §7.1/§7.2), the native twin of
 * web LearnerHomeV2. Composition and register/profile behavior come from the
 * SHARED presentation contract (learnerHomePresentation) so web and native
 * cannot drift; profile rules are never hand-coded here.
 *
 * Every module reads REAL learner state:
 *   · mission card   ← resolveLearnerMission(listLessonRuns); the CTA
 *     deep-links the EXACT run's tutor stage (never a generic catalog).
 *   · stage meter    ← omitted: the wire does not carry the run's saved stage
 *     yet · a fabricated "stage 4 of 6" would be a hard failure (same ledger
 *     row as web).
 *   · homework card  ← listHomework, rendered ONLY when open work exists.
 *   · "Made for you" ← real READY runs; the why line is the tutor's registry
 *     promise, never an invented learner claim.
 *   · journey strip  ← real run trail + real stars (Standard profile only;
 *     absent rewards render NO star pill, never zero).
 *
 * The offline banner/sub-greeting of the web home is not rendered here:
 * native has no honest connectivity signal (no navigator.onLine), and a
 * guessed "offline" would fabricate state.
 */
export function LearnerHome({ tablet }: { tablet?: boolean }) {
  const { currentUser } = useApp();
  const enabled = useLearnerStageFlag(false, `${currentUser?.userId}:${currentUser?.tenantId}:${currentUser?.role}`);
  if (enabled && currentUser?.tenantId && currentUser.role === "learner") return <TodayTasksEntry scope={{ accountId: currentUser.userId, tenantId: currentUser.tenantId, learnerId: currentUser.userId }} />;
  return <MobileThemeProvider tone="learner"><LearnerHomeBody tablet={tablet} /></MobileThemeProvider>;
}

function LearnerHomeBody({ tablet }: { tablet?: boolean }) {
  const { navigate, logout } = useApp();
  const { theme, a11y, audioFirst, scanning } = useLearnerProfile();
  const t = useTranslations("learner.home");
  const tFull = useTranslations();
  const ts = useTranslations("learner.safeUnknown");
  const tt = useTranslations("tutors");
  const tm = useTranslations("mobile.pages.learnerHome");
  const { locale } = useLocale();
  const learnerId = useSessionUserId();

  const learner = useData<Learner | undefined>(() => api.getLearner(learnerId), [learnerId], undefined as never);
  const runs = useData<LessonRun[]>(() => api.listLessonRuns(learnerId), [learnerId], []);
  const homework = useData<HomeworkAssignment[]>(() => api.listHomework(learnerId), [learnerId], []);
  const rewards = useData<LearnerRewards | undefined>(() => api.getLearnerRewards(learnerId), [learnerId], undefined as never);

  const isLoading = runs.status === "loading" || learner.status === "loading";
  const isError = !isLoading && runs.status === "error";
  const isReady = !isLoading && !isError;

  // D0: the profile read resolves through the shared SAFE resolution. A
  // failed, slow or absent read degrades to the device's cached envelope
  // (cached_safe) and then to safe_unknown, the MOST supported rendering.
  // The retired `: 1` least-supported fallback has no successor here.
  const resolution = useLearnerPresentationResolution(learnerId, learner);
  const mode = resolution.mode;
  const warm = resolution.state === "known" && mode === "standard" && !theme.dark && !audioFirst && !scanning ? WARM_CHROME : null;
  const ageBand = resolution.ageBand ?? "g35";
  const p = learnerHomePresentation(mode, ageBand, { narrow: !tablet, sideNavCapable: tablet });
  const density = learnerDensityForMode(mode, a11y.reduceMotion);
  // The biggest of the density hit floor, the register CTA height, and the
  // device accessibility dial wins.
  const ctaMinHeight = Math.max(density.hitTarget, p.vars.ctaHeight, a11y.hitTarget);

  // Localized fallback address (never a hardcoded English "friend") until the
  // real first name resolves.
  const name = learner.data?.firstName ?? tm("friendFallback");

  const lessonRuns = isReady ? runs.data ?? [] : [];
  const mission = resolveLearnerMission(lessonRuns);
  const missionRun = mission.kind === "continue" || mission.kind === "start" ? mission.run : undefined;

  const openHw: HomeworkAssignment[] =
    homework.status === "success" ? (homework.data ?? []).filter((h) => isOpenHomework(h.status)) : [];

  const recRuns = lessonRuns.filter((r) => r.status === "ready" && r !== missionRun).slice(0, p.recCount);
  const trail = buildTrail(lessonRuns);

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
  const sub =
    mission.kind === "chooseTutor" || mission.kind === "start"
      ? t("subEmpty")
      : ageBand === "g912"
        ? t("subBack")
        : t("subDefault");

  // Audio-first: read the greeting aloud when the home opens.
  React.useEffect(() => {
    if (audioFirst && isReady) speak(`${greeting}. ${sub}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audioFirst, isReady]);

  const startRun = (run: LessonRun) =>
    navigate("stage", {
      intent: navIntent({
        canonicalPath: `/learner/stage/${run.tutorId}`,
        role: "learner",
        screen: "stage",
        params: { tutorId: run.tutorId },
        parentDestination: "home",
      }),
      stageTutor: run.tutorId,
    });
  const goStages = () =>
    navigate("tutors", {
      intent: navIntent({ canonicalPath: "/learner/stages", role: "learner", screen: "tutors", parentDestination: "home" }),
    });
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

  // safe_unknown (board 1c): the profile read failed or answered nothing and
  // no fresh envelope exists. Every support on, ONE big CTA, the 2x2 support
  // grid, 72px+ targets, zero motion, and NOTHING that presumes identity:
  // no due chips, no minute estimates, no recommendation/interest content.
  if (isReady && mode === "safe_unknown") {
    return (
      <SafeUnknownHome
        t={t}
        ts={ts}
        greeting={greeting}
        mission={mission}
        ctaMinHeight={Math.max(80, ctaMinHeight)}
        onGo={() => (missionRun ? startRun(missionRun) : goStages())}
        onBreak={() => navigate("calm")}
        onExitSave={() => void logout()}
      />
    );
  }

  // Pre-Symbolic: the bespoke cause-and-effect home replaces everything
  // (W1 §7.2) · motion budget 0, no nav, giant CTA + Help/Break.
  if (isReady && p.bespokePreSymbolic) {
    return (
      <PreSymbolicHome
        t={t}
        greeting={greeting}
        avatarUrl={learner.data?.avatarUrl}
        missionRun={missionRun}
        trail={trail}
        onStart={() => (missionRun ? startRun(missionRun) : goStages())}
        onBreak={() => navigate("calm")}
      />
    );
  }

  return (
    <View style={{ gap: p.vars.gap }} testID="learner-home-root">
      {/* Greeting row (W1 §7.1.2) */}
      <View style={s.greetRow}>
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[s.avatar, { width: p.vars.avatar, height: p.vars.avatar, borderRadius: p.vars.avatar / 2 }]}
        >
          {learner.data?.avatarUrl ? (
            <Image source={{ uri: learner.data.avatarUrl }} style={{ width: "100%", height: "100%" }} />
          ) : null}
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[s.h1, { fontSize: approvedFontSize(p.vars.h1), color: warm ? C.ink : theme.text }]}>{greeting}</Text>
          <Text style={[s.sub, warm && s.warmBody, { fontSize: Math.max(16, approvedFontSize(p.vars.sub)), color: warm ? C.muted : theme.textMuted }]}>{sub}</Text>
        </View>
        <Pressable
          onPress={() => speak(`${greeting}. ${sub}`)}
          accessibilityRole="button"
          accessibilityLabel={t("readAloud")}
          style={[s.roundBtn, audioFirst && { borderColor: theme.accent }]}
        >
          <Icon name="mic" size={22} color={C.primary} />
        </Pressable>
      </View>

      {/* Syllabus-sync S5: today's holiday-plan card · renders only while
          the server says a parent-approved plan is ACTIVE with items for
          today; otherwise the home stays exactly as it was. */}
      {learnerId ? <HolidayTodayCard learnerId={learnerId} /> : null}

      {/* FD-1: a calm "Discovery is ready" card when the server says it can start. */}
      {learnerId ? <DiscoveryReadyCard learnerId={learnerId} onStart={() => navigate("baseline")} /> : null}

      {isLoading ? (
        <Skeleton lines={4} />
      ) : isError ? (
        <View style={[s.card, { borderRadius: approvedRadius(p.vars.radius), padding: 20, alignItems: "flex-start", gap: 6 }]}>
          <Text accessibilityRole="alert" style={[s.h2, { fontSize: approvedFontSize(p.vars.h2) }]}>{t("errorTitle")}</Text>
          <Text style={[s.body, { color: C.warmInkSoft }]}>{t("errorBody")}</Text>
          <Pressable onPress={runs.reload} accessibilityRole="button" style={[s.solidBtn, { marginTop: 8 }]}>
            <Text style={s.solidBtnText}>{t("errorRetry")}</Text>
          </Pressable>
        </View>
      ) : (
        <>
          <MissionCard
            t={t}
            presentation={p}
            mission={mission}
            ctaMinHeight={ctaMinHeight}
            warm={warm}
            onGo={() => (missionRun ? startRun(missionRun) : goStages())}
            onChooseDifferent={goStages}
          />

          {/* Homework card · ONLY when real open homework exists (W1 §7.1.4). */}
          {density.showSecondary && openHw.length > 0 ? (
            <HomeworkCard
              t={t}
              subjectLabel={(subject: string) => tt(`subjects.${subject}`)}
              locale={locale}
              assignments={openHw}
              radius={approvedRadius(p.vars.radius)}
              onOpen={(assignmentId) =>
                navigate("homework-session", {
                  intent: navIntent({
                    canonicalPath: `/learner/homework/${assignmentId}`,
                    role: "learner",
                    screen: "homework-session",
                    params: { assignmentId },
                    parentDestination: "homework",
                  }),
                })
              }
              onNew={() => navigate("homework")}
            />
          ) : null}

          {/* D05: teacher assignments — deep link runs prepare with
              entrySource=teacher_assigned + the version the card showed. */}
          <AssignedToYou
            learnerId={learnerId}
            locale={locale}
            t={tFull}
            onStart={(a, slug) =>
              navigate("stage", {
                intent: navIntent({
                  canonicalPath: `/learner/stage/${slug}?mode=homework&assignmentId=${a.id}&assignmentVersion=${a.version}`,
                  role: "learner",
                  screen: "stage",
                  params: { tutorId: slug, assignmentId: a.id, assignmentVersion: String(a.version) },
                  query: { mode: "homework" },
                  mode: "homework",
                  parentDestination: "home",
                }),
                stageTutor: slug,
              })
            }
          />

          {/* Made for you · real READY runs; why = the tutor's registry
              promise. Recommendation content renders ONLY when the profile is
              actually known (D0): cached_safe keeps the cached composition but
              suppresses it, because identity integrity is not confirmed. */}
          {p.recCount > 0 && resolution.state === "known" && recRuns.length > 0 ? (
            <View accessibilityLabel={t(mode === "low_verbal" ? "forYou" : "madeForYou")}>
              <Text style={[s.h3, { fontSize: approvedFontSize(p.vars.h3), color: theme.text }]}>
                {t(mode === "low_verbal" ? "forYou" : "madeForYou")}
              </Text>
              <View style={s.recGrid}>
                {recRuns.map((run) => (
                  <Pressable
                    key={run.id}
                    onPress={() => openPreview(run.tutorId)}
                    accessibilityRole="button"
                    testID={`home-rec-${run.tutorId}`}
                    style={[s.card, s.recCard, { borderRadius: approvedRadius(p.vars.radius) }]}
                  >
                    <TutorTileBox tutorKey={run.tutorId} size={52} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={s.recTitle} numberOfLines={2}>{run.title}</Text>
                      <Text style={s.recWhy} numberOfLines={2}>{getTutorShell(run.tutorId)?.promise ?? tt(`subjects.${run.subject}`)}</Text>
                      <Text style={[s.recVerb, { color: getTutorShell(run.tutorId)?.color ?? C.primary }]}>
                        {t(recVerbKey(run.tutorId))} <Text accessibilityElementsHidden>→</Text>
                      </Text>
                    </View>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}

          {/* Journey strip · Standard only, real trail + real stars (W1 §7.1.6). */}
          {p.showJourney ? (
            <JourneyStrip
              t={t}
              trail={trail}
              hs={ageBand === "g912"}
              stars={rewards.status === "success" && rewards.data && rewards.data.stars > 0 ? rewards.data.stars : null}
              radius={approvedRadius(p.vars.radius)}
            />
          ) : null}
        </>
      )}

      {/* AAC quick words · Non-Verbal home (W1 §7.1.7). Yes/No/Help speak
          aloud (real speech output · the AAC purpose); Break opens Calm. */}
      {isReady && p.showAacStrip ? (
        <View accessibilityRole="toolbar" accessibilityLabel={t("aacAria")} style={s.aacBar} testID="home-aac">
          <AacButton icon="check" label={t("aacYes")} bg={C.sessionSavedBg} border={C.sessionSavedBorder} onPress={() => speak(t("aacYes"))} />
          <AacButton icon="complete" label={t("aacNo")} bg={C.dangerWash} border={C.dangerBorder} onPress={() => speak(t("aacNo"))} />
          <AacButton icon="messages" label={t("aacHelp")} bg={C.sessionOfflineBg} border={C.sessionOfflineBorder} onPress={() => speak(t("aacHelp"))} />
          <AacButton icon="calm" label={t("aacBreak")} bg={C.calmBg} border={C.calmBorder} onPress={() => navigate("calm")} />
        </View>
      ) : null}
    </View>
  );
}

/** W1 §7.1.5 · deterministic identity-flavored action verb per tutor (same
 *  mapping as web LearnerHomeV2.recVerbKey). */
function recVerbKey(tutorId: string): "recRead" | "recExplore" | "recPlan" | "recStart" {
  if (tutorId === "sage") return "recRead";
  if (tutorId === "spark") return "recExplore";
  if (tutorId === "compass") return "recPlan";
  return "recStart";
}

function approvedFontSize(size: number): 12 | 14 | 16 | 18 | 22 | 28 {
  if (size <= 12) return 12;
  if (size <= 14) return 14;
  if (size <= 16) return 16;
  if (size <= 18) return 18;
  if (size <= 22) return 22;
  return 28;
}

function approvedRadius(radius: number): 6 | 8 | 12 {
  if (radius <= 6) return 6;
  if (radius <= 8) return 8;
  return 12;
}

/* ------------------------------------------------------------------ */
/* Mission card (W1 §7.1.3)                                            */
/* ------------------------------------------------------------------ */

function MissionCard({
  t,
  presentation: p,
  mission,
  ctaMinHeight,
  warm,
  onGo,
  onChooseDifferent,
}: {
  t: TFn;
  presentation: LearnerHomePresentation;
  mission: ReturnType<typeof resolveLearnerMission<LessonRun>>;
  ctaMinHeight: number;
  warm: typeof WARM_CHROME;
  onGo: () => void;
  onChooseDifferent: () => void;
}) {
  const run = mission.kind === "continue" || mission.kind === "start" ? mission.run : undefined;
  const resume = mission.kind === "continue";
  const accent = run ? getTutorShell(run.tutorId)?.color ?? C.primary : C.primary;
  const tutorName = run ? getTutorShell(run.tutorId)?.name ?? run.tutorId : "";
  const [focused, setFocused] = React.useState(false);

  const ctaLabel = !run
    ? t("mission.pickTutorCta")
    : p.profile === "non_verbal"
      ? t("ctaGo")
      : resume
        ? p.ageBand === "g912"
          ? t("ctaResume")
          : t("ctaContinue", { tutor: tutorName })
        : p.ageBand === "g912"
          ? t("ctaStartUnit")
          : t("ctaStart", { tutor: tutorName });

  return (
    <View
      accessibilityLabel={t("missionAria")}
      testID="home-mission-card"
      style={[s.card, s.missionCard, warm ? { backgroundColor: warm.lavenderBand, borderColor: warm.border, borderRadius: warm.cardRadius } : { borderRadius: approvedRadius(p.vars.radius) }]}
    >
      <View accessibilityElementsHidden style={[s.missionAccent, { backgroundColor: accent }]} />
      <View style={{ flexDirection: "row", gap: 14 }}>
        {run ? <TutorTileBox tutorKey={run.tutorId} size={p.vars.tutorAvatar} /> : null}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[s.kicker, { color: warm ? C.primary : accent }]}>{t(resume ? "missionKickerResume" : "missionKickerNew")}</Text>
          <Text style={[s.h2, warm && { color: C.ink, fontFamily: warm.titleFont, fontWeight: "normal" }, { fontSize: approvedFontSize(p.vars.h2) }]}>{run ? run.title : t("mission.pickTutor")}</Text>
          {!run ? <Text style={[s.body, warm && s.warmBody, { color: warm ? C.muted : C.warmInkSoft, marginTop: 2 }]}>{t("mission.pickTutorBody")}</Text> : null}
          {resume ? (
            <View style={s.savedChip} testID="home-saved-chip">
              <Text style={s.savedChipText}>✓ {t("savedChip")}</Text>
            </View>
          ) : null}
          {/* Stage meter (W1 §7.1.3): the wire does not carry the run's saved
              stage, so no meter renders · never a fabricated "stage 4 of 6". */}
          <View style={s.ctaRow}>
            <ScanTarget onActivate={onGo} label={ctaLabel} radius={12} style={{ alignSelf: "flex-start" }}>
              <Pressable
                onPress={onGo}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                accessibilityRole="button"
                testID="home-mission-cta"
                style={({ pressed }) => [
                  s.ctaWrap,
                  warm && {
                    borderRadius: warm.action.radius,
                    backgroundColor: pressed ? warm.action.pressed : warm.action.background,
                    overflow: "visible",
                    ...(focused ? { outlineColor: warm.action.focus, outlineWidth: 2, outlineOffset: 2 } : {}),
                  },
                ]}
              >
                {warm ? (
                  <View style={[s.ctaGrad, { minHeight: ctaMinHeight, paddingVertical: 10 }]}>
                    <Text style={{ color: warm.action.foreground, fontFamily: warm.action.font, fontSize: approvedFontSize(p.vars.ctaFont), textAlign: "center" }}>
                      <Text accessibilityElementsHidden>{resume ? "▶ " : "✦ "}</Text>
                      {ctaLabel}
                    </Text>
                  </View>
                ) : (
                  <LinearGradient
                    colors={GRADIENT_CTA}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={[s.ctaGrad, { minHeight: ctaMinHeight }]}
                  >
                    <Text style={[s.ctaText, { fontSize: approvedFontSize(p.vars.ctaFont) }]}>
                      <Text accessibilityElementsHidden>{resume ? "▶ " : "✦ "}</Text>
                      {ctaLabel}
                    </Text>
                  </LinearGradient>
                )}
              </Pressable>
            </ScanTarget>
            <ScanTarget onActivate={onChooseDifferent} label={t("chooseDifferent")} radius={12} style={{ alignSelf: "flex-start" }}>
              <Pressable onPress={onChooseDifferent} accessibilityRole="button" testID="home-choose-different" style={s.outlineBtn}>
                <Text style={[s.outlineBtnText, { color: C.primaryDeeper }]}>{t("chooseDifferent")}</Text>
              </Pressable>
            </ScanTarget>
          </View>
        </View>
      </View>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Homework card (W1 §7.1.4) · real open assignments only              */
/* ------------------------------------------------------------------ */

function HomeworkCard({
  t,
  subjectLabel,
  locale,
  assignments,
  radius,
  onOpen,
  onNew,
}: {
  t: TFn;
  subjectLabel: (subject: string) => string;
  locale: string;
  assignments: HomeworkAssignment[];
  radius: number;
  onOpen: (assignmentId: string) => void;
  onNew: () => void;
}) {
  const latest = [...assignments].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))[0];
  const when = relativeDay(latest.createdAt, locale) ?? "";
  return (
    <View accessibilityLabel={t("hwAria")} testID="home-hw-card" style={[s.hwCard, { borderRadius: approvedRadius(radius) }]}>
      <View style={s.hwIcon} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <Icon name="notes" size={22} color={C.cyanDeep} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={s.hwTitle}>{t("hwOpen", { count: assignments.length })}</Text>
        <Text style={s.hwMeta}>{t("hwMeta", { subject: subjectLabel(latest.subject), when })}</Text>
      </View>
      <View style={{ gap: 8 }}>
        <Pressable onPress={() => onOpen(latest.id)} accessibilityRole="button" testID="home-hw-open" style={s.hwBtn}>
          <Text style={s.hwBtnText}>{t("hwKeepGoing")}</Text>
        </Pressable>
        <Pressable onPress={onNew} accessibilityRole="button" style={s.hwBtnSoft}>
          <Text style={s.hwBtnSoftText}>{t("hwNewHelp")}</Text>
        </Pressable>
      </View>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Journey strip (W1 §7.1.6) · real trail + real stars                 */
/* ------------------------------------------------------------------ */

type TrailMarker = "done" | "current" | "upcoming";

function JourneyStrip({
  t,
  trail,
  stars,
  hs,
  radius,
}: {
  t: TFn;
  trail: { run: LessonRun; marker: TrailMarker }[];
  stars: number | null;
  hs: boolean;
  radius: number;
}) {
  if (trail.length === 0 && stars === null) return null;
  return (
    <View accessibilityLabel={t("journeyAria")} testID="home-journey" style={[s.journey, { borderRadius: approvedRadius(radius) }]}>
      <View style={s.journeyHead}>
        <Text style={[s.h3, { marginBottom: 0 }]}>{t(hs ? "journeyTitleHs" : "journeyTitle")}</Text>
        {stars !== null ? (
          <View style={s.starPill} testID="home-star-pill">
            <Text style={s.starPillText}>⭐ {t(hs ? "pts" : "stars", { count: stars })}</Text>
          </View>
        ) : null}
      </View>
      {trail.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingBottom: 2 }}>
          {trail.map(({ run, marker }) => (
            <View
              key={run.id}
              style={[
                s.trailNode,
                marker === "current"
                  ? { backgroundColor: C.card, borderWidth: 2, borderColor: C.primary }
                  : marker === "done"
                    ? { backgroundColor: C.card, borderWidth: 1, borderColor: C.warmStageIdle }
                    : { borderWidth: 1.5, borderColor: C.warmDashedIdle, borderStyle: "dashed" },
              ]}
            >
              <Icon name={marker === "done" ? "check" : "sessions"} size={16} color={marker === "done" ? C.successAccent : C.primary} />
              <Text style={s.trailName} numberOfLines={1}>{run.title}</Text>
              <Text style={s.trailTag}>{t(marker === "done" ? "tagDone" : marker === "current" ? "tagNow" : "tagUpNext")}</Text>
            </View>
          ))}
        </ScrollView>
      ) : null}
    </View>
  );
}

/**
 * Completed → current (in_progress, else first ready) → remaining ready.
 * Capped at 5 with the current step kept in view (same algorithm as web).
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
    currentIndex === -1 ? ordered.length - 5 : Math.max(0, Math.min(currentIndex - 1, ordered.length - 5));
  return ordered.slice(start, start + 5);
}

/* ------------------------------------------------------------------ */
/* AAC quick words (W1 §7.1.7)                                         */
/* ------------------------------------------------------------------ */

function AacButton({
  icon,
  label,
  bg,
  border,
  onPress,
}: {
  icon: string;
  label: string;
  bg: string;
  border: string;
  onPress: () => void;
}) {
  return (
    <ScanTarget onActivate={onPress} label={label} radius={12} style={{ flex: 1 }}>
      <Pressable onPress={onPress} accessibilityRole="button" style={[s.aacBtn, { backgroundColor: bg, borderColor: border }]}>
        <Icon name={icon} size={22} color={C.warmInk} />
        <Text style={s.aacLabel}>{label}</Text>
      </Pressable>
    </ScanTarget>
  );
}

/* ------------------------------------------------------------------ */
/* safe_unknown home (board 1c) · everything on, low density, no motion */
/* ------------------------------------------------------------------ */

/**
 * The home rendered when the presentation is safe_unknown: the profile read
 * failed or answered nothing usable and no fresh cached envelope exists.
 * Composition per board 1c and slice D0:
 *   · the banner says plainly that every support is on;
 *   · ONE big resume/start CTA (>= 80px), built from the REAL mission
 *     resolution · no secondary actions competing for attention;
 *   · the 2x2 always-on support grid (break, read aloud, I need, exit and
 *     save), every cell >= 72px, every action real;
 *   · ZERO motion, no due chips, no minute estimates, no interest or
 *     recommendation content: nothing that presumes an identity we could not
 *     confirm. Recovery is silent on the next successful read.
 */
function SafeUnknownHome({
  t,
  ts,
  greeting,
  mission,
  ctaMinHeight,
  onGo,
  onBreak,
  onExitSave,
}: {
  t: TFn;
  ts: TFn;
  greeting: string;
  mission: ReturnType<typeof resolveLearnerMission<LessonRun>>;
  ctaMinHeight: number;
  onGo: () => void;
  onBreak: () => void;
  onExitSave: () => void;
}) {
  const run = mission.kind === "continue" || mission.kind === "start" ? mission.run : undefined;
  const resume = mission.kind === "continue";
  const tutorName = run ? getTutorShell(run.tutorId)?.name ?? run.tutorId : "";
  const ctaLabel = !run
    ? t("mission.pickTutorCta")
    : resume
      ? t("ctaContinue", { tutor: tutorName })
      : t("ctaStart", { tutor: tutorName });

  const cells: {
    key: string;
    icon: string;
    label: string;
    bg: string;
    border: string;
    fg: string;
    testID: string;
    onPress: () => void;
  }[] = [
    {
      key: "break", icon: "calm", label: ts("supports.break"),
      bg: C.calmBg, border: C.calmBorder, fg: C.calmFg,
      testID: "home-safe-break", onPress: onBreak,
    },
    {
      key: "readAloud", icon: "mic", label: ts("supports.readAloud"),
      bg: C.primaryWash, border: C.primaryBorderSoft, fg: C.primaryDeeper,
      testID: "home-safe-read",
      onPress: () => speak(`${greeting}. ${ts("banner")} ${ctaLabel}`),
    },
    {
      // Until the shared need board reaches native, this cell is a speech
      // output affordance like the AAC quick words: pressing it VOICES the
      // request out loud for a nearby adult. It never fakes a message send.
      key: "iNeed", icon: "messages", label: ts("supports.iNeed"),
      bg: C.sessionOfflineBg, border: C.sessionOfflineBorder, fg: C.sessionOfflineFg,
      testID: "home-safe-need", onPress: () => speak(ts("supports.iNeed")),
    },
    {
      // Ends the learner session (all work is already saved server-side; the
      // label claims nothing more than leaving safely).
      key: "saveExit", icon: "check", label: ts("supports.saveExit"),
      bg: C.warmSoftBg, border: C.warmSoftBorder, fg: C.warmInk,
      testID: "home-safe-exit", onPress: onExitSave,
    },
  ];

  return (
    <View style={{ gap: 20 }} testID="home-safe-root">
      <Text style={[s.h1, { fontSize: 28, color: C.warmInk }]}>{greeting}</Text>

      <View accessibilityRole="text" style={s.safeBanner} testID="home-safe-banner">
        <Text style={s.safeBannerText}>{ts("banner")}</Text>
      </View>

      <View style={[s.card, s.safeMissionCard]}>
        {run ? <TutorTileBox tutorKey={run.tutorId} size={84} /> : null}
        <Text style={[s.h2, { fontSize: 22, textAlign: "center" }]}>
          {run ? run.title : t("mission.pickTutor")}
        </Text>
        <ScanTarget onActivate={onGo} label={ctaLabel} radius={12} style={{ alignSelf: "stretch" }}>
          <Pressable
            onPress={onGo}
            accessibilityRole="button"
            testID="home-safe-cta"
            style={s.ctaWrap}
          >
            <LinearGradient
              colors={GRADIENT_CTA}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={[s.ctaGrad, { minHeight: ctaMinHeight }]}
            >
              <Text style={[s.ctaText, { fontSize: 18 }]}>
                <Text accessibilityElementsHidden>{resume ? "▶ " : "✦ "}</Text>
                {ctaLabel}
              </Text>
            </LinearGradient>
          </Pressable>
        </ScanTarget>
      </View>

      <View accessibilityLabel={ts("supportsAria")} style={s.safeGrid} testID="home-safe-supports">
        {cells.map((cell) => (
          <ScanTarget key={cell.key} onActivate={cell.onPress} label={cell.label} radius={12} style={s.safeCellWrap}>
            <Pressable
              onPress={cell.onPress}
              accessibilityRole="button"
              testID={cell.testID}
              style={[s.safeCell, { backgroundColor: cell.bg, borderColor: cell.border }]}
            >
              <Icon name={cell.icon} size={24} color={cell.fg} />
              <Text style={[s.safeCellText, { color: cell.fg }]}>{cell.label}</Text>
            </Pressable>
          </ScanTarget>
        ))}
      </View>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Pre-Symbolic home (W1 §7.2) · bespoke, motion budget 0              */
/* ------------------------------------------------------------------ */

function PreSymbolicHome({
  t,
  greeting,
  avatarUrl,
  missionRun,
  trail,
  onStart,
  onBreak,
}: {
  t: TFn;
  greeting: string;
  avatarUrl?: string;
  missionRun?: LessonRun;
  trail: { run: LessonRun; marker: TrailMarker }[];
  onStart: () => void;
  onBreak: () => void;
}) {
  const tutorName = missionRun ? getTutorShell(missionRun.tutorId)?.name ?? missionRun.tutorId : "";
  // Today strip: last done → now → next, from the REAL trail.
  const done = trail.filter((step) => step.marker === "done").slice(-1)[0];
  const now = trail.find((step) => step.marker === "current");
  const then = trail.find((step) => step.marker === "upcoming");
  const tiles = [
    done ? { key: "done" as const, tag: t("presymDone") } : null,
    now ? { key: "now" as const, tag: t("presymNow") } : null,
    then ? { key: "then" as const, tag: t("presymThen") } : null,
  ].filter(Boolean) as { key: "done" | "now" | "then"; tag: string }[];

  return (
    <View style={{ gap: 20 }} testID="home-presym-root">
      <View style={s.greetRow}>
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[s.avatar, { width: 64, height: 64, borderRadius: 32 }]}
        >
          {avatarUrl ? <Image source={{ uri: avatarUrl }} style={{ width: "100%", height: "100%" }} /> : null}
        </View>
        <Text style={[s.h1, { flex: 1, fontSize: 28, color: C.warmInk }]}>{greeting}</Text>
        <Pressable
          onPress={() => speak(greeting)}
          accessibilityRole="button"
          accessibilityLabel={t("presymHear")}
          style={[s.roundBtn, { width: 64, height: 64, borderRadius: 12 }]}
        >
          <Icon name="mic" size={28} color={C.primary} />
        </Pressable>
      </View>

      {tiles.length > 0 ? (
        <View accessibilityLabel={t("presymToday")} style={[s.card, s.presymToday]}>
          {tiles.map((tile, i) => (
            <React.Fragment key={tile.key}>
              {i > 0 ? (
                <Text accessibilityElementsHidden style={{ fontSize: 22, color: C.warmDashedIdle }}>→</Text>
              ) : null}
              <View style={[s.presymTileWrap, tile.key === "then" && { opacity: 0.65 }]}>
                <View
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                  style={[
                    s.presymTile,
                    tile.key === "now"
                      ? { backgroundColor: C.sessionSavedBg, borderWidth: 3, borderColor: C.successAccent }
                      : { backgroundColor: tile.key === "done" ? C.primaryWash : C.sessionSavingBg },
                  ]}
                >
                  <Icon name={tile.key === "done" ? "check" : tile.key === "now" ? "sessions" : "chevron"} size={28} color={C.primary} />
                </View>
                <Text
                  style={[
                    s.presymTag,
                    { color: tile.key === "done" ? C.sessionSavedFg : tile.key === "now" ? C.warmInk : C.warmInkSoft },
                  ]}
                >
                  {tile.key === "done" ? `✓ ${tile.tag}` : tile.tag}
                </Text>
              </View>
            </React.Fragment>
          ))}
        </View>
      ) : null}

      {/* Giant cause-effect CTA · deep-links the exact run's tutor shell. */}
      <ScanTarget
        onActivate={onStart}
        label={missionRun ? t("presymPlay", { tutor: tutorName }) : t("mission.pickTutorCta")}
        radius={12}
      >
        <Pressable onPress={onStart} accessibilityRole="button" testID="home-presym-cta" style={s.ctaWrap}>
          <LinearGradient colors={GRADIENT_CTA} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.presymCta}>
            {missionRun ? <TutorTileBox tutorKey={missionRun.tutorId} size={96} /> : null}
            <Text style={s.presymCtaText}>
              {missionRun ? t("presymPlay", { tutor: tutorName }) : t("mission.pickTutorCta")}
            </Text>
          </LinearGradient>
        </Pressable>
      </ScanTarget>

      <View style={{ flexDirection: "row", gap: 16 }}>
        <ScanTarget onActivate={() => speak(t("presymHelp"))} label={t("presymHelp")} radius={12} style={{ flex: 1 }}>
          <Pressable
            onPress={() => speak(t("presymHelp"))}
            accessibilityRole="button"
            testID="home-presym-help"
            style={[s.presymSupportBtn, { borderColor: C.sessionOfflineBorder, backgroundColor: C.sessionOfflineBg }]}
          >
            <Icon name="messages" size={28} color={C.sessionOfflineFg} />
            <Text style={[s.presymSupportText, { color: C.sessionOfflineFg }]}>{t("presymHelp")}</Text>
          </Pressable>
        </ScanTarget>
        <ScanTarget onActivate={onBreak} label={t("presymBreak")} radius={12} style={{ flex: 1 }}>
          <Pressable
            onPress={onBreak}
            accessibilityRole="button"
            testID="home-presym-break"
            style={[s.presymSupportBtn, { borderColor: C.calmBorder, backgroundColor: C.calmBg }]}
          >
            <Icon name="calm" size={28} color={C.calmFg} />
            <Text style={[s.presymSupportText, { color: C.calmFg }]}>{t("presymBreak")}</Text>
          </Pressable>
        </ScanTarget>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  warmBody: { fontFamily: WARM_CHROME?.bodyFont, fontWeight: "normal" },
  greetRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  avatar: {
    overflow: "hidden", backgroundColor: C.primaryWash,
    borderWidth: 2, borderColor: C.white,
  },
  h1: { fontFamily: FONT.heading, fontWeight: "700" },
  h2: { fontFamily: FONT.headingMd, fontWeight: "600", color: C.warmInk, marginTop: 2 },
  h3: { fontFamily: FONT.headingMd, fontWeight: "600", marginBottom: 10 },
  sub: { fontWeight: "600", marginTop: 3, fontFamily: FONT.body },
  body: { fontSize: 16, fontFamily: FONT.body, fontWeight: "600" },
  roundBtn: {
    width: 48, height: 48, borderRadius: 12, backgroundColor: C.card,
    borderWidth: 1.5, borderColor: C.warmControlBorder, alignItems: "center", justifyContent: "center",
  },
  card: { backgroundColor: C.card, borderWidth: 1, borderColor: C.warmCardBorder },

  missionCard: { padding: 18, overflow: "hidden" },
  missionAccent: { position: "absolute", top: 0, left: 0, right: 0, height: 6, opacity: 0.9 },
  kicker: { fontSize: 12, fontWeight: "800", textTransform: "uppercase", letterSpacing: 0.8, fontFamily: FONT.body },
  savedChip: {
    alignSelf: "flex-start", backgroundColor: C.sessionSavedBg, borderWidth: 1, borderColor: C.sessionSavedBorder,
    borderRadius: 6, paddingHorizontal: 10, paddingVertical: 3, marginTop: 8,
  },
  savedChipText: { fontSize: 12, fontWeight: "700", color: C.sessionSavedFg, fontFamily: FONT.body },
  ctaRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 10, marginTop: 14 },
  ctaWrap: { borderRadius: 8, overflow: "hidden" },
  ctaGrad: { paddingHorizontal: 24, alignItems: "center", justifyContent: "center" },
  ctaText: { color: C.white, fontFamily: FONT.headingMd, fontWeight: "600" },
  outlineBtn: {
    minHeight: 48, borderRadius: 8, backgroundColor: C.card, borderWidth: 1.5, borderColor: C.warmControlBorder,
    paddingHorizontal: 18, alignItems: "center", justifyContent: "center",
  },
  outlineBtnText: { fontWeight: "800", fontSize: 14, fontFamily: FONT.body },
  solidBtn: {
    minHeight: 48, borderRadius: 8, backgroundColor: C.primary,
    paddingHorizontal: 20, alignItems: "center", justifyContent: "center",
  },
  solidBtnText: { color: C.white, fontWeight: "800", fontSize: 14, fontFamily: FONT.body },

  hwCard: {
    flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: C.card,
    borderWidth: 1.5, borderColor: C.infoBorderSoft, paddingHorizontal: 16, paddingVertical: 14, flexWrap: "wrap",
  },
  hwIcon: { width: 44, height: 44, borderRadius: 8, backgroundColor: C.infoWashSky, alignItems: "center", justifyContent: "center" },
  hwTitle: { fontSize: 16, fontWeight: "800", color: C.warmInk, fontFamily: FONT.body },
  hwMeta: { fontSize: 14, fontWeight: "600", color: C.warmInkSoft, marginTop: 1, fontFamily: FONT.body },
  hwBtn: { minHeight: 44, borderRadius: 8, backgroundColor: C.cyan, paddingHorizontal: 18, alignItems: "center", justifyContent: "center" },
  hwBtnText: { color: C.white, fontWeight: "800", fontSize: 14, fontFamily: FONT.body },
  hwBtnSoft: {
    minHeight: 44, borderRadius: 8, backgroundColor: C.infoWashSky, borderWidth: 1.5, borderColor: C.infoBorderSoft,
    paddingHorizontal: 14, alignItems: "center", justifyContent: "center",
  },
  hwBtnSoftText: { color: C.cyanDeep, fontWeight: "800", fontSize: 14, fontFamily: FONT.body },

  recGrid: { gap: 11 },
  recCard: { flexDirection: "row", gap: 12, padding: 14 },
  recTitle: { fontSize: 16, fontWeight: "800", color: C.warmInk, fontFamily: FONT.body },
  recWhy: { fontSize: 16, fontWeight: "600", color: C.warmInkSoft, marginTop: 1, fontFamily: FONT.body },
  recVerb: { fontSize: 16, fontWeight: "800", marginTop: 3, fontFamily: FONT.body },

  journey: { backgroundColor: C.warmJourneyBg, borderWidth: 1, borderColor: C.warmJourneyBorder, paddingHorizontal: 16, paddingVertical: 14 },
  journeyHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 10 },
  starPill: { backgroundColor: C.card, borderWidth: 1, borderColor: C.sessionSavingBorder, borderRadius: 6, paddingHorizontal: 11, paddingVertical: 4 },
  starPillText: { fontSize: 14, fontWeight: "800", color: C.sessionSavingFg, fontFamily: FONT.body },
  trailNode: { width: 132, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10 },
  trailName: { fontSize: 12, fontWeight: "700", color: C.warmInk, marginTop: 2, fontFamily: FONT.body },
  trailTag: { fontSize: 12, fontWeight: "700", color: C.warmInkSoft, opacity: 0.9, marginTop: 1, fontFamily: FONT.body },

  aacBar: {
    flexDirection: "row", gap: 8, backgroundColor: C.card, borderWidth: 1.5, borderColor: C.warmControlBorder,
    borderRadius: 8, padding: 10,
  },
  aacBtn: { minHeight: 64, borderRadius: 8, borderWidth: 1.5, alignItems: "center", justifyContent: "center", gap: 2, paddingVertical: 6 },
  aacLabel: { fontSize: 14, fontWeight: "800", color: C.warmInk, fontFamily: FONT.body },

  safeBanner: { backgroundColor: C.primaryWash, borderWidth: 1.5, borderColor: C.primaryBorderSoft, borderRadius: 8, paddingHorizontal: 16, paddingVertical: 12 },
  safeBannerText: { fontSize: 16, fontWeight: "700", color: C.primaryDeeper, lineHeight: 24, fontFamily: FONT.body },
  safeMissionCard: { alignItems: "center", gap: 14, borderRadius: 8, padding: 22 },
  safeGrid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  safeCellWrap: { flexBasis: "46%", flexGrow: 1 },
  safeCell: { minHeight: 72, borderRadius: 8, borderWidth: 2, alignItems: "center", justifyContent: "center", gap: 3, paddingVertical: 10, paddingHorizontal: 10 },
  safeCellText: { fontSize: 16, fontWeight: "800", textAlign: "center", fontFamily: FONT.body },

  presymToday: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 8, paddingHorizontal: 16, paddingVertical: 14 },
  presymTileWrap: { flex: 1, alignItems: "center", gap: 4 },
  presymTile: { alignSelf: "stretch", height: 72, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  presymTag: { fontSize: 16, fontWeight: "800", fontFamily: FONT.body },
  presymCta: { minHeight: 180, borderRadius: 8, alignItems: "center", justifyContent: "center", gap: 12, padding: 24 },
  presymCtaText: { color: C.white, fontFamily: FONT.heading, fontWeight: "700", fontSize: 28, textAlign: "center" },
  presymSupportBtn: { minHeight: 96, borderRadius: 8, borderWidth: 2.5, alignItems: "center", justifyContent: "center", gap: 4 },
  presymSupportText: { fontSize: 18, fontWeight: "800", fontFamily: FONT.body },
});
