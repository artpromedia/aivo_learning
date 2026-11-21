/**
 * K12-9 Wave 4 bespoke lesson source — Physical Education & Health (Grades 9–10).
 *
 * Covers 26 SHAPE America & National Health Education Standards–aligned high-school
 * PE & Health skills (13 Grade 9, 13 Grade 10) for tutor Vigor:
 *   - Grade 9: sleep-pattern analysis, biomechanics cues, training principles
 *     (overload/progression/specificity), heat hydration planning, grading-period
 *     fitness reflection, competitive composure, AHA hands-only CPR criteria,
 *     lifetime-activity mechanics, consent-based peer mentoring, high-demand week
 *     stress planning, two-point video/coach refinement, nonjudgmental fueling logs,
 *     and structured practice-session design.
 *   - Grade 10: environmental/condition skill adaptation, clinician-led concussion
 *     return-to-play stages, goal-specific endurance/strength/flexibility FITT design,
 *     supervised first-aid station sequences (bleeding, choking, shock), health-referenced
 *     fitness interpretation without appearance grading, diet/supplement evidence audits,
 *     opponent/course match planning, mental-health warning signs and adult help plans,
 *     two-session video correction tracking, peer crisis support (listen-stay-tell),
 *     rubric-based competitive conduct goals, confidential support for harmful eating
 *     or exercise patterns, and two-activity modified-play technique and scoring.
 *
 * Inclusive & construct-honesty principles upheld across every lesson:
 *   - Digital items assess exercise-science reasoning, biomechanics analysis, FITT
 *     planning, rubric evaluation, and emergency/health protocol judgment; live motor
 *     execution and hands-on CPR/first-aid certifications require direct observation by
 *     an authorized PE educator or certified instructor.
 *   - Seated, wheelchair, prosthetic, low-impact, adaptive-equipment, and sensory-adapted
 *     athletics are honored as equal, first-class participation throughout.
 *   - Zero timed or speed-scored wording, zero body-size/BMI/weight shaming, zero
 *     calorie-restriction dieting, and zero grading of private feelings as incorrect.
 *   - Supports voice, gesture, sign, typing, visual cards, switch scan, and AAC.
 */
