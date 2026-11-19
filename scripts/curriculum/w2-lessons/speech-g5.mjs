/**
 * Wave 2 lesson sources — Grade 5 Speech and Communication (Echo).
 * Covers all 18 Grade 5 skills in `k12w2-speech-k-8`.
 *
 * SLP-grounded, neurodiversity-affirming authoring commitments (R11–R15):
 *   - Spoken speech quality or fluency smoothness is never graded or scored digitally;
 *     every digital task assesses auditory/phonological awareness, AAC navigation,
 *     self-advocacy planning, or pragmatic/receptive/expressive communication strategies.
 *   - Voice, AAC devices, paper boards, sign, typing, written cards, pointing, eye gaze,
 *     switch scan, and choosing to pass are honored equally across every activity.
 *   - Sound/articulation skills carry explicit `targetPhonemes` in standard slash notation,
 *     and every `sort` task uses clean category-bin sorting pairs for interactive `drag_drop`.
 *   - Upper-elementary Grade 5 voice (ages 10–11): authentic lab, club, debate, presentation,
 *     and daily school contexts — never baby talk and never timed or speed-scored.
 */
export const lessons = {
  // ─────────────────────────────── GRADE 5 ───────────────────────────────

  "aivo.speech.5.academic-word-clarity": {
    materials:
      "syllable-split strips, cluster highlighter cards (/st/, /str/, /ks/, /sp/), Grade 5 science/social-studies term cards, and an AAC or text-display board",
    stimulus:
      "Grade 5 Word-Part Clarity Reference\n• ecosystem -> e·co·sys·tem (cluster: /st/)\n• instrument -> in·stru·ment (cluster: /str/)\n• oxygen -> ox·y·gen (cluster: /ks/)\n• specimen -> spec·i·men (cluster: /sp/)\nShare-and-Repair Routine: 1) Mark syllables and tight consonant clusters. 2) Share via speech, text, or AAC. 3) If a partner hears a different word, clarify with word parts, spelling, or context.",
    targetPhonemes: ["/st/", "/str/", "/ks/", "/sp/"],
    teach:
      "Fifth-grade science and social-studies terms often stack several syllables right beside tight consonant clusters like /st/ in 'ecosystem', /str/ in 'instrument', /ks/ in 'oxygen', and /sp/ in 'specimen'. Breaking a heavy course word into syllable chunks and spotlighting the cluster helps both you and your listener track every part clearly. You can share any academic word through speech with an SLP if you choose, by typing or showing a text card, or by selecting it on AAC. Whenever a partner hears a look-alike word by mistake, a calm repair using syllable parts, spelling, or a brief meaning clue gets everyone back on the same page.",
    guided: {
      prompt:
        "During a science-and-music partner check, you share the term 'instrument' (in·stru·ment, with the /str/ cluster), and your partner writes down 'installment' by mistake. Which repair most clearly clarifies the intended word?",
      choices: [
        "Split 'in-stru-ment' with /str/, show it via text or AAC, and give a music or lab clue",
        "Repeat the whole word louder without adding spelling, word parts, or checking what your partner wrote down",
        "Erase your partner's page and change topics",
      ],
      correct: 0,
      hint: "Pair the syllable-and-cluster breakdown or text/AAC display with a brief clue about what the word means.",
    },
    practice: {
      prompt:
        "Before a biology lab share, you mark the syllables and consonant cluster inside 'specimen' (spec·i·men) on your note card. Which description accurately maps its word parts?",
      choices: [
        "Two syllables with a starting /st/ cluster",
        "Three syllables ('spec-i-men') beginning with the /sp/ consonant cluster",
        "Four syllables ending with an /str/ cluster",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Drag each Grade 5 course term into the consonant-cluster bin that matches the sound cluster inside it.",
      pairs: [
        ["constellation (con·stel·la·tion)", "Contains /st/ cluster bin"],
        ["strategy (strat·e·gy)", "Contains /str/ cluster bin"],
        ["hexagon (hex·a·gon)", "Contains /ks/ cluster bin"],
        ["ecosystem (e·co·sys·tem)", "Contains /st/ cluster bin"],
      ],
    },
    check: {
      prompt:
        "In a math partner review, Maya shares the term 'axis' (ax·is, /ks/), and her partner thinks she said 'access'. Which communication move repairs the misunderstanding effectively?",
      choices: [
        "Stop sharing geometry vocabulary for the rest of math period and turn her chair away from the coordinate grid on the desk",
        "Keep repeating 'no, I meant the other graph word' over and over without pointing, spelling, or adding a coordinate-plane clue",
        "Point to the x-axis line, show 'a-x-i-s' on text or AAC, and chunk 'ax-is'",
      ],
      correct: 2,
    },
    reteach:
      "Think of a tricky fifth-grade vocabulary word like a multi-car freight train: trying to swallow the whole train in one gulp blurs the middle cars, while separating the cars makes each piece clear. Use a two-mark system on paper or a tablet: draw vertical slash marks between syllables (per | spec | tive) and box the tight consonant cluster (/sp/). Then choose whichever output feels most dependable in that moment—speech, written card, typed note, or AAC—and verify your partner caught the exact term before moving on.",
    transfer: {
      setting: "at the museum fossil station",
      prompt:
        "At a natural-history museum table, you share the geology word 'stratigraphy' (stra·tig·ra·phy, starting with /str/), and a volunteer replies, 'Oh, photography!' Which repair clarifies your intended term right away?",
      choices: [
        "Show 'stratigraphy' on a card or AAC, chunk 'stra-tig-ra-phy', and link it to rock layers",
        "Nod politely and agree that you were talking about camera photography so you do not have to explain rock-layer fossils",
        "Leave the fossil table and walk to the hallway",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Preparing to share the optics term 'transparent' (trans·par·ent) during a fifth-grade light lab, which complete routine shows word-part awareness, flexible access, and repair readiness?",
      choices: [
        "Memorize only the opening letter 't' and let your partner guess from the prism",
        "Mark 'trans-par-ent' and the /sp/ boundary, share via speech, text, or AAC, and repair with spelling or meaning if misheard",
        "Ask your teacher to read every lab term aloud so you skip marking word parts",
      ],
      correct: 1,
      rubric: {
        what: "marking syllable boundaries and heavy clusters in academic words, sharing via a chosen mode, and repairing a misinterpretation",
        notYet:
          "Leaves multisyllabic course terms unchunked or abandons the exchange without clarifying when a partner hears a different word.",
        partly:
          "Identifies syllable breaks or a target consonant cluster in one academic term, needing a cue to add a text, AAC, or context repair.",
        yes: "Accurately marks syllable parts and consonant clusters in Grade 5 course terms, shares through speech, text, or AAC, and repairs any mistaken listener interpretation calmly.",
      },
    },
  },

  "aivo.speech.5.add-own-words": {
    materials:
      "an approved mock or learner-authorized AAC page layout, category folder cards (Science, Clubs, Places, Hobbies, People), and candidate symbol tiles",
    teach:
      "As a fifth grader, your interests, classes, and activities grow every month—so your AAC vocabulary should grow right alongside you. Adding a personally useful word on a mock practice layout or your own learner-authorized device takes three thoughtful choices. First, pick the category folder where your mind naturally looks for that word, not a random empty corner. Second, choose a clear, distinct symbol that stands out from nearby buttons. Third, test the new button inside a real message to confirm it speaks or displays exactly how you want.",
    guided: {
      prompt:
        "On an approved mock AAC setup, Jonah wants to add the word 'skateboard' so he can talk about riding at the park after school. Which setup plan puts the word in the clearest folder and confirms it works?",
      choices: [
        "Save 'skateboard' in Cafeteria Food with a plain square icon",
        "Save 'skateboard' inside the Feelings folder using a running-shoe icon copied from gym class without testing it in a sentence",
        "Put 'skateboard' in Hobbies with a skateboard icon and test 'I ride my skateboard'",
      ],
      correct: 2,
      hint: "Think about which folder matches after-school activities, which picture clearly shows a skateboard, and the final test-sentence step.",
    },
    practice: {
      prompt:
        "In fifth-grade science, you frequently need the word 'microscope' during pond-water labs. On an authorized practice page, which folder-and-symbol decision makes 'microscope' easiest to locate during class?",
      choices: [
        "Place 'microscope' in Science Tools with a microscope icon and test it in a sentence",
        "Place it in Music Instruments with a look-alike glass icon",
        "Hide it three folders deep with no picture or word label",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Drag each personally useful fifth-grade word into the AAC category folder bin where it fits most logically.",
      pairs: [
        ["graduated cylinder", "Science Lab folder bin"],
        ["robotics club", "After-School Activities folder bin"],
        ["auditorium", "School Places folder bin"],
        ["thermometer", "Science Lab folder bin"],
      ],
    },
    check: {
      prompt:
        "Tessa wants to add the word 'rehearsal' to her Drama Club page, where abstract concepts are harder to picture than objects. Which symbol choice best helps her spot 'rehearsal' immediately?",
      choices: [
        "A plain yellow smiley face graphic that already appears on six different emotion buttons across her Feelings folder",
        "A stage-and-script symbol clearly labeled 'rehearsal' inside the Clubs folder",
        "A cafeteria lunch-tray icon placed under Snacks simply because fifth-grade drama rehearsal starts right after lunch period",
      ],
      correct: 1,
    },
    reteach:
      "Picture organizing a toolbox at home: if you toss a bike-tire wrench into a drawer marked Kitchen Spoons, you will waste energy hunting for it every Saturday. Customizing an AAC page follows the exact same Drawer, Label, and Test-Drive rule. Pick the folder (Drawer) that matches the word's real topic, pair the word with an unmistakable symbol and text label (Label), and build one full sentence with the button (Test Drive) to verify both pronunciation and placement before you finish.",
    transfer: {
      setting: "before outdoor archery camp",
      prompt:
        "Before a weekend outdoor camp, Devon wants to add 'bullseye' on his approved Recreation practice page. Which step confirms the new addition is ready to use with campmates?",
      choices: [
        "Place 'bullseye' in Math Geometry without testing it",
        "Assign it a plain curved arrow icon identical to the device's Back navigation button so both buttons share the exact same picture",
        "File 'bullseye' in Outdoor Games with a target icon and test 'I hit the bullseye'",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "You decide to add 'clarinet' on an authorized mock AAC device before fifth-grade band starts. Which complete customization workflow demonstrates every step of the skill?",
      choices: [
        "Add 'clarinet' to Music with a clarinet icon and test 'I play clarinet in band'",
        "Overwrite the everyday core word 'want' directly on the Home screen with 'clarinet' without checking the layout or testing a sentence",
        "Pair 'clarinet' with a marching-drum graphic inside the Animals folder and assume the pronunciation works without building a message",
      ],
      correct: 0,
      rubric: {
        what: "selecting a useful word, choosing a meaningful symbol and logical AAC folder, and confirming it works in a message",
        notYet:
          "Places a new word in an unrelated folder, selects a confusing symbol, or skips testing the button inside a message.",
        partly:
          "Chooses either a fitting folder or a clear symbol for a needed word, needing a reminder to test the button in a full message.",
        yes: "Independently selects a meaningful symbol and logical folder on a mock or authorized AAC setup and verifies the word works inside a real message.",
      },
    },
  },

  "aivo.speech.5.answer-in-class": {
    materials:
      "an AAC device or communication board with core words, academic folders (Math, Reading, Science), bridge words (because, shows, equals), and class prompt cards",
    teach:
      "In fifth-grade discussions, classmates are often asked not just for an answer, but for one piece of thinking behind it. Your AAC device, communication board, keyboard, or switch setup can handle both parts cleanly at your own pace! Use a two-part build: start with your direct answer (a fraction, character trait, or science result), add a short bridge word like 'because' or 'from the text', and attach one supporting number, fact, or story detail. Building that two-part message shows the whole class exactly how your reasoning works.",
    guided: {
      prompt:
        "In math class, the board asks: 'Which fraction is greater, 3/4 or 5/8, and how do you know?' Which AAC response sends both the accurate answer and one supporting numeric detail?",
      choices: [
        "Three-fourths is listed first on page forty-two",
        "Three-fourths is greater because three-fourths equals six-eighths, which beats five-eighths",
        "Five-eighths is larger because both five and eight are bigger whole numbers than three and four on a regular number line",
      ],
      correct: 1,
      hint: "Look for the message that names the larger fraction AND includes a math fact proving why.",
    },
    practice: {
      prompt:
        "During reading group, your teacher asks why the character Mateo walked back to the dock during a rainstorm. Which AAC combination provides an answer backed by one story detail?",
      choices: [
        "Rainstorms happen often on coastal book covers",
        "Mateo walked down to the harbor with a flashlight",
        "He returned to tie his aunt's drifting rowboat, which chapter three described",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each fifth-grade classroom AAC response into either the Answer plus supporting proof bin or the Answer alone without proof bin.",
      pairs: [
        ["Copper conducts electricity because the bulb lit when we wired it", "Answer plus supporting proof bin"],
        ["It is the copper wire", "Answer alone without proof bin"],
        ["The narrator felt relieved, shown by her dropping her shoulders", "Answer plus supporting proof bin"],
        ["Forty-eight total", "Answer alone without proof bin"],
      ],
    },
    check: {
      prompt:
        "In science lab, a metal spoon warms up in hot soup more readily than a wooden spoon. Your teacher asks which material conducts heat better and why. Which AAC message fulfills both parts?",
      choices: [
        "Metal conducts better; our two-minute thermometer check showed the handle warmed up",
        "Vegetable soup stays steaming in a ceramic cafeteria bowl on chilly winter afternoons right after outdoor recess",
        "Wood conducts heat better because every wooden kitchen ladle in our science picture looked thicker than the thin metal spoon",
      ],
      correct: 0,
    },
    reteach:
      "Lay a visual two-slot Answer-and-Proof frame beside your AAC screen or keyboard. Slot 1 holds your core answer ('3/4', 'metal', or 'determined'). A small middle connector button links your thinking ('because', 'shown by', or 'equals'). Slot 2 holds one crisp piece of evidence from the math problem, lab log, or book page. Take all the time you need to assemble both slots—one clear answer plus one solid reason is far stronger than sending out a single bare word.",
    transfer: {
      setting: "during social studies map review",
      prompt:
        "Studying a colonial river map, the teacher asks why early mills were built right beside steep waterfalls. Which AAC response gives both the answer and a map-linked reason?",
      choices: [
        "Waterfalls appear as blue dashes on our wall map",
        "Waterfalls powered mills because falling water turned the grain-grinding wheels",
        "Settlers placed mills near waterfalls only so travelers riding horses across wooden bridges could stop to paint river pictures",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A math problem states: 'Art club bought 4 boxes with 12 markers in each box. How many markers do they have, and how did you find it?' Which AAC response delivers both parts accurately?",
      choices: [
        "Sixteen markers, because I added four and twelve",
        "Forty-eight markers from our supply cabinet",
        "Forty-eight markers, because four equal groups of twelve multiply to forty-eight",
      ],
      correct: 2,
      rubric: {
        what: "using AAC to share an accurate academic answer paired with one relevant reason, number, or text detail",
        notYet:
          "Sends a single isolated answer or off-topic phrase without linking a number, fact, or text detail.",
        partly:
          "Provides an accurate academic answer on AAC and adds a supporting reason only after a direct prompt for proof.",
        yes: "Independently uses preferred AAC access across subjects to deliver an accurate answer supported by one clear reason, number, or text detail.",
      },
    },
  },

  "aivo.speech.5.face-avoided-words": {
    materials:
      "fictional student scenario cards, a private opt-in Comfort Ladder sheet, support-option tiles (trusted partner, AAC/text backup, gentle pause, pass option), and a pencil",
    teach:
      "Stuttering is a natural variation in how some people speak, and nobody ever needs to hide who they are. Even so, many students who stutter—and other communicators too—notice they sometimes swap a word or skip speaking in a moment that feels tense or spotlighted. That habit makes sense when you want to feel comfortable, and you are always in charge of whether you want to try an avoided word. Using fictional scenarios or a private list that stays yours, you can spot one situation you have been dodging and choose a voluntary, low-risk support—like trying the word with one trusted friend, pairing it with text or AAC, or opting to pass until another day.",
    guided: {
      prompt:
        "Fictional student Malik stutters and notices he always orders 'chips' at the cafeteria counter even when he really wants a 'pretzel', because the /pr/ start feels tense with a noisy line behind him. Which voluntary first step keeps Malik safely in charge?",
      choices: [
        "Have the lunch monitor announce Malik's order on stage",
        "Let Malik choose to try 'pretzel' with one trusted buddy or pair it with pointing to the menu",
        "Require Malik to stand aside and repeat 'pretzel' completely smoothly ten times in a row before he is allowed to pick up his lunch tray",
      ],
      correct: 1,
      hint: "Look for a voluntary, low-risk option with student assent rather than spotlight pressure or judging smoothness.",
    },
    practice: {
      prompt:
        "Fictional student Simone keeps a private notebook and writes that she avoids saying her street name, 'Cedar', when classmates ask where she walks home. Which voluntary action respects Simone's assent and lowers pressure?",
      choices: [
        "Simone chooses one trusted partner to share 'Cedar' with at her own pace, via speech or a written card",
        "Classmates quiz Simone on her street name every morning unannounced",
        "Simone throws out her notebook and stops mentioning streets forever",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each communication scenario into either the Low-risk voluntary support bin or the High-pressure uninvited step bin.",
      pairs: [
        ["Choosing one trusted friend to try a word with when you feel ready", "Low-risk voluntary support bin"],
        ["Being called on unexpectedly to say a tricky word in front of the whole assembly", "High-pressure uninvited step bin"],
        ["Keeping a private list of avoided words and deciding your own next step", "Low-risk voluntary support bin"],
        ["Having a partner interrupt to guess and finish your word before you ask", "High-pressure uninvited step bin"],
      ],
    },
    check: {
      prompt:
        "Why is student assent—letting the learner decide whether, when, and with what support to try an avoided word—essential to fluency self-advocacy?",
      choices: [
        "Because only teachers and principals are allowed to choose which everyday vocabulary words a fifth-grade student uses in hallway chats",
        "Because putting a student under sudden spotlight pressure automatically erases every stutter and makes every sentence come out smooth",
        "Because learner choice builds genuine confidence and safety without shaming natural stuttering",
      ],
      correct: 2,
    },
    reteach:
      "Picture a personal Comfort Ladder drawn inside a closed folder that only you open when you choose. At the bottom step, you might simply notice a word or setting you dodge (using fictional examples or your own private list). One step higher, you name one thing that makes trying feel safer—like a quiet corner, a supportive buddy who gives full wait time, or a text/AAC backup right beside you. Trying a word voluntarily—whether it comes out bumpy, smooth, typed, or paired with a gesture—is always a win, and saying 'pass for today' is respected too.",
    transfer: {
      setting: "at the neighborhood library desk",
      prompt:
        "Fictional student Devon wants to check out a biography of 'Marie Curie', a title he avoided asking for last month. Which self-chosen plan helps Devon feel supported at the library desk?",
      choices: [
        "Wait until five patrons line up behind him and shout the title across the busy check-out counter right away",
        "Visit during a quieter hour with the title written on a bookmark as backup, opting in at his own pace",
        "Pick a random sci-fi book so he avoids planning",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Reviewing a fictional classmate's reflection sheet, which entry fully shows identifying an avoided situation and picking a voluntary, supportive action with assent?",
      choices: [
        "Avoided word: 'photosynthesis' in lab. Voluntary plan: if I opt in Thursday, try it first with my buddy Lena using my card",
        "Avoided word: 'photosynthesis' in science lab. Plan: promise my teacher I will never stutter on any long vocabulary word for the rest of the year",
        "Avoided word: none listed on the sheet. Plan: let Lena speak all of my partner lab turns permanently without telling her what feels hard",
      ],
      correct: 0,
      rubric: {
        what: "identifying an avoided word or situation using private or fictional examples and choosing a voluntary low-risk support with assent",
        notYet:
          "Leaves avoided situations unexamined or selects a forced, high-pressure approach that ignores learner comfort and assent.",
        partly:
          "Identifies an avoided word or setting from an example, needing a cue to add a concrete low-risk support or voluntary assent condition.",
        yes: "Clearly identifies an avoided word or situation via fictional or private examples and selects a respectful, voluntary, low-risk support plan honoring full learner assent.",
      },
    },
  },

  "aivo.speech.5.plan-for-loud-events": {
    materials:
      "loud-event planning worksheet (Setup Change + Alternate Output + Post-Event Check), pre-printed communication cue cards, mini whiteboard or tablet, and an AAC board",
    teach:
      "Cheering gyms, crowded school carnivals, noisy cafeterias, and arcade hallways can make ordinary speaking feel exhausting—and shouting over loud noise strains your vocal folds without helping listeners hear clearly. Instead of forcing your voice, build a two-part loud-event backup plan ahead of time. Part 1 is a Setup Change: shift your environment by stepping away from speakers, moving face-to-face, or stepping to a quieter lobby edge. Part 2 is an Alternate Output: pick a non-shouting channel like a written card, typed tablet note, agreed hand gesture, or AAC screen. Afterward, record what worked so your next plan gets even stronger.",
    guided: {
      prompt:
        "Your fifth-grade class is attending a loud robotics tournament in the school gym, where buzzers and cheering echo off the bleachers. Which advance plan includes both a setup change and an alternate output?",
      choices: [
        "Sit directly underneath the main gym loudspeaker next to the scorekeeper and shout every pit-crew message at maximum volume",
        "Stay silent in the back row all afternoon",
        "Meet teammates by the quieter doorway and share pit-crew notes on a mini whiteboard or tablet",
      ],
      correct: 2,
      hint: "Look for one change to WHERE or HOW you position yourself AND one non-shouting way to deliver your message.",
    },
    practice: {
      prompt:
        "At a bustling community bowling alley, crashing pins make Maya's throat feel tight whenever she tries to tell her dad which shoe size she needs. Which two-part backup protects her voice right away?",
      choices: [
        "Clear her throat repeatedly and yell over the music",
        "Step away from the loud lane edge and show 'Size 5 please' typed on a note card or phone screen",
        "Whisper softly from ten feet behind the bench",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Drag each loud-event communication move into either the Setup change bin or the Alternate output bin.",
      pairs: [
        ["Stepping into the quieter hallway alcove before talking", "Setup change bin"],
        ["Holding up a pre-written index card showing your snack choice", "Alternate output bin"],
        ["Turning face-to-face and moving closer to your partner", "Setup change bin"],
        ["Using an agreed hand sign or AAC screen display to ask for a break", "Alternate output bin"],
      ],
    },
    check: {
      prompt:
        "After a simulated noisy cafeteria practice, Diego logs: 'Moving away from the dish-return window helped a lot, and tapping my tablet display worked cleanly across the table.' Why is reporting what worked part of vocal-care planning?",
      choices: [
        "It shows which setup change and backup channel reliably protect his voice for future noisy events",
        "It proves that once a single simulated lunch trial goes well, he will never need any backup cards at future crowded assemblies",
        "It replaces the need to check seating locations or bring communication tools whenever background noise increases later in the year",
      ],
      correct: 0,
    },
    reteach:
      "Remember the two-pocket Space-plus-Backup checklist whenever an upcoming event looks noisy. Pocket 1 (Space) asks: how can I cut down background noise between me and my partner—by moving closer, stepping out of a crowd, or facing them directly? Pocket 2 (Backup) asks: what quiet channel can carry my message without forcing my throat—like a typed screen, a small note card, an AAC symbol, or an agreed signal? Once the event or practice trial ends, jot one honest line about what helped and what you would adjust next time.",
    transfer: {
      setting: "at an outdoor track meet",
      prompt:
        "Before an outdoor track meet with cheering crowds and whistle blasts, you need a way to check in with your coach about water breaks and lane numbers. Which loud-event plan fits best?",
      choices: [
        "Stand on the far side of the grassy infield and yell your lane question straight across the track while the starter's whistle blows",
        "Wait until the meet ends to ask for water",
        "Meet beside the quieter equipment tent and use a lane card plus an agreed water hand sign",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Preparing for a crowded fifth-grade science fair in the multipurpose room, which complete entry shows a setup change, an alternate output, and a useful follow-up check?",
      choices: [
        "Talk twice as loudly across the aisle and sip soda later",
        "Stand facing visitors near your table, keep bold summary cards or AAC ready, and note afterward what worked cleanly",
        "Turn up background music at your booth and skip checking vocal comfort",
      ],
      correct: 1,
      rubric: {
        what: "planning one setup change and one alternate output for a loud event and recording what worked after a trial",
        notYet:
          "Relies on shouting over loud noise or omits either a setup adjustment or a non-shouting communication backup.",
        partly:
          "Identifies either a setup change or an alternate output for a noisy event, needing a prompt to include both halves or a post-trial reflection.",
        yes: "Plans a concrete setup change and an alternate communication output for a chosen loud event and accurately reports what worked after practice or simulation.",
      },
    },
  },

  "aivo.speech.5.speed-up-messages": {
    materials:
      "a practice AAC layout with single-word core pages, a Stored Phrases bar, a keyboard with word prediction, and a selection-count tally sheet",
    stimulus:
      "Mock AAC Selection Comparison Board\n• Single-word build: 'I' (1) + 'have' (1) + 'a' (1) + 'question' (1) + 'about' (1) = 5 selections.\n• Stored phrase button on Home: 'I have a question about' = 1 selection (saves 4 selections).\n• Full letter spelling: 'f-r-a-c-t-i-o-n' = 8 selections.\n• Word prediction: 'f-r-a' (3) + select 'fraction' (1) = 4 selections (saves 4 selections).\nMeaning Rule: Always read the message preview before sending so a look-alike predicted word never slips in.",
    teach:
      "Building full fifth-grade sentences on an AAC device or keyboard can take many taps or switch hits—and saving selections helps conserve your energy, all at your own unhurried pace. Two helpful tools cut down extra selections without changing what you want to say: Stored Phrases bundle frequent everyday chunks like 'I have a question about' into a single button, and Word Prediction lets you type just the first few letters of a long word like 'fraction' and choose the complete word from the suggestion bar. Always check the message preview before sending so you know the shortcut kept your exact intended meaning.",
    guided: {
      prompt:
        "You want to send the classroom message 'Can you repeat that please'. Building it word by word takes 5 selections, whereas your Home bar has one stored phrase button for 'Can you repeat that please' (1 selection). How does the stored phrase help?",
      choices: [
        "It sends the identical five-word request in 1 selection instead of 5, saving 4 selections",
        "It changes your request into a different question using 9 taps",
        "It permanently removes your single-word core buttons from the Home page so you cannot build custom sentences later",
      ],
      correct: 0,
      hint: "Compare 1 selection to 5 selections (5 minus 1) and verify whether the meaning stayed identical.",
    },
    practice: {
      prompt:
        "During a science unit on circuits, you want to type the 11-letter word 'electricity'. If you type 'e-l-e' (3 selections) and select 'electricity' from the prediction bar (1 selection), how many selections did word prediction save compared with typing every letter?",
      choices: [
        "It used 14 selections, adding 3 extra taps",
        "It saved 2 selections, going from 11 down to 9",
        "It saved 7 selections, using 4 selections instead of spelling all 11 letters",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each AAC message-building choice into either the Saves selections with exact meaning bin or the Needs a meaning or setup check bin.",
      pairs: [
        ["Tapping one stored greeting button instead of four separate words", "Saves selections with exact meaning bin"],
        ["Choosing 'electric' from the prediction bar when you meant 'election'", "Needs a meaning or setup check bin"],
        ["Typing three letters and selecting the exact predicted science term", "Saves selections with exact meaning bin"],
        ["Opening four nested folders just to grab a word already sitting on Home", "Needs a meaning or setup check bin"],
      ],
    },
    check: {
      prompt:
        "For geography class, you intend to write 'desert' (a dry biome), type 'd-e-s', and the prediction bar displays 'dessert', 'desert', and 'design'. Why should you check the preview bar carefully before selecting?",
      choices: [
        "Because word prediction automatically locks in the longest vocabulary word on screen without letting the learner pick",
        "Because look-alike predicted words can alter your exact meaning if selected without checking",
        "Because fifth-grade geography terms cannot be entered accurately unless prediction stays switched off permanently",
      ],
      correct: 1,
    },
    reteach:
      "Think of AAC shortcuts like packing a neat supply pouch rather than carrying every pencil across the hallway one by one. There is never any time pressure—you are comparing selection counts at your own comfortable pace! Count the taps on both paths: Path A builds word by word or letter by letter; Path B uses one stored phrase or a few letters plus word prediction. Then glance at the message bar to verify the exact words match your thought—if a shortcut saves taps and keeps your exact meaning, it is a great tool for that moment.",
    transfer: {
      setting: "in the school computer lab",
      prompt:
        "In the computer lab, you want to ask 'Please check my work'. Typing it word by word takes 4 selections, while opening your Class Phrases folder (1 selection) and choosing 'Please check my work' (1 selection) takes 2 selections total. What does comparing both routes show?",
      choices: [
        "The stored-phrase route uses 2 selections instead of 4, saving 2 selections with exact meaning",
        "Opening a folder always costs more taps than 4 single words",
        "Both routes add up to 6 selections and accidentally change your lab request into a question about printer paper",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "You compare building 'I need more time' with 4 individual core buttons versus 1 stored phrase button on your Home bar. Which conclusion accurately applies both selection-count comparison and meaning verification?",
      choices: [
        "The stored phrase saves zero selections because both versions still display four written words inside the message window",
        "You should skip reading the message preview bar whenever you choose a stored phrase button from your Home screen",
        "The stored phrase cuts 4 selections to 1, and checking the preview verifies 'I need more time'",
      ],
      correct: 2,
      rubric: {
        what: "comparing selection counts between single-word builds and stored phrases or word prediction while verifying exact message meaning at an own pace",
        notYet:
          "Selects an inaccurate prediction without checking meaning or does not compare how many selections each AAC route uses.",
        partly:
          "Uses a stored phrase or prediction tool to lower selection counts, needing a reminder to double-check the exact meaning in the preview bar.",
        yes: "Builds an intended AAC message with and without a preferred shortcut at an own pace, accurately compares selection counts, and verifies exact message meaning.",
      },
    },
  },

  "aivo.speech.5.strategies-in-reports": {
    materials:
      "pre-report support menu cards (planned pause marks, phrase-starter strip, AAC/slide cues, gentle first-word start), lined note cards, and a post-report reflection slip",
    teach:
      "Sharing a short fifth-grade report works much more comfortably when you choose your own-pace access supports before you begin, rather than trying to invent a plan mid-sentence. Helpful pre-report tools include penciling calm pause marks between ideas on your note cards, keeping a phrase-starter strip handy, pre-loading tricky topic terms onto slides or an AAC bar, or requesting a small-group seated share. You stay in charge of using your tool whenever it helps—and afterward, pointing to one exact spot where it helped your message reach listeners shows you what to carry into future presentations.",
    guided: {
      prompt:
        "Before giving a three-fact report on desert tortoises to her small group, Priya wants a calm support ready in advance. Which pre-report setup prepares an own-pace access tool cleanly?",
      choices: [
        "Pencil pause slashes between facts on her note cards and set a tortoise diagram beside her",
        "Leave her note cards in her bag and recite without pauses",
        "Ask her table teammates to jump in and guess each tortoise fact aloud whenever she takes a brief pause between sentences",
      ],
      correct: 0,
      hint: "Look for a concrete support prepared ahead of time that lets Priya present at her own steady pace.",
    },
    practice: {
      prompt:
        "After sharing a short report on solar panels, Aria reflects: 'Using my bolded section header card right before explaining battery storage gave me a calm pause and helped classmates track the shift.' What makes Aria's reflection strong?",
      choices: [
        "It grades her spoken voice as smooth from start to finish",
        "It tells every classmate to copy her exact yellow card color",
        "It pinpoints one specific spot where her pre-chosen tool helped the group follow her message",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each presentation habit into either the Planned own-pace support bin or the Unplanned pressure habit bin.",
      pairs: [
        ["Drawing pause slashes between sections on note cards ahead of time", "Planned own-pace support bin"],
        ["Trying to pack all three facts into one single breathless burst", "Unplanned pressure habit bin"],
        ["Pre-loading tricky science terms onto an AAC or visual display strip", "Planned own-pace support bin"],
        ["Skipping your closing fact just to leave the front of the room sooner", "Unplanned pressure habit bin"],
      ],
    },
    check: {
      prompt:
        "Why does picking an access support before a report—and deciding when it feels helpful during delivery—work better than waiting until you feel tense in front of the group?",
      choices: [
        "Having a familiar tool ready frees your focus to share ideas clearly at your own pace",
        "Pre-planning a phrase card or visual cue guarantees nobody in the audience will ever raise a hand with a follow-up question",
        "Selecting an access tool ahead of time means you must double the length of your report and read from three separate binders",
      ],
      correct: 0,
    },
    reteach:
      "Think of a pre-report check like a stage manager setting props before the curtain opens: everything you want is already in reach before the first sentence begins. Step 1: Pick one own-pace tool that fits you—pause marks on note cards, a calm opening phrase card, or AAC/visual term cues. Step 2: Share your organized points at a steady rhythm, using the tool whenever it feels helpful. Step 3: Afterward, name one exact place where that tool helped your audience catch an idea.",
    transfer: {
      setting: "at the fifth-grade book talk",
      prompt:
        "Before recommending a mystery novel to four peers at the library book table, Noah wants to prepare an access support for the character names and plot setup. Which choice fits best?",
      choices: [
        "Skip naming the characters so the talk ends right away",
        "Put the character names and a pause cue on a bookmark card, then note afterward how it helped peers follow",
        "Turn his shoulders away from the library table and read the entire back-cover publisher blurb aloud in a low continuous murmur",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "You are preparing a short report on how local arch bridges hold heavy traffic. Which plan-and-reflection pair fully demonstrates choosing an own-pace tool beforehand and noticing where it helped?",
      choices: [
        "Skip planning ahead and assume reports require zero pauses",
        "Write a four-page essay with no breaks and skip reflecting afterward",
        "Pre-load 'keystone' and 'compression' on a card with pause marks, share at your pace, and note that pausing before 'compression' helped listeners",
      ],
      correct: 2,
      rubric: {
        what: "selecting an own-pace access strategy before a short report, using it as helpful, and identifying one place it helped the message reach the group",
        notYet:
          "Starts a report without preparing an access support or skips identifying how any tool supported audience understanding.",
        partly:
          "Chooses a helpful own-pace tool before presenting, needing a prompt afterward to point out one place it helped listeners follow.",
        yes: "Selects an own-pace support before presenting, shares a coherent report using the tool as helpful, and identifies a specific spot where it helped the group grasp the message.",
      },
    },
  },

  "aivo.speech.5.targets-in-conversation": {
    materials:
      "hobby topic cards, target-sound word strips (/r/, /s/, /l/, /θ/), turn-tracking tokens, repair-cue cards (context clue, spelling, text/AAC), and an AAC board",
    targetPhonemes: ["/r/", "/s/", "/l/", "/θ/"],
    teach:
      "Noticing a target sound in one isolated flashcard is very different from tracking it across several real conversation turns! Start by picking a topic you actually enjoy—like biking, space, or camping—and selecting three topic words that carry your chosen sound, such as 'orbit', 'rover', and 'crater' for /r/, or 'helmet', 'pedal', and 'trail' for /l/. Across several self-paced turns, you can identify and weave in those words through text, AAC, or optional speech practice with your SLP. Whenever a partner hears a different word by mistake, a calm listener-check repair (giving a brief context clue, spelling it, or showing text/AAC) keeps your conversation moving smoothly.",
    guided: {
      prompt:
        "Sam chooses the /l/ sound and picks 'weekend camping' as his conversation topic. Which trio of words fits both his camping topic AND his chosen /l/ target sound?",
      choices: [
        "Tent, stove, and map",
        "Lantern, trail, and lake",
        "Electric guitar, ringed planet, and yellow deep-sea submarine",
      ],
      correct: 1,
      hint: "Check that every word in the set connects to camping AND actually contains the /l/ sound.",
    },
    practice: {
      prompt:
        "During turn three of a woodworking chat using your chosen /θ/ ('th') words ('thick', 'thumb', 'smooth'), your partner asks, 'Wait—why do you need a sink board?' after hearing 'sink' instead of 'thick'. Which conversational repair clarifies your word cleanly?",
      choices: [
        "Clarify via speech, text, or AAC: 'Thick—t-h-i-c-k—like a sturdy heavy plank' and check they got it",
        "Switch the whole chat over to kitchen sinks instead",
        "Repeat the word silently to yourself and move on",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Drag each conversation word into the target-sound bin (/r/, /l/, or /θ/) that matches the target sound it contains.",
      pairs: [
        ["orbit", "Contains /r/ sound bin"],
        ["helmet", "Contains /l/ sound bin"],
        ["moth", "Contains /θ/ (th) sound bin"],
        ["river", "Contains /r/ sound bin"],
      ],
    },
    check: {
      prompt:
        "Why is checking one listener interpretation—such as confirming whether a partner understood 'lake' versus 'rake'—a core part of using target words across conversation turns?",
      choices: [
        "Because fifth-grade conversations are scored strictly by counting the total number of words spoken during each classroom minute",
        "Because confirming your partner got the intended word builds real-world repair skills",
        "Because partners are supposed to stay silent and never ask clarifying questions even when a word sounds confusing in context",
      ],
      correct: 1,
    },
    reteach:
      "Think of a multi-turn conversation like trading passes with a teammate rather than reciting words alone at a wall. Set three topic cards matching your chosen sound right beside you or on your AAC screen—for instance, 'castle', 'piece', and 'defense' for /s/ during a chess chat. Across turns 1, 2, and 3, weave one chosen word into a real comment at your own pace (via text, AAC, or optional SLP speech practice), and check once that your partner caught the exact word—using context or spelling right away if a repair helps.",
    transfer: {
      setting: "at the afternoon chess club",
      prompt:
        "Chatting at chess club with /s/ target words ('castle', 'piece', 'defense'), your partner thinks you meant 'peace' instead of 'piece' when you say you protected a chess piece. Which response handles both the target word and the repair?",
      choices: [
        "Fold up the chess board and stop talking early",
        "Cross all three /s/ words off your hobby strip and avoid mentioning chess moves or pieces during your remaining turns",
        "Clarify via speech, text, or AAC: 'Chess piece—p-i-e-c-e—my knight on defense' and verify",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "You plan a four-turn robotics conversation tracking three /r/ words: 'robot', 'wire', and 'gear'. Which sequence shows full mastery across turns plus a calm listener check?",
      choices: [
        "Weave 'robot', 'wire', and 'gear' across separate turns via chosen mode and repair if 'wire' is misheard as 'wear'",
        "Recite 'robot, wire, gear' straight down the list during turn one, then stop tracking sounds or checking listener understanding afterward",
        "Swap all three robotics words for 'bot', 'plug', and 'wheel' so no /r/ target sound appears anywhere in your four-turn chat",
      ],
      correct: 0,
      rubric: {
        what: "tracking chosen target-sound words across several self-paced conversation turns and checking or repairing one listener interpretation",
        notYet:
          "Lists isolated words outside real turns or leaves a partner's mistaken interpretation unrepaired.",
        partly:
          "Uses chosen target-sound words in one or two turns via preferred mode, needing a cue to track across multiple turns or verify a listener's interpretation.",
        yes: "Consistently tracks selected target-sound words across multiple self-paced conversation turns via text, AAC, or optional SLP practice and smoothly verifies or repairs a listener interpretation.",
      },
    },
  },

  "aivo.speech.5.vary-pitch-loudness": {
    materials:
      "two-color highlighters, short presentation script cards, visual emphasis icons (Pause Beat, Gentle Pitch Lift, Bold Card, AAC Chime), and a partner check-in slip",
    stimulus:
      "Class Announcement Script — Pollinator Showcase\n\"Our class pollinator showcase opens Thursday at 2:00 PM in Room 204. Please bring your labeled observation chart so visitors can compare native bees with honeybees. Do not touch the glass hive panel while the bees are active.\"",
    teach:
      "When an entire presentation is delivered with zero contrast—no pause, no vocal lift, and no visual cue—listeners have to guess which facts truly matter. You can spotlight two essential details comfortably without shouting or straining your voice! Try pairing a short pause beat right before a key fact with a gentle pitch lift or slightly firmer loudness, triggering an AAC emphasis chime, or pointing to a bolded visual card on your desk or slide. Afterward, asking an audience partner which detail stood out confirms whether your emphasis cue actually landed.",
    guided: {
      prompt:
        "Review the Pollinator Showcase announcement above. Which two details most need clear emphasis so visitors arrive at the right spot and stay safe?",
      choices: [
        "The words 'our class' and the word 'with'",
        "The polite opening word 'please' in sentence two and the everyday time connector 'while' near the end of sentence three",
        "'Thursday at 2:00 PM in Room 204' and 'Do not touch the glass hive panel'",
      ],
      correct: 2,
      hint: "Ask which two facts would cause real trouble if an audience member missed them.",
    },
    practice: {
      prompt:
        "During a brief science update, Leo wants classmates to catch the safety reminder 'Do not touch the glass hive panel' without yelling across the classroom. Which emphasis strategy highlights that point comfortably?",
      choices: [
        "Shout the entire three-sentence update at maximum volume",
        "Pause a beat before the rule, use steady vocal lift or an AAC chime, and hold up a bold warning card",
        "Murmur the safety rule softly while looking at the floor",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Drag each presentation delivery choice into either the Highlights a key point comfortably bin or the Hides or strains the key point bin.",
      pairs: [
        ["Pausing briefly before stating the room number and time", "Highlights a key point comfortably bin"],
        ["Yelling every word of the announcement at top volume", "Hides or strains the key point bin"],
        ["Pointing to a bolded visual cue card while using an AAC chime", "Highlights a key point comfortably bin"],
        ["Rushing through the safety rule in a flat unbroken stream with no visual cue", "Hides or strains the key point bin"],
      ],
    },
    check: {
      prompt:
        "Right after practicing his weather-club presentation, Jonah asks his partner, 'Which two facts jumped out most to you?' Why does checking audience recall strengthen emphasis skills?",
      choices: [
        "It helps Jonah adjust his delivery until every sentence sounds completely flat and identical from start to finish",
        "It lets Jonah mark down a partner who missed a minor filler word even when they remembered both main weather facts",
        "It confirms whether his pitch, pause, AAC, or visual cues drew attention to the intended points",
      ],
      correct: 2,
    },
    reteach:
      "Imagine looking at a poster where every single word is printed in pale gray—nothing catches your eye! Emphasis works like a bright yellow highlighter for ears and eyes. Pick only two vital details in a short presentation (highlighting every word hides what matters), mark them with a comfortable vocal shift, a brief pause, an AAC chime, or a bold display card, and ask one listener afterward which detail stuck with them.",
    transfer: {
      setting: "during morning student council news",
      prompt:
        "You are sharing a 3-sentence student-council update about Friday's battery-recycling drop-off at the front office. Which approach marks the two key points comfortably and checks listener uptake?",
      choices: [
        "Mark 'Friday morning' and 'front office bin' with a pause plus bold cards or AAC chime, then ask a peer what stuck",
        "Print every word on the slide in huge flashing letters and read all three sentences straight through with zero pauses or checks",
        "Skip naming the collection day to keep the update short",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Preparing a short fifth-grade museum trip reminder ('Buses board at 8:15 AM sharp; pack a reusable lunch bag with your name on it'), which full plan demonstrates marking key points and verifying audience takeaway?",
      choices: [
        "Read the reminder in one flat whisper with no cards or check",
        "Highlight '8:15 AM' and 'labeled reusable lunch bag' via vocal lift, AAC chime, or bold cards, then check partner recall",
        "Repeat only the word 'museum' loudly and leave the time unmarked",
      ],
      correct: 1,
      rubric: {
        what: "highlighting two important presentation details with comfortable vocal, AAC, text, or visual emphasis and checking audience notice",
        notYet:
          "Delivers every line without emphasis cues or uses vocal straining/shouting without checking what an audience member noticed.",
        partly:
          "Marks one key detail comfortably via vocal or visual/AAC cue, needing a reminder to highlight a second detail or check audience recall.",
        yes: "Comfortably highlights two key presentation details using pitch/loudness shift, pauses, AAC emphasis, text, or visual cues and checks which details a listener noticed.",
      },
    },
  },

  "ccss.ela.5.sl.1": {
    materials:
      "source-detail cards, discussion bridge frames ('Building on...', 'Our source shows...', 'Could we test...?'), turn tokens, and an AAC or typing board",
    stimulus:
      "Grade 5 Source Brief — Courtyard Rain Barrel\n\"Our school rain barrel collects 55 gallons per storm, enough to water all six raised herb beds twice without tap water.\"\nDiscussion Excerpt:\n• Priya: \"Last month our hose bill jumped because we watered at noon when heat evaporated half the water.\"\n• Marcus: \"Wait—what if we keep watering at noon so recess monitors can supervise?\"",
    teach:
      "Productive fifth-grade discussions do more than stack unrelated opinions in a row—they connect ideas so the group actually moves toward a conclusion. Whether you are working with one partner, a table team, or the whole class, try linking three pieces in one turn: respond directly to a peer's viewpoint, bring in a real detail from the source material, and add a focused question or concrete example that helps everyone decide the next step. Speaking, signing, typing, and AAC responses all move the conversation forward equally when they bridge a peer's point with solid source evidence.",
    guided: {
      prompt:
        "In the courtyard watering discussion above, which turn best combines the rain-barrel source detail with Priya's and Marcus's views to move the group toward a decision?",
      choices: [
        "Mention your uncle's blue backyard rain barrel from last spring",
        "Repeat Priya's exact remark about last month's high hose bill word for word while leaving Marcus's question about adult supervision unaddressed",
        "Link Priya's noon-evaporation point and the 55-gallon rain barrel, then ask Marcus if morning helpers could supervise",
      ],
      correct: 2,
      hint: "Look for the contribution that responds to a classmate, cites the 55-gallon source fact, and proposes a forward-moving question or step.",
    },
    practice: {
      prompt:
        "In a paired science discussion, Elena argues that darker roof shingles absorb more summer heat. Which response builds directly on Elena's view with a source detail and advances the conversation?",
      choices: [
        "Linking to Elena, our lab table showed black paper rose 9°F higher—should we test a light roof next?",
        "Mention that you forgot your yellow raincoat on the bus yesterday",
        "Agree briefly that roof shingles come in neat colors and shapes",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each fifth-grade discussion comment into either the Moves the group toward a conclusion bin or the Stalls or sidetracks the talk bin.",
      pairs: [
        ["Linking Priya's evaporation point with the 55-gallon barrel fact to suggest morning watering", "Moves the group toward a conclusion bin"],
        ["Switching the topic to which soup recipe uses fresh basil", "Stalls or sidetracks the talk bin"],
        ["Asking Marcus whether an adult morning arrival helper could supervise watering", "Moves the group toward a conclusion bin"],
        ["Saying 'I agree with whoever goes last' without citing any fact or view", "Stalls or sidetracks the talk bin"],
      ],
    },
    check: {
      prompt:
        "Why does addressing Marcus's supervision concern while referencing the 55-gallon source fact move the courtyard discussion closer to a workable conclusion?",
      choices: [
        "Because ignoring a classmate's practical safety worry pushes them to stop participating so the remaining speakers finish early",
        "Because pairing water-saving evidence with Marcus's supervision concern opens a shared solution",
        "Because reading source numbers aloud twice automatically overrules every other classmate's point in a group debate",
      ],
      correct: 1,
    },
    reteach:
      "Keep a three-part Bridge-Source-Next-Step strip beside your notebook or AAC screen. Step 1 (Bridge): name a classmate's point so they know you heard them ('Responding to Marcus's supervision question...'). Step 2 (Source): add one concrete fact from the reading or data ('...our source shows the barrel holds 55 gallons...'). Step 3 (Next Step): offer an example or focused question that unlocks a decision ('...what if fifth-grade morning safety patrols pair with a teacher?').",
    transfer: {
      setting: "in the fifth-grade reading circle",
      prompt:
        "In book club, Maya says the main character acted recklessly by sailing alone, while Leo says she was brave. You remember page 42 states she packed spare oars, a life vest, and a weather chart. Which turn moves the reading circle forward?",
      choices: [
        "Cite the page-42 safety gear to Maya and Leo, and ask if that prep changes how we judge her risk",
        "Tell the circle you usually prefer reading space-exploration novels instead of coastal sailing stories during independent reading time",
        "Re-read the opening sentence of chapter one again",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "During a teacher-led civic discussion on adding bike racks, a school survey shows 42 students would bike if racks were covered, and a classmate worries covered racks might block the narrow front walkway. Which contribution best advances the group?",
      choices: [
        "Insist that the 42-student survey settles the debate immediately and that covered racks must go directly across the front doors",
        "Describe your cousin's new silver mountain bike and helmet decals for two minutes without addressing the walkway or survey",
        "Honor the walkway concern, cite the 42-student survey, and ask if the wider side fence fits covered racks",
      ],
      correct: 2,
      rubric: {
        what: "combining a source detail with a peer's view and adding an example or question that moves a discussion forward",
        notYet:
          "Shares an off-topic comment or states an opinion without linking to source material or another participant's point.",
        partly:
          "References either a source fact or a peer's idea, needing a reminder to connect both and offer a forward-moving question or example.",
        yes: "Consistently connects a source-linked detail directly to another participant's view and contributes an example or question that advances the discussion via preferred mode.",
      },
    },
  },

  "ccss.ela.5.sl.1a": {
    materials:
      "assigned reading packet, two-column Source vs. Background prep card, highlighters, and an AAC or text response board",
    stimulus:
      "Assigned Reading Note — Urban Tree Canopy\n\"City measurements show shaded streets average 7°F cooler in July than unshaded blocks, and young saplings need weekly watering during their first two summers.\"\nGroup Claim:\n• Owen: \"Planting twenty saplings along Maple Street will cool the sidewalk immediately this week with zero extra maintenance.\"",
    teach:
      "Arriving prepared for a fifth-grade discussion means using both the assigned material AND your relevant background knowledge—while clearly keeping track of which source each fact came from. When a classmate makes a bold claim like Owen's, test it fairly: notice which piece the reading supports (trees really do cool shaded streets by an average of 7°F) and where the claim goes too far (the reading notes weekly watering for two summers, and background knowledge tells us tiny saplings need years before casting wide shade). Naming both sources openly helps the group refine sweeping claims into accurate conclusions.",
    guided: {
      prompt:
        "Using the Urban Tree Canopy reading note above, how does the assigned material both support and limit Owen's claim about Maple Street?",
      choices: [
        "It backs 7°F shade cooling, yet limits 'zero maintenance' since saplings need weekly watering",
        "It confirms twenty saplings need zero care near sidewalks",
        "It reports that tree-lined city blocks measure 7°F warmer in July than wide-open sunny parking lots without shade",
      ],
      correct: 0,
      hint: "Check both halves of the assigned note: what backs Owen's cooling idea, and what challenges 'zero extra maintenance'?",
    },
    practice: {
      prompt:
        "Which prepared discussion turn clearly separates the assigned Urban Tree Canopy note from personal background knowledge to test Owen's 'cool immediately this week' claim?",
      choices: [
        "Agree broadly that neighborhood trees look nice along Maple Street",
        "Note the reading confirms 7°F shade cooling, while personal experience shows tiny saplings take years to cast wide shade",
        "Claim your backyard oak appeared in the city report",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each clue from the Maple Street tree discussion into either the Assigned reading material bin or the Personal background knowledge bin.",
      pairs: [
        ["City data reports shaded streets average 7°F cooler in July", "Assigned reading material bin"],
        ["Last summer our family's young oak only cast a tiny circle of shade", "Personal background knowledge bin"],
        ["The handout states saplings need weekly watering for two summers", "Assigned reading material bin"],
        ["I have felt sunny concrete stay hot even beside narrow newly planted bushes", "Personal background knowledge bin"],
      ],
    },
    check: {
      prompt:
        "Why is distinguishing between 'what the assigned reading states' and 'what I already know from experience' important when weighing a group claim?",
      choices: [
        "Because personal background knowledge is strictly banned from every fifth-grade classroom discussion across all subjects",
        "Because blending both sources together without labels makes an opinion sound longer and harder for teammates to verify",
        "Because peers can verify shared text facts while seeing how background knowledge adds real-world limits",
      ],
      correct: 2,
    },
    reteach:
      "Prepare for discussion with a simple two-column Text-plus-World card. In Column 1 (Assigned Text), jot exact numbers, rules, or findings straight from the required reading. In Column 2 (What I Know), jot one relevant real-world observation or prior lesson fact. When a classmate states a big claim, check where Column 1 backs it up, where Column 1 or Column 2 pushes back, and tag each clue out loud or via text/AAC ('From our reading...' / 'From my own experience...').",
    transfer: {
      setting: "in a science lab debrief",
      prompt:
        "Your assigned thermal-energy handout states that vacuum-walled steel bottles slow heat loss for up to 6 hours. A teammate claims, 'A steel bottle keeps soup boiling hot forever, even left open.' Which prepared response uses and distinguishes both sources?",
      choices: [
        "Agree with your teammate that shiny steel traps boiling heat permanently regardless of whether the insulated lid stays screwed on",
        "Cite the handout's 6-hour limit and add from lunchbox experience that an open lid lets steam escape",
        "Quote your lunchbox experience as part of the handout",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "An assigned social-studies passage explains that canal locks lift barges uphill using gravity-fed water gates, and a peer claims locks let cargo ships glide uphill without pausing. Which response best weighs the claim using clearly distinguished prepared and background evidence?",
      choices: [
        "Cite the passage's water-gate lift, then add from science tank knowledge that filling chambers forces ships to pause",
        "Disagree without citing the passage or how chambers fill",
        "Say the assigned passage covered only wooden bridges",
      ],
      correct: 0,
      rubric: {
        what: "using prepared assigned material and background knowledge—while distinguishing the two sources—to evaluate what supports or limits a group claim",
        notYet:
          "Accepts or rejects a group claim without drawing on assigned reading notes or distinguishing text facts from personal background knowledge.",
        partly:
          "Uses either assigned material or background knowledge to question a claim, needing a cue to include both or clearly identify which source each detail came from.",
        yes: "Uses both prepared assigned material and relevant background knowledge, clearly distinguishing the two sources, to show what supports, limits, or complicates a group claim via preferred mode.",
      },
    },
  },

  "ccss.ela.5.sl.1b": {
    materials:
      "accessible role badge cards (Turn Tracker, Evidence Recorder, Topic Keeper, Summarizer), agreed group-rules chart, wait-time signal cards, and a two-line Handoff Clipboard",
    teach:
      "Group discussions stay fair and productive when everyone follows agreed norms and carries out an accessible assigned role. Whether your role is Turn Tracker (protecting wait time for peers who pause, sign, or build AAC messages), Evidence Recorder (logging key facts and page numbers on a shared board), Topic Keeper (guiding side tangents kindly back to the prompt), or Summarizer, every role can be done through speech, writing, cards, or AAC. When roles rotate or a teammate takes over, a clear handoff—stating what is finished and what comes next—lets the next person keep the group moving without losing track.",
    guided: {
      prompt:
        "You are assigned Turn Tracker under your group's agreed rules, which include full wait time for AAC and thoughtful pauses. While Mateo is halfway through assembling an AAC response, another teammate starts jumping in. Which move fulfills your role?",
      choices: [
        "Tell Mateo to clear his bar so the next speaker goes",
        "Show the Wait-Time card and note, 'Mateo is finishing his turn—let's wait for him'",
        "Quietly hand your Turn Tracker badge across the table to another classmate without saying why or checking the turn order",
      ],
      correct: 1,
      hint: "Remember what the Turn Tracker protects under agreed group norms: fair turns and unhurried wait time for every mode.",
    },
    practice: {
      prompt:
        "Halfway through a two-day watershed project, your Evidence Recorder role rotates to Priya. Which handoff message lets Priya continue the work smoothly?",
      choices: [
        "Slide a blank note over and wish Priya luck tomorrow",
        "Lock the group's chart paper inside your hallway locker",
        "Pass the labeled chart noting: 'Logged two page-14 runoff facts; next find one page-16 filter example'",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Drag each group-discussion action into the assigned accessible role bin that matches it.",
      pairs: [
        ["Placing a wait-time token while a peer types an AAC turn", "Turn Tracker bin"],
        ["Writing page numbers beside each verified fact on the group chart", "Evidence Recorder bin"],
        ["Gently guiding the team back from weekend stories to the science prompt", "Topic Keeper bin"],
        ["Checking off turn cards so quieter members get invited in", "Turn Tracker bin"],
      ],
    },
    check: {
      prompt:
        "Why does making a clear two-part handoff ('Done so far / Up next') matter whenever a group role shifts to a new classmate?",
      choices: [
        "It prevents lost progress and shows the incoming teammate exactly where to pick up",
        "It excuses the outgoing role holder from following any of the group's agreed discussion routines for the rest of the week",
        "It guarantees the team will never need to check its turn rules or shared evidence chart again during the project",
      ],
      correct: 0,
    },
    reteach:
      "Think of your group role like a classroom job clipboard passed neatly between shifts. Step 1: Check your role card so you know your one main responsibility (protecting fair turns, recording evidence, keeping focus, or summarizing). Step 2: Use your team's agreed signals—like raising a Turn Card or waiting calmly while a teammate types or signs. Step 3: Before rotating out, fill in two crisp lines on the Handoff Clipboard: what we completed and the exact next task waiting for the new role holder.",
    transfer: {
      setting: "during student newspaper planning",
      prompt:
        "You serve as Topic Keeper for a fifth-grade newspaper layout meeting, and after ten minutes the group drifts into debating favorite video games right before you rotate out to Sam. Which action fulfills both your role and the handoff?",
      choices: [
        "Join the game debate and walk out when the bell rings",
        "Scold your classmates harshly for drifting off topic and cross out all of their front-page article drafts with a red marker",
        "Use the focus cue to pick the front-page photo, then brief Sam: 'Headlines set; caption is next'",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Assigned the Summarizer role during a small-group history debate, you need to follow agreed turn rules, carry out your role via preferred mode, and hand off to Jordan for round two. Which set of actions meets every criterion?",
      choices: [
        "Interrupt both speakers mid-sentence to share your personal vote on the debate topic and leave zero recap notes for Jordan",
        "Wait for the pause cue, recap both sides via chosen mode, and hand Jordan the chart marking round two's prompt",
        "Copy only the first names of your teammates onto notebook paper and let Jordan guess the debate topic from scratch",
      ],
      correct: 1,
      rubric: {
        what: "following agreed discussion routines, completing an assigned accessible role, and making a clear handoff to the next group member",
        notYet:
          "Steps outside agreed turn routines, leaves the assigned role unfinished, or passes the role without indicating current progress.",
        partly:
          "Performs the assigned role within group rules, needing a cue to deliver a clear handoff telling the next member what comes next.",
        yes: "Consistently follows agreed discussion routines, completes an assigned accessible role via preferred mode, and makes a clear handoff so a teammate can continue smoothly.",
      },
    },
  },

  "ccss.ela.5.sl.1c": {
    materials:
      "question-and-link sentence strips, peer-idea sticky notes, evidence fact cards, and an AAC or keyboard board",
    stimulus:
      "Class Discussion Snippet — Extending Morning Library Hours\n• Nadia: \"Opening the school library 30 minutes before homeroom would help students who wait outside in winter.\"\n• Toby: \"True, though we would need a supervising adult or trained fifth-grade desk helper so books stay organized.\"",
    teach:
      "Asking sharp, specific questions—and giving focused answers—keeps a fifth-grade discussion digging deeper instead of spinning in circles. One of the strongest discussion moves is the Link-Two-Plus-One follow-up: connect two ideas teammates have already shared, and contribute one new pertinent fact, example, or specific question. In the library discussion above, linking Nadia's winter-arrival need with Toby's supervision point and adding a fresh fact about morning parent volunteers moves everyone past simple yes-or-no opinions into concrete problem-solving.",
    guided: {
      prompt:
        "Review Nadia's and Toby's remarks about morning library hours above. Which follow-up comment connects BOTH peers' ideas AND adds a pertinent new fact or example?",
      choices: [
        "Linking Nadia's winter wait and Toby's staffing point, two PTA parents already arrive at 7:30 AM—could they help?",
        "Mention that you checked out a thick fantasy graphic novel last Friday afternoon without referencing winter arrival or library supervision",
        "Ask if anyone prefers snow days over rainy mornings",
      ],
      correct: 0,
      hint: "Look for a response that references BOTH Nadia's and Toby's points AND brings in a brand-new useful detail.",
    },
    practice: {
      prompt:
        "A classmate asks you a specific follow-up question during the library talk: 'How would early bus riders know the doors are open?' Which response directly answers the question while linking back and adding a helpful example?",
      choices: [
        "Guess that riders will figure it out and switch to lunch menus",
        "Link to Nadia's early arrivals: post a bright OPEN door sign and announce it on Monday's morning slides",
        "Repeat Toby's shelf comment word for word without answering",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each follow-up contribution into either the Links prior ideas with new evidence bin or the Vague or off-track remark bin.",
      pairs: [
        ["Bridging Nadia's winter wait and Toby's staffing need by citing two 7:30 AM parent volunteers", "Links prior ideas with new evidence bin"],
        ["Saying 'Yeah, libraries are nice' without adding a question or fact", "Vague or off-track remark bin"],
        ["Asking how many return bins Toby's desk helper would need for Nadia's 30 early arrivals", "Links prior ideas with new evidence bin"],
        ["Changing the subject to ask who won yesterday's kickball game", "Vague or off-track remark bin"],
      ],
    },
    check: {
      prompt:
        "Why does asking 'Since Toby raised book organization and Nadia noted 30 early arrivals, would a two-bin return cart prevent shelf clutter?' advance the talk better than asking 'Any other thoughts?'",
      choices: [
        "It bridges two prior contributions and targets one specific practical detail to solve",
        "It closes down the circle immediately so no other classmate can contribute additional evidence or examples",
        "It sets aside both Nadia's and Toby's earlier ideas in order to launch a completely unrelated classroom topic",
      ],
      correct: 0,
    },
    reteach:
      "Use the Link-Two-Add-One sticky note before tapping AAC, typing, signing, or speaking your follow-up turn. Line 1 names Peer A's idea; Line 2 connects Peer B's idea; Line 3 adds one specific question, number, or real example that pushes the conversation ahead. When someone directs a specific question to you, answer that exact question first, then tie it back to what the group already discovered.",
    transfer: {
      setting: "in a school garden committee talk",
      prompt:
        "In garden club, Hana says a compost bin will enrich vegetable soil, while Omar worries food scraps might smell near the picnic tables. Which follow-up links both views and contributes a pertinent new fact?",
      choices: [
        "Ask Omar why he dislikes eating carrots from the beds",
        "Point out that the word 'compost' starts with the letter C without addressing either Hana's soil point or Omar's odor concern",
        "Bridge Hana's soil benefit and Omar's odor worry: our guide says layering dry leaves keeps compost odor-free",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "During a cafeteria food-waste discussion, Sam notes that whole apples often go untouched because lunch feels short, and Zoe asks whether a share-table basket is allowed. Which follow-up answers Zoe's specific question, connects Sam's point, and adds a relevant example?",
      choices: [
        "Reply that apples come in red or green varieties",
        "Answer Zoe that district rules allow whole fruit on chilled share trays, linking Sam's point to Oak School's basket",
        "Suggest skipping fruit waste to debate Friday's pizza toppings",
      ],
      correct: 1,
      rubric: {
        what: "asking and answering specific questions while linking two prior remarks and contributing new pertinent evidence",
        notYet:
          "Offers vague remarks, leaves specific questions unanswered, or skips connecting to prior group contributions.",
        partly:
          "Answers a specific question or links to one peer's point, needing a cue to connect two prior ideas and contribute a new fact or example.",
        yes: "Asks and answers specific questions cleanly, links follow-up remarks across prior contributions, and adds pertinent new facts or examples via preferred mode.",
      },
    },
  },

  "ccss.ela.5.sl.1d": {
    materials:
      "multi-contributor note cards, a Triangle Conclusion graphic organizer, highlighter tabs, and an AAC, typing, or speech response frame",
    stimulus:
      "Group Discussion Notes — Choosing a Fifth-Grade Fundraiser\n• Elena: \"A used-book swap costs $0 to start because families donate books they already finished.\"\n• Jamal: \"Last spring's bake sale raised $140, yet two classmates with nut allergies could not eat most items.\"\n• Keiko: \"Our principal approved the gym lobby next Thursday if cleanup takes under 20 minutes.\"",
    teach:
      "After several classmates share facts and constraints, a strong communicator steps back to review the key ideas and draw a conclusion that genuinely follows from them. Notice that a solid conclusion does not rely on just one voice—and it never invents wild claims nobody shared. Instead, you gather key points from more than one contributor, see how they fit together, and state your conclusion while marking exactly which peers' points support it. Looking at Elena's $0 startup cost, Jamal's allergy-inclusion concern, and Keiko's short cleanup window, all three clues fit together behind choosing the used-book swap.",
    guided: {
      prompt:
        "Review Elena's, Jamal's, and Keiko's fundraiser notes above. Which conclusion fits multiple contributors' points together and clearly marks what supports it?",
      choices: [
        "Run the bake sale again purely because Jamal recalled earning $140 last spring, setting aside both nut allergies and the 20-minute lobby cleanup window",
        "Pick the book swap: Elena noted $0 startup, Jamal flagged bake-sale allergies, and Keiko noted brief cleanup",
        "Assume nobody will visit a Thursday book swap",
      ],
      correct: 1,
      hint: "Find the conclusion that combines points from more than one peer and explicitly labels which notes back it up.",
    },
    practice: {
      prompt:
        "Why does the statement 'We should cancel every fundraiser for the rest of the school year' not follow logically from the three fundraiser notes above?",
      choices: [
        "Because Elena asked to cancel all fifth-grade events",
        "Because Keiko said the gym lobby is closed on Thursdays",
        "Because the notes point toward a low-cost, allergy-safe book swap rather than canceling",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each statement into either the Discussion point supporting the book swap bin or the Unsupported leap beyond the notes bin.",
      pairs: [
        ["Elena pointed out donated books keep startup costs at $0", "Discussion point supporting the book swap bin"],
        ["Everyone in fifth grade refuses to eat baked goods ever", "Unsupported leap beyond the notes bin"],
        ["Jamal noted a bake sale excluded classmates with nut allergies", "Discussion point supporting the book swap bin"],
        ["A book swap is guaranteed to earn exactly $900 in one hour", "Unsupported leap beyond the notes bin"],
      ],
    },
    check: {
      prompt:
        "In a pond-ecology talk, Leo notes the water grew unusually warm, Sara reports lawn fertilizer washed in after storms, and Ben points out fewer algae-eating snails remained. Which conclusion accurately synthesizes multiple contributors?",
      choices: [
        "Higher summer water temperatures have no relationship whatsoever to green algae multiplying across shallow school ponds",
        "Leo's warm water, Sara's fertilizer runoff, and Ben's drop in snails together explain the algae bloom",
        "Ben's lower snail count proves that storm runoff from nearby fertilized lawns never reaches neighborhood ponds",
      ],
      correct: 1,
    },
    reteach:
      "Draw a simple Triangle Conclusion map on paper or a tablet. Along the wide base, write two or three crisp key points gathered from different classmates (labeling each speaker's name). Draw arrows upward from every base point to the peak. At the peak, write one conclusion that truly follows from all those base clues together—and check that you can point back to each speaker whose detail supports your takeaway.",
    transfer: {
      setting: "after a robotics team debrief",
      prompt:
        "After three trial runs, Maya notes the heavy battery pack tipped the robot backward on the ramp, Owen reports wider rubber tires stopped slipping, and Lin adds the loose right sensor caused drift. Which conclusion synthesizes these contributions via text, speech, sign, or AAC?",
      choices: [
        "Keep Owen's wide tires, shift Maya's battery forward, and tighten Lin's sensor for straight climbs",
        "Remove the wide rubber tires since Owen tested on tile",
        "Repaint the robot's outer chassis bright orange first because none of those three trial notes changed how it drove up the ramp",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "In a social-studies town-hall discussion, Dev cites the modest park budget, Rosa highlights the need for a smooth paved loop usable by wheelchairs and strollers, and Tariq notes summer benches sit in harsh sun. Which summary-and-conclusion choice meets every criterion?",
      choices: [
        "Construct a multi-million-dollar water park because Rosa mentioned local families enjoy visiting the neighborhood park in summer",
        "Cancel all pathway paving and bench upgrades permanently so the town avoids spending any dollars on park access this year",
        "Linking Rosa's paved loop, Tariq's shade point, and Dev's budget, prioritize an accessible loop lined with shade trees",
      ],
      correct: 2,
      rubric: {
        what: "reviewing key points from multiple contributors and drawing a supported conclusion while marking which points back it",
        notYet:
          "Repeats a single remark without drawing a conclusion or jumps to an unsupported claim unconnected to the discussion.",
        partly:
          "Draws a reasonable conclusion from the discussion, needing a cue to link back to more than one contributor's specific supporting points.",
        yes: "Summarizes key ideas from multiple contributors, draws a logical conclusion that follows from them, and explicitly marks which points support it via preferred mode.",
      },
    },
  },

  "ccss.ela.5.sl.2": {
    materials:
      "read-aloud transcript with synchronized audio, accompanying numeric bar-chart card, a Keep-vs-Trim sorting mat, and an AAC or typing board",
    stimulus:
      "Read-Aloud & Visual Chart Excerpt — Monarch Migration\nAudio Text: \"Each autumn, eastern monarch butterflies travel up to 3,000 miles from northern North America to high-altitude oyamel fir forests in central Mexico, where cooler temperatures help them conserve energy until spring. Planting native milkweed along their route gives caterpillars their only food source. Fun fact: the monarch was named after a 17th-century European king.\"\nBar Chart — Local School Milkweed Patches Planted: 2023 = 14 patches | 2024 = 29 patches | 2025 = 46 patches.",
    teach:
      "When information arrives through a read-aloud paired with a visual graphic or numeric chart, summarizing means capturing the whole message concisely—not copying every interesting sentence! A sharp Grade 5 summary keeps two must-haves: the central idea and the essential supporting details (including the main trend from any chart or table). At the same time, you intentionally trim away fun side trivia that does not drive the main message, like the note about a 17th-century European king.",
    guided: {
      prompt:
        "Review the Monarch Migration read-aloud and milkweed chart above. Which short summary keeps the central idea and essential details across both formats while leaving out nonessential trivia?",
      choices: [
        "Monarch butterflies received their royal nickname from a 17th-century European king and happen to fly south toward mountain trees each autumn",
        "Schools planted 14, 29, and 46 patches unrelated to migration",
        "Monarchs migrate up to 3,000 miles to Mexican fir forests, backed by school milkweed growing from 14 to 46 patches",
      ],
      correct: 2,
      hint: "Check that the summary weaves together BOTH the migration/milkweed core message AND the growing chart trend—while skipping the king trivia.",
    },
    practice: {
      prompt:
        "Which single detail from the Monarch Migration source should be left OUT of a brief summary because it is interesting side trivia rather than an essential support?",
      choices: [
        "The fun fact that the monarch butterfly got its name from a 17th-century European king",
        "Monarchs travel 3,000 miles to Mexican fir forests",
        "Native milkweed is caterpillars' sole food source",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each piece of information from the Monarch Migration source into either the Keep for the summary bin or the Omit as nonessential trivia bin.",
      pairs: [
        ["Monarchs travel up to 3,000 miles to Mexican fir forests to conserve energy", "Keep for the summary bin"],
        ["The monarch name honors a 17th-century European king", "Omit as nonessential trivia bin"],
        ["Local school milkweed patches grew from 14 in 2023 to 46 in 2025", "Keep for the summary bin"],
        ["Orange-and-black wings are a popular choice on notebook decals", "Omit as nonessential trivia bin"],
      ],
    },
    check: {
      prompt:
        "When an informational talk combines a spoken read-aloud with a numeric bar chart, why should a listener include the chart's main trend in the summary?",
      choices: [
        "Because every single number printed on a bar graph must be recited in strict order instead of stating the big idea",
        "Because bar charts and numeric tables serve purely as colorful slide decoration that adds no real evidence to a talk",
        "Because the chart adds key quantitative support that strengthens the spoken central idea",
      ],
      correct: 2,
    },
    reteach:
      "Imagine packing a compact summary backpack with space for only three essentials: (1) the big central idea, (2) one or two core facts from the spoken or read-aloud text, and (3) the main takeaway from any accompanying chart, map, or table. Fun-fact souvenirs—like how a butterfly got its royal nickname—are enjoyable to hear, yet leaving them out keeps your summary focused, accurate, and easy for listeners to grasp.",
    transfer: {
      setting: "after a planetarium show",
      prompt:
        "A short planetarium clip explains that Mars rovers drill rock cores to search for ancient lakebed minerals, shows a chart comparing nighttime lows (-100°F) with midday highs (65°F), and jokes that the lead engineer loves blueberry bagels. Which summary best captures the whole message?",
      choices: [
        "The lead rover engineer eats blueberry bagels each day",
        "Mars rovers drill rock cores for ancient water clues across swings from -100°F to 65°F",
        "Midday Martian highs reach 65°F on the chart, proving astronauts can safely swim across open liquid Martian lakes today",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A read-aloud notes our school compost bins turn lunch scraps into rich garden soil, a table shows diverted scraps rose from 40 lbs in September to 95 lbs in November, and a caption mentions the bins are painted lime green. Which concise summary keeps the essentials and omits nonessential trivia?",
      choices: [
        "School composting turns lunch scraps into rich garden soil, with diverted scraps rising from 40 lbs in September to 95 in November",
        "Our cafeteria bought lime-green bins that match school jerseys",
        "Forty plus ninety-five equals 135, showing kids like apples",
      ],
      correct: 0,
      rubric: {
        what: "creating a concise multi-format summary retaining the central idea and essential details while omitting interesting nonessential trivia",
        notYet:
          "Copies minor trivia or focuses on one isolated detail while missing the central idea across spoken and visual sources.",
        partly:
          "Captures the central idea from one format, needing a cue to weave in the chart trend or trim an interesting-but-nonessential detail.",
        yes: "Produces a concise summary across read-aloud and visual/numeric formats that keeps the central idea and essential details while cleanly omitting nonessential trivia.",
      },
    },
  },

  "ccss.ela.5.sl.3": {
    materials:
      "speaker transcript with audio playback, two-column Claim-to-Support Map (Claim / Reason / Evidence), color-coded arrows, and an AAC or keyboard board",
    stimulus:
      "Speaker Excerpt — Why Our School Needs a Bike-Repair Stand\n• Claim 1: \"A simple bike-repair stand encourages more students to ride safely.\"\n  — Reason: \"Loose brakes and flat tires stop kids from biking all week.\"\n  — Evidence: \"In our fall safety check, 19 of 45 student bikes had under-inflated tires.\"\n• Claim 2: \"The stand will not strain the school budget.\"\n  — Reason: \"Local partners can cover startup parts.\"\n  — Evidence: \"Elm Street Bike Shop donated a $180 air pump and wrench set last Tuesday.\"",
    teach:
      "When a speaker makes a persuasive talk, they usually present two or more distinct claims—and careful listeners track exactly which reasons and evidence back up each claim. Keep the two kinds of support crisp in your mind: a Reason explains the general why behind a claim ('Local partners can cover startup parts'), whereas Evidence supplies a concrete, checkable fact, number, or real-world example ('Elm Street Bike Shop donated a $180 air pump and wrench set'). Mapping each claim separately prevents mixing up evidence from one point onto another.",
    guided: {
      prompt:
        "In the Bike-Repair Stand talk above, how does the detail '19 of 45 student bikes had under-inflated tires' function in the speaker's argument?",
      choices: [
        "It states a budget reason explaining extra store supplies",
        "It serves as numeric evidence backing Claim 1 about helping more students ride safely",
        "It introduces Claim 2 explaining why Elm Street Bike Shop visited the school last Tuesday afternoon",
      ],
      correct: 1,
      hint: "Notice the real count (19 of 45 bikes) and check whether tire air connects to safe riding (Claim 1) or school budget (Claim 2).",
    },
    practice: {
      prompt:
        "Looking at Claim 2 ('The stand will not strain the school budget'), which pair correctly distinguishes the speaker's reason from the speaker's evidence?",
      choices: [
        "Reason: local partners can cover startup parts; Evidence: Elm Street Bike Shop donated a $180 air pump and wrench set",
        "Reason: 19 of 45 bikes had low tires; Evidence: kids ride on Elm Street",
        "Reason: Elm Street Bike Shop donated tools; Evidence: loose brakes stop biking",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Drag each statement from the Bike-Repair Stand speech into the bin that identifies its role: Speaker's Claim, Supporting Reason, or Concrete Evidence.",
      pairs: [
        ["A simple bike-repair stand encourages more students to ride safely", "Speaker's Claim bin"],
        ["Local partners can cover startup parts", "Supporting Reason bin"],
        ["19 of 45 student bikes had under-inflated tires in the fall check", "Concrete Evidence bin"],
        ["Elm Street Bike Shop donated a $180 air pump and wrench set", "Concrete Evidence bin"],
      ],
    },
    check: {
      prompt:
        "A classmate places 'Elm Street Bike Shop donated a $180 air pump and wrench set' under Claim 1 ('encourages riding safely') instead of Claim 2 ('will not strain the school budget'). What is the best fix?",
      choices: [
        "Erase Claim 2 from the speaker map completely so every single fact from the speech sits inside one undivided column",
        "Leave the donation under Claim 1 because any verified fact mentioned during a speech automatically proves every claim equally",
        "Move the $180 donation under Claim 2 for budget support, keeping the 19-of-45 tire count under Claim 1",
      ],
      correct: 2,
    },
    reteach:
      "Build a two-tree Claim Map on your chart or screen: put Claim 1 at the crown of Tree 1 and Claim 2 at the crown of Tree 2. Directly underneath each crown, write the Reason (the logical why in broad terms). Down at the roots, anchor the Evidence (the real number, dated event, or verifiable example). Check every root against its own trunk—if a dollar-cost example sits under a safety trunk, shift it over to the budget tree!",
    transfer: {
      setting: "during a city park audio podcast",
      prompt:
        "A park podcast makes two claims for trail water fountains: (A) fountains keep walkers hydrated on hot days, and (B) bottle-fill spouts cut plastic litter—citing 110 discarded plastic bottles collected along the trail in July. Where does that 110-bottle count belong?",
      choices: [
        "As concrete evidence supporting Claim B about cutting plastic litter",
        "As a broad reason proving Claim A about hydration",
        "As a brand-new third claim arguing that July brought heavier rainstorms than June across the city park",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A fifth-grade speaker argues for a lunchroom chess ladder with two claims: (1) chess strengthens patient planning—backed by a teacher survey where 18 of 22 club players checked their math steps more carefully; (2) setup costs nothing—backed by six boards already stored in Room 108. Which map summarizes both points accurately?",
      choices: [
        "Claim 1 (zero setup cost) backed by 18 of 22 club players checking math; Claim 2 (patient planning) backed by six Room 108 boards",
        "Claim 1 (patient planning) backed by the 18-of-22 survey; Claim 2 (zero cost) backed by six stored Room 108 boards",
        "One combined claim stating that Room 108 holds more chess tables and math workbooks than the main school cafeteria",
      ],
      correct: 1,
      rubric: {
        what: "summarizing two speaker claims and mapping distinct reasons and concrete evidence accurately to each claim",
        notYet:
          "Mixes evidence across unrelated claims or leaves claims unsupported without distinguishing reasons from concrete evidence.",
        partly:
          "Matches support accurately to one speaker claim, needing a cue to separate reason from evidence on the second claim.",
        yes: "Summarizes at least two speaker claims and builds an accurate claim-to-support map distinguishing reasons from concrete evidence via preferred mode.",
      },
    },
  },

  "ccss.ela.5.sl.4": {
    materials:
      "sequence-order fact cards, a three-step Report Staircase mat (Position/Topic, Logical Facts, Closing Link), and an AAC, text, or cue-card holder",
    stimulus:
      "Draft Report Cards — Quiet Reading Benches in the Gym Lobby\n• Card A (Position): \"Adding two quiet reading benches in the gym lobby would help students waiting after dismissal.\"\n• Card B (Fact 1): \"A tally last week showed 28 students wait inside the lobby for 15 minutes every afternoon.\"\n• Card C (Fact 2): \"Quiet reading stations in the hallway cut rainy-day noise complaints in half last fall.\"\n• Card D (Closing Link): \"Therefore, placing two stocked book benches gives waiting students a calm, useful option.\"",
    teach:
      "When you share an opinion or report on a topic in fifth grade, the order of your ideas matters just as much as the facts themselves. Listeners follow you easily when your ideas move along a logical sequence: open with a clear topic or position, back it up with at least two directly relevant facts or details arranged sensibly (like need followed by proof, or step-by-step cause and effect), and finish with a closing line showing how those facts lead to your main point. Presenting at your own steady pace—through speech, AAC, sign, or text slides—lets every link land cleanly.",
    guided: {
      prompt:
        "Arrange the four Gym Lobby report cards above so an audience can follow how the facts build toward the opinion. Which sequence is most logical?",
      choices: [
        "Card D -> Card C -> Card A -> Card B",
        "Card B -> Card D -> Card C -> Card A",
        "Card A -> Card B -> Card C -> Card D",
      ],
      correct: 2,
      hint: "Start by stating the clear position up front, follow with the two supporting facts, and finish with the 'Therefore...' closing link.",
    },
    practice: {
      prompt:
        "You are planning an opinion report: 'Our fifth-grade class should adopt Oak Creek for a spring cleanup.' Which pair of supporting facts directly backs that position?",
      choices: [
        "Blue rubber boots keep feet dry near wooden park footbridges",
        "A student walk counted 35 plastic wrappers on the creek bank, and parks staff offered free gloves and collection bags",
        "Oak trees drop acorns in fall, and our class tank has three fish",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Drag each report sentence into the logical sequence bin where it belongs: Opening Position, Supporting Fact or Detail, or Closing Takeaway.",
      pairs: [
        ["Our school should install rain sensors on the courtyard sprinklers", "Opening Position bin"],
        ["Last month sprinklers ran twice during steady afternoon rainstorms", "Supporting Fact or Detail bin"],
        ["Sensor kits cost $45 and cut wasted outdoor water by 30 percent", "Supporting Fact or Detail bin"],
        ["Because sensors save water at low cost, installing them is a practical choice", "Closing Takeaway bin"],
      ],
    },
    check: {
      prompt:
        "Suppose a presenter starts with 'Therefore, buy benches!', jumps to telling a joke about soccer cleats, and mentions the 28-student tally only as an afterthought. How does reordering fix the report?",
      choices: [
        "Stating the position first, cutting the soccer joke, and placing both facts before the closing clarifies the link",
        "Adding three more unrelated hallway jokes between the facts keeps the audience entertained so they forget the missing evidence",
        "Deleting both numerical facts and reading only the final closing sentence aloud makes the lobby proposal more convincing",
      ],
      correct: 0,
    },
    reteach:
      "Picture a logical report as a sturdy three-step staircase laid left-to-right across your desk or AAC display. Step 1 (State It) tells your audience your exact topic or position first. Step 2 (Back It) presents two solid, directly related facts or details in an order that makes sense (problem then solution, or first then next). Step 3 (Tie It Together) connects those facts right back to your main point so listeners walk away remembering why your position stands up.",
    transfer: {
      setting: "at the neighborhood science expo",
      prompt:
        "At a science expo table, you are explaining how a layered bottle water filter works in logical step-by-step order. Which sequence helps visitors follow the process cleanly?",
      choices: [
        "Show the clear cup first and skip the sand layers",
        "State the goal, trace water through gravel then sand and charcoal, and close with the clearer result",
        "List every science supply strictly in alphabetical order from 'charcoal' to 'sand' without showing which layer water hits first",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Preparing an own-pace report recommending a classroom peer-tutoring table, which outline displays logical sequence plus two clear supporting details?",
      choices: [
        "Closing: thank the class -> Detail: yellow pencils -> Opening: tutoring sounds neat",
        "Opening: tutoring is fun -> Detail: my friend likes math -> Closing: earlier recess",
        "Opening: add a peer-tutoring table -> Facts: 14 peers requested fraction help and paired review raised completion -> Closing: meets a class need",
      ],
      correct: 2,
      rubric: {
        what: "arranging an own-pace report or opinion in logical order supported by at least two relevant facts or details",
        notYet:
          "Presents scrambled ideas or includes off-topic remarks without two relevant facts backing the main point.",
        partly:
          "States a clear main point with relevant facts, needing a cue to tighten the sequence or add a linked closing takeaway.",
        yes: "Organizes an own-pace report or opinion via preferred mode in clear logical order with at least two relevant facts or details leading directly to the main point.",
      },
    },
  },

  "ccss.ela.5.sl.5": {
    materials:
      "multimedia planning grid (Media Piece 1 Role + Media Piece 2 Role + Accessibility Check), sample labeled diagrams, captioned audio cards, and an AAC or tablet setup",
    stimulus:
      "Presentation Plan — How Bats Navigate in Darkness (Echolocation)\nMain Idea: \"Bats map nearby insects and branches in total darkness by emitting high-pitched calls and timing returning echoes.\"\n• Media Piece 1 (Labeled Diagram): Step-by-step arrow diagram tracing outgoing sound waves bouncing off a moth back to a bat's ears.\n• Media Piece 2 (Captioned Audio Clip): Slowed-down recording of real bat echolocation clicks paired with synchronized on-screen text captions.",
    teach:
      "Adding graphics, audio, or visual displays to a fifth-grade presentation strengthens your talk only when each element clarifies something meaningful about your main idea. Even better, pair two complementary, accessible media elements so each plays a different role: for example, a labeled diagram can show a spatial relationship or step-by-step process (sound waves bouncing from moth to bat), while a captioned audio clip gives a real-world sensory example (hearing how echolocation clicks grow closer together near prey). Including clear labels and text captions ensures every audience member—including peers who read, listen, sign, or use AAC—gets the full value of both pieces.",
    guided: {
      prompt:
        "Review the Echolocation presentation plan above. How do Media Piece 1 and Media Piece 2 each clarify a different part of the main idea?",
      choices: [
        "The labeled diagram maps the wave-bounce path, while the captioned audio gives a real click example",
        "Both media pieces display the exact same dark limestone cave photograph twice so the presentation slide appears visually balanced",
        "Neither piece fits because bats navigate only by moonlight",
      ],
      correct: 0,
      hint: "Compare what a visual arrow diagram explains (how waves travel) with what a captioned sound clip demonstrates (a real acoustic example).",
    },
    practice: {
      prompt:
        "You are building a presentation on how earthquakes reshape coastal cliffs. Which pair of accessible media elements best gives each piece a distinct, complementary role?",
      choices: [
        "Two identical cartoon drawings of cracked sidewalks",
        "Spinning neon star borders paired with pop background music",
        "A labeled before-and-after cliff elevation diagram paired with a captioned bar chart of uplift heights",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each multimedia choice into either the Clarifies a distinct part of the main idea bin or the Decorative clutter or duplicate media bin.",
      pairs: [
        ["A labeled arrow diagram tracing sound waves bouncing off a moth", "Clarifies a distinct part of the main idea bin"],
        ["Spinning glitter stars added around a blank slide corner", "Decorative clutter or duplicate media bin"],
        ["A captioned audio clip demonstrating real bat navigation clicks", "Clarifies a distinct part of the main idea bin"],
        ["Two identical stock photos of the same cave placed side by side", "Decorative clutter or duplicate media bin"],
      ],
    },
    check: {
      prompt:
        "Why does pairing on-screen captions with the bat audio clip AND clear labels with the wave diagram improve the presentation for the whole class?",
      choices: [
        "Captions and text callouts eliminate any need for the presenter to organize a clear main idea anywhere in the talk",
        "Accessible captions and labels let peers using reading, visuals, AAC, or audio grasp both media roles",
        "Placing explanatory arrow labels onto a science diagram creates unnecessary clutter that confuses fifth-grade audiences",
      ],
      correct: 1,
    },
    reteach:
      "Follow the Two-Jobs-Zero-Twins rule whenever you pick multimedia for a talk. Ask Job 1: which visual—like a labeled diagram, map, or sequence chart—shows how parts connect or where something happens? Ask Job 2: which different element—like a captioned audio clip, numeric data chart, or zoomed-in photo with text callouts—gives a real-world example or measurement? Cut out decorative borders or twin photos so both elements pull real weight and stay accessible with labels and captions.",
    transfer: {
      setting: "at the history museum showcase",
      prompt:
        "For a fifth-grade showcase on how steamboats transformed Mississippi River trade, which media pair assigns two distinct, accessible roles that strengthen the main idea?",
      choices: [
        "Two uncaptioned sketches of wooden parlor chairs",
        "An auto-playing loud boat-horn sound effect without text captions paired with a rapidly flashing rainbow title border",
        "A labeled travel-time comparison chart paired with a captioned historic photo showing stacked river cargo",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Planning a presentation on how honeybees use the waggle dance to share flower directions, which two-media plan best pairs complementary accessible elements and names each element's role?",
      choices: [
        "Pair a labeled sun-angle diagram (relationship) with a captioned 10-second hive video clip (live example)",
        "Place five bouncing cartoon honeybees across every slide corner with rotating title fonts and skip explaining what any visual shows",
        "Play a two-minute uncaptioned buzzing audio track over the room speakers while leaving the presentation screen completely blank",
      ],
      correct: 0,
      rubric: {
        what: "pairing two complementary accessible media elements and explaining what distinct part of the main idea each clarifies",
        notYet:
          "Selects decorative clutter, duplicates one media role, or omits accessibility cues such as captions and labels.",
        partly:
          "Includes two relevant media elements, needing a cue to give each a distinct role or ensure accessible labels and captions.",
        yes: "Pairs at least two complementary accessible media elements and clearly identifies the distinct aspect of the main idea each element clarifies.",
      },
    },
  },
};
