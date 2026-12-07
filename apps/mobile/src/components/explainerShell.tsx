/**
 * Personalized Lesson Explainer, native renderer (ADR 0017; design
 * §8–§9 phone/tablet, §14 states, §22 approved copy; AG2 / EX6).
 *
 * Same behavioural contract as the web ExplainerCard, on the canonical
 * runtime: the server owns the storyboard + ledger (via the shared
 * useLessonSession slice); this file only renders one honest presentation
 * per state. When a ready encoded MP4 rendition is present and the device
 * is online, ExplainerVideoPlayerNative plays it via `expo-video` with
 * WebVTT captions on by default and the same 48 dp ScanTarget / switch-access
 * controls. Whenever the rendition is absent, fails, or the device is offline,
 * ExplainerPlayerNative plays the timed storyboard with expo-speech through
 * @mobile/speak. No autoplay audio: playback starts only from the Watch tap.
 * "Start lesson" stays OUTSIDE the card (the WelcomeCard actions below it),
 * so the lesson is always one action away in every state.
 */
import * as React from "react";
import { AccessibilityInfo, View, Pressable, StyleSheet, useWindowDimensions } from "react-native";
import { useNetworkState } from "expo-network";
import { Text } from "./ApprovedType";
import type { LessonExplainerDescriptor, TutorShellIdentity } from "@aivo/lesson-shell/client";
import {
  cueAt,
  globalCues,
  remainingSeconds,
  sceneAt,
  wrapCaption,
  type ExplainerScene,
  type ExplainerScript,
} from "@aivo/lesson-media";
import { explainerMediaHref } from "@/lib/api/profile-visibility";
import { C, colorWithAlpha, EXPLAINER, FONT, RADIUS, shadow } from "@mobile/theme";
import { useTranslations } from "@mobile/i18n";
import { speak, stopSpeaking } from "@mobile/speak";
import { ScanTarget } from "@mobile/components/SwitchScan";
import { pickCaptionsRendition, pickPlayableVideoRendition } from "@mobile/lib/webvtt";
import type { ExplainerViewState } from "@/lib/lesson-shell/useLessonSession";
import { DirArrow } from "@mobile/components/DirArrow";
import { ExplainerVideoPlayerNative } from "./ExplainerVideoPlayerNative";

const SPEEDS = [0.75, 1, 1.25, 1.5] as const;

export interface ExplainerCardNativeProps {
  explainer: LessonExplainerDescriptor;
  view: ExplainerViewState;
  tutor: TutorShellIdentity;
  largeText: boolean;
  reducedMotion: boolean;
  tablet?: boolean;
  onBegin: () => void;
  onComplete: (stats: { watchedPct: number; speedUsed: number; captionsOn: boolean }) => void;
  /** `positionBucket` (5 s) is the player's real playhead on an in-player skip; absent from the offer. */
  onSkip: (fromState: "offer" | "playing" | "paused", positionBucket?: number) => void;
  onReplay: (kind: "full" | "10s" | "in_lesson") => void;
  onEvent: (eventType: string, payload: Record<string, unknown>) => void;
}

