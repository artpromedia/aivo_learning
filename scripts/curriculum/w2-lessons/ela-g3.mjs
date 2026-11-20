/**
 * Wave 2 Grade 3 Reading & Language Arts skill lessons (`ela-g3`).
 *
 * Covers all 36 Grade 3 reading and language skills across vocabulary, phonics &
 * word recognition, fluency, informational text, and literature. Every lesson follows
 * the full 7-phase instructional arc with age-respectful Grade 3 texts, concrete
 * academic models, bespoke stimuli, self-paced guidance, and observable rubrics.
 */

export const lessons = {
  // =========================================================================
  // VOCABULARY (10 skills)
  // =========================================================================

  "ccss.ela.3.l.4": {
    materials: "four-step word-strategy bookmark (Context, Affixes, Roots, Reference), highlighter strips, and a student glossary",
    stimulus:
      "Restoring the Roman Mosaic\nAt the history museum, specialists carefully restored a fragile mosaic tile floor from an ancient courtyard. First, they brushed away dust from uncoated clay squares that had lost their protective glaze. Then they checked a color chart to match each stone's shade before setting loose pieces back into warm plaster.",
    teach:
      "Strong third-grade readers do not rely on just one trick when an unfamiliar or multiple-meaning word shows up; they switch smoothly among four word strategies. Start by reading the surrounding sentence for context clues, like seeing that 'fragile' describes ancient tiles handled carefully. If context leaves you unsure, check for prefixes, suffixes, or familiar root words—such as splitting 'uncoated' into 'un-' plus 'coated.' When two meanings still seem possible, open a glossary or dictionary to confirm the exact sense that fits the passage.",
    guided: {
      prompt: "You want to figure out what 'uncoated' means in 'Restoring the Roman Mosaic'. Which strategy sequence works best?",
      choices: [
        "Split off the prefix 'un-' from 'coated' and check the clue 'lost their protective glaze'",
        "Skip the word and count how many letters appear in the next sentence",
        "Look only at the first letter 'u' and pick any familiar word that starts with 'u'",
      ],
      correct: 0,
      hint: "Look at the word parts inside 'uncoated' and verify your idea with the words right after it.",
    },
    practice: {
      prompt: "In 'Restoring the Roman Mosaic', the text says specialists 'restored a fragile mosaic tile floor.' If sentence clues alone only tell you 'restored' is something careful workers do, what should you try next?",
      choices: [
        "Replace 'restored' with the word 'painted' without checking the passage",
        "Break apart the prefix 're-' and check a dictionary entry to confirm it means repaired to an earlier state",
        "Assume 'restored' means bought at a corner store because it has 'store' inside it",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each Grade 3 word puzzle to the strategy that unlocks it most effectively.",
      pairs: [
        ["'uncoated' (has prefix un- + base coat)", "Affix analysis"],
        ["'fragile' (handled carefully; ancient tiles)", "Sentence context clues"],
        ["'companion' (related to known word company)", "Root-word family"],
        ["'pitch' (could mean musical tone, throw, or pine resin)", "Glossary or dictionary check"],
      ],
    },
    check: {
      prompt: "A science article states, 'Copper wires conduct electricity smoothly across the circuit.' Context tells you 'conduct' is an action wires perform with electricity, yet you remember 'conduct' also means leading an orchestra. What is your next step?",
      choices: [
        "Decide the wire must be waving a baton in front of musicians",
        "Stop reading the article because the word has more than one meaning",
        "Check a science glossary or dictionary to pick the sense about carrying energy through a material",
      ],
      correct: 2,
    },
    reteach:
      "Place your four-step word-strategy bookmark beside the passage and test strategies in order like keys on a keyring. Key 1 is Context: read the whole sentence before and after the word. Key 2 is Affixes: peel off prefixes like 'un-' or 're-' and suffixes like '-less' or '-able.' Key 3 is Roots: spot a known family word hiding inside. Key 4 is Reference: open the glossary when multiple meanings compete, and always reread the sentence to verify your choice makes complete sense.",
    transfer: {
      setting: "Aquarium exhibit placard",
      prompt: "At an aquarium, a sign reads: 'Moon jellies have translucent bells, so visitors can see right through their pale bodies.' You do not recognize 'translucent' right away. Which strategy sequence settles its meaning accurately?",
      choices: [
        "Use the clue 'see right through their pale bodies' first, then confirm the exact shade of meaning in the exhibit glossary",
        "Ignore the second half of the sentence and guess it means noisy and heavy",
        "Sound out only the first syllable 'trans' and move on to the next tank",
      ],
      correct: 0,
    },
    show: {
      prompt: "While reading a craft guide, Mia meets the sentence: 'Score the cardboard lightly with a butter knife before folding.' Context shows it is a step before folding, not a sports point. Which explanation best shows flexible word-strategy use?",
      choices: [
        "Mia kept the sports meaning because she already knew that definition well",
        "Mia ruled out the sports meaning using sentence context, then checked a dictionary to confirm 'score' means pressing a shallow crease line",
        "Mia looked for a prefix on 'score' and decided the sentence must have a printing error",
      ],
      correct: 1,
      rubric: {
        what: "moving flexibly among context, affixes, roots, and references to settle word meanings",
        notYet: "Sticks to a single guess or an unrelated familiar meaning without testing a second word strategy.",
        partly: "Uses one helpful clue such as context or a prefix and needs a prompt to verify when multiple meanings remain.",
        yes: "Selects and sequences context, word parts, and reference tools smoothly to settle unknown and multiple-meaning words.",
      },
    },
  },

  "ccss.ela.3.l.4a": {
    materials: "context-clue anchor strip (Definition, Synonym, Contrast, Example), transparent highlighting tape, and Grade 3 text cards",
    stimulus:
      "The Keeper of Point Reyes Light\nDuring a fierce November gale, howling gusts bent the coastal cypress trees almost sideways. Far below the cliff, a small wooden vessel rode the high swells while its captain watched for our steady lamp. Even when the strong ocean current pulled southward, the lantern's bright beam guided boats past the hidden rocks.",
    teach:
      "Sentence-level context clues are hints authors weave right around an unfamiliar or multiple-meaning word. Watch for four clue types: an action or description clue, a contrast clue, an example clue, or a restatement right next door. In 'The Keeper of Point Reyes Light', we know 'gale' means a very strong wind because 'howling gusts bent the coastal cypress trees.' Context also locks down multiple-meaning words like 'current', showing whether the sentence talks about moving water or something happening today.",
    guided: {
      prompt: "In 'The Keeper of Point Reyes Light', what does the word 'gale' mean, and which clue in the sentence proves it?",
      choices: [
        "A warm sunny afternoon—shown by the word 'coastal'",
        "A powerful windstorm—shown by 'howling gusts bent the coastal cypress trees almost sideways'",
        "A quiet foggy morning—shown by the word 'November'",
      ],
      correct: 1,
      hint: "Read the second half of the first sentence to see what the gale is physically doing to the trees.",
    },
    practice: {
      prompt: "The word 'vessel' can mean either a hollow container like a pitcher or a boat. In 'The Keeper of Point Reyes Light', which meaning fits and what clue decides it?",
      choices: [
        "A clay water pitcher—because it mentions a lamp",
        "A tall cypress tree—because it mentions a cliff",
        "A boat or ship—because it 'rode the high swells' and had a 'captain'",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each underlined target word's sentence context to the meaning the surrounding clues establish.",
      pairs: [
        ["'The sturdy bridge stayed firm even under heavy trucks.'", "Strong and solidly built"],
        ["'Unlike his boisterous puppy, the older dog napped quietly.'", "Loud and full of lively energy"],
        ["'We packed a spare battery in case the flashlight dimmed.'", "Extra one kept ready for backup"],
        ["'The hikers paused at the summit, the very highest peak.'", "Top point of a mountain"],
      ],
    },
    check: {
      prompt: "Read this sentence from the passage again: 'Even when the strong ocean current pulled southward, the lantern's bright beam guided boats past the hidden rocks.' Which meaning of 'current' fits here?",
      choices: [
        "A steady flowing stream of water moving in one direction",
        "Happening right now in the present time",
        "A small dried berry baked inside sweet scones",
      ],
      correct: 0,
    },
    reteach:
      "Lay a strip of highlighting tape over the unknown word so it disappears for a moment. Read the rest of the sentence aloud with a blank in its place: 'a small wooden ___ rode the high swells while its captain watched.' Ask yourself, 'What kind of object has a captain and rides ocean swells?' Your brain immediately fills in 'boat' or 'ship.' Lifting the tape reveals 'vessel'—and proves the surrounding clues carried the exact meaning all along.",
    transfer: {
      setting: "Bicycle shop bulletin",
      prompt: "A bike-shop poster states: 'Always check your brake pads before riding down a steep incline; worn pads cannot grip the wheel rim.' What does 'incline' mean based on the sentence?",
      choices: [
        "A flat indoor storage rack for hanging helmets",
        "A sloped hill or slanted stretch of road",
        "A shiny metal bell mounted on the handlebars",
      ],
      correct: 1,
    },
    show: {
      prompt: "Read the sentence: 'After heavy rain, muddy water spilled over the river's grassy bank.' Which choice gives the right meaning of 'bank' AND the deciding clue?",
      choices: [
        "A place to deposit money—decided by the word 'after'",
        "A row of elevator buttons—decided by the word 'heavy'",
        "The sloping land beside a river—decided by 'muddy water' and 'grassy'",
      ],
      correct: 2,
      rubric: {
        what: "using sentence context to determine unfamiliar and multiple-meaning word definitions",
        notYet: "Chooses an everyday definition that clashes with the sentence without citing a clue word.",
        partly: "Selects a plausible meaning for the target word and needs a reminder to point to the deciding context clue.",
        yes: "Determines the exact sentence-level meaning and names the specific words in the sentence that prove it.",
      },
    },
  },

  "ccss.ela.3.l.4b": {
    materials: "color-coded prefix cards (dis-, pre-, re-, un-, mis-), suffix cards (-able, -less, -ful, -ness), and base-word tiles",
    teach:
      "When a known prefix or suffix attaches to a base word you already know, you can predict the new word's exact meaning like solving a puzzle equation. Prefixes sit at the front: 'dis-' flips a meaning to the opposite ('agreeable' becomes 'disagreeable'), and 'pre-' means before ('heat' becomes 'preheat'). Suffixes sit at the end: '-able' means able to be ('washable' means able to be washed), and '-less' means without ('careless' means without care). Tracking how each affix shifts the base word lets you read and define complex Grade 3 words with confidence.",
    guided: {
      prompt: "You know 'agreeable' means pleasant or easy to agree with. Adding the prefix 'dis-' forms 'disagreeable'. What does 'disagreeable' mean?",
      choices: [
        "Agreement written down two separate times",
        "Agreeing ahead of schedule before anyone asks",
        "Unpleasant or not easy to get along with",
      ],
      correct: 2,
      hint: "Think about how the prefix 'dis-' reverses the meaning of the word it joins.",
    },
    practice: {
      prompt: "Devon made a careless mistake on his map when he forgot to label the river. How does the suffix '-less' transform the base word 'care'?",
      choices: [
        "It changes 'care' to mean acting without careful attention",
        "It changes 'care' to mean showing extra care twice",
        "It changes 'care' into a person who draws neat maps",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each affixed word to the predicted meaning built from its base word and affix.",
      pairs: [
        ["preheat", "Warm up before cooking starts"],
        ["washable", "Able to be cleaned with soap and water"],
        ["fearless", "Without fear even in a tough moment"],
        ["misplace", "Put something in the wrong spot by accident"],
      ],
    },
    check: {
      prompt: "A lunchbox label advertises 'reusable silicone bags.' How do the prefix 're-' and the suffix '-able' work together on the base word 'use'?",
      choices: [
        "They mean the bags must be thrown away without using them",
        "They mean the bags are able to be used again and again",
        "They mean the bags were made before anyone used plastic",
      ],
      correct: 1,
    },
    reteach:
      "Build the word right on your desk with three color-coded tiles: blue for prefixes, white for the base word, and green for suffixes. Place the white tile 'break' down first and say its meaning aloud. Snap the green tile '-able' onto the right end: 'breakable' means able to break. Now snap the blue tile 'un-' onto the front: 'unbreakable' flips it to NOT able to break. Reading from the white base outward makes every affix change crystal clear.",
    transfer: {
      setting: "School cooking club",
      prompt: "The recipe card instructs: 'Use unsalted butter and premeasure the oats before mixing.' What does 'premeasure' ask the cooking team to do?",
      choices: [
        "Skip measuring and pour the entire box into the bowl",
        "Measure the oats again after the cookies finish baking",
        "Measure out the oats ahead of time before starting to mix",
      ],
      correct: 2,
    },
    show: {
      prompt: "Look at the pair 'spot' and 'spotless' in the sentence: 'After scrubbing the science tables, the lab looked spotless.' What does the suffix '-less' tell you about the tables?",
      choices: [
        "They are completely free of spots or dirt",
        "They are covered in shiny round polka dots",
        "They are able to hold fewer science notebooks",
      ],
      correct: 0,
      rubric: {
        what: "predicting and explaining how prefixes and suffixes transform a known base word's meaning",
        notYet: "Defines only the base word or guesses from unrelated words without accounting for the affix.",
        partly: "Identifies the prefix or suffix correctly and needs one cue to explain how it changes the base word.",
        yes: "Accurately predicts the new word's meaning and explains how the prefix or suffix transformed the base word.",
      },
    },
  },

  "ccss.ela.3.l.4c": {
    materials: "root-family tree mats, letter-tile sets, and colored highlighters for tracing shared root chunks",
    teach:
      "Words in the same root family do not always look or sound identical—sometimes a few letters shift when endings change! Even so, a familiar root word can unlock a less obvious cousin. Think of 'company' and 'companion': both grow from the same root idea of sharing time together, so a companion is someone who keeps you company on a journey. Spotting the hidden root inside pairs like 'medicine/medical', 'sign/signature', and 'heal/health' helps you figure out dozens of richer Grade 3 words.",
    guided: {
      prompt: "You know the word 'company' means people spending time together. In the sentence 'Grandma brought her loyal dog as her hiking companion,' what does 'companion' mean?",
      choices: [
        "A partner or friend who travels alongside you",
        "A heavy backpack filled with water bottles",
        "A trail sign pointing toward the steep summit",
      ],
      correct: 0,
      hint: "Keep the shared idea of being together from 'company' and apply it to the hiking dog.",
    },
    practice: {
      prompt: "The museum displayed an early 'medical' kit beside glass bottles of herbal 'medicine'. How does the known word 'medicine' unlock 'medical'?",
      choices: [
        "It shows the kit was made only for measuring wooden boards",
        "It shows the kit relates to treating illness and caring for health",
        "It shows the kit belonged to a traveling brass band",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each less obvious family member to the known root word and core meaning threaded through both.",
      pairs: [
        ["signature", "Root: sign (a personal mark or name written down)"],
        ["healthful", "Root: heal (supporting a strong, well body)"],
        ["musician", "Root: music (person who performs or writes music)"],
        ["national", "Root: nation (belonging to a whole country)"],
      ],
    },
    check: {
      prompt: "Look at the word family 'divide', 'divided', and 'division'. Even though the ending spelling changes, what single core meaning threads through all three words?",
      choices: [
        "Building a tall brick wall around a garden",
        "Collecting stamps inside a leather album",
        "Splitting a whole amount into separate parts or groups",
      ],
      correct: 2,
    },
    reteach:
      "Write two family words stacked right on top of each other—'company' over 'companion', or 'sign' over 'signature'—and highlight the matching letters at the front in yellow. Say both words aloud slowly to notice how the vowel or ending sound shifts even though the root meaning stays steady. When you see 'companion', let the yellow chunk 'compan-' remind you of 'company', and thread that shared meaning right into your sentence.",
    transfer: {
      setting: "Town park dedication plaque",
      prompt: "A bronze sign beside a newly planted oak reads: 'This memorial garden honors longtime librarian Mr. Okafor.' Using the related word 'memory', what is a 'memorial' garden?",
      choices: [
        "A special place created to help people remember and honor someone",
        "A private greenhouse where only tall pine trees grow",
        "A storage shed used for sorting overdue paperbacks",
      ],
      correct: 0,
    },
    show: {
      prompt: "Look at the group of words: 'sign', 'signal', and 'signature'. Which statement accurately explains the root-family thread connecting all three?",
      choices: [
        "All three describe loud thunder during an afternoon storm",
        "All three share the root idea of a mark or cue that communicates information",
        "All three describe singing a quiet chorus at assembly",
      ],
      correct: 1,
      rubric: {
        what: "using a known root word to infer a shifted relative's meaning and explaining the family thread",
        notYet: "Treats the longer word as unrelated to the known root or guesses from ending sounds alone.",
        partly: "Matches two family members together and needs brief prompting to state the shared meaning thread.",
        yes: "Uses the familiar root to unlock the less obvious relative and clearly explains the shared meaning across the family.",
      },
    },
  },

  "ccss.ela.3.l.4d": {
    materials: "beginning print dictionary, digital glossary tablet cards, and numbered sense-matching bookmarks",
    stimulus:
      "Beginning Dictionary Excerpt\nharbor (HAR-ber)\n1. noun: a sheltered area of deep water along a coast where boats can anchor safely.\n2. verb: to give shelter to, or to hold a thought or feeling in one's mind.\n\npitch (pich)\n1. noun: how high or low a musical sound is.\n2. verb: to throw a ball smoothly toward a batter.\n3. verb: to put up and fasten a tent for camping.\n4. noun: dark, sticky tree resin used to seal wood.",
    teach:
      "Context clues often give you a rough idea of a word, yet a glossary or beginning dictionary pins down its exact meaning—especially when one spelling holds several different senses. Look at the dictionary entry for 'pitch': it lists four numbered definitions along with each word's part of speech (noun or verb). To pick the right sense, test each numbered definition inside the original sentence and check whether both the meaning and the part of speech match. Rejecting senses that clash ensures precision.",
    guided: {
      prompt: "Read the sentence: 'Before sunset, the scout troop worked together to pitch two canvas tents on level ground.' Which dictionary sense of 'pitch' fits here?",
      choices: [
        "Sense 1: how high or low a musical sound is",
        "Sense 3: to put up and fasten a tent for camping",
        "Sense 4: dark, sticky tree resin used to seal wood",
      ],
      correct: 1,
      hint: "Notice that 'pitch' is an action done to 'canvas tents', so look for the verb definition about camping.",
    },
    practice: {
      prompt: "A coastal weather report says: 'Fishing boats returned to the calm harbor ahead of the squall.' Which dictionary sense of 'harbor' matches, and why does the other sense not fit?",
      choices: [
        "Sense 2 fits because boats are holding a secret feeling in their minds",
        "Both senses fit equally well because 'harbor' is always a verb in weather reports",
        "Sense 1 fits because 'the calm harbor' names a sheltered place for boats, whereas Sense 2 is an action verb",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each sentence using 'pitch' or 'harbor' to the exact numbered sense from the dictionary excerpt.",
      pairs: [
        ["'The choir listened to the flute to match the opening pitch.'", "pitch — Sense 1 (musical highness or lowness)"],
        ["'Elena practiced how to pitch a softball over home plate.'", "pitch — Sense 2 (throw a ball toward a batter)"],
        ["'Shipbuilders brushed warm pine pitch along the wooden seams.'", "pitch — Sense 4 (sticky tree resin)"],
        ["'Even after the disagreement, Tomas did not harbor anger.'", "harbor — Sense 2 (hold a feeling in mind)"],
      ],
    },
    check: {
      prompt: "Read the sentence: 'Boatwrights heated dark pine pitch to keep seawater out of the hull.' Why does Sense 1 of 'pitch' NOT fit this sentence?",
      choices: [
        "Sense 1 describes musical sound height, which cannot be heated or brushed onto a wooden boat hull",
        "Sense 1 is a plural noun and this sentence uses a singular verb",
        "Sense 1 only appears in poetry books and never in science or history passages",
      ],
      correct: 0,
    },
    reteach:
      "Use the Swap-and-Check test whenever a dictionary gives you numbered senses. Read the sentence aloud, stop at the target word, and substitute Definition 1 word for word. If 'the scout troop worked to musical sound two canvas tents' sounds nonsensical, cross out Sense 1 on your bookmark and test Sense 2, then Sense 3. The definition that makes the sentence sound completely accurate—and matches noun versus verb—is your winner.",
    transfer: {
      setting: "Digital science glossary lookup",
      prompt: "A digital glossary lists two senses for 'deposit': (1) verb: to put money into a bank account; (2) verb: to drop and leave behind sand, soil, or rock. Which sense fits 'Slow-moving rivers deposit rich silt along the valley floor'?",
      choices: [
        "Sense 1, because valleys have bank accounts for storing coins",
        "Sense 2, because the river leaves behind layers of soil and sand",
        "Neither sense, because rivers only move water and never carry soil",
      ],
      correct: 1,
    },
    show: {
      prompt: "Look back at the dictionary entry for 'harbor'. Which explanation accurately pins down the meaning in 'The hollow oak tree can harbor owls during winter storms'?",
      choices: [
        "Sense 1 fits because an oak tree is a deep coastal bay for anchoring ships",
        "Sense 1 fits because winter storms always happen beside oceans",
        "Sense 2 fits because 'can harbor' is a verb meaning to give shelter, while Sense 1 names a body of water",
      ],
      correct: 2,
      rubric: {
        what: "using a glossary or dictionary to choose the exact fitting sense and ruling out mismatched senses",
        notYet: "Picks the first listed dictionary sense automatically without testing it against the sentence.",
        partly: "Identifies the right numbered definition and needs a prompt to explain why another sense does not fit.",
        yes: "Selects the exact dictionary sense matching meaning and part of speech and clearly explains why other senses do not fit.",
      },
    },
  },

  "ccss.ela.3.l.5": {
    materials: "sentence-comparison strips, word-swap cards (figurative phrases, trait words, certainty verbs), and a meaning-shift chart",
    stimulus:
      "Sentence Comparison Lab\nPair A1: 'Liam was quiet during the meeting.' / Pair A2: 'Liam was a clam during the meeting.'\nPair B1: 'Aunt Rosa is careful with money.' / Pair B2: 'Aunt Rosa is stingy with money.'\nPair C1: 'Nora suspected the rabbit dug under the fence.' / Pair C2: 'Nora knew the rabbit dug under the fence.'",
    teach:
      "Words live in rich neighborhoods where small swaps change what a sentence truly communicates. Three relationships matter deeply in third grade: figurative expressions add vivid pictures beyond literal words, character-trait relatives carry different feelings (like 'careful' versus 'stingy'), and certainty verbs tell how sure someone really is (like 'suspected' versus 'knew'). Comparing near-relatives side by side lets you notice the exact shade of meaning an author chose.",
    guided: {
      prompt: "Compare Pair B1 ('careful with money') and Pair B2 ('stingy with money') in the Sentence Comparison Lab. How does swapping 'careful' for 'stingy' change the message?",
      choices: [
        "Both words give the exact same cheerful compliment about Aunt Rosa",
        "It changes the topic from Aunt Rosa's money to her favorite meal",
        "It shifts the tone from wise and thoughtful to unwilling to share",
      ],
      correct: 2,
      hint: "Ask yourself which word sounds admiring and which word sounds critical of how Aunt Rosa acts.",
    },
    practice: {
      prompt: "Look at Pair C1 and Pair C2 in the Sentence Comparison Lab. What changes when the author swaps 'suspected' for 'knew'?",
      choices: [
        "Nora shifts from having a hunch to having solid proof about the rabbit",
        "The rabbit changes from digging under the fence to hopping over the gate",
        "Nora becomes less certain than she was in the first sentence",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each sentence swap to the type of word relationship that shifted its meaning.",
      pairs: [
        ["Swapping 'quiet' for 'a clam' in Pair A", "Literal wording to figurative image"],
        ["Swapping 'careful' for 'stingy' in Pair B", "Positive trait shade to critical trait shade"],
        ["Swapping 'suspected' for 'knew' in Pair C", "Lower certainty verb to full certainty verb"],
        ["Swapping 'glanced' for 'glared'", "Neutral action verb to angry action verb"],
      ],
    },
    check: {
      prompt: "In Pair A2, calling Liam 'a clam during the meeting' uses a figurative relationship. What extra meaning does 'a clam' add beyond 'quiet'?",
      choices: [
        "It states that Liam brought seashells inside his backpack",
        "It pictures Liam tightly shut and refusing to open up with words",
        "It shows that the meeting took place beside an ocean pier",
      ],
      correct: 1,
    },
    reteach:
      "Lay two sentence strips one directly above the other and circle the ONLY word that changed. Ask three quick check questions: First, did a literal word turn into a word picture? Second, did a trait word flip from admiring to critical? Third, did a thinking verb move up or down the certainty ladder? Answering those three questions shows you immediately how the swap reshaped the reader's takeaway.",
    transfer: {
      setting: "Book club character notes",
      prompt: "In a book review draft, Samir first wrote 'The detective was nosy,' then revised it to 'The detective was observant.' How did Samir's word swap change the reader's view of the detective?",
      choices: [
        "It made the detective sound louder and less careful about clues",
        "It changed the detective's job into a school bus driver",
        "It changed a rude habit of prying into a sharp, respectful skill of noticing details",
      ],
      correct: 2,
    },
    show: {
      prompt: "A writer wants to show that Elena is completely sure it will rain AND feels excited rather than worried. Which revision best uses word relationships to show both ideas?",
      choices: [
        "'Elena knew the storm was coming, and her grin lit up the hallway.'",
        "'Elena wondered if rain might fall, and she trudged toward the door.'",
        "'Elena suspected a drizzle, and she frowned at the gray puddles.'",
      ],
      correct: 0,
      rubric: {
        what: "explaining how figurative language, trait shades, and certainty verbs alter a sentence's meaning",
        notYet: "Treats swapped near-relatives as identical in meaning without noting tone, imagery, or certainty shifts.",
        partly: "Notices that a swapped sentence sounds different and needs one cue to name the exact meaning shift.",
        yes: "Clearly explains how swapping a figurative phrase, trait word, or certainty verb transforms a sentence's message.",
      },
    },
  },

  "ccss.ela.3.l.5a": {
    materials: "two-pocket sorting mat (Literal / Nonliteral), context sentence cards, and dry-erase sketch boards",
    stimulus:
      "Two Uses of the Same Phrase\n1. 'Watch your footing as you take steps down the icy porch stairs.'\n2. 'Our class will take steps to cut paper waste by reusing scrap sheets.'\n3. 'Dad used a wooden mallet to break the ice on the frozen birdbath.'\n4. 'Maya told a friendly riddle to break the ice with the new student.'",
    teach:
      "The very same words can be literal in one sentence and nonliteral—or figurative—in another! Literal language means exactly what the dictionary says word for word: walking down icy porch stairs really means moving your feet down physical steps. Nonliteral language creates a fresh idea beyond the exact words: when a class 'takes steps' to cut paper waste, they are making a practical plan of action. Always read the whole sentence to decide whether the phrase is literal or figurative.",
    guided: {
      prompt: "Look at Sentence 2: 'Our class will take steps to cut paper waste by reusing scrap sheets.' Is 'take steps' literal or nonliteral here, and what does it mean?",
      choices: [
        "Nonliteral—it means taking planned actions to solve a problem",
        "Literal—it means climbing a staircase while holding paper",
        "Literal—it means measuring the hallway in shoe lengths",
      ],
      correct: 0,
      hint: "Ask whether reusing scrap paper requires actual stairs or an organized plan of action.",
    },
    practice: {
      prompt: "Compare Sentences 3 and 4 in 'Two Uses of the Same Phrase'. What does 'break the ice' mean in Sentence 4?",
      choices: [
        "Crack frozen water in a backyard birdbath with a mallet",
        "Help people feel comfortable and start a friendly conversation",
        "Drop cold ice cubes into a pitcher of lemonade",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each sentence into Literal meaning or Nonliteral meaning based on how the bolded phrase is used.",
      pairs: [
        ["'Toby dropped his spoon into a pot of hot water.'", "Literal meaning"],
        ["'Toby landed in hot water after forgetting his sister's library book.'", "Nonliteral meaning"],
        ["'Please lend a hand by holding the ladder steady.'", "Nonliteral meaning (offer help)"],
        ["'Watch your footing as you take steps down the icy stairs.'", "Literal meaning (actual stairs)"],
      ],
    },
    check: {
      prompt: "Read the sentence: 'Right before stepping onto the stage, Leo got cold feet and asked to wait backstage.' What does the nonliteral phrase 'got cold feet' mean?",
      choices: [
        "He forgot to put thick wool socks inside his boots",
        "He stepped into a cold puddle outside the auditorium",
        "He suddenly felt nervous and unsure about going through with it",
      ],
      correct: 2,
    },
    reteach:
      "Try the Picture-It-Literally sketch test on a small dry-erase board! Draw what 'lend a hand' would look like if it were literal—someone detaching their hand and handing it over—and you will laugh because that cannot happen in real life. That cartoon mismatch is your signal that the phrase is nonliteral. Then ask, 'What real-life meaning does the speaker intend?'—helping someone with a job.",
    transfer: {
      setting: "School newsletter update",
      prompt: "The principal's newsletter reads: 'The safety committee is taking steps to add bright crosswalk signs before autumn.' What is the committee actually doing?",
      choices: [
        "Carrying out specific actions to get new crosswalk signs installed",
        "Marching up and down the front stairs outside the office",
        "Painting shoe footprints across the school parking lot",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which sentence uses the phrase 'piece of cake' in a NONLITERAL way, and what does it mean there?",
      choices: [
        "'Grandpa sliced a piece of cake for every cousin at the picnic' — meaning a sweet dessert",
        "'After practicing all week, the spelling review felt like a piece of cake' — meaning very easy to do",
        "'A frosting crumb fell off the piece of cake onto the napkin' — meaning a messy snack",
      ],
      correct: 1,
      rubric: {
        what: "distinguishing literal from nonliteral meanings of phrases in context and restating figurative intent",
        notYet: "Interprets figurative phrases word for word or labels literal actions as figurative without checking context.",
        partly: "Sorts literal versus nonliteral uses accurately and needs one cue to restate the nonliteral phrase in plain words.",
        yes: "Distinguishes literal and nonliteral uses reliably in context and clearly explains the intended figurative meaning.",
      },
    },
  },

  "ccss.ela.3.l.5b": {
    materials: "character-trait word bank (considerate, resourceful, dependable, patient, generous, observant) and real-life action cards",
    teach:
      "Personality and character words come alive when you connect them to real people and concrete actions you can actually observe. Calling a neighbor 'helpful' or 'friendly' is a strong start, and third graders can go even deeper with precise words like 'considerate', 'resourceful', 'dependable', and 'patient.' Every trait word must be earned by real behavior—for example, someone earns the word 'considerate' by turning down a noisy tablet when a family member is resting.",
    guided: {
      prompt: "When Mateo saw his younger sister studying for a math quiz, he put on headphones and spoke softly so she could focus. Which trait word best fits Mateo, and why?",
      choices: [
        "Reckless—because he wore headphones indoors while his sister sat nearby",
        "Considerate—because he noticed her need and lowered noise to help her study",
        "Stubborn—because he refused to leave the kitchen table during study hour",
      ],
      correct: 1,
      hint: "Look for the trait word that describes thinking thoughtfully about how your actions affect someone else.",
    },
    practice: {
      prompt: "Which real-life classroom action best shows that a student is 'resourceful'?",
      choices: [
        "Sitting quietly and waiting for someone else to finish the poster",
        "Throwing away an entire sheet of paper after one tiny pencil smudge",
        "Turning a cereal box and yarn into a sturdy bookmark holder when the plastic bin cracks",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each real-life action to the character trait word that that behavior earns.",
      pairs: [
        ["Shows up on schedule every Tuesday to water the class plants", "Dependable"],
        ["Waits calmly while a younger teammate learns how to tie a knot", "Patient"],
        ["Notices a loose chair screw before anyone sits down", "Observant"],
        ["Shares half of her extra colored pencils with a new classmate", "Generous"],
      ],
    },
    check: {
      prompt: "Ms. Sato always remembers which book series each student enjoys and sets aside new arrivals on a special shelf. Which trait word and evidence pair fits her best?",
      choices: [
        "Attentive—she pays close attention to students' interests and acts on what she notices",
        "Boastful—she brags loudly about owning the biggest bookshelf in town",
        "Careless—she leaves books stacked in random piles near the doorway",
      ],
      correct: 0,
    },
    reteach:
      "Make a two-column Trait-to-Proof chart on notebook paper: write the Trait Word on the left and 'What You Would See or Hear' on the right. A trait word is never just a label; it is a summary of visible actions. If the left column says 'dependable', the right column must show a concrete habit like returning borrowed tools cleanly and keeping promises. Checking the proof column makes choosing the exact right word easy.",
    transfer: {
      setting: "Neighborhood park cleanup",
      prompt: "Every Saturday this month, Jordan has brought extra gloves, stayed until the final trash bag was tied, and never missed a shift. Which trait word accurately describes Jordan?",
      choices: [
        "Forgetful, because he brought more than one pair of gloves",
        "Dependable, because neighbors can consistently count on him to follow through",
        "Timid, because he stayed quiet while picking up leaves",
      ],
      correct: 1,
    },
    show: {
      prompt: "Suppose a classmate describes her uncle as 'patient'. Which real-life action would give the strongest evidence for that word?",
      choices: [
        "He finishes building a birdhouse by himself without letting anyone touch the hammer",
        "He talks loudly about how many birdhouses he built last summer",
        "He calmly guides her through lining up a wooden nail three tries in a row without getting frustrated",
      ],
      correct: 2,
      rubric: {
        what: "connecting precise personality and trait words to concrete real-life actions and evidence",
        notYet: "Selects a trait word based on surface guesses without matching it to an observable action.",
        partly: "Matches a familiar trait word to a scenario and needs prompting to cite the exact earning behavior.",
        yes: "Pairs precise trait words with real-life people and behaviors and cites the exact action that earns each word.",
      },
    },
  },

  "ccss.ela.3.l.5c": {
    materials: "five-rung certainty ladder (Knew -> Believed -> Suspected -> Heard -> Wondered) and clue-strength cards",
    stimulus:
      "The Missing Garden Trowel\nClue 1: Priya looked out the window and saw a raccoon tip over the tool bucket.\nClue 2: Devon spotted tiny muddy paw prints leading from the shed toward the fence.\nClue 3: Sam listened to a neighbor mention that squirrels might live near the porch.\nClue 4: Elena looked at the empty peg and asked, 'Where could that trowel have gone?'",
    teach:
      "Authors choose state-of-mind verbs carefully to signal how much proof a character actually has! Think of a five-rung certainty ladder from top to bottom. At the top sits 'knew'—backed by direct proof you saw or verified yourself. Below it is 'believed' (strong trust or confidence), then 'suspected' (a hunch built on indirect clues), then 'heard' (information passed along by someone else), and at the base sits 'wondered' (an open question without an answer yet).",
    guided: {
      prompt: "Which list orders these three state-of-mind words from MOST certain to LEAST certain?",
      choices: [
        "wondered, knew, suspected",
        "suspected, wondered, knew",
        "knew, suspected, wondered",
      ],
      correct: 2,
      hint: "Put the word backed by solid proof first and the word for an open question last.",
    },
    practice: {
      prompt: "Look at Clue 2 in 'The Missing Garden Trowel': Devon only saw muddy paw prints near the shed, not the animal itself. Which verb matches Devon's level of evidence?",
      choices: [
        "Devon suspected an animal had visited the shed",
        "Devon knew for a fact which animal carried off the trowel",
        "Devon heard a radio broadcast about the missing trowel",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each character's evidence from 'The Missing Garden Trowel' to the state-of-mind word that fits it best.",
      pairs: [
        ["Priya watched the raccoon tip over the bucket herself", "knew"],
        ["Devon saw muddy paw prints pointing toward the fence", "suspected"],
        ["Sam listened to a neighbor mention squirrels nearby", "heard"],
        ["Elena stared at the empty peg with an open question", "wondered"],
      ],
    },
    check: {
      prompt: "Why does 'heard' fit Clue 3 better than 'knew'?",
      choices: [
        "Because Sam took a photograph of the squirrels carrying the trowel",
        "Because Sam only received someone else's comment instead of checking direct evidence himself",
        "Because 'heard' always means stronger proof than seeing with your own eyes",
      ],
      correct: 1,
    },
    reteach:
      "Draw five stairs on a sticky note and label the top step 'knew' and the bottom step 'wondered'. Ask one simple question about the character: 'What proof is in their hand right now?' Direct proof you saw or tested goes on step 5 ('knew'); a strong opinion goes on step 4 ('believed'); a single clue or hunch goes on step 3 ('suspected'); secondhand news goes on step 2 ('heard'); and a pure question goes on step 1 ('wondered').",
    transfer: {
      setting: "Backyard birdwatching log",
      prompt: "While watching the oak tree, Aria took a clear photo of a red-tailed hawk landing on its nest. Which certainty word belongs in her field journal?",
      choices: [
        "Aria wondered whether any birds lived in the oak tree",
        "Aria heard from a rumor that hawks might like oak trees",
        "Aria knew a red-tailed hawk used the oak tree nest",
      ],
      correct: 2,
    },
    show: {
      prompt: "During science lab, Marcus sees tiny brown crumbs beside the lunch cubbies and thinks a chipmunk may have sneaked through the propped door, though he has not seen one. Which sentence picks and defends the best certainty word?",
      choices: [
        "Use 'suspected' because Marcus has an indirect clue (crumbs) that supports a hunch, not direct proof",
        "Use 'knew' because seeing crumbs is identical to watching the chipmunk walk inside",
        "Use 'wondered' because Marcus has zero clues at all and cannot form even a guess",
      ],
      correct: 0,
      rubric: {
        what: "ordering state-of-mind words by certainty and matching them accurately to a character's evidence",
        notYet: "Uses 'knew' and 'wondered' interchangeably without checking how much evidence the character has.",
        partly: "Orders most certainty words accurately and needs a cue to justify why one verb fits the given proof.",
        yes: "Orders certainty verbs accurately and selects and defends the exact word matching a character's evidence.",
      },
    },
  },

  "ccss.ela.3.l.6": {
    materials: "three-bin vocabulary cards (Academic, Subject-Specific, Time/Space Signals) and a science journal template",
    stimulus:
      "Terrarium Lab Log — Week 2\nDuring the warm afternoon, we placed our sealed glass terrarium beside the sunny south window. Beneath the green moss, a thin pebble layer drained extra water away from the roots. Afterward, we compared our observations and noticed tiny drops of condensation clinging inside the cool lid.",
    teach:
      "Grade 3 readers and writers weave together three kinds of strong vocabulary: everyday conversational words, general academic words used across school subjects (like 'compare' and 'observe'), and domain-specific words tied to one subject (like 'condensation' and 'habitat'). Just as important are spatial words ('beneath', 'beside', 'alongside') that show WHERE things sit, and temporal words ('during', 'afterward', 'meanwhile') that show WHEN events happen. Putting all three together makes your explanations sharp and crystal clear.",
    guided: {
      prompt: "In 'Terrarium Lab Log — Week 2', which word signals WHERE the pebble layer was placed inside the jar?",
      choices: [
        "Beneath",
        "Afterward",
        "Compared",
      ],
      correct: 0,
      hint: "Look for a spatial word that tells the physical position of the pebbles relative to the moss.",
    },
    practice: {
      prompt: "Look at the last sentence of 'Terrarium Lab Log — Week 2'. What does the science domain word 'condensation' refer to in the log?",
      choices: [
        "Green moss growing over smooth pebbles",
        "Tiny water droplets forming on the cool glass lid",
        "Sunlight warming the south classroom windowsill",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each Grade 3 word from our lab notebook into its vocabulary role.",
      pairs: [
        ["during", "Temporal signal (tells when)"],
        ["beneath", "Spatial signal (tells where)"],
        ["compare", "General academic word (used across subjects)"],
        ["condensation", "Domain-specific science word"],
      ],
    },
    check: {
      prompt: "Which sentence accurately uses BOTH a spatial signal word and a general academic word?",
      choices: [
        "We ate crisp apples before going outside for afternoon recess",
        "The loud alarm rang while students walked toward the gym",
        "Students knelt alongside the creek to observe how tadpoles swim",
      ],
      correct: 2,
    },
    reteach:
      "Sort new vocabulary into three desk bins: a Clock bin for When words ('during', 'meanwhile', 'afterward'), a Map-Pin bin for Where words ('beneath', 'alongside', 'between'), and a School-Book bin for academic and subject words ('compare', 'observe', 'condensation'). When you write or read a sentence, tap the Clock or Map-Pin bin to verify that your listener can picture exactly when and where the action took place.",
    transfer: {
      setting: "School garden sprouting log",
      prompt: "Noah writes in his garden log: '___ soaking the bean seeds overnight, we planted them one inch ___ the damp soil so they could germinate.' Which pair of words fits accurately?",
      choices: [
        "After / beneath",
        "Beside / during",
        "Meanwhile / compare",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which Grade 3 lab sentence uses a temporal word, a spatial word, and a domain word accurately?",
      choices: [
        "'During the glass lid, we compared shiny magnets beneath Tuesday morning.'",
        "'During the rainstorm, earthworms crawled beneath the wet mulch to reach their damp habitat.'",
        "'Afterward the river habitat, two turtles observed a bright yellow rainstorm beside Monday.'",
      ],
      correct: 1,
      rubric: {
        what: "accurately using Grade 3 academic, domain-specific, spatial, and temporal signal words in context",
        notYet: "Confuses time and space signal words or misapplies domain words so the sentence loses clarity.",
        partly: "Uses academic or domain words accurately and needs one reminder to place time and space signals precisely.",
        yes: "Uses academic, domain-specific, spatial, and temporal words accurately to clarify ideas in time and space.",
      },
    },
  },

  // =========================================================================
  // PHONICS & WORD RECOGNITION (5 skills)
  // =========================================================================

  "ccss.ela.3.rf.3": {
    materials: "word-analysis toolkit mat (Affix Strip, Syllable Chunk, Pattern Check, Heart-Part), dry-erase markers, and word cards",
    teach:
      "Third-grade texts mix long affixed words, multisyllabic words, and tricky irregular words right inside the same paragraph. Instead of guessing from the first letter, pick the decoding tool that matches the word's shape. If you spot a prefix or suffix like in 'unpredictable', peel off the affixes first. If there are no affixes—like in 'volcano'—mark the vowels and divide into syllables; and if a word breaks regular phonics rules like 'island', recognize its memorized heart-part.",
    guided: {
      prompt: "You meet the long word 'unpredictable' in a weather article. Which step-by-step word-analysis plan cracks it cleanly?",
      choices: [
        "Guess any long weather word that starts with the letter 'u'",
        "Peel off 'un-' and '-able', chunk 'pre-dict', then blend all four parts together",
        "Skip the middle letters and read only the first and last letters",
      ],
      correct: 1,
      hint: "Look at the beginning prefix and the ending suffix before breaking the middle into syllables.",
    },
    practice: {
      prompt: "Look at the word 'volcano'. It has no prefix or suffix and follows regular vowel patterns. Which decoding strategy matches its shape best?",
      choices: [
        "Look for a silent letter hidden at the very end",
        "Strip off the prefix 'vol-' and search for a root word 'cano'",
        "Spot the three vowel sounds and break it into syllable chunks: vol-ca-no",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each unpracticed Grade 3 word to the primary decoding strategy that fits its shape.",
      pairs: [
        ["disagreement", "Affix stripping (dis- + agree + -ment)"],
        ["fantastic", "Syllable chunking by vowel spots (fan-tas-tic)"],
        ["although", "Irregular heart-part recognition ('ough' says long /o/)"],
        ["thunderstorm", "Compound-word split (thunder + storm)"],
      ],
    },
    check: {
      prompt: "How can combining affix stripping and syllable chunking help you decode the word 'misunderstanding'?",
      choices: [
        "Peel off 'mis-' and '-ing', chunk 'un-der-stand', and blend the parts in order",
        "Ignore the ending '-ing' and pronounce only the word 'miss'",
        "Count the consonants and read every vowel with a long vowel sound",
      ],
      correct: 0,
    },
    reteach:
      "Before sounding out a big word, pause for a two-second Word-Shape Scan on your toolkit mat. Ask three quick questions: (1) Can I box a prefix or suffix? (2) Can I slice between two words or syllable chunks? (3) Is there a silent or rule-breaking heart-part? Physically drawing boxes around affixes and slash marks between syllables turns a scary twelve-letter word into small, friendly pieces you already know how to read.",
    transfer: {
      setting: "Natural history exhibit panel",
      prompt: "A fossil display sign uses the word 'reconstruct'. Which combined analysis steps help you read and understand it?",
      choices: [
        "Read only the first syllable 're' and skip the rest of the label",
        "Box the prefix 're-' ('again'), chunk 'con-struct' ('build'), and blend 're-con-struct'",
        "Treat the whole word as an irregular sight word with no readable phonics parts",
      ],
      correct: 1,
    },
    show: {
      prompt: "A student faces three different words on a page: 'rebuilding', 'adventure', and 'island'. Which plan matches the right strategy to each word's shape?",
      choices: [
        "Use irregular heart-parts for all three words because none follow phonics patterns",
        "Strip prefixes from all three words even when no prefix is present",
        "Strip 're-' and '-ing' on 'rebuilding', chunk syllables on 'adventure', and recall the silent 's' heart-part on 'island'",
      ],
      correct: 2,
      rubric: {
        what: "selecting and combining affix stripping, syllable chunking, and irregular-word strategies to decode Grade 3 words",
        notYet: "Relies on first-letter guessing or uses a single strategy that does not match the word's structure.",
        partly: "Decodes affixed or multisyllabic words accurately and needs a cue to explain which strategy fits a new shape.",
        yes: "Matches decoding strategies flexibly to affixed, multisyllabic, and irregular words and shows clear steps.",
      },
    },
  },

  "ccss.ela.3.rf.3a": {
    materials: "magnetic prefix tiles (un-, re-, dis-, pre-, mis-, non-), derivational suffix tiles (-ful, -less, -ly, -ness, -er), and base-word cards",
    teach:
      "Prefixes and derivational suffixes are meaningful word parts that attach to base words to create brand-new words. Common prefixes sit up front: 'dis-' and 'un-' mean not or opposite, 're-' means again, 'mis-' means wrongly, and 'non-' means not. Derivational suffixes sit at the end and often change how the word works in a sentence: '-ful' means full of ('hopeful'), '-less' means without ('fearless'), '-ness' names a state or quality ('kindness'), and '-ly' tells how an action happens ('quietly').",
    guided: {
      prompt: "Spot the suffix in the printed word 'thoughtful'. What does the suffix '-ful' do to the base word 'thought'?",
      choices: [
        "It reverses the meaning to mean without any thoughts",
        "It tells that the action happened yesterday",
        "It means full of thought, describing someone who thinks carefully about others",
      ],
      correct: 2,
      hint: "Look at the ending '-ful' and connect it to the word 'full'.",
    },
    practice: {
      prompt: "You know the base word 'honest' means telling the truth. How does adding the prefix 'dis-' change its meaning in the word 'dishonest'?",
      choices: [
        "It flips the meaning to not honest or not truthful",
        "It changes the meaning to telling the truth again",
        "It changes the meaning to a person who checks facts",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each common prefix or derivational suffix to the meaning it adds to a base word.",
      pairs: [
        ["non- (as in nonstop)", "Not or without stopping"],
        ["-ness (as in kindness)", "State or quality of being kind"],
        ["-er (as in builder)", "A person or thing that does the action"],
        ["mis- (as in misread)", "Doing an action wrongly or by mistake"],
      ],
    },
    check: {
      prompt: "Look at the pair 'calm' and 'calmly' in 'The ranger spoke calmly to the hikers.' What does the derivational suffix '-ly' tell you?",
      choices: [
        "It names the opposite of being calm",
        "It tells in what way the ranger spoke—in a calm manner",
        "It means the ranger felt calm before the hike began",
      ],
      correct: 1,
    },
    reteach:
      "Use two colored markers on a laminated word strip: underline prefixes in orange and circle suffixes in teal, leaving the base word plain in the middle. Read the plain base word first ('kind'), then point to the teal circle ('-ness') and say its job ('the quality of being kind'). Testing each colored part out loud helps you keep prefix meanings and suffix meanings crisp without mixing them up.",
    transfer: {
      setting: "School library shelf signs",
      prompt: "The librarian labels one bookcase 'Nonfiction' and another 'Fiction'. Using the prefix 'non-', what kinds of books belong on the 'Nonfiction' shelf?",
      choices: [
        "Stories written again with brand-new characters",
        "Books made full of imaginary dragons and castles",
        "Books that are not made-up stories, giving real facts and true information",
      ],
      correct: 2,
    },
    show: {
      prompt: "Which choice accurately identifies BOTH the affix and the new meaning for the words 'darkness' and 'helpful'?",
      choices: [
        "'-ness' means the state of being dark; '-ful' means full of help",
        "'-ness' means before dark; '-ful' means without any help",
        "'-ness' means dark again; '-ful' means a person who hides in the dark",
      ],
      correct: 0,
      rubric: {
        what: "identifying common prefixes and derivational suffixes and explaining how they shift base-word meanings",
        notYet: "Points out letters at the start or end of a word without naming the affix meaning or base-word shift.",
        partly: "Identifies familiar prefixes accurately and needs a cue to explain derivational suffixes like '-ness' or '-ly'.",
        yes: "Spots common prefixes and derivational suffixes reliably and states how each transforms the base word.",
      },
    },
  },

  "ccss.ela.3.rf.3b": {
    materials: "Latin suffix anchor cards (-tion, -ment, -ity, -able, -ous), syllable sliders, and read-aloud word strips",
    stimulus:
      "Latin Suffix Sound Guide\n-tion  ->  sounds like /shun/  (invention, celebration, migration)\n-ment  ->  sounds like /munt/  (excitement, equipment, movement)\n-ity   ->  sounds like /ih-tee/ (community, activity, curiosity)\n-able  ->  sounds like /uh-bul/ (dependable, remarkable, comfortable)",
    teach:
      "Many impressive third-grade science and social-studies words end with Latin suffixes like '-tion', '-ment', '-ity', and '-able'. The great news is that these Latin endings keep dependable spellings and sounds every time you meet them! Seeing '-tion' immediately cues the smooth chunk /shun/, '-ment' cues /munt/, and '-ity' cues /ih-tee/. Boxing the Latin ending first shrinks a huge word down so you only have to decode the front part and blend straight into the suffix.",
    guided: {
      prompt: "Use the Latin Suffix Sound Guide to decode the word 'celebration'. How does recognizing '-tion' help you read the whole word?",
      choices: [
        "You read '-tion' as one steady /shun/ chunk and blend it onto 'ce-le-bra' to read celebration",
        "You sound out each letter t-i-o-n one by one as four separate syllables",
        "You drop the last four letters and pronounce only the word 'celery'",
      ],
      correct: 0,
      hint: "Box '-tion' as a single sound unit (/shun/) first, then blend the syllables before it.",
    },
    practice: {
      prompt: "A camping checklist says, 'Pack all rain equipment in dry bags.' How does the Latin suffix '-ment' help you decode 'equipment'?",
      choices: [
        "It tells you to pronounce the ending like the word 'minty'",
        "It lets you read '-ment' as one steady /munt/ chunk right after 'e-quip'",
        "It makes the letter 'q' completely silent at the front of the word",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each longer word to the Latin suffix chunk and sound pattern that unlocks its ending.",
      pairs: [
        ["migration", "-tion (/shun/)"],
        ["curiosity", "-ity (/ih-tee/)"],
        ["excitement", "-ment (/munt/)"],
        ["remarkable", "-able (/uh-bul/)"],
      ],
    },
    check: {
      prompt: "Look at the word 'community' in a social-studies headline. Which chunking uses the Latin suffix '-ity' accurately?",
      choices: [
        "com-mu-ni-ty with '-ty' pronounced like 'tie'",
        "co-mmun-it-y with a silent 'i'",
        "com-mun-i-ty with '-ity' read smoothly as /ih-tee/",
      ],
      correct: 2,
    },
    reteach:
      "Slide a paper window card across the word from right to left so you spot the Latin ending FIRST! When '-tion' appears in the window on 'invention', say '/shun/' aloud before even looking at the front. Then pull the window open to reveal 'in-ven-' and snap the two pieces together: 'in-ven-tion.' Training your eyes to grab Latin suffix chunks first makes reading long academic words feel calm and automatic.",
    transfer: {
      setting: "Planetarium program flyer",
      prompt: "A museum flyer announces a new show titled 'Space Exploration'. How does spotting the Latin suffix help you decode 'Exploration'?",
      choices: [
        "Boxing '-tion' as /shun/ leaves the familiar base 'explor-a-' so you blend 'ex-plo-ra-tion' cleanly",
        "Splitting '-tion' into 'ti' and 'on' lets you read 'ex-plor-a-tee-on'",
        "Ignoring '-tion' turns the title into 'Space Explorer'",
      ],
      correct: 0,
    },
    show: {
      prompt: "How do the Latin suffixes in 'prediction' and 'achievement' make both words easier to decode when you meet them in print?",
      choices: [
        "Both suffixes change pronunciation unpredictably from one paragraph to the next",
        "'-tion' always says /shun/ and '-ment' always says /munt/, giving steady chunks",
        "Both suffixes signal that the first vowel inside the base word must stay silent",
      ],
      correct: 1,
      rubric: {
        what: "decoding words with common Latin suffixes (-tion, -ment, -ity, -able) using regular spelling-sound chunks",
        notYet: "Attempts to sound out Latin suffixes letter by letter or skips the ending when reading aloud or matching.",
        partly: "Decodes one familiar Latin suffix like '-tion' accurately and needs a cue on '-ity' or '-ment'.",
        yes: "Consistently decodes words with Latin suffixes and explains how each suffix's regular chunk unlocks the word.",
      },
    },
  },

  "ccss.ela.3.rf.3c": {
    materials: "syllable-scoop dry-erase strips, colored vowel dots, and multisyllabic word cards",
    teach:
      "Every syllable has one vowel sound, which means you can decode any three- or four-syllable word by spotting its vowels and working chunk by chunk! Place a dot under each vowel or vowel team first. When two consonants stand between two vowels—like in 'fan-tas-tic'—slice neatly between the consonants. Blend one scoop at a time from left to right, then smooth all the scoops together to hear the real word you know.",
    guided: {
      prompt: "Look at the word 'fantastic'. Mark its three vowel spots ('a', 'a', 'i'). Where do the syllable breaks belong?",
      choices: [
        "fa-ntas-tic",
        "fan-tas-tic",
        "fant-as-tic",
      ],
      correct: 1,
      hint: "Split cleanly between each pair of middle consonants ('n-t' and 's-t') so each chunk has one vowel.",
    },
    practice: {
      prompt: "Count the vowel sounds in the longer word 'remembering'. Which division shows all four syllable chunks cleanly?",
      choices: [
        "rem-emb-er-ing",
        "re-mem-bri-ng",
        "re-mem-ber-ing",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each multisyllabic Grade 3 word to its accurate syllable-break marking.",
      pairs: [
        ["adventure", "ad-ven-ture (3 syllables)"],
        ["watermelon", "wa-ter-mel-on (4 syllables)"],
        ["incredible", "in-cred-i-ble (4 syllables)"],
        ["calculator", "cal-cu-la-tor (4 syllables)"],
      ],
    },
    check: {
      prompt: "A science poster reads: 'Protect our local environment.' How many syllables does 'environment' have, and how do its chunks line up?",
      choices: [
        "Four syllables: en-vi-ron-ment",
        "Two syllables: en-vironment",
        "Five syllables: en-v-i-ron-ment",
      ],
      correct: 0,
    },
    reteach:
      "Place your fingers lightly under your chin and say each chunk while drawing curved scoops under the word on your dry-erase strip. First dot the vowel teams—remember that two vowels working together like 'ai' or 'ea' count as ONE vowel sound! Draw one scoop under each vowel spot ('wa' + 'ter' + 'mel' + 'on'), read the four scoops evenly at your own pace, and then glide them smoothly into 'watermelon.'",
    transfer: {
      setting: "Weather station placard",
      prompt: "A school courtyard thermometer sign reads: 'Record the morning temperature in degrees Fahrenheit.' Which syllable breakdown helps decode 'temperature'?",
      choices: [
        "te-mpe-ra-tu-re",
        "tem-per-a-ture",
        "temp-er-at-ure",
      ],
      correct: 1,
    },
    show: {
      prompt: "A reader comes across the unpracticed word 'hibernating' in a wildlife book. Which strategy and chunking show accurate multisyllabic decoding?",
      choices: [
        "Guess 'hiding' because both words begin with 'hi-' and end with '-ing'",
        "Break it into two parts 'hiber-nating' without checking the four vowel sounds",
        "Spot the four vowel sounds and read four smooth chunks: hi-ber-nat-ing",
      ],
      correct: 2,
      rubric: {
        what: "marking syllable breaks and decoding unpracticed three- and four-syllable words chunk by chunk",
        notYet: "Guesses multisyllabic words from initial letters or omits middle syllables when decoding.",
        partly: "Chunks three-syllable words with support and needs a reminder to mark every vowel sound in four-syllable words.",
        yes: "Accurately marks syllable breaks using vowel spots and blends multisyllabic words smoothly chunk by chunk.",
      },
    },
  },

  "ccss.ela.3.rf.3d": {
    materials: "Heart-Word cards with highlighted rule-breaking letters, sentence-context strips, and read-aloud audio support",
    stimulus:
      "Island Journal\nAlthough gray clouds rolled past the rocky island, we had enough warm soup inside the timber cabin. We sat quiet to listen as rain tapped steadily through the tall cedar needles. Nobody knew the answer to when the morning ferry would return.",
    teach:
      "Even in third grade, a few everyday words refuse to follow regular spelling rules—we call them Grade 3 rule-breakers or Heart Words! Almost every irregular word still has regular letter sounds you CAN trust, plus just one tricky 'heart part' to learn by sight. For instance, in 'island' the 'l-a-n-d' sounds normal while the 's' is silent; in 'answer' the 'w' stays silent; and in 'although' the chunk 'ough' says long /o/. Practicing rule-breakers inside real sentences locks them in permanently.",
    guided: {
      prompt: "Look at the word 'island' in 'Island Journal'. Which part follows regular sounds, and which letter is the silent heart-part?",
      choices: [
        "The 'l' is silent while the 's' makes a buzzing /z/ sound",
        "Both 'i' and 'a' are silent so the word rhymes with 'stand'",
        "The 's' is silent while 'i' says long /i/ and 'land' reads normally",
      ],
      correct: 2,
      hint: "Say 'island' aloud slowly and listen for which printed letter disappears completely.",
    },
    practice: {
      prompt: "In the last sentence of 'Island Journal' ('Nobody knew the answer to when the morning ferry would return'), which letter in 'answer' is silent?",
      choices: [
        "The 'w' in the middle stays completely silent",
        "The 'n' after 'a' stays completely silent",
        "The 'r' at the end stays completely silent",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each Grade 3 irregular word from 'Island Journal' to the specific rule-breaking heart-part to remember.",
      pairs: [
        ["island", "Silent 's' (sounds like EYE-lund)"],
        ["answer", "Silent 'w' (sounds like AN-ser)"],
        ["enough", "'gh' sounds like /f/ and 'ou' says short /u/"],
        ["listen", "Silent 't' in the middle (sounds like LIS-un)"],
      ],
    },
    check: {
      prompt: "Read the opening clause of 'Island Journal': 'Although gray clouds rolled past...' How is the irregular chunk 'ough' pronounced in 'although'?",
      choices: [
        "Like /uff/ to rhyme with 'rough'",
        "Like long /o/ to rhyme with 'glow'",
        "Like /oo/ to rhyme with 'through'",
      ],
      correct: 1,
    },
    reteach:
      "Write each rule-breaker in dark pencil on an index card, then trace ONLY the tricky heart-part with a red marker and draw a tiny heart above it: the silent 's' in 'i[s]land', the silent 'w' in 'ans[w]er', the 't' in 'lis[t]en', and the 'ough' in 'en[ough]'. Read the word three times—first on the card, then twice inside real sentences—so your eyes recognize both the regular frame and the red heart-part effortlessly.",
    transfer: {
      setting: "History museum audio transcript",
      prompt: "A museum tour card reads: 'Visitors walk through the stone archway to reach the model castle.' Which irregular spelling parts appear in 'through' and 'castle'?",
      choices: [
        "'through' has a silent 'r' and 'castle' has a silent 'c'",
        "'through' sounds like 'throw' and 'castle' pronounces the 't' loudly",
        "'ough' in 'through' says /oo/ and the 't' in 'castle' stays silent",
      ],
      correct: 2,
    },
    show: {
      prompt: "Which sentence uses and explains the Grade 3 irregular words 'enough' and 'through' accurately?",
      choices: [
        "In 'We packed enough water to hike through the canyon,' 'enough' ends with the /f/ sound from 'gh' and 'through' uses 'ough' for /oo/",
        "In 'We packed enough water to hike through the canyon,' both 'enough' and 'through' rhyme with each other",
        "In 'We packed enough water to hike through the canyon,' 'gh' is pronounced /g/ in both words",
      ],
      correct: 0,
      rubric: {
        what: "recognizing and accurately reading Grade 3 irregularly spelled words in isolation and in sentences",
        notYet: "Attempts strict letter-by-letter decoding on irregular parts (such as pronouncing the 's' in 'island') without self-correcting.",
        partly: "Reads isolated irregular word cards accurately and needs one cue to recognize them smoothly inside sentences.",
        yes: "Reads Grade 3 irregularly spelled words accurately both alone and inside full sentences, identifying the tricky spelling part.",
      },
    },
  },

  // =========================================================================
  // FLUENCY (3 skills)
  // =========================================================================

  "ccss.ela.3.rf.4a": {
    materials: "reading-purpose bookmark (Locate One Fact / Learn Every Step / Enjoy a Story), sticky flags, and self-paced Grade 3 text cards",
    stimulus:
      "Caring for a Classroom Leopard Gecko\nHabitat: Keep a leopard gecko in a dry glass tank with a warm hiding cave on one side, a cool cave on the other, and a shallow bowl of fresh water.\nFeeding Routine: Offer calcium-dusted crickets in the early evening when the gecko wakes up. Never feed wild insects caught outdoors because they may carry harmful sprays.\nGentle Handling: Wash your hands before and after touching the tank. Support the gecko's belly flat on your open palm, and never pinch or grab its tail.",
    teach:
      "Purposeful readers decide WHY they are reading before their eyes hit line one, and they read at their own comfortable pace to match that plan. If your purpose is to locate a single fact—like what time a gecko eats—you can scan the bold headings and jump straight to 'Feeding Routine.' If your purpose is to learn how to handle the gecko safely, you slow down, read every word of 'Gentle Handling' carefully, and double-check that you understand every safety step.",
    guided: {
      prompt: "Your reading purpose is to find out whether you may feed a classroom gecko beetles caught on the playground. How should you read 'Caring for a Classroom Leopard Gecko', and what answer do you find?",
      choices: [
        "Scan the bold headings to 'Feeding Routine' and read that section to learn wild insects are unsafe",
        "Read only the 'Habitat' section three times because it comes first",
        "Skip the headings and guess yes because geckos live in nature",
      ],
      correct: 0,
      hint: "Match your question about food to the heading that covers what the gecko eats.",
    },
    practice: {
      prompt: "Now your purpose changes: tomorrow it is your turn to hold the gecko during science workshop, and you must follow every safety rule accurately. How should you adjust your reading?",
      choices: [
        "Glance briefly at the title and skip all the safety rules under 'Gentle Handling'",
        "Slow down on 'Gentle Handling' and reread the hand-washing, palm, and tail rules",
        "Skim only the first line of each section so you finish checking the guide right away",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each reading purpose to the self-paced reading plan that fits it best.",
      pairs: [
        ["Find one date in a biography", "Scan headings and bold numbers to locate the exact section"],
        ["Follow safety steps in a science lab", "Slow down, read each step in order, and reread tricky lines"],
        ["Read a chapter book for fun", "Read smoothly at an easy, steady personal pace"],
        ["Prepare to summarize a dense article", "Pause after each paragraph to jot a brief key-idea note"],
      ],
    },
    check: {
      prompt: "According to 'Caring for a Classroom Leopard Gecko', why does the 'Habitat' section call for TWO different caves inside the tank?",
      choices: [
        "So two teachers can reach into the tank at the same time",
        "So the crickets have a secret room to hide in during the day",
        "So the gecko can choose between a warm hiding cave and a cool hiding cave",
      ],
      correct: 2,
    },
    reteach:
      "Before reading any Grade 3 text, flip your Reading-Purpose Bookmark to either the Magnifying Glass ('Hunt for one detail') or the Slow-Down Toolbox ('Master every idea'). Notice how good reading is NEVER about rushing—it is about matching your pace to your job. Whether you read aloud, silently, or with a read-aloud device, pausing to check 'Did I get what I came for?' proves your plan worked.",
    transfer: {
      setting: "Board game instruction booklet",
      prompt: "You and a friend are opening a brand-new strategy board game. First you want to know how many cards each player starts with; next you want to understand how winning points are scored. How should you read the rulebook?",
      choices: [
        "Scan the 'Setup' heading for the starting card count, then slow down and read 'Scoring Points' carefully step by step",
        "Read the entire back index first and never open the 'Setup' section",
        "Read every single page at one flat pace without checking headings or rereading",
      ],
      correct: 0,
    },
    show: {
      prompt: "A student sets the purpose 'Make a complete checklist for our first evening gecko feeding.' Which reading plan and understanding check match that purpose?",
      choices: [
        "Skim 'Gentle Handling' only and record: give the gecko warm bath water every noon",
        "Read 'Feeding Routine' steadily and record: evening dusted crickets, no wild bugs",
        "Read only the opening title and record: offer fresh chopped lettuce every morning",
      ],
      correct: 1,
      rubric: {
        what: "setting a clear reading purpose, adjusting reading approach at one's own pace, and demonstrating target comprehension",
        notYet: "Reads every section the same way without using headings or checking whether the stated purpose was answered.",
        partly: "Locates a target section with one prompt and recalls part of the information needed for the purpose.",
        yes: "Adjusts reading approach to match the stated purpose at a comfortable pace and accurately demonstrates understanding.",
      },
    },
  },

  "ccss.ela.3.rf.4b": {
    materials: "prose-and-poetry phrase cards, slash-mark phrasing strips (/ and //), and audio or speech-device playback support",
    stimulus:
      "Prose — Autumn Kite\n\"Hold the string steady!\" Tessa called out. Gusts tugged the orange diamond higher, swooping over the maple treetops.\n\nPoem — Pine Wind\nTall green needles sway and sigh,\nbrushing clouds across the sky.\n\nQuiet cones drop one by one,\nresting warm beneath the sun.",
    teach:
      "Reading prose and poetry aloud—or rehearsing expressive phrasing with a speech device—means making your voice match the author's style at your own steady pace. In prose, punctuation drives your expression: quotation marks and an exclamation mark tell you Tessa calls out with lively energy, while a comma marks a short breath inside a flowing sentence. In poetry, rhythm and line breaks shape the music, and the blank space between stanzas asks for a longer, calmer pause than a comma inside a paragraph.",
    guided: {
      prompt: "Look at the first sentence of the prose passage 'Autumn Kite': '\"Hold the string steady!\" Tessa called out.' How do the quotation marks and exclamation mark shape your reading?",
      choices: [
        "Read the words in a flat whisper and pause after every single word",
        "Use a lively, urgent calling voice for Tessa's words, then return to a smooth narrator voice for 'Tessa called out'",
        "Pause for a long stanza break right between the words 'Hold' and 'the'",
      ],
      correct: 1,
      hint: "Notice who is speaking inside the quotation marks and what the exclamation mark signals about her energy.",
    },
    practice: {
      prompt: "In the poem 'Pine Wind', how should your phrasing handle the empty line between Stanza 1 ('...across the sky.') and Stanza 2 ('Quiet cones drop...')?",
      choices: [
        "Blend 'sky' and 'Quiet' straight together with no pause between the two lines",
        "Shout the word 'Quiet' loudly because it begins a fresh line below the gap",
        "Pause more fully at the stanza gap to mark the shift from treetops to cones",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each text feature in prose or poetry to the phrasing or expression cue it gives a reader.",
      pairs: [
        ["Exclamation mark (!)", "Use energetic, excited, or urgent expression"],
        ["Comma inside a sentence (,)", "Take a brief pause while keeping the thought connected"],
        ["Blank space between stanzas", "Pause longer to mark a new poetic section or image"],
        ["Question mark (?)", "Lift your voice slightly at the end to signal a question"],
      ],
    },
    check: {
      prompt: "Why does practicing a Grade 3 poem or prose passage two or three times at your own pace improve how it sounds?",
      choices: [
        "Later readings free your focus from decoding so phrasing and expression shine",
        "Later readings let you ignore commas and periods to skip pauses altogether",
        "Later readings turn a rhyming poem's line breaks into one prose paragraph",
      ],
      correct: 0,
    },
    reteach:
      "Grab a pencil and lightly mark one slash (/) at commas and soft line breaks, and two slashes (//) at periods and stanza gaps. Whether you read with your own voice or program phrases on a speech device, scoop three or four words together instead of chopping one word at a time. Rehearsing once for accuracy, once for smooth phrasing, and once for mood makes both prose stories and poems come alive.",
    transfer: {
      setting: "Classroom poetry café rehearsal",
      prompt: "Priya is practicing a gentle two-stanza bedtime poem about fireflies to share aloud with classmates. On her first try, she reads every word evenly like a grocery list. What change on her second reading will make the poem sound right?",
      choices: [
        "Read every line in a loud booming voice with no pauses between stanzas",
        "Group phrases smoothly with a soft, calm tone and pause gently at the end of Stanza 1 before starting Stanza 2",
        "Turn the poem into prose by skipping every rhyming word at the end of the lines",
      ],
      correct: 1,
    },
    show: {
      prompt: "Compare how a practiced reader performs 'Autumn Kite' (prose) versus 'Pine Wind' (poetry) from the stimulus. Which statement captures the difference accurately?",
      choices: [
        "Both should be read in the exact same monotone voice without noticing punctuation or line breaks",
        "'Autumn Kite' uses stanza breaks between every word, while 'Pine Wind' uses dialogue quotation marks",
        "'Autumn Kite' uses lively dialogue expression and sentence punctuation, while 'Pine Wind' highlights soft rhythm, rhyme, and a clear pause between its two stanzas",
      ],
      correct: 2,
      rubric: {
        what: "reading Grade 3 prose and poetry accurately with fitting phrasing and expression across practice readings",
        notYet: "Reads word by word in a flat tone without adjusting for punctuation, dialogue cues, or stanza breaks.",
        partly: "Uses accurate expression on dialogue or punctuation and needs one cue to adjust phrasing across poetic stanzas.",
        yes: "Adjusts phrasing, pauses, and expression purposefully for prose and poetry across self-paced practice readings.",
      },
    },
  },

  "ccss.ela.3.rf.4c": {
    materials: "Self-Check Repair Card (Stop -> Check Context -> Fix Word -> Reread Idea) and homograph sentence strips",
    stimulus:
      "Grandpa's Clock Shop\nBefore closing the shop, Grandpa had to wind the brass mantel clock with a tiny brass key. Outside, a cool autumn wind rattled the glass door. Near the back workbench, a neat red bow sat atop a wrapped parcel while a wooden violin bow leaned beside a jar of rosin.",
    teach:
      "Fluent third-grade readers do not just fix a mispronounced word—they fix understanding! Whenever a sentence suddenly sounds odd or confusing, hit pause right away. Check the surrounding context clues, adjust how you read the tricky word (especially homographs spelled alike such as 'wind' or 'bow', or lookalikes like 'desert' and 'dessert'), and reread the whole sentence so the entire idea clicks back into focus.",
    guided: {
      prompt: "While reading 'Grandpa's Clock Shop', a reader first says 'wind' (like blowing air) in 'Grandpa had to wind the brass mantel clock with a tiny brass key.' How do context clues help repair BOTH the word and the meaning?",
      choices: [
        "Keep saying blowing air and assume Grandpa blew breath on the clock",
        "Skip the word 'wind' and keep reading to the next paragraph without stopping",
        "Notice 'with a tiny brass key', switch to 'wind' (rhymes with 'find'), and reread to understand he is turning the clock's key",
      ],
      correct: 2,
      hint: "Look at what Grandpa is holding in his hand—a tiny brass key—and think what action goes with a clock key.",
    },
    practice: {
      prompt: "Read this sentence aloud: 'Camels travel for miles across the rocky desert without drinking.' Suppose a reader accidentally reads 'dessert' (sweet treat). What shows a full repair of both word and understanding?",
      choices: [
        "Noticing 'camels' and 'rocky' do not fit cake, rereading 'desert' (dry sandy land), and explaining that camels cross dry land without water",
        "Deciding the story must be about camels walking over giant chocolate cakes",
        "Correcting 'desert' out loud once and still thinking the sentence is about after-dinner sweets",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each context sentence to the repaired pronunciation and meaning of its homograph.",
      pairs: [
        ["'Please do not tear the map along the crease.'", "tear (rhymes with 'bear') — rip paper"],
        ["'A happy tear rolled down Grandma's cheek.'", "tear (rhymes with 'hear') — drop from the eye"],
        ["'Actors took a deep bow after the final curtain.'", "bow (rhymes with 'cow') — bend forward in thanks"],
        ["'A wooden violin bow leaned beside a jar of rosin.'", "bow (rhymes with 'go') — horsehair stick for strings"],
      ],
    },
    check: {
      prompt: "After fixing one misread word in a tricky paragraph, why should a reader reread the full sentence instead of jumping straight ahead?",
      choices: [
        "Because teachers require every student to read every sentence twice even when clear",
        "Because rereading lets you confirm the repaired word fits smoothly and rebuilds the complete meaning of the idea",
        "Because rereading changes all the nouns in the sentence into verbs",
      ],
      correct: 1,
    },
    reteach:
      "Keep the four-step Repair Card beside your book: (1) Clunk Alert—notice the exact moment a sentence stops making sense; (2) Look Around—read the clues right before and after the confusing word; (3) Fix the Word—test another pronunciation or look closer at the middle letters; (4) Say the Meaning—reread the sentence smoothly and explain what it actually tells you in your own words.",
    transfer: {
      setting: "Science lab procedure card",
      prompt: "During an experiment, Devon reads: 'Carefully poor warm water into the clear beaker,' pauses because 'poor warm water' makes no sense, and rereads 'pour warm water.' What corrected meaning does he now follow?",
      choices: [
        "He looks for a beaker filled with cold muddy puddles",
        "He stops the experiment because the water does not have enough money",
        "He steadily tips and flows warm water into the clear beaker",
      ],
      correct: 2,
    },
    show: {
      prompt: "Look at the final sentence of 'Grandpa's Clock Shop': 'a neat red bow sat atop a wrapped parcel while a wooden violin bow leaned beside a jar of rosin.' If a reader first got confused thinking both bows were tied ribbons, how do they repair understanding?",
      choices: [
        "Link 'parcel' to ribbon bow and 'violin' plus 'rosin' to musical bow to clarify both items",
        "Read the second 'bow' to rhyme with 'cow' and picture the wooden violin bending forward",
        "Assume the author printed 'bow' twice by mistake and skip the word 'violin' altogether",
      ],
      correct: 0,
      rubric: {
        what: "monitoring for meaning, using context to self-correct words and ideas, and restating the repaired meaning",
        notYet: "Continues reading past a clear meaning breakdown without pausing, rereading, or checking context clues.",
        partly: "Catches and fixes a misread word using context and needs one prompt to restate the corrected idea.",
        yes: "Monitors understanding, repairs both word recognition and meaning by rereading, and restates the clarified idea.",
      },
    },
  },

  // =========================================================================
  // INFORMATIONAL TEXT (9 skills)
  // =========================================================================

  "ccss.ela.3.ri.1": {
    materials: "highlighter tape strips, Proof-Pointer cards ('The text explicitly states...'), and Grade 3 science fact sheets",
    stimulus:
      "How Beavers Engineer Ponds\nBeavers are skilled builders whose orange front teeth never stop growing, so chewing tough saplings keeps their teeth trimmed and sharp. When danger nears, a beaver slaps its wide, flat tail against the water with a loud crack to warn family members to dive. Their dome-shaped stick lodges sit in deep water with hidden underwater entrances that keep hungry foxes outside. The calm ponds formed behind beaver dams also create shelter for frogs, turtles, and nesting ducks.",
    teach:
      "In informational reading, strong answers never rely on guesses from memory—they point straight back to the exact sentence in the text that proves them! When you answer a question about 'How Beavers Engineer Ponds', highlight or quote the exact line that backs up your answer. Just as importantly, if a claim sounds tempting yet the passage actually contradicts it or leaves it out, use the text's exact words to reject or revise that claim.",
    guided: {
      prompt: "According to 'How Beavers Engineer Ponds', how does a beaver alert its family when a predator comes close, and which sentence proves it?",
      choices: [
        "It slaps its wide, flat tail on the water—proven by 'a beaver slaps its wide, flat tail against the water with a loud crack to warn family members to dive'",
        "It whistles softly from inside its lodge—proven by 'dome-shaped stick lodges sit in deep water'",
        "It splashes pebbles with its sharp front teeth—proven by 'chewing tough saplings keeps their teeth trimmed'",
      ],
      correct: 0,
      hint: "Look closely at the second sentence of the passage for the exact action that warns family members.",
    },
    practice: {
      prompt: "A classmate claims, 'Beavers build stick lodges with wide front doors on dry grassy hills.' How does the text show this claim is unsupported?",
      choices: [
        "The text explains that beavers stop building wooden stick lodges once winter arrives",
        "The text states lodges 'sit in deep water with hidden underwater entrances' instead",
        "The text notes that only pond frogs and turtles shelter inside dry hillside lodges",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each factual question about beavers to the exact text evidence from the passage that settles it.",
      pairs: [
        ["Why do beaver teeth stay trimmed?", "'chewing tough saplings keeps their teeth trimmed and sharp'"],
        ["How do lodges block out foxes?", "'hidden underwater entrances that keep hungry foxes outside'"],
        ["How do beaver dams help other animals?", "'calm ponds... create shelter for frogs, turtles, and nesting ducks'"],
        ["What sounds a danger alarm?", "'slaps its wide, flat tail against the water with a loud crack'"],
      ],
    },
    check: {
      prompt: "Another reader writes: 'Chewing saplings makes a beaver's front teeth fall out.' Which revision aligns directly with the passage?",
      choices: [
        "Beaver teeth are soft and can only chew wet mud instead of wood",
        "Beaver teeth stop growing in winter so beavers eat only fish",
        "Beaver teeth never stop growing, and chewing tough saplings actually keeps them trimmed and sharp",
      ],
      correct: 2,
    },
    reteach:
      "Use the Finger-on-the-Fact check before choosing any answer: place a real strip of colored tape directly under the words in the passage that answer the question. If your tape cannot land on a real sentence supporting the idea—or if the taped sentence says the opposite—stop and revise right away! Treating the passage like a witness stand keeps every informational answer rock-solid.",
    transfer: {
      setting: "Aquarium penguin fact card",
      prompt: "An exhibit sign reads: 'Emperor penguins huddle in tight circles during Antarctic blizzards and take turns shifting from the chilly outer rim to the warm center.' A visitor says, 'Only the biggest penguins stand in the warm middle.' What does the text prove?",
      choices: [
        "The sign contradicts it by stating penguins 'take turns shifting' into the warm center",
        "The sign confirms it because larger penguins are stronger during Antarctic blizzards",
        "The sign never mentions penguins huddling together to stay warm in cold weather",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which answer accurately uses text evidence from 'How Beavers Engineer Ponds' to explain how beaver dams affect nearby wildlife?",
      choices: [
        "Beaver dams dry up local streams so ducks must fly to another state",
        "Beaver dams create calm ponds that provide shelter for frogs, turtles, and nesting ducks, as stated in the final sentence",
        "Beaver dams invite hungry foxes straight into the dry lodge doorway, as stated in the first sentence",
      ],
      correct: 1,
      rubric: {
        what: "answering informational questions with direct text evidence and revising unsupported claims",
        notYet: "Answers from background guesses without pointing to or checking a supporting sentence in the passage.",
        partly: "Gives a generally accurate fact from the passage and needs a cue to highlight or quote the exact proof sentence.",
        yes: "Points straight to exact supporting sentences to answer questions and revises claims that clash with the text.",
      },
    },
  },

  "ccss.ela.3.ri.10": {
    materials: "independent-reading checklist (Scan Features -> Track Structure -> Check Bold Terms -> Summarize) and self-paced Grade 3 nonfiction texts",
    stimulus:
      "Cooking with Sunlight: Solar Box Ovens\nHow Reflectors Capture Heat\nA solar box oven warms food using pure sunlight instead of firewood or electricity. Aluminum foil flaps act as reflectors, bouncing extra sunbeams through a clear glass lid onto a dark metal pot. Inside the cardboard walls, layers of crumpled newspaper provide insulation—material that slows heat from escaping back into cool air.\n\nOperating Steps\n1. Set the oven on flat ground away from tree shadows.\n2. Tilt the foil flaps until sunlight shines evenly across the dark pot.\n3. Rotate the box gently every thirty minutes to follow the sun's path across the sky.",
    teach:
      "Reading informational texts at the top of the Grades 2–3 band means putting ALL your nonfiction tools together independently at your own steady pace. Before you dive in, preview the title, subheadings, bold glossary words, and numbered lists to map how the author built the text. In 'Cooking with Sunlight: Solar Box Ovens', notice how Section 1 explains the science behind reflectors and insulation, while Section 2 shifts to numbered operating steps—using both halves together unlocks the whole technical topic.",
    guided: {
      prompt: "Using the subheading and bold term in Section 1 of 'Cooking with Sunlight: Solar Box Ovens', what is the job of 'insulation' inside the oven walls?",
      choices: [
        "It reflects sunbeams outward away from the glass lid",
        "It slows trapped heat from escaping back out into the cool air",
        "It turns cardboard boxes into shiny aluminum metal",
      ],
      correct: 1,
      hint: "Read the definition right after the dash following the bold word 'insulation'.",
    },
    practice: {
      prompt: "Look at the numbered 'Operating Steps' section independently. Why must a cook perform Step 3 ('Rotate the box gently every thirty minutes')?",
      choices: [
        "To shake crumpled newspaper loose from the cardboard walls",
        "To let cold wind blow under the clear glass cover",
        "To keep the foil flaps aimed at the sun as its position moves across the sky",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each text feature or structure element in 'Cooking with Sunlight: Solar Box Ovens' to how it supports independent comprehension.",
      pairs: [
        ["Subheading: 'How Reflectors Capture Heat'", "Signals that this section explains the science behind warming food"],
        ["Bold word with dash: 'insulation—material that...'", "Defines a key technical science term right inside the text"],
        ["Numbered list under 'Operating Steps'", "Shows actions that must happen in clear sequential order"],
        ["Mention of 'dark metal pot' under clear glass", "Explains which parts inside the box absorb and hold sunlight"],
      ],
    },
    check: {
      prompt: "How did the author organize the two sections of 'Cooking with Sunlight: Solar Box Ovens'?",
      choices: [
        "Section 1 explains how the oven's scientific parts trap heat, and Section 2 gives step-by-step directions for using it",
        "Both sections tell fictional stories about campers eating soup",
        "Section 1 lists steps out of order, and Section 2 defines every type of firewood",
      ],
      correct: 0,
    },
    reteach:
      "When a science, history, or technical text feels dense, slow down and run your three-stop Independent Reader Map without waiting for prompts. Stop 1: Read the title and subheadings to name what each chunk covers. Stop 2: Pause at bold or dashed subject terms and restate them in plain everyday words. Stop 3: Check whether the section explains causes, compares ideas, or lists steps, then summarize the whole page in two clean sentences.",
    transfer: {
      setting: "Museum history display brochure",
      prompt: "On your own at a museum, you open a challenging folder titled '1860 Pony Express: Mail Across the Plains' with subheadings 'Relay Stations', 'Bold Term: Mochila (leather saddlebag)', and a route map. Which independent approach helps you master it best?",
      choices: [
        "Skip the subheadings and route map so you look only at the closing sentence",
        "Preview subheadings, unpack 'mochila', and link the map to relay stations",
        "Memorize the date 1860 without reading how the relay stations functioned",
      ],
      correct: 1,
    },
    show: {
      prompt: "Putting both sections of 'Cooking with Sunlight: Solar Box Ovens' together, which explanation shows complete independent comprehension of the whole text?",
      choices: [
        "Solar ovens burn dry newspapers under glass so tree shadows stay warm during winter",
        "Solar ovens run indoors using wall electricity to heat shiny aluminum foil lids",
        "Reflectors aim sun onto a dark pot, insulation holds heat, and rotating tracks the sun",
      ],
      correct: 2,
      rubric: {
        what: "independently reading high-band Grade 3 informational texts using text features and structure for full comprehension",
        notYet: "Skips subheadings, bold definitions, or numbered steps and recalls only disconnected words from the passage.",
        partly: "Uses one text feature independently and needs a brief reminder to connect science ideas with procedural steps.",
        yes: "Independently navigates features, bold technical terms, and text structure at a steady pace to show full comprehension.",
      },
    },
  },

  "ccss.ela.3.ri.2": {
    materials: "Tabletop Main-Idea Graphic Organizer (Tabletop = Main Idea; Four Table Legs = Key Supporting Details) and highlighters",
    stimulus:
      "Rooftop Gardens Help Busy Cities\nUrban rooftop gardens solve several tough city problems at once. Deep trays of garden soil soak up heavy rainstorms so street drains do not flood sidewalks below. Broad green leaves shade dark tar roofs, keeping apartment buildings cooler during July heat waves. Those sunny beds also grow fresh herbs and tomatoes while giving traveling bumblebees safe resting spots high above traffic.",
    teach:
      "A text's main idea is the single big takeaway that covers the WHOLE paragraph or passage—like the flat top of a sturdy table. Key details are the strong legs that hold that tabletop up! In third grade, listing details is only step one; you also explain HOW each detail backs up the main idea. In 'Rooftop Gardens Help Busy Cities', soaking up rain, cooling hot roofs, growing produce, and sheltering bees each prove a different way rooftop gardens solve city problems.",
    guided: {
      prompt: "Which statement captures the MAIN IDEA of 'Rooftop Gardens Help Busy Cities'?",
      choices: [
        "Bumblebees like resting on sunny leaves high above busy traffic",
        "Apartment buildings often have dark tar roofs during summer",
        "Urban rooftop gardens help cities by solving multiple practical problems at once",
      ],
      correct: 2,
      hint: "Choose the big umbrella idea that covers rain, summer heat, food, AND bees—not just one of them.",
    },
    practice: {
      prompt: "How does the key detail 'Deep trays of garden soil soak up heavy rainstorms so street drains do not flood sidewalks below' hold up the passage's main idea?",
      choices: [
        "It gives concrete proof of one real city problem—storm flooding—that rooftop gardens help solve",
        "It explains why dark tar roofs are better than garden soil during July",
        "It proves that apartment buildings do not need sidewalks outside",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each key detail from 'Rooftop Gardens Help Busy Cities' to how it backs up the main idea.",
      pairs: [
        ["Soil soaks up heavy rainstorms", "Shows how rooftop gardens reduce city street flooding"],
        ["Leaves shade dark tar roofs", "Shows how rooftop gardens cool hot city buildings"],
        ["Sunny beds grow herbs and tomatoes", "Shows how rooftop gardens supply fresh local food"],
        ["Flowers offer resting spots for bumblebees", "Shows how rooftop gardens support urban pollinators"],
      ],
    },
    check: {
      prompt: "Suppose an author thought about adding one new sentence to this passage. Which sentence would NOT support the main idea?",
      choices: [
        "Rooftop plants also help filter dust out of city air",
        "Many historic apartment lobbies feature brass mailboxes beside the elevator",
        "Garden soil shields roof surfaces from cracking in harsh sunlight",
      ],
      correct: 1,
    },
    reteach:
      "Draw a simple tabletop with four legs on your paper. Write the big idea across the tabletop ('Rooftop gardens solve several city problems'), then write one key detail down each leg. Now test every leg with a 'Because' bridge: 'This detail holds up the main idea BECAUSE ___.' If a sentence is just an interesting extra fact about elevators or roofs that cannot finish the 'because' bridge, it is not a supporting leg!",
    transfer: {
      setting: "Nature club wildlife article",
      prompt: "A club article states: 'Barn owls are valuable neighbors on grain farms. A single owl family hunts hundreds of field mice each season, protecting stored corn without chemical sprays. Owls also nest quietly inside rafters without disturbing livestock.' Which statement identifies the main idea and explains how one detail backs it up?",
      choices: [
        "Main idea: Corn grows tall in summer; supported by barn rafters being made of wood",
        "Main idea: Chemical sprays cost money; supported by owls sleeping all winter",
        "Main idea: Barn owls benefit grain farms; supported by owls eating hundreds of crop-damaging mice naturally",
      ],
      correct: 2,
    },
    show: {
      prompt: "Which summary accurately states the main idea of 'Rooftop Gardens Help Busy Cities' AND explains how two key details uphold it?",
      choices: [
        "The main idea is that rooftop gardens solve multiple city problems—shown by soil soaking up storm rain to prevent flooding and leafy plants shading roofs to cool buildings",
        "The main idea is that tomatoes grow red in July—shown by rainstorms soaking street drains and bees flying over traffic",
        "The main idea is that dark tar roofs look neat—shown by apartments having deep trays of soil",
      ],
      correct: 0,
      rubric: {
        what: "determining an informational text's main idea, recounting key details, and explaining how details support it",
        notYet: "Picks one narrow detail as the main idea or lists facts without explaining how they back up the big point.",
        partly: "States the main idea accurately and needs one cue to explain how specific key details hold it up.",
        yes: "Determines the main idea accurately, recounts key details, and clearly explains how each detail supports the main idea.",
      },
    },
  },

  "ccss.ela.3.ri.3": {
    materials: "cause-effect arrow cards (Because / As a result) and time-sequence link strips (First / Over time / Finally)",
    stimulus:
      "How Ocean Waves Craft Sea Glass\nFirst, broken pieces of glass bottles wash into coastal surf with razor-sharp edges. Over many years, rolling waves tumble each shard against coarse sand and pebbles. Because the grit acts like steady natural sandpaper, the jagged corners slowly wear down into smooth, frosted ovals. Finally, high winter tides toss the finished sea glass onto the shore where beachcombers find it.",
    teach:
      "Science processes, historical timelines, and how-to steps do not sit in random piles—they link together through time, sequence, and cause and effect! Time and sequence words ('first', 'over many years', 'next', 'finally') tell the order events unfold. Cause-and-effect words ('because', 'so', 'as a result') explain WHY one event triggers another. Naming whether a link shows sequence or cause-and-effect—and pointing to the clue words—proves you understand the whole chain.",
    guided: {
      prompt: "In 'How Ocean Waves Craft Sea Glass', why do sharp glass edges turn into smooth, frosted ovals, and which signal word reveals the cause-and-effect link?",
      choices: [
        "Coarse sand rubs against the tumbling shards like natural sandpaper—revealed by the signal word 'Because'",
        "High winter tides freeze the glass overnight—revealed by the signal word 'Finally'",
        "Beachcombers polish the broken bottles on shore—revealed by the signal word 'First'",
      ],
      correct: 0,
      hint: "Look at the third sentence for the word that tells WHY the jagged corners wear smooth.",
    },
    practice: {
      prompt: "Look at the opening sentence ('First, broken pieces... wash into coastal surf') and the closing sentence ('Finally, high winter tides toss the finished sea glass onto the shore'). How are those two parts connected?",
      choices: [
        "They compare two different beaches on opposite sides of the ocean",
        "They mark the beginning and end of a time sequence, signaled by 'First', 'Over many years', and 'Finally'",
        "They show that high winter tides cause glass bottles to break in factories",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each link from 'How Ocean Waves Craft Sea Glass' into its exact role in the sequence or cause-and-effect chain.",
      pairs: [
        ["'First, broken pieces of glass wash into coastal surf'", "Sequence start (Step 1)"],
        ["'Coarse sand and pebbles rub against tumbling shards'", "Cause (what makes the change happen)"],
        ["'Sharp corners wear down into smooth, frosted ovals'", "Effect (the result of rubbing)"],
        ["'Finally, high tides toss finished sea glass ashore'", "Sequence ending (Final step)"],
      ],
    },
    check: {
      prompt: "Read this historical chain: 'In October 1861, workers finished stringing telegraph wires from Missouri to California. As a result, news traveled coast to coast in minutes instead of ten days, and the Pony Express closed two days later.' Which label and justification fit the link between finishing the wires and the Pony Express closing?",
      choices: [
        "Comparison—because both used wooden horses along mountain trails",
        "Random detail—because the two events happened in different centuries",
        "Cause and effect—signaled by 'As a result', because instant telegraph messages removed the need for mail riders",
      ],
      correct: 2,
    },
    reteach:
      "Place two paper cards on the desk: a Clock card for Sequence ('What happened first, next, and last?') and a Domino card for Cause and Effect ('What pushed the next domino over?'). On 'How Ocean Waves Craft Sea Glass', line up the Clock steps across the top ('First -> Over many years -> Finally'), then stand two Dominoes in the middle: 'Waves rub glass on sand' tips over 'Glass turns frosted and smooth.' Seeing both cards separates WHEN from WHY immediately.",
    transfer: {
      setting: "Art room pottery kiln guide",
      prompt: "A studio guide explains: 'First, shape damp clay into a bowl and let it air-dry for five days. Next, place it in the kiln. Because trapped moisture turns into expanding steam at high heat, baking wet clay causes the bowl to crack.' Which relationship connects trapped moisture and a cracked bowl?",
      choices: [
        "Cause and effect—signaled by 'Because' and 'causes', showing expanding steam cracks wet clay",
        "Sequence only—showing that cracking happens before shaping the damp clay",
        "Comparison—showing that clay bowls are heavier than paper cups",
      ],
      correct: 0,
    },
    show: {
      prompt: "Explain how the rolling ocean waves (Sentence 2), the sandpaper action of grit (Sentence 3), and smooth sea glass washing ashore (Sentence 4) link together using time and cause-effect words.",
      choices: [
        "First sea glass washes ashore, which causes bottles to break and finally turns pebbles into sand",
        "Over many years, waves tumble shards through sand; because grit wears down sharp edges, smooth ovals form and finally wash ashore on winter tides",
        "Because winter tides happen before bottles break, beachcombers toss smooth pebbles back into the surf",
      ],
      correct: 1,
      rubric: {
        what: "describing and labeling time, sequence, and cause-effect relationships across science, history, or technical steps",
        notYet: "Recalls events out of order or treats a cause-and-effect relationship as unrelated facts.",
        partly: "Uses sequence or cause-effect language accurately and needs a prompt to justify the label with signal words.",
        yes: "Accurately describes chains with time, sequence, and cause-effect words and justifies each relationship label.",
      },
    },
  },

  "ccss.ela.3.ri.4": {
    materials: "Two-Column Word Wall (General Academic Words / Subject-Domain Words), highlighter strips, and science mini-texts",
    stimulus:
      "Inside a Coral Reef Habitat\nA coral reef is a bustling ocean habitat built by thousands of tiny soft-bodied animals called polyps. Each polyp forms a hard limestone cup around itself; over centuries, stacked cups build tall reef ridges. Marine biologists observe reefs carefully to see how colorful fish camouflage themselves among coral branches and to record when warm-water bleaching events occur.",
    teach:
      "Informational texts pack two special kinds of vocabulary side by side. General academic words—like 'observe', 'compare', and 'occur'—show up across math, science, reading, and history. Domain-specific words—like 'habitat', 'polyp', and 'camouflage'—belong especially to one subject area. Telling which kind a word is AND using the author's clues right in the paragraph helps you unpack complex Grade 3 topics cleanly.",
    guided: {
      prompt: "In 'Inside a Coral Reef Habitat', what does the domain-specific science word 'polyp' mean, and what clue tells you?",
      choices: [
        "A bright tropical fish that swims rapidly—shown by 'colorful fish'",
        "A tiny soft-bodied reef-building animal—shown by 'tiny soft-bodied animals called polyps'",
        "A tall curved sailing vessel—shown by 'tall reef ridges'",
      ],
      correct: 1,
      hint: "Look right in front of the word 'polyps' in the very first sentence for an inline definition.",
    },
    practice: {
      prompt: "Look at the word 'occur' in the final sentence ('record when warm-water bleaching events occur'). What does 'occur' mean here, and which kind of word is it?",
      choices: [
        "To build a limestone wall—domain-specific marine biology word",
        "To swim beneath branches—domain-specific marine biology word",
        "To happen or take place—general academic word used across many school subjects",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Sort each vocabulary word from 'Inside a Coral Reef Habitat' into its word category and passage meaning.",
      pairs: [
        ["polyp", "Domain-specific word: tiny reef-building animal"],
        ["occur", "General academic word: happen or take place"],
        ["habitat", "Domain-specific word: natural home of plants and animals"],
        ["observe", "General academic word: watch carefully to gather facts"],
      ],
    },
    check: {
      prompt: "Using the sentence 'see how colorful fish camouflage themselves among coral branches', what does 'camouflage' mean, and which category fits it best?",
      choices: [
        "Blend in with surroundings to stay hidden—domain-specific life-science word",
        "Count branches accurately—general academic math word",
        "Warm up ocean water—domain-specific weather word",
      ],
      correct: 0,
    },
    reteach:
      "Test any bold or unfamiliar word with the Two-Classroom Rule! Ask: 'Would I hear this word in math, history, AND reading class—like observe, compare, or occur?' If yes, place it in the General Academic column. Ask next: 'Does this word belong mostly to one subject—like polyp or habitat in science?' If yes, place it in the Subject-Domain column. Then underline the exact definition, example, or action clue in the sentence to seal its meaning.",
    transfer: {
      setting: "Geography textbook chapter",
      prompt: "A geography page reads: 'Compare the coastline of Florida—a peninsula surrounded by water on three sides—with the coastline of an island.' Which classification and meaning are accurate?",
      choices: [
        "'Compare' is a geography-only term for coastal water; 'peninsula' is general academic",
        "'Compare' is general academic (find likenesses/differences); 'peninsula' is domain (water on three sides)",
        "Both 'compare' and 'peninsula' are domain-specific science words naming tall mountain peaks",
      ],
      correct: 1,
    },
    show: {
      prompt: "Which statement accurately classifies AND defines BOTH 'habitat' and 'observe' as used in 'Inside a Coral Reef Habitat'?",
      choices: [
        "Both are domain-specific words that name kinds of coral skeletons",
        "'Habitat' is a general academic word meaning to watch closely, and 'observe' is a science word naming an ocean reef",
        "'Habitat' is a domain-specific science word meaning a living environment, and 'observe' is a general academic word meaning to study closely",
      ],
      correct: 2,
      rubric: {
        what: "determining meanings of general academic and domain-specific words in context and distinguishing the two types",
        notYet: "Confuses general academic words with domain-specific terms or guesses meanings without citing text clues.",
        partly: "Determines word meanings from context accurately and needs one cue to classify academic versus domain-specific.",
        yes: "Determines exact passage meanings, cites the context clue used, and accurately classifies academic versus domain-specific words.",
      },
    },
  },

  "ccss.ela.3.ri.5": {
    materials: "simulated research webpage cards (Search Bar, Tabs, Sidebars, Hyperlinks) and topic-question strips",
    stimulus:
      "Monarch Butterfly Research Page\n[ Search Box ]   Tabs: | Life Cycle | Migration Map | Milkweed Plants |\nMain Article: Each autumn, monarch butterflies travel up to 3,000 miles southward. Select [Overwintering Forests] to read about roosting fir trees in Mexico, or select [Chrysalis Stage] to inspect metamorphosis photos.\nSidebar — Quick Facts:\n• Wingspan: 3.5 to 4 inches\n• Caterpillar Diet: Milkweed leaves only\n• Defense: Bitter taste warns away birds",
    teach:
      "Skilled researchers do not scroll aimlessly through ten whole pages to find one answer—they use text features and digital search tools strategically! Headings and navigation tabs sort broad subtopics, sidebars pack key numbers and quick facts cleanly off to the side, hyperlinks jump straight to deeper connected pages, and sharp search key words narrow down a whole database. Choosing the right tool first saves energy and leads straight to reliable facts.",
    guided: {
      prompt: "You need to find out what monarch caterpillars eat without reading every tab. Which feature on the 'Monarch Butterfly Research Page' leads straight to the answer?",
      choices: [
        "The [Overwintering Forests] hyperlink in the main article",
        "The 'Migration Map' navigation tab at the top",
        "The 'Quick Facts' sidebar, which lists 'Caterpillar Diet: Milkweed leaves only'",
      ],
      correct: 2,
      hint: "Scan the compact bulleted panel on the side that groups diet, wingspan, and defense facts.",
    },
    practice: {
      prompt: "Your report question asks: 'What kinds of trees do monarchs rest on during winter in Mexico?' Which link path on the research page takes you directly there?",
      choices: [
        "Select the [Overwintering Forests] hyperlink inside the main article",
        "Select the [Chrysalis Stage] hyperlink to inspect metamorphosis photos",
        "Read only the wingspan bullet inside the Quick Facts sidebar",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each research question about monarchs to the exact tool or feature on the webpage that answers it directly.",
      pairs: [
        ["How wide are a monarch's wings?", "Sidebar — Quick Facts"],
        ["Which route do monarchs fly across North America?", "Tab: Migration Map"],
        ["What happens inside a green chrysalis?", "Hyperlink: [Chrysalis Stage]"],
        ["How can schools grow food for monarch larvae?", "Tab: Milkweed Plants"],
      ],
    },
    check: {
      prompt: "Suppose you want to use the Search Box to investigate why birds avoid eating monarch butterflies. Which search key words are sharpest and most relevant?",
      choices: [
        "pretty orange flying bugs",
        "monarch butterfly bitter taste birds",
        "every insect living in summer gardens",
      ],
      correct: 1,
    },
    reteach:
      "Before clicking or reading, turn your research question into two or three laser-focused key words—drop small filler words like 'the', 'about', or 'really'. Then check the webpage's signposts in this order: (1) Does a Sidebar already hold my exact quick fact? (2) Does a Navigation Tab match my broad topic? (3) Does an underlined Hyperlink point directly to my specific subtopic? Picking the right signpost takes you straight to the proof.",
    transfer: {
      setting: "Digital kids encyclopedia on volcanoes",
      prompt: "You are researching how melted lava cools into solid black basalt rock. On a volcano research site with tabs 'Famous Eruptions', 'Inside a Volcano', 'Volcanic Rocks', and a Search Box, which plan works best?",
      choices: [
        "Click the 'Famous Eruptions' tab and read historical eruption dates from ancient Rome",
        "Type only the broad single word 'rock' into the Search Box and scan every entry",
        "Open the 'Volcanic Rocks' tab or search 'lava cools basalt rock' for rock formation facts",
      ],
      correct: 2,
    },
    show: {
      prompt: "A classmate needs BOTH the monarch butterfly's autumn travel distance AND information about metamorphosis stages. Which feature path finds both pieces cleanly?",
      choices: [
        "Check Main Article line 1 for 3,000 miles, then click [Chrysalis Stage] or 'Life Cycle'",
        "Open only the 'Milkweed Plants' tab because all monarch migration facts live there",
        "Type 'animals' into the Search Box and skim through unrelated wildlife articles",
      ],
      correct: 0,
      rubric: {
        what: "selecting relevant search key words, sidebars, tabs, and hyperlinks to locate topic information efficiently",
        notYet: "Selects overly broad search terms or unrelated tabs without connecting the question to webpage signposts.",
        partly: "Uses one text feature such as a sidebar or tab accurately and needs a cue to refine search key words.",
        yes: "Chooses precise key words, sidebars, tabs, and hyperlinks purposefully and explains how the path reaches the answer.",
      },
    },
  },

  "ccss.ela.3.ri.6": {
    materials: "Two-Perspective T-Chart ('Author's Point of View' / 'My Point of View') and opinion-clue highlighters",
    stimulus:
      "Why Every School Needs a Cafeteria Compost Bin\nEvery elementary school ought to place a sturdy compost bin beside the lunch trays. Each week, heaps of apple cores and banana peels head straight to crowded landfills when they could turn into rich soil for school vegetable beds. Although sorting scraps takes two extra minutes of cleanup, teaching students to recycle food waste is well worth that tiny effort.",
    teach:
      "Every informational author looks at a topic from a point of view—and YOU, as a thoughtful Grade 3 reader, have your own point of view too! Strong readers keep those two views cleanly separated. First, hunt for opinion clues in the text ('ought to', 'well worth', 'tiny effort') to state exactly what the author thinks. Next, step back and name your own view—whether you agree, partly agree, or disagree—and point to the exact line in the text that sparked your thinking.",
    guided: {
      prompt: "What is the AUTHOR'S point of view in 'Why Every School Needs a Cafeteria Compost Bin', and which words reveal it?",
      choices: [
        "The author strongly supports school compost bins—revealed by 'ought to' and 'well worth that tiny effort'",
        "The author thinks compost bins waste valuable recess time—revealed by 'two extra minutes'",
        "The author prefers sending apple cores to landfills—revealed by 'crowded landfills'",
      ],
      correct: 0,
      hint: "Check the strong recommending words in the first and last sentences.",
    },
    practice: {
      prompt: "After reading the article, Maya says: 'I agree food scraps should not go to landfills, yet I think two extra cleanup minutes could make students late for lunch recess unless we add a second bin.' Whose view is Maya sharing?",
      choices: [
        "The author's exact stated opinion copied word for word from the final sentence",
        "Her own reader view—distinct from the author, who called cleanup a 'tiny effort'",
        "A dictionary definition explaining how school cafeterias measure recess minutes",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each statement into 'Author's Point of View' (from the article) or 'Reader's Own Point of View'.",
      pairs: [
        ["'Every elementary school ought to place a compost bin beside lunch trays.'", "Author's point of view"],
        ["'Sorting scraps is well worth that tiny effort.'", "Author's point of view"],
        ["'I wonder whether an outdoor bin would work better than one indoors.'", "Reader's own point of view"],
        ["'In my opinion, our class should test composting for one week first.'", "Reader's own point of view"],
      ],
    },
    check: {
      prompt: "Which exact sentence in the article most directly sparks a reader who worries about tight lunchroom schedules?",
      choices: [
        "'Each week, heaps of apple cores and banana peels head straight to crowded landfills.'",
        "'Every elementary school ought to place a sturdy compost bin beside the lunch trays.'",
        "'Although sorting scraps takes two extra minutes of cleanup... it is well worth that tiny effort.'",
      ],
      correct: 2,
    },
    reteach:
      "Fold a sheet of paper down the middle to build a two-side Perspective T-Chart. On the left write 'THE AUTHOR SAYS' and copy only what the printed sentences prove ('Composting is worth two extra cleanup minutes'). On the right write 'MY TAKE' and begin with 'I agree because...' or 'I see it differently because...' Keeping each voice in its own column stops you from accidentally putting your own opinion into the author's mouth.",
    transfer: {
      setting: "Public library quiet-zone flyer",
      prompt: "A library poster argues: 'Every single table in the children's room should remain completely silent so readers can concentrate.' After reading it, Leo thinks one corner table should allow quiet whispers for partner study. Which statement labels both views accurately?",
      choices: [
        "The author backs complete silence everywhere, while Leo backs one low-voice partner table",
        "Both the poster author and Leo agree that readers should chat loudly at every single table",
        "Leo's partner-table idea is the exact view the poster author argued for in the headline",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which response best demonstrates separating an author's view from a reader's own view on 'Why Every School Needs a Cafeteria Compost Bin'?",
      choices: [
        "Saying 'Compost bins always smell awful' and insisting the author wrote that too",
        "Author says composting is worth two minutes; my view agrees, yet adds a park-donation option",
        "Copying only the headline word for word without stating what either side believes",
      ],
      correct: 1,
      rubric: {
        what: "identifying an informational author's point of view and keeping one's own view clearly distinct with text grounding",
        notYet: "Blends personal opinion with the author's view or misstates what the author argues.",
        partly: "States the author's view accurately and needs one prompt to articulate and label a separate personal response.",
        yes: "Clearly labels both the author's view and the reader's own view and cites the exact text line that sparked the reaction.",
      },
    },
  },

  "ccss.ela.3.ri.8": {
    materials: "Logical-Glue Signal Cards (Comparison / Cause-Effect / Sequence) and multi-paragraph highlighters",
    stimulus:
      "Bicycles: Then and Now\nParagraph 1: Early 1870s high-wheel bicycles had one towering front wheel and solid metal rims, whereas modern bicycles use two equal-sized wheels and chain gears for steadier balance.\nParagraph 2: Inventors later added air-filled rubber tires; because air cushions bumps in the road, riders immediately enjoyed smoother, safer trips.\nParagraph 3: Before riding your bike today, first squeeze the tires to check firmness, next test both hand brakes, and finally buckle your helmet strap snugly.",
    teach:
      "Sentences and paragraphs in an informational text are held together by logical glue—and third graders learn to name three powerhouse types! Comparison links show how two things are alike or different ('whereas', 'unlike', 'similarly'). Cause-and-effect links show how one thing triggers another ('because', 'therefore', 'as a result'). Sequence links order steps or events in time ('first', 'next', 'finally'). Spotting the logical glue shows you exactly how the author built each paragraph's meaning.",
    guided: {
      prompt: "What logical connection links the two halves of Paragraph 1 in 'Bicycles: Then and Now', and which signal word reveals it?",
      choices: [
        "Sequence—revealed by the word 'modern'",
        "Comparison—revealed by the contrast signal word 'whereas'",
        "Cause and effect—revealed by the word 'balance'",
      ],
      correct: 1,
      hint: "Notice how Paragraph 1 sets 1870s high-wheel bicycles side by side with modern bicycles.",
    },
    practice: {
      prompt: "Look at Paragraph 2 ('Inventors later added air-filled rubber tires; because air cushions bumps in the road, riders immediately enjoyed smoother, safer trips'). What logical connection binds these ideas?",
      choices: [
        "Comparison—contrasting solid metal bicycle rims with buckled helmet straps",
        "Sequence—listing step-by-step directions for pumping air into a flat tire",
        "Cause and effect—signaled by 'because', showing how air tires made rides smoother",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each part of 'Bicycles: Then and Now' to the logical connection structuring it.",
      pairs: [
        ["Paragraph 1 (1870s high-wheels vs. modern bikes)", "Comparison (signal: 'whereas')"],
        ["Paragraph 2 (air-filled tires -> smoother trips)", "Cause and effect (signal: 'because')"],
        ["Paragraph 3 (pre-ride safety routine)", "Sequence (signals: 'first', 'next', 'finally')"],
        ["Paragraph 1 to Paragraph 2 ('Early 1870s... Inventors later...')", "Chronological time progression"],
      ],
    },
    check: {
      prompt: "Why did the author switch to a sequence connection ('first', 'next', 'finally') in Paragraph 3?",
      choices: [
        "Because Paragraph 3 gives a clear pre-ride safety checklist whose steps make sense in order",
        "Because Paragraph 3 compares bicycles from 1870 with airplanes",
        "Because Paragraph 3 explains why rubber trees grow near the equator",
      ],
      correct: 0,
    },
    reteach:
      "Lay our three Logical-Glue Cards across your desk: Two-Way Arrows for Comparison, Dominoes for Cause-Effect, and Numbered Stepping Stones for Sequence. Read one paragraph and circle its connector word ('whereas', 'because', or 'first/next/finally'). Drop that circled word straight onto its matching card! Naming both the card and the connector word proves you see the exact logical frame holding the sentences together.",
    transfer: {
      setting: "Engineering magazine on bridges",
      prompt: "A bridge article says: 'Wooden bridges often weaken in damp valleys; in contrast, stone arch bridges can stand strong for centuries.' What logical connection links these two clauses, and what signal phrase proves it?",
      choices: [
        "Sequence—proven by the word 'centuries'",
        "Comparison—proven by the signal phrase 'in contrast'",
        "Cause and effect—proven by the word 'valleys'",
      ],
      correct: 1,
    },
    show: {
      prompt: "Which summary accurately maps the logical connections across all three paragraphs of 'Bicycles: Then and Now'?",
      choices: [
        "All three paragraphs use sequence steps to show how to assemble a bicycle wheel",
        "Paragraph 1 uses cause-effect, Paragraph 2 uses sequence, and Paragraph 3 uses comparison",
        "Paragraph 1 uses comparison ('whereas'), Paragraph 2 uses cause-effect ('because'), and Paragraph 3 uses sequence ('first', 'next', 'finally')",
      ],
      correct: 2,
      rubric: {
        what: "naming logical connections (comparison, cause-effect, sequence) between sentences and paragraphs with signal-word proof",
        notYet: "Names facts from a paragraph without identifying how sentences connect logically.",
        partly: "Identifies one logical connection such as sequence and needs a cue to name comparison or cite signal words.",
        yes: "Accurately names comparison, cause-effect, and sequence connections and cites the exact signal words or structure.",
      },
    },
  },

  "ccss.ela.3.ri.9": {
    materials: "Side-by-Side Two-Text Comparison Chart (Important Points / Shared Details / Unique Details) and two colored highlighters",
    stimulus:
      "Text A — Honeybees: Garden Helpers\nHoneybees visit bright blossoms to sip sweet nectar, and fuzzy hairs on their legs pick up golden pollen along the way. As bees travel from flower to flower, they pollinate apple trees, squash vines, and berry bushes so crops grow seeds and fruit. Without honeybees, farm harvests would drop sharply.\n\nText B — Inside the Honeybee Hive\nAfter worker honeybees sip flower nectar, they carry it home to six-sided beeswax cells inside the hive. House bees fan their wings steadily to dry water from the nectar until it thickens into golden honey. Meanwhile, returning scouts perform a figure-eight waggle dance to point sisters toward rich flower patches.",
    teach:
      "Reading TWO informational texts on the exact same topic shows you far more than reading just one! To compare them like a third-grade scholar, check BOTH levels: the most important points (each author's big focus) AND the key details each text includes or leaves out. In our two honeybee passages, both mention sipping flower nectar—yet Text A's details highlight pollinating farm crops outside, while Text B's details zoom inside the hive to explain honey-making and waggle dances.",
    guided: {
      prompt: "What important detail appears in BOTH Text A ('Honeybees: Garden Helpers') and Text B ('Inside the Honeybee Hive')?",
      choices: [
        "House bees fan their wings over six-sided beeswax cells",
        "Scouts perform a figure-eight waggle dance inside the hive",
        "Honeybees visit flowers to sip sweet nectar",
      ],
      correct: 2,
      hint: "Check the opening sentence of Text A and the opening sentence of Text B for the shared action.",
    },
    practice: {
      prompt: "How do the MOST IMPORTANT POINTS of Text A and Text B differ?",
      choices: [
        "Text A focuses on how honeybees help crops grow through pollination, while Text B focuses on teamwork and honey-making inside the hive",
        "Text A argues that honeybees never visit fruit trees, while Text B argues that honeybees live alone",
        "Text A explains winter weather in Antarctica, while Text B explains how to plant squash seeds",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Sort each key detail into whether it appears in Text A only, Text B only, or Both Texts.",
      pairs: [
        ["Honeybees sip nectar from flowers", "Both Text A and Text B"],
        ["Fuzzy leg hairs move pollen among apple and squash blossoms", "Text A only"],
        ["House bees fan wings to thicken nectar inside wax cells", "Text B only"],
        ["Scouts perform a figure-eight waggle dance", "Text B only"],
      ],
    },
    check: {
      prompt: "Look at one detail unique to Text A ('fuzzy hairs on their legs pick up golden pollen') versus one detail unique to Text B ('fan their wings steadily to dry water from the nectar'). How does each unique detail shape its text's big point?",
      choices: [
        "Both details prove that honeybees dislike flying during sunny weather",
        "Text A's pollen detail backs up why crops depend on bees, while Text B's wing-fanning detail backs up how bees turn nectar into stored honey",
        "Text A's detail proves bees make wax cells, while Text B's detail proves squash vines grow underground",
      ],
      correct: 1,
    },
    reteach:
      "Lay Text A on the left of your desk with a yellow highlighter and Text B on the right with a blue highlighter. Highlight shared facts in BOTH colors first—they turn green! Then build a two-row comparison chart: Row 1 compares each author's Big Point ('Helping farms grow crops' vs. 'Working together inside the hive'), and Row 2 lists the different Key Details each author picked to prove that big point.",
    transfer: {
      setting: "Zoo conservation brochures",
      prompt: "Brochure 1 ('Rain Forest Medicines') details how rosy periwinkle and tree bark ingredients help doctors treat illnesses. Brochure 2 ('Layers of the Rain Forest') details how jaguars prowl the dark floor while macaws nest in the high sunlit canopy. How do their important points and key details compare?",
      choices: [
        "Both brochures list identical macaw nesting heights and leave out plant medicines completely",
        "Brochure 1 tells a fictional story about jaguars, while Brochure 2 is a poem about doctors",
        "Both examine rain forests, yet Brochure 1 highlights plant medicines while Brochure 2 highlights animal layers",
      ],
      correct: 2,
    },
    show: {
      prompt: "Which comparison best contrasts BOTH the most important points AND specific key details of Text A and Text B on honeybees?",
      choices: [
        "Both cite nectar, yet Text A highlights crop pollination (leg pollen) while Text B highlights hive work (wax cells, fanning)",
        "Text A and Text B share zero facts because Text A covers orchard ladders while Text B covers dancing bears in winter",
        "Both texts share the exact same big point of teaching backyard gardeners how to build wooden boxes from beeswax cells",
      ],
      correct: 0,
      rubric: {
        what: "comparing and contrasting the most important points and key details of two texts on the same topic",
        notYet: "Summarizes only one text or misses how the two texts' big points and supporting details differ.",
        partly: "Identifies one similarity and one difference between the texts and needs a prompt to tie detail choices to each main point.",
        yes: "Compares and contrasts both important points and specific key details across two texts and explains how different details shape each point.",
      },
    },
  },

  // =========================================================================
  // LITERATURE (9 skills)
  // =========================================================================

  "ccss.ela.3.rl.1": {
    materials: "story-evidence highlighters, Question-and-Proof bookmark cards, and Grade 3 realistic fiction excerpts",
    stimulus:
      "The Brass Compass in the Cedar Chest\nJaden lifted the creaking lid of his grandfather's cedar chest in the attic. Beneath two folded wool blankets, he spotted a small canvas pouch tied with faded green ribbon. Inside rested a brass compass whose needle still swung smoothly north and a postcard dated June 1974 from Maine. Jaden smiled and carried the pouch carefully downstairs to show his grandfather.",
    teach:
      "When you discuss a story in third grade, every answer—and every strong question you ask—connects straight back to the words printed on the page! Referring explicitly to the text means pointing to, highlighting, or quoting the exact sentence that settles a question. Whether you are proving where a character found a hidden keepsake or checking if a classmate's question can actually be verified, the story's own sentences are your courtroom proof.",
    guided: {
      prompt: "Where inside the cedar chest did Jaden discover the canvas pouch, and which sentence in the story backs up your answer?",
      choices: [
        "Under two folded wool blankets—proven by 'Beneath two folded wool blankets, he spotted a small canvas pouch tied with faded green ribbon'",
        "Taped underneath the creaking wooden lid—proven by 'Jaden lifted the creaking lid'",
        "Resting beside a pair of winter boots—proven by 'carried the pouch carefully downstairs'",
      ],
      correct: 0,
      hint: "Look closely at the second sentence of the story for the exact location of the pouch.",
    },
    practice: {
      prompt: "Which question about 'The Brass Compass in the Cedar Chest' CAN be checked and answered directly using sentences in the text?",
      choices: [
        "What flavor of soup did Jaden's grandfather make for dinner that evening?",
        "What date and state appeared on the postcard tucked inside the canvas pouch?",
        "How many rooms did the house have on the second floor?",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each story question to the exact text sentence from 'The Brass Compass in the Cedar Chest' that settles it.",
      pairs: [
        ["Where did Jaden open the cedar chest?", "'Jaden lifted the creaking lid of his grandfather's cedar chest in the attic.'"],
        ["What tied the canvas pouch closed?", "'a small canvas pouch tied with faded green ribbon'"],
        ["Did the brass compass still work?", "'a brass compass whose needle still swung smoothly north'"],
        ["How did Jaden feel about his find?", "'Jaden smiled and carried the pouch carefully downstairs to show his grandfather.'"],
      ],
    },
    check: {
      prompt: "A reader says, 'The old compass was rusted shut and could no longer point north.' How does the story settle that statement?",
      choices: [
        "The story agrees because the postcard was dated June 1974",
        "The story never mentions whether the compass needle moved at all",
        "The story contradicts it directly by stating 'whose needle still swung smoothly north'",
      ],
      correct: 2,
    },
    reteach:
      "Play Text-Detective with two sticky notes: label one 'My Question' and the other 'Exact Line.' First, check whether your question can genuinely be proven inside the four printed sentences—not guessed from imagination. Next, place your finger right on the proving phrase and read those exact words aloud before finalizing your answer. If the proof sits right under your fingertip, your literature answer is airtight.",
    transfer: {
      setting: "Book club table discussion",
      prompt: "In a chapter excerpt, Kira sets her muddy rain boots on a folded newspaper beside the hallway bench so dirt will not stain the wood floor. A partner asks, 'Why did Kira put newspaper under her boots?' Which response gives explicit text proof?",
      choices: [
        "Point directly to the clause 'so dirt will not stain the wood floor' to prove Kira was protecting the floor",
        "Say 'Probably because she wanted to read the comics later' without checking the excerpt",
        "Say 'Because she lost her boots outside in the garden'",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which choice pairs a text-checkable question about 'The Brass Compass in the Cedar Chest' with the exact evidence from the story that settles it?",
      choices: [
        "Question: Who gave Grandfather the cedar chest? Proof: 'he spotted a small canvas pouch'",
        "Question: What two items were inside the canvas pouch? Proof: 'Inside rested a brass compass whose needle still swung smoothly north and a postcard dated June 1974 from Maine'",
        "Question: Why did Jaden climb into the attic? Proof: 'Jaden smiled and carried the pouch carefully downstairs'",
      ],
      correct: 1,
      rubric: {
        what: "asking and answering story questions by citing explicit supporting sentences from the text",
        notYet: "Gives answers or questions unrelated to the printed story without locating supporting lines.",
        partly: "Answers a literal story question accurately and needs one cue to quote or point to the exact proving sentence.",
        yes: "Asks and answers story questions accurately while citing the exact supporting sentences in the text.",
      },
    },
  },

  "ccss.ela.3.rl.10": {
    materials: "independent literature log (Characters / Setting / Problem / Key Shift), sticky tabs, and Grade 3 drama and chapter excerpts",
    stimulus:
      "The Lantern Parade — Act I, Scene 2\nSetting: Community center art room, late afternoon. Gold tissue paper and thin bamboo ribs cover a long table.\nMEI: [Taping a split bamboo rib carefully] If this frame bends before dusk, our crane lantern will sag during the parade!\nDEVON: [Holding out a second bamboo strip] Let's double the spine right here—two thin strips taped together hold twice the weight.\nMEI: [Testing the frame gently and grinning] Solid as a bridge! Now pass the gold tissue paper before the glue dries.",
    teach:
      "Reading stories, dramas, and poetry at the top of the Grades 2–3 band on your own means tracking characters, settings, problems, and shifts steadily at your own pace without waiting for step-by-step prompts. In a drama script like 'The Lantern Parade', combine THREE streams of clues automatically: the Setting note at the top, the speaker names before each colon, and the bracketed stage directions showing actions and expressions. That same self-directed tracking carries you cleanly across full chapter books.",
    guided: {
      prompt: "Read 'The Lantern Parade — Act I, Scene 2' independently. Using both dialogue and stage directions, what problem worries Mei at the start of the scene?",
      choices: [
        "She ran out of gold tissue paper before arriving at the art room",
        "A split bamboo rib might make their crane lantern frame bend and sag before the parade",
        "Devon accidentally spilled glue across the entire community center table",
      ],
      correct: 1,
      hint: "Combine Mei's first bracketed stage direction with her very first spoken line.",
    },
    practice: {
      prompt: "How does Devon help solve the problem in Scene 2, and why does his engineering idea work?",
      choices: [
        "He replaces the crane lantern with a smaller paper boat",
        "He delays the community parade until next Saturday evening",
        "He adds a second bamboo strip to double the spine so the frame supports twice the weight",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each independent reading move to how it sustains understanding across dramas and chapter books.",
      pairs: [
        ["Read the Setting line at the start of a scene", "Establishes where and when the drama takes place"],
        ["Read bracketed stage directions carefully", "Reveals silent character actions, props, and facial expressions"],
        ["Jot a two-word note at the end of each chapter", "Tracks ongoing characters and plot threads across long books"],
        ["Notice speaker labels before colons", "Keeps straight who speaks each line of dialogue"],
      ],
    },
    check: {
      prompt: "How do Mei's feelings shift from the start of Scene 2 to the end, and which details show that change?",
      choices: [
        "From anxious about a weak frame to relieved and proud, shown by grinning and 'Solid as a bridge!'",
        "From frustrated at the start to quitting the crane project and packing away the gold tissue paper",
        "From sleepy and bored at the long table to asking Devon to paint a different animal lantern instead",
      ],
      correct: 0,
    },
    reteach:
      "When you read a harder Grade 3 drama or multi-chapter novel independently, keep a simple four-box sticky note inside the cover: Who, Where, What's Wrong, What Changed. In a drama, never skip the gray words in brackets—they act like the narrator telling you what characters do and feel! Pausing briefly after each scene or chapter to update your four boxes lets you stay completely in charge of long, rich literature at your own pace.",
    transfer: {
      setting: "Independent chapter book reading",
      prompt: "While reading a ten-chapter mystery novel by yourself, you reach Chapter 5 and notice a side character from Chapter 1 reappears carrying a brass key. Which independent habit sustains your comprehension best?",
      choices: [
        "Skip ahead to the final page to see how the book ends right away",
        "Connect the new clue back to what you tracked about that character in Chapter 1 without waiting for a teacher guide",
        "Ignore the character's earlier actions and treat Chapter 5 like an unrelated short story",
      ],
      correct: 1,
    },
    show: {
      prompt: "Which summary demonstrates complete independent comprehension of 'The Lantern Parade — Act I, Scene 2'?",
      choices: [
        "Mei and Devon argue outdoors on a wooden bridge because neither wants to carry gold paper",
        "Mei builds a paper boat alone in the morning after Devon leaves the community art room",
        "In the art room, Mei worries a split rib will sag until Devon doubles the spine to fix it",
      ],
      correct: 2,
      rubric: {
        what: "independently reading high-band Grade 3 dramas, stories, and chapter texts and sustaining full comprehension",
        notYet: "Skips stage directions or loses track of characters and events across scenes or chapters.",
        partly: "Shows clear comprehension of basic dialogue and needs one prompt to integrate stage directions or earlier chapters.",
        yes: "Independently reads high-band Grade 3 literature including drama at a steady pace and demonstrates complete comprehension.",
      },
    },
  },

  "ccss.ela.3.rl.2": {
    materials: "4-Step Story-Arc Sequence Cards (Beginning -> Rising Action -> Turning Point -> Lesson) and fable passages",
    stimulus:
      "The Boastful Jay and the Steady Wren\nEvery crisp October morning, Quiet Wren gathered small pine nuts one by one and tucked them inside a dry oak hollow. Overhead, Boastful Jay laughed while feasting only on ripe blackberry brambles and teased Wren for working so patiently. When an early November ice storm coated every blackberry vine in thick frost, Jay shivered hungry on a bare branch. Wren flew up, shared a generous beakful of stored nuts, and Jay promised never again to mock steady preparation.",
    teach:
      "Fables, folktales, and myths from cultures around the world carry a central message—a life lesson or moral you can take beyond the story! To uncover that central message like a third-grade reader, first recount the key events cleanly in order from beginning to end. Then walk back detail by detail to show HOW those exact events build the lesson: what one character prepared, what crisis struck, and what the ending reveals.",
    guided: {
      prompt: "Which choice recounts the key events of 'The Boastful Jay and the Steady Wren' in accurate chronological order?",
      choices: [
        "Ice storm freezes berries -> Jay mocks Wren -> Wren gathers pine nuts -> Jay shares berries",
        "Wren shares stored nuts -> ice storm hits -> Jay laughs at Wren -> Wren picks ripe berries",
        "Wren stores nuts while Jay mocks -> ice storm hits -> Jay shivers -> Wren shares and Jay learns",
      ],
      correct: 2,
      hint: "Follow the time order across October into November from Wren's early work to Jay's final promise.",
    },
    practice: {
      prompt: "What is the central message or moral of 'The Boastful Jay and the Steady Wren'?",
      choices: [
        "Steady preparation ahead of difficult times pays off, and generosity lifts up others in need",
        "Blackberries taste much sweeter than pine nuts during warm autumn mornings",
        "Smaller birds should always hide inside oak hollows and never talk to neighbors",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each key story detail in 'The Boastful Jay and the Steady Wren' to how it builds the central message.",
      pairs: [
        ["Wren gathers pine nuts patiently every October morning", "Establishes the habit of steady preparation"],
        ["Jay feasts on ripe berries and mocks Wren's work", "Shows careless pride when times are easy"],
        ["November ice storm coats blackberry vines in thick frost", "Tests whether preparation or boasting holds up in hardship"],
        ["Wren shares nuts and Jay vows never to mock preparation", "Delivers the moral through kindness and a changed heart"],
      ],
    },
    check: {
      prompt: "Walk detail by detail: why is the early November ice storm essential to proving the fable's central message?",
      choices: [
        "It shows that oak trees drop all their nuts before October ends",
        "It removes Jay's easy food source so readers see directly why Wren's patient planning mattered",
        "It proves that birds should migrate south before November arrives",
      ],
      correct: 1,
    },
    reteach:
      "Lay four numbered story cards across your desk and retell the folktale aloud—or sequence the cards—before naming any moral. Once the four cards stand in order, point to Card 1 (habit or choice), Card 3 (problem or test), and Card 4 (outcome or change). Ask: 'What lesson did the character learn by walking from Card 1 to Card 4?' Linking the moral straight to those cards keeps your message specific and accurate.",
    transfer: {
      setting: "West African folktale circle",
      prompt: "In a traditional Ghanaian Anansi tale, Anansi tries to hoard all the world's wisdom inside one clay gourd and climb a tall tree alone. Struggling with the gourd tied to his belly, he takes his young son's clever advice, drops the gourd in frustration, and wisdom scatters across the earth for everyone. What central message do those key details build?",
      choices: [
        "Clay gourds break easily whenever anyone climbs up a tall forest tree alone",
        "Young children should stay quiet instead of offering advice to grown-up elders",
        "Wisdom belongs to everyone and grows stronger when shared rather than hoarded",
      ],
      correct: 2,
    },
    show: {
      prompt: "Which answer BOTH recounts 'The Boastful Jay and the Steady Wren' in order AND explains how key details build its central message?",
      choices: [
        "Wren stores nuts, frost ruins berries, and Wren shares—details proving steady preparation pays off",
        "Jay loves sweet berries in November, so Wren stops gathering nuts and flies south for warm weather",
        "The lesson is 'Oak trees grow tall,' proven by Jay laughing from high branches every crisp morning",
      ],
      correct: 0,
      rubric: {
        what: "recounting fables, folktales, or myths in order and explaining how key details build the central message",
        notYet: "Retells events out of order or states a literal topic instead of a central message backed by details.",
        partly: "Recounts events accurately in order and needs a brief prompt to explain how specific details build the moral.",
        yes: "Recounts the story accurately in sequence, states a clear central message, and walks detail by detail to prove it.",
      },
    },
  },

  "ccss.ela.3.rl.3": {
    materials: "Character-Drives-Plot Chain Mat (Trait/Motivation -> Action -> Next Plot Event) and story highlighters",
    stimulus:
      "Elena's Pumpkin Cart\nElena wanted to help her aunt haul heavy sugar pumpkins safely down the cobblestone hill to Saturday's farm stand. Before loading a single pumpkin, cautious Elena knelt beside the wooden push-cart and noticed a loose axle bolt wobbling near the left wheel. Determined not to lose a single squash, she fetched a wrench from the shed, tightened the bolt snugly, and nailed an extra slat across the front rail. Halfway down the bumpy hill, the sturdy cart rolled over a deep rut without tipping, delivering every pumpkin unbruised to the market stall.",
    teach:
      "In great stories, plots do not just happen by accident—characters PUSH the plot forward through their traits, motivations, feelings, and choices! Describing a character in third grade means looking inside at who they are (traits like 'cautious' or 'determined') and what they want (motivations), not just what clothes they wear. Then trace the chain: Elena's caution and determination make her inspect and tighten the loose axle bolt, and THAT exact action causes the cart to cross the deep rut safely!",
    guided: {
      prompt: "Using details from 'Elena's Pumpkin Cart', which description captures Elena's character traits and motivation rather than physical appearance?",
      choices: [
        "Cautious and determined, motivated by hauling her aunt's pumpkins safely",
        "Wearing sturdy blue denim overalls and shiny rubber boots for the market",
        "Taller than the wooden tool shed standing beside her aunt's garden fence",
      ],
      correct: 0,
      hint: "Focus on what Elena feels, wants, and how she behaves before loading the pumpkins.",
    },
    practice: {
      prompt: "How does Elena's action of fetching a wrench, tightening the loose axle bolt, and adding a front rail slat move the story's plot forward?",
      choices: [
        "It makes her miss Saturday's market completely so the stall stays closed",
        "It causes the cart to stay steady over a deep cobblestone rut halfway down the hill so every pumpkin arrives unbruised",
        "It causes the left wheel to fall off before Elena reaches the top of the street",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each story detail from 'Elena's Pumpkin Cart' to its link in the Character-Drives-Plot chain.",
      pairs: [
        ["Cautious and determined", "Character traits"],
        ["Wants to help her aunt haul pumpkins safely to the farm stand", "Character motivation"],
        ["Tightens the loose axle bolt and nails an extra front slat", "Character action"],
        ["Cart crosses a deep rut without tipping; all pumpkins stay unbruised", "Resulting plot event"],
      ],
    },
    check: {
      prompt: "Suppose Elena had been careless and skipped inspecting the push-cart before loading the pumpkins. Based on the text, how would that different trait have changed the plot sequence?",
      choices: [
        "The bumpy cobblestone hill would have smoothed itself out before Saturday morning",
        "The sugar pumpkins would have grown too heavy to lift out of the wooden shed",
        "The loose axle bolt could have given way in the rut, tipping and bruising pumpkins",
      ],
      correct: 2,
    },
    reteach:
      "Draw three linked dominoes on your notebook page: Domino 1 = Inside the Character (Trait + Motivation), Domino 2 = Character's Action, Domino 3 = What Happens Next in the Plot. Fill in Domino 1 with 'cautious + wants safe pumpkins,' tip it into Domino 2 ('checks wheel and tightens bolt'), and watch Domino 3 fall ('cart crosses rut safely'). Seeing the dominoes proves characters make events happen!",
    transfer: {
      setting: "Classroom mystery chapter",
      prompt: "In a mystery novel, curious Sam notices two different ink stamps inside a missing library atlas and decides to ask the retired mail carrier about the older stamp. Because Sam asks that question, the mail carrier recognizes the old town hall mark and points Sam to the attic archive. What moved the plot forward?",
      choices: [
        "Sam's curiosity and decision to ask about the older ink stamp directly led to discovering the attic archive clue",
        "The color of Sam's striped backpack made the atlas appear on the table",
        "A sudden thunderstorm blew the retired mail carrier toward the library",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which statement accurately describes Elena's inner character from 'Elena's Pumpkin Cart' AND explains how her actions drive the sequence of events?",
      choices: [
        "Elena enjoys bright orange autumn vegetables, so the cobblestone path stayed flat and smooth",
        "Cautious, determined Elena tightens the loose bolt and adds a rail, keeping pumpkins safe over a rut",
        "Elena felt too shy to greet Saturday market shoppers, so she kept all the pumpkins inside the shed",
      ],
      correct: 1,
      rubric: {
        what: "describing character traits, motivations, or feelings from text evidence and explaining how actions drive plot events",
        notYet: "Describes surface appearance or lists plot events without connecting them to character traits or actions.",
        partly: "Names a fitting trait or motivation from the text and needs one cue to map how the character's action causes the next event.",
        yes: "Uses text evidence to describe traits, motivations, or feelings and clearly maps how character actions propel the plot.",
      },
    },
  },

  "ccss.ela.3.rl.4": {
    materials: "Figurative-vs-Literal Story Cards, dry-erase meaning mats, and Grade 3 fiction excerpts",
    stimulus:
      "Opening Night on the Gym Stage\nFive minutes before the third-grade chorus stepped out, butterflies danced wildly in Mateo's stomach and his knees felt like wobbly jelly. He smoothed his blue music folder neatly with both hands and whispered his opening line. Once the curtain parted, the stage spotlight felt like a warm golden blanket, and when the final note faded, the packed bleachers burst into thunderous applause.",
    teach:
      "Storytellers love painting feelings and moments with nonliteral language—words and phrases that mean something richer than their exact dictionary definitions! When you read 'butterflies danced wildly in Mateo's stomach' or 'it's raining cats and dogs,' stop and ask: Could this happen literally? No real butterflies are fluttering inside Mateo—the author is helping you feel his nervous flutter before performing. Meanwhile, plain literal details like 'smoothed his blue music folder' mean exactly what the words say.",
    guided: {
      prompt: "In 'Opening Night on the Gym Stage', what does the nonliteral phrase 'butterflies danced wildly in Mateo's stomach' mean?",
      choices: [
        "Mateo accidentally swallowed insects while waiting behind the curtain",
        "Mateo felt nervous, jittery excitement right before going onstage",
        "Mateo decorated his blue music folder with painted butterfly stickers",
      ],
      correct: 1,
      hint: "Think about the fluttery physical feeling people get in their belly right before performing in front of an audience.",
    },
    practice: {
      prompt: "Look closely at all four phrases from 'Opening Night on the Gym Stage'. Which one is LITERAL language—meaning exactly what the words state?",
      choices: [
        "'his knees felt like wobbly jelly'",
        "'the stage spotlight felt like a warm golden blanket'",
        "'He smoothed his blue music folder neatly with both hands'",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Sort each phrase into Literal language or Nonliteral (figurative) language.",
      pairs: [
        ["'It is raining cats and dogs outside.'", "Nonliteral (means pouring very heavy rain)"],
        ["'Butterflies danced wildly in Mateo's stomach.'", "Nonliteral (means feeling nervous flutters)"],
        ["'He smoothed his blue music folder neatly.'", "Literal (means flattening an actual folder)"],
        ["'Five minutes before the chorus stepped out'", "Literal (means actual time before walking onstage)"],
      ],
    },
    check: {
      prompt: "What does the nonliteral comparison 'the stage spotlight felt like a warm golden blanket' tell you about how Mateo's feelings changed once the curtain opened?",
      choices: [
        "He began feeling comforted, welcome, and calm under the bright stage light",
        "Someone wrapped a heavy wool quilt around his shoulders while he sang",
        "The gymnasium heater broke and made the bleachers freezing cold",
      ],
      correct: 0,
    },
    reteach:
      "Use the Reality Check two-step whenever a story phrase sounds colorful or surprising. Step 1: Picture the exact words literally—cats and dogs falling from clouds, or knees turning into strawberry jelly! Since that cannot happen in real life, label it Nonliteral. Step 2: Ask 'What feeling, sound, or picture is the author comparing this to?'—heavy rain, shaky legs, or booming clapping ('thunderous applause'). That two-step turns every figurative phrase into clear meaning.",
    transfer: {
      setting: "Neighborhood folktale read-aloud",
      prompt: "A storybook states: 'With fresh bread baking every morning and neighbors chatting on the porch, Grandma's kitchen was the heart of the neighborhood.' What is the real meaning of the nonliteral phrase 'the heart of the neighborhood'?",
      choices: [
        "The kitchen was shaped like a giant red valentine painted on the roof",
        "The kitchen was the warm, lively center where everyone felt welcomed and connected",
        "The kitchen sat exactly three miles outside the town border",
      ],
      correct: 1,
    },
    show: {
      prompt: "Compare 'the packed bleachers burst into thunderous applause' with 'whispered his opening line' from 'Opening Night on the Gym Stage'. Which explanation accurately sorts and interprets them?",
      choices: [
        "Both phrases are literal because real thunder rumbled right above the gymnasium roof",
        "'Whispered his opening line' is nonliteral, while 'thunderous applause' is literal rain",
        "'Whispered his opening line' is literal, while 'thunderous applause' means booming clapping",
      ],
      correct: 2,
      rubric: {
        what: "sorting literal from nonliteral story phrases and explaining the intended meaning of figurative language in context",
        notYet: "Interprets figurative phrases literally or confuses plain story actions with nonliteral expressions.",
        partly: "Sorts literal and nonliteral phrases accurately and needs one cue to restate the figurative meaning in plain words.",
        yes: "Distinguishes literal from nonliteral story language reliably and clearly explains what nonliteral phrases convey.",
      },
    },
  },

  "ccss.ela.3.rl.5": {
    materials: "Genre Structure Reference Strip (Story -> Chapters / Drama -> Scenes / Poem -> Stanzas) and structural flow arrows",
    stimulus:
      "The Old Rowboat\nStanza 1:\nUpside down in tangled clover,\npeeling blue paint flaking off,\nsits Grandpa's quiet wooden skiff\nbehind the dusty cedar loft.\n\nStanza 2:\nAll Saturday we scrape and sand,\nbrush amber varnish smooth and bright,\nand tighten every brass oarlock\nuntil the hull gleams in the light.\n\nStanza 3:\nAt dawn we slide her off the pier;\nthe steady ripples lift her prow,\nand oars dip cleanly through the cove\nwhere silver herons watch us now.",
    teach:
      "Stories, dramas, and poems are each organized into named building blocks—and third-grade readers use the exact structural words when discussing texts! Long stories divide into CHAPTERS, plays divide into SCENES, and poems divide into STANZAS. Even better, each part builds directly on what came before: in 'The Old Rowboat', Stanza 2's sanding and varnishing grows straight out of the peeling boat introduced in Stanza 1, making the smooth dawn launch in Stanza 3 possible!",
    guided: {
      prompt: "Use the exact literary structural term to tell WHERE in 'The Old Rowboat' the cousins scrape, sand, and brush fresh varnish onto the boat.",
      choices: [
        "In Chapter 2 of the poem",
        "In Act II, Scene 2 of the poem",
        "In Stanza 2 of the poem",
      ],
      correct: 2,
      hint: "Poems group their lines into sections called stanzas—check which numbered group shows the Saturday repair work.",
    },
    practice: {
      prompt: "How does Stanza 3 of 'The Old Rowboat' build on BOTH Stanza 1 and Stanza 2?",
      choices: [
        "Because the weathered skiff found in Stanza 1 was scraped, varnished, and tightened in Stanza 2, it can now glide cleanly across the cove in Stanza 3",
        "Stanza 3 introduces a brand-new motorboat unrelated to the wooden skiff from Stanzas 1 and 2",
        "Stanza 3 explains why the cousins decided to leave the peeling rowboat upside down in the clover",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each literary building block or connection to the exact structural term that names it.",
      pairs: [
        ["Numbered section in a novel", "Chapter"],
        ["Setting-or-time unit inside a play script", "Scene"],
        ["Grouped block of lines inside a poem", "Stanza"],
        ["Stanza 2 bridging Stanza 1 and Stanza 3", "Repair work linking neglected boat to dawn voyage"],
      ],
    },
    check: {
      prompt: "In a play script, Scene 1 shows Malik realizing his bus pass slipped out of his jacket pocket at the bakery, and Scene 2 opens back at the bakery counter where the baker hands Malik a blue card. How does Scene 2 build on Scene 1?",
      choices: [
        "Scene 2 starts a separate story about learning to bake sourdough bread",
        "Scene 2 resolves the exact problem introduced in Scene 1 by returning to the bakery to recover the lost bus pass",
        "Scene 2 should be called a stanza because two characters speak lines aloud",
      ],
      correct: 1,
    },
    reteach:
      "Tape our three-part Structure Strip across the top of your desk: Book = Chapter, Play = Scene, Poem = Stanza. Next, draw arrows connecting Part 1 -> Part 2 -> Part 3. For any text, test the arrow by saying: 'Part 2 could NOT happen the same way without Part 1 because ___.' On 'The Old Rowboat', you could not launch a leaking, flaking boat in Stanza 3 without the repair work in Stanza 2!",
    transfer: {
      setting: "Book talk presentation",
      prompt: "During a class book talk on a chapter book, Aria says: 'In Chapter 2, Leo hides a folded brass key inside a hollow chess piece. Later in Chapter 6, that exact chess piece saves the club when the storage shed locks shut.' What skill is Aria demonstrating?",
      choices: [
        "Calling chapters 'stanzas' so the novel sounds like a rhyming poem",
        "Describing only the book's cover illustration without reading inside",
        "Using the exact term 'chapter' and citing how Chapter 6 builds directly on an event planted in Chapter 2",
      ],
      correct: 2,
    },
    show: {
      prompt: "Which response uses the accurate structural term AND cites two specific parts of 'The Old Rowboat' to show how later lines build on earlier ones?",
      choices: [
        "Stanza 1 shows the peeling skiff and Stanza 3 builds on Stanza 2's repairs to launch it cleanly",
        "Chapter 1 describes silver herons gliding overhead and Scene 3 describes dusty cedar clover",
        "Stanza 3 takes place first in the poem and has zero connection to the skiff found in Stanza 1",
      ],
      correct: 0,
      rubric: {
        what: "using chapter, scene, and stanza accurately and explaining how later parts build on earlier ones",
        notYet: "Mixes up chapter, scene, and stanza or summarizes a single part without linking it to earlier sections.",
        partly: "Uses the right structural term accurately and needs one prompt to cite how a later part builds on an earlier part.",
        yes: "Refers accurately to chapter, scene, or stanza and clearly explains how later sections build on earlier ones using citations.",
      },
    },
  },

  "ccss.ela.3.rl.6": {
    materials: "Three-Voice Point-of-View Mat (Narrator's View / Character's View / My Own View) and dialogue highlighters",
    stimulus:
      "The Swapped Treasure\nI still cannot believe Sofia talked me into trading my gleaming cobalt-blue marble for her scratched brass magnifying glass! That marble shone like a tiny planet in the sun, whereas this old glass is just a plain lens with a dented rim. Sofia grinned the whole walk home, though—she told me a marble only sits still inside a jar, while a magnifying glass unlocks secret leaf veins and ant tunnels all summer long.",
    teach:
      "Reading fiction thoughtfully means noticing who is telling the story, how each character views an event, AND how your own view as a reader compares! In 'The Swapped Treasure', first-person narrator Omar sees the trade as a terrible mistake because he misses his shiny marble. Sofia sees the exact same trade differently—she thinks a tool for discovering nature beats a marble sitting in a jar. You might agree with Omar, agree with Sofia, or hold a third view of your own—just label clearly whose view is whose!",
    guided: {
      prompt: "What is narrator Omar's point of view on trading his marble for the magnifying glass, and what words show it?",
      choices: [
        "He regrets trading his shiny marble—shown by 'just a plain lens with a dented rim'",
        "He feels delighted with the scratched lens—shown by 'grinned the whole walk home'",
        "He thinks cobalt marbles are dull—shown by 'only sits still inside a glass jar'",
      ],
      correct: 0,
      hint: "Look closely at the sentences spoken by 'I' at the beginning of the story, not Sofia's comment at the end.",
    },
    practice: {
      prompt: "How does Sofia's point of view differ from Omar's point of view on the exact same swap?",
      choices: [
        "Sofia believes both the shiny marble and the scratched lens belong inside the trash bin",
        "Omar prizes the marble's sparkle, while Sofia prizes exploring leaf veins and ant tunnels",
        "Sofia immediately regrets the trade and asks Omar to return the dented magnifying glass",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each statement about 'The Swapped Treasure' by whose point of view it represents.",
      pairs: [
        ["'That cobalt-blue marble shone like a tiny planet, while this lens is plain and dented.'", "Narrator Omar's point of view"],
        ["'A magnifying glass unlocks secret leaf veins and ant tunnels all summer.'", "Character Sofia's point of view"],
        ["'If I were Omar, I would try using the lens on a pinecone before judging the trade.'", "A reader's own point of view"],
        ["'In my view, both kids could take turns sharing both items during the week.'", "A reader's own point of view"],
      ],
    },
    check: {
      prompt: "Suppose a reader says: 'Unlike Omar, I think getting a real magnifying glass is an awesome deal for backyard science—even with a dented rim!' What is this reader doing well?",
      choices: [
        "Rewriting Omar's exact words so the narrator secretly agrees with Sofia's view",
        "Ignoring Sofia's ideas completely while summarizing only the marble's bright color",
        "Separating their own positive reaction from Omar's regret while naming both views",
      ],
      correct: 2,
    },
    reteach:
      "Set three name cards on your desk: 'Narrator (Omar)', 'Other Character (Sofia)', and 'Me (Reader)'. Whenever you share an opinion about a story choice, physically tap the card whose voice you are quoting! Tap 'Omar' for what the narrator says in the text, tap 'Sofia' for what she argues, and tap 'Me' before starting with 'My own view differs because...' That clear boundary keeps your voice distinct from the characters' voices.",
    transfer: {
      setting: "Story-circle fable debate",
      prompt: "In a story, a proud donkey insists, 'Carrying all six heavy flour sacks alone proves I am the strongest animal on the farm!' A third-grade reader thinks, 'Asking the mule to share half the load would be smarter and safer.' How do the two points of view compare?",
      choices: [
        "The donkey views working alone as a badge of strength, whereas the reader's own view values teamwork and safety instead",
        "Both the donkey and the reader agree that carrying six sacks alone is the safest plan",
        "The reader is repeating the donkey's exact opinion word for word",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which statement accurately labels narrator Omar's view, Sofia's view, AND a distinct reader reaction showing where the reader disagrees with Omar?",
      choices: [
        "Omar loves exploring ant tunnels, Sofia sells the marble, and the reader dislikes lenses",
        "Omar regrets losing his marble; Sofia values nature discovery; I disagree with Omar and prefer a tool",
        "Both characters and the reader agree the scratched brass rim makes the lens completely useless",
      ],
      correct: 1,
      rubric: {
        what: "distinguishing one's own point of view from that of the narrator or story characters with clear labeling",
        notYet: "Attributes personal opinions to the narrator or blends two characters' viewpoints into one.",
        partly: "Identifies the narrator's or character's view accurately and needs one cue to state and contrast a personal view.",
        yes: "Clearly labels narrator, character, and personal viewpoints and explains a specific moment where they differ.",
      },
    },
  },

  "ccss.ela.3.rl.7": {
    materials: "Words-vs-Artwork Two-Column Chart, color-and-lighting mood guide cards, and illustrated story spreads",
    stimulus:
      "Storm Over Pine Cabin\nStory Words: \"Lina latched the wooden porch door and struck a match to light the brass candle on the kitchen table.\"\nIllustration Description: Deep indigo thunderclouds press against a small rain-streaked windowpane, while crooked pine branches throw long gray shadows across dark floorboards. In the center of the spread, a warm circle of golden candlelight glows gently across Lina's calm, steady face and the orange tabby cat curled peacefully beside her elbow.",
    teach:
      "In an illustrated story, the words and the pictures are partners—each contributes something the other leaves unsaid! Authors tell us key actions ('Lina latched the door and lit a candle'), while illustrators use color, shadow, lighting, facial expressions, and framing to set the mood and deepen setting and character. Comparing what the printed sentence states against what the artwork adds lets you see the complete story.",
    guided: {
      prompt: "In 'Storm Over Pine Cabin', how does the illustrator's contrast between deep indigo clouds outside and the warm golden circle of candlelight inside shape the mood?",
      choices: [
        "It creates a bright daytime picnic mood on a sunny beach",
        "It pairs the wild, dramatic storm outside with a cozy, safe refuge inside around Lina",
        "It shows that Lina is afraid of the orange tabby cat sitting near her",
      ],
      correct: 1,
      hint: "Contrast the dark stormy blue colors at the window with the warm golden light glowing right around Lina.",
    },
    practice: {
      prompt: "Compare what the Story Words state with what the Illustration Description adds in 'Storm Over Pine Cabin'. Which details come ONLY from the artwork and NOT from the printed sentence?",
      choices: [
        "That Lina stepped inside and latched the wooden porch door securely",
        "That Lina struck a match to light the brass candle on the kitchen table",
        "The storm outside, Lina's calm expression, and the sleeping orange tabby cat",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each specific art choice in 'Storm Over Pine Cabin' to the literary element it emphasizes.",
      pairs: [
        ["Deep indigo clouds and rain-streaked windowpane", "Establishes a dramatic stormy setting"],
        ["Crooked pine shadows across dark floorboards", "Adds an eerie hint of outside storm energy"],
        ["Warm golden circle of candlelight in the center", "Creates a safe, cozy mood indoors"],
        ["Lina's calm face and peacefully curled tabby cat", "Emphasizes Lina's steady, unafraid character"],
      ],
    },
    check: {
      prompt: "Suppose an illustrator wants to show that a brand-new student feels small and overwhelmed entering a huge school cafeteria, even though the text only reads 'Tariq walked into the lunchroom.' Which art choice best creates that mood?",
      choices: [
        "Towering tables from a low angle with Tariq drawn small near the doorway clutching his tray",
        "A close-up portrait of a cheerful cafeteria cook tossing bright yellow stars into the air",
        "A quiet sunny hillside meadow filled with orange butterflies and zero lunchroom tables",
      ],
      correct: 0,
    },
    reteach:
      "Cover the illustration with a blank card first and read ONLY the printed sentence aloud. Ask: 'What do I actually know so far?' Just that Lina latched a door and lit a candle! Now slide the card away to uncover the artwork and scan three art tools—Color, Lighting, and Expression. Every extra clue about the storm, the cozy glow, the sleeping cat, and Lina's calm courage is a direct gift from the illustrator.",
    transfer: {
      setting: "Picture-book gallery walk",
      prompt: "A storybook sentence reads simply: 'Devon stepped onto the soccer field.' In the accompanying painting, bright golden sunlight floods a wide open green pitch, crisp white clouds drift overhead, and Devon leaps forward with a wide grin and outstretched arms. What does the artwork contribute beyond the words?",
      choices: [
        "It adds a gloomy, nervous mood suggesting Devon wants to go back inside",
        "It adds an energetic, joyful mood and reveals Devon's eagerness through bright sunlit colors and his leaping posture",
        "It contradicts the words by showing Devon sitting inside a dark movie theater",
      ],
      correct: 1,
    },
    show: {
      prompt: "Which explanation accurately compares the printed text with the illustration's contribution in 'Storm Over Pine Cabin'?",
      choices: [
        "The words describe the indigo clouds and curled tabby cat, while the picture shows only a latch",
        "The picture repeats only the same two printed actions without adding any mood or setting cues",
        "The words give two actions, while the art adds the storm, golden-candle mood, and calm face",
      ],
      correct: 2,
      rubric: {
        what: "explaining how specific illustration elements create mood or emphasize character and setting beyond the words",
        notYet: "Describes random picture objects without explaining how colors, lighting, or expressions add mood or meaning.",
        partly: "Identifies the mood of an illustration accurately and needs one cue to compare what the words state versus what art adds.",
        yes: "Pinpoints specific art elements (color, light, expression, framing) and clearly explains what they contribute beyond the text.",
      },
    },
  },

  "ccss.ela.3.rl.9": {
    materials: "Three-Row Series Comparison Matrix (Theme / Setting / Plot) and paired book-jacket blurb cards",
    stimulus:
      "Series by Author Rosa Delgado: Priya & Arun Mysteries\nBook 1 — The Rooftop Observatory\nSetting: The twins' city apartment rooftop during a warm July evening.\nPlot: Right before a summer meteor shower, Priya and Arun discover a pigeon nesting inside their cardboard telescope tube; they gently craft a sheltered box nearby so the bird stays safe while they still watch shooting stars.\nTheme: Respecting wildlife means sharing space creatively.\n\nBook 2 — The Tidal Pool Map\nSetting: A rocky coastal ocean cove during chilly winter break.\nPlot: While mapping sea stars, a rising tide traps the twins' field notebook on an offshore boulder; Priya and Arun alert a park ranger and sketch safely from a high rocky ledge until low tide returns.\nTheme: Patience and teamwork keep curiosity safe.",
    teach:
      "When one author writes a series of books starring the same characters, reading two books side by side reveals the author's craft! Use a three-row series matrix—Setting, Plot, and Theme—to see what stays steady across the series and what shifts in each new adventure. In Rosa Delgado's Priya & Arun books, the twins' curious, nature-loving teamwork stays constant, while each book moves to a brand-new setting, presents a fresh problem, and teaches a related yet distinct theme.",
    guided: {
      prompt: "Across BOTH Book 1 ('The Rooftop Observatory') and Book 2 ('The Tidal Pool Map'), what stays CONSTANT across Rosa Delgado's series?",
      choices: [
        "Both stories take place on a city apartment rooftop during July",
        "Both stories involve rescuing a pigeon from a cardboard telescope tube",
        "Both star curious twins Priya and Arun solving nature-centered problems thoughtfully and respectfully",
      ],
      correct: 2,
      hint: "Look for what carries over from Book 1 to Book 2 in the characters and the way they approach challenges.",
    },
    practice: {
      prompt: "How does the SETTING change between Book 1 ('The Rooftop Observatory') and Book 2 ('The Tidal Pool Map')?",
      choices: [
        "Book 1 takes place on a warm July city apartment rooftop, whereas Book 2 shifts to a chilly winter rocky ocean cove",
        "Book 1 takes place underwater inside a coral reef, whereas Book 2 shifts to an autumn desert",
        "Both books keep the exact same setting inside a school science closet",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each row of our series comparison to the accurate evidence from Rosa Delgado's two books.",
      pairs: [
        ["Series constant", "Same author and same curious twins, Priya and Arun"],
        ["Setting shift", "Warm July city rooftop -> chilly winter rocky ocean cove"],
        ["Plot shift", "Relocating a nesting pigeon safely -> waiting with a ranger for low tide"],
        ["Theme comparison", "Both honor nature; Book 1 stresses sharing space, Book 2 stresses safety and patience"],
      ],
    },
    check: {
      prompt: "Compare the THEMES of 'The Rooftop Observatory' and 'The Tidal Pool Map'. How are their big lessons alike and different?",
      choices: [
        "Book 1 tells readers to ignore birds, while Book 2 tells readers to climb wet boulders alone",
        "Both honor nature curiosity; Book 1 highlights sharing space, Book 2 highlights safe patience",
        "Neither book carries any theme because both books are strictly factual ocean encyclopedias",
      ],
      correct: 1,
    },
    reteach:
      "Draw a three-row comparison chart on a sticky sheet with Book 1 on the left and Book 2 on the right, labeling the rows Setting, Plot, and Theme. Circle one thing that stays rock-steady across the top of BOTH columns (same author, same twin protagonists with curious, caring habits), then underline what changes inside each row. Checking all three rows ensures you never stop at just comparing the plot!",
    transfer: {
      setting: "Library series book shelf",
      prompt: "At the library, you read Book 1 and Book 3 of a mystery series by one author about two siblings who run a neighborhood bike-repair club. What should you expect to compare across both books?",
      choices: [
        "Only the total page count and the retail price printed above the back barcode",
        "Two completely unrelated authors writing in different worlds with zero shared characters",
        "Constant sibling traits and club focus alongside shifts in setting, plot, and theme",
      ],
      correct: 2,
    },
    show: {
      prompt: "Which three-row comparison accurately contrasts Setting, Plot, AND Theme across 'The Rooftop Observatory' and 'The Tidal Pool Map'?",
      choices: [
        "Same twins; setting moves rooftop to cove, plot moves pigeon perch to rising tide, theme shifts sharing space to safe patience",
        "Setting, plot, and theme stay completely identical across both books except the cover art changes from blue stars to green waves",
        "Book 1 takes place at a winter ocean cove about sea stars, while Book 2 takes place on a July city rooftop about falling meteors",
      ],
      correct: 0,
      rubric: {
        what: "comparing themes, settings, and plots across two series books by one author and naming constants versus changes",
        notYet: "Retells details from only one book or mixes up settings, plots, and themes across the two titles.",
        partly: "Compares setting and plot accurately across both books and needs one cue to compare themes or identify series constants.",
        yes: "Compares themes, settings, and plots clearly across both series books and distinguishes series constants from book-specific changes.",
      },
    },
  },
};
