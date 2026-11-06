"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import type { TutorShellIdentity } from "@aivo/lesson-shell/client";
import { isV1RepresentationKind, type RepresentationKind } from "@/lib/api/lesson-representations";
import type { RepresentationState } from "@/lib/lesson-shell/representations";
import { FOCUS_RING } from "./identity";
import { StepVisualView } from "./StepVisualView";

export function RepresentationControls({ state, onRequest, onRetry, tutor, revealClues, largeText, onSpeak, dyslexiaDefault }: {
  state: RepresentationState;
  onRequest: (kind: RepresentationKind) => void;
  onRetry: () => void;
  tutor: TutorShellIdentity;
  revealClues: boolean;
  largeText: boolean;
  onSpeak?: (text: string) => void;
  dyslexiaDefault?: boolean;
}) {
  const t = useTranslations("redteamD01.representation");
  const labels: Record<RepresentationKind, string> = {
    nature_example: t("nature"), plain_example: t("plain"), another_example: t("another"), simplify_words: t("simplifyWords"),
    show_me: t("show"), read_aloud: t("read"), break: t("break"),
  };
  const reasons = {
    theme_paused: t("paused"), theme_stopped: t("stopped"), profile_withdrawn: t("withdrawn"), quota_exhausted: t("quota"),
  };
  const failures = {
    generation_timeout: t("timeout"), quota_exhausted: t("quota"), media_failed: t("mediaFailed"),
    content_unavailable: t("contentUnavailable"), profile_withdrawn: t("withdrawn"), profile_stale: t("profileStale"),
    stale_step: t("stale"), plan_version_conflict: t("stale"),
  };
  const busy = ["requesting", "pending", "delivered", "applying"].includes(state.status);
  const status = (state.status === "requesting" && state.requested) || state.status === "pending" ? t("making")
    : state.status === "delivered" || state.status === "applying" ? t("gettingReady")
    : state.status === "uncertain" || state.status === "apply_uncertain" ? t("uncertain")
    : state.status === "applied" ? t("applied")
    : state.status === "failed" && state.failure ? failures[state.failure.code]
    : state.status === "stale" ? t("stale")
    : state.status === "refused" ? t("refused")
    : state.status === "profile_withdrawn" ? t("authorityWithdrawn")
    : state.status === "profile_unavailable" ? t("authorityUnavailable")
    : state.status === "unavailable" && state.requested ? t("unavailable") : null;
  const offers = ["unavailable", "unauthorized", "profile_withdrawn", "profile_unavailable"].includes(state.status) ? [] : (state.offers?.offers ?? []).filter((offer) => isV1RepresentationKind(offer.kind));
  const alternatives = state.status === "failed" || state.status === "refused" ? state.failure?.alternatives : undefined;
  const visible = offers.filter((offer) => offer.available && (!alternatives || alternatives.includes(offer.kind)));
  const reasonsToShow = offers.filter((offer) => !offer.available && offer.unavailableReason && offer.unavailableReason in reasons);
  const defaults = !["profile_withdrawn", "profile_unavailable"].includes(state.status) && (state.offers?.profile.status === "stale" || state.offers?.profile.status === "withdrawn");
  const showRetry = state.status === "uncertain" || state.status === "apply_uncertain" || state.status === "profile_unavailable" || (state.status === "failed" && !!state.failure?.retryable);
  if (!visible.length && !reasonsToShow.length && !defaults && !state.applied && !status) return null;
  return (
    <section className="mt-4 min-w-0 rounded-2xl border border-violet-200 bg-violet-50 p-3" aria-label={t("heading")}>
      <h3 className="font-bold text-violet-950">{t("heading")}</h3>
      {defaults && <p className="mt-1 text-sm text-slate-700">{t("defaults")}</p>}
      <div role="status" aria-live="polite" aria-busy={busy} className="mt-1 text-sm text-slate-800">
        {status && <p>{status}</p>}
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        {visible.map((offer) => <button key={offer.kind} type="button" disabled={busy || state.status === "uncertain" || state.status === "apply_uncertain"} onClick={() => onRequest(offer.kind)} className={`min-h-11 max-w-full rounded-xl border border-violet-400 bg-white px-3 py-2 text-left font-semibold text-violet-950 disabled:opacity-50 ${FOCUS_RING}`}>{labels[offer.kind]}</button>)}
        {showRetry && <button type="button" onClick={onRetry} className={`min-h-11 rounded-xl border border-violet-400 bg-white px-3 py-2 font-semibold ${FOCUS_RING}`}>{t("retry")}</button>}
      </div>
      {reasonsToShow.map((offer) => <p key={offer.kind} className="mt-1 text-sm text-slate-700">{labels[offer.kind]}: {reasons[offer.unavailableReason as keyof typeof reasons]}</p>)}
      {state.applied && <RepresentationMedia key={state.applied.delivery.revisionId} state={state} onRequest={onRequest} labels={labels} tutor={tutor} revealClues={revealClues} largeText={largeText} onSpeak={onSpeak} dyslexiaDefault={dyslexiaDefault} />}
    </section>
  );
}

