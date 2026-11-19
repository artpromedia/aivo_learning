/**
 * Wave 3 Grade 8 Life Skills lessons (`life-g8`, Compass).
 *
 * Covers all 20 Grade 8 life-skills standards across safety, digital life,
 * daily living, self-advocacy, vocational skills, money and consumer math,
 * and community access. Every lesson delivers a full 7-phase instructional
 * loop in a teen-respectful high-school-transition voice, anchored by a
 * concrete shared reference artifact (`stimulus`), honoring speech, AAC,
 * typing, printed cards, switch scan, and mobility adaptations, with verified
 * money and schedule calculations, length-balanced choices, and observable
 * criterion rubrics.
 */

export const lessons = {
  // ===========================================================================
  // GRADE 8 LIFE SKILLS (20 skills)
  // ===========================================================================

  "aivo.life.8.choose-emergency-call": {
    materials:
      "local safety contact guide, four-channel decision chart (911, poison control, nurse line, trusted adult), and phone or AAC quick-dial card",
    stimulus:
      "Local Safety & Support Contact Guide\n• 911 (Voice or Text-to-911): Immediate threat to life, trouble breathing, heavy bleeding, active fire, unconscious person, or dangerous intruder.\n• Poison Control (1-800-222-1222): Swallowed, inhaled, or spilled cleaner, medicine, or unknown chemical when the person is awake and breathing normally (use 911 if unconscious or gasping).\n• Clinic Nurse Advice Line: Non-urgent health question, low-grade fever, minor rash, or deciding whether a mild sprain needs a clinic visit.\n• Trusted Adult (Parent, Guardian, Neighbor, School Staff): Locked out, brief power outage, missed bus, or routine household snag.",
    teach:
      "Choosing the right help line keeps urgent responders clear for life-threatening emergencies while connecting you to the specialist who can actually solve your situation. Read the symptoms and immediate risk first rather than reacting out of panic: active fires, severe injuries, breathing trouble, or anyone who will not wake up always go straight to 911 by voice or text-to-911. If someone swallows or splashes a household chemical while staying awake and breathing evenly, Poison Control gives exact step-by-step instructions from toxicology nurses. Non-urgent health questions belong with a clinic nurse advice line, while everyday snags like a tripped breaker or forgotten house key go to a trusted adult.",
    guided: {
      prompt:
        "While watching his five-year-old cousin, Mateo sees her take a sip from an open bottle of glass cleaner. She is coughing lightly, awake, talking clearly, and breathing evenly. Using the Local Safety & Support Contact Guide, which contact fits this situation?",
      choices: [
        "Call Poison Control right away with the cleaner bottle in hand while monitoring her breathing",
        "Wait until his aunt gets home in three hours to mention that his cousin tasted window cleaner",
        "Call the clinic nurse advice line tomorrow morning to ask whether glass cleaner causes mild rashes",
      ],
      correct: 0,
      hint: "Check the guide for swallowed chemicals when the person stays awake and breathes normally.",
    },
    practice: {
      prompt:
        "During an evening study session, Amina smells smoke from the apartment hallway, spots flames licking beneath a neighbor's doorway, and hears the corridor alarm blaring. Which help channel matches this event?",
      choices: [
        "Message her older brother to ask if the building manager usually tests smoke detectors at night",
        "Get safely out of the building and contact 911 by voice or text-to-911 with the street address",
        "Phone Poison Control to ask whether hallway smoke from another unit counts as a chemical spill",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each real-world safety or household event to the appropriate contact channel from the local guide.",
      pairs: [
        ["Grandfather collapses in the hallway and does not respond to his name", "911 (voice or text-to-911)"],
        ["Younger brother swallows an adult vitamin pill while staying alert and calm", "Poison Control"],
        ["Low-grade fever of 100.3°F with a mild sore throat asking about home care", "Clinic nurse advice line"],
        ["House keys left inside the locker room after band rehearsal ends", "Trusted adult"],
      ],
    },
    check: {
      prompt:
        "Why does the Poison Control entry in the contact guide tell you to switch straight to 911 if a person who swallowed medicine becomes limp or struggles to breathe?",
      choices: [
        "Because Poison Control lines only answer calls about cleaning sprays and never about prescriptions",
        "Because 911 dispatchers require every minor stomachache to receive an ambulance ride first",
        "Because breathing failure or unconsciousness requires immediate paramedics on scene, not phone advice alone",
      ],
      correct: 2,
    },
    reteach:
      "Sort any safety event using two steady questions before dialing or messaging. First ask: Is someone's life, breathing, safety from fire, or consciousness in danger right now? If yes, contact 911 immediately by voice, AAC relay, or text-to-911. If no, match the exact type of help needed—chemical or medicine exposure goes to Poison Control, non-urgent illness advice goes to the clinic nurse line, and logistics or household snags go to your trusted adult.",
    transfer: {
      setting: "Community recreation center",
      prompt:
        "At a Saturday youth ceramics class, Darius scrapes his palm slightly on dry clay, washes it with soap, and notices a mild itchy rash forming an hour later with zero swelling or breathing difficulty. His guardian asks which line fits to check whether over-the-counter cream is safe. What should they pick?",
      choices: [
        "Contact the clinic nurse advice line to describe the mild localized rash and get care guidance",
        "Dial 911 immediately and request an emergency fire crew to inspect the studio clay bins",
        "Ignore the rash completely and never tell the studio instructor or any family member about it",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Nina uses an AAC device and finds her younger brother sitting beside an empty bottle of liquid laundry pods; he is pale, slumping sideways, and gasping unevenly. Comparing Poison Control against 911 on her contact card, what is the vital first move?",
      choices: [
        "Text her parent to ask which brand of laundry pods they bought last Tuesday afternoon",
        "Use text-to-911 or call 911 with a pre-set emergency message because his breathing is compromised",
        "Call the clinic nurse advice line to schedule a routine checkup for later in the school week",
      ],
      correct: 1,
      rubric: {
        what: "matching emergency, poisoning, non-urgent health, and everyday safety events to the right local help line",
        notYet:
          "Picks a non-urgent contact for a breathing or fire emergency, or dials 911 for routine lockouts without checking severity cues.",
        partly:
          "Matches clear 911 or trusted-adult events accurately, needing a prompt to separate awake poisoning from life-threatening poisoning.",
        yes: "Evaluates immediate danger and symptom cues accurately to select 911, Poison Control, the clinic nurse line, or a trusted adult.",
      },
    },
  },

  "aivo.life.8.enable-two-factor": {
    materials:
      "student portal security-setup card, mock authenticator app screen, printed recovery-code storage guide, and offline vault folder",
    stimulus:
      "Student Portal Security Setup Card — Two-Factor Authentication (2FA)\n1. Confirm strong unique password and open Account Security -> Two-Factor Authentication.\n2. Pair an Authenticator App (or hardware key) by scanning the QR code and entering the 6-digit verification code.\n3. Copy or print the 8 single-use Recovery Backup Codes (e.g., K7M2-9P4Q) and store them OFFLINE in a locked desk folder or guardian-shared password vault.\n4. Sign out and complete one full sign-in test using the new second factor before closing Security Settings.",
    teach:
      "A strong password protects your school email or cloud drive like a front-door lock, while two-factor authentication adds a deadbolt that needs a second proof—such as a rotating six-digit code from an authenticator app or a physical security key. Turning on that extra check stops someone from breaking in even if your password leaks in a data breach. Just as important is planning your way back in before trouble strikes: saving your single-use recovery backup codes in a safe offline spot ensures that a lost, broken, or wiped phone will never lock you out of high-school applications or coursework permanently.",
    guided: {
      prompt:
        "Camila turns on authenticator-app two-factor authentication for her high-school transition portal and sees eight single-use recovery codes appear on screen. Following the Security Setup Card, what should she do with those codes?",
      choices: [
        "Post a screenshot of the eight recovery codes in her private gaming server so she can view them anywhere",
        "Print or record the codes and store them offline in a locked home folder or guardian-shared vault",
        "Close the tab without saving any recovery codes since her password alone will always reopen the account",
      ],
      correct: 1,
      hint: "Look at Step 3 on the Security Setup Card—recovery codes must stay both accessible if your phone breaks and hidden from strangers.",
    },
    practice: {
      prompt:
        "After linking his authenticator app on a practice student account, Eli saves his backup codes only inside a draft email stored inside that very same account. Why does that storage habit create an account-recovery problem?",
      choices: [
        "Draft emails automatically erase every eight-character alphanumeric code at midnight each Sunday",
        "Authenticator apps refuse to generate rotating six-digit sign-in codes when draft emails exist",
        "If he loses his phone, he cannot sign into the account to read the backup codes trapped inside it",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each two-factor authentication practice to whether it strengthens secure account recovery or leaves the account at risk.",
      pairs: [
        ["Storing printed backup codes in a locked desk folder at home", "Strengthens secure recovery"],
        ["Taping backup codes to the bezel of a shared library laptop", "Creates a security or lockout risk"],
        ["Signing out and testing the second factor before leaving settings", "Strengthens secure recovery"],
        ["Skipping backup codes completely because you never expect to replace your phone", "Creates a security or lockout risk"],
      ],
    },
    check: {
      prompt:
        "Why does Step 4 of the Security Setup Card advise signing out and testing a fresh login right after enabling two-factor authentication?",
      choices: [
        "To verify that your second-factor app generates accepted codes while you still know your recovery path",
        "Because school portals delete your entire assignment history unless you log out twice immediately",
        "To permanently turn off the password requirement so only six-digit codes are needed going forward",
      ],
      correct: 0,
    },
    reteach:
      "Think of two-factor setup as building both a stronger lock and a spare key. First, pair your second factor (like an authenticator app) and confirm one test code works. Second, store your spare key—the single-use backup codes—somewhere outside the locked account itself, such as a locked family binder or shared password vault, and cross off each code only if you ever use it to recover access.",
    transfer: {
      setting: "Replacing a damaged tablet",
      prompt:
        "Six months after enabling two-factor authentication on her community-library coding account, Sofia drops her tablet and cannot open her authenticator app. She kept her printed recovery codes in her family file box at home. What is her cleanest next move?",
      choices: [
        "Abandon the coding account and create a second account using an identical weak password with no 2FA",
        "Sign in with one unused backup code, update 2FA onto her replacement device, and generate fresh codes",
        "Email her account password to a classmate so they can log in from their own phone and reset settings",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Trevor turns on two-factor authentication on his mock scholarship account, pairs his authenticator app, and tests signing in successfully. Before leaving the Security page, what final step protects him against getting locked out later?",
      choices: [
        "Leave the account signed in on every public lab computer so he never needs a verification code again",
        "Share his six-digit authenticator codes weekly with a friend in case his phone battery ever dies",
        "Save the single-use recovery codes in a secure offline location outside the account and confirm how to use them",
      ],
      correct: 2,
      rubric: {
        what: "enabling a second sign-in factor, storing offline recovery codes securely, and verifying account recovery",
        notYet:
          "Skips saving recovery codes, stores codes publicly or inside the locked account itself, or leaves 2FA untested.",
        partly:
          "Pairs a second sign-in check accurately, needing a reminder to test sign-in or store backup codes safely offline.",
        yes: "Enables two-factor authentication, confirms login with the second check, and protects offline backup codes for reliable recovery.",
      },
    },
  },

  "aivo.life.8.evaluate-online-contacts": {
    materials:
      "online-only contact boundary card, sample chat-message review strips, and trusted-adult check-in script",
    stimulus:
      "Online-Only Contact Boundary Protocol\n• Who Counts: Anyone you know strictly through games, chat apps, forums, or social feeds—even after months of friendly conversations.\n• Boundary 1 (No Personal Info): Never share your legal full name, school name, neighborhood, phone number, or daily schedule.\n• Boundary 2 (No Photos or Live Video): Never send selfies, bedroom shots, or images showing school shirts, street signs, or family details.\n• Boundary 3 (No Solo Meetups): Never meet an online-only contact in person without a trusted adult verifying and attending.\n• Red-Flag Triggers: Flattery, gift-card offers, guilt trips, or 'don't tell your parents' -> stop replying, save screenshots, block, and show a trusted adult.",
    teach:
      "Friendly online teammates or hobby-forum peers can start to feel like close friends after weeks of chatting, yet anyone you have only met through a screen remains an online-only contact whose real identity and intentions you cannot independently verify. Holding three clear rules—no personal information, no personal photos, and zero meetups without a trusted adult—protects you before manipulation builds up. Watch especially for pressure tactics like digital gift offers, rushed closeness, or requests to keep chats secret from parents; the moment a contact crosses a boundary or asks for secrecy, disengage, keep a record, and bring a trusted adult into the loop.",
    guided: {
      prompt:
        "After three months of playing co-op matches together, an online-only teammate named @PixelCoach offers Leo a $25 game card if Leo texts his school name and a quick face selfie 'just to prove you're a real teammate.' Using the Boundary Protocol, what is Leo's safest move?",
      choices: [
        "Send a cropped selfie without his school shirt since a $25 reward from a longtime teammate sounds harmless",
        "Give only his school mascot and city neighborhood so he can still claim the digital gift card safely",
        "Decline without sending info or photos, screenshot the message, block the account, and tell a trusted adult",
      ],
      correct: 2,
      hint: "Review Boundaries 1 and 2 plus the Red-Flag Triggers—gift offers paired with photo or school requests require stopping and looping in an adult.",
    },
    practice: {
      prompt:
        "In an online drawing community, a user whom Maya has messaged for two months says they will be visiting her town Saturday and asks to meet alone at the mall food court, adding, 'Don't tell your parents—they'll overreact.' What should Maya do?",
      choices: [
        "Refuse the meetup, save the chat messages, block the user, and immediately show a trusted adult",
        "Agree to meet for fifteen minutes in the public food court while keeping her backpack zipped tightly",
        "Ask the user to send a photo of their student ID first so she can verify their age by herself",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each request from an online-only contact to whether it respects safe digital boundaries or requires refusing and telling a trusted adult.",
      pairs: [
        ["Asking which in-game strategy works best for the next weekend tournament", "Safe topic within boundaries"],
        ["Asking for your home street and afternoon bus stop to mail free merch", "Refuse, block, and tell a trusted adult"],
        ["Pushing to move from a moderated forum to private video chat in secret", "Refuse, block, and tell a trusted adult"],
        ["Sharing a public tutorial link on how to shade digital comic panels", "Safe topic within boundaries"],
      ],
    },
    check: {
      prompt:
        "Why is the phrase 'keep this between us—your family wouldn't understand' one of the clearest warning signs from an online-only contact?",
      choices: [
        "Because online platforms automatically suspend accounts that mention family members in public chat",
        "Because pushing for secrecy tries to cut you off from trusted adults who can spot grooming or scams",
        "Because most online teammates prefer calling parents directly before playing multiplayer matches",
      ],
      correct: 1,
    },
    reteach:
      "Length of chatting never changes an online-only contact into a verified in-person friend. Whenever someone online asks for a detail about your real-world identity, a picture of yourself, a private shift off-platform, or a meetup, check the Boundary Protocol immediately. Safe contacts respect a simple 'I keep personal details private'—anyone who argues, bribes, or demands secrecy gets muted, screenshotted, blocked, and reported to a trusted adult.",
    transfer: {
      setting: "Youth esports tournament chat",
      prompt:
        "Before a regional student gaming qualifier, an unknown organizer account DMs Tariq asking for his home address, phone number, and a photo holding his school ID 'to unlock VIP bracket seating.' Official league sign-ups only happen through his school advisor. What fits the protocol?",
      choices: [
        "Send his school ID photo with his student number covered by tape so he does not miss the VIP seat",
        "Share his personal phone number only so the stranger can text him more proof of the tournament",
        "Do not send any personal details or photos, screenshot the DM, and verify the league message with his advisor",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "An online-only contact from a music-production forum compliments Chloe's beats daily, then asks her to send a live video showing her bedroom setup and share which middle school she attends so they can 'collab after class.' Which response applies the full safety rule?",
      choices: [
        "Refuse both the video and school info, capture the messages, block the user, and review the chat with a trusted adult",
        "Film only her keyboard desk corner and give her neighborhood zip code instead of the exact school name",
        "Politely say she is busy this week and promise to meet near the school library once final exams end",
      ],
      correct: 0,
      rubric: {
        what: "evaluating requests from online-only contacts against personal-info, photo, and meetup boundaries and involving a trusted adult",
        notYet:
          "Treats friendly longtime online contacts as safe exceptions to share photos, location clues, or solo meetup plans.",
        partly:
          "Refuses an obvious meetup or address request, needing a cue to block secrecy pressure or bring saved messages to a trusted adult.",
        yes: "Consistently withholds personal data and photos, refuses solo meetups, spots secrecy or bribe red flags, and loops in a trusted adult.",
      },
    },
  },

  "aivo.life.8.full-kitchen-cleanup": {
    materials:
      "post-meal kitchen reset checklist, dish-wash sequence card, food-storage timer reminder, and wipe-down inspection chart",
    stimulus:
      "Post-Meal Full Kitchen Reset Standard\n• Zone A (Heat & Appliances): All burners and oven knobs turned OFF; cooled cookware removed; microwave and stove top checked for splatters.\n• Zone B (Dishes & Sink): Every pot, knife, cutting board, and utensil washed in hot soapy water, rinsed, dried, and put away (or dishwasher loaded and started); sink drain strainer emptied and basin rinsed.\n• Zone C (Food & Surfaces): Perishable leftovers sealed and refrigerated within 2 hours; counters, stove top, and eating table wiped clean; cloth hung to dry.\n• Zone D (Floor & Trash): Spills and crumbs swept or wiped; full trash tied and replaced; final 360-degree walk-through before leaving.",
    teach:
      "Cooking a meal is only half the routine—leaving a kitchen clean, sanitary, and ready for the next person prevents pests, foodborne illness, and friction with family or future roommates. Work through the kitchen in four dependable zones rather than quitting the second the last plate hits the drying rack. Confirm every burner and oven dial is off, finish drying and putting away every washed item, clear trapped food scraps from the sink strainer, seal leftovers into the refrigerator within two hours, and wipe counters and stove tops so sticky residue never hardens overnight.",
    guided: {
      prompt:
        "After cooking veggie stir-fry, Jordan checks his work against the Post-Meal Full Kitchen Reset Standard. He turned off the burner, sealed and chilled the leftover rice, and washed, dried, and put away every dish. During his final scan, he notices soy-sauce drops on the stove grate and carrot peels sitting inside the sink strainer. What completes the reset?",
      choices: [
        "Empty the sink strainer, rinse the basin, and wipe the cooled stove top with a clean soapy cloth",
        "Leave the carrot peels until tomorrow's breakfast because all plates and pans are already put away",
        "Run hot water over the sink strainer for five seconds to push the solid peels down the drainpipe",
      ],
      correct: 0,
      hint: "Look closely at Zones A, B, and C on the Reset Standard—both the stove splatters and sink strainer still need attention.",
    },
    practice: {
      prompt:
        "Kendra finishes making baked pasta for dinner. She loads and runs the dishwasher, wipes the dining table, sweeps crumbs from the floor, and turns off the oven. Before leaving the kitchen, she checks Zone C and sees the open dish of cooled pasta with cheese sauce still sitting on the counter 90 minutes later. What should she fix right away?",
      choices: [
        "Cover the dish loosely with a paper napkin and leave it on the counter so it stays warm for lunch",
        "Reheat the oven to 350 degrees to keep the leftover pasta hot throughout the entire night",
        "Transfer the pasta into a sealed container and place it in the refrigerator before two hours pass",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each item spotted during a post-cooking kitchen inspection to the cleanup zone that needs attention.",
      pairs: [
        ["Cooled skillet still sitting on a burner with grease splatters nearby", "Zone A: Heat and appliances"],
        ["Damp wooden cutting board left beside a sink full of food scraps", "Zone B: Dishes and sink"],
        ["Open carton of milk and sticky counter crumbs left next to the toaster", "Zone C: Food and surfaces"],
        ["Spilled flour patch near the prep stool and an overflowing trash liner", "Zone D: Floor and trash"],
      ],
    },
    check: {
      prompt:
        "Why does a full kitchen cleanup include drying and putting away dishes plus emptying the sink strainer instead of leaving soapy items piled in the basin?",
      choices: [
        "Because drying dishes immediately prevents ceramic bowls from cracking under cool indoor air",
        "Because standing food scraps and cluttered sinks breed bacteria, odors, and block the next person's prep",
        "Because dish soap loses its cleaning power unless every pan stays stacked inside the oven overnight",
      ],
      correct: 1,
    },
    reteach:
      "When a cooked kitchen feels messy, break the reset into four visual checkpoints you can scan from seated or standing height: Heat Off, Dishes Away & Sink Clear, Leftovers Chilled & Counters Wiped, and Floor/Trash Reset. Touch or point to each checkpoint on your kitchen card before switching off the light—one calm 30-second inspection catches the sticky drip, forgotten skillet, or open container every time.",
    transfer: {
      setting: "High-school culinary lab",
      prompt:
        "At the end of an eighth-grade culinary transition workshop, Owen's three-person station washed and dried all mixing bowls, wiped the stainless counter, and swept the floor. As station inspector, Owen spots a damp dishcloth balled up inside the sink and the mixer still plugged into the wall outlet. What does he address before dismissal?",
      choices: [
        "Unplug the mixer after confirming it is off, wipe its base, and hang the rinsed dishcloth to dry",
        "Sign off the station checklist immediately since the bowls and floor already look spotless",
        "Hide the damp dishcloth under the sink cabinet so the instructor will not notice it at inspection",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Priya uses a seated prep rolling stool while cooking taco bowls for her family. After dinner, she turns off the stove, puts away dry plates, chills the salsa and beans, and sweeps the floor. On her final inspection, she finds a greasy spatula soaking in cold gray sink water and tomato juice dried on the counter edge. Which step completes the reset to standard?",
      choices: [
        "Drain the cold water and set the unwashed spatula in the utensil drawer to keep the sink empty",
        "Spray air freshener over the counter edge so the kitchen smells clean until tomorrow afternoon",
        "Wash, rinse, dry, and put away the spatula, rinse the sink basin, and wipe the counter edge clean",
      ],
      correct: 2,
      rubric: {
        what: "inspecting a cooked kitchen across appliances, dishes, food storage, surfaces, and floor to finish every missed cleanup step",
        notYet:
          "Stops after loading plates while leaving unwashed tools, unrefrigerated perishables, sticky counters, or sink scraps behind.",
        partly:
          "Completes dishwashing or counter wiping cleanly, needing a checklist prompt to inspect appliances, leftovers, or sink strainer.",
        yes: "Independently verifies all four kitchen zones, puts away clean dry items, chills leftovers safely, and resolves every remaining spot.",
      },
    },
  },

  "aivo.life.8.goal-steps-report": {
    materials:
      "term-goal milestone tracker, sample progress data sheet, meeting agenda script, and AAC/slides/printout reporting template",
    stimulus:
      "Quarter 2 Term Goal Progress Record — Advisory & Transition Meeting\n• Term Goal: Submit 90% of Grade 8 science lab reports on time using a two-day drafting plan.\n• Step 1 (Completed, Weeks 1–2): Created a 4-box lab checklist with Ms. Alvarez.\n• Step 2 (Completed, Weeks 3–6): Drafted 4 of 5 lab reports two days early using speech-to-text.\n• Step 3 (In Progress): Verify shared lab data tables—missed 1 deadline in Week 5 when group data remained on a partner's tablet.\n• Current Evidence: 4 of 5 labs submitted on time (80% vs. 90% target).\n• Prepared Next-Step Request: Ask Ms. Alvarez to reserve the last 3 minutes of lab period for groups to drop shared data into the class cloud folder.",
    teach:
      "Walking into a transition, IEP, 504, or advisory meeting with concrete evidence turns you from a passive listener into an active leader of your own goals. Break any big term goal into three or four visible steps so you can track exactly which habits already work and where a single bottleneck slowed you down. Whether you present your update aloud, through AAC presets, via slides, or with a printed tracker, pair three crisp facts: where your numbers stand right now, what worked, and one specific next-step support that will close the remaining gap.",
    guided: {
      prompt:
        "Review the Quarter 2 Progress Record above before the student's advisory check-in. The student reached 4 of 5 labs on time (80%) toward a 90% target because Week 5 data stayed on a partner's tablet. Which meeting report uses that evidence most effectively?",
      choices: [
        "I am trying much harder in science this quarter, so please raise my lab grade to ninety percent now",
        "I submitted 4 of 5 labs on time (80%) using my early draft plan; I request 3 minutes at lab end to sync shared data",
        "Lab partners never help me with science tables, so I want to cancel my term goal and drop lab reports completely",
      ],
      correct: 1,
      hint: "Combine the exact evidence (4 of 5 = 80%), what already worked, and the concrete next-step request from the Progress Record.",
    },
    practice: {
      prompt:
        "Devon's semester goal is completing 100% of weekly math homework checks before Friday advisory. His tracker shows 6 of 8 weeks complete (75%), with both misses happening on Wednesdays when robotics practice runs late. What turns that data into a realistic next-step adjustment?",
      choices: [
        "Shift his math homework block to Tuesday afternoon and ask his advisor to check his planner on Thursdays",
        "Tell his advisor that math homework is going fine without sharing his weekly tracker numbers at the meeting",
        "Quit the robotics team immediately without checking whether another weekday afternoon fits his math block",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each part of a student's term-goal meeting report to the role it plays in effective self-advocacy.",
      pairs: [
        ["'I finished 4 of 5 reports on time, reaching 80% toward my 90% goal.'", "Objective progress evidence"],
        ["'Drafting two days early with speech-to-text kept my writing calm.'", "Working strategy to keep"],
        ["'In Week 5, group data stayed locked on one partner's tablet.'", "Specific barrier identified"],
        ["'Can we set aside three minutes at lab end to upload shared tables?'", "Concrete next-step request"],
      ],
    },
    check: {
      prompt:
        "Why is bringing a brief milestone tracker and a specific next-step request more helpful at a scheduled meeting than simply saying 'I'll do better next month'?",
      choices: [
        "Because teachers only allow students to attend meetings if they bring at least ten printed charts",
        "Because saying 'I'll do better' proves that a student no longer needs any high-school transition supports",
        "Because concrete progress data pinpoints the exact barrier so the team can agree on a practical fix",
      ],
      correct: 2,
    },
    reteach:
      "Prepare for any goal check-in with a simple four-line card—written, typed, or loaded onto your AAC device: (1) My goal, (2) My numbers so far, (3) One step that worked, and (4) One barrier plus the adjustment I am requesting. Checking your record two days before the meeting keeps nerves low and makes sure your voice drives the next plan.",
    transfer: {
      setting: "High-school freshman transition IEP",
      prompt:
        "At her spring Grade 8 transition meeting, Hannah uses an AAC tablet to report on her reading-comprehension goal: she hit her target on 7 of 8 independent articles when audio text-to-speech was enabled, but missed the 1 article handed out on paper without a digital copy. Which request directly follows from her record?",
      choices: [
        "Ask to remove all reading goals from her high-school plan since one printed article was harder to read",
        "Request that Grade 9 teachers provide digital copies compatible with text-to-speech alongside paper readings",
        "Wait until October of ninth grade to mention text-to-speech only if her first report card drops sharply",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Marcus broke his quarter goal—arriving to first period on time 90% of days—into packing his backpack at night, setting two morning alarms, and leaving for the 7:25 AM bus. His 4-week log shows 17 of 20 days on time (85%), with all 3 late days happening when he searched for his gym uniform in the morning. Which meeting statement pairs his evidence with the right next step?",
      choices: [
        "I was on time 17 of 20 days (85%) using my night checklist; packing my gym uniform the night before will close the gap",
        "I missed three mornings this month, which proves my alarm clock and bus schedule do not work for eighth grade",
        "My attendance has been mostly solid lately, so I do not need to look at my log or change any morning step",
      ],
      correct: 0,
      rubric: {
        what: "breaking a term goal into tracked steps, reporting objective progress data at a meeting, and making a concrete next-step request",
        notYet:
          "Offers vague impressions at the meeting without progress evidence, or omits any concrete adjustment linked to a barrier.",
        partly:
          "Reports completed steps and progress numbers accurately, needing a prompt to turn a barrier into a specific next-step request.",
        yes: "Presents tracked milestone evidence clearly through speech, print, or AAC and requests a realistic adjustment tied directly to the data.",
      },
    },
  },

  "aivo.life.8.home-alone-checklist": {
    materials:
      "after-school home-alone checklist, locked-door and phone script cards, intercom/AAC preset card, and emergency check-in plan",
    stimulus:
      "After-School Home-Alone Plan & Contact Scripts\n• Entry Routine: Lock deadbolt and patio doors immediately upon arrival; message or call guardian 'Home safe'; keep phone/AAC charged and emergency card visible.\n• Unexpected Doorbell or Knock: Never open the door to unscheduled visitors (even with a delivery box, clipboard, or uniform). Check camera or peephole; if needed through the locked door or intercom, say: 'Please leave it on the porch—my parent is busy right now.'\n• Unexpected Phone Call: Let unknown numbers go to voicemail. If you answer someone asking for your guardian, say: 'They cannot come to the phone right now; may I take a message?' Never say you are home alone or share when adults return.",
    teach:
      "Staying home alone after school builds real independence when you follow a calm, predictable privacy plan before anything unexpected happens. Locking doors and sending a quick arrival check-in handles safety automatically in your first two minutes home. Whenever an unscheduled knock or unknown phone call interrupts, remember the core privacy rule: never open the door and never reveal that no adult is home. Using a rehearsed script—spoken, typed on a video-doorbell reply, or played via AAC—gives you a polite, firm boundary without volunteering private schedule details.",
    guided: {
      prompt:
        "At 4:10 PM while home alone, Tessa hears a knock and checks the video doorbell: a man wearing an orange vest holds a clipboard and asks to come inside to check the living-room thermostat. No repair was listed on the family calendar. Using the Home-Alone Plan, what should Tessa do?",
      choices: [
        "Open the door a few inches to ask for his company badge while explaining her mom returns at 5:30 PM",
        "Unlock the porch door so he can inspect the hallway thermostat quickly before her parents arrive",
        "Keep the door locked, use the intercom script to say her parent is busy, and message her guardian",
      ],
      correct: 2,
      hint: "Look at the Unexpected Doorbell rule—uniforms and clipboards do not override keeping the door locked and protecting privacy.",
    },
    practice: {
      prompt:
        "Isaiah accidentally answers the home phone from an unfamiliar number, and the caller asks, 'Is your dad home right now? I have a package question.' Which response follows the Home-Alone phone script?",
      choices: [
        "Say 'He's working at the hospital until six, so it's just me here—can I sign for it?'",
        "Say 'He cannot come to the phone right now; may I take your name and number for a callback?'",
        "Give the caller his dad's full workplace address and ask them to deliver the box there instead",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each home-alone response to whether it protects your privacy and safety or reveals risky information.",
      pairs: [
        ["Letting an unknown caller go straight to voicemail and texting guardian", "Protects privacy and safety"],
        ["Saying 'My parents are out of town until Friday night' at the doorway", "Reveals risky information"],
        ["Using the intercom to ask a courier to leave a box on the porch", "Protects privacy and safety"],
        ["Opening the front door to a stranger holding a lost-dog flyer", "Reveals risky information"],
      ],
    },
    check: {
      prompt:
        "Why does the home-alone script tell you to say 'My parent is busy right now' instead of 'Nobody else is home right now'?",
      choices: [
        "Because saying your parent is busy politely ends contact without telling a stranger you are unsupervised",
        "Because telling visitors a parent is busy automatically guarantees they will leave free samples behind",
        "Because household rules forbid teenagers from ever speaking through an intercom or doorbell camera",
      ],
      correct: 0,
    },
    reteach:
      "Picture your home-alone checklist as two simple walls: a physical lock and a privacy script. Doors stay locked to every unscheduled visitor—uniforms, clipboards, and packages do not change that rule. On the phone or doorbell intercom, swap 'I'm alone' for 'My parent can't come to the door/phone right now,' then text or call your guardian immediately if anyone lingers or tries a second knock.",
    transfer: {
      setting: "Watching a younger sibling on a snow day",
      prompt:
        "During a weekday snow day while parents are at work, Caleb hears a loud knock and sees a neighbor's acquaintance asking to borrow jumper cables from the garage. The visit was not pre-arranged by Caleb's parents. What fits his home-alone checklist?",
      choices: [
        "Step out into the driveway to open the garage door while his younger sister waits inside alone",
        "Tell the visitor through the window that his parents will not be home from work until 5:00 PM",
        "Keep all doors locked, state through the intercom that his parent is unavailable, and text his parent",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Elena uses an AAC app with saved doorstep replies while staying home after school. An unscheduled courier rings the bell saying a signature is needed right away, then asks if any adults are inside. Which action follows every part of her home-alone plan?",
      choices: [
        "Unlock the storm door to sign quickly while pointing to her AAC card that says 'Parent at work'",
        "Keep the door locked, play 'Please leave it or reschedule—my parent is busy now,' and notify her guardian",
        "Open the side window to take the clipboard and ask the courier to wait on the steps until 6:00 PM",
      ],
      correct: 1,
      rubric: {
        what: "running the home-alone lock routine and using privacy-protecting door and phone scripts without revealing being alone",
        notYet:
          "Opens the door for unscheduled visitors wearing uniforms or carrying parcels, or states aloud that no adults are home.",
        partly:
          "Keeps the door locked during an unexpected knock, needing a reminder to avoid sharing adult return times or notify a guardian.",
        yes: "Maintains locked doors, uses the door or phone script via voice, intercom, or AAC without revealing being alone, and alerts a guardian.",
      },
    },
  },

  "aivo.life.8.interview-basics-practice": {
    materials:
      "youth interview prep card, 20-second introduction template, two-question evidence builder, and AAC or printed bullet cue cards",
    stimulus:
      "Youth Role Interview Prep Card (Library Helper / Summer Rec Volunteer)\n• 20-Second Introduction: Name + Role + 1 Relevant Strength + 1 Concrete Proof.\n  Model (spoken, signed, or AAC preset): 'Hi, I'm Jordan Patel, applying for weekend book-shelving helper. I stay organized with alphabetical sorting and cataloged 120 club books this term.'\n• Question 1 ('Why do you want this role?'): Connect a real skill or interest to the role's actual duties.\n• Question 2 ('Tell me about a time you solved a problem or helped a team.'): Situation -> Action you took -> Result.\n• Access Standard: Using brief bullet cue cards or pre-programmed AAC entries shows preparation and reliability.",
    teach:
      "A strong first interview for a school job, volunteer slot, or summer youth program is never about memorizing stiff speeches—it is about helping the coordinator picture you succeeding in the actual role. Start with a clear twenty-second introduction naming who you are, the role you want, and one concrete proof of a matching strength. When answering common questions, back up every claim with a short real example using Situation, Action, and Result, whether you speak, sign, type, or play pre-built phrases from an AAC device with your bullet notes in front of you.",
    guided: {
      prompt:
        "Review the Interview Prep Card model. Priya is interviewing for an after-school STEM-club equipment assistant role and wants to open with her twenty-second introduction. Which opening follows all four elements of the model?",
      choices: [
        "Hi, I'm Priya Nair, applying for STEM equipment assistant; I track gear carefully and organized 15 robotics kits without missing parts",
        "Hi, I'm Priya, and I want any after-school job available because hanging out after eighth grade sounds pretty fun",
        "Hello, my name is Priya Nair, I like science classes a lot, and I am hoping you can tell me what tools you use here",
      ],
      correct: 0,
      hint: "Look for all four parts from the Prep Card: name, exact role, relevant strength, and one concrete proof.",
    },
    practice: {
      prompt:
        "During a community garden volunteer interview, the coordinator asks, 'Tell me about a time you worked with a team to solve a snag.' Which answer uses Situation, Action, and Result clearly?",
      choices: [
        "I am always a super friendly teammate and I get along with basically everyone at my middle school",
        "When our school bake-sale cash box ran short of ones, I organized a coin tally with a partner so change stayed accurate all hour",
        "Last semester my science group argued over poster colors, so I stopped going to meetings until the teacher reassigned us",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each interview response snippet to the specific interview element it demonstrates.",
      pairs: [
        ["'I'm Sam Ortiz, applying for youth summer camp supply helper.'", "Clear name and target role"],
        ["'I enjoy hands-on setup and checked out 40 PE balls weekly with zero losses.'", "Strength backed by concrete proof"],
        ["'When two binders had mixed schedules, I re-sorted both by date before club started.'", "Situation, action, and result example"],
        ["'What does a typical first shift look like for a new helper?'", "Thoughtful closing question"],
      ],
    },
    check: {
      prompt:
        "How does bringing a one-page bullet cue card or pre-saved AAC responses affect a youth job or volunteer interview?",
      choices: [
        "Coordinators automatically reject any applicant who glances at notes or uses communication technology",
        "It replaces the need to learn what the organization does before walking into the interview room",
        "It shows thoughtful preparation and helps you deliver clear, evidence-backed answers reliably",
      ],
      correct: 2,
    },
    reteach:
      "Prepare for any middle-school or teen interview by building three short building blocks before the day arrives: a twenty-second introduction, one concrete reason the role fits you, and one real story showing Situation -> Action -> Result. Rehearse once with a teacher, family member, or AAC partner so your opening feels natural and every claim is backed by something you actually did.",
    transfer: {
      setting: "School store cashier interview",
      prompt:
        "Malik uses an AAC tablet and applies to run the morning school-store restock shift. When the advisor asks, 'Why do you want this role?', Malik selects between three pre-programmed answers. Which one connects his real skills directly to the job?",
      choices: [
        "I want this role because I would like to skip homeroom announcements on Tuesdays and Thursdays",
        "I enjoy keeping shelves neat and counting stock; I tracked my scout troop's snack inventory accurately all fall",
        "I am applying because my best friend works the afternoon shift and told me the store is easy",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A youth animal-shelter coordinator opens an interview by asking, 'Can you introduce yourself and tell me how you handle routine checklists?' Which reply gives both a complete introduction and supported proof?",
      choices: [
        "I'm Rosa Kim, applying for kennel-supply helper; I follow step lists carefully and ran our family's daily pet-feeding log all year without misses",
        "I'm Rosa, I love puppies more than anything else in the world, and I promise I would try to remember all your chores",
        "Hello, I'm Rosa Kim, and I think checklists are okay as long as somebody reminds me which shelf holds the towels",
      ],
      correct: 0,
      rubric: {
        what: "delivering a concise self-introduction and answering common interview questions with concrete supporting examples via speech or AAC",
        notYet:
          "Gives only a first name or vague generalities ('I'm nice') without naming the role or supporting answers with concrete examples.",
        partly:
          "States name and role clearly, needing a prompt to back up answers to common questions with a specific Situation-Action-Result example.",
        yes: "Introduces self and role concisely and supports two common interview questions with concrete, relevant examples via voice, sign, or AAC.",
      },
    },
  },

  "aivo.life.8.keep-running-balance": {
    materials:
      "monthly transaction register sheet, sample debit/deposit receipts, calculator or spreadsheet check tool, and reconciliation guide",
    stimulus:
      "May Student Account Register (Starting Balance: $84.50)\n• May 2  | Deposit (+): Yard-care helper pay        | +$35.00 | Running Balance: $119.50\n• May 6  | Withdrawal (-): Transit card reload      | -$18.25 | Running Balance: $101.25\n• May 11 | Withdrawal (-): Art project supplies     | -$14.75 | Running Balance: $86.50\n• May 16 | Deposit (+): Canceled club trip refund   | +$22.00 | Running Balance: $108.50\n• May 21 | Withdrawal (-): Sneakers savings move    | -$40.00 | Running Balance: $68.50\nRule: Record every deposit (+) and withdrawal (-)—including pending debit purchases—immediately so you always know your true available balance.",
    teach:
      "A running account register tells you the truth about your money today, even when a bank app takes two or three days to post a weekend debit-card swipe or refund. Every time money comes in, enter the date, description, and amount in the deposit column and add it to the previous line's balance. Every time money goes out—whether cash, debit, transfer, or app purchase—enter it in the withdrawal column and subtract immediately. Updating line by line catches math slips early and stops you from spending money that is already spoken for.",
    guided: {
      prompt:
        "Starting from the May 21 running balance of $68.50 on the register above, Nora buys lunch on May 24 (-$12.75) and deposits dog-walking pay on May 28 (+$25.00). What is her updated running balance after May 28?",
      choices: [
        "$56.25 after subtracting both the lunch receipt and the dog-walking entry from May 21",
        "$80.75 after subtracting $12.75 to reach $55.75 and then adding the $25.00 deposit",
        "$106.25 after adding both the $12.75 lunch receipt and the $25.00 deposit together",
      ],
      correct: 1,
      hint: "Compute one line at a time from $68.50: subtract $12.75 first, then add $25.00 to that new subtotal.",
    },
    practice: {
      prompt:
        "Starting June with a balance of $64.20, Owen records three transactions in order: buys headphones (-$29.50), deposits a birthday check (+$18.00), and reloads his bus pass (-$6.40). What exact running balance appears on the final line?",
      choices: [
        "$39.90",
        "$59.10",
        "$46.30",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each account event to whether it belongs in the deposit (+) column or the withdrawal (-) column of a monthly register.",
      pairs: [
        ["Weekend babysitting cash deposited at the credit union", "Deposit (+) — add to balance"],
        ["Automatic $9.99 monthly music subscription charge", "Withdrawal (-) — subtract from balance"],
        ["Store refund credited back for returned soccer cleats", "Deposit (+) — add to balance"],
        ["Debit-card purchase of $14.60 at the neighborhood bookstore", "Withdrawal (-) — subtract from balance"],
      ],
    },
    check: {
      prompt:
        "Why should you record a $19.40 debit purchase in your running register right away even when your banking app still shows yesterday's higher balance?",
      choices: [
        "Because pending card charges can take days to clear, and spending against the old screen balance causes overdrafts",
        "Because banking apps erase any purchase under twenty dollars if you wait until the weekend to enter it",
        "Because debit cards automatically add a ten-dollar bonus deposit whenever a purchase stays pending",
      ],
      correct: 0,
    },
    reteach:
      "Treat your register like a step-by-step scorekeeper: never skip a line or bundle three days into mental math. Before adding or subtracting, ask one quick direction question—'Did this put money INTO my account (+) or take money OUT (-)?' Check each new total with a calculator or inverse check (new balance plus withdrawal should equal the prior balance) so small sign errors never snowball across the month.",
    transfer: {
      setting: "Eighth-grade club treasury log",
      prompt:
        "As student-council treasurer, Jade tracks a club account starting at $142.00. In one week the club spends $38.60 on poster boards, deposits $54.00 from a pretzel sale, and pays $27.90 for volunteer snacks. What accurate running balance should Jade report on Friday?",
      choices: [
        "$116.50",
        "$185.30",
        "$129.50",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Caleb started July with $95.00. On July 3 he withdrew $21.40 for cleats, accidentally ADDED it in his notebook to write $116.40, and then on July 8 added a $15.00 lawn-mowing deposit to write $131.40. What is his true running balance after correcting the sign error?",
      choices: [
        "$101.40 because removing the July 8 deposit fixes the earlier notebook mistake",
        "$88.60 because $95.00 minus $21.40 equals $73.60, plus $15.00 equals $88.60",
        "$73.60 because both the cleats purchase and the lawn-mowing entry must be subtracted",
      ],
      correct: 1,
      rubric: {
        what: "recording deposits and withdrawals in the correct direction and maintaining an accurate running balance across a month",
        notYet:
          "Adds withdrawals instead of subtracting, skips pending transactions, or reports an unbalanced final total.",
        partly:
          "Computes individual additions or subtractions accurately, needing a cue to audit sign errors or include pending debits.",
        yes: "Classifies deposits and withdrawals correctly, updates the running balance line by line, and catches or corrects sign errors accurately.",
      },
    },
  },

  "aivo.life.8.open-account-simulation": {
    materials:
      "credit-union account comparison table, practice youth-account application form, ID/co-owner checklist, and goal-matching sheet",
    stimulus:
      "Youth Credit Union — Account Comparison & Practice Application Checklist\n• Teen Checking Account: Built for regular spending & deposits | Debit card + mobile transfers | $0 student monthly fee | 0.05% APY | Unlimited monthly purchases.\n• Goal Savings Account: Built for holding money toward future targets | No debit card | $0 monthly fee ($10 opening deposit) | 3.25% APY | Up to 6 free transfers/month.\n• Practice Form Requirements: Legal full name, date of birth, current mailing address, parent/guardian joint co-owner signature (required under age 18), valid ID verification, chosen account type, initial deposit.",
    teach:
      "Opening your first bank or credit-union account starts long before you pick up a pen—it begins with matching the account's rules to your actual money goal. Checking accounts give you flexible everyday access through a debit card and transfers, making them ideal for weekly bus fare, lunches, or school supplies, though they earn almost zero interest. Savings accounts earn noticeably higher interest (like 3.25% APY) and remove the temptation of an everyday swipe card, making them far better for a ten-month laptop or camp goal. Before signing a practice application, inspect every required field—legal name, current address, and guardian co-owner approval—so your form is accurate and complete.",
    guided: {
      prompt:
        "Using the Credit Union Comparison Table above, Amir wants an account purely to hold $300 he earned from summer yard work until he buys a refurbished laptop next spring, without tapping it for daily snacks. Which account fits his goal best?",
      choices: [
        "Teen Checking because unlimited debit-card swipes make storing long-term laptop money much safer",
        "Neither account because teenagers under age eighteen are legally barred from holding credit-union savings",
        "Goal Savings because it earns 3.25% APY interest and keeps his laptop fund separate from everyday debit spending",
      ],
      correct: 2,
      hint: "Compare interest rate (3.25% vs. 0.05%) and debit-card access against Amir's goal of holding money until next spring.",
    },
    practice: {
      prompt:
        "While completing the Practice Youth Application Form for a Teen Checking account to cover weekly bus passes and club lunches, Riley writes her gaming nickname 'RiSkater' in the Legal Name box and leaves the Parent/Guardian Co-Owner section blank. What needs fixing before submission?",
      choices: [
        "Enter her exact legal full name matching her ID and complete the required parent/guardian joint co-owner section",
        "Keep her nickname on the application so friends can recognize her debit card more easily at school",
        "Switch the form to Goal Savings because savings accounts never ask applicants for a legal name or guardian",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each student money goal or application detail to the option that fits the Youth Credit Union guide.",
      pairs: [
        ["Paying weekly transit reloads and school-store lunches via debit card", "Teen Checking Account"],
        ["Growing a $250 fund over twelve months for high-school band camp", "Goal Savings Account"],
        ["Guardian joint co-owner signature and valid ID verification", "Required for applicants under 18"],
        ["Choosing a higher 3.25% APY rate with no daily swipe card attached", "Goal Savings Account"],
      ],
    },
    check: {
      prompt:
        "Why do many teens with part-time stipends eventually keep a small Teen Checking balance alongside a separate Goal Savings account?",
      choices: [
        "Because credit unions prohibit depositing cash unless an account holder opens four accounts at once",
        "So everyday spending stays cleanly capped in checking while long-term savings grow untouched at higher interest",
        "Because checking accounts charge a $15 penalty every time a student deposits birthday money",
      ],
      correct: 1,
    },
    reteach:
      "Remember the two-question account matcher before filling out any practice form: First, 'Do I spend from this money every week?' -> Checking. Second, 'Am I parking this money to grow for a future goal?' -> Savings. Once you choose the right box, scan every line on the application for legal name, current address, initial deposit, and guardian co-owner details before submitting.",
    transfer: {
      setting: "First summer youth-internship paycheck",
      prompt:
        "Before starting a paid neighborhood tutoring internship next summer, Zoe plans to set aside 70% of each stipend for a future coding laptop and spend 30% on bus passes and lunches. Looking at the two Youth Credit Union options, which setup matches her plan?",
      choices: [
        "Place the 30% weekly transit and lunch budget in Teen Checking and direct the 70% laptop fund into Goal Savings",
        "Put 100% of her stipends in Goal Savings and attempt to swipe a non-existent debit card at the cafeteria daily",
        "Keep all cash loose inside her locker because opening a student account requires waiting until age twenty-one",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Malik compares the two Youth Credit Union accounts because he needs a place to deposit $180 saved for a winter robotics kit—he will not touch it for six months—and wants to complete the practice application accurately. Which choice and form step are both right?",
      choices: [
        "Select Teen Checking for the 0.05% APY and leave the initial deposit line blank until December",
        "Select Goal Savings, use his school nickname on the form, and sign the guardian co-owner box himself",
        "Select Goal Savings for the 3.25% APY and complete legal name, address, deposit, and guardian co-owner fields",
      ],
      correct: 2,
      rubric: {
        what: "selecting checking versus savings to match a stated money goal and completing required youth-account application fields accurately",
        notYet:
          "Matches long-term savings goals to checking without comparing features, or submits incomplete/nickname entries on the practice form.",
        partly:
          "Chooses the appropriate account type for the goal, needing a check to spot missing co-owner or legal-name requirements on the form.",
        yes: "Justifies checking versus savings using interest and access rules and verifies all required youth-application fields before submission.",
      },
    },
  },

  "aivo.life.8.privacy-of-information": {
    materials:
      "student-records privacy quick guide, three-question release checklist, and sample permission/consent forms",
    stimulus:
      "Student Records & Privacy Quick Reference (Middle-to-High-School Transition)\n• Educational Records (Grades, IEP/504, Attendance): Protected by student privacy law (FERPA). Only school staff with a direct educational need—plus parents/guardians—may access them without written permission.\n• Health & Counseling Notes: Stored separately from classroom folders; outside coaches, peers, or community clubs cannot view them without signed consent.\n• Three Questions Before Sharing Optional Info: (1) Why do you need this? (2) Who else will see it? (3) Can I still join if I say no to sharing?\n• Safety Limit: Trusted school staff must report immediate physical safety risks (harm to self or others) even when talks are otherwise confidential.",
    teach:
      "As you move toward high school, more clubs, apps, clinics, and programs will hand you forms asking for personal records—and understanding who has a right to see your information gives you real control. School records like grades, attendance, and IEP or 504 plans are legally restricted to your guardians and educators who directly teach or support you; classmates, student helpers, and outside organizations do not get automatic access. Whenever an optional form asks for photos, health histories, or accommodation details, pause and ask three plain questions: why it is needed, who will see it, and whether you can say no and still participate.",
    guided: {
      prompt:
        "A neighborhood robotics sponsor hands out a permission slip asking students to attach a full copy of their school IEP and counselor notes just to join a Saturday building club. Applying the Student Records Quick Reference, what is the strongest response?",
      choices: [
        "Ask with a guardian why those records are requested and share only specific access supports needed—or decline sharing private records",
        "Hand over the entire IEP and health folder immediately because every community club is legally entitled to school records",
        "Write fake medical details on the form so nobody learns anything true about allergies or emergency contacts",
      ],
      correct: 0,
      hint: "Review the Three Questions Before Sharing and remember that outside clubs cannot view school or counseling records without consent.",
    },
    practice: {
      prompt:
        "During homeroom, another eighth-grade student who volunteers as an office runner picks up an accommodations folder from a desk and asks to peek at Elena's testing plan. According to student privacy rules, who actually has permission to view that record?",
      choices: [
        "Any student volunteer who works in the main office during morning announcements or study hall",
        "Only Elena's guardians and school staff with a direct educational role supporting her—not student peers",
        "Every student in Elena's homeroom so classmates can decide whether her accommodations seem fair",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each person or group requesting student information to their actual access status under the Privacy Quick Reference.",
      pairs: [
        ["Your eighth-grade math teacher checking your documented testing accommodations", "Permitted — direct educational need"],
        ["An outside photography blog asking to post your full name and photo online", "Optional — requires signed consent; you may say no"],
        ["A classmate asking to read your private counseling check-in notes", "Not permitted — private record"],
        ["A school counselor alerting safety staff after a student shares a plan for self-harm", "Required safety exception"],
      ],
    },
    check: {
      prompt:
        "Why does the Privacy Quick Reference note an important safety limit on confidential conversations with school counselors?",
      choices: [
        "Because counselors post weekly summaries of every student conversation on the school website",
        "Because students lose all privacy rights once they turn thirteen years old in eighth grade",
        "Because staff are required to get immediate help if someone faces urgent harm to self or others",
      ],
      correct: 2,
    },
    reteach:
      "Think of your personal records like rooms behind separate doors: school staff who teach you hold keys only to the educational information they need, while outside clubs, apps, and peers have zero automatic keys. Before anyone shares your photo, diagnosis, or school file outside the school team, you and your guardian have every right to ask how it will be used, who will see it, and whether saying no still lets you join.",
    transfer: {
      setting: "Community youth media workshop",
      prompt:
        "At sign-in for a public library podcast workshop, the organizer hands Noah a Media Photo Release form allowing the city to post participant portraits and full names on public billboards. Noah wants to attend the workshop without appearing in public ads. What should he ask?",
      choices: [
        "Sign the release automatically because refusing a publicity photo is prohibited at all public libraries",
        "Walk out of the building silently without checking whether the photo release is optional for attendees",
        "Ask the organizer whether he can opt out of the public photo release while still participating in the workshop",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "An eighth-grade track coach from a private weekend club asks Sofia's family to email her school 504 plan and middle-school attendance record before Saturday practice. Sofia has asthma and wants to stay safe without oversharing school files. What applies the privacy guide cleanly?",
      choices: [
        "Ask how the record would be used, decline sending her full school file, and share only the emergency asthma inhaler plan needed for practice",
        "Forward her entire middle-school attendance log, grades, and counseling notes so the weekend coach has extra background",
        "Withhold even her emergency inhaler instructions so nobody at the weekend club knows anything about her health",
      ],
      correct: 0,
      rubric: {
        what: "explaining who may access student records, checking how information will be used, and exercising the right to decline optional sharing",
        notYet:
          "Assumes any adult, peer, or club may view school or health records, or withholds critical emergency info instead of asking targeted questions.",
        partly:
          "Identifies that a record is private, needing a cue to ask the three use-and-consent questions or distinguish safety exceptions.",
        yes: "Distinguishes authorized educational access from optional outside requests, asks how records will be used, and sets clear consent boundaries.",
      },
    },
  },

  "aivo.life.8.production-rate-accuracy": {
    materials:
      "workstation layout diagram, finished packet model board, batch tally counter, and quality audit checklist",
    stimulus:
      "School Mailroom Packet Assembly — Batch Model & Workstation Standard\n• Left-to-Right Layout: Stack 1 (Welcome Letter) -> Stack 2 (Club Schedule) -> Stack 3 (Transit Map) -> Align corners -> Slide into window envelope facing front -> Seal flap.\n• Session Target: 12 completed packets per 20-minute work block at a steady, repeatable rhythm with 100% accuracy (0 missing pages, 0 reversed address windows).\n• Built-In Quality Check: Verify Packet #1 against the Model Board, then spot-check every 4th packet so a setup slip never repeats across the whole batch.",
    teach:
      "In real workplaces—from mailrooms to tech-kit assembly—meeting both output and accuracy targets comes from smart workstation design, not frantic rushing. Arranging materials in a consistent left-to-right flow reduces wasted reaching and keeps your rhythm steady whether you work seated, standing, or with adaptive grips. Building in a quick model check on your first piece and a spot-check every fourth unit catches a flipped stack or upside-down window early, saving far more time than redoing a flawed stack at the end of a shift.",
    guided: {
      prompt:
        "Before assembling 12 orientation packets, Marcus arranges his three paper stacks randomly in a semicircle and begins stuffing envelopes without comparing Packet #1 to the Model Board. Halfway through Packet #8, he notices Stack 2 was upside down from the start. Using the Workstation Standard, what process fix prevents this?",
      choices: [
        "Pile all three flyers into one mixed stack so he only has to grab from a single spot on the desk",
        "Set stacks left-to-right in sequence, inspect Packet #1 against the Model Board, and audit every 4th packet",
        "Skip checking finished envelopes until all twelve are sealed so he never pauses his workflow mid-batch",
      ],
      correct: 1,
      hint: "Look at the Layout and Built-In Quality Check lines—organizing left-to-right and verifying Packet #1 catches flipped stacks right away.",
    },
    practice: {
      prompt:
        "During a 20-minute mailroom shift, Worker A rushes out 16 packets but 4 have missing Transit Maps (leaving 12 usable and 4 needing unsealing and rework), while Worker B uses the left-to-right layout and finishes 12 packets with 12 of 12 accurate. Comparing both against the Batch Standard, which outcome actually meets the target?",
      choices: [
        "Worker B meets the target cleanly—12 accurate packets with zero rework—whereas Worker A falls short of the 100% accuracy rule",
        "Worker A wins automatically because total envelopes touched matters more than whether required pages are inside",
        "Neither worker meets the target because the standard requires finishing at least twenty envelopes every shift",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each workstation habit to whether it supports reliable batch accuracy and pace or introduces avoidable rework.",
      pairs: [
        ["Placing parts left-to-right in exact assembly order before starting", "Supports reliable accuracy and pace"],
        ["Skipping Packet #1 model comparison to save ten seconds at startup", "Introduces avoidable rework"],
        ["Auditing every 4th finished unit against the visual checklist", "Supports reliable accuracy and pace"],
        ["Mixing finished units and unfinished parts inside the same desk tray", "Introduces avoidable rework"],
      ],
    },
    check: {
      prompt:
        "Why does auditing every 4th packet during a 12-packet run protect both your quality score and your overall shift pace?",
      choices: [
        "Because supervisors forbid workers from finishing more than three packets without taking a ten-minute break",
        "Because sealed envelopes open automatically whenever a worker inspects fewer than half the stack",
        "Because catching a repeated slip by Packet #4 means fixing at most a few units instead of tearing open all 12",
      ],
      correct: 2,
    },
    reteach:
      "Steady production is a repeatable loop, never a sprint. Take one calm minute up front to stage every stack left-to-right in exact order and put a separate tray for finished work. Check your very first finished piece side-by-side against the model, then run a brief pause-check every fourth piece—your hands build smooth muscle memory and your whole batch passes inspection on the first turn-in.",
    transfer: {
      setting: "Community food-pantry weekend packing",
      prompt:
        "At a neighborhood food pantry, Lena packs family dry-goods bags from a seated height-adjusted station: 1 pasta box, 2 cans of beans, 1 oat bag, and 1 recipe card, aiming for 10 complete bags per block with zero missing items. After Bag #4, her audit catches that the bean-can crate moved to the far edge and Bag #4 has only 1 can. What is her best adjustment?",
      choices: [
        "Add the second bean can to Bag #4, pull the bean crate back into her left-to-right line, and verify Bags #1–#3",
        "Tie Bag #4 shut anyway because nine complete bags out of ten is close enough for a volunteer shift",
        "Stop checking bags for the rest of the morning so she stays focused solely on moving boxes off the table",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Devon collates 12 concert programs (Cover, Cast List, Sponsor Page, folded flush and stapled twice along the spine) during a 20-minute work block. After finishing 4 programs, he spots that Program #4 has two Cast Lists stuck together and zero Sponsor Page. Which workflow response meets the production standard?",
      choices: [
        "Leave Program #4 in the finished box since listeners mostly read the front cover and cast list anyway",
        "Correct Program #4, check Programs #1–#3 for stuck pages, fan each stack cleanly, and continue auditing every 4th unit",
        "Throw away all four programs immediately and ask a coworker to finish the remaining eight for him",
      ],
      correct: 1,
      rubric: {
        what: "organizing a repeatable multi-step workstation flow and running mid-batch accuracy checks to hit rate and quality targets",
        notYet:
          "Assembles items from disorganized piles without checking the model, leaving missing parts or repeated defects across the batch.",
        partly:
          "Follows the left-to-right sequence accurately, needing a prompt to spot-check mid-batch or verify earlier units after finding a defect.",
        yes: "Stages the workstation cleanly, verifies the first unit against the model, audits mid-batch, and delivers a complete 100% accurate batch at a steady pace.",
      },
    },
  },

  "aivo.life.8.raise-a-concern": {
    materials:
      "school concern-pathway flowchart, sample Student Concern Form, fact-gathering template, and AAC/email follow-up script",
    stimulus:
      "Oakridge Middle School — Student Concern & Problem-Solving Pathway\n• Step 1 (Direct Clarification): Speak with, email, or message the teacher/activity leader for classroom routines, grading questions, or access setups.\n• Step 2 (Counselor or Student Concern Form): Submit the digital/paper Student Concern Form or schedule a counselor visit if Step 1 did not fix the issue—or immediately for safety, harassment, or missed accommodations.\n• Step 3 (Documented Follow-Up): Share clear facts (who, what, dates), state the practical fix you want, and ask: 'Who handles this next, and when will I hear back?'\n• Urgent Safety Rule: Immediate physical danger bypasses forms—tell the nearest adult or main office at once.",
    teach:
      "Knowing how to take a real school problem through the official channel is one of the highest-value skills you carry into high school. Venting in a group chat rarely fixes a broken elevator pass, a missed testing accommodation, or ongoing hallway friction—and skipping straight past the first step can slow down simple fixes. Use your school's pathway deliberately: match the level of the problem to the right channel, state objective dates and facts through voice, email, a form, or AAC, name the concrete fix you need, and always ask who owns the next step and when you should expect an update.",
    guided: {
      prompt:
        "For two straight Thursdays, Maya's quiet-room testing accommodation was not ready in math class even though she politely reminded her teacher after the first week. Following the Oakridge Pathway above, what is her clearest next move?",
      choices: [
        "Post an angry complaint about math class on social media hoping another student forwards it to the principal",
        "Stop attending math quizzes for the rest of the quarter until someone notices the missing grades",
        "Submit a Student Concern Form or meet her counselor with both dates noted and ask how next Thursday will be arranged",
      ],
      correct: 2,
      hint: "Step 1 already happened once without fixing a missed accommodation—check Step 2 and Step 3 on the Pathway.",
    },
    practice: {
      prompt:
        "Tariq notices his third-period history grade shows a '0' for an essay he actually turned in through the class portal on Monday at 3:15 PM. Which step fits the school concern pathway first?",
      choices: [
        "File an emergency district complaint before checking whether the teacher simply missed a portal sync",
        "Email or speak directly with his history teacher with the Monday 3:15 PM submission timestamp and ask when it can be reviewed",
        "Delete the file from his cloud drive and rewrite a brand-new essay from scratch without telling anyone",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each school concern to the appropriate channel on the Oakridge Problem-Solving Pathway.",
      pairs: [
        ["Portal shows a lab missing that you uploaded Tuesday afternoon", "Step 1: Direct clarification with teacher"],
        ["Wheelchair elevator keycard stopped working twice after informing the teacher", "Step 2: Counselor or Student Concern Form"],
        ["Student brings a sharp object and threatens peers in the courtyard", "Urgent Safety Rule: Nearest adult or main office now"],
        ["Asking 'Who follows up on this form and when will I hear back?'", "Step 3: Documented follow-up question"],
      ],
    },
    check: {
      prompt:
        "Why is asking 'Who handles this next, and when will I hear back?' an essential closing step when raising a concern?",
      choices: [
        "Because knowing the owner and timeline lets you track progress calmly and follow up if nothing changes",
        "Because school counselors are prohibited from reading concern forms unless students ask two questions",
        "Because naming a deadline forces the school to approve every student request without checking policy",
      ],
      correct: 0,
    },
    reteach:
      "When something at school is not working, trade frustration for a clean three-part script: Channel + Facts + Follow-Up. Pick the right door first (teacher for everyday class snags, counselor or official form for unresolved or accommodation/harassment issues, nearest adult immediately for urgent danger). State exact dates without insults, name the fix you are asking for, and jot down who will respond and by when.",
    transfer: {
      setting: "High-school freshman orientation week",
      prompt:
        "In ninth grade, Jordan discovers his locker is assigned on the top row above his wheelchair reach, even though he mentioned his mobility need on the summer form. His homeroom teacher is unsure who reassigns lockers. Using his concern-raising skills, what should Jordan do next?",
      choices: [
        "Carry all his heavy textbooks on his lap all year so he does not bother anyone in the main office",
        "Go to the counseling or main office with his locker number, request a lower accessible locker, and ask when the swap will finish",
        "Trade lockers informally with a friend without updating school records or the combination list",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Anika uses text-to-speech on her tablet to raise a concern after two weeks of broken headphone jacks in the media-center testing lab made her read-aloud accommodation unusable. Her first chat with the lab aide did not get the jacks repaired. Which Student Concern Form entry is complete and actionable?",
      choices: [
        "The media center computers never work right and nobody listens when students complain about taking tests there",
        "Please replace every computer in the testing lab right away or cancel all eighth-grade quizzes this semester",
        "On Oct 4 and Oct 11, stations 3–5 had broken audio jacks; please assign a working station and confirm who follows up",
      ],
      correct: 2,
      rubric: {
        what: "selecting the proper school channel to report a concern with clear facts, a concrete solution request, and a follow-up timeline",
        notYet:
          "Vents informally or uses a mismatched channel without dates, facts, or any clear request for what happens next.",
        partly:
          "Chooses the right school contact and describes the issue, needing a prompt to include specific dates or ask for a follow-up owner and timeline.",
        yes: "Routes the concern through the proper channel via voice, form, email, or AAC with objective dates, a realistic solution request, and a clear follow-up check.",
      },
    },
  },

  "aivo.life.8.respond-cyberbullying": {
    materials:
      "4-step digital harm response card, screenshot evidence checklist, platform block/report guide, and private peer-support scripts",
    stimulus:
      "4-Step Digital Harm Response Plan (Target & Witness)\n1. Pause & Do Not Escalate: Never fire back insults or forward/repost cruel messages or edited photos (reposting multiplies harm).\n2. Save Evidence FIRST: Take screenshots showing handles, exact text/images, dates, and timestamps BEFORE blocking or deleting (blocking can hide chat logs).\n3. Block & Report In-App: Block the sender, leave hostile group chats, and file the platform's harassment report.\n4. Tell a Trusted Adult & Support Privately: Bring saved evidence to a guardian or school counselor. Witnesses also check in privately with the targeted peer so they are not left isolated.",
    teach:
      "Online cruelty spreads in seconds, which is why having a calm four-step response plan matters whether you are the target or a witness watching it unfold in a group chat. Firing back insults or reposting a mean meme 'to expose it' only pours gasoline on the pile-on and gives the aggressor more attention. One detail trips up almost everyone: capture clear screenshots with usernames and timestamps *before* hitting block or leaving the thread, because blocking often erases the evidence adults and schools need to intervene. After blocking and reporting inside the app, bring the screenshots to a trusted adult—and if you witnessed it, send the targeted classmate a quiet, supportive private message.",
    guided: {
      prompt:
        "Liam opens his phone after school and discovers an anonymous account posted a cruel edited photo of him along with mocking comments in a grade-wide chat. Looking at the 4-Step Digital Harm Response Plan, what is the critical order for his first actions?",
      choices: [
        "Screenshot the account handle, edited photo, and timestamps first, then block/report the account and show a trusted adult",
        "Block the account and delete the entire chat app immediately before saving any screenshots so he never sees the photo again",
        "Repost the edited photo to his own story with an angry caption asking all his friends to insult the anonymous account back",
      ],
      correct: 0,
      hint: "Look closely at Step 2 vs. Step 3 on the Response Plan—what happens to your proof if you block before capturing screenshots?",
    },
    practice: {
      prompt:
        "As a witness in a 25-student group chat, Naomi sees two peers mocking a classmate's speech device and sharing a screenshot of his message to laugh at him. Which witness response follows all four steps without spreading harm?",
      choices: [
        "Forward the chat thread to ten other friends from another middle school so everyone knows how mean the group is",
        "Jump into the chat with harsh insults aimed at the two bullies so a giant public argument breaks out",
        "Avoid liking or reposting, screenshot the messages with dates for a counselor, leave or mute the toxic chat, and message the targeted peer privately",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each online action after witnessing or experiencing cyberbullying to whether it preserves evidence and reduces harm or escalates the damage.",
      pairs: [
        ["Capturing full screenshots showing handles, messages, and timestamps before blocking", "Preserves evidence and reduces harm"],
        ["Reposting a cruel meme with 'Look how awful this person is!'", "Escalates or spreads harm"],
        ["Sending the targeted classmate a private supportive text and telling a counselor", "Preserves evidence and reduces harm"],
        ["Replying with revenge threats inside the same crowded group chat", "Escalates or spreads harm"],
      ],
    },
    check: {
      prompt:
        "Why does Step 2 emphasize saving screenshots showing usernames and timestamps *before* blocking a harassing account?",
      choices: [
        "Because platforms reward users with bonus storage points whenever they save full-screen phone captures",
        "Because blocking can hide the thread immediately, whereas dated screenshots give adults and schools clear proof to act",
        "Because blocking an account automatically deletes every photo stored in your phone's personal camera roll",
      ],
      correct: 1,
    },
    reteach:
      "Lock in the four-word order for online harm: Pause -> Proof -> Block -> Adult. Pause so you never feed drama or accidentally reshare cruel posts. Grab Proof first (handles, messages, dates). Block and Report inside the platform. Then hand the proof to a trusted adult—and if you were a witness, reach out privately to let the targeted peer know you have their back.",
    transfer: {
      setting: "After-school gaming voice and text server",
      prompt:
        "While playing in a teen neighborhood gaming server, Diego notices a player spamming humiliating messages about a younger teammate in the lobby chat. Diego is not the target, yet he wants to help safely without drawing a pile-on. What fits his plan?",
      choices: [
        "Laugh along briefly in lobby chat so the spammer does not turn on him, then log off without saving proof",
        "Flood lobby chat with twenty angry replies until a server moderator suspends everyone in the match",
        "Save dated screenshots, report and block in-server, share proof with an adult, and message his teammate privately",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Over three evenings, someone creates a fake profile using Avery's initials to send rude messages to classmates and blame Avery. Avery feels frustrated and wants it stopped cleanly. Which full action plan applies every step of the response guide?",
      choices: [
        "Screenshot the fake profile and dated messages first, report impersonation and block, and tell a parent and counselor",
        "Build a second fake profile to send rude messages back at the suspected classmate until they finally confess online",
        "Delete her own real account right away without saving any screenshots or showing the messages to a parent or counselor",
      ],
      correct: 0,
      rubric: {
        what: "responding to cyberbullying as a target or witness by preserving dated evidence before blocking, reporting, telling an adult, and avoiding escalation",
        notYet:
          "Retaliates online, forwards cruel posts, or deletes/blocks threads before saving evidence and looping in an adult.",
        partly:
          "Blocks the sender or tells an adult, needing a prompt to capture dated screenshots first or support a targeted peer privately.",
        yes: "Refrains from escalating or reposting, saves clear dated evidence before blocking/reporting, notifies a trusted adult, and offers safe private peer support.",
      },
    },
  },

  "aivo.life.8.respond-to-bullying": {
    materials:
      "in-person harassment response guide, incident-log card (who/what/when/where/witnesses), and safe upstander option cards",
    stimulus:
      "In-Person Harassment & Bullying Response Guide\n• Recognizing Patterns: Repeated put-downs, intimidation, blocking someone's path, damaging gear, or bias slurs in hallways, buses, cafeterias, or neighborhoods.\n• Safe Target Moves: Leave isolated corners toward populated areas or staff; write down who, what, exact words/actions, date, location, and witnesses; report to a trusted adult or school office.\n• Safe Upstander (Witness) Options:\n  1. Distract & Redirect: Invite the target to walk away with you ('Hey, Coach needs us at the gym') without starting a fight.\n  2. Document & Report: Record exact facts on paper or phone notes and tell staff—NEVER film a peer being humiliated to post online.\n  3. Check In Afterward: Sit with or message the targeted peer so they feel supported, not isolated.",
    teach:
      "Handling in-person bullying or harassment takes strategy, not toughness—your first job as either a target or a witness is keeping everyone physically safe while creating a clear factual record that forces the behavior to stop. If you are targeted, move out of corners toward staff or busy hallways rather than getting drawn into a physical fight, write down exact dates, locations, words, and witnesses while details are fresh, and report through a trusted adult. If you witness harassment, you never have to square up physically to make a huge difference: a calm distraction that pulls your peer out of the doorway, an accurate report to staff, and checking in with them afterward disrupt bullying safely.",
    guided: {
      prompt:
        "While walking past the lockers after fourth period, Owen sees two older students cornering a classmate, knocking his binder to the floor, and mocking his backpack. Using the In-Person Harassment Response Guide, what is Owen's safest upstander move?",
      choices: [
        "Pull out his phone to film the whole encounter and post it to his class story so people see what happened",
        "Walk up calmly to say 'Hey, Mr. Davis needs us in Room 204 right now,' help pick up the binder, and report exact facts to staff",
        "Shove one of the older students into the lockers to teach them a lesson before walking away without telling any adult",
      ],
      correct: 1,
      hint: "Look at the three Safe Upstander Options—distract and redirect safely, never film to post, and report factual details to staff.",
    },
    practice: {
      prompt:
        "Three afternoons this week on the school bus, a peer has kicked Tessa's seat, called her repeated bias slurs, and grabbed her earbuds. Tessa wants the bus harassment addressed permanently without risking a fight on a moving bus. What should she do?",
      choices: [
        "Move near the driver, record exact dates, quotes, and witnesses, and report to her guardian and school office",
        "Stay silent in the back row every afternoon because reporting bus behavior never changes anything for students",
        "Wait until the bus stops and toss the peer's backpack onto the sidewalk to settle the argument by herself",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each response to hallway or cafeteria harassment to whether it protects safety and supports the target or increases risk and harm.",
      pairs: [
        ["Inviting a cornered peer to walk with you toward a staffed hallway", "Protects safety and supports target"],
        ["Filming a classmate being shoved and uploading the clip to social feeds", "Increases risk and harm"],
        ["Writing down exact dates, quotes, location, and witnesses for the counselor", "Protects safety and supports target"],
        ["Gathering around in a circle to chant or watch a peer get intimidated", "Increases risk and harm"],
      ],
    },
    check: {
      prompt:
        "Why does recording an incident log with exact dates, locations, quotes, and witness names make a bullying report much stronger?",
      choices: [
        "Because schools require targets to collect ten student signatures before opening any hallway report",
        "Because memorizing exact quotes guarantees the bully will automatically apologize the same afternoon",
        "Because clear, dated facts document a pattern that staff can verify and act on fairly and promptly",
      ],
      correct: 2,
    },
    reteach:
      "Remember the three pillars for in-person harassment: Safety First, Facts Written, Target Supported. Never let pride pull you into a fight or into filming a peer's worst moment for views. Move toward populated areas or adults, capture the five factual details (who, what, when, where, witnesses) via paper, typing, or AAC notes, report directly to a trusted adult, and make sure the targeted peer does not walk away alone.",
    transfer: {
      setting: "Neighborhood public skatepark",
      prompt:
        "At the community rec center's outdoor court, Kayla sees a group repeatedly blocking a younger kid's wheelchair from the water fountain and teasing him. Two rec staff members sit right inside the glass front desk ten yards away. Which choice helps safely?",
      choices: [
        "Start yelling insults across the court while blocking the doorway so the teasing group cannot leave",
        "Roll or walk calmly over to invite the kid inside with you, alert the front-desk rec staff with exact details, and stay beside him",
        "Keep shooting baskets and look away because it happened outside school property on a Saturday",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "During lunch, Mateo witnesses a peer dump juice near a classmate's notebook and whisper threats whenever the cafeteria monitor turns away; the classmate looks shaken. Applying the full In-Person Response Guide, what should Mateo do?",
      choices: [
        "Film a short clip of the spilled juice to post in the lunchroom group chat so peers judge what happened",
        "Confront the peer loudly across the cafeteria table and dare them to dump juice onto his own lunch tray",
        "Help the classmate move their gear, note the time and details, report to staff, and check in afterward",
      ],
      correct: 2,
      rubric: {
        what: "choosing safe non-escalating actions to document, report in-person bullying or harassment, and support a targeted peer",
        notYet:
          "Escalates physically, films humiliation to share, or ignores repeated harassment without alerting an adult or checking on the target.",
        partly:
          "Avoids fighting and alerts an adult, needing a cue to record specific incident details or offer safe peer support afterward.",
        yes: "Maintains physical safety, documents who/what/when/where/witnesses accurately, reports to staff, and supports the targeted peer effectively.",
      },
    },
  },

  "aivo.life.8.ride-familiar-route": {
    materials:
      "commute route card, live delay notice board, approved backup transit option sheet, and travel check-in message card",
    stimulus:
      "Route 14 Commute Card & Delay Backup Plan (Library -> Home)\n• Regular Trip: Board Route 14 at Library Plaza (Bay B) at 4:15 PM -> 18-min ride -> Exit Maple & 4th (4:33 PM).\n• Live Transit Alert: Route 14 delayed 25 minutes due to water-main repair -> New departure 4:40 PM (arrives Maple & 4th at 4:58 PM).\n• Approved Backup: Route 22 departs Bay C at 4:25 PM -> 15-min ride -> Exit Maple & 6th (4:40 PM), then 6-min lit flat sidewalk to Maple & 4th (4:46 PM).\n• Travel Supports: Verify official stop sign/app -> Confirm low-floor ramp if needed -> Message guardian updated ETA -> Wait inside the lit library lobby if waiting over 15 minutes.",
    teach:
      "Riding a familiar bus or train route more independently does not mean throwing away your travel supports—it means knowing how to adapt calmly when one predictable snag, like a service delay, pops up. Instead of guessing or boarding an unfamiliar bus blindly, check the official display board or transit app, compare the delayed arrival time against your pre-approved backup route, and confirm your stop and accessibility features before boarding. Always send your guardian or travel coach a quick update with your chosen route and revised arrival time so everyone stays coordinated without worry.",
    guided: {
      prompt:
        "At 4:12 PM at Library Plaza, Devon reads the Live Transit Alert above: Route 14 is delayed 25 minutes (new arrival 4:58 PM), while approved backup Route 22 departs Bay C at 4:25 PM and gets him to Maple & 4th at 4:46 PM. What is his sharpest next step?",
      choices: [
        "Board any random bus pulling into Bay A because every city bus eventually loops back near Maple Street",
        "Walk two miles home along an unfamiliar unlit highway shoulder without checking in with his guardian",
        "Confirm Route 22 at Bay C, message his guardian 'Taking approved backup Route 22—ETA 4:46 PM,' and board calmly",
      ],
      correct: 2,
      hint: "Compare the two arrival times on the Commute Card and remember the travel check-in rule before boarding the approved backup.",
    },
    practice: {
      prompt:
        "Maya rides familiar Green Line Train B from her after-school robotics lab; it normally leaves at 3:40 PM for a 22-minute ride. Today the station board announces a 14-minute delay, and she decides to stay on Train B in the lit station waiting area. What updated arrival time should she text her dad?",
      choices: [
        "4:02 PM",
        "4:16 PM",
        "3:54 PM",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each action during a familiar-route transit delay to whether it maintains safe independent travel or weakens your safety plan.",
      pairs: [
        ["Checking the official transit board and verifying the backup route number before boarding", "Maintains safe independent travel"],
        ["Texting your guardian your updated route and revised arrival time", "Maintains safe independent travel"],
        ["Boarding an unapproved route without knowing where its stops end", "Weakens your safety plan"],
        ["Standing outside alone in the dark when a lit library lobby is five steps away", "Weakens your safety plan"],
      ],
    },
    check: {
      prompt:
        "Why does fading adult travel support on a familiar route still include keeping a backup card and sending a delay check-in message?",
      choices: [
        "Because reliable backup tools and check-ins let you solve surprises independently while keeping your safety net intact",
        "Because transit drivers forbid eighth-grade riders from boarding buses unless an adult rides beside them",
        "Because transit apps only display real departure times after a student sends three separate phone calls",
      ],
      correct: 0,
    },
    reteach:
      "When a familiar route hits a delay, follow a calm four-beat habit: Read, Calculate, Choose, Message. Read the official board or app alert. Calculate your new arrival time (new departure plus ride time). Choose either waiting safely in a lit space for your regular route OR switching to a pre-approved backup route whose stop and ramp access you verified. Message your check-in contact with your updated ETA before moving.",
    transfer: {
      setting: "Saturday community art-museum rail trip",
      prompt:
        "Returning from a Saturday art workshop on a familiar light-rail route, Jordan hears an announcement that trains are skipping Oak Station for track work and letting riders off one stop earlier at Cedar Station, where a free marked accessible shuttle connects to Oak. What matches Jordan's travel plan?",
      choices: [
        "Exit at Cedar Station, confirm the official marked shuttle with the transit attendant, verify ramp access, and text his updated ETA home",
        "Stay on the train past Cedar Station hoping the operator changes their mind and reverses back to Oak",
        "Accept a ride from a stranger in the station parking lot who offers to drive passengers toward Oak for five dollars",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Priya uses a power wheelchair on her regular 5:05 PM bus home (20-minute ride, normally arriving 5:25 PM). A live alert shows a 20-minute delay (new departure 5:25 PM, arrival 5:45 PM). Her pre-approved backup shuttle leaves at 5:15 PM (18-minute ride plus a 5-minute lit sidewalk roll, arriving 5:38 PM). Which decision handles the delay safely?",
      choices: [
        "Skip checking whether the shuttle's lift works and leave without texting her guardian so she arrives early",
        "Verify the 5:15 PM backup shuttle has working ramp access, board calmly, and message her guardian with her 5:38 PM ETA",
        "Tell her guardian she will arrive at 5:25 PM anyway so nobody notices that the regular bus was delayed",
      ],
      correct: 1,
      rubric: {
        what: "handling a transit delay on a familiar route by verifying official alerts, calculating an updated ETA, using an approved backup or wait plan, and checking in",
        notYet:
          "Boards an unverified route, miscalculates arrival without checking official notices, or skips notifying a check-in contact during a delay.",
        partly:
          "Identifies the delay and selects a safe option, needing a prompt to compute the revised ETA or confirm accessibility and guardian check-in.",
        yes: "Reads official transit notices accurately, computes updated arrival time, uses an approved backup or safe wait space with needed supports, and updates a check-in contact.",
      },
    },
  },

  "aivo.life.8.rideshare-safety-check": {
    materials:
      "booked rideshare confirmation card, 4-point pre-entry verification checklist, and guardian trip-sharing cue card",
    stimulus:
      "Booked Rideshare Confirmation Screen (Guardian-Approved Trip)\n• Driver: Elena Morales (4.9 rating, verified profile photo)\n• Vehicle: Silver Honda Civic Hatchback\n• License Plate: 7KTR-418\n• Pickup Spot: Community Center East Entrance (well-lit awning)\nPre-Entry 4-Point Check:\n1. Match the license plate character by character.\n2. Match vehicle color, make, and model.\n3. Before entering, ask the driver 'Who are you picking up?' (never volunteer your name first) and check driver name/photo.\n4. Share live trip status with your guardian and sit in the back seat. If ANY detail mismatches, step back inside and cancel.",
    teach:
      "Getting into a booked rideshare or licensed taxi safely depends on verifying the vehicle *before* your hand ever touches the door handle. Busy pickup lanes often have two silver sedans arriving seconds apart—and opportunistic impostors sometimes call out common names hoping someone hops in distracted. Check the license plate letter by letter, confirm the car make and color, and always ask the driver to name who they are picking up rather than offering your own name first. If even one character on the plate or the driver's photo does not match your confirmation screen, stay outside, step back into a lit building, and cancel.",
    guided: {
      prompt:
        "Waiting under the Community Center awning with the Confirmation Screen above, Marcus sees a silver Honda Civic pull up. The driver rolls down the window smiling and says, 'Hop in—ready to go?' Marcus checks the rear plate and reads `7KRT-418` instead of `7KTR-418`. What must Marcus do?",
      choices: [
        "Do not open the door—step back under the lit entrance, verify whether his true ride is still approaching, or cancel and alert his guardian",
        "Climb into the back seat because the car model and color match and two swapped letters are probably just an app typo",
        "Tell the driver his full name and home street address through the window to see if the driver recognizes the destination",
      ],
      correct: 0,
      hint: "Look closely at Step 1 and the mismatch rule on the Confirmation Screen—transposed plate characters are a hard stop.",
    },
    practice: {
      prompt:
        "A silver Honda Civic with exact plate `7KTR-418` pulls to the curb and the driver matches Elena Morales's profile photo. Before getting in, what is the safest way for Sofia to verify the driver is picking up the right passenger?",
      choices: [
        "Say 'Hi, I'm Sofia Martinez going to Oak Street—are you my driver?' while climbing into the front passenger seat",
        "Skip speaking altogether and open the door immediately because matching a license plate eliminates every other check",
        "Ask 'Who is this ride for?' (aloud or via AAC/text display) and confirm the driver says her booked name before sitting in the back",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each rideshare or taxi pickup moment to whether it meets the 4-Point Safety Check or requires stopping and stepping back.",
      pairs: [
        ["Plate, silver Civic hatchback, driver photo, and driver naming rider all match", "Safe to enter back seat and share trip"],
        ["Driver's photo shows a different person than the app says is driving", "Stop—do not enter; step back indoors"],
        ["Unmarked car driver offers a 'cheaper cash ride' outside the station", "Stop—do not enter; step back indoors"],
        ["Sending live trip-tracking link to guardian as soon as the trip starts", "Safe to enter back seat and share trip"],
      ],
    },
    check: {
      prompt:
        "Why does Step 3 tell you to ask 'Who are you picking up?' instead of asking 'Are you Elena?' or announcing your own name first?",
      choices: [
        "Because rideshare apps erase the passenger's first name from the driver's screen once the car arrives",
        "Because making the driver state the booked rider's name proves they hold your real dispatch rather than just agreeing 'yes'",
        "Because asking the driver's name aloud violates rideshare privacy rules at community-center pickup zones",
      ],
      correct: 1,
    },
    reteach:
      "Lock the pre-entry check into four quick beats before opening any rideshare door: Plate -> Car -> Name -> Share. Match every single letter and digit on the plate, confirm color and body style, make the driver read *your* name from their booking screen, then share live trip status from the back seat. If anything feels off or fails to match, stepping back inside is always the smart, confident call—never worry about feeling impolite.",
    transfer: {
      setting: "Train station taxi stand",
      prompt:
        "After visiting his aunt by regional train, Noah's guardian instructs him to take a licensed city taxi from the official marked taxi stand. As Noah exits the doors, a man in a hoodie near an unmarked dark van whispers, 'Skip the line—I'll drive you for half price.' What should Noah do?",
      choices: [
        "Decline firmly, stay inside the lit official taxi queue with licensed numbered cabs, and share the cab number and live location with his guardian",
        "Accept the half-price ride in the unmarked van so he saves his guardian ten dollars on the trip home",
        "Ask the van driver to show his personal driver's license so Noah can judge for himself whether the van looks safe",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A rideshare booked by Jordan's parent lists Driver: Samira Chen, Blue Toyota Prius, Plate `4MXP-902`. A blue Toyota Prius stops with plate `4MXP-902`, yet a man leans out saying, 'Samira is my sister—I'm covering her shift today, hop in!' Which decision follows the verification standard?",
      choices: [
        "Get into the back seat anyway because the blue Prius and license plate `4MXP-902` both matched the app",
        "Ask the man to call Samira on speakerphone while Jordan climbs inside with his backpack to stay out of the rain",
        "Refuse the ride, step back inside the lit building, cancel/report the driver mismatch in the app, and contact his parent",
      ],
      correct: 2,
      rubric: {
        what: "verifying license plate, vehicle, and driver identity before entering a rideshare or taxi, sharing trip status, and refusing mismatched rides",
        notYet:
          "Enters a vehicle when the plate, car, or driver photo mismatches, volunteers personal name first, or accepts unmarked rides.",
        partly:
          "Checks the vehicle and license plate accurately, needing a prompt to have the driver confirm the rider's name or share live trip status.",
        yes: "Verifies plate, vehicle, and driver identity before entering, shares live trip status from the back seat, and steps back to cancel on any mismatch.",
      },
    },
  },

  "aivo.life.8.sign-up-program": {
    materials:
      "community program registration form, required-vs-optional field guide, scholarship/waiver sheet, and accommodation request card",
    stimulus:
      "City Parks & Rec — Fall Robotics & Maker Workshop Registration\n• Required Fields (*): Participant Name*, Age/Grade*, Preferred Contact Method*, Emergency Contact Name & Phone*, Session Choice (Tue 4–5:30 PM or Sat 10–11:30 AM)*, Fee or Waiver ($25 fee OR Free Youth Scholarship Waiver)*, Parent/Guardian Signature (under age 18)*.\n• Optional Fields: Access & Accommodation Notes (e.g., wheelchair workbench height, printed visual step cards, noise-dampening headphones), T-Shirt Size.\n• Red-Flag Fields (Never Required for a Rec Class): Social Security Number, bank PIN, or home alarm code.",
    teach:
      "Signing up for a community workshop, library class, or sports league is an everyday adult skill you can already lead with the right support. Before clicking submit or turning in a paper sheet, sort the form into three buckets: required basics (schedule fit, contact info, emergency contact, fee or scholarship waiver, and guardian signature under 18), helpful optional access notes that let instructors prepare the room for your success, and red-flag questions a local class has zero legitimate reason to ask. Preparing your calendar and emergency contact details ahead of time—and asking a guardian or staff member to review tricky lines—makes enrollment smooth and safe.",
    guided: {
      prompt:
        "Amara wants to join the Fall Robotics Workshop above, has band rehearsal every Tuesday until 5:00 PM, and works best with written visual step cards. Before asking her guardian to sign the form, which enrollment choices fit her real schedule and support needs?",
      choices: [
        "Pick the Tuesday 4–5:30 PM session anyway and skip filling in the Emergency Contact line to save space",
        "Select Saturday 10–11:30 AM, note 'printed visual step cards' in the optional access box, and prepare guardian signature and emergency info",
        "Leave the session choice blank so Parks & Rec staff randomly assign her to whichever day has extra chairs",
      ],
      correct: 1,
      hint: "Check her Tuesday conflict first, then see how the Optional Access box and Required Guardian/Emergency fields work together.",
    },
    practice: {
      prompt:
        "While registering online for a neighborhood teen coding camp, Leo clicks a link from an unofficial social post and lands on a form asking for his Social Security Number and his parent's debit-card PIN 'to verify local residency.' What should Leo do?",
      choices: [
        "Stop immediately without typing sensitive numbers, close the unofficial page, and verify the real registration site with a guardian",
        "Type in his parent's PIN while leaving the Social Security Number blank so he still saves a seat in the camp",
        "Enter made-up random digits for the PIN and submit the rest of his real address and phone number anyway",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each item on a community class registration form to its proper category before submitting.",
      pairs: [
        ["Emergency contact phone number and guardian signature for a minor", "Legitimate required field"],
        ["Requesting a wheelchair-height workbench or quiet headphones", "Helpful optional access note"],
        ["Asking for a student's Social Security Number or banking PIN", "Red-flag field — do not enter"],
        ["Choosing the Free Youth Scholarship Waiver when eligible", "Legitimate required fee option"],
      ],
    },
    check: {
      prompt:
        "Why is completing the optional Access & Accommodation box during registration helpful even though it is not marked with a required asterisk?",
      choices: [
        "Because leaving any optional box blank causes Parks & Rec computers to reject the entire application",
        "Because optional access boxes guarantee free transportation to and from every city workshop",
        "Because telling instructors what tools help you ahead of Day 1 gives them time to set up the space properly",
      ],
      correct: 2,
    },
    reteach:
      "Run a quick four-check scan on every community sign-up form: (1) Does the session date and time actually fit my calendar? (2) Are all required basics—contact, emergency info, fee or waiver, and guardian signature—ready? (3) Should I add an optional access note so Day 1 goes smoothly? (4) Are there any red-flag questions asking for SSNs or bank PINs that should never appear? Asking a guardian or staff helper to review one unclear line is part of smart enrollment.",
    transfer: {
      setting: "Public library summer audio-editing workshop",
      prompt:
        "Caleb wants to register for a free Saturday audio-editing series at the downtown library. The form has a required parent/guardian consent check for teens under 18, a required emergency number, and an optional question about assistive software. Caleb's family qualifies for no-cost registration, and Caleb uses closed captions and screen-reader shortcuts. What makes his registration complete?",
      choices: [
        "Type his own initials in the guardian consent box so he can finish the online form before his dad gets home",
        "Skip the emergency phone line since the workshop is held inside a public library building with staff",
        "Fill in his schedule-matched session and emergency number, add captions/screen-reader in the optional access box, and review/sign with his dad",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Nina uses a switch-accessible tablet to fill out a practice City Parks swim-and-fitness enrollment form. The form asks for required emergency contact info, fee/waiver choice, and guardian signature, plus an optional adaptive-entry request. Before submitting, she sees she skipped the emergency contact phone and did not check the fee waiver box. What completes her enrollment cleanly?",
      choices: [
        "Submit the incomplete form right away and hope the pool desk calls her school later to gather missing lines",
        "Add the emergency contact number, select her fee or scholarship waiver option, add her adaptive-entry note, and have her guardian sign",
        "Delete her adaptive-entry note to keep the page shorter while still leaving the fee waiver line unchecked",
      ],
      correct: 1,
      rubric: {
        what: "completing a community program registration accurately with schedule checks, needed access notes, guardian consent, and red-flag screening",
        notYet:
          "Submits forms with missing required fields or schedule clashes, skips guardian consent, or enters sensitive data into suspicious fields.",
        partly:
          "Completes basic name and session lines accurately, needing a prompt to check optional access supports, fee waivers, or red-flag fields.",
        yes: "Prepares schedule and required fields completely, uses optional access and waiver options wisely, screens out red-flag asks, and secures guardian review.",
      },
    },
  },

  "aivo.life.8.spot-spending-traps": {
    materials:
      "three-offer digital fine-print comparison sheet, calculator, calendar cancellation-reminder card, and consumer math worksheet",
    stimulus:
      "Three Sample Digital Offers — Fine Print Comparison\n• Offer A (Study Beats App): '7-Day FREE Trial!' -> Fine print: Payment card required today; auto-renews at $11.99/month unless canceled at least 24 hours before Day 7.\n• Offer B (Strategy Game Bundle): 'Starter Pack ONLY $2.99 (80% OFF!)' -> Fine print: Gives 150 gems; arena upgrade needs 600 gems (4 packs = $11.96) plus a $4.99/week VIP Pass pre-checked ON by default.\n• Offer C (Design Student Plan): '$4.50/month*' -> Fine print: Billed annually as one upfront charge of $54.00; early cancellation fee $15.00.",
    teach:
      "Digital offers are engineered to make the headline number look tiny while burying the real cost inside auto-renewals, pre-checked weekly passes, and annual billing locks. Before clicking 'Start Free Trial' or '80% Off,' train your eyes to hunt for four hidden clues: when the trial converts to a paid charge, how often billing repeats (weekly vs. monthly vs. one upfront annual lump sum), whether add-on passes are pre-checked by default, and what exact cancellation deadline stops the next bill. Doing thirty seconds of consumer math protects your budget from sneaky charges that quietly drain an account month after month.",
    guided: {
      prompt:
        "Inspect Offer A (Study Beats App) in the comparison sheet above. Suppose a student signs up for the '7-Day Free Trial' on October 1, forgets to cancel, and does not notice the charge until 4 full billing months have passed. How much did that 'free' trial actually charge?",
      choices: [
        "$11.99 total because free trials are only allowed to bill a single one-time month after Day 7",
        "$24.00 total because half of every monthly subscription is refunded when an app is not opened",
        "$47.96 total because four auto-renewed months at $11.99 each add up quietly after the trial ends",
      ],
      correct: 2,
      hint: "Multiply Offer A's monthly auto-renewal rate ($11.99) by all 4 uncancelled billing months.",
    },
    practice: {
      prompt:
        "A photo-editing app advertises 'First Month Only $1.00!' with fine print stating 'Auto-renews at $9.50/month until canceled.' If Elena keeps the subscription for 6 total months (Month 1 plus 5 regular months), what total amount will she pay?",
      choices: [
        "$48.50",
        "$57.00",
        "$10.50",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each digital offer feature to the specific spending trap it creates for an unwary buyer.",
      pairs: [
        ["'Free 7-day trial' requiring a debit card with silent monthly auto-billing", "Auto-renewing free trial trap"],
        ["$4.99/week VIP toggle pre-checked inside a $2.99 game bundle checkout", "Default add-on / in-app recurring charge"],
        ["Headline '$4.50/month*' billed as $54.00 upfront with a $15 cancel fee", "Upfront annual lock-in trap"],
        ["Selling 150 gems per pack when the actual upgrade requires 600 gems", "Currency-split in-app buy trap"],
      ],
    },
    check: {
      prompt:
        "Look at Offer B (Strategy Game Bundle) on the comparison sheet. If someone buys the 4 packs needed to reach 600 gems ($11.96) and fails to uncheck the default $4.99/week VIP Pass for 2 weeks ($9.98), what is their true total spend?",
      choices: [
        "$7.98 because only the first starter pack and one week of the VIP pass count toward the bill",
        "$21.94 because $11.96 for four gem packs plus $9.98 for two weeks of the pre-checked pass combine",
        "$14.95 because the 80% discount automatically cancels any recurring VIP pass after Day 1",
      ],
      correct: 1,
    },
    reteach:
      "Never trust the boldest font on a checkout screen—always read the smallest line directly beneath the price button. Ask three concrete money questions: (1) What is the *real* total over 1 month or 1 year? (2) Are any weekly passes or extra bundles pre-checked? (3) How and by what date must I cancel—and did I set a calendar alert three days early before asking a guardian for payment approval?",
    transfer: {
      setting: "Choosing a cloud-storage upgrade",
      prompt:
        "For his video-editing club files, Tariq considers a cloud app offering a 'Free 14-Day Trial, then $7.99/month billed automatically unless canceled 48 hours before trial end.' He only needs extra storage for a 10-day school project. What safeguards his budget if his guardian approves the trial?",
      choices: [
        "Wait until Day 14 at 11:00 PM to look for the cancel button inside the app's help center",
        "Set a Day 10 calendar reminder (4 days early), verify exact cancellation steps upfront, and confirm the cancellation email",
        "Delete the app icon from his phone home screen on Day 10 because uninstalling always cancels billing",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Maya compares two coding-sandbox subscriptions for a 4-week summer workshop: Plan 1 advertises '$3.99/week (auto-billed every 7 days)' while Plan 2 lists '$12.00 for 1 month (manual renewal, no auto-charge).' Comparing true 4-week cost and trap risk, which analysis is accurate?",
      choices: [
        "Plan 2 saves $3.96 over 4 weeks ($12.00 vs. $15.96 for Plan 1) and eliminates surprise auto-renewal charges afterward",
        "Plan 1 is cheaper over 4 weeks because $3.99 looks much smaller than $12.00 on the pricing banner",
        "Both plans cost the exact same amount over 4 weeks, so auto-renewal settings make zero difference to her budget",
      ],
      correct: 0,
      rubric: {
        what: "spotting auto-renewals, pre-checked add-ons, upfront annual locks, and in-app currency traps and calculating true total cost",
        notYet:
          "Judges digital offers strictly by headline trial or weekly price without checking fine-print renewal terms or multi-period totals.",
        partly:
          "Spots an auto-renewing trial or add-on box, needing a prompt to compute true multi-week cost or plan an early cancellation step.",
        yes: "Identifies hidden renewal, add-on, and lock-in traps accurately, calculates true multi-period charges, and plans concrete cancellation safeguards.",
      },
    },
  },

  "aivo.life.8.strengths-supports-profile": {
    materials:
      "personal work-profile worksheet, strength-to-tool matching chart, and workplace accommodation phrasing guide",
    stimulus:
      "Personal Work & High-School Transition Profile Template\n• Section 1 — Work Strengths: What I deliver reliably (e.g., careful visual inspection, spreadsheet sorting, warm customer greeting via AAC or speech, steady assembly accuracy).\n• Section 2 — Friction Points: Workplace conditions that drain focus or block access (e.g., long strings of spoken-only directions, standing-only counters, sudden unannounced task swaps).\n• Section 3 — Matched Supports & Accommodations: Practical tools that remove friction without lowering standards (e.g., written/visual step cards, seated height-adjustable desk, noise-reducing ear protection, 5-minute heads-up before switches).\n• Section 4 — Workplace Statement: Pair the support with the work outcome ('With written step cards at my station, I finish inventory checks accurately without repeated reminders.').",
    teach:
      "Understanding how you work best is not a list of excuses—it is a professional user manual that helps you shine in high school, volunteer placements, and future jobs. A complete work profile connects three concrete pieces: the genuine strengths you bring to a team, the specific environmental or task friction points that slow you down, and the practical tools or accommodations that remove that friction while meeting the job's real standards. When you link each support directly to the strong work output it unlocks, supervisors immediately see how setting up the right conditions benefits the entire workplace.",
    guided: {
      prompt:
        "Review the Personal Work Profile Template above. Devon excels at accurate library shelving and barcode scanning, yet loses track when a supervisor rattles off five multi-step tasks rapidly aloud without writing them down. Which matched accommodation and workplace statement fits Sections 3 and 4?",
      choices: [
        "Request a short written or digital task checklist at shift start so he can complete all five shelving steps accurately and independently",
        "Ask the library supervisor to eliminate all shelving duties from his job description because spoken directions feel stressful",
        "Say nothing about checklists and guess the last three steps every shift hoping nobody inspects the shelves afterward",
      ],
      correct: 0,
      hint: "Look at Section 3 and Section 4—pick a practical tool that removes spoken-only memory friction while keeping full job quality.",
    },
    practice: {
      prompt:
        "Aisha is building her transition work profile for a summer community-garden market stand. Her strengths are friendly customer greetings (using her AAC quick-board) and accurate produce weighing, while standing for two hours straight causes painful leg fatigue. Which support connects her strength to a realistic workplace condition?",
      choices: [
        "Skip working any customer-facing market shifts forever because outdoor booths never allow seating",
        "Request a sturdy stool behind the weighing table so she can stay comfortable and keep greeting and weighing produce accurately all shift",
        "Ask a coworker to weigh every customer's produce for her while she sits in the back storage van away from the stand",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each workplace friction point to the practical accommodation that removes the barrier while preserving the job's standard.",
      pairs: [
        ["Long strings of rapid spoken-only shift directions", "Written or visual step checklist at the station"],
        ["High background machinery hum during sorting tasks", "Approved noise-dampening ear protection"],
        ["Counter height unreachable from a seated wheelchair position", "Height-adjustable table or lowered prep surface"],
        ["Abrupt mid-shift task switches causing disorientation", "Brief 5-minute heads-up and transition cue"],
      ],
    },
    check: {
      prompt:
        "Why does Section 4 advise pairing every accommodation request with the positive work outcome it supports?",
      choices: [
        "Because employers are legally prohibited from providing checklists unless a student writes a five-page essay",
        "Because naming a positive outcome proves you no longer need any tools after your first week on the job",
        "Because linking the tool to reliable job quality shows supervisors the support helps you deliver strong results",
      ],
      correct: 2,
    },
    reteach:
      "Build your work profile using one steady bridge sentence: 'I bring [strength]; when [friction point] happens, [practical support] helps me deliver [work outcome].' Keep the focus squarely on practical tools—checklists, seated stations, AAC presets, captions, or visual timers—that remove barriers without dropping the core quality of the role.",
    transfer: {
      setting: "Summer youth-camp supply onboarding",
      prompt:
        "On Day 1 of onboarding as a camp craft-room assistant, Leo shares his one-page work profile with the camp director. Leo is great at sorting art supplies and spotting missing scissors, and he focuses much better when noisy craft bins are organized during the quiet 15 minutes before campers arrive. How should he voice this?",
      choices: [
        "Ask if he can prep and inventory craft bins during the quiet 15 minutes before campers enter so every table starts completely stocked",
        "Tell the director he hates loud kids and refuses to enter the craft room anytime campers are inside the building",
        "Hide his work profile inside his backpack and leave the craft room unannounced whenever the volume rises",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "During an eighth-grade vocational transition review, Elena prepares a concise work profile for an office-helper placement. She catches typos reliably and formats spreadsheets cleanly, struggles with harsh overhead fluorescent flicker, and uses typed/AAC replies for quick check-ins. Which profile summary is complete and workplace-ready?",
      choices: [
        "I am solid at computer work, so please excuse me from supervisor check-ins and remove all project deadlines",
        "Overhead office lighting bothers my eyes, so I should skip applying for any office or spreadsheet roles altogether",
        "Strengths: proofreading and spreadsheets; Supports: anti-glare lamp and text/AAC check-ins for accurate work",
      ],
      correct: 2,
      rubric: {
        what: "building a personal work profile that connects real strengths, environmental friction points, and practical accommodations to work outcomes",
        notYet:
          "Lists only barriers without strengths, omits matched supports, or requests removing core job responsibilities instead of practical tools.",
        partly:
          "Names genuine strengths and one helpful support, needing a prompt to connect the accommodation directly to a concrete work outcome.",
        yes: "Clearly pairs strengths, friction points, and realistic workplace accommodations in a professional statement linked to strong work results.",
      },
    },
  },

  "aivo.life.8.track-household-supplies": {
    materials:
      "weekly household supply inventory sheet, shopping-cycle calendar, reorder-point chart, and shared kitchen shopping list",
    stimulus:
      "Weekly Household Supply Inventory Sheet (Next Grocery Trip: Saturday, 4 Days Away; Trip After That: 11 Days Away)\n• Dish Soap: 3/4 bottle left | Typical use: ~1/4 bottle/week (lasts ~3 weeks) | Reorder point: 1/4 bottle -> Hold\n• Toilet Paper: 3 rolls left | Typical use: 1 roll every 2 days (lasts ~6 days) | Reorder point: 4 rolls -> ADD to Saturday's list\n• Laundry Detergent: 2 capfuls left | Typical use: 3 loads/week (<1 week left) | Reorder point: 6 capfuls -> ADD to Saturday's list\n• Paper Towels: 5 unopened rolls | Typical use: 1 roll/week (lasts ~5 weeks) | Reorder point: 2 rolls -> Hold\nRule: Add any essential to the UPCOMING list whenever remaining stock will run out before the FOLLOWING shopping trip.",
    teach:
      "Running out of soap, toilet paper, or laundry detergent mid-week turns an ordinary evening into an unnecessary emergency trip—and overbuying items you still have five weeks of wastes shelf space and grocery money. Smart household tracking compares two simple facts: how much stock sits on the shelf today and how many days it lasts at your household's normal usage pace. Whenever an item will not stretch all the way to the shopping trip *after* the upcoming one, add it to the upcoming list now so refills arrive smoothly before anything hits zero.",
    guided: {
      prompt:
        "Check the Household Supply Inventory Sheet above (Saturday's trip is 4 days away; the following trip is 11 days away). Toilet paper currently has 3 rolls left, which will last about 6 days. Why does toilet paper belong on Saturday's list even though it will not run out before Saturday?",
      choices: [
        "Because households should always buy an extra pack of toilet paper on every single grocery visit regardless of stock",
        "Because 6 days of stock runs out 5 days before the following trip in 11 days, leaving the house empty mid-week",
        "Because 3 remaining rolls will run out in 2 days, which is before Saturday's grocery trip even arrives",
      ],
      correct: 1,
      hint: "Compare the 6 days of remaining supply against the 11-day gap to the trip AFTER Saturday.",
    },
    practice: {
      prompt:
        "A household shops every Sunday (a 7-day cycle). On Sunday morning before leaving for the store, Marcus checks the cabinet: 5 dishwasher pods left (household runs 1 load daily), 2 full refill bottles of hand soap (~60 days left), and 4 unopened sponges (~8 weeks left). Which item belongs on today's shopping list?",
      choices: [
        "Hand soap refill bottles because two bottles never last through one seven-day shopping cycle",
        "Unopened sponges because buying extra sponges early prevents dishwasher pods from running low",
        "Dishwasher pods because 5 daily pods will run out two days before next Sunday's shopping trip",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each household inventory check (next grocery trip in 3 days; following trip in 10 days) to whether the item belongs on the upcoming list or can wait.",
      pairs: [
        ["Laundry detergent with 2 loads left (household washes 4 loads/week)", "Add to upcoming shopping list"],
        ["Bar soap with 6 unopened bars left (lasts ~8 weeks)", "Hold — sufficient stock"],
        ["Trash bags with 4 bags left (household uses 1 bag every 2 days = 8 days)", "Add to upcoming shopping list"],
        ["Dish soap with 4/5 of a large bottle remaining (lasts ~4 weeks)", "Hold — sufficient stock"],
      ],
    },
    check: {
      prompt:
        "Why is setting a reorder point—such as adding detergent when 6 capfuls remain instead of waiting for an empty jug—more reliable for household routines?",
      choices: [
        "Because reordering before zero gives a buffer covering the full gap between scheduled shopping trips",
        "Because grocery stores give a fifty-percent discount only when shoppers bring an almost-empty bottle",
        "Because laundry detergent loses its cleaning ability once fewer than ten capfuls remain in the bottle",
      ],
      correct: 0,
    },
    reteach:
      "Use the 'Two-Trip Window' test whenever you check bathroom, kitchen, or laundry shelves once a week: ask 'Will what is left right now last past the trip *after* this one?' Multiply remaining units by days per unit (or compare directly to weekly use). If it falls short of the second trip, write or tap it onto the shared shopping list immediately while you are still standing by the shelf.",
    transfer: {
      setting: "School robotics club supply closet",
      prompt:
        "As supply manager for the eighth-grade robotics lab, Hannah places one supply order on the 1st of each month (30 days between orders). On May 1, the bin holds 18 pairs of protective nitrile gloves and the club uses 6 pairs per week (so 18 pairs lasts 3 weeks, or 21 days). What should Hannah decide on May 1?",
      choices: [
        "Hold off until June 1 because 18 pairs sitting in the bin looks nearly half full at a quick glance",
        "Ask team members to stop wearing protective gloves during the last two weeks of May to stretch the box",
        "Add nitrile gloves to the May 1 order because 21 days of stock will run out 9 days before the June 1 order",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Two siblings shop every other Saturday (every 14 days). Right before Saturday's trip, their supply log shows: Bath Soap = 3 bars (1 bar lasts 10 days -> 30 days), Laundry Pods = 10 pods (household uses 6 pods/week -> needs 12 pods for 14 days), Paper Napkins = 2 full packs (lasts 6 weeks). Which refill choice fits the log accurately?",
      choices: [
        "Add bath soap and paper napkins now while holding off on laundry pods until the next trip in 14 days",
        "Add laundry pods to Saturday's list because 10 pods fall short of the 12 pods needed for the 14-day cycle, and hold the other two",
        "Skip adding any of the three items because every container still holds at least two units on Saturday morning",
      ],
      correct: 1,
      rubric: {
        what: "evaluating household supply levels against usage pace and shopping-trip intervals to add refills before items run out",
        notYet:
          "Waits until containers hit zero before listing refills, or adds already well-stocked items without checking usage pace.",
        partly:
          "Spots nearly empty items accurately, needing a prompt to check whether mid-level stock lasts across the full two-trip window.",
        yes: "Compares current stock and usage pace against the shopping cycle accurately, adding needed refills ahead of depletion while holding well-stocked items.",
      },
    },
  },
};
