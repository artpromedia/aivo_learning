"use client";

/**
 * RhythmPads — the AllTutors rhythm primitive: "Hear the beat" plays the
 * scene's echo pattern (pads light in order at the beat step; voices from
 * scene.pads when authored, SPECS §4 fallback set otherwise), then the
 * learner echoes it back. A wrong-order tap gets
 * the gentle wiggle + the scene's oops copy, the pattern replays, and
 * the echo resets — never a red X. Sound off stays fully playable: the
 * lights carry the beat.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { Headphones } from "lucide-react";
import { STAGE_MOTION, STAGE_PAD_FREQS } from "@aivo/brand";
import type { ClientSceneSpec } from "@aivo/content-pack/client";
import type { AnswerResponse, TutorShellIdentity } from "@aivo/lesson-shell/client";
import { cn } from "@/lib/cn";
import { isAnswerNotSent, type AnswerNotSent } from "@/lib/lesson-shell/answerOutcome";
import { FOCUS_RING, ringStyle } from "../lesson-shell/identity";

export interface RhythmPadsProps {
  /** The wire scene: the beat (`answer.pattern`) is the stimulus the learner hears, never a hidden key. */
  scene: ClientSceneSpec;
  tutor: TutorShellIdentity;
  awaitingNext: boolean;
  sound: {
    cue: (name: "pick" | "snap" | "tap" | "tick" | "soft" | "chime" | "win") => void;
    count: (n: number) => void;
    note: (freq: number) => void;
  };
  /**
   * Submit the raw echo for SERVER grading; resolves with the verdict, or
   * null when none landed (offline). The pads never credit themselves.
   */
  onSubmit: (
    response: { sceneResponse: Record<string, unknown> },
    opts: { hintsUsed: number },
  ) => Promise<RhythmPadsVerdict | AnswerNotSent | null | void> | void;
  /**
   * "I'm stuck" (C03): the SERVER's next support rung for this step — it
   * records the hint level the credit rule runs on and returns the stored
   * scene's nudge. The wire scene carries no nudge / another / win copy.
   */
  onStuck?: () => Promise<StuckSupport | null | void> | StuckSupport | null | void;
  /**
   * D01 §1: the host's connectivity. `true` → a lost response is an ONLINE
   * loss and the coach line says so ("we couldn't sync it … when you're
   * ready"); otherwise the offline copy ("back online"). Absent (older
   * hosts / tests) → the offline copy as before.
   */
  online?: boolean;
  /**
   * D01 §1: the verdict the HOST landed for this step's last attempt (the
   * hook's reconnect resend of the same attempt key). Rendered exactly
   * like a verdict from the pads' own submission, but only while the pads
   * hold an unverified echo — a verdict already rendered from their own
   * promise is never applied twice, and each attempt key is applied once.
   */
  hostVerdict?: { attemptKey: string; verdict: RhythmPadsVerdict } | null;
  /**
   * D01 §1: the host's sync card shows the DEFINITIVE refusal (the server
   * owning the session answered and will answer the same way again) with
   * the shell's exit; the pads then keep the echo on the board but offer
   * no "Send it again" into the same refusal.
   */
  hostUnavailable?: boolean;
  /**
   * D01 §1 (fix 4): the HOST has a send of this step's attempt on the wire
   * (its own reconnect resend of the held echo): "Send it again" is
   * disabled until that verdict lands, so a tap can never be refused as
   * "busy" and the verdict is always rendered here.
   */
  hostPending?: boolean;
}

/** The verdict fields the pads render (win = `feedback`, wrong = `revealHint`). */
export type RhythmPadsVerdict = Pick<AnswerResponse, "result" | "feedback"> & Partial<Pick<AnswerResponse, "revealHint" | "revealAnotherWay">>;

/** One support rung the SERVER served. */
export interface StuckSupport {
  kind: string;
  text: string;
}

/** A resolved pad voice: face, learner-visible name, tone frequency. */
interface PadVoice {
  emoji: string;
  label: string;
  freq: number;
}

/** Fallback voices for scenes without `pads` (labels are i18n keys). */
const FALLBACK_PADS = [
  { emoji: "🥁", key: "padDrum" },
  { emoji: "👏", key: "padClap" },
  { emoji: "🔔", key: "padBell" },
] as const;

