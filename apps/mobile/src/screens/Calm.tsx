import * as React from "react";
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, View } from "react-native";
import { Text } from "../components/ApprovedType";
import { C, FONT, RADIUS } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Learner } from "@mobile/shared";
import { useApp, useRouteIntent, useSessionUserId } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { useLearnerProfile } from "@mobile/learnerProfile";
import { useTranslations } from "@mobile/i18n";
import { ScanTarget } from "@mobile/components/SwitchScan";
import { speak, stopSpeaking } from "@mobile/speak";
import { useLearnerPresentationResolution } from "@mobile/presentationResolution";
import { Icon } from "@mobile/icons";
import { MobileThemeProvider } from "@mobile/components/mobile-foundation";
import {
  REGULATION_I18N_NAMESPACE,
  REGULATION_TOOLS,
  isRegulationToolId,
  regulationToolsFor,
  type RegulationTool,
  type RegulationToolId,
} from "@/components/learner/regulation/registry";
import {
  LEARNER_SURFACE_IDS,
  learnerDurationBucket,
  trackLearnerEvent,
} from "@/lib/learner-analytics";
import {
  flushAdultNotifyQueue,
  formatDeliveredToNames,
  notifyMyAdult,
  pendingAdultNotifies,
  type AdultNotifyDelivery,
  type AdultNotifyRecipient,
  type LearnerNotifyReason,
} from "@/lib/api/learner-notify";
import { DirArrow } from "@mobile/components/DirArrow";
import { useMobileCalmDim } from "@mobile/lib/lowStimulation";

/**
 * The Calm Space regulation hub · native twin of web RegulationHub (redesign
 * D5, boards 3b/3c/3f). Replaces the single fixed 4-4-4 breathing screen:
 * the HOLD phase and the old sensory-workspace tile grid are gone, and the
 * hub offers the SHARED registry's nine plain-language tools instead.
 *
 * The tool list, order and words come from ONE shared module
 * (@/components/learner/regulation/registry, pure and RN-safe), filtered by
 * the D0 presentation resolution's age band and mode, so a tool can never
 * exist on one platform only. The registry's nine ids are also the closed
 * analytics `tool` vocabulary.
 *
 * Invariants owned here (mirror of the web hub):
 *  - NOTHING NEEDS THE NETWORK. The hub paints every tool before any read
 *    lands; the profile read only ever narrows which options are offered.
 *    Adult help is the one server write, and it reports queued as queued,
 *    never as sent.
 *  - THE WAY BACK IS ALWAYS OPEN. The return footer is never disabled and
 *    carries no countdown, no timer and no nudging.
 *  - BREATHING IS IN AND OUT ONLY. No hold, no seconds, no auto-stop. The
 *    cadence is announced politely, and reduced motion renders discrete
 *    steps instead of a suppressed animation.
 *  - NOTHING MEASURED IS SHOWN BACK. calm_opened / regulation_selected /
 *    regulation_return carry closed vocabulary and a BUCKETED elapsed band;
 *    no raw duration leaves the device and none of it is rendered.
 */

/** Half a breath. In and out only: there is no third phase to time. */
const HALF_CYCLE_MS = 4000;

const TOOL_ICON: Record<RegulationToolId, string> = {
  breathe: "calm",
  quiet_timer: "sessions",
  grounding: "brain",
  move: "stages",
  stretch: "stages",
  calm_audio: "resources",
  low_stim: "calm",
  aac_need: "messages",
  get_my_adult: "learners",
};

/** Analytics `from` values are the closed learner-surface vocabulary. */
function safeFrom(value: string | null | undefined): string {
  return value && (LEARNER_SURFACE_IDS as readonly string[]).includes(value) ? value : "unknown";
}

/** OS reduce-motion signal: wins even when the profile pref is unset. */
function useOsReducedMotion(): boolean {
  const [reduced, setReduced] = React.useState(false);
  React.useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((v) => {
      if (mounted) setReduced(Boolean(v));
    });
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", (v) => setReduced(Boolean(v)));
    return () => {
      mounted = false;
      sub.remove();
    };
  }, []);
  return reduced;
}

