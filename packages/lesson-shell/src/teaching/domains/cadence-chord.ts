import { z } from "zod";
import { cadenceEventSchema, cadenceModelSchemaForKind, type CadenceSpec } from "./cadence-schema.js";
import { cadenceWorkedModel, type CadenceExample } from "./cadence-model.js";
import { CADENCE_TONICS, cadencePitchClass, cadenceScalePitch, type CadenceMode } from "./cadence-theory.js";

export const CHORD_GLYPHS = { diminished: "°", augmented: "+", halfDiminished: "ø" } as const;
export const CHORD_FOCUSES = ["chord_tones", "roman", "quality", "function", "cadence", "common_tone", "texture_count", "applied_target", "chord_source", "key_evidence"] as const;
export const CHORD_SCENARIOS = ["read-lead-sheets", "roman-numeral-analysis", "voice-leading-basics", "secondary-dominants", "chorale-harmonization", "extended-chord-analysis", "one-or-two-sounds", "play-bordun-accompaniment", "hear-chord-changes", "major-minor-chords", "play-i-v-roots", "two-part-harmony", "build-triads", "i-iv-v-accompaniment", "add-harmony-line", "hear-i-iv-v", "play-from-chord-symbols", "twelve-bar-blues", "analyze-chord-loop", "v7-resolution", "harmonize-a-melody", "identify-cadence-types", "hear-modulations"] as const;
const chord = z.object({ degree: z.number().int().min(1).max(7), inversion: z.number().int().min(0).max(3), octave: z.number().int().min(3).max(5).optional(), seventh: z.boolean(), ninth: z.boolean().optional(), borrowed: z.boolean().optional(), appliedTo: z.number().int().min(1).max(7).optional(), dominantSeventh: z.boolean().optional(), voicing: z.enum(["single", "fifth", "third", "triad"]).optional(), localTonic: z.enum(CADENCE_TONICS).optional(), bars: z.number().int().min(1).max(4).optional() }).strict();
const input = z.object({ highlight: z.boolean().optional(), tonic: z.enum(CADENCE_TONICS), mode: z.enum(["major", "minor"]), chords: z.array(chord).min(2).max(16), queryIndex: z.number().int().nonnegative(), targetTonic: z.enum(CADENCE_TONICS).optional() }).strict();
const facts = z.object({ symbols: z.array(z.string()), chordTones: z.array(z.array(z.string())), midi: z.array(z.array(z.number().int())), bassNote: z.array(z.string()), roman: z.array(z.string()), quality: z.array(z.string()), functions: z.array(z.string()), commonTones: z.array(z.array(z.string())), cadence: z.string(), appliedTargets: z.array(z.string()), sources: z.array(z.string()), keyEvidence: z.string().optional(), totalBars: z.number().int(), events: z.array(cadenceEventSchema) }).strict();
export const chordStateSchema = input.extend({ derived: facts }).superRefine((s, ctx) => {
  if (s.queryIndex >= s.chords.length || s.chords.some(c => !c.seventh && c.inversion > 2 || c.ninth && (!c.seventh || c.inversion !== 0 || !!c.appliedTo) || c.voicing && c.voicing !== "triad" && (c.inversion !== 0 || c.seventh))) ctx.addIssue({ code: "custom", message: "Chord selection, extension or inversion is invalid" });
});
export type ChordState = z.infer<typeof chordStateSchema>;
const ROMANS = ["I", "II", "III", "IV", "V", "VI", "VII"];
function cadenceFor(chords: z.infer<typeof input>["chords"]): string {
  const a = chords.at(-2)!, b = chords.at(-1)!;
  if (a.appliedTo || b.appliedTo || a.localTonic !== b.localTonic) return "No cadence";
  return a.degree === 5 && b.degree === 1 ? "Authentic cadence" : a.degree === 4 && b.degree === 1 ? "Plagal cadence" : b.degree === 5 && a.degree !== 5 ? "Half cadence" : a.degree === 5 && b.degree === 6 ? "Deceptive cadence" : "No cadence";
}
export function deriveChord(s: z.infer<typeof input>): ChordState["derived"] {
  const symbols: string[] = [], chordTones: string[][] = [], midi: number[][] = [], bassNote: string[] = [], roman: string[] = [], quality: string[] = [], functions: string[] = [], sources: string[] = [], appliedTargets: string[] = [], events: ChordState["derived"]["events"] = [];
  let atBeat = 0;
  for (const c of s.chords) {
    const tonic = c.localTonic ?? s.tonic, mode: CadenceMode = c.borrowed ? "natural_minor" : s.mode === "minor" ? "harmonic_minor" : "major";
    let tones = Array.from({ length: c.ninth ? 5 : c.seventh ? 4 : 3 }, (_, i) => cadenceScalePitch(tonic, mode, c.degree + i * 2, c.octave ?? 4));
    let rootRoman = ROMANS[c.degree - 1]!, applied = "", targetSymbol = "";
    if (c.appliedTo) {
      const target = cadenceScalePitch(tonic, mode, c.appliedTo);
      const targetTonic = target.name.replace(/\d+$/, "");
      tones = [5, 7, 9, ...(c.seventh ? [11] : [])].map(degree => cadenceScalePitch(targetTonic, "major", degree, c.octave ?? 4));
      const targetThird = cadenceScalePitch(tonic, mode, c.appliedTo + 2).midi - target.midi, targetFifth = cadenceScalePitch(tonic, mode, c.appliedTo + 4).midi - target.midi;
      const targetQuality = targetFifth === 6 ? "diminished" : targetFifth === 8 ? "augmented" : targetThird === 3 ? "minor" : "major";
      applied = `${targetTonic} ${targetQuality}`;
      targetSymbol = targetQuality === "minor" || targetQuality === "diminished" ? ROMANS[c.appliedTo - 1]!.toLowerCase() : ROMANS[c.appliedTo - 1]!;
      if (targetQuality === "diminished") targetSymbol += "°";
      if (targetQuality === "augmented") targetSymbol += "+";
      rootRoman = `V/${targetSymbol}`;
    }
    if (c.dominantSeventh && c.seventh) { const root = tones[0]!; tones = [0, 2, 4, 6].map(d => cadenceScalePitch(root.name.replace(/\d+$/, ""), "mixolydian", d + 1, Number(root.name.match(/\d+$/)![0]))); }
    const third = tones[1]!.midi - tones[0]!.midi, fifth = tones[2]!.midi - tones[0]!.midi;
    const triad = third === 3 && fifth === 6 ? "Diminished triad" : third === 4 && fifth === 8 ? "Augmented triad" : third === 3 ? "Minor triad" : "Major triad";
    if (!c.appliedTo) rootRoman = triad.startsWith("Minor") || triad.startsWith("Diminished") ? rootRoman.toLowerCase() : rootRoman;
    if (triad.startsWith("Diminished")) rootRoman += c.seventh && tones[3]!.midi - tones[0]!.midi === 10 ? "ø" : "°";
    if (triad.startsWith("Augmented")) rootRoman += "+";
    if (c.borrowed && [3, 6, 7].includes(c.degree)) rootRoman = `♭${rootRoman}`;
    const seventh = c.seventh ? tones[3]!.midi - tones[0]!.midi : 0;
    const seventhQuality = seventh === 11 ? triad === "Augmented triad" ? "Augmented major seventh" : "Major seventh" : triad === "Diminished triad" ? seventh === 9 ? "Diminished seventh" : "Half diminished seventh" : triad === "Minor triad" ? "Minor seventh" : triad === "Augmented triad" ? "Augmented seventh" : "Dominant seventh";
    const ninthInterval = c.ninth ? tones[4]!.midi - tones[0]!.midi : 0;
    const chordQuality = !c.seventh ? triad : !c.ninth ? seventhQuality : ninthInterval === 14 && seventhQuality === "Dominant seventh" ? "Dominant ninth" : ninthInterval === 14 && seventhQuality === "Major seventh" ? "Major ninth" : ninthInterval === 14 && seventhQuality === "Minor seventh" ? "Minor ninth" : `${seventhQuality} with a ${ninthInterval === 13 ? "minor" : ninthInterval === 14 ? "major" : ninthInterval === 15 ? "augmented" : "diminished"} ninth`;
    const figure = c.ninth ? "9" : c.seventh ? ["7", "6/5", "4/3", "4/2"][c.inversion]! : ["", "6", "6/4"][c.inversion]!;
    let symbol = `${rootRoman}${seventh === 11 ? "maj" : ""}${figure}`;
    if (c.appliedTo) symbol = `V${figure}/${targetSymbol}`;
    const rootName = tones[0]!.name.replace(/\d+$/, "");
    const triadSuffix = triad === "Minor triad" ? "m" : triad === "Diminished triad" ? "°" : triad === "Augmented triad" ? "+" : "";
    const seventhSuffix = seventhQuality === "Major seventh" ? "maj7" : seventhQuality === "Minor seventh" ? "m7" : seventhQuality === "Diminished seventh" ? "°7" : seventhQuality === "Half diminished seventh" ? "ø7" : seventhQuality === "Augmented major seventh" ? "+maj7" : seventhQuality === "Augmented seventh" ? "+7" : "7";
    let letterSymbol = `${rootName}${c.seventh ? seventhSuffix : triadSuffix}`;
    if (c.ninth) letterSymbol = chordQuality === "Dominant ninth" ? `${rootName}9` : chordQuality === "Major ninth" ? `${rootName}maj9` : chordQuality === "Minor ninth" ? `${rootName}m9` : `${letterSymbol}(add${ninthInterval === 13 ? "♭" : ninthInterval === 15 ? "♯" : ""}9)`;
    if (c.voicing === "single") letterSymbol = `${rootName} (single pitch)`;
    if (c.voicing === "fifth") letterSymbol = `${rootName} (open fifth)`;
    if (c.voicing === "third") letterSymbol = `${rootName}${triadSuffix} (no fifth)`;
    if (c.voicing === "single") tones = tones.slice(0, 1);
    if (c.voicing === "fifth") tones = [tones[0]!, tones[2]!];
    if (c.voicing === "third") tones = tones.slice(0, 2);
    for (let i = 0; i < c.inversion; i++) { const tone = tones.shift()!; tones.push({ midi: tone.midi + 12, name: tone.name.replace(/\d+$/, n => String(Number(n) + 1)) }); }
    symbols.push(`${letterSymbol}${c.inversion ? `/${tones[0]!.name.replace(/\d+$/, "")}` : ""}`);
    chordTones.push(tones.map(t => t.name)); midi.push(tones.map(t => t.midi)); bassNote.push(tones[0]!.name); roman.push(symbol);
    quality.push(c.voicing === "single" ? "Single pitch" : c.voicing === "fifth" ? "Open fifth" : c.voicing === "third" ? "Two pitch harmony" : chordQuality);
    functions.push(c.appliedTo || [5, 7].includes(c.degree) ? "Dominant role" : [2, 4].includes(c.degree) ? "Predominant role" : "Tonic role");
    appliedTargets.push(applied); sources.push(c.dominantSeventh ? "Blues dominant seventh" : c.appliedTo ? "Applied dominant" : c.borrowed ? "Borrowed from parallel minor" : c.ninth ? chordQuality === "Dominant ninth" ? "Dominant ninth extension" : "Ninth extension" : c.seventh ? "Diatonic seventh" : "Diatonic triad");
    const beats = (c.bars ?? 1) * 4;
    tones.forEach(t => events.push({ atBeat, beats, midi: t.midi, label: t.name })); atBeat += beats;
  }
  const commonTones = midi.slice(1).map((tones, i) => [...new Set(tones.filter(n => midi[i]!.some(p => p % 12 === n % 12)).map(n => chordTones[i + 1]![tones.indexOf(n)]!.replace(/\d+$/, "")))]);
  let keyEvidence: string | undefined;
  if (s.targetTonic) { const local = s.chords.filter(c => c.localTonic === s.targetTonic); const supported = local.length >= 2 && cadenceFor(local) === "Authentic cadence"; const bars = local.reduce((n, c) => n + (c.bars ?? 1), 0); keyEvidence = supported && bars >= 4 ? "Sustained new tonic" : supported ? "Brief tonic emphasis" : "Original tonic retained"; }
  return { symbols, chordTones, midi, bassNote, roman, quality, functions, commonTones, cadence: cadenceFor(s.chords), appliedTargets, sources, ...(keyEvidence ? { keyEvidence } : {}), totalBars: atBeat / 4, events };
}
export function chordAnswer(s: ChordState, ask: string): string {
  const d = deriveChord(s), i = s.queryIndex;
  switch (ask) {
    case "chord_tones": return `Chord tones: ${d.chordTones[i]!.map(n => n.replace(/\d+$/, "")).join(", ")}`;
    case "roman": return `${d.roman[i]} — ${d.quality[i]}`;
    case "quality": return d.quality[i]!;
    case "function": return d.functions[i]!;
    case "cadence": return d.cadence;
    case "common_tone": return d.commonTones.at(-1)!.length ? `Shared tones: ${d.commonTones.at(-1)!.join(", ")}` : "No shared tones";
    case "texture_count": return `${d.chordTones[i]!.length} simultaneous ${d.chordTones[i]!.length === 1 ? "pitch" : "pitches"}`;
    case "applied_target": if (!d.appliedTargets[i]) throw new Error("No applied dominant"); return `Target: ${d.appliedTargets[i]}`;
    case "chord_source": return d.sources[i]!;
    case "key_evidence": if (!d.keyEvidence) throw new Error("No key comparison"); return d.keyEvidence;
    default: throw new Error("Unknown harmony question");
  }
}
export const chordClaim = (s: ChordState, c: { type: string; params: Record<string, string | number> }): boolean => chordAnswer(s, c.type) === c.params.answer;
export const chordCreateValid = (s: ChordState): boolean => chordStateSchema.safeParse(s).success;
export const chordModelSchema = cadenceModelSchemaForKind("chord_stack", { state: chordStateSchema, asks: [...CHORD_FOCUSES], focuses: [...CHORD_FOCUSES], claims: [...CHORD_FOCUSES], derive: deriveChord, answer: chordAnswer, claim: chordClaim, createValid: chordCreateValid });
function chordFeedback(s: ChordState, ask: string, label: string): string {
  const d = s.derived, i = s.queryIndex, c = s.chords[i]!, tones = d.chordTones[i]!, members = tones.map(n => n.replace(/\d+$/, "")), content = tones.join(", ");
  switch (ask) {
    case "chord_tones": { const proposed = label.replace("Chord tones: ", "").split(", "), missing = members.filter(n => !proposed.includes(n)), extra = proposed.filter(n => !members.includes(n)); return `That substitutes familiar chord members for the written set. It omits ${missing.join(" and ") || "the written spelling"} and adds ${extra.join(" and ") || "an unwritten member"}. The selected set is ${content}, with bass ${d.bassNote[i]}.`; }
    case "roman": {
      if (c.inversion && label.split(" — ")[0]!.replace(/[0-9/]/g, "") === d.roman[i]!.replace(/[0-9/]/g, "")) return `That keeps the root but drops the inversion figure. Bass ${d.bassNote[i]} is not the root position bass of ${d.roman[i]}; read the ordered members ${content} before choosing a figure.`;
      const proposedRoman = label.split(" — ")[0]!, letters = proposedRoman.match(/[ivIV]+/)![0], degree = ROMANS.indexOf(letters.toUpperCase()) + 1;
      if (c.seventh && degree === c.degree && !/seventh|ninth/i.test(label)) return `That reduces the harmony to a triad and loses its seventh. All ${tones.length} members ${content} belong to ${d.roman[i]}; its extra seventh must not disappear.`;
      const proposed = { degree, inversion: 0, seventh: false, borrowed: s.mode === "major" && letters === letters.toLowerCase() };
      const proposedTones = deriveChord({ tonic: s.tonic, mode: s.mode, chords: [proposed, proposed], queryIndex: 0 }).chordTones[0]!;
      const proposedMembers = proposedTones.map(n => n.replace(/\d+$/, ""));
      return `That names a different root or quality from a familiar pitch. Its root position set ${proposedTones.join(", ")} would omit ${members.filter(n => !proposedMembers.includes(n)).join(" and ") || "the printed bass position"} from the actual ${content}. Read the whole harmony, not one shared member.`;
    }
    case "quality": { const expected: Record<string, string> = { "Major triad": "a major third and perfect fifth above the root", "Minor triad": "a minor third and perfect fifth above the root", "Diminished triad": "a minor third and diminished fifth above the root", "Augmented triad": "a major third and augmented fifth above the root", "Open fifth": "two pitches with no third" }; return `That assumes ${expected[label]}. Read all the actual members ${content}; their distances instead give ${d.quality[i]!.toLowerCase()}. A familiar root alone does not set the quality.`; }
    case "function": return label === "Tonic role" ? `That treats a familiar pitch as proof of home. Root degree ${c.degree} in ${s.tonic}, sounding ${content}, serves ${d.functions[i]!.toLowerCase()} instead of tonic stability.` : label === "Dominant role" ? `That calls every preparatory chord dominant. The selected degree ${c.degree} with members ${content} is not the leading tone or fifth degree harmony that points directly to tonic ${s.tonic}.` : `That confuses preparation with either arrival or direct tension. Degree ${c.degree}, sounding ${content}, serves ${d.functions[i]!.toLowerCase()}, not the earlier preparing stage.`;
    case "cadence": { const rules: Record<string, string> = { "Authentic cadence": "dominant degree 5 moving to tonic degree 1", "Plagal cadence": "degree 4 moving to tonic degree 1", "Half cadence": "an arrival on dominant degree 5", "Deceptive cadence": "dominant degree 5 moving to degree 6", "No cadence": "no recognized closing root pattern" }; return `That expects ${rules[label]}. The actual closing roots are ${s.chords.at(-2)!.degree} then ${s.chords.at(-1)!.degree} in home ${s.tonic}; compare that motion, not the final chord's loudness.`; }
    case "common_tone": { const actual = d.commonTones.at(-1)!; if (label === "No shared tones") return `That ignores an available held pitch. Both final chords contain ${actual.join(" and ")}, even when those notes move to a different octave.`; const proposed = label.replace("Shared tones: ", ""), a = d.chordTones.at(-2)!.map(n => n.replace(/\d+$/, "")), b = d.chordTones.at(-1)!.map(n => n.replace(/\d+$/, "")); return `That checks ${a.includes(proposed) || b.includes(proposed) ? "only one chord" : "neither written chord"}. Proposed ${proposed} must occur in both ${a.join(", ")} and ${b.join(", ")}; belonging to the key is not enough.`; }
    case "texture_count": return Number(label[0]) === 1 ? `That follows only bass ${d.bassNote[i]} and misses the other simultaneous pitches. The sounding set is ${content}, not a single melodic line.` : Number(label[0]) < tones.length ? `That drops a sounding member from ${content}. Count every vertically aligned pitch once, including the middle note.` : Number(label[0]) === 2 ? `That imagines a second pitch beside ${content}. A melodic note does not automatically come with a sounding partner.` : `That fills an incomplete harmony into a full triad. Only ${content} is written; its unwritten ${tones.length === 2 ? "third" : "third and fifth"} cannot count as sounding pitches.`;
    case "applied_target": { const tonic = label.replace("Target: ", "").split(" ")[0]!, leading = cadenceScalePitch(tonic, "major", 7).name; return `That sends this dominant to the wrong temporary home. ${tonic} would need leading tone ${leading}; the selected ${content} instead directs its raised third toward ${d.appliedTargets[i]}. Trace that tendency tone into the next chord.`; }
    case "chord_source": return label === "Borrowed from parallel minor" ? `That calls every extra tone borrowed. The selected ${content} does not need parallel minor borrowing here; inspect its seventh and ninth against home ${s.tonic}.` : label === "Dominant ninth extension" ? `That assumes a ninth without checking chord members. In ${content}, identify a dominant seventh and a pitch a ninth above its root before calling it an extension.` : `That assumes every tone belongs to the ordinary diatonic seventh. Read ${content}: ${d.sources[i]!.toLowerCase()} explains its altered member or added ninth in ${s.tonic}.`;
    case "key_evidence": { const local = s.chords.filter(n => n.localTonic === s.targetTonic), bars = local.reduce((n, p) => n + (p.bars ?? 1), 0); return label === "Sustained new tonic" ? `That calls a brief emphasis a settled key without enough support. The local ${s.targetTonic} span has ${bars} bars; check both its cadential roots and the four bar stability rule for this example.` : label === "Brief tonic emphasis" ? `That notices a local sonority but overlooks the full evidence. The ${s.targetTonic} span has ${bars} bars with local roots ${local.map(n => n.degree).join(", ") || "absent"}; distinguish a brief touch from the written stable arrival.` : `That ignores the local key evidence. Follow the ${bars} bars of ${s.targetTonic} harmony and their ${local.map(n => n.degree).join(" to ")} roots rather than assuming home ${s.tonic} never changes.`; }
    default: throw new Error("Unknown harmony feedback");
  }
}
export function generateChordModel(spec: CadenceSpec, segment: string) {
  if (!CHORD_SCENARIOS.includes(spec.scenario as typeof CHORD_SCENARIOS[number]) || !CHORD_FOCUSES.includes(spec.focus as typeof CHORD_FOCUSES[number])) throw new Error("Unknown harmony lesson");
  const make = (role: number): ChordState => {
    const c = (degree: number, extra: Partial<z.infer<typeof chord>> = {}): z.infer<typeof chord> => ({ degree, inversion: 0, seventh: false, ...extra });
    const raw: z.infer<typeof input> = { tonic: "C", mode: "major", chords: [c(1), c([1, 4, 5][role]!)], queryIndex: 1 };
    if (spec.focus === "quality") raw.chords[1] = c([1, 2, 7][role]!);
    if (spec.focus === "function") raw.chords[1] = c([4, 5, 1][role]!);
    if (spec.scenario === "play-i-v-roots" && spec.focus === "function") { raw.chords = (role === 0 ? [1, 5, 1, 5] : role === 1 ? [5, 1, 5, 1] : [4, 5, 1]).map(d => c(d)); raw.queryIndex = 0; }
    if (spec.focus === "roman") raw.chords[1] = c([1, 5, 4][role]!, { inversion: [1, 2, 2][role]!, seventh: role === 1 });
    if (spec.focus === "cadence") raw.chords = role === 0 ? [c(5, { seventh: true }), c(1)] : role === 1 ? [c(4), c(1)] : [c(5), c(6)];
    if (spec.scenario === "v7-resolution" && spec.focus === "cadence" && role < 2) raw.chords[1]!.octave = 5;
    if (spec.focus === "common_tone") raw.chords = role === 0 ? [c(1), c(4)] : role === 1 ? [c(4), c(5)] : [c(1), c(6)];
    if (spec.scenario === "play-bordun-accompaniment") { raw.tonic = (["C", "G", "F"] as const)[role]!; raw.chords = [c(1, { voicing: "fifth" }), c(1, { voicing: "fifth" })]; }
    if (["two-part-harmony", "add-harmony-line"].includes(spec.scenario)) raw.chords = [c(1, { voicing: "third" }), c([2, 4, 5][role]!, { voicing: "third" })];
    if (spec.focus === "texture_count") raw.chords[1] = c(1, { voicing: (["single", "fifth", "triad"] as const)[role] });
    if (spec.focus === "applied_target") { const target = [2, 5, 6][role]!; raw.chords = [c(5, { appliedTo: target, seventh: true }), c(target, { inversion: 1 })]; raw.queryIndex = 0; }
    if (spec.focus === "chord_source") { raw.chords = [c(1, { seventh: true }), c(5, { seventh: true, ninth: true }), c(4, { borrowed: true }), c(1)]; raw.queryIndex = [2, 1, 0][role]!; }
    if (spec.scenario === "twelve-bar-blues") { raw.chords = [1, 1, 1, 1, 4, 4, 1, 1, 5, 4, 1, 5].map(d => c(d, { seventh: true, dominantSeventh: true })); raw.queryIndex = [0, 4, 8][role]!; }
    if (spec.scenario === "analyze-chord-loop") { raw.chords = [1, 6, 4, 5, 1, 6, 4, 5].map(d => c(d)); raw.queryIndex = [0, 1, 2][role]!; }
    if (spec.focus === "key_evidence") { raw.targetTonic = "G"; raw.chords = role === 2 ? [c(1), c(5), c(1)] : [c(1), c(5, { localTonic: "G", bars: role === 0 ? 2 : 1 }), c(1, { localTonic: "G", bars: role === 0 ? 2 : 1 }), ...(role === 1 ? [c(1)] : [])]; raw.queryIndex = 0; }
    if (["chord_source"].includes(spec.focus) || ["analyze-chord-loop", "twelve-bar-blues"].includes(spec.scenario)) raw.tonic = (["C", "G", "F"] as const)[role]!;
    return { ...raw, derived: deriveChord(raw) };
  };
  const example = (state: ChordState): CadenceExample<ChordState> => {
    const d = state.derived, i = state.queryIndex, answer = chordAnswer(state, spec.focus), tones = d.chordTones[i]!.join(", ");
    const prompt = spec.focus === "cadence" ? `In ${state.tonic} ${state.mode}, the closing degrees are ${state.chords.map(c => c.degree).join(" → ")}. Which cadence describes their harmonic arrival?` : spec.focus === "common_tone" ? `Compare ${d.chordTones.at(-2)!.join(", ")} with ${d.chordTones.at(-1)!.join(", ")}. Which pitch classes can stay in both chords?` : spec.focus === "key_evidence" ? `Home starts at C major. Local G chords are ${state.chords.filter(c => c.localTonic === "G").map(c => `${c.degree} for ${c.bars ?? 1} bars`).join(" then ") || "absent"}. In this example, a local dominant to tonic plus four stable bars supports a settled key. Which reading fits?` : `Home is ${state.tonic} ${state.mode}. ${["read-lead-sheets", "play-from-chord-symbols"].includes(spec.scenario) ? `Chart symbol: ${d.symbols[i]}. ` : ""}Selected chord ${i + 1} sounds ${tones}; its bass is ${d.bassNote[i]}. ${spec.focus === "roman" ? "Which Roman symbol includes its quality and inversion?" : spec.focus === "quality" ? "Which chord quality fits these distances?" : spec.focus === "function" ? "What harmonic role does it serve?" : spec.focus === "texture_count" ? "How many pitches sound together?" : spec.focus === "applied_target" ? "Which chord is the temporary destination of this dominant?" : spec.focus === "chord_source" ? "Which source or extension explains this chord?" : "Which set names its chord members?"}`;
    const pool = spec.focus === "cadence" ? ["Authentic cadence", "Plagal cadence", "Half cadence", "Deceptive cadence", "No cadence"] : spec.focus === "function" ? ["Tonic role", "Predominant role", "Dominant role"] : spec.focus === "quality" ? ["Major triad", "Minor triad", "Diminished triad", "Augmented triad", "Open fifth"] : spec.focus === "texture_count" ? ["1 simultaneous pitch", "2 simultaneous pitches", "3 simultaneous pitches"] : spec.focus === "key_evidence" ? ["Sustained new tonic", "Brief tonic emphasis", "Original tonic retained"] : spec.focus === "chord_source" ? ["Borrowed from parallel minor", "Dominant ninth extension", "Diatonic seventh"] : spec.focus === "applied_target" ? ["Target: D minor", "Target: G major", "Target: A minor"] : spec.focus === "common_tone" ? ["Shared tones: C", "Shared tones: E", "No shared tones"] : spec.focus === "roman" ? ["I — Major triad", "V — Major triad", "iv — Minor triad"] : ["Chord tones: C, E, G", "Chord tones: F, A, C", "Chord tones: G, B, D", "Chord tones: D, F, A"];
    const wrong = pool.filter(x => x !== answer).slice(0, 2);
    const explanation = spec.focus === "cadence" ? `The closing root motion ${state.chords.at(-2)!.degree} to ${state.chords.at(-1)!.degree} gives ${answer.toLowerCase()}. The tonic determines the arrival, not volume.` : spec.focus === "common_tone" ? `Compare pitch classes rather than octaves. The intersection is ${d.commonTones.at(-1)!.join(" and ") || "empty"}.` : spec.focus === "key_evidence" ? `Use both the cadential roots and the length of local stability. The local G evidence yields ${answer.toLowerCase()}.` : `The selected sounding members are ${tones}. Bass ${d.bassNote[i]} belongs to ${d.roman[i]}; ${spec.focus === "chord_tones" ? "name every member, not only the bass" : spec.focus === "roman" ? `${d.roman[i]} — ${d.quality[i]!.toLowerCase()}` : spec.focus === "applied_target" ? answer.replace("Target:", "target:") : answer.toLowerCase()}.`;
    return { state, prompt, hints: ["Use the home note, every chord member and the bass. Do not name a chord from its lowest note alone."], answer, explanation, distractors: wrong.map(label => ({ label, misconception: `${spec.focus}_mistake_${label.toLowerCase().replace(/[^a-z0-9]+/g, "_")}`, feedback: chordFeedback(state, spec.focus, label) })) };
  };
  const guided = example(make(0)), fresh = example(make(1)), demoState = make(2), demo = { ...example(demoState), look: `Read this separate harmonic plan in ${demoState.tonic}. Its root degrees are ${demoState.chords.map(c => c.degree).join(", ")}.`, mark: `Mark bass pitches ${demoState.derived.bassNote.join(", ")}. Compare the complete sounding sets before naming them.` };
  if (spec.focus === "function") demo.explanation = `The selected root degree ${demoState.chords[demoState.queryIndex]!.degree} sounds ${demoState.derived.chordTones[demoState.queryIndex]!.join(", ")}. ${demoState.chords[demoState.queryIndex]!.degree === 1 ? "This home chord is a point of arrival." : "This harmony prepares a move toward the fifth degree before coming home."}`;
  const claim = { type: spec.focus, params: { answer: fresh.answer } };
  return chordModelSchema.parse(cadenceWorkedModel({ kind: "chord_stack", family: "music_harmony_texture", spec, segment, demo, guided, fresh, construct: "A chord's members, bass and key work together to explain its role.", opening: demo.look, why: "Inversion changes the bass without changing the root. A cadence depends on harmonic motion toward or away from the tonic.", claim, claimPrompt: `Someone predicts “${fresh.answer}” for this harmony. Does the whole progression support that prediction?`, claimHolds: chordClaim(guided.state, claim), reteach: `Read the selected members ${guided.state.derived.chordTones[guided.state.queryIndex]!.join(", ")}. Find their root in ${guided.state.tonic}, then check the bass and the next chord before naming their role.`, createPrompt: "Choose a harmonic plan. Change one chord or inversion and explain its effect on the bass or arrival. Silent planning is welcome; this is not scored.", createLabels: ["Use the first progression", "Use the second progression"], reflectionStems: ["I kept this common tone…", "My new bass changes…"] }));
}