export function ExplainerCardNative(props: ExplainerCardNativeProps) {
  const { explainer, view, tutor, onBegin, onSkip, onReplay, onEvent } = props;
  const t = useTranslations("learner.lesson.explainer");
  const { isConnected, isInternetReachable } = useNetworkState();
  const isOffline = isConnected === false || isInternetReachable === false;
  const [transcriptOpen, setTranscriptOpen] = React.useState(false);
  const [videoFailed, setVideoFailed] = React.useState(false);
  const offlineFallbackLoggedRef = React.useRef<string | null>(null);
  // P1: preserve learner pause state and playhead across network or error
  // switches between native video and storyboard, so audio never restarts
  // after a learner pauses.
  const playbackSnapshotRef = React.useRef<{ playing: boolean; playheadMs: number }>({
    playing: true,
    playheadMs: 0,
  });

  React.useEffect(() => {
    setVideoFailed(false);
    offlineFallbackLoggedRef.current = null;
    playbackSnapshotRef.current = { playing: true, playheadMs: 0 };
  }, [explainer.explainerId]);

  React.useEffect(() => {
    if (view !== "playing") {
      playbackSnapshotRef.current = { playing: true, playheadMs: 0 };
    }
  }, [view]);

  const handlePlaybackStateChange = React.useCallback((nextPlaying: boolean, nextPlayheadMs: number) => {
    playbackSnapshotRef.current = { playing: nextPlaying, playheadMs: nextPlayheadMs };
  }, []);

  const shownRef = React.useRef(false);
  React.useEffect(() => {
    if (view === "offer" && !shownRef.current) {
      shownRef.current = true;
      onEvent("explainer_shown", { status: explainer.status });
    }
  }, [view, explainer.status, onEvent]);

  const readyVideoCandidate =
    explainer.render?.status === "ready" &&
    explainer.playbackMode !== "storyboard_client_tts" &&
    !explainer.fallbackReason
      ? pickPlayableVideoRendition(explainer.media)
      : null;

  React.useEffect(() => {
    if (
      view === "playing" &&
      isOffline &&
      readyVideoCandidate &&
      offlineFallbackLoggedRef.current !== explainer.explainerId
    ) {
      offlineFallbackLoggedRef.current = explainer.explainerId;
      onEvent("explainer_fallback_used", { fallbackKind: "storyboard_client_tts", cause: "offline" });
    }
  }, [view, isOffline, readyVideoCandidate, explainer.explainerId, onEvent]);

  if (view === "hidden") return null;
  const script = explainer.script;
  const transcript = explainer.transcript ?? script?.transcript ?? [];

  // ---- fallback: no playable storyboard ---------------------------------
  if (explainer.status !== "ready" || !script) {
    if (transcript.length === 0) return null;
    return (
      <View style={[s.card, { backgroundColor: tutor.tint, borderColor: tutor.border }]}>
        <Text style={s.failedLine}>{t("failedLine")}</Text>
        <ScanTarget onActivate={() => setTranscriptOpen((o) => !o)} label={t("readPreview")}>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setTranscriptOpen((open) => {
                if (!open) {
                  onEvent("explainer_transcript_opened", { context: "fallback" });
                  onEvent("explainer_fallback_used", { fallbackKind: "transcript", cause: "failed" });
                }
                return !open;
              });
            }}
            style={[s.ghostBtn, { borderColor: tutor.border }]}
          >
            <Text style={[s.ghostBtnText, { color: tutor.color }]}>{t("readPreview")}</Text>
          </Pressable>
        </ScanTarget>
        {transcriptOpen ? <TranscriptBlockList transcript={transcript} tutorColor={tutor.color} /> : null}
      </View>
    );
  }

  // ---- settled: the one quiet reopen line -------------------------------
  if (view === "settled") {
    return (
      <View style={s.settledRow}>
        <Text style={s.settledText}>{t("settledLine")}</Text>
        <ScanTarget onActivate={() => onReplay("full")} label={t("reopen")}>
          <Pressable
            accessibilityRole="button"
            onPress={() => onReplay("full")}
            style={[s.reopenBtn, { borderColor: tutor.border }]}
          >
            <Text style={[s.reopenText, { color: tutor.color }]}>{t("reopen")}</Text>
          </Pressable>
        </ScanTarget>
      </View>
    );
  }

  // ---- playing ----------------------------------------------------------
  // The persistent one-tap skip lives INSIDE the player chrome (board 2g):
  // moved there, not duplicated here, so it is visible in every player state
  // and reports the state it was actually pressed in.
  if (view === "playing") {
    const readyVideo = !isOffline && !videoFailed ? readyVideoCandidate : null;
    const videoUrl = readyVideo ? explainerMediaHref(readyVideo.endpoint) : null;
    const captionsRendition = readyVideo ? pickCaptionsRendition(explainer.media) : null;
    const captionsUrl = captionsRendition ? explainerMediaHref(captionsRendition.endpoint) : null;
    const { playing: resumePlaying, playheadMs: resumePlayheadMs } = playbackSnapshotRef.current;

    return (
      <View
        testID="explainer-playing-surface"
        style={[s.card, { backgroundColor: tutor.tint, borderColor: tutor.border }]}
      >
        {videoUrl ? (
          <ExplainerVideoPlayerNativeWrapper
            {...props}
            script={script}
            videoUrl={videoUrl}
            captionsUrl={captionsUrl}
            durationMs={readyVideo?.durationMs ?? script.totalDurationMs}
            initialPlaying={resumePlaying}
            initialPlayheadMs={resumePlayheadMs}
            onPlaybackStateChange={handlePlaybackStateChange}
            onVideoError={() => {
              setVideoFailed(true);
              onEvent("explainer_fallback_used", {
                fallbackKind: "storyboard_client_tts",
                cause: "video_error",
              });
            }}
          />
        ) : (
          <ExplainerPlayerNative
            {...props}
            script={script}
            initialPlaying={resumePlaying}
            initialPlayheadMs={resumePlayheadMs}
            onPlaybackStateChange={handlePlaybackStateChange}
          />
        )}
      </View>
    );
  }

  // ---- completed --------------------------------------------------------
  if (view === "completed") {
    const keyIdeas = explainer.keyIdeas ?? script.keyIdeas;
    return (
      <View style={[s.card, { backgroundColor: tutor.tint, borderColor: tutor.border }]}>
        <View style={s.completedHead}>
          <Text style={s.completedEmoji} accessibilityElementsHidden importantForAccessibility="no">
            {tutor.emoji}
          </Text>
          <Text style={s.completedLine} accessibilityLiveRegion="polite">{t("completedLine")}</Text>
        </View>
        {keyIdeas.length > 0 ? (
          <View style={s.keyIdeasWrap}>
            <Text style={[s.keyIdeasHead, { color: tutor.color }]}>{t("keyIdeas")}</Text>
            {keyIdeas.map((idea) => (
              <Text key={idea} style={s.keyIdeaLine}>• {idea}</Text>
            ))}
          </View>
        ) : null}
        <ScanTarget onActivate={() => onReplay("full")} label={t("watchAgain")}>
          <Pressable
            accessibilityRole="button"
            onPress={() => onReplay("full")}
            style={[s.ghostBtn, { borderColor: tutor.border }]}
          >
            <Text style={[s.ghostBtnText, { color: tutor.color }]}>↺ {t("watchAgain")}</Text>
          </Pressable>
        </ScanTarget>
      </View>
    );
  }

  // ---- offer ------------------------------------------------------------
  return (
    <View
      style={[s.card, { backgroundColor: tutor.tint, borderColor: tutor.border }]}
      accessibilityLabel={t("previewName", { tutor: tutor.name })}
    >
      <Text style={[s.previewName, { color: tutor.color }]}>
        {tutor.emoji} {t("previewName", { tutor: tutor.name })}
      </Text>
      <Text style={[s.offerTitle, props.largeText && s.offerTitleLarge]}>{t("offerTitle")}</Text>
      <Text style={s.offerMeta}>⏱ {t("offerBadge")} · {t("captionsOnChip")}</Text>
      <Text style={s.offerMeta}>✨ {t("madeForYouLine")}</Text>
      <ScanTarget onActivate={onBegin} label={t("watch")}>
        <Pressable
          accessibilityRole="button"
          onPress={onBegin}
          style={[s.watchBtn, { backgroundColor: tutor.color }]}
        >
          <Text style={s.watchBtnText}>▶ {t("watch")}</Text>
        </Pressable>
      </ScanTarget>
      <View style={s.offerRow}>
        <ScanTarget onActivate={() => onSkip("offer")} label={t("skip")}>
          <Pressable accessibilityRole="button" onPress={() => onSkip("offer")} style={s.skipBtn}>
            <Text style={s.skipBtnText}>{t("skip")}</Text>
          </Pressable>
        </ScanTarget>
        {transcript.length > 0 ? (
          <ScanTarget onActivate={() => setTranscriptOpen((o) => !o)} label={t("readInstead")}>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setTranscriptOpen((open) => {
                  if (!open) onEvent("explainer_transcript_opened", { context: "before" });
                  return !open;
                });
              }}
              style={s.skipBtn}
            >
              <Text style={[s.skipBtnText, { color: tutor.color }]}>{t("readInstead")}</Text>
            </Pressable>
          </ScanTarget>
        ) : null}
      </View>
      {transcriptOpen ? <TranscriptBlockList transcript={transcript} tutorColor={tutor.color} /> : null}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Player
