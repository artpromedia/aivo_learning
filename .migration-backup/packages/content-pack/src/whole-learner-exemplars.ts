export type WholeLearnerBand = "prek2" | "g35" | "g68" | "g912";
const all: WholeLearnerBand[] = ["prek2", "g35", "g68", "g912"];
const upper: WholeLearnerBand[] = ["g68", "g912"];
const option = (id: string, label = id) => ({ id, label });
const check = { scale: "words", options: [option("calm", "Calm"), option("curious", "Curious")], allowNote: true };
const scenario = { start: "start", nodes: [{ id: "start", text: "A plan changes. Choose a next step.", choices: [{ id: "ask", label: "Ask for help", next: "help" }, { id: "pause", label: "Pause and make a plan", next: "plan" }] }, { id: "help", text: "A trusted person helps make a plan.", choices: [] }, { id: "plan", text: "There is space to consider another plan.", choices: [] }], endNodes: ["help", "plan"] };
const sort = { items: [{ ...option("a", "Put materials away"), description: "A labelled materials box" }], bins: [option("ready", "Ready"), option("later", "Later")], acceptedMaps: [{ a: "ready" }, { a: "later" }] };
const allocation = { unit: "money", currency: "USD", limit: 500, minTotal: 100, items: [{ ...option("a", "Notebook"), cost: 100, required: true, category: "materials" }, { ...option("b", "Folder"), cost: 200, category: "materials" }], requireCategories: ["materials"] };

