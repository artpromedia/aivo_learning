"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import { Keyboard, MessageCircle, Mic, Send, Volume2, type LucideIcon } from "lucide-react";
import type { AnswerRequest, ResponseMethod, ClientStep, TutorShellIdentity } from "@aivo/lesson-shell/client";
import { UnavailableCard } from "@aivo/learner-ui";
import { cn } from "@/lib/cn";
import { useSpeechRecognition } from "@/lib/useSpeech";
import { responseInputMode } from "@/lib/lesson-shell/responseMethod";
import { FOCUS_RING, ringStyle, tutorInk } from "./identity";
import { WordPredictionBar } from "@/components/learner/access/WordPredictionBar";

export interface SpeakPanelProps {
  step: ClientStep;
  tutor: TutorShellIdentity;
  awaitingNext: boolean;
  largeText: boolean;
  /**
   * ADR-003 §1, the renderer's one switch. On (org flag AND a recorded
   * speech-capture consent for this learner, see stage/[tutorId]/page.tsx):
   * live speech recognition. Off (default): the HONEST practice mode, the
   * learner is invited to say it out loud and attests with a tap. Nothing on
   * screen pretends to record: the previous "simulated recording" (mic lights
   * up, 2.4 s setTimeout, waveform, warm acceptance) presented a timer to a
   * child as their spoken answer being heard, and is removed
   * (AIVO-P1-14). The tap and type fallbacks are permanent in both modes.
   */
  realSpeechCapture: boolean;
  /**
   * How the learner chose to answer this session (D1). "Type it" opens the
   * panel on the typing path instead of the speaking one; every path stays
   * mounted either way, so this changes the starting point, never the offer.
   */
  responseMethod?: ResponseMethod | null;
  sessionId?: string | null;
  turnId?: string | null;
  answerVerdictKey?: string | null;
  interpretationRetryKey?: string | null;
  onAnswer: (
    response: Record<string, unknown>,
    /** The shared wire enum, never a hand-narrowed copy of it. */
    inputMode: AnswerRequest["inputMode"],
  ) => void;
  /** Fired (once per session, guarded by the caller) when the mic is unsupported. */
  onVoiceUnsupported: () => void;
  /** Play the modelled line (TTS of the target utterance), model first, always. */
  onHearModel?: () => void;
  /**
   * teaching-runtime/v1: the learner chose to see/hear a CHECK step's
   * example (once). The server then records the answer as modelled practice,
   * never independent evidence.
   */
  onModelRevealed?: (via: "hear_it" | "show_example") => void;
  /** Uncommitted typed response carried over from Learner Stage V1 when stageEnabled flips mid-step. */
  initialDraftText?: string | null;
}

/**
 * §5.6 pins the mouth-cue sound in Echo's deep pink. The tutor accent (#EC4899)
 * is an accent, not an ink; this glyph is the one thing an articulation learner
 * READS, so it takes the 6.4:1-on-white ink instead.
 */
const MOUTH_CUE_INK = "#BE185D";
/**
 * The learner theme maps `text-muted` (--fg-3) to #8A8378, 3.8:1 on white,
 * under the 4.5:1 floor for text this size. Every small line here uses the
 * warm soft ink (#6B6459, 5.9:1) instead.
 */
const INK_SOFT = "var(--learner-warm-ink-soft)";

/** Shared workbench toggle pill (W2 §5.2): selected green, unselected neutral. */
const TOGGLE_SELECTED: React.CSSProperties = { borderColor: "#10B981", background: "#ECFDF5", color: "#047857" };
const TOGGLE_UNSELECTED: React.CSSProperties = { borderColor: "#E4DCD2", background: "var(--card)", color: "#5E5750" };

type AnswerMode = "say" | "type";

/**
 * Speak-step activity (W2 §5.6, the Echo workbench).
 *
 * Answer paths are a CHOICE, not a stack: `⌨️ Type` / `🗣️ Say it`. Type is the
 * first control in the group and its input stays mounted in BOTH modes, so it
 * is never gated, never a fallback, and never more than zero taps away.
 *
 * Capture mode (flag AND consent, resolved upstream): a real mic + live
 * transcript. Practice mode: an honest say-it-out-loud invitation with a tap
 * attestation, no recording pretense (AIVO-P1-14). Mic denied: reached ONLY
 * by the browser reporting a real `not-allowed` / `service-not-allowed` on the
 * recognition attempt (see useSpeechRecognition), never by a flag, and there
 * is deliberately no control anywhere that fakes a permission state.
 *
 * Two things §5.6 draws are deliberately absent, because neither could be true
 * here: the 16-bar "your sound wave" (its heights are `10 + |sin(i×1.7)|×34`,
 * a decorative sine curve shown to a child as their own voice; a waveform must
 * read a real AnalyserNode or not exist), and the "▶ Hear me" playback (see the
 * mic-denied block for why capture-to-blob has no consent basis here).
 */
