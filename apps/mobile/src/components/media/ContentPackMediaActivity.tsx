/**
 * Native renderer for `@aivo/content-pack` `video` and `audio` activities (WS7 §3).
 *
 * Designed for the Learning Studio native host:
 *   - Resolves primary video/audio asset, captions tracks, transcript text, and
 *     WCAG alt / visual description.
 *   - Displays captions on by default (and locked on when
 *     `activity.adaptations?.forceSubtitles` is true).
 *   - Includes a toggleable, screen-reader-accessible transcript panel and
 *     honest fallback when native media playback is unavailable or offline.
 */
import * as React from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Text } from "../ApprovedType";
import { useTranslations } from "@mobile/i18n";
import { C, RADIUS } from "@mobile/theme";

/** Structural slice of `@aivo/content-pack` Asset (aivo-mobile has no direct package dep). */
export interface ContentPackMediaAsset {
  id: string;
  kind: "image" | "audio" | "video" | "inline_svg" | "captions";
  src: string;
  alt?: string;
  durationMs?: number;
  checksum?: string;
  lang?: string;
  label?: string;
  default?: boolean;
}

/** Structural slice of `@aivo/content-pack` Activity for video/audio rendering. */
export interface ContentPackMediaActivityItem {
  id: string;
  type: "video" | "audio" | string;
  title: string;
  prompt: string;
  stimulus?: string;
  assetRefs?: string[];
  adaptations?: {
    forceSubtitles?: boolean;
  };
}

type Asset = ContentPackMediaAsset;
type Activity = ContentPackMediaActivityItem;

export interface ResolvedNativeMediaAssets {
  primary: Asset | null;
  captions: Asset[];
  transcriptText: string;
  visualDescription: string | null;
}

export function resolveNativeMediaAssets(
  activity: Pick<Activity, "type" | "title" | "prompt" | "stimulus" | "assetRefs">,
  assets: readonly Asset[],
): ResolvedNativeMediaAssets {
  const refs = new Set(activity.assetRefs ?? []);
  const scoped = refs.size > 0 ? assets.filter((a) => refs.has(a.id)) : [...assets];
  const targetKind = activity.type === "video" ? "video" : "audio";
  const primary =
    scoped.find((a) => a.kind === targetKind) ??
    assets.find((a) => a.kind === targetKind) ??
    null;
  const captions = scoped.filter((a) => a.kind === "captions");
  const transcriptParts = [activity.stimulus?.trim(), activity.prompt?.trim()].filter(
    (s): s is string => Boolean(s),
  );
  return {
    primary,
    captions,
    transcriptText: transcriptParts.join("\n\n") || activity.title,
    visualDescription: primary?.alt?.trim() || null,
  };
}

export interface ContentPackMediaActivityNativeProps {
  activity: Activity;
  assets: readonly Asset[];
  locale?: string;
  captionsDefaultOn?: boolean;
  /** Optional native media surface renderer (e.g. expo-audio / native video player slot). */
  renderNativePlayer?: (args: {
    kind: "video" | "audio";
    asset: Asset;
    captions: Asset[];
    captionsEnabled: boolean;
    playing: boolean;
    onEnded: () => void;
    onError: (message: string) => void;
  }) => React.ReactNode;
  onComplete?: () => void;
  onEvent?: (event: string, detail?: Record<string, unknown>) => void;
}

