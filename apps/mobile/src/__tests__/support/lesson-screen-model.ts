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
import type { Element, Screen, Selector } from "./maestro-sim.ts";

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
   * answer, as it does for shell choices.
   */
  | { kind: "generated"; options: number; correct: number; ladder?: boolean }
  /**
   * A generated Studio "order" task (StudioWorkSurface order tool): add tiles
   * (studio-tile-<served index>), Send. `key` is the right order as served
   * indexes. An order equal to the served order is the untouched seed
   * (studio-response.ts `unchangedSeed`): learning-svc holds it as a
   * clarification request (work-evidence.ts `unchanged_starter`), which
   * shows the neutral feedback-accepted card with NO Next and keeps the
   * step open; after two holds the next send closes the step unscored.
   */
  | { kind: "generatedOrder"; tiles: number; key: number[]; ladder?: boolean }
  /**
   * A generated grouped board (GroupedBoardNative): each piece takes one
   * group (grouped-board-<piece>-group:<index>); Send stays disabled until
   * every piece is placed. `key[piece]` is the piece's right group.
   */
  | { kind: "generatedBoard"; pieces: number; groups: number; key: number[]; ladder?: boolean }
  /**
   * A generated free board (StudioWorkSurface Board): 6×4 grid (`cell-A1`..`cell-F4`),
   * pieces (`studio-board-piece-N`), Send enabled once at least one cell is placed.
   */
  | { kind: "generatedFreeBoard"; pieces: number; ladder?: boolean }
  /**
   * A generated sketch task (StudioWorkSurface sketch): `ink-pad`, optional free board,
   * and `studio-sketch-description`. Mirrors `studioResponseFacts`: strokes alone
   * (without placements or non-empty description) are held as blank clarification.
   */
  | { kind: "generatedSketch"; hasBoard?: boolean; hasDescription?: boolean; ladder?: boolean }
  /**
   * A generated compose task (StudioWorkSurface compose): one or more fields
   * (`studio-compose-field-N`). Typing text equal to a served frame is held as
   * `unchangedSeed` (`studioResponseFacts`).
   */
  | { kind: "generatedCompose"; fields: number; frames?: string[]; ladder?: boolean }
  /**
   * A generated observe task (StudioWorkSurface observe): report field
   * (`studio-observe-report`), observation options (`studio-observe-option-N`),
   * support levels (`studio-observe-support-<value>`), and observer note (`studio-observe-note`).
   */
  | { kind: "generatedObserve"; options: number; canObserve?: boolean; ladder?: boolean }
  /**
   * A generated model task (StudioWorkSurface model / Quantity): increment/decrement
   * controls (`studio-model-inc-N` / `studio-model-dec-N`), count input (`studio-model-input-N`),
   * and `studio-model-record`.
   */
  | { kind: "generatedModel"; quantities: number; ladder?: boolean }
  | { kind: "unknown" }
  | { kind: "error" };

export interface ModelOptions {
  steps: Step[];
  /** Android: a control that ends the column is not in the tree until scrolled to. */
  belowFold?: boolean;
  /** iOS phone: Support docks under the column and clips its last control. */
  docked?: boolean;
  /** iOS small phone: non-ending controls (options/choices) start clipped behind Support until centred. */
  dockedMidControl?: boolean;
  /** ms the server takes to score an answer */
  latencyMs?: number;
  /** show `lesson-finish-armed` when the last step's final Next is up */
  finishArmed?: boolean;
  /** a control that accepts taps and does nothing (ids) */
  dead?: string[];
  /**
   * Android, Learner Stage frame (LearnerStageFrame.native.tsx): the frame
   * draws the step's prompt above the step body, and a long prompt fills the
   * visible workspace, so on entering a step the WHOLE body, lesson-root-step
   * included, is out of the tree until the workspace is scrolled down once.
   * `learner-stage-frame` stays in the tree. #611 Mobile E2E 50171992660,
   * android shard 1, step 3 of 8 (a Learn step the Stage does not own).
   */
  stagePrompt?: boolean;
  /**
   * Android, generated Studio mark step, after a wrong verdict: TutorStage
   * draws the practice coach (hint, "Revise my answer", the explain-your-
   * thinking choices) and the attempt card between the Studio workspace and
   * the retry banner. Right after Send the column still shows the workspace
   * and the banner is below the fold; scrolling down to the banner takes the
   * whole workspace (options, studio-revise, studio-send) out of the tree
   * until the column is scrolled up again. #611 Mobile E2E 50187754080,
   * android shard 1, step 2 of 8.
   */
  studioCoachBelow?: boolean;
}

