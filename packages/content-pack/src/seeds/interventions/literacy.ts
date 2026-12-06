import { buildIntervention, keyed, observe, type PracticeStep, type Routine } from "./build.js";

function listen(prompt: string, facilitatorScript: string): PracticeStep {
  return { ...observe(prompt), facilitatorScript };
}

/** Each band revisits four linked routines; place a learner from a probe, not their age. */
function literacyRoutines(context: {
  work: string;
  line: string;
  transferLine: string;
  assessLine: string;
  assessWord: string;
}): Routine[] {
  return [
    {
      id: "phoneme-blending",
      title: "Blend and segment speech sounds",
      objective: "Blend three spoken sounds into a word and segment another word into three sounds.",
      model: "Listen to the separate sounds in map: /m/, /æ/, /p/. Move a plain counter for each sound. Slide the counters together while listening to map. The counters stand for sounds, not letters.",
      visual: "Listen first | One counter for one sound | Slide the sounds together",
      guided: listen("Listen to the separated sounds. Show what word they make using speech, a matching object, or spoken choices.", "Say /s/, /ɪ/, /t/. If spoken choices are needed, offer sit, sat and sip without print. Record the actual response mode."),
      independent: listen("Listen to the sounds. Show the word they make, or ask to hear the sounds again.", "Say /m/, /ʌ/, /g/ while keeping print hidden. Respond to the learner’s chosen mode and record if a spoken-choice cue was needed."),
      check: listen("Listen to the word. Move one counter for each separate sound you hear.", "Say jam naturally without showing the print. Listen for /dʒ/, /æ/, /m/; record the number of counters and any model or cues."),
      reteach: "Listen to the partner stretch sun, then move three counters while hearing /s/, /ʌ/, /n/. Repeat slowly once, then try the word at regular pace.",
      transfer: listen(`In ${context.work}, show the separate sounds with counters or match the sound sequence in your chosen access mode.`, "Say kit without displaying print; record any model."),
      assess: listen("Listen to the word and segment it. Then hear separate sounds and blend them. Use counters, supported selection or speech.", "Say log without print. Record its segments, then say /f/, /æ/, /n/ separately for a second trial. Record how the learner responds."),
    },
    {
      id: "decoding",
      title: "Read short-vowel words",
      objective: "Use consecutive grapheme-sound correspondences to decode an unfamiliar short-vowel word.",
      model: "Look at the printed word rim. Point under r, i, and m from left to right. Say or listen to each sound, then blend: rim.",
      visual: "r  i  m | Read each sound in order | Blend the word",
      guided: listen("Read the printed word tag. Show which spoken option matches its letters.", "Read the options tap, tag and rag. Do not show the options in print or read the printed stem in advance."),
      independent: listen("Look at the printed word lid. Show its sounds or select its spoken match.", "If needed read lip, led and lid with no printed response options. Record whether the choice cue was needed."),
      check: listen("Read the printed word den. Show the sounds or choose a spoken match.", "If needed read den, din and ten without print. Record access or teaching support separately."),
      reteach: "In the word bed, uncover one letter at a time. Match each letter to its sound; then uncover all three and blend without guessing from a picture.",
      transfer: observe(`Read the unfamiliar short-vowel word in this work note: ${context.transferLine} Show the print-to-sound match using speech or letter and audio selections.`),
      assess: observe(`Read the unfamiliar printed word ${context.assessWord}. Show the print-to-sound match in order before choosing or producing the word.`),
    },
    {
      id: "encoding",
      title: "Map speech sounds to letters",
      objective: "Segment a spoken word and select the matching graphemes in order.",
      model: "Listen to the word fit. Put one marker under each sound /f/, /ɪ/, /t/. Then trade each marker for its matching letter: f, i, t.",
      visual: "Hear the word | Count each sound | Trade counters for letters",
      guided: listen("Listen to the word. Then use letter tiles or your keyboard to fill k _ t.", "Say kit without displaying it. Offer i, a and e as tiles if needed; record this as a cued response."),
      independent: listen("Listen to the word. Build it with letter tiles, or type it. Keep the sounds in order.", "Say red. Keep the target word out of view; note whether the learner maps r, e and d in order and whether any model was needed."),
      check: listen("Listen to the word. Show which letter represents its middle sound.", "Say bus without print. If the learner needs a response palette, offer u, a and i, and record the cue."),
      reteach: "Listen to the partner say pen. Move a counter for each sound, then replace the middle counter with e. Check the beginning and ending sounds one at a time.",
      transfer: listen(`For ${context.work}, listen and build the word with letter cards or type it. Check your middle sound against the letter you chose.`, "Say van with no printed target visible; record any response cue."),
      assess: listen("Encode the spoken word with letter cards or by typing. Then show how each letter matches a sound.", "Say hot without showing it. Note the learner’s actual production and whether they needed options or a model."),
    },
    {
      id: "fluency",
      title: "Read connected text accurately",
      objective: "Read a new short passage accurately and group words into meaningful phrases.",
      model: `Read the short line once for accuracy: ${context.line} Read it again with a short pause between complete phrases. Keep the pace comfortable.`,
      visual: "First pass: read accurately | Second pass: group the ideas | Pause at the boundary",
      guided: keyed("Where could a reader pause between the two instructions in 'Get the pen. Put it in the box.'?", "After pen", "After the", "After in"),
      independent: keyed("For 'Set the mat. Get the kit.', where does the first complete instruction end?", "After mat", "After set", "After the"),
      check: keyed("Which practice helps you keep meaning?", "Reread after checking the words", "Skip the short words", "Race to the end"),
      reteach: "A partner reads 'Set the bag. Check the tag.' in two phrases. Follow the words with a pointer, then replay each phrase at a pace you choose.",
      transfer: observe(`Read this new work note in phrases: ${context.transferLine} Use speech, a supported reading method, or mark the phrase boundaries. Take the time you need.`),
      assess: observe(`Read or demonstrate the words in this new note: ${context.assessLine} Show its phrase breaks. Record phrase marking separately from observed oral reading.`),
    },
  ];
}

