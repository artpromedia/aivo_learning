/**
 * Honest baseline provenance + the typed llm_required pause (ADR 0014
 * Decision 5, design `Baseline Warm-up.dc.html`).
 *
 *   1. The item card's monospace chip describes the serving the SERVER
 *      actually made — an llm_preferred run that fell back to the reviewed
 *      bank must say so, and an item with no server provenance gets NO chip
 *      rather than an invented one.
 *   2. A `baseline_item_generation_unavailable` 503 survives the transport as
 *      a first-class code with its typed reason. This is the whole basis of
 *      the resumable pause card: flattened to a bare SVC_503 it would be
 *      indistinguishable from an outage, and the runner would hand the child
 *      to the legacy local quiz — the silent bank substitution ADR 0014
 *      forbids, arriving by a side door.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  provenanceChip,
  isBaselineItemUnavailable,
  baselineItemUnavailableReason,
  respondAdaptiveBaseline,
  skipAdaptiveBaselineItem,
  startAdaptiveBaseline,
  BASELINE_ITEM_UNAVAILABLE,
  type RenderItem,
} from "@/lib/api/baseline-new";

const item = (over: Partial<RenderItem>): RenderItem => ({
  servedActivityId: "m1",
  prompt: "How many ducks?",
  choices: [{ id: "a", label: "4" }],
  surface: "multiple_choice",
  modalities: ["visual"],
  lightReading: true,
  ...over,
});

describe("provenanceChip", () => {
  it("labels a reviewed-bank serving with its frozen instance number", () => {
    expect(provenanceChip(item({ sourceMode: "reviewed_bank", itemMode: "reviewed_bank", servedSequence: 0 })))
      .toBe("reviewed_bank · frozen item 1");
    expect(provenanceChip(item({ sourceMode: "reviewed_bank", itemMode: "reviewed_bank", servedSequence: 3 })))
      .toBe("reviewed_bank · frozen item 4");
  });

  it("distinguishes llm_preferred from certification-gated llm_required", () => {
    expect(provenanceChip(item({ sourceMode: "llm_generated", itemMode: "llm_preferred", servedSequence: 1 })))
      .toBe("llm_preferred · presentation individualized · verified vs blueprint");
    expect(provenanceChip(item({ sourceMode: "llm_generated", itemMode: "llm_required", servedSequence: 1 })))
      .toBe("llm_required · certification-gated");
  });

  it("never claims an individualized presentation for a bank fallback", () => {
    const chip = provenanceChip(
      item({ sourceMode: "reviewed_bank_fallback", itemMode: "llm_preferred", servedSequence: 2 }),
    );
    expect(chip).toBe("llm_preferred · reviewed_bank fallback · frozen item 3");
    expect(chip).not.toContain("individualized");
  });

  it("omits the chip when the server sent no provenance (legacy sessions)", () => {
    expect(provenanceChip(item({}))).toBeNull();
    expect(provenanceChip(null)).toBeNull();
  });
});

describe("typed llm_required pause", () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  const unavailable503 = () =>
    new Response(
      JSON.stringify({
        error: BASELINE_ITEM_UNAVAILABLE,
        code: BASELINE_ITEM_UNAVAILABLE,
        retryable: true,
        state: "preparing",
        reason: "timeout",
      }),
      { status: 503, headers: { "content-type": "application/json" } },
    );

  it("surfaces start / respond / skip failures as the typed, resumable code", async () => {
    fetchMock.mockImplementation(() => Promise.resolve(unavailable503()));

    for (const call of [
      () => startAdaptiveBaseline("l1"),
      () => respondAdaptiveBaseline("l1", "s1", "m1", "a"),
      () => skipAdaptiveBaselineItem("l1", "s1", "m1"),
    ]) {
      const res = await call();
      expect(res.status).toBe("error");
      if (res.status !== "error") return;
      expect(res.error?.code).toBe(BASELINE_ITEM_UNAVAILABLE);
      expect(isBaselineItemUnavailable(res.error)).toBe(true);
      // The typed reason survives too — it is what the pause card's telemetry
      // and any operator follow-up hang off.
      expect(baselineItemUnavailableReason(res.error)).toBe("timeout");
      expect(res.error?.details?.state).toBe("preparing");
    }
  });

  it("leaves an ordinary service outage alone (no false pause)", async () => {
    fetchMock.mockImplementation(() =>
      Promise.resolve(
        new Response(JSON.stringify({ error: { code: "SERVICE_UNCONFIGURED", message: "no url" } }), {
          status: 503,
          headers: { "content-type": "application/json" },
        }),
      ),
    );
    const res = await startAdaptiveBaseline("l1");
    expect(res.status).toBe("error");
    if (res.status !== "error") return;
    expect(res.error?.code).toBe("SERVICE_UNCONFIGURED");
    expect(isBaselineItemUnavailable(res.error)).toBe(false);
    expect(baselineItemUnavailableReason(res.error)).toBeNull();
  });
});
