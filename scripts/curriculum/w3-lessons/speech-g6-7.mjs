/**
 * Wave 3 lesson sources — Grades 6–7 Speech and Communication (Echo).
 * Covers all 37 Grades 6–7 skills (18 Grade 6 + 19 Grade 7) in `k12w2-speech-k-8`.
 *
 * SLP-grounded, neurodiversity-affirming authoring commitments (R11–R15):
 *   - Spoken speech quality, accent, dialect, or fluency smoothness is never graded or scored
 *     digitally; every digital task assesses auditory/phonological awareness, AAC planning,
 *     self-advocacy agency, voice-comfort awareness, or pragmatic/receptive/expressive strategy
 *     recognition. Live spoken production requires credentialed SLP observation.
 *   - Voice, AAC devices, communication boards, sign, typing, written cards, captions, pointing,
 *     eye gaze, switch scan, and choosing to pass are honored equally across every activity.
 *   - Articulation/phonology/intelligibility skills carry explicit `targetPhonemes` in standard
 *     slash notation, and every `sort` task uses clean category-bin pairs for `drag_drop`.
 *   - Teen-respectful middle-school voice (ages 11–13): authentic lab reports, seminars, clubs,
 *     announcements, transit/community calls, and peer conversations — never baby talk and never
 *     timed or speed-scored.
 */