export interface WholeLearnerExampleDefinition {
  schema: string;
  subject: string;
  subDomains: string[];
  bands: WholeLearnerBand[];
  skills: Partial<Record<WholeLearnerBand, string>>;
  payload: Record<string, unknown>;
  value: Record<string, unknown>;
  scored: boolean;
  rule: string;
}
const social = { prek2: "casel.k2.self_awareness.feelings", g35: "casel.sa.feelings.3", g68: "casel.sa.strengths.6", g912: "casel.sm.stress.10" };
const routine = { prek2: "executive.function.k.sequence", g35: "executive.function.4.working-memory", g68: "cec.ls.6.daily.routine", g912: "cec.ls.adult.maintain" };
const planning = { prek2: "executive.function.2.plan", g35: "life.skills.4.independence", g68: "cec.ls.6.ef.plan", g912: "cec.ls.il.budget.10" };
const pe = { prek2: "shape.k2.health.choose", g35: "nhes.s1.5", g68: "nhes.s5.7", g912: "nhes.s3.11" };
const art = { prek2: "ncas.arts.k2.create.imagine", g35: "ncas.ca.cr2.5", g68: "ncas.ca.cr3.7", g912: "ncas.ca.re8.10" };
const music = { prek2: "ncas.music.k2.create.idea", g35: "ncas.music.pr4.3", g68: "ncas.music.cr3.7", g912: "ncas.music.9.create-perform-respond" };
function example(schema: string, subject: string, subDomains: string[], bands: WholeLearnerBand[], skills: WholeLearnerExampleDefinition["skills"], payload: Record<string, unknown>, value: Record<string, unknown>, scored: boolean, rule: string): WholeLearnerExampleDefinition {
  return { schema, subject, subDomains, bands, skills, payload, value, scored, rule };
}
export const WHOLE_LEARNER_EXAMPLE_DEFINITIONS = [
  example("HAR-CHECK@v1", "SEL", ["self-awareness", "self-monitoring"], all, social, check, { optionId: "calm" }, false, "Private unscored check-in; every feeling is accepted."),
  example("HAR-CALM@v1", "SEL", ["self-management"], all, { prek2: "casel.k2.self_management.calm", g35: "casel.sm.cope.4", g68: "casel.sm.goals.7", g912: "casel.sm.stress.10" }, { tools: [{ ...option("pause", "Pause"), steps: ["Notice your breathing", "Choose your next step"] }] }, { toolId: "pause", stepsCompleted: 1 }, false, "Learner advances steps; unscored and untimed."),
  example("HAR-SCEN@v1", "SEL", ["social awareness", "relationship skills", "responsible decision-making"], all, { prek2: "casel.k2.social_awareness.perspective", g35: "casel.soa.empathy.5", g68: "casel.rs.conflict.7", g912: "casel.rdm.evaluate.9" }, scenario, { path: ["start", "help"] }, false, "Only authored path validity is checked; never right/wrong."),
  example("HAR-GOAL@v1", "SEL", ["self-management", "self-advocacy"], ["g912"], { g912: "cec.ls.sd.goals.9" }, { prompt: "Choose a goal and a possible next step." }, { goal: "Organize materials", steps: ["Choose a space"], obstacle: "A busy space", ifThenPlan: "If busy, ask for a quiet space", checkBack: "Next session" }, false, "Structured private reflection, never graded."),
  example("COMP-ROUT@v1", "Life skills", ["daily living", "task initiation", "working memory"], all, routine, { mode: "sequence", steps: [option("a", "Choose materials"), option("b", "Put materials away")], mustPrecede: [["a", "b"]] }, { order: ["a", "b"] }, true, "Complete permutation satisfies precedence OR any accepted order; checklist/chunk unscored."),
  example("COMP-TIME@v1", "Executive function", ["time awareness"], all, { prek2: "life.skills.2.independence", g35: "executive.function.5.monitor", g68: "cec.ls.6.ef.time", g912: "executive.function.9.schedule" }, { available: 4, blocks: [option("a", "Plan"), option("b", "Do")] }, { planned: { a: 1, b: 2 } }, true, "Learner-controlled blocks total no more than available; no countdown."),
  example("COMP-PLAN@v1", "Life skills", ["money", "planning", "organization"], all, planning, allocation, { selectedIds: ["a"] }, true, "Required items and categories, minimum and limit; integer minor units."),
  example("COMP-CHANGE@v1", "Life skills", ["money"], all, { prek2: "life.skills.2.independence", g35: "life.skills.4.independence", g68: "cec.ls.6.ef.plan", g912: "cec.ls.il.budget.10" }, { currency: "USD", price: 75, paid: 100, denominations: [5, 10, 25] }, { selected: [25] }, true, "Any denomination combination summing to paid minus price."),
  example("COMP-SAFE@v1", "Life skills", ["safety", "digital life", "community access", "vocational skills", "transition", "flexible thinking"], all, { prek2: "life.skills.1.independence", g35: "casel.rdm.choices.5", g68: "cec.ls.6.community.navigate", g912: "cec.ls.emp.interview.11" }, { ...scenario, acceptedEnds: ["help", "plan"] }, { path: ["start", "help"] }, true, "Authored path ends in any accepted safe outcome; keep work and offer hints otherwise."),
  example("COMP-SORT@v1", "Executive function", ["organization"], all, { prek2: "executive.function.1.organize", g35: "executive.function.5.monitor", g68: "executive.function.6.prioritize", g912: "executive.function.11.independent" }, sort, { assignments: { a: "ready" } }, true, "Complete assignment equals any accepted map."),
  example("VIG-MOVE@v1", "PE and health", ["motor skills", "movement concepts", "personal and social responsibility"], all, { prek2: "prek.pe-health.move-safely", g35: "shape.pe.s3.4", g68: "shape.pe.s4.6", g912: "shape.pe.s3.9" }, { movements: [{ ...option("reach", "Comfortable reach"), seatedAlternative: "Reach comfortably while seated, or observe" }] }, { movementId: "reach", variant: "seated", reps: 1, stoppedForPain: false }, false, "Participation only; pain latches stop and rest/tell trusted adult."),
  example("VIG-BODY@v1", "PE and health", ["movement concepts"], ["prek2", "g35"], pe, { regions: [option("hand", "Hand"), option("foot", "Foot")], acceptedRegionIds: ["hand", "foot"] }, { regionId: "hand" }, true, "Accept any authored region; abstract labelled figure only."),
  example("VIG-SORT@v1", "PE and health", ["nutrition", "safety"], ["prek2", "g35"], pe, { items: [{ ...option("a", "Choose a comfortable movement or rest"), description: "A labelled movement and rest space" }], bins: [option("everyDay", "Every day"), option("sometimes", "Sometimes")], acceptedMaps: [{ a: "everyDay" }, { a: "sometimes" }] }, { assignments: { a: "everyDay" } }, true, "Complete healthy-choice map equals any accepted map."),
  example("VIG-PLAN@v1", "PE and health", ["fitness", "nutrition"], upper, { g68: "nhes.s5.7", g912: "shape.pe.s3.9" }, { mode: "training", days: 3, activityTypes: ["reach", "walk"], minRestDays: 1, minActivityTypes: 2 }, { days: [{ activityType: "reach", intensity: "easy" }, { intensity: "rest" }, { activityType: "walk", intensity: "easy" }] }, true, "Plate uses allocation constraints; training requires rest, activity variety and no consecutive hard days."),
  example("VIG-FEEL@v1", "PE and health", ["mental and emotional health", "fitness"], upper, pe, { ...check, options: [option("comfortable", "I can talk comfortably"), option("rest", "I want a rest")] }, { optionId: "comfortable" }, false, "Feelings and talk test unscored; no body metrics."),
  example("VIG-LIT@v1", "PE and health", ["nutrition", "mental and emotional health"], ["g912"], pe, { topic: "Finding reliable general health information", sensitivity: "general", info: "A trusted adult can help find a reliable source.", options: [option("ask", "Ask a trusted adult"), option("source", "Check the source")], acceptedAnswers: ["ask", "source"] }, { answerId: "ask" }, true, "Any accepted answer; sensitive material unavailable without district approval."),
  example("CAD-SORT@v1", "Music", ["dynamics and expression", "pitch and melody", "listening"], ["prek2", "g35"], music, { items: [{ ...option("a", "Quiet sound"), description: "Small wave marks labelled quiet; optional soft haptic" }], bins: [option("quiet", "Quiet"), option("loud", "Loud")], acceptedMaps: [{ a: "quiet" }] }, { assignments: { a: "quiet" } }, true, "Any authored map, each item described without audio."),
  example("CAD-STAFF@v1", "Music", ["notation", "composition", "rhythm and meter", "pitch and melody"], upper, music, { meter: [4, 4], measures: 1, pitches: ["C", "D", "E"], mode: "notate" }, { measures: [{ description: "One measure: C held for four quarter-note beats", notes: [{ pitch: "C", duration: 4 }] }] }, true, "Quarter-note durations sum to meter per measure; unconstrained composition is unscored."),
  example("CAD-CHORD@v1", "Music", ["harmony", "composition"], ["g912"], music, { bars: 3, chords: ["I", "IV", "V"], endsOn: "I", cadence: ["V", "I"] }, { chords: ["IV", "V", "I"] }, true, "Authored diatonic chords, bar count, ending and cadence constraints."),
  example("CAD-LISTEN@v1", "Music", ["listening", "art history and culture"], upper, music, { segments: [{ id: "a", visualAlternative: "Repeated wave pattern A", transcript: "A short repeated motif", hapticAlternative: "Optional two gentle taps" }], acceptedForms: [["A"], ["B"]] }, { form: ["A"] }, true, "Any accepted segment form; visual, transcript and haptic alternatives required."),
  example("MUSE-STUDIO@v1", "Art", ["elements and principles", "media and making", "composition"], all, art, { prompt: "Create or describe an arrangement of lines and shapes." }, { elements: [], description: "Two lines meet beside a circle" }, false, "Nonvisual description and empty participation accepted; unscored."),
  example("MUSE-COLOR@v1", "Art", ["color"], all, art, { swatches: [{ id: "a", name: "Amber", pattern: "Diagonal lines" }, { id: "b", name: "Blue", pattern: "Dots" }] }, { groups: { feeling: ["a", "b"] } }, false, "Personal grouping accepted; conventional grouping is information, not a grade."),
  example("MUSE-CRIT@v1", "Art", ["critique", "portfolio", "art history and culture"], upper, { g68: "ncas.ca.re7.6", g912: "ncas.ca.re9.11" }, { works: [{ id: "a", description: "Synthetic arrangement of two parallel lines", provenance: ["Sketch", "Arrange"] }, { id: "b", description: "Synthetic arrangement of overlapping circles", provenance: ["Sketch", "Layer"] }], prompts: ["Describe", "Analyze", "Interpret", "Judge"] }, { describe: "Lines and circles", analyze: "Different overlaps", interpret: "A meeting", judge: "I prefer the lines", provenance: ["Sketch", "Arrange"] }, false, "Private reflective comparison and provenance; never graded."),
] satisfies WholeLearnerExampleDefinition[];

