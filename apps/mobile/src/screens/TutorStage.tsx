import * as React from "react";
import { View, Text, Pressable, ActivityIndicator, StyleSheet } from "react-native";
import { C, FONT, RADIUS, shadow } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Tutor } from "@mobile/shared";
import { useApp, useRouteIntent } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";
import { BackToHome } from "@mobile/components/LearnerBits";
import { ScanTarget } from "@mobile/components/SwitchScan";
import { speak, stopSpeaking } from "@mobile/speak";
import { useLessonSession } from "@/lib/lesson-shell/useLessonSession";
import { queueExplainerEvent, queueLessonShellCompletion } from "@/lib/offline/offlineOutbox";
import { ExplainerCardNative } from "@mobile/components/explainerShell";
import { flushOutbox, lessonCache, outbox, startOutboxAutoFlush } from "@mobile/lib/offline";
import { useProtectedSession } from "@mobile/focus/useProtectedSession";
import { FocusStatusChip, FocusDegradedBanner } from "@mobile/components/FocusSessionChrome";
import {
  BreakOverlayCard,
  CompleteCard,
  FeedbackBanner,
  LessonRoadmap,
  MasteryBar,
  ResumeCard,
  StepActivity,
  SupportToolbar,
  SystemStateCard,
} from "@mobile/components/lessonShell";

/**
 * TutorStage — the mobile lesson surface, now driven by the CANONICAL
 * Adaptive Lesson Shell (the same `useLessonSession` client machine, the same
 * prepare/answer/event/pause/complete server runtime, and the same durable
 * `lesson_sessions` evidence the web stage uses). The legacy beat runner is
 * retired from this route: scoring, hint ladder, adaptation, CHECK →
 * ADAPT/RETEACH, resume (7 days), entitlement/quota gates and completion are
 * all owned by the server — this screen only renders and transports.
 *
 * Truthfulness invariants:
 *  - no learner id fallback: an authenticated learner session is REQUIRED
 *    (the old hardcoded demo identity is gone — fail closed to sign-in);
 *  - the completion celebration renders ONLY after the server confirms the
 *    completion write (status "complete" carries the durable SessionSummary);
 *    a failed save shows an honest retry state, never a fake celebration;
 *  - system states (subscription, baseline, weekly limit, …) surface their
 *    real gate reason with a real way forward — no generic retry loops.
 */
