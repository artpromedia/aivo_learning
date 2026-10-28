import * as React from "react";
import { View, Text, Pressable, ScrollView, StyleSheet, AccessibilityInfo } from "react-native";
import { C, FONT, RADIUS, shadow } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Learner, BrainProfile } from "@mobile/shared";
import { useApp } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";
import { Loading, ErrorState } from "@mobile/components/StateKit";
import { Card, GradientButton, OutlineButton } from "@mobile/components/ui";
import { navIntent } from "@mobile/routeParity";
import { BrainCloneVisual, CATEGORY_COLOR } from "@mobile/components/BrainCloneVisual";
import { speak, stopSpeaking } from "@mobile/speak";
import {
  buildStoryboard,
  modeForStatus,
  profileToDecisions,
  openingCopy,
  DISCLOSURE,
  PRIVACY_NOTE,
  PROFILE_CAN_CHANGE,
  IN_FLIGHT_STATUSES,
  type ConfidenceLevel,
  type Decision,
  type ReadinessReport,
  type StoryboardStage,
} from "@/lib/brain-clone";

/**
 * Mobile parent Brain Clone watch (prompt §12). Preserves the two labeled brains, directional
 * transfer, real stage status, evidence-source explanations, review, approval, replay/skip, failure
 * recovery, and reduced motion — never a spinner + "building profile". Consumes the same isomorphic
 * `lib/brain-clone` core and the same `api` as the web app, so web and mobile stay truthful in lockstep.
 */

const CONF_LABEL: Record<ConfidenceLevel, string> = {
  high: "confHigh",
  medium: "confMedium",
  low: "confLow",
  needs_more_evidence: "confNeedsMore",
};

function signatureFor(learnerId: string) {
  let h = 0;
  for (let i = 0; i < learnerId.length; i++) h = (h * 31 + learnerId.charCodeAt(i)) % 360;
  return { primaryHue: h, accentHues: [(h + 150) % 360, (h + 40) % 360], pulseMs: 1400 };
}

function useReducedMotion(): boolean {
  const [reduced, setReduced] = React.useState(false);
  React.useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => alive && setReduced(v));
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduced);
    return () => {
      alive = false;
      sub?.remove?.();
    };
  }, []);
  return reduced;
}

function Chips({ decision }: { decision: Decision }) {
  const t = useTranslations("mobile.pages.brainCloneWatch");
  return (
    <View style={st.chips}>
      {decision.provenance.sources.map((src, i) => (
        <View key={`${src.source}_${i}`} style={[st.chip, src.source === "system_inference" ? st.chipInfer : st.chipSrc]}>
          <Text style={[st.chipText, src.source === "system_inference" ? st.chipTextInfer : st.chipTextSrc]}>
            {src.label}
            {src.detail ? ` · ${src.detail}` : ""}
          </Text>
        </View>
      ))}
      <View style={[st.chip, decision.provenance.needsMoreEvidence ? st.chipWarn : st.chipConf]}>
        <Text style={[st.chipText, decision.provenance.needsMoreEvidence ? st.chipTextWarn : st.chipTextConf]}>
          {t(CONF_LABEL[decision.provenance.confidence])}
        </Text>
      </View>
    </View>
  );
}

function StageCard({ stage }: { stage: StoryboardStage }) {
  const t = useTranslations("mobile.pages.brainCloneWatch");
  return (
    <Card style={st.stageCard}>
      <View style={st.stageHead}>
        <View style={st.stageNum}>
          <Text style={st.stageNumText}>{stage.index}</Text>
        </View>
        <Text style={st.stageTitle}>{stage.title}</Text>
        {stage.indeterminate ? (
          <View style={st.inprogress}>
            <Text style={st.inprogressText}>{t("inProgress")}</Text>
          </View>
        ) : null}
      </View>
      <Text style={st.stageCaption}>{stage.caption}</Text>
      {stage.decisions.map((d) => (
        <View key={d.id} style={st.decision}>
          <View style={st.decisionHead}>
            <View style={[st.dot, { backgroundColor: CATEGORY_COLOR[d.category] }]} />
            <Text style={st.decisionTitle}>{d.title}</Text>
          </View>
          <Text style={st.decisionSummary}>{d.summary}</Text>
          {d.whatChanges.map((w, i) => (
            <Text key={i} style={st.bullet}>
              • {w}
            </Text>
          ))}
          <Chips decision={d} />
          {d.conflicts?.map((c) => (
            <Text key={c.id} style={st.conflict}>
              {c.parentCopy}
            </Text>
          ))}
        </View>
      ))}
    </Card>
  );
}

