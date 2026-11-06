"use client";

/**
 * The band support ladder — the one place the 6–12 band interfaces get
 * their "you are not alone" behaviour (design package
 * `Band Activities 6-12.dc.html`, `miss()` / `landed()` / `support()`):
 *
 *  - miss #1  → the nudge auto-arrives as a 💡 hint card and the retry
 *               stays open. No penalty framing, no red, no timer.
 *  - miss #2  → solve-together: the another-way line arrives as
 *               "Let's do it together — {another}" with the 🤝 together
 *               tone, and the activity completes so the learner moves on.
 *  - right    → ⭐ the win line; after two misses it lands in the together
 *               tone instead ("Together we got it. {win}").
 *  - I'm stuck → walks 💡 hint → 🔄 another → 💜 encouragement.
 *
 * Every one of those lines comes from the SERVER (C03 fix-3). The wire
 * scene carries no `nudge` / `another` / `win` — for the band scenes that
 * copy states the expected value — so: the win is the verdict's
 * `feedback`; the auto-nudge after a wrong check is the verdict's
 * `revealHint` (the server recorded hint level 1 with it); solve-together's
 * another-way is the verdict's `revealAnotherWay`; and "I'm stuck" asks the
 * server (`onStuck` → `hint_requested`), which records the rung before it
 * returns the stored scene's line. Hint CREDIT therefore rests on
 * server-recorded hint levels, not on the `hintsUsed` this hook reports.
 *
 * Correctness is the SERVER's (C03). The interface renders a
 * `ClientSceneSpec` — no expected values, no tolerance, no missing corner —
 * so `landed` submits the raw response and renders the verdict that comes
 * back: `incorrect` → miss #1 (retry, no advance), `support` → solve-together
 * (quarter credit, advance), `correct`/`accepted` → the win. No verdict
 * (sent, offline / transport failure) → the work is shown as awaiting
 * verification: never a win, never a miss, retry offered. A submission the
 * host REFUSED (another one still in flight, step already advanced) is
 * `dropped`: a no-op, never the offline copy. Solve-together renders the
 * server's `reveal` (the answer the stored scene holds) — the interface
 * never had it.
 */
import * as React from "react";
import { Handshake, Heart, Leaf, Lightbulb, RefreshCw, Star, WifiOff } from "lucide-react";
import type { ClientSceneSpec, SceneResponse } from "@aivo/content-pack/client";
import type { AnswerResponse, AnswerReveal } from "@aivo/lesson-shell/client";
import { isAnswerNotSent, type AnswerNotSent } from "@/lib/lesson-shell/answerOutcome";

/** The three rungs of the "I'm stuck" walk (design `stuck()`). */
export type BandHelpRung = "hint" | "another" | "encourage";

/** One support rung the SERVER served (`nextStuckSupport` kind + the stored step's text). */
export interface StuckSupport {
  kind: string;
  text: string;
}

export interface BandHelpCard {
  rung: BandHelpRung;
  icon: React.ReactNode;
  text: string;
}

export type BandFeedbackTone = "miss" | "support" | "win" | "unverified";

export interface BandFeedback {
  tone: BandFeedbackTone;
  icon: React.ReactNode;
  message: string;
  /** Support and win both end the activity — the shell owns the Next button. */
  canNext: boolean;
  /** unverified only: resend the same response. */
  retry?: () => void;
  /** support only: the SERVER's revealed answer, formatted for the learner (null = nothing to reveal). */
  revealed?: string | null;
}

/**
 * What happened to a landed response, from the interface's point of view:
 * the server said right / wrong; it was sent and no verdict landed
 * (`unverified`); or the host refused to send it (`dropped` — a no-op).
 */
export type BandLanding = "right" | "wrong" | "unverified" | "dropped";

/**
 * The verdict a submission resolves with (null = sent, none landed;
 * AnswerNotSent = refused). `revealHint` / `revealAnotherWay` are the
 * server's wrong-answer scaffolds (the stored scene's nudge / another way).
 */
