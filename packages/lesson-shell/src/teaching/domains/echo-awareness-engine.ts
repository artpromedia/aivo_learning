export const SOUND_MISCONCEPTIONS = ["ignore_sound_model", "ignore_syllable_count", "different_word_same_message"] as const;
export const CONTOUR_MISCONCEPTIONS = ["stress_no_meaning", "pause_is_mistake", "support_ignores_preference"] as const;
export const COMPOSER_MISCONCEPTIONS = ["missing_key_detail", "overshare_private", "practice_means_sent"] as const;
export interface ReviewedWord { word: string; segments: string[]; syllables: string[]; mouth: string }
// Exemplars through thumb match PHONEMES in apps/web/src/server/services/special-needs/phonemes.ts.
// The remaining bounded English examples and segmentations are authored teaching data, not production norms.
export const ECHO_REVIEWED_WORDS: Readonly<Record<string, ReviewedWord>> = {
  moon: { word: "moon", segments: ["m","uː","n"], syllables: ["moon"], mouth: "For /m/, the lips meet; air and voicing continue through the nose." },
  pig: { word: "pig", segments: ["p","ɪ","g"], syllables: ["pig"], mouth: "For /p/, the lips meet and release a brief puff." },
  ball: { word: "ball", segments: ["b","ɔː","l"], syllables: ["ball"], mouth: "For /b/, the lips meet and release with voicing." },
  top: { word: "top", segments: ["t","ɒ","p"], syllables: ["top"], mouth: "For /t/, the tongue tip briefly contacts behind the upper teeth." },
  cat: { word: "cat", segments: ["k","æ","t"], syllables: ["cat"], mouth: "For /k/, the back of the tongue lifts and releases." },
  goat: { word: "goat", segments: ["g","oʊ","t"], syllables: ["goat"], mouth: "For /g/, the back of the tongue lifts and releases with voicing." },
  fish: { word: "fish", segments: ["f","ɪ","ʃ"], syllables: ["fish"], mouth: "For /f/, air passes between the upper teeth and lower lip." },
  sun: { word: "sun", segments: ["s","ʌ","n"], syllables: ["sun"], mouth: "For /s/, a narrow air stream passes near the tongue tip." },
  zoo: { word: "zoo", segments: ["z","uː"], syllables: ["zoo"], mouth: "For /z/, a narrow air stream continues with voicing." },
  lion: { word: "lion", segments: ["l","aɪ","ə","n"], syllables: ["li","on"], mouth: "For /l/, the tongue tip lifts behind the upper teeth; air passes at the sides." },
  ship: { word: "ship", segments: ["ʃ","ɪ","p"], syllables: ["ship"], mouth: "For /ʃ/, the lips may round and air passes behind the tongue tip." },
  chair: { word: "chair", segments: ["tʃ","ɛə"], syllables: ["chair"], mouth: "For /tʃ/, a brief stop releases into a continuous air sound." },
  chip: { word: "chip", segments: ["tʃ","ɪ","p"], syllables: ["chip"], mouth: "For /tʃ/, a brief stop releases into airflow. Chip and ship differ in the first segment in this reviewed model." },
  rabbit: { word: "rabbit", segments: ["r","æ","b","ɪ","t"], syllables: ["rab","bit"], mouth: "For this /r/ example, the tongue is bunched or curled without touching the roof. Variants are valid." },
  thumb: { word: "thumb", segments: ["θ","ʌ","m"], syllables: ["thumb"], mouth: "For /θ/, air passes near the tongue and teeth. This is one reviewed English model, not a dialect rule." },
  bath: { word: "bath", segments: ["b","æ","θ"], syllables: ["bath"], mouth: "The ending /θ/ has airflow near the tongue and teeth in this example; dialect alternatives remain valid." },
  jam: { word: "jam", segments: ["dʒ","æ","m"], syllables: ["jam"], mouth: "For /dʒ/, a brief stop releases into airflow with voicing." },
  stop: { word: "stop", segments: ["s","t","ɒ","p"], syllables: ["stop"], mouth: "The /s/ airflow comes before the brief /t/ contact in this model." },
  frog: { word: "frog", segments: ["f","r","ɒ","g"], syllables: ["frog"], mouth: "The lip-and-teeth /f/ comes before the tongue shape for /r/." },
  plane: { word: "plane", segments: ["p","l","eɪ","n"], syllables: ["plane"], mouth: "A lip release for /p/ comes before the tongue-tip /l/." },
  banana: { word: "banana", segments: ["b","ə","n","æ","n","ə"], syllables: ["ba","na","na"], mouth: "The opening /b/ has a lip closure and release. Three dots show the modeled syllables." },
  butterfly: { word: "butterfly", segments: ["b","ʌ","t","ə","f","l","aɪ"], syllables: ["but","ter","fly"], mouth: "The opening /b/ has a lip closure. Three chunks show this word's modeled beats." },
  dinosaur: { word: "dinosaur", segments: ["d","aɪ","n","ə","s","ɔː"], syllables: ["di","no","saur"], mouth: "The tongue tip makes a brief /d/ contact at the start in this model." },
  telescope: { word: "telescope", segments: ["t","ɛ","l","ɪ","s","k","oʊ","p"], syllables: ["tel","e","scope"], mouth: "The opening /t/ is a brief tongue-tip contact; the text chunks remain available without sound." },
  volcano: { word: "volcano", segments: ["v","ɒ","l","k","eɪ","n","oʊ"], syllables: ["vol","ca","no"], mouth: "For /v/, air passes between teeth and lower lip with voicing." },
  habitat: { word: "habitat", segments: ["h","æ","b","ɪ","t","æ","t"], syllables: ["hab","i","tat"], mouth: "The opening /h/ is an open breath sound in this model; no production is required." },
  computer: { word: "computer", segments: ["k","ə","m","p","j","uː","t","ə"], syllables: ["com","pu","ter"], mouth: "The opening /k/ uses the back of the tongue. Three written chunks show the example." },
  vocabulary: { word: "vocabulary", segments: ["v","ə","k","æ","b","j","ə","l","ɛ","r","i"], syllables: ["vo","cab","u","lar","y"], mouth: "The opening /v/ has lip-and-teeth airflow with voicing. This model has five syllables; varieties may differ." },
  refrigerator: { word: "refrigerator", segments: ["r","ɪ","f","r","ɪ","dʒ","ə","r","eɪ","t","ə"], syllables: ["re","frig","er","a","tor"], mouth: "The opening /r/ allows different tongue shapes. Five dots represent this reviewed example, not a production target." },
  information: { word: "information", segments: ["ɪ","n","f","ə","m","eɪ","ʃ","ə","n"], syllables: ["in","for","ma","tion"], mouth: "This example begins with a vowel; four written chunks give a visual alternative." },
  evaporation: { word: "evaporation", segments: ["ɪ","v","æ","p","ə","r","eɪ","ʃ","ə","n"], syllables: ["e","vap","o","ra","tion"], mouth: "The opening vowel is followed by lip-and-teeth /v/. Five dots show the model." },
  photosynthesis: { word: "photosynthesis", segments: ["f","oʊ","t","oʊ","s","ɪ","n","θ","ə","s","ɪ","s"], syllables: ["pho","to","syn","the","sis"], mouth: "Written ph represents /f/ here; five dots show the modeled syllables." },
};
export interface SoundState {
  situation: string; wordIds: string[]; targetSound: string; position: "start" | "middle" | "end";
  goal: { mode: "sound" | "syllables" | "word"; syllables: number; word: string }; selectedWord: string | null;
}
export function soundPositions(id: string, sound: string): number[] { return ECHO_REVIEWED_WORDS[id]!.segments.flatMap((s,i) => s === sound ? [i] : []); }
export function soundDifference(a:string,b:string):number[] {const first=ECHO_REVIEWED_WORDS[a]!.segments,second=ECHO_REVIEWED_WORDS[b]!.segments;return Array.from({length:Math.max(first.length,second.length)},(_,i)=>i).filter(i=>first[i]!==second[i]);}
export function soundMessage(s: SoundState): string { return s.selectedWord ? ECHO_REVIEWED_WORDS[s.selectedWord]!.word : ""; }
function same(a: object, b: object, omitted: string) { const strip = (s: object) => JSON.stringify(Object.fromEntries(Object.entries(s).filter(([k]) => k !== omitted))); return strip(a) === strip(b); }
export function soundFits(task: SoundState, response: SoundState): boolean {
  if (!same(task,response,"selectedWord") || !response.selectedWord) return false;
  const word = ECHO_REVIEWED_WORDS[response.selectedWord]!;
  if (task.goal.mode === "word") return response.selectedWord === task.goal.word;
  if (task.goal.mode === "syllables") return word.syllables.length === task.goal.syllables;
  return soundPositions(response.selectedWord,task.targetSound).some(i => task.position === "start" ? i === 0 : task.position === "end" ? i === word.segments.length-1 : i > 0 && i < word.segments.length-1);
}
export interface ContourState {
  situation: string; fictional: true; phraseWords: string[]; meanings: { stressIndex: number; text: string }[];
  supports: { id: string; text: string; need: string }[];
  plans: { id: string; stressIndex: number; pauses: number[]; ending: "rise" | "fall"; support: string | null }[];
  goal: { mode: "stress" | "pause" | "support"; stressIndex: number; pauses: number[]; need: string }; selectedPlan: string | null;
}
export function contourPlan(s: ContourState) { return s.plans.find(p => p.id === s.selectedPlan); }
export function contourGroups(s: ContourState): string[] { const p = contourPlan(s); if (!p) return []; const groups: string[] = []; let start = 0; for (const end of [...p.pauses,s.phraseWords.length]) { groups.push(s.phraseWords.slice(start,end).join(" ")); start=end; } return groups; }
export function contourMessage(s: ContourState): string { const p = contourPlan(s); if (!p) return ""; return s.goal.mode === "support" ? s.supports.find(c => c.id === p.support)!.text : s.goal.mode === "pause" ? contourGroups(s).join(" / ") : s.meanings.find(m => m.stressIndex === p.stressIndex)!.text; }
export function contourFits(task: ContourState, response: ContourState): boolean {
  if (!same(task,response,"selectedPlan")) return false;
  const p = contourPlan(response); if (!p) return false;
  return task.goal.mode === "support" ? response.supports.find(c => c.id === p.support)?.need === task.goal.need : task.goal.mode === "stress" ? p.stressIndex === task.goal.stressIndex : JSON.stringify(p.pauses) === JSON.stringify(task.goal.pauses);
}
export interface ComposerState {
  situation: string; recipient: string; purpose: string; simulation: true; privacy: "fictional_only"; delivery: "preview_only";
  requiredSlots: string[]; parts: { id: string; text: string; slot: string; private: boolean }[]; selectedParts: string[];
}
export function composerPreview(s: ComposerState): string { return s.selectedParts.map(id => s.parts.find(p => p.id === id)!.text).join(" ") || "Empty practice draft"; }
export function composerMissing(s: ComposerState): string[] { return s.requiredSlots.filter(slot => !s.selectedParts.some(id => s.parts.find(p => p.id === id)!.slot === slot)); }
export function composerPrivate(s: ComposerState): string[] { return s.selectedParts.filter(id => {const p=s.parts.find(p=>p.id===id)!;return p.private || /\[private\]/i.test(p.text);}); }
export function composerFits(task: ComposerState, response: ComposerState): boolean { return same(task,response,"selectedParts") && composerMissing(response).length === 0 && composerPrivate(response).length === 0; }