function SourcePanel({ ready }: { ready: ReadinessReport }) {
  const t = useTranslations("mobile.pages.brainCloneWatch");
  const complete = ready.sources.filter((s) => s.status === "complete");
  const pending = ready.sources.filter((s) => s.status === "pending");
  const excluded = ready.sources.filter((s) => s.status === "excluded");
  return (
    <Card style={st.sourceCard}>
      <Text style={st.sourceTitle}>{t("builtFromSources", { count: complete.length })}</Text>
      {complete.map((s) => (
        <Text key={s.type} style={st.sourceOk}>
          ✓ {s.label}
        </Text>
      ))}
      {pending.map((s) => (
        <Text key={s.type} style={st.sourcePending}>
          ○ {s.label} {t("notSubmitted")}
        </Text>
      ))}
      {excluded.map((s) => (
        <Text key={s.type} style={st.sourceExcluded}>
          ⚠ {s.label} {t("excluded", { reason: s.excludedReason ?? "" })}
        </Text>
      ))}
    </Card>
  );
}

export function BrainCloneWatch({ tablet }: { tablet?: boolean }) {
  void tablet;
  const t = useTranslations("mobile.pages.brainCloneWatch");
  const { detail, setScreen, navigate } = useApp();
  const id = detail?.id ?? "";
  const reducedMotion = useReducedMotion();

  const learner = useData<Learner | undefined>(() => api.getLearner(id), [id], undefined as never);
  const brain = useData<BrainProfile>(() => api.getBrainProfile(id), [id], undefined as never);
  const readiness = useData<ReadinessReport | null>(() => api.getBrainCloneReadiness(id), [id], null);

  const [visibleCount, setVisibleCount] = React.useState(1);
  const [playing, setPlaying] = React.useState(true);
  const [soundOn, setSoundOn] = React.useState(false);
  const [approving, setApproving] = React.useState(false);

  const firstName = learner.data?.firstName ?? t("yourLearner");
  const profile = brain.data;
  const ready = readiness.data;
  const status = ready?.status ?? "awaiting_required_inputs";
  const realProfile = status === "review_required" || status === "approved" || status === "amended";
  const mode = modeForStatus(status, realProfile);
  const failed = status === "failed";
  const signature = React.useMemo(() => signatureFor(id), [id]);

  const storyboard = React.useMemo(() => {
    if (!profile) return null;
    const decisions = profileToDecisions(profile, {
      hasIep: ready?.sources?.some((s) => s.type === "iep_document" && s.status === "complete") ?? false,
    });
    return buildStoryboard({
      learnerFirstName: firstName,
      mode,
      decisions,
      visualSignature: signature,
      live: mode === "live" ? { status, failed } : undefined,
    });
  }, [profile, ready, firstName, mode, signature, status, failed]);

  // REPLAY: timed explanatory reveal (clearly a replay). LIVE never uses a timer.
  React.useEffect(() => {
    if (!storyboard || mode !== "replay" || reducedMotion || !playing) return;
    if (visibleCount >= storyboard.totalStages) return;
    const t = setTimeout(() => setVisibleCount((c) => Math.min(storyboard.totalStages, c + 1)), 3400);
    return () => clearTimeout(t);
  }, [storyboard, mode, reducedMotion, playing, visibleCount]);

  // LIVE: poll the durable status; the backend drives advancement.
  React.useEffect(() => {
    if (mode !== "live" || !IN_FLIGHT_STATUSES.includes(status)) return;
    const iv = setInterval(() => readiness.reload(), 4000);
    return () => clearInterval(iv);
  }, [mode, status, readiness]);

  const revealedCount = React.useMemo(() => {
    if (!storyboard) return 1;
    if (mode === "live") return Math.max(1, storyboard.completedStageCount + 1);
    if (reducedMotion) return storyboard.totalStages;
    return visibleCount;
  }, [storyboard, mode, reducedMotion, visibleCount]);

  const currentStage = storyboard ? storyboard.stages[Math.min(revealedCount, storyboard.totalStages) - 1] : null;
  const stageIndex = currentStage?.index;
  const narration = currentStage?.narration;

  // Announce the current step to the screen reader; optionally read it aloud.
  React.useEffect(() => {
    if (!narration) return;
    AccessibilityInfo.announceForAccessibility?.(narration);
    if (soundOn) speak(narration);
    return () => stopSpeaking();
  }, [stageIndex, soundOn, narration]);

  if (learner.status === "loading" || brain.status === "loading" || readiness.status === "loading") {
    return <Loading />;
  }
  if (readiness.status === "error" || !ready) {
    return <ErrorState onRetry={readiness.reload} />;
  }

  const Back = (
    <Pressable onPress={() => setScreen("learner-detail")} accessibilityRole="button" style={st.back}>
      <Text style={st.backText}>‹ {t("back")}</Text>
    </Pressable>
  );

  // No durable profile yet — truthful pre-build state.
  if (!realProfile && !failed) {
    return (
      <ScrollView contentContainerStyle={st.screen}>
        {Back}
        <Text style={st.h1}>{t("buildingBrain", { name: firstName })}</Text>
        <Text style={st.disclosure}>{DISCLOSURE}</Text>
        <Card style={st.pad}>
          {ready.eligible ? (
            <>
              <Text style={st.cardTitle}>{t("everythingReady")}</Text>
              <Text style={st.body}>{t("willCreateBody", { name: firstName })}</Text>
            </>
          ) : (
            <>
              <Text style={st.cardTitle}>{t("thingsNeeded")}</Text>
              {ready.blockers.map((b, i) => (
                <Text key={i} style={st.bullet}>
                  • {b}
                </Text>
              ))}
            </>
          )}
        </Card>
        <SourcePanel ready={ready} />
      </ScrollView>
    );
  }

  // Failure recovery.
  if (failed) {
    return (
      <ScrollView contentContainerStyle={st.screen}>
        {Back}
        <Text style={st.h1}>{t("snagTitle")}</Text>
        <Text style={st.body}>{t("snagBody")}</Text>
        <View style={st.row}>
          <GradientButton
            label={t("tryAgain")}
            onPress={async () => {
              const r = await api.regenerateBrainClone(id);
              if (r.status === "success") readiness.reload();
            }}
          />
          <OutlineButton label={t("backToLearner")} onPress={() => setScreen("learner-detail")} />
        </View>
      </ScrollView>
    );
  }

  if (!storyboard) {
    return <ErrorState onRetry={brain.reload} />;
  }

  const visibleStages = storyboard.stages.slice(0, revealedCount);
  const revealedRegions = [...new Set(visibleStages.flatMap((s) => s.regionsIlluminated))];
  const opening = openingCopy(firstName, mode);
  const atEnd = revealedCount >= storyboard.totalStages;
  const canApprove = profile?.status !== "approved" && (status === "review_required" || mode === "replay");
  const remainingStages = Math.max(0, storyboard.totalStages - revealedCount);

  return (
    <ScrollView contentContainerStyle={st.screen}>
      {Back}
      <Text style={st.h1}>{opening.title}</Text>
      <Text style={st.body}>{opening.body}</Text>
      <Text style={st.disclosure}>{DISCLOSURE}</Text>
      {mode === "replay" ? <Text style={st.replayTag}>{t("replayTag")}</Text> : null}

      <Card style={st.pad}>
        <BrainCloneVisual
          learnerFirstName={firstName}
          primaryHue={signature.primaryHue}
          accentHue={signature.accentHues[0]}
          revealRatio={revealedCount / storyboard.totalStages}
          revealedRegions={revealedRegions}
        />

        {/* explanatory stepper — completed EXPLANATORY stages, never a model % */}
        <View style={st.progressRow}>
          <View style={st.progressTrack}>
            <View style={{ flex: revealedCount, backgroundColor: C.primary }} />
            <View style={{ flex: remainingStages }} />
          </View>
          <Text style={st.stepText}>
            {t("stepOf", { current: Math.min(revealedCount, storyboard.totalStages), total: storyboard.totalStages })}
          </Text>
        </View>

        {/* controls */}
        <View style={st.controls}>
          {mode === "replay" && !reducedMotion ? (
            <>
              <Pressable onPress={() => setPlaying((p) => !p)} style={st.ctrl} accessibilityRole="button">
                <Text style={st.ctrlText}>{playing ? t("pause") : t("play")}</Text>
              </Pressable>
              <Pressable onPress={() => setVisibleCount(storyboard.totalStages)} style={st.ctrl} accessibilityRole="button">
                <Text style={st.ctrlText}>{t("skip")}</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setVisibleCount(1);
                  setPlaying(true);
                }}
                style={st.ctrl}
                accessibilityRole="button"
              >
                <Text style={st.ctrlText}>{t("replay")}</Text>
              </Pressable>
            </>
          ) : null}
          <Pressable onPress={() => setSoundOn((s) => !s)} style={st.ctrl} accessibilityRole="button" accessibilityState={{ selected: soundOn }}>
            <Text style={st.ctrlText}>{soundOn ? `🔊 ${t("mute")}` : `🔈 ${t("readAloud")}`}</Text>
          </Pressable>
        </View>
      </Card>

      {/* current step caption — announced to the screen reader */}
      {currentStage ? (
        <Text style={st.caption} accessibilityLiveRegion="polite">
          {currentStage.narration}
        </Text>
      ) : null}

      <SourcePanel ready={ready} />

      {visibleStages.map((s) => (
        <StageCard key={s.id} stage={s} />
      ))}

      {atEnd ? (
        <Card style={st.pad}>
          <Text style={st.cardTitle}>
            {profile?.status === "approved"
              ? t("brainApproved", { name: firstName })
              : t("brainReadyReview", { name: firstName })}
          </Text>
          <Text style={st.body}>{PROFILE_CAN_CHANGE}</Text>
          <Text style={st.privacy}>{PRIVACY_NOTE}</Text>
          <View style={st.row}>
            {canApprove ? (
              <GradientButton
                label={approving ? t("approving") : t("approveProfile")}
                onPress={async () => {
                  setApproving(true);
                  const r = await api.approveBrainClone(id);
                  setApproving(false);
                  if (r.status === "success") {
                    brain.reload();
                    readiness.reload();
                  }
                }}
              />
            ) : null}
            {/* Web parity: BrainCloneWatch's review/correct action opens the
                brain-profile control center (corrections are review requests). */}
            <OutlineButton
              label={t("reviewCorrect")}
              onPress={() =>
                navigate("brain-profile", {
                  detail: detail ?? undefined,
                  intent: navIntent({
                    canonicalPath: `/parent/learners/${id}/brain-profile`,
                    role: "parent",
                    screen: "brain-profile",
                    params: { learnerId: id },
                    parentDestination: "learner-detail",
                  }),
                })
              }
            />
          </View>
        </Card>
      ) : null}
    </ScrollView>
  );
}

