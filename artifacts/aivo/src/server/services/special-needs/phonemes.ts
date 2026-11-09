/**
 * SLP articulation depth — phoneme inventory with developmental norms, a cueing hierarchy, and error
 * classification. Ported from the agentic-platform articulation system to replace the single-sound
 * stand-in with an ASHA-aligned, IEP-defensible model. Pure data + logic (unit-tested); the real ASR
 * (speech-eval-svc) plugs in behind the score, unchanged.
 */
export type ErrorType = "none" | "distortion" | "substitution" | "omission";

export interface Phoneme {
  symbol: string; // e.g. "/r/"
  word: string; // exemplar
  ageOfAcquisition: number; // typical mastery age (years)
  difficulty: "early" | "middle" | "late";
  placementCue: string; // how to make the sound
  commonErrors: string[];
}

/** Developmental order (approx. ASHA / Iowa-Nebraska norms). Sorted by age of acquisition. */
export const PHONEMES: Phoneme[] = [
  { symbol: "/m/", word: "moon", ageOfAcquisition: 3, difficulty: "early", placementCue: "Press your lips together and hum.", commonErrors: ["omission in final position"] },
  { symbol: "/p/", word: "pig", ageOfAcquisition: 3, difficulty: "early", placementCue: "Lips together, then a little puff of air.", commonErrors: ["voicing (p→b)"] },
  { symbol: "/b/", word: "ball", ageOfAcquisition: 3, difficulty: "early", placementCue: "Lips together with your voice on.", commonErrors: ["devoicing (b→p)"] },
  { symbol: "/t/", word: "top", ageOfAcquisition: 4, difficulty: "early", placementCue: "Tongue tip taps behind your top teeth.", commonErrors: ["backing (t→k)"] },
  { symbol: "/k/", word: "cat", ageOfAcquisition: 4, difficulty: "middle", placementCue: "Back of the tongue lifts to the roof.", commonErrors: ["fronting (k→t)"] },
  { symbol: "/g/", word: "goat", ageOfAcquisition: 4, difficulty: "middle", placementCue: "Back of the tongue up, voice on.", commonErrors: ["fronting (g→d)"] },
  { symbol: "/f/", word: "fish", ageOfAcquisition: 4, difficulty: "middle", placementCue: "Top teeth on your bottom lip, blow.", commonErrors: ["stopping (f→p)"] },
  { symbol: "/s/", word: "sun", ageOfAcquisition: 5, difficulty: "middle", placementCue: "Smile, teeth close, thin stream over the tongue tip.", commonErrors: ["frontal lisp (s→th)", "lateral lisp"] },
  { symbol: "/z/", word: "zoo", ageOfAcquisition: 5, difficulty: "middle", placementCue: "Like /s/ with your voice turned on.", commonErrors: ["devoicing (z→s)"] },
  { symbol: "/l/", word: "lion", ageOfAcquisition: 6, difficulty: "late", placementCue: "Tongue tip up behind the top teeth, voice flows around.", commonErrors: ["gliding (l→w)"] },
  { symbol: "/sh/", word: "ship", ageOfAcquisition: 6, difficulty: "late", placementCue: "Round your lips, tongue pulled back a bit, long quiet airflow.", commonErrors: ["s/sh substitution"] },
  { symbol: "/ch/", word: "chair", ageOfAcquisition: 6, difficulty: "late", placementCue: "Start like /t/ then release into /sh/.", commonErrors: ["deaffrication (ch→sh)"] },
  { symbol: "/r/", word: "rabbit", ageOfAcquisition: 6, difficulty: "late", placementCue: "Pull the tongue back and bunch it; round the lips slightly.", commonErrors: ["gliding (r→w)", "derhotacization"] },
  { symbol: "/th/", word: "thumb", ageOfAcquisition: 7, difficulty: "late", placementCue: "Tongue tip lightly between the teeth, blow.", commonErrors: ["stopping (th→t)", "fronting (th→f)"] },
];

/** Cueing hierarchy from most independent → most supported (clinical fading order). */
export const CUEING_LEVELS = [
  "independent",
  "verbal_reminder",
  "phonemic_cue",
  "visual_cue",
  "tactile_cue",
  "partial_model",
  "full_model",
] as const;
export type CueLevel = (typeof CUEING_LEVELS)[number];

/** Lower score → more support. Maps a 0..100 trial score to the cue the next trial should use. */
export function cueLevelForScore(score: number): CueLevel {
  if (score >= 90) return "independent";
  if (score >= 80) return "verbal_reminder";
  if (score >= 70) return "phonemic_cue";
  if (score >= 60) return "visual_cue";
  if (score >= 50) return "tactile_cue";
  if (score >= 40) return "partial_model";
  return "full_model";
}

/** Classify the production error from the trial accuracy (deterministic until real ASR phonetics). */
export function classifyError(score: number): ErrorType {
  if (score >= 80) return "none";
  if (score >= 65) return "distortion";
  if (score >= 45) return "substitution";
  return "omission";
}

/** A phoneme is mastered after 3 trials at/above criterion (80%). */
export const MASTERY_CRITERION = 80;
export const MASTERY_TRIALS = 3;

/** The current working target: the next phoneme (by developmental order) not yet mastered. */
export function targetForProgress(masteredCount: number): Phoneme {
  const idx = Math.min(Math.max(0, masteredCount), PHONEMES.length - 1);
  return PHONEMES[idx];
}

export function phonemeByTarget(symbol: string): Phoneme | undefined {
  return PHONEMES.find((p) => p.symbol === symbol);
}
