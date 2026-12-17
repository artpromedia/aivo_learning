"use client";

/**
 * Optional longer explanation (Prompt 2 §4). The ~90 s quick explainer stays
 * the existing ExplainerCard; this offers the expanded (3–5 min) or targeted
 * explanation from `POST/GET …/explainer/expanded`.
 *
 * Never a gate: "Start practice" stays outside, nothing autoplays, skipping
 * or finishing is neutral. Duration/language are shown only when the server
 * knows them. Video is rendered ONLY for a ready, server-issued rendition;
 * while a render is pending the sections and transcript stay usable, and a
 * failed render shows no fake progress or play button.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import type { ExpandedExplainerDescriptor, ExplainerRendition } from "@aivo/lesson-media";
import {
  explainerMediaHref,
  getExpandedExplanation,
  requestExpandedExplanation,
  type ExplanationPurpose,
} from "@/lib/api/profile-visibility";
import { speakThroughStageOwner } from "../../stage/webMediaPort";

const POLL_MS = 4000;
const MAX_POLLS = 30;

function minutes(sec: number): number {
  return Math.max(1, Math.round(sec / 60));
}

export function pickVideo(media: ExplainerRendition[] | undefined): ExplainerRendition | null {
  const playable = (media ?? []).filter((m) => (m.kind === "mp4" || m.kind === "low_data_mp4") && Boolean(explainerMediaHref(m.endpoint)));
  return playable.find((m) => m.kind === "mp4") ?? playable[0] ?? null;
}

export function ExpandedExplanation({
  sessionId,
  purpose,
  focusStepId,
  reducedMotion,
}: {
  sessionId: string;
  purpose: ExplanationPurpose;
  focusStepId?: string;
  reducedMotion?: boolean;
}) {
  const t = useTranslations("learner.lesson.expanded");
  const [phase, setPhase] = React.useState<"offer" | "loading" | "open" | "error">("offer");
  const [desc, setDesc] = React.useState<ExpandedExplainerDescriptor | null>(null);
  const [sectionIdx, setSectionIdx] = React.useState(0);
  const [showTranscript, setShowTranscript] = React.useState(false);
  const videoRef = React.useRef<HTMLVideoElement | null>(null);
  // A retired/expired rendition (410) or a decode failure drops the media; the text stays.
  const [mediaFailed, setMediaFailed] = React.useState(false);
  const polls = React.useRef(0);

  const open = async () => {
    setPhase("loading");
    const res = await requestExpandedExplanation(sessionId, { purpose, ...(focusStepId ? { focusStepId } : {}) });
    if (res.status === "success" && res.data) {
      setDesc(res.data);
      setPhase("open");
    } else setPhase("error");
  };

  React.useEffect(() => {
    const isFallback =
      desc?.playbackMode === "storyboard_client_tts" || Boolean(desc?.fallbackReason);
    if (phase !== "open" || !desc?.render?.pending || isFallback || polls.current >= MAX_POLLS) return;
    const id = window.setTimeout(async () => {
      polls.current += 1;
      const res = await getExpandedExplanation(sessionId, { purpose, ...(focusStepId ? { focusStepId } : {}) });
      if (res.status === "success" && res.data) setDesc(res.data);
    }, POLL_MS);
    return () => window.clearTimeout(id);
  }, [phase, desc, sessionId, purpose, focusStepId]);

  if (phase === "offer" || phase === "loading") {
    return (
      <div className="mt-3" data-testid="expanded-offer">
        <button
          type="button"
          onClick={open}
          disabled={phase === "loading"}
          className="min-h-11 rounded-xl border border-default bg-card px-4 text-sm font-extrabold text-primary hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          {phase === "loading" ? t("loading") : t(`offer.${purpose}`)}
        </button>
        <p className="mt-1 text-xs text-muted">{t("optional")}</p>
      </div>
    );
  }
  if (phase === "error" || !desc) {
    return (
      <p role="status" className="mt-3 text-sm text-muted" data-testid="expanded-error">
        {t("error")}{" "}
        <button type="button" onClick={open} className="min-h-11 font-extrabold text-primary underline">{t("retry")}</button>
      </p>
    );
  }
  if (desc.status !== "ready") {
    return (
      <p role="status" className="mt-3 text-sm text-muted" data-testid="expanded-not-ready" data-status={desc.status}>
        {desc.status === "not_applicable" ? t("notApplicable") : t("unavailable")}
      </p>
    );
  }

  const sections = desc.sections ?? [];
  const transcript = desc.transcript ?? [];
  const render = desc.render;
  const forceStoryboard = desc.playbackMode === "storyboard_client_tts" || Boolean(desc.fallbackReason);
  const video = !forceStoryboard && render?.status === "ready" && !mediaFailed ? pickVideo(desc.media) : null;
  const videoSrc = video ? explainerMediaHref(video.endpoint) : null;
  const effectivePlaybackMode = desc.playbackMode ?? (videoSrc ? "encoded_video" : "storyboard_client_tts");
  const captions = video ? desc.media?.find((m) => m.kind === "captions" && Boolean(explainerMediaHref(m.endpoint))) ?? null : null;
  const captionsSrc = captions ? explainerMediaHref(captions.endpoint) : null;
  const section = sections[sectionIdx] ?? null;
  const sectionText = section ? transcript.find((b) => b.startMs >= section.startMs && b.startMs < section.startMs + section.durationMs) : null;
  const durationSec = video?.durationMs ? video.durationMs / 1000 : desc.durationSec;

  return (
    <section
      aria-labelledby="expanded-title"
      data-testid="expanded-explanation"
      data-render={render?.status ?? "none"}
      data-playback-mode={effectivePlaybackMode}
      data-fallback-reason={desc.fallbackReason ?? ""}
      className="mt-3 rounded-2xl border border-default bg-card p-4"
    >
      <h3 id="expanded-title" className="text-base font-extrabold text-ink">{t(`title.${desc.purpose}`)}</h3>
      <p className="text-xs text-muted">
        {durationSec ? t("duration", { minutes: minutes(durationSec) }) : null}
        {durationSec && desc.language ? " · " : null}
        {desc.language ? t("language", { language: desc.language.toUpperCase() }) : null}
        {render?.narration === "synthetic_voice" ? ` · ${t("syntheticVoice")}` : null}
      </p>

      {videoSrc ? (
        <video
          ref={videoRef}
          data-testid="expanded-video"
          controls
          preload="none"
          playsInline
          className="mt-3 w-full rounded-xl bg-black"
          src={videoSrc}
          onError={() => setMediaFailed(true)}
        >
          {captionsSrc && captions && (
            <track kind="captions" default src={captionsSrc} srcLang={captions.language ?? desc.language ?? "en"} label={t("captions")} />
          )}
        </video>
      ) : (
        <p role="status" className="mt-2 text-xs text-muted" data-testid="expanded-render-state" data-status={render?.status ?? "not_requested"}>
          {render?.pending && !forceStoryboard
            ? t("render.pending")
            : mediaFailed || forceStoryboard || render?.status === "failed" || render?.status === "unavailable" || render?.status === "cancelled" || render?.status === "retired"
              ? t("render.failed")
              : t("render.textOnly")}
        </p>
      )}

      {sections.length > 0 && (
        <div className="mt-3">
          <ol className="flex flex-wrap gap-1.5" aria-label={t("sections")}>
            {sections.map((s, i) => (
              <li key={s.id}>
                <button
                  type="button"
                  aria-current={i === sectionIdx ? "step" : undefined}
                  onClick={() => {
                    setSectionIdx(i);
                    if (videoRef.current) videoRef.current.currentTime = s.startMs / 1000;
                  }}
                  className={`min-h-11 rounded-full border px-3 text-xs font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                    i === sectionIdx ? "border-primary bg-primary/10 text-primary" : "border-default bg-surface text-ink-2"
                  }`}
                >
                  {s.title}
                </button>
              </li>
            ))}
          </ol>
          {!video && sectionText && (
            <div className={`mt-2 rounded-xl bg-surface p-3 text-sm leading-relaxed text-ink ${reducedMotion ? "" : "transition-opacity"}`} data-testid="expanded-section-text">
              <div className="flex items-start justify-between gap-2">
                <p>{sectionText.text}</p>
                <button
                  type="button"
                  data-testid="expanded-storyboard-tts"
                  onClick={() => {
                    speakThroughStageOwner(sectionText.text);
                  }}
                  className="shrink-0 rounded-lg border border-default bg-card px-2.5 py-1 text-xs font-bold text-primary hover:bg-surface"
                >
                  {t("listen")}
                </button>
              </div>
              {sectionText.description && <p className="mt-1 text-xs text-muted">{sectionText.description}</p>}
            </div>
          )}
        </div>
      )}

      {desc.keyIdeas && desc.keyIdeas.length > 0 && (
        <ul className="mt-3 list-disc pl-5 text-sm text-ink">
          {desc.keyIdeas.map((k) => <li key={k}>{k}</li>)}
        </ul>
      )}

      {transcript.length > 0 && (
        <div className="mt-3">
          <button
            type="button"
            aria-expanded={showTranscript}
            onClick={() => setShowTranscript((v) => !v)}
            className="min-h-11 text-xs font-extrabold text-primary underline"
          >
            {showTranscript ? t("hideTranscript") : t("showTranscript")}
          </button>
          {showTranscript && (
            <div data-testid="expanded-transcript" className="mt-1 space-y-2 text-sm text-ink">
              {transcript.map((b) => (
                <p key={b.sceneId}>
                  <span className="font-bold">{b.label}: </span>
                  {b.text}
                </p>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
