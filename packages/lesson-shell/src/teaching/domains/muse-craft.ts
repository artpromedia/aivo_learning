import { z } from "zod";
import type { MuseSpec } from "./muse-schema.js";
import { box, line, oval, panel, sceneFor, nextScene, workshopSchema, workshopModel, type WorkshopState, type WorkshopCopy } from "./muse-workshop.js";

export const CRAFT_FOCUSES = ["soft_join", "pinch_walls", "plain_weave", "join_sequence", "running_stitch", "mixed_build", "functional_join", "clay_process_sequence"] as const;
const dataSchema = z.object({
  focus: z.enum(CRAFT_FOCUSES), subject: z.string(), crossings: z.array(z.array(z.boolean()).length(6)).min(3).max(4), orientation: z.enum(["side-by-side", "stacked"]), stitches: z.array(z.boolean()).min(8).max(10),
  walls: z.tuple([z.number().min(1).max(10), z.number().min(1).max(10), z.number().min(1).max(10)]), baseIntact: z.boolean(),
  completed: z.number().int().min(0).max(5), methods: z.array(z.enum(["pinch", "coil", "slab"])).min(1).max(3),
  joins: z.array(z.object({ scored: z.boolean(), slip: z.boolean(), compressed: z.boolean() }).strict()).length(2),
  mouth: z.number().positive().max(30), lid: z.number().positive().max(30), dryingCheck: z.boolean(),
}).strict();
type Data = z.infer<typeof dataSchema>;
const steps = (focus: string) => focus === "soft_join" ? ["Press the soft parts together", "Blend across the seam", "Check with a gentle lift"] : focus === "clay_process_sequence" ? ["Plan safe materials", "Prepare compatible moist clay", "Score both join faces", "Add slip", "Join and compress", "Dry and check the join"] : ["Score both join faces", "Add slip", "Join and compress", "Dry and check the join"];
export function deriveCraft(d: Data) {
  const plain = d.crossings.every((row, y) => row.every((v, x) => v === ((x + y) % 2 === 0)));
  const running = d.stitches.every((v, i) => v === (i % 2 === 0));
  return { plain, running, thickest: d.walls.indexOf(Math.max(...d.walls)), evenWalls: new Set(d.walls).size === 1,
    completeJoins: d.joins.filter(j => j.scored && j.slip && j.compressed).length, methodCount: new Set(d.methods).size,
    lidFits: d.lid === d.mouth, nextStep: steps(d.focus)[Math.min(d.completed, steps(d.focus).length - 1)]! };
}
const facts = z.object({ plain: z.boolean(), running: z.boolean(), thickest: z.number().int(), evenWalls: z.boolean(), completeJoins: z.number().int(), methodCount: z.number().int(), lidFits: z.boolean(), nextStep: z.string() }).strict();
type State = WorkshopState<Data, ReturnType<typeof deriveCraft>>;
export function craftAnswer(d: Data, focus: string): string {
  const f = deriveCraft(d);
  if (focus === "plain_weave") return f.plain ? "Every row alternates and changes its start" : "A crossing breaks the weave pattern";
  if (focus === "running_stitch") return f.running ? "The thread alternates front and back" : "One pass skips the back";
  if (focus === "pinch_walls") return f.evenWalls ? "The three walls match the gauge" : ["Thin the left wall", "Thin the right wall", "Thin the far wall"][f.thickest]!;
  if (focus === "mixed_build") return f.methodCount === 3 && f.completeJoins === 2 ? "Three methods with both seams prepared" : "Three methods but an unprepared seam";
  if (focus === "functional_join") return f.lidFits && d.dryingCheck ? "Lid fits; drying check is recorded" : f.lidFits ? "Lid fits; drying still needs checking" : "Lid does not fit the mouth";
  return f.nextStep;
}
export function renderCraft(d: Data, stage: number) {
  if (d.focus === "plain_weave") {
    const marks = Array.from({ length: 6 }, (_, x) => box(25 + x * 30, 20, 16, 175, "#93c5fd"));
    d.crossings.forEach((row, y) => row.forEach((over, x) => { if (stage || y === 0) { marks.push(box(18 + x * 30, 45 + y * 40, 30, 16, "#fbbf24")); if (!over) marks.push(box(25 + x * 30, 40 + y * 40, 16, 26, "#93c5fd")); } }));
    return [panel(d.subject + ": paper weave", marks, d.crossings.map((row, y) => "Row " + (y + 1) + ": " + row.map(v => v ? "over" : "under").join(", ") + "."))];
  }
  if (d.focus === "running_stitch") return [panel("Thread path, front and back", [box(10, 50, 220, 80, "#e2e8f0"), ...d.stitches.map((front, i) => line(20 + i * 20, front ? 80 : 110, 36 + i * 20, front ? 80 : 110, front ? "#172554" : "#be123c", stage ? 3 : 1))], d.stitches.map((v, i) => "Pass " + (i + 1) + ": " + (v ? "front" : "back") + "."))];
  if (d.focus === "pinch_walls" || d.focus === "functional_join") return [panel(d.subject + ": clay cup cross-section", [box(60 - d.walls[0] * 4, 55, d.walls[0] * 4, 100, "#d6a77a"), box(60 + d.mouth * 8, 55, d.walls[1] * 4, 100, "#d6a77a"), box(60 - d.walls[0] * 4, 155, d.mouth * 8 + (d.walls[0] + d.walls[1]) * 4, d.baseIntact ? 12 : 2, "#d6a77a"), box(60, stage ? 30 : 15, d.lid * 8, 10, "#a16207"), line(45, 180, 175, 180)], ["Left wall " + d.walls[0] + " mm; right wall " + d.walls[1] + " mm; far wall " + d.walls[2] + " mm.", "Use the same gauge at each wall. Keep the base intact.", "Mouth " + d.mouth + " cm; lid " + d.lid + " cm.", d.dryingCheck ? "Supplied example record: join held after drying." : "Supplied example record: drying check not yet done."])];
  const order = steps(d.focus), ready = Math.min(d.completed, order.length - 1);
  const faces = d.orientation === "stacked" ? [box(60, 40, 90, 55, "#d6a77a"), box(60, stage ? 95 : 125, 90, 55, "#c79462")] : [box(25, 75, stage ? 80 : 65, 65, "#d6a77a"), box(stage ? 105 : 140, 75, 65, 65, "#c79462")];
  if (ready >= (d.focus === "clay_process_sequence" ? 3 : 1) && d.focus !== "soft_join") for (let i = 0; i < 5; i++) faces.push(d.orientation === "stacked" ? line(65, 87 + i * 3, 145, 87 + i * 3, "#172554", 1) : line(98 + i * 3, 80, 98 + i * 3, 135, "#172554", 1));
  if (ready >= (d.focus === "clay_process_sequence" ? 4 : 2)) faces.push(d.orientation === "stacked" ? box(62, 91, 86, 8, "#93c5fd") : box(101, 78, 8, 60, "#93c5fd"));
  const out = [panel(d.subject + ": join study", faces, ["Compatible moist clay is used in this supplied example.", "Preparation and checks are part of the plan, not proof of your hand skills."]), panel("Process cards", order.map((_, i) => box(12 + i % 3 * 73, 30 + Math.floor(i / 3) * 65, 60, 45, i < ready ? "#93c5fd" : "#f8fafc")), order.map((step, i) => (i < ready ? "Done: " : "To do: ") + step))];
  if (d.focus === "mixed_build") out.push(panel("Three building methods", [oval(15, 70, d.mouth * 5, 60, "#d6a77a"), ...[0, 1, 2].map(i => oval(85, 75 + i * 15, 55, 18, "#d6a77a")), box(160, 70, 55, 65, "#d6a77a")], ["Pinched section; stacked coils; flat slab section.", ...d.joins.map((j, i) => "Seam " + (i + 1) + ": " + (j.scored ? "scored" : "not scored") + ", " + (j.slip ? "slip added" : "no slip") + ", " + (j.compressed ? "pressed firmly" : "not pressed firmly") + ".")]));
  return out;
}
function valid(d: Data): Data {
  const v = structuredClone(d); v.crossings = v.crossings.map((row, y) => row.map((_, x) => (x + y) % 2 === 0)); v.stitches = v.stitches.map((_, i) => i % 2 === 0); v.completed = Math.min(steps(v.focus).length - 1, 5); v.baseIntact = true; v.walls = [3, 3, 3]; v.lid = v.mouth; v.dryingCheck = true; v.joins.forEach(j => { j.scored = true; j.slip = true; j.compressed = true; }); return v;
}
const createValid = (d: Data, focus: string) => {
  const f = deriveCraft(d);
  return focus === "plain_weave" ? f.plain : focus === "running_stitch" ? f.running : focus === "pinch_walls" ? f.evenWalls && d.baseIntact : focus === "functional_join" ? f.lidFits && d.dryingCheck && f.completeJoins === 2 : focus === "mixed_build" ? f.completeJoins === 2 && f.methodCount === 3 : f.completeJoins === 2 && d.baseIntact;
};
export const craftModelSchema = workshopSchema({ kind: "weave_loom", studio: "craft", taskStage: 1, focuses: [...CRAFT_FOCUSES], data: dataSchema, facts, derive: deriveCraft, render: renderCraft, answer: craftAnswer, createValid }).schema;
function craftCopy(s: State): WorkshopCopy<State> {
  const d = s.data, f = deriveCraft(d), a = craftAnswer(d, d.focus);
  let prompt: string, caption: string, why: string, labels: string[], reasons: string[], ids: string[], create: string, reflection: string;
  if (d.focus === "plain_weave") {
    prompt = "Follow each strip. What happens at the crossings?";
    caption = "I go over, under, over, under. The next row starts the other way. I point to each crossing before adding more paper.";
    why = "Changing the next row's start locks the strips into a plain weave.";
    labels = ["Every row alternates and changes its start", "A crossing breaks the weave pattern", "Every row should start over"];
    reasons = [f.plain ? "The first row starts over. The next starts under. Each row keeps taking turns." : "In the second row, a crossing repeats instead of taking its turn.", "Matching every row's start stacks the same paths. The next row needs the other start."];
    ids = ["ignore_skipped_crossing", "identical_row_starts"]; create = "weave " + d.crossings.length + " offset paper rows"; reflection = "My next row starts… This locks the strips because…";
  } else if (d.focus === "running_stitch") {
    prompt = "Trace the thread. How does it pass through the card?";
    caption = "I trace a front pass, then a back pass. I repeat that path without skipping a hole. A paper guide is a safe way to plan it.";
    why = "A running stitch joins by alternating front and back passages.";
    labels = ["The thread alternates front and back", "One pass skips the back", "Only the front path matters"];
    reasons = [f.running ? "Each dark front pass is followed by a back pass in the red path." : "The fourth pass stays on the front instead of moving behind.", "The back passages keep the thread path connected. They are not spare decoration."];
    ids = ["ignore_back_passage", "visible_side_is_entire_stitch"]; create = "plan " + d.stitches.length + " front-and-back passes"; reflection = "The back passages connect… My safe guide uses…";
  } else if (d.focus === "pinch_walls") {
    prompt = "Check the same gauge around the cup. Which wall needs small pinches?";
    caption = "I keep the base whole. I compare the walls with one gauge. I use small pinches on the thick wall, then check again.";
    why = "Small checks around the cup help keep one wall from becoming much thinner than another.";
    labels = [a, f.thickest === 0 ? "Thin the right wall" : "Thin the left wall", "Cut through the base"];
    reasons = ["The gauge shows the named wall already matches the thinner wall. Work on the thicker side first.", "The base must stay whole to hold the cup together."];
    ids = ["thin_an_already_thin_wall", "hollow_means_remove_base"]; create = "plan a " + d.mouth + " cm cup with evenly gauged walls"; reflection = "I checked the walls by… I kept the base whole by…";
  } else if (d.focus === "mixed_build") {
    prompt = "Compare the three sections and both seams. What is ready in this plan?";
    caption = "I combine a pinched cup, a coil section and a slab part. I prepare both seams with scoring, slip and firm joining. I plan a check after drying.";
    why = "Using three methods does not remove the need to prepare each compatible clay join.";
    labels = ["Three methods with both seams prepared", "Three methods but an unprepared seam", "Any stacked parts will stay joined"];
    reasons = [f.completeJoins === 2 ? "Both seam records include scoring, slip and firm pressure." : "The second seam lacks slip in the supplied record.", "Stacking gives contact, not a prepared seam. This plan checks both joins."];
    ids = ["count_methods_ignore_joins", "stacking_is_joining"]; create = "join pinch, coil and slab around a " + d.mouth + " cm mouth"; reflection = "Each method contributes… I will check the seams after…";
  } else if (d.focus === "functional_join") {
    prompt = "Compare the lid fit and the supplied drying record. What still needs checking?";
    caption = "I match the lid to the mouth while the clay can still be adjusted. I prepare the join and plan a separate drying check. A fit check is not a food-safety test.";
    why = "Fit and a dried join answer different questions. One cannot stand in for the other.";
    labels = ["Lid fits; drying check is recorded", "Lid fits; drying still needs checking", "Lid does not fit the mouth"];
    reasons = [d.dryingCheck ? "The supplied example records both a matching lid and a join that held after drying." : "The lid widths match, but the supplied record has no drying check yet.", "The recorded mouth and lid have the same width. The remaining issue is not fit."];
    ids = ["fit_proves_dry_joint", "ignore_matching_fit"]; create = "fit a " + d.lid + " cm lid and plan a drying check"; reflection = "I checked fit when… The later join check would show…";
  } else {
    const order = steps(d.focus);
    prompt = d.focus === "soft_join" ? "What comes next to help the soft parts hold?" : "Read the done cards. What is the next clay step?";
    caption = d.focus === "soft_join" ? "I press the soft parts together. I blend clay across the seam. Then I plan a gentle lift to check the join." : d.focus === "clay_process_sequence" ? "I follow the whole plan: safe materials, compatible clay, scoring, slip, joining, then a drying check. I mark each stage as it is completed." : "I scratch both moist faces, add slip, then join and press the seam. I plan a check after drying instead of calling a wet join finished.";
    why = d.focus === "soft_join" ? "Blending across the seam helps the two soft parts act as one." : "Scoring roughens both faces. Slip and firm joining work together; a later check can reveal a weak seam.";
    labels = [a, order[(d.completed + 1) % order.length]!, "Paint over the seam instead"];
    reasons = ["The next blank card says “" + f.nextStep + "”. That comes before “" + order[(d.completed + 1) % order.length] + "”.", "Paint can hide the line but cannot prepare or test a clay join."];
    ids = ["skip_unfinished_process_stage", "hide_seam_instead_of_join"]; create = "plan a " + d.orientation + " join with all checks"; reflection = "Before joining I will… I will check the result by…";
  }
  return { prompt, caption, why, hints: d.focus === "pinch_walls" ? ["Compare the wall gauges at left and right.", "Keep the base whole while thinning a thick wall."] : d.focus === "plain_weave" ? ["Read over and under across one row.", "Compare how the next row starts."] : d.focus === "running_stitch" ? ["Follow one front pass and the next back pass.", "Check whether the thread skips a back passage."] : d.focus === "functional_join" ? ["Compare the lid and mouth in the same unit.", "A fit check does not replace a drying check."] : ["Read the done cards before the blank ones.", "Find the first unfinished join step or seam check."], wrong: labels.filter(l => l !== a).map((label, i) => ({ label, feedback: reasons[i]!, misconception: ids[i]! })), create: d.subject + ": " + create, reflection };
}
function makeData(spec: MuseSpec, v: number): Data {
  const odd = v % 2 === 1, focus = spec.focus as Data["focus"];
  const crossings = Array.from({ length: odd ? 4 : 3 }, (_, y) => Array.from({ length: 6 }, (_, x) => (x + y) % 2 === 0)); if (odd) crossings[1]![3] = !crossings[1]![3];
  const stitches = Array.from({ length: odd ? 10 : 8 }, (_, i) => i % 2 === 0); if (odd) stitches[3] = true;
  return { focus, subject: sceneFor(spec).subject, crossings, orientation: odd ? "stacked" : "side-by-side", stitches, walls: odd ? [6, 3, 3] : [3, 6, 3], baseIntact: true, completed: focus === "clay_process_sequence" ? odd ? 4 : 3 : odd ? 2 : 1, methods: ["pinch", "coil", "slab"], joins: [{ scored: true, slip: true, compressed: true }, { scored: true, slip: !odd, compressed: true }], mouth: odd ? 12 : 10, lid: odd ? 12 : 10, dryingCheck: !odd };
}
export function generateCraftModel(spec: MuseSpec, id: string, variant = 0) {
  const next = nextScene(spec), a = makeData(spec, variant), b = makeData(next, variant + 1);
  const state = (s: MuseSpec, d: Data, stage = 1): State => ({ studio: "craft", title: sceneFor(s).title, stage, data: d, derived: deriveCraft(d), visual: renderCraft(d, stage), notes: ["MUSE made these craft studies. They show plans, not your physical craft skill.", "Choose digital paper, soft school-approved clay or a card guide. No heat or sharp tools are needed.", "Equipment use needs qualified adult guidance. Ask for help while keeping your own choices."] });
  const before = makeData(spec, 1), repaired = valid(a);
  return craftModelSchema.parse(workshopModel({ kind: "weave_loom", family: "art_clay_fiber_craft", spec, id, guided: state(spec, a), fresh: state(next, b), copy: craftCopy, answer: s => craftAnswer(s.data, spec.focus), beats: [{ state: state(spec, before, 0), caption: "I keep the first trial. I trace the path and check the parts before I add more." }, { state: state(spec, repaired), caption: craftCopy(state(spec, repaired)).caption, why: craftCopy(state(spec, repaired)).why }], create: [state(spec, repaired), state(next, valid(b))], prompt: "Plan a new craft piece. Choose its path or join steps and explain your checks." }));
}
