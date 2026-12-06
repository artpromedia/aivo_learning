import * as React from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { useNetworkState } from "expo-network";
import { Text } from "./ApprovedType";
import type { LessonSupportsWire } from "@aivo/lesson-shell/client";
import type { ExpandedExplainerDescriptor } from "@aivo/lesson-media";
import type { LessonSessionView, SupportsReconcileNotice } from "@/lib/lesson-shell/useLessonSession";
import {
  explainerMediaHref,
  getExpandedExplanation,
  requestExpandedExplanation,
  type ExplanationPurpose,
} from "@/lib/api/profile-visibility";
import { C, FONT, RADIUS } from "@mobile/theme";
import { useTranslations } from "@mobile/i18n";
import { ScanTarget } from "@mobile/components/SwitchScan";
import { buildTimedFallbackCues, pickCaptionsRendition, pickPlayableVideoRendition } from "@mobile/lib/webvtt";
import { ExplainerVideoPlayerNative } from "./ExplainerVideoPlayerNative";

/**
 * Native parity for the web RequiredSupportsStrip / AccessBarrierNotice /
 * ExpandedExplanation. Only the server's plan and descriptor are rendered;
 * required supports never fade, an unavailable one is an access fact with a
 * retry, and the longer explanation is optional and never a gate.
 */

const EXPANDED_POLL_MS = 4000;
const EXPANDED_MAX_POLLS = 30;

const NOTICE_KEY: Record<SupportsReconcileNotice, string> = {
  authority_withdrawn: "reconcile.authorityWithdrawn",
  temporarily_unavailable: "reconcile.temporarilyUnavailable",
  failed: "reconcile.failed",
};

