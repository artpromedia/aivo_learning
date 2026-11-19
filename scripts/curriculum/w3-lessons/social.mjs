/**
 * Wave 3 lesson sources — Grades 6–8 Social-Emotional Learning (Harmony).
 * Covers all 42 Grades 6–8 SEL skills across `k12w1-sel-k-8` and `casel-sel-3-12`.
 *
 * Trauma-informed & CASEL middle-school commitments:
 *   - A student's own feelings and private reflections are NEVER graded as wrong;
 *     every feeling is treated as valid data. Scored checks assess strategy
 *     recognition, cue reading, boundary clarity, digital empathy, perspective-taking,
 *     group norms, and ethical decision-making in third-person middle-school scenarios.
 *   - Spoken speech, writing, typing, signing, gestures, desk cards, AAC devices,
 *     and choosing to pass on personal sharing are honored equally across every grade.
 *   - Authentic Grades 6–8 voice (ages 11–14): grounded in hallways, advisory,
 *     group chats, clubs, athletics, labs, course planning, and community life —
 *     zero baby talk, zero clinical diagnoses, and zero timed or speed-scored wording.
 */
export const lessons = {
  // ─────────────────────────────── GRADE 6 ───────────────────────────────

  "aivo.sel.6.choose-personal-values": {
    materials: "printed personal values deck, three-card sorting mat, and reflection log",
    teach:
      "Personal values are the guiding principles you care about most, such as honesty, curiosity, fairness, creativity, loyalty, or independence. When you pick your top three from a values deck, you narrow a long list of good words down to the few that steer your everyday decisions. Values become real when you link one to a concrete choice you actually made. For example, staying after science lab to clean shared glassware even when nobody is watching links directly to fairness or dependability.",
    guided: {
      prompt:
        "Maya narrows a twenty-card values deck down to Honesty, Curiosity, and Fairness. During sixth-period math, she notices the teacher accidentally gave her ten extra points on a quiz and brings the paper back to fix the score. Which value from her top three links directly to that choice?",
      choices: [
        "Honesty, because she corrected the grading error even though it lowered her score",
        "Curiosity, because she asked the teacher to explain a brand-new geometry chapter",
        "Fairness, because she offered to grade every other quiz for her table group",
      ],
      correct: 0,
      hint: "Look closely at what Maya actually did with the quiz score and match that action to the exact value it reflects.",
    },
    practice: {
      prompt:
        "Devon selects Creativity, Dependability, and Respect as his top three values using his tablet card sorter. That afternoon he skips a spontaneous video game session so he can finish the poster slides he promised his history partners. Which explanation pairs his action with a value from his set?",
      choices: [
        "Respect, because he let his history partners design every slide without his input",
        "Dependability, because he kept his word to his partners instead of leaving them stuck",
        "Creativity, because he switched his history topic to a graphic novel at the last minute",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each middle-school choice with the personal value it puts into action.",
      pairs: [
        ["Returning a dropped twenty-dollar bill found near the lockers to the main office", "Honesty"],
        ["Asking the band director how brass valves change pitch after rehearsal", "Curiosity"],
        ["Making sure every member of a four-person lab team gets a turn using the microscope", "Fairness"],
        ["Showing up to tutor a younger reader every Tuesday even on rainy afternoons", "Dependability"],
      ],
    },
    check: {
      prompt:
        "In advisory, Priya chooses Growth, Kindness, and Independence from the values deck. Her advisor asks her to describe one real choice that matched one value, and Priya uses her AAC board or journal to reply. Which example actually demonstrates a value-to-choice link?",
      choices: [
        "Listing seven more words from the deck that sound impressive on a poster",
        "Saying she likes the word Kindness because the blue card looks neat on her desk",
        "Describing how she invited a transfer student to join her robotics table at lunch",
      ],
      correct: 2,
    },
    reteach:
      "Think of a values deck like a compass with three main points. First, sort the deck into 'must-have', 'nice-to-have', and 'not my top focus' until only three cards sit in your top row. Second, scan the past week for one specific moment when you chose what to do, say, or skip. Third, test the link with one sentence: 'I chose X, and that lined up with my value of Y.' Real actions turn abstract words into practical guides.",
    transfer: {
      setting: "at the neighborhood food pantry",
      prompt:
        "While volunteering at a Saturday food pantry, Owen remembers his top three values are Community, Reliability, and Patience. When a delivery arrives late and another volunteer looks overwhelmed, Owen calmly stays an extra twenty minutes to stack crates. Which value link describes his choice?",
      choices: [
        "Community and Reliability, because he stayed steady to help the pantry finish its work",
        "Patience only, because he decided to leave early so the hallway would stay less crowded",
        "None of his values, because volunteering on weekends does not count as a personal choice",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Sofia picks Curiosity, Courage, and Fairness as her three core values. Which journal entry completes the full skill by naming three chosen values and linking a concrete action to one of them?",
      choices: [
        "Writing down 'Curiosity, Courage, Fairness' and adding that every student should share the same top three",
        "Listing her three values and describing how she spoke up when a teammate's idea was ignored in club voting",
        "Naming fifteen positive traits from the deck without connecting any single trait to an event from her week",
      ],
      correct: 1,
      rubric: {
        what: "selecting three personal values and connecting one to a real choice",
        notYet: "Leaves the deck unsorted or names values without connecting any value to a real action.",
        partly: "Selects three values from the deck, or describes an everyday choice without clearly naming which value it matched.",
        yes: "Selects three values via cards, writing, speech, sign, or AAC and clearly explains how one real choice reflected one of those values.",
      },
    },
  },

  "aivo.sel.6.cool-down-group-chat": {
    materials: "sample group-chat message cards, tone-check strip, and cool-down option menu",
    teach:
      "Text messages strip away voice tone, facial expressions, and timing, so small misunderstandings inside a group chat escalate rapidly. When replies start turning sharp or sarcastic, firing back right away almost always heats the thread further. Three reliable moves cool a group chat down: pause before typing, ask a neutral clarifying question about what was meant, or suggest moving the conversation to a voice call or in-person talk. Stepping off text protects friendships and keeps an entire chat from piling on.",
    guided: {
      prompt:
        "In a sixth-grade science project group chat, Eli writes, 'Guess I'll just do the whole graph myself then.' Tessa feels annoyed because she already started collecting the data at home. Which reply uses a cool-down strategy instead of heating the thread up?",
      choices: [
        "Type in all caps that Eli never checks the shared folder before complaining",
        "Send five laughing emojis and start a separate chat to complain about Eli",
        "Pause for a few minutes, then ask, 'Did my data upload not show up? Let's call for two minutes to sync'",
      ],
      correct: 2,
      hint: "Look for the message that avoids blaming, checks for a mix-up, and offers to move off text.",
    },
    practice: {
      prompt:
        "A soccer team group chat starts getting tense after someone posts, 'Nice job missing practice, Jordan.' Jordan was actually at a medical appointment and notices two teammates typing replies. What move helps cool the chat down?",
      choices: [
        "Wait a beat, clarify neutrally that he had an appointment, and suggest talking before tomorrow's warm-up",
        "Screenshot the message and post it to another chat so older players can argue about it",
        "Reply immediately with a list of every time the sender made a mistake during last week's game",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each tense group-chat moment with the de-escalation move that fits best.",
      pairs: [
        ["Your heart is pounding after reading a sharp comment in the thread", "Put the phone down and pause before drafting any reply"],
        ["A short text like 'Fine, whatever' could mean annoyed or simply busy", "Ask directly what the person meant without guessing motives"],
        ["Back-and-forth messages keep creating fresh misunderstandings", "Suggest switching to a quick voice call or talking in person at school"],
        ["Two friends are arguing loudly in front of twelve classmates in the chat", "Message one friend privately to check in instead of adding fuel publicly"],
      ],
    },
    check: {
      prompt:
        "During a birthday-plan chat, Noor reads 'Why did you even invite Leo?' and worries it sounds mean. Before reacting, she texts, 'Wait, did you mean because he's out of town Saturday, or something else?' Why is Noor's message effective?",
      choices: [
        "It tells everyone in the chat to stop posting opinions about guest lists",
        "It checks intent calmly instead of assuming hostility from flat text",
        "It forces the group to cancel the party until everyone apologizes",
      ],
      correct: 1,
    },
    reteach:
      "Text chats act like a megaphone without tone control: a dry joke or rushed message can read like an insult. Use the Pause-Check-Shift routine whenever a thread starts to heat up. Pause means waiting until your shoulders drop before typing. Check means asking a plain question like 'Wait, what did you mean by that?' Shift means moving a tangled topic to voice or face-to-face talk where both people can hear tone and clear things up cleanly.",
    transfer: {
      setting: "in the robotics club thread",
      prompt:
        "In the after-school robotics chat, someone types, 'Who broke the sensor bracket??' and two members start trading blame. Sam remembers the bracket snapped during testing earlier and wants to stop a fight. Which message uses the cool-down routine?",
      choices: [
        "Type 'Stop acting dramatic, it's just plastic' and mute the entire club chat",
        "Tell the two arguing members that neither of them should touch tools next week",
        "Write 'Let's pause on blame—it cracked during afternoon testing. Let's inspect it together tomorrow at 3:15'",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Amir sees a debate-club chat turning hostile after a teammate wrote, 'Your slides make zero sense.' Which response shows mastery of cooling down a group-chat conflict?",
      choices: [
        "Pause for a breath, ask which slide looked unclear, and offer to walk through it together before homeroom",
        "Post a sarcastic meme about people who never read instructions so the rest of the club laughs",
        "Leave the group chat without telling anyone and refuse to open the shared presentation file",
      ],
      correct: 0,
      rubric: {
        what: "de-escalating a group-chat conflict by pausing, clarifying intent, or shifting channels",
        notYet: "Responds immediately with sarcasm, accusation, or public escalation inside the group thread.",
        partly: "Avoids insulting the sender, or pauses briefly, but still leaves the misunderstanding unresolved in text.",
        yes: "Selects or demonstrates pausing, neutral clarification, or shifting to voice/in-person talk to cool down a tense chat.",
      },
    },
  },

  "aivo.sel.6.four-part-stress-story": {
    materials: "four-box stress map graphic organizer, body-signal cards, and sentence stems",
    teach:
      "When stress hits during middle school, everything can blur into one giant wave of overwhelm. Breaking a stress moment into four clear parts makes it much easier to understand: first, the situation (just the plain facts of what happened); second, body signals (tight jaw, hot face, fluttering stomach, or shaky hands); third, the thought running through your head; and fourth, what you actually did next. None of those parts is a personal flaw—they are simple data that help you notice your own patterns.",
    guided: {
      prompt:
        "Malik maps a rough morning before orchestra: 'My violin string snapped five minutes before the concert. My palms got sweaty and my chest felt tight. I thought, Everyone will stare at me. I froze by my music stand.' Which item belongs in the Body Signals box?",
      choices: [
        "My violin string snapped five minutes before the concert",
        "My palms got sweaty and my chest felt tight",
        "Everyone will stare at me",
      ],
      correct: 1,
      hint: "Focus only on physical sensations Malik noticed inside his body, separate from the event or his words in his mind.",
    },
    practice: {
      prompt:
        "Hannah fills out a four-part stress map after her locker jammed right before English class. She already wrote the situation ('locker stayed stuck'), her body signal ('shoulders hiked up'), and her action ('pulled the handle harder'). Which entry fits the Thought box?",
      choices: [
        "The locker combination dial refused to turn past twenty-four",
        "My neck felt stiff and my breathing turned shallow",
        "I told myself I was going to get marked tardy and ruin my whole day",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Sort each detail from a pop-quiz stress story into its matching part of the four-part map.",
      pairs: [
        ["The science teacher handed out an unannounced five-question check", "Situation"],
        ["Stomach knotted up and fingers tapped against the desk", "Body signals"],
        ["My brain went blank so I am definitely bombing this unit", "Thought"],
        ["Skipped question one and flipped the paper face down", "What I did"],
      ],
    },
    check: {
      prompt:
        "Why is it helpful to separate the Situation from the Thought when breaking down a stressful moment?",
      choices: [
        "Separating plain facts from your interpretation shows where a scary assumption crept in",
        "Putting thoughts in the situation box makes the worksheet shorter to finish before lunch",
        "Body signals disappear automatically once you erase the thought box from the map",
      ],
      correct: 0,
    },
    reteach:
      "Picture a four-panel comic strip of one stressful minute. Panel 1 is the camera view: what a video camera would see and hear (the situation). Panel 2 zooms in on your body: heartbeat, breath, temperature, or muscle tension. Panel 3 is a thought bubble above your head: the exact sentence your mind repeated. Panel 4 shows the next move you made. You can speak, write, sketch, or tap symbols for each panel—there is no right or wrong feeling, just honest observation.",
    transfer: {
      setting: "before a swim meet heat",
      prompt:
        "At a weekend swim meet, Mateo hears his heat announced while he cannot find his goggles. His throat feels dry, he thinks 'I'm going to miss my lane,' and he asks a teammate to borrow a spare pair. Which detail captures the 'What I did' part of his four-part story?",
      choices: [
        "He thought he was going to miss his lane call",
        "He asked a teammate to borrow a spare pair of goggles",
        "His throat felt dry when the announcer read his name",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Chloe wants to record a complete four-part stress story about dropping her cafeteria tray. Which summary includes all four required parts in order: situation, body signals, thought, and action?",
      choices: [
        "My tray tipped near table four, my cheeks felt hot, and I was really mad at the slippery floor",
        "I felt totally embarrassed all afternoon because dropping lunch is the worst thing ever",
        "My tray slipped off the counter, my face burned and hands shook, I thought everyone was mocking me, and I knelt to grab napkins",
      ],
      correct: 2,
      rubric: {
        what: "breaking a stress moment into situation, body signals, thought, and action",
        notYet: "Blends feelings and events together or leaves out more than one of the four map parts.",
        partly: "Identifies two or three parts of the stress moment, or mixes thoughts with plain situation facts.",
        yes: "Accurately separates situation, body signals, thought, and action for one stress moment using speech, writing, drawing, sign, or AAC.",
      },
    },
  },

  "aivo.sel.6.group-decision-method": {
    materials: "decision-method anchor chart (vote, consensus, criteria grid) and ballot tokens",
    teach:
      "When a middle-school group has to make a real decision—like choosing a club project, mural theme, or team warm-up—arguing until the loudest person wins leaves everyone frustrated. Strong teams agree on a decision method BEFORE debating: a majority vote works well for quick low-stakes picks; consensus means revising a plan until everyone can live with it; and a criteria grid scores options against shared needs like budget and time. Just as important is accepting the result cleanly once the agreed method runs fairly.",
    guided: {
      prompt:
        "The sixth-grade garden club has forty dollars and three weekends to build either a herb bed, a pollinator box, or a greenhouse. They want the choice that fits their budget, timeline, and sunlight best. Which decision method matches this choice?",
      choices: [
        "A criteria grid scoring each option on cost, time needed, and sunlight",
        "Letting the member who talked first pick without checking the budget",
        "Flipping a coin three times until the greenhouse comes out on top",
      ],
      correct: 0,
      hint: "When options need to meet concrete limits like money, days, and sunlight, scoring them against shared rules works best.",
    },
    practice: {
      prompt:
        "Before choosing a board game for Friday advisory, six students agree to take a quick hand-raise vote and go with whichever game gets the most votes. Uno gets four votes and chess gets two. What shows responsible follow-through from a student who voted for chess?",
      choices: [
        "Demand a brand-new vote using different rules until chess wins",
        "Accept the vote result, join Uno, or suggest chess for next Friday's list",
        "Hide the Uno cards so the table has no choice except to play chess",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Pair each group situation with the decision method that suits it best.",
      pairs: [
        ["Picking between two snack flavors for a twenty-person club party", "Majority vote"],
        ["Choosing a week-long lab project where every partner must carry an equal role", "Consensus check"],
        ["Selecting a fundraiser that must cost under thirty dollars and finish in five days", "Criteria grid"],
        ["A tie occurs after everyone cast their ballot for a movie clip", "Agreed tie-breaker like a runoff vote"],
      ],
    },
    check: {
      prompt:
        "A poster committee tries consensus to pick a color palette. Three members want neon green, while two say neon hurts their eyes to read. What does real consensus look like here?",
      choices: [
        "Outvoting the two students immediately because three is bigger than two",
        "Canceling the poster completely because nobody agreed on the first draft",
        "Adjusting the palette to forest green with crisp contrast so every member can live with it",
      ],
      correct: 2,
    },
    reteach:
      "Fair group decisions happen in two halves: picking the rule first, then honoring the outcome. Majority vote counts hands or ballots when speed matters. Consensus tweaks an idea until nobody has a serious objection. A criteria grid rates each choice against clear requirements like cost, safety, or accessibility. Once your team runs the rule you chose together, accepting the result—even when your favorite option came in second—builds trust for the next vote.",
    transfer: {
      setting: "at the robotics design table",
      prompt:
        "At robotics club, four teammates agree to score two gripper designs on durability, weight, and build time before deciding. Design B scores 11 points and Design A scores 8 points. Elena built the sketch for Design A. What response models strong group decision-making?",
      choices: [
        "Back Design B for the build and ask if one sturdy bolt idea from Design A can help",
        "Refuse to help assemble the robot unless the team drops the criteria scores",
        "Change the scoring numbers privately after everyone packs up their kits",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "During student council, members must choose a spirit-day theme that works for students with sensory sensitivities and requires zero store purchases. Which process uses an agreed method and respects the outcome?",
      choices: [
        "Pick the theme suggested by the loudest table and tell critics to sit spirit day out",
        "Score candidate themes on zero cost and sensory comfort, pick the highest scorer, and support the winner",
        "Keep voting over and over whenever a different subgroup dislikes the tally",
      ],
      correct: 1,
      rubric: {
        what: "selecting an agreed group decision method and honoring the fair result",
        notYet: "Pushes for a personal preference without using an agreed method or rejects a fair group outcome.",
        partly: "Helps apply a vote, consensus, or criteria check, but resists the outcome when a favorite option is not chosen.",
        yes: "Matches a real group choice to voting, consensus, or criteria and accepts the resulting decision constructively.",
      },
    },
  },

  "aivo.sel.6.identity-profile": {
    materials: "identity profile template, privacy-circle card (private, trusted few, whole class), and icon bank",
    teach:
      "Your identity is made of many threads: what you enjoy doing, languages or family traditions you carry, strengths you are building, and how you like to communicate—whether through speaking, writing, typing, signing, or using AAC. Building an identity profile lets you put those pieces into your own words or icons. Equally important is privacy control: you decide which parts belong on a class board, which parts go only to a trusted adult or close friend, and which parts stay completely private or marked 'pass.'",
    guided: {
      prompt:
        "For sixth-grade advisory, Lucas builds an identity profile with sections for hobbies, family culture, and communication preferences. He enjoys sharing that he cooks pupusas with his grandmother and prefers written instructions, but he feels uncomfortable sharing where his family moved from last year. What is the healthiest way to finish his profile?",
      choices: [
        "Force himself to write personal family history anyway so every blank line is full",
        "Copy his seatmate's interests onto his sheet so he does not have to think about himself",
        "Share his cooking and communication preferences publicly and keep his family move private",
      ],
      correct: 2,
      hint: "Remember who owns an identity profile: the student decides what to share with the class and what stays private.",
    },
    practice: {
      prompt:
        "Amina creates a digital identity card for a new STEM club. She uses text and icons to note that she speaks Somali at home, loves bridge-building puzzles, and participates best when she can type ideas before speaking aloud. Why is including communication style helpful on a club profile?",
      choices: [
        "It tells teammates a concrete way to work smoothly with her from day one",
        "It gives the club a reason to excuse her from every group activity",
        "It proves that typing is superior to speaking or signing in every classroom",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Sort each profile detail into the sharing circle a student might reasonably choose for it.",
      pairs: [
        ["Favorite graphic novel series and weekend skateboarding hobby", "Okay to post on an advisory bulletin board"],
        ["Prefers extra wait time or a text prompt before answering aloud", "Helpful to share with teachers and lab partners"],
        ["A private family stress or medical detail the student is not ready to discuss", "Keep private or choose to pass"],
        ["Home street address and personal phone passcode", "Never post on any shared profile"],
      ],
    },
    check: {
      prompt:
        "During an identity-collage activity, Jordan signs 'pass' when asked to read her cultural-traditions square aloud to the whole room, offering instead to show her music-and-coding square. How should classmates treat Jordan's boundary?",
      choices: [
        "Keep pressing her to explain her family square until she changes her mind",
        "Respect her choice to share only the parts she selected for the whole room",
        "Tell the advisor that Jordan did not complete the assignment properly",
      ],
      correct: 1,
    },
    reteach:
      "Think of your identity profile like a set of sliding doors—you control how wide each door opens. Start by picking three threads that feel authentic to you: maybe an interest (coding, soccer, drawing), a cultural or community root (food, language, music), and how you communicate best (speech, writing, signing, AAC, or visual cues). Next, label each item with your audience: whole class, small group, teacher only, or keep for myself. Your story belongs to you.",
    transfer: {
      setting: "at a summer arts camp",
      prompt:
        "On day one of a summer theater workshop, counselors pass out 'Get to Know Me' badges with space for pronouns, favorite backstage role, and sensory or communication notes. Kai adds 'lighting crew' and 'loud sirens bother my ears—headphones help,' and skips the family-photo box. What does Kai's badge show?",
      choices: [
        "Kai misunderstood the directions by skipping one of the four boxes on the badge",
        "Kai should hide sensory needs so camp counselors treat every camper identically",
        "Kai shared practical interests and support preferences while controlling personal privacy",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which student action best shows the full skill of creating an identity profile and deciding how to share it?",
      choices: [
        "Selecting real interests, cultural roots, and communication preferences, then marking which details are for classmates versus private",
        "Filling out every personal question on a public class slide deck even when a question feels uncomfortable",
        "Asking a friend to write the entire profile so both profiles look identical on the hallway wall",
      ],
      correct: 0,
      rubric: {
        what: "describing identity dimensions and choosing comfortable sharing boundaries",
        notYet: "Leaves identity dimensions blank or shares private information without considering audience boundaries.",
        partly: "Describes one or two interests or traits, but omits communication preferences or sharing boundaries.",
        yes: "Represents interests, cultural or personal roots, and communication style (via text, speech, sign, icons, or AAC) and intentionally chooses what to share or keep private.",
      },
    },
  },

  "aivo.sel.6.list-group-norms": {
    materials: "group-observation checklist, sticky notes, and AAC/writing log sheet",
    teach:
      "Every club, sports team, class table, or group chat has posted rules—and also unwritten norms that nobody puts on a syllabus. Unwritten norms show up in what members repeat without being reminded: how people claim a turn to talk, whether phones stay face down, how jokes are signaled, or who cleans up supplies. Watching one session carefully before jumping in lets you spot those quiet patterns. Noticing norms does not mean blindly copying harmful ones; it helps you read the room and decide how to participate.",
    guided: {
      prompt:
        "During his first visit to the middle-school chess club, Leo watches silently for ten minutes. He notices players tap the clock lightly, keep voices at a whisper near active boards, and shake hands or nod before resetting pieces. Nobody announced these habits. What is Leo identifying?",
      choices: [
        "Official school dress-code policies posted in the student handbook",
        "Unwritten group norms that guide how chess club members interact",
        "Random coincidences that will change completely every five minutes",
      ],
      correct: 1,
      hint: "Think about repeated habits a group follows automatically even though nobody read them from a rule sheet.",
    },
    practice: {
      prompt:
        "Sasha joins an after-school theater tech crew for one observation session and jots notes on her tablet. She sees crew members say 'Thank you, five!' when the stage manager calls five minutes, clip scripts to belts, and never step on taped spike marks. Which note captures an unwritten norm rather than a one-time accident?",
      choices: [
        "One crew member accidentally dropped a flashlight near the curtain",
        "The auditorium clock ran two minutes slow on Thursday afternoon",
        "Crew members echo time calls aloud and avoid stepping on stage floor tape",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each observation from a new group with the category it belongs to.",
      pairs: [
        ["Members drop a thumbs-up reaction on messages instead of typing 'okay' ten times", "Group-chat unwritten norm"],
        ["Runners form two neat lines behind the cone before stretching without being asked", "Athletics team unwritten norm"],
        ["Students raise a green card or type in chat when they want the next speaking turn", "Club discussion unwritten norm"],
        ["The fire-exit sign above the gym doorway glows red during practice", "Building safety fixture, not a social norm"],
      ],
    },
    check: {
      prompt:
        "After observing one session of the anime drawing club, Ben taps three notes on his AAC device: 'share markers back to center bin,' 'ask before touching someone's sketchbook,' and 'leave doodles on the board only on Fridays.' Why is checking unwritten norms after one session valuable?",
      choices: [
        "It helps a newcomer understand how the group respects space, tools, and turns",
        "It guarantees the newcomer will become club president by the second week",
        "It lets a newcomer avoid ever asking a clarifying question to another member",
      ],
      correct: 0,
    },
    reteach:
      "To spot unwritten norms quickly, scan three clues during your first visit: Turn-taking (how do people jump in or signal they are done?), Space and gear (where do backpacks, phones, and shared tools go?), and Tone (are people quiet and focused, or energetic and vocal?). Jot or tap two or three patterns you saw happen more than once. If a norm looks confusing—or feels excluding—you can always ask a welcoming member or advisor about it.",
    transfer: {
      setting: "in a study group chat",
      prompt:
        "Mei joins a math homework group chat on Sunday night and reads the last twenty messages before posting. She notices students share a photo of their setup attempt first before asking for a hint, and nobody sends messages after 9:00 p.m. What is Mei's sharpest next move?",
      choices: [
        "Text ten urgent messages at 10:30 p.m. asking for final answers without showing her setup",
        "Post a quick photo of her fraction setup before 9:00 p.m. to match the group's norm",
        "Delete the chat app because nobody wrote a welcome contract for her",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "After watching one robotics meeting, Jamal wants to record the group's unwritten norms in his notebook. Which list accurately captures unwritten social norms rather than unrelated details?",
      choices: [
        "The lab has six gray tables, two tall windows along the north wall, and a blue recycling bin beside the exit door",
        "Everyone wore running shoes to practice, the overhead lights flickered once, and the dismissal bell chimed at 4:15",
        "Teammates ask before borrowing wrenches, pause chatter during test runs, and log battery voltage on the whiteboard",
      ],
      correct: 2,
      rubric: {
        what: "observing a new group and recording its unwritten norms",
        notYet: "Lists physical room features or one-off events instead of repeated social habits.",
        partly: "Identifies one unwritten norm from the group, or mixes social norms with unrelated room details.",
        yes: "Accurately lists two or more repeated unwritten norms of a group using writing, speech, sign, or AAC after one observation.",
      },
    },
  },

  "aivo.sel.6.name-pressure-moves": {
    materials: "peer-pressure tactic deck, short dialogue scripts, and highlight markers",
    teach:
      "Peer pressure rarely announces itself with a warning label. Instead, people use specific social moves to shrink your thinking time and make saying no feel awkward. Common moves include teasing ('Don't be a baby'), counting down ('Three, two, one—do it!'), false consensus ('Literally everybody does this'), guilt-tripping ('If you were a real friend, you'd help'), and public dares in front of an audience. When you can spot and name the exact tactic being used, it loses much of its surprise power.",
    guided: {
      prompt:
        "Near the bike racks, two older kids dare Trevor to climb onto the maintenance shed roof. When Trevor hesitates, one says, 'Come on, everyone climbed up there last week—five, four, three...' Which two pressure moves are happening in that line?",
      choices: [
        "False consensus ('everyone does it') and a countdown to shrink thinking time",
        "Calm negotiation and offering an alternative activity after school",
        "Checking safety rules and inviting an adult coach to supervise",
      ],
      correct: 0,
      hint: "Listen to the exact words: claiming 'everyone' did it and counting backward to rush Trevor.",
    },
    practice: {
      prompt:
        "During lunch, Chloe asks Nina to hand over her science worksheet to copy before fifth period. When Nina hesitates, Chloe sighs and says, 'Wow, I thought we were actually close friends. Guess I was wrong.' Which pressure move is Chloe using?",
      choices: [
        "A group countdown meant to draw a hallway crowd",
        "Guilt-tripping by tying the friendship to saying yes",
        "Giving a neutral compliment about Nina's handwriting",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each line from a peer-pressure scene to the exact tactic it uses.",
      pairs: [
        ["'Seriously? Only little kids care about that rule.'", "Teasing or mocking"],
        ["'Literally every seventh grader already tried it.'", "Everyone-does-it claim"],
        ["'You've got three seconds—three, two, one!'", "Countdown squeeze"],
        ["'If you really had my back, you wouldn't hesitate.'", "Loyalty guilt-trip"],
      ],
    },
    check: {
      prompt:
        "Why does naming a pressure move quietly in your own mind—like thinking 'That's a countdown tactic'—help during a tense hallway moment?",
      choices: [
        "It makes the other person automatically apologize and walk away",
        "It proves you can ignore every suggestion your friends ever make",
        "It creates mental distance so you see the sales pitch instead of reacting on autopilot",
      ],
      correct: 2,
    },
    reteach:
      "Think of peer pressure moves like pop-up ads trying to get you to click before reading the fine print. Look for four classic pop-ups: the Mock (teasing you for hesitating), the Rush (counting down or yelling 'now!'), the Crowd ('everybody does it'), and the Guilt Hook ('a real friend would do this'). Once you label the tactic—even silently—you shift from feeling cornered to spotting the trick.",
    transfer: {
      setting: "in a gaming voice chat",
      prompt:
        "In an online game lobby, two squadmates urge Jayden to spam mean messages at a rival player. One says, 'Don't be lame, our whole clan always roasts losers—do it right now before the lobby closes!' Which pressure moves show up here?",
      choices: [
        "Teasing ('don't be lame'), everyone-does-it ('our whole clan'), and rushing the clock",
        "Honest feedback, calm curiosity, and asking for Jayden's opinion",
        "A private check-in and offering Jayden a chance to switch teams",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Read this locker-bay moment: 'Nobody even checks the hall pass, Darius—stop acting scared and come sneak out to the corner store with us right now.' Which breakdown names the pressure moves accurately?",
      choices: [
        "It uses polite persuasion and asks Darius to vote on where to walk",
        "It combines minimizing risk ('nobody checks'), teasing ('acting scared'), and urgency ('right now')",
        "It relies strictly on a fair compromise because both sides offered an option",
      ],
      correct: 1,
      rubric: {
        what: "identifying specific peer-pressure tactics used in a social scenario",
        notYet: "Calls the scene 'bad' or 'mean' without pointing to any specific pressure tactic used.",
        partly: "Names one pressure move in the scene, or confuses a tactic with a neutral request.",
        yes: "Accurately names the exact pressure moves (such as teasing, countdown, everyone-does-it, or guilt-tripping) present in a scenario.",
      },
    },
  },

  "aivo.sel.6.openers-and-followups": {
    materials: "conversation-opener cards, follow-up stem strips, and AAC quick-phrase tiles",
    teach:
      "Starting a conversation with someone new in middle school can feel awkward, especially in a new advisory, club, or lunch line. A dependable two-step pattern makes it easier: first, use a low-pressure opener anchored in what you both share right now (the class, a backpack pin, the club project, or a shared book); second, listen to their answer and ask one specific follow-up question that picks up a detail they gave you. Openers and follow-ups work equally well by voice, typing, texting, signing, or AAC.",
    guided: {
      prompt:
        "At the first coding-club meetup, Omar sits beside a student wearing a robotics hoodie and opens with, 'Hey, I noticed your hoodie—are you on the FTC team too?' The student smiles and replies, 'Yeah, I'm working on the arm code this year.' Which follow-up keeps the conversation going naturally?",
      choices: [
        "Stare down at his laptop without responding to what the student said",
        "Immediately switch topics to ask what grade the student got in geography",
        "Ask, 'Cool—what language are you using for the arm code, or what part is trickiest?'",
      ],
      correct: 2,
      hint: "Pick the response that grabs one specific thread from the classmate's reply—the arm code—and invites them to share more.",
    },
    practice: {
      prompt:
        "On the first day of sixth-grade art, Tessa wants to start a conversation with a new tablemate who is sketching a comic character. Which opener gives an easy, low-pressure entry point?",
      choices: [
        "'That character's jacket looks awesome—are you drawing from a series or making your own?'",
        "'Why are you drawing a comic before the teacher even passed out clay?'",
        "'Tell me your top ten secrets right now so we can become best friends.'",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each classmate's reply with the follow-up question that directly builds on it.",
      pairs: [
        ["'I just moved here from Tucson last month.'", "'What's been the biggest difference between schools so far?'"],
        ["'I'm trying out for percussion in band.'", "'Which percussion instrument are you hoping to play most?'"],
        ["'My aunt taught me how to bake sourdough bread.'", "'Was keeping the starter alive hard at first?'"],
        ["'I mostly read mystery graphic novels.'", "'Do you have a favorite series I should check out from the library?'"],
      ],
    },
    check: {
      prompt:
        "In the library makerspace, Diego uses his AAC device to select 'Nice sticker—what game is that from?' When his classmate answers, 'It's Hollow Knight—I'm stuck on a boss,' Diego types 'Which boss is giving you trouble?' Why does this exchange work so well?",
      choices: [
        "Diego spoke louder than everyone else at the table to hold attention",
        "Diego used a shared-context opener and linked his follow-up straight to his peer's reply",
        "Diego asked five yes-or-no questions in a row without waiting for any answer",
      ],
      correct: 1,
    },
    reteach:
      "Think of a conversation like tossing a ball back and forth rather than giving a speech. Step 1 is the Easy Toss (the opener): notice something right in front of you—a club supply, a book cover, a team sweatshirt, or a class prompt—and ask an open question. Step 2 is Catch and Return (the follow-up): catch one concrete word from their reply and ask a 'how', 'what', or 'which' question about it. If the other person gives short answers and turns away, it is also completely fine to wrap up politely.",
    transfer: {
      setting: "at the community swim center",
      prompt:
        "While waiting for beginner kayak lessons at the community center, Priya notices another sixth grader adjusting a waterproof phone pouch. Priya opens with, 'Have you done kayaking before, or is this your first time too?' The peer says, 'First time—I'm mostly hoping I don't tip over.' What follow-up fits best?",
      choices: [
        "Say 'Okay' and walk to the opposite end of the dock without another word",
        "Start listing every trophy Priya won in track last spring",
        "Laugh warmly and ask, 'Same here—did the instructor say how they teach us to get back in if we tip?'",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Liam sits next to a new classmate in homeroom who is organizing colored guitar picks in a tin. Which pair shows both a strong opener and a connected follow-up after the classmate says, 'Yeah, I'm learning acoustic guitar'?",
      choices: [
        "Opener: 'Those picks are cool—do you play?' Follow-up: 'Nice, what song are you working on right now?'",
        "Opener: 'Are those yours?' Follow-up: 'Did you finish the social studies map?'",
        "Opener: 'I play drums better than guitar.' Follow-up: 'Don't you think guitar is boring?'",
      ],
      correct: 0,
      rubric: {
        what: "starting a conversation with a relevant opener and sustaining it with a connected follow-up",
        notYet: "Leaves the exchange stalled after one word or shifts topics without connecting to what the peer shared.",
        partly: "Uses a friendly opener, or asks a follow-up question that does not link to the classmate's reply.",
        yes: "Uses a context-appropriate opener and a specific, connected follow-up question via speech, writing, sign, or AAC.",
      },
    },
  },

  "aivo.sel.6.plan-exit-moves": {
    materials: "exit-line pocket cards, risky-offer scenario cards, and trusted-adult contact card",
    teach:
      "When someone offers a risky dare, a vape, or asks you to help shoplift at a corner store, inventing a smooth refusal on the spot is hard because your brain is under social stress. Planning two or three exit lines and physical exit moves ahead of time removes the guesswork. Effective exit moves pair a short, calm refusal ('No thanks, I'm out' or 'Not my thing') with an immediate action: walking toward a busy counter, texting a parent a code word for a ride, or moving back toward a safer friend group.",
    guided: {
      prompt:
        "Before walking to the strip mall after school, Maya plans an exit move in case older kids offer a vape near the alley. Which rehearsed plan gives her both a clear exit line and a concrete physical exit move?",
      choices: [
        "Hope nobody ever offers anything so she does not need to think about an exit",
        "Say 'Nah, I'm good' and walk straight into the library lobby to text her older sister",
        "Stay in the alley arguing for twenty minutes about why vaping hurts lungs",
      ],
      correct: 1,
      hint: "Strong exit plans are brief and combine what you say with where your feet go next.",
    },
    practice: {
      prompt:
        "At a neighborhood market, an acquaintance whispers to Devon, 'Grab two packs of candy while the clerk is stocking the back.' Devon already rehearsed a code-text exit with his dad. What puts his exit plan into action cleanly?",
      choices: [
        "Keep walking down the candy aisle holding the packs while deciding what to do",
        "Yell loudly across the store to start an argument with the acquaintance",
        "Say 'I'm not doing that,' step back to the front register area, and text his dad the agreed ride code",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each risky situation with a practical pre-planned exit move.",
      pairs: [
        ["Someone passes a vape behind the bleachers after a game", "Say 'No thanks, I have asthma' or 'Not for me' and walk toward the main lights"],
        ["Friends dare you to climb a fenced construction crane", "Say 'I'm passing on that' and head back toward the sidewalk bus stop"],
        ["Someone asks you to slip items into your backpack at a store", "Say 'Count me out' and walk straight to the front door or cashier area"],
        ["A hangout turns unsafe and you need an immediate pickup without drama", "Send your pre-arranged code text to a parent or trusted adult"],
      ],
    },
    check: {
      prompt:
        "Why do short, low-drama exit lines—like 'Nah, I'm heading home'—usually work better than long lectures during a risky offer?",
      choices: [
        "Short lines give the other person nothing to debate while letting you leave immediately",
        "Long lectures are illegal in public parks and corner stores",
        "Short lines guarantee the other person will stop taking risks forever",
      ],
      correct: 0,
    },
    reteach:
      "Think of an exit plan like a fire-drill route: you practice it while calm so your body knows where to go when pressure spikes. Build a three-piece pocket kit: (1) a short, boring 'no' line ('Not my thing,' 'I'm out,' 'Gotta catch my ride'); (2) a move for your feet (step toward lights, adults, or a public doorway); and (3) a backup contact or code word you agreed on with a parent, guardian, or trusted adult. You never owe anyone an explanation for staying safe.",
    transfer: {
      setting: "at a neighborhood skate park",
      prompt:
        "At the skate park, two teens urge Zoe to film a dangerous stunt jumping over a cracked concrete stairwell. Zoe planned her exit moves last week. Which response applies her pre-planned exit effectively?",
      choices: [
        "Hold the camera anyway so she will not look boring to the older skaters",
        "Say 'I'm not filming that—catching up with my cousin,' put her phone away, and roll over to the main plaza",
        "Promise to film it tomorrow instead so they leave her alone for ten minutes",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which pre-planned exit strategy best prepares a sixth grader for a risky peer offer like a dare, vaping, or shoplifting?",
      choices: [
        "Waiting until the risky offer shows up and counting on inventing a clever excuse on the spot",
        "Planning to argue loudly with anyone who offers something risky so nearby bystanders gather around",
        "Rehearsing a brief refusal line, a step toward a safe public spot, and a backup trusted-adult text",
      ],
      correct: 2,
      rubric: {
        what: "preparing concrete exit lines and physical exit moves for risky offers",
        notYet: "Relies on staying in the risky spot or gives no concrete line or departure move.",
        partly: "Names a refusal phrase without a physical exit move, or plans to leave without a clear line or safety backup.",
        yes: "Pairs a brief, calm refusal line with an actionable exit move and optional trusted-adult backup before a risky offer arises.",
      },
    },
  },

  "aivo.sel.6.plan-week-downtime": {
    materials: "weekly grid planner, homework estimate cards, and protected downtime color stickers",
    teach:
      "Middle school brings multiple classes, club schedules, and tests that can stack up on the same night. Planning homework across a full week on one calendar prevents Thursday-night panic. Just as crucial is blocking off one protected daily downtime or recovery slot—such as thirty minutes to walk the dog, draw, shoot hoops, listen to music, or decompress quietly—before filling every remaining hour. Brains consolidate learning better when recovery time is built into the plan instead of treated as a leftover prize.",
    guided: {
      prompt:
        "On Sunday evening, Mateo maps his week: math practice (25 minutes Monday and Wednesday), history reading due Thursday (45 minutes total), and soccer practice Tuesday and Thursday from 4:00 to 5:30. He wants to protect a 30-minute daily recovery block. Which plan balances homework and recovery?",
      choices: [
        "Split history reading into 20 minutes Monday and 25 minutes Wednesday, and keep a 30-minute recharge block every afternoon",
        "Save all math and history work for Wednesday at 9:30 p.m. and skip downtime all week",
        "Cancel soccer practice both days so he can stare at his history textbook for four straight hours",
      ],
      correct: 0,
      hint: "Check which schedule spreads the history reading onto lighter afternoons while protecting recovery every day.",
    },
    practice: {
      prompt:
        "Priya puts a 30-minute 'music & sketch' recovery block on her weekly calendar every day at 4:00 p.m. On Tuesday her English teacher assigns a short paragraph due Friday. Where should Priya slot the paragraph so her recovery block stays protected?",
      choices: [
        "Erase Tuesday's and Wednesday's recovery blocks to finish three extra drafts immediately",
        "Schedule 20 minutes right after her recovery block on Tuesday or Thursday while keeping downtime intact",
        "Leave the paragraph off her calendar completely and try to write it on the bus Friday morning",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each weekly planning move into whether it supports balanced pacing or creates burnout.",
      pairs: [
        ["Marking a 30-minute daily decompression block on the calendar first", "Supports balanced pacing"],
        ["Breaking a Friday lab report into three 20-minute chunks across Monday–Wednesday", "Supports balanced pacing"],
        ["Booking homework back-to-back from 3:30 to 9:30 p.m. with zero breaks", "Creates burnout"],
        ["Leaving every multi-day assignment unscheduled until the night before it is due", "Creates burnout"],
      ],
    },
    check: {
      prompt:
        "Why does placing a daily recovery block on the weekly calendar BEFORE assigning homework slots make a real difference?",
      choices: [
        "It tells teachers not to assign any homework during that week",
        "It automatically finishes math practice while you rest",
        "It treats rest as a planned necessity rather than something you lose whenever tasks expand",
      ],
      correct: 2,
    },
    reteach:
      "Build your weekly calendar in three calm layers. Layer 1: anchor fixed commitments (school, transit, clubs, chores, dinner, sleep). Layer 2: shade one daily recovery block—even 20 to 30 minutes of low-demand rest, movement, music, or quiet time—so every day has a pressure valve. Layer 3: fit homework chunks into the open spaces, splitting big tasks across two or three days. You can use a paper grid, color stickers, or a digital calendar.",
    transfer: {
      setting: "during band concert week",
      prompt:
        "During spring concert week, Amir has evening dress rehearsal Wednesday and the concert Thursday, plus a science quiz Friday. How should he map his week on Sunday?",
      choices: [
        "Study science in two short blocks Monday and Tuesday, keep his daily downtime slot, and do a 10-minute review Thursday afternoon",
        "Skip all studying Monday through Wednesday, erase every break Thursday, and cram past midnight",
        "Drop his daily quiet reading block all week even on Monday when his afternoon is completely open",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which weekly planner demonstrates full mastery of organizing homework across a week while protecting daily downtime?",
      choices: [
        "A list of due dates on a sticky note with no times assigned and no breaks scheduled",
        "A seven-day grid spreading homework into realistic chunks around activities with one clear daily recovery block protected each day",
        "A tightly packed calendar that schedules extra credit over every evening break from Monday through Sunday",
      ],
      correct: 1,
      rubric: {
        what: "scheduling weekly homework in chunks while protecting one daily downtime block",
        notYet: "Packs work onto the final night or omits any protected downtime block across the week.",
        partly: "Places homework across multiple days, or marks downtime on only one or two days instead of daily.",
        yes: "Distributes weekly homework realistically around fixed commitments while protecting one daily downtime or recovery block.",
      },
    },
  },

  "aivo.sel.6.rate-stress-technique": {
    materials: "1-to-5 stress rating card, technique menu (paced breathing, walk, music, stretch), and trial tracker",
    teach:
      "Different stress-reduction tools work differently for different people—and even for the same person on different days. Instead of guessing whether a tool helps, treat it like a quick science trial: rate your stress level from 1 (calm) to 5 (maxed out) BEFORE a known stressor, try one chosen technique—such as paced breathing, a short corridor walk, stretching, or three minutes of steady music—and rate your level again afterward. Recording honest before-and-after numbers helps you keep what works and swap out what does not.",
    guided: {
      prompt:
        "Before giving an oral book summary in English, Nina rates her stress at 4 out of 5. She steps into the hall for a two-minute quiet walk, returns, and rates her stress at 2 out of 5. What does Nina's rating tell her?",
      choices: [
        "She must have rated herself dishonestly because stress should drop to zero immediately",
        "She should stop using walking completely because her score stayed above 1",
        "A short walk noticeably lowered her stress before presenting and is worth keeping in her toolkit",
      ],
      correct: 2,
      hint: "Compare her starting number (4) to her ending number (2): did the tool move the needle in a helpful direction?",
    },
    practice: {
      prompt:
        "Before a tricky math quiz, Lucas tries listening to upbeat pop songs for three minutes. His stress starts at 4 and finishes at 4, because the fast lyrics distract his thoughts. What is the smartest next step based on his trial data?",
      choices: [
        "Log the 4-to-4 result honestly and test a different tool, like paced breathing or instrumental audio, next time",
        "Write down that it dropped to 1 so his tracker looks neat for the teacher",
        "Conclude that stress techniques never work for him and throw away his tracker",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each before-and-after stress rating trial with the conclusion the data supports.",
      pairs: [
        ["Paced 4-in / 6-out breathing before lab: 4 down to 2", "Strong match—keep as a go-to pre-stressor tool"],
        ["Listening to heavy lyrical music before a quiz: 3 stayed at 3", "Neutral effect—test a different option next time"],
        ["Slow shoulder stretches before band chair test: 5 down to 3", "Helpful drop—takes the sharp edge off high tension"],
        ["Skipping a technique and scrolling stressful texts: 3 up to 5", "Increased tension—replace with a calming cue"],
      ],
    },
    check: {
      prompt:
        "During a trial, Eli rates his tension before a spelling check as 3, tries box breathing, and rates it 3 afterward. Is a 3-to-3 score a failure?",
      choices: [
        "Yes, because students are required to feel calm after trying box breathing",
        "No—it is honest data showing Eli can try another tool like a wall push or brief walk next time",
        "Yes, because Eli should have breathed twice as hard to force the rating down",
      ],
      correct: 1,
    },
    reteach:
      "Treat stress tools like testing sneakers—you only know what fits after trying them on and checking how they feel. Follow three quick steps: (1) Score your tension 1 to 5 right before a predictable stressor (a quiz, presentation, or noisy assembly); (2) Run ONE technique for two to three minutes (paced breathing, a brief walk, calm music, or seated stretches); (3) Score 1 to 5 again. Your honest rating is never wrong; it simply shows which tools earn a spot on your personal menu.",
    transfer: {
      setting: "before a dentist appointment",
      prompt:
        "Sitting in the dental waiting room, Sofia notices her stress is at 4 out of 5. She puts on her pre-saved rain-sounds track and slows her exhales for three minutes, then checks in again at 2 out of 5. What skill did Sofia apply outside school?",
      choices: [
        "Ignoring her body signals until the appointment finished",
        "Asking the receptionist to cancel her visit because she felt nervous",
        "Applying a chosen calming technique before a stressor and rating its real effect",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which student log entry shows the full skill of applying a stress-reduction technique before a stressor and rating its effect?",
      choices: [
        "'Before science lab presentation: rated 4/5. Did 6 slow exhales at my desk. After: rated 2/5—shoulders felt looser, will use again.'",
        "'Read a poster listing ten stress techniques on the classroom wall during advisory.'",
        "'Felt stressed after my math test was already over, so I decided stress trackers do not help.'",
      ],
      correct: 0,
      rubric: {
        what: "using one chosen stress technique before a stressor and honestly rating its impact",
        notYet: "Names a technique without trying it before a stressor or skips rating how it affected stress.",
        partly: "Applies a chosen technique before a stressor, or rates stress only once without comparing before and after.",
        yes: "Applies one chosen technique (breathing, walk, music, stretch, or sensory tool) ahead of a stressor and honestly rates its before-and-after impact.",
      },
    },
  },

  "aivo.sel.6.refuse-and-stay-friends": {
    materials: "three-part refusal frame cards (clear no, brief reason, alternative) and friendship scenario strips",
    teach:
      "Saying no to a close friend can feel scarier than saying no to a stranger, because you care about keeping the friendship warm. Giving in just to avoid awkwardness often builds resentment, while snapping harshly can hurt the relationship. A steady three-part frame keeps both your boundary and the friendship intact: state a clear no, offer a brief honest reason, and suggest an alternative you are genuinely glad to do together—for example, 'I can't send you my homework answers because I don't want either of us in trouble, but I can walk through problem four with you at lunch.'",
    guided: {
      prompt:
        "Jordan's close friend Sam asks to copy Jordan's completed math worksheet before homeroom. Jordan wants to hold his boundary without ending the friendship. Which reply includes a clear refusal, a brief reason, and a friendly alternative?",
      choices: [
        "'Fine, copy my whole sheet just this once before the bell, but please don't tell anyone or ask again.'",
        "'I can't share my answers so neither of us loses credit, but let's solve the two hardest problems together.'",
        "'Definitely not—you skipped doing your own worksheet last night and shouldn't put that stress on me now.'",
      ],
      correct: 1,
      hint: "Check for all three pieces: a direct no, a short honest reason, and a real alternative that shows care for the friend.",
    },
    practice: {
      prompt:
        "Maya's best friend invites her to spend Saturday afternoon at a loud, crowded indoor arcade. Crowded arcades trigger headaches for Maya, yet she still wants time with her friend. Which response turns down the arcade while protecting the friendship?",
      choices: [
        "Ignore her friend's texts until Monday morning and claim her charger stopped working over the weekend",
        "Say yes to the noisy arcade anyway and sit quietly with a pounding headache for the entire afternoon",
        "Text, 'Loud arcades give me headaches, so I'll pass—want to grab smoothies and walk the park Saturday?'",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each friend's request with the refuse-and-offer-alternative line that fits it.",
      pairs: [
        ["'Let's stay up playing online until 1:00 a.m. tonight.'", "'I need to log off by 9:30 for tomorrow's quiz, so let's play two rounds right after dinner instead.'"],
        ["'Share your locker combination so I can stash my hoodie.'", "'I keep my combo private so nothing gets mixed up, but I'll meet you there after fourth period to grab it.'"],
        ["'Skip seventh-period study hall with me in the courtyard.'", "'I'm staying in study hall so I don't get detention, let's sit together on the bus ride home.'"],
        ["'Lend me your brand-new headphones for the weekend.'", "'I'm careful with my headphones because I saved up for them, but we can share a playlist after school today.'"],
      ],
    },
    check: {
      prompt:
        "Why does offering a genuine alternative after a clear 'no' help preserve a middle-school friendship?",
      choices: [
        "It signals that you are declining the specific request, not rejecting the friend as a person",
        "It tricks the friend into forgetting they ever asked you for a favor",
        "It proves you are always willing to change your mind if they ask twice",
      ],
      correct: 0,
    },
    reteach:
      "Use the No-Why-Pivot formula whenever a friend asks for something that crosses your limit. Step 1 (No): keep it plain and unambiguous—'I can't' or 'I'm passing on that.' Step 2 (Why): one short, non-blaming sentence about your own limit ('I need sleep,' 'I don't share passwords'). Step 3 (Pivot): offer a concrete alternative you actually want to do together. You can speak, text, sign, or send it via AAC—warmth and firmness belong in the same sentence.",
    transfer: {
      setting: "at the neighborhood library",
      prompt:
        "At the public library, Eli's friend asks him to sneak snacks into the quiet computer room where food is banned. Eli wants to follow the library rule and still hang out. Which response uses the full frame?",
      choices: [
        "Walk away without answering and find an empty desk on another floor of the library until pickup",
        "Say, 'No food allowed inside or they lock accounts—let's eat on the courtyard bench first for ten minutes'",
        "Stuff the snack bags deep inside his backpack anyway so his friend won't feel awkward or turned down",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Tessa's friend asks to borrow Tessa's sketchbook to take home for a week, and Tessa worries it might get lost before art grading. Which reply demonstrates turning down a friend cleanly while keeping the friendship intact?",
      choices: [
        "'Maybe next week, I'll think about it,' and then dodge her friend in the hallway until grading ends",
        "'No chance—you misplace your own folders every week and I don't trust you with my art book.'",
        "'My graded art is inside so it stays with me, but you can flip through it or snap photos at lunch.'",
      ],
      correct: 2,
      rubric: {
        what: "refusing a friend's request with a clear no, honest reason, and constructive alternative",
        notYet: "Gives in against personal limits, avoids replying, or uses insults that strain the friendship.",
        partly: "States a refusal clearly, or gives a reason, without offering a workable alternative that maintains connection.",
        yes: "Combines a clear refusal, a brief non-blaming reason, and a realistic alternative via speech, text, sign, or AAC.",
      },
    },
  },

  "aivo.sel.6.self-requested-break": {
    materials: "discreet break-signal pass card, AAC break tile, and classroom reset menu",
    teach:
      "Noticing early that your focus or regulation is slipping—and requesting a short reset BEFORE boiling over—is a mature middle-school self-management skill, never a punishment. Every break routine works best when you and your teacher agree on a low-key signal in advance, such as placing a pass card on the corner of your desk, tapping a break icon on an AAC board, or giving a subtle hand cue. The full routine has three parts: use the agreed signal cleanly, take the agreed reset in the designated spot, and return quietly ready to re-enter the lesson.",
    guided: {
      prompt:
        "Before the semester starts, Owen and his science teacher agree that Owen can place a blue bookmark on the top corner of his desk whenever noise or frustration spikes, step into the hallway reset bench for three minutes, and return without interrupting. Mid-lab, Owen feels his shoulders clenching and thoughts racing. What follows their agreed routine?",
      choices: [
        "Set the blue bookmark on his desk corner, walk calmly to the bench for his reset, and return quietly",
        "Walk straight out of the classroom without using the bookmark so nobody notices him",
        "Stay in his seat until he shouts at his lab partner and gets sent to the office",
      ],
      correct: 0,
      hint: "Look for the choice that uses the agreed signal early, takes the reset calmly, and rejoins cleanly.",
    },
    practice: {
      prompt:
        "Amir uses his agreed thumbs-on-desk cue during sixth-period math, steps to the calm corner for four minutes of slow breathing, and feels steady again. What finishes the return half of the break skill?",
      choices: [
        "Wander over to chat with three friends across the room before sitting back down",
        "Return silently to his seat, tuck the pass away, and check the board for the current problem",
        "Remain in the calm corner for the rest of the period even after feeling ready to work",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Order and pair each stage of a self-requested regulation break with what it looks like.",
      pairs: [
        ["Notice early body clues like a tight jaw or racing mind", "Spot the need before reaching a meltdown"],
        ["Place the agreed desk card, tap the AAC break tile, or use the hand cue", "Signal the teacher discreetly"],
        ["Step to the agreed spot and use one reset tool like breathing or wall pushes", "Take the planned regulation reset"],
        ["Walk back calmly, return the pass, and pick up on the current task", "Re-enter class ready to continue"],
      ],
    },
    check: {
      prompt:
        "During English group work, Nadia taps the '3-min break' button on her communication tablet—the exact signal she and her teacher set up—walks to the water fountain and back, and rejoins her table. Why does an agreed signal help both Nadia and the class?",
      choices: [
        "It announces Nadia's stress level to every classmate in the room",
        "It lets Nadia skip whichever reading chapters she dislikes",
        "It keeps her adult informed for safety while letting her reset privately with zero disruption",
      ],
      correct: 2,
    },
    reteach:
      "A self-requested break is like calling a quick timeout in basketball before a bad pass happens. Remember three quiet steps: Cue, Reset, Rejoin. Cue means using the exact discreet signal you and your teacher agreed on—card, tap, sign, or nod—so they know where you are. Reset means spending those agreed minutes actually regulating (breathing, water, stretching, quiet bench) rather than roaming the hall. Rejoin means slipping back in smoothly and asking a neighbor or checking the board for where the class is.",
    transfer: {
      setting: "during band sectional rehearsal",
      prompt:
        "In a loud brass sectional rehearsal, Diego feels sensory overload rising and remembers he agreed with the band director to hold up two fingers near his music stand before stepping into the quiet practice booth for three minutes. What should Diego do?",
      choices: [
        "Pack up his trombone and walk all the way to the cafeteria without telling the director",
        "Give the two-finger cue to the director, step into the quiet booth to reset, and return for the next piece",
        "Cover his ears and push through until he feels dizzy because asking for a reset seems awkward",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which description shows a sixth grader completing the entire self-requested break routine independently?",
      choices: [
        "Spotting early tension, showing the agreed desk pass, resetting briefly, and rejoining class quietly",
        "Walking out of the classroom whenever an assignment feels repetitive and strolling back after the bell",
        "Sitting silently with rising frustration until the teacher notices tears and walks over to offer a pass",
      ],
      correct: 0,
      rubric: {
        what: "signaling, taking, and returning smoothly from a self-requested regulation break",
        notYet: "Leaves without using the agreed signal, avoids returning, or waits until escalation removes choice.",
        partly: "Uses the agreed signal to leave for a break, or returns smoothly only after an adult prompt.",
        yes: "Independently uses the agreed signal (card, gesture, sign, or AAC), regulates during the break, and returns quietly ready to rejoin.",
      },
    },
  },

  "aivo.sel.6.three-viewpoint-analysis": {
    materials: "three-lens viewpoint organizer (Person A, Person B, Bystander) and scenario cards",
    teach:
      "Most social conflicts look completely different depending on where you are standing. If you only ask the two people in the middle of an argument, you still miss the wider context—and sometimes each person assumes the other acted on purpose. A three-viewpoint analysis maps the same event through three lenses: Person A's experience, Person B's experience, and a Bystander who witnessed what happened from a few feet away. Looking at all three views helps you separate accidents from intent and spot fair solutions.",
    guided: {
      prompt:
        "In the cafeteria, Marcus sets his backpack on an empty chair to save it for his cousin, then walks to grab napkins. While he is gone, Elena moves the bag gently onto the floor and sits down because she thinks someone forgot it. A bystander, Leo, saw Marcus drop the bag and walk off quickly. How does Leo's bystander lens add useful information?",
      choices: [
        "Leo can prove Elena stole the seat on purpose to start a lunch fight",
        "Leo should pick whichever student is his closer friend and back that story",
        "Leo saw both halves—Marcus rushing away and Elena arriving after—showing it was a plain mix-up",
      ],
      correct: 2,
      hint: "Think about what the witness saw from the outside that neither Marcus nor Elena knew about each other.",
    },
    practice: {
      prompt:
        "During a crowded hallway bell change, Priya turns suddenly and knocks Jordan's binder out of his hands. Jordan assumes Priya bumped him on purpose because they disagreed in lab earlier. A bystander walking behind Priya saw someone else trip into Priya's elbow first. Which detail belongs in the Bystander lens?",
      choices: [
        "Someone behind Priya stumbled into her arm right before she bumped Jordan's binder",
        "Jordan felt frustrated because his math notes scattered across the floor",
        "Priya wished she had put her lab worksheet inside a folder earlier",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each perspective from a lab-table disagreement to its viewpoint lens.",
      pairs: [
        ["'I grabbed the beaker myself because the timer was almost up and I worried our trial would ruin.'", "Person A (took the tool)"],
        ["'I was lining up the measurement when the beaker got pulled out of my hand without asking.'", "Person B (lost their turn)"],
        ["'Both partners looked stressed by the clock and neither heard the other speak over the fan.'", "Bystander at the next bench"],
        ["'Let's agree to call out before grabbing equipment during the next trial.'", "Shared repair step"],
      ],
    },
    check: {
      prompt:
        "On the bus, Zoe puts her headphones on and does not hear Kai say 'Excuse me' to get out at his stop, so Kai climbs awkwardly over her backpack and snaps at her. Which three-viewpoint summary accurately captures Person A, Person B, and a Bystander across the aisle?",
      choices: [
        "Zoe wanted to block Kai, Kai overreacted, and the bystander knew Zoe was clearly in the wrong",
        "Zoe missed the cue because of headphones, Kai worried about missing his stop, and the bystander saw neither person notice the other's cue",
        "Only Kai's perspective matters because getting off at the right bus stop is the main rule",
      ],
      correct: 1,
    },
    reteach:
      "Picture three camera angles filming the same hallway scene. Camera 1 sits on Person A's shoulder: what did they notice, want, and assume? Camera 2 sits on Person B's shoulder: what looked unfair or confusing to them? Camera 3 stands five steps back as the Bystander: what wider clue—noise, timing, crowds, or another person—did both sides miss? Putting all three camera angles side by side shrinks blame and opens up practical fixes.",
    transfer: {
      setting: "during gym floor hockey",
      prompt:
        "In gym floor hockey, Ben passes hard toward the goal and accidentally clips Nadia's shin as she cuts across the crease. Nadia thinks Ben swung carelessly; Ben thought the lane was clear; a bystander on the sideline saw the bright glare off the gym floor hide Nadia's shadow. What does the three-viewpoint picture reveal?",
      choices: [
        "Ben should sit out floor hockey for the rest of the month since shin bruises take time to heal",
        "Nadia should stay strictly on defense and never cut across the goal crease during gym games again",
        "Ben thought the lane was clear, Nadia felt hit unexpectedly, and the bystander spotted the floor glare",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Two classmates clash when one erases half a whiteboard diagram the other still needed for notes, while a third classmate watched from the front row. Which response demonstrates complete three-viewpoint analysis?",
      choices: [
        "Telling the eraser to apologize in front of the class without asking why they walked up to the board",
        "Writing down both arguing classmates' complaints in detail while skipping what the front-row witness saw",
        "Noting the eraser thought work was done, the note-taker lost notes, and the witness saw the teacher advance slides",
      ],
      correct: 2,
      rubric: {
        what: "analyzing one social situation across both participants and a bystander viewpoint",
        notYet: "Describes only one person's side or jumps straight to assigning blame.",
        partly: "Captures the viewpoints of both people directly involved, but omits what a bystander observed.",
        yes: "Clearly explains the perspectives of both participants plus a bystander, showing how the wider context clarifies the event.",
      },
    },
  },

  // ─────────────────────────────── GRADE 7 ───────────────────────────────

  "aivo.sel.7.counter-procrastination": {
    materials: "procrastination-pattern log, five-minute starter card, and focus-block checklist",
    teach:
      "Procrastination is rarely about laziness—most seventh graders stall when a task feels huge, unclear, or boring. Common stalling patterns include endless desk organizing, checking notifications before opening the document, or waiting until you 'feel motivated.' Once you catch your own personal stall pattern, you can interrupt it with a tiny five-minute starter step: open the file, write the title and three messy bullet points, or solve just problem one during a short ten-minute focus block. Starting shrinks the wall far more reliably than waiting for a sudden burst of energy.",
    guided: {
      prompt:
        "Every time Aiden has a seventh-grade history essay due, he spends forty minutes reorganizing his backpack, sharpening pencils, and switching playlists before opening his laptop. Which strategy directly interrupts Aiden's stalling pattern?",
      choices: [
        "Notice the desk-organizing stall and commit to a five-minute starter step of typing just his thesis and three rough bullets",
        "Wait until Sunday night at 10:00 p.m. when pressure finally forces him to write the entire essay at once",
        "Spend another twenty minutes color-coding his binders so his workspace looks completely spotless first",
      ],
      correct: 0,
      hint: "Find the option that names his exact stalling habit and swaps in a small five-minute opening move.",
    },
    practice: {
      prompt:
        "Whenever Maya sees twenty algebra practice problems, she opens three tabs to 'find the right study music' and never starts problem one. What tiny starter move breaks that loop effectively?",
      choices: [
        "Promise herself she will finish all twenty problems without standing up once",
        "Close the extra tabs, pick one saved playlist, and work only problems one and two during a five-minute start",
        "Put the math binder away and hope the teacher extends the deadline tomorrow morning",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each procrastination pattern with a five-minute starter step built to counter it.",
      pairs: [
        ["Staring at a blank English slide deck unsure how to design it", "Type ugly plain-text headings on three slides for five minutes before touching fonts"],
        ["Checking phone messages every ninety seconds before studying science", "Place the phone across the room and review just five vocabulary cards first"],
        ["Cleaning the whole bedroom instead of starting a lab report", "Set the broom aside and write only the lab title and hypothesis sentence"],
        ["Waiting for motivation to arrive before practicing clarinet scales", "Assemble the instrument and play one slow scale for five minutes"],
      ],
    },
    check: {
      prompt:
        "Why does a five-minute starter block often carry a student past the hardest part of a dreaded assignment?",
      choices: [
        "Five minutes is long enough to finish every multi-page middle-school research paper",
        "Teachers give automatic bonus points whenever students write down five minutes on a log",
        "Lowering the entry bar quiets perfectionism and gets momentum rolling once the first few lines exist",
      ],
      correct: 2,
    },
    reteach:
      "Treat procrastination like a predictable tripwire you can step around. Step 1: name your personal detour—do you scroll, snack, reorganize, or stare at a blank page? Step 2: shrink the first move until it feels almost laughably doable in five minutes—open the document, write one rough sentence, or copy the formula for question one. Step 3: work steadily for one short ten-minute focus block with zero multitasking. You are allowed to stop after five minutes—most days, starting was the only real barrier.",
    transfer: {
      setting: "preparing a weekend science fair board",
      prompt:
        "On Saturday morning, Lucas keeps delaying his tri-fold science board by reorganizing his art markers and checking group chats. Which action uses his counter-procrastination toolkit?",
      choices: [
        "Catch the avoidance loop, silence the chat, and lay out just the title banner and data chart for five steady minutes",
        "Tell himself he works better under panic and leave the entire board untouched until Sunday night",
        "Buy a brand-new set of neon markers online before taping a single graph onto the board",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which student reflection demonstrates catching a personal procrastination pattern and countering it with a concrete starter strategy?",
      choices: [
        "Writing 'I always put off big tasks because I am bad at planning' and closing the notebook for the night",
        "Noting 'I stall on reading logs with sports clips, so I parked my phone and read two pages for five minutes'",
        "Copying down five assignments due next month onto a fresh planner page without picking a first step for any",
      ],
      correct: 1,
      rubric: {
        what: "identifying a personal procrastination pattern and applying a five-minute starter step",
        notYet: "Describes procrastination only as a permanent trait or names no concrete starter step.",
        partly: "Identifies a stalling habit, or sets a starter goal that is still too big and vague to launch immediately.",
        yes: "Names a specific personal stalling pattern and pairs it with a concrete, low-barrier five-minute starter or short focus block.",
      },
    },
  },

  "aivo.sel.7.exit-and-return": {
    materials: "planned exit-line card, AAC step-out tile, and re-entry sentence stems",
    teach:
      "When a disagreement heats up—whether with a lab partner, teammate, sibling, or coach—pushing through while your voice shakes or anger surges usually produces words you regret later. Stepping out briefly is not quitting or running away; it is choosing regulation over wreckage. A complete exit-and-return routine has three parts: use a planned exit line or signal ('I need five minutes to cool off, then I'll come back'), actually regulate while away, and return as promised to finish the conversation calmly.",
    guided: {
      prompt:
        "During a heated theater-crew argument about lighting cues, Jasmine feels her heart hammering and wants to yell back at Marco. She wants to pause without leaving Marco hanging. Which line runs the first half of an exit-and-return routine?",
      choices: [
        "Slam her clipboard onto the sound table and storm out of the auditorium without saying where she is going",
        "Keep arguing louder until the stage manager sends both students into the hallway",
        "Say steadily, 'I'm getting too heated to think straight—I'm stepping into the hall for five minutes, and I'll come right back to solve this'",
      ],
      correct: 2,
      hint: "Look for a calm line that signals the pause AND sets a clear expectation that Jasmine will return.",
    },
    practice: {
      prompt:
        "Noah uses his agreed hand signal to step out of a tense group-project debate, walks to the water fountain, slows his exhales, and checks that his jaw feels relaxed. What completes the return phase of this skill?",
      choices: [
        "Walk back to his table and say, 'Thanks for pausing—I'm steadier now; let's look at the timeline together'",
        "Sit silently at the opposite end of the room for the rest of the period glaring at the floor",
        "Return to the table and immediately bring up every mistake his partner made last month",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each moment in a heated disagreement with the exit-and-return move it calls for.",
      pairs: [
        ["Voice rises and you notice sharp insults forming in your head", "Use your planned exit line or AAC tile before speaking them"],
        ["You are in the hallway or quiet space during your brief pause", "Run a calming tool instead of replaying angry comebacks"],
        ["Your shoulders drop and you can hear the other person's point again", "Rejoin the conversation at the time you promised"],
        ["Back at the table, tension still lingers slightly", "Open with a calm re-entry line focused on solving the next step"],
      ],
    },
    check: {
      prompt:
        "Why does telling the other person WHEN you will return—such as 'give me five minutes' or 'let's talk after lunch'—make stepping out work much better than silently disappearing?",
      choices: [
        "It guarantees the other person will agree with every demand you make upon returning",
        "It reassures them you are cooling down rather than stonewalling or abandoning the conversation",
        "It lets you avoid ever having to solve the disagreement at all",
      ],
      correct: 1,
    },
    reteach:
      "Think of exit-and-return as pressing Pause instead of pulling the plug. When you pull the plug—slamming doors, storming off, or ghosting—the problem stays hot and trust shrinks. When you press Pause, you say or signal three quick facts: (1) I need a brief cool-down, (2) here is when I will come back, and (3) while I am out, I actually reset my nervous system instead of rehearsing a sharper comeback. Coming back steady proves your word is solid.",
    transfer: {
      setting: "at a family dinner disagreement",
      prompt:
        "At home, Elena and her older brother start clashing loudly over who left the kitchen messy before her soccer ride. Elena feels close to snapping. Which move applies exit-and-return respectfully?",
      choices: [
        "Throw the dish towel onto the counter and lock herself in her bedroom without a word all evening",
        "Raise her voice even louder so she gets the final word before her brother leaves",
        "Say, 'I'm getting frustrated and don't want to shout—I'm going to my room for ten minutes, then I'll come out to split the dishes'",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "During a tense seventh-grade debate prep, Devon taps his planned 'Pause / Back in 5' card, steps into the corridor to steady his breath, and walks back in. Which full sequence demonstrates mastery of exit-and-return?",
      choices: [
        "Using his planned exit cue cleanly, regulating during the break, and returning on schedule with a calm opener to rejoin planning",
        "Using the pause card to escape the debate team permanently and skipping the next three meetings",
        "Staying seated while furious and letting sarcasm leak into every sentence of the planning session",
      ],
      correct: 0,
      rubric: {
        what: "stepping out of a heated moment with a planned cue and returning regulated",
        notYet: "Stays in the heated moment while escalating or walks away without signaling or returning.",
        partly: "Uses an exit line to step away, but returns still escalating or forgets to re-engage as agreed.",
        yes: "Uses a chosen exit line, card, sign, or AAC cue, regulates during the pause, and returns calmly to continue constructively.",
      },
    },
  },

  "aivo.sel.7.feeling-shaped-decision": {
    materials: "decision-trace graphic organizer (feeling -> impulse -> choice -> alternate path) and reflection cards",
    teach:
      "Feelings are never right or wrong—they are rapid signals carrying useful information. At the same time, strong emotions like embarrassment, pride, frustration, or excitement often steer our decisions quietly behind the scenes. Tracing a recent choice backward helps you see that steering wheel clearly: name the feeling present in the moment, trace how it tilted what you picked, and map what a calmer, feeling-aware version of that same decision might have looked like. Seeing the pattern builds choice without judging the feeling.",
    guided: {
      prompt:
        "After getting teased lightly for missing a layup in seventh-grade gym, Malik felt embarrassed and immediately declined an invitation to play pickup basketball after school—even though he loves playing. Which trace accurately shows how his feeling shaped his decision?",
      choices: [
        "Malik was wrong to feel embarrassed and should have pretended he never noticed the missed shot",
        "Embarrassment steered him to protect himself by saying no, whereas without that sting he probably would have joined the game",
        "Basketball after school is objectively unsafe whenever a player misses one shot in gym",
      ],
      correct: 1,
      hint: "Remember: honor the feeling as real without calling it wrong, then connect it directly to why Malik turned down the game.",
    },
    practice: {
      prompt:
        "Feeling left out when her friends talked about a weekend movie without her, Priya snapped 'That movie looks boring anyway' and walked away before they could ask if she wanted to come Saturday. How might the decision have gone if she had noticed the hurt feeling first?",
      choices: [
        "She would have stopped having any feelings about movies or friendships completely",
        "She would have yelled even louder so everyone in the lunchroom heard her opinion",
        "She might have stayed in the conversation or asked calmly if there was room for one more ticket Saturday",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each feeling behind a middle-school choice with the decision it steered and an alternative path.",
      pairs: [
        ["Embarrassment after misreading a word aloud in class", "Refused to volunteer for two weeks; calmer path: ask to preview the paragraph ahead"],
        ["Excitement about a trending sneaker drop", "Spent whole birthday savings immediately; calmer path: wait 48 hours and check budget"],
        ["Frustration after a partner missed a deadline", "Rewrote the partner's slides without telling them; calmer path: message to check in first"],
        ["Worry about sounding silly in math", "Skipped asking a clarifying question; calmer path: send the teacher a quick note after class"],
      ],
    },
    check: {
      prompt:
        "In advisory, Jordan reflects that feeling anxious about a solo music audition made him claim he was 'too busy' to sign up. Why is tracing this decision valuable even though anxiety itself is a completely valid feeling?",
      choices: [
        "It helps Jordan recognize when anxiety is steering him away from something he actually cares about",
        "It proves that feeling anxious means a student should never sign up for auditions",
        "It teaches Jordan to grade his own feelings as incorrect whenever they feel uncomfortable",
      ],
      correct: 0,
    },
    reteach:
      "Imagine watching game film of one recent decision with two commentary tracks. Track 1 asks: 'What feeling was sitting in the driver's seat right then—frustration, pride, worry, excitement, or hurt?' Remember, the feeling itself makes sense; we never grade feelings as bad. Track 2 asks: 'If that feeling sat in the passenger seat instead of grabbing the wheel, what other move might I have tried?' Running this two-track replay after calm returns makes future choices much clearer.",
    transfer: {
      setting: "at a neighborhood youth soccer tryout",
      prompt:
        "At club soccer tryouts, Samir felt intimidated by taller players and played far back near the sideline instead of calling for passes. Later he reflected on how intimidation steered his positioning. Which alternate path shows strong self-awareness?",
      choices: [
        "Deciding he must quit soccer forever because feeling intimidated proves he does not belong",
        "Noticing that intimidation pulled him out of his normal position, and planning to call for two clear passes at the next scrimmage",
        "Blaming the taller players for making him feel nervous during warm-ups",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which reflection best demonstrates tracing how a feeling shaped a decision and exploring how the decision might have gone without that feeling steering?",
      choices: [
        "Saying 'I felt jealous during robotics lab, which is a bad feeling I should never have in class again'",
        "Saying 'I stepped away from the robotics project because the whole build felt pointless to me anyway'",
        "Explaining 'Feeling overlooked made me go quiet; without that sting, I would have pitched my design idea'",
      ],
      correct: 2,
      rubric: {
        what: "explaining how a feeling influenced a decision and imagining an alternate path",
        notYet: "Describes an outcome without identifying the feeling behind it or treats the feeling itself as a personal flaw.",
        partly: "Names the feeling behind a decision, or imagines another option, without clearly linking the two.",
        yes: "Honors the feeling without self-judgment, traces how it shaped a real choice, and describes a realistic alternative path.",
      },
    },
  },

  "aivo.sel.7.include-communication-styles": {
    materials: "communication-access planning cards (speech, writing, AAC, signing, visual turn cues) and group charter sheet",
    teach:
      "In any middle-school classroom, classmates share ideas through different channels: spoken speech, typing or writing, AAC speech-generating devices, sign language, gestures, or brief written notes. Every channel carries equally thoughtful ideas—yet fast-talking group discussions can accidentally shut out anyone who types, signs, uses AAC, or needs three extra seconds to formulate a reply. Inclusive teams build simple group habits ahead of time—like pausing between speakers, sharing an agenda in text, and keeping a shared chat or whiteboard open—so every voice lands at full weight.",
    guided: {
      prompt:
        "A four-person seventh-grade science group includes two fast speakers, one classmate who contributes via an AAC tablet, and one classmate who prefers jotting ideas before speaking. What group setup includes every communication style fairly?",
      choices: [
        "Preview questions in writing, leave a five-second pause after each speaker, and accept live AAC, typed, or spoken turns equally",
        "Let the two fastest talkers decide the lab plan aloud while the other two members copy the final poster neatly",
        "Ask the AAC user to sit quietly until the final two minutes of class so the group covers more slides",
      ],
      correct: 0,
      hint: "Look for the plan that adjusts group pacing and channels so all four members contribute real ideas, not just cleanup work.",
    },
    practice: {
      prompt:
        "During a history seminar, Mateo signs with an ASL interpreter while his tablemates brainstorm causes of an event. Sometimes two peers talk at the exact same moment, making interpretation nearly impossible. Which adjustment supports Mateo best?",
      choices: [
        "Tell Mateo to read the textbook chapter alone in the library while the rest of the group talks",
        "Use one-speaker-at-a-time cues and face the group so the interpreter and Mateo can follow every turn smoothly",
        "Talk twice as loudly so the interpreter can hear over two overlapping conversations",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each classmate's communication style with a concrete group habit that includes them fully.",
      pairs: [
        ["Classmate using a speech-generating AAC device", "Build in natural pauses and avoid finishing sentences for them unless asked"],
        ["Classmate who communicates in sign language with an interpreter", "Speak one at a time, maintain clear sightlines, and address the classmate directly"],
        ["Classmate who thinks and expresses ideas strongest in writing", "Keep a shared digital doc or table sticky-note board open during discussion"],
        ["Classmate who speaks aloud but needs brief processing time", "Share discussion prompts two minutes early before calling for responses"],
      ],
    },
    check: {
      prompt:
        "While Sophia composes a sentence on her AAC device during a book club discussion, a teammate jumps in and guesses the ending of her thought aloud. Why is pausing respectfully better than guessing for her?",
      choices: [
        "AAC devices automatically lock if another student speaks nearby",
        "Guessing makes the book club finish ten minutes earlier than scheduled",
        "Waiting honors Sophia's exact words and autonomy instead of substituting someone else's idea",
      ],
      correct: 2,
    },
    reteach:
      "Inclusion is a design choice, not an afterthought. Before your group dives into brainstorming, run a 30-second Access Check: (1) Are we speaking one at a time with breathing room for AAC, signing, and thinking? (2) Do we have a text or visual lane—a shared doc, mini whiteboard, or sticky notes—alongside spoken talk? (3) Are we looking at and addressing every teammate directly rather than talking past them? When the setup fits everyone, the group gets smarter ideas.",
    transfer: {
      setting: "at a student-council planning huddle",
      prompt:
        "At a middle-school student council huddle planning spirit week, members include spoken talkers, a member who types into a shared tablet doc, and a member who uses sign. Which facilitation move makes the huddle truly inclusive?",
      choices: [
        "Project the shared doc on screen, pass a visible turn-taking signal so only one person shares at once, and read typed ideas into the mix",
        "Collect only shouted-out ideas from the front row so the huddle wraps up five minutes early",
        "Assign the typing member solely to staple flyers while spoken members choose all five themes",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which team charter best demonstrates understanding multiple communication styles and planning concrete group inclusion for each?",
      choices: [
        "A rule saying everyone must speak aloud for sixty seconds straight without notes or devices",
        "A team agreement combining one-at-a-time turns, five-second wait space for AAC or processing, clear sightlines for signing, and a shared written board",
        "A plan allowing spoken members to make choices first and email the summary to quiet members afterward",
      ],
      correct: 1,
      rubric: {
        what: "recognizing diverse communication styles and designing concrete inclusive group practices",
        notYet: "Assumes spoken talk is the only valid group lane or leaves non-speaking teammates sidelined.",
        partly: "Names different communication styles, or includes one accommodation without addressing group pacing and shared access.",
        yes: "Accurately describes how peers communicate across speech, writing, AAC, and signing and specifies respectful, practical ways to include each.",
      },
    },
  },

  "aivo.sel.7.keep-distant-friendship": {
    materials: "friendship-maintenance calendar, low-pressure check-in prompts, and shared-activity menu",
    teach:
      "In middle school, friendships get stretched when someone changes schools, switches sports teams, moves neighborhoods, or lands in different lunch periods. Friendships rarely fade because people stopped caring—they fade because daily hallway bumps vanish and nobody plans a new rhythm. Keeping a friendship strong across distance takes small, dependable contact: picking a realistic routine (like a Sunday photo swap, Tuesday gaming match, or monthly library hangout), keeping check-ins low-pressure, and adapting when schedules shift.",
    guided: {
      prompt:
        "After sixth grade, Tessa transfers to a magnet school across town while her close friend Zoe stays at their old school. Both feel sad about missing daily bus rides, and two weeks pass with zero messages. What plan keeps the friendship steady?",
      choices: [
        "Decide the friendship is automatically over because they no longer share a homeroom",
        "Send fifteen angry texts asking why Zoe did not message first every single afternoon",
        "Suggest a simple weekly routine—like swapping funny sketches every Sunday and meeting at the park once a month",
      ],
      correct: 2,
      hint: "Look for a realistic, repeatable rhythm that works around two different school schedules without guilt.",
    },
    practice: {
      prompt:
        "Leo moved off the travel basketball roster onto the school track team, so he no longer sees his friend Marcus four evenings a week. Which check-in keeps their connection alive realistically?",
      choices: [
        "Text Marcus a quick question after Friday games and plan one Saturday lunch together every few weeks",
        "Wait silently for six months to test whether Marcus remembers his birthday",
        "Quit the track team immediately so he can sit in the basketball bleachers every afternoon",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Sort each habit into whether it sustains a long-distance friendship or lets it drift.",
      pairs: [
        ["Scheduling a 15-minute Sunday voice or video catch-up on both calendars", "Sustains the friendship"],
        ["Sharing small updates—a song, meme, or pet photo—without expecting instant replies", "Sustains the friendship"],
        ["Keeping score of who texted last and refusing to reach out first", "Lets the friendship drift"],
        ["Assuming silence during exam week means your friend is mad at you", "Lets the friendship drift"],
      ],
    },
    check: {
      prompt:
        "When Amir texts his old teammate Devon, Devon replies two days later saying soccer and math kept him swamped. What is the healthiest read of Devon's reply?",
      choices: [
        "Devon is secretly trying to end the friendship and should be blocked right away",
        "Busy weeks happen across different schedules; suggesting a set weekend catch-up works better than guessing motives",
        "Amir should stop messaging anyone who cannot reply inside ten minutes",
      ],
      correct: 1,
    },
    reteach:
      "When you share a school hallway, proximity does the work of staying in touch for free. Once distance shows up, intention replaces proximity. Build a simple three-part bridge: (1) Pick one realistic cadence—weekly text check-in, biweekly game night, or monthly hangout; (2) Mix tiny low-effort touches (sharing a book quote, meme, or doodle) with occasional real-time talks; (3) Give grace when replies take a day or two. Steady small sparks beat rare grand promises.",
    transfer: {
      setting: "after moving to a new neighborhood",
      prompt:
        "Over the summer, Nadia moves forty minutes away from her longtime coding-club friend Priya. Both have packed seventh-grade schedules starting in September. Which maintenance plan is most sustainable?",
      choices: [
        "Promise to video-call for two hours every school night despite homework and sleep needs",
        "Stop reaching out until winter break so nobody feels bothered during fall",
        "Collaborate on one shared weekend coding project online and trade short Thursday voice notes or texts",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which friendship plan shows mastery of maintaining a peer connection across a major change like switching schools or teams?",
      choices: [
        "Setting a mutual, realistic contact routine—such as a weekly check-in plus a monthly activity—and flexing calmly around busy weeks",
        "Relying entirely on luck to bump into the friend randomly at the mall someday",
        "Insisting the friend drop their new school clubs so everything feels exactly like sixth grade",
      ],
      correct: 0,
      rubric: {
        what: "planning realistic, regular contact to sustain a friendship across a change",
        notYet: "Leaves contact entirely to chance or insists on unrealistic all-or-nothing expectations.",
        partly: "Reaches out once after a move or change without establishing a repeatable routine.",
        yes: "Designs a realistic, low-pressure schedule of regular contact and adapts smoothly when schedules shift.",
      },
    },
  },

  "aivo.sel.7.loyalty-versus-rules": {
    materials: "ethical dilemma cards, values-vs-harm weighing chart, and reasoning stems",
    teach:
      "One of the toughest seventh-grade dilemmas happens when loyalty to a friend collides with a school rule, fairness, or someone else's safety. Real loyalty does not mean helping a friend do harm or lying yourself into serious trouble—sometimes caring about a friend means refusing to cover for cheating or speaking up when a leaked secret could hurt someone. To decide clearly, weigh four questions: Who could get hurt? What rule or trust is broken? Can I talk directly to my friend first? And can I stand behind my reasoning tomorrow?",
    guided: {
      prompt:
        "Before a major seventh-grade science test, Owen discovers his close friend Eli snapped a photo of the teacher's answer key on the desk and offers to share it. Owen values loyalty AND fairness. Which decision balances honest reasoning with real friendship?",
      choices: [
        "Copy the answers too so Eli will not feel lonely if both of them get caught",
        "Refuse the photo, tell Eli privately it could get them both suspended, and urge him to delete it before the test",
        "Forward the answer-key photo to the entire seventh-grade chat so everyone has the same advantage",
      ],
      correct: 1,
      hint: "Real loyalty protects a friend from bigger fallout without joining a dishonest or harmful choice.",
    },
    practice: {
      prompt:
        "During lunch, Mia learns that her friend group is about to repost an embarrassing private screenshot of a classmate who trusted one of them with a secret. Mia worries speaking up might make her friends annoyed. Which action defends ethical reasoning over blind group loyalty?",
      choices: [
        "Tap like on the post quietly so nobody in her friend group accuses Mia of breaking loyalty",
        "Stay out of it completely because the targeted classmate sits outside Mia's regular lunch circle",
        "Urge her friends not to share a private screenshot and alert a counselor if the post still spreads",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Sort each loyalty-versus-rules dilemma by the key principle that guides a responsible decision.",
      pairs: [
        ["A friend asks you to lie to the coach about why they skipped practice", "Honesty—do not trade your own integrity to cover a choice"],
        ["A friend shares a rumor that someone is being threatened online", "Safety first—involve a trusted adult immediately"],
        ["A friend wants your lab answers because they forgot to study", "Support without cheating—offer to review concepts instead"],
        ["A friend accidentally broke a minor classroom ruler and is scared to admit it", "Encourage direct accountability—walk with them to tell the teacher"],
      ],
    },
    check: {
      prompt:
        "Why is checking 'Who gets harmed if I stay silent or go along?' a stronger test than 'Will my friend be mad at me for five minutes?'",
      choices: [
        "Short-term annoyance fades quickly, whereas real harm, broken trust, or serious consequences last much longer",
        "Friends never feel annoyed when you disagree with them in middle school",
        "School rules only apply inside classrooms and never matter in friendships",
      ],
      correct: 0,
    },
    reteach:
      "When loyalty and rules collide, pause and separate false loyalty from real loyalty. False loyalty says 'Cover for me no matter who gets hurt.' Real loyalty says 'I care about you enough to be honest with you—and I won't help hurt someone else.' Run a three-step check: (1) Is anyone's safety or dignity at risk? If yes, safety wins every time. (2) Can I talk straight to my friend first and urge them to fix it? (3) Can I explain my call clearly without hiding? If you can defend your reasoning out loud, you are on solid ground.",
    transfer: {
      setting: "at a neighborhood robotics scrimmage",
      prompt:
        "At a weekend robotics scrimmage, Jamal sees his close teammate quietly swap in an oversize motor that breaks tournament rules right before inspection. Which move applies responsible loyalty-versus-rules reasoning?",
      choices: [
        "Ignore the motor swap because winning a weekend trophy matters more than inspection rules",
        "Pull his teammate aside right away, point out it could disqualify the whole team, and insist they put the legal motor back",
        "Wait until after the match and then accuse his teammate loudly in front of rival schools",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Sasha finds out a close friend took another student's earbuds from a locker as a 'prank' and plans to keep them overnight. Which decision and justification show full mastery of navigating loyalty versus rules?",
      choices: [
        "Staying silent because turning in a close friend breaks loyalty more than losing a pair of earbuds does",
        "Hiding another classmate's charger overnight too so the hallway prank feels spread evenly across friends",
        "Urging her friend to return the earbuds—and telling a trusted adult if not—since preventing theft comes first",
      ],
      correct: 2,
      rubric: {
        what: "weighing loyalty against rules or fairness and defending a principled decision",
        notYet: "Chooses purely to avoid peer disapproval without examining harm, fairness, or consequences.",
        partly: "Identifies a fair action, but struggles to articulate the ethical reasoning behind the choice.",
        yes: "Evaluates harm, safety, and fairness in a loyalty-versus-rules clash and defends the decision with clear, principled reasoning.",
      },
    },
  },

  "aivo.sel.7.mediate-peer-dispute": {
    materials: "four-step peer-mediation checklist (Each Speaks, Restate, Options, Agree) and neutral cue cards",
    teach:
      "When two classmates are locked in a dispute, jumping in to pick a winner usually makes both sides angrier. A trained peer mediator stays neutral and guides the conversation through four steady steps: (1) Each side speaks without interruption about what happened and what they need; (2) Restate—summarize each person's main point accurately so both know they were heard; (3) Generate options—brainstorm two or three workable fixes together; (4) Agree—pick one specific plan both people accept and confirm who does what next.",
    guided: {
      prompt:
        "In art studio, Leo and Hannah are arguing over the only heavy-duty linoleum cutter. As a neutral peer mediator, Sofia has already let Leo explain his side without interruption. What is Sofia's correct next step in the four-step mediation sequence?",
      choices: [
        "Invite Hannah to share her side uninterrupted, then restate both viewpoints neutrally before brainstorming fixes",
        "Decide immediately that Leo deserves the cutter because he sat at the front table first",
        "Skip Hannah's turn and write down three rules Sofia wants both students to obey",
      ],
      correct: 0,
      hint: "Remember step 1 and step 2: BOTH sides speak uninterrupted, and the mediator restates each side neutrally.",
    },
    practice: {
      prompt:
        "Ben is mediating a dispute between Priya and Devon over how to split slides for a social studies deck. Both have spoken and Ben restated their needs: Priya wants clear deadlines and Devon wants a topic he enjoys researching. What belongs in Step 3 (Generate options)?",
      choices: [
        "Remind Devon that Priya is clearly more organized so he should follow her schedule silently",
        "Ask both partners to list two or three ways to divide topics AND set shared check-in dates",
        "End the mediation right away because restating their feelings already solved everything",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each mediator line to the exact step of the four-step peer-mediation process.",
      pairs: [
        ["'Kai goes first for two minutes while Maya listens; then Maya gets the same uninterrupted turn.'", "Step 1: Each side speaks"],
        ["'So Kai wants warning before edits to the doc, and Maya wants the draft done before Thursday.'", "Step 2: Restate neutrally"],
        ["'What are three ways you could handle edits and deadlines that work for both of you?'", "Step 3: Generate options"],
        ["'You both picked using Suggesting Mode and syncing Wednesday at lunch—are you both in?'", "Step 4: Agree on a plan"],
      ],
    },
    check: {
      prompt:
        "During mediation, a peer mediator accidentally says, 'Honestly, Eli, you started this by taking the ball.' Why does that comment break the mediator role?",
      choices: [
        "Mediators are only allowed to speak to one person in the room",
        "Mediators must always blame both classmates equally for every problem",
        "Taking a side destroys neutrality so the blamed student stops trusting the process",
      ],
      correct: 2,
    },
    reteach:
      "Think of a peer mediator as a referee for the conversation, not a judge handing out sentences. Keep the four steps on one sticky note: Hear Both -> Mirror Both -> Brainstorm -> Lock In. During Hear Both, guard uninterrupted turns (spoken, written, signed, or AAC). During Mirror Both, use neutral language with zero blame. During Brainstorm, invite ideas from the two classmates rather than imposing yours. During Lock In, confirm a concrete agreement both sides actually accept. Note: if a dispute involves bullying, threats, or physical harm, hand it straight to a trusted adult rather than mediating it yourself.",
    transfer: {
      setting: "at the robotics practice table",
      prompt:
        "Two younger club members clash over who gets to drive the practice robot first during a 30-minute session. As an older student mediator, Amir runs the four steps cleanly. Which closing question completes Step 4 (Agree)?",
      choices: [
        "'We came up with alternating ten-minute turns with a timer or splitting coding and driving today—which option do you both agree to try?'",
        "'Since you two can't stop talking, I'll just drive the robot myself for the whole half hour.'",
        "'Who do the other kids at this table think was more annoying five minutes ago?'",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which sequence accurately demonstrates all four peer-mediation steps without taking a side?",
      choices: [
        "Hear the louder student's complaint, tell the quieter student to apologize, and walk away",
        "Let each classmate speak uninterrupted, restate both sides neutrally, brainstorm multiple fixes together, and confirm a mutual agreement",
        "Ask both classmates to write a five-paragraph essay on kindness before letting either person speak",
      ],
      correct: 1,
      rubric: {
        what: "guiding two peers neutrally through speaking, restating, option-building, and mutual agreement",
        notYet: "Takes a side, assigns blame, or skips directly to imposing a solution without hearing both viewpoints.",
        partly: "Maintains neutrality and hears both sides, but omits restating or leaves the agreement vague.",
        yes: "Runs all four steps neutrally—uninterrupted turns, fair restatement, shared options, and clear mutual agreement—while escalating unsafe conflicts to an adult.",
      },
    },
  },

  "aivo.sel.7.pick-the-channel": {
    materials: "communication-channel matrix (text, voice call, face-to-face, written note) and opener planning cards",
    teach:
      "Every message carries an emotional weight, and matching that weight to the right communication channel prevents unnecessary blowups. Quick logistics like 'Meet by door B at 3:15' belong in text. Hard conversations—such as repairing a misunderstanding, giving honest feedback to a friend, or clearing up hurt feelings—deserve face-to-face talk or a voice/video call where tone, pacing, and expressions come through (with written notes or AAC honored whenever live speech is not accessible). Walking in with one planned opening line keeps the talk steady from the very first sentence.",
    guided: {
      prompt:
        "Maya felt stung when her close friend Nadia left her out of a weekend library study group and posted photos afterward. Maya wants to talk honestly without starting a text war. Which channel and planned opener fit best?",
      choices: [
        "Post a vague sad quote on her public story hoping Nadia notices the hint and texts her first",
        "Fire off twenty rapid-fire text messages at 11:00 p.m. while Nadia is trying to get to sleep",
        "Meet face-to-face after lunch and open with, 'I missed study group Saturday—can we talk about it?'",
      ],
      correct: 2,
      hint: "Match a sensitive friendship conversation to a live, private channel and pair it with a calm, direct first sentence.",
    },
    practice: {
      prompt:
        "Diego needs to tell his science teacher that he is struggling to keep up with lab partner pace and needs a check-in. Which channel-and-opener combo fits this conversation well?",
      choices: [
        "Ask after class for a two-minute in-person chat opening with, 'Can we look at our lab table pacing?'",
        "Type 'lab is impossible rn' inside the online assignment comment box with no other explanation",
        "Call out his frustration loudly across the classroom while twenty-five classmates are zipping backpacks",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each middle-school message with the channel that fits its emotional weight best.",
      pairs: [
        ["Confirming whether soccer practice moved to the turf field", "Quick text or group announcement"],
        ["Clearing up a friendship misunderstanding where feelings got hurt", "Private face-to-face talk or voice call"],
        ["Preparing a hard request when spoken words feel hard to organize live", "Thoughtful written note or AAC message paired with a live check-in"],
        ["Dropping a quick reminder to bring poster glue tomorrow", "Short direct text message"],
      ],
    },
    check: {
      prompt:
        "Why is preparing a planned opening line before a hard face-to-face talk so helpful?",
      choices: [
        "It lets you read a three-page speech so the other person never gets to answer",
        "It prevents nervous rambling or accidental blame in the first ten seconds when tone gets set",
        "It guarantees the other person will agree with you before you finish talking",
      ],
      correct: 1,
    },
    reteach:
      "Before sending a tough message, run the Channel Check: 'Is this quick logistics or real feelings?' Logistics go on text; feelings and repairs go to face-to-face, voice, video, or a pre-planned AAC/written conversation in private. Next, draft ONE calm opening sentence using 'I' language and a clear topic: 'Hey, do you have five minutes? I wanted to clear up what happened in rehearsal so it doesn't stay awkward.' A calm opener lowers defenses on both sides.",
    transfer: {
      setting: "after a youth-orchestra seating change",
      prompt:
        "After orchestra chair placements change, Chloe feels awkward around her stand partner Liam, who moved up to first chair and thinks Chloe is angry with him. Which channel and opener clear the air cleanly?",
      choices: [
        "Ignore Liam throughout tuning and text another violinist afterward asking if Liam has gotten cocky",
        "Drop a sarcastic comment under Liam's orchestra photo online so other players notice the tension",
        "Talk privately before tuning: 'Congrats on first chair—I was disappointed for myself, not mad at you'",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Eli wants to tell a close friend that a recurring joke about Eli's stutter has started bothering him. Which plan demonstrates full mastery of picking the right channel and opening line?",
      choices: [
        "Meet privately in person or via AAC and say, 'You're a good friend—those speech jokes bug me, please stop'",
        "Call the friend out inside a fifteen-person group chat with angry emojis so everyone chooses a side",
        "Keep laughing politely in person and then mute the friend's texts for a full month without saying why",
      ],
      correct: 0,
      rubric: {
        what: "matching a tough conversation to an appropriate channel and planning a calm opening line",
        notYet: "Uses a public or text-only channel for an emotionally heavy clash or opens with accusations.",
        partly: "Chooses an appropriate private channel, or drafts a calm opener, without pairing both effectively.",
        yes: "Selects face-to-face, voice, or accessible private communication over flat text for a hard talk and opens with a clear, non-blaming planned line.",
      },
    },
  },

  "aivo.sel.7.rank-top-stressors": {
    materials: "two-week stressor log, ranking strip (high to low impact), and Control Circle chart (can change vs. cannot change)",
    teach:
      "When life feels stressful in seventh grade, everything can merge into one heavy cloud called 'school is too much.' Keeping a simple two-week stress log turns that fog into concrete patterns you can actually rank by weight. Once your top stressors are ranked, sort each one into two honest columns: stressors you CAN change or influence (like starting study prep earlier, muting late-night alerts, or asking for extended directions) versus stressors you CANNOT directly control (like weather, another student's mood, or a district schedule). Spending your energy on the changeable column brings real relief.",
    guided: {
      prompt:
        "After logging stress for two weeks, Hannah lists her top four stressors: (1) staying up past 11:00 p.m. scrolling, (2) loud hallway crowds between periods, (3) unexpected fire drills, and (4) rushing math homework on the morning bus. Which items belong in her 'Can Change or Influence' column?",
      choices: [
        "Controlling when district fire drills happen and removing every other student from the hallway",
        "Setting a phone-charging cutoff before bed, doing math the evening before, and wearing earplugs or taking a calmer corridor route",
        "None of them, because middle-school stress is completely outside a student's hands",
      ],
      correct: 1,
      hint: "Look for daily habits or practical adjustments Hannah herself can actually modify—not building-wide rules.",
    },
    practice: {
      prompt:
        "Samir reviews his two-week log and notices 'math quiz days' appeared five times at high intensity, while 'forgetting my gym socks' appeared once at low intensity. How should Samir rank and use this log?",
      choices: [
        "Spend his whole weekend designing a color-coded gym-sock chart while ignoring math quiz habits",
        "Recycle the two-week stress log right away because seeing high numbers on math days feels heavy",
        "Rank math quizzes at the top and list changeable moves like Wednesday help lab or earlier review",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Sort each seventh-grade stressor into whether a student can directly change it, partially influence it, or cannot control it.",
      pairs: [
        ["Leaving phone notifications on overnight right next to the pillow", "Directly changeable"],
        ["Feeling rushed because homework starts at 9:30 p.m.", "Directly changeable"],
        ["A teacher scheduling a unit test on the same Friday as band concert", "Outside your control—plan around it"],
        ["Rain canceling an outdoor track meet at the last minute", "Outside your control—adjust expectations"],
      ],
    },
    check: {
      prompt:
        "Why does marking which top stressors you CANNOT control still help lower your overall stress load?",
      choices: [
        "It saves energy from fighting fixed events and shifts effort toward planning or coping around them",
        "It gives you permission to opt out of every classroom expectation connected to that outside stressor",
        "It cancels the unchangeable school schedule or weather event so it stops showing up next month",
      ],
      correct: 0,
    },
    reteach:
      "Think of your two-week stress log like a mechanic's diagnostic report. Step 1: count frequency and weight—which three items drained you most often over fourteen days? Put those at the top of your ranked list. Step 2: draw two boxes—'My Lever' (things my own routine, boundaries, or help-seeking can shift) and 'Not My Lever' (other people's moods, school calendars, weather). Put your action energy on 'My Lever' and your calming tools on 'Not My Lever.'",
    transfer: {
      setting: "planning for spring tournament season",
      prompt:
        "During two weeks of spring robotics and track overlap, Elena logs three top stressors: coach's changing meet dates, skipping afternoon snacks so she crashes by 5:00 p.m., and leaving lab notes unorganized. Which part is squarely inside Elena's control?",
      choices: [
        "Rewriting the county track association's regional meet calendar herself",
        "Packing a reliable afternoon snack and spending five minutes filing lab notes after each build",
        "Forcing rival robotics teams to practice fewer hours before Saturday",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which two-week summary best demonstrates ranking logged stressors by weight and accurately marking which ones are changeable?",
      choices: [
        "Writing 'everything at school' as rank #1 and marking every item as totally unchangeable until June",
        "Copying a seatmate's ranked stressor sheet from advisory without checking his own two-week tally",
        "Ranking late gaming (#1, changeable), math nerves (#2, partly changeable), and bus route (#3, use headphones)",
      ],
      correct: 2,
      rubric: {
        what: "ranking top stressors from a two-week log and distinguishing changeable from unchangeable factors",
        notYet: "Lists vague worries without ranking weight or treats every stressor as completely unchangeable.",
        partly: "Ranks stressors from a log, or marks control status accurately on only one item.",
        yes: "Uses two-week log evidence to rank top stressors by impact and accurately distinguishes which levers can be changed versus navigated.",
      },
    },
  },

  "aivo.sel.7.rewrite-fixed-statement": {
    materials: "fixed-vs-evidence sentence strips, recent-work evidence log, and growth-rewrite frame cards",
    teach:
      "When a seventh grader hits a hard unit, it is easy for the brain to stamp a permanent label on the whole subject: 'I'm just bad at math,' 'I can't write,' or 'I'm awful at speaking.' Those fixed statements sound like facts, yet they hide all the evidence of what you CAN do and blur the exact spot where you got stuck. Rewriting a fixed claim is NOT fake cheerleading ('I'm a genius!'); it means replacing a sweeping label with a specific, evidence-based statement: name what already works, pinpoint the narrow snag, and name one realistic next step.",
    guided: {
      prompt:
        "After missing four problems on a ratios quiz, Lucas mutters, 'I'm just terrible at math—my brain isn't wired for it.' Looking at his paper, he got all six table-ratio problems right and missed only multi-step percent-change word problems. Which rewrite turns his fixed claim into an accurate, evidence-based statement?",
      choices: [
        "'I handled table ratios fine on this quiz; multi-step percent-change word problems tripped me up, so I need practice setting up those equations.'",
        "'I'm actually the best math student in seventh grade and never need to check word problems again.'",
        "'Math is completely useless anyway, so quiz scores never mean anything.'",
      ],
      correct: 0,
      hint: "Look for a grounded statement backed by Lucas's actual quiz paper—neither defeatist nor fake praise.",
    },
    practice: {
      prompt:
        "After stumbling through two sentences during an English read-aloud, Priya writes in her journal, 'I'm hopeless at reading in front of people.' She actually read clearly whenever she got to preview unfamiliar vocabulary first. Which evidence-based rewrite fits best?",
      choices: [
        "'Everyone in my English section thinks I struggle to read even simple sentences aloud.'",
        "'Cold-reading unfamiliar terms trips me up; previewing tricky words first keeps my pace steady.'",
        "'Reading aloud in front of the class is effortless and I never feel a hint of nerves.'",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each sweeping fixed statement with its specific, evidence-based rewrite.",
      pairs: [
        ["'I'm terrible at science.'", "'I nailed our lab measurements, and I'm still learning how to write claim-evidence conclusions.'"],
        ["'I have zero artistic talent.'", "'My shading on flat shapes works well; perspective angles on buildings still need practice.'"],
        ["'I'm awful at coding.'", "'My loops ran cleanly today, and I need help debugging conditional branches.'"],
        ["'I can never remember history.'", "'Timeline flashcards helped me recall dates last week; reading dense chapters without notes did not.'"],
      ],
    },
    check: {
      prompt:
        "Why is an evidence-based rewrite ('I haven't mastered graphing slopes yet, though my equation solving is solid') more useful than empty hype ('I'm amazing at everything')?",
      choices: [
        "Empty praise takes too many extra lines to copy neatly inside an advisory notebook",
        "Middle-school teachers discourage students from ever feeling proud of solid quiz scores",
        "Evidence-based rewrites stay believable while pointing right at the narrow skill to build next",
      ],
      correct: 2,
    },
    reteach:
      "When you hear a fixed label ('always,' 'never,' 'just bad at'), run a quick three-question Evidence Audit: (1) What specific part actually tripped me up—not the entire subject? (2) What piece of real evidence shows something I already handle or improved on? (3) What single concrete move could test progress next week? Swap the giant label for a microscope sentence: '[Specific strength] is working; [specific sub-skill] is where I'm building next.'",
    transfer: {
      setting: "at spring track conditioning",
      prompt:
        "After finishing near the back in his first 800-meter practice run, Devon thinks, 'I'm just not an athlete.' His split times actually show a strong first lap followed by fading because he sprinted too fast at the start. Which evidence-based statement rewrites his fixed thought?",
      choices: [
        "'My starting speed is strong, and pacing the first 400 meters more evenly is the exact piece I need to practice next.'",
        "'I'm obviously going to break the school track record by Friday with zero training.'",
        "'Running laps proves I should quit every sport permanently.'",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Maya says, 'I'm just bad at essays' after receiving feedback that her introduction was engaging while her body paragraphs lacked quoted evidence. Which statement demonstrates rewriting a fixed ability claim into a specific, evidence-based one?",
      choices: [
        "'Five-paragraph essays are tedious and almost nobody enjoys revising body paragraphs anyway.'",
        "'My opening hook worked well; adding one direct quote per body paragraph is my next skill target.'",
        "'I should stop putting effort into English drafts because natural writers get them right on try one.'",
      ],
      correct: 1,
      rubric: {
        what: "rewriting a fixed ability claim into a specific, evidence-based statement",
        notYet: "Repeats a sweeping permanent label ('I'm bad at...') or replaces it with unrealistic hype.",
        partly: "Softens the fixed claim slightly, but leaves out concrete evidence of current strength or the exact target skill.",
        yes: "Replaces a fixed ability claim with a grounded, evidence-based statement naming both real competence and a narrow next practice target.",
      },
    },
  },

  "aivo.sel.7.short-vs-long-term": {
    materials: "Now-vs-Later consequence T-chart, realistic dilemma deck, and decision-justification strips",
    teach:
      "Middle-school dilemmas feel tricky because the short-term payoff and the long-term payoff often pull in opposite directions. Staying up two extra hours gaming feels great at 10:00 p.m., while dragging through a math exam tomorrow feels miserable. Splitting a choice onto a Now-versus-Later chart lays every tradeoff out in daylight: what happens in the next hour, and what happens next week or next semester? Weighing both columns lets you choose intentionally—and justify why one side should win.",
    guided: {
      prompt:
        "On Thursday night, Kai has a major science lab report due Friday morning, and his friends just launched a brand-new online tournament. He lays out Now versus Later: joining the tournament brings immediate fun tonight, while finishing the report protects his quarter grade and Friday afternoon freedom. Which choice and justification show balanced consequence thinking?",
      choices: [
        "Play four hours tonight since Friday morning feels far away and his friends are all online right now",
        "Delete the game completely because enjoying short-term fun on weeknights is always an irresponsible habit",
        "Finish the lab report first and join one round Friday, since protecting his grade outweighs one night",
      ],
      correct: 2,
      hint: "Look for a choice that weighs both tonight's enjoyment and tomorrow's real consequences instead of ignoring either side.",
    },
    practice: {
      prompt:
        "Zoe saved sixty dollars toward a sturdy skateboard she has wanted for months. At the mall, friends spot trendy hoodies on flash sale for fifty-five dollars. How does comparing short-term and long-term consequences help Zoe decide?",
      choices: [
        "It contrasts today's hoodie excitement with resetting her skateboard savings back to five dollars",
        "It requires Zoe to buy whichever store item carries the highest retail price on the sales rack",
        "It guarantees Zoe will never feel tempted by a weekend flash sale at the mall with friends again",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Sort each consequence of skipping band practice to hang out at the park into Short-Term (Now) or Long-Term (Later).",
      pairs: [
        ["Getting an extra relaxing hour outside with friends today", "Short-term payoff"],
        ["Avoiding carrying a heavy tuba case home this afternoon", "Short-term payoff"],
        ["Falling behind on the concert song and feeling stressed at next week's rehearsal", "Long-term cost"],
        ["Losing trust with the band director and stand partner before concert night", "Long-term cost"],
      ],
    },
    check: {
      prompt:
        "Sometimes a short-term cost (like feeling awkward for two minutes while asking a teacher for help) produces a strong long-term gain. Which example illustrates accepting a small short-term discomfort for a larger long-term payoff?",
      choices: [
        "Skipping questions on a confusing unit all month so you never have to raise a hand in class",
        "Asking for help Tuesday—despite brief awkwardness—so the whole unit clicks before Friday's test",
        "Copying a tablemate's completed lab chart during homeroom to save ten minutes before first period",
      ],
      correct: 1,
    },
    reteach:
      "When a tempting choice pops up, grab a mental magnifying glass and zoom to two dates: Tonight (Next Hour) and Next Week (or Next Month). List one real upside and one real cost in EACH column—be honest about why the tempting choice looks appealing right now! Then ask: 'Will my next-week self thank me or groan at me for this?' Choosing with both timelines visible turns impulse into real leadership over your own life.",
    transfer: {
      setting: "managing an after-school babysitting offer",
      prompt:
        "A neighbor offers Jamal twenty-five dollars to babysit on a night when he already promised to help his robotics team prepare for Saturday's qualifier. Which decision shows careful short-term versus long-term weighing?",
      choices: [
        "Skip the qualifier prep without texting anyone so he pockets twenty-five dollars tonight",
        "Tell the neighbor he is quitting babysitting permanently for the entire seventh-grade year",
        "Pass on tonight for robotics—offering Friday instead—because team trust matters more long-term",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A seventh grader is deciding whether to cut corners on a group research presentation tonight or spend forty extra minutes verifying sources. Which explanation demonstrates full mastery of short-term versus long-term analysis?",
      choices: [
        "Weighing forty saved minutes tonight against grade and teammate trust, then choosing to verify sources",
        "Repeating 'Long-term always wins' on paper without listing a single specific outcome in either column",
        "Deciding purely from how sleepy she feels at 8:30 p.m. without checking Friday's presentation impact",
      ],
      correct: 0,
      rubric: {
        what: "laying out short-term and long-term consequences of a dilemma and justifying the final choice",
        notYet: "Considers only the immediate impulse or states a choice without naming concrete short- and long-term outcomes.",
        partly: "Lists consequences in one timeframe clearly, or names both timeframes without justifying why the chosen side wins.",
        yes: "Accurately lays out realistic short-term and long-term consequences for a dilemma and clearly justifies the final decision.",
      },
    },
  },

  "aivo.sel.7.steelman-restate": {
    materials: "two-column viewpoint cards, steelman check stems, and classroom debate topics",
    teach:
      "When you disagree with someone in middle school—about school phone rules, team strategy, or a book character—it is tempting to shrink their argument into a silly caricature ('You just hate fun!'). That is a strawman, and it shuts down real listening. Steelmanning does the opposite: you restate the other person's viewpoint so fairly, clearly, and accurately that THEY would nod and say, 'Yes, that's actually what I meant.' Restating fairly does NOT mean you changed your own opinion; it proves you understood theirs before replying.",
    guided: {
      prompt:
        "In a seventh-grade advisory debate, Marcus argues that phones should be collected during class because buzzing notifications pull focus away from lab partners. Sofia disagrees—she thinks students should practice managing phones themselves. Which restatement by Sofia would Marcus actually accept as fair?",
      choices: [
        "'So Marcus basically thinks seventh graders are babies who can't handle any technology ever.'",
        "'If I'm hearing you right, Marcus, you want phones parked during class so alerts stop interrupting lab focus—did I capture that?'",
        "'Marcus just wants teachers to have stricter rules so everyone gets annoyed during science.'",
      ],
      correct: 1,
      hint: "Test each choice against Marcus's real point: would Marcus say 'Yes, that's what I meant'?",
    },
    practice: {
      prompt:
        "During club planning, Elena argues that their robotics team should spend the extra budget on spare batteries instead of matching team hoodies, because dying batteries cost them two matches last season. Devon really wants the hoodies. Which steelman restatement shows Devon genuinely heard Elena?",
      choices: [
        "'Elena clearly doesn't care about team spirit or looking united at regional tournaments this year.'",
        "'Elena wants to burn our entire robotics club account on boring black wires nobody in the stands sees.'",
        "'You're putting batteries ahead of hoodies because power drops cost us matches last year—right?'",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Sort each response to a disagreement into Fair Steelman Restatement or Distorted Strawman.",
      pairs: [
        ["'You want homework spread across the week so athletes aren't overloaded on game nights.'", "Fair steelman restatement"],
        ["'So you're saying teachers should stop assigning any reading ever again.'", "Distorted strawman"],
        ["'You prefer keeping the library quiet because talking breaks your concentration when studying.'", "Fair steelman restatement"],
        ["'Basically you hate letting friends talk anywhere in the whole building.'", "Distorted strawman"],
      ],
    },
    check: {
      prompt:
        "After Priya steelmans Amir's argument for holding the dance outdoors, Amir nods and says, 'Yeah, exactly.' Does Priya now have to vote for an outdoor dance?",
      choices: [
        "No—fairly restating someone's reasoning shows understanding while still letting Priya share her own indoor safety concerns next",
        "Yes—once you restate a classmate's opinion accurately, you must give up your own viewpoint",
        "No—because Priya should have inserted sarcasm so everyone knew she still disagreed",
      ],
      correct: 0,
    },
    reteach:
      "Think of steelmanning like passing a 'Sign-Off Test.' Before giving your rebuttal, pause and summarize the other person's BEST reason in plain, respectful words—strip out mocking adjectives like 'just,' 'obviously,' or 'ridiculous.' End with a quick check: 'Did I get your point right?' Once the other person says 'Yes,' you have earned a real hearing for your own side, whether you speak, write, sign, or use AAC.",
    transfer: {
      setting: "at a neighborhood community-center meeting",
      prompt:
        "At a youth council meeting, a neighbor argues that the park skate ramp should close at dusk because nearby families with young kids struggle to sleep with board noise at 9:30 p.m. Mateo wants the ramp open later. Which opening shows Mateo steelmanning before proposing a compromise?",
      choices: [
        "'You clearly dislike middle-schoolers having anywhere active to hang out in this neighborhood.'",
        "'I hear late board noise wakes young kids nearby—could we test sound barriers before closing early?'",
        "'That complaint makes no sense because skateboards are way quieter than delivery trucks at night.'",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Your lab partner argues that the group should submit a clean typed report instead of filming a video because editing video takes too long and risks missing the Friday deadline. You strongly prefer filming a video. Which restatement passes the steelman test?",
      choices: [
        "'You just dislike creative projects and always push for the driest presentation in the class.'",
        "'Fine, turn in whatever plain report you want since you never give creative ideas a fair shot.'",
        "'You want a typed report because video editing risks our Friday deadline—did I capture that?'",
      ],
      correct: 2,
      rubric: {
        what: "accurately and fairly restating an opposing opinion so its holder would endorse the summary",
        notYet: "Mocks, exaggerates, or twists the opposing view into a strawman its holder would reject.",
        partly: "Repeats a fragment of the other person's claim, yet still sneaks in judgmental wording or misses their core reason.",
        yes: "Restates an opposing opinion accurately, neutrally, and at its strongest so its holder would confirm the summary before offering a counterpoint.",
      },
    },
  },

  "aivo.sel.7.two-tone-rewrite": {
    materials: "tone-spectrum cards (sharp/defensive vs. calm/collaborative) and message-rewrite slips",
    teach:
      "The exact same core facts can land like a slammed door or an open invitation depending on tone—your word choice, punctuation, and whether you blame or ask. In seventh grade, emails to teachers, texts to group-project partners, and messages to coaches get misread constantly when rushed words sound blunt or sarcastic. Rewriting one message in two distinct tones—and predicting how a real reader will react to each—trains you to choose the tone that gets the outcome you actually want.",
    guided: {
      prompt:
        "Noah wants his lab partner to upload her graph before 7:00 p.m. He drafts Version A: 'Are you EVER going to upload your graph? Everyone else already finished.' and Version B: 'Hey, I'm putting the slides together at 7:00—could you drop your graph in the folder by then or let me know if you need a hand?' How will each tone most likely land?",
      choices: [
        "Version A is likely to make his partner defensive and stall teamwork, whereas Version B states the deadline clearly and invites quick follow-through",
        "Version A will make his partner feel grateful and energized to work faster, while Version B sounds too vague to read",
        "Both versions carry identical facts so his partner will react in the exact same way to both",
      ],
      correct: 0,
      hint: "Compare how 'Are you EVER going to...' feels to a reader versus a plain deadline plus an offer to help.",
    },
    practice: {
      prompt:
        "Chloe wants to ask her math teacher why she lost two points on question five. Version 1 reads: 'Why did you mark #5 wrong?? My answer looks right.' Which Version 2 rewrite shifts to a collaborative tone likely to earn a clear, helpful explanation?",
      choices: [
        "'Check #5 again ASAP because you obviously missed my work on the bottom line.'",
        "'Hi Ms. Patel, could you help me see what I missed on #5 so I can fix my setup before Friday's quiz?'",
        "'I guess #5 is wrong for no reason—never mind, I won't bother asking.'",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each message phrasing with the tone and likely reader reaction it creates.",
      pairs: [
        ["'Whatever, pick whichever poster layout you want I guess.'", "Passive-aggressive—leaves the reader feeling awkward or guilty"],
        ["'I lean toward Layout B for readability, and I'm open to hearing why you like A.'", "Collaborative—keeps the reader engaged and respected"],
        ["'You totally forgot my lines AGAIN.'", "Accusatory—triggers defensiveness and arguing"],
        ["'Looks like my two lines got cut in the latest edit—can we restore them before printing?'", "Problem-focused—points directly to an easy fix"],
      ],
    },
    check: {
      prompt:
        "Wait—why is rewriting the SAME message in two contrasting tones (such as blunt/irritated versus direct/respectful) a practical editing habit before hitting Send?",
      choices: [
        "It doubles the number of texts and emails you have to send to teachers every school week",
        "It disguises your real request so the reader takes longer to guess what you actually wanted",
        "Comparing two drafts exposes hidden barbs and shows how a reader will react before you send",
      ],
      correct: 2,
    },
    reteach:
      "Think of tone like the volume knob and lighting on a message: the facts stay the same, while the atmosphere changes completely. Try writing Draft 1 fast to get your honest point out, then rewrite Draft 2 with three tone switches: swap 'you always/never' for specific facts, drop all-caps or extra question marks, and end with a clear next step. Then read both drafts as if YOU just received them on a tired Tuesday afternoon—your gut prediction tells you which version builds cooperation.",
    transfer: {
      setting: "emailing a community volunteer coordinator",
      prompt:
        "Samir cannot make Saturday's park cleanup shift because of a sudden family commitment. Draft A says: 'Can't come Saturday, take me off the list.' Draft B says: 'Hi Mr. Rivera, a family conflict came up for this Saturday's shift—I'm sorry for the short notice, and I'd love to sign up for next Saturday instead.' Which prediction best compares how each email lands?",
      choices: [
        "Draft A sounds brisk and professional while Draft B looks overly complicated for volunteering",
        "Draft A reads abrupt and leaves the coordinator scrambling, whereas Draft B communicates clearly, shows courtesy, and keeps trust intact",
        "Draft B will make the coordinator angry because Samir offered an alternative date",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A student needs to tell a friend they cannot lend their favorite jacket this week. Which pair accurately contrasts two tones for the same message and predicts each impact?",
      choices: [
        "Tone 1: 'No.' Tone 2: 'No way.' Prediction: both brief replies will feel warm and keep the friendship easy",
        "Tone 1: 'Need it Friday, sorry!' Tone 2: 'No, you lose stuff.' Prediction: Tone 1 stays warm; Tone 2 stings",
        "Tone 1: 'Maybe someday.' Tone 2: 'Ask someone else.' Prediction: neither draft carries any clear emotional tone",
      ],
      correct: 1,
      rubric: {
        what: "rewriting one message in two distinct tones and accurately predicting reader impact",
        notYet: "Writes only one version, changes the core facts, or overlooks how tone affects the reader.",
        partly: "Produces two distinct tone versions, or predicts reader impact accurately for only one version.",
        yes: "Keeps the core message intact across two contrasting tones and realistically predicts how a reader is likely to respond to each.",
      },
    },
  },

  "casel.sm.goals.7": {
    materials: "two-week habit data grid, goal-step breakdown card, and midpoint adjustment log",
    teach:
      "Setting a realistic middle-school goal is only half the story; real progress comes from breaking the goal into one repeatable habit, tracking simple data for two weeks, and letting the numbers guide your next tweak. Instead of saying 'I failed' when a streak breaks, treat your two-week tally like a scientist: notice WHICH days you hit the habit, which days slipped, and what barrier showed up right beforehand. Adjusting the time, cue, or size of the step based on real data turns good intentions into habits that actually stick.",
    guided: {
      prompt:
        "For two weeks, Priya sets a goal to read fifteen pages of her independent novel every day and checks off each day on a grid. Her data shows 10/10 hits on weekdays right after dinner, and 0/4 hits on Saturday and Sunday when her schedule has no anchor. What data-based adjustment fits her numbers best?",
      choices: [
        "Drop her reading goal entirely because blank weekend squares prove daily habits never work for her",
        "Double her target to forty pages every Saturday and Sunday to make up for the four missed days",
        "Keep her weekday routine and tie weekend reading to breakfast—or shift her target to five days",
      ],
      correct: 2,
      hint: "Look at what the tally actually revealed: weekdays worked great, and only anchor-less weekend days slipped.",
    },
    practice: {
      prompt:
        "Owen tracks a goal to pack his backpack the night before school for fourteen days. Week 1 shows 2/7 nights packed because he gets sleepy by 9:30 p.m. He shifts his cue to right after clearing dinner dishes at 7:00 p.m., and Week 2 climbs to 6/7 nights. What does Owen's data show?",
      choices: [
        "Moving the habit earlier to pair with an existing routine directly raised his follow-through",
        "Packing backpacks only works during the second week of any month",
        "He should switch back to 9:30 p.m. because 6/7 is still not a perfect score",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each two-week habit data pattern with the smart plan adjustment it points toward.",
      pairs: [
        ["Hit 10/10 mornings when shoes sit by the door; 0/4 when shoes stay in the closet", "Make the visual cue permanent every night"],
        ["Completed 10-minute flute practice 12/14 days, stalled on days with 30-minute target", "Keep the 10-minute daily floor so momentum stays high"],
        ["Logged homework check-in Mon–Wed, dropped off Thu–Fri after late club meetings", "Move Thu–Fri check-ins to study hall before club starts"],
        ["Reached 14/14 days easily on drinking a bottle of water by lunch", "Lock the habit in and optionally layer one small next goal"],
      ],
    },
    check: {
      prompt:
        "After two weeks of tracking a goal to review Spanish vocabulary daily, Maya's numbers show 4/14 days completed—only on days she rode the bus alone. Why is reading 4/14 as useful data better than calling herself unmotivated?",
      choices: [
        "Because 4/14 means she can stop studying Spanish for the rest of the semester",
        "Because the data pinpoints the exact condition where the habit worked (quiet bus time) so she can design a workable home slot too",
        "Because habit logs are meant to be filled in retroactively with guesses on day fourteen",
      ],
      correct: 1,
    },
    reteach:
      "Use the Goal -> Data -> Tweak loop. Step 1 (Goal): shrink your big goal into one tiny, countable daily or weekly habit (checkmarks, tally marks, or minutes). Step 2 (Data): record simple yes/no marks for two full weeks—honest blanks are gold, never shame. Step 3 (Tweak): look at your pattern like a coach. Keep what worked on your green days, and tweak ONE dial—timing, step size, or reminder cue—for the red days. Small data-driven tweaks beat willpower every time.",
    transfer: {
      setting: "building a home guitar practice routine",
      prompt:
        "During a two-week guitar goal, Mateo tallies 1/7 days in Week 1 when his guitar stays zipped inside a closet case. After setting it on a stand beside his desk, Week 2 jumps to 5/7 days. Which conclusion applies this habit-tracking skill?",
      choices: [
        "Mateo should hide the guitar back in the closet to test his willpower harder",
        "Two weeks of data is too short to notice any pattern about guitar practice",
        "Lowering setup friction by putting the guitar on a visible stand made the habit much easier to follow consistently",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which two-week goal summary demonstrates tracking simple habit data and adjusting the plan intelligently from the numbers?",
      choices: [
        "'Sketch 10 min daily: hit 5/14 (all midday, 0/9 after 8 p.m.); moving to 3:45 p.m. and 5 min on soccer days.'",
        "'Goal: become amazing at drawing. Data: skipped logging because weeks got hectic. Adjustment: try harder soon.'",
        "'Goal: sketch every night. Data: missed Tuesday evening so I stopped marking the grid for the remaining twelve days.'",
      ],
      correct: 0,
      rubric: {
        what: "tracking one goal-aligned habit for two weeks with simple data and adjusting based on numbers",
        notYet: "Sets a vague wish with no tracking data or abandons the goal after missed days.",
        partly: "Tracks simple habit data across two weeks, or proposes a generic adjustment unrelated to the recorded pattern.",
        yes: "Breaks a goal into a trackable habit, logs honest two-week data, and makes a specific plan adjustment grounded in the numbers.",
      },
    },
  },

  // ─────────────────────────────── GRADE 8 ───────────────────────────────

  "aivo.sel.8.bystander-four-d": {
    materials: "Four-D bystander card set (Direct, Distract, Delegate, Delay) and safety-check scenarios",
    teach:
      "Witnessing harassment in a hallway, bus, or group chat often freezes people because they think stepping in means picking a dramatic fight. The Four-D framework gives you four practical, safety-aware bystander moves so you can match the tool to the situation: Direct (calmly naming the behavior when it is physically safe), Distract (interrupting momentum by changing the focus—dropping books, asking the targeted student a random question), Delegate (bringing in a nearby teacher, coach, bus driver, or counselor right away), and Delay (checking in privately with the targeted person afterward so they know they are not alone).",
    guided: {
      prompt:
        "On the crowded walk to the bus loop, two older students corner a sixth grader and mock their accent. Ethan is alone, smaller than the older students, and notices an assistant principal standing twenty feet away by the crosswalk. Which Four-D move fits safest and fastest here?",
      choices: [
        "Delegate—walk straight to the assistant principal and point out what is happening right away",
        "Direct—step between the older students alone and dare them to pick on him instead",
        "Walk past silently, put headphones on, and never check in with anyone about the scene",
      ],
      correct: 0,
      hint: "Assess physical safety first: when a trusted adult is twenty feet away and stepping in alone feels risky, which D brings backup?",
    },
    practice: {
      prompt:
        "In the locker bay, two classmates are relentlessly teasing Priya about her homemade backpack patches while she looks frozen. Maya does not want to trigger a loud shouting match, so she walks right up to Priya and says brightly, 'Hey Priya, Mr. Chen asked if you can show me where the lab goggles are—walk with me?' Which Four-D move did Maya just use?",
      choices: [
        "Delegate, because Maya reported the locker-bay teasing to Mr. Chen",
        "Distract, because Maya interrupted the harassment by giving Priya an immediate natural exit",
        "Delay, because Maya waited until the next morning to message Priya at home",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each middle-school bystander action with its Four-D category.",
      pairs: [
        ["Saying calmly in a safe peer group, 'Hey, cut out the jokes about his lunch—that's not cool'", "Direct"],
        ["Asking the targeted student to come help you find a missing library book to break the scene", "Distract"],
        ["Flagging down a hallway monitor or messaging the school counselor immediately when threats start", "Delegate"],
        ["Sitting with the targeted student ten minutes later to say, 'I saw what happened—are you okay, and want me to walk to the office with you?'", "Delay"],
      ],
    },
    check: {
      prompt:
        "During an assembly exit, Leo froze while someone shoved a classmate's hat off and laughed, and the moment passed in ten seconds. Why is Delay STILL a meaningful bystander move instead of 'too late'?",
      choices: [
        "Checking in later automatically erases the hallway incident from school safety logs",
        "Waiting ten minutes gives Leo time to tell everyone at lunch who shoved the hat",
        "Checking in breaks isolation and helps the targeted student decide on next steps",
      ],
      correct: 2,
    },
    reteach:
      "You never have to choose between doing nothing and putting yourself in physical danger. Scan the scene in five seconds with the Four Ds: Is it safe and peer-level? Try Direct ('Not cool, drop it'). Is tension high and you want a low-drama off-ramp? Try Distract (ask the targeted person a question or pull them into a walk). Is someone bigger, threatening, or persistent? Delegate immediately to a nearby adult. Did the moment flash past before you reacted? Use Delay to check in warmly afterward. All four Ds count as real upstander action.",
    transfer: {
      setting: "in an eighth-grade club group chat",
      prompt:
        "In an after-school club chat, two members start spamming cruel comments about a classmate's presentation slides. Nina feels safe speaking in this peer chat and types, 'Knock off the personal shots—we give feedback on slides, not insults.' Then she texts the targeted classmate privately to check in. Which combination of Four-D moves did Nina use?",
      choices: [
        "Direct in the chat to set a clear boundary, paired with Delay to support the targeted classmate privately",
        "Distract only, because she posted funny cat videos without addressing the comments",
        "Delegate only, because she left the chat without telling any member or advisor",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which bystander plan demonstrates matching all four Ds—Direct, Distract, Delegate, and Delay—thoughtfully to different risk levels?",
      choices: [
        "Using direct confrontation in every single scenario regardless of physical size, threats, or adult proximity",
        "Matching Direct, Distract, Delegate, and Delay to each scene's safety level and adult proximity",
        "Filming hallway harassment quietly on a phone so the video can be shared in group chats afterward",
      ],
      correct: 1,
      rubric: {
        what: "selecting situation-appropriate Four-D bystander moves (Direct, Distract, Delegate, Delay)",
        notYet: "Recommends passive silence, filming harassment, or unsafe escalation without reading situational risk.",
        partly: "Correctly names one or two bystander moves, or applies the same single move regardless of safety level.",
        yes: "Accurately selects among Direct, Distract, Delegate, and Delay across scenarios while prioritizing personal and peer safety.",
      },
    },
  },

  "aivo.sel.8.commitment-audit": {
    materials: "168-hour weekly audit sheet, sleep-budget highlighter (8.5–9 hours nightly), and edit-decision cards (drop, shrink, reschedule)",
    teach:
      "Eighth grade often piles honors classes, sports, music, clubs, tutoring, and family responsibilities onto the exact same week. When every good opportunity gets a 'yes,' sleep is usually the first thing sacrificed—and running on six hours of sleep drains focus, mood, and immune health fast. A commitment audit lays your entire week onto one honest grid, counts real transit and homework hours, and then asks you to drop, shrink, or reschedule at least one obligation so an eight-to-nine-hour sleep window stays intact.",
    guided: {
      prompt:
        "Mapping his week, Malik adds up varsity-prep soccer (10 hrs), jazz band (5 hrs), coding club (3 hrs), weekend math tutoring (2 hrs), chores (3 hrs), and daily homework (9 hrs). After transit and meals, he only gets 6.5 hours of sleep Monday through Thursday. What is the strongest commitment-audit move?",
      choices: [
        "Keep every single activity on the grid and rely on caffeine before homeroom every weekday",
        "Drop every school club, jazz band, and soccer at once so his calendar stays completely empty",
        "Pause one lower-priority club during soccer season so an 8.5-hour sleep window stays intact",
      ],
      correct: 2,
      hint: "Look for a targeted edit—drop, shrink, or move one commitment—that restores sleep without burning down everything he loves.",
    },
    practice: {
      prompt:
        "Zoe audits her week and sees Wednesday is impossible: choir rehearsal runs until 5:30 p.m., babysitting her cousin runs 6:00 to 8:00 p.m., and Thursday always has a big science lab due. Which audit edit protects her sleep cleanly?",
      choices: [
        "Move babysitting to Friday afternoon and do lab prep Tuesday so Wednesday sleep stays protected",
        "Stay awake until 1:00 a.m. every Wednesday night and catch a quick nap during Thursday advisory",
        "Skip attending Thursday morning science class whenever Wednesday evening feels too crowded",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each overloaded schedule problem with the commitment-audit edit (Drop, Shrink, or Reschedule) it shows.",
      pairs: [
        ["Stepping off the spring newspaper layout team because you joined track and drama", "Drop"],
        ["Cutting volunteer library shifts from three afternoons a week down to one", "Shrink"],
        ["Moving guitar lessons from busy Tuesday night to an open Saturday morning slot", "Reschedule"],
        ["Adding an extra club meeting at 7:00 a.m. when you already sleep six hours", "Overload—breaks sleep protection"],
      ],
    },
    check: {
      prompt:
        "During an audit, Elena says, 'Every single club on my list is great, so I shouldn't cut any of them.' Why does a strong commitment audit still require choosing tradeoffs?",
      choices: [
        "Because middle-school students are only allowed to join one activity per year",
        "Because time and sleep are fixed limits—saying yes to everything forces hidden cuts to sleep and recovery",
        "Because dropping an activity for one season permanently bans you from rejoining later",
      ],
      correct: 1,
    },
    reteach:
      "Think of your week like a backpack with a strict weight limit—sleep takes the first nine hours every night, non-negotiable. Lay every commitment out with honest minutes, INCLUDING bus rides and wind-down time before bed. When the total spills past lights-out, apply one of three clean edits: Drop (step back gracefully from one lower-priority role), Shrink (attend once a week instead of three times), or Reschedule (move a flexible task onto a lighter day). Protecting sleep makes you sharper in every commitment you keep.",
    transfer: {
      setting: "planning an eighth-grade spring show week",
      prompt:
        "During spring musical tech week, rehearsals run until 7:30 p.m. Monday through Thursday. Devon normally tutors fourth graders Tuesday afternoon, plays rec volleyball Wednesday evening, and does chores nightly. Which audit protects his sleep during tech week?",
      choices: [
        "Attempt to sprint between rehearsal, tutoring, and volleyball all week on five hours of sleep",
        "Skip musical rehearsals without telling the director so he can keep volleyball",
        "Arrange a substitute tutor for Tuesday and skip one week of rec volleyball with advance notice so he still sleeps 8.5 hours",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which eighth-grade weekly audit demonstrates accurately tallying obligations and making a realistic cut or adjustment to protect sleep?",
      choices: [
        "Tallying real weekly hours, spotting a sleep dip, and shrinking chess while moving chores to restore 8.5 hours",
        "Writing 'Just manage time better' across the bottom of an overloaded weekly calendar with midnight bedtimes",
        "Keeping a rough mental estimate of club hours without tracking bus rides, homework length, or bedtime lights-out",
      ],
      correct: 0,
      rubric: {
        what: "auditing weekly commitments honestly and dropping, shrinking, or rescheduling one to protect sleep",
        notYet: "Leaves an overloaded schedule untouched or sacrifices sleep to keep every commitment.",
        partly: "Lists weekly commitments accurately, yet proposes no concrete drop, shrink, or reschedule edit.",
        yes: "Maps real weekly commitments including transit/homework and applies a concrete drop, shrink, or reschedule adjustment that protects healthy sleep.",
      },
    },
  },

  "aivo.sel.8.compare-feedback-selfview": {
    materials: "two-column feedback-vs-selfview chart, Match/Surprise highlighters, and reflection stems",
    teach:
      "By eighth grade, you get feedback constantly—from teachers, coaches, band directors, and lab teammates. Two traps waste good feedback: brushing off every critique defensively ('They just don't like me'), or swallowing one comment whole and forgetting your real strengths. A steadier move is lining feedback up side by side with your own self-view and naming two specific things: ONE Match (where outside eyes confirmed what you already saw about yourself) and ONE Surprise (something you had not noticed—whether an unexpected strength or a blind spot worth testing).",
    guided: {
      prompt:
        "Before receiving peer feedback on her science presentation, Tessa rated herself strong on clear visuals and worried she spoke quietly. Her teammates wrote: 'Your charts made the data easy to follow, your voice projected clearly to the back row, and pausing after each slide would give us time to read.' Which comparison correctly names one match and one surprise?",
      choices: [
        "Match: teammates hated her charts; Surprise: she should never present again",
        "Match: clear charts confirmed her self-view; Surprise: teammates heard her voice fine and asked for longer slide pauses instead",
        "Match: both she and her teammates thought she talked too fast; Surprise: nobody noticed her visuals",
      ],
      correct: 1,
      hint: "Compare what Tessa expected ahead of time against what her peers actually wrote—spot what lined up and what differed.",
    },
    practice: {
      prompt:
        "After a debate round, Omar thought he had strong evidence but sounded nervous. The judge wrote: 'Strong sourced stats, calm posture throughout, though your rebuttal skipped answering the opponent's second point.' Which note shows Omar reading his Match and Surprise productively?",
      choices: [
        "Ignoring the missing rebuttal note completely because the judge praised his steady posture",
        "Deciding his research evidence fell flat even though the judge complimented his sourced stats",
        "Noting the Match (strong stats) and Surprises (calm posture plus skipping point two's rebuttal)",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Sort each reaction to teacher or peer feedback into Constructive Match/Surprise Comparison or Defensive/Over-Generalizing Reaction.",
      pairs: [
        ["'My coach confirmed my passing accuracy (match), and I was surprised she saw me hesitate on rebounds—I'll watch that next drill.'", "Constructive Match/Surprise comparison"],
        ["'My lab group agreed I track deadlines well, and surprised me by noting I sometimes edit slides without explaining why.'", "Constructive Match/Surprise comparison"],
        ["'One teacher marked two thesis notes, so I am obviously hopeless at writing.'", "Over-generalizing reaction"],
        ["'My peers suggested slowing down, which just proves they weren't listening carefully.'", "Defensive dismissal"],
      ],
    },
    check: {
      prompt:
        "Why is noticing a positive Surprise—like classmates praising your calm mediation when you assumed you were awkward—just as useful as spotting a blind-spot Surprise?",
      choices: [
        "Because blind spots go both ways: outside feedback can uncover quiet strengths you underestimate alongside habits to refine",
        "Because positive surprises mean you never need to check growth areas again",
        "Because students are only supposed to write down compliments during feedback reviews",
      ],
      correct: 0,
    },
    reteach:
      "Think of comparing feedback with your self-view like checking two maps of the same trail. Left column: 'How I saw my own performance.' Right column: 'What the teacher, coach, or peer actually observed.' Draw a green line between one Match—something both maps show—and a blue circle around one Surprise—something the second map spotted that yours missed. Remember: a surprise is an invitation to investigate, never a verdict on your worth.",
    transfer: {
      setting: "after a youth-theater dress rehearsal",
      prompt:
        "After dress rehearsal, Nadia felt unsure about her stage blocking and confident about memorizing lines. The director's notes said: 'Rock-solid line memorization, crisp blocking transitions, try holding one beat longer before delivering the punchline.' What captures Nadia's Match and Surprise?",
      choices: [
        "Match: shaky stage blocking across scenes; Surprise: she forgot half her act-two lines",
        "Match: solid lines; Surprise: crisp blocking already, while punchline timing is the polish point",
        "Match: the director disliked dress rehearsal; Surprise: line memory does not help on stage",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Samir believed he contributed lots of ideas in robotics club and kept meetings on track. Anonymous teammate feedback said: 'Samir brings creative mechanisms and stays organized, though we'd love more pause time before decisions get locked.' Which reflection demonstrates full mastery?",
      choices: [
        "Tossing the anonymous slips out because teammates clearly overlook how hard he keeps meetings organized",
        "Vowing never to pitch another mechanism idea all season so nobody can claim he rushes group choices",
        "Noting the Match (organization and ideas) and Surprise (rushed pace), then adding a brief decision check-in",
      ],
      correct: 2,
      rubric: {
        what: "comparing external feedback against self-view to identify one clear match and one surprise",
        notYet: "Dismisses all feedback defensively or collapses into blanket self-criticism without specific comparison.",
        partly: "Identifies either a match or a surprise from feedback, but skips the other half or stays vague.",
        yes: "Accurately compares outside feedback with self-view, names one concrete match and one surprise, and considers a grounded takeaway.",
      },
    },
  },

  "aivo.sel.8.counter-a-stereotype": {
    materials: "school-bias scenario cards, stereotype-check questions, and concrete counter-move stems",
    teach:
      "A stereotype is a shortcut assumption about an entire group—based on gender, race, disability, language, accent, body size, or clique—that ignores who an individual actually is. In middle school, bias rarely shows up as a cartoonish movie villain; more often it hides inside casual lab role splits, low expectations, or 'jokes' about who belongs in honors math, shop class, or dance. Countering a stereotype takes two clear steps: spot the hidden assumption running under the scene, and make one concrete move—questioning it calmly, rotating roles fairly, or backing the overlooked peer's actual contribution.",
    guided: {
      prompt:
        "On the first day of eighth-grade engineering lab, two boys immediately grab the wiring breadboards and hand the poster markers to Amina and Chloe, saying, 'You two are probably way better at decorating the tri-fold anyway.' Which response identifies the stereotype and makes a concrete counter-move?",
      choices: [
        "Spot the gender stereotype and suggest rotating roles so everyone handles both wiring and design",
        "Stay quiet and accept the split all semester because bringing up lab roles feels awkward on day one",
        "Agree that poster lettering is easier and decide not to work with circuit boards during high school",
      ],
      correct: 0,
      hint: "Name the hidden assumption behind assigning wiring versus decorating, then pick an action that directly changes the pattern.",
    },
    practice: {
      prompt:
        "When Leo—who uses an AAC tablet to speak—joins a new eighth-grade trivia team, a teammate automatically suggests assigning him 'scorekeeper so he doesn't have to answer tough questions.' What bias is operating, and what concrete move counters it?",
      choices: [
        "No bias is at work because keeping tally scores is usually the easiest starting job for newcomers",
        "It confuses AAC use with lower skill; counter by asking Leo his best categories and giving reply time",
        "Insist Leo answer trivia questions aloud without his tablet so teammates see what he knows directly",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each biased assumption in a school scenario with a concrete move that counters it.",
      pairs: [
        ["Assuming a classmate with an accent won't understand complex history readings", "Invite their analysis directly in discussion and evaluate ideas, not accents"],
        ["Steering only tall students toward team captain roles in PE", "Base captain rotations on organization, encouragement, and fair turn-taking"],
        ["Joking that 'girls don't code' during robotics sign-ups", "Challenge the line calmly ('Skills come from practice, not gender') and highlight builders of all backgrounds"],
        ["Assuming quiet students have nothing to contribute to student council", "Add written, typed, or small-group input lanes so thoughtful quieter voices shape decisions"],
      ],
    },
    check: {
      prompt:
        "Why is naming a stereotype calmly with a concrete behavioral shift ('Let's test ideas by criteria instead of assuming who fits which job') often more effective than just silently noticing the bias?",
      choices: [
        "Because silent noticing immediately changes how the rest of the table divides tasks",
        "Because loud lectures in the hallway guarantee nobody ever holds a bias again",
        "Because a concrete counter-move disrupts the unfair pattern in real time and models fair expectations for peers",
      ],
      correct: 2,
    },
    reteach:
      "When something in a group setup feels subtly unfair, run the Swap Test: 'Are we assigning roles or judging skill based on actual evidence, or based on a label about who people are?' Once you spot the stereotype—whether about gender, language, race, disability, or popularity—pick one practical counter-move: (1) Ask a neutral question ('Why did we assume that?'); (2) Propose a fair structure (rotating roles, blind idea votes, shared access); or (3) Amplify the overlooked classmate's actual idea out loud.",
    transfer: {
      setting: "at a weekend community hackathon",
      prompt:
        "At a youth coding weekend, a mentor instinctively hands the pitching microphone to the loudest student and skips over Sofia, who wrote most of the app's backend code while communicating partly in Spanish with her partner. Which move counters that bias cleanly?",
      choices: [
        "Say, 'Sofia built the backend—let's have her present that part with the support she prefers'",
        "Stay silent during judging so nobody in the room feels uncomfortable correcting an adult mentor",
        "Have Sofia stand quietly behind the display board so judges stay focused on a single speaker",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "In drama club, several eighth graders assume Marcus—who plays linebacker on the football team—only wants to move heavy set pieces and wouldn't be interested in costume design. Which analysis shows full mastery of countering a stereotype?",
      choices: [
        "Assuming football players naturally prefer hauling heavy lumber, so assigning set moving makes sense",
        "Naming the athlete-versus-arts bias and asking Marcus directly which drama crew he wants to join",
        "Putting Marcus on costume design behind the scenes without asking which theater role interests him",
      ],
      correct: 1,
      rubric: {
        what: "identifying a stereotype or bias in a school scenario and choosing a concrete counter-move",
        notYet: "Misses the underlying bias or reinforces the stereotype as natural fact.",
        partly: "Identifies the stereotype accurately, yet offers only vague wishes rather than a concrete action to counter it.",
        yes: "Clearly names the specific stereotype or bias operating in a scenario and proposes a realistic, respectful move that counters it.",
      },
    },
  },

  "aivo.sel.8.data-driven-course-choice": {
    materials: "ninth-grade course catalog excerpts, prerequisite ladder, weekly workload calculator, and recovery-time check",
    teach:
      "Picking ninth-grade courses in eighth grade is one of your first real high-school planning decisions. Choosing courses just because a friend signed up—or loading every single honors period out of pressure—can leave you exhausted by October. Smart course planning uses four pieces of real data: (1) your personal goals and interests; (2) prerequisites (what you must take now to unlock a class you want in tenth or eleventh grade); (3) honest weekly homework load across ALL periods combined; and (4) protected recovery and sleep time around your after-school life.",
    guided: {
      prompt:
        "Maya wants to join high-school AP Computer Science in 11th grade, which requires Algebra 1 and Intro to Programming first. She also runs cross-country 10 hours a week and needs steady evening recovery. Which course plan uses all four data points well?",
      choices: [
        "Skip Intro to Programming this year so she shares three unrelated honors classes with friends",
        "Enroll in five honors courses plus cross-country and plan to manage on six hours of sleep",
        "Take Algebra 1 and Programming for prerequisites, one Honors class, and balanced load for recovery",
      ],
      correct: 2,
      hint: "Check which schedule hits her prerequisites and goal while keeping total weekly homework plus running realistic.",
    },
    practice: {
      prompt:
        "Before submitting his freshman schedule, Jamal estimates weekly homework: Honors Biology (4 hrs), Geometry (3 hrs), Honors World History (4 hrs), English 9 (2.5 hrs), Spanish 1 (2 hrs), plus Robotics (8 hrs). He notices that leaves barely 30 minutes of evening downtime all week. What data-driven edit makes sense?",
      choices: [
        "Keep Honors Biology for his goal, move World History to standard, and protect evening recovery",
        "Drop Spanish 1 right away even though his target state college requires two world-language years",
        "Keep every honors course unchanged and hope his freshman teachers trim weekly homework loads",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each piece of ninth-grade planning information with the data factor it represents.",
      pairs: [
        ["'Graphic Design 2 in 10th grade requires completing Studio Art 1 first.'", "Prerequisite"],
        ["'Honors Chemistry averages 45 minutes of nightly lab write-ups and problem sets.'", "Workload"],
        ["'I want to explore marine biology and keep room for orchestra.'", "Personal goals"],
        ["'I need at least one hour daily for decompression plus 8.5 hours of sleep.'", "Recovery time"],
      ],
    },
    check: {
      prompt:
        "Why is checking prerequisites during eighth-grade course selection more reliable than waiting until sophomore year?",
      choices: [
        "Because freshman counselors refuse to let students explore different electives in tenth grade",
        "Because multi-year math, language, and STEM sequences require 9th-grade foundations to unlock later tiers",
        "Because signing up for prerequisite classes removes nightly homework during freshman year",
      ],
      correct: 1,
    },
    reteach:
      "Build your ninth-grade schedule with a four-box dashboard: Goals (what excites me or keeps future paths open?), Prereqs (which starter classes unlock 10th- and 11th-grade options?), Load (add up realistic weekly homework hours across all six or seven periods), and Recovery (confirm sleep and daily recharge still fit alongside sports, jobs, or family life). Choosing challenge strategically in one or two areas beats burning out across all seven.",
    transfer: {
      setting: "at a high-school counselor registration night",
      prompt:
        "At freshman course night, Priya's close friends all sign up for Honors French and Honors Physics-First, though Priya loves Spanish, plans to take Engineering Design, and plays travel cello ten hours weekly. What demonstrates data-driven course selection?",
      choices: [
        "Copy her friends' exact selections so they share every lunch and study group",
        "Pick the lightest possible electives across every period even though Engineering Design requires Algebra 1",
        "Choose Algebra 1, Spanish 2, Engineering Design, and balanced core workloads matched to her goals, prerequisites, and cello recovery schedule",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which eighth grader's course rationale shows full mastery of choosing next year's classes with real data?",
      choices: [
        "'Geometry and Intro Robotics clear prereqs, Honors ELA fits my strength, and regular History keeps track recovery.'",
        "'I checked every Honors box on the registration sheet because taking all honors looked impressive to my older cousin.'",
        "'I let my seatmate circle six matching electives for me so we share hallways since ninth grade feels far off anyway.'",
      ],
      correct: 0,
      rubric: {
        what: "selecting next-year courses using goals, workload data, prerequisites, and recovery needs",
        notYet: "Picks courses based only on peer pressure, prestige, or random guesses without checking prerequisites or workload.",
        partly: "Considers personal goals or prerequisites, but ignores total weekly homework load or personal recovery time.",
        yes: "Integrates personal goals, course prerequisites, realistic combined workload, and protected recovery time to justify a balanced course plan.",
      },
    },
  },

  "aivo.sel.8.find-missing-voices": {
    materials: "stakeholder-scan organizer (who is impacted vs. who was asked) and school-decision case briefs",
    teach:
      "Even well-meaning school committees make lopsided plans when the people affected most were never invited to the table. Scanning a decision for missing voices means asking two sharp questions: 'Who will live with the daily effects of this rule or event?' and 'Whose viewpoint is NOT sitting in the planning room right now?' Whether a school is redesigning the cafeteria line, choosing field-trip logistics, or setting library hours, asking who got left out—and predicting what real insight they would bring—makes decisions fairer and far more practical.",
    guided: {
      prompt:
        "An eighth-grade dance committee—made up entirely of students who love loud DJ bass and strobe lights—designs a neon rave theme in the gym. Before finalizing tickets, they pause to scan for missing voices. Whose input is missing, and what could they add?",
      choices: [
        "Teachers from neighboring schools, who could recommend extra weekend math practice for eighth graders",
        "Sensory-sensitive and budget-conscious peers, who could add a quiet room, calmer lights, and free tickets",
        "Nobody is missing from the table because all five committee volunteers agreed unanimously on the theme",
      ],
      correct: 1,
      hint: "Ask who might skip or struggle with a loud strobe-lit paid event—what practical fixes would asking them reveal?",
    },
    practice: {
      prompt:
        "A student council group plans to move all school clubs to 7:15 a.m. before homeroom so afternoons stay free for varsity sports. They polled mostly students whose parents drive them to school. Whose voice did their poll miss?",
      choices: [
        "Students whose families already drop them off at the main entrance at 7:00 a.m. each day",
        "Former middle-school alumni who already graduated and attend high schools across town",
        "Bus riders and students with morning family duties, who could show how 7:15 a.m. blocks access",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each school decision with the missing voice that would most strengthen the plan.",
      pairs: [
        ["Redesigning the school cafeteria menu using only seventh-grade athletes' favorites", "Students with food allergies, cultural dietary needs, and vegetarian families"],
        ["Planning an overnight science camp trail hike with only able-bodied planners", "Students using mobility devices or chronic-fatigue accommodations"],
        ["Creating a new digital homework portal entirely in rapid English video clips", "Multilingual families, d/Deaf or hard-of-hearing students, and homes with slow internet"],
        ["Setting quiet library rules with only students who study silently alone", "Students who need collaborative tables or read-aloud assistive audio"],
      ],
    },
    check: {
      prompt:
        "Once a planning team spots a missing voice—like bus riders left out of a club-schedule poll—what is the most respectful next step?",
      choices: [
        "Invite those students to share input via survey, chat, AAC, or meeting seat instead of guessing",
        "Assume you already know what bus riders prefer and finalize the 7:15 a.m. rule without polling them",
        "Cancel every after-school and morning club on campus so nobody can feel excluded from meetings",
      ],
      correct: 0,
    },
    reteach:
      "Run the Three-Ring Scan before any group locks a decision. Ring 1: Who is in the room making the call right now? Ring 2: Who else walks through the hallways, rides the buses, eats in the cafeteria, or pays for the event? Ring 3: Pick one group that is in Ring 2 but missing from Ring 1, and name ONE specific obstacle or smart upgrade they would catch that the current room missed. Better questions build schools where everyone actually fits.",
    transfer: {
      setting: "on a neighborhood park redesign board",
      prompt:
        "A town committee of adult joggers designs a neighborhood park upgrade with paved running loops and removes the shaded benches and flat paved basketball court. As a youth representative, Elena looks for missing voices. Who should she recommend consulting?",
      choices: [
        "Additional distance runners who already support expanding paved jogging loops across the park",
        "Older adults needing shade, local teens using the courts, and families using wheelchairs or strollers",
        "Out-of-state visitors passing through town who have never used the neighborhood park spaces",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "An eighth-grade advisory board decides to make every Friday spirit day require buying a matching color-themed outfit. Which response demonstrates identifying missing voices AND predicting what asking them would change?",
      choices: [
        "Saying 'Everyone enjoys matching outfits, so anyone skipping spirit day simply lacks school pride'",
        "Mentioning vaguely that more people could have voted without naming who got missed or what changes",
        "Noting budget-conscious and sensory-sensitive peers were missed—asking them shifts days to free options",
      ],
      correct: 2,
      rubric: {
        what: "identifying whose perspectives are missing from a decision and what their input would add",
        notYet: "Assumes the existing group represents everyone or names no concrete missing stakeholder.",
        partly: "Names a missing group, yet does not explain what specific perspective or adjustment their input would contribute.",
        yes: "Accurately identifies affected voices absent from a school or community decision and articulates concrete insights or improvements their input would bring.",
      },
    },
  },

  "aivo.sel.8.high-pressure-plan": {
    materials: "high-pressure performance playbook (night-before prep, pre-event routine, mid-moment reset cue) and rehearsal tracker",
    teach:
      "High-pressure moments in eighth grade—like a music audition, varsity tryout, high-school placement exam, or speech contest—raise adrenaline on purpose to sharpen your alertness. Waiting until game day to 'just try to stay calm' rarely works because stress narrows memory. Athletes and performers rehearse a concrete three-part game-day plan ahead of time: (1) night-before logistics (pack gear, eat, sleep); (2) a five-minute pre-moment grounding routine (breathing, cue word, warm-up); and (3) a mid-moment reset phrase if a bobble happens so one slip never snowballs.",
    guided: {
      prompt:
        "Two weeks before her high-school band audition, Chloe builds and rehearses a game-day routine: pack reeds and music the night before, do four slow 4-6 exhales outside the audition door, and whisper 'Next measure' if she squeaks a note. Why does rehearsing this routine during normal practice sessions matter?",
      choices: [
        "Practicing the routine ahead makes the calming steps automatic when adrenaline spikes on audition day",
        "Rehearsing a breathing cue guarantees she will never hit an accidental wrong note in her life",
        "Audition judges deduct ten points unless every student whispers 'Next measure' loudly",
      ],
      correct: 0,
      hint: "Think about what happens when you practice a routine while calm versus trying to invent one when your pulse is racing.",
    },
    practice: {
      prompt:
        "During his eighth-grade high-school placement math exam, Diego hits question four and his mind goes completely blank. He rehearsed a mid-moment reset plan last week. Which move executes a high-pressure recovery plan cleanly?",
      choices: [
        "Stare frozen at question four for twelve straight minutes while repeating 'I ruined my future'",
        "Drop his shoulders, take two steady exhales, star question four to revisit later, and move calmly onto question five",
        "Close the test booklet immediately and lay his head down until the proctor collects papers",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each piece of a high-pressure performance plan with its stage in the routine.",
      pairs: [
        ["Laying out cleats, water bottle, and jersey at 8:00 p.m. and powering screens off early", "Night-before preparation"],
        ["Running three slow shoulder rolls and repeating a steady cue word in the waiting hall", "Pre-moment grounding routine"],
        ["Using a one-second reset cue ('Next play') right after missing a serve or line", "Mid-moment bobble recovery"],
        ["Jotting one thing that worked and one tweak after the event wraps up", "Post-event debrief"],
      ],
    },
    check: {
      prompt:
        "Right before stepping onto the stage for an eighth-grade speech contest, Kai notices butterflies in his stomach and quick breathing. Which mindset aligns best with a well-rehearsed high-pressure plan?",
      choices: [
        "Treating butterflies as proof that his rehearsal failed and he should drop out",
        "Trying to eliminate every physical sensation before saying his first sentence",
        "Recognizing adrenaline as normal ready-energy and running his rehearsed opening breath and first sentence",
      ],
      correct: 2,
    },
    reteach:
      "Build your Big-Moment Playbook on one index card—and practice it twice BEFORE the actual day. Part 1 (Eve): eliminate silly morning scrambles by packing gear, charging devices, and protecting sleep. Part 2 (Gate): pick one 60-second grounding move right before you enter (paced exhales, gentle stretch, instrumental track, or cue card). Part 3 (Bounce-Back): decide your exact two-word reset ('Next line,' 'Reset breath,' 'Keep rolling') if a bobble hits. Rehearsing the reset turns panic into poise.",
    transfer: {
      setting: "before a community piano recital",
      prompt:
        "Before a neighborhood piano recital, Noor rehearsed her high-pressure plan three times during lessons: check bench height, place hands silently for two steady breaths, and keep playing from the next measure if a chord slips. On recital afternoon, she slips in measure twelve. What shows her plan working?",
      choices: [
        "She breathes once, picks up smoothly at measure thirteen without restarting, and finishes the piece steadily",
        "She stops the entire recital and apologizes to the audience for three minutes",
        "She rushes the final page out of panic because of the earlier slip",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which student plan demonstrates full mastery of building, rehearsing, and using a high-pressure routine for a tryout, audition, or major exam?",
      choices: [
        "Staying awake until 1:00 a.m. cramming notes and repeating 'Just don't feel nervous tomorrow morning'",
        "Drafting prep, grounding, and slip-reset steps, practicing twice in mock runs, and running it on event day",
        "Skipping mock runs completely ahead of time so the real audition stage feels like a fresh surprise",
      ],
      correct: 1,
      rubric: {
        what: "building, rehearsing, and applying a structured plan for a high-pressure moment",
        notYet: "Relies on last-minute cramming or vague wishes ('just stay calm') with no concrete rehearsal or reset steps.",
        partly: "Drafts pre-event logistics or a calming cue, yet skips rehearsing ahead or omits a recovery plan for mid-moment slips.",
        yes: "Builds a concrete prep, grounding, and bobble-recovery routine, rehearses it in advance, and executes it reliably on the high-pressure day.",
      },
    },
  },

  "aivo.sel.8.learning-sensory-profile": {
    materials: "learning-and-sensory preference matrix, class-by-class support planner, and self-advocacy request cards",
    teach:
      "Every middle-school brain processes information and sensory input differently—and knowing how YOUR brain works best is practical self-knowledge, never a deficit. Your learning and sensory profile maps what helps you take in lessons (visual diagrams, written steps alongside spoken talk, captions, audio read-aloud) and what keeps your sensory load steady (noise-reducing headphones during independent work, seating away from flickering lights, brief movement breaks, or typing instead of longhand). Heading into high school, knowing which specific support to request in each class puts you in charge of your own learning.",
    guided: {
      prompt:
        "In eighth grade, Owen notices he absorbs history deeply when he reads captions and sketches timelines, while crowded chatter during independent math makes his head pound. Which class-by-class support request matches Owen's actual profile?",
      choices: [
        "Ask both teachers to excuse him from every history and math assignment so he stays rested",
        "Hide his learning preferences completely so none of his teachers ever adjust class tools",
        "Request captions/written notes in history and passive headphones during solo math work",
      ],
      correct: 2,
      hint: "Match each classroom request directly to the specific learning or sensory pattern Owen noticed.",
    },
    practice: {
      prompt:
        "Amina processes multi-step lab instructions much better when she can glance at a numbered checklist rather than holding five spoken directions in memory at once. How can she advocate clearly for that support on day two of science class?",
      choices: [
        "Ask calmly, 'A written checklist helps me track multi-step labs—could I photo the board or use a card?'",
        "Wait quietly until she misses step three every week and hope her science teacher guesses why",
        "Tell her lab partner to run the entire experiment solo while she sits by the doorway watching",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each learning or sensory profile clue with a practical classroom tool or support to request.",
      pairs: [
        ["Fluorescent hallway glare and loud chatter drain focus during independent writing", "Seat away from the door plus noise-reducing headphones during solo work"],
        ["Long spoken lectures blur together without visual anchors", "Printed slide outline, captions, or permission to record key visual notes"],
        ["Sitting totally still for 55 minutes builds physical restlessness", "Discreet standing desk option, foot band, or agreed brief pass to stretch"],
        ["Formulating complex answers takes a few extra seconds under cold-calling", "Advance heads-up on discussion prompts or option to submit via AAC/chat first"],
      ],
    },
    check: {
      prompt:
        "Why might the support a student requests in eighth-grade English look different from the support they request in PE or science lab?",
      choices: [
        "Because middle-school policies limit each learner to one classroom tool per grading quarter",
        "Because every classroom has distinct sensory and task demands, so matching tools per class works better",
        "Because eighth-grade science teachers prohibit visual checklists and passive headphones during labs",
      ],
      correct: 1,
    },
    reteach:
      "Think of your learning and sensory profile like custom bike settings—seat height and handlebar angle aren't flaws; they are adjustments that let you ride smoothly. Check three zones: (1) Input (do written checklists, captions, or read-aloud audio sharpen my focus?); (2) Environment (do lighting, noise level, or desk position affect my energy?); (3) Output (do typing, AAC, sketching, or extra processing seconds let me show what I really know?). Pair each insight with one polite one-sentence request for each teacher.",
    transfer: {
      setting: "transitioning to ninth-grade orientation",
      prompt:
        "At ninth-grade orientation, Marcus knows bright window glare triggers eye strain and dense reading packets go smoother with text-to-speech audio. Which short intro email to his incoming English teacher models strong self-advocacy?",
      choices: [
        "'Hi, bright windows and long reading packets bother me—please skip assigning me reading work.'",
        "'Hi, I prefer working with zero supports at all, so please treat me as if everything feels easy.'",
        "'Hi Ms. Gomez—sitting away from window glare and having digital text-to-speech really help me focus.'",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which student profile summary shows complete mastery of mapping personal learning and sensory needs to class-specific supports?",
      choices: [
        "'Audio read-aloud and checklists help me focus, so I'll request digital text in ELA, printed lab steps, and headphones in math.'",
        "'I learn in the exact same way in every room and never notice hallway noise, lighting glare, or different direction formats.'",
        "Listing ten general study tips copied off a hallway poster without linking any tool to personal processing or specific classes",
      ],
      correct: 0,
      rubric: {
        what: "describing personal learning and sensory patterns and matching specific supports per class",
        notYet: "Gives generic statements with no link to personal sensory/learning cues or specific classroom supports.",
        partly: "Describes personal learning or sensory preferences clearly, yet does not match concrete tools or requests to individual classes.",
        yes: "Clearly articulates personal learning and sensory patterns without self-stigma and identifies respectful, class-specific supports to request.",
      },
    },
  },

  "aivo.sel.8.media-mood-tracking": {
    materials: "seven-day media-vs-mood log (before rating, content type, minutes, after rating) and pattern-reading guide",
    teach:
      "Social media feeds are built to hold attention, yet teens often notice big differences in how scrolling actually leaves them feeling—sometimes inspired by art tutorials or laughs with close friends, other times drained, compared-out, or wired past midnight. Instead of lecturing yourself with vague rules, collect seven days of honest before-and-after mood data: jot your mood (1 to 5) right BEFORE opening an app, note WHAT you watched and for how long, and rate your mood right AFTER closing it. No feeling on your log is 'wrong'—the week's numbers simply show which feeds recharge you and which ones quietly tax your energy.",
    guided: {
      prompt:
        "Across one week, Priya logs before-and-after mood scores (1 = drained/tense, 5 = steady/upbeat). Watching 15 minutes of ceramic-pottery clips moved her mood from 3 to 4 three times, while 45 minutes of late-night comparison reels dropped her mood from 3 to 1 four nights in a row. What does her week of data honestly show?",
      choices: [
        "Every single second on any screen ruins Priya's mood identically",
        "The type and timing of content mattered—short hobby videos lifted her mood while long late-night comparison scrolling drained it",
        "Priya scored her mood incorrectly on the pottery days because social media is never allowed to feel upbeat",
      ],
      correct: 1,
      hint: "Look closely at the contrast between her two rows of real data rather than making an all-or-nothing rule.",
    },
    practice: {
      prompt:
        "Eli logs seven days of media and mood. He discovers that scrolling comment arguments on sports clips before homeroom consistently shifts his mood from 4 down to 2 and leaves him snappy during first period. Which practical tweak follows straight from his data?",
      choices: [
        "Argue harder in the comments until strangers agree with his team ranking",
        "Stop recording honest low scores so his tracker shows 4s every morning",
        "Skip comment sections before school and save sports highlights for after homework with a 15-minute limit",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each one-week media-vs-mood log pattern with the honest insight it reveals.",
      pairs: [
        ["Before 3 -> After 4 across four sessions messaging close friends or watching coding demos", "Intentional, creative, or connected use aligns well with mood"],
        ["Before 3 -> After 1 every night spent scrolling past 10:30 p.m.", "Late-night scrolling consistently drains mood and sleep"],
        ["Before 4 -> After 2 whenever algorithmic 'perfect life' feeds run past 20 minutes", "Passive comparison feeds lower mood; mute or trim time"],
        ["Before 2 -> After 2 after scrolling to distract from math stress", "Scrolling paused discomfort briefly without actually relieving the stressor"],
      ],
    },
    check: {
      prompt:
        "Why is tracking BOTH a 'before' rating and an 'after' rating essential when studying how social media affects mood?",
      choices: [
        "Without a before rating, you cannot tell whether stress started earlier or scrolling shifted your mood",
        "Because entering two separate ratings automatically locks social media apps after ten minutes",
        "Because after-scrolling ratings always climb higher than before-scrolling scores on school days",
      ],
      correct: 0,
    },
    reteach:
      "Be your own media researcher for seven days—curiosity only, zero guilt. Each time you open a feed, capture four quick data points: Mood Before (1–5), Content Type (friends chat, hobby tutorial, endless short-form scroll, comment fights), Minutes, and Mood After (1–5). On Day 7, circle your green sessions (mood went up or stayed steady) and underline your yellow/red sessions (mood dipped). Let YOUR own evidence guide which accounts you keep, mute, or park outside the bedroom.",
    transfer: {
      setting: "setting summer-break screen boundaries",
      prompt:
        "During the first week of summer break, Hannah tracks her media and mood and sees that 90-minute morning scroll sessions in bed drop her energy from 4 to 2 every single day, while 20 minutes of sketching tutorials after breakfast leaves her at 4. How should Hannah apply her log?",
      choices: [
        "Keep scrolling in bed for two full hours every morning since summer has no first-period bell",
        "Charge her phone out of reach overnight, eat breakfast first, and keep intentional sketching clips",
        "Delete her favorite drawing tutorials too even though they consistently lifted her daily mood",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which seven-day reflection demonstrates collecting genuine before-and-after media-mood ratings and drawing a realistic takeaway from the numbers?",
      choices: [
        "'I watched feeds all week and guessed afterward that screens lowered my mood without logging any scores.'",
        "'I wrote down a low mood after scrolling Thursday evening, blamed myself for feeling drained, and quit logging.'",
        "'Short skate clips moved me 3 to 4 while late-night reels dropped me 3 to 1, so I'll park my phone by 9:30.'",
      ],
      correct: 2,
      rubric: {
        what: "tracking one week of before-and-after mood ratings around media use and interpreting the pattern",
        notYet: "Relies on general opinions without logging before-and-after data or dismisses personal feelings as flaws.",
        partly: "Logs several mood ratings across the week, yet omits before/after comparisons or draws no concrete takeaway.",
        yes: "Collects honest before-and-after ratings alongside media context across a week and identifies a grounded, non-judgmental takeaway.",
      },
    },
  },

  "aivo.sel.8.pause-before-sending": {
    materials: "draft-and-park protocol card (Draft, Wait Window, Review: Send/Edit/Delete) and provoking-text scenarios",
    teach:
      "A provoking text, snarky comment, or unfair accusation hits your nervous system instantaneously—and a smartphone lets you fire back in three seconds flat, permanently screenshottable forever. The Draft-Park-Decide routine builds a protective firebreak without bottling up your anger: first, type your raw reply ONLY inside a private Notes app (never in the live reply box where an accidental thumb tap sends it); second, wait your pre-agreed cool-down window (20 minutes, an hour, or overnight); third, re-read with steady eyes and choose cleanly to Send as-is, Edit into a calm boundary, or Delete it altogether.",
    guided: {
      prompt:
        "At 8:15 p.m., Devon receives a snarky DM from a classmate: 'Funny how you took credit for our science slide when you barely showed up.' Devon is furious because he actually built the whole data table from home while sick. Which action runs Step 1 and Step 2 of Draft-Park-Decide safely?",
      choices: [
        "Write his honest reaction inside a private Notes file (not the DM box), set his phone aside for an agreed 30-minute cool-off, and review it once calm",
        "Type an angry three-paragraph reply directly in the DM window and hover his thumb over Send while pacing",
        "Screenshot the DM and blast it to fifty followers on his public story within thirty seconds",
      ],
      correct: 0,
      hint: "Keep the raw draft out of the live chat box so no accidental tap happens, and give the agreed wait time to cool down.",
    },
    practice: {
      prompt:
        "After waiting her agreed one-hour pause, Sofia re-reads the raw draft she parked in Notes about a rumor in the soccer chat. The raw draft calls two teammates 'fake liars.' What shows strong Step 3 judgment (Send, Edit, or Delete)?",
      choices: [
        "Copy-paste the raw insults straight into the chat because waiting an hour earned her the right to send anything",
        "Edit the draft into a crisp, non-insulting boundary—or delete it and talk face-to-face before practice tomorrow",
        "Save the raw draft and send it anonymously from a burner account at midnight",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each action in the Draft-Park-Decide protocol with the exact reason it protects you.",
      pairs: [
        ["Drafting the angry first reaction in a blank Notes file instead of the chat box", "Lets frustration out safely with zero risk of an accidental tap"],
        ["Waiting an agreed 30-minute or overnight buffer before deciding", "Lets adrenaline drop so your thoughtful judgment comes back online"],
        ["Editing out sarcasm and personal attacks before sending", "Holds your boundary cleanly without giving anyone a screenshot of you blowing up"],
        ["Deleting a parked draft completely after the wait window", "Recognizes that feeding bait online only costs your own peace"],
      ],
    },
    check: {
      prompt:
        "Why is choosing 'Delete' after waiting your agreed pause window often a sign of high self-command rather than weakness?",
      choices: [
        "Because deleting a draft proves the provoking sender was completely right",
        "Because phones charge extra fees whenever you send long replies",
        "Because choosing not to take bait protects your energy, reputation, and next day from pointless drama",
      ],
      correct: 2,
    },
    reteach:
      "Never fight a three-second thumb impulse with willpower alone—use a mechanical speed bump. Rule 1: Draft in Notes (zero Send button!). Rule 2: Park it for your pre-agreed wait time—20 minutes for a mild jab, overnight for a big conflict. Rule 3: Run the Tomorrow Test before choosing Send, Edit, or Delete: 'If a teacher, coach, or trusted adult read this screenshot tomorrow morning, would I stand behind every word?' That thirty-second check prevents weeks of fallout.",
    transfer: {
      setting: "handling a heated gaming-server comment",
      prompt:
        "On a community gaming server, another player posts an insulting comment blaming Mateo for a lost match. Mateo feels heat rise in his chest, types a snappy comeback in a local notepad, takes a twenty-minute dog walk, and comes back steady. What is his best Step 3 decision?",
      choices: [
        "Delete the snappy comeback, mute the toxic player, and stick to playing with respectful teammates",
        "Paste the snappy comeback anyway and keep refreshing the server for three hours",
        "Invite five friends from school to pile insults onto the stranger's profile",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which workflow demonstrates complete mastery of pausing before replying to a provoking message?",
      choices: [
        "Replying inside ten seconds with sharp sarcasm and immediately regretting it once screenshots spread",
        "Drafting the initial reaction offline, waiting an agreed cool-down window, and deliberately choosing to send, soften/edit, or delete once regulated",
        "Silently stewing for three weeks while refusing to read any messages from classmates ever again",
      ],
      correct: 1,
      rubric: {
        what: "drafting, parking for an agreed wait, and deliberately choosing to send, edit, or delete a provoking reply",
        notYet: "Sends impulsive heat-of-the-moment replies immediately or escalates provocations publicly.",
        partly: "Pauses briefly before replying, yet still sends blaming or sarcastic drafts without editing or reconsidering.",
        yes: "Drafts offline, honors an agreed waiting period, and makes an intentional, regulated choice to send, edit constructively, or delete.",
      },
    },
  },

  "aivo.sel.8.raise-missed-work": {
    materials: "team-norm agreement card, direct-check-in stems, and escalation ladder (1: Peer Check-in -> 2: Team Reset -> 3: Teacher)",
    teach:
      "In eighth-grade group projects, almost everyone eventually faces a teammate who missed a checkpoint. Two extremes wreck team trust: silently doing their work while growing resentful, or running straight to the teacher to complain before ever talking to the teammate. Mature collaboration uses an agreed team norm first: raise the missed work directly and respectfully with the teammate—sticking to plain facts, checking whether a real obstacle came up, and setting one clear recovery deadline. Only if the teammate stays unresponsive or misses the revised plan do you escalate transparently to the teacher.",
    guided: {
      prompt:
        "At the start of an eighth-grade history documentary project, four teammates agreed on a norm: 'If a task slips past a checkpoint, check in privately within 24 hours before looping in Mr. Brooks.' Tuesday's storyboard deadline passes and Leo's slides are still blank. What honors their team norm?",
      choices: [
        "Email Mr. Brooks immediately asking to remove Leo from the team without messaging Leo once",
        "Say nothing, build Leo's entire storyboard section at midnight, and stay icy toward him all week",
        "Message Leo privately: 'Saw your slides aren't up yet—everything okay? Can they land by 4:00 tomorrow?'",
      ],
      correct: 2,
      hint: "Follow the agreed team norm: go straight to Leo respectfully with plain facts and a concrete next deadline before escalating.",
    },
    practice: {
      prompt:
        "During robotics build week, Nadia directly raises a missed CAD sketch with her teammate Ben using neutral facts. Ben admits he got confused by the wheel measurements and felt embarrassed to ask. What should Nadia do next?",
      choices: [
        "Review the measurements together for ten minutes and agree on a fresh realistic handoff time before testing",
        "Tell the entire club Ben does not understand basic math so everyone watches him work",
        "Report Ben to the advisor anyway even though he is ready to fix the sketch right now",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Order and pair each step on the respectful team accountability ladder with what it sounds like.",
      pairs: [
        ["Step 1: Direct private check-in using agreed norm", "'Hey, per our team plan, checking in—your data table was due yesterday. Everything okay, and when can it land?'"],
        ["Step 2: Problem-solve and set one clear recovery deadline", "'Got it—let's pair on the formula during lunch so the table is in by Thursday 3:30.'"],
        ["Step 3: Transparent escalation if the revised plan still slips", "'Since our second checkpoint passed without updates, I'm letting Ms. Lee know today so our group can adjust fairly.'"],
        ["Unhelpful detour that erodes trust", "Complaining behind the teammate's back in a side chat without ever asking them directly"],
      ],
    },
    check: {
      prompt:
        "When IS escalating a teammate's missed work to the teacher completely appropriate and fair?",
      choices: [
        "Five minutes after a small checkpoint passes before sending a single message to the teammate",
        "After checking in directly per team norms, clarifying roadblocks, and seeing the revised deadline slip",
        "Never—middle-school teammates must hide missed work silently and absorb lower grades on their own",
      ],
      correct: 1,
    },
    reteach:
      "Keep accountability clean with the Direct-First Rule: Fact + Curiosity + Plan. Fact: name the exact missed deliverable with zero insults ('Your bibliography slide wasn't in the deck Tuesday'). Curiosity: leave room for a real snag ('Did something come up or did a source link break?'). Plan: agree on one concrete recovery time tied to your team norm. And if the second checkpoint still misses—or the teammate refuses to engage—tell them plainly before looping in the teacher so escalation stays honest, never sneaky.",
    transfer: {
      setting: "co-leading a neighborhood food-drive poster team",
      prompt:
        "Working on a community food-drive flyer committee, Jamal realizes his co-lead missed sending the drop-off hours to the printer by Monday noon. Applying the Direct-First team norm, how does Jamal handle it?",
      choices: [
        "Text the adult organizer immediately demanding his co-lead be taken off the flyer committee",
        "Cancel the entire neighborhood food drive right away because the Monday noon slot passed",
        "Text his co-lead directly: 'Saw hours didn't hit the printer yet—want to double-check and send by 7:00?'",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Two days before a science fair presentation, Tessa notices her partner has not started the conclusion panel promised on their shared timeline. Which action demonstrates mastering respectful peer accountability?",
      choices: [
        "Raising the missing panel privately per team norms, setting a recovery window, and escalating only if stalled",
        "Posting 'Some teammates do ZERO work on shared decks' inside the whole-class chat without naming her partner",
        "Writing the conclusion panel secretly overnight while telling the teacher after grading that her partner skipped it",
      ],
      correct: 0,
      rubric: {
        what: "raising a teammate's missed work respectfully using agreed team norms before escalating",
        notYet: "Escalates immediately behind the teammate's back, uses blaming attacks, or silently absorbs work with resentment.",
        partly: "Brings up the missed task directly, yet uses sharp blame or leaves the recovery timeline vague.",
        yes: "Raises missed work privately and respectfully using agreed norms, checks for obstacles, sets a concrete recovery deadline, and escalates transparently only when needed.",
      },
    },
  },

  "aivo.sel.8.read-group-signals": {
    materials: "observable-audience signals checklist (pacing, clarity, visual legibility, engagement) and one-adjustment cards",
    teach:
      "When you present to an eighth-grade class or club, reading the room does NOT mean guessing secret thoughts or demanding that every classmate hold steady eye contact—plenty of attentive listeners look down while taking notes or fidget quietly to focus. Instead, track concrete, observable group signals across the room: several classmates squinting at tiny text, multiple furrowed brows during a dense step, heads turning to ask neighbors 'Wait, what?', or energy fading during a long monologue. Spotting a clear pattern lets you make ONE smart mid-flight adjustment—zooming in a chart, slowing down, recapping a key point, or inviting a quick show of hands.",
    guided: {
      prompt:
        "Halfway through presenting her climate-data slides, Maya checks her observable-signals list and sees four students in the back row squinting forward while two others lean over to ask their neighbor what the axis numbers say. What single adjustment directly responds to that signal?",
      choices: [
        "Speak faster to finish the presentation before anyone asks a question about the slide",
        "Zoom in on the chart (or read the key axis values aloud clearly) and pause ten seconds so the back row can read it",
        "Tell the back row they must not care about science because they stopped staring straight at her",
      ],
      correct: 1,
      hint: "Match your single mid-presentation tweak straight to the concrete visual barrier the audience just signaled.",
    },
    practice: {
      prompt:
        "While explaining a multi-step robotics wiring schematic to twelve club members, Omar notices three students pausing with confused expressions and two quietly re-reading the handout from step one. Which single adjustment fits best?",
      choices: [
        "Jump straight ahead to step seven since the club meeting only has fifteen minutes left",
        "Assume nobody understands electronics and cancel the wiring workshop",
        "Pause for thirty seconds to walk through steps two and three once more with a quick concrete example before moving on",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each observable group signal during a presentation with the single practical adjustment it calls for.",
      pairs: [
        ["Several back-row students cupping ears or leaning forward when you turn toward the board", "Face the room and raise voice volume (or use the mic/captions)"],
        ["Multiple classmates whispering 'Wait, what did that term mean?' during a dense slide", "Pause to define the term in plain words with one quick example"],
        ["Back-row listeners squinting at cramped 10-point chart labels", "Zoom the slide in or state the key numbers aloud cleanly"],
        ["Energy dipping after four minutes of uninterrupted reading off notes", "Insert a quick show-of-hands check or visual demo to re-engage"],
      ],
    },
    check: {
      prompt:
        "During Liam's presentation, one classmate doodles neatly on a margin while nodding along and later asks an insightful question. Why does an observable-signals checklist avoid treating single-student eye contact or fidgeting as disengagement?",
      choices: [
        "Many focused listeners process best while doodling or looking away, so read group clarity cues instead",
        "Speakers should ignore every reaction in the classroom and read word for word off index cards",
        "Doodling on notebook margins is strictly required during every eighth-grade oral presentation",
      ],
      correct: 0,
    },
    reteach:
      "Think of reading a room like checking four dashboard lights while steering—not mind-reading. Dashboard 1 (Can they HEAR me?): leaning forward or cupping ears -> project or turn on captions. Dashboard 2 (Can they SEE it?): squinting at slides -> zoom in or narrate the chart. Dashboard 3 (Are they TRACKING it?): multiple confused glances or peer whispers -> slow down and give one concrete example. Dashboard 4 (Is pacing dragging?): slumping across rows -> ask one quick question or shift to a visual. Make ONE calm adjustment and keep rolling.",
    transfer: {
      setting: "leading a library tech-help session for seniors",
      prompt:
        "Volunteering at a neighborhood library workshop on photo backups, Elena notices several older attendees fumbling with menus two screens behind her live demo. Which single adjustment demonstrates strong signal-reading?",
      choices: [
        "Keep clicking through the remaining six screens so she sticks rigidly to her written script",
        "Pause her click-through, display the current icon clearly, and check that everyone is on the same screen before taking the next step",
        "Hand out a thirty-page technical manual and stop demonstrating live",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which presenter debrief shows mastery of using an observable-signals checklist and making one responsive adjustment mid-presentation?",
      choices: [
        "'One student looked at his notebook instead of my eyes, so I assumed everyone hated my speech and rushed off stage.'",
        "'I stared straight at my laptop screen from start to finish so I never had to notice how the room reacted.'",
        "'Seeing classmates squint at my bar graph, I zoomed it full screen and read both key totals aloud before going on.'",
      ],
      correct: 2,
      rubric: {
        what: "tracking observable group signals during a presentation and making one aligned adjustment",
        notYet: "Ignores audience signals completely or misreads individual neurodivergent focus cues as hostility.",
        partly: "Notices an observable group signal accurately, yet makes no concrete adjustment in delivery.",
        yes: "Uses concrete observable group cues (audibility, legibility, comprehension, pacing) and makes one clear, respectful adjustment mid-presentation.",
      },
    },
  },

  "aivo.sel.8.sort-relationship-patterns": {
    materials: "relationship-pattern sorting deck (healthy vs. unhealthy), control-tactic callout cards, and trusted-adult resource card",
    teach:
      "In eighth grade, close friendships and early dating relationships carry strong feelings—and sometimes controlling behaviors disguise themselves as 'caring a lot' or 'just being protective.' Healthy patterns include mutual respect, space for other friends and hobbies, honest disagreements without insults, and honoring a 'no' the first time. Unhealthy patterns show up as control or pressure moves: demanding phone passcodes or live location tracking, isolating someone from friends or family, guilting them for setting boundaries, monitoring who they text, or punishing them with silent-treatment cycles. Spotting the exact pattern early keeps you and your peers safer.",
    guided: {
      prompt:
        "Jordan's new close friend Kai gets upset whenever Jordan eats lunch with his robotics teammates, insists on reading Jordan's texts 'to prove you're loyal,' and threatens to stop speaking to Jordan if he joins track. Which pattern is shown here, and which exact behaviors signal it?",
      choices: [
        "Unhealthy controlling pattern—isolation from friends, reading texts, and guilt over hobbies",
        "Healthy loyalty pattern—showing how strongly Kai wants to spend every lunch hour together",
        "Normal busy-schedule conflict—showing both eighth graders prefer different afternoon clubs",
      ],
      correct: 0,
      hint: "Look past the word 'loyal' and spot the concrete behaviors: isolating, monitoring texts, and threatening withdrawal.",
    },
    practice: {
      prompt:
        "Compare two eighth-grade friendships: In Pair A, Maya and Tessa disagree over which movie to watch, tease lightly, compromise, and still spend Saturdays with separate clubs happily. In Pair B, Sam pressures Devon to share his social media password and mocks Devon's family whenever Devon asks for quiet study time. What separates Pair A from Pair B?",
      choices: [
        "Pair A never disagrees about anything, whereas Pair B talks about school schedules",
        "Pair A shows mutual respect and independence, whereas Pair B shows digital control, mocking, and punishing boundaries",
        "Pair B shows deeper closeness because sharing private account passwords proves trust",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each relationship behavior into Healthy Pattern or Unhealthy Control/Pressure Pattern.",
      pairs: [
        ["Encouraging a friend to keep up with their own sports team, hobbies, and other friends", "Healthy pattern"],
        ["Respecting 'I need some space tonight' without guilt-tripping or blowing up their phone", "Healthy pattern"],
        ["Demanding phone passcodes, location tracking, or immediate replies to prove loyalty", "Unhealthy control/pressure pattern"],
        ["Mocking a peer's interests or threatening to leak secrets whenever they disagree with you", "Unhealthy control/pressure pattern"],
      ],
    },
    check: {
      prompt:
        "Why do unhealthy controlling behaviors sometimes feel confusing to spot at first in middle school?",
      choices: [
        "Because unhealthy relationship patterns only appear between adults after high school ends",
        "Because any friendship that hits a single honest disagreement is automatically unhealthy",
        "Because control moves—checking phones or isolating peers—often hide behind 'caring' labels",
      ],
      correct: 2,
    },
    reteach:
      "Test any friendship or dating pattern with four concrete questions: (1) Space—am I free to keep other friends, family time, and hobbies without guilt? (2) Privacy—are my phone, accounts, and personal limits respected? (3) Voice—can I say no or disagree without fear of insults, threats, or silent punishment? (4) Equality—do both people give and take fairly? If someone uses isolation, monitoring, threats, or pressure to shrink your world, that is an unhealthy control pattern—and looping in a trusted adult, counselor, or guardian is always a strong move.",
    transfer: {
      setting: "supporting a friend at after-school club",
      prompt:
        "At robotics club, Priya notices her friend Amir constantly glancing anxiously at his phone because a dating partner texts 'Send a photo right now to prove who you're sitting with' every ten minutes. How should Priya interpret this pattern?",
      choices: [
        "Spot it as unhealthy digital monitoring and check in kindly with Amir (or offer trusted-adult help)",
        "Reassure Amir that ten-minute photo check-ins are simply a sweet sign of teenage romance",
        "Snatch Amir's phone from the table and text an angry reply to the partner without asking Amir",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which analysis demonstrates sorting healthy versus unhealthy relationship patterns by naming the exact control or pressure behaviors?",
      choices: [
        "Marking X unhealthy for isolation and passcode demands, and Y healthy for respecting 'no' and separate hobbies",
        "Labeling Scenario X 'kind of dramatic' on the worksheet without naming any specific controlling behaviors",
        "Sorting both scenarios strictly by how many school years the two eighth graders have known each other",
      ],
      correct: 0,
      rubric: {
        what: "distinguishing healthy and unhealthy relationship patterns and naming specific control or pressure behaviors",
        notYet: "Mistakes controlling or isolating behaviors for care, or sorts scenarios without pointing to concrete behaviors.",
        partly: "Sorts scenarios accurately as healthy or unhealthy, yet stays vague about which exact control or pressure behaviors appear.",
        yes: "Accurately distinguishes healthy from unhealthy relationship patterns and pinpoints exact control, isolation, monitoring, or pressure behaviors.",
      },
    },
  },

  "aivo.sel.8.state-and-honor-boundaries": {
    materials: "two-way boundary cards (State/Hold + Hear/Step Back), broken-record stems, and AAC boundary tiles",
    teach:
      "Boundaries work in BOTH directions—and mastering both halves is a hallmark of eighth-grade maturity. Half 1 is stating and holding your own boundary clearly: name your limit in plain, calm words ('Please don't touch my wheelchair handles without asking,' 'I don't share test answers,' or 'I need quiet while I study'), and if pushed, repeat it calmly once without apologizing or exploding. Half 2 is honoring someone else's boundary the instant they voice, sign, gesture, or tap it—backing off cleanly with zero pouting, arguing, or 'Come on, just once!'",
    guided: {
      prompt:
        "During lunch, Noah asks Maya to read her private sketchbook diary. Maya says calmly, 'I keep that notebook private, so please don't open it.' Noah laughs and reaches for it again saying, 'Relax, I'll only peek at one page!' Which response holds Maya's boundary cleanly?",
      choices: [
        "Hand the private sketchbook across the table awkwardly so Noah will not think she is uptight",
        "Tuck the book in her bag and repeat calmly, 'It stays private—want to see my loose comic instead?'",
        "Shout an insult across the cafeteria table and shove Noah's binder onto the tile floor",
      ],
      correct: 1,
      hint: "Holding a boundary stays firm and calm—follow through physically with the limit while keeping the tone steady.",
    },
    practice: {
      prompt:
        "In the hallway, Samir playfully pokes his friend Elena's shoulder to startle her, and Elena steps back saying plainly, 'Hey, please don't poke me from behind—I really hate getting startled.' What models the second half of boundary mastery (honoring someone else's boundary)?",
      choices: [
        "Laugh and say, 'Don't be so sensitive, it was obviously just a joke!'",
        "Poke her one more time softly to prove he was not trying to hurt her",
        "Stop right away, say 'Got it, my bad—I won't do that,' and respect her space going forward",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each middle-school boundary moment with the response that states, holds, or honors boundaries cleanly.",
      pairs: [
        ["Stating a physical or assistive-gear boundary clearly", "'Please ask before moving my crutches or tapping my AAC screen.'"],
        ["Holding a boundary calmly when someone pushes a second time", "'I already said I'm not sharing my locker code; let's move on.'"],
        ["Honoring a peer's boundary the first time they state it", "'Thanks for telling me—I'll stop joking about that right now.'"],
        ["Boundary crossing disguised as teasing", "'Come on, stop being dramatic, just let me look for two seconds!'"],
      ],
    },
    check: {
      prompt:
        "When a classmate tells you 'I don't want to talk about my grade right now'—or taps a 'Stop / Space' tile on their AAC device—why is backing off immediately WITHOUT demanding an explanation so important?",
      choices: [
        "Honoring a boundary never requires agreeing with the reason; stepping back promptly builds trust",
        "Asking five rapid follow-up questions proves you care deeply about how their quiz score turned out",
        "Eighth graders only need to honor spoken boundaries, not written notes, signs, or AAC cues",
      ],
      correct: 0,
    },
    reteach:
      "Remember the Two-Way Boundary Rule: Clear Voice Going Out, Instant Brakes Coming Back. Going out: state your limit plainly ('I'm not comfortable with X'), and if nudged, hold steady like a calm broken record without yelling or giving in. Coming back: the second someone else tells you 'Stop,' 'Don't,' 'Not right now,' signs 'no,' or shows a space cue, hit the brakes immediately—say 'Okay, got it' and shift cleanly with zero guilt-tripping. Strong respect moves in both directions.",
    transfer: {
      setting: "at a neighborhood teen gaming hangout",
      prompt:
        "At a friend's basement hangout, someone starts recording a video of everyone dancing to post publicly. Zoe says, 'Please don't put me in videos online.' Which response from the friend holding the phone honors Zoe's boundary?",
      choices: [
        "Keep filming Zoe in the background anyway and promise to blur her face later",
        "Lower the phone immediately, say 'No problem, I'll keep you out of frame,' and delete any clip Zoe appeared in",
        "Tease Zoe in front of the group until she agrees to stand in one quick clip",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which pair of actions demonstrates complete mastery of BOTH stating/holding a personal boundary AND honoring someone else's boundary?",
      choices: [
        "Snapping a boundary angrily after staying silent for months, while teasing peers whenever they ask for space",
        "Stepping back when friends set limits, while giving in every single time someone pushes past your own 'no'",
        "Holding 'I log off at 9:30 for sleep' when nudged, AND dropping a teasing nickname the instant a peer asks",
      ],
      correct: 2,
      rubric: {
        what: "stating and holding personal boundaries clearly while promptly honoring others' boundaries",
        notYet: "Gives in repeatedly on personal limits or pushes past peers' stated boundaries with jokes or pressure.",
        partly: "States personal boundaries clearly, or respects others' boundaries, but struggles to maintain both sides consistently.",
        yes: "Clearly voices and holds personal boundaries calmly (via speech, text, sign, or AAC) and immediately steps back without pushback when others state theirs.",
      },
    },
  },
};
