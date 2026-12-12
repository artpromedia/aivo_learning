/**
 * A model of the lesson screen for the Maestro simulator: the controls each
 * kind of step shows, what a tap does, and the three things that make a real
 * walk hard: the server takes a moment to answer, Android leaves a
 * column-ending control out of the tree until it is scrolled to, and iOS
 * phones report a control under the docked Support bar as visible.
 *
 * The ids are the app's own (lessonShell.tsx, TutorStage.tsx,
 * TeachingStudioNative.tsx, MathSceneStudioNative.tsx,
 * lessonShellGeneratedActivity.tsx and studio-slices' StudioWorkSurface). The behaviour is the
 * documented contract of those components, reduced to what a walk can see.
 */
import type { Element, Screen } from "./maestro-sim.ts";

export type Step =
  | { kind: "teach" }
  | { kind: "choice"; correct: number; choices?: number }
  | { kind: "speak" }
  | { kind: "scene" }
  | { kind: "move" }
  | { kind: "band"; target?: number }
  /** BalanceAlgebraNative: Check stays disabled until `units` ones are removed */
  | { kind: "balance"; units: number }
  | { kind: "studio"; beats: number; reteachBeats: number; task: "fraction" | "scene"; correct?: number }
  /**
   * A generated Studio "mark" task (lessonShellGeneratedActivity.tsx): pick
   * options, Send. A wrong answer keeps the step ("Change my answer" shows,
   * Send arms again); with `ladder` the server advances after a second wrong
   * answer, as it does for shell choices. `holds`: the server holds that
   * many sends first (a clarification hold: the neutral feedback-accepted
   * card, no Next, Send armed again).
   */
  | { kind: "generated"; options: number; correct: number; ladder?: boolean; holds?: number }
  /**
   * A generated Studio "order" task (studio-slices StudioWorkSurface): add
   * tiles (studio-tile-N, N the served index) to build a sequence, Send.
   * The server holds the served order as the seed and a partial sequence as
   * incomplete (work-evidence holdOrClose); after two holds it closes the
   * step unscored with Next. `correct` is the right order as served indices.
   */
  | { kind: "order"; tiles: number; correct: number[]; ladder?: boolean }
  | { kind: "unknown" }
  | { kind: "error" };

export interface ModelOptions {
  steps: Step[];
  /** Android: a control that ends the column is not in the tree until scrolled to. */
  belowFold?: boolean;
  /** iOS phone: Support docks under the column and clips its last control. */
  docked?: boolean;
  /** ms the server takes to score an answer */
  latencyMs?: number;
  /** show `lesson-finish-armed` when the last step's final Next is up */
  finishArmed?: boolean;
  /** a control that accepts taps and does nothing (ids) */
  dead?: string[];
}

type Phase =
  | "ask" | "retry" | "feedback" | "held"
  | "model" | "guided" | "misconception" | "claimed" | "reteach" | "fresh" | "done" | "handback";

const SLOT_Y = 600;

export class LessonScreen implements Screen {
  index = 0;
  phase: Phase = "ask";
  beat = 0;
  attempts = 0;
  parts = new Set<number>();
  solved = false;
  hinted = false;
  increments = 0;
  /** generated Studio: the options picked now, and every pick already sent */
  picked = new Set<number>();
  sent: string[] = [];
  /** generated Studio order: the sequence built now (served indices) */
  sequence: number[] = [];
  /** clarification holds the server has taken on this step */
  holds = 0;
  /** every order sent, on every step */
  sentOrders: string[] = [];
  /** the verdict card a scored order step shows once Next is up */
  private verdict: "feedback-ok" | "feedback-support" | "feedback-accepted" = "feedback-ok";
  completed = false;
  supportSheet = false;
  /** taps that landed on a control that could not act */
  wasted: string[] = [];
  /** taps after the stop marker was up */
  private pendingUntil = 0;
  private pending: (() => void) | null = null;
  private revealed = false;
  private settled = false;
  private topOvershoot = false;
  private scrolledToTop = false;
  private opts: ModelOptions;

  constructor(opts: ModelOptions) {
    this.opts = opts;
    this.enter();
  }

