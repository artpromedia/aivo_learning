"use client";

/**
 * FractionLine — the flagship `fracline` band interface ported from the
 * Curriculum design handoff (`AivoStageCurriculum.dc.html`, scene key
 * `fracline`): a number line from 0 to 1 cut into
 * `scene.bandActivity.denominator` equal parts. The learner taps the tick
 * where numerator/denominator lives, hop arcs count the hops from zero,
 * and a check confirms the pick.
 *
 * Correctness is the SERVER's (C03): the shared support ladder
 * (`useSupportLadder.landed`) submits the raw response and renders the
 * verdict that comes back — this interface renders a `ClientSceneSpec`
 * with no target, no tolerance and no win/nudge copy, and never judges.
 * Never heuristic, never a model.
 *
 * Wrong = soft treatment only: a motion-safe wiggle on the tapped tick,
 * the scene's `oops` copy in the one aria-live status line, work stays on
 * the board, retry allowed. Miss #1 auto-reveals the SERVER's nudge
 * (`revealHint`) and miss #2 opens solve-together with the SERVER's
 * another-way and revealed answer — both live on the host's support rail.
 * No red, no timers, no buzzers.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import type { ClientSceneSpec } from "@aivo/content-pack/client";
import type { TutorShellIdentity } from "@aivo/lesson-shell/client";
import { REGISTER_PROFILES, registerFallbackForContentBand, type AgeBand } from "@aivo/learner-ui/presentation";
import { cn } from "@/lib/cn";
import { FOCUS_RING, ringStyle } from "../../lesson-shell/identity";
import type { SupportLadder } from "./useSupportLadder";

export interface FractionLineProps {
  scene: ClientSceneSpec;
  register?: AgeBand;
  tutor: TutorShellIdentity;
  awaitingNext: boolean;
  sound: {
    cue: (name: "pick" | "snap" | "tap" | "tick" | "soft" | "chime" | "win") => void;
    count: (n: number) => void;
    note: (freq: number) => void;
  };
  ladder: SupportLadder;
}

/** Vertical center of the number line inside the 190px track region (px). */
const LINE_CENTER = 98;

