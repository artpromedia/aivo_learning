import { CADENCE_TOPIC_MAP } from "./cadence-topic-map.js";
import { generateCadenceSegment } from "./cadence.js";
import type { CadenceModel, CadenceTask } from "./cadence-schema.js";

export interface CadenceScriptEntry { path: string; text: string; limit: number; sentence?: boolean }
export function cadenceScriptEntries(model: CadenceModel<unknown>): CadenceScriptEntry[] {
  const entries: CadenceScriptEntry[] = [];
  const add = (path: string, text: string, limit: number, sentence = false) => entries.push({ path, text, limit, sentence });
  const beats = (items: CadenceModel<unknown>["beats"], prefix: string) => items.forEach((b, i) => { add(`${prefix} ${i + 1}`, b.caption, 280, true); if (b.why) add(`${prefix} ${i + 1} why`, b.why, 200); });
  const task = (t: CadenceTask<unknown>, prefix: string) => {
    add(`${prefix} prompt`, t.prompt, 280);
    t.choices.forEach((c, i) => { add(`${prefix} choice ${i + 1}`, c.label, 80); if (c.feedback) add(`${prefix} feedback ${i + 1}`, c.feedback, 280); });
    t.hints.forEach((h, i) => add(`${prefix} hint ${i + 1}`, h, 200)); add(`${prefix} right`, t.right, 280);
  };
  add("Construct", model.construct, 160); beats(model.beats, "Model"); task(model.guided, "Guided");
  add("Claim prompt", model.misconception.prompt, 240); add("Claim yes feedback", model.misconception.feedbackYes, 280); add("Claim no feedback", model.misconception.feedbackNo, 280);
  beats(model.misconception.reteach, "Reteach"); task(model.misconception.fresh, "Fresh");
  add("Create prompt", model.create.prompt, 280); model.create.options.forEach((o, i) => add(`Create option ${i + 1}`, o.label, 80)); model.create.reflectionStems.forEach((text, i) => add(`Reflection ${i + 1}`, text, 160));
  model.themes?.forEach(t => { add("Theme label", t.label, 80); Object.values(t.nouns).forEach(n => add("Theme noun", n, 80)); });
  return entries;
}
export function dumpCadenceScripts(): string {
  return CADENCE_TOPIC_MAP.map(row => {
    const heading = `${row.skillId} | ${row.label} | ${row.family} | ${row.spec.gradeBand}`;
    const segment = generateCadenceSegment(row, { segmentId: `dump/${row.skillId}`.slice(0, 80) });
    if (!segment) return `${heading}\n${row.status === "unresolved" ? `UNRESOLVED: ${row.reason}` : "PENDING: model kind not implemented"}`;
    const model = segment.model as unknown as CadenceModel<{ derived: unknown }>;
    return `${heading}\n${cadenceScriptEntries(model).map(e => `${e.path}: ${e.text}`).join("\n")}\nGuided state: ${JSON.stringify(model.guided.state)}\nFresh state: ${JSON.stringify(model.misconception.fresh.state)}`;
  }).join("\n\n") + "\n";
}