export type BandSubmitResult =
  | (Pick<AnswerResponse, "result" | "reveal" | "feedback"> & Partial<Pick<AnswerResponse, "revealHint" | "revealAnotherWay">>)
  | AnswerNotSent
  | null;

/**
 * D01 §1: a verdict the HOST landed for the response this ladder was holding
 * as unverified (the hook's reconnect resend of the same attempt key), run
 * through the ladder exactly like the interface's own landing. `seq` grows
 * per application so an interface effect can react once; `message` is the
 * line the interface's own `.then` would have shown (the server's win, else
 * the miss copy it handed to `landed`).
 */
export interface BandHostLanding {
  seq: number;
  landing: Extract<BandLanding, "right" | "wrong">;
  message: string;
}

export interface SupportLadder {
  /** Help revealed so far, in arrival order. */
  cards: BandHelpCard[];
  feedback: BandFeedback | null;
  /**
   * D01 §1: the "not checked yet" line for the CURRENT situation — an online
   * loss invites a resend now, an offline one waits for the connection, a
   * definitive refusal (the host card's "unavailable" + exit) offers none.
   * Interfaces show it as their status for an `unverified` landing.
   */
  unverifiedMessage: string;
  /** D01 §1: the last verdict the HOST landed for a held unverified response (see `BandHostLanding`). */
  hostLanding: BandHostLanding | null;
  /** Wrong submissions so far (drives the miss → solve-together step). */
  attempts: number;
  /** Rungs revealed that count as help (encouragement never does). */
  hintsUsed: number;
  /** True once the activity landed (win or solve-together): interfaces lock. */
  resolved: boolean;
  /**
   * True while a response is on the wire awaiting the server's verdict —
   * the ladder's own send OR the host's resend of the held response
   * (`hostPending`, D01 §1 fix 4): interfaces lock and the rail's retry is
   * disabled, so no new answer can be sent (and dropped) in that window.
   */
  pending: boolean;
  /**
   * D01 §1 (fix 4): grows each time a response is sent and no verdict lands
   * (the `unverified` landing) — the rail moves focus to its "Send it
   * again" once per such loss while online.
   */
  unverifiedSeq: number;
  /**
   * "I'm stuck": asks the SERVER for the next rung (hint → another →
   * encouragement) and shows what it returned. Emits stage_help_request.
   */
  stuck: () => Promise<void>;
  /** The server's feedback line of the last landed verdict (the scene's win on a right answer), or null. */
  serverFeedback: () => string | null;
  /**
   * A wrong move that is not a whole answer (a mis-tapped grid point).
   * Counts an attempt and auto-reveals the hint, but never completes the
   * activity — completion always goes through a judged `landed` response.
   */
  miss: (message?: string) => void;
  /**
   * Submit a scene response for SERVER grading, then run the ladder from
   * the verdict. Resolves "right" / "wrong" / "unverified" (sent, no
   * verdict) / "dropped" (not sent: already pending or resolved).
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
  /**
   * The SERVER's next support rung for this step (`hint_requested`): records
   * the hint level where credit is computed and returns the stored scene's
   * nudge / another way. Absent or resolving null (offline) → encouragement
   * only, never authored copy the interface does not have.
   */
  onStuck?: () => Promise<StuckSupport | null | void> | StuckSupport | null | void;
  sound?: { cue: (name: "pick" | "snap" | "tap" | "tick" | "soft" | "chime" | "win") => void };
  /**
   * D01 §1: the host's connectivity. `true` → a lost response is an ONLINE
   * loss and the unverified copy says so; otherwise the offline copy
   * ("back online"). Absent (older hosts / tests) → the offline copy.
   */
  online?: boolean;
  /**
   * D01 §1: the verdict the HOST landed for this step's last attempt (the
   * hook's reconnect resend of the same attempt key). Applied through the
   * ladder exactly like the interface's own landing, once per attempt key,
   * and only while an unverified response is held and no resend of the
   * ladder's own is on the wire.
   *
   * Fix 9: `restored: true` marks the verdict of an attempt the host rebuilt
   * from the device record after a tab restore and resent itself. No ladder
   * of this instance holds that response, so such a verdict runs through the
   * fresh ladder once (miss #1 → the server's `revealHint` cards itself and
   * the retry stays open; support → solve-together; right → the win) — the
   * words the server recorded for that attempt are shown exactly as after a
   * live check. An UNMARKED verdict on a ladder holding nothing is still not
   * applied: it was rendered from the ladder's own `landed` promise.
   */
  hostVerdict?: { attemptKey: string; verdict: NonNullable<Exclude<BandSubmitResult, AnswerNotSent>>; restored?: boolean } | null;
  /**
   * D01 §1: the host's sync card shows the DEFINITIVE refusal with the
   * shell's exit; the unverified banner then offers no "Send it again"
   * into the same refusal.
   */
  hostUnavailable?: boolean;
  /**
   * D01 §1 (fix 4): the HOST has a send of this step's attempt on the wire
   * (the hook's `attemptSync.phase === "pending"` — its own reconnect
   * resend of the response this ladder holds as unverified). Folded into
   * `pending`, so the interfaces lock and the rail's retry is disabled
   * until the verdict lands: a different answer can never release the held
   * response, and the verdict that resend lands is always applied.
   */
  hostPending?: boolean;
}

