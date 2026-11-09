/**
 * C03 (fix-2) — a skip carries the playhead it was taken from.
 *
 * The web and native players post `explainer_skipped` with the real
 * `positionBucket`; the ledger records that as progress so an honest
 * "watched this far, then skipped" is never stored as "never reached".
 * Progress only ever moves forward on a skip, and a skip from the offer
 * (position 0, nothing watched) leaves progress untouched.
 */
import { describe, expect, it } from "vitest";
import { applyExplainerLedgerEvent, INITIAL_EXPLAINER_LEDGER } from "../src/state.js";

const at = "2026-09-21T12:00:00.000Z";

describe("skipped events carry the playhead into the ledger", () => {
  it("records the skip position as progress when it is further than what was recorded", () => {
    const played = applyExplainerLedgerEvent(INITIAL_EXPLAINER_LEDGER, { type: "played", positionMs: 0, at });
    const skipped = applyExplainerLedgerEvent(played, { type: "skipped", at, positionMs: 20_000 });
    expect(skipped.state).toBe("skipped");
    expect(skipped.progressMs).toBe(20_000);
    expect(skipped.skippedAt).toBe(at);
  });

  it("never moves progress backwards, and a skip from the offer leaves it untouched", () => {
    const far = applyExplainerLedgerEvent(INITIAL_EXPLAINER_LEDGER, { type: "progress", positionMs: 30_000, at });
    expect(applyExplainerLedgerEvent(far, { type: "skipped", at, positionMs: 5_000 }).progressMs).toBe(30_000);
    const offerSkip = applyExplainerLedgerEvent(INITIAL_EXPLAINER_LEDGER, { type: "skipped", at, positionMs: 0 });
    expect(offerSkip.state).toBe("skipped");
    expect(offerSkip.progressMs).toBeNull();
    // Pre-fix-2 callers (no position) behave exactly as before.
    expect(applyExplainerLedgerEvent(INITIAL_EXPLAINER_LEDGER, { type: "skipped", at }).progressMs).toBeNull();
  });

  it("a completed ledger is never downgraded by a positioned skip", () => {
    const done = applyExplainerLedgerEvent(INITIAL_EXPLAINER_LEDGER, { type: "completed", at });
    expect(applyExplainerLedgerEvent(done, { type: "skipped", at, positionMs: 9_000 })).toBe(done);
  });
});