export function ContentPackMediaActivity({
  activity,
  assets,
  locale = "en",
  captionsDefaultOn = true,
  renderNativePlayer,
  onComplete,
  onEvent,
}: ContentPackMediaActivityNativeProps) {
  const t = useTranslations("mobile.mediaActivity");
  const resolved = React.useMemo(
    () => resolveNativeMediaAssets(activity, assets),
    [activity, assets],
  );
  const forceSubtitles = Boolean(activity.adaptations?.forceSubtitles);
  const [captionsEnabled, setCaptionsEnabled] = React.useState(captionsDefaultOn || forceSubtitles);
  const [transcriptOpen, setTranscriptOpen] = React.useState(false);
  const [playing, setPlaying] = React.useState(false);
  const [mediaError, setMediaError] = React.useState<string | null>(null);
  const [completed, setCompleted] = React.useState(false);

  if (activity.type !== "video" && activity.type !== "audio") {
    return null;
  }

  const effectiveCaptionsOn = forceSubtitles || captionsEnabled;
  const captionLabel =
    resolved.captions[0]?.label ??
    `Captions (${(resolved.captions[0]?.lang ?? locale).toUpperCase()})`;

  const handleComplete = () => {
    setPlaying(false);
    setCompleted(true);
    onEvent?.("content_pack_media_completed", {
      activityId: activity.id,
      type: activity.type,
      captionsOn: effectiveCaptionsOn,
    });
    onComplete?.();
  };

  return (
    <View
      style={s.card}
      accessibilityRole="summary"
      accessibilityLabel={`${activity.title}. ${resolved.visualDescription ?? activity.prompt}`}
      testID="content-pack-media-activity-native"
    >
      <Text style={s.title} accessibilityRole="header">
        {activity.title}
      </Text>
      <Text style={s.prompt}>{activity.prompt}</Text>

      {resolved.primary && !mediaError ? (
        <View style={s.playerBox}>
          {renderNativePlayer ? (
            renderNativePlayer({
              kind: activity.type,
              asset: resolved.primary,
              captions: resolved.captions,
              captionsEnabled: effectiveCaptionsOn,
              playing,
              onEnded: handleComplete,
              onError: (msg) => {
                setPlaying(false);
                setMediaError(msg);
                onEvent?.("content_pack_media_error", { activityId: activity.id, type: activity.type });
              },
            })
          ) : (
            <View style={s.controlsRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  playing
                    ? activity.type === "video"
                      ? t("pauseVideoA11y")
                      : t("pauseAudioA11y")
                    : activity.type === "video"
                      ? t("playVideo")
                      : t("playAudio")
                }
                accessibilityState={{ selected: playing }}
                onPress={() => {
                  const next = !playing;
                  setPlaying(next);
                  onEvent?.(next ? "content_pack_media_played" : "content_pack_media_paused", {
                    activityId: activity.id,
                    type: activity.type,
                  });
                }}
                style={s.primaryBtn}
                testID="content-pack-media-play-toggle"
              >
                <Text style={s.primaryBtnText}>
                  {playing ? t("pause") : activity.type === "video" ? t("playVideo") : t("playAudio")}
                </Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t("markFinishedA11y")}
                onPress={handleComplete}
                style={s.secondaryBtn}
                testID="content-pack-media-finish"
              >
                <Text style={s.secondaryBtnText}>{completed ? t("finished") : t("done")}</Text>
              </Pressable>
            </View>
          )}

          {effectiveCaptionsOn && (
            <View
              style={s.captionsBar}
              accessibilityLiveRegion="polite"
              testID="content-pack-media-captions-native"
            >
              <Text style={s.captionsMeta}>{captionLabel}</Text>
              <Text style={s.captionsText}>{resolved.transcriptText}</Text>
            </View>
          )}
        </View>
      ) : (
        <View
          style={s.fallbackBox}
          accessibilityLiveRegion="polite"
          testID="content-pack-media-fallback-native"
        >
          <Text style={s.fallbackText}>
            {mediaError ?? t("unavailableFallback")}
          </Text>
        </View>
      )}

      {resolved.visualDescription ? (
        <Text style={s.altText} testID="content-pack-media-alt-native">
          {t("visualDescriptionLabel", { description: resolved.visualDescription })}
        </Text>
      ) : null}

      <View style={s.actionRow}>
        <Pressable
          disabled={forceSubtitles}
          accessibilityRole="button"
          accessibilityLabel={effectiveCaptionsOn ? t("turnCaptionsOffA11y") : t("turnCaptionsOnA11y")}
          accessibilityState={{ checked: effectiveCaptionsOn, disabled: forceSubtitles }}
          onPress={() => {
            if (forceSubtitles) return;
            setCaptionsEnabled((prev) => {
              const next = !prev;
              onEvent?.("content_pack_media_captions_toggled", {
                activityId: activity.id,
                enabled: next,
              });
              return next;
            });
          }}
          style={[s.secondaryBtn, forceSubtitles && s.disabledBtn]}
          testID="content-pack-media-captions-toggle"
        >
          <Text style={s.secondaryBtnText}>
            {forceSubtitles
              ? t("captionsAlwaysOn")
              : effectiveCaptionsOn
                ? t("captionsOn")
                : t("captionsOff")}
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={transcriptOpen ? t("hideTranscript") : t("showTranscript")}
          accessibilityState={{ expanded: transcriptOpen }}
          onPress={() => {
            setTranscriptOpen((prev) => {
              const next = !prev;
              onEvent?.("content_pack_media_transcript_toggled", {
                activityId: activity.id,
                open: next,
              });
              return next;
            });
          }}
          style={s.secondaryBtn}
          testID="content-pack-media-transcript-toggle"
        >
          <Text style={s.secondaryBtnText}>
            {transcriptOpen ? t("hideTranscript") : t("showTranscript")}
          </Text>
        </Pressable>
      </View>

      {transcriptOpen ? (
        <ScrollView
          style={s.transcriptBox}
          accessibilityLabel={t("transcriptA11y")}
          testID="content-pack-media-transcript-native"
        >
          <Text style={s.transcriptText}>{resolved.transcriptText}</Text>
        </ScrollView>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  card: {
    backgroundColor: C.white,
    borderRadius: RADIUS.lg,
    borderWidth: 1.5,
    borderColor: C.border,
    padding: 16,
    gap: 12,
  },
  title: {
    fontSize: 18,
    fontWeight: "700",
    color: C.ink,
  },
  prompt: {
    fontSize: 14,
    color: C.muted,
  },
  playerBox: {
    borderRadius: RADIUS.md,
    backgroundColor: C.slateSurface,
    padding: 12,
    gap: 10,
  },
  controlsRow: {
    flexDirection: "row",
    gap: 10,
    alignItems: "center",
  },
  actionRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  primaryBtn: {
    backgroundColor: C.primaryDeeper,
    borderRadius: RADIUS.md,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  primaryBtnText: {
    color: C.white,
    fontSize: 14,
    fontWeight: "700",
  },
  secondaryBtn: {
    backgroundColor: C.white,
    borderWidth: 1.5,
    borderColor: C.slateBorderStrong,
    borderRadius: RADIUS.md,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  secondaryBtnText: {
    color: C.slateInk,
    fontSize: 13,
    fontWeight: "600",
  },
  disabledBtn: {
    opacity: 0.6,
  },
  captionsBar: {
    backgroundColor: C.slateInk,
    borderRadius: RADIUS.sm,
    padding: 10,
    gap: 4,
  },
  captionsMeta: {
    color: C.onDarkTextSoft,
    fontSize: 11,
    fontWeight: "700",
  },
  captionsText: {
    color: C.onDarkText,
    fontSize: 14,
    lineHeight: 20,
  },
  fallbackBox: {
    backgroundColor: C.stateDegradedBg,
    borderRadius: RADIUS.md,
    padding: 12,
  },
  fallbackText: {
    color: C.stateDegradedFg,
    fontSize: 13,
    fontWeight: "600",
  },
  altText: {
    fontSize: 12,
    color: C.slateInkMid,
  },
  transcriptBox: {
    maxHeight: 180,
    borderRadius: RADIUS.md,
    backgroundColor: C.slateSurface,
    borderWidth: 1,
    borderColor: C.slateBorder,
    padding: 12,
  },
  transcriptText: {
    fontSize: 14,
    lineHeight: 21,
    color: C.slateInkDeep,
  },
});

export default ContentPackMediaActivity;