export type BandTranslate = (key: string, values?: Record<string, string | number>) => string;

export interface UseSupportLadderCoreInput extends UseSupportLadderInput {
  t: BandTranslate;
  tStage: BandTranslate;
}

const RUNG_ICON: Record<BandHelpRung, React.ReactNode> = {
  hint: React.createElement(Lightbulb, { className: "size-4", "aria-hidden": true }),
  another: React.createElement(RefreshCw, { className: "size-4", "aria-hidden": true }),
  encourage: React.createElement(Heart, { className: "size-4", "aria-hidden": true }),
};
/** Rung index on the learner-event stream, matching StageScene's help(). */
const RUNG_INDEX: Record<BandHelpRung, number> = { hint: 0, another: 1, encourage: 2 };

/**
 * The server's solve-together reveal as one learner-readable string, in the
 * scene's own terms: an evidence pick becomes the sentence it names, named
 * values read "x = 5, y = 4, area = 12", a plan reads its steps. Null when
 * the verdict carried nothing to reveal.
 */
export function formatSceneReveal(scene: ClientSceneSpec, reveal: AnswerReveal | null | undefined): string | null {
  const response = reveal?.sceneResponse;
  if (!response) return null;
  if (response.value !== undefined) {
    if (scene.bandActivity?.kind === "evidence" && typeof response.value === "number") {
      const sentence = scene.bandActivity.sentences[response.value];
      if (sentence !== undefined) return sentence;
    }
    return String(response.value);
  }
  if (response.values && Object.keys(response.values).length > 0) {
    return Object.entries(response.values)
      .map(([name, value]) => `${name} = ${String(value)}`)
      .join(", ");
  }
  if (Array.isArray(response.plan) && response.plan.length > 0) return response.plan.join(" ");
  if (Array.isArray(response.echoed) && response.echoed.length > 0) return response.echoed.join(" ");
  return null;
}