export function SpeakPanel({
  step,
  tutor,
  awaitingNext,
  largeText,
  realSpeechCapture,
  responseMethod,
  sessionId,
  turnId,
  answerVerdictKey,
  interpretationRetryKey,
  onAnswer,
  onVoiceUnsupported,
  onHearModel,
  onModelRevealed,
  initialDraftText,
}: SpeakPanelProps) {
  const locale = useLocale();
  const t = useTranslations("learner.lesson");
  const [modelShown, setModelShown] = React.useState(false);
  const modelHidden = !!step.isCheck && !modelShown;
  const revealModel = (via: "hear_it" | "show_example") => {
    if (step.isCheck && !modelShown) onModelRevealed?.(via);
    setModelShown(true);
  };
  const [typed, setTyped] = React.useState(() => initialDraftText ?? "");
  const [heard, setHeard] = React.useState<string | null>(null);
  const [dictated, setDictated] = React.useState(false);
  const [mode, setMode] = React.useState<AnswerMode>(() =>
    initialDraftText ? "type" : responseMethod === "type" ? "type" : "say",
  );
  React.useEffect(() => {
    if (initialDraftText && !submittedTextRef.current) {
      setTyped((prev) => prev || initialDraftText);
      setMode("type");
    }
  }, [initialDraftText]);
  /** A tap on the attestation is honestly a switch/AAC/partner/look tap when
   *  that is how the learner is reaching controls this session. */
  const attestMode = responseInputMode(responseMethod);
  const [howToOpen, setHowToOpen] = React.useState(false);
  const typeInputRef = React.useRef<HTMLInputElement | null>(null);
  const submittedTextRef = React.useRef<string | null>(null);
  const previousTurnIdRef = React.useRef(turnId);
  const previousVerdictKeyRef = React.useRef(answerVerdictKey);
  const tapAttestRef = React.useRef<HTMLButtonElement | null>(null);
  const howToRef = React.useRef<HTMLDivElement | null>(null);

  const {
    start,
    finish,
    cancel,
    listening,
    supported,
    permissionDenied,
    noSpeechHeard,
    captureState,
    eligible,
  } = useSpeechRecognition(
    (text) => {
      const transcript = text.trim();
      if (!transcript) return;
      setHeard(transcript);
      setTyped(transcript);
      setDictated(true);
    },
    { sessionId, turnId, captureEnabled: realSpeechCapture, locale },
  );

  React.useEffect(() => {
    if (realSpeechCapture && !supported) onVoiceUnsupported();
  }, [realSpeechCapture, supported, onVoiceUnsupported]);

  // The grown-up instructions are a disclosure, not a toast: opening them moves
  // focus onto the steps so a keyboard/switch learner lands on the content.
  React.useEffect(() => {
    if (howToOpen) howToRef.current?.focus();
  }, [howToOpen]);

  React.useEffect(() => {
    if (previousTurnIdRef.current !== turnId) {
      previousTurnIdRef.current = turnId;
      previousVerdictKeyRef.current = answerVerdictKey;
      submittedTextRef.current = null;
      setTyped("");
      setDictated(false);
      setHeard(null);
      return;
    }

    if (answerVerdictKey && answerVerdictKey !== previousVerdictKeyRef.current) {
      if (interpretationRetryKey === answerVerdictKey && submittedTextRef.current) {
        setTyped(submittedTextRef.current);
        setDictated(false);
        setHeard(null);
        typeInputRef.current?.focus();
      }
      submittedTextRef.current = null;
    }
    previousVerdictKeyRef.current = answerVerdictKey;
  }, [answerVerdictKey, interpretationRetryKey, turnId]);

  /**
   * A REAL denial: the browser refused the microphone and said so. `Boolean(…)`
   * because a stubbed hook may omit the field, an absent reason is never a
   * denial.
   */
  const micDenied = realSpeechCapture && supported && Boolean(permissionDenied);
  const captureLive = realSpeechCapture && supported && eligible && !micDenied;
  const micActive = captureLive && listening;
  /** Reassurance belongs to the modes where the learner is actually trying. */
  const speakUsable = realSpeechCapture ? captureLive : true;

  const sendTyped = (event: React.FormEvent) => {
    event.preventDefault();
    const text = typed.trim();
    if (!text || awaitingNext) return;
    submittedTextRef.current = text;
    onAnswer(dictated ? { transcript: text } : { text }, dictated ? "voice" : "type");
    setTyped("");
    setDictated(false);
    setHeard(null);
  };

  const chooseType = () => {
    setMode("type");
    typeInputRef.current?.focus();
  };
  const chooseSay = () => setMode("say");
  /** The mic-denied alternate: put the learner on the tap path, for real. */
  const practiceByTapping = () => {
    setMode("say");
    tapAttestRef.current?.focus();
  };

  const modeButton = (value: AnswerMode, Icon: LucideIcon, label: string, onSelect: () => void) => (
    <button
      type="button"
      role="radio"
      aria-checked={mode === value}
      onClick={onSelect}
      className={cn(
        "inline-flex min-h-[44px] items-center gap-2 rounded-pill border-2 px-4 text-sm font-extrabold",
        FOCUS_RING,
      )}
      style={{ ...(mode === value ? TOGGLE_SELECTED : TOGGLE_UNSELECTED), ...ringStyle(tutor.color) }}
    >
      <Icon className="size-4" aria-hidden /> {label}
    </button>
  );

  return (
    <div className="flex flex-col items-center gap-4">
      {/* Mouth cue (§5.6), instruction, so it renders in BOTH modes and in both
          capture and practice. The glyph is decorative; the tip carries the
          meaning, because a cue only a sighted learner can use is not a cue. */}
      {step.mouthCue && (
        <div className="flex flex-col items-center gap-1">
          <span aria-hidden className="text-4xl leading-none">{step.mouthCue.glyph}</span>
          <span className="font-heading font-semibold leading-none" style={{ fontSize: 30, color: MOUTH_CUE_INK }}>
            <span className="sr-only">{t("echo.mouthCueSound")} </span>
            {step.mouthCue.sound}
          </span>
          <p className="max-w-[340px] text-center text-sm font-bold" style={{ color: INK_SOFT }}>
            {step.mouthCue.tip}
          </p>
        </div>
      )}

      {/* Model first, always, with the caption (CC) line so tutor audio is never sound-only. */}
      {step.micSeed && (
        <div className="flex flex-col items-center gap-1.5">
          {onHearModel && (
            <button
              type="button"
              onClick={() => {
                revealModel("hear_it");
                onHearModel();
              }}
              className={cn(
                "inline-flex min-h-[44px] items-center gap-2 rounded-pill border-2 px-5 font-heading font-semibold",
                largeText ? "text-base" : "text-base",
                FOCUS_RING,
              )}
              style={{ background: tutor.tint, borderColor: tutor.border, color: tutorInk(tutor), ...ringStyle(tutor.color) }}
            >
              <Volume2 className="size-4" aria-hidden /> {t("hearIt")}
            </button>
          )}
          {/* Show What You Know: the expected line is the answer, so its
              caption waits until the learner CHOOSES the example (Hear it or
              Show the example), and is labelled as help, not their answer. */}
          {!modelHidden ? (
            <p className="text-xs font-extrabold" style={{ color: INK_SOFT }} data-testid="speak-model-caption">{t("ccLine", { text: step.micSeed })}</p>
          ) : (
            <button
              type="button"
              onClick={() => revealModel("show_example")}
              data-testid="speak-show-example"
              className={cn("min-h-[44px] rounded-pill px-4 text-xs font-extrabold underline", FOCUS_RING)}
              style={{ color: INK_SOFT, ...ringStyle(tutor.color) }}
            >
              {t("speakShowExample")}
            </button>
          )}
          {step.isCheck && !modelHidden && (
            <p className="text-xs font-bold" style={{ color: INK_SOFT }} data-testid="speak-model-is-help">{t("speakModelIsHelp")}</p>
          )}
        </div>
      )}

      {/* The answer-path choice (§5.2/§5.6). Type is listed FIRST and its input
          never unmounts, picking "Say it" does not put typing away. The mic
          glyph is reserved for a control where a real microphone is armed, so
          this toggle uses the speaking-face glyph in every mode. */}
      <div role="radiogroup" aria-label={t("echo.answerModeLabel")} className="flex flex-wrap items-center justify-center gap-2">
        {modeButton("type", Keyboard, t("echo.answerModeType"), chooseType)}
        {modeButton("say", MessageCircle, t("echo.answerModeSay"), chooseSay)}
      </div>

      {mode === "say" && (
        <>
          {captureLive ? (
            <>
              <button
                type="button"
                data-testid="lesson-speak-record"
                disabled={awaitingNext || listening || captureState === "requesting_permission" || captureState === "finishing"}
                aria-label={t("a11y.micButton")}
                aria-pressed={micActive}
                onClick={() => void start()}
                className={cn(
                  "grid size-28 place-items-center rounded-full bg-gradient-primary text-white shadow-purple transition disabled:opacity-60",
                  micActive && "ring-8 ring-primary/20 motion-safe:animate-pulse-soft",
                  FOCUS_RING,
                )}
                style={ringStyle(tutor.color)}
              >
                <Mic className="size-10" aria-hidden />
              </button>
              <div role="status" className="flex min-h-[24px] items-center gap-2 text-sm font-extrabold" style={{ color: INK_SOFT }}>
                {/* A state light, not a level meter: one dot that says
                    "recognition is running". The old five-bar equaliser drew
                    fixed heights that never touched the learner's audio, bars
                    next to "Listening…" read as their voice, and they weren't. */}
                {micActive && (
                  <span
                    aria-hidden
                    className="size-3 rounded-full motion-safe:animate-pulse-soft"
                    style={{ background: tutor.color }}
                  />
                )}
                {captureState === "requesting_permission"
                  ? t("speechCapture.requestingPermission")
                  : captureState === "finishing"
                    ? t("speechCapture.finishing")
                    : captureState === "cancelled"
                      ? t("speechCapture.cancelled")
                      : captureState === "failed"
                        ? t("speechCapture.failed")
                        : micActive
                          ? t("micListening")
                          : t("micTap")}
              </div>
              {captureState === "listening" || captureState === "requesting_permission" || captureState === "finishing" ? (
                <div className="flex items-center gap-2">
                  <button type="button" onClick={finish} disabled={!listening} className={cn("min-h-[44px] rounded-pill border border-subtle bg-white px-4 text-sm font-extrabold", FOCUS_RING)}>
                    {t("speechCapture.done")}
                  </button>
                  <button type="button" onClick={() => cancel()} className={cn("min-h-[44px] rounded-pill border border-subtle bg-white px-4 text-sm font-extrabold", FOCUS_RING)}>
                    {t("speechCapture.cancel")}
                  </button>
                </div>
              ) : null}
              {/* "I heard nothing" is its own truth, not a failure, not a denial. */}
              {Boolean(noSpeechHeard) && !listening && (
                <p role="status" className="max-w-[360px] text-center text-sm font-bold" style={{ color: INK_SOFT }}>
                  {t("echo.noSpeechHeard")}
                </p>
              )}
              {step.micLabel && <p className="text-center text-sm font-bold text-ink">{step.micLabel}</p>}
              {heard && (
                  <p className="rounded-pill bg-surface px-4 py-1.5 text-sm font-bold text-ink">{t("micHeard", { transcript: heard })}</p>
              )}
            </>
          ) : micDenied ? (
            /* Mic DENIED, reached only from a real `not-allowed` /
               `service-not-allowed` on the recognition attempt. Same truthful
               shape as the unsupported state: names the thing, never the
               learner's fault, and the alternate activity is the primary CTA.
               The grown-up instructions sit below as a secondary disclosure,
               they are addressed to a different reader and must never outrank
               the learner's way forward. */
            <div className="flex w-full flex-col items-stretch gap-2">
              <UnavailableCard
                compact
                className="w-full"
              icon={<Mic aria-hidden="true" />}
                toolName={t("echo.micDeniedTitle")}
                body={t("echo.micDeniedBody")}
                alternateLabel={t("echo.micDeniedTapCta")}
                onAlternate={practiceByTapping}
                announce={`${t("echo.micDeniedTitle")} ${t("echo.micDeniedBody")}`}
              />
              <button
                type="button"
                aria-expanded={howToOpen}
                aria-controls={howToOpen ? "echo-mic-howto" : undefined}
                onClick={() => setHowToOpen((open) => !open)}
                className={cn(
                  "inline-flex min-h-[44px] items-center self-start rounded-pill border border-subtle bg-white px-4 text-sm font-extrabold text-ink hover:bg-surface",
                  FOCUS_RING,
                )}
                style={ringStyle(tutor.color)}
              >
                {t("echo.micDeniedHowToCta")}
              </button>
              {howToOpen && (
                /* The instructions themselves, in the panel. A control that
                   only DESCRIBES instructions ("Settings → AIVO → Microphone"
                   in a toast) is a dead control, and no in-app setting can
                   grant this: the permission lives in the browser, and only a
                   person can change it. */
                <div
                  id="echo-mic-howto"
                  ref={howToRef}
                  tabIndex={-1}
                  className="rounded-2xl border border-subtle bg-surface p-4 text-left outline-none"
                >
                  <p className="text-sm font-extrabold text-ink">{t("echo.howToTitle")}</p>
                  <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm font-bold" style={{ color: INK_SOFT }}>
                    <li>{t("echo.howToStep1")}</li>
                    <li>{t("echo.howToStep2")}</li>
                    <li>{t("echo.howToStep3")}</li>
                    <li>{t("echo.howToStep4")}</li>
                  </ol>
                  <p className="mt-2 text-xs font-bold" style={{ color: INK_SOFT }}>{t("echo.howToNote")}</p>
                </div>
              )}
            </div>
          ) : !realSpeechCapture ? (
            <>
              {/* HONEST practice mode (AIVO-P1-14): no capture consent → no mic on
                  screen. The learner is invited to speak and attests with the tap
                  button below, nothing pretends to listen or record. */}
              <p className="text-center text-base font-bold text-ink">{t("sayItPractice")}</p>
              {step.micLabel && <p className="text-center text-sm font-bold text-ink">{step.micLabel}</p>}
            </>
          ) : (
            /* Truthful unavailable state (Design Program Spec 3 §2): names the
               thing ("I can't hear you on this device"), never the learner's
               fault, alternate activity is the primary CTA. No retry, mic
               support on this device is static, and a retry that can never
               succeed would be a false hope. Ops evidence flows through
               onVoiceUnsupported (fired once upstream), so the card carries no
               duplicate onEvidence here. The CTA keeps the brand violet: a
               primary action never takes the tutor accent. */
            <UnavailableCard
              compact
              className="w-full"
                icon={<Mic aria-hidden="true" />}
              toolName={t("states.voiceTitle")}
              body={t("states.voiceSub")}
              alternateLabel={t("states.voiceCta")}
              onAlternate={() => typeInputRef.current?.focus()}
              announce={`${t("states.voiceTitle")} ${t("states.voiceSub")}`}
            />
          )}

          {/* Tap counts too, an attestation, always available, never second-class. */}
          <button
            ref={tapAttestRef}
            type="button"
            disabled={awaitingNext}
            onClick={() => onAnswer({ saidAloud: true }, attestMode)}
            className={cn(
              "inline-flex min-h-[44px] items-center rounded-pill border border-subtle bg-white px-4 text-sm font-extrabold text-ink hover:bg-surface disabled:opacity-60",
              FOCUS_RING,
            )}
            style={ringStyle(tutor.color)}
          >
            {t("speakFallback")}
          </button>
          <p className="max-w-[340px] text-center text-xs font-bold" style={{ color: INK_SOFT }}>{t("speakTapNote", { tutor: tutor.name })}</p>
        </>
      )}

      {/* Equal-status type path, always rendered, never gated behind the mic
          and never unmounted by the mode choice. */}
      <form onSubmit={sendTyped} className="flex w-full items-center gap-2">
        <input
          ref={typeInputRef}
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          disabled={awaitingNext}
          placeholder={t("typeInstead")}
          aria-label={t("typeInstead")}
          className={cn(
            "min-w-0 flex-1 rounded-pill border border-subtle bg-white px-4 font-rounded text-ink outline-none placeholder:text-[#6B6459] focus-visible:ring-[3px]",
            largeText ? "h-14 text-lg" : "h-12 text-base",
          )}
          style={ringStyle(tutor.color)}
        />
        <button
          type="submit"
          disabled={awaitingNext || !typed.trim()}
          aria-label={t("send")}
          className={cn(
            "grid size-12 shrink-0 place-items-center rounded-full bg-gradient-primary text-white shadow-purple disabled:opacity-50",
            FOCUS_RING,
          )}
          style={ringStyle(tutor.color)}
        >
          <Send className="size-[18px]" aria-hidden />
        </button>
      </form>
      {!awaitingNext && typed.trim().length > 0 && (
        <WordPredictionBar
          value={typed}
          onChange={(next) => {
            setTyped(next);
            setDictated(false);
            typeInputRef.current?.focus();
          }}
          contextText={[step.prompt, modelHidden ? null : step.micSeed].filter(Boolean).join(" ")}
          disabled={awaitingNext}
          idPrefix={`speak-wp-${step.id}`}
          className="w-full"
        />
      )}

      {/* True of this panel: there is no timer anywhere in it, and no attempt
          is ever counted. Only shown where the learner is actually trying. */}
      {speakUsable && (
        <p className="text-center text-sm font-bold" style={{ color: INK_SOFT }}>{t("echo.noTimers")}</p>
      )}
      <p className="text-center text-xs font-bold" style={{ color: INK_SOFT }}>{t("speakOrType")}</p>
    </div>
  );
}
