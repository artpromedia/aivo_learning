export interface SageWord {
  word: string;
  phonemes: string[];
  graphemes: string[];
  syllables: string[];
  onset: string;
  rime: string;
  pattern: string;
}

function word(word: string, sounds: string, tiles: string, pattern = "cvc", syllables = word, onset = sounds.split(" ")[0]!, rime = sounds.split(" ").slice(1).join("")): SageWord {
  return { word, phonemes: sounds.split(" "), graphemes: tiles.split(" "), syllables: syllables.split("|"), onset, rime, pattern };
}

export const SAGE_WORDS: readonly SageWord[] = [
  word("map", "m æ p", "m a p"), word("sun", "s ʌ n", "s u n"), word("fish", "f ɪ ʃ", "f i sh", "digraph"),
  word("cat", "k æ t", "c a t"), word("dog", "d ɒ ɡ", "d o g"), word("hen", "h ɛ n", "h e n"),
  word("ship", "ʃ ɪ p", "sh i p", "digraph"), word("shop", "ʃ ɒ p", "sh o p", "digraph"),
  word("chin", "tʃ ɪ n", "ch i n", "digraph"), word("thin", "θ ɪ n", "th i n", "digraph"),
  word("stop", "s t ɒ p", "s t o p", "blend_cluster"), word("frog", "f r ɒ ɡ", "f r o g", "blend_cluster"),
  word("clap", "k l æ p", "c l a p", "blend_cluster"), word("drum", "d r ʌ m", "d r u m", "blend_cluster"),
  word("cake", "k eɪ k", "c a_e k", "silent_e"), word("bike", "b aɪ k", "b i_e k", "silent_e"),
  word("rope", "r əʊ p", "r o_e p", "silent_e"), word("kite", "k aɪ t", "k i_e t", "silent_e"),
  word("rain", "r eɪ n", "r ai n", "vowel_team"), word("boat", "b əʊ t", "b oa t", "vowel_team"),
  word("seed", "s iː d", "s ee d", "vowel_team"), word("feet", "f iː t", "f ee t", "vowel_team"),
  word("car", "k ɑːr", "c ar", "r_controlled"), word("fern", "f ɜːr n", "f er n", "r_controlled"),
  word("bird", "b ɜːr d", "b ir d", "r_controlled"), word("fork", "f ɔːr k", "f or k", "r_controlled"),
  word("rabbit", "r æ b ɪ t", "r a bb i t", "syllables", "rab|bit"),
  word("sunset", "s ʌ n s ɛ t", "s u n s e t", "syllables", "sun|set"),
  word("picnic", "p ɪ k n ɪ k", "p i c n i c", "syllables", "pic|nic"),
  word("napkin", "n æ p k ɪ n", "n a p k i n", "syllables", "nap|kin"),
  word("bat", "b æ t", "b a t"), word("hat", "h æ t", "h a t"), word("mat", "m æ t", "m a t"),
  word("cats", "k æ t s", "c a t s", "plural"), word("dogs", "d ɒ ɡ z", "d o g s", "plural"),
  word("hens", "h ɛ n z", "h e n s", "plural"), word("maps", "m æ p s", "m a p s", "plural"),
  word("pig", "p ɪ ɡ", "p i g"),
  word("transport", "t r æ n s p ɔːr t", "t r a n s p or t", "academic", "trans|port"),
  word("import", "ɪ m p ɔːr t", "i m p or t", "academic", "im|port"),
  word("report", "r ɪ p ɔːr t", "r e p or t", "academic", "re|port"),
  word("support", "s ə p ɔːr t", "s u pp or t", "academic", "sup|port"),
  word("log", "l ɒ ɡ", "l o g"), word("pen", "p ɛ n", "p e n"), word("bun", "b ʌ n", "b u n"),
];

export interface SageMorphemeWord { word: string; parts: string[]; meanings: string[]; meaning: string; mode: string }
export const SAGE_MORPHEMES: readonly SageMorphemeWord[] = [
  { word: "unfair", parts: ["un", "fair"], meanings: ["not", "treating people equally"], meaning: "not fair", mode: "prefix" },
  { word: "reread", parts: ["re", "read"], meanings: ["again", "make meaning from written words"], meaning: "read again", mode: "prefix" },
  { word: "unpack", parts: ["un", "pack"], meanings: ["reverse", "put things into a container"], meaning: "take things out of a package", mode: "prefix" },
  { word: "replay", parts: ["re", "play"], meanings: ["again", "take part in a game or activity"], meaning: "play again", mode: "prefix" },
  { word: "helpful", parts: ["help", "ful"], meanings: ["give someone support" , "full of"], meaning: "giving help", mode: "suffix" },
  { word: "careless", parts: ["care", "less"], meanings: ["thoughtful attention", "without"], meaning: "without care", mode: "suffix" },
  { word: "hopeful", parts: ["hope", "ful"], meanings: ["wanting a good thing to happen", "full of"], meaning: "full of hope", mode: "suffix" },
  { word: "fearless", parts: ["fear", "less"], meanings: ["feeling afraid", "without"], meaning: "without fear", mode: "suffix" },
  { word: "transport", parts: ["trans", "port"], meanings: ["across", "carry"], meaning: "carry from one place to another", mode: "root_family" },
  { word: "portable", parts: ["port", "able"], meanings: ["carry", "able to be"], meaning: "able to be carried", mode: "root_family" },
  { word: "import", parts: ["im", "port"], meanings: ["in", "carry"], meaning: "bring into a place", mode: "root_family" },
  { word: "export", parts: ["ex", "port"], meanings: ["out", "carry"], meaning: "send out of a place", mode: "root_family" },
  { word: "raincoat", parts: ["rain", "coat"], meanings: ["water falling from clouds", "an outer piece of clothing"], meaning: "a coat that keeps rain off", mode: "compound" },
  { word: "sunflower", parts: ["sun", "flower"], meanings: ["the star that lights our day", "the blooming part of a plant"], meaning: "a tall plant with large yellow flower heads", mode: "compound" },
  { word: "snowball", parts: ["snow", "ball"], meanings: ["soft frozen flakes", "a round object"], meaning: "a ball made of snow", mode: "compound" },
  { word: "toothbrush", parts: ["tooth", "brush"], meanings: ["a hard part in the mouth used for biting", "a tool with bristles"], meaning: "a brush used to clean teeth", mode: "compound" },
];

export const SAGE_PRINT_TEXTS = ["A cat can nap.", "The dog can run.", "A hen can sit.", "The pig can dig."] as const;

export const SAGE_DECODABLE_SENTENCES = [
  { text: "A cat can nap.", target: "cat", title: "A Cat Can Nap", author: "Sage Studio" },
  { text: "The dog can run.", target: "dog", title: "The Dog Can Run", author: "Sage Studio" },
  { text: "A hen can sit.", target: "hen", title: "A Hen Can Sit", author: "Sage Studio" },
  { text: "The pig can dig.", target: "pig", title: "The Pig Can Dig", author: "Sage Studio" },
] as const;
