"use client";

/**
 * CodeGrid — Pixel's code-grid / debug primitive: arrow chips build a
 * plan (scene.code.seed pre-fills debug scenes), tapping a chip removes
 * it, "Go" runs the plan deterministically at the robot step cadence.
 * The board comes from scene.code.grid ({w,h,start,goal} — [col,row],
 * origin top-left) when authored, else the original 5×4 fallback.
 * Every run submits the RAW PLAN for server grading (C03): the robot
 * animation is interaction feedback from the same shared simulation the
 * server runs (`simulateCodePlan`), and the verdict that comes back is what
 * lands — a miss is framed as "check the plan" (the scene's oops copy),
 * NEVER "you failed"; solve-together arrives from the server's ladder. The
 * plan stays for editing after every run. No verdict (offline) → the run is
 * awaiting verification, never a win.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Play, type LucideIcon } from "lucide-react";
import { STAGE_MOTION } from "@aivo/brand";
import { codeGridOf, simulateCodePlan, type ClientSceneSpec, type CodeDirection, type CodeGrid as CodeGridSpec } from "@aivo/content-pack/client";
import type { AnswerResponse, TutorShellIdentity } from "@aivo/lesson-shell/client";
import { cn } from "@/lib/cn";
import { isAnswerNotSent, type AnswerNotSent } from "@/lib/lesson-shell/answerOutcome";
import { FOCUS_RING, ringStyle } from "../lesson-shell/identity";

export interface CodeGridProps {
  /** The wire scene: the board and the seed plan are the stimulus; there is no key. */
  scene: ClientSceneSpec;
  tutor: TutorShellIdentity;
  awaitingNext: boolean;
  sound: {
    cue: (name: "pick" | "snap" | "tap" | "tick" | "soft" | "chime" | "win") => void;
    count: (n: number) => void;
    note: (freq: number) => void;
  };
  /** Submit the raw plan for SERVER grading; resolves with the verdict (null = none landed). */
  onSubmit: (
    response: { sceneResponse: Record<string, unknown> },
    opts: { hintsUsed: number },
  ) => Promise<CodeGridVerdict | AnswerNotSent | null | void> | void;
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
   * like a verdict from the grid's own run, but only while the grid holds
   * an unverified plan — applied once per attempt key, never over a
   * verdict already rendered from its own promise.
   */
  hostVerdict?: { attemptKey: string; verdict: CodeGridVerdict } | null;
  /**
   * D01 §1: the host's sync card shows the DEFINITIVE refusal with the
   * shell's exit; "Go" then stays closed so a run cannot loop into the
   * same refusal (the plan stays on the board for editing).
   */
  hostUnavailable?: boolean;
  /**
   * D01 §1: the learner edited the plan that was sent and never verified:
   * the host forgets the resend so neither "Try again" nor the reconnect
   * sends a plan the learner walked away from.
   */
  onDiscardUnverified?: () => void;
  /**
   * D01 §1 (fix 4): the HOST has a send of this step's attempt on the wire
   * (its own reconnect resend of the held plan): "Go" stays closed until
   * that verdict lands, so a run can never be refused as "busy" and the
   * verdict is always rendered here. Editing stays open — an edit is
   * "change my answer" and the host forgets the resend (`discardAttempt`).
   */
  hostPending?: boolean;
}

/** The verdict fields the grid renders (win = `feedback`, wrong = `revealHint`, together = `revealAnotherWay`). */
export type CodeGridVerdict = Pick<AnswerResponse, "result" | "feedback"> & Partial<Pick<AnswerResponse, "revealHint" | "revealAnotherWay">>;

/** One support rung the SERVER served. */
export interface StuckSupport {
  kind: string;
  text: string;
}

type Dir = CodeDirection;
const DIRS: Array<{ dir: Dir; icon: LucideIcon; key: string }> = [
  { dir: "u", icon: ArrowUp, key: "dirUp" },
  { dir: "d", icon: ArrowDown, key: "dirDown" },
  { dir: "l", icon: ArrowLeft, key: "dirLeft" },
  { dir: "r", icon: ArrowRight, key: "dirRight" },
];