export function TutorStage({ tablet }: { tablet?: boolean }) {
  const { setScreen, currentUser, stageTutor } = useApp();
  // /learner/stage/[tutorId]?mode=homework (ADR 0021): the intent's mode is
  // consumed here — the SAME useLessonSession mode switch the web stage page
  // drives from its query string, so a homework-mode link opens homework mode.
  const intent = useRouteIntent("stage");
  const sessionMode: "lesson" | "homework" = intent?.mode === "homework" ? "homework" : "lesson";
  const t = useTranslations("learner.lesson");
  const learnerId = currentUser?.userId ?? null;

  // Tutor identity for the header (real entitlement-scoped list, as on web).
  const tutors = useData<Tutor[]>(
    () => (learnerId ? api.listTutorsForLearner(learnerId) : Promise.resolve({ status: "success" as const, data: [] })),
    [learnerId],
    [],
  );
  const activeTutor = (tutors.data ?? []).find((tu) => tu.id === stageTutor);

  const session = useLessonSession({
    learnerId: learnerId ?? "",
    tutorSlug: stageTutor,
    mode: sessionMode,
    enabled: Boolean(learnerId),
    speak,
    // Explainer engagement events (ADR 0017): surface label + the durable
    // outbox fallback, so a dropped POST replays idempotently on flush.
    explainerSurface: tablet ? "tablet" : "phone",
    queueExplainerEvent: (sessionId, body) =>
      queueExplainerEvent(outbox, sessionId, body).then(() => flushOutbox()),
  });

  React.useEffect(() => () => stopSpeaking(), []);

  // Offline durability: arm the foreground auto-flush once, keep a durable
  // local copy of each prepared lesson, and queue a failed completion write so
  // it retries in the background (and across app restarts) — the copy on the
  // completeError card promises exactly this, no more.
  React.useEffect(() => { startOutboxAutoFlush(); }, []);
  React.useEffect(() => {
    if (session.status === "inStep" && session.sessionId && session.lesson && learnerId) {
      void lessonCache
        .put({ id: session.sessionId, learnerId, payload: session.lesson })
        .catch(() => {});
    }
  }, [session.status, session.sessionId, session.lesson, learnerId]);
  React.useEffect(() => {
    if (session.status === "completeError" && session.sessionId) {
      void queueLessonShellCompletion(outbox, session.sessionId).then(() => flushOutbox()).catch(() => {});
    }
  }, [session.status, session.sessionId]);

  // AIVO Focus protected session (Phase 14): the lesson-shell lifecycle
  // drives ONE adapter that (a) delegates to the legacy Lesson Lock stack
  // for the Aivo Pad v1 path — engage on first step, release on confirmed
  // completion, unlockOn semantics on early exit, all policy-gated and
  // no-op on unenrolled devices — and (b) runs the cross-platform Focus v2
  // session when the synced policy protects lessons and entitlement grants.
  const focusSession = useProtectedSession({
    sessionType: sessionMode === "homework" ? "tutor_homework" : "tutor_lesson",
    learnerId,
    sessionRef: session.sessionId ?? null,
    active: session.status === "inStep",
  });
  React.useEffect(() => {
    if (session.status === "complete") void focusSession.complete();
  }, [session.status, focusSession]);

  const exitAndSave = React.useCallback(() => {
    // The server-side pause/save is untouched (session.exitAndSave =
    // pauseLessonShellSession, resumable 7 days). Ending early honors the
    // Pad policy's unlockOn: under "session_end" the device unlocks; under
    // "lesson_complete" it stays locked TO THE AIVO APP (the learner lands
    // on the in-app home) until the lesson is finished, a teacher
    // overrides, or the session cap expires. The v2 focus session settles
    // with reason session_end BEFORE navigation so the guard lets us leave.
    void session.exitAndSave().finally(() => {
      void focusSession.exit().finally(() => {
        setScreen("home");
      });
    });
  }, [session, setScreen, focusSession]);

  // Fail closed: no authenticated learner → no lesson, no demo identity.
  if (!learnerId) {
    return (
      <View>
        <BackToHome />
        <View style={s.gate}>
          <Text style={s.gateTitle}>{t("states.inactiveTitle")}</Text>
          <Text style={s.gateBody}>{t("states.inactiveSub")}</Text>
          <Pressable onPress={() => setScreen("home")} accessibilityRole="button" style={s.gateBtn}>
            <Text style={s.gateBtnText}>{t("states.inactiveCta")}</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  const tutorName = session.tutor?.name ?? activeTutor?.name ?? stageTutor.charAt(0).toUpperCase() + stageTutor.slice(1);

  const header = (
    <View>
      <View style={s.header}>
        <View style={{ flex: 1 }}>
          <Text style={s.headerTutor}>{session.tutor?.emoji ? `${session.tutor.emoji} ` : ""}{tutorName}</Text>
          {session.lesson ? (
            <Text style={s.headerStep}>
              {t("stepOf", { current: Math.min(session.stepIndex + 1, session.lesson.steps.length), total: session.lesson.steps.length })}
            </Text>
          ) : null}
        </View>
        {/* Capability-accurate Focus status — renders only while protected. */}
        <FocusStatusChip />
        <Pressable onPress={exitAndSave} accessibilityRole="button" accessibilityLabel={t("a11y.exitLesson")} style={s.exitBtn}>
          <Text style={s.exitBtnText}>{t("breakEndSave")}</Text>
        </Pressable>
      </View>
      {/* Honest reduced-protection note when platform protection degraded. */}
      <FocusDegradedBanner />
    </View>
  );

  let body: React.ReactNode;
  if (session.status === "loading") {
    body = (
      <View style={s.gate}>
        <ActivityIndicator color={C.primary} />
        <Text style={[s.gateBody, { marginTop: 10 }]}>{t("states.loadingTitle", { tutor: tutorName })}</Text>
      </View>
    );
  } else if (session.status === "error") {
    body = (
      <View style={s.gate}>
        <Text style={s.gateTitle}>{t("states.unavailableTitle", { tutor: tutorName })}</Text>
        <Text style={s.gateBody}>{session.error ?? t("states.unavailableSub", { tutor: tutorName })}</Text>
        <Pressable onPress={() => session.start()} accessibilityRole="button" style={s.gateBtn}>
          <Text style={s.gateBtnText}>{t("states.unavailableCta")}</Text>
        </Pressable>
      </View>
    );
  } else if (session.status === "systemState" && session.systemState) {
    body = (
      <SystemStateCard
        state={session.systemState as Exclude<typeof session.systemState, "ready" | "resume">}
        tutorName={tutorName}
        context={session.stateContext}
        onRetry={() => session.start()}
        onBack={() => setScreen("home")}
      />
    );
  } else if (session.status === "resumeOffer" && session.resume) {
    body = (
      <ResumeCard
        resume={session.resume}
        onKeepGoing={() => session.start({ resumeSessionId: session.resume!.sessionId })}
        onStartFresh={() => session.start({ startFresh: true })}
      />
    );
  } else if (session.status === "saving") {
    body = (
      <View style={s.gate}>
        <ActivityIndicator color={C.primary} />
        <Text style={[s.gateBody, { marginTop: 10 }]}>{t("completeSaving")}</Text>
      </View>
    );
  } else if (session.status === "completeError") {
    // The lesson is done but the durable completion write failed — an honest
    // error with retry; never a celebration until the server confirms.
    body = (
      <View style={s.gate}>
        <Text style={s.gateTitle}>{t("completeErrorTitle")}</Text>
        <Text style={s.gateBody}>{t("completeErrorBody")}</Text>
        <Pressable onPress={session.retryCompletion} accessibilityRole="button" style={s.gateBtn}>
          <Text style={s.gateBtnText}>{t("tryAgain")}</Text>
        </Pressable>
        {/* True by construction: the effect above queued this completion in the
            durable outbox and armed the foreground auto-flush. */}
        <Text style={[s.gateBody, { marginTop: 10, fontSize: 12.5 }]}>
          {t("states.offlineSub")}
        </Text>
      </View>
    );
  } else if (session.status === "complete" && session.summary) {
    body = <CompleteCard summary={session.summary} onDone={() => setScreen("complete")} />;
  } else if (session.onBreak) {
    body = <BreakOverlayCard onResume={() => void session.endBreak()} onExit={exitAndSave} />;
  } else if (session.step && session.lesson && session.tutor) {
    // Brain-driven render flags (design §5): high contrast swaps the tutor
    // accents for the near-black-on-white set; reduced motion reaches the
    // explainer player (the OS setting still wins inside it).
    const shellTutor = session.renderProfile?.highContrast
      ? { ...session.tutor, color: "#4C1D95", tint: "#FFFFFF", border: "#0F172A" }
      : session.tutor;
    // Pre-lesson explainer (ADR 0017): mounts inside the welcome step only.
    // Descriptor absent (flag off) ⇒ slot null ⇒ the card is unchanged.
    const explainerSlot =
      session.step.kind === "welcome" && session.explainer && session.explainerView !== "hidden" ? (
        <ExplainerCardNative
          explainer={session.explainer}
          view={session.explainerView}
          tutor={shellTutor}
          largeText={Boolean(session.renderProfile?.largeText)}
          reducedMotion={Boolean(session.renderProfile?.reducedMotion)}
          tablet={tablet}
          onBegin={session.beginExplainer}
          onComplete={session.completeExplainer}
          onSkip={session.skipExplainer}
          onReplay={session.replayExplainer}
          onEvent={session.logExplainerEvent}
        />
      ) : null;
    const activity = (
      <StepActivity
        key={session.step.id}
        step={session.step}
        lesson={session.lesson}
        renderProfile={session.renderProfile}
        tutor={shellTutor}
        phase={session.phase}
        awaitingNext={session.awaitingNext}
        onAnswer={session.answer}
        onNext={session.next}
        onExit={exitAndSave}
        onVoiceUnsupported={session.voiceFallback}
        explainerSlot={explainerSlot}
      />
    );
    const feedback = (
      <>
        <FeedbackBanner
          phase={session.phase}
          feedback={session.feedback}
          revealedHints={session.revealedHints}
          anotherWayText={session.anotherWayText}
          encouragement={session.encouragement}
        />
        {session.awaitingNext ? (
          <ScanTarget onActivate={session.next} label={t("next")}>
            <Pressable onPress={session.next} accessibilityRole="button" style={s.nextBtn}>
              <Text style={s.nextBtnText}>{t("next")}</Text>
            </Pressable>
          </ScanTarget>
        ) : null}
      </>
    );
    const supports = session.step.kind !== "welcome" ? (
      <SupportToolbar
        onStuck={() => void session.stuck()}
        onAnotherWay={() => void session.anotherWay()}
        onReadAloud={() => {
          const step = session.step!;
          session.readAloud(step.readAloud ?? (session.renderProfile?.simplifiedCopy ? step.simplePrompt ?? step.prompt : step.prompt));
        }}
        onBreak={() => void session.startBreak()}
        disabled={session.awaitingNext}
      />
    ) : null;
    body = tablet ? (
      <View style={s.twoCol}>
        <View style={{ flex: 1.2 }}>{activity}{feedback}</View>
        <View style={{ flex: 1 }}>{supports}</View>
      </View>
    ) : (
      <>
        {activity}
        {feedback}
        {supports}
      </>
    );
  } else {
    body = null;
  }

  const inLesson = session.status === "inStep";
  return (
    <View>
      <BackToHome />
      {header}
      {inLesson ? <LessonRoadmap stageIndex={session.stageIndex} /> : null}
      {inLesson ? <MasteryBar masteryStart={session.masteryStart} masteryEst={session.masteryEst} stars={session.stars} /> : null}
      {session.usage?.exhausted ? (
        <View style={s.usageBanner}>
          <Text style={s.usageBannerText}>{t("states.weeklyLimitTitle", { tutor: tutorName })}</Text>
        </View>
      ) : null}
      {body}
      {session.breakNudge && !session.onBreak ? (
        <View style={s.nudgeBar} accessibilityLiveRegion="polite">
          <Text style={s.nudgeText}>{t("breakNudge")}</Text>
          <Pressable
            onPress={() => void session.startBreak()}
            accessibilityRole="button"
            style={s.nudgeTakeBtn}
          >
            <Text style={s.nudgeTakeText}>{t("takeBreak")}</Text>
          </Pressable>
          <Pressable
            onPress={session.dismissBreakNudge}
            accessibilityRole="button"
            accessibilityLabel={t("breakNudgeDismiss")}
            style={s.nudgeDismissBtn}
          >
            <Text style={s.nudgeDismissText}>{t("breakNudgeDismiss")}</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: "#fff", borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.lg, padding: 14, marginBottom: 12, ...shadow(3) },
  headerTutor: { fontWeight: "800", fontSize: 15, color: C.ink },
  headerStep: { fontSize: 12, color: C.muted, fontFamily: FONT.body, marginTop: 2 },
  exitBtn: { borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, paddingHorizontal: 11, paddingVertical: 8 },
  exitBtnText: { fontWeight: "800", fontSize: 12, color: C.muted },
  gate: { backgroundColor: "#fff", borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.lg, padding: 18, marginBottom: 16, ...shadow(2) },
  gateTitle: { fontFamily: FONT.headingMd, fontWeight: "800", fontSize: 20, color: C.ink, marginBottom: 6 },
  gateBody: { fontFamily: FONT.body, color: C.muted, fontWeight: "600", lineHeight: 20 },
  gateBtn: { marginTop: 14, alignSelf: "flex-start", borderRadius: RADIUS.md, backgroundColor: C.primary, paddingHorizontal: 16, paddingVertical: 10 },
  gateBtnText: { color: "#fff", fontWeight: "800" },
  nextBtn: { borderRadius: RADIUS.md, backgroundColor: C.primary, paddingVertical: 13, alignItems: "center", marginBottom: 12 },
  nextBtnText: { color: "#fff", fontWeight: "800", fontSize: 15 },
  twoCol: { flexDirection: "row", gap: 18, alignItems: "flex-start" },
  usageBanner: { backgroundColor: C.warnWash, borderWidth: 1, borderColor: C.warnBorderGold, borderRadius: RADIUS.md, padding: 12, marginBottom: 12 },
  usageBannerText: { fontWeight: "800", fontSize: 13, color: C.warnInkBrown },

  // Break-nudge banner (web LessonShellClient parity): gentle prompt after a
  // few steps without a break, always dismissible.
  nudgeBar: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: C.slateInk, borderRadius: 999, paddingVertical: 8, paddingLeft: 16, paddingRight: 8, marginTop: 14, ...shadow(3) },
  nudgeText: { flex: 1, color: "#fff", fontSize: 13, fontWeight: "700" },
  nudgeTakeBtn: { backgroundColor: "rgba(255,255,255,0.15)", borderRadius: 999, paddingHorizontal: 12, minHeight: 36, justifyContent: "center" },
  nudgeTakeText: { color: "#fff", fontSize: 12.5, fontWeight: "800" },
  nudgeDismissBtn: { borderRadius: 999, paddingHorizontal: 10, minHeight: 36, justifyContent: "center" },
  nudgeDismissText: { color: "rgba(255,255,255,0.85)", fontSize: 12.5, fontWeight: "800" },
});
