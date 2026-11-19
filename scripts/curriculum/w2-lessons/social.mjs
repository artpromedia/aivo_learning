/**
 * Wave 2 lesson sources — Grades 3–5 Social-Emotional Learning (Harmony).
 * Covers all 43 Grades 3–5 SEL skills across `k12w1-sel-k-8` and `casel-sel-3-12`.
 *
 * Trauma-informed & CASEL authoring commitments:
 *   - A student's own feeling is NEVER graded as wrong; every feeling is respected
 *     as valid information. Keyed checks evaluate clue reading, safe/fair strategies,
 *     perspective taking, decision frameworks, and supportive communication.
 *   - Spoken words, writing, signing, gestures, symbol strips, quiet cards, and AAC
 *     devices are honored equally across every grade and activity.
 *   - Upper-elementary voice (ages 8–11): concrete classroom, club, hallway, digital,
 *     and community models — never baby talk, never timed, and never stigmatizing supports.
 */
export const lessons = {
  // ─────────────────────────────── GRADE 3 ───────────────────────────────

  "aivo.sel.3.agreed-listening-signal": {
    materials: "partner listening cards, sentence-frame strips, and desk signal tokens",
    teach:
      "Listening does not look identical for every student. Some people nod, some turn their shoulders toward the speaker, and others flip a green Listening card or tap a symbol on an AAC board. Before partner talk starts, both classmates pick a signal that feels comfortable so the speaker knows they are heard. After your partner finishes, you show listening by saying, signing, writing, or selecting one real detail from what they shared—like saying, 'You said your dog learned to catch a frisbee.'",
    guided: {
      prompt:
        "Before partner share, Mateo and Priya agree that Mateo will flip his green Listening card while Priya explains her science project. After Priya finishes telling how her bean sprout grew two inches, what completes Mateo's listening routine?",
      choices: [
        "Keep the Listening card up and say back that her bean sprout grew two inches",
        "Flip the card away right away and start describing his own weekend plans",
        "Stare quietly at the ceiling without responding to anything Priya shared",
      ],
      correct: 0,
      hint: "Remember the second half of the routine: echo one real detail your partner just told you.",
    },
    practice: {
      prompt:
        "During reading partners, Jordan does not like holding steady eye contact, so she and Devon agree she will nod slowly while listening. Devon describes a mystery book about a missing compass. Which response fits their agreement?",
      choices: [
        "Tell Devon she prefers sports books before he finishes his last sentence",
        "Nod while Devon speaks, then repeat that his book follows a missing compass",
        "Ask Devon to write his whole book summary on paper instead of speaking",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Pair each partner-talk moment with the listening move that matches it.",
      pairs: [
        ["Partner starts explaining a weekend soccer game", "Show the agreed listening signal like nodding or flipping the card"],
        ["Partner finishes sharing a book recommendation", "Say, sign, or select one specific detail they mentioned"],
        ["Classmate prefers not to hold eye contact while focusing", "Agree on a shoulder turn or desk listening card ahead of time"],
        ["Listener missed the last part of a partner's story", "Ask kindly for them to repeat the final sentence so you can echo it"],
      ],
    },
    check: {
      prompt:
        "Liam sits turned toward Elena with his Listening card showing while she describes her clay turtle. When she stops, Liam taps 'clay turtle' on his communication board. Why does Liam's response show strong active listening?",
      choices: [
        "He talked longer than Elena so both partners used equal speaking time",
        "He forced himself to stare straight into Elena's eyes the entire time",
        "He used their agreed signal and echoed back a real detail using his board",
      ],
      correct: 2,
    },
    reteach:
      "Let's break active listening into two steady steps: Signal, then Echo. Step one is Signal: pick the cue that works best for you—turning your shoulders, giving a slow nod, or placing a Listening card on your desk. Step two is Echo: once your partner pauses, share back one key fact or idea you caught using speech, writing, signing, or AAC. Checking back one detail proves your ears and mind were tuned in.",
    transfer: {
      setting: "at the library book club",
      prompt:
        "At afternoon book club, Samir listens as Zoe explains why she liked the graphic novel's detective character. They agreed Samir would place a wooden token on his book to show he is tuned in. What should Samir do next?",
      choices: [
        "Keep the token placed while she speaks, then note that she enjoyed the detective",
        "Move the token away halfway through to look through the bookshelf behind her",
        "Interrupt Zoe to ask which snack the librarian brought for the club",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "In a pair check, Tessa shares that she practiced piano scales for her recital. Her partner agreed to use a thumbs-up-on-desk signal. Which partner action demonstrates the full listening skill?",
      choices: [
        "Keep the hand hidden under the table and change the topic to recess",
        "Place the agreed desk signal during talk and mention her recital scale practice",
        "Repeat the exact word 'piano' over and over while Tessa is still talking",
      ],
      correct: 1,
      rubric: {
        what: "showing an agreed listening signal and repeating back one detail heard",
        notYet: "Turns away during partner talk or responds without referencing anything the partner shared.",
        partly: "Shows the agreed signal during talk, or echoes a detail only after an adult reminder.",
        yes: "Uses the agreed signal throughout partner talk and independently echoes one accurate detail via speech, sign, writing, or AAC.",
      },
    },
  },

  "aivo.sel.3.apologize-and-repair": {
    materials: "apology sentence-frame strips, scenario cards, and repair action cards",
    teach:
      "A quick 'sorry' muttered while walking away rarely helps someone feel better. A complete apology has two clear parts: naming the exact action that caused harm, and offering a concrete repair that fits what happened. For example, if you accidentally bump a classmate's desk and spill their colored pencils, you can say or sign, 'I'm sorry I bumped your desk and spilled your pencils. Can I help pick them up and sort them back into your box?' Naming the action shows honesty, and the repair shows you care.",
    guided: {
      prompt:
        "Noah borrowed Chloe's blue marker without asking and left the cap off so the tip dried out. Which apology includes both the specific action and a fitting repair?",
      choices: [
        "Say 'Sorry about that' and slide the dry marker quietly back onto her desk",
        "Say 'I'm sorry I used your blue marker and left it uncapped; I can replace it with my new one'",
        "Explain that the cap was loose anyway and ask her to use a different color",
      ],
      correct: 1,
      hint: "Look for the statement that names what Noah did AND offers a real way to fix the dry marker.",
    },
    practice: {
      prompt:
        "During art cleanup, Hannah bumped Leo's wet watercolor paper with her backpack and smudged the sky corner. What apology and repair best fits this situation?",
      choices: [
        "Say she did not see the painting there because the table felt too crowded",
        "Offer to share her lunch apple later without mentioning the watercolor smudge",
        "Say 'I'm sorry my bag smudged your painting; can I get fresh paper or help paint a new sky?'",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each everyday mishap with the concrete repair that directly addresses it.",
      pairs: [
        ["Spilled water on a partner's science worksheet", "Blot the spill and grab a clean copy to help rewrite the answers"],
        ["Knocked down a classmate's stacked math cubes", "Help rebuild the cube towers back to their original height"],
        ["Talked loudly while a neighbor was reading aloud", "Apologize for interrupting and stay quiet while they restart their page"],
        ["Returned a borrowed library book with a bent corner", "Apologize for bending the page and carefully smooth it with a bookmark"],
      ],
    },
    check: {
      prompt:
        "Owen told Maya, 'I'm sorry I kicked your soccer ball into the bushes. I'll go get it right now and pass it back.' Why is Owen's response a strong apology and repair?",
      choices: [
        "He named the exact action and matched the repair directly to getting the ball back",
        "He promised never to play soccer near Maya again for the rest of the year",
        "He waited for the recess monitor to tell him what to do before saying sorry",
      ],
      correct: 0,
    },
    reteach:
      "Think of a real repair apology like a two-piece bridge: Name It + Fix It. Piece one is Name It: state clearly what happened without making excuses ('I'm sorry I grabbed the scissors before you finished'). Piece two is Fix It: pick a repair that actually matches the harm—fix it, redo it, replace it, or help out. You can share both parts aloud, in a written note, or on a symbol strip.",
    transfer: {
      setting: "at home with a sibling",
      prompt:
        "At home, Amara rushed past the coffee table and bumped her brother's half-built model airplane, snapping off one wing. Which response uses both parts of a concrete apology?",
      choices: [
        "Tell her brother he should build airplanes on the floor instead of the table",
        "Say 'I'm sorry I bumped your plane and broke the wing; let me help reattach the pieces'",
        "Quietly leave the room so her brother has space to glue it himself",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "In a group poster project, Ethan accidentally crossed out the title banner that Sofia spent ten minutes lettering. Which choice shows a specific apology paired with a fitting repair?",
      choices: [
        "Say 'My bad' and ask another teammate to finish the rest of the poster",
        "Tell Sofia the crossed-out title looks fine from the back of the room",
        "Apologize for marking over her title and offer to cut a clean strip so they can redo it together",
      ],
      correct: 2,
      rubric: {
        what: "apologizing for a specific action and offering a concrete repair that matches the harm",
        notYet: "Gives a vague sorry with no repair, shifts blame, or walks away after causing an issue.",
        partly: "Names the specific action or offers a repair, needing a prompt to include both parts clearly.",
        yes: "Independently states an apology naming the specific action and follows with a concrete repair that fits the harm.",
      },
    },
  },

  "aivo.sel.3.compare-setting-rules": {
    materials: "school location photo cards, expectation sorting mat, and setting rule strips",
    teach:
      "Every school space is built for a different purpose, so the rules shift to match what people are doing there. In the library, voices stay low and feet walk so readers can concentrate. In the gym, cheering voices and running shoes fit because the space is designed for active games. Comparing settings is not about labeling one kind of energy as bad—it is about reading the room and adjusting your voice and movement to fit where you are.",
    guided: {
      prompt:
        "Toby's class walks straight from gym dodgeball into the quiet school library to pick out research books. Which rule changes between those two spaces?",
      choices: [
        "Students stop sharing materials with classmates once they enter the library",
        "Students no longer need to listen to adult directions inside the gym",
        "Voice volume shifts from loud cheering in the gym to quiet whispers in the library",
      ],
      correct: 2,
      hint: "Think about how sound and movement work differently in a sports space versus a reading space.",
    },
    practice: {
      prompt:
        "Compare the school hallway during class transitions with the outdoor blacktop at recess. Which behavior fits the outdoor blacktop but is not expected in the hallway?",
      choices: [
        "Sprinting and calling out plays during a game of tag",
        "Keeping hands to yourself while moving near other students",
        "Following directions when an adult signals time to line up",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Sort each school behavior under the space where it fits best.",
      pairs: [
        ["Dribbling a basketball and calling for a pass", "Gymnasium"],
        ["Whispering questions while browsing chapter books", "School library"],
        ["Walking on the right side in a single calm line", "Classroom hallway"],
        ["Cheering loudly from the bleachers during a relay", "Gymnasium"],
      ],
    },
    check: {
      prompt:
        "During an assembly in the auditorium, Nadia notices everyone sitting quietly while a guest author speaks, even though they just laughed and chatted loudly at lunch. Why did the expectation change?",
      choices: [
        "Laughing and talking with friends is never allowed at school",
        "The auditorium is set up so everyone can hear one speaker clearly",
        "Lunch tables do not have any expectations for respectful behavior",
      ],
      correct: 1,
    },
    reteach:
      "Before stepping through a doorway, try a quick two-question Room Check: First, ask 'What is this space built for?' Second, ask 'What voice level and body movement help everyone succeed here?' A gym is built for movement and team calls; a library is built for focus and soft voices; a science room is built for careful hands around tools. Matching the space keeps everyone comfortable.",
    transfer: {
      setting: "at a neighborhood museum",
      prompt:
        "On a Saturday family trip, Marco walks from the outdoor picnic lawn into an indoor dinosaur fossil gallery. Which expectation shifts when he steps inside the gallery?",
      choices: [
        "He should leave his family behind to explore the exhibits alone",
        "He can no longer ask questions about what he sees in the exhibits",
        "He switches from running and outdoor voices to walking feet and quiet talk",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A student compares the cafeteria during lunch with the classroom during independent reading. Which statement accurately names one rule that changes between these two settings?",
      choices: [
        "Table conversation with neighbors fits lunch, while silent reading voices fit independent reading",
        "Throwing food wrappers is expected in the cafeteria, while recycling is only for the classroom",
        "Raising a hand to ask a question is required at lunch, while shouting is expected during reading",
      ],
      correct: 0,
      rubric: {
        what: "comparing expectations across two settings and naming a specific rule that changes between them",
        notYet: "Applies the same voice or movement rule to every space without distinguishing how settings differ.",
        partly: "Identifies one setting rule accurately when asked, needing support to contrast it with a second space.",
        yes: "Accurately compares two settings and names a concrete expectation that shifts to match each space's purpose.",
      },
    },
  },

  "aivo.sel.3.disagree-with-idea": {
    materials: "idea-versus-person sorting cards, respectful disagreement frame strips, and group project prompts",
    teach:
      "In group projects, people naturally picture different plans—and good teams welcome more than one idea! The key is pushing back on the idea, never attacking the person. A sentence frame helps keep your tone respectful: 'I see it differently because we only have ten minutes,' or 'I like your drawing, and what if we test a cardboard bridge instead?' Targeting the plan keeps classmates feeling safe to share while still letting the group make a stronger choice.",
    guided: {
      prompt:
        "During a science poster project, Caleb suggests writing all the text in yellow highlighter. Maya worries yellow will be hard to read from across the room. How can Maya disagree with Caleb's idea respectfully?",
      choices: [
        "Say 'I see it differently because light yellow might be hard to read; could we try dark blue?'",
        "Say 'Yellow is a terrible pick and you never choose good marker colors for posters'",
        "Take the yellow highlighter out of Caleb's hand and throw it back into the bin",
      ],
      correct: 0,
      hint: "Choose the sentence that talks about the color readability rather than criticizing Caleb.",
    },
    practice: {
      prompt:
        "In a math group, Jonah wants to solve the bar-graph problem by guessing the tallest bar first, while Aisha prefers counting the grid lines carefully. Which statement pushes back on Jonah's method without putting him down?",
      choices: [
        "Tell Jonah he always rushes and messes up the group's math posters",
        "Stay silent and erase Jonah's numbers after he walks over to get tape",
        "Say 'I have a different approach—counting the grid lines first might help us stay accurate'",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Sort each group-work remark by whether it focuses on the idea or targets the person.",
      pairs: [
        ["I wonder if adding a map key would make our chart clearer", "About the idea"],
        ["You never listen to anyone else in this group", "About the person"],
        ["I see that step differently because tape might not hold heavy cardboard", "About the idea"],
        ["That suggestion is silly because you didn't read the page", "About the person"],
      ],
    },
    check: {
      prompt:
        "Sofia tells her reading team, 'I hear why you want to act out chapter one, yet chapter three has more action clues for our presentation.' Why does Sofia's comment follow respectful disagreement?",
      choices: [
        "She insisted on winning the vote before letting anyone else speak",
        "She acknowledged her teammates' idea and gave a clear reason tied to the task",
        "She agreed completely with chapter one so nobody would feel upset",
      ],
      correct: 1,
    },
    reteach:
      "Picture two separate buckets during teamwork: the Idea Bucket and the Person Bucket. When you disagree, keep every word inside the Idea Bucket. Start with a steady frame like 'I see it differently because...' or 'Another option we could try is...' Check your words for blaming phrases like 'you always' or 'that's dumb.' Kind pushback protects the friendship while sharpening the project.",
    transfer: {
      setting: "at after-school art club",
      prompt:
        "At art club, two teammates building a paper-mâché planet suggest using thin tissue paper for the base layer. Omar thinks newspaper strips will hold up sturdier. What can Omar say?",
      choices: [
        "Say 'I see it differently because newspaper strips might hold stronger underneath the paint'",
        "Say 'Only beginners use tissue paper for planet models like this'",
        "Leave the table and start building a separate planet by himself",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A social studies group is choosing a topic for their community map. One classmate suggests mapping only the playground. Another classmate wants to include the library and fire station too. Which response models disagreeing with an idea kindly?",
      choices: [
        "Say 'Your playground idea is boring and nobody wants to draw swings'",
        "Say 'Fine, do whatever you want, I won't help draw any of it'",
        "Say 'I see it differently because adding the library and fire station shows more community helpers'",
      ],
      correct: 2,
      rubric: {
        what: "using a respectful sentence frame to disagree with an idea rather than criticizing the person",
        notYet: "Uses blame, name-calling, or silent withdrawal when disagreeing with a classmate's suggestion.",
        partly: "States a different viewpoint without name-calling, needing a frame reminder to give a calm reason.",
        yes: "Independently uses a respectful frame to push back on the idea with a task-focused reason while staying kind to the peer.",
      },
    },
  },

  "aivo.sel.3.early-warning-signals": {
    materials: "body-outline signal map, feeling-size thermometer card, and colored signal stickers",
    teach:
      "Big feelings rarely appear out of thin air—most start small and send quiet body clues first. Before anger or worry climbs high, your body might give early signals like warm cheeks, a tight jaw, clenched fingers, a fast heartbeat, or butterflies in your stomach. Every feeling is okay to have, and noticing these early clues is like spotting yellow traffic lights before red. When you catch a feeling while it is still small, you have plenty of space to pick a calming tool.",
    guided: {
      prompt:
        "Right before giving a book report, Ravi notices his palms feeling sweaty and butterflies fluttering in his stomach, even though he still feels calm enough to stand up. What are those sensations telling Ravi?",
      choices: [
        "He should give up on doing his book report altogether today",
        "His body is sending early clues that nervous feelings are starting to grow",
        "His body means he is doing something wrong by feeling nervous",
      ],
      correct: 1,
      hint: "Think about what small physical clues like sweaty palms and stomach butterflies warn us about.",
    },
    practice: {
      prompt:
        "During a tough multiplication sheet, Elena notices her eyebrows tightening and her pencil pressing so hard the lead snaps. What makes catching those two clues right now helpful?",
      choices: [
        "She can spot growing frustration early and choose a reset tool before it gets overwhelming",
        "She proves she should never feel frustrated while learning new math",
        "She knows the frustration will disappear completely if she ignores her hands",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each early body signal to the growing feeling it often warns about.",
      pairs: [
        ["Clenched jaw and hot ears during a tricky puzzle", "Growing frustration"],
        ["Butterflies in the stomach and fidgety hands before a recital", "Growing nervousness"],
        ["Heavy shoulders and a tight throat after being left out", "Growing sadness"],
        ["Bouncing feet and a fluttering chest before a field trip", "Growing excitement"],
      ],
    },
    check: {
      prompt:
        "Marcus maps two early warning signals on his outline: tapping his foot and squeezing his fists when a game gets loud. Why is naming these two clues before a big feeling hits a smart strategy?",
      choices: [
        "It stops Marcus from ever feeling annoyed or loud emotions again",
        "It lets teachers grade which body clues are right or wrong",
        "It gives Marcus a heads-up to use a support while he can still think clearly",
      ],
      correct: 2,
    },
    reteach:
      "Try a quick Head-to-Toe Scan when a task or room starts shifting. Check your forehead and jaw—are they tight? Check your chest and stomach—is your breath shallow or fluttery? Check your hands and feet—are they clenched or tapping? None of these signals mean you are in trouble; they are simply helpful dashboard lights letting you know a feeling is rising while it is still easy to steer.",
    transfer: {
      setting: "during an afternoon soccer scrimmage",
      prompt:
        "Halfway through a soccer scrimmage, Leah feels her face turning hot and her shoulders hunching up after two missed passes. What is the best way for Leah to read those early signals?",
      choices: [
        "Assume her hot cheeks mean she is bad at soccer and quit the team",
        "Notice her frustration is starting to climb and take two slow breaths during the water break",
        "Hide her feelings by kicking the ball harder at the sidelines",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A student is filling out an Early Warning Card for moments when a classroom becomes noisy. Which pair lists two realistic early body signals of a growing overwhelmed feeling?",
      choices: [
        "Tight shoulders and covering ears while the room volume rises",
        "Waiting until after shouting across the room to realize something felt loud",
        "Deciding that noisy rooms should never bother anyone in third grade",
      ],
      correct: 0,
      rubric: {
        what: "identifying two early body signals that warn a feeling is growing before it peaks",
        notYet: "Names only peak behaviors after a big reaction or does not link body clues to a rising feeling.",
        partly: "Identifies one early body signal independently and names a second with a body-map cue.",
        yes: "Independently names or selects two concrete early body signals and links them to the growing feeling they indicate.",
      },
    },
  },

  "aivo.sel.3.feeling-clue-checklist": {
    materials: "four-clue checklist cards (face, body, tone, situation), photo scenario cards, and check-in speech bubbles",
    teach:
      "You cannot read someone else's mind, yet you can gather clues to make a thoughtful guess—and then check! Our Clue Checklist has four boxes: Face (eyebrows, mouth), Body (posture, hands), Tone (voice volume and pace), and Situation (what just happened). Once you combine all four clues to make a best guess, the most important step is checking by asking kindly, like 'You seem quiet after the quiz—are you feeling bummed, or just tired?' If they answer differently, we believe them and update our guess.",
    guided: {
      prompt:
        "After recess, Ben sits hunched over his desk, stares at his sneakers, speaks in a tiny voice, and just lost his favorite keychain on the field. Using the four clues, what is a smart best guess AND next step for his friend?",
      choices: [
        "Guess Ben is furious at his friends and tell everyone to stay away from him",
        "Guess Ben feels thrilled to be back inside because he is sitting quietly",
        "Guess Ben might feel disappointed about his keychain, and ask gently if he is okay",
      ],
      correct: 2,
      hint: "Combine his posture, soft voice, and lost keychain to make a gentle guess, then remember to check by asking.",
    },
    practice: {
      prompt:
        "Kayla notices her lab partner Tomas frowning slightly with crossed arms while staring at a science diagram. Kayla guesses Tomas is upset with her, so she asks, 'Are you mad at me?' Tomas replies, 'No, I'm just concentrating hard on the tiny labels!' What should Kayla do now?",
      choices: [
        "Keep insisting Tomas must be angry because his eyebrows were knitted together",
        "Accept Tomas's answer, update her guess to focused, and offer a magnifying strip if he wants one",
        "Ask to switch lab partners right away so she does not have to look at his frown",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each observation to the box it belongs in on the four-part Clue Checklist.",
      pairs: [
        ["Raised eyebrows and a wide grin", "Face clue"],
        ["Slumped shoulders and arms wrapped tightly", "Body clue"],
        ["Short, clipped voice speaking louder than usual", "Tone clue"],
        ["Just learned the outdoor field trip was moved indoors for rain", "Situation clue"],
      ],
    },
    check: {
      prompt:
        "Why does the Clue Checklist always include checking by asking after you read a person's face, body, tone, and situation?",
      choices: [
        "Clues only give a best guess, and the other person knows their own real feeling best",
        "Asking lets you prove your guess was smarter than what the person thinks",
        "Body and situation clues never give any helpful hints about how someone feels",
      ],
      correct: 0,
    },
    reteach:
      "Think of yourself as a respectful detective with a four-box notepad: Face, Body, Tone, Situation. Never judge from just one box—someone might squint from bright sun, not anger! Put all four clues together to form a gentle 'maybe' guess, then verify with a caring check-in question like 'Are you feeling stressed, or something else?' Always trust their answer over your guess.",
    transfer: {
      setting: "waiting at the bus loop",
      prompt:
        "At afternoon dismissal, Maya spots her classmate Noah pacing beside the bus pole, checking his watch, and speaking in a shaky voice after the late-bus announcement. Which check-in move fits best?",
      choices: [
        "Laugh and say the late bus is awesome because they get extra time outside",
        "Tell the bus monitor that Noah is definitely angry about the bus schedule",
        "Use the clues to guess he might feel worried, and ask 'Are you feeling anxious about the late bus?'",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A scenario card shows Clara with bright eyes, upright posture, and an upbeat voice right after her story gets picked for the class bulletin board. Which action completes the full Clue Checklist routine?",
      choices: [
        "Ignore the situation clue and assume she must feel nervous about being noticed",
        "Combine her expression, posture, tone, and news to guess she feels proud, then check in warmly",
        "Decide she is showing off without asking how she feels about the display",
      ],
      correct: 1,
      rubric: {
        what: "combining face, body, tone, and situation clues for a best guess and verifying by asking",
        notYet: "Jumps to conclusions from one clue alone without checking or revising when told otherwise.",
        partly: "Lists two or more clues to make a guess, needing a prompt to check by asking or revise.",
        yes: "Uses face, body, tone, and situation clues to form a reasonable guess, checks respectfully by asking, and updates the guess if needed.",
      },
    },
  },

  "aivo.sel.3.focus-tool-fifteen": {
    materials: "desk privacy screen, noise-reducing headphones, visual 15-minute sand-block card, and tool reflection slip",
    teach:
      "Working in a busy classroom with group chatter, pencil sharpeners, and hallway footsteps takes real strategy. Picking a focus tool ahead of time—like noise-reducing headphones, a fold-up desk screen, or shifting to a quieter corner desk—is a smart way to support your brain, not a sign of weakness. You choose your tool before starting, stay steady with your fifteen-minute work block at your own pace, and afterward check whether that tool actually helped you concentrate.",
    guided: {
      prompt:
        "During a fifteen-minute independent writing block, a reading group is talking softly at the back table and hallway doors keep clicking. Darius knows visual movement pulls his eyes off his notebook. Which focus tool best matches his need?",
      choices: [
        "Set up a desk privacy screen before starting so side movement stays out of view",
        "Sit facing the hallway doorway and try to force himself not to blink",
        "Wait until ten minutes have passed before asking classmates to stop reading",
      ],
      correct: 0,
      hint: "Match the tool directly to what pulls Darius off track—visual movement around his desk.",
    },
    practice: {
      prompt:
        "Sofia puts on noise-reducing headphones for a fifteen-minute math practice block in a lively room. She works steadily through her problems and finishes the block. What step finishes the focus-tool routine?",
      choices: [
        "Hide the headphones immediately so nobody notices she used them",
        "Mark on her reflection slip whether the headphones helped her stay focused",
        "Tell everyone in class they must wear headphones for every subject",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each classroom distraction with the focus tool that fits it best.",
      pairs: [
        ["Small-group discussion voices across the room", "Noise-reducing headphones"],
        ["Classmates walking past the pencil sharpener nearby", "Fold-up desk privacy screen"],
        ["Crowded table where elbows bump during writing", "Move to an open quieter corner desk"],
        ["Forgetting which worksheet step comes next", "Keep a simple three-step checklist strip on the desk"],
      ],
    },
    check: {
      prompt:
        "During independent science notes, Owen tried a desk screen, yet hallway band practice still made it hard to hear his own thoughts. At the end of the block, what is the smartest reflection Owen can make?",
      choices: [
        "Decide focus tools do not work for him and stop trying any supports",
        "Blame the band students for ruining his science notes permanently",
        "Note that the screen blocked sights but not sound, so try headphones next time",
      ],
      correct: 2,
    },
    reteach:
      "Think of a focus tool like sunglasses on a bright afternoon—you pick the right gear for the conditions. Follow three easy steps: Pick Before, Work Steady, and Rate After. First, notice what might distract you (noise, movement, crowding) and grab the tool that blocks it before the work block begins. Next, work at your own calm pace for the full fifteen minutes. Finally, give your tool a thumbs-up, sideways, or swap-next-time check.",
    transfer: {
      setting: "doing homework at the kitchen table",
      prompt:
        "At home, Priya needs fifteen minutes to read her social studies chapter while her family prepares dinner and chats nearby. Which plan applies the focus-tool strategy well?",
      choices: [
        "Shout at her family to leave the kitchen until she finishes every page",
        "Move to a quieter spot or put on plain headphones, read steadily, then note if it helped",
        "Keep the television turned up loud so the kitchen voices blend together",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Before a fifteen-minute journal block in a bustling classroom, Mateo knows chair scrapes and whispers distract him. Which full plan shows choosing and evaluating a focus tool?",
      choices: [
        "Put on noise-reducing headphones before starting, work steadily through the block, and check afterward if they helped",
        "Start without any support, then walk around asking classmates to stay completely silent",
        "Borrow three different tools at once and spend the whole block switching between them",
      ],
      correct: 0,
      rubric: {
        what: "choosing an appropriate focus tool before a 15-minute block, using it steadily, and evaluating its usefulness",
        notYet: "Starts work without selecting a needed support or stops working when room distractions arise.",
        partly: "Uses a focus tool when offered by an adult, needing a prompt to match it to the distraction or reflect afterward.",
        yes: "Independently picks a fitting focus tool before starting, sustains steady work through the block, and reports whether it helped.",
      },
    },
  },

  "aivo.sel.3.name-personal-triggers": {
    materials: "everyday trigger checklist, feeling-match cards, and personal trigger bookmark",
    teach:
      "A trigger is an everyday situation that reliably turns up a big feeling for you—like sudden schedule changes, loud lunchrooms, losing a close game, or feeling left out of a partner pick. Everyone has different triggers, and having triggers does not mean anything is wrong with you! When you mark your personal triggers on a checklist ahead of time and match each one to the feeling it brings, you stop getting blindsided and can prepare a plan before those moments arrive.",
    guided: {
      prompt:
        "On her trigger checklist, Lena marks 'surprise schedule changes' and notices that whenever art gets swapped for an assembly, her stomach knots up with worry. Why is marking that trigger useful for Lena?",
      choices: [
        "It forces the school never to change the weekly schedule again",
        "It helps her recognize what sparks her worry so she can prepare a calming tool ahead of time",
        "It proves Lena should feel cheerful instead of worried about surprises",
      ],
      correct: 1,
      hint: "Knowing what sparks a big feeling gives Lena helpful information she can plan around.",
    },
    practice: {
      prompt:
        "Looking at a trigger checklist (crowded lockers, losing a board game, unexpected fire drill, blurry directions), Sam realizes two moments often bring frustration for him: losing close games and unclear directions. What should Sam do next on his checklist?",
      choices: [
        "Cross both items out because frustration is an unhelpful emotion to admit",
        "Mark every single box on the sheet without thinking about his own experiences",
        "Pair each marked trigger with the feeling it usually brings so he knows his pattern",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each common school trigger to a feeling it might understandably spark for a third grader.",
      pairs: [
        ["Crowded, echoing cafeteria right after recess", "Overwhelmed"],
        ["Sudden announcement that outdoor recess moved indoors", "Disappointed"],
        ["Being called on unexpectedly before finishing the reading", "Nervous"],
        ["Finding out a favorite classroom project got cut short", "Frustrated"],
      ],
    },
    check: {
      prompt:
        "Devon notices loud fire-alarm tests trigger panic for him, while his desk neighbor Maya feels fine with loud noises yet feels stressed when directions are spoken without a written list. What does this comparison show?",
      choices: [
        "Triggers are personal and vary from person to person, and every person's triggers deserve respect",
        "Maya has the easier trigger because written lists are simpler than noise",
        "Devon needs to copy Maya's checklist so they share the exact same triggers",
      ],
      correct: 0,
    },
    reteach:
      "Think of a trigger checklist like a weather forecast for your day. If you know rain is likely at noon, you pack an umbrella; you do not get mad at yourself for needing one! Scan everyday situations—noise, transitions, waiting, tough assignments, or game losses—pick two that often grow big feelings for you, and pair each with the exact feeling word that shows up.",
    transfer: {
      setting: "at a busy family gathering",
      prompt:
        "Before a noisy holiday dinner with twenty relatives, Eli checks his personal trigger list and remembers that crowded, loud rooms often leave him feeling overwhelmed. How can knowing this trigger help Eli?",
      choices: [
        "He can pretend loud rooms never bother him and stay stuck in the loudest spot",
        "He can tell his relatives they are being too noisy the moment he arrives",
        "He can plan ahead with a parent to take brief quiet breaks in a side room if noise builds",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A classmate is building a two-item Personal Trigger Card. Which entry accurately names two realistic triggers and links each to its matching feeling?",
      choices: [
        "Saying 'I don't have any triggers because I stay completely calm all week'",
        "Listing 'sudden schedule changes -> anxious' and 'loud hallway crowds -> overwhelmed'",
        "Listing 'homework -> wrong feeling' and 'recess -> bad mood'",
      ],
      correct: 1,
      rubric: {
        what: "marking two personal trigger situations on a checklist and matching each to the feeling it brings",
        notYet: "Leaves the checklist blank or selects random events without linking them to feelings.",
        partly: "Identifies one personal trigger and feeling clearly, needing support to specify a second pair.",
        yes: "Independently names or marks two concrete trigger situations and accurately links each to the feeling it commonly sparks.",
      },
    },
  },

  "aivo.sel.3.own-up-and-repair": {
    materials: "responsibility scenario cards, blank repair-plan sticky notes, and ownership stem strips",
    teach:
      "Making mistakes is part of being human—what builds real trust is owning your part without pointing fingers and choosing a repair on your own. Owning up means saying clearly, 'That was my mistake,' instead of blaming a classmate or hiding what happened. Then, before any adult tells you what to do, you think up a fitting fix—like cleaning up, returning an item, or redoing a missed part—and carry out your plan.",
    guided: {
      prompt:
        "While tossing a foam ball indoors against class rules, Jordan knocks over the teacher's cup of sharpened pencils. Nobody else saw it happen. Which choice shows owning the mistake and picking a repair independently?",
      choices: [
        "Leave the pencils scattered on the rug and tell a friend the fan blew them over",
        "Pick up only the pencils near her chair and walk out to line up",
        "Tell the teacher she tossed the ball, gather every pencil, and check if any tips need sharpening",
      ],
      correct: 2,
      hint: "Look for admitting the action honestly AND deciding on the cleanup step without waiting to be told.",
    },
    practice: {
      prompt:
        "Amir forgot to bring the index cards he promised to bring for his team's vocabulary game. When the group sits down to start, what shows Amir taking ownership and inventing his own repair?",
      choices: [
        "Admit he forgot the cards, fold spare notebook sheets into neat squares, and cut them for the team",
        "Claim nobody reminded him yesterday afternoon so the team should pause the game",
        "Sit quietly until the teacher notices the missing cards and assigns him a job",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each mistake to a response where the student owns up and chooses their own repair.",
      pairs: [
        ["Accidentally deleted a shared slide on the class tablet", "Tell the partner honestly and use Undo or rebuild the slide"],
        ["Tracked muddy boots across the clean hallway mat", "Let the custodian know and grab paper towels to wipe the spots"],
        ["Forgot to feed the classroom fish on your assigned morning", "Own the slip immediately and set a desk reminder card for tomorrow"],
        ["Kept a borrowed ruler in your backpack over the weekend", "Return it first thing with a quick note apologizing for the delay"],
      ],
    },
    check: {
      prompt:
        "Why is choosing your own repair action after admitting a mistake stronger than waiting for an adult to assign a consequence?",
      choices: [
        "It lets you avoid ever having to talk to the person affected",
        "It proves you care about fixing the problem and can act responsibly on your own",
        "It guarantees you will never make another mistake for the rest of third grade",
      ],
      correct: 1,
    },
    reteach:
      "When a slip happens, run the three-word checklist: Own, Think, Fix. First, Own it: use an 'I' statement with zero blame shifting ('I left the paint lid loose'). Second, Think: ask yourself, 'What actually puts things right for the people affected?' Third, Fix it: start that repair yourself or share your plan right away. Owning a mistake takes courage and earns lasting trust.",
    transfer: {
      setting: "borrowing a neighbor's scooter",
      prompt:
        "After riding her neighbor's scooter in the driveway, Tessa accidentally leaves it outside in a light rain shower. When she notices, what demonstrates owning up and picking her own repair?",
      choices: [
        "Dry the scooter carefully with a towel, bring it to her neighbor, explain what happened, and check the brakes",
        "Roll the wet scooter behind the garage bush and hope it dries before morning",
        "Wait for her neighbor to ask about it, then blame the sudden weather",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "During recess equipment cleanup, Leo realized he kicked a jump rope over the fence while fooling around. Which action shows both owning the mistake without blame and choosing a fitting repair?",
      choices: [
        "Tell the monitor another class must have thrown the jump rope earlier",
        "Ignore the missing rope because the bin already has plenty of others",
        "Tell the recess monitor it was his kick and ask if he can walk safely with an adult to retrieve it",
      ],
      correct: 2,
      rubric: {
        what: "admitting ownership of a mistake without shifting blame and independently choosing a fitting repair",
        notYet: "Hides the mistake, shifts blame onto others, or waits passively to be assigned a fix.",
        partly: "Admits responsibility honestly, needing an adult or peer prompt to come up with a repair action.",
        yes: "Independently acknowledges the mistake without blame and selects and carries out a concrete, fitting repair.",
      },
    },
  },

  "aivo.sel.3.pros-cons-t-chart": {
    materials: "laminated pros-and-cons T-chart mat, dry-erase marker, and real-choice decision cards",
    teach:
      "When a choice feels tricky—like picking between two after-school clubs or deciding which chapter book to check out—your brain can bounce back and forth. A Pros-and-Cons T-Chart slows the choice down on paper. Draw a big T: write the helpful points (Pros) on the left and the drawbacks (Cons) on the right. Seeing at least two pros and two cons side by side lets you weigh which option has the stronger overall case instead of guessing.",
    guided: {
      prompt:
        "Nora is choosing whether to join Chess Club on Tuesdays. On her T-chart she writes two Pros (learns cool strategy, friend Omar goes) and two Cons (misses 30 minutes of backyard play, has to carry an extra folder). Looking at her chart, which statement uses the T-chart well?",
      choices: [
        "Compare the pros and cons, decide learning strategy with Omar outweighs carrying a folder, and join",
        "Erase the cons column completely so the choice looks easier on paper",
        "Flip a coin without looking back at any of the notes she wrote",
      ],
      correct: 0,
      hint: "Use the entries on both sides of the T-chart to weigh which side makes the stronger case for Nora.",
    },
    practice: {
      prompt:
        "Eli has one library checkout slot left and is weighing a giant 400-page encyclopedia against a 120-page mystery novel for a week-long trip. Which entry belongs on the Cons side for the giant encyclopedia?",
      choices: [
        "It has colorful wildlife photographs on every chapter page",
        "Eli enjoys reading interesting animal facts during car rides",
        "It is very heavy to carry in his backpack and hard to finish in one week",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Sort each note about joining the school garden club into the Pro or Con side of a T-chart.",
      pairs: [
        ["Gets to grow real snap peas and sunflowers outdoors", "Pro (helpful point)"],
        ["Meets on the same afternoon as favorite drawing class", "Con (drawback)"],
        ["Learns how to care for soil and pollinators with friends", "Pro (helpful point)"],
        ["Shoes and sleeves might get muddy right before riding the bus", "Con (drawback)"],
      ],
    },
    check: {
      prompt:
        "Chloe wants to pick a topic for her third-grade animal report: sea otters or snowy owls. She writes only pros for sea otters and leaves the cons column blank. Why should Chloe add at least two cons before deciding?",
      choices: [
        "Adding cons guarantees she will pick snowy owls instead",
        "Seeing drawbacks like fewer library books available gives an honest comparison",
        "Every T-chart must have more cons than pros to count as finished",
      ],
      correct: 1,
    },
    reteach:
      "Build a T-chart like a balance scale. Write the option across the top line. On the left side, list at least two Pros—things that help you, excite you, or fit your schedule. On the right side, list at least two Cons—costs, hassles, or trade-offs. Finally, read both columns together and point to the key reason that tips the scale toward your decision.",
    transfer: {
      setting: "planning a Saturday afternoon",
      prompt:
        "On Saturday, Caleb can either bike to the park with his cousin or stay home to build a cardboard marble run. His T-chart for biking shows Pros: fresh air, sees his cousin, tries the new trail; Cons: chilly wind, needs to pack water. Which decision follows his chart?",
      choices: [
        "Skip checking the chart and complain about the chilly wind all morning",
        "Refuse both activities because neither side has zero cons",
        "Choose the bike ride because seeing his cousin and trying the trail outweigh packing a jacket and water",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A student is deciding whether to volunteer as classroom librarian for a month. Which T-chart setup best supports a reasoned choice?",
      choices: [
        "Listing two real pros (organizing favorite series, helping peers) and two real cons (uses five minutes of recess, requires steady routine), then citing the stronger side",
        "Writing only 'It sounds fun' on the left side and leaving the right side empty",
        "Asking three friends to pick for them without writing down any pros or cons",
      ],
      correct: 0,
      rubric: {
        what: "weighing a real choice with at least two pros and two cons on a T-chart and picking the stronger case",
        notYet: "Picks impulsively or lists details on only one side of the chart without comparing trade-offs.",
        partly: "Lists pros and cons with prompting, needing support to connect the final choice back to the chart.",
        yes: "Independently generates at least two pros and two cons on a T-chart and selects the stronger option with a chart-based reason.",
      },
    },
  },

  "aivo.sel.3.state-both-sides": {
    materials: "two-perspective story cards, double-speech-bubble graphic organizer, and detail highlight strips",
    teach:
      "When two people disagree, it is tempting to pick one hero and one villain. In real life, both sides usually want something understandable! To see the whole picture, write or say two separate perspective sentences—one for each person—and back each sentence with a real clue from the story. For instance: 'Amina wants quiet time to finish her chapter because the test is tomorrow. Leo wants to rehearse his lines aloud because his class play starts soon.' Naming both wants opens the door to fair solutions.",
    guided: {
      prompt:
        "At recess, Jayden wants to play four-square by the official tournament rules so the game stays organized. Priya wants to allow friendly second bounces so younger classmates can stay in longer. Which pair of perspective sentences states both sides accurately?",
      choices: [
        "Jayden wants to ruin Priya's fun; Priya does not care about following any rules at all",
        "Jayden wants clear official rules to keep play organized; Priya wants softer rules so younger kids can stay in",
        "Both Jayden and Priya agree that nobody should play four-square today",
      ],
      correct: 1,
      hint: "Give each person a fair, respectful sentence that explains what they are hoping for.",
    },
    practice: {
      prompt:
        "In a story, twins Sam and Maya share one family tablet after dinner. Sam has a math assignment due at 8:00 a.m. Maya promised her grandmother she would video-call before bedtime. What detail shows Maya's perspective?",
      choices: [
        "Maya wants time on the tablet to keep her promised video call with her grandmother",
        "Maya wants to keep Sam from finishing his math homework on time",
        "Maya only likes using the tablet when Sam needs it for school",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each person in a classroom disagreement to the perspective sentence that states what they want.",
      pairs: [
        ["Student asking to keep the window cracked on a warm day", "Wants fresh, cool air to stay comfortable while working"],
        ["Student sitting right beside the window pulling on a sweater", "Wants the window shut to stop the chilly breeze on their desk"],
        ["Partner wanting to draw the science poster map first", "Wants a clear visual layout before adding written facts"],
        ["Partner wanting to write all the facts before drawing", "Wants to make sure every required science detail fits on the page"],
      ],
    },
    check: {
      prompt:
        "In a story about the class garden, Mateo wants to plant tall sunflowers along the front edge because they look bright from the hallway. Hannah wants low strawberries in front so tall plants do not shade the rest of the bed. Why does stating both wants help?",
      choices: [
        "It proves Mateo's idea is selfish and Hannah's idea is automatically right",
        "It shows the garden club should cancel planting both flowers and berries",
        "It shows both wants make sense, pointing to a blend like tall sunflowers in back and berries in front",
      ],
      correct: 2,
    },
    reteach:
      "Use a Two-Bubble Mat whenever a story has a clash. Put Person A's name in the left bubble and finish: '[Name] wants ___ because ___.' Put Person B's name in the right bubble with the exact same calm frame. Point to the story clue that supports each bubble. Keep blaming words out of both bubbles—your job is to understand each side clearly.",
    transfer: {
      setting: "planning a neighborhood lemonade stand",
      prompt:
        "Two neighbors run a weekend lemonade stand. Elena wants to price cups at 50 cents so more walkers buy a cup. Marcus wants to price cups at 1 dollar so they raise enough money for the animal shelter. Which summary captures both sides fairly?",
      choices: [
        "Elena wants affordable cups so more neighbors join in; Marcus wants higher-priced cups to hit their shelter donation goal",
        "Elena wants to give away free cups; Marcus wants to keep all the money for himself",
        "Elena refuses to listen to Marcus; Marcus refuses to make lemonade",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "During music class, Owen wants to practice the loud drum beat right away so he learns the rhythm, while Clara wants two quiet minutes to read the sheet music first. Which pair of sentences names what each classmate hopes for?",
      choices: [
        "Owen is trying to distract Clara; Clara does not want drums in the band",
        "Owen wants hands-on rhythm practice right away; Clara wants quiet reading time to learn the notes first",
        "Owen wants to switch instruments; Clara wants to skip music class today",
      ],
      correct: 1,
      rubric: {
        what: "stating what both sides want in a disagreement using two fair, detail-backed perspective sentences",
        notYet: "Describes only one side's want or uses blaming language instead of naming each person's goal.",
        partly: "States one side accurately and needs a scaffold prompt to express the second side neutrally.",
        yes: "Independently states what both sides want in two respectful perspective sentences tied to story details.",
      },
    },
  },

  "aivo.sel.3.try-strategy-first": {
    materials: "personal calm-down choice card, five-step strategy strip, and did-it-help check-in scale",
    teach:
      "When frustration or worry hits, trusted adults are always in your corner—and you also have tools you can try right away yourself! Trying a self-chosen strategy first means picking one calm-down tool from your own card (like four-count breathing, wall push-ups, sipping water, or doodling for two minutes), giving it a real try, and then reporting whether it helped using words, a number scale, or a symbol card. If the feeling still feels too big afterward, asking an adult is your smart next move.",
    guided: {
      prompt:
        "During math centers, Aria's fraction tiles keep sliding apart and she feels tears starting. Her personal card lists 'five slow belly breaths' and 'ask teacher for backup.' What should Aria try first?",
      choices: [
        "Push all the tiles onto the floor and put her head down for the rest of math",
        "Wait silently without trying anything until someone notices she is upset",
        "Try five slow belly breaths first, then check whether she feels steadier or still needs her teacher",
      ],
      correct: 2,
      hint: "Start with one tool from Aria's own calm-down list while remembering the teacher stays ready as backup.",
    },
    practice: {
      prompt:
        "Devon feels overwhelmed after missing three spelling words in a row, so he tries his chosen strategy—stretching his shoulders and taking three slow breaths—before raising his hand. Afterward, his chest still feels tight. What is his next move?",
      choices: [
        "Assume he did the breathing incorrectly and hide his spelling paper",
        "Tell or signal his teacher that he tried his breathing tool and still needs backup",
        "Keep repeating the exact same breath twenty times while ignoring his need for help",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each step of 'Try My Strategy First' with what the student does in that moment.",
      pairs: [
        ["Step 1: Notice feeling rising", "Pause before reacting when a task feels overwhelming"],
        ["Step 2: Try own chosen tool", "Use a personal strategy like paced breathing or a brief stretch"],
        ["Step 3: Report how it went", "Show with words, a scale, or a card whether the tool helped"],
        ["Step 4: Use adult backup if needed", "Ask a teacher or counselor calmly if the big feeling is still stuck"],
      ],
    },
    check: {
      prompt:
        "After a noisy indoor recess leaves him tense, Malik uses his chosen wall-push stretch for one minute, then taps 'Helped a lot' on his check-in card. Why does reporting how the tool worked matter?",
      choices: [
        "It helps Malik learn which strategies genuinely calm his body so he can rely on them again",
        "It proves Malik will never need an adult's support for the rest of third grade",
        "It lets classmates vote on whether Malik picked the best stretch",
      ],
      correct: 0,
    },
    reteach:
      "Picture your calm-down tools like a small desk toolkit, with trusted adults standing nearby as your safety net. When a bumpy feeling shows up: first, pick ONE tool you already know works for you. Second, give it a genuine try for a minute or two. Third, check your gauge and report—did it help a lot, a little, or not yet? If 'not yet,' call in your adult backup with pride because you tried first.",
    transfer: {
      setting: "at swimming lessons",
      prompt:
        "At community pool lessons, Maya feels nervous right before jumping into the deep end for the first time. Which move uses 'Try My Strategy First'?",
      choices: [
        "Walk straight back to the locker room without telling the coach",
        "Try her steady counting-breath strategy on the pool edge first, then tell the coach if she still needs a hand",
        "Jump in immediately while holding her breath in panic so nobody notices her nerves",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "While writing a rough draft, Noah gets stuck on his opening sentence and feels frustration climbing. Which sequence shows trying a self-chosen strategy first and reporting the result?",
      choices: [
        "Call the teacher over immediately every time a word feels hard",
        "Tear up the draft paper and announce that writing is impossible",
        "Use his chosen desk hand-squeeze and slow breath first, then mark on his check card whether it helped before asking for help if needed",
      ],
      correct: 2,
      rubric: {
        what: "trying one self-chosen regulation strategy before asking an adult and reporting whether it worked",
        notYet: "Calls for adult rescue immediately on minor frustration or gives up without attempting a known strategy.",
        partly: "Attempts a chosen strategy after a cue, needing a reminder to report back how well it worked.",
        yes: "Independently uses a self-chosen calm-down tool first, uses adult backup when still needed, and reports whether the tool helped.",
      },
    },
  },

  "aivo.sel.3.two-feelings-at-once": {
    materials: "scenario event cards, dual feeling-card mat, and clue-connector strips",
    teach:
      "Can you feel excited and nervous at the exact same minute? Absolutely! Humans hold two feelings at once all the time—like feeling proud you finished third grade's science fair board AND a little sad that the fun project is over, or thrilled for a field trip AND butterflies-nervous about riding a big coach bus. Feeling two mixed emotions does not mean you are confused; it means one real event has more than one part that matters to you.",
    guided: {
      prompt:
        "Tomorrow is the class trip to the planetarium. Tessa keeps smiling about seeing Saturn's rings, yet she also asks twice how dark the dome theater gets. Which two feelings are happening together for Tessa?",
      choices: [
        "Excited about Saturn's rings and nervous about the dark dome",
        "Completely bored and totally sleepy about science trips",
        "Only angry because she does not want to look at planets",
      ],
      correct: 0,
      hint: "Look at both clues in the scene: her smile about Saturn and her repeated question about the dark theater.",
    },
    practice: {
      prompt:
        "Carlos's best friend just won first place in the school art contest while Carlos won an honorable mention. Carlos hugs his friend warmly and also feels a small lump in his throat. What two feelings fit Carlos's clues?",
      choices: [
        "Annoyed at his friend and totally uncaring about the contest",
        "Happy for his friend's win and disappointed he did not place first",
        "Confused about how art contests work and angry at the judges",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Pair each everyday upper-elementary moment with the two mixed feelings it could naturally bring.",
      pairs: [
        ["Moving up to a brand-new classroom next school year", "Excited and nervous"],
        ["Finishing a tricky chapter book you loved reading", "Proud and a little sad it ended"],
        ["Watching your sister score the winning goal while your team lost", "Glad for her and disappointed"],
        ["Stepping up to present a poster you worked hard on", "Proud and uneasy"],
      ],
    },
    check: {
      prompt:
        "During morning meeting, Eli says he feels both relieved and sad on the last day of soccer season. A classmate says, 'You have to pick one—either happy or sad!' How would Harmony explain Eli's feelings?",
      choices: [
        "Eli should cross out the sad feeling because seasons always end eventually",
        "Eli made a mistake because brains only allow one emotion per event",
        "Both feelings are real together—relieved for extra rest and sad to miss his teammates",
      ],
      correct: 2,
    },
    reteach:
      "Imagine holding two different colored marbles in the same palm—both fit at once without canceling each other out! Put one event card in the center of your mat, then place two feeling cards beside it. Next to each feeling card, point to the clue that explains why it is there: 'I feel ___ because of this part, AND I feel ___ because of that part.' Both belong.",
    transfer: {
      setting: "getting a new pet at home",
      prompt:
        "Priya's family adopts a lively shelter puppy. Priya beams while teaching the puppy to sit, yet worries when the puppy chews near her favorite sneakers. Which pair describes Priya's mixed feelings?",
      choices: [
        "Joyful about the new puppy and worried about protecting her sneakers",
        "Completely sorry her family adopted a dog at all",
        "Only thrilled with zero concerns about taking care of a puppy",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Before performing a short poem in front of families, Amir smiles at his parents in the front row while his hands shake holding his index card. Which choice spots both feelings and links each to its clue?",
      choices: [
        "Only scared—smiling just hides that he hates poetry",
        "Only excited—shaking hands always means someone is cold",
        "Glad his parents came to watch (smiling) and nervous about reading onstage (shaking hands)",
      ],
      correct: 2,
      rubric: {
        what: "identifying two feelings occurring simultaneously about one event and pointing to a clue for each",
        notYet: "Names only a single feeling for a mixed-emotion event or states two feelings cannot happen together.",
        partly: "Identifies two feelings for an event, needing a prompt to connect each feeling to a specific clue.",
        yes: "Independently identifies two co-occurring feelings for one event and points to a concrete clue supporting each.",
      },
    },
  },

  "aivo.sel.3.two-solutions-first": {
    materials: "two-options planning mat, problem scenario cards, and choice-reason markers",
    teach:
      "When a problem pops up, our very first idea jumps out fast—and sometimes that first idea is not our strongest one! Holding your first idea until you brainstorm at least a second real solution turns a quick reaction into a thoughtful choice. On your Two-Options Mat, write or place Solution A on the left, think up a different Solution B on the right, compare how each works, and pick the better fit with one clear reason.",
    guided: {
      prompt:
        "Two classmates both want the single pair of left-handed scissors at the exact same moment during a craft project. Maya's first idea is 'Let me use them first since I got here first.' Before choosing, what should Maya do next?",
      choices: [
        "Grab the scissors right away before her first idea gets outvoted",
        "Hold that first idea and brainstorm a second real option, like taking turns by step or asking the teacher for a spare pair",
        "Stop doing the craft project so neither classmate needs scissors",
      ],
      correct: 1,
      hint: "Pause on the very first thought until a second genuinely different solution sits beside it.",
    },
    practice: {
      prompt:
        "Owen realizes he left his reading log at home right before morning check-in. His first idea is to skip telling his teacher and hope nobody notices. Which second solution creates a strong real comparison?",
      choices: [
        "Pretend his dog chewed up the reading log over the weekend",
        "Stick with hiding the empty folder because thinking of a second option takes extra effort",
        "Write his reading minutes on a clean note sheet now and bring the signed log tomorrow",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each everyday problem to a pair of two distinct, workable solutions.",
      pairs: [
        ["Rain cancels outdoor kickball at recess", "Play indoor board games OR lead a gym stretch circuit"],
        ["Three teammates want the same science poster job", "Split the poster into three panels OR rotate jobs halfway"],
        ["Forgot a lunchbox on the kitchen counter", "Get a hot school lunch OR call home via the office"],
        ["Too noisy to focus on spelling review at your table", "Move to a quiet study desk OR put on noise-reducing headphones"],
      ],
    },
    check: {
      prompt:
        "Elena wants to repair a ripped library book page. She brainstorms two ideas: Option A is taping it herself with thick masking tape; Option B is bringing it to the librarian who has clear book-mending tape. Why was coming up with Option B valuable?",
      choices: [
        "Comparing two ideas showed Option B protects the book better than masking tape",
        "Option A and Option B are basically identical, so either one works the same",
        "Thinking of Option B means Elena gets out of reading library books",
      ],
      correct: 0,
    },
    reteach:
      "Train your brain with the 'Park One, Build Two' rule. When a problem lands in front of you, park your very first solution in Box 1—do not act on it yet! Ask yourself, 'What is a totally different way to solve this?' and fill Box 2. Now you have a real choice: compare Box 1 and Box 2, circle the winner, and name one clear reason it came out ahead.",
    transfer: {
      setting: "planning an indoor rainy playdate",
      prompt:
        "Sam invited his friend Devon over to ride scooters, but a thunderstorm starts just before Devon arrives. Sam's first idea is watching videos all afternoon. Which second idea gives Sam two genuine options to compare?",
      choices: [
        "Tell Devon to go home because scooters were the only plan",
        "Build an indoor cardboard obstacle course together, then pick which activity both friends enjoy more",
        "Keep watching videos as the only option so they do not have to decide",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Two partners disagree on whether to illustrate their animal report with hand drawings or printed photos. Which approach demonstrates generating two solutions before picking one?",
      choices: [
        "Insist on hand drawings right away because that was the first thought spoken",
        "Generate two distinct plans—both drawing separate pages OR pairing printed photos with hand-drawn diagrams—and choose one with a reason",
        "Let a third group decide for them without suggesting any solutions",
      ],
      correct: 1,
      rubric: {
        what: "generating at least two distinct solutions to a problem before selecting one with a reason",
        notYet: "Acts immediately on the first impulse without considering a second distinct option.",
        partly: "Produces a second solution with adult prompting and picks one without giving a clear comparison reason.",
        yes: "Independently produces two genuinely different solutions before choosing and states one clear reason why the picked option fits best.",
      },
    },
  },

  // ─────────────────────────────── GRADE 4 ───────────────────────────────

  "aivo.sel.4.adapt-game-rules": {
    materials: "recess game cards, rule-adaptation sticky strips, and accessibility planning prompts",
    teach:
      "Great games are built to include everyone who wants to play—not just the people who move, hear, or speak in one way. Adapting a game means tweaking a rule so a classmate who uses a wheelchair, communicates with an AAC tablet, wears hearing aids, or has sensory needs gets a full, exciting role—not stuck watching from the sidelines as scorekeeper. For example, in Freeze Tag, adding a gentle noodle-tag zone and waving a bright bandana to signal 'unfrozen' keeps the game fair, fun, and welcoming for every player.",
    guided: {
      prompt:
        "Fourth graders are setting up Four-Square at recess, and Diego, who uses a wheelchair, wants to join the court. Which rule adjustment lets Diego take a full, active part in the game?",
      choices: [
        "Allow two bounces on every square or a wider boundary line so every player, including Diego, can rally fully",
        "Ask Diego to sit on the bench and keep count of how many rounds the other players win",
        "Cancel Four-Square completely and tell everyone they can only sit and talk instead",
      ],
      correct: 0,
      hint: "Pick a rule tweak that keeps the real excitement of Four-Square going while giving Diego full play on court.",
    },
    practice: {
      prompt:
        "During indoor board-game Friday, Hannah communicates using a tablet AAC device and wants to play a team guessing game where players normally shout clues aloud. Which change keeps Hannah fully in the round?",
      choices: [
        "Skip Hannah's turn as clue-giver so the rest of the team can shout out loud",
        "Give every clue-giver the option to type, draw, or tap symbols on a board with extra pause time",
        "Tell Hannah she can play only if she speaks every clue without her tablet",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Connect each game access barrier to an inclusive rule change that keeps everyone playing.",
      pairs: [
        ["Red Light, Green Light relies only on shouted voice calls", "Pair voice calls with holding up bright red and green signal cards"],
        ["Tag games feel unsafe or bumpy for a classmate using crutches", "Play walking-only Shadow Tag or use soft foam pool noodles"],
        ["Card game requires holding ten slick cards in one hand", "Offer wooden card holders or place hands behind mini desk folders"],
        ["Loud gym buzzer overwhelms a sensory-sensitive teammate", "Switch to a flashing light or waving flag to mark round changes"],
      ],
    },
    check: {
      prompt:
        "In a relay game, Maya suggests letting her classmate with low vision run alongside a sighted guide holding a shared ribbon tether. Why is Maya's adaptation effective?",
      choices: [
        "It gives her classmate an unfair shortcut to skip half the course",
        "It removes running from the relay so nobody gets any exercise",
        "It keeps the spirit of the relay intact while giving her classmate a real, safe turn",
      ],
      correct: 2,
    },
    reteach:
      "Whenever a classmate wants to join a game, run the three-part Fair Fit check: What part of the game creates a barrier—space, sound, pace, or communication? What small rule change removes that barrier for everyone? Does our classmate get a real, active turn just like everyone else? Remember: making a student 'just the referee' when they wanted to play is not true inclusion—tweaking the rule so they play is.",
    transfer: {
      setting: "at a neighborhood birthday party",
      prompt:
        "At a backyard party, guests plan to play Musical Chairs, and Samir's cousin wears cochlear implants that make loud overlapping music hard to hear clearly. How can Samir adapt the game?",
      choices: [
        "Add a visible waving scarf that drops whenever the music pauses so players can watch or listen",
        "Turn the music volume up to maximum so it echoes across the whole street",
        "Leave Samir's cousin out of Musical Chairs and invite him back only for cake",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A class plans a group trivia game where teams buzz in by slapping a loud desk bell. One teammate has a limb difference that makes slapping a small bell tricky. Which adaptation keeps the game equitable and fun?",
      choices: [
        "Make that teammate only read the question cards while everyone else buzzes",
        "Replace the tiny bell with large tabletop tap pads or raised team color flags that every member can trigger easily",
        "Keep the tiny bell because changing one piece of gear ruins trivia",
      ],
      correct: 1,
      rubric: {
        what: "adapting a game's rules so a peer who moves or communicates differently can participate fully",
        notYet: "Leaves the barrier unchanged or assigns the classmate to a passive sideline role instead of full play.",
        partly: "Suggests an inclusive rule tweak with prompting, needing support to show how the game stays workable for all.",
        yes: "Independently proposes a practical rule adaptation that preserves the game's core fun while giving the classmate a full, active role.",
      },
    },
  },

  "aivo.sel.4.block-report-tell": {
    materials: "digital-scenario decision cards, four-action response mat (block, report, save, tell), and online safety checklist",
    teach:
      "Online games, class chats, and video apps are fun places to connect, and they also come with smart safety habits. You have four clear tools whenever something online feels unkind or unsafe: Block (stop someone from reaching you), Report (flag rule-breaking to the platform), Save (take a screenshot or leave the screen open as proof), and Tell a trusted adult. Minor annoyances like a spam sticker from an unknown player might just need a one-tap block, while unkind bullying, threats, or any stranger asking for private info ALWAYS need Save + Tell an adult right away.",
    guided: {
      prompt:
        "While playing an online building game, an unknown username messages Jordan asking for her real name, school, and a photo of her neighborhood. What is the safest response?",
      choices: [
        "Reply with just her school name since she did not give her street address",
        "Do not reply, save or keep the message visible, block and report the account, and tell a trusted adult right away",
        "Ask the stranger why they want to know before deciding whether to block them",
      ],
      correct: 1,
      hint: "A stranger asking for private details is a serious safety boundary that always calls for adult help plus saving proof.",
    },
    practice: {
      prompt:
        "In a school-approved math-game lobby, an anonymous player keeps spamming silly frog emojis after every round, without saying anything mean or asking personal questions. Which response fits best?",
      choices: [
        "Send twenty angry messages back telling them to leave the game",
        "Delete the entire math app from the tablet and stop doing homework",
        "Mute or block the player with one tap so the chat stays calm and focused",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Decide whether each digital moment can be handled with one tap or requires telling a trusted adult.",
      pairs: [
        ["Unknown user asks what time your parents leave for work", "Needs a trusted adult right away"],
        ["Classmate posts repeated cruel jokes about someone in a group chat", "Needs a trusted adult right away"],
        ["Random player sends goofy dance emojis during a puzzle match", "Handle with one-tap mute or block"],
        ["Pop-up link promises free game coins if you type your home address", "Needs a trusted adult right away"],
      ],
    },
    check: {
      prompt:
        "Why is saving a screenshot or leaving an unkind message on screen helpful before closing the app to tell an adult?",
      choices: [
        "It preserves clear proof so the parent or teacher can see exactly what happened and step in",
        "It lets you forward the mean message to five more friends to start an argument",
        "It automatically blocks every stranger across the whole internet",
      ],
      correct: 0,
    },
    reteach:
      "Use the Digital Stop-Light to pick your move. Green-to-Yellow annoyances (goofy spam, rude loser-emote from an unknown gamer) take a calm one-tap Block or Mute—no fighting back. Red-zone moments (cruel teasing that keeps going, threats, scary images, or ANY request for personal info, passwords, or meeting up) mean Stop, Save the screen, and Tell a trusted parent or teacher immediately. You will never be in trouble for showing a trusted adult something unsafe.",
    transfer: {
      setting: "using a shared family tablet at home",
      prompt:
        "While watching a drawing tutorial on the family tablet, Leo receives a sudden direct message from an account he does not recognize offering free art markers if he types his home address. What should Leo do?",
      choices: [
        "Type only his city name because free markers would help his school project",
        "Leave the message untouched without replying, show his parent right away, and help report/block the sender",
        "Close the app quickly and hide the tablet so nobody knows the message popped up",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "In an after-school coding club forum, someone posts a harsh comment mocking Priya's animation project and telling her to quit coding. Which combination of actions best protects Priya?",
      choices: [
        "Post an even meaner comment under that person's project to get even",
        "Delete her own coding account permanently without telling the club coach",
        "Save a screenshot of the post, use the forum report tool, and show the club coach right away",
      ],
      correct: 2,
      rubric: {
        what: "matching unkind or unsafe online scenarios to block, report, save, or tell-an-adult responses accurately",
        notYet: "Replies directly to unsafe messages, shares private details, or hides serious online harm from adults.",
        partly: "Chooses block or report accurately, needing guidance to recognize when saving proof and telling an adult is required.",
        yes: "Accurately distinguishes one-tap annoyances from adult-required safety moments and applies save, block, report, and tell appropriately.",
      },
    },
  },

  "aivo.sel.4.build-calm-kit": {
    materials: "personal calm-kit checklist, sensory tool cards, quiet break card, and moment-match chart",
    teach:
      "Just like an athlete packs specific gear for rainy days versus sunny games, you can build a personal Calm Kit tailored to what actually steadies YOUR nervous system. A strong Calm Kit mixes tools for different kinds of tough moments: maybe noise-reducing headphones or a calm playlist for sensory overload, a firm putty squeeze or fidget ring for restless energy, a break card for when frustration spikes, and a visual breathing card for pre-quiz jitters. Knowing when each item fits turns a box of objects into a real toolkit.",
    guided: {
      prompt:
        "Amara is assembling her fourth-grade Calm Kit and adds three items: headphones with soft rain sounds, a quiet blue Break Card, and a textured silicone strip taped under her desk. When is the textured silicone strip the best pick?",
      choices: [
        "When the whole cafeteria is echoing loudly during indoor lunch",
        "When she needs to leave the room completely for a five-minute hallway walk",
        "When her hands feel restless during a long teacher read-aloud and she wants to stay seated quietly",
      ],
      correct: 2,
      hint: "Think about which item gives subtle sensory input right at the desk without interrupting listening.",
    },
    practice: {
      prompt:
        "Noah realizes his calm kit only contains drawing paper and colored pencils. When he gets stressed during a crowded fire-drill wait outside, drawing paper does not help much. What would strengthen Noah's kit?",
      choices: [
        "Adding a pocket breathing card or small chew/fidget tool that works hands-free while standing outdoors",
        "Packing three extra packs of colored pencils so he has more shades of blue",
        "Throwing away the drawing paper completely because it failed outdoors",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each personal Calm Kit item with the stressful moment it supports best.",
      pairs: [
        ["Noise-reducing headphones or soft instrumental playlist", "Room feels loud and echoes during busy group work"],
        ["Laminated 2-minute Break Card for desk corner", "Frustration is rising and a brief reset outside the desk helps"],
        ["Firm therapy putty or quiet finger fidget", "Restless, wiggly energy builds during quiet seated instruction"],
        ["4-4-4 box-breathing visual card", "Heart feels jumpy right before presenting or taking a quiz"],
      ],
    },
    check: {
      prompt:
        "Why does a thoughtful Calm Kit match every chosen tool to a specific kind of moment instead of throwing random toys into a pouch?",
      choices: [
        "Random toys are always forbidden inside elementary schools",
        "Matching tools to specific triggers lets you grab what truly regulates that exact feeling without distraction",
        "Every student in fourth grade is required to pack the exact same four items",
      ],
      correct: 1,
    },
    reteach:
      "Build your Calm Kit with a simple 'Tool -> Moment' card tucked inside the lid. Pick three to four calm-down helpers that genuinely work for you—not what looks flashy—and write one line beside each: 'Use headphones when noise spikes,' 'Use break card when chest feels tight,' 'Use putty when legs feel antsy.' When stress shows up, your menu already points straight to the right helper.",
    transfer: {
      setting: "on a long family car trip",
      prompt:
        "Before a three-hour road trip, Tessa wants to pack a travel version of her Calm Kit for moments when she feels cramped or overstimulated by backseat noise. Which kit setup fits the car trip?",
      choices: [
        "A giant wooden easel and loose watercolor jars that spill on bumpy roads",
        "Nothing at all, hoping she never feels bored or cramped during three hours",
        "Headphones with a calm playlist, a quiet lap fidget, and a sketchbook for long stretches",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A student presents a three-item personal Calm Kit card to their teacher. Which plan clearly shows both chosen tools and the exact moment each item helps?",
      choices: [
        "Headphones for noisy group transitions, textured fidget for wiggly seated listening, and a break card for spikes of frustration",
        "Three bouncy superballs labeled 'use anytime I feel like playing during class'",
        "A blank card that says 'I will just try harder not to have any stressed feelings'",
      ],
      correct: 0,
      rubric: {
        what: "assembling a personal calm kit and stating the specific kind of moment each item helps with",
        notYet: "Selects distracting toys or lists tools without explaining what kind of moment each tool supports.",
        partly: "Assembles fitting calming items, needing prompting to match each item to a specific situation or feeling.",
        yes: "Independently builds a tailored calm kit and clearly explains or displays which kind of moment each item supports.",
      },
    },
  },

  "aivo.sel.4.check-effects-on-others": {
    materials: "ripple-effect target mat, stakeholder sticky notes, and draft-choice revision cards",
    teach:
      "Most choices do not stop at your own desk—they send out ripples that touch classmates, teachers, family members, or shared spaces. Before going ahead with a decision, pause to run a Ripple Check: name at least two other people your plan will touch, and trace how it will land for each of them. If your Ripple Check uncovers an unfair bump for someone else, revising the plan before you act shows true maturity and leadership.",
    guided: {
      prompt:
        "Caleb wants to borrow all six shared classroom protractors to build an awesome geometric tower during indoor recess. Running a Ripple Check, which two groups does his choice affect?",
      choices: [
        "Classmates who need a protractor to finish math corrections and the teacher who manages shared tools",
        "Only Caleb himself, because recess is free time for personal projects",
        "Students at a completely different school across town",
      ],
      correct: 0,
      hint: "Think about who else shares those classroom tools right now or right after recess.",
    },
    practice: {
      prompt:
        "During library research, Aria wants to check out all five books on frogs so she has every photo for her poster. After doing a Ripple Check, she realizes three classmates are also researching amphibians today. How should Aria revise her plan?",
      choices: [
        "Check out all five anyway since she walked to the shelf first",
        "Hide two frog books behind the dictionary shelf so nobody else finds them",
        "Check out one or two frog books now, take neat notes, and leave the other copies for classmates",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each draft decision with the hidden ripple effect it creates for someone else.",
      pairs: [
        ["Leaving backpacks sprawled across the narrow hallway aisle", "Creates a tripping hazard for classmates and staff passing by"],
        ["Playing loud tablet videos without headphones in a shared car", "Makes it harder for the driver to concentrate and siblings to read"],
        ["Taking the last twenty clay blocks for one solo sculpture", "Leaves the next art table without clay to start their models"],
        ["Changing club meeting snacks without checking the allergy chart", "Could leave a classmate with food allergies unsafe or excluded"],
      ],
    },
    check: {
      prompt:
        "Owen planned to invite four friends to rehearse a skit in the quiet reading nook while half the class was finishing a science quiz. Why did revising his plan to rehearse in the hallway alcove show strong decision-making?",
      choices: [
        "He gave up on practicing his skit altogether so nobody could hear him",
        "He noticed the ripple effect on quiz-takers and adjusted the spot so both groups succeeded",
        "He moved to the hallway only because the alcove had softer chairs",
      ],
      correct: 1,
    },
    reteach:
      "Draw three quick rings like ripples in a pond. Write your choice in the center ring. In the middle ring, write at least TWO other people who share your space, tools, or schedule. In the outer ring, jot how your choice helps or hurts each person. If anyone lands on the unfair side, tweak your center plan until every ring looks fair.",
    transfer: {
      setting: "at a neighborhood community pool",
      prompt:
        "At the local pool, Mateo wants to practice big cannonball splashes right beside the shallow steps where toddlers and seniors are slowly walking into the water. Applying a Ripple Check, what should Mateo change?",
      choices: [
        "Move to the open deep-water jumping lane away from the steps so everyone stays safe and comfortable",
        "Make even bigger splashes near the steps so everyone cools off faster",
        "Leave the pool deck immediately without swimming at all",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A student is planning to bring a strongly scented slime kit to share at the quiet classroom art table right before lunch. Which response demonstrates checking effects on others and revising when needed?",
      choices: [
        "Open the scented slime anyway because it smells sweet to them personally",
        "Pass the slime under the desk secretly so the teacher does not notice",
        "Check how the scent affects scent-sensitive classmates and lunch cleanliness, then switch to unscented drawing markers for that table",
      ],
      correct: 2,
      rubric: {
        what: "identifying at least two people affected by a decision and revising the plan if an effect is unfair",
        notYet: "Considers only personal preference when deciding and keeps plans unchanged despite clear impacts on others.",
        partly: "Names one affected person with prompting, needing support to revise the draft choice fairly.",
        yes: "Independently identifies at least two other people affected by a choice, traces the impact, and revises unfair plans before acting.",
      },
    },
  },

  "aivo.sel.4.exact-feeling-words": {
    materials: "emotion-family word wheel, exact-feeling swap cards, and neutral event strips",
    teach:
      "Basic words like 'mad,' 'sad,' 'happy,' and 'scared' are a good starting point—yet they are like using only four crayons to paint a sunset! Trading a basic word for a more exact word helps you understand yourself and tell others what you really need. For example, 'mad' could mean mildly annoyed by a tapping pencil or deeply frustrated by a tangled shoelace; 'sad' could mean disappointed by a rained-out picnic or lonely at a new table; 'happy' after a tough test might actually be relieved. Every feeling word is valid—finding the exact fit makes your voice sharper.",
    guided: {
      prompt:
        "Maya studied all week for a tough science quiz. When the teacher hands it back and Maya sees she understood every question, she lets out a huge breath and her shoulders drop. Instead of just 'happy,' which exact word fits best?",
      choices: [
        "Annoyed",
        "Relieved",
        "Disappointed",
      ],
      correct: 1,
      hint: "Think about the specific feeling of tension melting away after something stressful goes well.",
    },
    practice: {
      prompt:
        "Devon looked forward all month to visiting the robotics museum on Saturday, but heavy snow closed the highway and the trip had to be postponed. Instead of just 'sad,' which exact word captures Devon's feeling most closely?",
      choices: [
        "Disappointed",
        "Furious",
        "Embarrassed",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Sort each precise feeling word under the broader basic emotion family it belongs to.",
      pairs: [
        ["Annoyed or irritated", "Anger family"],
        ["Disappointed or discouraged", "Sadness family"],
        ["Relieved or proud", "Happiness family"],
        ["Uneasy or overwhelmed", "Fear and worry family"],
      ],
    },
    check: {
      prompt:
        "During art class, Leo accidentally drops a jar of glitter on the floor while everyone looks over, and his cheeks burn hot. He swaps 'bad' for 'embarrassed.' Why is picking that exact word helpful?",
      choices: [
        "It shows Leo he should stop feeling embarrassed immediately",
        "It replaces a real feeling with a pretend word so nobody notices",
        "It pinpoints the exact feeling—feeling spotlighted by a slip—making it easier to calm down or ask for help",
      ],
      correct: 2,
    },
    reteach:
      "Use the Feeling Zoom Lens whenever a basic word feels too blurry. Start with the big family—Anger, Sadness, Happiness, or Worry—then zoom in one click. Ask: How intense is it, and what caused it? A small buzz of anger from interruptions is annoyed; anger when effort gets stuck is frustrated; sadness when hopes get let down is disappointed; joy when worry lifts is relieved. No feeling is right or wrong—exact words just fit better.",
    transfer: {
      setting: "after a music recital",
      prompt:
        "After practicing a tricky guitar chord for three weeks, Zoe plays it cleanly during her family recital and beams while holding her guitar. Trading 'good' for a sharper word, which fits Zoe's moment best?",
      choices: [
        "Lonely",
        "Proud",
        "Uneasy",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A classmate's neighbor keeps clicking a ballpoint pen over and over during silent reading. The classmate is not furious, just mildly bothered. Which exact feeling word replaces 'mad' most accurately?",
      choices: [
        "Annoyed",
        "Terrified",
        "Relieved",
      ],
      correct: 0,
      rubric: {
        what: "replacing basic feeling words with exact, situation-fitting emotion words without judging any feeling",
        notYet: "Uses only broad labels like good, bad, mad, or sad even when exact choices fit the event clearly.",
        partly: "Matches exact feeling words to basic families with a chart cue, needing help selecting the best fit for new events.",
        yes: "Independently swaps basic feeling words for precise words like annoyed, disappointed, relieved, or proud that match real scenarios.",
      },
    },
  },

  "aivo.sel.4.find-hidden-expectations": {
    materials: "new-setting observation cards, watch-and-ask checklist, and clarifying question stems",
    teach:
      "Not every rule is printed on a giant poster! When you enter a brand-new place—like a substitute teacher's room, a visiting science lab, a community chess club, or a friend's house—there are often unwritten expectations everyone seems to follow. You do not have to guess nervously in the dark. Use the Watch-Then-Ask move: first, pause and observe what two or three people around you are doing (where shoes go, how turns start, voice volume); second, ask one clear, polite clarifying question to confirm.",
    guided: {
      prompt:
        "Sam walks into the neighborhood maker-space club for the very first time and notices three kids placing their backpacks inside wooden cubbies and putting on safety goggles before touching tools. What completes the Watch-Then-Ask strategy?",
      choices: [
        "Keep his backpack on and grab a glue gun immediately to save time",
        "Stand frozen by the door for twenty minutes without saying a word",
        "Place his backpack in a cubby too and ask a club helper, 'Do we all grab goggles from that shelf before starting?'",
      ],
      correct: 2,
      hint: "Combine copying what you observed with one short confirming question.",
    },
    practice: {
      prompt:
        "On her first visit to her friend Priya's home, Hannah sees neat rows of sneakers lined up on a woven mat right inside the entryway, though nobody mentioned a shoe rule. Which move shows reading the unwritten expectation?",
      choices: [
        "Walk onto the living room rug in muddy boots because nobody told her not to",
        "Slip off her shoes beside the mat and ask politely, 'Should I leave my sneakers right here?'",
        "Carry her sneakers around the house in her hands the entire afternoon",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each observation in a new setting with the smart clarifying question that confirms the unwritten rule.",
      pairs: [
        ["Everyone in the new art studio puts a clothespin on their folder", "Should I clip my name pin to my portfolio too?"],
        ["Library visitors place browsed books on a wooden cart instead of reshelving", "Do finished books go on the return cart instead of back on the shelf?"],
        ["Kids at the neighborhood chess club tap a quiet wooden clock after moves", "Are we playing with clocks today, or can I try a casual untimed round first?"],
        ["Substitute teacher writes three warmup steps on the side whiteboard", "Should we start the warmup steps right away before morning attendance?"],
      ],
    },
    check: {
      prompt:
        "Why is asking one clarifying question after watching others helpful, even when you think you already spotted the unwritten rule?",
      choices: [
        "Confirming politely prevents mix-ups and shows respect for how the new space runs",
        "Asking proves that the host forgot to hang up enough signs",
        "Watching others never gives any useful clues about how a place works",
      ],
      correct: 0,
    },
    reteach:
      "When you walk into unfamiliar territory, switch on your 'Two Eyes, One Question' radar. Two Eyes: scan the room for 15 seconds—where are coats, what volume are voices, how do people wait for turns? One Question: check your hunch with a friendly adult or peer using a crisp line like 'How do people usually sign up here?' or 'Where should I set my bag?' People appreciate clear questions.",
    transfer: {
      setting: "visiting a local nature center",
      prompt:
        "At a wetland nature center, Mateo steps onto a wooden observation deck where visitors are whispering and raising binoculars toward nesting herons. What should Mateo do?",
      choices: [
        "Shout loudly to ask his cousin if he sees any frogs in the pond",
        "Tap on the wooden railing to try to make the herons fly closer",
        "Lower his voice to match the deck and ask a ranger softly if photos without flash are allowed",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Elena joins a fourth-grade orchestra rehearsal for the first time and observes students wiping down music stands and loosening violin bows before packing up. Which action demonstrates discovering and confirming an unwritten expectation?",
      choices: [
        "Pack her case without touching her bow and head straight out the door",
        "Follow the routine she noticed and ask her stand partner, 'Do we stack all the music stands by the back wall afterward?'",
        "Tell the conductor the rehearsal should have a giant poster listing every cleanup step",
      ],
      correct: 1,
      rubric: {
        what: "identifying an unwritten expectation in a new setting by observing peers and asking one clarifying question",
        notYet: "Acts without scanning the new setting's cues or avoids checking unclear routines altogether.",
        partly: "Observes what others do in a new setting, needing support to form a polite clarifying question.",
        yes: "Independently observes behavioral cues in an unfamiliar setting and asks a clear, polite clarifying question to confirm.",
      },
    },
  },

  "aivo.sel.4.friendship-checkin": {
    materials: "post-conflict check-in scripts, next-time plan cards, and cool-down readiness scale",
    teach:
      "Even close friends have bumpy moments and falling-outs—an argument does not automatically end a friendship. Once both people have had time to cool down, a Friendship Check-In repairs the bridge. It takes two brave, simple steps: first, open the check-in gently by speech, written note, or symbol card ('Hey, are we okay to talk about yesterday?'); second, name one concrete thing you will handle differently next time ('Next time we both want to pitch, let's switch after two innings').",
    guided: {
      prompt:
        "Yesterday at recess, Maya and Claire argued over kickball rules and stopped talking for the rest of the afternoon. Today both feel calmer. Which opener starts a healthy Friendship Check-In?",
      choices: [
        "Tell three other classmates that Claire ruined kickball yesterday",
        "Walk over calmly and ask, 'Hey Claire, are we okay to talk? Next time we disagree on a rule, let's check the posted chart first'",
        "Pretend nothing happened forever and sit across the room from Claire all week",
      ],
      correct: 1,
      hint: "Look for checking in kindly after cooling down PLUS naming one concrete change for next time.",
    },
    practice: {
      prompt:
        "After snapping at his friend Leo during a stressful poster deadline, Amir feels shy talking aloud right away, so he writes a short note for Leo's desk. What should Amir include so it works as a real check-in?",
      choices: [
        "Write only 'You were being way too slow yesterday so I got stressed'",
        "Leave a blank sticker on Leo's desk with no message about what happened",
        "Write 'Are we okay? I'm sorry I snapped—next time I feel stressed on a project, I'll take a breather instead of rushing you'",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Pair each past friendship bump with a helpful 'next time' habit to suggest during a check-in.",
      pairs: [
        ["Both friends talked over each other planning a skit", "Next time, let's write ideas on sticky notes before voting"],
        ["One friend walked off without saying they needed quiet space", "Next time, I'll show my quiet card or say I need five minutes"],
        ["Friends argued over who got first turn on a shared tablet", "Next time, let's set an even turn plan before opening the app"],
        ["A teasing joke went too far and hurt a friend's feelings", "Next time, I'll check in right away and skip jokes about things that sting"],
      ],
    },
    check: {
      prompt:
        "Why does naming one thing to do differently next time make a friendship check-in much stronger than just saying 'Are we fine now?'",
      choices: [
        "It helps prevent the exact same clash from repeating and shows real commitment to the friendship",
        "It guarantees the two friends will never disagree on anything ever again",
        "It proves which friend was 100 percent to blame for the argument",
      ],
      correct: 0,
    },
    reteach:
      "After a falling-out, wait until the storm passes, then use the 'Check + Change' two-step. Step 1 (Check): open gently via voice, note, or AAC—'Are we okay?' or 'Can we reset?' Step 2 (Change): offer one forward-looking tweak you will try next time, starting with 'Next time, I can...' Focusing on the future helps both friends feel safe jumping back in.",
    transfer: {
      setting: "after a heated neighborhood board game",
      prompt:
        "Over the weekend, Nadia and her neighbor Tariq had a tense argument during a board game and ended the afternoon early. On Monday at the bus stop, how can Nadia do a strong friendship check-in?",
      choices: [
        "Bring up the score from Saturday to prove she should have won",
        "Walk past Tariq without waving until he apologizes first",
        "Ask 'Hey Tariq, are we cool after Saturday? Next time a rule feels fuzzy, let's read the rulebook together before rolling'",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Two friends stopped sitting together after a mix-up over saving lunch seats. Now one friend is ready to repair things. Which response includes both a gentle check-in and a concrete plan for next time?",
      choices: [
        "Ask 'Are we okay to sit together again? Next time, let's agree before lunch where we're meeting so nobody feels left wondering'",
        "Say 'You shouldn't have gotten upset about a lunch seat—just forget it'",
        "Ask a third student to tell the friend to move seats without talking directly",
      ],
      correct: 0,
      rubric: {
        what: "initiating a post-conflict check-in with a friend and naming one concrete change for next time",
        notYet: "Avoids the friend indefinitely, restarts the argument, or demands the friend make all the changes.",
        partly: "Checks in kindly ('Are we okay?'), needing a prompt to suggest one concrete habit to adjust next time.",
        yes: "Independently opens a respectful check-in by speech, note, or symbol strip and proposes one realistic change for next time.",
      },
    },
  },

  "aivo.sel.4.midpoint-goal-check": {
    materials: "midpoint goal tracker, green/yellow status markers (on-track vs. stuck), and step-revision strips",
    teach:
      "Setting a personal goal is exciting—and checking in halfway is what actually helps you finish it! At the midpoint of a multi-day goal, you pause to look honestly at each step and mark it either On-Track or Stuck. A stuck step does not mean you should scrap the whole goal; it just gives you useful data. Pick ONE stuck step and adjust it—make the piece smaller, pick a calmer time of day, or add a support—then keep going with your upgraded plan.",
    guided: {
      prompt:
        "Chloe set a two-week goal to read a 140-page chapter book by reading 10 pages every night after dinner. At Day 7 (the midpoint), she has only read 30 pages because she feels too sleepy after dinner. How should Chloe adjust her stuck step?",
      choices: [
        "Close the book forever because she missed her original nightly plan",
        "Keep the exact same after-dinner slot and hope she magically stops feeling sleepy",
        "Mark 'reading after dinner' as stuck and shift her 10 pages to right after afternoon snack when she feels alert",
      ],
      correct: 2,
      hint: "Keep the goal alive by tweaking the ONE step that is getting stuck—the time of day.",
    },
    practice: {
      prompt:
        "Halfway through building a cardboard volcano for Friday's science showcase, Ben checks his plan: Step 1 (gather box and bottle) is On-Track, Step 2 (shape papier-mâché) is On-Track, and Step 3 (paint and label five volcano parts in one evening) looks Stuck because it is too huge for one sitting. What is the best revision?",
      choices: [
        "Break Step 3 into two smaller chunks—paint Wednesday afternoon and add neat labels Thursday",
        "Skip adding the five required labels completely to save effort",
        "Throw out the finished papier-mâché cone and switch to a different project",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each stuck midpoint step with the smart adjustment that gets the goal moving again.",
      pairs: [
        ["Forgetting to practice recorder scales after school", "Move practice to right before snack and put a checklist on the fridge"],
        ["Trying to memorize twenty vocabulary words in one huge sitting", "Split into five smaller words per day with flashcard review"],
        ["Getting distracted trying to organize a messy binder during noisy homeroom", "Ask to tidy the binder during quiet study period with a folder map"],
        ["Getting stuck alone on a tricky diorama hinge", "Add one support step: ask the art teacher for a quick cardboard demo"],
      ],
    },
    check: {
      prompt:
        "Why is checking progress at a goal's midpoint far better than waiting until the final deadline night?",
      choices: [
        "Midpoint checks guarantee every single step will automatically stay green",
        "Spotting a stuck step halfway gives you time to shrink, reschedule, or add support while you can still succeed",
        "Waiting until the end means you never have to look at your checklist",
      ],
      correct: 1,
    },
    reteach:
      "Treat a Midpoint Goal Check like a pit stop in a long road trip: you do not turn the car around just because a tire needs air! Lay out your goal steps and tag each one green (On-Track) or yellow (Stuck). Pick one yellow step and apply one of three fixes: Smaller Piece, Better Time, or Added Support. Write the updated step onto your tracker and keep rolling.",
    transfer: {
      setting: "practicing free throws before a weekend league",
      prompt:
        "Marcus set a 10-day goal to practice basketball dribbling in his driveway every morning before the school bus. At Day 5, he notices he has missed three mornings because his shoes and coat take too long to gather. Which midpoint fix works best?",
      choices: [
        "Pack his backpack and set his sneakers by the door the night before—or shift dribbling to right after school",
        "Cancel his basketball goal since mornings have not gone smoothly",
        "Wake up without eating breakfast so he has extra driveway minutes",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "At the halfway point of a two-week multiplication fact goal, Lena checks her chart: 2s, 5s, and 10s are On-Track, while 7s and 8s are Stuck. Which action models a complete midpoint goal check?",
      choices: [
        "Erase the 7s and 8s from her goal sheet so everything looks finished",
        "Mark 7s and 8s as Stuck, switch to practicing just three 7s facts per day with a visual array card, and continue",
        "Keep staring at the full 100-fact sheet hoping 7s and 8s sink in by themselves",
      ],
      correct: 1,
      rubric: {
        what: "evaluating personal goal steps at the midpoint as on-track or stuck and revising one stuck step",
        notYet: "Abandons the goal when a step stalls or repeats an unworkable plan without reviewing progress.",
        partly: "Identifies which step is stuck at the midpoint, needing support to pick a realistic adjustment.",
        yes: "Independently marks steps as on-track or stuck at the midpoint, adjusts one stuck step realistically, and resumes the plan.",
      },
    },
  },

  "aivo.sel.4.name-feeling-response": {
    materials: "empathy response sorting cards, feeling-reflection sentence frames, and peer role-play prompts",
    teach:
      "When a classmate tells you how they feel—like 'I'm really frustrated my tower fell' or 'I'm nervous about switching schools'—they usually do not want a lecture or to be told their feeling is silly. One of the kindest social skills you can practice is answering by naming their feeling back without judging it: 'That sounds really frustrating after you worked so hard,' or 'Starting somewhere new can feel super nerve-wracking.' Naming a feeling shows you heard them and makes them feel less alone.",
    guided: {
      prompt:
        "During art cleanup, Tariq says quietly, 'I feel super discouraged because my clay bowl cracked right in half.' Which reply names Tariq's feeling without judging or brushing it off?",
      choices: [
        "Say 'That sounds really discouraging, especially after you spent all period shaping it'",
        "Say 'It's just a tiny clay bowl—you shouldn't feel sad over something small'",
        "Say 'Well, you probably pressed the clay walls way too thin when you started'",
      ],
      correct: 0,
      hint: "Choose the line that reflects Tariq's discouraged feeling warmly without telling him he is overreacting.",
    },
    practice: {
      prompt:
        "Before the fifth-grade band preview, Sofia tells her seatmate, 'I feel kind of nervous about trying out an instrument in front of everybody.' Which response validates Sofia's feeling with care?",
      choices: [
        "Say 'There is nothing to be nervous about, so just stop worrying about it'",
        "Say 'That makes sense—trying something brand-new in front of a crowd can feel pretty nerve-wracking'",
        "Say 'I'm not nervous at all because I already know how to play drums'",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each peer reply into 'Names the feeling without judging' or 'Dismisses or judges the feeling.'",
      pairs: [
        ["That sounds super frustrating when the computer froze right before saving", "Names the feeling without judging"],
        ["You are making way too big a deal out of losing one recess game", "Dismisses or judges the feeling"],
        ["It makes sense that you feel disappointed about missing the field trip", "Names the feeling without judging"],
        ["Nobody else cried about that quiz, so cheer up right now", "Dismisses or judges the feeling"],
      ],
    },
    check: {
      prompt:
        "When Leo tells Maya he feels overwhelmed by three homework folders, Maya taps a symbol card that reads 'That sounds stressful' and sits calmly beside him. Why is Maya's response effective?",
      choices: [
        "She solved all of Leo's homework problems so he did not have to try",
        "She convinced Leo that homework is never stressful for fourth graders",
        "She reflected Leo's feeling respectfully without judging it or rushing to fix him",
      ],
      correct: 2,
    },
    reteach:
      "When someone shares a feeling, pause your 'Fix-It' button and switch on your 'Mirror' button first. Use a simple, warm frame: 'That sounds [feeling word],' or 'I can hear you're feeling [feeling word] about that.' Watch out for shrinking words like 'at least,' 'just get over it,' or 'you shouldn't feel...' Even a single sentence or AAC tap that names their feeling without judgment opens real trust.",
    transfer: {
      setting: "walking home after soccer practice",
      prompt:
        "Walking home from practice, Eli tells his teammate Clara, 'I feel embarrassed that I tripped over the soccer ball during the scrimmage.' Which response answers Eli's feeling with care?",
      choices: [
        "Say 'Everyone forgets trips in two seconds, so stop bringing it up'",
        "Say 'Oof, tripping during a scrimmage can feel really embarrassing—I'm glad you kept playing though'",
        "Say 'You should tie your cleats tighter next time so you don't trip'",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A classmate tells you, 'I'm annoyed that my partner did not bring their half of our poster notes today.' Which reply models naming a peer's feeling without judging or minimizing it?",
      choices: [
        "Say 'Don't be annoyed—you can just do the whole poster yourself tonight'",
        "Say 'Maybe you weren't a very good group leader this week'",
        "Say 'That sounds really annoying when you were counting on those notes to finish together'",
      ],
      correct: 2,
      rubric: {
        what: "responding to a classmate's stated feeling by naming it back respectfully without judgment or dismissal",
        notYet: "Minimizes, lectures, blames, or tells the classmate they should not have that feeling.",
        partly: "Offers a kind comment with support, needing a frame reminder to directly name the classmate's feeling.",
        yes: "Independently responds via speech, writing, or symbol strip by naming the peer's feeling warmly without judging or dismissing it.",
      },
    },
  },

  "aivo.sel.4.name-learning-needs": {
    materials: "learning-supports menu card, class-schedule grid, and self-advocacy request strips",
    teach:
      "Every learner's brain concentrates and stays regulated under slightly different conditions. One fourth grader focuses best sitting near the whiteboard with a written checklist; another stays steady with a quiet corner break, a discreet desk fidget, or a two-minute movement stretch between long subjects. Knowing what helps you learn—and when during the school day you need it—lets you speak up for your own needs clearly and proudly.",
    guided: {
      prompt:
        "During long afternoon writing blocks, Devon notices his legs bounce nonstop and his mind wanders after fifteen minutes, yet taking a brief standing stretch or using a chair resistance band helps him finish strong. Which statement clearly names his learning need and when he uses it?",
      choices: [
        "Say 'I just hate writing and never want to sit in fourth grade'",
        "Say 'I need to skip afternoon writing completely every Tuesday and Thursday'",
        "Say 'Using a chair band or a quick standing stretch halfway through writing helps my body settle so I can focus'",
      ],
      correct: 2,
      hint: "Look for naming BOTH the specific support and the exact class moment when it helps.",
    },
    practice: {
      prompt:
        "Nadia focuses well during hands-on science labs, yet gets overloaded when math instructions have five spoken steps in a row. Which self-advocacy plan matches Nadia's learning need?",
      choices: [
        "Keep guessing the steps silently so nobody thinks she needs a checklist",
        "Ask for or copy a numbered step strip on her desk during multi-step math lessons",
        "Ask to leave math class every day and go back to the science lab instead",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each learning or regulation support with the school moment where it helps most.",
      pairs: [
        ["Quiet corner seat or headphones", "Independent reading when hallway and classroom sounds feel loud"],
        ["Brief wall-push or stretch break", "Midway through a long double-period seated test or essay"],
        ["Discreet desk fidget or chair band", "Listening to a 15-minute read-aloud while feeling wiggly"],
        ["Printed checklist or visual schedule strip", "Transitioning through multi-step morning routines or projects"],
      ],
    },
    check: {
      prompt:
        "Why is naming BOTH the support you need AND the exact moment you use it better than just telling a teacher 'I need help'?",
      choices: [
        "It gives the teacher clear, practical details so the right support is ready at the exact moment it makes a difference",
        "It lets you demand special rules that apply only to games and recess",
        "It means you never have to check whether the support is still working later in the year",
      ],
      correct: 0,
    },
    reteach:
      "Fill in your two-blank Learning Needs sentence: 'A support that helps me learn or stay regulated is ___, and I use it most during ___.' Think back over your week—when did your brain feel sharpest, and when did it feel foggy or overloaded? Naming a quiet corner, fidget, movement break, or written directions is a strength: it shows you know how your own brain works best.",
    transfer: {
      setting: "starting a new after-school robotics club",
      prompt:
        "On the first day of robotics club, Mateo knows he gets overwhelmed when everyone talks over each other while sorting tiny robot screws. How can Mateo share his learning need with the club coach?",
      choices: [
        "Drop out of robotics club before trying a single build",
        "Tell the coach, 'Working at a quieter edge table or wearing headphones during parts-sorting helps me stay focused'",
        "Wait until he feels completely overwhelmed and walk out of the room without explaining",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A fourth grader fills out a 'How I Learn Best' index card for a substitute teacher. Which card clearly names one real support and when they use it?",
      choices: [
        "Support: quiet reading corner or privacy screen; When: during independent math and reading work blocks",
        "Support: no homework ever; When: every afternoon of the whole school year",
        "Support: sitting near my best friend so we can chat; When: during quiet quizzes",
      ],
      correct: 0,
      rubric: {
        what: "naming one learning or regulation support that helps them and specifying when they use it",
        notYet: "Cannot identify a helpful support or selects distracting preferences unrelated to learning or regulation.",
        partly: "Names a helpful support such as a fidget or quiet space, needing a cue to specify which moments or classes it fits.",
        yes: "Independently names or selects a genuine learning/regulation support and clearly explains the specific class or moment it helps.",
      },
    },
  },

  "aivo.sel.4.negotiate-and-rotate": {
    materials: "group role cards (recorder, materials lead, timekeeper, presenter) and multi-round rotation chart",
    teach:
      "In group projects, everyone often reaches for the exact same fun job—like drawing the poster or running the lab timer—while nobody raises a hand for cleanup or note-taking. Fair teams negotiate roles openly and rotate them across rounds! First, each member states or signals their top preference and listens to everyone else's pick. Next, the team agrees on Round 1 jobs and writes Round 2 swaps onto a Rotation Chart right away, so everyone gets a turn at favorite roles and shares the routine jobs equally.",
    guided: {
      prompt:
        "Three lab partners—Priya, Jonah, and Sam—all want to pour the liquids during a two-round science investigation. The other two roles are Data Recorder and Materials Manager. How can they negotiate fairly?",
      choices: [
        "Agree on who pours in Round 1 (by rock-paper-scissors or volunteer trade) and write the other partners into Pourer for Round 2 on the rotation chart",
        "Let the loudest speaker pour liquids during both rounds while the others watch",
        "Have all three partners grab the beaker at the exact same moment so nobody waits",
      ],
      correct: 0,
      hint: "A fair split honors everyone's voice now AND guarantees role swaps on the rotation chart for the next round.",
    },
    practice: {
      prompt:
        "In a four-person book club with weekly roles (Discussion Starter, Quote Finder, Illustrator, Summarizer), Maya served as Illustrator last week and wants to draw again, while Tariq has never had a turn as Illustrator yet. What does the rotation chart tell the group to do?",
      choices: [
        "Keep Maya as Illustrator all month since her drawings look the neatest",
        "Drop the Illustrator job completely so nobody argues about drawing",
        "Rotate Tariq into Illustrator this week while Maya picks a new role she has not tried yet",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each group-role negotiation step to the teamwork action that shows it.",
      pairs: [
        ["Share preferences", "Each teammate names or taps the role they hope to try"],
        ["Listen to others", "Hear why a classmate also wants a turn at that job"],
        ["Agree on Round 1 split", "Assign each member one clear job so all tasks are covered"],
        ["Fill the Rotation Chart", "Schedule who shifts into each role during Round 2 so turns stay fair"],
      ],
    },
    check: {
      prompt:
        "Why does filling out the Round 2 row on the rotation chart before Round 1 even starts reduce arguments in group work?",
      choices: [
        "It makes Round 1 take half the time so nobody finishes their job",
        "Teammates who take a less-favorite job first can see in writing that their turn at a preferred job is locked in next",
        "It lets one teammate secretly trade away all of their responsibilities",
      ],
      correct: 1,
    },
    reteach:
      "Think of a Rotation Chart like a Ferris wheel of jobs: nobody stays stuck at the bottom seat all day! Step 1: everyone points to or says their preferred job. Step 2: if two people want the same role, make a fair deal for Round 1 and immediately write the swap into Round 2. Step 3: when Round 2 begins, slide each name down one row so every voice and skill shines.",
    transfer: {
      setting: "doing weekly family kitchen chores",
      prompt:
        "Three siblings share three nightly dinner jobs: setting the table, clearing dishes, and sweeping crumbs. Everyone loves setting the table and dislikes sweeping. How can they apply negotiate-and-rotate at home?",
      choices: [
        "Make the youngest sibling sweep every night for the whole month",
        "Refuse to help with dinner until parents buy a robot vacuum",
        "Agree on Monday's split and post a weekly chart on the fridge rotating all three jobs every evening",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "During a two-day geography map project, Leo and Clara both want to color the mountain ranges, while neither wants to alphabetize the map key. Which plan shows negotiating roles and rotating fairly?",
      choices: [
        "Both ignore the map key and leave it unfinished when the project is collected",
        "Leo starts the map key while Clara colors mountains on Day 1, and they record swapping roles on Day 2 on their rotation chart",
        "Clara does both jobs alone so they do not have to discuss splitting tasks",
      ],
      correct: 1,
      rubric: {
        what: "negotiating group task roles by hearing preferences and using a rotation chart to swap roles next round",
        notYet: "Insists on keeping one preferred role every round or refuses to participate when not assigned a first choice.",
        partly: "Agrees to a split for one round with adult guidance, needing a reminder to set up next-round rotation.",
        yes: "Independently states preferences, listens to peers, agrees on a fair Round 1 split, and uses a rotation chart for Round 2.",
      },
    },
  },

  "aivo.sel.4.pressure-decision-steps": {
    materials: "four-step STOP-OPTIONS-OUTCOMES-CHOOSE card, peer-pressure scenario deck, and refusal/exit script strips",
    teach:
      "Peer pressure can feel loud and sudden—like friends daring you to sneak into a closed hallway, copy someone's test, or leave a classmate out to look cool. When pressure hits, run the four Decision Steps: STOP (pause before reacting), OPTIONS (picture two or three choices), OUTCOMES (trace who gets hurt or stays safe under each), and CHOOSE (pick your safe move plus a ready-made refusal or exit line). Having a calm exit line practiced ahead of time—like 'Nah, I'm not doing that; let's shoot hoops instead' or 'I'm heading back to class'—keeps you steady.",
    guided: {
      prompt:
        "Before lunch, two older kids dare Marcus to pull the hallway fire-exit door just to see if the buzzer really sounds. Walking through Stop -> Options -> Outcomes -> Choose, what is Marcus's safest outcome check and exit line?",
      choices: [
        "Pull the door quickly so the older kids laugh and think Marcus is brave",
        "Notice the alarm could scare the whole school and cause safety trouble, then say 'Nope, not worth it—I'm going to lunch' and walk away",
        "Tell another third grader to pull the door instead so Marcus stays out of trouble",
      ],
      correct: 1,
      hint: "Run the Outcomes step honestly—what happens to everyone if that door opens?—then choose a clear exit line.",
    },
    practice: {
      prompt:
        "During silent spelling check, a friend whispers, 'Slide your paper over so I can copy number seven—come on, be a real friend!' Which response uses the decision steps and a clear refusal line?",
      choices: [
        "Cover her paper calmly, say 'No, I don't share test answers—I can help you study after class,' and stay focused",
        "Slide her paper halfway across the desk so her friend stops whispering",
        "Yell loudly across the classroom that her friend is trying to cheat",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each refusal or exit strategy to the peer-pressure line that shows it.",
      pairs: [
        ["Direct calm 'No'", "No thanks, I'm not climbing onto the storage shed roof"],
        ["Suggest a safer swap", "Let's skip pranking the bus driver and play trivia instead"],
        ["Walk-away exit", "I'm not into taking his backpack—I'm heading back to the swings"],
        ["Blame a house or school rule", "My parents are super strict about staying on the sidewalk, so I'm out"],
      ],
    },
    check: {
      prompt:
        "Why is the STOP step—taking even three calm seconds before answering—the most important first move during peer pressure?",
      choices: [
        "It lets your friends repeat the dare until you finally give in",
        "It proves you are scared to talk to classmates your own age",
        "It interrupts the rush to please the crowd so your thinking brain can check real outcomes",
      ],
      correct: 2,
    },
    reteach:
      "Memorize the pocket code S-O-O-C: Stop, Options, Outcomes, Choose. Stop means freeze your feet and breathe. Options means ask 'Do I go along, suggest something safer, or walk away?' Outcomes means check 'Does this keep me and others safe and proud tomorrow?' Choose means deliver a short, firm refusal line—no long speech needed—and move toward a safe group or adult.",
    transfer: {
      setting: "biking at the neighborhood park",
      prompt:
        "At the park bike path, two neighborhood kids urge Zoe to bike through a fenced construction mud pit even though orange Keep Out tape is up. Which choice follows S-O-O-C and keeps Zoe safe?",
      choices: [
        "Check the risk of nails or falls, say 'No way, that pit looks unsafe—I'm staying on the paved loop,' and ride on the path",
        "Ride straight into the pit first so the other kids do not call her cautious",
        "Take down the orange tape so it no longer looks against the rules",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A group of classmates pressures Noah to hide a new student's lunchbox as a 'joke.' Walking through the four decision steps, which response picks a safe refusal or exit line?",
      choices: [
        "Hide the lunchbox under a bench for just two minutes so the group stays happy",
        "Laugh nervously and walk away without returning the lunchbox someone already hid",
        "Recognize hiding someone's lunch hurts and breaks trust, say 'Count me out, that's not funny to me,' and leave the group or tell an adult if needed",
      ],
      correct: 2,
      rubric: {
        what: "walking a peer-pressure scenario through stop-options-outcomes-choose and selecting a safe refusal or exit line",
        notYet: "Goes along with unsafe dares or responds with aggression instead of using a calm decision step.",
        partly: "Identifies unsafe outcomes with adult prompting, needing a strip to pick a clear refusal or exit line.",
        yes: "Independently walks through stop, options, outcomes, and choose, delivering a clear, safe refusal or exit line.",
      },
    },
  },

  "aivo.sel.4.spot-exclusion": {
    materials: "social-scene illustration cards, exclusion-detector checklist, and empathy thought-bubble strips",
    teach:
      "Leaving someone out does not always sound like shouting 'Go away!' Often exclusion happens in quieter ways: a group turns their chairs in a tight closed circle, passes notes over one teammate's head, makes weekend plans loudly while skipping one person at the table, or never passes the ball to a new player. Spotting exclusion means noticing who is being shut out, naming the exact move that closed the door, and imagining how being left out likely feels on the inside.",
    guided: {
      prompt:
        "At lunch, four classmates huddle close together whispering about a Saturday movie trip while Elena sits right at the end of their bench eating quietly. Whenever Elena asks a question, nobody answers. Who is being left out, and how might that feel?",
      choices: [
        "Elena is being excluded by the closed huddle and ignored questions, which likely feels lonely and hurt",
        "Nobody is excluded because Elena technically has a seat on the same wooden bench",
        "The four classmates are excluded because Elena asked them a question during lunch",
      ],
      correct: 0,
      hint: "Look past where Elena is sitting and notice how the group's body language and silence shut her out.",
    },
    practice: {
      prompt:
        "During gym basketball, four players pass back and forth rapidly for five straight minutes while never once passing to Samir, even when he stands wide open waving near the hoop. Which move caused the exclusion?",
      choices: [
        "Samir wearing different colored sneakers from the other four players",
        "Repeatedly refusing to pass the ball to an open teammate on their own squad",
        "The gym teacher blowing the whistle to start the basketball period",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each subtle or direct exclusion move with the likely feeling it triggers for the person left out.",
      pairs: [
        ["Turning backs to form a tight circle when a peer walks up", "Feeling unwelcome and invisible"],
        ["Splitting a 3-person table into 'just us two' for partner work", "Feeling rejected and awkward"],
        ["Never passing the ball to one teammate during a whole scrimmage", "Feeling discouraged and left out"],
        ["Switching to secret nicknames whenever one classmate sits nearby", "Feeling uneasy and shut out"],
      ],
    },
    check: {
      prompt:
        "Why is learning to spot quiet exclusion moves—like closed body circles or ignoring someone's ideas—just as important as noticing obvious mean words?",
      choices: [
        "Quiet exclusion never hurts anyone's feelings as much as shouting does",
        "Spotting exclusion only helps adults assign seating charts",
        "Quiet exclusion still stings deeply, and noticing it is the first step toward opening the circle back up",
      ],
      correct: 2,
    },
    reteach:
      "Put on your 'Circle Checker' glasses in any group scene. Ask three quick questions: First, who is standing or sitting on the outside edge? Second, what specific action—like turning shoulders away, whispering secrets, or skipping turns—kept them out? Third, if I were standing in their shoes right now, what feeling might sit in my chest? Spotting exclusion clearly prepares you to widen the circle.",
    transfer: {
      setting: "at an after-school STEM club",
      prompt:
        "At STEM club, two friends build a bridge together and keep grabbing every popsicle stick away from Aria, a third teammate assigned to their table, without asking for her ideas. What is happening for Aria?",
      choices: [
        "Aria is being shut out of the team build by hogging materials and skipping her voice, likely leaving her frustrated and unwanted",
        "Aria is being treated kindly because she does not have to do any hard gluing",
        "Nothing unfair is happening because the bridge is getting built smoothly",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "In a recess scenario, a group loudly invites everyone at the swings to play Kick the Can except Ben, who stands two feet away waiting for a turn. Which analysis identifies both the exclusion move and its likely feeling?",
      choices: [
        "Ben excluded himself by standing near the swings; he probably feels totally relaxed",
        "Everyone forgot Ben was there; he probably feels amused by the surprise",
        "Ben is excluded by being pointedly skipped during an open invite right beside him, which likely feels lonely and stung",
      ],
      correct: 2,
      rubric: {
        what: "identifying who is being excluded, the action causing exclusion, and how it likely feels to them",
        notYet: "Misses quiet exclusion cues or assumes the left-out peer feels unbothered without examining the scene.",
        partly: "Identifies who is left out accurately, needing prompting to name the excluding move or describe the likely feeling.",
        yes: "Independently identifies who is excluded, names the specific excluding move, and describes how that exclusion likely feels.",
      },
    },
  },

  "aivo.sel.4.think-feel-do-triangle": {
    materials: "laminated Think-Feel-Do triangle mat, dry-erase markers, and everyday neutral event cards",
    teach:
      "Your thoughts, feelings, and actions are connected like the three corners of a triangle! When an everyday event happens—say, you miss the morning bus—the thought that pops into your head ('My whole day is ruined now!') shapes your feeling (panicked and miserable), which steers your action (snapping at your dad and shutting down in homeroom). When you map an event onto a Think-Feel-Do Triangle, you discover something powerful: swapping in a steadier thought ('I missed the bus, which stinks, yet I can still get a ride and catch up') shifts both your feeling and your next action.",
    guided: {
      prompt:
        "Event: Clara gets a B- on a math test she thought would be an A. On her triangle, she maps Thought: 'I'm terrible at math and will never get fractions' -> Feeling: discouraged -> Action: shoves the test deep into her backpack without checking mistakes. How could changing the Thought corner shift her triangle?",
      choices: [
        "Changing the thought to 'Math is pointless anyway' makes her feel even more discouraged",
        "Changing the thought to 'I understood most parts and can review the two fraction problems I missed' leads to feeling determined and asking for a quick review",
        "Keeping the exact same thought automatically changes her action into asking for help",
      ],
      correct: 1,
      hint: "Look at how a realistic, balanced thought opens up a steadier feeling and a helpful next step.",
    },
    practice: {
      prompt:
        "Event: Jonah waves to his friend Omar across the playground, and Omar keeps walking toward the gym doors without waving back. Which Think-Feel-Do map shows a calm, flexible thought instead of jumping to hurt assumptions?",
      choices: [
        "Thought: 'Omar hates me now' -> Feeling: crushed -> Action: ignores Omar all afternoon",
        "Thought: 'I should never wave to anyone at recess again' -> Feeling: angry -> Action: sits alone all week",
        "Thought: 'Omar might not have seen me from across the yard' -> Feeling: calm and curious -> Action: says hi to Omar inside",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Place each piece from a 'dropped lunch tray' example onto the right corner of the Think-Feel-Do Triangle.",
      pairs: [
        ["Everyone is going to laugh at me all week", "Thought corner"],
        ["Embarrassed and hot-cheeked", "Feeling corner"],
        ["Grab napkins, clean up, and ask the lunch helper for a fresh plate", "Action corner"],
        ["Spills happen to everybody—I can clean this up and move on", "Thought corner"],
      ],
    },
    check: {
      prompt:
        "Maya won a close spelling bee round, thought 'All that practice really paid off,' felt proud, and thanked her study partner. What does Maya's triangle demonstrate?",
      choices: [
        "The Think-Feel-Do Triangle connects thoughts, feelings, and actions in positive moments as well as tough ones",
        "Triangles only work when something goes badly at school",
        "Feelings always happen first with zero connection to thoughts or actions",
      ],
      correct: 0,
    },
    reteach:
      "Draw a big triangle on your desk mat and label the corners THINK (top), FEEL (left), and DO (right), with the neutral Event written right outside the top. First, trace your original loop from Event -> Think -> Feel -> Do. Next, test a 'Thought Swap' at the top corner using an accurate, realistic sentence—not fake cheerfulness, just honest facts—and watch how the left and right corners shift alongside it.",
    transfer: {
      setting: "waiting for rain to clear before a camping trip",
      prompt:
        "Event: Rain delays pitching the tent by an hour during a family camping trip. Leo's first thought is 'This whole weekend is wrecked,' making him grumpy and refusing to play cards in the car. Which Thought Swap helps Leo's triangle?",
      choices: [
        "Think 'Rain always ruins everything I look forward to' so he stays curled up silently",
        "Think 'The rain is frustrating right now, yet it should pass soon so we can play cards while waiting' -> feels patient -> joins the card game",
        "Think 'I will pretend it is sunny outside' -> runs out into the storm without a raincoat",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Event: A fourth grader forgets their library book at home on return day. Which completed Think-Feel-Do Triangle correctly distinguishes Thought, Feeling, and Action AND shows a helpful thought shift?",
      choices: [
        "Original: 'I always forget everything' -> stressed -> hides from librarian; Shifted: 'I forgot today, so I'll tell the librarian and pack it tonight' -> steadier -> communicates honestly",
        "Original: feeling 'walked away' -> thought 'angry' -> action 'forgot the book'",
        "Original: 'I forgot today' -> feeling 'homework' -> action 'feeling nervous'",
      ],
      correct: 0,
      rubric: {
        what: "mapping an everyday example onto a think-feel-do triangle and showing how changing the thought shifts feeling and action",
        notYet: "Mixes up thoughts, feelings, and actions or cannot link a thought change to a different outcome.",
        partly: "Places thought, feeling, and action accurately on the triangle, needing support to test a revised thought.",
        yes: "Independently maps a real neutral example onto thought, feeling, and action and demonstrates how an accurate thought shift changes feeling and action.",
      },
    },
  },

  "casel.sm.cope.4": {
    materials: "desk coping-script cards, pause-and-return timer strip, and strategy reflection tally",
    teach:
      "Frustration during hard learning—like a stubborn multi-step math problem, a jammed zipper, or a tricky paragraph—is completely normal and never means you are not smart. A Coping Script is a short, steady anchor sentence you say aloud, whisper, tap on AAC, or flip up on your desk, like 'I can pause and come back' or 'One calm breath, then check step one.' The magic happens when you pair the script with real action: actually take your brief pause, steady your breathing, and return to finish the task.",
    guided: {
      prompt:
        "Halfway through a tough long-division worksheet, Sam erases the same box three times until the paper nearly rips and his jaw clenches. Which move shows using a coping script AND acting on it?",
      choices: [
        "Flip his script card up, mutter it angrily, and immediately keep scrubbing the paper harder",
        "Crumple the whole worksheet into the recycling bin and walk away permanently",
        "Say or display 'I can pause and come back,' set his pencil down for three slow breaths, then return to check step one",
      ],
      correct: 2,
      hint: "A coping script works when you both say/show the anchor line AND follow through with the brief pause and return.",
    },
    practice: {
      prompt:
        "During coding class, Priya's animated character keeps spinning upside down instead of jumping. She feels hot frustration rising. She taps 'Pause, breathe, try one fix' on her desk strip. What completes the strategy?",
      choices: [
        "Step back from the screen for a 30-second stretch, calm her shoulders, and return to inspect one code block",
        "Close the laptop lid for the rest of the class so she never has to see the glitch again",
        "Click random buttons rapidly without reading any code blocks",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Pair each frustrating task moment with the coping script and follow-through step that fits it.",
      pairs: [
        ["Stuck rewriting an essay opening sentence three times", "Say 'I can pause and come back' -> sip water -> jot one rough starter line"],
        ["Art origami fold tears right near the final corner", "Say 'Mistakes are fixable' -> take 3 slow breaths -> grab a fresh square"],
        ["Tangled violin string right before group warm-up", "Display 'Stay steady, ask step by step' -> pause -> signal the music teacher"],
        ["Lost track halfway through a multi-step fraction word problem", "Whisper 'One piece at a time' -> pause 20 seconds -> underline only Step 1"],
      ],
    },
    check: {
      prompt:
        "Tessa displays her coping card 'I can pause and come back,' takes four paced breaths at her desk, and then successfully finishes the final two science questions. What showed that Tessa's coping script worked?",
      choices: [
        "She felt zero frustration during the entire school day",
        "She followed through on her brief pause and returned to complete the task steadily",
        "She convinced her partner to answer the last two questions for her",
      ],
      correct: 1,
    },
    reteach:
      "Think of a Coping Script like pressing Pause on a video game—it does not erase your level, it just stops the chaos so you can regroup! Follow three clear beats: Beat 1, Show or Say your script ('I can pause and come back'—spoken, written, signed, or tapped). Beat 2, Take the short reset (three deep breaths, shoulder roll, or water sip). Beat 3, Come back to just the very next tiny step.",
    transfer: {
      setting: "learning a tricky chord during music practice at home",
      prompt:
        "Practicing piano at home, Owen misses the same left-hand measure four times in a row and feels ready to slam the lid shut. How can Owen apply his coping script strategy?",
      choices: [
        "Keep pounding the exact same keys harder without resting his hands",
        "Decide piano is impossible and hide the music book under his bed",
        "Say 'I can pause and come back,' stand up for a one-minute stretch and breath, then return to try the measure slowly",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "While assembling a tricky cardboard bridge in STEM, Clara's tape keeps curling and collapsing the deck. Which sequence demonstrates saying or displaying a coping script and acting on it effectively?",
      choices: [
        "Leave the bridge collapsed on the floor and complain to the next table",
        "Say or display 'I can pause and come back,' step back for three slow breaths, then return to try shorter tape strips",
        "Say 'I can pause and come back' aloud without stopping, while tearing off even longer messy strips",
      ],
      correct: 1,
      rubric: {
        what: "saying or displaying a coping script during a frustrating task, following through with a brief reset, and returning to the task",
        notYet: "Shuts down, throws materials, or keeps escalating during frustration without pausing or using a coping script.",
        partly: "Says or displays a coping script after a teacher prompt, needing support to complete the reset and return to work.",
        yes: "Independently says or displays a fitting coping script during frustration, acts on the brief reset, and returns to continue the task.",
      },
    },
  },

  // ─────────────────────────────── GRADE 5 ───────────────────────────────

  "aivo.sel.5.compare-without-ranking": {
    materials: "everyday tradition scenario cards, two-column compare chart, and respectful-language editing strips",
    teach:
      "Families and cultures around the world—and even right on the same block—handle everyday routines in wonderful, varied ways. One household greets elders with a respectful bow or palms together, while another shakes hands or hugs; one family eats from shared platters at the center of the table, while another serves individual plates before sitting down. Comparing without ranking means noticing real differences with curiosity while avoiding ranking words like 'normal,' 'weird,' 'right,' or 'better.' Two traditions can work differently and both deserve equal respect.",
    guided: {
      prompt:
        "On two scenario cards, Mei's family removes shoes at the front mat and wears indoor slippers, while Jordan's family keeps everyday shoes on downstairs and leaves boots only on snowy days. Which description compares both households without ranking them?",
      choices: [
        "Mei's family follows the cleaner rule while Jordan's family is a bit messy about floors",
        "Mei's household switches to indoor slippers at the door, and Jordan's household wears regular shoes inside except on snowy days—both ways work for their homes",
        "Jordan's family does things the normal way while Mei's family follows an unusual extra rule",
      ],
      correct: 1,
      hint: "Look for neutral, factual descriptions of both homes with zero words calling one smarter, cleaner, or more normal.",
    },
    practice: {
      prompt:
        "During a fifth-grade culture share, a classmate writes: 'In Mateo's family, everyone eats a big hot dinner late at 8:00 p.m., which is strange compared to eating at the proper time of 5:30 p.m.' How should that sentence be revised so it stays rank-free?",
      choices: [
        "Some families share a big hot meal around 8:00 p.m., while other families gather for dinner around 5:30 p.m.",
        "Eating dinner at 8:00 p.m. is much fancier than eating an early dinner at 5:30 p.m.",
        "Mateo's family should probably try eating earlier so their routine matches everyone else's",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Classify each comparison statement as either 'Rank-free and respectful' or 'Ranks one way as better.'",
      pairs: [
        ["Some households eat with chopsticks and others use forks or bread to scoop food", "Rank-free and respectful"],
        ["Using forks is obviously the correct way to eat rice neatly", "Ranks one way as better"],
        ["One family celebrates New Year in January while another celebrates Lunar New Year in spring", "Rank-free and respectful"],
        ["Loud, big family greetings are much friendlier than quiet bows", "Ranks one way as better"],
      ],
    },
    check: {
      prompt:
        "Why does calling your own family's custom 'the normal way' create an unfair rank even if you do not say a mean word?",
      choices: [
        "Because every family in the world must follow identical meal and greeting schedules",
        "Because 'normal' means rare and unusual in everyday English",
        "Because labeling one familiar way 'normal' quietly treats other families' customs as odd or less valid",
      ],
      correct: 2,
    },
    reteach:
      "When describing two different family or cultural ways of doing something, run a quick Rank Scan on your sentences. Replace judging adjectives ('weird,' 'proper,' 'normal,' 'better,' 'messier') with clear action words ('uses,' 'gathers,' 'greets,' 'serves'). A clean sentence frame helps: 'In one tradition, people ___; in another tradition, people ___; both show care in their own way.'",
    transfer: {
      setting: "visiting a friend's family celebration",
      prompt:
        "After visiting his friend Aisha's family dinner where guests scooped stew with warm flatbread from a shared dish, Sam tells his cousin about it. Which summary describes the experience respectfully without ranking?",
      choices: [
        "They skipped using forks, which felt super weird compared to regular dinners",
        "At Aisha's house everyone shared stew from a central platter using flatbread, while at our house we serve separate bowls with spoons—both ways made dinner feel welcoming",
        "Shared platters are way better than separate bowls and our family is doing dinner wrong",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Two scenario cards show greeting traditions: Card A describes pressing palms together with a gentle nod; Card B describes offering a firm handshake and smile. Which statement accurately compares both without ranking?",
      choices: [
        "One greeting tradition honors guests by pressing palms together with a nod, while another welcomes guests with a handshake and smile; both express warmth and respect",
        "A handshake is the professional standard while pressing palms together is only for special shows",
        "Nodding with pressed palms is far more polite than shaking someone's hand",
      ],
      correct: 0,
      rubric: {
        what: "describing two family or cultural traditions accurately without ranking one above the other",
        notYet: "Calls one tradition normal, better, weird, or improper when comparing different customs.",
        partly: "Describes two customs accurately, needing a prompt to spot and fix subtle ranking words.",
        yes: "Independently describes two family or cultural traditions factually, keeps language rank-free, and revises ranking statements respectfully.",
      },
    },
  },

  "aivo.sel.5.fairness-check": {
    materials: "two-column Benefits-and-Costs audit card, group decision scenarios, and fair-revision sticky notes",
    teach:
      "A group vote can feel quick, yet sometimes a majority choice dumps all the hassle onto one or two quiet teammates. Running a Fairness Check tests any group decision with two sharp questions: Who benefits from this plan, and who carries the cost (extra work, lost turn, unfair burden)? When the chart shows one group gaining while someone else pays unfairly, a responsible fifth grader speaks up and proposes a balanced adjustment.",
    guided: {
      prompt:
        "A five-person science team votes 4–1 to meet at Maya's house after school to finish their model. Four teammates live on Maya's street, while Leo lives across town and has no ride there. Running a Fairness Check, what is the split?",
      choices: [
        "Every single teammate benefits equally because 4 out of 5 voted yes",
        "Leo benefits the most because he gets to skip working on the science model",
        "Four teammates gain convenience while Leo carries the entire cost of being left out—switching to an after-school library session makes the split fair",
      ],
      correct: 2,
      hint: "Look beyond the 4–1 vote count and check who gains ease versus who gets stuck carrying the cost.",
    },
    practice: {
      prompt:
        "Four fifth graders run a class bake-table display. Three friends choose the fun job of decorating the banner together while assigning Nadia alone to sweep, wash every tray, and haul the heavy boxes afterward. Which fairness check and revision fixes this?",
      choices: [
        "Keep the split because Nadia is really fast at hauling heavy boxes",
        "Notice three friends take all the fun benefit while Nadia carries the entire cleanup cost; split decorating and cleanup across all four members",
        "Cancel the class display completely so nobody ever has to wash a tray",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each group-decision detail to whether it belongs under 'Who benefits,' 'Who carries the cost,' or 'Fair adjustment.'",
      pairs: [
        ["The three students who already own tablets get to finish research early", "Who benefits"],
        ["Two students without home devices fall behind on the group slides", "Who carries the cost"],
        ["Schedule all slide building during school lab hours so every member has a laptop", "Fair adjustment"],
        ["Only the quietest teammate gets stuck cleaning out every glue bottle daily", "Who carries the cost"],
      ],
    },
    check: {
      prompt:
        "During recess planning, a class tests its new soccer-field schedule: Monday/Wednesday for big scrimmages, Tuesday/Thursday for casual passing games, Friday rotating choice. Why does this schedule pass a Fairness Check?",
      choices: [
        "Both competitive players and casual players share the field benefits fairly without pushing one group off the grass all week",
        "Competitive players get every single day of the week because more kids voted for scrimmages",
        "Nobody is allowed to play soccer at all, so nobody benefits or pays any cost",
      ],
      correct: 0,
    },
    reteach:
      "Draw a simple scale labeled BENEFITS on the left pan and COSTS on the right pan. Drop the names of who gets the good parts on the left, and who gets the extra work, lost access, or hassle on the right. If the exact same names keep landing on the Cost pan while other names sit on the Benefit pan, tip the scale back to level by trading shifts, picking an accessible spot, or rotating turns.",
    transfer: {
      setting: "planning a neighborhood movie night",
      prompt:
        "Five neighbors plan an outdoor movie night. Three older kids vote for a scary movie starting at 9:30 p.m., which leaves two younger neighbors unable to stay awake or feel comfortable watching. Which revision balances benefits and costs?",
      choices: [
        "Keep the 9:30 p.m. scary movie because three is bigger than two",
        "Tell the two younger neighbors to watch through the window from inside their houses",
        "Start an all-ages adventure film at 7:30 p.m. so everyone enjoys the gathering, or schedule two separate age-matched nights",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A student council committee proposes charging $5 per ticket for the fifth-grade spring dance to fund fancy decorations, realizing several families cannot spare extra money right now. Which fairness check and change addresses the cost imbalance?",
      choices: [
        "Keep the $5 fee and tell students who cannot pay to stay home quietly",
        "Note that paying attendees get fancy decor while families on tight budgets carry the cost of exclusion; switch to free entry with student-made decorations or quiet sponsor vouchers",
        "Raise the ticket price to $10 so decorations look even brighter",
      ],
      correct: 1,
      rubric: {
        what: "auditing a group decision for who benefits and who carries the cost and proposing a fairer revision when imbalanced",
        notYet: "Treats any majority vote as automatically fair without checking who bears extra burden or exclusion.",
        partly: "Identifies who benefits and who pays the cost with prompting, needing support to propose a balanced change.",
        yes: "Independently maps benefits and costs of a group choice, evaluates fairness accurately, and proposes a concrete fairer alternative.",
      },
    },
  },

  "aivo.sel.5.if-then-trigger-plan": {
    materials: "if-then planning strip, personal trigger inventory, and rehearsal check-off box",
    teach:
      "When a known trigger hits in real time—like a roaring cafeteria, an unexpected pop quiz, or crowded hallway lockers—trying to invent a calm-down plan on the spot is tough because your brain is already busy! An If-Then Plan solves that ahead of time: 'IF [my exact trigger happens], THEN I will [my exact doable move].' For instance: 'If the cafeteria echo gets overwhelming, then I will slide to the quieter end bench or pop in my soft earplugs.' Rehearsing the plan once—and tracking whether it helped—turns preparation into calm habit.",
    guided: {
      prompt:
        "Devon knows crowded hallway transitions after lunch reliably leave him feeling tense and jumpy. Which sentence is a clear, usable If-Then Plan for Devon?",
      choices: [
        "If the hallway gets packed right after lunch, then I will wait thirty seconds beside the door and walk along the outer wall edge",
        "If the hallway gets loud, then I will magically stop noticing all noise around me",
        "Whenever school feels stressful, then I should probably just do better next time",
      ],
      correct: 0,
      hint: "Strong If-Then plans pair ONE specific trigger situation with ONE concrete action Devon can actually carry out right then.",
    },
    practice: {
      prompt:
        "Elena wrote an If-Then Plan: 'If a classmate accidentally bumps my desk during art, then I will exhale slowly and count to four before speaking.' On Wednesday a neighbor bumps her elbow and Elena uses the plan. What finishes the cycle?",
      choices: [
        "Forget about the plan completely since it only needed to be written once",
        "Assume she should never feel annoyed by bumped desks again",
        "Mark on her tracker whether the breath-and-count step helped steady her so she knows to keep or tweak it",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each specific IF trigger with a concrete, realistic THEN action.",
      pairs: [
        ["If the cafeteria volume climbs above my comfort zone", "Then I sit at the end seat or put on my soft earplugs"],
        ["If a group debate starts getting loud and heated", "Then I hold up a timeout hand and ask for a one-minute pause"],
        ["If a schedule change cancels a class I looked forward to", "Then I jot the new schedule on a sticky note and take three slow breaths"],
        ["If I freeze on the first hard question of a math test", "Then I circle it, skip to an easier question, and come back later"],
      ],
    },
    check: {
      prompt:
        "Compare Plan A ('If I get upset, then I'll calm down') with Plan B ('If a fire drill bell rings unexpectedly, then I'll cover my ears and stay right beside my line buddy'). Why is Plan B far more effective?",
      choices: [
        "Plan B is much longer, and longer sentences always prevent stress",
        "Plan B pinpoints the exact trigger AND gives a concrete step the brain can execute automatically",
        "Plan A is stronger because it leaves room to invent anything during a loud alarm",
      ],
      correct: 1,
    },
    reteach:
      "Think of an If-Then Plan like writing one clean line of code for your own brain! The IF half names the exact doorway, sound, or moment that sets off stress—never vague words like 'bad day.' The THEN half names one doable physical or communication move you already have permission to use. Test-run your plan once in rehearsal or real life, then check the box: Helped, Partly Helped, or Swap Action.",
    transfer: {
      setting: "riding a noisy afternoon school bus",
      prompt:
        "Amara knows the bumpy, chattering bus ride home often leaves her drained before homework. Which If-Then Plan best prepares Amara for the bus?",
      choices: [
        "If the bus feels noisy right after boarding, then I will choose a window seat near the front and listen to my calm playlist on headphones",
        "If the bus gets noisy, then I will yell over the whole bus telling everyone to sit silently",
        "If the bus is loud, then I will refuse to board and wait outside alone",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A fifth grader gets flustered whenever a teacher calls on them before they have organized an answer. Which complete If-Then Plan and check-in demonstrates this skill?",
      choices: [
        "If the teacher calls on me, then I will stare at my shoes and hope they skip me permanently",
        "If class feels hard, then I will try to stay calmer overall",
        "If I get called on before I'm ready, then I will say or show 'May I have thirty seconds to think?'—then try it once and mark whether it helped",
      ],
      correct: 2,
      rubric: {
        what: "writing a concrete if-then plan for a personal trigger, rehearsing or applying it once, and evaluating whether it helped",
        notYet: "Writes vague wishes ('be calm') without linking a specific trigger to a doable action.",
        partly: "Builds a concrete if-then statement with guidance, needing support to test it and note whether it helped.",
        yes: "Independently creates a concrete if-then plan for a known trigger, applies or rehearses it once, and marks whether it helped.",
      },
    },
  },

  "aivo.sel.5.intent-vs-impact": {
    materials: "two-lens Intent-and-Impact cards, scenario transcripts, and repair-move stems",
    teach:
      "Have you ever tried to help or tell a funny joke, only to realize your words or move actually stung someone? That gap is the difference between Intent (what you meant to do) and Impact (how it actually landed on the other person). Good intentions matter—they show you were not trying to be cruel—AND impact still matters just as much. Even when your intent was kind or accidental, taking care of the real impact ('I meant to joke around, yet I see that embarrassed you—I'm sorry, I'll stop') protects trust and friendship.",
    guided: {
      prompt:
        "Wanting to be helpful during group art, Jonah grabs Priya's paintbrush and 'fixes' the sky on her canvas without asking. Priya's eyes fill with frustration because she wanted her sky painted her own way. How do Intent and Impact separate here?",
      choices: [
        "Jonah's intent was mean and the impact was helpful to Priya's grade",
        "Jonah's intent was to help improve the painting, while the impact was taking away Priya's control and upsetting her",
        "Because Jonah meant to help, Priya has no real reason to feel upset",
      ],
      correct: 1,
      hint: "Name what Jonah was trying to do in one phrase, and how it actually felt for Priya in a separate phrase.",
    },
    practice: {
      prompt:
        "In the hallway, Marcus playfully mimics Owen's slight stutter to get a laugh from his friends, genuinely thinking Owen will find it silly too. Owen looks down quietly and walks away hurt. What is Marcus's best next move?",
      choices: [
        "Tell Owen he needs to lighten up because Marcus meant it as a harmless joke",
        "Ignore Owen for the rest of the week so nobody brings the hallway up again",
        "Acknowledge the hurt impact directly—'I wasn't trying to hurt you, yet I see that stung; I'm sorry and I won't mock your voice'",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Identify whether each sentence describes the actor's Intent, the real Impact on the peer, or a Care-for-Impact repair move.",
      pairs: [
        ["Chloe wanted to save her shy friend from having to speak onstage", "Actor's intent"],
        ["Her friend felt brushed aside because she had practiced her lines all week", "Impact on the other person"],
        ["I'm sorry I spoke over your part—next presentation I'll check with you first", "Care-for-impact repair move"],
        ["Sam meant his loud nickname as a friendly tease during gym", "Actor's intent"],
      ],
    },
    check: {
      prompt:
        "If someone accidentally steps on your foot in a crowded hallway, they did not mean to hurt you—yet your toe still throbs! How does that everyday picture explain Intent vs. Impact?",
      choices: [
        "Even with zero bad intent, caring people still apologize and check on the real impact instead of arguing 'I didn't mean to'",
        "If you did not mean to bump someone, their foot stops hurting right away",
        "Only intentional harm ever deserves an apology or check-in",
      ],
      correct: 0,
    },
    reteach:
      "Put two glasses on your desk—label the left lens INTENT ('What were they aiming for?') and the right lens IMPACT ('How did it actually land?'). Notice that both lenses can tell different truths at the exact same time: kind intent + hurtful impact happens often! Never use 'I didn't mean it!' as an eraser. Instead say, 'My intent was ___, AND I see the impact was ___—let me make that right.'",
    transfer: {
      setting: "posting a photo in a family or team group chat",
      prompt:
        "Excited to celebrate her robotics team's win, Tessa posts a candid photo of teammates in the team chat where Tariq was blinking with messy hair. Tessa meant to celebrate; Tariq feels embarrassed seeing it shared. What should Tessa do?",
      choices: [
        "Leave the photo up and insist Tariq looks totally fine because she was trying to be nice",
        "Take the photo down right away, apologize for posting without asking, and offer to share a group shot Tariq likes",
        "Delete the entire robotics chat group out of panic",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "During reading group, Mateo loudly announces, 'Here, I'll read Elena's page so she doesn't get stuck!' Mateo meant to save Elena stress, yet Elena feels humiliated in front of the table. Which response accurately labels intent, labels impact, and repairs the impact?",
      choices: [
        "Intent: hurt Elena; Impact: helped the reading group finish smoothly; Next move: ask the teacher to reassign seats",
        "Intent: help Elena; Impact: zero harm because Mateo had kind intentions; Next move: keep reading Elena's pages",
        "Intent: help Elena avoid stress; Impact: left Elena feeling embarrassed; Next move: apologize privately and ask before ever stepping in on her turn",
      ],
      correct: 2,
      rubric: {
        what: "separating an actor's intent from the impact on another person and choosing a repair that addresses the impact",
        notYet: "Dismisses the other person's hurt whenever intent was good, or merges intent and impact into one label.",
        partly: "Labels intent and impact separately with prompting, needing support to pick an impact-focused repair.",
        yes: "Independently labels intent and impact as two distinct realities and selects a caring repair move even when intent was positive.",
      },
    },
  },

  "aivo.sel.5.keep-change-feedback": {
    materials: "Keep-and-Change feedback cards, peer draft excerpts, and feedback-receiver response stems",
    teach:
      "Giving and receiving feedback is how writers, coders, scientists, and artists level up their craft. When giving feedback, use the Keep-and-Change frame tied strictly to the work—never the person: name ONE specific strength to keep ('Keep your clear labeled volcano diagram') and ONE specific, actionable change to try ('Change the yellow title ink to dark navy so it reads clearly from the back'). When receiving feedback, resist arguing it down right away—listen calmly, say 'Thank you for pointing that out,' or ask a curious clarifying question.",
    guided: {
      prompt:
        "Noah reads Maya's rough draft of a persuasive paragraph about longer recess. Maya has a strong opening fact, yet her middle sentences repeat the exact same point twice. Which feedback uses the Keep-and-Change frame respectfully?",
      choices: [
        "Say 'Your paragraph is repetitive and pretty boring to read right now'",
        "Say 'Everything looks totally awesome—don't touch a single word!'",
        "Say 'Keep your strong opening health fact; try changing the second repeated line into a new reason like helping focus in class'",
      ],
      correct: 2,
      hint: "Look for one specific detail tied to the writing to keep AND one concrete, helpful suggestion to improve.",
    },
    practice: {
      prompt:
        "During peer review of his science slideshow, Leo receives Keep-and-Change feedback: 'Keep your crisp frog habitat photos; try trimming the long text paragraph on Slide 3 into three short bullet points.' How does Leo show strong feedback-receiving skills?",
      choices: [
        "Say 'Thanks—could you show me which three details on Slide 3 stand out most for bullets?'",
        "Interrupt right away and argue that his long paragraph is actually way smarter than bullets",
        "Cross his arms silently and refuse to look at Slide 3 during revision time",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each feedback-exchange line to its role in constructive peer review.",
      pairs: [
        ["Keep the clear color key on your map—it makes reading regions effortless", "Work-focused 'Keep' note"],
        ["Try adding labels to the x-axis so readers know the units right away", "Work-focused 'Change' note"],
        ["Thank you, I hadn't noticed the font size was tiny from three feet away", "Constructive way to receive feedback"],
        ["Well, you didn't read my slide carefully enough to understand it", "Arguing feedback down"],
      ],
    },
    check: {
      prompt:
        "Why does tying both 'Keep' and 'Change' strictly to the work itself—instead of saying 'You are sloppy' or 'You are awesome'—help a classmate revise successfully?",
      choices: [
        "Because compliments about the work are forbidden in fifth-grade rubrics",
        "Because naming specific traits of the work shows exactly what worked and what concrete edit improves the next draft",
        "Because teammates should never speak directly to one another during workshops",
      ],
      correct: 1,
    },
    reteach:
      "Wear two clear hats during peer workshops. With your Giver Hat on, aim your spotlight at the page, slide, or model—never the classmate's character—and offer one concrete Keep plus one doable Change. With your Receiver Hat on, remember feedback is free coaching, not an attack! Take a breath, keep your defense shield lowered, and reply with either 'Thanks for spotting that' or 'Can you give an example of what you mean?'",
    transfer: {
      setting: "rehearsing a band duet with a partner",
      prompt:
        "Practicing a flute-and-clarinet duet before the spring concert, Clara tells her partner Samir, 'Keep your steady tempo in the first section; try playing slightly softer during my solo melody in measure twelve.' How should Samir respond?",
      choices: [
        "Insist Clara just needs to play her flute louder instead of asking him to adjust",
        "Pack up his clarinet early because Clara noticed one thing to adjust",
        "Say 'Good catch, thanks—let's run measure twelve again so we can hear the balance'",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A partner shares an illustrated comic explaining the water cycle. The drawings are vivid and funny, yet the arrows pointing from evaporation to condensation are missing. Which response models giving Keep-and-Change feedback?",
      choices: [
        "Say 'Keep your vivid, funny water-droplet drawings; try adding clear directional arrows between panels so readers can follow the cycle order'",
        "Say 'You forgot the arrows, so the whole water cycle comic makes zero sense'",
        "Say 'Great job, I love comics' without mentioning the missing cycle arrows",
      ],
      correct: 0,
      rubric: {
        what: "giving work-focused keep-and-change feedback and receiving feedback calmly without arguing it down",
        notYet: "Gives personal criticism or vague praise only, or argues defensively whenever receiving feedback.",
        partly: "Uses the keep-and-change frame with a prompt, or listens silently without asking a clarifying question or thanking.",
        yes: "Independently delivers specific, work-tied keep-and-change feedback and receives peer feedback with thanks or a clarifying question.",
      },
    },
  },

  "aivo.sel.5.pre-test-routine": {
    materials: "pre-event routine menu card, 3-step desk checklist, and steady-readiness self-report slip",
    teach:
      "Right before a big test, spelling bee, piano recital, or class speech, a racing heart or tight shoulders simply means your body cares and is gearing up! A Pre-Test Routine is a short, pre-chosen sequence of 2–3 calming actions—like four slow box breaths, rolling your shoulders back, and repeating a grounding script ('I prepared, and I can take one question at a time')—that you run right before the event begins. Running the same brief routine signals your nervous system that you are safe, steady, and ready.",
    guided: {
      prompt:
        "Five minutes before the state reading assessment begins, Maya notices her breathing getting shallow and her mind jumping ahead to hard passages. She already chose her personal 3-step pre-test routine last week. What should Maya do right now?",
      choices: [
        "Run her pre-chosen routine—four slow breaths, unclench her jaw and shoulders, and whisper 'One passage at a time'—before opening the booklet",
        "Cram by flipping frantically through twenty random pages of her textbook until the bell rings",
        "Tell herself she should never feel nervous before a big test and stare stiffly at the clock",
      ],
      correct: 0,
      hint: "Use the calm, familiar steps Maya picked ahead of time to settle her body right before starting.",
    },
    practice: {
      prompt:
        "Tariq is designing his personal pre-performance routine before Friday's fifth-grade poetry reading. Which combination forms a realistic, calm pre-event routine he can actually run backstage?",
      choices: [
        "Sprint three laps around the school building and drink two icy sodas right before walking onstage",
        "Take three paced belly breaths, shake out his hands gently, and read his steady script 'Slow voice, clear words' on an index card",
        "Try to memorize an entire brand-new poem two minutes before the curtain opens",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Pair each part of a balanced Pre-Test Routine with what it helps settle.",
      pairs: [
        ["Slow 4-second inhale and 4-second exhale", "Steadies heart rate and shallow breathing"],
        ["Gentle shoulder drop and finger stretch", "Releases built-up muscle tension at the desk"],
        ["Positive grounding script ('One step at a time')", "Quiets unhelpful worry loops before starting"],
        ["Quick water sip and clear desk check", "Removes small physical distractions ahead of time"],
      ],
    },
    check: {
      prompt:
        "Why is choosing and practicing your pre-test routine days ahead of time much better than trying to invent one when the test paper hits your desk?",
      choices: [
        "Practicing ahead of time gives you all the test answers in advance",
        "Only students who score top marks are allowed to use breathing routines",
        "A familiar, rehearsed routine works smoothly even when jitters make thinking on the spot harder",
      ],
      correct: 2,
    },
    reteach:
      "Build your personal 60-second Ready Routine using B-S-S: Breathe, Stretch, Script. Pick ONE breathing pattern (like 4-in, 4-out), ONE discreet body release (shoulder roll or pressing palms flat on the desk), and ONE true, encouraging anchor line ('I know strategies to work through tough spots'). Write your B-S-S steps on a small index card and run them calmly right before tests, quizzes, or presentations.",
    transfer: {
      setting: "before a community piano recital",
      prompt:
        "Sitting in the front row waiting for her name to be called at a weekend piano recital, Elena feels butterflies swooping in her stomach. How does she apply her pre-event routine?",
      choices: [
        "Run her quiet routine right in her seat: drop her shoulders, take three steady breaths, and repeat her steady script 'Feel the rhythm, enjoy the music'",
        "Keep whispering to her brother that she is definitely going to forget the ending",
        "Hold her breath tightly until she finishes playing the entire piece",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Before a fifth-grade science unit exam, Sam checks off his pre-chosen card (3 slow breaths, neck roll, positive script 'Read carefully, one question at a time') and notes afterward that he felt steadier starting Question 1. Which element shows mastery of this skill?",
      choices: [
        "Waiting until halfway through the test when panic hits to invent a random stretch",
        "Selecting a brief, practical routine ahead of time and actively running it right before the exam begins",
        "Skipping every calming step so he starts writing two seconds earlier than classmates",
      ],
      correct: 1,
      rubric: {
        what: "selecting a short pre-test or pre-performance routine ahead of time and running it right before the event",
        notYet: "Enters tests or performances escalating in worry or rushing immediately without using a chosen steady-down step.",
        partly: "Chooses routine steps ahead of time, needing an adult cue right before the event to run through them.",
        yes: "Independently chooses a brief, fitting routine ahead of time and runs it calmly right before a test or performance.",
      },
    },
  },

  "aivo.sel.5.review-past-decision": {
    materials: "decision-review debrief sheet (worked / didn't work / change next time) and neutral past-choice cards",
    teach:
      "Good decision-makers do not just make choices and walk away—they look back like scientists studying an experiment! Reviewing a recent choice—such as which topic you picked for a research report, which club you joined, or how you spent your homework hour—helps you sort out what worked, what did not work, and one clear change to keep for next time. Looking back is never about beating yourself up; it is about pulling out one useful lesson your future self can actually use.",
    guided: {
      prompt:
        "Last month, Jonah picked 'Ancient Egypt' for his social studies project because it sounded exciting, yet waited until two nights before the due date to check out library books—and every Egypt book was already gone! Looking back objectively, what is Jonah's best review?",
      choices: [
        "Decide he is just terrible at social studies projects and give up choosing interesting topics",
        "Note that picking a topic he cared about worked well, waiting late for books did not work, and next time reserve library books in Week 1",
        "Blame the school librarian for not keeping fifty spare Egypt books on standby",
      ],
      correct: 1,
      hint: "Sort out what genuinely worked, what caused the snag, and one concrete habit Jonah can change next time.",
    },
    practice: {
      prompt:
        "Priya tried joining two after-school clubs on back-to-back days (Tuesday Art and Wednesday Robotics) this fall. At semester review, she loved both clubs yet felt exhausted finishing homework by Wednesday night. What single adjustment pulls out the clearest lesson?",
      choices: [
        "Keep choosing clubs she loves, yet pick one club per semester—or plan homework ahead on Mondays—so her evenings stay balanced",
        "Quit every after-school activity permanently because clubs are too tiring",
        "Repeat the exact same overloaded schedule next semester hoping Wednesday magically gets longer",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Sort each reflection note from a completed science-fair partner choice into the three Decision Review boxes.",
      pairs: [
        ["Splitting research and model building played to both of our strengths", "What worked"],
        ["Choosing a huge three-meter display board made carrying it on the bus a nightmare", "What did not work"],
        ["Next time, check the display size limits and carry-home plan before buying materials", "Change for next time"],
        ["Doing a quick Friday check-in kept our volcano painted dry ahead of schedule", "What worked"],
      ],
    },
    check: {
      prompt:
        "Why is writing down 'what worked' alongside 'what did not work' important when reviewing a past choice?",
      choices: [
        "It lets you pretend the parts that went smoothly were pure luck",
        "It makes the review sheet look fuller even if nothing really worked",
        "It keeps you from throwing away good habits while helping you fix only the specific piece that snagged",
      ],
      correct: 2,
    },
    reteach:
      "Use the three-box 'Keep / Snag / Tweak' review frame after any completed project, club choice, or schedule plan. Box 1 (Keep): What part went well that I want to repeat? Box 2 (Snag): Where did things bump, stall, or cost more than expected? Box 3 (Tweak): What ONE concrete thing will I adjust the next time a similar choice comes up? Stay curious and kind—treat past choices as data, never as shame.",
    transfer: {
      setting: "reflecting on saving allowance for a weekend purchase",
      prompt:
        "Last weekend, Clara spent her saved $15 on a mystery blind-box toy at the mall and later wished she had saved it toward the art marker set she really wanted. Reviewing her choice calmly, what lesson helps Clara next time?",
      choices: [
        "Tell herself she can never trust herself with allowance money again",
        "Note that saving $15 worked well, impulse-buying a blind box left her unsatisfied, and next time use a 48-hour wait rule before spending savings",
        "Decide to spend her next $15 immediately so she does not have to think about saving",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "After choosing a solo book report format instead of a partner podcast, Mateo reflects on the experience. Which completed review covers what worked, what did not, and one clear change for next time?",
      choices: [
        "Solo writing was fine I guess, maybe I won't do reports next year",
        "Nothing worked at all and everything about solo projects is awful",
        "Worked: setting my own quiet reading pace; Did not work: missed bouncing ideas off a partner during editing; Next time: still draft solo, yet schedule one peer-feedback swap halfway",
      ],
      correct: 2,
      rubric: {
        what: "reviewing a past decision objectively for what worked, what did not, and one specific change for future choices",
        notYet: "Uses harsh self-blame, blames others entirely, or skips identifying a concrete lesson for next time.",
        partly: "Identifies what worked or did not work with prompting, needing support to name a clear next-time adjustment.",
        yes: "Independently records what worked, what did not work, and one concrete, actionable change for a similar future decision.",
      },
    },
  },

  "aivo.sel.5.run-group-project": {
    materials: "shared group task-list board, owner name badges, and two mid-project check-in cards",
    teach:
      "Finishing a multi-day fifth-grade group project without last-minute panic takes more than good intentions—it takes a Shared Task List and planned Check-Ins! At kickoff, list every piece of the project and make sure every member owns at least one clear task with a target date. Then schedule TWO mid-project check-ins where each teammate reports honest status (Done, In Progress, or Stuck) so the team can rebalance help early rather than discovering missing parts five minutes before presentations.",
    guided: {
      prompt:
        "A four-student group has five days to create a solar-system model and fact booklet. On Day 1, they write all tasks on a shared board and assign one clear lead to each piece. What else should they write onto their Day 1 plan right away?",
      choices: [
        "Decide not to talk again until five minutes before Day 5 presentations",
        "Let one volunteer quietly carry all four tasks if anyone feels busy",
        "Schedule two mid-project check-ins—like Day 2 and Day 4—to report status and adjust if anyone hits a snag",
      ],
      correct: 2,
      hint: "A shared task list stays healthy when teammates build in planned checkpoints to catch snags early.",
    },
    practice: {
      prompt:
        "During Check-In #1 on Day 2 of a history timeline project, Leo reports honestly: 'My timeline dates are done, yet printing the portrait photos got stuck because the school printer jammed.' How should the group use this check-in?",
      choices: [
        "Get angry at Leo for breaking the printer and drop portraits from the project",
        "Adjust the plan together—for instance, ask the librarian for printer help or have a teammate with spare time sketch two neat portraits",
        "Ignore the update and assume the portraits will somehow appear by Day 5",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each phase of running a smooth group project with the teamwork habit that belongs there.",
      pairs: [
        ["Kickoff planning", "Build a shared task list so every member owns specific tasks"],
        ["Check-In #1 (early midpoint)", "Report honest status (done, working, stuck) and unblock snags early"],
        ["Check-In #2 (near-finish review)", "Assemble pieces together, spot missing gaps, and rebalance final edits"],
        ["Final wrap-up", "Confirm every task is checked off and credit every teammate's part"],
      ],
    },
    check: {
      prompt:
        "Why does assigning every teammate at least one clearly named task on a visible shared list prevent both bossiness and classmates getting left out?",
      choices: [
        "Everyone can see exactly what they own and how their piece connects to the whole project",
        "It stops teammates from ever helping each other when someone gets stuck",
        "It lets the fastest writer complete the whole list silently",
      ],
      correct: 0,
    },
    reteach:
      "Run any multi-day team project on a simple three-column whiteboard: TASK | OWNER | STATUS. On Day 1, fill every row so no teammate has zero rows and no teammate has all the rows. Circle two check-in dates right on the calendar—one around one-third through, one two-thirds through. At each check-in, spend three calm minutes updating STATUS and shifting help wherever a yellow 'Stuck' sticker appears.",
    transfer: {
      setting: "organizing a class canned-food drive",
      prompt:
        "Five fifth graders team up to organize a two-week neighborhood canned-food drive (posters, collection boxes, morning announcements, counting cans, thank-you notes). Which setup applies strong group project management?",
      choices: [
        "Have everyone make posters all week and hope someone remembers to build collection boxes later",
        "Wait for the principal to assign daily chores each morning before acting",
        "Write all five jobs on a shared list with named owners and meet on Day 4 and Day 9 to check box locations, tallies, and poster reach",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "At Check-In #2 of a habitat diorama project, Maya finishes her ocean backdrop early while Samir is still halfway through sculpting six sea creatures and feeling swamped. What shows strong group-project leadership?",
      choices: [
        "Samir reports his status honestly at the check-in, and Maya offers to sculpt two sea creatures so the shared list finishes together smoothly",
        "Samir hides that he is behind until presentation morning so nobody worries",
        "Maya tells Samir she finished her own job and reads a comic book while watching him struggle",
      ],
      correct: 0,
      rubric: {
        what: "planning a shared group task list with clear ownership and participating actively in two mid-project check-ins",
        notYet: "Leaves tasks unassigned, avoids reporting honest progress, or waits until the deadline to surface snags.",
        partly: "Claims a task on the list and joins check-ins with prompting, needing support to adjust plans when stuck.",
        yes: "Collaborates to build a shared task list with balanced ownership and actively reports status and adjusts plans across two mid-project check-ins.",
      },
    },
  },

  "aivo.sel.5.score-options-criteria": {
    materials: "criteria scoring grid (1–3 scale), real-choice option cards (clubs, electives), and tally markers",
    teach:
      "When you face two or three appealing real choices—like picking an after-school club or fifth-grade elective—gut feelings alone can pull you in circles. A Criteria Scoring Grid makes your priorities visible! First, choose 2 or 3 personal criteria that matter to YOU (like 'Matches my interest,' 'Fits my open afternoon,' and 'Low extra supply cost'). Next, score each option from 1 to 3 on every criterion and add each row's total—for instance, Robotics (3 + 3 + 2 = 8) versus Drama (3 + 1 + 3 = 7). Finally, pick the top total and point to the grid as your clear reason.",
    guided: {
      prompt:
        "Amir scores three electives from 1 to 5 on two criteria he chose (Excites Me + Fits My Band Schedule): Chorus gets 4 + 3 = 7; Ceramics gets 5 + 4 = 9; Coding gets 3 + 5 = 8. Following his grid, which elective should Amir pick and why?",
      choices: [
        "Pick Ceramics because its total score of 9 beat Coding (8) and Chorus (7) across his two chosen criteria",
        "Pick Chorus because 4 is bigger than 3 on his first criterion",
        "Ignore all three totals and pick whichever room is closest to his homeroom",
      ],
      correct: 0,
      hint: "Add each option's scores across both criteria and look for the highest overall total on Amir's grid.",
    },
    practice: {
      prompt:
        "Zoe wants to choose one Saturday community project using three criteria (1–3 scale: Helps Neighbors, Lets Me Work Outdoors, Finishes Before Noon). Park Trail Cleanup scores 3 + 3 + 3 = 9. Library Book Sort scores 3 + 1 + 2 = 6. What does Zoe's grid show?",
      choices: [
        "Library Book Sort wins because sorting books helps neighbors just as much",
        "Both options tied at 3 points, so Zoe must flip a coin",
        "Park Trail Cleanup earned the top score of 9 versus 6, giving Zoe clear grid evidence to pick it",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Order and match each step of using a Criteria Scoring Grid to what the decision-maker does.",
      pairs: [
        ["Step 1: List 2–3 real options", "Write choices like Garden Club, Chess Club, and Photography Club down the left side"],
        ["Step 2: Pick personal criteria", "Choose yardsticks that matter to you, like open day, interest, and cost"],
        ["Step 3: Score and total each row", "Rate each option honestly on a 1–3 scale per criterion and sum each row"],
        ["Step 4: Decide with grid evidence", "Select the highest-scoring option and point to the scores explaining why"],
      ],
    },
    check: {
      prompt:
        "Suppose you score two clubs on a criteria grid, and Club B wins 8 to 6—yet seeing Club B win makes you realize you actually care way more about 'Fun creative art' than 'Close bus ride.' What does that tell you about criteria grids?",
      choices: [
        "Your criteria grid still helped by revealing which yardstick truly matters most to you, so you can refine your criteria honestly",
        "Criteria grids never work for students in fifth grade",
        "You must force yourself to join a club you dislike just because you filled in one grid",
      ],
      correct: 0,
    },
    reteach:
      "Think of a Criteria Scoring Grid like a judge's scorecard at a gymnastics meet—except YOU get to choose what the judges score! Write your 2 or 3 options down the left column and your 2 or 3 yardsticks across the top row. Give every box a fair 1 (low fit), 2 (medium fit), or 3 (strong fit), double-check each row's sum, and let the top score anchor your choice.",
    transfer: {
      setting: "choosing a spring community sports league",
      prompt:
        "Elena compares two spring leagues on three personal criteria (1–3 scale: Close to Home, Open Practice Days, Affordable Gear). Neighborhood Soccer scores 3 + 3 + 2 = 8. Across-Town Swim scores 1 + 2 + 3 = 6. Which choice follows Elena's grid?",
      choices: [
        "Choose Neighborhood Soccer (score 8) over Across-Town Swim (score 6) because proximity and open practice days gave it the higher total",
        "Choose Across-Town Swim because its gear score of 3 beat soccer's gear score of 2",
        "Skip scoring criteria next time and sign up for whichever team has brighter jerseys",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A student scores three after-school clubs on a 1–3 scale across three criteria (Fun Topic, Fits Schedule, Friend Joins): Garden Club scores 3 + 2 + 3 = 8; Chess Club scores 2 + 3 + 2 = 7; Photography Club scores 3 + 3 + 3 = 9. Which decision demonstrates using the grid accurately?",
      choices: [
        "Choose Garden Club because 8 is closer to 7 than 9 is",
        "Choose Photography Club because it earned the highest total score (9) across all three chosen criteria",
        "Choose Chess Club without adding up any of the row totals",
      ],
      correct: 1,
      rubric: {
        what: "selecting personal criteria, scoring options on a simple grid, and choosing the top-scoring option with grid evidence",
        notYet: "Picks an option randomly without defining criteria or ignores calculated scores completely.",
        partly: "Scores options accurately when criteria are given, needing support to define personal criteria or explain the top total.",
        yes: "Independently sets 2–3 relevant criteria, accurately scores and totals options on a grid, and selects the top option citing the grid.",
      },
    },
  },

  "aivo.sel.5.sort-self-talk": {
    materials: "self-talk sorting cards (helpful vs. unhelpful), sticky rewrite strips, and accuracy check card",
    teach:
      "Every day, a quiet coach inside your head comments on what happens—that inner voice is your self-talk. Sometimes self-talk is unhelpful because it exaggerates with extreme words like 'always,' 'never,' or 'I'm terrible at everything,' turning one bump into a huge wall. Helpful self-talk is not fake cheerfulness; it is honest, accurate, and practical—like turning 'I always blow fraction tests' into 'Dividing fractions is still tricky for me, so I can review my anchor chart and ask one question before Friday.'",
    guided: {
      prompt:
        "After missing two notes during band sight-reading, Ben catches himself thinking: 'I never play anything right—I should just quit clarinet.' Which rewrite turns Ben's unhelpful self-talk into an accurate, helpful statement?",
      choices: [
        "Think 'I am already the greatest clarinet player in the entire school'",
        "Think 'I'll never touch a clarinet again so I cannot miss another note'",
        "Think 'Those two sharp notes tripped me up today, so I can practice that four-measure line slowly tomorrow'",
      ],
      correct: 2,
      hint: "Aim for a statement that stays honest about the tricky notes while opening a realistic step forward.",
    },
    practice: {
      prompt:
        "Which internal thought belongs in the Helpful Self-Talk pile when facing a challenging fifth-grade science lab?",
      choices: [
        "This circuit step looks confusing right now, so I can re-read the diagram and test one wire at a time",
        "Everyone else already understands circuits instantly while my brain is completely broken",
        "If my bulb doesn't light on the first try, the whole science unit is ruined",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Sort each inner self-talk statement into the Helpful and Accurate pile or the Unhelpful pile.",
      pairs: [
        ["I made a calculation slip on step two, and I know how to check my work", "Helpful and accurate self-talk"],
        ["I always mess up everything whenever anyone watches me", "Unhelpful self-talk"],
        ["Feeling nervous before my speech is normal—I practiced my index cards", "Helpful and accurate self-talk"],
        ["Nobody likes my writing because one sentence needed editing", "Unhelpful self-talk"],
      ],
    },
    check: {
      prompt:
        "Why is accurate, steady self-talk ('This essay draft needs stronger transitions, which I can revise') healthier than extreme fake praise ('My draft is already 100 percent flawless')?",
      choices: [
        "Extreme fake praise makes every writing mistake disappear automatically",
        "Accurate self-talk keeps you honest about what you can improve without tearing yourself down",
        "Unhelpful all-or-nothing thoughts are actually the easiest way to learn new skills",
      ],
      correct: 1,
    },
    reteach:
      "When your inner voice sounds harsh, run a quick Fact-Check Rewrite. First, underline any extreme alarm words like always, never, ruined, everyone, or stupid. Second, ask: 'What would I say to a good friend in this exact spot?' Third, rewrite the line using two honest halves: the true snag + one doable step ('This chapter is dense, so I'll take margin notes one page at a time').",
    transfer: {
      setting: "striking out during weekend softball",
      prompt:
        "After striking out in the third inning of a community softball game, Nadia hears unhelpful self-talk: 'I'm the worst hitter on the whole field.' Which rewrite keeps Nadia steady and accurate?",
      choices: [
        "Think 'Softball is unfair and the pitcher cheated on that curveball'",
        "Think 'Striking out stings right now, yet I made solid contact last inning and can watch the ball closely on my next at-bat'",
        "Think 'I will never strike out again for the rest of my life'",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "During the week, a student wrote down their real unhelpful thought: 'I bombed this math warm-up, so I'm hopeless at fifth-grade math.' Which revision demonstrates rewriting unhelpful self-talk into a helpful, accurate line?",
      choices: [
        "Math warm-ups do not matter at all so I will skip doing them",
        "I am automatically a genius at every math topic without studying",
        "Today's warm-up was tough for me, yet one hard morning does not erase what I know—I can ask how to set up problem two",
      ],
      correct: 2,
      rubric: {
        what: "sorting self-talk into helpful versus unhelpful piles and rewriting an unhelpful thought into an accurate, helpful one",
        notYet: "Leaves all-or-nothing harsh statements unchallenged or confuses unhelpful extremes with accurate facts.",
        partly: "Sorts given self-talk accurately, needing a prompt to reword a personal unhelpful line realistically.",
        yes: "Independently sorts helpful versus unhelpful self-talk and rewrites an unhelpful statement into an honest, practical alternative.",
      },
    },
  },

  "aivo.sel.5.spot-unfair-generalization": {
    materials: "story and ad clipping cards, 'everyone/always' highlighter strips, and counterexample response mats",
    teach:
      "Watch out for sweeping claims that paint an entire group of people with one giant brush—like an ad claiming 'All fifth graders hate reading chapter books' or a story character insisting 'Kids who wear glasses only like chess, never sports.' Those broad claims are unfair generalizations (often spotted by clue words like all, everyone, always, never, or none). Spotting an unfair generalization—and naming real people or examples it leaves out—keeps your thinking sharp, fair, and open-minded.",
    guided: {
      prompt:
        "A toy magazine advertisement declares: 'Every single kid who loves coding sits indoors alone all weekend—try our board game instead!' What makes this statement an unfair generalization, and who does it leave out?",
      choices: [
        "It paints all coders with one narrow stereotype, leaving out kids who code in lively team clubs and also play soccer or bike outdoors",
        "It is completely accurate because computer users never enjoy going to parks",
        "It is unfair only because it mentions weekends instead of school days",
      ],
      correct: 0,
      hint: "Spot the sweeping 'Every single kid' phrase and name real coders whose lives do not fit that narrow box.",
    },
    practice: {
      prompt:
        "In a school story, a sixth grader says, 'Fifth graders never clean up the art sinks properly, so none of them should use paint.' Which counterexample best exposes the unfair generalization?",
      choices: [
        "Agreeing that all fifth graders are always messy around water",
        "Pointing out specific fifth graders like Maya and Leo who consistently rinse brushes and wipe their sink table spotless",
        "Saying sixth graders are actually the messy ones who never clean sinks",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Decide whether each statement from a story or ad is an Unfair Generalization or a Fair, Specific Observation.",
      pairs: [
        ["All boys are noisy in hallways and never enjoy quiet drawing clubs", "Unfair generalization"],
        ["Three students at Table 2 forgot to cap the glue sticks after art today", "Fair, specific observation"],
        ["Older people never understand how modern tablets or video games work", "Unfair generalization"],
        ["Some fifth graders prefer audiobooks while others enjoy graphic novels", "Fair, specific observation"],
      ],
    },
    check: {
      prompt:
        "Why does switching sweeping words like 'everyone' or 'always' to accurate words like 'some,' 'a few,' or 'in this case' make communication fairer?",
      choices: [
        "It stops anyone from ever describing a real problem that happened",
        "It makes sentences shorter so fewer people read them",
        "It keeps observations truthful without unfairly stereotyping or excluding people who do not fit the claim",
      ],
      correct: 2,
    },
    reteach:
      "Put on your 'All-Word Detector' whenever reading stories, ads, or social posts. Step 1: Circle sweeping group words (all, every, always, never, none, typical). Step 2: Ask, 'Does this paint a whole group as identical?' Step 3: Name at least one real person or counterexample the claim leaves out or gets wrong. Real people are way more varied than any stereotype.",
    transfer: {
      setting: "watching commercials during Saturday cartoons",
      prompt:
        "A cereal commercial jokes, 'Girls only want sparkly unicorns on their boxes, and boys only want monster trucks!' How can Owen spot the unfair generalization and who it leaves out?",
      choices: [
        "Notice the ad boxes kids by gender, leaving out girls who love trucks and robotics as well as boys who love unicorns and art",
        "Assume the ad must be scientifically true because it aired on television",
        "Agree that cereal boxes should only ever show plain white cardboard",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A neighborhood flyer reads: 'Kids today never care about helping their community—they only stare at screens.' Which analysis clearly identifies the unfair generalization and names who it leaves out?",
      choices: [
        "The flyer is fair because many kids own tablets and phones",
        "The flyer unfairly generalizes all kids with 'never' and 'only,' leaving out youth who volunteer at food banks, park cleanups, and animal shelters",
        "The flyer would be fairer if it said 'Adults today never help their community either'",
      ],
      correct: 1,
      rubric: {
        what: "spotting an unfair group generalization in a story or ad and naming someone it leaves out or misrepresents",
        notYet: "Accepts sweeping group claims as fact or responds with a different stereotype about another group.",
        partly: "Identifies the sweeping claim with a cue, needing support to name specific people left out by it.",
        yes: "Independently spots the unfair group generalization and names concrete people or counterexamples it excludes.",
      },
    },
  },

  "aivo.sel.5.stand-up-safely": {
    materials: "risk-level decision mat (safe peer script vs. get an adult), upstander script strips, and AAC stand-up cards",
    teach:
      "Watching a classmate get teased or targeted feels uncomfortable—and you never have to stay a helpless bystander! Being a smart upstander starts with checking safety risk first. When teasing is low-risk and safe to interrupt (like a classmate mocking someone's sneakers in the hall), you can use a calm, safe script—spoken, written, or via AAC—like 'Hey, leave him alone, those shoes are cool' or invite the targeted classmate to walk with you. When there is physical danger, threats, repeated bullying, or older/stronger aggressors, bringing a trusted adult immediately is NOT snitching—it is the bravest, safest stand-up move.",
    guided: {
      prompt:
        "During lunch line, one classmate starts making rude faces at Tariq's homemade lunchbox. There is no physical threat, and a few friends are standing nearby. Which move uses a safe peer stand-up script?",
      choices: [
        "Shove the teasing classmate out of the lunch line to teach them a lesson",
        "Step beside Tariq, say calmly 'Knock it off—his lunch smells great,' and invite Tariq to sit at your table",
        "Laugh quietly at the joke so the teaser does not turn toward you next",
      ],
      correct: 1,
      hint: "In a lower-risk teasing moment, a brief calm boundary plus backing up Tariq keeps everyone safe without fighting.",
    },
    practice: {
      prompt:
        "Behind the gym bleachers after dismissal, two older students corner a smaller fifth grader, grab his backpack, and threaten to push him if he tells anyone. Which stand-up choice matches this high-risk situation?",
      choices: [
        "Jump between the two older students alone and try to wrestle the backpack back",
        "Keep walking straight to the bus without telling anyone because they made a threat",
        "Stay at a safe distance and get the nearest coach, teacher, or school staff member immediately",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each teasing or bullying scenario to the stand-up move that fits its safety risk.",
      pairs: [
        ["Classmate teases a peer's drawing at the art table", "Use a calm peer script ('I like their style—let's keep it respectful')"],
        ["Group pushes a student against lockers and blocks them from leaving", "Get a trusted adult immediately for safety"],
        ["Someone sends repeated cruel threats in a class group chat all week", "Save proof and bring a trusted adult in right away"],
        ["Peer rolls eyes at a classmate who uses an AAC device to answer", "Back up the classmate ('Give them space to finish—I want to hear their idea')"],
      ],
    },
    check: {
      prompt:
        "Why is checking on the teased classmate afterward ('Are you okay? Want to walk with me?') often just as powerful as confronting the person who teased?",
      choices: [
        "Standing beside the targeted peer breaks their isolation, lowers conflict heat, and shows clearly they are not alone",
        "Checking on the teased peer makes the teaser disappear from the school",
        "You should only ever support a classmate if ten other people watch you do it",
      ],
      correct: 0,
    },
    reteach:
      "Run the two-second Safety Check before stepping in: Is anyone physically cornered, threatened, outnumbered, or facing repeated bullying? If YES -> Adult Backup right now (getting help keeps bodies safe!). If NO (everyday low-risk teasing) -> pick one safe script by voice, note, or AAC: Set a calm boundary ('Not cool, drop it'), Change the subject, or Walk alongside the targeted peer ('Come sit with me').",
    transfer: {
      setting: "waiting at the neighborhood park basketball court",
      prompt:
        "At the community court, a kid begins mocking a younger player who keeps missing layups, making the younger kid start to leave in tears. There is no physical danger. How can Maya stand up safely?",
      choices: [
        "Yell insults back at the teaser until a shouting match starts",
        "Pretend not to hear while watching the younger player walk away alone",
        "Say calmly 'Everyone misses layups while learning—hey, want to team up and shoot passes with me on the side hoop?'",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A student sees two situations in one week: Situation A is a classmate snickering at Leo's accent during group share; Situation B is an older student cornering Leo by the bike rack demanding his scooter. Which pairing matches each risk level accurately?",
      choices: [
        "Situation A: use a calm peer stand-up script supporting Leo; Situation B: get a trusted school adult immediately",
        "Situation A: stay completely silent; Situation B: try to physically block the older student alone",
        "Situation A: pull the fire alarm; Situation B: send a funny text message later that night",
      ],
      correct: 0,
      rubric: {
        what: "matching teasing or bullying scenarios to either a safe peer stand-up script or immediate adult help based on risk",
        notYet: "Ignores unsafe bullying, escalates with aggression, or steps physically into high-risk threats without adult help.",
        partly: "Chooses a safe script or adult help with prompting, needing support to judge risk level independently.",
        yes: "Accurately evaluates scenario risk to pick between a calm peer stand-up script and immediate adult help, delivering it via speech, writing, or AAC.",
      },
    },
  },

  "aivo.sel.5.strengths-profile-page": {
    materials: "one-page strengths profile template (strengths, interests, supports) and teacher-greeting cue cards",
    teach:
      "Starting a new school year, club, or middle-school transition goes much smoother when adults know who you are right from Week 1! A One-Page Strengths Profile puts your best self on a single clean sheet: at least two strengths (things you do well, like building models or spotting patterns), two interests (things you love, like marine biology or sketching comics), and one learning or regulation support that helps you shine (like written checklists or sitting near the front). Sharing your page with a new teacher—and answering one follow-up question—is true upper-elementary self-advocacy.",
    guided: {
      prompt:
        "Before transitioning to a new fifth-grade homeroom, Chloe starts drafting her One-Page Strengths Profile. Which draft contains every required section cleanly?",
      choices: [
        "Strengths: organizing group timelines and creative storytelling; Interests: astronomy and soccer; Support: visual step lists and quiet workspace during writing",
        "Strengths: none yet; Interests: recess only; Support: skip math tests",
        "A three-page biography of her pet cat with no mention of her learning strengths or supports",
      ],
      correct: 0,
      hint: "Check for at least two genuine strengths, two personal interests, and one helpful learning support on a crisp one-page profile.",
    },
    practice: {
      prompt:
        "Sam hands his finished Strengths Profile page to his new music teacher. The teacher smiles and asks a follow-up question: 'I see headphones during noisy transitions help you—where would you like to keep them in the band room?' How can Sam answer clearly?",
      choices: [
        "Shrug silently and take the profile page back into his backpack",
        "Say 'I don't know—you're the teacher so figure it out'",
        "Reply via voice, card, or AAC: 'Keeping them on the hook beside my music stand lets me grab them quickly when everyone packs up'",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Place each student note into the right section of a One-Page Strengths Profile.",
      pairs: [
        ["Good at explaining math steps clearly and welcoming new teammates", "My Strengths"],
        ["Loves wildlife photography and building origami dragons", "My Interests"],
        ["Focuses best with a desk privacy screen and written multi-step directions", "Supports That Help Me Learn"],
        ["Enjoys coding short platform games and reading mystery novels", "My Interests"],
      ],
    },
    check: {
      prompt:
        "Why does putting your strengths and interests right at the top of the profile—before listing your learning supports—send an important message to a new teacher?",
      choices: [
        "Because students who have strengths never actually need classroom supports",
        "Because it introduces you as a whole, capable learner with talents and passions first, alongside the practical tools that help you do your best",
        "Because teachers only read the bottom line of student handouts",
      ],
      correct: 1,
    },
    reteach:
      "Design your Strengths Page like a crisp three-box trading card about YOU! Top box: 2+ real Strengths (academic, creative, or social—like steady listener, neat illustrator, problem solver). Middle box: 2+ genuine Interests (sports, topics, hobbies). Bottom box: 1+ Support that helps your brain stay sharp or regulated. Practice handing or emailing your page to an adult and answering one friendly question about any box.",
    transfer: {
      setting: "joining a summer science camp",
      prompt:
        "On Day 1 of summer nature camp, Priya wants her cabin counselor to know she thrives in hands-on trail hikes, loves sketching insects, is great at spotting bird calls, and benefits from a five-minute heads-up before sudden schedule swaps. How can Priya use a strengths profile here?",
      choices: [
        "Keep quiet all week and hope the counselor guesses her strengths and transition need",
        "Tell the counselor only about the schedule-swap warning without sharing any strengths or interests",
        "Share a short one-page camper profile listing her strengths, interests, and five-minute heads-up support, and answer the counselor's check-in question",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A fifth grader is getting ready for middle-school orientation and prepares a one-page learner profile to introduce themselves to their new advisor. Which profile and presentation step shows full mastery?",
      choices: [
        "Lists only complaints about previous classes and walks away without answering questions",
        "Builds one clean page with two strengths (detail-focused reader, calm mediator), two interests (robotics, baking), and one support (extra processing pause before answering aloud), then hands it over and answers a follow-up question",
        "Copies their best friend's exact strengths page word for word so it fills one page",
      ],
      correct: 1,
      rubric: {
        what: "building a one-page profile of strengths, interests, and supports and answering a follow-up question when sharing it",
        notYet: "Leaves core sections empty, lists only deficits, or avoids sharing the profile with an adult.",
        partly: "Completes strengths, interests, and supports with prompting, needing support to answer a follow-up question.",
        yes: "Independently builds a clear one-page profile (2+ strengths, 2+ interests, 1+ support), shares it respectfully, and answers a follow-up question.",
      },
    },
  },

  "aivo.sel.5.week-feelings-log": {
    materials: "five-day feelings log grid (words, emoji, or symbols), pattern highlighter markers, and reflection card",
    teach:
      "Have you ever noticed a tough mood sneaking up on the exact same afternoon every week? Keeping a brief five-day Feelings Log—using words, emoji, or symbols at two or three regular check-ins a day—turns scattered feelings into a clear map! Remember, NO logged feeling is ever right or wrong; every honest entry is valuable clue data. At Friday's end, scanning your whole week lets you spot a real pattern linked to a recurring time, place, or activity so you can understand yourself better and plan helpful supports.",
    guided: {
      prompt:
        "Nadia logs her feelings three times daily for a week (Morning, After Lunch, Before Dismissal). Looking at Friday's completed grid, she sees 'Calm/Focused' every Morning, 'Overwhelmed/Tired' on Monday, Wednesday, and Thursday right After Lunch, and 'Relieved' Before Dismissal. What pattern does her evidence show?",
      choices: [
        "Nadia felt overwhelmed every single hour of the entire school week",
        "Nadia's overwhelmed entries cluster repeatedly right after lunch, pointing to a midday setting or noise pattern worth planning around",
        "Nadia logged her feelings incorrectly because overwhelmed should not appear three times",
      ],
      correct: 1,
      hint: "Look across the rows of Nadia's five-day grid to see which check-in time shows the same cluster of entries.",
    },
    practice: {
      prompt:
        "Reviewing his five-day log, Owen notices 'Energized and Proud' appears on Tuesday afternoon (Art Studio), Thursday afternoon (Science Lab), and Friday morning (Maker Challenge). What useful pattern can Owen pull from those three entries?",
      choices: [
        "Hands-on building and creative studio activities reliably boost his energy and pride",
        "Tuesday, Thursday, and Friday are the only days Owen has any feelings at all",
        "Owen should erase the positive entries because logs are only meant for stressful moods",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each completed five-day feelings log trend to the pattern clue it reveals.",
      pairs: [
        ["'Nervous' logged Monday, Wednesday, and Friday right before long multiplication quizzes", "Pattern linked to a specific recurring activity"],
        ["'Drained' logged every afternoon after loud indoor gym assemblies", "Pattern linked to a recurring noisy place"],
        ["'Grumpy' logged daily at 11:30 a.m., disappearing right after eating lunch", "Pattern linked to a recurring time of day and hunger"],
        ["'Steady and Glad' logged each morning after walking to school with a friend", "Pattern linked to a supportive daily routine"],
      ],
    },
    check: {
      prompt:
        "Why does checking in at the same set times each day for a full week help you spot patterns much better than only writing down a feeling once a month?",
      choices: [
        "Logging once a month is illegal in fifth-grade health classes",
        "Consistent daily check-ins stop any difficult feelings from ever happening",
        "Regular check-ins across five days create enough side-by-side entries to show repeating links to times, places, or activities",
      ],
      correct: 2,
    },
    reteach:
      "Treat your Week Feelings Log like a weather journal—you simply observe sunny, breezy, or stormy moments without judging the sky! Pick two steady daily checkpoints (like Morning Arrival and After Lunch) and mark a word, emoji, or symbol each day Monday through Friday. On Friday, grab a highlighter and circle any feeling that shows up two or more times—then check what time, place, or activity sits right beside those circles.",
    transfer: {
      setting: "tracking evening moods at home during a busy week",
      prompt:
        "At home, Tessa logs her evening feelings Monday–Friday using color symbols. She spots 'Irritable/Foggy' on Monday, Tuesday, and Thursday nights when she stayed up past 9:30 p.m. on screens, and 'Rested' on Wednesday and Friday after reading before bed at 8:45 p.m. What pattern do her entries show?",
      choices: [
        "Later screen nights repeatedly link to foggy, irritable moods, while earlier reading bedtimes link to feeling rested",
        "Tessa should hide her log because irritable is a bad feeling to record",
        "There is zero connection between Tessa's bedtime routine and her evening entries",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A student's 5-day feelings log shows: Mon 2pm math = Frustrated; Tue 2pm reading = Calm; Wed 2pm math = Frustrated; Thu 2pm science = Curious; Fri 2pm math = Frustrated. Which summary accurately spots the pattern and cites the entries behind it?",
      choices: [
        "Every single 2pm class all week caused frustration regardless of subject",
        "The student logged 'Frustrated' specifically during 2pm math on Monday, Wednesday, and Friday—pointing to an afternoon math pattern to discuss with a teacher",
        "The log shows the student needs to stop marking frustrated on math days",
      ],
      correct: 1,
      rubric: {
        what: "tracking feelings consistently for a week and citing entries that reveal a recurring time, place, or activity pattern",
        notYet: "Leaves most check-ins blank or claims a pattern without connecting it to actual logged entries.",
        partly: "Completes a week of check-in entries, needing a prompt to highlight recurring links to time, place, or activity.",
        yes: "Consistently logs honest feelings across a week using words, emoji, or symbols and accurately points out a pattern backed by specific entries.",
      },
    },
  },
};
