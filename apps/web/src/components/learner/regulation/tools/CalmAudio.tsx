"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { CloudRain, Music, Play, Square, Waves, type LucideIcon } from "lucide-react";
import { LearnerUiIcon } from "@/components/learner/LearnerUiIcon";
import { useMediaFlag } from "@/hooks/useMediaFlag";
import { ToolPanel } from "./ToolPanel";

/**
 * Calm sounds (design handoff D5, board 3b: "Rain, waves, hum").
 *
 * NOTHING PLAYS BY ITSELF. The tool opens silent, every sound needs a press,
 * and leaving the tool stops it. That is the no-autoplay rule the whole
 * learner surface keeps, and it matters most here.
 *
 * THE SOUND IS REAL AND IT IS LOCAL. There are no audio files in this repo,
 * and shipping a play button that plays nothing would be exactly the fake
 * state this redesign exists to remove. So the three sounds are synthesised
 * on the device with the Web Audio API: filtered noise for rain, the same
 * noise under a slow swell for waves, two low tones for the hum. No asset, no
 * network, no CDN. It works in flight mode because there is nothing to fetch.
 *
 * EVERY SOUND HAS A WRITTEN EQUIVALENT. Each choice carries a caption that
 * describes the sound in words, and a moving picture that carries its rhythm,
 * so a learner who cannot hear it, has the volume off, or is on a device with
 * no audio still gets the thing itself rather than a broken control. When the
 * browser has no Web Audio at all the play control is not rendered, and the
 * surface says plainly that sound is unavailable here instead of offering a
 * button that would do nothing.
 *
 * The rhythm picture is keyframed only inside a no-preference block; with
 * reduced motion it holds still and the caption carries the whole meaning.
 */

const SOUND_IDS = ["rain", "waves", "hum"] as const;
type SoundId = (typeof SOUND_IDS)[number];

const SOUND_ICON: Record<SoundId, LucideIcon> = { rain: CloudRain, waves: Waves, hum: Music };

type AudioCtor = typeof AudioContext;

/** The Web Audio constructor this browser has, or null. Never throws. */
function audioCtor(): AudioCtor | null {
  try {
    if (typeof window === "undefined") return null;
    const w = window as unknown as { AudioContext?: AudioCtor; webkitAudioContext?: AudioCtor };
    return w.AudioContext ?? w.webkitAudioContext ?? null;
  } catch {
    return null;
  }
}

/** Two seconds of noise, looped. Cheap, and it never repeats audibly. */
function noiseBuffer(ctx: AudioContext): AudioBuffer {
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 2), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  return buffer;
}

interface PlayingSound {
  stop: () => void;
}

/**
 * Start one sound. Returns a stop handle, or null when this device cannot
 * play it, which the caller reports honestly rather than hiding.
 */
function startSound(id: SoundId): PlayingSound | null {
  const Ctor = audioCtor();
  if (!Ctor) return null;
  try {
    const ctx = new Ctor();
    const out = ctx.createGain();
    out.gain.value = 0;
    out.connect(ctx.destination);
    const nodes: { stop?: () => void }[] = [];

    if (id === "hum") {
      for (const hz of [110, 165]) {
        const osc = ctx.createOscillator();
        osc.type = "sine";
        osc.frequency.value = hz;
        const g = ctx.createGain();
        g.gain.value = 0.5;
        osc.connect(g).connect(out);
        osc.start();
        nodes.push({ stop: () => osc.stop() });
      }
    } else {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer(ctx);
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = id === "rain" ? 1200 : 520;
      src.connect(filter).connect(out);
      if (id === "waves") {
        // A slow swell in and out, the shape of a wave rather than a beat.
        const lfo = ctx.createOscillator();
        lfo.frequency.value = 0.09;
        const depth = ctx.createGain();
        depth.gain.value = 0.35;
        lfo.connect(depth).connect(out.gain);
        lfo.start();
        nodes.push({ stop: () => lfo.stop() });
      }
      src.start();
      nodes.push({ stop: () => src.stop() });
    }

    // Fade in, so nothing ever arrives as a jolt.
    const target = id === "hum" ? 0.05 : 0.12;
    out.gain.setValueAtTime(0, ctx.currentTime);
    out.gain.linearRampToValueAtTime(target, ctx.currentTime + 1.2);

    let stopped = false;
    return {
      stop() {
        if (stopped) return;
        stopped = true;
        try {
          out.gain.cancelScheduledValues(ctx.currentTime);
          out.gain.setValueAtTime(out.gain.value, ctx.currentTime);
          out.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.4);
        } catch {
          /* the ramp is a courtesy: closing below is what actually stops it */
        }
        window.setTimeout(() => {
          for (const n of nodes) {
            try {
              n.stop?.();
            } catch {
              /* already stopped */
            }
          }
          void ctx.close().catch(() => {});
        }, 450);
      },
    };
  } catch {
    return null;
  }
}

