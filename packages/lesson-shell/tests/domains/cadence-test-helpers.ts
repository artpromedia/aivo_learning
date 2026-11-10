import { expect } from "vitest";
import type { CadenceModel } from "../../src/teaching/domains/cadence-schema.js";

export function assertCadenceDemo<S>(model: CadenceModel<S>, answer: (state: S, ask: string) => string, outcomes: number) {
  const demo = model.beats.at(-1)!.state, guided = model.guided, fresh = model.misconception.fresh;
  const content = (state: S) => Object.fromEntries(Object.entries(state as Record<string, unknown>).filter(([key]) => !["derived", "highlight", "queryIndex", "queryMaterial"].includes(key)));
  expect(model.beats.length).toBeGreaterThanOrEqual(3);
  expect(demo).not.toEqual(guided.state);
  expect(demo).not.toEqual(fresh.state);
  expect(content(demo)).not.toEqual(content(guided.state));
  expect(content(demo)).not.toEqual(content(fresh.state));
  expect(content(guided.state)).not.toEqual(content(fresh.state));
  expect(answer(demo, model.focus)).not.toBe(answer(guided.state, model.focus));
  if (outcomes >= 3) expect(answer(demo, model.focus)).not.toBe(answer(fresh.state, model.focus));
  for (const beat of model.beats) for (const task of [guided, fresh]) {
    expect(beat.state).not.toEqual(task.state);
    expect(beat.caption.toLowerCase()).not.toContain(task.choices[task.correct]!.label.toLowerCase());
  }
}
