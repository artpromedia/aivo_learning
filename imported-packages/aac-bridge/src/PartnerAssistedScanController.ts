/**
 * PartnerAssistedScanController — partner-assisted (facilitated) scanning
 * (previously a reserved `partner_assisted` type with no runtime).
 *
 * In partner-assisted scanning a communication partner (teacher/therapist/
 * caregiver) moves a highlight across the choices and the learner signals
 * "that one" (a vocalisation, gesture, or switch) which the partner confirms.
 * Unlike auto-scan there is NO timer — the partner drives stepping with
 * `next()`/`previous()` and commits with `select()`. A partner may also
 * `selectAt(index)` directly. Every activation emits an AACEvent with method
 * `partner_assisted`.
 *
 * Pure TS (no DOM): the host renders the highlighted item and wires partner
 * controls to these methods.
 */
import type { AACEvent, SymbolItem } from "./types.js";

export interface PartnerScanConfig {
  /** Wrap from the last item back to the first (default true). */
  wrap?: boolean;
  /** Auditory feedback flag surfaced to the host (the controller does not
   *  itself speak; the host reads this). */
  auditoryFeedback?: boolean;
}

export class PartnerAssistedScanController {
  private index = 0;
  private highlightListeners: Array<(item: SymbolItem | null, index: number) => void> = [];
  private activationListeners: Array<(ev: AACEvent) => void> = [];

  constructor(
    private items: SymbolItem[],
    private config: PartnerScanConfig = {},
  ) {}

  /** Replace the item set (e.g. a new board page); resets the cursor. */
  setItems(items: SymbolItem[]): void {
    this.items = items;
    this.index = 0;
    this._notify();
  }

  /** Move the highlight forward one item (partner-driven, no timer). */
  next(): void {
    if (this.items.length === 0) return;
    const wrap = this.config.wrap ?? true;
    if (this.index >= this.items.length - 1) {
      this.index = wrap ? 0 : this.items.length - 1;
    } else {
      this.index += 1;
    }
    this._notify();
  }

  /** Move the highlight back one item. */
  previous(): void {
    if (this.items.length === 0) return;
    const wrap = this.config.wrap ?? true;
    if (this.index <= 0) {
      this.index = wrap ? this.items.length - 1 : 0;
    } else {
      this.index -= 1;
    }
    this._notify();
  }

  /** Confirm the currently highlighted item on the learner's behalf. */
  select(): AACEvent | null {
    const item = this.getHighlightedItem();
    if (!item) return null;
    const ev: AACEvent = {
      method: "partner_assisted",
      targetId: item.id,
      timestamp: Date.now(),
      scanStep: this.index,
    };
    for (const l of this.activationListeners) l(ev);
    return ev;
  }

  /** Jump the highlight to a specific index and select it directly. */
  selectAt(index: number): AACEvent | null {
    if (index < 0 || index >= this.items.length) return null;
    this.index = index;
    this._notify();
    return this.select();
  }

  getHighlightedItem(): SymbolItem | null {
    if (this.items.length === 0) return null;
    return this.items[this.index] ?? null;
  }

  getIndex(): number {
    return this.index;
  }

  onHighlight(cb: (item: SymbolItem | null, index: number) => void): () => void {
    this.highlightListeners.push(cb);
    return () => {
      this.highlightListeners = this.highlightListeners.filter((l) => l !== cb);
    };
  }

  onActivate(cb: (ev: AACEvent) => void): () => void {
    this.activationListeners.push(cb);
    return () => {
      this.activationListeners = this.activationListeners.filter((l) => l !== cb);
    };
  }

  private _notify(): void {
    const item = this.getHighlightedItem();
    for (const l of this.highlightListeners) l(item, this.index);
  }
}
