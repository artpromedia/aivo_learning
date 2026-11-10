export const GLYPHS = { treble: "𝄞", bass: "𝄢", sharp: "♯", flat: "♭", natural: "♮", quarter: "♩", eighth: "♪", rest: "𝄽", tie: "⌒", pulse: "●", quiet: "○", segno: "𝄋", coda: "𝄌", repeatStart: "|:", repeatEnd: ":|", dc: "D.C.", ds: "D.S.", fine: "Fine", toCoda: "→𝄌" } as const;
export const NOTE_GLYPHS: Record<number, string> = { 1: "𝅘𝅥𝅯", 2: "♪", 3: "♪·", 4: "♩", 6: "♩·", 8: "𝅗𝅥", 12: "𝅗𝅥·", 16: "𝅝" };
export const SHAPES: Record<string, string> = { Circle: "○", Triangle: "△", Square: "□" };
export const REST_GLYPHS: Record<number, string> = { 1: "𝄿", 2: "𝄾", 3: "𝄾·", 4: "𝄽", 6: "𝄽·", 8: "𝄼", 12: "𝄼·", 16: "𝄻" };
export const KEY_STEPS = { treble: { sharp: [8, 5, 9, 6, 3, 7, 4], flat: [4, 7, 3, 6, 2, 5, 1] }, bass: { sharp: [6, 3, 7, 4, 1, 5, 2], flat: [2, 5, 1, 4, 0, 3, -1] } };
export const CLEF_PATHS = {
  bass: "M16 74 C12 74 12 68 17 65 C25 60 34 65 34 75 C34 89 21 100 12 104 C23 94 28 85 28 75 C28 67 23 64 19 68 C17 70 17 72 16 74 Z",
  treble: "M24 117 C10 114 9 96 19 88 L29 78 C40 66 32 49 27 45 C20 53 19 67 24 87 L31 116 C34 129 20 134 18 122 M30 107 C18 114 10 101 17 93 C26 82 40 90 37 101 C34 113 14 110 13 98",
} as const;
export const FLAG_PATHS = ["M26 10 C40 16 40 23 28 29 C34 19 29 18 26 17 Z", "M26 18 C40 24 40 31 28 37 C34 27 29 26 26 25 Z"];
export const REST_PATHS = {
  quarter: "M24 8 L17 20 L27 29 L20 35 C12 35 13 43 24 48 C16 46 9 41 12 35 L18 28 L11 20 L20 8 Z",
  eighth: "M29 12 L17 48 M28 15 Q26 27 17 22",
  sixteenth: "M32 8 L18 48 M31 12 Q29 23 20 18 M27 25 Q25 35 15 30",
} as const;

export const LEVEL_UNIT = "dB";
