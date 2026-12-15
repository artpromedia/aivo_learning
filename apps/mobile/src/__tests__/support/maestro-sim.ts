/**
 * A small interpreter for the subset of Maestro the lesson walks use, with
 * Maestro's own waiting rules, so a walk can be executed against a model of
 * the lesson screen in a unit test.
 *
 * It exists because the cost of a walk is decided by rules that are easy to
 * get wrong on paper (maestro-orchestra Orchestra.kt, checked at 2.x):
 *
 *   - an optional lookup, and every `when:` / `while:` condition, waits up
 *     to 7 000 ms; a required lookup waits up to 17 000 ms;
 *   - every such wait is measured from the last MUTATING command (a tap, a
 *     swipe, a successful scroll, an evalScript), not from when the lookup
 *     starts (`adjustedToLatestInteraction`);
 *   - `notVisible` polls with a fixed 500 ms lookup, so it costs half a
 *     second when the element is absent and the rest of the window when it
 *     is present;
 *   - a condition evaluates platform, then visible, then notVisible, then
 *     the script (`true:`), stopping at the first that fails;
 *   - `repeat` runs while its `while:` holds and the count is under `times`.
 *
 * It is a model, not Maestro: it proves a walk's LOGIC against a screen
 * model and compares walks under the same rules. Only a device proves the
 * screen model.
 */
export type Selector = { id?: string; text?: string; enabled?: boolean; selected?: boolean; index?: number; below?: Selector; above?: Selector };
export type Element = { id?: string; text?: string; enabled?: boolean; selected?: boolean; y?: number };

export interface Screen {
  /** Elements in the accessibility tree at `now` (ms). */
  elements(now: number): Element[];
  tap(element: Element, now: number): void;
  /** One scroll gesture of the lesson column. */
  scroll(direction: "UP" | "DOWN", now: number, opts?: { center?: boolean; selector?: Selector }): void;
  swipe(now: number, direction?: "UP" | "DOWN"): void;
  swipeOn?(element: Element, direction: string, now: number): void;
  inputText?(text: string, now: number): void;
  eraseText?(count: number, now: number): void;
  hideKeyboard?(now: number): void;
  openLink?(link: string, now: number): void;
}

export interface SimOptions {
  platform: "Android" | "iOS";
  screen: Screen;
  /** file name (as written in `runFlow: file:`, basename) → parsed YAML documents */
  files: Record<string, unknown[]>;
  env?: Record<string, string>;
  /** cost of one accessibility-tree read, ms */
  readMs?: number;
}

export class FlowFailed extends Error {}

const LOOKUP_MS = 17_000;
const OPTIONAL_LOOKUP_MS = 7_000;

export class MaestroSim {
  now = 0;
  lastInteraction = 0;
  output: Record<string, unknown> = {};
  /** every command that did something, in order */
  trail: string[] = [];
  /** ms spent in lookups that ended without finding their element */
  missedWaitMs = 0;
  taps: string[] = [];
  private env: Record<string, string>;
  private readMs: number;
  private opts: SimOptions;

  constructor(opts: SimOptions) {
    this.opts = opts;
    this.env = { ...(opts.env ?? {}) };
    this.readMs = opts.readMs ?? (opts.platform === "iOS" ? 1500 : 300);
  }

  /** Run the commands of a flow document list (config document first). */
  runFile(name: string, env: Record<string, string> = {}): boolean {
    const docs = this.opts.files[name.split("/").pop()!];
    if (!docs) throw new Error(`simulator has no file ${name}`);
    const saved = this.env;
    this.env = { ...saved, ...env };
    try {
      return this.runCommands(docs[docs.length - 1] as unknown[]);
    } finally {
      this.env = saved;
    }
  }

  runCommands(commands: unknown[]): boolean {
    let mutated = false;
    for (const raw of commands) {
      const mutating = this.run(raw);
      if (mutating) {
        mutated = true;
        this.lastInteraction = this.now;
      }
    }
    return mutated;
  }