export const lessons = {
  // =========================================================================
  // GRADE 9 (13 skills — pe-health-g9-lessons-fall-2026)
  // =========================================================================

  "aivo.physical-education.9.adjust-sleep-habit": {
    materials: "a 14-day sleep and alertness log, teen sleep-guideline reference card, highlighter pens, and AAC or response cards",
    stimulus:
      "Teen Sleep Log Brief (Fictional Grade 9 Athlete — Devon, AASM/CDC Teen Guideline: 8–10 hours per 24 hours): Sun 11:45 PM–6:30 AM (6.75 h, phone in bed); Mon 11:45 PM–6:30 AM (6.75 h, 4:30 PM energy drink); Tue 11:30 PM–6:30 AM (7.0 h, scrolled 45 min); Wed 12:00 AM–6:30 AM (6.5 h, late lab report); Thu 11:15 PM–6:30 AM (7.25 h, charger in hallway); Fri 1:00 AM–9:30 AM (8.5 h); Sat 1:15 AM–9:45 AM (8.5 h). School-night average (Sun–Thu): 6.85 hours (69 minutes below the 8-hour minimum). Weekend bedtime shifts roughly 90 minutes later than weeknights.",
    teach:
      "Adolescent circadian rhythms naturally shift later during high school, yet teens still require 8 to 10 hours of sleep per night for tissue repair, memory consolidation, reaction steadiness, and emotional regulation. Reviewing a seven-day log against that guideline reveals two separate issues: total sleep duration on school nights and weekend schedule drift, often called social jetlag. Testing one manageable habit change for two full weeks—such as docking devices outside the bedroom 30 minutes earlier or cutting late-afternoon caffeine—lets you isolate what genuinely shifts your sleep rather than guessing after two nights. Keep the log neutral and observational so adjustments match real family schedules, practices, and accessibility routines.",
    guided: {
      prompt:
        "Looking at Devon's seven-day sleep log, which single two-week habit trial directly targets his school-night sleep gap without assuming an unrealistic schedule overhaul?",
      choices: [
        "Park the phone in the hallway 30 minutes before lights-out on school nights and log alertness",
        "Eliminate all weekend sleep past 6:30 AM immediately while keeping midnight weeknight bedtimes unchanged",
        "Add two caffeinated beverages at lunch and after practice to push through fifth-period drowsiness daily",
      ],
      correct: 0,
      hint: "Look at Thursday's log entry—which simple environmental cue gave Devon his longest school-night sleep?",
    },
    practice: {
      prompt:
        "Devon averages 6.85 hours on school nights and sleeps until 9:45 AM on weekends. Why does a 90-minute weekend bedtime shift often make Monday mornings feel sluggish?",
      choices: [
        "Sleeping 8.5 hours on Saturday exceeds the recommended teen guideline and causes daytime fatigue",
        "Shifting weekend bedtimes and wake times later delays the internal body clock before Monday",
        "Adolescent brains only complete physical muscle recovery when wake times remain after 9:00 AM daily",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each observation from a Grade 9 sleep log to the adjustment category that best addresses it over a two-week trial.",
      pairs: [
        ["Iced coffee at 5:00 PM followed by midnight restlessness", "Afternoon stimulant cutoff"],
        ["Watching clips in bed pushes sleep onset 45 minutes later", "Pre-sleep screen boundary"],
        ["Sleeping three hours later on Saturday than Friday morning", "Weekend wake-time anchor"],
        ["Waking at 6:30 AM feeling stiff after a hot, bright bedroom", "Cool, dark sleep environment"],
      ],
    },
    check: {
      prompt:
        "Why do sleep researchers recommend keeping one specific bedtime adjustment steady for two full weeks before deciding whether it works?",
      choices: [
        "Because teen circadian clocks refuse to respond unless every evening routine changes on the same night",
        "Because logging sleep patterns for fewer than fourteen days violates school athletic attendance policies",
        "Because circadian rhythms adapt gradually and fourteen nights separate real trends from one-off stress",
      ],
      correct: 2,
    },
    reteach:
      "Think of a two-week sleep trial like a clean science experiment: change one lever, keep the metric simple, and compare Week 1 with Week 2. If a student averages under 7 hours on school nights, jumping straight to a 9:00 PM bedtime usually collapses by Wednesday, whereas sliding lights-out earlier by 20 to 30 minutes with a consistent wind-down cue builds lasting momentum. Pair the duration numbers with brief daytime notes on focus, mood, or practice recovery—treating low nights as useful data rather than personal failure.",
    transfer: {
      setting: "Evening adaptive swim schedule",
      prompt:
        "Nadia finishes adaptive swim practice at 8:15 PM three nights a week and notes in her log that bright bathroom lights and late dinner keep her wired past 11:30 PM. Which two-week adjustment fits her real schedule?",
      choices: [
        "Pack a ready-to-eat recovery meal for right after practice and dim room lights by 9:45 PM",
        "Skip evening meals after every late practice so digestion never overlaps with her bedtime wind-down",
        "Drop evening adaptive swimming altogether because nighttime practices prevent adequate adolescent sleep",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "After one week of logging, Sam notices his school-night average is 7.0 hours because he checks group chats in bed until 11:45 PM. Which two-week plan demonstrates strong self-directed sleep analysis?",
      choices: [
        "Set five staggered alarms at 6:00 AM, skip logging week two, and catch up with long Sunday afternoon naps",
        "Silence chats at 10:30 PM, place the phone across the room, and log sleep plus morning focus for 14 days",
        "Change bedtime, workout times, dinner hours, and weekend alarms all at once for a brief three-day trial",
      ],
      correct: 1,
      rubric: {
        what: "Uses sleep-log data against teen guidelines to choose one testable two-week habit adjustment",
        notYet: "Picks extreme schedule overhauls, caffeine workarounds, or unmeasured guesses disconnected from the sleep log.",
        partly: "Identifies a genuine barrier in the sleep log, yet changes too many variables at once or omits a two-week check.",
        yes: "Matches one concrete barrier from the log against the 8–10 hour guideline and designs a realistic 14-day trial with tracking.",
      },
    },
  },

  "aivo.physical-education.9.apply-biomechanics-cue": {
    materials: "a biomechanics cue reference board, painter's tape for stance lines, soft targets, wheelchair stability wedge diagram, and AAC or response cards",
    stimulus:
      "Biomechanics Quick-Reference Brief — Three Core Mechanical Principles: (1) Base of Support (BOS): Widening contact points or lowering center of mass increases rotational stability (e.g., shoulder-width staggered stance, or locking wheelchair anti-tip/bracing trunk against backrest). (2) Force Summation (Kinetic Chain): Sequencing large proximal segments before smaller distal segments transfers momentum smoothly (e.g., legs/hips -> trunk rotation -> shoulder -> elbow -> wrist; or seated trunk rotation -> shoulder -> forearm -> wrist). (3) Follow-Through: Extending motion along the target line after release maintains accuracy and gives muscles distance to decelerate safely.",
    teach:
      "Consistent athletic technique depends on physics you can observe and adjust rather than sheer muscular effort. A stable base of support keeps your center of mass balanced so power travels toward the target instead of wobbling sideways, whether you plant your feet in a staggered stance or anchor your hips and wheel camber in a sport chair. Force summation links body segments in order—starting from the ground or seat through core rotation out to the hand—while a controlled follow-through guides the release trajectory and protects shoulders and elbows during deceleration. Testing one mechanical cue at a time reveals exactly why a throw, pass, serve, or strike becomes steadier.",
    guided: {
      prompt:
        "During a volleyball overhand serving drill, Tariq's feet stay narrow and side-by-side, causing his torso to tilt backward at contact and sending serves short. Which biomechanics adjustment addresses the root stability error?",
      choices: [
        "Swing the striking arm much harder at contact while keeping both heels planted side-by-side",
        "Adopt a staggered front-to-back stance and transfer weight smoothly forward through contact",
        "Toss the volleyball twice as high overhead so both shoulders lock rigidly before swinging",
      ],
      correct: 1,
      hint: "Check Principle 1 in the brief: expanding the base of support along the direction of force prevents backward drift.",
    },
    practice: {
      prompt:
        "In seated boccia and wheelchair basketball chest passes, Elena keeps her trunk rigid and flicks only her wrists, so long passes fall short of teammates. Which biomechanical cue applies force summation effectively?",
      choices: [
        "Stop both arms abruptly at mid-elbow extension the exact moment the ball leaves the fingertips",
        "Lean sideways out of the seat frame before each pass to shorten the distance to the receiver",
        "Link forward core lean, shoulder drive, and full elbow-to-wrist extension in one smooth chain",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each observable movement adjustment to the underlying biomechanical principle it applies.",
      pairs: [
        ["Stepping wider along the line of push before releasing a medicine ball", "Base of support"],
        ["Rotating hips and trunk before snapping the racquet wrist forward", "Force summation"],
        ["Letting the bowling arm swing smoothly toward the target pin after release", "Follow-through"],
        ["Bracing thighs and backrest securely before a seated overhead pass", "Base of support"],
      ],
    },
    check: {
      prompt:
        "Besides directing the projectile accurately toward a target, what key joint-safety role does a complete follow-through serve after ball or implement release?",
      choices: [
        "It spreads braking forces over a longer arc so shoulder and elbow tissues slow safely",
        "It continues accelerating the ball forward after the ball has already left the hand or racquet",
        "It eliminates the need for a dynamic warm-up by locking shoulder tendons into a fixed angle",
      ],
      correct: 0,
    },
    reteach:
      "When a movement feels inconsistent, separate the skill into three checkpoints: Anchor, Sequence, and Finish. First check the Anchor—does your base of support (foot placement, prosthetic alignment, or wheelchair position) resist tipping along the line of force? Next check the Sequence—are your larger core and shoulder muscles initiating motion before the hands whip through? Finally check the Finish—does your follow-through point toward the target and slow down gradually instead of jerking to a halt?",
    transfer: {
      setting: "Adaptive archery range",
      prompt:
        "On an archery line, Mateo releases the bowstring cleanly, yet his bow arm drops sharply downward the instant the arrow clears the rest, pulling groups consistently low. Which mechanical cue fixes this pattern?",
      choices: [
        "Switch immediately to a much heavier draw-weight bow to overpower the downward drop at release",
        "Hold the bow arm steady on the target through full follow-through until the arrow strikes",
        "Pull both feet narrowly together sideways so the torso leans backward away from the target",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Coach Rivera films Priya's forehand badminton clear and notes that her torso faces the net the entire swing, leaving only her wrist to generate distance. Which biomechanics revision best tests force summation and follow-through?",
      choices: [
        "Grip the handle much tighter and flick only the fingers while keeping shoulders squared to the net",
        "Jump vertically on every clear shot without rotating the trunk or shifting weight off the back heel",
        "Turn sideways to load trunk rotation, uncoil shoulder through forearm, and finish across the hip",
      ],
      correct: 2,
      rubric: {
        what: "Selects an accurate biomechanical cue (base, force summation, or follow-through) to resolve a specific movement error",
        notYet: "Chooses brute force, abrupt stopping, or unrelated equipment swaps instead of mechanical principles.",
        partly: "Names a biomechanical term accurately, yet pairs it with a cue that leaves the primary stability or sequence error unchanged.",
        yes: "Diagnoses the mechanical bottleneck and selects a concrete base, kinetic-chain, or follow-through adjustment aligned with the error.",
      },
    },
  },

  "aivo.physical-education.9.apply-training-principles": {
    materials: "a 4-week FITT training log, overload/progression/specificity anchor card, calculator, and AAC or response cards",
    stimulus:
      "4-Week Personal Training Log (Fictional Grade 9 Student — Jordan, Goal: Improve 20-minute aerobic hand-cycling or stationary-cycling endurance): Weeks 1–4 Plan — Frequency: 3 days/week (Mon/Wed/Fri); Intensity: moderate resistance (Week 1 felt RPE 6/10; by Week 4 same resistance feels RPE 3/10); Time: 20 minutes/session (60 minutes/week total); Type: continuous cycling/hand-cycling. Observation: Heart rate and effort feel noticeably easier, yet aerobic endurance gains have stalled for two consecutive weeks.",
    teach:
      "When a workout stays identical for several weeks, your cardiovascular and muscular systems adapt until the original stimulus no longer sparks improvement—a normal phase called a plateau. Three exercise-science principles guide smart updates: Overload introduces a slightly greater demand than your body is currently accustomed to; Progression increases that demand gradually (commonly around 5 to 10 percent in weekly volume or one modest step in resistance) so tendons and joints adapt safely; and Specificity ensures the change directly matches your actual goal. Adjusting one FITT input at a time—Frequency, Intensity, Time, or Type—breaks a plateau while preventing overuse injury.",
    guided: {
      prompt:
        "Jordan's weekly aerobic volume has been 60 minutes (3 × 20 min) for four weeks and now feels like RPE 3/10. Which update applies overload, gradual progression, and specificity together?",
      choices: [
        "Double every workout immediately to 40 minutes four days weekly (160 total minutes) at maximal effort",
        "Replace two cycling sessions with heavy single-rep wrist curls to push aerobic stamina past the plateau",
        "Extend each session to 22 minutes (66 min/week, +10% volume) at a steady moderate RPE 5/10",
      ],
      correct: 2,
      hint: "Keep the activity aligned with the aerobic goal and bump weekly volume near the 10% guideline.",
    },
    practice: {
      prompt:
        "A Grade 9 athlete currently performs 3 sets of 10 controlled seated cable rows at 50 pounds and notices the final reps have become effortless. Which revision follows gradual overload without risking strain?",
      choices: [
        "Increase resistance by 10% to 55 pounds while holding smooth form across 3 sets of 10 reps",
        "Jump directly from 50 to 85 pounds and swing the torso back rapidly to finish every repetition",
        "Keep the cable load at 50 pounds and add 30 minutes of passive calf stretching after each row session",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each training-plan adjustment after a plateau to the exercise-science principle it primarily illustrates.",
      pairs: [
        ["Adding 4 minutes to a 40-minute weekly walk-wheel block (+10%)", "Gradual progression"],
        ["Practicing sustained tempo laps rather than short vertical jumps for a 5K goal", "Specificity"],
        ["Raising resistance slightly because previous sessions dropped to easy effort", "Overload"],
        ["Returning to baseline load after three missed weeks of training", "Reversibility awareness"],
      ],
    },
    check: {
      prompt:
        "Why does modifying only one FITT variable at a time—rather than raising frequency, intensity, and duration all in the same week—protect high-school athletes?",
      choices: [
        "Because heart rate and muscles cannot adapt unless weekly duration stays frozen for an entire semester",
        "Because combined spikes overload connective tissue faster than it adapts and hide which change worked",
        "Because specificity guidelines forbid athletes from ever adjusting both resistance and time in one season",
      ],
      correct: 1,
    },
    reteach:
      "Plateaus are feedback, not setbacks: they show your body mastered your current routine. Before editing a plan, ask three questions in order: First, does my exercise match my goal (Specificity)? Second, has the same workload become noticeably easier than my target RPE (need for Overload)? Third, is my next step modest—around a 10% jump in minutes or a small bump in resistance or reps—while keeping recovery days intact (Progression)? Whether you train by jogging, wheeling, swimming, or resistance bands, measured single-step changes beat dramatic spikes every time.",
    transfer: {
      setting: "Track and wheelchair racing conditioning",
      prompt:
        "After four weeks of pushing or running 40 minutes total across two endurance days at steady effort, Leo's aerobic progression stalls. Which Week 5 update best balances overload, progression, and specificity?",
      choices: [
        "Jump straight from 40 to 80 weekly minutes across five consecutive days while dropping rest days",
        "Swap both endurance workouts for passive flexibility holds so aerobic lungs recover from the plateau",
        "Step weekly endurance time up 10% to 44 minutes while keeping a rest day between workouts",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Maya's upper-body strength plan (3 sets × 8 band presses twice weekly) has stalled at an easy RPE 4/10 for two weeks. Which Week 5 plan revision demonstrates mastery of training principles?",
      choices: [
        "Move up one band tension level or add 2 controlled reps per set while keeping two rest days",
        "Triple weekly frequency to six consecutive days of maximal pressing until deep muscle soreness sets in",
        "Switch entirely to slow walking laps because upper-body pressing strength relies mainly on leg stamina",
      ],
      correct: 0,
      rubric: {
        what: "Applies overload, gradual progression, and specificity to revise a stalled personal training log safely",
        notYet: "Chooses abrupt volume spikes, eliminates recovery days, or picks exercises unrelated to the stated fitness goal.",
        partly: "Applies overload to break the plateau, yet scales multiple variables sharply or drifts from goal specificity.",
        yes: "Selects a single, proportional (~5–10% or modest rep/load) progression that matches the stated goal and preserves recovery.",
      },
    },
  },

  "aivo.physical-education.9.build-hydration-plan": {
    materials: "a hot-weather hydration protocol sheet, urine-color hydration chart, graduated water bottle markings, and AAC or response cards",
    stimulus:
      "Hot-Weather Practice Hydration Brief — 90-Minute Outdoor Session (86°F / 30°C, High Humidity): Pre-Hydration: 16 oz (500 mL) water 2 hours prior + 8 oz 15–20 minutes prior. During Session: Scheduled shade/water breaks every 15 minutes (5 mid-session breaks × 6 oz = 30 oz total, equaling 20 oz/hour); add an electrolyte drink for heavy sweating beyond 60 minutes. Post-Session: Steadily replace fluids plus sodium-containing snack/meal. Early Dehydration Signs: dark amber urine, dry mouth, thirst, mild headache, early fatigue, muscle cramps. Red-Flag Heat Stroke Emergency (Call 911 & Rapidly Cool): confusion, slurred speech, collapse, hot skin/altered mental state.",
    teach:
      "Waiting until you feel parched during hot-weather training means fluid losses have already started taxing blood volume, heart rate, and temperature regulation. A practical hydration plan schedules fluid intake before, during, and after practice—such as drinking 16 ounces two hours beforehand, taking 4 to 8 ounces every 15 to 20 minutes during heat exposure, and including electrolytes when heavy sweating lasts longer than an hour. Planning logistics matters just as much as volume: bring an insulated bottle, locate shade stations, and ensure seated, wheelchair, or mobility-aid athletes have reachable bottle mounts and barrier-free water access. Recognizing early dehydration signals early allows timely cooling long before heat exhaustion or heat stroke develops.",
    guided: {
      prompt:
        "During a 90-minute outdoor practice at 86°F, an athlete takes 5 scheduled water breaks of 6 ounces each (30 oz total, or 20 oz/hour) and includes electrolytes after the first hour. What makes this mid-practice plan effective?",
      choices: [
        "It pairs steady small intakes every 15 minutes with electrolytes during extended heavy sweating",
        "It lets athletes postpone drinking until minute 85 so scheduled water breaks never interrupt drills",
        "It relies on caffeinated energy beverages during humid weather to suppress thirst cues completely",
      ],
      correct: 0,
      hint: "Steady smaller sips at set intervals absorb better and prevent deficits from stacking up.",
    },
    practice: {
      prompt:
        "Midway through an August turf session, an athlete notices dark amber urine at the restroom break, a dull headache, and calf cramping. What is the safest immediate action under an adult-guided heat plan?",
      choices: [
        "Ignore the mild headache and finish full-intensity conditioning drills until the final whistle sounds",
        "Chug three liters of plain ice water all at once behind the bench without alerting the supervising adult",
        "Notify the coach or athletic trainer, move into shade to cool down, and sip water with electrolytes",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each hydration or heat-safety observation to its appropriate response level.",
      pairs: [
        ["Pale straw-colored urine and steady energy before warm-up", "Well-hydrated baseline"],
        ["Dry mouth, darker yellow urine, and mild headache at minute 40", "Early dehydration—hydrate and shade"],
        ["Confusion, stumbling, and slurred speech in high heat", "Heat stroke emergency—call 911 and cool"],
        ["Pre-packing an accessible insulated bottle mount for a 90-minute practice", "Proactive hydration logistics"],
      ],
    },
    check: {
      prompt:
        "Why does drinking excessive plain water without electrolytes during multi-hour heavy sweating create its own risk?",
      choices: [
        "Plain water blocks working muscles from burning carbohydrates during moderate outdoor training",
        "Replacing heavy sweat salt with excess plain water alone can dangerously dilute blood sodium",
        "Electrolyte beverages elevate core body temperature much faster than plain water in direct sunlight",
      ],
      correct: 1,
    },
    reteach:
      "Break hot-weather hydration into three time blocks plus one safety radar. Before practice, start hydrated (pale yellow urine, 16 oz a couple of hours ahead). During practice, drink on a clock—roughly 4 to 8 ounces every 15 to 20 minutes—and bring in sodium/electrolytes once heavy sweating passes an hour. After practice, sip steadily alongside a balanced meal rather than chugging huge volumes at once. Keep your safety radar tuned: early signs like headache, dizziness, or cramps call for immediate shade, fluids, and telling an adult; confusion or collapse is an instant 911 emergency.",
    transfer: {
      setting: "Outdoor wheelchair tennis tournament",
      prompt:
        "Kendra has two 60-minute wheelchair tennis matches on an unshaded 88°F asphalt court with a 45-minute break between rounds. Note that dark asphalt radiates extra heat near chair height. Which plan keeps her safe?",
      choices: [
        "Mount an accessible insulated bottle, sip 5 oz each changeover, cool in shade, and add electrolytes",
        "Skip drinking throughout Match 1 to avoid court delays and chug sugary soda right before Match 2 starts",
        "Stay seated on the sunny asphalt court between matches so the body stays acclimated to radiant heat",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "You are helping design a hydration checklist for a 75-minute hot-weather band or soccer rehearsal. Which combination covers pre-session, mid-session, and early-warning safety accurately?",
      choices: [
        "Skip pre-hydration, wait until students report dizziness before offering cups, and ban electrolyte drinks",
        "Rely on a single water fountain 200 yards away and judge hydration safety by whether students stop sweating",
        "Pre-hydrate 2 hours prior, schedule accessible shade breaks every 15–20 min, and pause headache or cramps",
      ],
      correct: 2,
      rubric: {
        what: "Constructs an accessible hot-weather hydration plan covering timing, fluid/electrolyte balance, and early-warning responses",
        notYet: "Waits for severe thirst or dizziness before offering fluids, ignores shade/electrolytes, or omits adult notification.",
        partly: "Schedules water breaks during practice, yet overlooks pre-hydration, electrolytes in prolonged heat, or early dehydration signs.",
        yes: "Integrates pre-, mid-, and post-session fluid/electrolyte access with clear early-dehydration and emergency adult-response steps.",
      },
    },
  },

  "aivo.physical-education.9.carry-out-plan-reflect": {
    materials: "an 8-week grading-period activity and wellbeing log, reflection matrix, highlighter markers, and AAC or response cards",
    stimulus:
      "8-Week Grading-Period Reflection Log (Fictional Grade 9 Student — Amara): Goal: Build steady aerobic stamina and afternoon energy without joint flare-ups. Weeks 1–3: Brisk walk/jog 3×/wk (25 min) — Week 3 knee soreness noted; afternoon energy 3/5. Weeks 4–6 Adaptation: Swapped 2 sessions/wk to lap swimming and 1 to seated rowing (30 min) — knee soreness resolved; afternoon energy 4/5; mood after sessions consistently calmer. Weeks 7–8: Maintained 3×/wk mix + added 10-min mobility cooldown — RPE steady at 5/10, sleep improved by 35 min/night on active days.",
    teach:
      "Carrying out a personal fitness plan across an entire grading period teaches far more than any single workout because real life brings midterms, weather shifts, schedule crunches, and minor soreness. Meaningful reflection connects objective activity records—frequency, session type, and perceived exertion—with whole-person indicators like afternoon energy, mood, sleep quality, and physical comfort. Rather than judging yourself against peers or treating a plan adjustment as quitting, treat mid-term changes like swapping high-impact running for swimming or hand-cycling as smart problem-solving. Reviewing eight weeks of honest notes reveals which habits actually fit your body and life so you can carry them into the next term.",
    guided: {
      prompt:
        "Reviewing Amara's 8-week reflection log, what is the strongest evidence-based conclusion she can draw when planning her next grading period?",
      choices: [
        "Her plan fell short in Week 3 because she adapted her routine instead of running through knee soreness",
        "Combining lap swimming and seated rowing kept consistency high, eased knee soreness, and lifted energy",
        "She should drop endurance tracking next term because mood and sleep notes do not count as valid data",
      ],
      correct: 1,
      hint: "Compare Weeks 1–3 with Weeks 4–8 across comfort, consistency, and afternoon energy.",
    },
    practice: {
      prompt:
        "Across an eight-week term, Marcus notices in his private log that his Thursday evening workouts always get skipped because of robotics club, leaving him frustrated. What is the most constructive plan revision for next term?",
      choices: [
        "Move Thursday's session to a realistic Tuesday or Saturday slot that fits smoothly around robotics club",
        "Keep Thursday locked on paper and criticize himself in his journal whenever robotics runs past six",
        "Double Wednesday's workout load to two straight hours every week to compensate for missing Thursdays",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each pattern found in a grading-period activity log to the reflective takeaway it supports.",
      pairs: [
        ["Energy ratings rise from 2/5 to 4/5 on days with 25-minute movement", "Positive mood-energy link"],
        ["Shoulder tightness appears after back-to-back heavy push days", "Need for spacing or swap"],
        ["Morning sessions happen 90% of the time; 8 PM sessions happen 20%", "Schedule-fit insight"],
        ["Same 30-minute route drops from RPE 7/10 in Week 1 to RPE 5/10 in Week 8", "Endurance adaptation"],
      ],
    },
    check: {
      prompt:
        "Why do high-school wellness logs track subjective markers like mood, stress relief, and daytime energy alongside workout minutes?",
      choices: [
        "Because PE instructors grade learners higher whenever they write cheerful emotions after every session",
        "Because total weekly minutes alone reveal whether a student picked the most popular sport in school",
        "Because energy, comfort, and stress patterns show whether a routine truly supports long-term wellbeing",
      ],
      correct: 2,
    },
    reteach:
      "A grading-period reflection is a practical review, never a verdict on your worth or body. Lay your eight-week record out and sort entries into three columns: What Worked (activities that felt doable and lifted energy or focus), What Friction Showed Up (time clashes, boredom, or joint discomfort), and What I'll Keep or Tweak Next Term. Honoring comfort, enjoyment, and realistic schedules—including seated, aquatic, or adapted options—turns short-term assignments into habits you actually want to sustain.",
    transfer: {
      setting: "Transition into winter term",
      prompt:
        "Elena walked outdoors three evenings a week during fall term and noted calmer sleep, but winter darkness and icy sidewalks cut her Week 8 sessions in half. How should she apply her term reflection to winter?",
      choices: [
        "Pause all movement until spring arrives because outdoor evening walking was her only effective habit",
        "Keep her proven 3×/week rhythm by shifting indoors to cycling, home mobility, or an indoor track",
        "Force outdoor walks on unlit icy sidewalks without traction gear so her original log never changes",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "After nine weeks, Tobias's log shows 24 of 27 planned sessions completed, steadier focus in third-period algebra, and lingering wrist stiffness only on heavy floor-pushup days. Which next-term reflection statement best uses his data?",
      choices: [
        "Keep the 3×/week routine aiding algebra focus and swap floor pushups for elevated or band presses",
        "Discard the entire fitness plan because three missed sessions and wrist stiffness signal poor commitment",
        "Ignore the recurring wrist stiffness and add fifty extra floor pushups weekly until the joint toughens up",
      ],
      correct: 0,
      rubric: {
        what: "Uses multi-week log evidence (consistency, energy, mood, comfort) to identify what to sustain and what to adapt",
        notYet: "Treats normal schedule adjustments as defeat, ignores discomfort signals, or discards working habits without evidence.",
        partly: "Notes one positive or negative trend from the term log, yet proposes a vague change disconnected from the recorded data.",
        yes: "Synthesizes attendance, RPE, comfort, and mood/energy records to keep effective habits and make one targeted, sustainable adjustment.",
      },
    },
  },

  "aivo.physical-education.9.compete-with-composure": {
    materials: "a competitive sportsmanship scenario deck, officiating-channel cue card, team communication prompts, and AAC or response cards",
    stimulus:
      "High-School Match Composure Brief — Late-Game Scenario: 4th quarter, 3:10 remaining, your team trails by 4 points in a varsity/intramural basketball or wheelchair basketball game. An opposing defender sets a hard legal pick and mutters a taunt as you recover; two possessions later, the official calls a borderline traveling/push-foul against your team. Composure Protocol: (1) Pause & exhale before speaking (3-second reset); (2) Keep body language and equipment under control; (3) Re-engage teammates on the next tactical assignment; (4) Route any legitimate rule question calmly through the designated captain at a dead ball.",
    teach:
      "True competitive toughness shows up when the scoreboard is tight, a call goes against you, or an opponent tries to bait a reaction. Retaliatory shoves, sarcastic gestures, or arguing with an official surrender both tactical focus and team possession—often handing opponents free throws or technical advantages. Modeling composure means running a quick internal reset, keeping your movements within the rules, steadying teammates with clear next-play communication, and letting the captain clarify rule questions calmly during a stoppage. That discipline applies equally across standing, wheelchair, and adapted competitive formats and earns respect from teammates, officials, and opponents alike.",
    guided: {
      prompt:
        "Trailing by four points late in the match, an opponent taunts Sam after a hard defensive stop. Which response models rule-following and composure under provocation?",
      choices: [
        "Shove the opponent back discreetly along the baseline once the referee turns toward the scorer's table",
        "Halt the inbound setup to argue loudly with the opponent until the bleachers quiet down completely",
        "Take a steady breath, ignore the taunt, and call out the next defensive coverage to teammates",
      ],
      correct: 2,
      hint: "Keep focus on the next possession rather than handing the opponent control of your emotions.",
    },
    practice: {
      prompt:
        "With two minutes left in a close volleyball match, the line judge signals your spike landed just outside the antenna, though you felt it grazed the opponent's fingertips. What action keeps your team competitive and within protocol?",
      choices: [
        "Kick the volleyball away from the net so the referee is forced to reconsider the disputed touch call",
        "Rotate cleanly into serve receive and let your floor captain ask calmly at the next timeout",
        "Glare silently at the line judge while refusing to take your assigned spot for the next serve",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each high-pressure competitive reaction to whether it demonstrates composure or escalates conflict.",
      pairs: [
        ["Tapping a teammate's shoulder and signaling the next defensive set after a turnover", "Demonstrates composure"],
        ["Slamming a racquet onto the court after a disputed line call", "Escalates conflict"],
        ["Captain asking an official calmly during a dead ball which boundary line governs play", "Uses rule channel"],
        ["Mocking an opponent after scoring while ahead in the final minute", "Escalates conflict"],
      ],
    },
    check: {
      prompt:
        "Why does responding to provocation with a retaliatory foul or argument usually hurt your own team tactically, even if the opponent started it?",
      choices: [
        "Officials frequently penalize the second act, giving away points and breaking defensive focus",
        "Displaying visible frustration automatically inspires teammates to execute sharper defense next play",
        "Debating loudly during live play regularly persuades high-school officials to reverse judgment calls",
      ],
      correct: 0,
    },
    reteach:
      "Think of composure as a competitive edge rather than being passive. When provocation or a frustrating whistle hits, use the Reset–Refocus–Channel routine: Reset your breath and posture (or wheel position) so your hands stay off opponents and equipment stays safe; Refocus your voice or AAC/hand signal on the very next tactical cue your team needs; Channel any legitimate rule check calmly through the captain at a dead ball. Staying poised denies opponents the distraction they wanted and keeps every athlete safe.",
    transfer: {
      setting: "Intramural ultimate disc semifinal",
      prompt:
        "In self-officiated ultimate disc, an opposing player loudly calls a foul that Maya strongly believes never occurred while her team trails by one point. Under Spirit of the Game composure standards, what should Maya do?",
      choices: [
        "Shout back that the opponent calls fake fouls every game and refuse to hand over the disc",
        "Walk directly off the field mid-point so the semifinal cannot resume without an adult official",
        "State her view calmly in one sentence, apply the contest rule, and reset cleanly on defense",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "During a heated unified wheelchair soccer scrimmage, a teammate gets frustrated by a missed call and begins shouting toward the student referee. Which action best models leadership and competitive composure?",
      choices: [
        "Join your teammate in confronting the student referee loudly so your teammate feels backed up",
        "Roll beside your teammate, cue a calm reset, refocus on defense, and leave questions to the captain",
        "Tell your teammate to check the opposing striker hard on the next play to even up the missed call",
      ],
      correct: 1,
      rubric: {
        what: "Models rule-following, de-escalation, and tactical refocus when behind, provoked, or facing a disputed call",
        notYet: "Chooses retaliation, equipment slams, or vocal confrontation with officials or opponents during live play.",
        partly: "Avoids physical retaliation, yet lingers on the disputed call or allows frustration to stall team focus.",
        yes: "Executes a calm reset, preserves rule adherence, redirects teammates to the next play, and routes rule questions through the agreed channel.",
      },
    },
  },

  "aivo.physical-education.9.cpr-rate-depth": {
    materials: "an AHA hands-only CPR quick-reference card, feedback manikin checklist, AED trainer diagram, and AAC or response cards",
    stimulus:
      "AHA Adult Hands-Only CPR Criteria Sheet (For Instructor-Supervised Manikin Practice): Step 1: Check scene safety. Step 2: Tap shoulder firmly and shout 'Are you okay?' while checking for normal breathing (briefly, under 10 seconds; occasional gasping is NOT normal breathing). Step 3: Call 911 (put phone on speaker) and send someone for an AED. Step 4: Place heel of one hand on the center of the chest (lower half of the breastbone/sternum), stack other hand on top, lock elbows, shoulders directly over hands. Target Rate: 100–120 compressions per minute (50–60 compressions per 30 seconds; 200–240 per 2 minutes). Target Depth: At least 2 inches (5 cm) and no deeper than 2.4 inches (6 cm). Recoil: Allow the chest to return fully to its normal position after every push. Note: Digital checks verify protocol criteria; hands-on mastery requires live feedback-manikin sign-off, and learners who cannot perform floor compressions can direct responders, call 911, and manage AED retrieval.",
    teach:
      "When an adult or teen collapses unresponsive and is not breathing normally, immediate hands-only CPR circulates oxygenated blood to the brain and heart until an AED and emergency responders arrive. High-quality chest compressions hinge on four measurable criteria checked on an instructor's feedback manikin: hand placement on the lower half of the sternum, compression depth of at least 2 inches (5 cm) without exceeding 2.4 inches (6 cm), steady rhythm between 100 and 120 compressions per minute, and complete chest recoil between every push. Incomplete recoil prevents the heart chambers from refilling between beats, while pausing too long drops blood pressure sharply. Every student has a vital role in an emergency—performing compressions when physically able, or coaching rate/depth, calling 911 on speaker, guiding EMS, and bringing the AED.",
    guided: {
      prompt:
        "During manikin practice, the instructor's feedback gauge shows Maya's compression depth at 2.1 inches, full chest recoil, and 55 compressions in 30 seconds. How does her rhythm compare to AHA adult hands-only criteria?",
      choices: [
        "It equals 110 compressions per minute, squarely inside the 100–120 per minute target range",
        "It equals 55 compressions per minute, well below the minimum required AHA compression cadence",
        "It equals 165 compressions per minute, exceeding safe heart-chamber refill rates for adults",
      ],
      correct: 0,
      hint: "Multiply 55 compressions in 30 seconds by 2 to find the rate per minute.",
    },
    practice: {
      prompt:
        "A student's manikin readout flashes green for rate (112/min) and depth (2.2 inches), yet flashes amber for leaning on the chest between compressions. Why must the student lift palm pressure fully off the sternum between pushes?",
      choices: [
        "Leaning downward forces the compression cadence above 120 per minute during the first cycle",
        "Full chest recoil allows the heart to refill with blood before the next compression pushes it out",
        "Resting palm pressure on the center of the chest prevents AED pads from analyzing rhythm later",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each manikin feedback reading or emergency observation to the correct AHA hands-only CPR interpretation.",
      pairs: [
        ["Rate 108/min, depth 2.1 inches, full recoil", "Meets all compression criteria"],
        ["Depth 1.4 inches on an adult training manikin", "Too shallow—press at least 2 inches"],
        ["Occasional slow gasping in an unresponsive person", "Not normal breathing—start CPR"],
        ["Switching trained compressors every 2 minutes (~200–240 pushes)", "Prevents fatigue and depth drop"],
      ],
    },
    check: {
      prompt:
        "At a community recreation center, a seated wheelchair user is first to witness an adult collapse unresponsive and not breathing normally. How can this student lead an effective immediate response?",
      choices: [
        "Wait quietly at the doorway for a staff lifeguard to spot the collapsed patron since they cannot kneel",
        "Attempt to lift the unresponsive adult upright into a nearby bench before calling emergency services",
        "Check safety, call 911 on speaker, send for the AED, and coach a bystander on 100–120/min compressions",
      ],
      correct: 2,
    },
    reteach:
      "Lock in the three-part compression recipe with concrete numbers: Center, Two Inches, One-Ten, Full Lift. Place the heel of your hand on the center of the chest over the lower sternum; press straight down at least 2 inches (5 cm) up to 2.4 inches (6 cm); keep a steady tempo of 100 to 120 beats per minute (50 to 60 pushes every 30 seconds); and allow full chest recoil after every compression without resting your weight on the sternum. Remember that agonal gasps are not normal breathing, 911 and an AED come immediately, and directing responders accurately is lifesaving leadership when you cannot compress physically.",
    transfer: {
      setting: "School gym bystander emergency",
      prompt:
        "Two trained tenth-grade helpers are performing hands-only CPR on a collapsed coach while waiting for EMS. After two minutes (about 220 compressions), Helper A's shoulders tire and compression depth starts slipping. What should they do?",
      choices: [
        "Halt chest compressions completely for sixty full seconds so Helper A can stretch and drink water",
        "Swap compressors smoothly at two minutes with minimal pause so depth stays at least 2 inches",
        "Keep Helper A compressing until paramedics enter the gym so hand position on the sternum never shifts",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Before receiving live instructor sign-off on an adult feedback manikin, which set of parameters accurately states AHA adult hands-only CPR criteria?",
      choices: [
        "Lower sternum, 100–120/min, depth 2–2.4 in (5–6 cm), full chest recoil, minimal pauses",
        "Upper collarbones, 70–80/min, depth 1 in (2.5 cm), steady palm pressure held between pushes",
        "Left ribcage edge, 140–160/min, depth 3.5 in (9 cm), pausing every 15 seconds to check pulse",
      ],
      correct: 0,
      rubric: {
        what: "Accurately identifies AHA adult hands-only CPR sequence, rate (100–120/min), depth (2–2.4 in), and full-recoil criteria",
        notYet: "Selects unsafe compression rates, shallow depth, leaning without recoil, or delays calling 911/starting compressions for gasping.",
        partly: "Identifies correct rate or depth individually, yet misses full recoil, proper hand placement, or responder-switch/AED coordination.",
        yes: "Combines scene safety, 911/AED activation, lower-sternum placement, 100–120/min rate, 2–2.4 in depth, and full chest recoil accurately.",
      },
    },
  },

  "aivo.physical-education.9.lifetime-activity-core": {
    materials: "a lifetime-activity technique card (tennis/wheelchair tennis, swimming, indoor climbing), grip and stance diagrams, and AAC or response cards",
    stimulus:
      "Lifetime-Activity Core Technique Brief — Pairing Two Foundational Skills in Practice: (A) Tennis / Wheelchair Tennis: Ready position (neutral athletic stance or mobile 45-degree chair angle, continental/eastern grip) paired with smooth low-to-high contact and recovery toward center court (two bounces permitted in wheelchair tennis). (B) Lap Swimming / Adaptive Aquatics: Streamlined horizontal body alignment (eyes down, hips near surface) paired with rhythmic side-turn breathing timed with arm pull rather than lifting the head straight up. (C) Indoor Climbing / Adaptive Top-Rope: Quiet, deliberate foot/prosthetic placement paired with three-point contact while shifting hips close to the wall before reaching upward.",
    teach:
      "Lifetime activities like tennis, wheelchair tennis, swimming, and climbing stay engaging for decades because they scale across ages, settings, and mobility profiles. Moving from isolated beginner drills to genuine competence means linking two core techniques smoothly in practice—for instance, pairing a balanced ready position or chair angle with a clean forehand swing and recovery, or timing a side breath to the body roll of a freestyle stroke instead of lifting your chin. Focusing on two complementary cues keeps attention clear without overwhelming working memory. Digital practice here builds tactical and cue recognition; an authorized PE educator observes your live adapted or standing skill execution.",
    guided: {
      prompt:
        "During freestyle swim practice, Jonah lifts his chin straight forward every time he breathes, which causes his hips and legs to sink and increases drag. Which two-cue pairing corrects his practice lap?",
      choices: [
        "Kick rapidly with locked knees while keeping the chin lifted high above the waterline continuously",
        "Keep eyes looking downward in streamline and roll the body smoothly to take a side breath",
        "Hold the breath across an entire 25-meter length so no head or shoulder rotation occurs at all",
      ],
      correct: 1,
      hint: "Look at Option B in the brief: horizontal alignment stays intact when breathing rotates with the body rather than lifting the chin.",
    },
    practice: {
      prompt:
        "In indoor top-rope climbing practice, Priya pulls heavily with bent arms on every hold while her feet dangle away from the wall, tiring her forearms early. Which two core techniques should she combine?",
      choices: [
        "Leap dynamically between upper handholds so she avoids relying on small lower footholds completely",
        "Keep hips angled far back from the wall while gripping every plastic hold at maximum finger squeeze",
        "Hang on straighter arms, place feet deliberately, and keep hips close to the wall before reaching",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each lifetime-activity practice focus to the two-technique pairing that best supports fluid execution.",
      pairs: [
        ["Wheelchair tennis baseline rally", "45-degree chair angle + low-to-high stroke recovery"],
        ["Freestyle aquatic lap efficiency", "Horizontal streamline + rhythmic side-turn breathing"],
        ["Top-rope indoor wall ascent", "Deliberate foot placement + hips close on three points"],
        ["Standing tennis volley exchange", "Continental grip ready position + compact punch step"],
      ],
    },
    check: {
      prompt:
        "In wheelchair tennis rules, why is allowing up to two bounces (with the first bounce inside the court) paired with angled chair positioning such an effective tactical foundation?",
      choices: [
        "It allows time to roll into a forward-angled strike path and recover smoothly after contact",
        "It eliminates any need to read incoming shot depth or maintain consistent racquet grips in play",
        "It requires wheelchair players to let every single ball bounce twice before attempting a return",
      ],
      correct: 0,
    },
    reteach:
      "Every lifetime sport rests on pairs of habits that make each other easier: Preparation + Execution. In court sports, setting your stance or angled wheelchair early gives you time for a clean contact point and smooth recovery. In swimming, looking down keeps hips buoyant so rotating to breathe feels effortless. In climbing, trusting footwork and keeping hips close to the wall frees your hands from over-gripping. Choose one activity you genuinely enjoy, link two foundational cues at comfortable practice pace, and refine them with your PE teacher's feedback.",
    transfer: {
      setting: "Community recreation tennis court",
      prompt:
        "On a weekend recreation court, Luis hits accurate forehands when stationary, yet struggles on consecutive rally balls because he watches his shot land before moving back. Which second technique should he link to his forehand?",
      choices: [
        "Rotate grips between every stroke while standing still at the sideline until the opponent hits back",
        "Swing at maximal power on every groundstroke so opponents rarely get a chance to return the rally",
        "Link each follow-through to an automatic recovery step or push back toward center ready position",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Elena selects adaptive lap swimming for her Grade 9 lifetime-activity unit and wants a two-point practice focus to share with her PE instructor. Which plan links two core techniques accurately?",
      choices: [
        "Pair high-chin forward breathing with wide scissor kicks to push more water backward each stroke",
        "Pair streamlined horizontal alignment with rhythmic side-turn breathing timed to the arm pull",
        "Focus exclusively on slapping the pool wall louder while ignoring horizontal streamline and breath timing",
      ],
      correct: 1,
      rubric: {
        what: "Pairs two foundational lifetime-activity techniques logically to build coordinated, inclusive practice execution",
        notYet: "Chooses single-cue effort or mechanics that create drag, over-gripping, or off-balance recovery.",
        partly: "Identifies one solid foundational cue, yet omits a complementary preparation, breathing, or recovery habit.",
        yes: "Links two complementary core techniques accurately for a chosen standing or adapted lifetime activity.",
      },
    },
  },

  "aivo.physical-education.9.mentor-newer-player": {
    materials: "a peer-mentoring consent and STEP adaptation checklist, single-cue feedback cards, and AAC or response cards",
    stimulus:
      "Peer-Mentoring Protocol Card — Consent + Observe + Adapt: (1) Ask Consent First: 'Would you like one quick tip or a demonstration before your next try?' (Never grab a peer's arm, equipment, or wheelchair without explicit permission.) (2) Give One Observable Cue: Focus on one clear, actionable point rather than five corrections at once. (3) Watch & Adjust Pace (STEP): If the first try shows the drill is too hard or cramped, adapt Space, Task, Equipment, or People rather than repeating the exact same phrase louder. (4) Check In: Ask how the adjustment felt and let the newer player set the pace.",
    teach:
      "Mentoring a newer or younger player is a leadership skill built on consent, observation, and responsive pacing—not lecturing. Starting by asking permission shows respect for the learner's autonomy and body, especially when someone uses adaptive equipment, a prosthetic, or a wheelchair that should never be touched or moved without explicit invitation. Giving one concrete cue at a time keeps confidence high, and watching their first attempt tells you whether to slow down, shorten the distance, swap to a lighter ball, or model the motion silently. Adjusting your support to match their response turns frustrating trial-and-error into encouraging progress.",
    guided: {
      prompt:
        "Alex is mentoring a seventh grader learning an underhand badminton serve. On the first two attempts, the shuttle misses the racquet completely while Alex repeats 'hit it cleaner' louder. What adjustment best follows the mentoring protocol?",
      choices: [
        "Take the badminton racquet out of the student's hand and demonstrate ten serves in a row yourself",
        "List six detailed footwork, grip, wrist, and stance corrections all before their third service try",
        "Ask permission to simplify, shorten target distance, and offer one cue on waist-height shuttle release",
      ],
      correct: 2,
      hint: "When a first attempt struggles, change one task or cue element thoughtfully instead of repeating vague words.",
    },
    practice: {
      prompt:
        "During a unified floor-hockey clinic, Riley notices a newer wheelchair player's chair is angled slightly away from the passing lane. What is the respectful first step before suggesting a positioning change?",
      choices: [
        "Ask if they would like a positioning tip and discuss chair angle without touching the chair handles",
        "Step quietly behind the wheelchair and pivot it toward the target lane so they feel the angle directly",
        "Tell the station group loudly to pass only to standing teammates until the newer athlete repositions",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each peer-mentoring move to the mentoring standard it reflects.",
      pairs: [
        ["Asking 'Want a cue on release angle or one more practice try first?'", "Consent-based coaching"],
        ["Swapping a hard volleyball for a lighter trainer ball after sore forearms", "STEP equipment adaptation"],
        ["Giving four technical corrections before the learner tries once", "Cognitive overload"],
        ["Modeling a clean pass silently alongside an AAC cue card when requested", "Accessible pacing"],
      ],
    },
    check: {
      prompt:
        "Why is limiting feedback to one specific observable cue—such as 'point your elbow at the target'—more effective for a beginner than listing every technical flaw you spot?",
      choices: [
        "Because younger or newer players cannot learn sports vocabulary until eleventh grade PE",
        "Because a learner can test one concrete cue per try and immediately feel whether it helped",
        "Because school mentoring rubrics forbid peer leaders from observing more than one trial per drill",
      ],
      correct: 1,
    },
    reteach:
      "Great peer coaches follow a simple four-beat loop: Ask, Offer One, Watch, Adapt. Ask before giving advice or stepping into someone's space; never touch a peer's body, assistive device, or wheelchair without explicit permission. Offer one concrete cue they can picture right away. Watch their try without interrupting mid-motion. If the cue does not click, adapt the setup—move closer, slow the toss, or switch equipment—rather than blaming effort or repeating identical instructions.",
    transfer: {
      setting: "Youth community basketball clinic",
      prompt:
        "At a Saturday youth clinic, Sam mentors an eight-year-old who struggles to reach a ten-foot hoop with a regulation basketball and looks discouraged after three airballs. Which pacing adaptation best supports learning?",
      choices: [
        "Lower the rim or use a lighter youth ball closer in, and reinforce one smooth upward arc cue",
        "Keep the ten-foot rim and full-size ball unchanged so the child builds toughness right from day one",
        "Walk through five separate corrections on feet, knees, elbow, wrist, and eyes before the fourth attempt",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Jordan is paired to mentor a classmate trying archery for the first time. After Jordan's first cue on finger placement, the classmate still looks hesitant about drawing the string smoothly. What demonstrates responsive, consent-based mentoring?",
      choices: [
        "Grab the classmate's drawing elbow firmly to raise it into alignment while telling them to loosen up",
        "Repeat the exact same finger-placement cue louder from behind the line until the draw straightens out",
        "Check in kindly, offer a lighter training band with permission, and share one smooth elbow-back cue",
      ],
      correct: 2,
      rubric: {
        what: "Mentors a newer player using explicit consent, single-cue clarity, and responsive STEP pacing adjustments",
        notYet: "Touches a peer or mobility device without consent, repeats vague cues louder, or overloads beginners with multiple corrections.",
        partly: "Maintains an encouraging tone, yet repeats the same drill unmodified when the learner's first try signals a needed change.",
        yes: "Requests consent, delivers one clear cue, observes the response, and adapts space, equipment, or pace to fit the learner.",
      },
    },
  },

  "aivo.physical-education.9.plan-stress-week": {
    materials: "a 7-day high-school weekly block planner, recovery-menu cards, color-coded highlighters, and AAC or response cards",
    stimulus:
      "Demanding Week Calendar Snapshot (Fictional Grade 9 Student — Chloe): Mon: Algebra test review (3:30–5:00 PM), band rehearsal (5:30–7:00 PM). Tue: Biology lab report due Wed, family dinner (6:30 PM). Wed: English essay peer review, club meeting (3:30–4:30 PM). Thu: World History quiz, physical therapy/mobility session (4:30–5:15 PM). Fri: Lab practical + evening game. Available Recovery Anchors: Fixed 8-hour sleep block (10:30 PM–6:30 AM) + daily 15-minute movement/decompression slots (brisk walk, seated stretch, wheelchair roll, or quiet breathing) scheduled directly alongside academic blocks.",
    teach:
      "During exam weeks, concert runs, or heavy sports schedules, recovery is usually the first thing squeezed off the page unless it is scheduled with the same priority as homework. Putting short 10-to-20-minute movement breaks and a protected sleep window directly onto the weekly calendar keeps stress hormones from compounding across consecutive late nights. Even brief low-barrier movement—a brisk walk around the block, seated shoulder mobility, a neighborhood roll, or gentle stretching—helps down-regulate nervous-system tension and restores study focus. Every learner experiences stress differently; private feelings are never graded as wrong, and the goal is building a realistic week that honors your actual commitments and energy.",
    guided: {
      prompt:
        "Looking at Chloe's demanding week, which scheduling move best protects recovery without creating an impossible Monday-through-Thursday workload?",
      choices: [
        "Block a 10:30 PM–6:30 AM sleep window and schedule a 15-minute movement reset between afternoon tasks",
        "Eliminate all breaks Monday through Thursday and plan to catch up by sleeping 14 hours on Saturday",
        "Schedule a 90-minute maximal gym workout at 9:30 PM every night to exhaust exam nerves before bed",
      ],
      correct: 0,
      hint: "Short, scheduled daily movement resets plus protected sleep sustain focus better than late-night extremes.",
    },
    practice: {
      prompt:
        "On Tuesday evening, Tariq still has 45 minutes of biology reading left at 10:15 PM, and his protected bedtime is 10:30 PM. Which stress-management decision aligns with protecting sleep and next-day performance?",
      choices: [
        "Stay awake past 1:00 AM rereading every chapter twice while drinking caffeinated soda to stay alert",
        "Skip Wednesday morning classes altogether so he can sleep until noon and read biology afterward",
        "Stop at 10:30 PM for sleep and finish reading during a planned 20-minute morning or study-hall slot",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each demanding-week habit to its likely effect on stress regulation and weekly stamina.",
      pairs: [
        ["Scheduling a 15-minute seated stretch or walk after 50 minutes of studying", "Restores focus and lowers tension"],
        ["Sacrificing 3 hours of sleep two nights in a row to cram", "Compounds fatigue and anxiety"],
        ["Writing sleep and movement blocks onto the same planner as deadlines", "Protects recovery proactively"],
        ["Saying 'no' to one optional extra event during finals week", "Creates realistic margin"],
      ],
    },
    check: {
      prompt:
        "Why does placing short movement breaks onto a busy week's calendar work better than waiting until 'all homework is completely done' to move or rest?",
      choices: [
        "Because scheduling brief movement breaks replaces the need to review notes before major assessments",
        "Because open-ended study expands all evening, while planned short resets preserve energy and focus",
        "Because high-school students are physiologically unable to retain study material after 4:00 PM daily",
      ],
      correct: 1,
    },
    reteach:
      "When a week looks crowded, zoom out to the calendar before stress peaks. First, anchor your non-negotiable sleep window (aiming toward 8 hours) so late-night fatigue does not snowball into Thursday burnout. Second, drop one short 10-to-20-minute movement or decompression block into each day—walking, stretching, rolling outdoors, or paced breathing—right between major work blocks. Third, look honestly for one optional commitment to trim or postpone. Protecting small daily anchors beats heroic all-nighters every single time.",
    transfer: {
      setting: "Theater tech week plus midterms",
      prompt:
        "During spring musical tech week, rehearsals run until 7:30 PM nightly while two midterms land on Friday. How can Avery design a realistic recovery plan inside that schedule?",
      choices: [
        "Skip snacks between school and rehearsal so every spare minute goes toward cramming notes backstage",
        "Add strenuous two-hour late-night workouts after 8:00 PM rehearsals to burn off midterm stress",
        "Pack snacks, schedule a 12-minute seated stretch before rehearsal, and protect an 8-hour sleep block",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "You have three major assessments, a family obligation, and two club practices next week. Which calendar strategy best demonstrates high-school stress-management planning?",
      choices: [
        "Map deadlines, place consistent sleep and daily 15-minute movement breaks on the grid, and trim one extra",
        "Leave sleep and movement off the calendar so rest happens only if every assignment ends before 5:00 PM",
        "Stack study blocks back-to-back until midnight all week and plan one exhausting two-hour Sunday workout",
      ],
      correct: 0,
      rubric: {
        what: "Builds a demanding-week plan integrating protected sleep, brief accessible movement breaks, and realistic boundaries",
        notYet: "Schedules back-to-back cramming without sleep anchors, drops all movement, or adds exhausting late-night workouts.",
        partly: "Includes either sleep protection or movement breaks, yet leaves recovery unscheduled until all tasks are finished.",
        yes: "Places protected sleep, short daily movement/decompression resets, and realistic workload margins directly on the weekly calendar.",
      },
    },
  },

  "aivo.physical-education.9.refine-with-feedback": {
    materials: "a two-point technique feedback sheet, tablet/clip-review checklist, visual form diagrams, and AAC or response cards",
    stimulus:
      "Two-Point Video & Coach Feedback Card (Fictional Grade 9 Athlete — Keiko, Skill: Volleyball / Seated Volleyball Forearm Pass): Baseline Observation — Cue 1 (Platform Angle): Arms swing upward past shoulder height, popping passes straight up. Cue 2 (Contact Point): Ball frequently contacts fists/wrists unevenly instead of flat forearms. Revision Target: (1) Angle flat forearm platform gently toward the setter with minimal shoulder swing; (2) Meet the ball consistently on the fleshy middle forearm zone. Second-Clip Verification: 7 of 10 passes reach setter zone cleanly with flat contact.",
    teach:
      "Video clips and coach checklists turn vague impressions like 'my form felt weird' into two specific, observable technique checkpoints you can actually refine. Naming exactly two linked technique points—such as platform angle and forearm contact spot in volleyball, or wrist stability and elbow height in seated archery—focuses your practice without scattering attention across ten details at once. After applying those two cues in deliberate repetitions, reviewing a second clip or coach note verifies whether the mechanics genuinely shifted rather than relying on memory alone. Digital review here sharpens error-spotting and revision planning; live physical execution is verified by your PE educator.",
    guided: {
      prompt:
        "In Keiko's baseline clip, her passes pop straight up and drift sideways because her arms swing too high and contact her wrists. Which practice plan directly applies both named feedback points?",
      choices: [
        "Focus mainly on calling the ball louder while swinging both arms faster to add height to each pass",
        "Drill slow tosses targeting angled flat forearms and mid-forearm contact, then film a check clip",
        "Switch straight to overhead jumping spikes because forearm passing rarely determines game rallies",
      ],
      correct: 1,
      hint: "Target the two exact observable checkpoints named on the feedback card and re-check them on video.",
    },
    practice: {
      prompt:
        "Coach Patel gives Devon two named cues for his basketball or wheelchair basketball set shot: (1) elbow stacked directly beneath the ball, and (2) balanced wrist snap finishing toward the rim. What makes this two-point sheet actionable?",
      choices: [
        "Both checkpoints are visible on video and can be verified independently on every practice shot",
        "Naming two checkpoints guarantees every set shot will drop in without extra deliberate reps",
        "Both cues focus on outscoring teammates in scrimmages instead of observable joint alignment",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each video-feedback scenario to the most effective refinement step.",
      pairs: [
        ["Clip shows elbow flaring wide and off-hand pushing sideways on shot", "Isolate those two cues in close-range form reps"],
        ["Athlete tries to fix seven unrelated mechanics in one 10-minute drill", "Narrow back to two named priorities"],
        ["Second clip confirms Cue 1 improved while Cue 2 still drifts under fatigue", "Keep Cue 1 steady and drill Cue 2 specifically"],
        ["Coach says 'look more athletic' without naming any body position", "Request two observable form checkpoints"],
      ],
    },
    check: {
      prompt:
        "Why is filming or getting a second check AFTER practicing two cues essential to genuine skill refinement?",
      choices: [
        "Because students are expected to upload practice clips to public feeds for classmate rankings",
        "Because neuromuscular habits cannot adapt after age fourteen without slow-motion stadium cameras",
        "Because internal feel can mislead, so observable evidence confirms whether both cues truly shifted",
      ],
      correct: 2,
    },
    reteach:
      "Refining a skill with feedback works best as a tight three-step cycle: Pinpoint Two, Drill Slow, Re-Check. First, translate feedback into two clear visual landmarks—like 'flat forearms' and 'quiet shoulder angle' or 'upright trunk' and 'smooth push recovery'. Second, practice those two landmarks at a controlled pace where you can feel the difference without rushing. Third, compare a fresh clip or coach check against your baseline to see which cue locked in and which still needs targeted reps.",
    transfer: {
      setting: "Adaptive archery form review",
      prompt:
        "On a side-angle video of Noah's seated archery shot, his instructor marks two points: (1) front shoulder shrugging upward toward his ear, and (2) drawing hand drifting off his jaw anchor before release. Which revision cycle addresses both cues?",
      choices: [
        "Drill close targets lowering the bow shoulder and holding jaw anchor steady, then re-film same angle",
        "Move twenty meters farther from the target right away so distance pressure fixes both habits together",
        "Purchase lighter carbon arrows immediately so front-shoulder shrug no longer changes arrow grouping",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Mia receives coach feedback on two pickleball backhand cues: (1) paddle face slightly open at contact, and (2) compact swing finishing above the net tape. After ten minutes of partner feeds, how should she verify real refinement?",
      choices: [
        "Switch straight to forehand drives because ten minutes of partner feeds guarantees permanent change",
        "Review a check clip or coach tally against both named cues to confirm improvement before live rallies",
        "Ask a spectator whether her backhand looked smoother overall without checking either paddle landmark",
      ],
      correct: 1,
      rubric: {
        what: "Applies two named observable technique cues from video or teacher feedback and verifies change with follow-up evidence",
        notYet: "Ignores the named checkpoints, chases vague impressions, or adds unrelated changes without re-checking the two cues.",
        partly: "Practices one of the named cues thoughtfully, yet skips verifying the second cue with follow-up observation.",
        yes: "Targets both named observable checkpoints in controlled reps and uses follow-up video or coach evidence to confirm refinement.",
      },
    },
  },

  "aivo.physical-education.9.review-week-nonjudgment": {
    materials: "a 5-day neutral fueling and energy log, hunger/fullness awareness scale, highlighter pens, and AAC or response cards",
    stimulus:
      "Neutral 5-Day Fueling & Energy Observation Log (Fictional Grade 9 Student — Rowan, Nonjudgmental Pattern Check): Mon: Skipped breakfast; lunch 12:15 PM (wrap + fruit); 3:30 PM track/wheelchair practice -> noted shaky focus and low energy (2/5). Tue: Oatmeal + peanut butter 7:15 AM; lunch 12:15 PM; yogurt + pretzels 2:45 PM -> steady practice stamina (4/5). Wed: Toast 7:20 AM; lunch 12:15 PM; no afternoon snack -> strong hunger and sluggish legs/arms at 4:00 PM (2/5). Thu: Egg sandwich + orange 7:15 AM; lunch 12:15 PM; granola bar + water 2:50 PM -> focused and alert through 5:00 PM (5/5). Fri: Skipped breakfast; lunch 12:15 PM; crackers 3:00 PM -> headache before lunch, moderate afternoon energy (3/5).",
    teach:
      "Reviewing a week of eating through a nonjudgmental lens focuses entirely on physiology—how meal timing, hydration, and nutrient balance relate to hunger, focus, and physical stamina—rather than labeling foods as 'good' or 'bad' or evaluating body size. Patterns jump off the page when you pair neutral meal notes with energy ratings: skipping breakfast or going four hours between lunch and after-school practice often explains afternoon headaches or sluggishness far better than willpower ever could. Using factual, body-neutral language supports healthy lifelong fueling habits and avoids guilt or restrictive dieting cycles. Every family's budget, culture, schedule, and sensory food preferences are respected equally when looking for realistic fueling tweaks.",
    guided: {
      prompt:
        "Examining Rowan's neutral five-day log, what physiological pattern best explains the difference between Tuesday/Thursday energy (4–5/5) and Monday/Wednesday practice energy (2/5)?",
      choices: [
        "Skipping breakfast and afternoon snacks improved athletic focus by keeping digestion completely empty",
        "Eating fruit alongside a lunchtime wrap caused the steep afternoon fatigue on Monday and Wednesday",
        "Days pairing a balanced breakfast with an afternoon snack consistently produced steadier practice energy",
      ],
      correct: 2,
      hint: "Compare the breakfast and 2:45–2:50 PM snack columns on high-energy days versus low-energy days.",
    },
    practice: {
      prompt:
        "Which log entry uses genuinely nonjudgmental, body-neutral language to document a fueling observation?",
      choices: [
        "'Ate cheesy pasta for lunch today; felt guilty and need to run extra laps in gym class to burn it off'",
        "'Went five hours between breakfast and lunch; noticed strong hunger and drifting fourth-period focus'",
        "'Had a cheat snack after seventh period, so tomorrow I will skip breakfast to balance the week out'",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each journal note to whether it reflects neutral physiological observation or judgmental food/body messaging.",
      pairs: [
        ["'Adding fruit and nuts at 3:00 PM kept my focus steady through rehearsal'", "Neutral physiological observation"],
        ["'Eating toast and yogurt counts as being bad on a training day'", "Judgmental food labeling"],
        ["'Skipped water and breakfast; noticed a dull headache by 11:00 AM'", "Neutral physiological observation"],
        ["'Must earn dinner by adding extra cardio after practice'", "Judgmental food labeling"],
      ],
    },
    check: {
      prompt:
        "Why does nutrition science discourage sorting foods into moral labels like 'clean' versus 'guilty' when teens review their eating patterns?",
      choices: [
        "Moralizing food fuels shame and restriction instead of helping teens read genuine hunger and energy",
        "Sorting meals into 'good' and 'bad' lists simplifies exact vitamin tracking during busy school weeks",
        "Body-neutral wording stops teen athletes from including carbohydrates and protein in afternoon snacks",
      ],
      correct: 0,
    },
    reteach:
      "Read a weekly fueling log the same way an engineer reads a battery graph: look for timing gaps, steady refills, and how your energy responds—never for moral grades. Ask factual questions: Where did long gaps between meals leave me foggy or overly hungry? Which easy combinations of familiar cultural or household foods—carbohydrates for quick fuel, protein or healthy fats for staying power, plus water—helped me feel steady through afternoon classes or practice? Keeping food words neutral protects both physical energy and mental wellbeing.",
    transfer: {
      setting: "After-school adaptive robotics and PE",
      prompt:
        "Sasha eats school lunch at 11:15 AM and does not get home for dinner until 6:30 PM. Her neutral log shows irritability and low energy every afternoon around 4:00 PM. Which realistic fueling tweak respects her routine?",
      choices: [
        "Ignore afternoon hunger signals until 6:30 PM because eating snacks between meals hurts concentration",
        "Pack an accessible, sensory-friendly 3:00 PM snack (such as cheese and crackers) plus water",
        "Skip school lunch at 11:15 AM so she arrives home much hungrier for her family dinner at 6:30 PM",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "After logging five days neutrally, Marco notices he feels energized on days he drinks water and pairs breakfast carbs with protein, and drained on mornings he grabs nothing. Which summary reflects nonjudgmental pattern analysis?",
      choices: [
        "Missing breakfast proves I lack personal discipline, so I should cut out afternoon snacks to make up for it",
        "Daytime energy swings come strictly from willpower, so keeping factual meal-timing notes offers no real value",
        "Balanced morning carbs, protein, and water match steadier classes, so I will prep a grab-and-go breakfast",
      ],
      correct: 2,
      rubric: {
        what: "Interprets a weekly fueling log with neutral, body-respectful language to link meal patterns with hunger and energy",
        notYet: "Uses moralized food labels, restrictive compensation rules, or body-shaming judgments when reading a meal log.",
        partly: "Spots a hunger or energy trend in the log, yet mixes in mild guilt phrasing or overlooks a practical timing adjustment.",
        yes: "Uses strictly neutral physiological observations to connect meal timing and balance to energy/hunger and picks a realistic tweak.",
      },
    },
  },

  "aivo.physical-education.9.structure-practice-session": {
    materials: "a 45-minute practice-session planner template, warm-up/drill/transfer cue cards, court cones, and AAC or response cards",
    stimulus:
      "45-Minute Skill-Practice Blueprint (Skill Example: Soccer / Adaptive Wheelchair Soccer Crisp Inside-Foot or Bumper Pass): Block 1 — Dynamic Warm-Up (8 min): Gradual pulse-raiser (light jog, brisk wheeling, or seated arm cycles) + dynamic hip/shoulder/ankle mobility + short low-intensity passing touches. Block 2 — Focused Skill Drill (15 min): Partner gate passing with two named form cues (plant/alignment + follow-through) and feedback pauses. Block 3 — Game Transfer (17 min): Modified 4v2 or 3v3 keep-away adding a live defender, passing decisions, and space movement. Block 4 — Cool-Down & Debrief (5 min): Easy movement taper, breathing reset, and one transfer reflection. Total = 45 minutes.",
    teach:
      "Effective high-school practices follow a purposeful arc—Warm-Up, Focused Drill, Game Transfer, and Cool-Down—because bodies and brains learn best when challenge ramps up step by step. A dynamic warm-up raises muscle temperature and prepares joints using motions that mirror the upcoming sport, avoiding cold high-intensity bursts. Next, a focused drill strips away extra chaos so you can groove clean technique with feedback, before a modified game transfer reintroduces real opponents, spacing, and decision-making so the skill actually holds up in play. Whether adapted for seated, wheelchair, or standing athletes, keeping those phases in order bridges the gap between looking crisp in lines and executing during a real match.",
    guided: {
      prompt:
        "A student team starts its 45-minute badminton practice with 35 minutes of cold full-power smash contests and ends with 10 minutes of slow shuttle tosses. What structural flaw limits both safety and transfer?",
      choices: [
        "Skipping dynamic warm-up risks shoulder strain, and ending on isolated tosses misses game transfer",
        "Devoting an entire 45-minute practice period to a single net sport breaks high-school PE safety rules",
        "Starting with maximal smashes before tosses works best because cold shoulders produce cleaner angles",
      ],
      correct: 0,
      hint: "Check the sequence in the blueprint: prepare tissues dynamically first, groove the cue second, and apply under game decisions third.",
    },
    practice: {
      prompt:
        "During the Focused Drill phase of a wheelchair basketball passing session, players complete 95% of crisp stationary chest passes cleanly. How should the session move into the Game Transfer phase?",
      choices: [
        "Continue stationary partner chest passes for the final twenty minutes so completion stays at 95%",
        "Add a live defender and moving receivers in 3v2 keep-away to apply passes under real decisions",
        "End the session early because strong stationary drill percentages already prove game-ready passing",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each 45-minute practice component to its primary purpose in a well-structured session.",
      pairs: [
        ["8 minutes of progressive movement, joint circles, and easy touches", "Dynamic warm-up"],
        ["15 minutes of targeted two-cue reps with brief feedback check-ins", "Focused skill drill"],
        ["17 minutes of modified 3v3 play requiring reads against a defender", "Game transfer"],
        ["5 minutes of light movement taper and one-sentence cue debrief", "Cool-down and reflection"],
      ],
    },
    check: {
      prompt:
        "Why does exercise science favor dynamic warm-up movements—like arm swings, walking lunges, or progressive wheel pushes—over long passive static stretches right before active drills?",
      choices: [
        "Static stretching is unsafe during every part of training and must be cut from cool-downs as well",
        "Dynamic movements require zero practice minutes and remove the need for isolated technique drills",
        "Dynamic warm-ups raise muscle temperature and rehearse active range without dampening power",
      ],
      correct: 2,
    },
    reteach:
      "Picture a practice session as a three-step staircase plus a landing: Prepare, Isolate, Apply, Settle. Step 1 (Prepare) wakes up circulation and joints dynamically in motions resembling your activity. Step 2 (Isolate) gives you clean, low-pressure reps on one chosen skill so form grooves accurately. Step 3 (Apply) puts that exact skill inside a modified game with real scoring, space, and opponent choices—because skills practiced only in static lines often vanish during live play. Finally, Settle with a brief cool-down so breathing lowers and one key cue sticks.",
    transfer: {
      setting: "After-school ultimate disc practice",
      prompt:
        "You have 45 minutes to lead an inclusive ultimate disc forehand practice for both standing and seated throwers. Which session sequence fits the Warm-Up -> Drill -> Transfer -> Cool-Down model?",
      choices: [
        "8 min dynamic mobility/tosses -> 15 min gate forehands -> 17 min 3v3 mini-game -> 5 min cool-down",
        "20 min passive seated hamstring holds -> 25 min full-field scrimmage with zero forehand drill focus",
        "30 min competitive scrimmage immediately on arrival -> 15 min dynamic shoulder warm-up at the end",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "An athlete wants to improve their tennis second serve in one 45-minute session. Which written plan properly structures warm-up, focused drill, and game transfer?",
      choices: [
        "Skip warm-up, strike 100 maximal serves with no target cones, and walk directly off court afterward",
        "8 min dynamic rally warm-up -> 15 min target-box serves -> 17 min second-serve tiebreaks -> 5 min taper",
        "15 min cold static shoulder holds -> 30 min watching pro serve highlights from the sideline benches",
      ],
      correct: 1,
      rubric: {
        what: "Structures a complete practice session progressing logically from dynamic warm-up to focused drill, game transfer, and cool-down",
        notYet: "Starts with cold maximal effort, omits game-like transfer entirely, or scrambles warm-up and drill phases out of sequence.",
        partly: "Includes a sensible warm-up and isolated drill, yet stops short of modified game transfer or cool-down.",
        yes: "Orders dynamic warm-up, targeted skill drill with cues, realistic modified game transfer, and cool-down smoothly within the allotted time.",
      },
    },
  },

  // =========================================================================
  // GRADE 10 (13 skills — pe-health-g10-lessons-fall-2026)
  // =========================================================================

  "aivo.physical-education.10.adapt-to-conditions": {
    materials: "an environmental condition-adjustment matrix, court/field surface notes, fatigue-cue checklist, and AAC or response cards",
    stimulus:
      "Skill Execution Adaptation Matrix — Adjusting One Parameter to Live Conditions: (1) Headwind / Crosswind (outdoor disc, badminton, tennis): Lower trajectory angle, shorten swing/release arc, and aim slightly into crosswind rather than swinging harder. (2) Wet Turf / High-Friction Carpet / Slick Hardwood: Shorten stride or wheelchair push strokes, widen base of support, and brake earlier before cutting or turning. (3) Late-Match Fatigue: Simplify footwork/stroke mechanics to high-percentage fundamentals (deeper neutral targets, cleaner breath reset) rather than low-percentage trick shots. (4) Faster-Closing Opponent: Shorten backswing/load phase, release slightly earlier, or vary arc height to beat the close-out.",
    teach:
      "Practiced form only carries into real competition when you can scale one mechanical detail to match shifting conditions—wind gusts, slick or high-drag surfaces, late-match fatigue, or an opponent closing space quickly. Rather than abandoning fundamentals or muscling through harder, experienced high-school athletes alter one targeted variable: flattening release angle into a headwind, shortening braking steps or wheelchair push strokes on slick courts, trimming backswing length against a pressing defender, or simplifying shot selection when fatigue mounts. Seated, wheelchair, prosthetic, and standing athletes all read these same mechanical cues—traction, drag, load time, and margin for error—to keep execution reliable.",
    guided: {
      prompt:
        "During an outdoor ultimate disc unit, a strong headwind picks up and causes Sam's usual high floating forehand passes to stall and sail backward. Which single mechanical adjustment fits the condition?",
      choices: [
        "Release the disc higher into the wind with the front nose tilted steeply upward to float farther",
        "Keep the disc nose slightly down on a flatter release path with crisp spin into the headwind",
        "Switch hands mid-throw and loft the pass twenty yards above the receiver's outstretched reach",
      ],
      correct: 1,
      hint: "Look at Condition 1 in the matrix: flattening release angle reduces wind drag and prevents stalling.",
    },
    practice: {
      prompt:
        "In a morning soccer scrimmage on dew-soaked grass, defenders keep slipping when planting for sharp 90-degree cuts. What execution adjustment protects both balance and ball control?",
      choices: [
        "Take longer leaping strides and lean farther outside the base of support to sharpen every turn",
        "Keep dry-field sprint braking distances completely unchanged and brace both knees for sliding falls",
        "Use shorter adjustment steps, lower center of mass, and begin decelerating earlier before cuts",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each shifting match condition to the mechanical adjustment that keeps skill execution controlled.",
      pairs: [
        ["Strong crosswind blowing right-to-left during outdoor tennis serves", "Aim slightly right of target with controlled spin"],
        ["High-friction gym mat slowing wheelchair roll speed", "Use shorter, higher-leverage pushes and earlier turn setup"],
        ["Fourth-quarter shoulder fatigue causing late-game shot misses", "Simplify to high-percentage balanced form with breath resets"],
        ["Opponent rushing the net aggressively on every return", "Shorten backswing preparation and redirect low or lob deep"],
      ],
    },
    check: {
      prompt:
        "Why does shortening the preparation or backswing phase help more than swinging harder when an opponent suddenly increases closing pace?",
      choices: [
        "A compact load meets the contact point on time while preserving balance and directional control",
        "A shorter backswing removes the need to watch the incoming ball or align both shoulders cleanly",
        "Swinging at full maximal power slows down the opponent's defensive close-out step automatically",
      ],
      correct: 0,
    },
    reteach:
      "When conditions change mid-practice or mid-game, resist the urge to force your exact calm-weather motion harder. Instead, diagnose which force just shifted—air resistance (wind), surface friction (wet grass, glossy wood, thick carpet), internal energy (fatigue), or available time (opponent pressure)—and tune ONE parameter in response. Lowering flight angle beats wind; shorter steps or pushes tame slippery or sticky floors; a compact load handles tight pressure; and high-percentage targets protect accuracy when tired.",
    transfer: {
      setting: "Adaptive outdoor boccia on sloped grass",
      prompt:
        "Elena usually plays boccia on smooth indoor gym flooring, but today's exhibition takes place on slightly damp outdoor turf with noticeably higher rolling resistance. How should she adjust her throw or ramp angle?",
      choices: [
        "Keep her indoor release power completely identical even if balls stop short halfway to the jack",
        "Use two calibration throws to adjust release speed or ramp angle for turf drag with smooth finish",
        "Loft high bouncing throws without controlled spin so the leather balls avoid touching damp grass",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Late in the second set of a humid badminton match, Tariq notices his legs and shoulders tiring and his narrow sideline smashes landing wide. Which adjustment best adapts skill execution to fatigue?",
      choices: [
        "Swing harder for tighter sideline angles on every shuttle to end rallies on the very first strike",
        "Stop returning to center court base position between rallies so his legs save extra energy inside play",
        "Shift to deeper, higher-margin cross-court clears with steady ready stance and brief breath resets",
      ],
      correct: 2,
      rubric: {
        what: "Selects a targeted mechanical or tactical execution adjustment matched to wind, surface, fatigue, or opponent pressure",
        notYet: "Insists on unchanged calm-weather mechanics, forces harder risky swings, or compromises balance on slick surfaces.",
        partly: "Recognizes that conditions require a change, yet adjusts an unrelated factor rather than matching the specific force or constraint.",
        yes: "Modifies one precise mechanical parameter (angle, stride/push length, compact load, or margin) directly aligned with the changing condition.",
      },
    },
  },

  "aivo.physical-education.10.apply-return-protocol": {
    materials: "a clinician-led 6-stage concussion Return-to-Play (RTP) chart, symptom checklist card, fictional case cards, and AAC or response cards",
    stimulus:
      "Clinician-Led 6-Stage Graduated Return-to-Play (RTP) Protocol (CDC HEADS UP / Amsterdam Consensus Reference): Rule 0: Remove immediately on any suspected concussion—NEVER return to play the same day, and begin RTP only under healthcare-provider supervision. Stage 1: Symptom-limited daily activities (quiet home/school routine without worsening symptoms). Stage 2: Light aerobic activity (gentle walking, stationary cycling, or light wheeling; no resistance training or head impact). Stage 3: Sport-specific non-contact exercise (individual drills with movement; zero contact risk). Stage 4: Non-contact training drills (complex passing, coordination, progressive resistance). Stage 5: Full-contact practice ONLY after written medical clearance. Stage 6: Return to full competition. Progression Rule: At least 24 hours per stage completely symptom-free. Setback Rule: If ANY symptom (headache, dizziness, nausea, visual blur, brain fog, light sensitivity) returns during or after a stage, STOP immediately, rest until symptom-free for 24 hours, and drop back to the previous asymptomatic stage with clinician/athletic-trainer guidance.",
    teach:
      "A concussion is a functional brain injury whose symptoms can appear right away or hours later, and returning to contact too early risks severe second-impact complications and prolonged recovery. That is why medical guidelines mandate a clinician-led, six-stage Return-to-Play protocol rather than letting athletes or coaches judge readiness by willpower alone. Each stage intentionally introduces one new layer of demand—first mild daily life, then light heart-rate elevation, then sport motion, then complex non-contact drills, and finally medical-cleared full contact—holding at least 24 symptom-free hours per step so hidden symptoms surface safely before collision risk returns. If a headache, dizziness, or fogginess reappears at any stage, stopping immediately and stepping back protects long-term brain health.",
    guided: {
      prompt:
        "Fictional case: After clinician approval to start RTP, Kai completes Stage 1 and Stage 2 symptom-free (24 hours each). Ten minutes into Stage 3 individual non-contact drills, Kai develops a throbbing headache and slight dizziness. What does the protocol require?",
      choices: [
        "Finish the final twenty minutes at half effort and move to Stage 4 tomorrow if the headache fades",
        "Take over-the-counter pain relievers on the bench and rejoin Stage 3 individual drills right away",
        "Stop immediately, report to the trainer/clinician, rest 24 hours symptom-free, and return to Stage 2",
      ],
      correct: 2,
      hint: "Check the Setback Rule in the protocol: returning symptoms always trigger an immediate pause and drop to the last asymptomatic stage.",
    },
    practice: {
      prompt:
        "Why does the graduated RTP protocol separate Stage 2 (light aerobic cycling or wheeling) from Stage 4 (complex non-contact team drills) instead of jumping straight into full practice once a headache stops?",
      choices: [
        "Testing mild heart-rate load before complex visual drills shows safely which demand brings symptoms",
        "High-school athletes lose all baseline muscle strength after forty-eight hours without team scrimmages",
        "School coaches are prohibited from supervising non-contact drills until athletes skip Stage 3 entirely",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each fictional concussion recovery milestone to its correct stage or rule in the clinician-led Return-to-Play protocol.",
      pairs: [
        ["Gentle 15-minute stationary bike or easy wheeling with no head-jarring drills", "Stage 2: Light aerobic"],
        ["Multi-player passing patterns and progressive resistance with zero collision risk", "Stage 4: Non-contact training"],
        ["Written healthcare-provider clearance required before any scrimmage collision", "Stage 5: Full-contact practice"],
        ["Feeling 'fine' twenty minutes after a hard head bump during the first half", "No same-day return allowed"],
      ],
    },
    check: {
      prompt:
        "Fictional case: Priya's doctor signs her into Stage 1 on Monday. Assuming she remains completely symptom-free at every single step, why can she NOT safely play in a full-contact tournament game on Wednesday evening?",
      choices: [
        "Because league safety policies mandate missing thirty full days regardless of clinician test results",
        "Because Stages 1–5 need at least 24 symptom-free hours each plus written clearance before contact",
        "Because Stage 2 requires five straight days of total dark-room bed rest before any gentle walking",
      ],
      correct: 1,
    },
    reteach:
      "Remember three non-negotiable pillars of a clinician-led Return-to-Play plan: Never Same Day, Step-by-Step With 24 Hours, and Symptom Means Stop and Step Back. Every stage answers a distinct medical question: Can the brain handle quiet life? Mild heart-rate increase? Individual motion? Complex team focus? Written-cleared contact? Skipping stages or hiding a mild headache to help a team in playoffs puts the brain in danger—speaking up honestly to an athletic trainer, coach, or clinician is the smartest athletic choice.",
    transfer: {
      setting: "Adaptive wheelchair rugby practice",
      prompt:
        "Fictional case: During wheelchair rugby, Devon's chair tips hard and his head strikes the hardwood. He feels briefly stunned, then says five minutes later that his headache is gone and asks to finish scrimmaging. What must happen?",
      choices: [
        "Allow him to rejoin defensive drills as long as teammates agree to avoid heavy wheelchair collisions",
        "Have him sit out ten minutes, sip cold water, and re-enter once he answers two quick memory checks",
        "Remove him for the rest of the day, notify caregivers, and require medical review before any RTP",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Fictional case: Nadia is in Stage 4 non-contact soccer drills on Thursday afternoon and experiences mild visual blur and nausea afterward. On Friday morning she feels fine again. Which Friday plan correctly applies the RTP protocol?",
      choices: [
        "Wait 24 full hours symptom-free, then step back to Stage 3 individual drills with clinician oversight",
        "Advance directly into Stage 5 full-contact team scrimmage on Friday afternoon since nausea cleared",
        "Enter Saturday's varsity match straight away because she passed Stage 3 earlier in the same week",
      ],
      correct: 0,
      rubric: {
        what: "Explains the purpose of graduated clinician-led RTP stages and applies exact stop-and-step-back rules when symptoms recur",
        notYet: "Permits same-day return, compresses multiple stages into one day, masks symptoms with medicine, or self-clears for contact.",
        partly: "Stops play when symptoms appear, yet advances too quickly the next morning without the 24-hour symptom-free step-back or clinician clearance.",
        yes: "Articulates each stage's progressive purpose, enforces zero same-day return, requires clinician clearance, and steps back 24 hours symptom-free upon recurrence.",
      },
    },
  },

  "aivo.physical-education.10.design-goal-sessions": {
    materials: "a three-goal FITT workout planner, heart-rate zone reference card, RPE scale, resistance/mobility cards, and AAC or response cards",
    stimulus:
      "Goal-Specific FITT Session Comparison (Example Age 15 Athlete — Estimated HRmax = 220 − 15 = 205 bpm): (1) Cardiorespiratory Endurance Session: Moderate-to-vigorous aerobic zone 60%–80% HRmax (123–164 bpm; RPE 5–7/10); 30–40 min continuous brisk wheeling, swimming, cycling, or jogging (or structured aerobic intervals with short recovery); 3–5 days/week. (2) Muscular Strength Session: Multi-joint resistance movements (squat/leg press, seated cable row, band/dumbbell chest press, overhead press); 3–4 sets × 6–8 controlled reps at challenging effort (RPE 7–8/10); 2–3 min rest between sets; 48 hours recovery before heavily training the same muscle group. (3) Flexibility / Mobility Session: Light warm-up first, then 20–30 sec static holds × 2–3 rounds per major joint group (hips, hamstrings, thoracic spine, shoulders) at gentle mild tension—never sharp joint pain—paired with slow relaxed breathing.",
    teach:
      "Endurance, strength, and mobility trigger completely different biological adaptations, so designing all three workouts with identical rep schemes and rest intervals leaves every goal under-served. Cardiorespiratory endurance builds aerobic capacity through sustained moderate-to-vigorous effort—for a 15-year-old (estimated HRmax 205 bpm via 220 − age), 60% to 80% equals 123 to 164 beats per minute for 30 to 40 minutes via swimming, cycling, brisk wheeling, or running. Muscular strength requires higher tension, lower controlled repetitions (around 6 to 8 reps per set), longer 2-to-3-minute rest breaks so energy stores refill, and 48 hours of tissue recovery between heavy days for the same muscle group. Flexibility and mobility sessions prioritize warmed tissues, unhurried 20-to-30-second holds at comfortable mild tension, and calm breathing.",
    guided: {
      prompt:
        "A 15-year-old student (estimated HRmax = 205 bpm) wants to design a true cardiorespiratory endurance session using an arm ergometer or stationary bike. Which FITT structure targets the 60%–80% aerobic zone accurately?",
      choices: [
        "35 continuous minutes maintaining 123–164 bpm (RPE 5–7/10) framed by brief warm-up and cool-down",
        "4 sets of 6 maximal-effort sprints separated by 3 full minutes of completely seated passive rest",
        "25 minutes of slow static wrist, shoulder, and hamstring stretches held quietly for 30 seconds each",
      ],
      correct: 0,
      hint: "Compute 60% and 80% of 205 bpm (123 and 164 bpm) and match it to sustained aerobic duration.",
    },
    practice: {
      prompt:
        "Why does a muscular strength session (3–4 sets of 6–8 challenging reps) schedule 2 to 3 minutes of rest between sets and 48 hours before training the same muscle group heavily again?",
      choices: [
        "Longer breaks keep heart rate elevated above 180 bpm continuously across the entire weight workout",
        "Set rest restores short-term energy for safe force output, and 48 hours lets muscle tissue recover",
        "Muscles permanently lose joint range of motion if resistance sets contain fewer than 25 light reps",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each specific training prescription to the primary fitness goal it is designed to build.",
      pairs: [
        ["35 minutes of continuous lap swimming at 135 bpm (RPE 6/10)", "Cardiorespiratory endurance"],
        ["4 sets × 6 controlled seated cable rows with 2.5 minutes rest between sets", "Muscular strength"],
        ["2 rounds × 30-second shoulder and hip-flexor holds at mild tension after warm-up", "Flexibility and mobility"],
        ["3 sets × 8 band-assisted pull-downs followed by 48 hours before repeating", "Muscular strength"],
      ],
    },
    check: {
      prompt:
        "While planning her dedicated mobility session, Maya asks whether pushing into sharp pinching knee or shoulder pain produces faster flexibility gains. What is the evidence-based guidance?",
      choices: [
        "Sharp pinching pain confirms muscle fibers are lengthening rapidly and should be held three minutes",
        "Static stretching delivers optimal mobility when performed on cold morning muscles before warming up",
        "Hold at comfortable mild tension for 20–30 seconds with calm breath since sharp pain warns of strain",
      ],
      correct: 2,
    },
    reteach:
      "Distinguish your three workout blueprints by checking three dials: Effort, Duration/Reps, and Recovery. Stamina/Endurance turns duration up (30–40 min) at steady moderate-vigorous heart rate (60%–80% HRmax, or 123–164 bpm at age 15) with minimal pausing. Strength turns resistance up with lower controlled reps (6–8), 2–3 minutes of rest between sets, and 48 hours before hitting those same muscles hard again. Mobility lowers breath rate and holds warmed joints at gentle tension for 20–30 seconds without bouncing or sharp pain. Every one of these three sessions adapts cleanly for seated, wheelchair, band, aquatic, or weight-room training.",
    transfer: {
      setting: "Home resistance-band weekly plan",
      prompt:
        "Lee trains at home using only resistance bands, an exercise mat, and a paved neighborhood loop (for walking, jogging, or wheeling). Which three-day layout gives Lee distinct endurance, strength, and mobility sessions?",
      choices: [
        "Mon: 30-min loop (RPE 6); Wed: 3×8 heavy-band lifts (2-min rest); Fri: warmed 25-sec mobility holds",
        "Mon/Wed/Fri: Repeat the exact same 3×25 light biceps band curls while skipping aerobic and stretch work",
        "Mon: 3×6 heavy rows; Tue: repeat identical heavy rows right away; Wed: bounce cold into painful splits",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Compare these three student-drafted training cards for a 15-year-old athlete. Which set correctly differentiates exercise selection, intensity, and recovery across stamina, strength, and mobility?",
      choices: [
        "Stamina: 3×5 maximal presses (3-min rest); Strength: 40-min gentle walk; Mobility: 3×10 cold bounces",
        "Stamina: 32-min 130–155 bpm; Strength: 3×7 lifts (2-min rest, 48-hr recovery); Mobility: warmed 25-sec holds",
        "Stamina, Strength, and Mobility: Repeat one identical 20-minute circuit at 190 bpm every single afternoon",
      ],
      correct: 1,
      rubric: {
        what: "Designs three distinct FITT sessions matching exercise mode, intensity/zones, and recovery to endurance, strength, and mobility",
        notYet: "Uses identical reps and rest across all three goals, miscalculates aerobic/strength demands, or prescribes painful ballistic stretching.",
        partly: "Differentiates exercise types across the three cards, yet mismatches rest intervals, heart-rate intensity, or 48-hour strength recovery.",
        yes: "Aligns FITT variables, target effort/HR zones, rep/hold lengths, and recovery accurately across distinct endurance, strength, and mobility sessions.",
      },
    },
  },

  "aivo.physical-education.10.first-aid-skill-checks": {
    materials: "a supervised first-aid certification checklist (bleeding, choking, shock), barrier gloves, gauze dressings, tourniquet trainer diagram, and AAC or response cards",
    stimulus:
      "Supervised First-Aid Station Criteria Brief (Red Cross / AHA High-School Standards — Live Certification Requires Instructor Sign-Off): Station 1 — Severe Bleeding: Verify scene safety -> put on disposable gloves (PPE) -> call 911 -> apply firm, continuous direct pressure with sterile gauze -> if blood soaks through, ADD fresh dressings on top (never pull off the original clot-forming pad) -> for life-threatening limb bleeding uncontrolled by direct pressure, apply a commercial tourniquet 2–3 inches above the wound (never over a joint) if trained. Station 2 — Conscious Choking (Adult/Teen): Ask 'Are you choking?' and gain consent -> send someone to call 911 -> deliver cycles of 5 firm back blows between shoulder blades alternating with 5 abdominal thrusts (use chest thrusts instead for someone who is pregnant or whose wheelchair/body position prevents safe abdominal access); if unresponsive, lower gently and start CPR. Station 3 — Shock: Call 911 -> control visible bleeding -> help person lie flat (or comfortable semi-reclined/seated position if breathing difficulty) -> maintain normal body temperature with a blanket -> give NOTHING to eat or drink -> monitor breathing until EMS arrives.",
    teach:
      "Certification-level first-aid checks require calm, exact sequence decisions across three distinct emergencies—severe bleeding, choking, and shock—because each condition threatens oxygen delivery in a different way. With severe bleeding, protecting yourself with gloves, maintaining uninterrupted firm direct pressure, stacking extra gauze without removing blood-soaked pads, and knowing proper limb tourniquet placement (2 to 3 inches above the wound, never on a joint) prevents fatal blood loss. With conscious choking, alternating 5 firm back blows and 5 abdominal thrusts (or chest thrusts when a person is pregnant or seated in a wheelchair obstructing abdominal access) clears the airway safely. With shock, calling 911, controlling bleeding, keeping the person warm and flat (or semi-reclined if breathing is labored), and withholding all food and water preserves vital organ flow. Digital checks build sequence accuracy; certification always requires live instructor station assessment.",
    guided: {
      prompt:
        "At Station 1 (simulated deep forearm laceration bleeding heavily), the first gauze pad quickly becomes soaked with blood while EMS is on the way. What does the certification checklist require next?",
      choices: [
        "Peel off the soaked gauze to examine the laceration edges, rinse with cold water, and wrap lightly",
        "Hold firm pressure, stack clean gauze on top, and use a trained tourniquet 2–3 in above if needed",
        "Pull off disposable gloves right away so bare fingers can monitor the wrist pulse near the injury",
      ],
      correct: 1,
      hint: "Disturbing the initial pad breaks early clotting; add layers while preserving steady pressure.",
    },
    practice: {
      prompt:
        "At Station 3, an injured hiker is pale, cool, clammy, breathing shallowly, and asks repeatedly for cold water after a fall with suspected internal injury. Which shock-care sequence follows protocol?",
      choices: [
        "Call 911, keep the person flat and covered with a blanket, give nothing by mouth, and monitor breath",
        "Give two cups of cold electrolyte drink right away and walk the hiker slowly to restore blood flow",
        "Prop the head sharply upright, remove outer jackets to cool damp skin, and offer an energy bar",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each certification-station action to the specific emergency response it belongs to.",
      pairs: [
        ["Stacking fresh sterile dressings while maintaining firm continuous pressure", "Severe bleeding control"],
        ["Alternating 5 firm back blows with 5 abdominal or chest thrusts after consent", "Conscious choking care"],
        ["Covering with a blanket and withholding all food or drink while monitoring breathing", "Shock management"],
        ["Placing a commercial tourniquet 2–3 inches above an uncontrolled limb bleed, off joints", "Severe bleeding control"],
      ],
    },
    check: {
      prompt:
        "During a supervised choking simulation involving a conscious adult using a wheelchair whose armrests and positioning restrict safe abdominal thrusts, what is the standard adaptation?",
      choices: [
        "Skip airway thrusts altogether and offer steady sips of warm water to flush the blockage downward",
        "Pull the conscious adult quickly out of the wheelchair onto the tile floor before attempting any care",
        "Lock chair brakes if able, gain consent, alternate 5 back blows and 5 chest thrusts, and call 911",
      ],
      correct: 2,
    },
    reteach:
      "Anchor all three supervised first-aid stations around Scene Safety + 911 + Core Mechanism. For Severe Bleeding, stop the leak: gloves on, firm uninterrupted direct pressure, stack dressings (never rip off the bottom pad), and tourniquet 2–3 inches above a life-threatening limb bleed if direct pressure cannot control it. For Conscious Choking, clear the airway: verify choking and consent, alternate 5 back blows and 5 abdominal thrusts (or chest thrusts for pregnancy or wheelchair access), and start CPR if they become unresponsive. For Shock, protect circulation: call 911, control bleeding, lay flat (unless breathing prefers semi-reclined), cover to keep warm, and give zero food or water.",
    transfer: {
      setting: "Shop-class laceration emergency",
      prompt:
        "In a supervised robotics workshop, a classmate sustains a severe arterial bleed on the lower leg that continues spurting rapidly through direct pressure with stacked gauze while 911 is already en route. If trained with a commercial tourniquet on site, where must it be placed?",
      choices: [
        "Directly over the kneecap joint so the wide patella bone anchors the tightened strap firmly",
        "2 to 3 inches above the wound (off any joint), tightened until bleeding stops, recording time",
        "Two inches below the cut near the ankle bone so pooled blood can drain cleanly out the wound",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A conscious cafeteria diner stands up clutching their throat, unable to cough or speak. After verifying scene safety, asking 'Are you choking?' for consent, and having someone call 911, what sequence matches high-school certification criteria?",
      choices: [
        "Alternate 5 firm back blows and 5 abdominal/chest thrusts; if unresponsive, lower gently for CPR",
        "Tap the upper back gently once, hand over a cup of water, and wait silently beside the table for EMS",
        "Stand back for two full minutes to see if coughing resumes before offering any physical airway help",
      ],
      correct: 0,
      rubric: {
        what: "Applies exact certification-level first-aid steps across severe bleeding, conscious choking (including adapted chest thrusts), and shock",
        notYet: "Removes blood-soaked pads, places tourniquets on joints, offers fluids during shock, or skips consent/back-blow-and-thrust cycles.",
        partly: "Identifies correct emergency actions for one or two stations, yet misses critical safety constraints like stacking gauze or withholding oral fluids in shock.",
        yes: "Selects accurate scene safety, PPE, 911 activation, bleeding pressure/tourniquet placement, adapted choking cycles, and shock care across all scenarios.",
      },
    },
  },

  "aivo.physical-education.10.interpret-health-referenced": {
    materials: "a health-referenced fitness benchmark chart, personal goal-setting worksheet, RPE card, and AAC or response cards",
    stimulus:
      "Health-Referenced Functional Fitness Summary (Fictional Grade 10 Student — Ari, Criterion-Referenced Health Standards — Zero Body-Weight or Appearance Grading): (1) Aerobic Endurance Index (12-minute brisk walk/jog/wheel or 3-minute step/arm-ergometer HR recovery): Result = Inside Health Reference Zone (steady aerobic recovery). (2) Upper-Body Muscular Endurance (modified push-ups or seated resistance-band chest presses): Result = 14 controlled reps (Health Reference Zone: 12–18 reps). (3) Core Trunk Stability (controlled plank or seated trunk hold): Result = 35 seconds (Health Reference Zone: 45–60 seconds). (4) Shoulder & Posterior-Chain Mobility (functional overhead reach & hamstring reach): Result = 2 inches short of functional reach target.",
    teach:
      "Health-referenced fitness standards answer one practical question: 'Does my current stamina, muscular endurance, or mobility support everyday health and injury resilience?'—never 'How do I rank against the fastest classmate?' or 'What does my body look like?' Unlike norm-referenced percentiles that automatically label half of any group 'below average' or appearance metrics that fuel body shame, criterion-referenced zones compare each functional result against evidence-based health thresholds. Two athletes of very different body types or mobility profiles can both sit squarely inside healthy functional zones—and any score outside a zone simply points calmly to one realistic, personalized training step for the next six weeks.",
    guided: {
      prompt:
        "Reviewing Ari's health-referenced summary table, which interpretation and next step uses the data accurately without appearance bias?",
      choices: [
        "Ari's upper-body endurance needs urgent remediation because 14 reps fell short of the 18-rep ceiling",
        "Ari should drop core and mobility goals because athletic appearance predicts health better than reach",
        "Aerobic and upper-body endurance meet health zones, so adding twice-weekly core and mobility fits gaps",
      ],
      correct: 2,
      hint: "Check which components already fall inside the Health Reference Zone and which two sit slightly short of their functional targets.",
    },
    practice: {
      prompt:
        "Why do modern high-school PE standards favor health-referenced (criterion-referenced) fitness benchmarks over norm-referenced class percentile rankings?",
      choices: [
        "Norm-referenced class rankings measure joint flexibility exclusively while ignoring aerobic heart health",
        "Health-referenced zones track personal wellbeing attainable by every learner without peer body ranking",
        "Criterion-referenced charts prohibit students from comparing September baselines against May progress",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each fitness-assessment statement to whether it reflects health-referenced interpretation or appearance/norm-biased framing.",
      pairs: [
        ["'My 14 seated band presses sit inside the 12–18 health zone, showing solid functional endurance'", "Health-referenced interpretation"],
        ["'Even though my stamina improved, finishing 18th in class means my fitness is poor'", "Norm-ranked peer comparison"],
        ["'Adding 10 minutes of hip mobility twice a week can bring my reach into the functional zone'", "Health-referenced interpretation"],
        ["'You can tell who passed the fitness unit just by looking at students' body sizes'", "Appearance-biased myth"],
      ],
    },
    check: {
      prompt:
        "Fictional student Noor records a 15:30 one-mile brisk walk in September and a 13:50 brisk walk in November at the same comfortable RPE 5/10, placing her inside the aerobic health reference zone. What does this trend show?",
      choices: [
        "Stronger aerobic efficiency—covering the same distance smoothly while meeting the health zone",
        "Minimal meaningful improvement because brisk walking does not build high-school heart endurance",
        "A clear need for strict calorie cutting so her walk time drops under ten minutes by December",
      ],
      correct: 0,
    },
    reteach:
      "Think of a health-referenced fitness chart like a blood-pressure gauge rather than a trophy podium: everyone in the room can land in the healthy zone simultaneously, regardless of height, build, or whether they perform an aerobic test via walking, jogging, swimming, or wheelchair pushing. Read your results in three calm steps: (1) Acknowledge what is already inside the health reference zone; (2) Spot one functional component that could use support (such as core stability or shoulder reach); (3) Pick one concrete, enjoyable habit to nudge that single component forward over the next month.",
    transfer: {
      setting: "Adaptive physical education check-in",
      prompt:
        "Sam uses a manual wheelchair and completes the adapted upper-body endurance and aerobic wheeling benchmarks cleanly inside health zones, while anterior shoulder flexibility sits slightly tight from daily pushing. Which goal respects health-referenced guidance?",
      choices: [
        "Stop all aerobic wheeling sessions so anterior shoulder muscles shrink and feel less tight daily",
        "Compare wheelchair lap times against standing runners in class to assign a final semester grade",
        "Keep aerobic wheeling steady and add gentle chest stretches plus rear-shoulder band pulls 3×/week",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Two tenth graders both complete a functional mobility and endurance assessment. Maya scores inside the health zone on aerobic recovery and flexibility, and 2 reps short of the muscular-endurance zone. Which conclusion reflects sound high-school fitness literacy?",
      choices: [
        "Maya should feel embarrassed by the 2-rep gap and avoid resistance stations whenever peers watch",
        "Maya has solid aerobic and mobility scores and can add two weekly band/bodyweight endurance sessions",
        "Maya should drop aerobic recovery checks and measure future wellness strictly by mirror appearance",
      ],
      correct: 1,
      rubric: {
        what: "Interprets functional fitness results against health-referenced standards—never appearance or peer rank—to select a practical next step",
        notYet: "Judges fitness by body appearance, ranks worth by class percentiles, or prescribes extreme restrictive changes.",
        partly: "Avoids appearance language, yet overlooks which specific functional benchmark sits inside versus outside the health zone.",
        yes: "Separates health-referenced functional standards from appearance/peer norms and matches one realistic training action to an actual gap.",
      },
    },
  },

  "aivo.physical-education.10.judge-diet-evidence": {
    materials: "a nutrition-claim evidence hierarchy rubric, three media/supplement claim cards, FDA/NSF certification guide, and AAC or response cards",
    stimulus:
      "Three Nutrition & Supplement Claim Cards for Evidence Audit: Card A (Social-Media Post): Fitness influencer with 800k followers posts dramatic '30-Day Shred Tea' before-and-after photos plus a 20% discount affiliate code; cites zero studies. Card B (Brand Website): 'Clinically Proven Focus-Pump Powder' cites a 10-day study funded by the manufacturer on 12 adults with no placebo control group and no third-party purity seal. Card C (Sports-Nutrition Consensus): Position stand authored by credentialed Registered Dietitians (RDs) summarizing 40+ randomized controlled trials on carbohydrate-electrolyte fueling for adolescent endurance recovery, noting that dietary supplements lack FDA pre-market approval and any needed supplement should carry independent third-party testing (NSF Certified for Sport or USP).",
    teach:
      "High-school athletes are flooded with diet fads and supplement ads powered by lighting tricks, sponsorships, and vague phrases like 'clinically studied.' Judging a nutrition claim scientifically means tracing the claim all the way back to its evidence quality—not trusting before-and-after photos, follower counts, or celebrity endorsements. Strong evidence comes from independent, peer-reviewed human studies with control groups, adequate sample sizes, transparent funding, and consensus statements from credentialed experts such as Registered Dietitians (RDs) or sports-medicine organizations. In addition, because dietary supplements in the United States do not undergo FDA pre-market approval for safety or label accuracy, checking for independent third-party testing seals (NSF Certified for Sport or USP) and consulting a clinician or RD protects teen athletes from hidden contaminants and wasted money.",
    guided: {
      prompt:
        "Auditing Cards A, B, and C, why does Card B ('Clinically Proven Focus-Pump Powder') still deserve very low confidence even though it mentions a 'study'?",
      choices: [
        "A 10-day, 12-person, brand-funded trial without a control group carries major bias and weak design",
        "Any powdered athletic supplement automatically outperforms balanced meals once twelve adults test it",
        "Short ten-day trials on twelve adults reliably establish long-term safety for high-school athletes",
      ],
      correct: 0,
      hint: "Look closely at sample size, duration, funding source, and whether a placebo control group existed.",
    },
    practice: {
      prompt:
        "Why are dramatic before-and-after transformation photos unreliable evidence for evaluating a popular diet or nutrition product?",
      choices: [
        "Smartphone cameras are technically unable to record hydration shifts or athletic endurance accurately",
        "Transformation photos must pass FDA clinical review before influencers can post affiliate discount codes",
        "Lighting, posture, editing, hidden habit shifts, and paid links obscure what caused any safe change",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each evidence clue on a diet or supplement claim to the confidence rating it warrants.",
      pairs: [
        ["Peer-reviewed systematic review from independent Registered Dietitians", "High scientific confidence"],
        ["Affiliate promo code paired with edited 30-day transformation photos", "Very low—marketing anecdote"],
        ["Small 7-day company-funded trial lacking a control group", "Low—biased, weak design"],
        ["Third-party NSF Certified for Sport or USP label verification seal", "Verifies label purity (not magic cures)"],
      ],
    },
    check: {
      prompt:
        "What critical consumer-safety fact should high-school athletes know about over-the-counter athletic supplements (such as pre-workouts or herbal fat-burners) in the United States?",
      choices: [
        "Every athletic supplement sold on store shelves has passed strict FDA pre-market approval for teens",
        "Supplements lack FDA pre-market safety approval, so unverified tubs can hide undeclared stimulants",
        "Products printed with the label 'all-natural' cannot cause racing heart rate or medication interactions",
      ],
      correct: 1,
    },
    reteach:
      "Run any bold diet or supplement pitch through a four-point Evidence Filter: (1) Who is selling it? Affiliate links and brand funding signal financial conflict of interest. (2) What is the proof? Personal testimonials and before-and-after photos sit at the very bottom; independent, peer-reviewed controlled studies and Registered Dietitian consensus sit at the top. (3) What is promised? Claims of effortless overnight transformations or eliminating whole food groups without medical cause are red flags. (4) Is it verified? Real teen athletic fueling starts with regular meals, hydration, and sleep—and any medically indicated supplement (like iron or vitamin D) should be guided by a healthcare provider and verified by NSF or USP.",
    transfer: {
      setting: "Locker-room pre-workout sales pitch",
      prompt:
        "A teammate offers Devon a scoop of a 'proprietary extreme pre-workout blend' bought online because an influencer claimed it boosted bench-press power overnight. The label hides exact caffeine doses behind a 'proprietary blend' and carries no third-party seal. What is Devon's smartest evidence-based move?",
      choices: [
        "Decline the untested mix, use regular food and water, and check supplement questions with an RD/clinician",
        "Take half a scoop before practice because half a serving removes all risk of hidden excess stimulants",
        "Purchase the tub immediately because a 'proprietary blend' guarantees stronger clinical trial oversight",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "You are evaluating a viral claim that cutting out all carbohydrates completely boosts high-school soccer endurance. Which investigative step reflects rigorous nutrition-evidence literacy?",
      choices: [
        "Adopt the zero-carb protocol right away after reading forty enthusiastic comment-section testimonials",
        "Trust the post once the creator shares dramatic transformation photos alongside a paid meal-plan PDF",
        "Consult independent RD/ACSM consensus confirming carbs fuel aerobic play and reject anecdote alone",
      ],
      correct: 2,
      rubric: {
        what: "Evaluates diet and supplement claims by tracing study design, conflicts of interest, expert consensus, and supplement verification",
        notYet: "Accepts before-and-after photos, influencer endorsements, or 'all-natural' labels as sufficient scientific proof.",
        partly: "Questions social-media hype appropriately, yet overlooks study design flaws (funding, sample size, control group) or FDA supplement limits.",
        yes: "Distinguishes anecdotes and biased mini-trials from peer-reviewed controlled consensus, identifies conflicts of interest, and applies third-party/RD safety checks.",
      },
    },
  },

  "aivo.physical-education.10.justify-match-plan": {
    materials: "an opponent scouting card, course elevation/wind profile, IF/THEN fallback tactical sheet, and AAC or response cards",
    stimulus:
      "Pre-Match Scouting & Course Brief — Two High-School Contexts: Context A (Doubles Badminton / Seated Badminton vs. Opponents X): Opponents X play an aggressive front-back attack with a powerful overhead smash from mid-court, yet leave the deep backhand corner exposed when forced to move laterally. Primary Plan: Lift/clear high to the deep backhand corner and attack flat drives into the open sideline. Fallback Trigger (IF/THEN): IF Opponents X anticipate the deep corner early and intercept mid-court, THEN mix soft net drops to pull the front player forward before clearing behind. Context B (5K Cross-Country / Adaptive Hand-Cycle Course): Mile 1 flat fast start, Mile 2 steady 6% uphill grade with headwind, Mile 3 gradual downhill finish. Primary Plan: Hold conservative even effort (RPE 6/10) through Mile 1 so energy remains for steady cadence up Mile 2's climb and headwind, then open stride/push rate on Mile 3.",
    teach:
      "Entering a match or racecourse with a clear tactical plan—and a specific IF/THEN fallback—replaces reactive guesswork with purposeful decisions. A strong match plan justifies every choice with evidence from the opponent's habits or the course profile: targeting a doubles team's weak deep backhand neutralizes their mid-court smash, while holding restrained effort on a flat opening mile saves energy for a steep Mile 2 climb into a headwind. Just as crucial is naming the exact observable cue that triggers Plan B, because opponents adjust and weather shifts mid-event. This strategic reasoning applies identically across standing court games, wheelchair court spacing, endurance courses, and adaptive racing.",
    guided: {
      prompt:
        "Using Context A (Doubles Badminton vs. Opponents X), why is clearing deep to the backhand corner justified as the primary opening tactic?",
      choices: [
        "It feeds Opponents X easy short mid-court shuttles so they tire their shoulders out smashing early",
        "It takes away their mid-court smash while exploiting slower lateral recovery to the backhand corner",
        "It forces every shuttle out of bounds automatically whenever Opponents X line up near the service line",
      ],
      correct: 1,
      hint: "Link the tactic back to both facts in the scouting card: what strength it takes away and what weakness it exposes.",
    },
    practice: {
      prompt:
        "On the Mile 1–3 course in Context B (flat start, steep Mile 2 climb with headwind, downhill Mile 3), what happens tactically if a runner or wheelchair racer starts Mile 1 at an all-out RPE 9/10?",
      choices: [
        "Banking maximum opening speed on flat Mile 1 cancels out wind drag on the steep Mile 2 uphill climb",
        "Pushing at RPE 9/10 through Mile 1 lowers resting heart rate before the 6% elevation climb begins",
        "Early fatigue hits right as the 6% uphill and headwind arrive, triggering a steep mid-course fade",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each scouting observation to the tactical primary plan or fallback trigger that logically fits it.",
      pairs: [
        ["Opponent relies on heavy full-court press in wheelchair basketball", "Primary: Use quick outlet passes and spaced screens to break pressure"],
        ["Opponents drop back into a compact 2-3 zone once press is broken", "Fallback trigger: Shift to patient perimeter ball reversal and high-post entries"],
        ["Steep crosswind hits the final straightaway of a cycling/wheeling course", "Primary: Conserve tucked aerodynamics and draft legally where allowed"],
        ["Doubles opponent cheats toward the deep corner anticipating every clear", "Fallback trigger: Drop softly near the front service line to stretch depth"],
      ],
    },
    check: {
      prompt:
        "What makes an IF/THEN fallback statement—such as 'IF they adjust to protect the deep corner, THEN mix short front drops'—stronger than a vague goal like 'play harder if we fall behind'?",
      choices: [
        "It pairs an observable trigger with an exact tactical counter so athletes adjust calmly mid-match",
        "It ensures opposing coaches will never change defensive formations during the second half of play",
        "It eliminates any reason to warm up properly or inspect course elevation before starting an event",
      ],
      correct: 0,
    },
    reteach:
      "Build any match or course plan around three linked sentences: Evidence, Plan A, and Pivot Trigger. First cite the Evidence—what the opponent prefers or where the course demands extra energy. Second state Plan A—how you neutralize their strength or distribute effort wisely. Third lock in your Pivot Trigger—'IF I see [specific shift], THEN I switch to [specific counter].' Writing those three pieces beforehand turns high-pressure moments into calm execution.",
    transfer: {
      setting: "Invasion soccer match against tall team",
      prompt:
        "Your high-school soccer team faces a taller opponent that dominates high lofted balls in the air but turns slowly against low ground passes. Which match plan and fallback are best justified?",
      choices: [
        "Primary: Loft long aerial passes down the middle every attack; Fallback: kick higher if defenders win headers",
        "Primary: Pack every teammate inside your own penalty box without crossing midfield; Fallback: never sub",
        "Primary: Play crisp ground triangles wide to turn defenders; Fallback: IF they sit deep, THEN switch flanks",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "In a wheelchair tennis singles match, Maya scouts that her opponent hits powerful cross-court forehands from the center but struggles to recover after wide backhand angles. Which match plan demonstrates complete tactical justification?",
      choices: [
        "Drive every return straight to their strong forehand to test pure power, keeping no Plan B fallback",
        "Primary: Target wide backhands to open court; Fallback: IF they cheat backhand, THEN drive open forehand",
        "Hit risky feathered drop shots on every return regardless of opponent spacing or outdoor court breeze",
      ],
      correct: 1,
      rubric: {
        what: "Selects and justifies a scouting- or course-based primary tactic paired with a concrete observable IF/THEN fallback",
        notYet: "Ignores scouting or course evidence, plays into opponent strengths, or relies on vague effort slogans without a fallback.",
        partly: "Chooses a sensible primary tactic aligned with scouting data, yet omits either the tactical justification or a concrete IF/THEN pivot trigger.",
        yes: "Justifies Plan A directly from opponent or course facts and specifies an observable IF/THEN fallback counter cleanly.",
      },
    },
  },

  "aivo.physical-education.10.know-warning-signs": {
    materials: "a school mental-health support directory, warning-signs reference card, fictional case cards, and AAC or response cards",
    stimulus:
      "School Mental Health Safety & Support Protocol (Fictional Case Reference — Never Grading Personal Feelings): Key Warning Signs of Depression, Severe Anxiety, or Suicide Risk: (1) Persistent withdrawal over weeks from teammates, friends, or enjoyed activities; (2) Direct or indirect statements of hopelessness or burden ('Nothing will ever get better,' 'Everyone would be better off without me'); (3) Giving away prized personal possessions or sudden drastic drop in sleep, eating, or daily functioning; (4) Escalating panic or persistent despair interfering with school/life. Immediate Help Steps: Take every warning sign seriously -> Do NOT promise secrecy when safety is involved -> Stay connected and avoid leaving someone in acute crisis alone -> Connect immediately to a trusted adult (school counselor, school nurse, social worker, coach, trusted caregiver) or 988 Suicide & Crisis Lifeline (call or text 988; call 911 for immediate physical danger).",
    teach:
      "Recognizing mental-health warning signs is a vital health-literacy safety skill, just like recognizing heat stroke or concussion symptoms. Everyday frustration after a hard exam or tough loss differs from persistent warning patterns—such as weeks of withdrawing from every enjoyed activity, overwhelming anxiety that blocks daily functioning, giving away prized belongings, or expressing hopelessness or thoughts of not wanting to be alive. Whenever those warning signs appear in a fictional scenario or real life, immediate action matters: take the signs seriously, never agree to keep safety secrets, and activate your school help plan by involving a trusted adult (counselor, nurse, social worker, coach, caregiver) or contacting the 988 Suicide & Crisis Lifeline (call or text 988; 911 if immediate physical danger).",
    guided: {
      prompt:
        "Fictional case: Over three weeks, tenth grader Jordan stops attending favorite clubs, sleeps through classes, gives away a prized signed jersey, and texts a teammate, 'You guys will be way better off without me.' Which response applies the school help plan correctly?",
      choices: [
        "Assume Jordan is only tired from midterms and wait another full month to see if mood brightens up",
        "Keep the text message strictly secret so Jordan never feels irritated with the concerned teammate",
        "Take the signs seriously right away, check in warmly, and alert a school counselor, adult, or 988",
      ],
      correct: 2,
      hint: "Hopeless statements combined with withdrawal and giving away prized items are urgent safety signs requiring adult or crisis-line help immediately.",
    },
    practice: {
      prompt:
        "How does persistent clinical depression or severe anxiety differ from temporary everyday stress after a challenging school day?",
      choices: [
        "Warning signs persist across weeks, deepen hopelessness, and disrupt daily sleep, focus, or safety",
        "Temporary everyday stress persists for months while clinical depression clears after one good workout",
        "Only students experiencing failing report cards ever encounter depression or severe anxiety symptoms",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each fictional student observation to the appropriate level of concern and support action.",
      pairs: [
        ["Brief pre-game nerves before a big match that ease once play starts", "Typical situational stress"],
        ["Weeks of isolation, hopelessness, and saying 'I wish I weren't here'", "Urgent safety risk—get adult/988 help now"],
        ["Recurring daily panic episodes preventing class attendance for two weeks", "Connect with school counselor or clinician"],
        ["Giving away treasured items and saying goodbye to teammates", "Urgent safety risk—get adult/988 help now"],
      ],
    },
    check: {
      prompt:
        "If a fictional student shares thoughts of self-harm or suicide and begs a classmate, 'Promise you won't tell anyone,' why must the classmate decline to keep that secret?",
      choices: [
        "Because school technology policies require sharing private text screenshots across team group chats",
        "Because protecting life and connecting trained adult or 988 care always outweighs keeping a secret",
        "Because tenth-grade students are trained to diagnose and treat classmate crises independently",
      ],
      correct: 1,
    },
    reteach:
      "Think of a school mental-health help plan like an emergency action card you already know by heart before you ever need it. Watch for clusters of warning signs—lasting withdrawal, escalating anxiety interfering with daily life, giving away valued items, or hopeless/goodbye statements. Remember three clear rules: (1) Always take safety signals seriously—never brush them off as drama; (2) Never trade a person's safety for a secrecy promise; (3) Know your exact adult and crisis contacts: school counselor, nurse, social worker, trusted coach or caregiver, 988 Suicide & Crisis Lifeline (call or text 988, free 24/7), and 911 in immediate danger.",
    transfer: {
      setting: "Evening text message from teammate",
      prompt:
        "Fictional case: At 9:00 PM on a Saturday, Sofia receives alarming texts from a classmate expressing intense hopelessness and saying they do not see a point in waking up tomorrow. School is closed. What immediate step fits the help plan?",
      choices: [
        "Stay connected calmly, alert a caregiver right now, and reach 988 (or 911 if immediate danger)",
        "Silence phone alerts until Monday homeroom so the school counselor can review texts during office hours",
        "Send a quick joke to change the topic and try to manage the crisis alone without informing any adult",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Fictional case: Across a month, Ethan withdraws from soccer and friends, tells a lab partner he feels trapped and hopeless every day, and stops eating lunch. Which action accurately applies the school mental-health safety plan?",
      choices: [
        "Remind Ethan that every tenth grader gets stressed and advise him to tough it out without extra help",
        "Wait quietly for Ethan to book his own counselor appointment so nobody intrudes on his personal life",
        "Show care clearly, involve a school counselor/nurse/adult immediately, and share 988 24/7 support",
      ],
      correct: 2,
      rubric: {
        what: "Identifies depression, anxiety, and suicide warning signs accurately and activates immediate adult or 988/911 support steps",
        notYet: "Dismisses urgent warning signs as passing mood, promises secrecy on safety risks, or delays help when immediate risk appears.",
        partly: "Recognizes concerning signs in a fictional case, yet hesitates to involve a trusted adult or crisis line right away.",
        yes: "Distinguishes urgent warning signs from typical stress, refuses unsafe secrecy, and routes immediately to trusted school adults, caregivers, 988, or 911.",
      },
    },
  },

  "aivo.physical-education.10.measure-correction-video": {
    materials: "a two-session video movement audit sheet, 10-rep tally table, side/front camera angle guide, and AAC or response cards",
    stimulus:
      "Two-Session Video Correction Audit Log (Fictional Grade 10 Athlete — Mateo, Tracked Feature: Knee Alignment Over Second Toe During Jump-Landing OR Wrist Alignment During Wheelchair Push Recovery): Baseline Clip (Day 1 Pre-Cue): 3 of 10 reps aligned cleanly (30%). Cue Applied: 'Stack knee straight over middle toes on soft landing' (or 'Maintain neutral wrist through push recovery'). Session 1 End-of-Practice Clip (With Cue): 7 of 10 reps aligned cleanly (70%, +40 percentage points). Session 2 Retention Clip (48 Hours Later, No Live Reminder Before Filming): 8 of 10 reps aligned cleanly (80%, +50 percentage points above baseline, +10 over Session 1).",
    teach:
      "Watching a single good repetition right after a coach gives a hint proves only short-term performance—not lasting motor learning. Measuring genuine correction requires isolating ONE observable mechanical feature, counting baseline consistency across a set number of trials (such as 10 reps), applying a targeted cue in Session 1, and checking retention in Session 2 before any fresh reminder is given. Keeping camera angle, distance, and counting criteria identical across both practices lets you compare real numbers—like moving from 30% baseline to 70% in Session 1 and holding 80% in Session 2—so you know whether the new movement habit actually stuck.",
    guided: {
      prompt:
        "Looking at Mateo's two-session audit log (3/10 baseline -> 7/10 Session 1 -> 8/10 Session 2 retention without a pre-clip reminder), what does the Session 2 result specifically prove?",
      choices: [
        "The correction retained across practices rather than vanishing once live cueing stopped",
        "Mateo must restart completely from Day 1 because two of the ten Session 2 reps still missed",
        "Video analysis only measures Day 1 gains and cannot verify retention forty-eight hours later",
      ],
      correct: 0,
      hint: "Notice that Session 2 was filmed 48 hours later WITHOUT a live reminder beforehand and accuracy stayed high at 80%.",
    },
    practice: {
      prompt:
        "During Session 1, Priya films her volleyball serve from directly behind the baseline; in Session 2, her partner films from far up in the bleachers at a side angle. Why does changing camera angle weaken her two-session comparison?",
      choices: [
        "Side bleacher angles artificially make every athlete appear much slower than rear baseline views",
        "Shifting angles distorts visual landmarks so you cannot confirm if the same feature improved",
        "Standard tablet cameras cannot capture more than five consecutive service reps from high bleachers",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each two-session video-tracking result to the most accurate coaching conclusion.",
      pairs: [
        ["Baseline 4/12 (33%) -> Session 1: 8/12 (67%) -> Session 2 unprompted: 9/12 (75%)", "Lasting retention—ready for harder game context"],
        ["Baseline 3/10 (30%) -> Session 1 cued: 8/10 (80%) -> Session 2 unprompted: 3/10 (30%)", "Temporary gain—needs more spaced cue practice"],
        ["Athlete tracks five unrelated errors simultaneously without rep tallies", "Too noisy—narrow to one counted feature"],
        ["Consistent side-view tripod checks same elbow height across both Tuesdays", "Reliable measurement setup"],
      ],
    },
    check: {
      prompt:
        "Fictional student Tessa tracks her tennis toss placement across 12 serves: Baseline = 4/12 (33.3%), Session 1 = 8/12 (66.7%), Session 2 retention = 9/12 (75.0%). How much did her accuracy improve from baseline to Session 2?",
      choices: [
        "It rose by 1 accurate toss, or about 8 percentage points above her original Day 1 baseline score",
        "It stayed flat overall because 9/12 equals roughly the same accuracy tier as 8/12 in Session 1",
        "It rose by 5 accurate serves out of 12, climbing roughly 42 percentage points from 33.3% to 75.0%",
      ],
      correct: 2,
    },
    reteach:
      "Think of two-session video tracking as a clean before-during-after audit with four ground rules: One Feature, Fixed Angle, Counted Reps, Unprompted Check. First, pick a single crisp visual criterion (yes/no per rep, like 'neutral wrist' or 'ball toss inside shoulder window'). Second, film from the exact same spot both days. Third, tally a real fraction like 10 or 12 reps instead of eyeballing one clip. Fourth, film a short unprompted retention check at the start of Session 2—if accuracy holds up without reminders, the correction truly stuck.",
    transfer: {
      setting: "Adaptive archery two-week form audit",
      prompt:
        "Across two archery practices, Noah tracks one error—bow-hand torque at release—using the same tripod angle for 10 arrows each session. Baseline: 4/10 steady; Session 1 cued: 8/10 steady; Session 2 unprompted: 4/10 steady. What should Noah do next?",
      choices: [
        "Declare the error permanently resolved because his cued Session 1 clip reached 80% accuracy",
        "Note the cue worked short-term without retaining yet, so run spaced cue drills before Session 3",
        "Drop bow-hand torque and switch immediately to filming three unrelated stance and breath cues",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which two-session peer/video plan best measures whether a basketball or wheelchair basketball follow-through correction actually created a lasting skill change?",
      choices: [
        "Film 10 shots from the same angle at baseline, after Session 1 cueing, and unprompted in Session 2",
        "Watch one single live attempt during Session 1, give four verbal tips, and skip filming Session 2",
        "Have two different classmates guess whether the shot looks cleaner overall without counting exact reps",
      ],
      correct: 0,
      rubric: {
        what: "Designs and interprets a two-session video/peer audit isolating one observable movement feature with consistent measurement and retention checks",
        notYet: "Judges progress from a single clip, changes camera angles randomly, tracks vague multiple impressions, or skips Session 2 retention.",
        partly: "Isolates one clear feature and counts reps in Session 1, yet omits an unprompted Session 2 retention check or consistent filming setup.",
        yes: "Maintains identical filming/counting criteria for one observable feature across baseline, Session 1, and unprompted Session 2 retention to interpret true learning.",
      },
    },
  },

  "aivo.physical-education.10.respond-peer-crisis": {
    materials: "a 3-step peer crisis response card (Listen–Stay–Tell), practice dialogue scripts, school & 988 directory, and AAC or response cards",
    stimulus:
      "Peer Crisis Support Script Guide — Listen, Stay, Tell/Connect (Fictional Practice Scenarios): Step 1 — LISTEN: Give calm, undivided attention; validate pain without debating, lecturing, or minimizing ('I'm really glad you told me. That sounds heavy, and I care about your safety.'). Step 2 — STAY: Keep presence—stay beside them physically, or stay on the phone/chat while connecting help—so a peer in acute distress is not left alone. Step 3 — TELL / CONNECT: Bring in a trusted adult (school counselor, school nurse, social worker, coach, parent/guardian) or contact 988 Suicide & Crisis Lifeline (call/text 988; 911 for immediate life-threatening danger). Boundary Truth: Being a caring peer means bridging to trained help, NEVER acting as a solo counselor or keeping a safety secret.",
    teach:
      "When a peer opens up during a mental-health crisis, knowing a concrete three-step script—Listen, Stay, Tell—prevents freezing up or saying something unintentionally dismissive. Listening means slowing down, keeping your voice or AAC message calm and nonjudgmental, and avoiding lectures like 'other people have it worse.' Staying means keeping supportive connection right then—walking together to the counseling office or staying on the line—so the peer is not isolated in a moment of acute pain. Telling means connecting directly with a trusted adult or 988 (or 911 in immediate danger) transparently and compassionately, remembering that a friend's job is connecting to trained care, never carrying a crisis alone.",
    guided: {
      prompt:
        "Fictional practice scenario: After practice, a teammate says quietly, 'I can't keep doing this anymore. I don't think I want to be alive.' Which immediate opening response models Step 1 (Listen) effectively?",
      choices: [
        "'Stop saying things like that—you have a great life and our playoff tournament starts next week!'",
        "'I'm glad you told me. I care about you, I'm staying right here, and we'll get support together.'",
        "'Let's both head home right now and pretend you never spoke so nobody on the team gets worried.'",
      ],
      correct: 1,
      hint: "Validate their trust calmly without minimizing or lecturing, and signal immediate care plus getting help together.",
    },
    practice: {
      prompt:
        "In a practice role-play, a peer in crisis agrees to sit with you yet says, 'Just talk to me yourself—don't get any adults involved.' Why does the Listen–Stay–Tell framework still require connecting a trusted adult or 988?",
      choices: [
        "Trusted adults and 988 responders bring trained safety support that a peer cannot provide alone",
        "High-school policies forbid friends from offering kind words outside scheduled advisory periods",
        "Declining to involve trusted adults normally resolves acute crisis thoughts in ten quiet minutes",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each peer-crisis dialogue line or action to its step in the Listen–Stay–Tell response framework (or identify a barrier to avoid).",
      pairs: [
        ["'I hear how overwhelmed you feel right now—I'm not going to judge you'", "Step 1: Listen calmly"],
        ["Walking alongside the peer to the school nurse or staying on the phone until help connects", "Step 2: Stay present"],
        ["Calling/texting 988 together or notifying the school counselor right away", "Step 3: Tell and connect"],
        ["'You're just being dramatic; cheer up and forget about it'", "Minimizing barrier to avoid"],
      ],
    },
    check: {
      prompt:
        "If a student uses AAC, typing, or prefers written communication during a peer crisis support conversation, how can they still execute Listen–Stay–Tell effectively?",
      choices: [
        "They cannot assist a distressed classmate unless they deliver a long spoken conversation smoothly",
        "They should leave the hallway silently and hope a louder bystander happens to notice their friend",
        "They can stay beside the peer, share a calm AAC/typed support line, and alert an adult or text 988",
      ],
      correct: 2,
    },
    reteach:
      "In a crisis moment, you do not need magical words—you need steady presence and a bridge to trained help. Walk through three simple beats: (1) Listen with warmth ('I'm glad you told me; you matter and you don't have to face this alone'); (2) Stay connected (sit beside them, walk together to the counselor, or stay on text/call while help arrives); (3) Tell a trusted adult or contact 988 (call/text 988; 911 if immediate physical danger). Even if your friend feels momentarily upset that you involved an adult, keeping them safe is the truest act of loyalty.",
    transfer: {
      setting: "After-school hallway crisis check-in",
      prompt:
        "Fictional case: Right after seventh period, Maya finds her friend crying intensely in a quiet stairwell and saying they feel unsafe going home alone. The counseling office is one floor down. Which sequence follows Listen–Stay–Tell?",
      choices: [
        "Listen calmly, stay beside her friend, and walk together to the counselor or text a trusted adult",
        "Leave her friend alone in the empty stairwell for fifteen minutes while running to search for a coach",
        "Promise never to alert any school staff and suggest her friend take an afternoon nap before tomorrow",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "During a Grade 10 health role-play, your partner reads a fictional prompt: 'Everything feels pointless and I've been thinking about ending my life.' Which complete response demonstrates Listen, Stay, and Tell accurately?",
      choices: [
        "Argue all the reasons they should feel grateful, promise total secrecy, and check in again next week",
        "Listen without judgment, stay connected right now, and involve a trusted adult or 988 (911 if urgent)",
        "Explain that heavy topics should stay outside school hours and walk away so they cool off privately",
      ],
      correct: 1,
      rubric: {
        what: "Demonstrates supportive Listen–Stay–Tell crisis responses connecting a peer directly to a trusted adult or 988/911",
        notYet: "Minimizes distress, debates feelings, promises unsafe secrecy, leaves a peer in acute crisis alone, or attempts solo therapy.",
        partly: "Offers empathetic listening, yet leaves out staying present or hesitates to connect an adult or crisis line immediately.",
        yes: "Delivers nonjudgmental listening, maintains safe presence/connection, and transparently activates trusted adult, 988, or 911 support.",
      },
    },
  },

  "aivo.physical-education.10.self-evaluate-conduct": {
    materials: "a 4-criterion competitive conduct rubric, post-game evidence reflection sheet, highlighter pens, and AAC or response cards",
    stimulus:
      "Competitive Conduct Self-Evaluation Rubric & Sample Post-Game Audit (Fictional Grade 10 Athlete — Devon, Basketball / Wheelchair Basketball Scrimmage): Criterion 1 — Rule Integrity: Level 3 (Consistently follows rules and accepts calls immediately) -> Evidence: 0 complaints on 3 whistles against me. Criterion 2 — Teammate Communication: Level 2 (Usually constructive, yet slipped into frustrated gestures after mistakes) -> Evidence: Rolled eyes twice and snapped once when a teammate turned the ball over in Q3. Criterion 3 — Inclusive Play: Level 3 (Actively involves standing and seated teammates across roles) -> Evidence: Passed into open lanes to all 4 teammates. Criterion 4 — Opponent Respect: Level 3 (Safe spacing and post-game handshake/acknowledgment) -> Evidence: Checked on opponent after loose-ball bump.",
    teach:
      "Improving sportsmanship in high-school competition requires honest evidence, not vague promises like 'try to be nicer.' Evaluating your own conduct with a structured rubric lets you inspect specific behaviors—rule integrity, teammate communication, inclusive involvement, and opponent respect—using concrete moments from the actual game. Separating what went well (such as accepting referee whistles cleanly) from one specific growth edge (such as snapping after a teammate's Q3 turnover) prevents harsh all-or-nothing self-judgment while giving you one measurable conduct goal to practice in the very next match.",
    guided: {
      prompt:
        "Reviewing Devon's post-game rubric audit, which next-match conduct goal best uses his recorded game evidence?",
      choices: [
        "Stop calling out defensive switches entirely so he never speaks to teammates during Q3 play",
        "Write 'become a much nicer athlete overall' without connecting the goal to any recorded moment",
        "After a teammate turnover next game, take one breath and give a calm reset cue instead of snapping",
      ],
      correct: 2,
      hint: "Look at Criterion 2—Devon's sole Level 2 score—and match the goal directly to his Q3 evidence.",
    },
    practice: {
      prompt:
        "Why is anchoring a rubric rating in observable game evidence (such as 'passed to all four teammates' or 'argued two boundary calls') more useful than rating yourself purely on how upset or proud you felt afterward?",
      choices: [
        "Emotions stop influencing high-school athletic behavior once athletes reach sophomore year PE",
        "Observable moments make strengths and slips verifiable so you can target one exact next habit",
        "Conduct rubrics exist mainly to prove an athlete achieved spotless scores across all four rows",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each post-game self-reflection note to whether it is evidence-based rubric evaluation or vague/unhelpful self-talk.",
      pairs: [
        ["'I raised my voice on a Q2 travel call; next game I will drop the ball and sprint/roll back immediately'", "Evidence-based conduct goal"],
        ["'I am terrible at sportsmanship and ruin every single scrimmage'", "Vague harsh self-labeling"],
        ["'I checked in verbally with two quieter teammates during timeouts to confirm spacing'", "Observable strength evidence"],
        ["'I'll just try to have better vibes sometime next semester'", "Vague unmeasurable goal"],
      ],
    },
    check: {
      prompt:
        "In a unified adaptive volleyball match, Keiko notices on her self-audit that she repeatedly stepped into a newer seated teammate's zone to hit balls meant for them, scoring Level 2 on Inclusive Play. What measurable conduct goal fits this evidence?",
      choices: [
        "Call 'yours!' clearly on balls entering her teammate's zone and hold her own court lane next match",
        "Stand passively off the sideline whenever the volleyball travels anywhere near her half of the court",
        "Ask the instructor to place the newer seated teammate on a separate court so rallies stay quicker",
      ],
      correct: 0,
    },
    reteach:
      "Turn a competitive conduct rubric into a two-minute post-game mirror with three crisp prompts: (1) One Strength With Proof (what specific moment showed strong conduct?); (2) One Slip With Proof (which exact moment dipped below your standard?); (3) One Next-Game Trigger Goal ('When [exact trigger] happens next game, I will [observable action]'). Grounding goals in concrete moments makes growth realistic, fair, and easy to verify next time you play.",
    transfer: {
      setting: "Club soccer weekend tournament",
      prompt:
        "After a tense weekend tournament match, Sofia reviews her conduct rubric and logs: Rule Integrity = Level 3; Teammate Support = Level 3; Opponent Respect = Level 2 (she sarcastically clapped after an opponent missed a penalty kick). Which conduct goal directly addresses that audit?",
      choices: [
        "Keep sarcastic applause quieter along the touchline so the center referee cannot notice it",
        "Eliminate taunting gestures after opponent misses and refocus right away on team goal-kick setup",
        "Skip post-game handshakes completely whenever weekend tournament matches finish within one goal",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "After a heated ultimate disc class game, Jordan's rubric notes: zero rule disputes (Level 3), inclusive throws to every teammate (Level 3), and two loud complaints directed at a teammate who dropped a pass (Level 2). Which self-evaluation and goal is strongest?",
      choices: [
        "Score all four rows Level 1 because two loud complaints erase every positive habit from the game",
        "Score all four rows Level 3 because Jordan's squad won the class ultimate scrimmage by two points",
        "Keep rule and inclusive strengths, and set one goal: after any drop, breathe and offer a calm cue",
      ],
      correct: 2,
      rubric: {
        what: "Uses observable competitive evidence against a conduct rubric to balance strengths and set one concrete next-match goal",
        notYet: "Ignores clear conduct evidence, scores purely by winning/losing, or writes vague self-criticism without an actionable behavior goal.",
        partly: "Identifies an accurate rubric score from game evidence, yet sets an overly broad goal without a specific trigger or replacement behavior.",
        yes: "Cites concrete observable moments for both strengths and one growth area, translating that area into a specific, measurable next-game conduct goal.",
      },
    },
  },

  "aivo.physical-education.10.spot-harm-get-help": {
    materials: "a healthy-fueling vs. harm-pattern indicator chart, confidential school/community help directory, fictional case cards, and AAC or response cards",
    stimulus:
      "Fictional Athlete Wellbeing & Confidential Support Directory (Applies Across ALL Body Types & Mobility Profiles): Warning Patterns of Harmful Eating or Compulsive Exercise (including Relative Energy Deficiency in Sport — RED-S): (1) Skipping meals or severely restricting food to 'compensate' for eating or chase appearance ideals; (2) Compulsive training through pain, dizziness, illness, or intense guilt/anxiety when missing a single workout; (3) Physical under-fueling signals: persistent exhaustion, frequent lightheadedness, constant coldness, recurrent stress injuries, or disrupted menstrual cycles; (4) Social withdrawal from team meals or hiding eating/exercise routines. Confidential Support Options: School Nurse, School Counselor, Certified Athletic Trainer, Primary-Care Clinician, Registered Dietitian (RD), Trusted Parent/Caregiver, or National Eating Disorders/Crisis support helplines (plus 988 if emotional crisis overlaps).",
    teach:
      "Healthy training leaves you stronger, resilient, and energized over time; harmful eating or exercise patterns drain energy, damage bones and heart health, and trap students in guilt and secrecy. Warning signs—such as training compulsively through injury or dizziness, panicking over one rest day, skipping meals to 'earn' or 'burn off' food, frequent lightheadedness, or isolating from shared meals—can affect high-school students of ANY gender, sport, mobility style, or body size, because under-fueling and Relative Energy Deficiency in Sport (RED-S) cannot be judged by looking at someone's body. Spotting these patterns early in a fictional scenario and knowing private, confidential support options—a school nurse, counselor, athletic trainer, clinician, or registered dietitian—creates a safe bridge to genuine recovery.",
    guided: {
      prompt:
        "Fictional case: Over six weeks, tenth-grade distance runner/racer Riley skips lunch most days, panics whenever rain cancels a workout, trains despite persistent shin pain and dizziness, and feels cold even indoors. What do these clustered patterns signal?",
      choices: [
        "Warning signs of RED-S and compulsive training needing private clinician, nurse, or trainer care",
        "Elite athletic dedication confirming Riley is physically prepared to double weekly training miles",
        "Typical harmless teen hydration swings that require zero medical check-in or schedule adjustment",
      ],
      correct: 0,
      hint: "Notice the combination of meal skipping, workout anxiety, training through pain/dizziness, and constant coldness.",
    },
    practice: {
      prompt:
        "Why is it medically inaccurate to assume that only visibly thin athletes can experience disordered eating or Relative Energy Deficiency in Sport (RED-S)?",
      choices: [
        "Only varsity track sprinters and lap swimmers ever develop low-energy deficiency in high school",
        "Outward body weight accurately shows bone density and hormone balance without clinical evaluation",
        "Restrictive fueling and compulsive exercise harm energy, bone, and heart health across ALL body sizes",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each fictional student habit to whether it reflects sustainable fueling/training or a concerning pattern needing supportive check-in.",
      pairs: [
        ["Taking a scheduled rest day calmly when legs feel heavy and fueling normally", "Sustainable training habit"],
        ["Feeling intense panic after missing one workout and skipping dinner to compensate", "Concerning pattern—seek support"],
        ["Training secretly through dizziness and stress-fracture pain while hiding meals", "Concerning pattern—seek support"],
        ["Checking in privately with the school nurse or RD about persistent afternoon fatigue", "Healthy help-seeking step"],
      ],
    },
    check: {
      prompt:
        "Fictional case: Jordan realizes his own rules around food and extra secret workouts are leaving him exhausted and anxious, and he feels nervous about speaking up publicly at lunch. Which private help step is safest and most effective?",
      choices: [
        "Post anonymously in unverified online fitness forums to request an even stricter meal-tracking plan",
        "Request a private check-in (or send a brief note) with the school nurse, counselor, trainer, or doctor",
        "Conceal the daytime dizziness until final exams finish so coaches keep his training mileage unchanged",
      ],
      correct: 1,
    },
    reteach:
      "Use a simple two-part lens to tell supportive fitness apart from harmful patterns: Flexibility and Fuel. Healthy movement flexes around rest days, injuries, and social meals, leaving energy for school and life. Harmful patterns turn rigid and secretive—skipping food to compensate, exercising through pain or lightheadedness, feeling trapped by guilt over rest, or withdrawing from people you care about. Anyone of any body size can encounter these struggles, and reaching out privately—to a school nurse, counselor, athletic trainer, doctor, registered dietitian, or trusted caregiver—is a strong, confidential first step toward feeling well again.",
    transfer: {
      setting: "Concerned teammate private check-in",
      prompt:
        "Fictional case: Maya notices her teammate Sam consistently throws away lunch, does secret extra sets after every practice despite shoulder pain, and nearly fainted in the locker room. What is Maya's caring, responsible action?",
      choices: [
        "Comment loudly on Sam's body appearance in front of teammates to encourage eating more lunch",
        "Promise never to mention the locker-room near-fainting incident to the coach or athletic trainer",
        "Show private care without body remarks, offer to visit the nurse together, and alert a trusted adult",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Fictional case: Alex has been restricting meals, exercising two extra hours every evening even while ill, and feeling dizzy during morning classes. Which confidential help plan best addresses this pattern?",
      choices: [
        "Arrange a private visit with the school nurse, counselor, or doctor (plus RD) to pause unsafe habits",
        "Continue evening workouts through illness while ordering unverified online stimulant energy powders",
        "Decide whether medical help is necessary purely by mirror appearance while ignoring morning dizziness",
      ],
      correct: 0,
      rubric: {
        what: "Identifies warning signs of harmful eating or compulsive exercise across all body types and names safe confidential support options",
        notYet: "Praises compulsive training through pain/dizziness, ties risk to body appearance, or discourages confidential medical/counselor help.",
        partly: "Spots one concerning eating or exercise sign, yet omits confidential professional support channels or body-neutral reasoning.",
        yes: "Recognizes behavioral and physical harm signs (including RED-S) without body-size bias and selects confidential adult/clinical help options cleanly.",
      },
    },
  },

  "aivo.physical-education.10.two-activity-competence": {
    materials: "a two-activity modified-play rule and form card (pickleball/seated pickleball + wheelchair basketball/boccia), scorecard template, and AAC or response cards",
    stimulus:
      "Two-Activity Modified Play Form & Scoring Brief (R12 Note: Digital Check Assesses Scoring & Form-in-Play Recognition; Live Motor Competence Observed by Authorized PE Educator): Activity A — Pickleball / Seated Pickleball (Modified Doubles or Singles to 11, Win by 2): Key Rules: Underhand serve diagonally cross-court; Two-Bounce Rule (receiving side must let serve bounce once, serving side must let return bounce once before any volley); Non-Volley Zone ('Kitchen'—no volleying while touching the zone line); Side-out scoring (only serving side scores; wheelchair players permitted two bounces). Core Form: Compact continental-grip dink/drive from balanced ready stance or angled chair. Activity B — Wheelchair Basketball / Modified Half-Court Basketball (2 pts inside arc, 3 pts outside arc, 1 pt free throw): Key Rules: Push-dribble rule in wheelchair basketball (maximum 2 pushes of wheels before dribbling, passing, or shooting); standing travel rule (pivot foot stays anchored without dribble); spacing and balanced triple-threat / passing-lane form.",
    teach:
      "Demonstrating competence across two different self-selected activities shows that you can hold steady technique while simultaneously tracking live scoring and rules—not just repeating isolated drills. In a net/wall activity like pickleball or seated pickleball, competence means executing controlled underhand serves and soft kitchen dinks while tracking the two-bounce rule, side-out scoring, and win-by-two tiebreaks. In an invasion or target activity like wheelchair basketball or boccia, competence pairs clean passing, spacing, and push-dribble or pivot mechanics with accurate point tallying. Digital tasks here confirm your rule, scoring, and form-in-play judgment across two distinct sports while your PE instructor evaluates live adapted or standing performance.",
    guided: {
      prompt:
        "In modified pickleball (Activity A), the score is 10–10. The serving team delivers a legal diagonal serve; the receiver lets it bounce once and hits a sharp return. Before that return bounces, the server steps forward and volleys it cleanly over the net. What is the correct rule and scoring call?",
      choices: [
        "Award a point to the serving side (11–10) and conclude the modified pickleball match immediately",
        "Call a Two-Bounce Rule fault against the server; side-out occurs and the score stays tied 10–10",
        "Replay the entire rally from scratch because volleys become legal once the ball crosses twice",
      ],
      correct: 1,
      hint: "Both the serve AND the return of serve must bounce once before either side is allowed to volley.",
    },
    practice: {
      prompt:
        "In Activity B (wheelchair basketball modified half-court play), Priya catches a crisp chest pass on the wing, pushes her wheels three consecutive times down the baseline without bouncing the ball, and lays it in inside the arc. What is the correct officiating and technique call?",
      choices: [
        "Count 2 points because up to four uninterrupted wheel pushes are legal during baseline drives",
        "Award 3 points plus an extra free throw for completing an uncontested open-court baseline layup",
        "Call a travel violation (exceeded 2 pushes without a dribble/pass); no basket, defense takes ball",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each modified-play moment across two self-selected activities to its accurate rule or form-under-play standard.",
      pairs: [
        ["Score reaches 11–10 in pickleball played to 11, win by 2", "Play continues until one side leads by 2"],
        ["Holding paddle ready at chest height behind the kitchen line during dink rally", "Sound net/wall form and zone compliance"],
        ["Taking two clean wheel pushes, dribbling once, then passing to an open cutter", "Legal wheelchair basketball push-dribble"],
        ["In boccia, measuring three red balls closer to the white jack than any blue ball", "Red scores 3 points for that end"],
      ],
    },
    check: {
      prompt:
        "During Activity A (pickleball) with side-out scoring, Team Blue serves leading 9–7. Team Gold wins a clean 8-shot rally after both bounces occur legally. What happens to the score and serve?",
      choices: [
        "Score remains 9–7 (no point awarded on side-out); serve rotates to Team Gold (or second server)",
        "Team Gold immediately receives 2 points to tie the match 9–9 while Team Blue retains the serve",
        "Team Blue gains 1 point to lead 10–7 because they opened the rally with a clean diagonal serve",
      ],
      correct: 0,
    },
    reteach:
      "Carrying competence into two different activities means keeping two mental channels open at once: Clean Mechanics and Live Score/Rules. Before modified play starts, review three essentials for each chosen activity—(1) How points are earned and won (e.g., side-out to 11 win by 2 in pickleball; 2/3/1 points in basketball; balls nearer the jack than the opponent's closest ball in boccia); (2) One signature movement rule (Two-Bounce/Kitchen line; 2-push dribble or pivot foot); and (3) One reliable ready-position form cue that keeps your technique calm when rallies speed up.",
    transfer: {
      setting: "Intramural two-sport showcase",
      prompt:
        "In a two-activity showcase combining boccia (target) and badminton (net/wall, modified rally scoring to 15, win by 2), Devon's team trails 13–14 in badminton when Devon wins the next rally cleanly while serving. Meanwhile, in boccia, two of Devon's blue balls rest closer to the jack than the opponent's closest red ball. What are the two accurate scoring outcomes?",
      choices: [
        "Badminton stays 13–14 under side-out scoring only; Boccia awards 1 single point to blue for that end",
        "Badminton ties 14–14 under rally scoring (win by 2); Boccia awards 2 points to blue for that end",
        "Badminton ends immediately at 14–14; Boccia awards 0 points unless all six balls touch the jack",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Maya selects seated pickleball (Activity A) and modified half-court basketball (Activity B) for her Grade 10 demonstration. Which summary demonstrates accurate form and scoring competence in BOTH activities?",
      choices: [
        "Uses balanced dinks outside the kitchen with side-out rules; holds 2-push/pivot form with 2/3/1 scoring",
        "Steps into the kitchen to smash first returns; counts every made hoop as 2 points while ignoring travels",
        "Holds clean warm-up form in isolated lines for both sports, yet stops tracking rules once play starts",
      ],
      correct: 0,
      rubric: {
        what: "Applies competent technique cues alongside accurate scoring and movement rules across two self-selected modified-play activities",
        notYet: "Misapplies core scoring or movement rules (such as two-bounce, win-by-2, or push-dribble/pivot) or drops form during modified play.",
        partly: "Demonstrates accurate rules and form recognition in one chosen activity, yet makes scoring or rule errors in the second activity.",
        yes: "Accurately pairs steady game-ready technique cues with exact scoring and movement rules across two distinct standing or adapted activities.",
      },
    },
  },
};