  private get step(): Step | undefined {
    return this.opts.steps[this.index];
  }
  private enter(phase?: Phase) {
    const step = this.step;
    this.phase = phase ?? (step?.kind === "studio" ? "model" : "ask");
    this.revealed = false;
    this.settled = false;
    this.topOvershoot = false;
    this.scrolledToTop = false;
  }
  private later(ms: number, then: () => void, now: number) {
    this.pendingUntil = now + ms;
    this.pending = then;
  }
  private settle(now: number) {
    if (this.pending && now >= this.pendingUntil) {
      const then = this.pending;
      this.pending = null;
      then();
    }
  }
  private nextStep(now: number) {
    if (this.index + 1 >= this.opts.steps.length) {
      this.later(2500, () => { this.completed = true; }, now);
      this.index += 1;
      return;
    }
    this.later(400, () => {
      this.index += 1;
      this.attempts = 0; this.beat = 0; this.parts = new Set(); this.solved = false; this.hinted = false; this.increments = 0;
      this.picked = new Set(); this.sent = []; this.sequence = []; this.holds = 0; this.verdict = "feedback-ok";
      this.enter();
    }, now);
  }

  /**
   * A control that ends the lesson column. Android leaves it out of the tree
   * until the column is scrolled to it. On an iOS phone the Teach card's
   * advance, a band's Check and a studio's buttons sit under the docked
   * Support bar until the column is dragged (run 42525438724); the verdict's
   * Next does not, which is why the flows have always tapped it unsettled.
   */
  private ending(id: string, enabled = true): Element | null {
    if (this.opts.belowFold && !this.revealed) return null;
    const clipped = this.opts.docked && !this.settled && id !== "lesson-next";
    return { id, enabled, y: clipped ? SLOT_Y + 50 : SLOT_Y - 100 };
  }