export const LITERACY_INTERVENTIONS = [
  buildIntervention({
    flag: "structuredLiteracy", title: "Structured literacy intervention · Grades 3–5",
    band: "3-5", grades: ["3", "4", "5"], subject: "ela", orderedSkills: true, keyed: true,
    unclaimedPreSymbolic: "Grapheme mapping and reading require symbols. Offer earlier listening and object routines as a separate objective.",
    routines: literacyRoutines({
      work: "a classroom maker project",
      line: "Get the red lid. Set it in the bin.",
      transferLine: "Put the cap on. Check the label.",
      assessLine: "Get the kit. Set it on the mat.",
      assessWord: "cap",
    }),
  }),
  buildIntervention({
    flag: "structuredLiteracy", title: "Structured literacy intervention · Grades 6–8",
    band: "6-8", grades: ["6", "7", "8"], subject: "ela", orderedSkills: true, keyed: true,
    unclaimedPreSymbolic: "Grapheme mapping and reading require symbols. Offer earlier listening and object routines as a separate objective.",
    routines: literacyRoutines({
      work: "a media-club equipment check",
      line: "Set the mic. Check the red dot.",
      transferLine: "Get the bag. Put in the mic.",
      assessLine: "Cut the tag. Put it in the bag.",
      assessWord: "bag",
    }),
  }),
  buildIntervention({
    flag: "structuredLiteracy", title: "Structured literacy intervention · Grades 9–12",
    band: "9-12", grades: ["9", "10", "11", "12"], subject: "ela", orderedSkills: true, keyed: true,
    unclaimedPreSymbolic: "Grapheme mapping and reading require symbols. Offer earlier listening and object routines as a separate objective.",
    routines: literacyRoutines({
      work: "a repair-shop inventory task",
      line: "Get the drill bit. Set it by the tag.",
      transferLine: "Put the bit in the red bin. Check the tag.",
      assessLine: "Get the rag. Set it by the fan.",
      assessWord: "bit",
    }),
  }),
];
