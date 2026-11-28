"use client";

/**
 * ExplainerCard: the ready-stage gate for the pre-lesson explainer
 * (ADR 0017; design §4 placement, §14 states, §22 approved copy).
 *
 * Renders exactly one honest presentation per state:
 *  - offer: poster + "Watch preview" / "Skip for now" / "Read it instead";
 *  - playing: the storyboard player, whose chrome carries the persistent
 *    "Skip to lesson" control (audio starts only from the Watch tap);
 *  - completed: settled final frame + key ideas + watch again;
 *  - settled: one quiet reopen line, no guilt styling, ever;
 *  - fallback (status ≠ ready): "Your preview isn't ready, but your lesson
 *    is." with the transcript reader when one exists.
 *
 * "Start lesson" NEVER lives inside this card: the WelcomeCard's own
 * actions stay visible below it in every state, so the lesson is always
 * one action away. Nothing here can reach the step machine.
 *
 * Engagement only. This subtree has no mastery, stars, score or lesson
 * state in scope: its entire outward vocabulary is onBegin / onComplete /
 * onSkip / onReplay / onEvent, and every one of those writes to the
 * playback ledger alone.
 *
 * Offline: the descriptor and its storyboard arrive with prepare, so a
 * cached preview plays with no network at all. When there is nothing
 * playable the offer is simply absent, never a spinner and never an error.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { Play } from "lucide-react";
import { LearnerUiIcon } from "@/components/learner/LearnerUiIcon";
import { TutorAvatar } from "@/components/brand/TutorAvatar";
import type { LessonExplainerDescriptor, TutorShellIdentity } from "@aivo/lesson-shell/client";
import type { ExplainerViewState } from "@/lib/lesson-shell/useLessonSession";
import { cn } from "@/lib/cn";
import { FOCUS_RING, ringStyle, tutorInk } from "../identity";
import { explainerMediaHref } from "@/lib/api/profile-visibility";
import { ExplainerPlayer, type ExplainerPlayerStats } from "./ExplainerPlayer";

const REPORT_CATEGORIES = [
  { id: "confusing", key: "reportConfusing" },
  { id: "captions_wrong", key: "reportCaptions" },
  { id: "sound_broken", key: "reportSound" },
  { id: "visual_incorrect", key: "reportVisual" },
  { id: "did_not_match", key: "reportMismatch" },
  { id: "something_else", key: "reportOther" },
] as const;

export interface ExplainerCardProps {
  explainer: LessonExplainerDescriptor;
  view: ExplainerViewState;
  tutor: TutorShellIdentity;
  largeText: boolean;
  reducedMotionPreferred: boolean;
  /** captionsAlwaysOn pref: locks captions on and hides the off affordance. */
  captionsLocked?: boolean;
  onBegin: () => void;
  onComplete: (stats: ExplainerPlayerStats) => void;
  /** `positionBucket` (5 s) is the player's real playhead on an in-player skip; absent from the offer. */
  onSkip: (fromState: "offer" | "playing" | "paused", positionBucket?: number) => void;
  onReplay: (kind: "full" | "10s" | "in_lesson") => void;
  onEvent: (eventType: string, payload: Record<string, unknown>) => void;
}