  elements(now: number): Element[] {
    this.settle(now);
    const out: Element[] = [];
    if (this.completed) return [{ id: "lesson-root-completed", y: 0 }, { text: "You did it! 🎉", y: 100 }, { id: "lesson-complete-done", y: 500 }];
    if (this.supportSheet) return [{ id: "lesson-support-sheet", y: 0 }];
    if (this.pending || !this.step) return [{ id: "lesson-root-completing", y: 0 }];
    // lessonShellSemanticState: a scored verdict (awaitingNext, or the retry
    // phase) stamps lesson-root-feedback; a hold (the neutral card, no Next)
    // and every working state stay lesson-root-step. The teaching studio's
    // handback keeps the step root it had here before.
    const verdictUp = this.phase === "feedback" || this.phase === "retry";
    out.push({ id: verdictUp ? "lesson-root-feedback" : "lesson-root-step", y: 0 });
    if (this.opts.docked) out.push({ id: "lesson-phone-column", y: 74 }, { id: "lesson-support-fab-slot", y: SLOT_Y });
    const push = (e: Element | null) => { if (e) out.push(e); };
    const step = this.step;
    const lastFeedback = this.index === this.opts.steps.length - 1;
    switch (step.kind) {
      case "teach":
        push(this.ending("lesson-advance"));
        break;
      case "choice": {
        const n = step.choices ?? 3;
        const open = this.phase === "ask" || this.phase === "retry";
        for (let i = 0; i < n; i += 1) out.push({ id: `lesson-choice-${i}`, enabled: open, y: 200 + i * 60 });
        if (this.phase === "retry") out.push({ id: "feedback-retry", y: 420 });
        if (this.phase === "feedback") {
          out.push({ id: this.attempts > 1 ? "feedback-support" : "feedback-ok", y: 420 }, { id: "attempt-sync-saved", y: 400 });
          push(this.ending("lesson-next"));
          if (this.opts.finishArmed && lastFeedback) out.push({ id: "lesson-finish-armed", y: 10 });
        }
        break;
      }
      case "speak":
      case "scene": {
        const id = step.kind === "speak" ? "lesson-speak-attest" : "lesson-scene-attest";
        if (this.phase === "ask") out.push({ id, y: 300 });
        if (this.phase === "feedback") {
          out.push({ id: "feedback-accepted", y: 420 });
          push(this.ending("lesson-next"));
          if (this.opts.finishArmed && lastFeedback) out.push({ id: "lesson-finish-armed", y: 10 });
        }
        break;
      }
      case "move":
        out.push({ id: "lesson-move", y: 300 });
        break;
      case "band":
        if (this.phase === "ask" || this.phase === "retry") {
          if (!this.scrolledToTop) {
            out.push({ id: "band-adjuster-fracline-increment", y: this.topOvershoot ? -21 : 250 });
            if (this.topOvershoot) out.push({ id: "band-check", enabled: true, y: 25 });
            else push(this.ending("band-check"));
          } else {
            out.push({ id: "band-status", y: 650 });
          }
          if (this.phase === "retry") out.push({ id: "feedback-retry", y: 420 });
        } else {
          out.push({ id: "feedback-ok", y: 420 });
          push(this.ending("lesson-next"));
        }
        break;
      case "balance":
        if (this.phase === "ask" || this.phase === "retry") {
          out.push({ id: "band-adjuster-balance-increment", enabled: this.increments < step.units, y: 250 });
          push(this.ending("band-check", this.increments >= step.units));
          if (this.phase === "retry") out.push({ id: "feedback-retry", y: 420 });
        } else {
          out.push({ id: "feedback-ok", y: 420 });
          push(this.ending("lesson-next"));
        }
        break;
      case "studio":
        this.studio(step, out, push);
        break;
      case "generated": {
        const open = this.phase === "ask" || this.phase === "retry" || this.phase === "held";
        out.push({ id: "generated-studio-workspace-native", y: 150 });
        for (let i = 0; i < step.options; i += 1) out.push({ id: `studio-option-${i}`, enabled: open, selected: this.picked.has(i), y: 200 + i * 50 });
        if (this.phase !== "ask") out.push({ id: "studio-revise", y: 460 });
        // The shell's wrong-verdict banner shows over a generated step too
        // (lessonShell.tsx feedback-retry; iOS run 47707721442 shard 1).
        if (this.phase === "retry") out.push({ id: "feedback-retry", y: 420 });
        if (this.phase === "held") out.push({ id: "attempt-sync-saved", y: 400 }, { id: "feedback-accepted", y: 420 });
        push(this.ending("studio-send", open && this.picked.size > 0));
        if (this.phase === "feedback") {
          push(this.ending("lesson-next"));
          if (this.opts.finishArmed && lastFeedback) out.push({ id: "lesson-finish-armed", y: 10 });
        }
        break;
      }
      case "order": {
        const open = this.phase === "ask" || this.phase === "retry" || this.phase === "held";
        out.push({ id: "generated-studio-workspace-native", y: 150 });
        for (let i = 0; i < step.tiles; i += 1) {
          if (!this.sequence.includes(i)) out.push({ id: `studio-tile-${i}`, enabled: open, y: 200 + i * 30 });
        }
        if (this.phase !== "ask") out.push({ id: "studio-revise", y: 460 });
        if (this.phase === "retry") out.push({ id: "feedback-retry", y: 420 });
        if (this.phase === "held") out.push({ id: "attempt-sync-saved", y: 400 }, { id: "feedback-accepted", y: 420 });
        push(this.ending("studio-send", open && this.sequence.length > 0));
        if (this.phase === "feedback") {
          out.push({ id: this.verdict, y: 420 });
          push(this.ending("lesson-next"));
          if (this.opts.finishArmed && lastFeedback) out.push({ id: "lesson-finish-armed", y: 10 });
        }
        break;
      }
      case "unknown":
        out.push({ id: "lesson-some-new-control", y: 300 });
        break;
      case "error":
        return [{ id: "lesson-root-error-recoverable", y: 0 }, { id: "lesson-complete-error-code-NETWORK", y: 100 }];
    }
    return out;
  }

