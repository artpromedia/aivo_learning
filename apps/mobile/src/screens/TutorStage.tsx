import * as React from "react";
import { View, Text, Pressable, ActivityIndicator, ScrollView, StyleSheet } from "react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import { C, FONT, RADIUS, shadow } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Tutor } from "@mobile/shared";
import { useApp, useRouteIntent } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";
import { BackToHome } from "@mobile/components/LearnerBits";
import { ScanTarget, useRenderProfileSwitchScan } from "@mobile/components/SwitchScan";
import { speak, stopSpeaking } from "@mobile/speak";
import { useLessonSession } from "@/lib/lesson-shell/useLessonSession";
import { queueExplainerEvent, queueLessonShellCompletion } from "@/lib/offline/offlineOutbox";
import { ExplainerCardNative } from "@mobile/components/explainerShell";
import { flushOutbox, lessonCache, outbox, startOutboxAutoFlush } from "@mobile/lib/offline";
import { useProtectedSession } from "@mobile/focus/useProtectedSession";
import { FocusStatusChip, FocusDegradedBanner } from "@mobile/components/FocusSessionChrome";
import { LessonChat } from "@mobile/components/LessonChat";
import { LessonLiveRail } from "@mobile/components/LessonLiveRail";
import { WhyLessonChip } from "@mobile/components/WhyLessonChip";
import {
  AacQuickWords,
  AgentOfferSheet,
  AgentSayBubble,
  AgentStatusLine,
  BreakOverlayCard,
  CompleteCard,
  FeedbackBanner,
  LessonRoadmap,
  MasteryBar,
  PhoneSupportBar,
  ResumeCard,
  StageCounter,
  StepActivity,
  SupportToolbar,
  SystemStateCard,
  type AacKind,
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
 *
 * Phone lesson chrome (Design: AIVO Learner Shell spec §2 — condensed lesson
 * chrome, Phase 4 polish): App.tsx's lesson-mode branch suppresses the
 * greeting header and hands this screen the full flex column, so the phone
 * layout here owns its own ScrollView, shows ONE compact stage header (tutor ·
 * "Step X of Y" · exit) above the activity, replaces the six-dot roadmap with
 * the one-line "Stage X of Y · label" counter (the described roadmap lives in
 * the "⋯" sheet), and pins PhoneSupportBar in a non-scrolling footer slot
 * with safe-area bottom padding. Tablets keep the in-flow layout and rail.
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

  // Brain render-profile switch-scan flag (design §5): the session's flag is
  // a SECOND enable source for the app-level scanner — either the learner's
  // synced device preference or this flag alone suffices, as on web. Clears
  // when the lesson surface unmounts.
  useRenderProfileSwitchScan(Boolean(session.renderProfile?.switchScan));

  // Offline durability: arm the foreground auto-flush once, keep a durable
  // local copy of each prepared lesson, and queue a failed completion write so
  // it retries in the background (and across app restarts) — the copy on the
  // completeError card promises exactly this, no more.
  React.useEffect(() => { startOutboxAutoFlush(); }, []);

  // Offline banner signal (design §3: offline is NOT a gate). Two honest
  // sources: the hook's navigator.onLine mirror (real on web builds; native
  // has no such API and stays true) and the durable outbox depth — queued
  // writes mean our API is unreachable, the native equivalent of "offline".
  // While anything is queued this screen also keeps draining the outbox, so
  // the banner's promise ("saves when we're back") is actively true here.
  const [queuedWrites, setQueuedWrites] = React.useState(0);
  React.useEffect(() => {
    let alive = true;
    const tick = () => {
      void outbox
        .size()
        .then((n) => {
          if (!alive) return;
          setQueuedWrites(n);
          if (n > 0) void flushOutbox();
        })
        .catch(() => {});
    };
    tick();
    const iv = setInterval(tick, 12000);
    return () => { alive = false; clearInterval(iv); };
  }, []);
  const offline = session.online === false || queuedWrites > 0;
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

  // Read the current step aloud (accommodation-aware) — one path shared by
  // the support toolbar, the phone bottom bar and the AAC "Again please".
  const readCurrentAloud = React.useCallback(() => {
    const step = session.step;
    if (!step) return;
    session.readAloud(step.readAloud ?? (session.renderProfile?.simplifiedCopy ? step.simplePrompt ?? step.prompt : step.prompt));
  }, [session]);

  // AAC quick words (Pad design): every tap speaks and logs stage_help_request
  // `{ aac: … }` (prototype parity), then routes to its support — help opens
  // the stuck ladder, again re-speaks the prompt (read_aloud_requested), break
  // starts a break; "I did it" is the spoken phrase + the logged event only.
  const handleAac = React.useCallback(
    (kind: AacKind, phrase: string) => {
      session.stageEvent("stage_help_request", { aac: kind });
      if (kind === "again") {
        readCurrentAloud();
        return;
      }
      speak(phrase);
      if (kind === "help") void session.stuck();
      else if (kind === "break") void session.startBreak();
    },
    [session, readCurrentAloud],
  );

  // Fail closed: no authenticated learner → no lesson, no demo identity.
  if (!learnerId) {
    const gate = (
      <View>
        <BackToHome />
        <View style={s.gate}>
          <Text style={s.gateTitle}>{t("states.inactiveTitle")}</Text>
          <Text style={s.gateBody}>{t("states.inactiveSub")}</Text>
          <ScanTarget onActivate={() => setScreen("home")} label={t("states.inactiveCta")} radius={RADIUS.md}>
            <Pressable onPress={() => setScreen("home")} accessibilityRole="button" style={s.gateBtn}>
              <Text style={s.gateBtnText}>{t("states.inactiveCta")}</Text>
            </Pressable>
          </ScanTarget>
        </View>
      </View>
    );
    // Phone lesson mode owns its scroll (App.tsx hands over the full column).
    return tablet ? gate : (
      <ScrollView contentContainerStyle={s.phoneScroll} showsVerticalScrollIndicator={false}>{gate}</ScrollView>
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
        <ScanTarget onActivate={exitAndSave} label={t("a11y.exitLesson")} radius={RADIUS.md}>
          <Pressable onPress={exitAndSave} accessibilityRole="button" accessibilityLabel={t("a11y.exitLesson")} style={s.exitBtn}>
            <Text style={s.exitBtnText}>{t("breakEndSave")}</Text>
          </Pressable>
        </ScanTarget>
      </View>
      {/* Honest reduced-protection note when platform protection degraded. */}
      <FocusDegradedBanner />
      {/* Curriculum transparency ("Why this lesson?"): reads the run's REAL
          persisted provenance + the session's adaptation decision when one is
          recorded. Renders nothing until the read answers, and never for
          Pre-Symbolic functioning — the chip gates itself (web parity). */}
      {session.sessionId && learnerId ? (
        <WhyLessonChip sessionId={session.sessionId} learnerId={learnerId} />
      ) : null}
    </View>
  );

  let body: React.ReactNode;
  // Phone-only: PhoneSupportBar leaves the scrolling column for the pinned
  // footer slot below the ScrollView (spec §2 — supports always reachable).
  let phoneFooter: React.ReactNode = null;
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
        <ScanTarget onActivate={() => session.start()} label={t("states.unavailableCta")} radius={RADIUS.md}>
          <Pressable onPress={() => session.start()} accessibilityRole="button" style={s.gateBtn}>
            <Text style={s.gateBtnText}>{t("states.unavailableCta")}</Text>
          </Pressable>
        </ScanTarget>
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
        onStartBaseline={() => setScreen("baseline")}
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
        <ScanTarget onActivate={session.retryCompletion} label={t("tryAgain")} radius={RADIUS.md}>
          <Pressable onPress={session.retryCompletion} accessibilityRole="button" style={s.gateBtn}>
            <Text style={s.gateBtnText}>{t("tryAgain")}</Text>
          </Pressable>
        </ScanTarget>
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
      ? { ...session.tutor, color: C.primaryHighContrast, tint: C.slateBg, border: C.slateInk }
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
        onLearnerEvent={session.stageEvent}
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
            <Pressable onPress={session.next} accessibilityRole="button" testID="lesson-next" style={s.nextBtn}>
              <Text style={s.nextBtnText}>{t("next")}</Text>
            </Pressable>
          </ScanTarget>
        ) : null}
      </>
    );
    // Supports per surface (design parity): the tablet keeps the toolbar in
    // its rail plus the AAC quick-words strip under the stage area; the phone
    // gets the bottom pill bar (stuck · read aloud · break · ⋯ sheet) instead
    // of the inline toolbar — same actions, the design's phone shape.
    const openChat = () => session.openChat(true);
    const supports = session.step.kind !== "welcome" ? (
      tablet ? (
        <SupportToolbar
          onStuck={() => void session.stuck()}
          onAnotherWay={() => void session.anotherWay()}
          onReadAloud={readCurrentAloud}
          onBreak={() => void session.startBreak()}
          // Pad design: the support pill's fifth action is "💬 Ask {tutor}".
          onAskTutor={openChat}
          tutorName={shellTutor.name}
          disabled={session.awaitingNext}
        />
      ) : (
        <PhoneSupportBar
          tutor={shellTutor}
          disabled={session.awaitingNext}
          // The "⋯" sheet's described Today's-plan roadmap (spec §2).
          stageIndex={session.stageIndex}
          onStuck={() => void session.stuck()}
          onReadAloud={readCurrentAloud}
          onBreak={() => void session.startBreak()}
          onAnotherWay={() => void session.anotherWay()}
          // Phone design: "💬 Ask {tutor}" lives in the "⋯" more-sheet.
          onAskTutor={openChat}
          onExit={exitAndSave}
        />
      )
    ) : null;
    // AAC quick words on EVERY surface (spec §5): the Pad keeps the strip in
    // its live rail; phones render the same card in the lesson column — the
    // old tablet-only gate is gone.
    const aacStrip = session.step.kind !== "welcome" ? (
      <AacQuickWords tutorName={shellTutor.name} disabled={session.awaitingNext} onTap={handleAac} />
    ) : null;
    // In-lesson chat (web ChatDrawer parity): the SAME api.tutorTurn call with
    // the SAME { sessionId, stepId, prompt, mode } context, so the server's
    // deterministic homework guardrail and crisis-safety routes apply here
    // exactly as they do on web. Phone → bottom sheet; Pad → 340px side panel.
    const stepPrompt = session.renderProfile?.simplifiedCopy
      ? session.step.simplePrompt ?? session.step.prompt
      : session.step.prompt;
    const chat = session.chatOpen ? (
      <LessonChat
        variant={tablet ? "panel" : "sheet"}
        tutor={shellTutor}
        learnerId={learnerId}
        tutorSlug={stageTutor}
        mode={sessionMode}
        sessionId={session.sessionId}
        stepId={session.step.id}
        stepPrompt={stepPrompt || null}
        onClose={() => session.openChat(false)}
        onLog={session.logChat}
      />
    ) : null;
    // Agent `say` surface (spec §2): the accepted utterance in FULL under the
    // tutor emoji + "{tutor} says:" prefix, above the support bar — additive,
    // polite, never focus-stealing. Mounted for every non-welcome step kind
    // so an applied say can never be silently dropped; activating it reads
    // the line aloud through the accommodation-aware path (session.readAloud).
    const sayBubble = session.step.kind !== "welcome" ? (
      <AgentSayBubble text={session.agentSay} tutor={shellTutor} onSpeak={(line) => session.readAloud(line)} />
    ) : null;
    // Agent offers are confirm-first (spec §2): the agent only ASKS, through
    // ONE bottom sheet for both offer kinds. Accept runs the hook's EXISTING
    // break flow (acceptAgentBreak → startBreak → the BreakOverlayCard break
    // screen); "Finish up" routes confirmAgentEndEarly through the SAME
    // save-and-exit path the header uses (exitAndSave → home), so the learner
    // is never left on a stale stage. Keep going / hardware back declines —
    // honored without re-offer this step (the hook tracks it).
    const agentOffer: "break" | "endEarly" | null = session.agentBreakOffer
      ? "break"
      : session.agentEndEarlyOffer
        ? "endEarly"
        : null;
    const offerSheet = agentOffer ? (
      <AgentOfferSheet
        offer={agentOffer}
        reducedMotion={Boolean(session.renderProfile?.reducedMotion)}
        onAccept={
          agentOffer === "break"
            ? session.acceptAgentBreak
            : () => { session.confirmAgentEndEarly(); exitAndSave(); }
        }
        onKeepGoing={agentOffer === "break" ? session.declineAgentBreak : session.declineAgentEndEarly}
      />
    ) : null;
    if (tablet) {
      body = (
        <View style={s.twoCol}>
          <View style={{ flex: 1.2 }}>{activity}{feedback}{sayBubble}</View>
          {/* Pad live rail (design): today's plan · key words · AAC · brain line. */}
          <View style={{ flex: 1 }}>
            {supports}
            <LessonLiveRail
              step={session.step}
              lesson={session.lesson}
              tutor={shellTutor}
              renderProfile={session.renderProfile}
              stageIndex={session.stageIndex}
              aacSlot={aacStrip}
            />
          </View>
          {chat}
          {offerSheet}
        </View>
      );
    } else {
      // Phone: the support bar pins below the scroll (footer slot); the AAC
      // strip keeps the design's rail order (after the activity + feedback);
      // the say bubble sits above the support bar, at the column's end.
      body = (
        <>
          {activity}
          {feedback}
          {aacStrip}
          {sayBubble}
          {chat}
          {offerSheet}
        </>
      );
      phoneFooter = supports;
    }
  } else {
    body = null;
  }

  const inLesson = session.status === "inStep";
  const breakNudge = session.breakNudge && !session.onBreak ? (
    <View style={s.nudgeBar} accessibilityLiveRegion="polite">
      <Text style={s.nudgeText}>{t("breakNudge")}</Text>
      <ScanTarget onActivate={() => void session.startBreak()} label={t("takeBreak")} radius={999}>
        <Pressable
          onPress={() => void session.startBreak()}
          accessibilityRole="button"
          style={s.nudgeTakeBtn}
        >
          <Text style={s.nudgeTakeText}>{t("takeBreak")}</Text>
        </Pressable>
      </ScanTarget>
      <ScanTarget onActivate={session.dismissBreakNudge} label={t("breakNudgeDismiss")} radius={999}>
        <Pressable
          onPress={session.dismissBreakNudge}
          accessibilityRole="button"
          accessibilityLabel={t("breakNudgeDismiss")}
          style={s.nudgeDismissBtn}
        >
          <Text style={s.nudgeDismissText}>{t("breakNudgeDismiss")}</Text>
        </Pressable>
      </ScanTarget>
    </View>
  ) : null;
  const column = (
    <>
      {/* Offline is NOT a gate (design §3): the saved lesson keeps playing,
          writes queue durably, and this persistent top banner says exactly
          that — same copy/key as the web shell's banner. */}
      {offline && (inLesson || session.status === "saving" || session.status === "completeError") ? (
        <View style={s.offlineBanner} accessibilityRole="alert" accessibilityLiveRegion="polite">
          <Text style={s.offlineBannerText}>{t("offlineBanner")}</Text>
        </View>
      ) : null}
      {header}
      {/* Roadmap per surface (spec §2): the tablet keeps the six-dot row;
          the phone gets the one-line "Stage X of Y · label" counter — the
          full described list lives in the "⋯" supports sheet. */}
      {inLesson ? (tablet ? <LessonRoadmap stageIndex={session.stageIndex} /> : <StageCounter stageIndex={session.stageIndex} />) : null}
      {/* One polite status line for the MOST RECENT applied agent action
          (spec §2), near the stage counter — shown ~4s, never a spinner,
          never set for refused actions (the hook guarantees that). */}
      {inLesson ? <AgentStatusLine status={session.agentStatus} /> : null}
      {inLesson ? <MasteryBar masteryStart={session.masteryStart} masteryEst={session.masteryEst} stars={session.stars} /> : null}
      {session.usage?.exhausted ? (
        <View style={s.usageBanner}>
          <Text style={s.usageBannerText}>{t("states.weeklyLimitTitle", { tutor: tutorName })}</Text>
        </View>
      ) : null}
      {body}
      {breakNudge}
    </>
  );
  if (tablet) {
    // Tablet: in-flow inside the app chrome's ScrollView, as before.
    return (
      <View>
        <BackToHome />
        {column}
      </View>
    );
  }
  // Phone lesson mode (spec §2): the stage owns the full column — its own
  // ScrollView plus the pinned, non-scrolling footer slot for the support
  // bar (safe-area aware; the Shell's SafeAreaView covers the top only).
  // Back navigation folds into the stage header's save-and-exit control, so
  // exactly one compact header sits above the activity.
  return (
    <View style={s.phoneRoot}>
      <ScrollView contentContainerStyle={s.phoneScroll} showsVerticalScrollIndicator={false}>
        {column}
      </ScrollView>
      {phoneFooter ? <PhoneFooterSlot>{phoneFooter}</PhoneFooterSlot> : null}
    </View>
  );
}