export function CodeGrid({ scene, tutor, awaitingNext, sound, onSubmit, onStuck, online, hostVerdict, hostUnavailable, onDiscardUnverified, hostPending }: CodeGridProps) {
  const t = useTranslations("learner.lesson.stage.band");
  const tStage = useTranslations("learner.lesson.stage");
  // Board from the scene when authored (design: Pixel 4×4, start [0,3],
  // goal [2,1]); the shared default board otherwise — the very same one the
  // server simulates the submitted plan on.
  const grid: CodeGridSpec = codeGridOf(scene);
  const [plan, setPlan] = React.useState<Dir[]>(() => scene.code?.seed ?? []);
  const [robo, setRobo] = React.useState<[number, number]>(() => [grid.start[0], grid.start[1]]);
  const [running, setRunning] = React.useState(false);
  const [hintsUsed, setHintsUsed] = React.useState(0);
  const [coachLine, setCoachLine] = React.useState(() => scene.greet ?? scene.prompt);
  const resolvedRef = React.useRef(false);
  const timersRef = React.useRef<number[]>([]);
  /** A plan that was sent and got no verdict: kept on the board, the same run resends it. */
  const [unverified, setUnverified] = React.useState<Dir[] | null>(null);
  const goRef = React.useRef<HTMLButtonElement | null>(null);

  React.useEffect(() => () => timersRef.current.forEach((id) => window.clearTimeout(id)), []);

  // D01 §1: what "not checked yet" says depends on WHY — an online loss
  // invites another run now, an offline one waits for the connection, and a
  // definitive refusal (the card's "unavailable" + exit) offers no rerun.
  const unverifiedCopy = hostUnavailable ? tStage("unverifiedOnline") : online === true ? t("unverifiedOnline") : t("unverified");
  React.useEffect(() => {
    if (unverified) setCoachLine(unverifiedCopy);
  }, [unverified, unverifiedCopy]);
  // Fix 4 (verify-3 F3): on an ONLINE loss "Go" (the same run resends the
  // held plan) IS the retry control for the retryable sync failure — the
  // host card renders nothing for a scene-owned loss — so focus lands on it
  // once per held plan, as the host card does for the failures it owns.
  React.useEffect(() => {
    if (!unverified || online !== true || hostUnavailable) return;
    const go = goRef.current;
    if (!go || go.disabled) return;
    go.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unverified]);

  /** Render a landed verdict — from the grid's own run or the host's resend of the same plan. */
  const renderVerdict = (verdict: CodeGridVerdict) => {
    setUnverified(null);
    if (verdict.result === "incorrect") {
      // Bug framing: the plan needs a change — never "you failed". The
      // nudge, when it arrives, is the SERVER's revealed hint.
      setCoachLine(scene.oops || verdict.revealHint || scene.prompt);
      sound.cue("soft");
      return;
    }
    resolvedRef.current = true;
    if (verdict.result === "support") {
      const another = verdict.revealAnotherWay;
      setCoachLine(another ? t("solveTogether", { another }) : t("solveTogetherPlain"));
      sound.cue("chime");
      return;
    }
    // The scene's win line is the verdict's feedback (never on the wire scene).
    setCoachLine(verdict.feedback);
    sound.cue("win");
  };

  /** Send the raw plan; render whatever the server says. `rerun`: this run resends a plan held as unverified. */
  const submitPlan = (ran: Dir[], rerun = false) => {
    setUnverified(null);
    setCoachLine(t("checking"));
    void Promise.resolve(onSubmit({ sceneResponse: { plan: ran } }, { hintsUsed }))
      .then((verdict) => {
        if (isAnswerNotSent(verdict)) {
          // Refused by the host (busy / advanced): not offline, nothing to
          // show. A rerun the host refused because ITS resend of the same
          // plan is still on the wire keeps the plan unverified, so the
          // verdict that resend lands is rendered here (`hostVerdict`).
          if (rerun) {
            setUnverified(ran);
            return;
          }
          setCoachLine(scene.prompt);
          return;
        }
        if (!verdict) {
          // Sent, no verdict landed: awaiting verification. The plan stays
          // for editing or another run; nothing is credited.
          setUnverified(ran);
          setCoachLine(unverifiedCopy);
          return;
        }
        renderVerdict(verdict);
      })
      .catch(() => {
        setUnverified(ran);
        setCoachLine(unverifiedCopy);
      });
  };

  // D01 §1: a verdict the HOST landed for the plan this grid is holding as
  // unverified (the hook's reconnect resend of the same attempt key) renders
  // exactly like one from the grid's own run — once per attempt key, and only
  // while an unverified plan is held (never over a verdict already rendered
  // from the grid's own promise, never while its own rerun is on the wire,
  // since `submitPlan` clears the held plan first).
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

  /** Editing a plan that was sent and never verified is "change my answer": the host forgets the resend. */
  const discardUnverified = () => {
    if (!unverifiedRef.current) return;
    setUnverified(null);
    setCoachLine(scene.prompt);
    onDiscardUnverified?.();
  };

  const addStep = (dir: Dir) => {
    if (awaitingNext || running || plan.length >= 12) return;
    sound.cue("tap");
    discardUnverified();
    setPlan((p) => [...p, dir]);
  };
  const removeStep = (index: number) => {
    if (awaitingNext || running) return;
    sound.cue("pick");
    discardUnverified();
    setPlan((p) => p.filter((_, i) => i !== index));
  };

  const run = () => {
    if (awaitingNext || running || plan.length === 0 || resolvedRef.current || hostUnavailable || hostPending) return;
    setRunning(true);
    setRobo(grid.start);
    setCoachLine(t("running"));
    // The robot walks the shared simulation's path (uncredited feedback);
    // the plan itself is what goes to the server.
    const ran = [...plan];
    // D01 §1: a rerun of a plan held as unverified. If the HOST's resend of
    // that same plan lands while the robot is still walking, its verdict is
    // rendered by the host seam above and this run must NOT submit again —
    // the hook has released the attempt key by then, so a second send would
    // be scored as a second attempt.
    const rerun = unverifiedRef.current !== null;
    const hostKeyAtRun = appliedHostKeyRef.current;
    const { path } = simulateCodePlan(scene, ran);
    ran.forEach((_dir, i) => {
      timersRef.current.push(
        window.setTimeout(() => {
          setRobo(path[i + 1]);
          sound.cue("tap");
          if (i === ran.length - 1) {
            timersRef.current.push(
              window.setTimeout(() => {
                setRunning(false);
                if (rerun && appliedHostKeyRef.current !== hostKeyAtRun) return;
                submitPlan(ran, rerun);
              }, STAGE_MOTION.robotStepMs),
            );
          }
        }, STAGE_MOTION.robotStepMs * (i + 1)),
      );
    });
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
    <div className="rounded-lg p-5" style={{ background: "linear-gradient(180deg,#111827,#1F2937)" }}>
      <p aria-live="polite" role="status" className="mb-4 text-base font-bold text-white/90">
        {coachLine}
      </p>
      <div
        className="mx-auto grid w-fit gap-1.5"
        style={{ gridTemplateColumns: `repeat(${grid.w}, auto)` }}
        role="img"
        aria-label={t("a11yCodeGrid", { x: grid.goal[0] + 1, y: grid.goal[1] + 1 })}
      >
        {Array.from({ length: grid.w * grid.h }, (_, i) => {
          const x = i % grid.w;
          const y = Math.floor(i / grid.w);
          const isRobo = robo[0] === x && robo[1] === y;
          const isGoal = grid.goal[0] === x && grid.goal[1] === y;
          return (
            <span
              key={i}
              className="grid size-14 place-items-center rounded-md text-2xl"
              style={{ background: "rgba(255,255,255,.08)", border: "1px solid rgba(255,255,255,.15)", transition: `all ${STAGE_MOTION.robotStepMs}ms ease` }}
              aria-hidden
            >
              {isRobo ? "🤖" : isGoal ? "⭐" : ""}
            </span>
          );
        })}
      </div>
      <div className="mt-4 flex min-h-[52px] flex-wrap items-center justify-center gap-1.5" role="group" aria-label={t("planLabel")}>
        <span className="mr-1 text-xs font-extrabold uppercase tracking-wider text-white/60">{t("planLabel")}</span>
        {plan.map((dir, i) => {
          const meta = DIRS.find((d) => d.dir === dir)!;
          return (
            <button
              key={`${i}-${dir}`}
              type="button"
              disabled={awaitingNext || running}
              aria-label={t("a11yRemoveStep", { n: i + 1, dir: t(meta.key) })}
              onClick={() => removeStep(i)}
              className={cn("grid size-11 place-items-center rounded-md bg-white/90 text-xl active:scale-95", FOCUS_RING)}
              style={ringStyle(tutor.color)}
            >
              <meta.icon className="size-4" aria-hidden />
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
            className={cn("grid size-12 place-items-center rounded-lg border-2 text-xl active:scale-95", FOCUS_RING)}
            style={{ borderColor: "rgba(255,255,255,.3)", background: "rgba(255,255,255,.12)", ...ringStyle(tutor.color) }}
          >
            <d.icon className="size-4" aria-hidden />
          </button>
        ))}
        <button
          ref={goRef}
          type="button"
          disabled={awaitingNext || running || plan.length === 0 || !!hostUnavailable || !!hostPending}
          data-testid="code-grid-go"
          onClick={run}
          className={cn("h-12 rounded-pill px-7 font-heading text-lg font-semibold text-white disabled:opacity-50", FOCUS_RING)}
          style={{ background: tutor.color, ...ringStyle(tutor.color) }}
        >
          <Play className="me-1 inline size-4" aria-hidden /> {t("go")}
        </button>
        <button type="button" onClick={nudge} className={cn("h-11 rounded-pill bg-white/15 px-4 text-sm font-extrabold text-white", FOCUS_RING)} style={ringStyle(tutor.color)}>
          {t("hint")}
        </button>
      </div>
    </div>
  );
}