export function Calm({ tablet }: { tablet?: boolean }) {
  const t = useTranslations(REGULATION_I18N_NAMESPACE);
  const { theme, a11y } = useLearnerProfile();
  const { setScreen, goBack } = useApp();
  const learnerId = useSessionUserId();
  const intent = useRouteIntent("calm");
  const fromLesson = intent?.query.from === "lesson";

  const learner = useData<Learner | undefined>(
    () => api.getLearner(learnerId),
    [learnerId],
    undefined as never,
  );
  const resolution = useLearnerPresentationResolution(learnerId, learner);

  const [tool, setTool] = React.useState<RegulationToolId | null>(() => {
    const requested = intent?.query.tool;
    return isRegulationToolId(requested) ? requested : null;
  });
  const { dimmed: lowStim, toggleDimmed } = useMobileCalmDim(learnerId);
  const osReduced = useOsReducedMotion();
  // Low-stimulation stills decorative motion too: one switch, one truth.
  const reduceMotion = osReduced || a11y.reduceMotion || lowStim;
  const openedAtRef = React.useRef<number>(Date.now());

  /*
   * The menu, resolved ONCE per visit. An unresolved profile widens rather
   * than narrows (the registry's rule), so the hub paints every tool
   * immediately; once the read settles the list is locked for the visit, so
   * the grid can never rearrange itself under a learner's finger.
   */
  const lockedTools = React.useRef<readonly RegulationTool[] | null>(null);
  if (lockedTools.current === null && learner.status !== "loading") {
    lockedTools.current = regulationToolsFor({
      ageBand: resolution.ageBand,
      mode: resolution.mode,
    });
  }
  const tools = lockedTools.current ?? REGULATION_TOOLS;

  React.useEffect(() => {
    trackLearnerEvent("calm_opened", { from: safeFrom(intent?.query.from) });
    // One open, one event: the intent object identity may change on re-renders.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Dimming is a switch, not a screen: the grid card and the header chip
  // drive the same app-wide state and only the ON edge counts as picking the tool.
  const toggleLowStim = React.useCallback(() => {
    const next = toggleDimmed();
    if (next) trackLearnerEvent("regulation_selected", { tool: "low_stim" });
  }, [toggleDimmed]);

  const openTool = (id: RegulationToolId) => {
    if (id === "low_stim") {
      toggleLowStim();
      return;
    }
    setTool(id);
    trackLearnerEvent("regulation_selected", { tool: id });
  };

  // The way back. No countdown, no timer, never disabled, in every state.
  // Elapsed time leaves the device only as a closed bucket, never raw ms.
  const onReturn = () => {
    trackLearnerEvent("regulation_return", {
      bucket: learnerDurationBucket(Date.now() - openedAtRef.current),
    });
    setScreen("home");
  };
  // RT-54: opened from a lesson, the learner can go straight back to it.
  const onBackToLesson = () => {
    trackLearnerEvent("regulation_return", {
      bucket: learnerDurationBucket(Date.now() - openedAtRef.current),
    });
    if (!goBack()) setScreen("stage");
  };

  const header = (
    <View style={s.headRow}>
      {tool ? (
        <ScanTarget onActivate={() => setTool(null)} label={t("hub.title")} radius={8}>
          <Pressable
            onPress={() => setTool(null)}
            accessibilityRole="button"
            testID="calm-back-to-hub"
            style={[s.backChip, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}
          >
            <Text style={[s.backChipText, { color: theme.accentInk }]}><DirArrow dir="back" />{"  "}{t("hub.title")}</Text>
          </Pressable>
        </ScanTarget>
      ) : (
        <ScanTarget onActivate={onReturn} label={t("hub.home")} radius={8}>
          <Pressable
            onPress={onReturn}
            accessibilityRole="button"
            testID="calm-back-home"
            style={[s.backChip, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}
          >
            <Text style={[s.backChipText, { color: theme.accentInk }]}><DirArrow dir="back" />{"  "}{t("hub.home")}</Text>
          </Pressable>
        </ScanTarget>
      )}
      <ScanTarget onActivate={toggleLowStim} label={lowStim ? t("hub.lowStimOn") : t("hub.lowStimOff")} radius={RADIUS.pill}>
        <Pressable
          onPress={toggleLowStim}
          accessibilityRole="button"
          accessibilityState={{ selected: lowStim }}
          testID="calm-lowstim-chip"
          style={[s.lowStimChip, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}
        >
          <Icon name="calm" size={18} color={theme.accentInk} />
          <Text style={[s.lowStimText, { color: theme.text }]}>
            {lowStim ? t("hub.lowStimOn") : t("hub.lowStimOff")}
          </Text>
        </Pressable>
      </ScanTarget>
    </View>
  );

  const grid = (
    <View style={s.grid} accessibilityLabel={t("hub.toolsAria")} testID="calm-tool-grid">
      {tools.map((entry) => (
        <ScanTarget
          key={entry.id}
          onActivate={() => openTool(entry.id)}
          label={t(entry.labelKey)}
          radius={RADIUS.lg}
          style={[s.cardWrap, tablet && s.cardWrapTablet]}
        >
          <Pressable
            onPress={() => openTool(entry.id)}
            accessibilityRole="button"
            accessibilityState={entry.id === "low_stim" ? { selected: lowStim } : undefined}
            testID={`calm-tool-${entry.id}`}
            style={[s.card, { backgroundColor: theme.card, borderColor: theme.cardBorder, minHeight: Math.max(110, a11y.hitTarget + 38) }]}
          >
            <View style={s.cardIcon} accessible={false}>
              <Icon name={TOOL_ICON[entry.id]} size={28} color={theme.accentInk} />
            </View>
            <Text style={[s.cardLabel, { color: theme.text }]}>{t(entry.labelKey)}</Text>
            <Text style={[s.cardSub, { color: theme.textMuted }]}>{t(entry.subKey)}</Text>
          </Pressable>
        </ScanTarget>
      ))}
    </View>
  );

  return (
    <MobileThemeProvider tone="learner">
      <View
        style={[s.page, lowStim && { backgroundColor: C.lowstimPage }]}
        testID={lowStim ? "calm-hub-root-lowstim" : "calm-hub-root"}
      >
        {header}
        <View style={s.titleRow}>
          <Text style={[s.title, { color: theme.text }]}>{t("hub.title")}</Text>
          <Icon name="calm" size={24} color={theme.accentInk} />
        </View>
        <Text style={[s.subtitle, { color: theme.textMuted }]}>{t("hub.subtitle")}</Text>

        {tool === null ? (
          grid
        ) : (
          <ActiveTool
            id={tool}
            learnerId={learnerId}
            lowStim={lowStim}
            reduceMotion={reduceMotion}
            onToggleLowStim={toggleLowStim}
            onDone={() => setTool(null)}
          />
        )}

      {/* The way back: never disabled, no countdown, in every state. */}
        <View style={[s.footer, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
          <Text style={[s.footerLine, { color: theme.textMuted }]}>{t("return")}</Text>
          {fromLesson ? (
            <ScanTarget onActivate={onBackToLesson} label={t("hub.backToLesson")} radius={RADIUS.lg}>
              <Pressable
                onPress={onBackToLesson}
                accessibilityRole="button"
                testID="calm-back-to-lesson"
                style={[s.returnBtn, { backgroundColor: theme.accentInk, marginBottom: 10 }]}
              >
                <Text style={[s.returnBtnText, { color: theme.dark ? theme.bg : C.white }]}>{t("hub.backToLesson")}{"  "}<DirArrow dir="forward" /></Text>
              </Pressable>
            </ScanTarget>
          ) : null}
          <ScanTarget onActivate={onReturn} label={t("hub.returnHome")} radius={RADIUS.lg}>
            <Pressable
              onPress={onReturn}
              accessibilityRole="button"
              testID="calm-return-cta"
              style={[s.returnBtn, { backgroundColor: theme.accentInk }]}
            >
              <Text style={[s.returnBtnText, { color: theme.dark ? theme.bg : C.white }]}>{t("hub.returnHome")}{"  "}<DirArrow dir="forward" /></Text>
            </Pressable>
          </ScanTarget>
        </View>
      </View>
    </MobileThemeProvider>
  );
}

/** Renders the chosen tool. One switch, so a new tool has exactly one home. */
function ActiveTool({
  id,
  learnerId,
  lowStim,
  reduceMotion,
  onToggleLowStim,
  onDone,
}: {
  id: RegulationToolId;
  learnerId: string;
  lowStim: boolean;
  reduceMotion: boolean;
  onToggleLowStim: () => void;
  onDone: () => void;
}) {
  switch (id) {
    case "breathe":
      return <BreatheTool learnerId={learnerId} reduceMotion={reduceMotion} onDone={onDone} />;
    case "quiet_timer":
      return <QuietTimerTool reduceMotion={reduceMotion} onDone={onDone} />;
    case "grounding":
      return <StepGuideTool group="grounding" stepCount={5} onDone={onDone} />;
    case "move":
      return <StepGuideTool group="move" stepCount={5} onDone={onDone} />;
    case "stretch":
      return <StepGuideTool group="stretch" stepCount={4} onDone={onDone} />;
    case "calm_audio":
      return <CalmSoundsTool reduceMotion={reduceMotion} onDone={onDone} />;
    case "low_stim":
      return <LowStimTool lowStim={lowStim} onToggle={onToggleLowStim} onDone={onDone} />;
    case "aac_need":
      return <AacNeedBoardTool learnerId={learnerId} onDone={onDone} />;
    case "get_my_adult":
      return <GetMyAdultTool learnerId={learnerId} onDone={onDone} />;
    default:
      return null;
  }
}

/* ------------------------------------------------------------------ */
/* Shared tool frame: one card, one heading, one way out               */
/* ------------------------------------------------------------------ */

function ToolPanel({
  title,
  onDone,
  children,
  testID,
}: {
  title: string;
  onDone: () => void;
  children: React.ReactNode;
  testID?: string;
}) {
  const t = useTranslations(REGULATION_I18N_NAMESPACE);
  const { theme } = useLearnerProfile();
  return (
    <View style={[p.panel, { backgroundColor: theme.card, borderColor: theme.cardBorder }]} testID={testID}>
      <Text style={[p.title, { color: theme.text }]} accessibilityRole="header">{title}</Text>
      <View style={p.body}>{children}</View>
      {/* Never disabled, never counts anything down. */}
      <ScanTarget onActivate={onDone} label={t("done")} radius={RADIUS.lg}>
        <Pressable onPress={onDone} accessibilityRole="button" testID="calm-tool-done" style={[p.doneBtn, { borderColor: theme.cardBorder }]}>
          <Text style={[p.doneBtnText, { color: theme.accentInk }]}>{t("done")}</Text>
        </Pressable>
      </ScanTarget>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Breathe (board 3c): in and out ONLY, no hold, no countdown          */
/* ------------------------------------------------------------------ */

function BreatheTool({
  learnerId,
  reduceMotion,
  onDone,
}: {
  learnerId: string;
  reduceMotion: boolean;
  onDone: () => void;
}) {
  const t = useTranslations(REGULATION_I18N_NAMESPACE);
  const { theme } = useLearnerProfile();
  const [phase, setPhase] = React.useState<"in" | "out">("in");
  // Voice cue is OFF until the learner asks for it. Nothing on this surface
  // makes a sound on its own.
  const [voice, setVoice] = React.useState(false);
  const startedAtRef = React.useRef<number>(Date.now());
  const scale = React.useRef(new Animated.Value(1)).current;

  // The cadence: in, out, in, out. Two phases, nothing else, forever, until
  // the learner leaves. There is no hold and there is no automatic stop.
  React.useEffect(() => {
    const id = setInterval(() => setPhase((prev) => (prev === "in" ? "out" : "in")), HALF_CYCLE_MS);
    return () => clearInterval(id);
  }, []);

  // Motion is decoration on top of the words. Reduced motion (or low-stim)
  // renders two discrete sizes driven by the same phase state; full motion
  // eases between them on the same rhythm.
  React.useEffect(() => {
    if (reduceMotion) {
      scale.stopAnimation();
      scale.setValue(phase === "in" ? 1.5 : 1);
      return;
    }
    const anim = Animated.timing(scale, {
      toValue: phase === "in" ? 1.5 : 1,
      duration: HALF_CYCLE_MS,
      easing: Easing.inOut(Easing.ease),
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [phase, reduceMotion, scale]);

  const phrase = phase === "in" ? t("breathe.in") : t("breathe.out");

  React.useEffect(() => {
    if (voice) speak(phrase);
  }, [voice, phrase]);

  React.useEffect(
    () => () => {
      stopSpeaking();
      // Keep the existing engagement wiring: log how long the breathing tool
      // was open, best-effort, never surfaced back to the learner.
      const secs = Math.round((Date.now() - startedAtRef.current) / 1000);
      if (secs > 0) void api.logBreak(learnerId, "breathing", secs);
    },
    [learnerId],
  );

  return (
    <ToolPanel title={t("breathe.title")} onDone={onDone} testID="calm-breathe">
      <View style={b.stage}>
        <Animated.View
          testID={`breathe-circle-${reduceMotion ? "stepped" : "smooth"}`}
          style={[b.circle, { backgroundColor: theme.accent, transform: [{ scale }] }]}
        />
        {/* The cadence itself: text first, announced politely. */}
        <Text style={[b.phrase, { color: theme.text }]} accessibilityLiveRegion="polite" testID="breathe-phrase">
          {phrase}
        </Text>
      </View>
      <Text style={[b.line, { color: theme.textMuted }]}>{t("breathe.line")}</Text>
      <Text style={[b.note, { color: theme.textMuted }]}>{t("breathe.noTimer")}</Text>
      {reduceMotion ? (
        <Text style={[b.note, { color: theme.textMuted }]} testID="breathe-stepped-note">
          {t("breathe.steppedNote")}
        </Text>
      ) : null}
      <ScanTarget
        onActivate={() => setVoice((on) => { if (on) stopSpeaking(); return !on; })}
        label={voice ? t("breathe.voiceOn") : t("breathe.voiceOff")}
        radius={RADIUS.md}
      >
        <Pressable
          onPress={() => setVoice((on) => { if (on) stopSpeaking(); return !on; })}
          accessibilityRole="button"
          accessibilityState={{ selected: voice }}
          testID="breathe-voice-toggle"
          style={[b.voiceBtn, { borderColor: theme.cardBorder }]}
        >
          <Text accessibilityElementsHidden importantForAccessibility="no">{voice ? "🔈" : "🔇"}</Text>
          <Text style={[b.voiceText, { color: theme.accentInk }]}>
            {voice ? t("breathe.voiceOn") : t("breathe.voiceOff")}
          </Text>
        </Pressable>
      </ScanTarget>
    </ToolPanel>
  );
}

/* ------------------------------------------------------------------ */
/* Quiet timer: a soft glow that counts NOTHING                        */
/* ------------------------------------------------------------------ */

function QuietTimerTool({ reduceMotion, onDone }: { reduceMotion: boolean; onDone: () => void }) {
  const t = useTranslations(REGULATION_I18N_NAMESPACE);
  const { theme } = useLearnerProfile();
  const glow = React.useRef(new Animated.Value(0.6)).current;

  React.useEffect(() => {
    if (reduceMotion) {
      glow.stopAnimation();
      glow.setValue(0.7);
      return;
    }
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(glow, { toValue: 0.9, duration: 3000, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(glow, { toValue: 0.45, duration: 3000, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]),
    );
    anim.start();
    return () => anim.stop();
  }, [glow, reduceMotion]);

  return (
    <ToolPanel title={t("quietTimer.title")} onDone={onDone} testID="calm-quiet-timer">
      <View style={b.stage}>
        <Animated.View
          testID={`quiet-glow-${reduceMotion ? "still" : "glow"}`}
          style={[b.glow, { backgroundColor: theme.accent, opacity: glow }]}
          accessibilityElementsHidden
          importantForAccessibility="no"
        />
      </View>
      <Text style={[b.line, { color: theme.textMuted }]}>{t("quietTimer.body")}</Text>
      <Text style={[b.note, { color: theme.textMuted }]}>{t("quietTimer.noCount")}</Text>
      {reduceMotion ? (
        <Text style={[b.note, { color: theme.textMuted }]}>{t("quietTimer.stillNote")}</Text>
      ) : null}
    </ToolPanel>
  );
}

/* ------------------------------------------------------------------ */
/* Step guides (look around / move / stretch): all steps visible,      */
/* nothing auto-advances, no score                                     */
/* ------------------------------------------------------------------ */

function StepGuideTool({
  group,
  stepCount,
  onDone,
}: {
  group: "grounding" | "move" | "stretch";
  stepCount: number;
  onDone: () => void;
}) {
  const t = useTranslations(REGULATION_I18N_NAMESPACE);
  const { theme } = useLearnerProfile();
  const [index, setIndex] = React.useState(0);
  const steps = Array.from({ length: stepCount }, (_, i) => t(`${group}.s${i + 1}`));
  const atFirst = index <= 0;
  const atLast = index >= steps.length - 1;

  return (
    <ToolPanel title={t(`${group}.title`)} onDone={onDone} testID={`calm-steps-${group}`}>
      <View style={g.list}>
        {steps.map((step, i) => {
          const active = i === index;
          return (
            <View
              key={step}
              testID={active ? "calm-step-active" : undefined}
              style={[
                g.step,
                { backgroundColor: theme.card, borderColor: theme.cardBorder },
                active && { borderColor: theme.accentInk, backgroundColor: C.primaryWash4 },
              ]}
            >
              <Text style={[g.stepText, { color: active ? theme.text : theme.textMuted }, active && g.stepTextActive]}>
                {step}
              </Text>
            </View>
          );
        })}
      </View>
      {/* The step the learner is on, announced politely as it changes. */}
      <Text accessibilityLiveRegion="polite" style={g.srOnly}>{steps[Math.min(index, steps.length - 1)]}</Text>
      <Text style={[b.note, { color: theme.textMuted }]}>{t("steps.noRush")}</Text>
      <View style={g.navRow}>
        <ScanTarget onActivate={() => setIndex((i) => Math.max(0, i - 1))} label={t("steps.back")} radius={RADIUS.md} enabled={!atFirst}>
          <Pressable
            onPress={() => setIndex((i) => Math.max(0, i - 1))}
            accessibilityRole="button"
            accessibilityState={{ disabled: atFirst }}
            disabled={atFirst}
            testID="calm-step-back"
            style={[g.navBtn, { borderColor: theme.cardBorder }, atFirst && g.navBtnDim]}
          >
            <Text style={[g.navBtnText, { color: theme.accentInk }]}>{t("steps.back")}</Text>
          </Pressable>
        </ScanTarget>
        <ScanTarget onActivate={() => setIndex((i) => Math.min(steps.length - 1, i + 1))} label={t("steps.next")} radius={RADIUS.md} enabled={!atLast}>
          <Pressable
            onPress={() => setIndex((i) => Math.min(steps.length - 1, i + 1))}
            accessibilityRole="button"
            accessibilityState={{ disabled: atLast }}
            disabled={atLast}
            testID="calm-step-next"
            style={[g.navBtn, { borderColor: theme.cardBorder }, atLast && g.navBtnDim]}
          >
            <Text style={[g.navBtnText, { color: theme.accentInk }]}>{t("steps.next")}</Text>
          </Pressable>
        </ScanTarget>
      </View>
    </ToolPanel>
  );
}

/* ------------------------------------------------------------------ */
/* Calm sounds: captions + a visual rhythm. This device build cannot   */
/* synthesise audio, and the panel says so instead of faking a player. */
/* ------------------------------------------------------------------ */

const SOUND_IDS = ["rain", "waves", "hum"] as const;
type SoundId = (typeof SOUND_IDS)[number];
const SOUND_EMOJI: Record<SoundId, string> = { rain: "🌧️", waves: "🌊", hum: "🎵" };

function CalmSoundsTool({ reduceMotion, onDone }: { reduceMotion: boolean; onDone: () => void }) {
  const t = useTranslations(REGULATION_I18N_NAMESPACE);
  const { theme } = useLearnerProfile();
  const [choice, setChoice] = React.useState<SoundId>("rain");
  const pulse = React.useRef(new Animated.Value(0.5)).current;

  // The picture keeps the rhythm; with reduced motion it holds still.
  React.useEffect(() => {
    if (reduceMotion) {
      pulse.stopAnimation();
      pulse.setValue(0.7);
      return;
    }
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 1800, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.4, duration: 1800, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]),
    );
    anim.start();
    return () => anim.stop();
  }, [pulse, reduceMotion, choice]);

  return (
    <ToolPanel title={t("sounds.title")} onDone={onDone} testID="calm-sounds">
      <View style={g.soundRow} accessibilityLabel={t("sounds.pickAria")}>
        {SOUND_IDS.map((id) => {
          const selected = id === choice;
          return (
            <ScanTarget key={id} onActivate={() => setChoice(id)} label={t(`sounds.${id}.label`)} radius={RADIUS.md}>
              <Pressable
                onPress={() => setChoice(id)}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                testID={`calm-sound-${id}`}
                style={[
                  g.soundBtn,
                  { backgroundColor: theme.card, borderColor: theme.cardBorder },
                  selected && { borderColor: theme.accentInk, backgroundColor: C.primaryWash4 },
                ]}
              >
                <Text accessibilityElementsHidden importantForAccessibility="no">{SOUND_EMOJI[id]}</Text>
                <Text style={[g.soundText, { color: theme.text }]}>{t(`sounds.${id}.label`)}</Text>
              </Pressable>
            </ScanTarget>
          );
        })}
      </View>
      <View style={b.stage}>
        <Animated.View
          style={[b.glow, { backgroundColor: theme.accent, opacity: pulse }]}
          accessibilityElementsHidden
          importantForAccessibility="no"
        />
      </View>
      {/* Every choice carries its written caption: the sound, in words. */}
      <Text style={[b.line, { color: theme.textMuted }]} testID="calm-sound-caption">
        {t(`sounds.${choice}.caption`)}
      </Text>
      {/* Honest: this build has no synthesised audio path, so nothing offers
          a play button that would play nothing. */}
      <Text style={[b.note, { color: theme.textMuted }]} testID="calm-sound-noaudio">
        {t("sounds.noAudio")}
      </Text>
    </ToolPanel>
  );
}

/* ------------------------------------------------------------------ */
/* Low-stimulation switch panel                                        */
/* ------------------------------------------------------------------ */

function LowStimTool({
  lowStim,
  onToggle,
  onDone,
}: {
  lowStim: boolean;
  onToggle: () => void;
  onDone: () => void;
}) {
  const t = useTranslations(REGULATION_I18N_NAMESPACE);
  const { theme } = useLearnerProfile();
  return (
    <ToolPanel title={t("lowStim.title")} onDone={onDone} testID="calm-lowstim-panel">
      <Text style={[b.line, { color: theme.textMuted }]}>{t("lowStim.body")}</Text>
      <ScanTarget onActivate={onToggle} label={lowStim ? t("lowStim.on") : t("lowStim.off")} radius={RADIUS.md}>
        <Pressable
          onPress={onToggle}
          accessibilityRole="button"
          accessibilityState={{ selected: lowStim }}
          testID="calm-lowstim-toggle"
          style={[b.voiceBtn, { borderColor: theme.cardBorder }]}
        >
          <Icon name="calm" size={20} color={theme.accentInk} />
          <Text style={[b.voiceText, { color: theme.accentInk }]}>
            {lowStim ? t("lowStim.on") : t("lowStim.off")}
          </Text>
        </Pressable>
      </ScanTarget>
      {/* Exactly what the switch reaches: this screen, nothing else. */}
      <Text style={[b.note, { color: theme.textMuted }]}>{t("lowStim.scope")}</Text>
    </ToolPanel>
  );
}

/* ------------------------------------------------------------------ */
/* The "I need…" board (board 3f): eight cells, words never emoji      */
/* alone, the red adult cell messages right away                       */
/* ------------------------------------------------------------------ */

const NEED_IDS = [
  "a_break",
  "help",
  "bathroom",
  "water",
  "quiet",
  "feel_bad",
  "feel_sick",
  "get_my_adult",
  "im_okay",
] as const;
type NeedId = (typeof NEED_IDS)[number];

const NEED_ICON: Record<NeedId, string> = {
  a_break: "calm",
  help: "tutor",
  bathroom: "home",
  water: "resources",
  quiet: "calm",
  feel_bad: "brain",
  feel_sick: "calm",
  get_my_adult: "learners",
  im_okay: "check",
};

/** i18n leaf under learner.calm.aac.needs.*, one per cell (web mirror). */
const NEED_KEY: Record<NeedId, string> = {
  a_break: "aBreak",
  help: "help",
  bathroom: "bathroom",
  water: "water",
  quiet: "quiet",
  feel_bad: "feelBad",
  feel_sick: "feelSick",
  get_my_adult: "getMyAdult",
  im_okay: "imOkay",
};

/** Low/normal-urgency cells that send an AdultAlert reason (DV1 / AG4 / AG15). */
const NEED_ALERT_REASON: Partial<Record<NeedId, LearnerNotifyReason>> = {
  a_break: "break",
  quiet: "quiet",
  feel_bad: "i_feel_bad",
  feel_sick: "feel_sick",
};

type NeedAlertState = "idle" | "sending" | AdultNotifyDelivery;

function AacNeedBoardTool({ learnerId, onDone }: { learnerId: string; onDone: () => void }) {
  const t = useTranslations(REGULATION_I18N_NAMESPACE);
  const { theme, a11y } = useLearnerProfile();
  const [chosen, setChosen] = React.useState<NeedId | null>(null);
  const [alertState, setAlertState] = React.useState<NeedAlertState>("idle");
  const [deliveredTo, setDeliveredTo] = React.useState<AdultNotifyRecipient[]>([]);
  const alertSeqRef = React.useRef(0);

  const labelFor = (id: NeedId) => t(`aac.needs.${NEED_KEY[id]}`);

  const choose = (id: NeedId) => {
    alertSeqRef.current += 1;
    const seq = alertSeqRef.current;

    if (id === "im_okay") {
      setChosen(null);
      setAlertState("idle");
      setDeliveredTo([]);
      speak(labelFor(id));
      return;
    }
    setChosen(id);
    speak(labelFor(id));
    if (id === "get_my_adult") {
      setAlertState("idle");
      setDeliveredTo([]);
      trackLearnerEvent("regulation_selected", { tool: "get_my_adult" });
      return;
    }

    const reason = NEED_ALERT_REASON[id];
    if (!reason) {
      setAlertState("idle");
      setDeliveredTo([]);
      return;
    }

    setAlertState("sending");
    setDeliveredTo([]);
    void notifyMyAdult({ learnerId, reason })
      .then((outcome) => {
        if (alertSeqRef.current !== seq) return;
        setDeliveredTo(outcome.deliveredTo ?? []);
        setAlertState(outcome.delivery);
      })
      .catch(() => {
        if (alertSeqRef.current !== seq) return;
        setDeliveredTo([]);
        setAlertState("failed");
      });
  };

  const recipientNames =
    deliveredTo.length > 0
      ? formatDeliveredToNames(deliveredTo, (role) => t(`adult.roles.${role}`))
      : "";

  const cellMinHeight = Math.max(84, a11y.hitTarget + 12);

  return (
    <ToolPanel title={t("aac.title")} onDone={onDone} testID="calm-aac-board">
      <View style={g.aacGrid} accessibilityLabel={t("aac.groupAria")}>
        {NEED_IDS.map((id) => {
          const selected = chosen === id;
          const urgent = id === "get_my_adult";
          return (
            <ScanTarget key={id} onActivate={() => choose(id)} label={labelFor(id)} radius={RADIUS.md} style={g.aacCellWrap}>
              <Pressable
                onPress={() => choose(id)}
                accessibilityRole="button"
                accessibilityState={urgent ? undefined : { selected }}
                testID={`calm-need-${id}`}
                style={[
                  g.aacCell,
                  { minHeight: cellMinHeight, backgroundColor: theme.card, borderColor: theme.cardBorder },
                  selected && !urgent && { borderColor: theme.accentInk, backgroundColor: C.primaryWash4 },
                  urgent && { backgroundColor: C.dangerWash, borderColor: C.dangerBorder },
                ]}
              >
                <Icon name={NEED_ICON[id]} size={24} color={urgent ? C.stateRecoveryFg : theme.accentInk} />
                <Text style={[g.aacLabel, { color: urgent ? C.stateRecoveryFg : theme.text }]}>
                  {labelFor(id)}
                </Text>
              </Pressable>
            </ScanTarget>
          );
        })}
      </View>

      {/* The ask, made big. */}
      {chosen && chosen !== "get_my_adult" ? (
        <Text accessibilityLiveRegion="polite" style={[g.chosenLine, { color: theme.text }]} testID="calm-aac-chosen">
          {t("aac.chosen", { need: labelFor(chosen) })}
        </Text>
      ) : null}

      {chosen && chosen !== "get_my_adult" && alertState !== "idle" ? (
        <View accessibilityLiveRegion="polite" testID={`calm-aac-alert-status-${alertState}`}>
          {alertState === "sending" ? (
            <Text style={[g.adultStatus, { color: theme.textMuted }]}>{t("aac.alertSending")}</Text>
          ) : null}
          {alertState === "sent" ? (
            <Text style={[g.adultStatus, { color: C.sessionSavedFg }]} testID="calm-aac-alert-status">
              {recipientNames
                ? t("aac.alertSentTo", { recipients: recipientNames })
                : t("aac.alertSent")}
            </Text>
          ) : null}
          {alertState === "queued" ? (
            <Text style={[g.adultStatus, { color: C.warnInkDeep }]} testID="calm-aac-alert-status">
              {t("aac.alertQueued")}
            </Text>
          ) : null}
          {alertState === "no_adult" ? (
            <Text style={[g.adultStatus, { color: C.stateRecoveryFg }]} testID="calm-aac-alert-status">
              {t("adult.noAdult")}
            </Text>
          ) : null}
          {alertState === "failed" ? (
            <Text style={[g.adultStatus, { color: C.stateRecoveryFg }]} testID="calm-aac-alert-status">
              {t("aac.alertFailed")}
            </Text>
          ) : null}
        </View>
      ) : null}

      {/* Board 3f: pressing the red cell IS the ask; no second gate. */}
      {chosen === "get_my_adult" ? <AdultNotifyBlock learnerId={learnerId} autoSend /> : null}

      <Text style={[b.note, { color: theme.textMuted }]}>{t("aac.footer")}</Text>
    </ToolPanel>
  );
}

/* ------------------------------------------------------------------ */
/* Get my adult: four honest endings and no fifth                      */
/* ------------------------------------------------------------------ */

function GetMyAdultTool({ learnerId, onDone }: { learnerId: string; onDone: () => void }) {
  const t = useTranslations(REGULATION_I18N_NAMESPACE);
  const { theme } = useLearnerProfile();
  return (
    <ToolPanel title={t("adult.title")} onDone={onDone} testID="calm-get-my-adult">
      <Text style={[b.line, { color: theme.textMuted }]}>{t("adult.body")}</Text>
      <AdultNotifyBlock learnerId={learnerId} />
      <Text style={[b.note, { color: theme.textMuted }]}>{t("adult.alwaysWorks")}</Text>
    </ToolPanel>
  );
}

type AdultState = "idle" | "sending" | AdultNotifyDelivery;

/**
 * The send block shared by the Get-my-adult tool and the AAC board's red
 * cell. There is deliberately no optimistic state: a tap never paints "sent"
 * and then quietly corrects itself. `sent` renders ONLY when family-svc
 * answered 2xx with a real notification id; a non-2xx is the signal to queue
 * and the copy says, in those words, that nobody has seen it yet.
 */
function AdultNotifyBlock({ learnerId, autoSend }: { learnerId: string; autoSend?: boolean }) {
  const t = useTranslations(REGULATION_I18N_NAMESPACE);
  const { theme } = useLearnerProfile();
  const [state, setState] = React.useState<AdultState>("idle");
  const [offline, setOffline] = React.useState(false);
  const [pending, setPending] = React.useState(0);
  const [deliveredTo, setDeliveredTo] = React.useState<AdultNotifyRecipient[]>([]);
  const sendingRef = React.useRef(false);

  // Anything already waiting from an earlier visit gets one more try as soon
  // as this surface opens, and the count shown is the real queue length.
  React.useEffect(() => {
    let live = true;
    const sync = () => {
      if (live) setPending(pendingAdultNotifies(learnerId).length);
    };
    sync();
    void flushAdultNotifyQueue(learnerId).then(sync).catch(sync);
    return () => {
      live = false;
    };
  }, [learnerId]);

  const send = React.useCallback(async () => {
    if (sendingRef.current) return;
    sendingRef.current = true;
    setState("sending");
    setDeliveredTo([]);
    try {
      const outcome = await notifyMyAdult({ learnerId, reason: "get_my_adult" });
      setOffline(outcome.offline);
      setPending(outcome.pending);
      setDeliveredTo(outcome.deliveredTo ?? []);
      setState(outcome.delivery);
      trackLearnerEvent("adult_rescue_requested", {
        reason: "get_my_adult",
        delivery: outcome.delivery === "no_adult" ? "failed" : outcome.delivery,
        ...(outcome.delivery === "no_adult" ? { state: "unavailable" } : {}),
      });
    } catch {
      setDeliveredTo([]);
      setState("failed");
    } finally {
      sendingRef.current = false;
    }
  }, [learnerId]);

  // One send per mount, guarded by a ref: the AAC red cell sends right away
  // (board 3f) and a re-run must not put two rows in an adult's inbox.
  const autoSentRef = React.useRef(false);
  React.useEffect(() => {
    if (!autoSend || autoSentRef.current) return;
    autoSentRef.current = true;
    void send();
  }, [autoSend, send]);

  const retrying = state === "failed" || state === "queued";
  const recipientNames =
    deliveredTo.length > 0
      ? formatDeliveredToNames(deliveredTo, (role) => t(`adult.roles.${role}`))
      : "";

  return (
    <View style={g.adultBlock}>
      {/* The CONTROL never changes: enabled in every state, including while a
          send is in flight, so the learner is never left tapping a dead thing. */}
      <ScanTarget onActivate={() => void send()} label={retrying ? t("adult.tryAgain") : t("adult.button")} radius={RADIUS.md}>
        <Pressable
          onPress={() => void send()}
          accessibilityRole="button"
          accessibilityState={{ busy: state === "sending" }}
          testID="get-my-adult-button"
          style={[g.adultBtn, { backgroundColor: C.dangerWash, borderColor: C.dangerBorder }]}
        >
          <Text accessibilityElementsHidden importantForAccessibility="no">🧑‍🏫</Text>
          <Text style={[g.adultBtnText, { color: C.stateRecoveryFg }]}>
            {retrying ? t("adult.tryAgain") : t("adult.button")}
          </Text>
        </Pressable>
      </ScanTarget>

      {/* The one place delivery is described: polite, never more than what
          happened. */}
      <View accessibilityLiveRegion="polite" testID={`get-my-adult-status-${state}`}>
        {state === "sending" ? <Text style={[g.adultStatus, { color: theme.textMuted }]}>{t("adult.sending")}</Text> : null}
        {state === "sent" ? (
          <>
            <Text style={[g.adultStatus, { color: C.sessionSavedFg }]}>{t("adult.sent")}</Text>
            {recipientNames ? (
              <Text style={[g.adultStatus, { color: C.sessionSavedFg }]} testID="get-my-adult-delivered-to">
                {t("adult.sentTo", { recipients: recipientNames })}
              </Text>
            ) : null}
            <Text style={[g.adultSub, { color: theme.textMuted }]}>{t("adult.sentSub")}</Text>
          </>
        ) : null}
        {state === "queued" ? (
          <>
            <Text style={[g.adultStatus, { color: C.warnInkDeep }]}>
              {offline ? t("adult.queuedOffline") : t("adult.queuedWaiting")}
            </Text>
            <Text style={[g.adultSub, { color: theme.textMuted }]}>{t("adult.queuedNotSeen")}</Text>
          </>
        ) : null}
        {state === "no_adult" ? (
          <>
            <Text style={[g.adultStatus, { color: C.stateRecoveryFg }]}>{t("adult.noAdult")}</Text>
            <Text style={[g.adultSub, { color: theme.textMuted }]}>{t("adult.noAdultSub")}</Text>
          </>
        ) : null}
        {state === "failed" ? (
          <>
            <Text style={[g.adultStatus, { color: C.stateRecoveryFg }]}>{t("adult.failed")}</Text>
            <Text style={[g.adultSub, { color: theme.textMuted }]}>{t("adult.failedSub")}</Text>
          </>
        ) : null}
        {pending > 0 && state !== "sent" ? (
          <Text style={[g.adultSub, { color: theme.textMuted }]} testID="get-my-adult-pending">
            {t("adult.pending", { count: pending })}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Styles                                                              */
/* ------------------------------------------------------------------ */

const s = StyleSheet.create({
  page: { borderRadius: 12, paddingBottom: 8 },
  headRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" },
  backChip: { alignSelf: "flex-start", borderWidth: 1, borderRadius: 8, paddingHorizontal: 14, minHeight: 44, justifyContent: "center" },
  backChipText: { fontWeight: "800", fontSize: 14, fontFamily: FONT.body },
  lowStimChip: { flexDirection: "row", alignItems: "center", gap: 7, borderWidth: 1.5, borderRadius: RADIUS.pill, paddingHorizontal: 16, minHeight: 48, justifyContent: "center" },
  lowStimText: { fontWeight: "800", fontSize: 16, fontFamily: FONT.body },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 14 },
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 28 },
  subtitle: { fontSize: 16, marginTop: 4, fontFamily: FONT.body, fontWeight: "600" },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12, marginTop: 16 },
  cardWrap: { flexGrow: 1, flexBasis: "45%" },
  cardWrapTablet: { flexBasis: "30%" },
  card: { flexGrow: 1, alignItems: "center", justifyContent: "center", gap: 8, borderWidth: 2, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 12 },
  cardIcon: { width: 48, height: 48, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  cardLabel: { fontWeight: "800", fontSize: 16, fontFamily: FONT.headingMd, textAlign: "center" },
  cardSub: { fontWeight: "600", fontSize: 16, fontFamily: FONT.body, textAlign: "center", lineHeight: 22 },
  footer: { marginTop: 22, borderWidth: 1, borderRadius: 12, paddingHorizontal: 18, paddingVertical: 18, alignItems: "center", gap: 10 },
  footerLine: { fontSize: 16, fontWeight: "600", fontFamily: FONT.body, textAlign: "center" },
  returnBtn: { minHeight: 52, borderRadius: 12, paddingHorizontal: 30, alignItems: "center", justifyContent: "center" },
  returnBtnText: { color: C.white, fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 16 },
});

const p = StyleSheet.create({
  panel: { marginTop: 16, borderWidth: 1, borderRadius: 12, paddingHorizontal: 18, paddingVertical: 18, alignItems: "center" },
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 22, textAlign: "center" },
  body: { marginTop: 10, alignSelf: "stretch", alignItems: "center", gap: 8 },
  doneBtn: { marginTop: 14, minHeight: 52, borderWidth: 2, borderRadius: 12, paddingHorizontal: 26, alignItems: "center", justifyContent: "center", backgroundColor: C.card },
  doneBtnText: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 16 },
});

const b = StyleSheet.create({
  stage: { height: 220, alignItems: "center", justifyContent: "center", alignSelf: "stretch" },
  circle: { position: "absolute", width: 120, height: 120, borderRadius: 60, opacity: 0.2 },
  phrase: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 22, textAlign: "center" },
  glow: { width: 150, height: 150, borderRadius: 75 },
  line: { fontSize: 16, fontWeight: "600", fontFamily: FONT.body, textAlign: "center" },
  note: { fontSize: 16, fontWeight: "700", fontFamily: FONT.body, textAlign: "center" },
  voiceBtn: { marginTop: 6, minHeight: 52, flexDirection: "row", gap: 8, borderWidth: 2, borderRadius: 8, paddingHorizontal: 20, alignItems: "center", justifyContent: "center", backgroundColor: C.card },
  voiceText: { fontWeight: "800", fontSize: 16, fontFamily: FONT.body },
});

const g = StyleSheet.create({
  list: { alignSelf: "stretch", gap: 8 },
  step: { borderWidth: 2, borderRadius: 8, paddingHorizontal: 14, paddingVertical: 12 },
  stepText: { fontSize: 16, fontWeight: "600", fontFamily: FONT.body },
  stepTextActive: { fontWeight: "800", fontSize: 16 },
  srOnly: { position: "absolute", width: 1, height: 1, opacity: 0 },
  navRow: { flexDirection: "row", gap: 10, marginTop: 8 },
  navBtn: { minHeight: 52, minWidth: 120, borderWidth: 2, borderRadius: 8, alignItems: "center", justifyContent: "center", paddingHorizontal: 18, backgroundColor: C.card },
  navBtnDim: { opacity: 0.45 },
  navBtnText: { fontWeight: "800", fontSize: 16, fontFamily: FONT.body },
  soundRow: { flexDirection: "row", gap: 8, flexWrap: "wrap", justifyContent: "center" },
  soundBtn: { minHeight: 48, flexDirection: "row", gap: 6, alignItems: "center", borderWidth: 2, borderRadius: 8, paddingHorizontal: 14 },
  soundText: { fontWeight: "800", fontSize: 16, fontFamily: FONT.body },
  aacGrid: { alignSelf: "stretch", flexDirection: "row", flexWrap: "wrap", gap: 10 },
  aacCellWrap: { flexGrow: 1, flexBasis: "45%" },
  aacCell: { flexGrow: 1, alignItems: "center", justifyContent: "center", gap: 4, borderWidth: 2, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 10 },
  aacLabel: { fontWeight: "800", fontSize: 16, fontFamily: FONT.body, textAlign: "center" },
  chosenLine: { marginTop: 8, fontFamily: FONT.heading, fontWeight: "700", fontSize: 22, textAlign: "center" },
  adultBlock: { alignSelf: "stretch", alignItems: "center", gap: 8, marginTop: 8 },
  adultBtn: { minHeight: 56, flexDirection: "row", gap: 9, alignItems: "center", justifyContent: "center", borderWidth: 2, borderRadius: 12, paddingHorizontal: 24, alignSelf: "stretch" },
  adultBtnText: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 16 },
  adultStatus: { fontSize: 16, fontWeight: "800", fontFamily: FONT.body, textAlign: "center", marginTop: 2 },
  adultSub: { fontSize: 16, fontWeight: "600", fontFamily: FONT.body, textAlign: "center" },
});
