/**
 * Wave 4 lesson sources — Grades 9–10 Speech and Communication (`speech-g9-10`, Echo).
 * Covers all 24 Grades 9–10 skills (17 Grade 9 + 7 Grade 10) in `k12w2-speech-9-12`.
 *
 * SLP-grounded, neurodiversity-affirming secondary commitments (R11–R15):
 *   - How a student's voice or speech sounds (articulation accuracy, accent, home
 *     dialect, vocal quality, or fluency smoothness) is NEVER graded or scored
 *     digitally, and the platform never claims to listen to or score live audio.
 *     Every interactive check evaluates communication strategy recognition,
 *     pragmatic or discourse repair, self-advocacy, vocal-budget planning,
 *     receptive/expressive evidence analysis, or auditory/visual sound-pattern
 *     awareness. Live spoken production requires credentialed SLP observation.
 *   - Equal multimodal dignity: spoken voice, AAC devices, communication boards,
 *     sign language, typing/text, switch scanning, gestures, written notes, live
 *     captions, and pausing or passing are honored equally across every lesson.
 *   - Articulation/phonology/intelligibility skills include explicit `targetPhonemes`
 *     in standard IPA slash notation, and every `sort` task uses clean 4-pair,
 *     2-bin classifications compiled to interactive `drag_drop` sorting.
 *   - Age-respectful Grades 9–10 voice (ages 14–16): authentic seminars, labs,
 *     presentations, debate rounds, clinic/community exchanges, and self-advocacy
 *     conferences — zero childishness and zero timed/speed-scored wording.
 */

