/**
 * Native encoded-video player for lesson explainers and expanded overviews
 * (AG2 / EX6; ADR 0017 invariants).
 *
 * Uses `expo-video` (`useVideoPlayer` + `VideoView`) with custom AIVO-owned
 * accessible chrome:
 *   - 48 dp touch targets on every control;
 *   - `ScanTarget` on every control for single-switch scanning;
 *   - platform-adjustable seek bar (iOS Switch Control / Android Switch Access, ±5 s);
 *   - WebVTT captions fetched from the server's captions rendition and ON by default;
 *   - zero autoplay audio (audio starts only on an explicit learner tap);
 *   - fail-closed fallback: any `expo-video` status `"error"` immediately hands off
 *     to `onError()` so the caller drops back to the storyboard / sections view.
 */
import * as React from "react";
import { Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { VideoView, useVideoPlayer } from "expo-video";
import { remainingSeconds, wrapCaption } from "@aivo/lesson-media";
import { authHeaders } from "@/lib/api/wire/base";
import { C, EXPLAINER, FONT } from "@mobile/theme";
import { useTranslations } from "@mobile/i18n";
import { ScanTarget } from "@mobile/components/SwitchScan";
import { parseWebVtt, vttCueAt, type WebVttCue } from "@mobile/lib/webvtt";
import { Text } from "./ApprovedType";
import { DirArrow } from "./DirArrow";

const SPEEDS = [0.75, 1, 1.25, 1.5] as const;

export interface ExplainerVideoChapter {
  id: string;
  label: string;
  startMs: number;
}

export interface ExplainerVideoTranscriptBlock {
  sceneId: string;
  label: string;
  startMs: number;
  text: string;
}

export interface ExplainerVideoPlayerNativeProps {
  videoUrl: string;
  captionsUrl: string | null;
  durationMs: number;
  accentColor: string;
  accentTint: string;
  accentBorder: string;
  a11yPlayerLabel: string;
  largeText: boolean;
  reducedMotion: boolean;
  tablet?: boolean;
  /**
   * True ONLY when mounted directly in response to an explicit learner Watch tap
   * (quick explainer `view === "playing"`). Expanded overview opens paused
   * (`autoStart={false}`) so audio never autoplays.
   */
  autoStart: boolean;
  /** Initial playhead in ms (used when preserving position across network changes). */
  initialPlayheadMs?: number;
  /** Notifies the parent whenever play/pause state or playhead changes. */
  onPlaybackStateChange?: (playing: boolean, playheadMs: number) => void;
  fallbackCues?: readonly WebVttCue[];
  chapters?: readonly ExplainerVideoChapter[];
  /** Controlled jump request (e.g., tapping a chapter chip in ExpandedExplanationNative). */
  seekRequest?: { ms: number; seq: number } | null;
  onSkip?: (fromState: "playing" | "paused", positionBucket: number) => void;
  onComplete?: (stats: { watchedPct: number; speedUsed: number; captionsOn: boolean }) => void;
  onEvent?: (eventType: string, payload: Record<string, unknown>) => void;
  onError: () => void;
  transcript?: readonly ExplainerVideoTranscriptBlock[];
  testID?: string;
}

function fmtClock(ms: number): string {
  const sec = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
}

function activeChapterAt(
  chapters: readonly ExplainerVideoChapter[],
  playheadMs: number,
): { index: number; id: string; label: string } {
  if (chapters.length === 0) return { index: 0, id: "", label: "" };
  let idx = 0;
  for (let i = 0; i < chapters.length; i += 1) {
    if (playheadMs >= chapters[i].startMs) idx = i;
  }
  return { index: idx, id: chapters[idx].id, label: chapters[idx].label };
}

export function ExplainerVideoPlayerNative({
  videoUrl,
  captionsUrl,
  durationMs,
  accentColor,
  accentTint,
  accentBorder,
  a11yPlayerLabel,
  largeText,
  reducedMotion,
  tablet,
  autoStart,
  initialPlayheadMs = 0,
  onPlaybackStateChange,
  fallbackCues = [],
  chapters = [],
  seekRequest,
  onSkip,
  onComplete,
  onEvent,
  onError,
  transcript = [],
  testID = "explainer-encoded-video",
}: ExplainerVideoPlayerNativeProps) {
  const t = useTranslations("learner.lesson.explainer");
  const { width } = useWindowDimensions();

  const safeDurationMs = Math.max(1000, durationMs);
  const maxInitialMs = safeDurationMs > 1000 ? safeDurationMs - 1000 : 0;
  const clampedInitialMs = Math.max(0, Math.min(maxInitialMs, initialPlayheadMs));
  // Learner playback intent is updated ONLY by explicit learner actions (or
  // completion), never overwritten by native buffering pauses.
  const [desiredPlaying, setDesiredPlaying] = React.useState(autoStart);
  const [buffering, setBuffering] = React.useState(false);
  const [firstFrameRendered, setFirstFrameRendered] = React.useState(false);
  const [playheadMs, setPlayheadMs] = React.useState(clampedInitialMs);
  const [totalMs, setTotalMs] = React.useState(safeDurationMs);
  const [speed, setSpeed] = React.useState<number>(1);
  const [captionsOn, setCaptionsOn] = React.useState(true);
  const [vttCues, setVttCues] = React.useState<WebVttCue[] | null>(null);
  const [transcriptOpen, setTranscriptOpen] = React.useState(false);
  const [done, setDone] = React.useState(false);

  const desiredPlayingRef = React.useRef(desiredPlaying);
  desiredPlayingRef.current = desiredPlaying;
  const playheadMsRef = React.useRef(playheadMs);
  playheadMsRef.current = playheadMs;
  const totalMsRef = React.useRef(totalMs);
  totalMsRef.current = totalMs;
  const speedRef = React.useRef(speed);
  speedRef.current = speed;
  const captionsOnRef = React.useRef(captionsOn);
  captionsOnRef.current = captionsOn;
  const doneRef = React.useRef(false);
  const erroredRef = React.useRef(false);
  const onErrorRef = React.useRef(onError);
  onErrorRef.current = onError;
  const onCompleteRef = React.useRef(onComplete);
  onCompleteRef.current = onComplete;
  const onPlaybackStateChangeRef = React.useRef(onPlaybackStateChange);
  onPlaybackStateChangeRef.current = onPlaybackStateChange;

  React.useEffect(() => {
    setTotalMs(Math.max(1000, durationMs));
  }, [durationMs]);

  React.useEffect(() => {
    setFirstFrameRendered(false);
  }, [videoUrl]);

  const source = React.useMemo(() => {
    const rawHeaders = authHeaders() as Record<string, string | undefined>;
    const headers: Record<string, string> = {};
    for (const [k, v] of Object.entries(rawHeaders)) {
      if (typeof v === "string" && v.length > 0) headers[k] = v;
    }
    return Object.keys(headers).length > 0 ? { uri: videoUrl, headers } : { uri: videoUrl };
  }, [videoUrl]);

  const player = useVideoPlayer(source, (instance) => {
    instance.loop = false;
    instance.timeUpdateEventInterval = 0.25;
    instance.playbackRate = 1;
    if (clampedInitialMs > 0) {
      instance.currentTime = clampedInitialMs / 1000;
    }
    if (autoStart) {
      instance.play();
    }
  });

  // Pause cleanly on unmount so narration/video audio never leaks after navigation.
  React.useEffect(() => {
    return () => {
      try {
        player.pause();
      } catch {
        // Native player may already be released on unmount.
      }
    };
  }, [player]);

  // Subscribe to native player status, time, playback state, and completion events.
  React.useEffect(() => {
    if (player.status === "error" && !erroredRef.current) {
      erroredRef.current = true;
      onErrorRef.current();
    }
    const subs = [
      player.addListener("timeUpdate", ({ currentTime }) => {
        if (typeof currentTime === "number" && Number.isFinite(currentTime)) {
          const nextMs = Math.max(0, Math.round(currentTime * 1000));
          playheadMsRef.current = nextMs;
          setPlayheadMs(nextMs);
          onPlaybackStateChangeRef.current?.(desiredPlayingRef.current, nextMs);
        }
        if (typeof player.duration === "number" && Number.isFinite(player.duration) && player.duration > 0) {
          setTotalMs(Math.round(player.duration * 1000));
        }
      }),
      player.addListener("playingChange", ({ isPlaying }) => {
        const nativePlaying = Boolean(isPlaying);
        if (nativePlaying) {
          setBuffering(false);
        } else if (desiredPlayingRef.current && !doneRef.current) {
          // Transient native stall/buffering while the learner wants playback:
          // surface buffering state without overwriting learner play intent.
          setBuffering(true);
        }
      }),
      player.addListener("statusChange", ({ status }) => {
        if (status === "error" && !erroredRef.current) {
          erroredRef.current = true;
          onErrorRef.current();
        } else if (status === "loading" && desiredPlayingRef.current && !doneRef.current) {
          setBuffering(true);
        } else if (status === "readyToPlay") {
          setBuffering(false);
        }
      }),
      player.addListener("playToEnd", () => {
        if (doneRef.current) return;
        doneRef.current = true;
        desiredPlayingRef.current = false;
        setDone(true);
        setDesiredPlaying(false);
        setBuffering(false);
        const endMs = Math.max(playheadMsRef.current, totalMsRef.current);
        playheadMsRef.current = endMs;
        setPlayheadMs(endMs);
        onPlaybackStateChangeRef.current?.(false, endMs);
        onCompleteRef.current?.({
          watchedPct: 100,
          speedUsed: speedRef.current,
          captionsOn: captionsOnRef.current,
        });
      }),
    ];
    return () => {
      for (const sub of subs) sub.remove();
    };
  }, [player]);

  // Fetch the server's WebVTT captions track (default ON).
  React.useEffect(() => {
    if (!captionsUrl) {
      setVttCues(null);
      return;
    }
    const controller = new AbortController();
    const rawHeaders = authHeaders() as Record<string, string | undefined>;
    const headers: Record<string, string> = { accept: "text/vtt, text/plain" };
    for (const [k, v] of Object.entries(rawHeaders)) {
      if (typeof v === "string" && v.length > 0) headers[k] = v;
    }
    void fetch(captionsUrl, { headers, signal: controller.signal })
      .then((res) => (res.ok ? res.text() : null))
      .then((text) => {
        if (controller.signal.aborted || !text) return;
        const parsed = parseWebVtt(text);
        if (parsed.length > 0) setVttCues(parsed);
      })
      .catch(() => {
        // Keep fallbackCues silently if WebVTT cannot load; video playback continues.
      });
    return () => controller.abort();
  }, [captionsUrl]);

  const seekTo = React.useCallback(
    (ms: number, kind?: "replay10") => {
      const clamped = Math.max(0, Math.min(totalMsRef.current, ms));
      try {
        player.currentTime = clamped / 1000;
      } catch {
        // Ignore if native player is releasing.
      }
      playheadMsRef.current = clamped;
      setPlayheadMs(clamped);
      onPlaybackStateChangeRef.current?.(desiredPlayingRef.current, clamped);
      if (clamped < totalMsRef.current && doneRef.current) {
        doneRef.current = false;
        setDone(false);
      }
      if (kind === "replay10") onEvent?.("explainer_replayed", { kind: "10s" });
    },
    [onEvent, player],
  );

  // External seek trigger (e.g. tapping a section chip in ExpandedExplanationNative).
  React.useEffect(() => {
    if (!seekRequest) return;
    seekTo(seekRequest.ms);
  }, [seekRequest, seekTo]);

  const togglePlay = React.useCallback(() => {
    setDesiredPlaying((was) => {
      const next = !was;
      let nextMs = playheadMsRef.current;
      try {
        if (next) {
          if (doneRef.current) {
            player.currentTime = 0;
            doneRef.current = false;
            setDone(false);
            playheadMsRef.current = 0;
            setPlayheadMs(0);
            nextMs = 0;
          }
          player.play();
        } else {
          player.pause();
          setBuffering(false);
        }
      } catch {
        // Ignore if player is releasing.
      }
      desiredPlayingRef.current = next;
      onPlaybackStateChangeRef.current?.(next, nextMs);
      onEvent?.(next ? "explainer_played" : "explainer_paused", {
        positionBucket: Math.floor(nextMs / 5000) * 5,
      });
      return next;
    });
  }, [onEvent, player]);

  const cycleSpeed = React.useCallback(() => {
    setSpeed((current) => {
      const next = SPEEDS[(SPEEDS.indexOf(current as (typeof SPEEDS)[number]) + 1) % SPEEDS.length];
      try {
        player.playbackRate = next;
      } catch {
        // Ignore if player is releasing.
      }
      onEvent?.("explainer_speed_changed", { speed: next });
      return next;
    });
  }, [onEvent, player]);

  const toggleCaptions = React.useCallback(() => {
    setCaptionsOn((on) => {
      onEvent?.("explainer_caption_toggled", { on: !on, sizePct: largeText ? 125 : 100 });
      return !on;
    });
  }, [largeText, onEvent]);

  const skipNow = React.useCallback(() => {
    if (!onSkip) return;
    try {
      player.pause();
    } catch {
      // Ignore if player is releasing.
    }
    onSkip(desiredPlayingRef.current && !done ? "playing" : "paused", Math.floor(playheadMsRef.current / 5000) * 5);
  }, [done, onSkip, player]);

  const activeCues = vttCues ?? fallbackCues;
  const activeCue = vttCueAt(activeCues, playheadMs);
  const captionLines = captionsOn && activeCue ? wrapCaption(activeCue.text, largeText ? 26 : 30, 2) : [];
  const chapter = activeChapterAt(chapters, playheadMs);
  const remaining = remainingSeconds(totalMs, playheadMs);
  const stageWidth = Math.min(width - 56, tablet ? 560 : 480);
  const stageHeight = Math.round((stageWidth * 9) / 16);
  const progressPct = totalMs > 0 ? Math.min(100, (playheadMs / totalMs) * 100) : 0;

  return (
    <View testID={testID} accessibilityLabel={a11yPlayerLabel}>
      {onSkip || reducedMotion ? (
        <View style={s.playerHead}>
          {onSkip ? (
            <ScanTarget onActivate={skipNow} label={t("skipToLesson")}>
              <Pressable
                accessibilityRole="button"
                onPress={skipNow}
                testID="explainer-skip-persistent"
                style={s.skipPersistent}
              >
                <Text style={[s.skipPersistentText, { color: accentColor }]}>
                  {t("skipToLesson")} <DirArrow dir="forward" />
                </Text>
              </Pressable>
            </ScanTarget>
          ) : null}
          {reducedMotion ? (
            <Text style={s.rmChip} testID="explainer-reduced-motion-chip">
              {t("reducedMotionOn")}
            </Text>
          ) : null}
        </View>
      ) : null}

      {/* ---- 16:9 native video stage with WebVTT caption overlay ---- */}
      <View style={[s.stage, { height: stageHeight, backgroundColor: EXPLAINER.fieldTo }]}>
        <View
          testID={firstFrameRendered ? "explainer-video-first-frame" : undefined}
          collapsable={false}
          style={StyleSheet.absoluteFill}
        >
          <VideoView
            testID="explainer-native-video-view"
            player={player}
            nativeControls={false}
            contentFit="contain"
            allowsPictureInPicture={false}
            onFirstFrameRender={() => {
              setFirstFrameRendered(true);
              setBuffering(false);
            }}
            style={StyleSheet.absoluteFill}
          />
        </View>
        {!desiredPlaying && !done ? (
          <View style={s.pausedOverlay} pointerEvents="none">
            <Text style={s.pausedText}>{t("pausedLine")}</Text>
          </View>
        ) : buffering && !done ? (
          <View style={s.pausedOverlay} pointerEvents="none" testID="explainer-video-buffering" />
        ) : null}
        {captionLines.length > 0 ? (
          <View style={s.captionWrap} pointerEvents="none" testID="explainer-video-captions">
            <View style={[s.captionScrim, { backgroundColor: EXPLAINER.captionScrim }]}>
              {captionLines.map((line, i) => (
                <Text key={i} style={[s.captionText, largeText && s.captionTextLarge]}>
                  {line}
                </Text>
              ))}
            </View>
          </View>
        ) : null}
      </View>

      {/* ---- 48 dp accessible controls: play · -10s · ±5s adjustable seek · CC · speed ---- */}
      <View style={s.controlsRow}>
        <ScanTarget onActivate={togglePlay} label={desiredPlaying ? t("pause") : t("play")} radius={999}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={desiredPlaying ? t("pause") : t("play")}
            accessibilityState={{ selected: desiredPlaying }}
            onPress={togglePlay}
            testID="explainer-video-play-toggle"
            style={[s.playBtn, { backgroundColor: accentColor }]}
          >
            <Text style={s.playBtnText}>{desiredPlaying ? "❚❚" : "▶"}</Text>
          </Pressable>
        </ScanTarget>
        <ScanTarget onActivate={() => seekTo(playheadMsRef.current - 10_000, "replay10")} label={t("replay10")} radius={999}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("replay10")}
            onPress={() => seekTo(playheadMsRef.current - 10_000, "replay10")}
            testID="explainer-video-replay10"
            style={s.roundBtn}
          >
            <Text style={[s.roundBtnText, { color: accentColor }]}>↺10</Text>
          </Pressable>
        </ScanTarget>
        <View
          testID="explainer-video-seek"
          style={s.seekTrackWrap}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={t("a11ySeek", {
            position: fmtClock(playheadMs),
            duration: fmtClock(totalMs),
            current: chapter.index + 1,
            label: chapter.label || a11yPlayerLabel,
          })}
          accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
          onAccessibilityAction={(e) => {
            if (e.nativeEvent.actionName === "increment") seekTo(playheadMsRef.current + 5_000);
            else if (e.nativeEvent.actionName === "decrement") seekTo(playheadMsRef.current - 5_000);
          }}
        >
          <View style={s.seekTrack}>
            <View style={[s.seekFill, { width: `${Math.max(2, progressPct)}%`, backgroundColor: accentColor }]} />
          </View>
        </View>
        <ScanTarget onActivate={toggleCaptions} label={t("captions")} radius={999}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("captions")}
            accessibilityState={{ selected: captionsOn }}
            onPress={toggleCaptions}
            testID="explainer-video-captions-toggle"
            style={[s.roundBtn, captionsOn && { backgroundColor: accentTint, borderColor: accentBorder }]}
          >
            <Text style={[s.roundBtnText, { color: accentColor }]}>CC</Text>
          </Pressable>
        </ScanTarget>
        <ScanTarget onActivate={cycleSpeed} label={t("speed")} radius={999}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("speed")}
            onPress={cycleSpeed}
            testID="explainer-video-speed"
            style={s.roundBtn}
          >
            <Text style={[s.roundBtnText, { color: accentColor }]}>{speed}×</Text>
          </Pressable>
        </ScanTarget>
      </View>

      <View style={s.metaRow}>
        {chapters.length > 0 ? (
          <Text style={s.metaScene} accessibilityLiveRegion="polite">
            {t("sceneOf", { current: chapter.index + 1, total: chapters.length, label: chapter.label })}
          </Text>
        ) : (
          <Text style={s.metaScene}>{captionsOn ? t("captionsOnChip") : t("captionsOffChip")}</Text>
        )}
        <Text style={s.metaRemaining}>{t("remaining", { seconds: remaining })}</Text>
      </View>

      {chapters.length > 0 && onSkip ? (
        <View style={s.sceneStrip} accessibilityLabel={t("sceneStrip")}>
          {chapters.map((entry, i) => {
            const active = i === chapter.index;
            return (
              <ScanTarget key={entry.id} onActivate={() => seekTo(entry.startMs)} label={t("sceneNumber", { n: i + 1 })}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => seekTo(entry.startMs)}
                  testID={`explainer-scene-chip-${i + 1}`}
                  style={[s.sceneStripBtn, active && { borderColor: accentColor, backgroundColor: accentTint }]}
                >
                  <Text style={[s.sceneStripBtnText, active && { color: accentColor }]}>
                    {t("sceneNumber", { n: i + 1 })} · {entry.label}
                  </Text>
                </Pressable>
              </ScanTarget>
            );
          })}
        </View>
      ) : null}

      {transcript.length > 0 ? (
        <>
          <ScanTarget onActivate={() => setTranscriptOpen((o) => !o)} label={t("transcript")}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: transcriptOpen }}
              onPress={() => {
                setTranscriptOpen((open) => {
                  if (!open) onEvent?.("explainer_transcript_opened", { context: "during" });
                  return !open;
                });
              }}
              style={s.transcriptToggle}
            >
              <Text style={[s.transcriptToggleText, { color: accentColor }]}>{t("transcript")}</Text>
            </Pressable>
          </ScanTarget>
          {transcriptOpen ? (
            <View style={s.transcriptList}>
              {transcript.map((block) => {
                const active = block.sceneId === chapter.id;
                return (
                  <View
                    key={block.sceneId}
                    testID={active ? "explainer-transcript-active" : "explainer-transcript-line"}
                    style={[s.transcriptBlock, active && { borderLeftColor: accentColor, borderLeftWidth: 3 }]}
                    accessible
                    accessibilityLabel={`${block.label}. ${block.text}`}
                    accessibilityState={{ selected: active }}
                  >
                    <Text style={[s.transcriptLabel, { color: accentColor }]}>
                      {fmtClock(block.startMs)} · {block.label}
                    </Text>
                    <Text style={s.transcriptText}>{block.text}</Text>
                  </View>
                );
              })}
            </View>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  playerHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 8,
    flexWrap: "wrap",
  },
  skipPersistent: {
    minHeight: 48,
    justifyContent: "center",
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 999,
    backgroundColor: C.card,
    paddingHorizontal: 14,
  },
  skipPersistentText: { fontWeight: "800", fontSize: 13.5 },
  rmChip: {
    fontSize: 11.5,
    fontWeight: "800",
    color: C.muted,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.card,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    overflow: "hidden",
  },
  stage: { borderRadius: 14, overflow: "hidden", width: "100%" },
  pausedOverlay: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.25)",
  },
  pausedText: {
    color: C.white,
    fontWeight: "800",
    fontSize: 14,
    backgroundColor: "rgba(10,8,20,0.75)",
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 8,
    overflow: "hidden",
  },
  captionWrap: { position: "absolute", left: 0, right: 0, bottom: "6%", alignItems: "center", paddingHorizontal: 12 },
  captionScrim: { borderRadius: 6, paddingHorizontal: 10, paddingVertical: 5, maxWidth: "92%" },
  captionText: { color: C.white, fontSize: 16, fontWeight: "700", textAlign: "center", lineHeight: 21 },
  captionTextLarge: { fontSize: 19, lineHeight: 25 },

  controlsRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 10 },
  playBtn: { width: 48, height: 48, borderRadius: 999, alignItems: "center", justifyContent: "center" },
  playBtnText: { color: C.white, fontWeight: "800", fontSize: 16 },
  roundBtn: {
    width: 48,
    height: 48,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.card,
    alignItems: "center",
    justifyContent: "center",
  },
  roundBtnText: { fontWeight: "800", fontSize: 12 },
  seekTrackWrap: { flex: 1, minWidth: 64, height: 48, justifyContent: "center" },
  seekTrack: { height: 6, borderRadius: 999, backgroundColor: C.border, overflow: "hidden" },
  seekFill: { height: 6, borderRadius: 999 },
  metaRow: { flexDirection: "row", justifyContent: "space-between", marginTop: 6, paddingHorizontal: 2 },
  metaScene: { fontSize: 12, fontWeight: "800", color: C.muted },
  metaRemaining: { fontSize: 11.5, fontWeight: "700", color: C.muted },
  sceneStrip: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 8 },
  sceneStripBtn: {
    minHeight: 48,
    justifyContent: "center",
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 999,
    backgroundColor: C.card,
    paddingHorizontal: 12,
  },
  sceneStripBtnText: { fontWeight: "800", fontSize: 12, color: C.muted },
  transcriptToggle: { minHeight: 48, justifyContent: "center", alignSelf: "flex-start", paddingHorizontal: 4, marginTop: 2 },
  transcriptToggleText: { fontWeight: "800", fontSize: 13 },
  transcriptList: { marginTop: 6, gap: 6, maxHeight: 280 },
  transcriptBlock: {
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.borderSoft,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  transcriptLabel: { fontSize: 12, fontWeight: "800", marginBottom: 2 },
  transcriptText: { fontFamily: FONT.body, fontSize: 13, color: C.ink, fontWeight: "600", lineHeight: 19 },
});