// ---------------------------------------------------------------------------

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

function ExplainerVideoPlayerNativeWrapper({
  script,
  tutor,
  largeText,
  reducedMotion: reducedMotionPref,
  tablet,
  videoUrl,
  captionsUrl,
  durationMs,
  initialPlaying,
  initialPlayheadMs,
  onPlaybackStateChange,
  onComplete,
  onSkip,
  onEvent,
  onVideoError,
}: ExplainerCardNativeProps & {
  script: ExplainerScript;
  videoUrl: string;
  captionsUrl: string | null;
  durationMs: number;
  initialPlaying: boolean;
  initialPlayheadMs: number;
  onPlaybackStateChange: (playing: boolean, playheadMs: number) => void;
  onVideoError: () => void;
}) {
  const t = useTranslations("learner.lesson.explainer");
  const reducedMotion = useOsReducedMotion() || reducedMotionPref;
  const fallbackCues = React.useMemo(
    () => globalCues(script).map((c) => ({ startMs: c.startMs, endMs: c.endMs, text: c.text })),
    [script],
  );
  const chapters = React.useMemo(() => {
    let offset = 0;
    return script.scenes.map((entry) => {
      const startMs = offset;
      offset += entry.durationMs;
      return { id: entry.id, label: entry.label, startMs };
    });
  }, [script]);

  return (
    <ExplainerVideoPlayerNative
      videoUrl={videoUrl}
      captionsUrl={captionsUrl}
      durationMs={durationMs}
      accentColor={tutor.color}
      accentTint={tutor.tint}
      accentBorder={tutor.border}
      a11yPlayerLabel={t("a11yPlayer", { tutor: tutor.name })}
      largeText={largeText}
      reducedMotion={reducedMotion}
      tablet={tablet}
      autoStart={initialPlaying}
      initialPlayheadMs={initialPlayheadMs}
      onPlaybackStateChange={onPlaybackStateChange}
      fallbackCues={fallbackCues}
      chapters={chapters}
      transcript={script.transcript}
      onComplete={onComplete}
      onSkip={onSkip}
      onEvent={onEvent}
      onError={onVideoError}
    />
  );
}

