/**
 * Wave 3 lesson sources — Grade 8 Speech and Communication (Echo).
 * Covers all 17 Grade 8 skills in `k12w2-speech-k-8`.
 *
 * SLP-grounded, neurodiversity-affirming authoring commitments (R11–R15):
 *   - Spoken speech quality, accent, home dialect, vocal pitch shifts, or fluency
 *     smoothness is never graded or scored digitally; every digital task evaluates
 *     auditory/phonological awareness, AAC conversation and presentation planning,
 *     self-advocacy/accommodation planning, vocal-comfort awareness, or Grade 8
 *     pragmatic, receptive, and expressive discourse strategy recognition. Live
 *     spoken production requires credentialed SLP observation.
 *   - Voice, AAC devices, communication boards, sign, typing, written notes, live
 *     captions, pointing, eye gaze, switch scan, and choosing to pass are honored
 *     equally across every lesson.
 *   - Articulation/phonology/intelligibility/repair skills include explicit
 *     `targetPhonemes` in standard slash notation, and every `sort` task uses
 *     clean category-bin pairs compiled to interactive `drag_drop` sorting.
 *   - Teen-respectful Grade 8 voice (ages 13–14): authentic seminars, labs,
 *     student government, civic hearings, robotics and theater crews, transit and
 *     community interactions — zero baby talk and zero timed/speed-scored wording.
 */
