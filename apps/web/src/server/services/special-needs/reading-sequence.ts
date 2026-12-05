/**
 * RT-04: a short Orton-Gillingham scope and sequence for the Reading tab (levels L1 to L5 as in
 * DYS_ADAPTS; PORT-NOTES). Items are served in order by the learner's practice count, so every
 * learner does not get the same word. "/sh/ ship" stays the L3 item. No copy here: the level is a
 * code the clients translate.
 */
export type ReadingLevel = "L1" | "L2" | "L3" | "L4" | "L5";

export interface ReadingItem {
  level: ReadingLevel;
  sound: string;
  word: string;
  letters: string[];
}

export const READING_SEQUENCE: readonly ReadingItem[] = [
  { level: "L1", sound: "/m/", word: "map", letters: ["m", "a", "p"] },
  { level: "L1", sound: "/s/", word: "sat", letters: ["s", "a", "t"] },
  { level: "L2", sound: "/i/", word: "pin", letters: ["p", "i", "n"] },
  { level: "L2", sound: "/o/", word: "hot", letters: ["h", "o", "t"] },
  { level: "L3", sound: "/sh/", word: "ship", letters: ["sh", "i", "p"] },
  { level: "L3", sound: "/ch/", word: "chin", letters: ["ch", "i", "n"] },
  { level: "L4", sound: "/st/", word: "stop", letters: ["s", "t", "o", "p"] },
  { level: "L5", sound: "/sun·set/", word: "sunset", letters: ["sun", "set"] },
];

/** Correct practice taps on one item before the next item is served. */
export const PRACTICE_PER_ITEM = 3;

export function readingItemFor(practiceCount: number): ReadingItem {
  const index = Math.min(Math.floor(Math.max(0, practiceCount) / PRACTICE_PER_ITEM), READING_SEQUENCE.length - 1);
  return READING_SEQUENCE[index];
}