export const lessons = {
  // ===========================================================================
  // GRADE 9 SPEECH AND COMMUNICATION (17 skills)
  // ===========================================================================

  "aivo.speech.9.explain-own-system": {
    materials:
      "a customizable one-page communication guide card, AAC device or text-to-speech tablet, sample partner-support menu, and semester-start email template",
    stimulus:
      "One-Page Communication Guide Card (Ninth-Grade Semester Change)\n• How I communicate in class: Speech-generating tablet on my desk, typed chat in shared documents, and quick yes/no hand signals during lab work.\n• What helps new partners most: Give me about eight seconds after a question to compose my reply, talk directly to me rather than looking at an aide or my screen first, and let me know if a room echo makes my speaker hard to hear.\n• Backup mode: If my battery runs low, I switch to my laminated letter-and-phrase card or notebook.",
    teach:
      "At the start of a new semester, ninth graders rotate into unfamiliar classrooms, labs, and clubs where teachers and peers may never have partnered with your communication setup before. Sharing a brief communication guide puts you in charge of how exchanges work instead of leaving partners guessing. A strong introduction covers three practical details: how you send messages (voice, AAC device, sign, typing, or a mix), one or two specific partner habits that smooth conversation (such as wait time or looking at you while listening), and what backup tool you use if tech glitches. You can share that guide in whichever mode fits you best—spoken, played via AAC, emailed before class, or handed over as a printed card.",
    guided: {
      prompt:
        "Review the One-Page Communication Guide Card above. Which message to a new ninth-grade biology teacher clearly explains both how the student communicates and one helpful partner adjustment?",
      choices: [
        "Hi Ms. Ortiz, I use an AAC tablet and lab cues; an eight-second pause after questions helps me share my lab data clearly.",
        "Hi Ms. Ortiz, I sit near the second lab bench and brought my safety goggles for tomorrow's lab.",
        "Hi Ms. Ortiz, lab talks can move briskly for me, so please choose whichever turn method you prefer.",
      ],
      correct: 0,
      hint: "Look for the note that names the student's actual communication modes and gives the teacher one concrete support to use.",
    },
    practice: {
      prompt:
        "During ninth-grade robotics orientation, a brand-new teammate leans over Maya's shoulder and reads half-typed words aloud from her AAC screen before she taps Speak. Which self-advocacy statement sets a clear, respectful partner norm?",
      choices: [
        "Shut the tablet cover right away and switch tables quietly without explaining why you moved.",
        "Ask calmly to finish composing your full message first, and let them know your spoken output or thumbs-up signals it is ready.",
        "Stop contributing any sensor-wiring ideas for the rest of the build meeting and let the teammate pick every robotic bracket by themselves.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each item from a student's communication intro into the bin showing whether it gives clear partner guidance or leaves the partner guessing.",
      pairs: [
        ["Stating 'I type replies in group chat and use a light tap to claim a turn'", "Clear partner guidance bin"],
        ["Saying only 'You will figure out my setup eventually' on day one", "Leaves partner guessing bin"],
        ["Naming a backup note card in case tablet speakers are too quiet in gym class", "Clear partner guidance bin"],
        ["Hoping a substitute teacher notices your communication board without any note", "Leaves partner guessing bin"],
      ],
    },
    check: {
      prompt:
        "Why is naming a backup communication mode—such as a printed phrase card, notebook, or phone text app—valuable when orienting a new ninth-grade teacher?",
      choices: [
        "High-school rules require every freshman to lock tablets inside lockers before class begins.",
        "Printed phrase cards automatically replace speech-generating tablets after the first month of ninth grade.",
        "Both you and the teacher know how to keep conversing smoothly right away if a battery drains or room noise blocks audio.",
      ],
      correct: 2,
    },
    reteach:
      "Think of explaining your communication system like handing a new lab partner the quick-start card for a specialized instrument. You do not need to share private medical history or apologize for taking space. Keep it brief and practical: (1) Here is how I send messages, (2) Here is one concrete habit that helps us connect, and (3) Here is my backup if audio or Wi-Fi drops. Delivering that three-line intro by email, printed card, AAC button, or voice removes guesswork on day one.",
    transfer: {
      setting: "starting a community library volunteer shift",
      prompt:
        "You arrive for your first Saturday shift shelving books with a new teen volunteer coordinator who has never worked with an AAC user before. What opening move sets up your shift best?",
      choices: [
        "Share your three-line communication guide explaining your tablet, preferred wait time, and text backup.",
        "Wait silently near the front circulation counter until the coordinator finishes checking in five patrons and guesses how to ask you questions.",
        "Skip explaining your device and nod along at every shelving direction even when you need clarification on the nonfiction call numbers.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which ninth-grade self-introduction gives an unfamiliar seminar group the most useful, empowering overview of a student's multimodal communication system?",
      choices: [
        "Apologizing repeatedly to classmates for using a speech tablet and promising to stay silent whenever the seminar covers complex texts.",
        "Naming your primary mode, requesting a brief turn pause, and explaining how peers can signal if audio misses.",
        "Listing every technical hardware specification of your tablet battery and screen size without mentioning how teammates should take turns with you.",
      ],
      correct: 1,
      rubric: {
        what: "explaining one's own communication system to an unfamiliar teacher or peer and stating a concrete partner support",
        notYet:
          "Leaves communication modes or partner needs unstated, or withdraws from orientation rather than sharing a brief access cue.",
        partly:
          "Names the primary communication tool used, needing a cue to add one concrete partner habit or a backup option for noisy spaces.",
        yes: "Clearly explains primary and backup communication modes in a preferred format and states a specific, respectful support that helps partners connect.",
      },
    },
  },

  "aivo.speech.9.intelligible-presentation": {
    materials:
      "an audience-comprehension checklist, slide deck with bold keyword anchors, target-sound contrast cards (/r/, /l/, /s/, /ʃ/, /t/), and multimodal backup options (live captions, AAC script, handout)",
    stimulus:
      "Unfamiliar-Audience Presentation Check Sheet (Freshman Urban-Tree Showcase)\n• Audience: Three visiting neighborhood board members who have never heard the presenter communicate before.\n• High-Value Key Terms & Sound Contrasts: 'corridor' (/r/), 'cooling' (/l/), 'transit' (/s/, /t/), 'filtration' (/l/, /ʃ/, /t/), 'shade' (/ʃ/).\n• Built-In Clarity Checks:\n  1. Display every essential proper noun, number, and technical word cleanly on the slide.\n  2. Pause after the first key finding and ask a brief check ('Did the corridor shade numbers come through clearly in the back?').\n  3. Keep captions, an AAC replay button, or a one-page summary handout ready if any unfamiliar listener requests a repeat.",
    targetPhonemes: ["/r/", "/l/", "/s/", "/ʃ/", "/t/"],
    teach:
      "Close friends and family tune into your voice, cadence, or AAC synthesizer automatically because they share your everyday context. Visiting judges, new teachers, or community board members do not have that familiarity yet, so a single clipped consonant or dense key term—like 'filtration' (/l/, /ʃ/, /t/) or 'corridor' (/r/)—can cause them to miss your main evidence. Preparing for an unfamiliar audience does not mean hiding your natural accent, dialect, or preferred communication mode; it means pairing crisp delivery with visible slide anchors, calm pauses around high-stakes terms, and a brief mid-talk check to confirm the room actually got your point.",
    guided: {
      prompt:
        "Look at the Urban-Tree Showcase Check Sheet above. Halfway through the talk, a visiting board member squints when the presenter mentions 'stormwater filtration' (/l/, /ʃ/, /t/). What repair best checks and restores unfamiliar-audience understanding?",
      choices: [
        "Keep clicking straight to the final thank-you credits slide so the visiting board member never feels noticed.",
        "Restart the entire introduction from Slide 1 louder without pointing to any term on screen.",
        "Pause calmly, point to 'filtration' on the slide, restate it with crisp /l/, /ʃ/, and /t/, or replay captions.",
      ],
      correct: 2,
      hint: "Pair a calm restatement of the key term with a visual slide anchor so a new listener locks onto the exact word.",
    },
    practice: {
      prompt:
        "Before presenting ninth-grade water-sensor findings to two guest engineers, Andre wants to know whether listeners unfamiliar with his speech or AAC pacing catch technical terms like 'transit route' (/r/, /s/, /t/) and 'shelter.' Which rehearsal step gives the most honest check?",
      choices: [
        "Preview two minutes for an unfamiliar teacher or peer and ask them to jot down the key terms and figures they caught.",
        "Practice silently in front of a bedroom mirror without testing slide captions or listener recall.",
        "Rehearse exclusively with his older brother who already memorized every sensor label from helping assemble the display board last weekend.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Drag each presentation habit into the bin showing whether it supports unfamiliar audience comprehension or leaves new listeners guessing.",
      pairs: [
        ["Putting key nouns like 'corridor,' 'filtration,' and 'transit' in bold slide headers", "Supports unfamiliar audience comprehension bin"],
        ["Reading a dense paragraph of statistics without visual cues or pauses", "Leaves new listeners guessing bin"],
        ["Pausing after Section 1 to verify listeners in the back caught the main claim", "Supports unfamiliar audience comprehension bin"],
        ["Assuming visiting guests share every class abbreviation used all semester", "Leaves new listeners guessing bin"],
      ],
    },
    check: {
      prompt:
        "During a freshman health showcase, a visiting nurse hears 'seat' instead of 'shade' (/s/ vs. /ʃ/) when Elena presents her outdoor-bench chart. Which follow-up clarifies the sound contrast cleanly?",
      choices: [
        "Switch her showcase topic to indoor seating on the spot so she skips clarifying the word 'shade.'",
        "Point to the sunlit-vs-covered diagram and restate calmly with clear /ʃ/—'tree shade coverage'—checking captions.",
        "Keep saying 'shade' briskly five more times hoping the nurse guesses it from later charts.",
      ],
      correct: 1,
    },
    reteach:
      "When you present to people who know your communication least, imagine sharing a route map with a first-time driver. They need visible landmarks along the road, not just spoken turns. Place critical words—especially terms packed with contrasts like /r/, /l/, /s/, /ʃ/, and /t/—right on your slide or handout, leave an unhurried pause after introducing a big finding, and check in briefly ('Does that transit figure make sense so far?'). Whether you present via voice, AAC, sign with an interpreter, or captioned playback, pairing visual anchors with calm comprehension checks ensures your message lands.",
    transfer: {
      setting: "pitching a neighborhood mural to local merchants",
      prompt:
        "At a Saturday storefront meeting, you explain your mural's 'weather-sealed plaster' (/l/, /s/, /t/, /r/) to three shop owners meeting you for the first time. How do you make sure they catch the material details?",
      choices: [
        "Skip naming the plaster finish altogether and hold up unlabeled paint chips while talking toward the shop's back display shelf.",
        "Read your entire five-page mural proposal aloud straight through without pausing or sharing the printed materials list with the owners.",
        "Show a labeled spec card while pacing key terms like 'weather-sealed plaster,' then check which detail needs clarity.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which ninth-grade presentation plan best demonstrates checking and supporting comprehension for an audience that does not yet know the speaker?",
      choices: [
        "Presenting in a chosen mode with bold keyword slides, paced key terms, and a brief listener check with caption or handout backup.",
        "Memorizing every paragraph without slides and treating polite silence from visiting guests as proof of understanding.",
        "Handing your entire presentation script to a friend to read aloud because guests do not know your communication mode yet.",
      ],
      correct: 0,
      rubric: {
        what: "planning and checking audience comprehension for unfamiliar listeners using preferred mode, clear visual anchors, paced key terms, and repair backups",
        notYet:
          "Delivers content without visual anchors, pacing around key words, or any check to see what unfamiliar listeners understood.",
        partly:
          "Includes a visual slide or restatement on one key term, needing support to add a planned comprehension check or multimodal backup.",
        yes: "Uses preferred communication mode with clear visual keyword anchors, paced high-value terms, and calm listener checks to confirm unfamiliar audiences got the message.",
      },
    },
  },

  "aivo.speech.9.pace-technical-terms": {
    materials:
      "a technical-term syllable-chunking board, morpheme prefix/root/suffix strips, target-sound cards (/s/, /z/, /r/, /k/, /tʃ/), and an AAC pronunciation-dictionary or speaker-note card",
    stimulus:
      "Technical Term Chunking Board (Grade 9 Science & Humanities)\n• Word 1: pho · to · SYN · the · sis (5 syllables — crisp /s/ in SYN and -sis; light pause between root parts 'photo' + 'synthesis')\n• Word 2: ar · chi · TEC · tur · al (5 syllables — clear /r/, /k/ in TEC, and /tʃ/ in -tur-)\n• Word 3: e · co · SYS · tems (4 syllables — clear /k/, /s/ in SYS, and final /z/ in -tems)\n• Word 4: mi · cro · con · TROL · ler (5 syllables — steady chunk 'micro' + 'controller' with crisp /k/ and /r/)\n• Multimodal Note: Spoken chunking, AAC phonetic-spelling entries, and hyphenated slide cues all keep long course terms clear for listeners.",
    targetPhonemes: ["/s/", "/z/", "/r/", "/k/", "/tʃ/"],
    teach:
      "Ninth-grade textbooks introduce dense four- and five-syllable words like 'photosynthesis,' 'architectural,' 'microcontroller,' and 'organisms.' When you rush through long terms in a single breath, middle syllables telescope together and key sounds like /s/, /z/, /r/, /k/, or /tʃ/ vanish for listeners. Breaking a term into meaningful word parts—prefixes, roots, and suffixes—lets you place relaxed micro-pauses where the brain naturally expects boundaries and highlight the stressed syllable. Whether you speak the term aloud, program custom spacing into an AAC pronunciation dictionary, or show hyphenated syllables on a slide, chunking makes technical vocabulary effortless to follow.",
    guided: {
      prompt:
        "Using the Technical Term Chunking Board above, which breakdown of 'architectural' keeps every syllable and its key sounds (/r/, /k/, /tʃ/) clear for a ninth-grade history class?",
      choices: [
        "Compressing 'arch-tectral' into one clipped rush so the long word takes two short beats.",
        "Chunking 'ar · chi · TEC · tur · al' with crisp /r/, /k/, and /tʃ/, stressing TEC lightly, and showing it on screen.",
        "Trimming off the final two syllables and saying 'arch-tec' while hoping classmates recognize the full architectural term from memory.",
      ],
      correct: 1,
      hint: "Split the word cleanly across all five syllables and mark the stressed chunk so middle consonants stay intact.",
    },
    practice: {
      prompt:
        "During a ninth-grade biology seminar, Priya needs to explain how 'enzymes' (/z/) work inside 'chloroplasts' (/k/, /r/, /s/). Which preparation strategy makes both technical words easy for the whole table to follow?",
      choices: [
        "Avoid naming either biology term and call both cell structures 'those tiny green lab parts.'",
        "Deliver both words at double pace so she moves past the consonant clusters right away.",
        "Mark the word chunks on her note card—'CHLO · ro · plasts' and 'EN · zymes'—and take a calm beat before each term.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each vocabulary strategy into the bin showing whether it chunks long technical terms clearly or blurs key syllables.",
      pairs: [
        ["Splitting 'e · lec · tro · mag · NET · ic' along its root boundary with a brief pause", "Chunks technical terms clearly bin"],
        ["Compressing 'stratosphere' into 'stras-fear' by skipping the middle syllable", "Blurs key syllables bin"],
        ["Adding custom syllable pauses for 'mi · cro · con · TROL · ler' in an AAC dictionary", "Chunks technical terms clearly bin"],
        ["Burying three unfamiliar five-syllable words inside one breathless run-on sentence", "Blurs key syllables bin"],
      ],
    },
    check: {
      prompt:
        "In earth science, Jordan uses an AAC device whose default voice reads 'agricultural' (/r/, /k/, /tʃ/) in a flat, garbled rush. What practical adjustment solves the issue before lab reports begin?",
      choices: [
        "Program spaced phonetic syllables in the AAC dictionary and pair the slide label 'ag · ri · CUL · tur · al.'",
        "Remove 'agricultural' from the soil-runoff report completely and replace it with an imprecise noun that changes the scientific finding.",
        "Leave the garbled synthesizer pronunciation unchanged and raise the speaker volume higher so the blurred term carries across the room.",
      ],
      correct: 0,
    },
    reteach:
      "Long high-school vocabulary words are rarely random strings of letters—they are built from interlocking Lego blocks such as 'micro-,' 'photo-,' 'bio-,' '-scope,' '-tural,' and '-systems.' When a term looks tangled, slice it into two or three familiar word chunks, underline the stressed beat, and spot the crisp consonants (/s/, /z/, /r/, /k/, /tʃ/) that give the word its shape. Giving a tiny half-beat before a technical term signals your listeners to lean in and catch every syllable.",
    transfer: {
      setting: "explaining a wiring part at a makerspace",
      prompt:
        "At a community library makerspace, you ask a mentor where to find a replacement 'microcontroller' (/k/, /r/) for your temperature sensor. Which delivery keeps every syllable crisp?",
      choices: [
        "Blur through 'micro-troller' hurriedly while waving toward three shelves of mixed hardware.",
        "Pause cleanly between word parts—'mi · cro · con · TROL · ler'—and show the part label on your phone or AAC screen.",
        "Ask only for a 'small gray circuit chip thing' without attempting the real part name or displaying its printed schematic.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which student routine demonstrates reliable pacing and syllable chunking for long ninth-grade technical terms?",
      choices: [
        "Skipping every long textbook word in class and asking lab partners to announce all science terms.",
        "Repeating an unfamiliar five-syllable term ten times nonstop without noting its parts or stress.",
        "Splitting words by morphemes and syllables, marking stressed beats and key sounds, and pairing pauses with visual or AAC text.",
      ],
      correct: 2,
      rubric: {
        what: "chunking long technical terms into morphemes or syllables and using relaxed pauses or visual/AAC anchors so every syllable stays clear",
        notYet:
          "Rushes through multi-syllable technical terms, dropping middle syllables, or omits course terms without attempting chunking or visual backup.",
        partly:
          "Breaks one familiar word into parts when prompted, needing support to spot stress beats, keep key sounds distinct, or pair a pause with text.",
        yes: "Consistently breaks unfamiliar technical words into clear word parts and syllables, paces delivery calmly, and uses visual or AAC supports as needed.",
      },
    },
  },

  "aivo.speech.9.speak-in-debate": {
    materials:
      "a personal debate access-plan sheet, claim-and-evidence note cards, AAC floor-holding buttons, and moderator pause-signal cards",
    stimulus:
      "Ninth-Grade Policy Debate Access Plan (Topic: Later High-School Start Times)\n• My Chosen Position: Shift first period from 7:45 a.m. to 8:30 a.m. using staggered district buses.\n• My Pre-Debate Access Agreement with Teacher:\n  1. Keep a three-bullet claim card or pre-loaded AAC argument buttons in front of me.\n  2. Use a visible six-second prep pause after an opponent's rebuttal before starting my reply.\n  3. Choose my delivery mode freely (relaxed spoken voice, AAC speaker, typed projection, or co-debater handoff) with zero penalty for natural stuttering or extra composing time.",
    teach:
      "Taking a clear stand in a ninth-grade debate can spike adrenaline for anyone, especially when opponents raise rapid counterpoints and the whole class is watching. You never have to choose between speaking fluently on demand and sitting out the debate. Building a personal debate access plan beforehand gives you structure under pressure: organize your core claim and two pieces of evidence on compact cards or AAC buttons, arrange a brief pause buffer before rebuttals, and pick a calming cue—such as lowering shoulder tension, using an easy start, or taking one steady breath—before you share your argument.",
    guided: {
      prompt:
        "Review the Debate Access Plan above. Immediately after the opposing team challenges bus costs, Malik feels tension rising in his chest before his rebuttal turn. What move from his plan supports his delivery best?",
      choices: [
        "Take his agreed six-second pause, glance at his bus-staggering card, and deliver his rebuttal calmly in his chosen mode.",
        "Jump into his reply in a split second while holding his breath so nobody sees him check his notes.",
        "Concede the bus-cost objection immediately and push his cards aside so his speaking turn ends right away.",
      ],
      correct: 0,
      hint: "Use the built-in pause buffer and structured evidence card rather than rushing into a tense rebuttal.",
    },
    practice: {
      prompt:
        "Two days before a ninth-grade civics forum on city bike lanes, Devon knows surprise follow-up questions sometimes trigger heavy speaking tension. Which preparation step builds a strong access plan?",
      choices: [
        "Request to sit out bike-lane research so he never has to share a position during Friday's forum.",
        "Wait silently until the moderator calls his name and hope the opposing panel skips asking any hard questions about commuter traffic.",
        "Email the teacher to set a brief prep signal before rebuttals and pre-build two flexible opener cards or AAC phrases.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each debate habit into the bin showing whether it builds a workable access plan or adds avoidable speaking pressure.",
      pairs: [
        ["Agreeing on a short pause signal with the moderator before rebuttal turns", "Builds a workable access plan bin"],
        ["Trying to memorize a three-page script word for word with zero bullet cues", "Adds avoidable speaking pressure bin"],
        ["Keeping concise claim-and-evidence bullets on index cards or AAC buttons", "Builds a workable access plan bin"],
        ["Demanding zero stuttering moments from yourself in order to count as persuasive", "Adds avoidable speaking pressure bin"],
      ],
    },
    check: {
      prompt:
        "During a lively ninth-grade literature debate, an opposing speaker interrupts mid-pause while Tessa is gathering her thought to answer. Which self-advocacy response holds her floor calmly?",
      choices: [
        "Raise her speaking volume into a shout and talk directly across the opponent's full counterargument to prove she feels confident.",
        "Use a hand cue or AAC floor button—'Hold on, I am still finishing my point'—then share her evidence calmly.",
        "Set down her prepared textual counterexample and remain completely quiet for the rest of the class debate to keep things peaceful.",
      ],
      correct: 1,
    },
    reteach:
      "Persuasive debating depends on sharp reasoning and solid evidence—not on talking without pauses or hiding natural speech differences. Before stepping into a debate, put three anchors in place: (1) a visual claim-and-evidence sheet or AAC deck so your mind does not scramble for facts, (2) a negotiated pause buffer with the teacher or moderator so you can gather your breath, and (3) a clear floor-holding phrase if someone jumps in early. When your access plan handles the logistics, your full focus stays on making your argument.",
    transfer: {
      setting: "speaking at a youth town hall",
      prompt:
        "At a community youth council meeting on extending weekend recreation-center hours, a council member asks an unexpected question about staffing costs. Using a debate access plan, how should you respond?",
      choices: [
        "Pause for a relaxed breath, say 'Let me check our staffing chart,' and share your volunteer-shift figure clearly.",
        "Blurt out the very first rough estimate immediately so there is zero silence at the podium.",
        "Step away from the table without answering and let another group pull the weekend-hours proposal off the agenda.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which ninth-grade student plan best demonstrates taking a clear debate position with a reliable, self-chosen access strategy?",
      choices: [
        "Skipping debate research and practice altogether because taking a public stand feels intimidating whenever classmates raise counterpoints.",
        "Delivering every rebuttal at nonstop speed with zero breath breaks so opponents cannot find any space to ask follow-up questions.",
        "Prepping concise claim cards or AAC phrases, setting a pause cue with the moderator, and sharing evidence calmly.",
      ],
      correct: 2,
      rubric: {
        what: "stating and defending a clear position in a structured debate while using a chosen access plan, pacing cue, or multimodal support",
        notYet:
          "Withdraws from stating a position under discussion pressure or rushes through replies without using a planned pause or organizational support.",
        partly:
          "Shares an initial claim from notes, needing a reminder to use a pause buffer or floor-holding cue when responding to counterarguments.",
        yes: "States a reasoned position clearly in a chosen mode and independently applies a planned access strategy (pause buffer, note/AAC cue, floor hold) during debate exchanges.",
      },
    },
  },

  "aivo.speech.9.sustain-projection": {
    materials:
      "a vocal-comfort presentation checklist, room-acoustics diagram, water bottle, slide pacing marks, and optional microphone or AAC playback cable",
    stimulus:
      "Comfortable Projection & Room-Setup Checklist (Grade 9 Auditorium Showcase)\n• Before Presenting: Hydrate with plain water, stand or sit upright with relaxed shoulders, and check room acoustics from the third row.\n• During Delivery:\n  - Orient toward the audience instead of talking into the projection wall or floor.\n  - Take relaxed mid-sentence breath refills at slide transitions rather than squeezing out long phrases on empty air.\n  - Let room tools do the heavy lifting: clip on the lapel mic, angle an AAC speaker toward listeners, or invite a partner to alternate slides if your throat feels tight or dry.",
    teach:
      "Many ninth graders assume that reaching the back row of a classroom or auditorium means pushing harder from the throat. Squeezing the neck muscles and shouting over room noise leaves your voice tired, dry, or hoarse afterward—and actually makes words less crisp. Comfortable projection relies on smart mechanics and smart room setup instead: steady hydration, relaxed posture, facing listeners directly so sound travels forward, pacing breath refills at natural punctuation stops, and switching smoothly to a microphone, room speaker, captions, or partner split whenever a long rehearsal starts feeling effortful.",
    guided: {
      prompt:
        "Look at the Comfortable Projection Checklist above. Halfway through rehearsing a six-minute history showcase in a large lecture room, Caleb notices his throat feeling tight because he has been speaking while turned toward his slides. Which adjustment protects his vocal comfort best?",
      choices: [
        "Clear his throat forcefully every thirty seconds and raise his pitch across the lecture wall.",
        "Face listeners directly, sip water, pace breaths at slide shifts, and switch on the room microphone if helpful.",
        "Push straight through three more full timed run-throughs with zero water breaks so his throat toughens up before tomorrow's showcase.",
      ],
      correct: 1,
      hint: "Look for the adjustment that reduces throat effort by fixing body orientation, hydration, breath pacing, and room support.",
    },
    practice: {
      prompt:
        "During ninth-grade theater blocking in a big auditorium, Nora has twenty lines across Act One and wants to finish rehearsal without feeling hoarse afterward. Which rehearsal routine supports sustainable projection?",
      choices: [
        "Sip water between scenes, refill breath at punctuation, face downstage, and use a stage mic when offered.",
        "Drink icy sodas before blocking and shout every stage cue loudly from the back curtain.",
        "Whisper every line tightly all week, then leap straight to shouting onstage on opening night.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Drag each presentation habit into the bin showing whether it protects vocal comfort across a talk or increases unnecessary vocal strain.",
      pairs: [
        ["Pausing at slide transitions for a relaxed breath and facing the seated audience", "Protects vocal comfort bin"],
        ["Trying to finish an entire six-line paragraph on the very last drop of breath", "Increases vocal strain bin"],
        ["Connecting a handheld mic or alternating slide sections with a project partner", "Protects vocal comfort bin"],
        ["Shouting over chair scraping and hallway chatter instead of waiting for quiet", "Increases vocal strain bin"],
      ],
    },
    check: {
      prompt:
        "Why does facing your slide screen while speaking often cause ninth graders to push their voice harder than necessary?",
      choices: [
        "Classroom projector lamps give off static waves that physically block human speech from crossing an ordinary tiled room.",
        "Auditorium acoustics always project clearest when a presenter faces the projection wall completely instead of the seated rows.",
        "Sound travels away from listeners into the wall, prompting puzzled looks that tempt you to strain louder.",
      ],
      correct: 2,
    },
    reteach:
      "Easy-to-hear presenting is about efficiency, never brute force. Think of a well-tuned acoustic guitar: sound carries because the instrument is open toward the room, not because someone slams the strings until they snap. Hydrate with water, face your listeners, refill your breath cleanly at commas and slide changes, wait for room chatter to settle before starting, and treat microphones, AAC speakers, captions, and partner handoffs as everyday pro tools—not last resorts.",
    transfer: {
      setting: "leading a greenhouse tour for visiting families",
      prompt:
        "You are guiding twelve parents through a bright school greenhouse where a cooling fan hums near the south doorway. How can you explain the hydroponics beds clearly without straining your voice?",
      choices: [
        "Stand beneath the humming fan facing away from visitors and shout over the motor noise.",
        "Gather visitors in a closer semicircle away from the fan, face them calmly, and use labeled cards or a mini-mic.",
        "Deliver the entire fifteen-minute greenhouse explanation nonstop without pausing for breath or showing visitors the printed nutrient chart.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which ninth-grade showcase plan shows sustainable, strain-free setup for keeping a full presentation easy for an audience to hear?",
      choices: [
        "Hydrating ahead, facing listeners, pacing breaths at visual shifts, and using a mic, speaker, or partner split if throat fatigue starts.",
        "Ignoring early throat dryness during dress rehearsal and pushing volume louder on every slide so the teacher notices strong vocal energy.",
        "Delivering the whole showcase in an intense forced whisper because whispering eliminates throat tension during long presentations.",
      ],
      correct: 0,
      rubric: {
        what: "setting up and pacing a presentation to stay easy to hear while protecting vocal comfort and avoiding throat strain",
        notYet:
          "Relies on pushing volume against room noise, speaks away from listeners, or ignores early signs of vocal fatigue without adjusting setup.",
        partly:
          "Uses one helpful habit such as drinking water or facing forward, needing a prompt to pace breath pauses or bring in a mic or multimodal support.",
        yes: "Combines listener-facing orientation, steady breath pacing, hydration, and amplification or multimodal backup to keep a full presentation comfortable and audible.",
      },
    },
  },

  "aivo.speech.9.use-amplification": {
    materials:
      "a campus acoustic-tool selector card, portable voice amplifier or classroom mic guide, seating-layout sketch, and visual/AAC caption backup options",
    stimulus:
      "Campus Acoustic Tool Selector (Grade 9 Large & Noisy Spaces)\n• Gymnasium Club Fair (heavy echo + 80 talking students): Use a tabletop poster QR board + lapel speaker or lean into a quiet hallway alcove for one-on-one chats.\n• Outdoor Track Bleachers (wind + wide spacing): Use a portable megaphone/voice amp or gather teammates into a tight semicircle before calling plays.\n• Woodworking / Culinary Lab (exhaust hoods + machinery): Pause equipment briefly before instructions, step closer to your partner, or hold up a whiteboard/typed phone note.",
    teach:
      "Big echoes, wind outdoors, cafeteria crowds, and shop fans create acoustic walls that no human voice or small tablet speaker was built to overpower solo. When the space fights your message, the smartest move is changing the room setup or picking an amplification tool—not yelling until your throat hurts. Depending on the setting, you can plug into a classroom microphone, wear a lightweight personal amplifier, connect an AAC device to a portable Bluetooth speaker, move your group closer together, step out of fan noise, or project crisp text on a display screen.",
    guided: {
      prompt:
        "Check the Campus Acoustic Tool Selector above. During a ninth-grade freshman club fair inside an echoing gymnasium, twenty students crowd around the robotics booth. Which choice keeps explanations effortless to hear?",
      choices: [
        "Stand behind the table shouting robotics specs over the jazz booth for the full club fair.",
        "Turn off the demo monitor and whisper meeting dates to visitors standing back in the aisle.",
        "Pair a bold printed FAQ board with a portable lapel speaker or step toward the quieter side wall for chats.",
      ],
      correct: 2,
      hint: "Choose a tool or spatial shift that lets the room work for you instead of competing with gym noise.",
    },
    practice: {
      prompt:
        "During an outdoor ninth-grade ecology walk beside a busy roadway, Liam uses a speech-generating tablet whose built-in speaker gets drowned out by passing buses. What tool solves the barrier cleanly?",
      choices: [
        "Zip his tablet into his backpack for the walk and skip logging tree-bark notes with his group.",
        "Clip a compact Bluetooth speaker to his lanyard or angle his large-text screen once the group steps off the curb.",
        "Press his tablet's repeat button ten times in a row while standing directly next to an idling city bus exhaust pipe at the crosswalk.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each noisy-space response into the bin showing whether it adapts the room or tool smartly or forces voice against room noise.",
      pairs: [
        ["Connecting an AAC tablet to a portable tabletop speaker during an assembly panel", "Smart room or tool adaptation bin"],
        ["Trying to shout over an active culinary-lab exhaust fan from across the kitchen", "Forces voice against room noise bin"],
        ["Gathering five teammates into a tight semicircle away from cafeteria trays", "Smart room or tool adaptation bin"],
        ["Refusing an available classroom lapel mic even though back-row peers cannot hear", "Forces voice against room noise bin"],
      ],
    },
    check: {
      prompt:
        "In a noisy ninth-grade automotive or robotics lab where a ventilation fan stays on all period, two partners need to coordinate four wiring steps safely. Which setup works best?",
      choices: [
        "Step closer on the quieter side of the bench and pair brief spoken or signed cues with a written checklist.",
        "Stand at opposite ends of the bench yelling wire color codes over the ventilation fan.",
        "Guess which wire plugs into each terminal without checking so nobody raises their voice.",
      ],
      correct: 0,
    },
    reteach:
      "Professional teachers, tour guides, and stage managers use microphones, speakers, closer huddles, and visual boards every day because acoustics—not effort—decide what reaches the back row. Before you speak or trigger AAC in a large or noisy space, run a quick three-second room scan: (1) Can I add a mic or external speaker? (2) Can we move closer or away from noise? (3) Can a slide, whiteboard, or text screen carry the key details? Pick the tool that fits the room and save your energy for your ideas.",
    transfer: {
      setting: "coordinating volunteers at a Saturday park cleanup",
      prompt:
        "At a breezy community park pavilion, you need to share trash-sorting zones with fifteen teenage volunteers spread across the lawn. What acoustic choice works best?",
      choices: [
        "Read the entire sorting instruction sheet from behind the parking-lot fence while volunteers stay scattered across the windy lawn.",
        "Skip sharing sorting directions altogether and hope every teenage volunteer guesses which bin collects glass versus yard trimmings.",
        "Gather volunteers into a close semicircle sheltered by the pavilion wall, show a color map, or use a portable amp.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which ninth-grade decision shows effective use of amplification or spatial tools in a challenging acoustic environment?",
      choices: [
        "Testing how loudly your voice carries across a packed auditorium without asking for a mic.",
        "Spotting echo or fan noise early and choosing a mic, portable speaker, closer huddle, or visual display instead of straining.",
        "Withdrawing from every club event held in a gym, cafeteria, or field because rooms get noisy.",
      ],
      correct: 1,
      rubric: {
        what: "selecting amplification, external speakers, closer positioning, or visual backup to communicate comfortably in large or noisy spaces",
        notYet:
          "Strains voice against background noise or avoids communicating in large rooms without considering available tools or spatial adjustments.",
        partly:
          "Identifies that a room is too loud or wide, needing a cue to pick a concrete support like a microphone, closer semicircle, or visual board.",
        yes: "Proactively matches room barriers with practical tools—microphone, portable speaker, closer grouping, or visual/text backup—to stay audible without strain.",
      },
    },
  },

  "aivo.speech.9.voluntary-stuttering": {
    materials:
      "an SLP-guided strategy overview card, personal comfort-rating thermometer, low-stakes vs. high-stakes scenario cards, and a choice-log reflection sheet",
    stimulus:
      "Learner Choice Guide: Voluntary Stuttering (Optional SLP-Guided Tool)\n• What It Is: Intentionally adding a light, easy repetition or gentle bounce on a chosen non-feared word in a low-stakes moment (for example, 'c-c-coffee' at a quiet counter).\n• Why Some Teens Choose to Try It with Their SLP: Practicing an easy, relaxed stutter on purpose can shrink the fear of stuttering, lower body tension, and remind you that listeners still treat you respectfully.\n• Essential Choice Rules:\n  1. 100% Optional — ONLY try it if YOU decide you want to explore it with your speech-language pathologist.\n  2. Low-Stakes First — Never feel pressured to test a brand-new technique during a graded test or high-stakes interview.\n  3. Equal Alternatives — Choosing NOT to use voluntary stuttering—or using pauses, easy starts, AAC, or typing—is always equally valid.",
    teach:
      "When you stutter, much of the exhaustion can come from bracing against the next word or worrying about how a listener will react. Some older students work with their speech-language pathologist to explore an optional technique called voluntary stuttering—intentionally placing a relaxed, gentle stutter on a safe word in a low-pressure setting to test out staying calm when stuttering happens. Just as important is knowing that voluntary stuttering is a personal choice, never a requirement or a test of bravery. Together with your SLP, you decide whether trying it fits your goals, where it feels low-risk, or whether a different support suits you better right now.",
    guided: {
      prompt:
        "Review the Learner Choice Guide above. Ninth grader Sam meets with his SLP to talk about voluntary stuttering for the first time. Which plan follows safe, learner-centered SLP guidelines?",
      choices: [
        "Review the goal with his SLP, choose whether he wants to test it, and try one easy bounce in a low-stakes chat if willing.",
        "Promise classmates he will use voluntary stuttering across tomorrow's graded assembly without SLP prep.",
        "Treat voluntary stuttering as a mandatory rule he must pass before requesting extra wait time or printed presentation notes.",
      ],
      correct: 0,
      hint: "Remember that voluntary stuttering is strictly optional, planned alongside an SLP, and tested only in low-stakes moments if chosen.",
    },
    practice: {
      prompt:
        "After reading about voluntary stuttering with her SLP, Maya decides she feels more comfortable using calm pauses and written presentation cues this semester instead. How should that decision be treated?",
      choices: [
        "As a sign she refuses communication work and should be assigned mandatory drills anyway.",
        "As a completely valid self-advocacy choice that her SLP respects while supporting her preferred tools.",
        "As proof that voluntary stuttering works only for adults and never belongs in high school.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each statement about voluntary stuttering into the bin showing whether it aligns with safe, learner-chosen SLP practice or misunderstands the technique.",
      pairs: [
        ["Deciding jointly with an SLP whether to try one relaxed bounce at a quiet bookstore", "Safe learner-chosen SLP practice bin"],
        ["Being told by a peer or teacher that you have to stutter on purpose to pass class", "Misunderstands or pressures technique bin"],
        ["Testing voluntary stuttering to lower fear and muscle tension rather than hide stuttering", "Safe learner-chosen SLP practice bin"],
        ["Using voluntary stuttering as a supposed quick cure meant to erase stuttering forever", "Misunderstands or pressures technique bin"],
      ],
    },
    check: {
      prompt:
        "If a ninth grader chooses with their SLP to experiment with voluntary stuttering once in a low-risk setting, what outcome are they checking for?",
      choices: [
        "Whether every trace of natural stuttering vanishes permanently from their speech after a single afternoon at the school store.",
        "Whether strangers behind the counter give them a numerical fluency score out of ten at the end of a brief greeting.",
        "Whether a calm, chosen stutter feels less tense and shows the listener still handles the exchange normally.",
      ],
      correct: 2,
    },
    reteach:
      "Picture voluntary stuttering as an optional confidence experiment run strictly on your terms. When stuttering only happens by surprise, your body can tense up trying to dodge it. Testing one relaxed, intentional stutter on an easy word—only if you want to, and planned alongside your SLP—lets you stay in the driver's seat and notice that the world keeps turning calmly. If you decide 'not for me right now,' that answer deserves full respect, and every other tool—pauses, pacing, AAC, notes, or passing—remains open.",
    transfer: {
      setting: "planning low-stakes practice with an SLP",
      prompt:
        "During an SLP session, Jordan says he feels curious about trying voluntary stuttering once this week and asks which setting counts as truly low-stakes. Which option fits best?",
      choices: [
        "Asking a panel of three unfamiliar district grant judges to fund a major school robotics project during his first public pitch.",
        "Asking a friendly school librarian where the graphic-novel shelf sits during a quiet study hall, with full freedom to skip it.",
        "Calling an urgent pharmacy line when his family needs time-sensitive prescription details during Friday evening rush hour.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which ninth-grade reflection accurately shows informed decision-making around the SLP-guided technique of voluntary stuttering?",
      choices: [
        "Explains that it is an optional SLP tool for lowering tension in low-risk chats, and states clearly whether they choose to try it.",
        "Believes voluntary stuttering must be forced onstage in front of large assemblies until all nervousness disappears permanently.",
        "Assumes choosing to skip voluntary stuttering means giving up on joining ninth-grade seminars and group discussions altogether.",
      ],
      correct: 0,
      rubric: {
        what: "understanding the purpose and optional nature of voluntary stuttering and making an informed, pressure-free choice with an SLP",
        notYet:
          "Treats voluntary stuttering as mandatory, frames it as a cure to erase stuttering, or picks high-stakes pressure settings without SLP input.",
        partly:
          "Describes what voluntary stuttering is in general terms, needing support to emphasize learner choice or distinguish low-stakes from high-stakes settings.",
        yes: "Accurately describes voluntary stuttering as an optional, SLP-guided tension-lowering experiment and articulates a personal, respected choice about trying or skipping it.",
      },
    },
  },

  "ccss.ela.sl.9-10.1": {
    materials:
      "a seminar discussion-stems card, collaborative topic tracker, partner-bridge note sheet, and multimodal turn tools (voice, AAC, shared chat, note cards)",
    stimulus:
      "Ninth-Grade Civic Seminar Exchange — Extended Library Hours Proposal\n• Maya: 'Keeping the public library open until 8:00 p.m. on weekdays gives ninth graders a quiet, free place to finish homework after sports or club practice.'\n• Response A: 'I think the city parks should also repaint the outdoor basketball courts this spring.'\n• Response B: 'Building on Maya's point about after-practice homework space, adding a late youth bus loop at 8:05 p.m. would make sure students without car rides can actually use those extra hours safely.'",
    teach:
      "Effective ninth-grade discussions are woven together like a relay rather than a row of separate speeches. When you enter a seminar, lab debrief, or council meeting—whether by voice, AAC, sign, or shared chat—two moves elevate your contribution immediately: first, name and extend a specific idea a classmate just raised; second, attach clear reasoning for your own angle. Even when you push back on a point, anchoring your turn to what a partner actually said keeps the whole group thinking deeper instead of resetting the topic every thirty seconds.",
    guided: {
      prompt:
        "Compare Response A and Response B in the Civic Seminar Exchange above. Why does Response B advance the collaborative discussion more effectively?",
      choices: [
        "Response B pivots the seminar to an unrelated parks topic so peers stop debating library hours.",
        "Response B echoes Maya's sentence word for word without adding any practical detail or reason.",
        "Response B connects directly to Maya's after-practice access point and adds transit safety to strengthen the proposal.",
      ],
      correct: 2,
      hint: "Look for the response that explicitly picks up Maya's thread and develops it with a linked reason.",
    },
    practice: {
      prompt:
        "In a ninth-grade biology lab debrief, Tariq points out that shady north-wall seedlings grew thinner stems than sunny window seedlings. Which turn best builds on Tariq's observation and adds a reasoned next point?",
      choices: [
        "Linking to Tariq's stem data, checking soil moisture at both spots tests whether light alone drove the difference.",
        "Announcing that you enjoy studying marine wildlife more than measuring bean seedlings in lab.",
        "Telling Tariq 'Yeah, totally agree with what you measured' and shutting your lab binder immediately without offering a follow-up reason.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Drag each seminar remark into the bin showing whether it develops a partner's idea with reasoning or drops the thread without building.",
      pairs: [
        ["'Adding to Priya's cost estimate, bulk recycling bins pay back their fee within one semester.'", "Develops a partner's idea bin"],
        ["'Good point—by the way, did anyone check the lunch menu for Friday?'", "Drops thread or adds no reason bin"],
        ["'To stretch Devon's reading of the ending, the letter in chapter four also hints at regret.'", "Develops a partner's idea bin"],
        ["'I disagree with that completely because I just feel differently about it.'", "Drops thread or adds no reason bin"],
      ],
    },
    check: {
      prompt:
        "During a ninth-grade English circle, Hannah uses typed chat projected on the group tablet to participate. After Luis argues that the narrator hides key facts out of loyalty, which typed entry best develops Luis's idea?",
      choices: [
        "Typing 'Loyalty is an interesting theme word' with no specific link to the chapter or follow-up.",
        "Typing 'Building on Luis's point, skipping the warning to his sister in Scene 3 suggests fear alongside loyalty.'",
        "Typing a detailed recap of an unrelated mystery movie before classmates finish unpacking Scene 3.",
      ],
      correct: 1,
    },
    reteach:
      "Whenever you prepare to step into a high-school conversation, try the simple 'Hook + Reason' frame: start by naming a classmate's idea ('Building on Maya's point about...', 'Testing what Tariq noticed about...'), then deliver your own reasoned extension, example, or respectful twist ('...because...', '...which also means...'). That two-part rhythm works identically whether you speak aloud, send an AAC message, sign through an interpreter, or post in a structured seminar chat.",
    transfer: {
      setting: "planning a youth mural at a neighborhood center",
      prompt:
        "At a community center youth meeting, a peer suggests painting local transit workers into the entryway mural to honor neighborhood helpers. How do you enter the discussion and build on that suggestion persuasively?",
      choices: [
        "Cut in immediately to propose painting abstract geometric stripes instead without ever acknowledging the neighborhood-helpers concept.",
        "Nod silently throughout the session while drafting an isolated mural sketch on scrap paper to hand only to the director afterward.",
        "Build on honoring transit workers by adding bilingual quote ribbons from daily riders to highlight community impact.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which seminar contribution best demonstrates entering a Grade 9 collaborative discussion, picking up a peer's idea, and advancing a reasoned position?",
      choices: [
        "Waiting for a gap, thanking a peer politely, and switching to an unrelated campus event.",
        "Citing a partner's point, showing how a new detail extends or qualifies it, and backing that view with reasoning.",
        "Delivering a memorized three-minute speech on your own favorite angle regardless of what the previous three classmates just shared.",
      ],
      correct: 1,
      rubric: {
        what: "entering a collaborative discussion in any mode, explicitly developing a partner's point, and supporting one's own position with clear reasoning",
        notYet:
          "Makes off-topic remarks, repeats a peer's idea without adding reasoning, or delivers isolated statements disconnected from group turns.",
        partly:
          "References a classmate's turn or states a personal view with a reason, needing a cue to connect both pieces cleanly in the same exchange.",
        yes: "Enters discussions respectfully via voice, AAC, chat, or sign, builds explicitly on peers' ideas, and develops a clear, reasoned position.",
      },
    },
  },

  "ccss.ela.sl.9-10.1a": {
    materials:
      "a prepared source-evidence card, seminar citation checklist, inquiry-question frame sheet, and shared digital notes or AAC quote bank",
    stimulus:
      "Prepared Source Card — Ninth-Grade Urban Heat Seminar\n• Group's Opening Assumption: 'Installing shade awnings at bus stops will cool every neighborhood equally.'\n• Jordan's Researched Evidence: City Planning GIS Heat Report (2025) measured 8°F hotter pavement temperatures and 19-minute average waits along east-side bus routes compared with shaded west-side blocks.\n• Discussion-Opening Move: 'According to the 2025 City GIS Heat Report, east-side bus corridors sit 8°F hotter with 19-minute waits. Given that gap, should our recommendation prioritize east-side tree canopies first instead of splitting awnings evenly?'",
    teach:
      "Coming prepared to a high-school discussion means more than bringing a folded article in your backpack—it means bringing a specific, verified piece of evidence that actually shifts how the group thinks. Notice how strong evidence works in two steps: first, cite the source and exact finding cleanly so everyone can check where it came from; second, use that finding to pose an open question that tests the group's starting assumption. Preparing one sharp source card—written, typed, or saved on an AAC button—turns a routine opinion swap into genuine inquiry.",
    guided: {
      prompt:
        "Examine Jordan's Prepared Source Card above. What makes Jordan's discussion move effective for stimulating a well-reasoned exchange?",
      choices: [
        "Jordan cites an anonymous rumor claiming east-side students dislike waiting at bus stops.",
        "Jordan cites a verified GIS finding and uses it to open a concrete funding-priority question for the group.",
        "Jordan reads four pages of dense planning jargon aloud without connecting numbers to the proposal.",
      ],
      correct: 1,
      hint: "Look at how Jordan pairs a clear, verifiable citation with an open question that challenges the group's initial assumption.",
    },
    practice: {
      prompt:
        "Before a ninth-grade health seminar on teen sleep, Elena researches a state pediatric study showing later start times lowered morning tardiness by 22% across four districts. How should she introduce that source to deepen the discussion?",
      choices: [
        "Wait until the final minute and say 'Some study backed late starts' with no data or question.",
        "Declare that the pediatric study settles the entire debate so classmates concerned about athletic bus routes should stop raising points.",
        "Cite the four-district 22% tardiness drop and ask how those gains weigh against the after-school bus tradeoffs raised earlier.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each discussion contribution into the bin showing whether it uses researched evidence to open inquiry or relies on an untied citation or hunch.",
      pairs: [
        ["Citing a 2024 county water table and asking whether fertilizer runoff shifted seasonal counts", "Uses researched evidence for inquiry bin"],
        ["Saying 'I read somewhere online that creeks are fine' with no source or follow-up question", "Relies on hunch or untied citation bin"],
        ["Sharing a primary 1935 CCC worker letter via AAC and asking how it complicates textbook claims", "Uses researched evidence for inquiry bin"],
        ["Dropping a long raw URL in class chat without explaining what fact it proves or why it matters", "Relies on hunch or untied citation bin"],
      ],
    },
    check: {
      prompt:
        "During a ninth-grade world-history discussion on industrial factories, Marcus reads a short primary-source ledger showing mill wages rose 5% while local rent rose 28%. Why is pairing those two researched figures stronger than citing wages alone?",
      choices: [
        "Pairing wages with rent avoids distortion and opens a grounded question about workers' real living costs.",
        "Citing any two historical percentages automatically settles a class seminar even when neither figure comes from the region studied.",
        "Mentioning rent increases removes the need to tell classmates which historical archive or year the mill ledger came from.",
      ],
      correct: 0,
    },
    reteach:
      "Think of a prepared source as a flashlight you bring into a dim room: waving it randomly blinds people, while aiming it at a neglected corner changes what everyone sees. Before discussion starts, write or store a three-part card: (1) Who produced this source and when? (2) What single finding or quote matters most? (3) What open question does this evidence raise for our group? That concise setup works smoothly in spoken dialogue, AAC playback, or typed seminar notes.",
    transfer: {
      setting: "attending a school-board budget listening session",
      prompt:
        "Your student team wants to keep funding for late afternoon activity buses. You bring district attendance records showing 64% of after-school tutoring attendees ride those buses. How do you present that source to prompt thoughtful board discussion?",
      choices: [
        "Cite the 64% tutoring-rider figure from district records and ask how cutting routes would affect ninth-grade credit recovery.",
        "Hand board members a raw thirty-page spreadsheet without highlighting the tutoring percentage or framing a question.",
        "Tell board members 'Everyone says cutting the bus is unfair' while leaving the district attendance records in your folder.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which student action best shows coming prepared with researched evidence that genuinely advances a ninth-grade discussion?",
      choices: [
        "Skimming one dramatic headline five minutes before homeroom and repeating that headline verbatim whenever a lull occurs in class.",
        "Keeping researched note cards closed inside a private binder so classmates cannot check or question how the figures were collected.",
        "Citing a credible researched finding and pairing it with an open question that tests a group assumption.",
      ],
      correct: 2,
      rubric: {
        what: "coming prepared to discussions with verified, cited research and using it to stimulate an open, well-reasoned group inquiry",
        notYet:
          "Relies on personal guesses, unnamed internet claims, or raw facts disconnected from the group's discussion questions.",
        partly:
          "Brings a relevant fact or source title to the table, needing a prompt to connect the evidence clearly to an inquiry question for peers.",
        yes: "Explicitly cites credible researched evidence in a chosen mode and frames a thoughtful question that deepens the group's reasoning.",
      },
    },
  },

  "ccss.ela.sl.9-10.1b": {
    materials:
      "a group-charter planning sheet, discussion-role cards, participation-norm menu (including AAC/chat wait time), and milestone-deadline tracker",
    stimulus:
      "Group Charter Template — Freshman Civic Podcast Team (4 Students, 2 Weeks)\n• Roles: Facilitator (tracks turn order & 5-second pause for AAC/chat), Evidence Keeper (verifies citations), Media/Caption Lead (edits transcript & visuals), Milestone Lead (checks Thursday script checkpoint).\n• Participation Norms: One speaker or message at a time; spoken, AAC, typed-chat, and written-card ideas carry equal weight.\n• Decision Rule: Seek consensus first; if deadlocked after ten minutes of pros and cons, hold a majority vote and record any unresolved concern in the notes.",
    teach:
      "High-school group projects rarely stall because students lack ideas—they stall because teams jump straight into work without agreeing on who owns what, how every communication mode gets heard, when drafts are due, and how ties get broken. Taking five calm minutes upfront to build a simple group charter prevents resentment and confusion later. Agree on distinct rotating or matched roles, set explicit inclusive participation norms (such as wait time for AAC or typed turns), pick one realistic midpoint checkpoint, and name a fair decision-making rule before disagreements ever surface.",
    guided: {
      prompt:
        "Review the Civic Podcast Group Charter above. Two teammates split 2-to-2 over which local issue to interview first. According to the charter, what helps the group resolve the deadlock fairly?",
      choices: [
        "Follow the charter rule: weigh pros and cons briefly, test a compromise, or run the agreed tie-break method.",
        "Let the loudest teammate pick the interview topic while the quieter half skips the script draft.",
        "Spend the entire two-week production window repeating the exact same arguments without setting a checkpoint or checking with the teacher.",
      ],
      correct: 0,
      hint: "Notice how a pre-agreed decision rule gives the team a fair, predictable path forward when opinions split.",
    },
    practice: {
      prompt:
        "Four ninth graders form a science-fair exhibit team, and one teammate contributes via AAC and shared notes. Which opening charter agreement best sets up roles, norms, and a realistic deadline?",
      choices: [
        "Assign every slide to one student, skip deadlines, and invent team rules only if conflict starts.",
        "Match clear roles across all four members, include a five-second pause for AAC/chat turns, and set a Wednesday draft check.",
        "Have all four teammates edit the exact same intro paragraph without deciding who checks the graph.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each team-planning statement into the bin showing whether it sets a clear norm, role, or decision rule or leaves a vague plan inviting gridlock.",
      pairs: [
        ["'Let's confirm rough draft graphs by Thursday at 3:00 p.m. and vote if two layouts tie.'", "Clear norm, role, or rule bin"],
        ["'Everyone just work on whatever looks interesting whenever you get around to it.'", "Vague plan inviting gridlock bin"],
        ["'Facilitator pauses five seconds between turns so spoken, typed, and AAC inputs all land.'", "Clear norm, role, or rule bin"],
        ["'We do not need roles because good friends never disagree about deadlines.'", "Vague plan inviting gridlock bin"],
      ],
    },
    check: {
      prompt:
        "Why does setting a midpoint checkpoint—like 'outline approved Wednesday'—work better than listing only the final presentation date on a ninth-grade team charter?",
      choices: [
        "Midpoint checkpoints let teachers compress a two-week research unit into a single overnight assignment without notifying groups.",
        "Checkpoints remove the need for teammates to decide upfront who verifies research sources versus who formats accessible slides.",
        "Early checkpoints spot missing data, uneven workloads, or access snags while the team still has time to adjust.",
      ],
      correct: 2,
    },
    reteach:
      "Think of a collegial group charter as the rulebook everyone signs before kickoff. Without it, the loudest voice accidentally runs the room and deadlines sneak up overnight. Lock down four short lines before diving into content: (1) Who holds which role? (2) How do we make sure every voice—spoken, typed, signed, or AAC—gets clean space? (3) What is our midpoint checkpoint? (4) How do we break a tie fairly? Five minutes of shared setup saves hours of friction.",
    transfer: {
      setting: "organizing a neighborhood food drive",
      prompt:
        "Five teens meet after school to organize a weekend canned-food drive for a local pantry, and two members want flyers while three want social-media posts. What collegial planning step gets the crew moving together?",
      choices: [
        "Encourage the flyer supporters to leave early so the remaining three members avoid hearing other ideas.",
        "Assign roles for both flyers and digital posts, set a Thursday print check, and agree on a fair voting rule.",
        "Spend the entire after-school planning block debating logo colors without deciding who calls the food pantry about donation crate sizes.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which ninth-grade team kickoff best demonstrates setting collegial rules, individual roles, realistic checkpoints, and fair decision-making?",
      choices: [
        "Setting clear roles, inclusive pause norms for all communication modes, a midpoint draft check, and a transparent tie-break rule.",
        "Appointing one organized teammate to build every section silently while three peers applaud onstage.",
        "Skipping explicit norms altogether because setting turn rules and checkpoints feels too structured.",
      ],
      correct: 0,
      rubric: {
        what: "collaborating with peers to set inclusive discussion norms, clear roles, realistic checkpoints, and fair decision-making rules",
        notYet:
          "Starts group work without clarifying roles, participation norms, or checkpoints, or lets one person dictate decisions unilaterally.",
        partly:
          "Helps divide tasks among teammates, needing a cue to add inclusive turn-taking norms, a midpoint checkpoint, or a clear tie-breaking method.",
        yes: "Works collaboratively to define equitable roles, multimodal participation norms, realistic milestones, and a transparent group decision rule.",
      },
    },
  },

  "ccss.ela.sl.9-10.1c": {
    materials:
      "a conversation-propelling question bank, inclusive-invitation stem cards, broader-theme map, and shared discussion tracker",
    stimulus:
      "Inclusive Probing Moves — Ninth-Grade Journalism Ethics Circle\n• Immediate Case: Should the school paper print an unverified hallway tip claiming cafeteria trays are being thrown away instead of washed?\n• Broader-Theme Question: 'How does deciding whether to verify this school tip connect to the bigger standard professional newsrooms use to earn public trust?'\n• Low-Pressure Inclusion Invite: 'Sam and Priya haven't had an opening yet—would either of you like to add a reaction via voice, chat, or AAC, or pass for now?'",
    teach:
      "When a class discussion starts circling the exact same detail, one thoughtful question can lift the whole group onto wider ground. Propelling a conversation means asking questions that link a local example to a larger theme, test an unexamined claim gently, or verify what a conclusion rests on. Just as vital is noticing who has not had space to enter—and opening the door without putting anyone on the spot. Inviting a quieter peer with genuine options ('Would you like to weigh in via voice, chat, or AAC, or pass for now?') widens the circle while respecting autonomy.",
    guided: {
      prompt:
        "Look at the Journalism Ethics Circle stimulus above. Why is the Low-Pressure Inclusion Invite effective for bringing more voices into a ninth-grade seminar?",
      choices: [
        "It requires Sam and Priya to deliver an impromptu spoken argument on the spot so they stop waiting for a clear opening.",
        "It shifts the journalism ethics circle permanently into a private side conversation between only two students.",
        "It opens clear space for quieter peers, honors multiple communication modes, and keeps passing completely okay.",
      ],
      correct: 2,
      hint: "Notice how the invitation creates space while protecting choice and multimodal access.",
    },
    practice: {
      prompt:
        "In a ninth-grade literature circle on Antigone, three classmates spend ten minutes debating whether the guard looked nervous in Scene 1. Which question propels the conversation toward a broader theme?",
      choices: [
        "'How does the guard's fear of delivering bad news connect to our broader theme about speaking truth to powerful rulers?'",
        "'Did the palace guard wear leather sandals or cloth boots when he crossed the royal courtyard in Scene 1 of the play?'",
        "'Can everyone please stop discussing Scene 1 right now because I already completed my reading response journal on Scene 4?'",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each facilitator move into the bin showing whether it broadens thinking and includes voices respectfully or narrows talk and pressures classmates.",
      pairs: [
        ["'How does our local bus fare debate connect to citywide equity for working families?'", "Broadens thinking or invites voices bin"],
        ["'You haven't said a word all period—give us your opinion right now so we can grade you.'", "Narrows talk or pressures classmates bin"],
        ["'Before we vote, could we check whether our cost conclusion rests on verified data—and invite anyone who hasn't jumped in?'", "Broadens thinking or invites voices bin"],
        ["'Only people who agree with Option A should ask follow-up questions during the last five minutes.'", "Narrows talk or pressures classmates bin"],
      ],
    },
    check: {
      prompt:
        "During a ninth-grade coding-ethics roundtable, one student claims 'Automated resume filters are always fairer than human reviewers.' Which clarifying question challenges the conclusion thoughtfully without attacking the speaker?",
      choices: [
        "'That claim makes no sense—why didn't you read the article before joining our circle?'",
        "'What happens if the past hiring records used to train that filter already contained bias—how would the code respond?'",
        "'Let's drop the resume software topic right now and double-check which algebra practice problems are due tomorrow morning.'",
      ],
      correct: 1,
    },
    reteach:
      "Great discussion leaders do two quiet jobs: they zoom out the lens and they hold open the door. To zoom out, ask 'How does this detail connect to the larger theme?' or 'What evidence would test whether that conclusion holds everywhere?' To hold open the door, scan the circle—including chat boxes and AAC users—and offer a zero-pressure invitation that explicitly names passing as fine. Both moves deepen thinking and make the room genuinely collaborative.",
    transfer: {
      setting: "co-facilitating a teen climate roundtable",
      prompt:
        "At a regional youth climate summit, two outspoken speakers dominate fifteen minutes debating plastic straws while three teens across the table stay quiet. What move both widens the topic and includes others respectfully?",
      choices: [
        "Tell the two speakers bluntly to stay quiet so the three silent attendees answer every prompt.",
        "Keep the roundtable locked exclusively on plastic straws until dismissal so nobody shifts angles.",
        "Link small swaps like straws to bigger transit or energy shifts, and invite quiet peers to weigh in or pass.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which ninth-grade discussion move best combines propelling the conversation toward broader ideas with respectful inclusion of other voices?",
      choices: [
        "Putting a quiet peer on the spot with an unexpected narrow recall quiz question to prove whether they followed the text.",
        "Asking a theme-linking or claim-testing question and inviting quieter peers to share in any mode or pass freely.",
        "Delivering a polished monologue summarizing your own notebook page while leaving zero pause for classmates to verify or extend claims.",
      ],
      correct: 1,
      rubric: {
        what: "propelling discussions with broader-theme or clarifying questions while actively and respectfully inviting other voices to participate or pass",
        notYet:
          "Keeps questions narrowly off-topic, dominates turns without leaving openings, or puts quieter peers on the spot without offering multimodal choice or passing.",
        partly:
          "Asks either a clarifying question or invites a peer into the talk, needing support to connect local details to bigger themes or keep invitations low-pressure.",
        yes: "Consistently asks questions that link discussions to broader themes or verify conclusions while welcoming peers across all communication modes with zero-pressure opt-out.",
      },
    },
  },

  "ccss.ela.sl.9-10.1d": {
    materials:
      "an agreement-and-disagreement T-chart, position-revision stem sheet, evidence-weighing log, and shared discussion summary card",
    stimulus:
      "Position-Revision Log — Ninth-Grade Classroom Device Policy Forum\n• Point of Agreement: Both panels agree constant social-media alerts distract students during labs and direct instruction.\n• Point of Disagreement: Panel A favors locking phones in hallway lockers all day; Panel B favors silent desktop pouches so students keep quick access to glucose monitors and AAC backup apps.\n• Qualified Revision: 'Earlier I backed hallway lockboxes because I only thought about notifications. Hearing the medical-alert and AAC-backup evidence changes my stance: I now support classroom pouches paired with clear accessibility exemptions.'",
    teach:
      "Changing or refining your view in response to strong evidence is a hallmark of sharp high-school thinking, not a sign of backing down. When classmates hold diverse perspectives, start by naming the exact ground everyone already shares—that lowers defensiveness and clarifies what is actually in dispute. Next, summarize the remaining point of disagreement fairly without twisting anyone's words. Finally, explain clearly whether the new evidence leads you to qualify, revise, or keep justifying your position.",
    guided: {
      prompt:
        "Review the Device Policy Forum log above. Which feature of the Qualified Revision best demonstrates responding thoughtfully to diverse perspectives?",
      choices: [
        "It claims the speaker backed desktop pouches from day one so nobody notices their view shifted.",
        "It cites the new medical-alert and AAC-backup evidence and explains how those facts reshaped the original proposal.",
        "It ignores hallway-lockbox safety concerns and declares both panels identical in what they proposed.",
      ],
      correct: 1,
      hint: "Look for honest acknowledgment of what changed and exactly which evidence justified the updated stance.",
    },
    practice: {
      prompt:
        "In a ninth-grade ecology debate on clearing invasive buckthorn from a creek bank, Group 1 wants immediate mechanical clearing while Group 2 warns bare soil will erode into the stream. Which summary marks agreement and disagreement accurately?",
      choices: [
        "'Group 2 wants invasive weeds to choke the creek forever, while Group 1 cares about native plants.'",
        "'Both lab groups basically proposed the identical mechanical clearing schedule this Saturday, leaving zero differences to resolve.'",
        "'Both groups agree buckthorn harms native plants, while differing on whether phased replanting is needed to stop bank erosion.'",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each seminar statement into the bin showing whether it synthesizes views and updates with evidence or blurs positions and dismisses evidence.",
      pairs: [
        ["'We both value safer crosswalks; hearing the bus-turn radius data leads me to revise my curb design.'", "Synthesizes and updates with evidence bin"],
        ["'Your transit statistics do not matter because I already picked my thesis before class started.'", "Dismisses evidence or blurs positions bin"],
        ["'While I still back late-work grace days, Mia's workload point convinces me to add a clear 48-hour check-in.'", "Synthesizes and updates with evidence bin"],
        ["'Nobody here agrees on anything, so summarizing our two proposals is a waste of discussion time.'", "Dismisses evidence or blurs positions bin"],
      ],
    },
    check: {
      prompt:
        "What does it mean to 'qualify' your position during a ninth-grade discussion rather than keeping an all-or-nothing stance?",
      choices: [
        "Adding realistic limits, exceptions, or phased steps to account for valid evidence raised by classmates.",
        "Dropping every researched reason you brought simply because another speaker delivered their argument with a steady tone.",
        "Repeating your original absolute thesis at higher volume until everyone else stops bringing up reasonable counterexamples.",
      ],
      correct: 0,
    },
    reteach:
      "Picture a thoughtful response to disagreement as a three-beat map: (1) 'Here is where we already agree...' (2) 'Here is where our evidence still pulls in different directions...' (3) 'Because of [specific detail you shared], I am revising/qualifying my stance to...—or holding my view because...' That honest roadmap works seamlessly across spoken voice, AAC messages, written notes, or seminar chat and shows peers you genuinely listened.",
    transfer: {
      setting: "revising a neighborhood skatepark proposal",
      prompt:
        "At a community park workshop, you initially favored placing a teen skatepark beside the senior walking loop. After older neighbors share mobility-safety concerns about stray skateboards crossing the path, how do you summarize and adjust your view?",
      choices: [
        "Note shared support for multi-age park use, name the path-crossing risk, and propose shifting the pad behind a fenced buffer.",
        "Insist that stray skateboards rarely reach the sidewalk and urge facilitators to ignore the feedback.",
        "Withdraw the entire skatepark request without checking whether a fence or alternate lawn works.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which ninth-grade closing statement best demonstrates summarizing agreement and disagreement and revising or justifying a view in light of evidence?",
      choices: [
        "Dismissing the opposing group's research as exaggerated without accurately summarizing a single concern they raised.",
        "Reversing your recommendation three times during one discussion without naming which piece of evidence prompted any shift.",
        "Naming shared ground, stating the core tradeoff neutrally, and explaining how peer evidence refined your final stance.",
      ],
      correct: 2,
      rubric: {
        what: "summarizing points of agreement and disagreement fairly and qualifying, revising, or justifying one's position based on evidence",
        notYet:
          "Misrepresents peers' perspectives, ignores new counterevidence, or changes stances without citing any underlying reason.",
        partly:
          "Notes where two classmates agree or disagree, needing a prompt to explain clearly how that evidence refines or justifies their own view.",
        yes: "Accurately summarizes shared ground and real differences across diverse views and transparently qualifies, revises, or justifies a stance using specific evidence.",
      },
    },
  },

  "ccss.ela.sl.9-10.2": {
    materials:
      "a two-media source comparison matrix, credibility-check guide (author, sponsor, methodology, scope), transcript excerpt, and data-table card",
    stimulus:
      "Cross-Media Verification Pair — After-School Youth Transit\n• Source A (Local Podcast Episode, sponsored by an e-scooter rental company): Host claims, 'Almost no high-schoolers ride city buses anymore—the afternoon routes run practically empty.'\n• Source B (City Transit Authority Audited Ridership Table, 2023–2025): Youth bus-pass boardings increased 14% over two years, with peak volume between 3:00 and 5:00 p.m., while Sunday ridership dipped 6%.\n• Synthesis Check: Weigh each source's funding, evidence type, and exact date/time scope before combining them into a claim.",
    teach:
      "Ninth graders absorb information from podcasts, short videos, guest speakers, maps, and statistical tables every single day. Putting two media formats together accurately takes more than pasting two facts side by side—you have to test what each source can actually prove. Ask three quick audit questions before combining sources: Who created or funded this piece? What evidence method sits underneath it (anecdote versus audited data)? And do the time frame and scope actually match? That habit lets you synthesize a talk and a visual into a grounded, trustworthy conclusion.",
    guided: {
      prompt:
        "Compare Source A and Source B in the Youth Transit pair above. Which integrated summary evaluates both sources accurately?",
      choices: [
        "Audited counts refute the scooter-sponsored podcast's empty-bus claim, showing a 14% weekday rise and a slight Sunday dip.",
        "Because the podcast sounds lively, its anecdote about empty buses outweighs audited city figures.",
        "Together both sources prove that every city bus route runs completely empty seven days a week and should be replaced by e-scooters.",
      ],
      correct: 0,
      hint: "Check who funded the podcast and compare its broad claim against the specific audited weekday-vs-Sunday data.",
    },
    practice: {
      prompt:
        "For a ninth-grade environmental brief, you watch a five-minute video documentary quoting two fishers about warmer river water, and read a USGS sensor chart tracking average July stream temperatures from 1995 to 2025. How do these two media fit together best?",
      choices: [
        "Set aside the USGS chart because video interviews measure thirty-year averages better than gauges.",
        "Anchor the thirty-year warming trend in USGS sensor data and use the fishers' interviews as lived local context.",
        "Claim two fishers' stories prove global ocean warming without citing any USGS sensor chart data.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each cross-media evaluation move into the bin showing whether it produces a credible synthesis or shows uncritical acceptance and mismatch.",
      pairs: [
        ["Noting a speaker's sponsor conflict before weighing their claim against an audited public chart", "Credible cross-media synthesis bin"],
        ["Treating an unsourced viral infographic as equal to peer-reviewed municipal water testing", "Uncritical acceptance or mismatch bin"],
        ["Checking whether a podcast's 2018 statistic matches the 2025 census map on your slide", "Credible cross-media synthesis bin"],
        ["Combining two graphs with mismatched units as if both measured the exact same population", "Uncritical acceptance or mismatch bin"],
      ],
    },
    check: {
      prompt:
        "A guest speaker claims local teen library card sign-ups 'doubled overnight,' while the library's annual infographic shows a 12% rise among ages 14–18 over three years. What is the most accurate way to report those findings?",
      choices: [
        "Place 'doubled overnight' across your presentation banner because exaggerated wording grabs audience attention better than 12%.",
        "Average the speaker's claim with the library's chart and announce that teen library membership grew roughly 56% last Tuesday.",
        "Report the library's verified 12% three-year increase and note that the speaker overstated the pace of growth.",
      ],
      correct: 2,
    },
    reteach:
      "When two formats—like a spoken talk and a bar chart—cover the same topic, act like an investigative editor checking facts before print. First, inspect credibility: who paid for each piece, and how were the numbers or quotes gathered? Second, inspect precision: do the dates, groups, and units line up? Third, integrate honestly: let verified data anchor the claim while interviews or visuals add human context, and flag any contradiction cleanly instead of smoothing it over.",
    transfer: {
      setting: "checking local clinic hours before a neighborhood event",
      prompt:
        "A community newsletter video mentions free Saturday flu shots at Westside Clinic 'all afternoon,' while the clinic's official website schedule lists walk-in hours from 9:00 a.m. to 12:30 p.m. only. Which action shows reliable cross-media verification?",
      choices: [
        "Copy the video's 'all afternoon' quote onto your flyer because it was filmed last month.",
        "Trust the clinic's primary schedule, confirm by message or call if needed, and post the exact 9:00 a.m.–12:30 p.m. window.",
        "Announce to neighbors that Westside Clinic canceled Saturday vaccines completely because the video clip and website did not match.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which ninth-grade research habit best demonstrates integrating information across diverse media while evaluating credibility and accuracy?",
      choices: [
        "Auditing authorship, bias, dates, and scope across each format, then combining only what the verified sources support.",
        "Selecting whichever video clip looks sharpest while setting aside tables showing smaller gains.",
        "Quoting contradictory spoken and visual claims side by side without checking source methodology.",
      ],
      correct: 0,
      rubric: {
        what: "evaluating credibility, bias, and scope across multiple media formats and synthesizing only what the verified sources support",
        notYet:
          "Accepts claims from talks or visuals at face value without checking authorship, funding, dates, or contradictions across formats.",
        partly:
          "Spots an obvious contradiction between two sources, needing support to explain why one source is more credible or how to integrate both accurately.",
        yes: "Evaluates authorship, bias, methodology, and scope across spoken and visual media and synthesizes verified findings accurately.",
      },
    },
  },

  "ccss.ela.sl.9-10.3": {
    materials:
      "an argument-chain diagram (Evidence -> Warrant -> Claim), common reasoning-leap reference card (hasty generalization, false dichotomy, straw man, cherry-picking), and speech transcript",
    stimulus:
      "Argument Audit Excerpt — Assembly Pitch for Paid Homework App\n• Speaker's Evidence: 'Twelve students in one ninth-grade algebra class tried StudyPulse for five days and scored higher on Friday's quiz than on Monday's warm-up.'\n• Speaker's Claim: 'Therefore, any school that declines to buy a district-wide StudyPulse license clearly does not care about student math success.'\n• Audit Checkpoints:\n  1. Evidence Leap: Does a 12-student, 5-day sample comparing a warm-up to a post-lesson quiz prove district-wide effectiveness?\n  2. Rhetorical Distortion: Does questioning a paid app automatically mean a school 'does not care' (false dichotomy)?",
    teach:
      "A persuasive speaker can sound polished, energetic, and confident while hiding a wide gap between their evidence and their conclusion. Evaluating a speaker's reasoning means mapping the bridge from proof to claim and checking whether the planks actually hold weight. Watch closely for four classic leaps: stretching a tiny or biased sample into a sweeping rule (hasty generalization), framing complex choices as 'agree with me or you don't care' (false dichotomy), twisting an opponent's real point into an easier caricature (straw man), or quoting one dramatic stat while hiding the broader baseline.",
    guided: {
      prompt:
        "Analyze the Assembly Pitch excerpt above. Which critique pinpoints the reasoning leaps accurately without attacking the speaker personally?",
      choices: [
        "The speaker wore casual sneakers onstage, proving the software developer lacks strong standards.",
        "The pitch contains zero reasoning leaps because twelve ninth graders scored higher on Friday's quiz than on Monday's warm-up.",
        "It overgeneralizes from twelve students over five days and uses a false dichotomy claiming non-buyers do not care.",
      ],
      correct: 2,
      hint: "Inspect both the tiny, uncontrolled sample and the 'buy this app or you don't care' framing.",
    },
    practice: {
      prompt:
        "At a mock city-council hearing, a speaker argues: 'My neighbor favors adding one bike lane on Elm Street, which obviously means she wants to ban all cars and delivery trucks from our entire downtown.' Which fallacy should you flag?",
      choices: [
        "A straw-man distortion inflating a single-street bike lane into an extreme total ban on downtown vehicles.",
        "A carefully verified statistical correlation grounded in thirty consecutive years of downtown commercial delivery logs.",
        "A balanced concession summarizing the neighbor's exact Elm Street transportation proposal with neutral precision.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each listener evaluation into the bin showing whether it identifies a real reasoning leap or misses the fallacy and attacks the person.",
      pairs: [
        ["Flagging that a speaker cited three glowing reviews while hiding 200 complaints (cherry-picking)", "Identifies real reasoning leap bin"],
        ["Dismissing a speaker's transit chart simply because they speak with a regional accent", "Misses fallacy or attacks person bin"],
        ["Spotting a false dichotomy when a speaker says 'Either cut arts funding or bankrupt the city'", "Identifies real reasoning leap bin"],
        ["Agreeing with an exaggerated claim solely because the presenter used dramatic background music", "Misses fallacy or attacks person bin"],
      ],
    },
    check: {
      prompt:
        "An energy-drink marketer tells ninth graders: 'Eighty percent of our varsity survey runners felt sharper after trying BoltZap!' On closer inspection, only five runners took the survey, and two worked for the promo booth. What distorts this evidence most?",
      choices: [
        "Percentages should never appear inside spoken health talks or student-athletics marketing presentations.",
        "Presenting four out of five conflicted responses as '80%' stretches a tiny, biased sample to look like wide proof.",
        "High-school varsity runners are unable to judge whether a beverage tastes sweet or bitter after track practice.",
      ],
      correct: 1,
    },
    reteach:
      "Whenever a speaker's conclusion feels huge, pause and draw an invisible line between two boxes: 'What they actually proved' and 'What they claimed.' Ask three steady questions: Is the sample large and unbiased enough for that claim? Did they leave out middle options by creating an either-or trap? Did they represent the opposing view fairly? Focusing your critique on the logic bridge—never on how a speaker's voice sounds or what they look like—makes your evaluation sharp and fair.",
    transfer: {
      setting: "reviewing a candidate speech for student council",
      prompt:
        "During a school-wide campaign speech, a candidate says: 'Last week two lockers jammed in West Hall, proving the current council neglected campus maintenance all year.' How can you evaluate that argument fairly in advisory?",
      choices: [
        "Agree immediately because two jammed lockers prove every council maintenance project failed.",
        "Note that the candidate hesitated over one word onstage, proving their plans lack merit.",
        "Flag that leaping from two jammed lockers to 'year-long neglect' is a hasty generalization lacking full repair logs.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which ninth-grade evaluation best demonstrates tracing a speaker's argument and flagging fallacious reasoning or distorted evidence?",
      choices: [
        "Rejecting every talk that challenges your viewpoint without checking whether its data holds up.",
        "Mapping proof to claim, spotting leaps like tiny samples or false choices, and explaining why the evidence falls short.",
        "Judging the strength of a speaker's argument solely by how loud, smooth, or rapid their voice sounded from the back row.",
      ],
      correct: 1,
      rubric: {
        what: "tracing how a speaker connects evidence to a claim and accurately identifying fallacious reasoning or exaggerated, distorted proof",
        notYet:
          "Accepts sweeping claims without examining underlying evidence, or critiques delivery traits instead of analyzing the speaker's logic.",
        partly:
          "Notices that a speaker's conclusion feels exaggerated, needing a cue to name the exact gap between the evidence given and the claim made.",
        yes: "Clearly maps evidence to claims, accurately spots reasoning leaps or distorted data, and critiques the argument's logic fairly without personal attacks.",
      },
    },
  },

  "ccss.ela.sl.9-10.4.adaptation": {
    materials:
      "an audience-adaptation matrix, findings-priority cards, two-audience presentation outline sheet, and multimodal delivery checklist",
    stimulus:
      "Same Findings, Two Audiences — Ninth-Grade Cafeteria Food-Waste Audit\n• Core Data Collected: 42 lbs/day uneaten fruit, 18 lbs/day unopened milk, $640/month extra hauling cost; 78% of surveyed students reported lunch lines left under 12 minutes to eat.\n• Audience A — District Nutrition Director (5-minute briefing): Needs budget impact ($640/month), serving-line timing bottleneck, and pilot share-table logistics first.\n• Audience B — Ninth-Grade Advisory Peers (3-minute announcement): Needs relatable waste visual, simple share-table guidelines, and one clear daily habit.",
    teach:
      "Presenting the exact same slideshow in the exact same order to every audience usually misses half the room. Strong ninth-grade presenters treat findings like building blocks they reshape for who is sitting in front of them. Before organizing your talk—whether delivered by voice, AAC deck, slides with captions, or a partner panel—ask three audience questions: What decision or action does THIS group care about? Which pieces of evidence belong upfront versus in a footnote? And what background terms need quick plain-language framing so nobody gets lost?",
    guided: {
      prompt:
        "Review the Cafeteria Food-Waste Audit stimulus above. Which opening best reshapes the findings for the District Nutrition Director?",
      choices: [
        "Opening with a three-minute comedy skit about cafeteria trays before mentioning audit figures.",
        "Leading with the $640 monthly hauling cost, the 12-minute serving bottleneck, and a cost-neutral share-table pilot.",
        "Reading all 240 raw student survey slips line by line without summarizing practical adjustments.",
      ],
      correct: 1,
      hint: "Prioritize the exact metrics—cost, operational bottleneck, and actionable pilot—that a district director needs to decide.",
    },
    practice: {
      prompt:
        "Your robotics team tested lithium-ion vs. nickel-metal-hydride battery packs. Tomorrow you brief (1) a visiting mechanical engineer and (2) eighth-grade students touring the school. How should you adapt the exact same test findings?",
      choices: [
        "Present the identical dense voltage-drop equations to both audiences so neither visiting group receives a simplified explanation.",
        "Skip sharing real test curves with the visiting mechanical engineer and show only team logo animations during the technical review.",
        "Share discharge curves and weight ratios with the engineer, and translate results into run-time minutes and safe handling for eighth graders.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each presentation-planning decision into the bin showing whether it tailors findings to the audience or dumps raw data without audience fit.",
      pairs: [
        ["Moving budget figures to Slide 1 for the school board while putting student action steps first for advisory", "Tailors findings to audience bin"],
        ["Reading an entire lab-methods appendix aloud to families who only asked what the project discovered", "Dumps raw data without fit bin"],
        ["Defining 'particulate matter' in one plain sentence before showing neighborhood air-sensor graphs to residents", "Tailors findings to audience bin"],
        ["Using dense internal robotics acronyms in a community sponsor pitch with zero explanation", "Dumps raw data without fit bin"],
      ],
    },
    check: {
      prompt:
        "When reshaping your air-quality investigation from a science-class lab report into a three-minute neighborhood council update, what should stay unchanged across both versions?",
      choices: [
        "The accuracy of your measured findings—only the order, depth of technical jargon, and emphasis shift.",
        "Every single raw calibration spreadsheet and trial formula, even when reading them consumes the full three-minute slot.",
        "Nothing needs to stay consistent—you can round readings upward dramatically to make the council presentation sound more urgent.",
      ],
      correct: 0,
    },
    reteach:
      "Adapting a presentation for two audiences never means inventing new facts or dumbing down your thinking; it means selecting the right lens. Imagine zooming in on a city map: a transit planner needs bus-corridor capacity, while a visitor needs clear walking landmarks. For every new audience, filter your findings through three quick boxes—Keep (highest relevance), Order (what hooks their priority first), and Explain (which terms need plain framing)—so your core evidence hits home cleanly.",
    transfer: {
      setting: "reporting library survey results to two groups",
      prompt:
        "You surveyed 180 students on quiet study rooms and graphic-novel sections. Now you present to the head librarian and to ninth-grade classmates. What adjustment fits the head librarian best?",
      choices: [
        "Lead with peak room-overflow counts, shelving budget tradeoffs, and a proposed booking calendar instead of peer jokes.",
        "Highlight only your three favorite graphic novels while skipping the 180-student capacity totals.",
        "Set down an unsorted stack of 180 paper survey slips and ask the head librarian to tally the percentages during your talk.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which ninth-grade approach best demonstrates adapting findings, organization, and style for two different audiences without distorting evidence?",
      choices: [
        "Delivering the exact same dense technical slide sequence to every group so preparation takes half the planning time.",
        "Rounding the measured data slightly upward or downward for each audience so every room hears whichever trend sounds most flattering.",
        "Keeping verified findings accurate while reordering priorities, tuning terminology, and spotlighting each audience's decisions.",
      ],
      correct: 2,
      rubric: {
        what: "reshaping verified findings, structure, and language style to match two distinct audiences, purposes, and tasks",
        notYet:
          "Uses identical organization and jargon for very different audiences or omits essential findings needed by the target listeners.",
        partly:
          "Adjusts tone or trims a few slides for a new audience, needing a cue to reorder evidence around what that specific audience needs to decide.",
        yes: "Preserves complete accuracy while strategically selecting, ordering, and framing findings to match each audience's background and purpose.",
      },
    },
  },

  "ccss.ela.sl.9-10.5": {
    materials:
      "a slide-comparison card (decorative vs. evidence-working), chart-annotation guide, alt-text/caption checklist, and digital presentation template",
    stimulus:
      "Slide Comparison — Ninth-Grade Creek Nitrate Investigation\n• Slide A (Decorative Clutter): Animated spinning title, generic stock waterfall clip art, and four tiny paragraphs copied directly from the lab paper.\n• Slide B (Evidence-Working Visual): High-contrast bar chart comparing Upstream (1.2 mg/L) vs. Downstream-of-Runoff (7.8 mg/L), a bold dashed benchmark line at the 5.0 mg/L ecological alert threshold, a five-word takeaway headline, and a clear alt-text caption.",
    teach:
      "In high-school presentations, digital media earns its spot on the screen when it helps listeners grasp evidence faster or compare patterns they could never hold in their heads from speech alone. Decorative clip art, dizzying slide animations, and walls of tiny pasted paragraphs compete with your message—whether you present by voice, AAC, or interpreter. Instead, design every chart, photo overlay, audio clip, or timeline to do real analytical work: label axes cleanly, highlight the comparison or threshold that proves your claim, keep alt-text or captions accessible, and let the visual carry details while you explain what they mean.",
    guided: {
      prompt:
        "Compare Slide A and Slide B in the Creek Nitrate Investigation above. Why does Slide B do genuine evidence work for the audience?",
      choices: [
        "Its labeled bar chart and 5.0 mg/L alert line show the downstream jump at a glance while you explain causes.",
        "Its clean visual layout hides measured units so classmates guess whether 7.8 mg/L is safe.",
        "It replaces live explanation by pasting four dense lab paragraphs onto one crowded frame.",
      ],
      correct: 0,
      hint: "Look at how the benchmark line, clear labels, and short takeaway let the visual carry comparison work.",
    },
    practice: {
      prompt:
        "Presenting a ninth-grade history talk on 1920s migration patterns, Leo wants to add one digital element that clarifies change over time. Which addition works best?",
      choices: [
        "Placing a looping cartoon train in every slide corner with zero labels or dates.",
        "Showing a clean two-panel census map comparing 1910 and 1930 population corridors with a bold legend and caption.",
        "Linking a twenty-minute unedited documentary stream and asking ninth-grade classmates to watch the entire video silently.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each digital presentation choice into the bin showing whether the visual clarifies evidence and reasoning or distracts and crowds out data.",
      pairs: [
        ["Before-and-after curb-ramp photos with arrow callouts marking a 3-inch lip barrier", "Visual clarifies evidence bin"],
        ["Bounce-in bullet animations and neon patterned backgrounds behind dense 11-point text", "Distracts or crowds out data bin"],
        ["A short 12-second captioned audio clip illustrating a primary-source speech cadence", "Visual clarifies evidence bin"],
        ["Three unrelated stock photos pasted around an unlabeled pie chart with no title", "Distracts or crowds out data bin"],
      ],
    },
    check: {
      prompt:
        "Why is including concise captions, high color contrast, and plain-language labels on a presentation graph essential for a Grade 9 audience?",
      choices: [
        "High color contrast compresses presentation slide files automatically so decks convert straight into printed booklets.",
        "Decorative display fonts and pale pastel bars are required exclusively for twelfth-grade senior capstone showcases.",
        "Every listener—including peers with low vision, caption needs, or back-row seats—can verify your evidence accurately.",
      ],
      correct: 2,
    },
    reteach:
      "Before inserting any image, chart, or clip into a slide deck, run the 'One-Job Test': what exact piece of evidence or reasoning does this visual help my audience see that words alone cannot? If the honest answer is 'It just fills blank space,' cut it. Replace clutter with one high-contrast visual—a labeled graph with a reference line, a side-by-side photo comparison, or a concise timeline—and leave clean breathing room around it so your reasoning stays center stage.",
    transfer: {
      setting: "presenting a campus accessibility audit to administrators",
      prompt:
        "Your student team audited hallway door widths and ramp slopes across Building B. Which digital slide best helps administrators verify where upgrades are needed first?",
      choices: [
        "A stock photograph of a bright hallway paired with one general bullet stating 'Several campus doors need upgrades soon.'",
        "A labeled floor plan highlighting three narrow doors with measured inches alongside ADA width benchmarks.",
        "A raw spreadsheet screenshot displaying 140 tiny gray cells with no highlighted rows, summary title, or visual comparison.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which ninth-grade digital media decision best demonstrates making a visual perform clear evidence work in a presentation?",
      choices: [
        "Using an accessible, clearly labeled chart or annotated photo that highlights a key comparison supporting your claim.",
        "Pasting every sentence of your script onto slides so listeners read dense text walls.",
        "Adding loud sound effects and decorative clip art to every frame to hold peer attention.",
      ],
      correct: 0,
      rubric: {
        what: "selecting and designing accessible digital visuals or media that actively clarify evidence, comparisons, and reasoning",
        notYet:
          "Uses decorative clip art, dense pasted text walls, or unlabeled graphics that distract from or obscure the presentation's evidence.",
        partly:
          "Includes a relevant chart or photo, needing a cue to add clear labels, threshold callouts, high contrast, or a direct tie to the main claim.",
        yes: "Integrates purposeful, accessible digital media (annotated charts, maps, photos, or clips) that directly illuminates findings and strengthens audience reasoning.",
      },
    },
  },

  "ccss.ela.sl.9-10.6": {
    materials:
      "a two-register comparison card (peer vs. formal academic/civic), context-clues checklist, and message-adaptation worksheet",
    stimulus:
      "Register Shift Card — Reporting Wobbly Lab Stools (Same Core Message, Two Settings)\n• Peer Group-Chat Register (Warm, Direct): 'Heads up—two of the tall chem stools at Station 4 wobble badly and have no footrests, so we should ping Ms. Ortiz before Tuesday's lab.'\n• Formal Academic Request Register (Structured, Concise): 'Good afternoon, Ms. Ortiz. Two stools at Lab Station 4 have unstable bases and missing footrests, creating a safety and seating-access concern before Tuesday's titration lab. Could we inspect or swap them prior to Period 3?'\n• Respectful Principle: Casual peer speech, home dialects, and AAC shorthand are completely valid in their own spaces; shifting to formal English when a setting calls for it expands your toolkit without erasing your voice.",
    teach:
      "Every skilled communicator switches gears across settings without losing who they are. Texting a teammate about a wobbly lab stool sounds different from emailing a department chair or testifying at a city board meeting—not because casual language or home dialects are 'wrong,' but because each audience expects different signals of clarity, structure, and tone. Mastering formal register means keeping your exact core point intact while tightening slang into precise terms, stating context clearly upfront, and organizing requests cleanly across voice, AAC, sign, or writing.",
    guided: {
      prompt:
        "Look at the Register Shift Card above. What stays identical across the peer group chat and the formal email to Ms. Ortiz, even though the register shifts?",
      choices: [
        "The casual group-chat opener 'Heads up' and conversational verb 'ping' stay verbatim across both messages.",
        "The formal email removes the detail about missing footrests so the chemistry teacher never feels criticized.",
        "The core message—two Station 4 stools wobble and lack footrests before Tuesday's lab—remains intact.",
      ],
      correct: 2,
      hint: "Notice how adapting register changes framing and vocabulary while preserving every essential fact of your message.",
    },
    practice: {
      prompt:
        "After telling a friend, 'No way I can make Saturday's hospital shift—my sister's regional tournament got bumped up,' you need to notify the volunteer supervisor formally via voice, email, or AAC. Which message adapts the register best while keeping the core message?",
      choices: [
        "'Yo, totally swamped this Saturday because of a crazy family tournament thing, so count me out of volunteering this week.'",
        "'Good afternoon, Ms. Lin. My sister's tournament moved to Saturday, so I will miss my 10:00 a.m. shift; could I swap to Sunday?'",
        "'Dear Most Esteemed Supervisor, regrettably familial athletic obligations render physical attendance impossible forevermore.'",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each phrasing choice into the bin showing whether it fits a formal academic or civic register or fits a casual peer register.",
      pairs: [
        ["'Thank you for reviewing our transit data; we recommend adding two evening stops along Oak Avenue.'", "Formal academic or civic register bin"],
        ["'Honestly, the Oak Ave bus schedule is super annoying after practice—they gotta add stops.'", "Casual peer register bin"],
        ["'Could we schedule a brief meeting Thursday to clarify the rubric for our lab discussion?'", "Formal academic or civic register bin"],
        ["'Quick check—what's the deal with Thursday's lab rubric? Kinda confused on part two.'", "Casual peer register bin"],
      ],
    },
    check: {
      prompt:
        "Why is using overly stiff, artificially archaic wording ('heretofore,' 'esteemed madam') usually less effective than clear, direct formal English in ninth-grade presentations and emails?",
      choices: [
        "Clear formal English values precision, courtesy, and clean structure—inflated wording actually clouds your point.",
        "High-school rubrics ban students from writing complete sentences when emailing teachers.",
        "Direct formal English removes any need to include specific dates, names, or requests inside a professional message.",
      ],
      correct: 0,
    },
    reteach:
      "Think of language register like picking clothes for two different stops on the same day: athletic gear fits track practice, while neat interview attire fits a job panel—neither outfit is 'bad,' each simply matches its room. When shifting a message into formal English, keep your real point sharp and adjust three dials: (1) open with clear context and greeting, (2) swap vague slang for exact nouns and verbs, and (3) close with a direct next step. Your home voice and peer style remain yours; formal register simply adds another strong tool.",
    transfer: {
      setting: "submitting public comment to a city parks board",
      prompt:
        "You joked with friends that 'the park water fountain sputters like a leaky garden hose and sits way too high for wheelchair users.' How should you adapt that exact point for a two-minute public comment to the city parks board?",
      choices: [
        "Tell board members 'Fix your ridiculous leaky garden-hose fountain ASAP because everybody at the park hates trying to drink from it.'",
        "State respectfully that the south-lawn fountain has low pressure and lacks an accessible basin, and request a compliant replacement.",
        "Omit the wheelchair-height access barrier from formal public comment because accessibility requests belong only in casual peer chats.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which ninth-grade statement reflects skilled, respectful command of register adaptation across everyday and formal contexts?",
      choices: [
        "Arguing that casual peer language and home dialects are inferior even with close family.",
        "Using identical text-message shorthand across scholarship interviews, civic talks, and hallway chats.",
        "Keeping the core meaning intact while matching vocabulary, structure, and tone to either a peer chat or a formal setting.",
      ],
      correct: 2,
      rubric: {
        what: "adapting one core message smoothly between casual peer and formal academic/civic registers without losing meaning or demeaning home language",
        notYet:
          "Keeps slang or missing context inside formal communications, or alters the core message so key details vanish during adaptation.",
        partly:
          "Adjusts greetings or swaps a few casual words for a formal setting, needing support to organize requests clearly without sounding stiff.",
        yes: "Preserves the complete core message while flexibly matching tone, precision, and structure to both informal peer and formal academic or civic contexts.",
      },
    },
  },

  // ===========================================================================
  // GRADE 10 SPEECH AND COMMUNICATION (7 skills)
  // ===========================================================================

  "aivo.speech.10.budget-voice-day": {
    materials:
      "a color-coded daily voice-budget planner, vocal-load rating icons (low/moderate/high), water bottle reminder, and multimodal message-swap cards",
    stimulus:
      "Grade 10 Heavy-Voice Day Planner (Packed Tuesday)\n• 8:15 AM — World History Socratic Seminar (High vocal load: 35 min lively group talk)\n• 10:30 AM — Chemistry Lab Debrief beside fume hood (Moderate load)\n• 12:15 PM — Cafeteria Club Fair Recruiting Table (High load in loud space)\n• 2:10 PM — English Literature Circle (Moderate load)\n• 3:45 PM — Auditorium Theater Tech Rehearsal (High load across wide stage)\n• Budget Strategies: Schedule 10-minute quiet vocal naps between heavy blocks, hydrate consistently, set up a QR/FAQ board at the club fair, swap text/AAC messages during transitions, and plug into a headset mic at rehearsal.",
    teach:
      "Think of your voice across a demanding tenth-grade schedule like a phone battery starting at 100 percent: back-to-back seminars, noisy cafeteria tables, and after-school rehearsals drain power quickly if you never plug in to recharge. Budgeting your voice day means scanning your calendar the night before, spotting clustered high-load blocks, and deliberately placing short vocal rest breaks—ten quiet minutes without whispering or chatting—around them. Just as valuable is swapping nonessential spoken chatter for typed messages, printed FAQ signs, AAC outputs, or microphones so your voice stays comfortable for the moments that matter most to you.",
    guided: {
      prompt:
        "Look at the Packed Tuesday Planner above. Between the noisy Cafeteria Club Fair (12:15 PM) and Auditorium Tech Rehearsal (3:45 PM), which calendar adjustment protects the student's daily voice budget best?",
      choices: [
        "Set up a QR board at the fair, take a quiet 10-minute vocal break before Period 6, and use a headset mic at rehearsal.",
        "Speak in a tight, breathy whisper throughout lunch and English circle because forced whispering counts as complete vocal rest for the day.",
        "Hold off on water until dinner and rely on loud throat clearing before rehearsal to wake tired folds.",
      ],
      correct: 0,
      hint: "Look for real silent rest breaks paired with visual and amplification tools that cut avoidable talking load.",
    },
    practice: {
      prompt:
        "Looking at Thursday's sophomore schedule, Mateo spots an AP World panel during Period 2, a noisy pep-assembly booth at lunch, and peer tutoring right after school. Which proactive budgeting move balances his vocal load?",
      choices: [
        "Cancel both his AP World panel and tutoring shift immediately without testing quiet breaks.",
        "Block a quiet lunch break away from crowd noise, share tutoring steps on a whiteboard, and hydrate between periods.",
        "Chat nonstop with friends across the echoing hallway between every period so his voice stays continuously warmed up all afternoon.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each daily scheduling habit into the bin showing whether it protects a student's daily voice budget or depletes voice without recovery.",
      pairs: [
        ["Blocking a ten-minute silent vocal nap between a lively debate and afternoon rehearsal", "Protects daily voice budget bin"],
        ["Stacking three noisy speaking commitments back-to-back with zero quiet buffer or mic", "Depletes voice without recovery bin"],
        ["Using typed chat, QR handouts, or AAC check-ins for routine hallway logistics on heavy days", "Protects daily voice budget bin"],
        ["Forcing an intense stage whisper for forty minutes when your throat already feels dry", "Depletes voice without recovery bin"],
      ],
    },
    check: {
      prompt:
        "Why do speech-language pathologists caution tenth graders against using a tight, pushed whisper as a 'voice break' on a heavy speaking day?",
      choices: [
        "Whispering is strictly forbidden across every high-school library, study hall, and classroom regardless of sound level.",
        "Tight whispering actually projects speech farther across echoing cafeterias than a handheld classroom microphone does.",
        "A squeezed whisper still tenses laryngeal muscles and dries vocal tissue instead of giving true silent rest.",
      ],
      correct: 2,
    },
    reteach:
      "Voice budgeting is not about falling silent all day—it is about spending your vocal energy intentionally like a monthly paycheck. Color-code your calendar green (quiet/text/written work), yellow (calm small-group talk), and red (loud rooms, long talks, rehearsals). Whenever two red blocks sit close together, slide a brief green recovery pocket between them—real silence, plain water, and multimodal shortcuts like slides, typed chat, or AAC displays—so you arrive at your final commitment comfortable and steady.",
    transfer: {
      setting: "working a busy weekend shift at a community rec center",
      prompt:
        "On Saturday you greet visitors at a busy recreation-center check-in desk for four hours before joining a family birthday dinner. How can you budget your voice across the shift?",
      choices: [
        "Post clear printed pool-schedule signs, take silent hydration breaks on rotation, and avoid shouting across the lobby.",
        "Shout lap-lane assignments across the echoing indoor pool deck every five minutes and skip your scheduled fifteen-minute quiet break.",
        "Force a strained whisper whenever gym patrons ask about locker keys so you save full speaking volume for dinner.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which tenth-grade plan best demonstrates pacing voice use across a demanding speaking day with planned vocal rest and multimodal swaps?",
      choices: [
        "Ignoring back-to-back speaking blocks until hoarseness arrives after school, then trying to clear it with forceful coughing.",
        "Mapping high-load blocks early, placing silent rest breaks between them, hydrating, and shifting routine notes to text or visuals.",
        "Speaking at peak volume during morning seminars so classmates expect you to stay completely silent during afternoon clubs.",
      ],
      correct: 1,
      rubric: {
        what: "auditing a heavy speaking day, scheduling true silent vocal rest breaks, and substituting multimodal or visual tools to prevent fatigue",
        notYet:
          "Stacks heavy vocal demands without breaks, relies on forced whispering as rest, or misses opportunities to offload routine messages to text or visuals.",
        partly:
          "Identifies one high-load event on the calendar, needing support to insert genuine silent rest pockets or pair visual/text backups across the day.",
        yes: "Proactively maps high-load periods on a busy schedule, builds in silent rest and hydration breaks, and flexibly swaps in text, visuals, AAC, or mics.",
      },
    },
  },

  "aivo.speech.10.calls-with-device": {
    materials:
      "an AAC device or speech-generating tablet paired with phone/video call audio, pre-programmed call script buttons (opener, core message, repair, confirm), live-captions toggle, and chat backup",
    stimulus:
      "AAC Phone & Video Call Script Card — Clinic Appointment Confirmation\n• Opener Button: 'Hello, I use a speech device to talk—thank you for giving me a quick pause between turns.'\n• Core Info Button: 'I am calling to confirm my Tuesday 4:15 p.m. follow-up with Dr. Alvarez under last name Morales.'\n• Repair & Confirm Buttons: 'Could you repeat that time slowly?' | 'Let me spell that letter by letter' | 'Just to verify, Tuesday at 4:15 p.m.?' | 'I am typing that in the video chat box now.'\n• Setup Tip: Position mic cleanly or route direct Bluetooth audio, enable live captions on video calls, and keep quiet background space.",
    teach:
      "Holding a phone or video call with an AAC device feels different from talking face to face because the caller on the other end cannot see your screen, gaze, or hands composing a reply. Without a quick opener, a receptionist or group partner might assume the line dropped during your typing pause. Pre-loading four compact utility buttons—a brief 'I use a speech device' opener, your main request or info, a floor-holding 'Hold on, typing' cue, and a spelling/repeat repair button—turns calls into smooth, independent exchanges. On video calls, pairing speech output with live captions and the chat box gives you instant clarity whenever audio glitches.",
    guided: {
      prompt:
        "Review the AAC Call Script Card above. Right after the clinic receptionist says 'How can I help you?', why is triggering the brief Opener Button first so helpful?",
      choices: [
        "Telephone networks disconnect AAC devices automatically unless callers play a disclaimer first.",
        "Clinic receptionists are barred from confirming follow-up times unless callers read aloud the tablet's brand and model number.",
        "It tells the caller to expect synthesized output and brief typing pauses so they do not hang up thinking the line dropped.",
      ],
      correct: 2,
      hint: "Think about what an unfamiliar caller hears during a five-second silence on a phone line if they do not know you use AAC.",
    },
    practice: {
      prompt:
        "During a tenth-grade video call with two group-project partners, your AAC device says 'Section 4B' but a Wi-Fi lag blurs the letter 'B' so a teammate hears '4D.' What repair clears up the detail most smoothly?",
      choices: [
        "Play 'Let me clarify—4 B as in Bravo' and paste 'Section 4B' right into the video call's text chat box.",
        "Disconnect from the video call immediately and hope your project partner catches the section-letter mismatch on next week's draft.",
        "Trigger the exact same unedited 'Section 4B' voice button six times in a row while Wi-Fi lag continues distorting your audio.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each AAC call habit into the bin showing whether it supports clear phone or video calls or creates avoidable call breakdown.",
      pairs: [
        ["Testing Bluetooth audio routing and turning on live captions before joining a video call", "Supports clear AAC calls bin"],
        ["Leaving ten seconds of unannounced silence on a phone line without a 'typing now' cue", "Creates avoidable call breakdown bin"],
        ["Confirming exact dates or spelling names in video chat when audio sounds fuzzy", "Supports clear AAC calls bin"],
        ["Placing the AAC tablet speaker far across a noisy kitchen away from the phone mic", "Creates avoidable call breakdown bin"],
      ],
    },
    check: {
      prompt:
        "Calling a neighborhood bookstore with an AAC device to ask if a required sophomore novel is in stock, you hear the clerk start listing three branches quickly. Which saved utility button keeps you in control of the call?",
      choices: [
        "Pressing your 'Goodbye, thank you' closing button mid-sentence even though you still do not know which branch holds the book.",
        "Tapping 'Hold on—could you repeat the branch closest to Oak Street slowly so I can confirm it?'",
        "Muting the telephone microphone permanently and waiting in total silence until the bookstore clerk disconnects thirty seconds later.",
      ],
      correct: 1,
    },
    reteach:
      "Treat an AAC phone or video call like sending a crisp radio transmission: set expectations upfront, send clean chunks, and verify key details before signing off. Before dialing, check your audio path (direct Bluetooth or clear mic distance), toggle video captions on if available, and park four core buttons at the top of your screen: (1) Intro + pause cue, (2) Main purpose, (3) 'One moment while I type,' and (4) Repeat/Spell/Chat repair. That simple cockpit keeps every call independent and calm.",
    transfer: {
      setting: "calling a weekend internship coordinator",
      prompt:
        "You need to call a summer-museum coordinator using your AAC device to confirm your Saturday orientation room number and accessible entrance. Which sequence runs the call cleanly?",
      choices: [
        "Dial from a loud school bus without testing volume, skip an opener, and wait for a text later.",
        "Ask a classmate to pretend to be you on the museum phone line so the coordinator never encounters a synthesized AAC voice.",
        "Call from a quiet spot, open with your AAC pause intro, ask about the room and entrance, and repeat back the room number.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which tenth-grade workflow best demonstrates managing a phone or video call independently using AAC speech output and text features?",
      choices: [
        "Opening with an AAC pause cue, sending a clear message, confirming details, and repairing misses via spelling or chat.",
        "Dialing without saved opener or repair buttons and hanging up immediately whenever the listener asks 'Could you repeat that?'",
        "Avoiding every phone and video call permanently because synthesized voices sometimes need a short composing pause between turns.",
      ],
      correct: 0,
      rubric: {
        what: "opening, conducting, verifying, and repairing a phone or video call using AAC speech output, live captions, or built-in text chat",
        notYet:
          "Starts a call without orienting the listener to AAC pacing or abandons the exchange instead of using a repair or text backup when audio glitches.",
        partly:
          "Sends an initial prepared message on a practice call, needing a cue to verify critical numbers/names or repair a missed detail via spelling or chat.",
        yes: "Independently opens a call with an AAC pacing cue, communicates core info clearly, confirms details, and smoothly repairs misunderstandings with speech output or text.",
      },
    },
  },

  "aivo.speech.10.clear-in-discussion": {
    materials:
      "word-ending meaning-contrast cards (/t/, /d/, /s/, /z/, /k/), group-talk pause-cue strip, shared seminar notes/chat, and AAC/caption display backup",
    stimulus:
      "Meaning-Changing Word Endings in Tenth-Grade Group Talk\n• Plural & Verb -s (/s/, /z/): 'two reactants' vs. 'one reactant'; 'committee reviews' vs. 'committee review'; 'treaties' (/z/) vs. 'treaty'.\n• Past-Tense -ed (/t/, /d/): 'council passed the rule' (/t/) vs. 'pass the rule'; 'iron oxidized' (/d/) vs. 'oxidize'.\n• Final Stop /k/ vs. /t/: 'carbon block' vs. 'blot'; 'voltage peak' vs. 'peat'.\n• Active-Discussion Clarity Moves:\n  1. Claim a tiny pause ('Hold on—plural, reactants') instead of competing with overlapping turns.\n  2. Restate the key word calmly with its crisp ending consonant (/t/, /d/, /s/, /z/, /k/).\n  3. Drop exact plurals, tenses, or final-/k/ terms into the shared lab doc, whiteboard, or AAC display.",
    targetPhonemes: ["/t/", "/d/", "/s/", "/z/", "/k/"],
    teach:
      "In lively tenth-grade seminars and chemistry labs, classmates often jump between turns with very little silence, and rushing to keep up can clip word endings right off the end of sentences. Those final consonants—like plural /s/ and /z/ ('reactants,' 'treaties'), past-tense /t/ and /d/ ('passed,' 'oxidized'), or final /k/ ('block,' 'peak')—carry huge academic meaning: singular versus plural, past versus present, or two totally different vocabulary nouns. You never have to rush against overlapping talk at the cost of clarity. Asking for a clean beat, restating a key word calmly with its crisp ending, or writing/showing the exact word on a shared doc or AAC screen keeps your meaning unmistakable.",
    guided: {
      prompt:
        "Review the Meaning-Changing Word Endings card above. During a lively chemistry lab debate, Sam reports that 'the iron oxidized' (/d/), but over overlapping chatter his lab partner thinks he means 'will oxidize later.' What clarity move fixes the mix-up cleanest?",
      choices: [
        "Raise his volume sharply across the chemistry bench without pausing or clarifying the past-tense verb ending.",
        "Ask for a quick beat, restate calmly with clear final /d/—'already oxidized, past tense'—and point to the time log.",
        "Leave the shared lab chart marked 'unreacted' so nobody has to slow the lively group debrief down for two seconds.",
      ],
      correct: 1,
      hint: "Focus on buying a calm pause and highlighting the past-tense /d/ ending verbally or visually on the lab log.",
    },
    practice: {
      prompt:
        "In a tenth-grade world-history roundtable, several peers talk rapidly about whether parliament 'taxed' (/t/) imports versus whether it proposed a 'tax.' Which strategy keeps that crucial past-tense /t/ ending clear during brisk group talk?",
      choices: [
        "Blur through the whole sentence hurriedly to squeeze into a half-second gap before another classmate claims the floor.",
        "Avoid mentioning past-tense verbs altogether during history roundtables and speak only in single-word textbook nouns.",
        "Use a brief pause cue ('Quick precision point'), land final /t/ in 'taxed in 1765,' or post the phrase in shared notes.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each group-discussion habit into the bin showing whether it makes critical word endings clear or leaves meaning-changing endings unclear.",
      pairs: [
        ["Pausing a beat to emphasize plural /s/ in 'two reactants' and jotting '2 reactants' on the lab board", "Makes critical word endings clear bin"],
        ["Rushing to talk over two classmates so final /t/, /d/, and /k/ sounds clip off completely", "Leaves meaning-changing endings unclear bin"],
        ["Using a calm repair—'That is carbon block, ending in /k/'—when a partner writes 'blot'", "Makes critical word endings clear bin"],
        ["Ignoring a teammate's puzzled look when they confuse 'budget' with plural 'budgets' on a slide", "Leaves meaning-changing endings unclear bin"],
      ],
    },
    check: {
      prompt:
        "During a sophomore robotics design review, a teammate mishears 'voltage peak' (/k/) as 'voltage peat' (/t/) while taking live notes on the whiteboard. What is the clearest immediate repair?",
      choices: [
        "Pause calmly and clarify—'Peak, P-E-A-K, with final /k/, the top spike'—or point right to the oscilloscope graph.",
        "Replay the four-sentence circuit summary faster hoping the notetaker hears the consonant shift.",
        "Let 'voltage peat' stay written on the engineering review board because correcting one final consonant feels too small.",
      ],
      correct: 0,
    },
    reteach:
      "Active high-school discussions reward clarity, not rushing. When a single ending sound—plural /s/ or /z/, past /t/ or /d/, or final /k/—changes the science, math, or history fact you are reporting, give yourself permission to slow the tempo for two seconds. Signal a calm pause, anchor the exact ending cleanly, or pair your spoken/AAC turn with a quick whiteboard word or shared-doc edit. Protecting meaning-bearing endings ensures teammates record the exact evidence you meant.",
    transfer: {
      setting: "debriefing budget items at a student-council table",
      prompt:
        "During an energetic student-council meeting, the secretary mishears your report that the committee 'passed two budgets' (/t/, /s/) as 'pass a budget.' How do you keep both endings available cleanly?",
      choices: [
        "Let the secretary log 'pass one budget' in the official council minutes so you never pause the energetic pace of the meeting.",
        "Signal a clarity check, restate calmly—'Already passed last week, and plural, two budgets'—or show the approved tally sheet.",
        "Talk straight over the next agenda item repeating the word 'budgets' loudly without checking the secretary's written minutes.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which tenth-grade communication approach best keeps important word endings clear during lively group discussions?",
      choices: [
        "Judging your own speech harshly whenever a peer asks 'Singular or plural?' and withdrawing from future tenth-grade seminars.",
        "Matching the briskest talker at the table even when speeding up causes past-tense and plural endings to disappear completely.",
        "Claiming a brief pause, landing key /t/, /d/, /s/, /z/, and /k/ endings cleanly, and adding text or repair when meaning depends on them.",
      ],
      correct: 2,
      rubric: {
        what: "keeping meaning-bearing word endings (/t/, /d/, /s/, /z/, /k/) available in lively group discussion via pacing pauses, calm restatement, or multimodal backup",
        notYet:
          "Rushes into overlapping group talk without pausing or repairing when dropped word endings change singular/plural, tense, or word meaning.",
        partly:
          "Repairs a misheard word ending after a listener points out confusion, needing support to request a pause proactively or pair visual/text confirmation.",
        yes: "Uses calm pause requests, clear restatement of key word endings, and shared notes or AAC displays so critical grammatical and vocabulary distinctions stay clear.",
      },
    },
  },

  "aivo.speech.10.community-transactions": {
    materials:
      "a community-exchange AAC page set (order, request help, clarify total, confirm payment), printed backup wallet card, and practice store/clinic receipts",
    stimulus:
      "AAC Community Exchange Board — Neighborhood Cafe & Print Shop\n• Step 1 — Greet & Specify Order: 'Hi, I would like one toasted turkey sandwich without onions and a bottle of water.'\n• Step 2 — Ask for Help or Price Check: 'Excuse me, could you show me where the 11x17 poster board is?' | 'Does this reader accept tap-to-pay?'\n• Step 3 — Verify Total & Complete Payment: Glance at screen total ($9.75) -> Hold card or exact bills ready -> Tap 'Thank you, I would like a receipt please.'\n• Repair Button Always Visible: 'Hold on one second while I type' | 'Could you show me the total on the screen?'",
    teach:
      "Ordering lunch, checking in at an optometry clinic, picking up school supplies, or buying a monthly transit pass are everyday tenth-grade steps toward independence. Using an AAC device smoothly in community spaces works best when you organize phrases in the real sequence of an exchange: greeting and specific request, help or clarification question, and total-verification plus payment closing. Pre-loading high-frequency items—like your go-to order, allergy or dietary note, 'Could you point me to...', and 'Could I get a receipt?'—cuts waiting stress and keeps you firmly in charge of the transaction.",
    guided: {
      prompt:
        "Look at the AAC Community Exchange Board above. At a neighborhood print shop, you want ten black-and-white copies of a history handout, and the clerk asks whether you need single-sided or double-sided printing. What AAC sequence handles the exchange smoothly?",
      choices: [
        "Tap 'Hold on while I type,' send 'Double-sided please, may I see the total?', verify the display price, and pay.",
        "Leave the print shop right away without your history handouts because the clerk asked a follow-up detail not on your home grid.",
        "Slide a twenty-dollar bill across the counter silently without answering the single-versus-double-sided question or checking totals.",
      ],
      correct: 0,
      hint: "Use a floor-holding cue to buy calm typing time, answer the clerk's detail clearly, and verify the total before paying.",
    },
    practice: {
      prompt:
        "Checking in at a community dental clinic with an AAC tablet, Noah needs to tell the receptionist his name, appointment time, and that his insurance card updated last month. Which setup makes check-in clearest?",
      choices: [
        "Leave the updated insurance card inside his backpack until after the exam to skip counter steps.",
        "Use a saved check-in button with his name and time, hand over the updated insurance card, and ask via AAC about forms.",
        "Mute the tablet speaker completely and gesture vaguely toward waiting-room chairs hoping the clerk guesses his appointment time.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each community AAC action into the bin showing whether it completes a smooth exchange step or skips key info and stalls the exchange.",
      pairs: [
        ["Specifying size and dietary need in one clear AAC order ('Medium iced tea, no sugar')", "Smooth community AAC step bin"],
        ["Tapping only 'Food please' at a busy counter and walking away before confirming the total", "Skips key info or stalls exchange bin"],
        ["Asking 'Could you show me the total on the display?' before tapping a debit card", "Smooth community AAC step bin"],
        ["Leaving an urgent clinic check-in unfinished because a stranger asked to repeat a birth date", "Skips key info or stalls exchange bin"],
      ],
    },
    check: {
      prompt:
        "At a noisy grocery customer-service counter, the clerk cannot hear your AAC speaker over the checkout beeps when you ask for a student monthly bus pass. Which immediate backup finishes the purchase cleanly?",
      choices: [
        "Purchase an unrelated gift card by the register instead of clarifying you need the bus pass.",
        "Stand silently behind the lottery rack for ten minutes waiting until every neighboring grocery checkout lane closes down.",
        "Raise speaker volume slightly or angle your large-text screen—'One student monthly bus pass, please'—toward the clerk.",
      ],
      correct: 2,
    },
    reteach:
      "Every community exchange—whether at a cafe, clinic, hardware store, or transit kiosk—follows the exact same three-step loop: (1) Open & Specify (who you are or what you want), (2) Clarify & Request Help (location, option, price check), and (3) Verify & Close (check the displayed total, pay calmly, grab your receipt). Keeping one 'Community' folder on your AAC device with those three rows plus a visible 'One second while I type' button prepares you for almost any counter in town.",
    transfer: {
      setting: "picking up art supplies at a neighborhood craft store",
      prompt:
        "At a local craft store, you need charcoal pencils for tenth-grade studio art, cannot find Aisle 6, and want to verify whether student discounts apply at checkout. How should you use your AAC tools across the visit?",
      choices: [
        "Buy random colored markers from Aisle 1 instead of asking a floor clerk where the drawing charcoal pencils are stocked.",
        "Ask a clerk via AAC or text for charcoal pencils, show student ID at checkout, confirm the discounted total, and grab a receipt.",
        "Ask a friend to handle every errand outside the store permanently because navigating two counter steps feels complicated.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which tenth-grade community routine best shows independent ordering, asking for help, and confirming payment with an AAC device?",
      choices: [
        "Using organized AAC request and help buttons, pausing to compose follow-ups, showing text if noisy, and verifying totals.",
        "Pointing only at random counter menu photos while skipping price checks, register totals, and order accuracy altogether.",
        "Letting store staff guess your order and keep whatever change comes back so you never have to trigger a follow-up AAC button.",
      ],
      correct: 0,
      rubric: {
        what: "completing a multi-step community transaction (request/order, asking for help, confirming total/payment) independently via AAC speech output or text display",
        notYet:
          "Leaves essential request details unstated, abandons the counter when asked a follow-up question, or skips checking totals before payment.",
        partly:
          "Completes an initial order or greeting using AAC, needing a cue to request help, buy typing time for follow-up questions, or verify the final total.",
        yes: "Independently navigates greetings, specific requests, help/clarification questions, noisy-counter text backups, and total/payment confirmation via AAC.",
      },
    },
  },

  "aivo.speech.10.manage-q-and-a": {
    materials:
      "a post-presentation Q&A buffer card, clarifying-stem strips, breathing/shoulder-release reminder, and AAC/note-card response menu",
    stimulus:
      "Post-Presentation Q&A Buffer Toolkit (Grade 10 Science Symposium)\n• Why Surprise Questions Raise Tension: Trying to fire back an answer within half a second spikes breath-holding and throat tightness before your thought is even formed.\n• Buffer Step 1 (Claim Calm Space): Take one unhurried breath, sip water, or say/tap 'Good question—give me a moment to look at my data slide.'\n• Buffer Step 2 (Confirm the Question): Ask 'Could you repeat the second part of that question?' or paraphrase it back ('You're asking about trial three's temperature, right?').\n• Buffer Step 3 (Answer at Your Pace): Respond steadily via voice, AAC speaker, slide pointer, or typed note—or say honestly, 'I want to double-check that figure and follow up after class.'",
    teach:
      "Finishing your prepared slides often brings relief—until a classmate or judge raises a hand with a question you never predicted. That sudden shift from scripted slides to live Q&A is the exact moment when rushing spikes tension and scrambles pacing. Experienced high-school and adult presenters never answer in zero seconds flat: they pause calmly, take an easy breath, check or repeat the question to make sure they heard it accurately, and then answer in steady chunks using whichever communication mode serves them best. Even saying 'Let me check my notes and send you that exact number' is a polished, confident move.",
    guided: {
      prompt:
        "Review the Q&A Buffer Toolkit above. Right after Elena wraps up her sophomore chemistry poster talk, a judge asks a complex two-part question about reagent costs and disposal safety. What opening move manages pacing and tension best?",
      choices: [
        "Hold her breath and launch into an immediate guess on both topics before the visiting judge even finishes lowering their hand.",
        "Stare quietly at the floor and wave the judge onward to the neighboring poster table without acknowledging either part of the question.",
        "Take one calm breath, ask to repeat the disposal part, check her chart, and answer each part steadily.",
      ],
      correct: 2,
      hint: "Use a calm pause and clarification request to break a dense, unplanned question into manageable steps.",
    },
    practice: {
      prompt:
        "During Q&A after a tenth-grade world-history presentation, a classmate asks an unexpected question about a treaty year you do not have memorized. Which calm, authentic response handles the moment best?",
      choices: [
        "Pause calmly, thank them for the question, check your timeline notes, or offer to verify and post the exact year.",
        "Invent a random nineteenth-century treaty year on the spot at double pace so nobody realizes you needed a moment to think.",
        "Tell your classmate sharply that their history question is off-limits because it was not printed on your prepared index cards.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each Q&A move into the bin showing whether it manages pacing and tension calmly or rushes into unplanned Q&A under pressure.",
      pairs: [
        ["Taking a relaxed breath and saying 'Let me pull up slide four to show that reading'", "Manages Q&A pacing calmly bin"],
        ["Blurting out an unorganized reply before the questioner finishes their final word", "Rushes into unplanned Q&A bin"],
        ["Paraphrasing a multi-part question aloud or via AAC to verify what the listener is asking", "Manages Q&A pacing calmly bin"],
        ["Clenching shoulders and speeding up every sentence to get offstage as quickly as possible", "Rushes into unplanned Q&A bin"],
      ],
    },
    check: {
      prompt:
        "Why does paraphrasing an audience member's unexpected question ('So you're asking whether the sensor works below freezing?') help both the presenter and the room?",
      choices: [
        "It confuses the audience member into forgetting what they asked so the presenter can skip answering altogether.",
        "It lets the whole room hear the question, verifies you caught it accurately, and buys calm processing space.",
        "It proves to the teacher that you memorized every possible follow-up question before stepping into the room.",
      ],
      correct: 1,
    },
    reteach:
      "Think of unplanned Q&A like fielding a sharp ground ball: you never throw wildly off balance—you plant your feet, secure the ball cleanly, and then make a steady throw. Planting your feet in Q&A means three simple habits: pause one relaxed beat, clarify or repeat the question if anything felt tangled, and point to a slide, note, or AAC phrase while answering at your own unhurried tempo. A calm two-second pause looks thoughtful and poised to every audience.",
    transfer: {
      setting: "answering panel questions at a scholarship mock interview",
      prompt:
        "In a sophomore career-readiness mock interview, a community mentor suddenly asks, 'Tell me about a time a group plan went sideways and what you changed.' How do you manage your pacing before answering?",
      choices: [
        "Jump in within a split second speaking briskly through three unrelated school projects until your breath runs short.",
        "Reply abruptly that no project plan has ever gone sideways for you so the interview skips past the surprise prompt.",
        "Take a calm breath, say 'Great question—give me a moment to pick the clearest example,' and share one focused story.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which tenth-grade response routine best shows managing rate, tension, and clarity during unplanned post-presentation questions?",
      choices: [
        "Trying to eliminate every single natural pause so visiting listeners assume you rehearsed every surprise question ahead of time.",
        "Pausing calmly to release tension, clarifying complex questions, using notes or AAC, and answering at a steady pace.",
        "Skipping the audience Q&A portion of every talk by stretching your closing slide right past the passing bell.",
      ],
      correct: 1,
      rubric: {
        what: "using calm pauses, clarifying requests, tension-release cues, and chosen communication modes to answer unplanned Q&A steadily",
        notYet:
          "Rushes immediately into tense, unorganized answers or shuts down without using a pause, repeat request, or reference support.",
        partly:
          "Pauses briefly before one simple question, needing a reminder to ask for clarification on multi-part questions or pace longer replies comfortably.",
        yes: "Consistently inserts a relaxed buffer pause, clarifies complex questions when helpful, and answers unplanned Q&A calmly in a preferred mode without rushing.",
      },
    },
  },

  "aivo.speech.10.personal-drill-list": {
    materials:
      "a personal high-value word deck (index cards or digital notes), sound-and-syllable highlighters (/r/, /l/, /s/, /θ/, /tʃ/), anchor-phrase sheet, and own-pace practice menu",
    stimulus:
      "Personal High-Value Word Deck (Grade 10 Courses & Interests)\n• syn · the · sis (/s/, /θ/) — Chemistry & English essay word -> Anchor phrase: 'clear evidence synthesis'\n• ca · ta · lyst (/l/, /s/) — Chemistry lab term -> Anchor phrase: 'add the enzyme catalyst'\n• ar · chi · tec · ture (/r/, /tʃ/) — Design elective term -> Anchor phrase: 'solar stadium architecture'\n• tri · ath · lon (/r/, /θ/, /l/) — Personal sports interest -> Anchor phrase: 'spring youth triathlon'\n• Own-Pace Routine: Keep 4–6 words you actually use this month, highlight the tricky part (/θ/, /r/, /l/, /s/, /tʃ/), store a slide/AAC spelling backup, and practice calmly at your own pace—never timed.",
    targetPhonemes: ["/r/", "/l/", "/s/", "/θ/", "/tʃ/"],
    teach:
      "Practicing random textbook tongue-twisters nobody says in real life gets boring quickly and rarely helps during actual tenth-grade classes. Building your own personal word list flips that script: you pull 4 to 6 high-value words directly from your real courses, clubs, jobs, or hobbies—terms like 'synthesis' (/s/, /θ/), 'catalyst' (/l/, /s/), 'architecture' (/r/, /tʃ/), or 'orthopedic' (/r/, /θ/). For each word, mark the syllable split and the exact sound cluster that feels trickiest, place it inside a short everyday phrase you genuinely say or program into AAC, and practice calmly at your own pace.",
    guided: {
      prompt:
        "Examine the Personal High-Value Word Deck above. Why is focusing on 4 to 6 personally meaningful words with highlighted target sounds (/r/, /l/, /s/, /θ/, /tʃ/) more effective than copying a 60-word dictionary page?",
      choices: [
        "Copying sixty unrelated rare dictionary entries guarantees instant mastery of every sophomore science textbook in one afternoon.",
        "A small set of real words from your actual classes and hobbies lets you map tricky sound parts deeply and use them right away.",
        "Personal word decks are designed strictly for younger elementary learners and never include tenth-grade academic vocabulary.",
      ],
      correct: 1,
      hint: "Think about relevance, manageable size, and actually using those exact words in class or hobbies this week.",
    },
    practice: {
      prompt:
        "Tenth grader Devon plays theater tech and takes chemistry, and notices 'thermostat' (/θ/, /r/, /s/) and 'nomenclature' (/l/, /tʃ/, /r/) show up constantly in his labs and stage shop. How should he add them to his personal practice deck?",
      choices: [
        "Copy only the bare dictionary definitions onto a blank sheet without marking syllables, key sounds, or any realistic phrase he uses.",
        "Set a strict kitchen stopwatch and attempt repeating both words fifty times nonstop until his jaw and shoulders feel tight.",
        "Chunk both words (THER · mo · stat, NO · men · cla · ture), highlight /θ/, /r/, /l/, /s/, /tʃ/, and pair each with a real lab or shop phrase.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each practice-deck choice into the bin showing whether it builds a relevant, own-pace word list or creates an overloaded, disconnected drill list.",
      pairs: [
        ["Choosing five words from this week's chemistry lab and robotics club with marked syllable parts", "Relevant own-pace word list bin"],
        ["Drilling forty obsolete words you never plan to use while pushing against a countdown clock", "Overloaded disconnected drill bin"],
        ["Pairing each tricky word (like 'hypothesis' /θ/, /s/) with a real anchor phrase and AAC/text backup", "Relevant own-pace word list bin"],
        ["Rating your own spoken attempts as 'terrible' whenever a multi-syllable cluster feels tricky", "Overloaded disconnected drill bin"],
      ],
    },
    check: {
      prompt:
        "Why is putting a personal target word like 'authoritarian' (/θ/, /r/) inside a realistic three-word anchor phrase ('authoritarian regime shifts') helpful once the single word feels familiar?",
      choices: [
        "Practicing inside real class phrases bridges single-word rehearsal into natural seminar turns and AAC entries.",
        "Single words are never allowed on high-school study cards, so learners must always memorize twenty-word textbook paragraphs first.",
        "Short anchor phrases conceal the /θ/ and /r/ consonants so listeners cannot tell whether the term appeared in your sentence.",
      ],
      correct: 0,
    },
    reteach:
      "Your personal word deck belongs to YOU—think of it like a custom gym playlist built strictly for the classes and hobbies on your schedule. Keep the list small (4 to 6 words at a time), pick words you genuinely want ready for labs, essays, sports, or work, mark the exact syllable breaks and key sounds (/r/, /l/, /s/, /θ/, /tʃ/), and add a crisp anchor phrase plus a slide or AAC backup. Work through it calmly at your own pace, swap mastered words out for fresh ones, and keep zero self-judgment in the process.",
    transfer: {
      setting: "preparing vocabulary for a sports-medicine internship",
      prompt:
        "Before shadowing a physical therapist, you notice 'orthopedic' (/r/, /θ/) and 'flexibility' (/l/, /s/) appear throughout the clinic handbook. How do you build a useful own-pace mini-list for the visit?",
      choices: [
        "Card both terms with syllable chunks, sound cues (/r/, /θ/, /l/, /s/), clinic phrases, and phone/AAC text backups to review calmly.",
        "Transcribe every anatomical word from a full medical glossary the night before shadowing so your deck holds two hundred terms.",
        "Skip previewing clinic vocabulary completely and hold back every question whenever a multi-syllable word comes up during rounds.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which tenth-grade routine best demonstrates building and practicing a personal, own-pace list of high-value words?",
      choices: [
        "Printing an unrelated elementary spelling worksheet and pushing yourself to sprint through every column nonstop.",
        "Waiting until a graded seminar presentation begins before checking how an unfamiliar technical word splits into parts.",
        "Picking 4–6 useful course or hobby words, marking syllable and sound chunks, adding phrases or AAC text, and practicing at own pace.",
      ],
      correct: 2,
      rubric: {
        what: "curating a focused, personally meaningful list of tricky course or interest words, marking key sound/syllable parts, and choosing own-pace practice routines",
        notYet:
          "Collects an unfocused, overly long list of unrelated words, skips identifying tricky word parts, or ties practice to rushed self-criticism.",
        partly:
          "Selects a few relevant course words, needing support to break out tricky sound/syllable parts, add realistic anchor phrases, or plan an own-pace review.",
        yes: "Builds a focused, relevant word deck from real courses and interests, highlights target sound/syllable chunks with multimodal backups, and practices calmly at own pace.",
      },
    },
  },

  "aivo.speech.10.teach-about-stuttering": {
    materials:
      "an evidence-based stuttering fact card, two-supports listener guide, myth-vs-fact sorting deck, and customizable peer/family/workplace handout",
    stimulus:
      "Stuttering Basics & Listener Support Card (Shareable Guide)\n• Evidence-Based Fact 1: Stuttering is a neurodevelopmental difference in speech-motor timing—it is NOT caused by nervousness, shyness, low intelligence, or forgetting your words.\n• Evidence-Based Fact 2: Stuttering naturally fluctuates across days, settings, and topics, and people who stutter thrive as leaders, engineers, teachers, actors, and advocates.\n• Helpful Listener Support 1: Maintain relaxed, natural attention and wait patiently without finishing words or jumping ahead.\n• Helpful Listener Support 2: Skip unsolicited tips like 'slow down' or 'take a deep breath,' and respond directly to the ideas being shared.",
    teach:
      "Most peers, relatives, and workplace supervisors who interrupt or say 'just relax, take a deep breath' are not trying to be rude—they simply absorbed outdated myths about stuttering. Teaching a partner two crisp, science-backed facts and two concrete ways to help changes everyday conversations immediately. Share what actually fits your comfort level—whether in a quick chat, a brief text, an advisory slide, or a printed AAC card: clarify that stuttering stems from speech-motor timing rather than anxiety, and name two practical listener habits (such as waiting calmly without finishing sentences and focusing on the message itself).",
    guided: {
      prompt:
        "Review the Stuttering Basics & Listener Support Card above. A tenth-grade student wants to send a brief, empowering note to a new chemistry lab partner who keeps finishing their sentences. Which note shares accurate facts and helpful listener supports?",
      choices: [
        "'Heads up: I stutter—it's a speech-timing difference, not nerves. Waiting calmly without finishing my words and reacting to my idea helps!'",
        "'Sorry for stuttering during lab—I just get anxious and forget chemistry words, so please keep guessing the end of every sentence for me.'",
        "'Whenever I stutter during a titration check, please tap my arm right away and remind me to take a deep breath and start over slowly.'",
      ],
      correct: 0,
      hint: "Choose the note that states an accurate neurodevelopmental fact and names two genuinely supportive listener behaviors.",
    },
    practice: {
      prompt:
        "At a family dinner, an aunt well-meaningly tells tenth grader Maya, 'Slow down and think about what you want to say before talking.' Maya decides she wants to educate her aunt kindly afterward. Which response corrects the myth and offers a useful support?",
      choices: [
        "Agree that stuttering happens only when she forgets her thoughts and promise to stick strictly to one-word replies at family dinners.",
        "Share calmly that stuttering is a timing difference, not forgetting thoughts, and ask her to keep natural attention and wait.",
        "Tell her aunt that people who stutter cannot participate in complex family discussions whenever large holiday gatherings get lively.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each statement into the bin showing whether it is an accurate fact or helpful listener support or a common myth or unhelpful listener habit.",
      pairs: [
        ["Stuttering reflects differences in speech-motor timing, not shyness or lack of preparation", "Accurate fact or helpful support bin"],
        ["Finishing a speaker's word for them so the conversation feels brisker", "Common myth or unhelpful habit bin"],
        ["Keeping relaxed attention and responding directly to the speaker's ideas", "Accurate fact or helpful support bin"],
        ["Telling someone who stutters to 'just calm down and breathe' to make stuttering stop", "Common myth or unhelpful habit bin"],
      ],
    },
    check: {
      prompt:
        "Why do speech-language pathologists and people who stutter note that saying 'slow down' or finishing sentences usually makes an exchange harder rather than easier?",
      choices: [
        "Because listeners who jump in to finish words almost always choose longer synonyms than the speaker originally meant to use.",
        "Because people who stutter lose track of the conversation topic unless a thoughtful listener interrupts them frequently.",
        "Because unsolicited tips and word-guessing add pressure, distract from the message, and often guess the wrong meaning.",
      ],
      correct: 2,
    },
    reteach:
      "You never owe strangers a lecture, yet having two reliable facts and two clear listener tips in your back pocket gives you real agency with teammates, family members, and bosses. Fact 1: stuttering is about speech-motor timing in the brain, never nerves or intelligence. Fact 2: stuttering varies naturally from moment to moment. Support 1: stay relaxed and let me finish my own words. Support 2: skip 'slow down' advice and react to my actual ideas. Sharing that concise guide—spoken, texted, emailed, or played via AAC—turns awkward guesswork into easy partnership.",
    transfer: {
      setting: "orienting a part-time library shift supervisor",
      prompt:
        "On your first day shelving and helping patrons at a neighborhood library, you want your shift supervisor to understand how best to collaborate with you during busy desk handoffs. What brief explanation works best?",
      choices: [
        "Ask your shift supervisor to step in and answer every single patron inquiry whenever a library visitor waits more than two seconds.",
        "Share two facts—stuttering is a variable timing difference—and ask them to wait calmly without finishing phrases and focus on your message.",
        "Explain that stuttering happens strictly when shifts feel hectic and ask to stop giving verbal or typed shelf updates to coworkers.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which tenth-grade peer guide accurately teaches two reliable facts about stuttering and two concrete ways listeners can make exchanges smoother?",
      choices: [
        "Explains that stuttering is a variable timing difference, not nerves, and asks peers to wait calmly without finishing words or giving breathing tips.",
        "Claims stuttering stems from talking too excitedly during class, and coaches peers to fill in tricky nouns and remind speakers to take deep breaths.",
        "States that stuttering remains identical across every setting, and asks peers to look down at their notebooks until a stutter finishes completely.",
      ],
      correct: 0,
      rubric: {
        what: "sharing two evidence-based facts about stuttering and explaining two concrete, respectful listener supports to peers, family, or supervisors",
        notYet:
          "Repeats common myths linking stuttering to nervousness or poor preparation, or recommends unhelpful listener habits like finishing words or saying 'slow down.'",
        partly:
          "Shares one accurate fact or one helpful listener support, needing a prompt to pair both reliable facts with two specific ways listeners can help.",
        yes: "Clearly communicates two evidence-based facts about stuttering and two practical listener supports in a chosen format (voice, AAC, note, or slide).",
      },
    },
  },
};