export function useSupportLadderCore({
  scene,
  onSubmit,
  onLearnerEvent,
  onStuck,
  sound,
  online,
  hostVerdict,
  hostUnavailable,
  hostPending,
  t,
  tStage,
}: UseSupportLadderCoreInput): SupportLadder {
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
  /** One "I'm stuck" request on the wire at a time. */
  const stuckPendingRef = React.useRef(false);
  /** The server's feedback line of the last landed verdict. */
  const feedbackRef = React.useRef<string | null>(null);
  /** D01 §1: the response sent and never verified (the host's resend may still land its verdict). */
  const unverifiedRef = React.useRef<{ response: SceneResponse; opts?: { wrongMessage?: string } } | null>(null);
  const [hostLanding, setHostLanding] = React.useState<BandHostLanding | null>(null);
  const hostSeqRef = React.useRef(0);
  const [unverifiedSeq, setUnverifiedSeq] = React.useState(0);
  /** Render-assigned mirror of `hostPending` for the async `landed` path. */
  const hostPendingRef = React.useRef(hostPending === true);
  hostPendingRef.current = hostPending === true;

  const emit = React.useCallback(
    (type: string, payload: Record<string, string | number | boolean> = {}) => {
      onLearnerEvent?.(type, { sceneId: scene.sceneId, ...payload });
    },
    [onLearnerEvent, scene.sceneId],
  );

  /**
   * Show one rung the SERVER served (or the local encouragement, which is
   * not help and never charges). The same line is never carded twice.
   */
  const addCard = React.useCallback(
    (rung: BandHelpRung, text: string): void => {
      shownRef.current[rung] = true;
      if (cardsRef.current.some((c) => c.text === text)) return;
      const card: BandHelpCard = { rung, icon: RUNG_ICON[rung], text };
      cardsRef.current = [...cardsRef.current, card];
      setCards(cardsRef.current);
      if (rung !== "encourage") {
        hintsRef.current += 1;
        setHintsUsed(hintsRef.current);
      }
    },
    [],
  );

  /** Ask the server for its next rung; null when nothing was served. */
  const requestServerRung = React.useCallback(async (): Promise<StuckSupport | null> => {
    if (!onStuck) return null;
    try {
      return (await onStuck()) ?? null;
    } catch {
      return null;
    }
  }, [onStuck]);

  /** Map a served rung onto the ladder's cards. */
  const rungOf = (support: StuckSupport | null): BandHelpRung =>
    support?.kind === "hint" ? "hint" : support?.kind === "another_way" ? "another" : "encourage";

  const stuck = React.useCallback(async () => {
    if (resolvedRef.current || stuckPendingRef.current) return;
    stuckPendingRef.current = true;
    sound?.cue("tap");
    try {
      // The SERVER decides the rung (its ladder walks hint → another way →
      // encouragement over the STORED step) and records it before answering.
      const support = await requestServerRung();
      if (resolvedRef.current) return;
      const rung = rungOf(support);
      addCard(rung, rung === "encourage" ? t("stuckEncourage") : support!.text);
      emit("stage_help_request", { rung: RUNG_INDEX[rung], served: support !== null });
    } finally {
      stuckPendingRef.current = false;
    }
  }, [addCard, emit, requestServerRung, sound, t]);

  /**
   * The nudge arrives on its own after the first miss — the learner never
   * has to ask for the thing they already needed. `servedHint` is the
   * verdict's `revealHint` (a wrong CHECK: the server already recorded hint
   * level 1); a mis-tap that never reached the server asks it instead.
   *
   * C04: the auto-served nudge goes on the learner-event stream as a
   * `stage_help_request` at rung 0 flagged `auto` — the same CLIENT
   * vocabulary the manual rungs use. `scaffold_applied` is a runtime-owned
   * receipt row (the answer transaction writes `<attemptKey>:scaffold`
   * itself when the verdict reveals a hint), so the `/event` routes refuse
   * it from a client and the tutor agent never counts a client copy twice.
   */
  const autoHint = React.useCallback(
    (servedHint?: string | null) => {
      if (shownRef.current.hint) return;
      if (servedHint) {
        addCard("hint", servedHint);
        emit("stage_help_request", { rung: 0, served: true, auto: true, reason: "wrong_answer_auto_hint" });
        return;
      }
      shownRef.current.hint = true; // one request per activity
      void requestServerRung().then((support) => {
        if (resolvedRef.current || !support || support.kind !== "hint") return;
        addCard("hint", support.text);
        emit("stage_help_request", { rung: 0, served: true, auto: true, reason: "wrong_answer_auto_hint" });
      });
    },
    [addCard, emit, requestServerRung],
  );

  const miss = React.useCallback(
    (message?: string, servedHint?: string | null) => {
      if (resolvedRef.current) return;
      attemptsRef.current += 1;
      setAttempts(attemptsRef.current);
      autoHint(servedHint);
      setFeedback({ tone: "miss", icon: React.createElement(Leaf, { className: "size-6", "aria-hidden": true }), message: message ?? scene.oops ?? t("notYet"), canNext: false });
      sound?.cue("soft");
    },
    [autoHint, scene.oops, sound, t],
  );

  /**
   * Solve-together: the SERVER's alternate representation
   * (`revealAnotherWay`), the SERVER's revealed answer (the interface
   * renders a keyless scene, so this is the only way it ever learns either),
   * then completion (the server's call).
   */
  const solveTogether = React.useCallback(
    (verdict: { reveal?: AnswerReveal | null; revealHint?: string | null; revealAnotherWay?: string | null }) => {
      attemptsRef.current += 1;
      setAttempts(attemptsRef.current);
      if (verdict.revealHint && !shownRef.current.hint) addCard("hint", verdict.revealHint);
      const another = verdict.revealAnotherWay ?? null;
      if (another && !shownRef.current.another) addCard("another", another);
      resolvedRef.current = true;
      setResolved(true);
      setFeedback({
        tone: "support",
        icon: React.createElement(Handshake, { className: "size-6", "aria-hidden": true }),
        message: another ? t("solveTogether", { another }) : t("solveTogetherPlain"),
        canNext: true,
        revealed: formatSceneReveal(scene, verdict.reveal),
      });
      sound?.cue("chime");
    },
    [addCard, scene, sound, t],
  );

  /** Run the ladder from a landed verdict — the interface's own, or the host's resend of the same response. */
  const applyVerdict = React.useCallback(
    (verdict: NonNullable<Exclude<BandSubmitResult, AnswerNotSent>>, opts?: { wrongMessage?: string }): Extract<BandLanding, "right" | "wrong"> => {
      unverifiedRef.current = null;
      const ok = verdict.result !== "incorrect" && verdict.result !== "support";
      emit("stage_answer_submit", { verdict: verdict.result, attempts: attemptsRef.current + (ok ? 0 : 1) });

      if (ok) {
        resolvedRef.current = true;
        setResolved(true);
        // The scene's win line arrives as the verdict's feedback (never on the wire scene).
        feedbackRef.current = verdict.feedback || null;
        const win = verdict.feedback || t("winFallback");
        // Two misses in: this was a team effort and the copy says so.
        const together = attemptsRef.current >= 2;
        setFeedback({
          tone: together ? "support" : "win",
          icon: together
            ? React.createElement(Handshake, { className: "size-6", "aria-hidden": true })
            : React.createElement(Star, { className: "size-6", "aria-hidden": true }),
          message: together ? t("togetherWin", { win }) : win,
          canNext: true,
        });
        sound?.cue("win");
        return "right";
      }

      if (verdict.result === "support") solveTogether(verdict);
      else miss(opts?.wrongMessage, verdict.revealHint);
      return "wrong";
    },
    [emit, miss, solveTogether, sound, t],
  );

  const landed = React.useCallback(
    async (response: SceneResponse, opts?: { wrongMessage?: string }): Promise<BandLanding> => {
      // Already landed, or a response is still on the wire (the ladder's
      // own, or the HOST's resend of the held one — fix 4): this one is
      // dropped — the first request is in flight (and online), so the
      // offline copy would be a lie. Nothing held is released.
      if (resolvedRef.current || pendingRef.current || hostPendingRef.current) return "dropped";
      pendingRef.current = true;
      setPending(true);
      // D01 §1: a resend of the held unverified response — remembered so a
      // host refusal ("busy": the host's own resend of it is on the wire)
      // keeps holding it for the verdict that resend lands. Fix 4: a
      // DIFFERENT response the host refuses as busy (the interface tapped
      // Check inside the window before the host's pending state rendered)
      // restores the previously held one for the same reason.
      const previouslyHeld = unverifiedRef.current;
      const resendOfHeld = previouslyHeld?.response === response;
      unverifiedRef.current = null;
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
      if (isAnswerNotSent(verdict)) {
        if (!resolvedRef.current) unverifiedRef.current = resendOfHeld ? { response, opts } : previouslyHeld;
        return "dropped";
      }
      if (!verdict) {
        // Sent, no verdict landed: awaiting verification. The response stays
        // on the board; "Send it again" resends it. Not a miss, not a win,
        // nothing credited. The copy is decided at render time from the
        // host's connectivity (see `feedback` below).
        unverifiedRef.current = { response, opts };
        setUnverifiedSeq((n) => n + 1);
        setFeedback({
          tone: "unverified",
          icon: React.createElement(WifiOff, { className: "size-6", "aria-hidden": true }),
          message: t("unverified"),
          canNext: false,
          retry: () => void landed(response, opts),
        });
        sound?.cue("soft");
        return "unverified";
      }
      return applyVerdict(verdict, opts);
    },
    [applyVerdict, onSubmit, sound, t],
  );

  // D01 §1: what "not checked yet" says depends on WHY — an online loss
  // invites a resend now, an offline one waits for the connection, and a
  // definitive refusal (the host card's "unavailable" + exit) offers none.
  const unverifiedMessage = hostUnavailable ? tStage("unverifiedOnline") : online === true ? t("unverifiedOnline") : t("unverified");
  const presentedFeedback = React.useMemo<BandFeedback | null>(() => {
    if (!feedback || feedback.tone !== "unverified") return feedback;
    return { ...feedback, message: unverifiedMessage, retry: hostUnavailable ? undefined : feedback.retry };
  }, [feedback, hostUnavailable, unverifiedMessage]);

  // D01 §1: a verdict the HOST landed for the response this ladder is
  // holding as unverified (the hook's reconnect resend of the same attempt
  // key) runs through the ladder exactly like the interface's own landing —
  // once per attempt key, only while an unverified response is held, never
  // while the ladder's own resend is on the wire (`landed` releases the held
  // response first), never after the activity resolved.
  //
  // Fix 9 (verify-8 F1): the verdict of a RESTORED attempt (no ladder of this
  // instance ever held it — the host resent it from the device record) runs
  // through the fresh ladder too, under the same guards. The shell hides its
  // own feedback / hint panels on every `manipulate` step, so without this the
  // server's `revealHint` (recorded as hint level 1) was rendered by nobody.
  const applyVerdictRef = React.useRef(applyVerdict);
  applyVerdictRef.current = applyVerdict;
  const appliedHostKeyRef = React.useRef<string | null>(null);
  const hostKey = hostVerdict?.attemptKey ?? null;
  React.useEffect(() => {
    if (!hostVerdict || !hostKey || appliedHostKeyRef.current === hostKey) return;
    appliedHostKeyRef.current = hostKey;
    if (pendingRef.current || resolvedRef.current) return;
    const held = unverifiedRef.current;
    // Nothing held: only a restored verdict is owed to this fresh ladder — an
    // unmarked one was rendered from the ladder's own `landed` promise.
    if (!held && hostVerdict.restored !== true) return;
    const landing = applyVerdictRef.current(hostVerdict.verdict, held?.opts);
    hostSeqRef.current += 1;
    setHostLanding({
      seq: hostSeqRef.current,
      landing,
      message: landing === "right" ? feedbackRef.current ?? scene.prompt : held?.opts?.wrongMessage ?? scene.oops ?? t("notYet"),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hostKey]);

  const serverFeedback = React.useCallback(() => feedbackRef.current, []);

  return {
    cards,
    feedback: presentedFeedback,
    unverifiedMessage,
    hostLanding,
    attempts,
    hintsUsed,
    resolved,
    // Fix 4: the host's in-flight resend locks the interfaces like the ladder's own send.
    pending: pending || hostPending === true,
    unverifiedSeq,
    stuck,
    miss,
    landed,
    serverFeedback,
  };
}
