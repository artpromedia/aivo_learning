import { describe, expect, it } from "vitest";
import { WAVE_ALLOWED_CLAIMS, WAVE_SCENARIOS, generateWaveModel, waveModelSchema, type WaveFocus } from "../../src/teaching/domains/spark-waves.js";
import { CIRCUIT_ALLOWED_CLAIMS, CIRCUIT_SCENARIOS, CIRCUIT_FOCUS_ASK, circuitAnswer, circuitScenario, generateCircuitModel, circuitModelSchema, type CircuitFocus } from "../../src/teaching/domains/spark-circuits.js";
import { energyScenario, deriveEnergy, energyTask, ENERGY_SCENARIOS } from "../../src/teaching/domains/spark-energy.js";
import { forceScenario, forceTask, deriveForces, FORCE_SCENARIOS } from "../../src/teaching/domains/spark-forces.js";
import { reactionScenario, deriveReaction, reactionTask, REACTION_SCENARIOS } from "../../src/teaching/domains/spark-reactions.js";

describe("SPARK final copy boundaries", () => {
  it("keeps claims in their focus and replaces numbered scenario titles with names", () => {
    for (const focus of Object.keys(WAVE_SCENARIOS) as WaveFocus[]) for (const scenario of WAVE_SCENARIOS[focus]) {
      const fresh = WAVE_SCENARIOS[focus].find(s => s !== scenario)!;
      const m = generateWaveModel({ focus, scenario, gradeBand: "68" }, scenario, fresh, "wave-focus-claims");
      expect(WAVE_ALLOWED_CLAIMS[focus] as readonly string[]).toContain(m.misconception.claim.type);
      expect(m.misconception.state.view).toBe(focus); expect(m.misconception.claimHolds).toBe(false);
      for (const state of [m.guided.state, m.misconception.state, m.misconception.fresh.state]) expect(state.title).not.toMatch(/\d\s*$/);
      const bad = structuredClone(m); bad.misconception.claim.type = focus === "wave" ? "light_needs_no_source_to_see" : "wave_carries_matter";
      expect(waveModelSchema.safeParse(bad).success).toBe(false);
    }
    for (const focus of Object.keys(CIRCUIT_SCENARIOS) as CircuitFocus[]) for (const scenario of CIRCUIT_SCENARIOS[focus]) {
      const spec = { focus, scenario, gradeBand: "912" as const };
      const answer = circuitAnswer(circuitScenario(spec, scenario), CIRCUIT_FOCUS_ASK[focus]);
      const fresh = CIRCUIT_SCENARIOS[focus].find(s => s !== scenario && circuitAnswer(circuitScenario(spec, s), CIRCUIT_FOCUS_ASK[focus]) !== answer)!;
      const m = generateCircuitModel({ focus, scenario, gradeBand: "912" }, scenario, fresh, "circuit-focus-claims");
      expect(CIRCUIT_ALLOWED_CLAIMS[focus] as readonly string[]).toContain(m.misconception.claim.type);
      expect(m.misconception.state.view).toBe(focus); expect(m.misconception.claimHolds).toBe(false);
      for (const state of [m.guided.state, m.misconception.state, m.misconception.fresh.state]) expect(state.title).not.toMatch(/\d\s*$/);
      const bad = structuredClone(m); bad.misconception.claim.type = focus === "series" ? "steady_magnet_induces_current" : "current_used_up";
      expect(circuitModelSchema.safeParse(bad).success).toBe(false);
    }
  });
  it("distinguishes steady flux from an induced opposing field in every narration", () => {
    for (const scenario of CIRCUIT_SCENARIOS.induction) {
      const m = generateCircuitModel({ focus: "induction", scenario, gradeBand: "912" }, scenario, CIRCUIT_SCENARIOS.induction.find(s => s !== scenario)!, "induction-zero-copy");
      expect(m.misconception.claim.type).toBe("steady_magnet_induces_current");
      expect(m.misconception.state.induction.fluxChange).toBe(0);
      for (const task of [m.guided, m.misconception.fresh]) if (task.state.induction.fluxChange === 0) {
        expect(task.right).toContain("no induced voltage or current"); expect(task.right).not.toContain("opposes");
      }
      if (m.guided.state.induction.fluxChange === 0) {
        expect(m.beats.at(-1)!.caption).toContain("no induced voltage or current");
        expect(m.beats.flatMap(b => [b.caption, b.why ?? ""]).join(" ")).not.toContain("opposes");
      } else expect(m.guided.right).toContain("opposes the external flux change");
    }
  });
  it("does not narrate transfer, change or ongoing reaction when the modeled change is zero", () => {
    const e = energyScenario({ focus: "ke", scenario: ENERGY_SCENARIOS.ke[0]!, gradeBand: "912" }, ENERGY_SCENARIOS.ke[0]!);
    const rest = { ...e, speed: 0 }; rest.derived = deriveEnergy(rest);
    expect(energyTask(rest, "ke", "zero-ke", "zero").right).toContain("at rest");
    expect(rest.derived.display.results.map(r => r.value).join(" ")).not.toContain("not twice");
    const heat = { ...e, view: "heating" as const, water: { ...e.water, supplied: 0, end: e.water.start } }; heat.derived = deriveEnergy(heat);
    expect(energyTask(heat, "temperature_rise", "zero-heat", "zero").right).toContain("No energy is supplied");
    expect(heat.derived.display.results.map(r => r.value).join(" ")).not.toContain("not 0.00 J");
    const mix = { ...e, view: "mixing" as const, mixing: [{ mass: 100, temperature: 20 }, { mass: 200, temperature: 20 }] as typeof e.mixing }; mix.derived = deriveEnergy(mix);
    expect(energyTask(mix, "mixing", "equal-water", "zero").right).toContain("no net heat transfer");
    const contact = deriveEnergy({ ...e, view: "conduction", contact: [20, 20] });
    expect(contact.display.results.map(r => r.value).join(" ")).toContain("No net heat transfer starts");
    const poles = forceScenario({ focus: "magnet", scenario: FORCE_SCENARIOS.magnet[2]!, gradeBand: "68" }, FORCE_SCENARIOS.magnet[2]!);
    poles.magnet.distance = poles.magnet.referenceDistance; poles.derived = deriveForces(poles);
    expect(forceTask(poles, "poles", "same-gap", "zero").right).toContain("unchanged strength");
    const reaction = reactionScenario({ focus: "equilibrium", scenario: REACTION_SCENARIOS.equilibrium[0]!, gradeBand: "912" }, REACTION_SCENARIOS.equilibrium[0]!);
    reaction.forwardRate = 0; reaction.reverseRate = 0; reaction.derived = deriveReaction(reaction);
    expect(reaction.derived.netDirection).toContain("both rates are zero");
    expect(reactionTask(reaction, "net_direction", "zero-rates", "zero").right).toContain("neither direction is active");
    reaction.conditions = reaction.conditions.map(c => ({ ...c, time: 20 })); reaction.derived = deriveReaction(reaction);
    expect(reactionTask(reaction, "faster", "equal-times", "zero").right).toContain("neither is faster");
  });
});
