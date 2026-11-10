export const SCRIPT_MISCONCEPTIONS = ["drops_diacritic", "english_phonics_transfer", "splits_digraph", "missing_inverted_mark", "wrong_word_boundary", "wrong_alphabet_order", "shorthand_in_formal_text", "changes_model_form", "confuses_script_with_language"] as const;
export type ScriptMisconception = typeof SCRIPT_MISCONCEPTIONS[number];
export interface ScriptSample { word: string; unit: string; syllables: string[] }
export interface ScriptSource { id: string; text: string; samples: ScriptSample[]; convention: string; transcript: string | null; dictionary: string[] }
export interface ScriptChoice { text: string }

let segmenter: Intl.Segmenter | undefined;
export function scriptBoundaries(word: string): number[] {
  const clusters = [...(segmenter ??= new Intl.Segmenter("es", { granularity: "grapheme" })).segment(word)];
  return [0, ...clusters.flatMap((cluster, i) => {
    const pair = (cluster.segment + (clusters[i + 1]?.segment ?? "")).toLocaleLowerCase("es");
    return ["ch", "ll", "rr"].includes(pair) ? [] : [cluster.index + cluster.segment.length];
  })];
}
export function scriptUnitRange(word: string, unit: string): [number, number] | null {
  if (!word || !unit || word !== word.normalize("NFC") || unit !== unit.normalize("NFC")) return null;
  const boundaries = scriptBoundaries(word);
  for (const start of boundaries) if (word.startsWith(unit, start) && boundaries.includes(start + unit.length)) return [start, start + unit.length];
  return null;
}
export function scriptSampleValid(sample: ScriptSample): boolean {
  if (!scriptUnitRange(sample.word, sample.unit)) return false;
  if (!sample.syllables.length) return true;
  if (sample.syllables.some(s => !s || s !== s.normalize("NFC")) || sample.syllables.join("") !== sample.word) return false;
  const boundaries = scriptBoundaries(sample.word);
  let offset = 0;
  return sample.syllables.every(s => { offset += s.length; return boundaries.includes(offset); });
}
export function scriptDictionaryOrder(words: readonly string[]): string[] { return [...words].sort(new Intl.Collator("es", { usage: "sort", sensitivity: "variant" }).compare); }
export function scriptSatisfies(source: ScriptSource, choice: ScriptChoice): boolean {
  return !!source.text && source.text === source.text.normalize("NFC") && source.samples.length > 0 && source.samples.every(scriptSampleValid) && choice.text === choice.text.normalize("NFC") && choice.text === source.text;
}
export function scriptDisplay(source: ScriptSource, choice?: ScriptChoice) {
  return {
    text: source.text, direction: "ltr" as const, convention: source.convention,
    notice: "Fictional written models; draft alternatives may contain intentional errors. Handwriting is not assessed. No motor, audio or speech assessment is performed.",
    transcript: source.transcript ?? "",
    samples: source.samples.map(sample => {
      const range = scriptUnitRange(sample.word, sample.unit);
      return { word: sample.word, unit: sample.unit, syllables: [...sample.syllables], parts: range ? [{ text: sample.word.slice(0, range[0]), highlighted: false }, { text: sample.word.slice(...range), highlighted: true }, { text: sample.word.slice(range[1]), highlighted: false }].filter(p => p.text) : [{ text: sample.word, highlighted: false }] };
    }),
    dictionary: [...source.dictionary], selected: choice?.text ?? "",
  };
}
