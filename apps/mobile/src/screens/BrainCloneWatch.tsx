import * as React from "react";
import { MobileButton } from "@mobile/components/mobile-foundation";
import { View, ScrollView, StyleSheet, AccessibilityInfo } from "react-native";
import { Text, TextInput } from "../components/ApprovedType";
import { ParentPressable as Pressable, ParentCard, ParentResultPanel, resultState } from "@mobile/components/mobile-parent";
import { C, FONT, RADIUS, SPACE } from "@mobile/theme";
import { Icon } from "@mobile/icons";
import Svg, { Path } from "react-native-svg";
import { api } from "@mobile/shared";
import type { Learner } from "@mobile/shared";
import type { ParentBrainReviewProfile } from "@/lib/api";
import { makeParentBrainDecision, profileWithParentDecision, type ParentBrainDecisionReceipt } from "@/lib/brain-clone/parent-decision";
import { useParentDecision } from "@/lib/brain-clone/use-parent-decision";
import { ParentDecisionFields } from "@mobile/components/ParentDecisionFields";
import { useApp } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";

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

/** Lucide glyph paths for controls not in the shared icon set (inline SVG, 1.75 stroke). */
const GLYPH: Record<string, string> = {
  pause: "M14 4h4v16h-4zM6 4h4v16H6z",
  play: "M6 3l14 9-14 9z",
  skip: "M5 4l10 8-10 8zM19 5v14",
  replay: "M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8M3 3v5h5",
  volume: "M11 5 6 9H2v6h4l5 4zM15.54 8.46a5 5 0 0 1 0 7.07M19.07 4.93a10 10 0 0 1 0 14.14",
  mute: "M11 5 6 9H2v6h4l5 4zM22 9l-6 6M16 9l6 6",
  alert: "m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3M12 9v4M12 17h.01",
  clock: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2",
  pending: "M10.1 2.18a10 10 0 0 1 3.8 0M17.6 3.71a10 10 0 0 1 2.69 2.7M21.82 10.1a10 10 0 0 1 0 3.8M20.29 17.6a10 10 0 0 1-2.7 2.69M13.9 21.82a10 10 0 0 1-3.8 0M6.4 20.29a10 10 0 0 1-2.69-2.7M2.18 13.9a10 10 0 0 1 0-3.8M3.71 6.4a10 10 0 0 1 2.7-2.69",
};
function Glyph({ name, color = C.slateInk, size = 20 }: { name: keyof typeof GLYPH; color?: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" accessibilityElementsHidden importantForAccessibility="no">
      <Path d={GLYPH[name]} stroke={color} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** Web parity (useStallObservation): a durable status unchanged for this long reads as delayed. */
export const STALL_OBSERVATION_MS = 120_000;
function useStalled(status: string, active: boolean): boolean {
  const [stalled, setStalled] = React.useState(false);
  React.useEffect(() => {
    setStalled(false);
    if (!active) return;
    const timer = setTimeout(() => setStalled(true), STALL_OBSERVATION_MS);
    return () => clearTimeout(timer);
  }, [status, active]);
  return stalled;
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
    <ParentCard style={st.stageCard}>
      <View style={st.stageHead}>
        <View style={st.stageNum}>
          <Text style={st.stageNumText}>{stage.index}</Text>
        </View>
        <Text style={st.stageTitle}>{stage.title}</Text>
        {stage.indeterminate ? (
          <View style={st.inprogress}>
            <Glyph name="clock" color={C.blue} size={16} />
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
              {"\u2022"} {w}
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
    </ParentCard>
  );
}

function SourcePanel({ ready }: { ready: ReadinessReport }) {
  const t = useTranslations("mobile.pages.brainCloneWatch");
  const complete = ready.sources.filter((s) => s.status === "complete");
  const pending = ready.sources.filter((s) => s.status === "pending");
  const excluded = ready.sources.filter((s) => s.status === "excluded");
  return (
    <ParentCard style={st.sourceCard}>
      <Text style={st.sourceTitle}>{t("builtFromSources", { count: complete.length })}</Text>
      {complete.map((s) => (
        <View key={s.type} style={st.sourceRow}>
          <Icon name="check" size={20} color={C.successInk} strokeWidth={1.75} />
          <Text style={st.sourceOk}>{s.label}</Text>
        </View>
      ))}
      {pending.map((s) => (
        <View key={s.type} style={st.sourceRow}>
          <Glyph name="pending" color={C.slateInk2} />
          <Text style={st.sourcePending}>
            {s.label} {t("notSubmitted")}
          </Text>
        </View>
      ))}
      {excluded.map((s) => (
        <View key={s.type} style={st.sourceRow}>
          <Glyph name="alert" color={C.warnInk} />
          <Text style={st.sourceExcluded}>
            {s.label} {t("excluded", { reason: s.excludedReason ?? "" })}
          </Text>
        </View>
      ))}
    </ParentCard>
  );
}

export function BrainCloneWatch({ tablet }: { tablet?: boolean }) {
  void tablet;
  const t = useTranslations("mobile.pages.brainCloneWatch");
  const tb = useTranslations("activation.preview");
  const { detail, setScreen, navigate } = useApp();
  const id = detail?.id ?? "";
  const reducedMotion = useReducedMotion();

  const learner = useData<Learner | undefined>(() => api.getLearner(id), [id], undefined as never);
  const brain = useData<ParentBrainReviewProfile>(() => api.getParentBrainReviewProfile(id), [id], undefined as never);
  const readiness = useData<ReadinessReport | null>(() => api.getBrainCloneReadiness(id), [id], null);

  const [visibleCount, setVisibleCount] = React.useState(1);
  const [playing, setPlaying] = React.useState(true);
  const [soundOn, setSoundOn] = React.useState(false);
  const [approving, setApproving] = React.useState(false);
  const [receipt, setReceipt] = React.useState<ParentBrainDecisionReceipt>();
  const [decisionError, setDecisionError] = React.useState<string | null>(null);
  const [building, setBuilding] = React.useState(false);
  const [buildBlockers, setBuildBlockers] = React.useState<string[]>([]);
  const [adjustOpen, setAdjustOpen] = React.useState(false);
  const [adjustNote, setAdjustNote] = React.useState("");
  // Uncontrolled input (stable defaultValue) — a value-bound TextInput scrambles iOS typing.
  const [adjustNoteKey, setAdjustNoteKey] = React.useState(0);
  const [adjustState, setAdjustState] = React.useState<"idle" | "sending" | "sent" | "failed">("idle");

  const firstName = learner.data?.firstName ?? t("yourLearner");
  const profile = profileWithParentDecision(brain.data, receipt);
  const review = profile?.reviewRevision;
  const checks = useParentDecision(id, review);
  const ready = readiness.data;
  const status = profile?.reviewStatus === "approved" || profile?.reviewStatus === "amended"
    ? profile.reviewStatus
    : profile?.reviewRevision && (profile.reviewStatus === "pending_parent_review" || profile.reviewStatus === "declined")
      && !IN_FLIGHT_STATUSES.includes(ready?.status ?? "awaiting_required_inputs") && ready?.status !== "failed"
      ? "review_required" : ready?.status ?? "awaiting_required_inputs";
  const realProfile = status === "review_required" || status === "approved" || status === "amended";
  const mode = modeForStatus(status, realProfile);
  const failed = status === "failed";
  const signature = React.useMemo(() => signatureFor(id), [id]);

  const storyboard = React.useMemo(() => {
    // A live build has no durable profile yet: the stages still narrate the real status, with
    // no regions lit until real decisions exist.
    if (!profile && mode !== "live") return null;
    const decisions = profile
      ? profileToDecisions(profile, {
          hasIep: ready?.sources?.some((s) => s.type === "iep_document" && s.status === "complete") ?? false,
          completeSources: ready?.sources?.filter((s) => s.status === "complete").map((s) => s.type),
        })
      : [];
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

  const stalled = useStalled(status, mode === "live" && IN_FLIGHT_STATUSES.includes(status));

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
    return <ParentResultPanel kind="loading" />;
  }
  if (readiness.status === "error" || !ready) {
    const state = resultState(readiness);
    return <ParentResultPanel kind={state.kind ?? "unavailable"} onRetry={state.onRetry ?? readiness.reload} connection={state.connection} />;
  }
  if (learner.status === "error") {
    const state = resultState(learner);
    return <ParentResultPanel kind={state.kind ?? "error"} onRetry={state.onRetry ?? learner.reload} connection={state.connection} />;
  }

  const Back = (
    <Pressable onPress={() => setScreen("learner-detail")} accessibilityRole="button" accessibilityLabel={t("back")} style={st.back}>
      <Icon name="chevronLeft" size={20} color={C.actionBg} strokeWidth={1.75} />
      <Text style={st.backText}>{t("back")}</Text>
    </Pressable>
  );

  // No durable profile yet — truthful pre-build state. An in-flight build shows the live story
  // instead, advanced only by the durable status the server reports.
  const liveInFlight = mode === "live" && IN_FLIGHT_STATUSES.includes(status) && !!storyboard;
  if (!realProfile && !failed && !liveInFlight) {
    return (
      <ScrollView contentContainerStyle={st.screen}>
        {Back}
        <Text style={st.h1}>{t("buildingBrain", { name: firstName })}</Text>
        <View style={st.disclosure} testID="brain-clone-disclosure">
          <Icon name="shield" size={20} color={C.slateInk} strokeWidth={1.75} />
          <Text style={st.disclosureText}>{DISCLOSURE}</Text>
        </View>
        <ParentCard style={st.pad}>
          {ready.eligible ? (
            <>
              <Text style={st.cardTitle}>{t("everythingReady")}</Text>
              <Text style={st.body}>{t("willCreateBody", { name: firstName })}</Text>
              {status === "ready_to_build" ? (
                <MobileButton
                  testID="brain-clone-build"
                  label={building ? t("buildStarting") : t("buildNow")}
                  disabled={building}
                  onPress={async () => {
                    setBuilding(true);
                    setBuildBlockers([]);
                    const r = await api.buildBrainClone(id);
                    setBuilding(false);
                    if (r.status === "success" && r.data?.outcome === "blocked") {
                      setBuildBlockers(r.data.blockers ?? []);
                    } else if (r.status === "success") {
                      readiness.reload();
                      brain.reload();
                    }
                  }}
                />
              ) : null}
              {buildBlockers.map((b, i) => (
                <Text key={i} style={st.bullet} accessibilityRole="alert">
                  {"\u2022"} {b}
                </Text>
              ))}
            </>
          ) : (
            <>
              <Text style={st.cardTitle}>{t("thingsNeeded")}</Text>
              {ready.blockers.map((b, i) => (
                <Text key={i} style={st.bullet}>
                  {"\u2022"} {b}
                </Text>
              ))}
            </>
          )}
        </ParentCard>
        <SourcePanel ready={ready} />
      </ScrollView>
    );
  }

  // Failure recovery.
  if (failed) {
    return (
      <ScrollView contentContainerStyle={st.screen}>
        {Back}
        <View style={st.failCard} testID="brain-clone-failed" accessibilityLiveRegion="polite">
          <Glyph name="alert" color={C.dangerInk} size={24} />
          <Text style={st.h1}>{t("snagTitle")}</Text>
          <Text style={st.body}>{t("snagBody")}</Text>
        </View>
        <View style={st.row}>
          <MobileButton
            label={t("tryAgain")}
            onPress={async () => {
              const r = await api.regenerateBrainClone(id);
              if (r.status === "success") readiness.reload();
            }}
          />
          <MobileButton variant="outline" label={t("backToLearner")} onPress={() => setScreen("learner-detail")} />
        </View>
      </ScrollView>
    );
  }

  if (!storyboard) {
    const state = resultState(brain);
    return <ParentResultPanel kind={state.kind ?? "unavailable"} onRetry={state.onRetry ?? brain.reload} connection={state.connection} />;
  }

  const visibleStages = storyboard.stages.slice(0, revealedCount);
  const revealedRegions = [...new Set(visibleStages.flatMap((s) => s.regionsIlluminated))];
  const opening = openingCopy(firstName, mode);
  const atEnd = revealedCount >= storyboard.totalStages;
  const canReview = !!review && profile?.reviewStatus === "pending_parent_review";
  const decide = async (decision: "approved" | "declined") => {
    if (!review || approving || decision === "approved" && (!checks.consentGiven || !checks.raiAcknowledged)) return;
    setApproving(true);
    setDecisionError(null);
    const result = await api.approveBrainClone(id,
      makeParentBrainDecision(review, decision, checks.consentGiven, checks.raiAcknowledged));
    setApproving(false);
    if (result.status === "success" && result.data) {
      setReceipt(result.data);
      checks.clear();
    } else if (result.error?.code === "GUARDIAN_CONSENT_REQUIRED") {
      setDecisionError("Guardian consent is required before approval.");
    } else if (result.error?.code === "BRAIN_REVIEW_CHANGED") {
      checks.clear();
      brain.reload();
      readiness.reload();
      setDecisionError("Review the latest profile before deciding again.");
    } else {
      setDecisionError("Could not confirm your decision. Try the same decision again.");
    }
  };

  return (
    <ScrollView contentContainerStyle={st.screen}>
      {Back}
      <Text style={st.h1}>{opening.title}</Text>
      <Text style={st.body}>{opening.body}</Text>
      <View style={st.disclosure} testID="brain-clone-disclosure">
          <Icon name="shield" size={20} color={C.slateInk} strokeWidth={1.75} />
          <Text style={st.disclosureText}>{DISCLOSURE}</Text>
        </View>
      <View style={st.modeTag} testID={`brain-clone-mode-${mode}`}>
        <Text style={st.modeTagText}>{mode === "replay" ? t("replayTag") : t("inProgress")}</Text>
      </View>

      {stalled ? (
        <View style={st.delayed} testID="brain-clone-delayed" accessibilityLiveRegion="polite">
          <Glyph name="clock" color={C.warnInk} />
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={st.cardTitle}>{tb("delayedTitle")}</Text>
            <Text style={st.body}>{t("willCreateBody", { name: firstName })}</Text>
            <View style={{ alignSelf: "flex-start", marginTop: 4 }}>
              <MobileButton variant="outline" label={t("tryAgain")} onPress={readiness.reload} testID="brain-clone-check-now" />
            </View>
          </View>
        </View>
      ) : null}

      <ParentCard style={st.pad}>
        <BrainCloneVisual
          learnerFirstName={firstName}
          primaryHue={signature.primaryHue}
          accentHue={signature.accentHues[0]}
          revealRatio={revealedCount / storyboard.totalStages}
          revealedRegions={revealedRegions}
          reducedMotion={reducedMotion}
          transferring={mode === "live" ? IN_FLIGHT_STATUSES.includes(status) : playing && !atEnd}
        />

        {/* explanatory stepper — completed EXPLANATORY stages, never a model % */}
        <View style={st.progressRow}>
          <View style={st.progressTrack}>
            {storyboard.stages.map((stg) => (
              <View
                key={stg.id}
                style={[st.seg, stg.index < revealedCount && st.segDone, stg.index === revealedCount && st.segCurrent]}
              />
            ))}
          </View>
          <Text style={st.stepText}>
            {t("stepOf", { current: Math.min(revealedCount, storyboard.totalStages), total: storyboard.totalStages })}
          </Text>
        </View>

        {/* controls */}
        <View style={st.controls}>
          {mode === "replay" && !reducedMotion ? (
            <>
              <Pressable onPress={() => setPlaying((p) => !p)} style={st.ctrl} accessibilityRole="button" testID="brain-clone-pause">
                <Glyph name={playing ? "pause" : "play"} />
                <Text style={st.ctrlText}>{playing ? t("pause") : t("play")}</Text>
              </Pressable>
              <Pressable onPress={() => setVisibleCount(storyboard.totalStages)} style={st.ctrl} accessibilityRole="button" testID="brain-clone-skip">
                <Glyph name="skip" />
                <Text style={st.ctrlText}>{t("skip")}</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setVisibleCount(1);
                  setPlaying(true);
                }}
                style={st.ctrl}
                accessibilityRole="button"
                testID="brain-clone-replay"
              >
                <Glyph name="replay" />
                <Text style={st.ctrlText}>{t("replay")}</Text>
              </Pressable>
            </>
          ) : null}
          <Pressable onPress={() => setSoundOn((s) => !s)} style={st.ctrl} accessibilityRole="button" accessibilityState={{ selected: soundOn }}>
            <Glyph name={soundOn ? "mute" : "volume"} />
            <Text style={st.ctrlText}>{soundOn ? t("mute") : t("readAloud")}</Text>
          </Pressable>
        </View>
      </ParentCard>

      {/* current step caption — announced to the screen reader */}
      {currentStage ? (
        <View style={st.captionCard} testID="brain-clone-caption">
          <Text style={st.captionTitle}>{currentStage.title}</Text>
          <Text style={st.caption} accessibilityLiveRegion="polite">
            {currentStage.narration}
          </Text>
        </View>
      ) : null}

      <SourcePanel ready={ready} />

      {visibleStages.map((s) => (
        <StageCard key={s.id} stage={s} />
      ))}

      {atEnd ? (
        <ParentCard style={st.pad}>
          <Text style={st.cardTitle}>
            {profile?.status === "approved"
              ? t("brainApproved", { name: firstName })
              : profile?.reviewStatus === "declined" ? "Profile declined" : t("brainReadyReview", { name: firstName })}
          </Text>
          <Text style={st.body}>{PROFILE_CAN_CHANGE}</Text>
          <Text style={st.privacy}>{PRIVACY_NOTE}</Text>
          {canReview && <ParentDecisionFields {...checks} disabled={approving} />}
          {decisionError && <Text style={st.body} accessibilityRole="alert">{decisionError}</Text>}
          <View style={st.row}>
            {canReview ? (
              <>
                <MobileButton
                  label={approving ? t("approving") : t("approveProfile")}
                  disabled={approving || !checks.consentGiven || !checks.raiAcknowledged}
                  onPress={() => decide("approved")}
                />
                <MobileButton variant="outline" label="Decline profile" disabled={approving} onPress={() => decide("declined")} />
              </>
            ) : null}
            {canReview || profile?.reviewStatus === "declined" ? (
              <MobileButton
                variant="outline"
                testID="brain-clone-adjust"
                label={t("adjustDetails")}
                onPress={() => setAdjustOpen((o) => !o)}
              />
            ) : null}
            {/* Web parity: BrainCloneWatch's review/correct action opens the
                brain-profile control center (corrections are review requests). */}
            <MobileButton variant="outline"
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
          {adjustOpen ? (
            <View style={st.adjust}>
              <Text style={st.body}>{t("adjustLabel")}</Text>
              <TextInput
                key={adjustNoteKey}
                defaultValue=""
                onChangeText={setAdjustNote}
                multiline
                maxLength={2000}
                editable={adjustState !== "sending"}
                accessibilityLabel={t("adjustLabel")}
                style={st.input}
                testID="brain-clone-adjust-note"
              />
              <MobileButton
                label={adjustState === "sending" ? t("adjustSending") : t("adjustSend")}
                disabled={adjustState === "sending" || adjustNote.trim() === ""}
                onPress={async () => {
                  setAdjustState("sending");
                  const r = await api.regenerateBrainClone(id, adjustNote.trim());
                  if (r.status === "success") {
                    setAdjustState("sent");
                    setAdjustOpen(false);
                    setAdjustNote("");
                    setAdjustNoteKey((k) => k + 1);
                    brain.reload();
                    readiness.reload();
                  } else {
                    setAdjustState("failed");
                  }
                }}
              />
            </View>
          ) : null}
          {adjustState === "sent" || adjustState === "failed" ? (
            <Text style={st.body} accessibilityLiveRegion="polite">
              {adjustState === "sent" ? t("adjustSent") : t("adjustFailed")}
            </Text>
          ) : null}
        </ParentCard>
      ) : null}
    </ScrollView>
  );
}

const st = StyleSheet.create({
  screen: { paddingBottom: SPACE.xxl, gap: SPACE.md },
  adjust: { gap: SPACE.sm, marginTop: SPACE.md },
  input: { minHeight: 88, borderWidth: 1, borderColor: C.slateBorder, borderRadius: RADIUS.row, padding: SPACE.sm, fontFamily: FONT.adultRegular, fontSize: 16, color: C.slateInk, textAlignVertical: "top" },
  back: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 4, minHeight: 44, paddingRight: SPACE.sm },
  backText: { color: C.actionBg, fontFamily: FONT.adultExtraBold, fontSize: 14 },
  h1: { fontFamily: FONT.heading, fontSize: 28, lineHeight: 34, color: C.slateInk },
  body: { fontFamily: FONT.adultRegular, fontSize: 16, lineHeight: 24, color: C.slateInk2 },
  disclosure: { flexDirection: "row", alignItems: "flex-start", gap: SPACE.sm, backgroundColor: C.card, borderWidth: 1, borderColor: C.slateBorder, padding: SPACE.md, borderRadius: RADIUS.row },
  disclosureText: { flex: 1, fontFamily: FONT.adultRegular, fontSize: 14, lineHeight: 21, color: C.slateInk },
  modeTag: { alignSelf: "flex-start", borderRadius: RADIUS.chip, borderWidth: 1, borderColor: C.slateBorder, backgroundColor: C.warmSoftBg, paddingHorizontal: SPACE.sm, paddingVertical: 4 },
  modeTagText: { fontFamily: FONT.adultBold, fontSize: 12, color: C.slateInk },
  delayed: { flexDirection: "row", gap: SPACE.sm, padding: SPACE.md, borderRadius: RADIUS.row, borderWidth: 1, borderColor: C.warnBorderTan, backgroundColor: C.warnWashAmber },
  failCard: { gap: SPACE.sm, padding: SPACE.lg, borderRadius: RADIUS.panel, borderWidth: 1, borderColor: C.dangerInk, backgroundColor: C.card },
  pad: { padding: SPACE.lg, gap: SPACE.sm, borderRadius: RADIUS.panel },
  cardTitle: { fontFamily: FONT.heading, fontSize: 18, lineHeight: 24, color: C.slateInk },
  privacy: { fontFamily: FONT.adultRegular, fontSize: 14, lineHeight: 20, color: C.slateInk2 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: SPACE.sm, marginTop: SPACE.xs },
  progressRow: { flexDirection: "row", alignItems: "center", gap: SPACE.sm, marginTop: SPACE.sm },
  progressTrack: { flex: 1, flexDirection: "row", gap: 4 },
  seg: { flex: 1, height: 6, borderRadius: 3, backgroundColor: C.slateBorder },
  segDone: { backgroundColor: C.actionBg },
  segCurrent: { backgroundColor: C.actionHover },
  stepText: { fontSize: 14, fontFamily: FONT.adultExtraBold, color: C.slateInk },
  controls: { flexDirection: "row", flexWrap: "wrap", gap: SPACE.xs, marginTop: SPACE.xs },
  ctrl: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44, paddingHorizontal: SPACE.md, borderRadius: RADIUS.action, borderWidth: 1, borderColor: C.strokeStrong, backgroundColor: C.card },
  ctrlText: { fontSize: 14, fontFamily: FONT.adultExtraBold, color: C.slateInk },
  captionCard: { gap: 4, padding: SPACE.md, borderRadius: RADIUS.row, backgroundColor: C.card, borderWidth: 1, borderColor: C.slateBorder },
  captionTitle: { fontFamily: FONT.heading, fontSize: 18, color: C.slateInk },
  caption: { fontFamily: FONT.adultRegular, fontSize: 16, lineHeight: 24, color: C.slateInk2 },
  sourceCard: { padding: SPACE.lg, gap: SPACE.xs, borderRadius: RADIUS.row },
  sourceTitle: { fontFamily: FONT.heading, fontSize: 18, color: C.slateInk, marginBottom: 4 },
  sourceRow: { flexDirection: "row", alignItems: "center", gap: SPACE.xs, minHeight: 28 },
  sourceOk: { flex: 1, fontSize: 14, color: C.slateInk, fontFamily: FONT.adultBold },
  sourcePending: { flex: 1, fontSize: 14, color: C.slateInk2, fontFamily: FONT.adultRegular },
  sourceExcluded: { flex: 1, fontSize: 14, color: C.warnInk, fontFamily: FONT.adultBold },
  stageCard: { padding: SPACE.lg, gap: SPACE.xs, borderRadius: RADIUS.row },
  stageHead: { flexDirection: "row", alignItems: "center", gap: SPACE.xs },
  stageNum: { width: 28, height: 28, borderRadius: 14, backgroundColor: C.warmSoftBg, borderWidth: 1, borderColor: C.slateBorder, alignItems: "center", justifyContent: "center" },
  stageNumText: { fontSize: 12, fontFamily: FONT.adultExtraBold, color: C.actionBg },
  stageTitle: { flex: 1, fontFamily: FONT.heading, fontSize: 16, color: C.slateInk },
  inprogress: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: C.blueWash, paddingHorizontal: SPACE.xs, paddingVertical: 3, borderRadius: RADIUS.chip },
  inprogressText: { fontSize: 12, fontFamily: FONT.adultExtraBold, color: C.blue },
  stageCaption: { fontFamily: FONT.adultRegular, fontSize: 14, lineHeight: 21, color: C.slateInk2 },
  decision: { backgroundColor: C.slateSurface, borderWidth: 1, borderColor: C.slateBorderSoft, borderRadius: RADIUS.row, padding: SPACE.sm, gap: 4, marginTop: 4 },
  decisionHead: { flexDirection: "row", alignItems: "center", gap: 7 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  decisionTitle: { fontSize: 14, fontFamily: FONT.adultExtraBold, color: C.slateInk },
  decisionSummary: { fontSize: 14, color: C.slateInk2, lineHeight: 20, fontFamily: FONT.adultRegular },
  bullet: { fontSize: 14, lineHeight: 20, color: C.slateInk2, marginLeft: 8, fontFamily: FONT.adultRegular },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 4 },
  chip: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADIUS.chip, borderWidth: 1, borderColor: C.slateBorderSoft },
  chipText: { fontSize: 12, fontFamily: FONT.adultBold },
  chipSrc: { backgroundColor: C.card },
  chipTextSrc: { color: C.slateInk },
  chipInfer: { backgroundColor: C.slateBorderSoft },
  chipTextInfer: { color: C.slateInk2 },
  chipConf: { backgroundColor: C.tealWash },
  chipTextConf: { color: C.teal },
  chipWarn: { backgroundColor: C.warnWashAmber },
  chipTextWarn: { color: C.warnInk },
  conflict: { fontSize: 14, color: C.warnInkDeep, backgroundColor: C.warnWashAmber, padding: SPACE.xs, borderRadius: RADIUS.chip, marginTop: 4 },
});
