/**
 * Wave 3 Grades 6–7 Life Skills lessons (`life-g6-7`, Compass).
 *
 * Covers all 40 Grades 6–7 life-skills standards (20 Grade 6, 20 Grade 7)
 * across daily living, money and budgeting, safety, community access,
 * digital life, self-advocacy, and vocational skills. Every lesson delivers
 * a full 7-phase instructional loop with teen-respectful voice, concrete
 * shared reference artifacts (`stimulus`), self-paced access honoring
 * speech, AAC, text, printed cards, switch scan, and mobility adaptations,
 * verified money and schedule calculations, length-balanced choices, and
 * observable criterion rubrics.
 */

export const lessons = {
  // ===========================================================================
  // GRADE 6 LIFE SKILLS (20 skills)
  // ===========================================================================

  "aivo.life.6.change-bed-clean-room": {
    materials:
      "weekly room-reset checklist, laundry hamper label, clean sheet set, trash bag, and AAC or check-off card",
    stimulus:
      "Weekly Room Reset Checklist (Target: Clear, Usable Space)\n1. Strip used pillowcase and fitted sheet into the laundry hamper.\n2. Fit clean sheet corners snugly, pull top sheet or duvet straight, and replace pillowcase.\n3. Clear floor walkways from door to bed and desk (shoes paired, cords off the floor).\n4. Clear trash and dishes from desk and nightstand; empty wastebasket if more than half full.\n5. Final walk-through: compare the room against all four items before marking Done.",
    teach:
      "Resetting a bedroom once a week works best when you judge the room against a concrete checklist rather than guessing whether it looks fine from the doorway. Start with the largest surface—stripping used sheets into the hamper and putting fresh bedding on securely—because a clean bed makes the whole space easier to organize. Next, clear walkways and desk surfaces so you can move safely, roll or walk without tripping on cords, and find school gear tomorrow morning. Finish with a thirty-second check against every line on your list so small misses like a full trash bin or stray mug get caught before you call the job complete.",
    guided: {
      prompt:
        "Devon changed his fitted sheet and pillowcase, cleared his desk, and emptied his wastebasket, then paused at the doorway to review the Weekly Room Reset Checklist. He sees two charging cords and loose sneakers crossing the walkway to his closet. What should he do next?",
      choices: [
        "Pair the sneakers by the wall and coil the cords off the floor before marking the checklist done",
        "Check off all five lines right away because the fresh bedding and clear desk are already finished",
        "Pull the clean fitted sheet back off the mattress so he can restart the entire room checklist",
      ],
      correct: 0,
      hint: "Look at item 3 on the Weekly Room Reset Checklist—a reset room needs clear walkways before you finish.",
    },
    practice: {
      prompt:
        "Tessa pulls her duvet smooth over the unwashed fitted sheet from last week, puts her clothes in the hamper, and sweeps wrappers off her desk. Comparing her room to the weekly standard, which gap still keeps the reset unfinished?",
      choices: [
        "Her desk lamp is plugged into a wall outlet behind the desk instead of sitting unplugged",
        "She left last week's used sheets on the mattress instead of swapping in clean bedding",
        "Her paired sneakers sit neatly beside the dresser instead of inside the bottom desk drawer",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each room-reset condition found during a final check to whether it meets the weekly standard or still needs a fix.",
      pairs: [
        ["Clean sheet tucked tight on all four corners with fresh pillowcase", "Meets the checklist standard"],
        ["Three mugs and crumpled snack wrappers stacked on the nightstand", "Needs a fix before finishing"],
        ["Open path from doorway to bed with zero cords on the floor", "Meets the checklist standard"],
        ["Used pillowcase tossed onto the desk chair instead of the hamper", "Needs a fix before finishing"],
      ],
    },
    check: {
      prompt:
        "Why is doing a final checklist scan more reliable than deciding a room is clean from one quick glance at the doorway?",
      choices: [
        "Because a checklist lets you skip changing sheets whenever your floor looks tidy",
        "Because adults require every bedroom to have furniture arranged in the same layout",
        "Because checking each item catches hidden misses like full bins, blocked paths, or unchanged sheets",
      ],
      correct: 2,
    },
    reteach:
      "Think of a weekly room reset as four clear zones instead of one overwhelming chore: bed, floor, surfaces, and trash. Move through the zones in the same order every weekend, adapting how you reach or carry items—such as using a rolling laundry basket or folding sheets seated—so the routine stays manageable. When you think you are done, point to or check off each zone on your printed or digital card; any unchecked line tells you the exact last fix to make.",
    transfer: {
      setting: "Overnight youth camp cabin",
      prompt:
        "On the last morning at science camp, Malik checks his bunk area against the cabin checkout list: strip borrowed linens into the bin, wipe the shelf, and leave a clear aisle. He dropped the linens in the bin and wiped his shelf, then notices his backpack strap hanging across the aisle. What fits the checkout standard?",
      choices: [
        "Tuck his backpack flush under the bunk so the aisle stays clear before signing out",
        "Leave the backpack strap in the aisle since everyone is leaving the cabin soon anyway",
        "Put the borrowed linens back on the bunk so the next camper does not have to make it",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Priya uses a wheelchair and finishes her Sunday room reset by swapping on fresh sheets, emptying her trash bin, and clearing her study table. During her final check, she spots a stray library book and hoodie on the turning space beside her closet. Which final step completes the room to standard?",
      choices: [
        "Close the closet door to hide the clutter and mark the weekly room plan finished",
        "Place the hoodie in the hamper and set the book on her shelf so the turning space stays open",
        "Move the trash bin into the doorway so she remembers to empty it again next Wednesday",
      ],
      correct: 1,
      rubric: {
        what: "inspecting a bedroom reset against a weekly bedding and usability checklist and fixing missed items",
        notYet:
          "Marks the room complete from a doorway glance while used bedding, surface trash, or walkway obstacles remain unaddressed.",
        partly:
          "Completes either the bedding swap or floor clearing accurately, needing a checklist cue to catch a remaining gap during inspection.",
        yes: "Independently swaps bedding, clears usable walkways and surfaces, verifies every checklist line, and resolves any missed item before finishing.",
      },
    },
  },

  "aivo.life.6.check-work-quality": {
    materials:
      "finished model sample, three-step job instruction card, inspection highlighter strip, and AAC or text check-off log",
    stimulus:
      "Media Center Folder-Prep Job — Model Standard\nStep 1: Place 3 handouts in order (Map on top, Schedule second, Reading Log third).\nStep 2: Align all corners square and staple once diagonally at the top-left corner.\nStep 3: Stick the blue grade-6 label centered on the front pocket, right-side up.\nQuality Check: Compare your finished packet side by side with the Model Packet before placing it in the Turn-In Tray.",
    teach:
      "Finishing the last step of a work task does not automatically mean the job is ready to hand in—real workplace quality depends on inspecting your output against the model before turning it in. Set your completed item right next to the model and check one feature at a time: order of parts, alignment or fastening, and label placement. Comparing side by side makes small errors—like a crooked staple, missing page, or upside-down label—stand out immediately while they are still easy to fix. Catching and correcting your own error shows dependability and saves teammates from having to redo the batch later.",
    guided: {
      prompt:
        "Nadia finishes prepping a Media Center folder and places it beside the Model Packet. All three handouts are in order and the blue label is centered right-side up, but the staple is placed vertically on the right edge instead of diagonally at the top-left corner. What is her best next move?",
      choices: [
        "Place the folder in the Turn-In Tray anyway since all three handouts are present and readable",
        "Remove the right-edge staple, align the corners, and staple once diagonally at the top-left corner",
        "Peel off the centered blue label so the rest of the packet matches the misplaced staple",
      ],
      correct: 1,
      hint: "Compare Step 2 on the Model Standard with Nadia's packet—fix the one mismatched step before turning it in.",
    },
    practice: {
      prompt:
        "During a school store job, Owen packs three-step pencil kits: 2 sharpened pencils, 1 eraser, and a sealed zip pouch with the price sticker on the front. Before turning in five kits, he compares Kit 4 to the display model and spots an unsharpened pencil inside. What should he do?",
      choices: [
        "Hide Kit 4 under the other four kits in the basket so customers pick the other packs first",
        "Take apart all five completed kits even though Kits 1, 2, 3, and 5 already match the model",
        "Open Kit 4, replace the unsharpened pencil with a sharpened one, reseal it, and recheck it",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each quality-check finding on a Media Center folder to the exact step on the Model Standard that needs attention.",
      pairs: [
        ["Reading Log sits on top instead of the Map", "Step 1: Handout order"],
        ["Two staples sit sideways near the bottom corner", "Step 2: Alignment and stapling"],
        ["Blue grade-6 sticker is pasted upside down on the back", "Step 3: Label placement"],
        ["Pages are crooked with corners sticking out past the folder edge", "Step 2: Alignment and stapling"],
      ],
    },
    check: {
      prompt:
        "When you finish a three-step work task, why should you hold your item next to the model rather than trusting your memory of the steps?",
      choices: [
        "Side-by-side comparison exposes small slips in order, fastening, or labeling that memory often glosses over",
        "Holding an item beside the model guarantees you never have to read written job directions",
        "Supervisors only inspect the very first item in a batch and ignore the remaining finished items",
      ],
      correct: 0,
    },
    reteach:
      "Memory tends to fill in what we meant to do instead of what is actually in front of us. To train a sharp inspection eye, touch or point to each feature on the model first—order, fastener, label—then immediately check that exact same spot on your own finished piece. If a piece does not match, repair just the part that is off and run one quick second check before putting it in the Turn-In Tray.",
    transfer: {
      setting: "Community food pantry bagging shift",
      prompt:
        "At a neighborhood food pantry, Sam follows a three-step bag model: two canned items on the bottom, dry pasta in the middle, bread on top, and a dated pantry tag tied to the handle. Checking his fifth bag against the model, he notices the bread is packed under the cans. How should he handle it?",
      choices: [
        "Leave the bag as packed because the shopper will unpack all four groceries at home anyway",
        "Repack the fifth bag with cans on the bottom and bread on top, then verify the dated handle tag",
        "Remove the dated handle tag from the bag so volunteers know that bag has a different layout",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Elena assembles science-fair welcome badges in three steps: print name centered, punch one hole at the top center, and thread a blue lanyard through cleanly. Comparing her finished batch against the model badge, she finds one badge with a smudged name and an unthreaded lanyard. Which action best demonstrates a complete pre-submission quality check?",
      choices: [
        "Hand in the entire batch and ask the coordinator to notice any smudges during registration",
        "Thread the lanyard onto the smudged badge without reprinting so at least two steps match",
        "Reprint the smudged badge cleanly, punch the top hole, thread the lanyard, and recheck against the model",
      ],
      correct: 2,
      rubric: {
        what: "comparing a completed multi-step work product side by side with a model and repairing discrepancies before turn-in",
        notYet:
          "Submits completed work without checking it against the model, leaving visible order, fastening, or labeling errors uncorrected.",
        partly:
          "Notices one mismatch when comparing to the model but leaves a second discrepancy uncorrected or needs a cue to recheck after fixing.",
        yes: "Systematically compares each step of finished work against the model, repairs every discrepancy accurately, and verifies the match before submission.",
      },
    },
  },

  "aivo.life.6.complete-class-jobs": {
    materials:
      "six-week class job tracker, posted job-steps card, substitution request slip, and AAC or text check-in message",
    stimulus:
      "Period 4 Class Job Log — Chromebook Cart Manager (Weeks 1–6)\nChecklist: (1) All 24 slots plugged in  (2) Cords tucked inside bays  (3) Cart locked & wall plug switched ON\nWeek 1: Mon ✓ | Tue ✓ | Wed ✓ | Thu ✓ | Fri ✓\nWeek 2: Mon ✓ | Tue ✓ | Wed Absent (sub notified) | Thu ✓ | Fri ✓\nWeek 3: Mon ✓ | Tue ✓ | Wed Missed cord check | Thu ✓ | Fri ✓\nWeek 4: Mon ✓ | Tue Missed wall switch | Wed [Today]",
    teach:
      "Doing a classroom job well on Day 1 is easy, but real dependability shows up across an entire six-week grading period. A simple weekly job log turns memory into clear evidence: every day you mark each checklist step done, spot patterns if a step keeps slipping, and record when you are absent so a backup partner can cover cleanly. If your log shows you forgot the final wall switch twice in two weeks, that record is not bad news—it is a signal to adjust your closing cue, like checking the green power light before walking away.",
    guided: {
      prompt:
        "Looking at the Chromebook Cart Manager log through Week 4 Tuesday, the student has already missed two different closing steps in Weeks 3 and 4. What is the strongest way to use this record starting Wednesday?",
      choices: [
        "Erase the missed notes from Weeks 3 and 4 so the grading-period chart looks spotless",
        "Stop signing the daily job log and only report to the teacher at the end of Week 6",
        "Add a quick final scan of the cords and wall power switch before marking each day complete",
      ],
      correct: 2,
      hint: "Look at what the Week 3 and Week 4 notes have in common—both happened at the closing check of the cart.",
    },
    practice: {
      prompt:
        "Marcus is the homeroom recycling coordinator for the grading period and knows on Monday that he has a Wednesday afternoon dental appointment. How should he keep his assigned class job reliable?",
      choices: [
        "Use his class job slip, speech, or AAC message on Tuesday to arrange coverage with the backup helper and note it on the log",
        "Wait until Thursday morning to empty both Wednesday and Thursday bins without telling anyone ahead of time",
        "Ask the teacher to reassign his job to another classmate permanently because he has one afternoon appointment",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each multi-week classroom job situation to the record-keeping or follow-through action that keeps the job reliable.",
      pairs: [
        ["Planned absence for a family appointment on Thursday", "Arrange the backup partner ahead of time and log the handoff"],
        ["Log shows the cart lock was skipped two Fridays in a row", "Add a visual reminder card right on the cart handle for Fridays"],
        ["Completed all three checklist steps accurately before dismissal", "Initial the daily log immediately after the final check"],
        ["Noticed a frayed charging cable inside Slot 14", "Report the damaged cord to the teacher and note Slot 14 on the log"],
      ],
    },
    check: {
      prompt:
        "What is the main advantage of keeping a dated job log across an entire grading period?",
      choices: [
        "It lets students trade jobs every other afternoon without telling the teacher",
        "It tracks consistency over time and reveals specific steps that need a stronger routine cue",
        "It replaces the posted step checklist so students can invent new job steps each week",
      ],
      correct: 1,
    },
    reteach:
      "Recurring jobs rarely fall apart all at once; they usually drift one skipped step at a time during busy weeks. Anchor your class job to a consistent transition cue—such as the five-minute cleanup chime—and keep your checklist right where the job happens. Reviewing your log every Friday lets you celebrate steady streaks and tighten up any single step that started slipping.",
    transfer: {
      setting: "School garden watering rotation",
      prompt:
        "During a month-long school garden rotation, Keisha notices on the shed clipboard that she forgot to shut off the hose valve twice during rainy weeks when she skipped watering half the beds. How can she use that log to stay dependable for the rest of the month?",
      choices: [
        "Stop writing notes on the shed clipboard during rainy weeks so the page stays tidy",
        "Skip checking the garden altogether whenever the forecast mentions light clouds",
        "Check the hose valve on every shift—rain or shine—and initial the valve line before locking the shed",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "In Week 5 of his six-week library-return cart job, Jordan checks his log and sees he finished every morning run on time except Tuesdays, when band rehearsal runs close to first period. Which plan keeps his job reliable through Week 6?",
      choices: [
        "Coordinate with the teacher to shift his Tuesday cart check to homeroom or swap Tuesdays with the backup partner, and record the plan on the log",
        "Leave Tuesday's returned books stacked on the counter and wait to shelve them whenever he finishes band on Wednesday",
        "Check off Tuesday in advance on Monday afternoon so his weekly grading-period record shows zero blank boxes",
      ],
      correct: 0,
      rubric: {
        what: "maintaining a recurring multi-week job using a checklist log, troubleshooting recurring misses, and arranging coverage when absent",
        notYet:
          "Performs the assigned job irregularly, omits log entries, or leaves absences and recurring skipped steps unaddressed.",
        partly:
          "Completes the job accurately on routine days and logs progress, needing a prompt to solve a recurring bottleneck or plan coverage.",
        yes: "Consistently follows the posted job checklist across weeks, uses the log to spot and fix recurring slips, and communicates planned handoffs proactively.",
      },
    },
  },

  "aivo.life.6.cook-stovetop-supervised": {
    materials:
      "stovetop safety checklist, kitchen timer, potholders, long-handled spoon, and adult-supervision check-in card",
    stimulus:
      "Supervised Stovetop Plan — Vegetable Soup (Adult in Kitchen)\nSetup: Tie back hair/sleeves | Clear towels & wrappers 12 inches from burners | Turn pot handle inward | Confirm adult is present.\nCooking: Set front-right burner to Medium (5) | Start timer for 8 minutes once simmering (5:12 PM -> 5:20 PM) | Stir with long spoon using potholder.\nShutoff Check: Turn dial firmly to OFF | Confirm burner indicator light is dark | Slide pot to cool back burner or trivet | Confirm shutoff with adult.",
    teach:
      "Cooking a hot dish on the stovetop builds real kitchen independence when you run the exact same safety routine from setup through shutoff. Before turning any knob, make sure your supervising adult is nearby, flammable towels and sleeves are clear of the heating zone, and the pot handle angles inward so nobody bumps it off the range. While cooking, set a physical or digital timer instead of relying on guesswork, and stay in the kitchen the whole time the burner is active. When the timer chimes, turn the dial all the way to OFF, visually verify the indicator light and burner element, and move the hot pot to a safe resting spot before serving.",
    guided: {
      prompt:
        "At 5:12 PM, Luis brings his vegetable soup to a gentle simmer with his dad at the kitchen table and sets the timer for 8 minutes. As he reaches for a spoon, he notices a paper towel sitting two inches from the active burner and the pot handle sticking out into the walkway. What should he fix first?",
      choices: [
        "Move the paper towel well away from the stove and turn the pot handle inward over the counter",
        "Turn the burner up to High so the soup finishes earlier before the paper towel warms up",
        "Walk into the living room to ask his sister for a different ladle while the pot stays simmering",
      ],
      correct: 0,
      hint: "Check the Setup rules on the Stovetop Plan—clear flammable items and angle handles inward right away.",
    },
    practice: {
      prompt:
        "The timer chimes at 5:20 PM for Luis's soup. He ladles a bowl of soup while the burner dial is still on Low, then turns around to grab crackers. Using the Shutoff Check, what critical step did he miss?",
      choices: [
        "Putting the cold soup pot directly into the refrigerator while steam is still rising",
        "Turning the burner dial firmly to OFF, verifying the indicator light is dark, and sliding the pot off the hot element",
        "Leaving the kitchen timer running for another eight minutes so the bowl stays warm on the table",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each stovetop action to the phase of a supervised cooking routine where it belongs.",
      pairs: [
        ["Clear cloth towels away from burners and confirm an adult is nearby", "Before turning on heat"],
        ["Set the 8-minute timer and stir slowly using a potholder", "While cooking on the burner"],
        ["Turn the dial to OFF and verify the burner light is dark", "Shutoff safety check"],
        ["Angle the saucepan handle inward away from the stove edge", "Before turning on heat"],
      ],
    },
    check: {
      prompt:
        "Why should you verify both the dial position and the burner indicator light—even if you are sure you twisted the knob?",
      choices: [
        "Because stove dials only lock in place after you open the oven door",
        "Because indicator lights tell you whether the soup needs extra salt",
        "Because knobs can stop on Low instead of OFF, and a two-point check prevents leaving a burner hot",
      ],
      correct: 2,
    },
    reteach:
      "Treat every supervised stovetop session like a pilot's pre-flight and shutdown list: clear space, inward handle, adult nearby, timer set, dial OFF, light dark. If you cook seated or use an induction burner on a lower counter for easier reach, the same six checkpoints apply—never reach across an active front burner, and keep potholders dry so steam does not transfer heat to your hands. Saying or tapping 'Dial OFF, light off' out loud or on your AAC device locks in the final habit.",
    transfer: {
      setting: "Family brunch making scrambled eggs",
      prompt:
        "During Sunday brunch with her aunt nearby, Chloe finishes cooking scrambled eggs in a skillet and scoops them onto plates. The electric coil still glows faint orange because the dial stopped just past Low. What should she do right away?",
      choices: [
        "Twist the dial firmly to OFF, confirm the indicator light goes dark, and slide the skillet onto a cool burner",
        "Pour cold sink water onto the glowing orange coil so the surface cools down immediately",
        "Drape a damp dish towel over the skillet handle while leaving the coil plugged in on Low",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "With his uncle working at the kitchen counter, Omar wants to heat tomato pasta sauce on the front-left burner for 6 minutes starting at 6:05 PM. Which complete sequence manages the burner safely from setup to shutoff?",
      choices: [
        "Turn the burner on High first, look for a potholder in another room, and turn off the dial after eating dinner",
        "Clear towels and angle the handle inward, set Medium heat and a 6-minute timer until 6:11 PM, then turn the dial to OFF, confirm the light is dark, and move the pot to a trivet",
        "Leave the pot handle over the front edge for easy lifting, guess when 6 minutes pass, and switch the burner down to Warm overnight",
      ],
      correct: 1,
      rubric: {
        what: "managing a supervised stovetop task safely across setup, timed cooking, and verified burner shutoff",
        notYet:
          "Starts heating without adult presence or clear surroundings, leaves handles protruding, or forgets to verify burner shutoff.",
        partly:
          "Follows setup and timed cooking steps safely but needs a reminder to verify both the OFF dial and dark indicator light at shutoff.",
        yes: "Independently prepares a clear workspace with adult supervision, manages heat with a timer, and completes a verified dial-and-indicator shutoff check.",
      },
    },
  },

  "aivo.life.6.debit-card-basics": {
    materials:
      "practice debit card, mock payment keypad with privacy shield, sample store receipt, and AAC or checkout script card",
    stimulus:
      "Book Fair Debit Checkout — Cedar Market Terminal\nItems: Paperback Novel $9.50 + Sketchbook $5.25 = Total $14.75\nChecking Balance Before Purchase: $32.00 -> Expected After: $17.25\nTerminal Steps: (1) Check amount on screen ($14.75)  (2) Tap or insert chip card  (3) Shield keypad with your free hand while entering 4-digit PIN—never say it aloud  (4) Remove card when screen says Approved  (5) Take and check the receipt.",
    teach:
      "A debit card pulls money straight from your checking account, so every tap or chip purchase requires two habits: verifying the dollar amount and guarding your PIN. Before touching the terminal, read the total on the screen—for instance, checking that a $9.50 novel plus a $5.25 sketchbook really equals $14.75—so you catch scanning errors right away. When the keypad prompts for your four-digit PIN, stand close to the reader, shield the keys with your other hand or card sleeve, and keep your number completely silent and private. Finally, wait for the Approved message, put your card safely back in your wallet, and keep the receipt so you can confirm your remaining balance ($17.25).",
    guided: {
      prompt:
        "At the book fair checkout, Maya sees $14.75 on the terminal screen and inserts her debit card. A classmate standing right behind her in line leans forward near the keypad as the screen asks for Maya's PIN. What should Maya do?",
      choices: [
        "Say her four-digit PIN clearly to the cashier so the cashier can type it into the register",
        "Cup her free hand over the keypad to block the view, enter her PIN silently, and wait for Approved",
        "Cancel the purchase immediately and hand her debit card to the classmate behind her to hold",
      ],
      correct: 1,
      hint: "Step 3 on the terminal guide explains how to keep your PIN private even in a busy checkout line.",
    },
    practice: {
      prompt:
        "Ben buys a $6.25 bus pass holder and a $3.50 lanyard ($9.75 total) using his practice debit card. The terminal beeps 'Approved — Remove Card' and prints a receipt. Which closing steps finish the debit purchase cleanly?",
      choices: [
        "Walk away while the card stays in the chip reader and leave the receipt for the next shopper",
        "Ask the cashier to write his PIN on the back of the receipt so he remembers it next visit",
        "Pull his card out promptly, tuck it into his wallet, and check that the receipt shows $9.75",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each debit-checkout behavior into Safe Payment Habit or Privacy and Money Risk.",
      pairs: [
        ["Shielding the keypad with your hand while typing your PIN", "Safe Payment Habit"],
        ["Writing your 4-digit PIN on a sticky note taped to your card", "Privacy and Money Risk"],
        ["Checking the screen total before tapping or inserting your card", "Safe Payment Habit"],
        ["Tossing your card receipt in the parking lot without checking the total", "Privacy and Money Risk"],
      ],
    },
    check: {
      prompt:
        "Why is checking the terminal screen and keeping your receipt especially important when paying with a debit card?",
      choices: [
        "Debit purchases withdraw money directly from your checking account, so verifying totals protects your balance",
        "Stores automatically refund every debit receipt at the end of the week without asking",
        "Checking the screen increases your checking account balance every time you tap the reader",
      ],
      correct: 0,
    },
    reteach:
      "Remember the three-word debit rhythm: Check, Shield, Keep. First, check that the screen total matches your items; second, shield your keypad entry so nobody nearby—friend or stranger—sees your PIN; third, keep both your card and your receipt before stepping away from the counter. If a keypad is mounted too high for seated reach, you have every right to ask the clerk via speech, card, or AAC to tilt or hand down the tethered terminal so you can enter your PIN privately yourself.",
    transfer: {
      setting: "Neighborhood pharmacy self-checkout",
      prompt:
        "At a pharmacy self-checkout, Ava uses a wheelchair and notices the pinned keypad is angled upward where shoppers behind her could easily see her numbers. Her total is $11.40 for bandages and lip balm. What is her best move?",
      choices: [
        "Read her PIN aloud to an employee across the aisle so she does not have to reach the pad",
        "Ask the attendant to tilt the tethered terminal down to her level, shield the keys while entering her PIN, and take her card and receipt",
        "Skip entering her PIN and walk out with the bag while the terminal still flashes Insert Card",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Starting with $32.00 in his youth checking account, Mateo buys a $9.50 paperback and a $5.25 sketchbook ($14.75 total) at a practice terminal. Which response demonstrates every part of a safe debit payment?",
      choices: [
        "Tap the card without looking at the screen, whisper his PIN to a friend standing nearby, and decline the receipt",
        "Insert the card, ask the cashier to guess his PIN from his birthday, and check his balance next month",
        "Confirm $14.75 on the screen, shield the keypad while entering his PIN privately, retrieve his card on Approved, and keep the receipt showing $17.25 remaining",
      ],
      correct: 2,
      rubric: {
        what: "completing a debit terminal payment while verifying the total, shielding the PIN, retrieving the card, and keeping the receipt",
        notYet:
          "Enters a PIN openly in others' view, shares the PIN aloud, or walks away without verifying the amount or retrieving the card and receipt.",
        partly:
          "Completes the tap or chip entry accurately and takes the receipt, needing a cue to shield the keypad or confirm the displayed total first.",
        yes: "Independently confirms the screen total, shields private PIN entry, retrieves the card upon approval, and keeps the receipt to verify the charge.",
      },
    },
  },

  "aivo.life.6.first-aid-burns-nosebleeds": {
    materials:
      "laminated first-aid quick card (minor burns & nosebleeds), clean tissues, cool-water sink station, and adult-alert card or AAC button",
    stimulus:
      "First-Aid Quick Guide — Minor Burns & Nosebleeds\nMINOR BURN (small red patch, no blistering): Run cool (not icy) tap water over the spot for 10–15 minutes | Never use butter, oil, or ice | Cover loosely with a clean bandage if needed.\nGET AN ADULT RIGHT AWAY IF: Burn blisters, turns white/charred, is larger than your palm, or is on the face, hands, or joints.\nNOSEBLEED: Sit upright and lean slightly FORWARD | Pinch the soft lower part of the nose for 10 minutes | Breathe through your mouth | Never tilt your head back.\nGET AN ADULT RIGHT AWAY IF: Bleeding lasts over 15–20 minutes, follows a head hit, or causes dizziness.",
    teach:
      "Knowing the right first step for a minor burn or nosebleed keeps a small injury calm and prevents common myths from making it worse. For a small, mild burn with intact skin, run cool—never freezing icy—water over the area for ten to fifteen minutes, skipping home remedies like butter or toothpaste that trap heat. For a nosebleed, sit upright, lean slightly forward so blood drains into a tissue instead of down your throat, and pinch the soft lower part of the nose steadily for ten minutes. Just as important as the first step is knowing the red-flag lines—blisters, facial burns, head impacts, dizziness, or bleeding that will not stop—that mean getting an adult or school nurse immediately.",
    guided: {
      prompt:
        "During art club, Sam accidentally brushes his wrist against a warm glue-gun tip, leaving a small red spot with no blistering. Using the First-Aid Quick Guide, what should he do first?",
      choices: [
        "Press a handful of ice cubes directly onto the red skin for two minutes",
        "Spread butter or hand lotion over the wrist to seal the heat inside",
        "Hold the wrist under cool running tap water for 10 to 15 minutes and tell the club adult",
      ],
      correct: 2,
      hint: "Check the Minor Burn section on the guide—cool tap water eases heat safely without harming the skin.",
    },
    practice: {
      prompt:
        "Noah gets a sudden nosebleed while reading in the school library. A friend suggests tipping his head all the way back to stop the drips. What should Noah actually do?",
      choices: [
        "Sit upright, lean slightly forward with tissues, pinch the soft lower nose steadily for 10 minutes, and alert the librarian",
        "Tilt his head straight back toward the ceiling and swallow until the bleeding slows down",
        "Lie flat on his back on the library carpet and pack hard paper wads high inside his nose",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each first-aid scenario into First Step You Can Start or Get an Adult Immediately.",
      pairs: [
        ["Small red fingertip bump from a warm muffin pan, no blisters", "First Step You Can Start"],
        ["Nosebleed that started right after colliding heads during gym", "Get an Adult Immediately"],
        ["Routine dry-air nosebleed while sitting calmly at a desk", "First Step You Can Start"],
        ["Steam burn across the palm that immediately forms clear blisters", "Get an Adult Immediately"],
      ],
    },
    check: {
      prompt:
        "Why does the First-Aid Quick Guide instruct leaning slightly forward rather than tilting your head back during a nosebleed?",
      choices: [
        "Because leaning forward makes your nose stop needing any gentle pinch pressure",
        "Because leaning forward keeps blood from draining down your throat, which can trigger coughing or nausea",
        "Because tilting your head back makes cool tap water run into your ears",
      ],
      correct: 1,
    },
    reteach:
      "Memorize two crisp pairs that cut through panic: 'Burn = Cool water, no ice or grease' and 'Nosebleed = Forward and pinch soft part.' Pair those with the escalation rule: any time a burn blisters or covers a large or sensitive spot, or a nosebleed follows a hit, makes you dizzy, or runs past 15 minutes, signal an adult right away using speech, an alert card, a text, or your AAC device.",
    transfer: {
      setting: "Dry winter evening at home",
      prompt:
        "While studying at home, Leah gets a nosebleed, sits forward, and pinches the soft lower part of her nose for a full 15 minutes. When she checks, blood is still dripping steadily and she starts feeling lightheaded. What is her next step?",
      choices: [
        "Switch to tilting her head backward and wait another thirty minutes alone in her room",
        "Hold an ice cube directly inside her nostril and go lie down under her blanket",
        "Call or alert her parent right away—or use her phone/AAC alert—because persistent bleeding and dizziness require adult medical help",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "While helping unload warm pans at home, Rosa's forearm touches a hot baking rack, raising a blistered patch the size of her palm. Which response shows accurate first-aid judgment?",
      choices: [
        "Alert an adult right away while cooling the area gently with cool water—no ice, no butter, and never pop the blister",
        "Rub cooking oil onto the blistered skin and wrap it tightly with tape without telling anyone",
        "Hold frozen peas straight on the bare blister until the skin turns numb, then ignore it",
      ],
      correct: 0,
      rubric: {
        what: "selecting safe initial first-aid steps for minor burns and nosebleeds and identifying when immediate adult help is required",
        notYet:
          "Chooses unsafe myths such as ice, butter, or tilting the head back, or misses red-flag symptoms that require adult help.",
        partly:
          "Selects the correct initial step for a minor burn or nosebleed but needs a cue to recognize when to escalate to an adult.",
        yes: "Accurately matches cool-water care for minor burns and forward-leaning pinch for nosebleeds, avoids myths, and escalates red flags immediately.",
      },
    },
  },

  "aivo.life.6.follow-label-warnings": {
    materials:
      "three mock household product labels (glass cleaner, bleach wipe, toaster oven card), highlighter strip, and safety decision chart",
    stimulus:
      "Household Product & Appliance Warning Labels\n• Bleach Spray: 'DANGER — Corrosive. Do NOT mix with ammonia or vinegar (releases toxic gas). Use in ventilated room. Wear gloves.'\n• Aerosol Dusting Spray: 'WARNING — Flammable contents under pressure. Keep away from heat, sparks, and open flames.'\n• Countertop Toaster Oven: 'CAUTION — Hot exterior surfaces. Keep 6 inches from cabinets and curtains. Unplug before cleaning; never immerse in water.'",
    teach:
      "Warning labels on household cleaners and appliances are not fine print to skip—they are direct instructions designed to stop a routine chore from becoming an emergency. Before opening a bottle or plugging in an appliance, scan for the bold signal word—CAUTION, WARNING, or DANGER—and read the exact rule right underneath it. One line on a label can change your entire plan: it might tell you never to mix two sprays, to keep an aerosol away from a warm stove, or to unplug a toaster oven before wiping crumbs out. Stopping when a label flashes a hazard is smart problem-solving, not hesitation.",
    guided: {
      prompt:
        "Jordan wants to scrub a stubborn stain on the kitchen counter and grabs both the Bleach Spray and a bottle of vinegar cleaner to make a stronger mix. Checking the Bleach Spray label, what must Jordan do?",
      choices: [
        "Stop and use only one product with fresh air and gloves, never mixing bleach with vinegar or ammonia",
        "Spray both products onto the counter together as long as he rinses the sponge with warm water",
        "Pour the bleach and vinegar into a separate bucket outside so the fumes stay in the yard",
      ],
      correct: 0,
      hint: "Read the bold DO NOT line on the Bleach Spray label—mixing those chemicals creates toxic gas.",
    },
    practice: {
      prompt:
        "Crumbs have built up inside the countertop toaster oven, and Hannah wants to wipe the crumb tray clean while the unit is still plugged into the wall outlet. Using the Toaster Oven label, what change does she need to make first?",
      choices: [
        "Set the toaster oven dial to the lowest toast setting so the crumbs loosen up easily",
        "Unplug the toaster oven, make sure it is completely cool, and wipe the tray without submerging the unit",
        "Dunk the entire toaster oven briefly in soapy dishwater to wash every corner at once",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each product or appliance warning phrase to the safe adjustment it requires before you start.",
      pairs: [
        ["'Do NOT mix with ammonia or vinegar'", "Use only one cleaner and rinse surfaces thoroughly with water"],
        ["'Flammable contents under pressure'", "Keep the can far from stoves, candles, and space heaters"],
        ["'Unplug before cleaning; never immerse'", "Pull the plug from the wall and use a slightly damp cloth only"],
        ["'Keep 6 inches from cabinets and curtains'", "Pull the appliance forward onto clear counter space before turning on"],
      ],
    },
    check: {
      prompt:
        "Why do product labels highlight signal words like CAUTION, WARNING, and DANGER at the top of the safety box?",
      choices: [
        "To show which brand costs the least per ounce on a grocery store shelf",
        "To advertise that the chemical works faster when sprayed in a closed closet",
        "To draw your eye straight to the hazard level and specific action needed to prevent injury",
      ],
      correct: 2,
    },
    reteach:
      "Make it a two-second habit before touching a spray trigger or power switch: 'Find the box, read the bold line, change your plan if needed.' If the print on a bottle is tiny, use a phone camera zoom, magnifier, or ask an adult to read the warning aloud—protecting your eyes, lungs, and hands is always worth the extra pause.",
    transfer: {
      setting: "Garage craft table with spray adhesive",
      prompt:
        "While building a poster board model in a closed utility room near a running space heater, Eli reads the spray-adhesive can: 'WARNING — Flammable vapor. Use outdoors or with open windows.' How should Eli respond?",
      choices: [
        "Move the project outside or beside an open window far from the space heater before spraying",
        "Spray the adhesive quickly near the space heater so the warm air dries the poster faster",
        "Turn the label away from the heater and finish spraying inside the closed utility room",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Before plugging in a countertop toaster oven pushed tight against a cloth kitchen curtain, Devon reads the label: 'Keep 6 inches from cabinets and curtains. Hot exterior surfaces.' Which action applies that warning accurately?",
      choices: [
        "Leave the toaster pushed against the curtain but stay nearby to watch for smoke",
        "Slide the toaster oven onto clear counter space at least 6 inches from the curtain and cabinets before turning it on",
        "Drape a damp dish towel over the top of the toaster oven so the curtain stays cooler",
      ],
      correct: 1,
      rubric: {
        what: "locating warning statements on household chemical or appliance labels and modifying actions to eliminate the stated hazard",
        notYet:
          "Starts using a product or appliance without consulting its warning box, or proceeds with a prohibited mix or placement.",
        partly:
          "Identifies the signal word on the label when prompted, needing guidance to translate the warning into a safe adjustment.",
        yes: "Independently locates label warnings before use and changes product choice, placement, ventilation, or unplugging steps to match the rule.",
      },
    },
  },

  "aivo.life.6.keep-personal-calendar": {
    materials:
      "weekly paper or digital personal calendar, color-coded chore/activity tags, pencil or edit tool, and daily check-in reminder",
    stimulus:
      "Avery's Weekly Calendar — Oct 12 to Oct 18\n• Mon: 3:30 PM Homework | 6:00 PM Clear & load dishwasher\n• Tue: 3:30–4:45 PM Robotics Club | 7:00 PM Pack PE clothes\n• Wed: 3:30 PM Late Bus home (arrives 4:30 PM) | 5:30 PM Fold laundry\n• Thu: 3:45–5:00 PM Band Practice | 6:30 PM Feed dog & refill water\n• Fri: 7:00 PM Take recycling bin to curb\n• Sat: 10:00 AM–12:00 PM Library Volunteer Shift",
    teach:
      "Keeping one personal calendar—whether on paper, a wall whiteboard, or a phone app—gives you a single reliable place to see every chore and commitment for the week. A calendar only helps if you do two things: check it once at the same time every day (like right after breakfast or right after school) and update it immediately whenever a plan changes. When a dentist appointment moves onto Thursday afternoon or a late bus shifts Wednesday chores, updating the calendar right away reveals conflicts before they turn into missed promises or last-minute stress.",
    guided: {
      prompt:
        "On Tuesday evening, Avery learns that a dentist appointment was rescheduled to Thursday at 4:15 PM. Checking Avery's Weekly Calendar, what conflict appears and how should Avery update the plan?",
      choices: [
        "Keep Thursday unchanged on the calendar because 4:15 PM happens before band practice starts",
        "Spot the overlap with 3:45–5:00 PM Band Practice, enter the 4:15 PM dentist visit, and message the band director about missing rehearsal",
        "Delete Saturday's library shift instead so the total number of calendar boxes stays the same",
      ],
      correct: 1,
      hint: "Compare Thursday 4:15 PM against the time block already listed on Thursday on Avery's calendar.",
    },
    practice: {
      prompt:
        "On Wednesday morning, school announces that the late bus will run 30 minutes later than usual, dropping Avery off at 5:00 PM instead of 4:30 PM, and Avery still needs 45 minutes for math homework before folding laundry. How should Wednesday's calendar be adjusted?",
      choices: [
        "Leave 5:30 PM laundry as written and hope homework magically finishes on the bus ride",
        "Cross off folding laundry for the whole week without telling anyone at home",
        "Update arrival to 5:00 PM, schedule homework 5:00–5:45 PM, and shift laundry folding to 5:45 PM",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each weekly schedule change to the calendar habit that keeps commitments accurate.",
      pairs: [
        ["Coach texts that Tuesday Robotics now ends at 5:15 PM", "Edit Tuesday's end time immediately while reading the message"],
        ["Start of every morning before leaving for school", "Check today's column once to see chores and gear needed"],
        ["Two events land on Thursday at 4:15 PM", "Flag the overlap and notify the adult whose event you will miss"],
        ["Completed Friday's recycling bin chore at 7:00 PM", "Check it off so you know that commitment is finished"],
      ],
    },
    check: {
      prompt:
        "Why does keeping all chores and activities in one single calendar work better than scattering sticky notes across a backpack, fridge, and phone?",
      choices: [
        "One unified calendar lets you spot time overlaps and daily duties at a glance without hunting for missing notes",
        "A single calendar automatically finishes recurring chores whenever you tap a reminder",
        "Sticky notes are never allowed in middle-school lockers or home study spaces",
      ],
      correct: 0,
    },
    reteach:
      "Think of your personal calendar like a train departure board: if half the trains are missing or outdated, riders miss their connections. Pick one format that matches your access needs—a high-contrast weekly grid, a color-coded phone app with chimes, or a laminated dry-erase board—and pair your daily check with a routine you never skip, like packing your backpack.",
    transfer: {
      setting: "Holiday week with shifted trash pickup",
      prompt:
        "During a Monday-holiday week, city recycling pickup shifts from Saturday morning to Sunday morning, meaning the curb bin goes out Saturday at 7:00 PM instead of Friday at 7:00 PM. How should Avery update the personal calendar?",
      choices: [
        "Keep recycling on Friday night so the calendar matches last week's layout exactly",
        "Move the 7:00 PM recycling chore from Friday to Saturday for that week so the curb bin goes out on the right night",
        "Erase the entire week's calendar and wait until normal pickup returns the following month",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "On Thursday morning, Avery checks the calendar and remembers that Friday's robotics team added a 4:00–5:30 PM build session, while Avery's recycling chore sits at 7:00 PM Friday. Which calendar update keeps the week accurate and realistic?",
      choices: [
        "Leave the new robotics session off the calendar because Avery plans to remember it in her head",
        "Cancel the 7:00 PM recycling chore even though robotics ends an hour and a half earlier",
        "Add 4:00–5:30 PM Robotics Build to Friday, verify it leaves plenty of buffer before 7:00 PM recycling, and check Friday morning for robotics gear",
      ],
      correct: 2,
      rubric: {
        what: "maintaining one personal weekly calendar, checking it daily, and updating entries accurately when plans shift",
        notYet:
          "Relies on memory alone or leaves calendar entries unchanged when schedule shifts create conflicts.",
        partly:
          "Records weekly chores and activities on one calendar, needing a reminder to check daily or resolve an overlapping update.",
        yes: "Consistently checks one personal calendar each day, records schedule changes promptly, and spots and resolves time conflicts.",
      },
    },
  },

  "aivo.life.6.match-interests-jobs": {
    materials:
      "interest-and-strength picture/text inventory, job-family comparison cards (outdoors, tech/repair, helping/care, design/media), and AAC or highlighter tool",
    stimulus:
      "My Interest & Strength Snapshot — Sample Inventory\n• Enjoys: Fixing bikes and gadgets | Working with step-by-step diagrams | Spending time in quiet workshops or outdoors\n• Strengths: Patient troubleshooting | Careful measuring | Organizing tools neatly\n• Less Preferred: Crowded noisy sales floors | Talking nonstop to large groups\nJob Families to Explore: (A) Skilled Trades & Repair  (B) Retail & Hospitality  (C) Parks & Horticulture  (D) Stage Performance",
    teach:
      "Exploring future careers in sixth grade does not mean locking into one job for life—it means learning how to connect what you genuinely enjoy and do well to broad job families worth investigating. An interest-and-strength inventory separates two useful clues: the tasks that energize you (like troubleshooting electronics, caring for animals, or designing graphics) and the work environments where you focus best (like quiet labs, outdoor parks, or lively teams). Matching those clues to job families helps you pick electives, clubs, and shadow visits that actually fit you instead of copying whatever jobs sound popular.",
    guided: {
      prompt:
        "Review the Interest & Strength Snapshot showing a student who loves fixing gadgets, reading step-by-step diagrams, and working in quieter spaces rather than crowded sales floors. Which job family is the strongest match to explore first?",
      choices: [
        "Retail & Hospitality working a loud holiday checkout line",
        "Stage Performance speaking nonstop in front of huge theater crowds",
        "Skilled Trades & Repair such as bicycle tech, electronics repair, or lab equipment maintenance",
      ],
      correct: 2,
      hint: "Pair the student's enjoyment of troubleshooting and diagrams with the job family built around hands-on repair.",
    },
    practice: {
      prompt:
        "Camila checks off these strengths on her picture-and-text inventory: listening calmly to friends, organizing book shelves accurately, and using clear visual signs to guide visitors. Which career cluster matches her profile best?",
      choices: [
        "Library, museum guest services, or school support roles that combine organization with one-on-one helping",
        "Long-haul solo freight driving across empty highways with zero visitor contact",
        "High-altitude steel welding on windy skyscraper beams with loud heavy machinery",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each student strength-and-interest profile to the job family that fits it most closely.",
      pairs: [
        ["Loves caring for plants, tracking weather, and working outdoors", "Parks, Gardening, and Conservation"],
        ["Enjoys sketching layouts, choosing colors, and editing short videos", "Design and Digital Media"],
        ["Likes solving logic puzzles, testing apps, and spotting data errors", "Technology and Computing Support"],
        ["Enjoys prepping ingredients carefully and following timed recipes", "Culinary and Food Services"],
      ],
    },
    check: {
      prompt:
        "Why is it helpful to look at BOTH what you enjoy doing and the work environment you prefer when exploring job families?",
      choices: [
        "Because middle schoolers have to sign a permanent career contract before seventh grade",
        "Because a role fits much better when the daily tasks and the setting—noise, pace, teamwork—both match your strengths",
        "Because every job inside a job family requires the exact same voice and physical mobility",
      ],
      correct: 1,
    },
    reteach:
      "Think of job matching as a two-key lock: Key 1 is your favorite kind of action (building, helping, organizing, creating, investigating), and Key 2 is your preferred setting (outdoors, quiet room, active team, screen-based). Remember that nearly every job family includes roles accessible with speech, AAC, keyboards, or mobility tools—start from your strengths, then explore real jobs within that cluster.",
    transfer: {
      setting: "Middle-school career fair booth choices",
      prompt:
        "At the school career fair, Malik has time to visit two booths. His inventory highlights coding simple games, typing clear instructions via his tablet, and working steadily at a desk. Which two booths fit his profile best?",
      choices: [
        "Wildfire smoke-jumper crew and amusement-park ride announcer",
        "Loud restaurant dish-pit supervisor and stadium parking attendant",
        "Software QA tester and digital accessibility/web-design specialist",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Tariq's inventory shows strong animal-care empathy, careful record-keeping, and comfort working alongside one or two calm teammates. Which job-family exploration plan reflects his strengths accurately?",
      choices: [
        "Explore veterinary assistant, animal shelter care tech, or wildlife rehab roles where calm observation and accurate care logs matter",
        "Choose concert-hall ticket shouting solely because his cousin worked there for one summer",
        "Skip exploring any job families until after high school because interests never guide electives or clubs",
      ],
      correct: 0,
      rubric: {
        what: "connecting personal interests, strengths, and setting preferences from an inventory to fitting job families",
        notYet:
          "Selects careers at random or picks roles that directly contradict the stated strengths and environment preferences.",
        partly:
          "Matches one interest to a broad job family but overlooks the work-setting fit or supporting strength on the inventory.",
        yes: "Accurately links multiple inventory strengths, interests, and preferred settings to fitting job families worth exploring.",
      },
    },
  },

  "aivo.life.6.navigate-large-store": {
    materials:
      "color-coded store/mall directory map, 'You Are Here' landmark marker, route-planning card, and AAC or text help script",
    stimulus:
      "Cedar Ridge Supercenter Directory Map (Single Level — Wide Accessible Aisles)\n• South Center: MAIN ENTRANCE & 'YOU ARE HERE' Kiosk\n• Center Atrium: Elevators / Wide Main Crosswalk / Customer Service Desk\n• West Wing (Aisles 1–8): Grocery & Fresh Produce\n• Northwest Corner: Pharmacy & First Aid\n• Northeast Corner: Office Supplies & Electronics\n• East Wall: Sporting Goods\n• North Center: Restrooms & Water Fountain",
    teach:
      "Large stores and malls feel confusing only when you wander aisle by aisle hoping to stumble onto what you need. Start every trip at the directory map by finding the 'You Are Here' marker first, then orienting the map to match what sits straight ahead of you in the real building. Next, locate BOTH of your target departments and trace one logical loop using major landmarks—like the Center Atrium or North Restrooms—so you do not crisscross the entire store twice. Checking overhead aisle signs as you pass each landmark confirms you are still on route and tells you right away if you need to turn.",
    guided: {
      prompt:
        "Standing at the South Main Entrance ('You Are Here'), Zoe needs notebooks from Office Supplies (Northeast Corner) and bandages from Pharmacy (Northwest Corner). Using the directory map, which route reaches both departments smoothly without doubling back?",
      choices: [
        "Head north through the Center Atrium to Northeast Office Supplies, then travel west past the North Restrooms to Northwest Pharmacy",
        "Walk west through Grocery Aisles 1–8, return to the South Entrance, then cross to Sporting Goods and turn south",
        "Go east to Sporting Goods, head straight back out the South Entrance, and ask someone in the parking lot",
      ],
      correct: 0,
      hint: "Trace from South Center -> Northeast -> Northwest along the north corridor so you connect both corners in one smooth path.",
    },
    practice: {
      prompt:
        "Inside the mall, Amir looks at a two-floor directory map: he is on Level 1 near the Fountain Court, and needs to visit the Bookstore (Level 1, East Wing) and the Shoe Store (Level 2, right above the Fountain Court). What route uses the directory landmarks best?",
      choices: [
        "Take the elevator up to Level 2 first, walk to the East Wing looking for the Bookstore, then ride back down",
        "Walk east from the Fountain Court to the Level 1 Bookstore first, return to the Fountain Court elevator or escalator up to Level 2, and enter the Shoe Store",
        "Skip the directory map and check every single Level 1 storefront around all four wings until both shops appear",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each directory-map tool to the navigation question it answers inside a large store or mall.",
      pairs: [
        ["'You Are Here' star marker", "Where am I standing right now before I start moving?"],
        ["Color-coded department legend", "Which wing or zone holds the two sections I need?"],
        ["Elevator, ramp, and restroom icons", "Where are accessible connectors and major landmarks along the route?"],
        ["Overhead hanging aisle signs", "Am I passing the exact landmark I expected on my route?"],
      ],
    },
    check: {
      prompt:
        "Why is locating the 'You Are Here' marker the essential first step before reading any store or mall map?",
      choices: [
        "Because large stores rearrange every department wing and sign every single hour",
        "Because the star marker lists the daily sale prices inside every wing of the store",
        "Because knowing your starting point shows which turn leads straight toward your first landmark",
      ],
      correct: 2,
    },
    reteach:
      "Use the three-step map anchor whenever you walk or roll into a big building: Spot Yourself ('You Are Here'), Spot Both Targets, Pick Your Landmarks. Naming two big landmarks aloud or tapping them on your phone—like 'Atrium, then North Restrooms'—turns a giant warehouse into two short, calm legs. If a wing is closed for cleaning, pause at the nearest directory sign or ask an employee at Customer Service using speech, a printed card, or AAC.",
    transfer: {
      setting: "Large downtown public library",
      prompt:
        "At the main city library, Priya starts at the First-Floor Information Desk and needs Teen Graphic Novels (Second Floor, West Wing) and the Study Rooms (Second Floor, North Hall beside the Elevators). Using the floor directory, what is her clearest plan?",
      choices: [
        "Ride the elevator to Floor 2, spot the Study Rooms beside the North Hall elevator landing, then follow overhead signs to the West Wing for Graphic Novels",
        "Search the entire First-Floor basement archive before checking which floor holds Teen Graphic Novels",
        "Walk up three flights of stairs to Floor 4 and ask patrons where the First-Floor Information Desk went",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Starting at the South Main Entrance of Cedar Ridge Supercenter, Marcus needs fresh apples from West Grocery (Aisles 1–8) and a soccer ball from the East Wall Sporting Goods section. Which plan uses the directory map effectively?",
      choices: [
        "Wander north to the Pharmacy first, then check behind the North Restrooms hoping Sporting Goods moved",
        "Enter the West Wing for Grocery apples first, cut straight across the Center Atrium crosswalk to the East Wall for Sporting Goods, and use overhead signs to verify each turn",
        "Buy the soccer ball online from the entryway bench because the two departments sit on opposite sides of the store",
      ],
      correct: 1,
      rubric: {
        what: "orienting from 'You Are Here' on an indoor directory map and planning a logical landmark-based route to two destinations",
        notYet:
          "Moves through a large store without locating the starting marker or chooses an aimless route unrelated to directory landmarks.",
        partly:
          "Finds one target department on the directory map accurately, needing a prompt to link both targets into an efficient landmark route.",
        yes: "Orients from 'You Are Here', locates both departments accurately, and traces a clear accessible route using major landmarks and overhead signs.",
      },
    },
  },

  "aivo.life.6.present-one-pager": {
    materials:
      "completed one-page student profile (Strengths, Supports That Help, Goals for This Year), highlight tab, and speech/AAC/slide presentation options",
    stimulus:
      "Maya's One-Page Profile — Support & IEP Meeting\n• My Strengths: Creative illustrator | Careful lab partner | Strong oral comprehension when topics connect to visuals\n• Supports That Help Me: Written step-by-step checklists | Quiet test space | Choice to type essays or use voice-to-text\n• My Goal This Year: Independently outline and complete three-paragraph science lab reports using a checklist\n• How I Prefer to Share: Point to highlighted lines on my page, read aloud, or play my recorded AAC/slide summary",
    teach:
      "Your IEP or support meeting is a team conversation about your learning—and a one-page profile helps you take an active seat at the table. Organizing one clean page into three sections—Strengths, Supports That Help, and Goals—lets adults see the whole you instead of just test scores. Presenting your profile never requires giving a long memorized speech: you can read two highlighted bullets, share a slide, point to key lines while an adult reads, or trigger a pre-recorded AAC message. Linking one support directly to your goal—for example, showing how a written checklist helps you build three-paragraph lab reports—shows the team exactly why that support belongs in your plan.",
    guided: {
      prompt:
        "At Maya's support meeting, the science teacher asks how the team can help Maya reach her goal of writing three-paragraph lab reports independently. Using Maya's One-Page Profile, which point should Maya highlight?",
      choices: [
        "Skip mentioning her supports and ask the team to remove science lab reports from sixth grade completely",
        "Point to or share her Supports section—written step-by-step checklists plus typing or voice-to-text—and explain how they support her lab-report goal",
        "Spend the whole meeting listing only subjects she dislikes without showing her strengths or goals",
      ],
      correct: 1,
      hint: "Connect a specific item in Maya's 'Supports That Help Me' box straight to her stated lab-report goal.",
    },
    practice: {
      prompt:
        "Devon feels nervous speaking in front of five adults at his annual plan meeting, even though he built a clear one-page profile about his math strengths and extra-time support. Which presentation approach still lets him lead his part of the meeting?",
      choices: [
        "Leave his one-page profile in his locker so nobody asks him any questions about his goals",
        "Ask to cancel the entire support meeting until he feels comfortable speaking without any notes",
        "Hand copies of his profile around the table and play his pre-recorded AAC or slide bullets—or point to two highlighted lines he wants discussed",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each item from a student's one-page profile to the section where it belongs for a support meeting.",
      pairs: [
        ["'I catch visual patterns quickly and keep group materials organized'", "My Strengths"],
        ["'Larger-print handouts and a 3-minute movement break help me stay focused'", "Supports That Help Me"],
        ["'Check my planner every homeroom so I submit 90% of assignments on time'", "My Goals This Year"],
        ["'Provide written examples alongside spoken math directions'", "Supports That Help Me"],
      ],
    },
    check: {
      prompt:
        "Why is including a 'My Strengths' section on a one-page IEP or support profile just as valuable as listing accommodations?",
      choices: [
        "It helps the team build your plan around real abilities and interests instead of focusing only on challenges",
        "It guarantees you will not need any learning accommodations during middle school",
        "It lets teachers grade your hobbies instead of your class assignments",
      ],
      correct: 0,
    },
    reteach:
      "Before your meeting, pick just three highlights on your one-page profile—one strength you are proud of, one support that genuinely makes work smoother, and one goal you want to hit this semester. Practice sharing those three points in your favorite mode (reading, tapping AAC buttons, sharing a slide, or pointing while a trusted adult co-reads). When adults hear why a support matters directly from you, your plan becomes truly yours.",
    transfer: {
      setting: "Transition meeting with a new robotics coach",
      prompt:
        "Before joining the middle-school robotics club, Jordan wants the coach to know how Jordan works best on build nights. How can Jordan adapt the one-page profile for this new club meeting?",
      choices: [
        "Hand over an unedited twenty-page medical file from elementary school without pointing out key club needs",
        "Share a short one-pager listing wiring strengths, written steps with headphones, and his autonomous-bot goal",
        "Wait until after the robotics season finishes to mention that loud power tools make focusing difficult",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Looking at Maya's One-Page Profile, the team is reviewing whether quiet test space and written checklists should stay in her plan for next term. Which student statement best connects her profile to the meeting decision?",
      choices: [
        "I brought a colored folder to the meeting, so please decide my supports without checking my profile",
        "I only want to talk about my drawing hobby today and let adults guess which classroom tools help me",
        "My profile shows checklists and quiet space help me reach my lab-report goal, so I want both kept",
      ],
      correct: 2,
      rubric: {
        what: "using a one-page profile via an accessible mode to connect personal strengths, supports, and goals to a support-plan decision",
        notYet:
          "Brings or skips the profile without connecting strengths, supports, or goals to what belongs in the plan.",
        partly:
          "Shares one section of the one-page profile accurately, needing a prompt to link a specific support to a goal.",
        yes: "Clearly communicates strengths, needed supports, and goals from the one-page profile (via speech, AAC, slides, or pointing) and explains why they belong in the plan.",
      },
    },
  },

  "aivo.life.6.refuse-unsafe-dares": {
    materials:
      "refusal-and-report response cards (in-person and online), screenshot/block guide, and trusted-adult contact card",
    stimulus:
      "Unsafe Dare Playbook — Offline & Online\nRed Flags: Eating/inhaling non-food items | Climbing onto roofs, ledges, or traffic areas | Filming pranks that hurt, humiliate, or break rules | 'Prove you're not scared' group-chat pressure.\nSafe 3-Step Response:\n1. Refuse plainly without debating ('No, I'm not doing that' / exit chat).\n2. Move away physically or mute/block the thread—never film or forward the dare.\n3. Report to a trusted adult right away (save a screenshot if it came online).",
    teach:
      "Unsafe dares often cross straight between real life and screens: a stunt starts as a viral video clip, bounces into a group chat, and shows up after school with friends chanting 'everyone else did it.' You do not owe anyone a long argument when a dare risks injury, harm, or humiliation—a short, firm refusal plus stepping out of the scene or chat breaks the momentum right away. Never stay to record a dangerous stunt for someone else either, because filming eggs on the pressure and puts people in real danger. Reporting an unsafe dare to a trusted adult—along with a screenshot when it happens online—is about keeping yourself and others safe, not getting someone in petty trouble.",
    guided: {
      prompt:
        "After school, a classmate shows Leo a viral video of someone swallowing laundry soap and dares Leo to try a tiny bit on camera for their group chat. Using the Unsafe Dare Playbook, what is Leo's strongest response?",
      choices: [
        "Say 'Just a drop is fine' so the group stops teasing him and puts the phone away",
        "Refuse to swallow it himself, but hold the phone to record another classmate trying the stunt",
        "Say 'No, I'm not doing that,' walk away to a safe area, and tell a trusted adult about the dare",
      ],
      correct: 2,
      hint: "Follow all three steps on the Unsafe Dare Playbook—refuse firmly, leave the pressure, and alert an adult.",
    },
    practice: {
      prompt:
        "At 8:00 PM, a gaming group chat starts daring Zoe to sneak onto her roof and post a midnight photo, texting 'Only babies quit.' How should Zoe handle this online dare?",
      choices: [
        "Take a screenshot of the dare messages, do not reply or engage, leave or mute the chat, and show a trusted adult right away",
        "Climb onto the porch railing instead of the roof so she gets a safer photo to prove she is brave",
        "Forward the dare message to five other friends to ask whether anyone else thinks it looks cool",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each peer-pressure reaction into Safe Refusal and Reporting or Raises the Danger.",
      pairs: [
        ["Saving a screenshot of an online prank dare and showing a parent or counselor", "Safe Refusal and Reporting"],
        ["Filming a friend climbing a fenced utility pole so it looks impressive", "Raises the Danger"],
        ["Saying 'Not happening' and heading straight back toward the school entrance", "Safe Refusal and Reporting"],
        ["Trying a 'smaller version' of a choking or chemical challenge to fit in", "Raises the Danger"],
      ],
    },
    check: {
      prompt:
        "Why is keeping a refusal short—like 'No, I'm out'—usually more effective against dares than debating every excuse?",
      choices: [
        "Because long debates make unsafe dares suddenly become safe",
        "Because debating gives the group fresh openings to push back, while a brief refusal plus leaving ends the pressure",
        "Because trusted adults only listen to reports if you never speak more than two words",
      ],
      correct: 1,
    },
    reteach:
      "Notice how online and offline dares use the exact same hook: urgency, audience, and mocking anyone who says no. Rehearse one calm line you can say aloud, tap on your AAC device, or text ('Hard pass—I'm heading out') so you never have to invent words on the spot. Remember: stepping away and alerting an adult protects both you and anyone else the group might target next.",
    transfer: {
      setting: "Skatepark dare that continues in DMs",
      prompt:
        "At the neighborhood park, older teens dare Sam to ride his scooter down a steep staircase into street traffic. Sam says no and leaves, then gets direct messages calling him scared and daring him to come back tomorrow. What should Sam do?",
      choices: [
        "Reply to the direct messages explaining why stairs are risky until they agree with him",
        "Go back tomorrow morning with a helmet to prove he can handle the street staircase",
        "Screenshot the messages, block the accounts, avoid returning alone, and report the messages to a trusted adult",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "During lunch, two classmates circulate a social-media challenge daring kids to trip someone in the hallway while filming it, and they ask Elena to be the lookout. Which response handles the cross-setting dare safely?",
      choices: [
        "Refuse clearly ('No, I'm not part of that'), walk away from the group, and report the planned stunt to a teacher or counselor immediately",
        "Agree to stand as lookout without tripping anyone herself so nobody gets mad at her",
        "Delete the social-media app from her phone and stay silent even though a student could be injured in the hallway",
      ],
      correct: 0,
      rubric: {
        what: "refusing unsafe offline or online dares clearly, avoiding filming or escalation, and reporting the risk to a trusted adult",
        notYet:
          "Complies with an unsafe dare, tries a partial version, films the stunt, or hides ongoing danger from trusted adults.",
        partly:
          "Refuses participation personally but stays to watch/film or omits reporting a clear safety risk to an adult.",
        yes: "Refuses unsafe dares firmly across in-person and digital settings, exits without debating or filming, preserves online evidence, and reports to a trusted adult.",
      },
    },
  },

  "aivo.life.6.ride-bus-adult": {
    materials:
      "Route 14 landmark strip, practice youth transit tap card, stop-request cue card, and AAC or text rider card",
    stimulus:
      "Route 14 Midtown Bus — Supported Ride Plan (With Adult)\n• Board: Maple & 3rd Stop at 10:15 AM (Verify headsign reads '14 — Civic Center')\n• Fare: Tap youth transit card ($1.50) at front reader until green check/beep; take a seat or secure mobility spot.\n• Landmark Sequence: (1) City Pool -> (2) Oak Library -> (3) River Street Bridge [PULL CORD / PRESS STOP BUTTON RIGHT AFTER CROSSING] -> (4) TARGET STOP: Civic Center Plaza (10:33 AM)\n• Exit: Wait until bus stops fully, step/roll clear of doors, stay beside your adult on the sidewalk.",
    teach:
      "Riding a city bus alongside an adult is the best way to practice every step until public transit feels predictable and calm. Before boarding, check the bus number and destination headsign on the front windshield so you get on the right route going the right direction. Once aboard, tap your fare card or drop exact change, find a steady seat or accessible securement area, and track landmarks along the route instead of staring down the whole ride. Pull the stop cord or press the accessible stop button right after passing the landmark BEFORE your destination—giving the driver plenty of space to pull smoothly to the curb—and wait until the bus comes to a complete stop before exiting.",
    guided: {
      prompt:
        "On Route 14 with his aunt, Gabe sees the bus cross River Street Bridge (Landmark 3 on the ride plan). Their destination is the very next stop, Civic Center Plaza. What should Gabe do right now?",
      choices: [
        "Pull the stop cord or press the accessible stop button once, check for 'Stop Requested,' and gather his backpack calmly",
        "Wait until the bus passes Civic Center Plaza and then shout loudly for the driver to back up",
        "Stand up in the front stairwell while the bus is still accelerating over the bridge",
      ],
      correct: 0,
      hint: "Look at Landmark 3 on the Route 14 plan—you signal right after passing the landmark just before your target stop.",
    },
    practice: {
      prompt:
        "A bus pulls up to the Maple & 3rd stop at 10:14 AM, but its front illuminated sign says '14 — Westside Depot' instead of '14 — Civic Center.' What should Gabe and his aunt do?",
      choices: [
        "Tap their fare cards anyway because any bus with the number 14 eventually reaches every building in town",
        "Pause before boarding, check the destination sign or ask the driver politely, and wait for the '14 — Civic Center' bus",
        "Board through the rear exit doors so they do not have to ask the driver about the headsign",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each step of a supported bus ride to the moment on the trip when it happens.",
      pairs: [
        ["Verify '14 — Civic Center' on the front windshield sign", "Before boarding the bus"],
        ["Tap youth fare card on the front reader until it beeps green", "Right as you board"],
        ["Watch for City Pool, Oak Library, and River Street Bridge", "While riding toward your stop"],
        ["Pull the stop cord or press the accessible stop button once", "Right after the landmark before your stop"],
      ],
    },
    check: {
      prompt:
        "Why is it important to signal the stop right after passing the prior landmark rather than waiting until you see your exact building outside the window?",
      choices: [
        "Because bus stop cords stop working once a bus enters the downtown zone",
        "Because drivers require riders to press the stop button at least five times in a row",
        "Because a large city bus needs a full block of braking distance to pull safely to the curb without overshooting",
      ],
      correct: 2,
    },
    reteach:
      "Break a bus ride into four clear checkpoints: Check the sign, Tap and settle, Track your cue landmark, Signal and wait for full stop. If you use a wheelchair, walker, or prefer extra boarding time, signaling the driver at the curb lets them lower the ramp cleanly and secure your space before pulling away. And if you ever accidentally miss a stop, stay calm beside your adult—just signal the very next stop and walk or ride back one block safely.",
    transfer: {
      setting: "Return trip from Civic Center to Maple & 3rd",
      prompt:
        "On the ride home with his aunt, Gabe passes the landmark right before Maple & 3rd, presses the accessible stop button, and sees 'Stop Requested' light up. The bus slows toward the curb. When should he move out the door?",
      choices: [
        "Wait until the bus stops completely and the doors open (or ramp lowers), then exit safely beside his aunt onto the sidewalk",
        "Push open the rear doors while the bus is still rolling past the bus-stop bench",
        "Pull the stop cord three extra times after the 'Stop Requested' sign is already glowing",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Tessa is rehearsing a supported ride on Route 14 to Civic Center Plaza with her parent. Which complete sequence reflects safe boarding, fare payment, stop signaling, and exiting?",
      choices: [
        "Board the first bus that stops without reading the headsign, forget to tap the card, and ask to exit in the middle of an intersection",
        "Confirm the '14 — Civic Center' sign, tap the $1.50 fare card and take a seat, track landmarks to River Street Bridge, signal the stop once, and exit after a full stop",
        "Tap the fare card twice, keep eyes glued to a phone game without tracking landmarks, and walk out the front door before the bus stops",
      ],
      correct: 1,
      rubric: {
        what: "following supported city-bus steps: verifying route/direction, paying fare, tracking landmarks, signaling the stop on time, and exiting safely",
        notYet:
          "Boards without checking the route headsign, skips fare payment, or misses the landmark cue to signal the stop.",
        partly:
          "Completes boarding and fare payment accurately, needing an adult prompt to track the cue landmark or wait for a full stop before exiting.",
        yes: "Independently verifies route direction, pays fare, tracks route landmarks, signals the stop one landmark ahead, and exits safely with the adult.",
      },
    },
  },

  "aivo.life.6.script-new-teacher": {
    materials:
      "laminated accommodation request card, email/AAC message template, class schedule, and follow-up check box",
    stimulus:
      "Reusable Accommodation Request Script / Card\nGreeting: 'Hi Mx. Rivera, I'm [Name] in your Period 3 class.'\nSpecific Need: 'My support plan includes front-row seating near the board and written step cards for multi-step labs.'\nAction & Timing: 'Could we set up my seat before class starts tomorrow, or check in after bell work?'\nDelivery Modes: Hand card quietly before class | Send brief school email | Tap saved AAC message | Read script aloud",
    teach:
      "Middle school means switching between several teachers—plus substitutes, elective teachers, and coaches—so having a reusable accommodation script or card saves you from explaining your needs from scratch every week. A strong request includes four concise parts: a polite greeting with your class period, the exact accommodation on your plan, a calm time to set it up, and whichever delivery mode feels easiest for you (spoken script, printed card, school email, or AAC message). Bringing your request before a test or tricky lab starts—rather than halfway through when class is rushing—makes it much easier for a new teacher to put your support in place smoothly.",
    guided: {
      prompt:
        "A long-term substitute starts teaching Period 3 Science on Monday, and Noah's plan includes written lab checklists and front-row seating. Using the Reusable Accommodation Request Script, when and how should Noah share his card?",
      choices: [
        "Wait until after Friday's lab quiz is graded, then complain that the substitute forgot his checklist",
        "Hand over his printed card, tap his AAC message, or speak his brief script quietly before class starts so seating and checklists are ready",
        "Shout his entire support plan across the classroom while the substitute is taking morning attendance",
      ],
      correct: 1,
      hint: "Look at 'Action & Timing' and 'Delivery Modes'—sharing clearly and privately before the activity begins works best.",
    },
    practice: {
      prompt:
        "Sophia joins a new second-semester art elective and wants to email her teacher using her reusable template about her audio-directions and extra-time accommodations. Which draft communicates her request clearly and respectfully?",
      choices: [
        "Hi, I need lots of extra help in art class because big projects are hard for me, so please figure something out.",
        "Make sure you never give me any deadlines in Period 5 art because I already have a school plan on file.",
        "Hello Mr. Park, I'm Sophia in Period 5 Art. My plan includes step sheets and extra time—can we set those up?",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each part of a reusable accommodation script to the purpose it serves with a new teacher.",
      pairs: [
        ["'Hi Ms. Chen, I'm Diego in Period 2 History'", "Identifies who you are and which class period"],
        ["'My plan includes typed responses and copies of board notes'", "Names the exact supports needed"],
        ["'Could we set this up before Wednesday's essay?'", "Gives practical timing before the barrier hits"],
        ["'Sending via school email or handing a quiet desk card'", "Uses an accessible, private communication mode"],
      ],
    },
    check: {
      prompt:
        "Why does bringing a prepared card or saved script make advocating with a brand-new teacher much easier?",
      choices: [
        "It keeps the request clear, specific, and calm without forcing you to remember every detail under pressure",
        "It replaces your official school plan so you never need annual support meetings again",
        "It guarantees the new teacher will never assign homework in that subject",
      ],
      correct: 0,
    },
    reteach:
      "Keep one copy of your accommodation card tucked inside your planner and a matching message saved in your school email drafts or AAC folder. Whenever a schedule changes or a substitute walks in, swap in the teacher's name and class period and share it before the lesson gets rolling. If a new teacher looks busy at the door, handing them the card and saying or tapping 'Please check this when you have a minute before lab' gets the job done calmly.",
    transfer: {
      setting: "Guest workshop with a visiting coder",
      prompt:
        "A visiting software engineer runs a two-day coding workshop in Period 6, and Priya relies on high-contrast large-print code handouts. How should Priya use her reusable script before Day 1 begins?",
      choices: [
        "Squint silently at the tiny projected slides for both days so she does not interrupt the guest speaker",
        "Share her brief script via speech, card, or AAC before the workshop starts—naming her Period 6 class and asking for the digital large-print file",
        "Ask the visiting engineer to skip showing any code slides to the entire class for two days",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Mid-semester, Caleb transfers into Period 4 English with a new teacher who has not met him yet. His plan includes noise-reducing headphones during independent writing and graphic organizers. Which approach uses a reusable accommodation script most effectively?",
      choices: [
        "Put on headphones without saying anything and get frustrated if the new teacher asks him to remove them",
        "Wait three weeks to see if the new teacher eventually finds and reads his support folder in the office",
        "Share his card, email, or AAC script before Period 4—naming headphones and organizers and asking where to keep them",
      ],
      correct: 2,
      rubric: {
        what: "delivering a clear, reusable accommodation request to a new teacher with specific supports and proactive timing",
        notYet:
          "Waits until after a barrier disrupts class to speak up, or gives a vague request that omits which supports are needed.",
        partly:
          "Shares the accommodation card or script with a new teacher when reminded, needing help specifying timing or exact supports.",
        yes: "Proactively delivers a polite, specific prepared script, card, email, or AAC request to a new teacher before the task begins.",
      },
    },
  },

  "aivo.life.6.set-privacy-settings": {
    materials:
      "practice social-profile settings checklist, audience-visibility chart (Public / Friends Only / Only Me), and adult co-check card",
    stimulus:
      "Practice Social Account — Privacy Dashboard (Co-Reviewed with Adult)\n• Account Visibility: [Private — Approved Followers Only]  (was: Public)\n• Direct Messages: [Approved Friends Only]  (was: Everyone)\n• Location Tagging: [OFF]  (was: On for Photos)\n• Search by Phone/Email: [OFF]  (was: On)\n• Verification Test: Use 'View As Non-Follower' preview with your adult to confirm posts, bio school name, and DMs stay locked.",
    teach:
      "New apps and social platforms often start with wide-open defaults so more strangers can view posts, track locations, or send direct messages. Setting up a practice account with a trusted adult means flipping each privacy toggle intentionally—locking account visibility to approved followers, restricting messages to known friends, turning off photo location tags, and disabling search by phone or email. Never stop after flipping the toggles: always test the result with 'View As Public' or a non-follower check alongside your adult, because settings menus sometimes hide a second switch that still leaves photos or friend lists exposed.",
    guided: {
      prompt:
        "Reviewing the Practice Privacy Dashboard with her mom, Ava switches Account Visibility to Private, but notices Location Tagging is still ON and Direct Messages are still set to Everyone. Which update makes the profile genuinely private?",
      choices: [
        "Leave Location Tagging ON because Private accounts hide every street address automatically",
        "Keep Direct Messages open to Everyone so classmates do not need to send a friend request",
        "Switch Direct Messages to Approved Friends Only, turn Location Tagging OFF, and test the profile using 'View As Non-Follower'",
      ],
      correct: 2,
      hint: "Account visibility alone does not lock down DMs or photo location data—check every toggle and then verify.",
    },
    practice: {
      prompt:
        "After setting his practice gaming profile to Friends Only with his dad, Owen wants to verify that strangers truly cannot view his post history or message him. What is the most reliable way to test his settings?",
      choices: [
        "Use 'View As Non-Follower' with his dad—or check from dad's unlinked account—to verify posts and DMs stay locked",
        "Assume the settings worked permanently because he tapped Save once during initial account setup",
        "Post his school name publicly and ask random players in a lobby whether they can read his bio",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each privacy dashboard setting to what it protects on a student's practice profile.",
      pairs: [
        ["Account Visibility -> Private (Approved Followers)", "Stops unapproved strangers from browsing your posts"],
        ["Direct Messages -> Approved Friends Only", "Blocks unsolicited chats from unknown accounts"],
        ["Location Tagging -> OFF", "Prevents photos from revealing your home, park, or school"],
        ["Search by Phone/Email -> OFF", "Stops strangers from finding your profile using contact details"],
      ],
    },
    check: {
      prompt:
        "Why should you recheck privacy settings with an adult after an app installs a major software update?",
      choices: [
        "Because software updates erase every photo you ever uploaded unless you make your account public",
        "Because updates sometimes introduce new sharing features or reset toggles back to wider defaults",
        "Because private accounts automatically delete approved friends every thirty days",
      ],
      correct: 1,
    },
    reteach:
      "Think of privacy settings like locks on four separate doors: Who can see my posts? Who can message me? Can posts show my location? Can strangers find me by phone or email? Locking Door 1 while leaving Doors 2 and 3 wide open still leaves gaps—check all four with your trusted adult and run a quick 'View As Stranger' test to prove every lock holds.",
    transfer: {
      setting: "Setting up a new music-playlist app",
      prompt:
        "Chloe creates a practice account on a music app with her older brother to share study playlists with two classmates. By default, the app lists new playlists as 'Public on Profile' and shows 'Listening Activity to Anyone.' What should Chloe change and test?",
      choices: [
        "Leave both settings public because music playlists never reveal usernames or daily habits",
        "Delete the music app completely since no music platform allows sharing with two friends",
        "Switch playlists and activity to Invite-Only, then test from her brother's unlinked view",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "With his guardian seated beside him, Mateo finishes configuring a practice art-sharing profile: Private account, Friends-Only comments, Location OFF, and Phone/Email lookup OFF. Which final step confirms his settings behave as expected?",
      choices: [
        "Run the non-follower preview test with his guardian to verify posts, location info, and direct messages are hidden from outsiders before posting anything",
        "Accept three random follower requests right away to see if those strangers leave polite comments",
        "Switch Account Visibility back to Public for one afternoon so his classmates can find him faster",
      ],
      correct: 0,
      rubric: {
        what: "configuring private audience, messaging, location, and discovery settings with an adult and verifying who can reach the profile",
        notYet:
          "Leaves default public visibility, open messaging, or location tagging enabled, or skips checking how outsiders view the account.",
        partly:
          "Sets main account visibility to private with adult guidance, needing a cue to restrict DMs/location or run a non-follower check.",
        yes: "Configures visibility, messaging, location, and search settings to private with an adult and verifies access through a non-follower preview test.",
      },
    },
  },

  "aivo.life.6.shared-space-manners": {
    materials:
      "shared-space etiquette cue strip (transit, waiting room, checkout line), headphones reminder icon, and mobility-clearance diagram",
    stimulus:
      "Shared-Space Awareness Check — Public Places\n• Audio & Media: Use headphones or mute sound so videos and game audio stay private.\n• Doors & Boarding: Stand to the side of train, bus, or elevator doors so riders exit FIRST before you board.\n• Lines & Walkways: Hold your spot smoothly without blocking aisles, ramps, or doors; keep backpacks close in crowded spots.\n• Seating: Keep bags on your lap or under your seat when seats fill up; offer priority seats when needed.",
    teach:
      "Shared spaces—like buses, elevators, library lobbies, and lunch lines—work smoothly when everyone pays attention to how their next move affects the people right beside them. Three small habits prevent almost every shared-space snag: keeping video and music audio inside headphones, stepping to the side of doors so exiting riders clear out before new riders step in, and keeping backpacks and elbows out of walkways and extra seats when a space gets busy. Noticing when you might block a ramp, doorway, or fellow passenger and adjusting early shows genuine maturity and respect for everyone sharing the room.",
    guided: {
      prompt:
        "The elevator doors open at the mall lobby with a parent pushing a stroller and a shopper using a walker heading out. Liam is eager to catch the elevator up to the food court. What is his best next move?",
      choices: [
        "Step off to the side of the doorway to let exiting riders roll out completely before boarding",
        "Squeeze straight through the middle of the opening doors before the stroller finishes rolling out",
        "Hold the doorway open with his backpack strap while chatting on speakerphone inside the frame",
      ],
      correct: 0,
      hint: "Check the Doors & Boarding line—letting riders exit first clears space for everyone to board smoothly.",
    },
    practice: {
      prompt:
        "On a busy afternoon bus, Nadia has her backpack resting on the open seat beside her while playing a video with her phone speaker on medium volume. Three new riders board and look for seats. How should Nadia adjust?",
      choices: [
        "Turn the video volume down one tiny notch and keep her backpack on the empty seat so her binder stays flat",
        "Put on headphones (or mute the video) and move her backpack onto her lap or under her seat to free the open spot",
        "Move her backpack into the center aisle so the seat opens up while the video keeps playing aloud",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each behavior in a shared public space into Makes Space for Others or Blocks or Disturbs Others.",
      pairs: [
        ["Stepping aside at subway doors until exiting riders step onto the platform", "Makes Space for Others"],
        ["Watching loud game clips on speakerphone in a quiet clinic waiting room", "Blocks or Disturbs Others"],
        ["Pulling your backpack to your lap when a bus starts filling up", "Makes Space for Others"],
        ["Stopping with three friends right at the top of an entrance ramp to text", "Blocks or Disturbs Others"],
      ],
    },
    check: {
      prompt:
        "Why does letting exiting passengers leave an elevator, bus, or train before boarding help everyone—even the people waiting to get on?",
      choices: [
        "Because transit drivers only open the exit doors once every fifteen minutes",
        "Because standing in the center of the doorway guarantees you get the front seat",
        "Because clearing space inside first prevents doorway bottlenecks and lets boarding happen calmly and safely",
      ],
      correct: 2,
    },
    reteach:
      "Do a quick 'Ears, Doors, Path' sweep whenever you enter a busy shared place: Are my sounds private (headphones or muted)? Am I clear of doors so exiting people pass first? Is my gear—backpack, feet, or mobility chair—leaving an open path for others? A two-second shift of your bag or step to the side makes crowded spaces easier for everyone.",
    transfer: {
      setting: "Quiet community clinic waiting room",
      prompt:
        "While waiting in a crowded clinic lobby, Omar opens a funny sports clip and realizes he left his earbuds at home. At the same time, he notices his gym duffel sticking out into the aisle beside a wheelchair ramp. What should Omar do?",
      choices: [
        "Watch the clip with captions on mute and tuck his gym duffel neatly under his chair out of the ramp path",
        "Play the clip quietly near his ear on speaker while propping his feet on the duffel in the aisle",
        "Ask the whole waiting room if anyone minds listening to a two-minute sports highlight aloud",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "At the movie-theater concession line, Tessa holds her spot behind two families while holding her coat and phone. Someone behind her starts inching close, and a theater worker rolls a supply cart down the side walkway. Which action demonstrates strong shared-space awareness?",
      choices: [
        "Step out of the line into the side walkway to play a noisy mobile game while blocking the supply cart",
        "Keep her phone muted, stay smoothly in her line spot, and pull her coat close so the side walkway stays clear for the cart",
        "Cut ahead of the family in front of her so she finishes ordering before the supply cart reaches the counter",
      ],
      correct: 1,
      rubric: {
        what: "noticing and adjusting personal volume, doorway positioning, line spacing, and belongings in shared spaces",
        notYet:
          "Plays media aloud in public, blocks doorways or walkways with body or bags, or pushes aboard before exiting riders clear.",
        partly:
          "Follows one shared-space norm such as using headphones, needing a cue to clear doorways or move bags off extra seats.",
        yes: "Independently keeps media private, lets exiting riders pass first, holds line spots respectfully, and keeps walkways and extra seats clear.",
      },
    },
  },

  "aivo.life.6.split-shared-cost": {
    materials:
      "shared receipt card, basic calculator, split-and-check worksheet, and payment-tracking checklist",
    stimulus:
      "Art Club Shared Supply Receipt — 4 Friends Splitting Evenly\n• Sketch Pads: $18.00\n• Paint Markers: $14.00\n• Masking Tape: $4.00\n• Total Bill: $36.00 (18 + 14 + 4 = 36)\nStep 1 (Divide): $36.00 ÷ 4 friends = $9.00 per person.\nStep 2 (Check with Multiplication): 4 × $9.00 = $36.00 -> Matches total bill exactly!",
    teach:
      "Splitting a shared bill with friends is a two-step money check: divide the total by the number of people sharing, then multiply your answer back to prove the shares actually add up to the full bill. For example, when four friends split a $36.00 art supply receipt, dividing 36 by 4 gives $9.00 each—and multiplying 4 × $9.00 confirms $36.00 with zero dollars missing or overcharged. Checking with a calculator takes five seconds and prevents awkward mistakes, like accidentally forgetting to include yourself in the headcount or misreading a decimal point.",
    guided: {
      prompt:
        "Three friends order a group lunch totaling $42.00 and agree to split it evenly. One friend says, 'Let's each pay $12.00.' Using the multiply-back check on a calculator, what does the check show and what is the true equal share?",
      choices: [
        "3 × $12.00 = $36.00, which covers the bill with $6.00 left over for everyone to keep",
        "3 × $12.00 = $36.00, which is $6.00 short of $42.00—dividing $42.00 ÷ 3 gives $14.00 each (3 × $14.00 = $42.00)",
        "Divide $42.00 by 2 instead of 3 so each person pays $21.00 and the third friend pays nothing",
      ],
      correct: 1,
      hint: "Multiply 3 × $12.00 first to test the guess, then divide $42.00 by 3 and verify with multiplication.",
    },
    practice: {
      prompt:
        "Five classmates rent a tabletop game kit together for $27.50 and want to share the cost equally. Which calculation gives each person's exact share and confirms it against the total?",
      choices: [
        "$27.50 ÷ 5 = $5.25 each; check: 5 × $5.25 = $27.50",
        "$27.50 ÷ 4 = $6.88 each; check: 4 × $6.88 = $27.50",
        "$27.50 ÷ 5 = $5.50 each; check: 5 × $5.50 = $27.50",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each shared group bill and headcount to the verified equal share per person.",
      pairs: [
        ["$36.00 supply receipt split among 4 friends", "$9.00 each (4 × $9.00 = $36.00)"],
        ["$48.00 bowling lane split among 6 friends", "$8.00 each (6 × $8.00 = $48.00)"],
        ["$30.00 pizza order split among 4 friends", "$7.50 each (4 × $7.50 = $30.00)"],
        ["$45.00 craft bundle split among 5 friends", "$9.00 each (5 × $9.00 = $45.00)"],
      ],
    },
    check: {
      prompt:
        "Why should you always multiply your per-person share back by the number of people after dividing on a calculator?",
      choices: [
        "Multiplying back catches keystroke slips or wrong headcounts right away by confirming the shares equal the whole bill",
        "Calculators cannot divide any dollar amount that ends in zero without multiplying first",
        "Multiplying back automatically lowers the store's sales tax on group purchases",
      ],
      correct: 0,
    },
    reteach:
      "Two classic errors happen when splitting a bill: forgetting to count yourself in the group (dividing by 3 friends instead of all 4 people) and mistyping a decimal on the calculator. Beat both mistakes with a simple routine: write down Total, write down People (including you!), divide Total ÷ People, and immediately test People × Share = Total before anyone hands over cash.",
    transfer: {
      setting: "Saturday bowling outing with classmates",
      prompt:
        "Six friends share a bowling lane and shoe-rental bill of $48.00 evenly. Malik divides $48.00 by 5 because he forgets to count himself and gets $9.60. How does the check step catch the error and fix each person's share?",
      choices: [
        "6 × $9.60 = $57.60 (too high by $9.60), so he keeps $9.60 anyway to build a snack fund",
        "6 × $9.60 = $57.60, proving the count was off; dividing $48.00 ÷ 6 gives $8.00 each (6 × $8.00 = $48.00)",
        "Divide $48.00 by 8 instead so everyone pays $6.00 and the bowling alley covers the rest",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Five science-fair teammates buy a display board pack ($30.00), glue sticks ($6.00), and color markers ($9.00) to share equally. What is the verified amount each teammate owes?",
      choices: [
        "Total is $39.00; divided by 5 gives $7.80 each (check: 5 × $7.80 = $39.00)",
        "Total is $45.00; divided by 4 teammates gives $11.25 each (check: 4 × $11.25 = $45.00)",
        "Total is $45.00 ($30 + $6 + $9); divided by 5 teammates gives $9.00 each (check: 5 × $9.00 = $45.00)",
      ],
      correct: 2,
      rubric: {
        what: "totalling a shared cost, dividing accurately by the full headcount, and multiplying back with a calculator to verify the split",
        notYet:
          "Omits an item from the bill, forgets to include self in the headcount, or accepts an unverified split that does not sum to the total.",
        partly:
          "Computes the division accurately for a single total, needing a cue to verify the result by multiplying back against the full receipt.",
        yes: "Accurately totals shared items, divides by the complete group size, and verifies with multiplication that all equal shares sum to the exact bill.",
      },
    },
  },

  "aivo.life.6.spot-phishing": {
    materials:
      "mock inbox message cards (phishing vs. genuine), phishing red-flag checklist, and report/delete action steps",
    stimulus:
      "Inbox Check — Four Incoming Messages\n1. From: school-help@middleschool-login-verify99.net — 'URGENT!! Your locker & tablet close in 1 HOUR! Click tiny-link now and enter your password.'\n2. From: library@oakridge.edu (known school address) — 'Reminder: Your library book is due Friday. Renew at the library desk or normal school portal.'\n3. Text from Unknown Number: 'Congrats! You won a $250 gift card! Reply with your home address and debit card PIN to claim!'\n4. From: Coach Patel (verified school portal) — 'Track practice moves to the main gym today because of rain. No reply needed.'",
    teach:
      "Phishing messages are scams dressed up to look like they came from your school, a game company, or a delivery service so they can trick you into clicking a bad link or handing over a password or PIN. Spot phishing by checking four clues together: a weird or misspelled sender address, panicked urgency ('Act in 1 hour or lose your account!'), a demand for private info like passwords or PINs, and a sketchy link. Whenever a message surprises you or pressures you to act right away, NEVER click its link or reply—instead, verify the claim through a completely separate trusted route, like walking to the library desk or asking a parent, then report and delete the scam.",
    guided: {
      prompt:
        "Look at Message 1 in the Inbox Check claiming your school tablet will close in one hour unless you click a link and type your password. What is the safest response?",
      choices: [
        "Click the link quickly and enter your school password before the one-hour countdown ends",
        "Reply to the email asking the sender to promise they really work for your middle school",
        "Do not click or reply; check with the school tech desk or a teacher directly, then report and delete the email",
      ],
      correct: 2,
      hint: "Look at the mismatched domain ('middleschool-login-verify99.net'), extreme urgency, and request for a password—verify through a separate route.",
    },
    practice: {
      prompt:
        "Liam receives a text from an unknown number saying he won a $250 gift card and must reply with his home address and debit PIN to claim it. Which clues mark this text as phishing and what should he do?",
      choices: [
        "Unexpected prize + demand for home address and private PIN; block, report as junk, delete it, and tell a trusted adult",
        "Legitimate contest because it uses an exclamation point; send only his street name first to see if a card arrives",
        "Genuine store alert; forward the text to his class group chat so friends can enter their PINs too",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each incoming inbox message into Likely Phishing Scam or Genuine Routine Notice.",
      pairs: [
        ["Unknown sender demanding your password within 1 hour via a strange link", "Likely Phishing Scam"],
        ["Known school library address reminding you to renew a book at the desk", "Genuine Routine Notice"],
        ["Text promising a free console if you reply with your debit PIN", "Likely Phishing Scam"],
        ["Coach's verified school-portal note moving practice indoors for rain", "Genuine Routine Notice"],
      ],
    },
    check: {
      prompt:
        "If an email looks like it came from your bank or game platform claiming a problem with your account, why should you verify through a SEPARATE route instead of clicking the link inside the message?",
      choices: [
        "Because genuine banks and game platforms never offer official websites you can open from a bookmark",
        "Because scam links mimic real pages to steal logins, while checking the official app independently proves the truth",
        "Because replying directly to any unverified email automatically deletes your student account permanently",
      ],
      correct: 1,
    },
    reteach:
      "Scammers count on panic and excitement—either 'Your account is locked!' or 'You won big!'—to make you tap before thinking. Train one automatic reflex: Pause, Inspect the Sender, Never Click, Verify Separately. Asking a parent, guardian, or teacher to look at a weird message with you is always the smartest way to double-check before deleting and reporting it.",
    transfer: {
      setting: "Gaming friend-chat account-trade link",
      prompt:
        "In a gaming chat, an account with a name almost identical to Ava's real friend—spelled 'J0rdan_Plays9' with a zero—sends a link saying 'Free skin pack, log in with your password right now!' How should Ava verify and respond?",
      choices: [
        "Type her gaming password into the link because the username looks almost like Jordan's",
        "Click the link just to preview the skin pack without telling Jordan or an adult",
        "Avoid the link, check with the real Jordan in person or via a separate known contact, and report and block the look-alike account",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Marcus gets an email from 'support@delivery-pack-check07.biz' saying a package is stuck and asking him to click a shortened link and enter a parent's card number. Which response demonstrates verifying before acting and handling a phishing scam properly?",
      choices: [
        "Avoid the link and card request, ask his parent directly whether they actually ordered anything through their real store account, then report and delete the email",
        "Click the shortened link to look at the tracking picture, then close the browser tab without telling anyone",
        "Reply to 'support@delivery-pack-check07.biz' with his home address so they know where to drop off the mystery box",
      ],
      correct: 0,
      rubric: {
        what: "identifying phishing indicators, verifying suspicious requests through an independent channel, and reporting/deleting scams",
        notYet:
          "Clicks suspicious links, replies to unverified senders, or shares personal or password details under urgency pressure.",
        partly:
          "Spots one phishing clue such as an unusual sender address, needing a cue to verify separately or report and delete the message.",
        yes: "Consistently distinguishes phishing from genuine notices using sender, urgency, and info-request clues, verifies via a separate route, and reports/deletes scams.",
      },
    },
  },

  "aivo.life.6.track-spending-log": {
    materials:
      "two-week spending log sheet or spreadsheet, receipt pocket, calculator, and category highlighters",
    stimulus:
      "Two-Week Personal Spending Log\nWEEK 1: Mon Snack $2.50 | Wed Bus Reload $5.00 | Fri Comic Book $6.50 | Sat Smoothie $4.00 -> Week 1 Total = $18.00\nWEEK 2: Tue Snack $2.50 | Wed Notebook $3.50 | Thu Smoothie $4.00 | Fri Snack $2.50 | Sun Arcade Tokens $8.50 -> Week 2 Total = $21.00\nComparison: Week 2 ($21.00) was $3.00 higher than Week 1 ($18.00). Two-week total = $39.00. Snacks & smoothies rose from $6.50 (Week 1) to $9.00 (Week 2).",
    teach:
      "Small everyday purchases feel invisible until you write every single one down for two full weeks. Keeping a spending log—recording the date, item, and exact dollar amount on paper or a phone note right after you buy—turns fuzzy guesses into solid numbers. At the end of each week, add up your purchases and compare Week 1 against Week 2 to uncover real habits: maybe transit stayed steady, while snacks and impulse treats climbed by several dollars. Seeing your own two-week pattern puts you in control of where your money goes next week.",
    guided: {
      prompt:
        "Check the Two-Week Personal Spending Log above. How do Week 1 ($18.00) and Week 2 ($21.00) compare, and which spending pattern explains much of the increase?",
      choices: [
        "Week 2 was $3.00 higher than Week 1, driven by extra snacks ($9.00 in snacks/smoothies vs. $6.50) and $8.50 on arcade tokens",
        "Week 1 was $3.00 higher than Week 2 because the bus reload cost more than the arcade tokens",
        "Both weeks had the exact same total of $19.50 once snacks and notebooks are ignored",
      ],
      correct: 0,
      hint: "Subtract Week 1 ($18.00) from Week 2 ($21.00), then compare the snack/smoothie and fun purchases across both weeks.",
    },
    practice: {
      prompt:
        "During a two-week log, Keisha forgets to write down two $2.50 vending-machine snacks on Wednesday and Friday, recording only her $10.00 book purchase for Week 2. How does leaving out small snacks affect her weekly comparison?",
      choices: [
        "It makes her two-week comparison more accurate because vending-machine snacks never count as real spending",
        "It makes Week 2 look $5.00 lower than her real spending ($15.00), hiding a snack habit that drains her wallet",
        "It automatically lowers her Week 1 total by $5.00 to keep both weeks balanced",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each spending-log habit to the insight or benefit it provides across two weeks.",
      pairs: [
        ["Logging every purchase—even a $2.50 snack—the same day", "Keeps small impulse buys from disappearing out of your total"],
        ["Adding up Week 1 and Week 2 totals separately", "Shows whether your overall spending rose, dropped, or held steady"],
        ["Grouping items into transit, school supplies, snacks, and fun", "Reveals which specific category changed between the two weeks"],
        ["Keeping receipts in one pocket until evening log entry", "Gives exact dollar amounts so you do not have to guess later"],
      ],
    },
    check: {
      prompt:
        "Why is tracking spending for two full weeks much more revealing than logging purchases for just two days?",
      choices: [
        "Because stores only print receipts during the second week of every month",
        "Because two days of purchases are impossible to add together on a calculator",
        "Because two full weeks capture both weekday routines and weekend habits, letting you compare week-to-week patterns",
      ],
      correct: 2,
    },
    reteach:
      "Think of a two-week spending log like a weather log: one rainy afternoon tells you very little, but fourteen days of measurements show the real trend. Set a two-minute evening anchor—empty receipts from your pocket or check your youth card alert, type or write the date, item, and cost, and let your calculator total each Sunday. Comparing Week 1 and Week 2 side by side shows one concrete habit you might tweak next week.",
    transfer: {
      setting: "Two-week school cafeteria extras log",
      prompt:
        "Diego logs his extra cafeteria treats for two weeks. Week A: Mon cookie $3.00, Wed juice $2.50, Fri pretzel $4.00 (total $9.50). Week B: Mon juice $2.50, Tue juice $2.50, Thu juice $2.50, Fri pizza slice $5.00 (total $12.50). What accurate pattern does his log reveal?",
      choices: [
        "Week B rose by $3.00 over Week A ($12.50 vs. $9.50), with repeated $2.50 juices alone adding up to $7.50",
        "Week A was $3.00 higher than Week B because cookies cost more than pizza slices",
        "Both weeks stayed under $10.00 total, so Diego spent the exact same amount on drinks each week",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Nadia tracks her hobby spending across two weeks. Week 1: $4.50 sketchbook + $7.50 brush pen = $12.00. Week 2: three $3.00 sticker packs ($9.00) + $6.00 markers = $15.00. Which summary accurately totals and compares her two weeks?",
      choices: [
        "Week 1 totaled $11.00 and Week 2 totaled $9.00, showing her spending dropped by $2.00",
        "Week 1 totaled $12.00 and Week 2 totaled $15.00, showing both weeks had identical spending on stickers",
        "Week 1 totaled $12.00 and Week 2 totaled $15.00 ($27.00 overall), with Week 2 climbing $3.00 largely due to three $3.00 sticker packs",
      ],
      correct: 2,
      rubric: {
        what: "recording every purchase across two weeks, calculating accurate weekly totals, and identifying a concrete spending comparison",
        notYet:
          "Leaves out small purchases, miscalculates weekly sums, or reports no comparison between Week 1 and Week 2.",
        partly:
          "Records purchases and computes weekly totals accurately, needing a prompt to identify the category or pattern behind the difference.",
        yes: "Logs every purchase accurately over two weeks, totals each week correctly, and explains a clear spending pattern comparing the two weeks.",
      },
    },
  },

  "aivo.life.6.voice-a-decision": {
    materials:
      "two-option pros/cons decision grid, personal priorities strip, and speech/AAC/written decision frame",
    stimulus:
      "Decision Grid — Choosing a Spring After-School Activity\nWhat Matters Most to Me: (1) Getting homework done before 7:00 PM  (2) Working with a calm small group  (3) Accessible ride home\n• Option A — Robotics Club (Tue & Thu, 3:30–4:45 PM): Small 6-student team | Late bus drops near home at 5:15 PM | Leaves Mon/Wed/Fri open for homework.\n• Option B — Drama Stage Crew (Mon–Thu, 3:30–5:45 PM): Large 25-student group | Needs parent pickup at 6:00 PM | Tight evening window for homework.\nDecision Statement Frame: 'I choose [Option] because it matches [Priority 1] and [Priority 2], even though [Trade-off].'",
    teach:
      "Real self-advocacy means more than picking Option A or Option B—it means weighing two genuine choices against what matters most to you and making your reasons visible when you share your decision. Start by naming two or three priorities that affect your daily life, such as homework energy, sensory comfort, cost, or reliable transportation. Compare both options honestly on a simple grid, noticing both strengths and trade-offs. When you voice your choice—whether spoken aloud, written in an email, or delivered via AAC—connecting your decision directly to your priorities helps adults and peers respect your judgment.",
    guided: {
      prompt:
        "Using the Decision Grid above, which statement clearly voices a choice grounded in the student's three stated priorities?",
      choices: [
        "I guess Robotics Club is fine, whatever everyone else wants me to pick is okay with me",
        "I choose Robotics Club because the smaller 6-student team and 5:15 PM late bus match my need for a calm group, reliable ride, and homework time",
        "I choose Drama Stage Crew because four long evenings leave zero time to worry about homework",
      ],
      correct: 1,
      hint: "Look at the three priorities listed at the top of the Decision Grid and link two of them directly to the chosen club.",
    },
    practice: {
      prompt:
        "Elena must choose how to spend her $25.00 birthday money: Option 1 is a $24.00 hardcover art book she has wanted all year; Option 2 is a $15.00 portable sketching set plus keeping $10.00 toward summer camp. Her top priorities are saving part of her money and practicing drawing outdoors. Which reasoned choice fits her priorities best?",
      choices: [
        "Buy the $24.00 hardcover book because spending nearly all the money makes counting change unnecessary",
        "Flip a coin in the aisle without thinking about either summer camp or outdoor sketching",
        "Choose the $15.00 sketching set because it lets her draw outdoors right away while keeping $10.00 for her camp savings goal",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each step of making and voicing a personal decision to an example of that step in action.",
      pairs: [
        ["Naming what matters most to you", "Listing reliable transportation and calm group size as top priorities"],
        ["Weighing pros and trade-offs of both choices", "Comparing Robotics' two days against Stage Crew's four-day schedule"],
        ["Stating your decision clearly with reasons", "Explaining via speech or AAC why Option A fits your weekly goals"],
        ["Acknowledging a fair trade-off", "Noting that you will miss theater painting this term while keeping homework steady"],
      ],
    },
    check: {
      prompt:
        "Why does explaining your reasons alongside your choice help adults take your decision seriously?",
      choices: [
        "Because adults only allow students to make choices when both options cost the same amount",
        "Because naming priorities and trade-offs shows you thought the decision through carefully rather than guessing on impulse",
        "Because giving reasons guarantees that nobody else will ever hold a different preference",
      ],
      correct: 1,
    },
    reteach:
      "When a choice affects your schedule, comfort, or budget, pause before answering and fill in three quick blanks: 'My top priority is ___. Option ___ fits that because ___. One trade-off I accept is ___.' Whether you speak that sentence, hand over a note, or tap it on your AAC board, showing your reasoning turns a simple preference into a clear, respectful voice in your own life.",
    transfer: {
      setting: "Family weekend outing vote",
      prompt:
        "Jordan's family is choosing between Saturday's noisy indoor water park (2 hours away) and the local botanical conservatory with paved trails (20 minutes away). Jordan's priorities are avoiding loud echoing crowds and having accessible level paths for his scooter. How should Jordan voice his decision?",
      choices: [
        "Share calmly—via speech, note, or AAC—that he votes for the botanical conservatory because level paved paths and quieter rooms match his mobility and sensory comfort",
        "Cross his arms and say 'The water park is dumb' without explaining his mobility or sensory reasons",
        "Say 'I don't care where we go' even though loud echoes and slippery decks make the water park miserable for him",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Sam can either work on a history poster alone at home or join a two-person slideshow team after school. Sam's priorities are using his strong graphic-layout skills and finishing without missing his 4:30 PM bus. Which statement best voices a weighted decision?",
      choices: [
        "Just assign me whichever project option requires fewer words because I do not want to decide today",
        "I choose the solo poster so I can use my layout skills and catch my 4:30 PM bus, even though I research alone",
        "I choose the after-school team because missing my 4:30 PM bus every afternoon sounds like a fun change",
      ],
      correct: 1,
      rubric: {
        what: "weighing two realistic options against personal priorities and communicating the chosen decision with clear supporting reasons",
        notYet:
          "Picks an option impulsively or defers completely to others without linking the choice to personal priorities or reasons.",
        partly:
          "States a clear preference between two options, needing a prompt to connect the choice to specific priorities or acknowledge a trade-off.",
        yes: "Weighs both options against stated priorities and clearly voices the decision and supporting reasons through an accessible communication mode.",
      },
    },
  },

  // ===========================================================================
  // GRADE 7 LIFE SKILLS (20 skills)
  // ===========================================================================

  "aivo.life.7.audit-digital-footprint": {
    materials:
      "mock public profile sheet (4 connected posts), inference-mapping grid, and takedown/privacy action checklist",
    stimulus:
      "Public Profile Audit — @RiverSkate09 (Account Set to Public)\n• Post 1 (Oct 3): Photo of a middle-school soccer jersey clearly showing 'Oakridge Falcons #14' and the gym banner.\n• Post 2 (Oct 9): 'Every Thursday 4–5 PM at Elm Park courts with my crew—come watch!'\n• Post 3 (Oct 14): Front-porch selfie with house number '418' visible on the mailbox behind the shoulder.\n• Post 4 (Oct 18): 'Whole family flying out of town for five days—house is finally empty!'",
    teach:
      "Auditing a digital footprint is like looking at a jigsaw puzzle from a stranger's seat: one casual photo rarely looks risky alone, yet four ordinary posts linked together can hand someone your exact school, weekly hangout schedule, street address, and when your house sits empty. Reviewing a profile means connecting clues across bios, background objects, timestamps, and captions—not just checking for obvious full names. Once you spot details a stranger could piece together, decide cleanly what to delete immediately, what to crop or untag, and which privacy locks keep future posts restricted to people you actually know.",
    guided: {
      prompt:
        "Examine the four public posts on @RiverSkate09 above. Taken together, what high-risk picture could a stranger infer, and what should come down first?",
      choices: [
        "They expose the school, Thursday hangout, house number, and empty home—delete Posts 3–4 and lock the account",
        "Only Post 1 matters because sports jerseys are the sole background detail strangers can read in photos",
        "Keep all four posts public since none of them spells out the owner's street name or last name in text",
      ],
      correct: 0,
      hint: "Connect the background house number, empty-house travel post, school banner, and regular Thursday schedule across all four posts.",
    },
    practice: {
      prompt:
        "During a footprint audit, Maya finds an old public comment she left on a neighborhood vlog that says 'I walk past Cedar Bakery on 5th Ave every morning at 7:40 before Oak Middle.' Why should that comment be deleted or edited even if her main photo feed is private?",
      choices: [
        "Public comments stay invisible to search engines whenever your main photo gallery is switched to private",
        "Public replies on outside channels remain visible to anyone and broadcast her exact morning route, timing, and school",
        "Deleting a comment on a public vlog automatically wipes out all private messages saved on her phone",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each profile clue found during a digital-footprint audit to the personal detail someone could infer from it.",
      pairs: [
        ["Gym banner and team logo in the background of a selfie", "Which exact school you attend"],
        ["'Heading to the lake for a week—house all quiet!'", "When your home will be unattended"],
        ["Weekly livestream tagged from the same corner skatepark", "Predictable place and time to find you"],
        ["Photo of a mailed package sitting on your front porch", "Full name and home street address printed on the label"],
      ],
    },
    check: {
      prompt:
        "Why is auditing several posts together more effective than inspecting only one photo at a time?",
      choices: [
        "Because social platforms only allow users to delete posts in groups of four or more at once",
        "Because single uploaded photos never contain any readable background text or location clues",
        "Because small clues like a school mascot, hangout routine, and house number combine to reveal far more",
      ],
      correct: 2,
    },
    reteach:
      "Run a 'Stranger Test' on any profile every few months: pretend you know zero facts about the person, read the last ten posts and bio, and list everything you can deduce—school, neighborhood, daily routine, family schedule, or embarrassing posts a future coach or employer might see. Remove or hide any clue that shrinks your personal safety or misrepresents who you are today, and ask a trusted adult to double-check tough calls.",
    transfer: {
      setting: "Preparing for a summer youth internship",
      prompt:
        "Before applying to a city library summer volunteer program, Devon audits his public video account and discovers two sarcastic rant clips from sixth grade plus his middle-school badge visible on a desk shot. What is his sharpest cleanup plan?",
      choices: [
        "Delete the badge photo and old rant clips, tighten account privacy settings, and search his own handle to confirm what stays public",
        "Leave the rant clips up because sixth-grade videos are automatically hidden after twelve months",
        "Create a brand-new account using his full real name and address while leaving the old public account untouched",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Reviewing a practice public profile, Tessa spots three separate items: a birthday cake photo revealing her exact birth date, a tagged map pin at her apartment complex, and a bio listing her school club's Tuesday meeting room. Which audit summary identifies the combined risk and best fix?",
      choices: [
        "Keep the map pin and birth date public because birthday cakes and school clubs are friendly everyday memories",
        "They expose birth date, home complex, and club room—delete the pin and room, hide the birth date, and go private",
        "Delete only the birthday cake picture while leaving the apartment map pin and Tuesday room number visible online",
      ],
      correct: 1,
      rubric: {
        what: "connecting details across multiple public posts to identify inferred personal risks and deciding what to remove or lock down",
        notYet:
          "Treats each post in isolation, overlooks background or schedule clues, or leaves exposed home and school details public.",
        partly:
          "Spots one obvious risk such as a house number, needing a prompt to connect combined clues across posts or update privacy controls.",
        yes: "Accurately traces what combined posts reveal about location, routine, and identity, and specifies concrete takedown and privacy actions.",
      },
    },
  },

  "aivo.life.7.aware-in-public": {
    materials:
      "neighborhood route card (lit main street vs. unlit shortcut), belongings-security checklist, and check-in phone/AAC card",
    stimulus:
      "Evening Walk/Roll Home — Two Route Options (6:30 PM, Getting Dark)\n• Shortcut Alley (6 min): Dim streetlights, empty loading docks, few pedestrians, uneven curb cuts.\n• Main Avenue (10 min): Bright streetlights, open corner grocery and library, steady foot traffic, smooth curb ramps.\nBelongings & Awareness Habits: Crossbody bag zipped in front | One earbud out (or low transparency mode) | Phone tucked away until inside a lit store | Know two open 'safe stops' along the way.",
    teach:
      "Staying aware in public is not about walking around afraid—it is about reading your surroundings like a calm navigator and adjusting your route before a sketchy situation develops. Keep valuables zipped close to your body instead of dangling out of a back pocket, leave at least one ear open to traffic and footsteps around you, and choose well-lit, populated paths over empty shortcuts even when the brighter route adds four minutes. If something feels off—a broken streetlight, an empty alley, or someone trailing too closely—trust that signal early, steer toward an open business or busy stop, and check in with your trusted adult.",
    guided: {
      prompt:
        "At 6:30 PM as dusk falls, Caleb leaves robotics club and notices two paths home on the Route Card: the dim 6-minute loading-dock alley or brightly lit Main Avenue (10 minutes) with an open grocery and library. Which adjustment fits smart public awareness?",
      choices: [
        "Take the dark alley while wearing noise-canceling headphones on maximum volume so he gets home four minutes earlier",
        "Zip his backpack securely, keep one ear clear for surroundings, and take brightly lit Main Avenue past open businesses",
        "Walk down the dim alley while staring down at a text thread so nobody tries to talk to him",
      ],
      correct: 1,
      hint: "Compare lighting, open safe stops, and pedestrian traffic between the two paths on the Route Card.",
    },
    practice: {
      prompt:
        "While rolling along a busy downtown sidewalk near twilight, Priya notices someone she does not know matching her pace for two straight blocks and crossing whenever she crosses. What is her strongest next step?",
      choices: [
        "Duck into a quiet residential side street immediately so she can reach her front door unobserved",
        "Keep moving straight home while pretending nothing happened so she does not look nervous",
        "Turn into the open lit library or corner market ahead, stay near staff, and call or message her trusted adult",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each public-travel habit into Strengthens Public Awareness or Creates an Unneeded Risk.",
      pairs: [
        ["Zipping your phone and wallet inside a front-facing bag on a crowded train", "Strengthens Public Awareness"],
        ["Taking a dark unlit shortcut behind closed warehouses after sunset", "Creates an Unneeded Risk"],
        ["Keeping one earbud out so you hear bikes, buses, and voices around you", "Strengthens Public Awareness"],
        ["Holding your wallet and phone loosely in a back pocket while scrolling in a doorway", "Creates an Unneeded Risk"],
      ],
    },
    check: {
      prompt:
        "Why is stepping into a brightly lit, open shop or library better than heading straight to an empty home doorway if someone appears to be following you?",
      choices: [
        "Open public spaces put staff and other people around you immediately without revealing where you live, giving you a safe spot to contact your adult",
        "Store clerks are required by law to drive every visitor all the way home in their personal cars",
        "Heading into a lit shop automatically hides your phone from receiving calls from your parents",
      ],
      correct: 0,
    },
    reteach:
      "Build three quiet automatic habits every time you travel in public: Scan (lights, people, open safe stops), Secure (zippers closed, bag in front, phone away while crossing), and Shift (switch routes or step into a busy doorway the moment something feels off). Trusting your observation early gives you calm choices while you still have plenty of room.",
    transfer: {
      setting: "Busy weekend transit plaza",
      prompt:
        "At a crowded Saturday bus plaza, Jordan pulls out cash to check bus fare while an open backpack zipper hangs behind his back, and he realizes the bus shelter he planned to wait at has a shattered light and zero other riders. What two adjustments should he make right away?",
      choices: [
        "Count his cash in the dark shelter alone while leaving the backpack zipper open for easy access",
        "Tuck his cash and zip his backpack closed in front, then move to the well-lit staffed transit kiosk where other riders are waiting",
        "Hand his backpack to a friendly stranger on the bench while he walks across the street for water",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Leaving an evening community center event at 7:15 PM, Sam discovers the usual park footpath lights are out due to construction. Which route adjustment best combines situational awareness, belongings security, and his safety plan?",
      choices: [
        "Jog down the dark construction path with both headphones blasting music so he finishes the trip sooner",
        "Wait silently behind a parked van near the dark path until someone he recognizes eventually walks past",
        "Zip his bag close, keep one ear open, detour along the lit main street with open shops, and text or AAC-message his parent his updated arrival time",
      ],
      correct: 2,
      rubric: {
        what: "reading public surroundings, securing personal belongings, and proactively choosing a well-lit populated route or safe stop",
        notYet:
          "Takes unlit isolated shortcuts, leaves valuables exposed, wears full noise-blocking audio in traffic, or ignores warning signs.",
        partly:
          "Secures belongings or picks a lit route when reminded, needing a prompt to adjust early or use an open staffed safe stop.",
        yes: "Consistently monitors surroundings, secures gear, chooses well-lit populated routes, and shifts smoothly to a safe stop with adult check-in when needed.",
      },
    },
  },

  "aivo.life.7.basic-clothing-repair": {
    materials:
      "garment repair guide card, sample button with thread and needle, iron-on hem tape strip, and local tailor cost card",
    stimulus:
      "Clothing Repair Decision Chart\n• Loose or Missing Button: Hand-sew with matching thread & needle (takes ~10 min; cost: pennies) — OR ask an adult/use adaptive needle threader if fine-motor reach is tough.\n• Dropped Straight Pant Hem (no ripped fabric): Fusible iron-on hem tape + warm iron with adult nearby (~10 min; no needle needed!).\n• Broken Metal Jacket Zipper or Large Torn Lining: Take to a dry-cleaner/tailor repair shop (typically $15–$25; saves a $70 jacket without ruining the fabric).",
    teach:
      "A popped button or sagging pant hem does not mean a perfectly good piece of clothing belongs in the trash—matching the type of damage to the right repair method saves money and extends your wardrobe. Small, clean fixes like securing a loose button with a simple needle-and-thread cross-stitch—or using a wide-grip needle threader if threading feels tricky—take minutes at home. A dropped straight hem with intact fabric fixes smoothly with no-sew iron-on hem tape, whereas heavy-duty repairs like replacing a broken metal parka zipper are smartest to bring to a neighborhood tailor so the garment lasts for years.",
    guided: {
      prompt:
        "Tessa notices the straight hem on one leg of her clean school slacks came unstitched for four inches, leaving no tears in the cloth, and she prefers a quick no-needle option before tomorrow morning. Using the Clothing Repair Decision Chart, which fix suits this problem best?",
      choices: [
        "Throw the slacks away and buy a brand-new pair because unstitched hems cannot be repaired",
        "Staple the folded fabric around her ankle with desk staples right before boarding the bus",
        "Place fusible iron-on hem tape cleanly inside the fold and press it with an iron following the package heat directions",
      ],
      correct: 2,
      hint: "Look at row 2 of the Clothing Repair Decision Chart for a dropped straight hem with intact fabric.",
    },
    practice: {
      prompt:
        "The metal zipper teeth on Omar's $75 winter parka split completely off the fabric track halfway up the coat. Which repair decision fits the damage and tools best?",
      choices: [
        "Take the parka to a local tailor or dry-cleaner repair service to replace the heavy-duty zipper properly instead of ruining the shell with glue",
        "Press a strip of iron-on hem tape over the broken metal zipper teeth and force the slider up",
        "Tie a single loop of thin button thread across the broken zipper teeth and hope it holds in winter wind",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each common clothing problem to the most practical repair choice.",
      pairs: [
        ["Shirt cuff button dangling by one thin strand of thread", "Hand-sew securely with matching thread and tie off on the inside"],
        ["Four-inch straight trouser hem came loose with no rip", "Apply iron-on fusible hem tape with an iron and adult nearby"],
        ["Broken heavy-duty winter coat zipper off its track", "Bring to a neighborhood tailor or alteration shop"],
        ["Small pinhole snag near a pocket seam before washing", "Close cleanly with a few tight hand stitches so washing does not widen it"],
      ],
    },
    check: {
      prompt:
        "Why is checking the fabric care tag before applying iron-on hem tape an essential step?",
      choices: [
        "Because care tags list the phone number of every local dry cleaner in town",
        "Because heat-sensitive fabrics like nylon or delicate synthetics can melt if ironed too hot without a pressing cloth",
        "Because hem tape only sticks to clothing that has never been washed before",
      ],
      correct: 1,
    },
    reteach:
      "Sort every clothing snag into three quick buckets: Quick Stitch (missing button, tiny seam gap), No-Sew Press (dropped straight hem with hem tape), or Pro Shop (broken coat zipper, complex tear, or leather work). Remember that choosing a repair service or using an adaptive needle threader or hem tape is smart resourcefulness—the goal is matching the right tool and support to the damage.",
    transfer: {
      setting: "Preparing a concert shirt before band night",
      prompt:
        "Thirty minutes before packing for band concert, Mateo discovers the middle button popped off his collared shirt, and he still has the loose button in his hand plus a small travel sewing kit. What is the best fix?",
      choices: [
        "Press iron-on hem tape over the buttonhole so the shirt stays glued shut all evening",
        "Drop the shirt at a tailor shop thirty minutes before the concert hoping for instant turnaround",
        "Use matching thread and a needle (with a threader if helpful) to stitch through the button holes several times and knot securely on the back",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Elena inspects three items in her closet: a cardigan missing one front button, cotton trousers with a dropped 3-inch hem, and a backpack strap whose thick nylon webbing tore clean off the reinforced seam. Which complete repair plan matches every item accurately?",
      choices: [
        "Hand-sew the cardigan button, secure the cotton trouser hem with iron-on hem tape, and take the heavy backpack seam to a shoe/gear repair shop",
        "Use iron-on hem tape on all three items because tape handles buttons and heavy backpack straps alike",
        "Replace all three items immediately since repairing clothes or bags never lasts past one wear",
      ],
      correct: 0,
      rubric: {
        what: "evaluating garment damage and selecting an appropriate repair method (hand-sewing, hem tape, or repair service) matched to fabric and tools",
        notYet:
          "Discards easily fixable garments or picks a repair method incompatible with the damage (such as tape on a coat zipper or staples on a hem).",
        partly:
          "Chooses a workable repair for one garment issue, needing guidance to recognize when fabric heat limits or heavy construction call for a service.",
        yes: "Accurately matches buttons, straight hems, and heavy structural repairs to hand-sewing, hem tape, or professional repair while checking fabric care.",
      },
    },
  },

  "aivo.life.7.compare-sale-offers": {
    materials:
      "store sale comparison chart, basic calculator, percent-to-decimal reference strip, and budget note sheet",
    stimulus:
      "Backpack Sale Comparison — Regular Price: $40.00\n• Offer A (25% Off): 25% of $40.00 = 0.25 × $40.00 = $10.00 off -> Final Price = $40.00 − $10.00 = $30.00\n• Offer B ($8.00 Off Coupon): $40.00 − $8.00 = Final Price = $32.00\nComparison: Offer A ($30.00) beats Offer B ($32.00) by $2.00!\nRule: Always convert BOTH offers to final dollar prices on the exact same regular price before choosing.",
    teach:
      "Stores love posting flashy signs like '20% Off!' right beside '$15 Off!' because shoppers often guess which headline sounds bigger instead of calculating the final price. To compare any two deals honestly, apply each discount to the exact same regular price using a calculator: for dollars-off, subtract the dollar amount directly; for percent-off, multiply the regular price by the percent as a decimal (like 0.25 for 25%) and subtract that savings from the original price. Notice that percents save more on high-priced items while flat dollars-off often wins on lower-priced items—so doing the two-line math every time protects your wallet.",
    guided: {
      prompt:
        "A pair of study headphones has a regular price of $60.00. Store 1 offers 20% off, and Store 2 offers a $15.00-off coupon. Which store gives the lower final price, and by how much?",
      choices: [
        "Store 2 is cheaper: $60.00 − $15.00 = $45.00, while Store 1 is $60.00 − $12.00 = $48.00 (Store 2 saves $3.00 more)",
        "Store 1 is cheaper: 20% off $60.00 takes off $20.00 for a final price of $40.00 (saving $5.00 more)",
        "Both stores charge the exact same final price of $45.00 after applying their discounts",
      ],
      correct: 0,
      hint: "Compute 20% of $60.00 (0.20 × 60 = $12.00 off), then compare $60 − $12 against $60 − $15.",
    },
    practice: {
      prompt:
        "Sneakers regularly cost $50.00. Promo X advertises 10% off, while Promo Y offers $7.00 off. Which final-price comparison is accurate?",
      choices: [
        "Promo X costs $40.00 and Promo Y costs $43.00, making Promo X $3.00 cheaper",
        "Promo X costs $45.00 ($5.00 off) and Promo Y costs $43.00 ($7.00 off), making Promo Y $2.00 cheaper",
        "Promo X costs $45.00 and Promo Y costs $47.00, making Promo X $2.00 cheaper",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each regular price and sale offer to its verified final price before tax.",
      pairs: [
        ["$40.00 backpack with 25% off ($10.00 savings)", "$30.00 final price"],
        ["$60.00 headphones with $15.00 off coupon", "$45.00 final price"],
        ["$80.00 jacket with 15% off ($12.00 savings)", "$68.00 final price"],
        ["$25.00 calculator case with 20% off ($5.00 savings)", "$20.00 final price"],
      ],
    },
    check: {
      prompt:
        "Why is 'percent-off' NOT automatically better than 'dollars-off'—even when the percent number looks bigger than the dollar number?",
      choices: [
        "Because retail stores only accept percent-off coupons on weekends and national holidays",
        "Because dollars-off coupons always subtract exactly half of every item's regular shelf price",
        "Because a percent's real dollar savings depends on the starting price, unlike a flat coupon",
      ],
      correct: 2,
    },
    reteach:
      "When two offers compete, keep your math side by side on two neat lines. Line 1 (Percent-off): multiply Price × Percent decimal to find Dollars Saved, then subtract from Price. Line 2 (Dollars-off): subtract Coupon directly from Price. Circle whichever final price is smaller—and double-check whether any 'higher regular price' store marked the item up first!",
    transfer: {
      setting: "School supplies sale for a calculator case",
      prompt:
        "Amir needs a protective calculator case priced regularly at $25.00. Deal 1 offers 20% off, and Deal 2 offers $4.00 off. Which deal leaves more money in Amir's budget?",
      choices: [
        "Deal 1 gives $20.00 ($25.00 × 0.20 = $5.00 off), beating Deal 2 ($21.00) by $1.00",
        "Deal 2 gives $20.00 ($25.00 − $5.00), beating Deal 1 ($21.00) by $1.00",
        "Deal 2 gives $21.00, beating Deal 1 ($23.00) because 20% of $25.00 is $2.00",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A winter coat has a regular price of $80.00. Coupon A takes 15% off, and Coupon B takes $10.00 off (limit one coupon per item). Which calculation picks the lower final price accurately?",
      choices: [
        "Coupon B wins at $70.00 because 15% of $80.00 is only $8.00 off ($72.00)",
        "Coupon A wins at $68.00 ($80.00 × 0.15 = $12.00 off; $80 − $12 = $68), saving $2.00 more than Coupon B ($70.00)",
        "Coupon A wins at $65.00 ($80.00 − $15.00 = $65.00), saving $5.00 more than Coupon B ($70.00)",
      ],
      correct: 1,
      rubric: {
        what: "calculating exact final prices for both percent-off and dollars-off offers on the same item and selecting the lower cost",
        notYet:
          "Treats the percentage figure as a flat dollar subtraction or picks the larger headline number without computing both final prices.",
        partly:
          "Computes dollars-off accurately but makes a percent multiplication slip or stops before subtracting savings to compare final prices.",
        yes: "Accurately converts percent-off and dollars-off offers into final prices on the same item and selects the genuinely lower cost.",
      },
    },
  },

  "aivo.life.7.disagree-respectfully": {
    materials:
      "three-part respectful disagreement frame, calm-timing cue card, and speech/AAC/email draft strip",
    stimulus:
      "Respectful Disagreement & Alternative Frame\n1. Acknowledge the adult's decision or goal: 'I hear that you want our science partners finished before Friday.'\n2. State your disagreement calmly using 'I' wording (no insults, shouting, or walking out): 'I see it differently about working in the hallway because the echo makes it hard for me to track our notes.'\n3. Propose a workable alternative that still respects the goal: 'Could we use the quiet corner table inside the room or reserve a library carrel for 20 minutes instead?'\nModes: Calm spoken voice | Written note | School email | AAC sentence builder",
    teach:
      "Growing into a strong seventh-grade self-advocate does not mean agreeing silently with every adult decision—it means knowing how to disagree without escalating into an argument and pairing your concern with a realistic alternative. Adults listen much more openly when you start by acknowledging their underlying goal (like safety, fairness, or finishing on time), state the exact part you disagree with using calm 'I' language, and offer a concrete Plan B that still solves the problem. Even if the adult keeps the original call for today, proposing a thoughtful alternative builds trust and keeps the door open for next time.",
    guided: {
      prompt:
        "During homeroom, Mr. Torres moves Jordan's weekly reading-response time to the noisy hallway bench so the classroom stays clear for group filming. Jordan disagrees because hallway traffic ruins his focus. Using the three-part frame, which response works best?",
      choices: [
        "Walk out of class without saying a word and refuse to complete the reading response for the rest of the week",
        "Say or AAC-message: 'I see you need room for filming—hallway echo breaks my focus; could I read in the library?'",
        "Say loudly in front of the class: 'That new rule makes zero sense and you never think about anyone else!'",
      ],
      correct: 1,
      hint: "Look for all three pieces of the frame: acknowledge the teacher's goal, state your specific concern calmly, and offer a practical Plan B.",
    },
    practice: {
      prompt:
        "At home, Sophia's aunt sets a new rule that all electronics must stay downstairs starting at 8:00 PM on school nights, which interferes with Sophia's habit of listening to calm audiobooks before sleep at 8:45 PM. How can Sophia disagree respectfully and propose an alternative?",
      choices: [
        "Agree at dinner, then secretly sneak her phone upstairs under her pillow right after her aunt goes to bed",
        "Tell her aunt that nobody else's family has bedtime screen rules and slam her bedroom door on the way up",
        "Say calmly: 'I respect the 8:00 PM screen-off goal—could I leave my phone downstairs and use a screen-free audio player?'",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each part of a respectful disagreement message to what makes it effective with an adult.",
      pairs: [
        ["'I get that you want everyone safe walking home'", "Shows you heard the adult's main goal before pushing back"],
        ["'I disagree with taking the 4:30 PM bus because lab runs until 4:25'", "Names the exact practical barrier without personal attacks"],
        ["'Could I take the 4:50 PM bus and text you when I board?'", "Offers a concrete Plan B that still meets the safety goal"],
        ["'Could we talk for two minutes after class or by email?'", "Chooses a calm private moment instead of a public power struggle"],
      ],
    },
    check: {
      prompt:
        "Why does proposing a concrete alternative make an adult much more likely to reconsider a decision than simply saying 'That's unfair'?",
      choices: [
        "An alternative shows you respect the original goal and hands the adult a realistic solution they can actually say yes to",
        "Proposing an alternative legally forces adults to accept whatever option a student suggests first",
        "Adults never notice tone or timing as long as a student repeats 'That's unfair' three times",
      ],
      correct: 0,
    },
    reteach:
      "Use the shorthand 'Goal, Gap, Swap' whenever an adult makes a call that genuinely does not work for you. Name their Goal in one line, explain the Gap it creates for you calmly, and offer a practical Swap—spoken, written, emailed, or via AAC. Choosing a private two-minute window right after class or after dinner keeps everyone's shoulders down and turns a clash into problem-solving.",
    transfer: {
      setting: "Coach assigning an adapted PE station",
      prompt:
        "During gym, a substitute coach tells Marcus—who uses forearm crutches—to sit on the bleachers keeping score instead of joining the archery accuracy unit. Marcus wants to participate safely. How should he disagree respectfully?",
      choices: [
        "Sit silently on the bleachers looking angry for the whole period without mentioning his adapted archery plan",
        "Share calmly via speech or card: 'I know safety comes first—could I shoot from a seated end-lane bench like usual?'",
        "Grab a bow without asking the substitute and walk straight onto the range while other students are aiming",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Ms. Morales assigns Caleb a five-minute solo standing speech in front of the class on Thursday, even though Caleb has severe voice fatigue and uses a speech-generating tablet during long presentations. Which message demonstrates disagreeing respectfully and offering a strong alternative?",
      choices: [
        "Tell Ms. Morales during class that public speaking is pointless and skip Thursday morning's period altogether",
        "Agree to stand silently in front of the class for five minutes without ever mentioning his voice fatigue or tablet",
        "Share privately: 'I know you're checking our delivery—long speaking strains my voice; may I present seated via tablet?'",
      ],
      correct: 2,
      rubric: {
        what: "expressing respectful disagreement with an adult decision using calm language, naming the barrier, and proposing a goal-aligned alternative",
        notYet:
          "Escalates with insults, shuts down silently, or ignores the adult's underlying goal without suggesting a workable alternative.",
        partly:
          "Voices disagreement calmly in an appropriate setting, needing a prompt to acknowledge the adult's goal or propose a realistic alternative.",
        yes: "Calmly acknowledges the adult's goal, clearly states the specific disagreement via speech/note/AAC, and offers a practical alternative.",
      },
    },
  },

  "aivo.life.7.keep-work-routine": {
    materials:
      "two-week 4-step work-routine tracker (Arrive, Gather, Do Task, Clean Up), posted station checklist, and breakdown-fix log",
    stimulus:
      "Two-Week School Store Work Routine Log — Stocking Shift (3:15–3:45 PM)\n4 Routine Steps: (1) Arrive on time  (2) Gather price stickers & bin  (3) Stock & face shelves  (4) Clean up trash & return scanner\nWeek 1: Mon 1✓2✓3✓4✓ | Tue 1✓2✓3✓4✓ | Wed 1✓2✓3✓4✗ (left stickers out) | Thu 1✓2✓3✓4✓ | Fri 1✓2✓3✓4✗ (forgot scanner return)\nWeek 2: Mon 1✓2✓3✓4✓ | Tue 1✗ (late 6 min) 2✓3✓4✗ (rushed cleanup) | Wed 1✓2✓3✓4✓ | Thu [Today]",
    teach:
      "A solid work routine is more than just the middle task—employers and supervisors judge all four bookends equally: arriving ready, gathering your tools, doing the job accurately, and leaving the workspace reset for the next shift. Tracking all four steps across two full weeks exposes the exact spot where your routine breaks down. Look at the School Store log above: Steps 2 and 3 stayed rock-solid, while Step 4 (Clean Up) slipped three separate times—especially when arriving late squeezed the end of the shift. Fixing the weak link with a five-minute cleanup alarm makes the whole two-week routine dependable.",
    guided: {
      prompt:
        "Inspect the Two-Week School Store Work Routine Log through Week 2 Tuesday. Where is the routine breaking down most often, and what adjustment fixes the root cause?",
      choices: [
        "Step 2 (Gather) is the biggest breakdown, so the student should skip grabbing price stickers on Wednesdays",
        "Steps 1 through 4 are already flawless, so no routine adjustments are needed during Week 2",
        "Step 4 (Clean Up) slipped three times—often when time ran tight—so setting a 3:40 PM five-minute cleanup reminder and arriving on time protects closing steps",
      ],
      correct: 2,
      hint: "Scan down the '4' column across Week 1 and Week 2 to see which step has repeated X marks.",
    },
    practice: {
      prompt:
        "During a two-week library-shelving shift, Maya arrives on time and shelves books accurately, but keeps walking to the stacks without her cart step-stool or shelf markers, forcing three trips back to the supply closet. Which routine step needs tightening?",
      choices: [
        "Step 2 (Gather Materials)—using a quick 3-item supply check at the start of every shift so she brings cart, stool, and markers in one trip",
        "Step 4 (Clean Up)—leaving the step-stool inside the stacks overnight so she never has to put it away",
        "Step 1 (Arrive)—arriving ten minutes after her shift begins so other volunteers set out her supplies",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each workplace habit to the phase of the 4-step work routine it belongs to.",
      pairs: [
        ["Checking in at the station by 3:15 PM ready to work", "Step 1: Arrive"],
        ["Pulling the supply caddy, checklists, and scanner before starting", "Step 2: Gather Materials"],
        ["Restocking binders neatly by color with labels facing forward", "Step 3: Do the Task"],
        ["Recycling empty cartons, wiping the counter, and plugging in the scanner", "Step 4: Clean Up"],
      ],
    },
    check: {
      prompt:
        "Why do supervisors consider setup and cleanup just as much a part of your work record as the main task itself?",
      choices: [
        "Because cleanup is the only part of a shift that counts toward checking off attendance",
        "Because missing tools or an unreset station slows down the next worker and signals an unfinished shift",
        "Because workers are allowed to skip the main task whenever cleanup looks extra neat",
      ],
      correct: 1,
    },
    reteach:
      "Picture your work shift like a sturdy four-legged stool: Arrive, Gather, Do, Clean Up. If even one leg wobbles—usually Step 2 (forgetting a tool) or Step 4 (running out of time before resetting)—the whole shift feels messy. Put a simple 4-box visual strip right on your clipboard or phone and set a gentle chime five minutes before shift end so Cleanup never gets squeezed out.",
    transfer: {
      setting: "Two-week cafeteria recycling crew",
      prompt:
        "On a two-week cafeteria recycling crew, Leo's log shows he completes Steps 1, 2, and 3 cleanly every day, but twice left damp sorting gloves on top of the clean lunch tables during Step 4 when the bell rang. What change keeps his routine complete?",
      choices: [
        "Stop wearing sorting gloves altogether so there is nothing left to put away at the bell",
        "Keep doing the task right up until the dismissal bell rings and leave glove cleanup for the custodian",
        "Stop sorting three minutes before the bell to rinse and hang gloves on the drying hook and initial Step 4 on the shift sheet",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "After ten days in the school media-equipment room, Ava reviews her work-routine log: Arrive 10/10, Gather 9/10, Do Task 10/10, Clean Up 6/10 (four days with uncoiled mic cables). Which plan best uses her record to strengthen her work routine?",
      choices: [
        "Target Step 4 (Clean Up) by setting a 5-minute closing timer for coiling cables and checking Step 4 daily",
        "Ignore the four cable misses because scoring 10/10 on Arrive and Do Task makes closing cleanup optional",
        "Stop filling out the Step 4 column during Week 3 so the log looks cleaner when the coordinator checks it",
      ],
      correct: 0,
      rubric: {
        what: "tracking all four work-routine phases (arrive, gather, do task, clean up) across two weeks and targeting specific breakdown points",
        notYet:
          "Focuses only on the middle task while omitting setup or cleanup, or overlooks recurring gaps recorded in the work log.",
        partly:
          "Logs all four routine steps across multiple shifts, needing a prompt to diagnose the breakdown pattern and build a cue to fix it.",
        yes: "Maintains a consistent four-step routine log across two weeks, pinpoints recurring setup or cleanup slips, and implements a concrete fix.",
      },
    },
  },

  "aivo.life.7.lost-in-community-plan": {
    materials:
      "pocket lost-plan card (meeting spot, emergency contacts, safe helpers), phone/AAC backup message, and landmark-check guide",
    stimulus:
      "Community Lost Plan Card — Downtown Festival / Mall Outing\n• Step 1 — STOP & STAY VISIBLE: Do not wander farther searching random exits; stay near a bright landmark or store entrance.\n• Step 2 — CONTACT PLANNED PERSON: Call or text Mom (555-0148) or Aunt Nina (555-0192) with your exact landmark name.\n• Step 3 — BACKUP (If phone is dead/lost or no answer): Go to an obvious Safe Helper — uniformed security, store cashier behind a counter, or Information Desk — and show this card or AAC screen.\n• Pre-Agreed Meeting Spot: Main Clock Tower Information Desk (inside East Atrium).",
    teach:
      "Getting separated from your family or group in a crowded mall, transit station, or street festival happens to teens and adults alike—what keeps it calm and safe is following a pre-planned lost routine instead of wandering farther away. The moment you realize you are separated, STOP moving deeper into the crowd, step to a visible well-lit spot, and try calling or texting your planned contact with the exact sign or store name right beside you. If your phone battery dies or nobody answers, move straight to your pre-agreed meeting spot—or ask a clearly identifiable safe helper such as a cashier behind a counter, transit attendant, or uniformed security officer—never leaving the venue with a stranger offering a ride.",
    guided: {
      prompt:
        "During a crowded Saturday street fair, Noah turns around after buying lemonade and cannot see his parent anywhere. His phone battery just died. Using the Community Lost Plan Card, what should Noah do next?",
      choices: [
        "Stop wandering, go directly to the pre-agreed Main Clock Tower Information Desk (or nearest uniformed security/cashier), and ask them to call Mom at 555-0148 from his card",
        "Walk five blocks out to the parking garage alone to check whether his family's car is still parked there",
        "Accept an offer from a friendly fairgoer near the curb to hop in their van and drive around looking for his mom",
      ],
      correct: 0,
      hint: "Check Step 1, Step 3, and the Pre-Agreed Meeting Spot on the Community Lost Plan Card when a phone is dead.",
    },
    practice: {
      prompt:
        "At a large museum, Maya realizes she got separated from her school tour group in the Dinosaur Hall, and her phone still has battery. Why should she stay visible right by the Dinosaur Hall desk while messaging her chaperone instead of running through three other wings?",
      choices: [
        "Because museum doors lock automatically whenever a student walks from one exhibit wing into another",
        "Because waiting at one named landmark lets her chaperone walk straight to her instead of missing each other",
        "Because student cell phones can only send or receive text messages inside the Dinosaur Hall exhibit",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each person or place in a community outing into Reliable Safe Helper or Unsafe Choice When Separated.",
      pairs: [
        ["Uniformed transit attendant inside a staffed station booth", "Reliable Safe Helper"],
        ["Unknown person near the exit offering a car ride to find your group", "Unsafe Choice When Separated"],
        ["Store cashier working behind a lit customer-service counter", "Reliable Safe Helper"],
        ["Wandering outside into an unlit side alley looking for your parent", "Unsafe Choice When Separated"],
      ],
    },
    check: {
      prompt:
        "Why is carrying a laminated paper contact card (or memorized backup phone number) still smart even when you normally carry a smartphone?",
      choices: [
        "Because smartphones cannot save emergency contact numbers for parents or guardians",
        "Because station security desks refuse to help any visitor who carries a cell phone",
        "Because phones can die or lose indoor signal, and a card lets a safe helper call immediately",
      ],
      correct: 2,
    },
    reteach:
      "Lock in four steady words before any community trip: Stop, Spot, Contact, Helper. Stop wandering the instant you separate; Spot a bright visible landmark or your pre-agreed meeting point; Contact your planned person with that exact landmark; and if you cannot reach them, show your card or AAC message to a staffed Helper behind a desk or in uniform.",
    transfer: {
      setting: "Busy regional train terminal",
      prompt:
        "While changing trains with his uncle at Central Station, Eli steps out of the elevator into a rush of commuters and loses sight of his uncle. Eli uses an AAC tablet and sees a staffed Transit Information Booth twenty feet away. What is his best move?",
      choices: [
        "Move straight to the staffed Transit Booth and show his AAC Lost Plan with his uncle's number and meeting spot",
        "Board the next train leaving Platform 2 by himself hoping his uncle climbed onto the very same rail car",
        "Walk out the street exit onto the sidewalk and ask passing car drivers if they saw a man in a blue coat",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Before entering a huge weekend book festival with her sister, Priya wants to be sure her lost plan works even if crowds jam cell service. Which full set of backup steps follows the community lost plan accurately?",
      choices: [
        "Skip picking a meeting spot so they can roam freely, and catch any city bus home alone if they get separated",
        "Set the Information Tent as the meeting spot, pack a contact card, stay visible if split, and ask staffed helpers to call",
        "Promise to sprint through every festival tent aisle calling each other's names until they bump into one another",
      ],
      correct: 1,
      rubric: {
        what: "executing a structured community lost plan: stopping movement, staying visible, contacting planned adults, and engaging safe helpers",
        notYet:
          "Wanders farther into crowds or parking areas, leaves with an unverified stranger, or lacks any contact or meeting-spot backup.",
        partly:
          "Stops moving and attempts to call a planned contact, needing a cue to carry a backup card or identify an appropriate safe helper.",
        yes: "Consistently follows stop-stay-visible, landmark contact, pre-agreed meeting spot, and staffed safe-helper steps across spoken, card, or AAC modes.",
      },
    },
  },

  "aivo.life.7.mail-at-post-office": {
    materials:
      "addressed practice parcel, post-office counter checklist, payment card/cash, and printed mailing receipt with tracking number",
    stimulus:
      "Post Office Counter Receipt — Oakridge Branch #104\n• Service Selected: Ground Advantage Parcel (Weight: 1 lb 4 oz)\n• Destination ZIP: 97205 (Portland, OR) | Return Address Verified: Yes\n• Postage Paid: $6.45 (Paid: $10.00 cash | Change Due: $3.55)\n• Tracking Number: 9400-1118-9922-0481-7730-12\n• Estimated Delivery: 3–5 business days\nCounter Steps: (1) Check sealed tape & both addresses  (2) Wait in line  (3) Place on scale & choose shipping speed  (4) Pay postage  (5) Keep receipt for tracking & proof of mailing.",
    teach:
      "Mailing a package or important letter at the post office counter is a straightforward five-step errand that gives you proof your item actually entered the mail system. Before stepping in line, double-check that the parcel is taped shut firmly and shows BOTH the recipient's full address (with ZIP code) in the center and your return address in the top-left corner. At the counter, place the item on the clerk's scale, tell or show via card/AAC whether you want standard ground or faster delivery, pay the exact postage, and ALWAYS keep the printed receipt—because that slip holds both your payment record and the tracking number if the package is ever delayed.",
    guided: {
      prompt:
        "At the counter, Gabe hands the clerk a sealed package headed to ZIP 97205, chooses Ground Advantage for $6.45, pays with a $10.00 bill, and gets $3.55 change. The clerk asks, 'Do you want your receipt?' Using the Counter Receipt details, what should Gabe do?",
      choices: [
        "Say no thanks to save paper because the clerk already scanned the box on the scale",
        "Take and store the receipt safely because it contains the tracking number (9400-1118-9922-0481-7730-12) and proof of payment",
        "Tape the payment receipt onto the outside of the parcel so the recipient sees how much postage cost",
      ],
      correct: 1,
      hint: "Look at the tracking number and Step 5 on the Post Office Counter Receipt—why do senders keep that paper?",
    },
    practice: {
      prompt:
        "Before getting in the post-office line to mail a birthday book to her cousin, Chloe inspects the padded envelope: the flap is sealed tight and her cousin's street address, city, state, and ZIP code are written neatly in the center, but the top-left corner is completely blank. What should she add before stepping up to the counter?",
      choices: [
        "Her cousin's phone number written five times across the blank top-left corner of the envelope",
        "Her estimated postage total written in pencil right where the postal clerk places the label",
        "Her own full return address in the top-left corner so the parcel returns safely if undeliverable",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each detail on a Post Office Counter Receipt to the question it helps you verify after mailing.",
      pairs: [
        ["Tracking Number (9400-1118-9922)", "Where is my package right now and did it arrive?"],
        ["Destination ZIP Code (97205)", "Did the clerk enter the right destination city/area?"],
        ["Postage Paid ($6.45) & Change ($3.55)", "Did my payment and change match correctly?"],
        ["Date & Branch Stamp (Oakridge #104)", "What proof shows the exact day and place I mailed it?"],
      ],
    },
    check: {
      prompt:
        "Why is mailing an important package at the staffed counter better than dropping an unweighed box in a street collection bin?",
      choices: [
        "The counter clerk weighs the parcel accurately for exact postage and prints a dated receipt with a tracking number as proof you sent it",
        "Street collection bins are only for postcards and never accept sealed letters with stamps",
        "Post office counters automatically give free shipping to middle-school students",
      ],
      correct: 0,
    },
    reteach:
      "Remember the counter sequence in five beats: Pack & Address (both To and From), Weigh, Choose Service, Pay, Keep Proof. If talking across a busy counter feels tough, hand the clerk a brief note or show your AAC screen—'Standard ground shipping with a printed tracking receipt, please.' Tuck that receipt straight into your wallet or snap a quick photo of it on your phone before walking out the door.",
    transfer: {
      setting: "Returning a borrowed robotics sensor by mail",
      prompt:
        "Omar's robotics team must mail a borrowed sensor back to the competition office by Friday and email proof that it shipped. At the post office, the clerk quotes $8.20 for Ground Advantage (arrives in 3 days with tracking) or $28.50 for Overnight. Omar pays with a $20.00 bill for Ground Advantage. How much change should he check for, and what proof does he keep?",
      choices: [
        "Check for $12.80 change and ask the postal clerk to remember the tracking code until Friday",
        "Check for $11.80 change ($20.00 − $8.20) and keep the dated tracking receipt for his coach",
        "Pay $28.50 without team approval and drop the printed receipt straight into the lobby trash",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Tessa mails a $5.75 practice parcel at the post office counter using a $10.00 bill. Which complete sequence shows handling the counter mailing, change check, and proof of sending accurately?",
      choices: [
        "Leave the return address off, drop the box on the counter without weighing it, and walk out without checking change or receipt",
        "Verify both addresses, pay $5.75, leave the $4.25 change on the counter, and decline the printed receipt",
        "Verify secure tape plus both addresses, place the parcel on the scale and pick standard shipping, confirm $4.25 change ($10.00 − $5.75), and save the dated receipt with its tracking number",
      ],
      correct: 2,
      rubric: {
        what: "preparing an addressed parcel, completing the post-office counter transaction accurately, checking payment/change, and retaining receipt proof",
        notYet:
          "Omits return/destination addresses, skips counter weighing or payment checks, or discards the receipt containing tracking proof.",
        partly:
          "Completes addressing and payment at the counter accurately, needing a prompt to verify the printed ZIP/change or save the tracking receipt.",
        yes: "Independently checks sealing and both addresses, completes the counter mailing via speech/card/AAC, verifies payment/change, and saves the tracking receipt.",
      },
    },
  },

  "aivo.life.7.manage-group-chats": {
    materials:
      "group-chat control menu (Mute, Leave, Block, Report), pile-on warning checklist, and trusted-adult escalation card",
    stimulus:
      "Group Chat Controls — Choosing the Right Tool\n• MUTE (Silence notifications): Chat is harmless but buzzing nonstop during homework, sleep, or family time.\n• LEAVE GROUP: Topic no longer fits you, constant off-topic drama wastes energy, or you want out cleanly.\n• SCREENSHOT + REPORT + TELL AN ADULT: Thread crosses the line into a PILE-ON (multiple people mocking, threatening, sharing private photos, or ganging up on one person) or harassment.\nRule: Going quiet stops notifications, but a pile-on needs documentation and an adult—never join in or forward screenshots to gossip.",
    teach:
      "Group chats make planning school projects and weekend hangouts easy, yet they can also spiral fast into hundred-message notification storms or mean pile-ons targeting one classmate. Managing your digital space means picking the exact control that matches what is happening: use Mute when friends are just chatting loudly while you need homework focus or sleep; use Leave when a chat has turned toxic or irrelevant; and switch to Screenshot, Report, and Tell a Trusted Adult the moment a chat crosses into a pile-on—where several voices gang up to humiliate, threaten, or expose private details about someone. Knowing the difference between ordinary noise and real harm protects both your focus and your peers.",
    guided: {
      prompt:
        "At 9:30 PM on a Tuesday, Maya's seventh-grade soccer team chat buzzes 40 times in ten minutes with teammates debating which jersey color looks coolest for Saturday. Maya needs to finish reading and sleep. Which chat control fits best?",
      choices: [
        "Report every teammate to the platform for harassment because the phone buzzed during homework",
        "Reply angrily in all caps telling everyone they are annoying and kick people out of the chat",
        "Mute notifications for the chat overnight so she can sleep and read any coach updates calmly in the morning",
      ],
      correct: 2,
      hint: "Look at the first bullet on the Group Chat Controls chart—this thread is lively and harmless, just loud at the wrong time.",
    },
    practice: {
      prompt:
        "In a 15-person class chat, four students start posting edited embarrassing photos of one quiet classmate and daring others to add mean captions. How should Devon recognize what is happening and respond?",
      choices: [
        "Spot the pile-on, avoid reacting, screenshot evidence, report it, leave the chat, and tell a trusted adult",
        "Mute the chat for 8 hours and keep quiet about the edited photos so nobody realizes he saw them",
        "Tap a laughing emoji just so the four classmates do not turn their attention toward him next",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each group-chat scenario to the control and response that fits the situation best.",
      pairs: [
        ["Friends trading harmless pet memes while you are studying for math", "Mute notifications until homework is done"],
        ["Old summer-camp chat you no longer know anyone in keeps pinging daily", "Leave the group chat cleanly"],
        ["Five people mocking one classmate's speech and sharing private screenshots", "Screenshot evidence, report, and tell a trusted adult"],
        ["One unknown account keeps spamming scam links inside a study group", "Do not click links; report and block the spam account"],
      ],
    },
    check: {
      prompt:
        "What clearly separates ordinary group-chat noise from a 'pile-on' that requires reporting to an adult?",
      choices: [
        "Ordinary noise happens during daytime hours, while pile-ons only happen after midnight on weekends",
        "A pile-on means multiple people ganging up to humiliate, threaten, or expose one target—not silly chatter",
        "A pile-on only crosses the line when more than fifty messages arrive inside a single minute",
      ],
      correct: 1,
    },
    reteach:
      "Ask yourself two fast questions whenever a group chat feels stressful: 'Is this just distracting me, or is somebody actually being targeted and hurt?' Distraction calls for Mute or Leave—you control your own notifications. Targeting or ganging up calls for Evidence, Report, and an Adult—silent muting does not protect a classmate who is being piled on.",
    transfer: {
      setting: "After-school gaming server chat",
      prompt:
        "On a middle-school gaming server chat, one player accidentally loses a match, and six teammates flood the channel with insults, post the player's real school name, and tell them to quit forever. What is the strongest action for a bystander like Sam?",
      choices: [
        "Mute the channel for one hour and rejoin tomorrow without telling moderators or an adult",
        "Post a quick joke about the lost match to lighten the mood while the personal insults continue",
        "Stay out of the insults, screenshot and report the doxxing pile-on, support the player, and alert an adult",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "During the same week, Ava faces two chat situations: (A) her science-project group sends 25 cheerful messages brainstorming poster colors while she is at dinner, and (B) a weekend hangout chat turns into four kids mocking a classmate's mobility aid and spreading rumors. Which pair of choices matches both situations accurately?",
      choices: [
        "Mute Situation A during dinner so she can check in later; in Situation B, do not join in—screenshot the pile-on, use platform report, leave the chat, and show a trusted adult",
        "Report both Situation A and Situation B to the school principal immediately because both chats sent too many messages",
        "Mute both Situation A and Situation B for a week so she never has to deal with either group again",
      ],
      correct: 0,
      rubric: {
        what: "distinguishing everyday chat noise from harmful pile-ons and selecting mute, leave, or screenshot-and-report actions appropriately",
        notYet:
          "Participates in or ignores a pile-on without adult reporting, or misapplies reporting to harmless off-topic chatter.",
        partly:
          "Selects mute or leave accurately for noisy chats, needing a cue to document and escalate a targeted pile-on to a trusted adult.",
        yes: "Accurately pairs mute/leave with routine noise or off-topic chats and identifies, documents, reports, and escalates pile-ons safely.",
      },
    },
  },

  "aivo.life.7.map-trusted-people": {
    materials:
      "personal help-map diagram (4 zones: Health, School, Feelings, Money), role-match cards, and contact-mode icons",
    stimulus:
      "My Personal Help Map — Matching the Problem to the Right Trusted Person\n• HEALTH / BODY (fever, rash, medication question, injury): Parent/Guardian | School Nurse | Clinic Doctor\n• SCHOOL / LEARNING (confusing assignment, missing accommodation, locker/schedule issue): Subject Teacher | Case Manager / Advisor | School Counselor\n• FEELINGS / SAFETY (overwhelmed, friend conflict, bullying, feeling unsafe): School Counselor | Trusted Parent/Aunt/Mentor | Crisis/Support Adult\n• MONEY / WORK (budget slip, debit card lost, paycheck/allowance question): Parent/Guardian | Youth Bank Rep (with parent) | Job Coach\nBackup Rule: If Person #1 is unavailable, move calmly to Person #2 in that same zone.",
    teach:
      "Asking for help works much faster when you send the right problem to the right trusted person instead of guessing—or staying stuck because your first contact is busy. Building a personal help map organizes your support network into four real-life domains: Health, School, Feelings/Safety, and Money. Each domain gets a primary person AND a backup person, plus the easiest way to reach them—whether stopping by an office, texting, emailing, or using an AAC message card. Having your map written down before a crisis hits means you never have to scramble to remember who handles what.",
    guided: {
      prompt:
        "During third period, Leo notices his school laptop screen-reader accommodation stopped working right before a social studies quiz, and his subject teacher is briefly helping another student. Using the Personal Help Map, who is the best matched person to contact?",
      choices: [
        "His subject teacher once free—or his backup School contact (case manager/tech desk)—before the quiz starts",
        "The youth bank representative listed under Money because school laptops cost real money to repair",
        "Nobody at school—wait until next month's dental checkup to mention that the laptop stopped reading",
      ],
      correct: 0,
      hint: "Look under the SCHOOL / LEARNING zone on the Help Map to see both the primary and backup contacts for an accommodation issue.",
    },
    practice: {
      prompt:
        "At home on Saturday, Keisha realizes her youth debit card is missing from her zippered wallet after returning from the corner store. According to a well-built help map, whom should she contact right away?",
      choices: [
        "Her band director via school email on Monday morning so he knows she lost her card",
        "Her parent or guardian immediately—her Money-zone primary contact—so they can lock the card with the bank right away",
        "A classmate in her gaming group chat to ask whether anyone knows her bank's phone number",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each real-life seventh-grade problem to the trusted person best suited to help with that domain.",
      pairs: [
        ["Dizziness and a sore throat starting halfway through science lab", "School Nurse and Parent/Guardian (Health)"],
        ["Confusing algebra homework and missing extended-time pass", "Math Teacher or Case Manager (School)"],
        ["Ongoing friend pile-on leaving you anxious every morning", "School Counselor or Trusted Family Adult (Feelings/Safety)"],
        ["Lost debit card or questions about setting up a savings goal", "Parent/Guardian or Youth Bank Rep with Parent (Money)"],
      ],
    },
    check: {
      prompt:
        "Why should every zone on your personal help map list at least TWO trusted people—a primary contact and a backup?",
      choices: [
        "Because schools require students to ask every single adult in the building the exact same question",
        "Because trusted people can only help with one problem per school year",
        "Because if your first trusted adult is out sick, in a meeting, or unreachable, your backup keeps you moving without stalling",
      ],
      correct: 2,
    },
    reteach:
      "Think of a help map like four labeled drawers—Health, School, Feelings, Money. You would not hunt in the kitchen silverware drawer for a winter coat; matching your problem to the adult whose role fits that drawer gets you sharper, faster help. Keep your map tucked in your planner or saved in your phone/AAC notes with names, room numbers, and how to reach each person.",
    transfer: {
      setting: "Starting at a new summer youth program",
      prompt:
        "On Day 1 of a summer science camp, Nadia wants to update her help map for the new setting. She spots four staff roles on the welcome board: Camp Nurse, Robotics Instructor, Camp Counselor, and Program Billing Coordinator (contacted through parents). If Nadia scrapes her knee on the trail and also feels nervous about her lab group, whom should she match to each?",
      choices: [
        "Go to the Camp Nurse for the scraped knee (Health) and talk with the Camp Counselor or Robotics Instructor about lab-group comfort (Feelings/Learning)",
        "Ask the Program Billing Coordinator to bandage her knee and reassign her lab partners",
        "Skip updating her help map for summer camp because she already memorized her middle-school teachers' room numbers",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "During one busy week, Jordan faces four different snags: a persistent earache, an unclear history rubric, feeling overwhelmed after an argument with a close friend, and a math question about dividing his monthly allowance. Which help-map plan matches every need to the right trusted support?",
      choices: [
        "Ask the school nurse to solve all four problems—earache, history rubric, friend conflict, and monthly allowance—during one five-minute pass",
        "Earache -> Parent/School Nurse; History rubric -> History Teacher/Advisor; Overwhelmed feelings -> School Counselor/Trusted Adult; Allowance math -> Parent/Guardian",
        "Post all four problems on a public social-media story so strangers can vote on what Jordan should do next",
      ],
      correct: 1,
      rubric: {
        what: "mapping distinct health, school, emotional/safety, and money needs to appropriately matched primary and backup trusted adults",
        notYet:
          "Routes unrelated problems to the same mismatched contact or turns to unverified peers/strangers instead of trusted adults.",
        partly:
          "Matches two or three problem domains to appropriate trusted adults, needing a cue to add backups or match the remaining domain.",
        yes: "Accurately matches health, school, feelings/safety, and money problems to specific trusted primary and backup contacts with clear outreach modes.",
      },
    },
  },

  "aivo.life.7.monthly-budget-allowance": {
    materials:
      "one-month budget worksheet, fixed-vs-changing expense cards, calculator, and allowance/earnings log",
    stimulus:
      "One-Month Personal Budget — Total Monthly Income: $80.00 ($40.00 Allowance + $40.00 Dog-Walking)\n• FIXED EXPENSES (Expected every month): Transit Pass $20.00 + Phone Plan Share $15.00 + Planned Savings Transfer $15.00 = $50.00 total\n• REMAINING FOR CHANGING (FLEXIBLE) EXPENSES: $80.00 − $50.00 = $30.00\n  - Snacks & Drinks: $12.00 | Weekend Outings: $10.00 | Art Supplies: $8.00 (Sum = $30.00)\nCheck: Fixed ($50.00) + Changing ($30.00) = $80.00 (Zero overspending!)",
    teach:
      "Building a one-month budget from allowance or neighborhood earnings starts with one essential split: separate FIXED expenses (bills and savings commitments you expect every single month) from CHANGING expenses (flexible spending like snacks, movies, or hobby supplies that shifts week to week). Always fund your fixed costs first out of your total monthly income so you never accidentally spend transit or phone money on weekend treats. Whatever dollar amount remains becomes your real cap for changing expenses—and checking that Fixed + Changing never exceeds Total Income keeps the whole month stress-free.",
    guided: {
      prompt:
        "Maya earns $60.00 per month from allowance and tutoring a younger neighbor. Her fixed monthly expenses are a $18.00 bus card, $12.00 robotics club dues, and a $10.00 planned savings deposit. How much remains for her changing (flexible) expenses this month?",
      choices: [
        "$30.00 remains because savings deposits never count when budgeting monthly income",
        "$20.00 remains ($18.00 + $12.00 + $10.00 = $40.00 fixed; $60.00 − $40.00 = $20.00 flexible)",
        "$42.00 remains because only the $18.00 bus card needs to be subtracted from $60.00",
      ],
      correct: 1,
      hint: "Add all three fixed commitments ($18 + $12 + $10), then subtract that sum from $60.00 total income.",
    },
    practice: {
      prompt:
        "Midway through the month on the $80.00 budget above, the student has already paid all $50.00 in fixed costs and spent $24.00 of the $30.00 changing-expense bucket on snacks and art markers. Friends invite the student to a $12.00 movie. What does the budget show?",
      choices: [
        "There is $30.00 still open for the movie because $24.00 is much smaller than the $80.00 total",
        "Borrow $6.00 from next month's transit pass without updating any lines on the monthly sheet",
        "Only $6.00 stays in flexible funds ($30 − $24), so a $12 movie is $6 over—wait, swap, or earn $6",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each monthly student expense into Fixed (Expected Every Month) or Changing (Flexible Spending).",
      pairs: [
        ["$20.00 monthly youth transit pass", "Fixed (Expected Every Month)"],
        ["$9.00 occasional bubble tea and pretzels after school", "Changing (Flexible Spending)"],
        ["$15.00 agreed monthly family phone-plan contribution", "Fixed (Expected Every Month)"],
        ["$14.00 movie ticket or new sketchbook picked up one weekend", "Changing (Flexible Spending)"],
      ],
    },
    check: {
      prompt:
        "Why do financial planners allocate fixed expenses and planned savings BEFORE deciding how much to spend on changing wants?",
      choices: [
        "Funding fixed bills and goals first keeps essentials covered before impulse wants drain cash",
        "Changing flexible wants are impossible to write down clearly on a one-month budget sheet",
        "Paying recurring fixed costs first automatically doubles your monthly allowance or earnings",
      ],
      correct: 0,
    },
    reteach:
      "Picture your monthly income as water pouring into two buckets in strict order. Bucket 1 (Fixed & Savings) fills first to the exact dollar line—transit, recurring fees, planned savings. Only what overflows into Bucket 2 (Changing) is free for snacks, outings, and gear. Whenever Bucket 2 runs low, you adjust flexible wants rather than raiding Bucket 1.",
    transfer: {
      setting: "Summer yard-work monthly earnings plan",
      prompt:
        "In July, Caleb earns $100.00 mowing two neighbors' lawns. His fixed costs are a $25.00 youth rec-center pass, $20.00 bus pass, and $20.00 savings transfer ($65.00 total), leaving $35.00 for flexible spending. After spending $22.00 on snacks and comics, he wants an $18.00 concert tee. What is accurate?",
      choices: [
        "He still has $35.00 left for the tee because snacks come out of his $20.00 savings transfer",
        "He has $13.00 left ($35 − $22), which is $5.00 short of $18.00—wait or earn $5.00 more first",
        "He still has $78.00 left to spend freely since $100.00 minus $22.00 equals $78.00 remaining",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Elena receives $75.00 per month ($45.00 allowance + $30.00 pet-sitting). Her fixed monthly commitments are $20.00 transit card, $10.00 music sheet fee, and $15.00 savings transfer. Which complete one-month budget separates fixed and changing costs accurately without overspending?",
      choices: [
        "Fixed: $30.00 ($20 transit + $10 music) | Changing: $50.00 (snacks $20, outings $20, books $10) -> Total $80.00",
        "Fixed: $45.00 | Changing: $45.00 (snacks $15, outings $15, books $15) -> Total $90.00",
        "Fixed: $45.00 ($20 transit + $10 music + $15 savings) | Changing: $30.00 remaining (e.g., snacks $10, outings $12, books $8) -> Total $75.00",
      ],
      correct: 2,
      rubric: {
        what: "building a balanced one-month budget from income that distinguishes fixed obligations from changing expenses without exceeding total funds",
        notYet:
          "Mixes fixed and changing categories randomly, omits required fixed expenses, or builds a plan whose total exceeds monthly income.",
        partly:
          "Categorizes fixed and changing costs accurately, needing a cue to verify the subtraction or keep flexible spending within the remaining cap.",
        yes: "Accurately separates fixed obligations and savings from flexible spending, verifies all sums against monthly income, and adjusts flexible wants to stay balanced.",
      },
    },
  },

  "aivo.life.7.multi-errand-order": {
    materials:
      "Saturday errand checklist with store hours & block map, perishable-item tag, and sequence-planning strip",
    stimulus:
      "Saturday Multi-Errand Plan — Starting at 11:00 AM (Heading East along Main St)\n• Stop A — Post Office (2 blocks east): Open 9:00 AM–12:00 PM | Task: Mail parcel (~15 min)\n• Stop B — Public Library (3 blocks east): Open 10:00 AM–5:00 PM | Task: Return 2 books (~10 min)\n• Stop C — Corner Market (1 block east): Open 8:00 AM–8:00 PM | Task: Buy frozen berries & yogurt (~15 min; COLD PERISHABLES)\nConstraints to Weigh: (1) Closing times  (2) Route order (avoid backtracking)  (3) Heavy or cold items last!",
    teach:
      "Running two or three errands in one outing saves huge time and energy when you sequence the stops on purpose instead of walking in the order you scribbled them down. Check three constraints before leaving home: closing hours (any place shutting soon goes first), street layout (group stops along one smooth path so you do not crisscross back and forth), and load or perishables (buy frozen foods, ice cream, or heavy bags LAST on your way home so nothing melts or wears you out). Writing your 1-2-3 order on a pocket card or phone note keeps every stop smooth from start to finish.",
    guided: {
      prompt:
        "Starting at 11:00 AM using the Saturday Multi-Errand Plan above, which stop order fits the Post Office's 12:00 PM closing time, minimizes backtracking, and keeps the frozen berries and yogurt cold?",
      choices: [
        "1. Corner Market first (1 block east) -> 2. Public Library (3 blocks east) -> 3. Post Office last",
        "1. Public Library first (3 blocks east) -> 2. Corner Market (1 block east) -> 3. Post Office last",
        "1. Post Office first (closes 12:00 PM) -> 2. Library next east -> 3. Market last for cold food",
      ],
      correct: 2,
      hint: "Weigh all three rules: Post Office closes first at noon, Library is right past it, and frozen food goes last on the trip home.",
    },
    practice: {
      prompt:
        "At 3:15 PM after school, Marcus needs to complete three stops along Oak Avenue: Pharmacy prescription pickup (closes 4:00 PM), Hardware Store for picture hooks (closes 6:00 PM), and Ice Cream Shop pint pickup (closes 9:00 PM). Which sequence works cleanly?",
      choices: [
        "1. Pharmacy first (closes at 4:00 PM), 2. Hardware Store second, 3. Ice Cream Shop last right before heading home",
        "1. Ice Cream Shop first while it is sunny, 2. Hardware Store second, 3. Pharmacy last at 4:30 PM",
        "1. Hardware Store first, 2. Ice Cream Shop second, 3. Pharmacy third after picking up the melting pint",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each multi-errand planning constraint to the sequencing decision it guides.",
      pairs: [
        ["Post Office closes at 12:00 PM while other shops stay open late", "Schedule the earliest-closing stop first"],
        ["Grocery bag holds frozen yogurt and cold milk", "Place perishable cold items at the very end of the trip"],
        ["Library sits one block past the Post Office in the same direction", "Combine nearby stops in one forward leg instead of backtracking"],
        ["Returning three heavy library hardcovers before shopping", "Drop off heavy returns early so your bag or wheelchair pouch stays light"],
      ],
    },
    check: {
      prompt:
        "Why is checking store hours BEFORE setting off on a multi-errand trip just as important as checking distances on a map?",
      choices: [
        "Because the closest shops to home always close earlier than distant shops on Saturdays",
        "Because reaching an early-closing stop ten minutes late wastes the trip even when nearby",
        "Because neighborhood street maps never show businesses that shut before 5:00 PM daily",
      ],
      correct: 1,
    },
    reteach:
      "Use the quick acronym H-R-C before leaving on multi-stop errands: Hours (who closes soonest?), Route (can I move in one clean loop without crossing back?), and Cold/Heavy (drop heavy returns early, pick up cold or heavy groceries last!). Checking those three items in one minute turns three scattered chores into one calm trip.",
    transfer: {
      setting: "Saturday downtown errand loop with parent",
      prompt:
        "At 1:00 PM, Priya and her dad plan three stops on one paved avenue: (1) Shoe Repair Shop to pick up boots (closes 2:00 PM, 4 blocks north), (2) Dry Cleaner to drop off a heavy winter coat (closes 5:00 PM, 2 blocks north), and (3) Bakery for a frosted cake (closes 6:00 PM, 1 block north). Which order keeps the coat off their arms, beats the 2:00 PM cutoff, and protects the frosted cake?",
      choices: [
        "1. Bakery for the frosted cake first -> 2. Dry Cleaner drop-off -> 3. Shoe Repair at 2:15 PM",
        "1. Shoe Repair Shop first -> 2. Bakery cake pickup -> 3. Backtrack north to Dry Cleaner",
        "1. Dry Cleaner coat drop (2 blocks) -> 2. Shoe Repair before 2:00 PM -> 3. Bakery last home",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Starting at 10:30 AM, Sam has three errands: drop off a package at Mail Center (closes 11:30 AM, 3 blocks west), pick up notebook dividers at Office Mart (closes 7:00 PM, 2 blocks west), and buy cold sandwich meat at Deli (closes 6:00 PM, 1 block west). Which written errand order fits hours, route, and cold-food safety?",
      choices: [
        "1. Mail Center first (beats 11:30 AM closing & drops off package) -> 2. Office Mart heading back east (2 blocks) -> 3. Deli last (1 block from home so cold meat stays chilled)",
        "1. Deli first (1 block) -> 2. Office Mart (2 blocks) -> 3. Mail Center last after 11:45 AM while carrying sandwich meat",
        "1. Office Mart (2 blocks) -> 2. Deli (1 block) -> 3. Mail Center (3 blocks west) backtracking twice",
      ],
      correct: 0,
      rubric: {
        what: "sequencing two or three community errands by weighing operating hours, logical route order, and heavy or perishable items",
        notYet:
          "Orders stops randomly, misses an early closing time, backtracks repeatedly, or picks up melting/cold groceries at the start.",
        partly:
          "Respects either store hours or route order accurately, needing a prompt to place cold/perishable stops last.",
        yes: "Consistently arranges multi-errand stops so closing times are met, routes avoid unnecessary backtracking, and heavy drop-offs/perishables are timed cleanly.",
      },
    },
  },

  "aivo.life.7.plan-meals-groceries": {
    materials:
      "two-day meal grid, kitchen pantry/fridge inventory sheet, consolidated grocery list by store section, and highlighter",
    stimulus:
      "Two-Day Meal Plan & Kitchen Check\n• DAY 1: Breakfast — Oatmeal + 1 banana | Lunch — Turkey wrap + baby carrots | Dinner — Pasta + tomato sauce + broccoli\n• DAY 2: Breakfast — Yogurt + 1 banana | Lunch — Bean & cheese quesadilla + baby carrots | Dinner — Rice stir-fry + broccoli + tofu\n• ALREADY ON HAND (Pantry/Fridge Check): Rolled oats, dry pasta, rice, tortillas, shredded cheese, canned black beans.\n• GROCERY LIST (Combined Quantities, Skipping Stocked Items): Produce — 2 bananas, 1 bag baby carrots, 2 crowns broccoli | Dairy/Protein — Yogurt, turkey slices, 1 block tofu | Pantry — 1 jar tomato sauce.",
    teach:
      "Turning a two-day meal plan into one smart grocery list saves both money and wasted food through two simple moves: check what you ALREADY have at home before writing a single item down, and combine repeated ingredients across days into one clean quantity. Notice in the plan above that oats, pasta, rice, tortillas, cheese, and beans are already in the kitchen—so leaving them off the list prevents buying duplicates. Meanwhile, bananas appear on both mornings and broccoli appears at both dinners, so combining them into '2 bananas' and '2 crowns broccoli' grouped by store section makes shopping quick, accurate, and budget-friendly.",
    guided: {
      prompt:
        "Using the Two-Day Meal Plan & Kitchen Check above, why are tortillas, dry pasta, and canned black beans left OFF the final grocery list, while bananas are listed once as '2 bananas'?",
      choices: [
        "Those pantry items are already stocked, and combining Day 1–2 into '2 bananas' avoids duplicate buys",
        "Tortillas and pasta never appear in the two-day plan, and stores only sell bananas in matched pairs",
        "Grocery stores sell dry pasta and canned beans only when you plan at least seven full days of meals",
      ],
      correct: 0,
      hint: "Compare the two-day meals against the 'Already on Hand' inventory and count how many times bananas appear across Day 1 and Day 2.",
    },
    practice: {
      prompt:
        "Devon plans two days of simple lunches: Day 1 peanut-butter sandwich with apple slices; Day 2 tuna salad on whole-wheat bread with apple slices. Checking his kitchen, he sees a full jar of peanut butter and 2 cans of tuna, zero bread, zero mayo, and 1 apple left. What exact items belong on his grocery list?",
      choices: [
        "Peanut butter, 2 cans of tuna, bread, mayo, and 1 apple—buy everything listed in the recipes even if stocked",
        "1 loaf whole-wheat bread, 1 small jar mayo, and 1 more apple (combining with the 1 apple already at home for 2 days)",
        "Only 1 loaf of bread, skipping mayo and apples completely so the trip stays shorter",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each meal-planning and list-building step to the practical kitchen problem it prevents.",
      pairs: [
        ["Checking pantry and fridge before writing the shopping list", "Prevents buying extra pasta, rice, or beans you already own"],
        ["Combining Day 1 and Day 2 broccoli into '2 crowns broccoli'", "Prevents forgetting half an ingredient or doubling back down aisles"],
        ["Grouping items by Produce, Dairy/Protein, and Dry Goods", "Keeps your store route organized without crisscrossing aisles"],
        ["Reusing baby carrots and tortillas across two different meals", "Reduces food waste and stretches a weekly food budget"],
      ],
    },
    check: {
      prompt:
        "Why does planning meals that share overlapping fresh ingredients—like carrots or broccoli used on both Day 1 and Day 2—help a household food budget?",
      choices: [
        "Because grocery stores automatically discount fresh produce when you write it twice on paper",
        "Because overlapping ingredients cook themselves without using any kitchen appliances",
        "Because using one bag of carrots or bunch of broccoli across multiple meals prevents half-used produce from spoiling unused",
      ],
      correct: 2,
    },
    reteach:
      "Follow the three-step list builder every time you plan meals: (1) Write your 2-day menu, (2) Cross out every ingredient you verify is already stocked in your pantry or fridge, and (3) Merge repeat items into single totals grouped by store section (Produce, Cold/Protein, Pantry). That one page connects your kitchen straight to the grocery aisles with zero guesswork.",
    transfer: {
      setting: "Two-day weekend cabin trip with family",
      prompt:
        "For a two-day cabin trip, Sofia plans Day 1 scrambled eggs + toast (breakfast) and veggie chili (dinner), plus Day 2 egg-and-cheese burritos (breakfast) and leftover chili with corn chips (dinner). Her family already packed 1 loaf of bread, spices, and canned tomatoes, leaving eggs (needs 4 for Day 1 + 4 for Day 2 = 8 eggs), tortillas, shredded cheese, canned beans, and corn chips missing. Which grocery list entry accurately covers the eggs and missing items?",
      choices: [
        "1 dozen eggs (for all 8 needed), tortillas, cheese, beans, and corn chips—skipping stocked items",
        "Two separate lines for 1 dozen eggs each plus a second loaf of bread and extra canned tomatoes",
        "Only tortillas and corn chips, leaving eggs and beans off the shopping list until Sunday morning",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Liam plans two simple breakfasts and dinners: Day 1 cereal + berries and grilled cheese + tomato soup; Day 2 yogurt + berries and baked potatoes + shredded cheese. His kitchen already has cereal, milk, bread, and 2 cans of tomato soup. Which consolidated grocery list matches his two-day plan accurately?",
      choices: [
        "Cereal, milk, bread, tomato soup, yogurt, berries, cheddar slices, shredded cheese, and potatoes (ignoring stocked items)",
        "Produce: berries (enough for 2 breakfasts) & potatoes | Dairy: yogurt, sliced cheese for grilled cheese, & shredded cheese (skipping stocked cereal, milk, bread, and soup)",
        "Produce: potatoes only | Dairy: milk and yogurt only (omitting berries and cheese needed for three meals)",
      ],
      correct: 1,
      rubric: {
        what: "translating a two-day meal plan into one consolidated grocery list after checking on-hand ingredients and combining repeated items",
        notYet:
          "Copies every recipe ingredient without checking on-hand stock, omits required meal ingredients, or duplicates repeated produce on separate lines.",
        partly:
          "Removes stocked pantry items from the shopping list accurately, needing a cue to combine repeated quantities across both days.",
        yes: "Audits existing pantry/fridge stock, combines shared ingredients across both days into accurate totals, and organizes one clean matching grocery list.",
      },
    },
  },

  "aivo.life.7.plan-transit-app": {
    materials:
      "transit app trip-planner card (3 route options with transfer windows), clock/buffer checklist, and accessible-boarding toggle icon",
    stimulus:
      "Transit App Trip Options — Home to Science Museum (Workshop Starts: 1:30 PM)\n• Option A: Depart 12:25 PM (Bus 8) -> Arrive Central Hub 12:48 PM -> Board Light Rail Blue 12:50 PM [2-MIN TRANSFER!] -> Arrive Museum 1:12 PM.\n• Option B: Depart 12:15 PM (Bus 8) -> Arrive Central Hub 12:38 PM -> Board Light Rail Blue 12:50 PM [12-MIN TRANSFER] -> Arrive Museum 1:12 PM.\n• Option C: Depart 12:45 PM (Bus 8) -> Arrive Central Hub 1:08 PM -> Board Light Rail Blue 1:20 PM [12-MIN TRANSFER] -> Arrive Museum 1:42 PM [12 MIN LATE!].\nApp Checks: Verify direction/platform | Enable 'Wheelchair/Step-Free' filter if needed | Check transfer buffer (>= 8–10 min for safe switching).",
    teach:
      "Planning a trip in a transit app takes more than tapping the very first option at the top of the screen—you need to inspect three numbers together: departure time, transfer buffer, and arrival time relative to your event. A tight 2-minute transfer between a bus and light rail looks slick on paper, yet a single red light or ramp deployment makes you miss the connection completely. Picking an option that leaves 10 minutes earlier builds a calm 12-minute transfer cushion at the hub AND lands you at the museum with time to spare, while also letting you toggle step-free or elevator-accessible filters when needed.",
    guided: {
      prompt:
        "Review the three Transit App Trip Options above for a 1:30 PM Science Museum workshop. Which option gives the most dependable trip and why?",
      choices: [
        "Option A (leave 12:25 PM) because a 2-minute transfer leaves zero wasted minutes waiting at Central Hub",
        "Option B (leave 12:15 PM) because a 12-minute transfer buffer absorbs minor bus delays and still arrives at 1:12 PM—18 minutes before the 1:30 PM workshop",
        "Option C (leave 12:45 PM) because arriving at 1:42 PM is close enough to a 1:30 PM start time",
      ],
      correct: 1,
      hint: "Compare BOTH the transfer gap at Central Hub AND the final arrival time against 1:30 PM across Options A, B, and C.",
    },
    practice: {
      prompt:
        "Using the transit app to reach a 9:30 AM clinic appointment, Ava compares three trips: Trip 1 leaves 8:35 AM with a 10-minute transfer and arrives 9:15 AM; Trip 2 leaves 8:50 AM with a 2-minute transfer and arrives 9:28 AM; Trip 3 leaves 9:00 AM direct and arrives 9:40 AM. Which choice builds a reliable plan?",
      choices: [
        "Trip 3 because direct buses never require transferring even though arrival is 10 minutes past 9:30 AM",
        "Trip 2 because arriving two minutes before an appointment with a 2-minute bus switch gives plenty of cushion",
        "Trip 1 because the 10-minute transfer protects her connection and a 9:15 AM arrival gives 15 minutes to check in calmly",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each feature inside a transit trip-planning app to the travel detail it helps you check before leaving.",
      pairs: [
        ["'Arrive By' time filter", "Calculates which earlier departure gets you there before your event starts"],
        ["Transfer duration between Leg 1 and Leg 2", "Shows whether you have enough minutes to cross platforms or use an elevator"],
        ["'Step-Free / Accessible' routing toggle", "Prioritizes stations with working elevators and level boarding ramps"],
        ["Live service alerts banner", "Warns about route detours, elevator outages, or bus delays before you leave"],
      ],
    },
    check: {
      prompt:
        "Why is a 2-minute bus-to-train transfer risky even when the transit app lists it as an available itinerary?",
      choices: [
        "Any tiny traffic delay, crowded boarding, or elevator ride across platforms can easily eat up 2 minutes and cause a missed connection",
        "Transit apps automatically cancel your fare card whenever a transfer takes less than 5 minutes",
        "Light rail trains always wait at the platform until every connecting city bus arrives",
      ],
      correct: 0,
    },
    reteach:
      "Treat every transit-app trip check like a three-point inspection: (1) Arrival check—am I at least 10–15 minutes early? (2) Transfer check—do I have at least 8–12 minutes to change vehicles calmly, including elevator or ramp time? (3) Alert check—are there any detours or outages posted right now? Saving a screenshot of your chosen route and transfer stop keeps your plan visible even if cell service drops underground.",
    transfer: {
      setting: "Accessible transfer using a station elevator",
      prompt:
        "Jordan uses a power wheelchair and plans a transit-app trip to a Saturday comic expo opening at 11:00 AM. Route X has a 3-minute transfer requiring two elevators across platforms (arrives 10:52 AM), while Route Y leaves 15 minutes earlier with a 14-minute step-free transfer and arrives at 10:45 AM. Which trip plan fits best?",
      choices: [
        "Route X because two station elevators always complete a transfer in under three minutes",
        "Route Y with the 'Accessible / Step-Free' filter checked, giving a realistic 14-minute elevator transfer buffer and a calm 10:45 AM arrival",
        "Skip checking transfer times in the app and board the nearest bus at 10:45 AM hoping it reaches the expo",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Mateo needs to reach his 4:00 PM guitar lesson across town using a transit app. Plan 1 leaves 3:05 PM (11-min transfer at Oak Hub, arrives 3:46 PM). Plan 2 leaves 3:20 PM (2-min transfer at Oak Hub, arrives 3:58 PM). Plan 3 leaves 3:30 PM (direct, arrives 4:10 PM). Which plan demonstrates checking departure, transfer, and arrival accurately?",
      choices: [
        "Plan 3 because avoiding transfers matters more than arriving 10 minutes after a scheduled lesson begins",
        "Plan 2 because leaving 15 minutes later is better even with a 2-minute connection and zero check-in time",
        "Plan 1—departing at 3:05 PM with a dependable 11-minute transfer at Oak Hub, verifying live alerts, and arriving 14 minutes early at 3:46 PM",
      ],
      correct: 2,
      rubric: {
        what: "evaluating transit-app itineraries by verifying departure time, realistic transfer buffer, accessibility filters, and on-time arrival",
        notYet:
          "Picks an itinerary that arrives late or relies on an unrealistic 1–3 minute transfer without checking connection buffers or alerts.",
        partly:
          "Selects an on-time arrival in the app, needing a prompt to evaluate the transfer buffer or accessible routing options.",
        yes: "Consistently verifies departure timing, adequate transfer cushions, accessibility/live alerts, and early arrival margins in a transit app.",
      },
    },
  },

  "aivo.life.7.recognize-unsafe-relationships": {
    materials:
      "healthy-vs-controlling relationship signs chart, pattern-spotter scenario cards, and trusted-adult outreach card",
    stimulus:
      "Relationship Check — Healthy Boundaries vs. Controlling Warning Patterns\n• HEALTHY SIGNS: Respects when you say no | Encourages your other friendships & hobbies | Accepts privacy for your passwords & phone | Talks through disagreements without threats.\n• CONTROLLING / UNSAFE PATTERNS: Repeatedly demands your passwords or live location to 'prove loyalty' | Pressures you to cut off close friends or family | Uses guilt, anger, or threats to control what you wear or who you text | Isolates you and insists 'nobody else cares like I do.'\nAction: Notice the REPEATED PATTERN (not just one awkward day) -> Tell a trusted adult (parent, counselor, coach) right away.",
    teach:
      "Whether in a close friendship, online connection, or middle-school crush, a healthy relationship always leaves you free to keep your other friends, protect your privacy, and say no without fear. Unsafe or controlling relationships rarely start loudly—they show up as a repeated pattern that gradually shrinks your choices, like demanding your phone passwords, checking your location nonstop, making you feel guilty for hanging out with family or teammates, or threatening to spread secrets if you disagree. Learning to name that controlling pattern early—and bringing it straight to a trusted adult like a parent or school counselor—protects your voice and safety.",
    guided: {
      prompt:
        "Over three weeks, a new friend starts demanding Maya's social-media password to 'prove she has nothing to hide,' gets furious whenever Maya sits with her basketball teammates at lunch, and texts 'If you were really loyal, you'd quit basketball.' Using the Relationship Check chart, what is happening and what should Maya do?",
      choices: [
        "Hand over her password and quit basketball right away so her new friend stops getting upset",
        "Keep the messages completely secret because real friends never mention friend problems to adults",
        "Spot the controlling pattern (passwords, guilt, isolation), keep passwords private, and tell a trusted adult",
      ],
      correct: 2,
      hint: "Compare the behaviors—password demands, isolating from teammates, and guilt—directly against the Controlling Patterns list.",
    },
    practice: {
      prompt:
        "An older teen Omar met in an online hobby group sends generous compliments at first, then insists Omar keep their chats hidden from his parents and asks for private photos, texting 'Adults never understand us.' Which warning sign stands out and what is the right move?",
      choices: [
        "Secrecy and photo demands are serious red flags—stop replying, save screenshots, block, and tell an adult",
        "Keep chatting privately as long as Omar refuses the photo request once, without mentioning it to his parents",
        "Share one school photo instead of a home photo so the older teen stays friendly inside the hobby group",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each relationship behavior into Healthy Boundary or Controlling / Unsafe Warning Sign.",
      pairs: [
        ["Respecting that you want Friday night with family and planning for Saturday instead", "Healthy Boundary"],
        ["Demanding your phone passcode and reading all your private texts every afternoon", "Controlling / Unsafe Warning Sign"],
        ["Supporting your robotics club even though they prefer soccer", "Healthy Boundary"],
        ["Threatening to share embarrassing secrets unless you stop talking to your best friend", "Controlling / Unsafe Warning Sign"],
      ],
    },
    check: {
      prompt:
        "Why is looking for a REPEATED PATTERN of limiting your choices important when spotting an unsafe or controlling relationship?",
      choices: [
        "Because one polite disagreement about which movie to watch automatically means a relationship is dangerous",
        "Because anyone can have one grumpy day and apologize, whereas repeated pressure to isolate you, track you, or override your 'no' signals ongoing control",
        "Because controlling behavior stops permanently as soon as you give in to the first demand",
      ],
      correct: 1,
    },
    reteach:
      "Test any close friendship or relationship against three simple green lights: Can I still see my other friends and family? Can I keep my passwords and private boundaries? Can I say 'no' without threats, guilt trips, or anger? If those green lights keep turning red, you do not have to fix that person alone—bring the pattern to a trusted adult right away via speech, note, text, or AAC.",
    transfer: {
      setting: "Recognizing a friend's controlling situation",
      prompt:
        "Tessa notices her close friend Sam has stopped coming to art club, looks tense whenever his phone buzzes, and admits his new best friend checks his text list every day and gets angry if Sam replies to anyone else. How can Tessa support Sam safely?",
      choices: [
        "Tell Sam he should try harder not to make his new friend jealous during the school week",
        "Post an angry public warning naming the controlling classmate on her main class story",
        "Name the text-checking and isolation as controlling and offer to go with Sam to the counselor",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Over the past month, a classmate who sits near Caleb insists Caleb share his live phone location all weekend, gets angry if Caleb texts his cousin, and threatens 'I'll tell everyone you cheated on science if you sit anywhere else.' Which response accurately names the pattern and chooses a safe next step?",
      choices: [
        "Spot tracking, isolation, and blackmail threats; keep location OFF, save texts, and tell a trusted adult",
        "Turn on live location sharing for just one weekend to prove Caleb can be trusted and keep threats quiet",
        "Stop texting his cousin for a full month so the classmate calms down and never brings up the threat again",
      ],
      correct: 0,
      rubric: {
        what: "recognizing repeated controlling or unsafe relationship patterns (isolation, monitoring, guilt, secrecy, threats) and identifying an appropriate trusted adult to tell",
        notYet:
          "Normalizes password demands, isolation, secrecy, or threats as loyalty, or attempts to appease controlling demands silently.",
        partly:
          "Spots one clear red flag like threats or password demands, needing a cue to connect the ongoing pattern or name a specific trusted adult to involve.",
        yes: "Clearly identifies repeated patterns of control or boundary violations across offline and online scenarios and plans safe outreach to a trusted adult.",
      },
    },
  },

  "aivo.life.7.review-own-supports": {
    materials:
      "term accommodation tracker log (Support, Used When, Worked / Needs Change, Evidence), highlighter, and IEP/advisor prep note",
    stimulus:
      "Term 1 Accommodation Review Log — Seventh Grade\n1. Digital Copies of Board Notes (Science & History): Used 14 times -> WORKED WELL! Evidence: Finished study guides on time; zero missed lab steps.\n2. Separate Testing Room (Math Quizzes): Used 6 times -> WORKED WELL! Evidence: Fewer distractions; quiz scores rose from 72% to 88%.\n3. Paper Vocabulary Flashcards (ELA): Used 2 times -> NEEDS CHANGE! Evidence: Kept losing loose paper cards in locker; preferred audio-text glossary app instead.\n4. Extended Time +50% (Short Warm-Ups): Used 0 times -> REVIEW! Evidence: Already finished 5-minute warm-ups on time; only needed extra time on full essays and tests.",
    teach:
      "Accommodations are not frozen in stone from fourth grade—they are practical tools that should grow with you every single term. Tracking which supports you actually used and recording concrete evidence of what helped (and what got in the way) makes you the strongest expert on your own learning. Look at the Term 1 log above: digital board notes and quiet testing space produced clear results, whereas loose paper flashcards kept getting lost and might work better swapped for a digital audio glossary. Bringing real term evidence to your teacher or support team lets you keep what works, refine what feels clunky, and drop tools you have outgrown.",
    guided: {
      prompt:
        "Inspect the Term 1 Accommodation Review Log above. Based on real evidence from the term, which recommendation should the student bring to their next check-in?",
      choices: [
        "Keep notes and quiet tests, swap lost paper cards for an audio app, and focus extra time on essays/tests",
        "Cancel every single accommodation on the plan because paper flashcards got lost in the locker twice",
        "Keep paper flashcards unchanged for Term 2 even though they were barely used and kept going missing",
      ],
      correct: 0,
      hint: "Look at the 'Evidence' column for all four items—keep proven winners and update tools that showed real friction.",
    },
    practice: {
      prompt:
        "During Term 1, Sofia used speech-to-text dictation on three major essays and finished every draft smoothly with clear organization, while her peer note-taker buddy made her feel distracted because she could not read the buddy's messy handwriting. What evidence-based update makes sense?",
      choices: [
        "Drop speech-to-text since it worked well, and keep the unreadable peer notes for Term 2",
        "Keep speech-to-text for essays and ask to replace handwritten peer notes with the teacher's typed slide deck or digital outline",
        "Avoid mentioning the messy handwriting to anyone and stop studying from notes altogether",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each piece of Term 1 accommodation evidence to the smartest review decision for Term 2.",
      pairs: [
        ["Noise-reducing headphones helped finish 10 of 10 math sets calmly", "Keep this accommodation active"],
        ["Printed extra-large binder tabs were too bulky for the locker and left unused", "Swap for a digital tab app or slim folder"],
        ["Check-in pass helped only on multi-day projects, never on daily bell work", "Refine wording to apply specifically to multi-day projects"],
        ["Teacher never provided promised graphic organizers during Term 1 labs", "Flag missing setup early with teacher and case manager"],
      ],
    },
    check: {
      prompt:
        "Why does bringing specific term evidence—like usage counts and work examples—make support-plan reviews much stronger than simply saying 'I hate that tool'?",
      choices: [
        "Because adults only listen to students who memorize every legal code in their school file",
        "Because tracking evidence automatically increases grades without doing class assignments",
        "Because specific examples show WHY a tool worked or missed the mark, helping the team choose a sharper replacement",
      ],
      correct: 2,
    },
    reteach:
      "At the end of every month, run a five-minute 'Keep, Tweak, Swap' audit on your supports. Keep tools with solid evidence that they lowered stress or boosted independence; Tweak tools that only fit certain tasks (like tests vs. quick warm-ups); Swap clunky tools for versions that actually fit your middle-school routine. Share your table via speech, slide, printout, or AAC at your check-in.",
    transfer: {
      setting: "Mid-year transition to a new science lab unit",
      prompt:
        "Before starting a new chemistry-measurement unit, Malik checks his Fall support log and sees that a printed step checklist worked great on desk assignments, but got wet and smeared during sink labs, whereas a laminated checklist clipped to his tablet stand stayed clean and readable. How should he use that evidence?",
      choices: [
        "Show his teacher the Fall log evidence and request laminated or digital lab checklists for the new unit instead of plain paper",
        "Stop using checklists completely during lab units because plain paper once got wet",
        "Wait until after the wet paper ruins three lab reports before mentioning the laminated option",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Reviewing her semester tracker, Priya sees: (1) Accessible lab bench height used daily -> worked great; (2) Audio textbook used on 8 chapters -> improved reading stamina; (3) Assigned hallway locker on the top row -> hard to reach from her chair and caused 4 late arrivals. Which review summary demonstrates evidence-based self-advocacy?",
      choices: [
        "Ask to keep everything identical for Semester 2 because two of the three supports worked nicely",
        "Keep the lab bench and audio book using her log, and cite the 4 late arrivals to request a lower locker",
        "Drop the audio textbook completely so she only has to ask the school to look at one locker issue",
      ],
      correct: 1,
      rubric: {
        what: "tracking accommodation usage across a term, evaluating effectiveness from concrete evidence, and recommending keeps, tweaks, or swaps",
        notYet:
          "Judges supports vaguely without evidence, discards helpful tools, or keeps unworkable accommodations unchanged.",
        partly:
          "Identifies one accommodation that worked or struggled during the term, needing a prompt to cite concrete evidence or propose a targeted swap.",
        yes: "Uses tracked term evidence to distinguish effective supports from ineffective ones and communicates specific keep, tweak, or swap recommendations.",
      },
    },
  },

  "aivo.life.7.save-toward-date": {
    materials:
      "savings target-date worksheet, weekly progress bar tracker, calculator, and deposit calendar",
    stimulus:
      "Savings Goal Tracker — Art Drawing Tablet\n• Target Cost: $96.00 | Target Date: May 15 (8 Weeks Away)\n• Original Weekly Deposit Needed: $96.00 ÷ 8 weeks = $12.00 per week\n• Midpoint Check (End of Week 4): Planned Total = 4 × $12.00 = $48.00 | Actual Saved = $42.00 ($6.00 behind plan)\n• Catch-Up Calculation for Final 4 Weeks: Remaining Needed = $96.00 − $42.00 = $54.00 -> $54.00 ÷ 4 weeks = $13.50/week (Check: 4 × $13.50 = $54.00; $42.00 + $54.00 = $96.00!)",
    teach:
      "Saving toward a real date turns a vague wish ('I hope I have enough someday') into a clear weekly number you can track and adjust. Divide your target price by the exact number of weeks until your target date—for instance, $96.00 divided across 8 weeks means depositing $12.00 every week. Checking your tracker halfway through is where real money skill shines: if you sit at $42.00 instead of $48.00 after Week 4, you do not give up—you subtract what you already saved ($96.00 − $42.00 = $54.00 remaining) and divide by the 4 weeks left ($13.50/week) to close the gap right on time.",
    guided: {
      prompt:
        "Noah sets a savings target of $72.00 for new studio headphones in 6 weeks ($12.00 per week). After 2 weeks, he has saved $20.00 instead of $24.00. How much must he deposit each week over the remaining 4 weeks to hit $72.00 on schedule?",
      choices: [
        "$12.00 per week, which will reach $72.00 even with the $4.00 shortfall from Week 2",
        "$13.00 per week ($72.00 − $20.00 = $52.00 remaining; $52.00 ÷ 4 weeks = $13.00/week; check: $20 + $52 = $72)",
        "$18.00 per week ($72.00 ÷ 4 weeks = $18.00/week, ignoring the $20.00 already saved)",
      ],
      correct: 1,
      hint: "First subtract the $20.00 already saved from $72.00 to find the remaining gap, then divide that gap by the 4 remaining weeks.",
    },
    practice: {
      prompt:
        "Looking back at the Art Drawing Tablet tracker ($96.00 goal in 8 weeks), suppose instead the student had saved $56.00 by the end of Week 4. What does a midpoint progress check show now?",
      choices: [
        "The student is $8.00 behind schedule and must deposit $14.00 per week for the final 4 weeks",
        "The student has already hit the full $96.00 target and can buy the tablet immediately",
        "The student is $8.00 ahead of the $48.00 pace, leaving $40.00 over 4 weeks—only $10.00 per week needed to reach $96.00 on May 15",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each savings goal and timeline to the verified weekly deposit needed to reach the target on time.",
      pairs: [
        ["$96.00 tablet in 8 weeks (starting from $0)", "$12.00 per week (8 × $12 = $96)"],
        ["$54.00 remaining over 4 weeks after saving $42.00", "$13.50 per week (4 × $13.50 = $54)"],
        ["$84.00 helmet & pad set in 6 weeks (starting from $0)", "$14.00 per week (6 × $14 = $84)"],
        ["$48.00 remaining over 3 weeks after saving $36.00", "$16.00 per week (3 × $16 = $48)"],
      ],
    },
    check: {
      prompt:
        "Why is recalculating your weekly deposit halfway through a savings timeline much smarter than waiting until the final week to count your money?",
      choices: [
        "Spotting a gap early spreads catch-up across several weeks instead of hitting a sudden deadline crunch",
        "Banks double your youth savings balance automatically whenever you divide your goal by 4 on paper",
        "Recalculating at the midpoint lowers the store's sticker price by the exact dollar amount you missed",
      ],
      correct: 0,
    },
    reteach:
      "Every savings check uses the exact same three-button calculator recipe: Gap = Target − Saved So Far; New Weekly Deposit = Gap ÷ Weeks Left; Proof = (New Weekly × Weeks Left) + Saved So Far = Target! If the new weekly number feels larger than your allowance allows, you immediately know your two realistic levers: earn extra funds (like pet-sitting or yard work) OR move the target date out by one or two weeks.",
    transfer: {
      setting: "Saving for skateboard safety gear before spring",
      prompt:
        "Keisha wants an $84.00 skateboard helmet and pad set in 6 weeks ($14.00/week). At the end of Week 3, her tracker shows $36.00 saved (planned was $42.00). What weekly deposit closes the gap over the final 3 weeks?",
      choices: [
        "$14.00 per week because 3 × $14.00 plus $36.00 still reaches $84.00",
        "$16.00 per week ($84 − $36 = $48 left; $48 ÷ 3 = $16; $36 + $48 = $84)",
        "$12.00 per week because $36.00 divided across 3 remaining weeks is $12",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Devon is saving $100.00 for summer camp gear in 5 weeks ($20.00/week). After 3 weeks, he checks his progress log and has $52.00 saved. Which calculation accurately checks his status and finds the deposit needed for each of the final 2 weeks?",
      choices: [
        "He is $8.00 ahead of pace and needs $16.00 per week for the final 2 weeks ($52 + $32 = $84)",
        "He is $8.00 behind the $60.00 pace and should keep saving $20.00 per week ($52 + $40 = $92)",
        "He is $8.00 behind ($48 left); saving $24.00/week for 2 weeks closes the gap ($52 + $48 = $100)",
      ],
      correct: 2,
      rubric: {
        what: "calculating a weekly savings target toward a deadline, evaluating midpoint progress, and recomputing deposits to close a gap",
        notYet:
          "Divides target cost by weeks inaccurately, ignores funds already saved, or misses a shortfall when checking progress.",
        partly:
          "Computes the initial weekly deposit correctly, needing a cue to subtract saved funds and recalculate the catch-up deposit accurately.",
        yes: "Accurately calculates initial weekly deposits, diagnoses midpoint gaps against schedule, and verifies the adjusted weekly deposit to hit the target date.",
      },
    },
  },

  "aivo.life.7.use-cleaners-safely": {
    materials:
      "three household cleaner labels (glass spray, disinfectant tub cleaner, dish soap), reusable rubber gloves, vent/window checklist, and microfiber cloths",
    stimulus:
      "Bathroom & Kitchen Cleaning Label Guide\n• Dish Soap + Warm Water: Gentle daily grease cutter for counters, stove tops, and sinks | No harsh fumes | Safe on food-prep surfaces after rinsing.\n• Ammonia Glass Cleaner: Mirrors & glass only | 'WARNING: Never mix with bleach (toxic chloramine gas). Use with airflow.'\n• Bleach-Based Tub Disinfectant: Ceramic tubs & toilets | 'DANGER: Corrosive to skin/eyes. Wear gloves. Turn on exhaust fan or open window. Never mix with vinegar or ammonia. Rinse well.'\nPrep Rule: Match Cleaner -> Surface -> Protection (Gloves + Fresh Air) BEFORE spraying.",
    teach:
      "Cleaning a kitchen or bathroom safely starts before you pull a single spray trigger: match the product to the exact surface, check its label for gloves and fresh air, and NEVER mix two chemical cleaners together. Mild dish soap and warm water handle most kitchen counters cleanly without harsh fumes, while stronger bathroom disinfectants require rubber gloves, an open window or running exhaust fan, and strict separation from ammonia glass cleaners or vinegar. Even rinsing a tub thoroughly with plain water between two different products matters, because leftover puddles of bleach and ammonia can react right on the surface and release dangerous gas.",
    guided: {
      prompt:
        "Omar is preparing to scrub a soap-scummed ceramic bathtub using the Bleach-Based Tub Disinfectant from the Label Guide above. What setup steps must he complete BEFORE spraying the tub?",
      choices: [
        "Close the bathroom door and window tightly so the clean smell stays inside while he scrubs bare-handed",
        "Add a splash of Ammonia Glass Cleaner into the tub first so both products cut soap scum together",
        "Turn on the exhaust fan (or open the window), put on rubber gloves, keep ammonia/vinegar bottles completely away, and plan to rinse the tub thoroughly",
      ],
      correct: 2,
      hint: "Check every safety requirement under Bleach-Based Tub Disinfectant: ventilation, gloves, no mixing, and rinsing.",
    },
    practice: {
      prompt:
        "Maya wants to wipe down the kitchen food-prep counter after slicing vegetables and making sandwiches. Comparing the three bottles on the Label Guide, which product and setup fit a food-prep counter best?",
      choices: [
        "Warm water with gentle dish soap on a clean cloth, followed by a plain-water wipe—avoiding harsh corrosive bathroom sprays on food surfaces",
        "Bleach-Based Tub Disinfectant sprayed directly onto the cutting board with zero rinsing afterward",
        "Ammonia Glass Cleaner mixed with vinegar poured into a kitchen bowl for extra shine",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each cleaning job and surface to the fitting cleaner and safety preparation.",
      pairs: [
        ["Greasy kitchen counter where sandwiches get prepped", "Dish soap + warm water on a clean cloth, rinsed clear"],
        ["Streaked bathroom mirror", "Ammonia glass cleaner sprayed on cloth with airflow (kept far from bleach)"],
        ["Ceramic bathtub needing heavy disinfection", "Bleach tub cleaner with rubber gloves, exhaust fan/open window, and full rinse"],
        ["Switching from a bleach scrub to a glass spray in the same bathroom", "Rinse the surface completely and never spray different chemicals onto the same wet spot"],
      ],
    },
    check: {
      prompt:
        "Why do bathroom cleaning labels insist on turning on the exhaust fan or opening a window even when you are already wearing rubber gloves?",
      choices: [
        "Because rubber cleaning gloves stop protecting skin unless cool outdoor air blows on them",
        "Because gloves shield skin from splashes while fresh air clears fumes before they irritate lungs",
        "Because bathroom exhaust fans dry wet ceramic tiles in ten seconds without needing a cloth",
      ],
      correct: 1,
    },
    reteach:
      "Lock in a three-step pre-clean routine: Surface, Suit Up, Single Product. First, pick the mildest cleaner made for that surface (dish soap for food zones, glass spray for mirrors, tub cleaner for ceramic). Second, suit up with gloves and airflow (fan ON or window open) whenever a label warns about skin or fumes. Third, stick to ONE product at a time—never mix bottles, and rinse surfaces thoroughly with clean water.",
    transfer: {
      setting: "Helping clean a shared community-center kitchen",
      prompt:
        "While volunteering to tidy a small windowless utility sink room at the community center, Eli reads a bottle of strong tile cleaner: 'DANGER — Use only in well-ventilated areas. Wear eye and hand protection.' No gloves are in the caddy and the room has no fan or window. What is Eli's safest move?",
      choices: [
        "Hold his breath and scrub bare-handed for two minutes so the sink gets finished quickly",
        "Pour ammonia glass spray into the bucket instead so he avoids opening the tile bottle",
        "Keep the strong cleaner capped and ask the adult coordinator for mild dish soap or proper gear",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Tessa needs to clean both the bathroom mirror and the ceramic tub on Saturday morning. Which complete preparation plan applies every product-label safety rule accurately?",
      choices: [
        "Start the fan, wear gloves for bleach tub cleaner, rinse fully, use glass spray separately on the mirror, and wash hands",
        "Spray the mirror with ammonia glass cleaner and the tub with bleach cleaner at the same time in a closed bathroom so both soak together",
        "Use strong bleach tub cleaner bare-handed on both the mirror and ceramic tub while keeping the bathroom door closed tight",
      ],
      correct: 0,
      rubric: {
        what: "selecting an appropriate household cleaner for a target surface and preparing gloves, ventilation, and no-mix precautions per label directions",
        notYet:
          "Mixes incompatible cleaners, uses corrosive bathroom products on food surfaces, or skips gloves and ventilation specified on the label.",
        partly:
          "Picks an appropriate cleaner for the surface, needing a reminder to open airflow, wear gloves, or separate incompatible products.",
        yes: "Matches product to surface accurately, prepares required gloves and fresh air before starting, avoids chemical mixing, and rinses/cleans up safely.",
      },
    },
  },

  "aivo.life.7.verify-surprising-content": {
    materials:
      "viral-post verification checklist (Lateral Reading & Reverse Image Search), trusted-source list, and pause-before-sharing card",
    stimulus:
      "Viral Feed Post — Wait Before Sharing!\n• Post by @BreakingCityAlerts99: Dramatic photo of a flooded subway stairwell with caption: 'BREAKING!! Oakridge Station UNDERWATER right now—schools closed all week! SHARE NOW!!'\n• Verification Steps (Leave the Feed!):\n  1. Check Official Source: Oakridge Transit Authority & District website -> Both report normal dry service and regular school hours.\n  2. Reverse Image Search: Same stairwell photo traces back to a 2019 storm in a completely different city!\n  3. Check Account Clues: Created 3 days ago, zero real local reporter links, ALL-CAPS urgency ('SHARE NOW!!').",
    teach:
      "Surprising posts that trigger instant shock, outrage, or panic ('Schools closed all week!! Share now!!') are engineered to make you tap Repost before your brain checks the facts. Real verification happens OUTSIDE the social feed—a habit called lateral reading. Open a fresh browser tab to check an official primary source (like the actual school district or transit agency site), run a reverse image search on dramatic photos to see whether the picture was recycled from an older event elsewhere, and inspect who actually runs the account. Pausing for sixty seconds before sharing stops false rumors cold and protects your own credibility.",
    guided: {
      prompt:
        "Look at the Viral Feed Post from @BreakingCityAlerts99 claiming Oakridge Station is underwater and schools are closed all week. Which verification trail best tests this claim BEFORE sharing?",
      choices: [
        "Read the comment section under @BreakingCityAlerts99's post to see if other followers believe it",
        "Share it to your class group chat with 'OMG is this real?!' so friends can start warning everyone",
        "Check official Oakridge Transit and district websites and reverse-search the stairwell photo",
      ],
      correct: 2,
      hint: "Reliable verification happens OUTSIDE the original post—use official sites and reverse image search.",
    },
    practice: {
      prompt:
        "A viral video claims eating a spoonful of raw baking soda cures seasonal allergies overnight, and shows thousands of likes and fire emojis. How should Priya verify this surprising health claim outside the feed?",
      choices: [
        "Check trusted medical sources like CDC or Mayo Clinic—or ask a nurse—never treating likes as proof",
        "Trust the post because anything with more than 10,000 likes has already been fact-checked by doctors",
        "Repost the clip with a warning caption while trying half a spoonful herself to test if it works",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each verification move outside the social feed to the specific trick or falsehood it catches.",
      pairs: [
        ["Reverse image search on a dramatic disaster photo", "Catches old photos recycled from another year or different city"],
        ["Checking the official school district or city transit website", "Confirms whether closures or emergencies are actually real"],
        ["Searching the poster's account name in a separate tab", "Reveals fake look-alike accounts or satire pages with zero real reporting"],
        ["Comparing against two independent established news outlets", "Shows whether real journalists verified the event or if it is a hoax"],
      ],
    },
    check: {
      prompt:
        "Why is checking the comment section underneath a viral post NOT a reliable way to verify whether the post is true?",
      choices: [
        "Because comment sections are deleted five minutes after every viral post goes live",
        "Because comments often come from bots, fooled viewers, or joke accounts inside the same rumor bubble instead of verified primary sources",
        "Because official transit websites only post emergency alerts inside social-media comments",
      ],
      correct: 1,
    },
    reteach:
      "Remember the three-step pause whenever a post makes your jaw drop: Freeze the Share Button, Open a New Tab, Follow the Trail. Ask: Who is the official source for this topic? Does a reverse image search show this photo is old or edited? Do two independent, trusted sources confirm it? If the trail comes up empty—or exposes a recycled photo—do not share it, even 'just in case.'",
    transfer: {
      setting: "Shocking wildlife photo in a neighborhood group",
      prompt:
        "Someone shares a photo in a local park forum showing a giant shark supposedly swimming down a flooded neighborhood bike path after last night's rain. Before forwarding it to his science class, how can Caleb follow the trail outside the forum?",
      choices: [
        "Count how many neighborhood accounts already forwarded the shark picture to friends",
        "Zoom in on the shark's fins and guess whether it looks scary enough to be authentic",
        "Reverse-search the shark photo and check official parks and weather alerts for hoaxes",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Sam sees a dramatic screenshot claiming the city library is permanently closing all teen rooms tomorrow unless 50,000 people repost the image tonight. Which action demonstrates checking a surprising claim outside the feed accurately?",
      choices: [
        "Repost immediately so the teen rooms stay open, then check the library's hours next Tuesday",
        "Pause sharing, verify directly on the official library site or local news, and share only confirmed facts",
        "Forward the screenshot to ten classmates asking them to vote yes or no on whether it looks real",
      ],
      correct: 1,
      rubric: {
        what: "pausing before sharing surprising posts and verifying images or claims outside the feed via official sources, independent reporting, or reverse image search",
        notYet:
          "Shares dramatic claims immediately based on likes, urgency, or in-thread comments without checking external trusted sources.",
        partly:
          "Pauses before sharing a suspicious post, needing a prompt to check an official primary source or run a reverse image search.",
        yes: "Consistently pauses on surprising claims, leaves the feed to check official/trusted sources or reverse-search images, and refrains from spreading unverified hoaxes.",
      },
    },
  },

  "aivo.life.7.workplace-communication": {
    materials:
      "workplace communication phrase strip (Greet, Ask for Help, Request a Break), supervisor check-in cue card, and speech/AAC/text templates",
    stimulus:
      "Workplace Communication Card — School Café & Media Intern Shift\n• GREET AT ARRIVAL: 'Good afternoon, Ms. Kim—I'm here for my 3:15 stocking shift and ready to check today's list.'\n• ASK FOR HELP (Specific & Early): 'Excuse me, Ms. Kim—I'm stuck on how to clear a paper jam on Printer 2. Could you show me once?'\n• REQUEST A BREAK (Calm & Planned): 'Ms. Kim, I finished shelving Cart A and need my scheduled 5-minute sensory/water break. I'll be back at 3:40 to start Cart B.'\n• ACCESSIBLE MODES: Spoken voice | AAC speech button | Printed flip-card | Work text/tablet note — all equally professional!",
    teach:
      "Clear workplace communication is one of the fastest ways to earn trust on any school job, volunteer shift, or future part-time role—whether you speak aloud, use an AAC device, hand over a printed workplace card, or send a quick supervisor message. Three short scripts cover almost every moment on shift: a crisp greeting when you arrive so your supervisor knows you are checked in, a specific help request naming the exact snag instead of guessing or freezing, and a planned break request that tells your supervisor where your current task stands and exactly when you will return. Communicating clearly before walking away keeps the whole team running smoothly.",
    guided: {
      prompt:
        "Midway through his media-center shift, Jordan's barcode scanner freezes on Book #12 and stops beeping. He has already checked the power switch once and still cannot clear the error. Using the Workplace Communication Card, which message fits this workplace need best?",
      choices: [
        "Tap his AAC message or say calmly: 'Excuse me, Ms. Kim—the scanner froze on Book 12 even after checking the switch. Could you show me how to reset it?'",
        "Set the frozen scanner on a random shelf and walk out to the hallway without telling anyone why work stopped",
        "Keep pulling the scanner trigger for twenty minutes silently hoping it fixes itself before the bell",
      ],
      correct: 0,
      hint: "Look at the 'ASK FOR HELP' example—name the exact snag clearly and ask for quick guidance instead of stalling or disappearing.",
    },
    practice: {
      prompt:
        "During a loud cafeteria-prep volunteer shift, Nadia notices sensory overload building after finishing Tray Rack 1 and needs her approved 5-minute quiet break. Which break request communicates professionally?",
      choices: [
        "Walk quietly out the side exit without checking in so she does not bother the kitchen manager",
        "Tell a fellow student volunteer 'I'm done with this noisy room' and sit on the floor behind the pantry door",
        "Show her printed workplace card or say: 'Mr. Davis, Rack 1 is complete. I'm taking my 5-minute break by the quiet bench and will be back at 4:05 for Rack 2.'",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each workplace communication message to the shift need it addresses clearly.",
      pairs: [
        ["'Hi Coach Lee, I'm checked in for my 3:30 equipment shift—what's first?'", "Greeting and checking in at shift start"],
        ["'I'm unsure which bin holds size-medium jerseys—could you point me to it?'", "Asking for specific task help"],
        ["'Box 1 is sorted; may I take a 5-minute water break and return at 4:10?'", "Requesting a planned break with return time"],
        ["'All 20 jerseys are folded and the shelf is wiped—anything else before 4:30?'", "Closing check-in before shift ends"],
      ],
    },
    check: {
      prompt:
        "Why is naming BOTH your current task status and your exact return time helpful when asking a supervisor for a break?",
      choices: [
        "It lets the supervisor know nothing unsafe was left unattended and shows dependability about returning right on schedule",
        "Supervisors only approve breaks when a worker completes an entire week of tasks first",
        "Giving a return time means you never need to check back in when your shift ends",
      ],
      correct: 0,
    },
    reteach:
      "Pre-load three crisp phrases onto your workplace flip-card, pocket notes, or AAC favorite bar before Day 1 of any job: Arrive ('I'm here and ready'), Help ('I'm stuck on ___; could you show me?'), and Break ('___ is paused safely; I'll take 5 minutes and be back at ___'). Every mode—voice, AAC, card, or text—counts as clear, professional communication when the details are concise and respectful.",
    transfer: {
      setting: "Neighborhood animal shelter weekend shift",
      prompt:
        "At a Saturday animal-shelter shift, Mateo arrives at 10:00 AM using his speech-generating tablet. Later, he finishes folding two baskets of towels and sees a latch on the supply closet is stuck tight. Which pair of AAC messages handles both arriving and getting help smoothly?",
      choices: [
        "Wait silently in the lobby until someone notices him at 10:15 AM, then yank the stuck latch harder until it breaks",
        "Greet at 10:00 AM via tablet ('I'm Mateo checking in') and later ask specifically for help with the jammed closet latch",
        "Skip greeting at arrival completely and text a classmate from home asking how closet latches usually open",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "During a school bookstore shift, Priya arrives on time, runs into a price-tag discrepancy on a graphing notebook, and later needs a brief 5-minute stretch break after restocking the lower shelf. Which complete communication plan handles all three workplace needs effectively?",
      choices: [
        "Start unpacking without greeting anyone, guess a random price for the notebook, and leave the floor silently for ten minutes",
        "Greet the supervisor politely at arrival, then stay silent about both the price discrepancy and her need for a stretch break",
        "Greet at arrival via speech/AAC/card, verify the notebook price before tagging, and state shelf status with a 5-minute break return time",
      ],
      correct: 2,
      rubric: {
        what: "using concise, respectful workplace messages via speech, AAC, card, or text to greet at arrival, request specific task help, and communicate planned breaks",
        notYet:
          "Starts or leaves tasks without checking in with a supervisor, guesses through blockers silently, or walks away for breaks unannounced.",
        partly:
          "Uses an appropriate greeting or help request when prompted, needing a cue to state specific details or include task status and return time for a break.",
        yes: "Independently uses clear, polite workplace messages across accessible modes to greet, ask specific help early, and arrange breaks with status and return time.",
      },
    },
  },
};

