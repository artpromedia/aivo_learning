/**
 * K12-9 Wave 1 bespoke lesson source — Physical Education & Health (Grades 1–2).
 *
 * Covers 29 SHAPE-aligned PE & Health skills (15 Grade 1, 14 Grade 2) for tutor Vigor:
 * fitness self-monitoring, inclusive locomotor and manipulative cues, pathways and tempo,
 * calming routines, pressure-free nutrition awareness, fair play, and everyday safety.
 *
 * Inclusive principles upheld across every lesson:
 *   - Honors seated, wheelchair, walker, adapted-striker, ramp, and partner-supported options.
 *   - Never timed or speed-scored; all pacing is self-selected or beat-matched without scores.
 *   - Never grades personal feelings, hunger/fullness, or tasting passes as wrong.
 *   - Supports AAC, picture cards, pointing, signing, and switch-scan access throughout.
 */
export const lessons = {
  // =========================================================================
  // GRADE 1 (15 skills)
  // =========================================================================

  "aivo.physical-education.1.mark-body-signals": {
    materials: "a three-row body-signal picture chart, breathing-warmth-energy icon cards, and sticky dots",
    teach:
      "After active play—whether you walked, wheel-pushed, danced seated, or tossed beanbags—your body gives helpful clues. We check three signals on our chart: how our breathing feels, how warm our skin feels, and how much energy we notice. Putting one picture mark in each row helps us listen to our own body and decide when to sip water or rest.",
    guided: {
      prompt:
        "Maya just finished five minutes of seated ribbon dancing and notices her cheeks feel cozy and her chest rises a bit deeper. Which rows on the three-row chart should she mark?",
      choices: [
        "One mark in each row: breathing, warmth, and energy",
        "Only the top row and leave warmth blank",
        "All three marks stacked inside the breathing row",
      ],
      correct: 0,
      hint: "A complete body check puts one picture mark in each of the three rows.",
    },
    practice: {
      prompt:
        "Sam rolled across the gym floor with a beach ball and feels cool, calm-breathing, and ready to keep playing. Which breathing icon fits what Sam notices?",
      choices: [
        "Puffing hard with open mouth",
        "Slow, steady breaths",
        "Shivering with icy hands",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each body clue a child notices after movement to the chart row where it belongs.",
      pairs: [
        ["Taking deeper breaths in and out", "Breathing row"],
        ["Cheeks feel rosy and cozy", "Warmth row"],
        ["Body feels wide awake and bouncy", "Energy row"],
        ["Forehead feels slightly sweaty", "Warmth row"],
      ],
    },
    check: {
      prompt:
        "After a parachute game, Leo checks his chart and sees his energy feels low and his breathing is heavy. What helpful choice can that body signal guide him to make?",
      choices: [
        "Hide the chart so nobody sees his marks",
        "Keep jumping harder without pausing",
        "Take a quiet rest break and sip water",
      ],
      correct: 2,
    },
    reteach:
      "Let us check our bodies one clue at a time, like a gentle weather report. First, place a hand lightly near your belly or chest to feel if your breath is quiet or big. Next, touch the back of your hand to your cheek to notice cool or warm. Last, pick the picture showing if your energy feels sleepy, steady, or bouncy—there is no single right way to feel.",
    transfer: {
      setting: "After recess play",
      prompt:
        "When the class comes indoors from the playground, Jordan taps his AAC board to log how he feels on the hallway chart. How does he show a full check-in?",
      choices: [
        "Pick one icon each for breath, temperature, and energy",
        "Copy the exact marks his friend chose",
        "Erase yesterday's marks without adding today's",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Nora finishes pushing a scooter board along a cone lane and looks at her three-row icon chart. Which habit shows she is using the body-signal chart well?",
      choices: [
        "Guessing what the teacher wants instead of checking in",
        "Noticing her own breath, skin warmth, and pep before placing one dot per row",
        "Marking every box on the page even if it does not match",
      ],
      correct: 1,
      rubric: {
        what: "Marks breathing, warmth, and energy on a three-row icon chart after movement",
        notYet: "Leaves rows unmarked or places icons randomly without linking them to body clues.",
        partly: "Marks one or two body-signal rows with a reminder to check the remaining clue.",
        yes: "Independently places one matching mark or AAC choice in each of the three rows after accessible activity.",
      },
    },
  },

  "aivo.physical-education.1.pick-muscle-work": {
    materials: "push, pull, and climb picture cards, a soft resistance band, a low bench, and foam blocks",
    teach:
      "Muscles grow stronger when we ask them to push, pull, or climb in a way that fits our bodies. You can push against a wall or wheelchair rims, pull a soft stretch band or wagon handle, or climb low playground steps. Every body can choose a comfortable version of muscle work and pause whenever a move feels too heavy.",
    guided: {
      prompt:
        "Look at these three gym station pictures: pulling a soft tug rope while seated, blinking at a poster, and listening to a story. Which picture shows muscles working hard?",
      choices: [
        "Blinking softly while looking at a poster",
        "Pulling a soft tug rope from a seated or standing spot",
        "Resting your chin on a desk during story time",
      ],
      correct: 1,
      hint: "Look for a push, pull, or climb action where arms, legs, or core press against something.",
    },
    practice: {
      prompt:
        "Eli wants to try a muscle-building move at the classroom wall station. Which action uses a clear push?",
      choices: [
        "Pressing both palms steadily against the wall and straightening the elbows",
        "Waving one hand gently toward the hallway door",
        "Drawing a tiny circle on a piece of paper",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each gym or playground movement to the muscle-work word it shows.",
      pairs: [
        ["Pressing hands onto a wall for wall push-ups", "Push"],
        ["Drawing a stretchy band toward your chest", "Pull"],
        ["Stepping carefully up low ladder rungs", "Climb"],
        ["Rolling wheelchair rims up a gentle ramp", "Push"],
      ],
    },
    check: {
      prompt:
        "Priya uses a walker and wants to join the muscle-work station safely. Which choice honors her body while working her arm muscles?",
      choices: [
        "Skipping the station completely because she does not climb the tall ladder",
        "Climbing a tall ladder without any support",
        "Pulling a soft resistance band tied to a sturdy rail while seated",
      ],
      correct: 2,
    },
    reteach:
      "Think of three helper words for strong muscles: push away, pull closer, and climb upward. When you press a heavy foam mat across the floor, you feel your arms push. When you tug a soft scarf tied to a cone toward your lap, you feel your arms pull. You can test each picture card on a tabletop model first, then try one comfortable move yourself.",
    transfer: {
      setting: "Helping at home",
      prompt:
        "At home, Devon helps put away a basket of clean towels by sliding it across the rug toward the hallway closet. Which kind of muscle work is Devon doing?",
      choices: [
        "Climbing up a tall tree branch",
        "Pushing or pulling a load with arm and shoulder muscles",
        "Taking a quiet nap on the sofa",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Your coach lays out picture cards for climbing low steps, stretching a band toward your shoulders, and lying still on a mat. Which pair of cards both show muscle work?",
      choices: [
        "Lying still on a mat and watching the ceiling",
        "Listening to music and closing your eyes",
        "Climbing low steps and pulling a stretchy band",
      ],
      correct: 2,
      rubric: {
        what: "Identifies push, pull, or climb activities and tries one adapted muscle move",
        notYet: "Points to passive rest pictures and needs hand-over-hand or direct modeling to attempt a move.",
        partly: "Matches one muscle-work card and attempts an adapted push or pull with one cue.",
        yes: "Matches two actions to push, pull, or climb cues and tries one comfortable approved movement or model.",
      },
    },
  },

  "aivo.physical-education.1.use-calm-space": {
    materials: "a three-step calm-space visual strip, sensory calm tools, and ready or more-time cards",
    teach:
      "Sometimes during active games, our bodies feel wiggly, loud, or overwhelmed—and having big feelings is completely okay. A calm space has three simple picture steps: pick one quiet tool, use that tool at your own pace, and show whether you are ready to rejoin or need a little more time. You can point, sign, or tap a card to share what you need.",
    guided: {
      prompt:
        "During a noisy gym game, Tessa steps into the calm corner and points to the step-one picture on the board. What happens in step one?",
      choices: [
        "Choose one calming tool from the basket, like a squeeze ball or breathing card",
        "Run back into the loudest spot right away",
        "Dump every item from the basket onto the floor",
      ],
      correct: 0,
      hint: "Look at the first picture on the calm-space strip: pick one tool to try.",
    },
    practice: {
      prompt:
        "Marco spent a few quiet moments tracing a star breathing card in the calm space, and his shoulders still feel tight. What can he show the adult with his picture cards?",
      choices: [
        "Hide the cards behind a pillow",
        "Show the need-more-time card to keep resting safely",
        "Shout across the gym that the game is unfair",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each action in the calm-down corner to its step in the three-part routine.",
      pairs: [
        ["Pointing to the glitter jar or headphones", "Step 1: Choose a tool"],
        ["Watching the sparkles settle with slow breaths", "Step 2: Use the tool"],
        ["Tapping the ready card and walking back to group", "Step 3: Signal to rejoin"],
        ["Showing the more-time card for another minute", "Step 3: Signal what you need"],
      ],
    },
    check: {
      prompt:
        "Which order shows the calm-space routine from start to finish?",
      choices: [
        "Rejoin the group first, then pick a tool later",
        "Use three tools at once, then leave the room",
        "Choose a tool, use it gently, then signal ready or need more time",
      ],
      correct: 2,
    },
    reteach:
      "Let us walk through the calm-space board together like a three-stop train. Stop one is Pick: choose one helper such as soft headphones, a squeeze ball, or a wall push. Stop two is Use: try that tool slowly while your body settles. Stop three is Signal: point to Ready when you want to come back, or point to More Time if you want to stay a bit longer.",
    transfer: {
      setting: "In the school library",
      prompt:
        "While waiting in a crowded hallway before library time, Owen feels his body getting tense and uses the quiet bench nearby. After taking four slow breaths with his pocket calm card, what is his final step?",
      choices: [
        "Give a thumbs-up or tap his ready card to rejoin the class line",
        "Leave the calm card on the floor and wander away",
        "Start spinning in circles inside the tight line",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "An adult gives one gentle point toward the calm-space chart when Amir feels frustrated during beanbag toss. Which routine shows Amir using the space smoothly?",
      choices: [
        "Sitting with crossed arms and refusing every signal card",
        "Picking a soft squeeze ring, squeezing it slowly, and holding up his ready card when calm",
        "Throwing the squeeze ring across the mat to get attention",
      ],
      correct: 1,
      rubric: {
        what: "Follows the three-step calm-space routine with up to one adult prompt",
        notYet: "Needs continuous adult step-by-step support to choose a tool or indicate readiness.",
        partly: "Chooses and uses a calm tool with one prompt, then waits for a reminder to signal ready or more time.",
        yes: "With at most one adult cue, picks a tool, uses it calmly, and signals ready or need-more-time.",
      },
    },
  },

  "aivo.physical-education.1.jump-land-control": {
    materials: "flat floor poly-spots, steady-stop picture cues, and painter's tape start and stop lines",
    teach:
      "Stopping with control keeps our bodies safe and balanced after a forward move. If you jump forward on two feet, bend your knees softly like springs and freeze like a statue on the spot. If you roll in a wheelchair or use an adapted push, make one smooth forward push and brake gently on both rims so you come to a quiet, steady stop without wobbling.",
    guided: {
      prompt:
        "Kai jumps forward from the blue tape line to the yellow poly-spot. Which body cue helps Kai land softly without tipping forward?",
      choices: [
        "Keep both legs locked completely straight like stilts",
        "Close both eyes and lean far backward",
        "Bend both knees gently and hold arms out for balance",
      ],
      correct: 2,
      hint: "Soft knees work like cushions so your feet stay glued to the spot.",
    },
    practice: {
      prompt:
        "Hannah practices five controlled forward moves in her manual wheelchair between tape lines. What shows a steady stop at each line?",
      choices: [
        "Braking smoothly with both hands so the chair settles right at the marker",
        "Letting the wheels bump hard into the gym wall to stop",
        "Twisting sharply to one side so the wheels skid",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Sort each landing or braking habit into Steady Stop or Wobbly Stop.",
      pairs: [
        ["Softly bent knees with eyes forward", "Steady Stop"],
        ["Smooth two-hand brake right on the tape line", "Steady Stop"],
        ["Stiff straight legs that bounce off the spot", "Wobbly Stop"],
        ["Spinning arms wildly while stumbling past the cone", "Wobbly Stop"],
      ],
    },
    check: {
      prompt:
        "After a forward jump, Omar lands on the spot and takes three extra stumbling steps to catch himself. What picture cue should he try on his next jump?",
      choices: [
        "Take a much bigger leap across two spots",
        "Bend knees softly and pause for a quiet freeze on landing",
        "Look straight up at the gym lights while jumping",
      ],
      correct: 1,
    },
    reteach:
      "Imagine landing on a quiet marshmallow pad or parking a gentle toy train at a station. First, look at your landing spot before you move. Next, make a small, comfortable forward jump or smooth wheel push at your own pace. As soon as you arrive, soften your knees or grip both rims gently and count one quiet second while holding completely steady.",
    transfer: {
      setting: "Stepping off a low curb",
      prompt:
        "On a walk with her family, Zoe steps down from a low playground border onto soft wood chips. How does she use her steady-stop skill safely?",
      choices: [
        "Keep her ankles stiff and fall forward onto her hands",
        "Leap sideways without looking where her feet go",
        "Bend her knees softly on landing and pause in balance",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Coach Vigor sets five floor markers in a row for own-pace forward moves. Which plan demonstrates five controlled stops in a row?",
      choices: [
        "Pause steadily at each spot with soft knees or balanced two-hand braking before starting the next move",
        "Rush across all five markers in one giant uncontrolled leap",
        "Skip the middle three spots and slide on the floor",
      ],
      correct: 0,
      rubric: {
        what: "Completes five own-pace forward jumps or adapted pushes ending in steady control",
        notYet: "Stumbles past markers or needs physical support to pause safely after each forward move.",
        partly: "Shows steady stops on two to four attempts or identifies the cue with an adult hint.",
        yes: "Shows five controlled stops at own pace using bent knees or adapted push-and-stop and identifies the steady-stop cue.",
      },
    },
  },

  "aivo.physical-education.1.kick-stationary-ball": {
    materials: "foam soccer balls, floor lane cones, an adapted striking paddle or ball ramp, and open-lane arrows",
    teach:
      "Before kicking or striking a still ball, our eyes do the first job: we scan the gym and point to an open lane with no friends standing in it. From standing, step your helper foot beside the ball and swing your kicking foot smoothly forward with the inside of your shoe. From seated or with a walker, line up your foot, paddle, or tabletop ramp toward the open lane and send the ball straight ahead.",
    guided: {
      prompt:
        "Lane A has two classmates tying shoes, Lane B has cones and empty floor, and Lane C has a teacher setting up hoops. Which lane should Leo point to before sending his ball?",
      choices: [
        "Lane A where classmates are sitting",
        "Lane B with clear empty floor",
        "Lane C where the teacher is working",
      ],
      correct: 1,
      hint: "Always aim toward clear space where nobody is standing or sitting.",
    },
    practice: {
      prompt:
        "Mia is seated on a sturdy bench with a foam ball resting on a low tee in front of her. Which action sends the ball cleanly down her open lane?",
      choices: [
        "Swinging her foot or striker smoothly straight toward the open cones",
        "Closing her eyes and tapping the ball sideways toward another station",
        "Kicking backward behind the bench",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each step of sending a still ball to its helpful body cue.",
      pairs: [
        ["Pointing toward clear floor between cones", "Pick the open lane"],
        ["Placing helper foot beside the foam ball", "Set your balance"],
        ["Swinging foot or striker forward down the lane", "Send the ball straight"],
        ["Waiting while a friend walks across the lane", "Keep everyone safe"],
      ],
    },
    check: {
      prompt:
        "When Jonah steps up to kick a stationary foam ball, he swings across his body and the ball rolls into the busy lane next door. What adjustment helps the ball stay in his open lane?",
      choices: [
        "Kick the ball as hard as possible toward the ceiling",
        "Turn sideways away from the cones before kicking",
        "Point his toes or adapted striker straight toward the open lane target",
      ],
      correct: 2,
    },
    reteach:
      "Let us practice our two-part signal: Look first, then send! First, freeze and point your finger or eyes straight down the empty tunnel between your two cones. Check that no shoes, wheelchairs, or equipment block that lane. Second, make one smooth forward contact with the inside of your foot, a handheld paddle, or a rolling ramp so the ball travels right down the middle.",
    transfer: {
      setting: "Playing in a backyard",
      prompt:
        "In a backyard game, Sasha sees her dog resting near the left bush while the middle grass is completely clear. Where should she aim her still foam ball?",
      choices: [
        "Toward the left bush where the dog is sleeping",
        "Straight down the open middle grass",
        "Directly toward the glass patio window",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "At the striking station, two lanes have classmates inside them and one lane is marked open with green arrows. What sequence shows safe stationary striking?",
      choices: [
        "Strike right away without checking who is ahead",
        "Roll the ball gently into the occupied lane to say hello",
        "Point to the green open lane first, then send the still ball forward down that clear path",
      ],
      correct: 2,
      rubric: {
        what: "Identifies an open lane and strikes a stationary ball forward from standing or seated setup",
        notYet: "Sends the ball before scanning lanes or needs physical guidance to orient toward open space.",
        partly: "Points to the open lane with a cue, or strikes forward while occasionally drifting into an adjacent lane.",
        yes: "Independently points to the open lane and sends a stationary ball forward safely from standing or seated setup.",
      },
    },
  },

  "aivo.physical-education.1.underhand-throw-opposition": {
    materials: "soft beanbags, flat floor hoops, colored shoe stickers or wrist bands, and target picture cards",
    teach:
      "An underhand throw is smooth and gentle, like swinging a playground swing low by your side. Hold the beanbag down near your waist, look at your target hoop, and step or lean forward on the opposite side as your arm swings ahead. For example, if your right hand holds the beanbag, your left foot steps forward or your left shoulder leans gently forward as you release.",
    guided: {
      prompt:
        "Carlos holds a blue beanbag in his right hand and looks at the hoop ahead. Which side steps or leans forward as his right arm swings underhand?",
      choices: [
        "His left foot or left side shifts forward",
        "His right foot steps backward behind him",
        "Both feet jump sideways away from the hoop",
      ],
      correct: 0,
      hint: "Opposite means the other side: right throwing hand pairs with the left step or lean.",
    },
    practice: {
      prompt:
        "Avery sits in a supportive chair and tosses a beanbag underhand with her left hand toward a low bucket. Which body shift matches opposite-side opposition?",
      choices: [
        "Leaning backward against the chair away from the bucket",
        "Shifting her weight slightly forward onto her right hip and shoulder",
        "Holding her arm frozen high over her head",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each throwing hand to the opposite side that steps or leans forward.",
      pairs: [
        ["Right hand swings beanbag low", "Left foot steps or left side leans"],
        ["Left hand swings beanbag low", "Right foot steps or right side leans"],
        ["Arm swings back gently by hip", "Tick-tock ready swing"],
        ["Fingers open pointing toward hoop", "Smooth underhand release"],
      ],
    },
    check: {
      prompt:
        "Why does stepping or leaning forward with the opposite side help an underhand toss?",
      choices: [
        "It makes the beanbag bounce off the gym ceiling",
        "It hides the hoop from your eyes",
        "It keeps your body balanced and helps your arm swing straight toward the target",
      ],
      correct: 2,
    },
    reteach:
      "Put a bright green sticker on your throwing hand and a yellow sticker on the opposite shoe or knee. Say the cozy rhyme: green hand swings low, yellow side goes forward! Swing your arm gently back and forward like a grandfather clock pendulum, shifting toward the yellow side as you let the beanbag glide softly into the hoop.",
    transfer: {
      setting: "Carnival ring-toss booth",
      prompt:
        "At a school fair, Benji plays a beanbag toss into a wooden board using his left hand. Which move helps his bag glide neatly toward the hole?",
      choices: [
        "Step forward with his right foot while swinging his left arm low and smooth",
        "Throw high overhand while stepping with his left foot",
        "Drop the beanbag straight down beside his shoes",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "After tossing a beanbag with her right hand into a nearby hoop, Elena's teacher asks which foot or side shifted forward. Which answer shows she understands opposite-side movement?",
      choices: [
        "She points to her throwing hand instead of her stepping side",
        "She points to her left foot or left side, opposite the throwing hand",
        "She says neither side needs to move during a toss",
      ],
      correct: 1,
      rubric: {
        what: "Performs an underhand beanbag toss with opposite-side step or lean and identifies that side",
        notYet: "Tosses without shifting weight or steps with the same side even after visual marker cues.",
        partly: "Shows opposite-side step or lean with a sticker cue, or completes the toss without naming the side used.",
        yes: "Uses an opposite-side step or seated lean to toss underhand toward a target and points to the side used.",
      },
    },
  },

  "aivo.physical-education.1.choose-follow-pathways": {
    materials: "straight, curved, and zigzag pathway cards, floor tape lanes, cones, and tabletop path boards",
    teach:
      "When we move across a shared gym or playground, pathways help us travel smoothly without bumping anyone. A straight pathway goes right ahead like a train track, a curved pathway bends gently like a rainbow or river, and a zigzag pathway makes sharp corners like lightning bolts. You can walk, roll a wheelchair, push a scooter, or trace a path card inside your marked lane while keeping a cozy personal-space bubble.",
    guided: {
      prompt:
        "Look at a path card drawn with sharp pointed corners going left, then right, then left again. Which pathway shape does that card show?",
      choices: [
        "A curved rainbow pathway",
        "A straight ruler pathway",
        "A zigzag lightning pathway",
      ],
      correct: 2,
      hint: "Sharp pointy turns back and forth make a zigzag shape.",
    },
    practice: {
      prompt:
        "Two friends are resting near the center cones, and a wide smooth arc of green tape bends around them. Which pathway lets Sofia travel smoothly without touching anyone?",
      choices: [
        "Follow the curved tape lane smoothly around the center cones",
        "Cut straight through the middle where friends are sitting",
        "Close her eyes and wander outside all taped lanes",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each everyday shape to the movement pathway it looks like.",
      pairs: [
        ["A flat hallway line from door to door", "Straight pathway"],
        ["A gentle river bending around a hill", "Curved pathway"],
        ["Sharp corners going back and forth between cones", "Zigzag pathway"],
        ["A round hula-hoop track on the floor", "Curved pathway"],
      ],
    },
    check: {
      prompt:
        "While traveling along a zigzag lane, Mateo sees another mover approaching a corner inside the neighboring lane. What safe habit keeps both movers comfortable?",
      choices: [
        "Step across the tape into the neighbor's lane",
        "Stay inside his own taped pathway and adjust pace smoothly",
        "Reach out to tap his neighbor's shoulder while turning",
      ],
      correct: 1,
    },
    reteach:
      "Trace all three pathways with one finger on the tabletop path board before moving your body. Slide straight ahead for a straight line—no turns at all. Glide around a gentle hill for a curved line—smooth, rounded steering. Make crisp stop-and-turn corners for a zigzag line. Whether you walk, roll, or wheel-push, staying inside your lane keeps your personal space bubble safe.",
    transfer: {
      setting: "Walking through a grocery store",
      prompt:
        "At the market with his aunt, Eli steers a small cart around a fruit display shaped like a circle. Which pathway is he following around the fruit display?",
      choices: [
        "A zigzag pathway with pointy corners",
        "A straight pathway right into the boxes",
        "A curved pathway gliding smoothly around the display",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Your movement board shows three lane cards—straight, curved, and zigzag—in a shared gym space. What shows you can follow all three routes safely?",
      choices: [
        "Traveling or tracing each path shape cleanly inside its marked lane without bumping classmates",
        "Using only the straight lane three times because turning takes thought",
        "Drifting outside the tape lines whenever a curve appears",
      ],
      correct: 0,
      rubric: {
        what: "Selects and follows straight, curved, and zigzag pathways inside marked lanes safely",
        notYet: "Follows only one path shape or crosses into other movers' spaces without noticing lane markers.",
        partly: "Travels or traces two pathway shapes inside the lane and needs a visual cue for the third shape.",
        yes: "Selects and travels or traces straight, curved, and zigzag pathways inside marked lanes without touching others.",
      },
    },
  },

  "aivo.physical-education.1.match-tempo-travel": {
    materials: "a hand drum, flashing visual beat light, slow-turtle and lively-bunny beat cards, and tactile tap pads",
    teach:
      "Music and drumbeats have a tempo, which tells us how steady, slow, or lively the beat feels. We can hear a drum, watch a flashing beat light, or feel gentle taps on a rhythm pad—and move our feet, wheels, arms, or scarves to match that exact beat. Remember, this is never a speed contest; matching a slow calm beat takes just as much skill as matching a lively beat.",
    guided: {
      prompt:
        "The teacher taps the drum with long quiet pauses between beats—boom, pause, boom, pause, boom—and holds up the slow-beat card. How should the class move?",
      choices: [
        "Take long, smooth, unhurried steps or slow wheel pushes matching each beat",
        "Dash around the room without listening to the drum",
        "Freeze completely even while the drum keeps tapping",
      ],
      correct: 0,
      hint: "Let each step, push, or scarf sway land right on the slow beat.",
    },
    practice: {
      prompt:
        "Halfway through the song, the visual beat light switches from slow blue flashes to quicker yellow flashes. What shows that Rosa noticed the tempo change?",
      choices: [
        "Keeping her exact same slow pace without looking at the light",
        "Switching smoothly to a livelier pace that matches the yellow flashes",
        "Sitting down and turning away from the group",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each beat cue to the pace card that fits it best.",
      pairs: [
        ["Long pauses between soft drum taps", "Slow tempo"],
        ["Steady brisk taps like a cheerful march", "Lively tempo"],
        ["Slow gentle flashes on the light bar", "Slow tempo"],
        ["Quick steady pulses tapped on a rhythm pad", "Lively tempo"],
      ],
    },
    check: {
      prompt:
        "During tempo travel, why do we match the beat instead of trying to move ahead of everyone else?",
      choices: [
        "Because the fastest mover gets extra points",
        "Because slow movement is not allowed in gym class",
        "Because the goal is showing control by changing pace when the beat changes",
      ],
      correct: 2,
    },
    reteach:
      "Try matching two tempos first with your hands on your lap before moving across the floor. Tap slowly—one, wait, two, wait—and touch the slow card. Then tap a lively steady march—one, two, three, four—and touch the lively card. Now put those same two rhythms into seated arm swings, wheel pushes, or careful steps across your lane whenever the cue changes.",
    transfer: {
      setting: "Marching in a music parade",
      prompt:
        "During music class, the tambourine plays a gentle lullaby beat first and then switches to a cheerful parade beat. How can Marcus show both beats with his ribbons?",
      choices: [
        "Sway the ribbons gently on the slow beat, then wave them briskly on the parade beat",
        "Wave the ribbons wildly before the music even begins",
        "Hold the ribbons still during the parade beat",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "When the drum shifts from a slow beat to a lively beat and back to slow, what demonstrates strong tempo matching?",
      choices: [
        "Moving at one unchanging pace from beginning to end",
        "Clearly shifting between two comfortable paces when the beat cue changes and pointing to each beat card",
        "Stopping every time the lively beat plays",
      ],
      correct: 1,
      rubric: {
        what: "Adjusts adapted movement pace to match slow and lively beat cues and identifies beat cards",
        notYet: "Moves at a single pace without responding to audible, visual, or tactile tempo changes.",
        partly: "Shows two different paces with modeling or matches one tempo cue to its beat card.",
        yes: "Shows two distinct controlled paces matching beat changes and matches each to its beat card without speed scoring.",
      },
    },
  },

  "aivo.physical-education.1.strong-light-force": {
    materials: "foam bowling balls, light-feather and strong-elephant force cards, a floor start line, and near and far cones",
    teach:
      "Force is how lightly or firmly we push, roll, or tap an object. Using the exact same rolling motion from one starting spot, a light feather push sends a ball gently to a nearby cone, while a strong firm push sends that same ball farther down the lane. Choosing the right amount of force helps our passes reach a partner safely without flying past them.",
    guided: {
      prompt:
        "Noah wants to roll a soft ball from the red line so it stops right next to a near cone only three steps away. Which force cue should Noah choose?",
      choices: [
        "A strong firm push like sending it across the whole gym",
        "A big overhead throw into the air",
        "A light feather push so the ball rolls softly to the near cone",
      ],
      correct: 2,
      hint: "Near targets need gentle, light force so the ball stops close by.",
    },
    practice: {
      prompt:
        "Layla rolls the same foam ball twice from her wheelchair lap ramp: push one stops at the close blue cone, and push two rolls all the way to the far yellow cone. Which push used stronger force?",
      choices: [
        "The second push that sent the ball all the way to the far cone",
        "The first push that stopped near her wheels",
        "Both pushes used zero force",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Sort each gym action into Light Force or Strong Force.",
      pairs: [
        ["Tapping a balloon gently so it floats near you", "Light Force"],
        ["Rolling a foam ball firmly to reach the far wall", "Strong Force"],
        ["Nudging a beanbag softly to a nearby cone", "Light Force"],
        ["Pushing a heavy scooter mat across a wide lane", "Strong Force"],
      ],
    },
    check: {
      prompt:
        "When Ethan rolls a ball to a partner sitting just across a small mat, the ball zooms way past his partner. How should Ethan change his force on the next roll?",
      choices: [
        "Roll with even stronger force next time",
        "Switch from a strong push to a lighter, gentler push",
        "Turn away from his partner before rolling",
      ],
      correct: 1,
    },
    reteach:
      "Compare a feather and a bear paw using one soft ball on a tabletop or floor line. First, give the ball a tiny feather tap—watch how short and slow the roll is. Next, bring the ball back to the same start mark and give it a firm, steady push—watch how much farther it travels! Touch the light card for the short roll and the strong card for the far roll.",
    transfer: {
      setting: "Playing tabletop bowling",
      prompt:
        "At family game night, Chloe rolls a marble across a short game board toward a cup just a few inches away. Why does she use a light push instead of a strong push?",
      choices: [
        "So the marble flies off the far edge of the table",
        "Because marbles cannot roll when touched gently",
        "So the marble glides smoothly into the close cup without bouncing out",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "From one floor tape spot, you roll the same ball lightly once and firmly once. How do you show you understand the difference between the two rolls?",
      choices: [
        "Point to the shorter stop for the light-force card and the farther stop for the strong-force card",
        "Point to the farthest spot for both force cards",
        "Say that force never changes how far a ball rolls",
      ],
      correct: 0,
      rubric: {
        what: "Demonstrates light and strong force with one object and matches each result to its force cue",
        notYet: "Rolls with the same force each try or cannot connect distance traveled to light versus strong cues.",
        partly: "Produces two different rolling forces with modeling, or matches one result card correctly.",
        yes: "Sends the same object softly and firmly from one start spot and accurately matches each result to its force cue.",
      },
    },
  },

  "aivo.physical-education.1.mark-tasting-chart": {
    materials: "a class new-food chart, tried-it and passed-today picture stickers, food photo cards, and AAC choice icons",
    teach:
      "Exploring new foods is always your choice, and nobody has to take a bite if they are not ready or have an allergy. On our class tasting chart, you can place a colorful dot beside a fruit or veggie you chose to taste, or use a friendly pass card to show you looked, smelled, or passed today. Both choices belong on our chart and help us respect our own bodies.",
    guided: {
      prompt:
        "Today the class offers sliced yellow bell pepper on a tasting tray. Eli decides he does not want to taste pepper today. What can he place on the optional tasting chart?",
      choices: [
        "A friendly pass sticker or AAC pass symbol, with zero pressure to eat",
        "A tried-it sticker even though he did not taste it",
        "A sad face because passing is not allowed",
      ],
      correct: 0,
      hint: "Passing is always respected on our class chart—just mark the pass option.",
    },
    practice: {
      prompt:
        "Nadia smells a crisp jicama slice, chooses to take one tiny nibble, and smiles. How can she record her choice on the class chart?",
      choices: [
        "Leave the room without telling anyone",
        "Place her mark or picture dot in the tried-it row beside jicama",
        "Cross out her classmates' marks on the poster",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each child's choice during class tasting time to the respectful chart mark.",
      pairs: [
        ["Tasted a small piece of mango", "Tried-it mark"],
        ["Looked at snap peas and said no thank you", "Pass mark"],
        ["Has a food allergy to that snack", "Safe pass mark"],
        ["Nibbled a tiny cucumber coin", "Tried-it mark"],
      ],
    },
    check: {
      prompt:
        "Why does our class tasting chart include a pass option right next to the tried-it option?",
      choices: [
        "So students who pass have to sit apart from friends",
        "Because only vegetables can be tried at school",
        "So every learner can record an honest choice safely without pressure",
      ],
      correct: 2,
    },
    reteach:
      "Think of our tasting chart as an explorer's notebook where you are the boss of your own mouth. First, check the food picture card and confirm it is safe for your body. Next, decide if you want to take a tiny taste today or use your polite pass card. Finally, put your sticker or tap your AAC button for whichever honest choice you made.",
    transfer: {
      setting: "At a family dinner",
      prompt:
        "At dinner, Uncle Ray serves roasted squash that Omar has never tried before. Which response shows polite choice-making just like our class tasting routine?",
      choices: [
        "Deciding calmly to take a small taste or saying no thank you politely",
        "Yelling yuck across the whole table",
        "Hiding the squash under a napkin so nobody notices",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "At the end of a month of optional class tastings, which chart habit shows respectful self-recording?",
      choices: [
        "Pressuring a classmate to take a bite so the chart looks fuller",
        "Marking your own tried-it or pass choices honestly with stickers or AAC while respecting everyone else's choice",
        "Marking foods you are allergic to as tasted",
      ],
      correct: 1,
      rubric: {
        what: "Records own optional tasting or pass choices on a chart without pressure",
        notYet: "Needs direct adult prompting to locate a chart choice or feels pressured to mark only tried-it.",
        partly: "Marks one tasting or pass choice with a reminder about where the icon goes on the chart.",
        yes: "Independently records at least one honest tasting choice or pass mark using stickers or AAC with zero pressure.",
      },
    },
  },

  "aivo.physical-education.1.match-food-jobs": {
    materials: "familiar food photo cards and three body-job mats: Move Energy, Grow Strong, and Stay Well",
    teach:
      "Foods help our bodies do three big jobs: give us energy to move and play, help our muscles and bones grow strong, and give us vitamins that help us stay well. Familiar meals from every family—like rice, oats, beans, eggs, berries, greens, tortillas, or yogurt—pitch in to help us. Even better, many everyday foods help with more than one job at the same time!",
    guided: {
      prompt:
        "Look at the card showing a warm bowl of oatmeal or whole-grain toast before morning play. Which body job does grain energy help with right away?",
      choices: [
        "Making shoes tie themselves",
        "Turning the lights on in the gym",
        "Giving steady energy to move and play",
      ],
      correct: 2,
      hint: "Grains like oats, rice, and bread are great fuel for moving and playing.",
    },
    practice: {
      prompt:
        "Maya picks a card with bright orange slices and crisp red berries. Which body-job mat matches colorful fruits full of vitamins?",
      choices: [
        "Stay well and fight off germs",
        "Make the playground slides taller",
        "Keep sneakers shiny and dry",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each familiar food card to a main body job it supports.",
      pairs: [
        ["Warm brown rice or corn tortilla", "Energy to move"],
        ["Black beans, tofu, or boiled eggs", "Help muscles grow"],
        ["Broccoli florets or bright berries", "Help the body stay well"],
        ["Milk or calcium-fortified soy milk", "Help bones grow strong"],
      ],
    },
    check: {
      prompt:
        "Sam asks whether a cup of yogurt with berries can help the body in more than one way. What is true about foods and body jobs?",
      choices: [
        "Every food is only allowed to do one tiny job",
        "One food or snack can help with more than one job, like growing strong and staying well",
        "Foods only help on weekends, not school days",
      ],
      correct: 1,
    },
    reteach:
      "Let us sort food cards onto three big helper mats. Our Move mat holds fuel foods like rice, bread, oats, and noodles that help us play. Our Grow mat holds builder foods like beans, fish, eggs, nuts, or yogurt that build muscles and bones. Our Stay Well mat holds colorful fruits and veggies like carrots, spinach, and oranges. Remember, foods like beans or milk can even visit two mats!",
    transfer: {
      setting: "Packing a snack box",
      prompt:
        "Before an afternoon park visit, Kai packs apple slices and peanut-free sunflower seed butter on whole-wheat crackers. How does this mix help his body?",
      choices: [
        "It only makes the lunchbox heavier to carry",
        "It replaces the need to drink water completely",
        "It brings together foods for moving energy, growing muscles, and staying well",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "You have three body-job mats—Move, Grow, and Stay Well—and cards for rice, lentils, and spinach. Which match shows you understand food jobs?",
      choices: [
        "Rice to Move, lentils to Grow (and Move), and spinach to Stay Well",
        "Put all three cards off the table because snacks do not help the body",
        "Put rice on Stay Well only and leave Move and Grow empty",
      ],
      correct: 0,
      rubric: {
        what: "Matches familiar foods to energy, growth, and staying-well body jobs",
        notYet: "Places food cards randomly on body-job mats without connecting foods to how they help.",
        partly: "Matches one or two familiar foods to body-job cues with a teacher example.",
        yes: "Accurately matches familiar foods to Move, Grow, and Stay Well cues and recognizes foods can support multiple jobs.",
      },
    },
  },

  "aivo.physical-education.1.change-after-cue": {
    materials: "picture feedback cards (eyes up, softer landing, wider base, slow push) and floor target spots",
    teach:
      "Feedback cues are friendly tips from a teacher or coach that help our movements feel smoother and safer. When a coach shows a picture card or gives one clear tip—like eyes up, softer knees, or gentler push—we pause, look at the cue, and try the move one more time with that change. Then we can point to, sign, or tap the cue card we used.",
    guided: {
      prompt:
        "While rolling a ball toward cones, Liam looks down at his shoes and the ball curves off the mat. His teacher holds up the eyes-up picture card. What should Liam change on his next try?",
      choices: [
        "Keep staring straight at his shoes",
        "Lift his eyes toward the target cones before rolling",
        "Stop rolling and walk away from the station",
      ],
      correct: 1,
      hint: "Match your next try to the exact picture the teacher showed: eyes up toward the cones.",
    },
    practice: {
      prompt:
        "After a noisy stomp on the floor spot, Tessa's coach gives one cue: land with softer knees like a quiet cat. How does Tessa show she used that feedback?",
      choices: [
        "She jumps again and bends her knees softly for a quiet landing",
        "She stomps twice as loudly on the next try",
        "She spins in a circle without landing on the spot",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each friendly coach cue to the movement adjustment it guides.",
      pairs: [
        ["Eyes up toward the lane", "Look ahead instead of at your lap"],
        ["Softer landing", "Bend knees gently on touchdown"],
        ["Gentle feather push", "Roll the ball with lighter force"],
        ["Pause on the brake", "Hold wheels still right on the tape line"],
      ],
    },
    check: {
      prompt:
        "After trying a gentler wheel brake following a slow-stop cue, how can Mateo let his teacher know which feedback tip helped him?",
      choices: [
        "Hide all the cue cards under a cone",
        "Shrug and roll away without checking in",
        "Point to, sign, or tap the slow-stop picture card",
      ],
      correct: 2,
    },
    reteach:
      "Practicing a change after a cue is a three-beat rhythm: Try, Notice, Adjust. First, try your move just once. Next, look at or listen to one helpful cue card—never five things at once, just one clear change. Finally, repeat that same move with the new adjustment and tap the card so your brain remembers what worked!",
    transfer: {
      setting: "Practicing at swim lessons",
      prompt:
        "During beginner water practice, the instructor gives one cue: keep your chin relaxed near the water while kicking gently. What shows Avery can use feedback in a new place?",
      choices: [
        "Lifting her head way back out of the water even higher",
        "Relaxing her chin near the water on her next gentle kick",
        "Splashing her hands over her eyes instead",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Coach Vigor gives you one picture cue—point fingers toward the hoop—after your first beanbag toss misses left. Which response shows mastery of using a movement cue?",
      choices: [
        "Tossing the exact same way without looking at the picture card",
        "Dropping the beanbag on the floor because the first try missed",
        "Repeating the toss while pointing fingers toward the hoop, then selecting the cue card you used",
      ],
      correct: 2,
      rubric: {
        what: "Adjusts a movement after one accessible feedback cue and identifies the cue used",
        notYet: "Repeats the original movement unchanged or needs physical guidance to apply a single cue.",
        partly: "Applies the named adjustment after an extra model, or adjusts without identifying the cue card.",
        yes: "Repeats the move with the named change after one accessible cue and points, signs, or selects that cue.",
      },
    },
  },

  "aivo.physical-education.1.rotate-without-reminders": {
    materials: "numbered station posters (1 to 4), directional floor arrows, a personal route card, and turn-token clips",
    teach:
      "In gym class, we rotate through fun stations so every learner gets a turn with each activity. Our station route card and floor arrows show the order—Station 1 moves to Station 2, Station 2 to Station 3, and Station 4 loops back to Station 1. When the chime rings or the visual switch-light glows, we place gear neatly down, let the next partner take a turn, and follow our route card without waiting for an adult to call our name.",
    guided: {
      prompt:
        "Devon just finished his turn at Station 2 (beanbag hoop) and hears the gentle station chime while the arrow light turns green. Where does his route card guide him next?",
      choices: [
        "Follow the arrow straight to Station 3",
        "Run across the room back to Station 1",
        "Stay at Station 2 while the next group waits",
      ],
      correct: 0,
      hint: "Stations go in steady number order: after 2 comes 3.",
    },
    practice: {
      prompt:
        "Before leaving Station 3 (ribbon waves), what helpful habit gets the station ready for the next classmate?",
      choices: [
        "Toss the ribbons into a tangled pile in the walking lane",
        "Set the ribbons neatly in the basket and step aside along the arrow",
        "Carry the Station 3 ribbons with you to Station 4",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each station number on the gym route card to the next station after the rotation signal.",
      pairs: [
        ["Finishing Station 1 (balance spots)", "Move to Station 2"],
        ["Finishing Station 2 (beanbag toss)", "Move to Station 3"],
        ["Finishing Station 3 (stretch bands)", "Move to Station 4"],
        ["Finishing Station 4 (bowling lane)", "Loop back to Station 1"],
      ],
    },
    check: {
      prompt:
        "At Station 1, two partners share one soft foam ball. Maya just rolled her turn. How does she share turns smoothly without needing an adult reminder?",
      choices: [
        "Roll the ball five times in a row before looking up",
        "Hold the ball tightly while chatting with another group",
        "Pass the ball or turn token to her partner and cheer their turn",
      ],
      correct: 2,
    },
    reteach:
      "Hold your pocket route card with numbers 1, 2, 3, and 4 connected by bright arrows. Put a tiny clothespin on the station where you are right now. When the chime sounds or the rotate picture flips up, slide your clothespin one step forward, place your station tool neatly in its bin, and follow the floor arrow to your new number!",
    transfer: {
      setting: "Classroom learning centers",
      prompt:
        "During reading centers, the visual board lights up to show Center B moves to Center C. How does Chloe use her station-rotation skill in the classroom?",
      choices: [
        "Neatly stack her center cards and move calmly to Center C without waiting for a personal call",
        "Wait at Center B until the teacher walks over and points three times",
        "Walk to Center A because her favorite puzzle is there",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "The rotate chime rings at Station 4 while you are finishing with a partner. Which sequence shows independent station rotation?",
      choices: [
        "Leave gear scattered on the mat and ask the teacher where to go",
        "Put gear back in the Station 4 bin, check the route card arrow, and travel safely to Station 1",
        "Take one more extra turn after everyone else has rotated",
      ],
      correct: 1,
      rubric: {
        what: "Follows a visible station order and shares turns without individual adult reminders",
        notYet: "Waits for individual verbal or physical direction before sharing turns or moving to the next station.",
        partly: "Moves to the next station with one glance at a peer or needs a reminder to tidy gear and pass turns.",
        yes: "Uses the visible route card to share turns, tidy gear, and rotate stations cleanly without adult reminders.",
      },
    },
  },

  "aivo.physical-education.1.prep-sun-water": {
    materials: "outdoor-play checklist cards, a sun hat, pretend sunscreen bottle, refillable water bottle, and a shade-tree map",
    teach:
      "Playing outdoors on a sunny day feels wonderful when we prepare our bodies first. Three smart outdoor habits keep us comfortable and safe: bring a refillable water bottle for frequent sips, use sun protection like a brimmed hat, shade sleeves, or adult-applied sunscreen, and spot a shady tree or canopy where we can take cool rest breaks whenever we feel warm.",
    guided: {
      prompt:
        "Before heading out to the sunny soccer field, Amir packs his backpack using the outdoor checklist. Which pair of items helps protect him from sun and thirst?",
      choices: [
        "A winter wool scarf and heavy snow boots",
        "A cardboard box and two paintbrushes",
        "A brimmed sun hat and a filled water bottle",
      ],
      correct: 2,
      hint: "Look for one item that shades your skin or head and one item for drinking water.",
    },
    practice: {
      prompt:
        "After fifteen minutes of sunny playground play, Sofia notices her forehead feels hot and her mouth feels dry. Where should she head for a quick break?",
      choices: [
        "Under the shady pavilion roof to rest and drink water",
        "Right into the brightest open blacktop spot",
        "Behind the bushes far away from adult view",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each outdoor-play item or spot to the sun-safety job it does.",
      pairs: [
        ["Refillable water bottle", "Keeps your body hydrated"],
        ["Wide-brimmed hat or sunscreen", "Protects skin from strong sun"],
        ["Shady tree or covered bench", "Gives a cool rest break"],
        ["Sunglasses with UV protection", "Protects eyes from bright glare"],
      ],
    },
    check: {
      prompt:
        "Lucas prefers not to wear hats because of how they feel on his head. What other approved sun-protection option can he choose with his grown-up before sunny play?",
      choices: [
        "Skip all sun protection and stay in full sun",
        "Use adult-approved sunscreen and a light long-sleeve shade shirt plus shade breaks",
        "Drink water only after returning home at night",
      ],
      correct: 1,
    },
    reteach:
      "Remember our outdoor three-check rhyme: Sip, Shield, Shade! Sip means bringing your water bottle and taking cool drinks before you even feel parched. Shield means choosing a comfortable sun protector—a hat, sunscreen with an adult, or light shade sleeves. Shade means pointing to the coolest shaded bench or tree as soon as you arrive outside so you always know your rest spot.",
    transfer: {
      setting: "Family picnic at the park",
      prompt:
        "On a bright Saturday morning, Jordan's family sets out for a park picnic. Which three-part readiness plan covers water, sun protection, and cool breaks?",
      choices: [
        "Bring soda only, stay on sunny slides nonstop, and leave jackets in the car",
        "Bring only a soccer ball and wait until sunset to rest",
        "Pack water bottles, put on sunscreen or a sun hat, and set the blanket near a shady tree",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Looking at a picture of a sunny school yard with a bright field, a shaded canopy bench, and a gear table, which choices show complete sunny-play prep?",
      choices: [
        "Select the water bottle, pick a hat or sunscreen option, and point to the shaded canopy for breaks",
        "Pick only the jump rope and point to the hottest sunny corner",
        "Choose a water bottle but leave it inside the classroom",
      ],
      correct: 0,
      rubric: {
        what: "Selects water, approved sun protection, and a shaded break spot for sunny outdoor play",
        notYet: "Selects unrelated indoor items or omits sun protection and shade options even with picture prompts.",
        partly: "Identifies two of the three outdoor readiness habits and needs a hint for the third.",
        yes: "Given an outdoor scene, independently selects water, an approved sun-protection option, and a shaded break spot.",
      },
    },
  },

  "aivo.physical-education.1.stop-look-listen": {
    materials: "a gym practice crosswalk mat, pretend cardboard cars, a stop-look-listen sequence strip, and wait/cross cue cards",
    teach:
      "Whenever we come to a street or practice crosswalk, we always pause with a trusted adult and use our safety routine: Stop, Look, and Listen. First, stop completely behind the curb or painted edge—never step into the road early. Next, check left, then right, then left again (or use your accessible head scan or adult partner check) while listening for engines, bike bells, or rolling wheels before crossing together.",
    guided: {
      prompt:
        "Benji rolls up to the edge of the gym practice crosswalk with his teacher. What is the very first thing Benji must do before looking for pretend cars?",
      choices: [
        "Roll halfway into the painted stripes before checking",
        "Stop completely behind the practice curb line",
        "Wave to a friend across the gym and move ahead",
      ],
      correct: 1,
      hint: "Safety starts at the curb edge: always stop first before scanning.",
    },
    practice: {
      prompt:
        "At the practice curb, Maya looks left, then looks right, and sees a pretend bicycle rolling from the right side. Which card should Maya select?",
      choices: [
        "Wait safely behind the curb until the lane is completely clear",
        "Step out right in front of the rolling bike",
        "Close her eyes and walk across slowly",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each crosswalk safety step to what it helps you check.",
      pairs: [
        ["Stopping behind the curb edge", "Keeps feet and wheels out of traffic"],
        ["Looking left, right, then left again", "Checks both directions for moving vehicles"],
        ["Listening with calm ears or adult partner check", "Notices engines, horns, or bike bells"],
        ["Crossing only when the lane is clear with an adult", "Gets across safely together"],
      ],
    },
    check: {
      prompt:
        "Why do we look left a second time—left, right, left—right before stepping off the practice curb?",
      choices: [
        "Because cars only ever drive from the right side",
        "Because looking twice makes your shoes move faster",
        "Because traffic coming from the left enters the closest lane first and could appear while you looked right",
      ],
      correct: 2,
    },
    reteach:
      "Practice the three calm beats at our painted floor curb: Beat one, Freeze behind the line—shoes and wheelchair footrests stay back. Beat two, Scan left, right, left—or check together with your adult partner if turning your neck or hearing sounds is tricky. Beat three, Decide: tap Wait if anything is moving, or tap Cross when both ways are empty and your adult gives the go-ahead.",
    transfer: {
      setting: "Walking through a school parking lot",
      prompt:
        "After school, Noah and his mom reach the painted crosswalk outside the pickup lane. How does Noah practice his crossing check with his mom?",
      choices: [
        "Dart ahead to the car while his mom is still tying her bag",
        "Stop at the sidewalk edge, hold or stay beside his mom, look left-right-left, and listen before crossing",
        "Look straight down at his backpack zippers while walking",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "In our supervised practice crosswalk, you stop at the curb, check left-right-left with listening or partner support, and see zero pretend vehicles moving. Which cue completes the check safely?",
      choices: [
        "Turn around and never look at the road",
        "Run diagonally outside the painted stripes",
        "Select the safe-to-cross card and travel straight across with your adult while continuing to watch",
      ],
      correct: 2,
      rubric: {
        what: "Demonstrates stop, left-right-left or accessible scan, listen, and wait-or-cross decision at a practice curb",
        notYet: "Steps past the practice curb without pausing or crosses while a pretend vehicle is moving.",
        partly: "Stops at the curb and looks one way, needing a prompt to complete the full scan or wait-cross cue.",
        yes: "Stops behind the practice curb, completes an accessible left-right-left scan with listening or adult support, and selects the safe wait-or-cross cue.",
      },
    },
  },

  // =========================================================================
  // GRADE 2 (14 skills)
  // =========================================================================

  "aivo.physical-education.2.track-active-week": {
    materials: "a seven-day movement tracker chart, colorful crayons or star stickers, and accessible activity picture cards",
    teach:
      "Tracking active play across a week helps us celebrate all the joyful ways our bodies move—whether we walk the dog, wheel around the park, stretch to music, dance seated, or shoot foam hoops. Each time you finish a block of active play, add one mark, sticker, or AAC stamp under that day of the week. There is no required score or total; your chart simply tells the story of your movement week.",
    guided: {
      prompt:
        "On Tuesday afternoon, Leo finishes twenty minutes of seated balloon volleyball with his sister. Where should he place his star sticker on the week tracker?",
      choices: [
        "In the Tuesday column to record his active-play block",
        "Across Saturday and Sunday before those days happen",
        "Nowhere, because seated games do not count as movement",
      ],
      correct: 0,
      hint: "Every accessible active-play block counts—match the sticker to the day you moved.",
    },
    practice: {
      prompt:
        "Priya looks at her finished week chart: Monday has 1 dot, Wednesday has 2 dots, and Friday has 1 dot. If a teacher asks her to point to a day when she moved her body, which choice is accurate?",
      choices: [
        "Point to Thursday, which is blank",
        "Point to Wednesday, where two movement dots are recorded",
        "Erase Monday so all days look blank",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each everyday activity to whether it earns a mark on an active-play tracker or is a quiet rest time.",
      pairs: [
        ["Rolling along a park trail with family", "Active-play mark"],
        ["Dancing to two favorite songs in the living room", "Active-play mark"],
        ["Gentle yoga stretches on a floor mat", "Active-play mark"],
        ["Taking a restful afternoon nap", "Quiet rest time"],
      ],
    },
    check: {
      prompt:
        "On Thursday it poured rain and Sam rested indoors with books, so his Thursday column stayed open. What does an open box on a personal movement tracker mean?",
      choices: [
        "That Sam has to start his whole chart over from scratch",
        "That Sam broke the tracker rules",
        "Simply that Thursday was a quiet rest day, and every body needs rest days too",
      ],
      correct: 2,
    },
    reteach:
      "Picture your seven-day movement chart like a friendly sticker calendar from Sunday to Saturday. Whenever you finish a fun block of moving—walking, wheeling, stretching, gardening, or gym play—find today's day name at the top and color one square or tap your AAC tracker icon. Later, slide your finger down a column with stickers to show a day you chose to be active.",
    transfer: {
      setting: "Planning a weekend with family",
      prompt:
        "On Sunday evening, Zoe looks over her colored movement squares with her dad and notices she loved Friday's hallway obstacle path. How can her tracker help her plan next week?",
      choices: [
        "It helps her remember enjoyable movement ideas she might choose again next week",
        "It forces her to repeat the exact same move ten times every morning",
        "It compares her chart against her classmates to pick a winner",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "At the end of the week, Jordan has placed stickers on Monday, Tuesday, and Thursday after accessible play blocks. Which action demonstrates using the active-week tracker well?",
      choices: [
        "Adding fake stickers on blank days to reach a big number",
        "Recording only real play blocks and pointing clearly to one recorded day on the chart",
        "Throwing away the chart because not every single square is filled",
      ],
      correct: 1,
      rubric: {
        what: "Records accessible active-play blocks on a weekly tracker and identifies a recorded day",
        notYet: "Needs hand-over-hand support to match a day column or cannot locate any recorded day on the tracker.",
        partly: "Adds stickers for play blocks with a reminder of today's column, or points to a day only when named.",
        yes: "Independently records active-play blocks with marks, stickers, or AAC and points to a recorded day without pressure for a quota.",
      },
    },
  },

  "aivo.physical-education.2.pick-calming-strategy": {
    materials: "calming-strategy choice cards (finger breathing, shoulder stretch, quiet counting), a swap-tool card, and a pause card",
    teach:
      "When our minds feel busy or our muscles feel jittery, having two calming choices lets us pick what feels best in the moment. You might trace five slow breaths along your fingers, reach into a gentle seated shoulder stretch, or count quietly to ten in your head. If the first tool does not feel right today, you can always signal stop and try the second tool instead.",
    guided: {
      prompt:
        "Before a loud school assembly, Hannah looks at two calming cards: finger-trace breathing and gentle arm stretches. She notices her arms feel stiff from sitting. Which strategy fits what her body wants right now?",
      choices: [
        "Shouting over the microphone to stretch her voice",
        "Doing neither tool and gripping her desk tightly",
        "Trying the gentle seated arm and shoulder stretch",
      ],
      correct: 2,
      hint: "Listen to what feels comfortable right now—stiff arms often enjoy a gentle stretch.",
    },
    practice: {
      prompt:
        "Noah starts quiet counting to ten after a bumpy recess game, but notices counting is not helping him settle today. What is a healthy next step?",
      choices: [
        "Tap his switch-tool card and try slow finger breathing instead",
        "Decide calming tools never work and run into the hallway",
        "Keep forcing himself to count even though it feels uncomfortable",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each calming strategy card to how a student uses it comfortably.",
      pairs: [
        ["Finger-trace breathing", "Inhale tracing up a finger, exhale tracing down"],
        ["Gentle shoulder stretch", "Lift shoulders softly and let them melt down"],
        ["Quiet counting", "Count steady numbers silently in your mind"],
        ["Switch-tool signal", "Pause one tool and pick a different option"],
      ],
    },
    check: {
      prompt:
        "Why is it helpful to choose between two calming strategies instead of being told only one tool works for everyone?",
      choices: [
        "Because breathing is only allowed in kindergarten",
        "Because different bodies and moments feel better with different calming tools",
        "Because picking a stretch earns extra recess minutes",
      ],
      correct: 1,
    },
    reteach:
      "Think of calming strategies like picking a cozy jacket or a soft hat—you choose what fits the weather inside you right now. Hold two picture cards side by side, such as slow belly breaths and a gentle neck-and-arm stretch. Point to the one you want to try first, test it softly for three slow counts, and remember you can always hold up your pause card or switch to the other card anytime.",
    transfer: {
      setting: "Waiting at the dentist office",
      prompt:
        "In a quiet dentist waiting room, Mia feels butterflies in her stomach while waiting for her name. Which discreet calming choice can she use right in her chair?",
      choices: [
        "Jump on top of the waiting room chairs",
        "Hide under the magazine table without telling her parent",
        "Trace slow breaths on her five fingers or count softly to ten",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "After a practice cue, your teacher places two strategy cards on your desk: tracing breaths and gentle seated stretches. Which response shows confident tool selection?",
      choices: [
        "Choosing the strategy that feels comfortable, trying it gently, and signaling if you want to stop or switch",
        "Refusing to look at either card and knocking them off the table",
        "Copying a neighbor's stretch even when your own shoulder feels sore",
      ],
      correct: 0,
      rubric: {
        what: "Chooses and demonstrates one of two calming strategies and signals to pause or switch as needed",
        notYet: "Needs direct modeling to select a strategy card and does not attempt or signal a preference.",
        partly: "Selects a picture card with a prompt and briefly tries the strategy before needing guidance.",
        yes: "Independently selects and demonstrates a comfortable calming strategy after a cue and can signal stop or switch.",
      },
    },
  },

  "aivo.physical-education.2.sort-easy-stressful": {
    materials: "everyday scene picture cards and three sorting mats: Feels Easy, Feels Stressful, and Depends or Not Sure",
    teach:
      "Every single person experiences everyday moments in their own way—a loud birthday song might feel easy and exciting to one kid and stressful to another, and neither feeling is wrong! Sorting picture scenes into Feels Easy, Feels Stressful, and Depends or Not Sure helps us know ourselves better. Notice too that some scenes land in Depends because our feeling can shift depending on who is with us or how loud the room is.",
    guided: {
      prompt:
        "Leo puts the picture of a busy cafeteria in his Feels Stressful pile, while his friend Kai puts the exact same picture in Feels Easy. What is true about their two charts?",
      choices: [
        "Leo made a mistake because cafeterias are always easy",
        "Both charts are valid because each person sorts scenes by how they feel to themselves",
        "Kai made a mistake because loud rooms must always be stressful",
      ],
      correct: 1,
      hint: "Personal feelings are never graded as wrong—two friends can feel differently about the same scene.",
    },
    practice: {
      prompt:
        "Elena holds up a card showing trying a brand-new gym game and thinks, 'If I get a picture demo first it feels easy, otherwise it feels stressful!' Which sorting mat fits her card best?",
      choices: [
        "Depends or Not Sure",
        "Throw the card away because it does not fit",
        "Only Feels Easy forever",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each reflection about an everyday scene card to the sorting mat it explains.",
      pairs: [
        ["This moment feels calm and comfortable to me", "Feels Easy mat"],
        ["This moment makes my body feel tense or worried", "Feels Stressful mat"],
        ["My feeling changes depending on noise or support", "Depends or Not Sure mat"],
        ["I want time to think before deciding how it feels", "Depends or Not Sure mat"],
      ],
    },
    check: {
      prompt:
        "How does knowing which scenes land in your Feels Stressful pile help you during the school day?",
      choices: [
        "It proves you are not allowed to visit those places ever again",
        "It lets classmates tease you about your cards",
        "It helps you and trusted adults plan helpful supports like headphones or a calm break ahead of time",
      ],
      correct: 2,
    },
    reteach:
      "Place three colorful mats on your table: green for Feels Easy, yellow for Depends or Not Sure, and blue for Feels Stressful. Look at one everyday picture at a time—like reading aloud, lining up, riding a bus, or playing catch. Ask yourself quietly how your own tummy and shoulders feel in that picture, place the card on the mat that matches you, and pick one yellow card whose feeling could change depending on what happens.",
    transfer: {
      setting: "Getting ready for a field trip",
      prompt:
        "Before a museum trip, Marco tells his teacher that the bus ride lands in his Depends pile because loud singing bothers his ears. What helpful plan matches his self-check?",
      choices: [
        "Telling Marco he has to love loud bus singing",
        "Bringing cozy ear defenders and sitting near a calm buddy on the bus",
        "Canceling the entire museum trip for everyone",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "After sorting six everyday school scenes into your own Easy, Stressful, and Depends piles, which follow-up shows strong personal reflection?",
      choices: [
        "Changing every card to match the classmate sitting beside you",
        "Insisting that every kid in the room must sort their cards the exact same way",
        "Explaining or pointing to one card whose feeling depends on what happens, while respecting that all feelings are okay",
      ],
      correct: 2,
      rubric: {
        what: "Sorts everyday scenes into personal easy, stressful, and depends piles and identifies one situational card",
        notYet: "Leaves scene cards unsorted or asks an adult which pile is the right answer for their own feelings.",
        partly: "Sorts scenes into easy and stressful piles with prompting to notice one scene that can depend on context.",
        yes: "Independently sorts everyday scenes by personal experience and indicates one card whose feeling depends on what happens.",
      },
    },
  },

  "aivo.physical-education.2.catch-hands-only": {
    materials: "soft foam balls or yarn balls, an adapted scoop or lap catch tray, and hand-pocket visual cards",
    teach:
      "Catching a gentle toss out in front of your body keeps your balance steady and prepares you to pass right away. Hold your hands out in front like an open basket—pinkies near each other for low tosses, thumbs near each other for chest-high tosses—or hold an adapted catch scoop out ahead of your chest. Watch the soft ball all the way into your hands or scoop without pulling it tightly against your ribs.",
    guided: {
      prompt:
        "A partner tosses a soft yarn ball gently toward Amir's chest. Where should Amir hold his hands or catch scoop to receive it cleanly?",
      choices: [
        "Out in front of his body with eyes tracking the ball",
        "Pressed flat against his stomach like a bear hug",
        "Tucked behind his back until the last moment",
      ],
      correct: 0,
      hint: "Reach slightly forward to meet the gentle toss in front of you instead of trapping it on your torso.",
    },
    practice: {
      prompt:
        "Sofia receives a gentle underhand toss below her waist. How should her fingers face to make a cozy low catch basket?",
      choices: [
        "Elbows pinned tight against her hips with palms facing away",
        "Pinkies close together with fingers relaxed and cupped forward",
        "Hands closed into tight fists",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each gentle ball toss height to the helpful receiving cue.",
      pairs: [
        ["Soft toss arriving near your chest", "Thumbs near each other out in front"],
        ["Soft toss arriving near your waist", "Pinkies near each other out in front"],
        ["Using an adapted scoop or catch mitt", "Hold the scoop open ahead of your torso"],
        ["Ball touches your open fingers", "Give gently with soft hands—no chest trap"],
      ],
    },
    check: {
      prompt:
        "When Devon catches a foam ball by hugging it tightly against his sweatshirt, what small change helps him catch with hands only on the next gentle toss?",
      choices: [
        "Close his eyes right before the ball arrives",
        "Step backward while crossing both arms over his chest",
        "Keep his elbows slightly bent out in front and close his fingers softly around the ball",
      ],
      correct: 2,
    },
    reteach:
      "Imagine your two hands—or your adapted scoop—are a friendly butterfly net resting a short stretch out in front of your belly button. First, tap the receiving space in the air right in front of you so you know where the catch happens. Next, watch a soft fleece ball float slowly into that space, cushion it with soft fingers, and hold it away from your shirt for a quiet count of one!",
    transfer: {
      setting: "Playing catch at the park",
      prompt:
        "At a family picnic, Lily's cousin tosses a light beach ball softly across the grass. How does Lily catch it cleanly out in front?",
      choices: [
        "Watch the beach ball all the way into her open front hands without hugging it to her torso",
        "Turn her head to the side and let the ball bounce off her chest",
        "Swat the beach ball downward into the grass",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "After receiving a gentle toss away from her torso, Nadia's teacher asks her to show the receiving area. Which action demonstrates the skill?",
      choices: [
        "Pointing to her shoulders and squeezing the ball against her chin",
        "Catching with open hands or adapted scoop out in front and pointing to that front space",
        "Letting the ball bounce twice before picking it up from the floor",
      ],
      correct: 1,
      rubric: {
        what: "Catches a gentle toss away from the torso using hands or adapted equipment and indicates the catch zone",
        notYet: "Traps tosses against the chest or turns away before the soft ball reaches front receiving space.",
        partly: "Catches out in front on some tosses or needs a visual cue to point to the front receiving zone.",
        yes: "Consistently captures a gentle toss out in front with hands or adapted equipment and points to the receiving area.",
      },
    },
  },

  "aivo.physical-education.2.dribble-in-place": {
    materials: "bouncy playground balls, flat floor marker spots, an adapted bounce tether or seated lap-side spot, and finger-pad cards",
    teach:
      "Dribbling in place means pushing a ball smoothly toward one floor spot so it bounces right back to your waiting hand five times in a row. Use your soft finger pads—not a noisy flat slap—and push the ball straight down beside your hip or wheelchair wheel at a calm pace you choose. Keeping your eyes glancing softly at the spot helps all five bounces stay right near your marker.",
    guided: {
      prompt:
        "Carlos wants his playground ball to bounce smoothly up and down near his yellow floor spot. Which hand touch gives the best bounce control?",
      choices: [
        "Slapping the ball hard with a flat stiff palm",
        "Poking the ball sideways with one thumb",
        "Pushing steadily downward with spread finger pads",
      ],
      correct: 2,
      hint: "Soft finger pads push the ball like a gentle elevator instead of slapping it away.",
    },
    practice: {
      prompt:
        "After two smooth bounces near her side spot, Tessa pushes the third bounce at a slant and the ball rolls away. What helps her keep five bounces near one spot?",
      choices: [
        "Aiming each downward push straight at the center of her floor marker",
        "Bouncing the ball higher than her head every time",
        "Switching hands wildly mid-bounce while spinning around",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Sort each dribbling habit into Stays Near the Spot or Sends the Ball Away.",
      pairs: [
        ["Soft finger-pad pushes aimed at the yellow disc", "Stays Near the Spot"],
        ["Steady waist-high bounces at your own calm pace", "Stays Near the Spot"],
        ["Hard flat-palm slaps pushing forward", "Sends the Ball Away"],
        ["Bouncing the ball up near the basketball hoop", "Sends the Ball Away"],
      ],
    },
    check: {
      prompt:
        "Omar sits in his chair with a marker disc taped beside his right wheel and completes five connected bounces at a comfortable pace. How does he check his work afterward?",
      choices: [
        "Ask how many seconds it took to beat the class",
        "Look at the marker disc and point to show whether the ball stayed near his spot",
        "Kick the ball across the court to end the turn",
      ],
      correct: 1,
    },
    reteach:
      "Let us shrink the goal first: start with just one push-and-catch right on top of the floor disc, using spread finger pads. Feel the ball return softly like a yo-yo! Next, connect two bounces, then three, then five calm bounces in a row—whether standing or seated beside your marker—checking that every single touch lands close to your spot.",
    transfer: {
      setting: "On a driveway basketball court",
      prompt:
        "On a calm afternoon outside, Mia practices bouncing a junior basketball next to a chalk circle on the sidewalk. Which habit keeps her ball inside the chalk circle?",
      choices: [
        "Hitting the ball as hard as she can so it hops over the fence",
        "Dribbling while running away from the chalk circle",
        "Keeping waist-high finger-pad pushes aimed straight down inside the circle",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "At your marked gym spot, you prepare for five connected one-hand or adapted bounces. Which performance shows steady in-place control?",
      choices: [
        "Five calm consecutive bounces staying near the marker, then pointing to confirm spot control",
        "Two bounces near the spot followed by chasing the ball across three lanes",
        "Slapping the ball loudly while stepping far off the marker",
      ],
      correct: 0,
      rubric: {
        what: "Controls five consecutive in-place bounces near a marker and checks spot accuracy",
        notYet: "Loses control after one bounce or needs hand-over-hand support to aim bounces near the marker.",
        partly: "Completes two to four consecutive bounces near the spot before drifting off the marker.",
        yes: "Independently controls five consecutive own-pace bounces near the marked spot and indicates whether the ball stayed near it.",
      },
    },
  },

  "aivo.physical-education.2.patterned-travel-beat": {
    materials: "pattern cards (gallop, skip, patterned wheel push), a steady woodblock or visual metronome, and floor travel lanes",
    teach:
      "A travel pattern repeats the same cozy rhythm over and over while moving along a lane—like step-together-step-together for a gallop, step-hop-step-hop for a skip, or push-glide-push-glide for a patterned wheelchair rhythm. Listening to a woodblock, watching a steady light pulse, or feeling a tactile beat helps us keep our chosen pattern smooth from start to finish. After traveling, we match the pattern we chose to its picture card.",
    guided: {
      prompt:
        "Avery chooses a gallop card where the same front foot always leads—step-together, step-together—along a short lane. What makes a gallop different from a skip?",
      choices: [
        "A gallop spins backward in tiny circles",
        "A gallop keeps the same lead foot in front with a step-together rhythm",
        "A gallop never repeats the same step twice",
      ],
      correct: 1,
      hint: "In a gallop, one shoe stays the leader in front while the back shoe slides up behind it.",
    },
    practice: {
      prompt:
        "Lucas uses a wheelchair and selects the patterned-push card showing push-glide, push-glide to the steady visual beat light. How does he show he is following the pattern?",
      choices: [
        "Repeating push on beat one and smooth glide on beat two all the way down his lane",
        "Stopping randomly in the middle to spin three times",
        "Pushing unevenly with no connection to the beat light",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each repeated movement rhythm to the travel pattern card it names.",
      pairs: [
        ["Same foot leads: step-together, step-together", "Gallop pattern"],
        ["Switch feet: step-hop, step-hop", "Skip pattern"],
        ["Steady two-part wheel rhythm: push-glide, push-glide", "Patterned push rhythm"],
        ["Clap-step, clap-step marching on the beat", "Marching pattern"],
      ],
    },
    check: {
      prompt:
        "After finishing a short lane with a steady step-hop, step-hop rhythm on the woodblock beat, which pattern card should Maya point to?",
      choices: [
        "The freeze-statue card",
        "The crawl-low card",
        "The skip pattern card",
      ],
      correct: 2,
    },
    reteach:
      "Chant or tap your pattern on your knees first while watching the beat light: step-close, step-close for gallop; step-hop, step-hop for skip; or push-glide, push-glide for patterned wheel travel. Keep your route short and relaxed with plenty of personal space. When you reach the end cone, tap the picture card that matches the exact rhythm your body just repeated!",
    transfer: {
      setting: "Dancing at a community celebration",
      prompt:
        "At a neighborhood music festival, the drummer plays a steady two-beat rhythm while kids parade down a grassy lane. How can Eli join with his travel-pattern skill?",
      choices: [
        "Weaving across people without noticing the drumbeat",
        "Choosing one comfortable gallop, skip, or push-glide rhythm and repeating it with the beat",
        "Standing frozen and blocking the middle of the parade lane",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Coach Vigor starts a steady woodblock beat along a marked lane and lays out gallop, skip, and patterned-push cards. Which performance shows the skill?",
      choices: [
        "Changing into five random moves that ignore the steady beat",
        "Traveling down the lane and refusing to look at the pattern cards afterward",
        "Repeating one chosen gallop, skip, or push pattern smoothly with the beat and matching it to its card",
      ],
      correct: 2,
      rubric: {
        what: "Repeats a chosen gallop, skip, or patterned push rhythm to a beat and matches its card",
        notYet: "Moves without a repeating rhythm or cannot connect the movement pattern to any picture card.",
        partly: "Maintains the chosen pattern for part of the route or matches the card with a verbal hint.",
        yes: "Uses a chosen gallop, skip, or push pattern steadily with an audible, visual, or tactile beat and matches its card.",
      },
    },
  },

  "aivo.physical-education.2.combine-concept-sequence": {
    materials: "three decks of movement-concept cards (Direction, Level, Pathway), a three-slot plan board, and floor cones",
    teach:
      "Movement planners combine three building blocks into one fun travel sequence: a direction (forward or sideways), a level (low, medium, or high), and a pathway (straight, curved, or zigzag). First, arrange one card from each deck onto your three-slot plan board. Then follow your own card plan across the gym—walking, wheeling, or guiding a tabletop figure—showing all three choices together!",
    guided: {
      prompt:
        "Zoe places three cards on her plan board: Forward (direction), High (level), and Straight (pathway). How can Zoe travel to match all three cards at once?",
      choices: [
        "Travel forward in a straight line with arms stretched high overhead",
        "Scoot sideways along a zigzag path crouched low to the mat",
        "Stand completely still on one spot looking downward",
      ],
      correct: 0,
      hint: "Check every slot on Zoe's board: moving ahead, reaching high, and following a straight track.",
    },
    practice: {
      prompt:
        "Mateo picks Sideways, Low, and Curved on his plan board. Which card did he forget if he travels sideways in a low crouch along a straight tape line?",
      choices: [
        "He forgot the Direction card",
        "He forgot the Curved Pathway card",
        "He forgot the Low Level card",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each movement card into its correct planning category: Direction, Level, or Pathway.",
      pairs: [
        ["Forward or sideways", "Direction card"],
        ["Low near floor, medium, or high stretch", "Level card"],
        ["Straight, curved, or zigzag route", "Pathway card"],
        ["Backward with an adult spotter", "Direction card"],
      ],
    },
    check: {
      prompt:
        "Why do we lay out all three concept cards on the plan board before starting across the gym?",
      choices: [
        "Because cards must stay taped to our shoes while moving",
        "Because only one concept matters at a time",
        "So we can see and remember our exact direction, level, and pathway plan before we move",
      ],
      correct: 2,
    },
    reteach:
      "Build your plan one color at a time! Put a blue Direction card in slot one (like Forward). Put a green Level card in slot two (like Medium chest-level arms or Low tuck). Put an orange Pathway card in slot three (like Curved around two cones). Say or tap all three words aloud, trace the route with your finger on the board, and then travel your own custom plan!",
    transfer: {
      setting: "Designing a backyard obstacle path",
      prompt:
        "At home, Benji builds a chalk path for his younger cousin using cones and ribbons. He draws a wavy chalk line under a low ribbon arch going forward. Which three movement concepts did he combine?",
      choices: [
        "Forward direction, low level, and curved pathway",
        "Sideways direction, high level, and straight pathway",
        "Backward direction, tall jump, and zigzag corners",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "You have three decks—Direction, Level, and Pathway—and an empty three-slot plan board. What shows complete mastery of planning a combined sequence?",
      choices: [
        "Picking three Pathway cards and ignoring Direction and Level",
        "Arranging one card from each deck and traveling or modeling a route that clearly shows all three choices",
        "Moving across the floor first without planning any cards",
      ],
      correct: 1,
      rubric: {
        what: "Plans and performs or models a traveling sequence combining direction, level, and pathway cards",
        notYet: "Places fewer than three concept types on the board or travels without matching the selected cards.",
        partly: "Builds a three-card plan and shows two of the three movement concepts during travel or modeling.",
        yes: "Arranges direction, level, and pathway cards and performs or models a route clearly showing all three concepts.",
      },
    },
  },

  "aivo.physical-education.2.mirror-match-partner": {
    materials: "partner mirror mats, Leader and Mirror role lanyards, slow-tempo cue cards, and swap-roles signal cards",
    teach:
      "Moving like a mirror with a partner is a calm teamwork game where one partner leads slow, clear moves and the other partner copies the exact level and rhythm right across from them. You can mirror standing up or seated face-to-face—lifting arms high, dipping hands low, or drawing slow rainbow arcs in time together. When you finish two smooth moves, use your wave, sign, or swap card so both partners get a turn to lead!",
    guided: {
      prompt:
        "Maya wears the Leader lanyard and slowly raises both hands high like tall tree branches. How should her partner Leo respond as the Mirror?",
      choices: [
        "Drop his hands low toward his knees right away",
        "Turn his back so he cannot see Maya",
        "Raise both hands high at the exact same calm pace",
      ],
      correct: 2,
      hint: "A mirror matches both the height level and the calm timing of the leader.",
    },
    practice: {
      prompt:
        "During seated mirror play, Priya is the Leader and wants her partner to stay smoothly in time with her. What makes a great Leader move?",
      choices: [
        "Moving smoothly and steadily so her partner can watch and match each change",
        "Jerking her arms suddenly to try to trick her partner",
        "Moving behind her chair where her partner cannot see",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each partner mirror action to the role or transition it shows.",
      pairs: [
        ["Choosing two clear slow arm levels for a partner to copy", "Leader job"],
        ["Watching closely and matching the same height and timing", "Mirror job"],
        ["Holding up the swap-roles card after two moves", "Time to trade roles"],
        ["Giving a gentle tactile tap cue for a partner with low vision", "Inclusive partner cue"],
      ],
    },
    check: {
      prompt:
        "Carlos and Avery finish mirroring a two-move sequence (high sun stretch, then low sea wave). What friendly step comes next?",
      choices: [
        "Carlos keeps leading for the entire rest of class",
        "They show the swap-roles signal so Avery gets a turn as Leader",
        "They walk away without saying or signing anything",
      ],
      correct: 1,
    },
    reteach:
      "Pretend an invisible glass window stands right between you and your partner—seated or standing, knee-to-knee distance with safe space. Leader makes just two slow moves, like holding hands medium-wide like a tray and then reaching low toward the knees. Mirror watches (or follows a gentle agreed hand-guide cue) to match the same level and timing. Then trade lanyards so everyone shines as Leader and Mirror!",
    transfer: {
      setting: "Warming up with a dance buddy",
      prompt:
        "Before a classroom stretch break, Sofia pairs up with a buddy to lead two quiet shoulder rolls and a tall reach. How does Sofia's buddy mirror well?",
      choices: [
        "Doing jumping jacks while Sofia rolls her shoulders",
        "Waiting until Sofia finishes completely before starting",
        "Matching the slow shoulder rolls and tall reach at the same level and pace, then swapping roles",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "In a two-move partner mirror round, your partner holds a medium-level airplane pose and then smoothly lowers to a low tuck. Which response shows skilled mirroring?",
      choices: [
        "Matching the medium level, shifting smoothly to the low level in time, and signaling ready to swap roles",
        "Staying high overhead through both moves so you look taller",
        "Speeding ahead into a third move before your partner changes",
      ],
      correct: 0,
      rubric: {
        what: "Matches a partner's movement level and rhythm in a two-move mirror sequence and swaps roles",
        notYet: "Moves independently without watching partner cues or needs constant adult prompting to match levels.",
        partly: "Matches one movement level with a partner cue and needs a reminder to shift timing or swap roles.",
        yes: "Matches a partner's level and timing across a two-move accessible sequence and clearly signals to swap roles.",
      },
    },
  },

  "aivo.physical-education.2.build-balanced-plate": {
    materials: "divided pretend plate mats, diverse cultural food cards (fruits, vegetables, grains, proteins, dairy/calcium), and group labels",
    teach:
      "Building a balanced pretend meal is like painting with lots of helpful food groups on one plate! We can combine colorful vegetables and fruits, energy-giving grains like rice, roti, oats, or tortillas, muscle-building proteins like beans, lentils, fish, chicken, or tofu, and calcium options like milk, yogurt, or fortified drinks. Every family has delicious traditions, and we never call anyone's personal food good or bad—we simply enjoy spotting variety across food groups.",
    guided: {
      prompt:
        "Look at Amir's pretend plate: brown rice, black beans, roasted zucchini, and sliced mango, with a cup of yogurt beside it. What makes Amir's pretend meal nicely balanced?",
      choices: [
        "It uses only one single color of food",
        "It includes foods from several groups: grains, protein, vegetables, fruit, and dairy",
        "It leaves three quarters of the plate completely empty",
      ],
      correct: 1,
      hint: "Count how many different food groups appear together on Amir's plate.",
    },
    practice: {
      prompt:
        "Elena builds a pretend lunch with whole-wheat pita bread (grain) and hummus (protein) plus cucumber sticks (vegetable). Which food group could she add to bring in a fourth group?",
      choices: [
        "A fresh fruit such as orange wedges or grapes",
        "Another stack of empty paper plates",
        "A fork made of green plastic",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each familiar meal card to the food group section on the pretend plate model.",
      pairs: [
        ["Steamed jasmine rice or corn tortillas", "Grains group"],
        ["Lentil stew, baked salmon, or tofu cubes", "Protein group"],
        ["Carrots, bok choy, or green peas", "Vegetables group"],
        ["Sliced strawberries, apple, or plantain", "Fruits group"],
      ],
    },
    check: {
      prompt:
        "Noah brings dumplings with veggies and tofu from home while Kai brings a turkey wrap with berries. What respectful idea should our class remember during meal-plate lessons?",
      choices: [
        "Only one style of sandwich counts as a real meal",
        "Students should rank whose lunchbox looks healthiest",
        "Meals from many different cultures can all bring together several helpful food groups",
      ],
      correct: 2,
    },
    reteach:
      "Lay your pretend plate mat in front of you and pick one favorite food card from each basket without judging any food. Put a grain card in the grain spot, a protein card in the protein spot, a vegetable card in the veggie spot, and a fruit card in the fruit spot. Point to or tap your AAC button for each group you placed—look how many helpful foods work together on one plate!",
    transfer: {
      setting: "Choosing lunch in the cafeteria",
      prompt:
        "In the school cafeteria line, Nadia picks pasta with tomato sauce (grain and vegetable) and grilled chickpeas (protein). She sees sliced pears and milk at the end of the counter. What does adding pears or milk do?",
      choices: [
        "Takes away the energy from the pasta",
        "Adds fruit or calcium variety so her tray includes more food groups",
        "Breaks the cafeteria tray rules",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "You have picture baskets for grains, proteins, vegetables, fruits, and dairy or calcium options. Which pretend dinner shows a multi-group meal without ranking anyone's personal foods?",
      choices: [
        "Putting four cards from the exact same group and leaving the other baskets untouched",
        "Sorting cards into 'bad lunches' and 'winner lunches'",
        "Placing tortilla, black beans, sweet peppers, and pineapple on the plate and pointing to each food group used",
      ],
      correct: 2,
      rubric: {
        what: "Builds a pretend meal from several food groups and identifies the groups respectfully",
        notYet: "Places cards from only one food group or needs direct hand-over-hand guidance to match group names.",
        partly: "Builds a plate with two food groups or names the groups used after a visual chart reminder.",
        yes: "Constructs a pretend meal using several food groups and identifies each group by pointing, matching, or AAC without ranking foods.",
      },
    },
  },

  "aivo.physical-education.2.show-hunger-fullness": {
    materials: "a simple 5-step hunger-fullness picture scale (empty to stuffed) plus a Not Sure card and fictional story cards",
    teach:
      "Inside our bodies, our stomachs send gentle messages about hunger and fullness. A simple picture scale helps us notice where a body might feel: very hungry with a grumbly tummy, a little hungry, comfortably satisfied, or overly full and tight. On a private check-in, your own body feeling is always honest—and choosing Not Sure is always welcome if your stomach cues feel quiet or tricky to tell.",
    guided: {
      prompt:
        "Story card: Before lunch, Benji's stomach rumbles softly and he feels ready to eat soon, though he is not dizzy. Which cue on the hunger scale matches Benji's story?",
      choices: [
        "Getting hungry and ready for a meal",
        "Overly stuffed and uncomfortable",
        "Completely full right after a big dinner",
      ],
      correct: 0,
      hint: "A gentle stomach rumble before lunchtime signals hungry and ready to eat.",
    },
    practice: {
      prompt:
        "Story card: Halfway through snack time, Mia pauses, notices her stomach feels cozy and satisfied, and puts the lid on her leftover crackers for later. Which scale cue matches Mia?",
      choices: [
        "Starving with an empty grumbling stomach",
        "Comfortably full and satisfied",
        "Too thirsty to sit upright",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each fictional character's tummy clue to its meaning on the hunger-fullness scale.",
      pairs: [
        ["Stomach feels empty and growls before breakfast", "Very hungry"],
        ["Starting to think about lunch soon", "A little hungry"],
        ["Tummy feels cozy, steady, and done eating", "Comfortably full"],
        ["Tummy feels tight and heavy after eating past satisfied", "Too full"],
      ],
    },
    check: {
      prompt:
        "During a quiet self-check before afternoon snack, Sam listens to his stomach and genuinely cannot tell whether he feels hungry or full yet. What honest option can Sam point to?",
      choices: [
        "Guess a random number just to finish",
        "Copy the card his table partner pointed to",
        "Point to the Not Sure card and take a calm sip of water while checking in again later",
      ],
      correct: 2,
    },
    reteach:
      "Think of your tummy like a gentle fuel gauge on a cozy toy car—never a test with right or wrong personal feelings. Use our story puppets first: when Puppet Bear wakes up after sleeping all night, touch the Hungry cue; after Bear eats a cozy bowl of oats and feels just right, touch the Satisfied cue; if Bear's tummy feels unclear, touch the Not Sure card. Every clue simply gives helpful information!",
    transfer: {
      setting: "Eating at a birthday party",
      prompt:
        "Story card: At a friend's birthday picnic, Devon finishes his plate and notices his stomach already feels comfortably satisfied before seconds are offered. What does listening to his body cue help him decide?",
      choices: [
        "Say no thank you to seconds right now because his body feels comfortably full",
        "Keep eating quickly until his tummy hurts",
        "Tell his friends nobody else should eat seconds",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Story card: After a long morning walk, Priya's tummy feels noticeably empty and low on energy. Which scale selection and meaning accurately read Priya's clue?",
      choices: [
        "Select Comfortably Full because walking fills the stomach",
        "Select Hungry and explain that her body is signaling it is ready for food energy",
        "Select Too Full because her legs feel tired",
      ],
      correct: 1,
      rubric: {
        what: "Selects a hunger-fullness scale cue for a story or private self-check and states its meaning",
        notYet: "Points to cues without linking them to stomach sensations or confuses hungry and overly full cues.",
        partly: "Selects the matching scale picture for a fictional example but needs a prompt to explain what it means.",
        yes: "Accurately selects a scale cue (or Not Sure on private self-check) and indicates what that body cue means.",
      },
    },
  },

  "aivo.physical-education.2.friendly-game-ending": {
    materials: "friendly-ending choice cards (wave, air high-five, ASL thank-you sign, AAC good-game button) and two-outcome story cards",
    teach:
      "Every active game comes to an end—sometimes your team scores more points, sometimes the other team scores more, and sometimes it is a tie. A friendly ending routine shows respect to everyone who played, no matter what the score was! You can pick a contact-free wave, a gentle high-five if both people want one, a sign, or an AAC 'Good game!' message so everyone leaves feeling included.",
    guided: {
      prompt:
        "Elena's team finishes second in a beanbag relay. She feels a tiny pinch of disappointment, takes one deep breath, and wants to close the game respectfully. Which ending choice fits best?",
      choices: [
        "Kick a cone across the gym and walk away",
        "Tell the other team they cheated",
        "Give a friendly wave or tap 'Good game!' on her communication board",
      ],
      correct: 2,
      hint: "A respectful ending works the exact same way whether your team won or lost.",
    },
    practice: {
      prompt:
        "Marcus's team wins a friendly parachute bounce game. His opponent prefers no physical touch. Which friendly ending respects his opponent's space?",
      choices: [
        "Offering a warm smile, a wave, or an air high-five",
        "Grabbing his opponent's hand tightly for a loud slap anyway",
        "Cheering in his opponent's face about winning",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Sort each post-game action into Friendly Ending Routine or Unfriendly Habit.",
      pairs: [
        ["Waving and signing 'good game' after a close loss", "Friendly Ending Routine"],
        ["Tapping an AAC 'Thanks for playing!' button after a win", "Friendly Ending Routine"],
        ["Bragging loudly and laughing at the other team", "Unfriendly Habit"],
        ["Tossing the game ball away because the score was not in your favor", "Unfriendly Habit"],
      ],
    },
    check: {
      prompt:
        "When should we use our friendly game-ending wave, sign, or message?",
      choices: [
        "Only on days when our team finishes first",
        "Every time a game ends—whether we win, lose, or tie",
        "Only if the teacher hands out prizes afterward",
      ],
      correct: 1,
    },
    reteach:
      "Pick your favorite friendly closer right now from our picture strip: a cheerful wave, a two-finger peace sign, a gentle elbow bump (if both agree), or a recorded AAC 'Good game!' button. Practice using that exact same friendly ending twice—once after pretending your team won, and once after pretending the other team won. Both outcomes finish with kindness!",
    transfer: {
      setting: "Playing a board game indoors",
      prompt:
        "During rainy-day indoor recess, Leo loses a round of Connect Four to his classmate Maya. How does Leo bring his PE game-ending skill to the table?",
      choices: [
        "Dump all the game chips onto the floor",
        "Refuse to speak to Maya for the rest of the day",
        "Give Maya a friendly wave or say 'Fun round!' and help tidy the pieces",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Your class practices two sample endings: Round 1 you win, and Round 2 your partner wins. What shows consistent respectful sportsmanship across both rounds?",
      choices: [
        "Using a mutually comfortable wave, sign, or AAC good-game message after both Round 1 and Round 2",
        "Waving happily after Round 1 and stomping away after Round 2",
        "Bragging after Round 1 and hiding the beanbags after Round 2",
      ],
      correct: 0,
      rubric: {
        what: "Uses a respectful friendly ending gesture, sign, or AAC message after winning and losing",
        notYet: "Walks away, tosses gear, or uses unfriendly remarks when an outcome does not go their way.",
        partly: "Uses a friendly closing routine after winning, or needs a prompt to offer a friendly gesture after losing.",
        yes: "Consistently uses a mutually comfortable wave, sign, or AAC message to close a game respectfully after both outcomes.",
      },
    },
  },

  "aivo.physical-education.2.share-partner-task": {
    materials: "two-job partner role cards (Builder/Helper, Roller/Setter), shared foam blocks or cones, and a switch-roles timer-free cue card",
    teach:
      "Cooperative tasks work best when two partners share both the jobs and the equipment so everyone has an important part to play. Using picture role cards or AAC, you and your partner can divide a task cleanly—for example, one partner rolls the foam ball while the other sets up the cones, and then you trade roles halfway through. Sharing roles and gear lets both partners contribute and feel proud of finishing together!",
    guided: {
      prompt:
        "Hannah and Devon are assigned to build a six-cone bridge across the gym together using one shared basket of cones. How should they start using their role cards?",
      choices: [
        "Hannah carries every cone while Devon sits on the bleachers",
        "Pick one role card each—like Carrier and Placer—and plan when to switch jobs",
        "Pull on the same cone at the same time until it bends",
      ],
      correct: 1,
      hint: "Role cards make teamwork clear so both partners know their job and take turns.",
    },
    practice: {
      prompt:
        "Sam and Chloe are sharing one scooter board and one bucket of beanbags to move six bags across a mat. Sam just finished his turn as Mover. What keeps the partner task fair?",
      choices: [
        "Handing the Mover card and beanbag basket to Chloe so she takes her turn while Sam becomes Loader",
        "Keeping the Mover card until all six beanbags are finished",
        "Rolling the beanbags away so nobody can load them",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each partner action to whether it shows Sharing Roles and Gear or Working Solo.",
      pairs: [
        ["Trading Roller and Pin-Setter cards after three turns", "Sharing Roles and Gear"],
        ["Passing the shared hoop gently to your partner's hands", "Sharing Roles and Gear"],
        ["Grabbing all four rings and doing both jobs alone", "Working Solo"],
        ["Ignoring your assigned partner to move to a different team", "Working Solo"],
      ],
    },
    check: {
      prompt:
        "What if your assigned partner uses a wheelchair or an AAC device during a cooperative cone-building task?",
      choices: [
        "Ask the teacher to do the whole job without your partner",
        "Do all the moving yourself so your partner only watches",
        "Use picture role cards or AAC together so both partners choose accessible jobs and share the gear",
      ],
      correct: 2,
    },
    reteach:
      "Think of a two-partner task like making a peanut-butter-free sunbutter sandwich: one job holds the plate steady while the other spreads, and then you switch! Lay two role cards on the mat—Job A and Job B—point to who starts with Job A and who starts with Job B, keep the shared equipment between you, and flip the cards halfway so both teammates do every part.",
    transfer: {
      setting: "Setting up art supplies",
      prompt:
        "During art cleanup, Jordan and Priya are partners responsible for washing brushes and wiping their shared table. How do they apply their partner-task skill?",
      choices: [
        "Both grab the one sponge and argue over who wipes",
        "Divide the two jobs—one rinses brushes while one wipes—share the towel, and check together when done",
        "Jordan leaves early while Priya cleans everything alone",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "You and an assigned partner need to move eight soft rings onto two cones using one shared wand and two role cards. Which plan shows full cooperative teamwork?",
      choices: [
        "Take all eight rings yourself to finish quickly without consulting your partner",
        "Wait quietly without choosing a role card or sharing the wand",
        "Divide two accessible jobs with role cards or AAC, share the wand smoothly, and switch so both partners contribute",
      ],
      correct: 2,
      rubric: {
        what: "Divides roles, shares equipment, and completes a cooperative task with an assigned partner",
        notYet: "Completes the task alone or pulls gear away without sharing roles with the assigned partner.",
        partly: "Shares equipment with an adult reminder or completes one role without trading jobs fairly.",
        yes: "Uses role cards or AAC to divide two jobs, shares equipment respectfully, and finishes with both partners contributing.",
      },
    },
  },

  "aivo.physical-education.2.check-report-hazards": {
    materials: "hazard-spotter picture cards (wet floor, cracked cone, loose cord, stray ball), a help-signal card, and a staged gym corner",
    teach:
      "Before any game starts, smart movers become safety detectives and scan the space and equipment for hazards. Hazards are things that could cause a slip, trip, or pinch—like a spilled water puddle, a cracked plastic bat, a loose shoelace or jump rope tangled in a lane, or a wobbly bench. We never try to fix broken gear or wipe mystery spills by ourselves; instead, we pause play and show an adult our hazard card, hand signal, or AAC alert right away.",
    guided: {
      prompt:
        "Before starting relay stations, Mia spots a shiny puddle of spilled water right beside the drinking fountain near Lane 1. What should Mia do first?",
      choices: [
        "Pause before entering Lane 1 and alert the teacher with her voice, gesture, or AAC help card",
        "Jump right through the puddle to dry it with her sneakers",
        "Start playing in Lane 1 and hope nobody slips",
      ],
      correct: 0,
      hint: "Wet floors cause slips—keep everyone out of the spot and alert an adult immediately.",
    },
    practice: {
      prompt:
        "While checking the hoop basket, Lucas notices one plastic hula hoop is snapped open with a sharp jagged edge. Which safety step is best?",
      choices: [
        "Tape it loosely with paper and hand it to a friend",
        "Set it aside safely without using it and show the teacher the broken-gear signal",
        "Spin it around his wrist anyway because it still bends",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each gym-check finding into Report to Adult Before Play or Safe to Play.",
      pairs: [
        ["Spilled water puddle on the smooth gym floor", "Report to Adult Before Play"],
        ["Cracked scooter wheel with a sharp piece sticking out", "Report to Adult Before Play"],
        ["Foam balls neatly resting inside an open ball bin", "Safe to Play"],
        ["A loose electrical cord lying across a movement lane", "Report to Adult Before Play"],
      ],
    },
    check: {
      prompt:
        "Why do we report a cracked cone or wet patch to an adult BEFORE starting play instead of waiting until recess is over?",
      choices: [
        "So we get out of playing gym games",
        "Because hazards disappear on their own once games start",
        "So the adult can clear or replace the hazard before anyone trips, slips, or gets hurt",
      ],
      correct: 2,
    },
    reteach:
      "Use our three-spot safety scan before every game: Floor, Gear, Space! First, scan the Floor for water spills, stray pencils, or loose cords. Second, check the Gear for sharp cracks, splinters, or torn straps. Third, check the Space so paths are clear. If anything looks unsafe, freeze play and use your agreed hand raise, picture alert card, or AAC 'Safety help please' message to bring an adult over.",
    transfer: {
      setting: "Arriving at a neighborhood playground",
      prompt:
        "At the park with her grandpa, Sofia notices a broken wooden slat on the bridge near the slide. What shows her hazard-reporting habit outside school?",
      choices: [
        "Staying off the broken bridge and immediately pointing it out to her grandpa",
        "Walking across the broken board to test if it holds weight",
        "Covering the broken slat with leaves so nobody notices",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "In a staged safety check of the gym corner, you see a loose jump rope tangled across the walking ramp and a cracked plastic paddle. Which action shows complete hazard reporting?",
      choices: [
        "Stepping over the jump rope and playing with the cracked paddle carefully",
        "Stopping before play, pointing clearly to a hazard, and using your agreed signal or AAC message to request adult help",
        "Hiding the cracked paddle behind a mat without telling the teacher",
      ],
      correct: 1,
      rubric: {
        what: "Identifies a space or equipment hazard before play and alerts an adult using an agreed signal",
        notYet: "Begins playing near a visible hazard or needs direct adult pointing to notice broken gear or spills.",
        partly: "Points out a hazard when asked but forgets to pause play or request adult help.",
        yes: "Spots a staged floor or gear hazard before play and uses an agreed signal or AAC message to request adult help.",
      },
    },
  },

  "aivo.physical-education.2.show-water-rules": {
    materials: "pool and boating picture scenes, water-safety rule cards (adult watcher, feet-first or ramp entry, fitted life jacket)",
    teach:
      "Water play at a pool, lake, or boat can be wonderful when we follow three big safety rules every single time. Rule one: only go near water when an active adult watcher or lifeguard has eyes on you—never swim alone. Rule two: enter shallow or beginner water safely feet-first (using stairs, a pool ramp, lift, or gentle seated slide-in where allowed)—never dive headfirst into shallow water. Rule three: always wear a properly fitted Coast Guard–approved life jacket whenever riding in a boat or kayak.",
    guided: {
      prompt:
        "Look at two poolside pictures: in Picture A, an adult sits reading a text with their back turned; in Picture B, an adult faces the pool watching the swimmers actively. Which picture shows safe adult supervision?",
      choices: [
        "Picture A because an adult is nearby in the yard",
        "Neither picture because kids can watch each other",
        "Picture B where the adult actively watches the water",
      ],
      correct: 2,
      hint: "Active supervision means an adult's eyes stay focused on the water—not on a phone or turned away.",
    },
    practice: {
      prompt:
        "At a shallow neighborhood pool with stairs and a sloped accessible ramp, how should Zoe enter the water safely?",
      choices: [
        "Enter feet-first using the stairs, ramp, lift, or a gentle seated slide-in",
        "Run along the wet deck and dive headfirst into the shallow end",
        "Jump backward with her eyes closed",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each water scene to the safety rule card that protects everyone.",
      pairs: [
        ["Getting ready to step into a rowboat or kayak", "Wear a fitted life jacket"],
        ["Entering the shallow end of a swimming pool", "Feet-first, stairs, or ramp entry"],
        ["Before dipping a toe near any pool or pond", "Active adult watcher eyes on you"],
        ["Walking on wet tiles around the pool edge", "Calm walking feet—no running"],
      ],
    },
    check: {
      prompt:
        "Before boarding a pontoon boat at the lake, Eli's cousin hands him a huge adult-sized life jacket that slips right over Eli's chin. What should Eli do?",
      choices: [
        "Wear the huge jacket anyway because any size works",
        "Ask an adult for a snug, properly fitted child life jacket buckled securely",
        "Skip wearing a life jacket since he can float in a pool",
      ],
      correct: 1,
    },
    reteach:
      "Remember our three water-safety helpers with three fingers: Watch, Feet-First, Jacket! Finger one—Watch: point to the active adult or lifeguard watching the water before going in. Finger two—Feet-First: point to stairs, a pool ramp, or a calm feet-first entry where allowed so heads stay safe. Finger three—Jacket: point to a snug, buckled life jacket for every boat ride, even for strong swimmers.",
    transfer: {
      setting: "Visiting a cousin's backyard pool",
      prompt:
        "When Benji arrives at his cousin's house, the sparkling backyard pool gate is open, and all the grown-ups are still inside unpacking groceries. What is Benji's safe water choice?",
      choices: [
        "Sit on the pool steps alone while waiting for the grown-ups",
        "Toss toys into the deep end and reach over to grab them",
        "Stay back safely away from the water until an active adult watcher comes outside",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Given pool and boating picture cards, which set of three safety choices matches all three water rules?",
      choices: [
        "Point to the active adult watcher, choose feet-first or ramp entry at the pool, and pick a properly fitted life jacket on the boat",
        "Point to a friend watching, pick a headfirst dive, and sit on top of a loose life jacket",
        "Choose a floatie toy for the boat and skip checking for an adult watcher",
      ],
      correct: 0,
      rubric: {
        what: "Matches active adult supervision, feet-first or accessible entry, and fitted life jacket rules to water scenes",
        notYet: "Selects unsafe diving or unsupervised water scenes even with picture card cues.",
        partly: "Identifies one or two water-safety rules and needs a prompt to match the third scene.",
        yes: "Points to active adult supervision, identifies feet-first or accessible ramp entry where allowed, and selects a fitted life jacket for boating.",
      },
    },
  },
};
