/**
 * K12-9 Wave 3 bespoke lesson source — Physical Education & Health (Grades 6–8).
 *
 * Covers 44 SHAPE America & National Health Education Standards–aligned middle-school
 * PE & Health skills (15 Grade 6, 15 Grade 7, 14 Grade 8) for tutor Vigor:
 *   - Invasion, net/wall, striking/fielding, and target-game tactics and transfers
 *   - Specialized motor-skill cues, flight reading, serving, and game control
 *   - FITT fitness planning, 60-minute reference logs, 3-part warm-ups, and RPE
 *   - Macronutrients, adolescent iron & calcium, hydration, label checks, game-day fueling
 *   - Stress physiology, coping menus, help-seeking, peer support, media boundaries
 *   - Protective gear, heat-illness recognition, minor first aid, 911 steps, hands-only CPR
 *   - Officiating etiquette, independent stations, peer feedback, conflict routines, STEP inclusion
 *
 * Inclusive & construct-honesty principles upheld across every lesson:
 *   - Digital items assess tactical reasoning, planning, cue recognition, and safety judgment;
 *     live motor performance requires authorized PE educator observation with seated, wheelchair,
 *     walker, adapted-implement, ramp, and partner options honored at full rigor.
 *   - Zero timed or speed-ranked tasks, zero body-shaming or diet messaging, and zero grading
 *     of a learner's private feelings or personal baseline as wrong.
 *   - Supports speech, gesture, sign, pointing, typing, visual cards, switch scan, and AAC.
 */