export function ExplainerCard({
  explainer,
  view,
  tutor,
  largeText,
  reducedMotionPreferred,
  captionsLocked = false,
  onBegin,
  onComplete,
  onSkip,
  onReplay,
  onEvent,
}: ExplainerCardProps) {
  const t = useTranslations("learner.lesson.explainer");
  const [transcriptOpen, setTranscriptOpen] = React.useState(false);
  const [reportOpen, setReportOpen] = React.useState(false);
  const [reportSent, setReportSent] = React.useState(false);
  const [videoFailed, setVideoFailed] = React.useState(false);
  const reportInvokerRef = React.useRef<HTMLButtonElement | null>(null);

  React.useEffect(() => {
    setVideoFailed(false);
  }, [explainer.explainerId]);

  // Offer shown → one engagement event (never learning evidence).
  const shownLoggedRef = React.useRef(false);
  React.useEffect(() => {
    if (view === "offer" && !shownLoggedRef.current) {
      shownLoggedRef.current = true;
      onEvent("explainer_shown", { status: explainer.status });
    }
  }, [view, explainer.status, onEvent]);

  if (view === "hidden") return null;
  const script = explainer.script;
  const transcript = explainer.transcript ?? script?.transcript ?? [];
  const keyIdeas = explainer.keyIdeas ?? script?.keyIdeas ?? [];
  const minutesBadge = t("offerBadge");

  const readInsteadBlock = transcriptOpen && transcript.length > 0 && (
    <div className="mt-3 max-h-[280px] overflow-y-auto rounded-lg border border-subtle bg-white p-3" role="region" aria-label={t("transcript")}>
      {transcript.map((block) => (
        <p key={block.sceneId} className="mb-2 text-sm leading-relaxed">
          <span className="font-extrabold" style={{ color: tutor.color }}>{block.label}</span>{" "}
          <span className="font-semibold text-body">{block.text}</span>
        </p>
      ))}
    </div>
  );

  const reportDialog = reportOpen && (
    <ReportDialog
      tutorColor={tutor.color}
      onPick={(category) => {
        onEvent("explainer_issue_reported", { category, positionBucket: 0 });
        setReportSent(true);
        setReportOpen(false);
        reportInvokerRef.current?.focus();
      }}
      onClose={() => {
        setReportOpen(false);
        reportInvokerRef.current?.focus();
      }}
    />
  );

  const reportRow = (
    <div className="mt-2 flex items-center gap-3">
      <button
        ref={reportInvokerRef}
        type="button"
        onClick={() => setReportOpen(true)}
        className={cn("min-h-[44px] rounded-md px-2 text-xs font-extrabold text-muted hover:text-body", FOCUS_RING)}
        style={ringStyle(tutor.color)}
      >
        {t("reportLink")}
      </button>
      {reportSent && (
        <span role="status" className="text-xs font-bold text-success">
          {t("reportThanks")}
        </span>
      )}
    </div>
  );

  // ---- fallback: no playable storyboard --------------------------------
  if (explainer.status !== "ready" || !script) {
    if (transcript.length === 0 && keyIdeas.length === 0) return null;
    return (
      <section
        className="rounded-lg border px-4 py-3.5"
        style={{ background: tutor.tint, borderColor: tutor.border }}
        aria-label={t("previewName", { tutor: tutor.name })}
      >
        <p className="text-sm font-bold text-ink">{t("failedLine")}</p>
        {transcript.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setTranscriptOpen((open) => {
                if (!open) onEvent("explainer_transcript_opened", { context: "fallback" });
                return !open;
              });
              onEvent("explainer_fallback_used", { fallbackKind: "transcript", cause: "failed" });
            }}
            className={cn("mt-2 min-h-[44px] rounded-lg border border-subtle bg-white px-4 text-sm font-extrabold", FOCUS_RING)}
            style={{ color: tutor.color, ...ringStyle(tutor.color) }}
          >
            {t("readPreview")}
          </button>
        )}
        {readInsteadBlock}
        {reportRow}
        {reportDialog}
      </section>
    );
  }

  // ---- settled: the one quiet line (skipped, or completed elsewhere) ----
  if (view === "settled") {
    return (
      <section className="flex items-center gap-3 rounded-lg border border-subtle bg-surface px-4 py-3">
        <span className="text-sm font-bold text-muted">{t("settledLine")}</span>
        <button
          type="button"
          onClick={() => onReplay("full")}
          className={cn("min-h-[44px] rounded-pill border bg-white px-4 text-xs font-extrabold", FOCUS_RING)}
          style={{ borderColor: tutor.border, color: tutor.color, ...ringStyle(tutor.color) }}
        >
          {t("reopen")}
        </button>
      </section>
    );
  }

  // ---- playing ----------------------------------------------------------
  if (view === "playing") {
    const forceStoryboard =
      videoFailed ||
      explainer.playbackMode === "storyboard_client_tts" ||
      Boolean(explainer.fallbackReason);
    const readyVideo =
      !forceStoryboard && explainer.render?.status === "ready"
        ? (explainer.media ?? []).find(
            (m) => (m.kind === "mp4" || m.kind === "low_data_mp4") && Boolean(explainerMediaHref(m.endpoint)),
          ) ?? null
        : null;
    const videoSrc = readyVideo ? explainerMediaHref(readyVideo.endpoint) : null;
    const captionsRendition = readyVideo
      ? (explainer.media ?? []).find(
          (m) => m.kind === "captions" && Boolean(explainerMediaHref(m.endpoint)),
        ) ?? null
      : null;
    const captionsSrc = captionsRendition ? explainerMediaHref(captionsRendition.endpoint) : null;
    const effectivePlaybackMode = videoSrc ? "encoded_video" : "storyboard_client_tts";

    return (
      <section
        data-testid="explainer-playing-surface"
        data-playback-mode={effectivePlaybackMode}
        data-fallback-reason={explainer.fallbackReason ?? ""}
        className="rounded-lg border p-3"
        style={{ background: tutor.tint, borderColor: tutor.border }}
      >
        {videoSrc ? (
          <div className="space-y-2">
            <video
              data-testid="explainer-encoded-video"
              controls
              playsInline
              preload="metadata"
              className="w-full rounded-lg bg-black"
              src={videoSrc}
              onEnded={() =>
                onComplete({ watchedPct: 100, speedUsed: 1, captionsOn: true })
              }
              onError={() => {
                setVideoFailed(true);
                onEvent("explainer_fallback_used", {
                  fallbackKind: "storyboard_client_tts",
                  cause: "video_error",
                });
              }}
            >
              {captionsSrc && captionsRendition ? (
                <track
                  kind="captions"
                  default
                  src={captionsSrc}
                  srcLang={captionsRendition.language ?? script.locale ?? "en"}
                  label={t("captionsOnChip")}
                />
              ) : null}
            </video>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-muted">
                {t("captionsOnChip")}
              </span>
              <button
                type="button"
                data-testid="explainer-video-skip"
                onClick={() => onSkip("playing", 0)}
                className={cn(
                  "min-h-[44px] rounded-lg border border-subtle bg-white px-3 text-xs font-extrabold text-ink",
                  FOCUS_RING,
                )}
                style={ringStyle(tutor.color)}
              >
                {t("skip")}
              </button>
            </div>
          </div>
        ) : (
          /* Skip lives INSIDE the player chrome now (board 2g): always
             visible, one tap, no confirmation, and it travels with the
             player into fullscreen. */
          <ExplainerPlayer
            script={script}
            tutorColor={tutor.color}
            tutorInk={tutorInk(tutor)}
            tutorName={tutor.name}
            largeText={largeText}
            captionsLocked={captionsLocked}
            reducedMotionPreferred={reducedMotionPreferred}
            onComplete={onComplete}
            onSkip={onSkip}
            onEvent={onEvent}
          />
        )}
        {reportRow}
        {reportDialog}
      </section>
    );
  }

  // ---- completed: settled final frame (never auto-advances) -------------
  if (view === "completed") {
    return (
      <section
        className="rounded-lg border px-5 py-4"
        style={{ background: tutor.tint, borderColor: tutor.border }}
      >
        <div className="flex items-center gap-3">
          <TutorAvatar slug={tutor.slug} size={28} />
          <h4 className="font-heading text-lg font-bold text-ink" role="status">
            {t("completedLine")}
          </h4>
        </div>
        {keyIdeas.length > 0 && (
          <div className="mt-3">
            <div className="text-xs font-extrabold uppercase tracking-wide" style={{ color: tutor.color }}>
              {t("keyIdeas")}
            </div>
            <ul className="mt-1.5 space-y-1">
              {keyIdeas.map((idea) => (
                <li key={idea} className="text-sm font-bold text-ink">• {idea}</li>
              ))}
            </ul>
          </div>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onReplay("full")}
            className={cn("min-h-[44px] rounded-lg border bg-white px-4 text-sm font-extrabold", FOCUS_RING)}
            style={{ borderColor: tutor.border, color: tutor.color, ...ringStyle(tutor.color) }}
          >
            ↺ {t("watchAgain")}
          </button>
          <button
            type="button"
            onClick={() => {
              setTranscriptOpen((open) => {
                if (!open) onEvent("explainer_transcript_opened", { context: "after" });
                return !open;
              });
            }}
            className={cn("min-h-[44px] rounded-lg px-3 text-sm font-extrabold text-muted hover:text-body", FOCUS_RING)}
            style={ringStyle(tutor.color)}
          >
            {t("transcript")}
          </button>
        </div>
        {readInsteadBlock}
        {reportRow}
        {reportDialog}
      </section>
    );
  }

  // ---- offer ------------------------------------------------------------
  return (
    <section
      className="rounded-lg border px-4 py-4"
      style={{ background: tutor.tint, borderColor: tutor.border }}
      aria-label={t("previewName", { tutor: tutor.name })}
    >
      <div className="flex items-center gap-2 text-xs font-extrabold" style={{ color: tutor.color }}>
        <TutorAvatar slug={tutor.slug} size={20} />
        {t("previewName", { tutor: tutor.name })}
      </div>
      <h4 className={cn("mt-1 font-heading font-bold text-ink", largeText ? "text-lg" : "text-lg")}>
        {t("offerTitle")}
      </h4>
      <p className="mt-1 text-xs font-bold text-muted">
        <LearnerUiIcon name="clock" className="mr-1 inline size-3.5 align-text-bottom" />
        {minutesBadge} · {t("captionsOnChip")}
      </p>
      <p className="mt-0.5 text-xs font-semibold text-muted">
        <LearnerUiIcon name="sparkles" className="mr-1 inline size-3.5 align-text-bottom" />
        {t("madeForYouLine")}
      </p>
      <div className="mt-3 flex flex-col gap-2.5 sm:flex-row">
        <button
          type="button"
          onClick={onBegin}
          className={cn("min-h-[56px] flex-1 rounded-lg font-heading text-base font-bold text-white", FOCUS_RING)}
          style={{ background: tutor.color, ...ringStyle(tutor.color) }}
        >
          <Play className="me-1 inline size-4" aria-hidden /> {t("watch")}
        </button>
        <button
          type="button"
          onClick={() => onSkip("offer")}
          className={cn("min-h-[56px] rounded-lg border border-subtle bg-white px-5 font-heading text-sm font-bold text-muted hover:bg-surface", FOCUS_RING)}
          style={ringStyle(tutor.color)}
        >
          {t("skip")}
        </button>
      </div>
      {transcript.length > 0 && (
        <button
          type="button"
          onClick={() => {
            setTranscriptOpen((open) => {
              if (!open) onEvent("explainer_transcript_opened", { context: "before" });
              return !open;
            });
          }}
          className={cn("mt-2 min-h-[44px] rounded-md px-2 text-xs font-extrabold underline-offset-2 hover:underline", FOCUS_RING)}
          style={{ color: tutor.color, ...ringStyle(tutor.color) }}
        >
          {t("readInstead")}
        </button>
      )}
      {readInsteadBlock}
      {reportDialog}
    </section>
  );
}

