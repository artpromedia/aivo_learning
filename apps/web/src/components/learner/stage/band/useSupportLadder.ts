"use client";

/**
 * The band support ladder — the one place the 6–12 band interfaces get
 * their "you are not alone" behaviour (design package
 * `Band Activities 6-12.dc.html`, `miss()` / `landed()` / `support()`):
 *
 *  - miss #1  → the scene's `nudge` auto-arrives as a 💡 hint card and the
 *               retry stays open. No penalty framing, no red, no timer.
 *  - miss #2  → solve-together: the scene's `another` arrives as
 *               "Let's do it together — {another}" with the 🤝 together
 *               tone, and the activity completes so the learner moves on.
 *  - right    → ⭐ the scene's `win`; after two misses it lands in the
 *               together tone instead ("Together we got it. {win}").
 *  - I'm stuck → walks 💡 hint → 🔄 another → 💜 encouragement.
 *
 * Correctness is the SERVER's (C03). The interface renders a
 * `ClientSceneSpec` — no expected values, no tolerance, no missing corner —
 * so `landed` submits the raw response and renders the verdict that comes
 * back: `incorrect` → miss #1 (retry, no advance), `support` → solve-together
 * (quarter credit, advance), `correct`/`accepted` → the win. No verdict
 * (offline / transport failure) → the work is shown as awaiting
 * verification: never a win, never a miss, retry offered.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import type { ClientSceneSpec, SceneResponse } from "@aivo/content-pack";
import type { AnswerResponse } from "@aivo/lesson-shell";

/** The three rungs of the "I'm stuck" walk (design `stuck()`). */
export type BandHelpRung = "hint" | "another" | "encourage";

export interface BandHelpCard {
  rung: BandHelpRung;
  icon: string;
  text: string;
}

export type BandFeedbackTone = "miss" | "support" | "win" | "unverified";

export interface BandFeedback {
  tone: BandFeedbackTone;
  icon: string;
  message: string;
  /** Support and win both end the activity — the shell owns the Next button. */
  canNext: boolean;
  /** unverified only: resend the same response. */
  retry?: () => void;
}

/** What the server said about a landed response, from the interface's point of view. */
export type BandLanding = "right" | "wrong" | "unverified";

/** The verdict a submission resolves with (null = none landed). */
export type BandSubmitResult = Pick<AnswerResponse, "result" | "reveal" | "feedback"> | null;

export interface SupportLadder {
  /** Help revealed so far, in arrival order. */
  cards: BandHelpCard[];
  feedback: BandFeedback | null;
  /** Wrong submissions so far (drives the miss → solve-together step). */
  attempts: number;
  /** Rungs revealed that count as help (encouragement never does). */
  hintsUsed: number;
  /** True once the activity landed (win or solve-together): interfaces lock. */
  resolved: boolean;
  /** True while a response is on the wire awaiting the server's verdict: interfaces lock. */
  pending: boolean;
  /** "I'm stuck": hint → another → encouragement. Emits stage_help_request. */
  stuck: () => void;
  /**
   * A wrong move that is not a whole answer (a mis-tapped grid point).
   * Counts an attempt and auto-reveals the hint, but never completes the
   * activity — completion always goes through a judged `landed` response.
   */
  miss: (message?: string) => void;
  /**
   * Submit a scene response for SERVER grading, then run the ladder from
   * the verdict. Resolves "right" / "wrong" / "unverified" (no verdict).
   */
  landed: (response: SceneResponse, opts?: { wrongMessage?: string }) => Promise<BandLanding>;
}

export interface UseSupportLadderInput {
  scene: ClientSceneSpec;
  onSubmit: (
    response: { sceneResponse: SceneResponse },
    opts: { hintsUsed: number },
  ) => Promise<BandSubmitResult | void> | BandSubmitResult | void;
  onLearnerEvent?: (type: string, payload: Record<string, string | number | boolean>) => void;
  sound?: { cue: (name: "pick" | "snap" | "tap" | "tick" | "soft" | "chime" | "win") => void };
}

const RUNG_ICON: Record<BandHelpRung, string> = { hint: "💡", another: "🔄", encourage: "💜" };
/** Rung index on the learner-event stream, matching StageScene's help(). */
const RUNG_INDEX: Record<BandHelpRung, number> = { hint: 0, another: 1, encourage: 2 };

