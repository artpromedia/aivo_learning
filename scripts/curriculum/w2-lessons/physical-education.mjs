/**
 * K12-9 Wave 2 bespoke lesson source — Physical Education & Health (Grades 3–5).
 *
 * Covers 46 SHAPE-aligned PE & Health skills (16 Grade 3, 15 Grade 4, 15 Grade 5)
 * for tutor Vigor: pulse and effort self-monitoring, inclusive manipulative and
 * game-tactics concepts, offensive/defensive spacing, warm-up and safe stretching,
 * food-label literacy and practical nutrition planning, mental-emotional tools,
 * fair play and accessibility adaptations, and injury/heat/course safety.
 *
 * Inclusive principles upheld across every lesson:
 *   - Honors seated, wheelchair, walker, adapted-implement, ramp, and partner options.
 *   - Never timed, stopwatch-scored, or speed-ranked; all pacing is self-selected.
 *   - Never grades personal feelings, private baselines, or food preferences as wrong.
 *   - Supports speech, gesture, sign, pointing, visual cards, switch scan, and AAC.
 */
export const lessons = {
  // =========================================================================
  // GRADE 3 (16 skills)
  // =========================================================================

  "aivo.physical-education.3.compare-pulse-numbers": {
    materials: "a pulse-log table card, finger-pulse or wearable monitor readings, a number line to 160, and sticky markers",
    teach:
      "Your heart beats steadily while you rest and speeds up to send extra oxygen to working muscles when you move—whether you brisk-walk, push wheelchair rims, or do seated arm cycles. To compare two pulse readings fairly, collect both readings the same way (such as the same wrist monitor in beats per minute) once before activity and once right after. Place the two numbers side by side on a number line, order them from lower to higher, and subtract to find the change without judging anyone's fitness.",
    guided: {
      prompt:
        "Before five minutes of seated ribbon circuits, Devon's wrist monitor reads 76 beats per minute. Right afterward, the same monitor reads 104 beats per minute. How much did Devon's pulse increase?",
      choices: [
        "28 beats per minute higher",
        "180 beats per minute higher",
        "28 beats per minute lower",
      ],
      correct: 0,
      hint: "Find the gap from 76 up to 104: add 4 to reach 80, then add 24 more.",
    },
    practice: {
      prompt:
        "Maya recorded her pulse with the same finger sensor before and after a gym relay walk: 82 bpm resting and 115 bpm active. Which comparison statement accurately describes her two readings?",
      choices: [
        "Her active reading was 23 bpm lower than her resting reading",
        "Her pulse rose by 33 beats per minute after moving",
        "Her two numbers stayed identical at 98 beats per minute",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each pair of before-and-after monitor readings to the exact change in beats per minute.",
      pairs: [
        ["Before: 74 bpm -> After: 96 bpm", "Rose by 22 bpm"],
        ["Before: 80 bpm -> After: 112 bpm", "Rose by 32 bpm"],
        ["Before: 85 bpm -> After: 100 bpm", "Rose by 15 bpm"],
        ["Before: 78 bpm -> After: 110 bpm", "Rose by 32 bpm"],
      ],
    },
    check: {
      prompt:
        "Liam checked his resting pulse using a classroom monitor (78 bpm), then guessed his active pulse without wearing the monitor. Why is it better to use the same method for both readings?",
      choices: [
        "Monitors only work if everyone in class gets the exact same score",
        "Guessing always gives a higher score to win a fitness badge",
        "Measuring the same way both times makes the before-and-after difference reliable",
      ],
      correct: 2,
    },
    reteach:
      "Think of a pulse comparison like reading a thermometer before and after stepping into sunshine. First, check that both readings came from the same tool or routine, like two beats-per-minute numbers from a wearable clip. Next, mark the smaller number and larger number on a simple number line so you can see the jump visually. Remember that two healthy classmates can have different pulse numbers after the exact same game—we are only measuring personal change, never rating bodies.",
    transfer: {
      setting: "Park wheelchair loop",
      prompt:
        "At a Saturday park loop, Sofia logs 72 bpm on her watch before rolling the trail and 109 bpm when she finishes. Which note belongs in her personal activity journal?",
      choices: [
        "Pulse moved from 72 to 109 bpm, a rise of 37 beats per minute",
        "Pulse dropped from 109 to 72 bpm because rolling does not use the heart",
        "Pulse reached 181 bpm after adding both numbers together",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Coach Patel posts two anonymous activity logs: Log A shows 84 bpm before and 110 bpm after; Log B shows 70 bpm before and 96 bpm after. What is the accurate way to interpret both logs?",
      choices: [
        "Log B proves that person is healthier than the person with Log A",
        "Both logs show a 26-bpm increase after activity without rating either person's fitness",
        "Log A changed by 36 bpm while Log B did not change at all",
      ],
      correct: 1,
      rubric: {
        what: "Orders before-and-after pulse readings collected the same way and finds their difference without rating fitness",
        notYet: "Adds the two readings together or labels a number as good or bad fitness instead of comparing the change.",
        partly: "Identifies which reading is higher with one cue, yet miscalculates the numerical gap between readings.",
        yes: "Orders same-method resting and active pulse values, computes the exact difference, and describes the change neutrally.",
      },
    },
  },

  "aivo.physical-education.3.dribble-while-traveling": {
    materials: "a soft playground or basketball, lane tape or low cones, a wheelchair lap-tap ball or gutter ramp, and cue cards",
    teach:
      "Dribbling while traveling means moving your body and the ball down a clear lane together at a steady, self-selected pace so the ball stays within arm's or foot's reach on every touch. Whether you tap with finger pads near waist height, nudge with the inside of your foot, or alternate wheel pushes with controlled lap bounces, soft touches keep the ball from rolling out of control. Looking slightly ahead of the ball—instead of staring straight down at your shoes—helps you stay safely inside your lane.",
    guided: {
      prompt:
        "Nadia is walking down a taped gym lane while dribbling a basketball with her right hand, and the ball keeps bouncing far ahead past the end cone. Which adjustment will keep it within playing reach?",
      choices: [
        "Slap the ball downward with a flat palm as hard as possible",
        "Kick the ball across the lane and chase after it",
        "Push downward gently with finger pads angled slightly forward at waist height",
      ],
      correct: 2,
      hint: "Soft, waist-high touches angled slightly ahead match a comfortable walking pace.",
    },
    practice: {
      prompt:
        "Mateo practices foot dribbling along a 15-foot cone lane using a foam soccer ball. Which contact keeps the ball close enough to control at every step?",
      choices: [
        "Small, soft taps with the inside of his foot that travel just one step ahead",
        "Long toe punts that send the ball bouncing into the next lane",
        "Stopping the ball with both hands after every single step",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each traveling-dribble habit to its likely result in a practice lane.",
      pairs: [
        ["Soft finger-pad pushes near waist height", "Ball stays within easy reach"],
        ["Hard flat-palm slaps angled far forward", "Ball escapes ahead of your lane"],
        ["Two wheelchair pushes followed by one controlled bounce", "Ball stays within easy reach"],
        ["Eyes scanning slightly ahead of the ball", "Clear view of cones and classmates"],
      ],
    },
    check: {
      prompt:
        "Tessa uses a manual wheelchair and is practicing a traveling dribble down the wide lane. Which adapted rhythm lets her move safely and keep the ball controlled?",
      choices: [
        "Drop the ball behind her wheels and never pick it up again",
        "Place the ball on her lap for two wheel pushes, then bounce once beside her frame",
        "Toss the ball toward the ceiling while spinning in circles",
      ],
      correct: 1,
    },
    reteach:
      "Picture an invisible leash about two feet long connecting you to the ball. If a push sends the ball past the end of that leash, the touch was a little too firm—try softening your fingertips or using the flat inside of your shoe. Start by taking three slow steps or two smooth wheel pushes, making one gentle touch, and checking that you can still reach the ball without lunging. Once your reach feels steady, connect several touches down the lane at your own comfortable rhythm.",
    transfer: {
      setting: "After-school courtyard lane",
      prompt:
        "In the neighborhood courtyard, Owen dribbles a lightweight ball along a chalk path with younger kids nearby. What shows strong traveling control in a shared space?",
      choices: [
        "Dribbling high above his head so nobody can see where it lands",
        "Bouncing the ball into the flowerbed to clear the sidewalk",
        "Keeping gentle waist-level touches close to his side while glancing ahead for people",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "During a lane check, Coach Rivera watches four students travel 20 feet with a ball. Which student demonstrates controlled dribbling while traveling?",
      choices: [
        "A student moving at a self-chosen pace with soft touches that keep the ball inside playing reach",
        "A student lunging across two lanes because each bounce travels eight feet away",
        "A student staring straight down at the floor and bumping into the side cones",
      ],
      correct: 0,
      rubric: {
        what: "Travels along a clear lane while keeping hand, foot, or adapted ball touches within playing reach",
        notYet: "Pushes the ball several steps beyond reach or loses lane awareness without adjusting touch force.",
        partly: "Maintains close touches for a few steps or wheel pushes, then needs a cue to soften force or glance ahead.",
        yes: "Moves smoothly through the lane at a self-selected pace using hand, foot, or adapted contacts that keep the ball in reach.",
      },
    },
  },

  "aivo.physical-education.3.encourage-teammate": {
    materials: "specific-praise sentence stems, thumbs-up/sign/AAC encouragement cards, and a small-group scrimmage chart",
    teach:
      "Specific encouragement tells a teammate the exact action you noticed them try—like moving to an open spot, keeping their eyes up, or testing a brand-new position—rather than using a vague word or teasing when a play misses. You can deliver encouragement in whatever way fits your communication style: spoken words, a thumbs-up plus an AAC button, a signed phrase, or a fist bump with a quick note. Naming an observable effort helps teammates see what worked and feel welcome to keep trying.",
    guided: {
      prompt:
        "In a beanbag-passing game, Kai tries playing goalie for the first time and blocks one toss before another slips past. Which message gives Kai specific, supportive encouragement?",
      choices: [
        "You let that second beanbag go right by you",
        "I noticed you stayed ready in the goal box and tracked that first toss",
        "Good stuff, whatever happened over there",
      ],
      correct: 1,
      hint: "Choose the sentence that names a real action Kai tried during the play.",
    },
    practice: {
      prompt:
        "Priya uses an AAC tablet during scooter-board hockey. After her partner passes safely around a cone, which AAC sequence gives specific encouragement?",
      choices: [
        "Tapping 'My turn' followed by 'Faster'",
        "Tapping 'Oops' followed by 'Move away'",
        "Tapping 'Nice pass' followed by 'Around the cone'",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Sort each teammate comment into Specific Encouragement or Unhelpful Feedback.",
      pairs: [
        ["You spaced out wide so I had a clean lane to throw!", "Specific Encouragement"],
        ["Why didn't you catch that easy ball?", "Unhelpful Feedback"],
        ["Awesome job stepping into the catcher spot on your first try.", "Specific Encouragement"],
        ["You are slowing our whole group down.", "Unhelpful Feedback"],
      ],
    },
    check: {
      prompt:
        "Why does naming an exact action—such as 'You called my name before passing'—help a teammate more than only saying 'Nice'?",
      choices: [
        "It tells the teammate which exact habit worked so they know what to repeat",
        "It forces the referee to add extra bonus points to the scoreboard",
        "It lets one teammate act as the boss of everyone else",
      ],
      correct: 0,
    },
    reteach:
      "Use a simple two-part recipe for great teammate encouragement: 'I saw you...' plus the exact move they tried. For example, 'I saw you check the boundary before tossing' or signing 'good' and pointing to the open lane they moved into. Even when a shot bounces off the rim or a pass goes slightly wide, you can still spot one real effort—like calling for the ball or keeping balanced—and celebrate that effort respectfully.",
    transfer: {
      setting: "Community recreation gym",
      prompt:
        "At a Saturday rec practice, a new player nervously attempts an underhand serve and gets the ball halfway to the net. Which response supports them best?",
      choices: [
        "Laughing and telling them to stand in the back row",
        "Giving a thumbs-up and saying their smooth step and swing looked steady",
        "Grabbing the ball out of their hands without speaking",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "After a four-square rally, Eli wants to recognize his teammate Jordan, who used a seated bounce pass to keep play going. Which action meets the goal for specific encouragement?",
      choices: [
        "Telling Jordan to let someone else handle the ball next round",
        "Walking off the court silently without acknowledging the rally",
        "Giving an agreed fist bump and saying Jordan's angled bounce kept the rally alive",
      ],
      correct: 2,
      rubric: {
        what: "Gives specific spoken, signed, gestured, or AAC encouragement linked to an observable teammate action",
        notYet: "Uses critical remarks or offers no observable acknowledgment of a teammate's effort after play.",
        partly: "Offers general praise such as 'good job' and adds a specific action detail when given a stem.",
        yes: "Independently uses speech, sign, gesture, or AAC to highlight a concrete action a teammate tried during play.",
      },
    },
  },

  "aivo.physical-education.3.fill-rotating-role": {
    materials: "lanyard role cards (leader, equipment helper, scorekeeper, boundary spotter), a rotation wheel, and a handoff checklist",
    teach:
      "In upper-elementary group games, rotating roles lets every classmate share leadership and support jobs instead of one person holding the clipboard all week. Common roles include activity leader (reads the drill cue), equipment helper (sets up and gathers cones or balls), and scorekeeper (tracks points or turns accurately). When the rotation signal sounds, you finish your current duty, pass the role card or tap the checklist for the next person, and step smoothly into your new card's tasks.",
    guided: {
      prompt:
        "Hannah's lanyard card switches from Equipment Helper to Scorekeeper for Round 2 of target toss. What should Hannah do first at the handoff?",
      choices: [
        "Pass the equipment card to the next helper, pick up the tally board, and track Round 2 accurately",
        "Keep holding both cards so nobody else can touch the cones or tally board",
        "Leave the tally board on the bleachers and sit out until Round 3",
      ],
      correct: 0,
      hint: "Finish the handoff for your old card, then take on the exact duty listed on your new card.",
    },
    practice: {
      prompt:
        "Omar is assigned the Activity Leader card for a small-group warm-up station. Which task matches the Activity Leader card?",
      choices: [
        "Hiding extra cones behind the gym curtain",
        "Changing all station rules secretly without telling his teammates",
        "Showing the station card and signaling the group when each move begins",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each small-group task to the rotating role card that owns it.",
      pairs: [
        ["Place four boundary cones and return balls to the bin", "Equipment helper"],
        ["Update the flip-cards after each fair turn", "Scorekeeper"],
        ["Read the station cue card and check that everyone is ready", "Activity leader"],
        ["Check that adapted paddles are placed on the shelf after play", "Equipment helper"],
      ],
    },
    check: {
      prompt:
        "Why should a student signal or check off the handoff box when rotating from Scorekeeper to Equipment Helper?",
      choices: [
        "So the group can skip putting equipment away at the end",
        "So the next classmate knows the current score and no duty gets dropped between rounds",
        "So the same student keeps their favorite role for the entire month",
      ],
      correct: 1,
    },
    reteach:
      "Think of rotating roles like a relay baton with job instructions printed right on it. Look at the picture and two bullet points on your card before the round starts: What do I hold or do during play? When the whistle or light chime signals a switch, tell or show the next teammate where things stand—like pointing to the current tally—hand off the lanyard, and check your brand-new card right away.",
    transfer: {
      setting: "Field-day station crew",
      prompt:
        "During school field day, Marcus moves from running the ring-toss tally sheet to resetting fallen rings after each thrower. How does Marcus show smooth role rotation?",
      choices: [
        "Hands the clipboard to the next student, points to the latest total, and steps safely to reset rings between turns",
        "Carries the clipboard into the throwing lane and forgets to pick up the rings",
        "Tells the new scorekeeper to erase all earlier marks and start over",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A group of three uses wheelchair-accessible role cards for a bowling station: Pin Setter, Ball Returner, and Tally Keeper. Which sequence shows a student fulfilling two rotating roles properly?",
      choices: [
        "Doing only Pin Setter for all three rounds because they like it best",
        "Refusing to rotate until the teacher reassigns the whole group",
        "Completing Tally Keeper duties, signing off the score for the next teammate, and then carrying out Ball Returner duties",
      ],
      correct: 2,
      rubric: {
        what: "Carries out duties for two rotating group roles and signals a clear handoff to the next participant",
        notYet: "Stays in a single preferred role or leaves assigned card duties undone without handing off.",
        partly: "Performs one role accurately and switches to a second role when prompted by an adult or peer.",
        yes: "Completes two distinct rotating role duties in order and communicates or records each handoff cleanly.",
      },
    },
  },

  "aivo.physical-education.3.find-serving-size": {
    materials: "sample Nutrition Facts label cards (pretzels, oatmeal, crackers, yogurt), highlight tape, and two-column sorting sheets",
    stimulus:
      "NUTRITION FACTS QUICK KEY — Top lines of a food label: (1) 'Servings per container' tells how many servings fit inside the whole package. (2) 'Serving size' tells the measured amount (cups, grams, or pieces) that the nutrient numbers below describe.",
    teach:
      "Every Nutrition Facts panel starts with two top facts that do completely different jobs. 'Serving size' tells the measured amount—such as 1 cup (30 g) or 14 crackers—that all the nutrient numbers underneath are calculated for. 'Servings per container' tells how many of those servings sit inside the entire box, bag, or bottle. Separating the size of one serving from the total count in the package helps you know what you are reading before you look at any other line.",
    guided: {
      prompt:
        "An oat-cereal box reads: 'About 12 servings per container' and 'Serving size: 1 cup (39 g)'. Which number tells how much cereal counts as one single serving?",
      choices: [
        "12 containers",
        "1 cup (39 g)",
        "51 cups",
      ],
      correct: 1,
      hint: "Look right next to the bold words 'Serving size' for the measured amount of food.",
    },
    practice: {
      prompt:
        "A bag of whole-grain pretzels states: 'Servings per container: 8' and 'Serving size: 18 twists (28 g)'. If you want to know how many servings are inside the whole bag, which value should you read?",
      choices: [
        "8 servings",
        "18 twists",
        "28 grams",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each phrase printed near the top of a snack label to whether it names a Serving Size or Servings Per Container.",
      pairs: [
        ["3/4 cup (40 g)", "Serving size (measured amount)"],
        ["About 10 per box", "Servings per container (total count)"],
        ["2 tablespoons (32 g)", "Serving size (measured amount)"],
        ["4 per bottle", "Servings per container (total count)"],
      ],
    },
    check: {
      prompt:
        "A bottled smoothie says 'Servings per container: 2' and 'Serving size: 1 cup (240 mL)'. Zoe drinks the entire bottle. How many servings did she drink?",
      choices: [
        "Half of a serving because it came in one bottle",
        "240 servings because of the milliliters line",
        "2 servings because the whole bottle holds two 1-cup servings",
      ],
      correct: 2,
    },
    reteach:
      "Think of a box of granola bars like a carton of eggs. 'Serving size' answers 'How much is ONE portion?'—like 1 bar (35 g) or 1/2 cup of trail mix. 'Servings per container' answers 'How many portions are packed inside this whole box?'—like 6 bars in the box. Use a yellow highlighter for the measured amount (cups, pieces, grams) and a blue highlighter for the container count so the two lines never blur together.",
    transfer: {
      setting: "Grocery aisle check",
      prompt:
        "At the market, Leo checks a tub of hummus labeled 'About 10 servings per container' and 'Serving size: 2 Tbsp (28 g)'. Which sentence explains this label accurately?",
      choices: [
        "There are 2 servings in the whole tub, and each weighs 10 grams",
        "One serving is 2 tablespoons, and the tub holds about 10 of those servings",
        "Each tablespoon contains 28 separate tubs of hummus",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A box of graham crackers reads: 'Servings per container: 9' and 'Serving size: 2 full sheets (31 g)'. Which breakdown distinguishes both top lines accurately?",
      choices: [
        "Measured serving amount: 2 full sheets (31 g); total servings in the box: 9",
        "Measured serving amount: 9 full sheets; total servings in the box: 31",
        "Measured serving amount: 9 boxes; total servings in the box: 2 sheets",
      ],
      correct: 0,
      rubric: {
        what: "Identifies both serving size and servings per container on a food label and distinguishes amount from count",
        notYet: "Confuses total container count with measured serving amount or points to an unrelated nutrient line.",
        partly: "Finds either the serving size or the container count independently and locates the second line with one cue.",
        yes: "Accurately marks serving size and servings per container and explains the difference between portion size and package count.",
      },
    },
  },

  "aivo.physical-education.3.overhand-throw-target": {
    materials: "foam balls or yarn balls, large wall target squares, floor poly-spots, seated swivel-mat option, and form-cue cards",
    teach:
      "An accurate overhand throw starts before the ball ever leaves your hand. Turn your non-throwing side toward the large wall target so your shoulders line up like an arrow pointing where the ball will travel. As you bring the ball back near ear height, step forward with your opposite foot (or rotate your upper trunk from a seated or wheelchair base) and let your throwing arm follow through smoothly across your body toward your opposite hip.",
    guided: {
      prompt:
        "Before throwing a foam ball overhand with his right hand at a wide wall square, which side of his body should Carlos face toward the target?",
      choices: [
        "His back facing directly toward the target",
        "Both toes squared flat with no shoulder turn",
        "His left (non-throwing) side turned toward the target",
      ],
      correct: 2,
      hint: "Turn the shoulder that is NOT holding the ball toward the wall target.",
    },
    practice: {
      prompt:
        "After releasing a soft yarn ball overhand, where should Maya's throwing hand travel to complete a controlled follow-through?",
      choices: [
        "Freeze straight up over her head the instant she lets go",
        "Finish smoothly across her body toward her opposite hip",
        "Pull straight backward behind her shoulder",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each overhand-throw cue to the phase of the throw where it happens.",
      pairs: [
        ["Turn non-throwing side toward the target", "Setup"],
        ["Step with opposite foot or rotate trunk forward", "Weight shift"],
        ["Bring arm across toward the opposite hip after release", "Follow-through"],
        ["Check that the throwing lane is completely clear", "Setup"],
      ],
    },
    check: {
      prompt:
        "Sasha plays from a seated wheelchair position and wants to send a foam ball overhand toward the wall banner. How can she use the same mechanics safely?",
      choices: [
        "Angle her non-throwing side toward the wall, rotate her shoulders as she throws, and follow through across her lap",
        "Face away from the wall and toss backward over both shoulders",
        "Lock her shoulders stiffly so only her wrist moves",
      ],
      correct: 0,
    },
    reteach:
      "Break the overhand throw into three calm checkpoints: Side, Rotate, Cross. First, check 'Side'—point your empty-hand shoulder toward the wall square like a signpost. Second, check 'Rotate'—step onto your front foot (or pivot your chest forward from your chair) as your throwing hand comes past your ear. Third, check 'Cross'—let your throwing hand sweep gently across toward your opposite pocket so the ball flies straight toward the target instead of drifting sky-high.",
    transfer: {
      setting: "Outfield wall-target station",
      prompt:
        "During a cooperative wall-target station, Devon's throws keep sailing far over the top of the square because he stops his arm halfway up. What cue helps bring the ball down onto the target?",
      choices: [
        "Close his eyes right before releasing the ball",
        "Jump straight up while pointing both shoulders at the wall",
        "Let his throwing arm follow all the way across toward his opposite hip",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Look at three throwing sequences toward a marked gym target. Which sequence combines safe setup, smooth release, and complete follow-through?",
      choices: [
        "Stand behind the line, face straight ahead, and drop the arm behind the back",
        "Check a clear lane from the marked spot, turn side-on, rotate into release, and finish across the body",
        "Run past the safety cone while throwing sideways with a stiff elbow",
      ],
      correct: 1,
      rubric: {
        what: "Uses side-to-target setup and across-body follow-through (or adapted trunk rotation) to send a soft object overhand",
        notYet: "Throws facing squarely without shoulder rotation or stops the arm abruptly before follow-through.",
        partly: "Demonstrates side-to-target alignment and completes follow-through when reminded with a visual cue.",
        yes: "From a safe marked position, lines up side-on, shifts or rotates smoothly, and finishes across the body toward the target.",
      },
    },
  },

  "aivo.physical-education.3.paddle-strike-up": {
    materials: "short foam or plastic paddles, strap-adapted grip paddles, balloons, beach balls, and boundary poly-spots",
    teach:
      "Keeping a balloon or lightweight ball going upward with a short paddle depends on two quiet controls: a flat, sky-facing paddle face and small, gentle upward taps. If you tilt the paddle sideways or swing too wide, the balloon darts away instead of floating back over your spot. Hold the paddle with a firm handshake grip—or use an adapted wrist strap—watch the center of the object, and tap softly at your own steady rhythm to link three hits in a row.",
    guided: {
      prompt:
        "Kenji taps a balloon with a short paddle, and it immediately shoots sideways into another student's space. Which paddle adjustment will send his next tap straight upward?",
      choices: [
        "Hold the flat paddle face level toward the ceiling and use a small upward tap",
        "Tilt the paddle edge vertically like a chopping blade",
        "Swing the paddle backward behind his ear as hard as he can",
      ],
      correct: 0,
      hint: "The object travels the direction the flat face of the paddle points.",
    },
    practice: {
      prompt:
        "While practicing seated paddle strikes, Ava gets one upward hit, then swings so forcefully on hit two that the lightweight foam ball hits the ceiling rafters. What helps her reach three consecutive upward taps?",
      choices: [
        "Switch to a heavy bowling ball instead",
        "Use compact, soft upward lifts that keep the ball about two feet above the paddle",
        "Close her eyes between tap one and tap two",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each paddle-striking adjustment to the problem it solves.",
      pairs: [
        ["Level the paddle face flat toward the sky", "Balloon flies sideways off the spot"],
        ["Shorten the swing to a gentle lift", "Ball pops too high out of reach"],
        ["Use a Velcro grip strap on the paddle handle", "Handle slips during upward taps"],
        ["Keep eyes tracking the underside of the balloon", "Paddle swings early and misses"],
      ],
    },
    check: {
      prompt:
        "Why is starting with a balloon or slow-moving beach ball useful when learning three consecutive upward paddle taps?",
      choices: [
        "Balloons only bounce if you hit them with maximum power",
        "Balloons are meant to be kicked instead of struck with a paddle",
        "A slower float gives you time to reset a flat paddle face under the object",
      ],
      correct: 2,
    },
    reteach:
      "Imagine balancing a pancake on a spatula—if the spatula tips sideways, the pancake slides off! Hold your short paddle flat in front of your waist like a tray facing the ceiling. Practice one soft 'up-and-catch' tap first, then try two light lifts in a row, and finally count 'one, two, three' at your own calm pace. Whether you stand on a poly-spot or stay seated, small lifts keep the object right in your personal bubble.",
    transfer: {
      setting: "Backyard patio practice",
      prompt:
        "On a breezy patio at home, Noah wants to practice three upward paddle taps with a lightweight ball. What keeps his rally under control?",
      choices: [
        "Hitting low, sideways drives toward the fence",
        "Swinging from behind his back on every tap",
        "Moving beneath the ball with a level paddle face and tapping softly upward",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which description shows a learner meeting the three-tap upward paddle goal safely and effectively?",
      choices: [
        "Tracks the lightweight object, keeps a playable sky-facing angle, and links three controlled upward taps at a self-chosen rhythm",
        "Smashes the balloon downward into the floor three times so it pops",
        "Chases the ball across three neighbors' spots while swinging wildly overhead",
      ],
      correct: 0,
      rubric: {
        what: "Links three consecutive upward taps on a lightweight object with a short or adapted paddle",
        notYet: "Tilts the paddle sharply or swings forcefully so the object travels out of reach after one touch.",
        partly: "Completes two upward taps with a level paddle face and links a third after a cue to soften the lift.",
        yes: "Uses a playable sky-facing paddle angle and self-selected rhythm to make three controlled upward contacts in a row.",
      },
    },
  },

  "aivo.physical-education.3.plan-water-timing": {
    materials: "practice-schedule timeline strips, water-drop cue stickers, extra-break signal cards, and refillable bottle icons",
    teach:
      "Your body uses water continuously during active play—through breathing and sweating—even before you feel very thirsty. A smart hydration plan marks three clear water checkpoints on your schedule: before activity begins (so you start comfortable), during scheduled pauses or transitions (small sips so your stomach feels settled), and after activity wraps up (to replace what you used). Every plan should also include an accessible way—a hand sign, water card, or AAC icon—to ask for an extra sip whenever your body signals you need one.",
    guided: {
      prompt:
        "Coach Ellis posts a 45-minute afternoon soccer practice plan: Arrival (3:15), Warm-Up (3:20), Passing Stations (3:30), Scrimmage (3:45), Cool-Down (3:55). Where should a player place three planned water checkpoints?",
      choices: [
        "All three checkpoints stacked together at 4:00 after leaving the field",
        "Before warm-up (3:15), at the station-to-scrimmage pause (3:42), and during cool-down (3:55)",
        "Only if the team scores five goals during the scrimmage",
      ],
      correct: 1,
      hint: "Look for one cue before moving, one at a natural mid-practice pause, and one after play.",
    },
    practice: {
      prompt:
        "During a warm indoor gym dance class, Sam's mouth feels dry ten minutes before the planned water pause. What is the best step to include in a hydration plan?",
      choices: [
        "Wait until after dinner so nobody notices him drinking",
        "Drink an entire gallon jug in one gulp while still dancing",
        "Use the agreed water card, sign, or voice cue to ask for an extra water break",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each water checkpoint on a practice timeline to its main purpose.",
      pairs: [
        ["Before practice starts", "Begin activity comfortable and hydrated"],
        ["Halfway transition between drills", "Take small steady sips without rushing"],
        ["During cool-down after play", "Replace fluids used while moving"],
        ["Raising a blue water card mid-game", "Request an extra break when thirsty"],
      ],
    },
    check: {
      prompt:
        "Why do coaches recommend small, steady sips during mid-practice breaks rather than skipping water until practice is completely over?",
      choices: [
        "Steady sips keep you comfortable during play and help prevent feeling tired or lightheaded",
        "Skipping water makes people grow taller during recess",
        "Drinking mid-practice is only allowed for captains",
      ],
      correct: 0,
    },
    reteach:
      "Use the simple 'B-D-A + Ask' map on your schedule strip: Before, During, After, plus a way to Ask anytime. Place one blue droplet sticker next to arrival, a second droplet at the midpoint switch between activities, and a third droplet beside stretching at the end. Keep your extra-break cue card or AAC water symbol ready so you always know how to pause for a sip if the gym feels extra warm.",
    transfer: {
      setting: "Saturday bike-path ride",
      prompt:
        "Before heading out for an hour on a shaded bike and wheelchair path with family, how should Elena plan her water breaks?",
      choices: [
        "Sip water before leaving, pause at the halfway bench for a drink, refill afterward, and speak up if she wants an extra stop",
        "Leave her water bottle at home so her bag feels lighter",
        "Wait until the ride is totally finished before taking the very first sip",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Look at three student hydration schedules for a 40-minute adaptive kickball session. Which schedule covers all parts of a complete water-timing plan?",
      choices: [
        "Drink only after kickball ends, with no bottle brought to the field",
        "Mark water cues before warm-up, between innings, and at cool-down, plus a clear hand or AAC signal for an extra sip",
        "Drink three full bottles right before running the bases and skip water afterward",
      ],
      correct: 1,
      rubric: {
        what: "Places water cues before, during, and after an activity schedule and names an extra-break request signal",
        notYet: "Places water only after activity or omits a way to request an extra sip when needed.",
        partly: "Marks two water checkpoints on the schedule and adds the third or extra-break cue with a reminder.",
        yes: "Accurately places before, during, and after water cues on a practice plan and identifies an accessible extra-break signal.",
      },
    },
  },

  "aivo.physical-education.3.position-words-course": {
    materials: "four location sign cards (over, under, around, through), low hurdles, wide arches, cones, hoop tunnels, and tabletop course models",
    teach:
      "Obstacle courses use precise position words—over, under, around, and through—to guide safe movement from one station to the next. 'Over' means crossing above a flat floor strip or low foam bar; 'under' means passing beneath a high ribbon or wide arch; 'around' means curving outside a cone without knocking it down; and 'through' means traveling cleanly between two uprights or an accessible wide gate. You can navigate the physical course using adapted clearances or direct a tabletop model along the exact same route.",
    guided: {
      prompt:
        "Station 2 on the gym obstacle map displays a bright sign reading 'AROUND' beside a tall orange cone. Which path follows the sign accurately?",
      choices: [
        "Step straight on top of the cone to flatten it",
        "Crawl underneath a bench on the far side of the gym",
        "Travel in a smooth curve outside the cone without touching it",
      ],
      correct: 2,
      hint: "Look at the word 'around'—your route circles outside the marker.",
    },
    practice: {
      prompt:
        "A tabletop model route has four signs in order: (1) low blue tape strip, (2) wide ribbon arch, (3) twin yellow gate cones, (4) single red pylon. Which position word matches Station 3, passing between the twin yellow gate cones?",
      choices: [
        "Through",
        "Over",
        "Under",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each obstacle-course movement to the position word on its station sign.",
      pairs: [
        ["Roll or step cleanly across a flat painted floor plank", "Over"],
        ["Pass beneath a high overhead streamer bridge", "Under"],
        ["Curve completely outside a tall marker cone", "Around"],
        ["Travel straight between two wide goal posts", "Through"],
      ],
    },
    check: {
      prompt:
        "Marcus uses a powered wheelchair on the class obstacle course. Which setup lets Marcus demonstrate 'over' and 'under' safely alongside his classmates?",
      choices: [
        "Removing all signs so Marcus only watches from the sideline",
        "Rolling over a flat rubber threshold mat and rolling under a tall, wide arch with full headroom",
        "Trying to drive over a three-foot wooden vault box",
      ],
      correct: 1,
    },
    reteach:
      "Act out the four location words with your hands before stepping onto the course: arch one hand above the other for 'over', tuck one hand beneath a flat palm for 'under', trace a big circle outside a cup for 'around', and slide your fingers cleanly between two pencils for 'through'. At each station, read or tap the word sign aloud before moving so your body or tabletop figure matches the exact cue.",
    transfer: {
      setting: "Playground trail map",
      prompt:
        "On a neighborhood park fitness trail, a map directs visitors to go through the wooden gate, around the oak tree, and over the low footbridge. Which obstacle comes second?",
      choices: [
        "Going under the swings",
        "Curving around the oak tree",
        "Stepping over the wooden gate",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "In a four-station gym circuit—tape river (over), high scarf banner (under), traffic cone (around), wide hoop gate (through)—which student route matches all four position cues?",
      choices: [
        "Steps around the tape river, over the banner, under the cone, and around the hoop gate",
        "Skips the signs and walks in a straight line to the exit",
        "Crosses over the tape river, travels under the high banner, curves around the cone, and passes through the hoop gate",
      ],
      correct: 2,
      rubric: {
        what: "Follows over, under, around, and through cues on an adapted course or model and identifies each cue",
        notYet: "Moves past obstacles without matching the posted position word or mixes up three or more cues.",
        partly: "Follows two or three location words accurately and corrects the remaining cue after checking the sign.",
        yes: "Navigates an adapted course or directs a model accurately using all four position words and names each cue.",
      },
    },
  },

  "aivo.physical-education.3.practice-asking-help": {
    materials: "trusted-adult role cards (teacher, counselor, school nurse, family caregiver, coach), worry-request sentence frames, and AAC boards",
    teach:
      "Everyone runs into worries that feel too heavy to sort out alone—like trouble sleeping before a big event, feeling left out at recess, or worrying about a friend's safety. Knowing at least two trusted adult roles (such as a parent or guardian, school counselor, classroom teacher, or school nurse) ensures you always have someone safe to turn to. Practicing a clear opening line—by voice, sign, note, or AAC—makes the first step much easier when a real worry pops up.",
    guided: {
      prompt:
        "In a practice story, Sam feels worried all morning because two classmates keep teasing him on the bus. Which opening message clearly asks a trusted adult for help?",
      choices: [
        "Ms. Gomez, I have a worry about teasing on the bus—can we talk for a minute?",
        "Everything is totally fine, please do not ask me anything",
        "I am going to hide in the supply closet until bus time is over",
      ],
      correct: 0,
      hint: "A strong help request names the trusted adult, mentions the worry, and asks for a moment to talk.",
    },
    practice: {
      prompt:
        "Elena wants to list two trusted adult roles at school she can go to when a classmate is upset or unsafe. Which pair names two appropriate trusted-adult school roles?",
      choices: [
        "A stranger passing by the playground fence and a younger sibling",
        "A cartoon superhero and a video-game character",
        "The school counselor and her classroom teacher",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each practice worry to a trusted adult role well suited to help first.",
      pairs: [
        ["Stomach hurts during PE class", "School nurse or PE teacher"],
        ["Feeling stressed about an argument with a friend", "School counselor"],
        ["Worried about a dark hallway at home", "Parent or caregiver"],
        ["Confused about a safety rule in gym class", "PE teacher"],
      ],
    },
    check: {
      prompt:
        "What can you do if your voice feels stuck or shaky when you want to tell a trusted adult about a worry?",
      choices: [
        "Keep the worry secret forever so nobody hears your voice shake",
        "Hand over a short written note, point to a help card, or use an AAC message",
        "Wait until next school year to mention it",
      ],
      correct: 1,
    },
    reteach:
      "Asking for help works best when you already have a pocket script ready before you need it. Try this three-part starter: (1) Name the adult, (2) Say 'I need help with a worry,' and (3) Share one short fact about what happened. You can speak it, write it on an index card, sign it, or tap it on an AAC device—every method counts equally, and having a worry never means you did anything wrong.",
    transfer: {
      setting: "After-school club",
      prompt:
        "At an after-school art club, Jonah feels anxious because he does not know who is picking him up today. Which action uses his help-seeking plan?",
      choices: [
        "Walking outside alone to search the parking lot",
        "Sitting silently near the door hoping someone guesses why he looks worried",
        "Showing the club leader a message saying he is worried about his pickup plan",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "In a fictional scenario, Mia is worried about joining a noisy gym assembly. Which response shows both parts of this skill—choosing a trusted adult role and rehearsing a clear request?",
      choices: [
        "Choosing her homeroom teacher or counselor and messaging, 'The loud gym makes me worried—can we plan a quieter seat?'",
        "Asking a first-grader in the hallway to fix the auditorium speakers",
        "Telling herself worries are bad and refusing to look at any adults",
      ],
      correct: 0,
      rubric: {
        what: "Names at least two trusted adult roles and delivers a specific practice help request via speech, sign, note, or AAC",
        notYet: "Identifies peers or fictional characters instead of trusted adults, or avoids forming a help message.",
        partly: "Names trusted adult roles accurately and composes a specific worry request with a sentence frame.",
        yes: "Names two or more trusted adult roles and uses speech, sign, writing, or AAC to make a clear, specific help request.",
      },
    },
  },

  "aivo.physical-education.3.settle-disputes-signals": {
    materials: "group agreement poster (Pause-Talk-Decide), visual T-pause cards, coin/rock-paper-scissors/spinner cards, and AAC icons",
    teach:
      "Small disagreements over whether a ball crossed a boundary line or whose turn comes next happen in almost every active game. Before running to the teacher for every call, groups can use an agreed accessible routine: show the Pause signal (hand T, pause card, or AAC tap), let each side briefly share what they saw, and use the group's fair decision tool—such as a replay, spinner, or rock-paper-scissors. If anyone feels unsafe or the group still cannot agree calmly, calling an adult right away is the smart next step.",
    guided: {
      prompt:
        "During four-square, two players disagree about whether a bounce landed inside or outside the line. Both players know the class Pause-Talk-Decide signal. What should happen first?",
      choices: [
        "Both players shout louder until one walks off the court",
        "Show the agreed Pause signal so play stops and both sides can speak calmly",
        "Kick the ball across the gym to cancel the game",
      ],
      correct: 1,
      hint: "The first step stops play safely before anyone talks or decides.",
    },
    practice: {
      prompt:
        "Two classmates both reach for the same green jump rope at station switch time and pause to solve it. Which agreed decision method settles the equipment choice fairly?",
      choices: [
        "Use the group's fair tool—like a quick spinner or rock-paper-scissors—and trade turns next round",
        "Pull hard on opposite ends of the rope until one person lets go",
        "Hide the rope under a cone so neither player uses it",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Sort each step in a game disagreement into Group Self-Solve or Call Adult Immediately.",
      pairs: [
        ["Two players disagree on a boundary line and agree to replay the point", "Group Self-Solve"],
        ["Someone pushes another player during an argument over a ball", "Call Adult Immediately"],
        ["Two teammates use a spinner card to decide who serves first", "Group Self-Solve"],
        ["Voices stay heated after two tries and the group feels stuck or unsafe", "Call Adult Immediately"],
      ],
    },
    check: {
      prompt:
        "When should a student stop trying to settle a game dispute independently and get the PE teacher right away?",
      choices: [
        "The instant they realize they might lose a point",
        "Before trying even one agreed pause or replay signal",
        "Whenever anyone is hurt, feels unsafe, or cannot reach a calm agreement after trying the group's cue",
      ],
      correct: 2,
    },
    reteach:
      "Picture a stoplight for game disagreements: Red means Pause (hold up the T-sign or pause card so everyone freezes the ball). Yellow means Listen and Pick a Fair Tool (each person shares one calm sentence, then use a do-over, coin flip, or card draw). Green means Restart Play—or walk calmly to an adult if safety is ever in question. Because every student knows the cues ahead of time, AAC users, signers, and speakers can all lead a fair pause.",
    transfer: {
      setting: "Recess kickball field",
      prompt:
        "At recess, two teams debate whether a runner tagged the cone before the catch. How can the captains use the shared dispute routine?",
      choices: [
        "Signal a calm pause, hear one sentence from each side, and agree on a fair replay or rock-paper-scissors call",
        "Tell the runner to sit on the bench for the rest of recess without listening",
        "Start a brand-new argument about yesterday's lunch game",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "In a practice boundary disagreement, Priya taps 'Pause' on her AAC board, listens to Leo, and suggests a replay because neither saw the line clearly. Leo disagrees angrily and grabs the ball away. What is Priya's best next step?",
      choices: [
        "Grab the ball back forcefully so she can finish the round",
        "Step back safely and signal the teacher because the disagreement is no longer calm or safe",
        "Give up playing PE for the rest of the week",
      ],
      correct: 1,
      rubric: {
        what: "Uses agreed accessible pause and fair-decision cues in a game dispute and seeks adult help when unsafe or unresolved",
        notYet: "Continues arguing loudly, grabs equipment, or leaves the activity without trying the group's cue or alerting an adult.",
        partly: "Uses the pause signal with a reminder and selects a fair decision tool or adult check-in when guided.",
        yes: "Independently initiates the agreed pause cue, applies a fair resolution method, and involves an adult if safety or agreement breaks down.",
      },
    },
  },

  "aivo.physical-education.3.signal-shoulder-check": {
    materials: "hand-signal and visual-turn cards, gym rolling-lane tape, scooters/bikes/wheelchairs/tabletop track model, and mirror cones",
    teach:
      "Whenever you ride a bike, push a wheelchair, glide on a scooter, or move along a shared rolling track, changing lanes safely requires two steps in order: check first, then signal. A shoulder check (or adapted side-mirror / partner-cue scan) lets you see whether someone is already beside or just behind you in the next lane. Once the lane is clear, give a clear turn signal—such as extending your left arm straight out for left, bending your left elbow up or extending your right arm for right, or using a turn-signal card or switch—before smoothly steering over.",
    guided: {
      prompt:
        "Ben is riding a bike along the right-hand practice lane and wants to move into the left lane to go around a puddle. What must Ben do first before steering left?",
      choices: [
        "Swerve sharply into the left lane and look back afterward",
        "Stop suddenly in the middle of the lane without telling anyone",
        "Look over his left shoulder to check that the lane is clear, then show his left-turn signal",
      ],
      correct: 2,
      hint: "Always check the space beside and behind you before changing your line of travel.",
    },
    practice: {
      prompt:
        "On a supervised gym rolling track, which hand signal clearly shows riders behind you that you plan to move into the left lane?",
      choices: [
        "Waving both hands in circles above your helmet",
        "Extending your left arm straight out to the left side",
        "Pointing both thumbs straight down at your pedals",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each lane-change safety action on a rolling course to its exact role.",
      pairs: [
        ["Glance over your shoulder or check a mounted mirror", "Check for nearby riders"],
        ["Extend left arm straight out to the side", "Signal a left turn or lane move"],
        ["Wait in your current lane when a rider is passing", "Keep space safe before merging"],
        ["Point right arm out or hold up a right-arrow card", "Signal a right turn or lane move"],
      ],
    },
    check: {
      prompt:
        "Amara uses a wheelchair with a side-view mirror on the supervised practice path. How does she perform an accessible lane-change check?",
      choices: [
        "Scan her side mirror and look toward the open lane, give an agreed right or left signal, and merge only when clear",
        "Close her eyes briefly and count to three before turning",
        "Skip checking behind her because she is rolling at a steady pace",
      ],
      correct: 0,
    },
    reteach:
      "Remember the three-word lane-change chant: 'Look, Show, Go.' Step 1—Look: turn your chin toward your shoulder (or check your side mirror) to spot anyone rolling alongside you. Step 2—Show: give a steady turn signal—left arm out, right arm out, or your mounted signal cue—so riders behind you know your plan. Step 3—Go: move smoothly into the open lane only after you confirm the space is clear.",
    transfer: {
      setting: "Neighborhood multi-use path",
      prompt:
        "On a weekend multi-use park path, Diego sees a stopped stroller ahead in his lane and wants to roll around it on the left. Another cyclist is approaching right behind his left shoulder. What should Diego do?",
      choices: [
        "Cut in front of the cyclist immediately without signaling",
        "Stay in his current lane until the cyclist passes, check again, signal left, and then pass safely",
        "Turn backward on his seat while continuing to steer forward",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "On a tabletop rolling-course model, a student moves a rider figure from the right lane to the left lane to bypass a cone. Which sequence demonstrates the full lane-change safety check?",
      choices: [
        "Move the figure across the lane first, then flash a turn card afterward",
        "Signal right while turning the figure left without checking behind",
        "Check behind and beside the left lane, show a clear left signal, confirm the lane is open, and then cross smoothly",
      ],
      correct: 2,
      rubric: {
        what: "Performs a shoulder check or adapted scan and clear turn signal before a safe lane change",
        notYet: "Changes lanes on the course or model without scanning behind or giving a directional signal.",
        partly: "Performs either the check or the turn signal independently and adds the second step with one cue.",
        yes: "Consistently scans the target lane, delivers a clear turn signal, waits if occupied, and merges smoothly when clear.",
      },
    },
  },

  "aivo.physical-education.3.take-heat-breaks": {
    materials: "hot-weather activity map cards (sun zone, shaded pavilion, water cooler), heat-symptom alert cards, and break-cue boards",
    teach:
      "Playing outdoors on hot or humid days makes your body work harder to cool itself down. Before starting activity on a hot day, locate two essentials on your field map: the shaded cool-down zone (like trees, a covered pavilion, or indoor hall) and the water station. Take regular water and shade breaks before overheating—and if you or a classmate ever feels dizzy, faint, sick to the stomach, or suddenly weak, stop moving immediately and signal an adult right away.",
    guided: {
      prompt:
        "The afternoon heat card shows a sunny blacktop court, a shaded oak tree bench beside the water cooler, and a gravel parking lot. Where should the class take its scheduled heat break?",
      choices: [
        "Under the shaded oak tree bench beside the water cooler",
        "Standing in the center of the sunny blacktop court",
        "Sitting on the sun-heated gravel parking lot",
      ],
      correct: 0,
      hint: "Look for both cooler shade and close access to drinking water.",
    },
    practice: {
      prompt:
        "During an outdoor kickball game on a humid 90-degree day, Sam notices his teammate Riley looks very flushed, stops walking, and says she feels dizzy and weak. What should Sam do right away?",
      choices: [
        "Tell Riley to keep running bases until the inning ends",
        "Pause play, help guide Riley toward shade, and alert the teacher or coach immediately",
        "Splash cold sports drinks on Riley's shoes without telling an adult",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each hot-weather situation into Routine Shade/Water Break or Signal an Adult Immediately.",
      pairs: [
        ["Twenty minutes of outdoor play on a sunny afternoon", "Routine Shade/Water Break"],
        ["A player feels faint and dizzy while walking off the field", "Signal an Adult Immediately"],
        ["Face feels warm and thirsty between relay rounds", "Routine Shade/Water Break"],
        ["A classmate feels suddenly weak and nauseous in the heat", "Signal an Adult Immediately"],
      ],
    },
    check: {
      prompt:
        "Why is moving into shade—not just standing still in direct sunlight—important during a hot-day break?",
      choices: [
        "Direct sunlight keeps heating your skin and clothes even when you stop moving",
        "Shade makes the basketball bounce twice as high",
        "Water bottles only open underneath trees",
      ],
      correct: 0,
    },
    reteach:
      "Remember the three-step Hot-Day Safety Plan: Spot, Sip, Signal. First, Spot the coolest shaded rest area on the field map before play starts. Second, Sip water during scheduled shade breaks so your body stays cool instead of waiting until you feel worn out. Third, Signal an adult right away—by voice, whistle, hand wave, or AAC alert—if you or anyone nearby feels faint, dizzy, chilled, or unusually weak.",
    transfer: {
      setting: "Summer day-camp hike",
      prompt:
        "Midway along a sunny camp field walk, Maya feels extra hot and sees a covered wooden shelter with a water jug ahead. Which choice follows a safe hot-weather plan?",
      choices: [
        "Skip the shelter so the group avoids sitting down",
        "Keep walking in the sun until someone feels dizzy",
        "Ask the counselor to pause under the shaded shelter for water before continuing",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "On a hot-weather field card, the red bench is in full sun, the green pavilion is shaded near the water station, and a fictional teammate says, 'My head feels spinny and my legs feel weak.' Which complete response matches the hot-day plan?",
      choices: [
        "Send the teammate alone to the red sunny bench to rest",
        "Tell the teammate to jog one slow lap to shake off the dizziness",
        "Stop play, select the shaded green pavilion near water, and immediately signal an adult about the faint feeling",
      ],
      correct: 2,
      rubric: {
        what: "Locates shade and water cues on a hot-day plan and signals an adult for faintness or weakness",
        notYet: "Chooses sunlit spots for breaks or ignores warning signs like dizziness without alerting an adult.",
        partly: "Identifies the shaded water spot accurately and adds the adult-alert step for faintness with a cue.",
        yes: "Selects shade and water break cues on a hot-weather card and immediately signals an adult if a player feels faint or weak.",
      },
    },
  },

  "aivo.physical-education.3.track-mood-activity": {
    materials: "five-day before-and-after mood and energy log tables, emotion/energy icon stickers, and pattern-highlighter strips",
    stimulus:
      "SAMPLE WEEKLY LOG FORMAT — Each day records: Activity (e.g., scooter laps, stretch break, recess tag) | Mood Before -> Mood After | Energy Before -> Energy After (Low / Medium / High). Patterns show what appeared together, without claiming one single cause.",
    teach:
      "Tracking your mood and energy before and after active play across a full week turns daily feelings into clear information you can read. Look down the columns for repeated patterns—for example, noticing that your energy shifted from Low to Medium on four of five days, or noticing that Tuesday's mood stayed Calm both before and after stretching. Remember two honest rules: every mood is valid (no entry is 'wrong'), and seeing mood and movement change together shows a pattern, not proof that movement was the only reason.",
    guided: {
      prompt:
        "Look at Jamal's 5-day log after recess movement: Mon (Tired -> Steady), Tue (Frustrated -> Calm), Wed (Tired -> Steady), Thu (Calm -> Calm), Fri (Tired -> Energetic). What repeated pattern shows up in Jamal's week?",
      choices: [
        "Jamal felt angry every single afternoon after movement",
        "On three days when Jamal started out tired, his energy rose after active play",
        "Active play guarantees that Jamal will never feel tired again",
      ],
      correct: 1,
      hint: "Compare Monday, Wednesday, and Friday before and after play without claiming a guarantee.",
    },
    practice: {
      prompt:
        "Nora's weekly chart shows: Mon (Calm -> Calm), Tue (Steady -> Steady), Wed (Happy -> Happy), Thu (Calm -> Steady), Fri (Steady -> Steady). Which description honestly reads Nora's chart?",
      choices: [
        "Nora filled out the chart incorrectly because her mood did not change dramatically",
        "Nora must have skipped PE every day because her mood stayed steady",
        "Nora's mood and energy stayed mostly steady before and after movement across the week",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Sort each statement about a weekly mood-and-activity chart into Careful Pattern Observation or Overclaiming a Cause.",
      pairs: [
        ["Energy moved from Low to Medium on four of five days after walking", "Careful Pattern Observation"],
        ["Walking cured all bad moods forever with zero other factors", "Overclaiming a Cause"],
        ["Mood stayed Calm before and after seated yoga on both Tuesday and Thursday", "Careful Pattern Observation"],
        ["Anyone who still feels tired after PE did the activity wrong", "Overclaiming a Cause"],
      ],
    },
    check: {
      prompt:
        "Why is it helpful to describe a weekly log as 'energy often went up after play' instead of 'play always causes happiness'?",
      choices: [
        "Sleep, hunger, weather, and daily events can also affect mood, so a log shows patterns rather than one guaranteed cause",
        "Because students are never allowed to feel happy during PE class",
        "Because weekly charts only count Mondays and Fridays",
      ],
      correct: 0,
    },
    reteach:
      "Reading a five-day mood and energy table is like checking a weather diary. Lay a ruler under one day at a time and compare the 'Before' icon to the 'After' icon: Did it shift up, shift down, or stay the same? Then count across all five rows to see what happened most often. Noticing 'stayed the same' is just as accurate an observation as noticing a change, and every honest mood check-in is respected.",
    transfer: {
      setting: "Home weekend journal",
      prompt:
        "Over four weekend afternoons of family park trips, Ava logged: Sat 1 (Wiggly -> Calm), Sun 1 (Low -> Medium), Sat 2 (Wiggly -> Calm), Sun 2 (Wiggly -> Calm). Which observation fits her journal?",
      choices: [
        "Park visits always make every child sleepy",
        "Ava's journal shows a repeated pattern of shifting from wiggly to calm after park visits",
        "Ava should erase Sun 1 so all four days match",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Review Theo's 5-day active-play log: Mon (Low -> Medium), Tue (Medium -> High), Wed (Low -> Medium), Thu (Low -> Low), Fri (Low -> Medium). Which summary best describes his weekly pattern?",
      choices: [
        "Theo's energy moved upward after active play on four of five days, while staying low on Thursday",
        "Thursday's entry proves Theo broke the chart rules",
        "Theo started with high energy every single morning of the week",
      ],
      correct: 0,
      rubric: {
        what: "Reads a week of before-and-after mood and energy entries and describes a repeated pattern or lack of change without overclaiming cause",
        notYet: "Reads only a single day or judges a calm or unchanged mood entry as an error.",
        partly: "Identifies one change across several days and revises a cause-claim statement with one prompt.",
        yes: "Scans a full week of entries, accurately states a repeated pattern or steady trend, and avoids claiming strict causation.",
      },
    },
  },

  "aivo.physical-education.3.transfer-weight-sequence": {
    materials: "gymnastics safety mats, balance-spot markers, seated cushion/armrest lean supports, and sequence picture cards",
    teach:
      "Transferring weight means shifting your body's load smoothly from one stable support point to another—like moving from two feet onto a tucked side-roll on a mat, stepping smoothly from one foot to a wide two-hand-one-foot balance, or leaning steadily from a centered wheelchair posture onto a supported side cushion and back to center. Controlled transfers happen slowly with tight core balance and clear pauses, so you never flop or topple abruptly. Naming the exact spot where your weight moves helps you connect each shape into a clean sequence.",
    guided: {
      prompt:
        "In a mat sequence, Kai balances on two knees, shifts smoothly onto a padded side-shoulder roll, and finishes sitting tall. Where does the first weight transfer happen?",
      choices: [
        "When Kai stands in line waiting for his mat turn",
        "When Kai waves to the bleachers after finishing",
        "When Kai shifts support smoothly from both knees onto his rounded side along the mat",
      ],
      correct: 2,
      hint: "Watch for the moment support leaves one body part and settles smoothly onto the next.",
    },
    practice: {
      prompt:
        "Lina practices a seated balance sequence using her chair armrests and core muscles: upright center -> steady lean toward right forearm -> return upright -> steady lean toward left forearm. What shows good control during each transfer?",
      choices: [
        "Moving smoothly with steady core control and pausing briefly at each lean point without dropping sideways",
        "Dropping abruptly onto one armrest as quickly as possible",
        "Holding her breath and locking her eyes shut during every lean",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each sequence move to the support points involved in its weight transfer.",
      pairs: [
        ["Step from left foot onto a wide right-foot lunge hold", "Foot to foot"],
        ["Shift from kneeling onto hands and knees in tabletop pose", "Knees to hands and knees"],
        ["Roll gently from seated center onto a padded side-lean pillow", "Center base to side support"],
        ["Log-roll smoothly from back to side on a floor mat", "Back to side"],
      ],
    },
    check: {
      prompt:
        "Why is pausing for two calm breaths on your new support point useful before moving to the next pose in a sequence?",
      choices: [
        "It adds extra difficulty points to beat other classmates",
        "It confirms your balance is stable before shifting weight again",
        "It prevents your muscles from doing any balance work",
      ],
      correct: 1,
    },
    reteach:
      "Think of weight transfer like pouring water slowly from one steady cup into a second cup—if you tip too suddenly, it splashes! Pick just two safe, comfortable support points on your mat or chair first. Notice which body part holds your weight in Pose 1, tighten your belly gently as you glide into Pose 2, and tap or name the exact new support point once you feel completely steady there.",
    transfer: {
      setting: "Adaptive yoga mat station",
      prompt:
        "At a community adaptive yoga station, Sam moves from a wide two-foot stance into a low seated mat balance using a foam block for hand support. How can Sam make the transition smooth?",
      choices: [
        "Drop backward onto the mat without placing a hand down",
        "Jump straight up and hope to land seated",
        "Place one hand steadily onto the foam block and lower smoothly onto the mat without losing control",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "During a short balance-and-roll demonstration, which performer shows smooth, controlled weight transfer across at least two support points?",
      choices: [
        "A student who rushes between poses, tumbles sideways off the mat, and cannot name where weight shifted",
        "A student who shifts steadily from a low lunge onto a padded side-roll and finishes in a stable seated hold, identifying each support change",
        "A student who stands completely still in one pose for the entire activity",
      ],
      correct: 1,
      rubric: {
        what: "Transfers weight smoothly with control across at least two stable support or lean points and identifies each transfer",
        notYet: "Shifts abruptly with loss of balance or remains on one support point without attempting a transfer.",
        partly: "Completes one smooth weight shift and identifies the second support point with a verbal or visual prompt.",
        yes: "Executes a controlled sequence across two or more stable support or lean points and accurately identifies where each transfer occurs.",
      },
    },
  },

  "aivo.physical-education.3.warmup-what-ready": {
    materials: "three body-system cards (heart, muscles, joints), gentle warm-up move cards (arm circles, march/wheel-roll, ankle rolls), and station cones",
    teach:
      "A smart warm-up eases your body from resting into active play by waking up three key partners: your heart, your muscles, and your joints. Gentle whole-body movement—like easy marching, slow walking, or steady wheelchair laps—gradually increases your heartbeat to pump warm blood through your body. Light dynamic moves like shoulder rolls, wrist circles, and gentle leg swings warm the muscles you will use next and help your joints glide smoothly before you play.",
    guided: {
      prompt:
        "Before an overhand-throwing lesson, Ms. Park leads three warm-up moves: easy hallway marching (or wheelchair cruising), slow arm circles, and gentle torso twists. Which move mainly gets the shoulder joints and throwing muscles ready?",
      choices: [
        "Slow arm circles",
        "Sitting completely motionless on the bleachers",
        "Blinking slowly while staring at the scoreboard",
      ],
      correct: 0,
      hint: "Look for the warm-up motion that moves the exact joints and muscles used to throw.",
    },
    practice: {
      prompt:
        "Eli begins his PE warm-up with two minutes of easy seated rowing motions and notices his chest rising a bit deeper and his heart beating a little faster. Which body partner is that move primarily waking up?",
      choices: [
        "Only his fingernails",
        "His heart and circulation, pumping warm blood to working muscles",
        "His eyelids for reading posters",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each gentle warm-up move to the main body part it prepares for play.",
      pairs: [
        ["Two minutes of easy walking or steady wheelchair laps", "Heart (raises heartbeat gently)"],
        ["Slow shoulder and wrist circles before paddle striking", "Joints (helps arms glide smoothly)"],
        ["Light calf raises or seated leg lifts before soccer", "Muscles (warms lower-body muscles)"],
        ["Gentle neck-to-shoulder turns and torso twists", "Joints (helps upper body turn easily)"],
      ],
    },
    check: {
      prompt:
        "Before a dribbling and passing game, why is starting with gentle moves better than launching straight into full-effort sprints or hard throws?",
      choices: [
        "Gentle moves let your heart, muscles, and joints warm up gradually so movement feels smoother and safer",
        "Gentle moves make the basketball court wider",
        "Starting gently means you do not have to follow game rules afterward",
      ],
      correct: 0,
    },
    reteach:
      "Think of a warm-up like warming up a lump of modeling clay in your hands before sculpting it—cold clay cracks easily, while warm clay bends smoothly! Start with a gentle 'Heart Wake-Up' (easy walking, stepping, or wheel-rolling), then add 'Joint Circles' (ankles, wrists, shoulders) and light 'Muscle Rehearsals' using the exact body parts your main activity needs. Tap the Heart, Muscle, or Joint card after each move to check what you just prepared.",
    transfer: {
      setting: "Saturday bowling alley",
      prompt:
        "Before rolling bowling balls from a lane or ramp with cousins, Maya swings her empty arm gently forward and back and rolls her wrists and shoulders. What is Maya getting ready?",
      choices: [
        "She is practicing how to keep score on the computer",
        "She is waking up her shoulder joints and arm muscles for the bowling motion",
        "She is trying to tire out her legs before the first frame",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A student prepares for a paddle-ball station by doing easy two-minute marching in place (or rhythmic arm swings), slow wrist and shoulder circles, and gentle lunges or seated reaches. How accurately does this warm-up connect to the three body targets?",
      choices: [
        "It only warms up the shoes and leaves out the heart",
        "It skips the upper body completely even though paddles use wrists and shoulders",
        "Easy marching gently wakes the heart, circles prepare shoulder and wrist joints, and gentle reaches warm the muscles used next",
      ],
      correct: 2,
      rubric: {
        what: "Performs or models an accessible warm-up and links moves to the heart, muscles, and joints used next",
        notYet: "Performs random vigorous moves or cannot match any warm-up move to heart, muscles, or joints.",
        partly: "Completes a gentle warm-up and matches one or two moves to their body targets with a prompt.",
        yes: "Demonstrates or models a gradual warm-up and accurately links moves to increasing heartbeat plus the muscles and joints used next.",
      },
    },
  },

  // =========================================================================
  // GRADE 4 (15 skills)
  // =========================================================================

  "aivo.physical-education.4.create-space-cut": {
    materials: "court-space diagram boards, colored player magnets, low cones, foam balls, and open-space signal cards",
    teach:
      "In invasion games like keep-away, basketball, or wheelchair handball, standing right beside a defender makes it almost impossible for your teammate to pass to you. To create an open passing window, use an intentional change of direction—such as an L-cut, a V-cut, a crisp pivot, or a smooth change of pace—to move cleanly away from the defender into empty space. Once you open a visible gap, show ready hands, an open lap target, or a visual pass cue so the passer sees the lane right away.",
    guided: {
      prompt:
        "A defender is guarding Elena closely on the right wing while Elena's teammate holds the ball at the top of the key. Which movement creates a clear gap to receive a pass?",
      choices: [
        "Take two controlled steps toward the defender, plant smoothly, and cut outward into the open right corner",
        "Stand still behind the defender's back and stay quiet",
        "Run directly toward the teammate holding the ball until they collide",
      ],
      correct: 0,
      hint: "A V-cut draws the defender in slightly, then changes angle into open court space.",
    },
    practice: {
      prompt:
        "During a modified wheelchair passing game, Tariq notices a defender blocking his straight path up the sideline. Which move opens space for a clean pass?",
      choices: [
        "Lock both brakes in front of the defender and wait for the whistle",
        "Pivot smoothly at a sharp angle into the open middle lane and signal ready",
        "Roll off the court boundary where passes do not count",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each offensive movement choice to whether it Creates Open Space or Crowds the Play.",
      pairs: [
        ["Plant and make an L-cut away from a defender into an empty corner", "Creates Open Space"],
        ["Stand shoulder-to-shoulder next to the teammate holding the ball", "Crowds the Play"],
        ["Use a calm pause followed by a diagonal shift behind the defender", "Creates Open Space"],
        ["Hide directly behind the tallest defender in the middle of the lane", "Crowds the Play"],
      ],
    },
    check: {
      prompt:
        "After cutting cleanly away from a defender into empty space, what makes it easiest for your teammate to deliver the ball accurately?",
      choices: [
        "Turning your back to the passer and looking at the gym clock",
        "Running in tiny circles inside the same square foot",
        "Facing the passer with visible target hands or an agreed pass signal in the new open gap",
      ],
      correct: 2,
    },
    reteach:
      "Picture the court on a tabletop magnet board: put the Passer at the bottom, your magnet near the middle, and a Defender magnet blocking the straight line between you. If you slide your magnet sideways or diagonally at a crisp angle—like drawing the letter V or L—suddenly a clear chalk line appears from the Passer straight to you! Practice tracing that V-cut or pivot on the board first, then try the exact same angle change at a comfortable pace on the floor.",
    transfer: {
      setting: "Neighborhood ultimate frisbee",
      prompt:
        "In a backyard flying-disc game, Maya's cousin guards her tightly along the sideline. How can Maya use space creation to catch the next throw?",
      choices: [
        "Shift two steps toward the middle, pivot sharply back toward the open sideline, and call for the disc",
        "Stay glued beside her cousin and ask her cousin to step aside",
        "Walk behind the thrower so the disc has to travel backward",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "On a 3-on-3 practice court diagram, Attacker A is closely shadowed by Defender 1 near Cone B while Cone C on the left side is completely empty. Which choice shows getting open and naming the gap created?",
      choices: [
        "Moving closer to Defender 1 at Cone B so both players share the same spot",
        "Pivoting away from Defender 1 toward Cone C, creating an unobstructed diagonal lane from the ball handler",
        "Standing still at Cone B and waving both arms above Defender 1's head",
      ],
      correct: 1,
      rubric: {
        what: "Uses a cut, pivot, or pace change away from a defender to create a visible passing opening",
        notYet: "Remains behind the defender or moves into crowded space without opening a clear passing lane.",
        partly: "Executes a direction change away from the defender and identifies the open lane with a diagram cue.",
        yes: "Demonstrates a crisp cut, pivot, or adapted angle shift into open space and accurately identifies the new passing gap.",
      },
    },
  },

  "aivo.physical-education.4.deny-space-goalside": {
    materials: "court-zone diagrams, goal cones, safe-distance floor ribbons (arm's-length spacing), and magnetic game boards",
    teach:
      "Good defending in small-sided games is about smart positioning, not grabbing or bumping into anyone. 'Goalside' means keeping your body or wheelchair between the attacker and the goal or target zone you are protecting—while always keeping the agreed safe, non-contact buffer distance. When the attacker shifts right or left, slide or pivot smoothly to stay between them and the goal so their direct lane toward scoring stays closed.",
    guided: {
      prompt:
        "An attacker with a foam ball stands at the center cone facing your team's blue goal on the north wall. Where is the smart goalside defensive position?",
      choices: [
        "Behind the attacker near the south wall, leaving the entire path to the north goal wide open",
        "Pressed chest-to-chest against the attacker with zero personal space",
        "Centered between the attacker and the north goal at a safe arm's-length distance",
      ],
      correct: 2,
      hint: "Picture an invisible line from the attacker straight to the goal—stand on that line with safe spacing.",
    },
    practice: {
      prompt:
        "In modified soccer keep-away, the attacker dribbles from the left sideline toward the right corner near your team's target cone. How should the defender adjust?",
      choices: [
        "Shift laterally across toward the right side to stay between the attacker and the target cone",
        "Stay rooted on the left sideline watching the attacker move unguarded",
        "Run behind the target cone so the ball rolls right into the target",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each defensive position scenario to the lane it blocks or leaves open.",
      pairs: [
        ["Defender stands squarely between attacker and goal at arm's length", "Blocks direct lane to goal safely"],
        ["Defender chases from behind the attacker's shoulders", "Leaves straight path to goal open"],
        ["Wheelchair defender angles between passer and corner target cone", "Blocks direct pass to corner target"],
        ["Defender drifts far to the opposite sideline away from play", "Leaves center scoring lane open"],
      ],
    },
    check: {
      prompt:
        "Why do PE invasion games include a safe buffer distance rule (such as one arm's length or wheel clearance) when defending goalside?",
      choices: [
        "Because defenders are not allowed to watch where the ball goes",
        "So the attacker can score effortlessly on every possession",
        "So defenders can block passing and shooting lanes without collisions or unsafe contact",
      ],
      correct: 2,
    },
    reteach:
      "Stretch a piece of yarn on a tabletop court board from the Attacker magnet straight to the Goal magnet. Any spot along that yarn—giving one finger-width of safe room around the attacker—is 'goalside' because you block the straight highway to the target! Whenever the attacker moves to a new cone, move the yarn end with them and slide your defender magnet right back onto the new straight line.",
    transfer: {
      setting: "Recess cone-goal game",
      prompt:
        "During a friendly cone-knockdown game at recess, Devon's opponent shifts right to line up a clear bounce pass at the central cone. What goalside step helps Devon defend fairly?",
      choices: [
        "Slide smoothly to his left so he stays between the opponent and the central cone without reaching across their body",
        "Kick the central cone out of the gym so nobody can aim at it",
        "Step behind the opponent so he can see over their shoulder",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A play diagram shows the Goal at the top, Attacker 1 shifting from Spot A (left) to Spot B (middle). Which action shows solid goalside defending across both positions?",
      choices: [
        "Relocating from between Spot A and the Goal to between Spot B and the Goal with safe spacing, and pointing to the blocked straight lane",
        "Standing directly on top of the Goal line with eyes closed the entire game",
        "Moving to Spot A after the attacker has already arrived at Spot B",
      ],
      correct: 0,
      rubric: {
        what: "Relocates to a safe goalside position across attacker movements and identifies the blocked scoring lane",
        notYet: "Stands behind the attacker or invades contact space without aligning between attacker and target.",
        partly: "Finds a goalside spot for one attacker position and adjusts to a second position when cued.",
        yes: "Repositions smoothly to maintain goalside alignment with safe distance for two attacker spots and names the blocked lane.",
      },
    },
  },

  "aivo.physical-education.4.dribble-around-obstacles": {
    materials: "zigzag marker cones, basketballs, foam soccer balls, wheelchair lap-control balls, and outside-hand cue cards",
    teach:
      "Dribbling around cones or markers takes more control than traveling in a straight line because you have to change direction smoothly without knocking markers over. As you curve around a cone, soften your touches, lower your body slightly for balance, and keep the ball on the side away from the obstacle (protecting it with controlled inside/outside foot taps, soft waist-level finger pushes, or planned wheel-turn pauses). Keeping your head lifted lets you spot the next cone early so your turns stay smooth instead of abrupt.",
    guided: {
      prompt:
        "As Priya dribbles a basketball in a wide S-curve around three cones, she keeps bumping Cone 2 because her bounces fly up to shoulder height. What adjustment will help her round the cones cleanly?",
      choices: [
        "Bounce the ball even higher so it clears the top of the cone",
        "Lower her dribble near waist height with softer finger-pad touches as she turns around each cone",
        "Pick the ball up and toss it over Cone 2, then resume dribbling",
      ],
      correct: 1,
      hint: "Shorter, waist-level bounces stay tightly controlled through a curve.",
    },
    practice: {
      prompt:
        "Lucas is foot-dribbling a soccer ball through a four-cone zigzag lane. Which foot-contact habit helps him curve cleanly around Cone 3 without kicking it over?",
      choices: [
        "Striking the ball hard with his toe straight toward Cone 3",
        "Jumping over the ball every time he reaches a cone",
        "Using gentle taps with the inside and outside edges of his foot to guide the ball around the marker",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each obstacle-dribbling cue to how it improves control through turns.",
      pairs: [
        ["Keep touches softer and closer before turning", "Prevents ball from rolling away on curves"],
        ["Use inside and outside of foot (or left/right hand switch)", "Guides ball smoothly around both sides of cones"],
        ["Glance ahead to the next marker early", "Gives time to angle your turn without hitting cones"],
        ["Steady wheelchair pivot with ball secured on lap before next bounce", "Keeps full control around tight markers"],
      ],
    },
    check: {
      prompt:
        "When dribbling around a cone on your left side with a hand dribble, why is switching or angling the ball to your right (outside) hand helpful?",
      choices: [
        "It keeps the ball safely away from the cone and prepares your body to shield the ball in real games",
        "Rules forbid using your right hand on straight lanes",
        "It forces the cone to slide out of your way automatically",
      ],
      correct: 0,
    },
    reteach:
      "Imagine steering a bicycle around puddles: you ease off just a bit before the curve, turn smoothly around the edge, and keep your eyes on the open path ahead. Try walking or wheeling the zigzag route first WITHOUT a ball so your body feels the curves, then add the ball using tiny steering taps—two little touches to enter the curve and two little touches to exit toward the next cone.",
    transfer: {
      setting: "Community park cone weave",
      prompt:
        "At a weekend youth clinic, Aisha weaves a foam soccer ball around five spaced water bottles without tipping any over. Which technique keeps all five bottles standing?",
      choices: [
        "Sprinting blindly through the line while staring at her laces",
        "Using light, close inside-and-outside foot touches while scanning one bottle ahead",
        "Kicking the ball past all five bottles in one giant swing",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "During a four-marker course check, which performance shows steady obstacle dribbling control?",
      choices: [
        "Knocking down two cones while chasing long rebounds out of the lane",
        "Carrying the ball under one arm around every cone without dribbling",
        "Navigating at least two smooth cone turns with soft hand, foot, or adapted contacts while keeping the ball in reach and markers upright",
      ],
      correct: 2,
      rubric: {
        what: "Dribbles with hand, foot, or adapted contacts around multiple markers without displacing cones or losing ball control",
        notYet: "Sends the ball wide of turns or knocks over markers repeatedly without softening touch force.",
        partly: "Completes one clean marker turn and adjusts touch height or glance-ahead timing on a second turn with one cue.",
        yes: "Travels around two or more markers using controlled contacts, keeping the ball within reach and all markers in place.",
      },
    },
  },

  "aivo.physical-education.4.hold-safe-stretches": {
    materials: "instructor-approved cool-down stretch cards (seated and standing versions), breathing-cue visuals, and foam floor mats",
    teach:
      "After active play, gentle static stretching helps warm muscles lengthen comfortably while your heart rate settles back down. Safe stretching follows three key rules: hold an approved position steadily without bouncing, breathe smoothly in and out instead of holding your breath, and stop at mild, comfortable tension—never sharp pain. Every major muscle group has seated, chair-supported, and floor versions, and easing back slightly whenever a stretch pinches or hurts is always the smart, skilled choice.",
    guided: {
      prompt:
        "During cool-down, Noah tries a seated hamstring stretch and feels a sharp pull behind his knee while holding his breath. What should Noah do right away?",
      choices: [
        "Ease back slightly until the stretch feels gentle and comfortable, and resume slow steady breathing",
        "Bounce forward forcefully to push through the sharp pull",
        "Hold his breath tighter and lock his knee completely straight",
      ],
      correct: 0,
      hint: "Safe stretches feel like gentle tension with smooth breathing—never sharp pain or bouncing.",
    },
    practice: {
      prompt:
        "After a throwing and scooter-hockey session, which cool-down pair safely stretches two different major muscle groups?",
      choices: [
        "Bouncing hard on straight legs and shrugging shoulders rapidly",
        "Holding a breath while clenching both fists tightly",
        "A gentle cross-body shoulder stretch and a seated calf or ankle-flex stretch, breathing steadily",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Sort each post-activity stretching habit into Safe Cool-Down Practice or Unsafe Habit to Adjust.",
      pairs: [
        ["Holding a gentle chest-opener stretch steadily while breathing slowly", "Safe Cool-Down Practice"],
        ["Bouncing rapidly up and down to force fingers farther", "Unsafe Habit to Adjust"],
        ["Choosing the seated chair version of a thigh stretch for balance", "Safe Cool-Down Practice"],
        ["Staying in a position that causes sharp pinching pain", "Unsafe Habit to Adjust"],
      ],
    },
    check: {
      prompt:
        "Why is steady breathing—such as inhaling slowly through your nose and exhaling gently—built into every cool-down stretch?",
      choices: [
        "Holding your breath makes muscles twice as stretchy",
        "Steady breathing helps your muscles relax into the stretch and helps your heart rate calm down",
        "Breathing aloud lets the coach know who stretched the farthest",
      ],
      correct: 1,
    },
    reteach:
      "Use the 'Green-Yellow-Red' stretch meter to check comfort. Green means a mild, comfortable stretch where you can breathe slowly and easily talk. Yellow means tight or shaky—ease back an inch right away! Red means sharp pain, pinching, or holding your breath—come out of the stretch gently and signal your teacher for an adapted position. Remember that flexibility looks different for every body, so your comfortable green zone is your exact right spot.",
    transfer: {
      setting: "After a neighborhood walk",
      prompt:
        "After a long family walk around the lake, Sofia wants to stretch her calves and shoulders on the porch. Which routine follows safe cool-down principles?",
      choices: [
        "Hold a gentle wall or seated calf stretch and a shoulder stretch steadily with calm breaths, easing out if anything pinches",
        "Bounce quickly ten times on each ankle while holding her breath",
        "Skip breathing until both arms feel completely numb",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Coach Morales asks students to cool down two major muscle groups after circuit play. Which student demonstrates safe, self-aware stretching?",
      choices: [
        "A student competing to reach farther than their neighbor even though their back hurts",
        "A student completing two approved seated or standing stretches with steady breathing and adjusting gentler when one side feels tight",
        "A student bouncing vigorously through five stretches rapidly in a row",
      ],
      correct: 1,
      rubric: {
        what: "Holds instructor-approved stretches for multiple muscle groups with steady breathing and eases out on discomfort",
        notYet: "Bounces through stretches, holds breath, or pushes into discomfort without modifying.",
        partly: "Holds one approved stretch calmly and remembers steady breathing or comfort adjustment on a second stretch with a cue.",
        yes: "Demonstrates safe, adapted stretches for two or more muscle groups, breathes steadily, and eases back appropriately if uncomfortable.",
      },
    },
  },

  "aivo.physical-education.4.honest-self-calls": {
    materials: "student-officiated rule cards, boundary tape, agreed self-call hand/AAC signals ('My line', 'My foul'), and scenario cards",
    teach:
      "Many upper-elementary and lifelong games—like four-square, pickleball, ultimate, and small-sided basketball—rely on players officiating themselves honestly. Making an honest self-call means noticing when your own foot or wheel crossed the out-of-bounds line or when you accidentally fouled a teammate, and signaling the agreed call promptly via voice, gesture, or AAC even if nobody else saw it. Honest self-calls build real trust so games flow smoothly without endless arguments.",
    guided: {
      prompt:
        "In student-officiated four-square, Jordan stretches to save a low bounce and realizes his heel stepped cleanly across the outer boundary line, though no one else noticed. What shows honest self-officiating?",
      choices: [
        "Keep playing quietly and hope nobody asks about his foot",
        "Blame the student in Square 2 for bumping him when nobody was nearby",
        "Give the agreed 'out' signal or tap 'My line' on his AAC card and rotate fairly",
      ],
      correct: 2,
      hint: "In self-officiated games, you call your own boundary error honestly even when others missed it.",
    },
    practice: {
      prompt:
        "During a 3-on-3 non-contact passing game, Maya reaches for a pass and accidentally brushes the passer's forearm. Which action follows the honest self-call standard?",
      choices: [
        "Shout that the passer should have held the ball tighter",
        "Raise a hand or signal 'My foul' calmly so the passer restarts safely",
        "Walk to the water fountain pretending the play ended",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each self-officiated play moment to the honest player response.",
      pairs: [
        ["Your wheelchair caster rolls over the sideline tape while holding the ball", "Signal 'My out-of-bounds' and hand over possession"],
        ["You accidentally bump a defender while pivoting", "Signal 'My foul' and pause for a fair reset"],
        ["A serve clips your own paddle rim and bounces outside the box", "Call 'Out off me' honestly for the other side"],
        ["Your shoe steps over the service line before releasing the ball", "Call a foot fault and follow the group's retry rule"],
      ],
    },
    check: {
      prompt:
        "How does calling your own boundary error or foul help the whole group enjoy student-officiated games more?",
      choices: [
        "Teammates and opponents trust each other, so play spends less time arguing and more time moving",
        "It guarantees your team receives five bonus points for every mistake",
        "It removes all boundary lines from the gym floor",
      ],
      correct: 0,
    },
    reteach:
      "Think of honest self-calls like being your own fair referee for just one player—yourself! Before a game starts, check the two agreed signals on the board: one for 'Line/Out' and one for 'Foul/Contact' (spoken, signed, hand raised, or AAC button). When you notice your own error, calling it immediately takes two seconds, earns huge respect from classmates, and keeps the game rolling fairly for everyone.",
    transfer: {
      setting: "Community park pickleball",
      prompt:
        "Playing pickleball at a neighborhood park with older cousins, Theo sees his return shot bounce just outside the baseline while his cousins could not see the angle clearly. What should Theo do?",
      choices: [
        "Insist the ball landed inside so he can win the point",
        "Switch courts suddenly without mentioning the bounce",
        "Call his own ball 'out' clearly and award the fair point or side-out",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "In a two-part self-officiating check, Scenario A has the player stepping on the sideline during a catch, and Scenario B has the player making accidental contact on a steal attempt. Which player demonstrates honest self-calls in both scenarios?",
      choices: [
        "Signals their own boundary error in Scenario A and signals their own foul in Scenario B using the group's agreed voice, gesture, or AAC cue",
        "Admits the sideline step only after three teammates argue, and hides the contact in Scenario B",
        "Calls fouls on every other player while never calling any error on themselves",
      ],
      correct: 0,
      rubric: {
        what: "Identifies and signals own boundary errors and own fouls honestly in student-officiated scenarios",
        notYet: "Denies clear own boundary or contact errors or relies entirely on others to police their play.",
        partly: "Makes an honest self-call on either a line error or a foul and recognizes the second with a cue.",
        yes: "Promptly identifies own boundary and foul errors across scenarios and uses the agreed speech, gesture, or AAC signal.",
      },
    },
  },

  "aivo.physical-education.4.label-circuit-stations": {
    materials: "circuit station placards, fitness-component tags (Stamina/Endurance, Muscular Strength, Flexibility), resistance bands, and mats",
    teach:
      "A well-designed fitness circuit mixes stations that train different components of health-related fitness so your whole body benefits. Stamina (cardiorespiratory endurance) stations keep your heart and lungs working steadily—like brisk walking, continuous wheel-rolling, or seated rhythmic boxing. Muscular strength stations challenge muscles against resistance—like wall push-ups or pulling stretch bands—while flexibility stations gently lengthen muscles through calm holds like seated reaches or shoulder stretches.",
    guided: {
      prompt:
        "Station 2 on the gym circuit asks students to pull a medium resistance band steadily toward their ribs ten times (seated or standing). Which fitness-component tag belongs on Station 2?",
      choices: [
        "Flexibility",
        "Muscular strength",
        "Resting sleep recovery",
      ],
      correct: 1,
      hint: "Look at what the action asks your muscles to do—pulling against steady resistance.",
    },
    practice: {
      prompt:
        "Station 4 invites learners to keep moving continuously for two minutes at a steady, self-chosen pace by stepping up and down on a low line or doing smooth wheelchair figure-eights. Which component does Station 4 mainly build?",
      choices: [
        "Stamina (cardiorespiratory endurance)",
        "Static joint flexibility",
        "One-time maximal heavy lifting",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Tag each adapted fitness-circuit station with the main fitness component it targets.",
      pairs: [
        ["Two minutes of steady marching, jogging, or continuous wheel laps", "Stamina (cardiorespiratory endurance)"],
        ["Slow wall push-ups or seated resistance-band rows", "Muscular strength"],
        ["Holding a gentle seated hamstring and calf stretch while breathing", "Flexibility"],
        ["Pulling a weighted sled or pressing soft medicine-ball chest passes", "Muscular strength"],
      ],
    },
    check: {
      prompt:
        "Why does a balanced fitness circuit include stamina, strength, and flexibility stations rather than repeating only one type of station?",
      choices: [
        "So students only have to learn one single movement all year",
        "So every station feels identical and never changes muscle groups",
        "Because heart endurance, muscle strength, and comfortable joint range of motion each support daily movement in different ways",
      ],
      correct: 2,
    },
    reteach:
      "Ask one quick clue question at each circuit stop to pick the right tag: 'Does this keep my heart and breath pumping steadily?' -> Stamina! 'Do my arms, legs, or core push or pull firmly against resistance?' -> Muscular Strength! 'Am I holding a calm, steady lengthen-and-breathe pose?' -> Flexibility! Matching the body clue to the tag works for standing, seated, and adapted versions of every station.",
    transfer: {
      setting: "Home rainy-day circuit",
      prompt:
        "On a rainy Saturday, Jonah designs a three-stop living-room circuit: (A) two minutes of dancing to an upbeat song, (B) slow chair push-offs or band pulls, and (C) calm shoulder and back stretches. Which tags match Stops A, B, and C in order?",
      choices: [
        "Flexibility, Flexibility, Stamina",
        "Stamina, Muscular strength, Flexibility",
        "Muscular strength, Stamina, Muscular strength",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Look at three circuit stops completed by a small group: Stop 1 = steady two-minute scooter or step circuit; Stop 2 = ten slow wall push-ups or band pulls; Stop 3 = steady seated torso and ankle stretches. Which labeling set tags all three stations accurately?",
      choices: [
        "Stop 1: Flexibility; Stop 2: Stamina; Stop 3: Muscular strength",
        "Stop 1: Muscular strength; Stop 2: Flexibility; Stop 3: Stamina",
        "Stop 1: Stamina; Stop 2: Muscular strength; Stop 3: Flexibility",
      ],
      correct: 2,
      rubric: {
        what: "Completes or models three circuit stations and tags each with its primary fitness component",
        notYet: "Assigns component tags randomly without linking them to how the body works at each stop.",
        partly: "Tags two circuit stations accurately and identifies the third after reviewing the body-clue question.",
        yes: "Completes or models three adapted stations and accurately labels each as stamina, strength, or flexibility based on the action.",
      },
    },
  },

  "aivo.physical-education.4.pass-moving-partner": {
    materials: "soft foam balls or lightweight basketballs, parallel partner lane cones, target-space poly-spots, and bounce-pass visual cues",
    teach:
      "When your partner is standing still, you aim right at their chest or lap. When your partner is walking, jogging, or wheeling slowly down a lane, throwing where they ARE means the ball arrives behind them! Instead, send a 'leading pass' into the accessible open space slightly ahead of their path so the ball and your partner meet smoothly—then set your hands, lap, or catching tool ready to receive their return pass cleanly.",
    guided: {
      prompt:
        "Tessa is rolling smoothly left-to-right across the gym toward Cone 4. Where should her partner aim a gentle bounce pass so Tessa can catch it without stopping or reaching backward?",
      choices: [
        "Two steps behind Tessa near Cone 1",
        "Into the open space a step or two ahead of Tessa along her path toward Cone 4",
        "Straight up above the basketball hoop",
      ],
      correct: 1,
      hint: "Aim where Tessa is going to be when the ball arrives, not where she already was.",
    },
    practice: {
      prompt:
        "After Devon sends a leading chest pass to his slowly moving partner Kai, Kai catches it and prepares to pass back while Devon walks forward. What should Devon do right after releasing his pass?",
      choices: [
        "Keep his eyes on Kai, show ready target hands or lap space, and cushion the return pass as it arrives",
        "Turn away to tie his shoe while Kai is throwing back",
        "Keep both hands tucked tightly behind his back",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each partner-passing outcome to the adjustment that caused or fixes it.",
      pairs: [
        ["Ball arrives behind the moving partner", "Aim slightly farther ahead of their path"],
        ["Partner meets the ball smoothly without breaking stride", "Well-timed leading pass into open space"],
        ["Return pass bounces off stiff fingers", "Give slightly with hands or lap to absorb the ball"],
        ["Pass zips way out past the partner's reach", "Soften throwing force to match their steady pace"],
      ],
    },
    check: {
      prompt:
        "Why does starting this drill with a partner moving at a slow, steady walk or wheel roll make leading passes easier to learn?",
      choices: [
        "Because moving slowly guarantees nobody ever needs to aim ahead",
        "Because balls stop bouncing whenever players walk",
        "A predictable, steady pace lets the passer judge how far ahead to place the ball accurately",
      ],
      correct: 2,
    },
    reteach:
      "Set a bright yellow poly-spot two giant steps ahead of your partner in their lane and call it the 'Meeting Spot.' Practice aiming your soft chest pass, bounce pass, or floor roll directly toward that Meeting Spot as your partner glides toward it. Once both of you feel how the ball and receiver arrive at the spot together, take turns being passer and receiver so you practice both aiming ahead and cushioning the return ball.",
    transfer: {
      setting: "Park soccer-pass stroll",
      prompt:
        "In a park clearing, Aria rolls a foam soccer ball to her brother as he jogs gently across the grass from left to right. Where should Aria direct her pass?",
      choices: [
        "Slightly ahead of his right side into his forward running path",
        "Directly behind his heels so he has to spin around",
        "Straight into the picnic bench behind him",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which partner sequence demonstrates both halves of passing with a moving partner?",
      choices: [
        "Throwing directly behind the moving partner and walking away before the ball comes back",
        "Aiming a controlled pass into open space ahead of a slowly moving partner, then tracking and receiving their return pass stably",
        "Throwing as hard as possible while the partner stands motionless against the wall",
      ],
      correct: 1,
      rubric: {
        what: "Sends a leading pass ahead of a slowly moving partner and receives the return pass with stable control",
        notYet: "Consistently throws behind the partner's path or turns away without preparing for the return catch.",
        partly: "Sends a playable leading pass with a spot cue and stabilizes the return catch on a second attempt.",
        yes: "Delivers a well-placed leading pass into accessible forward space and receives the return ball with controlled hands or adapted stop.",
      },
    },
  },

  "aivo.physical-education.4.pass-to-everyone": {
    materials: "small-sided court zones, team-touch tally bracelets, accessible pass-option cards (bounce, roll, loft), and AAC team cues",
    teach:
      "A great teammate notices who has had plenty of touches and who has been waiting on the outside of the play. Inclusive play is not about lowering the fun—it is about making smart choices like passing to an open teammate who has not touched the ball yet, using a bounce or floor roll that matches their catching setup, or rotating into a helper spot so every skill level contributes meaningfully. When everyone gets touches, the whole team has more passing angles and a stronger game.",
    guided: {
      prompt:
        "In a 4-on-4 keep-away game, Eli and Marcus have traded six passes while their open teammate Priya—who plays from a walker near the left cone—has not received a single pass. What inclusive choice widens participation right away?",
      choices: [
        "Send a smooth, waist-high bounce pass to Priya in her open left-cone lane and cheer her next pass",
        "Tell Priya to stand off to the side keeping score while the boys keep passing",
        "Throw a high, hard overhead lob that sails far past Priya's reach",
      ],
      correct: 0,
      hint: "Choose an accessible pass to an open teammate who has had fewer chances.",
    },
    practice: {
      prompt:
        "A small group wants a simple rule that naturally encourages passing to every willing teammate before taking a shot at the target cone. Which team guideline works best?",
      choices: [
        "Only the tallest student is allowed to shoot or pass",
        "Every pass must be thrown backward with eyes closed",
        "Complete passes to at least three different teammates before aiming for the target cone",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Sort each teammate habit into Expands Inclusion or Leaves Teammates Out.",
      pairs: [
        ["Using a floor roll or soft bounce pass tailored to a teammate's setup", "Expands Inclusion"],
        ["Passing back and forth with only your best friend all game", "Leaves Teammates Out"],
        ["Moving to create an easy return-pass lane for a newer player", "Expands Inclusion"],
        ["Snatching the ball out of a slower-moving teammate's hands", "Leaves Teammates Out"],
      ],
    },
    check: {
      prompt:
        "After a game, Coach Lin asks Noah to name the exact action he used to bring more teammates into the round. Which explanation identifies a concrete inclusive action?",
      choices: [
        "I dribbled coast to coast by myself every time so nobody else had to work",
        "I checked who had not had a turn yet, moved into eye contact with Sam, and sent a gentle bounce pass",
        "I told everyone to pass only to me because I played last year",
      ],
      correct: 1,
    },
    reteach:
      "Try the 'Scan-Match-Share' habit whenever the ball arrives in your hands. First, Scan the whole floor instead of only looking at one friend—spot a willing teammate who has had fewer turns. Second, Match the pass style (soft bounce, chest pass, or smooth floor roll) so they can receive it comfortably. Third, Share the play by moving into a fresh open spot so they have an easy teammate to pass back to!",
    transfer: {
      setting: "Lunch-recess basketball court",
      prompt:
        "During recess shoot-around, a fourth-grader who just joined the school waits quietly along the baseline hoping to play. How can the group include them meaningfully?",
      choices: [
        "Ignore them until the bell rings because the game already started",
        "Let them only chase stray balls outside the fence",
        "Invite them onto a side, explain the pass rule clearly, and make sure they receive an early pass",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "In a modified five-minute passing game, which player demonstrates inclusive decision-making and can name the action that widened access?",
      choices: [
        "Noticing a quiet teammate in open space, delivering an accessible pass so every willing teammate gets a turn, and naming that pass choice afterward",
        "Keeping the ball strictly between the two fastest runners and congratulating themselves",
        "Forcing a teammate who asked for a brief break to catch rapid-fire throws",
      ],
      correct: 0,
      rubric: {
        what: "Chooses inclusive passing, role, or positioning actions so willing teammates take part and names the action",
        notYet: "Passes exclusively to one peer or overlooks open teammates with fewer turns.",
        partly: "Includes an additional teammate when prompted by a rotation rule and describes the choice briefly.",
        yes: "Proactively adapts pass style, spacing, or roles so every willing teammate participates and clearly identifies what widened access.",
      },
    },
  },

  "aivo.physical-education.4.practice-safe-landing": {
    materials: "thick gymnastics landing mats, visual 'motorcycle landing' and 'tuck-and-roll' cue posters, wheelchair-brake stop cards, and tabletop models",
    teach:
      "Practicing how to land and stop safely BEFORE a stumble happens protects the two areas most often bumped in falls: your head and your wrists. On a low jump onto a mat, bend your knees and hips softly like shock absorbers ('motorcycle landing') with feet shoulder-width apart. If momentum tips you onto a mat, tuck your chin toward your chest to protect your head and avoid locking straight arms out onto stiff wrists—instead roll smoothly across rounded shoulders and back, or use your instructor's taught brake-and-lean stop cue if seated or using a mobility device.",
    guided: {
      prompt:
        "During a low mat-landing station, why does the instructor teach students to bend their knees and hips softly when their feet touch the mat?",
      choices: [
        "So their knees lock stiffly like wooden poles",
        "So they fall flat forward onto outstretched palms",
        "So leg muscles absorb the landing force smoothly instead of jarring joints or pitching onto hands",
      ],
      correct: 2,
      hint: "Bent knees and hips work like springs that soak up the downward force.",
    },
    practice: {
      prompt:
        "In a pre-taught sideways mat roll drill, why do you tuck your chin gently toward your chest before rolling onto a padded mat?",
      choices: [
        "To make your shoulders stiff and flat against the floor",
        "To keep the back and sides of your head lifted and protected from hitting the mat",
        "To look straight up at the gym lights while rolling",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each pre-taught safe-landing or safe-stop cue to the body area it primarily protects.",
      pairs: [
        ["Tuck chin smoothly toward chest on a padded roll", "Protects the head"],
        ["Avoid stabbing straight, stiff arms down onto the floor", "Protects the wrists"],
        ["Bend knees and hips into a soft 'motorcycle' stance", "Protects knees, ankles, and hips"],
        ["Engage wheel brakes gradually and hold torso steady in a seated stop", "Protects head and hands from tipping forward"],
      ],
    },
    check: {
      prompt:
        "What is the biggest risk of shooting straight, rigid arms out to catch yourself on hard palms during a slip onto a mat?",
      choices: [
        "Stiff outstretched arms jam heavy impact directly into the wrists and elbows",
        "It makes the gymnastics mat slide into the hallway",
        "It keeps your chin too closely tucked to your shirt",
      ],
      correct: 0,
    },
    reteach:
      "Think of a squishy sponge versus a dry twig: when you land stiffly on locked knees or stiff wrists, force has nowhere soft to go. Practice the instructor's approved landing slowly on a thick mat—or show it with an articulated tabletop figure first: (1) Soft springs (bent knees and hips) on feet-first landings; (2) Chin tucked to protect the head; (3) Rounded arms/shoulders instead of stiff wrists if rolling onto a mat. Wheelchair and walker users practice controlled braking, weight centering, and torso bracing cues taught by the instructor.",
    transfer: {
      setting: "Playground mulch step-off",
      prompt:
        "Stepping down from a low playground platform onto woodchips, Liam lands gently with feet apart and knees bending softly into a balanced squat. What did Liam protect?",
      choices: [
        "His shoelaces from coming untied",
        "His joints, wrists, and head by absorbing impact smoothly instead of pitching forward",
        "Only his backpack straps",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "During an instructor-supervised mat check, which response accurately connects pre-taught landing cues to the body parts they protect?",
      choices: [
        "Locking knees straight protects the wrists, and tilting the head far back protects the ankles",
        "Catching full weight on stiff straight palms protects the chin",
        "Soft bent knees absorb landing force, avoiding stiff outstretched arms protects the wrists, and chin-tuck protects the head",
      ],
      correct: 2,
      rubric: {
        what: "Demonstrates or models pre-taught safe landing/stop cues and names the body areas each protects",
        notYet: "Lands with stiff locked joints or outstretched wrists and cannot identify protected body areas.",
        partly: "Demonstrates soft landing or stop form and names either head or wrist protection with one cue.",
        yes: "Performs or models instructor-approved landing/stop cues smoothly and clearly explains how they protect head, wrists, and joints.",
      },
    },
  },

  "aivo.physical-education.4.respond-minor-injury": {
    materials: "three-step injury response cards (Pause Play -> Alert Adult -> Follow Adult Direction), location maps, and AAC alert icons",
    teach:
      "When someone gets a minor injury during PE or recess—like a scraped knee, twisted ankle, or bloody nose—knowing the calm three-step routine keeps everyone safe. Step 1: Stop play right away so nobody trips near the hurt classmate. Step 2: Tell a supervising adult clearly using voice, sign, note, or AAC, including WHERE the person is and WHAT happened. Step 3: Follow ONLY the adult's specific first-aid direction—such as bringing a clean cloth or ice pack they hand you—and never move someone who may have bumped their head or neck.",
    guided: {
      prompt:
        "During an outdoor relay, Maya trips on the grass and scrapes her knee near the east bleachers. What is the very first step her group should take?",
      choices: [
        "Stop play immediately so everyone clears the area safely, and send a clear message to the supervising adult",
        "Keep running around Maya until the relay team finishes its lap",
        "Try to lift Maya up by her arms and carry her indoors without telling an adult",
      ],
      correct: 0,
      hint: "Freeze play first so nobody gets bumped, then alert the adult with exact details.",
    },
    practice: {
      prompt:
        "Sam goes to get Coach Patel after a classmate twists an ankle near the blue basketball hoop. Which message gives Coach Patel the most helpful information?",
      choices: [
        "Something bad happened outside somewhere!",
        "Coach Patel, Jordan rolled his ankle by the blue hoop—play is stopped and he is sitting on the floor",
        "Can we play dodgeball tomorrow instead?",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each injury-response action into Safe Student Role or Adult-Only Decision.",
      pairs: [
        ["Stopping the game and giving the hurt classmate calm space", "Safe Student Role"],
        ["Deciding whether medicine or medical care is needed", "Adult-Only Decision"],
        ["Holding a clean cloth or wrapped ice pack exactly as the nurse or teacher directs", "Safe Student Role"],
        ["Checking a head or neck bump and deciding when it is safe to move", "Adult-Only Decision"],
      ],
    },
    check: {
      prompt:
        "Why should a fourth-grader wait for the teacher's or nurse's direction before putting ice, ointment, or bandages on a classmate's minor injury?",
      choices: [
        "Because students are never allowed to call for help",
        "Because ice only works inside the cafeteria",
        "Because trained adults check the injury safely, use clean gloves for blood, and give exact safe directions",
      ],
      correct: 2,
    },
    reteach:
      "Remember the three-word safety script: 'Stop, Share, Follow.' Stop the game immediately with the group pause signal. Share two key facts with the nearest supervising adult (speech, AAC icon, or help card): Location + What Happened ('By the red cones, Sam scraped his elbow'). Then Follow only what that adult asks you to do—like sitting calmly with the class or handing a wrapped ice pack to the adult.",
    transfer: {
      setting: "After-school park scrimmage",
      prompt:
        "At an after-school park practice, Noah gets a nosebleed near the water bench. Coach Rivera is talking to another group thirty feet away. What should Noah's teammate do?",
      choices: [
        "Hand Noah a dirty jersey from the grass and tell him to keep playing",
        "Pause the drill, let Coach Rivera know Noah has a nosebleed by the water bench, and follow the coach's directions",
        "Tell Noah to sprint laps until the bleeding stops",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "In a simulated minor-injury drill, a fictional classmate bumps their shin on a low bench near Station 3. Which student response completes all three safety steps properly?",
      choices: [
        "Pushes the classmate back onto their feet and rubs lotion from a backpack onto the shin",
        "Stops play, tells the PE teacher via voice or AAC that a classmate bumped a shin at Station 3, and applies a wrapped ice pack only when and how the teacher directs",
        "Continues the station quietly so nobody gets in trouble for stopping early",
      ],
      correct: 1,
      rubric: {
        what: "Stops play, alerts an adult with location and event details, and follows only supplied adult first-aid directions",
        notYet: "Continues play around the hurt person or attempts undirected treatments without notifying an adult.",
        partly: "Stops play and alerts an adult, then adds exact location details or waits for adult first-aid direction when cued.",
        yes: "Promptly pauses play, clearly reports location and what happened via an accessible method, and follows only the adult's instructions.",
      },
    },
  },

  "aivo.physical-education.4.spot-stress-signals": {
    materials: "body-outline signal map, stress-clue cards (tight shoulders, fluttering stomach, clenched jaw, short temper), and support-choice cards",
    teach:
      "Stress does not start all at once—your body and behavior usually send quiet early signals first, like hunched tight shoulders, a fluttery stomachache, clenched fists, racing thoughts, or snapping quickly at small hassles. Spotting those early clues privately (remembering that feeling stressed is completely normal and never 'wrong') gives you a chance to pause and choose a helpful support—like stepping back for calm breaths, stretching your shoulders, sipping water, or checking in with a trusted adult—before overwhelm grows.",
    guided: {
      prompt:
        "In a practice story, Elena notices her shoulders creeping up toward her ears and her stomach fluttering right before her turn to serve in front of the class. What are those sensations signaling?",
      choices: [
        "She forgot how to play any sports permanently",
        "She is breaking a PE rule by feeling nervous",
        "Her body is sending early stress signals that a quick pause or support could help",
      ],
      correct: 2,
      hint: "Body clues like tight shoulders and a fluttering stomach are helpful early alarms, never mistakes.",
    },
    practice: {
      prompt:
        "During a noisy partner game, Leo realizes he just snapped sharply at his best friend over a tiny rule question and his jaw feels tight. Which combination names two early stress signals Leo is noticing?",
      choices: [
        "Irritability (short temper) and jaw tension",
        "Growing two inches taller and feeling completely rested",
        "Calm breathing and relaxed shoulders",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Sort each early stress clue into Body Signal or Behavior/Feeling Signal.",
      pairs: [
        ["Tight, hunched shoulders and clenched jaw", "Body Signal"],
        ["Snapping impatiently over small delays", "Behavior/Feeling Signal"],
        ["Butterflies or tightness in the stomach", "Body Signal"],
        ["Wanting to give up immediately when a step feels tricky", "Behavior/Feeling Signal"],
      ],
    },
    check: {
      prompt:
        "Once you notice two early stress signals during class—such as tight shoulders and growing irritability—what is the smartest moment to use a support strategy?",
      choices: [
        "Never, because noticing stress means you failed the lesson",
        "Wait until you yell at someone or feel completely overwhelmed",
        "Right when you first spot those early signals, while choosing a support still feels manageable",
      ],
      correct: 2,
    },
    reteach:
      "Think of early stress signals like the yellow dashboard light in a car—it is not scolding the driver, it is just giving helpful early notice! Look at a blank body outline card and tap or circle two spots where stress often whispers first (for example, shoulders, jaw, stomach, or a snappy tone). Right next to those two clues, place a Support Card showing what helps you early—like dropping your shoulders, taking three slow breaths, or signaling a quick quiet break.",
    transfer: {
      setting: "Before a math quiz",
      prompt:
        "Five minutes before a Friday math quiz, Marcus feels a knot in his stomach and notices he is tapping his pencil hard against the desk. How can Marcus use his early-signal check?",
      choices: [
        "Hide his pencil and decide he is terrible at math",
        "Recognize the stomach knot and tense tapping as early stress signals, unclench his shoulders, and take three slow breaths",
        "Pretend his body sends no signals until the quiz is graded",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Read this fictional check-in: 'Before our relay, Nia's hands feel clammy, her neck feels stiff, and she feels extra irritable with her team.' Which response identifies two early signals and marks a smart time to use a support?",
      choices: [
        "Identifies stiff neck and irritability as early stress signals and chooses to take a brief water/breathing check-in before the relay starts",
        "Grades Nia's stressed feeling as incorrect and tells her to hide it",
        "Waits until after the relay ends even though she feels overwhelmed right now",
      ],
      correct: 0,
      rubric: {
        what: "Identifies two early body or behavior stress signals and selects an early moment to use a support",
        notYet: "Labels stress feelings as bad or does not connect physical or behavioral cues to an early check-in.",
        partly: "Identifies one stress clue accurately and adds a second signal or support timing with a cue.",
        yes: "Accurately names two early stress signals in a fictional or private check and marks an appropriate early moment to use a support.",
      },
    },
  },

  "aivo.physical-education.4.spread-passing-lanes": {
    materials: "3-on-3 court boards, three colored player tokens, yarn strips showing passing lanes, cones, and foam balls",
    teach:
      "In a 3-on-3 practice game, the player holding the ball needs at least TWO separate passing options—like the two open arms of a triangle! If both teammates clump together on the same side of the floor, one single defender can guard both of them at once and shut down the whole offense. By spreading apart to opposite sides or staggered depths, each teammate gives the ball handler a distinct, unobstructed passing lane.",
    guided: {
      prompt:
        "Ball Handler A stands at the center cone. Teammate B is already positioned along the left sideline. Where should Teammate C move to give Ball Handler A two separate passing lanes?",
      choices: [
        "Stand two feet away from Teammate B on the exact same left sideline",
        "Move into open space along the right sideline or opposite wing to form a wide triangle",
        "Stand directly behind Ball Handler A touching their elbows",
      ],
      correct: 1,
      hint: "Picture a triangle: the ball handler is one corner, and the two teammates spread out to the other two corners.",
    },
    practice: {
      prompt:
        "Why does bunching both off-ball teammates on the same side of the court make passing harder in 3-on-3?",
      choices: [
        "It creates too many open lanes for the ball handler to pick from",
        "It prevents the ball from bouncing on the wooden floor",
        "One defender can step into that single crowded zone and block passes to both teammates at once",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each 3-on-3 team formation to the number of clear passing lanes it gives the ball handler.",
      pairs: [
        ["Teammate B on left wing and Teammate C on right wing", "Two distinct passing lanes"],
        ["Teammate B and Teammate C standing side by side on the left", "One crowded lane"],
        ["Teammate B deep right corner and Teammate C high left support", "Two distinct passing lanes"],
        ["Both teammates hiding directly behind the same central defender", "Zero clear passing lanes"],
      ],
    },
    check: {
      prompt:
        "In a seated or wheelchair 3-on-3 bounce-pass game, Teammate B rolls into the open right corner where Teammate C was already waiting. What smart spacing move should Teammate C make next?",
      choices: [
        "Stay parked beside Teammate B so both chairs touch rims",
        "Relocate to the open left wing or high support spot so the ball handler keeps two clear passing lanes",
        "Roll off the gym floor until the next class period",
      ],
      correct: 1,
    },
    reteach:
      "Grab two long pieces of yarn on a tabletop court board and tape both starting ends to the Ball Handler token. Hand the far end of Yarn 1 to Teammate B and Yarn 2 to Teammate C. If both teammates crowd together, the two yarns overlap into one skinny line! Slide Teammate C across the court until the two yarns open wide like the letter V—now you can literally see the two separate passing lanes.",
    transfer: {
      setting: "Park 3-on-3 soccer",
      prompt:
        "During a friendly 3-on-3 soccer scrimmage at the park, Maya dribbles up the middle while her teammate Carlos runs left. Where should their third teammate Jonah run?",
      choices: [
        "Spread out to the open right channel so Maya can choose either a left or right pass",
        "Sprint right into Carlos's left lane until they bump elbows",
        "Stay back by their own goalie far behind play",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "On a 3-player court model, Passer P is at bottom center, Teammate 1 is at middle-left, and Teammate 2 starts right beside Teammate 1. Which adjustment demonstrates spreading passing lanes and verifying the result?",
      choices: [
        "Moving Teammate 1 even closer to Passer P while leaving Teammate 2 on the left",
        "Removing Teammate 2 from the model so only one lane exists",
        "Relocating Teammate 2 to open middle-right space and tracing the two separate straight lines from Passer P to each teammate",
      ],
      correct: 2,
      rubric: {
        what: "Relocates out of a teammate's lane in 3-on-3 play or a model to establish and show two distinct passing lanes",
        notYet: "Remains clustered beside another teammate in the same lane without creating a separate option.",
        partly: "Moves into open space to separate from a teammate and traces the second passing lane when prompted.",
        yes: "Relocates smoothly away from a teammate's lane to form a wide passing triangle and clearly shows both open lanes.",
      },
    },
  },

  "aivo.physical-education.4.strike-long-implement": {
    materials: "batting tees, lightweight plastic bats and long-handled foam paddles, wiffle or foam balls, safety-circle floor markers, and zone cones",
    teach:
      "Striking a ball with a longer tool—like a lightweight bat or long-handled foam paddle—adds reach, which means safety checks and body alignment come first. Before every swing, check that classmates stand cleanly outside your marked safety circle. Stand or set your wheelchair side-on to the target zone with hands gripped together (or secured with an adapted strap), track the ball on the tee or controlled bounce, rotate smoothly through level contact, and finish with a controlled follow-through toward the zone—never flinging the bat.",
    guided: {
      prompt:
        "Before taking a swing off the batting tee with a lightweight bat toward the right-center cone zone, what safety and setup check must happen first?",
      choices: [
        "Swing backward wildly to warn classmates to jump out of the way",
        "Confirm everyone is outside the safety circle, set your non-dominant side toward the target zone, and focus eyes on the ball",
        "Stand directly on top of the batting tee facing away from the field",
      ],
      correct: 1,
      hint: "Check clear space first, then align side-on to your target zone.",
    },
    practice: {
      prompt:
        "When striking a foam ball off a tee with a long-handled paddle, why is a smooth level swing better than chopping straight downward at the ball?",
      choices: [
        "A level swing through the center of the ball sends it cleanly forward into the target zone instead of driving it into the ground",
        "A level swing breaks the rubber batting tee on every attempt",
        "Chopping downward sends the ball higher over the outfield fence",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each long-implement striking cue to its purpose.",
      pairs: [
        ["Check that nobody stands inside the swing safety circle", "Prevents accidental bat or paddle contact"],
        ["Set front side angled toward the marked target zone", "Directs the ball toward the intended area"],
        ["Keep eyes fixed on the ball through level contact", "Produces clean, centered strikes"],
        ["Place the bat or paddle safely down after controlled follow-through", "Protects teammates from a thrown implement"],
      ],
    },
    check: {
      prompt:
        "Devon uses a wheelchair at the tee-ball station and wants to direct a lightweight ball into the wide left target zone using a one-handed long foam paddle. Which adjustment sets him up well?",
      choices: [
        "Turn completely away from the tee so he swings blindly behind his backrest",
        "Angle his chair side-on toward the left zone, adjust tee height to a comfortable level, rotate his trunk smoothly, and follow through toward the zone",
        "Use the heaviest metal bat in the storage closet with zero space check",
      ],
      correct: 1,
    },
    reteach:
      "Use four calm words at the tee or bounce-hit station: 'Clear, Side, Level, Set-Down.' Clear: glance around the safety circle. Side: turn your lead shoulder toward the target zone like an aiming rail. Level: sweep the bat or long paddle smoothly across the middle of the ball instead of uppercutting or chopping. Set-Down: finish your controlled follow-through and place the implement neatly on the mat before moving.",
    transfer: {
      setting: "Community tee-ball field",
      prompt:
        "At a neighborhood park tee-ball game, Aria wants to hit the lightweight ball into the open gap between the green and yellow outfield cones. What should she adjust before swinging?",
      choices: [
        "Drop the bat while swinging and kick the tee over",
        "Close her eyes and swing straight downward at the tee post",
        "Align her body slightly toward the green-and-yellow gap, watch the ball cleanly, and follow through toward that target area",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which student routine fulfills both safety and directional control when striking from a tee or controlled bounce?",
      choices: [
        "Checks clear swing space, aligns side-on to the designated zone, makes level contact with an adapted bat or long paddle, follows through cleanly, and sets the tool down",
        "Swings before the catcher steps back, hits straight down into the tee base, and tosses the bat aside",
        "Turns shoulders toward the backstop while aiming for center field",
      ],
      correct: 0,
      rubric: {
        what: "Checks space, aligns side-on, and uses a level swing with controlled follow-through to send a ball toward a target zone",
        notYet: "Swings without verifying clear space or releases the bat abruptly without aiming toward the zone.",
        partly: "Checks space and makes contact off a tee or bounce, adjusting side alignment or follow-through with one cue.",
        yes: "Consistently verifies swing clearance, sets side-on alignment, strikes levelly toward the designated zone, and controls follow-through.",
      },
    },
  },

  "aivo.physical-education.4.swap-helpful-thought": {
    materials: "thought-swap flip cards (Stuck Thought -> Actionable Next-Step Phrase), task scenario cards, and AAC self-talk buttons",
    teach:
      "When a movement skill or school task feels really hard, a 'stuck thought'—like 'I'll never get this' or 'Everyone else is way better'—can make your brain want to shut down. Swapping a stuck thought does NOT mean pretending a hard task is magically easy; it means replacing it with a believable, actionable phrase that points to your very next step—like 'I can slow down and focus on my setup first' or 'I can ask for one demo and try again.' Practiced helpful phrases work whether you think them quietly, whisper them, sign them, or tap an AAC cue.",
    guided: {
      prompt:
        "After missing three paddle serves in a row during PE, Sam thinks, 'I am hopeless at paddle games and should quit.' Which replacement phrase is both believable and actionable?",
      choices: [
        "This serve feels tricky right now, so I will toss gentler and watch the center of the ball on my next try",
        "I am already the greatest champion in history and never miss",
        "Paddle games are dumb and nobody should play them",
      ],
      correct: 0,
      hint: "Pick a realistic phrase that acknowledges the challenge and names one concrete next step.",
    },
    practice: {
      prompt:
        "Why does an actionable phrase like 'Let me check step one on the board first' work better than 'I must be perfect right now' during a hard task?",
      choices: [
        "Demanding instant perfection removes all mistakes automatically",
        "Actionable phrases guarantee you finish before everyone else",
        "A realistic next-step cue lowers pressure and gives your brain a clear action you can actually try",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each stuck thought during a hard task to a believable, helpful replacement phrase.",
      pairs: [
        ["I keep messing up this cone weave—I'll never learn it.", "I can slow my pace and control one cone at a time."],
        ["Everyone is staring because I missed that pass.", "Mistakes happen in practice; I can get ready for the next pass."],
        ["This group role card has too many steps!", "I can read step one first and ask my partner if I need a check."],
        ["My arms feel shaky—I have to stop trying forever.", "I can pause for two breaths or try the adapted version next."],
      ],
    },
    check: {
      prompt:
        "During a tough climbing-wall or obstacle course challenge, Priya taps her AAC button that says, 'One step at a time—ask for a cue.' What makes Priya's phrase a strong self-talk swap?",
      choices: [
        "It replaces overwhelm with a believable, concrete action she can use immediately",
        "It tells her to ignore her feelings and pretend she is not nervous",
        "It compares her score against every other fourth-grader",
      ],
      correct: 0,
    },
    reteach:
      "Use the two-question test to check any helpful replacement phrase: (1) Do I actually believe it? (2) Does it tell me ONE concrete thing to try next? 'I am terrible' fails because it shuts doors; 'I will never miss again' fails because nobody believes it! Phrases like 'I haven't nailed this turn yet—let me look one cone ahead' pass both tests because they feel honest AND open the next step.",
    transfer: {
      setting: "Learning a new instrument",
      prompt:
        "At home, Mateo gets frustrated while practicing a tough new recorder melody and thinks, 'My fingers always mess this up.' Which swap phrase helps him take a productive next step?",
      choices: [
        "Throw the recorder under the bed and never practice again",
        "This measure is bumpy, so I can play just those four notes slowly before trying the whole song",
        "Tell myself I already played it flawlessly even though I skipped the notes",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "In a fictional scenario, Ava misses two overhand wall throws in a row and thinks, 'I can't do anything right today.' Which response replaces that stuck thought with a believable, actionable cue?",
      choices: [
        "Repeating 'I can't do anything right' louder so the coach hears",
        "Claiming 'I hit the bullseye every single time' while throwing away from the wall",
        "Swapping it for 'Two throws went high—on this throw I will turn side-on and follow through across my hip'",
      ],
      correct: 2,
      rubric: {
        what: "Replaces a stuck thought during a hard task with a believable, actionable cue via speech, sign, writing, or AAC",
        notYet: "Repeats the stuck thought or picks an unrealistic boast with no clear next action.",
        partly: "Identifies the unhelpful thought and builds an actionable replacement phrase using a cue card.",
        yes: "Independently swaps a stuck thought for a realistic, actionable next-step phrase and delivers or records it accessibly.",
      },
    },
  },

  "aivo.physical-education.4.time-food-activity": {
    materials: "afternoon practice-day timeline cards (school dismissal, snack window, practice, dinner), comfortable-snack icons, and schedule-shift cards",
    teach:
      "Matching when you eat meals and optional snacks to your activity schedule helps you arrive at practice feeling fueled and comfortable rather than hungry or overly full. A practical rule of thumb is eating a full meal about 2 to 3 hours before vigorous activity, or choosing a lighter, familiar snack—like fruit, crackers, or yogurt—about 45 to 60 minutes before practice begins. If practice moves earlier or later, checking the new clock window and picking an accessible alternate time keeps your stomach comfortable and your energy steady.",
    guided: {
      prompt:
        "Look at Maya's Tuesday schedule: School Lunch (11:45 AM), Dismissal (3:00 PM), Adaptive Swim Practice (4:15 PM), Family Dinner (6:15 PM). When is the most comfortable time for Maya to have an afternoon snack?",
      choices: [
        "Right at 4:14 PM while stepping onto the pool deck with a full heavy meal",
        "Wait with no snack from 11:45 AM until 6:15 PM even though she feels hungry",
        "Around 3:15 PM—about an hour before swim practice begins",
      ],
      correct: 2,
      hint: "Aim for a lighter snack roughly an hour before practice so it settles comfortably.",
    },
    practice: {
      prompt:
        "Why do many athletes prefer a lighter snack about an hour before active play rather than eating a huge, heavy meal five minutes before stepping onto the court?",
      choices: [
        "Heavy food right before moving makes you leap twice as high",
        "Giving food time to settle helps avoid stomach cramps while still providing steady energy",
        "Snacks only contain energy if eaten after sunset",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each practice-day time window to the meal or snack timing choice that fits comfortably.",
      pairs: [
        ["2 to 3 hours before evening soccer game", "Full balanced meal with time to digest"],
        ["About 1 hour before after-school dance practice", "Light, familiar snack (such as apple slices or pretzels)"],
        ["10 minutes before practice when feeling slightly hungry", "Very small, easy-to-settle bite or water sip if comfortable"],
        ["Within an hour after a long active practice", "Regular meal or refueling snack plus water"],
      ],
    },
    check: {
      prompt:
        "On Thursday, Coach Ramos announces that basketball practice is moving EARLIER—from 4:30 PM to 3:30 PM, right after 3:00 PM dismissal. What is a smart alternate food-timing plan for Thursday?",
      choices: [
        "Skip eating dinner altogether to make up for the schedule change",
        "Eat a giant double meal at 3:25 PM while lacing up sneakers",
        "Eat a small, easy snack at 2:30 PM (if school allows) or save the bigger snack for right after practice at 4:30 PM",
      ],
      correct: 2,
    },
    reteach:
      "Lay a practice-day clock strip flat on your desk and place a bright cone marker on Practice Start Time. Count backward one hour from that cone—that is your 'Comfort Snack Zone' for a familiar after-school snack! Count backward two to three hours for a full meal like lunch or early dinner. When practice shifts on a rainy day or game day, simply slide the cone to the new start time and pick the backup snack slot that fits what is actually available to you.",
    transfer: {
      setting: "Saturday morning tournament",
      prompt:
        "Devon's Saturday wheelchair basketball jamboree starts at 9:30 AM. His family leaves home at 8:45 AM. Which breakfast timing gives him comfortable energy for the 9:30 AM tip-off?",
      choices: [
        "Eating a familiar, comfortable breakfast around 7:45 to 8:00 AM, plus bringing a light snack and water for between games",
        "Eating zero food until 2:00 PM even though he wakes up hungry",
        "Eating two full plates of pancakes inside the gym at 9:28 AM",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Compare Schedule A (Practice at 4:30 PM) and Schedule B (Practice moved up to 3:15 PM right after school). Which plan matches food timing comfortably to BOTH schedules?",
      choices: [
        "Eat a heavy dinner at 4:25 PM on Schedule A, and skip all food and water on Schedule B",
        "Schedule A: eat a familiar snack around 3:15–3:30 PM (~1 hour ahead); Schedule B: use a small permitted pre-dismissal bite or wait for an accessible snack right after practice",
        "Schedule A and Schedule B both require eating a full dinner during warm-up drills",
      ],
      correct: 1,
      rubric: {
        what: "Matches meal and optional snack times to activity schedules using comfort and access and offers a shift alternate",
        notYet: "Places heavy meals immediately before activity or omits an alternate plan when practice time shifts.",
        partly: "Chooses a comfortable pre-practice snack slot for one schedule and adds an alternate for a shifted time with a cue.",
        yes: "Accurately pairs meals and snacks with two schedules based on comfort and availability, and provides a practical alternate when practice moves.",
      },
    },
  },

  // =========================================================================
  // GRADE 5 (15 skills)
  // =========================================================================

  "aivo.physical-education.5.adapt-game-everybody": {
    materials: "STEP adaptation cards (Space, Task, Equipment, People), modified game equipment (ramps, bells, larger soft balls), and check-in voting cards",
    teach:
      "Inclusive games do not happen by accident—fifth-grade leaders use simple rule or equipment tweaks so EVERY body in the group gets meaningful, challenging turns. You can adjust Space (wider lanes or closer target zones), Task (allowing a two-bounce option or seated bounce pass), Equipment (brighter, lighter, or larger balls, shorter paddles, or bowling ramps), or People (balanced teams and rotating helper spots). After agreeing on one adaptation and trying it in a short round, check whether it actually worked by observing touches and asking teammates through speech, thumbs, or AAC.",
    guided: {
      prompt:
        "During a 4-on-4 volleyball-style game, the heavy rubber ball drops too quickly for two seated players and a beginner to reach. Which group adaptation makes play fairer while keeping the game exciting?",
      choices: [
        "Tell those three players to sit on the bleachers and watch",
        "Switch to a lightweight beach ball and allow one bounce on the floor before each return hit",
        "Raise the net two feet higher and forbid any talking on the court",
      ],
      correct: 1,
      hint: "Look for an equipment or rule tweak that slows the ball slightly and widens reach for everyone.",
    },
    practice: {
      prompt:
        "A group agreed to widen the boundary lanes and allow floor-roll passes so a classmate using a walker can participate fully. After three minutes of play, how should the group check whether their adaptation actually helped?",
      choices: [
        "Notice if every player got meaningful touches and run a quick check-in asking everyone—via voice, thumbs, or AAC—how the tweak worked",
        "Never ask anyone for feedback so nobody suggests changing the rule",
        "Declare the adaptation successful only if the loudest player scored the most points",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each inclusive game modification to the STEP adaptation category it uses.",
      pairs: [
        ["Widen lanes and add a closer accessible scoring zone", "Space adaptation"],
        ["Allow one bounce before catching or returning the ball", "Task (rule) adaptation"],
        ["Offer a lightweight foam ball, chime ball, or tabletop ramp", "Equipment adaptation"],
        ["Switch to 3-on-3 small teams so every player gets more turns", "People adaptation"],
      ],
    },
    check: {
      prompt:
        "Why is agreeing on ONE specific adaptation and trialing it together smarter than changing six rules at once without asking the group?",
      choices: [
        "Because students are only allowed to play one game per semester",
        "Because changing six rules makes the court disappear",
        "Testing one agreed change lets everyone understand the rule clearly and observe whether that tweak genuinely improved access",
      ],
      correct: 2,
    },
    reteach:
      "Remember the three-step Inclusive Designer Loop: 'Agree -> Trial -> Check.' Step 1 (Agree): Spot one barrier together—like a narrow lane or fast ball—and pick ONE tweak everyone supports (Equipment, Space, or Rule). Step 2 (Trial): Play a short 3-minute round using that tweak. Step 3 (Check): Look at one real clue—did more people touch the ball?—and ask every player with thumbs, cards, or AAC whether to keep it or adjust again.",
    transfer: {
      setting: "Neighborhood block kickball",
      prompt:
        "At a neighborhood park kickball game with mixed ages and a friend who uses a manual wheelchair, how can the kids adapt the game so everyone gets real at-bats?",
      choices: [
        "Make the friend only keep score under the tree all afternoon",
        "Offer every player the option to kick a rolled ball, strike off a tee, or push the ball down an angled ramp toward the field",
        "Move all bases twice as far apart into tall grass",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which fifth-grade team demonstrates the complete adaptation cycle during a modified court game?",
      choices: [
        "Group agrees to add a two-bounce option and lighter ball, plays a short trial round, counts turns across all players, and uses a thumbs/AAC check-in to refine the rule",
        "One captain secretly changes the score midway without explaining why",
        "Group notices a classmate cannot reach the high target and decides to end PE early instead of trying a tweak",
      ],
      correct: 0,
      rubric: {
        what: "Agrees on an inclusive rule or equipment tweak, trials it in play, and evaluates impact with observed cues or check-ins",
        notYet: "Leaves barriers unaddressed or imposes a change without consulting teammates or checking participation impact.",
        partly: "Suggests a helpful equipment or rule modification and adds a participation check-in when prompted.",
        yes: "Collaboratively selects and trials an inclusive modification and uses observed participation cues plus accessible feedback to evaluate it.",
      },
    },
  },

  "aivo.physical-education.5.adjust-catch-height": {
    materials: "foam balls, textured grip balls, catcher mitts or scoops, partner-lane cones, and hand-position cue charts (thumbs together vs pinkies together)",
    teach:
      "In real games, passes rarely arrive straight at the center of your chest—they come high, low, or slightly wide to either side! Adjusting your catching setup smoothly keeps rallies alive: for passes above your waist, place thumbs together with fingers pointing up (forming a soft diamond window); for passes below your waist, flip pinkies together with fingers pointing down (forming a low scoop); and for wide passes, take a balanced side step, trunk lean, or angled scoop reach before cushioning the ball smoothly into a return throw.",
    guided: {
      prompt:
        "A partner's chest pass drifts higher than expected, arriving near Maya's forehead height. How should Maya position her hands to catch it safely and smoothly?",
      choices: [
        "Thumbs together with fingers pointing upward, cushioning the ball gently as it arrives",
        "Pinkies together with fingers pointing straight down toward her ankles",
        "Arms crossed flat against her stomach with fists closed",
      ],
      correct: 0,
      hint: "For catches above waist height, thumbs touch near the center and fingers spread upward.",
    },
    practice: {
      prompt:
        "During a seated or standing partner drill, a bounce pass arrives low near knee height. Which catching position matches a low pass?",
      choices: [
        "Keep hands raised high above your eyebrows and hope the ball climbs",
        "Slap downward at the ball with rigid palms",
        "Rotate pinkies together with fingers angled downward (or lower a scoop/lap funnel) and give smoothly with the catch",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each incoming pass location to the controlled receiving adjustment it requires.",
      pairs: [
        ["Pass arrives near shoulder or head height", "Thumbs together, fingers pointing upward"],
        ["Pass arrives below waist or near knees", "Pinkies together, fingers pointing downward"],
        ["Pass drifts two feet to your right side", "Side step or controlled trunk/chair angle toward the right before reaching"],
        ["Ball contacts hands or catch scoop", "Pull gently inward to absorb force before throwing back"],
      ],
    },
    check: {
      prompt:
        "A pass travels wide to Eli's left side during a wheelchair partner drill. Why is angling his torso or rolling slightly left better than keeping his chest frozen and stretching one fingertip?",
      choices: [
        "Moving his body or equipment closer behind the ball gives a two-hand or stable scoop catch instead of a risky tip",
        "Rules forbid moving your torso during any passing drill",
        "Touching the ball with one fingertip always launches a perfect return pass",
      ],
      correct: 1,
    },
    reteach:
      "Try the three-signal Catch Code before catching a single ball: High = Thumbs Kiss (hands up like a diamond frame); Low = Pinkies Kiss (hands low like a basket); Wide = Shift First, Then Frame (step, lean, or angle your scoop behind the ball's path). As soon as the ball lands softly in your hands or scoop, bring it cleanly to your throwing pocket, turn side-on, and send a balanced return pass back to your partner.",
    transfer: {
      setting: "Outfield catch with friends",
      prompt:
        "Playing catch on a grassy park field, Nora sees a gust of wind carry her friend's toss low and slightly to her right. What adjustment helps her make a clean catch?",
      choices: [
        "Take a quick balanced step right, drop her hands into a pinkies-together low scoop, cushion the ball, and step cleanly into her return throw",
        "Stay planted on her original spot with thumbs locked high above her head",
        "Jump straight upward so the low ball passes underneath her shoes",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "In a three-pass evaluation—one high, one low, and one wide—followed by a return throw, which student demonstrates full-body catching and throwing adaptability?",
      choices: [
        "Uses the exact same stiff chest-level hands for all three heights and flicks the return throw with only one wrist",
        "Catches the high pass cleanly, lets the low and wide passes roll past without moving, and tosses backward",
        "Frames thumbs-together high, switches to pinkies-together or low scoop down low, shifts body/chair behind the wide pass, and delivers a controlled return pass",
      ],
      correct: 2,
      rubric: {
        what: "Adjusts hand, body, or equipment position smoothly for high, low, and wide passes and sends a controlled return throw",
        notYet: "Holds one fixed hand or body position regardless of pass height or width without shifting behind the ball.",
        partly: "Adjusts accurately for two of three pass angles and refines the third height or return form with one cue.",
        yes: "Adapts hand/equipment setup and body alignment smoothly across high, low, and wide passes and completes a balanced return throw.",
      },
    },
  },

  "aivo.physical-education.5.combine-skills-game": {
    materials: "3-on-3 small-sided court cones, basketballs or foam soccer balls, team pinnies, and transition sequence cards (Dribble -> Pass -> Move to Receive)",
    teach:
      "In fifth-grade small-sided games, ball skills stop living in separate drill boxes—you link them smoothly into one connected flow: receive under control, take a purposeful short dribble into open space, deliver a playable pass to a teammate, and IMMEDIATELY relocate into a fresh open lane to receive the return pass! Pausing awkwardly after your pass—often called 'pass and admire'—leaves your teammate trapped with fewer options. Connecting dribble, pass, and follow-up movement keeps your entire team flowing down the court.",
    guided: {
      prompt:
        "In a 3-on-3 basketball game, Carlos dribbles twice past a cone, makes a crisp chest pass to Aria on the right wing, and then freezes flat-footed watching her. What missing link completes the combined game sequence?",
      choices: [
        "Ask the referee to stop the clock after every pass",
        "Sprint directly into Aria's space to take the ball back",
        "Move smoothly into an open lane after passing so Aria has a clean target for a return pass",
      ],
      correct: 2,
      hint: "Think 'Dribble -> Pass -> Move to Receive'—your job keeps going right after the ball leaves your hands.",
    },
    practice: {
      prompt:
        "During a modified wheelchair or floor-soccer scrimmage, Sam receives a clean pass while closely guarded on the left sideline. Which three-part sequence connects his skills effectively?",
      choices: [
        "Kick the ball randomly out of bounds as soon as it touches his foot",
        "Control the ball, take two controlled dribbles/pushes into open center space, pass to an open teammate, and angle forward to receive a return pass",
        "Dribble continuously around all six players for three minutes without ever looking for a teammate",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Put each small-sided game decision in order by matching the moment to the skill link that keeps play moving.",
      pairs: [
        ["Ball arrives from a teammate while defender approaches", "Receive with soft control and glance up"],
        ["Open lane opens two steps ahead of you", "Short, purposeful dribble to gain space"],
        ["Teammate cuts clear on the opposite wing", "Deliver a playable pass ahead of their path"],
        ["Just released the ball to your teammate", "Move into a new open spot to receive next"],
      ],
    },
    check: {
      prompt:
        "Why is taking only TWO or THREE controlled dribbles before passing often more effective in small-sided games than dribbling endlessly across the entire floor?",
      choices: [
        "Short, purposeful dribbles improve your passing angle while keeping teammates active and moving together",
        "Dribbling more than three times is illegal in every sport on Earth",
        "Teammates are not allowed to move while someone is dribbling",
      ],
      correct: 0,
    },
    reteach:
      "Call the three-beat game rhythm aloud in slow motion first: 'Tap-Tap, Send, Slide!' 'Tap-Tap' = two soft, controlled dribbles or wheel-and-bounce touches to open an angle. 'Send' = one clean pass to an open partner. 'Slide' = move right away to a brand-new cone or empty gap with ready hands or catching setup to welcome the next pass back. Practice that three-beat chain with two classmates at a walking or steady rolling pace before playing live 3-on-3.",
    transfer: {
      setting: "Community youth futsal",
      prompt:
        "Playing small-sided indoor soccer at the recreation center, Mei receives a pass near midfield, takes two controlled inside-foot touches past a cone, passes wide to Ben, and runs into the open central gap. What skill combination did Mei demonstrate?",
      choices: [
        "Standing still on defense waiting for a throw-in",
        "Refusing to pass until reaching the goal line alone",
        "Seamlessly linking receiving, controlled dribbling, passing, and relocating for a return pass",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Coach Ellis watches a 3-on-3 possession round to check skill combination. Which player best links dribbling, passing, and receiving in live modified play?",
      choices: [
        "Drops the pass, chases it out of bounds, and stands on the sideline watching teammates play",
        "Maintains ball control through a short dribble into space, sends a playable pass to a teammate, and promptly relocates to receive the return or next pass",
        "Passes the ball without looking and keeps eyes fixed on their own shoes for the rest of the round",
      ],
      correct: 1,
      rubric: {
        what: "Combines controlled dribbling, accurate passing, and active movement to receive in small-sided modified play",
        notYet: "Treats dribbling, passing, and catching as disconnected stops or stays stationary after passing.",
        partly: "Connects two of the three skills smoothly and remembers to relocate for a return pass with one cue.",
        yes: "Retains control through a short dribble, delivers a playable pass, and smoothly moves to receive a return or follow-up pass in modified play.",
      },
    },
  },

  "aivo.physical-education.5.compare-two-labels": {
    materials: "paired Nutrition Facts cards (cereals, yogurts, crackers, soups), serving-size scaling strips, highlighters, and comparison charts",
    stimulus:
      "FAIR LABEL COMPARISON RULE — Always check 'Serving size' FIRST before comparing Sugar, Sodium, or Fiber across two products! If Product A lists 1 cup and Product B lists 1/2 cup, double Product B's nutrient numbers so you compare equal 1-cup amounts.",
    teach:
      "Comparing two similar packaged foods—like two cereals or two boxes of crackers—takes one critical math check BEFORE you look at sugar, sodium, or fiber: Do both labels list the SAME serving size? If Product A uses a 1-cup serving and Product B uses a 1/2-cup serving, comparing raw numbers directly is unfair because one label is measuring twice as much food! Scaling both labels to equal quantities lets you make an honest, accurate comparison of sugar, sodium, and fiber without judging any food as 'bad.'",
    guided: {
      prompt:
        "Compare two oat cereals for 1 full cup of each. Oat Crunch (Serving size: 1 cup) has 6 g sugar, 140 mg sodium, and 5 g fiber. Honey Rings (Serving size: 1/2 cup) has 5 g sugar, 100 mg sodium, and 2 g fiber. When scaled to 1 full cup of BOTH cereals, which statement is accurate?",
      choices: [
        "Per 1 cup, Oat Crunch has less sugar (6 g vs 10 g), less sodium (140 mg vs 200 mg), and more fiber (5 g vs 4 g)",
        "Honey Rings has less sugar per cup because 5 is smaller than 6",
        "Both cereals have the exact same sodium per cup at 140 mg",
      ],
      correct: 0,
      hint: "Double every Honey Rings number (1/2 cup x 2 = 1 cup) before comparing against Oat Crunch.",
    },
    practice: {
      prompt:
        "Two yogurt tubs share the exact same serving size (1 cup / 240 g). Tub A has 8 g added sugar, 85 mg sodium, and 0 g fiber. Tub B has 14 g added sugar, 85 mg sodium, and 2 g fiber. Which comparison accurately reads all three nutrients?",
      choices: [
        "Tub A has higher sodium and higher fiber than Tub B",
        "For equal 1-cup servings, both have identical sodium (85 mg), Tub A has 6 g less added sugar, and Tub B has 2 g more fiber",
        "You must triple Tub B's numbers even though both tubs already use 1 cup",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each pair of label serving sizes to the exact math step needed for a fair comparison.",
      pairs: [
        ["Product A: 1 cup | Product B: 1 cup", "Compare nutrient numbers directly as printed"],
        ["Product A: 1 cup | Product B: 1/2 cup", "Double Product B's numbers to compare 1 full cup"],
        ["Product A: 28 g | Product B: 14 g", "Double Product B's numbers to compare 28 g"],
        ["Product A: 1/2 cup | Product B: 1/2 cup", "Compare nutrient numbers directly as printed"],
      ],
    },
    check: {
      prompt:
        "Granola Bar X (Serving size: 40 g) lists 7 g sugar, 110 mg sodium, and 4 g fiber. Granola Bites Y (Serving size: 20 g) lists 4 g sugar, 70 mg sodium, and 1 g fiber. On an equal 40 g basis, how do their fiber amounts compare?",
      choices: [
        "Granola Bites Y has 3 g more fiber per 40 g",
        "Both products have identical fiber at 4 g per 40 g",
        "Granola Bar X has 4 g fiber compared to 2 g fiber in 40 g of Granola Bites Y (2 g more fiber)",
      ],
      correct: 2,
    },
    reteach:
      "Picture placing two snacks on a balance scale: you would never compare one whole apple to half a banana and call the banana smaller! Circle the serving-size lines on both Nutrition Facts cards first. If they match (like 1 cup and 1 cup), jump straight to comparing sugar, sodium, and fiber. If one serving is half as big (like 1/2 cup vs 1 cup or 14 g vs 28 g), multiply the half-size label's sugar, sodium, and fiber by 2 on a scrap strip—then compare side by side cleanly.",
    transfer: {
      setting: "Family pantry soup check",
      prompt:
        "At home, Elena checks two tomato soups for lunch. Brand 1 (Serving size: 1/2 cup) has 360 mg sodium, 5 g sugar, and 3 g fiber. Brand 2 (Serving size: 1 cup) has 480 mg sodium, 6 g sugar, and 4 g fiber. If Elena eats 1 full cup, which brand actually has LESS sodium?",
      choices: [
        "Brand 2 has less sodium per cup (480 mg compared to Brand 1's 720 mg when doubled to 1 cup)",
        "Brand 1 has less sodium per cup because 360 mg is printed on its can",
        "Both soups have exactly 480 mg sodium per cup",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Compare Cracker A (Serving size: 28 g -> 160 mg sodium, 3 g fiber, 1 g sugar) and Cracker B (Serving size: 14 g -> 110 mg sodium, 1 g fiber, 1 g sugar). Which statement gives a valid equal-quantity comparison across all three nutrients?",
      choices: [
        "Cracker B has lower sodium per 28 g because 110 is less than 160",
        "Per equal 28 g serving (doubling Cracker B to 220 mg sodium, 2 g fiber, 2 g sugar), Cracker A has less sodium, more fiber, and less sugar",
        "Cracker A and Cracker B have identical sugar and sodium per 28 g",
      ],
      correct: 1,
      rubric: {
        what: "Checks serving-size equivalence on two food labels and accurately compares sugar, sodium, and fiber for equal quantities",
        notYet: "Compares raw nutrient numbers across unequal serving sizes without noticing or adjusting the serving mismatch.",
        partly: "Notices unequal serving sizes and accurately scales one or two nutrients with a calculation reminder.",
        yes: "Marks sugar, sodium, and fiber on both labels, checks serving equivalence, scales accurately when needed, and states a valid comparison.",
      },
    },
  },

  "aivo.physical-education.5.map-support-network": {
    materials: "concentric support-network map templates (Peers, School Adults, Home/Community Adults), problem-type cards, and backup-star stickers",
    teach:
      "Different kinds of problems call for different kinds of helpers—that is why building a personal support network map is so useful in fifth grade. Trusted peers (like a kind friend or study partner) can help with everyday school hiccups like borrowing notes or inviting you into a game, while trusted adults (parents, caregivers, counselors, teachers, coaches, or school nurses) are essential for safety worries, health concerns, bullying, or heavy stress. Adding a BACKUP adult for serious concerns guarantees you still have a clear next step if your first adult is busy or unavailable.",
    guided: {
      prompt:
        "In a fictional support map, Jamal has three different needs: (1) forgot which page math homework is on, (2) keeps getting cyberbullied in a group chat, and (3) scraped his elbow during recess. Which mapping pairs each need with an appropriate helper?",
      choices: [
        "Ask a classmate about all three and never tell any adults",
        "Ask a stranger online about the scraped elbow and tell nobody about cyberbullying",
        "Classmate for the homework page; trusted parent/caregiver or school counselor (with principal/teacher as backup) for cyberbullying; recess teacher or school nurse for the elbow",
      ],
      correct: 2,
      hint: "Peers fit everyday school questions; trusted adults (plus a backup) handle health and safety problems.",
    },
    practice: {
      prompt:
        "Why is marking a BACKUP trusted adult on your support map smart for a worry like persistent teasing or feeling overwhelmed?",
      choices: [
        "If your first trusted adult is absent, in a meeting, or away from school, you immediately know a second safe adult to turn to",
        "Because your first trusted adult is only allowed to answer one question per year",
        "So you can test which adult guesses your secret without telling them",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each fifth-grade challenge to the best first helper role on a support network map.",
      pairs: [
        ["Need a partner to practice basketball bounce passes at recess", "Trusted peer or teammate"],
        ["Feeling dizzy and warm during outdoor track practice", "PE teacher or school nurse"],
        ["Ongoing mean messages from someone after school", "Parent/caregiver or school counselor (with backup adult)"],
        ["Confused about two steps on a science lab worksheet", "Classroom teacher or lab partner"],
      ],
    },
    check: {
      prompt:
        "Maya tells her best friend about a serious safety threat she overheard on the bus, and her friend does not know what to do. What does Maya's support map remind her to do next?",
      choices: [
        "Keep it strictly between friends because she already told one person",
        "Bring a serious safety concern directly to a trusted adult role—such as a parent, bus supervisor, teacher, or counselor—right away",
        "Post the rumor publicly online to ask everyone's opinion",
      ],
      correct: 1,
    },
    reteach:
      "Draw three simple rings on your support-map card like a target: Ring 1 = Helpful Peers (great for homework reminders, recess invites, and friendly encouragement). Ring 2 = School Trusted Adults (teachers, counselor, nurse, coach). Ring 3 = Home & Community Trusted Adults (parents, caregivers, relatives, club leaders). Place a gold star beside TWO adults on Rings 2 and 3—your Go-To Adult and your Backup Adult—for any health, safety, or big-worry problem.",
    transfer: {
      setting: "Summer sports camp",
      prompt:
        "At a weeklong summer day camp where his regular school counselor is not present, Owen feels very homesick and worried about a rough camper in his cabin. How does Owen apply support-network mapping in a new setting?",
      choices: [
        "Wait quietly all week without speaking to anyone because his school counselor is at home",
        "Ask only another ten-year-old camper to fix the cabin conflict alone",
        "Identify his cabin counselor as his primary camp adult and the camp director or camp nurse as his backup adult, and talk to one of them",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Look at Sofia's completed support map for three scenarios: (A) Missed a class note -> Classmate; (B) Twisted wrist at practice -> Coach (backup: School Nurse); (C) Ongoing worry about friendship exclusion -> School Counselor (backup: Parent/Caregiver). How well does Sofia's map meet the goal?",
      choices: [
        "It matches three distinct needs to appropriate peer and trusted-adult roles and clearly marks a backup adult for key concerns",
        "It mistakenly puts adults on the map when fifth-graders should handle every problem alone",
        "It assigns the school nurse to share missed class notes instead of helping with injuries",
      ],
      correct: 0,
      rubric: {
        what: "Maps at least three distinct needs to appropriate peer and trusted-adult roles and designates a backup adult",
        notYet: "Assigns safety or health problems exclusively to peers or leaves out backup trusted adults.",
        partly: "Matches needs to peers and adults accurately and adds a backup adult role when prompted.",
        yes: "Accurately maps three or more distinct problem types across peer and trusted-adult roles and marks a clear backup adult.",
      },
    },
  },

  "aivo.physical-education.5.plan-day-menu": {
    materials: "five-food-group checklist cards (Fruits, Vegetables, Grains, Protein foods, Dairy/Calcium alternatives), cultural/familiar food cards, and swap cards",
    teach:
      "Planning a full day of meals and snacks starts with foods you actually enjoy and have access to at home or school—like rice and beans, oatmeal, tortillas, stir-fry vegetables, fruit, yogurt, tofu, chicken, or nut-free seed butter! Looking across breakfast, lunch, snacks, and dinner as a whole day (rather than stressing over one single plate) lets you check whether all five taught food groups appear somewhere during the day. Including one practical swap for an ingredient—like swapping berries for a banana or dairy milk for calcium-fortified soy milk—keeps your menu flexible for allergies, budgets, and pantry stock.",
    guided: {
      prompt:
        "Review Devon's draft one-day menu: Breakfast = oatmeal with banana and calcium-fortified soy milk; Lunch = turkey-and-cheese sandwich on whole-wheat bread with apple slices; Snack = pretzels; Dinner = baked chicken and brown rice. Which food group is currently missing across Devon's whole day?",
      choices: [
        "Grains",
        "Vegetables",
        "Protein foods",
      ],
      correct: 1,
      hint: "Check each group: Fruits (banana, apple), Grains (oatmeal, bread, rice), Protein (turkey, chicken), Dairy/Calcium (soy milk, cheese)...",
    },
    practice: {
      prompt:
        "Aria wants to add a vegetable she genuinely likes to her menu and also plan an accessible backup in case the kitchen runs out. Which addition best fits this goal?",
      choices: [
        "Force herself to list raw kale she hates with zero backup option",
        "Remove fruit from breakfast so she does not have to add vegetables",
        "Add roasted carrots with dinner, with frozen peas or cucumber slices listed as an easy available substitute",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each familiar everyday food to the food group it contributes to a one-day menu.",
      pairs: [
        ["Black beans, tofu, eggs, or grilled fish", "Protein foods"],
        ["Brown rice, corn tortillas, whole-wheat pita, or oats", "Grains"],
        ["Broccoli florets, spinach, bell peppers, or roasted sweet potato", "Vegetables"],
        ["Plain yogurt, cheese, or calcium-fortified oat/soy milk", "Dairy or calcium-rich alternative"],
      ],
    },
    check: {
      prompt:
        "Why is checking food groups across an ENTIRE day of meals and snacks—using familiar cultural and family foods—more helpful than demanding all five groups in one snack?",
      choices: [
        "It makes balanced eating practical, respectful of family traditions and allergies, and easy to adjust across meals",
        "Because snacks are forbidden from containing fruits or grains",
        "Because every single family must eat the exact same dinner menu",
      ],
      correct: 0,
    },
    reteach:
      "Think of a one-day menu like a five-color stamp card: Red (Fruit), Green (Vegetables), Tan (Grains), Purple (Protein), and Blue (Dairy or Calcium Alternative). Fill in breakfast, lunch, snack, and dinner using foods your family actually cooks and enjoys, placing each color stamp as you go. Look at the bottom of your card—if one color has zero stamps, tuck one enjoyable item from that group into a meal or snack, and write one easy pantry substitute beside any item!",
    transfer: {
      setting: "School-cafeteria & home day",
      prompt:
        "On Wednesday, Leo eats school lunch (bean-and-cheese burrito, corn, orange slices, milk) after having toast with sunflower-seed butter for breakfast. What familiar dinner and snack choices keep all five groups represented comfortably?",
      choices: [
        "Skip dinner completely because lunch already included beans and corn",
        "Have apple slices for snack and a favorite family dinner like chicken-and-broccoli noodles (swapping green beans if broccoli is out)",
        "Eat only plain white crackers for both snack and dinner",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Inspect Priya's full-day plan: Breakfast = dal and flatbread with yogurt (or fortified soy yogurt substitute); Lunch = veggie-and-hummus wrap with grapes; Snack = mango slices; Dinner = lentil soup, spinach, and rice. How well does Priya's plan fulfill the day-menu criteria?",
      choices: [
        "It leaves out protein and grains completely",
        "It uses cultural foods, so it cannot count toward the five groups",
        "It includes enjoyable, familiar foods covering all five groups across the day and names an accessible substitute",
      ],
      correct: 2,
      rubric: {
        what: "Plans a one-day menu of familiar enjoyed foods spanning all taught food groups with an available substitute",
        notYet: "Omits two or more food groups across the day or excludes an accessible substitute item.",
        partly: "Covers four groups with familiar foods and adds the missing group or substitute item with a checklist cue.",
        yes: "Builds a complete, pressure-free one-day menu covering all taught food groups using enjoyable foods plus a practical substitute.",
      },
    },
  },

  "aivo.physical-education.5.rate-intensity-talk-test": {
    materials: "1–4 Effort & Talk-Test Scale cards (Level 1 Rest, Level 2 Light, Level 3 Moderate, Level 4 Vigorous), activity scenario cards, and AAC scale strips",
    stimulus:
      "TALK-TEST EFFORT SCALE — Level 1 (Rest/Very Easy): breathing completely calm. Level 2 (Light): can sing or chat easily. Level 3 (Moderate): can talk in full sentences, too breathless to sing. Level 4 (Vigorous): can say only a few short words before pausing for a breath.",
    teach:
      "Checking activity intensity with the Talk Test (or an adapted 1–4 effort/breathing scale for AAC or non-speaking learners) lets you judge how hard an activity feels to YOUR body right now. Light activity lets you chat or sing comfortably; moderate activity lets you speak a full sentence but not sing; vigorous activity leaves you speaking only a few words between deeper breaths. Importantly, two classmates doing the exact same circuit can honestly give different intensity ratings—because sleep, weather, hill incline, disability/mobility setup, or personal pace all affect how hard movement feels.",
    guided: {
      prompt:
        "During a brisk gym walk (or steady wheelchair loop), Maya can speak a full sentence to her partner clearly, yet she notices she is breathing too deeply to sing a song. Which Talk-Test intensity level matches Maya's effort?",
      choices: [
        "Level 3 — Moderate intensity",
        "Level 1 — Resting",
        "Level 4 — Vigorous intensity",
      ],
      correct: 0,
      hint: "Talking in full sentences without being able to sing is the signature clue for Moderate intensity.",
    },
    practice: {
      prompt:
        "Sort these three accessible PE activities from lowest to highest typical intensity for a student: (X) Gentle seated stretching while chatting effortlessly, (Y) Brisk hallway lap where full sentences are comfortable but singing is not, (Z) Fast continuous shuttle pushes or jogging where only two or three words come out between breaths.",
      choices: [
        "Z (lowest) -> Y (middle) -> X (highest)",
        "Y (lowest) -> X (middle) -> Z (highest)",
        "X (Light) -> Y (Moderate) -> Z (Vigorous)",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each breathing or speaking clue during movement to its intensity level on the Talk-Test Scale.",
      pairs: [
        ["Can sing a favorite chorus comfortably while moving", "Light intensity (Level 2)"],
        ["Can say a full sentence clearly, too breathless to sing", "Moderate intensity (Level 3)"],
        ["Can say only two or three words before taking a deep breath", "Vigorous intensity (Level 4)"],
        ["Sitting quietly reading instructions with calm breaths", "Rest / Very Easy (Level 1)"],
      ],
    },
    check: {
      prompt:
        "After the exact same three-minute cone circuit, Jordan rates it Moderate (Level 3) while his friend Carlos—who slept poorly last night and pushed up a sloped ramp—rates it Vigorous (Level 4). What explains their different ratings?",
      choices: [
        "One of them must be lying because every human body rates every drill identically",
        "Intensity reflects personal effort, which varies naturally with sleep, terrain, pace, heat, and each person's body",
        "Jordan forgot how to count from 1 to 4",
      ],
      correct: 1,
    },
    reteach:
      "Think of your effort scale like a volume dial on a speaker from 1 to 4, tuned strictly to YOUR own breath and body—never copied from a neighbor! If you use AAC or prefer non-verbal cues, check your breathing depth and chest work instead of speaking aloud: calm easy breaths = Light; deeper steady rhythmic breaths = Moderate; strong deep breaths needing pauses = Vigorous. Rate three different moves, arrange them from calmest to hardest, and remember two honest people can legitimately land on different numbers.",
    transfer: {
      setting: "Family neighborhood hill walk",
      prompt:
        "Walking or rolling with family along a flat park loop feels Light (easy singing), then turning up a steep sunny hill makes Eli pause every few words for a deep breath. How did Eli's intensity change?",
      choices: [
        "It dropped from Vigorous down to Resting on the steep hill",
        "It shifted from Light on the flat path up toward Vigorous on the steep sunny hill",
        "It stayed identical because the distance was the same",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "After three stations—gentle wrist/shoulder mobility (Level 2), steady rhythmic step-or-wheel laps (Level 3), and upbeat shadow-boxing intervals (Level 4)—which explanation covers BOTH accurate sorting and individual variation?",
      choices: [
        "Orders mobility (Light) < laps (Moderate) < intervals (Vigorous), and explains ratings can differ between classmates due to pace, rest, temperature, or body differences",
        "Ranks all three stations as Resting and insists every student must record the same number",
        "Orders intervals as Light because boxing uses arms instead of legs",
      ],
      correct: 0,
      rubric: {
        what: "Rates and orders three activities using the talk test or effort scale and explains why ratings differ across individuals",
        notYet: "Matches talk/effort cues inaccurately or assumes every person experiences identical intensity on the same task.",
        partly: "Sorts three activities accurately by intensity and identifies one reason for individual variation when cued.",
        yes: "Uses the talk test or adapted effort scale to rate and order three activities and explains realistic reasons why ratings differ between people.",
      },
    },
  },

  "aivo.physical-education.5.read-play-position": {
    materials: "court and field positioning diagrams (kickball/softball outfield, badminton/volleyball court, 3-on-3 defense), player magnets, and ball-cue arrows",
    teach:
      "Smart fielders and court players do not wait until AFTER the ball is hit or thrown to figure out where to stand—they read visual cues BEFORE the play starts! Look at three concrete clues: where the striker's shoulders or racket face point, how hard or far the player usually sends the ball, and where teammates are already covering space. Moving a few steps or rolling your chair into the likely landing zone ahead of time makes catching, fielding, or defending smoother without frantic chasing.",
    guided: {
      prompt:
        "In a tee-ball diagram, a right-handed batter sets up angled clearly toward the open left-field gap, while two teammates already cover right field tightly. Where is the smartest pre-play starting spot for the third fielder?",
      choices: [
        "Squeezed elbow-to-elbow between the two right fielders",
        "Standing directly behind the batter outside the foul line",
        "Shifted into open left-center field where the batter's body angle points and coverage is open",
      ],
      correct: 2,
      hint: "Combine the batter's aiming angle with where open grass needs coverage.",
    },
    practice: {
      prompt:
        "In a 2-on-2 cooperative paddle-net game, your opponent lines up near the back baseline for a long high serve while your partner covers the front right box. Which pre-play cue helps you choose your starting position?",
      choices: [
        "Stand right behind your partner in the front right box leaving the back court empty",
        "Position slightly deeper toward the open back-left zone to balance coverage for a long serve",
        "Turn sideways facing the gym wall until the ball bounces twice",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each pre-play visual cue to the smart starting-position adjustment it supports.",
      pairs: [
        ["Striker turns shoulders squarely toward left field", "Shift a few steps or wheel lengths toward left field"],
        ["Server stands very close to the net holding a soft drop grip", "Move slightly closer to the front service line"],
        ["All teammates drifted left, leaving the right lane wide open", "Balance court coverage by starting in the right lane"],
        ["Passer's eyes and chest point directly toward the corner cutter", "Position slightly shaded toward that corner passing lane"],
      ],
    },
    check: {
      prompt:
        "Why is naming the exact ball or player cue—such as 'the kicker lined up angled right'—helpful when practicing pre-play positioning?",
      choices: [
        "It trains you to read repeatable game clues rather than guessing randomly where to stand",
        "It allows fielders to catch the ball before the kicker touches it",
        "It tells the scorekeeper to award extra runs before the play begins",
      ],
      correct: 0,
    },
    reteach:
      "Use the 'Two-Check Radar' before every play begins: Check 1—Look at the Ball Sender (which way are their hips, shoulders, paddle face, or eyes pointing?). Check 2—Look at Your Teammates (which big open slice of court or field has nobody guarding it yet?). Move smoothly—on foot, with a walker, or by wheelchair—into the spot where those two clues overlap, and be ready to point to the clue that guided your choice!",
    transfer: {
      setting: "Recess four-square and kickball",
      prompt:
        "During recess kickball, Ava notices the next kicker always kicks soft grounders down the third-base line, and nobody is standing near third base. What pre-play adjustment makes sense?",
      choices: [
        "Move in closer toward the third-base lane before the pitch rolls in, citing the kicker's usual direction and open gap",
        "Walk far back to the deep right-field fence because it looks shady",
        "Sit down behind home plate until the ball stops rolling",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "On two play diagrams—Diagram 1 (right-angled striker with empty right-center gap) and Diagram 2 (front-court server aiming short over a low net)—which student shows strong pre-play reading?",
      choices: [
        "Stands in the exact same deep corner for both diagrams without looking at the server or striker",
        "Moves directly behind the striker in Diagram 1 and stands behind the net post in Diagram 2",
        "Selects right-center in Diagram 1 (citing striker angle and open gap) and steps closer to the front zone in Diagram 2 (citing short-serve cue)",
      ],
      correct: 2,
      rubric: {
        what: "Selects appropriate pre-play starting positions across modified diagrams and cites supporting ball or player cues",
        notYet: "Chooses starting spots randomly or clusters on top of teammates without referencing play cues.",
        partly: "Chooses a sensible starting spot on one diagram and cites the supporting player or ball cue when prompted.",
        yes: "Accurately selects and demonstrates starting positions across two play setups and clearly cites the ball or player cue behind each.",
      },
    },
  },

  "aivo.physical-education.5.select-force-path": {
    materials: "target hoops at near/mid/far distances, low barrier net or foam hurdle, lightweight balls/beanbags, and flight-path arc cards (Soft Drop, Flat Drive, High Lob)",
    teach:
      "Sending a ball accurately to different targets means matching BOTH force (how gently or firmly you send it) AND flight path (high arc, flatter straight path, or soft drop) to the target's distance and obstacles. A close hoop right over a low line calls for a gentle 'soft drop'; a wide-open mid-range wall target fits a steady, medium-force 'flat drive'; and a deep target sitting behind a tall barrier or defender requires a lofted 'high lob.' Checking where your first attempt lands gives instant evidence to tweak force or arc on the next try.",
    guided: {
      prompt:
        "Target Hoop 1 sits just four feet past a low gym line with empty floor behind it. If you fire a hard, flat drive, the ball will skip right out of bounds. Which force and flight path best fits Target Hoop 1?",
      choices: [
        "A maximum-power flat drive aimed at the far wall",
        "A light-force soft drop with a gentle arc so the ball settles inside the near hoop",
        "A towering ceiling lob aimed straight backward",
      ],
      correct: 1,
      hint: "Close targets need light force and a gentle drop so the ball stops inside the zone.",
    },
    practice: {
      prompt:
        "Target Zone 3 is a deep mat placed behind a tall five-foot volleyball net barrier. Which flight path clears the tall barrier and lands cleanly onto the deep mat?",
      choices: [
        "A higher-arc lob with enough upward lift to clear the net and drop onto the far mat",
        "A low rolling grounder straight into the bottom of the net",
        "A tiny one-foot drop right in front of your own shoes",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each target setup to the flight path and force combination that fits it best.",
      pairs: [
        ["Near target basket right past a low boundary line", "Soft drop (light force, gentle descent)"],
        ["Open chest-high wall square 18 feet away with no barrier", "Flat drive (medium-firm force, direct path)"],
        ["Far court box located behind a high net or tall defender", "High lob (upward arc clearing obstacle)"],
        ["Short tabletop ramp target two feet past a low foam bar", "Soft drop (light force, short arc)"],
      ],
    },
    check: {
      prompt:
        "Devon aims a high lob toward a far hoop behind a barrier, and his ball clears the barrier cleanly but lands three feet SHORT of the hoop. What does that landing spot tell Devon to adjust?",
      choices: [
        "Switch to rolling the ball straight into the barrier",
        "Use much less force so it drops even closer to the net",
        "Keep a similar upward arc while adding slightly more forward force to reach the far hoop",
      ],
      correct: 2,
    },
    reteach:
      "Picture three colorful rainbow stickers for ball paths: Yellow = Soft Drop (short gentle rainbow for close targets); Blue = Flat Drive (clean laser beam for clear mid-distance targets); Purple = High Lob (tall bridge rainbow that clears barriers to reach far targets). After releasing a throw, strike, or ramp push, become a landing-spot detective: short landing = add a bit more force; long landing = ease force back; hit the barrier = lift the arc higher!",
    transfer: {
      setting: "Park beanbag toss and badminton",
      prompt:
        "During a backyard badminton rally, your partner stands way back near the rear boundary line, leaving the front area right behind the net completely open. Which shot choice fits that close open target?",
      choices: [
        "A blasting drive aimed straight at the back fence",
        "A wild overhead smash straight into the net post",
        "A controlled soft drop that gently clears the top of the net and lands near the front line",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A learner faces three stations: Station A (close hoop just past a line), Station B (clear mid-range wall target), Station C (deep zone behind a high barrier). On Station C, their first try hits the top of the barrier. Which complete sequence meets this skill?",
      choices: [
        "Uses a hard flat drive at all three stations and refuses to adjust after hitting the barrier",
        "Selects soft drop for A, flat drive for B, high lob for C, and uses the barrier-hit feedback to add slightly more upward arc on the next try",
        "Uses a high lob for A, soft drop for B, and rolls under the barrier on C",
      ],
      correct: 1,
      rubric: {
        what: "Selects matching force and flight paths (soft drop, flat drive, high lob) across three target setups and uses landing feedback to refine",
        notYet: "Applies one uniform force and trajectory to all setups without using landing position to adjust.",
        partly: "Matches two of three setups to appropriate paths and interprets landing feedback with one cue.",
        yes: "Selects suitable force and paths across three distinct target setups and uses landing evidence accurately to check and refine a choice.",
      },
    },
  },

  "aivo.physical-education.5.self-assess-set-goal": {
    materials: "private fitness baseline folders, adapted self-check stations (endurance laps, band rows, gentle reach/mobility), SMART-style goal cards, and follow-up date calendars",
    teach:
      "A fitness self-assessment is a private snapshot of where YOUR body starts today—never a public contest against classmates! First, record one honest baseline using an age-appropriate, accessible check (for example, completing 6 steady wall push-ups or rolling 4 smooth gym laps at moderate effort). Next, write a private, self-referenced goal that is realistic and measurable against your own baseline (like reaching 8 steady wall push-ups in three weeks), and pick the exact follow-up check you will use later to see your personal growth.",
    guided: {
      prompt:
        "In a private self-assessment, Maya records her baseline of 8 smooth seated resistance-band rows with good posture. Which goal is private, realistic, and measurable against her own baseline?",
      choices: [
        "Do more rows than every single boy and girl in fifth grade by tomorrow",
        "Build from 8 to 11 smooth resistance-band rows with steady form over the next three weeks, rechecking on Week 3 Friday",
        "Become super strong somehow without writing down any number or recheck date",
      ],
      correct: 1,
      hint: "Look for a personal, measurable target tied directly to Maya's starting number of 8 plus a clear follow-up check.",
    },
    practice: {
      prompt:
        "Why should fifth-grade fitness self-assessments and goals stay PRIVATE and self-referenced rather than posted on a public hallway leaderboard?",
      choices: [
        "Every body develops differently, so comparing only to your own baseline builds honest motivation without unfair comparisons",
        "Because students are never allowed to measure their own progress",
        "Because public leaderboards make resistance bands break",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Sort each goal statement into Strong Self-Referenced Goal or Needs Revision.",
      pairs: [
        ["Increase continuous moderate walking or wheeling from 6 minutes to 8 minutes in 3 weeks", "Strong Self-Referenced Goal"],
        ["Beat Sam's score on every PE station this month", "Needs Revision"],
        ["Hold my comfortable seated shoulder stretch smoothly for 20 seconds three times a week, rechecked in 2 weeks", "Strong Self-Referenced Goal"],
        ["Be the best athlete ever someday with no plan", "Needs Revision"],
      ],
    },
    check: {
      prompt:
        "Carlos records a baseline of 5 continuous moderate-effort gym laps and sets a goal to reach 7 steady laps in four weeks. Which follow-up measure checks his exact goal fairly?",
      choices: [
        "Measuring how far he can throw a softball instead of laps",
        "Repeating the same moderate-effort gym lap check in four weeks and comparing his new count to his baseline of 5",
        "Asking a classmate to guess whether Carlos looks tired",
      ],
      correct: 1,
    },
    reteach:
      "Build your private goal card with four simple puzzle pieces: (1) My Private Baseline (e.g., 'Today: 6 steady wall push-ups'); (2) My Own Next Target (e.g., 'Goal: 8 steady wall push-ups'); (3) My Weekly Practice Habit (e.g., 'Practice 2 sets on Tuesdays and Thursdays'); and (4) My Follow-Up Check (e.g., 'Retest wall push-ups in 3 weeks'). Because every piece points back to YOUR own starting line, your progress belongs 100% to you.",
    transfer: {
      setting: "Home weekend stamina plan",
      prompt:
        "At home, Elena currently walks or wheels comfortably around two neighborhood blocks before needing a rest break and wants to build stamina gently over a month. Which personal plan uses baseline goal-setting well?",
      choices: [
        "Log her 2-block baseline privately, aim for 3 comfortable blocks in four weeks by adding half a block gradually, and recheck on the same route",
        "Try to go 20 blocks on Day 1 to prove she is tougher than her older cousin",
        "Never track how far she went so she cannot tell if anything changed",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Look at three private student goal cards after an accessible fitness baseline check. Which card includes a clear baseline, a measurable self-referenced target, AND a matching follow-up check?",
      choices: [
        "Baseline: none written; Goal: beat everyone in class; Follow-up: none",
        "Baseline: 10 band pulls; Goal: feel great; Follow-up: check height on a wall chart",
        "Baseline: 4 minutes of steady moderate arm-cycle movement; Goal: 6 comfortable minutes in 3 weeks; Follow-up: repeat the same arm-cycle check in 3 weeks",
      ],
      correct: 2,
      rubric: {
        what: "Records a private baseline, writes a measurable self-referenced goal, and identifies a matching follow-up check",
        notYet: "Sets vague wishes or peer-ranking goals without a baseline number or matching follow-up measure.",
        partly: "Records a baseline and personal target, adding a matching follow-up measure when cued.",
        yes: "Completes a private baseline check, writes a realistic measurable own-progress goal, and specifies the exact matching follow-up check.",
      },
    },
  },

  "aivo.physical-education.5.self-run-breathing": {
    materials: "optional quiet-reset routine cards (Box Breathing 4-4-4-4, 5-Finger Trace, Seated Shoulder-Drop & Count, Visual Horizon Focus) and continue/switch cue cards",
    teach:
      "Before a big test, presentation, or close game, leading YOURSELF through a brief quiet reset helps settle fast thoughts and tense muscles without waiting for an adult to walk you step-by-step. You get to pick an optional routine that feels comfortable for your body—like tracing five fingers with calm breaths, doing three slow box-breathing rounds, or focusing steadily on five quiet objects in the room if breathing-focus feels uncomfortable. Afterward, check in honestly with yourself using a simple cue: continue one more round, feel ready to start, or switch to a different grounding option.",
    guided: {
      prompt:
        "Right before a fifth-grade science presentation, Noah feels butterflies and decides to lead himself through a 5-Finger Trace reset. How does Noah self-run this routine independently?",
      choices: [
        "Slowly traces up each finger on an inhale and down each finger on an exhale for all five fingers, then checks how steady he feels",
        "Waits silently hoping the teacher interrupts the class to count every breath aloud for him",
        "Inhales and exhales as rapidly as possible until he feels lightheaded",
      ],
      correct: 0,
      hint: "Self-running means following the calm sequence yourself at a comfortable rhythm and then checking in.",
    },
    practice: {
      prompt:
        "Midway through trying a silent eyes-closed breathing exercise before a game, Sam notices closing his eyes actually makes him feel MORE uneasy. What is the healthiest next step?",
      choices: [
        "Force his eyes shut tighter and decide mindfulness does not work for anyone",
        "Leave the building immediately without telling an adult",
        "Honor his comfort cue and switch to an open-eyed grounding option, like slowly dropping his shoulders and spotting three blue objects",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each self-led quiet reset option to how a student guides themselves through it.",
      pairs: [
        ["5-Finger Trace", "Glide a finger slowly up each finger on inhale and down on exhale"],
        ["Box Breathing (4-count)", "Trace a square: slow inhale, gentle pause, slow exhale, gentle pause"],
        ["Open-Eyed 3-2-1 Grounding", "Quietly notice 3 calm sights, 2 steady touch points, and 1 sound"],
        ["Seated Shoulder Drop", "Gently lift shoulders on breath in, release them low on breath out"],
      ],
    },
    check: {
      prompt:
        "Why is including a personal check-in cue ('Ready', 'One more round', or 'Switch routine') at the end of a self-run reset important?",
      choices: [
        "It helps you listen honestly to whether that routine helped or whether switching to a different tool fits better today",
        "It gives the teacher a letter grade on how relaxed your face looks",
        "It ensures every student uses the exact same breathing speed",
      ],
      correct: 0,
    },
    reteach:
      "Treat your quiet reset like a short, private playlist with three steps: Pick, Run, Check. Step 1 (Pick): Choose one comfortable card—like 5-Finger Trace, Seated Shoulder Drop, or Open-Eyed Object Scan (you never have to close your eyes or hold your breath if that feels uncomfortable). Step 2 (Run): Guide yourself gently through 3 to 5 slow cycles. Step 3 (Check): Tap or think 'Ready to go', 'One more gentle round', or 'Switch tools' based on how your body genuinely feels.",
    transfer: {
      setting: "Before a free-throw turn",
      prompt:
        "Stepping up to take a practice target shot while classmates watch, Priya notices her heart pounding. Which self-led reset takes just a few seconds and keeps her comfortable?",
      choices: [
        "Hold her breath tightly until her face turns red",
        "Ask the gym class to turn off all the lights for twenty minutes",
        "Drop her shoulders gently, take two slow rhythmic breaths while focusing on the rim, and check that she feels steady before shooting",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Before a challenging state reading checkpoint, Leo selects a quiet desk reset, completes three slow square-trace breaths on his notebook corner without individual prompting, notices his hands still feel tense, and switches smoothly to two gentle shoulder drops before beginning. What does Leo demonstrate?",
      choices: [
        "Skipping his routine because he switched tools halfway",
        "Independent self-regulation: choosing a comfortable routine, running its sequence unprompted, and using a check-in cue to switch thoughtfully",
        "Needing step-by-step adult counting for every single breath",
      ],
      correct: 1,
      rubric: {
        what: "Selects an optional quiet reset, follows its sequence without individual prompting, and uses a check-in cue to continue or switch",
        notYet: "Waits for step-by-step adult prompting or stays in an uncomfortable technique without checking in.",
        partly: "Follows a chosen quiet routine independently and uses a continue-or-switch check when reminded.",
        yes: "Autonomously picks a comfortable routine, leads self through the sequence smoothly, and checks in to proceed, repeat, or switch.",
      },
    },
  },

  "aivo.physical-education.5.show-activity-etiquette": {
    materials: "new-activity rule and courtesy cards (disc golf fairway, pickleball court rotation, archery/target retrieval lane, bowling lane yield), and observation checklists",
    teach:
      "Every sport and lifelong activity has shared courtesies—called etiquette—that keep spaces safe, fair, and welcoming for everyone even when no referee is watching. For example, in disc golf you wait silently until the fairway is completely clear before throwing and let the farthest player throw next; in pickleball or badminton you announce the score clearly before serving, return stray balls neatly to neighbors, and rotate courts fairly when players wait. Reading a new activity's courtesy card ahead of time lets fifth-graders practice those respectful habits automatically without waiting to be reminded.",
    guided: {
      prompt:
        "Your class is learning disc golf on the school field for the first time, and the rule card lists two courtesies: wait for a completely clear fairway before throwing, and stay quiet behind the active thrower. Two classmates are still walking near the target basket ahead of Marcus. What should Marcus do unprompted?",
      choices: [
        "Throw a high lob right over their heads to signal them to move out of the basket area",
        "Shout loudly at them while tossing a practice disc toward their feet",
        "Hold his disc comfortably at the tee pad until both classmates clear the fairway completely",
      ],
      correct: 2,
      hint: "Waiting for a clear landing zone is the number-one safety courtesy in target sports.",
    },
    practice: {
      prompt:
        "At an indoor badminton court, two students are waiting politely on the sideline bench for their turn under the posted 'Rotate after one 7-point game' courtesy card. Your game just finished 7–5. What shows unprompted activity etiquette?",
      choices: [
        "Start a brand-new game right away pretending you did not see the bench",
        "Offer a friendly handshake/wave to opponents, clear the court promptly, and invite the waiting pair onto the court",
        "Take the shuttlecock home in your backpack so nobody else plays",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each new PE or community activity to an authentic courtesy rule that keeps play safe and respectful.",
      pairs: [
        ["Disc golf or target golf", "Wait for a completely clear fairway before throwing"],
        ["Pickleball or badminton courts", "Announce score before serving and rotate courts fairly"],
        ["Bowling lanes (including ramp lanes)", "Yield to the bowler stepping up on the neighboring lane"],
        ["Shared multi-use walking/rolling track", "Keep slower pace to the right and announce calmly before passing left"],
      ],
    },
    check: {
      prompt:
        "A stray foam ball from Court 1 rolls across the baseline of Court 2 while players on Court 2 are mid-rally. What is the proper court-etiquette response for the player from Court 1?",
      choices: [
        "Sprint straight through the middle of Court 2's active rally to grab it immediately",
        "Kick Court 2's ball away as a trade",
        "Call 'Ball on court!' calmly if it creates a trip hazard, wait for Court 2's play to pause, and retrieve or receive it politely",
      ],
      correct: 2,
    },
    reteach:
      "Whenever you try a brand-new sport or recreation activity, scan its Courtesy Card for two quick questions: (1) Safety courtesy—when must I wait or pause so nobody gets hit or bumped? (2) Fairness courtesy—how do we share turns, call scores, or return stray equipment respectfully? Remembering those two checkpoints lets you walk onto any new court, course, or alley ready to show automatic sportsmanship without waiting for a teacher reminder.",
    transfer: {
      setting: "Community bowling alley",
      prompt:
        "At a family bowling night, Sofia notices the bowler on the right lane is already lined up to roll down their ramp just as Sofia picks up her ball. How does Sofia show unprompted bowling etiquette?",
      choices: [
        "Step up right beside them and bounce her ball loudly to distract them",
        "Wait calmly off the approach area until the neighboring bowler completes their roll, then take her turn",
        "Switch over onto the neighboring bowler's lane without asking",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "After reading the new Pickleball Courtesy Card (1. Announce score before serving; 2. Wait until neighboring rally pauses before returning stray balls; 3. Rotate courts when games end), which student demonstrates unprompted etiquette?",
      choices: [
        "Calls out the score clearly before serving and waits for the adjacent rally to pause before gently rolling back a stray ball without needing reminders",
        "Serves silently while the receiver is still tying a shoe and sprints across the neighboring court mid-point",
        "Waits for the teacher to blow the whistle before following any courtesy on the card",
      ],
      correct: 0,
      rubric: {
        what: "Applies two or more activity-specific courtesies from a rule card unprompted at the right moments",
        notYet: "Ignores safety or fairness courtesies in a new activity unless stopped repeatedly by an adult.",
        partly: "Demonstrates one courtesy independently and applies the second after a brief reminder to check the rule card.",
        yes: "Consistently exhibits two or more activity-specific courtesies unprompted at appropriate moments during supervised play.",
      },
    },
  },

  "aivo.physical-education.5.switch-offense-defense": {
    materials: "possession-flip indicator cones (Green = Offense, Blue = Defense), small-sided court boards, player markers, and AAC role-switch icons",
    teach:
      "In invasion games like basketball, soccer, handball, or wheelchair keep-away, possession can flip at any moment on an interception, missed shot, or turnover. The instant possession changes, your job changes too—without any race or reaction-time test! When your team GAINS possession, you shift into OFFENSE (spread wide into open passing lanes toward your target); when the other team GAINS possession, you shift into DEFENSE (relocate goalside between an opponent and your protected goal with safe spacing).",
    guided: {
      prompt:
        "Your team is attacking on offense in 3-on-3 basketball when an opponent cleanly intercepts a pass near mid-court. How does your role change immediately on that turnover?",
      choices: [
        "Switch from offense to defense and relocate goalside between your assigned attacker and the goal you are protecting",
        "Stay parked near the opponent's basket waiting for the next class period",
        "Ask the opponent to pass you the ball because you were just on offense",
      ],
      correct: 0,
      hint: "Losing possession shifts your job from finding open passing space to protecting the goalside lane.",
    },
    practice: {
      prompt:
        "You have been guarding goalside near your team's cone when your teammate intercepts a bounce pass and secures the ball. Which move shows a smart transition from defense to offense?",
      choices: [
        "Keep standing tightly between your own teammate and your own goal blocking their view",
        "Switch to offense by relocating into an open wing passing lane and signaling ready for a pass",
        "Sit down near the baseline until the ball crosses half-court",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each game transition moment to the role shift and smart court position it calls for.",
      pairs: [
        ["Your team intercepts an opponent's pass", "Defense -> Offense: spread into an open passing lane"],
        ["Opponent grabs your team's rebound cleanly", "Offense -> Defense: move goalside between attacker and your goal"],
        ["Your team wins a fair boundary throw-in", "Defense -> Offense: create two separate pass options"],
        ["Your team's pass rolls out of bounds to opponents", "Offense -> Defense: set up goalside at safe buffer distance"],
      ],
    },
    check: {
      prompt:
        "On a tabletop magnetic court board, Green Team's magnet loses the ball to Blue Team near Cone 2. A student moves their Green defender marker goalside and taps 'Defense' on their AAC card. What did the student show?",
      choices: [
        "An accurate recognition of the possession flip, matching court relocation, and clear signaling of the new defensive role",
        "Confusion about which team holds possession of the ball",
        "An illegal move because markers may only move during offense",
      ],
      correct: 0,
    },
    reteach:
      "Picture a double-sided sign hanging over the court: Green side says 'WE HAVE IT -> SPREAD OPEN (Offense)'; Blue side says 'THEY HAVE IT -> GET GOALSIDE (Defense).' Every time the ball switches teams, mentally flip that sign! You do not need stopwatch speed—focus on spotting the possession change clearly, naming or signaling your new job (Offense or Defense), and moving steadily into the matching court spot.",
    transfer: {
      setting: "Modified floor-hockey scrimmage",
      prompt:
        "During a friendly gym floor-hockey game, Noah's teammate steals the foam puck cleanly near their own net. Noah had been blocking the left shooting lane. What should Noah do next?",
      choices: [
        "Keep guarding the exact same spot inside his own goal crease",
        "Switch to offense, glide into open space up the right wing, and call or signal for an outlet pass",
        "Drop his foam stick and switch jerseys with the other team",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "During two consecutive possession changes in modified play—Change 1 (your team loses possession) and Change 2 (your team wins the ball back)—which student demonstrates complete offense-defense switching?",
      choices: [
        "Stays in the exact same middle spot during both possession changes and never checks who holds the ball",
        "Spreads wide on Change 1 and crowds their own teammate on Change 2",
        "Relocates goalside and signals 'Defense' on Change 1, then opens into a clear passing lane and signals 'Offense' on Change 2",
      ],
      correct: 2,
      rubric: {
        what: "Relocates to role-appropriate offense or defense positions across possession changes and signals each role switch",
        notYet: "Remains in prior offensive or defensive spots after possession flips without adjusting alignment.",
        partly: "Transitions accurately on one possession change and identifies the second role switch when cued.",
        yes: "Consistently shifts position smoothly to open space on offense and goalside on defense across possession changes and signals each role.",
      },
    },
  },

  "aivo.physical-education.5.underhand-serve-court": {
    materials: "lightweight trainer volleyballs or beach balls, low net or floor service rope, accessible service-line markers, and target-court floor hoops",
    teach:
      "An underhand serve puts a lightweight ball into play cleanly over a low net or floor line and inside the opposite target court. Start from an accessible service position—standing behind the service line or angled comfortably in a wheelchair—holding the ball steady in your non-striking hand (or resting on an adapted lap-tee/partner hold) at waist level. Swing your striking arm smoothly backward like a pendulum, shift weight or rotate gently forward as you contact the lower-back side of the ball with the heel of your hand or flat forearm, and follow through upward toward the opposite court rather than tossing the ball wildly into the air.",
    guided: {
      prompt:
        "When Elena prepares an underhand serve over a low volleyball net, she tosses the ball five feet up into the air and swings wildly, missing the ball completely. Which serving cue makes contact much more reliable?",
      choices: [
        "Toss the ball ten feet higher toward the ceiling lights",
        "Turn her back to the net and hit the ball backward",
        "Hold the ball steadily at waist height in her non-striking hand and strike smoothly right off that steady hand with an upward follow-through",
      ],
      correct: 2,
      hint: "Keep the ball calm and still on your holding hand instead of launching a high toss.",
    },
    practice: {
      prompt:
        "Where on the ball should the heel of your open hand (or flat striking surface) make contact so an underhand serve clears the low net and lands inside the target court?",
      choices: [
        "On the lower-back half of the ball, sending it smoothly upward and forward over the net",
        "Straight down on the very top of the ball so it slams into your own feet",
        "On the far side edge so it hooks sideways into the bleachers",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each underhand-serve outcome to the specific form adjustment that corrects or creates it.",
      pairs: [
        ["Ball slams into the bottom of the net", "Contact slightly lower on the back of the ball and lift follow-through higher"],
        ["Ball sails cleanly over the net and lands in the opposite box", "Steady waist-level hold, smooth pendulum swing, upward follow-through"],
        ["Ball flies far past the opposite back baseline", "Use a slightly shorter, gentler pendulum backswing"],
        ["Player uses a wheelchair at the closer adapted service marker", "Angle side slightly, hold ball calmly at lap/waist height, and follow through toward target court"],
      ],
    },
    check: {
      prompt:
        "During practice, Sam's underhand serves clear the low net every time, yet keep flying five feet past the far back court line. Which single adjustment helps land his next serve inside the target court?",
      choices: [
        "Swing twice as hard with a huge windup behind his shoulder",
        "Close both eyes right before contacting the ball",
        "Shorten his backswing slightly to reduce forward force while keeping his steady upward path over the net",
      ],
      correct: 2,
    },
    reteach:
      "Picture a grandfather-clock pendulum swinging smoothly from back to front: 'Hold Still, Pendulum Swing, Point to the Court.' Hold the lightweight ball calm and steady on your flat palm like a teacup on a saucer—no big toss needed! Swing your striking hand smoothly straight back, contact the lower-back belly of the ball cleanly, and finish with your striking hand pointing upward toward the target court on the other side of the line.",
    transfer: {
      setting: "Backyard low-net volley",
      prompt:
        "At a neighborhood park picnic, Mateo sets up a friendly volley game across a chalk center line with younger cousins using a soft beach ball. How does he serve fairly into their court area?",
      choices: [
        "Hold the beach ball steady at waist level, use a smooth gentle underhand swing contacting the lower back of the ball, and follow through toward their side",
        "Spike the ball straight downward onto his own side of the chalk line",
        "Kick the beach ball over the picnic tables toward the parking lot",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which serving attempt meets all criteria for sending an underhand serve over a low line or net into the target court?",
      choices: [
        "Steps three feet past the service line and slams the ball downward into the net",
        "From an accessible marked service spot, holds the lightweight ball steadily, swings underhand cleanly on the lower back of the ball, clears the low net, and lands inside the opposite court",
        "Throws the ball overhand like a baseball far out past the side bleachers",
      ],
      correct: 1,
      rubric: {
        what: "Uses controlled underhand contact from an accessible service position to clear a low line/net into the target court",
        notYet: "Tosses erratically or strikes downward so the ball rarely clears the low line toward the target court.",
        partly: "Clears the low line with underhand form and adjusts force or follow-through to land in-bounds with one cue.",
        yes: "Consistently uses a calm hold, smooth pendulum swing, and upward follow-through from an accessible spot to land an underhand serve in the target court.",
      },
    },
  },

  "aivo.physical-education.5.warmup-lowers-risk": {
    materials: "three-stage warm-up sequence cards (Stage 1 Easy Whole-Body -> Stage 2 Dynamic Mobility -> Stage 3 Activity-Specific Rehearsal), gym cones, and scenario boards",
    teach:
      "Jumping straight from sitting at a classroom desk into full-effort vigorous play asks cold muscles and stiff joints to handle sudden high forces, which raises the risk of pulled muscles or tweaked ankles. A gradual three-stage warm-up lowers injury risk step by step: Stage 1 starts with easy whole-body movement (gentle walking, marching, or smooth wheelchair cruising) to raise heart rate and warm blood flow; Stage 2 adds dynamic mobility (shoulder circles, leg swings, torso twists); and Stage 3 rehearses lighter versions of the exact main-activity moves (like slow passing or easy swings) before vigorous play begins.",
    guided: {
      prompt:
        "Before a vigorous 4-on-4 basketball scrimmage, Coach Lin asks students to put three warm-up cards in safe, gradual order: (A) Easy two-minute jog/brisk walk or steady wheelchair laps; (B) Dynamic arm circles, ankle rolls, and controlled high-knee/seated marches; (C) Light half-pace passing and close-range layup or bank-shot practice. Which order builds effort safely?",
      choices: [
        "C -> B -> A (start with game shots, finish with slow walking)",
        "A -> B -> C (easy whole-body movement -> dynamic mobility -> activity-specific rehearsal)",
        "Skip A and B completely and jump straight into full-court sprinting",
      ],
      correct: 1,
      hint: "Move smoothly from easy general movement, to dynamic joint mobility, to lighter rehearsals of the main game.",
    },
    practice: {
      prompt:
        "Before a vigorous paddle-striking and court-movement game, why does Stage 3 include five minutes of gentle half-speed rallies right after dynamic shoulder circles?",
      choices: [
        "So players get completely exhausted before the game even starts",
        "Because dynamic shoulder circles are banned on court days",
        "Light activity-specific rallies rehearse the exact footwork, trunk turns, and paddle timing at safe low force before intense play",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each warm-up step before a vigorous soccer or floor-hockey game to its exact stage in a gradual warm-up.",
      pairs: [
        ["Two minutes of easy walking, slow jogging, or steady wheeling", "Stage 1: Easy whole-body pulse raiser"],
        ["Controlled leg swings, hip circles, and gentle torso rotations", "Stage 2: Dynamic joint and muscle mobility"],
        ["Slow partner tapping passes and easy cone dribbles", "Stage 3: Activity-specific rehearsal"],
        ["Deep static stretches held calmly after the game finishes", "Cool-down (after vigorous play, not before)"],
      ],
    },
    check: {
      prompt:
        "What makes a gradual progression from easy movement to activity-specific practice safer than launching straight into vigorous sudden cuts and hard throws?",
      choices: [
        "Gradual warm-ups guarantee nobody ever has to follow safety rules during the scrimmage",
        "Warm-ups make the gym floor softer like a trampoline",
        "Warm muscles become more pliable, joints lubricate smoothly, and coordination tunes up gradually before handling peak forces",
      ],
      correct: 2,
    },
    reteach:
      "Think of a dimmer switch on a light instead of a jarring ON/OFF snap! Turn your body up smoothly in three clicks before vigorous activity: Click 1 (Low Warmth) = easy whole-body movement like steady walking or wheel-rolling; Click 2 (Smooth Motion) = moving joints gently through shoulder circles, wrist rolls, and controlled marches; Click 3 (Game Preview) = easy half-effort practice of the exact throws, strikes, or pivots your main game uses. Naming which step specifically prepares for your main game locks the safety habit in.",
    transfer: {
      setting: "Saturday community 1-mile fun run/roll",
      prompt:
        "Before a cool-morning community 1-mile walk, run, or wheelchair roll event, how should Maya prepare her body in the ten minutes before the start?",
      choices: [
        "Stand completely still shivering at the starting banner until the horn sounds, then sprint at 100% effort",
        "Take a gentle 3-minute stroll or easy wheel roll, add dynamic shoulder/ankle/hip mobility, and finish with a few smooth moderate-pace strides or pushes",
        "Do one giant jumping split on cold asphalt and sit back down",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "For an upcoming vigorous tee-ball and base-running game, a fifth-grader arranges this warm-up: (1) easy outfield walk/roll, (2) dynamic torso twists, shoulder circles, and controlled lunges/reaches, (3) gentle half-swing tee hits and soft short throws. Which statement correctly explains how this sequence lowers risk?",
      choices: [
        "Step 1 warms circulation gradually, Step 2 mobilizes key shoulders/hips/torso dynamically, and Step 3 rehearses swinging and throwing safely before vigorous play",
        "Step 3 should always come first so muscles stretch abruptly while cold",
        "Step 1 alone replaces all swinging and throwing prep",
      ],
      correct: 0,
      rubric: {
        what: "Arranges and performs or models a gradual warm-up before vigorous play and identifies the activity-specific preparation step",
        notYet: "Starts immediately with intense activity or places vigorous drills ahead of gentle whole-body preparation.",
        partly: "Orders two warm-up stages gradually and identifies the activity-specific prep step with one cue.",
        yes: "Arranges and executes or models a smooth easy-to-specific warm-up sequence and clearly explains which step prepares for the main task.",
      },
    },
  },
};