export const lessons = {
  // =========================================================================
  // GRADE 6 (15 skills)
  // =========================================================================

  "aivo.physical-education.6.accept-official-calls": {
    materials: "a class officiating-protocol card, whistle-signal reference sheet, court cones, and AAC or response cards",
    teach:
      "In middle-school games, referees and student officials make split-second judgment calls from their sightline on the court or field. Accepting an official's call means resetting your position for the next play immediately without arguing, slamming equipment, or pulling teammates off focus. When a rule genuinely needs clarification, teams use the agreed channel—such as having the designated captain ask one calm, specific question during a dead ball or timeout. Following the agreed channel keeps play safe, fair, and moving for every standing and seated athlete.",
    guided: {
      prompt:
        "During a 6th-grade floor hockey scrimmage, the student official whistles a high-stick violation against Jordan's team. Jordan thinks the blade stayed below waist level. What follows the class officiating protocol?",
      choices: [
        "Set up on defense right away and let the team captain ask calmly at the next whistle",
        "Hold the puck behind the goal until the official agrees to reverse the violation",
        "Wave the stick toward the official while loudly debating the blade height mid-play",
      ],
      correct: 0,
      hint: "Keep play moving first, then use the agreed dead-ball channel to ask a rule question.",
    },
    practice: {
      prompt:
        "In seated volleyball, the line judge signals that Maya's serve landed outside the back boundary. Maya believes it touched the tape. Which response maintains sportsmanship and game flow?",
      choices: [
        "Refuse to rotate positions until the class takes a vote on where the ball landed",
        "Roll the ball smoothly to the other side and focus on receiving the next serve",
        "Point at the line judge's spot and tell teammates the match is unfair",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each game moment after a disputed whistle to whether it uses the agreed officiating channel or disrupts play.",
      pairs: [
        ["Captain asks during timeout which boundary line applies", "Uses the agreed channel"],
        ["Player argues loudly while the other team restarts play", "Disrupts play"],
        ["Athlete drops the ball where signaled and sprints back to defend", "Accepts the call"],
        ["Teammates yell at a student referee from the sideline", "Disrupts play"],
      ],
    },
    check: {
      prompt:
        "Why do middle-school leagues designate a single captain or dead-ball moment for asking an official about a rule interpretation?",
      choices: [
        "So officials can change every close call whenever a team asks politely",
        "So players who sit out on the bench have something to do between plays",
        "So rule questions stay respectful and organized without stalling the whole match",
      ],
      correct: 2,
    },
    reteach:
      "Picture a two-step routine whenever you disagree with a whistle: Reset first, Question through the channel second. Even professional referees occasionally miss an angle, and arguing during live play almost never reverses a call—it only costs your team defensive position and raises tension. Whether you communicate by voice, hand signal, or an AAC phrase card, pausing to breathe, returning to your assignment, and using the team's agreed check-in moment protects both fairness and respect.",
    transfer: {
      setting: "Community youth soccer match",
      prompt:
        "In a weekend recreation match, the referee awards a throw-in to the other team even though Devon saw the ball deflect off an opponent's shin. What is Devon's most effective next move?",
      choices: [
        "Mark the nearest open opponent right away so the throw-in cannot start an easy attack",
        "Follow the referee along the touchline insisting on an instant replay review",
        "Kick the ball away from the sideline so the opponent loses momentum",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "During a wheelchair basketball unit, two players collide near the key and the official calls a blocking foul on Sofia's team. Sofia wants clarity on how much lane space defenders must give. Which action fits the agreed protocol?",
      choices: [
        "Stop rolling back on defense and demand the official demonstrate the rule mid-possession",
        "Complete the defensive possession, then have the captain ask the official at the dead ball",
        "Tell the opposing ball-handler to ignore the call and replay the previous pass",
      ],
      correct: 1,
      rubric: {
        what: "Selects immediate game-flow acceptance and the agreed respectful channel for clarifying calls",
        notYet: "Chooses arguing during live play, stalling restarts, or confronting officials outside the agreed channel.",
        partly: "Recognizes that shouting disrupts play, yet delays returning to position until the call is debated.",
        yes: "Maintains play immediately after a call and routes rule questions calmly through the agreed dead-ball channel.",
      },
    },
  },

  "aivo.physical-education.6.build-coping-menu": {
    materials: "a five-slot coping menu card, private reflection log template, highlighter pens, and strategy icon cards",
    stimulus:
      "Sample 5-Slot Personal Coping Menu Framework — Each learner chooses five realistic tools across different settings (classroom, hallway, gym, home) and keeps private notes on which tool actually helped in a given moment. Personal feelings and tool preferences are private and never scored as right or wrong.",
    teach:
      "A personal coping menu works like a realistic toolkit of five concrete strategies you can actually reach for when pressure climbs—not just a generic poster list. Building a useful menu means picking five varied options that fit real school and home moments, such as paced breathing, stepping to get water, sketching in a margin, stretching shoulders while seated, or texting a parent after school. Keeping brief private check-ins on which tool you actually used—and how your body felt afterward—shows which options truly help in different situations.",
    guided: {
      prompt:
        "Tessa wants a five-strategy coping menu she can use during busy school days. Right now four of her five slots require going home to take a nap or play a console game. How should she strengthen her menu?",
      choices: [
        "Keep all five home-only options and skip tracking how they work during class",
        "Copy a friend's exact list even if those activities do not feel comfortable to her",
        "Swap in realistic school-day tools like boxed breathing, a brief stretch, or a quiet note",
      ],
      correct: 2,
      hint: "A workable menu includes strategies you can actually access in the places stress shows up.",
    },
    practice: {
      prompt:
        "After two weeks of private coping-menu notes, Marcus notices that counting slow exhales helped before math quizzes, whereas squeezing a desk ball worked better during noisy gym transitions. What does his tracking show?",
      choices: [
        "Different situations match different tools, so keeping varied options on the menu is useful",
        "He must delete every tool except one because a coping menu can only have a single winner",
        "Tracking notes are unnecessary because every strategy should feel identical in every setting",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each coping-menu tool to the school or home setting where a student can realistically use it.",
      pairs: [
        ["Silent 4-count exhale while keeping eyes on a desk card", "During an in-class quiz"],
        ["Taking a short seated roll or walk around a quiet track loop", "During a PE reset break"],
        ["Listening to a favorite calm playlist with headphones", "After school at home"],
        ["Writing three lines in a private notebook before speaking", "During study hall"],
      ],
    },
    check: {
      prompt:
        "Why is tracking which coping strategies you actually use—rather than just listing five ideas once—the key step in building a personal menu?",
      choices: [
        "So a teacher can grade which student has the fewest stressful moments all semester",
        "So you learn from your own real evidence which tools fit and which ones to swap out",
        "So every classmate ends up using the exact same top five strategies by Friday",
      ],
      correct: 1,
    },
    reteach:
      "Think of a coping menu like testing running shoes or wheelchair gloves: an option might sound great on paper, yet feel awkward in the actual moment. Start by choosing five simple tools that work across different places—classroom, locker hallway, activity space, and home. After trying one during a real tight spot, jot a quick private symbol or sentence noting whether it lowered tension even slightly; if a tool sits unused for two weeks, replace it with one you will genuinely try.",
    transfer: {
      setting: "Before a band audition",
      prompt:
        "Nadia is waiting outside the music room before an audition and feels her shoulders tightening. Her menu includes a 20-minute bike ride, slow shoulder drops, humming a warm-up scale, journaling at home, and sipping cool water. Which pair of tools fits this exact hallway moment?",
      choices: [
        "Leaving school for a 20-minute bike ride and writing three pages in her bedroom journal",
        "Ignoring her menu completely because none of her tools can eliminate nerves in one second",
        "Doing slow shoulder drops and taking a small sip of cool water while waiting her turn",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A 6th-grade student reviews a month of private coping-menu notes and sees that two of the five listed strategies were never used once because they took too much setup time. What is the most practical update to make?",
      choices: [
        "Replace those two unused items with quicker, accessible tools and track them over the next week",
        "Leave the unused items on the card permanently so the original list never has to be edited",
        "Stop using the three tools that worked because the whole menu did not score five out of five",
      ],
      correct: 0,
      rubric: {
        what: "Selects a varied five-tool coping menu and revises choices using private real-world usage notes",
        notYet: "Lists inaccessible tools or keeps unused strategies unchanged without connecting tools to real situations.",
        partly: "Names several school-ready coping tools, yet treats all settings identically instead of checking usage notes.",
        yes: "Matches five accessible coping tools to specific settings and updates the menu based on private tracking evidence.",
      },
    },
  },

  "aivo.physical-education.6.deep-short-placement": {
    materials: "a mini-court zone diagram card, foam paddles or racquets, shuttlecocks or soft balls, and floor zone tape",
    teach:
      "In net games like badminton, pickleball, seated volleyball, and table tennis, hitting every shot to the middle makes an opponent's job easy because they barely have to move. Alternating deep shots near the baseline with short drop shots near the net forces your opponent to travel forward and backward, opening unguarded court space on the next ball. Watch where your opponent stands before contact: when they camp close to the net, send a high deep clear over them; when they retreat to the back line, place a gentle short shot just over the tape.",
    guided: {
      prompt:
        "During a pickleball rally, Andre notices his opponent has stepped all the way back behind the baseline waiting for another hard drive. Which placement creates the biggest spatial challenge?",
      choices: [
        "Another hard drive straight into the middle of the opponent's paddle",
        "A soft, controlled short shot that drops cleanly into the open front zone",
        "A wild overhead smash aimed out past the side fence",
      ],
      correct: 1,
      hint: "Aim for the court depth the opponent has left uncovered—near the net when they stand deep.",
    },
    practice: {
      prompt:
        "In a badminton doubles drill, both opponents crowd near the front service line expecting short taps. Where should Priya aim her next shot to push them out of position?",
      choices: [
        "A soft tap right between their front shoes where both racquets are waiting",
        "A low drive directly into the center of the net tape",
        "A high, deep clear toward the back corners behind both players",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each opponent court position in a net game to the shot placement that opens space.",
      pairs: [
        ["Opponent hugs the net after a short return", "Deep clear toward the back line"],
        ["Opponent retreats behind the baseline", "Soft short drop just over the net"],
        ["Opponent shifts far left to cover the sideline", "Cross-court shot into the open right zone"],
        ["Opponent stays centered at mid-court after a serve", "Deep corner push to force a stretch"],
      ],
    },
    check: {
      prompt:
        "Why does combining a deep shot followed by a short shot work better than repeating the same deep shot five times in a row?",
      choices: [
        "Changing depth forces the opponent to recover forward and backward, creating open court on the next hit",
        "Repeating deep shots is illegal after two consecutive hits in middle-school net games",
        "Short shots automatically count for double points even if they land outside the boundary",
      ],
      correct: 0,
    },
    reteach:
      "Imagine your opponent's court split into two simple strips: the Front Kitchen near the net and the Back Alley near the baseline. Before your paddle, hand, or seated volley contacts the ball, take a quick glance at which strip is empty. Sending one ball deep pulls the opponent backward; then the Front Kitchen opens wide for a soft touch—just as a short ball pulls them forward so the Back Alley opens behind them. Control and placement beat brute force every time.",
    transfer: {
      setting: "Adapted seated volleyball rally",
      prompt:
        "In a seated volleyball rally, the defending pair scoots close to the net to block a spike. Malik sees wide-open floor behind them near the end line. Which play uses depth placement effectively?",
      choices: [
        "Hammer the ball straight into the blockers' raised forearms",
        "Arc a controlled deep push over the blockers' reach into the open back zone",
        "Bounce the ball straight down on his own side of the net",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "During a table-tennis rally, Chloe sends two deep pushes that force her opponent two steps back from the table edge. What shot completes a two-step deep-short sequence?",
      choices: [
        "A third identical deep push straight to the opponent's strongest forehand",
        "Swinging as hard as possible without aiming at either half of the table",
        "A gentle short drop that bounces softly near the net while the opponent is still back",
      ],
      correct: 2,
      rubric: {
        what: "Selects deep or short net-game shot placements opposite an opponent's court position to open space",
        notYet: "Targets the zone where the opponent is already waiting or relies on power without reading court depth.",
        partly: "Identifies open front or back zones in isolation, yet does not connect consecutive deep-and-short shots.",
        yes: "Reads opponent depth and selects contrasting deep and short placements to move the opponent out of position.",
      },
    },
  },

  "aivo.physical-education.6.describe-week-fitt": {
    materials: "a FITT breakdown reference chart, weekly movement-log cards, and color-coded sorting chips",
    stimulus:
      "FITT Framework Reference — Frequency: how many days per week | Intensity: how hard the effort feels (light, moderate, vigorous) | Time: how many minutes per session | Type: the specific mode of activity (walking, wheelchair track pushing, swimming, dance, cycling, strength circuits).",
    teach:
      "The FITT principle gives athletes and everyday movers a clear four-part language for describing any week of physical activity. Frequency tells how many days per week you moved; Intensity describes how hard the effort felt, such as light, moderate, or vigorous; Time records the duration of each session in minutes; and Type names the specific activity mode, like brisk walking, wheelchair basketball, swimming, or seated resistance bands. Breaking a week into these four separate pieces lets you see the whole pattern clearly before ever trying to adjust it.",
    guided: {
      prompt:
        "Elena logs: 'I swam laps at a moderate pace for 30 minutes on Monday, Wednesday, and Friday.' Which FITT part does 'Monday, Wednesday, and Friday (3 days per week)' represent?",
      choices: [
        "Frequency",
        "Intensity",
        "Type",
      ],
      correct: 0,
      hint: "Count how often the activity happened across the seven-day week.",
    },
    practice: {
      prompt:
        "Devon writes in his activity journal: 'Wheeled the neighborhood trail at a vigorous push where talking in full sentences felt tough, for 25 minutes on 4 days.' Which detail identifies the Intensity component?",
      choices: [
        "Four days during the activity week",
        "Vigorous push where talking felt tough",
        "Wheeling along the neighborhood trail",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each detail from a 6th-grade weekly activity summary to its exact FITT category.",
      pairs: [
        ["Five days this week", "Frequency"],
        ["Moderate pace with steady breathing", "Intensity"],
        ["35 minutes per session", "Time"],
        ["Seated rowing and badminton drills", "Type"],
      ],
    },
    check: {
      prompt:
        "Sam wrote only 'Played soccer this week' on an activity log. Which FITT components are still missing from that description?",
      choices: [
        "Only Type is missing because soccer does not count as an activity mode",
        "Only Time is missing because soccer always has the same weekly frequency",
        "Frequency, Intensity, and Time are all missing from the entry",
      ],
      correct: 2,
    },
    reteach:
      "Use four quick questions to sort any activity description without mixing up the letters: F asks 'How many days?' (Frequency), I asks 'How hard did it feel?' (Intensity), T-one asks 'How many minutes?' (Time), and T-two asks 'Which kind of movement?' (Type). Watch out for the two T words: Time is always a length of minutes or hours, while Type is the activity name itself, such as cycling, yoga, or adaptive floor hockey.",
    transfer: {
      setting: "After-school dance club log",
      prompt:
        "Liam attends dance club every Tuesday and Thursday for 45 minutes of moderate-to-vigorous choreography. Which entry accurately labels all four FITT parts for his club week?",
      choices: [
        "Frequency: 2 days/week; Intensity: moderate to vigorous; Time: 45 minutes; Type: dance choreography",
        "Frequency: 45 minutes; Intensity: dance choreography; Time: 2 days/week; Type: moderate",
        "Frequency: dance; Intensity: 2 days/week; Time: vigorous; Type: 45 minutes",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A student describes her week: 'Four days of seated resistance-band circuits for 20 minutes at a moderate effort, plus two days of brisk dog walking for 30 minutes.' Which statement accurately distinguishes Time from Type in her log?",
      choices: [
        "Time is four days and two days, while Type is moderate effort",
        "Time is 20 minutes and 30 minutes, while Type is resistance-band circuits and brisk walking",
        "Time is resistance-band circuits, while Type is 20 minutes and 30 minutes",
      ],
      correct: 1,
      rubric: {
        what: "Categorizes weekly physical activity details accurately into Frequency, Intensity, Time, and Type",
        notYet: "Swaps Frequency with Time or mixes up Type and Intensity when reading a weekly movement log.",
        partly: "Identifies two or three FITT parts accurately, yet still conflates the two T categories (Time and Type).",
        yes: "Maps every weekly activity detail to its exact FITT component and spots missing elements in incomplete logs.",
      },
    },
  },

  "aivo.physical-education.6.explain-energy-nutrients": {
    materials: "a macronutrient role chart, culturally diverse meal photo cards, and nutrient-function matching tiles",
    teach:
      "Food supplies three energy-providing macronutrients—carbohydrates, protein, and fat—and each plays a distinct job in supporting movement and adolescent growth. Carbohydrates from foods like rice, oats, tortillas, fruit, and whole-grain bread break down into glucose, the body's most ready fuel for working muscles and brain focus. Protein from beans, tofu, eggs, fish, yogurt, poultry, or lentils provides amino acids that build and repair muscles, skin, and tissues as you grow. Dietary fats from olive oil, avocado, nuts, seeds, and fish supply concentrated long-term energy, insulate organs, and help your body absorb key vitamins.",
    guided: {
      prompt:
        "Before an afternoon soccer practice, Maya eats brown rice, black beans, and sliced avocado. Which macronutrient in the rice provides her muscles' most ready source of quick-access energy?",
      choices: [
        "Protein for breaking down vitamin D",
        "Dietary fat for building tooth enamel",
        "Carbohydrates that supply accessible glucose fuel",
      ],
      correct: 2,
      hint: "Look for the macronutrient in grains and fruit that supplies primary fuel for active muscles and brain focus.",
    },
    practice: {
      prompt:
        "After a week of growing taller and completing adaptive strength stations, why does a 6th-grade student need regular sources of protein such as lentils, eggs, tofu, or chicken?",
      choices: [
        "Protein supplies building blocks that repair working muscles and support growing tissues",
        "Protein replaces the need to drink water during physical education class",
        "Protein is the only nutrient in food that contains any food energy at all",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each macronutrient job to the nutrient primarily responsible for that role in the body.",
      pairs: [
        ["Primary ready energy for moving muscles and classroom focus", "Carbohydrates"],
        ["Building and repairing muscle fibers and growing body tissues", "Protein"],
        ["Helping absorb fat-soluble vitamins and supplying sustained energy", "Fat"],
        ["Found richly in beans, tofu, fish, eggs, and Greek yogurt", "Protein"],
      ],
    },
    check: {
      prompt:
        "A classmate claims students should eliminate all fat from meals to stay healthy. Based on nutrition science, what is accurate about dietary fat?",
      choices: [
        "Eliminating all fat from meals helps the body absorb vitamins A, D, E, and K faster",
        "Healthy fats from nuts, seeds, olive oil, and fish aid vitamin absorption and steady energy",
        "Dietary fat converts directly into muscle-repair fibers more effectively than protein does",
      ],
      correct: 1,
    },
    reteach:
      "Think of a balanced meal as a three-person crew working together rather than 'good' versus 'bad' foods. Carbohydrates are the fuel crew keeping your legs, arms, and brain powered right now. Protein is the repair-and-build crew patching muscles after activity and supporting adolescent growth. Fats are the steady-reserve and delivery crew storing long-lasting energy and carrying vitamins your body cannot absorb without fat—so meals work best when all three show up across your day.",
    transfer: {
      setting: "School cafeteria lunch tray",
      prompt:
        "At lunch, Omar builds a tray with a whole-wheat pita, hummus made from chickpeas and sesame tahini, grilled chicken strips, and orange slices. How do these foods cover all three energy nutrients?",
      choices: [
        "Only the orange slices provide carbohydrates, protein, and fat all by themselves",
        "Hummus provides zero nutrients while pita supplies only dietary fat",
        "Pita and oranges supply carbohydrates, chicken and chickpeas supply protein, and tahini supplies healthy fat",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A 6th-grade health poster asks students to explain how carbohydrates, protein, and fat each help an active middle schooler. Which summary gets all three jobs right?",
      choices: [
        "Carbohydrates provide ready energy, protein builds and repairs tissues, and fat aids vitamin absorption and lasting energy",
        "Carbohydrates build bones, protein provides zero energy, and fat should be removed from adolescent diets",
        "Carbohydrates repair torn muscle fibers, fat cools skin temperature, and protein only powers short sprints",
      ],
      correct: 0,
      rubric: {
        what: "Explains the distinct roles of carbohydrates, protein, and fat in supporting activity and adolescent growth",
        notYet: "Confuses macronutrient functions or claims one macronutrient (such as fat or carbs) should be eliminated.",
        partly: "Accurately names one or two macronutrient roles, yet blends protein's repair job with carbohydrate energy.",
        yes: "Distinguishes ready energy (carbohydrates), tissue repair and growth (protein), and vitamin absorption/sustained energy (fat) using real food examples.",
      },
    },
  },

  "aivo.physical-education.6.fit-protective-gear": {
    materials: "a gear-fit checklist poster, sample helmet, shin guards, wrist guards, mouthguard case, and visual cue cards",
    teach:
      "Protective gear only lowers injury risk when you match the equipment to the specific activity and check its fit cues before play begins. A bike or skate helmet should sit level—about two fingers above your eyebrows—with side straps forming a snug V under each ear and a chin strap tight enough that only one or two fingers slide underneath. Shin guards belong tucked securely over the front shinbone from just below the knee to above the ankle, and a mouthguard should stay seated comfortably over the upper teeth without blocking normal breathing.",
    guided: {
      prompt:
        "Before rolling onto the neighborhood bike path, Leo tilts his helmet far back so his entire forehead is bare and leaves the chin strap dangling loosely. Which fit adjustment protects him properly?",
      choices: [
        "Slide the helmet even farther back so it rests on the neck while keeping the strap unbuckled",
        "Level the helmet two fingers above the eyebrows, center the V-straps under the ears, and snug the chin strap",
        "Remove the inner foam pads so the shell spins freely when he turns his head",
      ],
      correct: 1,
      hint: "A properly fitted helmet covers the forehead evenly and stays stable when you nod.",
    },
    practice: {
      prompt:
        "Ari is joining a middle-school soccer scrimmage and grabs a pair of hockey elbow pads instead of shin guards. Why is selecting activity-specific protective gear important?",
      choices: [
        "Any piece of foam worn anywhere on the body protects the lower legs equally well",
        "Soccer players only need protective gear during championship tournaments, never scrimmages",
        "Each sport carries distinct impact zones, so shin guards specifically shield the front lower leg from kicks",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each protective gear item to its key pre-activity fit check.",
      pairs: [
        ["Cycling or skateboarding helmet", "Sits level two fingers above brows with snug V-straps"],
        ["Soccer shin guards", "Covers front shinbone cleanly under socks without sliding"],
        ["Sports mouthguard", "Holds securely on upper teeth while allowing easy breathing"],
        ["Racquetball or floor-hockey eye guards", "Sits snugly over brow and cheekbones with clear lenses"],
      ],
    },
    check: {
      prompt:
        "During a warm-up check, Maya shakes her head gently and her helmet slides sideways over one eye. What does that fit check tell her to do before riding?",
      choices: [
        "Tighten the sizing dial and adjust the straps until the helmet stays level during a gentle head shake",
        "Start riding anyway and hold the brim steady with one hand on hills",
        "Trade for a larger helmet shell so air circulates around the temples",
      ],
      correct: 0,
    },
    reteach:
      "Run a quick 3-check routine before any wheeled, contact, or striking activity: Right Gear, Right Spot, Snug Check. First, match the gear to the real impact risk—helmet and wrist guards for skating, shin guards for soccer, eye guards for racquet sports, or padded gloves for wheelchair court sports. Next, place the piece squarely over the bone or joint it protects. Finally, test that it stays put when you nod, bend, or breathe naturally without pinching or slipping.",
    transfer: {
      setting: "Community skatepark ramp session",
      prompt:
        "Devon is packing for an afternoon adaptive skateboarding session at the local park. Which gear set and fit check prepares him best before dropping in?",
      choices: [
        "A baseball cap and loose soccer shin guards worn over sneakers",
        "A level, snug multi-sport helmet plus fitted wrist, elbow, and knee pads secured firmly",
        "A cracked hand-me-down helmet with a broken buckle because the pads cover the rest",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Before a 6th-grade floor hockey game, Coach Vega asks players to inspect protective eye guards and mouthguards. Which inspection catches a safety issue that must be fixed before face-off?",
      choices: [
        "The mouthguard sits cleanly over the upper teeth and lets the player breathe through the nose and mouth",
        "The eye guards rest securely on the bridge of the nose with an adjusted back strap",
        "A teammate's eye-guard lens is cracked and the strap slips down below the nose",
      ],
      correct: 2,
      rubric: {
        what: "Matches protective equipment to activity impact zones and applies concrete pre-play fit cues",
        notYet: "Accepts tilted helmets, cracked gear, or mismatched equipment without checking stability and coverage.",
        partly: "Chooses appropriate gear for the sport, yet overlooks one fit cue such as strap tension or forehead level.",
        yes: "Selects activity-specific protective gear and verifies level placement, coverage, and secure fit before starting.",
      },
    },
  },

  "aivo.physical-education.6.log-sixty-minutes": {
    materials: "a seven-day activity log sheet, youth movement-guideline card, calculator or number strip, and check stickers",
    stimulus:
      "Youth Activity Reference Guideline (HHS/CDC): School-age youth benefit from accumulating at least 60 minutes per day of moderate-to-vigorous physical activity across the day. All accessible movement blocks—walking, wheeling, PE games, dance, swimming, or seated cardio—add together, and any lower-minute day is simply neutral information for planning.",
    teach:
      "Meeting the 60-minutes-a-day youth movement guideline does not require one nonstop hour of running. Short movement blocks across your whole day—such as a 15-minute morning walk or wheelchair commute, 25 minutes of active PE games, and 20 minutes of after-school dance or seated cardio—add straight together to reach 60 minutes. Keeping an honest one-week activity log lets you total each day's blocks, mark which days met the 60-minute reference, and spot realistic open windows on busier days without judging yourself.",
    guided: {
      prompt:
        "On Tuesday, Malik logs 20 minutes of rolling to school, 25 minutes of PE invasion games, and 15 minutes of evening stretch-and-dance cardio. How does his Tuesday total compare with the 60-minute reference?",
      choices: [
        "It totals 60 minutes and meets the daily reference guideline",
        "It totals 45 minutes and falls 15 minutes short of the guideline",
        "It does not count because the movement happened in three separate blocks",
      ],
      correct: 0,
      hint: "Add all three movement blocks together: 20 + 25 + 15.",
    },
    practice: {
      prompt:
        "Look at Hana's four-day log: Monday (35 min + 20 min), Tuesday (30 min + 35 min), Wednesday (20 min + 25 min + 15 min), Thursday (40 min + 10 min). Which days met the 60-minute daily guideline?",
      choices: [
        "Monday and Thursday only",
        "Tuesday and Wednesday",
        "All four days met 60 minutes",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each day's logged movement blocks to the accurate total and comparison with the 60-minute guideline.",
      pairs: [
        ["15 min walk + 30 min adaptive hoops + 20 min dance", "65 min — meets 60-min guideline"],
        ["20 min PE + 25 min trail wheeling", "45 min — 15 min below guideline"],
        ["30 min swim + 30 min seated cardio circuit", "60 min — meets 60-min guideline"],
        ["10 min active break + 25 min bike ride", "35 min — 25 min below guideline"],
      ],
    },
    check: {
      prompt:
        "On Thursday, Mateo logged 45 minutes total because of a long dentist appointment after school. What is the healthiest way to read that log entry?",
      choices: [
        "Erase the whole week's log because missing one day ruins the other six days",
        "Force himself to do double workouts late at night even while exhausted",
        "Mark Thursday neutrally as 45 minutes and note that busy schedules vary across a week",
      ],
      correct: 2,
    },
    reteach:
      "Reading an activity log is straightforward addition plus calm observation. Step one: list every moderate-to-vigorous movement block for that day—walking, wheeling, PE, recess, sports, active chores, or seated circuits—and add the minutes carefully. Step two: compare that sum against the 60-minute benchmark with a simple check mark or gap number (like '50 min, 10 below'). Remember that a log is a planning dashboard, never a moral grade on your body.",
    transfer: {
      setting: "Weekend family park schedule",
      prompt:
        "By Saturday afternoon, Sofia has logged 25 minutes of park wheelchair laps and 20 minutes of lawn-game play. How many more minutes of moderate activity would bring Saturday to the 60-minute guideline?",
      choices: [
        "15 additional minutes of moderate activity",
        "35 additional minutes of moderate activity",
        "0 additional minutes because she already reached 65 minutes",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "An anonymous 5-day log reads: Mon 65 min, Tue 45 min, Wed 60 min, Thu 50 min, Fri 70 min. Which interpretation accurately compares the week with the 60-minute daily guideline?",
      choices: [
        "Only two days met the guideline because 60 minutes does not count unless it exceeds 60",
        "Three of the five days met the 60-minute reference, while Tue and Thu show 10-to-15-minute gaps",
        "The student averaged under 40 minutes per day and failed the weekly fitness requirement",
      ],
      correct: 1,
      rubric: {
        what: "Sums daily movement blocks accurately and compares each day neutrally against the 60-minute youth guideline",
        notYet: "Miscalculates block sums, dismisses split sessions, or attaches judgmental labels to lower-minute days.",
        partly: "Adds single-day blocks accurately, yet misses whether exactly 60 minutes satisfies the guideline.",
        yes: "Totals multi-block days accurately, identifies every day meeting 60 minutes, and interprets shortfalls neutrally.",
      },
    },
  },

  "aivo.physical-education.6.move-off-ball": {
    materials: "a magnetic tactical whiteboard, cones for lane grids, pinnies, and court-space cue cards",
    teach:
      "In invasion games like soccer, basketball, ultimate disc, and wheelchair handball, you spend most of the match without the ball—and those off-ball seconds decide whether your team keeps possession. Standing straight behind a defender hides you from the ball-handler and closes the passing lane. Moving at an angle into open space—forming a triangle with the passer and another teammate—creates a clear visual line so the ball-handler has an immediate, safe target.",
    guided: {
      prompt:
        "Maya holds the basketball at the top of the key while a defender stands directly between her and her teammate Kevin on the right wing. What off-ball move should Kevin make?",
      choices: [
        "Stay parked behind the defender and wave both hands in the air",
        "Sprint straight toward Maya until both players collide in the same spot",
        "Cut sharply at an angle toward the open sideline to establish a clear passing lane",
      ],
      correct: 2,
      hint: "Move out from behind the defender's shadow so the passer can see an unobstructed straight line to you.",
    },
    practice: {
      prompt:
        "During 4v4 floor hockey, three offensive players crowd tightly inside the same small corner near the ball-carrier. Why does this hurt their offense?",
      choices: [
        "Bunching allows one or two defenders to block every passing lane at once",
        "Rules require all four teammates to stay within three feet of the puck",
        "Spreading into wide lanes makes it illegal to shoot toward the goal",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each off-ball player movement in an invasion game to its tactical effect on the passing lane.",
      pairs: [
        ["Cutting diagonally away from a defender's back", "Opens a clear passing lane"],
        ["Standing directly behind an opponent", "Blocks the passer's sightline"],
        ["Spreading wide to form a triangle with the ball-handler", "Creates two passing options"],
        ["Bunching shoulder-to-shoulder next to the ball-carrier", "Crowds space for the defense"],
      ],
    },
    check: {
      prompt:
        "In a wheelchair invasion game, Leo wheels out to the open left wing while his teammate dribbles up the middle. Why is Leo's off-ball positioning helpful even if he does not receive the pass?",
      choices: [
        "It lets Leo rest near the sideline away from the rest of the game",
        "It stretches a defender toward the wing, keeping the middle lane wider for teammates",
        "It guarantees the referee will stop the clock for an automatic free throw",
      ],
      correct: 1,
    },
    reteach:
      "Use the 'Flashlight Test' to check your off-ball position. Imagine the ball-handler shines a flashlight straight toward you: if a defender's chest or chair sits inside that beam, the lane is closed. Take two or three purposeful steps or wheel pushes to either side—front-cut, back-cut, or fade to the wide support angle—until the flashlight beam reaches you cleanly with space to receive.",
    transfer: {
      setting: "Middle-school ultimate disc scrimmage",
      prompt:
        "Elena catches the disc near midfield and faces a defender blocking the straight-ahead lane. Teammate Priya is guarded tightly downfield. Which off-ball cut gives Elena an open target?",
      choices: [
        "Priya stands still directly behind her defender waiting for a long prayer throw",
        "Priya jogs behind Elena's back out of Elena's field of view",
        "Priya fakes deep and cuts diagonally into the open right-side lane facing Elena",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "In a 3v3 soccer drill, the ball-carrier is trapped near the right touchline by one defender while two teammates stand lined up behind the second defender. What off-ball adjustment solves the trap?",
      choices: [
        "One teammate drops to a wide support angle and the other cuts diagonally into open central space",
        "Both teammates remain lined up behind the defender and shout louder for the ball",
        "Both teammates run directly into the corner next to the trapped ball-carrier",
      ],
      correct: 0,
      rubric: {
        what: "Selects angled off-ball cuts and triangle spacing that open unobstructed passing lanes in invasion games",
        notYet: "Keeps off-ball players hidden behind defenders or bunched tightly beside the ball-carrier.",
        partly: "Moves away from the defender once prompted, yet forgets to maintain triangle spacing across teammates.",
        yes: "Uses angled cuts and wide support positions to clear defenders' sightlines and create multiple passing lanes.",
      },
    },
  },

  "aivo.physical-education.6.pass-receive-moving": {
    materials: "foam soccer balls or basketballs, two parallel cone corridors, target mats, and visual lead-pass cue cards",
    teach:
      "When a teammate is running or rolling down an open lane, passing to the spot where they stood a second ago forces them to brake, twist backward, and lose momentum. Leading a receiver means aiming slightly ahead into the open space along their path so the ball and receiver arrive together in stride. As the receiver, showing a target hand or open foot, tracking the ball into your hands or instep, and cushioning the impact keeps possession smooth without stopping play—with live execution always observed by a PE educator using standing or seated options.",
    guided: {
      prompt:
        "Devon is wheeling steadily up the right lane during a transition drill while Nadia prepares a chest pass from mid-court. Where should Nadia aim the pass?",
      choices: [
        "Slightly behind Devon's rear wheels so he has to stop and reverse",
        "Two steps ahead along Devon's open lane so he collects it cleanly in motion",
        "High off the ceiling rafters so everyone gathers underneath",
      ],
      correct: 1,
      hint: "Aim for where a moving teammate will be when the pass arrives, not where they just left.",
    },
    practice: {
      prompt:
        "During a moving soccer give-and-go, Omar receives a crisp ground pass while jogging forward. Which receiving technique keeps his forward momentum without letting the ball bounce away?",
      choices: [
        "Stiffening his ankle like a brick wall so the ball rebounds five yards backward",
        "Stopping dead with both feet planted before touching the ball",
        "Cushioning the ball gently with the inside of his foot in the direction of his next stride",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each pass-and-receive cue to whether it belongs to the passer leading into space or the receiver absorbing the ball.",
      pairs: [
        ["Aim two steps ahead into the open corridor", "Passer cue"],
        ["Give a soft receiving cushion to absorb momentum", "Receiver cue"],
        ["Match pass weight to the teammate's travel pace", "Passer cue"],
        ["Show an early target hand or open body angle while moving", "Receiver cue"],
      ],
    },
    check: {
      prompt:
        "Why does a pass that travels too hard out of reach ahead of a moving receiver break down the play just as much as a pass thrown behind them?",
      choices: [
        "Matching pass weight to the receiver's travel pace is necessary so ball and player meet inside the lane",
        "Hard passes automatically lose possession even if the receiver catches them cleanly",
        "Receivers are not allowed to move forward once a teammate releases a pass",
      ],
      correct: 0,
    },
    reteach:
      "Think of leading a moving pass like meeting a friend on a moving sidewalk: you look at their path, judge their steady speed, and place the ball smoothly onto the open tile right in front of them. Both roles share the work—the passer reads pace and sends a firm, catchable pass ahead of the receiver, while the receiver keeps eyes on the ball, softens hands or feet on contact, and carries straight into the next stride or wheel push.",
    transfer: {
      setting: "Small-sided team handball game",
      prompt:
        "Priya cuts smoothly down the left wing with a step on her defender while Sofia dribbles across the center line. Which pass-and-receive sequence keeps the attack flowing?",
      choices: [
        "Sofia throws at Priya's heels, forcing Priya to spin around and lose her open step",
        "Sofia leads the pass just in front of Priya's stride, and Priya cushions the catch into her next step",
        "Sofia waits until Priya stops running completely near the corner flag before tossing a lob",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "In a 6th-grade PE partner drill, an educator watches two pairs practice passing on the move. Pair A passes behind the cutter's hip so the cutter halts each time; Pair B leads two steps into the open lane and cushions the ball in stride. What distinguishes Pair B's execution?",
      choices: [
        "Pair B threw the ball as hard as possible without checking the cutter's pace",
        "Pair B stayed completely stationary so neither player had to judge timing",
        "Pair B matched pass placement and soft reception to the receiver's forward movement into space",
      ],
      correct: 2,
      rubric: {
        what: "Identifies lead-pass placement, pass weight, and cushioned reception that preserve momentum on the move",
        notYet: "Aims passes directly at a moving teammate's prior spot or uses rigid contact that stalls play.",
        partly: "Aims ahead of the receiver, yet overlooks matching pass weight or cushioning reception in stride.",
        yes: "Selects accurate lead placement matched to travel pace and soft reception cues that keep movement continuous.",
      },
    },
  },

  "aivo.physical-education.6.plan-morning-fuel": {
    materials: "a morning-schedule timeline card, quick-breakfast mix-and-match food cards, and hydration reminder tags",
    teach:
      "After sleeping all night, your brain and muscles have gone eight to twelve hours without fresh fuel. Skipping morning food entirely can leave blood glucose dipping by mid-morning, which often shows up as sluggish energy, irritability, headaches, or trouble focusing during class and PE. Planning a realistic morning option does not mean cooking an elaborate feast—even a portable pairing of carbohydrates plus a bit of protein or healthy fat, like a banana with peanut butter, yogurt with oats, leftover rice and egg, or school breakfast, fits tight schedules and diverse family budgets.",
    guided: {
      prompt:
        "Jordan catches a 7:15 a.m. bus and often skips breakfast because there is no time to cook eggs on the stove. By third-period PE, Jordan feels lightheaded and drained. Which realistic plan solves the schedule crunch?",
      choices: [
        "Prep a grab-and-go whole-grain tortilla with peanut butter or grab school breakfast at arrival",
        "Skip lunch as well so the body gets used to running without daytime fuel",
        "Drink two cans of sugary soda on the bus and skip all solid food until dinner",
      ],
      correct: 0,
      hint: "Look for a practical, portable food pairing that fits a 7:15 bus without morning cooking.",
    },
    practice: {
      prompt:
        "Why might a 6th grader who skips breakfast every morning notice sharper fatigue and harder concentration during second-period math and PE?",
      choices: [
        "Sleeping overnight completely stops the digestive system from working before noon",
        "Going ten or more hours without refueling leaves low ready glucose for both brain focus and active muscles",
        "Skipping breakfast makes muscles grow twice as fast during morning gym warm-ups",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each busy-morning constraint to a realistic, balanced morning fuel option.",
      pairs: [
        ["Only three minutes before the school bus arrives", "Grab-and-go apple with string cheese or nut-butter pack"],
        ["Not hungry right upon waking at 6:45 a.m.", "Pack school breakfast or trail mix to eat before first bell"],
        ["Prefers savory, warm leftovers over sweet cereals", "Reheated rice and beans or rolled egg-and-cheese wrap"],
        ["Needs a dairy-free quick option at home", "Oatmeal cup with soy milk and banana slices"],
      ],
    },
    check: {
      prompt:
        "Maya wakes up with zero appetite at 6:30 a.m. but gets hungry halfway through first period. Which strategy respects her body's cues while still preventing a mid-morning energy crash?",
      choices: [
        "Force down a heavy cooked platter at 6:30 even if her stomach feels queasy",
        "Skip food and water completely at school until she gets home at 3:30 p.m.",
        "Sip water early and eat a light planned snack or school breakfast once hungry",
      ],
      correct: 2,
    },
    reteach:
      "Morning fuel is about practicality, not perfection or a single 'correct' breakfast menu. Any culturally familiar food you enjoy works—whether overnight oats, congee, a bean-and-cheese burrito, toast with sunflower-seed butter, or the free school cafeteria breakfast. Prep one piece the night before (set out a bowl, pack a portable snack, or check the school breakfast window) so your brain and muscles start the school day fueled even on the busiest mornings.",
    transfer: {
      setting: "Early Saturday tournament morning",
      prompt:
        "Liam has an 8:00 a.m. adaptive track meet 30 minutes across town and wakes up at 7:00 a.m. Which morning plan gives steady energy without weighing down his stomach?",
      choices: [
        "Eat a light carb-plus-protein option like toast with banana and yogurt at 7:10 a.m. and sip water",
        "Skip food entirely before the meet so he runs on an empty stomach until afternoon",
        "Wait until five minutes before his event and eat a huge greasy platter right at the starting line",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A 6th-grade student explains why skipping morning meals affects their school day and designs a realistic weekday option. Which plan meets both parts accurately?",
      choices: [
        "Skipping meals boosts focus, so the best option is plain iced coffee with no food",
        "Skipping meals can lower morning energy and concentration, so prepping overnight oats or using school breakfast keeps fuel steady",
        "Skipping meals only affects athletes who play varsity sports, so middle schoolers only need dinner",
      ],
      correct: 1,
      rubric: {
        what: "Explains how skipping morning fuel affects energy/focus and plans a realistic, accessible morning option",
        notYet: "Dismisses the effect of skipped meals or designs an unrealistic plan that clashes with the morning schedule.",
        partly: "Names a realistic breakfast food, yet does not connect morning refueling to daytime energy and focus.",
        yes: "Links overnight fasting to mid-morning energy/focus dips and builds a realistic, schedule-friendly morning option.",
      },
    },
  },

  "aivo.physical-education.6.practice-without-supervision": {
    materials: "laminated station-task cards, visual sequence checklists, cones, adapted implements, and self-check tokens",
    teach:
      "In middle-school PE, teachers often run five or six skill stations across the gym so every group gets high practice volume—which means your station must run smoothly while the teacher coaches across the room. Independent station practice relies on reading the station card first, setting equipment safely, working through the listed cues at your own steady pace, and rotating cleanly on signal. When you finish a round early, repeating with a self-selected quality cue—not drifting off task or misusing gear—builds real autonomy and keeps everyone safe.",
    guided: {
      prompt:
        "Ari's group arrives at Station 4 (forearm-pass wall targets) while Coach Patel is helping a group at Station 1. Nobody has given a verbal cue yet. What should Ari's group do first?",
      choices: [
        "Sit on the floor and wait silently until Coach Patel walks over to explain everything",
        "Toss the volleyballs across the gym toward friends working at Station 2",
        "Read the Station 4 card together, check spacing and adapted options, and begin the listed reps",
      ],
      correct: 2,
      hint: "The station card contains the setup, safety spacing, and practice steps so groups can start right away.",
    },
    practice: {
      prompt:
        "Halfway through a six-minute station block, Maya finishes the ten baseline wall passes on the card with three minutes left. How does she stay productively on task without direct supervision?",
      choices: [
        "Pick the card's next challenge cue—such as aiming at alternating tape targets—and keep practicing safely",
        "Kick the target cones aside and start an unplanned dodgeball game in the station lane",
        "Leave her station to chat with classmates in the hallway until the rotation chime sounds",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each behavior during unsupervised station work to whether it shows independent responsibility or off-task disruption.",
      pairs: [
        ["Checking the station diagram for safe spacing before starting", "Independent responsibility"],
        ["Returning balls and paddles to the bin before rotating", "Independent responsibility"],
        ["Throwing foam balls at the gym scoreboard while the teacher looks away", "Off-task disruption"],
        ["Switching to the card's seated or modified target option as needed", "Independent responsibility"],
      ],
    },
    check: {
      prompt:
        "Why does staying on task at an unsupervised station benefit the whole PE class, not just one student?",
      choices: [
        "It prevents the teacher from ever having to check on any station during the semester",
        "It keeps equipment lanes safe and frees the teacher to give focused coaching where students need support",
        "It guarantees every student gets exempted from warm-ups the following week",
      ],
      correct: 1,
    },
    reteach:
      "Use the four-word station routine—Read, Set, Practice, Reset—whenever your group rotates to a new spot. Read the task card and visual cues first; Set your space and select standing or seated equipment safely; Practice steadily with your group while checking one form cue; and Reset all gear neatly when the transition chime sounds. Those four habits let you run your own learning like a middle-school athlete even when an adult is across the gym.",
    transfer: {
      setting: "Fitness room circuit rotation",
      prompt:
        "At a resistance-band station, Devon notices one band has a small tear along the edge while the teacher is spotting another group. What is the responsible independent action?",
      choices: [
        "Stretch the torn band anyway and hope it holds through twelve repetitions",
        "Hide the torn band behind a mat and walk away from the station",
        "Set the torn band aside, notify the teacher calmly, and use an intact band or bodyweight option on the card",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Coach Patel checks in after a 15-minute multi-station circuit. Which station log reflects genuine independent practice without direct teacher cueing?",
      choices: [
        "Read the card, verified safe lane spacing, completed both cue rounds at a steady pace, and reset gear neatly",
        "Waited five minutes for the teacher to read the card aloud, then stopped practicing whenever the teacher turned away",
        "Changed the station into an unapproved trick-shot contest that spilled balls into neighboring lanes",
      ],
      correct: 0,
      rubric: {
        what: "Follows station task cards independently, maintains safety spacing, sustains practice, and resets equipment",
        notYet: "Waits passively for adult prompts or repurposes station gear in ways that disrupt nearby lanes.",
        partly: "Starts the station from the card, yet drifts off task once the first round finishes or leaves gear scattered.",
        yes: "Reads station cues independently, sustains safe practice through extensions, and resets equipment cleanly on rotation.",
      },
    },
  },

  "aivo.physical-education.6.read-opponent-body": {
    materials: "stop-action sport photo cards, body-cue highlight strips, mini-court diagram, and prediction response cards",
    teach:
      "Skilled defenders and receivers rarely wait until a ball is already past them to react—they read early clues in an opponent's body setup before release. Where a kicker's plant foot points, how a server's shoulders align, which way a passer's hips and chest open, or how a racquet face tilts all narrow down the most likely direction of the next pass or shot. Reading one clear setup clue gives you an honest head start toward the right lane while still staying balanced enough to adjust if the opponent fakes.",
    guided: {
      prompt:
        "In a 6th-grade soccer game, Sofia prepares to kick from the right wing. Her non-kicking plant foot points sharply across toward the far left post and her shoulders open wide to the left. Where is her pass or shot most likely headed?",
      choices: [
        "Straight backward over her own shoulder toward her own goal",
        "Across the field toward the open left-side lane or far post",
        "Directly vertically straight into the air above the ball",
      ],
      correct: 1,
      hint: "A kicker's plant foot and open hips usually point toward the target lane.",
    },
    practice: {
      prompt:
        "During a badminton rally, Leo raises his racquet high behind his shoulder, turns sideways, and swings with a full upward-to-forward extension rather than dropping the racquet head softly near the net. What shot should his opponent anticipate?",
      choices: [
        "A tiny underhand tap that barely crosses the net tape",
        "A sideways bounce off the gym wall",
        "A deep overhead clear or firm drive toward the back court",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each visible body-position clue to the most reasonable prediction about the opponent's next play.",
      pairs: [
        ["Passer's chest and toes square directly toward the left wing", "Pass angled toward the left wing"],
        ["Pickleball paddle face tilts open upward with a short compact motion", "Soft lob or short drop over the net"],
        ["Wheelchair ball-handler turns chair hips right and raises shooting elbow", "Shot or pass toward the right lane"],
        ["Batter steps open early and pulls front shoulder toward left field", "Hard pull hit toward the left side"],
      ],
    },
    check: {
      prompt:
        "Why should a defender read an opponent's hips and core rather than staring only at the opponent's eyes during an invasion game?",
      choices: [
        "Players can easily look one way as a head fake, while hips and torso must shift toward their true direction",
        "Rules forbid defenders from looking above a ball-handler's shoulders during games",
        "Eyes always look straight at the ground whenever any player passes or shoots",
      ],
      correct: 0,
    },
    reteach:
      "Think of body cues like reading turn signals in traffic. One glance at a single mechanical clue—plant foot direction in soccer, paddle tilt in pickleball, shoulder rotation in volleyball, or torso angle in wheelchair basketball—tells you the highest-probability zone before the ball leaves. Stay balanced in your athletic or seated ready stance as you read that clue so you step or push smoothly into the lane without overcommitting to a fake.",
    transfer: {
      setting: "Neighborhood four-square or handball court",
      prompt:
        "Across the net in four-square, Priya drops her shoulders low, opens her palm flat facing upward, and slows her arm swing just before touching the ball. What should Nadia prepare for?",
      choices: [
        "A hard downward slam aimed straight into the back wall",
        "A gentle high arc or soft drop near the front line of her square",
        "A fast line drive bouncing out behind the baseline",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Watching video clips of a 6th-grade floor hockey drill, Jordan pauses right before the shooter contacts the puck. The shooter's blade face angles sharply right and front shoulder points toward the right corner. Which prediction uses body-position evidence?",
      choices: [
        "The puck will curve sharply to the left corner against the blade angle",
        "No prediction is possible until after the puck hits the back of the net",
        "The puck is most likely directed toward the right corner, so the goalie shifts balanced toward the right side",
      ],
      correct: 2,
      rubric: {
        what: "Uses observable body-setup cues (plant foot, hips, shoulders, implement face) to predict an opponent's next pass or shot",
        notYet: "Guesses randomly or chases head fakes without citing a mechanical body or implement cue.",
        partly: "Notices one body cue after viewing a freeze-frame, yet selects a mismatched target direction.",
        yes: "Reads torso, foot, or implement alignment prior to release and predicts the matching target zone while staying balanced.",
      },
    },
  },

  "aivo.physical-education.6.sort-coping-strategies": {
    materials: "a body-stress-response diagram, coping-strategy sorting cards, and two-column Helpful / Creates-Another-Problem mat",
    teach:
      "When your brain senses a tough challenge—like a surprise pop quiz, a tight game moment, or a peer conflict—your nervous system releases stress hormones that prepare the body to respond. That physiological stress response can raise your heart rate, speed up breathing, tighten neck or jaw muscles, or make your stomach feel knotted. Feeling those signals is completely normal and never wrong; what matters next is choosing coping actions that actually help your body recover rather than choices that give brief escape yet create a bigger problem afterward.",
    guided: {
      prompt:
        "Right before presenting a science project, Mateo notices his palms sweating and heart pounding. Which explanation describes what is happening in his body?",
      choices: [
        "His body's stress response has activated to mobilize energy, which is a normal physical reaction",
        "His heart is broken because healthy middle schoolers never feel nervous before speaking",
        "He caught a sudden cold that only happens when holding poster board",
      ],
      correct: 0,
      hint: "Sweaty palms and a faster heartbeat are classic signs of the body's built-in stress alarm.",
    },
    practice: {
      prompt:
        "After getting frustrated over a missed assignment, Tessa considers staying up until 2:00 a.m. doom-scrolling social feeds versus taking a 15-minute walk and emailing her teacher for clarity. How do those two coping choices compare?",
      choices: [
        "Both options solve the assignment equally well with zero downside",
        "The walk and teacher email help solve the problem, whereas 2:00 a.m. scrolling adds sleep deprivation",
        "Staying up late scrolling is more helpful because it guarantees she forgets about school",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each coping response into whether it helps lower stress safely or creates an additional problem.",
      pairs: [
        ["Paced slow breathing and asking for a five-minute reset", "Helpful coping strategy"],
        ["Throwing equipment or yelling insults at teammates", "Creates another problem"],
        ["Talking with a trusted adult or writing out a step plan", "Helpful coping strategy"],
        ["Skipping meals and isolating completely for days", "Creates another problem"],
      ],
    },
    check: {
      prompt:
        "Why is avoiding a stressful assignment for a full week usually sorted as a harmful coping pattern even though it feels relieving for the first ten minutes?",
      choices: [
        "Because students are never allowed to take any short break while studying",
        "Because stress hormones permanently vanish the moment you close a notebook",
        "Because short-term avoidance lets work pile up and increases stress and consequences later",
      ],
      correct: 2,
    },
    reteach:
      "Test any coping choice with a two-part check: 'How does this help my body settle right now?' and 'What does this leave behind an hour or a day later?' Slow breathing, stretching, drinking water, shooting baskets, drawing, or asking an adult for help lower nervous-system tension without hurting you or others. Choices like snapping at friends, skipping sleep, smashing gear, or bottling everything up may distract you for a moment yet leave fresh trouble behind.",
    transfer: {
      setting: "After a tense locker-room misunderstanding",
      prompt:
        "Omar feels his jaw clenched and cheeks hot after a teammate blamed him unfairly for a lost scrimmage. Which choice cools his stress response without creating new fallout?",
      choices: [
        "Step aside for slow exhales and cool water, then speak calmly with the teammate or coach later",
        "Post an angry rumor about the teammate in the grade group chat that evening",
        "Slam his locker door repeatedly until the latch bends",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A 6th-grade health case study shows Priya experiencing tight shoulders and shallow breathing before tryouts. She compares doing a 3-minute dynamic warm-up plus steady breathing against skipping dinner and staying awake past midnight worrying. Which evaluation is accurate?",
      choices: [
        "Tight shoulders mean she should drop tryouts because stress signals cannot be managed",
        "Tight shoulders show normal stress; warm-up and breathing help, while skipping food and sleep adds harm",
        "Skipping dinner and staying up late clear stress hormones faster than slow breathing exercises",
      ],
      correct: 1,
      rubric: {
        what: "Explains normal physiological stress signals and distinguishes helpful coping choices from strategies that create new problems",
        notYet: "Dismisses normal stress signals as unacceptable or sorts harmful avoidance and aggression as helpful.",
        partly: "Identifies body signs of stress, yet does not evaluate the longer-term consequence of a coping choice.",
        yes: "Explains physical stress reactions neutrally and sorts coping strategies by both immediate relief and later impact.",
      },
    },
  },

  "aivo.physical-education.6.specialized-skill-drill": {
    materials: "sport-specific drill cards (lay-up, forearm pass, push stroke, seated chest-push), cones, and two-cue self-check cards",
    teach:
      "Moving from beginner play to middle-school specialized skills works best when you narrow focus to just two concrete form cues per drill rather than trying to fix ten things at once. For a basketball lay-up (or seated bank shot), focus on soft high glass aim and balanced finish; for a volleyball forearm pass, lock a flat platform and angle shoulders toward the target; for a floor-hockey push stroke, keep the blade on the puck and follow through low toward your teammate. Checking whether those exact two cues show up across repeated trials builds reliable technique—with live physical mastery verified by an authorized PE educator.",
    guided: {
      prompt:
        "During a volleyball forearm-pass drill, Elena's passes keep popping wildly backward over her head because she swings her elbows high above her shoulders. Which two-cue focus fixes the pattern?",
      choices: [
        "Bend elbows sharply inward and punch the ball upward with clenched fists",
        "Close eyes at contact and step sideways out of the passing target lane",
        "Hold a flat angled forearm platform and lift smoothly without swinging high",
      ],
      correct: 2,
      hint: "A steady platform angled toward the target replaces a wild overhead arm swing.",
    },
    practice: {
      prompt:
        "In a floor-hockey push-stroke station, Marcus keeps slapping the ball noisily so it bounces off course instead of gliding cleanly along the gym floor. Which two form cues improve a controlled push stroke?",
      choices: [
        "Start with the blade cradled against the ball and sweep smoothly through low toward the target",
        "Lift the stick blade above shoulder height before striking downward onto the top of the ball",
        "Hold the stick with one hand near the tip and flick wildly without aiming",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each middle-school specialized sport skill to its two consistent form cues.",
      pairs: [
        ["Volleyball forearm pass", "Flat angled platform + controlled shoulder-height lift"],
        ["Floor-hockey push stroke", "Blade starts on puck + low follow-through to target"],
        ["Basketball lay-up or seated bank shot", "Aim at top corner of backboard square + soft fingertip release"],
        ["Badminton underhand serve", "Waist-level contact + smooth forward follow-through"],
      ],
    },
    check: {
      prompt:
        "Why does practicing a specialized skill drill with just two clear form cues work better than juggling eight separate corrections on every try?",
      choices: [
        "Because athletes only ever need two muscles during any sport movement",
        "Because two focused cues let you self-check and repeat consistent mechanics without overload",
        "Because PE rules limit skill drills to exactly two repetitions per class",
      ],
      correct: 1,
    },
    reteach:
      "Pick your chosen skill—lay-up, forearm pass, push stroke, or seated bounce-bank shot—and write its two anchor cues on a small station card before starting. After every three practice tries, pause for five seconds and check honestly: Did Cue 1 show up? Did Cue 2 show up? Adjusting one detail at a time turns shaky early reps into repeatable, confident control whether you practice standing or seated.",
    transfer: {
      setting: "Adaptive gym shooting station",
      prompt:
        "Sofia practices seated bank shots from the right side of the hoop using two cues: 'eyes on the top corner of the backboard square' and 'smooth elbow follow-through.' After three misses short of the rim, how should she use her cues?",
      choices: [
        "Abandon both cues and heave the ball from behind her ear with two palms",
        "Move to a completely different sport after three misses so she never misses again",
        "Keep aiming at the backboard square and add a fuller, smoother follow-through toward the target",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "An authorized PE educator observes 6th graders rehearsing a chosen specialized skill in drills. Which student reflection demonstrates consistent two-cue drill monitoring?",
      choices: [
        "I tracked my flat forearm platform and target shoulder angle across five tries and adjusted when my elbows bent",
        "I hit the ball hard ten times without checking where my arms or shoulders were lined up",
        "I skipped the drill cues because form only matters during championship playoffs",
      ],
      correct: 0,
      rubric: {
        what: "Selects and monitors two observable form cues consistently across repeated specialized-skill practice trials",
        notYet: "Uses mismatched technique cues or skips checking form consistency across practice trials.",
        partly: "Names one helpful form cue for the chosen skill, yet overlooks the second stabilizing cue.",
        yes: "Matches two accurate form cues to a chosen specialized skill and adjusts trials based on cue consistency.",
      },
    },
  },

  "aivo.physical-education.6.spot-heat-illness": {
    materials: "a school heat-safety action card, symptom comparison chart, cool-water spray/cloth demo kit, and hydration station map",
    teach:
      "Exercising outdoors in warm or humid weather can push body temperature higher than sweating alone can cool, especially when hydration or shade breaks fall behind. Warning signs of heat exhaustion include heavy sweating, cool pale or clammy skin, dizziness, headache, nausea, muscle cramps, or sudden weakness. If you or a teammate notice any of those signs, follow the heat safety plan immediately: stop activity, move to shade or air conditioning, loosen tight gear, sip cool water if alert, place cool wet cloths on the neck or wrists, and alert a coach or adult right away—calling 911 immediately if confusion, fainting, or hot dry skin appears (possible heat stroke).",
    guided: {
      prompt:
        "Halfway through a hot September soccer practice, Leo tells his partner he feels dizzy, nauseated, and clammy with heavy sweating. What is the first step in the class heat plan?",
      choices: [
        "Tell Leo to jog two slow cooldown laps in the sun until the dizziness fades",
        "Have Leo stop playing right away, move into shade, alert the coach, and begin cool-down steps",
        "Give Leo an extra layer of pads so he sweats even more",
      ],
      correct: 1,
      hint: "Never push through dizziness or nausea in the heat—stop activity, get shade, and involve an adult.",
    },
    practice: {
      prompt:
        "Which cluster of warning signs points toward heat exhaustion during warm-weather activity?",
      choices: [
        "Steady breathing, comfortable skin temperature, and normal energy",
        "Mild thirst satisfied by a routine water break with clear focus",
        "Heavy sweating, dizziness, headache, muscle cramps, and nausea",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each heat-safety situation to the appropriate immediate action.",
      pairs: [
        ["Teammate feels dizzy, clammy, and nauseated on a humid field", "Stop play, move to shade, cool cloths, alert adult"],
        ["Player collapses or becomes confused with hot skin", "Call 911 immediately and begin rapid cooling with adult"],
        ["Warm afternoon PE before any symptoms appear", "Schedule regular shade and cool-water breaks"],
        ["Mild calf cramp during hot track practice", "Pause in shade, sip cool water, tell coach"],
      ],
    },
    check: {
      prompt:
        "Why is it dangerous for a teammate showing heat exhaustion signs to 'tough it out' for the last five minutes of a scrimmage?",
      choices: [
        "Continuing to exert in the heat can quickly escalate heat exhaustion into life-threatening heat stroke",
        "Coaches deduct points whenever a team takes water breaks during practice",
        "Sweating stops working forever once a student sits in the shade",
      ],
      correct: 0,
    },
    reteach:
      "Remember the simple sequence Stop, Shade, Cool, Tell. The moment you or a teammate notice dizziness, headache, stomach nausea, cramps, or clammy heavy sweating in the heat, Stop moving immediately. Move to Shade or an air-conditioned hallway, loosen helmets or pads, sip cool water slowly, and place Cool wet towels on the neck, armpits, or wrists. Always Tell a coach, teacher, or nurse—and remember that confusion, slurred speech, or fainting is a 911 emergency.",
    transfer: {
      setting: "Outdoor summer camp lawn games",
      prompt:
        "During a humid afternoon camp game, Priya sits down clutching her head, looks pale and sweaty, and says her stomach feels sick. What should her camp partner do?",
      choices: [
        "Hand her a hot jacket and ask her to finish the final round so the team is not short a player",
        "Help her into the shaded pavilion, call a counselor over right away, and bring cool water and a damp cloth",
        "Leave her sitting in direct sun on the grass while everyone continues playing",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A 6th-grade PE class is running outdoor flag-rugby stations on an 88-degree humid afternoon. Which response demonstrates accurate heat-illness recognition and action?",
      choices: [
        "Wait until a player collapses completely before mentioning dizziness or headaches to the teacher",
        "Give a dizzy teammate two cold energy drinks and have them sprint two more field laps",
        "Spot heavy sweating with dizziness early, halt play, move to shade with cool cloths, and tell the teacher",
      ],
      correct: 2,
      rubric: {
        what: "Recognizes heat-exhaustion warning signs and initiates stop, shade, cool-down, and adult-help steps promptly",
        notYet: "Encourages pushing through dizziness or nausea or skips alerting an adult during a heat concern.",
        partly: "Recognizes one warning sign such as dizziness, yet misses moving to shade or notifying an adult.",
        yes: "Identifies heat-exhaustion symptoms accurately and executes stop, shade, cooling, hydration, and immediate adult notification.",
      },
    },
  },

  // =========================================================================
  // GRADE 7 (15 skills)
  // =========================================================================

  "aivo.physical-education.7.adjust-fitt-element": {
    materials: "a two-week FITT tracking grid, personal goal card, single-variable adjustment strips, and reflection log",
    stimulus:
      "FITT Single-Variable Adjustment Principle — Change ONE FITT element modestly (Frequency, Intensity, Time, or Type) while holding the other three steady for two weeks so your activity records reveal how your body responds safely.",
    teach:
      "Once you can describe a baseline week using FITT, progressing toward a personal movement goal works best when you adjust just one element at a time and track the change across two full weeks. Changing Frequency, Intensity, Time, and Type all on the same Monday makes it impossible to tell what helped—and often triggers soreness or burnout. For instance, keeping the same moderate effort and activity mode while adding five minutes to each session (adjusting Time) or adding one extra day per week (adjusting Frequency) produces clean two-week evidence you can actually interpret.",
    guided: {
      prompt:
        "Maya currently rides a stationary bike or hand-cycle for 20 minutes, 3 days per week at moderate effort, and wants to build steady endurance safely. Which plan applies a single-variable FITT adjustment?",
      choices: [
        "Increase Time from 20 to 25 minutes while keeping 3 days/week, moderate effort, and cycling steady for two weeks",
        "Jump immediately to 60 minutes, 7 days/week at maximum sprint intensity and switch to plyometrics",
        "Skip logging for two weeks and guess at the end whether endurance improved",
      ],
      correct: 0,
      hint: "Modify only one letter of FITT modestly so your two-week record isolates its impact.",
    },
    practice: {
      prompt:
        "Devon changed his walking-and-wheeling plan from 3 days/week to 4 days/week (keeping 25 minutes and moderate pace constant) and recorded both weeks. Which FITT element did Devon test?",
      choices: [
        "Type, because he picked a brand-new sport",
        "Frequency, because he increased the number of weekly sessions from three to four",
        "Intensity, because he doubled the length of every session",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each two-week training plan edit to the single FITT element being adjusted.",
      pairs: [
        ["Moving from 3 sessions/week to 4 sessions/week of seated rowing", "Frequency adjustment"],
        ["Extending brisk trail loops from 20 minutes to 28 minutes", "Time adjustment"],
        ["Adding short brisk hill pushes into a previously light flat loop", "Intensity adjustment"],
        ["Switching one steady swim day to resistance-band strength circuits", "Type adjustment"],
      ],
    },
    check: {
      prompt:
        "After two weeks of raising his swim time from 20 to 30 minutes, Liam notes steady energy and zero soreness on all six logged sessions. Why was tracking for two weeks more useful than judging after one day?",
      choices: [
        "Because one workout never burns any calories in middle-school students",
        "Because PE rules forbid changing any workout plan within the same calendar year",
        "Because two weeks of records show how your body recovers and adapts across repeated sessions",
      ],
      correct: 2,
    },
    reteach:
      "Think of adjusting a fitness plan like running a fair science experiment on your own routine. Keep three FITT dials locked in place and turn just one dial a realistic notch—like +5 minutes of Time or +1 day of Frequency. Write down each session for fourteen days, noting energy and comfort afterward; then your own two-week data tells you whether to hold steady, ease back, or nudge one dial again.",
    transfer: {
      setting: "Two-week spring conditioning journal",
      prompt:
        "Priya aims to feel fresher during 40-minute weekend soccer halves. Her current baseline is 3 days/week of 20-minute moderate jogs. Which two-week change targets her endurance goal cleanly?",
      choices: [
        "Keep 3 days/week and moderate pace, raise Time to 25–30 minutes, and log all six sessions",
        "Switch randomly between swimming, bowling, and sprints every day without tracking minutes",
        "Cut down to 1 day/week for 5 minutes so her legs stay completely rested",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Two 7th graders set endurance goals. Student A changes Frequency from 2 to 3 days/week while holding 25 minutes of moderate wheeling constant for 14 days; Student B triples Frequency, doubles Time, and jumps to all-out sprints on Day 1. Which evaluation aligns with FITT progression?",
      choices: [
        "Student B's plan is safer because changing all four elements produces clearer cause-and-effect notes",
        "Student A isolates one FITT variable safely so two weeks of records show a clear, sustainable response",
        "Neither plan uses FITT because wheeling cannot be adjusted across two weeks",
      ],
      correct: 1,
      rubric: {
        what: "Adjusts one FITT variable modestly toward a personal goal and interprets two weeks of tracking evidence",
        notYet: "Changes multiple FITT elements drastically at once or evaluates progress without consistent tracking records.",
        partly: "Identifies a single FITT change to try, yet overlooks tracking across two weeks to check adaptation.",
        yes: "Isolates one FITT adjustment matched to a personal goal and uses two-week session logs to evaluate sustainability.",
      },
    },
  },

  "aivo.physical-education.7.choose-pass-dribble-shoot": {
    materials: "court-zone tactical boards, basketballs or floor-hockey pucks, defender cones, and triple-threat decision cards",
    teach:
      "When you gain possession in an invasion game—standing in triple threat or seated in a balanced ready position—your first job is reading the defender's distance and angle before committing to a move. If you are in high-percentage scoring range and the defender sags far back leaving an open lane to the target, taking a controlled shot makes sense. If the defender rushes out tightly to contest the shot, dribbling past their high side or passing to an open cutting teammate punishes the overplay—and explaining why you chose that option afterward proves real tactical reading.",
    guided: {
      prompt:
        "Jordan catches a pass near the top of the key in scoring range. His defender sprints out hard right into his jersey to block a shot, leaving Jordan's teammate Elena completely unguarded under the basket. Which choice uses the defender's position best?",
      choices: [
        "Force a contested off-balance shot straight into the defender's outstretched palms",
        "Dribble backward toward mid-court until two more defenders trap him",
        "Deliver a crisp pass into Elena's open lane near the basket",
      ],
      correct: 2,
      hint: "When a defender commits tightly to stop your shot, look for the teammate they left uncovered.",
    },
    practice: {
      prompt:
        "During 4v4 soccer, Mateo receives the ball 18 yards from goal. His defender drops deep to guard the pass to the wing, leaving a wide, clear lane right in front of Mateo with an open angle to strike. Which option fits the read?",
      choices: [
        "Take a composed touch into the open lane and shoot while the path to goal is unblocked",
        "Pass backward to his own goalkeeper even though nobody is pressuring him",
        "Stand still on top of the ball until three defenders surround him",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each defender alignment in an invasion game to the highest-percentage offensive decision.",
      pairs: [
        ["Defender sags deep inside scoring range with no help nearby", "Take a balanced shot"],
        ["Two defenders double-team the ball-handler tightly", "Pass to the open teammate"],
        ["Defender closes out off-balance to one side with open space behind", "Dribble past the defender's high side"],
        ["Teammate stands unguarded directly beside the goal crease", "Pass immediately into the scoring lane"],
      ],
    },
    check: {
      prompt:
        "After a play in wheelchair basketball, Coach Rivera asks Sofia why she dribbled past her defender instead of pulling up for a jump shot. Which explanation shows solid tactical reasoning?",
      choices: [
        "Because I never pass the ball during the second half of scrimmages",
        "Because the defender rolled close to block my shot and left the right lane open behind her chair",
        "Because dribbling always scores more points than shooting or passing",
      ],
      correct: 1,
    },
    reteach:
      "Use a quick three-question scan the moment you control the ball: 1) Do I have an uncontested, high-percentage shot? 2) Is a teammate in a clearly better open lane because defenders crowded me? 3) Did my defender overcommit to one side so a dribble drive beats them into space? Naming the defender's exact position—tight, sagging, or shaded left/right—makes both your decision and your post-play explanation sharp.",
    transfer: {
      setting: "Intramural floor hockey semifinal",
      prompt:
        "Omar carries the puck into the offensive zone on a 2-on-1 break. The lone defender slides directly toward Omar's stick to block a shot, leaving teammate Chloe wide open near the far post. What should Omar do and why?",
      choices: [
        "Fire a slap shot straight into the defender's shin pads to test their gear",
        "Stop skating and stick-handle in circles near the blue line",
        "Pass across the crease to Chloe because the defender committed to blocking Omar's shot",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "In a film-study check of a 7th-grade basketball play, the ball-handler stands inside her comfortable shooting range while her defender drops four steps back into the paint and both teammates are tightly face-guarded. Which choice and rationale align best?",
      choices: [
        "Take the open shot because the defender gave ample space in range while passing lanes are covered",
        "Force a risky bounce pass through two defenders because shooting is never the first option",
        "Dribble straight into the crowded paint where the sagging defender is already waiting",
      ],
      correct: 0,
      rubric: {
        what: "Selects pass, dribble, or shoot based on defender spacing and explains the tactical cause afterward",
        notYet: "Forces contested plays into double coverage or cannot connect the decision to defender positioning.",
        partly: "Chooses an effective play for the scenario, yet explains it as a guess rather than reading the defender.",
        yes: "Reads defender distance, angle, and help coverage to select pass, dribble, or shoot and states the exact tactical reason.",
      },
    },
  },

  "aivo.physical-education.7.design-lead-warmup": {
    materials: "a three-stage warm-up template card, dynamic-movement cue sheets, cones, and inclusive-option icons",
    teach:
      "A purposeful middle-school warm-up follows a three-stage progression that prepares heart, joints, and coordination for the exact activity ahead: Stage 1 is a 2–3 minute pulse raiser (like brisk walking, light jogging, wheelchair laps, or seated arm cycles) to gently warm muscles and elevate blood flow; Stage 2 uses dynamic mobility movements (such as arm circles, torso rotations, walking lunges, or seated knee lifts and shoulder sweeps) that take joints through active range without holding long static stretches cold; Stage 3 finishes with activity-specific prep (like light shadow passes, gentle court shuffles, or controlled paddle taps) matching the day's lesson.",
    guided: {
      prompt:
        "Tessa is designing a 6-minute warm-up for a 7th-grade volleyball unit that includes standing and seated players. She plans: 1) brisk gym laps / wheelchair pushes, 2) arm circles, torso twists, and ankle/wrist mobility, 3) ________. What completes Stage 3?",
      choices: [
        "Holding deep floor splits for two full minutes without moving",
        "Light partner tosses and easy forearm-pass footwork or seated platform rehearsals",
        "Max-effort sprinting laps with zero ball contact",
      ],
      correct: 1,
      hint: "Stage 3 bridges directly into the specific movement patterns of the upcoming volleyball lesson.",
    },
    practice: {
      prompt:
        "Why do modern PE warm-ups place dynamic movements ahead of activity rather than starting cold muscles with long 45-second static hamstring holds?",
      choices: [
        "Static stretching is permanently harmful at every time of day including cool-downs",
        "Dynamic movements require zero space and never raise heart rate at all",
        "Active dynamic moves warm joints through functional range while keeping muscles springy and ready for movement",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each warm-up activity to its correct stage in a three-part warm-up sequence.",
      pairs: [
        ["Two minutes of easy gym brisk walking or smooth wheelchair laps", "Stage 1: Pulse raiser"],
        ["Shoulder sweeps, torso rotations, and controlled hip swings or seated lifts", "Stage 2: Dynamic mobility"],
        ["Light dribbling weave or gentle badminton shadow swings", "Stage 3: Activity-specific prep"],
        ["Seated rowing or marching in place to build gentle warmth", "Stage 1: Pulse raiser"],
      ],
    },
    check: {
      prompt:
        "When leading a warm-up for classmates, Ari demonstrates both a standing high-knee march and a seated alternating knee-and-arm drive while giving brief rhythm cues. Why is this leadership approach effective?",
      choices: [
        "Every student sees an immediate, dignified way to raise heart rate and mobilize joints safely together",
        "Offering seated adaptations lowers the warm-up quality for the rest of the class",
        "Leaders should never show movements because classmates should memorize routines silently",
      ],
      correct: 0,
    },
    reteach:
      "Remember the Warm-Up Ladder: Warm It -> Move It -> Match It. Step 1 (Warm It) raises body temperature gradually with easy whole-body locomotion—brisk walk, light jog, wheel laps, or seated cardio. Step 2 (Move It) oils the major joints smoothly with dynamic arcs rather than cold static holds. Step 3 (Match It) rehearses slow, controlled versions of the exact passes, footwork, or strokes coming up in the main activity so nobody jumps from rest into full game intensity.",
    transfer: {
      setting: "After-school adaptive soccer clinic",
      prompt:
        "Coach asks Malik to lead the opening warm-up before a passing-and-shooting soccer session. Which ordered sequence prepares the group properly?",
      choices: [
        "Full-power penalty kicks -> sit quietly on grass -> 30-second brisk walk",
        "Two-minute easy jog/wheel pulse raiser -> dynamic leg/arm swings and hip openers -> light partner two-touch passes",
        "Five minutes of sitting cross-legged -> maximal diving headers -> static neck holds",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A 7th grader submits a warm-up plan before a badminton unit: 'Start cold with maximal jump smashes for 2 minutes, then sit for static toe touches, then finish with light walking.' How should the plan be reorganized?",
      choices: [
        "Keep maximal jump smashes first so players build peak fatigue right away before rallying",
        "Skip the pulse raiser altogether and hold cold static stretches on the floor for ten minutes",
        "Start with easy pulse-raising laps, add dynamic shoulder/torso moves, and finish with light shadow swings",
      ],
      correct: 2,
      rubric: {
        what: "Sequences pulse raiser, dynamic mobility, and activity-specific prep with clear, inclusive leadership cues",
        notYet: "Starts cold with max-intensity drills or relies solely on long static holds before activity.",
        partly: "Includes two warm-up stages cleanly, yet omits activity-specific preparation or inclusive cue options.",
        yes: "Builds and cues a progressive three-stage warm-up matched to the main activity with standing and seated parity.",
      },
    },
  },

  "aivo.physical-education.7.evade-defender-move": {
    materials: "defender cones, lane markers, balls or flags, and feint-pivot-pace tactical cue cards",
    teach:
      "Getting free from a tight one-on-one defender does not depend on pure top-end speed—it relies on selling one direction with a convincing feint, pivot, or pace change so the defender shifts weight and opens the opposite lane. A jab step, shoulder dip, sharp wheelchair wheel-check pivot, or slow-to-quick change of rhythm forces the defender to commit their hips. The instant the defender leans toward the fake, accelerate or cut cleanly into the space they just vacated, with live execution assessed by an authorized PE educator.",
    guided: {
      prompt:
        "In a 7th-grade flag-football practice game, Chloe runs straight at her defender at one constant jog, making it easy for the defender to shadow every step. Which evasion tactic creates separation?",
      choices: [
        "Drop her shoulder and plant hard toward the sideline, then cut sharply inside as the defender shifts weight outside",
        "Keep running in a dead-straight line at the exact same speed while staring at her shoes",
        "Stop moving completely ten yards short of the defender and wait for a whistle",
      ],
      correct: 0,
      hint: "Sell one direction with your shoulders and hips so the defender leans, then take the open lane behind that lean.",
    },
    practice: {
      prompt:
        "During wheelchair basketball, Leo is guarded tightly on the right wing. He executes a quick half-push forward until the defender backs up to stop the drive, then pivots smoothly backward behind a screen into the open corner. Why did this evasion work?",
      choices: [
        "Defenders are prohibited from rolling backward during middle-school basketball",
        "The forward fake drew the defender's momentum away from the corner, opening clean space on the pivot",
        "Pivoting automatically pauses the shot clock for twenty seconds",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each evasion technique to the defensive reaction it is designed to trigger.",
      pairs: [
        ["Shoulder drop and jab step left before driving right", "Draws defender's weight left to open the right lane"],
        ["Slow-to-brisk pace change along the sideline", "Catches defender flat-footed with a sudden rhythm shift"],
        ["Back-foot pivot away from tight double pressure", "Protects possession and opens a clean passing angle"],
        ["V-cut walking toward defender then exploding back toward the passer", "Creates space to receive an uncontested pass"],
      ],
    },
    check: {
      prompt:
        "Why does a tiny half-hearted head nod rarely fool an experienced middle-school defender compared with a full shoulder-and-hip feint?",
      choices: [
        "Experienced defenders keep their eyes locked straight on their own shoes during one-on-one play",
        "Middle-school game rules require offensive players to call out every feint before cutting",
        "Defenders read torso and hip weight shifts, so a believable feint shifts shoulders slightly toward the fake",
      ],
      correct: 2,
    },
    reteach:
      "Think of evading a defender in two crisp beats: 'Sell it, Take it.' On Beat 1 (Sell it), show a realistic first step, shoulder dip, wheel angle, or slow-down pause that makes the defender believe you are going Door A. On Beat 2 (Take it), the moment the defender's hips turn toward Door A, pivot or push smoothly through Door B. Good separation is about deception and change of rhythm—accessible to every athlete regardless of body size or mobility mode.",
    transfer: {
      setting: "Small-sided ultimate disc end-zone drill",
      prompt:
        "Nadia needs to get open in the end zone while a defender shadows her hip closely. Which sequence uses a V-cut and pace change effectively?",
      choices: [
        "Jog two deliberate steps toward the back cone to pull the defender deep, plant firmly, and burst back diagonally toward the thrower",
        "Stand frozen on the goal line waving both arms while the defender stays directly in front of her",
        "Walk slowly sideways into a teammate's lane so both defenders cover the same spot",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "During a 7th-grade soccer 1v1 drill, an educator observes Marcus approach a defender, pause smoothly to lull the defender upright, tap a shoulder feint left, and push the ball cleanly into open space on the right. Which principle explains why he got free?",
      choices: [
        "He ran directly into the defender's chest until the defender stepped aside",
        "He combined a pace change and believable body feint to shift the defender's balance before attacking the open side",
        "He waited until the defender left the field to get water before moving",
      ],
      correct: 1,
      rubric: {
        what: "Selects believable feint, pivot, or pace-change tactics that shift defender balance and open space",
        notYet: "Moves straight into a defender at a constant pace or uses weak fakes without shifting defender alignment.",
        partly: "Uses a feint or pivot, yet attacks into the exact side where the defender already shifted.",
        yes: "Pairs a convincing directional feint, pivot, or rhythm change with an immediate move into the newly opened lane.",
      },
    },
  },

  "aivo.physical-education.7.fast-break-transition": {
    materials: "full-court 3-lane diagram cards, floor cones marking left/middle/right lanes, pinnies, and transition cue strips",
    teach:
      "In invasion games, the two or three seconds right after a steal, interception, or rebound are often the best scoring opportunity because the opposing defense has not yet recovered into position. Effective fast-break transition follows three clean lane rules: the ball-handler pushes straight into the open middle or strong lane with head up, while two teammates immediately fan wide into the outside lanes so defenders cannot guard everyone at once. Recognizing a turnover early and filling the open attacking lane—whether running or pushing a sports wheelchair—creates high-percentage chances before the defense sets.",
    guided: {
      prompt:
        "Devon intercepts a pass at mid-court during 4v4 basketball while two opposing players are still caught behind the play. Teammate Priya already fills the right sideline lane. Where should teammate Omar move on the transition?",
      choices: [
        "Jog straight into the right sideline right behind Priya so both share one lane",
        "Stay back under his own defensive hoop watching from afar",
        "Fill the wide-open left lane ahead so Devon has balanced passing options on both sides",
      ],
      correct: 2,
      hint: "Spread across three lanes—left, middle, and right—to stretch recovering defenders.",
    },
    practice: {
      prompt:
        "Sofia secures a defensive rebound in wheelchair basketball and spots teammate Jordan already pushing ahead unguarded down the open left lane. What is Sofia's strongest immediate transition decision?",
      choices: [
        "Send a crisp outlet pass ahead into Jordan's open left lane before defenders recover",
        "Hold the ball near her own baseline for ten seconds so all five defenders get back first",
        "Dribble slowly into the crowded right corner where three opponents are standing",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each player's role right after a defensive turnover to the transition action that maximizes open space.",
      pairs: [
        ["Player who wins the steal or rebound", "Look up early and outlet or push into the open middle lane"],
        ["First wing teammate ahead of the ball", "Fill the open right sideline lane in view of the passer"],
        ["Second wing teammate on the weak side", "Fill the opposite left lane to stretch recovering defenders"],
        ["All three attackers bunching down the exact center line", "Shrinks space so one defender can slow the entire break"],
      ],
    },
    check: {
      prompt:
        "Why does an early outlet pass ahead to an open teammate usually beat a recovering defense better than one player trying to dribble through three opponents alone?",
      choices: [
        "Because invasion rules prohibit any player from dribbling right after winning a defensive turnover",
        "Because a clean pass moves the ball down court quickly, using open lanes before defenders recover",
        "Because long outlet passes automatically award one bonus point if the team scores on that possession",
      ],
      correct: 1,
    },
    reteach:
      "Picture the court divided lengthwise into three highway lanes—Left, Center, Right—the moment your team wins possession. The player with the ball scans up court immediately: if an open teammate is ahead, hit them with a lead outlet pass; if the Center lane is clear, push it up while teammates fill the two wide lanes. If defenders DO recover first and seal all lanes, recognize that the window closed and pull back calmly into a controlled half-court offense rather than forcing a bad shot.",
    transfer: {
      setting: "Middle-school soccer counterattack",
      prompt:
        "Midfielder Ari wins a clean tackle near the halfway line while the opposing fullbacks are pushed high up the field. Two teammates surge forward—one central and one wide left—against a single retreating defender. Which transition sequence exploits the numerical advantage?",
      choices: [
        "Kick the ball straight out of bounds to slow down the match",
        "Pass backward to the goalkeeper even though two attackers are open ahead",
        "Carry smoothly toward the lone defender to draw them in, then slip a lead pass into the open attacker's lane",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "During a 7th-grade floor hockey game, Team Blue steals the puck in their defensive zone. One defender is already back guarding the center lane, while the right wing lane is completely unguarded. What demonstrates strong turnover transition reading?",
      choices: [
        "Send an early lead pass into the open right wing lane before the second defender recovers",
        "Drive straight into the lone defender parked in the center lane while ignoring the open wing",
        "Wait behind the defensive net until every opposing player returns to their zone",
      ],
      correct: 0,
      rubric: {
        what: "Recognizes turnovers early and selects open transition lanes or lead outlets before the defense recovers",
        notYet: "Delays transition until the defense sets or forces play straight into a covered lane.",
        partly: "Moves forward after a turnover, yet clusters into the same lane as a teammate instead of spreading wide.",
        yes: "Reads open transition lanes immediately after a turnover, spreads width, and uses early outlets or calm resets if covered.",
      },
    },
  },

  "aivo.physical-education.7.first-aid-minor": {
    materials: "practice first-aid checklist cards, non-latex gloves, sterile gauze pads, cloth-wrapped cold packs, and scenario cards",
    teach:
      "Knowing calm, accurate first-aid steps for common minor injuries—cuts, sprains, and nosebleeds—helps you respond safely while always notifying a trained adult such as a teacher, coach, or school nurse. For a minor cut, wear disposable gloves when assisting someone else, rinse gently with clean cool running water, apply steady direct pressure with sterile gauze until bleeding slows, and cover with a clean bandage. For a minor sprain, stop activity, rest the joint, apply a cold pack wrapped in a cloth (never bare ice straight on skin), and elevate gently. For a nosebleed, sit upright, lean slightly FORWARD (never back), and pinch the soft lower part of the nose steadily for ten minutes.",
    guided: {
      prompt:
        "During a gym warm-up, Marcus bumps his nose gently on a foam ball and starts getting a nosebleed. Which checklist action should he take while notifying the teacher?",
      choices: [
        "Lie flat on his back and tilt his chin straight up toward the ceiling",
        "Sit upright, lean slightly forward, and pinch the soft lower part of his nose steadily for 10 minutes",
        "Stuff dry paper towels high into his nostrils and keep jogging laps",
      ],
      correct: 1,
      hint: "Leaning slightly forward keeps blood from draining down the throat while steady pressure helps clotting.",
    },
    practice: {
      prompt:
        "Elena scrapes her knee lightly on the outdoor track and gets a small bleeding cut. After telling Coach Patel, which practice checklist sequence protects the cut cleanly?",
      choices: [
        "Wipe the scrape with a sweaty jersey and leave it open in the dirt",
        "Pour scalding hot water on the cut and scrub hard with a stiff brush",
        "Rinse gently with clean running water, press cleanly with sterile gauze, and cover with a clean bandage",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each minor injury practice scenario to its accurate first-aid checklist step.",
      pairs: [
        ["Minor nosebleed during court play", "Sit upright, lean slightly forward, pinch soft nose for 10 min"],
        ["Twisted ankle with mild swelling after landing", "Stop activity, rest, apply cloth-wrapped cold pack, tell adult"],
        ["Small bleeding scrape on forearm", "Use barrier gloves if helping, rinse clean, gentle gauze pressure"],
        ["Nosebleed continuing past 20 minutes or after head impact", "Get immediate adult and medical evaluation"],
      ],
    },
    check: {
      prompt:
        "Why should you always wrap a cold pack or ice bag in a thin towel before placing it on a sprained wrist or ankle?",
      choices: [
        "Direct contact between bare ice and skin can cause cold burns or skin damage",
        "Towels make ice melt completely before it touches the swelling",
        "Cold packs only reduce swelling when warmed up inside a dry wool blanket",
      ],
      correct: 0,
    },
    reteach:
      "Always start every minor-injury response with the same anchor habit: Tell a trained adult clearly what happened. Then match the exact checklist: Cut = Rinse, Gentle Pressure, Cover (with gloves if helping a peer); Sprain = Stop, Rest, Cloth-Wrapped Cold, Elevate; Nosebleed = Upright, Lean Forward, Pinch Soft Part. Double-check two big myths to avoid: never tilt the head backward for a nosebleed, and never place bare ice directly on skin.",
    transfer: {
      setting: "Weekend backyard basketball game",
      prompt:
        "While reaching for a rebound at a neighborhood court, Maya rolls her ankle and feels immediate soreness. Which response follows the minor-sprain checklist?",
      choices: [
        "Keep playing for twenty more minutes to 'walk it off' before telling anyone",
        "Stop playing right away, sit comfortably, notify an adult, elevate gently, and apply a cloth-wrapped cold pack",
        "Press bare ice cubes directly against the skin for two hours without telling an adult",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "In a 7th-grade health practical check, a student assists a classmate who has a minor bleeding cut on the hand. Which sequence demonstrates both personal safety and proper care?",
      choices: [
        "Press bare unwashed fingers directly onto the bleeding cut and avoid alerting the nurse or teacher",
        "Hold the classmate's hand low toward the floor and wrap a dusty gym towel loosely around the scrape",
        "Notify the teacher, wear gloves or have the peer press clean gauze, rinse gently, and bandage cleanly",
      ],
      correct: 2,
      rubric: {
        what: "Notifies a trained adult and selects accurate first-aid checklist steps for minor cuts, sprains, and nosebleeds",
        notYet: "Uses unsafe myths (tilting head back, bare ice on skin, bare-hand blood contact) or skips adult notification.",
        partly: "Applies accurate care steps for two injury types, yet misses barrier safety or adult notification.",
        yes: "Pairs adult notification with exact safe care checklists across cuts, sprains, and nosebleeds.",
      },
    },
  },

  "aivo.physical-education.7.know-when-seek-help": {
    materials: "fictional wellness-scenario cards, stress-duration signal chart, and trusted-adult conversation starter cards",
    teach:
      "Everyday stress—like pre-test jitters or nerves before a big game—usually rises for a specific event and eases once the moment passes or you use a coping tool. Recognizing when stress needs adult support means watching three objective clues: Duration (heavy worry, sadness, or overwhelm lasting two weeks or more), Intensity (feeling unable to catch your breath, panic, or distress that coping tools barely dent), and Daily Impact (disrupting sleep, eating, classes, friendships, or bringing thoughts of self-harm). Noticing those clues in a story—or in real life—is the signal to bring a trusted adult onto your team promptly.",
    guided: {
      prompt:
        "In a fictional health case study, Jordan felt nervous the evening before a big debate, slept fine afterward, and enjoyed hanging out with friends the next afternoon. Meanwhile, Jordan's cousin Sam has barely slept for three weeks, stopped eating lunch, and feels dread every morning despite trying breathing tools. Which clue shows Sam needs adult support?",
      choices: [
        "Sam's stress is lasting weeks and interfering with sleep, eating, and daily life despite self-care tools",
        "Jordan's one-evening debate jitters require immediate hospital care while Sam just needs to try harder alone",
        "Neither character should ever talk to an adult because middle schoolers must manage all stress privately",
      ],
      correct: 0,
      hint: "Compare short, event-tied stress against persistent distress that disrupts sleep, appetite, and daily functioning.",
    },
    practice: {
      prompt:
        "A story describes Priya feeling persistent hopelessness for almost a month, pulling away from every club she used to love, and having trouble concentrating in every class. What is the best next step indicated by these clues?",
      choices: [
        "Wait another six months to see if the feelings disappear without telling anyone",
        "Involve a trusted adult such as a parent, school counselor, or school nurse to get structured support",
        "Hide the struggle completely and double her extracurricular workload",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each fictional scenario clue into everyday manageable stress or a sign to involve a trusted adult.",
      pairs: [
        ["Brief butterflies before a class presentation that fade right afterward", "Everyday manageable stress"],
        ["Overwhelming dread lasting three weeks that disrupts sleep and schoolwork", "Time to involve a trusted adult"],
        ["Feeling tired after a busy sports weekend and recovering after good rest", "Everyday manageable stress"],
        ["Ongoing panic or thoughts of hurting oneself", "Time to involve a trusted adult immediately"],
      ],
    },
    check: {
      prompt:
        "Why is it helpful to look at duration, intensity, and daily-life impact rather than judging yourself for feeling stressed in the first place?",
      choices: [
        "Because feeling stressed for even five minutes proves a personal coping menu is completely ineffective",
        "Because only physical sports injuries like sprains or cuts ever warrant involving a trained school adult",
        "Because stress feelings are normal—tracking duration and daily impact clearly signals when adult support helps",
      ],
      correct: 2,
    },
    reteach:
      "Use the 3-Signal Check when reading any stress story: 1) Has it stuck around for weeks instead of easing after an event? 2) Does it feel far heavier than personal coping tools can carry? 3) Is it interfering with sleep, eating, classes, friendships, or safety? Even one clear 'yes'—and ALWAYS any thought of self-harm or feeling unsafe—means it is smart and healthy to bring in a trusted adult right away.",
    transfer: {
      setting: "Midterm-month team check-in",
      prompt:
        "In a narrative about 7th-grade track season, Mateo notices that for the past three weeks his stomach hurts every morning, he feels overwhelmed almost constantly, and his usual walks and journaling no longer ease the pressure. What does the 3-Signal Check suggest?",
      choices: [
        "Reach out to a trusted adult like his parent, coach, or school counselor to share what has been going on",
        "Assume that asking an adult means he is weak and keep everything bottled up",
        "Quit sleeping so he has extra nighttime hours to worry about school",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Read two brief fictional logs: Log 1 shows a student tense before Friday's math quiz who feels relieved by Friday afternoon. Log 2 shows a student waking up exhausted for three straight weeks, skipping favorite activities, and feeling unable to cope even with breathing exercises. Which judgment applies health-literacy criteria accurately?",
      choices: [
        "Both logs show identical everyday stress that requires zero outside conversation",
        "Log 2 displays persistent duration and daily-functioning impact, signaling it is time to involve a trusted adult",
        "Log 1 is more concerning because feeling nervous before a quiz is abnormal",
      ],
      correct: 1,
      rubric: {
        what: "Distinguishes brief situational stress from persistent, high-intensity, or functioning-disrupting signs needing adult support",
        notYet: "Treats multi-week distress or safety signs as something to hide alone, or treats normal brief nerves as abnormal.",
        partly: "Spots extreme crisis clues, yet misses multi-week disruption to sleep, eating, or daily focus as a help-seeking cue.",
        yes: "Applies duration, intensity, and daily-impact criteria accurately to identify when involving a trusted adult is warranted.",
      },
    },
  },

  "aivo.physical-education.7.lead-drill-station": {
    materials: "station-leader clipboards, two-cue demonstration cards, cones, adapted gear choices, and visual pacing cards",
    teach:
      "Leading a drill station for classmates takes more than shouting 'Go!'—it combines clear setup, concise demonstration, and attentive follow-up cues. A strong student leader explains the safe boundary and goal in two crisp sentences, models both the standard and seated/adapted option, watches the first round carefully, and offers one focused adjustment cue so classmates improve on their next attempt. Keeping instructions brief maximizes active practice turns while making every group member feel welcome and clear on what to try next.",
    guided: {
      prompt:
        "Chloe is leading a 4-minute chest-pass station for five classmates. She talks nonstop for three minutes explaining complex NBA history before anyone touches a ball. How should she improve her station leadership?",
      choices: [
        "Speak even longer so classmates memorize fifteen different pass types before trying one",
        "Hand out balls without naming any safety spacing or target cues at all",
        "Give a 20-second setup with two clear form cues, show standing/seated options, start trials, and cue adjustments after watching",
      ],
      correct: 2,
      hint: "Brief, clear setup plus live observation gives classmates more practice reps and timely guidance.",
    },
    practice: {
      prompt:
        "While running a badminton clear station, Devon watches his classmates' first round and notices most shuttles land short in the net because players are swinging too late behind their heads. Which leader cue helps the next attempt?",
      choices: [
        "Strong ready stances—next round, contact the shuttle in front of your forehead and lift high",
        "Everybody is hitting into the net completely incorrectly, so stop practicing until the bell rings",
        "Swing twice as hard off your back foot while keeping your eyes aimed down at the baseline",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each phase of leading a PE drill station to the most effective student-leader action.",
      pairs: [
        ["Opening setup (first 20 seconds)", "Name the boundary, goal, and one standing + adapted option"],
        ["Demonstrating the drill", "Model smoothly at medium pace while highlighting two key cues"],
        ["Observing classmates' first tries", "Watch safety spacing and one common form pattern"],
        ["Giving a mid-station adjustment", "Offer one brief, specific cue for the very next attempt"],
      ],
    },
    check: {
      prompt:
        "Why should a student station leader watch one full round of practice tries before offering an adjustment cue?",
      choices: [
        "So the leader can sit down and avoid participating in the station",
        "So feedback matches what teammates actually did rather than guessing problems before they happen",
        "Because classmates are not allowed to ask questions until the final minute",
      ],
      correct: 1,
    },
    reteach:
      "Use the 3-Step Leader Loop whenever you run a drill station: Show It -> Watch It -> Tune It. First, Show It in under 30 seconds with clear cone spacing, two form cues, and an accessible option for standing or seated teammates. Second, Watch It closely as peers complete a safe first round. Third, Tune It by naming one positive habit and one short, concrete tweak they can apply immediately on their next try.",
    transfer: {
      setting: "Youth community sports clinic",
      prompt:
        "At a Saturday youth clinic, Nadia leads a soccer inside-foot passing station for younger players whose passes keep rolling wide right. What leader move helps right away?",
      choices: [
        "Walk away to a different drill lane and let the younger players sort out their aim by trial",
        "Shout louder from the sideline telling them to pay attention without modeling the fix",
        "Praise their steady spacing, model locking the ankle toward the target cone, and run round two",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Coach Rivera evaluates 7th-grade station leaders on setup clarity and responsive cueing. Which leadership transcript demonstrates strong station management?",
      choices: [
        "Set between the cones, aim passes at the target square; watch a round; smooth catch—now step through toward your aim",
        "Grab whichever balls are sitting near the rack and invent your own passing contest while I watch the gym scoreboard",
        "Sit quietly along the sideline for four minutes listening to twelve technical rules before anyone attempts a single pass",
      ],
      correct: 0,
      rubric: {
        what: "Sets up a drill station concisely with inclusive options and delivers one responsive cue after watching trials",
        notYet: "Gives overly long talks, skips safety boundaries, or gives vague criticism unrelated to observed trials.",
        partly: "Sets up the drill clearly at the start, yet does not observe trials to adjust the next practice round.",
        yes: "Delivers concise inclusive setup cues, watches classmate attempts attentively, and offers one targeted next-try adjustment.",
      },
    },
  },

  "aivo.physical-education.7.name-help-resources": {
    materials: "school-and-community support directory card, 988 & Crisis Text Line reference strip, and help-seeking starter scripts",
    stimulus:
      "School & Community Mental Health Support Routes — School: school counselor, school social worker, school nurse, trusted teacher or coach | Family & Medical: parent/guardian, pediatrician or clinic | 24/7 Free Confidential Community Lines: 988 Suicide & Crisis Lifeline (call or text 988), Crisis Text Line (text HOME to 741741).",
    teach:
      "Reaching out for mental health support is a practical strength—the exact same problem-solving mindset as seeing a trainer for a sprained knee or asking a math teacher for help with a tough equation. Knowing concrete support routes ahead of time removes guesswork when stress runs high. Inside school, you can connect with a school counselor, social worker, school nurse, or trusted teacher; outside school, options include a parent or guardian, pediatrician, local youth clinic, or free 24/7 confidential services like calling or texting 988 or texting HOME to 741741.",
    guided: {
      prompt:
        "In a fictional scenario, 7th grader Omar has been feeling anxious and overwhelmed every evening and wants confidential, reliable support outside school hours. Which pair lists real, verified support routes?",
      choices: [
        "Posting personal struggles to strangers in an anonymous gaming chat and hiding it from all adults",
        "Talking with a trusted parent or pediatrician, and knowing 988 (call/text) or texting HOME to 741741 for 24/7 support",
        "Waiting until high school graduation because middle schoolers cannot use school counselors",
      ],
      correct: 1,
      hint: "Look for trusted real-world adults plus verified school or 24/7 community mental health resources.",
    },
    practice: {
      prompt:
        "A classmate argues that asking a school counselor for help means you cannot handle middle school on your own. Which response reflects accurate health literacy?",
      choices: [
        "Counselors only meet with students who are in trouble for breaking school rules",
        "Handling serious stress completely alone is always healthier than using trained support",
        "Asking for mental health support shows self-awareness and courage, connecting you with trained tools just like medical care does",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each fictional student need to an appropriate school or community mental health support route.",
      pairs: [
        ["Needs daytime help managing heavy anxiety during classes", "School counselor or school social worker"],
        ["Needs free 24/7 confidential support late at night", "Call or text 988 Suicide & Crisis Lifeline"],
        ["Prefers texting rather than speaking aloud during tough distress", "Text HOME to 741741 or text 988"],
        ["Wants an ongoing check-in about sleep, mood, and health", "Parent/guardian and pediatrician or youth clinic"],
      ],
    },
    check: {
      prompt:
        "In a role-play script, Maya wants to ask her school counselor for an appointment but feels awkward knowing how to open the conversation. Which opening line works clearly and simply?",
      choices: [
        "Hi Ms. Diaz, I have been feeling pretty overwhelmed lately—could we set up a time to talk?",
        "I am totally fine and do not want to bother anyone, so please ignore my note",
        "Nothing is wrong at all, I just came in by accident",
      ],
      correct: 0,
    },
    reteach:
      "Think of mental health support like having a solid playbook with at least two backup routes memorized before game day. Route 1 is your in-school path—such as dropping a pass to the school counselor, checking in with the school nurse, or telling a trusted teacher or coach, 'I need help connecting with the counselor.' Route 2 is your community/after-hours path—a parent or caregiver, family doctor, or 24/7 free services like 988 (call or text) and 741741. You never need a perfect speech; one honest sentence or written/AAC card is enough to open the door.",
    transfer: {
      setting: "After-school community youth center",
      prompt:
        "At a community center, fictional student Leo wants to find two reliable routes for a friend who is struggling with ongoing sadness. Which pair gives one school route and one community route?",
      choices: [
        "Two popular social-media wellness influencers who promote paid supplement powders",
        "The school counselor or social worker during school, plus 988 or a local youth clinic",
        "Keeping everything hidden from adults and polling anonymous peers in a lunch group chat",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A 7th-grade wellness guide asks students to explain why seeking help is a strength and list two concrete routes with an opening message. Which entry completes all parts effectively?",
      choices: [
        "Asking for help signals weakness, so students should manage serious stress silently until adulthood",
        "Confidential 988 support is restricted to adults, so teens should rely on unverified message boards",
        "Seeking support is a smart strength; message the school counselor ('Can we talk?') or call/text 988",
      ],
      correct: 2,
      rubric: {
        what: "Reframes mental health help-seeking as a strength, names verified school and community resources, and models a clear opening line",
        notYet: "Treats help-seeking as weakness or relies on unverified online strangers instead of trained school/community resources.",
        partly: "Names one school adult resource, yet cannot identify a community/24-7 route or a clear way to start asking.",
        yes: "Explains help-seeking as a practical strength, names concrete school and community routes, and writes a direct opening prompt.",
      },
    },
  },

  "aivo.physical-education.7.place-shot-away": {
    materials: "court-grid zone cards, foam paddles/racquets, soft tennis or pickleball balls, and four-corner floor targets",
    teach:
      "During rally play in net and wall games—such as pickleball, badminton, tennis, racquetball, or seated table tennis—hitting straight back to the opponent keeps them comfortable in their ready stance. Placing a shot away from the opponent means glancing at their court position before contact and steering a controlled, playable shot into an open lateral or diagonal zone (such as wide cross-court or down the unguarded line). Keeping a margin of safety inside the boundary lines ensures you challenge the opponent's coverage without giving away unforced errors, with live rallies observed by a PE educator.",
    guided: {
      prompt:
        "In a pickleball rally, Malik's opponent recovers near the left sideline after returning a wide shot, leaving the entire right half of the court wide open. Where should Malik direct his next playable shot?",
      choices: [
        "Into the open right-side court zone with safe clearance inside the sideline",
        "Directly back onto the opponent's paddle along the left sideline",
        "Two feet outside the right boundary line to aim as wide as possible",
      ],
      correct: 0,
      hint: "Target the open side of the court while leaving enough margin inside the line to keep the shot playable.",
    },
    practice: {
      prompt:
        "During seated table tennis, Elena's opponent leans far toward the right corner of the table expecting another forehand drive. Which placement uses open-court awareness cleanly?",
      choices: [
        "Repeating the exact same medium ball straight into the opponent's waiting right-side forehand",
        "Redirecting a controlled angled push into the open left-side zone of the table",
        "Swinging hard enough to launch the ball off the back wall past the table",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each opponent recovery spot during a rally to the highest-percentage open target zone.",
      pairs: [
        ["Opponent shaded far to the left sideline", "Open right cross-court or down-the-line zone"],
        ["Opponent pulled close to the front-right net corner", "Open deep back-left corner"],
        ["Opponent drifted deep behind the back-left corner", "Open short front-right zone"],
        ["Opponent standing squarely in the back-right corner", "Open left sideline or short front-left zone"],
      ],
    },
    check: {
      prompt:
        "Why is aiming a few feet inside the open sideline smarter than aiming directly onto the painted outer edge of the line?",
      choices: [
        "Shots that touch a boundary line are always ruled out of bounds",
        "Opponents cannot legally return shots that land inside the painted margin",
        "Leaving a small target margin keeps the shot away from the opponent while preventing out-of-bounds errors",
      ],
      correct: 2,
    },
    reteach:
      "Picture your opponent's side of the net as four numbered boxes: Front-Left, Front-Right, Back-Left, Back-Right. Your eyes only need one quick look as the ball crosses the net: notice which box your opponent occupies, then choose one of the three empty boxes—especially the diagonal opposite box—and guide your paddle face or palm cleanly toward that open space with steady control.",
    transfer: {
      setting: "Neighborhood handball wall court",
      prompt:
        "In a wall-ball rally, Priya's opponent crowds the front-left quadrant anticipating another soft drop. Where should Priya angle her rebound off the wall?",
      choices: [
        "Firmly angled off the wall so it rebounds deep toward the open back-right quadrant",
        "Softly straight back into the front-left quadrant right at her opponent's feet",
        "Straight upward above the wall boundary line for an immediate fault",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "In a 7th-grade badminton observation, Sofia notices her opponent standing deep in the back-right corner after clearing a lob. Which next shot best combines open-zone reading with rally control?",
      choices: [
        "Another high clear straight back to the back-right corner",
        "A controlled cross-court drop or mid-left placement into the open front-left zone inside the lines",
        "A blind overhead swing without looking where the opponent moved",
      ],
      correct: 1,
      rubric: {
        what: "Identifies open court zones opposite an opponent's position and directs controlled, in-bounds rally placements",
        notYet: "Returns shots straight to the opponent's waiting spot or aims wildly out of bounds without margin.",
        partly: "Spots the open side of the court, yet selects overly risky power shots that sacrifice in-bounds control.",
        yes: "Reads opponent location across four court quadrants and chooses controlled, playable targets inside open zones.",
      },
    },
  },

  "aivo.physical-education.7.run-emergency-steps": {
    materials: "emergency action plan (EAP) sequence cards, mock 911 call script, school facility map with entrance numbers, and role-play cards",
    teach:
      "In a sudden serious emergency—like a teammate collapsing on a field, a severe bike crash, or a person unresponsive near the gym—staying calm and following the three emergency action steps (Check, Call, Care) saves precious time. First, CHECK the scene for hazards like traffic, lightning, downed power lines, or flying equipment before approaching so you do not become a second injured person. Second, GET adult help and CALL 911 (pointing to a specific person if helpers are around), giving clear location details—street address, entrance or field number, nearest landmark, and what happened—and stay on the line until the dispatcher says it is okay to hang up. Third, CARE within your training until trained adults or EMS take over.",
    guided: {
      prompt:
        "While walking past the school parking lot after practice, Liam sees a cyclist lying motionless near the curb as cars are still pulling through the exit lane. What is the very first step of the emergency action plan?",
      choices: [
        "Sprint directly into moving car traffic without looking to grab the cyclist's arm",
        "Walk away assuming somebody inside a car will eventually notice",
        "Check the scene for traffic hazards first, alert a nearby adult, and ensure 911 is called with the exact lot entrance",
      ],
      correct: 2,
      hint: "Always check scene safety first so helpers stay safe while alerting adults and 911.",
    },
    practice: {
      prompt:
        "In a mock 911 practice call from the school's back soccer field, which information is MOST critical to give the emergency dispatcher right away?",
      choices: [
        "Exact school address, specific back field and gate entrance, what happened, and whether the person is awake and breathing",
        "The current game score, uniform colors, and everyone's homeroom teacher",
        "Hanging up immediately after saying 'Come to the park!' without giving an address",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each action during a serious practice-field emergency to its proper step in Check -> Call -> Care.",
      pairs: [
        ["Scan for traffic, broken glass, or lightning before stepping closer", "Step 1: Check scene safety"],
        ["Send a specific classmate for the coach/AED and dial 911 with exact entrance details", "Step 2: Call for adult help & 911"],
        ["Stay on the line until the 911 dispatcher confirms all details", "Step 2: Call for adult help & 911"],
        ["Keep the injured person calm and still within your training until EMS arrives", "Step 3: Care safely"],
      ],
    },
    check: {
      prompt:
        "When several bystanders are standing near an injured athlete, why is it better to point to one specific person—'Maya, go get Coach Patel and the gym AED!'—than to shout 'Somebody get help!'?",
      choices: [
        "Because only students named Maya are allowed to enter the gym office",
        "Because assigning one clear person prevents confusion where everyone assumes someone else went for help",
        "Because shouting loudly automatically dials 911 through the gym speakers",
      ],
      correct: 1,
    },
    reteach:
      "Lock in the three-word anchor: Check, Call, Care—with Location first on the phone. Check means scanning for danger around the person before stepping in. Call means getting a trained adult and dialing 911 (using voice, text-to-911 where supported, or an AAC emergency phrase if needed), clearly giving the address, field or room number, nearest entry door, and what happened—never hanging up first. Care means following dispatcher guidance and staying safely within your training until pros arrive.",
    transfer: {
      setting: "Neighborhood greenway trail",
      prompt:
        "While biking a park trail with her older cousin, Hana encounters an unresponsive runner lying safely on the grass beside Mile Marker 3 near Oak Street Bridge. What makes Hana's 911 call effective?",
      choices: [
        "Saying only 'A runner fell somewhere on the trail' and hanging up immediately to save battery",
        "Waiting twenty minutes beside the trail hoping another cyclist rides past carrying a bandage kit",
        "Giving the park name, Oak Street Bridge and Mile Marker 3, unresponsive status, and staying on the line",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "During a 7th-grade safety simulation in the east gymnasium, a classmate simulates collapsing unresponsive after a collision. Which ordered student response follows all emergency action steps accurately?",
      choices: [
        "Check floor hazards, send a named peer for the teacher and AED, call 911 with East Gym Door 4, and stay on line",
        "Lift and drag the collapsed classmate toward the hallway bench right away without checking hazards or calling adults",
        "Have everyone keep playing in the opposite half of the gym while waiting for the next period bell to ring",
      ],
      correct: 0,
      rubric: {
        what: "Executes Check-Call-Care emergency sequence accurately, including scene safety, adult notification, and exact 911 location details",
        notYet: "Enters unsafe hazards without checking, omits exact location details, or hangs up before dispatcher clearance.",
        partly: "Remembers to call 911 and get an adult, yet omits scene-safety checks or specific entrance landmarks.",
        yes: "Checks scene safety first, directs specific adult/AED help, supplies precise location/status to 911, and stays on the line.",
      },
    },
  },

  "aivo.physical-education.7.situational-fielding": {
    materials: "diamond field-position diagram board, magnetic player chips, batting-tendency cards, and throw-backup arrows",
    teach:
      "Smart defense in striking-and-fielding games like softball, kickball, baseball, and cricket starts BEFORE the ball is even pitched or bowled. Situational fielding means adjusting starting positions based on the batter's tendencies (playing deeper for strong hitters, shifting slightly toward their pull side, or stepping in on a bunt/short-kick threat) and deciding in advance where the next play goes. Just as critical is backing up every throw: when a teammate fields or throws toward a base, an adjacent outfielder or infielder moves cleanly behind that target base so an overthrow never turns into free extra bases.",
    guided: {
      prompt:
        "In 7th-grade softball, a strong right-handed batter who consistently drives deep balls to left-center steps up with nobody on base. How should the outfield adjust before the pitch?",
      choices: [
        "Creep tightly onto the infield grass directly behind the shortstop",
        "Take several steps deeper and shade slightly toward left-center while keeping all lanes covered",
        "Leave left field empty so all three outfielders stand beside first base",
      ],
      correct: 1,
      hint: "Match starting depth and lateral shade to where a power hitter most often drives the ball.",
    },
    practice: {
      prompt:
        "With a runner on first base in kickball, the ball is rolled sharply to the shortstop, who prepares to throw to first base for the out. What is the right fielder's smart backup assignment?",
      choices: [
        "Stay parked deep near the outfield fence watching the throw from fifty yards away",
        "Jog toward third base on the opposite side of the diamond",
        "Move behind first base along the line of the throw to stop any wild overthrow",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each striking-and-fielding game situation to the proper positioning or backup move.",
      pairs: [
        ["Shortstop throws to first base on a grounder", "Right fielder moves behind first base to back up"],
        ["Center fielder throws to second base on a gap hit", "Shortstop or second baseman covers while pitcher/opposite fielder backs up"],
        ["Contact batter who frequently bunts or rolls soft kicks", "Corner infielders shift a few steps closer in"],
        ["Power hitter with two outs and bases empty", "Outfielders shift deeper to prevent extra-base hits over their heads"],
      ],
    },
    check: {
      prompt:
        "Why does planning your fielding shift and backup assignment BEFORE the pitch work better than waiting until the ball is hit?",
      choices: [
        "Pre-pitch planning gives every fielder an immediate first step and prevents chaotic hesitation or unguarded overthrows",
        "Rules freeze fielders in place once a batter swings, making movement illegal afterward",
        "Backing up throws is only required during the final inning of a tie game",
      ],
      correct: 0,
    },
    reteach:
      "Every fielder asks two quick questions before every pitch: 1) Where should I start for THIS batter and runner setup? 2) If the ball goes somewhere else, WHICH base do I back up? Think of backing up like standing directly behind the target glove on an invisible line from the thrower—if the throw sails high or skips sideways, you are right there to keep the runner from taking extra bases.",
    transfer: {
      setting: "Adaptive beep-ball or seated kickball game",
      prompt:
        "In an inclusive kickball game, a runner stands on second base and a batter hits a crisp line drive to left field. As the left fielder throws toward third base, which teammate should back up the throw?",
      choices: [
        "The first baseman standing across the diamond on the right side",
        "The pitcher or shortstop shifting behind third base in line with the left fielder's throw",
        "Nobody, because throws from left field never bounce past third base",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Tie game, bottom of the last inning, runner on third base with one out in softball. The batter is a fast contact hitter. Which fielding setup and backup plan fits the situation best?",
      choices: [
        "Pull every infielder deep onto the outfield grass and leave home plate with zero throw backup",
        "Shift all three outfielders behind first base before the pitch regardless of where the batter hits",
        "Bring infielders slightly in for a play at home while the pitcher backs up home plate on throws",
      ],
      correct: 2,
      rubric: {
        what: "Adjusts pre-pitch fielding alignment to batter/runner context and assigns inline throw backups",
        notYet: "Keeps static positions across all batters/situations and leaves target bases unbacked during throws.",
        partly: "Shifts fielding depth for a hitter, yet overlooks assigning who backs up the likely throw.",
        yes: "Matches pre-pitch depth and lateral shade to game context and positions backup fielders inline behind target bases.",
      },
    },
  },

  "aivo.physical-education.7.strength-improvement-feedback": {
    materials: "peer-observation two-box feedback cards (1 Strength + 1 Next-Try Cue), sport-cue posters, and AAC feedback stems",
    teach:
      "Constructive peer feedback in middle-school PE has two balanced ingredients tied directly to what you just observed: one specific strength (what the classmate did well so they keep doing it) and one actionable improvement cue (one concrete adjustment to try on the next attempt). Vague praise like 'Good job!' does not tell a partner what worked, and harsh or overloaded criticism like 'You messed up everything!' discourages effort. Naming one observable strength plus one clear next-step cue builds trust and speeds up real skill growth for every learner.",
    guided: {
      prompt:
        "Ari watches Mateo practice basketball chest passes. Mateo steps forward smoothly toward his partner, yet his elbows flare wide so the ball floats high. Which peer feedback statement includes both a specific strength and one clear improvement cue?",
      choices: [
        "Your balanced step toward me looked solid; next pass, tuck elbows slightly to keep it flat",
        "Nice try overall—just try throwing the ball smoother next round so it stops floating upward",
        "Your passes went off target because your elbows, stance, palms, and aim were all completely off",
      ],
      correct: 0,
      hint: "Pair one concrete thing Mateo did well with one focused adjustment for the next pass.",
    },
    practice: {
      prompt:
        "Sofia observes Priya practicing seated badminton serves. Priya holds a steady shuttle drop every trial, yet contacts the shuttle too high above her shoulder. Which feedback helps Priya most on her very next serve?",
      choices: [
        "Awesome serve every single time—do not change anything about your swing at all!",
        "Your shuttle drop stayed steady; next serve, wait for waist height before swinging through",
        "You broke five service rules in a row and your serves will never clear the net cleanly",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each peer comment after a practice trial into balanced specific feedback, vague praise, or unhelpful criticism.",
      pairs: [
        ["Strong flat forearm platform—next try, angle shoulders toward the target cone", "Balanced specific feedback"],
        ["Great job, you're awesome!", "Vague praise without detail"],
        ["You completely botched every single part of that shot", "Unhelpful harsh criticism"],
        ["Nice smooth push-rim rhythm—next rep, keep eyes up toward the end cone", "Balanced specific feedback"],
      ],
    },
    check: {
      prompt:
        "Why is giving ONE focused improvement cue after a trial more effective than listing four separate technical flaws at once?",
      choices: [
        "Because PE class norms restrict peer feedback to five short words per partner turn",
        "Because classmates rarely show more than a single mechanical flaw during any drill",
        "Because a peer can test and feel one specific adjustment on the next try without overload",
      ],
      correct: 2,
    },
    reteach:
      "Use the simple 'Keep + Tweak' formula whenever you give peer feedback—whether spoken aloud, signed, written on a card, or selected on an AAC board. Keep = one concrete form habit you actually saw work ('Your knee bend was balanced'). Tweak = one friendly, specific change for the next rep ('Next try, follow through straight toward the rim'). Keep it respectful, specific to what happened, and focused on the movement rather than the person.",
    transfer: {
      setting: "After-school robotics or drama rehearsal",
      prompt:
        "During a theater rehearsal, Jordan watches a teammate deliver every line at a clear, steady pace while speaking softly so the back row cannot hear. How does the PE strength-and-cue model transfer here?",
      choices: [
        "Your steady pace never rushed a line; next run, project your voice toward the back row",
        "Nobody in the auditorium could hear a single line you read, so start completely over",
        "Everything in that scene sounded awesome—just keep using that exact same quiet volume",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Watching a peer practice floor-hockey push strokes, Malik sees the peer start with the blade snugly against the ball (good) while stopping the stick abruptly at contact instead of following through (needs adjustment). Which comment meets the peer-feedback standard?",
      choices: [
        "Cool stick work out there today—let's pack up our gear and rotate stations now",
        "You cradled the ball cleanly on the blade; next try, sweep low toward the cone on follow-through",
        "Your push stroke looked stiff and awkward—step aside and watch how I shoot it instead",
      ],
      correct: 1,
      rubric: {
        what: "Delivers peer feedback pairing one observable strength with one specific, actionable next-attempt cue",
        notYet: "Offers only vague praise, harsh judgment, or multiple disconnected corrections untied to observed form.",
        partly: "Names either a specific strength OR an improvement cue, yet leaves out the balancing second half.",
        yes: "Names one concrete observed strength and one focused, respectful movement cue ready for the next practice try.",
      },
    },
  },

  "aivo.physical-education.7.test-ad-claims": {
    materials: "sample food-package front ads paired with Nutrition Facts labels, ingredient-list highlighters, and claim-check worksheets",
    stimulus:
      "Label-Check Evidence Rules — 1) Check 'Servings Per Container' first and multiply nutrients if consuming the full package. 2) Ingredients are listed in descending order by weight (the first 2–3 ingredients make up most of the product). 3) Compare front-of-package buzzwords ('natural', 'energy', 'fruit-flavored') against actual Added Sugars, Fiber, Protein, Sodium, and Caffeine facts.",
    teach:
      "Food and beverage companies spend billions designing bright package fronts and influencer posts with catchy buzzwords like 'Real Fruit Energy!', 'Low Sugar!', or 'Athlete Fuel!'—yet marketing claims often leave out critical context. Testing an ad claim means flipping straight to the Nutrition Facts panel and ingredient list: check how many servings hide inside one bottle or bag, see whether sugar or refined syrups appear in the top two ingredients by weight, and check added sugars, protein, fiber, and caffeine. Label evidence never tells you to shame any food; it simply lets you make informed choices based on facts instead of hype.",
    guided: {
      prompt:
        "A bottled iced tea advertises 'Only 9g Added Sugar!' in huge letters on the front. Flipping to the Nutrition Facts label reveals '3 servings per bottle; 9g Added Sugars per serving.' How much added sugar is actually in the full bottle?",
      choices: [
        "9 grams total regardless of bottle size",
        "3 grams total because you divide 9 by 3 servings",
        "27 grams total because 3 servings times 9 grams equals 27 grams",
      ],
      correct: 2,
      hint: "Multiply the added sugar per serving (9g) by the number of servings inside the whole bottle (3).",
    },
    practice: {
      prompt:
        "An influencer holds up a 'Real Berry Power Bar!' claiming it is packed with fresh berries. The ingredient list reads: 'Corn syrup, sugar, palm kernel oil, crisp rice, soy protein, natural and artificial berry flavor, red 40, blue 1.' What does the label evidence show?",
      choices: [
        "The bar contains sweeteners and oils as its main ingredients and lists flavorings/dyes rather than whole berries",
        "Whole fresh berries are the largest ingredient by weight in the bar",
        "Corn syrup and sugar appear first only because ingredients are sorted alphabetically",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each marketing ad claim to the exact label section that tests whether the claim holds up.",
      pairs: [
        ["'Only 100 calories per serving!' on a big snack bag", "Servings Per Container and Calories per serving"],
        ["'Made with whole oats and real strawberries!'", "Ingredient list order by weight"],
        ["'Clean athletic focus drink—zero sugar!'", "Caffeine milligrams and stimulant warnings on label"],
        ["'Packed with muscle-building protein!'", "Grams of Protein per serving on Nutrition Facts"],
      ],
    },
    check: {
      prompt:
        "A fitness influencer posts a glowing review of a 'Turbo Hydration Mix' with a tiny '#ad' tag in the corner, claiming it beats plain water for every student. What should a savvy 7th grader check first?",
      choices: [
        "How many likes and heart emojis the video received in the first hour",
        "That the post is a paid promotion, and inspect the actual Nutrition Facts, caffeine, and added-sugar content independently",
        "Buy a full case right away because influencers are legally required to test products in school labs",
      ],
      correct: 1,
    },
    reteach:
      "Treat every food ad or sponsored video like a hypothesis that needs label proof. Run the 3-Spot Flip Check: Spot 1—Servings per container (multiply if you drink or eat the whole pack). Spot 2—Top three ingredients (remember they are ordered heaviest to lightest, never alphabetically). Spot 3—Added sugars, protein, fiber, and hidden caffeine. That thirty-second check separates real nutrition from clever packaging without labeling foods 'good' or 'bad.'",
    transfer: {
      setting: "Grocery-store snack aisle",
      prompt:
        "Choosing a trail snack before a weekend hike, Tessa compares two granola boxes. Box A shouts 'LIGHT & FIT!' on the front yet lists 16g added sugar and 1g fiber; Box B has a plain front yet lists 'Whole rolled oats, roasted almonds, dried cranberries' with 5g added sugar, 4g fiber, and 5g protein. Which label better matches steady trail fuel?",
      choices: [
        "Box A strictly because its front-of-box slogan highlights light athletic words",
        "Neither box supplies usable carbohydrates or energy for an afternoon trail hike",
        "Box B because whole oats, higher fiber, and protein provide steadier trail fuel",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A colorful pouch labeled '100% Natural Sports Fuel' shows '2.5 servings per pouch; 8g Added Sugar per serving; 1g Protein; 0g Fiber; 120mg Caffeine per serving.' Which evaluation tests the ad claim accurately against label evidence?",
      choices: [
        "The full pouch packs 20g added sugar, minimal protein, and 300mg caffeine—unsafe for teens despite the ad",
        "The full pouch contains only 8g sugar total and makes a safe caffeine-free option for middle-school PE",
        "The word 'Natural' printed across the front proves the pouch contains zero caffeine or added sweeteners",
      ],
      correct: 0,
      rubric: {
        what: "Evaluates food/drink marketing and influencer claims against serving math, ingredient order, and Nutrition Facts evidence",
        notYet: "Accepts front-of-package slogans or influencer posts at face value without checking serving size or ingredients.",
        partly: "Checks one label line such as sugar per serving, yet overlooks multi-serving containers or ingredient order.",
        yes: "Multiplies multi-serving panels accurately, reads ingredient weight order, spots hidden stimulants/sugars, and weighs claims objectively.",
      },
    },
  },

  "aivo.physical-education.7.water-versus-sports-drink": {
    materials: "supplied youth hydration decision guide, activity duration/heat scenario cards, and bottle-label comparison strips",
    stimulus:
      "Youth Hydration Guide — Everyday PE, recess, and practices under 60 minutes in mild/moderate weather: plain water meets hydration needs best. Prolonged vigorous activity lasting over 60 minutes, heavy sweating in hot/humid heat, or back-to-back tournament matches: water plus a carbohydrate-electrolyte sports drink (or water + salty/carb snack) can help replace sweat sodium and fuel. Caffeinated energy drinks are never recommended for youth hydration.",
    teach:
      "Staying hydrated keeps body temperature regulated, joints moving smoothly, and focus sharp—yet not every drink fits every activity setting. For ordinary 40-minute PE classes, afternoon practices under an hour, and routine school days, plain water does the job cleanly without unnecessary added sugars. When middle schoolers engage in continuous vigorous activity lasting more than 60 minutes—especially in hot, humid weather or across back-to-back weekend tournament matches with heavy sweating—pairing water with an electrolyte-carbohydrate sports drink (or water plus a light snack) can help replace lost sodium and energy, while caffeinated energy drinks should always be skipped.",
    guided: {
      prompt:
        "Jordan finishes a 40-minute indoor 7th-grade PE badminton class in an air-conditioned gym. Using the supplied hydration guide, which drink best fits this activity setting?",
      choices: [
        "A 16-ounce caffeinated energy drink for quick alertness",
        "Plain cool water before, during, and after class",
        "Two large bottles of sugary sports drink right after class",
      ],
      correct: 1,
      hint: "Indoor sessions under 60 minutes with mild sweating are cleanly met by plain water.",
    },
    practice: {
      prompt:
        "When does the youth hydration guide indicate that an electrolyte-and-carbohydrate sports drink may become a useful addition alongside water?",
      choices: [
        "While resting comfortably on the couch watching a movie after school",
        "During a 25-minute gentle seated stretching routine in a cool classroom",
        "During continuous vigorous play over 60 minutes in hot, humid conditions",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each activity setting to the best-fitting hydration choice from the youth hydration guide.",
      pairs: [
        ["45-minute indoor wheelchair basketball PE class", "Plain water"],
        ["90-minute humid Saturday cross-country or track meet with heavy sweat", "Water plus electrolyte-carb sports drink option"],
        ["30-minute neighborhood brisk walk on a cool evening", "Plain water"],
        ["12-year-old asking about a caffeinated energy drink before practice", "Avoid—not a safe youth hydration drink"],
      ],
    },
    check: {
      prompt:
        "Why are caffeinated energy drinks completely different from electrolyte sports drinks—and unsafe for middle-school hydration?",
      choices: [
        "Energy drinks contain high caffeine and stimulants that elevate heart rate and disrupt sleep instead of safely rehydrating",
        "Energy drinks are packed as dry powders with zero liquid water inside the can to quench thirst",
        "Electrolyte sports drinks contain three times more added caffeine per ounce than energy drinks do",
      ],
      correct: 0,
    },
    reteach:
      "Ask two simple questions from the hydration guide before choosing a bottle: How long is the vigorous activity, and how heavy is the heat and sweat? Under 60 minutes or moderate indoor play -> Plain water wins every time. Over 60 minutes of nonstop vigorous effort or hot tournament doubleheaders -> Water stays your base, and adding an electrolyte-carb sports drink (or water plus pretzels and orange slices) helps replace sodium and fuel. And keep caffeinated energy drinks completely off the hydration list.",
    transfer: {
      setting: "All-day weekend adaptive swim meet",
      prompt:
        "Maya swims three intense heats across a humid three-hour outdoor meet with brief breaks between events. Which hydration strategy matches this long event best?",
      choices: [
        "Avoid drinking any fluids until the entire three-hour outdoor meet finishes so she feels lighter",
        "Sip water steadily throughout and add an electrolyte-carb drink or fruit with crackers between heats",
        "Drink two high-caffeine energy shots right on the pool deck before lining up for her second heat",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Compare two teammates' plans: Mateo brings plain water for a 45-minute indoor PE volleyball class; Priya brings water plus a sports drink option for a 95-minute hot August field-hockey scrimmage. How do both plans align with the hydration guide?",
      choices: [
        "Mateo should switch to caffeinated energy drinks while Priya skips all liquids during hot practices",
        "Neither plan fits the hydration guide because electrolyte sports drinks are required for every 10-minute warm-up",
        "Both fit well: water covers Mateo's 45-minute indoor class, while Priya's 95-minute hot scrimmage warrants added electrolytes",
      ],
      correct: 2,
      rubric: {
        what: "Selects plain water for ordinary <60-min sessions, recognizes when prolonged hot vigorous events warrant electrolytes/carbs, and excludes energy drinks",
        notYet: "Recommends sports drinks for brief light play or confuses caffeinated energy drinks with safe athletic hydration.",
        partly: "Chooses plain water for indoor PE, yet cannot explain what duration or sweat conditions change the choice.",
        yes: "Applies duration, intensity, and heat criteria from the hydration guide accurately across everyday and prolonged settings.",
      },
    },
  },

  // =========================================================================
  // GRADE 8 (14 skills)
  // =========================================================================

  "aivo.physical-education.8.conflict-routine-play": {
    materials: "a four-step Play-Reset routine card (Pause, Listen, Restate, Agree), court boundary cones, and AAC script tiles",
    teach:
      "Competitive middle-school games run hot—a close out-of-bounds call, a contested foul in a self-officiated scrimmage, or confusion over a rotation can escalate quickly if players talk over each other. Applying a four-step conflict-resolution routine keeps self-officiated play fair and moving: 1) PAUSE live play safely so nobody argues mid-action; 2) LISTEN without interrupting while the other player states what they saw; 3) RESTATE their view accurately in one neutral sentence so they know they were heard; and 4) AGREE on a clear restart rule (such as replaying the point or alternating possession) and resume play immediately.",
    guided: {
      prompt:
        "During a self-officiated 8th-grade pickleball match, Maya calls Omar's baseline shot out while Omar insists it caught the painted edge. Both start raising their voices. Which action applies Step 1 and Step 2 of the conflict routine?",
      choices: [
        "Hold the ball to pause play, let Maya explain what she saw on her side without interrupting, and then share Omar's perspective calmly",
        "Keep serving immediately while shouting louder over each other to claim the point",
        "Walk off the court and refuse to finish the PE period until the teacher picks a winner",
      ],
      correct: 0,
      hint: "Stop play cleanly first, then give each player uninterrupted space to describe what happened.",
    },
    practice: {
      prompt:
        "In a 3v3 wheelchair basketball scrimmage, Leo thinks his chair was bumped during a shot while Jordan says his chair stayed stationary in legal position. After listening to Leo, which line shows Step 3 (Restate)?",
      choices: [
        "You always complain whenever you miss a shot, so stop making excuses",
        "So from your angle, you felt contact on your right rim as you lifted for the shot—did I hear that accurately?",
        "Let's forget what happened and just give my team two free points right now",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each player statement during a contested PE scrimmage to its step in Pause -> Listen -> Restate -> Agree.",
      pairs: [
        ["Hold up, let's freeze the ball for twenty seconds so we can sort this out", "Step 1: Pause"],
        ["Letting a teammate finish explaining their view without interrupting", "Step 2: Listen"],
        ["You're saying the ball clipped the cone before crossing the goal line, right?", "Step 3: Restate"],
        ["Since neither side had a clean angle, let's do-over the check ball at the top", "Step 4: Agree on restart"],
      ],
    },
    check: {
      prompt:
        "Why does restating a teammate's or opponent's view before proposing a restart help settle competitive disagreements?",
      choices: [
        "Because restating proves the other player was definitely mistaken about the play",
        "Because restating uses up the entire class period so the game automatically ends in a tie",
        "Because confirming you understood their point lowers defensiveness and makes agreeing on a fair restart much easier",
      ],
      correct: 2,
    },
    reteach:
      "Memorize the four-beat reset: Pause -> Listen -> Restate -> Agree. Pausing halts frustration before it spills into rough play; Listening lets both sides cool down; Restating ('You saw X, and I saw Y') turns an argument into a shared problem; and Agreeing on a pre-set fair tiebreaker—like rock-paper-scissors, alternating check-ball, or replaying the point—gets everyone right back into competitive play with mutual respect.",
    transfer: {
      setting: "Pickup neighborhood ultimate disc game",
      prompt:
        "In a weekend pickup ultimate game with no referee, two players disagree about whether a receiver's foot touched in bounds on a diving catch. Using the four-step routine, what is the cleanest Step 4 agreement?",
      choices: [
        "Agree on the standard self-officiated reset—send the disc back to the thrower for a contested do-over and resume play",
        "Spend fifteen minutes arguing until one player quits and takes the disc home",
        "Have both teams surround the catch spot and shout votes over each other",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "During an intense 8th-grade floor hockey scrimmage, two teammates clash over who should drop back on defense after a turnover. Which sequence models all four parts of the conflict-resolution routine?",
      choices: [
        "Argue loudly during live play over coverage while the opposing team scores two easy goals",
        "Pause briefly, hear both views, restate them, and agree 'closest player guards middle' to restart",
        "Keep silent about the disagreement and refuse to pass to each other for the rest of the match",
      ],
      correct: 1,
      rubric: {
        what: "Applies Pause, Listen, Restate, and Agree steps to resolve competitive-play disagreements and resume cleanly",
        notYet: "Escalates arguments during live play, interrupts peers, or leaves play stalled without a fair restart.",
        partly: "Pauses play and suggests a restart, yet skips listening or restating the other player's perspective.",
        yes: "Executes all four routine steps calmly—pausing, listening, neutrally restating, and agreeing on a clear restart.",
      },
    },
  },

  "aivo.physical-education.8.connect-friend-help": {
    materials: "peer-support listening stems, safety-handoff scenario cards, school-adult contact cards, and 988 reference cards",
    teach:
      "Being a loyal friend in middle school does NOT mean trying to play therapist alone or keeping dangerous secrets—it means listening with steady care and helping bridge your friend to a trusted adult who has the training to help. Listen without judging, minimizing ('Just get over it'), or taking over the conversation; validate that what they are carrying matters; and offer a concrete warm handoff, such as walking together to the school counselor, texting a parent together, or calling/texting 988. If a friend ever hints at hurting themselves or feeling unsafe, you MUST involve a trusted adult immediately even if your friend asks you to keep it secret—protecting their life always comes first.",
    guided: {
      prompt:
        "In a fictional scenario, 8th grader Nadia tells her best friend Priya after practice, 'I feel completely hopeless lately and I don't think anyone would care if I disappeared—please promise not to tell anyone.' What is Priya's safest, most caring response?",
      choices: [
        "Promise strict secrecy so Nadia stays calm with her, and head home without telling any adult",
        "Laugh it off and remind Nadia that everyone feels down on Mondays so she should stop worrying",
        "Say 'Your safety matters too much to hide—let's tell Coach Patel or the counselor together now'",
      ],
      correct: 2,
      hint: "Whenever safety or hopelessness shows up, protecting your friend by involving a trusted adult outweighs keeping a secret.",
    },
    practice: {
      prompt:
        "Fictional student Marcus notices his close friend Devon has been visibly overwhelmed, snapping in class, and sitting alone for two weeks. Marcus wants to check in supportively. Which opening response shows active listening?",
      choices: [
        "Hey Devon, things have seemed heavy lately—I'm here to listen, and we can loop in Ms. Chen too",
        "You have been acting way too dramatic in class lately—try thinking positive thoughts and move on",
        "Tell everyone sitting at the lunch table about Devon's mood swings so teammates notice him",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each peer response to a distressed friend into supportive listening/handoff or an unhelpful reaction.",
      pairs: [
        ["Offering to walk with a friend to the school counselor's office", "Supportive warm handoff"],
        ["Promising never to tell any adult after a friend mentions self-harm", "Unsafe secrecy"],
        ["Listening calmly without interrupting and checking if they feel safe", "Supportive active listening"],
        ["Telling a distressed friend 'Other people have it worse, get over it'", "Minimizing distress"],
      ],
    },
    check: {
      prompt:
        "Why is a 'warm handoff'—offering to walk with a friend to a counselor or sit beside them while they message a parent or 988—often more effective than only saying 'You should call someone'?",
      choices: [
        "Because school policy prohibits any 8th-grade student from entering a counseling office alone",
        "Because starting feels intimidating during distress, and a steady friend lowers the barrier to help",
        "Because once two classmates walk down the hallway together, trained adult help is no longer needed",
      ],
      correct: 1,
    },
    reteach:
      "Remember the three-part peer-support bridge: Listen -> Validate -> Connect. Listen calmly without lecturing or gossiping; Validate that their struggle is real and they do not have to carry it solo; Connect them to a trusted adult—school counselor, social worker, parent, nurse, coach, or 988 (call/text)—walking alongside them when possible. And hold one non-negotiable boundary: if a friend expresses self-harm, abuse, or safety danger, tell a trusted adult right away even if they asked for secrecy.",
    transfer: {
      setting: "Evening text message from a teammate",
      prompt:
        "At 8:30 p.m., fictional 8th grader Sofia receives a message from a teammate saying she feels completely overwhelmed, cannot stop crying, and does not feel safe alone tonight. Sofia cannot visit in person. What should Sofia do?",
      choices: [
        "Silence her phone until morning homeroom so she does not accidentally intrude on family time",
        "Try to counsel the teammate over text all night by herself without alerting any parent or adult",
        "Reply with care, tell her own parent right away to contact the teammate's family, and share 988",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Evaluate three fictional reactions when a friend confides ongoing intense anxiety that makes school unbearable. Which reaction demonstrates strong peer listening and a safe adult handoff?",
      choices: [
        "Listen without judgment, affirm they deserve real support, and walk together to a counselor or parent",
        "Share screenshots of their private anxiety messages in a team chat hoping someone else steps in",
        "Promise strict lifelong secrecy between the two of them and suggest skipping school all month",
      ],
      correct: 0,
      rubric: {
        what: "Models empathetic non-judgmental listening, rejects unsafe secrecy, and executes a warm handoff to a trusted adult",
        notYet: "Promises secrecy around safety risks, dismisses a friend's distress, or attempts to handle crisis support alone.",
        partly: "Listens kindly to the friend, yet hesitates to bring in a trusted adult when distress persists or feels unsafe.",
        yes: "Listens empathetically, prioritizes safety over secrecy, and facilitates a concrete warm handoff to a trusted adult or 988.",
      },
    },
  },

  "aivo.physical-education.8.create-fitness-plan": {
    materials: "a four-week fitness-plan matrix, neighborhood/home accessibility audit card, FITT menu, and recovery-day icons",
    stimulus:
      "Sustainable Multi-Week Fitness Plan Criteria — 1) Realistic access: uses spaces, equipment, and mobility adaptations you actually have (home floor, park path, school gym, community pool, wheelchair/seated gear). 2) Enjoyment & variety: pairs aerobic, strength/bone-building, and mobility activities you want to repeat. 3) Gradual progression & recovery: builds steadily with planned rest or light-recovery days.",
    teach:
      "The best multi-week personal fitness plan is never a punishing boot camp copied off a fitness influencer—it is a sustainable routine built around places you can genuinely access, movement modes you actually enjoy, and built-in recovery days. A strong 3-to-4-week plan specifies FITT details across aerobic movement, muscle/bone-strengthening sessions (at least 3 days/week for youth), and gentle mobility, while matching real transportation, weather backups, and standing or seated options. When a plan fits your real schedule and preferences, you are far more likely to stick with it past Week 1.",
    guided: {
      prompt:
        "Liam wants to build a 4-week fitness plan. He enjoys music-driven seated/standing strength circuits and neighborhood trail rolling, has zero gym membership, and gets busy every Wednesday with band practice. Which plan design fits his real life best?",
      choices: [
        "Require an expensive downtown weight-club membership 7 days/week including two hours every Wednesday",
        "Schedule Mon/Thu trail cardio and Tue/Sat home bodyweight-and-band circuits with music, keeping Wednesday as a light-stretch recovery day",
        "Plan zero workouts during Weeks 1–3 and schedule one 5-hour marathon session on the last Sunday",
      ],
      correct: 1,
      hint: "Anchor the schedule to free accessible places, enjoyable activities, and real weekly commitments.",
    },
    practice: {
      prompt:
        "Why does building a rain/weather indoor backup (such as an indoor dance video, hallway walk, or resistance-band circuit) strengthen a multi-week outdoor plan?",
      choices: [
        "Because outdoor movement is banned whenever clouds appear in the sky",
        "Because indoor workouts always double heart rate compared with outdoor workouts",
        "Because an accessible backup prevents one rainy week from derailing the entire multi-week routine",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each multi-week personal fitness plan component to the purpose it serves across Weeks 1–4.",
      pairs: [
        ["Choosing home bands, school track, and free park paths", "Ensures realistic everyday access"],
        ["Pairing favorite music, friends, or enjoyed sports into sessions", "Supports long-term motivation and enjoyment"],
        ["Scheduling 1–2 light recovery or mobility days each week", "Allows muscles to repair and prevents burnout"],
        ["Increasing duration by 5 minutes in Week 3 after steady Weeks 1–2", "Applies safe gradual progression"],
      ],
    },
    check: {
      prompt:
        "Elena designs a 4-week plan combining 3 days of brisk swimming or cycling, 2 days of bodyweight/resistance-band strength, and 2 lighter stretch/walk days, with a modest Time bump in Week 3. What makes this plan balanced?",
      choices: [
        "It blends aerobic, strength, and recovery across accessible modes with gradual progression rather than extreme overload",
        "It forces every single day to be identical max-effort running with zero rest",
        "It skips aerobic and strength training entirely in favor of watching sports clips",
      ],
      correct: 0,
    },
    reteach:
      "Build any multi-week plan with the 4-A Checklist: Accessible (can I actually get to the space and gear for free or with what I have?), Appealing (do I genuinely like at least part of these movements?), All-Around (does it include aerobic stamina, strength, and rest/mobility days?), and Adaptable (do I have a weather backup and gentle progression across Weeks 1 to 4?). Fitness is lifelong self-care, never a punishment.",
    transfer: {
      setting: "Summer-break personal movement calendar",
      prompt:
        "During July without school PE class, Omar wants to stay active across four weeks while sharing a small apartment and a nearby community park. Which plan turns his real surroundings into a workable 4-week schedule?",
      choices: [
        "Schedule five days a week at an ice-skating rink located forty miles away without a ride",
        "Alternate park walks or hoops (3 days) with apartment band-strength and stretching (2 days), nudging time in Week 3",
        "Skip writing any weekly schedule and promise to sprint ten straight miles whenever bored",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Review two 8th-grade 3-week fitness plans. Plan A schedules 7 consecutive days of 90-minute high-impact sprints at a paid gym the student cannot reach. Plan B schedules 4 accessible sessions/week of enjoyed wheelchair track pushes, resistance bands, and swim laps plus planned recovery days and a small Week 3 Time increase. Which plan meets middle-school fitness-planning criteria?",
      choices: [
        "Plan A because higher daily volume guarantees faster success regardless of access or rest",
        "Neither plan works because fitness plans require daily weights at a commercial gym",
        "Plan B because it aligns FITT progression, recovery, real accessibility, and personal enjoyment for sustained adherence",
      ],
      correct: 2,
      rubric: {
        what: "Designs a realistic multi-week personal fitness plan balancing access, enjoyment, variety, recovery, and gradual progression",
        notYet: "Designs an inaccessible, all-out, or rest-free routine disconnected from real schedules and resources.",
        partly: "Lists enjoyable accessible activities, yet omits multi-week progression, recovery days, or balanced fitness components.",
        yes: "Constructs an accessible, enjoyable multi-week FITT schedule blending aerobic, strength, recovery, backups, and gradual progression.",
      },
    },
  },

  "aivo.physical-education.8.design-inclusive-game": {
    materials: "STEP adaptation framework cards (Space, Task, Equipment, People), court diagrams, and adapted-equipment specs",
    stimulus:
      "STEP Framework for Inclusive Game Design — Space (court zones, boundary width, target distance), Task (rule tweaks like two-bounce option or passing requirement), Equipment (lighter/larger/audible balls, lower targets, ramps, varied implements), People (balanced team roles and match-ups) — preserving genuine tactical challenge for every competitor.",
    teach:
      "Designing an inclusive game modification does NOT mean stripping away strategy or giving patronizing free points—it means thoughtfully adjusting Space, Task, Equipment, or People (the STEP framework) so athletes with different mobility, sensory, or motor needs compete together while keeping the game's core tactical challenge alive. For example, wheelchair tennis uses the exact same court, scoring, and strategic shot placement as standing tennis with one crisp Task tweak: the ball may bounce twice instead of once for seated players. Strong adaptations remove unfair barriers without removing authentic competition.",
    guided: {
      prompt:
        "An 8th-grade PE class plays small-sided badminton with both standing players and two players using manual wheelchairs. Which STEP modification preserves real net-game strategy and challenge for everyone?",
      choices: [
        "Allow one controlled floor bounce for seated players or use slightly slower feathered/foam shuttles while keeping full court placement and rally scoring",
        "Ban opponents from ever aiming shots away from the seated players so every point is handed over uncontested",
        "Ask wheelchair users to keep score on the bleachers instead of competing on the court",
      ],
      correct: 0,
      hint: "Look for a rule or equipment tweak that removes an access barrier while keeping real positioning and strategy intact.",
    },
    practice: {
      prompt:
        "In a mixed-ability soccer unit that includes a classmate with low vision, which Equipment-and-Task adaptation lets everyone compete genuinely together?",
      choices: [
        "Turn off all gym lights and forbid anyone from speaking during the match",
        "Use a high-contrast audible bell ball with clear verbal teammate location cues while keeping real passing lanes and defense",
        "Remove the goals and defenders completely so nobody has to make tactical decisions",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each inclusive game modification to its STEP design category.",
      pairs: [
        ["Adding a wide sideline channel with clear unobstructed turning lanes", "Space modification"],
        ["Allowing two bounces before a return in mixed standing/seated pickleball", "Task (rule) modification"],
        ["Offering a bowling/boccia ramp, high-contrast ball, or lightweight paddle", "Equipment modification"],
        ["Balancing teams with equal mixes of roles and pairing defenders fairly", "People modification"],
      ],
    },
    check: {
      prompt:
        "Why is a rule like 'defenders must stand frozen whenever Player X touches the ball' considered a poor inclusive game design?",
      choices: [
        "Because freezing defenders makes the court lines disappear",
        "Because defenders are required to tackle every ball-carrier in middle-school PE",
        "Because removing all real defense feels patronizing and eliminates the authentic strategic challenge of the game",
      ],
      correct: 2,
    },
    reteach:
      "Test every inclusive game redesign with two sharp questions: 1) Does this STEP tweak (Space, Task, Equipment, or People) give every player real, equitable access to play actively? 2) Does the heart of the game—making tactical reads, aiming into space, defending fairly, and earning points—still feel genuinely challenging and fun for ALL competitors? When both answers are yes, you have real inclusive design.",
    transfer: {
      setting: "Unified community boccia and bowling league",
      prompt:
        "A community center wants players with limited grip strength and players with full arm throw strength to compete in the same target-ball tournament without losing precision challenge. Which modification achieves that?",
      choices: [
        "Offer aiming ramps and pointers alongside underhand rolls to the exact same scoring targets",
        "Award automatic ten-point head-start bonuses to every ramp player before the match begins",
        "Divide the participants into two totally separate games played on opposite days of the week",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "An 8th-grade team is redesigning 4v4 basketball so standing and seated athletes compete together with real defensive and offensive challenge. Which design best upholds both access and tactical rigor?",
      choices: [
        "Prohibit every player from playing defense or rebounding so all shots score uncontested",
        "Add a lowered side hoop worth equal points, clear lane spacing, and full team offense and defense",
        "Limit seated teammates to passing the ball in from the sideline instead of scoring on court",
      ],
      correct: 1,
      rubric: {
        what: "Applies STEP modifications that enable equitable mixed-ability competition while preserving authentic tactical challenge",
        notYet: "Sidelines players with access needs or removes genuine competition through patronizing free-point rules.",
        partly: "Applies one STEP change for access, yet accidentally weakens the game's core strategic challenge.",
        yes: "Selects targeted Space, Task, Equipment, or People adjustments that uphold full access and genuine competitive challenge together.",
      },
    },
  },

  "aivo.physical-education.8.diagnose-tactical-problem": {
    materials: "scrimmage observation clipboards, mini-court magnetic boards, 3-question breakdown cards, and tactic-fix cards",
    teach:
      "When a team struggles during a scrimmage—losing possession repeatedly, surrendering wide-open layups, or getting trapped in one corner—great middle-school players step back and diagnose the tactical root cause before proposing a fix. Instead of blaming a single teammate ('Just play harder!'), watch what keeps happening across three consecutive possessions: Is our spacing collapsed? Are we failing to transition back to guard the middle? Are opponents exploiting an unguarded back zone? Naming the exact structural breakdown lets you propose one concrete positional or strategic adjustment that fixes the team's next option.",
    guided: {
      prompt:
        "Watching 5 minutes of an 8th-grade 4v4 soccer scrimmage, Elena notices her team loses the ball four straight times on goal kicks because all three field players sprint 40 yards downfield behind defenders, leaving zero short support options near the keeper. What tactical adjustment fixes this breakdown?",
      choices: [
        "Tell the goalkeeper to close eyes and punt harder into the same crowded spot",
        "Keep all three players huddled together behind the opposing strikers",
        "Drop two teammates wide into open short support channels while one stretches deep to open clean first-pass lanes",
      ],
      correct: 2,
      hint: "Look at what blocked the team's very first pass: lack of short, wide support lanes.",
    },
    practice: {
      prompt:
        "In a 4v4 wheelchair basketball game, Team Green gives up four consecutive uncontested shots from right under the hoop because all four defenders chase the ball-handler out near the three-point line. What is the tactical diagnosis and fix?",
      choices: [
        "Diagnosis: over-chasing the ball leaves the paint unguarded; Fix: keep one on-ball defender while teammates protect the middle lane and help angles",
        "Diagnosis: the basketball is too bouncy; Fix: switch to a smaller hoop at halftime",
        "Diagnosis: players need to shout louder; Fix: send all four defenders even farther past mid-court",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each recurring game-play breakdown to the targeted tactical adjustment that solves it.",
      pairs: [
        ["Ball-carrier keeps getting trapped along the sideline with no outlets", "Add a trail support angle and opposite-side diagonal cut"],
        ["Opponents score repeatedly with short drops in badminton doubles", "Assign front player closer to cover the net while back player guards deep"],
        ["Outfielders let line drives bounce past them for extra bases", "Deepen outfield starting depth and assign inline throw backups"],
        ["Team surrenders repeated fast-break goals after turnovers", "Designate one safety defender to drop back immediately to protect the middle"],
      ],
    },
    check: {
      prompt:
        "Why is diagnosing a repeating spatial or positioning pattern across three possessions much more effective than yelling 'Try harder!' during a timeout?",
      choices: [
        "Because yelling during a timeout violates official middle-school sportsmanship rules automatically",
        "Because identifying the exact structural bottleneck gives every teammate a specific positional role change they can execute right away",
        "Because effort never matters once players learn a tactical diagram",
      ],
      correct: 1,
    },
    reteach:
      "Use the 3-Step Tactical Doctor Routine during timeouts or film review: 1) Spot the Pattern (what broke down twice or more in a row—not a lucky bounce); 2) Name the Cause (spacing too tight, missing help defender, uncovered zone, or no short outlet); 3) Prescribe ONE Clear Fix (one concrete shift everyone can see and test over the next three plays). One crisp tactical tweak solves more problems than ten vague pep talks.",
    transfer: {
      setting: "Volleyball doubles timeout strategy",
      prompt:
        "During a seated volleyball set, Maya and Jordan lose four straight points to serves landing right in the seam between them because both players hesitate waiting for the other to move. Which timeout adjustment fixes the seam problem?",
      choices: [
        "Have both players stay completely silent with backs angled away from the middle",
        "Shift both players tightly against the front net where deep serves rarely land",
        "Assign clear seam ownership ('left player takes middle') plus early 'Mine!' calls",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Observing an 8th-grade floor hockey scrimmage, Omar notes that Team Gold controls the puck along the boards yet never creates a clean shot because all three forwards stand clustered on the same left wall while the right slot stays empty. Which diagnosis and proposal best solves the issue?",
      choices: [
        "Problem: left-wall bunching blocks lanes; Fix: shift one forward to the open right slot and one high at center",
        "Problem: the gym court is far too wide; Fix: pull the trailing defender onto the left wall with the three forwards",
        "Problem: passing wastes scoring chances; Fix: forbid passing and shoot straight through three sticks from the wall",
      ],
      correct: 0,
      rubric: {
        what: "Diagnoses a recurring tactical breakdown from play evidence and proposes one concrete positional or strategic fix",
        notYet: "Blames individual effort vaguely or proposes changes unrelated to the recurring spatial or role breakdown.",
        partly: "Identifies what went wrong during play, yet proposes an unclear or overly complex fix teammates cannot apply.",
        yes: "Pinpoints the recurring tactical bottleneck from observed play and prescribes one actionable adjustment that restores team options.",
      },
    },
  },

  "aivo.physical-education.8.game-skill-control": {
    materials: "small-sided game rotation cards, sport-skill control checklists, cones, balls/implements, and video-clip pause cards",
    teach:
      "Demonstrating crisp technique in an unguarded line drill is one thing; keeping that same control during full small-sided game play when defenders close in, angles change, and fatigue climbs is the true Grade 8 benchmark. Game skill control relies on three connected habits: preparing your body or chair early before the ball arrives, choosing a controlled speed you can execute accurately under pressure, and recovering smoothly into ready stance right after each touch. Digital prompts check your technical-control judgment across changing game contexts, while physical execution is verified live by an authorized PE educator across standing and adapted modes.",
    guided: {
      prompt:
        "In a 4v4 soccer game, Mateo traps cleanly during calm warm-up drills, yet during tight match pressure he swings wildly on his first touch so the ball pops five yards straight to an opponent. What adjustment restores skill control in live play?",
      choices: [
        "Close his eyes and swing harder on contact so the ball clears farther down the field",
        "Scan early before the pass arrives and take a soft angled touch away from pressure",
        "Avoid requesting passes altogether whenever a defender stands anywhere near mid-field",
      ],
      correct: 1,
      hint: "Early scanning plus a cushioned first touch away from pressure keeps technique steady when game pace climbs.",
    },
    practice: {
      prompt:
        "During a lively badminton game, Priya's clear shots sail out past the baseline whenever rallies stretch past six hits because she abandons her sideways setup and leans backward off-balance. How does she preserve control as play speeds up?",
      choices: [
        "Swing harder off her back heel to overpower the shuttle across the net",
        "Aim every return low into the net tape so long rallies end right away",
        "Recover promptly toward base between hits to set her shoulders sideways cleanly",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each shifting game pressure moment to the technique-control adjustment that keeps execution reliable.",
      pairs: [
        ["Defender closes quickly as you receive a pass in basketball", "Use a balanced triple-threat catch and protect the ball near hip"],
        ["High bouncing ball approaches in a tight soccer midfield", "Cushion with relaxed instep or thigh into open space"],
        ["Deep corner clear pulls you wide in wheelchair or standing badminton", "Keep balanced base, high controlled return, then recover toward center"],
        ["Transitioning from dribble to pass in floor hockey under pressure", "Cradle puck on blade smoothly and keep head up before sweeping pass"],
      ],
    },
    check: {
      prompt:
        "Why does slowing your execution by just ten percent when game pressure spikes often produce BETTER small-sided game play than rushing at full frantic force?",
      choices: [
        "Smooth, controlled pace preserves form mechanics, accuracy, and decision quality instead of causing unforced turnovers",
        "Middle-school game rules penalize any player who executes smoothly during scrimmages",
        "Defenders stop guarding whenever an offensive player uses controlled form",
      ],
      correct: 0,
    },
    reteach:
      "Use the 3-C Game Control Check whenever a scrimmage gets intense: See Early (scan the ball and nearby defenders before reception), Stay Balanced (keep knees soft, torso steady, or wheelchair base aligned instead of reaching frantically), and Finish Cleanly (complete your follow-through and reset immediately for the next play). Control under shifting game demands separates consistent 8th-grade play from hit-or-miss scrambling.",
    transfer: {
      setting: "Adaptive 3v3 wheelchair handball scrimmage",
      prompt:
        "Late in a tight wheelchair handball game, Devon receives a sharp cross-court pass while a defender angles toward his right side. Which action maintains full game skill control?",
      choices: [
        "Slap wildly at the ball with one outstretched hand while rolling sideways off-balance",
        "Catch cleanly with both hands, shield on his left hip, and pass smoothly to the cutter",
        "Toss the ball blind over his shoulder without checking where his teammates moved",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "An authorized PE educator observes 8th graders applying sport skills across changing game situations (open space, tight defense, and transition). Which player profile demonstrates genuine game-context skill control?",
      choices: [
        "Performs accurate passes only in unguarded warm-up lines and loses form whenever a defender approaches",
        "Forces maximum-power shots on every possession regardless of balance or defender angle",
        "Maintains balanced setup, cushioned reception, accurate placement, and calm recovery across open play, tight pressure, and transitions",
      ],
      correct: 2,
      rubric: {
        what: "Selects early scanning, balanced setup, and controlled mechanics that sustain skill accuracy across shifting game situations",
        notYet: "Abandons core mechanics under defensive pressure or trades accuracy for frantic force during game transitions.",
        partly: "Maintains controlled form in unguarded situations, yet loses balance or reception control when defenders close in.",
        yes: "Integrates early scanning, balanced preparation, cushioned control, and prompt recovery reliably across varied live-game demands.",
      },
    },
  },

  "aivo.physical-education.8.hands-only-cpr": {
    materials: "CPR training manikin, AHA Hands-Only CPR sequence card, metronome (100–120 bpm), and trainer AED unit",
    stimulus:
      "Hands-Only CPR Reference (Teens & Adults — AHA Guidelines): 1) Check scene safety, tap shoulders & shout 'Are you okay?', check briefly for normal breathing. 2) Call 911 and send someone for an AED immediately. 3) Place heel of hand in the CENTER of the chest (lower half of breastbone), interlock other hand on top, straight arms, push hard (~2 inches deep on adult manikin) and steadily at 100–120 compressions per minute with full chest recoil.",
    teach:
      "Hands-Only CPR is a clear, life-saving response rehearsed on a training manikin with instructor guidance for a teen or adult who suddenly collapses and is unresponsive and not breathing normally (remember that occasional irregular gasping is NOT normal breathing). Step 1: Check the scene for safety, tap the person's shoulders firmly, shout 'Are you okay?', and scan for normal breathing. Step 2: Immediately direct a specific bystander to call 911 and bring an AED (or call 911 yourself on speakerphone). Step 3: Place the heel of one hand in the center of the chest with your other hand interlocked on top, shoulders over hands, elbows straight, and push hard (about 2 inches deep) and steadily at 100 to 120 compressions per minute, letting the chest rise completely between pushes—and learners who cannot perform floor compressions play vital emergency roles by directing a partner, calling 911, bringing the AED, and coaching rhythm cues.",
    guided: {
      prompt:
        "During an 8th-grade manikin rehearsal, Jordan verifies the scene is clear, taps the adult manikin's shoulders with no response, and sees no normal breathing. What must happen BEFORE starting chest compressions—or simultaneously via a named partner?",
      choices: [
        "Ensure 911 is called immediately (or placed on speakerphone) and send a named bystander to bring the nearest AED",
        "Wait five minutes to see if the person wakes up on their own before calling anyone",
        "Offer the unresponsive manikin a cup of cold water first",
      ],
      correct: 0,
      hint: "Activating 911 and getting an AED on the way immediately is essential alongside compressions.",
    },
    practice: {
      prompt:
        "When practicing adult hands-only chest compressions on a training manikin with instructor feedback, where do your hands go and what depth and rate do you target?",
      choices: [
        "Hands pressed onto the upper stomach pushing lightly at 40 compressions per minute",
        "Heel of hand on center chest, pushing ~2 inches deep at 100–120/min with full recoil",
        "Hands over the left ribs bending both elbows sharply at 200 shallow taps per minute",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each detail of adult Hands-Only CPR on a training manikin to its exact purpose or guideline.",
      pairs: [
        ["Center of the chest on the lower half of the breastbone", "Correct hand placement"],
        ["100 to 120 compressions per minute (steady 'Stayin' Alive' rhythm)", "Target compression rate"],
        ["About 2 inches deep while allowing full chest recoil", "Target depth and release"],
        ["Occasional irregular gasping after sudden collapse", "Not normal breathing — call 911 and start CPR"],
      ],
    },
    check: {
      prompt:
        "Why does allowing full chest recoil—lifting your weight off the chest completely between compressions without taking hands off—matter during CPR?",
      choices: [
        "Leaning heavily on the chest between pushes makes each compression pump twice as much air",
        "Full recoil is only necessary if an AED has already been turned on in the gymnasium",
        "Full recoil lets the heart chambers refill with blood before the next push sends oxygen to the brain",
      ],
      correct: 2,
    },
    reteach:
      "Anchor Hands-Only CPR in three crisp actions: Check -> Call -> Push Center Chest. Check scene safety, tap-and-shout, and verify no normal breathing. Call 911 on speakerphone or point to a named peer to call 911 and grab the AED. Push straight down in the center of the chest with locked elbows, about 2 inches deep, at a steady 100–120 bpm rhythm with full chest recoil, continuing until the AED prompts or EMS arrives—and remember that directing 911, fetching the AED, and coaching rhythm/depth cues are equally vital lifesaving roles on any team.",
    transfer: {
      setting: "Community recreation center lobby",
      prompt:
        "In a safety-training scenario at a community rec center, an adult collapses suddenly near the front desk, does not respond to taps, and only lets out a single strange gasp. Sofia uses a wheelchair and is alongside her friend Malik. How can they act together right away?",
      choices: [
        "Sofia calls 911 on speaker, flags staff for the AED, and cues 100–120 bpm as Malik pushes center chest",
        "Both assume they should wait because occasional gasping proves the adult is breathing normally on their own",
        "Leave the collapsed adult alone in the lobby while heading outdoors to look down the street for EMS",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "During an authorized PE instructor's manikin skills check, which step-by-step response demonstrates accurate adult Hands-Only CPR protocol?",
      choices: [
        "Skip checking the scene and breathing, tap gently on the upper collarbone at 60 bpm, and stop after ten pushes",
        "Check scene and breathing, call 911 and send for an AED, and push center chest ~2 inches at 100–120/min with recoil",
        "Check responsiveness, wait ten minutes for an adult to walk by before calling 911, and lean weight continuously on the chest",
      ],
      correct: 1,
      rubric: {
        what: "Sequences Check-Call-AED-Push steps accurately with proper hand placement, depth (~2 in), rate (100–120/min), and full chest recoil",
        notYet: "Omits 911/AED activation, confuses gasping with normal breathing, or uses incorrect hand placement/rate.",
        partly: "Remembers Check-Call-Push order, yet misses either target rate (100–120/min), center placement, or full chest recoil.",
        yes: "Executes scene/response check, immediate 911 + AED activation, and accurate center-chest compression cues on manikin scenarios.",
      },
    },
  },

  "aivo.physical-education.8.iron-calcium-sources": {
    materials: "adolescent micronutrient chart, diverse food-source cards (omnivore & plant-based), and iron-vitamin-C pairing chips",
    stimulus:
      "Adolescent Bone & Blood Nutrients — Calcium builds peak bone density during rapid teen skeletal growth (dairy, calcium-set tofu, fortified plant milks, canned salmon with bones, leafy greens like bok choy/kale). Iron builds hemoglobin in red blood cells to carry oxygen to brain and muscles as blood volume expands (beans, lentils, lean meats/poultry, fortified cereals, tofu, spinach; pairing plant iron with vitamin C boosts absorption).",
    teach:
      "During grades 6 through 8, your skeleton and circulatory system are growing at one of the fastest rates of your entire life—which is why adolescent needs for both calcium and iron rise sharply. Calcium is the primary mineral building peak bone density right now (roughly 40% or more of adult bone mass is built during adolescence), supported by vitamin D and active movement; sources include yogurt, milk, cheese, calcium-set tofu, fortified soy or oat milk, sardines/salmon with bones, and dark greens like bok choy. Iron forms hemoglobin inside red blood cells that delivers oxygen to your brain and working muscles—and needs climb with expanding blood volume, growing muscles, and menstruation; sources include lentils, black beans, lean beef or poultry, fortified whole-grain cereals, tofu, pumpkin seeds, and spinach (especially paired with vitamin C foods like oranges or bell peppers).",
    guided: {
      prompt:
        "Why do daily calcium needs peak during adolescence (roughly 1,300 mg/day) compared with younger childhood?",
      choices: [
        "Because calcium is the main mineral that turns into quick sprint energy during warm-ups",
        "Because bones stop absorbing any calcium permanently once a student enters 6th grade",
        "Because adolescents build a large share of their lifelong peak bone density during rapid skeletal growth",
      ],
      correct: 2,
      hint: "Connect calcium directly to building strong bone mass during teen growth spurts.",
    },
    practice: {
      prompt:
        "Maya plays middle-school soccer and notices she gets plenty of sleep yet wants to make sure her meals support healthy blood oxygen delivery during growth. Which nutrient builds hemoglobin to carry oxygen in red blood cells, and which foods supply it?",
      choices: [
        "Iron, supplied by beans, lentils, lean poultry or beef, fortified grains, tofu, and spinach",
        "Sodium, supplied mainly by salted potato chips, packaged pretzels, and sugary sports drinks",
        "Calcium, supplied exclusively by brightly colored gelatin cups and sweetened fruit punch",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each nutrient fact or diverse food pairing to whether it primarily highlights Calcium or Iron.",
      pairs: [
        ["Yogurt, calcium-set tofu, fortified soy milk, and bok choy", "Calcium sources (bone building)"],
        ["Black beans, lentils, lean turkey, and iron-fortified oats", "Iron sources (oxygen transport)"],
        ["Forms hemoglobin to carry oxygen to working muscles and brain", "Iron function"],
        ["Builds peak skeletal bone density alongside vitamin D during teen years", "Calcium function"],
      ],
    },
    check: {
      prompt:
        "Omar eats a vegetarian diet and loves black bean tacos topped with fresh bell peppers and lime juice. Why is adding vitamin C–rich peppers or citrus to plant-based iron foods like beans or spinach a smart nutrition pairing?",
      choices: [
        "Vitamin C turns beans completely into dairy milk inside the stomach",
        "Vitamin C significantly helps the body absorb plant-based (non-heme) iron more effectively",
        "Plant foods like beans and lentils contain zero iron unless cooked in heavy cream",
      ],
      correct: 1,
    },
    reteach:
      "Pair each mineral with its quick adolescent memory hook: Calcium = Construction for growing bones (think dairy, fortified plant milks, calcium-set tofu, leafy greens, and salmon with bones). Iron = Oxygen delivery in expanding blood volume (think beans, lentils, lean meats, fortified cereals, tofu, and spinach—boosted by vitamin C fruit or peppers). Every household food culture—whether dairy-free, vegetarian, or omnivore—has real, accessible sources of both minerals.",
    transfer: {
      setting: "Dairy-free athlete grocery list",
      prompt:
        "Chloe is lactose intolerant and wants a realistic weekday meal combination that still supplies both calcium and iron during 8th-grade growth. Which grocery combo covers BOTH nutrients well?",
      choices: [
        "Plain salted crackers, clear lemon-lime soda, gelatin cups, and sour gummy snacks",
        "Buttered white toast, sweetened iced tea, and bottled apple juice across the whole week",
        "Fortified soy milk, calcium-set tofu with bok choy, lentil soup, fortified oats, and oranges",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "An 8th-grade health summary asks why iron and calcium needs rise during adolescence and asks for realistic food examples of each. Which response is scientifically accurate?",
      choices: [
        "Peak bone growth raises calcium needs (yogurt, tofu, fortified plant milk, greens), while expanding blood volume raises iron needs (beans, lean meats, oats, spinach)",
        "Iron hardens tooth enamel from dairy foods while calcium carries oxygen in blood from oranges, and daily requirements drop sharply after age eleven",
        "Only varsity athletes need iron or calcium during middle school; everyday students get enough of both minerals from plain water and crackers",
      ],
      correct: 0,
      rubric: {
        what: "Links rising adolescent iron and calcium needs to oxygen transport and peak bone growth using varied food sources",
        notYet: "Swaps the physiological roles of iron and calcium or claims adolescent needs drop or require only dairy/meat.",
        partly: "Names food sources for one mineral accurately, yet does not explain why adolescent growth increases both needs.",
        yes: "Explains bone-density growth (calcium) and expanding blood-oxygen needs (iron) with inclusive, culturally varied food examples.",
      },
    },
  },

  "aivo.physical-education.8.monitor-with-rpe": {
    materials: "1–10 RPE (Rating of Perceived Exertion) visual anchor chart, workout-zone log cards, and effort-slider chips",
    stimulus:
      "Modified 1–10 RPE (Rating of Perceived Exertion) Scale — 1–2: Very light (easy recovery) | 3–4: Light (comfortable full-sentence talk) | 5–6: Moderate (steady work, short phrases) | 7–8: Vigorous (hard breathing, only a few words) | 9–10: Near-maximal effort (brief bursts only).",
    teach:
      "A Rating of Perceived Exertion (RPE) scale lets you monitor workout intensity internally—using your breathing, muscle effort, and talk test on a simple 1-to-10 scale—whether you are jogging, swimming, pushing a wheelchair, or lifting resistance bands. Different workout days call for different RPE zones: an active recovery walk targets RPE 3–4, steady aerobic endurance targets RPE 5–6, and planned intervals may briefly touch RPE 7–8. Checking your RPE mid-session lets you dial effort smoothly up or down so your actual workout matches your plan instead of drifting too light or pushing into unsafe exhaustion.",
    guided: {
      prompt:
        "Jordan's Tuesday plan calls for a 25-minute moderate endurance session (target RPE 5–6). Ten minutes in, Jordan is gasping hard, unable to speak more than two words, and rates effort at RPE 8.5 because of humid weather. How should Jordan adjust?",
      choices: [
        "Push even harder toward RPE 10 so the workout ends faster",
        "Ease back pace or resistance smoothly until breathing settles back into the planned RPE 5–6 zone",
        "Ignore the scale completely because heat never affects how hard a pace feels",
      ],
      correct: 1,
      hint: "When actual perceived effort climbs above the target zone, scale back intensity to stay aligned with the plan.",
    },
    practice: {
      prompt:
        "During a Thursday workout planned for moderate aerobic conditioning (RPE 5–6), Sofia notices after eight minutes of flat indoor wheeling that she feels totally effortless, singing along easily at RPE 2. What adjustment brings her into the planned range?",
      choices: [
        "Stop the workout after eight minutes because RPE 2 means she is overtraining",
        "Jump straight to max all-out RPE 10 sprints for the remaining seventeen minutes",
        "Increase push cadence smoothly or add light treadmill/roller resistance until effort reaches a steady RPE 5–6",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each mid-workout breathing and effort description to its matching zone on the 1–10 RPE scale.",
      pairs: [
        ["Easy gentle walk or light seated stretch with effortless talking", "RPE 1–2 (Very light recovery)"],
        ["Steady rhythmic cardio where you speak in short comfortable phrases", "RPE 5–6 (Moderate aerobic zone)"],
        ["Hard vigorous effort where breathing is deep and only 2–3 words come out", "RPE 7–8 (Vigorous interval zone)"],
        ["Comfortable warm-up pace able to hold a full relaxed conversation", "RPE 3–4 (Light pace)"],
      ],
    },
    check: {
      prompt:
        "Why is RPE especially valuable alongside—or instead of—fixed speed or weight targets across a middle-school week?",
      choices: [
        "RPE automatically accounts for daily shifts like sleep, heat, growth fatigue, and mobility modes so intensity stays safe and personal",
        "RPE proves that every student in class is moving at the exact same speed in miles per hour",
        "RPE only measures arm strength and cannot be used during aerobic movement",
      ],
      correct: 0,
    },
    reteach:
      "Think of the 1–10 RPE scale like a personal speedometer built right into your breathing and muscles. Before starting, check your planned zone (for example, RPE 3–4 on recovery day or RPE 5–6 on steady endurance day). Check in every 5 to 10 minutes: Too high above the target? Dial pace, incline, or band tension down. Too low below the target? Nudge cadence or resistance gently upward. Tuning effort to your body's real feedback makes every workout smarter and safer.",
    transfer: {
      setting: "Hilly neighborhood trail walk/roll",
      prompt:
        "On a scheduled light recovery day (target RPE 3–4) after a tough weekend tournament, Ari hits a steep neighborhood hill that shoots effort up to RPE 8. How does Ari keep the session aligned with the recovery plan?",
      choices: [
        "Charge straight up the steep hill five times to beat yesterday's effort",
        "Choose a flatter loop or slow down with brief pauses on the incline so effort returns to RPE 3–4",
        "Skip recovery days altogether because RPE 3–4 does not count as real movement",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Review Mateo's RPE workout log: Planned = 20 min moderate seated rowing (RPE 5–6). At Minute 6, effort reads RPE 8 because the damper is set at maximum 10; Mateo lowers the damper to 4 and smooths his stroke rate, bringing Minutes 8–20 right into RPE 5–6. What does this log show?",
      choices: [
        "Lowering resistance ruined the workout because harder RPE numbers are always better",
        "RPE cannot be adjusted mid-session once resistance is selected at Minute 1",
        "Accurate mid-session RPE self-monitoring and smart intensity adjustment to match the planned aerobic zone",
      ],
      correct: 2,
      rubric: {
        what: "Uses the 1–10 RPE scale to assess live effort accurately and adjusts intensity up or down to match a planned zone",
        notYet: "Treats higher RPE as always better or keeps moving outside the planned range without adjusting pace or resistance.",
        partly: "Rates current effort accurately on the RPE scale, yet does not select a matching adjustment when off-target.",
        yes: "Interprets 1–10 RPE cues accurately and dials pace, resistance, or terrain up or down to stay in the planned zone.",
      },
    },
  },

  "aivo.physical-education.8.plan-game-day-meals": {
    materials: "a game-day timeline planner (3 hrs prior -> 45 min prior -> halftime -> post-game), meal/snack cards, and water bottles",
    stimulus:
      "Activity-Day Fueling Timeline — 2–3 hours before: balanced meal (complex carbs + moderate protein, lower heavy grease/excess fiber for stomach comfort) + water | 30–60 min before (optional if hungry): light easy-to-digest carb snack (banana, pretzels, applesauce, crackers) + water | During/between long games: steady sips of water (+ light snack/electrolytes if >60 min or long wait) | Within 1 hour after: carb + protein recovery meal/snack + fluids.",
    teach:
      "Planning meals, optional snacks, and hydration around a practice or tournament day is all about timing digestion with activity—especially when bus travel and waiting between games are involved. Eating a balanced meal of complex carbohydrates plus moderate protein (like rice, chicken, and fruit, or a turkey sandwich and yogurt) 2 to 3 hours before start time gives your stomach plenty of time to digest and stock muscle energy. If you need a top-up 30 to 60 minutes before warm-up, stick to simple, gentle carbohydrates (banana, crackers, pretzels, fruit pouch) rather than heavy fried meals that sit heavily mid-game, sip water steadily across the day, and refuel afterward with carbohydrates plus protein to help muscles recover.",
    guided: {
      prompt:
        "Priya has an away soccer game at 4:00 p.m. with a bus departing right after school at 3:00 p.m., and she ate lunch at 12:15 p.m. Which snack-and-water plan around 3:15 p.m. on the bus fuels her comfortably?",
      choices: [
        "A light, easy-to-digest carb snack like a banana or pretzels with steady sips of water",
        "A double bacon cheeseburger, large greasy fries, and a heavy milkshake 20 minutes before kickoff",
        "Nothing to eat or drink from 12:15 p.m. until 7:30 p.m. dinner",
      ],
      correct: 0,
      hint: "About 45 minutes before kickoff, choose light, stomach-friendly carbohydrates and water rather than heavy fat or empty fuel.",
    },
    practice: {
      prompt:
        "Why do athletic nutrition timelines recommend eating full meals with moderate protein and fats 2 to 3 hours before competition rather than 15 minutes before the whistle?",
      choices: [
        "Because meals eaten two to three hours early lose all stored energy before kickoff",
        "Because fuller meals need digestion time so a heavy stomach does not compete with active muscles",
        "Because eating complex carbohydrates earlier than thirty minutes before play lowers stamina",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each time window on a Saturday tournament schedule to the best-fitting meal, snack, or hydration option.",
      pairs: [
        ["2.5 hours before Game 1 (breakfast at home)", "Oatmeal with eggs or peanut butter, berries, and water"],
        ["40 minutes before warm-up (waiting near court)", "Light carb option like banana, crackers, or applesauce + water"],
        ["Between two games with a 90-minute wait", "Half turkey or hummus wrap, orange slices, and steady fluids"],
        ["Within 45 minutes after final game ends", "Recovery carb + protein combo (rice & beans, chocolate milk, or yogurt bowl) + water"],
      ],
    },
    check: {
      prompt:
        "On a tournament day with a 3-hour morning wait between heats, Omar tries a brand-new spicy energy gel a teammate handed him ten minutes before his race. Why is sticking to familiar foods important on game day?",
      choices: [
        "Because unfamiliar snacks are prohibited by middle-school tournament safety directors",
        "Because testing brand-new items right before competition boosts energy more reliably",
        "Because unfamiliar foods can upset your stomach mid-event—test new options on practice days",
      ],
      correct: 2,
    },
    reteach:
      "Map any game or practice day backward from start time using four simple checkpoints: 2–3 hrs out = Real balanced meal + water; 30–60 min out = Light familiar carb top-up if hungry + water; During/Wait gaps = Steady water sips and gentle snacks for long waits; Post-event = Carb + protein recovery + water. Remember every athlete's stomach and family menu differ—pick familiar cultural foods you enjoy and time them so you feel energized, never weighed down or running on empty.",
    transfer: {
      setting: "All-day adaptive track invitational",
      prompt:
        "Tessa competes at 10:00 a.m. and again at 1:30 p.m. with a 3.5-hour wait at the track complex. Which fueling plan bridges both events smoothly?",
      choices: [
        "Balanced 7:30 a.m. breakfast, steady water, lunch wrap + fruit at 10:45 a.m., and optional light snack near 12:45 p.m.",
        "Skip breakfast at home, avoid water all morning, and eat heavy fried pizza at 1:15 p.m. right before the second call",
        "Sip only caffeinated soda across the three-hour break and hold off on eating any solid meals until late evening",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A student builds a game-day timeline for a 5:00 p.m. basketball game (school ends 2:45 p.m., bus leaves 3:45 p.m.): 12:00 p.m. school lunch -> 3:00 p.m. rice-and-chicken bowl or pita with hummus + water -> 4:25 p.m. optional apple slices or pretzels + sips of water -> 6:30 p.m. balanced dinner with carbs, protein, veggies, and water. How does this plan perform?",
      choices: [
        "It eats far too early at 3:00 p.m. and should move the full dinner to 4:45 p.m.",
        "It aligns digestion windows, travel time, light pre-game top-up, steady hydration, and post-game recovery smoothly",
        "It forgets hydration completely and skips all post-game recovery nutrients",
      ],
      correct: 1,
      rubric: {
        what: "Times familiar meals, optional snacks, and steady hydration logically around travel, wait gaps, competition, and recovery",
        notYet: "Schedules heavy meals right before play, skips fueling for long gaps, or omits hydration and recovery planning.",
        partly: "Plans a solid pre-game meal, yet overlooks travel/wait-time snacks or post-game carb-plus-protein recovery.",
        yes: "Maps pre-event balanced meals, light pre-start carb options, steady water, wait-gap fuel, and recovery timing realistically.",
      },
    },
  },

  "aivo.physical-education.8.read-flight-intercept": {
    materials: "trajectory-arc visual cards, foam balls/discs, floor landing-zone mats, and early-read reaction cues",
    teach:
      "Strong rebounders, outfielders, and pass interceptors rarely wait under the rim or behind a receiver until the ball drops—they read the first half of the ball's flight and move early to the meeting point. Watching three initial flight clues—launch angle (high arc vs flat line drive), speed/spin, and deflection angle off a rim or wall—lets you predict where the ball will come down or cross a lane. Moving early to that predicted meeting point lets you establish balanced positioning (standing or wheelchair base) and secure a clean rebound or interception safely, with physical execution observed live by an authorized PE educator.",
    guided: {
      prompt:
        "In an 8th-grade basketball scrimmage, a shooter launches a long, flat jump shot from the left wing that strikes the front-left rim hard. Where should rebounder Marcus move early based on shot geometry?",
      choices: [
        "Step backward out past the three-point line behind the shooter",
        "Stay pinned tightly under the exact base of the pole facing away from the rim",
        "Anticipate a long rebound kicking outward or toward the opposite right side and establish balanced position early",
      ],
      correct: 2,
      hint: "Long shots typically produce longer rebounds, often carrying toward the opposite side of the rim.",
    },
    practice: {
      prompt:
        "Playing defense in ultimate disc, Elena sees the thrower release a slow, floating pass hanging high across the middle lane toward an attacker standing still. How does reading early flight allow an interception?",
      choices: [
        "Read the slow arc early, close into the path ahead of the receiver, and catch cleanly",
        "Wait passively behind the receiver's shoulder until the disc settles into their hands",
        "Drift backward away from the throwing lane toward the far opposite sideline boundary",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each early ball-flight clue to the smartest movement toward the meeting point.",
      pairs: [
        ["Long outside basketball shot grazing the back/side rim", "Expect a long bounce away from the hoop and box out wider"],
        ["High, deep softball fly ball climbing steeply off the bat", "Drop-step backward right away toward the deeper landing zone"],
        ["Slow, looping cross-court pass floating across a soccer lane", "Step forward sharply into the pass line ahead of the target"],
        ["Soft short drop lobbed gently near the net", "Advance early toward the front bounce zone with balanced ready base"],
      ],
    },
    check: {
      prompt:
        "Why is moving to the predicted catch point BEFORE the ball arrives safer and more effective than lunging desperately at the last second?",
      choices: [
        "Because lunging sideways gives extra points for effort during interceptions",
        "Because arriving early gives you a balanced base, clear sightline, and clean two-hand reception without colliding out of control",
        "Because players are forbidden from touching a rebound once it drops below shoulder height",
      ],
      correct: 1,
    },
    reteach:
      "Read flight in two quick frames: Frame 1 (Launch)—Is it high or flat, fast or floating, short or deep? Frame 2 (Meeting Point)—Pick the spot on the floor or in the air where that arc will meet your hands, and move there first with controlled balance rather than drifting backward while staring straight up. Getting your feet or wheelchair squarely to the meeting spot turns tough rebounds and interceptions into calm, clean catches.",
    transfer: {
      setting: "Outfield fly-ball tracking in softball",
      prompt:
        "Playing center field, Leo hears solid bat contact and sees the ball launch high and carry rapidly over his left shoulder with the wind. What is Leo's first-beat movement to reach the meeting point?",
      choices: [
        "Backpedal slowly on his heels while watching the ball sail straight over his cap",
        "Sprint forward toward second base expecting the hit to bounce short on the grass",
        "Drop-step left, open his hips to gain depth toward the landing spot, and square up",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "During a 4v4 wheelchair basketball film check, Sofia sees an opponent throw a floating cross-court lob toward the right wing. Sofia reads the slow upward arc immediately, pushes two controlled strokes diagonally into the pass path ahead of the receiver, and intercepts cleanly. What skill did Sofia demonstrate?",
      choices: [
        "Reading early flight trajectory to reach the interception point cleanly ahead of the ball",
        "Reacting blindly only after the pass already bounced past the receiver's chair",
        "Committing an intentional defensive foul after the official blew a dead-ball whistle",
      ],
      correct: 0,
      rubric: {
        what: "Reads early launch angle, speed, and bounce cues to move into balanced position at the rebound or interception meeting point",
        notYet: "Waits stationary until the ball arrives or chases behind the flight path without projecting the meeting point.",
        partly: "Reacts to ball flight once it peaks, yet arrives late or off-balance instead of reading initial launch clues.",
        yes: "Projects the meeting point from early launch speed, arc, and deflection cues and establishes balanced early catch position.",
      },
    },
  },

  "aivo.physical-education.8.serve-target-zones": {
    materials: "divided court target mats (short/deep/left/right zones), volleyballs or shuttlecocks, paddle/racquet options, and toss-cue cards",
    teach:
      "In net games like volleyball, badminton, pickleball, and tennis, an accurate serve puts your opponent under pressure from the very first contact—without needing risky maximum force. Serving accurately to two chosen zones (such as Deep-Left and Short-Right) depends on keeping your setup, toss or release height, and contact point identical every time, changing ONLY the subtle angle of your hand/paddle face and follow-through depth. When your setup stays consistent, opponents cannot guess your target early, and your in-bounds consistency stays high—with live serves verified by an authorized PE educator across standing and seated play.",
    guided: {
      prompt:
        "In 8th-grade volleyball serving practice, Maya wants to send one serve to Deep Zone 5 and the next serve to Short Zone 2. Right now she tosses the ball three feet higher and leans wildly sideways whenever she tries aiming left, causing erratic misses. Which adjustment builds reliable zone serving?",
      choices: [
        "Change her toss height and stance dramatically on every serve so nothing feels the same",
        "Keep her stance, toss height, and contact point identical, and adjust only hand/shoulder angle and follow-through force for each zone",
        "Close her eyes during the toss and swing as hard as possible toward the center line",
      ],
      correct: 1,
      hint: "Consistent toss and contact point are the steady foundation; only aim angle and depth force shift between zones.",
    },
    practice: {
      prompt:
        "During a pickleball target-serve drill, Jordan wants to aim his underhand serve deep toward his opponent's weaker backhand corner rather than short to the middle. Keeping his drop-and-contact consistent, what two cues steer the ball to the deep corner?",
      choices: [
        "Drop the ball behind his heels and flick the wrist upward toward the ceiling",
        "Stop his paddle abruptly right after impact while facing the center post",
        "Angle the paddle face cleanly toward the target corner and extend a fuller, smooth low-to-high follow-through",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each serving mechanic to whether it should stay consistent across all serves or adjust purposefully for different target zones.",
      pairs: [
        ["Balanced ready stance and repeatable ball toss or shuttle drop", "Keep consistent every serve"],
        ["Clean, repeatable contact point slightly in front of the body", "Keep consistent every serve"],
        ["Shoulder/implement alignment pointing left corner vs right corner", "Adjust for target zone"],
        ["Follow-through depth for short front zone vs deep back zone", "Adjust for target zone"],
      ],
    },
    check: {
      prompt:
        "Why does keeping the exact same toss and setup when serving to two different court zones give a server a tactical edge?",
      choices: [
        "A repeatable setup boosts accuracy and disguises target direction so the receiver cannot cheat early toward one zone",
        "Rules award double points if a server refuses to look at the opposite court",
        "Varying the toss wildly makes it harder for gravity to pull the ball downward",
      ],
      correct: 0,
    },
    reteach:
      "Think of target serving like steering a car with cruise control: the engine (your stance, toss/drop, and clean contact point) runs identically every single rep, while your steering wheel (shoulder and palm/paddle angle plus follow-through depth) smoothly aims the ball into Zone A or Zone B. Whether serving standing overhand/underhand or seated in adapted volleyball or table tennis, master the repeatable toss first—then aim two contrasting zones with calm precision.",
    transfer: {
      setting: "Seated volleyball league match",
      prompt:
        "In a seated volleyball match, Hana notices the opposing receiver sits deep near the left back line leaving the front-right zone open. Using consistent serving mechanics, how does Hana exploit that zone?",
      choices: [
        "Throw a wide off-center toss outside her right hip and slap downward into the tape",
        "Keep her steady front toss, angle shoulders right, and use a shorter follow-through into front-right",
        "Serve directly into the deep left corner where the strongest receiver is already waiting",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "An authorized PE educator observes 8th graders serving into two chosen court cones (Deep-Back and Wide-Side). Which server profile meets the Grade 8 target-serving standard?",
      choices: [
        "Sends ten hard serves with wildly different tosses—four sail out long, three hit the net, and three land randomly",
        "Only serves straight to the exact center of the court without attempting to vary placement",
        "Maintains identical stance, toss height, and contact point while reliably steering in-bounds serves into two distinct target zones",
      ],
      correct: 2,
      rubric: {
        what: "Preserves consistent stance, toss, and contact point while accurately steering serves to two distinct court zones",
        notYet: "Varies toss height and contact erratically across trials or sacrifices in-bounds control for unguided force.",
        partly: "Keeps a steady toss for center serves, yet breaks setup consistency whenever aiming to a second zone.",
        yes: "Maintains repeatable setup, toss, and contact mechanics while accurately aiming serves into two contrasting target zones.",
      },
    },
  },

  "aivo.physical-education.8.set-media-boundary": {
    materials: "feed-audit reflection chart, mood-before/after tracker card, and personal digital-boundary menu cards",
    stimulus:
      "Media-Comparison Literacy Anchor — Social feeds display curated, filtered highlight reels driven by engagement algorithms, not ordinary unedited everyday life. Personal emotional reactions to feeds are private and never wrong; setting one concrete, testable boundary protects mood, self-respect, and sleep.",
    teach:
      "Social media platforms are engineered around engagement algorithms that amplify heavily curated, filtered highlight reels—flawless-looking bodies, peak athletic clips, luxury lifestyles, and nonstop perfection—while hiding the ordinary off-days behind the camera. Comparing your real, unedited everyday self against someone else's filtered highlights can quietly drain mood, body comfort, and sleep quality. Analyzing when online comparison affects how you feel lets you set one realistic, self-directed boundary—such as muting comparison-trigger accounts, curating feeds toward hobbies and learning, disabling late-night notifications, or charging your phone outside your bedroom before sleep.",
    guided: {
      prompt:
        "After scrolling fitness-influencer clips for 45 minutes before bed, fictional 8th grader Mateo notices his mood drops and he starts feeling harsh toward his own body. Looking at media literacy, what is driving that dip and what boundary helps?",
      choices: [
        "Filtered highlight reels spark comparison dips; muting trigger accounts and a 30-min screen-free bedtime help",
        "Feeling discouraged after scrolling proves Mateo is unhealthy and needs to copy every influencer's exact body",
        "Mood dips during scrolling mean his emotions are invalid and should simply be ignored every evening",
      ],
      correct: 0,
      hint: "Recognize the highlight-reel distortion neutrally, then pair it with one concrete, doable boundary.",
    },
    practice: {
      prompt:
        "Fictional student Chloe notices that checking photo feeds right after school leaves her anxious about fitting in, whereas watching guitar tutorials and dog-training videos leaves her upbeat. Which personal boundary uses her self-observation smartly?",
      choices: [
        "Keep following every account that drains her mood so she never misses drama",
        "Unfollow or mute accounts that spark harsh comparison and keep her feed curated around hobbies she genuinely enjoys",
        "Delete all hobbies offline so she has more hours to compare herself with influencers",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each social-media habit or pattern to its likely effect on mood and wellbeing.",
      pairs: [
        ["Comparing your unedited morning to filtered influencer highlight reels", "Often drains mood and body comfort"],
        ["Muting accounts that trigger self-criticism and following hobby creators", "Supports healthier mood and feed balance"],
        ["Scrolling comparison feeds in bed past midnight with alerts on", "Disrupts sleep and worsens next-day stress"],
        ["Charging devices outside the bedroom 30 minutes before sleep", "Protects restful sleep and evening calm"],
      ],
    },
    check: {
      prompt:
        "Why is setting ONE concrete, realistic media boundary (like 'mute comparison accounts and charge phone on the kitchen counter at 9:30 p.m.') more effective than promising 'I will never touch a screen again for the rest of my life'?",
      choices: [
        "Because middle schoolers are required to spend at least three hours watching social feeds every day",
        "Because personal screen boundaries have zero effect on which posts social-media algorithms display",
        "Because one specific, doable habit fits real teen school and social life so you can maintain it",
      ],
      correct: 2,
    },
    reteach:
      "Run a quick 2-minute Feed Mood Check anytime you close an app: 'Do I feel calmer and more energized after scrolling, or drained and comparing myself?' Your honest feeling is useful data, never something to judge yourself for. When comparison creeps in, pick ONE lever you control right now: Unfollow/Mute trigger feeds, Turn off non-essential push alerts, Set an app time reminder, or Park the device away from your pillow at night.",
    transfer: {
      setting: "Pre-season sports feed audit",
      prompt:
        "Before 8th-grade track season, Leo's algorithm keeps pushing extreme 'no days off' workout clips and edited physique transformations that leave him stressed and second-guessing his healthy FITT plan. Which boundary protects his focus?",
      choices: [
        "Mute extreme physique feeds, follow verified technique channels, and stick to his teacher-reviewed FITT plan",
        "Drop every recovery day from his calendar and copy all extreme viral workout challenges right away",
        "Keep app alerts buzzing beside his bed all night so he can check new posts every hour",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A health-class scenario asks an 8th grader to explain how online comparison affects mood and select one sustainable personal boundary. Which response meets both parts thoughtfully?",
      choices: [
        "Online photos always show unfiltered everyday reality, so feeling discouraged means skipping meals to match influencers",
        "Curated highlight reels fuel comparison dips; muting trigger accounts and keeping a 30-min screen-free bedtime is a testable boundary",
        "Social media feeds never influence mood, body comfort, or sleep for teens, so personal boundaries are completely unnecessary",
      ],
      correct: 1,
      rubric: {
        what: "Explains how curated/filtered feeds trigger comparison mood dips and selects one realistic, testable personal boundary",
        notYet: "Treats edited online feeds as realistic standards, dismisses personal feelings as invalid, or sets no workable boundary.",
        partly: "Recognizes that online comparison affects mood, yet chooses an extreme or vague goal rather than a concrete habit.",
        yes: "Analyzes highlight-reel/algorithm comparison neutrally and chooses one specific, realistic media boundary to protect mood and sleep.",
      },
    },
  },

  "aivo.physical-education.8.transfer-tactics-categories": {
    materials: "four-category game map (Invasion, Net/Wall, Striking/Fielding, Target), tactical-transfer comparison cards, and court diagrams",
    teach:
      "Once you understand WHY a tactic works—not just the rules of one sport—you can transfer smart decision-making straight into brand-new games across different categories. Games fall into four classic tactical families: Invasion (soccer, basketball, floor hockey, wheelchair handball), Net/Wall (badminton, pickleball, volleyball, squash), Striking/Fielding (softball, cricket, kickball), and Target (boccia, archery, curling, golf). Core concepts like 'creating open space before attacking,' 'forcing opponents out of recovery position,' 'protecting the highest-value center zone,' and 'reading setup cues early' cross sport boundaries cleanly—helping you play unfamiliar games with confidence from Day 1.",
    guided: {
      prompt:
        "Nadia has played basketball for years (Invasion) and tries badminton (Net/Wall) for the first time. Both games share the core principle of 'stretching an opponent out of their central recovery position to open space.' How does Nadia apply that tactic in badminton?",
      choices: [
        "Dribble the shuttlecock three times with her palm before passing it to the referee",
        "Stand right at the net refusing to move backward when a high shot flies overhead",
        "Hit a deep shot to pull the opponent back from mid-court, then place the next shot into the newly opened front zone",
      ],
      correct: 2,
      hint: "Translate 'pulling a defender out of central space' from basketball spacing to front-back court placement in badminton.",
    },
    practice: {
      prompt:
        "Which tactical principle transfers cleanly between Striking/Fielding (cricket or softball) and Net/Wall (pickleball or volleyball)?",
      choices: [
        "Directing strikes into open boundary gaps while adjusting defensive depth to hitter tendencies",
        "Scoring points by dribbling across a guarded goal line against an opposing goalkeeper",
        "Swinging as hard as possible directly at the nearest opponent's glove or racquet face",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each cross-category tactical concept to the unfamiliar game where it transfers directly.",
      pairs: [
        ["Guard central high-value space first (basketball paint)", "Hold central scoring house / bullseye line in curling or boccia (Target)"],
        ["Hit into open gaps away from defenders (pickleball rally)", "Direct grounders or kicks into unguarded field gaps in cricket/kickball (Striking/Fielding)"],
        ["Use a believable fake to shift a defender's weight (soccer)", "Use identical setup to disguise a short drop vs deep clear in squash (Net/Wall)"],
        ["Support at wide triangle angles off-ball (floor hockey)", "Spread into open transition support channels in wheelchair rugby (Invasion)"],
      ],
    },
    check: {
      prompt:
        "Omar knows target-game strategy from adaptive boccia—specifically placing a guard ball to block an opponent's straight lane to the target jack. When trying curling or shuffleboard for the first time, how does that tactic transfer?",
      choices: [
        "It does not transfer at all because curling uses ice instead of a gym floor",
        "He should throw every stone off the side boards so nothing sits near the target",
        "He can place an early guard stone along the center lane to block the opponent's direct draw into the scoring house",
      ],
      correct: 2,
    },
    reteach:
      "Whenever you step into an unfamiliar PE game, ask one smart transfer question: 'Which game I already know uses a similar spatial puzzle?' Notice the universal levers: 1) Offense creates open space by pulling opponents away from the center or target; 2) Defense protects the highest-value lane first and shifts based on opponent clues; 3) Disguising your intent with a steady setup keeps opponents guessing. Recognizing those shared levers turns you into an adaptable all-around mover across invasion, net/wall, striking/fielding, and target games.",
    transfer: {
      setting: "Trying cricket for the first time",
      prompt:
        "Sofia plays softball and tennis, and her class tries adapted cricket for the first time. Which tactical transfer gives her an immediate head start as a batter and fielder?",
      choices: [
        "Avoid adjusting field spacing because cricket uses a flat wooden bat instead of a round bat",
        "Aim hits into open grass gaps like tennis placement and back up wicket throws like softball",
        "Sprint straight into the bowler's lane to set a stationary basketball screen before swinging",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "An 8th-grade tactical synthesis task asks students to compare two different game categories and transfer one shared tactic into an unfamiliar sport (e.g., team handball or goalball). Which response shows authentic cross-category tactical transfer?",
      choices: [
        "Every sport relies on isolated rules, so spatial tactics learned in one category never transfer elsewhere",
        "Copy soccer's exact scoring points straight into a bowling match without checking the target goal",
        "Link stretching opponents wide in badminton and soccer, then apply width-to-middle attacks in handball",
      ],
      correct: 2,
      rubric: {
        what: "Identifies shared tactical principles across different game categories and applies one meaningfully in an unfamiliar sport",
        notYet: "Treats each sport's tactics as isolated rules or transfers an irrelevant rule (like dribbling into a net game).",
        partly: "Names a shared tactic between two familiar games, yet leaves out how to apply it inside an unfamiliar sport.",
        yes: "Extracts an underlying spatial or defensive principle across game categories and adapts it accurately into a new game context.",
      },
    },
  },
};