export function useSupportLadder({ scene, onSubmit, onLearnerEvent, sound }: UseSupportLadderInput): SupportLadder {
  const t = useTranslations("learner.lesson.stage.band");

  const [cards, setCards] = React.useState<BandHelpCard[]>([]);
  const [feedback, setFeedback] = React.useState<BandFeedback | null>(null);
  const [attempts, setAttempts] = React.useState(0);
  const [hintsUsed, setHintsUsed] = React.useState(0);
  const [resolved, setResolved] = React.useState(false);
  const [pending, setPending] = React.useState(false);
  const pendingRef = React.useRef(false);

  // Every branch decides off refs so two taps inside one React batch can
  // never both read "attempts: 0" and both land as miss #1.
  const attemptsRef = React.useRef(0);
  const hintsRef = React.useRef(0);
  const resolvedRef = React.useRef(false);
  const cardsRef = React.useRef<BandHelpCard[]>([]);
  const shownRef = React.useRef<Record<BandHelpRung, boolean>>({ hint: false, another: false, encourage: false });

  const emit = React.useCallback(
    (type: string, payload: Record<string, string | number | boolean> = {}) => {
      onLearnerEvent?.(type, { sceneId: scene.sceneId, ...payload });
    },
    [onLearnerEvent, scene.sceneId],
  );

  /**
   * Reveal one rung. A rung the scene never authored is skipped (marked
   * shown) so the walk keeps moving instead of dead-ending on a tap.
   * Returns the rung actually revealed.
   */
  const reveal = React.useCallback(
    (from: BandHelpRung): BandHelpRung => {
      const shown = shownRef.current;
      const order: BandHelpRung[] = ["hint", "another", "encourage"];
      const text: Record<BandHelpRung, string | undefined> = {
        hint: scene.nudge,
        another: scene.another,
        encourage: t("stuckEncourage"),
      };
      for (let i = order.indexOf(from); i < order.length; i++) {
        const rung = order[i];
        const line = text[rung];
        shown[rung] = true;
        if (!line) continue; // a rung the scene never authored: keep walking
        if (rung === "encourage" && cardsRef.current.some((c) => c.rung === "encourage")) return "encourage";
        const card: BandHelpCard = { rung, icon: RUNG_ICON[rung], text: line };
        cardsRef.current = [...cardsRef.current, card];
        setCards(cardsRef.current);
        // Encouragement is not help — it never charges a hint.
        if (rung !== "encourage") {
          hintsRef.current += 1;
          setHintsUsed(hintsRef.current);
        }
        return rung;
      }
      return "encourage";
    },
    [scene.another, scene.nudge, t],
  );

  const stuck = React.useCallback(() => {
    if (resolvedRef.current) return;
    const shown = shownRef.current;
    const next: BandHelpRung = !shown.hint ? "hint" : !shown.another ? "another" : "encourage";
    const revealed = reveal(next);
    sound?.cue("tap");
    emit("stage_help_request", { rung: RUNG_INDEX[revealed] });
  }, [emit, reveal, sound]);

  const miss = React.useCallback(
    (message?: string) => {
      if (resolvedRef.current) return;
      attemptsRef.current += 1;
      setAttempts(attemptsRef.current);
      // The scene's nudge arrives on its own after the first miss — the
      // learner never has to ask for the thing they already needed.
      if (!shownRef.current.hint) {
        reveal("hint");
        emit("scaffold_applied", { reason: "wrong_answer_auto_hint", rung: 0 });
      }
      setFeedback({ tone: "miss", icon: "🌱", message: message ?? scene.oops ?? t("notYet"), canNext: false });
      sound?.cue("soft");
    },
    [emit, reveal, scene.oops, sound, t],
  );

  /** Solve-together: the alternate representation, then completion (the server's call). */
  const solveTogether = React.useCallback(() => {
    attemptsRef.current += 1;
    setAttempts(attemptsRef.current);
    if (!shownRef.current.hint) reveal("hint");
    if (!shownRef.current.another) reveal("another");
    resolvedRef.current = true;
    setResolved(true);
    setFeedback({
      tone: "support",
      icon: "🤝",
      message: scene.another ? t("solveTogether", { another: scene.another }) : t("solveTogetherPlain"),
      canNext: true,
    });
    sound?.cue("chime");
  }, [reveal, scene.another, sound, t]);

  const landed = React.useCallback(
    async (response: SceneResponse, opts?: { wrongMessage?: string }): Promise<BandLanding> => {
      if (resolvedRef.current || pendingRef.current) return "unverified";
      pendingRef.current = true;
      setPending(true);
      // The raw response goes up — every check, not only a winning one —
      // and the SERVER's ladder (wrong#1 → retry, wrong#2 → support) is
      // what the learner is shown. Nothing is judged here.
      let verdict: BandSubmitResult = null;
      try {
        verdict = (await onSubmit({ sceneResponse: response }, { hintsUsed: hintsRef.current })) ?? null;
      } catch {
        verdict = null;
      } finally {
        pendingRef.current = false;
        setPending(false);
      }
      if (!verdict) {
        // Awaiting verification: saved here, checked when the server can be
        // reached. Not a miss, not a win, nothing credited.
        setFeedback({
          tone: "unverified",
          icon: "📡",
          message: t("unverified"),
          canNext: false,
          retry: () => void landed(response, opts),
        });
        sound?.cue("soft");
        return "unverified";
      }
      const ok = verdict.result !== "incorrect" && verdict.result !== "support";
      emit("stage_answer_submit", { verdict: verdict.result, attempts: attemptsRef.current + (ok ? 0 : 1) });

      if (ok) {
        resolvedRef.current = true;
        setResolved(true);
        const win = scene.win ?? t("winFallback");
        // Two misses in: this was a team effort and the copy says so.
        const together = attemptsRef.current >= 2;
        setFeedback({
          tone: together ? "support" : "win",
          icon: together ? "🤝" : "⭐",
          message: together ? t("togetherWin", { win }) : win,
          canNext: true,
        });
        sound?.cue("win");
        return "right";
      }

      if (verdict.result === "support") solveTogether();
      else miss(opts?.wrongMessage);
      return "wrong";
    },
    [emit, miss, onSubmit, scene, solveTogether, sound, t],
  );

  return { cards, feedback, attempts, hintsUsed, resolved, pending, stuck, miss, landed };
}
