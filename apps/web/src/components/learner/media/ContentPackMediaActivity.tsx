"use client";

/**
 * Content-pack `video` and `audio` activity renderer (WS7 §3).
 *
 * Renders `@aivo/content-pack` activities of type `"video"` or `"audio"` inside
 * the Learning Studio host with:
 *   - Mandatory WebVTT captions track (`<track kind="captions">`) — uses the
 *     pack's `captions` asset(s) when attached, or synthesizes an accessible
 *     inline WebVTT fallback from `activity.stimulus ?? activity.prompt` so
 *     captions are never absent.
 *   - Toggleable, screen-reader-friendly transcript panel (`role="region"`).
 *   - WCAG 1.1.1 alt / visual description readout (`aria-label`, `aria-describedby`).
 *   - Calm degraded fallback if a media source fails to load (transcript stays usable).
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import type { Activity, Asset } from "@aivo/content-pack";

export interface ResolvedMediaActivityAssets {
  primary: Asset | null;
  captions: Asset[];
  transcriptText: string;
  visualDescription: string | null;
}

/** Resolve primary video/audio asset, caption tracks, transcript, and alt text from a content pack. */
export function resolveMediaActivityAssets(
  activity: Pick<Activity, "type" | "title" | "prompt" | "stimulus" | "assetRefs">,
  assets: readonly Asset[],
): ResolvedMediaActivityAssets {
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
  const transcriptText = transcriptParts.join("\n\n") || activity.title;
  const visualDescription = primary?.alt?.trim() || null;

  return {
    primary,
    captions,
    transcriptText,
    visualDescription,
  };
}

