import { z } from "zod";
import { compassChoicePosition, compassModelSchemaForKind, type CompassClaim, type CompassFamily, type CompassModel, type CompassSpec, type CompassTask } from "./compass-schema.js";

const criterionSchema = z.object({ id: z.string().min(1), label: z.string().min(1).max(80) }).strict();
const candidateSchema = z.object({ id: z.string().min(1), label: z.string().min(1).max(80), met: z.array(z.string()), neat: z.boolean() }).strict();
const factsSchema = z.object({ metCount: z.record(z.number().int()), unmetCriteria: z.record(z.array(z.string())), firstUnmet: z.string(), meetsAll: z.array(z.string()), predictionGap: z.number().int() }).strict();
const rawSchema = z.object({ title: z.string().min(1).max(80), criteria: z.array(criterionSchema).min(1).max(8), candidates: z.array(candidateSchema).min(1).max(6), targetId: z.string(), predicted: z.number().int().min(0).max(1000), observed: z.number().int().min(0).max(1000), derived: factsSchema }).strict();
export type CheckState = z.infer<typeof rawSchema>;
export function deriveCheck(s: Omit<CheckState, "derived"> | CheckState): CheckState["derived"] {
  const ids = s.criteria.map(c => c.id), candidates = s.candidates.map(c => c.id);
  if (!ids.length || !candidates.includes(s.targetId) || new Set(ids).size !== ids.length || new Set(candidates).size !== candidates.length || new Set(s.criteria.map(c => c.label)).size !== ids.length || new Set(s.candidates.map(c => c.label)).size !== candidates.length || [...ids, ...candidates].some(id => !/^[a-z0-9-]+$/.test(id) || ["constructor", "prototype"].includes(id)) || s.candidates.some(c => new Set(c.met).size !== c.met.length || c.met.some(id => !ids.includes(id))) || ![s.predicted, s.observed].every(n => Number.isSafeInteger(n) && n >= 0)) throw new Error("Invalid checklist references or observations");
  const metCount = Object.fromEntries(s.candidates.map(c => [c.id, c.met.length]));
  const unmetCriteria = Object.fromEntries(s.candidates.map(c => [c.id, s.criteria.filter(r => !c.met.includes(r.id)).map(r => r.label)]));
  return { metCount, unmetCriteria, firstUnmet: unmetCriteria[s.targetId]![0] ?? "All checks met", meetsAll: s.candidates.filter(c => metCount[c.id] === ids.length).map(c => c.label), predictionGap: s.observed - s.predicted };
}
export const checkStateSchema = rawSchema.superRefine((s, ctx) => { try { deriveCheck(s); } catch { ctx.addIssue({ code: "custom", message: "Invalid checklist" }); } });
export const CHECK_FOCUSES = ["first_unmet", "meets_all", "prediction_gap"] as const;
function gapText(n: number): string { return n === 0 ? "Same time as predicted" : `${Math.abs(n)} ${Math.abs(n) === 1 ? "minute" : "minutes"} ${n > 0 ? "more" : "less"} than predicted`; }
export function checkAnswer(s: CheckState, ask: string): string {
  const d = deriveCheck(s);
  switch (ask) {
    case "first_unmet": return d.firstUnmet;
    case "meets_all": return d.meetsAll[0] ?? "No option meets every check";
    case "prediction_gap": return gapText(d.predictionGap);
    default: throw new Error("Unknown check question");
  }
}
export function checkClaim(s: CheckState, c: CompassClaim): boolean { return checkAnswer(s, c.type) === c.params.answer; }
function schema(family: CompassFamily) {
  return compassModelSchemaForKind("compass_check_revise", family, { state: checkStateSchema, asks: [...CHECK_FOCUSES], focuses: [...CHECK_FOCUSES], claims: [...CHECK_FOCUSES], derive: deriveCheck, answer: checkAnswer, claim: checkClaim, applyValid: s => checkStateSchema.safeParse(s).success });
}
export const checkModelSchema = z.union([schema("COM-E08"), schema("COM-E09"), schema("COM-L05"), schema("COM-L10"), schema("COM-L11"), schema("COM-L12")]);
const scenes = [
  { id: "lab-report", family: "COM-E08", person: "Mia", title: "Mia checks her seed report", object: "seed report", extra: "Add Mia's plant date", criteria: ["Name the seed", "Show the plant picture", "Record the water amount", "Label the observation day", "Cite the class data table"], plan: "Use a picture checklist for a seed report" },
  { id: "poster-check", family: "COM-E08", person: "Sam", title: "Sam checks a club poster", object: "club poster", extra: "Add Sam's meeting room", criteria: ["Name the club", "Show the meeting day", "Include the meeting time", "Give an access contact", "Check the sharing permission"], plan: "Check poster facts before choosing colors" },
  { id: "study-prediction", family: "COM-E09", person: "Nia", title: "Nia compares her reading estimate", object: "reading plan", extra: "Include Nia's rest pause", criteria: ["Choose a reading task", "Record the time used", "Note the chosen strategy", "Include the rest pause", "Compare with an earlier trial"], plan: "Try a reading plan and record what happens" },
  { id: "practice-evidence", family: "COM-E09", person: "Eli", title: "Eli reviews a drawing estimate", object: "drawing plan", extra: "Include Eli's cleanup time", criteria: ["Choose a drawing task", "Record the time used", "Name the drawing tool", "Include setup time", "Record what to change next"], plan: "Compare a drawing estimate with a timed trial" },
  { id: "library-program", family: "COM-L10", person: "Noor", title: "Noor chooses a library activity", object: "library visit", extra: "Offer Noor's quiet arrival", criteria: ["Have a step-free entrance", "Offer a quiet room", "Keep the activity free", "Allow a chosen helper", "Provide large-print directions"], plan: "Ask which library activity meets your chosen needs" },
  { id: "rec-program", family: "COM-L10", person: "Leo", title: "Leo compares recreation groups", object: "recreation visit", extra: "Offer Leo's seated activity", criteria: ["Offer a seated option", "Allow a rest break", "Stay within the pretend budget", "Allow a chosen helper", "Provide written directions"], plan: "Compare recreation access before picking a group" },
  { id: "bike-plan", family: "COM-L11", person: "Ava", title: "Ava plans help for a flat bike tire", object: "bike help plan", extra: "Check Ava's pickup time", criteria: ["Keep the bike parked", "Ask a trusted helper", "Stay within the pretend budget", "Allow time for pickup", "Keep a backup journey option"], plan: "Ask for bike help and keep another journey option" },
  { id: "rain-plan", family: "COM-L11", person: "Jo", title: "Jo revises a rainy picnic plan", object: "picnic plan", extra: "Check Jo's room booking", criteria: ["Choose a dry place", "Keep the chosen helper", "Keep food within budget", "Allow a quiet space", "Check the group arrival time"], plan: "Compare an indoor picnic with a later picnic" },
  {"id":"story-check","family":"COM-E08","person":"Rae","title":"Rae checks a picture story","object":"picture story","extra":"Add Rae's ending picture","criteria":["Show the person","Show the place","Show what happened","Keep the scene order clear","Check the chosen reader's needs"],"plan":"Check story details before adding decoration"},
  {"id":"puzzle-prediction","family":"COM-E09","person":"Owen","title":"Owen tests a puzzle time estimate","object":"puzzle plan","extra":"Include Owen's sorting pause","criteria":["Choose a puzzle","Record the time used","Name a sorting method","Include a rest pause","Record what to try next"],"plan":"Compare a puzzle estimate with a recorded trial"},
  {"id":"museum-program","family":"COM-L10","person":"Imani","title":"Imani compares museum activities","object":"museum visit","extra":"Offer Imani's quiet entry","criteria":["Offer step-free entry","Allow a chosen helper","Keep the visit free","Provide a rest space","Offer written directions"],"plan":"Compare museum activities against learner-chosen access needs"},
  {"id":"shared-tools","family":"COM-L11","person":"Luis","title":"Luis chooses a plan for shared art tools","object":"art tools plan","extra":"Check Luis's return time","criteria":["Ask before borrowing","Keep a chosen helper","Stay within the supply limit","Allow time to return tools","Keep a backup drawing option"],"plan":"Compare practical tool-sharing plans against the same needs"},
  {"id":"library-card-form","family":"COM-L05","person":"Maya","title":"Maya checks a pretend library card form","object":"library card form","extra":"Add Maya's helper check mark","criteria":["Mark the name box","Mark the card choice","Mark the date box","Check the sharing permission","Keep private details off the practice form"],"plan":"Use picture marks, not real details, on a pretend library form"},
  {"id":"field-trip-form","family":"COM-L05","person":"Kai","title":"Kai checks a pretend trip form","object":"trip form","extra":"Add Kai's chosen support box","criteria":["Mark the trip choice","Mark the day box","Mark the helper box","Check the access request","Keep private details off the practice form"],"plan":"Compare pretend trip forms with a chosen helper"},
  {"id":"appointment-details","family":"COM-L05","person":"Ada","title":"Ada checks a pretend appointment card","object":"appointment card","extra":"Add Ada's arrival note","criteria":["Mark the visit day","Mark the time box","Mark the place box","Check the chosen helper","Leave real contact details off the practice card"],"plan":"Check a pretend appointment card without booking or contacting anyone"},
  {"id":"job-application","family":"COM-L12","person":"Alex","title":"Alex explores a pretend job application","object":"job practice form","extra":"Add Alex's chosen support note","criteria":["Choose a role picture","Mark an interest box","Mark a question box","Check the practice instructions","Keep private details off the practice form"],"plan":"Try picture marks on a job practice form while keeping other paths open"},
  {"id":"course-application","family":"COM-L12","person":"Jo","title":"Jo explores a pretend course form","object":"course practice form","extra":"Add Jo's access question","criteria":["Choose a course picture","Mark an interest box","Mark a question box","Check the practice instructions","Keep private details off the practice form"],"plan":"Explore a course practice form without submitting anything"},
  {"id":"interview-checklist","family":"COM-L12","person":"Nia","title":"Nia checks a pretend interview plan","object":"interview plan","extra":"Add Nia's chosen rest pause","criteria":["Choose a role picture","Draw a question","Choose a trusted practice partner","Check the agreed access plan","Keep private details out of the rehearsal"],"plan":"Rehearse learner-chosen questions without contacting a real workplace"},
] as const;
export const CHECK_SCENARIOS = ["lab-report", "poster-check", "study-prediction", "practice-evidence", "library-program", "rec-program", "bike-plan", "rain-plan", "story-check", "puzzle-prediction", "museum-program", "shared-tools", "library-card-form", "field-trip-form", "appointment-details", "job-application", "course-application", "interview-checklist"] as const;
function scene(scenario: string, band: CompassSpec["gradeBand"], variant: number): CheckState {
  const row = scenes.find(s => s.id === scenario);
  if (!row) throw new Error("Unsupported check scenario");
  const count = { prek2: 2, "35": 3, "68": 4, "912": 5 }[band];
  if (!count) throw new Error("Unsupported check band");
  const criteria = row.criteria.slice(0, count).map((label, i) => ({ id: `need-${i}`, label }));
  const predicted = (band === "prek2" ? 5 : band === "35" ? 12 : band === "68" ? 20 : 35) + variant % 2;
  const raw = { title: row.title, criteria, targetId: "draft", candidates: [
    { id: "draft", label: `First ${row.object}`, met: criteria.filter((_, i) => i !== 1).map(c => c.id), neat: false },
    { id: "neat", label: `Colorful ${row.object}`, met: criteria.filter((_, i) => i !== 0).map(c => c.id), neat: true },
    { id: "complete", label: `Checked ${row.object}`, met: criteria.map(c => c.id), neat: false },
  ], predicted, observed: predicted + 3 + scenes.indexOf(row) + variant % 2 };
  return { ...raw, derived: deriveCheck(raw) };
}
export function generateCheckModel(spec: CompassSpec, segmentId: string, variant = 0): CompassModel<CheckState> {
  const row = scenes.find(s => s.id === spec.scenario);
  if (!row || !CHECK_FOCUSES.includes(spec.focus as typeof CHECK_FOCUSES[number]) || !Number.isInteger(variant) || variant < 0) throw new Error("Unsupported check spec");
  const focus = spec.focus as typeof CHECK_FOCUSES[number], young = spec.gradeBand === "prek2", alternative = scenes.find(s => s.family === row.family && s.id !== row.id)!;
  const a = scene(row.id, spec.gradeBand, variant), b = scene(alternative.id, spec.gradeBand, variant + 1);
  const changed = (state: CheckState, extra: string, object: string): CheckState => {
    const criteria = [...state.criteria, { id: "new-need", label: extra }], copy = { ...state, criteria, observed: state.observed + 5, candidates: state.candidates.map(c => ({ ...c, met: c.id === state.targetId ? state.criteria.map(r => r.id) : [...c.met] })) };
    copy.candidates.push({ id: "revised", label: `Revised ${object}`, met: criteria.map(r => r.id), neat: false });
    return { ...copy, derived: deriveCheck(copy) };
  };
  const guided = changed(a, row.extra, row.object);
  let fresh = changed(b, alternative.extra, alternative.object);
  if (checkAnswer(fresh, focus) === checkAnswer(guided, focus)) { fresh = { ...fresh, observed: fresh.observed + 1 }; fresh.derived = deriveCheck(fresh); }
  const beats = a.criteria.map((criterion, i) => {
    const criteria = a.criteria.slice(0, i + 1), raw = { ...a, criteria, candidates: a.candidates.map(c => ({ ...c, met: c.met.filter(id => criteria.some(r => r.id === id)) })) };
    const state = { ...raw, derived: deriveCheck(raw) };
    return { id: `check-${i}`, state, caption: `${row.person} checks “${criterion.label}” in “${a.candidates[0]!.label}”. ${a.candidates[0]!.met.includes(criterion.id) ? "There is evidence for it. Mark it met." : "There is no evidence for it yet. Keep it on the fix list."}`, ...(i === 1 ? { why: `“${criterion.label}” still needs evidence in the ${row.object}. A tidy layout cannot replace that check.` } : {}) };
  });
  const trial = { ...a, observed: a.observed + 1 }; trial.derived = deriveCheck(trial);
  beats.push({ id: "compare-trial", state: trial, caption: focus === "prediction_gap" ? `${row.person}'s next ${row.object} trial: predicted ${trial.predicted} minutes, observed ${trial.observed} minutes. ${checkAnswer(trial, "prediction_gap")}. The record, not a guess, tells what happened.` : `${row.person} compares all the checks for the ${row.object}. “${a.derived.meetsAll[0]}” meets every one. “${a.candidates[0]!.label}” still needs “${a.derived.firstUnmet}”.` });
  const mistakes = (s: CheckState): CompassTask<CheckState>["choices"] => {
    if (focus === "first_unmet") return [
      { label: s.criteria[0]!.label, misconception: "First listed means first missing", feedback: `For “${s.title}”: the first check already has evidence in the selected plan. Read the met marks, not just the list order.` },
      { label: s.criteria[1]!.label, misconception: "Recheck a finished part instead of the added need", feedback: `For “${s.title}”: the selected plan already has evidence for this earlier check. Read the added note instead of redoing a finished part.` },
    ];
    if (focus === "meets_all") return [
      { label: s.candidates.find(c => c.neat)!.label, misconception: "Looks neat so it is ready", feedback: `For “${s.title}”: colors do not meet access or task needs. This option still misses “${s.criteria[0]!.label}”.` },
      { label: s.candidates.find(c => c.id === "complete")!.label, misconception: "Most checks are enough", feedback: `For “${s.title}”: this option passed the earlier list, but it misses “${s.criteria.at(-1)!.label}”. Check the added need too.` },
    ];
    return [
      { label: gapText(s.observed), misconception: "Observed time is the difference", feedback: `For “${s.title}”: the observed number is the whole trial. Subtract the estimate to find only the difference.` },
      { label: gapText(0), misconception: "The prediction proves what happened", feedback: `For “${s.title}”: the estimate was a guess before the trial. Compare it with the recorded time, not with itself.` },
    ];
  };
  const task = (state: CheckState, id: string): CompassTask<CheckState> => {
    const answer = checkAnswer(state, focus), correct = compassChoicePosition(segmentId, id), choices = mistakes(state); choices.splice(correct, 0, { label: answer });
    return { id, state, ask: focus, prompt: ({ first_unmet: "A new need was added and the earlier fix is done. What is the first check still missing in the selected plan?", meets_all: "The needs list changed. Which option meets every check now?", prediction_gap: "A new trial was recorded. How much more or less time did it take than predicted?" })[focus], choices, correct, hints: young ? ["Look at each mark.", "Use what happened, not a guess."] : ["Check each need against the evidence.", "For a time difference, subtract predicted time from observed time."], right: `${state.title}: ${answer}. Each required check needs evidence; an estimate is not an observation.` };
  };
  const claim = { type: focus, params: { answer: mistakes(guided)[focus === "meets_all" ? 1 : 0]!.label } };
  const explanation = focus === "prediction_gap" ? `${row.person} used a whole time instead of the difference. The ${row.object} record shows ${guided.predicted} predicted and ${guided.observed} observed minutes. Subtract those two times.` : `${row.person}'s new note says “${row.extra}”. That need still requires its own evidence. Earlier checks or a neat page do not replace it.`;
  return checkModelSchema.parse({ kind: "compass_check_revise", family: row.family, focus, construct: young ? "Check each need. Use what you can show." : "Compare each required check with evidence, then revise a plan or prediction.", beats, guided: task(guided, "guided"),
    misconception: { id: "claim", prompt: `${row.person} says ${focus === "prediction_gap" ? "the time difference is" : focus === "meets_all" ? "the option meeting every check is" : "the first missing check is"} “${claim.params.answer}”. Does the new record support that?`, state: guided, claim, claimHolds: checkClaim(guided, claim), feedbackYes: `Check the evidence again. ${explanation}`, feedbackNo: explanation, reteach: [
      { id: "missing-first", state: guided, caption: `Try a missing-evidence list for ${row.person}'s ${row.object}. For each need, ask: what can I point to that shows it is met?` },
      { id: "cross-off", state: guided, caption: focus === "prediction_gap" ? `Draw two time bars for the ${row.object}: ${guided.predicted} and ${guided.observed} minutes. Match their starts. Only the unmatched length is the difference.` : `Cross off “${guided.criteria[0]!.label}” only where there is evidence. Keep “${row.extra}” until it has evidence too.`, why: `The ${row.object} needs a check for each requirement. A long finished list is not the same as a complete evidence list.` },
    ], fresh: task(fresh, "fresh") },
    apply: { prompt: young ? "Make a pretend plan. Pick an idea. What would you check?" : "Choose a pretend task or activity to plan. Set the needs that matter to you, include support, and explain how you would check one. Neither choice is required.", options: [{ id: "one", label: row.plan, state: guided }, { id: "two", label: alternative.plan, state: fresh }], reflectionStems: ["One need I would check is…", "Evidence I could point to is…"] }, themes: [{ variant: "plain", label: "Plans and evidence", nouns: {} }],
  });
}
