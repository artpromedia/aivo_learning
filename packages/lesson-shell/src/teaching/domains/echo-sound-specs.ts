import { ECHO_REVIEWED_WORDS, type SoundState } from "./echo-awareness-engine.js";
import type { EchoLanguageSpec, LanguageExample } from "./echo-language-specs.js";
type Pair = [string,string,string?,("start"|"middle"|"end")?];
function example(construct:string,mode:"sound"|"syllables"|"word",[target,foil,focus,position="start"]:Pair):LanguageExample {
  const word=ECHO_REVIEWED_WORDS[target]!; const other=ECHO_REVIEWED_WORDS[foil]!;
  const instruction=mode==="sound" ? `Find /${word.segments[0]}/ at the start.` : mode==="syllables" ? `Compare ${other.word} and ${word.word}. Find ${word.syllables.length} syllable dots.` : `A fictional listener missed “${word.word}”. Find that written word.`;
  const state:SoundState={situation:`${construct}. ${instruction} Text is enough; speaking and hearing are optional.`,wordIds:[foil,target],targetSound:focus??word.segments[0]!,position,goal:{mode,syllables:word.syllables.length,word:target},selectedWord:null};
  const why=mode==="sound" ? `The reviewed model for ${word.word} starts with /${word.segments[0]}/; ${other.word} starts with /${other.segments[0]}/. Letters and sounds are not always the same.` : mode==="syllables" ? `${word.word} has ${word.syllables.length} model chunks: ${word.syllables.join(" · ")}. ${other.word} has ${other.syllables.length}. These are word beats, not letters or a judgment of your speech.` : `The intended written word is ${word.word}, not ${other.word}. Showing or spelling it can repair the missing information; speech production is not being judged.`;
  return {state,target:{...state,selectedWord:target},distractor:{...state,selectedWord:foil},misconception:mode==="sound"?"ignore_sound_model":mode==="syllables"?"ignore_syllable_count":"different_word_same_message",why,hint:mode==="syllables"?"Count the visible dots, one for each reviewed syllable. You do not need to clap or speak.":"Use the written models and descriptions. A different accent or dialect is not an error.",contrast:why};
}
function w(construct:string,mode:"sound"|"syllables"|"word",pairs:[Pair,Pair,Pair]):EchoLanguageSpec {return {kind:"sound_contrast",construct,demo:example(construct,mode,pairs[0]),guided:example(construct,mode,pairs[1]),fresh:example(construct,mode,pairs[2])};}
export const ECHO_SOUND_SPECS:Readonly<Record<string,EchoLanguageSpec>>={
  "aivo.speech.k.produce-k-g-f":w("Compare first-sound models","sound",[["cat","top"],["goat","ball"],["fish","sun"]]),
  "aivo.speech.k.sort-beginning-sounds":w("Sort by a visible starting-sound model","sound",[["moon","pig"],["sun","goat"],["ball","fish"]]),
  "aivo.speech.k.keep-both-syllables":w("Give each reviewed word beat a dot","syllables",[["lion","sun"],["rabbit","ship"],["banana","goat"]]),
  "aivo.speech.1.produce-s-z-l":w("Compare airflow and tongue-tip models","sound",[["sun","moon"],["zoo","ball"],["lion","pig"]]),
  "aivo.speech.1.produce-sh-ch-j":w("Compare continuous and stop-release models","sound",[["ship","chip"],["chair","top"],["jam","goat"]]),
  "aivo.speech.1.say-blends-whole":w("Inspect the two opening segments","word",[["stop","top"],["frog","goat"],["plane","pig"]]),
  "aivo.speech.2.produce-r-words":w("Explore reviewed models containing r","word",[["rabbit","lion","r"],["frog","fish","r","middle"],["refrigerator","vocabulary","r"]]),
  "aivo.speech.2.produce-th-words":w("Notice th in reviewed word models","word",[["thumb","top","θ"],["photosynthesis","evaporation","θ","middle"],["bath","banana","θ","end"]]),
  "aivo.speech.2.targets-in-sentences":w("Clarify a word in a fictional sentence","word",[["ship","chair"],["rabbit","lion"],["goat","cat"]]),
  "aivo.speech.3.multisyllable-words":w("Organize the beats of a longer word","syllables",[["banana","lion"],["butterfly","ship"],["dinosaur","goat"]]),
  "aivo.speech.3.sounds-in-reading":w("Locate a model sound in a reading word","sound",[["fish","ship"],["sun","zoo"],["cat","top"]]),
  "aivo.speech.3.tally-own-accuracy":w("Compare supplied models without rating speech","syllables",[["lion","moon"],["banana","cat"],["information","rabbit"]]),
  "aivo.speech.4.fix-own-errors":w("Choose text to repair a missed word","word",[["chair","ship"],["goat","cat"],["rabbit","lion"]]),
  "aivo.speech.4.targets-in-retell":w("Choose a written word for a story repair","word",[["ship","cat"],["rabbit","lion"],["dinosaur","butterfly"]]),
  "aivo.speech.5.academic-word-clarity":w("Mark syllables in course vocabulary","syllables",[["habitat","lion"],["volcano","cat"],["telescope","moon"]]),
  "aivo.speech.5.targets-in-conversation":w("Show the word a fictional partner missed","word",[["fish","ship"],["chair","cat"],["computer","telescope"]]),
  "aivo.speech.6.clear-group-presenting":w("Prepare a key term for a group display","syllables",[["information","lion"],["photosynthesis","volcano"],["evaporation","rabbit"]]),
  "aivo.speech.6.review-own-recording":w("Repair a caption from a supplied sample","word",[["goat","cat"],["telescope","computer"],["habitat","volcano"]]),
  "aivo.speech.7.all-day-carryover":w("Compare a cue in fictional daily check-ins","word",[["sun","moon"],["computer","telescope"],["rabbit","lion"]]),
  "aivo.speech.7.formal-precision":w("Make an announcement term visible","word",[["information","computer"],["volcano","habitat"],["telescope","dinosaur"]]),
  "aivo.speech.8.rate-own-intelligibility":w("Identify a detail a fictional listener missed","word",[["lion","rabbit"],["ship","chair"],["photosynthesis","evaporation"]]),
  "aivo.speech.8.repair-for-strangers":w("Offer text to a new fictional listener","word",[["cat","goat"],["computer","telescope"],["volcano","habitat"]]),
  "aivo.speech.9.intelligible-presentation":w("Check a displayed presentation keyword","word",[["habitat","volcano"],["evaporation","photosynthesis"],["information","vocabulary"]]),
  "aivo.speech.9.pace-technical-terms":w("Show technical-word chunks without a timer","syllables",[["information","rabbit"],["photosynthesis","habitat"],["evaporation","computer"]]),
  "aivo.speech.10.clear-in-discussion":w("Make a discussion keyword available in text","word",[["vocabulary","information"],["habitat","dinosaur"],["telescope","computer"]]),
  "aivo.speech.10.personal-drill-list":w("Explore a fictional optional word-practice list","sound",[["rabbit","lion"],["ship","sun"],["thumb","top"]]),
  "aivo.speech.11.interview-clarity":w("Clarify a practice interview keyword","word",[["computer","telescope"],["information","vocabulary"],["habitat","volcano"]]),
  "asha.early.artic.initial":w("Match a reviewed first-sound example","sound",[["pig","ball"],["top","cat"],["moon","sun"]]),
  "asha.school.art.connected":w("Plan a written repair in connected discourse","word",[["dinosaur","habitat"],["computer","telescope"],["information","evaporation"]]),
  "asha.school.art.multi":w("Explore long-word syllable models","syllables",[["refrigerator","banana"],["vocabulary","rabbit"],["photosynthesis","lion"]]),
  "asha.speech.1.blends":w("Compare a blend with a shorter opening","word",[["stop","top"],["frog","fish"],["plane","pig"]]),
  "asha.speech.1.phonological-awareness":w("Count model syllables using visible dots","syllables",[["rabbit","moon"],["banana","ship"],["butterfly","lion"]]),
  "asha.speech.2.syllables":w("Show every chunk in a reviewed longer word","syllables",[["butterfly","rabbit"],["refrigerator","banana"],["information","computer"]]),
  "asha.speech.k.phonological-awareness":w("Match the first sound using text models","sound",[["cat","sun"],["fish","moon"],["ball","pig"]]),
};