export interface CalmAudioProps {
  onDone: () => void;
}

export function CalmAudio({ onDone }: CalmAudioProps) {
  const t = useTranslations("learner.calm");
  const reduceMotion = useMediaFlag("(prefers-reduced-motion: reduce)", false);
  const [choice, setChoice] = React.useState<SoundId>("rain");
  const [playing, setPlaying] = React.useState(false);
  const [audioFailed, setAudioFailed] = React.useState(false);
  const handleRef = React.useRef<PlayingSound | null>(null);
  // Resolved once, after mount, so the server pass and the first client pass
  // render the same markup.
  const [audioSupported, setAudioSupported] = React.useState<boolean | null>(null);
  React.useEffect(() => setAudioSupported(audioCtor() !== null), []);

  const stop = React.useCallback(() => {
    handleRef.current?.stop();
    handleRef.current = null;
    setPlaying(false);
  }, []);

  // Leaving the tool always stops the sound. Nothing keeps playing behind a
  // screen the learner has left.
  React.useEffect(() => () => handleRef.current?.stop(), []);

  const play = (id: SoundId) => {
    stop();
    const handle = startSound(id);
    if (!handle) {
      setAudioFailed(true);
      return;
    }
    handleRef.current = handle;
    setAudioFailed(false);
    setPlaying(true);
  };

  const pick = (id: SoundId) => {
    setChoice(id);
    if (playing) play(id);
  };

  const cellBase =
    "flex min-h-[84px] flex-1 flex-col items-center justify-center gap-1 rounded-2xl border-2 px-3 py-3 text-base font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2";

  return (
    <ToolPanel title={t("sounds.title")} emoji={<LearnerUiIcon name="music" />} doneLabel={t("done")} onDone={onDone}>
      <style>{`@media (prefers-reduced-motion: no-preference){@keyframes calmSoundRhythm{0%,100%{transform:scaleY(.35)}50%{transform:scaleY(1)}}}`}</style>

      <div className="flex flex-wrap justify-center gap-2.5" role="group" aria-label={t("sounds.pickAria")}>
        {SOUND_IDS.map((id) => {
          const selected = choice === id;
          return (
            <button
              key={id}
              type="button"
              aria-pressed={selected}
              onClick={() => pick(id)}
              className={
                selected
                  ? `${cellBase} border-primary-light bg-brand-wash text-violet-900`
                  : `${cellBase} border-subtle bg-white text-ink hover:bg-surface`
              }
            >
              <span aria-hidden className="leading-none">
                {React.createElement(SOUND_ICON[id], { className: "size-6" })}
              </span>
              {t(`sounds.${id}.label`)}
            </button>
          );
        })}
      </div>

      {/* The caption: the sound, in words. Always present, playing or not. */}
      <p className="mt-4 text-base font-semibold text-muted">{t(`sounds.${choice}.caption`)}</p>

      {/* The visual equivalent: the same rhythm as a picture. */}
      <div
        data-testid="sound-rhythm"
        data-motion={reduceMotion ? "still" : "moving"}
        aria-hidden
        className="mx-auto mt-4 flex h-16 w-full max-w-[300px] items-end justify-center gap-1.5"
      >
        {[0, 1, 2, 3, 4, 5, 6].map((i) => (
          <span
            key={i}
            className="w-4 rounded-full bg-gradient-primary"
            style={
              reduceMotion
                ? { height: 20 + ((i * 11) % 34) }
                : {
                    height: 56,
                    transformOrigin: "bottom",
                    animation: `calmSoundRhythm calc(var(--dur-xslow) * ${choice === "hum" ? 5 : 3}) ease-in-out ${i * 0.18}s infinite`,
                  }
            }
          />
        ))}
      </div>

      {audioSupported === false || audioFailed ? (
        <p data-testid="sound-unavailable" className="mt-4 text-sm font-bold text-muted">
          {t("sounds.noAudio")}
        </p>
      ) : audioSupported === true ? (
        <button
          type="button"
          onClick={() => (playing ? stop() : play(choice))}
          aria-pressed={playing}
          className="mt-5 inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl bg-gradient-primary px-8 py-3 font-heading text-lg font-semibold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          {playing ? <Square className="size-4" aria-hidden /> : <Play className="size-4" aria-hidden />}
          {playing ? t("sounds.stop") : t("sounds.play")}
        </button>
      ) : null}

      <p role="status" aria-live="polite" className="mt-3 text-sm font-bold text-muted-faint">
        {playing ? t("sounds.playingNow") : t("sounds.silent")}
      </p>
    </ToolPanel>
  );
}
