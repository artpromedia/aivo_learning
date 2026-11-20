/**
 * Wave 4 lesson sources — Grades 11–12 Speech and Communication (Echo).
 * Covers all 23 skills in shard `speech-g11-12` (16 Grade 11 + 7 Grade 12)
 * bound to `k12w2-speech-9-12`.
 *
 * SLP-grounded, neurodiversity-affirming authoring commitments (R11–R15):
 *   - Spoken voice quality, accent, home dialect, vocal timbre, or fluency
 *     smoothness is never graded or scored digitally; every digital activity
 *     checks communication strategy recognition, pragmatic/workplace/college
 *     discourse reasoning, ADA/post-secondary self-advocacy, vocal-health
 *     triage awareness, AAC partner coaching, or auditory/visual sound-pattern
 *     contrast analysis. Live spoken production requires credentialed SLP
 *     observation.
 *   - Spoken voice, AAC speech-generating devices, low-tech communication
 *     boards, alphabet/spelling cards, sign language, interpreters, typing,
 *     written notes, email/portal messaging, 711/IP Relay, live captions,
 *     switch scanning, and choosing to pass or rest are honored equally.
 *   - Articulation/phonology/intelligibility skills carry explicit
 *     `targetPhonemes` in slash notation, and every `sort` activity uses clean
 *     4-pair, 2-bin category classifications compiled to `drag_drop`.
 *   - Age-respectful Grades 11–12 young-adult voice (ages 16–18): job and
 *     apprenticeship interviews, college disability services, clinical and
 *     pharmacy counters, civic hearings, seminars, and adult transition plans.
 */
