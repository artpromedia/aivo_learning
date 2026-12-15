/**
 * Read-only diagnostic, run from the Aivo monorepo root or packages/lesson-shell with TypeScript support.
 * No learner data or network required. Counts slots, including access alternatives.
 * The two-selection target is a design goal. This script never modifies a plan.
 */
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const base = existsSync("src/generated-activity.ts") ? process.cwd() : resolve("packages/lesson-shell");
const mod = await import(pathToFileURL(resolve(base, "src/generated-activity.ts")).href);
const { getActivityTemplate, planLessonActivities } = mod.default ?? mod;
const data = JSON.parse(await readFile(resolve(base,"fixtures/generated-activity-contract.json"), "utf8"));
if (!Array.isArray(data.cases) || !data.cases.length) throw new Error("No planner cases found");
function selections(plan) {
  return plan.slots.filter(slot => {
    if (!slot.template) return false;
    const tpl = getActivityTemplate(slot.template);
    if (!tpl) throw new Error("Unregistered template " + JSON.stringify(slot.template));
    return tpl.demand === "selection";
  }).map(slot => slot.id);
}
function row(fields) {
  console.log(fields.map(v => '"' + String(v).replaceAll('"','""') + '"').join(","));
}
row(["Fixture","Saved count","Saved selection slots","Saved above two","Accessible replay count","Replay selection slots","Replay above two"]);
let saved = 0, replay = 0;
for (const test of data.cases) {
  const a = selections(test.plan);
  const b = selections(planLessonActivities({ ...test.input, accessibleActions: true }));
  saved += Number(a.length > 2);
  replay += Number(b.length > 2);
  row([test.name, a.length, a.join(" "), a.length > 2, b.length, b.join(" "), b.length > 2]);
}
console.error("Plans exceeding two selection slots. Saved " + saved + "/" + data.cases.length + ", accessibleActions replay " + replay + "/" + data.cases.length + ".");