export function FractionLine({ scene, register, tutor, awaitingNext, sound, ladder }: FractionLineProps) {
  const t = useTranslations("learner.lesson.stage.band");

  const activity = scene.bandActivity?.kind === "fracline" ? scene.bandActivity : null;
  const denominator = activity?.denominator ?? 4;
  const numerator = activity?.numerator ?? 1;
  // An equivalence item names the fraction in its own denominator while the
  // line is cut into `denominator` parts; the badge shows the fraction to
  // place, never the tick that answers it.
  const shownDenominator = activity?.displayDenominator ?? denominator;

  const [selected, setSelected] = React.useState(-1);
  const [wrongTick, setWrongTick] = React.useState(-1);
  const [status, setStatus] = React.useState<string>(() => scene.greet ?? scene.prompt);
  // D01 §1: a verdict the HOST landed for the response this interface sent
  // and never saw verified (the reconnect resend of the same attempt key)
  // is shown here exactly as this interface's own landing would show it.
  const hostLandingSeq = ladder.hostLanding?.seq ?? 0;
  React.useEffect(() => {
    if (ladder.hostLanding) setStatus(ladder.hostLanding.message);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hostLandingSeq]);
  const wrongTimerRef = React.useRef<number | null>(null);

  React.useEffect(
    () => () => {
      if (wrongTimerRef.current !== null) window.clearTimeout(wrongTimerRef.current);
    },
    [],
  );

  const quiet = REGISTER_PROFILES[register ?? registerFallbackForContentBand(scene.band)].quietMotion;

  if (!activity) return null;

  const locked = ladder.resolved || awaitingNext || ladder.pending;
  const hops = Math.max(selected, 0);
  const stepPercent = 100 / denominator;

  const tapTick = (index: number) => {
    if (locked) return;
    setSelected(index);
    setWrongTick(-1);
    sound.cue("tap");
    // Count the hops from zero out loud (0 hops = no count).
    if (index > 0) window.setTimeout(() => sound.count(index), 110);
  };

  const confirmTick = () => {
    if (selected < 0 || locked) return;
    const wrongMessage = scene.oops ?? t("missTick", { index: selected, total: denominator });
    const before = status;
    setStatus(t("checking"));
    void ladder.landed({ value: selected }, { wrongMessage }).then((landing) => {
      if (landing === "dropped") {
        // Not sent (a response is already on the wire): nothing was checked,
        // so the line goes back to what it said (fix 4 — never a stuck "Checking…").
        setStatus(before);
        return;
      }
      if (landing === "right") {
        setStatus(ladder.serverFeedback() ?? scene.prompt);
        return;
      }
      if (landing === "unverified") {
        setStatus(ladder.unverifiedMessage);
        return;
      }
      missTreatment(wrongMessage, selected);
    });
  };

  const missTreatment = (wrongMessage: string, tick: number) => {
    // Soft treatment: oops copy + motion-safe wiggle; the pick stays on
    // the board and the learner can retry. The ladder owns the verdict cue.
    setStatus(wrongMessage);
    setWrongTick(tick);
    if (wrongTimerRef.current !== null) window.clearTimeout(wrongTimerRef.current);
    wrongTimerRef.current = window.setTimeout(() => setWrongTick(-1), 500);
  };

  const askNudge = () => {
    if (locked) return;
    void ladder.stuck();
  };

  return (
    <div className="w-full">
      <div
        className="relative w-full overflow-hidden rounded-lg p-5 sm:p-8"
        style={{
          background: quiet
            ? "linear-gradient(160deg,#020617,#0F172A 55%,#1E1B4B)"
            : "linear-gradient(160deg,#1E1B4B,#3730A3 55%,#4338CA)",
        }}
      >
        {/* tutor accent glow */}
        <div
          aria-hidden
          className="pointer-events-none absolute -top-16 right-[8%] size-[260px] rounded-full opacity-20"
          style={{ background: tutor.color, filter: "blur(110px)" }}
        />

        <div className="relative flex flex-col gap-5">
          {/* "Place this fraction N/D" badge (design line 349) */}
          <div
            className="mx-auto flex max-w-full flex-wrap items-center justify-center gap-3.5 rounded-lg px-5 py-3 text-center motion-safe:animate-pop-in"
            style={{ background: "rgba(255,255,255,.95)", backdropFilter: "blur(8px)", boxShadow: "0 12px 28px rgba(2,6,23,.35)" }}
          >
            <span className={cn("font-extrabold uppercase tracking-[.08em] text-slate-500", quiet ? "text-xs" : "text-sm")}>
              {t("placeFraction")}
            </span>
            <span className="sr-only">{`${numerator}/${shownDenominator}`}</span>
            <span aria-hidden className={cn("flex flex-col items-center font-heading font-bold leading-[1.05] text-slate-900", quiet ? "text-xl" : "text-2xl")}>
              <span>{numerator}</span>
              <span className="my-[2px] h-[3px] w-[26px] rounded-sm bg-slate-900" />
              <span>{shownDenominator}</span>
            </span>
          </div>

          {/* number line track */}
          <div
            role="group"
            aria-label={t("a11yLine", { total: denominator })}
            className="relative mx-auto w-full max-w-[760px]"
            style={{ height: 190 }}
          >
            <div className="absolute inset-x-10 inset-y-0">
              {/* baseline */}
              <div
                aria-hidden
                className="absolute left-0 right-0 rounded-sm"
                style={{ top: LINE_CENTER - 2, height: 5, background: "rgba(255,255,255,.85)" }}
              />

              {/* hop arcs — one per hop counted so far (decorative; the chip below carries the count) */}
              {Array.from({ length: hops }, (_, j) => (
                <div
                  key={`hop-${j}`}
                  aria-hidden
                  className="absolute motion-safe:animate-pop-in"
                  style={{
                    left: `calc(${j * stepPercent}% + 5px)`,
                    width: `calc(${stepPercent}% - 10px)`,
                    top: LINE_CENTER - 36,
                    height: 34,
                    border: "3px solid #FDE68A",
                    borderBottom: "none",
                    borderRadius: "999px 999px 0 0",
                    opacity: 0.9,
                  }}
                />
              ))}

              {/* tick marks (visual; ends taller, design line 355) */}
              {Array.from({ length: denominator + 1 }, (_, i) => {
                const end = i === 0 || i === denominator;
                return (
                  <div
                    key={`tick-${i}`}
                    aria-hidden
                    className="absolute"
                    style={{
                      left: `${i * stepPercent}%`,
                      top: end ? LINE_CENTER - 20 : LINE_CENTER - 13,
                      width: 3,
                      height: end ? 40 : 26,
                      marginLeft: -1.5,
                      background: "rgba(255,255,255,.85)",
                    }}
                  />
                );
              })}

              {/* tick tap targets — 64px circles centered on the line */}
              {Array.from({ length: denominator + 1 }, (_, i) => {
                const isSelected = selected === i;
                return (
                  <button
                    key={`tap-${i}`}
                    type="button"
                    aria-label={t("a11yTick", { index: i, total: denominator })}
                    aria-pressed={isSelected}
                    disabled={locked}
                    onClick={() => tapTick(i)}
                    className={cn(
                      "absolute z-[2] rounded-full",
                      isSelected ? "bg-white/30" : "bg-white/10 hover:bg-white/20",
                      wrongTick === i && "fracline-wiggle",
                      FOCUS_RING,
                    )}
                    style={{
                      ...ringStyle(tutor.color),
                      left: `${i * stepPercent}%`,
                      top: LINE_CENTER - 32,
                      width: 64,
                      height: 64,
                      marginLeft: -32,
                      border: isSelected ? "3px solid rgba(255,255,255,.95)" : "2px dashed rgba(255,255,255,.45)",
                      // Soft treatment: brief dim (works with reduced motion too).
                      opacity: wrongTick === i ? 0.7 : 1,
                      transition: "background .18s ease, border-color .18s ease, opacity .18s ease",
                    }}
                  />
                );
              })}

              {/* end labels 0 and 1 (design lines 357–358) */}
              {[0, 1].map((n) => (
                <span
                  key={`end-${n}`}
                  className={cn("absolute -translate-x-1/2 font-heading font-semibold text-white", quiet ? "text-lg" : "text-2xl")}
                  style={{ left: `${n * 100}%`, top: LINE_CENTER + 26 }}
                >
                  {n}
                </span>
              ))}

              {/* marker flag above the tapped tick (design lines 362–367) */}
              {selected >= 0 && (
                <div
                  aria-hidden
                  className="absolute z-[3] -translate-x-1/2"
                  style={{ left: `${selected * stepPercent}%`, top: LINE_CENTER - 84 }}
                >
                  <div className="flex flex-col items-center gap-[2px] motion-safe:animate-pop-in">
                    <span
                      className="flex h-9 min-w-[52px] items-center justify-center rounded-lg px-2 font-heading text-lg font-bold text-white"
                      style={{ background: tutor.color }}
                    >
                      {selected}/{denominator}
                    </span>
                    <span
                      className="h-0 w-0"
                      style={{
                        borderLeft: "8px solid transparent",
                        borderRight: "8px solid transparent",
                        borderTop: `10px solid ${tutor.color}`,
                      }}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* hops chip + nudge + check */}
          <div className="flex flex-wrap items-center justify-center gap-3">
            <span
              className={cn("flex h-11 items-center rounded-pill border px-4 font-extrabold text-white", quiet ? "text-xs" : "text-sm")}
              style={{ background: "rgba(255,255,255,.12)", borderColor: "rgba(255,255,255,.22)" }}
            >
              {t("hopsCounted", { count: hops })}
            </span>
            {/* "Hint" always offers the SERVER ladder (the wire scene carries no nudge to gate on). */}
            <button
              type="button"
              disabled={locked}
              onClick={askNudge}
              className={cn("h-12 rounded-pill bg-white px-5 font-heading font-semibold", quiet ? "text-base" : "text-lg", FOCUS_RING)}
              style={{ ...ringStyle(tutor.color), color: tutor.color, opacity: locked ? 0.55 : 1 }}
            >
              {t("hint")}
            </button>
            <button
              type="button"
              disabled={selected < 0 || locked}
              onClick={confirmTick}
              className={cn("h-12 rounded-pill px-6 font-heading font-semibold text-white", quiet ? "text-base" : "text-lg", FOCUS_RING)}
              style={{
                ...ringStyle(tutor.color),
                background: "linear-gradient(135deg,var(--brand-600),#9333EA)",
                opacity: selected < 0 || locked ? 0.55 : 1,
              }}
            >
              {t("check")}
            </button>
          </div>

          {/* coach — the one aria-live status line; scene copy verbatim */}
          <div className="mx-auto flex max-w-[560px] items-start gap-2">
            <img
              src="/assets/cloud-coach.png"
              alt=""
              aria-hidden
              width={quiet ? 24 : 28}
              height={quiet ? 24 : 28}
              className="shrink-0 rounded-full object-contain"
            />
            <div
              aria-live="polite"
              className={cn("rounded-[18px_18px_18px_4px] px-3.5 py-2.5 font-bold leading-relaxed text-slate-800", quiet ? "text-sm" : "text-base")}
              style={{ background: "rgba(255,255,255,.95)", backdropFilter: "blur(8px)" }}
            >
              {status}
            </div>
          </div>
        </div>

        {/* gentle wiggle, gated the motion-safe way (skipped under reduced motion) */}
        <style>{`@media (prefers-reduced-motion: no-preference){.fracline-wiggle{animation:fracline-wiggle .4s ease}}@keyframes fracline-wiggle{0%,100%{transform:translateX(0)}25%{transform:translateX(-5px)}50%{transform:translateX(4px)}75%{transform:translateX(-3px)}}`}</style>
      </div>
    </div>
  );
}