export const lessons = {
  // ═══════════════════════════════ GRADE 8 ═══════════════════════════════

  "aivo.speech.8.enter-conversations": {
    materials:
      "an AAC device or communication board with attention-alert chimes, entry openers ('Quick add-on', 'Hold on—I have a thought'), a switch or visual hand-signal card, and a group chat transcript",
    stimulus:
      "Grade 8 Hallway Lunch-Table Exchange\n• Devon: 'Wait, did Ms. Patel say the robotics scrimmage moved to Oakridge High, or are we still hosting in our gym?'\n• Talia: 'Oakridge High, because our gym floor is getting refinished that Saturday—[brief natural pause as both glance at their schedules]'\n• Accessible Entry Toolkit: (1) Audible AAC alert chime or subtle raised-hand/light signal, (2) Short floor-holding phrase ('Excuse me, quick add-on'), (3) On-topic message delivered once listeners orient toward you.",
    teach:
      "Joining a fast-moving eighth-grade conversation can feel tricky when classmates bounce ideas back and forth with almost no silent gap. Using an AAC device, switch scan, communication board, or visual signal, you do not have to wait forever on the sidelines or cut across someone mid-sentence. Watch or listen for a natural boundary—such as the end of a question, a shift in eye gaze, or a short pause after a thought finishes—then send a clear attention cue like a polite alert tone, raised hand, or short opener ('Quick add-on about the scrimmage'). Once peers turn toward your display or speaker, share your prepared or freshly built point cleanly.",
    guided: {
      prompt:
        "In the lunch-table exchange above, you know the robotics coach already reserved a district activity bus to Oakridge High. What is the smoothest way to enter the conversation using AAC or an accessible signal?",
      choices: [
        "Trigger a brief chime or raised hand at Talia's natural pause, play 'Quick add-on,' and share your bus update once they turn",
        "Play your full bus update at maximum speaker volume right inside Devon's opening sentence before either classmate notices you",
        "Keep the bus update typed silently on screen through all of lunch and bring it up only after everyone leaves the cafeteria",
      ],
      correct: 0,
      hint: "Pair an attention signal with the natural pause after Talia finishes her sentence so both classmates orient before your message plays.",
    },
    practice: {
      prompt:
        "During an eighth-grade science table debrief, two lab partners finish comparing pH readings and pause while glancing at the beaker chart. Which AAC entry move secures a turn respectfully without losing the group's thread?",
      choices: [
        "Place your tablet face down on the lab bench and wait silently until dismissal to email your pH measurement to the teacher",
        "Send a brief attention cue like 'Hold on, I tested strip four' at the pause, then share or display your exact pH comparison",
        "Trigger three unrelated social greetings in a row while your lab partner is halfway through reading a beaker measurement aloud",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Drag each conversation-entry move into the bin showing whether it creates a clear, well-timed entry or creates a timing barrier.",
      pairs: [
        ["Activating a brief AAC chime and 'Quick thought' right after a speaker finishes a question", "Clear, well-timed entry bin"],
        ["Launching a long message while a classmate is mid-sentence facing the opposite way", "Timing or attention barrier bin"],
        ["Using a switch-activated desk light plus 'Adding to that' during a topic pause", "Clear, well-timed entry bin"],
        ["Holding an unplayed message in silence until the group has moved three topics ahead", "Timing or attention barrier bin"],
      ],
    },
    check: {
      prompt:
        "At a noisy eighth-grade drama-crew table, two lighting designers do not hear your quiet AAC chime the first time. Which follow-up adjustment best gets their attention respectfully?",
      choices: [
        "Mute your device speaker immediately and drop your lighting suggestion so you never have to signal anyone a second time",
        "Tap the exact same faint chime ten times in a row while staring down at the table without checking if either designer noticed",
        "Pair a visible wave or light tap on the table edge with a clearer 'Excuse me, lighting cue' once their sentence wraps up",
      ],
      correct: 2,
    },
    reteach:
      "Think of entering an ongoing teen conversation like merging onto a busy avenue: you signal first, spot a clean gap, and then pull smoothly into the lane. Your signal can be an AAC alert tone, a raised hand, a switch-triggered light, or a short opener button such as 'Excuse me, I want to add on.' Your gap is the moment a speaker completes a sentence or pauses for reactions. Signaling at that gap lets peers pause and look toward your screen, voice, or sign so your contribution actually lands.",
    transfer: {
      setting: "at a neighborhood youth board",
      prompt:
        "During a Saturday neighborhood youth-council huddle, three teens pause after debating where to place bike racks at the park. You use a switch-scanned AAC tablet and know the north entrance stays lit at dusk. How do you step into the huddle cleanly?",
      choices: [
        "Use your switch to trigger 'Hold on, quick point' at the pause, wait for heads to turn, and share the north-entrance lighting",
        "Stay quiet until everyone packs up their clipboards and exits the park before showing your lighting note to the empty bench",
        "Fire a loud siren sound effect while the student facilitator is halfway through reading the park map dimensions to the circle",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which eighth-grade strategy demonstrates confident, respectful conversation entry when joining classmates who are already mid-discussion?",
      choices: [
        "Waiting for classmates to read your facial expression across the table so you never need to send an attention cue or opener",
        "Spotting a natural sentence pause, sending a clear audible or visual signal, confirming listeners oriented, and adding your point",
        "Playing a chime after every third word a classmate speaks regardless of whether they are still midway through an explanation",
      ],
      correct: 1,
      rubric: {
        what: "using an attention alert, phrase, or visual cue to join an ongoing conversation at an appropriate pause and deliver an on-topic message",
        notYet:
          "Plays messages mid-sentence without signaling listeners or remains silent past multiple natural pauses without attempting an entry cue.",
        partly:
          "Uses an attention cue or waits for a pause on one turn, needing support to pair listener orientation with a timely on-topic follow-up.",
        yes: "Consistently spots natural conversational boundaries, gets listener attention via AAC alert, phrase, or visual signal, and adds a relevant point cleanly.",
      },
    },
  },

  "aivo.speech.8.present-with-device": {
    materials:
      "an AAC device or speech-generating tablet loaded with segmented presentation buttons, slide deck or poster cues, an audience pacing card ('Play -> Pause 2 beats -> Advance visual'), and live captions",
    stimulus:
      "Grade 8 AAC Presentation Run-Sheet — School Rain-Garden Proposal\n• Segment 1 (Opening): 'Our eighth-grade ecology team measured runoff beside the north parking lot after three spring storms.' -> [Pause + show runoff photo]\n• Segment 2 (Evidence): 'Over forty gallons pooled near the walkway each hour, pushing mud across the accessible ramp.' -> [Pause + point to chart bar]\n• Segment 3 (Proposal): 'Planting a twelve-foot native rain garden catches that runoff before it reaches concrete.' -> [Pause + scan room for nods]\n• Utility Buttons Always Visible: 'Next slide please' | 'Let me replay that part' | 'Give me a moment to type an answer'",
    teach:
      "Delivering a class presentation from prepared AAC messages works best when you treat playback like conducting a room rather than clicking a playlist on autoplay. Listeners need brief pockets of silence between recorded or synthesized chunks to absorb numbers, scan a slide or diagram, and catch up with synthesized speech cadence. Before presenting, break your talk into short, single-idea segments paired with clear slide or visual cues. Between segments, leave an intentional pause, check the room or caption screen, and keep quick utility buttons ready to replay a line or buy composing time during Q&A.",
    guided: {
      prompt:
        "Review the Rain-Garden Presentation Run-Sheet above. Why is splitting the talk into three distinct AAC segments with intentional pauses more effective than storing the entire speech inside one continuous mega-button?",
      choices: [
        "AAC tablets delete any saved presentation button automatically whenever its stored script passes twenty words of text",
        "Eighth-grade classroom rules forbid presenters from displaying runoff photos or bar graphs while a speech device plays audio",
        "Short segments let you pace playback to the room, match each visual shift, and pause or replay cleanly if noise interrupts",
      ],
      correct: 2,
      hint: "Think about how short segments give you real-time control over slide timing, room noise, and listener comprehension.",
    },
    practice: {
      prompt:
        "Midway through presenting your eighth-grade history slides with AAC, a hallway door slams loudly right over Segment 2's key date. What paced playback move keeps your audience on track?",
      choices: [
        "Pause for the noise to clear, tap 'Let me replay that part,' point to the slide date, and play Segment 2 again cleanly",
        "Tap Segments 3 and 4 back-to-back with zero gap so the presentation wraps up before anyone asks about the missed date",
        "Switch off the slide projector immediately and jump straight to your thank-you button without revisiting the historical date",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each AAC presentation practice into either the Room-Paced Delivery bin or the Rushed / Unpaced Delivery bin.",
      pairs: [
        ["Pausing two relaxed beats after a data chunk so classmates can read the bar graph", "Room-Paced Delivery bin"],
        ["Tapping four long stored buttons back-to-back without checking whether listeners caught up", "Rushed / Unpaced Delivery bin"],
        ["Using a saved 'Give me a moment to build my answer' button when a peer asks a question", "Room-Paced Delivery bin"],
        ["Cramming the introduction, three statistics, and conclusion into one unstoppable playback clip", "Rushed / Unpaced Delivery bin"],
      ],
    },
    check: {
      prompt:
        "Before presenting an eighth-grade book talk from an AAC tablet in a large media center, Maya wants to make sure listeners in the back row can follow every segment. Which pre-presentation check helps most?",
      choices: [
        "Set the tablet speaker to its quietest hallway volume and strip all key headings off her slides so the screen looks minimal",
        "Test speaker volume from the back row or connect a room speaker, enable slide captions, and mark her pause spots between clips",
        "Ask the librarian to turn off all overhead lamps and close the blinds so classmates sit in near darkness during playback",
      ],
      correct: 1,
    },
    reteach:
      "Picture an AAC presentation like a well-edited documentary rather than an unpaused audiobook. Each clip carries one crisp idea—Claim, Evidence, Visual Link, Takeaway—followed by a deliberate two-beat breath where your slide updates and listeners process what they heard. Pair that structure with three steady 'control-room' buttons on your main bar ('Replay last line,' 'Next visual,' and 'One moment while I type'). Those built-in spaces turn synthesized or pre-recorded messages into confident, room-aware presenting.",
    transfer: {
      setting: "at a STEM fair poster booth",
      prompt:
        "At a crowded community STEM fair, two visiting judges stop by your poster on bridge truss loads. Your AAC tablet holds four prepared explanation segments. How should you pace playback for them?",
      choices: [
        "Trigger all four stored clips in one nonstop sweep while staring at the table so you finish your script regardless of noise",
        "Play only your closing thank-you clip and let the two visiting judges decode all four engineering load tables silently alone",
        "Play Segment 1 while pointing to the truss model, pause to check they heard over booth chatter, and pace each clip to them",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "You are planning a short eighth-grade civics talk using pre-programmed AAC segments about local transit routes. Which presentation plan best gives listeners space to follow your message?",
      choices: [
        "Split ideas into short clips synced with bold slides, leave brief pauses to check the room, and keep replay and wait buttons visible",
        "Record your entire two-minute transit script inside one single unstoppable button with zero slide transitions and no replay controls",
        "Erase your prepared transit segments right before class and answer every audience question using only single-word yes or no buttons",
      ],
      correct: 0,
      rubric: {
        what: "organizing prepared AAC presentation segments and pacing playback with pauses, visual cues, and room checks so listeners follow comfortably",
        notYet:
          "Plays stacked AAC messages without pauses or visual synchronization, leaving listeners little space to process dense information.",
        partly:
          "Prepares segmented AAC messages for a talk, needing a reminder to pause between segments, sync visuals, or check room audibility.",
        yes: "Plans logical AAC presentation chunks paired with visuals, paces playback with deliberate pauses for listener processing, and uses utility cues smoothly.",
      },
    },
  },

  "aivo.speech.8.rate-own-intelligibility": {
    materials:
      "monthly intelligibility reflection matrices (modeled listener-comprehension logs), target-sound pattern cards (/r/, /s/, /th/, /l/, /ch/), neutral rating scales, and multimodal clarity option strips",
    stimulus:
      "Modeled Monthly Clarity Check-In Log — Student Example (Jordan, Grade 8)\n• Month 1 Sample (10-word science terms): Familiar peer understood 9/10; unfamiliar listener misheard 'crust' as 'cuss' (/r/) and 'cells' as 'sell' (final /s/).\n• Month 2 Sample (10-word history terms): Familiar peer understood 10/10; unfamiliar listener understood 8/10—missed 'routes' (/r/) and 'treaties' (/r/, final /s/), while /ch/ and /l/ words ('charter', 'alliance') came through clearly.\n• Neutral Reflection Principle: Intelligibility ratings measure how easily a listener caught the message—never a grade on voice quality, accent, or home dialect. Pick ONE high-leverage pattern or repair tool to practice next month.",
    targetPhonemes: ["/r/", "/s/", "/th/", "/l/", "/ch/"],
    teach:
      "Checking how clearly a listener caught your message across monthly check-ins—using modeled clips or optional private recordings reviewed with an SLP—is a neutral diagnostic habit, never a judgment of your voice or home dialect. Instead of listening vaguely and thinking 'I need to fix everything,' look for concrete patterns: which specific sounds—such as /r/ clusters, final /s/ endings, /th/ contrasts, /l/ blends, or /ch/ words—actually caused a listener to miss meaning, and which ones already landed clearly? Selecting just ONE focused sound pattern or clarity repair (like slowing on key terms or pairing a text/AAC anchor) gives you a realistic, empowering target for the coming month.",
    guided: {
      prompt:
        "Examine Jordan's Month 1 and Month 2 Check-In Log above. Which single, highest-leverage target should Jordan select for Month 3 based strictly on the listener comprehension notes?",
      choices: [
        "Re-drill /ch/ and /l/ words like 'charter' and 'alliance' even though both listeners already understood every single one clearly",
        "Pick one repeating gap—such as /r/ blends or final /s/ plurals—while noting neutrally that /ch/ and /l/ words are already clear",
        "Give themselves an overall failing voice score because an unfamiliar listener missed two of ten history terms in Month 2",
      ],
      correct: 1,
      hint: "Compare what listeners missed in both months (/r/ and final /s/) against the sounds listeners already understood clearly (/ch/ and /l/).",
    },
    practice: {
      prompt:
        "Comparing two modeled monthly audio logs for an eighth-grade podcast intro, a student notices listeners caught every short everyday word yet repeatedly misheard multisyllabic words containing /th/ and /r/ ('rhythm', 'theory', 'north'). What next-step plan applies intelligibility self-rating effectively?",
      choices: [
        "Attempt to overhaul five separate sound families, vocal pitch, and speaking volume all inside one single afternoon rehearsal",
        "Discard the comprehension log and delete both monthly clips immediately so there is no record of what listeners understood",
        "Note that everyday phrasing is already clear, pick one pattern (/th/ or /r/ in key terms) with an SLP, and add caption backup",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Drag each eighth-grade vocabulary word from a monthly clarity check into the target-phoneme bin it helps track.",
      pairs: [
        ["rhetoric (rhet·o·ric)", "Tracks /r/ sound pattern bin"],
        ["hypotheses (hy·poth·e·ses)", "Tracks /th/ and final /s/ bin"],
        ["legislature (leg·is·la·ture)", "Tracks /l/ and /ch/ pattern bin"],
        ["crustal (crus·tal)", "Tracks /r/ sound pattern bin"],
      ],
    },
    check: {
      prompt:
        "During a monthly check-in, an eighth grader compares a modeled October recording against November. Listener comprehension rose from 7/10 to 9/10 on final /s/ plural words ('rates', 'graphs', 'charts'), while /th/ words ('method', 'growth') stayed at 6/10. What does this data tell the student?",
      choices: [
        "Final /s/ plurals grew cleanly, so the student can recognize that win and shift next month's single focus to /th/ key terms",
        "Final /s/ must stay the only practice target forever while /th/ words remain untouched until the end of eighth grade",
        "Scoring 9/10 instead of 10/10 on final /s/ proves two full months of check-ins created zero measurable clarity progress",
      ],
      correct: 0,
    },
    reteach:
      "Think of a monthly intelligibility check like checking a game film with a neutral coach—not a critic. Step 1: Count what ALREADY landed cleanly so you see your real strengths (and always respect natural home dialects and accents). Step 2: Spot ONE recurring pattern where unfamiliar listeners lost the intended meaning—maybe /r/ blends, final /s/ plurals, /th/ contrasts, /l/ clusters, or /ch/ endings. Step 3: Pick that single pattern (plus an optional multimodal backup like captions or AAC text) as your one calm focus until next month's check.",
    transfer: {
      setting: "prepping for a video club segment",
      prompt:
        "Reviewing feedback from two monthly test clips for your school morning-news video, viewers understood every headline cleanly except two science-club terms with /l/ and /ch/ ('chlorophyll', 'launch') when read smoothly without captions. Which refinement choice is sharpest?",
      choices: [
        "Step down from the morning-news anchor desk completely because two complex science words blurred on the initial test cut",
        "Keep the clear headline delivery, pick /l/–/ch/ science terms as your single SLP polish target, and add lower-third captions",
        "Rewrite every future broadcast script to ban all school-news vocabulary containing the letters L or C in any syllable",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which monthly self-check summary models an accurate, respectful, and actionable intelligibility review for an eighth grader?",
      choices: [
        "Writes 'My voice sounded terrible this month' without noting a single listener pattern, strength, or repair choice to test next",
        "Lists eight sound targets to fix at once while insisting that natural home-dialect pronunciations must be erased completely",
        "Compares two samples neutrally, notes /l/ and /ch/ landed clearly, and picks one pattern (final /s/ or /r/) plus visual backup",
      ],
      correct: 2,
      rubric: {
        what: "comparing monthly communication samples neutrally for listener comprehension and choosing one focused sound pattern or clarity repair to refine next",
        notYet:
          "Judges personal voice quality harshly or skips comparing samples to pinpoint a specific, actionable sound pattern or clarity repair.",
        partly:
          "Identifies one misheard word from a sample log, needing a prompt to spot a recurring sound pattern or narrow next steps to a single realistic goal.",
        yes: "Compares sample logs objectively without self-judgment, recognizes strengths, and picks one high-impact sound pattern or repair strategy to practice next.",
      },
    },
  },

  "aivo.speech.8.repair-for-strangers": {
    materials:
      "unfamiliar-listener repair scenario cards, target-sound clarity contrast cards (/r/, /l/, /s/, /k/, /t/), context-frame strips, and text/AAC display backup cards",
    stimulus:
      "Unfamiliar-Listener Communication Repair Ladder\n• Why Breakdown Happens: New listeners (transit clerks, school visitors, clinic receptionists, opposing coaches) lack shared background context or familiarity with your speech pattern, dialect, or AAC synthesizer—breakdown is a shared communication glitch, never a personal flaw.\n• Repair Step 1 (Slow & Crisp Key Word): Pause one beat and restate ONLY the misheard word slowly with crisp target sounds (e.g., /r/ vs. /l/ in 'Route' vs. 'Lute'; final /k/ vs. /t/ in 'dock' vs. 'dot'; /s/ in 'Sixteen').\n• Repair Step 2 (Add Context Frame): Put the word inside a short clarifying clue ('The bus line—Route 14').\n• Repair Step 3 (Multimodal Switch): Spell aloud, show the typed/AAC screen, or point to a written card.",
    targetPhonemes: ["/r/", "/l/", "/s/", "/k/", "/t/"],
    teach:
      "When someone you have never met before—like a transit clerk, library receptionist, or visiting tournament coordinator—mishears a word, repeating the exact same sentence faster or louder almost never clears it up. Unfamiliar listeners do not have the shared shortcuts your friends and family rely on. Instead, use a calm, structured repair ladder: first, pause and restate the single misunderstood word slowly with crisp consonants (such as distinguishing /r/ from /l/, or landing final /s/, /k/, and /t/); next, wrap it in a brief context clue; and whenever helpful, switch smoothly to spelling, showing your AAC screen, typing, or pointing to a printed note.",
    guided: {
      prompt:
        "At a community transit window, you ask for 'Route 14 to Brookside' and the clerk hears 'Lot 14' (/r/ vs. /l/). Using the Repair Ladder above, what is the clearest immediate repair?",
      choices: [
        "Pause a beat, restate slowly with clear /r/ and /t/—'Bus Route 14, R-O-U-T-E'—or display 'Route 14' on your screen",
        "Repeat the entire twelve-word sentence twice as loudly at the exact same pace while leaning closer to the window glass",
        "Leave the transit window empty-handed without getting the Brookside schedule because repairing a misheard word feels awkward",
      ],
      correct: 0,
      hint: "Slow down on the exact misheard word ('Route'), anchor it with a context word ('bus'), and pair spelling or text if needed.",
    },
    practice: {
      prompt:
        "Checking in with an unfamiliar front-desk receptionist at a dental clinic, Mateo gives his street name 'Clark' (ending in /k/) and the receptionist types 'Cart' (ending in /t/). Which repair resolves the mix-up most cleanly?",
      choices: [
        "Leave 'Cart' misspelled on the clinic intake form so the receptionist does not have to backtrack or edit the address field",
        "Tell the receptionist 'No, that is totally incorrect' without repeating the street name clearly or offering how it is spelled",
        "Restate slowly with clear /l/ and final /k/—'Clark Street, C-L-A-R-K'—or hold up his written address card cleanly",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Drag each easily misheard word pair for an unfamiliar listener into the target-sound contrast bin that clarifies the exact meaning.",
      pairs: [
        ["Route vs. Loot (transit desk)", "Clarify /r/ vs. /l/ bin"],
        ["Clark vs. Cart (clinic check-in)", "Clarify final /k/ vs. /t/ bin"],
        ["Sixteen vs. Sixty (ticket booth)", "Clarify /s/ and ending /t/ bin"],
        ["Brook vs. Boot (park directions)", "Clarify /r/ and final /k/ vs. /t/ bin"],
      ],
    },
    check: {
      prompt:
        "At an away-school robotics tournament, an unfamiliar volunteer mishears an AAC synthesizer's readout of your team name 'Solar Circuit' (/s/, /r/, /k/, /t/) because the gym PA is echoing. What is the smartest repair choice?",
      choices: [
        "Press the exact same fast-rate voice button five times in a row while standing ten feet away from the sign-in clipboard",
        "Slow the AAC rate slightly, add a pause between 'Solar' and 'Circuit,' or angle the large-text screen and team badge clearly",
        "Let the volunteer register your robotics team under whatever misheard name they typed so you avoid making a correction",
      ],
      correct: 1,
    },
    reteach:
      "When a new listener looks puzzled, picture yourself switching from a wide camera lens to a sharp close-up. Don't replay the whole long sentence louder—zoom straight onto the one word that slipped past. Give a calm breath, separate key sounds clearly (like /r/ versus /l/, or crisp endings /s/, /k/, and /t/), add a two-word context label ('street name,' 'team name,' 'bus number'), and freely bring in spelling, typed text, or an AAC display. Repair is teamwork between speaker and listener, not a test you failed.",
    transfer: {
      setting: "checking out at a public library",
      prompt:
        "Asking an unfamiliar public librarian where to find a book by author 'Scott' (/s/, /k/, /t/), the librarian starts searching under 'Cot.' Which repair gets you to the right shelf comfortably?",
      choices: [
        "Pause calmly, restate with crisp /s/ and /k/—'Author Scott, S-C-O-T-T, from our reading list'—or show the title slip",
        "Raise your voice across the quiet reference room repeating the whole book summary without spelling the author's surname",
        "Check out a random biography written by someone named Cot instead of clarifying which author you originally requested",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which response shows a complete, flexible repair toolkit when an unfamiliar community helper misunderstands a critical word?",
      choices: [
        "Assuming the breakdown is a personal failure and giving up on the request whenever a new listener asks 'Excuse me?'",
        "Repeating the entire original sentence louder and louder until the listener guesses whichever word was misheard",
        "Pausing calmly, restating the misheard word slowly with clear sounds, adding context, or switching to spelling, text, or AAC",
      ],
      correct: 2,
      rubric: {
        what: "repairing a misunderstood word for an unfamiliar listener by restating slowly with crisp key sounds, adding context, or using multimodal backup",
        notYet:
          "Repeats the full utterance louder without adjusting clarity or abandons the interaction when an unfamiliar listener looks confused.",
        partly:
          "Attempts one restatement of a misheard word, needing a cue to slow down on key sounds, add a brief context clue, or show text/AAC.",
        yes: "Calmly isolates and restates misheard words with clear target sounds, adds helpful context, and shifts smoothly to spelling, text, or AAC when helpful.",
      },
    },
  },

  "aivo.speech.8.request-accommodation": {
    materials:
      "speaking-task accommodation menu cards (extra wait time, chosen order, partner/small-group option, written/AAC script support), email/note templates, and self-advocacy planning sheets",
    stimulus:
      "Grade 8 Speaking Accommodation Request Guide (Your Voice, Your Format)\n• Upcoming Assignment: 3-minute live ELA persuasive speech with impromptu Q&A next Thursday.\n• Accessible Formats for Asking: (A) Quick private chat after class, (B) Short polite email/LMS message, (C) Printed/handwritten card or AAC message shown before class.\n• Three-Part Self-Advocacy Frame:\n  1. Name the specific task ('For Thursday's persuasive speech...')\n  2. Name what makes it accessible ('...having 10 extra seconds of wait time during Q&A / presenting first or to a small group / using my AAC deck with slides...')\n  3. Show your commitment to the learning goal ('...so I can share my research clearly and meet the full argument rubric.')",
    teach:
      "Every eighth grader deserves speaking formats where they can show what they know without unnecessary barriers—whether you stutter, use AAC, need extra processing time, feel drained by cold-calling, or experience vocal strain. Asking a teacher for a speaking accommodation is not asking to skip the academic work; it is requesting an access adjustment (like extra wait time, choosing your turn order, presenting to a small panel, or pairing slides/AAC notes) so your ideas come through at full strength. Just as important, YOU choose how to make the request: in your own spoken words after class, through an email, via AAC, or by handing over a short written note ahead of time.",
    guided: {
      prompt:
        "Look at the Three-Part Self-Advocacy Frame above. Sam stutters and knows that surprise cold-calling during Friday's history seminar makes it harder to share his prepared evidence. Which email to his teacher applies the frame most effectively?",
      choices: [
        "'Hi Mr. Chen, Friday's history seminar looks stressful, so please excuse me from preparing any reading notes or joining class.'",
        "'Hi Mr. Chen, for Friday's seminar I prepped treaty notes—could I signal when ready instead of cold-calling so I share clearly?'",
        "'Hi Mr. Chen, I am messaging about Friday's history seminar because cold-calling feels hard, let me know what you think. Sam.'",
      ],
      correct: 1,
      hint: "Choose the message that names the exact task, requests a clear access adjustment, and affirms commitment to sharing the academic work.",
    },
    practice: {
      prompt:
        "An eighth-grade science teacher announces live pop-up lab summaries tomorrow. Maya prefers requesting accommodations in writing rather than talking in a crowded room. Which plan respects both her communication preference and self-advocacy timing?",
      choices: [
        "Hand Mr. Diaz a brief note or class message today requesting extra wait time plus slide/AAC display for tomorrow's lab summary",
        "Stay quiet before tomorrow's science lab and step out into the hallway without explaining anything once her table is called",
        "Ask a friend from another period to mention Maya's lab summary preference to Mr. Diaz after class has already wrapped up",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Drag each teacher-request component into the bin showing whether it Strengthens a Clear Accommodation Request or Leaves the Need Unclear.",
      pairs: [
        ["Naming the exact adjustment ('extra wait time before follow-up questions')", "Strengthens a Clear Accommodation Request bin"],
        ["Saying only 'I hate talking in class' without suggesting what would help", "Leaves the Need Unclear bin"],
        ["Sending a concise note or email two days before the presentation", "Strengthens a Clear Accommodation Request bin"],
        ["Waiting until the exact second your name is called with zero prior signal", "Leaves the Need Unclear bin"],
      ],
    },
    check: {
      prompt:
        "What is the key difference between a fair communication accommodation and lowering academic expectations in eighth grade?",
      choices: [
        "An accommodation cuts out the research and evidence portions so the student completes half the work of classmates",
        "An accommodation applies only when a student agrees to disclose private medical details aloud in front of the room",
        "An accommodation adjusts HOW you deliver or access the task (wait time, notes, AAC) while keeping the full rubric intact",
      ],
      correct: 2,
    },
    reteach:
      "Think of a speaking accommodation like requesting ramp access or captions at a theater: the show stays identical, and the barrier disappears. Whenever a class assignment creates a communication snag, build a three-line request using whichever mode feels easiest—speech, email, written card, or AAC: (1) 'For [specific assignment]...' (2) 'Could I use [specific access adjustment]...' (3) '...so I can demonstrate [full class learning goal]?' Sending it a day or two early gives both you and your teacher calm space to set it up smoothly.",
    transfer: {
      setting: "joining an eighth-grade debate club",
      prompt:
        "At your first after-school debate-club meeting, the student captain runs rapid-fire rebuttal rounds where members jump in immediately. You want to participate fully while having ten seconds to organize your points via speech or AAC. How do you advocate for yourself?",
      choices: [
        "Leave debate club permanently after Meeting 1 because rapid-fire rebuttal rules look too fixed for anyone to adjust",
        "Share a brief note or chat with the advisor and captain requesting a ten-second prep buffer so you deliver sharp rebuttals",
        "Interrupt the captain mid-round to demand that every debater slow down to match your exact personal speaking preference",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Next week your eighth-grade advisory holds mock high-school interviews. Which student self-advocacy plan best demonstrates requesting an accessible communication accommodation?",
      choices: [
        "Sends the advisor a clear note early asking for written questions ahead and extra wait time or AAC while answering every prompt",
        "Skips advisory next week without sending the teacher a message about which part of the mock interview created a barrier",
        "Walks into the mock interview quietly hoping the volunteer panelist guesses which timing or visual supports would help most",
      ],
      correct: 0,
      rubric: {
        what: "clearly requesting a specific, practical speaking accommodation from a teacher in a preferred mode (spoken, written, email, or AAC) while maintaining the learning goal",
        notYet:
          "Avoids the speaking task without communicating a need, or expresses discomfort without identifying a specific support that would make participation accessible.",
        partly:
          "Identifies a helpful speaking accommodation, needing a prompt to communicate it proactively to the teacher or link it to meeting the assignment's goal.",
        yes: "Proactively communicates a specific, practical accommodation to a teacher using a comfortable mode (voice, note, email, or AAC) while affirming full engagement with the task.",
      },
    },
  },

  "aivo.speech.8.ride-voice-change": {
    materials:
      "adolescent vocal-anatomy overview diagram (larynx and vocal fold growth), vocal-comfort self-care cards, and multimodal participation option strips",
    stimulus:
      "Adolescent Voice Change Fact Sheet (Biology Without Awkwardness)\n• What Actually Happens: During adolescence, hormone shifts cause the larynx (voice box) and vocal folds to lengthen and thicken across teenagers of ALL genders—just at different timelines and degrees.\n• Why Cracks or Shifts Occur: Vocal muscles need time to recalibrate to newly lengthened vocal folds, creating temporary pitch breaks, breathiness, or a shifting comfortable pitch range.\n• Smart Comfort Habits: Let your voice land at whichever easy, unforced pitch feels relaxed today; hydrate steadily; avoid artificially forcing pitch lower or squeezing higher; use a mic, text/AAC, or pass when tired; check with a trusted adult, SLP, or doctor only if lasting pain or weeks-long hoarseness shows up.",
    teach:
      "Around eighth grade, many teens notice their voices suddenly cracking mid-sentence, feeling slightly breathy, or shifting in comfortable range—and that happens across teens of all genders on totally different schedules. Biologically, your larynx and vocal folds are simply growing, and the surrounding muscles take a little while to recalibrate to the new length. Trying to force your pitch artificially low to sound deeper, or squeezing it tight to keep it from cracking, puts extra strain on growing vocal folds. Riding voice change comfortably means accepting an easy, unforced pitch, sipping water, taking breaks or using text/AAC when your throat feels tired, and knowing that temporary pitch breaks are completely normal—not a flaw to hide.",
    guided: {
      prompt:
        "Using the Adolescent Voice Change Fact Sheet above, why can trying to force your voice artificially deeper—or clenching your throat to block a crack—backfire during eighth grade?",
      choices: [
        "Adolescent vocal folds stop lengthening permanently whenever a teenager uses relaxed conversational volume in class",
        "Larynx growth happens exclusively to choir soloists who practice sustained high notes across multiple semesters",
        "Forcing an artificial pitch squeezes growing vocal muscles, causing throat strain instead of letting them adapt comfortably",
      ],
      correct: 2,
      hint: "Look at the Fact Sheet's comfort guidance: growing vocal muscles adapt best without artificially pushing pitch up or down.",
    },
    practice: {
      prompt:
        "During an eighth-grade science discussion, Devon's voice unexpectedly cracks on a key word and two peers glance over. Which response shows calm, accurate understanding of adolescent voice change?",
      choices: [
        "Clench his throat tightly to press out a stiff, artificially low pitch for every remaining sentence in the lab debrief",
        "Stay relaxed at an easy, unforced pitch, sip water or point to his slide if tired, and finish his point without apologizing",
        "Switch to a tight, breath-squeezed whisper behind his notebook so his vocal folds barely vibrate for the rest of class",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Drag each statement or habit during adolescent voice change into either the Healthy & Biologically Accurate bin or the Strain Risk or Myth bin.",
      pairs: [
        ["Speaking at an easy, unforced pitch while drinking water regularly", "Healthy & Biologically Accurate bin"],
        ["Forcing a tightly pressed low pitch all day to mask occasional cracks", "Strain Risk or Myth bin"],
        ["Understanding that larynx growth causes temporary pitch breaks across teens of all genders", "Healthy & Biologically Accurate bin"],
        ["Assuming a pitch crack means someone has damaged speech permanently", "Strain Risk or Myth bin"],
      ],
    },
    check: {
      prompt:
        "Over three straight weeks, an eighth grader notices not just occasional pitch shifts, but persistent throat pain and rough hoarseness even when resting at home. What is the most responsible step?",
      choices: [
        "Flag the persistent pain and lasting hoarseness to a parent/guardian, school nurse, SLP, or doctor instead of pushing through",
        "Clear their throat loudly twenty times each morning to scrub the rough sensation away before homeroom begins",
        "Ignore lingering throat pain indefinitely because every voice discomfort during eighth grade always resolves overnight",
      ],
      correct: 0,
    },
    reteach:
      "Think of an adolescent voice change like adjusting to a sudden growth spurt in your shoes and stride: for a few months, coordination feels slightly different while your muscles catch up to your new frame. You would never jam your feet into shoes two sizes too tight to hide a growth spurt—and you never need to squeeze your throat to hide a growing larynx. Keep your pitch easy and unforced, keep water handy, lean comfortably on a mic, partner notes, or AAC on days your voice feels tired, and ask a trusted adult or clinician if actual pain lingers.",
    transfer: {
      setting: "rehearsing for eighth-grade choir",
      prompt:
        "Midway through spring choir rehearsal, your voice suddenly feels strained trying to hit high notes that felt effortless last semester. How should you communicate with the choir director?",
      choices: [
        "Drop choir class permanently that afternoon without letting the director know your comfortable range has started shifting",
        "Push harder from your jaw and neck muscles until your throat aches so you keep singing the exact same soprano line",
        "Tell the director calmly—in person or by note—that your range shifted and ask to move to a comfortable harmony part",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which explanation and personal plan accurately captures healthy navigation of adolescent voice change?",
      choices: [
        "Only boys experience larynx growth in middle school, and squeezing tightly prevents pitch cracks without causing fatigue",
        "Larynx growth shifts range naturally; using an easy unforced pitch, water, AAC/rest options, and flagging pain stays safe",
        "Using a tight forced whisper through eighth grade protects vocal folds better than relaxed conversational speech or notes",
      ],
      correct: 1,
      rubric: {
        what: "explaining adolescent voice change accurately and selecting comfortable, unforced pitch and multimodal/rest choices",
        notYet:
          "Treats normal voice shifts as embarrassing flaws or recommends throat-squeezing habits such as forced low pitch or tight whispering.",
        partly:
          "Recognizes that teen voices change naturally, needing a cue to choose unforced comfort habits, multimodal alternatives, or when to flag persistent pain.",
        yes: "Accurately explains adolescent vocal growth without stigma and chooses unforced pitch, hydration, multimodal/rest options, and adult check-ins for persistent pain.",
      },
    },
  },

  "aivo.speech.8.safe-cheering": {
    materials:
      "event-cheering voice-safety comparison cards, breath-supported call vs. non-vocal spirit menu (claps, rally signs, AAC cheer buttons, water breaks), and venue noise guide",
    stimulus:
      "Eighth-Grade Pep Rally & Game-Day Spirit Plan\n• Why Throat Screaming Hurts: Screaming from a tense neck slams vocal folds together harshly against gym echo, often causing soreness and a scratchy voice by Monday morning.\n• Breath-Powered Safe Calls: Drop shoulders, take a low relaxed rib breath, cup hands gently if calling across a field, and use short upbeat chants ('Let's go, Hawks!') with steady air rather than sharp shrieks.\n• Zero-Strain Spirit Alternatives: Rhythmic clapping or stomping, holding up bold poster signs, waving rally towels, signing cheers, or playing a custom AAC cheer soundboard clip.\n• Planned Rest Rhythm: Alternate loud rallies with 2-minute quiet water breaks between quarters or matches.",
    teach:
      "Showing huge spirit at an eighth-grade basketball playoff, robotics finals, or school pep rally does not require shredding your throat before halftime. Raw screaming pushes squeezed air past tight vocal folds, leaving them swollen and sore—especially in echoing gyms where nobody can even tell individual shouts apart. Smart fans protect their comfort with three moves: power short cheers with easy abdominal breath instead of throat strain, mix in zero-strain spirit tools like rhythmic claps, bold signs, hand cheers, or an AAC cheer clip, and build in quick quiet water breaks between periods so you walk out feeling just as good as you walked in.",
    guided: {
      prompt:
        "Look at the Game-Day Spirit Plan above. During a roaring fourth-quarter tie in the gym, your throat already feels dry and tight. What is the smartest way to stay fully in the spirit without straining?",
      choices: [
        "Sip water, take a two-minute voice break, and switch to rhythmic clapping, a rally sign, or an AAC cheer clip",
        "Keep yelling at top throat pressure on every remaining possession so classmates see you never pause during a close game",
        "Clear your throat hard several times in a row and shout even louder directly over the pep band's brass section",
      ],
      correct: 0,
      hint: "Honor the dry/tight comfort signal by hydrating and rotating to zero-strain spirit options like signs, claps, or AAC.",
    },
    practice: {
      prompt:
        "At an outdoor eighth-grade soccer match, Leo wants to call encouragement to his teammate across the field without ending up hoarse tomorrow. Which technique uses breath power safely?",
      choices: [
        "Tighten his jaw and neck muscles and push out a sharp, piercing shriek near the very end of an empty breath",
        "Take a relaxed low breath, keep his throat easy, project a brief two-word call ('Nice pass!'), and pause to hydrate",
        "Hold his breath tightly halfway through a five-sentence yell so the shout sounds squeezed and cuts across the wind",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each game-day or pep-rally habit into either the Comfort-Safe Spirit Strategy bin or the High-Strain Vocal Habit bin.",
      pairs: [
        ["Powering a short chant with a relaxed low breath and pausing between quarters to drink water", "Comfort-Safe Spirit Strategy bin"],
        ["Shrieking continuously over loud gymnasium speakers until your throat stings", "High-Strain Vocal Habit bin"],
        ["Cheering with bold foam signs, rhythmic stomps, hand signs, or an AAC cheer button", "Comfort-Safe Spirit Strategy bin"],
        ["Pushing harder from a tight neck whenever your voice starts turning raspy", "High-Strain Vocal Habit bin"],
      ],
    },
    check: {
      prompt:
        "Why do planned quiet breaks and zero-strain alternatives work especially well during a loud indoor robotics championship or pep rally?",
      choices: [
        "Indoor school arenas prohibit cheering with rally towels, foam signs, or rhythmic clapping during tournament rounds",
        "Vocal folds grow tougher and healthier the longer you scream continuously over loud speakers without sipping water",
        "Gym echo masks raw screaming anyway, while signs, rhythmic claps, AAC clips, and rest breaks protect vocal comfort",
      ],
      correct: 2,
    },
    reteach:
      "Think of your voice at a loud event like a runner pacing a four-quarter tournament instead of sprinting blindly into a wall. Sprinting blindly means screaming from a squeezed throat until everything aches. Pacing smartly means using steady breath support on brief calls, mixing in unmistakable visual and rhythmic cheers (signs, claps, stomps, hand signals, AAC clips), sipping water steadily, and taking short vocal timeouts whenever your throat says 'enough.' You bring the exact same energy—and still have a comfortable voice tomorrow.",
    transfer: {
      setting: "cheering at a Saturday band showcase",
      prompt:
        "Your school marching band performs three separate sets at a noisy Saturday stadium showcase, and you also have a class presentation on Monday. Which game-day plan supports your friends while protecting Monday's comfort?",
      choices: [
        "Scream nonstop across all three marching sets and skip water breaks until the activity bus returns to school that night",
        "Mix brief breath-powered calls with waving a band banner, clapping on beat, sipping water, and resting between sets",
        "Sit silently in the top bleachers with arms crossed and eyes closed so you avoid cheering for your friends at all",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which eighth-grade event plan shows complete mastery of cheering comfortably without forcing your voice?",
      choices: [
        "Uses brief breath-powered calls, brings signs, claps, or AAC cheers, hydrates steadily, and rests if tightness starts",
        "Relies exclusively on full-force throat screaming during every play and ignores early raspiness until the final buzzer",
        "Clears their throat forcefully before every rally chant and switches to a squeezed, tight whisper during halftime chats",
      ],
      correct: 0,
      rubric: {
        what: "planning event cheers using breath support, zero-strain visual/rhythmic/AAC alternatives, hydration, and planned vocal rest breaks",
        notYet:
          "Chooses raw throat screaming or pushes through hoarseness at loud events without planning breath support, rest breaks, or non-vocal cheers.",
        partly:
          "Identifies one safe cheering strategy such as drinking water or holding a sign, needing a prompt to pair breath support with planned vocal rest.",
        yes: "Combines breath-supported calls, zero-strain visual/rhythmic/AAC spirit options, hydration, and planned rest breaks to cheer comfortably.",
      },
    },
  },

  "ccss.ela.8.sl.1": {
    materials:
      "Grade 8 town-hall discussion packets, peer-point synthesis mats ('Peer A noted... + Peer B added... + My evidence shows... -> Next decision step'), and voice/AAC/shared-doc turn cards",
    stimulus:
      "Grade 8 Advisory Town Hall — Revising the Homework-Club Schedule\n• Issue: Attendance dropped 35% after homework club moved to 4:15 PM.\n• Contribution 1 (Nadia, spoken): 'A lot of seventh and eighth graders catch the 3:45 activity bus, so starting at 4:15 locks them out.'\n• Contribution 2 (Hector, AAC): 'True—yet moving it to 3:10 right after dismissal clashes with band and track warm-ups.'\n• Your Prepared Evidence (Attendance & Bus Log): 62% of riders take the 3:45 bus on Tuesdays/Thursdays, whereas Wednesdays have a 4:45 late bus and fewer athletic practices.",
    teach:
      "In Grade 8 discussions—whether paired, small-group, or whole-class—strong participants do more than drop an isolated opinion into the circle. Advancing a real discussion toward a decision means listening closely (or tracking captions and shared notes) to several classmates' points, weaving their constraints together with your own concrete evidence, and proposing a clear next step. Whether you share via spoken voice, an AAC device, sign with an interpreter, or a typed discussion post, showing how everyone's pieces fit moves the whole group past circling in place.",
    guided: {
      prompt:
        "Read the Homework-Club Town Hall excerpt above. Which contribution best integrates Nadia's bus point, Hector's practice conflict, and your prepared attendance log to move the group toward a workable decision?",
      choices: [
        "'Nadia's point about activity buses does not apply to everyone because plenty of eighth graders live close enough to walk home.'",
        "'Homework club really helps students stay caught up in algebra, so our advisory should vote right now to keep it open.'",
        "'To answer both Nadia's 3:45 bus limit and Hector's practice clash, our log shows Wednesday's 4:45 late bus fits a split schedule.'",
      ],
      correct: 2,
      hint: "Choose the move that explicitly accounts for BOTH classmates' constraints and uses the Wednesday log data to propose a concrete path forward.",
    },
    practice: {
      prompt:
        "In a small-group literature seminar debating why the protagonist concealed a letter, Maya argues fear of punishment while Omar cites loyalty to his sister. You spotted a diary entry on page 118 mentioning both worries. How do you advance the discussion?",
      choices: [
        "Cite page 118 to link Maya's fear point with Omar's loyalty point, then invite the group to weigh which drove the climax",
        "Ignore Omar's loyalty claim entirely and repeat Maya's punishment argument word-for-word without referencing the diary",
        "Shift the small-group debate away from the letter to vote on which cover art looks coolest on the paperback edition",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Drag each eighth-grade discussion remark into the bin showing whether it Advances the Group Toward a Decision or Stalls Without Integrating Ideas.",
      pairs: [
        ["'Linking Priya's cost estimate with Devon's timeline suggests phasing the mural across two weekends—should we test that plan?'", "Advances the Group Toward a Decision bin"],
        ["'I already said my opinion ten minutes ago, so I am just going to repeat it now.'", "Stalls Without Integrating Ideas bin"],
        ["'Both Sam's safety data and Lin's map point to the south crosswalk; let's compare funding options for that site.'", "Advances the Group Toward a Decision bin"],
        ["'Everyone has totally different views, so let's just flip a coin without reviewing the evidence.'", "Stalls Without Integrating Ideas bin"],
      ],
    },
    check: {
      prompt:
        "During a teacher-led Grade 8 civics talk on smartphone locker rules, classmates have offered three competing proposals and the conversation starts looping. Which move via voice, AAC, or shared chat constructively breaks the loop?",
      choices: [
        "Introduce a brand-new unrelated rule about cafeteria lunch seating so classmates move away from the stalled phone debate",
        "Name the shared ground across all three plans, cite survey data on the one trade-off left, and test that choice next",
        "Speak over the previous classmate to insist your original proposal should win without answering anyone else's concern",
      ],
      correct: 1,
    },
    reteach:
      "Imagine a stuck group discussion like three puzzle pieces sitting face-up on opposite corners of a table. Repeating your own piece louder doesn't finish the picture. Advancing the talk takes three quick moves: (1) Name two peers' key points fairly ('Nadia flagged buses; Hector flagged practices'), (2) Drop in your own evidence as the bridge ('Wednesday's 4:45 bus log fits both'), and (3) Offer a concrete next question or proposal for the group to weigh. That structure works identically whether you speak, use AAC, sign, or post to a shared board.",
    transfer: {
      setting: "planning an eighth-grade showcase",
      prompt:
        "In an eighth-grade promotion-committee meeting, one teammate wants live acoustic music, another worries the gym echoes too loudly, and your tech notes show the courtyard has power outlets and clear sightlines. Which message moves the committee to a decision?",
      choices: [
        "'Gym echo rarely ruins a performance anyway—let's keep music inside the gym and turn up the main speakers louder.'",
        "'Acoustic guitar songs always sound awesome at eighth-grade nights, so I definitely vote to include live performers.'",
        "'Courtyard music fits both views: my tech notes confirm outlets and sightlines without gym echo—shall we check rain backup?'",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which contribution demonstrates Grade 8 collaborative discussion skill by weaving multiple classmates' points with evidence to drive toward a group decision?",
      choices: [
        "Staying silent through the entire debate and introducing an unrelated complaint only after the group finishes deciding",
        "Linking two peers' constraints with concrete evidence and proposing a clear next option for the group to weigh together",
        "Reading your pre-written paragraph straight through from start to finish without referring to any other student's point",
      ],
      correct: 1,
      rubric: {
        what: "integrating multiple classmates' contributions with relevant evidence to move a discussion toward a reasoned group decision",
        notYet:
          "Restates an isolated personal opinion without acknowledging classmates' constraints or linking evidence to a workable next step.",
        partly:
          "References one classmate's idea or cites a fact, needing a cue to synthesize multiple perspectives and nudge the group toward a decision.",
        yes: "Explicitly bridges multiple classmates' ideas with relevant evidence (via voice, AAC, sign, or writing) and proposes a clear, actionable next step.",
      },
    },
  },

  "ccss.ela.8.sl.1a": {
    materials:
      "competing-explanation comparison charts, annotated primary/data source cards, evidence-testing checklist ('Does this source distinguish Explanation A from Explanation B?'), and AAC/note prep boards",
    stimulus:
      "Grade 8 Ecology Seminar Prep — Why Did Mill Creek's Mayfly Count Drop?\n• Explanation A (Runoff Theory): Spring fertilizer runoff from nearby turf fields raised nitrate levels and lowered dissolved oxygen.\n• Explanation B (Temperature Theory): An unusually warm, dry May warmed shallow creek water beyond mayfly tolerance.\n• Candidate Prep Sources in Your Folder:\n  - Source 1: County water-lab sheet showing May nitrate levels stayed normal (0.4 mg/L) while creek temperature jumped 5.5°C above the ten-year average.\n  - Source 2: A local tourist brochure praising Mill Creek's historic wooden footbridge.\n  - Source 3: A general textbook definition explaining that mayflies are aquatic insects.",
    teach:
      "Coming prepared to an eighth-grade discussion means more than highlighting random quotes so your packet looks full. When a group faces two competing explanations—like why a creek's insect population dropped or why a historical law failed—the most valuable research you can bring is *discriminating evidence*: facts or text details that directly test Explanation A against Explanation B. Before the seminar starts, look over your sources (on paper, digital notes, or pre-saved AAC clips) and flag the exact data point or passage that helps the group rule one explanation in or out.",
    guided: {
      prompt:
        "Look at the Mill Creek Seminar Prep folder above. Which candidate source is the sharpest piece of research to bring forward so your group can decide between Explanation A and Explanation B?",
      choices: [
        "Source 2, because the footbridge brochure showcases clear spring photographs showing where Mill Creek winds through town",
        "Source 1, because normal nitrate readings paired with a 5.5°C temperature jump directly test both competing explanations",
        "Source 3, because reminding the group that mayflies live underwater settles which environmental shift lowered their count",
      ],
      correct: 1,
      hint: "Pick the source that directly measures BOTH variables mentioned in Explanation A (nitrates) and Explanation B (water temperature).",
    },
    practice: {
      prompt:
        "Your eighth-grade history group is testing two explanations for why an 1850s canal town shrank: (1) a competing rail line diverted freight, or (2) a single spring flood destroyed its warehouses. Which researched item best probes both explanations?",
      choices: [
        "A modern travel blog recommending three popular cafes located beside the historic stone canal towpath today",
        "A celebratory 1920 poem describing the reflection of autumn maples along the abandoned canal lock gates",
        "An 1852–1860 freight ledger showing canal tonnage dropped 70% when the rail opened—three years before any flood",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Drag each prepared research note into the bin showing whether it Directly Tests Competing Explanations or Adds Background Without Testing the Claim.",
      pairs: [
        ["Citing exact nitrate and temperature logs that separate runoff from heat stress", "Directly Tests Competing Explanations bin"],
        ["Bringing a dictionary definition of 'ecosystem' when everyone already knows the word", "Adds Background Without Testing the Claim bin"],
        ["Quoting dated town shipping records that reveal whether rail competition preceded the flood", "Directly Tests Competing Explanations bin"],
        ["Sharing a fun trivia fact about the town mayor's favorite dog from 1855", "Adds Background Without Testing the Claim bin"],
      ],
    },
    check: {
      prompt:
        "During an eighth-grade English seminar, classmates disagree on whether a narrator truly trusts her cousin or merely pretends to trust him to stay safe. You pre-saved two text excerpts on your AAC/notes board. Which excerpt best tests those two interpretations?",
      choices: [
        "A private monologue where she hides her spare key right after smiling and calling her cousin completely dependable",
        "A descriptive paragraph detailing the faded floral curtains hanging across the cousin's front parlor window",
        "The publisher's back-cover blurb praising the author's previous bestselling mystery novels for teen readers",
      ],
      correct: 0,
    },
    reteach:
      "Think of preparation evidence like a medical test that tells two look-alike conditions apart. Background trivia tells you the topic ('mayflies are insects'), yet leaves BOTH competing explanations standing untouched. Testing evidence zooms straight onto the exact point where Explanation A predicts one outcome and Explanation B predicts another—like checking nitrate versus temperature readings, or comparing a character's public words against private actions. Highlighting that one decisive piece before class lets you probe ideas with real precision.",
    transfer: {
      setting: "at a robotics troubleshooting huddle",
      prompt:
        "Your robotics rover keeps veering left. Half the team blames a loose left wheel gear; the other half blames a coding bug in the steering sensor. Before the afternoon meeting, which prep data best helps the team decide between the two causes?",
      choices: [
        "Motor-encoder logs plus a spin-test showing the left gear slips under load even while code sends equal power to both sides",
        "An expense spreadsheet tracking how much the robotics club spent on spare lithium batteries and wires last October",
        "A laminated team poster displaying the rover's official competition number, mascot logo, and chassis weight limit",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which student demonstrates strong Grade 8 discussion preparation aimed at testing two competing explanations?",
      choices: [
        "Brings five printed pages of general background trivia without checking whether a single fact addresses the group's question",
        "Skips reviewing the assigned sources beforehand and relies solely on an off-the-cuff guess during the seminar debate",
        "Selects targeted primary data that separates Explanation A from Explanation B and preps a clear spoken, AAC, or typed citation",
      ],
      correct: 2,
      rubric: {
        what: "preparing and citing targeted research evidence that directly tests competing explanations during a discussion",
        notYet:
          "Brings general background trivia or unresearched opinions that do not distinguish between the group's competing explanations.",
        partly:
          "Brings one relevant text detail or fact from the reading, needing a cue to link it explicitly to testing one explanation against another.",
        yes: "Selects and cites decisive, relevant research ahead of time to probe assumptions and help the group determine which explanation fits the evidence.",
      },
    },
  },

  "ccss.ela.8.sl.1b": {
    materials:
      "collegial group-charter templates, decision-rule cards (Consensus Check, Weighted Criteria Matrix, Majority Vote with Dissent Note), rotating role cards, and milestone readiness trackers",
    stimulus:
      "Grade 8 Civic Showcase Group Charter — Clean-Energy Fair Booth\n• Agreed Decision Rule: Score finalist booth ideas on a 1–3 rubric (Clarity, Budget Fit, Interactive Demo); adopt the top score if every member can live with it, or refine the top two before a final check.\n• Defined Roles (All Accessible via Voice, AAC, or Shared Doc):\n  - Facilitator: Tracks turn equity and ensures AAC/typing/wait time stays protected.\n  - Readiness Tracker: Checks three deadlines (Research Mon, Model Wed, Rehearsal Thu).\n  - Recorder: Logs agreed decisions and open questions on the shared board.\n• Wednesday Check-In: Research is complete; Model wiring needs one part; Rehearsal script is 50% drafted.",
    teach:
      "Group projects in eighth grade rarely stall because students lack ideas—they stall when nobody agrees HOW decisions get made or WHO is tracking whether each piece is ready before the deadline. Following collegial discussion rules means setting a transparent decision method up front (like scoring options against agreed criteria or running a consensus check), defining clear roles that honor every member's communication pace (including AAC composing time or shared-doc input), and running brief milestone readiness checks so missing parts surface early while there is still calm time to solve them.",
    guided: {
      prompt:
        "Review the Civic Showcase Group Charter above. At Wednesday's check-in, the Readiness Tracker sees that model wiring needs one part and the script is half drafted. What collegial next move keeps the group on track before Thursday's rehearsal?",
      choices: [
        "Log both gaps calmly on the tracker, assign owners for the wiring part and script draft, and set a sync before rehearsal",
        "Stay silent until Friday morning's fair setup and assume the missing wiring part and script ending will appear on time",
        "Drop the shared group roles immediately and have one student rebuild the model and script alone overnight without checking in",
      ],
      correct: 0,
      hint: "Use the milestone check-in to surface gaps early and assign clear, collaborative ownership while keeping roles visible.",
    },
    practice: {
      prompt:
        "Two pairs inside a four-person eighth-grade documentary group deadlocked over whether to interview the school custodian or the neighborhood archivist first. Which process move applies collegial decision-making cleanly?",
      choices: [
        "Let whichever student speaks the longest choose the interview sequence while setting aside the other pair's scheduling concerns",
        "Keep repeating both preferences back and forth until the dismissal bell rings without agreeing on any selection rule",
        "Score both options on two agreed criteria—availability and opening-scene fit—and log the chosen interview order together",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Drag each team action into the bin showing whether it Supports a Collegial Process & Milestone Tracking or Undermines Shared Decision-Making.",
      pairs: [
        ["Setting a weighted criteria rule before voting and pausing so AAC and quiet members share input", "Supports a Collegial Process & Milestone Tracking bin"],
        ["Changing the team's final theme privately after class without consulting teammates", "Undermines Shared Decision-Making bin"],
        ["Reviewing a shared milestone board midweek to verify which slides, props, and captions are ready", "Supports a Collegial Process & Milestone Tracking bin"],
        ["Letting roles stay fuzzy so nobody checks whether the poster citations are complete", "Undermines Shared Decision-Making bin"],
      ],
    },
    check: {
      prompt:
        "During a collegial discussion, three teammates favor Option A while one teammate using AAC raises a practical safety concern about Option A's power cord crossing a walkway. Under healthy group norms, how should the facilitator respond?",
      choices: [
        "Close the vote immediately because three raised hands outnumber one concern and the group wants to finish early",
        "Pause the vote, log the tripping concern on the board, and refine Option A's cord path before finalizing the choice",
        "Ask the teacher to move the dissenting teammate into a different project group so the remaining three stay unanimous",
      ],
      correct: 1,
    },
    reteach:
      "Treat a Grade 8 team charter like the flight plan for a four-person crew. First, agree BEFORE debates get heated on how you will decide—such as checking against shared criteria or testing consensus while honoring minority concerns. Second, assign visible roles (Facilitator protecting equal turns and wait time, Recorder logging choices, Readiness Tracker checking deadlines). Third, run short readiness audits ('Done / In Progress / Needs Help') well ahead of due dates so everyone lands together calmly.",
    transfer: {
      setting: "organizing a school mural club",
      prompt:
        "Six eighth graders in mural club have two weeks to choose a hallway design and order paint, yet the first meeting ends with everyone sketching separately and no plan for picking one mural. What process should you propose at Meeting 2?",
      choices: [
        "Vote solely on whichever rough sketch looks boldest from across the art room without reviewing paint costs or wall size",
        "Divide the hallway wall into six unrelated mini-squares so every student paints separately without a unified design",
        "Agree on a criteria rubric (hallway fit, budget, timeline), assign supply and sketch roles, and set a Day-5 readiness check",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which eighth-grade group exemplifies strong collegial rules, role definition, and deadline readiness tracking?",
      choices: [
        "Sets a transparent decision rule early, defines rotating accessible roles, and tracks component readiness before deadlines",
        "Skips creating norms so the fastest talker calls every shot while teammates guess which poster sections remain incomplete",
        "Runs an unannounced vote while two members are absent and checks whether supplies arrived ten minutes before presenting",
      ],
      correct: 0,
      rubric: {
        what: "establishing and following an agreed group decision process, defining roles, and tracking milestone readiness toward deadlines",
        notYet:
          "Relies on informal loudest-voice choices without agreed norms, clear roles, or checks on whether project components are ready on time.",
        partly:
          "Participates in either choosing a voting rule or listing tasks, needing a cue to connect roles, equitable turn-taking, and milestone tracking.",
        yes: "Helps establish transparent decision norms, maintains clear accessible roles, and tracks component readiness proactively ahead of deadlines.",
      },
    },
  },

  "ccss.ela.8.sl.1c": {
    materials:
      "speaker-linking question stems ('How does X's point interact with Y's observation?', 'What evidence connects those two ideas?'), seminar transcript strips, and AAC/note evidence cards",
    stimulus:
      "Grade 8 History Seminar Excerpt — Urban Park Access in 1900\n• Speaker A (Tariq): 'City council records from 1898 show the new trolley line boosted park visits on Sundays by nearly triple.'\n• Speaker B (Elena): 'Meanwhile, the neighborhood letter in Document 4 complains that streetcar fares cost two hours of factory wages for families on the south side.'\n• Your Follow-Up Task: Ask ONE connecting question linking Tariq and Elena's points, and be ready to explain your link with evidence when probed.",
    teach:
      "Some of the sharpest moves in an eighth-grade seminar aren't speeches—they are connecting questions that tie two different speakers' ideas into a single sharper inquiry. Instead of asking a generic question ('What else happened?'), listen or scan captions for a tension, cause-and-effect link, or overlap between Speaker A and Speaker B. Then frame a focused question naming both ideas—and stay ready to back up your connection with concrete text evidence or observations whenever a peer or teacher asks why you linked them.",
    guided: {
      prompt:
        "Read the Urban Park Access seminar excerpt above. Which question best connects Tariq's trolley attendance data with Elena's streetcar-fare letter?",
      choices: [
        "'Tariq, do the 1898 city council records mention what paint color the streetcar company used on those Sunday trolleys?'",
        "'If Tariq's data shows tripled visits while Elena's letter shows high fares, which families rode—and who got priced out?'",
        "'Elena, when you visit local parks on weekends today, do you usually prefer riding a public bus or walking with friends?'",
      ],
      correct: 1,
      hint: "Look for the question that explicitly holds Tariq's ridership surge and Elena's fare barrier side by side to reveal a deeper insight.",
    },
    practice: {
      prompt:
        "After you ask a connecting question in science seminar linking Leo's soil-moisture data with Priya's root-depth diagram, Leo asks, 'Wait—why do you think those two charts are connected?' How should you respond?",
      choices: [
        "Cite both charts: Leo's data holds moisture past six inches, and Priya's diagram shows prairie roots reach twelve inches deep",
        "Shrug and reply that both ecology posters sounded vaguely similar during lab without pointing to any actual numbers shown",
        "Compliment Priya's neat marker color coding and ask the group whether everyone finished gluing their lab worksheets",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Drag each seminar move into the bin showing whether it Connects Multiple Speakers with Evidence or Stands Isolated from Peers' Ideas.",
      pairs: [
        ["'How does Maya's budget table change the timeline Devon proposed—especially since supplies take two weeks?'", "Connects Multiple Speakers with Evidence bin"],
        ["'I have a totally separate thought that has nothing to do with what anyone just said.'", "Stands Isolated from Peers' Ideas bin"],
        ["'Answering your question: I linked Sam's quote on page 42 with Lin's map because both show the river froze early.'", "Connects Multiple Speakers with Evidence bin"],
        ["'Can somebody repeat what chapter we are reading today?'", "Stands Isolated from Peers' Ideas bin"],
      ],
    },
    check: {
      prompt:
        "In an eighth-grade literature circle, Jordan argues the town elders hid the storm warning to prevent panic, while Aisha notes the elders had already moved their own livestock uphill. Which connecting question via voice, AAC, or chat best probes that tension?",
      choices: [
        "'Does chapter three specify exactly how many sheep and dairy cows lived in the lower river valley before the storm hit?'",
        "'Jordan, could you please reread the opening dialogue on page sixty-four aloud so everyone hears the exact phrasing again?'",
        "'How does Aisha's note that elders moved their own herds test Jordan's claim that they hid the warning to stop panic?'",
      ],
      correct: 2,
    },
    reteach:
      "Picture a connecting question like a suspension bridge anchored on two different banks. Bank 1 is Speaker A's concrete detail ('trolleys tripled visits'); Bank 2 is Speaker B's concrete detail ('fares took two hours of wages'). Your bridge asks how those two facts interact—do they reinforce each other, contradict each other, or expose a missing piece? And whenever someone asks 'Why did you build that bridge?', your answer cites the exact measurements, quotes, or observations from both sides.",
    transfer: {
      setting: "at a student-council policy Q&A",
      prompt:
        "At a school-wide recycling forum, one speaker reports that hallway bins overflow every Friday, while a custodial rep notes that 40% of hallway items get tossed in the wrong bin due to tiny labels. Which connecting question moves the Q&A deeper?",
      choices: [
        "'If tiny labels cause 40% mis-sorting, how much Friday overflow is misplaced trash—and would bold picture labels cut both?'",
        "'What exact morning hour does the municipal recycling truck usually pull up behind the school cafeteria loading dock?'",
        "'Would eighth graders generally prefer switching the hallway bins from dark blue plastic tubs to bright green metal bins?'",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which exchange demonstrates both halves of connecting speakers' ideas: asking a multi-speaker linking question AND answering a follow-up probe with relevant evidence?",
      choices: [
        "Asking one speaker a quick factual recall question and telling classmates 'Just check page four' when asked why it matters",
        "Asking how Speaker A's attendance trend links to Speaker B's bus shift, then citing survey figures when asked to explain",
        "Restating Speaker A's main sentence accurately and nodding politely while never weaving in Speaker B's observation",
      ],
      correct: 1,
      rubric: {
        what: "asking questions that explicitly link two or more speakers' ideas and answering follow-up questions with relevant evidence or observations",
        notYet:
          "Asks isolated recall or off-topic questions and gives unsupported guesses when asked to explain connections.",
        partly:
          "Links two speakers in a question or cites evidence in a reply, needing a cue to do both clearly within the same discussion.",
        yes: "Crafts probing questions that connect multiple speakers' specific points and defends those connections with relevant evidence and observations.",
      },
    },
  },

  "ccss.ela.8.sl.1d": {
    materials:
      "position-revision cards ('Initial View -> New Evidence Shared -> Qualified or Justified Position'), qualifier word bank ('under these conditions', 'except when', 'still holds because'), and AAC/written response boards",
    stimulus:
      "Grade 8 Seminar Evidence Shift — Extending Lunch by Ten Minutes\n• Your Initial Position: 'Our school should extend lunch from 25 to 35 minutes because students barely finish eating before cleanup.'\n• New Information Shared by Peer (Bus & Instructional-Minutes Coordinator Summary): Adding ten minutes to all three lunch waves cuts 15 minutes from Period 6 science labs unless dismissal shifts later—and half of sixth-grade lunch lines already finish serving in 7 minutes when the second register stays open.\n• Two Evidence-Driven Options:\n  - Qualify: Narrow or refine your view to account for the new limit.\n  - Justify: Keep your core view ONLY by citing stronger evidence that directly addresses the lab-time trade-off.",
    teach:
      "Changing or narrowing your mind when credible new evidence enters a discussion is a mark of eighth-grade intellectual rigor—not losing an argument. When a classmate shares solid new facts, resist two weak habits: brushing the facts aside as if you never heard them, or abandoning your entire position without explaining why. Instead, name the new information fairly, then either *qualify* your position by adding precise conditions ('Extending lunch only makes sense if we open the second register first instead of cutting lab time') or *justify* keeping your position by explaining with clear evidence why your original reasoning still outweighs the new concern.",
    guided: {
      prompt:
        "Read the Extending-Lunch Seminar excerpt above. Which response best acknowledges the peer's new information and *qualifies* your original position thoughtfully?",
      choices: [
        "'That schedule sheet does not change my vote—I still want 35-minute lunches even if Period 6 science labs lose time.'",
        "'Okay, never mind my proposal at all—students clearly never needed extra lunch minutes and my first idea made zero sense.'",
        "'Losing 15 lab minutes limits a flat ten-minute jump, so let's open Register 2 first and add five minutes only if waits stay high.'",
      ],
      correct: 2,
      hint: "Look for the response that explicitly acknowledges the lab-time constraint and adjusts the original claim with a specific condition.",
    },
    practice: {
      prompt:
        "In an eighth-grade earth-science debate, you argued solar panels alone can power the school's greenhouse. A classmate shares winter-cloud logs showing 14 straight overcast days in January. Which statement properly qualifies your view?",
      choices: [
        "'Those winter weather logs look exaggerated to me, so my original solar-only greenhouse design still requires zero adjustments.'",
        "'January's 14 overcast days limit solar alone, so I'd qualify my plan to pair solar panels with battery or grid backup in winter.'",
        "'One cloudy stretch proves solar power fails completely, so our class should drop renewable greenhouse power altogether.'",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Drag each response to new peer evidence into either the Thoughtfully Qualified or Justified bin or the Ignores Evidence or Flips Without Reasoning bin.",
      pairs: [
        ["'Your water-cost data changes the scope: rooftop gardens fit south-facing roofs best where rain barrels offset irrigation.'", "Thoughtfully Qualified or Justified bin"],
        ["'Whatever, I am sticking to my first opinion because I picked it first.'", "Ignores Evidence or Flips Without Reasoning bin"],
        ["'I recognize the startup fee you cited, yet I'm keeping my proposal because the five-year utility savings pay back the fee twice over.'", "Thoughtfully Qualified or Justified bin"],
        ["'You mentioned one problem, so I instantly agree with everything you said instead.'", "Ignores Evidence or Flips Without Reasoning bin"],
      ],
    },
    check: {
      prompt:
        "Suppose you decide to *justify* keeping your core position even after a peer introduces a valid counter-fact about upfront costs for bike lockers. What makes a justification intellectually honest rather than stubborn?",
      choices: [
        "Naming the upfront cost directly and citing verified evidence—like a city grant covering 80%—that addresses it cleanly",
        "Repeating your original slogan about bike commuting louder until classmates move past the upfront installation figure",
        "Dismissing budget numbers entirely by arguing financial estimates never matter when judging school facility proposals",
      ],
      correct: 0,
    },
    reteach:
      "Think of a thoughtful position like a weather forecast updated with fresh radar: new measurements either tighten the boundary ('rain mainly north of the river' = qualifying) or get weighed against stronger data ('still clear because dry winds are stronger' = justifying). Either way, Step 1 is ALWAYS acknowledging what your classmate actually brought to the table ('Your data on X shows...'). Step 2 shows exactly how that fact narrows, refines, or tests your view.",
    transfer: {
      setting: "at a teen advisory library board",
      prompt:
        "You initially recommended buying only print audiobooks on CD for the teen room. Another board member shares circulation data showing 88% of teen patrons borrow digital audio on phones, though 12% without home Wi-Fi still rely on standalone players. How do you qualify your view?",
      choices: [
        "'Ignore the phone-borrowing stats completely and keep spending 100% of the teen audiobook budget on plastic CD sets.'",
        "'That 88% digital demand shifts my view: fund downloadable audio mostly, while keeping standalone players for the 12% offline.'",
        "'Since teen patrons prefer different listening formats, let's stop purchasing any new audiobooks for the library room.'",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which eighth grader demonstrates mature Grade 8 reasoning when classmates introduce strong new evidence during a seminar?",
      choices: [
        "Acts as though the classmate's data was never spoken and rereads their original opening conclusion completely unchanged",
        "Drops every single piece of their own verified evidence right away without stating what changed or why they switched",
        "Names the peer's new evidence directly and explains clearly where it narrows their view or why stronger proof outweighs it",
      ],
      correct: 2,
      rubric: {
        what: "acknowledging new information shared by others and thoughtfully qualifying or justifying one's own position in light of the evidence",
        notYet:
          "Dismisses credible new information from classmates or flips positions abruptly without linking the shift to specific evidence.",
        partly:
          "Acknowledges a classmate's new fact briefly, needing a cue to show precisely how it limits, refines, or tests the original claim.",
        yes: "Explicitly integrates new peer information and clearly qualifies or justifies their position using logical reasoning and comparative evidence.",
      },
    },
  },

  "ccss.ela.8.sl.2": {
    materials:
      "multimedia motive-analysis cards (Format, Sponsor/Source, Target Audience, Stated Purpose vs. Underlying Social/Commercial/Political Motive) and contrasting media clip summaries",
    stimulus:
      "Three Media Presentations About Teen Energy Drinks\n• Clip A (30-second vertical influencer reel): Paid hashtag '#HydraBoltPartner' tucked in tiny grey font; shows an esports champion winning right after cracking a bright neon can; caption urges 'Grab a 12-pack before finals!' — zero mention of caffeine milligrams.\n• Clip B (Public-health department infographic): Funded by county health office; compares caffeine levels across sodas, coffee, and energy drinks against pediatric daily limits; links to free sleep-hygiene tools.\n• Clip C (Candidate town-hall video): Posted by a state representative's reelection committee; highlights a proposed age-limit bill on high-caffeine drinks while asking viewers to sign a campaign mailing list.",
    teach:
      "Every time information reaches you—through a slick vertical reel, a museum video, a podcast ad, or a town-hall slide deck—its creator chose BOTH a format and a framing angle for a reason. In Grade 8 media literacy, you look beneath the surface topic ('energy drinks' or 'city transit') to ask two sharp questions: What is the stated purpose (inform, entertain, persuade), and what social, commercial, or political motive sits behind how it is packaged? Clues like who paid for it, which facts were magnified or left out, and what the ending asks viewers to buy, share, or vote for reveal why the message was crafted that exact way.",
    guided: {
      prompt:
        "Compare Clip A, Clip B, and Clip C above. What clues in Clip A reveal a primarily commercial motive rather than neutral health education?",
      choices: [
        "Tiny paid-partner tagging, victory framing, omitted caffeine levels, and a closing push to buy a 12-pack before finals",
        "The vertical mobile video shape alone, because platform rules require every short vertical clip online to advertise drinks",
        "The brief mention of school finals, because only government health departments ever discuss teen study habits or sleep",
      ],
      correct: 0,
      hint: "Check the sponsor tag, the omitted safety data, and the specific action Clip A wants viewers to take at the end.",
    },
    practice: {
      prompt:
        "Look again at Clip C (the candidate town-hall video about an age-limit bill that ends by collecting campaign mailing-list sign-ups). Which analysis best describes its purpose and underlying motive?",
      choices: [
        "A purely commercial product ad built to boost retail sales of bright neon energy-drink packs ahead of eighth-grade finals",
        "A civic-persuasive clip with a political motive: spotlighting a youth-safety bill to win voters and grow a campaign list",
        "A strictly neutral scientific broadcast funded by an independent lab with zero advocacy goal or voter outreach effort",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Drag each media presentation clue into the motive bin—Commercial Motive, Political Motive, or Social / Public-Interest Motive—that it most strongly signals.",
      pairs: [
        ["Hidden '#BrandPartner' disclosure paired with a discount code and checkout link", "Commercial Motive bin"],
        ["Action alert funded by a campaign committee urging voters to back a specific candidate's bill", "Political Motive bin"],
        ["Non-sponsored county health chart comparing caffeine doses with free sleep-planning links", "Social / Public-Interest Motive bin"],
        ["Youth-led neighborhood documentary sharing transit rider stories to encourage accessible bus benches", "Social / Public-Interest Motive bin"],
      ],
    },
    check: {
      prompt:
        "An apparel company releases a cinematic short documentary about ocean plastics—with its brand logo in every corner and a closing link to buy its $65 'eco-hoodie' while sharing zero data on how much plastic each hoodie actually removes. How should a critical eighth-grade viewer judge its motive?",
      choices: [
        "Treat the brand as completely non-commercial simply because the video uses moody documentary narration and ocean waves",
        "Conclude that ocean plastic pollution must be fabricated purely because a clothing company mentioned it inside an ad",
        "Spot that it borrows documentary style to drive commercial branding and hoodie sales while omitting real cleanup numbers",
      ],
      correct: 2,
    },
    reteach:
      "When evaluating why information was packaged a specific way, run a quick four-clue scanner: (1) Funder—who paid to produce or boost it? (2) Format—why a flashy 20-second reel instead of a full chart? (3) Omissions—which numbers or counterpoints quietly disappeared? (4) Call to Action—buy something (commercial), vote/sign for a campaign (political), or shift community behavior/awareness (social)? Reading those four clues together keeps you in the driver's seat across every screen.",
    transfer: {
      setting: "evaluating a community ballot mailer",
      prompt:
        "Your family receives a glossy postcard opposing a local library bond. It shows a giant red 'TAX HIKE!' banner in dramatic font, omits the actual $12-per-year household estimate, and lists 'Paid for by Commercial Property Owners Alliance' in tiny print at the bottom. What motive and framing clues stand out?",
      choices: [
        "Political and financial self-interest: alarmist framing and omitted household cost aim to rally votes against the bond",
        "Balanced public-interest education: the postcard weighs both the exact yearly homeowner cost and new library services",
        "Commercial retail entertainment: the postcard advertises a grand-opening weekend sale at a downtown bookstore chain",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which media analysis best demonstrates Grade 8 skill in inferring purpose and evaluating social, commercial, or political motives behind a presentation?",
      choices: [
        "Rating a presentation strictly on crisp animation quality without checking who paid for it or which metrics were left out",
        "Dismissing every online chart or clip as equally untrustworthy without separating funding sources from public-health data",
        "Weighing format, funding source, omitted details, and call to action to distinguish commercial, political, or social motives",
      ],
      correct: 2,
      rubric: {
        what: "analyzing media format, source, framing, and call to action to evaluate the social, commercial, or political motives behind a presentation",
        notYet:
          "Accepts a media presentation at face value or focuses only on surface topic without examining source, format choices, or underlying motives.",
        partly:
          "Spots an obvious advertisement or campaign cue, needing a prompt to connect specific framing choices or omissions to commercial, political, or social motives.",
        yes: "Systematically analyzes format, funding source, omitted details, and audience call to action to infer purpose and evaluate social, commercial, or political motives.",
      },
    },
  },

  "ccss.ela.8.sl.3": {
    materials:
      "argument-mapping graphic organizers (Claim -> Supporting Reasons -> Relevant & Sufficient Evidence vs. Irrelevant / Red-Herring Details) and speech transcript excerpts",
    stimulus:
      "Grade 8 Speech Excerpt — Proposal to Eliminate Single-Use Plastic Cutlery in the Cafeteria\n• Speaker's Claim: 'Our middle school should switch from disposable plastic forks to washable metal cutlery starting next semester.'\n• Detail 1: 'A three-week cafeteria waste audit showed students discarded 11,400 plastic utensils—filling 38 trash bags.'\n• Detail 2: 'Our school's varsity robotics team won first place at regionals last year, proving our students care deeply about excellence.'\n• Detail 3: 'District kitchen staff confirmed the existing commercial dishwasher can sanitize metal trays and utensils at 180°F without buying new equipment.'",
    teach:
      "Confident delivery and impressive-sounding facts can easily disguise weak reasoning when you listen to a speech or watch a video debate. In Grade 8 argument evaluation, you map a speaker's exact structure—Claim, Reasoning, and Evidence—and ask three strict tests: Is each detail *relevant* (does it actually prove THIS specific claim)? Is the evidence *sufficient* (enough solid proof, not just one lone anecdote)? And did the speaker slip in *irrelevant* filler that sounds flattering or dramatic without moving the logical case forward an inch?",
    guided: {
      prompt:
        "Map the Cafeteria Cutlery Speech above. Which detail sounds inspiring on the surface yet is *irrelevant* to proving that the school should adopt washable metal cutlery?",
      choices: [
        "Detail 1, because counting 11,400 tossed plastic forks over three weeks has no connection to cafeteria waste volume",
        "Detail 2, because a regional robotics trophy sounds impressive yet has no logical link to cutlery waste or dishwashing",
        "Detail 3, because confirming kitchen dishwashers sanitize metal forks at 180°F adds nothing to practical feasibility",
      ],
      correct: 1,
      hint: "Ask which detail could be deleted completely without weakening the logical case for switching cafeteria utensils.",
    },
    practice: {
      prompt:
        "In a spoken pitch arguing that eighth graders need later school start times for adolescent sleep health, a speaker cites: (A) a three-year pediatric sleep study across 20 middle schools, (B) attendance drops during Period 1, and (C) the fact that the school building's brick exterior was repainted in 2019. Which evaluation of relevance and sufficiency is sharpest?",
      choices: [
        "Detail C is the strongest piece because freshly painted brick proves the district can afford any morning schedule shift",
        "All three facts are equally relevant and sufficient because every single sentence mentions the exact same middle school",
        "A and B support sleep health while C about brick paint is irrelevant—and bus-route logistics are still needed for sufficiency",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Drag each piece of spoken evidence for the claim 'Our city should add shaded benches along Elm Street' into either the Relevant & Supporting Evidence bin or the Sounds Persuasive But Irrelevant bin.",
      pairs: [
        ["Pedestrian counts showing 140 older adults walk Elm Street's unshaded half-mile daily", "Relevant & Supporting Evidence bin"],
        ["'Elm Street was named after a famous poet whose poems are still taught in colleges!'", "Sounds Persuasive But Irrelevant bin"],
        ["Surface temperature readings showing unshaded sidewalks hit 118°F on July afternoons", "Relevant & Supporting Evidence bin"],
        ["'Our mayor once ran a marathon in another state and loves outdoor fitness!'", "Sounds Persuasive But Irrelevant bin"],
      ],
    },
    check: {
      prompt:
        "A student claims 'Every eighth grader at Lincoln Middle prefers digital textbooks over print books' and offers only one piece of evidence: 'My best friend and I love reading on our tablets.' What flaw in the argument should you identify?",
      choices: [
        "Insufficient evidence: two friends' personal preferences cannot logically prove what every eighth grader prefers",
        "Off-topic evidence: reading textbooks on school tablets has zero connection to the question of digital formats",
        "Complete sufficiency: two enthusiastic tablet readers supply strong enough proof to speak for an entire grade",
      ],
      correct: 0,
    },
    reteach:
      "Evaluate a speaker's argument like a careful structural inspector checking bridge cables. First, write down the exact Claim at the top. Next, test every supporting detail with one ruthless question: 'Even if this detail is 100% true, does it actually hold up THIS claim?' Flattering pride points ('our team won trophies!'), emotional detours, or famous quotes on unrelated topics snap right off—they are irrelevant. Finally, check sufficiency: is one anecdote trying to carry the weight of a whole schoolwide claim?",
    transfer: {
      setting: "listening to a podcast product debate",
      prompt:
        "On a teen tech podcast, a host claims 'Brand Z noise-canceling headphones block classroom chatter better than any competitor' and backs it up by noting 'Brand Z has two million followers and comes in six metallic colors.' What is the strongest critique of the host's case?",
      choices: [
        "The case is already sufficient because two million social followers reliably confirm top acoustic engineering quality",
        "Followers and metallic finishes are irrelevant to noise blocking; relevant proof requires side-by-side decibel lab tests",
        "The host should keep the follower stats as primary proof and add two more color swatches to strengthen the argument",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which critique best demonstrates Grade 8 skill in delineating a speaker's argument and spotting persuasive-sounding yet irrelevant evidence?",
      choices: [
        "Maps the claim, verifies relevant proof, flags flashy irrelevant details, and identifies gaps affecting sufficiency",
        "Scores whichever speaker uses the most inspiring school-pride compliments as having the strongest logical argument",
        "Labels every quantitative statistic in a speech irrelevant whenever you personally disagree with the speaker's stance",
      ],
      correct: 0,
      rubric: {
        what: "mapping a speaker's claim and reasoning, evaluating relevance and sufficiency of evidence, and spotting irrelevant persuasive-sounding details",
        notYet:
          "Accepts flashy or flattering details as strong proof without testing whether they logically connect to the speaker's actual claim.",
        partly:
          "Identifies a speaker's main claim or spots one weak detail, needing a prompt to distinguish irrelevance from insufficiency with clear reasoning.",
        yes: "Accurately maps claim, reasoning, and evidence, pinpoints persuasive-sounding irrelevant details, and judges whether remaining evidence is sufficient.",
      },
    },
  },

  "ccss.ela.8.sl.4": {
    materials:
      "presentation architecture cards (Core Finding -> Linked Evidence -> Reasoning Bridge -> Memorable Takeaway), accessible audience-connection checklists (voice, AAC, sign, slides, comfortable visual focus), and cue strips",
    stimulus:
      "Grade 8 Lab-Finding Presentation Outline — Urban Tree Canopy & Sidewalk Cooling\n• Core Finding (Highlighted Up Front): 'Blocks with at least 30% tree canopy stayed an average of 7.4°F cooler than treeless blocks during afternoon walks.'\n• Reasoning Bridge: 'Shade blocks direct solar radiation from baking dark asphalt—which explains why temperature dropped sharply even one street over.'\n• Supporting Detail: 'Across 12 paired thermometer readings at 3:00 PM, shaded Maple Ave averaged 84.2°F while unshaded Cedar Ave averaged 91.6°F.'\n• Accessible Audience Orientation: Orient calmly toward the room (comfortable eye gaze, glancing at a focal spot, or pointing cleanly between slide/AAC display and listeners) and signal the key takeaway clearly.",
    teach:
      "Presenting a Grade 8 finding is more than reading numbers off a lab sheet—your job is to guide listeners through the logic so they clearly see *what* you found, *how* your evidence proves it, and *which* core takeaway deserves to stick in their memory. Structure each point with a clear claim, concrete supporting details, and an explicit reasoning bridge that explains why the numbers matter. Keep audience connection inclusive and comfortable: whether you deliver through spoken voice, an AAC readout, sign with an interpreter, or captioned slides—and whether you use direct eye contact or comfortable room orientation toward a focal spot—deliberate emphasis and clear pacing make your key finding unmistakable.",
    guided: {
      prompt:
        "Review the Urban Tree Canopy Outline above. Why does placing the 'Reasoning Bridge' right beside the 84.2°F versus 91.6°F readings strengthen the presentation?",
      choices: [
        "Audience members prefer hearing long sequences of raw afternoon thermometer rows without any scientific mechanism attached",
        "Including a brief reasoning sentence lets presenters remove all actual thermometer readings from their science slides",
        "It links the raw temperature drop directly to shade blocking asphalt heat, helping listeners remember the core finding",
      ],
      correct: 2,
      hint: "Think about what turns two isolated thermometer numbers into a defended, memorable scientific finding.",
    },
    practice: {
      prompt:
        "Maya is defending her eighth-grade history finding that telegraph lines transformed 1860s newspaper reporting, and she prefers looking toward a calm focal point above the back wall while presenting with captioned slides and AAC/voice. Which delivery plan keeps her audience guided clearly?",
      choices: [
        "State her finding, link two dated papers with clear reasoning, orient steadily toward the room, and spotlight the takeaway",
        "Keep her eyes locked on the podium floor reading twelve unsorted dates in one flat sweep without signaling a main conclusion",
        "Force uncomfortable eye stares at classmates while skipping her dated newspaper slides so the talk wraps up a minute early",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Drag each presentation move into the bin showing whether it Guides the Audience Through Defended Evidence or Leaves Listeners Hunting for the Point.",
      pairs: [
        ["Opening with the core finding and explicitly stating 'Here is why those three measurements matter'", "Guides the Audience Through Defended Evidence bin"],
        ["Reading fourteen raw spreadsheet rows aloud without explaining what pattern they prove", "Leaves Listeners Hunting for the Point bin"],
        ["Pausing before the closing sentence and highlighting the exact takeaway on a slide or AAC readout", "Guides the Audience Through Defended Evidence bin"],
        ["Burying the central conclusion in a whispered side remark after turning away from the room", "Leaves Listeners Hunting for the Point bin"],
      ],
    },
    check: {
      prompt:
        "While defending a math-modeling finding on cafeteria line wait times, Devon notices classmates tracking his first two charts well yet looking unsure what conclusion he wants them to remember. Which verbal, signed, or AAC signposting move fixes that immediately?",
      choices: [
        "Use a clear emphasis cue—'The core takeaway from both charts: opening Register 2 halves peak waits'—pointing to the bar",
        "Insert three unrelated bonus bar charts from another middle school's bus loop to fill out the remaining presentation time",
        "Close the slide deck right away and pass out blank scratch sheets so classmates write their own cafeteria conclusions",
      ],
      correct: 0,
    },
    reteach:
      "Think of yourself as a trail guide leading listeners across unfamiliar data. If you only recite raw coordinates ('84.2, 91.6, 12 readings'), listeners lose the path. Instead, plant three bright trail markers: (1) Flag the destination up front ('Here is our core finding'), (2) Explain how each piece of evidence proves the claim ('This matters because...'), and (3) Highlight the single takeaway calmly at the end using comfortable room orientation, clean pacing, and whichever delivery mode—voice, AAC, sign, or captioned display—works best for you.",
    transfer: {
      setting: "presenting to a school-board committee",
      prompt:
        "You have three minutes to present your eighth-grade survey finding that 74% of bus riders want bike-rack lights at the south gate. How do you structure your presentation so board members remember your defended conclusion?",
      choices: [
        "Read all 120 raw student survey IDs in order without grouping totals or linking the numbers to evening lighting safety",
        "Open with a long childhood bike story and mention the 74% figure only if a board member asks about student surveys later",
        "Lead with the 74% finding, tie it to winter sunset observations, orient clearly to the room, and restate the south-gate fix",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which eighth-grade presentation plan best defends a finding and guides listeners smoothly through the evidence?",
      choices: [
        "Projects a dense wall of unedited lab notes and leaves listeners to sort out which claim matters most after class ends",
        "Highlights the core finding, connects details with sound reasoning, uses comfortable room delivery, and cues the takeaway",
        "Rehearses flashy opening jokes while leaving out the concrete measurements and logical links behind the central claim",
      ],
      correct: 1,
      rubric: {
        what: "defending a finding with logical reasoning, relevant concrete details, clear signposting of key points, and accessible audience-oriented delivery",
        notYet:
          "Lists unlinked facts or opinions without stating a clear finding, explaining how evidence supports it, or orienting delivery toward the audience.",
        partly:
          "Presents a clear finding with relevant facts, needing a cue to add an explicit reasoning bridge or highlight the main takeaway for listeners.",
        yes: "Defends a clear finding with connected evidence and sound reasoning, spotlights key points intentionally, and guides listeners cleanly via comfortable, accessible delivery.",
      },
    },
  },

  "ccss.ela.8.sl.5": {
    materials:
      "multimedia storyboard planners (Display Medium + Second Medium: audio/video clip, diagram, tactile model, or live data map), captioning checklists, and slide-cue cards",
    stimulus:
      "Grade 8 Multimedia Integration Plan — Protecting Local Pollinator Corridors\n• Part 1 (Clarifying the Pattern — Visual Map Display): Annotated neighborhood GIS map shading fragmented lawns in gray and native wildflower strips in gold, making the habitat gap visible in three seconds.\n• Part 2 (Strengthening Why It Matters — Second Medium: 20-Second Captioned Field Clip): Short captioned video of a neighborhood gardener explaining how bumblebee visits tripled after planting milkweed beside a bus stop.\n• Integration Rule: Each medium enters at the exact moment it clarifies evidence or deepens reasoning—never playing distracting background clips while you explain unrelated points.",
    teach:
      "Strong multimedia in an eighth-grade presentation is not clip-art decoration tacked onto a slide at the last minute—it is part of the reasoning itself. When you weave a visual display (like an annotated chart, map, or diagram) into one part of your talk and a complementary second medium (like a short captioned audio/video interview, tactile model, or animated comparison) into another, each medium does a job plain words alone cannot do as clearly. Introduce each piece right where listeners need it, keep captions and readable labels visible for full access, and explain directly what the audience should notice in it.",
    guided: {
      prompt:
        "Examine the Pollinator Corridors Multimedia Plan above. Why does pairing the shaded GIS map in Part 1 with the 20-second captioned gardener clip in Part 2 strengthen the talk more than using two identical bullet-point slides?",
      choices: [
        "The map clarifies spatial habitat gaps at a glance, while the captioned field clip supplies real community proof of impact",
        "Any presentation containing embedded video files automatically earns top rubric marks regardless of topic relevance",
        "Pairing a visual map with a gardener clip lets the presenter stay silent and skip explaining how either links to the claim",
      ],
      correct: 0,
      hint: "Notice the distinct analytical job each medium performs—spatial clarity in Part 1 and human/real-world proof in Part 2.",
    },
    practice: {
      prompt:
        "Presenting on how noise barriers protect homes beside highways, an eighth grader displays a decibel bar chart during their data section. Which second medium best strengthens a *different* part of their reasoning?",
      choices: [
        "A looping cartoon graphic of bouncing sports cars playing in the corner of every slide throughout the whole talk",
        "A 15-second captioned audio sample comparing 78 dB open highway roar against 62 dB behind a barrier to show real impact",
        "Eight extra slides pasting full encyclopedia paragraphs about highway concrete history in tiny light-gray font",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Drag each multimedia choice into either the Integrates Media Into Reasoning bin or the Decorative or Distracting Clutter bin.",
      pairs: [
        ["Showing an annotated water-cycle diagram right while explaining evaporation loss", "Integrates Media Into Reasoning bin"],
        ["Adding flashing confetti GIFs on every slide corner during a serious history talk", "Decorative or Distracting Clutter bin"],
        ["Playing a 15-second captioned witness audio clip to reinforce a civic claim, then unpacking its key line", "Integrates Media Into Reasoning bin"],
        ["Pasting an unlabeled screenshot of a complex spreadsheet nobody past row one can read", "Decorative or Distracting Clutter bin"],
      ],
    },
    check: {
      prompt:
        "You plan to weave a 20-second historical radio broadcast clip into your eighth-grade social-studies presentation. What accessibility and reasoning step ensures every classmate—including deaf, hard-of-hearing, and AAC/caption-relying learners—gets the full impact?",
      choices: [
        "Play the crackly archival audio with zero captions and move right to the next slide without saying what to listen for",
        "Replace the clip with twenty dense lines of unformatted script without flagging which sentence supports your thesis",
        "Frame what the clip proves first, show readable synced captions or transcript lines, and link the quote back afterward",
      ],
      correct: 2,
    },
    reteach:
      "Treat multimedia like co-presenters joining you onstage for specific beats of your argument. Co-presenter 1—your visual display (chart, map, or cross-section)—makes patterns and numbers instantly visible. Co-presenter 2—your second medium (a short captioned clip, acoustic sample, or physical model)—proves *why* that pattern matters in real life. Always introduce each co-presenter before clicking play, keep captions and high-contrast labels on, and unpack what the audience just saw or heard right afterward.",
    transfer: {
      setting: "pitching a robotics prototype to mentors",
      prompt:
        "Pitching a stair-climbing rover prototype to engineering mentors, you already have a clean labeled schematic diagram on Slide 2. Which second medium integrated during your testing section best proves your prototype's real-world claim?",
      choices: [
        "A cinematic stock video of space rockets blasting off into orbit paired with loud electronic background music",
        "A 12-second captioned slow-motion clip of the rear tread gripping a 6-inch step, paused right where torque shifts",
        "A photo grid showing fifteen hallway selfies your club took during snacks before assembling the rover chassis",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which eighth-grade presentation design best weaves a visual display and a second medium into different parts of the reasoning?",
      choices: [
        "Uses an annotated chart in Section 2 to clarify data and a framed, captioned 20-second interview in Section 3 to show impact",
        "Decorates every slide corner with random stock icons unrelated to the argument while playing upbeat music under your voice",
        "Inserts a four-minute uncaptioned video straight into the middle of class without framing or unpacking how it proves the claim",
      ],
      correct: 0,
      rubric: {
        what: "strategically integrating a visual display and a complementary second medium into distinct parts of a presentation to clarify evidence and strengthen reasoning",
        notYet:
          "Adds decorative or unlabeled visuals/clips without connecting them to the reasoning or ensuring accessible captions and framing.",
        partly:
          "Includes one relevant chart or clip, needing a cue to integrate a complementary second medium or unpack how each strengthens the claim.",
        yes: "Weaves an accessible visual display and a purposeful second medium into distinct parts of the talk, framing and explaining how each clarifies evidence and impact.",
      },
    },
  },

  "ccss.ela.8.sl.6": {
    materials:
      "register-translation paired cards (Peer/Community Register <-> Formal Academic/Civic Register), nuance-qualifier highlighters ('only when', 'unless', 'while preserving'), and AAC/written script editors",
    stimulus:
      "Same Nuanced Idea Across Two Valid Registers (Respecting Home & Peer Language)\n• Core Nuance to Preserve: Extending library hours until 5:30 PM helps homework completion *only if* a late activity bus runs—otherwise car-free riders still miss out.\n• Peer Group-Chat / Hallway Register: 'Honestly, keeping the library open till 5:30 is awesome, *as long as* the late bus actually runs—without it, half of us riding buses still can't stay.'\n• Formal School-Board Register: 'Extending library access until 5:30 PM will meaningfully expand study time, *provided that* the district pairs it with a 5:45 PM activity bus so transit-dependent students have equal access.'\n• Linguistic Respect Principle: Casual peer speech and home dialects are rich, rule-governed varieties; formal English is an additional register chosen for specific civic and academic contexts—and shifting register should NEVER erase your nuanced condition.",
    teach:
      "Switching register in eighth grade is not about treating casual speech or home dialects as lesser—every community variety carries expressive precision and value. Shifting register simply means matching your tone and word choice to the specific audience and setting, such as moving between a relaxed hallway debrief with friends and a formal school-board pitch or lab defense. The real Grade 8 challenge is *keeping your nuance intact*: when you tighten slang into formal academic phrasing—or translate a stiff report into plain peer conversation—make sure the crucial qualifier ('only if,' 'provided that,' 'except when') travels safely into both versions.",
    guided: {
      prompt:
        "Compare the Peer Register and Formal School-Board Register versions above. What key element did the speaker carefully preserve across BOTH versions?",
      choices: [
        "Every casual phrase from the hallway chat pasted unchanged directly inside the formal district board testimony",
        "A sweeping guarantee that extending library hours alone solves every homework challenge across the entire school",
        "The crucial condition that later library hours work only when paired with a late activity bus for transit riders",
      ],
      correct: 2,
      hint: "Look for the italicized condition ('as long as' / 'provided that') that protects the exact meaning in both contexts.",
    },
    practice: {
      prompt:
        "In a casual team huddle, Maya says: 'Switching to reusable trays saves a ton of trash, *though* it only works if we give kitchen staff ten extra minutes for rinsing.' Which formal version for the principal's sustainability council shifts register cleanly WITHOUT losing her qualification?",
      choices: [
        "'Reusable trays cut cafeteria waste substantially, provided the schedule adds ten extra minutes for kitchen rinsing.'",
        "'Switching to reusable trays eliminates cafeteria waste completely with zero adjustments to daily kitchen schedules.'",
        "'Reusable trays totally crush cafeteria trash, so the principal should definitely roll them out right away next week.'",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Drag each adapted statement into the bin showing whether it Fits a Formal Academic/Civic Register With Nuance Intact or Fits Casual Peer Talk / Drops Key Nuance.",
      pairs: [
        ["'Although the solar pump lowers electric bills, its winter output still requires battery storage during cloudy weeks.'", "Formal Register With Nuance Intact bin"],
        ["'Solar pumps are super cool and basically fix everything all year long!'", "Casual Peer Talk or Dropped Nuance bin"],
        ["'While peer tutoring raised math scores overall, eighth graders benefited most when sessions focused on one targeted skill.'", "Formal Register With Nuance Intact bin"],
        ["'Yeah, tutoring helped a bunch, especially when we didn't try to cram five chapters at once.'", "Casual Peer Talk or Dropped Nuance bin"],
      ],
    },
    check: {
      prompt:
        "An eighth grader writes a formal science conclusion: 'Water filtration improved clarity significantly, except during heavy storm surges when silt exceeded filter capacity.' Now she explains the same finding informally to a sixth-grade buddy via voice or AAC. Which adaptation fits the younger peer context while keeping the exact nuance?",
      choices: [
        "'Our filter cleaned all the creek water sparkling clear every single day, even right after massive rainstorms!'",
        "'The filter made the water way clearer most days, except during heavy storms when extra mud clogged it up.'",
        "'Hydrological particulate attenuation remained optimal absent severe meteorological precipitation anomalies.'",
      ],
      correct: 1,
    },
    reteach:
      "Think of shifting register like translating a song between acoustic guitar and a full school orchestra: the instrumentation fits the venue, yet the melody stays unmistakably the same. Your home dialect and casual peer talk are powerful instruments for everyday connection; formal academic English is another instrument built for hearings, formal essays, and civic briefings. Before switching from one setting to the other, underline the 'hinge word' holding your nuance ('only if,' 'except when,' 'while still') and verify that exact hinge survives intact in the new version.",
    transfer: {
      setting: "testifying at a parks committee",
      prompt:
        "With friends at the skatepark, you said: 'Adding lights by the bowls is a huge win, *just* aim them downward so neighbors' windows don't get blasted at night.' Which adaptation delivers that exact nuanced message to the city parks committee?",
      choices: [
        "'Adding skatepark lights is a fantastic upgrade and neighboring homes will experience zero evening glare whatsoever.'",
        "'Hey committee, skatepark lights are super chill as long as you don't blast bright beams into houses next door.'",
        "'Dusk skatepark lighting expands safe recreation, provided downward shields prevent glare into nearby homes.'",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which student demonstrates Grade 8 command of adapting register across contexts while preserving nuance and respecting linguistic diversity?",
      choices: [
        "Treats formal English as the sole valid way to speak even with friends and deletes limiting conditions to sound bolder",
        "Shifts a qualified idea smoothly between peer and formal phrasing across voice, AAC, or text while keeping the condition",
        "Drops casual hallway slang unchanged into a formal grant pitch and omits the main exception to shorten the statement",
      ],
      correct: 1,
      rubric: {
        what: "adapting the same nuanced, qualified idea appropriately across formal and informal contexts while preserving its exact condition and respecting linguistic diversity",
        notYet:
          "Keeps the same register regardless of audience or flattens away the crucial qualification when rewording for a new setting.",
        partly:
          "Adjusts tone toward formal or informal wording for the audience, needing a prompt to preserve the exact limiting condition cleanly.",
        yes: "Flexibly shifts between formal academic/civic and informal peer registers across modes while keeping every essential qualification intact.",
      },
    },
  },
};