export function RequiredSupportsStripNative({
  supports,
  stepId,
  onReport,
  onRetry,
  notice,
}: {
  supports: LessonSupportsWire | null;
  stepId: string | null;
  onReport: LessonSessionView["reportSupport"];
  onRetry: () => void | Promise<void>;
  notice?: SupportsReconcileNotice | null;
}) {
  const t = useTranslations("learner.lesson.requiredSupports");
  const [retrying, setRetrying] = React.useState(false);
  const shown = React.useMemo(
    () => (supports?.supports ?? []).filter((s) => s.level === "required" && s.taskValidity !== "not_applicable"),
    [supports],
  );
  React.useEffect(() => {
    if (!stepId) return;
    for (const s of shown) if (s.state === "available") onReport(s.key, "presented");
  }, [shown, stepId, onReport]);

  const noticeEl = notice ? (
    <View testID="supports-reconcile-notice" accessibilityRole="text" accessibilityLiveRegion="polite" style={st.notice}>
      <Text style={st.body}>{t(NOTICE_KEY[notice])}</Text>
    </View>
  ) : null;
  if (!supports || shown.length === 0) return noticeEl;
  const anyUnavailable = shown.some((s) => s.state === "unavailable");
  return (
    <View testID="required-supports" accessibilityLabel={t("label")} style={st.strip}>
      <Text style={st.title}>{t("title")}</Text>
      <View style={st.row}>
        {shown.map((s) => {
          const status =
            s.state === "unavailable" ? "unavailable" : s.route === "equivalent" || s.route === "adult_provided" ? "equivalent" : s.state === "available" ? "on" : "checking";
          return (
            <View key={s.key} testID={`required-support-${s.key}`} style={[st.chip, status === "unavailable" ? st.chipWarn : null]}>
              <Text style={st.chipText}>
                {status === "unavailable" ? "! " : "✓ "}
                {s.label} · {status === "equivalent" && s.equivalent ? s.equivalent : t(`status.${status}`)}
              </Text>
            </View>
          );
        })}
      </View>
      {noticeEl}
      {anyUnavailable && notice !== "authority_withdrawn" ? (
        <View style={{ gap: 4 }}>
          <Text style={st.body}>{t("unavailableHelp")}</Text>
          <Pressable
            testID="required-supports-retry"
            accessibilityRole="button"
            disabled={retrying}
            onPress={async () => {
              setRetrying(true);
              try {
                await onRetry();
              } finally {
                setRetrying(false);
              }
            }}
            style={st.link}
          >
            <Text style={st.linkText}>{retrying ? t("retrying") : t("retry")}</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

export function AccessBarrierNoticeNative({ supportKeys, supports }: { supportKeys: string[]; supports: LessonSupportsWire | null }) {
  const t = useTranslations("learner.lesson.requiredSupports");
  if (supportKeys.length === 0) return null;
  const labels = supportKeys.map((k) => supports?.supports.find((s) => s.key === k)?.label).filter((l): l is string => Boolean(l));
  return (
    <View testID="access-barrier-notice" accessibilityLiveRegion="polite" style={st.notice}>
      <Text style={st.body}>{labels.length > 0 ? t("barrierNamed", { supports: labels.join(", ") }) : t("barrier")}</Text>
    </View>
  );
}

/**
 * Optional longer explanation on native (AG2 / EX6): plays the server's ready
 * MP4 rendition via `expo-video` (WebVTT captions on by default, 48 dp ScanTarget
 * controls, ±5 s seek, zero autoplay audio) when online, and falls back seamlessly
 * to the sections and transcript whenever the rendition is absent, pending, failed,
 * or the device is offline.
 */
export function ExpandedExplanationNative({
  sessionId,
  purpose,
  focusStepId,
  largeText = false,
  reducedMotion = false,
  tablet = false,
}: {
  sessionId: string;
  purpose: ExplanationPurpose;
  focusStepId?: string;
  largeText?: boolean;
  reducedMotion?: boolean;
  tablet?: boolean;
}) {
  const t = useTranslations("learner.lesson.expanded");
  const { isConnected, isInternetReachable } = useNetworkState();
  const isOffline = isConnected === false || isInternetReachable === false;
  const [phase, setPhase] = React.useState<"offer" | "loading" | "open" | "error">("offer");
  const [desc, setDesc] = React.useState<ExpandedExplainerDescriptor | null>(null);
  const [sectionIdx, setSectionIdx] = React.useState(0);
  const [showTranscript, setShowTranscript] = React.useState(false);
  const [mediaFailed, setMediaFailed] = React.useState(false);
  const [seekRequest, setSeekRequest] = React.useState<{ ms: number; seq: number } | null>(null);
  const [pollTick, setPollTick] = React.useState(0);
  const polls = React.useRef(0);
  const mountedRef = React.useRef(true);
  const requestSeqRef = React.useRef(0);

  React.useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      requestSeqRef.current += 1;
    };
  }, []);

  // Reset local state and invalidate any in-flight request whenever the target
  // session, purpose, or focus step changes so stale responses never overwrite.
  React.useEffect(() => {
    requestSeqRef.current += 1;
    polls.current = 0;
    setPhase("offer");
    setDesc(null);
    setSectionIdx(0);
    setShowTranscript(false);
    setMediaFailed(false);
    setSeekRequest(null);
    setPollTick(0);
  }, [sessionId, purpose, focusStepId]);

  const open = async () => {
    const seq = ++requestSeqRef.current;
    setPhase("loading");
    setMediaFailed(false);
    polls.current = 0;
    setPollTick(0);
    try {
      const res = await requestExpandedExplanation(sessionId, { purpose, ...(focusStepId ? { focusStepId } : {}) });
      if (!mountedRef.current || requestSeqRef.current !== seq) return;
      if (res.status === "success" && res.data) {
        setDesc(res.data);
        setSectionIdx(0);
        setPhase("open");
      } else {
        setPhase("error");
      }
    } catch {
      if (!mountedRef.current || requestSeqRef.current !== seq) return;
      setPhase("error");
    }
  };

  React.useEffect(() => {
    const isFallback = desc?.playbackMode === "storyboard_client_tts" || Boolean(desc?.fallbackReason);
    if (phase !== "open" || !desc?.render?.pending || isFallback || isOffline || polls.current >= EXPANDED_MAX_POLLS) {
      return;
    }
    let cancelled = false;
    const pollSeq = requestSeqRef.current;
    const id = setTimeout(async () => {
      polls.current += 1;
      try {
        const res = await getExpandedExplanation(sessionId, { purpose, ...(focusStepId ? { focusStepId } : {}) });
        if (cancelled || !mountedRef.current || requestSeqRef.current !== pollSeq) return;
        if (res.status === "success" && res.data) {
          setDesc(res.data);
          return;
        }
      } catch {
        if (cancelled || !mountedRef.current || requestSeqRef.current !== pollSeq) return;
      }
      // Transient poll failure: schedule the next bounded retry instead of stalling.
      if (!cancelled && mountedRef.current && requestSeqRef.current === pollSeq && polls.current < EXPANDED_MAX_POLLS) {
        setPollTick((n) => n + 1);
      }
    }, EXPANDED_POLL_MS);
    return () => {
      cancelled = true;
      clearTimeout(id);
    };
  }, [phase, desc, isOffline, pollTick, sessionId, purpose, focusStepId]);

  if (phase === "offer" || phase === "loading") {
    return (
      <View testID="expanded-offer" style={{ marginTop: 10, gap: 4 }}>
        <Pressable accessibilityRole="button" onPress={open} disabled={phase === "loading"} style={st.offerBtn}>
          {phase === "loading" ? <ActivityIndicator color={C.primary} accessibilityLabel={t("loading")} /> : <Text style={st.linkText}>{t(`offer.${purpose}`)}</Text>}
        </Pressable>
        <Text style={st.meta}>{t("optional")}</Text>
      </View>
    );
  }
  if (phase === "error" || !desc) {
    return (
      <View testID="expanded-error" style={{ marginTop: 10, gap: 4 }}>
        <Text style={st.body}>{t("error")}</Text>
        <Pressable accessibilityRole="button" onPress={open} style={st.link}>
          <Text style={st.linkText}>{t("retry")}</Text>
        </Pressable>
      </View>
    );
  }
  if (desc.status !== "ready") {
    return (
      <Text testID="expanded-not-ready" style={[st.body, { marginTop: 10 }]}>
        {desc.status === "not_applicable" ? t("notApplicable") : t("unavailable")}
      </Text>
    );
  }
  const sections = desc.sections ?? [];
  const transcript = desc.transcript ?? [];
  const section = sections[sectionIdx] ?? null;
  const sectionText = section ? transcript.find((b) => b.startMs >= section.startMs && b.startMs < section.startMs + section.durationMs) : null;
  const render = desc.render;
  const forceStoryboard = desc.playbackMode === "storyboard_client_tts" || Boolean(desc.fallbackReason);
  const videoRendition =
    !isOffline && !mediaFailed && !forceStoryboard && render?.status === "ready"
      ? pickPlayableVideoRendition(desc.media)
      : null;
  const videoUrl = videoRendition ? explainerMediaHref(videoRendition.endpoint) : null;
  const captionsRendition = videoRendition ? pickCaptionsRendition(desc.media) : null;
  const captionsUrl = captionsRendition ? explainerMediaHref(captionsRendition.endpoint) : null;
  const durationSec = videoRendition?.durationMs ? videoRendition.durationMs / 1000 : desc.durationSec;
  const durationMs = videoRendition?.durationMs ?? (desc.durationSec ? desc.durationSec * 1000 : 180_000);
  // Short, timed fallback captions derived from the server transcript so captions
  // stay readable (≤2 lines) even when the WebVTT track is absent, slow, or fails.
  const fallbackCues = buildTimedFallbackCues(transcript, durationMs, largeText ? 48 : 56);

  return (
    <View testID="expanded-explanation" style={st.panel}>
      <Text accessibilityRole="header" style={st.title}>{t(`title.${desc.purpose}`)}</Text>
      <Text style={st.meta}>
        {durationSec ? t("duration", { minutes: Math.max(1, Math.round(durationSec / 60)) }) : ""}
        {durationSec && desc.language ? " · " : ""}
        {desc.language ? t("language", { language: desc.language.toUpperCase() }) : ""}
        {render?.narration === "synthetic_voice" ? ` · ${t("syntheticVoice")}` : ""}
      </Text>
      {videoUrl ? (
        <ExplainerVideoPlayerNative
          testID="expanded-video"
          videoUrl={videoUrl}
          captionsUrl={captionsUrl}
          durationMs={durationMs}
          accentColor={C.primary}
          accentTint={C.primaryWash}
          accentBorder={C.border}
          a11yPlayerLabel={t(`title.${desc.purpose}`)}
          largeText={largeText}
          reducedMotion={reducedMotion}
          tablet={tablet}
          autoStart={false}
          fallbackCues={fallbackCues}
          chapters={sections.map((s) => ({ id: s.id, label: s.title, startMs: s.startMs }))}
          seekRequest={seekRequest}
          onError={() => setMediaFailed(true)}
        />
      ) : (
        <Text testID="expanded-render-state" style={st.meta}>
          {render?.pending && !forceStoryboard
            ? t("render.pending")
            : mediaFailed || forceStoryboard || render?.status === "failed" || render?.status === "unavailable" || render?.status === "cancelled" || render?.status === "retired"
              ? t("render.failed")
              : t("render.textOnly")}
        </Text>
      )}
      {sections.length > 0 ? (
        <View accessibilityLabel={t("sections")} style={st.row}>
          {sections.map((s, i) => (
            <ScanTarget
              key={s.id}
              label={s.title}
              onActivate={() => {
                setSectionIdx(i);
                if (videoUrl) setSeekRequest((prev) => ({ ms: s.startMs, seq: (prev?.seq ?? 0) + 1 }));
              }}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: i === sectionIdx }}
                onPress={() => {
                  setSectionIdx(i);
                  if (videoUrl) setSeekRequest((prev) => ({ ms: s.startMs, seq: (prev?.seq ?? 0) + 1 }));
                }}
                style={[st.chip, i === sectionIdx ? st.chipOn : null, { minHeight: 48, justifyContent: "center" }]}
              >
                <Text style={st.chipText}>{s.title}</Text>
              </Pressable>
            </ScanTarget>
          ))}
        </View>
      ) : null}
      {!videoUrl && sectionText ? (
        <View testID="expanded-section-text" style={{ gap: 2 }}>
          <Text style={st.body}>{sectionText.text}</Text>
          {sectionText.description ? <Text style={st.meta}>{sectionText.description}</Text> : null}
        </View>
      ) : null}
      {(desc.keyIdeas ?? []).map((k) => (
        <Text key={k} style={st.body}>• {k}</Text>
      ))}
      {transcript.length > 0 ? (
        <>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: showTranscript }} onPress={() => setShowTranscript((v) => !v)} style={st.link}>
            <Text style={st.linkText}>{showTranscript ? t("hideTranscript") : t("showTranscript")}</Text>
          </Pressable>
          {showTranscript ? (
            <View testID="expanded-transcript" style={{ gap: 6 }}>
              {transcript.map((b) => (
                <Text key={b.sceneId} style={st.body}>
                  <Text style={{ fontWeight: "700" }}>{b.label}: </Text>
                  {b.text}
                </Text>
              ))}
            </View>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

const st = StyleSheet.create({
  strip: { borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, backgroundColor: C.card, padding: 12, marginBottom: 10, gap: 6 },
  panel: { borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, backgroundColor: C.card, padding: 12, marginTop: 10, gap: 8 },
  title: { fontFamily: FONT.headingMd, fontSize: 14, color: C.ink },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: { borderWidth: 1, borderColor: C.border, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
  chipWarn: { borderColor: C.stateRecoveryFg, backgroundColor: C.stateRecoveryBg },
  chipOn: { borderColor: C.primary, backgroundColor: C.primaryWash },
  chipText: { fontFamily: FONT.body, fontSize: 13, color: C.ink },
  body: { fontFamily: FONT.body, fontSize: 14, color: C.ink2 },
  meta: { fontFamily: FONT.body, fontSize: 12, color: C.muted },
  notice: { borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, padding: 10, marginBottom: 10 },
  link: { minHeight: 44, justifyContent: "center", alignSelf: "flex-start" },
  linkText: { fontFamily: FONT.body, fontWeight: "700", color: C.primary },
  offerBtn: { minHeight: 44, justifyContent: "center", alignSelf: "flex-start", borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, paddingHorizontal: 14 },
});