function ExplainerPlayerNative({
  script,
  tutor,
  largeText,
  reducedMotion: reducedMotionPref,
  tablet,
  initialPlaying = true,
  initialPlayheadMs = 0,
  onPlaybackStateChange,
  onComplete,
  onSkip,
  onEvent,
}: ExplainerCardNativeProps & {
  script: ExplainerScript;
  initialPlaying?: boolean;
  initialPlayheadMs?: number;
  onPlaybackStateChange?: (playing: boolean, playheadMs: number) => void;
}) {
  const t = useTranslations("learner.lesson.explainer");
  const { width } = useWindowDimensions();
  const reducedMotion = useOsReducedMotion() || reducedMotionPref;
  const total = script.totalDurationMs;
  const maxInitialMs = total > 1000 ? total - 1000 : Math.max(0, total - 1);
  const clampedInitialMs = total > 0 ? Math.max(0, Math.min(maxInitialMs, initialPlayheadMs)) : 0;
  const [playing, setPlaying] = React.useState(initialPlaying);
  const [playheadMs, setPlayheadMs] = React.useState(clampedInitialMs);
  const [speed, setSpeed] = React.useState<number>(1);
  const [captionsOn, setCaptionsOn] = React.useState(true);
  const [transcriptOpen, setTranscriptOpen] = React.useState(false);
  const [done, setDone] = React.useState(false);

  const cues = React.useMemo(() => globalCues(script), [script]);
  const scene = sceneAt(script, playheadMs);
  const activeCue = cueAt(cues, playheadMs);

  // Wall-clock playhead: a throttled JS timer can never drift or freeze it.
  const lastTickRef = React.useRef<number | null>(null);
  const playingRef = React.useRef(playing);
  playingRef.current = playing;
  const playheadMsRef = React.useRef(playheadMs);
  playheadMsRef.current = playheadMs;
  const speedRef = React.useRef(speed);
  speedRef.current = speed;
  const doneRef = React.useRef(false);
  const onPlaybackStateChangeRef = React.useRef(onPlaybackStateChange);
  onPlaybackStateChangeRef.current = onPlaybackStateChange;

  React.useEffect(() => {
    const timer = setInterval(() => {
      if (!playingRef.current || doneRef.current) {
        lastTickRef.current = null;
        return;
      }
      const now = Date.now();
      const dt = lastTickRef.current == null ? 100 : Math.min(500, now - lastTickRef.current);
      lastTickRef.current = now;
      setPlayheadMs((ms) => {
        const nextMs = Math.min(total, ms + dt * speedRef.current);
        onPlaybackStateChangeRef.current?.(playingRef.current, nextMs);
        return nextMs;
      });
    }, 100);
    return () => clearInterval(timer);
  }, [total]);

  const captionsOnRef = React.useRef(captionsOn);
  captionsOnRef.current = captionsOn;
  React.useEffect(() => {
    if (done || total <= 0 || !playing || playheadMs < total) return;
    doneRef.current = true;
    setDone(true);
    setPlaying(false);
    stopSpeaking();
    onPlaybackStateChangeRef.current?.(false, total);
    onComplete({ watchedPct: 100, speedUsed: speedRef.current, captionsOn: captionsOnRef.current });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playheadMs, total, done, playing]);

  // One utterance per cue; leaving the screen stops narration (the caller
  // unmounts this player and TutorStage stops speech on unmount too).
  const spokenRef = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (!playing || !activeCue) return;
    const key = `${activeCue.sceneId}:${activeCue.startMs}`;
    if (spokenRef.current === key) return;
    spokenRef.current = key;
    speak(speakableText(activeCue.text), { rate: 0.96 * speed });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCue?.startMs, playing]);
  React.useEffect(() => () => stopSpeaking(), []);

  const seekTo = React.useCallback(
    (ms: number, kind?: "replay10") => {
      const clamped = Math.max(0, Math.min(total, ms));
      setPlayheadMs(clamped);
      onPlaybackStateChangeRef.current?.(playingRef.current, clamped);
      spokenRef.current = null;
      stopSpeaking();
      if (clamped < total && doneRef.current) {
        doneRef.current = false;
        setDone(false);
      }
      if (kind === "replay10") onEvent("explainer_replayed", { kind: "10s" });
    },
    [onEvent, total],
  );

  const togglePlay = React.useCallback(() => {
    setPlaying((was) => {
      const next = !was;
      if (!next) stopSpeaking();
      onPlaybackStateChangeRef.current?.(next, playheadMsRef.current);
      onEvent(next ? "explainer_played" : "explainer_paused", {
        positionBucket: Math.floor(playheadMsRef.current / 5000) * 5,
      });
      return next;
    });
  }, [onEvent]);

  const cycleSpeed = React.useCallback(() => {
    setSpeed((current) => {
      const next = SPEEDS[(SPEEDS.indexOf(current as (typeof SPEEDS)[number]) + 1) % SPEEDS.length];
      onEvent("explainer_speed_changed", { speed: next });
      return next;
    });
  }, [onEvent]);

  const remaining = remainingSeconds(total, playheadMs);
  const captionLines = captionsOn && activeCue ? wrapCaption(activeCue.text, largeText ? 26 : 30, 2) : [];
  const stageWidth = Math.min(width - 56, tablet ? 560 : 480);
  const stageHeight = Math.round((stageWidth * 9) / 16);
  const progressPct = total > 0 ? Math.min(100, (playheadMs / total) * 100) : 0;

  // Global start of each scene, for the scene-chip strip's exact seeks.
  const sceneStarts = React.useMemo(() => {
    let offset = 0;
    return script.scenes.map((entry) => {
      const start = offset;
      offset += entry.durationMs;
      return start;
    });
  }, [script]);

  // The state skip reports is the state the player was ACTUALLY in, with
  // the real playhead bucket (C03) so the ledger records how far it got.
  const skipNow = React.useCallback(() => {
    onSkip(playing && !done ? "playing" : "paused", Math.floor(playheadMs / 5000) * 5);
  }, [onSkip, playing, done, playheadMs]);

  return (
    <View accessibilityLabel={t("a11yPlayer", { tutor: tutor.name })}>
      {/* ---- persistent skip: in the chrome, always visible, one tap ----- */}
      <View style={s.playerHead}>
        <ScanTarget onActivate={skipNow} label={t("skipToLesson")}>
          <Pressable
            accessibilityRole="button"
            onPress={skipNow}
            testID="explainer-skip-persistent"
            style={s.skipPersistent}
          >
            <Text style={[s.skipPersistentText, { color: tutor.color }]}>{t("skipToLesson")}{" "}<DirArrow dir="forward" /></Text>
          </Pressable>
        </ScanTarget>
        {reducedMotion ? (
          <Text style={s.rmChip} testID="explainer-reduced-motion-chip">
            {t("reducedMotionOn")}
          </Text>
        ) : null}
      </View>
      {/* ---- dark stage (16:9 contain, essential visuals never crop) ---- */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={playing ? t("pause") : t("play")}
        onPress={togglePlay}
        style={[s.stage, { height: stageHeight, backgroundColor: EXPLAINER.fieldTo }]}
      >
        <SceneViewNative
          scene={script.scenes[scene.index]}
          localMs={playheadMs - scene.startMs}
          reducedMotion={reducedMotion}
          largeText={largeText}
          tutorColor={tutor.color}
        />
        {!playing && !done ? (
          <View style={s.pausedOverlay} pointerEvents="none">
            <Text style={s.pausedText}>{t("pausedLine")}</Text>
          </View>
        ) : null}
        {captionLines.length > 0 ? (
          <View style={s.captionWrap} pointerEvents="none">
            <View style={[s.captionScrim, { backgroundColor: EXPLAINER.captionScrim }]}>
              {captionLines.map((line, i) => (
                <Text key={i} style={[s.captionText, largeText && s.captionTextLarge]}>{line}</Text>
              ))}
            </View>
          </View>
        ) : null}
      </Pressable>

      {/* ---- controls row: play 48 · replay-10 44 · seek · CC 44 · 1× 44 -- */}
      <View style={s.controlsRow}>
        <ScanTarget onActivate={togglePlay} label={playing ? t("pause") : t("play")} radius={999}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={playing ? t("pause") : t("play")}
            accessibilityState={{ selected: playing }}
            onPress={togglePlay}
            style={[s.playBtn, { backgroundColor: tutor.color }]}
          >
            <Text style={s.playBtnText}>{playing ? "❚❚" : "▶"}</Text>
          </Pressable>
        </ScanTarget>
        <ScanTarget onActivate={() => seekTo(playheadMs - 10_000, "replay10")} label={t("replay10")} radius={999}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("replay10")}
            onPress={() => seekTo(playheadMs - 10_000, "replay10")}
            style={s.roundBtn}
          >
            <Text style={[s.roundBtnText, { color: tutor.color }]}>↺10</Text>
          </Pressable>
        </ScanTarget>
        <View
          style={s.seekTrackWrap}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={t("a11ySeek", {
            position: fmtClock(playheadMs),
            duration: fmtClock(total),
            current: scene.index + 1,
            label: scene.label,
          })}
          accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
          onAccessibilityAction={(e) => {
            if (e.nativeEvent.actionName === "increment") seekTo(playheadMs + 5_000);
            else if (e.nativeEvent.actionName === "decrement") seekTo(playheadMs - 5_000);
          }}
        >
          <View style={s.seekTrack}>
            <View style={[s.seekFill, { width: `${Math.max(2, progressPct)}%`, backgroundColor: tutor.color }]} />
          </View>
        </View>
        <ScanTarget onActivate={() => {
          setCaptionsOn((on) => {
            onEvent("explainer_caption_toggled", { on: !on, sizePct: largeText ? 125 : 100 });
            return !on;
          });
        }} label={t("captions")} radius={999}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("captions")}
            accessibilityState={{ selected: captionsOn }}
            onPress={() => {
              setCaptionsOn((on) => {
                onEvent("explainer_caption_toggled", { on: !on, sizePct: largeText ? 125 : 100 });
                return !on;
              });
            }}
            style={[s.roundBtn, captionsOn && { backgroundColor: tutor.tint, borderColor: tutor.border }]}
          >
            <Text style={[s.roundBtnText, { color: tutor.color }]}>CC</Text>
          </Pressable>
        </ScanTarget>
        <ScanTarget onActivate={cycleSpeed} label={t("speed")} radius={999}>
          <Pressable accessibilityRole="button" accessibilityLabel={t("speed")} onPress={cycleSpeed} style={s.roundBtn}>
            <Text style={[s.roundBtnText, { color: tutor.color }]}>{speed}×</Text>
          </Pressable>
        </ScanTarget>
      </View>

      {/* Scene indicator: the polite announcement is the scene line ALONE (a
          real state change); the per-second countdown is plain text beside it
          so a screen reader is never fed a ticking clock. */}
      <View style={s.metaRow}>
        <Text style={s.metaScene} accessibilityLiveRegion="polite">
          {t("sceneOf", { current: scene.index + 1, total: script.scenes.length, label: scene.label })}
        </Text>
        <Text style={s.metaRemaining}>{t("remaining", { seconds: remaining })}</Text>
      </View>

      {/* Scene chips: one per scene, current one marked, each an exact seek. */}
      <View style={s.sceneStrip} accessibilityLabel={t("sceneStrip")}>
        {script.scenes.map((entry, i) => {
          const active = i === scene.index;
          return (
            <ScanTarget key={entry.id} onActivate={() => seekTo(sceneStarts[i])} label={t("sceneNumber", { n: i + 1 })}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => seekTo(sceneStarts[i])}
                testID={`explainer-scene-chip-${i + 1}`}
                style={[
                  s.sceneStripBtn,
                  active && { borderColor: tutor.color, backgroundColor: tutor.tint },
                ]}
              >
                <Text style={[s.sceneStripBtnText, active && { color: tutor.color }]}>
                  {t("sceneNumber", { n: i + 1 })} · {entry.label}
                </Text>
              </Pressable>
            </ScanTarget>
          );
        })}
      </View>

      <ScanTarget onActivate={() => setTranscriptOpen((o) => !o)} label={t("transcript")}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: transcriptOpen }}
          onPress={() => {
            setTranscriptOpen((open) => {
              if (!open) onEvent("explainer_transcript_opened", { context: "during" });
              return !open;
            });
          }}
          style={s.transcriptToggle}
        >
          <Text style={[s.transcriptToggleText, { color: tutor.color }]}>{t("transcript")}</Text>
        </Pressable>
      </ScanTarget>
      {transcriptOpen ? (
        <TranscriptBlockList transcript={script.transcript} tutorColor={tutor.color} activeSceneId={script.scenes[scene.index].id} />
      ) : null}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Scenes (typed deterministic visuals: text/math never left to pixels)