  // ── scripting ──────────────────────────────────────────────────────────────
  private js(expression: string): unknown {
    const names = Object.keys(this.env);
    // eslint-disable-next-line @typescript-eslint/no-implied-eval, no-new-func
    return new Function("output", ...names, `return (${expression});`)(this.output, ...names.map((n) => this.env[n]));
  }
  private text(value: unknown): string {
    return String(value).replace(/\$\{([^}]*)\}/g, (_, expr) => String(this.js(expr)));
  }
  private selector(raw: unknown): Selector {
    if (typeof raw === "string") return { text: this.text(raw) };
    const s = raw as Record<string, unknown>;
    return {
      ...(s.id !== undefined ? { id: this.text(s.id) } : {}),
      ...(s.text !== undefined ? { text: this.text(s.text) } : {}),
      ...(s.enabled !== undefined ? { enabled: Boolean(s.enabled) } : {}),
      ...(s.selected !== undefined ? { selected: Boolean(s.selected) } : {}),
      ...(s.index !== undefined ? { index: Number(s.index) } : {}),
      ...(s.below !== undefined ? { below: this.selector(s.below) } : {}),
      ...(s.above !== undefined ? { above: this.selector(s.above) } : {}),
    };
  }

  // ── lookups ────────────────────────────────────────────────────────────────
  private adjusted(ms: number): number {
    return Math.max(0, ms - (this.now - this.lastInteraction));
  }
  private matchNow(selector: Selector): Element | null {
    const all = this.opts.screen.elements(this.now);
    const full = (pattern: string, value: string | undefined) => value !== undefined && new RegExp(`^(?:${pattern})$`).test(value);
    const belowAnchor = selector.below ? all.find((e) => this.matches(e, selector.below!, full)) : null;
    if (selector.below && !belowAnchor) return null;
    const aboveAnchor = selector.above ? all.find((e) => this.matches(e, selector.above!, full)) : null;
    if (selector.above && !aboveAnchor) return null;
    // `index` picks the n-th match in tree order, as Maestro's does.
    return (
      all.filter(
        (e) =>
          this.matches(e, selector, full) &&
          (!belowAnchor || (e.y ?? 0) > (belowAnchor.y ?? 0)) &&
          (!aboveAnchor || (e.y ?? 0) < (aboveAnchor.y ?? 0)),
      )[selector.index ?? 0] ?? null
    );
  }
  private matches(e: Element, s: Selector, full: (p: string, v: string | undefined) => boolean): boolean {
    if (s.id !== undefined && !full(s.id, e.id)) return false;
    if (s.text !== undefined && !full(s.text, e.text)) return false;
    if (s.enabled !== undefined && (e.enabled ?? true) !== s.enabled) return false;
    if (s.selected !== undefined && (e.selected ?? false) !== s.selected) return false;
    return true;
  }
  /** Poll for the element until `timeoutMs` from now; one read at least. */
  private find(selector: Selector, timeoutMs: number): Element | null {
    const deadline = this.now + timeoutMs;
    const started = this.now;
    for (;;) {
      this.now += this.readMs;
      const found = this.matchNow(selector);
      if (found) return found;
      if (this.now >= deadline) {
        this.missedWaitMs += this.now - started;
        return null;
      }
      this.now = Math.min(deadline, this.now + 200);
    }
  }

  condition(raw: unknown, timeoutMs?: number): boolean {
    if (raw === undefined || raw === null) return true;
    const c = raw as Record<string, unknown>;
    if (c.platform !== undefined && String(c.platform).toLowerCase() !== this.opts.platform.toLowerCase()) return false;
    if (c.visible !== undefined) {
      if (!this.find(this.selector(c.visible), this.adjusted(timeoutMs ?? OPTIONAL_LOOKUP_MS))) return false;
    }
    if (c.notVisible !== undefined) {
      const selector = this.selector(c.notVisible);
      const deadline = this.now + this.adjusted(timeoutMs ?? OPTIONAL_LOOKUP_MS);
      let gone = false;
      for (;;) {
        // Maestro's inner lookup is a fixed 500 ms.
        const probeEnd = this.now + 500;
        let seen = false;
        for (;;) {
          this.now += this.readMs;
          if (this.matchNow(selector)) {
            seen = true;
            break;
          }
          if (this.now >= probeEnd) break;
        }
        if (!seen) {
          gone = true;
          break;
        }
        if (this.now >= deadline) break;
        this.now = Math.min(deadline, this.now + 200);
      }
      if (!gone) return false;
    }
    const script = c.true ?? (c as Record<string, unknown>)["true"];
    if (script !== undefined) {
      const value = this.text(script);
      if (value === "" || value === "false" || value === "undefined" || value === "null" || Number(value) === 0) return false;
    }
    return true;
  }

  // ── commands ───────────────────────────────────────────────────────────────
  /** Returns whether the command mutated the device (Maestro's `mutating`). */
  run(raw: unknown): boolean {
    if (typeof raw === "string") {
      if (raw === "hideKeyboard") {
        this.now += 150;
        this.opts.screen.hideKeyboard?.(this.now);
        this.trail.push("hideKeyboard");
        return true;
      }
      if (raw === "scroll") {
        this.now += 300;
        this.opts.screen.scroll("DOWN", this.now);
        this.trail.push("scroll");
        return true;
      }
      throw new Error(`simulator does not model command ${raw}`);
    }
    const [name, body] = Object.entries(raw as Record<string, unknown>)[0]!;
    const b = (body ?? {}) as Record<string, unknown>;
    switch (name) {
      case "openLink": {
        const link = typeof body === "string" ? this.text(body) : this.text(b.link ?? "");
        this.now += 300;
        this.opts.screen.openLink?.(link, this.now);
        this.trail.push(`openLink ${link}`);
        return true;
      }
      case "evalScript":
        this.js(String(body).replace(/^\$\{([\s\S]*)\}$/, "$1"));
        this.now += 5;
        return true;
      case "tapOn": {
        const selector = this.selector(body);
        const optional = b.optional === true;
        const element = this.find(selector, this.adjusted(optional ? OPTIONAL_LOOKUP_MS : LOOKUP_MS));
        if (!element) {
          if (optional) return false;
          throw new FlowFailed(`Element not found: ${JSON.stringify(selector)}`);
        }
        this.now += 300;
        this.taps.push(element.id ?? element.text ?? "?");
        this.trail.push(`tap ${element.id ?? element.text}`);
        this.opts.screen.tap(element, this.now);
        return true;
      }
      case "inputText": {
        const value = this.text(body);
        this.now += 250;
        this.opts.screen.inputText?.(value, this.now);
        this.trail.push(`inputText ${value.length}ch`);
        return true;
      }
      case "eraseText": {
        const count = Number(body ?? 1);
        this.now += 100;
        this.opts.screen.eraseText?.(count, this.now);
        this.trail.push(`eraseText ${count}`);
        return true;
      }
      case "hideKeyboard": {
        this.now += 150;
        this.opts.screen.hideKeyboard?.(this.now);
        this.trail.push("hideKeyboard");
        return true;
      }
      case "scrollUntilVisible": {
        const selector = this.selector(b.element);
        const optional = b.optional === true;
        const center = b.centerElement === true;
        const deadline = this.now + Number(b.timeout ?? 20_000);
        for (;;) {
          this.now += this.readMs;
          const found = this.matchNow(selector);
          if (found) {
            if (center) {
              this.opts.screen.scroll(String(b.direction ?? "DOWN") as "UP" | "DOWN", this.now, { center: true, selector });
            }
            this.trail.push(`scrolled to ${selector.id ?? selector.text}`);
            return true;
          }
          if (this.now >= deadline) {
            if (optional) return false;
            throw new FlowFailed(`No visible element found: ${JSON.stringify(selector)}`);
          }
          // A scroll that never finds its element throws before Maestro marks
          // the command mutating, so the gestures do not restart the window.
          this.opts.screen.scroll(String(b.direction ?? "DOWN") as "UP" | "DOWN", this.now, { center, selector });
          this.now += 1000;
        }
      }
      case "swipe": {
        this.now += Number(b.duration ?? 400) + 300;
        if (b.from !== undefined) {
          const selector = this.selector(b.from);
          const optional = b.optional === true;
          const element = this.find(selector, this.adjusted(optional ? OPTIONAL_LOOKUP_MS : LOOKUP_MS));
          if (!element) {
            if (optional) return false;
            throw new FlowFailed(`Element not found for swipe: ${JSON.stringify(selector)}`);
          }
          this.opts.screen.swipeOn?.(element, String(b.direction ?? "RIGHT"), this.now);
          this.trail.push(`swipe ${element.id ?? element.text}`);
          return true;
        }
        const startY = Number(String(b.start ?? "").split(",")[1]?.replace(/[^0-9.-]/g, "") ?? NaN);
        const endY = Number(String(b.end ?? "").split(",")[1]?.replace(/[^0-9.-]/g, "") ?? NaN);
        const dir = Number.isFinite(startY) && Number.isFinite(endY) ? (endY > startY ? "UP" : "DOWN") : "DOWN";
        this.opts.screen.swipe(this.now, dir);
        this.trail.push("swipe");
        return true;
      }
      case "extendedWaitUntil": {
        const ok = this.condition({ visible: b.visible, notVisible: b.notVisible }, Number(b.timeout ?? LOOKUP_MS));
        if (!ok && b.optional !== true) throw new FlowFailed(`Assertion is false: ${JSON.stringify(b.visible ?? b.notVisible)}`);
        return false;
      }
      case "assertNotVisible": {
        if (!this.condition({ notVisible: body })) throw new FlowFailed(`Assertion is false: not visible ${JSON.stringify(body)}`);
        return false;
      }
      case "assertVisible": {
        if (!this.find(this.selector(body), this.adjusted(LOOKUP_MS))) throw new FlowFailed(`Assertion is false: visible ${JSON.stringify(body)}`);
        return false;
      }
      case "runFlow": {
        if (!this.condition(b.when)) return false;
        if (b.file !== undefined) return this.runFile(String(b.file), (b.env ?? {}) as Record<string, string>);
        return this.runCommands((b.commands ?? []) as unknown[]);
      }
      case "repeat": {
        const max = b.times !== undefined ? Number(this.text(b.times)) : Number.MAX_SAFE_INTEGER;
        let count = 0;
        let mutated = false;
        while ((b.while === undefined || this.condition(b.while)) && count < max) {
          if (this.runCommands((b.commands ?? []) as unknown[])) mutated = true;
          count += 1;
        }
        this.trail.push(`repeat ran ${count}`);
        return mutated;
      }
      default:
        throw new Error(`simulator does not model command ${name}`);
    }
  }
}