/** Non-scrolling footer slot for the pinned phone support bar — safe-area
 *  bottom padding via the insets context (null-safe: renders with the 10px
 *  floor when no SafeAreaProvider is mounted, e.g. under test). */
function PhoneFooterSlot({ children }: { children: React.ReactNode }) {
  const insets = React.useContext(SafeAreaInsetsContext);
  return (
    <View style={[s.phoneFooter, { paddingBottom: Math.max(insets?.bottom ?? 0, 10) }]} testID="lesson-footer-slot">
      {children}
    </View>
  );
}

const s = StyleSheet.create({
  // Phone lesson-mode column (spec §2): the stage owns scrolling; the footer
  // slot below the ScrollView never scrolls away.
  phoneRoot: { flex: 1 },
  phoneScroll: { padding: 18, paddingBottom: 28 },
  phoneFooter: { paddingHorizontal: 18, paddingTop: 6 },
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

  // Offline continuity strip (design §3) — persistent, non-blocking, top.
  offlineBanner: { backgroundColor: C.warnWash, borderWidth: 1, borderColor: C.warnBorderGold, borderRadius: RADIUS.md, paddingVertical: 7, paddingHorizontal: 12, marginBottom: 10 },
  offlineBannerText: { fontSize: 11.5, fontWeight: "800", color: C.warnInkBrown, textAlign: "center" },

  // Break-nudge banner (web LessonShellClient parity): gentle prompt after a
  // few steps without a break, always dismissible.
  nudgeBar: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: C.slateInk, borderRadius: 999, paddingVertical: 8, paddingLeft: 16, paddingRight: 8, marginTop: 14, ...shadow(3) },
  nudgeText: { flex: 1, color: "#fff", fontSize: 13, fontWeight: "700" },
  nudgeTakeBtn: { backgroundColor: "rgba(255,255,255,0.15)", borderRadius: 999, paddingHorizontal: 12, minHeight: 36, justifyContent: "center" },
  nudgeTakeText: { color: "#fff", fontSize: 12.5, fontWeight: "800" },
  nudgeDismissBtn: { borderRadius: 999, paddingHorizontal: 10, minHeight: 36, justifyContent: "center" },
  nudgeDismissText: { color: "rgba(255,255,255,0.85)", fontSize: 12.5, fontWeight: "800" },
});
