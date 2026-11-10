import { describe, expect, it } from "vitest";
import { generateTimelineModel, timelineModelSchema, timelineStateSchema, deriveTimeline, timelineAnswer, formatCompassClock, TIMELINE_FOCUSES, TIMELINE_SCENARIOS } from "../../src/teaching/domains/compass-timeline.js";
import { COMPASS_GRADE_BANDS } from "../../src/teaching/domains/compass-schema.js";

describe("compass timeline models", () => {
  for (const gradeBand of COMPASS_GRADE_BANDS) for (const focus of TIMELINE_FOCUSES) for (const scenario of TIMELINE_SCENARIOS) it(`${gradeBand} ${focus} ${scenario}`, () => {
    for (const variant of [0, 1]) {
      const spec = { focus, scenario, gradeBand }, model = generateTimelineModel(spec, "test", variant);
      expect(model).toEqual(generateTimelineModel(spec, "test", variant));
      expect(timelineModelSchema.safeParse(model).success).toBe(true);
      const states = [...model.beats, ...model.misconception.reteach, model.guided, model.misconception, model.misconception.fresh, ...model.apply.options].map(b => b.state);
      for (const state of states) expect(state.derived).toEqual(deriveTimeline(state));
      for (const task of [model.guided, model.misconception.fresh]) {
        const answer = timelineAnswer(task.state, task.ask);
        expect(task.choices[task.correct]!.label).toBe(answer);
        expect(task.prompt.toLowerCase()).not.toContain(answer.toLowerCase());
        for (const hint of task.hints) expect(hint.toLowerCase()).not.toContain(answer.toLowerCase());
        expect(new Set(task.choices.map(c => c.label)).size).toBe(3);
        task.choices.forEach((choice, i) => {
          if (i === task.correct) {
            expect(choice.feedback).toBeUndefined();
            expect(choice.misconception).toBeUndefined();
          } else {
            expect(choice.misconception).toBeTruthy();
            expect(choice.feedback!.toLowerCase()).toContain(task.state.title.toLowerCase());
          }
        });
      }
      expect(model.guided.state).not.toEqual(model.misconception.fresh.state);
      expect(timelineAnswer(model.guided.state, focus)).not.toBe(timelineAnswer(model.misconception.fresh.state, focus));
      expect(JSON.stringify(model)).not.toMatch(/"(?:score|mastery|points|xp)"/i);
      expect(JSON.stringify(model.apply)).not.toContain('"correct"');
      expect(JSON.stringify(model)).not.toMatch(/\ba (8|11|18|8\d)\b/);
      const mutate = (fn: (m: any) => void) => {
        const changed = structuredClone(model); fn(changed);
        expect(timelineModelSchema.safeParse(changed).success).toBe(false);
      };
      mutate(m => { m.beats[0].state.derived.finishTime = 9999; });
      mutate(m => { m.guided.correct = (m.guided.correct + 1) % 3; });
      mutate(m => { m.misconception.claimHolds = !m.misconception.claimHolds; });
      mutate(m => { m.misconception.fresh = m.guided; });
      mutate(m => { m.beats.forEach((b: any) => { delete b.why; }); });
      mutate(m => { m.themes = [{ variant: "garden", label: "Garden", nouns: {} }]; });
      mutate(m => { m.apply.options[0].correct = true; });
      mutate(m => { m.family = "COM-L04"; });
      mutate(m => { m.guided.choices[m.guided.correct].feedback = "Answer"; });
      mutate(m => { m.beats[1].id = m.beats[0].id; });
    }
  });
  it("rejects unknown specs and questions", () => {
    expect(() => generateTimelineModel({ focus: "unknown", scenario: TIMELINE_SCENARIOS[0], gradeBand: "35" }, "bad")).toThrow();
    expect(() => generateTimelineModel({ focus: TIMELINE_FOCUSES[0], scenario: "unknown", gradeBand: "35" }, "bad")).toThrow();
    const m = generateTimelineModel({ focus: TIMELINE_FOCUSES[0], scenario: TIMELINE_SCENARIOS[0], gradeBand: "35" }, "test");
    expect(() => timelineAnswer(m.guided.state, "unknown")).toThrow();
  });
  it("uses concrete worked copy and distinct, non-revealing misconceptions in every scenario", () => {
    for (const gradeBand of COMPASS_GRADE_BANDS) for (const scenario of TIMELINE_SCENARIOS) for (const focus of TIMELINE_FOCUSES) {
      const model = generateTimelineModel({ gradeBand, scenario, focus }, "copy");
      const guidedAnswer = timelineAnswer(model.guided.state, focus);
      for (const beat of model.beats) {
        expect(model.guided.state).not.toEqual(beat.state);
        expect(beat.caption).not.toContain(guidedAnswer);
      }
      for (const beat of model.misconception.reteach) expect(model.beats.map(b => b.caption)).not.toContain(beat.caption);
      for (const state of [...model.beats.map(b => b.state), model.guided.state, model.misconception.fresh.state]) expect(new Set([...state.tasks, ...(state.breaks ?? [])].map(p => p.minutes)).size).toBeGreaterThan(state.tasks.length + (state.breaks?.length ?? 0) > 1 ? 1 : 0);
      expect(model.beats.length).toBeGreaterThanOrEqual(3);
      expect(model.beats.length).toBeLessThanOrEqual(6);
      for (const [i, beat] of model.beats.entries()) {
        expect(beat.state.title).not.toMatch(/fictional|bookmark|with support/i);
        expect(beat.state.tasks.some(part => beat.caption.includes(part.label)) || (beat.state.breaks ?? []).some(part => beat.caption.includes(part.label))).toBe(true);
        if (i) expect(beat.state).not.toEqual(model.beats[i - 1]!.state);
      }
      for (const task of [model.guided, model.misconception.fresh]) {
        const answer = task.choices[task.correct]!.label.toLowerCase(), wrong = task.choices.filter((_, i) => i !== task.correct);
        expect(new Set(wrong.map(c => c.misconception)).size).toBe(2);
        for (const choice of wrong) expect(choice.feedback!.toLowerCase()).not.toContain(answer);
      }
      const repeated = structuredClone(model);
      const wrong = repeated.guided.choices.filter((_, i) => i !== repeated.guided.correct);
      wrong[1]!.misconception = wrong[0]!.misconception;
      expect(timelineModelSchema.safeParse(repeated).success).toBe(false);
      const leaked = structuredClone(model);
      leaked.guided.choices[(leaked.guided.correct + 1) % 3]!.feedback = leaked.guided.choices[leaked.guided.correct]!.label;
      expect(timelineModelSchema.safeParse(leaked).success).toBe(false);
      if (gradeBand === "prek2") {
        const copy = [model.construct, ...model.beats.flatMap(b => [b.caption, b.why ?? ""]), model.guided.prompt, ...model.guided.hints, ...model.guided.choices.map(c => c.feedback ?? ""), model.apply.prompt, ...model.apply.reflectionStems].join(" ");
        expect(copy).not.toMatch(/bookmark|dependenc/i);
      }
    }
  });
  it("schedules linked waits and independent tasks, including late and exact deadlines", () => {
    const raw = { title: "Fictional transfer", startTime: 480, deadline: 530, tasks: [{ id: "ride", label: "First bus", minutes: 20 }, { id: "next", label: "Second bus", minutes: 25, after: "wait" }, { id: "parallel", label: "Supporter prepares a map", minutes: 10 }], breaks: [{ id: "wait", label: "Transfer wait", minutes: 15, after: "ride" }] };
    const d = deriveTimeline(raw);
    expect(d.schedule.map(t => [t.startText, t.finishText])).toEqual([["8:00 a.m.", "8:20 a.m."], ["8:35 a.m.", "9:00 a.m."], ["8:00 a.m.", "8:10 a.m."], ["8:20 a.m.", "8:35 a.m."]]);
    expect(d).toMatchObject({ finishTime: 540, totalMinutes: 60, bufferMinutes: -10, fits: false, latestStart: 470, latestStartText: "7:50 a.m." });
    expect(timelineAnswer({ ...raw, derived: d }, "buffer")).toBe("10 minutes late");
    expect(timelineAnswer({ ...raw, deadline: 541, derived: d }, "buffer")).toBe("1 minute left");
    expect(timelineAnswer({ ...raw, deadline: 539, derived: d }, "buffer")).toBe("1 minute late");
    expect(deriveTimeline({ ...raw, deadline: 540 })).toMatchObject({ bufferMinutes: 0, fits: true });
    expect(deriveTimeline({ ...raw, breaks: [], tasks: [raw.tasks[0]!] }).finishText).toBe("8:20 a.m.");
    expect(formatCompassClock(520)).toBe("8:40 a.m.");
    expect(formatCompassClock(840)).toBe("2:00 p.m.");
    expect(formatCompassClock(720)).toBe("12:00 p.m.");
    expect(formatCompassClock(0)).toBe("12:00 a.m.");
    expect(formatCompassClock(1445)).toBe("12:05 a.m. (next day)");
    expect(formatCompassClock(-5)).toBe("11:55 p.m. (previous day)");
    expect(() => formatCompassClock(0.5)).toThrow();
  });
  it("rejects empty plans, dangling links, cycles, duplicate ids and invalid durations", () => {
    const base = generateTimelineModel({ focus: "finish_time", scenario: "homework-evening", gradeBand: "prek2" }, "edges").guided.state;
    for (const change of [
      (s: typeof base) => { s.tasks = []; },
      (s: typeof base) => { s.tasks[0]!.after = "missing"; },
      (s: typeof base) => { s.tasks[0]!.after = s.tasks[1]!.id; },
      (s: typeof base) => { s.tasks[0]!.id = s.tasks[1]!.id; },
      (s: typeof base) => { s.tasks[0]!.minutes = 0; },
    ]) {
      const state = structuredClone(base); change(state);
      expect(timelineStateSchema.safeParse(state).success).toBe(false);
      expect(() => deriveTimeline(state)).toThrow();
    }
  });
});