function ReportDialog({
  tutorColor,
  onPick,
  onClose,
}: {
  tutorColor: string;
  onPick: (category: string) => void;
  onClose: () => void;
}) {
  const t = useTranslations("learner.lesson.explainer");
  const [picked, setPicked] = React.useState<string | null>(null);
  const dialogRef = React.useRef<HTMLDivElement | null>(null);
  React.useEffect(() => {
    dialogRef.current?.querySelector<HTMLButtonElement>("button")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div role="dialog" aria-modal="true" aria-label={t("reportLink")} className="fixed inset-0 z-[60] grid place-items-center bg-slate-900/40 px-6">
      <div ref={dialogRef} className="w-[380px] max-w-full rounded-lg bg-white px-5 py-5 shadow-modal">
        <h5 className="font-heading text-base font-bold text-ink">{t("reportLink")}</h5>
        <p className="mt-1 text-xs font-semibold text-muted">{t("reportBody")}</p>
        <div className="mt-3 flex flex-col gap-1.5">
          {REPORT_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setPicked(cat.id)}
              aria-pressed={picked === cat.id}
              className={cn("min-h-[44px] rounded-lg border px-3 text-left text-sm font-bold text-body", FOCUS_RING)}
              style={{
                borderColor: picked === cat.id ? tutorColor : "#E2E8F0",
                background: picked === cat.id ? `color-mix(in srgb, ${tutorColor} 8%, white)` : "#fff",
                ...ringStyle(tutorColor),
              }}
            >
              {t(cat.key)}
            </button>
          ))}
        </div>
        <div className="mt-4 flex gap-2">
          <button
            type="button"
            disabled={!picked}
            onClick={() => picked && onPick(picked)}
            className={cn("min-h-[44px] flex-1 rounded-lg font-heading text-sm font-bold text-white disabled:opacity-50", FOCUS_RING)}
            style={{ background: tutorColor, ...ringStyle(tutorColor) }}
          >
            {t("reportSend")}
          </button>
          <button
            type="button"
            onClick={onClose}
            className={cn("min-h-[44px] rounded-lg border border-subtle bg-white px-4 text-sm font-extrabold text-muted", FOCUS_RING)}
            style={ringStyle(tutorColor)}
          >
            {t("reportCancel")}
          </button>
        </div>
      </div>
    </div>
  );
}