export const lessons = {
  // ═══════════════════════════════ GRADE 11 ═══════════════════════════════

  "aivo.speech.11.activity-voice-routine": {
    materials:
      "a three-stage activity voice plan sheet (Before / During / After), room-temperature water, amplification checklist, non-menthol lozenge note card, and visual/text floor-signal cards",
    stimulus:
      "Debate Tournament Voice Care Plan — Naomi (Grade 11, Four-Round Saturday Meet)\n" +
      "• Before Rounds: Drink water steadily the night before and morning of the meet; do two minutes of relaxed lip trills or soft humming; verify podium microphone placement before Round 1.\n" +
      "• During Rounds: Speak at conversational volume into the microphone instead of projecting over hallway chatter; sip room-temperature water between speeches; use typed partner notes during prep periods.\n" +
      "• After Rounds: Take twenty minutes of quiet vocal rest on the return bus; switch to texting or AAC chat with teammates; rehydrate before evening plans.",
    teach:
      "Long debate meets, stage runs, and retail shifts ask a lot of your voice. Think of vocal care like pacing for a long hike. Plan simple supports before, during, and after the event rather than waiting until your throat feels sore. Start early with water, a quick room-sound check, and gentle humming. During loud stretches, let a mic, typed notes, or AAC share the load, then schedule quiet rest once the event ends.",
    guided: {
      prompt:
        "Review Naomi's Saturday debate plan above. Which choice best protects her voice during a noisy cafeteria break between Rounds 2 and 3?",
      choices: [
        "Sip room-temperature water and plan Round 3 edits with her partner through typed notes or text chat",
        "Project loudly over lunch chatter so her partner catches each edit despite cafeteria echo",
        "Clear her throat often and chew menthol drops to hide scratchiness before Round 3 starts",
      ],
      correct: 0,
      hint: "Look at the 'During Rounds' line in Naomi's plan for how she lowers vocal load when background noise rises.",
    },
    practice: {
      prompt:
        "Devin works a five-hour Saturday shift calling ticket numbers at a busy bakery counter. Which work setup lowers voice strain while keeping guests informed?",
      choices: [
        "Shout at a tense pitch over the grinders while skipping water until the rush ends",
        "Pair a clip-on counter mic with a visible order board and take short water sips between rush waves",
        "Whisper every ticket number softly across the glass counter to avoid full airflow",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each habit for a high-demand speaking event into either the Supports Vocal Comfort bin or the Increases Vocal Strain bin.",
      pairs: [
        ["Testing the room microphone and hydrating hours before a debate round", "Supports Vocal Comfort"],
        ["Shouting rehearsal cues over power tools on an unamplified stage", "Increases Vocal Strain"],
        ["Switching to text chat or AAC notes during noisy post-shift transit", "Supports Vocal Comfort"],
        ["Habitually whispering and clearing the throat to push through fatigue", "Increases Vocal Strain"],
      ],
    },
    check: {
      prompt:
        "After leading three campus tours for visiting juniors, Elena notices mild voice fatigue at 4:00 p.m. Which post-tour step fits a solid care plan?",
      choices: [
        "Head straight into a loud cafe and talk over heavy music to loosen tight throat muscles",
        "Switch strictly to a tight whisper all evening while taking long calls with family",
        "Take a block of quiet vocal rest, drink water, and switch to text or AAC chat for evening plans",
      ],
      correct: 2,
    },
    reteach:
      "Map any voice-heavy event onto three clear checkpoints: Prep, Pace, and Cool-Down. Prep means drinking water early, checking room sound, and warming up lightly. Pace means sharing the work with mics, signs, hand cues, or text when rooms get loud. Remember that shouting and tight whispering both tire your voice fast. Cool-Down gives your voice real quiet time afterward while text or device chat keeps you connected.",
    transfer: {
      setting: "during an auditorium play rehearsal",
      prompt:
        "As eleventh-grade assistant stage manager for a three-hour tech run, you cue lights and crew shifts in a wide hall. How do you plan your voice care?",
      choices: [
        "Use a wired headset intercom with written cue sheets, sip water steadily, and take quiet rest after notes",
        "Stand on the back balcony without a headset and shout cues while crew move heavy flats",
        "Skip drinking water to avoid breaks and whisper stage cues tightly across five empty rows",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which three-part plan shows steady, realistic care before, during, and after a voice-heavy event?",
      choices: [
        "Skip morning water, push through noisy rooms at unamplified volume, and clear your throat hard once the shift wraps up",
        "Hydrate and test a mic early, shift noisy talk to amplification or text, and schedule quiet rest afterward",
        "Stay silent all morning, whisper tightly through the full event, and drink iced espresso right before closing notes",
      ],
      correct: 1,
      rubric: {
        what: "building a before, during, and after voice-care routine tailored to a chosen high-demand activity",
        notYet:
          "Selects habits that strain vocal tissue, such as shouting over noise or tight whispering, without planning environmental or rest supports.",
        partly:
          "Identifies a helpful habit for one stage of the activity, such as hydration beforehand, while leaving during-event noise or post-event recovery unplanned.",
        yes: "Integrates realistic before, during, and after protections—combining hydration, amplification or multimodal backups, and post-activity vocal rest.",
      },
    },
  },

  "aivo.speech.11.explain-speech-needs": {
    materials:
      "selective-disclosure script cards, sound-contrast examples (/r/, /l/, /s/, /th/, /z/), workplace support menu, and pocket text-confirmation cards",
    stimulus:
      "Unfamiliar-Listener Support Request Menu — Maya (Grade 11, Summer Veterinary Clinic Intern)\n" +
      "• Context: Background barking and kennel fans make fine consonant contrasts harder for new staff to catch—especially /r/ vs. /l/ ('sterile' vs. 'stale'), final /s/ vs. /z/ ('dose' vs. 'doze'), and /th/ vs. /s/ ('fourth' vs. 'force').\n" +
      "• Option A (Support-Only Script): 'The kennel gets loud—could we confirm room numbers and dosage amounts on the clipboard or in text?'\n" +
      "• Option B (Brief Pattern Note + Support): 'Some of my /r/ and /s/ sounds blend in noisy rooms. If you miss a medication name, just ask me to spell it or glance at my notes.'\n" +
      "• Privacy Boundary: You decide what, if anything, to share about your speech pattern; you never owe a stranger your clinical history.",
    targetPhonemes: ["/r/", "/l/", "/s/", "/th/", "/z/"],
    teach:
      "Starting a job, lab, or clinic visit with someone new goes much smoother when you ask for a clear support early. You always stay in charge of your own privacy. You can simply ask for a tool, such as stepping away from loud fans or confirming numbers in writing. Or you can add one brief line about sounds like /r/, /l/, /s/, /z/, or /th/ blending in noise, then name what helps. Keeping requests short and task-focused makes teamwork easy for both people.",
    guided: {
      prompt:
        "Look at Maya's menu above. She prefers not to mention her therapy history to a new tech, yet she wants dosage amounts confirmed clearly. Which script matches her boundary?",
      choices: [
        "Hand the clinic tech her five-page school speech folder before naming which kennel eats next",
        "Say or show: 'Kennel noise mixes up numbers—let's check each dose and cage number on the sheet'",
        "Say nothing at intake and hope the tech guesses 'fourth' or 'force' over barking",
      ],
      correct: 1,
      hint: "Option A in Maya's menu gives the technician a concrete action without sharing personal clinical history.",
    },
    practice: {
      prompt:
        "On Day 1 of a college dual-credit chemistry lab, Malik meets a new instructor. He chooses to share a short note about his speech pattern so lab names stay clear. Which line works best?",
      choices: [
        "Apologize twice for how his voice sounds and ask the lab instructor to assign him solely to silent dishwashing tasks",
        "Read every speech goal from his middle-school IEP aloud while twenty other chemistry students wait at the supply desk",
        "State calmly: 'Some /r/ and /l/ words blend for new listeners—please ask me to spell or text any chemical name'",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Drag each learner statement into either the Clear, Boundary-Respecting Request bin or the Unneeded Detail or Unclear Ask bin.",
      pairs: [
        ["'If a date sounds unclear in this lobby, please ask me to write it down or repeat it once'", "Clear, Boundary-Respecting Request"],
        ["'Sorry my speech is terrible—here is my entire medical history from third grade onward'", "Unneeded Detail or Unclear Ask"],
        ["'My /th/ and /s/ sounds can sound close on headsets; confirming numbers in chat helps'", "Clear, Boundary-Respecting Request"],
        ["'Just figure out what I mean later; I don't want to bother anyone with a support request'", "Unneeded Detail or Unclear Ask"],
      ],
    },
    check: {
      prompt:
        "During shift training at a hardware store, a new lead asks Tessa what helps most during busy Saturday checkouts. Which reply is helpful and private?",
      choices: [
        "Confirm item codes on the scanner and check her written or AAC note when store music gets loud",
        "Tell the lead coworkers should nod along even if they miss an aisle digit on shift",
        "Describe her elementary speech testing for ten minutes without naming one helpful habit",
      ],
      correct: 0,
    },
    reteach:
      "Picture a request to a new listener as a quick two-part handshake: optional context plus one clear action. You can skip the context completely when you want full privacy ('Let's confirm times in writing so nothing slips'). Or you can share one neutral sentence about a sound pattern ('Phone calls clip my final /s/ and /z/ endings, so reading numbers back helps'). Either choice gives a stranger clear steps without oversharing.",
    transfer: {
      setting: "at a pharmacy pickup window",
      prompt:
        "You step up to a new pharmacy counter beside a noisy aisle for a refill whose name has /r/ and /l/ blends. How do you ask for support on your own terms?",
      choices: [
        "Step out of line and leave without your refill because the clerk might mishear the name",
        "Show your written label or phone note and ask the clerk to confirm your birth date and dose",
        "Explain your full high-school support folder to the clerk before giving your refill slip",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which move shows calm, self-directed support planning when you meet someone new?",
      choices: [
        "Wait until three mix-ups pile up before whispering an apology and cutting the conversation short right away",
        "Share all of your private diagnostic history up front so the new listener takes full control of the whole talk",
        "Ask for one clear tool—like written checks, spelling, or less noise—sharing only what you choose",
      ],
      correct: 2,
      rubric: {
        what: "stating a specific communication support to an unfamiliar listener while maintaining chosen privacy boundaries",
        notYet:
          "Avoids naming a concrete support, relies on apologies, or shares unrelated personal history without telling the listener what helps.",
        partly:
          "Mentions a communication difficulty to a new listener but leaves out a clear, practical action the listener can use.",
        yes: "Calmly requests a specific, workable support—such as written confirmation, spelling, or reduced noise—while sharing only chosen personal detail.",
      },
    },
  },

  "aivo.speech.11.interview-clarity": {
    materials:
      "mock interview feedback logs, high-stakes consonant contrast cards (/r/, /s/, /t/, /d/, /k/, /l/), one-page portfolio summary sheets, and AAC/text clarification cards",
    stimulus:
      "Mock Apprenticeship Interview Feedback Card — Devon (Grade 11, Electrical Trades)\n" +
      "• Listener Comprehension Note 1: Career interest and team project summary came across clearly.\n" +
      "• Listener Comprehension Note 2: Technical phrase 'circuit rack' was heard as 'circuit lag' (/r/ vs. /l/ and final /k/ vs. /g/).\n" +
      "• Listener Comprehension Note 3: Weekly availability 'fourteen hours' was heard as 'forty hours' (final /t/-/n/ syllable stress).\n" +
      "• Principle: Listener feedback tracks message accuracy on specific details—never a grade on accent, dialect, or voice identity.",
    targetPhonemes: ["/r/", "/s/", "/t/", "/d/", "/k/", "/l/"],
    teach:
      "In a job or college interview, clarity means making sure key facts—hours, dates, tools, and project names—land right. Neutral listener feedback in a mock run shows which exact detail slipped. It never grades your accent, dialect, or voice identity. When a partner flags a mix-up like 'fourteen' versus 'forty' or final /k/, /t/, /d/, /s/, /r/, and /l/ sounds, fix just that word. Slow on the key term, add a brief clue, or point to a portfolio sheet or typed screen.",
    guided: {
      prompt:
        "Check Devon's feedback card above. The interviewer writes '40 hours/week' instead of Devon's actual '14 hours/week.' Which repair fixes that detail best?",
      choices: [
        "Repeat his entire schedule paragraph from the top louder without pausing on the number",
        "Leave the wrong number on the notepad and hope the shift manager fixes it next month",
        "Pause and clarify: 'One-four, fourteen hours a week after school,' while pointing to his resume",
      ],
      correct: 2,
      hint: "Target only the misheard number using digit breakdown and a visual check rather than redoing the whole answer.",
    },
    practice: {
      prompt:
        "During a practice interview for a hospital media internship, your listener notes that 'edited clips' sounded like 'edit lips' (final /d/ and /k/-/l/ blend). Which tweak directly answers that feedback?",
      choices: [
        "Say 'video editing clips' with a brief pause before the /k/-/l/ blend or show a project caption",
        "Cut every mention of video editing so you never have to say technical terms aloud",
        "Read through your whole portfolio louder while skipping pauses between finished projects",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each interview repair move into either the Targets the Missed Detail bin or the Leaves the Detail Unclear bin.",
      pairs: [
        ["Clarifying 'circuit rack—R-A-C-K, the metal frame' after a listener hears 'lag'", "Targets the Missed Detail"],
        ["Repeating the whole two-minute answer word for word at the exact same rushed pace", "Leaves the Detail Unclear"],
        ["Confirming 'fourteen—one-four—hours' alongside a printed availability sheet", "Targets the Missed Detail"],
        ["Changing the subject immediately when the interviewer looks uncertain about a date", "Leaves the Detail Unclear"],
      ],
    },
    check: {
      prompt:
        "After a mock admissions interview, a counselor tells Priya she caught the project goal yet missed the coding language ('Rust' heard as 'Lust', /r/-/l/ contrast). What is Priya's best follow-up?",
      choices: [
        "Assume the whole interview went poorly and stop applying because one software name slipped",
        "Restate 'the coding language Rust, R-U-S-T' with a clear heading added to her project handout",
        "Delete that coding language from her resume so future readers never ask about lab code",
      ],
      correct: 1,
    },
    reteach:
      "Think of mock-interview listener notes like a quick instrument check. They point to one exact detail that drifted—a number, a software name, or a sound pair like /r/ and /l/ or final /t/ and /d/—while proving the rest came through fine. You never need to apologize for your voice or home dialect. Just repair that one target with three tools: slow down on the single word, wrap it in a two-word clue, or confirm it on a printed sheet or AAC screen.",
    transfer: {
      setting: "at a college scholarship panel",
      prompt:
        "A panelist reads your tutoring total back as 'sixty hours' when you actually logged 'sixteen hours' (stress and final /n/ contrast). How do you clear that up cleanly?",
      choices: [
        "Nod politely at 'sixty' so correcting a panelist does not break the checklist flow",
        "Restart your whole personal statement from the opening hook while staring at the desk",
        "Clarify calmly: 'Quick fix—sixteen hours, one-six, all logged this fall,' pointing to your log",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which habit shows smart use of listener notes to make an interview detail clear?",
      choices: [
        "Fix the single misheard term with pacing, a brief clue, or text backup, then confirm they caught it",
        "Treat any clarification note from a practice partner as a bad mark on your voice and cut all replies to yes or no",
        "Memorize one stiff script and recite it straight through without ever checking whether key numbers landed right",
      ],
      correct: 0,
      rubric: {
        what: "using neutral listener feedback in an interview to clarify a specific misheard term, date, or detail",
        notYet:
          "Repeats an entire answer unchanged, skips repairing a misheard key detail, or withdraws when asked for clarification.",
        partly:
          "Notices that a listener missed a detail and attempts a restatement, needing a prompt to isolate the exact word or add context/visual backup.",
        yes: "Identifies the exact misheard term or figure from listener feedback and repairs it cleanly through targeted pacing, context framing, spelling, or visual/AAC backup.",
      },
    },
  },

  "aivo.speech.11.interview-with-device": {
    materials:
      "an AAC tablet or speech-generating device configured with an Interview folder, quick floor-holder buttons, reusable sentence starters, and an on-screen keyboard or word-prediction bar",
    stimulus:
      "Grade 11 AAC Interview Dashboard — Jordan (Community Recreation Center Desk Clerk)\n" +
      "• Stored Full Answers: [About Me & Certs] | [Strengths & Teamwork] | [School-Year Schedule] | [Closing Questions]\n" +
      "• Quick Control Bar: ['Give me a moment to build my answer'] | ['Let me add one detail'] | ['Please repeat that question']\n" +
      "• Reusable Starters: ['In that situation, I would first...'] | ['One example from school is...']\n" +
      "• Unexpected Question: 'How would you handle two families arguing over the same reserved swim lane?'",
    teach:
      "An AAC interview works best when you pair saved buttons with live message building. Stored buttons shine on common prompts—your intro, strengths, and work hours—saving energy and keeping pace smooth. When an interviewer throws a surprise question, playing an off-topic saved clip misses the mark. Tap a short floor-holder ('Give me a moment to build an answer'), grab a starter phrase, and type or select the exact new detail.",
    guided: {
      prompt:
        "Look at Jordan's AAC Dashboard above. The interviewer asks the surprise swim-lane dispute prompt. Which steps build the sharpest answer?",
      choices: [
        "Tap 'Give me a moment,' pick 'In that situation, I would first,' and type 'check the lane log and call the lead'",
        "Play the stored [Strengths & Teamwork] button from start to finish even though it only talks about a school science fair board",
        "Lock the speech tablet screen and shake his head so the hiring lead skips the dispute scenario without hearing a plan",
      ],
      correct: 0,
      hint: "Pair a floor-holder with a reusable starter plus freshly typed specifics so the answer matches the exact question.",
    },
    practice: {
      prompt:
        "During a library media-aide interview, your AAC page stores a button about favorite books. The librarian unexpectedly asks how you label shared digital files. What should you do?",
      choices: [
        "Play your saved books clip twice so audio stays smooth even if the topic misses the prompt",
        "Exit the folder and hunt through six menus without signaling that you are typing a reply",
        "Signal 'One moment to type,' pick a workflow starter, and type your clear folder-naming rule",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each AAC interview strategy into either the Flexible Hybrid AAC Move bin or the Rigid Script-Only Move bin.",
      pairs: [
        ["Using a stored bio button for 'Tell me about yourself,' then typing a fresh follow-up", "Flexible Hybrid AAC Move"],
        ["Playing an unrelated saved paragraph whenever a question changes wording", "Rigid Script-Only Move"],
        ["Tapping 'Give me a moment' and combining a sentence starter with specific new terms", "Flexible Hybrid AAC Move"],
        ["Refusing to use the keyboard or word bank when an interviewer asks a new scenario", "Rigid Script-Only Move"],
      ],
    },
    check: {
      prompt:
        "Before a mock internship interview, Sam sets up her AAC screen so she can handle routine and surprise questions calmly. Which layout helps her most?",
      choices: [
        "Stack twenty unlabeled paragraphs in order with no keyboard link or floor-holder on screen",
        "Keep four clear core buttons beside floor-holders, sentence starters, and one-tap keyboard access",
        "Delete every stored answer beforehand so she types each intro word fresh during the talk",
      ],
      correct: 1,
    },
    reteach:
      "Picture your AAC interview page like a chef's prep station. Pre-cut staples sit right beside open space to cook something fresh to order. Your staples are three or four stored core answers (intro, strengths, schedule, closing questions). Your live tools are a floor-holder button, two flexible starters ('First, I would check...'), and quick keyboard or core-word access for whatever new detail comes up.",
    transfer: {
      setting: "at a campus internship interview",
      prompt:
        "At a university lab interview, your stored button covers your biology classes well. Then the lab lead asks how you will commute on rainy Thursdays. How do you answer with AAC?",
      choices: [
        "Play 'One moment' and compose a direct reply naming your bus route and rainy-day backup ride",
        "Replay your biology-class clip because its last line mentions arriving on time for lab",
        "Point loosely toward a wall map without typing or picking any Thursday transit answer",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which approach shows skilled AAC use across a full high-school job interview?",
      choices: [
        "Rely strictly on one saved introduction button and stay silent whenever follow-up questions shift onto new ground",
        "Type every single word of every routine bio prompt from scratch even when stored core buttons are already prepped",
        "Use stored clips for routine prompts, signal composing time on pivots, and build tailored fresh replies",
      ],
      correct: 2,
      rubric: {
        what: "blending pre-stored AAC interview messages with newly constructed replies when questions shift",
        notYet:
          "Plays off-topic stored buttons for novel questions or stops communicating when a prompt does not match a pre-saved button.",
        partly:
          "Uses stored buttons accurately for routine prompts but needs cueing to hold the floor or compose a specific fresh reply on follow-up questions.",
        yes: "Smoothly deploys stored messages for predictable questions, signals composing time cleanly, and builds tailored new replies when prompts pivot.",
      },
    },
  },

  "aivo.speech.11.interview-with-plan": {
    materials:
      "a pre-interview communication plan template, optional self-disclosure card options, printed one-page project outline, and neutral post-interview reflection log",
    stimulus:
      "Pre-Interview Communication Plan — Eli (Grade 11, Architectural Drafting Internship)\n" +
      "• Preferred Turn-Taking Supports: (1) Take a relaxed two-beat pause before multi-part questions; (2) Bring a printed one-page CAD portfolio so measurements stay visible; (3) Request written copies of multi-step case questions if helpful.\n" +
      "• Optional Disclosure Decision: Eli chooses whether to mention stuttering at all. If Eli wants to, the brief planned line is: 'I stutter sometimes, so I may pause briefly—please give me a moment to finish my thought.' If Eli prefers privacy, no mention is needed.\n" +
      "• Ground Rule: Stuttering is a natural way of speaking, never an error to hide or apologize for.",
    teach:
      "Bringing a personal communication plan into an interview puts you in control from the start. Pick the turn-taking tools that keep you comfortable. You might pause before multi-part answers, bring a visual portfolio, type key numbers, or ask for written prompts. Sharing that you stutter or use a support is always your choice—never a rule. Some students share one brief line up front, while others keep it private and simply use their supports.",
    guided: {
      prompt:
        "Look at Eli's plan above. Right before entering the drafting office, Eli decides NOT to mention his stutter today, though he still wants pauses and his printed portfolio. What fits strong self-advocacy?",
      choices: [
        "Force himself to read the disclosure line because every student with a plan must disclose",
        "Skip disclosure, keep his privacy, and use his pauses and printed CAD portfolio comfortably",
        "Leave his portfolio zipped in his bag since skipping disclosure drops visual aids too",
      ],
      correct: 1,
      hint: "Disclosure is always optional and separate from using practical supports like pauses or a printed portfolio.",
    },
    practice: {
      prompt:
        "Midway through a mock college interview, the interviewer jumps in to guess the last word of your sentence during a pause. Which planned move keeps respectful turn-taking?",
      choices: [
        "Raise a calm hand and say or show: 'One second—I want to finish that thought in my own words'",
        "Accept whatever word the interviewer guessed even when it flips your project's meaning",
        "End the mock interview on the spot and drop college plans after one interruption",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Classify each interview practice into either the Supports Autonomous Turn-Taking bin or the Undermines Learner Choice bin.",
      pairs: [
        ["Deciding ahead of time whether to disclose or keep your speech pattern private", "Supports Autonomous Turn-Taking"],
        ["Judging interview success solely by counting how many disfluencies occurred", "Undermines Learner Choice"],
        ["Asking to see multi-part case prompts in writing alongside spoken discussion", "Supports Autonomous Turn-Taking"],
        ["Pressuring a student to apologize for pausing before answering a complex prompt", "Undermines Learner Choice"],
      ],
    },
    check: {
      prompt:
        "After a practice interview for a youth museum guide job, Jordan reviews how his plan worked. Which check-in question measures true success?",
      choices: [
        "How many pauses happened per minute compared to a classmate who does not stutter during mock interviews?",
        "Did the interviewer notice any disfluency at all, since any noticeable pause ruins a museum job interview?",
        "Did my pacing, notes, and optional opener help me share my ideas clearly and stay at ease?",
      ],
      correct: 2,
    },
    reteach:
      "An interview plan has three simple dials you control. First, Prep: notes, a portfolio, or asking for written prompts. Second, Pace: calm pauses, finishing your own lines, or typing key facts. Third, Privacy: choosing whether a brief neutral note helps you relax or whether to skip disclosure completely. Good interviews are judged on your ideas and comfort—never on chasing perfectly smooth speech.",
    transfer: {
      setting: "at a summer camp staff interview",
      prompt:
        "You are meeting two summer day-camp directors who tend to fire rapid multi-part questions. Using your plan, which opener sets clear turn-taking from Minute 1?",
      choices: [
        "Say at the start: 'I like a brief beat to organize answers—may I jot multi-part prompts down too?'",
        "Talk nonstop without any pause between ideas so neither camp director has time to notice you thinking",
        "Skip the second half of every multi-part question whenever the camp directors move briskly through topics",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which summary describes a solid, self-respecting interview plan for a junior?",
      choices: [
        "Hide all notes, avoid every pause, and judge the entire interview solely by counting disfluencies afterward",
        "Pick helpful turn-taking tools early, keep disclosure optional, and judge success by how clearly your ideas land",
        "Hand full turn-taking control to the interviewer so you never ask for thinking time or written prompts",
      ],
      correct: 1,
      rubric: {
        what: "planning and using self-selected turn-taking supports and optional disclosure in a job or college interview",
        notYet:
          "Enters the interview without chosen supports or treats mandatory disclosure or stutter elimination as the measure of success.",
        partly:
          "Identifies one useful support, such as pausing or bringing notes, while feeling uncertain about boundary-setting or optional disclosure.",
        yes: "Selects concrete turn-taking supports beforehand, exercises free choice regarding disclosure, and evaluates the interview on clear communication and comfort.",
      },
    },
  },

  "aivo.speech.11.know-when-to-seek-help": {
    materials:
      "clinical vocal-health triage reference card, fictional case profile slips, school-and-community contact directory (trusted adult, school nurse, primary care clinician, ENT/laryngologist)",
    stimulus:
      "Vocal Health Triage Reference Card (Educational Guide for Fictional Case Scenarios)\n" +
      "• Monitor & Rest (Routine): Temporary mild raspiness right after cheering at one game or during a 3-day common cold that noticeably improves with hydration and quiet rest.\n" +
      "• Seek Medical Evaluation Promptly: (1) Hoarseness or voice change lasting MORE than 2 weeks (14+ days) without an active cold; (2) Repeated sudden loss of voice; (3) Sharp pain when speaking or swallowing; (4) Coughing up blood or breathing tightness.\n" +
      "• Help Route for Teens: Notify a parent/guardian or trusted adult -> check in with the school nurse -> schedule evaluation with a primary care clinician or ear-nose-throat specialist (ENT / laryngologist).",
    teach:
      "Most people get a brief raspy voice from a three-day cold or one loud event. Water and quiet rest usually clear mild tiredness within days. Medical voice guides mark a firm safety line, though. Hoarseness lasting longer than two weeks with no active cold—or pain when talking, repeated voice loss, or tight breathing—calls for a doctor, not just cough drops. Knowing that two-week line and whom to contact (a trusted adult, school nurse, doctor, or ENT) keeps your voice safe.",
    guided: {
      prompt:
        "Use the Triage Card above for this fictional case: Nadia (Grade 11) had no cold, yet her voice has stayed rough and strained for 19 straight days. What is the right step?",
      choices: [
        "Assume voice tiredness always fades on its own after a month and keep singing choir solos without telling an adult",
        "Gargle salt water once a week and switch strictly to whispering in every class until the grading term ends",
        "Tell a parent or trusted adult and the school nurse right away to book a check with a doctor or ENT",
      ],
      correct: 2,
      hint: "Compare 19 days without an active cold against the two-week (14-day) threshold on the reference card.",
    },
    practice: {
      prompt:
        "Fictional case: Marcus got mild huskiness last night with a runny nose and slight cold, and his voice feels lighter today after resting and drinking water. Which step fits the guide?",
      choices: [
        "Go straight to a hospital emergency room tonight even though mild cold symptoms just started yesterday evening",
        "Keep hydrating and resting while monitoring, and seek medical care if raspiness stays past two weeks",
        "Push through two hours of loud cheer drills right away to warm his throat muscles while the cold clears",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each fictional vocal scenario into either the Escalate to Medical Care bin or the Routine Rest and Monitor bin.",
      pairs: [
        ["Persistent unexplained hoarseness lasting three full weeks with no cold symptoms", "Escalate to Medical Care"],
        ["Brief mild vocal tiredness the morning after a loud robotics tournament that improves with rest", "Routine Rest and Monitor"],
        ["Sharp pain when speaking or swallowing paired with recurring sudden voice loss", "Escalate to Medical Care"],
        ["Two days of mild scratchiness during a common head cold that steadily clears by day four", "Routine Rest and Monitor"],
      ],
    },
    check: {
      prompt:
        "Fictional case: Over the past month, Omar's voice cut out three times at normal class volume, and speaking now hurts his throat. Whom should Omar contact first on his help route?",
      choices: [
        "A parent, trusted school adult, or school nurse to connect him with a doctor or ENT",
        "An online singing forum to ask anonymous users for herbal throat sprays instead of visiting a clinic",
        "Only his debate captain, asking to switch jobs to timekeeper without letting any adult or nurse know",
      ],
      correct: 0,
    },
    reteach:
      "Remember the simple 2-Week and Red-Flag Rule. Routine tiredness follows a clear short trigger, like a mild cold or one loud game, and improves in a few days with water and rest. Voice changes that linger past two weeks with no cold—or red flags like pain, repeated voice drop-outs, or tight breathing—need real medical care. Loop in a parent or trusted adult and the school nurse so a primary care doctor or ENT can check things properly.",
    transfer: {
      setting: "at a theater tech check-in",
      prompt:
        "At a high-school theater check-in, a fictional castmate says her voice stayed hoarse for almost three weeks after an October cold, and asks if cough drops are enough. What advice fits the guide?",
      choices: [
        "Suggest doubling up on numbing menthol drops so she can get through opening night before telling anyone",
        "Advise whispering every backstage cue for two more weeks since whispering keeps vocal folds totally still",
        "Note that hoarseness past two weeks merits telling a parent or nurse so a doctor or ENT can check it",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which choice follows voice-health rules for a fictional teen whose voice stays rough?",
      choices: [
        "Wait six to eight weeks before telling an adult about lasting hoarseness unless fever starts",
        "Report hoarseness past two weeks—or pain and repeat voice loss—to a trusted adult, nurse, and doctor or ENT",
        "Use only humming warm-ups and hot tea to manage repeat voice loss without a clinic visit",
      ],
      correct: 1,
      rubric: {
        what: "using a vocal-health reference guide to identify medical-referral triggers (such as >2 weeks hoarseness) and name the right help route",
        notYet:
          "Treats prolonged hoarseness (>2 weeks) or pain while speaking as routine fatigue manageable with home remedies alone.",
        partly:
          "Recognizes that a persistent voice change needs attention, needing help distinguishing the two-week guideline or naming the full adult/medical help route.",
        yes: "Accurately distinguishes routine brief fatigue from medical warning signs (>2 weeks hoarseness, pain, recurring voice loss) and names the proper trusted-adult and medical route.",
      },
    },
  },

  "aivo.speech.11.use-backup-system": {
    materials:
      "a laminated low-tech core-and-alphabet backup card, partner-assisted scanning strip, pocket 'My device is offline' alert card, mini notepad, and realistic outage scenario cards",
    stimulus:
      "AAC Outage Transition Protocol — Priya (Grade 11, Dental Clinic Front Desk)\n" +
      "• Interrupted Message: Priya was confirming 'Move Thursday 4:15 to Monday after 3:30' when her speech tablet froze mid-word.\n" +
      "• Step 1 (Signal the Switch): Hold up or point to the pocket notice: 'My device is offline—I am finishing on my backup board.'\n" +
      "• Step 2 (Finish Key Info Only): Point to or scan essential terms on the laminated calendar/alphabet strip: [CHANGE] -> [MON] -> [AFTER 3:30].\n" +
      "• Step 3 (Verify Accuracy): Ask or gesture for the receptionist to read the confirmed appointment time back aloud or write it on the appointment slip.",
    teach:
      "High-tech AAC tablets are great, yet batteries run out, screens freeze in cold rain, and apps occasionally crash mid-sentence. Carrying a light low-tech backup—like a laminated core-and-letter card, scan strip, or pocket pad—keeps a tech glitch from silencing you. Switch calmly without starting from zero. Signal the switch, finish only the key missing words or numbers, and confirm your partner got the exact detail right.",
    guided: {
      prompt:
        "Review Priya's protocol above. Her tablet freezes right after playing 'Move Thursday 4:15 to...' Which move finishes her reschedule most smoothly?",
      choices: [
        "Show her 'Device offline' card, point to [MON] and [AFTER 3:30], and check the clerk's slip",
        "Pack the frozen tablet and leave the lobby without booking until her battery recharges",
        "Spell her full street address and dental history before noting Monday afternoon",
      ],
      correct: 0,
      hint: "The clerk already heard 'Move Thursday 4:15 to...'—finish only the missing half and confirm the written slip.",
    },
    practice: {
      prompt:
        "At a sunny outdoor track meet, screen glare hides your speech tablet right as you tell a coach which relay heat you are timing. Which backup switch works best?",
      choices: [
        "Keep tapping random spots on the sun-glared screen hoping the right saved relay phrase plays aloud by pure luck",
        "Show 'Switch to card,' point to [HEAT] + [4] on your laminated card, and confirm the coach's nod",
        "Walk quietly back to the team bus and skip helping at the timing table until clouds cover the stadium field",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each device-outage response into either the Completes the Interrupted Message bin or the Stalls the Backup Switch bin.",
      pairs: [
        ["Showing a pocket 'Using backup card' cue and pointing to the final time slot", "Completes the Interrupted Message"],
        ["Leaving an appointment unscheduled because the primary tablet battery hit zero", "Stalls the Backup Switch"],
        ["Switching to partner-assisted alphabet scanning to spell the missed street name", "Completes the Interrupted Message"],
        ["Keeping the backup communication board locked inside a backpack at home", "Stalls the Backup Switch"],
      ],
    },
    check: {
      prompt:
        "During a stockroom shift, Leo's AAC app crashes while he is warning a coworker that Box 19 holds glass jars. Which backup move keeps everyone safe right away?",
      choices: [
        "Wait fifteen minutes for the tablet to reboot and run updates before warning his coworker about Box 19",
        "Try restarting the frozen tablet three times in silence while his coworker stacks heavy cans onto Box 19",
        "Tap his coworker's arm, point to Box 19 and [CAREFUL / GLASS] on his pocket card, and check understanding",
      ],
      correct: 2,
    },
    reteach:
      "Think of a low-tech backup board or letter card like a spare tire in your trunk—it only helps when it rides with you and you practice the swap. Use three quick steps. First, flag the switch ('Device offline—using my card') so your partner waits and looks. Second, finish only the missing word, time, or number instead of spelling full essays. Third, get a quick read-back so you know the detail landed.",
    transfer: {
      setting: "at an outdoor transit kiosk",
      prompt:
        "In cold rain at an outdoor train window, your tablet stops responding right after you began asking for a Zone 3 student pass. How do you finish the purchase?",
      choices: [
        "Walk away from the transit window and miss your commuter train rather than pulling out a laminated backup board",
        "Point to [STUDENT PASS] + [ZONE 3] on your laminated card and check that Zone 3 prints on the ticket",
        "Wipe the wet tablet screen with your sleeve for ten minutes while holding up the line without signaling the clerk",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which habit best keeps your message moving when a speech tablet goes offline?",
      choices: [
        "Carry a low-tech backup, signal the switch calmly, finish the key detail, and confirm partner accuracy",
        "Count strictly on wall outlets at school or work so you never carry or practice with a low-tech backup card",
        "Stop all chats for the rest of the day whenever an app freezes until tech support fixes the main tablet",
      ],
      correct: 0,
      rubric: {
        what: "transitioning smoothly to a low-tech backup system when a primary AAC device is unavailable to finish an interrupted message",
        notYet:
          "Abandons the exchange during a device outage or struggles to locate and use a low-tech backup to complete the thought.",
        partly:
          "Brings out a backup board or spelling card during an outage, needing support to cue the partner or verify the finished detail.",
        yes: "Calmly signals the backup switch, finishes the interrupted message concisely on a low-tech tool, and confirms listener comprehension.",
      },
    },
  },

  "ccss.ela.sl.11-12.1": {
    materials:
      "a Grade 11 civic seminar transcript, evidence-quote highlighters, multimodal discussion turn cards (spoken, AAC, sign, live text), and position-response graphic organizer",
    stimulus:
      "Grade 11 Civics Seminar Excerpt — Topic: Should Our County Library System Eliminate Overdue Fines?\n" +
      "• Marcus (spoken): 'The county budget brief shows overdue fines provide under 0.4% of operating revenue, so ending fines barely affects funding while bringing blocked teen readers back.'\n" +
      "• Tessa (AAC / live caption display): 'Page 12 of that same brief notes 18% of late books returned only after automated fine reminders went out. Ending penalties makes sense only if we keep timely return reminders and clear replacement-fee rules for lost items.'",
    teach:
      "Strong high-school discussions do much more than trade isolated opinions. Advancing a stance means backing your claim with shared texts or data. Then listen—or follow captions, AAC, or sign—closely enough to answer when a peer reads that same proof differently. When someone challenges your point, name what their evidence shows, weigh both angles, and sharpen your claim openly.",
    guided: {
      prompt:
        "Read Marcus and Tessa's exchange above. How does Tessa move the library talk forward?",
      choices: [
        "She ignores Marcus's revenue figure completely and shifts the entire group talk to weekend library closing hours",
        "She pulls a page-12 detail from the same brief to refine Marcus's plan rather than tossing out his goal",
        "She repeats Marcus's exact 0.4% budget figure in slightly stiffer phrasing without adding any new policy factor",
      ],
      correct: 1,
      hint: "Notice how Tessa connects directly to page 12 of the shared brief and builds a refined condition onto Marcus's idea.",
    },
    practice: {
      prompt:
        "After Tessa brings up the 18% reminder stat from page 12, Marcus takes his next turn. Which response builds directly on her challenge?",
      choices: [
        "Insist page 12 should be skipped because the revenue chart on page 3 already settled the whole policy debate",
        "Drop his own claim right away and echo whatever the loudest peer prefers so the seminar wraps up five minutes early",
        "Credit the 18% reminder finding and propose keeping text return alerts while ending daily late fees",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Drag each seminar move into either the Engages the Rival Reading bin or the Sidesteps the Peer Claim bin.",
      pairs: [
        ["Citing a counter-detail from the shared report and proposing a refined policy condition", "Engages the Rival Reading"],
        ["Repeating your opening talking point without mentioning the evidence a peer just raised", "Sidesteps the Peer Claim"],
        ["Naming where a peer's interpretation holds true before explaining why another factor weighs heavier", "Engages the Rival Reading"],
        ["Attacking a classmate's tone instead of addressing the budget numbers they presented", "Sidesteps the Peer Claim"],
      ],
    },
    check: {
      prompt:
        "In a seminar on Frankenstein, a peer challenges your claim that Victor hides out of fear, citing his pride in Chapter 7. Which reply keeps the talk moving?",
      choices: [
        "Test both motives in Chapter 7's trial scene, showing how Victor's dread of public shame feeds his silence",
        "Read your opening thesis note aloud a second time while skipping any link to Chapter 7 or Victor's pride",
        "Jump straight into comparing Shelley's book with a recent superhero film that nobody else in the room has watched",
      ],
      correct: 0,
    },
    reteach:
      "Picture a seminar like building one shared model instead of reading solo speeches. When a peer questions your view—via voice, AAC, sign, or chat—use a short three-step bridge. First, mirror the exact detail they just raised. Second, state where it fits or clashes with your proof. Third, offer a sharper claim that accounts for both points. That bridge turns clash into real insight.",
    transfer: {
      setting: "at a student senate floor debate",
      prompt:
        "In student senate, you propose opening the gym at 6:30 a.m. based on student polls. Another senator cites custodial shift data showing extra overtime pay. How do you answer?",
      choices: [
        "Claim student poll counts always beat custodial budgets, so overtime staffing costs do not need any senate review",
        "Drop your entire early-gym proposal immediately without checking shift overlaps or morning volunteer monitors",
        "Credit the staffing data and propose a 6:30 a.m. trial on Tuesdays and Thursdays when morning crew arrive early",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which habit best builds and tests a stance in a Grade 11 group talk?",
      choices: [
        "Wait quietly for your turn, recite a preset opinion, and refuse to adjust it no matter what proof peers share",
        "Back your claim with shared proof, answer rival readings directly, and refine your stance with clear reasons",
        "Push back on every classmate's word choice quickly without tying your points back to the group's shared sources",
      ],
      correct: 1,
      rubric: {
        what: "advancing an evidence-based position in collaborative discussion and responding substantively to peer counter-readings",
        notYet:
          "States unsupported personal preferences or repeats an initial claim without engaging evidence introduced by peers.",
        partly:
          "Cites text or data to state an initial claim, needing support to address a peer's rival interpretation directly.",
        yes: "Advances a clear evidence-backed stance and engages peer counter-readings thoughtfully to test, qualify, or strengthen the shared inquiry.",
      },
    },
  },

  "ccss.ela.sl.11-12.1a": {
    materials:
      "pre-seminar source evaluation cards, municipal heat-island data sheet, maintenance audit excerpt, and multimodal citation prompt strips",
    stimulus:
      "Pre-Seminar Evidence Brief — Grade 11 Environmental Policy Circle\n" +
      "• Central Question: Do city tree-canopy planting grants lower summer heat risks equitably across neighborhoods?\n" +
      "• Card 1 (City Public Health Heat Map, 2025): Evening asphalt temperatures average 6.2°F higher in three industrial zip codes with sparse tree cover.\n" +
      "• Card 2 (Parks Dept Maintenance Audit, 2025): 34% of newly planted sidewalk saplings died within two summers when grants funded planting without watering crews.\n" +
      "• Card 3 (Anonymous Blog Comment, undated): 'Trees look great on our block—everyone loves them!'",
    teach:
      "Being ready for a live seminar means more than showing up with a highlighted page. Pick credible, specific proof ahead of time that highlights the real tension in a hard question. Bringing sources from two angles—like heat-map data plus a tree-survival audit—gives peers concrete facts to weigh. Naming your source clearly in the live talk sparks reasoned debate instead of guesswork.",
    guided: {
      prompt:
        "Look at the three prepared cards above. Which pair helps the group weigh BOTH the need for tree grants and their real-world limits?",
      choices: [
        "Card 3 by itself, because an upbeat block comment keeps the seminar mood light and simple to wrap up",
        "Card 1 paired with Card 3, since both cards highlight only why residents enjoy shaded neighborhood blocks",
        "Card 1 paired with Card 2, weighing urgent heat-island gaps against sapling watering needs",
      ],
      correct: 2,
      hint: "Choose the two verified public sources that let the group compare heat-island urgency with long-term survival requirements.",
    },
    practice: {
      prompt:
        "Before an economics seminar on local wage indexing, you can prep two cited notes for the live talk. Which pair best fuels a balanced group exchange?",
      choices: [
        "A regional labor-bureau earnings report paired with a local small-business payroll survey",
        "Five unsourced online memes favoring your side so nobody raises payroll trade-offs",
        "No written notes at all, guessing rough numbers aloud while hoping they sound close",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each pre-discussion preparation item into either the Strong Prepared Seminar Evidence bin or the Weak or Unprepared Input bin.",
      pairs: [
        ["Citing the 2025 Parks Dept audit's 34% sapling loss rate to examine maintenance budgets", "Strong Prepared Seminar Evidence"],
        ["Reading an undated anonymous comment praising neighborhood shade as policy proof", "Weak or Unprepared Input"],
        ["Pairing heat-island temperature records with watering-crew funding figures", "Strong Prepared Seminar Evidence"],
        ["Guessing approximate city statistics during discussion after skipping source review", "Weak or Unprepared Input"],
      ],
    },
    check: {
      prompt:
        "In the live heat-equity circle, a peer argues tree grants should be cut entirely because saplings die too often. How do you use your brief to keep the talk balanced?",
      choices: [
        "Agree to close the topic early because two city reports point in different directions on urban tree programs",
        "Link Card 1's 6.2°F heat gap to Card 2's audit, asking if adding watering funds fixes sapling loss",
        "Read Card 3's upbeat blog quote aloud to argue that Parks Department survival figures can safely be ignored",
      ],
      correct: 1,
    },
    reteach:
      "Strong prep follows the Two-Lens Rule. Before joining the circle or chat, choose two verified facts that illuminate two sides of a tough question. Jot the exact title, year, and figure on a card or AAC shortcut. In the live talk, name the source out loud or in text—'The 2025 Parks audit shows...'—and tie it straight to the trade-off on the table.",
    transfer: {
      setting: "at a county youth zoning forum",
      prompt:
        "You join a county youth forum weighing whether empty strip-mall lots should become affordable homes or flood-control parks. Which prepared packet helps most?",
      choices: [
        "County housing-waitlist figures paired with a flood map showing which lots soak up storm runoff",
        "One dramatic stock photo of busy traffic paired with your personal slogan about modern city planning",
        "A ten-year-old blog entry from another state that never mentions your county's housing or storm drains",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which prep move puts research to strong use in a live Grade 11 exchange?",
      choices: [
        "Gather quotes solely from anonymous posts that echo one narrow view right before the discussion starts",
        "Wait until after the seminar wraps up to check whether the numbers you cited from memory matched real sources",
        "Bring verified sources showing two sides of the question and cite them clearly to weigh ideas",
      ],
      correct: 2,
      rubric: {
        what: "selecting credible researched evidence beforehand and explicitly applying it in discussion to weigh competing readings of a complex issue",
        notYet:
          "Enters discussion without verified sources or relies on unverified opinions that do not illuminate the question's core tensions.",
        partly:
          "Brings one credible source to the discussion, needing support to connect it explicitly to competing interpretations in the live exchange.",
        yes: "Prepares verified, multi-angle evidence in advance and cites it explicitly during live discussion to deepen balanced group reasoning.",
      },
    },
  },

  "ccss.ela.sl.11-12.1b": {
    materials:
      "a capstone committee charter template, role-and-deadline matrix, multimodal access check-in sheet (voice, AAC, ASL interpreter, live chat, ballot), and group consensus rubric",
    stimulus:
      "Grade 11 Capstone Committee Charter Draft — Accessible Courtyard Redesign\n" +
      "• Team Profile: 8 juniors collaborating over 6 weeks using spoken speech, AAC tablet, ASL interpretation, and typed chat.\n" +
      "• Access-First Rules: (1) Post agenda and voting options 24 hours early in plain text; (2) Rotate concrete roles (facilitator, notes/caption keeper, deadline tracker, access check-in lead); (3) Hold a two-minute pause before votes so every channel—voice, AAC, sign, and chat—submits input.\n" +
      "• Decision Method: Simultaneous anonymous digital/paper ballot requiring a 6-of-8 supermajority, with a backup tie-break review.",
    teach:
      "Fair group decisions rarely happen by luck. Without clear rules, fast talkers run the room while AAC users, signers, and quieter peers get skipped. Start by setting clear goals, real deadlines, and shared roles. Just as vital, check whether every member can actually use your tools. Sharing agendas early, pausing for chat or AAC input, and voting on accessible ballots keeps every voice equal.",
    guided: {
      prompt:
        "Check the Courtyard Charter above. Why pair a 24-hour plain-text agenda with a simultaneous ballot instead of a quick hand-raise right after verbal brainstorming?",
      choices: [
        "Early agendas and shared ballots give AAC users, signers, and reflective peers equal footing to vote",
        "Simultaneous ballots stop committee members from chatting with one another across the six-week courtyard timeline",
        "Early plain-text agendas remove any need to assign roles like deadline tracker or caption keeper in meetings",
      ],
      correct: 0,
      hint: "Think about how advance notice and non-rushed simultaneous voting protect equal participation across every communication mode.",
    },
    practice: {
      prompt:
        "In Week 2, your team must pick three native plants before Friday's budget cutoff. Two fast talkers push to vote now while an AAC teammate is still typing a ramp-clearance point. What should the facilitator do?",
      choices: [
        "Lock in the two vocal peers' plant list right now so the committee finishes ten minutes ahead of the bell",
        "Cancel Friday's budget cutoff entirely and shelve the whole courtyard project with no new date on the calendar",
        "Hold the vote briefly so the AAC teammate's clearance note joins the record, then run the full ballot",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Classify each team governance habit into either the Inclusive Democratic Process bin or the Exclusive Group Bottleneck bin.",
      pairs: [
        ["Checking that every member can open the shared poll and read live captions before voting", "Inclusive Democratic Process"],
        ["Calling a surprise voice-only vote while two teammates are still composing AAC replies", "Exclusive Group Bottleneck"],
        ["Assigning rotating roles with named deadlines and clear handoff expectations", "Inclusive Democratic Process"],
        ["Leaving goals and roles vague so one self-appointed leader makes every final choice", "Exclusive Group Bottleneck"],
      ],
    },
    check: {
      prompt:
        "A six-student prom team adopts a ranking app to pick a venue, yet one member's switch scan cannot move the app's tiny drag sliders. What is the fairest group fix?",
      choices: [
        "Ask the switch-scanning peer to skip this week's venue vote while the other five team members submit rankings",
        "Move to a standard accessible form or numbered ballot that works with switch scan, screen readers, and touch",
        "Keep the inaccessible slider app and let another teammate guess which venue the student likely prefers",
      ],
      correct: 1,
    },
    reteach:
      "Fair group decisions stand on four legs. One: Clear Goals so everyone knows the exact choice on the table. Two: Named Roles and Deadlines so work stays shared. Three: Multiple Channels so voice, AAC, sign, and chat carry equal weight. Four: An Access Check—test whether every person can open and use the voting tool BEFORE voting starts.",
    transfer: {
      setting: "in a theater production meeting",
      prompt:
        "Your twelve-student theater crew must assign build dates and pick between two light palettes by Wednesday. One lead uses an ASL interpreter and another uses typed chat. Which plan works best?",
      choices: [
        "Let the light designer pick alone after rehearsal so nobody has to coordinate chat or interpreter turn-taking",
        "Hold an unmoderated open-mic clash where whoever speaks first claims each build job and chooses the palette",
        "Share both palettes in text early, pace turns for interpreter and chat input, and record votes by accessible ballot",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which team setup shows fair, inclusive, and clear group decision-making?",
      choices: [
        "Clear goals, shared roles, real deadlines, multiple input modes, and a checked accessible vote for all",
        "Loose chats with no roles or deadlines where choices default to whichever subgroup talks most often",
        "Strict majority polls on an unchecked app where peers who need composing time sit out until next week",
      ],
      correct: 0,
      rubric: {
        what: "designing a fair group decision process with clear goals, deadlines, roles, and verified multimodal participation access",
        notYet:
          "Proposes informal or single-channel voting without defined roles, timelines, or checks on whether all members can participate.",
        partly:
          "Sets basic roles or deadlines for a group task, needing support to build in accessible multimodal participation and verification checks.",
        yes: "Establishes clear goals, roles, deadlines, and an accessible decision method that honors every member's communication channel and verifies usability.",
      },
    },
  },

  "ccss.ela.sl.11-12.1c": {
    materials:
      "reasoning-probe question stems, divergent-perspective prompt cards, seminar transcript strips, and multimodal questioning cues",
    stimulus:
      "Grade 11 Technology & Ethics Seminar — Draft Policy on the Table\n" +
      "• Initial Proposal: 'Our district should run every high-school essay through an automated AI-detection score and assign an automatic zero to any draft flagged above 60%.'\n" +
      "• Move 1 (Probe the Evidence): 'What false-positive error rates did independent university audits report for multilingual writers or students using predictive-text AAC tools?'\n" +
      "• Move 2 (Invite an Unconsidered Angle): 'Instead of relying on an automated score, how could process check-ins, version histories, or multimodal conferences verify authentic authorship?'",
    teach:
      "When a class debate gets stuck on a simple yes-or-no split, one sharp question does more work than a long speech. Probing questions test the support under a claim. They ask what proof backs a rule, who gets left out, or where an assumption cracks. Pairing that test with a creative open question invites fresh angles the group has not yet weighed.",
    guided: {
      prompt:
        "Look at Move 1 and Move 2 in the seminar notes above. Together, what do those two questions do?",
      choices: [
        "They cut the seminar short by claiming honest schoolwork does not matter to high-school teachers or students",
        "They test the detector's real error data while opening a fresh authorship check the group had not weighed",
        "They steer the group completely off topic toward grading math homework rather than looking at essay rules",
      ],
      correct: 1,
      hint: "Notice how Move 1 checks false-positive evidence and Move 2 introduces a fresh verification model.",
    },
    practice: {
      prompt:
        "In a civics seminar on teen curfews, three peers claim a 9:00 p.m. curfew will wipe out vandalism. Which question tests their reasoning AND invites a new angle?",
      choices: [
        "What city data ties vandalism to post-9:00 p.m. teens, and how might late-hour youth centers address it?",
        "Why doesn't everyone at this table already see that strict city curfews are obviously unfair to juniors?",
        "Did anyone else read the local paper's sports page yesterday about the weekend regional soccer playoff match?",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each seminar question into either the Probes Evidence or Opens New Angles bin or the Shuts Down Inquiry bin.",
      pairs: [
        ["'Which assumptions about predictive-text users does that scoring rule leave untested?'", "Probes Evidence or Opens New Angles"],
        ["'Isn't it obvious that anyone disagreeing with this rule simply hasn't thought hard enough?'", "Shuts Down Inquiry"],
        ["'What third model could address safety without cutting access for evening shift workers?'", "Probes Evidence or Opens New Angles"],
        ["'Can we just vote yes right now so we don't waste class time hearing other perspectives?'", "Shuts Down Inquiry"],
      ],
    },
    check: {
      prompt:
        "In a history talk on New Deal jobs programs, two sides keep saying 'helpful' or 'too pricey' with no depth. Which question pushes the group into stronger reasoning?",
      choices: [
        "Can we take a quick hand vote right now to count how many peers prefer 'helpful' over 'too pricey'?",
        "Who recalls the exact calendar date when the Civilian Conservation Corps opened its very first camp?",
        "How did long-term public-works gains weigh against initial debt, and which groups stayed shut out of hiring?",
      ],
      correct: 2,
    },
    reteach:
      "When talk stalls between Side A and Side B, try the Stress-Test + Third Door pattern. First, stress-test the proof: ask what data backs the claim or whose experience sits outside the sample. Second, open a third door: invite an option neither side named yet ('What hybrid model or unseen angle should we test next?'). One focused question—spoken, typed, signed, or via AAC—can open up the whole room.",
    transfer: {
      setting: "in a journalism editorial huddle",
      prompt:
        "Your school paper's editors are deadlocked: half want only varsity sports pages, while half want zero sports to save ink. Which question moves the board past the split?",
      choices: [
        "What reader data shows which beats get opened, and how could brief digests plus web galleries cover all teams?",
        "Why do the varsity sports editors always insist on grabbing far more print inches than arts and opinion staff?",
        "Should we toss a coin right now between printing only varsity scores or cutting sports out of the paper entirely?",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which questioning habit best tests claims and opens fresh ideas in group talk?",
      choices: [
        "Ask rapid trivia recall questions with one preset answer so everyone sticks strictly to memorized dates",
        "Ask sharp questions that test proof or assumptions while welcoming fresh, unexamined angles into the room",
        "Pose loaded yes-or-no traps phrased to push peers into backing your original stance without debate",
      ],
      correct: 1,
      rubric: {
        what: "asking questions that probe evidence and reasoning while inviting unconsidered or divergent perspectives",
        notYet:
          "Asks closed trivia questions, poses leading rhetorical jabs, or leaves weak assumptions unexamined during discussion.",
        partly:
          "Asks a relevant clarifying question about a peer's point, needing support to test underlying evidence or invite a divergent option.",
        yes: "Crafts questions that directly test evidence or assumptions and deliberately create space for unexamined or creative viewpoints.",
      },
    },
  },

  "ccss.ela.sl.11-12.1d": {
    materials:
      "competing-claims synthesis matrix, municipal transit card-tap log, finance memo excerpt, and open-question research tracker",
    stimulus:
      "Grade 11 Community Transit Roundtable Notes\n" +
      "• Claim A (Bus Riders Union): 'Evening Route 22 ridership nearly doubled after the industrial park added a second shift.'\n" +
      "• Claim B (City Finance Memo): 'Total quarterly farebox revenue for Route 22 stayed completely flat.'\n" +
      "• Available Shared Evidence: Automated card-tap data verifies post-9:00 p.m. boardings rose 94%, while a new city pass made daytime high-school rides fare-free—explaining why ridership jumped even as cash fare revenue held steady!\n" +
      "• Still Unknown: How much extra driver overtime would extending Route 22 service from midnight to 1:00 a.m. cost each month?",
    teach:
      "Good talks often stall when two honest sides share facts that seem to clash. Rather than calling one side wrong, put both claims side by side and ask two clear questions. First, can the proof we already hold clear up the clash? Second, once that is settled, what real unknown still needs fresh research? Splitting a solved conflict from an open question keeps any group sharp and honest.",
    guided: {
      prompt:
        "Look at the Transit Notes above. How should the lead pull Claim A and Claim B together using the shared data?",
      choices: [
        "Call the Bus Riders Union wrong because flat cash receipts prove evening ridership could never have gone up",
        "Call the City Finance Memo flawed because late-shift riders clearly reported packed buses after 9:00 p.m.",
        "Note card taps rose 94% while fare-free passes kept cash flat, then list 1:00 a.m. overtime cost as still open",
      ],
      correct: 2,
      hint: "Both claims turn out to be factually consistent once the fare-free student pass is factored in; identify what remains unmeasured.",
    },
    practice: {
      prompt:
        "In a biology seminar, Group 1 cites a 2024 river count showing more native trout, while Group 2 cites an angler poll showing fewer catches at the south bridge. Temp sensors show trout moved three miles upstream to cooler shade. What is the best synthesis?",
      choices: [
        "Toss out both 2024 reports right away since any clash between a sensor log and an angler poll voids all data",
        "Reconcile both using upstream migration—river totals rose as south catches dipped—and ask what cools the south reach",
        "Take a quick class vote on trusting biologists or anglers without looking at the upstream water-temp logs",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each roundtable item into either the Resolvable Evidence Conflict bin or the Open Question Needing New Research bin.",
      pairs: [
        ["Explaining why Route 22 rides jumped 94% while cash revenue stayed flat using fare-free pass records", "Resolvable Evidence Conflict"],
        ["Calculating the exact monthly driver-overtime cost of extending service until 1:00 a.m.", "Open Question Needing New Research"],
        ["Reconciling higher river-wide trout totals with fewer south-bridge catches using migration logs", "Resolvable Evidence Conflict"],
        ["Determining how many third-shift workers would ride a proposed new bus stop not yet surveyed", "Open Question Needing New Research"],
      ],
    },
    check: {
      prompt:
        "Two student council teams clash: Fundraising says 'ticket sales jumped 25%,' yet Operations says 'gym crowd size stayed flat.' Which step checks for a solvable conflict before running a new poll?",
      choices: [
        "Check if free guest passes ended—raising paid sales at the same crowd size—then list what still needs data",
        "Split the difference roughly down the middle and announce that spring attendance climbed about 12% overall",
        "Drop Operations' headcount figures from the public notes so the final report highlights only the 25% sales jump",
      ],
      correct: 0,
    },
    reteach:
      "When two solid points collide, sort the facts into two piles: Solved by Cross-Checking and Still Needs Research. Many apparent clashes vanish once you inspect subgroups, dates, or definitions—like paid fares versus total riders, or one bridge versus a full river. After clearing up what current data proves, name the exact gap that still requires new facts.",
    transfer: {
      setting: "at a school sustainability task force",
      prompt:
        "On a campus green team, Cafeteria Staff report compost bin weight doubled this term, yet Facilities reports landfill dumpsters stayed just as full. Invoices show daily meals grew by 300 lunches. How do you sum this up?",
      choices: [
        "Blame the lunch crew for weighing compost bins poorly since dumpster pickups did not drop right away this fall",
        "Link both facts via the 300-meal rise—compost grew with bigger lunch volume—and ask how much trash stays compostable",
        "Drop composting plans next term because steady dumpster loads prove student tray sorting has zero real impact",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which move best resolves a data clash and names what a group still needs to learn?",
      choices: [
        "Back whichever peer spoke most smoothly and brush off opposing numbers from other teams as side noise",
        "Write each speaker's raw view on a separate line without checking how the facts fit or clash across sides",
        "Set rival claims side by side, clear up solvable clashes with shared data, and name the exact open question",
      ],
      correct: 2,
      rubric: {
        what: "synthesizing competing perspectives, resolving factual contradictions with available evidence, and naming what further research is needed",
        notYet:
          "Sides with one viewpoint without weighing opposing data or leaves apparent factual contradictions completely unexamined.",
        partly:
          "Summarizes two competing viewpoints accurately, needing support to reconcile an explainable contradiction or define a clear next research question.",
        yes: "Weighs competing claims side by side, resolves explainable contradictions using shared evidence, and isolates a specific open question for further inquiry.",
      },
    },
  },

  "ccss.ela.sl.11-12.2": {
    materials:
      "a multi-format consumer/civic decision packet (utility PDF excerpt, radio interview transcript, promotional infographic breakdown) and source-credibility checklist",
    stimulus:
      "Multi-Source Decision Packet — Selecting a Home Solar Battery Rebate Plan\n" +
      "• Source 1 (State Energy Utility Official PDF, March 2026): Active base rebate is $1,800; requires a UL-9540 certified installer; household income limit $95,000.\n" +
      "• Source 2 (Local Public Radio Transcript, May 2024): Guest mentions a '$2,500 rebate open to any homeowner' under a one-year pilot program.\n" +
      "• Source 3 (Private Installer Video Infographic, 2026): Displays '$2,500 INSTANT REBATE!' in large banner text; tiny bottom caption reveals it bundles the $1,800 utility rebate with an unverified $700 tax-credit estimate.",
    teach:
      "Big adult choices—comparing energy rebates, college aid, clinics, or transit plans—rarely live on one neat page. You pull facts from PDFs, audio scripts, charts, and videos that often clash on dates or fine print. Good research checks who runs the program, when each item came out, and whether an ad stretched the math. Base your choice on verified current facts and note why older or sales sources differed.",
    guided: {
      prompt:
        "Compare the three Solar Packet items above. Why do two sources show '$2,500' while the active 2026 utility PDF states '$1,800'?",
      choices: [
        "The 2024 radio clip cited an expired pilot, and the 2026 vendor ad lumped an unverified $700 tax estimate into $1,800",
        "The State Energy Utility PDF forgot to update its math for 2026 and accidentally dropped $700 off every home rebate",
        "Public radio transcripts and installer videos always keep fresher rebate totals than official state utility program rules",
      ],
      correct: 0,
      hint: "Check the publication year of Source 2 and read the small caption on Source 3 against the primary 2026 utility bulletin.",
    },
    practice: {
      prompt:
        "Your family is budgeting for the battery setup using these three items. Which plan reflects careful cross-source checking?",
      choices: [
        "Plan on receiving $2,500 right away with any contractor because two of the three media pieces highlight $2,500",
        "Budget on the verified $1,800 rebate, check installer and income rules, and verify tax credits separately",
        "Skip the solar rebate program completely because spotting a clash across three media items proves the whole rebate is fake",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Drag each media-evaluation habit into either the Verifies Credibility and Discrepancies bin or the Overlooks Source Conflicts bin.",
      pairs: [
        ["Checking publication dates to spot that a 2024 radio clip cited an expired pilot", "Verifies Credibility and Discrepancies"],
        ["Treating a bold vendor video headline as guaranteed cash without reading its disclaimer", "Overlooks Source Conflicts"],
        ["Cross-checking promotional claims against the primary 2026 state utility document", "Verifies Credibility and Discrepancies"],
        ["Going with whichever number appears most often across three unmatched media formats", "Overlooks Source Conflicts"],
      ],
    },
    check: {
      prompt:
        "For a summer city internship, you compare a 2026 HR pay table ('$17.50/hr, 15 hrs/wk'), a 2023 podcast ('$15/hr'), and a social reel ('$500 every week!'). How do you sort out the clash?",
      choices: [
        "Use the 2026 HR table ($262.50/wk gross), noting the 2023 podcast is outdated and the reel inflates weekly pay",
        "Plan your budget around $500 a week because short video reels reach young applicants faster than city HR web tables",
        "Average the podcast, video reel, and city HR table together to find a middle weekly estimate for your budget",
      ],
      correct: 0,
    },
    reteach:
      "When different media clash, run a quick Date-Authority-Incentive check. First, Date: did an older clip describe rules that already ended? Second, Authority: which source actually runs the program or pays the grant? Third, Incentive: is a sales video padding numbers to grab clicks? Ground your choice in current primary rules and spell out why the other clips disagreed.",
    transfer: {
      setting: "when comparing college aid offers",
      prompt:
        "You check three sources on a state college grant: a 2023 vlog ('free tuition at 3.2 GPA'), a glossy mailer ('Average Aid: $14,000' including loans), and the 2026 Aid Portal ('$5,500 grant at 3.5+ GPA'). Which move is sound?",
      choices: [
        "Count the full $14,000 mailer average as free grant cash because the printed brochure came straight from campus",
        "Assume a 3.2 GPA guarantees free tuition based on the student vlog and skip checking the 2026 financial aid portal",
        "Rely on the 2026 portal's $5,500 grant and 3.5 rule, noting the mailer mixes loans and the vlog is old",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which process makes a strong choice across clashing media formats?",
      choices: [
        "Stick strictly to whichever single item has the cleanest graphic design and ignore conflicting tables or scripts",
        "Check date, authority, and sales bias across formats, note each clash clearly, and decide on verified proof",
        "Treat any number repeated across two out of three online clips as automatically right without reading primary rules",
      ],
      correct: 1,
      rubric: {
        what: "evaluating credibility and discrepancies across diverse media formats to make an informed, evidence-based decision",
        notYet:
          "Accepts outdated or promotional figures at face value without comparing dates, authority, or discrepancies across sources.",
        partly:
          "Notices that two media sources disagree, needing support to verify primary authority or explain how the conflict changes the decision.",
        yes: "Evaluates date, authority, and framing across formats, accounts clearly for discrepancies, and grounds the final decision in verified current evidence.",
      },
    },
  },

  "ccss.ela.sl.11-12.4": {
    materials:
      "city council public-comment outline card, counterargument steel-man checklist, audience-purpose organizer, and multimodal delivery options (voice, AAC segments, sign, captioned deck)",
    stimulus:
      "Grade 11 City Council Youth Testimony Outline — Protected Downtown Mobility Lanes\n" +
      "• Clear Perspective: Convert two curbside parking strips on Oak Avenue into protected lanes for bicycles and power wheelchairs/mobility scooters.\n" +
      "• Supporting Evidence: Three-year traffic study logged 19 near-misses along Oak Avenue where scooters had to swerve around double-parked cars.\n" +
      "• Strongest Credible Counterview (Downtown Merchants Group): Corner pharmacies and small groceries rely on morning curbside space so delivery trucks can unload heavy pallets safely.\n" +
      "• Refined Proposal: Preserve dedicated 6:00–10:00 a.m. commercial loading bays at each block corner while protecting mobility lanes along the rest of the corridor.",
    teach:
      "A persuasive talk—via voice, paced AAC clips, sign, or captioned slides—earns real trust when it handles the toughest opposing view fairly. Listeners who disagree watch to see if you grasp their real stakes. State your stance clearly, sum up the strongest counterview without twisting it, and show how it shapes your plan. Wrestling openly with hard trade-offs beats a one-sided pitch every time.",
    guided: {
      prompt:
        "Look at the Oak Avenue Outline above. How does taking the Merchants Group's delivery concern seriously help the speaker's case?",
      choices: [
        "It undercuts the speaker's main stance by proving protected mobility lanes cannot work beside local shops at all",
        "It answers a real store need with morning corner loading bays, making council support much more likely",
        "It pads out extra public-comment minutes on the city agenda without changing a single thing in the street plan",
      ],
      correct: 1,
      hint: "Look at how the Refined Proposal directly integrates the merchants' morning delivery need without giving up lane safety.",
    },
    practice: {
      prompt:
        "You pitch school leaders on a quiet sensory-and-study lounge during lunch. Their toughest objection is tight adult supervision at noon. Which section handles that counterview best?",
      choices: [
        "Skip any mention of staffing during your talk and hope school leaders forget to ask supervision questions afterward",
        "Mock the staffing worry by claiming school leaders simply dislike giving juniors a calm room during lunch periods",
        "Name the staffing limit openly and propose linking the lounge to the library desk with student sign-in logs",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each presentation tactic into either the Engages Strong Counterviews Fairly bin or the Dismisses or Distorts Opposition bin.",
      pairs: [
        ["Accurately summarizing merchants' delivery needs before proposing dedicated morning loading bays", "Engages Strong Counterviews Fairly"],
        ["Inventing an exaggerated, silly version of opponents' views so it looks easy to reject", "Dismisses or Distorts Opposition"],
        ["Explaining why a credible budget objection leads you to phase your plan across two semesters", "Engages Strong Counterviews Fairly"],
        ["Leaving out well-known trade-offs so the audience hears only favorable statistics", "Dismisses or Distorts Opposition"],
      ],
    },
    check: {
      prompt:
        "At a formal policy panel, Chloe presents via captioned AAC clips for later school start times. The toughest rival view involves after-school care for younger siblings. Which structure fits her formal audience best?",
      choices: [
        "Tuck a tiny footnote on childcare onto her final slide without ever naming it in her spoken or AAC segments",
        "Lead with sleep data, face the sibling-care issue fairly mid-talk, and propose synced district aftercare buses",
        "Open with three casual jokes about sleepy teens, then list only pro-later-start quotes from her classmates",
      ],
      correct: 1,
    },
    reteach:
      "Think of a persuasive talk like building a sturdy bridge, not shouting into a megaphone. Put your stance up front with clean proof tailored to your audience. Then invite the smartest counterargument right onto center stage. Summarize it fairly—no cartoon versions—and show what comes next: either adjust your plan to solve their real concern, or explain clearly why your priority still outweighs it.",
    transfer: {
      setting: "at a school board budget hearing",
      prompt:
        "At a formal board hearing, you back dual-credit tuition grants for juniors and seniors. Board members worry grants could pull cash from lab repairs. How do you frame your case?",
      choices: [
        "Share college-credit gains, face the lab-repair concern openly, and propose matching state career-tech grants",
        "Claim broken lab scopes matter far less than college tuition so the board should set science repairs aside",
        "Give a casual pep talk praising dual-credit courses while avoiding any mention of how district budgets work",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which talk design builds a clear case while taking a strong rival view seriously?",
      choices: [
        "Stack emotional stories strictly for your side and refuse to mention any competing cost or rival concern",
        "Read an even list of pros and cons with zero stance so listeners leave unsure what you actually back",
        "Order a clear stance for the setting, address the best rival view fairly, and show how it refines your case",
      ],
      correct: 2,
      rubric: {
        what: "organizing a presentation around a clear perspective while fairly addressing a credible opposing view in a style suited to the audience",
        notYet:
          "Presents one-sided claims without acknowledging opposing views or drifts without a clear thesis suited to the audience.",
        partly:
          "States a clear position and briefly notes an objection, needing support to engage the strongest counterview fairly or align tone to the setting.",
        yes: "Organizes a distinct, evidence-backed perspective suited to audience and task while engaging a credible opposing view constructively.",
      },
    },
  },

  "ccss.ela.sl.11-12.5": {
    materials:
      "presentation media-audit rubric, annotated chart vs. raw table comparisons, plain-text/caption accessibility checklist, and audience comprehension check cards",
    stimulus:
      "Grade 11 Capstone Presentation Media Audit — Contested Finding\n" +
      "• Contested Question: Does moving high-school start times from 7:30 a.m. to 8:30 a.m. ease morning arterial bottlenecks or collide with adult commuter peaks?\n" +
      "• Media Option A: Clean dual-line traffic-volume graph (7:00–9:00 a.m.) highlighting the exact 8:15 a.m. overlap window, paired with high-contrast labels and a plain-text takeaway bar.\n" +
      "• Media Option B: Animated spinning 3D school bus with pulsing neon borders and upbeat background music.\n" +
      "• Media Option C: Full 18-column municipal traffic spreadsheet pasted straight onto one slide in 8-point font.",
    teach:
      "Digital media in a talk should act like a clear lens on your hardest point—never like noisy wallpaper or tiny raw data dumps. When people dispute a finding, one crisp chart, map overlay, or captioned clip makes the pattern jump off the screen. Strong presenters also check that everyone can access the media. Clear contrast, big labels, captions, and plain-text summaries help both back-row guests and assistive tech follow smoothly.",
    guided: {
      prompt:
        "Check the three media options in the Audit above. Which one clears up the contested traffic-overlap point best?",
      choices: [
        "Option B, because spinning graphics and upbeat music lift audience energy right before numbers show up",
        "Option C, because pasting all 18 raw data columns proves the speaker did not hide any city count",
        "Option A, because a crisp dual-line graph isolates the 8:15 a.m. peak cleanly with accessible labels",
      ],
      correct: 2,
      hint: "Look for the visual that highlights the specific contested overlap clearly without decorative clutter or unreadable raw tables.",
    },
    practice: {
      prompt:
        "You present local well-water data, and listeners disagree on whether nitrate spikes follow heavy spring storms. Which slide media clears up that exact link?",
      choices: [
        "Overlay rain bars with weekly nitrate lines, mark two storm dates, and add a short takeaway caption",
        "Run a three-minute stock montage of dark rainclouds while reading twenty lab readings aloud from note cards",
        "Paste six full pages of unformatted county lab tables onto two packed slides with zero date highlights",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each presentation media choice into either the Clarifies the Contested Finding bin or the Distracts or Obscures Data bin.",
      pairs: [
        ["Showing a clean labeled graph isolating the 8:15 a.m. bus-and-commuter traffic overlap", "Clarifies the Contested Finding"],
        ["Adding loud background music and spinning transitions over complex statistical slides", "Distracts or Obscures Data"],
        ["Playing a 20-second captioned resident interview clip paired with a neighborhood map pin", "Clarifies the Contested Finding"],
        ["Pasting an unhighlighted 18-column CSV table in tiny font onto a single slide", "Distracts or Obscures Data"],
      ],
    },
    check: {
      prompt:
        "Right after showing a two-map comparison slide in a practice run, you want to test whether the visual truly helped classmates grasp your point. Which check works best?",
      choices: [
        "Ask only whether classmates liked the slide color theme and smooth animation timing across your deck",
        "Ask two peers to sum up the map shift in one line and flag any label or color that stayed hard to read",
        "Assume the whole class grasped the map link cleanly because nobody raised a hand during the slide change",
      ],
      correct: 1,
    },
    reteach:
      "Before dropping any chart, photo, or clip onto a slide, run the One-Question Media Test: what exact confusion does this visual solve? If it only adds flash, cut the noise—spinning effects steal focus. If it is raw data too tiny to read from the back row, boil it down to one high-contrast labeled visual with captions and alt text, then test it on a real viewer.",
    transfer: {
      setting: "at a regional STEM showcase",
      prompt:
        "At a regional STEM fair, judges doubt whether your low-cost ceiling tiles cut cafeteria echo more than store foam panels. Which booth visual answers that doubt cleanly?",
      choices: [
        "A short captioned before-and-after sound clip paired with a clean side-by-side echo bar graph",
        "A looping slideshow of your build team eating lunch beside a wall of unlabeled raw sound-meter tables",
        "A flashing three-dimensional spinning model of your school mascot backed by upbeat music tracks",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which media habit shows smart, audience-ready visual design in a high-school talk?",
      choices: [
        "Pack slides with loud audio tracks, fast animations, and dense raw tables so every screen looks busy",
        "Skip all charts, maps, and clips so listeners have to track hard numeric clashes purely from memory",
        "Pick focused, accessible media that clears up a disputed point, cut clutter, and check viewer grasp",
      ],
      correct: 2,
      rubric: {
        what: "selecting accessible digital media strategically to clarify a complex or contested point and checking audience understanding",
        notYet:
          "Uses decorative clutter or unreadable raw tables that distract from the central finding without checking audience comprehension.",
        partly:
          "Includes a relevant visual or audio clip tied to the topic, needing refinement to highlight the contested claim cleanly or verify accessibility.",
        yes: "Selects focused, accessible digital media directly clarifying a contested finding and checks whether the audience understood the takeaway.",
      },
    },
  },

  "ccss.ela.sl.11-12.6": {
    materials:
      "register-shift scenario cards, audience-and-purpose matrix, multimodal message drafts (text chat, formal email, AAC script, oral briefing), and meaning-fidelity checklist",
    stimulus:
      "Register Shift Matrix — Same Core Meaning Across Two Audiences\n" +
      "• Core Meaning to Preserve: Our robotics lab 3D printer extruder jammed twice today, moving prototype bracket delivery from Wednesday to Thursday at 9:00 a.m.\n" +
      "• Peer Build-Team Chat (Informal): 'Heads up—printer extruder jammed twice today, so brackets move to Thu 9 AM.'\n" +
      "• Industry Engineering Mentor Note (Formal Spoken/AAC/Email): 'Hello Ms. Alvarez, our lab printer required two extruder repairs today. As a result, the prototype brackets will be ready for inspection Thursday by 9:00 a.m.'\n" +
      "• Principle: Informal registers and home dialects are valid everyday tools; formal English is an additional register chosen when task and audience call for it.",
    teach:
      "Skilled communicators shift style smoothly as the room changes. You chat casually with close teammates yet use crisp formal English with hiring leads, clinics, or grant boards. Shifting register never means your everyday speech or home dialect is lesser. Formal English is simply an extra gear for formal tasks. Whatever gear you choose, keep 100% of your core meaning—every date, reason, and request—completely intact.",
    guided: {
      prompt:
        "Compare the two notes in the Shift Matrix above. Why does the Industry Mentor version work well as a formal revision?",
      choices: [
        "It swaps casual shorthand for a clear greeting and formal sentences while keeping the cause and Thursday 9:00 a.m. time",
        "It hides the fact that the lab printer jammed twice so the engineering mentor assumes the team hit zero hardware snags",
        "It stretches the two-line update into a full page of ornate phrases that leaves the Thursday delivery hour vague",
      ],
      correct: 0,
      hint: "Check whether both the greeting/tone AND every concrete fact (cause + exact revised time) stay intact.",
    },
    practice: {
      prompt:
        "You texted a lab partner: 'Yo, the chem sensor glitched on trial 3 so we gotta rerun it Mon before lunch.' Now you share that exact update with your college professor via voice or AAC. Which revision fits best?",
      choices: [
        "Hello Professor Chen, our chemistry lab has felt very rewarding this week and we look forward to continuing next Monday",
        "Yo Professor Chen, our sensor totally glitched out on trial three so we gotta rerun that thing Monday before lunch",
        "Hello Professor Chen, our sensor malfunctioned on Trial 3, so we plan to rerun it Monday before noon",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each adapted message into either the Matches Audience and Task Register bin or the Mismatches Purpose or Drops Meaning bin.",
      pairs: [
        ["Revising a casual team text into a polite formal mentor note that keeps the exact Thursday 9:00 a.m. deadline", "Matches Audience and Task Register"],
        ["Deleting the specific equipment failure and new deadline while trying to sound overly formal", "Mismatches Purpose or Drops Meaning"],
        ["Using concise plain English in a shift-change chat while saving formal salutations for a client report", "Matches Audience and Task Register"],
        ["Opening a formal city-council testimony with insider group-chat slang and unexplained abbreviations", "Mismatches Purpose or Drops Meaning"],
      ],
    },
    check: {
      prompt:
        "After writing a formal grant memo for school board leaders, Javier must brief tenth-grade volunteers at a Saturday garden build. How should he shift his register for the outdoor crew?",
      choices: [
        "Keep every planting step and tool-safety rule while shifting from dense board wording to clear, friendly steps",
        "Read the full formal board grant language word for word in the garden even when budget jargon stalls volunteers",
        "Drop the key tool-safety steps completely so his Saturday welcome talk sounds upbeat and relaxed to new helpers",
      ],
      correct: 0,
    },
    reteach:
      "Think of speech register like picking gear for different rooms—never judging one style as better, just matching the task while carrying the exact same facts. Check three quick dials whenever your audience changes: Greeting (casual hello vs. formal address), Word Choice (trading insider slang for plain terms), and Meaning Check (verifying every date, cause, and ask survived the edit).",
    transfer: {
      setting: "when emailing a scholarship office",
      prompt:
        "You told a friend: 'My counselor forgot to upload my transcript yet, so I need an extra week before the deadline.' How do you revise that into a formal note for the scholarship office?",
      choices: [
        "Hey scholarship crew, my counselor totally spaced on my transcript—cool if I send it sometime next week?",
        "Dear Committee, my counselor is finalizing my transcript upload; may I request a seven-day extension?",
        "Dear Committee, I admire your college's rich heritage and hope my application reflects my strong academic drive",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which habit shows strong skill at shifting style across formal and informal tasks?",
      choices: [
        "Use stiff, ornate phrases in every friend text and family dinner chat so you always sound highly formal",
        "Keep identical group-chat shorthand across job emails, civic talks, and peer texts without editing your tone",
        "Match greeting, wording, and structure to the room and task while keeping every core fact and intent clear",
      ],
      correct: 2,
      rubric: {
        what: "adapting style and register across formal and informal contexts while preserving core meaning and intent",
        notYet:
          "Keeps a mismatched register for the audience or drops key facts and requests when attempting to shift formality.",
        partly:
          "Adjusts greeting or surface wording for a new audience, needing support to preserve exact details or keep tone consistent throughout.",
        yes: "Adapts phrasing, structure, and conventions smoothly for formal or informal contexts while keeping the intended meaning and details fully intact.",
      },
    },
  },

  // ═══════════════════════════════ GRADE 12 ═══════════════════════════════

  "aivo.speech.12.adult-setting-clarity": {
    materials:
      "adult-setting repair cards (work shift, phone call, medical counter), high-stakes consonant contrast strips (/r/, /l/, /s/, /z/, /th/, /k/), phonetic-alphabet reference card, and text/portal backup checklist",
    stimulus:
      "Adult-Setting High-Stakes Clarity & Repair Card\n" +
      "• High-Stakes Confusions: Work shipping ('crate' vs. 'plate' /r/-/l/; 'sixteen' vs. 'sixty'); Clinic/Pharmacy ('thirteen' vs. 'thirty' /th/-/r/; 'dose' vs. 'doze' /s/-/z/; 'back' vs. 'bag' final /k/); Phone lines compress high-frequency /s/, /th/, and /k/ sounds.\n" +
      "• Adult Repair Ladder: (1) Isolate and pace the single critical word or digit pair ('one-three, thirteen'); (2) Anchor tricky letters phonetically ('C as in Cedar, R as in River'); (3) Verify via read-back, AAC/text screen, or written portal confirmation.",
    targetPhonemes: ["/r/", "/l/", "/s/", "/z/", "/th/", "/k/"],
    teach:
      "After high school, clear communication on jobs, phone calls, and clinic visits protects real outcomes—exact shift hours, safe doses, and right bills. Phone lines and loud rooms often blur tight sounds like /r/ and /l/, /s/ and /z/, /th/, or final /k/. That is an everyday audio reality, never a flaw in you. Using a calm repair ladder—breaking digits apart, naming anchor letters, showing text or AAC, and checking read-back—keeps key facts solid.",
    guided: {
      prompt:
        "Use the Repair Card above. On a clinic call, the clerk repeats your unit back as '30-B' when you live in '13-B' (/th/-/r/ stress shift). Which repair fixes it fastest and cleanest?",
      choices: [
        "Break it down calmly: 'Thirteen-B—one-three, B as in Bravo,' and ask her to read the address back",
        "Repeat your entire street, city, and zip louder without splitting the digits one and three",
        "Hang up quickly and plan to fix the wrong unit next month if your clinic mail never arrives",
      ],
      correct: 0,
      hint: "Digit separation ('one-three') plus a phonetic letter anchor ('B as in Bravo') eliminates phone-line compression errors.",
    },
    practice: {
      prompt:
        "On a loud loading dock, a driver hears your count of 'eight crates' as 'eight plates' (/r/ vs. /l/ over engine roar). Which move clears up the manifest cleanly?",
      choices: [
        "Shout 'crates' louder three times across the ramp while the forklift horn is still beeping",
        "Step past the engine noise, say or show 'wood crates—C-R-A-T-E-S,' and point to the manifest line",
        "Sign off on 'eight plates' on the scanner because the dock lead can fix codes tomorrow",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Drag each adult-setting communication move into either the Secures the Critical Adult Detail bin or the Risks a Costly Misunderstanding bin.",
      pairs: [
        ["Clarifying 'one-six, sixteen milligrams' and requesting a read-back at a clinic desk", "Secures the Critical Adult Detail"],
        ["Letting a utility clerk keep an incorrect account digit to avoid sounding repetitive", "Risks a Costly Misunderstanding"],
        ["Showing a typed AAC screen or phonetic spelling ('S as in Sierra') over noisy phone lines", "Secures the Critical Adult Detail"],
        ["Speaking rapidly through dates and medication names without checking listener accuracy", "Risks a Costly Misunderstanding"],
      ],
    },
    check: {
      prompt:
        "You call an auto shop to ask if they checked your 'brake' or 'plate' part (/r/-/l/ and final /k/-/t/), and line static cuts in. Which repair locks down clarity?",
      choices: [
        "Assume the shop heard 'brake' right since most visits involve checking brakes",
        "Use casual car slang without spelling or confirming the exact work-order line",
        "Spell 'B-R-A-K-E, front wheel brakes,' ask for a read-back, and request a text estimate",
      ],
      correct: 2,
    },
    reteach:
      "Think of adult high-stakes clarity as 'Verify, Never Guess.' Phone lines clip /s/, /z/, /th/, and /k/ endings, and busy shops mask /r/ versus /l/ for every speaker. Whenever health, pay, housing, or schedules ride on one word, jump into your repair kit. Slow down on that single word, split digits ('one-three'), add letter cues ('S as in Sam'), or confirm via text, AAC, or read-back.",
    transfer: {
      setting: "at a municipal housing office",
      prompt:
        "At a city housing desk, you check a lease start of 'March sixteenth' and 'Unit 4-K' (final /k/). The clerk types 'March sixth, Unit 4-A' on screen. How do you repair cleanly?",
      choices: [
        "Point to the date, clarify 'March one-six, sixteenth, Unit four-K as in Kite,' and verify the screen",
        "Take the printed receipt with the wrong date and unit letter so you can leave the packed lobby without delay",
        "Restate your whole rental history from top to bottom without pointing straight to the two mistyped screen fields",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which habit keeps key facts clear across adult jobs, calls, and clinic desks?",
      choices: [
        "Speak once at normal pace in noisy lobbies or calls and leave accuracy checks wholly up to the listener",
        "Flag key details early, use targeted repairs (digits, spelling, pacing, or text/AAC), and check read-back",
        "Avoid phone calls, shift handoffs, and clinic windows whenever room noise might require one extra repeat",
      ],
      correct: 1,
      rubric: {
        what: "maintaining clarity on critical details across work, phone, and appointment settings and repairing breakdowns effectively",
        notYet:
          "Leaves misheard dates, numbers, or terms uncorrected in adult exchanges or repeats full utterances without targeted repair.",
        partly:
          "Recognizes a listener miss in an adult setting and attempts one restatement, needing support to verify accuracy or use multimodal backup.",
        yes: "Anticipates high-stakes details across adult settings, deploys targeted repairs (digit breakdown, phonetic anchors, pacing, text/AAC), and confirms listener read-back.",
      },
    },
  },

  "aivo.speech.12.full-conversation-control": {
    materials:
      "an AAC device or communication board organized with Openers, Follow-Up/Topic-Pivot phrases, and Closers; adult conversation-arc planner; familiar vs. unfamiliar partner scenario cards",
    stimulus:
      "Grade 12 Full-Arc AAC Conversation Map — Choosing Topic, Flow, and Exit\n" +
      "• Scenario: Advising meeting with Dr. Lin (new college advisor) & break-room chat with Sam (familiar coworker).\n" +
      "• Opening on Own Topic: 'Hi Dr. Lin, I want to look at fall biology lab accessibility before we discuss electives.'\n" +
      "• Maintaining & Steering: 'That helps—one follow-up about lab partners, then let's switch to textbook formats.'\n" +
      "• Closing on Own Terms: 'Thanks—I have my next steps ready. I'll email my course sheet Thursday, and I need to head to work now.'",
    teach:
      "Adult independence with AAC means guiding the whole talk—not just answering prompts other people hand you. You get to open on topics you care about, keep exchanges moving or shift gears, and close when you are ready. This applies with close friends and brand-new adult partners alike. Putting quick Openers, Topic Pivots, and Closers within one or two taps lets every exchange run on your terms.",
    guided: {
      prompt:
        "Look at the AAC Map above. Ten minutes in, Dr. Lin drifts into spring study-abroad flyers while you still need textbook access and a 3:20 bus. Which AAC move keeps control?",
      choices: [
        "Sit quietly through ten minutes of travel flyers and miss your bus rather than steering",
        "Play: 'Quick pause—can we check textbook formats next? I need to wrap up by 3:10 for my bus'",
        "Snap your laptop shut and leave the advising office without any closing line or plan",
      ],
      correct: 1,
      hint: "Combine a polite topic pivot with a clear time-boundary closer so you get your needed info and exit respectfully.",
    },
    practice: {
      prompt:
        "On break with your coworker Sam, you want to open a chat about your weekend shelf build, keep it two-way, and close cleanly before clocking back in. Which AAC arc covers all three?",
      choices: [
        "Wait quietly for Sam to ask yes-or-no lunch prompts, then stop tapping at one o'clock",
        "Play a five-minute woodworking clip with zero pause for Sam, then lock your screen fast",
        "Open with 'Want to see my shelf?', ask Sam's stain take, and close with 'Break's up—see you later'",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each AAC interaction move into either the Exercises Full Conversation Control bin or the Hands Away Topic Control bin.",
      pairs: [
        ["Initiating an advising meeting on your chosen agenda item and naming a clean wrap-up time", "Exercises Full Conversation Control"],
        ["Answering only yes-or-no prompts while waiting for partners to choose every topic and ending", "Hands Away Topic Control"],
        ["Using a pivot button ('Before we finish, I want to switch to...') to steer back to your priority", "Exercises Full Conversation Control"],
        ["Letting a conversation drag past your transit departure without signaling a polite exit", "Hands Away Topic Control"],
      ],
    },
    check: {
      prompt:
        "Chatting with a new guest at an art-center opening, you finish explaining your print work and feel ready to walk the gallery. Which AAC closer ends the talk cleanly?",
      choices: [
        "Play: 'Great meeting you—I am going to look around the rest of the exhibit now. Enjoy the show!'",
        "Look down at your shoes and slowly back away without sending any closing line so the guest stops talking",
        "Ask three fresh questions about the guest's childhood even though you feel tired and ready to walk on",
      ],
      correct: 0,
    },
    reteach:
      "Map any young-adult talk onto three quick controls on your AAC screen or backup card: Launch, Steer, and Land. Launch puts your own chosen topic out front ('Got a minute to talk about...?'). Steer keeps momentum alive or changes lanes ('Good point—next I want to ask about...'). Land gives you a warm, clear exit on your schedule ('Thanks for talking—I need to head out now').",
    transfer: {
      setting: "at a community college orientation",
      prompt:
        "At a college club fair, you approach a new film-club lead to ask about editing labs, follow up on software access, and reach the aid table before closing. Which arc shows full control?",
      choices: [
        "Wait silently beside the film-club banner until the lead wraps up three other groups and guesses what you want",
        "Open with your lab question, ask about caption software, and close with 'Thanks—heading to aid next'",
        "Ask one brief question about club dues and then stay parked at the booth past closing without signaling an exit",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which profile shows full Grade 12 AAC control with both familiar and new partners?",
      choices: [
        "Wait for familiar partners to pick every topic and ask yes-or-no prompts while skipping talks with new people",
        "Play one preset statement on your chosen topic and end every exchange immediately before partners can reply",
        "Open talks on chosen topics, steer or shift flow smoothly, and close exchanges cleanly on your terms",
      ],
      correct: 2,
      rubric: {
        what: "independently initiating, maintaining/steering, and closing conversations on self-chosen topics with familiar and unfamiliar partners",
        notYet:
          "Waits passively for partners to control topics and endings or exits exchanges abruptly without signaling closure.",
        partly:
          "Opens or maintains a topic with a familiar partner, needing support to steer topics or close exchanges smoothly with unfamiliar adults.",
        yes: "Confidently opens conversations on self-chosen topics, sustains and steers the flow, and closes interactions gracefully with both familiar and new partners.",
      },
    },
  },

  "aivo.speech.12.maintenance-plan": {
    materials:
      "a post-graduation communication maintenance blueprint, technical-vocabulary sound-pattern cards (/r/, /s/, /l/, /th/, /ch/, /sh/), adult service directory (college disability services, vocational rehab, outpatient SLP), and quarterly self-check log",
    stimulus:
      "Post-High-School Communication Maintenance Blueprint — Mateo (Grade 12 -> Diesel Mechanics Certificate)\n" +
      "• High-Value Shop Terms to Anchor: /r/, /l/, /s/, /th/, /ch/, /sh/ contrasts ('clutch' vs. 'crush', 'thread' vs. 'shed', 'seal' vs. 'steel', 'brake line' vs. 'plate line').\n" +
      "• Everyday Maintenance Supports: Digital parts-checklist app on phone; shop-radio confirmation codes over engine noise; brief monthly self-check noting which workplace exchanges felt smooth versus effortful.\n" +
      "• Revision Trigger & Adult Pathway: If new shop noise, supervisor turnover, or unfamiliar terminology triggers frequent mix-ups for two straight weeks, update toolkit and reach out to College Disability Services, Vocational Rehabilitation, or an adult outpatient SLP via insurance.",
    targetPhonemes: ["/r/", "/s/", "/l/", "/th/", "/ch/", "/sh/"],
    teach:
      "School IEP speech services wrap up at graduation, yet adult jobs and colleges bring brand-new noise levels and technical words. A personal post-school plan keeps your communication supports steady on your terms. Map your next settings and key word contrasts—like /r/, /l/, /s/, /th/, /ch/, and /sh/ terms in a trade or clinic. Add your go-to repair tools, a clear update trigger, and adult contacts like college access offices, vocational rehab, or an outpatient SLP.",
    guided: {
      prompt:
        "Check Mateo's Blueprint above. Three months into diesel school, a louder hydraulic bay causes peers to mishear 'thread' as 'shed' and 'clutch' as 'crush' for two weeks. What fits his plan?",
      choices: [
        "Assume school-age supports no longer exist after senior year and stop speaking during engine-bay shop labs",
        "Shout louder over the hydraulic lifts without updating his parts app or checking in with campus access staff",
        "Use the two-week trigger—add bay terms to his checklist and contact campus access or an adult SLP if needed",
      ],
      correct: 2,
      hint: "Check the 'Revision Trigger & Adult Pathway' line in Mateo's blueprint for how he updates supports when an environment changes.",
    },
    practice: {
      prompt:
        "Before graduation, Priya drafts her post-school plan for a pharmacy-tech program. Which element turns a wish list into a real adult plan?",
      choices: [
        "Pairing key drug sound contrasts with text backups, a check-in date, and campus access or adult SLP contacts",
        "Writing a single line saying 'I will remember to talk clearly at work' with no tools, review dates, or contacts",
        "Counting on her high-school SLP to track her college schedule automatically and drop into her pharmacy labs",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each transition-planning element into either the Sustainable Post-School Plan bin or the Unplanned Gap After Graduation bin.",
      pairs: [
        ["Saving verified contact details for College Disability Services, Vocational Rehab, and insurance-covered adult SLP clinics", "Sustainable Post-School Plan"],
        ["Assuming high-school IEP services transfer automatically into college classrooms without student follow-up", "Unplanned Gap After Graduation"],
        ["Setting a clear trigger to revise repair tools whenever a new job brings heavier noise or new jargon", "Sustainable Post-School Plan"],
        ["Leaving post-graduation maintenance as a vague promise with zero tools, check-in habits, or backup options", "Unplanned Gap After Graduation"],
      ],
    },
    check: {
      prompt:
        "Six months after graduation, Jordan's morning calls go fine, yet a new afternoon warehouse shift adds unfamiliar parts with /r/, /s/, and /sh/ blends. Which move updates his plan well?",
      choices: [
        "Quit the afternoon shift right away because his May senior plan did not include those exact hardware names",
        "Make a short text/phonetic part list, test written tags, and check in two weeks if extra support helps",
        "Keep relying strictly on his morning phone script even though afternoon stockroom duties work differently",
      ],
      correct: 1,
    },
    reteach:
      "After senior year, communication planning shifts from school IEPs to self-run adult habits—much like keeping up with dental checkups. Save four short blocks in one phone note. One: My Next Settings & Key Terms. Two: My Go-To Clarity Tools (pacing, spelling, text/AAC, checklists). Three: My Update Trigger (two weeks of repeat mix-ups in a new space). Four: My Adult Contacts (college access office, vocational rehab, doctor or adult SLP).",
    transfer: {
      setting: "before starting a trade apprenticeship",
      prompt:
        "You start a kitchen apprenticeship in two weeks where noisy hoods blur tight word pairs ('roast/toast', 'chives/slices', 'shell/sell'). Which pre-start step updates your plan?",
      choices: [
        "Wait until your first packed Friday dinner rush to find out which menu words trigger mix-ups under vent noise",
        "Ask your former high-school teacher to phone the head chef weekly to check kitchen clarity on your behalf",
        "Review station terms early, learn ticket-rail checks, and save your revision contacts right in your phone",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which post-school plan best keeps communication supports working after graduation?",
      choices: [
        "A one-page living plan with next settings, clarity/multimodal tools, update triggers, and verified adult contacts",
        "An old ninth-grade folder left in a desk drawer with zero adult contacts, workplace tools, or update steps",
        "A firm promise to quit using written notes or repair tools after senior year so coworkers never see aids",
      ],
      correct: 0,
      rubric: {
        what: "writing and maintaining a realistic post-school plan for keeping communication supports effective and knowing when to revise them",
        notYet:
          "Relies on high-school services continuing automatically or writes vague intentions with no tools, review triggers, or adult pathways.",
        partly:
          "Names helpful personal clarity strategies for after graduation, needing support to add concrete revision triggers or verified adult resource pathways.",
        yes: "Creates an actionable post-school plan pairing real adult settings with chosen clarity/multimodal tools, clear revision triggers, and verified adult support contacts.",
      },
    },
  },

  "aivo.speech.12.plan-career-voice-care": {
    materials:
      "a career vocal-demand audit matrix, workplace acoustic-risk checklist, ADA reasonable-accommodation guide, and shift-level vocal protection planner",
    stimulus:
      "Career Communication Demand Audit — Hannah (Grade 12 -> Hospitality Front-Desk & Event Coordinator)\n" +
      "• Mapped Job Demands: 6-hour standing shifts next to lobby HVAC units and rolling luggage noise; repeating check-in directions to 80+ guests daily; juggling desk phones and event radios.\n" +
      "• Acoustic & Load Risks: Competing against constant background hum; dry air-conditioned lobby air; zero built-in quiet stretches during peak weekend check-ins.\n" +
      "• Planned Protections: (1) Request a directional noise-canceling headset and printed FAQ/map cards at the desk; (2) Keep refillable water within reach and take scheduled 10-minute off-floor vocal rests; (3) Confirm event schedules via guest SMS/email rather than shouting across banquet halls.",
    teach:
      "Different jobs put very different loads on your voice—from preschool gyms and busy warehouses to clinic desks and lecture halls. Checking a career's sound load BEFORE Day 1 helps you spot dry air, loud fans, crowd echo, and nonstop queues early. Then match each risk with real protections. Portable mics, headsets, printed info cards, text/AAC handoffs, and spaced rest breaks keep you comfortable long term.",
    guided: {
      prompt:
        "Check Hannah's Hospitality Audit above. Which step directly eases the load of repeating lobby directions to 80 guests over background hum?",
      choices: [
        "Pair brief spoken welcomes with printed lobby maps and automated guest SMS check-in summaries",
        "Talk steadily louder each hour so guests ten feet behind luggage carts hear every check-in rule clearly",
        "Switch strictly to a tight front-desk whisper whenever lobby HVAC air vents kick up onto high speed",
      ],
      correct: 0,
      hint: "Look for the environmental and multimodal tool that cuts repetitive high-volume speaking without reducing guest service.",
    },
    practice: {
      prompt:
        "Diego plans to study early-childhood teaching and work inside an echo-heavy preschool gym. Which career setup protects his voice best?",
      choices: [
        "Project loudly over twenty-five active preschoolers for six straight hours and wait for summer break to rest",
        "Drop his teaching major entirely because active classrooms always carry some lively background noise",
        "Use a light belt mic, visual cues or chimes for group shifts, and planned water breaks between blocks",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each workplace communication choice into either the Proactive Career Voice Protection bin or the Unchecked Workplace Vocal Load bin.",
      pairs: [
        ["Requesting a directional headset and visual signage for a noisy front-desk lobby", "Proactive Career Voice Protection"],
        ["Competing against industrial fans unamplified across full eight-hour shifts", "Unchecked Workplace Vocal Load"],
        ["Replacing shouted group transitions with visual timers, chimes, or text alerts", "Proactive Career Voice Protection"],
        ["Skipping water and quiet off-floor breaks during back-to-back call queues", "Unchecked Workplace Vocal Load"],
      ],
    },
    check: {
      prompt:
        "During onboarding at a support desk, Priya finds the open office far louder than expected and feels throat strain by noon. Which work step solves the demand best?",
      choices: [
        "Push through tight strain all month so her lead never hears that the floor is loud",
        "Ask her lead or HR for a noise-canceling headset, desk panel, or mixed chat-ticket shifts",
        "Drink espresso every hour while talking louder over nearby customer-support desks",
      ],
      correct: 1,
    },
    reteach:
      "Auditing a job's voice demands works like checking posture before lifting heavy boxes. Ask three clear questions about any career or major. How loud is the space? How long must I talk without a break? Which repeating info can move onto mics, headsets, screens, or printed cards? Fixing the workspace first protects your voice far better than trying to out-shout bad acoustics.",
    transfer: {
      setting: "during a college teaching-assistant prep",
      prompt:
        "You will soon lead three back-to-back fifty-minute chemistry labs in a large 90-seat hall. How do you plan voice tools before Week 1?",
      choices: [
        "Test the lapel mic early, post formulas on slides or chat, sip water, and block quiet rest afterward",
        "Skip the lapel mic so you can roam the back aisles shouting problem steps over shuffling backpacks",
        "Whisper lab steps softly from the front bench while asking students in rows five through ten to lean in",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which career step best plans ahead for a job's voice demands?",
      choices: [
        "Ignore room noise and shift length until sore vocal strain forces unpaid time off later in the year",
        "Assume voice stamina is fixed at birth and skip asking for headsets, mics, or visual aids at work",
        "Audit a job or course's speaking load early and pair room tools, multimodal backups, and rest breaks",
      ],
      correct: 2,
      rubric: {
        what: "assessing the vocal and communication demands of a planned job or study program and planning concrete environmental and routine protections",
        notYet:
          "Overlooks workplace noise or shift demands or relies solely on pushing louder without planning environmental, tech, or rest supports.",
        partly:
          "Identifies one vocal demand of a target career, needing support to match it with concrete amplification, multimodal, or scheduling protections.",
        yes: "Accurately audits a planned job or study program's communication demands and designs realistic tech, environmental, multimodal, and recovery protections.",
      },
    },
  },

  "aivo.speech.12.post-school-fluency-plan": {
    materials:
      "a post-school fluency access planner, trigger-to-support mapping cards, ADA/college disability-services request guide, and optional self-advocacy email templates",
    stimulus:
      "Post-School Fluency & Access Plan — Sofia (Grade 12 -> Nursing Assistant Training & Community College)\n" +
      "• High-Pressure Triggers Mapped: (1) Surprise rapid-fire cold-calling in large lectures; (2) Rigid automated phone menus that disconnect during pauses; (3) Noisy clinical-floor shift handoffs.\n" +
      "• Chosen Tools & Access Requests: (a) Register with College Disability Services before classes start to arrange advance question cues or chat/written check-in options; (b) Use online clinic/billing portals or press '0' / 711 IP Relay instead of rigid voice trees; (c) Keep an optional one-line disclosure ready ONLY when Sofia wants to use it.\n" +
      "• Core Principle: Requesting communication access under ADA/Section 504 is a legal right—never an apology for stuttering.",
    teach:
      "College lectures, trade programs, and adult jobs bring new talking situations—cold-calling, strict phone trees, and fast shift huddles. A strong fluency plan names your exact pressure points early and pairs each one with tools you actually like. Under ADA and Section 504, campus access offices and employers can support practical options like prompt previews, chat replies, extra turn time, or relay. Disclosure always remains your choice, never a requirement.",
    guided: {
      prompt:
        "Look at Sofia's Access Plan above. How does meeting College Disability Services BEFORE Week 1 help with Trigger 1 (rapid lecture cold-calling)?",
      choices: [
        "It excuses Sofia permanently from showing up to nursing lectures or joining any group class work",
        "It sets up clear class access—like advance prompt cues or chat check-ins—before stress builds",
        "It orders the campus to run daily speech drills so Sofia removes stuttering prior to clinic labs",
      ],
      correct: 1,
      hint: "Look at how proactive registration establishes usable classroom access options without excluding Sofia from learning.",
    },
    practice: {
      prompt:
        "Amir starts a shipping job where brisk warehouse stand-ups create tension when he needs to report delays. Which step belongs in his plan?",
      choices: [
        "Jot delay numbers on a card, request a set turn slot, or post updates in team chat with optional disclosure",
        "Swear to himself never to stutter in stand-ups and skip reporting delays whenever his chest feels tight",
        "Wait until his six-month review to say stand-ups felt hard without proposing a single practical tool",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each post-school fluency statement into either the Concrete Trigger-to-Support Match bin or the Vague Wish or Avoidance Trap bin.",
      pairs: [
        ["Using online portals or 711/IP Relay whenever automated voice trees cut off mid-pause", "Concrete Trigger-to-Support Match"],
        ["Vowing simply to speak smoothly at work so no accommodation is ever needed", "Vague Wish or Avoidance Trap"],
        ["Emailing a professor through Disability Services to arrange advance seminar prompts or chat replies", "Concrete Trigger-to-Support Match"],
        ["Dropping a required college course because the syllabus lists oral seminar participation", "Vague Wish or Avoidance Trap"],
      ],
    },
    check: {
      prompt:
        "You email a college instructor about class discussion access. Which message shows strong adult self-advocacy?",
      choices: [
        "Apologize deeply for causing extra trouble and ask to sit quietly out in the hallway on every talk day",
        "Demand the teacher cancel spoken class talks for all fifty students without looping in campus access staff",
        "Share your Disability Services letter briefly and offer two clear options—brief wait time or chat replies",
      ],
      correct: 2,
    },
    reteach:
      "Shape your post-school fluency plan in three plain columns. Column 1: Where Pressure Spikes (phone trees, cold-calls, noisy huddles). Column 2: What Helps Me (pausing, notes, chat or portals, relay, optional disclosure). Column 3: Who Sets Up Access (campus access office, HR under ADA, or peers). Planning for real access—not chasing stutter-free speech—keeps every path open.",
    transfer: {
      setting: "at a college disability services intake",
      prompt:
        "You meet a college access advisor before fall classes to plan for a required public-speaking course. What should you bring and propose?",
      choices: [
        "Ask to waive every speaking class permanently because students who stutter cannot pass college talk courses",
        "Propose unpenalized pauses, slide or AAC visual aids, and grading on ideas rather than smoothness",
        "Leave your access plan blank until midterms to test whether you can hide stuttering completely on your own",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which post-school plan best backs a senior moving into work or college?",
      choices: [
        "A clear plan pairing specific triggers with chosen tools, optional disclosure, and ADA or campus access contacts",
        "A list of jobs and majors to skip forever so you never face an unfamiliar call or live group meeting",
        "A strict personal rule against asking leads or teachers for wait time, written prompts, or relay choices",
      ],
      correct: 0,
      rubric: {
        what: "writing a personal post-school fluency access plan naming specific triggers, preferred tools, and concrete request pathways for work or college",
        notYet:
          "Focuses on hiding disfluency, avoids naming real triggers, or lacks concrete tools and adult accommodation pathways.",
        partly:
          "Identifies a stressful future speaking situation and one personal tool, needing support to connect it to workplace or college access channels.",
        yes: "Maps specific future triggers to practical pacing, multimodal, or optional-disclosure supports and names clear work or college request channels.",
      },
    },
  },

  "aivo.speech.12.real-world-calls": {
    materials:
      "high-stakes call preparation card, multimodal access menu (voice, 711/IP Relay, captioned phone, written portal), automated-menu bypass tips, and neutral Keep/Adjust debrief log",
    stimulus:
      "Consequential Call Prep & Neutral Debrief — Keon (Grade 12, Transit Accessibility Desk)\n" +
      "• Goal: Renew semester commuter pass before the 15th and confirm mailing address.\n" +
      "• Prep Card: Account ID, expiration date, address, and 3 crisp questions written down; quiet room; choice of direct voice call or 711/IP Relay.\n" +
      "• Live Pivot: Automated voice menu cut Keon off twice during pauses, so Keon pressed '0' for a live agent and said, 'Please hold a beat while I read my ID cleanly.'\n" +
      "• Neutral Debrief: KEEP -> Written ID card + pressing '0' + asking the agent to read back the confirmation code. ADJUST -> Save the direct human extension to skip the voice prompt next semester.",
    teach:
      "Important adult calls—financial aid, insurance, housing repairs, or transit renewals—feel steadier in three steps: Prep, Call with Your Tools, and Debrief. Prep means writing your ID and three bullet questions, then picking the mode that fits you best (voice, 711/IP Relay, captioned phone, AAC, or web portal). Afterward, run a calm Keep/Adjust check. Judge success by whether your task got done and what tweak helps next time—never by rating vocal smoothness.",
    guided: {
      prompt:
        "Review Keon's Call Log above. Why is Keon's post-call debrief a smart adult habit?",
      choices: [
        "It counts how many times the voice prompt triggered a stutter so Keon can score his spoken smoothness",
        "It proves Keon should quit calling transit offices himself and let a parent run all future pass renewals",
        "It keeps the ID card and read-back habit while saving the direct human line for next semester",
      ],
      correct: 2,
      hint: "Notice how Keon's debrief focuses strictly on reusable systems and tools rather than judging his speech.",
    },
    practice: {
      prompt:
        "You must call your apartment maintenance office about a leaking kitchen sink that needs same-week repair. Which prep setup serves you best?",
      choices: [
        "Dial the maintenance desk while walking down a loud road without writing down your unit number or hours",
        "Jot unit, leak details, and entry times on a card, pick a quiet spot or relay, and leave room for a ticket ID",
        "Put off contacting maintenance for three weeks hoping the leak dries up so you avoid making the call",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each call-management habit into either the Actionable Call Prep or Debrief bin or the Unhelpful Self-Criticism or Skip bin.",
      pairs: [
        ["Recording the representative's name, confirmation number, and one setup tweak to reuse next time", "Actionable Call Prep or Debrief"],
        ["Replaying every pause in your head afterward and calling the successful appointment a failure", "Unhelpful Self-Criticism or Skip"],
        ["Choosing 711/IP Relay or pressing '0' for a live agent when rigid voice prompts time out", "Actionable Call Prep or Debrief"],
        ["Hanging up permanently the first time an automated voice prompt asks you to repeat an option", "Unhelpful Self-Criticism or Skip"],
      ],
    },
    check: {
      prompt:
        "Mid-call with an insurance rep, she rushes through three copay numbers and asks if you follow. Which live move keeps you in charge?",
      choices: [
        "Say or relay calmly: 'Please slow down on those three copay numbers and email me the summary too'",
        "Say 'Yes, got it' quickly just to end the call even though you remain unsure what your visit costs",
        "Hang up right away with no reference number and hope the front clinic desk explains your plan later",
      ],
      correct: 0,
    },
    reteach:
      "Every high-stakes adult call gets simpler with a 3×3 Playbook. Before calling: jot your ID, main goal, and three questions, and pick your channel (voice, AAC, relay, captions, or portal). During the call: bypass voice menus with '0', ask reps to slow down on numbers, and grab a confirmation code. Afterward: write one Keep and one Adjust—measuring success strictly by whether your goal was met.",
    transfer: {
      setting: "when calling a financial aid office",
      prompt:
        "You called financial aid with a prep card and IP Relay to fix a missing form, yet hold time caught you without a pen for the reference code. What belongs in your debrief?",
      choices: [
        "Swear off using IP Relay again because hunting for a pen mid-call felt a little scattered in the moment",
        "Ignore the missing pen completely and count purely on memory for aid reference codes in future terms",
        "Keep the prep card and IP Relay setup that fixed the form, and add 'pen or notes app open' to your list",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which routine shows strong Grade 12 skill on an important call or visit?",
      choices: [
        "Dial unprepared on noisy buses and rate the call purely by whether your voice sounded totally smooth",
        "Prep key facts, use your chosen voice or relay tools to confirm results, and log one Keep and one Adjust",
        "Pass every medical, housing, and banking call to relatives forever so you skip managing adult business",
      ],
      correct: 1,
      rubric: {
        what: "planning a consequential call or appointment with preferred communication tools and conducting a neutral Keep/Adjust debrief",
        notYet:
          "Enters a consequential call unprepared, avoids completing the needed task, or evaluates the call purely through speech self-criticism.",
        partly:
          "Prepares basic facts or completes part of the call, needing support to advocate mid-call or extract concrete Keep/Adjust lessons afterward.",
        yes: "Prepares key details, completes the call or appointment using preferred voice, AAC, relay, or portal tools, and conducts an actionable, neutral debrief.",
      },
    },
  },

  "aivo.speech.12.train-new-partners": {
    materials:
      "a pocket AAC Partner Coaching Quick-Card, partner-wait simulation prompts, workplace/campus onboarding role cards, and direct-address etiquette checklist",
    stimulus:
      "Partner Coaching Quick-Card — Andre (Grade 12, Grocery Bakery Apprentice, Touch & Eye-Gaze AAC)\n" +
      "• Rule 1 (Wait Time): Give me calm silence while I compose—please do not guess or finish my sentence unless I tap 'Help me guess.'\n" +
      "• Rule 2 (Direct Address): Look at and speak directly to me, not to a coworker, interpreter, or job coach standing nearby.\n" +
      "• Rule 3 (Verify Cleanly): If you miss a number or shift detail, ask me to replay it or read back what you caught.\n" +
      "• Rule 4 (Device Respect): Please ask before moving my tablet stand, turning up my volume, or touching my screen.",
    teach:
      "Most new bosses, lab partners, roommates, and nurses truly want to communicate well with an AAC user—they just have never learned how. Hoping strangers guess your rules often leads to awkward word-guessing, talking to bystanders, or grabbing your tablet unasked. Coaching a new partner early with a short AAC intro, pocket card, or quick email gives clear steps for waiting, checking, and helping with respect.",
    guided: {
      prompt:
        "Look at Andre's Quick-Card above. On Day 2 in the bakery, a friendly coworker hovers over Andre's screen and guesses words after every two letters. Which coaching move fixes it cleanly?",
      choices: [
        "Play or show Rule 1: 'Thanks for helping—please wait quietly while I type unless I tap Help me guess'",
        "Stop using the AAC tablet on bakery shifts so the new coworker never feels tempted to read over his shoulder",
        "Let the coworker finish every sentence wrong all week because setting a rule with a teammate feels awkward",
      ],
      correct: 0,
      hint: "Give the coworker one clear, polite behavioral rule right in the moment using Rule 1 from the Quick-Card.",
    },
    practice: {
      prompt:
        "At a campus clinic, the intake staff looks past you and asks your roommate, 'What brings them in today?' How do you coach the staff clearly with AAC or a pocket card?",
      choices: [
        "Let your roommate explain all your health symptoms privately so clinic intake wraps up with zero extra steps",
        "Meet the staff's eyes and play or show: 'Please talk straight to me—I answer my own health questions'",
        "Walk quietly out of the exam room and cancel your clinic visit without telling staff why you felt skipped",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each onboarding action into either the Effective Partner Coaching Move bin or the Unclear or Passive Expectation bin.",
      pairs: [
        ["Sharing a four-rule pocket card explaining wait time, direct address, and screen boundaries", "Effective Partner Coaching Move"],
        ["Hoping a brand-new supervisor intuitively knows never to finish your AAC sentences", "Unclear or Passive Expectation"],
        ["Showing a coworker exactly how to ask for a replay or read back key shift times", "Effective Partner Coaching Move"],
        ["Letting staff adjust your AAC tablet mount unasked to avoid sounding assertive", "Unclear or Passive Expectation"],
      ],
    },
    check: {
      prompt:
        "Before starting a fall internship at a design firm, Maya wants to orient her new team without a long Day 1 lecture. Which coaching format fits best?",
      choices: [
        "Email a twenty-page clinical summary of her childhood AAC tests to every worker on the firm staff list",
        "Say nothing on Day 1 and wait until teammates touch her screen or talk past her in group meetings",
        "Send a crisp four-line 'How We Work Best' note early and demo her 'Typing' cue in a quick welcome chat",
      ],
      correct: 2,
    },
    reteach:
      "Partner coaching works best when rules stay short, clear, and action-based—think 'Do this' rather than vague hints. Cover four basics in under a minute via stored AAC clip, pocket card, or email. One: Wait quietly while I type. Two: Talk straight to me. Three: Ask for a replay or read numbers back to check. Four: Ask before moving or touching my gear. Clear tips turn beginners into great partners quickly.",
    transfer: {
      setting: "with a new college lab partner",
      prompt:
        "In college chemistry lab, a brand-new partner keeps reaching over your AAC tablet to tap 'Speak' before you finish a formula. How do you coach them clearly?",
      choices: [
        "Set a calm rule now: 'Please leave my screen to me and wait for my full line—ask me to replay any number'",
        "Tuck your tablet under the lab bench and nod silently at whatever readings your partner writes in the book",
        "Ask the chemistry professor for a solo lab bench right away before ever showing your partner your AAC rules",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which habit shows strong Grade 12 skill in coaching a new partner on AAC access?",
      choices: [
        "Expect new bosses or classmates to pick up AAC etiquette purely through trial and error over several months",
        "Teach concrete rules for waiting, direct talk, message checks, and screen space—and cue calmly as needed",
        "Count strictly on a job coach or parent to speak for you every time you meet a new adult communication partner",
      ],
      correct: 1,
      rubric: {
        what: "teaching a new communication partner concrete habits for waiting, direct listening, message checking, and respectful device support",
        notYet:
          "Leaves partner expectations unstated or accepts sentence-finishing, third-party address, or unasked screen touching without coaching.",
        partly:
          "Names one helpful rule (such as asking a partner to wait), needing support to cover verification or respectful device boundaries calmly.",
        yes: "Clearly coaches new partners on waiting, direct address, verifying messages, and respecting device boundaries—and reinforces norms calmly in real time.",
      },
    },
  },
};
