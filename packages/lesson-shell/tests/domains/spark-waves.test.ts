import { describe, expect, it } from "vitest";
import { waveScenario, deriveWaves, waveStateSchema, waveModelSchema, WAVE_SCENARIOS, WAVE_FOCUS_ASK, type WaveFocus, type WaveModel } from "../../src/teaching/domains/spark-waves.js";
import { generateSparkSegment } from "../../src/teaching/domains/spark.js";

describe("SPARK waves", () => {
  it("checks speed, period, pitch, amplitude, rays, threshold recovery and medium speeds", () => {
    const s = waveScenario({ focus: "wave", scenario: WAVE_SCENARIOS.wave[0]!, gradeBand: "68" }, WAVE_SCENARIOS.wave[0]!);
    expect(s.derived.speedLabel).toBe("6.00 m/s"); expect(s.derived.periodLabel).toBe("0.33 s"); expect(s.derived.display.waveforms[0]!.points).toHaveLength(121);
    expect(deriveWaves({ ...s, incidence: 45 }).angle).toBe("45°");
    for (const [medium, speed] of [["air", 343], ["water", 1480], ["steel", 5960], ["vacuum", null]] as const) expect(deriveWaves({ ...s, medium }).mediumSpeed).toBe(speed);
    expect(deriveWaves({ ...s, medium: "vacuum" }).sound).toBe(false);
    expect(deriveWaves({ ...s, sourceOn: false }).sees).toBe(false);
    for (const [material, interaction] of [["transparent", "Transmits light"], ["opaque", "Absorbs most incident light"], ["translucent", "Transmits scattered light"], ["mirror", "Reflects light"]] as const) expect(deriveWaves({ ...s, material }).interaction).toBe(interaction);
    const c = waveScenario({ focus: "compare", scenario: WAVE_SCENARIOS.compare[0]!, gradeBand: "68" }, WAVE_SCENARIOS.compare[0]!);
    expect(c.derived.pitch).toBe("Speaker B"); expect(c.derived.loudness).toBe("Speaker B");
    const sameAmplitude = deriveWaves({ ...c, second: { ...c.second, amplitude: c.wave.amplitude } });
    expect(sameAmplitude.display.waveforms[0]!.points).not.toEqual(sameAmplitude.display.waveforms[1]!.points);
    expect(deriveWaves({ ...c, second: { ...c.second, frequency: c.wave.frequency } }).pitch).toBe("Same pitch");
    for (const [i, recovered, errors] of [[0, "1010", 0], [1, "1100", 2], [2, "0101", 4]] as const) {
      const v = waveScenario({ focus: "digital", scenario: WAVE_SCENARIOS.digital[i]!, gradeBand: "68" }, WAVE_SCENARIOS.digital[i]!);
      expect(v.derived.recovered).toBe(recovered); expect(v.derived.errors).toBe(errors);
    }
    expect(deriveWaves({ ...s, bits: "0", noise: [0.5] }).recovered).toBe("1");
    const nearCutoff = deriveWaves({ ...s, view: "digital", bits: "0", noise: [0.49994] });
    expect(nearCutoff.recovered).toBe("0"); expect(nearCutoff.display.givens.find(r => r.label === "Received levels")!.value).toBe("0.49994");
    expect(waveStateSchema.safeParse({ ...s, bits: "" }).success).toBe(false);
    expect(waveStateSchema.safeParse({ ...s, noise: [] }).success).toBe(false);
    expect(waveStateSchema.safeParse({ ...s, wave: { ...s.wave, frequency: 0 } }).success).toBe(false);
    expect(() => deriveWaves({ ...s, noise: [0] })).toThrow();
  });
  it("avoids scored answers in tasks and demonstrated result records, then declines on exhaustion", () => {
    const spec = { focus: "wave" as const, scenario: WAVE_SCENARIOS.wave[0]!, gradeBand: "68" as const };
    const segment = generateSparkSegment(spec, { segmentId: "wave-avoid", avoid: new Set(["6.00 m/s"]) })!;
    expect(segment).not.toBeNull();
    const m = segment.model as unknown as WaveModel;
    for (const t of [m.guided, m.misconception.fresh]) expect(t.choices[t.correct]!.label).not.toBe("6.00 m/s");
    expect([...m.beats, ...m.misconception.reteach].flatMap(b => b.state.derived.display.results.map(r => r.value))).not.toContain("6.00 m/s");
    expect(generateSparkSegment(spec, { segmentId: "wave-exhausted", avoid: new Set(["6.00 m/s", "8.00 m/s", "10.00 m/s"]) })).toBeNull();
  });
  it("generates all focuses with fresh content, consistent schemas, false claims and no scores", () => {
    for (const focus of Object.keys(WAVE_SCENARIOS) as WaveFocus[]) {
      expect(WAVE_SCENARIOS[focus].length).toBeGreaterThanOrEqual(3);
      for (const scenario of WAVE_SCENARIOS[focus]) {
        const spec = { focus, scenario, gradeBand: "68" as const }, options = { segmentId: `wave:${scenario}` };
        const seg = generateSparkSegment(spec, options)!; expect(seg, scenario).not.toBeNull();
        expect(generateSparkSegment(spec, options)).toEqual(seg);
        const m = seg.model as unknown as WaveModel; expect(waveModelSchema.safeParse(m).success).toBe(true);
        expect(m.guided.state.scenario).toBe(scenario);
        expect(m.guided.ask).toBe(WAVE_FOCUS_ASK[focus]); expect(m.guided.state.derived).toEqual(deriveWaves(m.guided.state)); expect(m.misconception.claimHolds).toBe(false);
        for (const task of [m.guided, m.misconception.fresh]) {
          expect(task.choices).toHaveLength(3); expect(task.choices[task.correct]!.feedback).toBeUndefined();
          const feedback = task.choices.flatMap(c => c.feedback ? [c.feedback] : []); expect(new Set(feedback).size).toBe(2);
        }
        const broken = structuredClone(m); broken.guided.state.derived.speed += 1; expect(waveModelSchema.safeParse(broken).success).toBe(false);
        expect(JSON.stringify(m)).not.toMatch(/"(?:score|mastery)"/);
      }
    }
  });
});