export const lessons = {
  // ═══════════════════════════════ GRADE 6 ═══════════════════════════════

  "aivo.speech.6.clear-group-presenting": {
    materials:
      "presentation vocabulary cue cards marked with syllable dots and consonant clusters (/r/, /l/, /s/, /str/, /ks/), slide callout strips, and an AAC or caption display",
    stimulus:
      "Grade 6 Presentation Term Cue Sheet\n• photosynthesis -> pho·to·syn·the·sis (key cluster: /s/)\n• stratosphere -> strat·o·sphere (key cluster: /str/)\n• parliament -> par·lia·ment (key sounds: /r/, /l/)\n• equilibrium -> e·qui·lib·ri·um (key sound: /l/)\n• approximate -> ap·prox·i·mate (key cluster: /ks/)\nAudience-Clarity Options: Flag dense terms before presenting, add a brief pause before the term, break it into syllables, or pair speech with a bold slide label, caption, or AAC readout.",
    targetPhonemes: ["/r/", "/l/", "/s/", "/str/", "/ks/"],
    teach:
      "Middle-school presentations introduce dense academic terms packed with multiple syllables and tight consonant clusters like /str/ in 'stratosphere', /ks/ in 'approximate', or /r/ beside /l/ in 'parliament'. Listeners in the back row can miss an unfamiliar term when it rolls past inside a dense sentence without warning. Before you present—using voice, an AAC readout, sign with captions, or a partner-assisted display—flag two or three high-impact words your audience is most likely to mishear. Pairing a calm pause or syllable breakdown with a clearly displayed text label gives everyone in the room an unambiguous anchor.",
    guided: {
      prompt:
        "Before presenting her earth-science slides on atmospheric layers, Priya flags 'stratosphere' (strat·o·sphere, starting with /str/) as a term classmates might mishear as 'atmosphere'. Which preparation step best prevents confusion for the whole group?",
      choices: [
        "Display 'stratosphere' boldly on the slide, pause briefly, and mark 'strat-o-sphere'",
        "Keep 'stratosphere' off the slide and read straight through the paragraph without pausing so the presentation stays brief",
        "Replace 'stratosphere' with 'that high sky layer' throughout the slides even though the earth-science rubric requires the exact term",
      ],
      correct: 0,
      hint: "Combine a visible text or AAC anchor with an intentional pause and syllable cue right where the tricky /str/ word appears.",
    },
    practice: {
      prompt:
        "During a sixth-grade history briefing, Leo shares the term 'parliament' (par·lia·ment) and notices two listeners look puzzled near the back table. Which clarification step helps the audience lock onto the exact word?",
      choices: [
        "Continue directly to the next timeline slide and assume the back table will guess the unfamiliar word from context clues later",
        "Point to 'parliament' on the board, pause, and restate its syllables or AAC label",
        "Raise volume across the entire next paragraph about trade taxes without ever going back to clarify the governance term",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Drag each sixth-grade presentation word into the target-sound bin that matches a key sound or cluster to flag before presenting.",
      pairs: [
        ["stratosphere (strat·o·sphere)", "Flag /str/ cluster bin"],
        ["approximate (ap·prox·i·mate)", "Flag /ks/ cluster bin"],
        ["parliament (par·lia·ment)", "Flag /r/ and /l/ bin"],
        ["structural (struc·tur·al)", "Flag /str/ cluster bin"],
      ],
    },
    check: {
      prompt:
        "In a math showcase on balance scales, Devon plans to share 'equilibrium' (e·qui·lib·ri·um) and 'axis' (/ks/). Which speaker-card markup gives him the clearest multimodal plan?",
      choices: [
        "Copy an entire page of tiny textbook definitions onto the slide so every technical sentence sits packed together in small print",
        "Underline everyday connectors like 'the' and 'with' on his cards while leaving both technical math terms unmarked",
        "Mark 'e-qui-lib-ri-um' and 'ax-is' with pause cues and display both in a bold slide box",
      ],
      correct: 2,
    },
    reteach:
      "Treat technical vocabulary in a group talk the way a museum curator treats a rare artifact: put a spotlight and a printed placard right beside it instead of burying it in a crowd. Scan your draft ahead of time for words with four or more syllables or tight clusters such as /str/, /ks/, or /r/–/l/ pairs. Give each flagged term a visual home on a slide, board, or caption strip, and plan a deliberate half-second breath or AAC cue right before it so listeners hear and see the exact word cleanly.",
    transfer: {
      setting: "at a robotics club showcase",
      prompt:
        "At an after-school robotics open house, you are explaining how a 'gyroscope' keeps a rover level while hallway noise rises nearby. Which move makes that technical term unmistakable to visiting families?",
      choices: [
        "Point to a bold 'gyroscope' board label, pause before it, and pair speech or AAC with the sensor",
        "Skip naming the stabilization sensor altogether and gesture quietly toward the battery pack until families drift to the next robotics booth",
        "Speak twice as loudly over the hallway crowd without pointing to any diagram label or breaking down the unfamiliar engineering name",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "You are presenting a sixth-grade biology finding that relies on the term 'photosynthesis' and 'oxygen' (/ks/). Which presentation plan demonstrates complete audience-clarity preparation?",
      choices: [
        "Read directly from lap notes with zero slide labels, assuming classmates already memorized every science term during last week's lab",
        "Flag both terms, display them boldly, add pause and syllable cues, and keep text or AAC backup ready",
        "Hand over the entire biology section to a lab partner whenever a multisyllabic science term appears anywhere in your speaker script",
      ],
      correct: 1,
      rubric: {
        what: "flagging likely hard-to-catch words ahead of a group presentation and clarifying them with pauses, syllable cues, or visual/AAC displays",
        notYet:
          "Leaves dense presentation terms unmarked and continues past listener confusion without pausing, breaking down word parts, or showing a label.",
        partly:
          "Identifies one difficult word to flag before presenting, needing a cue to add a visual display, syllable break, or audience check.",
        yes: "Proactively flags high-impact multisyllabic or cluster-heavy words and clarifies them through planned pauses, word parts, and visual or AAC displays.",
      },
    },
  },

  "aivo.speech.6.join-group-discussion": {
    materials:
      "an AAC device or communication board with topic vocabulary, turn-taking markers ('I have a point', 'Building on that'), and a small-group discussion prompt card",
    stimulus:
      "Grade 6 Maker-Space Group Discussion Excerpt\n• Question: What should our team build first for the school courtyard?\n• Samira: 'A weatherproof book-swap box would get used by every grade before homeroom.'\n• Marcus: 'True, though it would need a slanted roof so rain does not soak the paperbacks.'\n• Two-Message AAC Goal: (1) Add one original on-topic point. (2) Respond directly to a teammate's idea.",
    teach:
      "Participating meaningfully in a middle-school group discussion takes more than dropping a single isolated comment and going quiet. With an AAC device, letterboard, keyboard, or switch setup, you can steer a group conversation with two connected moves. First, use your core and topic folders—or a pre-built note—to contribute an original on-topic point. Second, listen or follow captions closely as classmates react, then send a follow-up message that explicitly builds on, questions, or refines someone else's specific idea.",
    guided: {
      prompt:
        "In the maker-space discussion above, you already used AAC to suggest adding a bench beside the courtyard path. Marcus just noted that a book-swap box needs a slanted roof for rain. Which second AAC message best moves the discussion forward?",
      choices: [
        "Send 'I like pizza on Fridays' from your Favorites folder simply to log a second message turn in the maker-space group",
        "Replay your original courtyard-bench message word for word without referencing Marcus's rain-protection concern at all",
        "Add via AAC: 'Good point Marcus—we could recycle metal siding for that slanted roof'",
      ],
      correct: 2,
      hint: "A strong second message connects directly to Marcus's rain-protection idea instead of repeating Turn 1 or switching topics.",
    },
    practice: {
      prompt:
        "During a sixth-grade science table talk on composting cafeteria scraps, your group is weighing bin placement. Which two-message AAC sequence shows both adding an idea and responding to a peer?",
      choices: [
        "Turn 1: 'Place the bin by the garden gate.' Turn 2 (after odor comes up): 'Dry leaves on top cut odor.'",
        "Turn 1: 'Sure, sounds okay to me.' Turn 2 (after a peer raises odor concerns near windows): 'Yeah, totally fine with whatever you decide.'",
        "Turn 1: 'Place the bin near the garden gate.' Turn 2 (after a peer raises odor concerns): 'Who is bringing extra markers for art club today?'",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Drag each AAC discussion message into the bin showing whether it adds a fresh on-topic point, responds to a peer's idea, or steps off topic.",
      pairs: [
        ["'We could survey sixth graders about courtyard seating.'", "Adds a new on-topic point bin"],
        ["'Adding to Samira's idea, we should lock the box after school.'", "Responds to a peer's idea bin"],
        ["'My bus arrived ten minutes early this morning.'", "Off-topic comment bin"],
        ["'Wait—if we use Marcus's slanted roof, where does water drain?'", "Responds to a peer's idea bin"],
      ],
    },
    check: {
      prompt:
        "While you are composing your second AAC response in a noisy social-studies group, two classmates begin switching to the next worksheet item. Which AAC strategy helps you keep your turn without giving up your point?",
      choices: [
        "Clear your half-built reply immediately and remain quiet for the rest of the social-studies group work so nobody waits",
        "Tap 'Hold on, I am replying to Priya's map point' and finish building your response",
        "Mute the device speaker completely and slide your shared map worksheet over toward the neighboring table instead",
      ],
      correct: 1,
    },
    reteach:
      "Think of a small-group discussion as a two-pass relay rather than a solo speech. Pass 1 puts your own idea on the table using topic words from your AAC folder or keyboard ('I think we should test taller ramps'). Pass 2 links directly to a teammate's words using a connector button such as 'Building on...', 'I disagree with... because...', or 'One question about that...'. Keeping a one-tap 'Hold on, I have a reply' button on your home bar protects your composing time so both messages land right where they belong.",
    transfer: {
      setting: "at a school library book-club table",
      prompt:
        "At a lunchtime library club, you already used AAC to nominate a graphic novel for next month's read. A clubmate says the library only owns two copies. Which second AAC message responds constructively?",
      choices: [
        "Send 'Graphic novels always have great cover artwork' without mentioning the two-copy shortage your clubmate just flagged",
        "Leave the book-club vocabulary page and trigger a prerecorded cheering sound effect to change the mood around the table",
        "Build 'Let's ask Ms. Lin about e-books or interlibrary loan so everyone gets a copy'",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "In a sixth-grade advisory group planning a community food drive, which pair of AAC turns demonstrates contributing an original point and extending a classmate's reasoning?",
      choices: [
        "Turn 1: 'Put boxes by both gym doors.' Turn 2 (on heavy cans): 'Plastic crates beat cardboard for heavy cans.'",
        "Turn 1: 'I finished my math worksheet before advisory started.' Turn 2 (after Maya asks about heavy cans): 'Our school runs food drives every November.'",
        "Turn 1: 'Maybe we can do that if everybody else agrees.' Turn 2 (after Maya asks about heavy cans): 'Whatever collection box you pick works fine for me.'",
      ],
      correct: 0,
      rubric: {
        what: "contributing at least two on-topic AAC messages in a small group—one original point and one direct response to a peer's idea",
        notYet:
          "Sends a single-word acknowledgment or off-topic message without connecting to a classmate's point during the group talk.",
        partly:
          "Contributes one relevant AAC point to the discussion, needing a prompt to compose a second message that responds to a peer.",
        yes: "Uses AAC across at least two on-topic turns, adding an original point and building directly on or probing another group member's idea.",
      },
    },
  },

  "aivo.speech.6.mix-stored-and-fresh": {
    materials:
      "an AAC device or mock layout with a Saved Phrases bar (greetings, transitions, openers) alongside core-word pages and an on-screen keyboard",
    stimulus:
      "AAC Hybrid Conversation Board\n• Saved Phrases (1 tap): 'Hey, how's it going?' | 'Excuse me, quick question.' | 'Give me a second to type.' | 'Thanks, see you later.'\n• Fresh Builder (core words + keyboard): Combine specific names, numbers, dates, and reactions tailored to what the other person just said.",
    teach:
      "Real middle-school conversations move between predictable openings and unpredictable follow-ups. Pre-stored AAC phrases shine for greetings, getting attention, or asking a partner to wait, because a single tap opens the exchange smoothly. Once your partner answers with something specific—like mentioning a rescheduled game or asking which lab partner you want—switching to fresh core words or typing lets you answer the exact situation instead of settling for a generic button.",
    guided: {
      prompt:
        "In the hallway, Jordan uses a saved AAC greeting: 'Hey, what's up?' His friend replies, 'Not much—did you see they moved band practice to Thursday?' Which next step best mixes stored efficiency with fresh message building?",
      choices: [
        "Tap the saved greeting 'Hey, what's up?' a second time because his thumb is already resting over the Saved Phrases bar",
        "Tap 'Wait, really?' then build 'What time Thursday—after seventh period?'",
        "Press 'Thanks, see you later' immediately so he never has to navigate away from his Saved Phrases page",
      ],
      correct: 1,
      hint: "Keep a short saved reaction if helpful, then switch to core words or typing to address Thursday's schedule specifically.",
    },
    practice: {
      prompt:
        "You walk up to the media-center desk to ask about borrowing a tripod for a video project. Which AAC workflow cleanly blends a stored opener with a freshly tailored request?",
      choices: [
        "Spell out 'H-e-l-l-o h-o-w a-r-e y-o-u' letter by letter and then tap a generic stored button that just says 'Book please'",
        "Tap three stored greetings in a row while gesturing vaguely until the librarian guesses which camera accessory you need",
        "Tap a saved 'Excuse me, quick question' opener, then build 'Can we reserve the tall tripod for fourth period?'",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each conversational piece into either the Best as a Saved Phrase bin or the Best Built Fresh bin.",
      pairs: [
        ["'Hi, give me a second to add details.'", "Best as a Saved Phrase bin"],
        ["'I left my blue lab notebook by table four.'", "Best Built Fresh bin"],
        ["'Thanks for checking—see you tomorrow!'", "Best as a Saved Phrase bin"],
        ["'Can we switch my presentation slot with Devon's?'", "Best Built Fresh bin"],
      ],
    },
    check: {
      prompt:
        "At the start of science lab, Ms. Ortega greets Maya and asks which microscope slide she chose to sketch. Maya taps her stored 'Good morning, Ms. Ortega.' What should she do next on her device?",
      choices: [
        "Switch to core words or typing: 'I picked the onion-skin slide for its clear cell walls'",
        "Tap her stored farewell phrase 'Have a great weekend' even though sixth-grade science lab has only just begun",
        "Remain on the Greetings folder and wait quietly until Ms. Ortega walks across the room to inspect the slide herself",
      ],
      correct: 0,
    },
    reteach:
      "Think of your AAC system like a backpack with an outer zipper pocket and a main compartment. The outer pocket holds your saved greetings, polite openers, and wait-cues—always in the exact same spot for easy access. The main compartment holds your core vocabulary and keyboard for custom details nobody could predict yesterday. Starting with the outer pocket and shifting smoothly into the main compartment keeps your conversation both natural and unmistakably yours.",
    transfer: {
      setting: "at a neighborhood community center",
      prompt:
        "Signing in at a Saturday rec-center art workshop, the coordinator greets you and asks whether you want clay or watercolor supplies. Which hybrid AAC exchange handles both the greeting and the specific choice?",
      choices: [
        "Play a saved 'See you next week' goodbye phrase and motion toward the hallway check-in table without naming a supply",
        "Tap saved 'Hi, glad to be here!' then build 'Watercolor please, with an extra tray'",
        "Type a full six-sentence introduction about your middle school from scratch while leaving the supply question unanswered",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "During lunch, a classmate sits down and asks what you thought of the morning assembly's drumline. Which AAC combination shows fluent mixing of stored phrases and freshly generated language?",
      choices: [
        "Chain three saved greeting phrases back-to-back without adding any freshly built reaction to the morning drumline",
        "Refuse to use any saved greeting shortcuts even when a friend starts walking past before you finish typing hello",
        "Start with saved 'Hey, sit here!' then build 'That ending snare solo shook the bleachers'",
      ],
      correct: 2,
      rubric: {
        what: "combining pre-stored AAC greeting or transition phrases with freshly generated, context-specific sentences in one conversation",
        notYet:
          "Relies solely on generic stored phrases even when the partner asks a specific follow-up, leaving the question unanswered.",
        partly:
          "Uses either a stored greeting or a fresh sentence well, needing a reminder to transition smoothly from one to the other.",
        yes: "Uses a stored phrase to open or manage the turn and smoothly builds a fresh, specific follow-up tailored to the conversation.",
      },
    },
  },

  "aivo.speech.6.review-own-recording": {
    materials:
      "an optional private audio-playback clip or modeled recording, listener-clarity checklist cards, minimal-pair cards (/r/-/l/, /s/-/z/, /th/-/t/), and text/AAC repair cards",
    stimulus:
      "Private Playback Listener-Clarity Check (Modeled Clip)\n• Intended sentence: 'The third prize went to the glass bridge model.'\n• Contrast spots to check:\n  1) 'third' (/th/) vs. 'turd'/'tread' (/t/)\n  2) 'prize' (/z/) vs. 'price' (/s/)\n  3) 'glass' (/l/) vs. 'grass' (/r/)\nRepair Options: Replay to spot one unclear word, practice that sound contrast with an SLP if desired, re-record with a slight pause, rephrase, or pair with captions/AAC.",
    targetPhonemes: ["/r/", "/l/", "/s/", "/z/", "/th/"],
    teach:
      "Listening back to a practice recording—whether your own private clip or a modeled audio track—is a practical way to spot where a listener might confuse two similar-sounding words, not a test of how your voice 'should' sound. In English, tiny sound contrasts such as /s/ versus /z/ ('price' vs. 'prize'), /r/ versus /l/ ('grass' vs. 'glass'), or /th/ versus /t/ ('three' vs. 'tree') can change a sentence's meaning completely. When you notice a spot that sounded ambiguous on playback, you are in charge of the next move: try a clearer version with an SLP if you choose, add a caption or slide label, rephrase with a synonym, or deliver the key word via AAC.",
    guided: {
      prompt:
        "Replaying a private recording of his science-fair intro, Tariq hears 'The glass bridge held ten bricks' sound close to 'The grass bridge held ten bricks' (/l/ vs. /r/). Which follow-up step directly improves listener clarity?",
      choices: [
        "Flag /l/ in 'glass', add a 'Glass Bridge' card, and re-record or use captions/AAC",
        "Delete the entire science-fair draft and ask his lab partner to present the whole bridge experiment solo",
        "Replay that same two-second spot twenty times while criticizing his voice instead of selecting one concrete clarity fix",
      ],
      correct: 0,
      hint: "Focus neutrally on the single word a listener might mishear ('glass' vs. 'grass') and pick one actionable clarity option.",
    },
    practice: {
      prompt:
        "In a modeled book-trailer recording, the sentence 'She won third prize' sounds like 'She won third price' because the ending consonant shifted between /z/ and /s/. What specific sound detail explains the mix-up?",
      choices: [
        "The opening vowel shifted from short 'i' to long 'o' while the final consonant stayed unchanged",
        "The ending sound shifted from voiced /z/ in 'prize' to voiceless /s/ in 'price'",
        "The recording cut off the opening pronoun 'she' so listeners lost the sentence subject completely",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Drag each easily confused word pair from a playback check into the phoneme-contrast bin that separates the two words.",
      pairs: [
        ["price vs. prize", "/s/ vs. /z/ contrast bin"],
        ["glass vs. grass", "/l/ vs. /r/ contrast bin"],
        ["three vs. tree", "/th/ vs. /t/ contrast bin"],
        ["ice vs. eyes", "/s/ vs. /z/ contrast bin"],
      ],
    },
    check: {
      prompt:
        "After reviewing a practice clip for a podcast assignment, Elena notices one word ('thread' vs. 'tread', /th/ vs. /t/) sounded unclear. Which self-directed response keeps her confident and clear?",
      choices: [
        "Decide her voice does not belong on podcasts and request to sit out all audio assignments for the rest of the year",
        "Leave the unclear line unedited with zero captions even though listeners could confuse sewing 'thread' with tire 'tread'",
        "Pick her preferred fix: re-record that line with a pause, swap in 'yarn', or add captions",
      ],
      correct: 2,
    },
    reteach:
      "Listening to a recording works best when you act like a supportive sound editor rather than a harsh critic. Pick just one short sentence and ask a single neutral question: 'Could a listener who does not have my script hear a different word here?' If 'prize' could sound like 'price' (/z/ vs. /s/) or 'rate' could sound like 'late' (/r/ vs. /l/), mark that one word and choose the repair that fits you best—a calm second take (with SLP support if you want it), a clearer synonym, on-screen captions, or an AAC readout.",
    transfer: {
      setting: "recording a club video intro",
      prompt:
        "While editing a video welcome for the school robotics channel, you replay your clip and realize 'metal frame' sounded close to 'medal frame', and 'load' sounded close to 'road'. What is the most effective editor's fix?",
      choices: [
        "Flag 'load' (/l/ vs. /r/), add synced captions for both phrases, and re-take via your preferred mode",
        "Raise the background synth track louder so visitors focus on the music instead of the narration words",
        "Delete the entire robotics club intro video and publish a silent title card with no explanation",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A student replays a private narration draft containing 'Collect three samples from the creek' and notices 'three' sounded like 'tree' (/th/ vs. /t/). Which plan shows constructive self-review without self-criticism?",
      choices: [
        "Stop checking practice recordings altogether because replaying audio clips can occasionally feel unfamiliar",
        "Mark /th/ in 'three' neutrally, then re-record with a pause, show '3 samples', or add captions/AAC",
        "Discard and rewrite the entire five-minute creek script from zero even though only one numeral sounded ambiguous",
      ],
      correct: 1,
      rubric: {
        what: "reviewing a private or modeled recording neutrally to spot an ambiguous sound contrast and selecting a clearer re-take, rephrase, caption, or AAC fix",
        notYet:
          "Overlooks an ambiguous word contrast on playback or abandons the task instead of choosing a specific clarity repair.",
        partly:
          "Identifies one unclear word in a recording, needing a cue to name the sound contrast or pick a concrete repair option.",
        yes: "Neutrally pinpoints an ambiguous contrast in a recording and selects an effective, self-respecting clarity fix such as re-recording, rephrasing, captioning, or AAC.",
      },
    },
  },

  "aivo.speech.6.self-disclosure-line": {
    materials:
      "self-advocacy menu cards (direct disclosure, support-only line, written/AAC card, and privacy/pass option) and middle-school scenario strips",
    stimulus:
      "Communication-Support Options (Your Choice Every Time)\n1. Direct disclosure: 'Just so you know, I stutter—please give me a moment to finish.'\n2. Support-focused (no personal label): 'I take a moment to organize my answer—please do not finish my words.'\n3. Card or AAC button: Show a short card or play a saved line before starting.\n4. Privacy / Pass: Share nothing personal at all and simply continue in your preferred mode.",
    teach:
      "Meeting a new teacher, joining a sixth-grade club, or partnering with a new labmate can bring up a real decision: do you want to tell people how to support your communication, and if so, how much do you want to share? Stuttering, using AAC, or needing extra pause time is simply a normal way people communicate—never something to hide or apologize for. At the same time, your privacy belongs to you. Preparing one or two short lines ahead of time lets you choose freely in each setting whether to self-disclose directly, ask for a specific listener support without naming a diagnosis, show a card, or keep personal details private.",
    guided: {
      prompt:
        "On the first day of a new elective, Omar wants his lab partner to wait patiently instead of guessing his words, and he feels comfortable mentioning his stutter directly. Which line fits his goal clearly and respectfully?",
      choices: [
        "'I'm really sorry my talking takes so long—you should probably handle all the speaking for our whole lab pair.'",
        "'Please do not ask me any questions during elective lab because partner discussions never seem to work out well.'",
        "'Heads-up—I stutter, so give me a second to finish my sentences without jumping in.'",
      ],
      correct: 2,
      hint: "Choose the calm, matter-of-fact line that states what Omar wants without apologizing for how he communicates.",
    },
    practice: {
      prompt:
        "Before a group check-in with a substitute teacher, Tessa wants extra wait time when answering, but she prefers NOT to share any personal information about her communication profile. Which option honors her privacy while still getting support?",
      choices: [
        "Share a support-only line or card: 'I take a moment to answer—please wait until I finish.'",
        "Explain every private detail of her school IEP because students are expected to disclose personal backgrounds to every substitute",
        "Avoid mentioning wait time altogether even though a brief neutral support card would make the group check-in much calmer",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each student communication statement into the self-advocacy approach bin it represents.",
      pairs: [
        ["'I stutter sometimes—just let me finish my thought.'", "Direct self-disclosure bin"],
        ["'Please wait for my AAC speaker before moving on.'", "Specific support request bin"],
        ["Choosing to jump straight into the math problem without explaining", "Privacy / no disclosure bin"],
        ["'I have a stutter, so pauses are normal for me.'", "Direct self-disclosure bin"],
      ],
    },
    check: {
      prompt:
        "During a hallway chat, a friendly classmate accidentally finishes Andre's sentence while Andre is mid-word. Which response calmly sets a helpful boundary?",
      choices: [
        "Nod along and pretend the classmate guessed accurately even though they changed the meaning of what Andre wanted to share",
        "Share calmly: 'Thanks for trying to help—I prefer finishing my own words.'",
        "Stop chatting with that classmate for the remainder of the semester without ever explaining which habit felt unhelpful",
      ],
      correct: 1,
    },
    reteach:
      "Self-advocacy is a dial you control, not an all-or-nothing switch. On days or in spaces where sharing openly feels freeing, a crisp, matter-of-fact disclosure ('I stutter, so give me a second') often takes pressure off both you and your listener. On days when you prefer privacy, a support-only boundary ('Please wait until I finish typing or speaking') works just as well—and choosing not to explain anything at all is equally valid. Writing two favorite options on an index card or AAC tile means you never have to invent words on the spot.",
    transfer: {
      setting: "at a neighborhood job-shadow visit",
      prompt:
        "You are visiting a local veterinary clinic for a career-day Q&A and want the vet tech to know you use an AAC app and occasional speech so she gives you space to ask questions. Which opening works best?",
      choices: [
        "Apologize up front and ask the vet tech to skip your turn so your questions never slow down the rest of the tour",
        "Stay quiet through the entire Q&A session even though you brought three carefully written questions about animal X-rays",
        "Use a brief card, AAC, or voice opener: 'I use my device and voice—give me a moment when I raise my hand.'",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which statement reflects healthy middle-school decision-making about self-disclosure and communication support?",
      choices: [
        "Prepare a clear support or disclosure line, then decide in each setting whether to share personal details or just the support needed",
        "Every student who stutters or uses AAC is expected to read a formal medical profile aloud to homeroom on the first Monday of school",
        "Asking a conversation partner for extra wait time sounds impolite, so remaining quiet is preferable whenever speaking feels effortful",
      ],
      correct: 0,
      rubric: {
        what: "preparing an advocacy or optional self-disclosure message and choosing freely when and whether to share personal information",
        notYet:
          "Treats self-disclosure as mandatory or apologetic, or avoids identifying any listener-support option that matches personal comfort.",
        partly:
          "Identifies one respectful support or disclosure line, needing a cue to recognize that choosing privacy is equally valid.",
        yes: "Prepares clear, non-apologetic support or disclosure options and makes autonomous choices about what to share in each context.",
      },
    },
  },

  "aivo.speech.6.track-voice-habits": {
    materials:
      "a sample 5-day voice-comfort practice log, hydration and voice-rest icon cards, and noisy-setting strategy strips",
    stimulus:
      "Practice Voice-Use Log (Sample Student Week — Optional/Private)\n• Mon: 2 cups water | Yelled over noisy gym bleachers | Throat felt scratchy by 6th period.\n• Tue: 6 cups water | Used whistle/hand signals at practice + quiet break at lunch | Voice felt steady.\n• Wed: 2 cups water | Cheered loudly at pep assembly | Voice felt tight and tired afterward.\n• Thu: 7 cups water | Used mic for announcements + sipped water between classes | Voice felt comfortable.\n• Fri: 6 cups water | Used AAC/text notes in loud cafeteria | Voice felt relaxed at dismissal.",
    teach:
      "Just like tracking sleep or stretching helps athletes notice what keeps their muscles comfortable, comparing a few days of voice-use patterns helps you spot what supports your voice and what leaves your throat feeling tired. Using a private log—or examining a sample practice week—you can look for links among hydration, noisy spaces like gyms or cafeterias, short quiet breaks, and non-vocal options such as gestures, typing, or AAC. This kind of tracking is for personal awareness, never for diagnosing a medical condition; if a voice ever feels persistently hoarse or painful, checking in with a trusted adult, SLP, or healthcare provider is the smart move.",
    guided: {
      prompt:
        "Look closely at the five-day practice log above. Which pair of habits most consistently appears on the days when the student's voice felt steady, comfortable, or relaxed?",
      choices: [
        "Drinking only two cups of water across the whole day while cheering loudly from the crowded gym bleachers",
        "Drinking 6–7 cups of water and using hand signals, mics, quiet breaks, or text/AAC in loud rooms",
        "Skipping lunch period entirely in the middle of the week so the student barely communicated all afternoon",
      ],
      correct: 1,
      hint: "Compare Tuesday, Thursday, and Friday against Monday and Wednesday in the log.",
    },
    practice: {
      prompt:
        "In the sample week, both Monday and Wednesday ended with a scratchy or tight throat. What common pattern shows up across those two days?",
      choices: [
        "Long quiet reading blocks paired with drinking seven full cups of water across the school morning",
        "Using a handheld microphone for morning announcements paired with brief vocal breaks between classes",
        "Low water intake paired with shouting or cheering over noisy crowds",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each daily habit into either the Supports Voice Comfort bin or the Increases Voice Effort bin.",
      pairs: [
        ["Sipping water regularly across passing periods", "Supports Voice Comfort bin"],
        ["Shouting across a noisy cafeteria to a distant table", "Increases Voice Effort bin"],
        ["Walking closer or using a gesture/text note in a loud gym", "Supports Voice Comfort bin"],
        ["Clearing the throat forcefully over and over when dry", "Increases Voice Effort bin"],
      ],
    },
    check: {
      prompt:
        "After noticing on a private log that her throat feels tired every Thursday after outdoor soccer practice, Nadia wants to test one realistic adjustment next Thursday. Which plan directly applies what her log showed?",
      choices: [
        "Bring water, use hand signals or short whistles for distant plays, and take a quiet break afterward",
        "Drop out of middle-school soccer club right away even though she genuinely enjoys playing defense with teammates",
        "Shout twice as loudly from the far sideline every drill to try to condition and toughen up her vocal folds",
      ],
      correct: 0,
    },
    reteach:
      "When you look at a week of voice notes, search for simple 'Before -> After' pairs instead of judging yourself. Column 1 records everyday inputs: How much water did I drink? Did I shout over loud rooms, or did I move closer, use a mic, gesture, or text? Column 2 records how my throat felt later: easy and steady, or dry and tired? Spotting just one clear pair—like low water plus bleachers cheering leading to scratchiness—gives you a gentle habit to adjust next week, and remember to tell a parent, nurse, or SLP if hoarseness sticks around.",
    transfer: {
      setting: "during weekend band camp",
      prompt:
        "At a noisy all-day weekend camp, your throat starts feeling dry and effortful by midday. Drawing on voice-habit patterns, which afternoon adjustment best protects comfort?",
      choices: [
        "Keep shouting across the paved courtyard so bandmates can hear every comment over the marching drumline",
        "Sip water, step closer or use text/gestures in loud spaces, and rest your voice on breaks",
        "Clear your throat forcefully and cough before each sentence to try to scrape away the afternoon dryness",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A sixth grader reviews a five-day voice-use log and notices discomfort on loud, low-water days—and then notices hoarseness still lingering a full week later even on quiet days. Which response is both pattern-smart and health-safe?",
      choices: [
        "Ignore the ongoing week-long hoarseness and keep cheering loudly outdoors until the scratchy feeling vanishes by itself",
        "Self-diagnose a serious vocal injury from an online video clip and withdraw from every classroom interaction all month",
        "Use water, quiet breaks, and non-vocal backups, and mention lingering hoarseness to a parent, nurse, or SLP",
      ],
      correct: 2,
      rubric: {
        what: "interpreting a private or practice voice-habit log to link hydration, noise demands, and rest/multimodal options with vocal comfort",
        notYet:
          "Misses the link between daily voice demands and comfort notes, or chooses straining habits like repeated shouting or harsh throat clearing.",
        partly:
          "Identifies one habit connected to comfort or tiredness in a sample log, needing a cue to choose a practical adjustment or safe adult check-in.",
        yes: "Accurately compares patterns across a week-long voice log, chooses realistic comfort supports including non-vocal options, and knows when to check with a trusted adult or SLP.",
      },
    },
  },

  "aivo.speech.6.use-all-modes": {
    materials:
      "multimodal toolkit cards (AAC speech output, text display, gesture/sign, paper backup board, vocalization, pointing) and school-environment scenario cards",
    stimulus:
      "Multimodal Communication Toolkit\n• AAC Speech Output: Ideal in quiet/medium rooms when hands or switch access are free.\n• Large Text / Typed Screen: Ideal in very loud gyms/hallways or quiet libraries.\n• Gesture / Sign / Pointing: Ideal across short visual distances or when device is charging.\n• Paper Backup Board / Vocalization: Always ready if battery dies, screens glare in sunlight, or a partner prefers visual confirmation.",
    teach:
      "Every skilled communicator—whether they rely mostly on AAC, speech, sign, or a blend of all three—switches modes depending on the environment and the partner. An AAC tablet speaker might work smoothly in a quiet classroom yet get drowned out beside a roaring bus engine, while a pointed gesture works across a noisy gym yet fails if your partner has their back turned. Treating every mode as an equal, valid tool lets you pick the best fit first and pivot smoothly whenever a partner misses your message.",
    guided: {
      prompt:
        "During a loud pep assembly in the gym, Mia's AAC tablet speaker cannot be heard over the bleachers, and she wants to ask her friend seated next to her to save her seat while she gets water. Which mode switch fits the moment best?",
      choices: [
        "Show large text on her AAC screen or use a clear gesture in her friend's line of sight",
        "Keep tapping the drowned-out AAC speaker at the same volume while facing forward toward the gym scoreboard",
        "Skip getting a drink of water altogether because her tablet speaker cannot carry over the cheering bleachers",
      ],
      correct: 0,
      hint: "When room noise blocks audio, switch to a visual mode right where your partner can see it.",
    },
    practice: {
      prompt:
        "On an outdoor field trip in bright sunlight, Sam's tablet battery drops to zero right when he needs to tell a chaperone he dropped his permission slip by the fountain. Which backup mode keeps his message clear?",
      choices: [
        "Sit quietly on the park bench until the field trip wraps up and everyone boards the afternoon bus back to school",
        "Use a pocket paper board, point toward the fountain, or share a written note or vocal cue",
        "Keep tapping the uncharged tablet power button over and over hoping the bright sunlight wakes the screen up",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each real middle-school setting to the communication-mode choice that fits the environment best.",
      pairs: [
        ["Silent testing hallway where audio would distract classes", "Visual text screen, card, or sign bin"],
        ["Partner sitting across a small table with back turned to you", "Auditory AAC alert or vocal call first bin"],
        ["Outdoor rain shower where electronics stay zipped in a bag", "Laminated paper board or gesture/sign bin"],
        ["Roaring cafeteria where spoken audio gets lost", "Visual text screen, card, or sign bin"],
      ],
    },
    check: {
      prompt:
        "In art class, Noah gestures toward the sink and vocalizes to ask his tablemate for a clean water cup, but his tablemate thinks Noah is pointing at the drying rack. What is Noah's strongest next move?",
      choices: [
        "Repeat the exact same broad wave toward the back art wall and hope his tablemate guesses differently on the third try",
        "Assume his tablemate refuses to help and keep rinsing his watercolor brushes in murky paint water all period",
        "Switch modes: tap 'Clean water cup please' on AAC or hold up the empty cup while pointing",
      ],
      correct: 2,
    },
    reteach:
      "Think of communication modes like tools on a multi-tool: none is 'better' than another, and each shines in different conditions. Ask two quick questions about the moment: (1) Can my partner hear clearly, or is it noisy/quiet-only? (2) Can my partner see me right now? If your first mode hits a snag—glare, noise, low battery, or a misread gesture—pivoting immediately to a second mode (text, paper card, AAC speech, sign, or voice) gets your meaning across without missing a beat.",
    transfer: {
      setting: "at a crowded museum gift shop",
      prompt:
        "Inside a bustling museum shop, your cousin is two aisles away looking for you while background music plays loudly. Your phone/AAC text screen is too far to read from across the room. Which multimodal sequence solves the distance problem?",
      choices: [
        "Wave or send a text ping to catch your cousin's eye, then share up close with AAC, sign, or voice",
        "Hold a small printed card down near your waist and wait passively for your cousin to spot it across three display aisles",
        "Whisper softly toward the carpet from behind a tall postcard rack hoping your cousin happens to hear over the speakers",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which student demonstrates flexible, confident multimodal communication during a sixth-grade science lab?",
      choices: [
        "Sticks rigidly to a single output mode all period and stops sharing observations whenever lab noise or glare interferes",
        "Picks a mode fitting the lab, spots when a partner misses it, and shifts smoothly to text, gesture, AAC, or voice",
        "Leaves every lab decision to partners so they never have to test a backup mode",
      ],
      correct: 1,
      rubric: {
        what: "selecting a communication mode suited to the partner and environment and switching modes smoothly when a message is missed",
        notYet:
          "Sticks with an ineffective mode after a partner misses the message or withdraws from the interaction when conditions change.",
        partly:
          "Names two available communication modes, needing a cue to match a mode to a noisy, quiet, or low-battery scenario.",
        yes: "Flexibly matches AAC, text, gesture/sign, paper backup, or voice to the moment and repairs communication breakdowns by switching modes smoothly.",
      },
    },
  },

  "aivo.speech.6.warmup-before-performing": {
    materials:
      "pre-performance comfort checklist cards, gentle vocal warm-up guides (easy hums, lip trills, breath resets), and presentation-setup cards (mic, AAC volume check, slides)",
    stimulus:
      "Pre-Performance Comfort Menu (Choose What Fits Your Role)\n• Gentle Vocal Prep (if using voice): Sip room-temperature water, relax shoulders, try 3–4 soft easy hums or light pitch glides in a comfortable range.\n• Tech & Multimodal Prep: Check microphone distance, AAC speaker volume, caption visibility, or slide clicker before stepping up.\n• Comfort Boundary: Stop any exercise that feels tight, scratchy, or painful—never force extreme high/low notes or harsh throat clearing.",
    teach:
      "Before presenting a slideshow, acting in a middle-school skit, or singing with chorus, a calm two-minute preparation helps both your body and your setup feel ready. If you plan to use your voice, gentle warm-ups—like relaxed breathing, a sip of water, easy low-effort hums, or light slides within a comfortable pitch range—wake up vocal coordination without pushing. If you are presenting via AAC, sign, captions, or a partner mic, checking device volume, battery, visual notes, and calm breathing serves the exact same preparation purpose.",
    guided: {
      prompt:
        "Ten minutes before sixth-grade drama showcase, Hannah notices her throat feels stiff from sitting quietly in math class. Which preparation choice gently gets her ready for her spoken lines?",
      choices: [
        "Belt her loudest dramatic monologue at maximum volume in the brick hallway right away without drinking any water",
        "Clear her throat forcefully five times in a row and gulp an ice-cold carbonated soda right before walking onstage",
        "Sip water, take two relaxed breaths, and try soft easy hums and comfortable glides",
      ],
      correct: 2,
      hint: "Look for low-effort hydration, relaxed breathing, and gentle humming rather than loud shouting or harsh throat clearing.",
    },
    practice: {
      prompt:
        "Before presenting a science-fair poster using his AAC tablet and a few spoken transition words, Carlos wants a balanced pre-presentation check. Which routine prepares both his comfort and his setup?",
      choices: [
        "Take relaxed breaths, sip water, try easy hums if speaking, and check AAC volume and poster order",
        "Skip checking tablet battery and shout across the noisy gym to wake up his voice",
        "Practice holding his breath tightly for as long as possible right before the science-fair judges walk up to his table",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Drag each pre-performance action into either the Comfortable, Helpful Prep bin or the Straining or Unhelpful Habit bin.",
      pairs: [
        ["Soft, easy humming in a middle pitch range", "Comfortable, Helpful Prep bin"],
        ["Belting full-volume high notes cold before warming up", "Straining or Unhelpful Habit bin"],
        ["Testing mic placement or AAC output level before starting", "Comfortable, Helpful Prep bin"],
        ["Repeated harsh throat clearing to fight dryness", "Straining or Unhelpful Habit bin"],
      ],
    },
    check: {
      prompt:
        "During chorus warm-ups, an extreme high pitch glide makes Mateo's throat feel tight and uncomfortable. What is the healthiest decision for Mateo to make right then?",
      choices: [
        "Push harder into the next extreme high note hoping the tight throat sensation stretches out through extra volume",
        "Drop back to a comfortable pitch or gentle hum, sip water, and alert the director if strain stays",
        "Press both hands tightly against his neck while continuing to force loud upper-register notes through the rehearsal",
      ],
      correct: 1,
    },
    reteach:
      "Compare vocal and presentation prep to warming up before a jog: nobody starts a track workout with an all-out sprint on cold muscles. A healthy pre-performance routine stays easy and completely under your control. Start with comfort basics—a sip of water and unclenched shoulders—then add either gentle humming and light pitch slides (if speaking/singing) or a smooth audio/AAC/visual check (for any presentation mode). If any warm-up ever feels scratchy or strained, dial it back immediately or switch to a non-vocal option.",
    transfer: {
      setting: "backstage at a community poetry night",
      prompt:
        "Backstage at a neighborhood library open-mic, you have five calm minutes before sharing a poem via voice or AAC readout. Which preparation routine sets you up smoothly?",
      choices: [
        "Walk straight up to the podium cold and slap the microphone grille loudly to test whether the speakers are switched on",
        "Rehearse shouting the loudest climax stanza against the brick hallway wall until your throat feels scratchy and warm",
        "Sip water, breathe calmly, do soft hums or check AAC volume and script order, and confirm mic height",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which plan best reflects safe, student-centered preparation before a sixth-grade presentation or performance?",
      choices: [
        "Pick low-effort prep matching your mode—water, relaxed breath, easy hums, or device checks—and stop any strain",
        "Force loud pitch sirens from lowest to highest notes despite throat tightness because every performer must run identical drills",
        "Skip checking voice comfort, notes, or AAC battery so the talk stays improvised",
      ],
      correct: 0,
      rubric: {
        what: "choosing a comfortable, strain-free vocal or multimodal preparation routine before presenting or performing",
        notYet:
          "Selects straining vocal habits such as belting cold or harsh throat clearing, or skips basic comfort and setup checks.",
        partly:
          "Identifies one gentle warm-up or setup check, needing a cue to respect comfort limits or include multimodal alternatives.",
        yes: "Selects an appropriate, strain-free preparation routine—gentle breath/hums or AAC/mic/visual checks—and adjusts immediately if anything feels effortful.",
      },
    },
  },

  "ccss.ela.6.sl.1": {
    materials:
      "Grade 6 seminar discussion cards, claim-and-reasoning anchor frames ('I agree with your point about..., and...', 'Your reason makes me wonder if...'), and AAC/written response strips",
    stimulus:
      "Grade 6 Civic Seminar Excerpt — Lunchtime Quiet-Study Lounge\n• Issue: Should the school convert one spare media room into a quiet-study lounge during lunch?\n• Ava's Claim & Reason: 'Yes, because sixth graders who finish homework during lunch have fewer conflicts with after-school sports and family chores.'\n• Ben's Question: 'What if the room fills up on the first day—who decides who gets a seat?'",
    teach:
      "In a sixth-grade seminar, strong discussion is not a row of disconnected speeches—it is collaborative thinking where classmates test and expand one another's reasoning. Whether you join via voice, AAC, sign, or shared written notes, a complete collaborative move links two parts: your own clear claim about the issue and a direct engagement with a partner's reason. You might extend a peer's logic with a new consequence, or respectfully test a gap in their plan so the whole group arrives at a sharper conclusion.",
    guided: {
      prompt:
        "Looking at the quiet-study lounge seminar excerpt, Ava argued that a lunchtime lounge helps busy students finish homework, and Ben asked how seating limits would work. Which contribution best builds on both peers' reasoning?",
      choices: [
        "'Lunchtime pizza lines are way too slow on Thursdays anyway, so student council should redesign the cafeteria menu first.'",
        "'Ava's homework point matters, and to solve Ben's seating limit we could rotate a weekly sign-up pass.'",
        "'I agree completely with Ava's schedule claim, so our seminar should stop bringing up complicated seating questions right now.'",
      ],
      correct: 1,
      hint: "Look for the response that honors Ava's reasoning AND uses Ben's question to strengthen the proposal.",
    },
    practice: {
      prompt:
        "During a reading discussion on a novel about a coastal town, Jamal claims the main character hid the map to protect her brother. Which partner response constructively tests Jamal's reasoning?",
      choices: [
        "'That claim makes no sense, and it sounds like you skipped chapter four.'",
        "'Printed trail maps are really helpful whenever hikers walk along steep forest paths near the coast during foggy mornings.'",
        "'Wait—she told her brother the map vanished in chapter four, so could she have been hiding it from the mayor?'",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each seminar comment into the discussion move bin that describes what it does.",
      pairs: [
        ["'Adding to Ava's schedule point, quiet space also helps students who get overwhelmed in loud cafeterias.'", "Extends a peer's reasoning bin"],
        ["'If we follow that plan, how would we cover adult supervision during both lunch periods?'", "Tests a peer's reasoning bin"],
        ["'I also like quiet rooms because I like reading comics.'", "Repeats without adding new reasoning bin"],
        ["'Your point about homework fits our survey, though Ben's capacity limit still needs a rule.'", "Tests a peer's reasoning bin"],
      ],
    },
    check: {
      prompt:
        "In a paired science discussion, your partner claims plastic mulch is always better than wood chips because it blocks weeds completely. Which response builds on their reasoning while testing a trade-off?",
      choices: [
        "'Fair point on blocking weeds, yet plastic tears into litter—how does that weigh against wood chips enriching soil?'",
        "'Wood chips are brown while plastic is shiny black, so I prefer wood chips.'",
        "'Let's simply agree with plastic mulch right away so our science pair finishes our worksheet before the other tables do.'",
      ],
      correct: 0,
    },
    reteach:
      "Picture a class discussion like constructing a bridge from both riverbanks at once. If you only state your own opinion without naming what a partner just said, the two halves never meet in the middle. Use a two-step connector—spoken, signed, typed, or selected on AAC: first name the specific piece of your partner's reasoning ('Your point about...'), then either add a new layer ('...also connects to...') or test an edge case ('...makes me ask what happens when...').",
    transfer: {
      setting: "at a student council committee meeting",
      prompt:
        "In a student council planning talk, a seventh grader suggests hosting a Friday game night to raise funds for library robotics kits. Which contribution develops that point using collaborative reasoning?",
      choices: [
        "'Library robotics kits are super interesting, and I also hope our middle school adds an intramural soccer bracket next spring.'",
        "'Building on your idea, adding board games and low-cost snacks lets non-gamers join the fundraiser too.'",
        "'We already ran a bake sale last fall, so a Friday game night seems pointless.'",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A sixth-grade social-studies group debates whether ancient trade routes helped small villages more than they hurt them. A peer argues trade brought iron tools that improved farming. Which follow-up best develops the class point?",
      choices: [
        "'Iron plows were very heavy to haul, and ancient caravan merchants traveled across huge deserts for many months at a time.'",
        "'I agree with everything you said on iron tools—nothing else left to consider.'",
        "'Iron tools boosted harvests as you noted, yet trade also brought taxes and disease—so villages felt mixed impacts.'",
      ],
      correct: 2,
      rubric: {
        what: "making a clear claim on a Grade 6 topic and explicitly building on or testing another participant's reasoning",
        notYet:
          "Offers an unrelated comment or simple agreement without referencing or engaging another participant's reasoning.",
        partly:
          "Mentions a classmate's topic, needing a cue to clearly extend or respectfully test the logic behind their point.",
        yes: "Articulates a clear point and directly builds on, qualifies, or probes a peer's reasoning to advance the group's understanding.",
      },
    },
  },

  "ccss.ela.6.sl.1a": {
    materials:
      "annotated source excerpts, sticky-note evidence tags, probing-question starters ('Page 2 notes..., so how does that affect...?'), and AAC/written note cards",
    stimulus:
      "Prepared Reading Excerpt — Urban Pollinator Strips\n• Fact 1 (City Parks Report, p. 4): Native wildflowers along 3 miles of sidewalk strips boosted native bee sightings by 42% over two summers.\n• Fact 2 (City Parks Report, p. 5): Native perennials needed mowing only twice per year, cutting maintenance costs compared with turf grass.\n• Peer Claim in Discussion: 'Planting native flowers along school sidewalks will double groundskeeping costs and barely help local bees.'",
    teach:
      "Coming prepared to a sixth-grade discussion means more than just finishing the reading—it means pulling out specific source details ahead of time so you can probe and reflect on ideas with facts rather than guesses. When a classmate offers a claim that clashes with the text, pointing directly to a page, number, or quote lets you ask a calm, evidence-backed question that helps the whole group rethink the point. You can share that evidence aloud, via AAC, by holding up a highlighted note card, or by pointing to a shared screen excerpt.",
    guided: {
      prompt:
        "In the pollinator-strip discussion above, a peer claims native flowers will double groundskeeping costs and barely help bees. Which prepared contribution uses the source facts to probe that claim effectively?",
      choices: [
        "'Pages 4–5 show bees rose 42% and mowing dropped to twice yearly—how does that shift our cost estimate?'",
        "'I read every page of the City Parks Report last night and really appreciated the bright photographs of goldenrod flowers.'",
        "'Your estimate about sidewalk costs seems completely off because native wildflower beds are obviously much nicer than turf grass.'",
      ],
      correct: 0,
      hint: "Pick the contribution that cites specific details from the prepared report and turns them into a constructive group question.",
    },
    practice: {
      prompt:
        "Before a literature seminar on a historical-fiction story, you highlight a diary entry where the narrator secretly mails half her bakery wages home. During talk, a peer says the narrator only cares about buying a bicycle. Which probing move uses your prepared evidence best?",
      choices: [
        "Keep your highlighted diary page closed in your notebook because you do not want to seem impolite by questioning a peer's idea",
        "Cite the chapter-six diary note on mailing wages home and ask what it shows about her priorities",
        "Insist loudly to the whole circle that anyone who focuses on the bicycle scene clearly skipped reading the middle chapters",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each discussion remark into either the Uses Prepared Evidence to Probe bin or the Opinion Without Source Reference bin.",
      pairs: [
        ["'Table 2 shows rainfall fell 18% in July—does that explain the dry well?'", "Uses Prepared Evidence to Probe bin"],
        ["'I just feel like summer weather is always weird around here.'", "Opinion Without Source Reference bin"],
        ["'On page 12, the mayor warned about bridge weight limits; how does that fit your truck plan?'", "Uses Prepared Evidence to Probe bin"],
        ["'Bridges look strong enough to hold almost anything we drive across.'", "Opinion Without Source Reference bin"],
      ],
    },
    check: {
      prompt:
        "Preparing for a sixth-grade science talk on school recycling contamination, which note-card setup makes it easiest to contribute evidence during the conversation?",
      choices: [
        "Copying three full pages of the district waste report word for word in tiny pencil script with zero bold headings or page tags",
        "Writing only 'Recycling helps our planet' across the top of an index card with no specific figures, quotes, or source pages listed",
        "Jotting two brief source facts with page numbers plus one probing question linking each to our topic",
      ],
      correct: 2,
    },
    reteach:
      "Use the 'Tag It, Ask It' habit whenever you prepare for a discussion. Before class starts, tag just two concrete details in the reading—a number, a direct line from a character, or a documented outcome—along with where to find them. Then jot one neutral question underneath: 'Given [fact], how should our group rethink [idea]?' Bringing two tagged facts lets you contribute thoughtfully via speech, AAC, sign, or shared notes without having to memorize the whole article.",
    transfer: {
      setting: "at a neighborhood youth parks forum",
      prompt:
        "Before a community parks meeting about replacing gravel paths with paved trails, you read a town accessibility memo noting wheelchair users could not cross loose gravel after rain. A speaker claims gravel works fine for everyone. How do you probe with prepared evidence?",
      choices: [
        "Cite the accessibility memo on wet gravel blocking wheelchairs and ask how the plan guarantees access",
        "Whisper quietly to the neighbor seated beside you that gravel feels dusty without ever sharing the town memo with the room",
        "Stand up and read all twelve pages of the town maintenance budget from page one until the meeting moderator asks you to pause",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A sixth-grade group reads an article stating ancient Roman concrete hardened underwater because volcanic ash reacted with seawater. A teammate claims ancient buildings survived purely because Roman builders stacked thicker stone blocks. Which response demonstrates strong prepared probing?",
      choices: [
        "Agree quickly with your teammate's stone-block point so the group wraps up ahead of schedule and keep your annotated article shut",
        "Cite the volcanic-ash reaction with seawater and ask how chemical bonding compares with block thickness",
        "Tell your teammate their thick-stone explanation sounds silly without pointing to a single fact or paragraph from the article",
      ],
      correct: 1,
      rubric: {
        what: "coming prepared with tagged source evidence and using specific text details to ask probing questions that help a group reflect",
        notYet:
          "Offers personal impressions or contradictions without citing any specific detail from the prepared reading or source material.",
        partly:
          "Mentions a fact from the prepared text, needing a cue to connect it to a classmate's point through a reflective question.",
        yes: "Draws accurately on prepared source details with clear references and poses focused questions that help the group re-examine an idea.",
      },
    },
  },

  "ccss.ela.6.sl.1b": {
    materials:
      "collegial discussion agreement cards, accessible group-role cards (evidence-checker, visual recorder, turn-keeper, AAC/slide presenter), and a milestone check-in board",
    stimulus:
      "Grade 6 Project Group Charter — Solar Oven Design Talk\n• Discussion Norms: One speaker/communicator at a time; wait for AAC/typing finishes; critique ideas, never people.\n• Deliverable Goal: Agree on 3 testable oven materials and a sketch by end of period.\n• Accessible Roles: Facilitator (tracks turns), Recorder (logs choices on board), Source-Checker (verifies thermal facts), Check-In Lead (checks progress halfway).",
    teach:
      "Collegial middle-school group work succeeds when everyone knows three things before diving in: how the group will treat each other's turns, what exact result the group aims to produce, and who handles which accessible role. Accessible roles honor every learner's strengths—whether someone participates by speaking, typing shared notes, running an AAC display, pulling source citations, or monitoring a visual progress board. Naming a concrete halfway check-in keeps the team moving steadily toward its shared deadline without panic or leaving anyone behind.",
    guided: {
      prompt:
        "Look at the Solar Oven Group Charter above. Before debating foil versus black paper, which opening move best launches the collegial discussion?",
      choices: [
        "Let the loudest volunteer draw the sketch, record the notes, and deliver the final talk while three peers watch quietly",
        "Jump into debating foil versus cardboard right away and figure out the final deliverable five minutes before dismissal",
        "Confirm the end-of-period goal, pick fair accessible roles, and set a halfway check-in",
      ],
      correct: 2,
      hint: "Strong group launches lock in the target outcome, fair accessible roles, and a midpoint check before jumping into details.",
    },
    practice: {
      prompt:
        "In a four-person sixth-grade history group, one teammate uses an AAC tablet to compose contributions and another prefers typing shared notes rather than drawing posters. How should the group assign roles collegially?",
      choices: [
        "Match roles to each person's strengths—such as AAC presenter and digital recorder—and pause for turns",
        "Assign the AAC teammate only quiet binder clean-up chores so nobody needs to wait during fast-paced group brainstorming turns",
        "Skip assigning individual roles altogether so all four teammates try sketching on the exact same poster sheet at the exact same moment",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each group-planning item into the charter category bin where it belongs.",
      pairs: [
        ["'Pause after a question so AAC and thoughtful replies get full turns.'", "Discussion norm bin"],
        ["'Produce a labeled 3-step watershed diagram by Thursday.'", "Specific goal & deadline bin"],
        ["'Maya tracks source facts; Andre updates the shared visual checklist.'", "Accessible role definition bin"],
        ["'Review our checklist halfway through class to see what remains.'", "Progress check-in bin"],
      ],
    },
    check: {
      prompt:
        "Halfway through a sixth-grade lab-planning talk, the group has spent twelve minutes picking poster border colors and still has not chosen its test variables. Which check-in statement applies the group's charter respectfully?",
      choices: [
        "Cross out your teammates' border sketches silently and write down your own test variables without mentioning it to anyone",
        "'Charter check-in: our goal is picking two variables today—can we pause colors and choose them now?'",
        "Keep debating border patterns until dismissal rings and plan to ask the science teacher for an extra class period tomorrow",
      ],
      correct: 1,
    },
    reteach:
      "A smooth group talk rests on four simple legs—Norms, Goal, Roles, and Check-In. Norms protect fair turns across voice, AAC, sign, and written input. The Goal names the exact finish line ('three evidence cards ready by Friday'). Roles divide the workload so every teammate has a meaningful, accessible job instead of sitting sidelined. Finally, one planned Check-In halfway through gives everyone a calm moment to see what is done and what still needs attention.",
    transfer: {
      setting: "planning a middle-school robotics scrimmage",
      prompt:
        "Four sixth graders have two after-school sessions to prepare a robot inspection checklist and pit-table sign. Which opening plan sets up fair teamwork and on-time completion?",
      choices: [
        "Split immediately into two pairs who work in separate hallways and never compare notes until scrimmage morning",
        "Spend the entire first afternoon test-driving the chassis around the gym while leaving the checklist and pit sign unplanned",
        "Set norms, assign who drafts the checklist, verifies rules, and builds the sign, and schedule a Day 1 check-in",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which description best shows a sixth-grade team following collegial rules, setting a clear goal, and using accessible roles with a check-in?",
      choices: [
        "Sets a shared goal and deadline, assigns accessible roles honoring every mode, follows norms, and runs a midpoint check-in",
        "Elects one captain to decide everything while teammates only sign the poster",
        "Chats informally about the topic for the entire class block without dividing tasks or checking whether they met every rubric item",
      ],
      correct: 0,
      rubric: {
        what: "following collegial discussion norms, setting a specific group goal and deadline, assigning accessible roles, and planning a progress check-in",
        notYet:
          "Jumps into talking without defining the group's target outcome, fair roles, or an inclusive check-in plan.",
        partly:
          "Names a group goal or one discussion norm, needing a cue to define accessible roles or include a midpoint check-in.",
        yes: "Establishes clear collegial norms, sets a concrete goal and check-in point, and defines accessible roles so every member contributes.",
      },
    },
  },

  "ccss.ela.6.sl.1c": {
    materials:
      "specific-question starter cards ('Which part of...?', 'What detail explains...?'), elaboration graphic organizer (Direct Answer + Specific Detail + Link to Topic), and AAC/text strips",
    stimulus:
      "Grade 6 Science Discussion Snippet — School Rooftop Weather Station\n• Nia: 'Our anemometer showed wind speeds peaked near the south stairwell right after lunch.'\n• Peer Follow-Up Question Needed: Ask about one specific piece of Nia's finding (not a broad 'tell me everything').\n• Elaboration Goal: Answer a peer's specific question with concrete detail that moves the whole group's weather inquiry forward.",
    teach:
      "Good middle-school discussions run on sharp questions and detailed answers—not vague 'huh?' prompts or bare one-word replies. Asking a specific question zooms in on one clear piece of a peer's idea, such as a measurement, a cause, or a step in a story. Answering with elaboration means giving your direct answer plus at least one concrete detail, example, or reason that helps the whole group understand the topic more deeply, whether you communicate via speech, AAC, sign, or shared written notes.",
    guided: {
      prompt:
        "Based on Nia's weather-station observation above, which follow-up question zeroes in on a specific part of her finding to invite useful detail?",
      choices: [
        "'Do you personally enjoy windy autumn afternoons or bright sunny spring mornings better when we go outside?'",
        "'Why did wind peak by the south stairwell—did the walls funnel air compared with the open field?'",
        "'Could you repeat your whole rooftop weather report again from sentence one?'",
      ],
      correct: 1,
      hint: "Target one concrete element of Nia's observation—such as why wind peaked near the south stairwell—rather than asking something generic.",
    },
    practice: {
      prompt:
        "In a social-studies talk on ancient canal irrigation, a classmate asks you: 'How did farmers keep silt from clogging those narrow ditches?' Which answer provides useful elaboration that adds to the discussion?",
      choices: [
        "'They fixed the problem whenever ditches stopped flowing, though I do not have any extra details about it.'",
        "'Ancient irrigation canals were built thousands of years ago and villagers worked long hours outdoors in very hot weather.'",
        "'Seasonal work crews scooped mud from the ditches and spread that rich silt onto nearby fields as fertilizer.'",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Drag each discussion turn into the bin that matches its contribution quality.",
      pairs: [
        ["'Which battery voltage powered the motor during Trial 3?'", "Specific probing question bin"],
        ["'Trial 3 used 9 volts, which lifted 400 grams—double what the 4.5-volt pack lifted.'", "Elaborated on-topic answer bin"],
        ["'Stuff happened in the lab.'", "Too vague to advance topic bin"],
        ["'Can you explain why you insulated the lid with cork instead of cardboard?'", "Specific probing question bin"],
      ],
    },
    check: {
      prompt:
        "During a literature circle, a peer asks why the main character hesitated before signing the neighborhood petition. Which response answers specifically and adds depth to the group's talk?",
      choices: [
        "'On page 94 she worried her uncle's store would lose delivery parking, weighing family income against the bike lane.'",
        "'Because she felt pretty nervous and unsure about lots of complicated things happening around town in that chapter.'",
        "'I accidentally left my reading bookmark at home this morning, so I cannot remember which chapter the petition appeared in.'",
      ],
      correct: 0,
    },
    reteach:
      "Use the 'Zoom In -> Add Two' pattern for middle-school Q&A. When asking a question, zoom in on one exact piece of a classmate's point—a cause, number, character choice, or step ('Why did the temperature drop right after...?'). When answering a question—aloud, via AAC, sign, or typing—give your direct answer and add one concrete piece of supporting detail plus how it connects to the group's topic. That simple expansion turns a dead-end exchange into real inquiry.",
    transfer: {
      setting: "during a museum curator Q&A",
      prompt:
        "At a science-museum exhibit on deep-sea vents, the educator mentions tube worms survive without sunlight. Which follow-up question draws out useful detail relevant to the exhibit?",
      choices: [
        "'What exact shade of yellow paint did the museum use on the model submarine hanging above the lobby ticket counter?'",
        "'Without sunlight for photosynthesis, what chemical energy source do tube-worm bacteria use instead?'",
        "'Do most museum visitors think deep-sea creatures look interesting in tanks?'",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "During a sixth-grade math talk on comparing unit prices, a peer asks: 'Why did you divide by 16 ounces instead of 2 boxes?' Which reply shows clear elaboration that helps the whole class?",
      choices: [
        "'Because 16 was the largest bold number printed on the front of the cereal carton when I glanced at the label.'",
        "'Unit-price comparisons are the third lesson inside chapter five of our sixth-grade ratio and rate math workbook.'",
        "'Two 8-ounce boxes total 16 ounces, so dividing by 16 gives cost per ounce to compare fairly with the 12-ounce bag.'",
      ],
      correct: 2,
      rubric: {
        what: "asking targeted questions about a specific part of a point and answering with concrete, on-topic elaboration",
        notYet:
          "Asks overly broad or off-topic questions, or gives bare one-word answers without adding supporting detail.",
        partly:
          "Asks a relevant question or gives an accurate short answer, needing a cue to add concrete detail that advances the group's topic.",
        yes: "Poses focused questions targeting specific details and delivers elaborated, relevant answers that enrich the shared discussion.",
      },
    },
  },

  "ccss.ela.6.sl.1d": {
    materials:
      "two-column perspective comparison maps, fair-paraphrase starter strips ('From one perspective..., while another view emphasizes...'), and AAC/written summary cards",
    stimulus:
      "Grade 6 Seminar Notes — School Calendar Debate\n• Perspective A (Balanced Year-Round Calendar): Shorter, frequent breaks reduce summer forgetting and give students regular recharge weeks throughout the year.\n• Perspective B (Traditional Summer Calendar): One long summer break aligns with family travel, youth camps, and teens' seasonal schedules, and avoids running older school buildings during peak July heat.",
    teach:
      "Wrapping up a multi-perspective discussion takes intellectual fairness: you need to restate viewpoints you disagree with just as accurately as the ones you favor. Fair paraphrasing means putting each speaker's core reason into your own clear words without twisting, mocking, or exaggerating it, and then naming the exact point where the two views diverge. Whether you share your recap aloud, via AAC, in sign, or on a shared graphic organizer, a fair restatement proves you truly understood everyone in the room.",
    guided: {
      prompt:
        "Using the School Calendar Seminar Notes above, which summary fairly restates both viewpoints in fresh words and pinpoints where they differ?",
      choices: [
        "'Year-round supporters value steady pacing with frequent breaks, while traditional supporters value summer camp plans and cooler school months—a split over rhythm versus seasonal flexibility.'",
        "'Year-round calendar supporters clearly care most about serious academic learning, while traditional-calendar fans simply want an excuse to skip school for two entire summer months.'",
        "'Everyone in our sixth-grade seminar essentially agreed that July buildings get warm and that students enjoy having vacation weeks off from classes.'",
      ],
      correct: 0,
      hint: "Choose the recap that treats both sides respectfully, uses fresh phrasing, and clearly states the trade-off separating them.",
    },
    practice: {
      prompt:
        "After a literature talk, Group A believes the town council should rebuild the flooded pier in steel, while Group B wants to convert the shoreline into a natural marsh park. Which paraphrase represents Group B fairly without taking sides?",
      choices: [
        "'Group B dislikes local fishing piers and wants to bulldoze every historic structure the coastal town ever built.'",
        "'Group B prefers turning the damaged shoreline into a marsh park so wetlands can absorb future storm surges.'",
        "'Group B talked several extra minutes right after Group A finished their steel plan.'",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each discussion recap line into either the Fair, Accurate Paraphrase bin or the Biased or Distorted Summary bin.",
      pairs: [
        ["'One group focused on lowering cooling costs, while the other prioritized steady year-round review.'", "Fair, Accurate Paraphrase bin"],
        ["'The other side obviously ignores students' families just to be stubborn.'", "Biased or Distorted Summary bin"],
        ["'Both sides want students rested, yet they disagree on whether short frequent breaks or one long summer works better.'", "Fair, Accurate Paraphrase bin"],
        ["'People who like traditional calendars refuse to think about learning.'", "Biased or Distorted Summary bin"],
      ],
    },
    check: {
      prompt:
        "In a science debate over replacing paper towels in restrooms with electric hand dryers, Priya agrees with electric dryers, yet her job is to paraphrase the paper-towel viewpoint first. Which move shows genuine perspective-taking?",
      choices: [
        "Skip paraphrasing the paper-towel team completely and spend her assigned recap turn listing three fresh arguments for electric hand dryers",
        "Summarize the paper-towel team's position as 'They just want to chop down entire forests and fill trash cans for no sensible reason'",
        "Restate their concern—loud dryer noise for sensory-sensitive peers and damp hands—and check if she got it right",
      ],
      correct: 2,
    },
    reteach:
      "A great check for a fair paraphrase is the 'Nod Test': if the person who holds that view heard or read your summary, would they nod and say, 'Yes, that is what I meant'? To pass the Nod Test across two viewpoints, use three quick parts: (1) State Viewpoint A's main reason in neutral words, (2) State Viewpoint B's main reason in neutral words, and (3) Name the exact priority or trade-off where the two perspectives split.",
    transfer: {
      setting: "mediating a club budget vote",
      prompt:
        "In an art-and-photography club vote, half the members want to spend the club budget on a new digital camera lens, while the other half want extra canvases and acrylic paints for everyone. Which recap helps the club see both perspectives clearly before voting?",
      choices: [
        "'Half want one durable lens to upgrade photo projects, while half want shared paints and canvases for everyone now—durable gear versus everyday supplies.'",
        "'The photography members are acting selfishly by asking for an expensive camera lens whenever the painting tables obviously need fresh acrylic tubes.'",
        "'Let's simply flip a quarter at the front table without reviewing either group's budget reasons so the meeting wraps up without tension.'",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Two sixth-grade groups discuss whether middle-schoolers should receive daily homework. Group 1 cites skill reinforcement for math concepts; Group 2 cites evening family time, sports, and sleep. Which closing reflection best demonstrates fair multi-perspective paraphrasing?",
      choices: [
        "'Group 1 is obsessed with extra math drill worksheets every afternoon, whereas Group 2 just wants extra television and video-game hours after dinner.'",
        "'Group 1 stresses brief daily practice to reinforce skills, while Group 2 stresses evening sleep, sports, and family time—differing on whether practice belongs at home or in class.'",
        "'Both sixth-grade groups raised reasonable points during our seminar, so there is not actually any meaningful difference separating their two recommendations.'",
      ],
      correct: 1,
      rubric: {
        what: "paraphrasing multiple viewpoints from a discussion fairly in one's own words and explaining where they differ",
        notYet:
          "Repeats only one perspective, uses caricaturing or mocking language, or misses where the two views diverge.",
        partly:
          "Summarizes one perspective accurately in fresh words, needing a cue to represent the second perspective neutrally and name the point of difference.",
        yes: "Fairly and accurately paraphrases two distinct viewpoints in fresh, neutral language and clearly identifies the specific priority or issue dividing them.",
      },
    },
  },

  "ccss.ela.6.sl.2": {
    materials:
      "multimodal watershed briefing sheet (stream-clarity table, riparian root diagram, captioned ranger interview transcript) and media-contribution organizer cards",
    stimulus:
      "Multimodal Briefing — Cedar Creek Watershed Restoration\n• Quantitative Table: Average stream clarity depth — Before planting (2023): 14 cm | One year after planting (2024): 29 cm | Two years after planting (2025): 46 cm.\n• Labeled Diagram: Deep willow and sedge roots weaving through creek banks, trapping loose mud before rain runoff enters the water.\n• Captioned Audio Account (Park Ranger Alvarez): 'After two summers of student plantings, we started spotting juvenile trout returning to the shaded bends.'",
    teach:
      "Middle-school topics rarely arrive in just one format—you meet charts, diagrams, photographs, and spoken or captioned accounts all exploring the same issue. Each medium contributes something distinct: a data table proves measurable change over time, a labeled diagram shows physical mechanics you cannot see from the surface, and a spoken or captioned witness account shares lived impact or real-world context. Interpreting each format and explaining what unique piece it adds turns separate clues into a complete picture.",
    guided: {
      prompt:
        "Review the Cedar Creek Watershed Briefing above. What distinct understanding does the labeled root diagram add that the clarity-depth numbers table alone does NOT show?",
      choices: [
        "The exact centimeter clarity readings along Cedar Creek in 2023–2025",
        "Park Ranger Alvarez's personal sighting of juvenile trout returning to the cool shaded stream bends",
        "HOW restoration worked—willow and sedge roots trapping loose bank soil before runoff enters",
      ],
      correct: 2,
      hint: "Compare what the table shows (numbers over time) against what the visual diagram explains (the physical process underground).",
    },
    practice: {
      prompt:
        "In the Cedar Creek briefing, how does Ranger Alvarez's captioned audio account expand your understanding beyond the clarity table and root diagram?",
      choices: [
        "It adds a real-world ecological outcome—juvenile trout returning to cleaner, shaded water",
        "It simply recites the exact 2023–2025 clarity centimeter chart aloud without contributing any new field details",
        "It contradicts the labeled diagram by stating that park volunteers cleared all trees away from the creek banks",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each media format from a sixth-grade news report on solar microgrids to the kind of information it contributes most clearly.",
      pairs: [
        ["Bar graph comparing monthly kilowatt savings across four schools", "Quantitative trend & comparison bin"],
        ["Cross-section diagram showing panels wired to a rooftop battery", "Visual process & structure bin"],
        ["Captioned interview with a school custodian about outage backup", "Human experience & real-world impact bin"],
        ["Data table listing battery backup hours during three storms", "Quantitative trend & comparison bin"],
      ],
    },
    check: {
      prompt:
        "During a geography lesson on bridge engineering, you examine a historical photograph of a wooden covered bridge alongside a short audio clip from an engineer explaining truss triangles. Why are both media valuable together?",
      choices: [
        "Because listening to spoken audio without examining visual references is always the sole dependable way to study bridge history",
        "The photo shows real scale and setting, while the engineer explains how hidden trusses distribute weight",
        "Because historical photographs verify structural load calculations far more precisely than any engineering explanation can",
      ],
      correct: 1,
    },
    reteach:
      "When a topic arrives across multiple media, ask one sharp question for each piece: 'What would I lose if this one format disappeared?' Lose the numbers chart, and you lose proof of how much or how often something changed. Lose the visual diagram or map, and you lose spatial layout or how parts fit together. Lose the spoken or captioned account, and you lose human perspective and on-the-ground context. Naming each format's unique job shows strong multimodal comprehension.",
    transfer: {
      setting: "exploring a local history museum display",
      prompt:
        "At a city transit museum, an exhibit on 1920s streetcars pairs a route map of old neighborhoods with a captioned recording of a former conductor describing snowy morning shifts. What does combining both media clarify?",
      choices: [
        "Only which paint color the transit museum chose for the gallery display wall",
        "That spatial route maps and oral recordings deliver identical facts, so museum visitors only ever need to examine one",
        "The map shows where lines linked neighborhoods, while the conductor's account shows lived winter travel",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Studying school cafeteria food waste, a sixth grader views (1) a pie chart showing 38% of unopened milk cartons are tossed, (2) a photo of a cramped share-table corner, and (3) a captioned student interview explaining lunch lines leave little time to reach the table. Which interpretation synthesizes all three media accurately?",
      choices: [
        "The chart measures milk waste, the photo shows the cramped corner, and the interview explains line traffic blocking use",
        "All three media sources simply indicate that middle-school students dislike milk and cafeteria layout plays zero role",
        "Only the numerical pie chart counts as trustworthy evidence because photographs and interviews never illuminate school issues",
      ],
      correct: 0,
      rubric: {
        what: "interpreting information presented across quantitative, visual, and spoken/captioned media and explaining what each adds to a topic",
        notYet:
          "Summarizes only one media format or treats different formats as interchangeable without noting each format's unique contribution.",
        partly:
          "Extracts an accurate detail from two different media formats, needing a cue to explain how each adds something distinct to the topic.",
        yes: "Accurately interprets visual, quantitative, and spoken/captioned sources and clearly explains the distinct understanding each medium contributes.",
      },
    },
  },

  "ccss.ela.6.sl.3": {
    materials:
      "two-column Claim-Support Map (Supported by Reasons/Evidence vs. Unsupported / Needs Proof), student-council speech transcript, and color-coded highlighter strips",
    stimulus:
      "Transcript — Grade 6 Student Council Talk: Expand Our Bike Racks\n• Claim 1: 'Our current north-entrance rack overflows every dry morning—our club counted 34 bikes chained to fence posts across five school days last week.'\n• Claim 2: 'Adding two covered racks will make every single student switch from buses to bicycles within one month.'\n• Claim 3: 'Students arriving by bike reported fewer lock jams once our gym rack added spaced U-bars, according to the spring transit survey (82% satisfied).'\n• Claim 4: 'Everybody knows bikes are way cooler than walking, so nobody really uses the crosswalk anymore.'",
    teach:
      "When you listen to—or read captions of—a persuasive talk, not every sentence carries equal proof. Skilled sixth-grade listeners map a speaker's argument into two clean columns: claims backed by concrete reasons and verifiable evidence (counts, surveys, direct observations) versus claims that rely only on sweeping guesses or personal opinion. Separating supported points from unsupported leaps lets you decide which parts of a speech earn your agreement and which parts still need real evidence before you buy in.",
    guided: {
      prompt:
        "Examine the four claims in the bike-rack speech transcript above. Which claim is clearly backed by concrete evidence rather than an unsupported generalization?",
      choices: [
        "Claim 2: 'Adding two covered racks will make every single student switch from buses to bicycles within one month.'",
        "Claim 1: 'Our current north-entrance rack overflows every dry morning—our club counted 34 bikes chained to fence posts across five school days last week.'",
        "Claim 4: 'Everybody knows bikes are way cooler than walking, so nobody really uses the crosswalk anymore.'",
      ],
      correct: 1,
      hint: "Look for the claim backed by a real, specific count collected across five days rather than sweeping words like 'every single' or 'everybody knows'.",
    },
    practice: {
      prompt:
        "Why does Claim 4 ('Everybody knows bikes are way cooler than walking, so nobody really uses the crosswalk anymore') belong in the 'Needs Support / Unsupported' column of your two-column map?",
      choices: [
        "Because it packs in too many complex statistical percentages for sixth-grade student council listeners to check",
        "Because the speaker happened to mention the crosswalk while giving a school speech focused on bicycle racks",
        "Because it uses sweeping opinion ('everybody knows') and an unproven extreme with zero count or survey data",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Drag each spoken claim from a sixth-grade school-assembly talk into either the Backed by Evidence bin or the Unsupported Claim bin.",
      pairs: [
        ["'Our library logged 210 graphic-novel checkouts in October, up from 140 in September.'", "Backed by Evidence bin"],
        ["'Obviously nobody reads paper magazines anymore because they are totally boring.'", "Unsupported Claim bin"],
        ["'In our 60-student advisory poll, 44 students requested extended maker-space hours.'", "Backed by Evidence bin"],
        ["'Opening the maker space will magically boost every student's math grade overnight.'", "Unsupported Claim bin"],
      ],
    },
    check: {
      prompt:
        "In the bike-rack talk, Claim 3 cites an 82% satisfaction result from the spring transit survey after U-bars were added. How should a critical listener classify Claim 3 on their two-column map?",
      choices: [
        "Supported column: it links spaced U-bars to documented survey evidence (82% satisfied)",
        "Unsupported column, because whenever a speech includes one weak claim, every other claim in the speech lacks proof too",
        "Leave Claim 3 off the two-column map entirely so only the speaker's weakest exaggerations appear in your notes",
      ],
      correct: 0,
    },
    reteach:
      "Draw a vertical line down a page to make a 'Proof Check' T-chart. On the left side, write 'Backed by Reasons & Evidence'—claims that answer 'How do you know?' with a count, study, concrete example, or verified observation. On the right side, write 'Still Needs Proof'—claims propped up only by absolute words like 'always', 'never', 'everybody knows', or big predictions with no numbers attached. Notice that one speech often lands items on BOTH sides of the chart!",
    transfer: {
      setting: "watching a community-center town hall",
      prompt:
        "At a local park meeting, a speaker claims: (A) 'Installing three motion-sensor lights along the trail cut evening maintenance calls by half last year,' and (B) 'Adding a snack kiosk will definitely become the most famous landmark in the whole state.' How do you sort these two claims?",
      choices: [
        "Classify both claims as fully supported because the speaker delivered both statements with high enthusiasm and clear confidence",
        "Claim A is backed by maintenance records; Claim B is unsupported exaggeration needing proof",
        "Classify neither claim as supported because municipal maintenance logs do not qualify as factual evidence at public meetings",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Listen to or read a classmate's argument for longer passing periods: 'Forty-two sixth graders reported arriving late from the west gym wing on our Tuesday tally, and everyone knows teachers secretly want ten-minute hallways too.' Which evaluation accurately delineates the argument?",
      choices: [
        "Accept both statements together as proven because the Tuesday student tally automatically verifies what teachers secretly prefer",
        "Dismiss the entire hallway proposal because the second claim lacks support, ignoring the 42-student Tuesday tally altogether",
        "Separate them: the 42-student tally backs gym-wing tardiness, while teachers' wishes lack stated evidence",
      ],
      correct: 2,
      rubric: {
        what: "delineating a speaker's argument by separating claims backed by concrete reasons and evidence from unsupported claims",
        notYet:
          "Accepts or rejects an entire talk as one lump without distinguishing supported claims from unsupported generalizations.",
        partly:
          "Identifies one supported or one unsupported claim in a speaker's talk, needing a cue to explain what evidence is present or missing.",
        yes: "Accurately maps a speaker's claims into supported versus unsupported categories and explains specifically what evidence backs or is missing from each.",
      },
    },
  },

  "ccss.ela.6.sl.4": {
    materials:
      "logical-order presentation outline strips (Opening Claim -> Ordered Evidence -> Key Takeaway), emphasis-cue cards (pause, signpost phrase, slide highlight, AAC/caption cue), and speaker notes",
    stimulus:
      "Grade 6 Presentation Outline — Why Our School Needs Rain Barrels\n• Step 1 (Main Claim): Installing two 55-gallon rain barrels beside the greenhouse saves tap water for garden beds.\n• Step 2 (Key Fact 1): A single half-inch rainstorm off the greenhouse roof collects roughly 90 gallons of runoff.\n• Step 3 (Key Fact 2): Garden club used 40 gallons of hose water per week last spring.\n• Step 4 (Takeaway): Two barrels cover more than two full weeks of garden watering from one rainstorm.\nAudience-Access Cues: Face listeners or your display, use a comfortable audible volume or AAC/captions, and spotlight the main claim with a signpost or bold card.",
    teach:
      "Presenting claims and findings clearly in Grade 6 is about making your logic effortless for listeners to follow—and doing so in a communication style that fits you. Organize your talk like stepping stones: open with your main claim, group your strongest facts and examples in a sequence that builds smoothly, and finish with a crisp takeaway. You can help your audience notice what matters most through signpost phrases ('Our biggest finding is...'), a deliberate pause, bold slide text, steady comfortable volume, or AAC and captions—and looking toward your audience's general direction or display works just as well as direct eye contact.",
    guided: {
      prompt:
        "Review the four steps of the Rain-Barrel presentation outline above. If a presenter starts with Step 4, jumps to a joke about frogs, then mentions Step 2 without stating Step 1, what happens to the presentation?",
      choices: [
        "Listeners lose the thread because the claim is missing and the facts appear scrambled",
        "Listeners grasp the runoff math even more easily because surprise frog jokes make water calculations memorable",
        "The talk becomes stronger because effective presenters keep their central claim secret until Q&A begins",
      ],
      correct: 0,
      hint: "Think about why opening with the main claim and sequencing supporting facts in order helps listeners connect the math.",
    },
    practice: {
      prompt:
        "Devon prefers glancing near his presentation board and using his AAC readout with bold slide headers rather than holding direct eye contact with classmates. Which delivery setup best stresses his main findings?",
      choices: [
        "Turn his back to the classroom and read dense sentences off a folded paper sheet with zero verbal or visual signpost cues",
        "Face forward comfortably, use signpost cues ('First finding...'), pause on numbers, and highlight headers",
        "Play his AAC readout straight through at maximum rate without inserting any pauses between his claim, facts, and conclusion",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each presentation move into either the Strengthens Clarity & Logical Flow bin or the Clouds Main Ideas bin.",
      pairs: [
        ["Opening with a one-sentence claim before sharing two numbered facts", "Strengthens Clarity & Logical Flow bin"],
        ["Adding five unrelated trivia facts about thunderstorms in the middle of a water-budget slide", "Clouds Main Ideas bin"],
        ["Using a signpost phrase ('The key takeaway is...') and pausing briefly", "Strengthens Clarity & Logical Flow bin"],
        ["Reading a long ungrouped list of numbers in random order without stating what they prove", "Clouds Main Ideas bin"],
      ],
    },
    check: {
      prompt:
        "During a sixth-grade science showcase on bridge shapes, Maya has four cards: (A) 'Triangles held 1,200 grams.' (B) 'Claim: Triangular trusses support more load than open squares.' (C) 'Squares sagged at 450 grams.' (D) 'Takeaway: Diagonal bracing nearly tripled bridge capacity.' Which sequence presents her argument most logically?",
      choices: [
        "C -> D -> A -> B so the engineering claim stays hidden until the final card",
        "D -> C -> B -> A so the final takeaway appears before listeners even hear which two bridge shapes were tested",
        "B -> C -> A -> D: open with the claim, contrast square and triangle data, and close with the takeaway",
      ],
      correct: 2,
    },
    reteach:
      "Think of a clear presentation like a well-marked trail: hikers need a trailhead sign (your Claim), numbered mileposts (your Facts in logical order), and a viewpoint overlook (your Takeaway). To spotlight the trail markers for your audience, choose the delivery cues that work naturally for you—facing the group or display, checking comfortable room volume or AAC amplification, pausing briefly after each milepost, and displaying three-word bold headers so nobody has to guess which point is the main idea.",
    transfer: {
      setting: "presenting a pitch to the school librarian",
      prompt:
        "You have three minutes to present a proposal to the school librarian recommending a student-run audiobook listening corner. Which presentation structure and emphasis plan makes your findings easiest to follow?",
      choices: [
        "State your claim first, order your survey count and layout facts with signposts and a card, and end with one next step",
        "Open by reciting twelve favorite fantasy book titles in random order and mention the listening corner only as you leave the desk",
        "Leave an unlabeled stack of rough notes without pointing out your main request",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which sixth-grade presentation plan demonstrates strong logical sequencing, pertinent evidence, and accessible emphasis on main ideas?",
      choices: [
        "Squeeze every interesting note gathered during research onto one crowded slide and skip pauses so every line fits inside three minutes",
        "Open with a clear claim, order fitting facts cleanly, cut trivia, and stress key points via signposts, pauses, visuals, or AAC",
        "Memorize a lengthy opening riddle and improvise the sequence of your data points based on whichever fact pops into mind first",
      ],
      correct: 1,
      rubric: {
        what: "sequencing a claim and pertinent supporting details logically while emphasizing key points with accessible delivery cues",
        notYet:
          "Presents facts in a scrambled order or mixes in unrelated details without highlighting the main claim for listeners.",
        partly:
          "Includes a clear claim and relevant facts, needing a cue to order details logically or add an emphasis cue like signposting or visual highlights.",
        yes: "Organizes claims, pertinent facts, and takeaways in clear logical order and effectively stresses main ideas using accessible vocal, visual, or AAC delivery cues.",
      },
    },
  },

  "ccss.ela.6.sl.5": {
    materials:
      "multimedia presentation planning cards, labeled diagram samples, captioned audio/video clip cards, and audience-clarity checklists",
    stimulus:
      "Multimedia Planning Board — How Bats Use Echolocation\n• Confusing Detail to Clarify: Listeners often struggle to picture how returning sound-wave echoes reveal both distance AND insect movement.\n• Component 1 (Labeled Visual Display): Clean 3-step diagram showing outgoing call waves (blue), moth reflection (gold), and time gap between call and echo.\n• Component 2 (Second Medium): 6-second slowed, captioned audio clip contrasting a wide-spaced search pulse with a rapid feeding-buzz echo.",
    teach:
      "Adding multimedia to a sixth-grade presentation is not about decorating slides with spinning animations or random music—it is about solving a real understanding problem for your audience. When a concept is tricky to grasp from words alone, pairing a clean labeled visual display with a short second medium (like a captioned audio clip, short time-lapse, data graphic, or tactile model) clarifies the exact detail listeners might otherwise miss. Always include captions or alt descriptions so every audience member—including deaf, hard-of-hearing, blind, or AAC-using peers—benefits equally.",
    guided: {
      prompt:
        "Look at the Echolocation Planning Board above. Why does pairing the labeled wave diagram with the short captioned audio clip clarify the concept better than adding decorative cave clipart and loud background rock music?",
      choices: [
        "Because cave drawings take slightly longer to download from the media folder",
        "Because loud background rock music typically makes acoustic science slides appear much more formal during class",
        "Because the diagram maps echo paths while the captioned clip shows pulse spacing tightening near prey",
      ],
      correct: 2,
      hint: "Focus on how each chosen medium directly illuminates the confusing detail—wave bounce plus pulse spacing—rather than distracting decoration.",
    },
    practice: {
      prompt:
        "Presenting on how a pipe organ produces low versus high pitches, your classmates seem confused about how pipe length changes sound. Which multimedia pairing makes that relationship unmistakably clear?",
      choices: [
        "A labeled short-vs-tall pipe diagram paired with a brief captioned clip playing one short and one tall pipe",
        "A decorative photograph of a concert-hall ceiling paired with a three-minute pop song playing continuously underneath your whole talk",
        "Ten tiny unlabeled photos of random violins squeezed onto one slide",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Drag each multimedia choice into either the Clarifies a Confusing Detail bin or the Decorative / Distracting Media bin.",
      pairs: [
        ["Labeled diagram of a volcanic magma chamber paired with a 5-second captioned eruption clip", "Clarifies a Confusing Detail bin"],
        ["Bouncing animated glitter GIFs placed behind tiny yellow slide text", "Decorative / Distracting Media bin"],
        ["Side-by-side before/after marsh map paired with a short captioned water-flow animation", "Clarifies a Confusing Detail bin"],
        ["Unrelated upbeat drum loop playing loudly while you explain medieval trade taxes", "Decorative / Distracting Media bin"],
      ],
    },
    check: {
      prompt:
        "Samira adds a short audio clip of a heart valve's lub-dub rhythm to her labeled human-heart diagram slide. What essential accessibility step ensures every classmate can learn from that audio clip?",
      choices: [
        "Play the clip quietly near her laptop so only classmates in row one notice",
        "Add synced captions or a labeled waveform ('LUB — valves close / DUB — second valves close') with the audio",
        "Hide the labeled heart diagram completely while the sound plays so the projection screen stays totally empty",
      ],
      correct: 1,
    },
    reteach:
      "Before adding any graphic, image, audio clip, or animation to a presentation, run the 'Two-Medium Clarity Test.' First, circle the ONE confusing detail in your talk that words alone cannot easily unpack. Second, pick a labeled visual display that maps the parts cleanly. Third, add a short, purposeful second medium—such as a captioned sound clip, motion clip, or physical demo—that brings that exact detail to life without cluttering the slide or drowning out your message.",
    transfer: {
      setting: "explaining a community recycling machine",
      prompt:
        "At a school Earth-Day booth, you need to explain how an optical sorter separates clear plastic bottles from blue bottles on a conveyor belt. Which multimedia combo makes the sorting mechanism clear to visitors?",
      choices: [
        "A smiling globe sticker paired with twenty minutes of rainforest rain audio",
        "An unlabeled white poster board while you attempt to explain optical sensors using only rapid hand motions",
        "A labeled sensor-and-air-jet diagram paired with a 7-second captioned slow-motion clip of one bottle",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "For a sixth-grade geography presentation explaining why tsunami waves grow taller near shallow coastlines, which multimedia plan demonstrates purposeful, accessible design?",
      choices: [
        "Pair a labeled seafloor-slope diagram with a brief captioned animation showing waves compressing near shore",
        "Fill four consecutive slides with sunny beach-vacation stock photos while loud ocean surf plays under your entire speech",
        "Embed an uncaptioned ten-minute documentary video and let it play instead of presenting any of your own findings",
      ],
      correct: 0,
      rubric: {
        what: "combining a labeled visual display with a purposeful, accessible second medium to clarify a specific confusing detail",
        notYet:
          "Selects decorative or off-topic visuals/audio that distract from the explanation rather than clarifying a specific detail.",
        partly:
          "Includes one relevant visual display or media clip, needing a cue to add clear labels, captions, or a tight link to the confusing concept.",
        yes: "Purposefully pairs a cleanly labeled visual display with a brief, accessible second medium that directly clarifies a challenging detail.",
      },
    },
  },

  "ccss.ela.6.sl.6": {
    materials:
      "audience-register comparison cards (Casual Peer Talk vs. Formal Public Task), wording-swap strips, and AAC/written revision boards",
    stimulus:
      "Register Shift Card — Explaining a School Garden Compost System\n• Casual Peer Version (great for lunch table or friends): 'Yo, this bin totally eats up leftover apple cores and turns that gross mush into awesome dirt for the tomatoes.'\n• Formal Public Version (adapted for Principal & Parent Board): 'Our compost tumbler converts cafeteria fruit scraps into nutrient-rich soil that supports the sixth-grade tomato beds.'\nKey Principle: Home dialects, casual speech, and cultural expressions are valuable and respected in community and peer spaces; formal English is an extra register we choose when a public task calls for it.",
    teach:
      "Skilled communicators shift their wording depending on who is listening and what the task requires—just like wearing sneakers to gym class and lab goggles during chemistry. Casual peer wording, family phrases, and home dialects belong proudly in everyday community life and carry warmth and identity. When a public task calls for formal English—such as addressing a school board, interviewing a local official, or recording an official science showcase—swapping slang and vague fillers for precise, formal vocabulary makes your same smart idea land clearly with that audience, whether delivered via speech, AAC, sign, or writing.",
    guided: {
      prompt:
        "Compare the Casual Peer Version and the Formal Public Version on the Register Shift Card above. Which specific wording change best illustrates adapting the explanation for a formal principal and parent board?",
      choices: [
        "Shifting the entire garden topic away from growing sixth-grade tomatoes toward funding a new gymnasium floor",
        "Swapping casual phrasing ('gross mush', 'awesome dirt') for formal terms ('fruit scraps', 'nutrient-rich soil') while keeping the point",
        "Removing every reference to cafeteria composting so the formal briefing contains shorter everyday sentences overall",
      ],
      correct: 1,
      hint: "Notice how the core scientific meaning stayed identical while casual fillers shifted to precise public vocabulary.",
    },
    practice: {
      prompt:
        "In a hallway chat, Darius tells a friend: 'My robot arm kinda glitched out 'cause the wire popped loose, no biggie.' Now he must explain the exact same issue to the district robotics judges. Which formal adaptation keeps his meaning while fitting the judging task?",
      choices: [
        "'Yo judges, our robot arm totally freaked out for a quick sec during testing, my bad, no biggie at all.'",
        "'Every sensor and cable on our sixth-grade robot operated cleanly with zero technical hiccups from start to finish.'",
        "'The arm briefly lost power when a sensor wire disconnected; we secured it before Trial 2.'",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Drag each sixth-grade explanation into the register bin that matches its wording and audience fit.",
      pairs: [
        ["'Our survey indicates that 68% of sixth graders support extended library hours.'", "Formal public task bin"],
        ["'Honestly, loads of kids are super hyped about keeping the library open later.'", "Casual peer conversation bin"],
        ["'We respectfully request approval to host the science showcase in the cafeteria.'", "Formal public task bin"],
        ["'Hey, any chance we can grab the lunchroom for our cool science stuff?'", "Casual peer conversation bin"],
      ],
    },
    check: {
      prompt:
        "Which statement accurately explains how formal English relates to a student's casual speech or home dialect?",
      choices: [
        "Home dialects and casual talk remain valid in everyday life, while formal English is an extra register for public tasks",
        "Using formal English means permanently erasing a family's home dialect and banning casual wording with classmates at lunch",
        "Using formal English strictly means choosing the longest, rarest dictionary words available even when an audience cannot follow",
      ],
      correct: 0,
    },
    reteach:
      "Adapting for a formal public task never means changing who you are—it means selecting the wording coat that fits the room. Take your natural draft explanation and run a three-spot scan: (1) Trade casual openers ('Yo', 'Hey guys', 'Like') for a clear public framing ('Our team observed...'), (2) Swap vague words ('stuff', 'kinda', 'super cool') for accurate nouns and verbs ('materials', 'measured', 'effective'), and (3) Verify that your core idea stayed 100% intact. Then point out which words shifted and why.",
    transfer: {
      setting: "addressing a city library board",
      prompt:
        "A sixth grader wants to turn this casual club note—'The teen corner is super cramped and the chargers are busted, so we need new outlets'—into a brief formal request for the city library trustees. Which revision fits best?",
      choices: [
        "'Hey trustees, our teen corner gets totally jammed and the chargers are super busted, so please hook us up soon.'",
        "'Since the teen area often fills and several outlets are broken, we recommend adding seats and working ports.'",
        "'Our neighborhood library owns plenty of shelves and tables, and our middle-school reading club meets every Tuesday afternoon.'",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "You revise a peer explanation—'The filter thingy trapped way more sand when we packed the gravel tighter'—into 'Compacting the gravel layer significantly increased the filter's sand-trapping efficiency.' Which reflection accurately identifies what changed and why?",
      choices: [
        "The revision altered the actual science finding from sand filtration to clay drainage so the sentence sounded more impressive",
        "The original peer explanation was inappropriate to speak with friends, so formal phrasing must replace casual talk everywhere",
        "The science point stayed identical while vague words ('thingy', 'way more') became precise formal terms ('compacting', 'efficiency')",
      ],
      correct: 2,
      rubric: {
        what: "adapting an explanation to formal English when a public task calls for it and identifying the specific wording shifts while preserving core meaning",
        notYet:
          "Keeps slang and vague fillers in a formal public request, or alters the underlying meaning when attempting to sound formal.",
        partly:
          "Revises one or two casual words toward formal phrasing, needing a cue to explain which words shifted and how the task guided those choices.",
        yes: "Effectively adapts an explanation into clear formal wording suited for a public audience while keeping the exact point intact and identifying the wording shifts.",
      },
    },
  },

  // ═══════════════════════════════ GRADE 7 ═══════════════════════════════

  "aivo.speech.7.all-day-carryover": {
    materials:
      "daily check-in tracker cards (Homeroom, Science Lab, Cafeteria, Advisory), personal cue stickers, target-sound word strips (/r/, /l/, /s/, /th/, /sh/), and multimodal backup cards",
    stimulus:
      "Grade 7 Daily Cue Check-In Log (Sample Student Matrix)\n• Personal Cue Chosen: Small blue dot on binder tab reminding to pause briefly before /r/ and /s/ course terms.\n• Period 1 (Quiet Homeroom): Cue visible -> easy to notice -> worked comfortably.\n• Period 4 (Noisy Cafeteria): Binder closed in locker -> cue unseen + loud room -> switched to gesturing/text note.\n• Period 6 (Science Lab): Binder open on lab bench -> cue visible -> worked smoothly during partner check.",
    targetPhonemes: ["/r/", "/l/", "/s/", "/th/", "/sh/"],
    teach:
      "Practicing a sound cue—like noticing /r/, /l/, /s/, /th/, or /sh/ words—inside a calm SLP room feels very different from carrying that same cue through a real seventh-grade schedule of lockers, lab benches, and loud lunch tables. Carryover works best when you pick one subtle, self-chosen reminder cue (such as a colored dot on a binder, a lock-screen icon, or a wristband) and check privately at two or three set points in the day to see where it helped and where the environment made another mode smarter. Remember, carryover is about finding tools that serve YOU across settings—never chasing perfection or judging your voice.",
    guided: {
      prompt:
        "Review the Sample Daily Cue Check-In Log above. Why did the blue binder-dot cue work in Homeroom and Science Lab yet miss the mark during Period 4 Cafeteria?",
      choices: [
        "The binder stayed locked away and the cafeteria was loud, so a pocket cue or text/AAC fits better",
        "Because middle-school students are only permitted to use communication reminders during Homeroom and Science Lab",
        "Because the student forgot every /r/ and /s/ word the instant lunch began",
      ],
      correct: 0,
      hint: "Look closely at what changed between Periods 1 and 6 versus Period 4—both binder visibility and room noise shifted.",
    },
    practice: {
      prompt:
        "During a seventh-grade social-studies seminar, Malik notices his chosen reminder cue (a star sketched on his margin) helped him catch key /th/ and /sh/ terms like 'threshold' and 'watershed'. Which end-of-period self-check best builds carryover awareness?",
      choices: [
        "Toss his annotated discussion sheet into recycling immediately without recording whether the margin star helped",
        "Log that the margin star worked in seated talk and plan to test it next in English class",
        "Assign himself a harsh failing grade on his whole speaking voice if a single /th/ word slipped past unnoticed",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Drag each seventh-grade carryover sound word into the target-phoneme bin it helps you check during daily classes.",
      pairs: [
        ["threshold (thresh·old)", "Checks /th/ and /sh/ bin"],
        ["perimeter (pe·rim·e·ter)", "Checks /r/ bin"],
        ["hypothesis (hy·poth·e·sis)", "Checks /s/ and /th/ bin"],
        ["currency (cur·ren·cy)", "Checks /r/ bin"],
      ],
    },
    check: {
      prompt:
        "Across three days of private check-ins, Claire discovers her chosen cue works reliably in quiet classes yet feels exhausting during noisy hallway transitions. What is the smartest carryover adjustment?",
      choices: [
        "Force herself to rehearse sound lists aloud while walking between crowded seventh-grade lockers every passing period",
        "Drop her reminder cue completely even in quiet classroom discussions where she already noticed it felt easy and helpful",
        "Keep her cue for calm classes and rely comfortably on gestures, notes, or AAC/text in loud hallways",
      ],
      correct: 2,
    },
    reteach:
      "Think of an all-day communication cue like checking a compass at three trail junctions rather than staring down at it every single footstep. Pick one tiny, teen-respectful anchor—a dot on your notebook corner, a quiet watch vibrate, or a folder tab—and choose just three calm check-in spots in your schedule (like Homeroom, After Lunch, and Dismissal). Ask two neutral questions at each spot: 'Did my cue show up when I needed it?' and 'Did this setting call for my cue, or a backup mode like text/AAC?' That keeps carryover practical and completely under your control.",
    transfer: {
      setting: "during an after-school theater rehearsal",
      prompt:
        "Your binder-tab cue works great during daytime classes, yet after-school drama club happens onstage with scripts in hand instead of binders. How do you adapt your carryover cue for rehearsal?",
      choices: [
        "Add a tiny highlighter tick beside two key /r/ or /s/ script words and check privately afterward",
        "Carry your heavy three-ring math binder onstage during every rehearsal scene just to keep the blue tab visible",
        "Decide carryover cues never transfer outside regular classroom desks",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which seventh-grade carryover reflection demonstrates effective, self-respecting use of a communication cue across multiple settings?",
      choices: [
        "Grades every sentence spoken all day as 'good' or 'bad' until exhausted",
        "Checks one self-chosen cue across three varied settings, notes what worked, and adapts cue or mode as needed",
        "Asks classroom teachers to interrupt group discussions and call out sound corrections publicly in front of classmates",
      ],
      correct: 1,
      rubric: {
        what: "testing a self-chosen communication cue across different settings at planned check-ins and adapting the cue or mode based on what works",
        notYet:
          "Uses a cue in only one unchanged setting without noticing environmental differences or adjusting when the cue is out of sight.",
        partly:
          "Tracks whether a cue worked in one class, needing a cue to compare a second setting or plan a practical adjustment for noisy spaces.",
        yes: "Evaluates a self-chosen communication cue across varied daily settings, notes concrete patterns neutrally, and adjusts the cue or backup mode sensibly.",
      },
    },
  },

  "aivo.speech.7.formal-precision": {
    materials:
      "morning announcement script cards, final-consonant contrast cards (/t/, /d/, /k/, /st/, /nd/), name-pronunciation guides, and visual ticker or AAC readout planners",
    stimulus:
      "Morning Announcement Script — Potential Ambiguity Spots\n• Line 1: 'The robotics scrimmage moves to the WEST gate (not WET gate) beside Room 214.' (/st/ vs. /t/)\n• Line 2: 'Return borrowed graphing calculators to the front DESK (not DECK) by third period.' (/sk/ vs. /k/)\n• Line 3: 'Donations support the library book FUND (not FUN) through Friday.' (/nd/ vs. /n/)\nPrecision Toolkit: Underline easily confused final consonants, numbers, and proper names; pause briefly before them; check pronunciation with an SLP if speaking; or pair with a screen ticker, printed bulletin, or pre-programmed AAC announcement.",
    targetPhonemes: ["/t/", "/d/", "/k/", "/st/", "/nd/"],
    teach:
      "When you share a formal announcement, read a poem aloud, or deliver daily bulletin items over an intercom, listeners often have zero visual context—they cannot see your desk or read your notes unless captions are posted. In those moments, dropped final consonants or blended endings like /st/ ('west' vs. 'wet'), /nd/ ('fund' vs. 'fun'), or /t/ versus /d/ ('seat' vs. 'seed') can change critical logistics like locations, dates, or names. Planning formal precision means flagging those exact high-stakes words ahead of time and securing clarity through intentional pausing, crisp endings (practiced with an SLP if using voice), pre-programmed AAC readouts, or paired visual slides and captions.",
    guided: {
      prompt:
        "Look at Line 1 and Line 3 of the Morning Announcement Script above. Why are the words 'west', '214', and 'fund' the highest-priority words to mark before delivering the announcement?",
      choices: [
        "Because 'west', '214', and 'fund' happen to be the longest, rarest vocabulary words printed in the entire school bulletin",
        "Because intercom microphones only pick up consonants at the start of sentences and automatically mute every middle syllable",
        "Because blurred /st/, /nd/, or digits can send listeners to the wrong gate, room, or event purpose",
      ],
      correct: 2,
      hint: "Focus on which words carry exact logistics where a missing final sound (/st/, /nd/) or blurred digit flips the real-world meaning.",
    },
    practice: {
      prompt:
        "Before reading a formal student-council notice over the cafeteria PA—'Meet near the band stand by 3:15'—which script markup best safeguards clarity for /nd/ and /st/ plus the time?",
      choices: [
        "Mark 'band stand' (/nd/, /st/) and '3:15', add a pause slash, and post details on the screen or AAC",
        "Write the entire cafeteria notice in tiny lowercase letters with zero punctuation so everything squeezes onto one tiny slip",
        "Plan to glide straight through the location and time numbers at the end so the announcement takes less broadcast air",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each easily confused formal-announcement word pair into the ending-consonant bin that keeps the two words distinct.",
      pairs: [
        ["west vs. wet", "Ending /st/ cluster bin"],
        ["fund vs. fun", "Ending /nd/ cluster bin"],
        ["seat vs. seed", "Ending /t/ vs. /d/ bin"],
        ["guest vs. get", "Ending /st/ cluster bin"],
      ],
    },
    check: {
      prompt:
        "A seventh grader is asked to introduce visiting poet Dr. Chidi Okafor at a formal assembly and plans to use a pre-recorded AAC readout alongside a projection slide. Which precision step prevents an embarrassing name error?",
      choices: [
        "Wait until walking onto the auditorium stage to guess how the AAC synthesizer reads the name and hope everyone recognizes the guest",
        "Confirm pronunciation with Dr. Okafor, test the AAC readout ahead, and show the full name onstage",
        "Leave the poet's last name off both the AAC readout and the slide, introducing them only as 'today's visiting guest writer'",
      ],
      correct: 1,
    },
    reteach:
      "Formal announcements fail listeners in one predictable spot: the key names, dates, numbers, and ending consonants (/t/, /d/, /k/, /st/, /nd/) where a tiny blur creates a completely different word. Treat your script like a flight checklist before going live. Circle every proper name, number, and tight word ending, draw a tiny pause bar right before each circled item, and pair your delivery mode (voice, AAC readout, or sign interpreter) with a clean visual slide or hallway bulletin whenever available.",
    transfer: {
      setting: "announcing a track-meet heat",
      prompt:
        "Volunteering at the community track table, you need to announce: 'Next event: seventh-grade 800-meter heat at the east end.' Which formal-precision move keeps runners from lining up at the wrong spot?",
      choices: [
        "Mumble the starting location softly toward your clipboard so only the volunteer scorekeeper standing right beside you hears it",
        "Omit 'east end' from the announcement altogether because seventh-grade runners should already memorize every starting line",
        "Flag '800-meter' and 'east end' (/st/, /nd/), pause before the spot, repeat it once, and show the board",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "You are preparing a formal seventh-grade library broadcast: 'Book-club sign-ups close next Thursday at the front desk; bring your signed slip.' Which complete plan demonstrates strong formal precision?",
      choices: [
        "Mark 'next Thursday', 'front desk', and 'signed slip' (/st/, /nd/, /k/, /t/), add pauses, check audio, and post a slide",
        "Rehearse only the opening phrase 'Book-club' while relying on listeners to guess the closing deadline and drop-off location",
        "Read all thirteen words in one unbroken breath with zero pauses so the whole morning notice blends together seamlessly",
      ],
      correct: 0,
      rubric: {
        what: "planning formal clarity for high-stakes names, numbers, and final-consonant words in announcements or readings using pauses, phonological cues, and visual/AAC support",
        notYet:
          "Overlooks easily confused final consonants, names, or numbers in a formal script and skips pauses or visual/audio checks.",
        partly:
          "Flags one tricky word or proper name in an announcement, needing a cue to add a pause mark, sound check, or visual backup.",
        yes: "Systematically flags unambiguous key words, ending contrasts, names, and numbers in formal scripts and prepares pauses plus vocal, AAC, or visual supports.",
      },
    },
  },

  "aivo.speech.7.hear-own-strain": {
    materials:
      "modeled audio-clip comparison sheets (comfortable vs. effortful phrasing), breath-chunking script cards, and voice-comfort adjustment cards",
    stimulus:
      "Modeled Audio-Clip Comparison (Neutral Acoustic Cues)\n• Comfortable Model Clip: Steady pitch, relaxed tone, fresh breath taken at natural clause pauses ('After checking the creek / we logged four readings').\n• Effortful Clip Spot A (0:14): Voice turns tight and 'pressed' while pushing volume over background chairs scraping.\n• Effortful Clip Spot B (0:27): Voice fades thin and breathy on the last six words after trying to read a 28-word sentence on a single breath.\nComfort Options: Split long sentences with breath slashes, use a mic or move closer, take a sip of water, switch to text/AAC, or check with an SLP if tightness persists.",
    teach:
      "Listening to a modeled clip—or an optional private recording—to spot where a voice begins working too hard is a practical self-care skill, never a grade on how anyone sounds. Two common acoustic signs of vocal effort are easy to recognize once you know them: a 'pressed' or squeezed quality when someone pushes loud volume against noise, and a 'breathy' fading drop-off when someone stretches one breath too far across a long sentence. Noticing those exact moments lets you pick a comfortable adjustment—like chunking long sentences into shorter breath phrases, using a microphone, sipping water, or switching to captions and AAC.",
    guided: {
      prompt:
        "Compare Effortful Clip Spot B (0:27) with the Comfortable Model Clip above. What specific cause explains why the voice turned thin and breathy on the final six words?",
      choices: [
        "The speaker paused too frequently for relaxed breaths between each short clause across the sentence",
        "The speaker stretched a 28-word sentence across one breath instead of taking a midpoint breath",
        "The recording microphone cable was plugged into the wrong wall outlet",
      ],
      correct: 1,
      hint: "Check how long the sentence was in Spot B compared with the natural clause pause in the Comfortable Model.",
    },
    practice: {
      prompt:
        "While reviewing a modeled recording of a student explaining a lab graph, you notice the voice suddenly sounds tight and squeezed right when a cart rolls loudly past the hallway door. What label and comfort fix match that moment best?",
      choices: [
        "Comfortable steady phrasing—keep raising throat volume even higher the next time a metal cart rolls past the classroom door",
        "Normal silent pause—remove the lab graph from the presentation so there is less material to explain during noisy hallways",
        "Pressed effort from noise—pause briefly while the cart passes, use a mic, or point to the label",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Drag each observation from a modeled voice-comparison check into the bin that describes the vocal quality or comfort cue.",
      pairs: [
        ["Voice sounds squeezed and tight while competing with hallway chatter", "Pressed / high-effort cue bin"],
        ["Voice turns airy and trails off at the end of a long run-on sentence", "Low-breath / breathy fade bin"],
        ["Voice stays easy, steady, and relaxed with natural clause breaths", "Comfortable baseline model bin"],
        ["Pitch climbs sharply while trying to talk over a loud gym buzzer", "Pressed / high-effort cue bin"],
      ],
    },
    check: {
      prompt:
        "During a private optional review of his podcast draft, Eli notices his voice sounded effortful during the third paragraph. Which reaction models healthy, non-judgmental voice awareness?",
      choices: [
        "Add breath slashes on long lines, sip water, or record shorter chunks without criticizing his voice",
        "Conclude that his voice sounds flawed on recordings and ask to drop every group audio project for the whole school year",
        "Push harder with tight throat effort on the next recording take so volume stays maxed out through every long sentence",
      ],
      correct: 0,
    },
    reteach:
      "When comparing a comfortable clip against an effortful clip, listen like a calm audio engineer checking a sound meter—not a judge scoring talent. Listen for two simple markers: 'Squeeze' (pressed tightness when fighting background noise) and 'Empty Tank' (breathy fade-out at the end of an overly long breath). Whenever you spot either marker, fix the setup rather than blaming the speaker: break long lines with breath slashes, wait out loud background clatter, raise the mic or use AAC/text, and check with a trusted adult or SLP if physical strain sticks around.",
    transfer: {
      setting: "rehearsing a mock-trial closing statement",
      prompt:
        "Rehearsing a seventh-grade social-studies mock-trial speech from a sample recording, you notice the speaker's voice grows pressed on a 32-word final sentence while standing far from the podium mic. Which two adjustments remove the strain?",
      choices: [
        "Stand an extra pace farther back from the podium mic and merge the final two paragraphs into one 60-word breath",
        "Split the 32-word line into two breath chunks and step closer to the mic or use a visual/AAC cue",
        "Whisper the entire closing statement tightly from behind a stack of folders so nobody hears the last argument clearly",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which student demonstrates accurate, respectful vocal-effort awareness when comparing a practice clip to a comfortable model?",
      choices: [
        "Labels their natural voice 'awful' whenever classroom hallway clatter shows up anywhere inside a practice audio track",
        "Ignores noticeable throat tightness during long readings because pushing through vocal strain supposedly builds louder range",
        "Marks pressed or breathy timestamps neutrally, links each to noise or long breaths, and chooses breath chunks, mic/AAC, or SLP support",
      ],
      correct: 2,
      rubric: {
        what: "comparing a recording neutrally against a comfortable model to spot pressed or breathy moments and choosing comfort-first adjustments",
        notYet:
          "Overlooks clear shifts into pressed or breathy phrasing on a comparison clip, or chooses habits that add more vocal pushing.",
        partly:
          "Spots one place where a modeled voice sounds effortful, needing a cue to link it to breath length or noise and select a comfort adjustment.",
        yes: "Accurately and neutrally identifies pressed or breathy stretches in a recording, explains the likely trigger, and selects strain-free adjustments including multimodal or SLP options.",
      },
    },
  },

  "aivo.speech.7.jokes-and-opinions": {
    materials:
      "AAC social-expression layout (Opinion starters, Humor/Pun folder, Timing markers like 'Wait for it', and Partner Check-Ins like 'Did that land?') and teen conversation scenarios",
    stimulus:
      "Grade 7 Social-Expression AAC Panel\n• Opinion Starters: 'Hot take:' | 'Unpopular opinion:' | 'Honestly, I prefer... because...' | 'Overrated / Underrated'\n• Humor & Timing Cues: 'Want to hear a terrible pun?' | 'Wait for the punchline...' | 'Okay, tough crowd!'\n• Partner Reaction Check-Ins: 'What's your take?' | 'Did that land?' | 'Too cheesy?'",
    teach:
      "AAC is not just a tool for requesting lunch, answering math quizzes, or saying 'I need a break'—it is your full voice for personality, dry humor, sharp opinions, and genuine middle-school banter. Sharing a joke or a hot take on an AAC device works even better when you manage two social pieces: giving your partner a quick cue so the punchline or opinion lands cleanly ('Wait for the punchline...'), and checking how your partner reacted ('What's your take?' or 'Too cheesy?') so the conversation keeps flowing both ways.",
    guided: {
      prompt:
        "At the lunch table, classmates are debating whether pineapple belongs on pizza. Diego wants to jump in on his AAC tablet with his own opinion and invite reactions. Which sequence keeps the social banter rolling?",
      choices: [
        "Send 'Unpopular opinion: jalapeños beat pineapple on pizza—what's your take?' and gauge reactions",
        "Tap 'I need a sharpened pencil' from his Classroom Needs folder just because that button sits in the top-left corner",
        "Keep his tablet locked on his lap because AAC systems are supposedly meant only for formal teacher-led questions",
      ],
      correct: 0,
      hint: "Choose the move that shares Diego's real viewpoint in teen-natural style AND invites his tablemates back into the conversation.",
    },
    practice: {
      prompt:
        "Zoe saves a two-part science pun on her AAC board ('Why can't you trust atoms?' / 'Because they make up everything!'). Right after she plays the setup, her friend looks down to grab a fork. What timing move helps Zoe's joke land?",
      choices: [
        "Play the punchline straight into the lunch table while her friend is still reaching for silverware and not looking up",
        "Wait a beat or tap 'Ready?' until her friend looks up, deliver the punchline, then ask 'Too cheesy?'",
        "Delete her Humor folder because timed comedy never lands cleanly on AAC",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each AAC message into the social-communication function bin it serves.",
      pairs: [
        ["'Hot take: the book's ending beat the movie version by miles.'", "Sharing a personal opinion bin"],
        ["'Wait for the punchline... I used to hate facial hair, then it grew on me.'", "Sharing humor with timing bin"],
        ["'Did that pun totally flop or did I earn a smirk?'", "Checking partner reaction bin"],
        ["'Honestly, rainy weekends are underrated for gaming.'", "Sharing a personal opinion bin"],
      ],
    },
    check: {
      prompt:
        "In art club, Leo uses his AAC device to deliver a dry joke about his lopsided clay mug ('I call this style abstract earthquake'). His tablemate blinks and looks unsure whether Leo is actually upset about the mug. Which follow-up clarifies Leo's humor?",
      choices: [
        "Flatten the lopsided clay mug into a pancake right away so his tablemate stops looking puzzled about his tone",
        "Pack up his sculpting tools ten minutes early and walk out into the art hallway without sending another message",
        "Add 'Just kidding—I actually love how wonky it looks! What do you think?' to clarify tone",
      ],
      correct: 2,
    },
    reteach:
      "Every middle-schooler deserves room to be funny, opinionated, and completely themselves—whether they speak with vocal cords or an AAC screen. Keep a small Social Banter cluster on your device with three lightweight tools: (1) an Opener ('Hot take:' or 'Quick pun?'), (2) your actual Joke or Opinion, and (3) a Tone Check ('Just kidding!' or 'Agree or disagree?'). That tiny third step bridges the gap when synthesized voices or text screens do not automatically show a smirk or sarcastic tone.",
    transfer: {
      setting: "hanging out at a neighborhood skate park",
      prompt:
        "Watching friends try a new ramp trick, you want to share a playful opinion via your AAC app about which playlist fits the park best. Which message shows natural peer voice plus partner check-in?",
      choices: [
        "Send 'Hot take: retro game soundtracks beat pop music here—agree or totally wrong?' and check reactions",
        "Send a formal basic-needs line: 'Please provide one cold cup of water at your earliest convenience'",
        "Keep tapping generic 'Yes' and 'No' buttons back-to-back without ever expressing your actual music opinion",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which AAC exchange best demonstrates using a device for humor or opinion AND tracking how a partner received it?",
      choices: [
        "Using the AAC tablet strictly for attendance rolls and hallway pass requests",
        "Using a tone opener, sharing an original joke or view, reading the partner's reaction, and adding a follow-up",
        "Playing five prerecorded jokes in rapid succession without pausing once to check whether the partner caught any punchline",
      ],
      correct: 1,
      rubric: {
        what: "using AAC to express humor or personal opinions beyond basic needs and checking how a communication partner received the message",
        notYet:
          "Limits AAC messages to basic requests or bare factual answers, or plays a joke without noticing the partner's reaction.",
        partly:
          "Shares a joke or personal opinion via AAC, needing a cue to manage timing or check how the partner interpreted the tone.",
        yes: "Uses AAC naturally to share humor or genuine opinions, manages timing or tone clarity, and checks or responds to the partner's reaction.",
      },
    },
  },

  "aivo.speech.7.match-message-style": {
    materials:
      "dual-register AAC message strips (Peer Casual Folder vs. School/Formal Folder), audience-match scenario cards, and message-editing templates",
    stimulus:
      "Dual-Register AAC Style Board (Same Core Need, Two Audiences)\n• Core Point: You missed yesterday's lab handout because of an appointment and need a copy before Friday.\n• Friend / Classmate Style: 'Hey! Missed lab yesterday—can you snap me a pic of the sheet before Fri? Thx!'\n• Teacher / School Contact Style: 'Hello Mr. Patel, I was absent for yesterday's lab. Could I please get a copy of the handout before Friday? Thank you.'\nRespect Rule: Both styles are smart, authentic, and valid—effective communicators match style to audience without losing their main point.",
    teach:
      "Middle-schoolers switch communication styles all day long: texting a friend in casual shorthand feels natural and warm, whereas emailing a teacher, librarian, or coach calls for a polite, complete school register. On an AAC device, keeping separate saved openers and phrasing habits for friends versus school contacts lets you shift registers cleanly without ever changing your underlying point. Neither register is 'better' as a human identity—matching style simply helps each audience receive your message smoothly.",
    guided: {
      prompt:
        "Look at the Dual-Register AAC Style Board above. What stays identical across the Friend message and the Teacher message, and what deliberately shifts?",
      choices: [
        "The core message changes completely from asking about yesterday's science lab sheet to asking about weekend homework",
        "The Teacher message intentionally removes the Friday deadline so the request sounds briefer and more relaxed",
        "The core request (missed lab sheet before Friday) stays identical while greetings and framing fit each listener",
      ],
      correct: 2,
      hint: "Compare the meaning carried by both messages versus the greetings, spelling ('Thx'/'Fri'), and closing tone.",
    },
    practice: {
      prompt:
        "You want to let two people know that robotics club moved from Room 108 to the media center today. Which AAC pair matches each audience appropriately while preserving the exact update?",
      choices: [
        "Friend: 'Heads up, robotics is in the media center!' / Advisor: 'Hi Ms. Ortiz, confirming robotics moved to the media center today.'",
        "Friend: 'To Whom It May Concern, kindly relocate forthwith to the library wing.' / Advisor: 'Yo robotics moved lol see u there.'",
        "Send the exact same cryptic one-word message 'Library?' to both the classmate and the club advisor without mentioning robotics",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each AAC message into either the Casual Friend Style bin or the Formal School-Contact Style bin.",
      pairs: [
        ["'Good afternoon Principal Brooks, may our committee reserve the auditorium table on Thursday?'", "Formal School-Contact Style bin"],
        ["'Hey, save me a spot by the drums before rehearsal starts!'", "Casual Friend Style bin"],
        ["'Hello Ms. Nguyen, could you check my math retake time for tomorrow? Thank you.'", "Formal School-Contact Style bin"],
        ["'Omg did you see that goalie block in PE?! Wild!'", "Casual Friend Style bin"],
      ],
    },
    check: {
      prompt:
        "Nadia wants to ask her seventh-grade counselor via AAC whether she can switch her second-semester elective from woodworking to digital design. Which AAC phrasing fits a school-contact register cleanly?",
      choices: [
        "'Yo switch me out of woodshop asap, I'm totally over sawing boards and want digital design instead.'",
        "'Hello Ms. Rivera, is there space to switch my second-semester elective to digital design? Thank you.'",
        "'Woodworking class is currently printed on my seventh-grade second-semester schedule right after lunch.'",
      ],
      correct: 1,
    },
    reteach:
      "Think of AAC message style like having two quick presets on the same radio: Channel 1 (Friends) uses breezy openers ('Hey!', 'Heads up!'), emojis or shorthand, and playful warmth; Channel 2 (Teachers & School Contacts) uses a named greeting ('Hello Mr. Lee'), clear full sentences, and a polite sign-off ('Thank you'). Before sending, run a two-second Audience Check: 'Who is receiving this, and did I keep my exact main point clear in the right preset?'",
    transfer: {
      setting: "messaging a community volunteer coordinator",
      prompt:
        "You already texted a friend via AAC: 'Hey, running 10 mins late to park cleanup, save me gloves!' Now you need to message the adult neighborhood cleanup coordinator about the exact same delay. Which AAC adaptation fits best?",
      choices: [
        "'Yo running 10m late to park cleanup today, hold onto some gloves for me pls thx!'",
        "Skip messaging the adult cleanup coordinator completely and assume your friend will explain why you arrived late",
        "'Hello Ms. Grant, I will arrive about ten minutes late today. Could you please save me gloves? Thank you.'",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which seventh grader demonstrates confident, audience-aware register switching on an AAC device?",
      choices: [
        "Keeps their main point identical while using casual warmth with peers and polite school phrasing with staff",
        "Uses stiff formal titles with close friends at lunch because casual peer phrasing supposedly never belongs on AAC",
        "Drops dates and room numbers whenever converting a friend text to a teacher note",
      ],
      correct: 0,
      rubric: {
        what: "adapting an AAC message between casual peer style and formal school-contact style while keeping the core meaning intact",
        notYet:
          "Sends the exact same mismatched register to both audiences or loses the core point when shifting styles.",
        partly:
          "Adjusts either the greeting or closing for one audience, needing a cue to align wording and keep all key details across both versions.",
        yes: "Fluently adapts AAC wording between casual peer and formal school registers while preserving the exact core point accurately.",
      },
    },
  },

  "aivo.speech.7.preload-key-messages": {
    materials:
      "predictable-routine AAC preload planners (Cafe Counter, Media Center, Advisory Check-In), stored-slot cards, and open-modifier/keyboard bridge strips",
    stimulus:
      "Predictable-Routine AAC Preload Planner — Neighborhood Sandwich Counter\n• Stored Slot 1 (Opening): 'Hi, I'd like to order a turkey-and-cheddar sub.'\n• Stored Slot 2 (Likely Follow-Up): 'Toasted on wheat, with lettuce and mustard—no onions.'\n• Stored Slot 3 (Wrap-Up): 'That's everything—paying by card, thank you!'\n• Escape Hatch (For the Unexpected): 'Give me a second to type my answer' + open keyboard/core page in case they ask 'We're out of wheat—want sourdough or wrap?'",
    teach:
      "Repeated situations—like checking out library equipment, answering morning advisory check-ins, or ordering lunch at a corner cafe—follow familiar scripts with predictable turns. Preloading three or four focused messages onto an AAC page ahead of time takes pressure off the interaction and protects your energy. Just as important is leaving yourself an 'escape hatch' button ('Hold on, let me build a reply') right beside your keyboard or core words, so an unexpected twist—like the shop running out of wheat bread—never leaves you stuck.",
    guided: {
      prompt:
        "Study the Sandwich Counter Preload Planner above. Why is including the Escape Hatch ('Give me a second to type my answer' + open keyboard) just as vital as storing Slots 1–3?",
      choices: [
        "Because neighborhood sandwich counters do not accept turkey orders unless customers type a full paragraph live",
        "Because unexpected twists—like sold-out bread—happen, and the escape hatch lets you pause and reply",
        "Because preloaded AAC order slots erase automatically after a single tap",
      ],
      correct: 1,
      hint: "Think about what happens when the clerk asks a surprise question that none of Slots 1–3 predicted.",
    },
    practice: {
      prompt:
        "Every Monday, seventh-grade advisory opens with a quick weekend check-in plus one goal for the week. Which AAC preload setup prepares you effectively while staying flexible for follow-up questions?",
      choices: [
        "Store fifty unrelated sentences scattered across five deep folders so you have to search through every screen during circle",
        "Skip preloading anything for Mondays even though saved lines ease turn-taking",
        "Preload 2–3 core slots (weekend highlight, goal, sign-off) beside a visible wait-cue linked to your keyboard",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each AAC preparation element for a repeated school media-center checkout into its planning bin.",
      pairs: [
        ["'Hi, I am returning this book and checking out a tripod.'", "Predictable preloaded slot bin"],
        ["'Give me a moment to type a different option.'", "Unexpected-twist escape hatch bin"],
        ["'My student ID number is 48219.'", "Predictable preloaded slot bin"],
        ["Keyboard link to reply if all tripods are already checked out", "Unexpected-twist escape hatch bin"],
      ],
    },
    check: {
      prompt:
        "Before visiting the school nurse every Wednesday for his scheduled inhaler check, Owen preloads three messages. When the nurse unexpectedly asks if gym class is indoors or outdoors today, which preplanned element lets Owen answer smoothly?",
      choices: [
        "His wait-cue escape hatch plus core words or keyboard to build 'Outdoors on the track today'",
        "Tapping his stored opening phrase 'Hi, here for my Wednesday check' three consecutive times until she guesses",
        "Walking back to class without replying simply because the weather question was not saved on his preloaded screen",
      ],
      correct: 0,
    },
    reteach:
      "Build any repeated-situation AAC page using the '3 + 1 Rule.' Save 3 predictable messages you almost always need for that routine: (1) Opening/Request, (2) Standard Detail or ID, and (3) Polite Wrap-Up. Then always pin +1 Flexibility Bridge right on the same screen ('One second to add something new' + instant jump to core words or keyboard). Three stored anchors plus one bridge give you both calm efficiency and total freedom when real life improvises.",
    transfer: {
      setting: "borrowing gear at a community bike library",
      prompt:
        "Every Saturday morning you check out a helmet and bike lock at the neighborhood bike library. Which preload plan sets up a smooth weekly routine?",
      choices: [
        "Save only a goodbye tile and spell your full name, membership number, and gear list letter-by-letter every Saturday",
        "Preload greeting, helmet/lock request, and ID—plus a wait-cue and keyboard link if a size is out",
        "Save a closed three-line script with no keyboard jump and leave empty-handed whenever a volunteer asks a new question",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which seventh-grade AAC routine plan best demonstrates smart preloading paired with adaptability?",
      choices: [
        "Saving twenty paragraphs on a check-in screen with no link to core words",
        "Refusing to preload predictable lines like your name or regular order because every word must be typed live from scratch",
        "Storing 3–4 routine slots cleanly beside a visible wait-cue and keyboard/core shortcut for surprises",
      ],
      correct: 2,
      rubric: {
        what: "preloading key AAC messages for a predictable routine while leaving an accessible bridge to compose unexpected replies",
        notYet:
          "Prepares no reusable messages for a repeated routine, or builds a rigid script with no path to answer unexpected follow-up questions.",
        partly:
          "Preloads two helpful routine phrases, needing a cue to add an open escape hatch or keyboard/core bridge for surprises.",
        yes: "Designs a focused set of preloaded routine messages paired with an accessible bridge to build fresh responses whenever the situation shifts.",
      },
    },
  },

  "aivo.speech.7.reduce-secondaries": {
    materials:
      "private/modeled fluency-comfort reflection sheets, tension-spot body-check cards (jaw, shoulders, hands, breath), and learner-choice support menu cards",
    stimulus:
      "Fluency Comfort Reflection (Modeled Example — Your Body, Your Agency)\n• Modeled Moment: During a hard word in a practice talk, the speaker notices their fists clenching tightly and jaw locking—leaving their face and hands aching afterward.\n• Respect Principle: Stuttering itself and natural neurodivergent movement are never shameful and never need to be hidden. We look only at physical struggle or tension that feels uncomfortable or tiring to YOU.\n• Learner-Controlled Comfort Options: (1) Pause and drop shoulders/unclench hands, (2) Use an optional light tension-release technique with an SLP if wanted, (3) Switch to AAC/text/pass, or (4) Decide no change is needed right now.",
    teach:
      "When talking hits a sticky or stuttered moment, people sometimes pick up extra physical tension—like clenching a fist, tightening the jaw, or shrugging the shoulders—without even realizing it until their muscles feel sore afterward. Notice an important boundary: natural stuttering and comforting neurodivergent movements are never wrong and never need to be masked for other people. Using a private or modeled reflection is purely about YOUR physical comfort—spotting one tense habit that feels tiring to you and deciding freely whether you want a comfort strategy (like pausing to release tension, using an SLP-practiced release, or switching to text/AAC) or want no change at all.",
    guided: {
      prompt:
        "Look at the modeled fluency-comfort scenario above. Why might a seventh grader choose to ease jaw clenching during a stuttered word?",
      choices: [
        "It eases jaw soreness and muscle fatigue for the speaker—not because stuttering must be hidden",
        "Because any visible facial or hand movement while speaking violates middle-school presentation rules and must stop",
        "Because clenching the jaw even tighter during tough syllables makes stuttering disappear permanently overnight",
      ],
      correct: 0,
      hint: "Focus on the speaker's own physical comfort and agency rather than hiding stuttering or policing natural movement.",
    },
    practice: {
      prompt:
        "Reviewing a modeled video of a speaker who presses their lips tightly and lifts both shoulders whenever a word feels stuck, what is the healthiest, most practical first step if that speaker wants more physical comfort?",
      choices: [
        "Try fixing five separate body habits at the exact same second while reading aloud in front of the whole auditorium",
        "Pick just ONE tiring habit—like dropping shoulders on a pause—and check privately or with an SLP",
        "Force themselves to freeze completely motionless like a stone statue so nobody in the room ever notices a blink",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each fluency-reflection approach into either the Comfort-Focused & Learner-Directed bin or the Pressure / Stigma-Driven bin.",
      pairs: [
        ["Noticing tight fists feel tiring and choosing to relax hands on a pause", "Comfort-Focused & Learner-Directed bin"],
        ["Demanding a student hide every stutter so listeners never notice", "Pressure / Stigma-Driven bin"],
        ["Deciding whether you want SLP support on one tense jaw habit or want to pause/use AAC", "Comfort-Focused & Learner-Directed bin"],
        ["Scoring a classmate's natural blinks or stims as bad speaking errors", "Pressure / Stigma-Driven bin"],
      ],
    },
    check: {
      prompt:
        "During a private check-in with an SLP, Maya watches a short modeled example of finger-tapping during effortful words. She reflects that her own quiet finger-tapping actually feels calming, whereas holding her breath feels dizzying. Which choice honors her agency?",
      choices: [
        "Work first on eliminating her calming finger-tapping purely because observers across the table might notice her hand moving",
        "Leave the dizzying breath-holding completely unaddressed because breathing patterns during talking can never be eased",
        "Keep her calming movement and choose support only for the uncomfortable breath-holding",
      ],
      correct: 2,
    },
    reteach:
      "Treat physical tension during effortful talking like carrying an overstuffed backpack: the goal is relieving strain on YOUR body, never performing 'invisibility' for an audience. If a private or modeled reflection highlights one tight habit—like jaw locking, breath holding, or fist clenching—that leaves you tired, pick just that one habit to ease with a gentle pause, shoulder drop, SLP-supported technique, or switch to AAC/text/pass. And if a movement feels comfortable and causes you zero strain, you get full say to leave it right where it is.",
    transfer: {
      setting: "preparing for a club panel Q&A",
      prompt:
        "Before joining a seventh-grade robotics panel Q&A, you notice in a private mirror check that you tend to hold your breath tightly before tricky words, which makes your chest feel tight. Which comfort-first plan helps you during the Q&A?",
      choices: [
        "Jot a 'Breathe & unclench' cue on your card, allow calm pauses, and keep AAC/notes handy",
        "Vow not to stutter a single time during the robotics panel and brace your shoulders tightly to force every phrase out",
        "Drop off the robotics panel immediately because noticing effortful words means you cannot share engineering ideas",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which statement reflects an affirming, evidence-informed approach to physical tension during effortful talking moments?",
      choices: [
        "Every student is expected to hide all visible speech effort and movements in order to earn full participation credit",
        "Notice privately if tension feels tiring, choose one comfort support or SLP option if desired, and keep full mode agency",
        "Squeezing face and shoulder muscles tighter is the recommended technique for forcing stuck syllables out more smoothly",
      ],
      correct: 1,
      rubric: {
        what: "reflecting privately or on a modeled example to notice uncomfortable physical tension and choosing self-directed comfort supports without stigma",
        notYet:
          "Frames stuttering or natural movement as shameful errors to mask, or recommends pushing harder through physical tension.",
        partly:
          "Identifies one sign of physical tension in a modeled example, needing a cue to choose a comfort-first option that respects learner agency.",
        yes: "Neutrally identifies tiring physical tension in a modeled or private example and chooses realistic, self-directed comfort supports while honoring stuttering and multimodal options.",
      },
    },
  },

  "aivo.speech.7.strategy-phone-calls": {
    materials:
      "call-planning prep cards (Key Info Box, Mode/Caption/Relay choice, Optional Opening Line) and private post-call comfort debrief sheets",
    stimulus:
      "Practice Call Planner & Private Debrief — Calling the Community Library\n• Pre-Call Prep: Write down your exact question ('Are Tuesday teen coding slots open?') + library card number + pen/notes ready.\n• Access & Mode Choices: Voice call, video call with live captions, speakerphone with AAC readout, text/chat inquiry, or optional disclosure ('Hi, I stutter—just a second').\n• Private Post-Call Debrief (No Fluency Grades!): Rate (1) Did I get the info I needed? (2) What felt comfortable? (3) What one prep step helped most for next time?",
    teach:
      "Phone and video calls can feel trickier than face-to-face chats because you lose visual cues, background noise can distort audio, and silences feel magnified. Planning a call ahead of time removes half the guesswork: jot down your key question and any account numbers, pick the call setup that works best for you (voice, video with captions, AAC over speakerphone, relay/text chat, or an optional disclosure line), and keep notes handy. Afterward, a brief private check-in asks what helped your comfort and got your task done—never grading whether your voice sounded 'perfectly smooth.'",
    guided: {
      prompt:
        "Look at the Community Library Call Planner above. Why does jotting down your exact question and card number BEFORE dialing make a phone or video call noticeably easier?",
      choices: [
        "Because community librarians disconnect calls immediately unless teen callers read verbatim from a printed book",
        "Because writing details on an index card completely prevents background static or signal drops on phone calls",
        "Because visible facts free your attention from hunting for numbers so you focus calmly on your mode and answer",
      ],
      correct: 2,
      hint: "Think about what cognitive load disappears when your question and details are already sitting right in front of you.",
    },
    practice: {
      prompt:
        "You need to confirm Saturday volunteer check-in time at the neighborhood animal shelter via a practice video call, and audio alone can sometimes be hard to track. Which pre-call plan covers both clarity and comfort?",
      choices: [
        "Enable live captions, keep a question and opener card nearby, check mic/AAC volume, and plan a private debrief",
        "Dial the shelter from a crowded hallway with zero written notes and judge yourself afterward strictly on zero pauses",
        "Have family handle every call without exploring captions, chat, or AAC",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each call-skill action into either the Helpful Pre-Call Preparation bin or the Constructive Private Debrief bin.",
      pairs: [
        ["Jotting down the date, time, and confirmation question on an index card before dialing", "Helpful Pre-Call Preparation bin"],
        ["Noting privately that turning on live captions lowered stress and helped catch the address", "Constructive Private Debrief bin"],
        ["Testing AAC speakerphone clarity or microphone placement in a quiet spot", "Helpful Pre-Call Preparation bin"],
        ["Choosing one tweak for next time, like keeping an optional wait-line visible", "Constructive Private Debrief bin"],
      ],
    },
    check: {
      prompt:
        "After finishing a practice call to check movie-theater accessibility seating, Devon fills out his private check-in. He paused twice during the opening yet got every single seat detail accurately using his prep card. Which debrief conclusion is most accurate?",
      choices: [
        "The call went poorly because pausing twice counts as a major breakdown",
        "The call worked well: his prep card kept the question clear, pausing was fine, and he got every seat detail",
        "He should leave his prep card in his desk drawer next time so he forces himself to recite every detail from memory",
      ],
      correct: 1,
    },
    reteach:
      "Treat any phone or video call like a quick two-step launch and landing. Launch (Before Calling): write your one-sentence purpose plus any numbers on a sticky note, pick your comfortable channel (voice, captioned video, AAC speakerphone, or text chat), and decide whether you want a short opening line. Landing (Private Check-In): skip criticizing how your voice sounded and ask two useful questions instead—'Did I get my message across?' and 'Which single prep step will I reuse next time?'",
    transfer: {
      setting: "calling a local bike-repair shop",
      prompt:
        "You want to check whether a neighborhood bike shop has a 24-inch inner tube in stock before walking over. Which call-and-debrief sequence applies this skill cleanly?",
      choices: [
        "Dial from a loud bus-stop corner without notes and demand of yourself that you never pause for a single beat",
        "Walk three miles to the repair shop unchecked because making a brief store inquiry call feels unfamiliar at first",
        "Jot '24-inch tube stock & price?', use a quiet spot with voice, captions, or AAC, and privately log what helped",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which plan reflects healthy, teen-respectful planning and post-call reflection for a seventh-grade practice phone or video call?",
      choices: [
        "Prep key facts and preferred access (voice, captions, AAC, or chat), then debrief privately on what supported comfort",
        "Grade the call out of 100 purely by counting pauses or stutters and post the tally publicly on the advisory board",
        "Place the call cold with zero written reminders and hang up immediately if the listener asks you to clarify one detail",
      ],
      correct: 0,
      rubric: {
        what: "planning accessible strategies for a phone or video call and using a private post-call check-in to evaluate what helped communication and comfort",
        notYet:
          "Enters a call without preparation or evaluates the call solely by judging speech smoothness rather than communication success and comfort.",
        partly:
          "Plans one pre-call aid such as written notes, needing a cue to include accessible call modes or a constructive private debrief.",
        yes: "Plans concrete pre-call supports across preferred call modes and uses a private, non-judgmental check-in to identify what helped for future calls.",
      },
    },
  },

  "aivo.speech.7.switch-voice-modes": {
    materials:
      "venue-setup comparison cards (Auditorium Stage vs. Partner Table Chat), breath-and-posture support guides, and mic/AAC amplification checklists",
    stimulus:
      "Venue & Voice-Setup Guide (Reaching People Without Vocal Pushing)\n• Performance / Large-Room Mode: Stand or sit tall with relaxed rib breath, use a microphone or AAC speaker boost whenever available, face the room clearly, and articulate cleanly instead of yelling from the throat.\n• Conversational / Partner Mode: Step within easy distance, lower projection to relaxed conversational level, turn down mic/AAC gain if needed, and let throat muscles rest between turns.\n• Transition Check: Right after stepping offstage or finishing a class talk, take a sip of water and intentionally drop back down to easy partner volume.",
    teach:
      "Speaking across a seventh-grade auditorium stage and chatting with a teammate two feet away require completely different setups—and neither one should leave your throat sore. Reaching a big room safely relies on grounded posture, steady breath support, smart room placement, and technology like a microphone or boosted AAC speaker rather than squeezing louder from your throat. Just as important is switching cleanly BACK down afterward: once you step offstage into a noisy lobby chat, stepping closer, sipping water, and dropping into easy conversational effort keeps your voice comfortable all day.",
    guided: {
      prompt:
        "Look at the Venue & Voice-Setup Guide above. Immediately after delivering a projected play monologue onstage, Elena walks into the hallway to chat with her castmate standing two feet away. What switch prevents unnecessary vocal fatigue?",
      choices: [
        "Keep projecting at full auditorium balcony volume right outside the stage door so her castmate stays in character",
        "Sip water, step close, and drop to easy conversational volume (or a note/AAC if tired)",
        "Switch into a tight, squeezed whisper across the lobby that forces extra throat tension while chatting with friends",
      ],
      correct: 1,
      hint: "Notice the Transition Check: stepping closer and releasing projection back to relaxed partner volume protects comfort.",
    },
    practice: {
      prompt:
        "During a seventh-grade science showcase in the gymnasium, you must address a group of twenty visitors standing around your table, then immediately answer a quiet one-on-one question from a judge beside you. Which setup transition works smoothly without pushing?",
      choices: [
        "Shout at maximum throat strain for both the twenty visitors and the nearby judge",
        "Mute your portable mic or AAC speaker during the twenty-person crowd and blast it at peak gain for the nearby judge",
        "Use breath support, visuals, or mic/boosted AAC for the group, then lower effort or gain for the judge beside you",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each communication adjustment into either the Large-Room / Performance Setup bin or the Close-Range Conversational Setup bin.",
      pairs: [
        ["Using a handheld mic or boosted AAC speaker with relaxed breath support", "Large-Room / Performance Setup bin"],
        ["Stepping within comfortable arm's length and relaxing down to everyday volume", "Close-Range Conversational Setup bin"],
        ["Facing the back row with clear pauses and visible slide cues", "Large-Room / Performance Setup bin"],
        ["Lowering device speaker gain so a table partner hears clearly without blast", "Close-Range Conversational Setup bin"],
      ],
    },
    check: {
      prompt:
        "Why is using a microphone, stepping closer, or pairing with a slide display smarter than squeezing louder from the throat when addressing a crowded seventh-grade room?",
      choices: [
        "Amplification, proximity, and visuals carry your point to the back row while preventing vocal strain",
        "Because school auditorium microphones are only permitted whenever a presenter has already lost their voice completely",
        "Because squeezing harder from the throat usually distracts listeners away from reading the bullet points on your slides",
      ],
      correct: 0,
    },
    reteach:
      "Imagine your communication setup as having a clean 'Room Switch' with two comfortable settings: Auditorium Mode and Table Mode. Auditorium Mode does NOT mean shouting from a tight throat—it means relaxed breath support, facing outward, leaning on mics/AAC speakers, and letting visuals carry key facts. Table Mode means switching the gear back down—moving closer, releasing projection, sipping water, and speaking or playing AAC at a comfortable nearby level. Flipping that switch intentionally saves energy in both rooms.",
    transfer: {
      setting: "leading a museum tour stop then chatting",
      prompt:
        "As a youth docent at a local nature center, you first welcome fifteen families gathered near an outdoor pond, then talk privately with one curious third grader beside the turtle tank. Which setup shift handles both moments comfortably?",
      choices: [
        "Keep projecting across the quiet indoor turtle gallery at full outdoor-pond volume so visitors in both rooms hear you",
        "Gather families close outdoors using steady breath or a mic/sign, then shift to easy partner volume indoors",
        "Whisper outdoors beside the pond spillway and shout right beside the glass tank",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which seventh grader demonstrates healthy, strain-free switching between performance projection and conversational communication?",
      choices: [
        "Uses tight yelling onstage and keeps yelling through every post-show lobby chat",
        "Turns down available stage microphones because serious performers are supposed to push their voices to reach the balcony",
        "Uses breath, placement, visuals, or mic/AAC boost for crowds, then dials back to relaxed volume or gain with partners",
      ],
      correct: 2,
      rubric: {
        what: "adjusting vocal, breath, spatial, or amplification/AAC setup cleanly between large-audience performance and close-range conversation without strain",
        notYet:
          "Relies on throat shouting for large rooms or keeps strained projection going during close partner conversations.",
        partly:
          "Chooses a healthy strategy for either performance or partner chat, needing a cue to adjust setup smoothly when switching between the two.",
        yes: "Flexibly adapts breath support, proximity, visuals, and mic/AAC amplification across large-group and one-on-one contexts while staying strain-free.",
      },
    },
  },

  "ccss.ela.7.sl.1": {
    materials:
      "researched source cards, peer-question bridge frames ('Your question about... connects to...', 'According to...'), and AAC/shared-note response boards",
    stimulus:
      "Grade 7 Civic Inquiry Excerpt — Municipal Bike Lanes vs. Bus Rapid Lanes\n• Peer Question (Devon): 'If Main Street only has room for one dedicated lane, how do we know whether a bus lane or a protected bike lane moves more commuters safely?'\n• Researched Source Card A (City Transit Audit, 2025): Main Street buses carry 1,850 riders per weekday morning, whereas current bike counts average 210 riders—though surveys show 400 more residents would bike if barriers existed.\n• Researched Source Card B (Neighborhood Safety Study): Painted bike lanes saw twice as many near-misses as concrete-curb protected lanes.",
    teach:
      "In Grade 7 discussions, strong participation moves up a level: you bring researched evidence to the table and weave it directly into the questions your classmates raise. Instead of reading your research notes in isolation, listen—or follow captions and shared docs—for the exact question a peer asks, then connect a relevant fact from your source to answer or extend their point. Whether you share via speech, AAC, sign, or typed group chat, anchoring your response in both your peer's question and a credible source elevates the whole conversation.",
    guided: {
      prompt:
        "Using the Main Street Transit Excerpt above, which response best connects a researched source directly to Devon's question about moving more commuters safely?",
      choices: [
        "'Answering Devon, the 2025 audit shows 1,850 bus riders vs. 210 cyclists (up to 610 with curbs), and curbs halve near-misses.'",
        "'I rode my bike past Main Street Saturday and spotted a neat sourdough bakery.'",
        "'Devon raised a pretty complicated street-width question, so let's skip Main Street transit and debate renovating the town pool instead.'",
      ],
      correct: 0,
      hint: "Choose the reply that explicitly addresses Devon's question using specific figures from the researched source cards.",
    },
    practice: {
      prompt:
        "During a seventh-grade science seminar on ocean microplastics, a peer asks whether synthetic fleece jackets actually shed fibers in home washers. You researched a university filtration study showing one fleece wash releases thousands of microfibers, and lint-catching bags trap about 80% of them. How do you connect your research?",
      choices: [
        "Keep your researched filtration card folded under your notebook because nobody mentioned the exact university study title",
        "Answer their question with the shedding study and extend the talk using the 80%-capture filter-bag finding",
        "Reply 'Fleece keeps hikers warm' without citing either the study or filter bags",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Drag each seventh-grade discussion turn into the bin that matches how well it links research to a peer's question.",
      pairs: [
        ["'Answering Priya's cost question, the DOE brief puts LED payback at 14 months.'", "Connects research directly to peer question bin"],
        ["'My article also talked about solar panels in Arizona, which are sunny.'", "Mentions source without answering peer's point bin"],
        ["'Extending Sam's safety point, the hospital report recorded 35% fewer collisions after crosswalk beacons.'", "Connects research directly to peer question bin"],
        ["'I totally agree with whatever Sam said, good job.'", "No source connection bin"],
      ],
    },
    check: {
      prompt:
        "In an English discussion of a dystopian short story, a peer asks why the town's archive burned old maps first. You brought a historical-context note explaining that controlling geography limits where citizens believe they can travel. Which move best weaves your source into the discussion?",
      choices: [
        "Read an unrelated paragraph about 1700s printing-press ink from your folder",
        "Remind the discussion circle that real-world historical context rarely connects to fictional middle-school short stories",
        "Link your note directly to their question: erasing maps restricts travel and imagination, mirroring the mayor",
      ],
      correct: 2,
    },
    reteach:
      "Think of Grade 7 group talk as plugging your research directly into a classmate's socket. Before sharing a fact you prepared, use a two-piece bridge (spoken, signed, typed, or via AAC): Piece 1 names your peer's specific question ('Connecting to Devon's question about...'), and Piece 2 delivers the exact source detail that answers or stretches their point ('...the 2025 audit found...'). That tiny bridge proves you are thinking WITH your peers rather than reciting notes at them.",
    transfer: {
      setting: "at a youth climate advisory roundtable",
      prompt:
        "At a city youth roundtable, a student from another middle school asks whether school rooftop gardens can survive dry August heat without wasting drinking water. You researched rainwater cisterns paired with drought-tolerant native herbs. How do you respond?",
      choices: [
        "Answer their August-water question directly with your researched cistern-fed native herb garden example",
        "Skip their water question and read a list of spring tulip colors instead",
        "Agree that August afternoons feel dry and steer the youth roundtable toward designing new sports team uniforms",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "In a seventh-grade history talk on the Erie Canal, a classmate asks: 'Did the canal help towns far west of New York, or only New York City?' Which contribution shows mature Grade 7 collaborative research use?",
      choices: [
        "Guess 'It probably helped lots of towns because it was long' with no source",
        "Answer with freight records showing Great Lakes grain shipping fell over 90%, boosting Midwest towns alongside New York",
        "Recite the exact opening year and engineering length of the Erie Canal without ever addressing whether western towns grew",
      ],
      correct: 1,
      rubric: {
        what: "bringing researched source evidence to a Grade 7 discussion and linking it directly to answer or extend a peer's question or point",
        notYet:
          "Shares personal guesses or isolated facts without connecting researched evidence to a classmate's question.",
        partly:
          "Brings a relevant researched fact to the discussion, needing a cue to link it explicitly to a peer's specific question or idea.",
        yes: "Seamlessly connects credible researched evidence to answer, test, or extend a peer's specific question in a Grade 7 discussion.",
      },
    },
  },

  "ccss.ela.7.sl.1a": {
    materials:
      "two-column Competing-Ideas Evidence Sheets, researched source slips, comparison-probe starter cards, and AAC/shared digital boards",
    stimulus:
      "Competing Proposals Evidence Sheet — Cutting School Energy Costs\n• Proposal A (LED Lighting Retrofit): Upfront cost $18,000; saves $11,000 per year; starts saving immediately across all 45 classrooms; payback in ~1.6 years.\n• Proposal B (Gym Rooftop Solar Array): Upfront cost $95,000; saves $16,000 per year; cuts daytime peak grid draw dramatically; payback in ~6 years plus 25-year panel lifespan.\n• Discussion Goal: Bring evidence that helps the group weigh BOTH proposals fairly rather than cherry-picking only one side.",
    teach:
      "In seventh-grade discussions, real issues almost always involve two thoughtful competing ideas—each with genuine strengths and genuine trade-offs. Coming prepared means selecting researched evidence that illuminates BOTH options on the same shared criteria (such as cost, timeline, fairness, or long-term impact), not hoarding facts for only your favorite side. Sharing comparative evidence—through speech, AAC, sign, or a shared table—helps the entire group probe assumptions and reach a sharper collective decision.",
    guided: {
      prompt:
        "Review the Energy-Costs Evidence Sheet above. Which prepared contribution uses evidence to help the group examine BOTH Proposal A and Proposal B side by side?",
      choices: [
        "'Rooftop solar arrays look sleek and modern on middle-school buildings, so our committee should skip looking at classroom lights.'",
        "'I printed an article about electric school buses for discussion today, even though it mentions neither LED lights nor rooftop solar.'",
        "'LEDs pay back in 1.6 years for $18,000, while solar costs $95,000 upfront yet saves $16,000 yearly for 25 years—which horizon matters most?'",
      ],
      correct: 2,
      hint: "Pick the evidence move that puts both proposals on the same yardstick (cost and payback horizon) and poses a reflective question.",
    },
    practice: {
      prompt:
        "Your seventh-grade social-studies class is comparing two plans to revive a small town's downtown: (1) turning an old factory into affordable apartments or (2) turning it into a weekend farmers market and arts center. Which prepared evidence note helps the group weigh both ideas?",
      choices: [
        "A county housing brief showing a 120-unit shortage alongside a market estimate of weekend foot traffic",
        "One glossy photograph of ripe strawberries at a summer farmers market with zero numbers on visitors, rent, or town needs",
        "Three printed pages of personal opinion essays claiming anyone supporting apartments must dislike neighborhood arts programs",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each prepared evidence slip for a debate on paper textbooks versus school tablets into the comparison-usefulness bin it fits.",
      pairs: [
        ["Battery replacement costs every 3 years alongside hardcover rebinding costs every 5 years", "Compares both competing ideas fairly bin"],
        ["A survey finding 72% of students prefer audio read-aloud access on tablets while 64% report fewer distractions on print", "Compares both competing ideas fairly bin"],
        ["One student's anecdote that their cousin dropped a tablet in a puddle once", "One-sided or thin anecdote bin"],
        ["An ad claiming digital tablets are 'the exciting wave of tomorrow!' with zero data", "One-sided or thin anecdote bin"],
      ],
    },
    check: {
      prompt:
        "During a science debate over removing an aging river dam versus repairing it for hydroelectricity, Marcus only favors removing the dam. Why should he STILL bring one verified fact about the dam's electricity output?",
      choices: [
        "So he can read an inaccurate kilowatt figure to throw off the repair team",
        "Addressing the competing side's strongest data lets the group weigh salmon recovery against lost power honestly",
        "Because seventh-grade speaking rubrics prohibit discussion members from holding any personal conclusion by the end",
      ],
      correct: 1,
    },
    reteach:
      "When you prepare evidence for a discussion with two competing ideas, build a tiny 'Same-Yardstick Card.' Write one shared criterion across the top—like Cost, Access, Safety, or Durability. Under Column A, write one verified fact for Idea A on that criterion; under Column B, write one verified fact for Idea B on that exact same criterion. Bringing a Same-Yardstick Card lets you contribute via voice, AAC, sign, or screen share and immediately turns opinion clashes into smart comparison.",
    transfer: {
      setting: "advising a youth sports league board",
      prompt:
        "A community soccer league is choosing between installing synthetic turf or upgrading natural grass drainage on Field 2. Which prepared evidence packet best helps the board compare the two options?",
      choices: [
        "A colorful sales flyer published solely by a synthetic-turf vendor promising zero field wear under any climate forever",
        "A list of famous European soccer stadiums unrelated to Field 2's drainage",
        "Side-by-side maintenance costs, rain cancellations per season, and summer heat readings for turf vs. grass",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A seventh-grade group compares two ways to cut hallway locker congestion: staggering dismissal bells by two minutes versus adding a second staircase route. Which prepared evidence move best supports comparing the two competing ideas?",
      choices: [
        "Share hall-monitor counts from both stairs beside bus-buffer times to weigh missed-bus risk against stairwell relief",
        "Declare early that staggered dismissal bells are obviously superior without checking afternoon school-bus departure rules",
        "Bring an architectural map of a neighboring middle school's outdoor track with zero hallway traffic counts attached",
      ],
      correct: 0,
      rubric: {
        what: "preparing comparative evidence from reading or research to help a discussion group weigh competing ideas fairly",
        notYet:
          "Brings only one-sided opinions or unrelated trivia without evidence that allows comparing the two competing options.",
        partly:
          "Prepares solid evidence for one competing idea, needing a cue to gather comparable evidence for the second option on a shared criterion.",
        yes: "Brings well-chosen comparative evidence across shared criteria and uses it to help the group examine trade-offs between competing ideas.",
      },
    },
  },

  "ccss.ela.7.sl.1b": {
    materials:
      "Grade 7 Group Progress Tracker boards (Done / In Progress / Open), accessible role cards, and collegial pacing check-in scripts",
    stimulus:
      "Grade 7 Group Progress Tracker — Watershed Exhibit Pitch (10 Minutes Left in Period)\n• Task 1 (Choose main claim): DONE — Lead: Maya (AAC/notes)\n• Task 2 (Verify 2 stream-data facts): DONE — Lead: Jonah (Source-Checker)\n• Task 3 (Draft 3-bullet visual layout): IN PROGRESS — Lead: Samira (Visual Lead)\n• Task 4 (Assign who presents each slide & run clarity check): OPEN — Lead: Devon (Progress & Access Lead)\nNorm Reminder: Keep check-ins calm, respectful, and inclusive of every teammate's pace and mode.",
    teach:
      "Setting a group goal at the start of a project is only half of collegial collaboration—in Grade 7, teams also track real-time progress while they talk so nothing essential gets stranded at the bell. Tracking progress calmly means glancing at your shared task list, naming what is already completed, spotting which role still needs backup, and reallocating effort inclusively without blaming or pressuring teammates. Every group member—using voice, AAC, a shared tablet checklist, or visual cards—can step in to run a helpful status check.",
    guided: {
      prompt:
        "Look at the Watershed Exhibit Progress Tracker above with 10 minutes left in class. Which check-in move best uses the group's roles and tracker to finish smoothly?",
      choices: [
        "Re-open Task 1 from zero and re-debate the main watershed claim for eight minutes even though Task 1 is marked DONE",
        "'Check-in: Tasks 1–2 are done and Samira is wrapping Task 3—can Maya and Jonah help Devon map presenters now?'",
        "Erase Task 4 off the board and improvise who presents each slide tomorrow",
      ],
      correct: 1,
      hint: "Notice which tasks are already complete (Tasks 1–2) and how those teammates can support the open Task 4 right now.",
    },
    practice: {
      prompt:
        "Halfway through a seventh-grade lab discussion, your team's Progress Tracker shows the data table is still blank because the Recorder is waiting for teammates to agree on units (centimeters vs. inches). What collegial adjustment unblocks the group?",
      choices: [
        "Blame the Recorder aloud for leaving the sheet empty while keeping the debate over poster borders going for ten minutes",
        "Let each teammate log whichever unit they prefer on loose scraps of paper",
        "Pause politely to pick centimeters together, confirm the Recorder has every reading, and update the tracker",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each in-discussion comment into either the Tracks Progress & Roles Constructively bin or the Stalls or Disrupts Team Progress bin.",
      pairs: [
        ["'We checked off our source list; next on our plan is picking two counterarguments.'", "Tracks Progress & Roles Constructively bin"],
        ["'Let's spend ten more minutes picking team nicknames before reading our prompt.'", "Stalls or Disrupts Team Progress bin"],
        ["'Since Andre finished citations, could he pair with Leo on the slide captions while I draft the closing?'", "Tracks Progress & Roles Constructively bin"],
        ["'Never mind our roles—I am just going to redo everyone else's part at home tonight.'", "Stalls or Disrupts Team Progress bin"],
      ],
    },
    check: {
      prompt:
        "In a group with one teammate who composes on an AAC device and another who manages a visual checklist, how should the Progress Lead run a mid-period status check?",
      choices: [
        "Show the shared checklist, review Done vs. Open items, pause for the AAC update, and confirm next steps",
        "Skip asking the AAC teammate for an update so the check-in ends right away",
        "Keep the milestone checklist closed inside a personal binder so only the Progress Lead knows which items remain open",
      ],
      correct: 0,
    },
    reteach:
      "Think of a Grade 7 progress check as a calm three-line dashboard update: (1) What is DONE? (celebrate progress so nobody repeats finished work), (2) What is OPEN? (spot the exact bottleneck or untouched milestone), and (3) Who can TEAM UP? (shift finished teammates to support open tasks respectfully). Keeping that tiny three-line dashboard visible on paper or a shared screen keeps every role accountable and protects inclusive turn-taking.",
    transfer: {
      setting: "organizing a middle-school film-club shoot",
      prompt:
        "With one afternoon left before filming a short documentary interview, your club's tracker shows interview questions are done and lighting is tested, yet nobody has confirmed the audio mic cable or backup captions plan. What should you say or display during the check-in?",
      choices: [
        "Spend the final club session rewriting the finished interview questions again",
        "'Questions and lighting are done; mic cable and caption backup are open—who can pair with me to wrap those?'",
        "Assume someone else on the crew will remember to pack the right mic cable tomorrow morning right before the guest arrives",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which seventh-grade team behavior best shows tracking progress toward goals and deadlines while honoring collegial roles?",
      choices: [
        "Looking at the shared project checklist for the very first time two minutes after the final turn-in deadline passes",
        "Handing all four remaining project milestones to one teammate while the rest of the table chats about weekend shows",
        "Reviewing the milestone board mid-talk, confirming done items, flagging open tasks, and sharing role support fairly",
      ],
      correct: 2,
      rubric: {
        what: "tracking group progress against shared goals and deadlines mid-discussion and adjusting accessible roles collegially",
        notYet:
          "Loses track of unfinished milestones during talk, repeats completed work, or leaves roles unbalanced without a progress check.",
        partly:
          "Notices one completed or remaining task on a tracker, needing a cue to invite teammates into re-balancing open steps.",
        yes: "Actively monitors shared milestones mid-discussion, names completed and remaining tasks clearly, and coordinates accessible roles respectfully to finish on time.",
      },
    },
  },

  "ccss.ela.7.sl.1c": {
    materials:
      "detail-drawing question stems, tangent-bridge cards ('That connects back to our main question because...', 'Before we follow that sidebar...'), and AAC/written anchor strips",
    stimulus:
      "Grade 7 Inquiry Transcript — Guiding Question: How do coastal wetlands reduce storm flooding?\n• Liam: 'Marsh grasses slow incoming waves and spongy peat soil soaks up surge water like a giant basin.'\n• Chloe (Tangent): 'Speaking of marshes, my uncle took me kayaking last July and a pelican landed right beside our cooler and stole a sandwich!'\n• Group Need: Acknowledge Chloe warmly without shaming her, draw out a useful detail if relevant, and bridge cleanly back to the storm-flooding question.",
    teach:
      "Middle-school discussions naturally drift onto fun side stories—a stolen sandwich, a favorite video game, or a weekend trip. Strong Grade 7 communicators do two things seamlessly: first, they ask targeted questions that draw out deeper detail when a peer shares something valuable; second, when talk drifts off course, they offer a respectful bridge observation that links the moment straight back to the group's guiding question—never snapping harshly at peers and never letting the tangent derail the whole period.",
    guided: {
      prompt:
        "Look at the Coastal Wetlands Transcript above right after Chloe shares her funny pelican story. Which response honors Chloe respectfully while bringing the talk straight back to the guiding question?",
      choices: [
        "'Ha, bold pelican! Did you spot thick marsh reeds there too? Liam, how much wave energy do those tall reeds absorb?'",
        "'Wait—what kind of sandwich did that pelican snatch? Let's spend the rest of science class ranking our top five lunch sandwiches!'",
        "'Chloe, nobody in this science group cares about your uncle's summer kayak trip, so please stop interrupting our talk.'",
      ],
      correct: 0,
      hint: "Choose the move that acknowledges Chloe warmly AND uses a smooth bridge to draw out more detail on the group's wetland question.",
    },
    practice: {
      prompt:
        "In a seventh-grade math talk on why a sample of 12 cafeteria students might misrepresent a 600-student middle school, Nadia says, 'Twelve is too small.' Which follow-up question best draws out deeper mathematical detail?",
      choices: [
        "'Do you usually prefer sitting near the bright courtyard windows or beside the vending area during sixth-period lunch?'",
        "'Can you unpack that—what happens if all 12 students sit at one sixth-grade table instead of spanning all grades?'",
        "'Okay, thanks for sharing your math opinion—does anybody at this table want to talk about gym class next?'",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each Grade 7 discussion comment into the functional bin it performs.",
      pairs: [
        ["'What specific evidence in paragraph three made you suspect the narrator was exaggerating?'", "Draws out useful detail bin"],
        ["'Cool story about your bike—to tie back to our transit question, how safe was that intersection?'", "Bridges tangent back to topic bin"],
        ["'Speaking of intersections, my dog always barks at delivery vans near our driveway!'", "Extends off-topic tangent bin"],
        ["'Before we switch topics, can we connect your observation back to how wetlands hold storm surge?'", "Bridges tangent back to topic bin"],
      ],
    },
    check: {
      prompt:
        "During an English circle analyzing how setting creates suspense, a peer starts recounting the entire plot of a scary movie they saw Friday. Which AAC or spoken bridge keeps the discussion collegial and focused?",
      choices: [
        "Stand up and walk out of the reading circle silently until the English teacher walks over to restart the group",
        "Ask fifteen follow-up questions about the movie's lead actors, theater snack prices, and weekend box-office totals",
        "'Sounds intense—what lighting or sound cue built suspense there, and how does it match chapter five's storm?'",
      ],
      correct: 2,
    },
    reteach:
      "Use the 'Acknowledge -> Link -> Ask' bridge whenever a group talk wanders or stays too shallow. First, Acknowledge your peer briefly so nobody feels shut down ('Great example!' or 'Good catch!'). Second, Link one thread back to the group's central guiding question ('Connecting that back to our flooding question...'). Third, Ask a crisp detail-drawing follow-up ('...what exact mechanism slows the water?'). Three gentle beats keep every voice respected and every minute on target.",
    transfer: {
      setting: "facilitating a youth library gaming night plan",
      prompt:
        "Planning an accessible library board-game night, a committee member drifts into debating which video-game console has the sharpest graphics. How do you bring the talk back to the committee's guiding question?",
      choices: [
        "'Crisp visuals matter—tying back to our game night, how do we pick tabletop games with large print and clear contrast?'",
        "Launch a twenty-minute committee survey comparing every member's favorite home console graphics card and controller layout",
        "Tell the committee member to step away from the planning table immediately for bringing up home video consoles",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "In a seventh-grade history talk asking why telegraph lines transformed 1850s news reporting, a peer notes, 'Messages moved faster,' and another peer jokes about modern phone emojis. Which single turn both draws out detail AND brings talk back on topic?",
      choices: [
        "Laugh loudly about modern phone emojis and spend the rest of the group block trading favorite chat stickers with the table",
        "'Emojis pack meaning nicely—tying back to the 1850s, how did getting telegraph news in minutes instead of weeks reshape newspapers?'",
        "Repeat the short phrase 'Messages moved faster' word for word across the table and snap your history notebook shut",
      ],
      correct: 1,
      rubric: {
        what: "asking detail-drawing questions and connecting comments respectfully back to the group's guiding topic when talk drifts",
        notYet:
          "Follows off-topic tangents away from the guiding question or cuts peers off harshly without reconnecting to the task.",
        partly:
          "Asks one relevant follow-up question or redirects a tangent, needing a cue to link the response clearly back to the central inquiry.",
        yes: "Consistently draws out concrete detail with targeted questions and bridges tangents back to the group's guiding question respectfully.",
      },
    },
  },

  "ccss.ela.7.sl.1d": {
    materials:
      "Viewpoint-Revision Log cards (My Starting View / New Info Shared / Warranted Update or Justified Hold), evidence-weighing checklists, and AAC/written reflection strips",
    stimulus:
      "Grade 7 Viewpoint-Revision Log — Later Middle-School Start Times\n• Your Initial Position: 'Moving middle school from 7:45 AM to 8:30 AM has zero downsides and should happen right away.'\n• New Verified Information Shared by a Peer: District transit records show our buses run elementary routes right after middle school—so shifting middle school later without adding buses would push elementary dismissal past 4:30 PM, complicating sibling childcare.\n• Reflection Goal: Acknowledge the new data honestly and explain whether it warrants adjusting your position (e.g., shifting to a nuanced view) or why your core view still holds.",
    teach:
      "Changing your mind—or refining your view—when someone brings solid new information is a sign of sharp thinking, not weakness. In Grade 7 discussions, strong thinkers track what happens to their own viewpoint as new facts enter the room. When a classmate shares credible new evidence, explicitly name that detail first ('Your bus-routing data showed me...'), then decide honestly whether the evidence warrants revising your stance, adding a new condition, or holding your core position for a clear stated reason.",
    guided: {
      prompt:
        "Review the Later Start Times Viewpoint-Revision Log above. After hearing the verified bus-routing and sibling-childcare data, which response best shows acknowledging new information and adjusting a view when warranted?",
      choices: [
        "'I already wrote down that later bells have zero downsides, so I am going to ignore the district bus schedule completely.'",
        "'Forget every teen sleep study we just read—let's flip all the way around and start middle school at 5:00 AM instead!'",
        "'Thanks for that bus data—I still back later starts for sleep, yet I'm updating my view to add staggered buses or childcare.'",
      ],
      correct: 2,
      hint: "Choose the reflection that explicitly names the peer's new fact and thoughtfully refines the overly sweeping 'zero downsides' stance.",
    },
    practice: {
      prompt:
        "During a science discussion, you initially argued that wind turbines kill more birds than buildings do. A peer presents verified wildlife-agency counts showing glass office windows cause hundreds of times more bird collisions than turbines. How should you respond?",
      choices: [
        "Acknowledge the agency counts openly and update your view to recognize glass collisions as the larger threat",
        "Insist your original estimate must remain correct simply because you voiced your guess first at the start of lab",
        "Act as if you never made the wind-turbine claim in the first place and quietly erase your opening line from the board",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Drag each response to new peer information into the reflection-quality bin it demonstrates.",
      pairs: [
        ["'Hearing the cost breakdown from Sofia shifts my view—I now favor phasing the gym floor over two years.'", "Acknowledges & warrants adjustment bin"],
        ["'I appreciate your anecdote about one rainy Tuesday, yet five years of rainfall data still support keeping our drainage plan.'", "Acknowledges & justifies holding view bin"],
        ["'I do not care what your report says; I made up my mind yesterday.'", "Dismisses new information bin"],
        ["'Your point about wheelchair ramp width made me revise our stage sketch to add two feet.'", "Acknowledges & warrants adjustment bin"],
      ],
    },
    check: {
      prompt:
        "Sometimes a peer shares new information that is interesting yet NOT strong enough to overturn well-supported evidence—like one unverified rumor contradicting a 300-student survey. What is the strongest Grade 7 move in that case?",
      choices: [
        "Flip your entire documented stance right away purely to avoid awkwardness, even though the rumor lacks real proof",
        "Acknowledge their point politely, explain why the 300-student survey outweighs a rumor, and name what data would shift you",
        "Tease your classmate publicly in front of the entire advisory group for mentioning an unverified hallway rumor",
      ],
      correct: 1,
    },
    reteach:
      "Updating your mind is like recalibrating a lab scale when you discover an extra weight sitting on the tray. Use a three-step reflection frame—spoken, signed, typed, or via AAC: (1) Name the new detail your classmate added ('When Maya shared...'), (2) Weigh its reliability ('...that verified budget figure matters because...'), and (3) Show what it did to your thinking ('...so I am revising my position to...' OR '...so my main view stays the same because...').",
    transfer: {
      setting: "deciding on a family-and-youth trail project",
      prompt:
        "At a park volunteer meeting, you initially voted for wooden trail signs because wood looks natural. A park ranger then shares maintenance logs showing damp creek-side wood rots within three winters, whereas recycled-plastic lumber lasts twenty years with a wood-grain finish. Which update models reflective thinking?",
      choices: [
        "Cast your final vote for untreated wood anyway because revising a first preference might look indecisive to other volunteers",
        "Leave the volunteer planning table immediately because the park ranger introduced logs that disagreed with your early idea",
        "'That three-winter rot log shifts my vote to wood-grain recycled lumber—same natural look without constant replacement.'",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which seventh-grade reflection best demonstrates acknowledging new peer information and adjusting a view when warranted?",
      choices: [
        "Names the peer's new fact, weighs its credibility, and clearly explains either a warranted update or reasoned hold",
        "Reverses their stated conclusion every single time another classmate speaks, whether or not solid evidence was offered",
        "Clings rigidly to their initial hypothesis on every class issue to project confidence, setting aside verified counter-data",
      ],
      correct: 0,
      rubric: {
        what: "explicitly acknowledging new information shared by others and explaining a warranted adjustment or reasoned continuation of one's own view",
        notYet:
          "Ignores credible new information to cling to an initial stance, or flips positions without explaining why.",
        partly:
          "Notes a new detail shared by a peer, needing a cue to articulate specifically how that detail alters or tests their original position.",
        yes: "Clearly names new information offered by peers, weighs its strength, and thoughtfully adjusts—or transparently justifies maintaining—their viewpoint.",
      },
    },
  },

  "ccss.ela.7.sl.2": {
    materials:
      "Dual-Media Case File on Urban Heat Islands (neighborhood thermal map + captioned city-forester interview), media-comparison Venn chart, and AAC/written analysis cards",
    stimulus:
      "Dual-Media Case File — Urban Heat Islands in Oakridge\n• Medium 1 (Satellite Thermal Map + Temperature Key): Shows summer afternoon pavement temps averaging 104°F in low-canopy industrial blocks versus 86°F in shaded tree-lined blocks just six blocks west.\n• Medium 2 (Captioned Audio Interview — City Forester Elena Vance): 'Planting street trees alone is not instant—saplings need three years of community watering budgets and soil trenches deep enough so roots do not crack sidewalks.'",
    teach:
      "In Grade 7, analyzing diverse media goes beyond simply listing what each source says—it asks you to compare HOW two different media clarify different dimensions of the same complex issue and judge where each format is most useful. A thermal map reveals spatial patterns and temperature gaps across whole neighborhoods at a single glance, while a captioned expert interview uncovers hidden timelines, budgets, and practical trade-offs that no map can measure. Knowing which medium illuminates which part of an issue makes you a sharper researcher and communicator.",
    guided: {
      prompt:
        "Compare the Satellite Thermal Map and the Captioned City Forester Interview in the Oakridge Case File above. How do the two media clarify different parts of the urban-heat issue?",
      choices: [
        "Both media present identical 104°F pavement readings across industrial blocks and neither mentions long-term upkeep",
        "The map shows WHERE heat spikes (an 18°F gap), while the interview explains multi-year watering and soil costs",
        "The forester's audio account disproves the satellite thermal map simply because street saplings take three years to establish",
      ],
      correct: 1,
      hint: "Contrast what the spatial visual map shows at a glance versus what the forester's spoken/captioned account reveals behind the scenes.",
    },
    practice: {
      prompt:
        "Suppose a student council committee asks which specific Oakridge blocks need emergency cooling mist stations FIRST this July. Between the two media in the Case File, which medium is most useful for that exact decision—and why?",
      choices: [
        "The forester's interview alone, because describing cracked sidewalks automatically pinpoints the hottest industrial blocks on a grid",
        "Neither source applies because spatial satellite maps and municipal interviews never guide local summer cooling budgets",
        "The thermal map, because its spatial heat key immediately pinpoints the 104°F low-canopy hotspot blocks",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Drag each analytical question about a seventh-grade topic (coastal lighthouse preservation) into the media-type bin best suited to answer it.",
      pairs: [
        ["How many feet of cliff eroded each decade from 1980 to 2020?", "Quantitative chart / data table bin"],
        ["Which side of the headland faces the steepest wave-cut drop?", "Aerial map / labeled diagram bin"],
        ["Why do local fishers consider the foghorn part of town identity?", "Captioned audio / oral interview bin"],
        ["How does the 2025 repair budget split across masonry versus electrical wiring?", "Quantitative chart / data table bin"],
      ],
    },
    check: {
      prompt:
        "Investigating youth sleep habits, your class reviews (A) a scatter plot showing bedtime versus morning alertness across 400 seventh graders and (B) a captioned video diary of one student balancing swim team and late homework. What is the key strength and limit of Medium B compared with Medium A?",
      choices: [
        "Medium B unpacks personal daily causes numbers hide, while Medium A proves the broad 400-student trend",
        "Medium B replaces the 400-student scatter plot altogether because one video diary proves every teen's evening schedule matches",
        "Medium A and Medium B carry minimal analytical value because neither format appears inside a printed classroom textbook",
      ],
      correct: 0,
    },
    reteach:
      "When comparing two media on the same issue, give each medium its own job description using two quick questions: 'What part of the main idea does Medium 1 make clearest?' and 'Where would Medium 1 leave a blind spot that Medium 2 fills?' Visual maps and charts excel at scale, trends, and geography; captioned spoken accounts excel at causes, human trade-offs, and lived constraints. Explaining both the strength AND the best-use moment of each medium hits Grade 7 rigor.",
    transfer: {
      setting: "evaluating a town bike-path proposal",
      prompt:
        "Before a town vote on paving an abandoned rail corridor, residents view (1) an elevation-and-crosswalk map of the corridor and (2) a captioned audio interview with a wheelchair athlete describing curb-cut obstacles. How does comparing both media clarify the proposal?",
      choices: [
        "The corridor elevation map makes the wheelchair athlete's real-world curb-cut feedback completely redundant for planners",
        "The map shows route grade and crossings, while the interview reveals curb-cut barriers affecting everyday access",
        "Both media sources prove abandoned rail lines can never be safely adapted into accessible neighborhood trails",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Analyzing declining monarch butterfly migrations, a seventh grader examines (1) a 20-year population line graph showing an 80% drop and (2) a captioned video clip of milkweed fields being cleared along highway edges. Which analysis best compares how the two media clarify the issue?",
      choices: [
        "Both media sources serve purely as decorative wildlife visuals without clarifying any quantitative shift or ecological driver",
        "Only the highway video clip explains anything useful because numerical line graphs never clarify living wildlife issues",
        "The graph shows the 20-year scale of the 80% drop, while the video clarifies a concrete habitat-loss cause",
      ],
      correct: 2,
      rubric: {
        what: "analyzing main ideas and details across two different media and explaining where each medium is most useful in clarifying an issue",
        notYet:
          "Describes only one medium or treats two distinct media as delivering the exact same type of detail.",
        partly:
          "Summarizes accurate details from two media formats, needing a cue to compare where each medium is uniquely useful.",
        yes: "Insightfully compares how two different media clarify distinct dimensions of an issue and explains precisely where each medium is most useful.",
      },
    },
  },

  "ccss.ela.7.sl.3": {
    materials:
      "Argument Evaluation Grid (Sound Reasoning? / Relevant Evidence? / Sufficient Evidence?), Saturday-Library speech transcript, and color-coded evaluation tokens",
    stimulus:
      "Speaker Argument Transcript — Keep the Public Library Open Until 7 PM on Saturdays\n• Main Claim: Our city library should extend Saturday closing time from 4 PM to 7 PM.\n• Reason 1: Circulation logs over six months show 190 patrons still checking out books or using study computers during the final 30 minutes before 4 PM every Saturday.\n• Reason 2: My cousin once saw a raccoon near the park benches across the street, which proves the library needs brighter lobby lamps.\n• Reason 3: One seventh grader told me after gym class that she loves reading mystery novels on Saturday evenings, proving all 4,000 middle schoolers want late hours.",
    teach:
      "In Grade 6, you separated claims WITH evidence from claims WITHOUT evidence. In Grade 7, you sharpen your lens to three tougher questions about a speaker's argument: (1) Is the reasoning SOUND (does the logic actually connect)? (2) Is the evidence RELEVANT (does it actually match the claim)? (3) Is the evidence SUFFICIENT (is there enough breadth and weight to support how big the claim is)? Applying those three checks—while listening or reading captions—lets you spot sneaky logic leaps and tiny-sample claims immediately.",
    guided: {
      prompt:
        "Examine all three reasons in the Saturday Library Speech Transcript above. Why does Reason 1 pass the Relevance and Sufficiency checks far better than Reason 3?",
      choices: [
        "Reason 1 cites six months of 190-patron logs, while Reason 3 stretches one friend's quote to 4,000 students",
        "Reason 1 is actually weaker because six months of library computer logs carry less weight than asking one peer after gym",
        "Reason 3 is stronger because mentioning mystery novels grabs teen listeners better than dry circulation statistics",
      ],
      correct: 0,
      hint: "Compare six months of documented Saturday patron counts against generalizing from one single student to 4,000 students.",
    },
    practice: {
      prompt:
        "Look closely at Reason 2 in the transcript ('My cousin once saw a raccoon near the park benches across the street, which proves the library needs brighter lobby lamps'). Which evaluation accurately pinpoints the flaw?",
      choices: [
        "Tightly relevant and sufficient municipal evidence proving why library staffing must extend until 7 PM on Saturdays",
        "Irrelevant and unsound: an outdoor raccoon sighting neither proves dim lobby lamps nor backs 7 PM closing",
        "Sound logical reasoning that simply requires two additional neighborhood raccoon sightings to prove Saturday hours",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Drag each argument flaw or strength from a seventh-grade debate on school composting into the exact evaluation-criterion bin it illustrates.",
      pairs: [
        ["Citing three months of weighed cafeteria fruit-scrap bins across all lunch waves", "Relevant & sufficient evidence bin"],
        ["Claiming all 800 students want a garden after asking only two friends in homeroom", "Insufficient sample size bin"],
        ["Bringing up football stadium parking fees during a talk about cafeteria compost bins", "Irrelevant evidence bin"],
        ["Assuming composting eliminates plastic-wrapper litter even though plastic cannot compost", "Unsound reasoning leap bin"],
      ],
    },
    check: {
      prompt:
        "A speaker argues that the middle school should purchase 30 adaptive desk-height stools for science labs. She offers ONE relevant fact: 'Three students with back fatigue reported feeling steadier during our two-day stool pilot.' What fair Grade 7 judgment should a critical listener make?",
      choices: [
        "Dismiss the three-student pilot report as wholly irrelevant to adaptive science-lab seating ergonomics",
        "Conclude that three students over two days already provides exhaustive proof to spend the full furniture budget today",
        "Relevant and sound direction, yet insufficient alone—ask for a longer, broader pilot plus cost comparisons",
      ],
      correct: 2,
    },
    reteach:
      "Run every spoken argument through the three-gate 'R-S-S Filter': Gate 1 — Relevant? (Does this fact actually connect to THIS claim, or is it a random raccoon?) Gate 2 — Sound? (Does the cause-and-effect link make logical sense, without jumping to an unrelated conclusion?) Gate 3 — Sufficient? (Is the sample big and steady enough to carry the size of the claim, or is it one friend speaking for 4,000 people?) Naming WHICH gate an argument clears or trips on gives you razor-sharp critical listening.",
    transfer: {
      setting: "listening to a podcast product review",
      prompt:
        "On a tech podcast, a host claims a new pair of budget headphones is 'indestructible for middle-school backpacks' because he dropped them once onto a soft bedroom rug and they still played music. Which evaluation hits the exact weakness?",
      choices: [
        "Relevant to durability yet insufficient and unsound: one soft-rug drop does not test heavy textbooks or tile floors",
        "One drop onto a bedroom rug supplies completely sufficient testing because carpet and hallway tile exert identical impact",
        "The podcast host's durability drop test is wholly irrelevant because tech reviewers should never discuss school backpacks",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A seventh grader hears a speech arguing the town should build a skate park: 'Emergency calls for street-skating collisions dropped 40% in three nearby towns after they opened parks, plus my neighbor's dog loves watching skateboards.' Which evaluation accurately assesses the speaker's reasoning and evidence?",
      choices: [
        "Reject the entire skate-park proposal immediately because mentioning a neighbor's dog invalidates the three-town safety study",
        "Separate them: the three-town 40% collision drop is sound, relevant safety evidence, while the dog detail is irrelevant",
        "Weigh both observations as equally strong municipal proof confirming the town must break ground on the park tomorrow",
      ],
      correct: 1,
      rubric: {
        what: "delineating a speaker's argument and judging the soundness of reasoning alongside the relevance and sufficiency of evidence",
        notYet:
          "Agrees or disagrees with a speaker's conclusion without checking whether reasons are sound, relevant, or backed by sufficient evidence.",
        partly:
          "Spots one weak or strong piece of evidence, needing a cue to distinguish specifically among soundness, relevance, and sufficiency.",
        yes: "Clearly lays out a speaker's argument and evaluates each reason accurately for logical soundness, relevance to the claim, and sufficiency of evidence.",
      },
    },
  },

  "ccss.ela.7.sl.4.delivery": {
    materials:
      "Audience-Cue Delivery Plan cards (Signpost Phrases, Visual Callouts, Deliberate Pause Marks, Accessible Connection Cues), sample seventh-grade findings script, and AAC/caption setup cards",
    stimulus:
      "Audience-Cue Delivery Plan — Findings on School Acoustic Panels\n• Key Finding to Spotlight: Installing felt wall panels cut cafeteria echo time in half (from 2.6 seconds to 1.2 seconds), making group conversations noticeably clearer.\n• Accessible Delivery Cues (Choose What Works for You):\n  1) Structural Signpost: 'Here is the single number I want you to remember...'\n  2) Intentional Pause: Pause 1–2 beats right before and after 'cut echo time in half'.\n  3) Visual Anchor: Highlight '2.6s -> 1.2s' in large high-contrast type and gesture/point toward it.\n  4) Inclusive Presence: Face the audience or visual display comfortably (direct eye contact is optional—looking toward the room, captions, or AAC screen works equally well) with clear volume, mic, or AAC output.",
    teach:
      "Even brilliant seventh-grade research disappears if every sentence sounds identical and flat—listeners need unmistakable cues showing WHICH point is the centerpiece. Highlighting key findings never requires forcing uncomfortable eye contact or mimicking someone else's speaking style. Instead, combine the cues that fit YOU: verbal or AAC signposts ('Our main takeaway is...'), a deliberate half-second pause right before a crucial number, pointing toward a clean bold visual callout, and choosing comfortable audible volume, a microphone, sign, or synced captions so everyone in the room catches what matters most.",
    guided: {
      prompt:
        "Review the Acoustic Panels Delivery Plan above. Which delivery combination best ensures listeners immediately pick out the core '2.6s -> 1.2s' finding?",
      choices: [
        "Tuck '2.6s to 1.2s' inside a dense 90-word paragraph on the slide and read straight through without any beat or pause",
        "Lock rigid eye contact onto one classmate in row one while speaking softly off to the side of the room microphone",
        "Use a signpost, pause briefly, point to bold '2.6s -> 1.2s', and deliver clearly via voice, mic, or AAC",
      ],
      correct: 2,
      hint: "Look for stacked emphasis cues—a signpost, a calm pause, and a clean visual callout—delivered in a comfortable, accessible mode.",
    },
    practice: {
      prompt:
        "Kai feels much more focused looking toward his display board and using his AAC readout with synced captions than making direct eye contact with thirty classmates. How can Kai still create strong audience connection and clear emphasis?",
      choices: [
        "Face forward comfortably, trigger signpost cues, pause on key results, and point to chart highlights",
        "Stand behind the projector cart with his back turned away from the class so nobody can follow his slides or captions",
        "Force himself into unbroken eye contact with every row even when it disrupts his concentration and causes missed slides",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Drag each seventh-grade presentation habit into either the Spotlights Key Findings Effectively bin or the Masks Key Findings bin.",
      pairs: [
        ["Pausing one steady beat after announcing the headline result", "Spotlights Key Findings Effectively bin"],
        ["Reading twelve minor background dates with the exact same flat flow as the main claim", "Masks Key Findings bin"],
        ["Using a signpost phrase ('The big surprise in our data was...') paired with a bold slide callout", "Spotlights Key Findings Effectively bin"],
        ["Cramming every word of the spoken script onto one tiny wall of text with no focal point", "Masks Key Findings bin"],
      ],
    },
    check: {
      prompt:
        "Halfway through a seventh-grade presentation on local bridge repairs, you realize three listeners near the back are squinting at a busy slide. Which on-the-spot delivery cue brings their focus straight to your main finding?",
      choices: [
        "Click straight ahead through five more crowded slides without checking room volume or clarifying which number matters",
        "Pause, check mic/AAC volume, signpost your key finding, and point directly to the single proving figure",
        "Halt the entire bridge briefing and ask every student in the back row to carry their desks onto the front stage",
      ],
      correct: 1,
    },
    reteach:
      "Think of audience emphasis like using a highlighter pen on a textbook page: if you highlight every single word, nothing stands out—if you highlight just the three key findings, every eye snaps straight to them. Pick two or three spotlight cues that feel authentic to your body and communication mode: a signpost opener, a calm beat of pause, a pointer toward a clean bold visual, or a crisp AAC/captioned summary banner. Together, those cues guide listeners effortlessly to what counts.",
    transfer: {
      setting: "pitching a neighborhood mural design",
      prompt:
        "Presenting your team's community-mural pitch to a local parks committee, you want them to notice one crucial fact: weatherproof mineral paint lasts 20 years without peeling. Which delivery plan makes that point unforgettable?",
      choices: [
        "Toss out the 20-year durability remark softly as a side comment while noisily shuffling paint swatches across the table",
        "Spend four full minutes outlining the medieval history of hog-bristle paintbrushes while leaving paint lifespan unmentioned",
        "Show a clean '20-Year Mineral Paint' card, add a signpost and pause, and share via your preferred mode",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which seventh-grade presentation strategy best shows focused emphasis on salient points using inclusive, learner-chosen delivery cues?",
      choices: [
        "Trims clutter to stress salient findings via signposts, pauses, bold visuals, and comfortable voice, captions, or AAC",
        "Grades presentation success purely by timing continuous eye contact while ignoring whether listeners grasped the main claim",
        "Reads a three-page research essay word for word in one unbroken stream without any visual headers or verbal signposts",
      ],
      correct: 0,
      rubric: {
        what: "presenting claims and findings in a focused way that highlights salient points using effective, accessible delivery cues suited to the learner",
        notYet:
          "Delivers main claims and minor details identically without pauses, signposts, or visual emphasis so key takeaways blend together.",
        partly:
          "Identifies the main finding to stress, needing a cue to pair a verbal/AAC signpost or pause with a clean visual anchor.",
        yes: "Focuses presentation cleanly on key findings and uses intentional, learner-accessible cues—signposts, pauses, visuals, and clear volume/AAC/captions—so audiences notice what matters most.",
      },
    },
  },

  "ccss.ela.7.sl.5": {
    materials:
      "Slide-Deck Storyboard cards (Finding Slot + Matched Media Slot), freshwater-mussel data charts, captioned video-clip cards, and placement checklists",
    stimulus:
      "Grade 7 Slide-Deck Storyboard — How Freshwater Mussels Filter River Water\n• Finding 1: A single adult mussel filters up to 15 gallons of cloudy river water per day.\n• Finding 2: Side-by-side tank tests show turbid water turns clear within 90 minutes when live mussels are present.\n• Finding 3: Sediment dredging near bridges caused local mussel beds to shrink by 45% since 2010.\nAvailable Media Pieces: (A) Captioned 8-second time-lapse video of two fish tanks clearing over 90 minutes; (B) Bar graph of mussel-bed coverage from 2010 to 2025; (C) Visual icon comparing one mussel beside fifteen 1-gallon milk jugs.",
    teach:
      "Having great graphics, charts, or short video clips is not enough—WHERE you place each media component inside your presentation determines whether it clarifies your finding or confuses your audience. Dumping all your photos onto a 'Gallery Slide' at the very end forces listeners to play memory match ten slides too late. Placing each visual display or captioned media clip right beside the exact finding it proves turns your presentation into a tight, effortless chain of claim and proof.",
    guided: {
      prompt:
        "Look at the Freshwater Mussel Storyboard above. Which placement pairs each finding with the exact media component that clarifies and stresses it?",
      choices: [
        "Group all three media files as tiny thumbnails on Slide 1 and leave Findings 1, 2, and 3 as plain text-only pages",
        "Pair the 15-gallon graphic with Finding 1, the 90-minute tank clip with Finding 2, and the bar graph with Finding 3",
        "Place the 2010–2025 coverage bar graph beside Finding 1 and hold back the 90-minute tank video until after Q&A wraps",
      ],
      correct: 1,
      hint: "Match each specific claim—daily volume (15 gal), visible clearing (90 min), and long-term bed decline (45%)—directly to the medium built to prove it.",
    },
    practice: {
      prompt:
        "In a seventh-grade presentation on earthquake-resistant buildings, Maya's Slide 3 claims that base-isolation rubber pads cut top-floor swaying in half. Where should she place her 6-second captioned shake-table clip showing a padded model versus a rigid model?",
      choices: [
        "On the opening Title Slide before she has introduced earthquakes, rigid foundations, or base-isolation rubber pads",
        "Tucked onto a hidden appendix slide at the very end labeled 'Bonus Engineering Clips If Time Remains'",
        "Directly on Slide 3 beside her base-isolation claim so listeners see proof right as she states it",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each seventh-grade presentation finding to the multimedia placement that clarifies it right where needed.",
      pairs: [
        ["Finding: 'Acoustic tiles cut echo decay from 2.6s to 1.2s.'", "Paired immediately with captioned before/after audio & bar chart bin"],
        ["Finding: 'Wheelchair ramp slopes must stay at 1:12 or gentler.'", "Paired immediately with labeled ramp-ratio diagram bin"],
        ["Finding: 'Native prairie roots reach 10 feet deeper than lawn grass.'", "Paired immediately with side-by-side root-depth scale visual bin"],
        ["Finding: 'School solar output peaks between 11 AM and 2 PM.'", "Paired immediately with captioned before/after audio & bar chart bin"],
      ],
    },
    check: {
      prompt:
        "Reviewing a classmate's draft slides on medieval aqueduct arches, you see a great labeled arch-force diagram placed on Slide 2 (Title & Team Names) while the actual explanation of arch weight transfer does not happen until Slide 6. What constructive revision should you suggest?",
      choices: [
        "Move the labeled arch-force diagram onto Slide 6 right beside the weight-transfer finding",
        "Delete the labeled physics diagram altogether because force-arrow graphics make history slides look overly technical",
        "Leave the arch diagram sitting on Slide 2 and remind listeners to picture it mentally once Slide 6 finally arrives",
      ],
      correct: 0,
    },
    reteach:
      "Follow the 'Neighbor Rule' for presentation multimedia: every chart, labeled diagram, or captioned clip must live right next door to the single finding it illuminates—never stranded on a title page or dumped into a final scrapbook slide. When checking your storyboard, point to each media piece and ask: 'Which exact sentence on THIS slide does this graphic or clip clarify?' If it belongs to a different slide's finding, move it right next to its true partner.",
    transfer: {
      setting: "designing a community science-museum kiosk",
      prompt:
        "Helping design a 3-panel touch kiosk on local honeybee waggle dances, Panel 2 explains how the angle of the bee's dance signals direction relative to the sun. Where does the short captioned compass-angle animation belong?",
      choices: [
        "On Panel 1 beside the community science museum's daily admission hours and lobby restroom directory",
        "Inside Panel 2 beside the dance-angle text so visitors link sun angle to bee path right away",
        "On Panel 3 directly underneath the gift-shop honey jar prices and neighborhood membership sign-up code",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which seventh-grade storyboard revision best demonstrates strategic placement of visual displays and multimedia to stress key findings?",
      choices: [
        "Assembling six unrelated stock clips into an opening montage slide before introducing the core research question",
        "Stripping out every chart and captioned clip so the entire slide deck consists solely of monochrome text bullets",
        "Pairing each key finding directly with its matching labeled visual or brief captioned clip on the same slide",
      ],
      correct: 2,
      rubric: {
        what: "placing visual displays and accessible multimedia directly beside the specific claims and findings they clarify and emphasize",
        notYet:
          "Groups media arbitrarily at the start or end of a presentation or pairs visuals with unrelated findings.",
        partly:
          "Selects relevant multimedia components, needing a cue to relocate a display or clip directly beside the exact finding it supports.",
        yes: "Strategically integrates labeled displays and accessible multimedia directly next to their matching findings to clarify and emphasize key points.",
      },
    },
  },

  "ccss.ela.7.sl.6": {
    materials:
      "Audience-Adaptation Draft Pairs (Incoming 5th-Grade Visitors vs. District STEM Panel), technical-detail sliders, register-check cards, and AAC/written revision templates",
    stimulus:
      "Audience-Adaptation Draft Pair — Explaining a Grade 7 Ultrasonic Sensor Rover\n• Core Point (Must Stay Identical): Our rover stops 15 cm before an obstacle because its ultrasonic sensor bounces high-pitched sound waves off objects and measures the return time.\n• Draft A (For Visiting 5th Graders): 'Think of our rover like a bat: it sends out tiny sound clicks you cannot hear, listens for the bounce-back, and hits the brakes about half a ruler away from any wall!'\n• Draft B (For Formal District STEM Judges): 'Our autonomous prototype uses an ultrasonic transducer to emit high-frequency pulses and calculate return latency, triggering a braking command at a 15-centimeter threshold.'\nKey Principle: Adjusting formality and technical detail for each listener respects your audience while keeping your core scientific truth intact—and honors casual/home talk as completely valid in everyday spaces.",
    teach:
      "In Grade 7, adapting your communication for a new listener means tuning TWO dials at once—not just formality, but also the level of technical detail your new audience needs. When you explain a robotics sensor or a historical cause to visiting fifth graders, everyday comparisons and friendly phrasing make your idea click without talking down to them. When you share that exact same finding with a formal STEM judging panel or town council, formal English and precise technical terms show command of the subject—while your casual register and home dialect remain equally respected in community and peer life.",
    guided: {
      prompt:
        "Compare Draft A (5th-Grade Visitors) and Draft B (District STEM Judges) in the Rover Adaptation Pair above. What stayed faithful across both drafts, and what deliberately adjusted?",
      choices: [
        "The sound-wave 15 cm stop stayed identical while register and technical depth ('transducer' vs. 'like a bat') shifted",
        "Draft A altered the rover's sensor from ultrasonic sound waves to LED headlights so visiting fifth graders enjoyed it more",
        "Draft B deleted the 15-centimeter braking distance because formal engineering panels favor general estimates over numbers",
      ],
      correct: 0,
      hint: "Verify that the underlying science remained 100% consistent while formality AND technical depth shifted cleanly to fit each listener.",
    },
    practice: {
      prompt:
        "You already wrote a formal seventh-grade report line for your science teacher: 'Elevated nitrate runoff accelerated algal blooms, depleting dissolved oxygen needed by benthic fish.' Now you need to explain the exact same finding to a younger sibling's fourth-grade nature club. Which revision keeps the science accurate while tuning wording and detail?",
      choices: [
        "'Elevated nitrate runoff accelerated algal blooms, depleting dissolved oxygen needed by benthic fish—just memorize those exact words.'",
        "'Extra lawn fertilizer washed into the creek, fueling thick algae that used up the oxygen fish breathe.'",
        "'Green creek plants look really neat in sunlight and tiny minnows love darting around smooth colorful river stones.'",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each revised explanation of the same school-budget finding into the audience-fit bin it matches best.",
      pairs: [
        ["'Based on our three-month audit, shifting to refillable soap dispensers lowers annual custodial supply expenses by 28%.'", "Formal school-board audience bin"],
        ["'Refilling the big soap bottles instead of tossing tiny plastic ones saves the school over a quarter of its soap money!'", "Younger-student / casual showcase bin"],
        ["'We recommend piloting refillable units across both main restrooms during the fall semester to verify projected savings.'", "Formal school-board audience bin"],
        ["'Hey, switching to refill jugs cuts way back on trash and keeps extra cash in our school supply jar!'", "Younger-student / casual showcase bin"],
      ],
    },
    check: {
      prompt:
        "Revising a casual peer explanation ('The bridge cables kinda stretched out when we piled on heavy bricks, so the middle dipped') for a formal engineering-fair rubric, which revision preserves the exact finding in clear formal English?",
      choices: [
        "'Yo judges, our bridge cables totally stretched and sagged when we piled all those crazy heavy bricks in the middle.'",
        "'Our scale suspension bridge supported unlimited brick loads with zero measurable cable movement across every trial.'",
        "'Under heavy brick loads, tension slightly elongated the cables, causing measurable center-span sag.'",
      ],
      correct: 2,
    },
    reteach:
      "Think of revising an explanation for a new listener as setting two sliders on a mixing board while locking the Center Pin. The locked Center Pin is your CORE POINT—never distort facts or dumb down truth. Slider 1 tunes Formality (casual warmth for peers/kids vs. formal public English for panels/officials). Slider 2 tunes Technical Detail (accessible analogies like 'half a ruler' vs. exact disciplinary terms like '15-centimeter threshold'). Delivering the right mix via voice, AAC, sign, or writing shows true Grade 7 communication range.",
    transfer: {
      setting: "briefing a city parks safety supervisor",
      prompt:
        "Earlier, you told a friend in casual talk: 'That creek bridge plank wobbles super weird by the rail, somebody's gonna trip.' Now you need to leave a concise formal report (spoken, written, or via AAC) for the city parks maintenance supervisor. Which adaptation fits best?",
      choices: [
        "'A loose plank near the north creek-bridge rail shifts underfoot and creates a tripping hazard.'",
        "'Hey parks supervisor, that wooden creek bridge board is mega sketchy by the rail and wobbles like crazy.'",
        "'The neighborhood park creek has really lovely green willow trees arching right over the wooden footbridge.'",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A seventh grader adapts a formal lab conclusion—'Increasing ramp inclination elevated kinetic energy upon impact, expanding marble-displacement distance'—for visiting fifth graders as 'Making the ramp steeper gave the rolling marble more motion energy, so it pushed the cup farther.' Why is this adaptation effective?",
      choices: [
        "It strips out the physical concept of motion energy altogether so fifth graders never encounter science vocabulary",
        "It keeps the exact cause-and-effect chain intact while tuning formality and vocabulary for fifth graders",
        "It proves formal academic English is unnecessary because informal language works identically in every public setting",
      ],
      correct: 1,
      rubric: {
        what: "revising an explanation's formal wording and level of technical detail for a new audience while preserving the exact core point",
        notYet:
          "Keeps identical jargon or slang across mismatched audiences, or alters the core factual point during revision.",
        partly:
          "Adjusts either formality or one technical phrase for a new listener, needing a cue to check that both detail density and core meaning remain well aligned.",
        yes: "Skillfully adapts both register and technical detail density for distinct audiences while keeping the core finding completely accurate and respecting all registers.",
      },
    },
  },
};
