/**
 * Wave 4 Grades 11–12 Physical Education & Health lessons (`physical-education-g11-12`, Vigor).
 *
 * Covers all 26 Grades 11–12 PE & Health standards (13 Grade 11 + 13 Grade 12)
 * across movement concepts, motor skills, fitness periodization, injury/outdoor/
 * emergency safety, personal & social responsibility, evidence-based nutrition &
 * culinary readiness, and recovery/wellbeing navigation.
 *
 * Every lesson provides a complete 7-phase instructional loop anchored in a concrete
 * shared `stimulus` reference artifact, honoring seated, wheelchair, prosthetic,
 * low-impact, and sensory-adapted participation as equal athletics. Digital items
 * honestly assess planning, safety judgment, biomechanical/tactical recognition,
 * data evaluation, and resource literacy without speed-scoring, body-size shaming,
 * or claims of digital motor-execution grading.
 */

export const lessons = {
  // ===========================================================================
  // GRADE 11 PHYSICAL EDUCATION & HEALTH (13 skills)
  // ===========================================================================

  "aivo.physical-education.11.adapt-to-constraints": {
    materials:
      "modified court diagram card, constraint-swap checklist, magnetic player markers, and seated or standing movement reference cards",
    stimulus:
      "Modified Court Constraints Brief — Unified Seated & Standing Court Ball\n• Court Dimensions: Narrowed from 18 m × 9 m to 12 m × 6 m so every teammate stays connected in live play.\n• Equipment Swap: Oversized 28 cm low-bounce foam ball (slower air flight and shorter rebound than a standard court ball).\n• Rule Constraint: Every offensive possession must include at least one bounce pass or roll through the central low-contact lane before attempting a score.\n• Access Parity: Athletes may participate seated on mats, in sports wheelchairs, or standing, with an equal two-bounce return option in the backcourt.",
    teach:
      "Skilled athletes read the rules, playing space, and equipment before choosing a tactic rather than forcing habits built for a different game. In a constraint-led approach, shrinking a court to 12 m × 6 m and switching to a slower, low-bounce foam ball changes which options actually succeed. Deep overhead power shots lose effectiveness because the light ball decelerates mid-air and defenders cover less width, whereas sharp short angles, quick triangle support, and clean passes into the required central lane create reliable scoring chances. Treating seated, wheelchair, and standing options as equal tactical strengths lets the whole lineup redesign spacing together.",
    guided: {
      prompt:
        "Using the Modified Court Constraints Brief, your squad keeps hitting full-power baseline drives with the 28 cm foam ball, and defenders easily catch every floating shot. Which tactical adjustment fits the new ball and 12 m × 6 m court?",
      choices: [
        "Switch to compact swings aimed at short open angles after feeding the central low-contact lane",
        "Keep swinging at maximum force from the back edge so the foam ball eventually gains extra rebound",
        "Stand shoulder to shoulder along the baseline and avoid passing into the middle zone altogether",
      ],
      correct: 0,
      hint: "Look at how the oversized low-bounce ball travels and which lane every possession must touch first.",
    },
    practice: {
      prompt:
        "During the second half of unified court ball, your team must connect through the central low-contact lane before attacking, yet both wings hug the outer sidelines far from the middle. How should your group reshape court spacing?",
      choices: [
        "Stack all three players tightly inside the back corner to wait for an opponent's unforced mistake",
        "Move one teammate into a central pivot role so both wings hold clear diagonal bounce-pass lanes",
        "Ignore the required central touch and launch long shots directly from behind the service line",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Pair each game constraint from the brief with the technical or tactical adjustment that keeps play effective.",
      pairs: [
        ["Oversized low-bounce foam ball slows down mid-flight", "Use crisp short-angle placement instead of deep drives"],
        ["Court width narrows from 9 m down to 6 m", "Shift from wide flat lines to staggered front-and-back depth"],
        ["Possession requires a pass through the central low-contact lane", "Position a central link teammate to open passing angles"],
        ["Equal two-bounce backcourt allowance is active", "Recover toward center early rather than chasing low rebounds"],
      ],
    },
    check: {
      prompt:
        "Why does repeating full-court varsity tactics usually break down when equipment weight, court size, or access rules change?",
      choices: [
        "Because modified games remove every strategic principle and depend purely on random luck",
        "Because teammates who use wheelchairs or seated bases require separate non-competitive rules",
        "Because effective tactics depend on matching movement choices to the real flight, space, and rules",
      ],
      correct: 2,
    },
    reteach:
      "Whenever a rule, surface, or piece of gear shifts, pause for thirty seconds and audit three variables: space, object behavior, and required touches. If the space shrinks, stagger depth instead of spreading wide; if the ball flies slower or bounces lower, shorten your swing and aim for open gaps rather than raw power. Checking how seated, wheelchair, and standing teammates best link through mandatory zones turns any constraint into an organized tactical edge.",
    transfer: {
      setting: "Adaptive community boccia & courtyard league",
      prompt:
        "At a breezy outdoor park courtyard, organizers swap in heavier tactile balls and open a side ramp chute for players rolling from wheelchairs. Gusts blow across the upper lane. Which game plan responds cleanly to those outdoor conditions?",
      choices: [
        "Favor low-trajectory rolling shots along the wind-sheltered edge and align ramp angles away from gusts",
        "Loft high-arc throws straight into the crosswind so the breeze carries the ball over blockers",
        "Cancel the match immediately because outdoor wind makes every precision adjustment impossible",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "In a compact half-court basketball scrimmage, a new rule requires three completed passes—including at least one bounce pass to a seated or wheelchair teammate—before any shot counts. Which team redesign satisfies the constraint while maintaining crisp offensive flow?",
      choices: [
        "Have one ball handler dribble continuously around the perimeter until defenders leave a lane open",
        "Run continuous triangle cuts around the key so every passer always sees two uncluttered pass options",
        "Place the seated teammate motionless near half-court solely to touch the ball once every few minutes",
      ],
      correct: 1,
      rubric: {
        what: "adapting movement tactics and team spacing to modified rules, gear, and inclusive participation",
        notYet:
          "Keeps default full-court habits unchanged despite the new rule or leaves teammates isolated outside active play.",
        partly:
          "Identifies one equipment or rule tweak accurately while needing guidance to coordinate spacing for the whole lineup.",
        yes: "Revises both individual technique and group spacing to match altered space, equipment, and inclusive rules cohesively.",
      },
    },
  },

  "aivo.physical-education.11.advanced-technique-performance": {
    materials:
      "advanced technique cue matrix, match-footage stillness cards, grip-tension reference gauge, and seated/standing tactical boards",
    stimulus:
      "Advanced Technique Cue & Condition Card — Three Electives\n• Pickleball Topspin Drop (Standing or Wheelchair): Ideal when opponents crowd the non-volley kitchen line. Key cues: relaxed grip (4/10 tension), contact ahead of lead hip or wheel hub, compact low-to-high brush finishing near shoulder height.\n• Aquatic Wall Turn (Flip Turn or Adapted Hand-Touch Push-Off): Trigger at the lane T-mark (2 m from wall). Key cues: tuck chin smoothly or rotate cleanly off wall touch, plant feet/knees symmetrically, lock arms in streamline framing ears before restarting stroke.\n• Crossover Cut / Wheelchair Brake-Pivot: Ideal when a defender overcommits to your dominant side. Key cues: anchor inside foot or brake inside wheel crisply, drive opposite push-rim or outside leg into open space, keep head up scanning help defense.",
    teach:
      "Executing an advanced skill in live play requires pairing sharp tactical recognition with two or three stable biomechanical cues that survive pressure and fatigue. For instance, a pickleball topspin drop works best specifically when opponents press tight to the non-volley line, forcing them to hit upward off a dipping ball; attempting the same shot with a clenched 9/10 grip pops the ball high for an easy put-away. Likewise, a wheelchair brake-pivot or standing crossover cut succeeds when you read an overcommitted defender first, anchor your inside base cleanly, and drive into open space with eyes scanning ahead. Note that digital analysis builds your cue and timing judgment, while live movement mastery is observed separately by an authorized PE educator across standing or adapted formats.",
    guided: {
      prompt:
        "In a doubles pickleball rally, both opponents move right up to the non-volley kitchen line waiting for a hard drive. According to the cue card, which shot choice and form adjustment fits this game situation?",
      choices: [
        "Grip the paddle as tightly as possible and drive flat directly at the opponent's chest height",
        "Step backward off balance and swing downward behind your hip to loft a high defensive lob",
        "Use a soft 4/10 grip and a compact low-to-high brush in front of your lead hip to dip a topspin drop",
      ],
      correct: 2,
      hint: "Check the Pickleball Topspin Drop row for both the opponent's court position and the grip tension cue.",
    },
    practice: {
      prompt:
        "During a 4-on-4 wheelchair basketball possession, the defender shifts aggressively onto Jordan's right push-side to block the baseline drive. Which sequence applies the brake-pivot cues cleanly?",
      choices: [
        "Brake the inside wheel firmly, rotate into the open left lane with the opposite push-rim, and keep eyes up",
        "Push both wheels straight into the defender's front frame while looking down at the basketball",
        "Stop completely near half-court and toss a blind backward pass without checking teammate angles",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each live-play breakdown observation to the invariant form cue from the card that corrects it.",
      pairs: [
        ["Pickleball drop pops high into the opponents' strike zone", "Ease grip pressure to 4/10 and brush smoothly upward"],
        ["Swimmer stalls and loses glide distance right off the pool wall", "Lock biceps tightly beside ears in streamline before stroking"],
        ["Ball handler drives directly into an unexpected help defender", "Keep chin level and eyes scanning court lanes during the pivot"],
        ["Contact point drifts late behind the player's hip or wheel hub", "Prepare paddle early to strike cleanly in front of the body"],
      ],
    },
    check: {
      prompt:
        "Why does an athlete need both tactical timing and reliable form cues to succeed with an advanced technique in a live match?",
      choices: [
        "Because referees award extra bonus points whenever a complex skill appears on any possession",
        "Because executing clean mechanics in the wrong game situation still hands opponents an advantage",
        "Because advanced techniques remove the need for court awareness once muscle memory develops",
      ],
      correct: 1,
    },
    reteach:
      "Think of every advanced game move as an 'if-then' decision locked to two anchors. First read the trigger: if opponents crowd the net, select the soft dipping drop; if a defender leans hard to one side, trigger the brake-pivot or cut into the open lane. Next hold your invariant cues steady under fatigue—relaxed hands, early contact out front, or locked streamline off the wall—so the movement stays repeatable when the game speeds up.",
    transfer: {
      setting: "Lap swim and aquatic fitness session",
      prompt:
        "While swimming continuous moderate laps—using either a flip turn or an adapted two-hand wall push-off—Priya starts stroking her arms the instant her feet leave the tile wall, creating heavy drag. Which adjustment preserves momentum off the turn?",
      choices: [
        "Lift the head high above the water surface immediately on push-off to inspect the far lane clock",
        "Kick wide outside the lane lines before closing hands together at the mid-pool mark",
        "Hold a tight streamline with biceps framing the ears through the initial glide before taking stroke one",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "In a small-sided badminton rally, your opponent recovers deep near the back boundary line, leaving the front service zone wide open. Which decision demonstrates sound tactical selection paired with an accurate technical cue?",
      choices: [
        "Choose a feathered front-court net drop using relaxed finger touch and contact cleanly in front of the body",
        "Launch another deep overhead smash straight back to the opponent's waiting racket from behind the shoulder",
        "Freeze at the back corner after striking so you conserve leg or arm effort for the following point",
      ],
      correct: 0,
      rubric: {
        what: "selecting an advanced technique at the right tactical moment and identifying its key form cues",
        notYet:
          "Chooses an advanced skill without reading opponent position or selects cues that contradict balanced control.",
        partly:
          "Identifies either the appropriate game situation or one core form cue while missing how they connect under play.",
        yes: "Matches an advanced movement to the exact game trigger and states invariant biomechanical cues accurately for educator-observed play.",
      },
    },
  },

  "aivo.physical-education.11.advocate-access-need": {
    materials:
      "Ask-Agree-Action advocacy card, environmental-barrier audit sheet, accessible equipment menu, and written or AAC request script cards",
    stimulus:
      "Teammate Access Advocacy Protocol — Ask, Agree, Action\n• Step 1 (Check Consent First): Speak privately with your teammate before involving officials or captains. Ask whether they want support speaking up, prefer leading via speech/AAC/written note, or prefer to handle it solo. Never share personal medical details.\n• Step 2 (Name the Environmental Barrier): Describe the setup obstacle—glare, acoustic echo, narrow lane, ball contrast—rather than labeling a teammate as unable.\n• Step 3 (Propose a Concrete, Fair Adjustment): Suggest a practical rule or equipment swap that preserves competitive challenge for every participant.\n• Step 4 (Verify After Trying): Check back briefly during a natural break to confirm the change works smoothly.",
    teach:
      "Advocating well for a teammate's access need starts with consent and respect for their autonomy. Speaking up without checking first—or announcing someone's private health information in front of the gym—takes agency away instead of offering support. Using the Ask-Agree-Action protocol keeps your teammate in the lead: confirm privately how they want the request framed, describe the barrier in the gym environment or rulebook rather than as a personal limitation, propose a clear swap that keeps game integrity intact for everyone, and check back privately afterward.",
    guided: {
      prompt:
        "Before a gym scrimmage, your teammate Sam—who uses hearing aids—mentions privately that the sharp metal whistle echoes painfully and asks if you will co-request a change with the student referee. Which wording follows the protocol best?",
      choices: [
        "Tell the whole gym loudly about Sam's hearing aids so everyone slows down their play around Sam",
        "Walk over with Sam and ask the referee to pair a visible hand-flag signal with a softer stop cue so everyone catches restarts clearly",
        "Walk up to the referee alone without Sam and demand the class stop playing court games completely",
      ],
      correct: 1,
      hint: "Look at Steps 2 and 3: target the acoustic barrier and offer a clear swap that works fairly for the entire game.",
    },
    practice: {
      prompt:
        "During badminton warm-ups, you notice a classmate with low vision missing pale white shuttlecocks against the bright white gym wall, though they have not asked you for help yet. What is the respectful first move?",
      choices: [
        "Interrupt the teacher mid-lesson to announce that your classmate cannot track regular white shuttlecocks",
        "Quietly replace all shuttlecocks yourself without telling anyone so the class is surprised when play begins",
        "Check in privately with your classmate to ask whether switching to high-contrast neon shuttlecocks would help and how they want to ask",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each teammate advocacy action to its stage in the Ask-Agree-Action protocol.",
      pairs: [
        ["Ask privately if a teammate wants you beside them when talking to the official", "Step 1: Check Consent First"],
        ["Point out that overhead court glare hides the pale gray ball mid-air", "Step 2: Name the Environmental Barrier"],
        ["Suggest using a bright yellow ball and clear sideline bounce rule for both teams", "Step 3: Propose a Concrete Adjustment"],
        ["Check in quietly during the water break to ask whether the new ball solved the glare", "Step 4: Verify After Trying"],
      ],
    },
    check: {
      prompt:
        "Why does framing a request around an environmental barrier instead of a teammate's medical diagnosis produce stronger, more respectful advocacy?",
      choices: [
        "It protects the teammate's privacy and focuses the group on fixing a solvable setup flaw",
        "It hides the rule change from the opposing team so your lineup gains a secret scoring edge",
        "It lets the student official reject the adjustment whenever the gym schedule feels crowded",
      ],
      correct: 0,
    },
    reteach:
      "Great teammate advocacy works *with* someone, never *over* them. Remember the four-part loop: check consent privately first, identify the barrier in the gear or rule instead of diagnosing a person, suggest a specific adjustment that preserves real competition for all players, and verify afterward that it actually helped. Written notes, AAC cards, or joint conversations are all equally effective ways to deliver the request.",
    transfer: {
      setting: "Intramural community recreation league",
      prompt:
        "At a neighborhood rec center, a thick rubber audio cord runs across the sideline entrance where your teammate rolls onto the court in a sports wheelchair. Your teammate asks for your backup talking to the floor supervisor. What should you do together?",
      choices: [
        "Ask spectators to lift your teammate's wheelchair across the cord before every single substitution",
        "Approach the supervisor together, note the exposed sideline cord hazard, and request a bevelled cable ramp or rerouted cord",
        "Tell your teammate to sit out the first game until league staff notice the cord on their own",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "During a station-based conditioning circuit, a teammate using a running-blade prosthesis shares privately that the narrow wooden step box feels slick and asks you to help request a safer setup from the instructor. Which advocacy plan demonstrates full protocol mastery?",
      choices: [
        "Explain your teammate's full medical background openly to the whole class and sit out the step station together",
        "Quietly shove the wooden box against the wall during rotation without telling the instructor or testing floor traction",
        "Confirm your teammate's phrasing, point out the slick narrow box, request a flat floor-target option, and check back later",
      ],
      correct: 2,
      rubric: {
        what: "advocating respectfully for a teammate's consented equipment or rule access adjustment",
        notYet:
          "Acts without checking teammate consent, shares private medical details publicly, or proposes leaving the teammate out.",
        partly:
          "Proposes a workable gear or rule swap yet skips checking consent beforehand or forgets to verify effectiveness afterward.",
        yes: "Obtains teammate consent, frames the barrier around environment or rules, proposes an inclusive fair adjustment, and verifies follow-through.",
      },
    },
  },

  "aivo.physical-education.11.catch-overuse-signs": {
    materials:
      "four-week training-and-symptom log, RPE-and-pain distinction chart, workload-spike calculator card, and recovery referral guide",
    stimulus:
      "Four-Week Training & Symptom Log — Devon (Wheelchair Track & Upper-Body Conditioning)\n• Week 1: 18 km push volume | Avg RPE 5/10 | Morning Resting HR 60 bpm | Sleep 8.5 hrs | Mild general muscle fatigue clearing within 24 hrs.\n• Week 2: 20 km (+11.1%) | Avg RPE 6/10 | Morning Resting HR 61 bpm | Sleep 8.0 hrs | Light forearm tightness after long set, gone next morning.\n• Week 3: 28 km (+40.0% spike) | Avg RPE 8/10 | Morning Resting HR 67 bpm (+7 bpm) | Sleep 6.5 hrs | Right anterior shoulder aches during warm-up and lingers 48 hrs.\n• Week 4 (Mon–Wed): 16 km in 3 days | Avg RPE 9/10 | Morning Resting HR 70 bpm (+10 bpm) | Sleep 6.0 hrs | Sharp pinpoint pinch in front right shoulder during push stroke and backpack lift; persistent irritability.\n• Warning Thresholds: Weekly load jump >10–15%, sharp or localized joint/tendon pain persisting during activity or daily tasks, resting HR elevated >=5–7 bpm across consecutive mornings, and declining sleep/output.",
    teach:
      "Healthy training produces temporary, broad muscle fatigue that resolves within a day or two as tissue adapts; overuse and overtraining look markedly different in a log. Warning signs cluster across both local tissue and whole-body recovery: a sudden jump in weekly workload well past the 10–15% range, localized joint or tendon pain that starts during warm-up or daily tasks, an elevated morning resting heart rate (+5 to +7 bpm or more above baseline), disrupted sleep, and higher perceived effort for ordinary work. Catching those trends in Week 3 rather than pushing into Week 4 lets you reduce load early and consult a coach, athletic trainer, or healthcare adult before a preventable injury sidelines your season.",
    guided: {
      prompt:
        "Inspect Devon's Four-Week Training & Symptom Log. Which cluster of measurements in Week 3 first signals emerging overuse and systemic recovery strain?",
      choices: [
        "A 40% weekly push-volume spike paired with a +7 bpm resting heart-rate jump and shoulder ache persisting 48 hours",
        "A modest 11.1% weekly push increase paired with 8 hours of sleep and mild tightness gone by morning",
        "Maintaining 18 km of aerobic volume at RPE 5/10 with normal warmth clearing within one day",
      ],
      correct: 0,
      hint: "Compare Week 3's percentage jump, morning resting heart rate, and localized shoulder duration against the Warning Thresholds.",
    },
    practice: {
      prompt:
        "How can a high-school athlete tell normal post-workout muscle soreness apart from a localized overuse warning sign that calls for pausing load?",
      choices: [
        "Normal soreness flares sharply inside one joint capsule during light tasks and lingers for several weeks",
        "Overuse warning pain spreads broadly across both legs after squats and disappears within one warm-up set",
        "Normal soreness feels dull across muscle bellies and fades in 24–48 hrs, while overuse is sharp near a joint or tendon",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Classify each training-log observation as either normal adaptation or an overuse/overtraining warning sign.",
      pairs: [
        ["Dull bilateral thigh fatigue after new squats that eases within 36 hours", "Normal training adaptation"],
        ["Morning resting HR stays 8 bpm above baseline across four straight days with poor sleep", "Overuse or overtraining warning"],
        ["Sharp pinpoint Achilles pain that returns during warm-up and walking upstairs", "Overuse or overtraining warning"],
        ["Gradual 10% weekly distance rise with steady RPE 5/10 and normal energy", "Normal training adaptation"],
      ],
    },
    check: {
      prompt:
        "By Wednesday of Week 4, Devon logs sharp anterior shoulder pinching during both pushing and lifting a backpack, alongside 6 hours of sleep and a 70 bpm resting heart rate. What is the safest immediate action?",
      choices: [
        "Double the remaining Thursday and Friday mileage so the shoulder loosens up through repetition",
        "Pause heavy pushing and overhead work immediately, report the log to a coach or athletic trainer, and seek medical evaluation",
        "Take over-the-counter pain relievers before every workout so the sharp pinch stays masked during intervals",
      ],
      correct: 1,
    },
    reteach:
      "Your practice log is an early-warning dashboard, not just a mileage trophy case. Whenever weekly volume jumps sharply beyond 10–15%—or you see a combo of pinpoint joint/tendon pain, rising morning heart rate, shorter sleep, and rising RPE—treat it as a yellow-to-red light. Scaling intensity down for several days and bringing your log to an athletic trainer, coach, or healthcare adult protects months of future participation.",
    transfer: {
      setting: "High-school dance & conditioning studio",
      prompt:
        "A contemporary dancer triples jump-rehearsal hours during showcase prep and logs three straight days of pinpoint inner-shin tenderness that hurts even when walking up stairs between classes. Which step prevents a stress fracture?",
      choices: [
        "Halt impact jumping immediately, share the symptom log with the dance instructor and athletic trainer, and arrange clinical clearance",
        "Wrap the shin tightly with elastic tape and keep rehearsing full jumps while avoiding stairs afterward",
        "Switch solely to harder barefoot landings on concrete to toughen the lower-leg bone before showcase night",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A peer shows you an indoor rowing log: weekly meters leaped 35% in one week, sharp outer-elbow pain now flares on every stroke, morning heart rate sits 6 bpm higher, and usual paces feel like RPE 9/10. Which response best applies overuse-prevention reasoning?",
      choices: [
        "Recommend skipping warm-ups and pulling heavier damper resistance so the elbow tendon adapts to the new weekly workload",
        "Advise pushing through two more full high-meter weeks so the sudden volume increase settles into a regular training habit",
        "Flag the 35% meter jump and localized elbow pain, urge pausing heavy pulls, and suggest sharing the log with an athletic trainer",
      ],
      correct: 2,
      rubric: {
        what: "identifying multi-signal overuse or overtraining patterns from a training log and initiating safe load reduction plus adult referral",
        notYet:
          "Advises pushing through sharp localized pain or overlooks workload spikes and systemic fatigue signals in the log.",
        partly:
          "Spots either the localized pain or the volume jump accurately while omitting concrete load reduction or adult/medical check-in.",
        yes: "Synthesizes workload spikes, localized tissue pain, and systemic fatigue markers to recommend immediate load modification and adult or clinical evaluation.",
      },
    },
  },

  "aivo.physical-education.11.plan-budget-culture-week": {
    materials:
      "weekly grocery unit-price sheet, $42 budget worksheet, cultural staple swap cards, and limited-appliance recipe organizer",
    stimulus:
      "Weekly Grocery Budget & Kitchen Constraints — $42.00 Cap (14 Lunches & Dinners; Rice Cooker, Single Hot Plate, Fridge)\n• Versatile Cultural Staple Basket ($42.00 total -> $3.00/meal across 14 meals):\n  - Jasmine or brown rice (2 lb, 16 servings): $2.40 ($0.15/serving)\n  - Dry black beans (2 lb, 20 servings): $2.60 ($0.13/serving)\n  - Corn tortillas (30-pack): $3.00 ($0.10 each)\n  - Eggs (18-count): $4.50 ($0.25/egg) + Firm tofu (2 blocks, 8 servings): $5.00\n  - Frozen mixed greens & broccoli (2 × 16 oz bags): $4.00\n  - Fresh carrots, onions, garlic, cilantro, limes bundle: $6.50\n  - Canned diced tomatoes & coconut milk (2 cans each): $6.00\n  - Peanut butter (16 oz) + rolled oats (18 oz): $5.00\n  - Cultural spice blend / soy sauce / salsa jar: $3.00\n• Convenience Comparison: 7 pre-packaged microwavable bowls at $5.50 each = $38.50 (covers only half the week and leaves $3.50 for the other 7 meals).",
    teach:
      "Planning nourishing meals on a tight budget never requires giving up family or cultural foods—and it never relies on skipping meals or restrictive dieting. Traditional staples across global cuisines—rice, beans, tortillas, lentils, tofu, eggs, oats, frozen greens, and signature aromatics like garlic, lime, ginger, or spice blends—deliver reliable carbohydrates, protein, fiber, and flavor at the lowest unit cost in the store. Cross-utilizing one pot of cooked rice and seasoned beans across tacos, grain bowls, and savory fried rice matches real kitchen limits like a rice cooker and single burner while stretching $42.00 smoothly across all fourteen lunches and dinners.",
    guided: {
      prompt:
        "Comparing the $42.00 Versatile Staple Basket against seven $5.50 pre-packaged bowls ($38.50), why does the staple basket serve a student's active week far more effectively?",
      choices: [
        "The pre-packaged bowls supply enough meals for fourteen days while leaving surplus grocery cash",
        "The staple basket averages $3.00 across all 14 balanced meals while preserving cultural seasonings and fitting the rice cooker",
        "The staple basket removes carbohydrates completely so the student spends less time eating between classes",
      ],
      correct: 1,
      hint: "Compare total meals covered (14 vs. 7) and cost per meal ($3.00 vs. $5.50) in the budget reference.",
    },
    practice: {
      prompt:
        "While checking out, Elena's weekly grocery cart totals $47.50 against her $42.00 cap because she picked up $8.50 of pre-cut single-serve fruit cups instead of $3.00 of whole seasonal bananas and oranges. Which adjustment brings the cart on budget without sacrificing fruit?",
      choices: [
        "Swap the $8.50 pre-cut cups for $3.00 of whole seasonal fruit, lowering the cart directly to $42.00",
        "Remove the rice, beans, and frozen greens altogether so the single-serve fruit cups still fit the budget",
        "Leave every item in the cart and skip lunch on three school days to recover the extra $5.50",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each weekly budget-meal strategy to the practical problem it solves.",
      pairs: [
        ["Using cilantro, onions, and black beans in tacos, bowls, and soups", "Prevents produce spoilage and cuts cost per meal"],
        ["Batch-cooking grains and legumes in a rice cooker", "Works smoothly with limited dorm or small-kitchen gear"],
        ["Budgeting $3.00 for salsa, soy sauce, or family spice blends", "Honors cultural food traditions on a fixed budget"],
        ["Comparing price per ounce on grocery shelf tags", "Avoids paying markups for small convenience packaging"],
      ],
    },
    check: {
      prompt:
        "Why is planning balanced staple meals with carbohydrates, protein, fats, and produce wiser than skipping meals to stay under a weekly grocery budget?",
      choices: [
        "Skipping meals automatically lowers grocery unit prices during evening supermarket hours",
        "High-school athletes only require water and single-nutrient bars during busy exam weeks",
        "Consistent balanced fueling sustains brain focus, mood stability, and physical recovery across the entire week",
      ],
      correct: 2,
    },
    reteach:
      "Treat a weekly food budget like a three-step recipe builder: anchor with low-cost bulk staples (rice, beans, oats, tortillas), add affordable proteins and frozen or seasonal produce (eggs, tofu, frozen broccoli, carrots), and finish with one or two cultural flavor builders you genuinely enjoy. Checking unit prices and reusing ingredients across three or four simple dishes keeps every meal satisfying, culturally authentic, and well within your spending limit.",
    transfer: {
      setting: "Family grocery run with fixed weekly cash",
      prompt:
        "Shopping for a household favorite—West African peanut stew with greens over rice—on a strict $42.00 weekly food allocation, which shopping strategy preserves the dish's cultural heart while covering the whole week?",
      choices: [
        "Buy only small luxury snack packs and skip peanut butter, greens, and rice to save prep minutes",
        "Purchase bulk rice, peanut butter, canned tomatoes, frozen collards/spinach, onions, and spices to batch-cook multi-day portions",
        "Order restaurant delivery of the stew twice and eat plain dry crackers for the other five days",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A senior with only a microwave and mini-fridge has a $35.00 weekly lunch-and-dinner cap and loves South Asian dal and rice. Which plan honors their budget, kitchen tools, and food traditions?",
      choices: [
        "Spiced lentil pouches ($9), microwave rice ($10), frozen spinach ($4), yogurt ($4.50), fruit ($3), and spices ($3) = $33.50",
        "Raw dried chickpeas needing two hours of stovetop boiling, whole spices, and a new electric pressure cooker totaling $48.00",
        "Six bottled iced coffees, single-serve deli wraps, and vending chips totaling $34.50 so zero cooking or dishwashing happens",
      ],
      correct: 0,
      rubric: {
        what: "planning a full week of nourishing, culturally meaningful meals within set budget and kitchen-equipment limits",
        notYet:
          "Exceeds the stated budget cap, requires appliances not available, or relies on skipping meals to save money.",
        partly:
          "Fits the spending limit using basic staples yet omits cultural preferences, appliance compatibility, or full-week meal coverage.",
        yes: "Builds a complete, nourishing, culturally grounded weekly meal plan verified within both the exact dollar cap and real kitchen setup.",
      },
    },
  },

  "aivo.physical-education.11.plan-outdoor-safety": {
    materials:
      "outdoor go/no-go trip-plan card, local weather and heat-index chart, trail elevation map, and emergency gear checklist",
    stimulus:
      "Outdoor Go / No-Go Safety Brief — Cedar Ridge Accessible Loop (6.4 km / 4.0 mi, Paved & Packed Gravel)\n• Forecast & Conditions: 74°F morning start; scattered afternoon thunderstorms forecast by 1:30 PM; sunset 6:15 PM; cell service intermittent beyond km 2.0.\n• Filed Trip Plan (Emergency Contact: Aunt Maria): Trailhead Lot B | Start 9:30 AM | Planned finish 12:00 PM | Overdue check-in escalation trigger: 12:45 PM.\n• Pre-Set No-Go / Turnaround Triggers:\n  1. Thunder heard or lightning within 10 miles -> seek sturdy building/hard-top vehicle immediately; wait 30 min after last thunder (never shelter under isolated trees).\n  2. Heat index >= 95°F or sudden dense fog/visibility drop.\n  3. Any buddy reaches half water remaining before the 3.2 km midpoint.\n  4. Clock reaches 11:00 AM regardless of distance remaining.\n• Essential Kit: 1.5 L water per person, whistle (3 blasts = distress), charged phone + offline map + backup battery, light rain shell, basic first-aid kit, and tire patch/pump kit if wheeling or cycling.",
    teach:
      "Safe self-directed outdoor outings—whether hiking, handcycling, rolling an accessible park loop, or paddling—start before you ever leave the trailhead. Filing a written trip plan with a trusted adult that states your exact route, start time, expected return, and firm overdue escalation time creates a safety net if cell signal disappears. Equally vital is setting objective go/no-go and turnaround triggers ahead of time—such as a fixed 11:00 AM clock cutoff, a half-water rule, or an immediate lightning retreat—so weather shifts or group excitement never push you into an avoidable emergency.",
    guided: {
      prompt:
        "At 10:50 AM on the Cedar Ridge Loop (2.6 km out, before the midpoint), dark anvil clouds stack overhead and distant thunder rumbles. Following the safety brief, what should the pair do?",
      choices: [
        "Continue another 600 m to the ridge overlook to snap quick photos before starting back",
        "Stand tightly beneath the tallest lone pine tree beside the trail until the rain passes",
        "Turn around immediately toward the trailhead shelter or hard-top vehicle and pause at least 30 minutes after the last thunder",
      ],
      correct: 2,
      hint: "Review Turnaround Trigger #1 in the Cedar Ridge safety brief for lightning and shelter protocol.",
    },
    practice: {
      prompt:
        "Because cell coverage drops after km 2.0 on Cedar Ridge, which combination of steps actually protects the two friends if a flat tire or twisted ankle delays their return?",
      choices: [
        "Posting one brief morning trailhead photo online and leaving the phone switched off inside the locked car",
        "Filing exact route and a 12:45 PM overdue trigger with Aunt Maria while packing an offline map, whistle, and patch kit",
        "Assuming busy park traffic means another hiker carrying spare tools and water will always pass within minutes",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Pair each item in the outdoor go/no-go plan with the specific risk it mitigates.",
      pairs: [
        ["Hard 11:00 AM turnaround cutoff regardless of distance", "Prevents getting caught by afternoon storms or fading daylight"],
        ["Turning back if water reaches half before the midpoint", "Protects hydration reserves across the entire return leg"],
        ["Carrying a whistle (three short blasts) and offline map", "Supports navigation and signaling where cell service drops"],
        ["Leaving trailhead, route, and 12:45 PM overdue time with an adult", "Ensures rescuers know exactly where to check if delayed"],
      ],
    },
    check: {
      prompt:
        "Why is agreeing on explicit turnaround triggers *before* starting an outdoor outing more reliable than deciding on the spot?",
      choices: [
        "Pre-set triggers remove group pressure and fatigue bias when deciding whether to turn back safely",
        "Pre-set triggers guarantee that local mountain or lake weather will remain sunny all afternoon",
        "Pre-set triggers eliminate any need to pack water, layers, or a buddy check-in contact",
      ],
      correct: 0,
    },
    reteach:
      "Build every self-directed outdoor plan around four anchors: Route, Weather, Buddy, and Communication. Know your exact path and surface access, inspect forecast hazards like storms, heat index, or early dusk, stay paired with a buddy who shares your turnaround rules, and leave a clear check-in deadline with a trusted adult before stepping onto the trail or dock. Turning back early when a pre-set trigger hits is smart outdoor leadership, never weakness.",
    transfer: {
      setting: "Adaptive lakeside kayaking & shoreline outing",
      prompt:
        "Arriving at a park boat launch for an afternoon adaptive kayak paddle, the buddies read 18 mph offshore wind gusts pushing whitecaps across 54°F water. Applying pre-set go/no-go discipline, which call is safest?",
      choices: [
        "Launch straight into the open center channel anyway because personal flotation devices are buckled",
        "Leave life jackets onshore to stay lighter and paddle solo along the rocky windward bluff",
        "Call a no-go for open water due to cold-water wind gusts and either switch to a calm sheltered cove or reschedule",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Two friends plan an autumn trail handcycle and bike ride starting at 3:45 PM when sunset hits at 5:30 PM, temperatures drop to 38°F after dusk, and neither has shared their route with an adult. Which pre-departure revision turns this into a complete safety plan?",
      choices: [
        "Keep the 3:45 PM launch in short sleeves and agree to pedal harder on the return leg so dusk stays behind them",
        "Set a 4:35 PM turnaround, pack lights, warm layers, water, and a patch kit, and text route plus 5:20 PM check-in to an adult",
        "Split onto separate park trails without headlights so each rider can decide independently when chilly dusk feels unsafe",
      ],
      correct: 1,
      rubric: {
        what: "building a complete outdoor safety plan covering route, weather, gear, buddy rules, and communication triggers",
        notYet:
          "Launches without checking weather/daylight limits, skips filing a trip plan, or ignores pre-set turnaround triggers.",
        partly:
          "Packs basic water or layers accurately yet omits an explicit turnaround trigger or an overdue adult check-in plan.",
        yes: "Integrates route access, weather/daylight triggers, buddy gear, and a concrete filed check-in plan to make sound go/no-go calls.",
      },
    },
  },

  "aivo.physical-education.11.plan-training-blocks": {
    materials:
      "12-week mesocycle calendar board, heart-rate zone and RPE reference strip, FITT adjustment cards, and accessible activity swap tiles",
    stimulus:
      "12-Week Semester Periodization Model — Accessible Endurance & Strength\n• Reference Intensity Guide (Age 17 -> est. HRmax = 220 − 17 = 203 bpm):\n  - Zone 2 Aerobic Base (60–70% HRmax): 122–142 bpm | Conversational RPE 4–5/10\n  - Build / Tempo Zone (75–85% HRmax): 152–173 bpm | Challenging RPE 7/10\n• Block 1 — Foundation (Weeks 1–4): 3 days/wk Zone 2 (30–35 min brisk walk, arm ergometer, swim, or wheeling) + 2 days/wk full-body strength (2×12, RPE 6/10). Week 4 Deload: reduce total volume by 30% while keeping crisp form.\n• Block 2 — Build (Weeks 5–8): 2 Zone 2 days + 1 tempo/interval day (152–173 bpm) + 2 days/wk progressive strength (3×8–10, RPE 7/10). Week 8 Deload: reduce volume 30–35%.\n• Block 3 — Consolidation & Taper (Weeks 9–12): Weeks 9–10 event-specific skills & moderate-high effort (RPE 7–8/10); Weeks 11–12 taper volume by 40% while keeping short sharp movement sessions so fatigue clears.",
    teach:
      "Lasting fitness gains come from cycling work and recovery across training blocks—called periodization—rather than repeating the exact same maximum-effort workout every day for three months. Each block has a distinct physiological purpose: a Foundation block builds aerobic base and joint durability, a Build block introduces structured higher-intensity work gradually, and scheduled deload weeks cut volume by roughly 30% so muscles, tendons, and your nervous system repair and adapt stronger. Whether you train via swimming, walking, handcycling, wheelchair ergometer, or strength bands, anchoring intensity with heart-rate zones or RPE keeps progression both individualized and adaptable.",
    guided: {
      prompt:
        "In the 12-Week Semester Periodization Model, why are Week 4 and Week 8 scheduled as 30% volume deload weeks even when the athlete feels excited to push harder?",
      choices: [
        "Planned lighter volume clears accumulated fatigue so tissues repair and adapt stronger before the next intensity step",
        "Skipping movement for a full week erases aerobic conditioning so the athlete starts fresh from zero",
        "Deload weeks are only meant for injured athletes and have no role in healthy seasonal planning",
      ],
      correct: 0,
      hint: "Think about what happens to tissues and fatigue between the Foundation block and the higher-intensity Build block.",
    },
    practice: {
      prompt:
        "A 17-year-old student (estimated HRmax 203 bpm) is completing a Block 1 Foundation session on an arm ergometer or walking track targeting Zone 2 (60–70% HRmax). Which heart-rate range or effort cue matches Zone 2?",
      choices: [
        "175–195 bpm where speaking even a single word feels impossible",
        "122–142 bpm or a steady conversational pace around RPE 4–5/10",
        "85–100 bpm equivalent to sitting still reading notes on a bench",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each phase of the 12-week periodized schedule to its primary training purpose.",
      pairs: [
        ["Foundation Block (Weeks 1–3)", "Build aerobic base and joint durability at moderate effort"],
        ["Scheduled Deload (Weeks 4 & 8)", "Trim volume ~30% to clear fatigue and consolidate gains"],
        ["Build Block (Weeks 5–7)", "Add structured tempo intervals and progressive resistance"],
        ["Taper Phase (Weeks 11–12)", "Drop total volume ~40% while keeping crisp short sessions"],
      ],
    },
    check: {
      prompt:
        "During Week 6 (Build Block), midterm exams leave a student sleeping six hours across three straight nights with elevated fatigue. How should a well-designed training block respond?",
      choices: [
        "Add an extra high-intensity interval session to burn off academic stress before Friday",
        "Abandon physical movement completely for the rest of the semester because Week 6 slipped",
        "Swap Week 6's hard tempo session to light Zone 2 or mobility and shift the heavier build load after sleep stabilizes",
      ],
      correct: 2,
    },
    reteach:
      "Picture a semester training plan as gentle stairs with landings rather than a vertical cliff. Climb steadily for two to three weeks, step onto a lighter deload landing to absorb the work, and then build slightly higher in the next block. Using both objective numbers (like 60–70% HRmax = 122–142 bpm for a 17-year-old) and subjective check-ins (RPE and sleep) ensures your calendar adapts smoothly to real life instead of breaking under exam weeks.",
    transfer: {
      setting: "Spring community 5K walk-or-roll showcase",
      prompt:
        "An adaptive handcycle and walking club has eight weeks to prepare for a non-timed spring community 5K loop. Which macro-structure reflects sound periodization?",
      choices: [
        "Skip regular aerobic outings during Weeks 1–6 and perform two exhaustive 10K sessions during Week 7 instead",
        "Build base volume in Weeks 1–3, take a lighter Week 4 recovery block, add brief intervals in Weeks 5–6, and taper Week 8",
        "Repeat identical maximum-effort interval workouts five days every week across all eight weeks with zero recovery block",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Review three 12-week high-school conditioning plans submitted for semester credit. Which blueprint applies periodization and recovery principles cleanly?",
      choices: [
        "Plan A: Foundation Zone 2 & base strength (Wks 1–3) -> 30% Deload (Wk 4) -> Build with 1 tempo day (Wks 5–7) -> Deload (Wk 8) -> Consolidation & 40% Taper (Wks 9–12) with RPE flexibility",
        "Plan B: Six maximum-effort workouts every week from Week 1 through Week 12 with zero planned deloads or RPE adjustments",
        "Plan C: Random unlisted activities whenever mood strikes with no volume tracking, no zone progression, and no taper before the final showcase",
      ],
      correct: 0,
      rubric: {
        what: "structuring multi-week training blocks that balance progressive overload, target intensity zones, and scheduled recovery",
        notYet:
          "Assigns constant maximum intensity with no recovery weeks or omits structured progression across blocks.",
        partly:
          "Varies workout types across the semester yet misses scheduled deloads, accurate intensity zones, or real-life flexibility.",
        yes: "Organizes distinct foundation, build, deload, and taper blocks with accurate intensity targets and realistic stress-based adjustments.",
      },
    },
  },

  "aivo.physical-education.11.prepare-simple-meal": {
    materials:
      "USDA safe-temperature card, Clean-Separate-Cook-Chill kitchen checklist, digital thermometer demo card, and accessible prep-station layout",
    stimulus:
      "Safe Kitchen Prep & Food-Handling Reference (USDA / FDA Core Steps)\n• Clean: Wash hands with soap and warm water for 20 seconds before prep and after handling raw meat, poultry, or eggs; rinse fresh produce under running water.\n• Separate: Use distinct cutting boards and utensils (or wash with hot soapy water between tasks) for raw animal proteins vs. ready-to-eat produce to prevent cross-contamination.\n• Cook (Use a Digital Food Thermometer — Color Alone Is Unreliable):\n  - Poultry (chicken, turkey) & Reheated Leftovers: 165°F (74°C)\n  - Ground beef or pork: 160°F (71°C)\n  - Whole cuts & finfish: 145°F (63°C)\n• Chill (Danger Zone 40°F–140°F / 4°C–60°C): Refrigerate perishable meals within 2 hours (within 1 hour if room/outdoor temperature >= 90°F).\n• Accessible Setup: Stable seated counter or lap tray, damp towel anchored under the cutting board, pre-measured ingredients (mise en place), and skillet handles turned inward away from stove edges.",
    teach:
      "Preparing a simple balanced meal safely combines four evidence-based food-safety habits—Clean, Separate, Cook, and Chill—with smart physical kitchen setup. Cross-contamination happens easily when one unwashed knife or board moves from raw chicken to fresh salad peppers, and judging doneness by brown color alone misses dangerous internal cold spots that a food thermometer catches instantly. Setting up your workspace intentionally—placing a damp cloth beneath the cutting board so it cannot slide, working at a comfortable seated or standing counter height, turning pan handles inward, and chilling leftovers within two hours—makes everyday cooking safe and repeatable.",
    guided: {
      prompt:
        "While preparing a chicken-and-bell-pepper stir-fry, Jordan finishes dicing raw chicken breasts on a wooden cutting board and reaches for fresh bell peppers next. Applying the Safe Kitchen Prep Reference, what should happen before slicing the peppers?",
      choices: [
        "Wipe the wooden board quickly with a dry paper towel and dice the fresh peppers on the cleaner corner",
        "Rinse the bell peppers in warm skillet oil right after slicing them with the exact same unwashed knife",
        "Wash hands with soap 20 seconds and use a separate clean produce board and clean knife before slicing",
      ],
      correct: 2,
      hint: "Check the Clean and Separate guidelines for moving between raw poultry and fresh produce.",
    },
    practice: {
      prompt:
        "How should a student verify that ground-turkey taco filling cooked in a skillet is genuinely safe to eat?",
      choices: [
        "Insert a clean digital food thermometer into the thickest portion to confirm it reaches 165°F (74°C)",
        "Check whether the outside edges look lightly browned and smell savory from across the stove",
        "Stir the skillet for two extra minutes after removing it from the burner without measuring temperature",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each meal-prep habit to the safety principle it puts into practice.",
      pairs: [
        ["Anchoring a cutting board over a damp towel and turning pan handles inward", "Ergonomic setup and burn prevention"],
        ["Scrubbing hands 20 seconds with soap and rinsing produce under running water", "Clean"],
        ["Storing raw eggs apart from ready-to-eat greens using separate tools", "Separate"],
        ["Packing extra cooked tofu-and-rice bowls into the fridge within two hours", "Chill"],
      ],
    },
    check: {
      prompt:
        "Cooked chicken-and-rice bowls were left sitting on a 72°F kitchen counter from 5:30 PM until 9:00 PM (3.5 hours). Based on the Danger Zone rule, what is the safe decision?",
      choices: [
        "Microwave the bowls for one minute and eat them because the counter was indoors below 90°F",
        "Discard the unchilled perishable portions because 3.5 hours exceeds the 2-hour safe refrigeration limit",
        "Place the bowls into the freezer overnight because freezing permanently destroys every bacterial toxin",
      ],
      correct: 1,
    },
    reteach:
      "Run a quick mental loop every time you make a meal or snack: Clean hands and produce first, Separate raw proteins from ready-to-eat items, Cook to the exact safe thermometer reading (165°F for poultry and leftovers, 160°F for ground beef/pork, 145°F for whole cuts/fish), and Chill perishables within two hours. Pair those four rules with practical station safety—non-slip cutting board, inward pot handles, and pre-gathered ingredients—for calm, injury-free cooking.",
    transfer: {
      setting: "Post-practice snack station at home",
      prompt:
        "Preparing a balanced hummus, cucumber, spinach, and hard-boiled-egg wrap from a seated counter height after practice, which workflow sets up both safety and easy cleanup?",
      choices: [
        "Wash hands and produce, anchor the board on a damp cloth, chill unused hummus and eggs right away, and wash surfaces",
        "Balance a loose cutting board directly on your lap without a cloth and leave the open egg carton on the warm counter",
        "Skip washing hands and rinsing cucumber or spinach because supermarket produce arrives sealed inside plastic bags",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Three students document their workflow for reheating pre-cooked rotisserie chicken and black beans into warm quesadillas with fresh salsa. Which sequence satisfies every kitchen-safety standard?",
      choices: [
        "Use one unwashed knife for everything, warm the chicken lightly to 110°F, leave skillet handles pointing over the walkway, and pack leftovers at midnight",
        "Skip handwashing since the chicken is already cooked, serve cold chicken straight from a 4-hour counter tray, and rinse the pan in cold water",
        "Wash hands and rinse salsa produce, turn skillet handle inward, reheat chicken filling to 165°F verified by thermometer, chill extra beans within two hours, and sanitize prep surfaces",
      ],
      correct: 2,
      rubric: {
        what: "organizing and executing safe, accessible preparation and cleanup for a simple balanced meal or snack",
        notYet:
          "Mixes raw and ready-to-eat surfaces, guesses cooking temperatures visually, or leaves perishables unchilled past two hours.",
        partly:
          "Follows basic handwashing and tidy setup yet omits thermometer verification, safe pan placement, or timely chilling.",
        yes: "Applies Clean, Separate, Cook, and Chill accurately alongside stable ergonomic setup and thorough cleanup.",
      },
    },
  },

  "aivo.physical-education.11.prioritize-training-focus": {
    materials:
      "15-attempt performance data log, error-direction tally sheet, single-priority drill planner, and video-review checklist",
    stimulus:
      "15-Attempt Performance Breakdown — Maya's Target-Release Log (3 Sets × 5 Attempts; Archery / Seated Free-Throw / Boccia)\n• Sub-Skill 1 — Setup Alignment (shoulders/base squared to target): 14 / 15 consistent (93.3%)\n• Sub-Skill 2 — Release Follow-Through (smooth extension): 13 / 15 consistent (86.7%)\n• Sub-Skill 3 — Pre-Release Breath & Pause Rhythm: 6 / 15 consistent (40.0%) — on all 9 missed attempts, Maya rushed release without exhaling; 7 of 9 misses sailed high-right.\n• Sub-Skill 4 — Post-Release Visual Tracking: 12 / 15 consistent (80.0%)\n• Decision Rule: Target the single recurring bottleneck showing the lowest consistency and clearest link to missed outcomes before altering already-strong sub-skills.",
    teach:
      "Effective athletes and coaches never guess what to practice next based on one lucky hit or one frustrating miss—they examine patterns across multiple attempts. In Maya's 15-attempt table, setup alignment (93.3%) and follow-through (86.7%) are already solid, whereas pre-release breath and pause rhythm sits at 40.0% and directly explains seven of nine high-right misses. Focusing the next practice block on that single highest-leverage bottleneck—while leaving strong habits intact—produces measurable improvement far faster than overhauling four mechanics at once.",
    guided: {
      prompt:
        "Reviewing Maya's 15-Attempt Performance Breakdown, which training focus deserves the very next dedicated practice block?",
      choices: [
        "Rebuilding setup alignment from scratch even though it already holds 93.3% consistency",
        "Drilling pre-release breath and pause rhythm, which sits at 40.0% consistency and links directly to all nine misses",
        "Changing stance, grip, breath, and eye tracking simultaneously on every single repetition",
      ],
      correct: 1,
      hint: "Find the sub-skill with the lowest consistency percentage and strongest connection to the missed shots.",
    },
    practice: {
      prompt:
        "Why does trying to fix four separate technical cues during the exact same drill block usually slow down improvement?",
      choices: [
        "Because high-school athletes can only improve physical skills through unplanned scrimmages",
        "Because changing already-accurate mechanics always doubles aerobic endurance output",
        "Because dividing focus across four cues overloads attention and hides which adjustment actually drove the result",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each multi-attempt performance data pattern to the smartest next practice priority.",
      pairs: [
        ["90% accurate stationary passes, but 30% accurate under defender pressure", "Practice decision passes against a live closing defender"],
        ["Clean stroke mechanics early, but form collapses after minute 12", "Prioritize pacing discipline and aerobic endurance base"],
        ["85% solid forehand returns, but 75% of errors occur on deep backhands", "Dedicate next block to early backhand preparation and depth"],
        ["Consistent aim on calm attempts, yet hurried shots sail high-right", "Build a repeatable two-second breath and pause cue before release"],
      ],
    },
    check: {
      prompt:
        "Across 20 recorded serve returns, 15 errors occur on deep backhand balls while forehand returns succeed 90% of the time. What is the strongest data-driven plan for Tuesday's practice?",
      choices: [
        "Spend the main technical block on early backhand footwork or wheelchair positioning, then re-tally 10 deep backhand returns",
        "Spend the whole session hitting extra forehands because high success rates feel encouraging",
        "Discard the 20-attempt chart and rely solely on how the final warm-up swing felt",
      ],
      correct: 0,
    },
    reteach:
      "Turn raw video clips or practice tallies into a clean three-step filter: count consistency across at least 10–15 trials, spot which single breakdown links most clearly to missed outcomes, and design one focused drill with a re-test target. Leaving your 85–95% strengths steady while repairing your 40% bottleneck delivers the biggest payoff per minute of practice.",
    transfer: {
      setting: "Wheelchair tennis or badminton video review",
      prompt:
        "Watching three recorded games, Sam sees clean groundstrokes when balanced (85% in play) but loses most rallies after wide shots because center recovery starts late (35% on time). What belongs at the top of Sam's next training card?",
      choices: [
        "Switching to a brand-new racket grip style to add extra spin on centered forehands",
        "Adding thirty minutes of static bench stretching without tracking court positioning",
        "Drilling an immediate recovery push toward center after every wide strike and tracking on-time recovery percentage",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A swimmer's 12-lap footage log shows wall streamline at 92%, kick balance at 83%, and bilateral breathing timing at 42% (lifting the head high and dropping the hips on seven laps). Which training priority and follow-up check best reflects data-driven practice?",
      choices: [
        "Rebuild wall push-offs first since streamline sits below 100% and leave bilateral breathing habits untouched",
        "Drill low-head side breathing to prevent hip drop, then re-log 12 laps targeting at least 75% clean breaths",
        "Set aside footage logs altogether and swim steady untimed laps until overall breathing comfort improves naturally",
      ],
      correct: 1,
      rubric: {
        what: "analyzing multi-attempt performance data or footage to select one high-leverage training focus and re-test target",
        notYet:
          "Chooses a drill by impulse or focuses on an already-mastered sub-skill while overlooking the primary error pattern.",
        partly:
          "Identifies the weakest sub-skill from the log accurately yet tries to overhaul too many cues at once or skips a re-test check.",
        yes: "Pinpoints the single highest-leverage error pattern from multi-attempt data, selects a targeted drill, and sets a clear re-check measure.",
      },
    },
  },

  "aivo.physical-education.11.protect-recovery-time": {
    materials:
      "24-hour weekday time-audit grid, teen sleep-science reference card, commitment triage matrix, and weekly recovery planner",
    stimulus:
      "Junior-Year Weekday Time Audit — Jordan's Current 24-Hour Schedule\n• Morning prep (6:45 AM – 7:30 AM): 0.75 hr\n• School + transit (7:30 AM – 3:30 PM): 8.00 hrs | Buffer (3:30 – 3:45 PM): 0.25 hr\n• Practice + shower/transit (3:45 PM – 6:00 PM): 2.25 hrs | Buffer (6:00 – 6:15 PM): 0.25 hr\n• Part-time shift (Tue/Thu/Fri) or homework & family dinner (6:15 PM – 9:30 PM): 3.25 hrs\n• Unstructured phone scrolling mixed with distracted late homework (9:30 PM – 12:15 AM): 2.75 hrs\n• Actual Sleep Window (12:15 AM – 6:45 AM): 6.50 hrs (total = 24.00 hrs; 1.5–3.5 hrs below the 8–10 hr teen sleep recommendation)\n• Target Recovery Benchmarks: Protected 10:15 PM – 6:45 AM sleep window (8.50 hrs), one 30-min low-stimulation decompression block daily, and one full non-training rest day weekly.",
    teach:
      "High-school juniors often treat sleep and downtime as whatever scraps remain after school, work, sports, and family obligations—yet recovery is a biological prerequisite for memory consolidation, tissue repair, and emotional steadiness. Auditing a real 24-hour calendar reveals which commitments are fixed (classes, transit, scheduled job shifts) and where negotiable blocks or low-value time leaks (like 2.75 hours of distracted late-night scrolling mixed with homework) quietly steal two hours of sleep. Blocking an 8.5-hour sleep window and one genuine rest day onto the calendar *first* lets you fit realistic commitments around human recovery limits.",
    guided: {
      prompt:
        "Inspect Jordan's 24-hour audit. Which schedule shift moves Jordan from 6.5 hours to 8.5 hours of sleep without quitting school, practice, or scheduled job shifts?",
      choices: [
        "Consolidate focused homework earlier, cap evening phone scrolling by 9:45 PM, and protect a 10:15 PM lights-out for 8.5 hours of sleep",
        "Skip morning breakfast and transit prep completely so Jordan can wake up fifteen minutes later",
        "Stay awake until 1:00 AM Monday through Thursday and rely on extra energy drinks before first period",
      ],
      correct: 0,
      hint: "Look at the 2.75-hour block from 9:30 PM to 12:15 AM and compare current sleep (6.5 hrs) with the 10:15 PM target (8.5 hrs).",
    },
    practice: {
      prompt:
        "Why does sleeping 6 hours Monday through Friday and attempting to 'catch up' with 12 hours on Sunday still undermine high-school athletic and academic performance?",
      choices: [
        "Because active high-school athletes physiologically need fewer than six hours of sleep once conditioning begins",
        "Because bright Sunday morning daylight permanently halts muscle-protein recovery throughout the following school week",
        "Because sharp bed-time swings cause circadian social jetlag while weekday sleep debt impairs focus and recovery",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each item from a busy high-school week into its proper calendar-audit category.",
      pairs: [
        ["Scheduled school hours and bus transit", "Fixed non-negotiable commitment"],
        ["Optional third extracurricular committee", "Negotiable or declineable commitment"],
        ["10:15 PM – 6:45 AM lights-out sleep window and Sunday rest day", "Protected recovery block"],
        ["Two hours of aimless midnight video scrolling between math problems", "Low-value time leak"],
      ],
    },
    check: {
      prompt:
        "During midterm month, two student clubs ask Jordan to take on four extra weekday evening hours. Which boundary decision protects sustainable recovery?",
      choices: [
        "Say yes immediately to both clubs and trim nightly sleep to five hours until exams finish",
        "Decline politely or defer joining until after midterms so sleep and existing responsibilities stay protected",
        "Accept both roles without telling anyone and simply stop showing up to meetings when exhausted",
      ],
      correct: 1,
    },
    reteach:
      "You cannot invent a 25th hour in the day—so protecting recovery always means trading something explicit on paper. First place fixed obligations and your 8-to-10-hour sleep anchor onto a weekly grid, then separate truly meaningful activities from low-value evening time leaks. Saying 'no' or 'not this month' to one optional demand keeps your energy, mood, and physical training healthy across the whole semester.",
    transfer: {
      setting: "Dual-enrollment semester with evening work",
      prompt:
        "A student's Thursday retail shift runs until 10:45 PM, leaving only 5.5 hours of sleep before Friday's 6:30 AM conditioning workout. Which calendar adjustment restores safe recovery?",
      choices: [
        "Keep both back-to-back slots permanently and use double caffeine every Friday morning",
        "Request an earlier Thursday shift end time or relocate Friday conditioning to an afternoon or weekend slot",
        "Drop Friday's academic classes instead of adjusting the optional morning workout time",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Compare three revised weekly calendars for a junior balancing AP classes, evening family caregiving, and adaptive rowing. Which plan demonstrates realistic recovery protection?",
      choices: [
        "Plan 1: Fills every waking slot from 5:30 AM to 12:30 AM with classes, practice, and clubs leaving zero rest days",
        "Plan 2: Deletes family caregiving and weekly AP assignments from the schedule so eight daily hours stay completely free",
        "Plan 3: Protects an 8.5-hour sleep window, drops one optional club, adds a 30-minute wind-down, and reserves Sunday for rest",
      ],
      correct: 2,
      rubric: {
        what: "auditing real weekly obligations and adjusting flexible commitments to protect teen sleep and recovery time",
        notYet:
          "Leaves chronic sleep under seven hours or removes fixed real-life obligations rather than rebalancing flexible blocks.",
        partly:
          "Identifies one time leak accurately yet stops short of protecting a full sleep window or weekly rest day on the calendar.",
        yes: "Audits fixed vs. negotiable commitments realistically and secures 8–10 hours of sleep, daily decompression, and weekly recovery.",
      },
    },
  },

  "aivo.physical-education.11.sustain-leadership-role": {
    materials:
      "multi-session leadership continuity log, pre-session equipment checklist, delegation roster card, and peer-feedback debrief form",
    stimulus:
      "Four-Session Leadership Continuity Log — Sam (Intramural Court & Equipment Coordinator)\n• Session 1: Arrived early to set up two courts and a clear seated-access lane; forgot spare cones and tried to officiate both courts solo -> classmates waited 8 minutes between rotations.\n• Feedback After Session 1: 'Strong court setup! Please delegate Court 2 scoring to a teammate and use a written gear list so rotations stay brisk.'\n• Session 2: Used written checklist and recruited Priya to track Court 2 scoring -> transition wait dropped from 8 min to 2 min. However, Sam announced a rule update softly from Court 1's corner, so Court 2 players missed the change.\n• Session 3 Plan: Post a high-contrast whiteboard rule card visible from both courts and check in briefly with both captains before starting.",
    teach:
      "Stepping up for a single class period is easy; sustaining a leadership role—whether captain, equipment coordinator, official, or accessibility helper—across several weeks demands repeatable systems. Reliable leaders build checklists so logistics do not depend on memory, delegate shared jobs instead of creating solo bottlenecks, and treat peer feedback as operational data rather than personal criticism. Pairing spoken announcements with clear visual boards ensures every participant across a loud gym stays informed session after session.",
    guided: {
      prompt:
        "Looking at Sam's continuity log between Session 1 and Session 2, which leadership habit directly cut rotation delays from 8 minutes down to 2 minutes?",
      choices: [
        "Telling teammates to run fewer rotations so equipment errors would go unnoticed",
        "Acting on Session 1 feedback by using a written gear checklist and delegating Court 2 scoring to a partner",
        "Taking over all coaching, refereeing, and scorekeeping duties personally without breaks",
      ],
      correct: 1,
      hint: "Compare what changed in Sam's operational workflow between Session 1 and Session 2.",
    },
    practice: {
      prompt:
        "After Session 2 revealed that players on Court 2 missed a softly spoken rule update, which Session 3 adjustment addresses the problem inclusively?",
      choices: [
        "Gather everyone centrally for a brief clear announcement backed by a high-contrast whiteboard rule card visible from both courts",
        "Whisper the update only to Court 1 captains and assume news will travel across the gym automatically",
        "Stop announcing rule updates altogether so players figure out scoring adjustments through trial and error",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each multi-session leadership challenge to the sustainable habit that resolves it.",
      pairs: [
        ["Trying to officiate and track scores on two courts solo", "Delegate defined sub-roles to reliable teammates"],
        ["Forgetting spare cones and bibs from week to week", "Follow a reusable pre-session gear checklist"],
        ["Players across a noisy gym miss spoken rule tweaks", "Pair central brief cues with a high-contrast visual board"],
        ["Teammates point out a recurring rotation bottleneck", "Thank them specifically and pilot one fix next session"],
      ],
    },
    check: {
      prompt:
        "Sam has a scheduled dental appointment during Session 4 and must miss class. What demonstrates genuine sustained leadership for that week?",
      choices: [
        "Say nothing beforehand so teammates appreciate how much work Sam usually handles",
        "Cancel the entire intramural afternoon because the primary coordinator is absent",
        "Share the written checklist and court-map handoff with the co-lead a day ahead and confirm coverage",
      ],
      correct: 2,
    },
    reteach:
      "Sustained leadership is measured by how smoothly a session runs across Week 1, Week 2, Week 3, and even a day you are away. Keep three habits active: write down your recurring logistics checklist, share clear roles with partners instead of hoarding tasks, and apply one concrete tweak after each session's feedback so every player experiences fairer, clearer sessions.",
    transfer: {
      setting: "Saturday youth community recreation clinic",
      prompt:
        "Serving as volunteer station lead across four Saturday mornings, you arrive for Week 2 and discover attendance has doubled from 12 to 24 youth. How do you adapt responsibly for Week 2 and Week 3?",
      choices: [
        "Split into two mirror mini-stations with a briefed co-lead, update the equipment list for Week 3, and post clear visual rotation cues",
        "Keep one single line of 24 kids waiting fifteen minutes per turn because that matched the Week 1 diagram",
        "Send half the newly registered youth home early without consulting the program director",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Midway through a three-week PE tournament, teammates tell their student captain that bench rotations feel uneven across games. Which multi-session response reflects strong, accountable leadership?",
      choices: [
        "Argue defensively that playing time felt equal enough and keep identical bench habits across Weeks 2 and 3",
        "Welcome the feedback, share a visible rotation sheet with a co-lead, check fairness after Week 2, and sustain it in Week 3",
        "Quit the captain role abruptly before the next tip-off without handing off team rosters or notifying the teacher",
      ],
      correct: 1,
      rubric: {
        what: "maintaining an organized leadership role across multiple sessions while delegating tasks and integrating feedback",
        notYet:
          "Drops responsibilities after one session, dismisses peer feedback, or creates bottlenecks by refusing to share tasks.",
        partly:
          "Shows up reliably across sessions yet relies on memory instead of checklists or adjusts inconsistently after feedback.",
        yes: "Uses repeatable checklists, delegates roles clearly, communicates inclusively, and applies feedback visibly across consecutive sessions.",
      },
    },
  },

  "aivo.physical-education.11.test-media-change": {
    materials:
      "wellbeing-research summary card, 7-day baseline-and-trial log sheet, single-variable habit planner, and post-week comparison chart",
    stimulus:
      "One-Week Media Habit Experiment — Evidence Summary & Baseline Log\n• Credible Wellbeing Findings (AAP / Sleep Medicine Consensus):\n  1. Bright screen exposure and emotionally stimulating feeds in the 60 minutes before sleep delay melatonin onset and lengthen time to fall asleep.\n  2. Passive appearance/lifestyle comparison scrolling correlates with higher stress, whereas intentional communication or creative learning shows neutral-to-positive effects.\n  3. Constant non-urgent notification banners fragment sustained focus and extend evening homework.\n• Alex's Baseline Week (7-Day Averages):\n  - Screen time in final hour before bed: 52 min | Avg time to fall asleep (sleep latency): 45 min\n  - Morning energy rating (1–5 scale): 2.4 | Skipped afternoon movement twice after getting stuck scrolling.\n• 7-Day Single-Variable Trial: Dock phone across the room 45 min before lights-out using a standalone alarm clock; log sleep latency and morning energy daily to compare against Baseline.",
    teach:
      "Evaluating your own phone and media habits works far better as a respectful personal experiment than as guilt-driven perfectionism. Sleep and wellbeing research highlights two actionable levers: *when* you use screens (especially the hour before sleep) and *how* you engage (passive endless comparison scrolling vs. purposeful texting, learning, or connection). Recording one honest baseline week, testing a single concrete change for seven days, and comparing real metrics like time to fall asleep and morning alertness tells you which adjustments genuinely improve your week—without judging your feelings as right or wrong.",
    guided: {
      prompt:
        "Using the Evidence Summary and Alex's Baseline Week (52 min pre-bed phone use, 45 min sleep latency), which seven-day habit test is both evidence-backed and cleanly measurable?",
      choices: [
        "Promise vaguely to 'be better with technology' without changing bedtime routines or logging any numbers",
        "Delete every messaging app, stop attending online classes, and change diet and workout times all on Monday",
        "Charge the phone across the room 45 minutes before lights-out with a standalone alarm and log daily sleep latency and morning energy",
      ],
      correct: 2,
      hint: "Look for a single concrete habit tied directly to Alex's biggest baseline pattern and paired with measurable daily metrics.",
    },
    practice: {
      prompt:
        "Why does testing ONE specific media habit change for seven days yield clearer insight than banning every screen, app, and video game overnight?",
      choices: [
        "Because changing five habits at once always doubles battery capacity across school devices",
        "Because isolating one realistic change shows what actually improved your sleep or focus and is sustainable to keep",
        "Because wellbeing researchers prohibit high-school students from reducing more than five minutes per month",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each everyday media pattern to the wellbeing mechanism described in the research summary.",
      pairs: [
        ["Watching auto-playing clips in bed at 11:15 PM", "Delays melatonin onset and lengthens time to fall asleep"],
        ["Pop-up chat banners firing every two minutes during homework", "Fragments focus and stretches evening study time"],
        ["Passively scrolling idealized appearance reels when stressed", "Raises social-comparison strain without real connection"],
        ["Messaging two teammates to confirm Saturday's park roll", "Purposeful coordination that supports healthy activity"],
      ],
    },
    check: {
      prompt:
        "After the seven-day trial, Alex's average time to fall asleep drops from 45 min to 20 min and morning energy rises from 2.4 to 3.8, though Tuesday slipped during an exam crunch. How should Alex evaluate the experiment?",
      choices: [
        "Recognize clear weekly gains, note the Tuesday stress trigger, and keep the docking habit with a backup wind-down cue for exam nights",
        "Declare the experiment ruined because one single night out of seven deviated from the target",
        "Ignore the improved sleep numbers completely and return to 52 minutes of midnight bed scrolling",
      ],
      correct: 0,
    },
    reteach:
      "Run a media-habit test like a clean lab study on yourself: pick one credible research finding (such as pre-bed screen arousal or notification fragmentation), measure seven normal baseline days, change one realistic behavior for seven days, and compare the averages honestly. Notice that one bumpy Tuesday never erases six improved nights—it simply reveals which stress moments need a smoother backup cue.",
    transfer: {
      setting: "After-school study and movement transition",
      prompt:
        "Maya notices that collapsing onto the couch with short-form videos at 3:45 PM repeatedly pushes her planned 4:30 PM park walk past dusk. Which one-week change test evaluates a practical fix?",
      choices: [
        "Keep watching videos until 5:30 PM every day while logging how frustrated she feels afterward",
        "Throw her phone into a locked closet for the entire school year without tracking afternoon routines",
        "Set an automatic 3:45–5:00 PM app limit on video feeds for seven days and compare completed afternoon walks against her baseline week",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Review three students' one-week media experiment proposals. Which plan reflects sound wellbeing-research alignment and objective evaluation?",
      choices: [
        "Plan A: Cites AAP sleep-light research, records 7-day baseline bedtime scrolling and energy, tests a 45-min pre-bed phone-free dock for 7 days, and compares weekly averages",
        "Plan B: Cites an unverified viral blog claiming phones cause instant permanent memory erasure and records zero baseline or post-week data",
        "Plan C: Grades personal emotions as 'bad' whenever screen time exceeds ten minutes and offers no concrete environmental adjustment",
      ],
      correct: 0,
      rubric: {
        what: "designing and evaluating an evidence-informed one-week personal media habit experiment",
        notYet:
          "Relies on unverified claims, tries vague all-or-nothing rules, or skips comparing baseline and trial observations.",
        partly:
          "Selects a reasonable one-week change accurately yet omits either a credible wellbeing rationale or concrete comparison metrics.",
        yes: "Grounds one realistic seven-day habit test in credible wellbeing evidence, compares baseline vs. trial outcomes, and refines for real stress triggers.",
      },
    },
  },

  "aivo.physical-education.11.transfer-pattern-new": {
    materials:
      "cross-activity movement transfer matrix, kinetic-chain diagram cards, positive vs. negative transfer T-chart, and adaptive sport comparison cards",
    stimulus:
      "Cross-Activity Movement Transfer Matrix\n• Pattern A — Overhand Throw / Seated Medicine-Ball Overhead Pass -> Target: Badminton Clear or Volleyball Serve\n  - Carries Over (Positive Transfer): Sequential trunk-to-arm rotation (kinetic chain), early object tracking, balanced base before contact.\n  - Needs Modification: Higher forward contact point and crisp wrist snap (badminton) or firm open-hand contact (volleyball) instead of finger release.\n• Pattern B — Wheelchair Basketball / Soccer Give-and-Go -> Target: Ultimate Disc or Floor Hockey\n  - Carries Over: Passing into open space ahead of a cutting teammate and relocating immediately into a fresh triangle angle.\n  - Needs Modification: Disc hang-time requires leading the cutter farther ahead than a ground pass.\n• Pattern C — Indoor Rowing Ergometer Pull -> Target: Flat-Water Adaptive Kayaking\n  - Carries Over: Braced neutral trunk and initiating power through large core/back muscles before finishing with arms.\n  - Needs Modification: Alternating single-side torso rotation replaces symmetrical two-handed pulls.",
    teach:
      "Every movement skill you have already practiced acts as a bridge into new sports and lifetime activities once you spot the underlying pattern. Positive transfer occurs when biomechanical or tactical principles—such as sequential core-to-limb rotation, balanced base recovery, or give-and-go spacing—carry straight into a related activity. Equally important is naming the one or two mechanics that must change so old habits do not cause negative transfer, such as swinging a lightweight badminton racket with a stiff full-arm baseball throw instead of a quick high contact and wrist snap.",
    guided: {
      prompt:
        "Using the Cross-Activity Movement Transfer Matrix, a wheelchair basketball player joins an ultimate disc scrimmage. What transfers positively, and what single timing tweak is needed?",
      choices: [
        "Give-and-go passing into open lanes and relocating into a triangle carries over, while disc hang-time requires leading cutters farther ahead",
        "Nothing carries over between court games and field games, so the athlete must abandon triangle spacing entirely",
        "Throwing a flat disc uses the exact same bounce-pass timing off the turf as a basketball chest pass",
      ],
      correct: 0,
      hint: "Look at Pattern B in the matrix to separate what stays the same from what changes with disc flight.",
    },
    practice: {
      prompt:
        "An athlete experienced on an indoor rowing ergometer tries flat-water adaptive kayaking for the first time. Which statement accurately separates carryover from adaptation?",
      choices: [
        "Pulling purely with small forearm muscles carries over, while keeping the torso motionless adds kayak speed",
        "Bracing the core and driving with large torso/back muscles carries over, while shifting from symmetrical pulls to alternating torso rotation is new",
        "Both activities require identical backward-facing seats and simultaneous two-handed pulls on every stroke",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each cross-activity movement detail into either 'Positive transfer (keep)' or 'Needs modification (adjust)'.",
      pairs: [
        ["Sequential trunk rotation from seated overhead pass into volleyball serve", "Positive transfer (keep)"],
        ["Swinging a heavy stiff tennis arm on a quick badminton net clear", "Needs modification (adjust)"],
        ["Relocating into a new support triangle right after releasing an ultimate pass", "Positive transfer (keep)"],
        ["Aiming a floating disc directly behind a cutter as if rolling a floor ball", "Needs modification (adjust)"],
      ],
    },
    check: {
      prompt:
        "Why does explicitly naming the underlying principle—like 'engage stable trunk rotation before extending the arm'—accelerate learning in a new sport more than copying surface appearances?",
      choices: [
        "Because naming biomechanical principles automatically doubles upper-body strength within one practice",
        "Because surface cues always require buying identical equipment across every activity",
        "Because understanding the core principle helps you keep what transfers and quickly spot what needs adjusting",
      ],
      correct: 2,
    },
    reteach:
      "When stepping into a new activity, ask two fast questions: 'What familiar pattern does this share?' and 'What single rule or implement changes the finish?' Naming both—for example, keeping your balanced ready stance and core-led power from rowing while adjusting to alternating rotational strokes in kayaking—prevents frustrating negative habits and unlocks steady early control.",
    transfer: {
      setting: "Community pickleball night after playing table tennis",
      prompt:
        "A skilled table-tennis player joins an inclusive community pickleball ladder for the first time. Which transfer analysis guides their first week cleanly?",
      choices: [
        "Avoid using paddle-angle awareness from table tennis and swing wildly from behind the shoulder on every shot",
        "Carry over crisp paddle-face angle control and quick ready-position recovery while adjusting to a longer swing arc and deeper court coverage",
        "Stand motionless directly behind the net as if facing a 2.7 m table regardless of where opponents hit",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A lap swimmer begins seated resistance-band cable rows to build dry-land shoulder durability. Which transfer summary accurately names both what carries over and what must be modified?",
      choices: [
        "Shoulder-blade stability and steady exhale rhythm carry over, while upright trunk bracing replaces water buoyancy",
        "Horizontal flutter kicking mechanics and underwater glide lines carry over unchanged onto the weight-room bench",
        "Lap swimming shares zero upper-back stability or rhythmic breathing patterns with seated dry-land cable pulls",
      ],
      correct: 0,
      rubric: {
        what: "transferring a practiced biomechanical or tactical pattern into a related activity while naming carryovers and modifications",
        notYet:
          "Treats the new activity as completely unrelated or applies an old mechanic rigidly without noting needed adjustments.",
        partly:
          "Names one surface similarity between two activities yet misses either the shared principle or the key sport-specific adjustment.",
        yes: "Clearly identifies both the transferable movement principle and the specific mechanical or tactical adjustment needed in the new activity.",
      },
    },
  },

  // ===========================================================================
  // GRADE 12 PHYSICAL EDUCATION & HEALTH (13 skills)
  // ===========================================================================

  "aivo.physical-education.12.build-adult-safety-habits": {
    materials:
      "adult equipment-inspection checklist, wear-and-replacement mileage chart, spotting-agreement card, and ergonomic workstation guide",
    stimulus:
      "Adult Activity Safety & Gear Maintenance Reference\n• Pre-Session Inspection (Every Workout): Lock barbell collars; seat weight-stack pins fully; verify wheelchair tire pressure, wheel-locks, and transfer straps; inspect resistance bands for hairline nicks near anchor points; clear floor perimeter.\n• Spotter & Solo-Lift Protocol: Before unracking with a partner, agree on rep count, lift-off cue, and 'take it' verbal/visual signal. When training solo without a spotter, set power-rack safety catch bars at bottom range or select controlled dumbbell/machine alternatives.\n• Replacement Triggers:\n  - Walking/running athletic shoes: every 300–500 miles (e.g., 15 mi/wk -> 450 miles in 30 weeks / ~7 months) or once midsole creases/flattens.\n  - Bike/skating helmets: IMMEDIATELY after any impact crash (even with zero visible shell cracks) or every 3–5 years per manufacturer.\n  - Frayed resistance bands, cracked straps, or loose brake cables: retire immediately (never 'one last set').\n• Habit Cue System: Recurring 1st-of-the-month phone reminder + mileage/wear note inside workout log.",
    teach:
      "In high school, teachers and athletic staff inspect gym cables, mats, helmets, and courts for you; after graduation, maintaining safe gear becomes your personal habit. Embedding brief, automatic safety checks into your regular routine—verifying barbell collars, wheel locks, or band surfaces before set one, setting rack catch bars when lifting solo, and tracking wear thresholds like 300–500 shoe miles or post-impact helmet replacement—prevents sudden equipment failures. Linking those checks to existing cues, like opening your locker or a recurring first-of-the-month phone alert, keeps safety reliable without extra mental clutter.",
    guided: {
      prompt:
        "Right before anchoring a heavy resistance band for seated rows at home, Elena spots a 1 cm hairline tear near the center grip. Following the Adult Activity Safety Reference, what is the right call?",
      choices: [
        "Double-wrap the torn spot around the door anchor so the split stays hidden during the final set",
        "Retire and replace the torn resistance band immediately rather than risking a high-tension snap",
        "Switch to pulling twice as quickly so the band spends less total time stretched under tension",
      ],
      correct: 1,
      hint: "Check the Replacement Triggers section for frayed or nicked resistance bands.",
    },
    practice: {
      prompt:
        "Training alone at a neighborhood community gym after graduation, Devon plans heavy barbell bench presses, yet no trained spotter is nearby. Which solo-lifting protocol keeps the session safe?",
      choices: [
        "Load a personal-record weight without collars and hope nearby strangers rush over if the bar stalls",
        "Hold the breath continuously throughout every set and bounce the bar sharply off the sternum",
        "Position power-rack safety catch bars just below chest touch height or switch to controlled dumbbell/machine presses",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each adult safety maintenance action to its appropriate timing trigger.",
      pairs: [
        ["Checking barbell collars, wheel-locks, and band surfaces", "Before every single training session"],
        ["Replacing a bike helmet after hitting pavement in a fall", "Immediately after impact even without visible cracks"],
        ["Replacing walking shoes logged at 450 miles over 30 weeks", "Wear-mileage threshold (300–500 miles)"],
        ["Auditing tire pressure, strap stitching, and home first-aid kit", "Recurring 1st-of-the-month calendar reminder"],
      ],
    },
    check: {
      prompt:
        "Why does attaching equipment checks to a fixed trigger—like a monthly calendar notification or pre-set locker habit—work more reliably than trying to remember randomly?",
      choices: [
        "Consistent cues automate inspection before small wear becomes an acute mid-workout failure",
        "Calendar reminders automatically extend helmet and shoe lifespans past manufacturer limits",
        "Monthly phone alerts remove any need to inspect collars, wheel locks, or bands before workouts",
      ],
      correct: 0,
    },
    reteach:
      "Adult fitness safety relies on three layers: a 30-second pre-session inspection (collars, pins, brakes, band nicks), clear spotter or solo-rack safeguards before heavy lifting, and scheduled replacement triggers (immediately after helmet impacts or frayed bands, and around 300–500 miles for athletic footwear). Putting a recurring monthly maintenance ping on your phone keeps every piece of gear trustworthy all year.",
    transfer: {
      setting: "First apartment home-gym & work-desk ergonomics",
      prompt:
        "Setting up a shared studio-apartment corner for remote work and evening band/chair workouts, which pairing builds safety and ergonomic health into daily adult life?",
      choices: [
        "Hook bands onto an unlocked glass closet knob and work hunched forward on a low soft sofa all afternoon",
        "Anchor bands only to a rated door frame, lock chair wheels during pulls, and place your monitor at eye level",
        "Leave loose dumbbells stacked behind your rolling desk chair and keep your laptop tilted low on your lap",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Compare three post-graduation activity safety plans for a senior who plans to handcycle/bike to community college and lift weights twice a week. Which plan embeds complete adult safety habits?",
      choices: [
        "Plan 1: Plans to inspect brakes, straps, and athletic shoes only after a part snaps or wears through mid-commute",
        "Plan 2: Sets one annual January reminder to wipe gear while lifting unspotted barbells without rack safety bars",
        "Plan 3: Runs pre-ride/lift checks, uses rack catch arms or spotter cues, replaces crashed helmets, and sets monthly alerts",
      ],
      correct: 2,
      rubric: {
        what: "embedding recurring equipment inspections, spotting/solo safeguards, and wear-based gear replacement into adult activity routines",
        notYet:
          "Relies on worn gear until breakage, lifts heavy unspotted without catch safeguards, or omits recurring safety reminders.",
        partly:
          "Includes pre-session checks accurately yet forgets wear-based replacement rules or an automated reminder system.",
        yes: "Integrates pre-session checks, clear spotter/solo-rack protocols, impact/mileage replacement rules, and recurring reminder cues seamlessly.",
      },
    },
  },

  "aivo.physical-education.12.build-wellbeing-plan": {
    materials:
      "four-pillar graduation wellbeing blueprint, weekly schedule overlay, fallback-routine cards, and tiered support contact template",
    stimulus:
      "Post-Graduation Weekly Wellbeing Blueprint — Four Pillars + Tiered Contingencies\n• Pillar 1 — Movement: 3 scheduled 30-min sessions (Mon/Wed campus pool or seated arm ergometer; Sat park roll/walk with friend) + 10-min apartment mobility fallback on overtime days.\n• Pillar 2 — Social Connection: Fixed Thursday video call or shared meal with a friend + biweekly local hobby or rec meetup (protected on the calendar to prevent post-school isolation).\n• Pillar 3 — Sleep Anchor: Steady wake target (7:00 AM ± 45 min) and 10:30 PM wind-down cue across workdays and days off.\n• Pillar 4 — Tiered Contingency Contacts:\n  - Tier 1 (Routine slips 1 week): Text accountability buddy + activate simplified fallback week.\n  - Tier 2 (High stress or sleep breakdown persists >= 2 weeks): Contact campus counseling, workplace EAP, or primary-care clinic.\n  - Tier 3 (Urgent crisis): Call or text 988 Suicide & Crisis Lifeline (24/7, free, confidential) or trusted emergency contact.",
    teach:
      "Graduating from high school removes built-in daily scaffolds—bell schedules, homeroom friends, PE classes, and school counselors—all at once. A durable post-graduation wellbeing plan intentionally anchors four interconnected pillars onto your weekly calendar: realistic movement, scheduled human connection, steady sleep timing, and named help contacts *before* a hard stretch arrives. Equally essential is deciding your scaled-down fallback routine ahead of time so an overtime work week triggers a 10-minute reset rather than total burnout or abandoning care.",
    guided: {
      prompt:
        "After moving away for an electrical apprenticeship, why does the blueprint put social connection and tiered support contacts directly on the weekly plan alongside movement and sleep?",
      choices: [
        "Because adult apprenticeships legally require students to submit weekly friend logs to payroll",
        "Because physical exercise eliminates every need for sleep consistency or community support",
        "Because leaving high school removes automatic daily social and counseling structure, so intentional anchors prevent gradual isolation",
      ],
      correct: 2,
      hint: "Consider what daily high-school structures disappear after graduation and how Pillars 2 and 4 replace them.",
    },
    practice: {
      prompt:
        "Two consecutive weeks of unexpected evening overtime cancel Mateo's Monday and Wednesday gym sessions. Applying the blueprint's contingency design, what is the healthiest adjustment?",
      choices: [
        "Use the 10-minute home mobility fallback on workdays, shift one full session to a day off, and text his accountability buddy to reset",
        "Decide his entire wellbeing plan failed and stop moving, socializing, and tracking sleep until next season",
        "Cut nightly sleep to four hours so he can force both missed 60-minute workouts at midnight",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each element of the Post-Graduation Wellbeing Blueprint to the specific transition challenge it cushions.",
      pairs: [
        ["10-minute apartment stretch or seated band fallback", "Keeps movement continuity alive during overtime weeks"],
        ["Fixed Thursday friend meal or video check-in", "Buffers against quiet social isolation in a new setting"],
        ["Consistent 7:00 AM wake anchor and 10:30 PM wind-down", "Stabilizes circadian energy across shifting schedules"],
        ["Saved Tier 2 clinic and Tier 3 988 contacts", "Removes friction when prolonged stress or crisis hits"],
      ],
    },
    check: {
      prompt:
        "What separates a resilient post-graduation wellbeing plan from a brittle 'all-or-nothing' lifestyle resolution?",
      choices: [
        "A resilient plan demands two hours of intense daily training with zero missed sessions allowed",
        "A resilient plan builds modest weekly anchors, realistic scaled-down fallbacks, and concrete human backup contacts",
        "A resilient plan avoids writing down any dates, phone numbers, or backup options so schedules stay spontaneous",
      ],
      correct: 1,
    },
    reteach:
      "Think of post-graduation wellbeing as a four-legged stool: movement, connection, sleep, and named support routes. If work or classes wobble one leg for a few days, your pre-planned 10-minute fallback and accountability buddy steady the stool; if strain lasts two weeks or more, your Tier 2 and Tier 3 contacts are already saved and ready without scrambling.",
    transfer: {
      setting: "First semester living independently at trade school",
      prompt:
        "Midway through fall term, a first-year student realizes heavy course stress has disrupted sleep and cut off social contact for nearly three weeks (18 days). Using the tiered contingency map, what should happen next?",
      choices: [
        "Wait silently until winter break in two months while hoping sleep fixes itself automatically",
        "Double daily caffeine intake and cancel the remaining social check-in to study longer",
        "Activate Tier 2 by booking a campus counseling or clinic check-in and restarting one simple daily sleep-and-walk anchor",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Review three seniors' post-graduation wellbeing drafts. Which plan demonstrates complete, sustainable adult readiness?",
      choices: [
        "Draft A: Maps 3 weekly accessible movement blocks with a 10-min fallback, schedules weekly social contact, protects a steady sleep window, and saves Tier 1 buddy, Tier 2 clinic/EAP, and Tier 3 988 contacts",
        "Draft B: Promises 90 minutes of intense solo exercise seven days a week with zero social time, no sleep target, and no backup contacts listed",
        "Draft C: Leaves movement, sleep, and social support completely unscheduled while writing 'call old high-school counselor' as the sole emergency plan",
      ],
      correct: 0,
      rubric: {
        what: "building an integrated post-graduation weekly wellbeing routine covering movement, connection, sleep, and tiered support contingencies",
        notYet:
          "Omits key wellbeing pillars, relies on brittle all-or-nothing expectations, or lacks named adult backup contacts.",
        partly:
          "Maps movement and sleep realistically yet leaves social connection unscheduled or omits a clear backup contact plan.",
        yes: "Integrates all four wellbeing pillars with practical fallback adjustments and verified tiered human/professional support routes.",
      },
    },
  },

  "aivo.physical-education.12.coach-officiate-game": {
    materials:
      "small-sided court sightline diagram, accessible hand-signal card, 1-fix-per-timeout coaching pad, and fair-play rule sheet",
    stimulus:
      "Small-Sided Officiating & Coaching Quick-Reference (4v4 Inclusive Half-Court)\n• Official Positioning: Maintain a sideline diagonal outside live passing lanes so both the ball handler and off-ball interactions remain in one unobstructed field of view; avoid turning your back to live play.\n• Accessible Call Sequence:\n  1. Clear stop signal (whistle paired with raised hand or visual cue card for deaf/hard-of-hearing players).\n  2. Directional hand signal + brief 4–6 word rule call ('Sideline violation, blue possession here').\n  3. Visual readiness check across both teams before restarting.\n• Coaching Cue Rule (1-Fix-Per-Timeout): Offer ONE forward-looking tactical adjustment during short breaks ('Widen two steps to open center passing lanes') rather than listing five past errors.\n• Impartial Flow: Enforce safety, boundary, and wheelchair-clearance rules identically for both squads; state a close rule calmly once, then resume play.",
    teach:
      "Officiating or coaching a small-sided match puts movement concepts into live leadership. As an official, clear calls start before the whistle—with smart sideline positioning that keeps play in view without stepping into passing lanes, followed by concise words paired with unambiguous hand signals every athlete can follow. As a student coach, resisting the urge to deliver a five-minute speech during a brief timeout makes all the difference: selecting one clear, forward-looking tactical adjustment gives players something concrete they can execute on the very next possession.",
    guided: {
      prompt:
        "While officiating a brisk 4v4 scrimmage, play shifts to the far corner and two defenders block your view of the sideline boundary. Using the Quick-Reference, how should you adjust immediately?",
      choices: [
        "Slide along the open sideline diagonal to reopen a clear sightline without stepping into active passing lanes",
        "Walk straight into the center of the key between the offensive passer and defender to see closer",
        "Stay rooted in the opposite corner and guess which team touched the ball last after play stops",
      ],
      correct: 0,
      hint: "Review the Official Positioning guideline on sightlines and staying out of active play lanes.",
    },
    practice: {
      prompt:
        "Coaching a 4v4 team during a 60-second halftime huddle, you notice players bunching tightly around the ball carrier and losing easy passes. Which coaching intervention follows the 1-Fix-Per-Timeout rule?",
      choices: [
        "Recite every missed shot, defensive error, and footwork flaw from the first half so nobody forgets",
        "Give one crisp tactical cue: 'Hold two wide outlet spots near the sidelines so the passer always has space'",
        "Tell the squad only to 'try much harder and want it more' without naming any spacing adjustment",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each officiating or coaching habit to the game-management principle it upholds.",
      pairs: [
        ["Pairing a stop signal with clear directional hand gestures", "Accessible multi-channel call clarity"],
        ["Holding a clean sideline diagonal outside passing paths", "Unobstructed sightline positioning"],
        ["Delivering one specific spacing tweak during a brief break", "Actionable 1-Fix-Per-Timeout coaching"],
        ["Applying clearance and out-of-bounds standards identically to both sides", "Consistent impartial officiating"],
      ],
    },
    check: {
      prompt:
        "A frustrated player questions a tight sideline call during a tie game. How does a poised student official preserve both fairness and game flow?",
      choices: [
        "Reverse the call immediately whenever a player raises their voice to avoid awkwardness",
        "Stop the entire tournament for ten minutes to debate every previous play with both benches",
        "State the brief rule basis once in a calm tone, signal the exact restart spot, and resume play smoothly",
      ],
      correct: 2,
    },
    reteach:
      "Keep officiating and coaching crisp by anchoring three habits: position yourself on an open sideline diagonal so you actually see the play, communicate every call with both concise phrasing and clear hand signals, and limit timeout coaching to one actionable tactical fix players can apply right away. Calm, consistent rule enforcement earns trust from both teams.",
    transfer: {
      setting: "Unified middle-school Saturday clinic",
      prompt:
        "Coaching a mixed-experience 3v3 youth scrimmage where newer seated and standing players hesitate to ask for passes, which concise sideline guidance unlocks better team play?",
      choices: [
        "Call a quick huddle to set a simple three-point triangle spacing cue and celebrate clear visual or verbal pass calls",
        "Have the single most experienced player dribble end-to-end solo on every possession to avoid turnovers",
        "Hand each player a six-page technical rulebook to read while the match continues around them",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Evaluate three student leaders who officiated and coached small-sided matches during senior PE. Which performance demonstrates full mastery of rules, positioning, and tactical guidance?",
      choices: [
        "Leader 1: Stands inside the paint blocking cuts, speaks quietly without hand signs, and lists six complaints at break",
        "Leader 2: Holds a clear sideline diagonal, pairs visual and verbal calls impartially, and gives one spacing cue at break",
        "Leader 3: Lets boundary and safety fouls go uncalled during tight matches while switching rules halfway through play",
      ],
      correct: 1,
      rubric: {
        what: "officiating or coaching small-sided games through clear positioning, accessible impartial calls, and concise tactical guidance",
        notYet:
          "Obstructs play lanes, delivers unclear or inconsistent calls, or overwhelms players with unfocused criticism.",
        partly:
          "Enforces basic rules accurately yet misses accessible hand/visual signals, sightline movement, or concise single-cue coaching.",
        yes: "Maintains clear sideline sightlines, issues impartial multi-modal calls calmly, and guides play with concise actionable tactical cues.",
      },
    },
  },

  "aivo.physical-education.12.coordinate-bystander-response": {
    materials:
      "bystander emergency role cards, closed-loop call script, facility AED-location map, and EMS handoff summary sheet",
    stimulus:
      "Bystander Emergency Coordination Protocol — Simulated Rec-Center Collapse\n• Step 1 — Scene Safety & Primary Check: Scan for immediate hazards (traffic, wet floor, electrical cords, falling equipment). Tap shoulder and ask clearly, 'Are you okay?' Observe for normal breathing over 5 to 10 seconds.\n• Step 2 — Direct Specific Delegation (Countering the Bystander Effect): Make eye contact and point clearly to assign single jobs:\n  - Role A (911 Caller): 'You in the green hoodie—call 911 right now, report an unresponsive person at West Rec Gym Court 2, put speakerphone on, and report back to me.'\n  - Role B (AED Runner): 'You in the white cap—bring the AED mounted beside the front reception desk straight back to Court 2.'\n  - Role C (Door Guide & Crowd Clearer): 'You in the red jacket—keep bystanders back 10 feet and meet EMS at the Maple Street door.'\n• Step 3 — Care Continuity & Closed-Loop Verification: Follow 911 dispatcher and AED voice prompts (starting hands-only CPR if trained/indicated for unresponsive non-breathing casualty) while confirming Role A verified EMS dispatch.\n• Step 4 — Concise EMS Handoff: Share time observed, responsiveness/breathing check, actions taken, and any AED prompts delivered.",
    teach:
      "When an emergency unfolds in a crowded gym or park, shouting 'Somebody call 911!' often triggers the bystander effect—everyone freezes assuming someone else already handled it. Prepared bystanders break that freeze with structured coordination: verify scene safety first so helpers stay safe, assign exact individual jobs by name or clothing (911 caller, AED runner, entrance guide), and require closed-loop report-back so you know help is truly on the way. Keeping bystanders clear and handing responders a crisp factual timeline turns chaos into calm, life-saving teamwork.",
    guided: {
      prompt:
        "During a simulated collapse on Court 2, six classmates freeze in a circle around the mannequin. Using the Bystander Emergency Coordination Protocol, which delegation phrasing breaks the bystander effect most effectively?",
      choices: [
        "Shout broadly toward the bleachers, 'Hey, could somebody please call for help if they have good cell service?'",
        "Send all six onlookers jogging into the front hallway together to search for any available gym staff member",
        "Assign directly: 'Green hoodie, call 911 for Court 2 and report back; white cap, get the AED; red jacket, meet EMS'",
      ],
      correct: 2,
      hint: "Look at Step 2: notice how eye contact, distinct identifiers, single tasks, and report-back eliminate diffusion of responsibility.",
    },
    practice: {
      prompt:
        "Why does Step 2 instruct the designated 911 caller to 'report back to me' (closed-loop communication) after dialing?",
      choices: [
        "Because emergency dispatchers require two separate callers from the exact same court before sending an ambulance",
        "Because report-back confirms the call connected with accurate location details rather than dropping silently in a gym dead zone",
        "Because closed-loop communication allows the care lead to stop checking the person's breathing early",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Pair each assigned bystander role in the simulation with its core responsibility.",
      pairs: [
        ["Designated 911 Caller", "Dial EMS, state exact court address, and confirm dispatch back"],
        ["AED Retriever", "Bring the lobby defibrillator back and open pads when ready"],
        ["Entrance Guide & Crowd Clearer", "Keep space clear and wave paramedics straight to Court 2"],
        ["Primary Care Lead", "Check scene safety, follow dispatcher/AED cues, and brief EMS"],
      ],
    },
    check: {
      prompt:
        "Before stepping into an intersection bike lane to help a fallen cyclist during a neighborhood emergency scenario, what must a prepared bystander do first?",
      choices: [
        "Scan for oncoming traffic and environmental hazards so responders do not become additional casualties",
        "Pull the cyclist immediately across the curb by the shoulders before checking responsiveness",
        "Offer the cyclist a sugary sports drink before checking alertness or breathing",
      ],
      correct: 0,
    },
    reteach:
      "Remember four calm links in every emergency simulation: Check scene safety first, Assign specific people directly (911 caller, AED/kit runner, door guide), Confirm closed-loop report-back so no task vanishes, and Maintain care until trained responders arrive for handoff. Note that classroom simulations build emergency coordination literacy, while formal CPR/AED certification is earned through authorized hands-on Red Cross or AHA training.",
    transfer: {
      setting: "Community park trailhead heat-illness drill",
      prompt:
        "During a summer outdoor heat-exhaustion simulation, a hiker becomes dizzy, pale, and heavily sweaty while staying alert and able to swallow small sips. How should the lead bystander organize two teammates?",
      choices: [
        "Have both teammates stand tightly around the hiker in direct sun waiting quietly for the dizziness to fade",
        "Tell the hiker to walk briskly back toward the parking lot right away so tight calf muscles stay loosened up",
        "Assign one buddy to move the hiker to shade with cool cloths and water sips, and the second to summon medical care",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Review three student debriefs of a simulated gym collapse emergency. Which debrief demonstrates complete bystander-coordination proficiency?",
      choices: [
        "Debrief 1: Crossed spilled water without scanning hazards, shouted broadly for help, and left EMS guessing which door was unlocked",
        "Debrief 2: Checked scene safety and breathing, named roles for 911 with report-back, AED, and door guide, and gave EMS a brief handoff",
        "Debrief 3: Stepped back silently to record the incident on a phone assuming reception staff already saw it on hallway cameras",
      ],
      correct: 1,
      rubric: {
        what: "coordinating bystanders safely during a simulated emergency using direct role assignment and closed-loop confirmation",
        notYet:
          "Skips scene-safety scan, issues vague group pleas instead of individual assignments, or leaves help unverified.",
        partly:
          "Assigns someone to call 911 accurately yet misses AED retrieval, door guidance, or closed-loop report-back verification.",
        yes: "Verifies scene safety, assigns clear distinct roles with closed-loop confirmation, maintains calm care steps, and delivers an organized EMS handoff.",
      },
    },
  },

  "aivo.physical-education.12.decode-new-activity": {
    materials:
      "movement-family classification card, 4-block skill deconstruction worksheet, 3-stage practice ladder, and self-check progression log",
    stimulus:
      "Activity Decomposition Framework — Breaking Down an Unfamiliar Sport (Model: Disc Golf)\n• Step 1 — Identify Movement Family: Target accuracy sport (shares base alignment, release plane, force grading, and aiming follow-through with archery, boccia, and bowling).\n• Step 2 — Deconstruct Into Four Core Sub-Skills:\n  1. Stable balanced stance or locked-wheel base\n  2. Flat-plane grip and clean release trajectory\n  3. Distance/force modulation (short putt vs. medium approach)\n  4. Environmental read (wind direction, obstacles, safe landing zone)\n• Step 3 — Sequence a Three-Stage Learning Route:\n  - Stage 1 (Closed & Short): 5 m flat-release target putts from a stationary balanced base.\n  - Stage 2 (Variable Distance & Angle): 15–25 m approach throws shaping around a single cone obstacle.\n  - Stage 3 (Full Hole Strategy): Link tee throw, approach, and putt across 6 holes while logging the main bottleneck.",
    teach:
      "Confidence as a lifelong mover comes from knowing how to teach yourself an unfamiliar activity—whether disc golf, adaptive floor curling, climbing, or pickleball—without feeling lost on Day 1. Instead of trying to copy full competitive play immediately, decode the activity into its movement family (target, net/wall, invasion, or rhythmic endurance), split it into three or four familiar building blocks, and arrange a simple-to-complex learning ladder. Mastering a closed, short foundational stage before layering distance, wind, or opponents turns any new sport into an approachable project.",
    guided: {
      prompt:
        "Using the Activity Decomposition Framework to start learning disc golf with zero prior experience, which Day 1 entry sequence applies the model accurately?",
      choices: [
        "Connect disc golf to target-sport alignment and force control, then begin with stationary 5 m flat-release putts before adding long throws",
        "Skip short putts completely and throw maximum-power 90 m drives down a wooded hill on attempt one",
        "Memorize all 40 tournament penalty footnotes before ever gripping or releasing a disc at a target",
      ],
      correct: 0,
      hint: "Look at Step 1 (Movement Family) and Stage 1 of the Three-Stage Learning Route.",
    },
    practice: {
      prompt:
        "Why does sequencing from Stage 1 stationary short targets -> Stage 2 variable approach shots -> Stage 3 full hole play produce faster real progress than jumping straight into a competitive 18-hole round?",
      choices: [
        "Because league rules prohibit new players from entering full courses during their first thirty days of practice",
        "Because short target throws train unrelated forearm muscles that never assist during longer fairway drives",
        "Because locking in repeatable grip and flat release first equips you to handle distance and wind cleanly",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each unfamiliar adult activity to the familiar movement-concept family that unlocks how to practice it.",
      pairs: [
        ["Adaptive floor curling or boccia", "Target sport: line alignment and graded glide force"],
        ["Squash or racquetball", "Net/wall sport: bounce angle reading and center-T recovery"],
        ["Dragon boat or adaptive flat-water paddling", "Rhythmic endurance: synced trunk rotation and steady pacing"],
        ["Ultimate disc or floorball", "Invasion sport: open-space cutting and support triangles"],
      ],
    },
    check: {
      prompt:
        "What observable benchmark signals that a self-directed learner is ready to move from Stage 1 (5 m stationary putts) to Stage 2 (15–25 m angled approaches)?",
      choices: [
        "Feeling impatient after three throws even though two flew sharply sideways off balance",
        "Landing the disc consistently into the 5 m target zone across multiple trials while keeping a balanced flat release",
        "Buying five specialized specialty discs before testing control with a single putter",
      ],
      correct: 1,
    },
    reteach:
      "Whenever you meet a brand-new game or fitness activity, run the Decode-in-Three routine: name its familiar movement family, pull apart 3–4 core mechanics (base, object control, rhythm, or space), and order your practice from simple/stationary -> variable -> full context. That repeatable blueprint lets you walk into any community league or gym after graduation and build skill independently.",
    transfer: {
      setting: "Trying an adult indoor bouldering or adaptive climbing gym",
      prompt:
        "Stepping into a climbing gym for the first time (using standing footholds or adaptive upper-body harness/rope options), how do you decode the activity into an organized beginner plan?",
      choices: [
        "Break climbing into balanced contact points, weight shifts, and route reading—starting on low beginner traverses",
        "Try the steepest ceiling overhang first to test your maximum grip strength before learning basic holds or footwork",
        "Grab random mixed-color holds without checking route tags or planning where your next steady rest position sits",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Compare three student learning roadmaps built for an unfamiliar community activity (seated volleyball). Which roadmap applies movement decomposition and step-by-step sequencing most effectively?",
      choices: [
        "Roadmap 1: Enters competitive 6v6 tournament games on Day 1 without practicing seated movement or forearm passes",
        "Roadmap 2: Repeats solo wall taps for six straight weeks without ever adding a partner, net height, or court roles",
        "Roadmap 3: Connects net-game spacing and stages seated shuffle/passes -> low-net partner rallies -> 3v3 tactical play",
      ],
      correct: 2,
      rubric: {
        what: "deconstructing an unfamiliar activity into familiar movement concepts and sequencing a progressive self-learning plan",
        notYet:
          "Jumps straight into full complex play without breaking skills apart or lists unrelated drills with no logical sequence.",
        partly:
          "Identifies one familiar movement link accurately yet leaves gaps in progression from simple control toward game context.",
        yes: "Maps the unfamiliar activity to its core movement family, breaks down key sub-skills, and sequences a clear simple-to-complex learning plan.",
      },
    },
  },

  "aivo.physical-education.12.design-adult-eating": {
    materials:
      "adult flexible meal matrix, 5-minute pantry/freezer fallback card, shift-work snack planner, and weekly grocery restock list",
    stimulus:
      "Adult Flexible Eating & Backup Meal Matrix (College / Shift-Work Life)\n• Everyday Balance Pattern (3–4 Predictable Anchors): Combine complex carbs/grains + protein source + produce/color + satisfying fat at most meals—adjusting clock times around classes or shifts rather than going all day unfueled.\n• 20-Minute Standard Meal: Frozen stir-fry vegetables + pre-cooked brown rice + eggs, tofu, or chicken + sesame-soy glaze.\n• 5-Minute Exhausted-Night Fallbacks (Always Restocked):\n  - Option A: Whole-grain toast + peanut butter + banana + milk or fortified soy milk.\n  - Option B: Microwaveable lentil or black-bean soup + frozen peas stirred in + warm tortilla or crackers.\n  - Option C: Plain or Greek yogurt (or instant oats) + frozen berries + nuts/seeds.\n• Restock Rule: Keep 3–4 long-shelf-life fallback staples on every grocery list so unplanned overtime does not force skipped dinners or $24+ delivery spirals.",
    teach:
      "Feeding yourself consistently as an independent young adult is not about culinary perfection or rigid food rules—it is about building a realistic rhythm that survives late labs, rotating shifts, and exhausted evenings. Combining quick 20-minute staple dinners with a stocked five-minute pantry-and-freezer fallback keeps your energy steady for work, movement, and sleep without budget-busting delivery fees or skipping dinner altogether. Designing your grocery list around portable daytime snacks, hydration, and zero-guilt backup meals makes everyday nourishment genuinely sustainable.",
    guided: {
      prompt:
        "An unplanned double shift leaves Jordan walking into their apartment at 9:15 PM exhausted with zero energy to chop ingredients. Using the Adult Flexible Eating Matrix, which choice handles the night best?",
      choices: [
        "Go straight to sleep completely unfueled because it feels too late to cook a full scratch recipe",
        "Heat microwaveable lentil soup with frozen peas stirred in alongside a tortilla in five minutes",
        "Order a $28 restaurant delivery combo four nights a week whenever work schedules shift",
      ],
      correct: 1,
      hint: "Look at the 5-Minute Exhausted-Night Fallbacks designed specifically for disrupted schedules.",
    },
    practice: {
      prompt:
        "Why is restocking three or four shelf-stable or frozen fallback staples on *every* grocery trip such an effective adult eating habit?",
      choices: [
        "It guarantees an affordable, nourishing five-minute meal is always waiting when plans or energy collapse",
        "It eliminates any need to eat fresh or frozen produce, whole grains, or protein on regular days",
        "It forces strict calorie tracking across every single lunch and dinner throughout the semester",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each common post-graduation schedule reality to the realistic eating strategy that supports it.",
      pairs: [
        ["Back-to-back morning classes with 15-minute gaps", "Pack portable grain-protein-fruit snacks the night before"],
        ["Unexpected evening overtime with minimal cooking energy", "Use a 5-minute pantry-and-freezer fallback meal"],
        ["Limited weeknight prep windows", "Batch-cook one versatile grain and protein base on Sunday"],
        ["Tight monthly apartment food budget", "Anchor grocery lists on affordable staples and frozen produce"],
      ],
    },
    check: {
      prompt:
        "Why does replacing rigid 'perfect-meal or nothing' thinking with flexible fallback choices lead to steadier nourishment across an entire year?",
      choices: [
        "Because flexible fallbacks encourage eating only packaged candy bars between shifts",
        "Because rigid rules forbid using microwaves, freezers, or grocery lists during college",
        "Because low-friction backups keep regular balanced meals going on chaotic nights instead of triggering skipped meals",
      ],
      correct: 2,
    },
    reteach:
      "Build your adult eating routine around three tiers: a 20-minute staple dinner for normal nights, grab-and-go snacks packed ahead for busy work or class blocks, and a stocked 5-minute pantry/freezer fallback for exhausted nights. Keeping dependable staples like oats, peanut butter, tortillas, canned beans/soup, and frozen vegetables on hand protects both your energy and your bank account without guilt or restriction.",
    transfer: {
      setting: "Full-time job with 2:00 PM – 10:30 PM evening shift",
      prompt:
        "Working an afternoon-to-night warehouse or retail shift where the break room offers only a fridge and microwave, which eating setup keeps energy steady without overspending?",
      choices: [
        "Skip food from noon until 11:00 PM and rely on vending-machine energy shots during your 6:00 PM break",
        "Eat a solid late-morning meal, pack a wrap plus yogurt and fruit for 6:00 PM, and keep a quick home snack",
        "Bring raw chicken breasts to cook from scratch inside the shared break-room microwave during your break",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Compare three post-graduation eating plans drafted by graduating seniors. Which approach is balanced, budget-aware, and realistic for unpredictable adult weeks?",
      choices: [
        "Plan A: Pairs weekly staple shopping (grains, proteins, frozen produce, cultural favorites) with packed workday snacks, water-bottle hydration, and three always-stocked 5-minute fallback meals",
        "Plan B: Plans seven elaborate 90-minute gourmet dinners per week with zero leftovers, no fallback pantry items, and a rule to skip dinner if home after 7:00 PM",
        "Plan C: Relies on a restrictive trendy cleanse liquid five days a week followed by unplanned drive-through takeout on weekends",
      ],
      correct: 0,
      rubric: {
        what: "designing a realistic, flexible adult eating and shopping routine with practical low-energy fallback meals",
        notYet:
          "Relies on restrictive dieting, skips meals under busy schedules, or plans unrealistic recipes with no fallback strategy.",
        partly:
          "Includes balanced everyday meal ideas yet omits grocery restock habits, portable workday fueling, or 5-minute backups.",
        yes: "Combines affordable staple shopping, portable daytime options, steady hydration, and realistic zero-guilt fallback meals for busy nights.",
      },
    },
  },

  "aivo.physical-education.12.design-yearlong-wellness": {
    materials:
      "four-quarter annual wellness canvas, $240/year budget ledger, seasonal weather-swap deck, and local accessible-venue directory",
    stimulus:
      "12-Month Post-Graduation Wellness Blueprint — $240 Annual Cap ($20/month average)\n• Q1 Fall Transition (Sep–Nov): Establish work/school base -> 3×/wk free park/campus walks or wheelchair rolls + 2×/wk home resistance-band strength ($30 one-time band & mat kit).\n• Q2 Winter & Exam Peak (Dec–Feb): Icy paths & early 4:45 PM dusk -> municipal rec-center off-peak indoor pass for pool, arm ergometer, and indoor track ($15/mo × 3 = $45) + 20-min home mobility during exam weeks.\n• Q3 Spring Rebuild (Mar–May): Longer daylight -> join free Saturday park movement group + gradual volume build; set aside $25/mo × 3 = $75 toward replacement athletic footwear.\n• Q4 Summer Heat & Travel (Jun–Aug): Early-morning shaded routes before peak heat + community outdoor pool punch-pass ($40) + lighter travel recovery week; $50 annual reserve for gear maintenance (tires, straps, bottle).\n• Annual Budget Check: $30 + $45 + $75 + $40 + $50 = $240.00 exact ($20.00/mo average).",
    teach:
      "Most post-graduation fitness plans stall not in Week 1, but when the first seasonal shift arrives—winter ice, 98°F summer afternoons, exam weeks, or an unexpected bill. Designing a twelve-month wellness map anticipates those four quarterly shifts ahead of time: pairing free outdoor parks and home resistance bands with short, targeted municipal passes only in the months you truly need indoor facilities or a pool. Budgeting explicitly for shoe replacement and gear upkeep ($240 total = $20/month) keeps year-round movement accessible, affordable, and realistic.",
    guided: {
      prompt:
        "In Q2 (Winter), icy sidewalks and 4:45 PM darkness block the student's outdoor trail routine. How does the 12-Month Blueprint sustain momentum without blowing the $240 annual budget?",
      choices: [
        "Sign an $85/month annual private club contract ($1,020/yr) so indoor courts stay reserved every single month",
        "Halt all structured aerobic and strength activity from December until March when sidewalks finally thaw out",
        "Use a $15/month municipal indoor pass for three winter months ($45) paired with 20-minute home mobility",
      ],
      correct: 2,
      hint: "Look at Q2 Winter & Exam Peak in the blueprint to see how cost and indoor access balance.",
    },
    practice: {
      prompt:
        "Verify the blueprint's full-year spending plan: $30 starter kit + $45 winter rec pass + $75 spring footwear fund + $40 summer pool pass + $50 gear maintenance reserve. How does this ledger compare to the $240 annual cap?",
      choices: [
        "It totals exactly $240.00 ($20/month average), staying on budget while funding both seasonal venues and gear replacement",
        "It totals $310.00, exceeding the annual wellness budget by $70 before summer begins",
        "It leaves zero dollars budgeted for footwear replacement or wheelchair/bike gear upkeep",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each predictable yearly disruption to the proactive wellness-map strategy designed for it.",
      pairs: [
        ["Icy winter sidewalks and early darkness", "Short-term municipal indoor pass plus home mobility"],
        ["Summer afternoon heat index reaching 98°F", "Early-morning shaded routes and community pool pass"],
        ["Midterm crunch or peak retail holiday shifts", "Scaled-down 20-minute maintenance blocks plus recovery"],
        ["Firm $20/month ($240/year) spending limit", "Blend free trails and home bands with seasonal passes"],
      ],
    },
    check: {
      prompt:
        "Why does mapping seasonal venue swaps and maintenance weeks in advance make year-long adult wellness far more durable?",
      choices: [
        "Because written annual plans stop weather, work shifts, and unexpected costs from ever changing",
        "Because having pre-built seasonal swaps prevents a normal weather or workload shift from ending activity altogether",
        "Because adult municipal rec centers only admit members who submit a four-quarter spreadsheet",
      ],
      correct: 1,
    },
    reteach:
      "A smart year-long wellness plan bends with the calendar instead of snapping. Audit four realities before graduation: your realistic monthly dollar limit, local free or low-cost accessible spaces (parks, pools, municipal rec centers, home bands), predictable weather shifts across all four seasons, and lighter maintenance weeks during busy work or school crunches. Verify your yearly math on paper so every season stays funded and doable.",
    transfer: {
      setting: "Full-time job paired with evening trade classes",
      prompt:
        "Halfway through Q3 Spring, a 10-week evening trade internship eliminates Tuesday and Thursday gym nights. How should the graduate adapt their year-long plan?",
      choices: [
        "Cancel all physical activity for the entire ten-week internship and start over from scratch next fall",
        "Skip required internship labs twice a week so Tuesday and Thursday evenings stay open for the gym",
        "Relocate two 25-minute home strength or seated-ergometer sessions to mornings or lunch breaks while preserving the free Saturday park group",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Compare three twelve-month post-graduation wellness plans designed for a $240/year budget. Which plan demonstrates complete year-round adaptability and fiscal realism?",
      choices: [
        "Plan 1: Commits to a $65/month private studio ($780/yr) with zero outdoor options, no recovery weeks, and no gear reserve",
        "Plan 2: Blends free trails, home bands ($30), winter rec ($45), summer pool ($40), shoes ($75), and upkeep ($50) = $240",
        "Plan 3: Schedules identical 5:00 AM outdoor runs 365 days a year ignoring ice storms, 100°F heat alerts, and shift changes",
      ],
      correct: 1,
      rubric: {
        what: "designing a realistic year-long wellness plan aligned to seasonal changes, budget limits, schedules, and inclusive access",
        notYet:
          "Exceeds the stated budget significantly, ignores seasonal weather or workload changes, or omits accessible participation options.",
        partly:
          "Stays within budget for one season yet omits winter/summer swaps, gear upkeep, or busy schedule adaptations.",
        yes: "Verifies full-year spending accurately within cap while mapping four-season swaps, accessible venues, and realistic recovery flexibility.",
      },
    },
  },

  "aivo.physical-education.12.join-activity-community": {
    materials:
      "community activity comparison table, 4-filter fit rubric, low-barrier introductory message template, and local transit/access map",
    stimulus:
      "Community Activity Comparison Table — Three Post-Graduation Local Options\n• Option A — Eastside Adaptive & Inclusive Rowing/Paddling Club:\n  - Schedule: Saturdays 9:00 AM (fits weekday evening work) | Cost: $10/month sliding scale (loaner gear included).\n  - Access & Culture: Adaptive seats, stable transfer dock, beginner orientation, welcoming all paces; contact email + open visitor Saturday listed.\n• Option B — Elite Competitive Triathlon Squad:\n  - Schedule: Tue/Thu 5:30 AM (conflicts with 11:00 PM night shift) | Cost: $145/month + own racing bike required.\n  - Access & Culture: Timed qualifying cutoffs required before joining.\n• Option C — Neighborhood Library Walking & Rolling Club:\n  - Schedule: Wed 6:00 PM & Sun 10:00 AM | Cost: Free.\n  - Access & Culture: Flat paved park loop with shade benches and accessible restrooms; welcomes standing, wheelchair, AAC/text check-in, and friends; online calendar RSVP or drop-in welcome.",
    teach:
      "After graduation, staying active solo takes far more willpower than moving alongside a welcoming group—yet picking the wrong club can drain your budget or leave you feeling out of place. Evaluating local options through four practical filters—schedule compatibility, sustainable cost, beginner culture, and physical/sensory accessibility—quickly separates genuine fits from mismatched commitments. Once you spot a strong match, shrink Day 1 anxiety by choosing one concrete, low-pressure first step, such as emailing one specific question about beginner gear or attending a single Sunday drop-in with a friend.",
    guided: {
      prompt:
        "A graduate working evening shifts until 11:00 PM on a $15/month recreation budget wants a beginner-welcoming, accessible group. Comparing the three options in the table, which selection fits all four filters?",
      choices: [
        "Option A (Saturday sliding-scale inclusive club) or Option C (free paved-loop club), while ruling out Option B's 5:30 AM/$145 mismatch",
        "Option B (5:30 AM elite triathlon squad) because higher monthly dues automatically guarantee better fitness",
        "None of the options, because working evening shifts makes community movement impossible after high school",
      ],
      correct: 0,
      hint: "Check shift end time (11:00 PM), monthly budget ($15), and beginner/accessibility columns across Options A, B, and C.",
    },
    practice: {
      prompt:
        "Which action turns a vague wish ('I should join a local movement group sometime this fall') into a concrete, low-barrier first step?",
      choices: [
        "Wait passively until a local athletic club mails a personalized welcome pass directly to your apartment",
        "Email Eastside's coordinator by Friday about Saturday's beginner orientation or RSVP for Sunday's park group",
        "Order $600 of specialty club equipment online before checking weekly meeting hours or dock accessibility",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each evaluation question to the community-fit dimension it verifies before joining.",
      pairs: [
        ["Does Saturday 9:00 AM align with my work shifts and bus line?", "Schedule and transit fit"],
        ["Are sliding-scale dues or loaned beginner gear offered?", "Financial sustainability"],
        ["Are paved loops, transfer docks, or text/AAC check-ins available?", "Inclusion and accessibility"],
        ["Can newcomers attend one drop-in morning before committing?", "Low-pressure onboarding"],
      ],
    },
    check: {
      prompt:
        "Why does sending a brief two-sentence message asking one practical question ('Where does the group meet and do beginners need any gear?') reduce first-day hesitation?",
      choices: [
        "Because club coordinators reject anyone who arrives at an open public park without five emails",
        "Because messaging ahead guarantees the club will rewrite its entire schedule for one newcomer",
        "Because clarifying meeting spot, gear, and access details beforehand replaces unknown social guesswork with clear expectations",
      ],
      correct: 2,
    },
    reteach:
      "Finding your post-school activity community works best in two calm steps: Filter first, then take one tiny concrete step. Check schedule, budget, beginner friendliness, and real accessibility before signing up—free library clubs, municipal rec leagues, adaptive sports chapters, and campus groups often beat pricey gyms. Then pick one five-minute action on your calendar (one email, one RSVP, or one drop-in with a friend) to cross the starting threshold.",
    transfer: {
      setting: "Relocating to a new city for college or apprenticeship",
      prompt:
        "During your second week in a new city, you want an inclusive evening or weekend group that fits a tight student budget. What is the smartest search-and-start sequence?",
      choices: [
        "Scan campus rec and city parks listings using your four fit filters, shortlist two accessible low-cost groups, and RSVP to one beginner drop-in next week",
        "Sign up immediately for the most expensive private gym billboard you pass without checking transit routes or trial days",
        "Decide to stay completely isolated indoors for the entire first year until friends invite you out",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Review three graduates' plans for connecting with an activity community after leaving high school. Which plan demonstrates sound evaluation and an actionable commitment?",
      choices: [
        "Plan 1: Joins a costly club solely from a flashy social clip without verifying dues, transit time, or wheelchair access",
        "Plan 2: Writes 'find a community fitness group someday' on a sticky note with no local research and no contact date",
        "Plan 3: Compares three clubs on cost, hours, and access, picks the free paved library club, and RSVPs for Sunday with a friend",
      ],
      correct: 2,
      rubric: {
        what: "evaluating post-graduation activity communities for practical and inclusive fit and committing to a concrete first step",
        notYet:
          "Chooses a group ignoring budget, schedule, or access barriers, or leaves next steps vague without an actionable start.",
        partly:
          "Identifies a fitting community group accurately yet stops short of naming a concrete, low-friction first contact or visit.",
        yes: "Evaluates community options across schedule, cost, culture, and accessibility and commits to a specific, realistic introductory step.",
      },
    },
  },

  "aivo.physical-education.12.locate-adult-services": {
    materials:
      "adult mental-health service directory card, tiered-care routing chart, intake verification question strip, and personal backup-contact card",
    stimulus:
      "Adult Mental-Health & Support Navigation Directory\n• Immediate 24/7 Crisis Support (Free, Confidential, Multi-Modal): 988 Suicide & Crisis Lifeline — call or text 988, chat at 988lifeline.org, plus deaf/hard-of-hearing videophone & text access. Call 911 for immediate physical medical danger.\n• Non-Crisis Peer Warm Lines: State/county peer-run phone or text lines for non-emergency stress and talking through tough days.\n• Low-Cost & Sliding-Scale Ongoing Care: Federally Qualified Health Centers (FQHCs via findahealthcenter.hrsa.gov) offer sliding-scale behavioral health regardless of insurance status; university training clinics and reduced-fee directories offer low-cost counseling.\n• School / Workplace / Insurance Routes: College Counseling & Psychological Services (included in student fees), Employer Employee Assistance Programs (EAP — typically 3–6 free confidential sessions), primary-care referrals, or in-network insurer directories.\n• 4-Point Intake Check: Confirm (1) age/residency eligibility, (2) fee/sliding scale or copay, (3) access mode (telehealth, captioning, interpreter, transit), and (4) wait time—and always store ONE primary route + ONE backup route.",
    teach:
      "Once you turn 18 or leave high school, mental-health care shifts from automatic school counseling to adult systems you navigate yourself—and locating trustworthy options *before* you hit an overwhelming week makes getting help infinitely easier. Adult services work in clear layers: free 24/7 crisis support via 988 (by call, text, or online chat) when distress is urgent, workplace EAPs or campus counseling for short-term sessions, and Federally Qualified Health Centers (FQHCs) offering sliding-scale ongoing care even without private insurance. Verifying eligibility, cost, and communication access ahead of time—and saving both a primary and a backup option—builds genuine adult self-reliance.",
    guided: {
      prompt:
        "A 19-year-old working part-time without private health insurance wants affordable ongoing counseling for persistent anxiety. Using the navigation directory, which verified route directly fits their situation?",
      choices: [
        "Assume counseling is unavailable until they obtain full-time corporate private insurance years later",
        "Locate a local Federally Qualified Health Center (FQHC) via findahealthcenter.hrsa.gov offering sliding-scale behavioral health",
        "Use a hospital emergency room solely for weekly routine talk-therapy appointments",
      ],
      correct: 1,
      hint: "Look under Low-Cost & Sliding-Scale Ongoing Care in the directory for clinics serving adults regardless of insurance.",
    },
    practice: {
      prompt:
        "At 1:00 AM during an acute emotional crisis, a young adult who finds typing easier than speaking aloud needs immediate confidential support. Which option from the directory matches both urgency and communication preference?",
      choices: [
        "Leave a voicemail for a routine clinic intake opening in three weeks and wait alone overnight",
        "Post private crisis details in an unmoderated public social-media comment thread",
        "Text 988 or open the free 24/7 confidential chat at 988lifeline.org right away",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each adult mental-health need to the most appropriate verified resource from the directory.",
      pairs: [
        ["Urgent 24/7 distress with text, chat, or ASL access", "988 Suicide & Crisis Lifeline"],
        ["3–6 free confidential sessions through a new workplace", "Employer Employee Assistance Program (EAP)"],
        ["Affordable ongoing therapy without private insurance", "Federally Qualified Health Center (FQHC) sliding-scale clinic"],
        ["Routine check-in while enrolled at college or trade school", "Campus counseling center or primary-care referral"],
      ],
    },
    check: {
      prompt:
        "Why is saving both a primary ongoing service and a backup option (such as a warm line, campus drop-in, or telehealth clinic) while you feel steady so valuable?",
      choices: [
        "Comparing clinics and waitlists feels heavy during crisis, so pre-verified contacts make reaching out far easier",
        "Community mental-health clinics only accept new adult clients who registered two backup contacts beforehand",
        "Saving two verified clinic numbers ensures neither provider will ask standard insurance or scheduling questions",
      ],
      correct: 0,
    },
    reteach:
      "Build a two-tier personal support card before graduation day. Put 988 (call, text, or chat) at the top for 24/7 urgent crisis moments, then verify one ongoing local route—like your campus counseling center, workplace EAP, or an FQHC sliding-scale clinic—plus one backup option in case waitlists are long. Knowing the four intake questions (eligibility, cost/sliding scale, telehealth or interpreter access, and wait time) empowers you to navigate adult care calmly.",
    transfer: {
      setting: "Transitioning off pediatric/school supports at age 18",
      prompt:
        "Emailing or calling a community behavioral-health clinic for the first time at age 18, which concise set of verification questions gathers everything needed to confirm fit?",
      choices: [
        "Ask only about the lobby paint color and whether outdoor parking meters accept quarters during daytime hours",
        "Confirm 18+ eligibility, sliding-scale fees or coverage, telehealth or interpreter access, and intake wait time",
        "Share your full online banking password upfront before asking whether the clinic is currently accepting clients",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Inspect three seniors' personal adult mental-health resource cards prepared for graduation transition. Which card is accurate, complete, and ready for real use?",
      choices: [
        "Card A: Lists 988 (call/text/chat) for crisis, a verified FQHC sliding-scale clinic as primary care, and a warm line backup",
        "Card B: Lists only 'email my 11th-grade homeroom teacher' with zero adult clinics, no 988 lifeline, and no fee checks",
        "Card C: Lists an unverified social-media coach charging $300 cash per call as both everyday counseling and crisis care",
      ],
      correct: 0,
      rubric: {
        what: "locating verified adult mental-health services across routine, low-cost/sliding-scale, and crisis tiers with a saved backup",
        notYet:
          "Relies solely on high-school contacts, confuses routine vs. crisis care, or uses unverified commercial influencers.",
        partly:
          "Identifies 988 or one adult clinic accurately yet omits low-cost/sliding-scale checks, accessibility confirmation, or a backup route.",
        yes: "Distinguishes 24/7 crisis (988), low-cost/sliding-scale (FQHC/EAP/campus), and backup resources while verifying eligibility and access.",
      },
    },
  },

  "aivo.physical-education.12.personal-skill-routine": {
    materials:
      "personal technique-sequence storyboard, transition cue sheet, consistency self-audit chart, and educator-observation rubric card",
    stimulus:
      "Personal Technique Sequence Blueprint — 60–90 Second Controlled Demonstration Round\n• Element Selection Standard: Choose 4–5 skills you already execute with >=80% consistency in practice rather than inserting an unmastered trick move that breaks form.\n• Required Structural Arc:\n  1. Opening Ready Alignment: Balanced stance or locked/positioned wheelchair base + deliberate breath cue.\n  2. Linked Core Elements (3–4 Skills): Connected by intentional transitional steps—pivots, glides, catch-and-reset beats, or breathing counts (applicable to adaptive martial-arts forms, wheelchair slalom-pass-shoot sequences, resistance-band/rhythmic rounds, or swim stroke-and-turn sets).\n  3. Steady Tempo Marker: Consistent rhythmic pacing without rushing once observed.\n  4. Controlled Finish: Held closing posture or crisp ball-control stop held for two full seconds.\n• Construct Honesty Note: Digital evaluation verifies sequence design, transition logic, and cue clarity; live motor performance is observed separately by an authorized PE educator honoring standing, seated, and adapted formats equally.",
    teach:
      "Designing a personal skill routine for live observation is an exercise in control, coherence, and honest self-knowledge. Strong routines showcase four or five movements you already control reliably—around 80% consistency or higher—linked by intentional transitional cues so each element flows naturally into the next. Adding a calm opening alignment, a steady internal count to prevent rushing under observation, and a held two-second finish signals genuine mastery across any chosen format, whether standing, seated, wheelchair-based, or aquatic.",
    guided: {
      prompt:
        "Using the Personal Technique Sequence Blueprint, why does building an observed routine around four reliable skills (>=80% practice control) beat cramming in an unpracticed trick learned ten minutes earlier?",
      choices: [
        "Consistent mastered elements preserve clean mechanics, smooth transitions, and steady pacing under observation",
        "Observers only award credit when every routine includes at least one risky improvised balance fall",
        "Using reliable skills removes any need to include an opening alignment or controlled closing posture",
      ],
      correct: 0,
      hint: "Review the Element Selection Standard at the top of the blueprint.",
    },
    practice: {
      prompt:
        "In a wheelchair basketball skill round, Sam transitions from Element 2 (target chest pass off a wall) into Element 3 (angled cone weave), yet repeatedly bobbles momentum because both hands stay high after catching. What structural revision fixes the seam?",
      choices: [
        "Eliminate the cone weave completely and stop the demonstration after twenty seconds",
        "Push twice as hard immediately off the catch while letting the ball bounce uncontrolled ahead",
        "Choreograph a deliberate linking cue—soft catch to lap/hip pocket, square chair angle, then launch push one into the weave",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each routine rehearsal problem to the structural blueprint revision that resolves it.",
      pairs: [
        ["Tempo speeds up nervously once an observer watches", "Embed a steady breath or count cue at each transition"],
        ["Athlete stumbles forward abruptly on the last motion", "Rehearse a deliberate two-second controlled closing hold"],
        ["One flashy skill misses 70% of practice attempts", "Swap in a dependable element controlled >=80% cleanly"],
        ["Awkward dead pause sits between two unrelated elements", "Insert an intentional pivot, glide, or alignment bridge"],
      ],
    },
    check: {
      prompt:
        "How does writing out a concise cue sheet (start base, three transition bridges, and closing hold) support consistent live execution across standing, seated, or adaptive routines?",
      choices: [
        "It replaces physical practice entirely so the learner can perform cold without rehearsing",
        "It anchors exact biomechanical checkpoints so attention stays steady from opening stance through finish",
        "It restricts every student in class to performing the exact same mandatory standing sport",
      ],
      correct: 1,
    },
    reteach:
      "Before presenting any skill sequence for educator observation, audit four checkpoints on paper: Are all 4–5 skills solidly controlled in practice? Do intentional transition steps connect every element? Is there a calm pacing marker so nerves do not rush your rhythm? And do you finish in a deliberate two-second controlled stop? Polishing those four seams elevates any personal routine—seated, standing, or aquatic.",
    transfer: {
      setting: "Community martial-arts belt demo or seated dance-fitness showcase",
      prompt:
        "Adapting a four-part tai chi or martial-arts form for a seated wheelchair showcase, which design decision maintains full technical integrity?",
      choices: [
        "Skip the opening base alignment and rush through all four upper-body motions inside fifteen brisk seconds",
        "Remove every transitional breath count because seated martial-arts forms never require rhythmic pacing",
        "Keep crisp trunk alignment, stable wheel base, breath transitions, clean hand paths, and a two-second finish",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Evaluate three senior skill-routine blueprints submitted ahead of educator observation. Which design satisfies every structural and quality criterion?",
      choices: [
        "Blueprint A: Opens aligned, links four reliable skills via clear transitions, holds steady pace, and ends with a two-second stop",
        "Blueprint B: Chains six unpracticed trick shots together with zero transition steps and drops gear as soon as the last move ends",
        "Blueprint C: Repeats one single static exercise without variation, pacing cues, or an opening or closing posture until stopped",
      ],
      correct: 0,
      rubric: {
        what: "designing a coherent, repeatable personal skill sequence with clear transitions, pacing markers, and controlled opening/finish for live observation",
        notYet:
          "Includes mostly unpracticed elements, omits linking transitions, or ends abruptly without control.",
        partly:
          "Selects appropriate mastered skills yet leaves transition seams rough or skips steady pacing and closing control cues.",
        yes: "Organizes reliably controlled skills with explicit linking transitions, steady pacing markers, and a poised opening and finish ready for educator observation.",
      },
    },
  },

  "aivo.physical-education.12.plan-activity-event": {
    materials:
      "event rotation-math worksheet, universal-access site map, coordinator role cards, and weather/hydration contingency sheet",
    stimulus:
      "Community Inclusive Rec Fest — Operations & Access Blueprint (48 Participants, 4 Stations, 60 Minutes)\n• Group & Time Math: 48 participants ÷ 4 stations = 12 participants per station. Schedule: 4 active rounds × 12 min (48 min) + 3 transition buffers × 4 min (12 min) = 60 minutes total.\n• Assigned Coordinator Roles:\n  1. Check-In & Accessibility Welcome Desk: Shares visual/large-print station map and normalizes standing, seated, wheelchair, and sensory-quiet options at arrival.\n  2. Four Station Leads: Run a 1-minute spoken + visual demo and monitor safe flow at each zone.\n  3. Hydration, First-Aid & Gear Floater: Stocks central water refill station, shade chairs, ice packs, and backup gear.\n  4. Transition Timekeeper: Operates gentle chime plus color-coded visual rotation cards.\n• Pre-Staged Universal Design: >=36-inch unobstructed pathways, ramps/dual-height targets/lightweight balls staged visibly at every station before guests arrive, and a marked quiet cool-down zone.\n• Weather Contingency: Indoor multipurpose room pre-reserved with 24-hour advance switch notice.",
    teach:
      "Running a welcoming class or community activity event succeeds or stumbles in the planning details handled before the first guest walks in. Verifying group and rotation math on paper—such as dividing 48 participants evenly across four 12-minute stations with four-minute transition buffers totaling exactly 60 minutes—prevents bottlenecks and rushed crowd jams. Equally critical is universal design from minute one: pre-staging ramps, dual-height targets, seated spots, wide pathways, central water, clear role leads, and a booked indoor weather backup so every attendee participates seamlessly without having to ask for special favors.",
    guided: {
      prompt:
        "Inspect the Rec Fest Operations Blueprint (48 participants, 4 stations, 60 minutes). Which numerical check verifies that the schedule runs smoothly without crowding or overtime?",
      choices: [
        "24 participants per station across 4 rounds × 15 minutes with zero transition minutes needed",
        "12 participants per station across 4 rounds × 15 minutes plus 3 transitions × 4 minutes = 72 minutes",
        "12 participants per station across 4 rounds × 12 minutes (48 min) plus 3 transitions × 4 minutes (12 min) = 60 minutes exact",
      ],
      correct: 2,
      hint: "Multiply 4 rounds by 12 minutes and add 3 transition buffers of 4 minutes each, then verify 48 ÷ 4.",
    },
    practice: {
      prompt:
        "Why does pre-staging ramps, lightweight balls, and seated court options visibly at every station before guests arrive matter so much more than keeping adaptive gear locked in a closet 'in case someone asks'?",
      choices: [
        "Keeping gear locked in a closet saves organizers from walking to the storage room during cleanup",
        "Pre-staging normalizes universal choice for everyone, avoids putting guests on the spot, and eliminates mid-event delays",
        "Visible adaptive options are only useful when guests submit medical paperwork three weeks ahead",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each event-day logistics task to the assigned coordinator role in the blueprint.",
      pairs: [
        ["Confirming 36-inch clear lanes and sharing visual maps at arrival", "Check-In & Accessibility Welcome Desk"],
        ["Delivering a 1-minute spoken and visual cue demo at each rotation", "Station Lead"],
        ["Refilling central water jugs and monitoring first-aid supplies", "Hydration, First-Aid & Gear Floater"],
        ["Cueing 4-minute transitions with a gentle chime and color cards", "Transition Timekeeper"],
      ],
    },
    check: {
      prompt:
        "Eighteen hours before the outdoor Rec Fest, the forecast updates to widespread morning thunderstorms and lightning. Applying the contingency plan, what is the strongest organizer move?",
      choices: [
        "Activate the pre-reserved indoor multipurpose room backup right away and send the updated location notice to all participants",
        "Wait until guests stand in the wet parking lot at start time before deciding whether to cancel",
        "Keep stations outdoors under metal soccer goals so participants stay dry between lightning flashes",
      ],
      correct: 0,
    },
    reteach:
      "Check five pillars before launching any group event: clean rotation math (including real transition minutes), unmistakable coordinator roles, visibly pre-staged universal inclusion options (wide pathways, dual targets, quiet bench), central hydration and first-aid coverage, and a pre-arranged weather backup. When those five systems are ready before doors open, participants experience effortless belonging.",
    transfer: {
      setting: "Neighborhood multi-generational park field day",
      prompt:
        "Helping organize a Saturday park morning welcoming young kids, teens, and older adults (including mobility-aid users), which event design meets everyone's access needs proactively?",
      choices: [
        "Stage seated and standing targets on flat shaded paths with central water, clear role lanyards, and 5-minute transitions",
        "Build one steep-hill obstacle relay with zero shade chairs, no water refill table, and unassigned student volunteers",
        "Seat older adults and mobility-aid users off along the far grass sideline strictly as non-playing scorekeepers",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Evaluate three senior proposals for hosting a 60-minute school-wide inclusive games afternoon for 48 students. Which operational blueprint is truly ready to run?",
      choices: [
        "Proposal 1: Lists four popular game titles with no group-size math, no assigned roles, no water station, and adaptive gear locked away",
        "Proposal 2: Verifies 12/station (4×12 min + 3×4 min = 60 min), assigns all four roles, pre-stages ramps, stocks water, and books rain backup",
        "Proposal 3: Runs one 60-minute knockout bracket where half the participants get eliminated in five minutes with nothing else scheduled",
      ],
      correct: 1,
      rubric: {
        what: "planning an inclusive class or community activity event covering verified timing math, roles, universal access, safety, and contingencies",
        notYet:
          "Omits rotation/capacity math, leaves coordinator roles unassigned, or treats inclusion as an afterthought.",
        partly:
          "Plans engaging stations and basic helper roles yet overlooks transition buffers, pre-staged access gear, or weather/hydration logistics.",
        yes: "Delivers verified group/time math, clear coordinator roles, pre-staged universal design, hydration/safety support, and an actionable weather backup.",
      },
    },
  },

  "aivo.physical-education.12.teach-skill-peer": {
    materials:
      "three-step peer coaching card, two-angle demo checklist, external-cue prompt bank, and responsive progression/regression flowsheet",
    stimulus:
      "Three-Step Peer Coaching Progression Card (Model: Seated Overhead Pass or Hip-Hinge Lift)\n• Modeling & Cue Limit: Demonstrate smoothly from two clear angles (front + side) using at most 1–2 concise external cues ('Push hips back toward the wall' or 'Finish thumbs pointing down toward the target square') rather than a multi-minute anatomy lecture.\n• Structured Three-Step Progression:\n  - Step 1 (Unloaded / Close Foundation): Practice the isolated pattern slowly without load or distance pressure (e.g., dowel-on-back hip hinge or close 2 m stationary chest pass).\n  - Step 2 (Light Load / Moderate Distance): Advance to light resistance or 4 m pass distance only after observing ~5 controlled Step 1 repetitions.\n  - Step 3 (Contextual Application): Blend into a steady rhythmic set or moving partner pass while preserving the core cue.\n• Responsive Feedback Loop: Watch attempt -> affirm one specific strength -> offer ONE actionable tweak -> regress a step briefly if mechanics break down, or advance when steady.",
    teach:
      "Teaching a movement skill clearly to a peer is a benchmark of genuine senior-level understanding—and restraint matters just as much as technical knowledge. New learners get overloaded when a coach lists five errors and six muscle names all at once. Instead, show a calm two-angle demonstration paired with one or two memorable external cues, guide your peer through three logical steps from unloaded basics to contextual play, and stay responsive: watching their real attempt tells you whether to hold, step back briefly to Step 1 for clean control, or progress to Step 2.",
    guided: {
      prompt:
        "Teaching a peer a seated medicine-ball chest pass, Step 1 at 2 m went cleanly, yet at Step 2 (4 m distance) their elbows flare high and passes arc wildly off target. Following the Responsive Feedback Loop, what is your best coaching move?",
      choices: [
        "Increase to a heavier medicine ball and 7 m distance so your peer pushes harder through the awkward form",
        "Affirm their solid seated balance, step back briefly to 2.5–3 m, and give one crisp cue: 'Keep elbows tucked and finish thumbs down toward the target'",
        "Deliver a five-minute lecture naming every shoulder muscle while listing four separate mistakes simultaneously",
      ],
      correct: 1,
      hint: "Look at the Responsive Feedback Loop: affirm one strength, give ONE crisp cue, and regress slightly when form breaks down.",
    },
    practice: {
      prompt:
        "Why does a single external cue like 'Push your hips back toward the wall behind you' help a beginner peer learn more cleanly than a dense lecture naming six joints and muscles?",
      choices: [
        "One clear external image keeps working memory uncluttered so the learner can adjust smoothly on the very next repetition",
        "Beginners are incapable of learning any physical skills unless coaches remain completely silent",
        "External cues replace the need to demonstrate the movement or observe whether the peer stayed balanced",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Pair each peer-coaching action with the instructional step it belongs to on the card.",
      pairs: [
        ["Showing the motion slowly from front and side with two short cues", "Initial modeling"],
        ["Practicing an unloaded dowel hip-hinge or 2 m close pass first", "Step 1: Unloaded foundation"],
        ["Moving to light dumbbells or 4 m passes after five clean reps", "Step 2: Modest progression"],
        ["Naming one strength and giving one tweak after watching an attempt", "Responsive feedback loop"],
      ],
    },
    check: {
      prompt:
        "While coaching a peer through a hip-hinge pattern with a lightweight wooden dowel, what observable evidence tells you they are ready to advance from Step 1 to Step 2 (light dumbbells)?",
      choices: [
        "They look bored after one rushed repetition even though their lower back rounded sharply",
        "Two minutes passed on the wall clock regardless of how their spine aligned",
        "They complete roughly five consecutive controlled repetitions keeping a neutral spine and balanced base",
      ],
      correct: 2,
    },
    reteach:
      "Great peer teachers follow a simple rhythm: Show cleanly, Cue lightly, Step gradually, and Adapt after watching. Demonstrate from two angles with one or two plain-language cues, start at an easy unloaded Step 1, progress only after consistent control, and never hesitate to step half a notch back with encouragement if Step 2 gets messy.",
    transfer: {
      setting: "Helping a friend learn gym ergometer setup",
      prompt:
        "A friend asks you to show them basic seated rowing or arm-ergometer technique at a community rec center. Which coaching flow applies the three-step method respectfully?",
      choices: [
        "Set the damper to maximum level 10 right away and instruct them to pull intensely for twenty straight minutes",
        "Demo tall posture from the side, give one rhythm cue, begin at light resistance for two minutes, and adjust gently",
        "Hand them an advanced exercise-physiology manual to study alone while you walk away to another weight bench",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Review three peer-teaching plans written for coaching a beginner standing or seated badminton serve. Which plan demonstrates full mastery of demonstrations, cues, progressions, and responsive adjustment?",
      choices: [
        "Plan 1: Starts immediately in full-court scored matches and lists six separate mechanical errors after every single service fault",
        "Plan 2: Demonstrates one fast serve facing away from the peer, offers zero cues, and never pauses to observe their attempts",
        "Plan 3: Demos two angles with two crisp cues, builds close target -> service box -> live rally, and gives one tweak after watching",
      ],
      correct: 2,
      rubric: {
        what: "teaching a movement skill to a peer using clear demos, 1–2 concise cues, a three-step progression, and responsive adjustment",
        notYet:
          "Overloads the peer with multiple corrections, skips demonstrations, or pushes harder despite clear form breakdown.",
        partly:
          "Demonstrates clearly with a good cue yet uses a single static drill instead of adjusting across three progressive steps.",
        yes: "Pairs clear multi-angle demonstrations and 1–2 crisp cues with a logical three-step progression adjusted responsively after observing the peer.",
      },
    },
  },

  "aivo.physical-education.12.vet-information-sources": {
    materials:
      "four-source nutrition credibility audit, C-E-C-T vetting rubric card, credential-comparison sheet, and trusted-reference bookmark list",
    stimulus:
      "Nutrition Source Credibility Audit — Comparing Four Real-World Profiles\n• Source 1 — Registered Dietitian Nutritionist (RDN) Sports Fueling Brief (Academy of Nutrition and Dietetics): Written by credentialed RDNs; cites peer-reviewed human consensus statements; discloses funding; uses nuanced phrasing ('may support recovery alongside adequate carbohydrates and sleep'); sells no proprietary powders.\n• Source 2 — NIH Office of Dietary Supplements (ods.od.nih.gov) Fact Sheet: Public-health evidence synthesis reviewed by medical/nutrition scientists; notes proven benefits, safe upper limits, and gaps where human data remains weak; zero commercial sponsorship.\n• Source 3 — Viral Video ('Miracle Detox Greens'): Creator lists no accredited credential; relies on dramatic anecdotes and food-fear wording ('toxic everyday groceries'); promotes a 20% affiliate coupon for a $68/month powder.\n• Source 4 — Supplement Manufacturer Blog ('Clinical Breakthrough!'): Funded exclusively by the brand; cites one 8-subject preliminary pilot study without independent replication; promises guaranteed rapid transformation.\n• C-E-C-T Vetting Filter: Credentials (RDN, MD/DO, PhD in nutrition/exercise science) | Evidence quality (human consensus vs. anecdote/tiny pilot) | Conflict of interest (affiliate codes/brand funding) | Tone (nuanced & balanced vs. miracle/fear absolutes).",
    teach:
      "Every day after high school, ads and social feeds will pitch expensive powders, fear-based 'detoxes,' and dramatic nutrition claims with polished editing. Reliable nutrition literacy relies on a simple four-part screen—C-E-C-T: check verified Credentials (such as a Registered Dietitian Nutritionist, RDN, or public-health scientists), Evidence quality (peer-reviewed human consensus rather than one tiny pilot or personal story), Conflicts of interest (affiliate links or sole brand funding), and Tone (balanced science that states limitations instead of miracle guarantees or food shaming). Bookmarking two independent, non-commercial references gives you a dependable home base whenever new trends pop up.",
    guided: {
      prompt:
        "Applying the C-E-C-T Vetting Filter to the Four-Source Audit, which two nutrition references are worth bookmarking for ongoing adult use?",
      choices: [
        "Source 1 (RDN peer-reviewed consensus brief) and Source 2 (NIH Office of Dietary Supplements fact sheet)",
        "Source 3 (viral detox video with millions of views) and Source 4 (manufacturer-funded blog)",
        "Source 1 (RDN brief) paired with Source 3 (affiliate powder video) for equal commercial balance",
      ],
      correct: 0,
      hint: "Check which two profiles combine accredited credentials, human scientific consensus, zero product-sales conflict, and balanced tone.",
    },
    practice: {
      prompt:
        "Despite having two million views, what cluster of red flags makes Source 3 ('Miracle Detox Greens') unreliable as a personal nutrition guide?",
      choices: [
        "It uses calm scientific caution and links directly to public-health safety upper-limit tables",
        "It combines unverified credentials, anecdote and food-fear claims, and direct financial profit from a 20% affiliate powder code",
        "It openly admits where human nutrition research still lacks strong long-term evidence",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each source clue to the credibility signal it represents under the C-E-C-T filter.",
      pairs: [
        ["Written by an RDN citing systematic peer-reviewed human reviews", "Strong credential and evidence signal"],
        ["20% affiliate discount link paired with 'miracle detox' promises", "Commercial conflict and hype red flag"],
        ["Lists established benefits alongside safe limits and research gaps", "Transparent scientific balance"],
        ["Funded solely by a supplement maker citing one 8-person pilot", "Sponsorship bias and weak evidence"],
      ],
    },
    check: {
      prompt:
        "Why does seeing the general word 'nutritionist' in a social-media bio fail to carry the same verification as Registered Dietitian Nutritionist (RDN)?",
      choices: [
        "Because Registered Dietitians are legally restricted from discussing everyday sports hydration or grocery meals",
        "Because popular online influencers earn clinical credentials automatically after reaching one million followers",
        "Because RDN requires an accredited degree, clinical training, and licensing exam, while 'nutritionist' is often unregulated",
      ],
      correct: 2,
    },
    reteach:
      "Popularity, polished video graphics, and confident tone never prove scientific accuracy. Before buying a supplement or reshaping how you eat, run the 60-second C-E-C-T check: Who holds accredited credentials? Is there peer-reviewed human consensus? Is the author earning commission or brand sponsorship? Does the tone stay nuanced rather than selling miracles or fear? Keeping two non-commercial references—like the NIH Office of Dietary Supplements and an RDN consensus hub—bookmarked saves both money and stress.",
    transfer: {
      setting: "Evaluating a gym-lobby supplement ad",
      prompt:
        "A workout partner forwards a flashy post claiming a $60 electrolyte powder 'eliminates all muscle fatigue overnight,' backed by one brand-funded infographic and a promo code. How should you evaluate the claim before buying?",
      choices: [
        "Subscribe for three months immediately because the brand infographic displays colorful laboratory beaker icons",
        "Dismiss all evidence-based hydration guidance as fake and stop drinking water completely during long sessions",
        "Flag the brand funding, promo code, and miracle wording, then verify hydration facts on an NIH or RDN guide",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Compare three strategies college freshmen use when researching everyday fueling and hydration questions. Which workflow demonstrates strong lifelong nutrition-information vetting?",
      choices: [
        "Strategy 1: Follows whichever trending short clip has the highest like count and purchases every linked sponsor powder",
        "Strategy 2: Checks credentials, evidence, conflicts, and tone, then relies on two bookmarked non-commercial RDN/NIH guides",
        "Strategy 3: Trusts any commercial blog that calls everyday grocery staples 'toxic' and guarantees dramatic overnight results",
      ],
      correct: 1,
      rubric: {
        what: "evaluating nutrition information sources for credentials, evidence quality, conflicts of interest, and selecting reliable references",
        notYet:
          "Relies on follower counts, anecdotes, or sponsored product claims without checking credentials or conflicts of interest.",
        partly:
          "Spots an obvious affiliate-link sales pitch accurately yet overlooks credential checks or omits selecting reliable ongoing references.",
        yes: "Applies credential, evidence, conflict-of-interest, and tone checks consistently and selects two verified non-commercial references to keep using.",
      },
    },
  },
};