function RepresentationMedia({ state, onRequest, labels, tutor, revealClues, largeText, onSpeak, dyslexiaDefault }: { state: RepresentationState; onRequest: (kind: RepresentationKind) => void; labels: Record<RepresentationKind, string>; tutor: TutorShellIdentity; revealClues: boolean; largeText: boolean; onSpeak?: (text: string) => void; dyslexiaDefault?: boolean }) {
  const t = useTranslations("redteamD01.representation");
  const [audioFailed, setAudioFailed] = React.useState(false);
  const [playing, setPlaying] = React.useState(false);
  const audio = React.useRef<HTMLAudioElement>(null);
  const media = state.applied!.delivery.media;
  return (
    <div className="mt-3 min-w-0 space-y-2 break-words">
      {media.visual.kind === "image" ? <img src={media.visual.url} alt={media.visual.altDescription} className="h-auto max-w-full rounded-xl" /> : state.applied!.delivery.replacementStep.visual && <div role="group" aria-label={media.visual.altDescription}><StepVisualView visual={state.applied!.delivery.replacementStep.visual} tutor={tutor} revealClues={revealClues} largeText={largeText} onSpeak={onSpeak} dyslexiaDefault={dyslexiaDefault} /></div>}
      <p>{media.narration.text}</p>
      {media.narration.audioUrl && <><audio ref={audio} preload="none" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} onError={() => { setPlaying(false); setAudioFailed(true); }} src={media.narration.audioUrl} /><button type="button" className={`min-h-11 rounded-xl border border-violet-400 bg-white px-3 py-2 ${FOCUS_RING}`} onClick={() => { if (playing) audio.current?.pause(); else void audio.current?.play().catch(() => setAudioFailed(true)); }}>{playing ? t("pauseAudio") : t("playAudio")}</button></>}
      {audioFailed && <div role="status" aria-live="polite"><p>{t("audioFailed")}</p><div className="mt-2 flex flex-wrap gap-2">
        <button type="button" className={`min-h-11 rounded-xl border border-violet-400 bg-white px-3 py-2 ${FOCUS_RING}`} onClick={() => { setAudioFailed(false); audio.current?.load(); void audio.current?.play().catch(() => setAudioFailed(true)); }}>{t("retryAudio")}</button>
        {!['unavailable', 'unauthorized', 'profile_withdrawn', 'profile_unavailable'].includes(state.status) && state.offers?.offers.filter((offer) => isV1RepresentationKind(offer.kind) && offer.available && offer.kind !== state.applied?.kind).map((offer) => <button key={offer.kind} type="button" disabled={!['idle', 'applied', 'failed', 'refused', 'stale'].includes(state.status)} onClick={() => onRequest(offer.kind)} className={`min-h-11 max-w-full rounded-xl border border-violet-400 bg-white px-3 py-2 disabled:opacity-50 ${FOCUS_RING}`}>{labels[offer.kind]}</button>)}
      </div></div>}
    </div>
  );
}