type Phase =
  | "ask" | "retry" | "hold" | "feedback" | "attested"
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
  /** generated order / grouped board / free board / sketch / compose / observe / model state */
  ordered: number[] = [];
  placed = new Map<number, number>();
  freeBoardCells = new Map<string, number>();
  freeBoardPiece = 0;
  inkStrokes = 0;
  descriptionText = "";
  composeFields = new Map<number, string>();
  observeReport = "";
  observeOption: number | null = null;
  observeSupport = "";
  observeNote = "";
  modelCounts = new Map<number, number>();
  modelRecorded = false;
  focusedInput: string | null = null;
  holds = 0;
  /** clarification holds over the whole lesson (never reset) */
  heldSends = 0;
  /** the neutral or support card a closed generated step shows */
  verdict: "feedback-ok" | "feedback-support" | "feedback-accepted" = "feedback-ok";
  completed = false;
  supportSheet = false;
  /** taps that landed on a control that could not act */
  wasted: string[] = [];
  /** taps after the stop marker was up */
  private pendingUntil = 0;
  private pending: (() => void) | null = null;
  private revealed = false;
  private settled = false;
  private centered = new Set<string>();
  private topOvershoot = false;
  private scrolledToTop = false;
  /** studioCoachBelow: the column was scrolled down to the retry banner */
  private coachScrolled = false;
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
    this.centered = new Set();
    this.topOvershoot = false;
    this.scrolledToTop = false;
    this.coachScrolled = false;
    this.focusedInput = null;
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
      this.picked = new Set(); this.sent = [];
      this.ordered = []; this.placed = new Map(); this.holds = 0; this.verdict = "feedback-ok";
      this.freeBoardCells = new Map(); this.freeBoardPiece = 0;
      this.inkStrokes = 0; this.descriptionText = "";
      this.composeFields = new Map();
      this.observeReport = ""; this.observeOption = null; this.observeSupport = ""; this.observeNote = "";
      this.modelCounts = new Map(); this.modelRecorded = false;
      this.focusedInput = null;
      this.enter();
    }, now);
  }

  /**
   * A control that ends the lesson column. Android leaves it out of the tree
   * until the column is scrolled to it. On an iOS phone the Teach card's
   * advance, a band's Check and a studio's buttons sit under the docked
   * Support bar until the column is dragged (run 42525438724); the verdict's
   * Next can also sit under the bar on small phones if not settled.
   */
  private ending(id: string, enabled = true): Element | null {
    if (this.opts.belowFold && !this.revealed) return null;
    const clipped = this.opts.docked && !this.settled && (id !== "lesson-next" || this.opts.dockedMidControl === true);
    return { id, enabled, y: clipped ? SLOT_Y + 50 : SLOT_Y - 100 };
  }

  /** Y-coordinate of a mid-column control when dockedMidControl simulates small-iPhone overlap. */
  private midY(id: string, baseY: number): number {
    if (!this.opts.docked || !this.opts.dockedMidControl) return baseY;
    if (this.centered.has(id) || this.settled) return Math.min(baseY, 320);
    return SLOT_Y + 30;
  }

  elements(now: number): Element[] {
    this.settle(now);
    const out: Element[] = [];
    if (this.completed) return [{ id: "lesson-root-completed", y: 0 }, { text: "You did it! 🎉", y: 100 }, { id: "lesson-complete-done", y: 500 }];
    if (this.supportSheet) return [{ id: "lesson-support-sheet", y: 0 }];
    if (this.pending || !this.step) return [{ id: "lesson-root-completing", y: 0 }];
    if (this.opts.stagePrompt) {
      out.push({ id: "learner-stage-frame", y: 0 });
      if (!this.revealed) return out;
    }
    // lessonShellSemantics.ts: an armed Next or a scored verdict is the
    // FEEDBACK root; an open step (a clarification hold included) is "step".
    out.push({ id: this.phase === "feedback" || this.phase === "retry" ? "lesson-root-feedback" : "lesson-root-step", y: 0 });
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
        for (let i = 0; i < n; i += 1) {
          const cid = `lesson-choice-${i}`;
          out.push({ id: cid, enabled: open, y: i === 1 ? this.midY(cid, 200 + i * 60) : 200 + i * 60 });
        }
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
        if (this.phase === "ask") out.push({ id, y: this.midY(id, 300) });
        if (this.phase === "feedback") {
          out.push({ id: "feedback-accepted", y: 420 });
          push(this.ending("lesson-next"));
          if (this.opts.finishArmed && lastFeedback) out.push({ id: "lesson-finish-armed", y: 10 });
        }
        break;
      }
      case "move":
        out.push({ id: "lesson-move", y: this.midY("lesson-move", 300) });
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
        const open = this.phase === "ask" || this.phase === "retry";
        const coachBelow = this.opts.studioCoachBelow === true && this.phase === "retry";
        if (coachBelow && this.coachScrolled) {
          out.push({ id: "attempt-sync-saved", y: 300 }, { id: "feedback-retry", y: 420 });
          break;
        }
        out.push({ id: "generated-studio-workspace-native", y: 150 });
        for (let i = 0; i < step.options; i += 1) {
          const oid = `studio-option-${i}`;
          out.push({ id: oid, enabled: open, selected: this.picked.has(i), y: this.midY(oid, 200 + i * 50) });
        }
        if (this.phase !== "ask") out.push({ id: "studio-revise", y: 460 });
        // The shell's wrong-verdict banner shows over a generated step too
        // (lessonShell.tsx feedback-retry; iOS run 47707721442 shard 1).
        if (this.phase === "retry" && !coachBelow) out.push({ id: "feedback-retry", y: 420 });
        // With the coach below, Send stays where the learner just tapped it.
        if (coachBelow) out.push({ id: "studio-send", enabled: open && this.picked.size > 0, y: SLOT_Y - 100 });
        else push(this.ending("studio-send", open && this.picked.size > 0));
        if (this.phase === "feedback") {
          push(this.ending("lesson-next"));
          if (this.opts.finishArmed && lastFeedback) out.push({ id: "lesson-finish-armed", y: 10 });
        }
        break;
      }
      case "generatedOrder":
      case "generatedBoard": {
        const open = this.phase === "ask" || this.phase === "retry" || this.phase === "hold";
        out.push({ id: "generated-studio-workspace-native", y: 150 });
        let ready: boolean;
        if (step.kind === "generatedOrder") {
          for (let i = 0; i < step.tiles; i += 1) if (!this.ordered.includes(i)) out.push({ id: `studio-tile-${i}`, enabled: open, y: 180 });
          ready = this.ordered.length > 0;
        } else {
          out.push({ id: "generated-grouped-board-native", y: 190 });
          for (let p = 0; p < step.pieces; p += 1) {
            for (let g = 0; g < step.groups; g += 1) {
              const gid = `grouped-board-piece:p${p}-group:${g}`;
              out.push({ id: gid, enabled: open, selected: this.placed.get(p) === g, y: this.midY(gid, 200 + p * 40 + g * 10) });
            }
          }
          ready = this.placed.size === step.pieces;
        }
        if (this.phase !== "ask") out.push({ id: "studio-revise", y: 460 });
        if (this.phase === "retry") out.push({ id: "feedback-retry", y: 420 });
        if (this.phase === "hold") out.push({ id: "attempt-sync-saved", y: 400 }, { id: "feedback-accepted", y: 420 });
        push(this.ending("studio-send", open && ready));
        if (this.phase === "feedback") {
          out.push({ id: this.verdict, y: 420 });
          push(this.ending("lesson-next"));
          if (this.opts.finishArmed && lastFeedback) out.push({ id: "lesson-finish-armed", y: 10 });
        }
        break;
      }
      case "generatedFreeBoard":
      case "generatedSketch":
      case "generatedCompose":
      case "generatedObserve":
      case "generatedModel": {
        const open = this.phase === "ask" || this.phase === "retry" || this.phase === "hold";
        out.push({ id: "generated-studio-workspace-native", y: 150 });
        let ready = false;
        if (step.kind === "generatedFreeBoard") {
          out.push({ id: "studio-free-board", y: 180 });
          for (let i = 0; i < step.pieces; i += 1) {
            out.push({ id: `studio-board-piece-${i}`, enabled: open, selected: this.freeBoardPiece === i, y: 200 });
          }
          for (const cid of ["A1", "B1", "A2", "B2"]) {
            out.push({ id: `cell-${cid}`, enabled: open, y: 250 });
          }
          ready = this.freeBoardCells.size > 0;
        } else if (step.kind === "generatedSketch") {
          out.push({ id: "ink-pad", enabled: open, y: 200 });
          if (step.hasBoard) {
            out.push({ id: "studio-free-board", y: 260 }, { id: "studio-board-piece-0", enabled: open, selected: true, y: 270 }, { id: "cell-A1", enabled: open, y: 300 });
          }
          if (step.hasDescription !== false) {
            out.push({ id: "studio-sketch-description", enabled: open, text: this.descriptionText, y: 360 });
          }
          ready = this.inkStrokes > 0 || this.freeBoardCells.size > 0 || this.descriptionText.trim().length > 0;
        } else if (step.kind === "generatedCompose") {
          for (let i = 0; i < step.fields; i += 1) {
            out.push({ id: `studio-compose-field-${i}`, enabled: open, text: this.composeFields.get(i) ?? "", y: 200 + i * 70 });
          }
          ready = [...this.composeFields.values()].some((v) => v.trim().length > 0);
        } else if (step.kind === "generatedObserve") {
          out.push({ id: "studio-observe-report", enabled: open, text: this.observeReport, y: 200 });
          if (step.canObserve !== false) {
            for (let i = 0; i < step.options; i += 1) {
              out.push({ id: `studio-observe-option-${i}`, enabled: open, selected: this.observeOption === i, y: 260 });
            }
            for (const sup of ["independent", "prompted", "partner-assisted", "not-observed"]) {
              out.push({ id: `studio-observe-support-${sup}`, enabled: open, selected: this.observeSupport === sup, y: 320 });
            }
            out.push({ id: "studio-observe-note", enabled: open, text: this.observeNote, y: 380 });
          }
          ready = Boolean(this.observeReport.trim() || this.observeOption !== null || this.observeSupport || this.observeNote.trim());
        } else {
          for (let i = 0; i < step.quantities; i += 1) {
            out.push(
              { id: `studio-model-dec-${i}`, enabled: open && (this.modelCounts.get(i) ?? 0) > 0, y: 200 + i * 60 },
              { id: `studio-model-input-${i}`, enabled: open, text: String(this.modelCounts.get(i) ?? ""), y: 200 + i * 60 },
              { id: `studio-model-inc-${i}`, enabled: open, y: 200 + i * 60 },
            );
          }
          out.push({ id: "studio-model-record", enabled: open, y: 360 });
          out.push({ id: "studio-model-reset", enabled: open && this.modelRecorded, y: 360 });
          ready = this.modelRecorded;
        }
        if (this.phase !== "ask") out.push({ id: "studio-revise", y: 460 });
        if (this.phase === "retry") out.push({ id: "feedback-retry", y: 420 });
        if (this.phase === "hold") out.push({ id: "attempt-sync-saved", y: 400 }, { id: "feedback-accepted", y: 420 });
        push(this.ending("studio-send", open && ready));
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

  scroll(direction: "UP" | "DOWN", _now?: number, opts?: { center?: boolean; selector?: Selector }) {
    if (opts?.center && opts.selector?.id) {
      const re = new RegExp(`^(?:${opts.selector.id})$`);
      for (const el of this.elements(_now ?? 0)) {
        if (el.id && re.test(el.id)) this.centered.add(el.id);
      }
    }
    const coach = this.opts.studioCoachBelow === true && this.step?.kind === "generated" && this.phase === "retry";
    if (direction === "DOWN") {
      this.revealed = true;
      this.scrolledToTop = false;
      // A centring scroll keeps its target on screen; only a scroll that
      // runs on down the column reaches the banner.
      if (coach && !opts?.center) this.coachScrolled = true;
    } else {
      this.coachScrolled = false;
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
  swipeOn(element: Element, _direction: string, now: number) {
    this.settle(now);
    const id = element.id ?? "";
    if (this.opts.docked && (element.y ?? 0) > SLOT_Y) { this.supportSheet = true; return; }
    if (id === "ink-pad" && this.step?.kind === "generatedSketch") {
      this.inkStrokes += 1;
    }
  }
  inputText(text: string, now: number) {
    this.settle(now);
    const id = this.focusedInput;
    if (!id) { this.wasted.push("inputText (no focused input)"); return; }
    if (id === "studio-sketch-description") {
      this.descriptionText += text;
      return;
    }
    const compose = /^studio-compose-field-(\d+)$/.exec(id);
    if (compose) {
      const idx = Number(compose[1]);
      this.composeFields.set(idx, (this.composeFields.get(idx) ?? "") + text);
      return;
    }
    if (id === "studio-observe-report") {
      this.observeReport += text;
      return;
    }
    if (id === "studio-observe-note") {
      this.observeNote += text;
      return;
    }
    const modelInput = /^studio-model-input-(\d+)$/.exec(id);
    if (modelInput) {
      const idx = Number(modelInput[1]);
      const n = Number(text.trim());
      if (Number.isFinite(n)) {
        this.modelCounts.set(idx, n);
        this.modelRecorded = true;
      }
      return;
    }
    this.wasted.push(`inputText (${id})`);
  }
  eraseText(_count: number, now: number) {
    this.settle(now);
    const id = this.focusedInput;
    if (!id) return;
    if (id === "studio-sketch-description") this.descriptionText = "";
    const compose = /^studio-compose-field-(\d+)$/.exec(id);
    if (compose) this.composeFields.set(Number(compose[1]), "");
    if (id === "studio-observe-report") this.observeReport = "";
    if (id === "studio-observe-note") this.observeNote = "";
  }
  hideKeyboard(_now: number) {
    this.focusedInput = null;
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
    if (step.kind === "generated" && (this.phase === "ask" || this.phase === "retry")) {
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
        this.attempts += 1;
        const right = this.picked.size === 1 && this.picked.has(step.correct);
        return this.later(latency, () => this.enter(right || (step.ladder && this.attempts > 1) ? "feedback" : "retry"), now);
      }
    }
    if ((step.kind === "generatedOrder" || step.kind === "generatedBoard") && (this.phase === "ask" || this.phase === "retry" || this.phase === "hold")) {
      const tile = /^studio-tile-(\d+)$/.exec(id);
      const cell = /^grouped-board-piece:p(\d+)-group:(\d+)$/.exec(id);
      if (step.kind === "generatedOrder" && tile && !this.ordered.includes(Number(tile[1]))) { this.ordered.push(Number(tile[1])); return; }
      if (step.kind === "generatedBoard" && cell) { this.placed.set(Number(cell[1]), Number(cell[2])); return; }
      const ready = step.kind === "generatedOrder" ? this.ordered.length > 0 : this.placed.size === step.pieces;
      if (id === "studio-send" && ready) {
        if (step.kind === "generatedOrder" && this.ordered.length === step.tiles && this.ordered.every((v, i) => v === i)) {
          // The untouched seed: held twice, then closed unscored (MAX_CLARIFICATION_HOLDS).
          const close = this.holds >= 2;
          this.holds += 1;
          this.heldSends += 1;
          return this.later(latency, () => { this.verdict = "feedback-accepted"; this.enter(close ? "feedback" : "hold"); }, now);
        }
        this.attempts += 1;
        const right = step.kind === "generatedOrder"
          ? this.ordered.length === step.key.length && this.ordered.every((v, i) => v === step.key[i])
          : step.key.every((g, p) => this.placed.get(p) === g);
        const advance = right || (step.ladder === true && this.attempts > 1);
        return this.later(latency, () => { this.verdict = right ? "feedback-ok" : "feedback-support"; this.enter(advance ? "feedback" : "retry"); }, now);
      }
    }
    if (
      (step.kind === "generatedFreeBoard" ||
        step.kind === "generatedSketch" ||
        step.kind === "generatedCompose" ||
        step.kind === "generatedObserve" ||
        step.kind === "generatedModel") &&
      (this.phase === "ask" || this.phase === "retry" || this.phase === "hold")
    ) {
      if (id === "ink-pad" && step.kind === "generatedSketch") { this.inkStrokes += 1; return; }
      if (id === "studio-sketch-description" && step.kind === "generatedSketch") { this.focusedInput = id; return; }
      const boardPiece = /^studio-board-piece-(\d+)$/.exec(id);
      if (boardPiece && (step.kind === "generatedFreeBoard" || (step.kind === "generatedSketch" && step.hasBoard))) {
        this.freeBoardPiece = Number(boardPiece[1]);
        return;
      }
      const boardCell = /^cell-([A-F][1-4])$/.exec(id);
      if (boardCell && (step.kind === "generatedFreeBoard" || (step.kind === "generatedSketch" && step.hasBoard))) {
        this.freeBoardCells.set(boardCell[1]!, this.freeBoardPiece);
        return;
      }
      const composeField = /^studio-compose-field-(\d+)$/.exec(id);
      if (composeField && step.kind === "generatedCompose") { this.focusedInput = id; return; }
      if ((id === "studio-observe-report" || id === "studio-observe-note") && step.kind === "generatedObserve") {
        this.focusedInput = id;
        return;
      }
      const obsOpt = /^studio-observe-option-(\d+)$/.exec(id);
      if (obsOpt && step.kind === "generatedObserve") {
        const n = Number(obsOpt[1]);
        this.observeOption = this.observeOption === n ? null : n;
        return;
      }
      const obsSup = /^studio-observe-support-(.+)$/.exec(id);
      if (obsSup && step.kind === "generatedObserve") {
        this.observeSupport = this.observeSupport === obsSup[1]! ? "" : obsSup[1]!;
        return;
      }
      const modelInc = /^studio-model-inc-(\d+)$/.exec(id);
      if (modelInc && step.kind === "generatedModel") {
        const idx = Number(modelInc[1]);
        this.modelCounts.set(idx, Math.min(100, (this.modelCounts.get(idx) ?? 0) + 1));
        this.modelRecorded = true;
        return;
      }
      const modelDec = /^studio-model-dec-(\d+)$/.exec(id);
      if (modelDec && step.kind === "generatedModel") {
        const idx = Number(modelDec[1]);
        this.modelCounts.set(idx, Math.max(0, (this.modelCounts.get(idx) ?? 0) - 1));
        this.modelRecorded = true;
        return;
      }
      const modelInput = /^studio-model-input-(\d+)$/.exec(id);
      if (modelInput && step.kind === "generatedModel") { this.focusedInput = id; return; }
      if (id === "studio-model-record" && step.kind === "generatedModel") { this.modelRecorded = true; return; }
      if (id === "studio-model-reset" && step.kind === "generatedModel") {
        this.modelCounts = new Map();
        this.modelRecorded = false;
        return;
      }
      if (id === "studio-send") {
        // Mirror studioResponseFacts: blank sketch (no placements and no description) or
        // unchanged compose seed is held as clarification request.
        const blankSketch =
          step.kind === "generatedSketch" &&
          this.freeBoardCells.size === 0 &&
          this.descriptionText.trim().length === 0;
        const unchangedCompose =
          step.kind === "generatedCompose" &&
          [...this.composeFields.entries()].every(([idx, text]) => {
            const cleaned = text.replace(/\s+/g, " ").trim();
            const frame = (step.frames?.[idx] ?? "").replace(/\s+/g, " ").trim();
            return cleaned.length === 0 || (frame.length > 0 && cleaned === frame);
          });
        if (blankSketch || unchangedCompose) {
          const close = this.holds >= 2;
          this.holds += 1;
          this.heldSends += 1;
          return this.later(latency, () => { this.verdict = "feedback-accepted"; this.enter(close ? "feedback" : "hold"); }, now);
        }
        this.attempts += 1;
        const advance = !step.ladder || this.attempts >= 1;
        return this.later(latency, () => { this.verdict = "feedback-accepted"; this.enter(advance ? "feedback" : "retry"); }, now);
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
