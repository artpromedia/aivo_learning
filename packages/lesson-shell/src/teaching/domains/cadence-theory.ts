export const CADENCE_TONICS = ["C", "G", "D", "A", "E", "B", "F♯", "C♯", "F", "B♭", "E♭", "A♭", "D♭", "G♭", "C♭"] as const;
export const CADENCE_MODES = { major: [0, 2, 4, 5, 7, 9, 11], natural_minor: [0, 2, 3, 5, 7, 8, 10], harmonic_minor: [0, 2, 3, 5, 7, 8, 11], dorian: [0, 2, 3, 5, 7, 9, 10], mixolydian: [0, 2, 4, 5, 7, 9, 10] } as const;
const LETTERS = "CDEFGAB", NATURALS = [0, 2, 4, 5, 7, 9, 11];
export type CadenceMode = keyof typeof CADENCE_MODES;
export function cadencePitchClass(name: string): number {
  const index = LETTERS.indexOf(name[0]!);
  if (index < 0) throw new Error("Unknown pitch letter");
  return ((NATURALS[index]! + [...name.slice(1)].reduce((n, c) => n + (c === "♯" ? 1 : c === "♭" ? -1 : 0), 0)) % 12 + 12) % 12;
}
export function cadenceScalePitch(tonic: string, mode: CadenceMode, degree: number, octave = 4): { midi: number; name: string } {
  const rootIndex = LETTERS.indexOf(tonic[0]!), index = rootIndex + degree - 1;
  const root = (octave + 1) * 12 + NATURALS[rootIndex]! + [...tonic.slice(1)].reduce((n, c) => n + (c === "♯" ? 1 : -1), 0);
  const midi = root + CADENCE_MODES[mode][((degree - 1) % 7 + 7) % 7]! + Math.floor((degree - 1) / 7) * 12;
  const noteOctave = octave + Math.floor(index / 7), letterIndex = ((index % 7) + 7) % 7;
  const difference = midi - ((noteOctave + 1) * 12 + NATURALS[letterIndex]!);
  return { midi, name: `${LETTERS[letterIndex]}${difference < 0 ? "♭".repeat(-difference) : "♯".repeat(difference)}${noteOctave}` };
}
export function cadencePitchName(midi: number, tonic: string, mode: CadenceMode): string {
  for (let degree = 1; degree <= 7; degree++) {
    const pitch = cadenceScalePitch(tonic, mode, degree);
    if ((pitch.midi - midi) % 12 === 0) return pitch.name.replace(/-?\d+$/, String(4 + (midi - pitch.midi) / 12 + Number(pitch.name.match(/-?\d+$/)![0]) - 4));
  }
  return `${["C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"][midi % 12]}${Math.floor(midi / 12) - 1}`;
}
export function cadenceInterval(first: { midi: number; name: string }, second: { midi: number; name: string }): string {
  const position = (name: string) => Number(name.match(/-?\d+$/)![0]) * 7 + LETTERS.indexOf(name[0]!);
  const distance = Math.abs(position(second.name) - position(first.name)), simple = distance % 7;
  const semitones = Math.abs(second.midi - first.midi), expected = NATURALS[simple]! + Math.floor(distance / 7) * 12, delta = semitones - expected;
  const perfect = [0, 3, 4].includes(simple);
  const quality = delta === 0 ? perfect ? "Perfect" : "Major" : delta === -1 && !perfect ? "Minor" : delta > 0 ? delta === 1 ? "Augmented" : "Doubly augmented" : delta === (perfect ? -1 : -2) ? "Diminished" : "Doubly diminished";
  const number = ["unison", "second", "third", "fourth", "fifth", "sixth", "seventh", "octave", "ninth", "tenth", "eleventh", "twelfth", "thirteenth", "fourteenth", "fifteenth"][distance];
  if (!number) throw new Error("Interval exceeds two octaves");
  return `${quality} ${number}`;
}
