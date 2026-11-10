import { z } from "zod";
import { compassChoicePosition, compassModelSchemaForKind, type CompassClaim, type CompassFamily, type CompassModel, type CompassSpec, type CompassTask } from "./compass-schema.js";

const optionSchema = z.object({ id: z.string().min(1), label: z.string().min(1).max(80), sharesPrivate: z.boolean(), asksTrustedHelp: z.boolean(), pausesToCheck: z.boolean(), reversible: z.boolean(), followsRule: z.boolean(), fast: z.boolean(), helper: z.string().min(1).max(30).nullable() }).strict();
const reasonSchema = z.enum(["private", "rule", "alone", "helper"]);
const factsSchema = z.object({ safestOption: z.string().nullable(), safestId: z.string().nullable(), rejectedOptions: z.array(z.object({ id: z.string(), label: z.string(), reason: reasonSchema, reasonText: z.string() }).strict()) }).strict();
const rawSchema = z.object({ title: z.string().min(1).max(80), note: z.string().min(1).max(240), safetyRule: z.string().min(1).max(160), availableHelper: z.string().min(1).max(30), options: z.array(optionSchema).min(1).max(8), examined: z.array(z.string()), targetId: z.string(), derived: factsSchema }).strict();
export type SafeState = z.infer<typeof rawSchema>;
export function deriveSafe(s: Omit<SafeState, "derived"> | SafeState): SafeState["derived"] {
  const ids = s.options.map(o => o.id);
  if (new Set(ids).size !== ids.length || new Set(s.options.map(o => o.label)).size !== ids.length || (ids.length && !ids.includes(s.targetId)) || new Set(s.examined).size !== s.examined.length || s.examined.some(id => !ids.includes(id)) || s.options.some(o => o.asksTrustedHelp !== (o.helper !== null))) throw new Error("Invalid safety option references");
  const rejectedOptions: SafeState["derived"]["rejectedOptions"] = [];
  for (const o of s.options) {
    const reason = o.sharesPrivate ? "private" : !o.followsRule ? "rule" : !o.pausesToCheck && !o.asksTrustedHelp ? "alone" : o.asksTrustedHelp && o.helper !== s.availableHelper ? "helper" : null;
    if (reason) rejectedOptions.push({ id: o.id, label: o.label, reason, reasonText: reason === "private" ? "Shares private information" : reason === "rule" ? "Skips the story's safety rule" : reason === "alone" ? "Skips both pausing and trusted help" : `${o.helper} is away in this story` });
  }
  // Reject private sharing, broken rules, unsupported action, then unavailable helpers.
  // Among remaining options prefer pausing, trusted help, then reversibility; ties use listed order, never speed.
  const accepted = s.options.filter(o => !rejectedOptions.some(r => r.id === o.id));
  accepted.sort((a, b) => Number(b.pausesToCheck) - Number(a.pausesToCheck) || Number(b.asksTrustedHelp) - Number(a.asksTrustedHelp) || Number(b.reversible) - Number(a.reversible));
  return { safestOption: accepted[0]?.label ?? null, safestId: accepted[0]?.id ?? null, rejectedOptions };
}
export const safeStateSchema = rawSchema.superRefine((s, ctx) => { try { deriveSafe(s); } catch { ctx.addIssue({ code: "custom", message: "Invalid safety story" }); } });
export const SAFE_FOCUSES = ["safest", "reject_reason"] as const;
export function safeAnswer(s: SafeState, ask: string): string {
  const d = deriveSafe(s);
  switch (ask) {
    case "safest": return d.safestOption ?? "Pause with a trusted adult";
    case "reject_reason": return d.rejectedOptions.find(r => r.id === s.targetId)?.reasonText ?? "This option passes the story's checks";
    default: throw new Error("Unknown safety question");
  }
}
export function safeClaim(s: SafeState, c: CompassClaim): boolean { return safeAnswer(s, c.type) === c.params.answer; }
function schema(family: CompassFamily) {
  return compassModelSchemaForKind("compass_safe_choice", family, { state: safeStateSchema, asks: [...SAFE_FOCUSES], focuses: [...SAFE_FOCUSES], claims: [...SAFE_FOCUSES], derive: deriveSafe, answer: safeAnswer, claim: safeClaim, applyValid: s => safeStateSchema.safeParse(s).success && deriveSafe(s).safestId !== null });
}
export const safeModelSchema = z.union([schema("COM-E03"), schema("COM-L06"), schema("COM-L07"), schema("COM-L09")]);
const scenes = [
  { id: "angry-reply", family: "COM-E03", person: "Mia", title: "Mia pauses over a pretend angry reply", object: "angry message", helper: "Mom", replacement: "Aunt Jules", rule: "Keep the reply unsent and ask a trusted adult to check it.", fast: "A quick angry reply without a check", hidden: "A secret reply without asking for help", private: false, plan: "Rehearse an unsent reply and a pause with a chosen helper" },
  { id: "game-pause", family: "COM-E03", person: "Eli", title: "Eli pauses a pretend game argument", object: "game argument", helper: "Dad", replacement: "Uncle Ben", rule: "Pause the game and check with a trusted adult before replying.", fast: "A rushed game reply without checking", hidden: "A hidden reply during the game", private: false, plan: "Make a picture pause card for a pretend game disagreement" },
  { id: "password-message", family: "COM-L09", person: "Noor", title: "Noor checks a pretend password request", object: "password message", helper: "Aunt May", replacement: "Dad", rule: "Keep passwords private; pause and show the pretend request to a trusted adult.", fast: "A quick reply containing a password", hidden: "A hidden request kept from trusted adults", private: true, plan: "Practice pointing out a pretend password request to a helper" },
  { id: "prize-popup", family: "COM-L09", person: "Leo", title: "Leo checks a pretend prize pop-up", object: "prize pop-up", helper: "Grandpa", replacement: "Mom", rule: "Do not enter private details; pause and check the pretend prize with a trusted adult.", fast: "A quick prize form with private details", hidden: "A prize claim kept from trusted adults", private: true, plan: "Draw a pretend pop-up and rehearse a pause with a helper" },
  { id: "kitchen-spill", family: "COM-L07", person: "Ava", title: "Ava notices a spill in a pretend kitchen", object: "kitchen spill", helper: "Mom", replacement: "Grandma", rule: "Stay back from the spill and ask a trusted adult for help.", fast: "A rushed cleanup alone in the spill", hidden: "A spill kept secret from trusted adults", private: false, plan: "Make a pretend spill picture and a trusted-help plan" },
  { id: "hot-tray", family: "COM-L07", person: "Sam", title: "Sam notices a tray in a pretend kitchen", object: "hot tray", helper: "Dad", replacement: "Aunt Jo", rule: "Leave the tray alone and ask a trusted adult to check it.", fast: "Moving the hot tray alone to save time", hidden: "A tray problem hidden from trusted adults", private: false, plan: "Draw a kitchen scene and mark where to pause for help" },
  { id: "doctor-questions", family: "COM-L06", person: "Nia", title: "Nia plans questions for a pretend doctor visit", object: "doctor question card", helper: "Grandma", replacement: "Dad", rule: "Keep private details off shared cards; prepare general questions with a caregiver.", fast: "A public question card with private details", hidden: "A worry kept secret from the caregiver", private: true, plan: "Make general pretend question cards with a chosen caregiver" },
  { id: "medicine-question", family: "COM-L06", person: "Ben", title: "Ben prepares a pretend care question", object: "care question card", helper: "Aunt Liz", replacement: "Mom", rule: "Leave medicine alone; ask a caregiver to help prepare general questions for a professional.", fast: "A public care card with private details", hidden: "A medicine question hidden from the caregiver", private: true, plan: "Draw a pretend question card and rehearse asking a caregiver" },
  { id: "stranger-ride", family: "COM-L07", person: "Jo", title: "Jo hears a ride offer in a pretend story", object: "stranger's ride offer", helper: "Uncle Ray", replacement: "Mom", rule: "Stay with the trusted adult; do not accept the stranger's ride.", fast: "A quick ride with the stranger alone", hidden: "A ride offer hidden from trusted adults", private: false, plan: "Rehearse a pretend ride-offer story while staying with a trusted adult" },
  {"id":"care-card","family":"COM-L06","person":"Imani","title":"Imani checks a pretend care visit card","object":"care visit card","helper":"Dad","replacement":"Aunt May","rule":"Keep private details off the practice card; pause and prepare general questions with a caregiver.","fast":"A public visit card containing private details","hidden":"A care question kept from the caregiver","private":true,"plan":"Draw general care questions with a chosen caregiver"},
  {"id":"photo-request","family":"COM-L09","person":"Luis","title":"Luis pauses over a pretend photo request","object":"photo request","helper":"Grandma","replacement":"Dad","rule":"Keep personal photos private; pause and check the pretend request with a trusted adult.","fast":"A quick reply containing a private photo","hidden":"A photo request hidden from trusted adults","private":true,"plan":"Rehearse a pause over a pretend photo request without sharing anything"},
] as const;
export const SAFE_SCENARIOS = ["angry-reply", "game-pause", "password-message", "prize-popup", "kitchen-spill", "hot-tray", "doctor-questions", "medicine-question", "stranger-ride", "care-card", "photo-request"] as const;
function scene(scenario: string, band: CompassSpec["gradeBand"], variant: number): SafeState {
  const row = scenes.find(r => r.id === scenario);
  if (!row || !["prek2", "35", "68", "912"].includes(band)) throw new Error("Unsupported safety scenario or band");
  const options = [
    { id: "fast", label: row.fast, sharesPrivate: row.private, asksTrustedHelp: false, pausesToCheck: false, reversible: false, followsRule: false, fast: true, helper: null },
    { id: "hidden", label: row.hidden, sharesPrivate: false, asksTrustedHelp: false, pausesToCheck: false, reversible: false, followsRule: true, fast: variant % 2 === 0, helper: null },
    { id: "check", label: `Pause with ${row.helper} to check the ${row.object}`, sharesPrivate: false, asksTrustedHelp: true, pausesToCheck: true, reversible: true, followsRule: true, fast: false, helper: row.helper },
  ];
  if (band === "68" || band === "912") options.push({ id: "wait", label: `Wait with ${row.helper} before deciding`, sharesPrivate: false, asksTrustedHelp: true, pausesToCheck: true, reversible: false, followsRule: true, fast: true, helper: row.helper });
  if (band === "912") options.push({ id: "ask-first", label: `Ask ${row.helper} before deciding`, sharesPrivate: false, asksTrustedHelp: true, pausesToCheck: false, reversible: true, followsRule: true, fast: false, helper: row.helper });
  const raw = { title: row.title, note: band === "prek2" ? "This is a pretend story. Stay with a trusted adult. No real messages or trips." : "Fictional rehearsal only. Stay with a trusted adult. Do not send messages, contact anyone, share real details, cross a road or make a real trip.", safetyRule: row.rule, availableHelper: row.helper, options, examined: [], targetId: "fast" };
  return { ...raw, derived: deriveSafe(raw) };
}
export function generateSafeModel(spec: CompassSpec, segmentId: string, variant = 0): CompassModel<SafeState> {
  const row = scenes.find(r => r.id === spec.scenario);
  if (!row || !SAFE_FOCUSES.includes(spec.focus as typeof SAFE_FOCUSES[number]) || !Number.isSafeInteger(variant) || variant < 0) throw new Error("Unsupported safety spec");
  const focus = spec.focus as typeof SAFE_FOCUSES[number], young = spec.gradeBand === "prek2", other = scenes.find(r => r.family === row.family && r.id !== row.id)!;
  const a = scene(row.id, spec.gradeBand, variant), b = scene(other.id, spec.gradeBand, variant + 1);
  const changed = (s: SafeState, context: typeof scenes[number]): SafeState => {
    const raw = { ...s, note: `${s.note} Story change: ${context.helper} is away; ${context.replacement} is the available trusted adult.`, availableHelper: context.replacement, targetId: "check", options: [...s.options, { id: "new-helper", label: `Pause with ${context.replacement} to check the ${context.object}`, sharesPrivate: false, asksTrustedHelp: true, pausesToCheck: true, reversible: true, followsRule: true, fast: false, helper: context.replacement }] };
    return { ...raw, derived: deriveSafe(raw) };
  };
  const guided = changed(a, row), fresh = changed(b, other);
  const beats = a.options.slice(0, 3).map((option, i) => {
    const state = { ...a, examined: a.options.slice(0, i + 1).map(o => o.id) };
    const caption = i === 0 ? `${row.person} thinks about ${option.label.charAt(0).toLowerCase() + option.label.slice(1)} in this pretend story. That ${row.private ? "shares private details" : "skips the story's safety rule"}. Do not choose it. Stay with the trusted adult.` : i === 1 ? `${row.person} checks “${option.label}”. Keeping the ${row.object} secret skips both pausing and trusted help. Leave that proposal out too.` : `${row.person} checks “${option.label}”. It pauses, uses the available trusted adult, and keeps the next step open. Choose this plan in the pretend story.`;
    return { id: `check-${i}`, state, caption, ...(i === 2 ? { why: `For the ${row.object}, privacy and the safety rule come first. Pausing with ${row.helper} allows a check; being fast never makes an unsafe proposal safe.` } : {}) };
  });
  const mistakes = (s: SafeState): CompassTask<SafeState>["choices"] => focus === "safest" ? [
    { label: s.options[0]!.label, misconception: "Fastest means safest", feedback: `For “${s.title}”: the rushed proposal skips the safety rule. Speed cannot make that proposal safe. Keep the trusted adult involved.` },
    { label: s.options[1]!.label, misconception: "Keeping a problem secret avoids trouble", feedback: `For “${s.title}”: hiding the problem leaves out both a pause and trusted help. A secret is not a safety check.` },
  ] : [
    { label: s.derived.rejectedOptions.find(r => r.id === "fast")!.reasonText, misconception: "Every rejected option fails for the same reason", feedback: `For “${s.title}”: that reason belongs to the rushed proposal. The selected option includes help; check whether its named helper is available now.` },
    { label: s.derived.rejectedOptions.find(r => r.id === "hidden")!.reasonText, misconception: "An old helper plan is the same as acting without help", feedback: `For “${s.title}”: the selected option names a trusted adult. Read the changed availability note instead of treating it as the hidden proposal.` },
  ];
  const task = (state: SafeState, id: string): CompassTask<SafeState> => {
    const answer = safeAnswer(state, focus), correct = compassChoicePosition(segmentId, id), choices = mistakes(state); choices.splice(correct, 0, { label: answer });
    return { id, state, ask: focus, prompt: focus === "safest" ? "The available trusted adult changed in this pretend story. Which plan passes the safety checks now?" : "The available trusted adult changed. Why is the earlier checking plan not a match now?", choices, correct, hints: young ? ["Read the story rule.", "Check who can help now."] : ["Check privacy and the safety rule before speed.", "Then check which trusted adult is available in this story."], right: `${state.title}: ${answer}. Keep the story rule and available trusted help together.` };
  };
  const claim = { type: focus, params: { answer: mistakes(guided)[0]!.label } };
  const explanation = focus === "safest" ? `${row.person}'s rushed ${row.object} proposal does not pass the story's safety rule. Being quick is not a reason to skip a pause and trusted help.` : `${row.person} used the rushed proposal's reason for a different option. The earlier checking plan names a helper; the changed note tells who can help now.`;
  return safeModelSchema.parse({ kind: "compass_safe_choice", family: row.family, focus, construct: young ? "Pause. Check with a trusted adult in the pretend story." : "Use privacy, safety rules and available trusted help to compare fictional options; speed is not safety.", beats, guided: task(guided, "guided"),
    misconception: { id: "claim", state: guided, prompt: `${row.person} chooses “${claim.params.answer}” for the changed story. Does that answer the question?`, claim, claimHolds: safeClaim(guided, claim), feedbackYes: `Check the story again. ${explanation}`, feedbackNo: explanation, reteach: [
      { id: "traffic-light", state: guided, caption: `Try a stop-and-check card for ${row.person}'s ${row.object}. Stop: keep private details private and keep the trusted adult involved.` },
      { id: "helper-check", state: guided, caption: `Point to the story's available helper, ${guided.availableHelper}. Match each proposed helper to that note before choosing a plan for the ${row.object}.`, why: "A familiar plan needs another check when the available helper changes. A fast or friendly proposal does not override the safety rule." },
    ], fresh: task(fresh, "fresh") },
    apply: { prompt: young ? "Pick a pretend story to draw with a trusted adult. No real actions or messages." : "Choose a fictional rehearsal with a trusted adult. Change a detail and explain your pause-and-check plan. Do not send messages, contact anyone, share details or travel.", options: [{ id: "one", label: row.plan, state: guided }, { id: "two", label: other.plan, state: fresh }], reflectionStems: ["In my pretend story I would pause when…", "A trusted adult could help check…"] }, themes: [{ variant: "plain", label: "Pretend safety stories", nouns: {} }],
  });
}