export const WHOLE_LEARNER_EXEMPLARS = WHOLE_LEARNER_EXAMPLE_DEFINITIONS.flatMap(definition => definition.bands.map(band => ({
  id: `p8-${definition.schema.toLowerCase().replace("@", "-")}-${band}`,
  band,
  synthetic: true as const,
  skillIds: [definition.skills[band]!],
  domainTask: { schema: definition.schema, construct: definition.subDomains[0]!, scored: definition.scored, payload: definition.payload },
  response: { schema: definition.schema, value: definition.value },
})));
export const WHOLE_LEARNER_GALLERY_SKILL_IDS = Object.fromEntries(WHOLE_LEARNER_EXAMPLE_DEFINITIONS.map(d => [`domain-${d.schema.split("@")[0]!.toLowerCase()}`, [...new Set(Object.values(d.skills))]]));
export const WHOLE_LEARNER_GALLERY_FIXTURES = WHOLE_LEARNER_EXAMPLE_DEFINITIONS.map(d => ({
  cardId: `domain-${d.schema.split("@")[0]!.toLowerCase()}`,
  schema: d.schema,
  step: { id: `gallery-p8-${d.schema}`, stage: "practice" as const, kind: "guided" as const, prompt: `Synthetic ${d.subDomains[0]} practice`, domainTask: { schema: d.schema, construct: d.subDomains[0]!, scored: d.scored, payload: d.payload } },
}));