  private studio(step: Extract<Step, { kind: "studio" }>, out: Element[], push: (e: Element | null) => void) {
    const task = (stage: "guided" | "fresh") => {
      out.push({ id: `teaching-studio-${stage}-task`, y: 0 });
      if (step.task === "fraction") {
        for (let i = 0; i < 3; i += 1) out.push({ id: `teaching-part-${i}`, y: 200 + i * 10 });
        if (this.solved) {
          out.push({ id: "teaching-guided-right", y: 380 });
          push(this.ending("teaching-guided-next"));
        } else push(this.ending("teaching-check", this.parts.size > 0));
      } else {
        for (let i = 0; i < 4; i += 1) out.push({ id: `teaching-choice-${i}`, enabled: !this.solved, y: 200 + i * 40 });
        if (this.hinted && !this.solved) out.push({ id: "teaching-hint", y: 370 });
        if (this.solved) out.push({ id: "teaching-guided-right", y: 380 });
        push(this.ending("teaching-guided-next", this.solved));
      }
    };
    switch (this.phase) {
      case "model":
      case "reteach": {
        const beats = this.phase === "model" ? step.beats : step.reteachBeats;
        out.push({ id: `teaching-studio-${this.phase}-b${this.beat}`, y: 0 }, { id: "teaching-skip", y: 560 });
        push(this.ending(this.beat < beats - 1 ? "teaching-next" : "teaching-your-turn"));
        break;
      }
      case "guided": task("guided"); break;
      case "fresh": task("fresh"); break;
      case "misconception":
      case "claimed":
        out.push({ id: "teaching-studio-misconception", y: 0 });
        push(this.ending("teaching-claim-yes"));
        out.push({ id: "teaching-claim-no", y: 470 });
        if (this.phase === "claimed") push(this.ending("teaching-reteach"));
        break;
      case "done":
        out.push({ id: "teaching-studio-done", y: 0 });
        push(this.ending("teaching-done"));
        break;
      case "handback":
        push(this.ending("lesson-next"));
        break;
    }
  }

  scroll(direction: "UP" | "DOWN") {
    if (direction === "DOWN") {
      this.revealed = true;
      this.scrolledToTop = false;
    } else {
      this.topOvershoot = false;
      if (this.phase === "retry") this.revealed = true;
      if (this.opts.docked && this.step?.kind === "band" && this.phase === "retry") this.settled = true;
    }
  }
  swipe(_now?: number, direction: "UP" | "DOWN" = "DOWN") {
    if (direction === "UP") {
      this.topOvershoot = false;
      return;
    }
    if (this.opts.docked && this.step?.kind === "band" && this.phase === "retry" && this.settled) {
      this.topOvershoot = true;
    }
    this.settled = true;
    this.revealed = true;
    this.scrolledToTop = false;
  }