const st = StyleSheet.create({
  screen: { padding: 18, paddingBottom: 48, gap: 12 },
  back: { alignSelf: "flex-start", paddingVertical: 4 },
  backText: { color: C.primary, fontWeight: "800", fontSize: 14 },
  h1: { fontFamily: FONT.heading, fontWeight: "800", fontSize: 20, color: C.slateInk },
  body: { fontSize: 14, lineHeight: 20, color: C.slateInk2 },
  disclosure: { fontSize: 12.5, color: C.slateMuted, backgroundColor: C.slateSurface, padding: 10, borderRadius: RADIUS.md },
  replayTag: { fontSize: 11, fontWeight: "800", letterSpacing: 0.5, color: C.primaryDeep },
  pad: { padding: 14, gap: 8 },
  cardTitle: { fontFamily: FONT.adultBold, fontWeight: "800", fontSize: 14.5, color: C.slateInk },
  privacy: { fontSize: 12.5, color: C.slateMuted },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 6 },
  progressRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 10 },
  progressTrack: { flex: 1, flexDirection: "row", height: 6, borderRadius: 3, backgroundColor: C.slateBorder, overflow: "hidden" },
  stepText: { fontSize: 11, fontWeight: "800", color: C.slateMuted },
  controls: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 },
  ctrl: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: RADIUS.pill, borderWidth: 1, borderColor: C.slateBorder, backgroundColor: C.card },
  ctrlText: { fontSize: 12.5, fontWeight: "800", color: C.slateInk2 },
  caption: { fontSize: 13, color: C.slateInk2, fontStyle: "italic", paddingHorizontal: 4 },
  sourceCard: { padding: 14, gap: 3 },
  sourceTitle: { fontFamily: FONT.adultBold, fontWeight: "800", fontSize: 14, color: C.slateInk, marginBottom: 4 },
  sourceOk: { fontSize: 13, color: C.green, fontWeight: "700" },
  sourcePending: { fontSize: 13, color: C.slateMuted },
  sourceExcluded: { fontSize: 13, color: C.amber, fontWeight: "700" },
  stageCard: { padding: 14, gap: 6, ...shadow(4) },
  stageHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  stageNum: { width: 24, height: 24, borderRadius: 12, backgroundColor: C.primaryWash, alignItems: "center", justifyContent: "center" },
  stageNumText: { fontSize: 11, fontWeight: "800", color: C.primaryDeep },
  stageTitle: { flex: 1, fontFamily: FONT.adultBold, fontWeight: "800", fontSize: 13.5, color: C.slateInk },
  inprogress: { backgroundColor: C.blueWash, paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADIUS.pill },
  inprogressText: { fontSize: 11, fontWeight: "800", color: C.blue },
  stageCaption: { fontSize: 13, lineHeight: 19, color: C.slateMuted },
  decision: { backgroundColor: C.slateSurface, borderRadius: RADIUS.md, padding: 10, gap: 3, marginTop: 4 },
  decisionHead: { flexDirection: "row", alignItems: "center", gap: 7 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  decisionTitle: { fontSize: 13, fontWeight: "800", color: C.slateInk },
  decisionSummary: { fontSize: 12.5, color: C.slateMuted, lineHeight: 18 },
  bullet: { fontSize: 12.5, color: C.slateInk2, marginLeft: 8 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 4 },
  chip: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADIUS.pill },
  chipText: { fontSize: 11, fontWeight: "700" },
  chipSrc: { backgroundColor: C.primaryWash },
  chipTextSrc: { color: C.primaryDeep },
  chipInfer: { backgroundColor: C.slateBorderSoft },
  chipTextInfer: { color: C.slateMuted },
  chipConf: { backgroundColor: C.tealWash },
  chipTextConf: { color: C.teal },
  chipWarn: { backgroundColor: C.warnWashAmber },
  chipTextWarn: { color: C.warnInk },
  conflict: { fontSize: 12, color: C.warnInkDeep, backgroundColor: C.warnWashAmber, padding: 7, borderRadius: 8, marginTop: 4 },
});
