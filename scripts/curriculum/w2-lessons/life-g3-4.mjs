/**
 * K12-9 Wave 2 skill lessons: Life Skills (Grades 3–4, Compass).
 *
 * Covers all 40 Grade 3 (20) and Grade 4 (20) life-skills objectives across
 * self-advocacy, everyday sequencing, daily living, safety, community access,
 * consumer money skills, and digital citizenship with age-respectful upper-
 * elementary scenarios (never babyish, never speed-scored, honoring AAC, sign,
 * text, speech, and adaptive participation).
 */

export const lessons = {
  // ===========================================================================
  // GRADE 3 (20 skills)
  // Key balance target: { 0: 34, 1: 33, 2: 33 }
  // ===========================================================================

  "aivo.life.3.ask-for-more-time": {
    materials:
      "pace-request cue cards, AAC message strip, dry-erase board, and a sample classroom direction sheet",
    teach:
      "When spoken directions move by before you catch every detail, asking to adjust the pace keeps you independent and accurate. A strong pace request names exactly what would help—such as repeating step two, showing the step on a board, or giving an extra minute before moving on—and can be shared with speech, sign, a cue card, or an AAC button. Right after the speaker clarifies, confirm the step back by pointing, gesturing, or restating the key action so you both know you are ready.",
    guided: {
      prompt:
        "During a science lab briefing, Ms. Cho explains three supply steps quickly and Jordan misses where the graduated cylinders belong. Which request clearly asks to adjust the pace and helps Jordan confirm the step?",
      choices: [
        "Ask Ms. Cho to repeat the cylinder step slowly and then point to the blue shelf to confirm",
        "Guess that the cylinders go near the sink and hope someone fixes them later",
        "Say the whole science lesson is impossible and leave the lab table",
      ],
      correct: 0,
      hint: "Pick the response that names the exact missed part and checks understanding right after.",
    },
    practice: {
      prompt:
        "While demonstrating a paper-bridge challenge, the club leader speaks rapidly through the folding steps and Talia loses track of the second fold. What is Talia's clearest next move?",
      choices: [
        "Fold the paper into small triangles without checking what the rule required",
        "Tap her AAC 'Please show that step again' button, watch the fold, and mirror the crease to verify",
        "Wait silently until cleanup begins and fold nothing during the activity",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each classroom situation where directions move too briskly to the pace request that solves it.",
      pairs: [
        [
          "You did not catch the page number the teacher announced",
          "Ask the teacher to repeat the number and point to that page",
        ],
        [
          "Long spoken wording made a two-part rule confusing",
          "Request a shorter rephrase with one action at a time",
        ],
        [
          "The class is shifting to writing while you are still copying the chart",
          "Hold up a 'Two more minutes, please' card before moving on",
        ],
        [
          "The coach just clarified where to place the beanbag cones",
          "Confirm the clarified location before setting down the cones",
        ],
      ],
    },
    check: {
      prompt:
        "After Mateo uses a gesture card asking his art teacher to rephrase the clay-glaze directions, the teacher says, 'Brush two thin coats on the outside only.' Why should Mateo confirm that clarified rule before starting?",
      choices: [
        "Because art teachers always change the glaze color right after rephrasing",
        "So he can skip brushing the outside and glaze the bottom rim instead",
        "To verify he understood the exact instruction before applying glaze to the bowl",
      ],
      correct: 2,
    },
    reteach:
      "Speaking up about pace is a practical skill adults use at meetings and workshops every day. Keep a three-option card or AAC folder ready: 'Repeat that part,' 'Say it a shorter way,' and 'Pause a moment.' Whenever a direction blurs together, pick the matching phrase, listen or look at the clarified step, and give a quick check-back like 'Put folders in the green bin, right?' before you start.",
    transfer: {
      setting: "Community pottery workshop",
      prompt:
        "At a Saturday neighborhood pottery class, the instructor lists four glaze-station rules without pausing, and Priya misses which brush goes in the rinse jar. How can she handle the moment effectively?",
      choices: [
        "Politely ask the instructor to repeat the brush rule and hold up the matching brush to check",
        "Drop every brush into the sink water even though only one jar is for rinsing",
        "Trade stations with another participant without mentioning what was missed",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Mr. Alvarez rapidly gives instructions for rotating library books, and Devin misses which bin holds damaged covers. Which response shows complete pace self-advocacy?",
      choices: [
        "Hide the torn book at the bottom of the regular shelf so no one asks about it",
        "Ask Mr. Alvarez to pause and rephrase the damaged-book step, then confirm by pointing to the yellow repair bin",
        "Tell a neighbor the instructions were unfair without asking Mr. Alvarez to clarify",
      ],
      correct: 1,
      rubric: {
        what: "Request a pace adjustment and confirm the clarified instruction",
        notYet:
          "Continues guessing after missing a fast-moving direction or withdraws without signaling a need for repetition, rephrasing, or pause.",
        partly:
          "Signals that an instruction moved too quickly using speech, card, or AAC, with a prompt needed to name the specific help or confirm the clarified step.",
        yes: "Independently requests a specific repeat, rephrase, or pause through an accessible mode and confirms the clarified instruction before acting.",
      },
    },
  },

  "aivo.life.3.before-after-timeline": {
    materials:
      "Velcro school-day schedule strip, anchor-event badge, movable activity cards, and a sample daily timetable",
    stimulus:
      "School-Day Timeline Anchor Strip: [Morning Meeting] -> [Reading] -> [LUNCH — Center Anchor] -> [Science] -> [Art] -> [Dismissal]. Left side = Before Lunch; Right side = After Lunch.",
    teach:
      "A daily timeline becomes much easier to read when you pick one steady anchor event in the middle of the day, such as Lunch or Recess. Events that happen earlier belong to the left of your anchor, and events that happen later belong to the right. Whenever a special assembly or rainy-day notice changes the timetable, compare your strip card by card against the updated schedule so you move any shifted activity to its true side.",
    guided: {
      prompt:
        "Using Lunch as the center anchor on the timeline strip, Reading happens earlier in the morning and Science happens later in the afternoon. Where do both cards belong?",
      choices: [
        "Place both Reading and Science to the right of Lunch so they stay grouped together",
        "Place Science to the left of Lunch and Reading to the right of Lunch",
        "Place Reading to the left of Lunch (before) and Science to the right of Lunch (after)",
      ],
      correct: 2,
      hint: "Earlier events sit on the before (left) side of the center anchor, and later events sit on the after (right) side.",
    },
    practice: {
      prompt:
        "On Thursday, a posted notice moves Art from 1:45 p.m. to 10:30 a.m. while Lunch stays at 12:00 p.m. How should you update the timeline strip?",
      choices: [
        "Shift Art from the right side of Lunch to the left side of Lunch to match the new morning time",
        "Leave Art after Lunch because it is usually an afternoon class",
        "Remove the Lunch anchor card completely so every class sits in one pile",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each school activity on the schedule (Lunch is at 12:00 p.m.) to its position relative to the Lunch anchor.",
      pairs: [
        ["Morning Meeting at 8:35 a.m.", "Before Lunch (left of anchor)"],
        ["Math workshop at 10:15 a.m.", "Before Lunch (left of anchor)"],
        ["Library checkout at 1:10 p.m.", "After Lunch (right of anchor)"],
        ["Bus dismissal at 3:05 p.m.", "After Lunch (right of anchor)"],
      ],
    },
    check: {
      prompt:
        "Hannah sets Recess (11:15 a.m.) as her anchor card, puts Spelling (9:30 a.m.) before Recess, and puts Music (2:00 p.m.) after Recess. Then the teacher announces Music is swapping into the 10:15 a.m. slot today. Which strip accurately reflects the updated schedule?",
      choices: [
        "Spelling -> Recess -> Music",
        "Music -> Recess -> Spelling",
        "Spelling -> Music -> Recess",
      ],
      correct: 2,
    },
    reteach:
      "Think of your anchor event like a bridge across the middle of the school day. Touch the bridge card first—for example, Lunch—and ask two calm questions for each remaining card: 'Does this happen before we eat, or after we eat?' If a morning announcement changes the order, lay the printed daily schedule right above your strip and slide only the moved card across the bridge.",
    transfer: {
      setting: "Saturday recreation center schedule",
      prompt:
        "At a Saturday youth center, Noon Picnic is the middle anchor. Clay Studio runs at 10:00 a.m. and Soccer Skills runs at 1:30 p.m., until rain pushes Clay Studio to 2:30 p.m. What order should appear on the updated timeline?",
      choices: [
        "Clay Studio -> Noon Picnic -> Soccer Skills",
        "Noon Picnic -> Soccer Skills -> Clay Studio",
        "Soccer Skills -> Noon Picnic -> Clay Studio",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Using 12:15 p.m. Lunch as the anchor, a student placed Writing (9:45 a.m.) before Lunch and Garden Club (1:30 p.m.) after Lunch. A field-day flyer moves Garden Club to 11:00 a.m. Which timeline update demonstrates accurate checking?",
      choices: [
        "Move Garden Club to the before-Lunch side right after Writing, keeping Lunch after both morning events",
        "Move Lunch to the very end of the day after Dismissal so Garden Club does not move",
        "Keep Garden Club on the after-Lunch side because the usual strip already has it there",
      ],
      correct: 0,
      rubric: {
        what: "Anchor a day timeline, place events before or after it, and verify a schedule change",
        notYet:
          "Places daily events without referring to the anchor event or keeps the old card order after viewing a schedule change.",
        partly:
          "Places morning and afternoon events relative to an anchor with guidance, needing a cue to shift a card when the posted schedule changes.",
        yes: "Independently selects an anchor event, places other activities accurately before or after it, and updates the strip when comparing against a changed schedule.",
      },
    },
  },

  "aivo.life.3.checklist-class-job": {
    materials:
      "laminated classroom job checklist card, dry-erase marker, finished-station reference photo, and check-off clips",
    stimulus:
      "Classroom Job Card — Supply Table Crew: [ ] 1. Snap caps on all markers and place them in the blue caddy. [ ] 2. Stack clipboards neatly on the left shelf. [ ] 3. Wipe the tabletop dry and hang the cloth on the hook.",
    teach:
      "A job checklist turns a multi-step classroom responsibility into clear actions you can run on your own without waiting for an adult reminder. Read or review step one, finish that action, and check it off before starting step two. When all three boxes look checked, pause for a final end-state scan—compare the real table or cart against the card and reference photo so you can spot and repair any missed detail yourself.",
    guided: {
      prompt:
        "Marcus is Supply Table Crew today. He snaps all marker caps into the blue caddy and stacks the clipboards on the left shelf, then looks at his job card before sitting down. What should he check and do next?",
      choices: [
        "Put the job card away because two of the three steps are already neat",
        "Notice box 3 is still unchecked, wipe the tabletop dry, hang the cloth on the hook, and check off box 3",
        "Take the clipboards back off the shelf and recount them twice",
      ],
      correct: 1,
      hint: "Compare every line on the Supply Table Crew card against what Marcus has completed so far.",
    },
    practice: {
      prompt:
        "Sofia finishes her three-step Library Cart job—sort picture books, line up chapter books, and park the cart by the door. During her end-state inspection, she spots two chapter books still lying flat on the reading rug. What finishes the job independently?",
      choices: [
        "Leave the two books on the rug because she already marked her card done",
        "Ask the teacher to walk over and tell her what to do with the rug",
        "Return those two books to the chapter-book shelf on the cart and confirm the station matches the ready photo",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each moment during a multi-step classroom job to the independent checklist habit that fits.",
      pairs: [
        [
          "Starting the job without waiting for a verbal reminder",
          "Pick up the laminated job card and read step 1",
        ],
        [
          "Finishing step 2 of a three-action station routine",
          "Check off box 2 before moving to box 3",
        ],
        [
          "Spotting a stray glue stick during the final area scan",
          "Fix the missed item so the area matches the end-state card",
        ],
        [
          "Wanting to be sure every step looks right",
          "Compare the finished workspace to the ready reference photo",
        ],
      ],
    },
    check: {
      prompt:
        "Elena directs her partner through the three-step Science Tray job using her AAC job card: close sample jars, place magnifying lenses in the green box, and slide trays onto shelf B. At the end, one jar lid sits crooked beside the tray. Which action resolves the missed step?",
      choices: [
        "Slide the tray into shelf B anyway so the open jar stays out of sight",
        "Point to step 1 on the card, have the lid closed tightly on the jar, and recheck the tray",
        "Erase the entire job card and switch to a different classroom job",
      ],
      correct: 1,
    },
    reteach:
      "Using a checklist is like being the captain of your own launchpad. Clip a sliding marker or dry-erase pen right onto the job card so your hand moves down one box at a time. After box three, play 'spot the difference' for ten calm seconds between the real station and the ready photo; if one item is out of place, fix it right then and give your card a proud final check.",
    transfer: {
      setting: "After-school robotics supply closet",
      prompt:
        "At robotics club, the cleanup card lists three steps: power off tablets, plug chargers into the strip, and latch the wheel bins. When Owen checks the final shelf, one tablet screen is still glowing. What is Owen's best next step?",
      choices: [
        "Close the closet door quickly so the glowing screen will not bother anyone",
        "Unplug every charger on the strip and leave the tablets on the worktable",
        "Turn off the glowing tablet, confirm it is plugged in, and verify all three card steps are complete",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Nadia completes the Art Sink job card: rinse paintbrushes, place brushes bristle-up in the cup, and wipe splashes around the faucet. Checking the end state, she sees one brush resting bristle-down in the cup. Which choice demonstrates full checklist mastery?",
      choices: [
        "Flip the misplaced brush bristle-up to match step 2, scan the sink once more, and return the checked card",
        "Wait at the sink until an adult notices the upside-down brush and fixes it",
        "Take all brushes out of the cup and pile them on a paper towel instead",
      ],
      correct: 0,
      rubric: {
        what: "Complete a three-step class job from a checklist and resolve a missed step",
        notYet:
          "Waits for adult prompts between job steps or leaves an incomplete end-state detail untouched after finishing.",
        partly:
          "Follows the checklist through most actions independently, needing one cue to inspect the end state or fix a missed step.",
        yes: "Independently follows or directs all checklist steps, checks the finished area against the card, and resolves any missed step.",
      },
    },
  },

  "aivo.life.3.describe-what-helps": {
    materials:
      "classroom support picture-and-word cards, activity-to-tool matching mat, and AAC communication board",
    teach:
      "Every learner has tools and environmental adjustments that make schoolwork smoother—like noise-reducing headphones during noisy group work, a reading ruler to hold your line, a seat closer to the board, or a planned movement break between long writing pages. Telling a teacher what helps works best when you pair two concrete pieces: the classroom activity and the exact support that makes that task easier. You can share that connection out loud, in a short note, with a picture card, or on an AAC device.",
    guided: {
      prompt:
        "During independent silent reading, hallway chatter near the classroom door pulls Leo's eyes off his book. How can Leo clearly explain a helpful support to his teacher?",
      choices: [
        "Say reading is boring and ask to skip independent reading every day",
        "Tell the teacher that noise-reducing headphones or a seat away from the door helps him focus during reading",
        "Ask for a box of colored pencils even though the task is reading a chapter book",
      ],
      correct: 1,
      hint: "Match the support directly to the distraction happening during independent reading.",
    },
    practice: {
      prompt:
        "When copying math word problems from the front board, Amara often loses her place between lines of text. Which message links a specific support to that classroom task?",
      choices: [
        "Asking for a printed copy at her desk or a line-tracking strip so she keeps her place while reading math problems",
        "Asking to turn off the classroom lights during lunch period",
        "Telling a classmate that math boards are always too small without telling the teacher",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each classroom activity challenge to the learning support that directly helps.",
      pairs: [
        [
          "Losing your spot while reading dense paragraphs",
          "Use a colored line-tracking strip under each sentence",
        ],
        [
          "Feeling overwhelmed by loud partner-discussion noise",
          "Wear noise-reducing headphones or move to a quiet carrel",
        ],
        [
          "Feeling restless halfway through a long writing block",
          "Take a planned two-minute stretch break at the midpoint",
        ],
        [
          "Struggling to see small charts from the back row",
          "Request seating near the front display board",
        ],
      ],
    },
    check: {
      prompt:
        "Caleb taps two symbols on his AAC board—'Math Quiz' and 'Visual Timer'—and adds 'helps me pace each page.' Why is this a strong way to tell his teacher what helps him learn?",
      choices: [
        "It asks the teacher to solve the math questions for him",
        "It connects a concrete classroom activity to one specific tool and explains the benefit",
        "It tells the teacher to give a shorter quiz with fewer topics",
      ],
      correct: 1,
    },
    reteach:
      "You can build a clear support message with a simple two-box sentence frame: 'During [activity], [support tool] helps me [what it makes easier].' For example, 'During group writing, a quiet corner helps me hear my own ideas.' Practice picking one activity card and one tool card before class starts so you feel confident sharing your plan with speech, writing, or AAC.",
    transfer: {
      setting: "Music classroom ensemble practice",
      prompt:
        "In music class, bright fluorescent lights right above the risers give Sam a headache while reading sheet music. How can Sam communicate a helpful adjustment to the music teacher?",
      choices: [
        "Leave the music room without telling anyone why",
        "Ask to trade instruments every five minutes during rehearsal",
        "Explain that standing on the shaded side of the risers or wearing a brimmed visor helps him read the music comfortably",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Keiko finds it hard to organize three paragraphs during social-studies writing unless she sees the parts visually. Which request to her teacher best links a learning tool to the task?",
      choices: [
        "Explain that using a three-box graphic organizer during social-studies writing helps her plan each paragraph clearly",
        "Ask for a basketball break whenever social-studies notes are passed out",
        "Say she needs help with everything in school without naming an activity or tool",
      ],
      correct: 0,
      rubric: {
        what: "Connect a familiar classroom activity to a helpful learning support",
        notYet:
          "Names a general frustration or picks a support unrelated to the classroom task without showing how it helps.",
        partly:
          "Identifies a helpful classroom support when shown options, with a prompt needed to tie it to a specific activity.",
        yes: "Independently pairs a familiar classroom activity with an appropriate support and explains or signals how that tool helps.",
      },
    },
  },

  "aivo.life.3.family-emergency-plan": {
    materials:
      "fictional laminated emergency plan card, AAC safety-plan page, and neighborhood landmark map",
    stimulus:
      "Sample Fictional Family Plan Card (Rivera Household): Outdoor Meeting Spot: Blue Corner Bench across Maple Lane; Primary Trusted Contact: Aunt Nadia Rivera; Backup Trusted Contact: Neighbor Mr. Ben Okafor; Keep this card in the front backpack pocket or AAC 'Safety Plan' page.",
    teach:
      "A family emergency plan helps everyone know two essential facts if a fire drill, storm, or sudden evacuation separates your household: where to meet and who to contact. Your job as a third grader is knowing how to locate your own role on your approved plan card—the agreed meeting landmark and the names of your trusted contacts—using a wallet card, backpack tag, or AAC display. Always practice with fictional examples in class and keep real home addresses and phone numbers private except with trusted adults.",
    guided: {
      prompt:
        "Looking at the sample Rivera Household plan card, where should a child go if everyone needs to leave the house quickly during a smoke-alarm drill?",
      choices: [
        "Walk to the Blue Corner Bench across Maple Lane, the listed outdoor meeting spot",
        "Go inside a neighbor's backyard three blocks away without checking the plan",
        "Wait inside the hallway closet until the alarm stops sounding",
      ],
      correct: 0,
      hint: "Check the 'Outdoor Meeting Spot' line on the sample plan card.",
    },
    practice: {
      prompt:
        "In a practice drill using the Rivera plan card, Aunt Nadia Rivera cannot answer right away. Who does the card list as the backup trusted contact?",
      choices: [
        "Any friendly person walking a dog on Maple Lane",
        "A classmate from across town who is not listed on the plan",
        "Neighbor Mr. Ben Okafor",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each part of a family emergency plan card to the job it performs during an unexpected event.",
      pairs: [
        [
          "Outdoor meeting spot (such as the corner bench)",
          "Gives everyone one safe place to reunite outside",
        ],
        [
          "Primary trusted contact",
          "First adult to notify or meet if caregivers are delayed",
        ],
        [
          "Backup trusted contact",
          "Second approved helper if the first contact is unreachable",
        ],
        [
          "Private backpack pocket or AAC Safety page",
          "Keeps plan details handy while protecting private information",
        ],
      ],
    },
    check: {
      prompt:
        "During a classroom safety rehearsal, a student wants to practice finding their meeting spot and contact without broadcasting private home information to the whole room. What is the safest way to rehearse?",
      choices: [
        "Use a fictional plan card or quietly show the private approved card only to the teacher",
        "Write their real home address and family phone numbers on the hallway bulletin board",
        "Skip practicing emergency plans so nobody ever sees a plan card",
      ],
      correct: 0,
    },
    reteach:
      "Remember the two big questions on every family plan card: 'Where do we meet?' and 'Who do we contact?' Highlight the meeting spot in green and the trusted contacts in blue on your practice card or AAC safety screen. Rehearsing how to open that card calmly—without having to memorize every digit from scratch—means you can show a firefighter, teacher, or officer exactly what they need.",
    transfer: {
      setting: "Community park picnic reunion plan",
      prompt:
        "Before a busy Saturday festival at Cedar Park, Mateo's caregivers fill out an outing plan card listing the Red Information Gazebo as the meeting spot and Grandma Elena as the backup contact. If Mateo gets separated near the music tent, what should he check on his card first?",
      choices: [
        "Wander toward the parking lot to look for the family car alone",
        "Check the card for a snack-stand coupon before asking anyone for help",
        "Locate the Red Information Gazebo meeting spot and ask a uniformed park helper to help contact his caregivers or Grandma Elena",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Using a fictional household plan card that lists 'Oak Tree by the North Gate' as the meeting spot and 'Uncle Samir Patel' as the trusted contact, which response shows readiness to use an emergency plan?",
      choices: [
        "Say any tree near the building works fine and no contact name is needed",
        "Point to 'Oak Tree by the North Gate' as the meeting place and 'Uncle Samir Patel' as the trusted contact on the card or AAC display",
        "Share a friend's unverified phone number instead of checking the approved card",
      ],
      correct: 1,
      rubric: {
        what: "Locate the meeting spot and trusted contact on an emergency plan card",
        notYet:
          "Guesses an unapproved place or helper rather than checking the plan card or AAC safety display.",
        partly:
          "Identifies either the meeting spot or the trusted contact on the card, needing a prompt to locate the second detail.",
        yes: "Independently locates both the designated meeting spot and trusted contact on an approved or fictional plan card or AAC display.",
      },
    },
  },

  "aivo.life.3.get-help-popups": {
    materials:
      "offline mock tablet screen cards, red 'Hands Off & Show an Adult' reminder sticker, and AAC help icon",
    teach:
      "Unexpected pop-ups, blinking prize banners, sudden download boxes, or alarming warning messages on a screen are designed to make people tap without thinking. The safest habit is Pause, Hands Off, and Show an Adult: leave the message untouched—do not tap 'OK,' 'Download,' or even a suspicious 'Close' button inside the banner—and bring the device or point to the screen for a teacher or caregiver. You are never in trouble when a surprise screen appears; handing it off right away protects both you and the device.",
    guided: {
      prompt:
        "While researching ocean turtles on a school tablet, a flashing red box suddenly covers the article saying, 'VIRUS FOUND! Tap HERE to clean now!' What should Devon do?",
      choices: [
        "Tap the flashing red button immediately so the warning disappears",
        "Tap 'Download Cleaner' and keep searching for turtle photos",
        "Take his hands off the screen without tapping the box and show the tablet to his teacher",
      ],
      correct: 2,
      hint: "Leave unexpected warning pop-ups unactivated and hand off the screen to a trusted adult.",
    },
    practice: {
      prompt:
        "During math practice on a laptop, a gray box slides up asking to install an unknown file named 'BonusGameSetup.exe' that Nora never requested. Which action keeps the device safe?",
      choices: [
        "Tap 'Install' to see whether the game is fun for indoor recess",
        "Leave the download prompt untouched and raise her hand or tap her AAC help button so an adult checks it",
        "Unplug the classroom router so every student loses internet access",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each on-screen event to whether you can keep working normally or must pause and hand off to an adult.",
      pairs: [
        [
          "Flashing 'You won a free tablet—enter your name' pop-up",
          "Stop without tapping and show a trusted adult",
        ],
        [
          "Unexpected file download window you did not ask for",
          "Stop without tapping and show a trusted adult",
        ],
        [
          "Scary image or confusing error code freezing the page",
          "Stop without tapping and show a trusted adult",
        ],
        [
          "Normal 'Next Page' arrow inside the assigned class reader",
          "Safe to continue with your assigned activity",
        ],
      ],
    },
    check: {
      prompt:
        "Why is it better to show a confusing pop-up directly to an adult instead of tapping buttons inside the pop-up to make it go away?",
      choices: [
        "Some fake buttons inside pop-ups trigger unwanted downloads or open unsafe pages even when labeled 'Cancel'",
        "Adults enjoy reading every advertisement that appears on school tablets",
        "Tapping a pop-up always erases the classroom Wi-Fi password",
      ],
      correct: 0,
    },
    reteach:
      "Think of a surprise pop-up like a wet-paint sign—look with your eyes, keep your fingers off, and call over an adult helper. If a screen feels scary or startling, you can gently place the tablet face-down on your desk or turn away while signaling your teacher with a hand raise, card, or AAC 'Screen Help' button. Handing off the screen lets the adult close it safely and inspect where it came from.",
    transfer: {
      setting: "Public library research computer",
      prompt:
        "At the public library computer, an audio-book page suddenly redirects to a loud blinking box claiming 'Account Locked—Click Now!' How should Maya handle the screen?",
      choices: [
        "Click the blinking link to unlock the library's computer herself",
        "Keep her hands off the mouse and walk over to alert the librarian or her caregiver",
        "Type her full name into the box to prove she is a library visitor",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "While opening a spelling game, an unexpected error message and a bright green 'Free Download' box appear side by side. Which response shows safe digital handoff?",
      choices: [
        "Tap the green button because green usually means safe to click",
        "Restart the game five times without telling anyone about the error",
        "Leave both boxes unactivated and point out the screen or send a screenshot to the designated adult",
      ],
      correct: 2,
      rubric: {
        what: "Leave unexpected pop-ups, errors, or alarming screens unactivated and get adult help",
        notYet:
          "Taps inside an unexpected download, warning, or alarming pop-up before checking with an adult.",
        partly:
          "Pauses when an alarming screen appears, needing a reminder not to tap buttons inside the box while alerting an adult.",
        yes: "Independently stops without activating an unexpected pop-up, download, or alarming message and shows it to a designated adult via pointing, screenshot, speech, or AAC.",
      },
    },
  },

  "aivo.life.3.grocery-picture-list": {
    materials:
      "three-item picture-and-word grocery list card, dry-erase check marker, mock aisle labels, and a small hand basket",
    stimulus:
      "Sample 3-Item Market List: [ ] Whole-Wheat Crackers (Aisle 3 — Dry Goods), [ ] Crisp Green Pears (Produce), [ ] Plain Yogurt Tub (Dairy). Routine: Match product -> Place in basket -> Check off the box.",
    teach:
      "Shopping smoothly from a short list takes three steady habits: read or match the exact item on your list, place that matching product carefully into your basket, and mark it off immediately before walking to the next aisle. Checking off each item as soon as it lands in the cart prevents grabbing duplicates or reaching checkout missing one of your three items. If two packages look similar—like plain yogurt versus strawberry yogurt—compare the words and picture clues closely before deciding.",
    guided: {
      prompt:
        "Using the sample 3-item market list, Elijah finds Whole-Wheat Crackers in Aisle 3 and puts the box in his basket. What should he do before heading to Produce?",
      choices: [
        "Check off Whole-Wheat Crackers on his list so he knows two items still remain",
        "Throw the list away because he remembers the first item already",
        "Put a second box of crackers in the basket just in case",
      ],
      correct: 0,
      hint: "Mark each item right after placing it in the basket so your list stays accurate.",
    },
    practice: {
      prompt:
        "In the dairy section, Aria's picture-and-word list calls for 'Plain Yogurt Tub.' On the shelf she sees a tub of vanilla yogurt, a four-pack of fruit cups, and a tub labeled 'Plain Yogurt.' Which action matches her list?",
      choices: [
        "Pick the vanilla yogurt tub because the container is the same size",
        "Grab the fruit cups because they sit on the top shelf",
        "Select the tub labeled 'Plain Yogurt,' place it in the basket, and mark it found on her list",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each product on a grocery list to the store section where you should look for it.",
      pairs: [
        ["Crisp green pears and bananas", "Produce section"],
        ["Plain yogurt tub and milk carton", "Dairy refrigerated case"],
        ["Whole-wheat crackers and rolled oats", "Dry-goods packaged aisle"],
        ["Frozen peas", "Freezer section"],
      ],
    },
    check: {
      prompt:
        "Benny has put Whole-Wheat Crackers and Crisp Green Pears into his basket, and both have checkmarks on his three-item list. One box—Plain Yogurt Tub—is still blank. What does his checked list tell him?",
      choices: [
        "He already has everything on the list and can head to checkout now",
        "He still needs to pick up Plain Yogurt Tub from Dairy before checking out",
        "He should put the green pears back on the shelf and start over",
      ],
      correct: 1,
    },
    reteach:
      "Picture your shopping list as a three-box scoreboard: Find -> Basket -> Check! Keep a pencil or clip slider right beside the list so you never have to guess from memory what is already inside the cart. Before walking toward the register, run your finger down all three boxes—three checkmarks mean your basket matches your list.",
    transfer: {
      setting: "School art-supply closet restock",
      prompt:
        "Ms. Lin gives Tariq a three-item photo list to gather from the school supply shelves: glue sticks, wide masking tape, and yellow construction paper. He places glue sticks and yellow paper in his bin and checks both boxes. What should he check next?",
      choices: [
        "Bring the bin straight back because two supplies are probably enough",
        "Spot the unchecked wide masking tape box, find it on the shelf, place it in the bin, and check it off",
        "Take extra blue paper instead of checking the remaining box",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "On a three-item mock grocery run for Oats, Red Apples, and Canned Black Beans, Chloe has oats and black beans checked off in her basket, while Red Apples remains unchecked. Which final sequence shows accurate list tracking?",
      choices: [
        "Locate Red Apples in Produce, place them carefully in the basket, mark the third box checked, and confirm all three items match",
        "Pick green grapes instead without checking the list and head to the checkout belt",
        "Check off Red Apples while still in Aisle 4 and plan to remember them later",
      ],
      correct: 0,
      rubric: {
        what: "Match three list items to store products and track completion accurately",
        notYet:
          "Selects mismatched items or leaves list items unchecked so the basket count does not match the list.",
        partly:
          "Matches and places list items with support, needing a reminder to mark off items or verify the remaining unchecked box.",
        yes: "Independently matches all three products to the picture or word list, places them in the basket, and marks each found to verify completion.",
      },
    },
  },

  "aivo.life.3.handle-sharp-tools": {
    materials:
      "blunt practice safety scissors, dull plastic kitchen spreader, cutting-mat guide, and tool-handoff cue cards",
    teach:
      "Safe tool handling is all about controlling where the working edge or blade points during three moments: carrying, cutting, and passing. When walking with scissors or a kitchen tool, close the blades, wrap your fingers around the closed blades or sheath according to classroom rules, and keep the point aimed straight down at the floor. While cutting paper or soft food, steer the motion away from your body and fingers, and when handing a tool to a partner, keep it closed and offer the handle first.",
    guided: {
      prompt:
        "Lucas needs to carry a pair of scissors from the supply bin back to his project table. How should he carry them safely?",
      choices: [
        "Hold them open by the handles with the blades pointing straight ahead",
        "Keep the blades closed, grip securely around the closed blades, and walk with the point facing down",
        "Tuck the open scissors under his arm while balancing a stack of notebooks",
      ],
      correct: 1,
      hint: "Keep blades closed and aimed downward toward the floor whenever moving across a room.",
    },
    practice: {
      prompt:
        "Maya is using a dull butter knife to slice a soft banana on a cutting board during cooking lab. Where should her helper hand and the blade motion be positioned?",
      choices: [
        "Slide the blade toward her chest while holding the banana in midair",
        "Lay the knife sideways across her fingers to steady the banana",
        "Rest the banana flat on the board, tuck her helper fingers back, and press downward and away from her body",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each tool-handling situation to the safety rule that keeps everyone protected.",
      pairs: [
        [
          "Walking across the room with scissors",
          "Blades closed, tip pointing downward toward the floor",
        ],
        [
          "Handing scissors or a spreader to a classmate",
          "Offer the handle first while keeping the blade closed",
        ],
        [
          "Trimming cardstock along a marked line",
          "Keep helper fingers clear and cut away from your body",
        ],
        [
          "Finishing with a tool at a shared table",
          "Close or sheath the tool and place it flat away from the table edge",
        ],
      ],
    },
    check: {
      prompt:
        "Zoe asks to borrow Ethan's scissors across the desk. Which handoff protects both Ethan and Zoe?",
      choices: [
        "Close the blades, hold the closed blade side safely, and offer the handle loops to Zoe",
        "Toss the closed scissors lightly across the desk onto Zoe's notebook",
        "Hold the handle loops himself and point the tips toward Zoe so she grabs the blades",
      ],
      correct: 0,
    },
    reteach:
      "Use the three-word checklist 'Down, Away, Handle' every time you touch scissors or kitchen tools: point DOWN when walking, cut AWAY from your body and fingers, and offer the HANDLE when passing. If you prefer directing a partner or adult helper instead of holding the tool yourself, naming those exact three positions keeps the entire station safe.",
    transfer: {
      setting: "Community garden herb harvest",
      prompt:
        "While helping trim mint leaves with blunt garden snips at the neighborhood plot, a volunteer asks Carlos to pass the snips over. What is the safest handoff?",
      choices: [
        "Walk over with the snips wide open so they are ready to cut",
        "Set the snips upright in the dirt with the tips pointing up",
        "Latch the snips closed and hand them over handle-first",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "During a poster project, Hannah walks scissors to her table, trims a cardboard strip, and then passes the scissors to her partner. Which sequence shows safe tool control at every step?",
      choices: [
        "Walk with closed tips pointing down, cut away from her body with fingers clear, and pass closed handle-first",
        "Walk holding the handles with tips forward, pull the blades toward her shirt, and pass tips-first",
        "Carry the scissors open while jogging, cut on her lap, and slide them off the edge to her partner",
      ],
      correct: 0,
      rubric: {
        what: "Carry, use, and pass scissors and safe kitchen tools with controlled blade direction",
        notYet:
          "Carries tools with tips raised or forward, cuts toward fingers or body, or passes blade-first.",
        partly:
          "Demonstrates one or two safe tool habits consistently, needing a cue for either carrying direction, cutting away, or handle-first handoff.",
        yes: "Consistently demonstrates or directs safe downward carrying, cutting away from the body, and closed handle-first passing.",
      },
    },
  },

  "aivo.life.3.identify-store-helpers": {
    materials:
      "simulated store floor map, staff-badge and service-desk photo cards, and AAC help-script cards",
    teach:
      "When you cannot find an item in a store, checking where the store officially handles questions keeps you safe and gets an accurate answer. Real store helpers work behind posted Customer Service counters or checkout registers, or wear clear store identifiers such as a company vest, apron, and name badge—and when you are shopping with a caregiver, confirm with them before stepping over to ask. Once you reach a verified helper, use a clear, specific question through speech, text, a photo, or AAC, like 'Excuse me, which aisle has oatmeal?'",
    guided: {
      prompt:
        "Inside a large grocery store with his aunt standing nearby, Mateo cannot locate paper towels. Who is the most reliable person to ask for help?",
      choices: [
        "A shopper pushing a full cart in a plain jacket near the cereal aisle",
        "An employee wearing a green store apron and name badge at the staffed Customer Service desk",
        "Someone waiting outside by the automatic exit doors looking at their phone",
      ],
      correct: 1,
      hint: "Look for official store identifiers like a uniform apron, badge, or staffed service counter.",
    },
    practice: {
      prompt:
        "At a neighborhood hardware store, Lily's dad confirms she can ask the staffed paint counter where painter's tape is kept. Which question gives the worker the clearest information?",
      choices: [
        "Showing her list or saying, 'Excuse me, could you tell me which aisle has blue painter's tape?'",
        "Standing silently ten feet behind the counter until the worker guesses what she wants",
        "Asking, 'Do you sell stuff in this store?' without mentioning the tape",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each person or spot inside a simulated store to whether it is a verified place to ask for help.",
      pairs: [
        [
          "Staffed Customer Service counter with an overhead sign",
          "Verified store helper spot",
        ],
        [
          "Worker stocking shelves in a store vest and photo ID badge",
          "Verified store helper spot",
        ],
        [
          "Customer holding a shopping basket in casual street clothes",
          "Not a store helper—keep looking for staff",
        ],
        [
          "Person standing in the parking lot near the carts",
          "Not a store helper—stay inside and check with caregiver",
        ],
      ],
    },
    check: {
      prompt:
        "Why is approaching a posted service desk or a badge-wearing employee better than asking an unidentified person in a store aisle?",
      choices: [
        "Unidentified shoppers are never allowed to speak inside grocery stores",
        "Service desks always hand out free snacks to every visitor who asks a question",
        "Verified employees are trained to give accurate aisle directions and are accountable for store safety",
      ],
      correct: 2,
    },
    reteach:
      "Before stepping up to ask a store question, do a quick three-clue scan: Badge, Vest or Apron, or Staffed Counter. If you are unsure whether someone works there, glance back at your caregiver or head to the signed Customer Service desk at the front of the store. Having the item name ready on your list, phone note, or AAC button makes asking calm and straightforward.",
    transfer: {
      setting: "Natural history museum bookstore",
      prompt:
        "During a supervised museum gift-shop visit, Chloe wants to find a fossil field guide for her project. Where should she go to ask?",
      choices: [
        "Ask a tourist wearing a backpack near the doorway",
        "Walk outside to the street sidewalk to ask a passerby",
        "Approach the staffed checkout counter where clerks wear museum lanyards and ask for the fossil field guide",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "In a mock supermarket, three people stand nearby: a man in a winter coat checking his phone, a teenager wearing headphones by the snacks, and a clerk in a store vest with a badge beside the bakery counter. Which action shows safe store-helper selection?",
      choices: [
        "Ask the teenager by the snacks to walk with you to the back stockroom",
        "Check in with your designated adult, approach the vested clerk with a badge, and ask specifically for whole-grain bread using speech, text, or AAC",
        "Leave the aisle and ask the first person you see near the parking lot",
      ],
      correct: 1,
      rubric: {
        what: "Identify a verified store employee or service desk and ask a clear item question",
        notYet:
          "Approaches unverified shoppers or leaves the supervised area instead of locating official store staff.",
        partly:
          "Recognizes a store uniform or service counter with a reminder, needing support to phrase a specific item request.",
        yes: "Independently identifies a staffed counter or verified store employee and asks clearly for a specific item via speech, text, or AAC.",
      },
    },
  },

  "aivo.life.3.make-simple-meal": {
    materials:
      "approved allergy-safe recipe card, clean cutting plate, blunt spreader, napkin, and mock lunch ingredients",
    stimulus:
      "Sample No-Cook Lunch Card (Allergy-Safe Hummus & Cucumber Wrap): Ingredients: 1 whole-wheat tortilla, 2 spoonfuls hummus, 4 cucumber slices. Tools: clean plate, blunt spreader, napkin. Prep Rule: Wash hands and gather every ingredient and tool before assembling.",
    teach:
      "Making a no-cook meal like a sandwich or wrap goes smoothly when you prepare your workspace before opening a single package. First check that every ingredient matches your approved food plan and allergy rules, then wash your hands with soap and water. Gather every required ingredient and safe tool on the counter right beside your recipe card, assemble step by step, and compare your finished lunch against the recipe before tidying up.",
    guided: {
      prompt:
        "Noah is about to make the Hummus & Cucumber Wrap from the recipe card. He washed his hands and set down a tortilla and a plate. What should he do before spreading anything?",
      choices: [
        "Start eating the plain tortilla while looking in the fridge for cucumbers",
        "Gather the hummus, cucumber slices, blunt spreader, and napkin so every listed supply is ready",
        "Open every jar in the refrigerator to see what else looks tasty",
      ],
      correct: 1,
      hint: "Gather the complete set of listed ingredients and tools before you begin assembling.",
    },
    practice: {
      prompt:
        "Emma's classroom lunch plan lists sunflower-seed butter because a classmate has a peanut allergy. When she opens the pantry, she sees peanut butter next to sunflower-seed butter. What should she put on her prep tray?",
      choices: [
        "Take both jars and mix a spoonful of each so the sandwich tastes stronger",
        "Place only the approved sunflower-seed butter on her tray to follow the recipe and allergy plan",
        "Skip checking the label because both jars have brown spreads inside",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each stage of preparing a no-cook lunch to the right action.",
      pairs: [
        [
          "Before touching food or tools",
          "Check allergy-safe plan and wash hands with soap",
        ],
        [
          "Setting up the counter",
          "Line up every recipe ingredient and safe tool first",
        ],
        [
          "Putting the wrap together",
          "Follow the recipe steps in order using a blunt spreader",
        ],
        [
          "Right after assembling the meal",
          "Compare your meal with the recipe and put lids back on",
        ],
      ],
    },
    check: {
      prompt:
        "Why is gathering every ingredient and tool before starting a sandwich better than fetching one item at a time mid-assembly?",
      choices: [
        "You confirm nothing is missing, keep food-covered hands off cabinet handles, and follow each step smoothly",
        "It makes the sandwich bread toast automatically without an oven",
        "It lets you skip washing your hands before handling the food",
      ],
      correct: 0,
    },
    reteach:
      "Chefs call getting everything ready ahead of time 'setting your station.' Place your recipe card at the top of the mat, then touch each word on the ingredient list and set the real item right beneath it—tortilla, hummus, cucumber, plate, spreader. When every word has a matching item on the counter, you know you are truly ready to build your lunch.",
    transfer: {
      setting: "Picnic trail-mix snack station",
      prompt:
        "Before a Saturday hike, Omar follows a no-cook snack card: 1 cup oat cereal, 1/4 cup raisins, 1/4 cup pumpkin seeds, measuring cup, and resealable bag. What should Omar do first after washing his hands?",
      choices: [
        "Set out the cereal, raisins, pumpkin seeds, measuring cup, and bag on the table before scooping",
        "Pour cereal straight into his pocket and search for a bag later",
        "Substitute roasted almonds without checking his family's allergy plan",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Maya prepares a cheese-and-apple pita from her approved recipe card: pita pocket, two cheddar slices, four apple wedges, clean plate, and napkin. She gathers all items, assembles the pita, and looks back at the card to spot the apple wedges still sitting beside her plate. What completes the task?",
      choices: [
        "Throw the apple wedges away so the counter looks empty",
        "Start a different recipe from scratch because one step was skipped",
        "Add the four apple wedges into the pita so her finished lunch matches the recipe, then tidy the station",
      ],
      correct: 2,
      rubric: {
        what: "Gather all approved ingredients and safe tools before assembling a no-cook meal",
        notYet:
          "Starts assembling before gathering needed items or selects unapproved ingredients without checking the recipe plan.",
        partly:
          "Gathers most ingredients and safe tools before assembling, needing a cue to verify the finished meal against the recipe.",
        yes: "Independently washes hands, checks the approved recipe, gathers all ingredients and safe tools beforehand, assembles safely, and compares the result to the recipe.",
      },
    },
  },

  "aivo.life.3.medicine-safety-rules": {
    materials:
      "pretend medicine safety sorting cards, trusted-helper badge icon, and AAC 'No thank you / Check with adult' strip",
    teach:
      "Medicine helps bodies heal only when the exact right person takes the exact right dose approved for them. Follow three firm medicine safety rules every single time: take medicine only from your designated trusted caregiver or school health nurse, never share medicine with or accept medicine from a classmate or friend, and never guess what a pill, liquid, or chewable is just because it looks or smells like candy. If anyone offers you an unknown tablet or you find loose medicine, leave it untouched and signal your trusted adult immediately.",
    guided: {
      prompt:
        "At lunch, a classmate opens a snack pouch and offers Owen two pink chewable tablets saying, 'These taste like berries and help with stomachaches.' What should Owen do?",
      choices: [
        "Take just one tablet because his classmate said it tastes like berries",
        "Put the tablets in his pocket to look at them again on the bus",
        "Say or signal 'No thank you,' leave the tablets untouched, and let the lunch monitor or school nurse know",
      ],
      correct: 2,
      hint: "Remember the three medicine rules: only from a trusted adult, never share, never guess.",
    },
    practice: {
      prompt:
        "While setting the bathroom counter at a cousin's house, Layla spots an unmarked white pill lying next to the sink. Which response follows medicine safety rules?",
      choices: [
        "Taste a tiny corner to figure out whether it is a mint or a vitamin",
        "Leave the pill where it is without touching or taking it, and tell her caregiver right away",
        "Flush the pill down the sink without mentioning it to any adult",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each pretend medicine situation to whether it is safe to follow or must be refused and reported to a trusted adult.",
      pairs: [
        [
          "School nurse hands you your labeled inhaler from the health office",
          "Safe—given by a designated health helper",
        ],
        [
          "Friend offers half of their allergy pill after recess",
          "Refuse and tell a trusted adult",
        ],
        [
          "Unlabeled orange syrup sitting in a paper cup on a table",
          "Refuse and tell a trusted adult",
        ],
        [
          "Your caregiver measures your prescribed evening dose from your labeled bottle",
          "Safe—given by a designated caregiver",
        ],
      ],
    },
    check: {
      prompt:
        "Why is guessing what a stray tablet is by its color or shape dangerous, even if it looks identical to a children's vitamin you take at home?",
      choices: [
        "Because vitamins lose their flavor as soon as they sit on a table",
        "Because colorful tablets can only be taken in the morning",
        "Because many adult medicines and unsafe chemicals look nearly identical to candy or vitamins",
      ],
      correct: 2,
    },
    reteach:
      "Lock in the three-part safety shield: Trusted Adult Only, Never Share, Never Guess. Even when a friend means well—or a chewable looks just like fruit candy—medicine is strictly personal and must come straight from your caregiver or school health nurse. Using a quick 'No thanks' gesture or AAC 'Check with adult' button makes refusing calm and automatic.",
    transfer: {
      setting: "After-school soccer field bench",
      prompt:
        "During water break at soccer practice, a teammate holds out a bottle of red cough drops and says, 'My throat felt scratchy earlier—take two!' How should Jonah respond?",
      choices: [
        "Decline politely without taking any, and ask his coach or caregiver if he actually feels unwell",
        "Accept one cough drop because cough drops are sold near the store checkout",
        "Swap his water bottle for two cough drops so both teammates feel better",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "In a safety role-play, a peer offers you a mystery vitamin gummy from an unlabeled bag while the classroom helper is across the room. Which action shows complete medicine safety?",
      choices: [
        "Decline the gummy through speech, sign, or AAC, keep hands off the bag, and alert the designated classroom adult or nurse",
        "Eat half the gummy first and ask the nurse about the other half later",
        "Hold the unlabeled bag in your desk until dismissal so your peer does not drop it",
      ],
      correct: 0,
      rubric: {
        what: "Apply medicine safety rules by declining peer offers or unidentified doses and alerting a trusted adult",
        notYet:
          "Accepts a peer's offer or guesses about an unlabeled tablet instead of declining and notifying a trusted helper.",
        partly:
          "Refuses an offered or unidentified dose with a reminder, needing support to signal the designated caregiver or health helper.",
        yes: "Independently declines any peer-offered or unidentified medicine and signals a trusted caregiver or health support person via an accessible mode.",
      },
    },
  },

  "aivo.life.3.message-known-person": {
    materials:
      "class-approved sandbox messaging tablet, verified contact list card, and AAC polite-message starters",
    teach:
      "Sending a helpful digital message starts before you type or tap a single word: check the 'To:' field to make sure you selected the exact known person from your class-approved contact list. Next, keep your message brief, polite, and focused on your purpose—include a friendly greeting, one clear sentence, and your name if needed. After pressing send, glance at the Sent folder or message thread to confirm your note went to the right recipient.",
    guided: {
      prompt:
        "In the classroom messaging sandbox, Priya wants to ask her reading partner, 'Devon K.', which chapter they are summarizing tomorrow. She notices two names: 'Devon K. (Room 14)' and 'Devin M. (Grade 5)'. What should she verify first?",
      choices: [
        "Send the message to both Devons so at least one person replies",
        "Pick the first name alphabetically without checking the room label",
        "Select 'Devon K. (Room 14)' so the message goes only to her known reading partner",
      ],
      correct: 2,
      hint: "Always check the full name and class tag in the recipient field before sending.",
    },
    practice: {
      prompt:
        "Toby selected his teacher, Ms. Alvarez, in the class-approved sandbox to ask about borrowing a ruler for homework. Which message is short, polite, and clear?",
      choices: [
        "RULER NOW?????",
        "Hi Ms. Alvarez, may I borrow a classroom ruler for tonight's math page? Thank you, Toby.",
        "Hello I saw a really fast red dog on the walk home and also my cousin likes pizza and maybe a ruler.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each step of sending a message in a class-approved tool to its purpose.",
      pairs: [
        [
          "Checking the 'To:' line against the class roster",
          "Confirming the message reaches the exact known person",
        ],
        [
          "Writing 'Hi Ms. Lin, could we review question 4?'",
          "Keeping the message polite and focused on one clear point",
        ],
        [
          "Opening the Sent list after tapping Send",
          "Verifying the delivered message record",
        ],
        [
          "Ignoring a chat request from an unfamiliar username",
          "Staying strictly within known, approved contacts",
        ],
      ],
    },
    check: {
      prompt:
        "After tapping Send on her voice-dictated message to her science partner Samira, why does Zoe open the Sent screen for two seconds?",
      choices: [
        "To delete her message right away before Samira can read it",
        "To add three unfamiliar classmates to the same conversation",
        "To confirm the message actually sent to Samira with the text she intended",
      ],
      correct: 2,
    },
    reteach:
      "Remember the three-check habit: Who, What, Sent. First check WHO is in the 'To:' box so your message goes only to a known, approved person. Second check WHAT your message says—short, respectful, and clear using typing, voice-to-text, or AAC phrases. Third check SENT so you can see the saved record and show your teacher if needed.",
    transfer: {
      setting: "Family-approved grandparent message app",
      prompt:
        "Using his family's approved messaging tablet, Andre wants to thank Grandma Rosa for sending a birthday postcard. Which sequence completes the message cleanly?",
      choices: [
        "Pick Grandma Rosa from the approved contacts, send 'Hi Grandma Rosa, thank you for the awesome postcard! Love, Andre,' and check the sent thread",
        "Send a blank message with twenty exclamation marks to everyone in the address book",
        "Type a message into a public website comment box instead of the family app",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "In a class messaging sandbox, you need to tell your librarian, Mr. Osei, that you returned your science magazine. Which sequence shows complete recipient and message care?",
      choices: [
        "Select any staff member with the letter M, type 'done,' and close the tablet immediately",
        "Verify 'Mr. Osei (Library)' in the To field, send 'Hello Mr. Osei, I placed the science magazine in the return bin today. Thanks!' in your preferred mode, and confirm the sent record",
        "Send five separate one-word messages without checking who is selected in the To field",
      ],
      correct: 1,
      rubric: {
        what: "Select a known recipient in an approved tool, send a brief polite message, and confirm the sent record",
        notYet:
          "Selects an unverified recipient, sends an unclear or disrespectful message, or skips checking whether the message went through.",
        partly:
          "Chooses the known recipient and drafts a polite note, needing a reminder to double-check the To field or confirm the sent record.",
        yes: "Independently verifies the known approved recipient, sends a concise polite message via text, voice, or AAC, and shows the confirmed sent record.",
      },
    },
  },

  "aivo.life.3.morning-hygiene-checklist": {
    materials:
      "private laminated morning care checklist card, clip-on dry-erase marker, and model bathroom-sink layout card",
    stimulus:
      "Sample Morning Care Checklist: [ ] 1. Wash face with lukewarm water and dry with a clean towel. [ ] 2. Brush teeth thoroughly and rinse. [ ] 3. Comb or brush hair neatly. Routine: Mark each box right after completing the step, then scan for any blank box.",
    teach:
      "Mornings feel much calmer when a short written checklist holds your personal care steps for you instead of making you try to remember them while getting dressed. Work through your agreed care actions—washing your face, brushing your teeth, and combing or brushing your hair—marking each box as soon as that task is finished. Before stepping out of the bathroom, run your eyes down all three boxes so your checklist immediately shows if any step was skipped.",
    guided: {
      prompt:
        "On the model morning care checklist, Devon has checkmarks beside 'Wash face' and 'Comb or brush hair,' while the box beside 'Brush teeth' is still empty. What does his checklist show?",
      choices: [
        "He finished every morning care step and can put the card away",
        "He should wash his face a second time so all three boxes feel even",
        "He skipped brushing his teeth and should complete that step before marking the box",
      ],
      correct: 2,
      hint: "Look for the box without a checkmark on the three-step morning care card.",
    },
    practice: {
      prompt:
        "Why is checking off each hygiene step right after doing it better than waiting until after breakfast to check off all three boxes at once?",
      choices: [
        "Marking each step immediately prevents forgetting whether you actually brushed your teeth or only meant to",
        "Dry-erase markers only write on laminated cards before breakfast",
        "Checking boxes later turns lukewarm water cold",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each supply on a morning care counter to the checklist step it supports.",
      pairs: [
        ["Clean washcloth and hand towel", "Step 1: Wash and dry face"],
        ["Toothbrush and pea-sized toothpaste", "Step 2: Brush teeth and rinse"],
        ["Wide-tooth comb or hairbrush", "Step 3: Comb or brush hair"],
        ["Dry-erase check marker clipped to the mirror card", "Mark each completed step"],
      ],
    },
    check: {
      prompt:
        "In a practice model routine, Maya marks Step 1 (wash face) and Step 2 (brush teeth), then gets distracted when her dog barks at the mail carrier. Returning to the bathroom two minutes later, how does her checklist help her pick up smoothly?",
      choices: [
        "It tells her to start completely over at Step 1",
        "It shows Steps 1 and 2 are already done so she only needs to complete Step 3 (hair care) and check it off",
        "It tells her to skip Step 3 whenever a distraction happens",
      ],
      correct: 1,
    },
    reteach:
      "Keep your private care card in a spot only you and your caregivers see—such as inside a cabinet door or on a flip-tab chart. Slide or check off each box the very second you set down the washcloth, toothbrush, or comb. One final glance for three checkmarks replaces repeated adult reminders and puts you in charge of your own morning.",
    transfer: {
      setting: "Overnight outdoor-science camp cabin",
      prompt:
        "At a school weekend nature cabin, Sam packs a small laminated care card with the same three morning steps inside his toiletry pouch. Before heading to breakfast, he sees boxes 2 and 3 checked and box 1 blank. What should Sam do?",
      choices: [
        "Wash and dry his face, mark box 1 complete, and tuck his card back into his pouch",
        "Skip box 1 because camp routines do not need checklists",
        "Erase boxes 2 and 3 so all boxes look blank again",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Reviewing a model morning hygiene card with boxes for Face, Teeth, and Hair, you see checkmarks next to Face and Teeth while Hair is blank. Which response shows independent checklist management?",
      choices: [
        "Leave the bathroom right away because two out of three steps are complete",
        "Notice the blank Hair box, complete the hair care step, mark the box done, and confirm all three boxes are checked",
        "Check off the Hair box first without combing or brushing hair so the card looks finished",
      ],
      correct: 1,
      rubric: {
        what: "Track face, teeth, and hair care on a checklist and spot any skipped step",
        notYet:
          "Marks steps without completing them or leaves a blank box on the checklist unnoticed.",
        partly:
          "Tracks completed morning care steps with a prompt, needing a cue to inspect the card for a skipped item.",
        yes: "Independently marks each completed face, teeth, and hair care action on a checklist and uses the record to identify and finish any skipped step.",
      },
    },
  },

  "aivo.life.3.needs-versus-wants": {
    materials:
      "mock $5 bill, priced item cards (needs and wants), two-column sorting mat, and AAC reason stems",
    stimulus:
      "Sample $5 Shopping Decision Guide: Spending Limit = $5.00. Rule 1: Check whether the item solves the stated need for today's plan. Rule 2: Verify the item costs $5.00 or less before choosing.",
    teach:
      "When you have a $5 spending limit, smart shoppers separate needs from wants before reaching the register. A need is something required for your stated plan, health, or school job—like a notebook for class or warm mittens on a freezing morning—while a want is a fun extra you can enjoy later, like glittery stickers or a novelty keychain. Check two filters on every item: first, does it meet your stated need, and second, does its price fit inside your $5.00 limit?",
    guided: {
      prompt:
        "Elena has $5.00 to spend before a rainstorm walk home, and her stated need is keeping her school folder dry. On the rack she sees a waterproof zip pouch for $3.50, a comic-book keychain for $2.75, and a deluxe rain umbrella for $7.50. Which item should she choose?",
      choices: [
        "The $3.50 waterproof zip pouch, because it meets her stated need and fits within her $5.00 limit",
        "The $7.50 deluxe umbrella, because it looks sturdier even though it costs $2.50 more than she has",
        "The $2.75 comic-book keychain, because it leaves the most change left over",
      ],
      correct: 0,
      hint: "Pick the item that both protects the school folder AND costs $5.00 or less.",
    },
    practice: {
      prompt:
        "Darius has a $5.00 budget to buy one item he needs for tomorrow's geometry project: a clear ruler. At the school store, a sturdy plastic ruler costs $2.00, a holographic sticker pack costs $3.00, and a metal drafting kit costs $6.50. What is the strongest decision and reason?",
      choices: [
        "Buy the $2.00 plastic ruler because it fulfills his geometry need and stays under the $5.00 limit",
        "Buy the $3.00 sticker pack because stickers make notebooks look exciting",
        "Try to buy the $6.50 drafting kit and hope the clerk lowers the price",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each item (given a student who needs school-lunch and rain-walk essentials on a $5 budget) as a Need or a Want.",
      pairs: [
        ["$3.00 reusable water bottle when yours cracked", "Need"],
        ["$4.25 pair of dry socks after stepping in a puddle", "Need"],
        ["$3.50 glow-in-the-dark slime jar", "Want"],
        ["$4.00 collectible foil trading card pack", "Want"],
      ],
    },
    check: {
      prompt:
        "Sofia has $5.00 and needs a lunch snack after forgetting hers. She compares a $4.00 cheese-and-cracker pack (need), a $4.50 plush pencil topper (want), and a $6.00 family-size fruit platter (need, over budget). Why is the $4.00 cheese-and-cracker pack the only choice that passes both rules?",
      choices: [
        "Because snacks are always cheaper than pencil toppers",
        "Because $6.00 is the same as $5.00 when buying food",
        "Because it satisfies her lunch need AND costs $5.00 or less, unlike the want or the $6.00 platter",
      ],
      correct: 2,
    },
    reteach:
      "Picture two gates every purchase must pass through: Gate 1 asks 'Does this solve my real need today?' and Gate 2 asks 'Is the price $5.00 or less?' A fun toy fails Gate 1, and an $8.00 jacket fails Gate 2. When you explain your choice—using speech, writing, symbols, or AAC—name both gates: 'I picked the $3.50 pouch because it keeps my papers dry and fits my $5 limit.'",
    transfer: {
      setting: "Neighborhood community craft fair",
      prompt:
        "At a community fair, Malik has $5.00 and needs a sturdy pencil case because his zipper broke. He sees a $4.25 canvas pouch, a $3.00 scented eraser set, and a $6.25 leather roll. Which purchase meets both his need and his budget?",
      choices: [
        "The $3.00 scented eraser set because erasers are useful in school",
        "The $4.25 canvas pouch because it replaces his broken pencil case within his $5.00 budget",
        "The $6.25 leather roll because it holds more colored pencils",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "With a $5.00 limit and a stated need for a lined composition notebook for science notes, Tessa compares a $2.75 composition notebook, a $4.00 neon fidget spinner, and a $5.75 hardcover sketchbook. Which selection and explanation shows strong budget judgment?",
      choices: [
        "Choose the $5.75 sketchbook because $5.75 is close enough to $5.00",
        "Choose the $4.00 fidget spinner because it is under $5.00 and looks fun",
        "Choose the $2.75 composition notebook and explain that it meets her science-note need while staying within her $5.00 limit",
      ],
      correct: 2,
      rubric: {
        what: "Sort needs from wants, choose an affordable item within $5, and explain why",
        notYet:
          "Selects a want over a stated need or picks an item priced above the $5.00 spending limit.",
        partly:
          "Chooses an affordable need item within $5.00, needing a prompt to explain how it meets both the need and budget.",
        yes: "Independently separates needs from wants, chooses an item within the $5.00 limit that meets the stated need, and clearly states the reason via writing, speech, symbols, or AAC.",
      },
    },
  },

  "aivo.life.3.pay-dollars-cents": {
    materials:
      "play one-dollar bills, quarters, dimes, nickels, pennies, price-tag cards up to $5.00, and a counting mat",
    teach:
      "Paying an exact posted price up to $5.00 becomes straightforward when you separate the price into two calm parts: dollars first, then cents. Count out the whole one-dollar bills on the left side of your mat to match the dollar digit, then build the cents on the right side starting with the largest coins—quarters (25¢), dimes (10¢), nickels (5¢), and pennies (1¢). Always recount your bills and coins together out loud or on a chart to confirm the total matches the tag exactly.",
    guided: {
      prompt:
        "A sketchpad at the mock school store costs $3.45. Which combination of bills and coins matches $3.45 exactly?",
      choices: [
        "Three $1 bills, 1 quarter, and 2 dimes",
        "Three $1 bills, 1 quarter, and 1 nickel",
        "Two $1 bills, 4 quarters, and 2 dimes",
      ],
      correct: 0,
      hint: "Count $3.00 in bills first, then make 45¢ with 25¢ + 10¢ + 10¢.",
    },
    practice: {
      prompt:
        "A reusable lunch container has a posted price of $4.60. Which bill-and-coin set totals $4.60?",
      choices: [
        "Four $1 bills, 1 quarter, and 2 dimes",
        "Four $1 bills, 2 quarters, and 1 dime",
        "Three $1 bills, 3 quarters, and 1 nickel",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each set of bills and coins to its exact dollar-and-cent total.",
      pairs: [
        ["Two $1 bills, 1 quarter, and 1 dime", "$2.35"],
        ["Three $1 bills, 2 quarters, and 1 nickel", "$3.55"],
        ["Four $1 bills, 3 dimes, and 4 pennies", "$4.34"],
        ["One $1 bill, 3 quarters, and 2 nickels", "$1.85"],
      ],
    },
    check: {
      prompt:
        "Benny wants to pay $2.85 for a bookmark kit. On the mat he places two $1 bills, 2 quarters, and 2 dimes ($2.70). What additional coins bring his payment up to $2.85?",
      choices: [
        "One nickel (5¢)",
        "One quarter and one dime (35¢)",
        "One dime and one nickel (15¢)",
      ],
      correct: 2,
    },
    reteach:
      "Draw a vertical line down a piece of scrap paper with '$' on the left and '¢' on the right. Stack your $1 bills on the left until they match the number before the decimal point. Then count on by quarters (25, 50, 75), dimes (+10), nickels (+5), and pennies (+1) on the right until the cents match the tag—touching each coin as you slide it over keeps every count accurate.",
    transfer: {
      setting: "School book-fair checkout table",
      prompt:
        "At the book fair, Keiko picks out a science comic priced at $4.35. She wants to pay the exact posted amount with bills and coins from her pouch. Which set pays $4.35?",
      choices: [
        "Four $1 bills, 1 dime, and 1 nickel",
        "Four $1 bills, 1 quarter, and 1 dime",
        "Three $1 bills, 3 quarters, and 2 dimes",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "In a mock checkout, an art-tape roll is marked $3.80. Which payment assembly proves you can combine dollars and cents accurately to match the price?",
      choices: [
        "Three $1 bills, 2 quarters, and 1 dime",
        "Two $1 bills, 4 quarters, and 3 dimes",
        "Three $1 bills, 3 quarters, and 1 nickel",
      ],
      correct: 2,
      rubric: {
        what: "Assemble bills and coins up to $5.00 to match a posted price",
        notYet:
          "Counts bills or coins inaccurately so the assembled payment does not equal the posted price.",
        partly:
          "Matches the dollar portion correctly but needs a reminder or recount to reach the exact cent amount.",
        yes: "Independently combines bills and coins up to $5.00 to match the posted price and verifies the total.",
      },
    },
  },

  "aivo.life.3.sort-load-laundry": {
    materials:
      "practice clothing cards (lights, darks, and special-care labels), two labeled laundry baskets, and a washer-prep checklist",
    teach:
      "Preparing a laundry load properly keeps light clothes bright and prevents damaged fabrics before the machine even starts. Sort garments into separate piles—lights (white, cream, pale yellow) in one basket and darks or bright bleeders (navy, black, deep red) in another—while checking pockets for tissues or coins and reading care tags for 'hand wash only' or 'do not wash' items. Place one matching sorted load loosely into the washer drum without stuffing it tight, then let an adult handle the detergent and machine controls.",
    guided: {
      prompt:
        "Liam is sorting a laundry basket containing white athletic socks, a pale-blue T-shirt, dark-navy jeans, and a new bright-red sweatshirt. How should he group them before loading?",
      choices: [
        "Place the white socks and pale-blue shirt in the Lights pile, and the dark-navy jeans and bright-red sweatshirt in the Darks pile",
        "Wash the bright-red sweatshirt together with the white socks so the washer stays fuller",
        "Put every single piece into one pile because all clothes get clean together",
      ],
      correct: 0,
      hint: "Dark and bright-red dyes can bleed onto white and pale garments if washed together.",
    },
    practice: {
      prompt:
        "While checking a dark fleece jacket before loading the washer, Hannah finds a paper tissue in the pocket and a care tag reading 'Dry Clean Only' on a wool scarf next to it. What should she do?",
      choices: [
        "Leave the tissue in the pocket and toss the wool scarf right into the dark load",
        "Remove the tissue from the pocket, set the 'Dry Clean Only' scarf aside separately, and load only the machine-washable dark items",
        "Press the start dial on the washer herself before asking an adult",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each laundry item to the correct sorting group before loading the washer.",
      pairs: [
        ["White T-shirt and pale-yellow towel", "Lights basket"],
        ["Black joggers and navy hoodie", "Darks basket"],
        ["Wool sweater labeled 'Hand Wash Cold Only'", "Set aside for special care"],
        ["Coins and crayon found inside a jeans pocket", "Remove before loading drum"],
      ],
    },
    check: {
      prompt:
        "Why does a third-grade laundry routine have the student sort clothes and load the drum while an adult runs the washer controls and detergent?",
      choices: [
        "It lets the student practice careful sorting and loading safely while an adult manages water temperature, detergent measurement, and machine cycles",
        "Washing machines only spin when an adult holds the door closed",
        "Sorting lights and darks only works if nobody checks the pockets",
      ],
      correct: 0,
    },
    reteach:
      "Use the three-step pre-wash check: Pockets, Tags, Colors. First pat pockets so crayons or tissues stay out of the drum. Second glance at the care tag so special-care items stay out of regular loads. Third separate Lights from Darks, place one matching pile loosely into the washer (or direct a helper where each pile goes), and call your adult to set the dials.",
    transfer: {
      setting: "Home soccer uniform cleanup",
      prompt:
        "After a muddy weekend tournament, Carlos has a white practice jersey, white shorts, dark-green soccer socks, and a black warm-up jacket. His parent is ready at the washer controls. Which load should Carlos place in the washer first?",
      choices: [
        "All four garments together in hot water so everything finishes in one cycle",
        "Only one dark-green sock with the white jersey to test the color",
        "Either the two white garments together as a Lights load OR the dark-green socks and black jacket together as a Darks load, keeping lights and darks separate",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "You have four practice items: a white polo shirt, dark-gray sweatpants, a navy cap tagged 'Spot Clean Only,' and dark-blue denim jeans with a coin in the pocket. Which action prepares a safe, compatible washer load?",
      choices: [
        "Load all four items directly into the washer and turn the dial to heavy duty",
        "Remove the coin, keep the 'Spot Clean Only' cap and white polo separate, load only the dark sweatpants and jeans loosely, and signal an adult to run the controls",
        "Put the white polo and navy cap in the washer together while leaving the coin inside the jeans",
      ],
      correct: 1,
      rubric: {
        what: "Sort clothes by color and care instructions and load a compatible washer load safely",
        notYet:
          "Mixes bleeding darks with lights, loads special-care items, or operates washer controls without adult guidance.",
        partly:
          "Sorts lights and darks accurately, needing a prompt to check pockets, separate special-care tags, or pause for adult machine controls.",
        yes: "Independently sorts compatible colors, checks pockets and care tags to separate incompatible items, and loads or directs loading while an adult runs the controls.",
      },
    },
  },

  "aivo.life.3.spot-ads-in-apps": {
    materials:
      "mock app screen cards with labeled ads and real task controls, highlighter tape, and an ad-clue checklist",
    teach:
      "Free games and learning apps often place advertisements right next to the buttons you actually want, using bright flashing arrows or fake 'Play Now' boxes to earn accidental taps. Before tapping anything on an app screen, scan for ad clues: tiny words like 'Ad,' 'Sponsored,' or 'Promoted,' a small 'i' info triangle in the corner, or a box sitting at the very top or bottom edge offering unrelated products or prizes. Skip every ad completely and tap only the real activity control that belongs to your lesson or game.",
    guided: {
      prompt:
        "On a mock math-puzzle screen, the main board has a plain blue 'Start Level 3' button in the center, while a flashing gold banner at the bottom says 'PLAY NOW! FREE COINS!' with a tiny gray 'Ad' tag in its corner. Which button should Maya tap?",
      choices: [
        "The flashing gold 'PLAY NOW! FREE COINS!' banner because it is bigger",
        "The tiny gray 'Ad' tag to ask for extra math hints",
        "The plain blue 'Start Level 3' button in the center of the puzzle board",
      ],
      correct: 2,
      hint: "Check for the tiny 'Ad' label and bottom-banner placement to spot what is selling something.",
    },
    practice: {
      prompt:
        "In a mock word-search app, a side box displays new sneakers with the label 'Sponsored' above a bright green 'Open' button, while the top toolbar has a 'New Puzzle' button. Which clue identifies the sneaker box as an ad to skip?",
      choices: [
        "The green color proves it is part of the spelling lesson",
        "The word 'New' on the top toolbar means the toolbar is an advertisement",
        "The 'Sponsored' label and unrelated product show it is an ad, so you should skip it and tap 'New Puzzle'",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each mock app screen element into Ad to Skip or Real Activity Control.",
      pairs: [
        [
          "Bottom banner tagged 'Ad' offering a racing game download",
          "Ad to skip",
        ],
        [
          "Side box labeled 'Sponsored' with a bright 'Install Free' button",
          "Ad to skip",
        ],
        [
          "Center 'Next Question' button inside the reading quiz frame",
          "Real activity control",
        ],
        [
          "App menu icon labeled 'Chapters' matching the book layout",
          "Real activity control",
        ],
      ],
    },
    check: {
      prompt:
        "Why do some app advertisements use words like 'Continue' or 'Download' in bright green buttons right under a reading passage?",
      choices: [
        "Because reading apps cannot load page two unless you buy something first",
        "Because they try to blend in with real app buttons so users tap them by accident",
        "Because green buttons are legally required on every school tablet",
      ],
      correct: 1,
    },
    reteach:
      "Train your 'Ad Radar' with three fast checks before every tap: Corner Tag, Location, and Match. Check the corners for tiny 'Ad,' 'Sponsored,' or triangle-i icons. Check the edges—top strips and bottom banners are favorite ad spots. Then ask, 'Does this button actually match my task?' If not, steer your finger straight to the real task control.",
    transfer: {
      setting: "Offline weather-chart lookup tablet",
      prompt:
        "Checking the local weekend forecast on a mock weather app, Omar sees a 'Hourly Forecast' tab right under the city name and a flashing 'Check Your Lucky Score — Promoted' box below the radar map. Where should Omar tap?",
      choices: [
        "Tap the 'Hourly Forecast' tab under the city name and skip the 'Promoted' box",
        "Tap the 'Promoted' box first to unlock Saturday's temperature",
        "Tap both boxes quickly to see which one opens faster",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A mock spelling app shows three elements: a top strip reading 'Sponsored — Super Pet Shop! Tap Here!', a center box labeled 'Spell Word 4 of 10' with a 'Check Word' button, and a corner banner saying 'Free Gift! Ad'. Which action demonstrates accurate ad skipping?",
      choices: [
        "Ignore both the 'Sponsored' top strip and the 'Ad' corner banner, and tap 'Check Word' inside the spelling task frame",
        "Tap the 'Sponsored' strip to clear it off the screen before spelling word 4",
        "Tap 'Free Gift! Ad' because the word 'Free' means it is part of the spelling reward",
      ],
      correct: 0,
      rubric: {
        what: "Use label and placement clues to skip ads and choose the real activity control",
        notYet:
          "Activates banners labeled 'Ad' or 'Sponsored' or mistakes unrelated promotional buttons for lesson controls.",
        partly:
          "Identifies an obvious flashing banner as an ad, needing a cue to spot disguised 'Sponsored' buttons next to real controls.",
        yes: "Independently spots ads using label and placement clues and selects only the genuine activity control without activating any ad.",
      },
    },
  },

  "aivo.life.3.state-feelings-wants": {
    materials:
      "I-statement sentence frame strip, AAC feeling-and-request cards, and low-stakes conflict role-play cards",
    teach:
      "Small disagreements happen in every classroom and playground, and handling them calmly starts with a clear I-statement instead of blaming or yelling. An I-statement has two respectful parts: how the situation affects you ('I feel frustrated when...') and one realistic request for what would help ('Could we please...'). You can deliver an I-statement through speech, a written note, sign, or AAC—and if someone stays unkind, ignores your boundary, or makes the situation feel unsafe, getting a trusted adult is always the right move.",
    guided: {
      prompt:
        "During partner map-making, Mateo keeps reaching across and grabbing the only green marker out of Sofia's hand while she is coloring a forest. Which I-statement clearly shares Sofia's feeling and a workable request?",
      choices: [
        "Say, 'You are the worst partner ever and you always ruin everything!'",
        "Say or tap on AAC, 'I feel frustrated when the marker is pulled out of my hand; could you please wait until I finish this tree, and then I will pass it?'",
        "Hide every marker in her backpack and stop talking for the rest of the afternoon",
      ],
      correct: 1,
      hint: "Choose the message that starts with 'I feel...' (impact) and offers one fair, workable request.",
    },
    practice: {
      prompt:
        "At indoor recess, Ethan wants to try building part of the block bridge, but two classmates have taken every wooden arch piece without trading turns. Which response states both the impact on Ethan and a fair next step?",
      choices: [
        "Knock over the middle of their bridge so the arches scatter on the carpet",
        "Tell the teacher immediately that the classmates broke the school rules without trying a respectful request first",
        "Say, 'I feel left out when I do not have arches to build with; could we share half the arches or take turns adding pieces?'",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each conflict response to the communication skill it demonstrates.",
      pairs: [
        [
          "'I feel overwhelmed when two people talk over my turn'",
          "Stating personal feeling and impact",
        ],
        [
          "'Could we take turns holding the talking token?'",
          "Making one feasible request",
        ],
        [
          "Asking a yard supervisor for help after a peer shoves you",
          "Getting adult support when a situation is unsafe",
        ],
        [
          "'You never listen and you are totally selfish!'",
          "Blaming language that escalates the conflict",
        ],
      ],
    },
    check: {
      prompt:
        "After Maya uses a calm I-statement asking a classmate to stop tapping her chair during reading, the classmate laughs and kicks her chair harder. What should Maya do next?",
      choices: [
        "Kick the classmate's chair back twice as hard",
        "Keep pretending nothing happened even though she feels unsafe",
        "Move away safely and ask the teacher for help because her respectful request was ignored and the situation turned physical",
      ],
      correct: 2,
    },
    reteach:
      "Think of an I-statement as a two-part bridge: 'I feel [feeling] when [what happened]. Could we [one fair idea]?' Keeping the focus on 'I' helps the other person hear your need without getting defensive, and there is never a wrong feeling to name. Practice pointing to the feeling word and request card on an AAC display or desk strip so the words come smoothly during a real disagreement—and remember that adult support is always there whenever a conflict feels unsafe.",
    transfer: {
      setting: "Neighborhood board-game afternoon",
      prompt:
        "Playing a board game with her older cousin at home, Nora notices her cousin skipping her turn while reading the rulebook aloud. How can Nora speak up respectfully first?",
      choices: [
        "Flip the game board upside down and declare the game canceled",
        "Say, 'I feel annoyed when my turn gets skipped; could we pause and let me roll before moving to the next player?'",
        "Secretly move her own game piece four extra spaces when her cousin looks away",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "During a small-group science poster project, Liam's partner keeps erasing Liam's neat title letters without asking. Which response demonstrates a complete, respectful I-statement before escalating?",
      choices: [
        "Communicate via speech, note, or AAC: 'I feel upset when my writing gets erased without checking; could we agree on the title wording before changing it?'",
        "Grab the poster paper and rip off the top strip so nobody has a title",
        "Call the partner mean names across the classroom so the whole table hears",
      ],
      correct: 0,
      rubric: {
        what: "Use a respectful I-statement with a feasible request in a small conflict and know when to seek adult help",
        notYet:
          "Uses blaming insults or physical escalation during a low-stakes conflict, or stays silent without expressing an impact or request.",
        partly:
          "Names a personal feeling during a disagreement, needing a cue to add a concrete, workable request or to seek adult support if unsafe.",
        yes: "Independently expresses a first-person feeling or impact and one feasible request through speech, text, or AAC, and identifies when adult support is needed for safety.",
      },
    },
  },

  "aivo.life.3.use-public-library": {
    materials:
      "fictional library barcode card, mock library book with spine label, accessible self-checkout screen card, and sample receipt",
    stimulus:
      "Sample Library Checkout Receipt: Patron Card: #4021 (Fictional), Checked Out: Oct 4, Book Title: 'Bridges Around the World', Return Due Date: Oct 18. Keep your receipt tucked inside the front cover or note the due date on your calendar.",
    teach:
      "Borrowing a book from the public library gives you access to thousands of stories and facts for free, as long as you follow the borrowing routine and return the book on time. First choose a book from the shelves, then bring both the book and your library card to the circulation desk or accessible self-checkout kiosk to scan your card and the book's barcode. Always collect your printed or digital receipt and locate the Return Due Date right away so you know when the book needs to come back.",
    guided: {
      prompt:
        "Looking at the sample Library Checkout Receipt for 'Bridges Around the World,' when does the borrower need to return the book?",
      choices: [
        "October 4, the exact day it was checked out",
        "October 18, listed on the Return Due Date line",
        "Whenever the borrower finishes every book in the library",
      ],
      correct: 1,
      hint: "Find the line labeled 'Return Due Date' on the sample receipt.",
    },
    practice: {
      prompt:
        "At the library self-checkout kiosk, Marcus has selected an astronomy book and tapped 'Start Checkout.' He scans his fictional library card, then sets the book straight into his backpack without scanning the book's barcode. What step did he miss?",
      choices: [
        "Writing his home address inside the front cover of the book",
        "Putting his library card inside the return drop slot",
        "Scanning the book's barcode on the kiosk pad and checking the printed or on-screen due-date receipt",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each library checkout step to its purpose in the borrowing routine.",
      pairs: [
        ["Presenting or scanning your library card", "Links the loan to your borrower account"],
        ["Scanning the book's barcode at the desk or kiosk", "Records that specific book as checked out"],
        ["Reading the Return Due Date on the receipt", "Shows the exact date to bring the book back"],
        ["Asking the desk librarian if the scanner beeps an error", "Gets staff help to finish borrowing smoothly"],
      ],
    },
    check: {
      prompt:
        "Why should you tuck the checkout receipt into your book or record the due date on your calendar as soon as you finish at the kiosk?",
      choices: [
        "So you remember the exact return date and return the book on time for the next reader",
        "Because the library door locks unless you hold the paper receipt above your head",
        "Because receipts prove you now own the library book permanently",
      ],
      correct: 0,
    },
    reteach:
      "Think of public library borrowing as four calm beats: Pick, Card, Book, Date. Pick a book you want to read, scan your Card at the desk or accessible kiosk, scan the Book's barcode, and check the Due Date on your receipt or screen. If a self-checkout screen is too high or hard to reach, asking the librarian at the front desk is always an approved and easy way to check out.",
    transfer: {
      setting: "School media-center book loan",
      prompt:
        "At the school media center, Elena borrows a graphic novel using her student ID card at the checkout counter. The clerk hands her a bookmark stamped 'Due: Nov 12.' What should Elena check before walking back to class?",
      choices: [
        "Leave the stamped bookmark on the counter because she will guess the due date later",
        "Confirm the stamped due date (Nov 12) and keep the bookmark in the book so she returns it on time",
        "Give her student ID card to a classmate to borrow extra books under her name",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "In a library simulation, you choose a book about rainforest frogs, present your fictional card at the accessible kiosk, scan the book barcode, and receive a receipt reading 'Checked Out: May 3 — Due: May 17.' Which final step completes the borrowing process?",
      choices: [
        "Verify 'May 17' as the return due date on the record and store the receipt safely with the book",
        "Leave the book on the kiosk counter and walk out with only the receipt",
        "Assume 'May 3' is the return date and drop the book in the return chute immediately",
      ],
      correct: 0,
      rubric: {
        what: "Complete library checkout with a card and locate the due date on the borrowing record",
        notYet:
          "Skips scanning the card or book barcode or cannot locate the return due date on the resulting record.",
        partly:
          "Completes checkout steps with one prompt, needing guidance to distinguish the checkout date from the return due date.",
        yes: "Independently selects a book, completes checkout using a card at a desk or accessible kiosk, and locates the exact due date on the receipt or screen.",
      },
    },
  },

  "aivo.life.3.write-task-steps": {
    materials:
      "numbered step cards, picture-cue icons, pencil or dictation tool, and a partner testing checklist",
    teach:
      "Writing or dictating clear directions means imagining someone who cannot read your mind and has to follow only what you actually put on the page. Break a familiar task into short, numbered steps in exact order, using concrete action verbs and naming the exact item (like 'Fold the bottom edge up to the top edge' instead of 'Do the fold'). Then watch a partner try your steps without jumping in right away—any moment they pause or look puzzled shows you the exact step that needs a clearer cue.",
    guided: {
      prompt:
        "Devon writes directions for making a paper bookmark: '1. Get paper. 2. Cut it. 3. Draw on it.' When his partner tries Step 2, the partner stops and asks, 'How wide and how long should I cut it?' Which revision fixes that missing cue?",
      choices: [
        "Change Step 2 to 'Cut a strip 2 inches wide and 6 inches long along the ruler line'",
        "Delete Step 2 completely so the partner uses a full notebook sheet as a bookmark",
        "Write 'Just cut it nicely' in bigger capital letters",
      ],
      correct: 0,
      hint: "Give the partner a concrete measurement or line cue so they do not have to guess.",
    },
    practice: {
      prompt:
        "Amara dictates four steps for watering the classroom fern: '1. Take the green watering can to the sink. 2. Fill it halfway with cool water. 3. Walk back to the window shelf. 4. Pour water.' Watching her classmate pause at Step 4 wondering whether to pour onto the leaves or soil and how much, what cue should Amara add?",
      choices: [
        "Add 'Wait until tomorrow' at the end of Step 4",
        "Tell her classmate they should already know how plants work",
        "Revise Step 4 to 'Pour slowly onto the soil—not the leaves—until the top soil looks damp'",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each vague direction to the clearer, usable revision a classmate can follow exactly.",
      pairs: [
        [
          "'Put the blocks away'",
          "'Place red cubes in bin A and snap the lid closed'",
        ],
        [
          "'Fold the paper'",
          "'Fold the paper in half so the two short edges touch'",
        ],
        [
          "'Set up the game'",
          "'Deal 5 cards face-down to each player and place the rest in the center'",
        ],
        [
          "'Clean the brush'",
          "'Swirl the paintbrush in the water cup and blot it on a paper towel'",
        ],
      ],
    },
    check: {
      prompt:
        "Why is watching a partner try your written or AAC directions—without grabbing the materials out of their hands—so valuable?",
      choices: [
        "It proves whether your partner can guess hidden rules quickly",
        "It reveals the exact step where a missing detail or unclear word caused confusion so you can improve it",
        "It lets you skip numbering the steps next time",
      ],
      correct: 1,
    },
    reteach:
      "Test every direction with the 'Robot Test': pretend your partner is a helpful robot that only knows the exact words, pictures, or AAC symbols on your card. If the robot freezes on Step 3, smile—you just discovered a missing cue! Add one clear detail (how much, which side, or which bin), and watch how smoothly the next attempt runs.",
    transfer: {
      setting: "Neighbor pet-feeding card",
      prompt:
        "Before a weekend trip, Leo writes feeding steps for his goldfish so a neighbor can follow them: '1. Open the orange flake jar. 2. Feed the fish. 3. Close the jar.' Before leaving, his dad points out that Step 2 could lead to overfeeding. How should Leo revise Step 2?",
      choices: [
        "Change Step 2 to 'Drop one small pinch of flakes onto the water surface once in the morning'",
        "Change Step 2 to 'Give the fish plenty of food so it stays full'",
        "Remove Step 1 and Step 3 so only Step 2 remains on the card",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "You created four picture-and-word directions for packing a library return bag: '1. Check inside book covers for bookmarks. 2. Stack books flat. 3. Put them inside. 4. Zip the bag.' Watching a classmate hesitate at Step 3 because there are two bags on the desk, which revision fixes the ambiguity?",
      choices: [
        "Remove Step 1 so the list has only three steps",
        "Leave Step 3 unchanged and point silently every time someone uses the list",
        "Update Step 3 to 'Place the stacked books inside the blue canvas library bag' so any reader can follow it independently",
      ],
      correct: 2,
      rubric: {
        what: "Create clear ordered task steps and pinpoint a cue needed after observing a partner try them",
        notYet:
          "Lists steps out of order or leaves ambiguous instructions unchanged after a partner stalls.",
        partly:
          "Creates ordered steps for a familiar task, needing a prompt to identify which specific step caused a partner to hesitate.",
        yes: "Independently writes, dictates, or builds ordered steps, observes a partner follow them, and adds the exact cue needed to remove ambiguity.",
      },
    },
  },

  // ===========================================================================
  // GRADE 4 (20 skills)
  // Key balance target: { 0: 34, 1: 33, 2: 33 }
  // ===========================================================================

  "aivo.life.4.add-two-prices": {
    materials:
      "mock $10 bill, dual-price store cards, place-value money mat, and a four-function calculator",
    stimulus:
      "Ten-Dollar Price Check Guide: Step 1: Add the two posted prices (add dollars, add cents, regroup 100¢ = $1.00). Step 2: Compare the total with $10.00. Step 3: Subtract to see your remaining change (if $10.00 or less) or shortfall (if over $10.00).",
    teach:
      "Checking whether a $10.00 bill covers two items before walking to the register saves awkward surprises in line and puts you in charge of your spending. Add the two posted prices together—either on paper by lining up the decimal points or with a calculator—making sure to trade 100 cents for an extra dollar whenever the cents reach a dollar or more. Then compare your sum to $10.00: if the sum is $10.00 or less, subtract from $10.00 to find your remaining change; if it is greater than $10.00, subtract $10.00 from the sum to see the exact shortfall.",
    guided: {
      prompt:
        "Maya has a $10.00 bill and wants to buy a sketchbook priced at $4.35 and colored pencils priced at $3.80. What does her price check show before she heads to the register?",
      choices: [
        "The total is $7.15, leaving $2.85 remaining from $10.00",
        "The total is $8.15, so her $10.00 bill covers both items with $1.85 remaining",
        "The total is $10.15, which is $0.15 short of $10.00",
      ],
      correct: 1,
      hint: "Add $4.00 + $3.00 = $7.00 and $0.35 + $0.80 = $1.15, then combine them before subtracting from $10.00.",
    },
    practice: {
      prompt:
        "Devon brings a $10.00 bill to the school supply shop to buy a lunch container ($6.45) and a water bottle ($4.25). Does his $10.00 bill cover both items?",
      choices: [
        "Yes—the two prices add to $9.70, leaving $0.30 remaining",
        "No—the two prices add to $10.20, leaving him $0.20 short",
        "No—the two prices add to $10.70, leaving him $0.70 short",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each pair of posted prices to its accurate $10.00 budget comparison.",
      pairs: [
        ["$4.50 + $5.25", "Covered by $10.00 with $0.25 remaining"],
        ["$6.80 + $3.60", "Short by $0.40 with a $10.00 bill"],
        ["$3.75 + $4.25", "Covered by $10.00 with $2.00 remaining"],
        ["$5.65 + $4.85", "Short by $0.50 with a $10.00 bill"],
      ],
    },
    check: {
      prompt:
        "Aria checks two items before joining the checkout line: a compass set for $5.60 and graph paper for $4.15. Will a $10.00 bill pay for both, and what is the exact remaining amount or shortfall?",
      choices: [
        "Yes—the sum is $9.75, leaving $0.25 remaining from $10.00",
        "No—the sum is $10.75, which is $0.75 short of $10.00",
        "Yes—the sum is $9.25, leaving $0.75 remaining from $10.00",
      ],
      correct: 0,
    },
    reteach:
      "Line up the decimal dots like buttons on a shirt: dollars above dollars, cents above cents. Add the cents column first—if it hits 100 or higher, carry $1.00 over to the dollars column (for example, 65¢ + 50¢ = $1.15). Checking your sum on a calculator or money mat before stepping into the register line lets you put back one item calmly if your total tops $10.00.",
    transfer: {
      setting: "Neighborhood farmers market stand",
      prompt:
        "At a weekend market stand, Elena holds a $10.00 bill and looks at local honey ($6.85) and a bag of apples ($3.75). What should she conclude before stepping up to pay?",
      choices: [
        "The pair totals $9.60, so she will receive $0.40 back",
        "The pair totals $10.60, so she is $0.60 short and should pick one item or choose a lower-priced apple bag",
        "The pair totals $11.60, so she is $1.60 short",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "With one $10.00 bill, Caleb wants to purchase a magnifying lens ($5.45) and a field notebook ($3.90). Which calculation and checkout decision is accurate?",
      choices: [
        "The items total $9.35, so a $10.00 bill covers both purchases with $0.65 remaining",
        "The items total $8.35, so a $10.00 bill covers both purchases with $1.65 remaining",
        "The items total $10.35, so a $10.00 bill is $0.35 short and he must put one back",
      ],
      correct: 0,
      rubric: {
        what: "Add two prices accurately and compare their total against a $10.00 bill",
        notYet:
          "Adds prices without regrouping cents accurately or misstates whether $10.00 covers the purchase.",
        partly:
          "Finds the correct sum of two prices with a model or calculator, needing support to calculate the exact remaining change or shortfall.",
        yes: "Independently adds two posted prices, determines whether $10.00 covers them, and shows the exact remaining amount or shortfall.",
      },
    },
  },

  "aivo.life.4.bike-safety-basics": {
    materials:
      "practice bike helmet, local hand-signal reference poster, neighborhood bike-route map, and adaptive cycle checklist",
    stimulus:
      "Bicycle Readiness Card: Helmet 2-V-1 Fit = sits level 2 finger-widths above eyebrows, V-straps wrap neatly around ears, 1–2 fingers fit snugly under buckled chin strap. Standard Hand Signals = Left arm straight out (Left Turn); Left arm bent up at 90 degrees or right arm straight out where local rules permit (Right Turn); Left arm bent down with open palm (Stop/Slow).",
    teach:
      "Safe cycling—whether on a two-wheel bicycle, adaptive trike, or stationary practice setup—starts before your wheels ever turn. Check your helmet using the 2-V-1 fit rule with a qualified helper so it sits level over your forehead rather than tipped back, rehearse the locally approved hand signals for turning and stopping so drivers and walkers know your path, and choose only routes permitted by local rules such as signed bike paths or approved low-traffic lanes while riding with traffic.",
    guided: {
      prompt:
        "Before starting a supervised bike check in the schoolyard, Sam puts on his helmet, but it tilts far back exposing his entire forehead and the chin strap hangs loose. How should Sam and his helper adjust the helmet?",
      choices: [
        "Leave the helmet tilted back so it feels breezy and keep the chin strap unbuckled",
        "Wear the helmet backwards so the front visor points toward his backpack",
        "Level the helmet two finger-widths above his eyebrows, center the V-straps around his ears, and snug the chin strap so only one or two fingers fit beneath it",
      ],
      correct: 2,
      hint: "Review the 2-V-1 helmet fit rule on the Bicycle Readiness Card.",
    },
    practice: {
      prompt:
        "Riding along a permitted neighborhood greenway path, Nadia approaches a junction where she plans to turn left. Which hand signal communicates a left turn clearly under standard local cycling rules?",
      choices: [
        "Extending her left arm straight out to the left side before turning",
        "Waving both hands overhead while steering with her knees",
        "Pointing straight down toward the front tire with her right hand",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each cycling action or route choice to its correct safety category.",
      pairs: [
        [
          "Left arm bent downward with palm facing back",
          "Hand signal for slowing or stopping",
        ],
        [
          "Left arm bent upward at the elbow (or right arm straight out where locally permitted)",
          "Hand signal for turning right",
        ],
        [
          "Marked neighborhood bike lane or park multi-use path permitted by local signs",
          "Permitted cycling route",
        ],
        [
          "Busy downtown pedestrian-only sidewalk posted 'No Bicycles'",
          "Not permitted—walk the cycle or choose an approved route",
        ],
      ],
    },
    check: {
      prompt:
        "Before riding an adaptive trike on a Saturday community ride, Mateo checks the posted park map. Path A is marked 'Multi-Use Bike & Walk Trail,' Path B is marked 'Foot Traffic Only — Narrow Stairs Ahead,' and Path C is an unlit four-lane highway shoulder. Which route follows local rules?",
      choices: [
        "Path C because highways are wider than trails",
        "Path B because riding slowly down stairs is allowed if wearing a helmet",
        "Path A because it is explicitly permitted and designed for cycles and shared local traffic",
      ],
      correct: 2,
    },
    reteach:
      "Remember 'Fit, Signal, Route' every time you prepare for a practice ride. Fit checks your helmet level across your forehead with snug straps. Signal lets people around you predict your next move—left straight for left, bent up (or locally approved right arm) for right, bent down for stop—and if balance makes removing a hand tricky, practice signals stationary first or use approved turn lights/verbal cues with your helper. Route means always checking local signs and riding where cycles are allowed.",
    transfer: {
      setting: "Park loop trail family ride",
      prompt:
        "Approaching a crosswalk on a shared park bike loop, Leo needs to slow down and stop for a family pushing a stroller ahead. Which signal warns riders behind him?",
      choices: [
        "Extend his left arm straight out sideways so riders think he is turning left",
        "Bend his left arm downward at the elbow with open palm facing back to signal slowing and stopping",
        "Stop suddenly in the middle of the path without signaling or glancing ahead",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "At a supervised bicycle readiness check, which complete preparation demonstrates safe helmet fit, turning signal knowledge, and route selection?",
      choices: [
        "Confirm level 2-V-1 helmet fit with a helper, identify the locally approved left/right/stop signals, and choose the posted neighborhood bike path rather than a 'No Bikes' walkway",
        "Clip the helmet onto the handlebars until reaching the park, skip hand signals, and ride against traffic on a busy street",
        "Wear an unbuckled helmet tilted high on the forehead and ride across a marked pedestrian-only plaza",
      ],
      correct: 0,
      rubric: {
        what: "Verify proper helmet fit, identify local cycling hand signals, and choose permitted routes",
        notYet:
          "Leaves helmet unbuckled or poorly positioned, confuses turning/stopping signals, or selects a prohibited route.",
        partly:
          "Demonstrates proper helmet fit or hand signals with a reminder, needing support to verify local route rules.",
        yes: "Independently verifies 2-V-1 helmet fit with a helper, accurately identifies or demonstrates local hand signals, and selects routes permitted by posted rules.",
      },
    },
  },

  "aivo.life.4.body-safety-reporting": {
    materials:
      "trusted-adult safety network card, AAC boundary-refusal buttons, and fictional scenario decision cards",
    teach:
      "Your body belongs strictly to you, and private body boundaries—including areas covered by a swimsuit—must always be respected by peers and adults alike. No one has the right to touch your body in a way that feels unwanted, uncomfortable, confusing, or asked to be kept as a secret. You can refuse unwanted touch in any way that works for you—saying 'No' or 'Stop,' signing, tapping an AAC button, or moving straight to a safe space—and report to a trusted adult from your safety network, keeping on telling another trusted adult if the first person is busy or does not act.",
    guided: {
      prompt:
        "In a fictional story, a family acquaintance tries to tickle Jordan after Jordan says stop, and then says, 'Don't tell your parents—it's just our game.' What does Jordan have every right to do?",
      choices: [
        "Say or signal 'Stop,' move away to a room with other people, and tell a parent or another trusted adult about what happened",
        "Stay quiet so the acquaintance does not feel embarrassed about the game",
        "Keep the secret until next month to see if it happens again",
      ],
      correct: 0,
      hint: "Unwanted touch and requests to keep touch secret should always be refused and reported to a trusted adult.",
    },
    practice: {
      prompt:
        "In a practice scenario, Mia uses her AAC device to tell a busy recess aide that someone tried to hug her after she stepped back and signaled no, but the aide is distracted by a whistle and misses the message. What should Mia do next?",
      choices: [
        "Decide she must be in trouble for speaking up and stop telling anyone",
        "Tell another trusted adult from her safety network—such as her classroom teacher, school counselor, nurse, or caregiver—until she is heard",
        "Agree to unwanted hugs next time so she does not have to report anything",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each fictional body-boundary situation to the safest action.",
      pairs: [
        [
          "Someone touches you in an unwanted way after you say or signal no",
          "Refuse or step away and report to a trusted adult",
        ],
        [
          "An adult asks you to keep a physical touch secret from your caregivers",
          "Refuse, leave the space, and tell a trusted adult right away",
        ],
        [
          "Doctor performs a scheduled checkup with your caregiver right beside you explaining each step",
          "Safe medical care with caregiver present and clear explanation",
        ],
        [
          "First trusted adult you tried to tell did not hear you",
          "Report to the next trusted adult on your safety network",
        ],
      ],
    },
    check: {
      prompt:
        "Why is it important to remember that you can refuse unwanted touch using speech, sign, an AAC device, or simply walking away—and that you are never in trouble for reporting it?",
      choices: [
        "Because only spoken refusals count as real boundaries",
        "Because kids are expected to handle uncomfortable adult behavior completely on their own",
        "Because every person's boundary must be honored regardless of communication mode, and keeping children safe is always the adults' job",
      ],
      correct: 2,
    },
    reteach:
      "Remember the three-step boundary shield: 'No, Go, Tell.' NO means refusing unwanted touch however you communicate best—words, sign, gesture, or AAC. GO means stepping away toward a public space or safe person. TELL means sharing what happened with a trusted adult on your safety network—like a parent, teacher, school counselor, or nurse—and telling another trusted adult if the first one cannot help right away. Practice in class always uses fictional characters and never asks you to share private stories or make physical contact.",
    transfer: {
      setting: "After-school community youth center",
      prompt:
        "In a fictional scenario at a community center, an older student grabs Owen's shoulders roughly and refuses to let go when Owen shakes his head no. Once Owen steps free, what is the strongest reporting route?",
      choices: [
        "Walk home silently and promise never to mention it to anyone",
        "Go directly to the center director or another trusted staff adult, use speech, writing, or AAC to report the boundary crossing, and also let his caregiver know",
        "Hide behind the bleachers until the building closes for the evening",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "In a fictional safety exercise, a character named Kai feels uncomfortable when a visitor insists on a private hug away from the group and says, 'Keep this between us.' Which choice demonstrates full body-safety boundary and reporting skills?",
      choices: [
        "Give a quick hug anyway so the visitor stays polite and keep it private",
        "Stay in the hallway alone without signaling refusal or seeking a helper",
        "Use an accessible refusal or exit to leave the space immediately and report the interaction to a trusted adult, continuing to another trusted adult if needed",
      ],
      correct: 2,
      rubric: {
        what: "Identify unwanted touch in a fictional scenario, select an accessible refusal or exit, and use a trusted reporting route",
        notYet:
          "Agrees to keep a boundary crossing secret or avoids refusing and notifying a trusted adult in a fictional scenario.",
        partly:
          "Identifies an unwanted touch and names a refusal, needing a reminder of backup trusted adults or accessible reporting options.",
        yes: "Independently recognizes unwanted touch or secret-keeping pressure in a fictional scenario, chooses an accessible refusal or exit, and identifies a trusted reporting route.",
      },
    },
  },

  "aivo.life.4.complete-checkout": {
    materials:
      "mock checkout lane divider bar, play bills and card, reusable shopping bag, and sample printed store receipt",
    teach:
      "Completing a store checkout smoothly from start to finish takes calm sequencing so nothing gets left behind on the counter. Locate an open checkout lane (including a wider accessible lane or staffed register if you prefer), wait your turn in the queue behind the shopper ahead, and set a divider bar between their items and yours before placing your goods on the belt. After paying, complete a two-second 'Bag and Receipt Check'—count your bags and tuck away your receipt and payment card or change before stepping clear of the register.",
    guided: {
      prompt:
        "Elena reaches the front of a grocery store with three items in her basket and sees three open lanes—two with narrow aisles and one wide accessible lane with a green light on above it. What should she do first?",
      choices: [
        "Join the back of the queue in an open lane that fits her needs, wait her turn, and place a divider bar before setting items on the belt",
        "Walk past the shoppers waiting in line and put her items next to the cashier's scanner",
        "Leave her items on a closed dark-light lane belt and wait for someone to arrive",
      ],
      correct: 0,
      hint: "Look for a lit open lane, wait in the queue, and separate your items with the divider bar.",
    },
    practice: {
      prompt:
        "At a mock checkout, Marcus places his bread and apples on the belt, pays the cashier, and picks up his reusable bag. As he turns to walk away, the printed receipt and his change are still sitting on the counter tray. What step did he skip?",
      choices: [
        "Putting another customer's items into his reusable bag",
        "Completing his final check for change, payment card, bags, and receipt before leaving the register",
        "Handing his apples back to the cashier after paying for them",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each checkout phase to the action that keeps the purchase organized.",
      pairs: [
        ["Approaching the registers", "Find a lit open lane or accessible register and join the queue"],
        ["Loading the checkout belt", "Set down the customer divider bar and place items neatly"],
        ["Paying at the counter", "Present payment and wait calmly for change or card removal"],
        ["Before stepping away", "Account for every bag, receipt, and wallet item"],
      ],
    },
    check: {
      prompt:
        "Why is taking and keeping the store receipt at the end of checkout a helpful consumer habit?",
      choices: [
        "Receipts let you walk out with extra unpaid items from the front rack",
        "Cashiers cannot start the next customer's scan until you fold the receipt into a triangle",
        "The receipt is your proof of purchase so you can verify prices paid or return a defective item if needed",
      ],
      correct: 2,
    },
    reteach:
      "Run the four-word checkout rhythm quietly in your head: Queue, Belt, Pay, Check. Queue behind the open lit lane; Belt with a divider bar (or ask the cashier at an accessible counter to scan straight from your basket); Pay and collect your change or card; Check that every bag AND your receipt are in your hands before moving away from the lane.",
    transfer: {
      setting: "School supply co-op counter",
      prompt:
        "At a busy school store table during lunch, Priya waits in line, sets her folder and pencils on the counter, and pays with a $5 bill. The clerk places her items in a paper sack and lays the receipt beside $1.25 change. What completes Priya's checkout?",
      choices: [
        "Take the paper sack, collect her $1.25 change and receipt, verify nothing remains on the counter, and step aside for the next student",
        "Grab only the folder out of the sack and leave the pencils and receipt on the table",
        "Stand at the front of the line reading every line of the receipt for ten minutes while blocking the next buyer",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "At an accessible mock checkout, Noah waits in line, hands his three items to the cashier, pays with exact bills, and spots one bag on the bagging shelf while a second small bag and the receipt sit near the register screen. What demonstrates a complete checkout?",
      choices: [
        "Carry away only the first bag so he does not hold up the queue",
        "Collect both bags and the receipt, check that his wallet is closed and all three purchased items are accounted for, and then exit the lane",
        "Leave the receipt behind and ask the next shopper in line to hold his second bag",
      ],
      correct: 1,
      rubric: {
        what: "Navigate a checkout queue, present goods and payment, and account for all bags and receipt",
        notYet:
          "Cuts ahead of the queue, mixes items without a divider, or leaves bags, change, or the receipt behind at the counter.",
        partly:
          "Completes queuing and payment independently, needing a reminder to verify all bags and collect the receipt before leaving.",
        yes: "Independently locates an open or accessible queue, presents items and payment smoothly, and accounts for all bags, change, and receipt before departing.",
      },
    },
  },

  "aivo.life.4.create-strong-password": {
    materials:
      "offline mock account-setup worksheet, passphrase strength checklist card, and caregiver recovery-plan card",
    stimulus:
      "Practice Passphrase Checklist (Mock Accounts Only): 1. Length = 12+ characters. 2. Mix = 3 unrelated words + number or symbol (example format: Maple-Comet-River8). 3. Zero private info (no real name, birthday, pet name, school, or street). 4. Privacy = Never share with friends; store only via caregiver-approved notebook or password manager.",
    teach:
      "A strong passphrase works like a sturdy lock for your learning accounts—easy for you and your caregiver to remember or recover, yet very hard for anyone else to guess. Build a practice passphrase of at least 12 characters by joining three unrelated words with hyphens, numbers, or symbols (like 'Pebble-Lantern-Otter4!'), leaving out personal clues such as your name, birthday, school, or pet. Never show a real password during class practice, never share passwords with classmates, and store real logins only in a caregiver-approved password manager or private home list.",
    guided: {
      prompt:
        "In an offline practice exercise, Keiko wants to build a strong 12+ character passphrase for a fictional reading club account. Which candidate meets every rule on the Practice Passphrase Checklist?",
      choices: [
        "keiko2016",
        "Cedar-Compass-Turnip9!",
        "password1234",
      ],
      correct: 1,
      hint: "Look for at least 12 characters combining unrelated words plus a number or symbol, with zero personal details.",
    },
    practice: {
      prompt:
        "Why is 'OakSt-MaxDog-0512' a risky passphrase even though it is 17 characters long and contains symbols and numbers?",
      choices: [
        "Because 17 characters is too long for most school websites to accept",
        "Because hyphens cannot be typed on classroom keyboards",
        "Because it contains personal clues—a street name, pet name, and birthday—that someone could look up or guess",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each mock passphrase habit into Strong Security Practice or Unsafe Password Habit.",
      pairs: [
        [
          "Joining three unrelated words with a number and symbol (12+ chars)",
          "Strong security practice",
        ],
        [
          "Keeping your login stored only with a trusted caregiver or approved password manager",
          "Strong security practice",
        ],
        [
          "Trading your learning-app password with a best friend so they can finish a level",
          "Unsafe password habit",
        ],
        [
          "Using your first name and birthday on three different websites",
          "Unsafe password habit",
        ],
      ],
    },
    check: {
      prompt:
        "During a digital-citizenship lesson, the teacher asks students to practice creating a strong passphrase on a mock paper form. Which login should you write on the classroom worksheet?",
      choices: [
        "A brand-new fictional practice passphrase that is not used on any of your real home or school accounts",
        "Your real family streaming password so you can check whether it is strong",
        "Your parent's real email password written in bold marker",
      ],
      correct: 0,
    },
    reteach:
      "Picture three random objects you might spot on a nature walk—say, Acorn, Bridge, Comet—link them with dashes, and add a favorite non-birthday number: 'Acorn-Bridge-Comet7'. That gives you 19 characters with zero personal details! For real accounts, let a caregiver help save the passphrase in a locked family password manager or private home folder so you never have to tape passwords onto a desk or tell friends.",
    transfer: {
      setting: "Library e-book account setup",
      prompt:
        "With his dad beside him setting up a new library e-book login, Devon creates a strong unique passphrase and wonders how to make sure he will not forget it next month. What is the safest storage plan?",
      choices: [
        "Write the passphrase on a sticky note taped to the front of his library card",
        "Message the passphrase to two classmates so they can remind him",
        "Save the passphrase inside his caregiver's approved password manager or a private home record kept by his dad",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "For an offline mock science-portal signup requiring 12+ characters, mixed types, zero personal info, and safe recovery, which student plan meets every single standard?",
      choices: [
        "Create the unique fictional passphrase 'Velvet-Canyon-Breeze6!' and keep recovery details only with a trusted caregiver or approved password manager",
        "Reuse 'sam2015' from an older game and tape it to the corner of the laptop screen",
        "Create 'MapleElementary4th' and share it with a lab partner in case either student forgets",
      ],
      correct: 0,
      rubric: {
        what: "Build a strong unique practice passphrase without personal info and choose caregiver-safe storage",
        notYet:
          "Uses personal details, short predictable sequences, real account passwords in class, or plans to share logins with peers.",
        partly:
          "Creates a long passphrase meeting character rules, needing a cue to remove personal details or choose a safe caregiver-approved storage method.",
        yes: "Independently constructs a unique 12+ character practice passphrase free of personal info and selects a private, caregiver-supported storage or recovery plan.",
      },
    },
  },

  "aivo.life.4.explain-own-supports": {
    materials:
      "personal accommodation menu cards, classroom barrier scenario strips, and AAC explanation builder",
    teach:
      "In fourth grade, self-advocacy grows from naming one helpful tool to explaining how different supports solve different classroom barriers—especially when a substitute teacher, specialist, or new club leader does not know your routine yet. Pair each accommodation with the exact barrier it removes and the access it opens: for example, speech-to-text removes handwriting fatigue so you can capture rich paragraph ideas, while a visual checklist holds multi-step directions so working memory stays free for solving problems. You can share your support map through speech, a written card, pictures, or AAC.",
    guided: {
      prompt:
        "A substitute teacher starts a long independent reading and writing block. Aria uses two classroom accommodations: audiobooks for dense informational chapters and a laminated step checklist for multi-step essays. How can she clearly explain both supports?",
      choices: [
        "Say she does not have to do the assignment today because the regular teacher is away",
        "Ask for a different book without mentioning either of her supports",
        "Show her support card or say, 'Audio lets me follow complex science text without getting stuck decoding, and my step checklist helps me track each essay part in order'",
      ],
      correct: 2,
      hint: "Pair each accommodation with the specific classroom barrier it solves and what it enables.",
    },
    practice: {
      prompt:
        "Devon's two preferred supports are graph paper for multi-digit multiplication and noise-reducing headphones during noisy group transitions. Which barrier-to-access explanation matches those two tools accurately?",
      choices: [
        "Graph paper makes transitions quieter, and headphones keep multiplication columns lined up",
        "Graph paper keeps place-value columns aligned so digits stay organized, and headphones block transition chatter so he can concentrate",
        "Both supports are only used during recess games outside",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each classroom accommodation to the concrete barrier it removes.",
      pairs: [
        [
          "Speech-to-text dictation tool",
          "Removes hand fatigue so complex writing ideas flow onto the page",
        ],
        [
          "Extended check-in time or chunked quiz pages",
          "Reduces visual overload so each question gets full attention",
        ],
        [
          "High-contrast large-print handout or seat near the board",
          "Removes visual strain when reading charts and diagrams",
        ],
        [
          "Pre-arranged quiet break pass",
          "Gives a quick sensory reset before frustration builds",
        ],
      ],
    },
    check: {
      prompt:
        "Why is explaining HOW a classroom support helps—not just pointing at the object—especially useful when introducing your needs to a new teacher or art specialist?",
      choices: [
        "Because specialists are not allowed to hand out tools unless you write a five-page report",
        "Because naming the tool alone guarantees the teacher will skip the assignment",
        "Because understanding the exact barrier and access helps the adult set up the right support smoothly across new lessons",
      ],
      correct: 2,
    },
    reteach:
      "Build a two-row 'My Access Card' that you can carry or store on an AAC page: Column 1 = Barrier ('When the room is noisy' / 'When instructions have 5 steps'), Column 2 = My Support ('Headphones' / 'Written checklist'), Column 3 = How It Helps ('Keeps my focus on reading' / 'Shows what comes next without guessing'). Practicing two clear rows gives you a confident voice in any classroom.",
    transfer: {
      setting: "Summer science museum day camp",
      prompt:
        "On the first morning of a week-long museum day camp, Liam notices the counselor giving long verbal lab instructions in an echoing hall. Liam uses a written step strip and prefers sitting near the front speaker. How should Liam advocate for himself?",
      choices: [
        "Tell or show the counselor that sitting near the front helps him hear past the echo and a quick written step strip helps him follow multi-step experiments",
        "Sit silently at the back of the echoing hall and miss half the experiment",
        "Leave the lab hall without letting the counselor know what was difficult",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A student uses two supports: a tinted reading overlay during small-print worksheets and voice-to-text during long social-studies responses. Which explanation best connects both supports to their barriers and access?",
      choices: [
        "Say she likes keeping both tools on her desk because they make her workspace look organized",
        "Explain via speech, writing, or AAC that the overlay cuts glare for small print and voice-to-text captures long ideas without hand fatigue",
        "Say she needs both classroom tools all day long so she can skip reading and writing tasks",
      ],
      correct: 1,
      rubric: {
        what: "Explain two personal classroom supports by linking each to a specific barrier and access benefit",
        notYet:
          "Names a support without identifying the classroom barrier it addresses or explains an unrelated use.",
        partly:
          "Matches one classroom support to its barrier clearly, needing a prompt to explain a second support or the access it provides.",
        yes: "Independently matches two accommodations to concrete classroom barriers and clearly communicates the access each provides via speech, text, images, or AAC.",
      },
    },
  },

  "aivo.life.4.heat-food-microwave": {
    materials:
      "microwave simulator keypad card, container-label sorting set, pot holder, and package-direction card",
    stimulus:
      "Microwave Snack Safety Card: 1. Check the bottom label for 'Microwave Safe'—NEVER use metal, aluminum foil, or metal-trimmed dishes. 2. Loosely vent lid or paper towel cover. 3. Enter exact package heating time. 4. Tilt lid away from your face to let steam escape, stir evenly, and test warmth cautiously before eating.",
    teach:
      "Heating a snack in the microwave independently—with adult supervision or permission—relies on four careful safety checks from container to first bite. First confirm the bowl or plate is labeled microwave-safe and completely free of metal, foil, or metallic rims, because metal creates sparks and fire danger. Second read the package time carefully, loosely cover or vent the dish, and enter the exact minutes and seconds; when the chime sounds, use pot holders if the bowl is warm, lift the lid tilted AWAY from your face so hot steam misses your skin, and stir before testing a tiny bite to be sure the center is not scalding.",
    guided: {
      prompt:
        "Before heating leftover vegetable soup with his parent's permission, Noah checks three bowls on the shelf: a plain glass bowl stamped 'Microwave Safe,' a stainless-steel camping mug, and a porcelain plate with a shiny gold metallic rim. Which container is safe for the microwave?",
      choices: [
        "The stainless-steel camping mug because metal heats soup faster",
        "The porcelain plate with the shiny gold metallic rim because only the edge is metal",
        "The plain glass bowl stamped 'Microwave Safe'",
      ],
      correct: 2,
      hint: "Any metal—including steel mugs, foil, or metallic plate trim—must stay out of a microwave.",
    },
    practice: {
      prompt:
        "A frozen oatmeal cup package says: 'Peel back film 1 inch to vent, heat on High for 1 minute 15 seconds, let stand 1 minute, stir.' After entering 1:15 and hearing the beep, what should Chloe do as she removes the film?",
      choices: [
        "Tilt the film open away from her face so trapped steam escapes safely, let it stand, stir thoroughly, and test warmth cautiously",
        "Hold her face directly over the cup and yank the film toward herself right away",
        "Eat a huge spoonful from the middle immediately without letting it stand or stirring",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each microwave action to whether it is a Safe Kitchen Habit or a Safety Hazard.",
      pairs: [
        [
          "Using a ceramic bowl labeled 'Microwave Safe' with a vented paper towel",
          "Safe kitchen habit",
        ],
        [
          "Opening a hot plastic lid tilted away from your face and hands",
          "Safe kitchen habit",
        ],
        [
          "Heating a burrito still wrapped in silver aluminum foil",
          "Safety hazard",
        ],
        [
          "Eating hot sauce from the center without stirring or testing temperature",
          "Safety hazard",
        ],
      ],
    },
    check: {
      prompt:
        "Why do microwave package directions tell you to stir heated food and let it stand for 30 to 60 seconds before tasting?",
      choices: [
        "Because food stays completely raw until it sits outside the microwave for an hour",
        "Because microwaves often create scalding hot pockets alongside cooler spots, and stirring spreads heat evenly to prevent mouth burns",
        "Because stirring changes the microwave keypad back to zero",
      ],
      correct: 1,
    },
    reteach:
      "Lock in the four-step microwave check: Safe Dish, Right Time, Steam Away, Stir & Test. Always inspect the dish bottom for 'Microwave Safe' and zero foil or metal. Key in the exact package time (1 minute 30 seconds = 1-3-0, not 13:00!). Use pot holders for hot ceramic bowls, aim steam away from your face when uncovering, and stir well before testing a small edge bite.",
    transfer: {
      setting: "After-school community kitchen snack break",
      prompt:
        "At a supervised after-school cooking club, Omar wants to warm a cheese-and-bean quesadilla transferred off its foil wrapper onto a microwave-safe plate for 40 seconds. When the timer finishes, the plate edge feels slightly warm. What is his safest next sequence?",
      choices: [
        "Use a pot holder or napkin to lift the plate out, lift the vented paper towel away from his face, and test the warm cheese filling gently before biting",
        "Wrap the quesadilla back in silver foil and microwave it for two extra minutes",
        "Grab the plate with wet hands and take a big bite straight from the hottest center",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "In a supervised microwave simulation, you are heating a bowl of tomato soup that calls for 1 minute 30 seconds. Which complete routine demonstrates safe microwave operation?",
      choices: [
        "Heat the soup inside its metal soup can for 13 minutes and sip directly from the rim",
        "Pour the soup into a microwave-safe bowl, cover loosely, set 1:30, lift out carefully with pot holders, vent the cover away from your face, stir, and check warmth before eating",
        "Seal a plastic lid tightly with zero vent, set 5:00 to be sure it gets hot, and open it toward your face",
      ],
      correct: 1,
      rubric: {
        what: "Select a microwave-safe container, follow package time, vent steam safely, and check food warmth",
        notYet:
          "Chooses metal or foil containers, enters inaccurate times, opens covers toward face, or skips testing food temperature.",
        partly:
          "Selects a microwave-safe container and enters the right time, needing a cue to vent steam away or stir and test warmth.",
        yes: "Independently selects a microwave-safe container, follows heating instructions accurately, avoids steam burns, and stirs and checks warmth before eating.",
      },
    },
  },

  "aivo.life.4.next-dollar-strategy": {
    materials:
      "stack of play $1 bills, decimal price-tag cards, coin change tray, and next-dollar number-line card",
    teach:
      "When a store price includes dollars and cents—like $6.35—and you do not want to sort exact pennies and dimes at a busy counter, the next-dollar strategy makes paying fast, calm, and reliable. Look at the whole dollar amount, add ONE more dollar bill to cover the extra cents, hand over those whole dollar bills, and wait calmly for your change. Once the cashier hands back your coins, verify that the price plus your change equals the whole dollars you paid.",
    guided: {
      prompt:
        "A box of watercolor pencils costs $6.35. Using the next-dollar strategy, how many $1 bills should Mateo hand to the cashier, and how much change should he verify?",
      choices: [
        "Hand over seven $1 bills ($7.00) and verify $0.65 in change",
        "Hand over six $1 bills ($6.00) and ask to skip paying the 35¢",
        "Hand over eight $1 bills ($8.00) and expect $0.65 in change",
      ],
      correct: 0,
      hint: "$6.35 is more than $6.00 and less than $7.00, so the next whole dollar is $7.00.",
    },
    practice: {
      prompt:
        "A science trivia booklet at a mock bookstand is priced at $4.72. Which payment uses the least number of $1 bills that covers $4.72 and names the right change?",
      choices: [
        "Pay four $1 bills ($4.00) and wait for $0.72 change",
        "Pay five $1 bills ($5.00) and verify $0.38 change",
        "Pay five $1 bills ($5.00) and verify $0.28 change",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each posted non-whole-dollar price to the least whole-dollar payment and expected change.",
      pairs: [
        ["Posted price $3.40", "Hand over $4.00; expect $0.60 change"],
        ["Posted price $8.15", "Hand over $9.00; expect $0.85 change"],
        ["Posted price $5.80", "Hand over $6.00; expect $0.20 change"],
        ["Posted price $2.05", "Hand over $3.00; expect $0.95 change"],
      ],
    },
    check: {
      prompt:
        "Priya buys a $7.60 sketch journal by handing over eight $1 bills ($8.00). The cashier counts back three dimes ($0.30). What should Priya notice when verifying her change?",
      choices: [
        "She should politely check with the cashier because $8.00 minus $7.60 is $0.40, so her change is short by $0.10",
        "She should accept $0.30 because $7.60 plus $0.30 equals $8.00",
        "She should hand over one extra $1 bill to make the change match $0.30",
      ],
      correct: 0,
    },
    reteach:
      "Think of a number line marked with whole dollars: $1, $2, $3, $4, $5... Whenever a price has ANY cents after the decimal dot—even $2.05—slide forward to the very next dollar mark on the right ($3.00). Count out that many $1 bills, wait at the counter for your coins, and check by counting up from the price to the whole dollar you paid (for example, $2.05 + 95¢ = $3.00).",
    transfer: {
      setting: "Science museum snack counter",
      prompt:
        "At the science museum café, Ethan picks up a fresh fruit cup priced at $3.65 and pays with $1 bills from his wallet. Which next-dollar payment and change check is accurate?",
      choices: [
        "Hand over three $1 bills ($3.00) and wait for $0.65 change",
        "Hand over four $1 bills ($4.00) and check for $0.45 change",
        "Hand over four $1 bills ($4.00) and check for $0.35 change",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "In a mock school store, a roll of poster paper costs $5.25. Which action shows complete mastery of the next-dollar strategy?",
      choices: [
        "Hand over five $1 bills ($5.00) and verify $0.25 change",
        "Hand over six $1 bills ($6.00) and verify $0.75 in change before stepping away from the register",
        "Hand over seven $1 bills ($7.00) and verify $0.75 in change before stepping away from the register",
      ],
      correct: 1,
      rubric: {
        what: "Select the next whole-dollar bill count for a price with cents and verify the change",
        notYet:
          "Hands over too few bills to cover the cents or leaves the counter without verifying whether the returned change is accurate.",
        partly:
          "Chooses the least whole-dollar payment covering the price, needing a prompt or chart to verify the exact change owed.",
        yes: "Independently pays with the least whole-dollar bills covering any non-whole-dollar price and accurately verifies the change received.",
      },
    },
  },

  "aivo.life.4.order-around-fixed-event": {
    materials:
      "after-school time-block grid, red fixed-event anchor tile (4:00 p.m.), and movable task duration tiles",
    stimulus:
      "After-School Schedule Grid: Home Arrival = 3:15 p.m. | Fixed Event (Cannot Move): Practice 4:00–5:00 p.m. | Open Window A: 3:15–4:00 p.m. (45 min) | Open Window B: 5:00–6:00 p.m. (60 min). Strategy: Lock the fixed event first, then sum flexible task minutes to fit each open window.",
    teach:
      "A fixed event—like soccer practice at 4:00 p.m., a music lesson, or a bus pickup—cannot be slid earlier or later, so it acts as the immovable anchor on your afternoon plan. Place the fixed event on your schedule strip first, calculate how many open minutes sit before it and after it, and then place your flexible tasks so their combined minutes fit comfortably inside each open window. If one task ends up taking longer than planned, re-check the open minutes right away and shift the task that no longer fits to the slot after the fixed event.",
    guided: {
      prompt:
        "Using the sample schedule grid (arrive home at 3:15 p.m., fixed practice 4:00–5:00 p.m., giving 45 open minutes before practice), Talia has three tasks: Snack (15 min), Feed dog & pack gear (15 min), and Math project (40 min). Which order fits cleanly around 4:00 p.m. practice?",
      choices: [
        "Do Snack (15 min) and Math project (40 min) before 4:00, then Feed dog after 5:00",
        "Do Snack (15 min) and Feed dog & pack gear (15 min) before 4:00 (30 min total), then Math project (40 min) after 5:00",
        "Move 4:00 p.m. team practice back to 4:30 p.m. so all three tasks go first",
      ],
      correct: 1,
      hint: "Add the minutes of tasks before 4:00 p.m. to confirm they stay within the 45-minute open window (3:15–4:00).",
    },
    practice: {
      prompt:
        "Liam gets home at 3:20 p.m. and has a fixed piano lesson from 4:00 to 4:45 p.m. (40 open minutes before 4:00). He originally planned Snack (15 min) + Spelling practice (20 min) before 4:00, and Water plants (25 min) after 4:45. If his teacher adds extra words so Spelling now takes 35 minutes, what must change?",
      choices: [
        "Shift Spelling (now 35 min) to after the 4:45 p.m. lesson because Snack (15 min) + Spelling (35 min) = 50 min, which overflows the 40-minute window before 4:00",
        "Keep both Snack (15 min) and Spelling (35 min) before 4:00 because 50 minutes fits between 3:20 and 4:00",
        "Cancel the fixed piano lesson so Spelling stays in the early slot",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each afternoon planning item (with a fixed 4:00–5:00 p.m. practice and arrival at 3:15 p.m.) to its scheduling role.",
      pairs: [
        ["Team practice from 4:00 to 5:00 p.m.", "Fixed event (locked on schedule)"],
        ["20-minute reading assignment during the 45-minute early slot", "Fits before fixed event"],
        ["50-minute diorama build when only 45 minutes precede 4:00", "Place after fixed event"],
        ["15-minute chore that stretches to 35 minutes inside a 30-minute gap", "Move task to open window after fixed event"],
      ],
    },
    check: {
      prompt:
        "Nora arrives home at 3:15 p.m. with fixed choir rehearsal from 4:00 to 4:45 p.m. (45 open minutes before 4:00). Originally she scheduled Snack (15 min) and Walk dog (20 min) before choir, and Art poster (40 min) after choir. If Walk dog increases from 20 to 35 minutes while Snack stays right after school, why must Walk dog move after choir?",
      choices: [
        "Because walking a dog is never allowed before 4:00 p.m.",
        "Because 15 minutes plus 35 minutes equals 40 minutes, leaving too much spare time",
        "Because 15 minutes plus 35 minutes equals 50 minutes, which exceeds the 45-minute window before 4:00 p.m.",
      ],
      correct: 2,
    },
    reteach:
      "Think of a fixed event like a sturdy boulder in the middle of a stream—your flexible tasks flow around it, never through it! Draw a thick red box around 4:00–5:00 p.m. first, write the exact number of minutes open before it (such as '45 min') at the top, and check that your pre-event tasks add up to that number or less. Whenever a task grows longer, re-add the minutes and slide the extra task smoothly to the after-event box.",
    transfer: {
      setting: "Saturday family errand schedule",
      prompt:
        "On Saturday, Carlos has a fixed dentist appointment from 2:00 to 3:00 p.m., leaving 45 open minutes beforehand (1:15–2:00 p.m.). He wants to Fold laundry (20 min), Pack soccer gear (15 min), and Bake muffins with his dad (50 min). Which schedule works without making him late to the dentist?",
      choices: [
        "Bake muffins (50 min) from 1:15 to 2:00, then fold laundry and pack gear after 3:00",
        "Do all three tasks (85 min) before leaving for the 2:00 dentist appointment",
        "Fold laundry (20 min) and Pack soccer gear (15 min) before 2:00 (35 min total), and Bake muffins (50 min) after returning at 3:00",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Home at 3:30 p.m. with a fixed online tutor session from 4:00 to 4:30 p.m. (30 open minutes before 4:00), Maya plans Snack (10 min) and Math flashcards (15 min) before 4:00, and Science poster (35 min) after 4:30. When her math flashcards double to 25 minutes, which adjustment keeps the fixed 4:00 session intact?",
      choices: [
        "Keep Snack (10 min) and Math flashcards (25 min) before 4:00 and log into the tutor session five minutes late",
        "Keep Snack (10 min) before 4:00 and move Math flashcards (25 min) after 4:30 because 10 + 25 = 35 minutes overflows the 30-minute window",
        "Skip eating Snack and start the 35-minute Science poster at 3:30 instead",
      ],
      correct: 1,
      rubric: {
        what: "Order three timed tasks around a fixed appointment and shift a task when its duration increases",
        notYet:
          "Schedules tasks whose combined durations exceed the open window before a fixed event or attempts to move the fixed appointment.",
        partly:
          "Places three tasks accurately around a fixed time initially, needing support to recalculate which task must move when a duration increases.",
        yes: "Independently schedules three flexible tasks around a fixed appointment by duration and accurately shifts a task when its increased time overflows the window.",
      },
    },
  },

  "aivo.life.4.plan-short-outing": {
    materials:
      "fictional neighborhood directory card, simple transit-and-walk map, and one-card outing planner",
    stimulus:
      "Fictional Neighborhood Directory: (1) Oakwood Public Library — 4 blocks east along Elm Sidewalk (signalized crosswalk at 2nd Ave); needs library card + book tote. (2) Cedar Bike & Skate Park — Bus Route 12 north (stop at Cedar Gate); needs fitted helmet + water bottle. (3) Maple Pond Nature Center — Paved Greenway Trail south; needs sun hat + field notebook.",
    teach:
      "Putting every key detail of a short local outing onto one compact plan card helps you leave the house calm, prepared, and on track. Start by picking your destination from a neighborhood directory or map, then trace one safe, workable route (walking path, crosswalks, or bus stop) and verify it with your caregiver. Finally build a short bring-list that covers general basics like water plus at least one item matched specifically to that destination or your personal access needs—such as a library card, AAC charger, or noise-reducing headphones.",
    guided: {
      prompt:
        "Using the Fictional Neighborhood Directory, Devon and his dad plan a short outing to Oakwood Public Library to return two chapter books and borrow one audiobook. Which outing card includes the right place, route, and destination-specific bring-list?",
      choices: [
        "Place: Oakwood Library; Route: Bus Route 12 north; Bring: skateboard helmet and sunglasses",
        "Place: Oakwood Library; Route: 4 blocks east along Elm Sidewalk using the 2nd Ave signalized crosswalk; Bring: library card, book tote, and the two books to return",
        "Place: Maple Pond Nature Center; Route: walk anywhere across the highway; Bring: nothing needed",
      ],
      correct: 1,
      hint: "Match the directory's exact route for Oakwood Library and include items needed to borrow and carry books.",
    },
    practice: {
      prompt:
        "Hannah plans a supervised outing to Cedar Bike & Skate Park via Bus Route 12 north. She already listed her fitted helmet and water bottle, and she uses a quiet-break card plus ear defenders when busy parks feel loud. What makes her bring-list truly tailored to both the destination and her own needs?",
      choices: [
        "Including her fitted helmet and water bottle for the bike park PLUS her ear defenders and bus pass so both safety and personal comfort are covered",
        "Leaving her helmet at home so her backpack feels lighter on Bus Route 12",
        "Packing only library books and leaving out bus fare and water",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each fictional destination to the route and tailored bring-item that belong on its outing card.",
      pairs: [
        ["Oakwood Public Library", "Elm Sidewalk + library card and book tote"],
        ["Cedar Bike & Skate Park", "Bus Route 12 north + fitted helmet and water bottle"],
        ["Maple Pond Nature Center", "Paved Greenway Trail + sun hat and field notebook"],
        ["Personal access need on any loud outing", "Add noise-reducing headphones or AAC battery pack to bring-list"],
      ],
    },
    check: {
      prompt:
        "Why is writing destination, route, and bring-list together on a single outing card better than deciding what to pack while stepping out the front door?",
      choices: [
        "Because bus drivers check your bring-list before letting passengers sit down",
        "Because checking the route and destination together reminds you of specific required items—like a helmet, library card, or personal support—before you leave",
        "Because outing cards automatically make walking routes half as long",
      ],
      correct: 1,
    },
    reteach:
      "Every solid outing card answers three clean prompts: Where? How? What? First write WHERE you are going from the directory. Second mark HOW you will get there safely (sidewalk with crosswalks, paved trail, or bus line) and check with a caregiver. Third list WHAT goes in your bag—always adding one item just for that spot (like a library card) and any personal access tool that helps you enjoy the trip.",
    transfer: {
      setting: "Neighborhood community swimming pool visit",
      prompt:
        "Planning a Saturday afternoon trip with her uncle to Pinecrest Community Pool (located 3 blocks west along Oak Walk with a pedestrian bridge), Sofia writes down the destination and route. Which bring-list completes her outing card best?",
      choices: [
        "A winter parka, math workbook, and three heavy hardcover encyclopedias",
        "Only house keys, planning to figure out everything else at the pool gate",
        "Swimsuit, towel, goggles, sunscreen, water bottle, and her locker padlock (plus any personal comfort item she needs)",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "From the Fictional Neighborhood Directory, Mateo chooses Maple Pond Nature Center to sketch birds and prefers using a clipboard and sunglasses in bright sun. Which one-card outing plan covers place, route, and tailored bring-list completely?",
      choices: [
        "Destination: Maple Pond Nature Center | Route: Paved Greenway Trail south | Bring: sun hat, field notebook, water bottle, clipboard, and sunglasses",
        "Destination: Maple Pond Nature Center | Route: Elm Sidewalk east | Bring: library card and bike helmet",
        "Destination: Somewhere outdoors | Route: Pick a random street | Bring: snacks only",
      ],
      correct: 0,
      rubric: {
        what: "Create a one-card local outing plan with destination, workable route, and tailored bring-list",
        notYet:
          "Pairs a destination with a mismatched route or omits essential destination-specific or personal items from the bring-list.",
        partly:
          "Selects a destination and matching route, needing a prompt to add a destination-specific or personal-access item to the bring-list.",
        yes: "Independently selects a destination from a directory, maps a workable route, and creates a concise bring-list tailored to both the destination and learner needs.",
      },
    },
  },

  "aivo.life.4.reroute-blocked-step": {
    materials:
      "multi-step routine checklist with sticky flag tabs, dry-erase board, and blocked-step marker icons",
    teach:
      "Even the best routine hits a snag when a tool is missing, a sink is occupied, or someone else is using the stapler. Instead of freezing until the blocked step opens up—or giving up on the whole routine—practice rerouting: check whether any later step on your list does not depend on the blocked one, complete that independent step first, place a visible flag or star beside the waiting step, and note the clear return condition (such as 'return when the glue returns to shelf B') so you finish the complete job.",
    guided: {
      prompt:
        "During a four-step science-station cleanup—(1) rinse beakers at the sink, (2) wipe desk mats, (3) return clipboards to the bin, (4) stack lab goggles—another team is using the only classroom sink for three minutes. What is Priya's strongest move?",
      choices: [
        "Place a flag beside Step 1 (rinse beakers), complete independent Steps 2, 3, and 4 now, and return to Step 1 as soon as the sink clears",
        "Stand idle by the sink until the bell rings and leave Steps 2, 3, and 4 unfinished",
        "Check off Step 1 as finished without rinsing the beakers so her checklist looks complete",
      ],
      correct: 0,
      hint: "Look for steps that do not require the sink, mark the waiting step, and set when to come back.",
    },
    practice: {
      prompt:
        "Packing his project folder, Leo's checklist reads: (1) staple the three report pages, (2) label the cover tab with a marker, (3) pack his ruler in the pouch, (4) place the folder in his backpack. The class stapler is out of staples and waiting for a refill. Which plan reroutes smoothly without losing Step 1?",
      choices: [
        "Mark Step 1 with a sticky flag, complete Steps 2 and 3 right now, and return to staple and pack the folder once the teacher refills the stapler",
        "Throw away the three report pages because Step 1 cannot happen first",
        "Put the loose unstapled pages in the backpack and erase Step 1 from the checklist",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each moment of handling a blocked step to its purpose in flexible sequencing.",
      pairs: [
        [
          "Scanning remaining steps for one that does not need the missing tool",
          "Finding an independent workable step",
        ],
        [
          "Drawing a star or clipping a bright flag beside the skipped line",
          "Keeping the blocked step visible so it is not forgotten",
        ],
        [
          "Noting 'Come back when the laminator finishes warming up'",
          "Naming the exact return condition",
        ],
        [
          "Checking off the flagged line once the tool is free",
          "Completing the full routine accurately",
        ],
      ],
    },
    check: {
      prompt:
        "Why is placing a visible mark beside a skipped step AND naming when to return better than just trying to remember it in your head?",
      choices: [
        "Because checklists cannot be read unless every box has a star",
        "Because remembering tasks in your head is forbidden in fourth grade",
        "Because completing other steps easily pushes a skipped item out of working memory unless a visible cue triggers your return",
      ],
      correct: 2,
    },
    reteach:
      "Use the 'Flag, Shift, Return' trio whenever one step stalls. FLAG the blocked line with a sticky arrow or circle so your eyes jump back to it. SHIFT to an independent step that does not need the blocked tool or space. RETURN the moment the condition is met—like the printer getting paper or the sink opening—and finish strong.",
    transfer: {
      setting: "Weekend kitchen baking prep",
      prompt:
        "Following a supervised muffin checklist—(1) preheat oven with adult, (2) line muffin tin with paper cups, (3) measure dry ingredients, (4) rinse blueberries—Maya finds her brother washing vegetables in the sink, blocking Step 4. Which reroute keeps the prep moving?",
      choices: [
        "Cancel making muffins completely and put away all bowls",
        "Star Step 4 (rinse blueberries), complete Steps 2 and 3 at the dry counter, and return to Step 4 as soon as the sink is free",
        "Skip rinsing the blueberries permanently so she never has to wait",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Your art-cleanup checklist lists: (1) tape posters onto the hallway board, (2) sort colored pencils by tray, (3) fold drop cloths, (4) sweep paper scraps. The masking tape roll is missing and a classmate went to fetch a new roll from the office. Which sequence demonstrates full rerouting skill?",
      choices: [
        "Wait five minutes by the hallway board doing nothing until the classmate walks back",
        "Glue the posters onto the hallway wall with liquid school glue instead of waiting for tape",
        "Flag Step 1 on the checklist, complete independent Steps 2, 3, and 4 now, and return to hang the posters once the new masking tape arrives",
      ],
      correct: 2,
      rubric: {
        what: "Choose an independent workable step when blocked, mark the waiting step, and define the return condition",
        notYet:
          "Stalls indefinitely on a blocked step, omits the blocked step permanently, or attempts an unsafe workaround.",
        partly:
          "Moves on to another workable step with guidance, needing a prompt to visibly flag the blocked line or name when to return.",
        yes: "Independently selects an unblocked step, visibly marks the blocked line on the checklist, and states the exact condition for returning to finish it.",
      },
    },
  },

  "aivo.life.4.respond-mean-messages": {
    materials:
      "closed-sandbox message simulation cards, 'Save -> Show -> Disengage' checklist, and trusted-adult contact strip",
    teach:
      "Good digital citizenship has two clear halves: keep every message you send respectful and kind, and follow a calm safety routine if someone ever sends a mean, mocking, or hurtful message to you. Never send an angry reply back—arguing online usually escalates conflict and can make you look responsible too. Instead, preserve the message using the approved screenshot or report button so evidence stays intact, show a designated trusted adult right away, and disengage by closing the chat or muting the sender.",
    guided: {
      prompt:
        "In a closed class-project chat, another user sends Carlos an insulting message saying, 'Your slide looks terrible—quit the group!' What is Carlos's best response?",
      choices: [
        "Reply with two harsher insults so the other user stops bothering him",
        "Delete the whole chat thread immediately without showing anyone so he forgets about it",
        "Do not send a retaliatory reply, preserve the message using the approved report or screenshot tool, show his teacher, and step away from the chat",
      ],
      correct: 2,
      hint: "Save the evidence, tell a trusted adult, and avoid replying back angrily.",
    },
    practice: {
      prompt:
        "Why is preserving a hurtful message through the app's report tool or a screenshot better than deleting it immediately before talking to an adult?",
      choices: [
        "So you can print copies and hand them out to classmates at recess",
        "Because saving the exact record helps the teacher or caregiver see clearly what happened and take fair action",
        "Because deleting a message makes the tablet shut down permanently",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each online communication action to whether it is Helpful Digital Citizenship or Escalates Harm.",
      pairs: [
        [
          "Capturing or reporting a mean comment and showing a trusted adult",
          "Helpful digital citizenship",
        ],
        [
          "Sending encouraging, specific feedback on a classmate's art post",
          "Helpful digital citizenship",
        ],
        [
          "Typing all-caps insults back after someone mocks your score",
          "Escalates harm",
        ],
        [
          "Forwarding a mean screenshot to five classmates to start rumors",
          "Escalates harm",
        ],
      ],
    },
    check: {
      prompt:
        "During an online spelling club message exchange, a peer posts a sarcastic remark aimed at Tessa. Tessa feels upset and wants to defend herself. Why is disengaging without sending a sharp comeback the strongest choice?",
      choices: [
        "Disengaging stops the back-and-forth from snowballing while leaving a clean record for a trusted helper to resolve safely",
        "Disengaging proves the sarcastic remark was completely true",
        "Disengaging is only required if the message has spelling mistakes",
      ],
      correct: 0,
    },
    reteach:
      "Remember the three-word digital shield: Save, Show, Step Back. SAVE the hurtful message using the approved report button or screenshot so nothing disappears. SHOW your teacher, counselor, or caregiver via speech, pointing, or AAC. STEP BACK without typing an angry comeback—walking away from a mean chat takes real self-control and keeps your own record kind.",
    transfer: {
      setting: "Moderated youth chess-club game chat",
      prompt:
        "After Nadia wins a friendly online chess match on a moderated youth club site, her opponent types a rude put-down in the post-game box. How should Nadia handle the message?",
      choices: [
        "Type rude put-downs back until the opponent logs off",
        "Use the site's 'Report Message' button to save it, leave the game chat without replying, and show her parent or club coach",
        "Accept a rematch immediately to argue with the opponent during the next game",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "In a closed messaging simulation, an account sends the hurtful message 'Nobody wants you on our quiz team.' Which sequence demonstrates complete, safe response habits?",
      choices: [
        "Reply 'You are meaner than everyone!' and stay in the chat waiting for an answer",
        "Erase the app from the tablet and tell nobody about the message",
        "Preserve the message with the approved report or screenshot tool, show the designated adult helper, and disengage calmly without sending a retaliatory reply",
      ],
      correct: 2,
      rubric: {
        what: "Preserve a hurtful message for a trusted helper and disengage without retaliating",
        notYet:
          "Sends a retaliatory reply or deletes a harmful message without alerting a trusted adult.",
        partly:
          "Avoids replying angrily to a mean message, needing a reminder to preserve the record through the approved reporting tool and show a helper.",
        yes: "Independently preserves harmful content via the approved tool, shows a designated helper, and disengages without sending a retaliatory reply.",
      },
    },
  },

  "aivo.life.4.restock-hygiene-kit": {
    materials:
      "model personal-care supply pouch, weekly inventory checklist card, and blank restock-list notepad",
    stimulus:
      "Weekly Personal Care Kit Inventory Guide: [Full] = enough for 2+ weeks (no restock needed); [Low] = under 1 week remaining -> write on Restock List; [Empty / Missing] = out now -> write on Restock List immediately. List the exact item name so the right replacement gets bought.",
    teach:
      "Running out of toothpaste or soap on a busy school morning is easy to prevent with a five-minute weekly inventory check. Once a week—such as every Sunday afternoon—compare every item in your personal care kit against your checklist, sorting supplies into Full, Low (less than a week left), or Empty/Missing. Write each Low or Missing product clearly on a shared household restock list (or share it via symbols or AAC) with the exact product name so your caregiver can replace it before it runs completely dry.",
    guided: {
      prompt:
        "During his Sunday check of a model hygiene kit, Marcus inspects four supplies: toothbrush (good bristles), deodorant stick (down to the bottom plastic base), toothpaste tube (almost flat with two days left), and hairbrush (intact). Which items belong on the restock list?",
      choices: [
        "Deodorant stick and fluoride toothpaste, because both are low or nearly empty",
        "Hairbrush and toothbrush, because you should replace every supply every Sunday",
        "None of them until both containers are completely dry for three days",
      ],
      correct: 0,
      hint: "Add any supply that has under one week left (Low) or is already empty.",
    },
    practice: {
      prompt:
        "Looking at her weekly inventory card, Chloe writes just the single word 'stuff' on the household shopping note when her unscented gentle facial cleanser and dental floss are running low. Why should she revise her restock list?",
      choices: [
        "Because shopping lists must always include at least ten items",
        "Because restock notes are only checked once a year",
        "Because writing the exact product names—unscented gentle facial cleanser and dental floss—ensures the right replacement gets picked up",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each weekly kit inspection finding into Ready (Keep Using) or Add to Restock List.",
      pairs: [
        ["Full bottle of gentle shampoo (three-quarters full)", "Ready—no restock needed yet"],
        ["Toothpaste tube rolled all the way to the neck (2 days left)", "Add to restock list (Low)"],
        ["Empty travel box where bandages belong", "Add to restock list (Empty/Missing)"],
        ["Wide-tooth comb with all teeth clean and intact", "Ready—no restock needed yet"],
      ],
    },
    check: {
      prompt:
        "Why does checking a personal care kit weekly and flagging 'Low' items work better than waiting until an item is 100% empty?",
      choices: [
        "Because caregivers only buy personal care items on Mondays",
        "Because noticing low supplies a few days early leaves time to buy replacements before you run out",
        "Because half-full bottles expire as soon as you open them",
      ],
      correct: 1,
    },
    reteach:
      "Think of your Sunday kit check like checking a car's fuel gauge—you refill when the needle hits Low, not after the tank runs dry on the highway! Lay out your checklist beside the kit, touch each supply one by one, and ask: 'Will this last all week?' Anything answering 'No' or 'Missing' goes straight onto the restock card with its exact name.",
    transfer: {
      setting: "School locker gym-bag check",
      prompt:
        "Every Friday afternoon, Owen checks his PE and after-school care pouch against his card: spare clean socks (present), mini hand lotion (nearly empty), tissues (empty plastic wrapper), and comb (present). What should Owen add to his home restock list?",
      choices: [
        "Spare clean socks and comb because they are already inside the pouch",
        "Mini hand lotion and pocket tissues because one is low and the other is empty",
        "Nothing—throw away the whole pouch and buy a brand-new gym bag",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Inventorying a mock personal care kit against a five-item checklist, you find: mild soap bar (tiny sliver left), lip balm (missing from pouch), hairbrush (good), nail clippers (good), and fluoride toothpaste (almost full). Which restock list is accurate?",
      choices: [
        "Mild soap bar and lip balm",
        "Hairbrush, nail clippers, and fluoride toothpaste",
        "Only fluoride toothpaste because it gets used twice a day",
      ],
      correct: 0,
      rubric: {
        what: "Inventory a care kit weekly, spot low or missing supplies, and write accurate restock entries",
        notYet:
          "Overlooks low or empty supplies during an inventory or lists vague or already-full items instead.",
        partly:
          "Identifies one missing or empty item, needing a cue to flag low supplies or record exact product names.",
        yes: "Independently audits a care kit against a checklist, identifies low and missing supplies accurately, and adds the right products to a restock list.",
      },
    },
  },

  "aivo.life.4.safe-search-basics": {
    materials:
      "supervised filtered search simulation cards, keyword highlighter strip, and snippet-evaluation rubric",
    stimulus:
      "Filtered Search Strategy Card: 1. Confirm Safe-Search filter is ON. 2. Type 2–4 key question words (skip extra filler words). 3. Skip results labeled 'Sponsored' or 'Ad.' 4. Read the result snippet to verify it directly answers your question before selecting it.",
    teach:
      "Finding trustworthy information online starts with two smart habits before you ever open a page: confirm that Safe-Search filtering is switched on, and turn your full question into 2 to 4 sharp keywords (for example, 'monarch butterfly migration distance' instead of 'hey computer how far do pretty orange butterflies fly'). When the filtered results appear, skip every paid 'Sponsored' or 'Ad' entry at the top and read the short snippet underneath each remaining link so you pick the candidate source whose actual details answer your question.",
    guided: {
      prompt:
        "Keiko wants to answer the science question: 'What do red-tailed hawks eat in winter?' With Safe-Search enabled, which search query uses focused keywords from her question?",
      choices: [
        "birds",
        "please tell me all about every flying animal that lives outside when it snows",
        "red-tailed hawk winter diet",
      ],
      correct: 2,
      hint: "Pick 3–4 exact topic words from the question without unneeded filler or overly broad single words.",
    },
    practice: {
      prompt:
        "After searching 'beaver dam building materials' with Safe-Search ON, four mock results appear: Result A (tagged 'Sponsored') sells plastic toy dams; Result B is a nature museum page whose snippet says 'Beavers stack branches, mud, and stones to create sturdy pond dams'; Result C is a song lyrics page titled 'Busy Beaver'; Result D is a blog about beaver-shaped cookies. Which result answers the question?",
      choices: [
        "Result A because it sits at the very top of the page",
        "Result B because it is an unpaid informational source whose snippet directly names beaver dam materials",
        "Result C because the title includes the word 'Beaver'",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each step of a supervised safe-search task to its purpose.",
      pairs: [
        [
          "Checking that the Safe-Search shield icon is turned ON",
          "Filtering out unsafe or age-inappropriate pages",
        ],
        [
          "Shortening a long sentence to 3 exact content words",
          "Focusing results tightly on your real question",
        ],
        [
          "Passing over entries marked 'Sponsored' or 'Ad'",
          "Avoiding paid sales links that do not answer research questions",
        ],
        [
          "Reading the two-line snippet under a link title",
          "Confirming the page actually addresses your question before opening it",
        ],
      ],
    },
    check: {
      prompt:
        "Why is reading the snippet underneath each search result—rather than just clicking the first link with your topic word in the title—an essential research habit?",
      choices: [
        "Because every page below the first link is automatically broken",
        "Because snippets contain secret extra credit answers hidden by search engines",
        "Because titles alone can belong to ads, stores, or unrelated stories, whereas the snippet reveals whether the page answers your specific question",
      ],
      correct: 2,
    },
    reteach:
      "Use the four-step 'Filter, Words, Skip, Snippet' guide on every supervised search. First check the FILTER (Safe-Search ON). Second pick 2–4 key WORDS straight out of your question. Third SKIP every 'Ad' or 'Sponsored' box. Fourth read each SNIPPET carefully and pick the link that actually matches what you asked.",
    transfer: {
      setting: "Public library research station",
      prompt:
        "At a public library research station with Safe-Search active, Mateo needs to find out how long the Erie Canal is. He searches 'Erie Canal length miles' and sees: (1) 'Sponsored — Book a Boat Cruise Today!', (2) 'State History Encyclopedia: Completed in 1825, the original Erie Canal stretched 363 miles across New York,' and (3) 'Canal Street Pizza Menu.' Which link should Mateo open?",
      choices: [
        "Link 2 (State History Encyclopedia) because it is not an ad and its snippet directly answers the canal's length",
        "Link 1 because boat cruises probably go along water",
        "Link 3 because the address includes the word 'Canal'",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "With Safe-Search enabled, you want to answer 'How do sea otters crack clam shells?' After entering 'sea otter crack clam shells,' which result evaluation demonstrates complete safe-search skills?",
      choices: [
        "Skip the 'Sponsored — Stuffed Otter Plush' top link and choose the marine-aquarium result whose snippet reads 'Sea otters balance flat rocks on their chests as anvils to crack open hard clam shells'",
        "Click the top 'Sponsored — Stuffed Otter Plush' link because first results are always the most accurate",
        "Open a video-game cheat page titled 'Otter Dash Level 5' because it mentions otters",
      ],
      correct: 0,
      rubric: {
        what: "Use Safe-Search with focused keywords, skip paid ads, and choose the result whose snippet answers the question",
        notYet:
          "Selects paid 'Sponsored' links, types unfocused single words, or clicks pages whose snippets do not match the question.",
        partly:
          "Forms useful keywords with Safe-Search on, needing a reminder to skip sponsored results or inspect snippets closely.",
        yes: "Independently verifies Safe-Search filtering, selects effective question keywords, skips paid results, and identifies the candidate source whose snippet answers the question.",
      },
    },
  },

  "aivo.life.4.savings-jar-goal": {
    materials:
      "mock savings goal log sheet, play bills and coins, four-function calculator, and progress bar strip",
    stimulus:
      "Savings Goal Log Formula: Previous Saved Total + Weekly Deposit = New Saved Total | Goal Target Price − New Saved Total = Amount Still Needed.",
    teach:
      "Reaching a larger purchase goal—like a $24 soccer ball or a $30 art set—takes steady weekly deposits and an honest running record. Each week you add money to your savings jar or log, complete two clean math steps: add your new deposit to your previous total to get your Updated Total, then subtract your Updated Total from the Goal Price to see the exact Amount Still Needed. Watching the remaining number shrink each week shows clearly how close you are and proves the exact week your goal is met.",
    guided: {
      prompt:
        "Maya is saving toward a $24.00 soccer ball. In Week 1 she saved $6.00 (total $6.00) and in Week 2 she added $5.00 (total $11.00). In Week 3 she deposits $7.00. What should her updated log row show?",
      choices: [
        "New total is $17.00, with $7.00 still needed",
        "New total is $18.00, with $6.00 still needed to reach $24.00",
        "New total is $18.00, with $12.00 still needed to reach $24.00",
      ],
      correct: 1,
      hint: "Add $11.00 + $7.00 for the new total, then subtract that sum from $24.00.",
    },
    practice: {
      prompt:
        "Noah's goal is a $30.00 colored-pencil studio set. After three weeks of deposits, his saved total stands at $21.50. In Week 4 he adds $5.50 from yard-raking allowance. What are his new saved total and remaining amount?",
      choices: [
        "New total is $26.00, leaving $4.00 still needed",
        "New total is $27.50, leaving $2.50 still needed",
        "New total is $27.00, leaving $3.00 still needed",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each weekly entry in a savings log toward a $20.00 camping lantern to its accurate running balance.",
      pairs: [
        ["Week 1: Start $0.00 + $4.00 deposit", "Saved $4.00; $16.00 still needed"],
        ["Week 2: Previous $4.00 + $6.00 deposit", "Saved $10.00; $10.00 still needed"],
        ["Week 3: Previous $10.00 + $5.50 deposit", "Saved $15.50; $4.50 still needed"],
        ["Week 4: Previous $15.50 + $4.50 deposit", "Saved $20.00; goal reached ($0.00 needed)"],
      ],
    },
    check: {
      prompt:
        "Elena is saving for an $18.00 strategy board game. After three weeks she has saved $14.00 total. When she logs a $4.00 deposit in Week 4, what does her savings log confirm?",
      choices: [
        "Her total is $17.00, so $1.00 is still needed next week",
        "Her total reaches $18.00 with $0.00 still needed, confirming she has met her goal",
        "Her total reaches $22.00, so $4.00 is still needed",
      ],
      correct: 1,
    },
    reteach:
      "Treat every savings row like two simple rungs on a ladder: Add Up, then Subtract Down. First ADD your weekly deposit onto last week's total (using a calculator or coin mat to double-check cents). Second SUBTRACT your new total from the goal price. When 'Still Needed' hits $0.00, your log proves you have every dollar ready for the purchase!",
    transfer: {
      setting: "Classroom garden rain-barrel fund",
      prompt:
        "Room 12 is saving bottle-return nickels toward a $35.00 rain barrel for their class garden. By Week 3 the fund holds $23.00. In Week 4 the class adds $7.50. How much is in the fund now, and how much remains?",
      choices: [
        "Updated total is $29.50 with $5.50 remaining",
        "Updated total is $31.50 with $3.50 remaining",
        "Updated total is $30.50 with $4.50 still needed",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "For a $25.00 pair of kid-safe headphones, Darius logs Week 1: $6.00, Week 2: $5.50, Week 3: $6.50, and Week 4: $4.25. Which final log summary accurately totals his savings and shows what remains?",
      choices: [
        "Total saved is $22.25, leaving $2.75 still needed to reach the $25.00 goal",
        "Total saved is $21.25, leaving $3.75 still needed to reach the $25.00 goal",
        "Total saved is $22.75, leaving $2.25 still needed to reach the $25.00 goal",
      ],
      correct: 0,
      rubric: {
        what: "Log weekly savings deposits, update cumulative totals, and compute the remaining gap to a goal",
        notYet:
          "Adds weekly deposits inaccurately or forgets to subtract the updated total from the target goal price.",
        partly:
          "Computes the running savings total accurately with a model or calculator, needing support to find the remaining shortfall.",
        yes: "Independently records weekly deposits, computes running totals accurately, and subtracts from the target price until the goal is met.",
      },
    },
  },

  "aivo.life.4.set-track-goal": {
    materials:
      "four-week personal goal chart, sticker or checkmark counters, and teacher conference reflection card",
    stimulus:
      "Four-Week Goal Tracker Guide: Step 1: Set one observable, measurable target with your teacher (what can be counted or clearly seen). Step 2: Record Weeks 1, 2, 3, and 4 honestly. Step 3: Read the four-week pattern to pick one practical next action.",
    teach:
      "Setting a personal goal with a teacher turns a fuzzy wish like 'get better at school' into an observable target you can actually see improving over four weeks—for example, 'Pack my homework folder before dismissal on 4 out of 5 school days each week.' Recording one honest measure at the end of every week creates a clear four-week pattern. Whether your chart climbs steadily, stays flat, or dips in Week 3, reading the pattern helps you and your teacher choose a smart next step—such as keeping a working support, tweaking a reminder, or setting a new stretch target.",
    guided: {
      prompt:
        "With his teacher, Sam wants to set a one-month personal goal about starting independent reading smoothly. Which goal is clear and observable enough to measure every week for four weeks?",
      choices: [
        "Try to feel cooler about reading books someday",
        "Begin independent reading within two minutes of the cue using my book-mark reminder at least 4 days per week",
        "Read every single book in the entire school library before Friday",
      ],
      correct: 1,
      hint: "Choose a realistic goal with a clear action you can count each week.",
    },
    practice: {
      prompt:
        "Aria tracked her four-week goal of checking off all steps on her morning unpack card (target: 4 of 5 days/week). Her chart shows: Week 1 = 2 days, Week 2 = 3 days, Week 3 = 4 days, Week 4 = 5 days. What next action best fits this four-week pattern?",
      choices: [
        "Throw out her unpack card because she only hit 2 days back in Week 1",
        "Recognize steady upward growth, keep the unpack card habit, and choose whether to maintain it or pick a new related goal with her teacher",
        "Lower her goal to 1 day a week so the chart looks harder",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each four-week goal chart pattern to the most reasonable next action to discuss with a teacher.",
      pairs: [
        [
          "Weeks 1–4 climb: 2 -> 3 -> 4 -> 5 days meeting target",
          "Celebrate growth, keep the helpful support, and plan a fresh next step",
        ],
        [
          "Weeks 1–4 stay flat at 1 day every week (target was 4 days)",
          "Meet with the teacher to adjust the support tool or shrink the step size",
        ],
        [
          "Weeks 1–2 hit 4 days, then Week 3 dips to 1 day after a seating move",
          "Notice what changed in Week 3 and restore a cue that fits the new seat",
        ],
        [
          "Goal reads 'Be awesome at math' with nothing countable",
          "Rewrite into an observable weekly count before tracking",
        ],
      ],
    },
    check: {
      prompt:
        "Look at Devon's four-week chart for asking a clarifying question when stuck (goal: at least 3 times per week): Week 1 = 1, Week 2 = 1, Week 3 = 2, Week 4 = 1. Why is this honest record still genuinely helpful?",
      choices: [
        "It shows Devon and his teacher that the current plan needs an adjustment—such as adding a quiet desk help-card or AAC shortcut—rather than guessing why it stalled",
        "It proves Devon should stop setting goals for the rest of fourth grade",
        "It means Devon should erase Weeks 1, 2, and 4 so the chart looks better",
      ],
      correct: 0,
    },
    reteach:
      "Think of a four-week goal chart like a weather log—its job is to tell you the truth, not to judge you! Step 1: Agree on a goal you can actually count (days per week or steps completed). Step 2: Mark each Friday honestly with a bar, checkmark, or AAC tally. Step 3: Look across all four weeks together: climbing bars mean your tool is working; flat or dipping bars are a friendly signal to tweak the tool or make the first step easier.",
    transfer: {
      setting: "Home piano practice tracker",
      prompt:
        "At home, Priya sets a four-week goal to practice piano scales 4 days each week. Her fridge chart shows Week 1 = 4 days, Week 2 = 4 days, Week 3 = 2 days (busy sports tournament), Week 4 = 4 days. Looking at all four weeks, what does the pattern tell her?",
      choices: [
        "Her routine works reliably on normal weeks, and scheduling shorter 5-minute sessions during tournament weeks can help keep her streak steady",
        "She should quit piano immediately because Week 3 dropped to 2 days",
        "She should stop tracking weeks on her chart so busy weeks never show up",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A fictional student sets the observable goal: 'Bring a sharpened pencil and math folder to group table 4 of 5 days each week.' Their four-week chart records: Week 1 = 2, Week 2 = 2, Week 3 = 2, Week 4 = 2. Which next action best responds to this four-week pattern?",
      choices: [
        "Double the goal to 10 days per week without changing any routine",
        "Cross out Weeks 1 through 4 and start pretending the goal was met",
        "Review the flat pattern with the teacher and add a concrete support—like a taped 'Folder + Pencil' cue on the desk lid—then track another month",
      ],
      correct: 2,
      rubric: {
        what: "Set an observable weekly goal, record four weekly measures, and pick a pattern-based next action",
        notYet:
          "Sets an unmeasurable goal or chooses a next action unrelated to the four-week data pattern.",
        partly:
          "Tracks four weekly counts accurately, needing a prompt to interpret what a rising, flat, or dipping pattern suggests doing next.",
        yes: "Independently frames an observable goal, records four weekly measures honestly, and selects a reasonable next action based on the pattern.",
      },
    },
  },

  "aivo.life.4.severe-weather-drill": {
    materials:
      "school building shelter-route map, severe-weather drill cue card, and accessible protective-position visual",
    stimulus:
      "Severe-Weather Drill Plan Card: 1. Pause work calmly and leave backpacks/supplies behind. 2. Follow the posted route to the designated interior lower-level shelter away from windows and wide gym roofs. 3. Take or direct your accessible protected position (crouch low shielding head/neck, or lock wheelchair brakes facing an interior wall while shielding head/neck with arms or a sturdy book/cushion). 4. Stay quiet and remain inside the shelter until the official all-clear.",
    teach:
      "Severe-weather drills—such as tornado or high-wind drills—teach your body and brain the exact shelter route so you stay calm if real storm warnings ever happen. When the drill signal sounds, leave personal belongings at your desk and move steadily with your class along the mapped route to the designated interior shelter away from glass windows and wide-span gym roofs. Once inside the shelter spot, take or direct your accessible protected position (crouched low with head and neck shielded, or seated with wheelchair brakes locked facing an interior wall while covering head and neck) and remain there quietly until an authorized adult announces the official all-clear.",
    guided: {
      prompt:
        "During a school severe-weather drill, the hallway route map marks the Interior First-Floor Restroom Corridor (no windows) as Room 14's shelter spot. As the alarm chimes, Marcus pauses to pack his colored pencils and tablet into his backpack. What should he do instead?",
      choices: [
        "Take two minutes to zip up every school supply and walk outside to check the sky",
        "Head into the windowed art studio because it is closer than the corridor",
        "Leave his supplies at his desk and move calmly along the mapped route directly to the Interior First-Floor Corridor",
      ],
      correct: 2,
      hint: "During weather drills, leave supplies behind and go straight to the mapped windowless interior shelter.",
    },
    practice: {
      prompt:
        "Inside the interior hallway shelter during a tornado drill, Maya uses a power wheelchair and cannot crouch on the floor. Which action follows the severe-weather safety plan accurately?",
      choices: [
        "Park in front of the double glass entrance doors so she has extra room",
        "Stay back in the classroom because the hallway has no chairs",
        "Position facing an interior wall away from glass with her helper as planned, lock her wheelchair brakes, and shield her head and neck with her arms or a sturdy cushion until the all-clear",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each school building location or action during a severe-weather drill to Safe Plan Choice or Unsafe Choice.",
      pairs: [
        [
          "Interior ground-floor hallway with solid walls and zero windows",
          "Safe shelter choice",
        ],
        [
          "Staying quiet in protected position until the official all-clear",
          "Safe shelter choice",
        ],
        [
          "Standing beside large second-floor classroom windows to watch clouds",
          "Unsafe choice",
        ],
        [
          "Gathering under a wide-span gymnasium roof during a tornado warning",
          "Unsafe choice",
        ],
      ],
    },
    check: {
      prompt:
        "Ten minutes into a severe-weather drill, the siren outside turns off, but no teacher or principal has announced the all-clear yet. What should students inside the shelter spot do?",
      choices: [
        "Stand up and walk back to their classrooms as soon as the siren quiets",
        "Remain calmly in the shelter spot following the safety plan until an authorized adult announces the official all-clear",
        "Open the nearest exterior door to peek at the weather themselves",
      ],
      correct: 1,
    },
    reteach:
      "Remember the three S's of severe-weather drills: Spot, Shield, Stay. SPOT means knowing the mapped interior, window-free lower shelter before a storm happens. SHIELD means protecting your head and neck using the accessible position arranged for your body (crouched low, or seated with wheelchair brakes locked against an interior wall). STAY means keeping voices quiet so everyone hears instructions and remaining in shelter until the official all-clear.",
    transfer: {
      setting: "Public library lower-level storm alert",
      prompt:
        "Visiting the public library with his aunt when a real severe-thunderstorm and tornado warning sounds, Leo hears staff directing visitors to the posted 'Storm Shelter — Lower Interior Hall' sign. What is Leo's safest response?",
      choices: [
        "Leave his stack of books on the reading table, walk calmly with his aunt to the posted Lower Interior Hall shelter, shield his head and neck, and wait for staff's all-clear",
        "Run out to the parking lot to sit inside the family car",
        "Stay beside the tall glass lobby windows holding onto his library books",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Reading a school map during a weather-drill check, Room 202's route leads down Stair B (or the drill-approved accessible route with a buddy) to Interior Hall 104, avoiding the glass courtyard and gym. Which sequence shows full severe-weather drill readiness?",
      choices: [
        "Leave belongings behind, follow the designated route to Interior Hall 104 away from windows, take or direct the accessible head-and-neck protected position, and remain until the official all-clear",
        "Pack backpacks first, walk through the glass courtyard to save steps, and leave the shelter as soon as the hallway feels quiet",
        "Wait inside the wide gymnasium until the teacher calls names on the intercom",
      ],
      correct: 0,
      rubric: {
        what: "Locate the mapped severe-weather shelter, take an accessible protected position, and wait for the all-clear",
        notYet:
          "Chooses windowed or wide-roof areas, delays to pack belongings, or leaves the shelter before an official all-clear.",
        partly:
          "Finds the designated shelter route on the map, needing a cue for accessible head-and-neck protection or waiting for the all-clear.",
        yes: "Independently locates the designated shelter on a map or drill, assumes or directs an accessible protected position, and remains with the plan until the official all-clear.",
      },
    },
  },

  "aivo.life.4.speak-up-unfair": {
    materials:
      "fairness problem-solving frame card, AAC respectful-request strips, and low-risk role-play cue cards",
    teach:
      "Speaking up respectfully when something feels unfair is a powerful fourth-grade skill—whether a group skips your turn, a game rule leaves out an adapted option, or chores get split unevenly. A strong respectful advocacy message has three calm parts: direct it to the relevant person (not gossiping behind their back), describe the exact action that created the unfair barrier without name-calling, and propose one clear, workable change that makes things fairer. You can speak, write a note, sign, or use AAC to share your proposal clearly.",
    guided: {
      prompt:
        "During a four-student science-poster group, three teammates assign all the drawing and presenting to themselves and leave Owen only stapling paper scraps, even though Owen wanted to design the habitat diagram. How can Owen speak up respectfully to his group?",
      choices: [
        "Say nothing and crumple up the title banner when nobody is looking",
        "Tell the group calmly or via AAC: 'Having only stapling leaves me out of the science part of our project; could I design the habitat diagram while two of you draft the captions?'",
        "Shout that everyone in the group is dishonest and refuse to sit at the table",
      ],
      correct: 1,
      hint: "Name the exact unfair barrier respectfully and suggest one specific, workable role swap.",
    },
    practice: {
      prompt:
        "In a recess kickball game, a student makes up a new rule halfway through that prevents players who use a walker or adapted batting tee from scoring runs. Which response speaks up directly and proposes a fair next step?",
      choices: [
        "Complain quietly to a friend in the hallway after recess without telling the game organizers or supervisor",
        "Grab the kickball and kick it over the fence so nobody can play",
        "Speak or sign to the game captains and recess aide: 'Changing the rule mid-game blocks adapted players from scoring; let's keep the agreed inclusive scoring rule so everyone can score fairly'",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each response to an unfair situation to its communication quality.",
      pairs: [
        [
          "'I did cleanup three days straight—could we rotate jobs using our chart starting tomorrow?'",
          "Respectful barrier + feasible fairness request",
        ],
        [
          "Addressing the club captain or teacher directly about an uneven turn order",
          "Directing the request to the relevant person",
        ],
        [
          "'You are all cheaters and I hate this entire class!'",
          "Blaming outburst without a workable request",
        ],
        [
          "Spreading complaints to bystanders who cannot change the schedule",
          "Not reaching the person who can fix the barrier",
        ],
      ],
    },
    check: {
      prompt:
        "Why does proposing one concrete, feasible alternative—instead of only saying 'That's not fair!'—make it much more likely that a group or adult will make a fair change?",
      choices: [
        "Because saying 'That's not fair' is against every school handbook",
        "Because adults only listen when students offer to do extra chores",
        "Because naming a clear, realistic alternative gives the other person an immediate path to fix the barrier respectfully",
      ],
      correct: 2,
    },
    reteach:
      "Build your fairness message with the three-piece 'Spot, State, Suggest' recipe. SPOT the exact action creating the unfairness (not a personal insult). STATE it directly to the person who can help—using speech, sign, written note, or AAC. SUGGEST one fair, realistic change ('Could we split the turns 5 minutes each?'). Respectful clarity gets heard far better than shouting or staying silent.",
    transfer: {
      setting: "Family evening board-game night",
      prompt:
        "At home, Tessa's older brother picks the game three Fridays in a row even though the family agreed to take turns choosing. Which respectful request addresses the unfairness constructively?",
      choices: [
        "Hide all the board games in the hall closet so Friday night is canceled",
        "Tell her brother and parents, 'You have picked the game three Fridays in a row, which skips our rotation; could I choose tonight's game and write our turn order on the calendar?'",
        "Interrupt every move her brother makes during the game to annoy him",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "In a classroom role-play, your partner uses the only shared tablet for 18 of the 20 minutes during a partner coding task, leaving you no time to test your own block sequence. Which message shows complete respectful self-advocacy?",
      choices: [
        "Say, sign, write, or tap AAC to your partner (or teacher if needed): 'Using the tablet for almost the whole block left me no time to test my blocks; could we split the remaining time and use a 5-minute turn swap next session?'",
        "Pull the tablet power cord out of the wall without saying a word",
        "Tell a different table across the room that your partner is selfish without talking to your partner or teacher",
      ],
      correct: 0,
      rubric: {
        what: "Identify an unfair barrier respectfully and propose a feasible alternative to the relevant person",
        notYet:
          "Reacts with insults or disruption, complains only to bystanders, or stays silent without proposing a fair change.",
        partly:
          "Names what felt unfair respectfully, needing a prompt to suggest one realistic alternative or address the relevant person.",
        yes: "Independently identifies the action creating an unfair barrier and uses respectful speech, sign, text, or AAC to propose a feasible change directly to the relevant person.",
      },
    },
  },

  "aivo.life.4.test-instructions-peer": {
    materials:
      "eight-step instruction draft sheet, peer observation checklist, colored revision pen, and simple craft materials",
    teach:
      "Writing six to eight clear steps for a real task—like folding an origami corner bookmark or setting up a board game—is only half the job; the real test happens when a peer actually tries following your words with zero extra verbal hints from you. Watch closely without taking over: every time your peer hesitates, asks a question, or makes an unexpected move, circle that exact step as an ambiguity point. Then revise just that unclear cue—adding exact orientation, count, or landmark—so a second peer can follow the entire six-to-eight-step sequence smoothly from start to finish.",
    guided: {
      prompt:
        "Nadia writes a seven-step guide for folding a paper cup. Watching her peer try Step 4 ('Fold the corner across to the side'), her peer stops and asks, 'Which corner—the bottom-right or top-left, and how far across?' How should Nadia revise Step 4?",
      choices: [
        "Rewrite Step 4 to 'Fold the bottom-right corner across to touch the midpoint of the left sloped edge and crease firmly'",
        "Keep Step 4 identical and tell the next peer to watch Nadia fold it instead",
        "Delete Step 4 so the paper cup has only six steps",
      ],
      correct: 0,
      hint: "Replace vague words like 'the corner' and 'the side' with exact positions and landmarks.",
    },
    practice: {
      prompt:
        "During a peer test of Devon's six-step directions for setting up a four-player card game, the peer completes Steps 1 and 2 easily, then pauses on Step 3 ('Put the cards in the middle') unsure whether to stack them face-up or face-down and whether to separate action cards first. Which observation and revision fixes the break?",
      choices: [
        "Rewrite Step 1 even though the peer finished Steps 1 and 2 smoothly",
        "Pinpoint Step 3 as the ambiguity point and revise it to 'Shuffle the deck and stack all cards face-down in one draw pile at the center of the table'",
        "Tell the peer they read Step 3 carelessly and refuse to change the draft",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each peer-testing observation to the targeted instruction revision that lets the next peer continue.",
      pairs: [
        [
          "Peer reaches for glue because Step 5 only says 'Attach the tail'",
          "Specify exact fastener: 'Tape the tail on the back with one 2-inch strip of masking tape'",
        ],
        [
          "Peer skips turning the paper over between Steps 3 and 4",
          "Insert the missing orientation cue: 'Flip the folded square over so the smooth side faces up'",
        ],
        [
          "Peer pours way too much glitter because Step 6 says 'Add sparkles'",
          "Add exact quantity: 'Sprinkle one light pinch of sparkles inside the drawn star'",
        ],
        [
          "Peer completes Steps 1, 2, 7, and 8 smoothly without pausing",
          "Keep those clear steps unchanged while fixing only the unclear step",
        ],
      ],
    },
    check: {
      prompt:
        "While observing a classmate test your eight-step directions, why should you stay quiet and take notes instead of jumping in immediately to fix their hands?",
      choices: [
        "Staying quiet lets you see exactly where your written cues break down so your revision works for any future reader on their own",
        "Because talking during testing automatically deletes your written draft",
        "Because observing silently makes the classmate fold paper with fewer creases",
      ],
      correct: 0,
    },
    reteach:
      "Think like a game designer testing a rulebook with a live player! Draft your 6 to 8 numbered steps, hand over the sheet, and hold a pencil instead of stepping in. Put a quick '!' next to the exact step where your tester slows down or looks puzzled. Ask your tester, 'What detail did you need right here?'—then rewrite that one cue with exact direction, quantity, or tool name and watch a second peer sail straight through!",
    transfer: {
      setting: "Chess club board setup guide",
      prompt:
        "Liam writes a seven-step guide for setting up the chess club boards and watches a new member test it. Everything goes fine until Step 5 ('Line up the back row pieces'), where the new member accidentally swaps the king and queen squares. How should Liam revise Step 5 for the next club member?",
      choices: [
        "Remove the kings and queens from the chess set so Step 5 is simpler",
        "Write 'Look up chess rules online' in place of Steps 5 through 7",
        "Revise Step 5 to 'Place each queen on the center square matching her own color (white queen on light square, dark queen on dark square) and place the king beside her'",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "After writing six numbered steps to assemble a recycled-cardboard desk organizer, you watch Peer 1 pause at Step 4 ('Cut two slots in the divider') because they do not know where along the divider or how deep to cut. Which action completes the peer-test revision cycle?",
      choices: [
        "Leave Step 4 unchanged and promise to cut the slots yourself for every future peer",
        "Mark Step 4 as the ambiguity point, revise it to 'Cut two 2-inch vertical slits spaced 3 inches apart from the top edge of the divider,' and verify a second peer can continue smoothly",
        "Shorten the guide to three steps by removing all cutting and assembly cues",
      ],
      correct: 1,
      rubric: {
        what: "Draft 6–8 ordered steps, locate ambiguity via peer observation, and revise the cue for a second peer",
        notYet:
          "Intervenes verbally instead of revising unclear steps or edits unrelated steps while leaving the ambiguity intact.",
        partly:
          "Drafts 6–8 ordered steps and notices where a peer hesitated, needing support to write a concrete revised cue.",
        yes: "Independently writes 6–8 directions, observes a peer try them to pinpoint ambiguity, and revises the specific cue so a second peer can continue smoothly.",
      },
    },
  },

  "aivo.life.4.weekly-chore-chart": {
    materials:
      "four-week laminated chore chart, dry-erase check marker, missed-week catch-up sticky note, and calendar strip",
    stimulus:
      "Sample Four-Week Chore Chart — Assigned Chore: Water Indoor Plants (Scheduled Every Wednesday): Week 1 (Wed Oct 2): [✓ Done] | Week 2 (Wed Oct 9): [✓ Done] | Week 3 (Wed Oct 16): [— Missed] | Week 4 (Wed Oct 23): [Upcoming Scheduled Day].",
    teach:
      "Keeping a recurring weekly chore—like taking out recycling, watering houseplants, or washing the pet bowl—visible on a four-week chart helps you build dependable independence across an entire month. Mark each scheduled day right after completing your chore so the chart stays truthful. Looking back over the four weeks makes it easy to spot any missed week right away, check whether a quick catch-up action is needed (like watering dry soil today), and see the exact next scheduled day on the calendar.",
    guided: {
      prompt:
        "Looking at the sample Four-Week Chore Chart for watering indoor plants every Wednesday, which week was missed, and what is the next scheduled chore day?",
      choices: [
        "Week 3 (Wed Oct 16) was missed, and the next scheduled day is Week 4 (Wed Oct 23)—plus checking whether the plants need catch-up water now",
        "Week 1 (Wed Oct 2) was missed, and no more Wednesdays are left in the month",
        "No weeks were missed because Weeks 1 and 2 already have checkmarks",
      ],
      correct: 0,
      hint: "Scan all four Wednesday boxes to spot the dash (— Missed) and read the Week 4 date.",
    },
    practice: {
      prompt:
        "Carlos's four-week chart for emptying the kitchen recycling bin every Sunday shows: Week 1 (Sun Nov 3): Done; Week 2 (Sun Nov 10): Missed; Week 3 (Sun Nov 17): Done; Week 4 (Sun Nov 24): Upcoming. What should Carlos do on Sunday, November 24, right after emptying the bin?",
      choices: [
        "Go back and put a checkmark on Week 2 even though Week 2 was missed",
        "Throw away the four-week chart without marking Week 4",
        "Mark Week 4 (Sun Nov 24) as Done right away so the four-week log stays accurate and shows his next cycle starts Dec 1",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each symbol or row on a four-week chore chart to the action it guides.",
      pairs: [
        ["✓ Done beside Week 1 (Tue)", "Chore completed on schedule—record preserved"],
        ["— Missed beside Week 3 (Tue)", "Missed week spotted—check if catch-up or reminder adjustment is needed"],
        ["Blank box beside Week 4 (Upcoming Tue)", "Next scheduled chore day to prepare for"],
        ["Posting the chart near the kitchen calendar", "Keeping the weekly recurring job visible all month"],
      ],
    },
    check: {
      prompt:
        "Why is leaving a missed week honestly marked '— Missed' instead of filling in a fake checkmark useful when managing a monthly chore?",
      choices: [
        "Because fake checkmarks erase the entire next month on laminated charts",
        "It helps you spot when a chore was skipped so you can handle any catch-up task (like washing a pet bowl today) and notice which busy weeks need an extra reminder",
        "Because chores never need to be completed more than twice a month",
      ],
      correct: 1,
    },
    reteach:
      "Hang your four-week chore chart right where the chore happens—on the fridge beside the pet bowl, next to the plant shelf, or by the kitchen trash bin. Pair your chore with one reliable weekly anchor (like 'Every Thursday right after snack') and mark the box the moment you finish. One quick weekly glance shows your streak, highlights any missed week honestly, and points cleanly to your next scheduled date.",
    transfer: {
      setting: "Classroom aquarium-care monthly log",
      prompt:
        "Room 18 keeps a four-week Friday log for wiping the outside glass and checking the classroom turtle-tank filter: Week 1 (Fri Apr 4): ✓ Done; Week 2 (Fri Apr 11): — Missed (field trip); Week 3 (Fri Apr 18): ✓ Done; Week 4 (Fri Apr 25): Upcoming. Today is Thursday, Apr 24. What does the log tell the student helper?",
      choices: [
        "Week 2 was missed during the field trip, Week 3 is already complete, and the next scheduled chore is tomorrow, Friday, Apr 25",
        "Skip Friday, Apr 25 because Week 1 and Week 3 are already checked",
        "Erase the field-trip note and write ✓ Done in Week 2 without doing the job",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Reviewing a four-week chore chart for washing the dog's water bowl every Saturday—Week 1 (Sat May 3): ✓ Done, Week 2 (Sat May 10): ✓ Done, Week 3 (Sat May 17): ✓ Done, Week 4 (Sat May 24): — Missed—today is Sunday, May 25, and the next month starts Saturday, May 31. Which action shows complete weekly chore-chart management?",
      choices: [
        "Ignore the missed Saturday completely and wait until June to wash the bowl",
        "Mark Saturday, May 24 as Done anyway so the chart looks perfect",
        "Spot that Week 4 (Sat May 24) was missed, wash the dog's water bowl today as a catch-up note, and mark Saturday, May 31 as the next scheduled chore day",
      ],
      correct: 2,
      rubric: {
        what: "Track a weekly chore across four weeks, spot any missed week, and identify the next scheduled action",
        notYet:
          "Marks uncompleted weeks as done or cannot locate a missed week or next scheduled chore date on the four-week log.",
        partly:
          "Marks completed weeks and identifies a missed week, needing a prompt to determine the catch-up or next scheduled action.",
        yes: "Independently tracks weekly chore completion on a four-week chart, accurately locates any missed week, and identifies the catch-up and next scheduled action.",
      },
    },
  },
};