  tap(element: Element, now: number) {
    this.settle(now);
    const id = element.id ?? "";
    if (this.opts.dead?.includes(id)) { this.wasted.push(id); return; }
    if (element.enabled === false) { this.wasted.push(id); return; }
    // iOS phone: a tap on a control under the docked bar lands on Support; a
    // tap in the status bar (y < 20) triggers UIKit scrollsToTop (44235859801).
    if (this.opts.docked && (element.y ?? 0) > SLOT_Y) { this.supportSheet = true; return; }
    if (this.opts.docked && (element.y ?? 0) < 20) { this.scrolledToTop = true; this.topOvershoot = false; this.settled = false; return; }
    const step = this.step;
    if (!step || this.pending) { this.wasted.push(id); return; }
    const latency = this.opts.latencyMs ?? 1200;
    const choice = /^lesson-choice-(\d+)$/.exec(id);
    const studioChoice = /^teaching-choice-(\d+)$/.exec(id);
    const part = /^teaching-part-(\d+)$/.exec(id);
    if (step.kind === "teach" && id === "lesson-advance") return this.nextStep(now);
    if (step.kind === "move" && id === "lesson-move") return this.nextStep(now);
    if (step.kind === "choice" && choice && (this.phase === "ask" || this.phase === "retry")) {
      this.attempts += 1;
      const right = Number(choice[1]) === step.correct;
      return this.later(latency, () => this.enter(right || this.attempts > 1 ? "feedback" : "retry"), now);
    }
    if ((step.kind === "speak" && id === "lesson-speak-attest") || (step.kind === "scene" && id === "lesson-scene-attest")) {
      if (this.phase === "ask") return this.later(latency, () => this.enter("feedback"), now);
    }
    if (step.kind === "band" && (this.phase === "ask" || this.phase === "retry")) {
      if (id === "band-adjuster-fracline-increment") { this.increments += 1; return; }
      if (id === "band-check") {
        this.attempts += 1;
        const right = this.increments >= (step.target ?? 1);
        return this.later(latency, () => this.enter(right || this.attempts > 1 ? "feedback" : "retry"), now);
      }
    }
    if (step.kind === "balance" && (this.phase === "ask" || this.phase === "retry")) {
      if (id === "band-adjuster-balance-increment") { this.increments += 1; return; }
      if (id === "band-check") return this.later(latency, () => this.enter("feedback"), now);
    }
    if (id === "lesson-next" && (this.phase === "feedback" || this.phase === "handback")) return this.nextStep(now);
    if (step.kind === "generated" && (this.phase === "ask" || this.phase === "retry" || this.phase === "held")) {
      const option = /^studio-option-(\d+)$/.exec(id);
      if (option) {
        const n = Number(option[1]);
        if (this.picked.has(n)) this.picked.delete(n); else this.picked.add(n);
        return;
      }
      if (id === "studio-send" && this.picked.size > 0) {
        const pick = [...this.picked].sort().join(",");
        // The same work sent again is a tap that cannot change the verdict.
        if (this.sent.includes(pick)) this.wasted.push("studio-send (same work again)");
        this.sent.push(pick);
        if (this.holds < (step.holds ?? 0)) {
          this.holds += 1;
          return this.later(latency, () => this.enter("held"), now);
        }
        this.attempts += 1;
        const right = this.picked.size === 1 && this.picked.has(step.correct);
        return this.later(latency, () => this.enter(right || (step.ladder && this.attempts > 1) ? "feedback" : "retry"), now);
      }
    }
    if (step.kind === "order" && (this.phase === "ask" || this.phase === "retry" || this.phase === "held")) {
      const tile = /^studio-tile-(\d+)$/.exec(id);
      if (tile && !this.sequence.includes(Number(tile[1]))) { this.sequence.push(Number(tile[1])); return; }
      if (id === "studio-send" && this.sequence.length > 0) {
        const order = this.sequence.join(",");
        this.sentOrders.push(order);
        const served = Array.from({ length: step.tiles }, (_, i) => i).join(",");
        // work-evidence: the seed and a partial order are held, never a
        // miss; past MAX_CLARIFICATION_HOLDS (2) the step closes unscored.
        if (order === served || this.sequence.length < step.tiles) {
          if (this.holds < 2) {
            this.holds += 1;
            return this.later(latency, () => this.enter("held"), now);
          }
          this.verdict = "feedback-accepted";
          return this.later(latency, () => this.enter("feedback"), now);
        }
        this.attempts += 1;
        const right = order === step.correct.join(",");
        this.verdict = right ? "feedback-ok" : "feedback-support";
        return this.later(latency, () => this.enter(right || (step.ladder && this.attempts > 1) ? "feedback" : "retry"), now);
      }
    }
    if (step.kind === "studio") {
      const go = (phase: Phase) => { this.beat = 0; this.parts = new Set(); this.solved = false; this.hinted = false; this.enter(phase); };
      if ((this.phase === "model" || this.phase === "reteach") && id === "teaching-next") { this.beat += 1; return; }
      if (this.phase === "model" && (id === "teaching-your-turn" || id === "teaching-skip")) return go("guided");
      if (this.phase === "reteach" && id === "teaching-your-turn") return go("fresh");
      if ((this.phase === "guided" || this.phase === "fresh") && !this.solved) {
        if (part) { const n = Number(part[1]); if (this.parts.has(n)) this.parts.delete(n); else this.parts.add(n); return; }
        if (id === "teaching-check") { if (this.parts.size === 1) this.solved = true; else this.hinted = true; return; }
        if (studioChoice) { if (Number(studioChoice[1]) === (step.correct ?? 0)) this.solved = true; else this.hinted = true; return; }
      }
      if ((this.phase === "guided" || this.phase === "fresh") && this.solved && id === "teaching-guided-next") return go(this.phase === "guided" ? "misconception" : "done");
      if (this.phase === "misconception" && (id === "teaching-claim-yes" || id === "teaching-claim-no")) { this.phase = "claimed"; return; }
      if (this.phase === "claimed" && id === "teaching-reteach") return go("reteach");
      if (this.phase === "done" && id === "teaching-done") return this.later(latency, () => this.enter("handback"), now);
    }
    this.wasted.push(id);
  }
}