export function RhythmPads({ scene, tutor, awaitingNext, sound, onSubmit, onStuck, online, hostVerdict, hostUnavailable, hostPending }: RhythmPadsProps) {
  const t = useTranslations("learner.lesson.stage.band");
  const tStage = useTranslations("learner.lesson.stage");
  const pattern = React.useMemo(
    () => (scene.answer.kind === "echo" ? scene.answer.pattern : []),
    [scene.answer],
  );
  // Pad voices from the scene when authored (design: drum 180 / clap 420 /
  // bell 880), else the STAGE_PAD_FREQS fallback set. Sound-off mode stays
  // fully playable either way — the lights carry the beat.
  const voices: PadVoice[] = React.useMemo(
    () =>
      scene.pads?.length
        ? scene.pads.map((pad) => ({ emoji: pad.emoji, label: pad.label, freq: pad.freq }))
        : FALLBACK_PADS.map((pad, i) => ({
            emoji: pad.emoji,
            label: t(pad.key),
            freq: STAGE_PAD_FREQS[i % STAGE_PAD_FREQS.length],
          })),
    [scene.pads, t],
  );

  const [lit, setLit] = React.useState(-1);
  const [playing, setPlaying] = React.useState(false);
  const [echoed, setEchoed] = React.useState<number[]>([]);
  const [wrongPad, setWrongPad] = React.useState(-1);
  const [hintsUsed, setHintsUsed] = React.useState(0);
  const [coachLine, setCoachLine] = React.useState(() => scene.greet ?? scene.prompt);
  /** An echo that was sent and got no verdict: kept on the board, resent on demand. */
  const [unverified, setUnverified] = React.useState<number[] | null>(null);
  const submittedRef = React.useRef(false);
  const timersRef = React.useRef<number[]>([]);
  const retryRef = React.useRef<HTMLButtonElement | null>(null);

  // D01 §1: what "not checked yet" says depends on WHY — an online loss
  // invites a resend now, an offline one waits for the connection, and a
  // definitive refusal (the card's "unavailable" + exit) offers no resend.
  const unverifiedCopy = hostUnavailable ? tStage("unverifiedOnline") : online === true ? t("unverifiedOnline") : t("unverified");
  React.useEffect(() => {
    if (unverified) setCoachLine(unverifiedCopy);
  }, [unverified, unverifiedCopy]);
  // Fix 4 (verify-3 F3): on an ONLINE loss the pads' own "Send it again" IS
  // the retry control for the retryable sync failure (the host card renders
  // nothing for a scene-owned loss), so focus lands on it once per held
  // echo — the same rule the host card follows. Offline the reconnect
  // resends by itself and focus stays put; a definitive refusal has no button.
  React.useEffect(() => {
    if (!unverified || online !== true || hostUnavailable) return;
    const retry = retryRef.current;
    if (!retry || retry.disabled) return;
    retry.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unverified]);

  /** Render a landed verdict — from the pads' own submission or the host's resend of the same echo. */
  const renderVerdict = (verdict: RhythmPadsVerdict) => {
    setUnverified(null);
    // Wrong: the oops line, else the SERVER's revealed nudge. Right: the
    // scene's win line arrives as the verdict's feedback.
    setCoachLine(verdict.result === "incorrect" ? scene.oops || verdict.revealHint || scene.prompt : verdict.feedback);
    if (verdict.result === "incorrect") {
      submittedRef.current = false;
      setEchoed([]);
    }
  };

  /** The full echo is the raw snapshot; the server decides and credits. `resend`: "Send it again" of the held echo. */
  const submitEcho = (echo: number[], resend = false) => {
    submittedRef.current = true;
    setUnverified(null);
    setCoachLine(t("checking"));
    void Promise.resolve(onSubmit({ sceneResponse: { echoed: echo } }, { hintsUsed }))
      .then((verdict) => {
        if (isAnswerNotSent(verdict)) {
          // Refused by the host (busy / advanced): not offline; the echo
          // stays. A resend the host refused because ITS resend of the same
          // echo is still on the wire keeps the echo unverified, so the
          // verdict that resend lands is rendered here (`hostVerdict`).
          if (resend) {
            setUnverified(echo);
            return;
          }
          submittedRef.current = false;
          setCoachLine(scene.prompt);
          return;
        }
        if (!verdict) {
          // Sent, no verdict landed: awaiting verification, never a win. The
          // echo stays lit on the board and "Send it again" resends it.
          setUnverified(echo);
          setCoachLine(unverifiedCopy);
          return;
        }
        renderVerdict(verdict);
      })
      .catch(() => {
        setUnverified(echo);
        setCoachLine(unverifiedCopy);
      });
  };

  // D01 §1: a verdict the HOST landed for the echo these pads are holding as
  // unverified (the hook's reconnect resend of the same attempt key) renders
  // exactly like one from the pads' own submission — once per attempt key,
  // and only while an unverified echo is held (never over a verdict already
  // rendered from the pads' own promise, never while their own resend is on
  // the wire, since `submitEcho` clears the held echo first).
  const renderVerdictRef = React.useRef(renderVerdict);
  renderVerdictRef.current = renderVerdict;
  const unverifiedRef = React.useRef(unverified);
  unverifiedRef.current = unverified;
  const appliedHostKeyRef = React.useRef<string | null>(null);
  const hostKey = hostVerdict?.attemptKey ?? null;
  React.useEffect(() => {
    if (!hostVerdict || !hostKey || appliedHostKeyRef.current === hostKey) return;
    appliedHostKeyRef.current = hostKey;
    if (!unverifiedRef.current) return;
    renderVerdictRef.current(hostVerdict.verdict);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hostKey]);

  React.useEffect(
    () => () => timersRef.current.forEach((id) => window.clearTimeout(id)),
    [],
  );

  const playPattern = React.useCallback(() => {
    if (playing) return;
    setPlaying(true);
    setEchoed([]);
    pattern.forEach((pad, i) => {
      timersRef.current.push(
        window.setTimeout(() => {
          setLit(pad);
          sound.note(voices[pad % voices.length].freq);
          timersRef.current.push(window.setTimeout(() => setLit(-1), STAGE_MOTION.beatStepMs - 120));
          if (i === pattern.length - 1) {
            timersRef.current.push(
              window.setTimeout(() => {
                setPlaying(false);
                setCoachLine(t("yourTurn"));
              }, STAGE_MOTION.beatStepMs),
            );
          }
        }, STAGE_MOTION.beatStepMs * i),
      );
    });
  }, [pattern, playing, sound, t, voices]);

  const tapPad = (pad: number) => {
    if (awaitingNext || playing || submittedRef.current) return;
    sound.note(voices[pad % voices.length].freq);
    setLit(pad);
    window.setTimeout(() => setLit(-1), 180);
    const position = echoed.length;
    if (pattern[position] === pad) {
      const next = [...echoed, pad];
      setEchoed(next);
      if (next.length === pattern.length) submitEcho(next);
      return;
    }
    // Wrong order: gentle wiggle, oops copy, replay, reset — never red.
    setWrongPad(pad);
    window.setTimeout(() => setWrongPad(-1), STAGE_MOTION.wrongWiggleMs);
    setCoachLine(scene.oops || scene.prompt);
    setEchoed([]);
    timersRef.current.push(window.setTimeout(playPattern, 900));
  };

  /** Ask the SERVER for the nudge: it records the rung, then returns the stored scene's line. */
  const nudge = () => {
    sound.cue("tap");
    setHintsUsed((h) => h + 1);
    void Promise.resolve(onStuck?.())
      .then((support) => {
        if (support?.text) setCoachLine(support.text);
      })
      .catch(() => {});
  };

  return (
    <div className="rounded-lg p-5" style={{ background: "linear-gradient(180deg,#4A044E,#701A75)" }}>
      <p aria-live="polite" role="status" className="mb-4 text-base font-bold text-white/90">
        {coachLine}
      </p>
      <div className="mb-4 flex items-center justify-center gap-2" aria-hidden>
        {pattern.map((pad, i) => (
          <span key={i} className="grid size-9 place-items-center rounded-full text-base" style={{ background: i < echoed.length ? "rgba(255,255,255,.9)" : "rgba(255,255,255,.15)" }}>
            {i < echoed.length ? voices[pad % voices.length].emoji : "·"}
          </span>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4">
        {voices.map((pad, i) => (
          <button
            key={`${i}-${pad.label}`}
            type="button"
            disabled={awaitingNext || playing}
            aria-label={t("a11yPad", { name: pad.label })}
            onClick={() => tapPad(i)}
            className={cn(
              "flex size-24 flex-col items-center justify-center gap-1 rounded-lg border-2 text-3xl transition active:scale-95",
              FOCUS_RING,
              wrongPad === i && "motion-safe:animate-wiggle",
            )}
            style={{
              borderColor: lit === i ? "#FDE68A" : "rgba(255,255,255,.35)",
              background: lit === i ? "rgba(255,255,255,.35)" : "rgba(255,255,255,.1)",
              boxShadow: lit === i ? "0 0 24px rgba(253,230,138,.5)" : undefined,
              ...ringStyle(tutor.color),
            }}
          >
            <span aria-hidden>{pad.emoji}</span>
            <span className="text-xs font-extrabold text-white/85">{pad.label}</span>
          </button>
        ))}
      </div>
      {unverified && !hostUnavailable && (
        <div className="mt-4 flex justify-center">
          <button
            ref={retryRef}
            type="button"
            disabled={awaitingNext || !!hostPending}
            data-testid="pads-retry-send"
            onClick={() => submitEcho(unverified, true)}
            className={cn("h-11 rounded-pill px-5 text-sm font-extrabold text-white disabled:opacity-60", FOCUS_RING)}
            style={{ background: tutor.color, ...ringStyle(tutor.color) }}
          >
            {t("retrySend")}
          </button>
        </div>
      )}
      <div className="mt-5 flex justify-center gap-2.5">
        <button
          type="button"
          disabled={awaitingNext || playing}
          onClick={playPattern}
          className={cn("h-12 rounded-pill px-6 font-heading text-base font-semibold text-white disabled:opacity-60", FOCUS_RING)}
          style={{ background: tutor.color, ...ringStyle(tutor.color) }}
        >
      <Headphones className="mr-1 inline size-4 align-text-bottom" aria-hidden /> {t("hearBeat")}
        </button>
        <button type="button" onClick={nudge} className={cn("h-12 rounded-pill bg-white/15 px-4 text-sm font-extrabold text-white", FOCUS_RING)} style={ringStyle(tutor.color)}>
          {t("hint")}
        </button>
      </div>
    </div>
  );
}
