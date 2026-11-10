import { z } from "zod";
import { cadenceEventSchema, cadenceModelSchemaForKind, type CadenceSpec } from "./cadence-schema.js";
import { cadenceWorkedModel, type CadenceExample } from "./cadence-model.js";

export const FORM_GLYPHS = { variations: ["", "′", "″", "‴", "⁗"] } as const;
export const FORM_FOCUSES = ["form_name", "which_returns", "total_bars", "variation_or_new"] as const;
export const FORM_SCENES = { "move-to-sections": "Binary form", "hear-ab-aba": "Ternary form", "two-section-rhythm": "Binary form", "aural-form-diagram": "Rondo form", "verse-and-refrain": "Verse and chorus form", "compose-aba-piece": "Ternary form", "rondo-and-variations": "Theme and variations", "map-phrase-structure": "Ternary form", "map-pop-song-form": "Verse and chorus form", "verse-chorus-song": "Verse and chorus form", "analyze-large-work": "Rondo form", "ternary-form-duo": "Ternary form" } as const;
export const FORM_SCENARIOS = Object.keys(FORM_SCENES);
const section = z.object({ materialId: z.string().min(1).max(40), variant: z.number().int().min(0).max(4), bars: z.number().int().min(1).max(32), description: z.string().min(1).max(100), role: z.enum(["verse", "chorus", "other"]).optional() }).strict();
const input = z.object({ highlight: z.boolean().optional(), sections: z.array(section).min(2).max(12), queryIndex: z.number().int().nonnegative(), queryMaterial: z.string().min(1).max(40) }).strict();
const facts = z.object({ letters: z.array(z.string()), formString: z.string(), formName: z.string(), returns: z.array(z.number().int()), totalBars: z.number().int(), selectedRelation: z.string(), events: z.array(cadenceEventSchema) }).strict();
export const formStateSchema = input.extend({ derived: facts }).superRefine((s, ctx) => { if (s.queryIndex >= s.sections.length || !s.sections.some(n => n.materialId === s.queryMaterial)) ctx.addIssue({ code: "custom", message: "Section queries must identify existing material" }); });
export type FormState = z.infer<typeof formStateSchema>;
export function deriveForm(s: z.infer<typeof input>): FormState["derived"] {
  const materials = [...new Set(s.sections.map(n => n.materialId))], primes = FORM_GLYPHS.variations;
  const letters = s.sections.map(n => `${String.fromCharCode(65 + materials.indexOf(n.materialId))}${primes[n.variant]}`);
  const raw = s.sections.map(n => materials.indexOf(n.materialId));
  const hasRoles = s.sections.some(n => n.role === "verse") && s.sections.some(n => n.role === "chorus");
  const formName = hasRoles ? "Verse and chorus form" : materials.length === 1 ? s.sections.some(n => n.variant > 0) ? "Theme and variations" : "Strophic form" : raw.length === 2 && raw[0] !== raw[1] ? "Binary form" : raw.length === 3 && raw[0] === raw[2] && raw[1] !== raw[0] ? "Ternary form" : raw.length >= 5 && raw.every((n, i) => i % 2 ? n !== raw[0] : n === raw[0]) && new Set(raw.filter((_, i) => i % 2)).size >= 2 ? "Rondo form" : "Section sequence";
  const first = s.sections.findIndex(n => n.materialId === s.queryMaterial), returns = s.sections.flatMap((n, i) => n.materialId === s.queryMaterial && i > first ? [i + 1] : []);
  const selected = s.sections[s.queryIndex];
  if (!selected) throw new Error("Missing selected section");
  const earlier = s.sections.slice(0, s.queryIndex).filter(n => n.materialId === selected.materialId);
  const selectedRelation = earlier.length === 0 ? "New material" : earlier.some(n => n.variant === selected.variant) ? "Exact repeat" : "Changed return";
  let atBeat = 0;
  const events = s.sections.map((n, i) => { const event = { atBeat, beats: n.bars * 4, label: `${letters[i]}: ${n.description}` }; atBeat += n.bars * 4; return event; });
  return { letters, formString: letters.join(" "), formName, returns, totalBars: s.sections.reduce((n, p) => n + p.bars, 0), selectedRelation, events };
}
export function formAnswer(s: FormState, ask: string): string {
  const d = deriveForm(s);
  switch (ask) {
    case "form_name": return d.formName;
    case "which_returns": if (!d.returns.length) throw new Error("No return of the selected material"); return `Return at section ${d.returns[0]}`;
    case "total_bars": return `${d.totalBars} bars`;
    case "variation_or_new": return d.selectedRelation;
    default: throw new Error("Unknown form question");
  }
}
export const formClaim = (s: FormState, c: { type: string; params: Record<string, string | number> }): boolean => formAnswer(s, c.type) === c.params.answer;
export const formCreateValid = (s: FormState): boolean => formStateSchema.safeParse(s).success;
export const formModelSchema = cadenceModelSchemaForKind("form_map", { state: formStateSchema, asks: [...FORM_FOCUSES], focuses: [...FORM_FOCUSES], claims: [...FORM_FOCUSES], derive: deriveForm, answer: formAnswer, claim: formClaim, createValid: formCreateValid });
function formFeedback(s: FormState, ask: string, label: string): string {
  const d = s.derived;
  if (ask === "form_name") {
    const rule: Record<string, string> = { "Binary form": "two contrasting main sections", "Ternary form": "an opening, a contrast, and the opening's return", "Rondo form": "several returns of the opening alternating with different contrasts", "Strophic form": "the same unchanged tune throughout successive sections", "Verse and chorus form": "verse sections alternating with a recurring chorus", "Theme and variations": "one theme followed by recognizably transformed versions" };
    return `That applies the rule for ${rule[label]}. The actual map is ${d.formString}, with ${s.sections.length} sections. Compare the whole sequence of tunes rather than only an equal length or a louder sound.`;
  }
  if (ask === "which_returns") {
    const n = Number(label.at(-1)), section = s.sections[n - 1], first = s.sections.findIndex(p => p.materialId === s.queryMaterial) + 1;
    return !section ? `That points outside this ${s.sections.length} section plan. The complete map ${d.formString} has no position ${n}.` : n === first ? `That counts the tune's first appearance as a return. It first enters at position ${first}; a return must occur later in ${d.formString}.` : `That matches section length or instrumentation instead of the tune. Position ${n} contains ${section.description}, not the selected ${s.sections[first - 1]!.description}. Trace ${d.formString} by musical identity.`;
  }
  if (ask === "total_bars") return Number(label.split(" ")[0]) === s.sections[0]!.bars ? `That counts only the opening section. The later lengths ${s.sections.slice(1).map(n => n.bars).join(", ")} also take time, even when their tune returns.` : Number(label.split(" ")[0]) === d.totalBars * 2 ? `That adds a repeat twice. Every appearance in ${d.formString} is already listed once, with lengths ${s.sections.map(n => n.bars).join(", ")}.` : `That adds the opening again after it has already been counted. Add the listed lengths ${s.sections.map(n => n.bars).join(" + ")} exactly once for each appearance in ${d.formString}.`;
  const last = s.sections[s.queryIndex]!, previous = s.sections.slice(0, s.queryIndex).find(n => n.materialId === last.materialId);
  return label === "New material" ? `That gives a new letter just because the sound or version changed. In ${d.formString}, the selected tune keeps the earlier musical identity: ${last.description}.` : label === "Exact repeat" ? `That overlooks ${previous ? "the transformed version" : "the contrasting tune"}. The selected ${last.description} is not an unchanged replay of ${s.sections[0]!.description}; compare ${d.formString}.` : previous ? `That invents a variation without a changed version. In ${d.formString}, the selected ${last.description} repeats an already heard version exactly.` : `That treats a different tune as a variation of the opening. Compare ${s.sections[0]!.description} with ${last.description}; the different identities require different letters in ${d.formString}.`;
}
export function generateFormModel(spec: CadenceSpec, segment: string) {
  if (!Object.hasOwn(FORM_SCENES, spec.scenario) || !FORM_FOCUSES.includes(spec.focus as typeof FORM_FOCUSES[number])) throw new Error("Unknown form lesson");
  const make = (role: number): FormState => {
    const target = FORM_SCENES[spec.scenario as keyof typeof FORM_SCENES];
    const chosen = role === 0 ? target : role === 1 ? target === "Binary form" ? "Ternary form" : "Binary form" : target === "Rondo form" ? "Theme and variations" : "Rondo form";
    let ids = chosen === "Binary form" ? [0, 1] : chosen === "Ternary form" ? [0, 1, 0] : chosen === "Theme and variations" ? [0, 0, 0] : chosen === "Verse and chorus form" ? [0, 1, 0, 1] : [0, 1, 0, 2, 0];
    if (spec.focus === "which_returns") ids = role === 0 ? [0, 1, 0] : role === 1 ? [0, 1, 2, 0] : [0, 1, 2, 3, 0];
    if (spec.focus === "variation_or_new") ids = (spec.scenario === "move-to-sections" ? role === 0 : role === 1) ? [0, 1] : [0, 0];
    if (spec.focus === "which_returns" && ["verse-and-refrain", "map-pop-song-form"].includes(spec.scenario)) ids = role === 0 ? [0, 1, 2, 1] : role === 1 ? [0, 1, 2, 3, 1] : [0, 1, 2, 3, 0, 1];
    if (spec.scenario === "analyze-large-work" && spec.focus === "which_returns") ids = role === 0 ? [0, 1, 2, 3, 4, 0, 2, 0] : role === 1 ? [0, 1, 2, 3, 4, 5, 0, 1] : [0, 1, 2, 3, 4, 5, 6, 0];
    const queryMaterial = spec.focus === "which_returns" && ["verse-and-refrain", "map-pop-song-form"].includes(spec.scenario) ? "contrast 1" : role === 2 ? "bell theme" : "opening tune";
    const openingMaterial = role === 2 ? "bell theme" : "opening tune";
    const descriptions = spec.scenario === "two-section-rhythm" ? ["two short drum taps, then a held tap", "a quiet pulse, then four short taps", "three even claps", "a held bell tone"] : role === 2 ? ["a falling bell tune", "a rising cello tune", "a short flute answer", "a low drum pattern", "a lilting oboe tune", "a bright brass march", "a quiet piano phrase"] : ["a rising flute tune", "a falling cello tune", "a short drum answer", "a quiet bell pattern", "a lilting oboe tune", "a bright brass march", "a quiet piano phrase"];
    const changed = spec.focus === "variation_or_new" && (spec.scenario === "move-to-sections" ? role === 1 : role === 0);
    const variations = chosen === "Theme and variations" && spec.focus !== "which_returns";
    const sections = ids.map((id, i) => ({ materialId: id === 0 ? openingMaterial : `contrast ${id}`, variant: variations ? i : changed && i > 0 ? 1 : 0, bars: spec.scenario === "analyze-large-work" ? [8, 6, 5][role]! : role === 0 ? 4 : role === 1 ? 3 : spec.focus === "total_bars" ? 4 : 2, description: `${descriptions[id]}${variations && i > 0 ? i === 1 ? ", now with shorter notes" : ", now in a lower register" : changed && i > 0 ? ", now played softly by strings" : ""}`, ...(chosen === "Verse and chorus form" && spec.focus !== "variation_or_new" ? { role: id === 1 ? "chorus" as const : "verse" as const } : {}) }));
    const raw = { sections, queryIndex: sections.length - 1, queryMaterial };
    return { ...raw, derived: deriveForm(raw) };
  };
  const example = (state: FormState): CadenceExample<FormState> => {
    const d = state.derived, answer = formAnswer(state, spec.focus), material = state.sections.map((n, i) => `${i + 1}: ${n.description} (${n.bars} bars)`).join("; ");
    const prompt = spec.focus === "form_name" ? `Read the section map ${d.formString}${state.sections.some(n => n.role === "verse") ? ": verse, chorus, verse, chorus" : ""}. Compare each tune, not just its length. Which form fits?` : spec.focus === "which_returns" ? `Follow this map: ${d.formString}. Track ${state.sections.find(n => n.materialId === state.queryMaterial)!.description}. Which section first brings that tune back after its first appearance?` : spec.focus === "total_bars" ? `The section lengths are ${state.sections.map(n => n.bars).join(", ")} bars. How long is the whole plan?` : `Opening: ${state.sections[0]!.description}. Closing: ${state.sections.at(-1)!.description}. Does the closing material repeat exactly, transform something heard, or introduce a different tune?`;
    const pool = spec.focus === "form_name" ? ["Binary form", "Ternary form", "Rondo form", "Strophic form", "Verse and chorus form", "Theme and variations"] : spec.focus === "which_returns" ? ["Return at section 2", "Return at section 3", "Return at section 4", "Return at section 5"] : spec.focus === "total_bars" ? [`${d.totalBars + state.sections[0]!.bars} bars`, `${state.sections[0]!.bars} bars`, `${d.totalBars * 2} bars`] : ["Exact repeat", "Changed return", "New material"];
    const wrong = pool.filter(x => x !== answer).slice(0, 2);
    const explanation = spec.focus === "form_name" ? `The material pattern ${d.formString} gives ${answer.toLowerCase()}. Returns depend on the tune, not a change of instrument alone.` : spec.focus === "which_returns" ? `The selected tune next appears at position ${d.returns[0]}. Track its material through ${d.formString}; do not count every equal length as a match.` : spec.focus === "total_bars" ? `Add ${state.sections.map(n => n.bars).join(" + ")}: ${answer}. A return still takes real time.` : `The closing tune ${d.selectedRelation === "New material" ? "is a different tune from the opening" : d.selectedRelation === "Changed return" ? "keeps the opening tune while changing its sound or rhythm" : "keeps both the opening tune and its version"}. Compare the melodies, not volume alone.`;
    return { state, prompt, hints: ["Follow the tune's identity across the map. Equal lengths or different instruments alone do not decide whether music returns."], answer, explanation, distractors: wrong.map(label => ({ label, misconception: `${spec.focus}_mistake_${label.toLowerCase().replace(/[^a-z0-9]+/g, "_")}`, feedback: formFeedback(state, spec.focus, label) })) };
  };
  const guided = example(make(0)), fresh = example(make(1)), demoState = make(2), demo = { ...example(demoState), look: `Read this separate plan: ${demoState.sections.map(n => n.description).join("; ")}.`, mark: `Assign letters by musical identity: ${demoState.derived.formString}. Its section lengths are ${demoState.sections.map(n => n.bars).join(", ")} bars.` };
  const claim = { type: spec.focus, params: { answer: fresh.answer } };
  return formModelSchema.parse(cadenceWorkedModel({ kind: "form_map", family: "music_form_structure", spec, segment, demo, guided, fresh, construct: "Musical material, not loudness or length alone, determines section identity.", opening: demo.look, why: "The same tune can come back with a different sound. A different tune gets a new letter even when it has the same length.", claim, claimPrompt: `Someone predicts “${fresh.answer}” for this map. Does the material support that reading?`, claimHolds: formClaim(guided.state, claim), reteach: `Trace ${guided.state.derived.formString}. Point to the opening ${guided.state.sections[0]!.description}, then compare later melodies before assigning letters or adding bars.`, createPrompt: "Choose a section plan. Change a tune, its scoring or its length, then explain whether its letter should change. This planning is not scored.", createLabels: ["Use the first section plan", "Use the second section plan"], reflectionStems: ["I heard this material return…", "My changed section keeps…"] }));
}
