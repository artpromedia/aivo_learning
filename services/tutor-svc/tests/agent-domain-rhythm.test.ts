/**
 * All-Tutors Agentic Program — analyze_rhythm_pattern executor tests.
 *
 * The analyzer must be deterministic timing math over typed tap events,
 * honest about bad input, bounded for the turn prompt, and must carry the
 * no-audio honesty note on every successful payload — the model must never
 * be able to present the result as listening.
 *
 * Imported directly (not via src/agent/tools.js) so this suite does not
 * depend on sibling domain modules still being written.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  analyzeRhythmPattern,
  ANALYZE_RHYTHM_PATTERN_SCHEMA,
} from "../src/agent/domain/rhythm-analysis.js";
import type { DomainToolContext } from "../src/agent/tools.js";
import type { LessonObservation } from "../src/agent/orchestrator.js";

const HONESTY_NOTE =
  "deterministic timing analysis of typed tap events — no audio was recorded or analyzed";

function ctx(): DomainToolContext {
  const observation: LessonObservation = {
    beatIndex: 3,
    totalBeats: 8,
    beatKind: "guided",
    beatKinds: ["welcome", "goal", "micro", "guided", "guided", "check", "check", "celebrate"],
    prompt: "Tap along with the steady beat at 120 bpm.",
    learnerResponse: "(tapped on the pad surface)",
    isCorrect: false,
    skillId: "music.rhythm.steady-beat.2",
  };
  return { learnerId: "22222222-2222-4222-8222-222222222222", observation };
}

// 120 bpm — inter-beat interval 500 ms, match tolerance 125 ms.
const TEMPO = 120;

describe("analyze_rhythm_pattern schema", () => {
  it("advertises an object schema that admits what the tool is and is not", () => {
    assert.equal(
      (ANALYZE_RHYTHM_PATTERN_SCHEMA.parameters as { type: string }).type,
      "object",
    );
    assert.equal(ANALYZE_RHYTHM_PATTERN_SCHEMA.parameters.additionalProperties, false);
    assert.deepEqual(ANALYZE_RHYTHM_PATTERN_SCHEMA.parameters.required, [
      "onsets_ms",
      "tempo_bpm",
    ]);
    assert.match(ANALYZE_RHYTHM_PATTERN_SCHEMA.description, /no audio is recorded/i);
    assert.match(ANALYZE_RHYTHM_PATTERN_SCHEMA.description, /no pitch/i);
  });
});

describe("analyze_rhythm_pattern happy paths", () => {
  it("scores a perfect performance on the default every-beat grid", () => {
    const result = analyzeRhythmPattern(
      { onsets_ms: [0, 500, 1000, 1500], tempo_bpm: TEMPO },
      ctx(),
    );
    assert.equal(result.error, undefined);
    assert.equal(result.matched, 4);
    assert.equal(result.missed, 0);
    assert.equal(result.extra, 0);
    assert.equal(result.mean_abs_error_ms, 0);
    assert.equal(result.max_error_ms, 0);
    assert.equal(result.tendency, "steady");
    assert.equal(result.steadiness, "tight");
    assert.equal(result.note, HONESTY_NOTE);
  });

  it("detects rushing when taps land consistently early", () => {
    const result = analyzeRhythmPattern(
      { onsets_ms: [470, 960, 1465, 1975], tempo_bpm: TEMPO, pattern_beats: [1, 2, 3, 4] },
      ctx(),
    );
    assert.equal(result.matched, 4);
    assert.equal(result.tendency, "rushing", "mean signed error -32.5 ms");
    assert.equal(result.mean_abs_error_ms, 32.5);
    assert.equal(result.max_error_ms, 40);
    assert.equal(result.steadiness, "tight", "interval stddev ~8.5 ms");
  });

  it("detects dragging when taps land consistently late", () => {
    const result = analyzeRhythmPattern(
      { onsets_ms: [530, 1030, 1530, 2030], tempo_bpm: TEMPO, pattern_beats: [1, 2, 3, 4] },
      ctx(),
    );
    assert.equal(result.tendency, "dragging");
    assert.equal(result.mean_abs_error_ms, 30);
  });

  it("holds 'steady' at exactly ±15 ms mean error and tips just past it", () => {
    const atBoundary = analyzeRhythmPattern(
      { onsets_ms: [485, 985, 1485, 1985], tempo_bpm: TEMPO, pattern_beats: [1, 2, 3, 4] },
      ctx(),
    );
    assert.equal(atBoundary.tendency, "steady", "-15 ms exactly is not < -15");
    const pastBoundary = analyzeRhythmPattern(
      { onsets_ms: [484, 984, 1484, 1984], tempo_bpm: TEMPO, pattern_beats: [1, 2, 3, 4] },
      ctx(),
    );
    assert.equal(pastBoundary.tendency, "rushing");
  });

  it("counts missed and extra onsets separately from matches", () => {
    const result = analyzeRhythmPattern(
      { onsets_ms: [0, 505, 700, 1500], tempo_bpm: TEMPO, pattern_beats: [0, 1, 2, 3] },
      ctx(),
    );
    assert.equal(result.matched, 3, "0, 505, 1500 match beats 0, 1, 3");
    assert.equal(result.missed, 1, "beat 2 (1000 ms) never got a tap");
    assert.equal(result.extra, 1, "700 ms is over 125 ms from any unmatched beat");
    assert.equal(result.mean_abs_error_ms, 1.7, "(0 + 5 + 0)/3 rounded to 1 decimal");
    assert.equal(result.max_error_ms, 5);
    assert.equal(result.steadiness, "loose", "the stray tap wrecks interval spread");
  });

  it("matches at exactly the 25% tolerance and refuses just past it", () => {
    const onEdge = analyzeRhythmPattern(
      { onsets_ms: [625], tempo_bpm: TEMPO, pattern_beats: [1] },
      ctx(),
    );
    assert.equal(onEdge.matched, 1, "125 ms off at a 125 ms tolerance still matches");
    assert.equal(onEdge.tendency, "dragging");

    const pastEdge = analyzeRhythmPattern(
      { onsets_ms: [626], tempo_bpm: TEMPO, pattern_beats: [1] },
      ctx(),
    );
    assert.equal(pastEdge.matched, 0);
    assert.equal(pastEdge.missed, 1);
    assert.equal(pastEdge.extra, 1);
    // With zero matches there is no timing evidence — nulls, never guesses.
    assert.equal(pastEdge.mean_abs_error_ms, null);
    assert.equal(pastEdge.max_error_ms, null);
    assert.equal(pastEdge.tendency, null);
    assert.equal(pastEdge.note, HONESTY_NOTE);
  });

  it("snaps the default grid to the taps' span, wherever the learner started", () => {
    const result = analyzeRhythmPattern(
      { onsets_ms: [1005, 1495, 2010, 2500], tempo_bpm: TEMPO },
      ctx(),
    );
    assert.equal(result.matched, 4, "grid covers beats 2..5, not 0..5");
    assert.equal(result.missed, 0);
    assert.equal(result.mean_abs_error_ms, 5);
    assert.equal(result.max_error_ms, 10);
    assert.equal(result.tendency, "steady");
  });

  it("sorts unordered onsets before analysis", () => {
    const sorted = analyzeRhythmPattern(
      { onsets_ms: [1005, 1495, 2010, 2500], tempo_bpm: TEMPO },
      ctx(),
    );
    const shuffled = analyzeRhythmPattern(
      { onsets_ms: [2010, 1005, 2500, 1495], tempo_bpm: TEMPO },
      ctx(),
    );
    assert.deepEqual(shuffled, sorted);
  });

  it("supports sub-beat pattern positions (eighth notes)", () => {
    const result = analyzeRhythmPattern(
      { onsets_ms: [0, 250, 500, 750], tempo_bpm: TEMPO, pattern_beats: [0, 0.5, 1, 1.5] },
      ctx(),
    );
    assert.equal(result.matched, 4);
    assert.equal(result.missed, 0);
    assert.equal(result.steadiness, "tight");
  });

  it("dedupes repeated pattern positions so one tap cannot count twice", () => {
    const result = analyzeRhythmPattern(
      { onsets_ms: [0, 500], tempo_bpm: TEMPO, pattern_beats: [0, 0, 1, 1] },
      ctx(),
    );
    assert.equal(result.matched, 2);
    assert.equal(result.missed, 0);
    assert.equal(result.extra, 0);
  });

  it("classifies steadiness independently of tendency", () => {
    const moderate = analyzeRhythmPattern(
      { onsets_ms: [0, 460, 1000, 1540], tempo_bpm: TEMPO },
      ctx(),
    );
    assert.equal(moderate.tendency, "steady", "errors cancel out to a 0 ms mean");
    assert.equal(moderate.steadiness, "moderate", "but the intervals wobble ~38 ms");

    const loose = analyzeRhythmPattern(
      { onsets_ms: [0, 400, 1100, 1500], tempo_bpm: TEMPO },
      ctx(),
    );
    assert.equal(loose.tendency, "steady");
    assert.equal(loose.steadiness, "loose");
  });

  it("returns null steadiness below three taps instead of a hollow 'tight'", () => {
    const result = analyzeRhythmPattern({ onsets_ms: [500, 1000], tempo_bpm: TEMPO }, ctx());
    assert.equal(result.matched, 2);
    assert.equal(result.steadiness, null);
  });

  it("treats beats_per_bar as validated context that never moves the math", () => {
    const without = analyzeRhythmPattern(
      { onsets_ms: [0, 500, 1000, 1500], tempo_bpm: TEMPO },
      ctx(),
    );
    const withMeter = analyzeRhythmPattern(
      { onsets_ms: [0, 500, 1000, 1500], tempo_bpm: TEMPO, beats_per_bar: 3 },
      ctx(),
    );
    assert.deepEqual(withMeter, without);
  });
});

describe("analyze_rhythm_pattern honest failures", () => {
  it("refuses missing or non-array onsets_ms", () => {
    for (const onsets of [undefined, "0,500,1000", 500, { 0: 0 }]) {
      const result = analyzeRhythmPattern(
        { onsets_ms: onsets, tempo_bpm: TEMPO } as Record<string, unknown>,
        ctx(),
      );
      assert.ok(typeof result.error === "string" && result.error.includes("onsets_ms"));
    }
  });

  it("refuses empty onsets with a next step, not a zeroed report", () => {
    const result = analyzeRhythmPattern({ onsets_ms: [], tempo_bpm: TEMPO }, ctx());
    assert.ok(typeof result.error === "string" && result.error.includes("no taps"));
    assert.equal(result.matched, undefined);
  });

  it("refuses more than 256 onsets", () => {
    const result = analyzeRhythmPattern(
      { onsets_ms: Array.from({ length: 257 }, (_, i) => i * 500), tempo_bpm: TEMPO },
      ctx(),
    );
    assert.ok(typeof result.error === "string" && result.error.includes("too many onsets"));
  });

  it("refuses non-finite, negative, or non-number onset entries", () => {
    for (const bad of [[0, NaN], [0, Infinity], [0, -5], [0, "500"], [0, null]]) {
      const result = analyzeRhythmPattern(
        { onsets_ms: bad, tempo_bpm: TEMPO } as Record<string, unknown>,
        ctx(),
      );
      assert.ok(
        typeof result.error === "string" && result.error.includes("finite, non-negative"),
        `accepted ${JSON.stringify(bad)}`,
      );
    }
  });

  it("refuses tempo outside 30-300 or non-numeric", () => {
    for (const tempo of [undefined, 29.9, 300.1, 0, -120, NaN, Infinity, "120"]) {
      const result = analyzeRhythmPattern(
        { onsets_ms: [0, 500], tempo_bpm: tempo } as Record<string, unknown>,
        ctx(),
      );
      assert.ok(
        typeof result.error === "string" && result.error.includes("tempo_bpm"),
        `accepted tempo ${String(tempo)}`,
      );
    }
  });

  it("refuses an out-of-range or fractional beats_per_bar", () => {
    for (const bpb of [1, 13, 4.5, "4"]) {
      const result = analyzeRhythmPattern(
        { onsets_ms: [0, 500], tempo_bpm: TEMPO, beats_per_bar: bpb } as Record<string, unknown>,
        ctx(),
      );
      assert.ok(
        typeof result.error === "string" && result.error.includes("beats_per_bar"),
        `accepted beats_per_bar ${String(bpb)}`,
      );
    }
  });

  it("refuses an invalid pattern_beats instead of guessing a grid", () => {
    const cases: Array<Record<string, unknown>> = [
      { pattern_beats: [] },
      { pattern_beats: "0,1,2,3" },
      { pattern_beats: [0, -1] },
      { pattern_beats: [0, NaN] },
      { pattern_beats: Array.from({ length: 257 }, (_, i) => i) },
    ];
    for (const extra of cases) {
      const result = analyzeRhythmPattern(
        { onsets_ms: [0, 500], tempo_bpm: TEMPO, ...extra },
        ctx(),
      );
      assert.ok(
        typeof result.error === "string" && result.error.includes("pattern_beats"),
        `accepted ${JSON.stringify(extra)}`,
      );
    }
  });

  it("refuses a tap span too long for the default grid, pointing at pattern_beats", () => {
    const result = analyzeRhythmPattern(
      { onsets_ms: [0, 10_000_000], tempo_bpm: 300 },
      ctx(),
    );
    assert.ok(typeof result.error === "string" && result.error.includes("pattern_beats"));
  });

  it("never throws on hostile input", () => {
    const hostile: Array<Record<string, unknown>> = [
      {},
      { onsets_ms: null, tempo_bpm: null },
      { onsets_ms: [{}], tempo_bpm: TEMPO },
      { onsets_ms: [0], tempo_bpm: TEMPO, pattern_beats: [{}] },
      { onsets_ms: [0], tempo_bpm: TEMPO, beats_per_bar: Number.MAX_SAFE_INTEGER },
    ];
    for (const args of hostile) {
      assert.doesNotThrow(() => analyzeRhythmPattern(args, ctx()));
    }
  });
});

describe("analyze_rhythm_pattern safety invariants and bounding", () => {
  it("carries the no-audio honesty note on every successful payload", () => {
    const payloads = [
      analyzeRhythmPattern({ onsets_ms: [0, 500, 1000], tempo_bpm: TEMPO }, ctx()),
      analyzeRhythmPattern({ onsets_ms: [626], tempo_bpm: TEMPO, pattern_beats: [1] }, ctx()),
      analyzeRhythmPattern(
        { onsets_ms: [470, 960, 1465], tempo_bpm: TEMPO, pattern_beats: [1, 2, 3] },
        ctx(),
      ),
    ];
    for (const p of payloads) {
      assert.equal(p.error, undefined);
      assert.equal(p.note, HONESTY_NOTE);
    }
  });

  it("emits exactly the documented flat keys — no arrays, no echoes of the taps", () => {
    const result = analyzeRhythmPattern(
      { onsets_ms: [0, 500, 1000, 1500], tempo_bpm: TEMPO },
      ctx(),
    );
    assert.deepEqual(Object.keys(result).sort(), [
      "extra",
      "matched",
      "max_error_ms",
      "mean_abs_error_ms",
      "missed",
      "note",
      "steadiness",
      "tendency",
    ]);
    for (const v of Object.values(result)) {
      assert.ok(!Array.isArray(v), "payload must stay scalar");
      if (typeof v === "string") assert.ok(v.length <= 200);
    }
  });

  it("never claims pitch or audio analysis anywhere in the payload", () => {
    const result = analyzeRhythmPattern(
      { onsets_ms: [0, 500, 1000, 1500], tempo_bpm: TEMPO },
      ctx(),
    );
    const text = JSON.stringify(result).toLowerCase();
    assert.ok(!text.includes("pitch"));
    assert.ok(!/(?<!no )audio/.test(text), "audio may only appear inside the denial");
  });

  it("is deterministic: identical taps yield an identical payload", () => {
    const args = { onsets_ms: [10, 490, 1010, 1505], tempo_bpm: TEMPO, beats_per_bar: 4 };
    const a = analyzeRhythmPattern({ ...args, onsets_ms: [...args.onsets_ms] }, ctx());
    const b = analyzeRhythmPattern({ ...args, onsets_ms: [...args.onsets_ms] }, ctx());
    assert.deepEqual(a, b);
  });
});