// ---------------------------------------------------------------------------

export function SceneViewNative({
  scene,
  localMs,
  largeText,
  tutorColor,
}: {
  scene: ExplainerScene;
  localMs: number;
  reducedMotion: boolean;
  largeText: boolean;
  tutorColor: string;
}) {
  const beats = scene.cues.filter((c) => localMs >= c.atMs).length;
  // Reduced motion is a CUT, not a collapse: reveals stay keyed to the same
  // narration beats in both motion modes, so the reduced variant is the same
  // content on the same rhythm. Staged groups clamp their reveal step to the
  // last narration beat, so a group with more items than cues never leaves
  // the extras invisible forever.
  const lastBeat = Math.max(0, scene.cues.length - 1);
  const shown = (index: number) => beats > Math.min(index, lastBeat);
  const visual = scene.visual;

  return (
    <View style={s.sceneWrap}>
      {visual?.type === "tutor" && shown(0) ? <Text style={s.sceneEmoji}>{visual.emoji}</Text> : null}
      {visual?.type === "goalCard" && shown(0) ? (
        <View style={[s.goalCard, { borderColor: EXPLAINER.accent }]}>
          <Text style={[s.goalCardText, largeText && s.goalCardTextLarge]}>✓ {visual.text}</Text>
        </View>
      ) : null}
      {visual?.type === "chips" ? (
        <View style={s.chipsWrap}>
          {visual.items.map((item, i) =>
            shown(i) ? (
              <View key={item} style={s.sceneChip}>
                <Text style={s.sceneChipText}>✓ {item}</Text>
              </View>
            ) : null,
          )}
        </View>
      ) : null}
      {visual?.type === "bars" && shown(0) ? (
        <View style={s.barsWrap}>
          {visual.bars.map((bar) => (
            <View key={bar.label} style={s.barRow}>
              <Text style={s.barLabel}>{bar.label}</Text>
              <View style={s.barTrack} accessibilityLabel={bar.label}>
                {Array.from({ length: bar.den }, (_, i) => (
                  <View
                    key={i}
                    style={[
                      s.barPiece,
                      i === 0 && s.barPieceFirst,
                      i === bar.den - 1 && s.barPieceLast,
                      { backgroundColor: i < bar.fill ? tutorColor : "rgba(255,255,255,0.10)" },
                    ]}
                  />
                ))}
              </View>
            </View>
          ))}
        </View>
      ) : null}
      {visual?.type === "sentence" && shown(0) ? (
        <Text style={s.sentenceWrap}>
          {visual.words.map((word, i) => (
            <Text
              key={`${word}-${i}`}
              style={[s.sentenceWord, largeText && s.sentenceWordLarge, visual.hot?.includes(i) && { color: EXPLAINER.accentSecondary }]}
            >
              {word}{" "}
            </Text>
          ))}
        </Text>
      ) : null}
      {visual?.type === "scene" && shown(0) ? (
        <View style={s.sceneCenter}>
          <Text style={s.sceneEmoji}>{visual.emoji}</Text>
          <Text style={s.sceneCaption}>{visual.caption}</Text>
        </View>
      ) : null}
      {visual?.type === "compare" ? (
        <View style={s.compareWrap}>
          <View style={s.compareRow}>
            {shown(0) ? (
              <View style={s.compareBox}>
                <Text style={s.compareText}>{visual.left}</Text>
              </View>
            ) : null}
            {shown(1) ? (
              <View style={[s.compareBox, { borderColor: EXPLAINER.accent, borderWidth: 2 }]}>
                <Text style={s.compareText}>{visual.right}</Text>
              </View>
            ) : null}
          </View>
          {beats >= scene.cues.length ? <Text style={s.compareVerdict}>✓ {visual.verdict}</Text> : null}
        </View>
      ) : null}
      {visual?.type === "codeTrace" && shown(0) ? (
        <View style={s.codeWrap}>
          {visual.blocks.map((block, i) => (
            // A color change is not motion: the reached-block highlight stays
            // under reduced motion instead of silently losing the trace.
            <View key={`${block}-${i}`} style={[s.codeBlock, beats > Math.min(i, lastBeat) && { borderColor: EXPLAINER.accent }]}>
              <Text style={s.codeText}>{i + 1}  {block}</Text>
            </View>
          ))}
          {visual.runLine && beats >= scene.cues.length ? (
            <View style={s.codeRun}>
              <Text style={[s.codeText, { color: EXPLAINER.accentSecondary }]}>▸ {visual.runLine}</Text>
            </View>
          ) : null}
        </View>
      ) : null}
      {visual?.type === "keyIdeas" ? (
        <View style={s.keyIdeasScene}>
          {visual.items.map((item, i) =>
            shown(i) ? (
              <View key={item} style={s.keyIdeaCard}>
                <Text style={s.keyIdeaCardText}>{item}</Text>
              </View>
            ) : null,
          )}
        </View>
      ) : null}
      {!visual && beats > 0 ? (
        <Text style={[s.plainNarration, largeText && s.plainNarrationLarge]}>
          {scene.cues[Math.max(0, beats - 1)]?.text}
        </Text>
      ) : null}
      {scene.onScreenText.length > 0 ? (
        <View style={s.chipsWrap}>
          {scene.onScreenText.map((word) => (
            <View key={word} style={s.keywordChip}>
              <Text style={s.keywordChipText}>{word}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function TranscriptBlockList({
  transcript,
  tutorColor,
  activeSceneId,
}: {
  transcript: Array<{ sceneId: string; label: string; startMs: number; text: string }>;
  tutorColor: string;
  activeSceneId?: string;
}) {
  return (
    <View style={s.transcriptList}>
      {transcript.map((block) => {
        const active = block.sceneId === activeSceneId;
        return (
          <View
            key={block.sceneId}
            testID={active ? "explainer-transcript-active" : "explainer-transcript-line"}
            style={[s.transcriptBlock, active && { borderLeftColor: tutorColor, borderLeftWidth: 3 }]}
            accessible
            accessibilityLabel={`${block.label}. ${block.text}`}
            // The line under the playhead is marked for assistive tech, the
            // native equivalent of the web rail's aria-current.
            accessibilityState={{ selected: active }}
          >
            <Text style={[s.transcriptLabel, { color: tutorColor }]}>
              {fmtClock(block.startMs)} · {block.label}
            </Text>
            <Text style={s.transcriptText}>{block.text}</Text>
          </View>
        );
      })}
    </View>
  );
}

function fmtClock(ms: number): string {
  const sec = Math.floor(ms / 1000);
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
}

function speakableText(text: string): string {
  return text
    .replace(/½/g, " one half")
    .replace(/¼/g, " one fourth")
    .replace(/¾/g, " three fourths")
    .replace(/⅓/g, " one third")
    .replace(/⅔/g, " two thirds");
}

const s = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: RADIUS.lg, padding: 14, marginBottom: 12, ...shadow(2) },
  previewName: { fontWeight: "800", fontSize: 12, marginBottom: 2 },
  offerTitle: { fontFamily: FONT.headingMd, fontWeight: "800", fontSize: 17, color: C.ink },
  offerTitleLarge: { fontSize: 20 },
  offerMeta: { fontFamily: FONT.body, fontSize: 12.5, color: C.muted, fontWeight: "700", marginTop: 3 },
  watchBtn: { minHeight: 52, borderRadius: RADIUS.md, alignItems: "center", justifyContent: "center", marginTop: 12 },
  watchBtnText: { color: C.white, fontWeight: "800", fontSize: 16, fontFamily: FONT.headingMd },
  offerRow: { flexDirection: "row", gap: 10, marginTop: 8, alignItems: "center" },
  skipBtn: { minHeight: 48, justifyContent: "center", paddingHorizontal: 10 },
  skipBtnText: { fontWeight: "800", fontSize: 13, color: C.muted },
  settledRow: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.lg, paddingHorizontal: 14, paddingVertical: 10, marginBottom: 12 },
  settledText: { flex: 1, fontFamily: FONT.body, fontSize: 13, color: C.muted, fontWeight: "700" },
  reopenBtn: { minHeight: 44, borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, justifyContent: "center", backgroundColor: C.card },
  reopenText: { fontWeight: "800", fontSize: 12.5 },
  failedLine: { fontFamily: FONT.body, fontSize: 13.5, color: C.ink, fontWeight: "700", marginBottom: 8 },
  ghostBtn: { minHeight: 48, borderWidth: 1, borderRadius: RADIUS.md, backgroundColor: C.card, alignItems: "center", justifyContent: "center", paddingHorizontal: 14, marginTop: 8, alignSelf: "flex-start" },
  ghostBtnText: { fontWeight: "800", fontSize: 13 },
  playerHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 8, flexWrap: "wrap" },
  skipPersistent: { minHeight: 48, justifyContent: "center", borderWidth: 1, borderColor: C.border, borderRadius: 999, backgroundColor: C.card, paddingHorizontal: 14 },
  skipPersistentText: { fontWeight: "800", fontSize: 13.5 },
  rmChip: { fontSize: 11.5, fontWeight: "800", color: C.muted, borderWidth: 1, borderColor: C.border, backgroundColor: C.card, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, overflow: "hidden" },
  sceneStrip: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 8 },
  sceneStripBtn: { minHeight: 44, justifyContent: "center", borderWidth: 1, borderColor: C.border, borderRadius: 999, backgroundColor: C.card, paddingHorizontal: 12 },
  sceneStripBtnText: { fontWeight: "800", fontSize: 12, color: C.muted },
  completedHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  completedEmoji: { fontSize: 26 },
  completedLine: { flex: 1, fontFamily: FONT.headingMd, fontWeight: "800", fontSize: 16, color: C.ink },
  keyIdeasWrap: { marginTop: 10 },
  keyIdeasHead: { fontSize: 11.5, fontWeight: "800", textTransform: "uppercase", letterSpacing: 0.6, marginBottom: 4 },
  keyIdeaLine: { fontFamily: FONT.body, fontSize: 13.5, color: C.ink, fontWeight: "700", lineHeight: 20 },

  stage: { borderRadius: 14, overflow: "hidden", width: "100%" },
  sceneWrap: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 18, paddingBottom: "18%", gap: 10 },
  sceneEmoji: { fontSize: 52 },
  sceneCenter: { alignItems: "center", gap: 8 },
  sceneCaption: { color: EXPLAINER.accentText, fontSize: 15, fontWeight: "700", textAlign: "center" },
  goalCard: { borderWidth: 2, borderRadius: 14, paddingHorizontal: 16, paddingVertical: 10, backgroundColor: "rgba(255,255,255,0.05)" },
  goalCardText: { color: EXPLAINER.accentText, fontSize: 16, fontWeight: "800", textAlign: "center" },
  goalCardTextLarge: { fontSize: 19 },
  chipsWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8, justifyContent: "center" },
  sceneChip: { borderWidth: 1, borderColor: EXPLAINER.controlOutline, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: "rgba(255,255,255,0.05)" },
  sceneChipText: { color: EXPLAINER.accentText, fontSize: 13.5, fontWeight: "800" },
  keywordChip: { backgroundColor: colorWithAlpha(C.primaryTint, 0.18), borderWidth: 1, borderColor: colorWithAlpha(C.primaryTint, 0.45), borderRadius: 999, paddingHorizontal: 12, paddingVertical: 4 },
  keywordChipText: { color: EXPLAINER.accentText, fontSize: 12.5, fontWeight: "800" },
  barsWrap: { width: "100%", maxWidth: 420, gap: 10 },
  barRow: { gap: 4 },
  barLabel: { color: EXPLAINER.textMuted, fontSize: 12, fontWeight: "800" },
  barTrack: { flexDirection: "row", gap: 2 },
  barPiece: { flex: 1, height: 28 },
  barPieceFirst: { borderTopLeftRadius: 5, borderBottomLeftRadius: 5 },
  barPieceLast: { borderTopRightRadius: 5, borderBottomRightRadius: 5 },
  sentenceWrap: { textAlign: "center", maxWidth: 460 },
  sentenceWord: { color: EXPLAINER.accentText, fontSize: 18, fontWeight: "700" },
  sentenceWordLarge: { fontSize: 22 },
  compareWrap: { width: "100%", alignItems: "center", gap: 8 },
  compareRow: { flexDirection: "row", gap: 10, width: "100%", maxWidth: 440, justifyContent: "center" },
  compareBox: { flex: 1, borderWidth: 1, borderColor: "rgba(255,255,255,0.15)", borderRadius: 12, paddingHorizontal: 12, paddingVertical: 12, backgroundColor: "rgba(255,255,255,0.05)" },
  compareText: { color: EXPLAINER.accentText, fontSize: 15, fontWeight: "700", textAlign: "center" },
  compareVerdict: { color: EXPLAINER.accentText, fontSize: 13.5, fontWeight: "800" },
  codeWrap: { width: "100%", maxWidth: 380, gap: 6 },
  codeBlock: { minHeight: 44, borderWidth: 1, borderColor: EXPLAINER.controlOutline, borderRadius: 10, justifyContent: "center", paddingHorizontal: 12, backgroundColor: "rgba(255,255,255,0.05)" },
  codeRun: { borderRadius: 10, backgroundColor: "rgba(0,0,0,0.4)", paddingHorizontal: 12, paddingVertical: 8 },
  codeText: { color: EXPLAINER.accentText, fontSize: 13, fontWeight: "700" },
  keyIdeasScene: { width: "100%", maxWidth: 440, gap: 8 },
  keyIdeaCard: { borderWidth: 1, borderColor: EXPLAINER.controlOutline, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 9, backgroundColor: "rgba(255,255,255,0.05)" },
  keyIdeaCardText: { color: EXPLAINER.accentText, fontSize: 14.5, fontWeight: "700" },
  plainNarration: { color: EXPLAINER.accentText, fontSize: 17, fontWeight: "700", textAlign: "center", maxWidth: 460 },
  plainNarrationLarge: { fontSize: 21 },

  pausedOverlay: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(0,0,0,0.25)" },
  pausedText: { color: C.white, fontWeight: "800", fontSize: 14, backgroundColor: "rgba(10,8,20,0.75)", borderRadius: 999, paddingHorizontal: 16, paddingVertical: 8, overflow: "hidden" },
  captionWrap: { position: "absolute", left: 0, right: 0, bottom: "6%", alignItems: "center", paddingHorizontal: 12 },
  captionScrim: { borderRadius: 6, paddingHorizontal: 10, paddingVertical: 5, maxWidth: "92%" },
  // Captions never render below the 15px floor (board 2g); large text steps up.
  captionText: { color: C.white, fontSize: 16, fontWeight: "700", textAlign: "center", lineHeight: 21 },
  captionTextLarge: { fontSize: 19, lineHeight: 25 },

  controlsRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 10 },
  playBtn: { width: 48, height: 48, borderRadius: 999, alignItems: "center", justifyContent: "center" },
  playBtnText: { color: C.white, fontWeight: "800", fontSize: 16 },
  roundBtn: { width: 44, height: 44, borderRadius: 999, borderWidth: 1, borderColor: C.border, backgroundColor: C.card, alignItems: "center", justifyContent: "center" },
  roundBtnText: { fontWeight: "800", fontSize: 12 },
  seekTrackWrap: { flex: 1, minWidth: 70, height: 44, justifyContent: "center" },
  seekTrack: { height: 6, borderRadius: 999, backgroundColor: C.border, overflow: "hidden" },
  seekFill: { height: 6, borderRadius: 999 },
  metaRow: { flexDirection: "row", justifyContent: "space-between", marginTop: 6, paddingHorizontal: 2 },
  metaScene: { fontSize: 12, fontWeight: "800", color: C.muted },
  metaRemaining: { fontSize: 11.5, fontWeight: "700", color: C.muted },
  transcriptToggle: { minHeight: 44, justifyContent: "center", alignSelf: "flex-start", paddingHorizontal: 4, marginTop: 2 },
  transcriptToggleText: { fontWeight: "800", fontSize: 13 },
  transcriptList: { marginTop: 6, gap: 6, maxHeight: 280 },
  transcriptBlock: { backgroundColor: C.card, borderWidth: 1, borderColor: C.borderSoft, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8 },
  transcriptLabel: { fontSize: 12, fontWeight: "800", marginBottom: 2 },
  transcriptText: { fontFamily: FONT.body, fontSize: 13, color: C.ink, fontWeight: "600", lineHeight: 19 },
});
