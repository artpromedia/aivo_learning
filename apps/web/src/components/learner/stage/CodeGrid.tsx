"use client";

/**
 * CodeGrid — Pixel's code-grid / debug primitive: arrow chips build a
 * plan (scene.code.seed pre-fills debug scenes), tapping a chip removes
 * it, "Go" runs the plan deterministically at the robot step cadence.
 * Robo reaching the star submits the goal; a miss is framed as "check
 * the plan" (the scene's oops copy) — NEVER "you failed". The plan stays
 * for editing after every run.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { STAGE_MOTION } from "@aivo/brand";
import type { SceneSpec } from "@aivo/content-pack";
import type { TutorShellIdentity } from "@aivo/lesson-shell";
import { cn } from "@/lib/cn";
import { FOCUS_RING, ringStyle } from "../lesson-shell/identity";

export interface CodeGridProps {
  scene: SceneSpec;
  tutor: TutorShellIdentity;
  awaitingNext: boolean;
  sound: {
    cue: (name: "pick" | "snap" | "tap" | "tick" | "soft" | "chime" | "win") => void;
    count: (n: number) => void;
    note: (freq: number) => void;
  };
  onSubmit: (response: { sceneResponse: Record<string, unknown> }, opts: { hintsUsed: number }) => void;
}

type Dir = "u" | "d" | "l" | "r";
const COLS = 5;
const ROWS = 4;
const START: [number, number] = [0, 0]; // bottom-left (x, y up)
const GOAL: [number, number] = [2, 2];
const DIRS: Array<{ dir: Dir; arrow: string; key: string }> = [
  { dir: "u", arrow: "⬆️", key: "dirUp" },
  { dir: "d", arrow: "⬇️", key: "dirDown" },
  { dir: "l", arrow: "⬅️", key: "dirLeft" },
  { dir: "r", arrow: "➡️", key: "dirRight" },
];

function stepFrom([x, y]: [number, number], dir: Dir): [number, number] {
  const next: [number, number] =
    dir === "u" ? [x, y + 1] : dir === "d" ? [x, y - 1] : dir === "l" ? [x - 1, y] : [x + 1, y];
  return [Math.max(0, Math.min(COLS - 1, next[0])), Math.max(0, Math.min(ROWS - 1, next[1]))];
}

export function CodeGrid({ scene, tutor, awaitingNext, sound, onSubmit }: CodeGridProps) {
  const t = useTranslations("learner.lesson.stage.band");
  const [plan, setPlan] = React.useState<Dir[]>(() => scene.code?.seed ?? []);
  const [robo, setRobo] = React.useState<[number, number]>(START);
  const [running, setRunning] = React.useState(false);
  const [hintsUsed, setHintsUsed] = React.useState(0);
  const [coachLine, setCoachLine] = React.useState(() => scene.greet ?? scene.prompt);
  const submittedRef = React.useRef(false);
  const timersRef = React.useRef<number[]>([]);

  React.useEffect(() => () => timersRef.current.forEach((id) => window.clearTimeout(id)), []);

  const addStep = (dir: Dir) => {
    if (awaitingNext || running || plan.length >= 12) return;
    sound.cue("tap");
    setPlan((p) => [...p, dir]);
  };
  const removeStep = (index: number) => {
    if (awaitingNext || running) return;
    sound.cue("pick");
    setPlan((p) => p.filter((_, i) => i !== index));
  };

  const run = () => {
    if (awaitingNext || running || plan.length === 0 || submittedRef.current) return;
    setRunning(true);
    setRobo(START);
    setCoachLine(t("running"));
    let position = START;
    plan.forEach((dir, i) => {
      timersRef.current.push(
        window.setTimeout(() => {
          position = stepFrom(position, dir);
          setRobo(position);
          sound.cue("tap");
          if (i === plan.length - 1) {
            timersRef.current.push(
              window.setTimeout(() => {
                setRunning(false);
                const reached = position[0] === GOAL[0] && position[1] === GOAL[1];
                if (reached) {
                  submittedRef.current = true;
                  onSubmit({ sceneResponse: { reachedGoal: true } }, { hintsUsed });
                } else {
                  // Bug framing: the plan needs a change — never "you failed".
                  setCoachLine(scene.oops || scene.nudge || scene.prompt);
                  sound.cue("soft");
                }
              }, STAGE_MOTION.robotStepMs),
            );
          }
        }, STAGE_MOTION.robotStepMs * (i + 1)),
      );
    });
  };

  const nudge = () => {
    if (scene.nudge) setCoachLine(scene.nudge);
    setHintsUsed((h) => h + 1);
    sound.cue("tap");
  };

  return (
    <div className="rounded-[22px] p-5" style={{ background: "linear-gradient(180deg,#111827,#1F2937)" }}>
      <p aria-live="polite" role="status" className="mb-4 text-[15px] font-bold text-white/90">
        {coachLine}
      </p>
      <div className="mx-auto grid w-fit grid-cols-5 gap-1.5" role="img" aria-label={t("a11yCodeGrid", { x: GOAL[0] + 1, y: GOAL[1] + 1 })}>
        {Array.from({ length: ROWS * COLS }, (_, i) => {
          const x = i % COLS;
          const y = ROWS - 1 - Math.floor(i / COLS);
          const isRobo = robo[0] === x && robo[1] === y;
          const isGoal = GOAL[0] === x && GOAL[1] === y;
          return (
            <span
              key={i}
              className="grid size-14 place-items-center rounded-[10px] text-[26px]"
              style={{ background: "rgba(255,255,255,.08)", border: "1px solid rgba(255,255,255,.15)", transition: `all ${STAGE_MOTION.robotStepMs}ms ease` }}
              aria-hidden
            >
              {isRobo ? "🤖" : isGoal ? "⭐" : ""}
            </span>
          );
        })}
      </div>
      <div className="mt-4 flex min-h-[52px] flex-wrap items-center justify-center gap-1.5" role="group" aria-label={t("planLabel")}>
        <span className="mr-1 text-[12px] font-extrabold uppercase tracking-wider text-white/60">{t("planLabel")}</span>
        {plan.map((dir, i) => {
          const meta = DIRS.find((d) => d.dir === dir)!;
          return (
            <button
              key={`${i}-${dir}`}
              type="button"
              disabled={awaitingNext || running}
              aria-label={t("a11yRemoveStep", { n: i + 1, dir: t(meta.key) })}
              onClick={() => removeStep(i)}
              className={cn("grid size-11 place-items-center rounded-[10px] bg-white/90 text-[20px] active:scale-95", FOCUS_RING)}
              style={ringStyle(tutor.color)}
            >
              {meta.arrow}
            </button>
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
        {DIRS.map((d) => (
          <button
            key={d.dir}
            type="button"
            disabled={awaitingNext || running}
            aria-label={t("a11yAddStep", { dir: t(d.key) })}
            onClick={() => addStep(d.dir)}
            className={cn("grid size-12 place-items-center rounded-[12px] border-2 text-[22px] active:scale-95", FOCUS_RING)}
            style={{ borderColor: "rgba(255,255,255,.3)", background: "rgba(255,255,255,.12)", ...ringStyle(tutor.color) }}
          >
            {d.arrow}
          </button>
        ))}
        <button
          type="button"
          disabled={awaitingNext || running || plan.length === 0}
          onClick={run}
          className={cn("h-12 rounded-pill px-7 font-heading text-[17px] font-semibold text-white disabled:opacity-50", FOCUS_RING)}
          style={{ background: tutor.color, ...ringStyle(tutor.color) }}
        >
          ▶ {t("go")}
        </button>
        <button type="button" onClick={nudge} className={cn("h-11 rounded-pill bg-white/15 px-4 text-[13.5px] font-extrabold text-white", FOCUS_RING)} style={ringStyle(tutor.color)}>
          {t("hint")}
        </button>
      </div>
    </div>
  );
}
