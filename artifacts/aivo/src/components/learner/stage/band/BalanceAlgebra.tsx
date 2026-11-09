"use client";

/**
 * BalanceAlgebra — the flagship `balance` band interface from the
 * Curriculum design handoff: x + leftUnits = rightUnits on a balance
 * scale. Tapping a one-tile removes one from BOTH pans (the scale can
 * never unbalance — legality is structural, not scolded); when x stands
 * alone the learner locks in x = remaining right count. Deterministic
 * throughout (GROUNDRULES): the confirm goes through the shared support
 * ladder, which judges it against the scene's `values` answer with the
 * same rule the server re-runs.
 *
 * Note on the ladder: keeping the pans paired makes a wrong confirm
 * unreachable here by construction — the miss → solve-together rungs are
 * wired all the same (a scene may author a different balance), and the
 * host's "I'm stuck" walk is the affordance this interface leans on.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import type { ClientSceneSpec } from "@aivo/content-pack/client";
import type { TutorShellIdentity } from "@aivo/lesson-shell/client";
import { REGISTER_PROFILES, registerFallbackForContentBand, type AgeBand } from "@aivo/learner-ui/presentation";
import { cn } from "@/lib/cn";
import { FOCUS_RING, ringStyle } from "../../lesson-shell/identity";
import type { SupportLadder } from "./useSupportLadder";

export interface BalanceAlgebraProps {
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

export function BalanceAlgebra({ scene, register, tutor, awaitingNext, sound, ladder }: BalanceAlgebraProps) {
  const t = useTranslations("learner.lesson.stage.band");
  const activity = scene.bandActivity?.kind === "balance" ? scene.bandActivity : null;
  const startLeft = activity?.leftUnits ?? 3;
  const startRight = activity?.rightUnits ?? 7;

  const [removed, setRemoved] = React.useState(0);
  const [status, setStatus] = React.useState(() => scene.greet ?? scene.prompt);
  // D01 §1: a verdict the HOST landed for the response this interface sent
  // and never saw verified (the reconnect resend of the same attempt key)
  // is shown here exactly as this interface's own landing would show it.
  const hostLandingSeq = ladder.hostLanding?.seq ?? 0;
  React.useEffect(() => {
    if (ladder.hostLanding) setStatus(ladder.hostLanding.message);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hostLandingSeq]);

  const left = startLeft - removed;
  const right = startRight - removed;
  const xAlone = left === 0;
  const quiet = REGISTER_PROFILES[register ?? registerFallbackForContentBand(scene.band)].quietMotion;
  const locked = ladder.resolved || awaitingNext || ladder.pending;

  const removeOne = () => {
    if (locked || xAlone) return;
    sound.cue("snap");
    const next = removed + 1;
    setRemoved(next);
    const nowLeft = startLeft - next;
    setStatus(
      nowLeft === 0
        ? t("xAlone", { value: startRight - next })
        : t("balanceReads", { left: nowLeft, right: startRight - next }),
    );
  };

  const confirm = () => {
    if (locked || !xAlone) return;
    const before = status;
    setStatus(t("checking"));
    void ladder.landed({ values: { x: right } }).then((landing) => {
      if (landing === "dropped") {
        setStatus(before); // not sent (already pending): nothing was checked (fix 4)
        return;
      }
      if (landing === "right") setStatus(ladder.serverFeedback() ?? scene.prompt);
      else if (landing === "unverified") setStatus(ladder.unverifiedMessage);
      else setStatus(scene.oops ?? t("notYet"));
    });
  };

  const nudge = () => {
    if (locked) return;
    void ladder.stuck();
  };

  const pan = (units: number, hasX: boolean, side: "left" | "right") => (
    <div className="flex min-h-[120px] w-[220px] flex-wrap content-end items-end justify-center gap-1.5 rounded-b-lg border-2 border-t-0 p-3" style={{ borderColor: "rgba(255,255,255,.35)", background: "rgba(255,255,255,.08)" }}>
      {hasX && (
        <span className="grid h-12 w-14 place-items-center rounded-md font-heading text-xl font-bold text-white" style={{ background: tutor.color }} aria-label={t("a11yXBlock")}>
          x
        </span>
      )}
      {Array.from({ length: units }, (_, i) => (
        <button
          key={i}
          type="button"
          disabled={locked || xAlone}
          aria-label={t("a11yRemoveOne")}
          onClick={removeOne}
          className={cn("grid size-11 place-items-center rounded-md bg-white font-heading text-lg font-bold text-slate-900 shadow-sm active:scale-95", FOCUS_RING)}
          style={ringStyle(tutor.color)}
        >
          1
        </button>
      ))}
      <span className="sr-only">{side === "left" ? t("a11yLeftPan", { units }) : t("a11yRightPan", { units })}</span>
    </div>
  );

  return (
    <div className="rounded-lg p-5" style={{ background: "linear-gradient(180deg,#0F172A,#1E293B)" }}>
      <p aria-live="polite" role="status" className={cn("mb-4 font-bold text-white/90", quiet ? "text-sm" : "text-base")}>
        {status}
      </p>
      {/* the beam stays level always — removals are paired by construction.
          The row pans on narrow phones instead of squeezing the pans. */}
      <div className="overflow-x-auto">
      <div className="mx-auto flex max-w-full flex-wrap items-end justify-center gap-6 sm:gap-8">
        <div className="flex flex-col items-center">
          <div className="mb-1 h-1.5 w-[240px] rounded-pill" style={{ background: "rgba(255,255,255,.5)" }} aria-hidden />
          {pan(left, true, "left")}
        </div>
        <div className="mb-10 grid size-12 place-items-center rounded-full border-2 font-heading text-xl font-bold text-white" style={{ borderColor: "rgba(255,255,255,.4)" }} aria-hidden>
          =
        </div>
        <div className="flex flex-col items-center">
          <div className="mb-1 h-1.5 w-[240px] rounded-pill" style={{ background: "rgba(255,255,255,.5)" }} aria-hidden />
          {pan(right, false, "right")}
        </div>
      </div>
      </div>
      <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
        <span className="max-w-full font-heading text-lg font-semibold text-amber-200 [overflow-wrap:anywhere]" role="status">
          x + {left} = {right}
        </span>
        <button type="button" onClick={nudge} className={cn("h-11 rounded-pill bg-white/15 px-4 text-sm font-extrabold text-white", FOCUS_RING)} style={ringStyle(tutor.color)}>
          {t("hint")}
        </button>
        {xAlone && (
          <button
            type="button"
            disabled={locked}
            onClick={confirm}
            className={cn("h-12 rounded-pill px-6 font-heading text-lg font-semibold text-white motion-safe:animate-pop-in", FOCUS_RING)}
            style={{ background: tutor.color, ...ringStyle(tutor.color) }}
          >
            {t("confirmX", { value: right })}
          </button>
        )}
      </div>
    </div>
  );
}
