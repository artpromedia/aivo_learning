/**
 * Synthetic, realistic grouped-board lessons for the front-end fixtures
 * (`FIXTURE_STUDIO_TASK_SORT_INTO_GROUPS`, `FIXTURE_STUDIO_TASK_BUILD_THE_MODEL`
 * in @aivo/ui-state-contracts). Each is the shared fixture's prompt example
 * for a plan with the practice slot's wording and content replaced, run
 * through the real realizer. Authored test data: no model wrote it.
 */
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { realizeGeneratedLesson, type LessonActivityPlan } from "../../src/generated-activity.js";
import { lessonSchema, type Step } from "../../src/types.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const FIXTURE = JSON.parse(readFileSync(resolve(HERE, "../../fixtures/generated-activity-contract.json"), "utf8")) as {
  cases: Array<{ name: string; plan: LessonActivityPlan; example: { steps: Array<Record<string, any>> } & Record<string, unknown> }>;
};
export const EXAMPLE_CTX = { tutorSlug: "nova", skillCode: "B16.EXAMPLE", subject: "Science" };

function realizeEdited(prefix: string, title: string, byEnd: string, edit: (steps: Array<Record<string, any>>) => void): Step[] {
  const c = FIXTURE.cases.find((x) => x.name.startsWith(prefix))!;
  const raw = JSON.parse(JSON.stringify({ ...c.example, skillCode: EXAMPLE_CTX.skillCode, title, byEnd }));
  edit(raw.steps);
  const realized = realizeGeneratedLesson(raw, c.plan, EXAMPLE_CTX);
  if (!realized.lesson) throw new Error(realized.problems.join("; "));
  return lessonSchema.parse(realized.lesson).steps;
}

/** A kindergarten sort: living or not living. */
export function sortExample(): Step[] {
  return realizeEdited("1-nova-gK-standard-standard", "Living or not living", "By the end you'll sort things by whether they are alive.", (steps) => {
    Object.assign(steps[4]!, {
      prompt: "Put each thing in the group it belongs to: living or not living.",
      simplePrompt: "Is it alive? Put it in that group.",
      hints: ["Living things grow and need food."],
    });
    steps[4]!.activity.groups = [{ id: "a", label: "Living" }, { id: "b", label: "Not living" }];
    steps[4]!.activity.items = [{ label: "a frog", group: "a" }, { label: "a tree", group: "a" }, { label: "a rock", group: "b" }, { label: "a cup", group: "b" }];
    Object.assign(steps[6]!, { prompt: "Sort these new things: living or not living.", simplePrompt: "Is it alive? Sort it." });
    steps[6]!.activity.groups = [{ id: "a", label: "Living" }, { id: "b", label: "Not living" }];
    steps[6]!.activity.items = [{ label: "a bird", group: "a" }, { label: "a flower", group: "a" }, { label: "a spoon", group: "b" }, { label: "a ball", group: "b" }];
  });
}

/** A grade 10 model: parts of a cell and what each does. */
export function modelExample(): Step[] {
  return realizeEdited("29-nova-g10-standard-standard", "Inside a cell", "By the end you'll match the parts of a cell to their jobs.", (steps) => {
    Object.assign(steps[4]!, {
      prompt: "Build the model of a cell: put each part with the job it does.",
      simplePrompt: "Match each cell part to its job.",
      hints: ["Which part holds the instructions?"],
    });
    steps[4]!.activity.parts = [
      { label: "cell membrane", role: "controls what goes in and out" },
      { label: "nucleus", role: "holds the cell's instructions" },
      { label: "mitochondrion", role: "releases energy from food" },
    ];
    Object.assign(steps[6]!, { prompt: "Build the model of a leaf cell: put each new part with its job.", simplePrompt: "Match each leaf cell part to its job." });
    steps[6]!.activity.parts = [
      { label: "chloroplast", role: "makes food from light" },
      { label: "cell wall", role: "keeps the cell's shape" },
      { label: "vacuole", role: "stores water" },
    ];
  });
}