function formatVttTimestamp(ms: number): string {
  const safe = Math.max(0, Math.floor(ms));
  const hours = Math.floor(safe / 3_600_000);
  const minutes = Math.floor((safe % 3_600_000) / 60_000);
  const seconds = Math.floor((safe % 60_000) / 1000);
  const millis = safe % 1000;
  const pad = (n: number, w = 2) => String(n).padStart(w, "0");
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}.${pad(millis, 3)}`;
}

/** Synthesize an inline WebVTT track when a draft/fallback pack omits an external VTT file. */
export function buildInlineFallbackVtt(text: string, durationMs = 15_000, lang = "en", emptyText = ""): string {
  const clean = text.replace(/\r?\n+/g, " ").trim() || emptyText;
  const end = formatVttTimestamp(Math.max(2000, durationMs));
  return `WEBVTT\nKind: captions\nLanguage: ${lang}\n\n1\n00:00:00.000 --> ${end}\n${clean}\n`;
}

export interface ContentPackMediaActivityProps {
  activity: Activity;
  assets: readonly Asset[];
  locale?: string;
  /** Captions default on; locked on when `activity.adaptations?.forceSubtitles` is true. */
  captionsDefaultOn?: boolean;
  reducedMotion?: boolean;
  onComplete?: () => void;
  onEvent?: (event: string, detail?: Record<string, unknown>) => void;
}

export function ContentPackMediaActivity({
  activity,
  assets,
  locale = "en",
  captionsDefaultOn = true,
  reducedMotion = false,
  onComplete,
  onEvent,
}: ContentPackMediaActivityProps) {
  const t = useTranslations("learner.lesson.media");
  const resolved = React.useMemo(
    () => resolveMediaActivityAssets(activity, assets),
    [activity, assets],
  );
  const forceSubtitles = Boolean(activity.adaptations?.forceSubtitles);
  const [captionsEnabled, setCaptionsEnabled] = React.useState(captionsDefaultOn || forceSubtitles);
  const [transcriptOpen, setTranscriptOpen] = React.useState(false);
  const [mediaError, setMediaError] = React.useState<string | null>(null);
  const [completed, setCompleted] = React.useState(false);

  const descriptionId = React.useId();
  const transcriptId = React.useId();

  const effectiveCaptionsOn = forceSubtitles || captionsEnabled;
  const fallbackVttDataUri = React.useMemo(() => {
    const vtt = buildInlineFallbackVtt(
      resolved.transcriptText,
      resolved.primary?.durationMs ?? 15_000,
      locale,
      t("lessonMedia"),
    );
    return `data:text/vtt;charset=utf-8,${encodeURIComponent(vtt)}`;
  }, [resolved.transcriptText, resolved.primary?.durationMs, locale, t]);

  const captionTracks = React.useMemo(() => {
    if (resolved.captions.length > 0) {
      return resolved.captions.map((track, idx) => ({
        id: track.id,
        src: track.src,
        lang: track.lang ?? locale,
        label: track.label ?? t("captionsTrack", { lang: (track.lang ?? locale).toUpperCase() }),
        isDefault: Boolean(track.default ?? idx === 0),
      }));
    }
    return [
      {
        id: `${activity.id}-inline-captions`,
        src: fallbackVttDataUri,
        lang: locale,
        label: t("captionsTrack", { lang: locale.toUpperCase() }),
        isDefault: true,
      },
    ];
  }, [resolved.captions, activity.id, fallbackVttDataUri, locale, t]);

  const handleEnded = React.useCallback(() => {
    setCompleted(true);
    onEvent?.("content_pack_media_completed", {
      activityId: activity.id,
      type: activity.type,
      captionsOn: effectiveCaptionsOn,
    });
    onComplete?.();
  }, [activity.id, activity.type, effectiveCaptionsOn, onComplete, onEvent]);

  const handleToggleTranscript = React.useCallback(() => {
    setTranscriptOpen((prev) => {
      const next = !prev;
      onEvent?.("content_pack_media_transcript_toggled", {
        activityId: activity.id,
        open: next,
      });
      return next;
    });
  }, [activity.id, onEvent]);

  if (activity.type !== "video" && activity.type !== "audio") {
    return null;
  }

  const mediaAriaLabel = resolved.visualDescription
    ? `${activity.title}: ${resolved.visualDescription}`
    : activity.title;

  return (
    <section
      aria-label={activity.title}
      data-testid="content-pack-media-activity"
      data-media-type={activity.type}
      data-reduced-motion={reducedMotion ? "true" : "false"}
      className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
    >
      <header className="flex flex-col gap-1">
        <h3 className="text-lg font-semibold text-slate-900">{activity.title}</h3>
        <p id={descriptionId} className="text-sm text-slate-700">
          {activity.prompt}
        </p>
      </header>

      {resolved.primary && !mediaError ? (
        activity.type === "video" ? (
          <div className="overflow-hidden rounded-xl bg-slate-950">
            <video
              controls
              playsInline
              preload="metadata"
              aria-label={mediaAriaLabel}
              aria-describedby={descriptionId}
              className="aspect-video w-full"
              onPlay={() => onEvent?.("content_pack_media_played", { activityId: activity.id, type: "video" })}
              onEnded={handleEnded}
              onError={() => {
                setMediaError(t("videoError"));
                onEvent?.("content_pack_media_error", { activityId: activity.id, type: "video" });
              }}
            >
              <source src={resolved.primary.src} />
              {captionTracks.map((track) => (
                <track
                  key={track.id}
                  kind="captions"
                  src={track.src}
                  srcLang={track.lang}
                  label={track.label}
                  default={effectiveCaptionsOn && track.isDefault}
                />
              ))}
            </video>
          </div>
        ) : (
          <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <audio
              controls
              preload="metadata"
              aria-label={mediaAriaLabel}
              aria-describedby={descriptionId}
              className="w-full"
              onPlay={() => onEvent?.("content_pack_media_played", { activityId: activity.id, type: "audio" })}
              onEnded={handleEnded}
              onError={() => {
                setMediaError(t("audioError"));
                onEvent?.("content_pack_media_error", { activityId: activity.id, type: "audio" });
              }}
            >
              <source src={resolved.primary.src} />
              {captionTracks.map((track) => (
                <track
                  key={track.id}
                  kind="captions"
                  src={track.src}
                  srcLang={track.lang}
                  label={track.label}
                  default={effectiveCaptionsOn && track.isDefault}
                />
              ))}
            </audio>
            {effectiveCaptionsOn && (
              <div
                role="status"
                aria-live="polite"
                data-testid="audio-captions-banner"
                className="rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white"
              >
                {resolved.transcriptText}
              </div>
            )}
          </div>
        )
      ) : (
        <div
          role="status"
          aria-live="polite"
          data-testid="media-fallback-notice"
          className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950"
        >
          {mediaError ?? t("unavailable")}
        </div>
      )}

      {resolved.visualDescription && (
        <p className="text-xs text-slate-600" data-testid="media-alt-description">
          <span className="font-semibold">{t("visualDescription")}</span> {resolved.visualDescription}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={forceSubtitles}
          aria-pressed={effectiveCaptionsOn}
          onClick={() => {
            if (forceSubtitles) return;
            setCaptionsEnabled((on) => {
              const next = !on;
              onEvent?.("content_pack_media_captions_toggled", { activityId: activity.id, enabled: next });
              return next;
            });
          }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-60"
        >
          {forceSubtitles
            ? t("captionsAlwaysOn")
            : effectiveCaptionsOn
              ? t("captionsOn")
              : t("captionsOff")}
        </button>

        <button
          type="button"
          aria-expanded={transcriptOpen}
          aria-controls={transcriptId}
          onClick={handleToggleTranscript}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-800 hover:bg-slate-50"
        >
          {transcriptOpen ? t("hideTranscript") : t("showTranscript")}
        </button>

        {completed && (
          <span className="ml-auto text-xs font-semibold text-emerald-700" role="status">
            {t("finished")}
          </span>
        )}
      </div>

      {transcriptOpen && (
        <div
          id={transcriptId}
          role="region"
          aria-label={t("transcript")}
          data-testid="content-pack-media-transcript"
          className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm leading-relaxed text-slate-800 whitespace-pre-line"
        >
          {resolved.transcriptText}
        </div>
      )}
    </section>
  );
}

export default ContentPackMediaActivity;
