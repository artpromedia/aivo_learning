/**
 * Wave 4 Grades 9–10 Life Skills lessons (`life-g9-10`, Compass).
 *
 * Covers all 40 Grades 9–10 life-skills standards (20 Grade 9 + 20 Grade 10)
 * across money and consumer math, daily living, safety, digital life,
 * self-advocacy, community access, and vocational skills. Every lesson
 * delivers a full 7-phase instructional loop in a young-adult-respectful
 * high-school voice, anchored by a concrete shared reference artifact
 * (`stimulus`), honoring speech, AAC, typing, printed cards, switch scan,
 * and mobility adaptations, with verified calculations, balanced choices,
 * and observable criterion rubrics.
 */

export const lessons = {
  // ===========================================================================
  // GRADE 9 LIFE SKILLS (20 skills)
  // ===========================================================================

  "aivo.life.9.adjust-budget-change": {
    materials:
      "monthly budget worksheet, calculator, color-coded fixed-versus-flexible category cards, and price-change log",
    stimulus:
      "Monthly Student Budget Worksheet (Total Net Income: $360.00)\n• Fixed Obligations ($200.00): Transit Pass $55.00 | Phone Plan $35.00 | Household Food Share $110.00\n• Planned Savings ($40.00): Emergency Savings Transfer $40.00\n• Flexible Spending ($120.00): Eating Out $45.00 | Streaming & Apps $25.00 | Hobbies & Gear $50.00\n• Rebalancing Rule: Total expenses plus savings must never exceed $360.00; adjust flexible lines before touching fixed bills or savings.",
    teach:
      "A monthly budget works like a living plan rather than a fixed poster, because real prices for transit passes, phone plans, and groceries shift over time. When one required expense increases, start by calculating the exact dollar rise so you know the exact gap you must close. Protect fixed obligations first so you avoid late fees or lost service, and keep your emergency savings transfer intact whenever possible. Then trim that exact dollar amount from one or more flexible spending categories—such as dining out, subscriptions, or hobbies—and add every line back up to verify that the revised budget still balances within your net income.",
    guided: {
      prompt:
        "Using the Monthly Student Budget Worksheet, the local transit pass increases from $55.00 to $70.00 next month, while net income stays $360.00. Which adjustment balances the budget while protecting fixed bills and planned savings?",
      choices: [
        "Trim Eating Out from $45.00 to $30.00 to cover the exact $15.00 transit rise",
        "Skip the $35.00 phone payment next month so the other categories stay unchanged",
        "Raise total planned spending to $375.00 and hope an extra shift appears later",
      ],
      correct: 0,
      hint: "Find the dollar difference between $70.00 and $55.00, then subtract that exact amount from a flexible category.",
    },
    practice: {
      prompt:
        "On the same $360.00 budget, Nadia's mobile phone plan jumps from $35.00 to $47.00 per month. She keeps her $40.00 savings transfer untouched. Which revision offsets the $12.00 increase accurately?",
      choices: [
        "Drop the Household Food Share to $98.00 while keeping all flexible categories full",
        "Lower Streaming & Apps from $25.00 to $13.00 so total outlays stay at $360.00",
        "Remove $20.00 from Emergency Savings and leave Streaming & Apps at $25.00",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Classify each monthly budget item by whether it is a fixed obligation, planned savings, or a flexible category you can trim first.",
      pairs: [
        ["Monthly transit pass required for school and work", "Fixed obligation"],
        ["Automatic transfer into an emergency reserve fund", "Planned savings"],
        ["Weekend takeout meals and coffee shop stops", "Flexible category"],
        ["Video streaming subscriptions and gaming add-ons", "Flexible category"],
      ],
    },
    check: {
      prompt:
        "Why does the rebalancing rule advise cutting flexible spending before reducing a fixed bill when one monthly expense rises?",
      choices: [
        "Because flexible spending categories are legally required to equal zero each month",
        "Because fixed bills automatically shrink whenever a subscription gets canceled",
        "Because unpaid fixed bills trigger late fees or shutoffs, whereas flexible items adjust without penalty",
      ],
      correct: 2,
    },
    reteach:
      "When a bill increases, walk through three steady steps with a calculator or visual table. First, subtract the old price from the new price to name the exact dollar gap. Second, scan your flexible categories—takeout, streaming, hobbies—to decide where you can reduce spending by that same dollar total, either from one line or split across two lines. Third, add all fixed bills, savings, and revised flexible lines together so you confirm the sum still equals your monthly net income.",
    transfer: {
      setting: "Shared apartment planning workshop",
      prompt:
        "During a transition seminar, Trevor models a roommate budget where his monthly internet share climbs from $28.00 to $44.00. His flexible lines include $40.00 for snacks and $32.00 for hobby supplies. Which split absorbs the full price jump without touching rent or utilities?",
      choices: [
        "Reduce snacks by $10.00 to $30.00 and hobby supplies by $6.00 to $26.00",
        "Reduce snacks by $8.00 to $32.00 and leave hobby supplies untouched at $32.00",
        "Add $16.00 to the rent line and keep both flexible categories at their current totals",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "On the $360.00 Monthly Student Budget Worksheet, the Household Food Share increases from $110.00 to $134.00. You want to keep your $40.00 savings transfer and all fixed bills intact while spreading the reduction across two flexible categories. Which revised pair keeps the budget balanced at $360.00?",
      choices: [
        "Cut Eating Out to $35.00 and Hobbies & Gear to $40.00 for $20.00 in reductions",
        "Cut Eating Out to $31.00 and Hobbies & Gear to $40.00 for $24.00 in reductions",
        "Cut Streaming & Apps to $15.00 and Hobbies & Gear to $42.00 for $18.00 in reductions",
      ],
      correct: 1,
      rubric: {
        what: "recalculating a monthly budget by absorbing a price increase through flexible spending reductions",
        notYet:
          "Leaves the revised budget above net income, skips a fixed bill, or miscalculates the dollar increase.",
        partly:
          "Identifies the dollar price increase accurately and selects flexible categories, needing a prompt to verify the new total.",
        yes: "Calculates the exact increase, trims flexible categories to match without disrupting fixed obligations, and confirms the balanced total.",
      },
    },
  },

  "aivo.life.9.ask-help-public": {
    materials:
      "three-part public request card, sample café receipt, store aisle directory, and speech, phone-text, or AAC phrasing deck",
    stimulus:
      "Three-Part Public Help Request Formula\n1. Polite Opener (Spoken, Typed, or AAC Display): \"Excuse me, could you help me with something?\"\n2. Exact Mismatch or Obstacle: State the specific fact (\"My receipt shows iced tea without lemon, and this cup has lemonade\" or \"I am looking for the oat milk on the top shelf\").\n3. Clear Action Needed: Name the concrete fix (\"Could we swap this for plain iced tea?\" or \"Could you hand down one carton, please?\").",
    teach:
      "Asking for help in public places is an everyday adult skill that works smoothly when you give the worker clear, usable facts instead of vague hints. Whether you speak aloud, show a typed screen on your phone, hand over a receipt, or use an AAC device, a three-part request saves back-and-forth guessing. Start with a brief courteous opener to get attention, describe the exact mismatch or physical barrier—such as an item stored above wheelchair reach or a wrong sandwich on your order—and end by naming the specific action that solves it. Keeping your tone calm and factual helps staff resolve the issue right away.",
    guided: {
      prompt:
        "Devon orders a turkey wrap without mustard at a busy lunch counter, checks the wrapper before leaving, and sees heavy mustard inside. Using the Three-Part Public Help Request Formula, what should Devon say or show via AAC at the counter?",
      choices: [
        "Hold up the bag silently across the room and wait for a worker to notice",
        "Tell the cashier the kitchen always ruins lunches and walk straight outside",
        "Say excuse me, show the receipt for no mustard, and ask to swap it for a plain turkey wrap",
      ],
      correct: 2,
      hint: "Include a polite opener, point out the exact mismatch with the receipt, and ask for the specific replacement.",
    },
    practice: {
      prompt:
        "While shopping in a grocery store, Maya uses a power wheelchair and needs a box of whole-grain pasta stacked on the very top shelf. She rolls up to an employee stocking nearby. Which request gives the clearest help cue?",
      choices: [
        "Excuse me, could you please hand down one box of whole-grain rotini from that top shelf?",
        "This grocery aisle is arranged terribly and nobody can ever find anything in here.",
        "Hi there, I am looking for dinner ingredients somewhere near the dry goods aisle.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each public-setting situation to the specific factual detail that makes a help request immediately actionable.",
      pairs: [
        ["Wrong beverage served at a café counter", "Show receipt and name the drink ordered versus received"],
        ["Cereal box stored beyond standing or seated reach", "Point to exact shelf and brand needed"],
        ["Searching for the youth transit pass window inside a station", "Ask for the exact booth number or hallway direction"],
        ["Library printer jam after swiping a student print card", "Report printer station number and job name"],
      ],
    },
    check: {
      prompt:
        "Why does naming the exact mismatch and desired fix work better than saying only \"There is a problem with my order\" at a public counter?",
      choices: [
        "Because store policies ban customers from asking follow-up questions at a register",
        "Because staff can verify the fact immediately and deliver the right fix without guessing",
        "Because workers only respond when a customer speaks loudly across the lobby",
      ],
      correct: 1,
    },
    reteach:
      "Picture a public help request like handing someone a clear map with three landmarks: Attention, Fact, Fix. First get the worker's attention politely using voice, a wave, a phone note, or an AAC chime. Next state the single observable fact—what is missing, swapped, unreachable, or hard to locate. Finally name the exact action you want, such as a replacement item, directions to an elevator, or help reaching a top shelf.",
    transfer: {
      setting: "Regional bus terminal",
      prompt:
        "Inside a crowded transit hub, Leo's printed route card lists Bay 14 for Bus 22, yet overhead signs stop at Bay 12. He approaches the information desk with his typed note ready. Which question follows the three-part model best?",
      choices: [
        "Tell the clerk that bus stations never post sensible signs for new riders",
        "Ask where all the northbound regional buses normally park during weekday afternoons",
        "Say excuse me, note that signs end at Bay 12, and ask for directions to Bay 14 for Bus 22",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Samira types her requests on a tablet and receives a hot chocolate instead of the decaf coffee printed on her café receipt. Which message on her tablet screen demonstrates a complete, respectful public help request?",
      choices: [
        "Excuse me, my receipt shows a medium decaf coffee, and this cup has hot chocolate—could we exchange it?",
        "This is not what I wanted at all, and I have been standing near the pickup bar for several minutes.",
        "Hello, could you check all the drinks lined up on the counter because one might belong to me?",
      ],
      correct: 0,
      rubric: {
        what: "formulating a clear, polite public help request naming the obstacle or mismatch and requested action",
        notYet:
          "Leaves out the specific mismatch or needed action, or expresses frustration without stating how staff can help.",
        partly:
          "Identifies the issue politely using speech, text, or AAC, needing a cue to state the exact fix or detail clearly.",
        yes: "Uses a calm opener, names the exact mismatch or obstacle, and states a concrete action via speech, text, or AAC.",
      },
    },
  },

  "aivo.life.9.banking-app-practice": {
    materials:
      "practice mobile banking ledger screen, transfer confirmation worksheet, calculator, and account-check checklist",
    stimulus:
      "Practice Student Banking App — Account Overview (Oct 14)\n• Checking Account (****4182): Current Balance $245.50 | Pending Debit: -$18.25 (Corner Market) | Available Balance: $227.25\n• Savings Account (****8804): Balance $160.00\n• Recent Posted Activity: Oct 12 Direct Deposit +$142.00 | Oct 13 Metro Transit Pass -$32.00\n• Transfer Verification Rule: Always check From/To accounts, confirm the dollar amount against Available Balance, and verify both ending balances.",
    teach:
      "A banking app puts your checking and savings records in your pocket, yet reading the screen carefully prevents costly overdrafts and misdirected transfers. Start by noticing the difference between Current Balance and Available Balance: a pending debit shows a purchase you already made that has not finished clearing, so Available Balance is the true amount safe to spend or move. Before confirming an internal transfer, check three items—the From account, the To account, and the exact dollar amount. Afterward, inspect the confirmation receipt and verify that checking dropped and savings rose by the exact amount you intended.",
    guided: {
      prompt:
        "Using the Practice Student Banking App overview, Checking shows $227.25 available and Savings holds $160.00. If you transfer $35.00 from Checking (****4182) to Savings (****8804), what should both balances display once the transfer posts?",
      choices: [
        "Checking available $262.25 and Savings $125.00 after the transfer clears",
        "Checking available $192.25 and Savings $195.00 after the transfer clears",
        "Checking available $210.50 and Savings $195.00 after the transfer clears",
      ],
      correct: 1,
      hint: "Subtract $35.00 from Checking's Available Balance ($227.25) and add $35.00 to Savings ($160.00).",
    },
    practice: {
      prompt:
        "On the Oct 14 overview, Checking lists Current Balance $245.50, Pending Debit -$18.25 at Corner Market, and Available Balance $227.25. Why must you base any transfer on $227.25 instead of $245.50?",
      choices: [
        "Because banking apps automatically erase pending grocery charges at midnight",
        "Because the bank holds $18.25 permanently as a monthly student checking fee",
        "Because the $18.25 purchase is already authorized and spending that money risks an overdraft",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each banking app term or line item to what it tells you about your accounts.",
      pairs: [
        ["Pending debit (-$18.25)", "Authorized purchase waiting to finish clearing checking"],
        ["Available balance ($227.25)", "Amount currently safe to spend or transfer out"],
        ["Direct deposit (+$142.00)", "Posted paycheck earnings added to checking"],
        ["Transfer confirmation screen", "Record showing From account, To account, and amount moved"],
      ],
    },
    check: {
      prompt:
        "After trying to save $25.00 from his paycheck, Caleb looks at his updated app balances and sees Checking went UP by $25.00 while Savings went DOWN by $25.00. What happened on the transfer form?",
      choices: [
        "He reversed the From and To fields, selecting Savings as From and Checking as To",
        "The bank doubled his paycheck deposit and placed a temporary hold on Savings",
        "His Corner Market pending purchase reversed into his Checking account automatically",
      ],
      correct: 0,
    },
    reteach:
      "Think of an in-app transfer as moving cash between two labeled envelopes—one marked Checking (Spend) and one marked Savings (Keep). Always look at Available Balance in Checking first so pending card purchases are already set aside. On the transfer screen, read the arrow aloud or silently: FROM Checking -> TO Savings, check the digits twice, tap Confirm, and verify that Checking went down and Savings went up by that exact figure.",
    transfer: {
      setting: "Payday savings routine",
      prompt:
        "On Friday morning, Priya's checking account holds $64.60 available before her $118.40 part-time direct deposit posts, and her savings holds $95.00. Once the deposit clears, she moves $40.00 from Checking to Savings. What verified balances should appear?",
      choices: [
        "Checking $183.00 and Savings $55.00 after the payday transfer posts",
        "Checking $143.00 and Savings $135.00 after the payday transfer posts",
        "Checking $143.00 and Savings $95.00 after the payday transfer posts",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A student's Checking account shows Current Balance $154.00, Pending Debit -$24.00, and Available Balance $130.00, while Savings holds $210.00. To keep at least $100.00 available in Checking after moving money to Savings, what is the largest safe transfer and resulting Savings total?",
      choices: [
        "Transfer $54.00 so Checking stays at $100.00 current and Savings reaches $264.00",
        "Transfer $24.00 so the pending charge clears and Savings reaches $234.00",
        "Transfer $30.00 so Checking keeps $100.00 available and Savings reaches $240.00",
      ],
      correct: 2,
      rubric: {
        what: "reading pending and available balances and verifying checking-to-savings transfers in a banking app",
        notYet:
          "Uses Current Balance instead of Available Balance or reverses the direction of the transfer between accounts.",
        partly:
          "Computes one account's ending balance accurately, needing a reminder to factor in pending debits or verify both accounts.",
        yes: "Uses Available Balance, verifies From/To direction, and accurately calculates ending balances for both Checking and Savings.",
      },
    },
  },

  "aivo.life.9.carry-emergency-card": {
    materials:
      "laminated wallet emergency card template, phone Medical ID setup guide, privacy checklist, and contact-update calendar",
    stimulus:
      "Emergency Information Card — Standard Safe Layout\n• Include (Front): Full Name | Two ICE (In Case of Emergency) Contacts with phone numbers | Key Medical Conditions & Allergies (e.g., severe peanut allergy, asthma) | Current Daily/Rescue Medications & Dosages | Communication Access Note (e.g., \"Uses AAC tablet; allow extra time to type\").\n• Leave OFF the Card: Social Security Number, bank PINs, house door codes, account passwords, and debit card numbers.\n• Where to Keep: Wallet card slot plus smartphone lock-screen Medical ID; update whenever contacts or medications change.",
    teach:
      "An up-to-date emergency card speaks for you if you are injured, disoriented, or unable to communicate during a medical or transit emergency. First responders, school nurses, and clinic staff need fast facts—who to call, what allergies or health conditions could affect treatment, what medications you take, and how you communicate best, such as using an AAC device, captions, or sign language. Just as critical is protecting your identity: leave Social Security numbers, passwords, door codes, and bank PINs completely off a wallet card so a lost wallet never turns into identity theft. Review the card every few months or whenever a prescription or phone number changes.",
    guided: {
      prompt:
        "Elena is filling out a laminated emergency card to carry in her backpack wallet and mirror on her phone's lock-screen Medical ID. Following the Standard Safe Layout, which detail belongs on the card?",
      choices: [
        "Her severe tree-nut allergy, EpiPen location, and two ICE phone numbers",
        "Her nine-digit Social Security number and home Wi-Fi security passphrase",
        "Her checking account PIN and front-door keypad code for apartment entry",
      ],
      correct: 0,
      hint: "Look for health and contact details a paramedic actually needs while leaving private financial or entry codes off.",
    },
    practice: {
      prompt:
        "During a community soccer outing, Jonah's guardian gets a new work phone number and Jonah's doctor adjusts his asthma inhaler dose. What maintenance step keeps Jonah's emergency card reliable?",
      choices: [
        "Wait until next school year's physical exam so both cards stay untouched",
        "Update both his physical wallet card and his phone lock-screen Medical ID right away",
        "Cross out the old details without writing the new numbers to protect privacy",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each piece of personal information into what belongs on an emergency card versus what must stay private off the card.",
      pairs: [
        ["Severe allergy to penicillin and rescue inhaler name", "Include on emergency card"],
        ["Communication note: uses speech-generating tablet", "Include on emergency card"],
        ["Debit card PIN and school portal login password", "Keep private off card"],
        ["Full Social Security number and home alarm code", "Keep private off card"],
      ],
    },
    check: {
      prompt:
        "Why is it smart to store emergency details both on a physical wallet card and on a smartphone's lock-screen Medical ID?",
      choices: [
        "Because paramedics are not permitted to read printed paper cards inside wallets",
        "Because sharing the card on social media feeds ensures strangers know your address",
        "Because a dead phone battery or separated bag still leaves responders one accessible backup",
      ],
      correct: 2,
    },
    reteach:
      "Check every line you write on an emergency card with one simple filter: \"Would a paramedic or nurse need this in the first five minutes to keep me safe?\" ICE contacts, allergies, medical conditions, medications, and communication preferences pass that test; Social Security numbers, bank PINs, passwords, and door codes do not. Keep the card easy to spot in your wallet and mirrored on your phone's Medical ID, and show it only to medical staff, first responders, or trusted safety personnel.",
    transfer: {
      setting: "School field trip check-in",
      prompt:
        "Before an overnight robotics competition, a classmate offers to snap a photo of Marcus's emergency card to post in the team's public group chat \"just in case.\" What is the safest boundary for Marcus?",
      choices: [
        "Keep his card private in his wallet and share medical needs only with the trip advisor or nurse",
        "Upload the card photo to the public chat so every teammate and guest can view his medications",
        "Leave his emergency card at home for the weekend so nobody can accidentally glance at it",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Tessa uses a wheelchair and communicates via an AAC app; she takes daily seizure medication and her aunt is her primary emergency contact. Which entry makes her emergency card complete and safe to carry?",
      choices: [
        "Full name, debit card PIN, seizure medication name, and home apartment entry code",
        "Full name, aunt's phone number, seizure condition and medication, and AAC communication note",
        "First name only, favorite hospital name, and a note saying to unlock her phone with her passcode",
      ],
      correct: 1,
      rubric: {
        what: "selecting safe, essential emergency card information and managing privacy and updates",
        notYet:
          "Includes sensitive identity or financial codes on the card or omits key health and ICE contact details.",
        partly:
          "Lists accurate ICE contacts and medical conditions, needing a prompt to include communication access notes or update outdated entries.",
        yes: "Includes complete ICE contacts, medical/medication and communication details while excluding sensitive private codes and keeping records current.",
      },
    },
  },

  "aivo.life.9.co-lead-iep": {
    materials:
      "one-page IEP agenda outline, personal goal slide or index cards, strengths-and-accommodations sheet, and AAC or switch presentation cue",
    stimulus:
      "Grade 9 IEP Meeting — Student Co-Lead Agenda Card\n• Item 2 (Student Co-Led — 5 Minutes): Strengths, Accommodations That Work, and One Transition Goal\n  1. Open the item: \"Next on our agenda is my transition goal for this year.\"\n  2. Present evidence: Share one concrete strength, one tool that helps (e.g., extended time, audio text, quiet testing room), and one specific measurable goal.\n  3. Invite input & check notes: \"What questions or ideas does the team have to support this step?\"\n• Access Option: Present via speech, printed script, slide deck, or pre-programmed AAC sequence.",
    teach:
      "Co-leading part of your own IEP meeting turns a meeting about you into a meeting with you. Preparing a single agenda item in advance—whether on a one-page slide, cue cards, or pre-saved AAC buttons—lets you steer the conversation with confidence rather than trying to improvise in front of a room of adults. Start by announcing the agenda item clearly, connect your chosen goal to a real personal reason such as earning a diploma credit or preparing for a summer internship, and name an accommodation that actually helps you succeed. Closing your segment by inviting team questions keeps the discussion focused and collaborative.",
    guided: {
      prompt:
        "Avery is co-leading Item 2 of their Grade 9 IEP meeting using the Student Co-Lead Agenda Card. They just finished reading their opening line announcing the transition goal. What should Avery present next?",
      choices: [
        "Ask every adult in the room to leave so Avery can complete the paperwork alone",
        "Skip directly to signing the final attendance sheet without mentioning any supports",
        "Share a concrete strength, an accommodation that helps, and why their chosen goal matters",
      ],
      correct: 2,
      hint: "Look at Step 2 on the Student Co-Lead Agenda Card to see the three pieces of evidence that anchor your presentation.",
    },
    practice: {
      prompt:
        "During Noah's co-led IEP segment, an adult team member interrupts with an unrelated question about bus scheduling before Noah finishes explaining his reading-support goal. Which response keeps Noah's agenda item on track?",
      choices: [
        "Note the bus question for the transportation item later and finish presenting his goal",
        "Close his binder immediately and let the adults decide his reading accommodations without him",
        "Stop talking about his goal completely and spend the remaining minutes debating bus stops",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each part of a student co-led IEP segment to its purpose during the meeting.",
      pairs: [
        ["Announcing the agenda item title", "Signals the group to shift focus to your topic"],
        ["Naming a specific helpful accommodation", "Shows the team what removes barriers in real classes"],
        ["Connecting a goal to a personal interest", "Explains why the target matters beyond a checklist"],
        ["Asking the team for support ideas", "Invites collaborative next steps while you lead the floor"],
      ],
    },
    check: {
      prompt:
        "Why is stating a concrete goal like \"independently use text-to-speech and outline templates on lab reports\" stronger than saying \"do better in science\" during an IEP meeting?",
      choices: [
        "Because IEP teams are legally barred from discussing general science grades",
        "Because a specific tool and observable habit lets everyone measure progress and provide the right support",
        "Because shorter three-word goals take too long to record on the official attendance form",
      ],
      correct: 1,
    },
    reteach:
      "Treat your co-led IEP item like a short three-slide briefing you control—using speech, AAC, slides, or printed notes. Slide 1 opens the topic (\"Here is the goal I want to focus on\"). Slide 2 shares real evidence from your classes (what is working well and which accommodation helps). Slide 3 states why the goal matters to your future and asks the team what steps they can commit to supporting.",
    transfer: {
      setting: "Midyear support check-in",
      prompt:
        "Before a spring progress review, Kai prepares pre-programmed AAC phrases to lead the \"Accommodations Check\" agenda item because his typing-based test setting helped raise his algebra quiz scores. How should Kai open and frame his item?",
      choices: [
        "Wait silently for his counselor to guess whether typing on quizzes made any difference",
        "Ask to drop all testing supports immediately since one quiz score improved last month",
        "Introduce the accommodations check, share the quiz evidence, and ask to keep typing access active",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Zoe is preparing a one-page cue card to co-lead her Grade 9 IEP goal item. She wants to prepare for a culinary arts elective next year and knows written step checklists help her follow multi-step labs. Which cue-card script covers all parts of co-leading the item?",
      choices: [
        "Open the transition goal item, explain her culinary elective goal with checklist support, and invite team input",
        "Read the list of every class she took in middle school and stop before naming next year's goal",
        "Hand the blank agenda sheet to her guardian and ask them to pick a goal while she waits",
      ],
      correct: 0,
      rubric: {
        what: "co-leading an IEP agenda item by presenting a personal goal, supporting evidence, and inviting team input",
        notYet:
          "Turns the entire agenda item over to adults or states a vague wish without connecting an accommodation or reason.",
        partly:
          "Presents a clear personal goal using speech, slides, or AAC, needing a prompt to connect evidence or invite team follow-up.",
        yes: "Opens the agenda item clearly, links a specific goal to a personal reason and working support, and invites team input.",
      },
    },
  },

  "aivo.life.9.cook-full-dinner": {
    materials:
      "work-back meal timeline sheet, digital meat thermometer, color-coded cutting boards, kitchen timer, and adaptive prep tools",
    stimulus:
      "Household Dinner Work-Back Plan — Target Serve Time: 6:30 PM\n• Baked Chicken Thighs (400°F): 10 min seasoning while oven preheats + 40 min bake (to 165°F internal temp) + 5 min rest = 55 min -> Start 5:35 PM (into oven 5:45 PM, out 6:25 PM).\n• Steamed Brown Rice: 5 min rinse/measure + 35 min simmer + 5 min covered steam = 45 min -> Start 5:45 PM.\n• Roasted Broccoli (400°F): 10 min wash/chop + 18 min roast = 28 min -> Start 6:02 PM (into oven 6:12 PM, out 6:30 PM).\n• Food Safety Rules: Separate raw meat board from produce board; verify poultry reaches 165°F before serving.",
    teach:
      "Cooking a complete household dinner so every dish lands on the table hot and safe takes backward planning rather than starting everything at once. Work backward from your target serving time by adding each dish's prep, cooking, and resting minutes; the dish that takes longest sets your earliest start time. While long-cooking items simmer or bake, use that open window to prep shorter sides, wash utensils, and set the table. Never trade food safety for the clock: keep raw poultry separate from fresh vegetables to stop cross-contamination, and always confirm meat reaches a safe internal temperature with a food thermometer before plating.",
    guided: {
      prompt:
        "Looking at the Household Dinner Work-Back Plan for a 6:30 PM meal, Baked Chicken Thighs require 55 minutes total (10 min seasoning during preheat, 40 min baking, 5 min resting). What time must you start preheating the oven and prepping the chicken?",
      choices: [
        "Start at 6:00 PM so the chicken finishes right after the broccoli is chopped",
        "Start at 5:35 PM so the chicken enters the oven at 5:45 PM and finishes resting at 6:30 PM",
        "Start at 5:05 PM so the chicken sits uncovered on the counter for half an hour",
      ],
      correct: 1,
      hint: "Subtract the chicken's full 55 minutes (10 + 40 + 5) from the 6:30 PM target serve time.",
    },
    practice: {
      prompt:
        "Steamed Brown Rice needs 5 minutes to rinse and measure, 35 minutes to simmer, and 5 minutes to steam covered before fluffing. For a 6:30 PM dinner, when should you begin rinsing the rice?",
      choices: [
        "Begin at 6:05 PM so the rice simmers quickly on high heat until 6:30 PM",
        "Begin at 5:20 PM so the rice finishes 25 minutes early and cools on the stove",
        "Begin at 5:45 PM so the full 45-minute sequence completes right at 6:30 PM",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each step in the dinner plan to the kitchen safety or coordination principle it demonstrates.",
      pairs: [
        ["Starting chicken 10 minutes before rice and 27 minutes before broccoli", "Work-back timing so dishes finish together"],
        ["Washing hands and switching to a clean board after trimming chicken", "Preventing cross-contamination"],
        ["Checking the thickest chicken thigh reads at least 165°F", "Confirming safe internal temperature"],
        ["Setting plates and utensils while chicken rests covered", "Using passive cooking windows efficiently"],
      ],
    },
    check: {
      prompt:
        "You finish trimming raw chicken thighs on a cutting board and next need to slice broccoli florets at 6:02 PM. Which step keeps dinner safe while staying on plan?",
      choices: [
        "Wash hands with soap and use a clean separate board and knife for the broccoli",
        "Wipe the chicken cutting board once with a dry paper towel and chop the broccoli",
        "Rinse the raw chicken juices off the knife with cold water only and keep chopping",
      ],
      correct: 0,
    },
    reteach:
      "Build any full-meal schedule in reverse from dinner time. Write the target serve time at the bottom of your page, then subtract each dish's total minutes (prep + cook + rest) to get its exact start time. Line those start times up from earliest to latest, pair raw-meat handling with an immediate soap-and-water hand wash and clean surface swap, and treat the thermometer reading—not the kitchen clock alone—as your final green light to serve.",
    transfer: {
      setting: "Weekend family pasta dinner",
      prompt:
        "For a 7:00 PM family meal, baked ziti takes 15 minutes prep, 30 minutes baking, and 5 minutes resting (50 minutes total), while garlic bread takes 8 minutes to bake and tossed salad takes 10 minutes to assemble. When should you begin prepping the baked ziti?",
      choices: [
        "Start at 6:30 PM so the ziti goes into the oven at the same time as the garlic bread",
        "Start at 6:10 PM so the 50-minute ziti timeline finishes right at 7:00 PM",
        "Start at 5:45 PM so the salad and garlic bread have to wait 25 minutes cold",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "At 6:25 PM, your broccoli is crisp-tender and the brown rice is resting covered, yet the digital thermometer in the thickest chicken thigh reads 152°F (below the 165°F poultry safety mark). What is the safest kitchen decision?",
      choices: [
        "Serve the chicken right at 6:30 PM anyway so nobody waits past the planned schedule",
        "Slice the 152°F chicken on the salad board and mix it straight into the hot brown rice",
        "Return the chicken to the oven until it hits 165°F, keep sides covered warm, and update the household",
      ],
      correct: 2,
      rubric: {
        what: "planning a work-back meal timeline and prioritizing food safety while coordinating a multi-dish dinner",
        notYet:
          "Starts all dishes simultaneously regardless of cooking duration or serves undercooked poultry to meet a clock time.",
        partly:
          "Calculates start times for individual dishes accurately, needing a prompt to coordinate overlap or verify cross-contamination and safe temperatures.",
        yes: "Computes work-back start times accurately, separates raw meat from produce, and holds serving until safe internal temperatures are reached.",
      },
    },
  },

  "aivo.life.9.digital-school-tools": {
    materials:
      "school Chromebook and phone or tablet sync guide, cloud folder naming template, calendar reminder checklist, and offline-check card",
    stimulus:
      "Cross-Device School Workflow Checklist\n1. Same Account Check: Confirm both devices are signed into your official school cloud account (not a personal account).\n2. Clear File Naming & Folder: Save inside subject folder (e.g., `Biology/2026-10-18_CellLab_Jordan.doc`) rather than `Untitled document`.\n3. Sync Status Indicator: Verify \"Saved to cloud\" before closing the tab or switching off Wi-Fi.\n4. Calendar + Two-Stage Reminder: Add the due date on the shared calendar with a 48-hour prep alert and an evening-before turn-in alert.",
    teach:
      "Running high-school assignments smoothly across a school laptop and a home phone or tablet depends on connecting three tools—cloud storage, a digital calendar, and timed reminders—under the exact same account. If a lab report sits on one device under a personal login or stays named \"Untitled document,\" you waste study time hunting for missing work or risk turning in an old draft. Confirming the cloud sync indicator before closing your laptop guarantees your latest edits wait for you at home. Pairing every assignment link with a calendar due date and an early warning reminder turns last-minute scrambling into steady follow-through.",
    guided: {
      prompt:
        "Omar finishes half of his history essay on a school Chromebook, then opens his cloud drive on his tablet at home and cannot find the file anywhere. Using Step 1 and Step 3 of the Cross-Device School Workflow Checklist, what should Omar inspect first?",
      choices: [
        "Confirm his tablet is signed into the same school account and check whether the Chromebook synced",
        "Start retyping the entire essay from scratch inside a brand-new note app on his phone",
        "Delete the cloud app from his tablet and email his teacher asking for a paper-only waiver",
      ],
      correct: 0,
      hint: "Two common sync snags are being logged into a personal account on one device or closing the browser before changes upload.",
    },
    practice: {
      prompt:
        "Priya has a major biology presentation due Friday at 8:00 AM and wants her digital calendar to give her real lead time rather than surprising her Thursday midnight. Which reminder setup follows the workflow checklist?",
      choices: [
        "Set a single alert for Friday at 7:55 AM while walking into first period",
        "Link the slide file on Friday's calendar entry with alerts 48 hours ahead and Thursday evening",
        "Type the due date inside a random text message to herself without adding a calendar event",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each cross-device school habit to the everyday assignment problem it prevents.",
      pairs: [
        ["Naming files with date, topic, and subject folder", "Losing drafts among dozens of Untitled files"],
        ["Checking the cloud 'Saved' badge before shutting the lid", "Leaving edits stranded offline on one laptop"],
        ["Verifying identical school email login on phone and Chromebook", "Searching the wrong drive for your homework"],
        ["Attaching the doc link inside a calendar due-date event", "Hunting through folders when an alert rings"],
      ],
    },
    check: {
      prompt:
        "Why does pasting the cloud document link directly inside your calendar due-date event help students using phones, tablets, or assistive switch tools?",
      choices: [
        "Because calendar apps automatically proofread spelling errors in attached cloud files",
        "Because teachers cannot see cloud essays unless students share their whole personal calendar",
        "Because one tap or switch activation opens the exact working draft right when the reminder appears",
      ],
      correct: 2,
    },
    reteach:
      "Connect every high-school assignment with a three-link chain: Same Login -> Named Cloud File -> Calendar Alert with Link. Before leaving school, check that your file lives inside the right class folder, shows \"Saved to cloud,\" and matches the exact school account on your home phone or tablet. Putting a 48-hour prep reminder on your calendar gives you time to ask questions or fix tech hiccups well before the deadline.",
    transfer: {
      setting: "Public library study desk",
      prompt:
        "At the public library, Luis logs into a shared desktop computer to finish his English outline and notices his edits are finished ten minutes before closing. What closing sequence keeps his work synced and his account secure?",
      choices: [
        "Verify the cloud 'Saved' badge, confirm the calendar link works, and sign completely out of the public browser",
        "Save a local copy only onto the library desktop screen and leave his school email logged in",
        "Close the browser window while the offline spinning icon is still uploading his final paragraph",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Keisha starts an Earth Science lab on her school laptop during sixth period, plans to review it on her home tablet tonight, and must submit it Wednesday by 3:00 PM. Which workflow links her document, due date, and reminder reliably across devices?",
      choices: [
        "Save locally in Downloads on the laptop, memorize Wednesday's deadline, and email herself if she remembers",
        "Save `2026-10-21_RockLab` in her school Science cloud folder, confirm sync, and link it to a Monday and Tuesday calendar alert",
        "Create the lab under her personal gaming email on the laptop and set one reminder for Wednesday at 2:55 PM",
      ],
      correct: 1,
      rubric: {
        what: "connecting cloud documents, matching logins, and calendar reminders reliably across multiple devices",
        notYet:
          "Saves work only locally or under mismatched accounts without setting usable reminders before the deadline.",
        partly:
          "Uses cloud storage and calendar alerts, needing a cue to verify sync status, file naming, or account consistency across devices.",
        yes: "Matches school logins, names and confirms cloud sync, and attaches document links to advance calendar reminders across devices.",
      },
    },
  },

  "aivo.life.9.find-local-services": {
    materials:
      "local public-service trip card template, official city and county directory printout, transit map, and document checklist",
    stimulus:
      "Public Service Trip Card — Oakridge County Offices\n• Community Health Clinic (Oakridge Health): 420 Maple Ave, Suite 100 | Walk-in nurse desk Mon–Fri 8:30 AM–4:00 PM; appointments required for checkups | Bus 14 (stop at Maple & 4th, level curb ramp) | Bring: Photo ID, insurance card.\n• State DMV Branch (Oakridge Licensing): 1180 Commerce Blvd | Mon–Fri 8:00 AM–4:30 PM (closed 1st Wed until 10:00 AM); online appointment recommended | Bus 7 + 1-block paved sidewalk | Bring: Proof of identity, 2 proofs of address.\n• County Benefits Office (Human Services): 215 Civic Plaza, Floor 2 (elevator inside East entrance) | Mon–Fri 8:00 AM–5:00 PM | Light Rail Blue Line -> Civic Center | Bring: Photo ID, household income/residency papers.",
    teach:
      "Knowing how to locate essential public services—a community clinic, the DMV, and a county benefits office—is a cornerstone of adult independence. Before heading out, always check the official government or clinic website (such as `.gov` or verified county portals) rather than relying on outdated crowd-edited listings or third-party lookalike sites. A complete Public Service Trip Card pulls four essentials onto one screen or index card: exact street address and suite, verified operating hours including appointment rules, an accessible transit route, and the required identification or paperwork so you never make a wasted trip.",
    guided: {
      prompt:
        "Rohan needs to apply for a state ID at the Oakridge DMV Branch on the first Wednesday of next month and checks the Public Service Trip Card. What key timing and document details must he copy onto his personal trip card?",
      choices: [
        "Walk in at 8:00 AM sharp with only his school library card and zero proof of home address",
        "Visit 420 Maple Ave with his clinic insurance card because every county office shares one desk",
        "Note the 10:00 AM first-Wednesday opening at 1180 Commerce Blvd with ID and two address proofs",
      ],
      correct: 2,
      hint: "Check the DMV entry carefully for the special first-Wednesday hours exception and the required documents list.",
    },
    practice: {
      prompt:
        "While searching online for the county benefits office address, Tessa sees a sponsored ad promising \"Instant Benefits Filing for $49\" above the official `.gov` county page. Which step builds an accurate, safe trip card?",
      choices: [
        "Use the official county `.gov` directory for the free address, hours, and transit route",
        "Pay the $49 sponsored ad fee so the third-party website can email her the street address",
        "Copy the office hours from a three-year-old comment posted on a neighborhood review board",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each public service office on the Oakridge directory to the primary need it handles.",
      pairs: [
        ["Community Health Clinic", "Vaccinations, routine checkups, and nurse care"],
        ["State DMV Branch", "State identification cards, learner permits, and renewals"],
        ["County Benefits Office", "Food, healthcare, or disability support applications"],
        ["Accessible entrance and transit line note", "Step-free route planning from home to the front desk"],
      ],
    },
    check: {
      prompt:
        "Why does recording the exact required documents alongside the office address and hours save time on a public-service visit?",
      choices: [
        "Because offices refuse to confirm street addresses unless visitors bring a birth certificate",
        "Because missing required ID or residency proofs stops the counter from processing your visit",
        "Because transit operators inspect DMV residency paperwork before letting riders board Route 7",
      ],
      correct: 1,
    },
    reteach:
      "Build every public-service trip card around four boxes—Where, When, How, and What to Bring. Pull the address and suite from an official `.gov` or clinic site, check for lunch closures or appointment rules, map the exact bus or accessible entrance, and list every required document before you leave home. Keeping those four boxes together on your phone or printed card turns an intimidating errand into a calm checklist.",
    transfer: {
      setting: "Transition resource fair",
      prompt:
        "At a community resource fair, Malik wants to visit the County Benefits Office at 215 Civic Plaza using his manual wheelchair to turn in a transition form. Which trip card captures the exact details he needs from the directory?",
      choices: [
        "215 Civic Plaza, arrive Saturday at 11:00 AM on Bus 14, and carry only his student transit pass",
        "420 Maple Ave Suite 100, open until 6:00 PM seven days a week, with two proofs of home address",
        "215 Civic Plaza Floor 2 via East elevator, Mon–Fri 8–5, Blue Line rail, ID and income papers",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Sofia needs a routine checkup before starting a summer youth job and checks the Oakridge Community Health Clinic entry. Which complete trip card prepares her accurately without wasted travel?",
      choices: [
        "420 Maple Ave Suite 100, book checkup ahead, take Bus 14 to Maple & 4th, bring ID and insurance",
        "420 Maple Ave Suite 100, walk in without booking for a checkup at 4:45 PM without identification",
        "1180 Commerce Blvd, ride Bus 7 on weekday mornings, and request a job physical at the DMV counter",
      ],
      correct: 0,
      rubric: {
        what: "locating verified public service offices and assembling an accurate trip card with address, hours, route, and documents",
        notYet:
          "Matches the need to an unrelated office, relies on unverified paid ads, or omits operating hours and required documents.",
        partly:
          "Finds the right verified office and address, needing a reminder to verify appointment rules, accessible entrances, or needed IDs.",
        yes: "Uses official sources to match the service, verifies hours and appointment rules, maps accessible transit, and lists required documents.",
      },
    },
  },

  "aivo.life.9.handle-missed-bus": {
    materials:
      "transit backup plan card, mock live-arrival bus screen, safe-wait-spot map, and phone or AAC contact shortcut",
    stimulus:
      "Missed-Connection Backup Card — Route 18 Transfer at Oak & 5th\n• Step 1 (Pause & Stay Safe): Remain at the well-lit covered bus shelter or step inside the agreed nearby safe wait spot (Oak Street Public Library lobby, open until 8:00 PM).\n• Step 2 (Check Next Vehicle): Open live transit arrivals or read the posted shelter timetable (Route 18 runs every 20 minutes until 9:00 PM; next bus arrives 5:22 PM).\n• Step 3 (Notify Backup Contact): Call, text, or send pre-set AAC message to Aunt Carla (primary) or Dad (secondary) with your exact stop, new ETA, or pickup request.\n• Safety Boundary: Never accept rides from strangers or wander off the planned route.",
    teach:
      "Missing a bus connection happens to every independent transit rider at some point, and having a rehearsed backup card keeps a minor delay from turning into an unsafe decision. The first rule is to pause in a visible, well-lit location rather than chasing a departing bus into traffic or wandering down unfamiliar blocks. Next, check the real-time arrival screen or posted schedule to see how soon the next bus arrives—often waiting 15 or 20 minutes at the shelter or your agreed safe wait spot is the simplest fix. Finally, notify your backup contact right away by voice, text, or AAC with your exact stop name and updated arrival time so they know you are safe or can arrange your pre-approved backup pickup.",
    guided: {
      prompt:
        "At 5:02 PM, Eli walks up to Oak & 5th just as Route 18 pulls away from the curb. Following the Missed-Connection Backup Card, what is Eli's best immediate sequence?",
      choices: [
        "Sprint into the intersection waving at the rear bumper to make the driver stop mid-lane",
        "Stay at the lit shelter, verify the 5:22 PM next Route 18 arrival, and text Aunt Carla his new ETA",
        "Accept a ride from an unfamiliar driver who offers to drop him closer to his neighborhood",
      ],
      correct: 1,
      hint: "Follow Steps 1 through 3 on the card: stay safe, check the next vehicle time, and notify your backup contact.",
    },
    practice: {
      prompt:
        "During heavy rain at 5:15 PM, the transit app posts a service alert saying Route 18 is suspended for 60 minutes due to a downed tree. Where should a rider following the Oak & 5th Backup Card wait while arranging pickup?",
      choices: [
        "Walk two miles along an unlit side road without sending any message about where they went",
        "Stand alone behind a closed storefront alley to stay out of the rain until buses resume",
        "Wait inside the Oak Street Library lobby and message the primary or secondary backup contact",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each missed-connection obstacle to the matching safe backup action on a travel plan.",
      pairs: [
        ["Next scheduled bus arrives in 15 minutes in daylight", "Wait at the lit shelter and send updated ETA"],
        ["Route canceled for an hour during heavy evening rain", "Wait inside agreed library lobby and request pickup"],
        ["Primary backup contact does not answer after two tries", "Contact the listed secondary backup person"],
        ["Unknown motorist pulls over offering a free ride", "Decline calmly and stay near lit public area"],
      ],
    },
    check: {
      prompt:
        "Why should your check-in message after missing a bus include both your exact current location and your next step (waiting for the 5:22 PM bus or requesting pickup)?",
      choices: [
        "So your contact knows your exact stop, confirms your safe plan, and avoids needless alarm",
        "So the transit agency automatically refunds your monthly bus pass into your checking account",
        "So bystanders waiting beside the bus bench can hear your street address and phone number",
      ],
      correct: 0,
    },
    reteach:
      "When your expected bus pulls away, rely on the three-word anchor: Stop, Check, Contact. Stop safely away from traffic at the lit shelter or your agreed indoor wait spot. Check live arrival times or the printed schedule to see if the next bus works or if a route disruption requires pickup. Contact your primary (or secondary) backup person via call, text, or AAC with your exact intersection and chosen plan—and never ride with anyone who is not on your approved plan.",
    transfer: {
      setting: "After-school community center",
      prompt:
        "After robotics club ends late at 6:40 PM, Jenna misses the last direct neighborhood shuttle. Her phone battery is at 14%, and the community center front desk is open until 8:00 PM. What is her safest backup move?",
      choices: [
        "Leave the recreation building immediately and walk across the dark highway overpass toward home",
        "Stay near the staffed front desk, send her location to her backup contact, and ask for a charger",
        "Power her phone completely off without texting anyone so she saves battery while waiting outside",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Mateo uses an AAC text app and misses his 5:02 PM Route 18 transfer at Oak & 5th; the app shows the next Route 18 arrives at 5:22 PM, and his primary contact Aunt Carla does not reply after five minutes. Which action follows his complete backup plan?",
      choices: [
        "Board a different numbered bus heading the opposite direction just to get moving right away",
        "Leave the Oak & 5th bus stop silently and assume Aunt Carla will check her missed texts later",
        "Wait at the lit shelter for the 5:22 PM bus and message Dad (secondary) with his stop and ETA",
      ],
      correct: 2,
      rubric: {
        what: "activating a safe transit backup plan after a missed connection using next-vehicle checks, safe wait spots, and contact updates",
        notYet:
          "Leaves the safe wait zone unannounced, chases moving transit, or considers rides outside approved contacts.",
        partly:
          "Checks the next bus or contacts a backup person safely, needing a prompt to share exact location or switch to the secondary contact.",
        yes: "Stays in a lit or agreed safe spot, verifies next transit timing or disruption, and updates primary or secondary contacts with location and ETA.",
      },
    },
  },

  "aivo.life.9.job-sampling-sessions": {
    materials:
      "two-site job sampling rubric card, sensory-and-support checklist, reflection log, and career exploration folder",
    stimulus:
      "Job-Sampling Comparison Rubric (Scale: 1 = Low/Hard Fit, 2 = Moderate, 3 = Strong Fit)\n• Session A — School Library Media Aide (Quiet room, alphabetical shelving, scanning returns):\n  Task Fit: 3/3 | Interest: 3/3 | Sensory Comfort: 3/3 (quiet, seated cart available) | Support Needed: Written call-number chart only.\n• Session B — Cafeteria Stockroom Helper (Loud dishroom nearby, lifting crates, brisk restocking):\n  Task Fit: 2/3 | Interest: 1/3 | Sensory Comfort: 1/3 (high noise, standing continuously) | Support Needed: Noise-dampening headphones + frequent seated breaks.",
    teach:
      "Job sampling lets you test real work tasks in low-stakes tryouts before committing to a long-term job or training path. Comparing two tryouts using the exact same rating criteria—task fit, personal interest, sensory and physical comfort, and the level of support needed—turns gut impressions into clear career evidence. Notice that a lower score on one site does not mean you did poorly; it gives you valuable data about which environments drain your energy and which tools or roles let your strengths shine. Reviewing both scorecards side by side helps you pick realistic next steps to explore with your transition team.",
    guided: {
      prompt:
        "Reviewing the Job-Sampling Comparison Rubric above, both sessions were rated using the exact same four criteria. Based on the evidence, which next exploration step fits this student best?",
      choices: [
        "Explore quiet, organized roles like library assistant, archive clerk, or office supply inventory",
        "Apply immediately for a high-noise restaurant dishroom job requiring four hours of nonstop lifting",
        "Stop trying any vocational sampling because Session B scored a 1 out of 3 on sensory comfort",
      ],
      correct: 0,
      hint: "Look at which session scored 3/3 in Task Fit, Interest, and Sensory Comfort with minimal support needed.",
    },
    practice: {
      prompt:
        "Why is it essential to score both work tryouts with the exact same criteria (fit, interest, sensory comfort, and support needed) instead of just writing \"I liked Monday better\"?",
      choices: [
        "Because employers require every ninth grader to pick one career permanently after two sessions",
        "Because identical criteria pinpoint which specific tasks, environments, and supports drove your success",
        "Because personal interest does not count unless every job trial receives a perfect score",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each observation from a job-sampling session to the rubric criterion it measures.",
      pairs: [
        ["Sorted 40 book carts accurately on the first try", "Task fit"],
        ["Looked forward to returning and asked how indexing works", "Personal interest"],
        ["Loud clattering dishes caused headaches after 20 minutes", "Sensory comfort"],
        ["Completed shifts smoothly once given a laminated step chart", "Support needed"],
      ],
    },
    check: {
      prompt:
        "During a greenhouse plant-care tryout, Marco enjoys potting seedlings (Interest 3/3) yet struggles to remember the six watering steps without a checklist (Support Needed: visual checklist). What does that balanced scorecard tell him?",
      choices: [
        "He must rule out all plant-care or nursery work forever because he needed a written checklist",
        "He should ignore the checklist completely and memorize every greenhouse task without supports",
        "Plant care is a promising match to keep exploring while testing a simple visual checklist support",
      ],
      correct: 2,
    },
    reteach:
      "Think of job-sampling sessions like test-driving two different bikes on the same road course. Write down your score right after each tryout across four steady lenses: Could I do the tasks accurately (Fit)? Did the work hold my attention (Interest)? Did the noise, lighting, and movement feel sustainable (Sensory/Physical)? What tool or coaching helped me succeed (Support)? Comparing those four columns side by side shows you what kind of workplace to try next.",
    transfer: {
      setting: "Transition planning conference",
      prompt:
        "In a spring meeting, Aaliyah compares two tryouts: Animal Shelter Laundry Helper (Task Fit 3/3, Interest 3/3, Support: step cards) and Front Desk Phone Greeter (Task Fit 2/3, Interest 1/3, Sensory 1/3 due to overlapping voices). What evidence-based next step can she propose?",
      choices: [
        "Request a follow-up sampling shift in shelter care or retail backroom prep using her step cards",
        "Ask for a high-volume call-center internship even though overlapping voices felt draining",
        "Refuse to discuss either scorecard because one site was harder than the other",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Devon completes two job tryouts: School Print Shop Aide (Fit 3/3, Interest 3/3, Sensory 2/3 with ear defenders for copier hum, Support: sample layout sheet) and Stadium Concession Runner (Fit 1/3, Interest 1/3, Sensory 1/3 in crowds). Which conclusion uses all rubric evidence accurately?",
      choices: [
        "Print Shop work is ruled out completely because ear defenders count as excessive workplace support",
        "Print Shop Aide is the stronger next match while noting ear defenders and a layout sheet as supports",
        "Stadium Concession Runner is the better choice because scoring 1/3 leaves the most room to improve",
      ],
      correct: 1,
      rubric: {
        what: "evaluating two job-sampling sessions with uniform criteria (fit, interest, sensory comfort, support) to guide next steps",
        notYet:
          "Picks a follow-up option without citing evidence from the two trials or treats needing a simple support as disqualifying.",
        partly:
          "Identifies the preferred tryout from the ratings, needing a prompt to connect specific task fit and support details.",
        yes: "Compares both sessions across identical criteria, names effective supports, and selects a grounded next exploration step.",
      },
    },
  },

  // Skills 11–20 of Grade 9 will be appended next

  "aivo.life.9.read-otc-label": {
    materials:
      "enlarged OTC Drug Facts label printout, high-contrast magnifier or text-to-speech reader, dose-interval clock card, and active-ingredient check chart",
    stimulus:
      "Example Over-the-Counter Drug Facts Label — Pain Reliever / Fever Reducer\n• Active Ingredient (in each caplet): Acetaminophen 500 mg\n• Directions (Adults and children 12 years and over): Take 2 caplets every 6 hours while symptoms last. Do not take more than 6 caplets in 24 hours, unless directed by a doctor. Do not use for more than 10 days for pain unless directed by a doctor.\n• Warnings: Liver warning — do not use with any other drug containing acetaminophen (prescription or nonprescription). If unsure whether another medicine contains acetaminophen, ask a doctor or pharmacist.",
    teach:
      "Every over-the-counter medicine sold in stores carries a standardized Drug Facts box so you can locate safe dosing limits before anyone opens the bottle. Four lines matter most on any label: the Active Ingredient (the actual chemical inside, not the brand name), the single dose for your age group, the minimum hours required between doses, and the strict 24-hour maximum. Checking the Active Ingredient protects against accidental double-dosing—many nighttime cold syrups and sinus pills quietly include the exact same pain reliever. When any warning feels unclear or symptoms keep returning, checking with a pharmacist, doctor, or trusted adult keeps medicine use safe.",
    guided: {
      prompt:
        "Using the Example Over-the-Counter Drug Facts Label, an adult takes 2 caplets at 8:00 AM for a headache. According to the Directions line, what is the earliest time they may take the next 2-caplet dose?",
      choices: [
        "10:00 AM, because two hours is enough time for a fever reducer to digest",
        "12:00 PM, because pain relievers always follow a four-hour adult schedule",
        "2:00 PM, because the directions require waiting at least 6 hours between doses",
      ],
      correct: 2,
      hint: "Find the interval in the Directions section ('every 6 hours') and add 6 hours to 8:00 AM.",
    },
    practice: {
      prompt:
        "Following the same 500 mg acetaminophen label, an adult takes 2 caplets at 7:00 AM, 2 caplets at 1:00 PM, and 2 caplets at 7:00 PM. At 1:00 AM (six hours later), their headache returns. What does the 24-hour limit direct them to do?",
      choices: [
        "Hold off on taking more because 6 caplets in 24 hours has been reached, and consult a doctor or pharmacist",
        "Take 2 more caplets right at 1:00 AM because six hours have already passed since the evening dose",
        "Take 1 caplet at 1:00 AM because half-doses do not count toward the daily caplet ceiling",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each section of an over-the-counter Drug Facts label to the specific safety question it answers.",
      pairs: [
        ["Active Ingredient line", "Which chemical is inside so you avoid duplicate medicines"],
        ["Directions — single dose and interval", "How many caplets to take and how many hours to wait"],
        ["Directions — 24-hour maximum", "Total caplet ceiling permitted in a full day"],
        ["Warnings section", "Conditions, interactions, or reasons to ask a pharmacist first"],
      ],
    },
    check: {
      prompt:
        "Someone who already took this acetaminophen caplet picks up a multi-symptom nighttime cold syrup whose Active Ingredients box also lists \"Acetaminophen 650 mg.\" What does the label warning instruct?",
      choices: [
        "Take both together as long as the cold syrup is a different brand name and liquid form",
        "Do not combine the two products because both contain acetaminophen; ask a pharmacist for a safe option",
        "Take half the caplet and half the syrup without reading the total milligram limit",
      ],
      correct: 1,
    },
    reteach:
      "Read every over-the-counter medicine box with a four-finger check before pointing out directions to anyone. Finger 1: Read the Active Ingredient name to be sure no other medicine shares it. Finger 2: Match the age row (such as Adults and children 12+) to the exact single dose. Finger 3: Add the spacing interval to the clock time of the last dose. Finger 4: Count the total taken so far against the 24-hour cap—and anytime the numbers or warnings raise a question, call a pharmacist or doctor.",
    transfer: {
      setting: "Family pharmacy counter",
      prompt:
        "At a pharmacy counter, a caregiver shows you an ibuprofen Drug Facts box reading: \"Adults and children 12+: 1 tablet (200 mg) every 4 to 6 hours; do not exceed 6 tablets in 24 hours.\" If a dose was taken at 10:30 AM, what is the earliest clock time for the next dose?",
      choices: [
        "12:30 PM, allowing two hours between single tablets",
        "1:30 PM, allowing three hours between single tablets",
        "2:30 PM, allowing the minimum four hours between doses",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A 16-year-old family member took 2 caplets of the 500 mg acetaminophen product at 9:00 AM and 2 caplets at 3:00 PM. Checking the Drug Facts panel together, how many additional caplets remain within the 24-hour limit before 9:00 AM tomorrow, and what is the earliest next dose time?",
      choices: [
        "Up to 2 remaining caplets, taken no earlier than 9:00 PM (six hours after 3:00 PM)",
        "Up to 4 remaining caplets, taken anytime after 6:00 PM while headache symptoms last",
        "Zero remaining caplets until tomorrow afternoon, because four caplets is the adult daily limit",
      ],
      correct: 0,
      rubric: {
        what: "locating active ingredient warnings, adult dose intervals, and 24-hour limits on an OTC Drug Facts label",
        notYet:
          "Confuses single-dose timing with 24-hour maximums or overlooks duplicate active-ingredient warnings.",
        partly:
          "Finds the single dose and waiting interval accurately, needing a prompt to check the 24-hour cap or active-ingredient overlap.",
        yes: "Reads active ingredients, single dose, waiting interval, and 24-hour maximum accurately and flags when to consult a pharmacist or doctor.",
      },
    },
  },

  "aivo.life.9.read-pay-stub": {
    materials:
      "practice biweekly pay statement printout, highlighter strips for gross/deductions/net, calculator, and payroll glossary card",
    stimulus:
      "Practice Biweekly Pay Statement — Jordan Park (Oct 1–Oct 14)\n• Earnings: Regular Hours 24.0 × $15.00/hr = Gross Pay: $360.00\n• Payroll Deductions:\n  Federal Income Tax: -$25.20 | State Income Tax: -$10.80\n  Social Security (FICA): -$22.32 | Medicare: -$5.22\n  Total Deductions: -$63.54\n• Net Pay (Direct Deposit to Checking ****4182): $296.46",
    teach:
      "Your first job offer might say $15.00 an hour, yet the amount that lands in your bank account will always be smaller than hours multiplied by your hourly rate. A pay stub explains every dollar in three clear sections: Gross Pay is total earnings before anything is withheld (hours worked times hourly rate), Deductions list mandatory payroll withholdings such as federal income tax, state income tax, Social Security, and Medicare, and Net Pay is the actual take-home deposit after subtracting Total Deductions from Gross Pay. Checking all three sections every payday helps you catch timecard mistakes early and build realistic budgets using your true take-home pay.",
    guided: {
      prompt:
        "Using Jordan Park's Practice Biweekly Pay Statement, how do the three main sections verify that the $296.46 direct deposit is mathematically correct?",
      choices: [
        "Adding Total Deductions ($63.54) onto Gross Pay ($360.00) produces the deposit total",
        "Subtracting Total Deductions ($63.54) from Gross Pay ($360.00) equals Net Pay ($296.46)",
        "Multiplying 24.0 hours by Federal Income Tax ($25.20) equals Net Pay ($296.46)",
      ],
      correct: 1,
      hint: "Verify Gross Pay minus Total Deductions with a calculator: $360.00 - $63.54.",
    },
    practice: {
      prompt:
        "A student works 20.0 hours at $16.00/hr (Gross Pay $320.00) and has four deductions listed: $22.40 federal tax, $9.60 state tax, $19.84 Social Security, and $4.64 Medicare. What exact Net Pay deposits into their account?",
      choices: [
        "$274.12 after subtracting only the income tax deductions from $320.00",
        "$376.48 after combining Gross Pay with all four listed payroll lines",
        "$263.52 after subtracting all $56.48 in listed deductions from $320.00",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each line item on a biweekly pay statement to its plain-language meaning.",
      pairs: [
        ["Gross Pay ($360.00)", "Total earnings calculated as hours worked times hourly wage"],
        ["Federal & State Income Tax", "Taxes withheld toward government income tax obligations"],
        ["Social Security & Medicare (FICA)", "Payroll contributions funding retirement and health programs"],
        ["Net Pay ($296.46)", "Actual take-home amount deposited into your checking account"],
      ],
    },
    check: {
      prompt:
        "Why does building a monthly budget from your Gross Pay ($360.00) rather than your Net Pay ($296.46) create money trouble?",
      choices: [
        "Because mandatory payroll deductions leave before deposit, so only Net Pay is available to spend",
        "Because banks freeze Gross Pay for ninety days before allowing debit card purchases",
        "Because hourly employees are required to pay Gross Pay back to their supervisor each month",
      ],
      correct: 0,
    },
    reteach:
      "Follow a pay stub from top to bottom like a simple three-line receipt: Line 1 is Gross Pay (Hours × Rate = what you earned before withholdings). Line 2 is Total Deductions (add up federal tax, state tax, Social Security, Medicare, and any benefit withholdings). Line 3 is Net Pay (Gross minus Total Deductions = what actually hits your bank account). Always verify your hours worked first, and always budget off Line 3.",
    transfer: {
      setting: "Summer parks job first paycheck",
      prompt:
        "Maya reviews her first summer recreation pay stub: Gross Pay $420.00, Federal Tax $33.60, State Tax $12.60, Social Security and Medicare combined $25.20, and Net Pay $348.60. Her personal timecard shows 28 hours at $15.00/hr. What confirms her pay stub is accurate?",
      choices: [
        "Her $348.60 Net Pay matches 28 hours × $15.00/hr before any taxes are deducted",
        "28 hours × $15.00/hr equals $420.00 Gross Pay, and subtracting $71.40 in deductions leaves $348.60 Net Pay",
        "Her $71.40 in total deductions should have been added to $420.00 for a $491.40 direct deposit",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "On a new biweekly pay stub, Carlos works 18.0 hours at $15.00/hr for $270.00 Gross Pay, with deductions of $18.90 Federal Tax, $8.10 State Tax, $16.74 Social Security, and $3.92 Medicare. What exact take-home deposit should Carlos verify in his checking account?",
      choices: [
        "$243.00 after deducting federal and state taxes while skipping Social Security and Medicare",
        "$230.26 after subtracting an estimated $39.74 instead of totaling all four deductions",
        "$222.34 after totaling all $47.66 in deductions and subtracting them from $270.00 Gross Pay",
      ],
      correct: 2,
      rubric: {
        what: "interpreting gross pay, itemized payroll deductions, and net take-home pay on a pay statement",
        notYet:
          "Confuses gross pay with net pay, adds deductions to gross pay, or omits FICA deductions from the calculation.",
        partly:
          "Identifies gross pay, deductions, and net pay labels accurately, needing a calculator check to sum all deductions precisely.",
        yes: "Verifies hours times rate for gross pay, sums every deduction accurately, and confirms exact net take-home pay for budgeting.",
      },
    },
  },

  "aivo.life.9.rehearse-exit-strategies": {
    materials:
      "prearranged exit-plan card, trusted-contact code word sheet, rehearsed refusal-and-exit script cards, and phone or AAC quick-text template",
    stimulus:
      "Prearranged Safe-Exit Agreement (Set Up BEFORE Going Out)\n• Backup Contact: Older sister Maya (primary) | Uncle Ben (secondary) — both agree to pick up or send a verified ride with zero lectures in the moment.\n• Discreet Code Text (or AAC Quick-Button): Sending \"Did you feed Buster?\" means \"Come get me right now at the pinned entrance—no questions asked.\"\n• Calm Exit Lines: \"My ride just pulled up outside, catch you later\" or \"I promised to check in at home early tonight.\"\n• Safe Wait Zone: Step outside to a well-lit front entrance or staffed lobby rather than riding with an impaired driver.",
    teach:
      "Leaving a party, a car, or a peer group when pressure to use alcohol, vaping, or other substances starts—or when a driver is impaired—is much easier when your exit plan is built before you even arrive. Waiting until an uncomfortable moment hits makes it harder to think clearly or push back against peer teasing. Setting up a code text or quick-tap AAC phrase with a trusted backup contact lets you summon a ride quietly without drawing drama in front of peers. Pairing that code with a calm, practiced one-sentence exit line and moving to a visible, lit pickup spot puts your safety first without needing a long debate.",
    guided: {
      prompt:
        "Before heading to a Friday night hangout, Jordan sets up the Prearranged Safe-Exit Agreement with his older sister Maya. Halfway through the night, someone opens alcohol and urges everyone to get into a car with a driver who has been drinking. What is Jordan's strongest first move?",
      choices: [
        "Send his discreet code text to Maya, use a calm exit line, and wait at the lit front entrance",
        "Get into the backseat anyway because refusing a ride might look awkward in front of classmates",
        "Argue loudly in the driveway for twenty minutes until everyone agrees to change their plans",
      ],
      correct: 0,
      hint: "Use the prearranged code text and calm exit script from the agreement rather than getting in an unsafe car or starting an argument.",
    },
    practice: {
      prompt:
        "Why is agreeing on a discreet code text and \"no-questions-asked\" pickup rule BEFORE attending a social event so effective?",
      choices: [
        "Because it guarantees you will never need to carry a phone or bus fare anywhere in town",
        "Because it removes hesitation in the moment and gives you a fast, low-drama path to a safe ride",
        "Because trusted contacts are not allowed to drive after 8:00 PM unless a code word is used",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each risky social situation to the rehearsed safe-exit action that protects you best.",
      pairs: [
        ["Driver at a hangout has been drinking or vaping THC", "Refuse the ride calmly and trigger backup pickup"],
        ["Peers pressure you to try pills or a vape pen indoors", "Use a short exit line and move toward the front exit"],
        ["Primary pickup contact misses your first code text", "Send the code text to your listed secondary contact"],
        ["Waiting five minutes for your backup ride outside", "Stay under a lit porch or staffed nearby storefront"],
      ],
    },
    check: {
      prompt:
        "When a friend tries to tease you into staying after you say \"I have to head home now,\" why does keeping your exit line brief and repeating it calmly beat inventing a complicated excuse?",
      choices: [
        "Because complicated excuses always sound truthful to people who are pressuring you",
        "Because staying another hour usually makes unsafe situations calm down on their own",
        "Because short, steady statements give others nothing to argue against while you walk out cleanly",
      ],
      correct: 2,
    },
    reteach:
      "Build your exit plan on calm ground, never in the middle of pressure. Before you leave home, confirm three things: Who is my primary and secondary pickup contact? What single code phrase or AAC button signals \"Pick me up now\"? What short, boring exit sentence will I say as I walk toward the lit front entrance? Rehearsing those three moves aloud or on your device makes walking out feel automatic if a situation turns unsafe.",
    transfer: {
      setting: "After-game neighborhood ride",
      prompt:
        "After a high-school basketball game, Chloe climbs into an acquaintance's car and notices the driver pulling out a vape pen while boasting about speeding down the back road. The car is still parked in the lit school lot. What should Chloe do immediately?",
      choices: [
        "Step out while parked, say her guardian is picking her up, and text her backup from the gym doors",
        "Stay buckled in quietly and hope the driver slows down once they exit the school parking lot",
        "Wait until the car reaches the main highway before texting her guardian to ask what to do next",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Rami communicates using a tablet AAC app and is invited to an older teammate's house where he is unsure whether adults will be present. Which preparation and response plan demonstrates a complete prearranged exit strategy?",
      choices: [
        "Skip telling any family member the street address so nobody interrupts their evening hangout",
        "Share the address ahead, program a one-tap code text, and step to the lit porch if pressure starts",
        "Wait until peer pressure starts before searching online to download and verify a new rideshare app",
      ],
      correct: 1,
      rubric: {
        what: "planning and executing a prearranged safe exit strategy with a backup contact for risky social situations",
        notYet:
          "Enters an unsafe ride or stays under substance pressure without activating a backup contact or exit line.",
        partly:
          "Recognizes the risky cue and chooses to leave, needing a prompt to arrange a backup contact or lit wait spot ahead of time.",
        yes: "Sets up a primary/secondary contact and discreet code in advance, uses a calm exit line, and waits in a visible safe spot.",
      },
    },
  },

  "aivo.life.9.review-app-permissions": {
    materials:
      "smartphone privacy settings reference sheet, app-permission audit table, and least-privilege decision card",
    stimulus:
      "App Permission Audit Card — Least-Privilege Rule\n• Core Question: \"Can I explain exactly how this app's main job needs this sensor or data?\"\n• Permission Choices: Allow While Using App | Ask Next Time | Don't Allow (avoid \"Always Allow\" unless a safety tracker requires it).\n• Example Apps on Device:\n  - Flashlight Utility -> Needs: Camera Flash only | Does NOT need: Contacts, Location, Microphone.\n  - Local Bus Tracker -> Needs: Location (While Using App) | Does NOT need: Photos, Contacts, Microphone.\n  - Voice Memo Recorder -> Needs: Microphone (While Using) | Does NOT need: Location, Contacts.",
    teach:
      "Many free phone apps ask for far more access—your exact GPS location, microphone, camera, photo library, and entire contacts list—than their actual job requires. Every unnecessary permission left switched on lets companies track where you live and go to school or harvest your friends' phone numbers without adding value for you. Auditing your privacy settings takes one clear test: match every requested permission directly to the feature you actually use. Keep needed permissions on \"While Using App\" instead of \"Always,\" and toggle \"Don't Allow\" on anything you cannot clearly explain.",
    guided: {
      prompt:
        "Marcus downloads a free calculator app and sees a pop-up asking for access to his Contacts, Microphone, and Precise Location \"Always.\" Using the App Permission Audit Card, what should Marcus choose?",
      choices: [
        "Grant all three permissions right away so the calculator app loads its number keypad smoothly",
        "Allow Contacts and Location while switching off only Microphone inside the calculator settings",
        "Select Don't Allow for all three because arithmetic needs zero contacts, audio, or GPS access",
      ],
      correct: 2,
      hint: "Apply the Core Question: does doing arithmetic on a calculator require GPS, a microphone, or your friends' phone numbers?",
    },
    practice: {
      prompt:
        "A regional transit app needs GPS to show nearby bus stops while you are planning a trip, yet it asks for \"Always Allow\" location access even when closed. Which permission setting balances usefulness and privacy?",
      choices: [
        "Set Location to \"While Using App\" so nearby stops load when open without 24/7 tracking",
        "Set Location to \"Always Allow\" so advertisers can map every store you visit on weekends",
        "Grant full Contacts and Photo Library access in exchange for switching off GPS location",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each smartphone app permission request to whether it fits the app's real job or should be switched off.",
      pairs: [
        ["QR-code scanner requesting Camera (While Using)", "Needed for app's core job"],
        ["Local bus-arrival app requesting Location (While Using)", "Needed for app's core job"],
        ["Offline chess game requesting Contacts and Microphone", "Turn off — unnecessary access"],
        ["Flashlight utility requesting Precise Location Always", "Turn off — unnecessary access"],
      ],
    },
    check: {
      prompt:
        "Why is tapping \"Don't Allow\" on a suspicious permission prompt a useful diagnostic test for a newly downloaded app?",
      choices: [
        "Because every legitimate utility app immediately deletes itself if you deny one optional prompt",
        "Because an app refusing to run without unrelated data (like contacts for solitaire) flags a risk",
        "Because turning off Contacts permanently disconnects your smartphone from emergency 911 calls",
      ],
      correct: 1,
    },
    reteach:
      "Review app permissions once a month using the \"Job Description\" rule. Open Settings -> Privacy & Security and inspect Location, Camera, Microphone, and Contacts one row at a time. For each app listed, ask: \"What job does this app do for me, and does it need this sensor to do that job?\" If yes, choose \"While Using App.\" If you cannot explain the connection in one plain sentence, flip the toggle off.",
    transfer: {
      setting: "Setting up a new school tablet",
      prompt:
        "On her new study tablet, Hana installs a document-scanning app to photograph math homework worksheets and upload PDFs. During setup, it requests Camera, Photos (Selected Photos Only), Contacts, and Precise Location. Which permissions should Hana keep?",
      choices: [
        "Allow Contacts and Precise Location while denying Camera access to the worksheet scanner",
        "Allow all four requested permissions unconditionally so she never opens the settings screen",
        "Allow Camera (While Using) and Selected Photos Only; set Contacts and Location to Don't Allow",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "During a monthly privacy audit, Devon finds three settings enabled on his phone: (1) Weather app has Location set to \"Always,\" (2) Puzzle game has Microphone and Contacts turned ON, and (3) Dictation notes app has Microphone set to \"While Using.\" Which audit revision applies least-privilege privacy accurately?",
      choices: [
        "Set Weather to While Using, turn OFF Puzzle Mic/Contacts, and keep Dictation on While Using",
        "Turn OFF Microphone for the dictation notes app while leaving Weather on Always and Puzzle Contacts ON",
        "Keep every permission exactly as installed because changing privacy toggles voids the phone warranty",
      ],
      correct: 0,
      rubric: {
        what: "auditing app permissions against each app's actual function and disabling unnecessary data access",
        notYet:
          "Approves unrelated permissions by habit or turns off the core sensor required for an assistive or utility app to work.",
        partly:
          "Turns off clearly unrelated permissions like Contacts on games, needing a cue to tighten 'Always' location to 'While Using.'",
        yes: "Matches every permission to the app's stated function, chooses least-privilege settings, and disables all unexplained access.",
      },
    },
  },

  "aivo.life.9.soft-skills-on-site": {
    materials:
      "shift routine card, task-pivot checklist, constructive-feedback response card, and visual shift schedule or AAC phrases",
    stimulus:
      "Work-Based Task Habits — On-Site Shift Card\n1. Arrive & Check In Ready: Reach your work station 5 minutes before shift start, silence personal phone notifications, and confirm your first task.\n2. Pivot Cleanly When Asked: Pause safely, finish or secure the item in your hands, confirm the new priority (\"Got it—I'll switch to restocking bags first\"), and ask where to resume later.\n3. Receive Feedback Constructively: Listen without shutting down or arguing, restate the specific adjustment (\"Stack folders spine-out next time\"), and apply it on the very next item.",
    teach:
      "Employers and school-based supervisors consistently say reliability and adaptability matter just as much as technical skill on a first job. Showing strong on-site work habits starts before the clock hits shift time: arriving a few minutes early, putting personal devices away unless needed for assistive access, and checking your shift plan tells the team they can count on you. Workplaces also shift priorities mid-shift—when a supervisor asks you to pause folding flyers and help unpack an incoming delivery, securing your current materials and confirming the new task keeps the whole team moving. Finally, treating corrective feedback as practical coaching rather than a personal insult helps you improve immediately.",
    guided: {
      prompt:
        "Midway through his campus bookstore shift, Owen is alphabetizing notebooks when his supervisor asks him to stop and carry freshly printed lab packets to the front register before class dismissal. Using Step 2 of the On-Site Shift Card, how should Owen pivot?",
      choices: [
        "Tell the supervisor he prefers finishing all 200 notebooks first and ignore the register request",
        "Set the remaining notebooks neatly aside, confirm the lab-packet priority, and ask where to resume afterward",
        "Drop the loose stack of notebooks across the aisle and walk straight out to the break room",
      ],
      correct: 1,
      hint: "Look at Step 2: secure what is in your hands, acknowledge the new priority, and clarify what happens next.",
    },
    practice: {
      prompt:
        "During a catering prep shift, the kitchen lead tells Simone, \"Please label the allergen date stickers on the side of each container rather than the lid so lids never get swapped.\" Which response demonstrates professional feedback reception?",
      choices: [
        "Explain for five minutes that putting labels on lids worked fine at her house last weekend",
        "Walk away silently without moving the stickers and avoid speaking to the kitchen lead all shift",
        "Say thanks for catching that, restate 'side of the container,' and move the labels right away",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each on-site workplace moment to the professional work habit it demonstrates.",
      pairs: [
        ["Reaching the check-in desk 5 minutes before shift start", "Punctuality and shift readiness"],
        ["Neatly setting aside mail sorting to cover a supply delivery", "Pivoting tasks cleanly when asked"],
        ["Repeating back a supervisor's correction and fixing the next tray", "Applying constructive feedback"],
        ["Checking your shift board to confirm the next approved duty", "Following the work plan reliably"],
      ],
    },
    check: {
      prompt:
        "Why does restating a supervisor's feedback in one short sentence (\"Got it—barcodes facing forward on the shelf\") help both you and the workplace?",
      choices: [
        "It confirms you understood the exact change expected so you fix the habit accurately on the next try",
        "It proves the supervisor's original instructions were unclear and removes you from the task",
        "It allows you to skip finishing the rest of your shift once you acknowledge the correction",
      ],
      correct: 0,
    },
    reteach:
      "Anchor every work-based shift around three repeatable moves: Start Ready, Pivot Smoothly, Use Feedback. Start Ready means arriving five minutes ahead with your visual checklist or AAC device ready and personal chats muted. Pivot Smoothly means pausing safely, parking your current item cleanly, and confirming the new priority. Use Feedback means hearing a correction as a tool—listen calmly, echo the exact adjustment, and put it into action right away.",
    transfer: {
      setting: "Community food pantry volunteer shift",
      prompt:
        "At a Saturday food pantry shift, Tariq uses a switch-accessed tablet to check off pantry boxes and arrives at 8:55 AM for his 9:00 AM start. At 9:40 AM, the coordinator notes he accidentally placed canned soup in the dry-pasta crate and asks him to switch to checking expiration dates at Table 2. What combines both work habits cleanly?",
      choices: [
        "Leave the soup cans mixed inside the pasta crate and insist on remaining at Table 1 until noon",
        "Move the soup cans properly, accept the correction, and switch smoothly to Table 2 date checks",
        "Pack up his communication tablet and leave the volunteer pantry early over one sorting reminder",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "During a school-store shift, Maya arrives at 2:55 PM for her 3:00 PM start. Ten minutes in, her supervisor points out that sweatshirts need size tags facing outward and asks her to pause folding so she can wipe down the checkout counter before the bell. Which response demonstrates all three on-site soft skills?",
      choices: [
        "Keep folding sweatshirts with tags hidden and tell the supervisor someone else should wipe the counter",
        "Stop folding abruptly, leave unfolded sweatshirts scattered on the floor, and argue about the size tags",
        "Note the outward-tag rule, park her stack neatly, confirm the counter wipe, and handle it right away",
      ],
      correct: 2,
      rubric: {
        what: "demonstrating punctuality, smooth task pivoting, and constructive feedback uptake during a work-based shift",
        notYet:
          "Resists supervisor redirection, shuts down after routine coaching, or leaves unfinished work hazardous when switching tasks.",
        partly:
          "Accepts task redirection politely, needing a cue to secure current materials or restate and apply corrective feedback.",
        yes: "Arrives ready, secures prior work cleanly when pivoting tasks, and listens to, restates, and applies supervisor feedback.",
      },
    },
  },

  "aivo.life.9.spot-online-money-traps": {
    materials:
      "digital offer fine-print comparison card, calculator, virtual-currency conversion sheet, and subscription cancellation calendar",
    stimulus:
      "Digital Offer Fine-Print Comparison Card\n• Offer A (Music Streaming App): \"7-Day Free Trial — automatically renews at $11.99/month unless canceled at least 24 hours before trial ends.\"\n• Offer B (Mobile Game Store): \"Starter Gem Pack: 500 Gems for $4.99 (gems sold only in 500-Gem packs). Rare Outfit Price: 1,400 Gems.\"\n• Offer C (Mystery Crate / Loot Box): \"200 Coins ($2.00) per spin; 5% chance for Legendary skin, 95% chance for common duplicate items; no guaranteed limit.\"",
    teach:
      "Apps and games often disguise real money behind friendly labels like \"Free Trial,\" \"Gems,\" or \"Mystery Spins\" so spending feels painless in the moment. Converting every digital offer back into real dollars exposes three common money traps. First, auto-renewing trials rely on you forgetting to cancel before the deadline, quietly charging your card month after month. Second, virtual currency bundles are deliberately mismatched to item prices so you must buy extra packs and sit on leftover coins that tempt another purchase. Third, loot boxes charge real dollars for random odds—meaning you can spend far more than an item's value and still walk away without it.",
    guided: {
      prompt:
        "Inspect Offer B on the Digital Offer Fine-Print Comparison Card: gems are sold only in 500-Gem packs at $4.99 each, and a Rare Outfit costs 1,400 Gems. How many packs and how much real money are required to unlock that single outfit?",
      choices: [
        "3 packs (1,500 Gems) costing $14.97 in real money, leaving 100 leftover gems",
        "2 packs (1,000 Gems) costing $9.98 because the store rounds up the final 400 gems",
        "1 pack (500 Gems) costing $4.99 because starter bundles always unlock one rare outfit",
      ],
      correct: 0,
      hint: "Two packs give only 1,000 gems (not enough for 1,400), so calculate the cost of 3 × $4.99.",
    },
    practice: {
      prompt:
        "A student activates Offer A's 7-day free trial on March 1 and forgets to cancel until June 10, allowing three monthly renewals (March 8, April 8, and May 8) to bill at $11.99 each. How much real money quietly left their account?",
      choices: [
        "$11.99 total, because free trials can only bill a single month once forgotten",
        "$35.97 total across the three auto-renewed months after the 7-day trial ended",
        "$0.00 total, because apps cancel automatically whenever a student forgets the deadline",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each online pricing design to the specific consumer money trap it creates.",
      pairs: [
        ["7-day free trial requiring a debit card and auto-renewing", "Silent recurring charges if you miss the cancel deadline"],
        ["Selling 500-gem bundles for a 1,400-gem virtual item", "Forced overbuying plus leftover currency nudges"],
        ["$2.00 mystery crate with 5% odds and no win cap", "Spending real cash on uncertain outcomes without a fixed price"],
        ["Billed weekly at $6.99 instead of clearly showing monthly cost", "Hiding a high monthly total behind a smaller weekly number"],
      ],
    },
    check: {
      prompt:
        "Why do game stores price digital items in \"gems\" or \"tokens\" instead of plain U.S. dollars while selling mismatched pack sizes?",
      choices: [
        "Because U.S. banking rules forbid mobile game apps from displaying dollar signs in store menus",
        "Because virtual gems automatically earn monthly savings interest while sitting inside a wallet",
        "Because hiding dollar costs masks true spending and leftover currency nudges extra purchases",
      ],
      correct: 2,
    },
    reteach:
      "Defuse any online offer with two quick calculator checks before tapping Buy or Start Trial. First, translate every virtual currency or weekly trial into real monthly or total dollars—multiply pack price by the exact number of packs needed, or weekly price by four. Second, if you ever test a free trial, set a calendar cancellation alert 48 hours before the trial expires right away, and treat any random loot box as paid chance rather than a guaranteed purchase.",
    transfer: {
      setting: "Photo-editing app download",
      prompt:
        "To edit yearbook photos, Leo checks an app advertising \"Try Free for 3 Days, then $6.99/week billed automatically.\" If he forgets to cancel for four full billing weeks after the trial ends, what real charge hits his account?",
      choices: [
        "$27.96 across four weeks—far steeper than a typical single-month subscription",
        "$6.99 once for the whole month because weekly plans never bill more than once",
        "$13.98 total because the free three days cover half of the following month",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A game advertises a Mystery Crate at $2.50 per spin with a 10% chance of winning a jacket and no guaranteed cap. After buying 8 spins without landing the jacket, how much real money has a player spent, and what separates this trap from a direct purchase?",
      choices: [
        "$10.00 spent (4 × $2.50), because unsuccessful mystery spins are refunded automatically",
        "$20.00 spent (8 × $2.50) with no guaranteed item, unlike a direct fixed-price purchase",
        "$2.50 spent total, because mystery crates only bill your card once you win the jacket",
      ],
      correct: 1,
      rubric: {
        what: "translating auto-renew trials, virtual currency packs, and loot boxes into real dollar charges",
        notYet:
          "Treats virtual bundles as single-pack prices, ignores auto-renew deadlines, or assumes loot boxes guarantee an item.",
        partly:
          "Spots one trap such as auto-renewal accurately, needing a calculator check to translate multi-pack gems or weekly rates into total dollars.",
        yes: "Accurately converts virtual packs, weekly renewals, and repeated loot-box spins into real dollar costs and identifies the underlying trap.",
      },
    },
  },

  "aivo.life.9.starter-resume": {
    materials:
      "one-page starter résumé template, action-verb bank, school/volunteer experience brainstorm sheet, and formatting checklist",
    stimulus:
      "Starter Résumé Model — Clean One-Page Structure\n• Header: Full Name | City, State | Professional Email (e.g., `jordan.patel@email.example`) | Phone Number (leave off full street address and birthdate).\n• Skills Section: Organized 3–5 concrete skills (e.g., Alphabetical filing, Basic spreadsheet entry, Food safety prep, Bilingual Spanish/English).\n• Experience & Activities (Paid OR Unpaid): Use Action Verb + Specific Task + Result/Frequency:\n  - School Library Volunteer (Sep 2025–Present): Shelved 50+ books weekly by call number and assisted students at the checkout kiosk.\n  - Family Care & Household Logistics (2024–Present): Planned weekly grocery lists within a $60 budget and prepared dinner twice weekly.",
    teach:
      "You do not need a prior paid paycheck to write a strong, truthful starter résumé in Grade 9. Employers hiring teens look for proof of reliability, teamwork, organization, and follow-through—and that evidence comes directly from school clubs, classroom jobs, volunteering, sports, and consistent household responsibilities. Keep the layout clean on a single page with readable headings, a professional email address, and crisp bullet points starting with strong action verbs plus concrete numbers or frequencies. Always state what you genuinely did without exaggerating job titles, and protect your safety by listing only your city and state rather than your full street address.",
    guided: {
      prompt:
        "Using the Starter Résumé Model, Sofia has never held a paid job yet helps run her high school's recycling crew every Tuesday and Thursday. Which résumé bullet turns that school activity into strong, concrete evidence?",
      choices: [
        "Did some school recycling stuff whenever the teacher asked our class to walk down the hall",
        "Chief Executive Environmental Operations Manager overseeing regional waste infrastructure",
        "Collected and sorted recycling bins across 18 classrooms twice weekly on Recycling Crew",
      ],
      correct: 2,
      hint: "Pick the bullet that stays completely truthful while using an action verb, concrete scope, and regular schedule.",
    },
    practice: {
      prompt:
        "Devin is setting up the top Header of his starter résumé to hand out at a summer youth job fair. Which contact header is both professional and privacy-safe?",
      choices: [
        "Devin Brooks | Austin, TX | devin.brooks@mail.example | (555) 014-8820",
        "Devin Brooks | 742 Oak Terrace Apt 3B | gamerking999_lol@mail.example | Born 04/12/2011",
        "Devin B. | Contact me through my public gaming stream chat anytime after midnight",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each starter résumé element to the clean-format standard it follows.",
      pairs: [
        ["Using `firstname.lastname@mail.example` in the header", "Professional contact presentation"],
        ["Listing 'Shelved 50+ books weekly' for library volunteering", "Concrete action-verb evidence"],
        ["Including consistent neighborhood pet care or meal prep", "Valuing unpaid responsibility truthfully"],
        ["Listing City and State only, omitting Social Security number", "Protecting personal privacy"],
      ],
    },
    check: {
      prompt:
        "Why is putting volunteer work, school tech-crew shifts, or consistent household duties on a Grade 9 résumé completely valid?",
      choices: [
        "Because hiring managers skip reading anything placed under the Experience section of a teen page",
        "Because those roles give real proof of dependability, task follow-through, and practical skills",
        "Because youth labor rules require every ninth-grade résumé to fill at least three full pages",
      ],
      correct: 1,
    },
    reteach:
      "Turn everyday responsibilities into crisp résumé bullets with a simple three-part recipe: Action Verb + Concrete Task + Frequency or Count. Swap vague lines like \"Helped at church pantry\" for \"Packed 30 family grocery boxes monthly and checked canned-food expiration dates.\" Keep the whole résumé to one clean page with consistent dates, a professional email, zero invented titles, and someone you trust proofreading for typos before printing or uploading.",
    transfer: {
      setting: "Youth summer camp application",
      prompt:
        "Maya wants to apply as a junior day-camp aide; she has not had a paid job, yet she tutors two younger cousins in reading twice a week and sets up scoreboards for varsity volleyball games. How should she organize this on her starter résumé?",
      choices: [
        "Leave her Experience section completely blank so the camp sees she has no payroll history",
        "Claim she served as an accredited elementary school reading principal for two full years",
        "List both roles under Experience with truthful titles, dates, and weekly action-verb bullets",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Compare three draft bullets written by a Grade 9 student who maintains the school greenhouse watering chart and washes planters every Monday, Wednesday, and Friday. Which bullet best meets clean starter-résumé standards?",
      choices: [
        "Watered 40 greenhouse flats three times weekly, logged soil moisture, and sanitized planters for Horticulture Club",
        "Worked as Head Agricultural Scientist directing nationwide botanical research projects every afternoon",
        "Hung around the school greenhouse after class sometimes and helped out with plants when bored",
      ],
      correct: 0,
      rubric: {
        what: "translating school, volunteer, and household responsibilities into truthful, formatted starter-résumé evidence",
        notYet:
          "Leaves unpaid experience off entirely, exaggerates roles untruthfully, or includes unsafe private data like birthdate or SSN.",
        partly:
          "Includes real unpaid experience in a clean header format, needing a prompt to sharpen vague lines with action verbs and frequency.",
        yes: "Formats a privacy-safe professional header and converts real school, volunteer, or home tasks into specific, truthful action-verb bullets.",
      },
    },
  },

  "aivo.life.9.travel-rehearsed-route": {
    materials:
      "rehearsed route step card, landmark photo sequence, transit fare pass, and departure/arrival check-in phone or AAC template",
    stimulus:
      "Rehearsed Route Card — Home to Oakridge Public Library (Bus 12)\n• Pre-Departure Check: Transit card loaded, phone charged (>=40%), emergency card packed, weather jacket ready.\n• Check-In #1 (Departure): Call, text, or tap AAC preset to Guardian: \"Leaving home now for Library on Bus 12; ETA 3:50 PM.\"\n• Route Landmarks: Walk 2 blocks north to Pine & 3rd -> Board Bus 12 Eastbound -> Pull stop cord right after passing Green Valley Bakery -> Exit at Library Plaza (step-free curb cut).\n• Check-In #2 (Arrival): Message Guardian once inside the library doors: \"Arrived safely at Oakridge Library, 3:48 PM.\"",
    teach:
      "Traveling a route independently for the first time works best when you practice the exact steps beforehand and pair every trip with clear check-ins at both ends. Before stepping out the door, complete a brief gear check—loaded fare card, charged phone or AAC device, and emergency card—so small snags do not derail your trip. Sending a brief departure check-in with your route number and expected arrival time gives your trusted contact a clear window, while watching for practiced visual or audio landmarks tells you exactly when to request your stop. Sending a second check-in the moment you arrive closes the loop and builds real trust for future independence.",
    guided: {
      prompt:
        "Using the Rehearsed Route Card, Andre is about to leave home at 3:25 PM to ride Bus 12 to Oakridge Public Library. Which two steps belong right before boarding and right after stepping inside the library?",
      choices: [
        "Skip texting before leaving so the trip feels like a surprise, then message once home at dinner",
        "Send a departure check-in with route and ETA, then send an arrival check-in inside the library",
        "Call his guardian continuously for the entire bus ride and hang up before checking the landmarks",
      ],
      correct: 1,
      hint: "Look at Check-In #1 and Check-In #2 on the Rehearsed Route Card—every independent rehearsed trip pairs a check-in at each end.",
    },
    practice: {
      prompt:
        "While riding Bus 12 Eastbound, Andre notices Green Valley Bakery passing outside the window and hears the audio stop announcement for the next block. According to his Rehearsed Route Card, what should he do next?",
      choices: [
        "Wait until three stops past the library before asking the driver where the bakery was",
        "Stand up while the bus is accelerating rapidly and try to pry the rear door open early",
        "Pull the stop cord or press the accessible stop button to exit at Library Plaza",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Order and match each phase of traveling a rehearsed route to its primary purpose.",
      pairs: [
        ["Checking fare pass, phone charge, and emergency card", "Pre-departure readiness check"],
        ["Sending 'Leaving now on Bus 12, ETA 3:50 PM'", "Start-of-trip departure check-in"],
        ["Spotting Green Valley Bakery before pressing stop button", "Landmark cue for exact exit"],
        ["Texting 'Inside Library doors at 3:48 PM'", "End-of-trip arrival check-in"],
      ],
    },
    check: {
      prompt:
        "Why is sending the arrival check-in AFTER stepping inside the destination rather than two blocks earlier on the sidewalk a safer habit?",
      choices: [
        "Because it confirms you finished the final crossing and reached the safe building interior",
        "Because regional transit passes deactivate automatically if you text near a bus stop bench",
        "Because cell carriers block outgoing text messages outdoors around public library plazas",
      ],
      correct: 0,
    },
    reteach:
      "Treat every independent trip on a practiced route like a clean four-checkpoint flight plan: Pack, Ping, Spot, Ping. Pack checks your fare card, device charge, and emergency card. Ping #1 tells your contact when you leave, which bus you are taking, and your expected arrival time. Spot tracks your practiced landmark so you request the right stop calmly. Ping #2 confirms you are safely inside the destination—and you repeat both pings on the return trip home.",
    transfer: {
      setting: "Saturday recreation center trip",
      prompt:
        "Nadia has practiced walking and rolling the 4-block paved route from her apartment to the Eastside Rec Center using the crosswalk at Cedar Ave. Before leaving on Saturday, she sees her phone is at 8% battery and her guardian is waiting for check-ins. What is her best pre-departure choice?",
      choices: [
        "Leave immediately at 8% battery and hope her phone stays alive long enough to text afterward",
        "Charge her phone or pack a power bank first so both departure and arrival check-ins go through",
        "Leave her phone plugged in at home and walk the route without notifying anyone at either end",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Darius uses pre-programmed AAC texts on his phone and is making his first solo trip along his practiced Bus 12 route to Oakridge Public Library. Which complete sequence demonstrates independent rehearsed-route travel?",
      choices: [
        "Board Bus 12 without checking fare balance, skip landmarks, and text only if he runs into a friend",
        "Text his guardian from home, exit two stops early at an unfamiliar plaza, and skip his arrival text",
        "Check gear, send departure ETA, use the bakery cue for Library Plaza, and send his arrival check-in",
      ],
      correct: 2,
      rubric: {
        what: "managing a rehearsed independent route with pre-departure checks, landmark cues, and check-ins at both ends",
        notYet:
          "Skips departure or arrival check-ins, leaves without fare or charged communication access, or misses practiced stop landmarks.",
        partly:
          "Follows the route landmarks and remembers one check-in, needing a prompt to send both departure and indoor arrival updates.",
        yes: "Completes pre-departure checks, uses rehearsed landmarks accurately, and sends clear departure and arrival check-ins via voice, text, or AAC.",
      },
    },
  },

  "aivo.life.9.weekly-cleaning-schedule": {
    materials:
      "shared-space 4-week chore rotation chart, dry-erase checkoff markers, accessible task-card deck, and monthly review checklist",
    stimulus:
      "Shared Apartment & Family Living Space — 4-Week Chore Rotation Log\n• Shared Zones (3 Household Members: Alex, Bri, Sam):\n  - Kitchen Counters & Stove Wipe: Daily after dinner (rotating weekly owner)\n  - Bathroom Sink, Mirror & Toilet Sanitize: Weekly (Saturday morning)\n  - Trash, Recycling & Compost Out: Twice weekly (Tue & Fri evenings)\n  - Living Room Vacuum/Sweep & Surface Dust: Weekly (Sunday afternoon)\n• Rotation & Update Rule: Rotate tasks every Monday so nobody carries the heaviest job all month; initial and date the log when done, and negotiate swaps 24 hours ahead if a conflict arises.",
    teach:
      "Keeping a shared home or future roommate apartment clean and calm works far better with a written weekly schedule than waiting until dishes pile up and arguments break out. Dividing recurring chores by clear zones—kitchen, bathroom, trash/recycling, and common floors—with exact days and a fair weekly rotation ensures every household member contributes evenly across the full month. Logging completion with initials and dates lets everyone see at a glance what is finished versus still waiting, without nagging. When exams, work shifts, or mobility fatigue hit, checking the schedule early to trade a task 24 hours ahead keeps the system fair and sustainable.",
    guided: {
      prompt:
        "Using the 4-Week Chore Rotation Log, Bri is assigned Saturday morning bathroom cleaning in Week 2, yet on Thursday evening she gets scheduled for an early Saturday morning job shift. Following the Rotation & Update Rule, what should Bri do?",
      choices: [
        "Arrange a trade with Alex or Sam at least 24 hours ahead and update the written chart",
        "Leave the bathroom uncleaned all weekend and hope nobody notices until next Saturday",
        "Erase her name from the entire month's chart without speaking to her household members",
      ],
      correct: 0,
      hint: "Look at the Rotation & Update Rule—advance swaps keep shared spaces clean and household trust intact.",
    },
    practice: {
      prompt:
        "Why does rotating weekly zones across all four weeks of the month work better than letting one person always do light dusting while another always scrubs the bathroom and hauls trash?",
      choices: [
        "Because household rules prohibit anyone from learning more than one cleaning chore per year",
        "Because rotation shares heavy and light tasks evenly and builds everyone's daily skills",
        "Because rotating chores means nobody ever needs to initial or update the monthly completion log",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each shared living-space chore to its appropriate recurring frequency on a realistic monthly schedule.",
      pairs: [
        ["Wiping food crumbs and spills off kitchen counters", "Daily after meal prep"],
        ["Taking trash and recycling bins to curb or chute", "Twice weekly (collection schedule)"],
        ["Sanitizing bathroom sink, faucet, mirror, and toilet", "Once weekly"],
        ["Reviewing chore rotation fairness and swapping heavy loads", "End of month check-in"],
      ],
    },
    check: {
      prompt:
        "At the end of Week 3, the log shows Trash & Recycling was checked off on only two of six scheduled evenings because Tuesday night collided with Sam's late robotics practice. How should the household use that log data for Week 4?",
      choices: [
        "Stop using the written chore chart completely since one row showed missed checkoffs",
        "Double Sam's Tuesday evening chores as a penalty without checking his practice times",
        "Shift Sam to a Friday/weekend slot so every recurring chore fits real schedules",
      ],
      correct: 2,
    },
    reteach:
      "Build a shared monthly cleaning schedule around three practical pillars: Clear Zones, Fair Rotation, and Live Tracking. List each shared task with what \"done\" looks like and how often it repeats (daily, twice weekly, or weekly). Rotate assignments each Monday—adapting physical tasks as needed, such as seated counter prep or lightweight reach tools—so effort stays balanced. Initial the log when finished and use missed checkmarks as clues to adjust timing rather than fuel for blame.",
    transfer: {
      setting: "Dormitory suite planning meeting",
      prompt:
        "Three suitemates map out a four-week cleaning chart for their shared kitchenette and bath; one suitemate uses a wheelchair and handles counter wiping, sink sanitizing, and supply tracking comfortably, while heavy stair-carry trash bags are inaccessible. How can the group keep the four-week chart equitable?",
      choices: [
        "Pair accessible recurring zones for the wheelchair user with stair-trash duty for roommates",
        "Assign the wheelchair user zero shared responsibilities while excluding them from monthly schedule reviews",
        "Require every suitemate to haul heavy trash bags down the stairs regardless of physical barriers",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Reviewing the 4-Week Chore Rotation Log at Month 1's end, kitchen counter wipe-downs happened 27/30 nights, bathroom cleaning happened 4/4 weeks, and living-room sweeping was missed two Sundays in a row when nobody had time before Monday school prep. What update improves Month 2's schedule?",
      choices: [
        "Remove living-room sweeping from the shared chart permanently so the log reads 100% done",
        "Move sweeping to Saturday afternoon or a midweek slot and track Month 2 checkoffs",
        "Cancel kitchen and bathroom rotations completely because Sunday sweeping was missed twice",
      ],
      correct: 1,
      rubric: {
        what: "designing, following, and updating an equitable weekly shared-space cleaning schedule using log records",
        notYet:
          "Leaves shared tasks unassigned, skips updating missed tasks, or ignores schedule and accessibility conflicts.",
        partly:
          "Divides tasks across household members and checks them off, needing a prompt to rotate workloads or adjust recurring misses.",
        yes: "Assigns clear frequencies and fair rotations, honors accessibility and advance swaps, and uses log data to refine the plan.",
      },
    },
  },

  "aivo.life.9.workplace-safety-basics": {
    materials:
      "OSHA-style workplace safety sign deck, machine-guard visual reference card, hazard-report slip, and stop-and-escalate protocol card",
    stimulus:
      "Job-Site Safety & Hazard Escalation Protocol\n• Safety Sign Signals: Yellow/Black = Caution (Wet floor, low clearance) | Red = Danger / Stop / Fire Exit | Blue = Mandatory PPE (gloves, safety glasses, non-slip shoes).\n• Equipment Guard Rule: Never remove, prop open, or bypass a blade guard, slicer shield, or safety switch—even for a quick job.\n• Stop & Escalate Triggers: Unmarked chemical spill, frayed electrical cord, missing equipment guard, blocked emergency exit, or sharp broken glass.\n• Escalation Steps: 1) STOP the task immediately -> 2) Keep yourself and others clear (place cone/warning if safe) -> 3) Report exact hazard and location to your supervisor by voice, radio, text, or AAC before continuing.",
    teach:
      "Every workplace—from a school print shop or cafeteria kitchen to a hardware stockroom—runs on clear safety cues designed to prevent injuries before they happen. Learning to read color-coded signs, wear required personal protective equipment (PPE), and keep safety guards locked on machines protects both you and coworkers. Just as vital is knowing when to stop: if a machine shield is missing, an electrical cord has exposed copper wire, or an emergency exit is blocked by boxes, continuing to work puts lives at risk. You always have the right and responsibility to pause the task, keep the zone clear, and escalate the hazard to a supervisor before proceeding.",
    guided: {
      prompt:
        "During a school café prep shift, Luis reaches for the commercial vegetable slicer and notices its clear plastic finger guard is cracked and hanging off to the side. Following the Job-Site Safety & Hazard Escalation Protocol, what should Luis do?",
      choices: [
        "Unscrew the cracked guard completely and slice vegetables slowly while watching his fingers",
        "Tape the broken plastic shield back together with masking tape and keep prepping salad onions",
        "Stop using the slicer immediately, mark it out of service, and report it to his supervisor",
      ],
      correct: 2,
      hint: "Check the Equipment Guard Rule and Escalation Steps—never operate guarded equipment with a broken or missing shield.",
    },
    practice: {
      prompt:
        "While restocking a storeroom aisle, Mei spots a bright blue sign reading \"Safety Glasses & Cut-Resistant Gloves Required Beyond This Line\" right beside a cardboard baler, plus an unmarked puddle leaking from a bleach jug on the floor. What is her first safe step?",
      choices: [
        "Stay clear of the puddle, alert nearby coworkers, and report the chemical spill to her supervisor",
        "Step across the bleach puddle without gloves to grab a dry broom and sweep the liquid under a shelf",
        "Ignore the blue PPE sign because she only expects to spend two minutes near the cardboard baler",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each worksite cue or safety sign to the immediate action required under workplace safety basics.",
      pairs: [
        ["Blue mandatory PPE sign at workshop door", "Put on required safety glasses, gloves, or footwear before entering"],
        ["Yellow caution cone beside freshly mopped hallway", "Slow down, watch footing, or use an alternate dry route"],
        ["Pallets stacked directly across a red Fire Exit door", "Stop and report the blocked exit to a supervisor right away"],
        ["Frayed power cord sparking near a stockroom fan", "Do not touch; unplug only if safe away from damage or report immediately"],
      ],
    },
    check: {
      prompt:
        "Why does workplace safety training emphasize reporting a frayed electrical cord or blocked exit to a supervisor rather than quietly stepping around it all shift?",
      choices: [
        "Because only visiting customers—not hourly workers—are expected to spot hazards in aisles",
        "Because an unreported hazard exposes coworkers or emergency evacuations to shock or fire",
        "Because reporting hazards guarantees the entire shift will be sent home early with full pay",
      ],
      correct: 1,
    },
    reteach:
      "Remember the three-word worksite shield: Spot, Stop, Report. Spot the safety cues around your station—red danger/exit signs, yellow cautions, blue PPE rules, and intact equipment guards. Stop the moment a guard is missing, a cord is frayed, a chemical spills, or an exit is blocked—never try a risky DIY shortcut just to finish on time. Report the exact hazard and location to your supervisor by voice, text, radio, or AAC, and wait for their all-clear before resuming.",
    transfer: {
      setting: "Community hardware store internship",
      prompt:
        "At a neighborhood hardware shop, Tyler uses a text-to-speech tablet and sees an overhead shelf bracket bending loose above heavy paint cans in Aisle 4, while customers walk underneath. What follows the escalation protocol accurately?",
      choices: [
        "Climb onto a rolling stool and push the bending steel bracket back into place with his bare hands",
        "Wait until his shift ends two hours later to jot the bending shelf down on a paper log",
        "Keep everyone clear of Aisle 4 and immediately alert his supervisor via tablet or counter cue",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "During a campus print-shop work period, you notice three issues near the paper cutter: (1) the blade safety shield is propped up with a wedge, (2) a stray extension cord stretches across the red emergency exit doorway, and (3) a blue sign requires closed-toe shoes. Which action prioritizes workplace safety completely?",
      choices: [
        "Stop cutter use, verify closed-toe shoes, keep clear of the cord, and report both hazards right away",
        "Remove the wedge yourself without telling anyone, step over the extension cord, and finish cutting the stack while wearing sandals",
        "Run the paper cutter carefully for five minutes first, then mention the blocked exit doorway during tomorrow's shift",
      ],
      correct: 0,
      rubric: {
        what: "reading workplace safety signs, respecting equipment guards, and stopping to escalate job-site hazards promptly",
        notYet:
          "Operates unguarded equipment, ignores PPE or exit signs, or continues working around active electrical or chemical hazards.",
        partly:
          "Identifies obvious spills or missing guards accurately, needing a prompt to stop work immediately and report exact locations.",
        yes: "Reads color-coded signs and PPE cues accurately, refuses to bypass guards, and stops immediately to clear the area and report hazards.",
      },
    },
  },

  // ===========================================================================
  // GRADE 10 LIFE SKILLS (20 skills)
  // ===========================================================================

  "aivo.life.10.book-own-appointment": {
    materials:
      "prepared appointment-booking script card, personal calendar, insurance or clinic ID card, and phone, relay, or online portal checklist",
    stimulus:
      "Personal Service & Medical Booking Script Card\n• Before Calling or Logging Into Portal: Open calendar to view two open windows; keep insurance card, date of birth, and access notes handy (e.g., step-free chair, interpreter, or text reminder).\n• Prepared Opening Script: \"Hello, my name is [Full Name]. I'd like to schedule a [6-month dental cleaning / haircut / routine physical] on Tuesday or Thursday after 3:30 PM.\"\n• Read-Back Confirmation Check: Repeat back the exact date, time, provider name, street address/suite, and what to bring or cancellation policy.\n• Save Immediately: Enter appointment into digital/paper calendar with a 24-hour reminder and save confirmation email or reference number.",
    teach:
      "Scheduling your own haircut, dental cleaning, or clinic checkup by phone, relay service, or online patient portal builds real day-to-day autonomy. Preparing a short written script—with your calendar open to two specific windows that actually fit around school and transit—prevents getting flustered or accepting an appointment time you cannot reach. Mention any practical needs up front, such as an accessible exam room, a quiet waiting area, or text-based reminders instead of phone calls. Before hanging up or closing the portal tab, confirm the exact date, time, office suite, and cancellation window, and save those details straight into your calendar with an advance alert.",
    guided: {
      prompt:
        "Using the Personal Service & Medical Booking Script Card, Caleb calls his dental clinic after school to book a six-month cleaning and is offered \"Tuesday, Nov 10 at 4:15 PM with Dr. Lin, Suite 210.\" What should Caleb do right before hanging up?",
      choices: [
        "Hang up quickly and rely on memory because dental offices never double-book slots",
        "Read back Nov 10 at 4:15 PM, Dr. Lin, Suite 210, confirm what to bring, and save a calendar reminder",
        "Ask the receptionist to call him back next month to remind him which street the clinic sits on",
      ],
      correct: 1,
      hint: "Check the Read-Back Confirmation Check and Save Immediately steps on the script card.",
    },
    practice: {
      prompt:
        "Maya uses an online clinic portal to book a sports physical and needs an exam room with step-free wheelchair transfer access plus text reminders rather than voicemail. When and how should she share those details?",
      choices: [
        "Wait until she arrives in the waiting room and hope an accessible exam room happens to be empty",
        "Skip booking the physical entirely because online portals never include a notes field",
        "Enter the access and text-reminder request in the booking notes (or message the office) while scheduling",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each step of booking a personal or health appointment to the mix-up it prevents.",
      pairs: [
        ["Opening your calendar to two free slots before calling", "Accidentally booking during class or a work shift"],
        ["Reading back date, time, provider, and suite number", "Mishearing Tuesday versus Thursday or wrong office location"],
        ["Asking about the 24-hour cancellation fee policy", "Getting charged an unexpected missed-visit fee"],
        ["Adding a calendar entry with a 24-hour alert right away", "Forgetting the visit weeks later or misplacing the address"],
      ],
    },
    check: {
      prompt:
        "While booking a haircut on a barbershop's online portal, the confirmation screen pops up showing \"Friday, Oct 24 at 2:00 PM\"—yet your school dismisses at 3:05 PM. What is the right action before closing the page?",
      choices: [
        "Edit or reschedule right away to a verified slot after 3:30 PM and save the updated confirmation",
        "Leave the 2:00 PM booking active and simply walk in ninety minutes late expecting the barber to wait",
        "Close the tab without canceling and book a second haircut at a completely different shop",
      ],
      correct: 0,
    },
    reteach:
      "Treat every appointment call or portal session like a four-box checklist: Ready, Request, Read-Back, Record. Ready means opening your calendar and grabbing your ID/insurance card plus any access preferences before you dial or log in. Request uses your short script naming the exact service and two workable windows. Read-Back verifies date, time, address, and cancellation rules. Record locks the confirmation number and 24-hour alert into your calendar before you move on.",
    transfer: {
      setting: "Optometry clinic online portal",
      prompt:
        "Sora uses a text-relay phone service to book an eye exam and wants to confirm whether their vision insurance card is accepted and whether their exam takes 45 minutes so they can catch the 5:15 PM bus. Which prepared script handles this cleanly?",
      choices: [
        "Ask only for 'an appointment sometime soon' without mentioning vision insurance or bus timing",
        "State name and eye exam, check insurance and duration, and read back the confirmed time",
        "Book the earliest morning time listed even though it clashes with second-period chemistry lab",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A clinic receptionist offers Hana two openings for a routine checkup: Wednesday at 10:00 AM (during biology exam) or Thursday at 4:00 PM (free after school). Hana books Thursday, gets Confirmation #CR-419, and hears the office requires 24 hours' notice to reschedule. Which complete wrap-up ensures she shows up prepared?",
      choices: [
        "Jot 'Doc Thurs' on a loose napkin without the clinic address, confirmation code, or reminder alert",
        "Ask the clinic to hold both Wednesday and Thursday slots open just in case she forgets one of them",
        "Read back Thursday 4:00 PM and suite, log #CR-419 plus the 24-hour rule, and set a Wednesday alert",
      ],
      correct: 2,
      rubric: {
        what: "scheduling a personal or healthcare appointment using a prepared script, verifying details, and saving confirmation records",
        notYet:
          "Accepts conflicting times without checking a calendar or ends booking without recording time, address, or confirmation details.",
        partly:
          "Selects a workable slot using a script, needing a prompt to read back suite/policy details or set a saved calendar alert.",
        yes: "Uses a prepared script with calendar windows and access needs, confirms all details and policies, and saves a complete calendar record.",
      },
    },
  },

  "aivo.life.10.buy-online-safely": {
    materials:
      "practice checkout screen printout, calculator, URL-and-seller verification checklist, and digital receipts folder guide",
    stimulus:
      "Practice Online Checkout Summary — Northside Campus Supply\n• Verified Address Bar: `https://shop.northsidecampus.example/checkout` (exact domain, padlock active)\n• Cart Item: Noise-Reducing Study Headphones — $34.50\n• Standard Shipping (5–7 business days): $6.95 | Estimated Sales Tax (8%): $2.76\n• Pre-Checked Add-On Box: [X] 2-Year Express Warranty Protection (+$8.99)\n• Return Policy: 30-day returns with Order Confirmation Number; save receipt PDF/screenshot after checkout.",
    teach:
      "Shopping online safely means checking both the seller and the final math before you ever enter payment details. Start at the top of the browser: verify `https://` and inspect the exact domain spelling so you do not land on a lookalike phishing clone. Next, read every line of the checkout summary—not just the sticker price—adding shipping and sales tax while unchecking sneaky pre-selected add-ons like extended warranties or hidden club memberships. Once you complete a purchase on a verified store, save the confirmation screenshot or email with the order number and final total inside a dedicated Receipts folder in case an item arrives damaged or needs a return.",
    guided: {
      prompt:
        "Inspect the Practice Online Checkout Summary for Northside Campus Supply. If you uncheck the optional $8.99 Express Warranty box before clicking Place Order, what is the exact verified checkout total?",
      choices: [
        "$44.21 ($34.50 item + $6.95 shipping + $2.76 sales tax)",
        "$53.20 ($34.50 item + $6.95 shipping + $2.76 tax + $8.99 warranty)",
        "$37.26 ($34.50 item + $2.76 sales tax, assuming shipping drops to zero)",
      ],
      correct: 0,
      hint: "Add only the headphones ($34.50), standard shipping ($6.95), and estimated sales tax ($2.76) after unchecking the add-on.",
    },
    practice: {
      prompt:
        "While comparing prices, Mateo clicks a flashy social-media ad offering the same $34.50 headphones for $14.00 on `norths1de-dealz-fast.example` with no return address, no contact email, and a countdown clock demanding immediate payment. Which check protects Mateo?",
      choices: [
        "Enter his debit card quickly before the countdown clock hits zero so he does not miss the discount",
        "Exit the lookalike domain and buy only after verifying exact URL spelling, independent reviews, and clear return terms",
        "Send cash through a peer-to-peer payment app instead of using checkout so the seller ships faster",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each online shopping step to the consumer protection risk it guards against.",
      pairs: [
        ["Inspecting the exact domain spelling and `https://` lock", "Entering payment info on a fake spoofed store"],
        ["Unchecking pre-selected warranty or VIP club boxes", "Paying surprise add-on or monthly subscription charges"],
        ["Totaling item + shipping + tax before placing order", "Getting surprised by hidden delivery fees at checkout"],
        ["Saving the confirmation number and total in a Receipts folder", "Losing proof needed for a damaged-item return or refund"],
      ],
    },
    check: {
      prompt:
        "After placing the practice order at Northside Campus Supply, the screen displays Order #NC-84729, Total Paid $44.21, and Delivery Window Oct 20–22. Why save a screenshot or PDF right away instead of closing the browser?",
      choices: [
        "Because online stores refuse to ship paid packages unless buyers upload a screenshot back to social media",
        "Because banks erase every debit transaction from your monthly statement after forty-eight hours",
        "Because the saved confirmation proves the exact price, order number, and terms if a package is lost or billed incorrectly",
      ],
      correct: 2,
    },
    reteach:
      "Run a four-point safety scan before tapping Place Order on any website: URL, Total, Boxes, Receipt. URL verifies `https://`, real domain spelling, and an actual return policy. Total adds item price, shipping, and tax so you compare full landed cost rather than bait prices. Boxes scans the page for pre-checked extras or trial clubs to uncheck. Receipt saves your confirmation code and total in a labeled folder the instant checkout completes.",
    transfer: {
      setting: "Ordering adaptive kitchen utensils",
      prompt:
        "Elena orders an ergonomic grip utensil set online: Item $22.00, Sales Tax $1.76, Shipping $5.49, and a pre-checked box reading \"VIP Shopping Club — $0 today, then $14.95/month after 7 days.\" After unchecking the VIP club box, what exact one-time charge should appear?",
      choices: [
        "$29.25 one-time total with zero recurring monthly club charges",
        "$44.20 one-time total including the first month of the VIP club",
        "$23.76 one-time total because tax cancels out standard shipping fees",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Two online stores list the exact same graphing calculator: Seller A (verified retailer, 30-day return policy) charges $68.00 + $12.50 shipping + $5.44 tax, while Seller B (unlisted address, \"all sales final\") charges $64.00 + $19.99 shipping + $5.12 tax. Which seller is the safer, lower total value and by how much?",
      choices: [
        "Seller B at $85.11 total, saving $4.00 because its listed sticker price is $64.00",
        "Seller A at $85.94 total—$3.17 less than Seller B's $89.11 total—plus a clear 30-day return policy",
        "Both sellers cost the exact same $85.94 once taxes are added, so either store is equally safe",
      ],
      correct: 1,
      rubric: {
        what: "verifying seller legitimacy, calculating full checkout cost without unwanted add-ons, and retaining order confirmations",
        notYet:
          "Compares sticker prices alone, leaves pre-checked paid add-ons enabled, or ignores lookalike domains and missing return policies.",
        partly:
          "Calculates basic shipping and tax totals accurately, needing a prompt to spot pre-checked add-ons or verify return terms and save receipts.",
        yes: "Verifies secure domains and return policies, unchecks unwanted add-ons, computes exact final totals, and saves order confirmation proof.",
      },
    },
  },

  "aivo.life.10.clean-public-profiles": {
    materials:
      "public-profile audit checklist, private-browser search guide, privacy-setting matrix, and digital-reputation review rubric",
    stimulus:
      "Employer-View Public Profile Audit Checklist\n1. Search Yourself Logged Out: Open a private/incognito browser window and search your full name, city, and public handles to see what a hiring manager, coach, or admissions officer sees.\n2. Audit Four Public Signals: Profile photo & bio | Public posts, reposts, and comments | Tagged photos from friends | Exposed personal data (home address, school schedule, phone number).\n3. Choose the Right Control: Delete posts that cross workplace boundaries | Untag or request removal of embarrassing tagged photos | Switch personal social accounts to Friends-Only while keeping any portfolio or club profile clean and public.",
    teach:
      "Before calling you in for a summer job interview, internship, or scholarship review, many employers and program coordinators type your name into a search engine. Auditing your own public profiles through an outside audience's eyes puts you in control of that first impression. Logging out—or opening a private browser window—shows what strangers can actually view right now, including old comments, public tagged photos, and personal location clues you forgot were visible. You do not have to erase your personality online; instead, delete genuinely harmful or disrespectful posts, untag yourself from risky group photos, and lock casual personal accounts to trusted friends while keeping public pages professional.",
    guided: {
      prompt:
        "Before applying for a youth museum internship, Trevor wants to check what hiring managers can currently see on his social accounts. Using Step 1 of the Employer-View Public Profile Audit Checklist, what gives Trevor an accurate outside view?",
      choices: [
        "Scroll through his own feed while logged in and assume strangers see only his newest post",
        "Ask his closest friend who already follows his private account whether his posts look fine",
        "Search his full name and handles in a logged-out private browser window to inspect every public result",
      ],
      correct: 2,
      hint: "Viewing your profile while signed in hides the difference between Friends-Only posts and Public posts.",
    },
    practice: {
      prompt:
        "During his public-profile audit, Trevor finds three items visible to anyone online: (A) a photo of him volunteering at a robotics showcase, (B) a public post insulting a former coach with profanity, and (C) a friend's tagged photo showing Trevor's house number and front yard. Which cleanup plan addresses each item wisely?",
      choices: [
        "Keep the robotics photo public, delete the profanity post, and untag the home-address photo",
        "Delete the robotics volunteering photo while leaving the profanity post and home address visible",
        "Leave all three items public because employers legally ignore anything posted before age eighteen",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each item spotted during a public-profile audit to the privacy or cleanup action that fits best.",
      pairs: [
        ["Old public comment using slurs or insulting a past supervisor", "Delete the post permanently"],
        ["Friend's public party photo tagging you in an awkward moment", "Remove your tag and ask friend to take it down"],
        ["Casual weekend selfies meant only for close friends", "Switch account or album privacy to Friends-Only"],
        ["Art portfolio project or verified school club leadership award", "Keep public as positive audience evidence"],
      ],
    },
    check: {
      prompt:
        "Why does setting a personal account to \"Private / Friends-Only\" still require care about what you post or comment on OTHER people's public pages?",
      choices: [
        "Because switching an account to Private automatically deletes all your comments across the whole internet",
        "Because public-page replies stay open to everyone, and private posts can still be screenshotted",
        "Because employers automatically reject applicants who use privacy controls on social media accounts",
      ],
      correct: 1,
    },
    reteach:
      "Run an Employer-View Audit twice a year in three clean passes. Pass 1: Search your name and handles while logged out so you see what a hiring manager actually sees. Pass 2: Check four buckets—bio/avatar, posts/comments, tagged photos, and private details like your street number or shift schedule. Pass 3: Delete anything disrespectful or unsafe, untag unwanted photos, lock casual feeds to Friends-Only, and keep positive school or project highlights crisp and searchable.",
    transfer: {
      setting: "Scholarship interview prep",
      prompt:
        "Two weeks before a community scholarship interview, Priya discovers an abandoned middle-school public video channel under her full name featuring silly pranks inside a grocery store aisle. She still has access to the login email. What is her smartest step?",
      choices: [
        "Ignore the channel because the videos are three years old and interviewers only read recent posts",
        "Create a second public channel arguing in the comments that those old videos were harmless jokes",
        "Sign into the old channel, make the prank videos private or delete them, and recheck logged out",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Dante runs a logged-out audit before applying to a hospital youth volunteer program. Public results show: (1) his school band concert award, (2) a public bio listing his personal cell phone number and home street, and (3) a public repost mocking patients at a clinic. Which audit response protects both his safety and reputation?",
      choices: [
        "Keep the band award public, remove his phone number and street from the bio, and delete the mocking repost",
        "Delete the band award, keep his phone number visible so recruiters can text him, and hide only his profile picture",
        "Change his display name by one letter while keeping the mocking repost and home street publicly searchable",
      ],
      correct: 0,
      rubric: {
        what: "auditing public profiles from an employer or audience perspective and restricting or removing unsafe or unprofessional content",
        notYet:
          "Checks profiles only while logged in, leaves personal location/contact data exposed, or keeps workplace-harmful public posts visible.",
        partly:
          "Identifies clearly inappropriate posts to delete, needing a prompt to inspect tagged photos, public replies, or exposed personal details.",
        yes: "Uses logged-out audience checks across posts, bios, tags, and privacy settings to remove risks while keeping positive highlights intentional.",
      },
    },
  },

  "aivo.life.10.complete-job-application": {
    materials:
      "master Personal Fact Sheet (dates, addresses, references), practice paper job application, mock online portal form, and proofreading checklist",
    stimulus:
      "Master Personal Fact Sheet (Carry Identical Facts to Paper & Online Forms)\n• Applicant: Maya Alvarez | Phone: (555) 018-4490 | Email: `maya.alvarez@mail.example`\n• Experience: Oakridge Community Library Volunteer (Sep 2024–Jun 2026) | Supervisor: Ms. Elena Park | Duties: Shelved returns, tracked media carts.\n• Availability: Mon/Wed/Fri 3:45 PM–7:00 PM; Sat 9:00 AM–4:00 PM (Total target: 12–15 hrs/week).\n• Pre-Approved References (Permission Confirmed): 1) Ms. Elena Park (Library Coordinator, 555-019-2210) | 2) Mr. David Cho (Horticulture Teacher, 555-019-7741).\n• Form Rules: Use black/blue pen neatly on paper; write \"N/A\" rather than leaving unexplained blanks; match dates and contact details identically across both forms.",
    teach:
      "Applying for part-time jobs often means filling out an online portal form first and then completing a paper application or onboarding sheet at the interview—and hiring managers compare both side by side. Bringing a prepared Master Personal Fact Sheet ensures every date, supervisor name, phone number, and weekly availability window tells the exact same truthful story across both formats. Always ask your references for permission before listing their names and phone numbers so they are ready to speak positively if called. Proofreading every box, using \"N/A\" when a section genuinely does not apply, and double-checking spelling turns your application into proof of workplace accuracy.",
    guided: {
      prompt:
        "Maya submits an online application listing Oakridge Community Library Volunteer from Sep 2024–Jun 2026 and availability Mon/Wed/Fri after 3:45 PM. At the store kiosk, she fills out a matching paper form. Using the Master Personal Fact Sheet, what prevents contradictory records?",
      choices: [
        "Guessing different rough dates on paper so the two applications look freshly written",
        "Copying the exact Sep 2024–Jun 2026 dates, verified reference contacts, and availability from her Master Fact Sheet",
        "Leaving the Experience and Availability boxes completely empty on paper because she already typed them online",
      ],
      correct: 1,
      hint: "A Master Personal Fact Sheet keeps dates, references, and schedule windows 100% consistent across paper and online forms.",
    },
    practice: {
      prompt:
        "On a paper job application for a bakery counter role, there is a section titled \"Commercial Driver's License Number (if applying for delivery van).\" Maya is sixteen and applying strictly for counter service. How should she complete that box cleanly?",
      choices: [
        "Invent a nine-digit placeholder number so the box does not stay empty",
        "Cross out the entire bottom half of the application page with heavy marker",
        "Write \"N/A\" neatly in the box to show she read the line and it does not apply",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each job-application preparation habit to the hiring issue it prevents.",
      pairs: [
        ["Carrying a Master Personal Fact Sheet to interviews", "Mismatched employment dates or misspelled supervisor names"],
        ["Confirming permission with each reference beforehand", "Catching a teacher or coach off guard during a reference call"],
        ["Writing 'N/A' in sections that do not apply to the role", "Looking like you skipped questions by carelessness"],
        ["Proofreading email, phone digits, and signature before submitting", "Missing interview callbacks due to a single typo"],
      ],
    },
    check: {
      prompt:
        "Why is asking a teacher, coach, or volunteer supervisor for permission BEFORE typing their name into the References section an essential vocational norm?",
      choices: [
        "It verifies current contact info and gives each reference time to prepare a helpful reply",
        "It is required so the reference can pay the employer's application processing fee for you",
        "It allows you to list relatives and classmates as official supervisors instead of teachers",
      ],
      correct: 0,
    },
    reteach:
      "Treat a job application—on paper or online—like a single accurate source of truth anchored by your Master Personal Fact Sheet. Before starting, verify you have exact month/year dates, two pre-approved non-family references with current phone/email details, and your real school-safe work availability. Fill every applicable field legibly or accurately, write \"N/A\" on non-applicable sections, and run a final line-by-line check of your contact info and signature before hitting Submit or handing the form across the counter.",
    transfer: {
      setting: "Community recreation center hiring desk",
      prompt:
        "Devon applied online for a Saturday recreation aide job using `devon.cole@mail.example` and listing Mr. Patel (band director) as Reference 1. At check-in, he is handed a paper supplementary form while using dictation/writing tools. While proofreading before handing it back, he spots he wrote `devon.coel@mail.example` and left the Signature line blank. What should he fix?",
      choices: [
        "Hand it in as written since the hiring coordinator can look up his correct email online later",
        "Fix the email typo cleanly (or request a fresh page), sign and date it, and match his portal",
        "Erase Mr. Patel's name and substitute his younger brother's nickname on the paper sheet",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Compare Maya's online application and paper form before she submits them: Online lists Library Volunteer `Sep 2024–Jun 2026`, availability `Mon/Wed/Fri 3:45–7:00 PM`, and pre-approved reference Ms. Elena Park; Paper lists Library Volunteer `2023–2025`, availability `Every day all hours`, and lists her neighbor without asking. Which revision makes both forms job-ready?",
      choices: [
        "Submit both as written because paper forms are filed away without ever being compared to online entries",
        "Change the online form to say 'Every day all hours' even though Maya has high-school classes until 3:15 PM",
        "Update paper to match Sep 2024–Jun 2026, realistic school-safe hours, and pre-approved references",
      ],
      correct: 2,
      rubric: {
        what: "completing paper and online job applications accurately with consistent facts, pre-approved references, and careful proofreading",
        notYet:
          "Submits conflicting dates or schedules across formats, leaves contact typos uncorrected, or lists unasked references.",
        partly:
          "Completes most fields neatly across one format, needing a prompt to reconcile dates, write 'N/A,' or verify reference permission.",
        yes: "Carries identical verified dates, realistic availability, and pre-approved references across both paper and online forms with clean proofreading.",
      },
    },
  },

  "aivo.life.10.cost-of-living-month": {
    materials:
      "local independent-living price sheet, grocery unit-price flyer, calculator, and monthly total worksheet",
    stimulus:
      "Local Monthly Independent-Living Price Sheet (Student Transition Estimate)\n• Shared Apartment Rent Share: $525.00 / month\n• Shared Utilities (electric, water, internet): $85.00 / month\n• Groceries (local store flyer estimate): $65.00 / week (4 weeks = $260.00 / month)\n• Regional Transit Unlimited Monthly Pass: $62.00 / month\n• Mobile Phone Plan (talk, text, data): $35.00 / month\n• Personal Care, Laundry & Household Supplies: $38.00 / month\n• Planning Rule: Convert all weekly figures to monthly (× 4 weeks, noting 5-week months) before summing the monthly baseline.",
    teach:
      "Estimating what it actually costs to live independently starts with pricing real local bills rather than guessing round numbers. Every basic month includes recurring core lines—housing share, utilities, groceries, transit, mobile phone, and personal/household supplies. One common mistake when totaling a month is mixing time units: adding a weekly grocery estimate ($65/week) straight onto monthly rent ($525/month) leaves you nearly $200 short of reality! Converting every weekly expense to a monthly figure first, pricing real local transit passes versus pay-per-ride fares, and summing all recurring lines produces an honest monthly baseline you can compare against real take-home pay.",
    guided: {
      prompt:
        "Using the Local Monthly Independent-Living Price Sheet with a 4-week grocery conversion ($65.00 × 4 = $260.00), what is the exact total recurring baseline for all six monthly categories?",
      choices: [
        "$1,005.00 per month ($525 + $85 + $260 + $62 + $35 + $38)",
        "$810.00 per month ($525 + $85 + $65 + $62 + $35 + $38)",
        "$943.00 per month ($525 + $85 + $260 + $35 + $38, omitting transit)",
      ],
      correct: 0,
      hint: "Add all six monthly lines after converting groceries from $65.00/week to $260.00/month.",
    },
    practice: {
      prompt:
        "Comparing local communication and commuting costs for 44 bus trips per month: Option 1 pairs a $35.00/month phone plan with a $62.00 unlimited monthly transit pass, while Option 2 pairs a $45.00/month phone plan with paying $2.50 per single bus ride. How much does Option 1 save every month?",
      choices: [
        "$10.00 per month, because only the phone plan price differs between the two setups",
        "$58.00 per month ($97.00 total for Option 1 versus $155.00 total for Option 2)",
        "$48.00 per month ($97.00 total for Option 1 versus $145.00 total for Option 2)",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each independent-living cost question to the local pricing calculation that answers it accurately.",
      pairs: [
        ["Turning a $65/week grocery list into a monthly line", "Multiply weekly food estimate by 4 (and plan buffer for 5-week months)"],
        ["Deciding between a $62 pass and $2.50 single rides", "Multiply expected monthly trips by single fare and compare to pass price"],
        ["Splitting $255 total apartment utilities among 3 roommates", "Divide shared monthly utility total equally by 3 ($85 each)"],
        ["Finding money left for savings after core living bills", "Subtract total monthly living baseline from monthly net pay"],
      ],
    },
    check: {
      prompt:
        "Why does adding weekly groceries ($65) directly to monthly rent ($525) without multiplying by 4 produce a dangerous living-cost estimate?",
      choices: [
        "Because landlords charge extra rent penalties whenever tenants shop for groceries weekly",
        "Because supermarkets only sell monthly food bundles and refuse weekly purchases",
        "Because mixing weekly and monthly units hides three weeks of food costs—underestimating the month by $195",
      ],
      correct: 2,
    },
    reteach:
      "Build a trustworthy monthly living total with three straightforward checks: Same Unit, Local Quotes, Full Sum. Same Unit converts every weekly figure (like groceries or laundry) into a monthly amount (× 4) before adding anything. Local Quotes uses real bus-pass fares, actual phone plans, and current local grocery flyers instead of guesses. Full Sum adds housing, utilities, groceries, transit, phone, and supplies together so you see the true monthly floor before committing to any lease or job hours.",
    transfer: {
      setting: "Community college housing comparison",
      prompt:
        "Jordan compares two shared rooms near campus: Room North costs $560/month rent + $65/month utilities + $0 transit (step-free rolling path to class), while Room South costs $495/month rent + $75/month utilities + $72/month regional transit pass. Which option has the lower true monthly cost and by how much?",
      choices: [
        "Room North costs $17.00/month less overall ($625.00 versus $642.00) once utilities and transit are included",
        "Room South costs $65.00/month less overall because its sticker rent is $495.00 instead of $560.00",
        "Both rooms total exactly $630.00 per month once utility shares are divided across the semester",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A young adult prices a basic month locally: Rent Share $480.00, Utilities $70.00, Groceries $55.00/week (4 weeks), Transit Pass $58.00, Mobile Phone $30.00, and Household Supplies $42.00. If monthly Net Pay is $1,060.00, what is the exact monthly living total and remaining buffer for savings or surprises?",
      choices: [
        "Monthly living total is $735.00, leaving $325.00 remaining out of $1,060.00 net pay",
        "Monthly living total is $900.00, leaving $160.00 remaining out of $1,060.00 net pay",
        "Monthly living total is $955.00, leaving $105.00 remaining out of $1,060.00 net pay",
      ],
      correct: 1,
      rubric: {
        what: "pricing real local living expenses, converting weekly costs to monthly figures, and totaling an independent monthly baseline",
        notYet:
          "Adds weekly groceries directly to monthly rent without converting units or omits recurring essentials like utilities and transit.",
        partly:
          "Lists key independent-living categories and prices, needing a calculator check to convert weekly items or compare bundled transit trade-offs.",
        yes: "Converts all weekly costs to monthly accurately, totals every recurring independent-living line, and compares the baseline against net income.",
      },
    },
  },

  "aivo.life.10.debit-versus-credit": {
    materials:
      "debit-versus-credit comparison card, mock credit statement showing APR and minimum due, calculator, and monthly interest worksheet",
    stimulus:
      "Payment Method & Borrowing Comparison Card\n• Debit Card: Withdraws money directly from your own checking account; $0 interest ever; cannot spend past available funds (unless overdraft fees trigger).\n• Credit Card: Borrows money from a card lender up to a credit limit; $0 interest ONLY if you pay the FULL statement balance by the due date.\n• Carrying a $200.00 Unpaid Balance — Monthly Periodic Interest Formula:\n  Monthly Rate = Annual APR ÷ 12 | One-Month Interest = Balance × Monthly Rate\n  Example at 24% APR: Monthly Rate = 24% ÷ 12 = 2% (0.02) -> $200.00 × 0.02 = $4.00 interest added for one month.",
    teach:
      "Debit cards and credit cards look nearly identical at a checkout terminal, yet they move money in completely different ways. Swiping a debit card spends your own money directly out of checking right away, so there is never an interest charge as long as you stay within your available balance. Swiping a credit card borrows money from a lender that you must pay back on a monthly statement. Paying the entire statement balance on or before the due date keeps interest at $0, whereas carrying an unpaid balance—even after making the minimum payment—triggers monthly periodic interest (APR divided by 12) that steadily makes everyday purchases more expensive.",
    guided: {
      prompt:
        "You buy $200.00 in required slip-resistant work boots using a credit card carrying 24% APR (2% monthly periodic rate) and carry that $200.00 balance unpaid for one full billing cycle. Using the formula on the Comparison Card, how much interest is added for that month?",
      choices: [
        "$48.00 in interest for a single month, multiplying $200.00 directly by the full 24% annual rate",
        "$0.00 in interest for the first month, because credit cards only add interest after twelve months",
        "$4.00 in interest for that month ($200.00 × 0.02 monthly rate = $4.00)",
      ],
      correct: 2,
      hint: "Divide 24% APR by 12 months to get the 2% (0.02) monthly periodic rate, then multiply $200.00 by 0.02.",
    },
    practice: {
      prompt:
        "Compare buying $45.00 in groceries with a debit card versus a credit card whose full statement balance you pay off on the due date. How does the immediate cash flow differ between the two cards?",
      choices: [
        "Debit subtracts $45.00 directly from checking now; credit borrows $45.00 from the issuer until you pay the statement in full",
        "Debit borrows $45.00 from the grocery store at 2% interest; credit deducts $45.00 straight from checking immediately",
        "Both cards subtract $45.00 directly from savings and automatically add a $4.00 convenience charge",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each payment trait or statement outcome to either a Debit Card or a Credit Card.",
      pairs: [
        ["Draws funds straight from your checking account balance", "Debit card"],
        ["Charges zero interest on purchases because no money is borrowed", "Debit card"],
        ["Borrows from a lender up to an approved spending limit", "Credit card"],
        ["Adds monthly APR interest if any statement balance carries past due date", "Credit card"],
      ],
    },
    check: {
      prompt:
        "Suppose a student carries a $200.00 unpaid balance on an 18% APR credit card (1.5% monthly periodic rate) for one full month. How much interest accrues for that month, and how could interest have stayed $0.00?",
      choices: [
        "$18.00 accrues for the month, and paying the $15.00 minimum waives every dollar of interest",
        "$3.00 accrues ($200.00 × 0.015), whereas paying the full $200.00 by the due date keeps interest $0",
        "$1.50 accrues ($200.00 ÷ 18), and switching to debit after the due date erases prior interest",
      ],
      correct: 1,
    },
    reteach:
      "Separate debit and credit with two plain words: Debit = Mine Now; Credit = Borrowed Later. Debit pulls cash straight from your checking account with zero interest (just watch Available Balance to avoid overdrafts). Credit lends you money—free ONLY if you pay 100% of the statement balance by the due date. Whenever you carry a balance like $200.00, divide the APR by 12 to find the monthly rate (for example, 24% ÷ 12 = 2%) and multiply by the balance ($200 × 0.02 = $4.00) to see the extra cost of borrowing.",
    transfer: {
      setting: "Emergency phone screen repair",
      prompt:
        "An urgent cracked-screen repair costs $200.00 when checking holds only $140.00. Using debit would decline or trigger an overdraft fee; putting $200.00 on a 30% APR credit card (2.5% monthly periodic rate) and carrying it unpaid for one full month adds how much monthly interest and what one-month payoff total?",
      choices: [
        "$30.00 interest ($200.00 × 0.15) for a $230.00 one-month payoff total",
        "$2.50 interest ($200.00 ÷ 80) for a $202.50 one-month payoff total",
        "$5.00 interest ($200.00 × 0.025) for a $205.00 one-month payoff total",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A credit card statement lists a $200.00 balance at 24% APR (2% monthly rate) and a \"Minimum Payment Due: $25.00.\" A peer claims paying the $25.00 minimum by the due date prevents all interest charges next month. Which explanation states the real rule accurately?",
      choices: [
        "Paying $25.00 avoids a late fee, yet unpaid balances earn interest unless the full $200.00 is paid",
        "Paying the $25.00 minimum waives all interest permanently as long as you stop buying items with the card",
        "Paying $25.00 turns the credit card into a debit card automatically so the remaining $175.00 earns zero interest",
      ],
      correct: 0,
      rubric: {
        what: "distinguishing debit withdrawals from credit borrowing and calculating monthly interest on a carried $200 balance",
        notYet:
          "Confuses debit with borrowing, applies annual APR without dividing by 12, or believes paying the minimum prevents interest.",
        partly:
          "Explains debit versus credit accurately in plain words, needing a calculator cue to convert APR into monthly periodic interest.",
        yes: "Clearly contrasts debit withdrawals with credit borrowing, computes monthly periodic interest on $200 accurately, and states how paying in full avoids interest.",
      },
    },
  },

  "aivo.life.10.laundry-care-tags": {
    materials:
      "garment care-symbol decoding chart, stain-treatment reference card, practice clothing care labels, and washer/dryer setting dial guide",
    stimulus:
      "Garment Care Tag & Stain Treatment Reference Card\n• Wash Tub Symbol: 1 dot = Cold (30°C) | 2 dots = Warm (40°C) | 3 dots = Hot | Line under tub = Gentle/Delicate | Hand in tub = Hand wash only.\n• Bleach Triangle: Empty triangle = Bleach OK | Crossed-out triangle = Do Not Bleach.\n• Drying Square: Circle inside square with 1 dot = Tumble Dry Low | Crossed-out circle in square = Do Not Tumble Dry | Horizontal line inside square = Dry Flat.\n• Stain Rules Before Heat: Blot (never scrub) fresh blood, grass, or chocolate in COLD water first; apply liquid detergent/enzyme pre-treater to cooking oil/grease; NEVER put a still-stained garment into a hot dryer (heat sets stains permanently).",
    teach:
      "Doing your own laundry from stain treatment through drying protects your clothes from shrinking, fading, or permanent stains—saving real money on replacements. Every garment's stitched care tag uses universal symbols telling you water temperature, agitation level, bleach limits, and safe drying methods. Treating stains works best before washing: use cold water and gentle blotting for protein or muddy stains, dab liquid detergent or stain pre-treater on greasy food drops, and always check whether the stain vanished BEFORE moving the item to a dryer. Heat locks untreated stains into fabric fibers permanently and shrinks delicate sweaters when care tags call for flat drying.",
    guided: {
      prompt:
        "During lunch, Priya spills tomato-and-oil pasta sauce on her cotton work polo, whose care tag shows a Wash Tub with 1 dot, a Crossed-Out Triangle, and a Tumble-Dry square with 1 dot. Using the Reference Card, what is Priya's best sequence?",
      choices: [
        "Soak the polo in chlorine bleach and blast it on Hot Wash followed by High Heat Dry",
        "Blot excess sauce, pre-treat with liquid detergent, wash cold without bleach, check stain, then tumble dry low",
        "Toss the stained polo straight into a hot dryer first to bake the oil loose before washing",
      ],
      correct: 1,
      hint: "Decode the three tag symbols (1-dot tub = cold, crossed triangle = no bleach, 1-dot dryer = low heat) and treat the oil stain before drying.",
    },
    practice: {
      prompt:
        "After cold-washing a light gray hoodie that had a fresh grass stain on the sleeve, Andre pulls it from the washer and sees a faint green mark is still visible. What should Andre do next?",
      choices: [
        "Run it through two high-heat dryer cycles so warm air evaporates the green pigment",
        "Pour undiluted chlorine bleach over the gray sleeve even though the tag forbids bleach",
        "Keep it out of the dryer, reapply stain pre-treater, and rewash in cold water before drying",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each garment care-tag symbol or stain situation to the safe laundry choice it requires.",
      pairs: [
        ["Wash tub with 1 dot and underline", "Cold water on Gentle or Delicate cycle"],
        ["Square with a single horizontal line inside", "Reshape and lay flat to air dry (no tumble dryer)"],
        ["Crossed-out triangle symbol", "Skip chlorine bleach completely"],
        ["Fresh nosebleed spot on a white collar", "Rinse and blot in cold water right away (never hot)"],
      ],
    },
    check: {
      prompt:
        "Why does a knit wool sweater's care tag display a Hand-in-Tub symbol plus a Square with a Horizontal Line (Dry Flat) instead of a regular tumble-dry icon?",
      choices: [
        "Because hot agitation and hanging wet heavy wool causes shrinking, felting, and stretched-out shoulders",
        "Because wool garments cannot get wet with water under any circumstances",
        "Because washing machines automatically lock their doors whenever wool sweaters are placed inside",
      ],
      correct: 0,
    },
    reteach:
      "Resolve every laundry decision with two fast glances before pressing Start. First glance—Stain Check: blot gently (do not rub hard), rinse protein/blood/mud stains in cold water, dab detergent onto grease/oil, and never let a visible stain enter a hot dryer. Second glance—Tag Check: read the tub (water temp/cycle), the triangle (bleach yes/no), and the square (tumble low vs. dry flat). Following the gentlest label in a mixed load keeps every piece wearable.",
    transfer: {
      setting: "Shared apartment laundry room",
      prompt:
        "Sam loads a dark-colors basket containing athletic jerseys tagged '1-dot wash tub, crossed-out tumble-dry circle, crossed-out triangle' plus cotton jeans tagged '2-dot wash tub, 1-dot tumble dry.' How should Sam wash and dry these safely without ruining the jerseys?",
      choices: [
        "Wash the dark load on Hot with chlorine bleach and tumble dry everything together on High Heat",
        "Wash cold without bleach, pull jerseys out to air-dry, and tumble dry the cotton jeans on Low",
        "Tumble dry the athletic jerseys on High Heat first before putting the jeans into the washing tub",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "You get cooking oil on a favorite dark sweatshirt whose stitched care label shows: Wash Tub with 1 dot, Crossed-Out Triangle, and Square with Crossed-Out Circle (Do Not Tumble Dry). Which complete plan resolves both the stain and care-tag constraints?",
      choices: [
        "Scrub vigorously with hot water and chlorine bleach, wash hot, and tumble dry high for 60 minutes",
        "Wash cold with no pre-treatment and put it straight into a hot dryer even if the oil spot remains visible",
        "Blot oil, pre-treat with detergent, wash cold without bleach, check the spot, and air-dry flat",
      ],
      correct: 2,
      rubric: {
        what: "selecting appropriate stain pre-treatment and matching washer/dryer settings to garment care-tag symbols",
        notYet:
          "Places visibly stained items into heat drying, uses bleach against tag symbols, or ignores delicate/flat-dry restrictions.",
        partly:
          "Decodes wash temperature or bleach symbols accurately, needing a prompt to adjust drying methods or re-treat lingering stains before drying.",
        yes: "Applies stain-specific pre-treatment before heat and accurately matches water temp, bleach, and drying settings to garment care labels.",
      },
    },
  },

  "aivo.life.10.lead-own-meeting": {
    materials:
      "full student-led IEP agenda packet, guest invitation checklist, prepared slide deck or binder, AAC/presentation cards, and action-item tracker",
    stimulus:
      "Student-Led IEP / Person-Centered Meeting Plan (Grade 10)\n• Invited Guests (Confirmed 1 Week Prior): Guardian, Case Manager, Algebra Teacher, Transition Specialist, Optional Peer/Mentor.\n• Meeting Flow (Student Chair):\n  1. Welcome & Introductions -> State meeting purpose and invited roles.\n  2. Progress & Prepared Materials -> Share work samples, grade trend, and working accommodations.\n  3. Decision #1 (Course & Career Path) -> Choose Grade 11 vocational elective + job-shadow track.\n  4. Decision #2 (Supports & Access) -> Update classroom/testing accommodations for next year.\n  5. Follow-Up & Action Tracker -> Name WHO owns each task and BY WHAT DATE before adjourning.",
    teach:
      "By Grade 10, leading your entire IEP or person-centered planning meeting shifts you from guest to chairperson of your own future. Leading a full meeting starts days beforehand: inviting the right team members, organizing your concrete materials (slides, binder tabs, work artifacts, or programmed AAC boards), and sharing a clear multi-item agenda so everyone knows the flow. During the meeting, you guide more than one real decision—such as choosing next year's career coursework AND updating accommodations—while keeping discussion moving gently if a side topic drags on. Closing with a written Action Tracker naming who owns each follow-up step and its deadline guarantees good ideas actually happen.",
    guided: {
      prompt:
        "Using the Student-Led IEP / Person-Centered Meeting Plan, Kai has guided the team through Welcome, Prepared Materials, and Decision #1 (Grade 11 culinary elective), and ten minutes remain. What keeps Kai's meeting complete and effective?",
      choices: [
        "Guide Decision #2 on next year's supports, then record who owns each follow-up step and its due date before adjourning",
        "End the meeting immediately after Decision #1 so nobody has to discuss accommodations or deadlines",
        "Hand the binder to the case manager and wait silently for adults to decide the remaining items after Kai leaves",
      ],
      correct: 0,
      hint: "Look at Steps 4 and 5 of the Meeting Plan—guiding multiple decisions and assigning clear follow-up owners closes the loop.",
    },
    practice: {
      prompt:
        "One week before leading her person-centered transition meeting, Elena realizes her school-based job supervisor has crucial observations about her workplace supports, yet that supervisor is not yet on the meeting invite list. What is Elena's proactive leadership move?",
      choices: [
        "Skip inviting the supervisor and guess what the supervisor might have recommended during the meeting",
        "Invite the supervisor early with her case manager, share the agenda, and request attendance or notes",
        "Cancel the entire IEP meeting indefinitely without notifying any of the other invited team guests",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each student chairperson move during an IEP or person-centered meeting to its leadership function.",
      pairs: [
        ["Sending the agenda and inviting key mentors one week early", "Preparing guests and setting shared expectations"],
        ["Showing a graded lab rubric alongside an accommodation chart", "Anchoring decisions in concrete personal evidence"],
        ["Guiding the group from course selection into testing supports", "Steering multiple agenda decisions within the time block"],
        ["Reading back 'Ms. Diaz sends tech-center form by Nov 20'", "Locking in clear follow-up owners and target dates"],
      ],
    },
    check: {
      prompt:
        "Why does recording WHO will complete each follow-up action and BY WHEN at the close of your meeting matter so much?",
      choices: [
        "Because school rules forbid teachers from talking during meetings unless deadlines are shouted aloud",
        "Because writing down follow-up names means the student no longer needs to attend next year's meeting",
        "Because vague promises like 'we'll check on internships' often stall without a named owner and date",
      ],
      correct: 2,
    },
    reteach:
      "Lead your full meeting smoothly with a four-part chairperson toolkit—using voice, slides, printed cards, or AAC. First, Invite & Prep: bring the right people and concrete work materials. Second, Run the Agenda: open each numbered item clearly so you guide at least two decisions (like classes and supports). Third, Steer Kindly: if side chatter takes over, park it on a notes list and return to the agenda. Fourth, Lock Follow-Up: verify every action item has an owner and a date before saying thank you.",
    transfer: {
      setting: "Post-high-school transition summit",
      prompt:
        "Using pre-built slides and switch-controlled speech output, Devon chairs his Grade 10 transition review with his aunt, counselor, and vocational coach. Midway through Decision #1 (summer work placement), two adults start debating district bus funding for ten minutes. How can Devon steer his meeting cleanly?",
      choices: [
        "Log the bus item for the coach's follow-up tracker and guide the team into Decision #2 on supports",
        "Turn off his presentation slides and let the bus-funding debate fill the rest of the scheduled hour",
        "Walk out of the conference room right away without confirming either decision or any follow-up dates",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Sofia is preparing to chair her full Grade 10 IEP meeting to make two key decisions: enrolling in the Grade 11 Graphic Design pathway and adding digital magnifier access for geometry exams. Which meeting plan shows complete chairperson leadership from start to follow-up?",
      choices: [
        "Show up without notes, ask the counselor to write an agenda on the spot, and leave before follow-up tasks are assigned",
        "Confirm guests and materials, lead both pathway and magnifier decisions, and assign follow-up owners and due dates",
        "Email her favorite design poster to one teacher the night before and ask everyone to vote without holding a discussion",
      ],
      correct: 1,
      rubric: {
        what: "leading an IEP or person-centered meeting with invited guests, prepared materials, multiple guided decisions, and assigned follow-up",
        notYet:
          "Relies on adults to run the agenda, arrives without supporting materials, or adjourns without capturing follow-up owners.",
        partly:
          "Opens the meeting and guides one decision using prepared notes or AAC, needing a prompt to steer tangents or assign follow-up deadlines.",
        yes: "Prepares guests and concrete materials, guides multiple agenda decisions smoothly across access modes, and locks in named follow-up owners and dates.",
      },
    },
  },

  "aivo.life.10.medication-safety-own": {
    materials:
      "personal medication dose log, mock prescription bottle label, pharmacist/prescriber question card, and daily reminder checklist",
    stimulus:
      "Personal Prescription Safety & Dose Log Card (Approved Plan — Alex Rivera)\n• Label Check Every Time: 1) Confirm YOUR exact full name on the bottle | 2) Confirm medication name & strength | 3) Confirm scheduled dose & time | 4) Never share your prescription or take anyone else's.\n• Sample Log (Oct 14–15):\n  - Oct 14 | 8:00 AM | Prescribed Daily Med (1 tablet) | Taken & Logged: [X] 8:04 AM\n  - Oct 15 | 8:00 AM | Prescribed Daily Med (1 tablet) | Taken & Logged: [ ] (Not yet logged)\n• Missed-Dose or Uncertainty Rule: NEVER double up doses on your own; check your approved written care plan or ask your prescriber, pharmacist, or guardian.",
    teach:
      "Managing your own daily prescription safely is a major Grade 10 milestone built on strict, zero-guesswork habits. Before taking any dose, check the printed pharmacy label to verify your own full name, exact medication, and scheduled amount—bottles in shared family cabinets often look identical from across the counter. Never share your prescription with a friend or try someone else's medication, even if symptoms sound similar, because prescriptions are matched to one individual's body, allergies, and medical history. Logging each dose the exact moment you take it prevents accidental double-dosing, and whenever a dose is missed or unclear, checking your approved plan or asking a pharmacist, prescriber, or trusted adult keeps you safe.",
    guided: {
      prompt:
        "At 8:15 AM on Oct 15, Alex opens the cabinet and sees two identical orange prescription bottles—one labeled \"Alex Rivera\" and one labeled \"Jordan Rivera\" (same pharmacy). Following the Label Check on the Safety Card, what must Alex do before taking and logging the morning dose?",
      choices: [
        "Grab whichever bottle sits in front because identical orange bottles from the same pharmacy hold the same pills",
        "Pour one tablet from each orange bottle just to be certain neither family prescription gets skipped today",
        "Check full patient name, drug, and dose to confirm Alex Rivera's bottle, then log the dose right away",
      ],
      correct: 2,
      hint: "Follow Label Check Step 1 through Step 3 before opening the cap, then check off Oct 15 on the dose log right after taking it.",
    },
    practice: {
      prompt:
        "At lunch, a friend with a pounding migraine asks Maya to share one of Maya's prescribed daily headache tablets because they forgot their own medicine at home. What is the safe, firm boundary under personal medication safety?",
      choices: [
        "Refuse clearly—never share prescriptions—and suggest the school nurse or calling their guardian",
        "Give the friend half a tablet since cutting a prescription pill in half makes it safe for anyone",
        "Lend the full bottle for the afternoon as long as the friend promises to return it before bus dismissal",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each medication situation to the safe personal-management rule that governs it.",
      pairs: [
        ["Logging the exact time immediately after swallowing a morning dose", "Prevents accidental double-dosing later in the morning"],
        ["Realizing at 2:00 PM that you missed an 8:00 AM scheduled dose", "Check approved plan or ask prescriber/pharmacist—never double up blindly"],
        ["Classmate offers one of their focus pills before a big exam", "Refuse—take only medications prescribed specifically for you"],
        ["Picking up a refill bottle from the pharmacy bag at home", "Verify your full name, pill name, and printed instructions on the label"],
      ],
    },
    check: {
      prompt:
        "At 8:30 AM, Sam cannot remember whether he already took his 8:00 AM daily tablet, and his medication log box for today is blank because he sometimes forgets to check it off until night. Why does logging IMMEDIATELY at the moment you take a dose prevent real harm?",
      choices: [
        "Because pharmacies lock your refill account unless you log doses on a public social feed",
        "Because an instant timestamp confirms today's dose was taken, preventing risky double-dosing",
        "Because taking a double dose automatically counts toward tomorrow's schedule if you log both",
      ],
      correct: 1,
    },
    reteach:
      "Protect your health with four non-negotiable prescription checks: Mine Only, Read Label, Log Now, Ask First. Mine Only means zero sharing in either direction. Read Label checks your exact full name, medication name, and dose every single time. Log Now checks off your paper chart, pill-organizer day, or phone tracker right as you take it so you never guess later. Ask First means checking your approved care plan or calling your pharmacist, doctor, or guardian whenever a dose is missed, dropped, or confusing.",
    transfer: {
      setting: "Overnight youth leadership retreat",
      prompt:
        "Before leaving for a three-day student leadership camp, Nina packs her prescription in its original labeled pharmacy bottle rather than a loose unmarked zip bag, along with her written dose log. At camp, she accidentally drops a morning tablet onto a dirty cabin floor. What is her safest next step?",
      choices: [
        "Take two tablets at dinner tonight so she makes up for the morning tablet dropped on the cabin floor",
        "Ask a cabinmate taking a different daily prescription to lend her one spare tablet for the morning",
        "Leave the floor pill untouched, avoid guessing, and check with the camp nurse, guardian, or pharmacist",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Look at Alex's Personal Prescription Safety Card on Oct 15: the 8:00 AM box is still unchecked at 8:20 AM, Alex verifies the bottle says \"Alex Rivera\" with the exact prescribed drug and 1-tablet dose, and notices a text from a cousin asking if they can borrow two tablets until Friday. Which response shows complete personal medication safety?",
      choices: [
        "Take 1 verified tablet, log the Oct 15 timestamp immediately, and refuse to share any tablets",
        "Take 1 tablet without marking the log, and set two tablets aside in an unmarked envelope for the cousin",
        "Skip checking the bottle name since it sits on Alex's dresser, take 2 tablets for safety, and reply later",
      ],
      correct: 0,
      rubric: {
        what: "verifying personal prescription labels, refusing to share medications, logging doses promptly, and escalating missed-dose questions safely",
        notYet:
          "Takes medicine without checking patient name, doubles up missed doses independently, or agrees to share prescriptions.",
        partly:
          "Follows the never-share rule and checks labels, needing a cue to log doses immediately or consult a pharmacist/plan for missed doses.",
        yes: "Verifies own name and dose on every label, logs doses at the exact moment taken, never shares, and consults approved plans or professionals when unsure.",
      },
    },
  },

  "aivo.life.10.navigate-multi-floor": {
    materials:
      "multi-floor medical/civic building directory, elevator-bank panel diagram, hallway room-range sign cards, and accessible-route map",
    stimulus:
      "Civic & Medical Plaza — Main Lobby Building Directory\n• Floor Number Rule: First digit of a 3-digit suite number shows the floor (e.g., Suite 412 -> 4th Floor; Suite 208 -> 2nd Floor; Suite B10 -> Basement).\n• Directory Listings:\n  - Oakridge Dental Associates ......... Suite 208 (Elevators A–B, West Wing)\n  - Youth Employment Office ............ Suite 315 (Elevators A–B, East Wing)\n  - Vision & Hearing Center ............ Suite 412 (Elevators C–D, North Hall)\n  - Accessible Restrooms & Security .... Floor 1 Main Lobby (Next to Elevators A–B)\n• Hallway Sign Example (4th Floor): \"<-- Suites 401–410 | Suites 411–425 -->\"",
    teach:
      "Walking or rolling into a large multi-floor medical building or civic office center feels far less overwhelming once you know how building numbering works. Almost every multi-story building follows a clear code: the first digit of a three-digit suite number tells you the exact floor, while lobby directories pair each office name with the right elevator bank and wing. Stepping off the elevator, look straight across at the mounted hallway range sign—such as \"Suites 401–410 left | Suites 411–425 right\"—so you pick the right corridor on the first try. If an elevator is out of service or a suite number skips unexpectedly, lobby security or the information desk is right there to give you an accessible alternate route.",
    guided: {
      prompt:
        "Using the Civic & Medical Plaza Main Lobby Directory and 4th-Floor Hallway Sign, you have an appointment at the Vision & Hearing Center (Suite 412). Which step-by-step route takes you directly to the office entrance?",
      choices: [
        "Take Elevators A–B to Floor 2, turn into the West Wing, and look for Room 412",
        "Take Elevators C–D to Floor 4, read the hallway range sign, and turn right toward Suites 411–425",
        "Take Elevators C–D to Floor 4 and turn left toward Suites 401–410 until the hallway ends",
      ],
      correct: 1,
      hint: "Match Suite 412 to its elevator bank on the directory, then check which arrow covers number 412 on the 4th-floor sign.",
    },
    practice: {
      prompt:
        "Maya uses a power wheelchair and needs to reach the Youth Employment Office (Suite 315) via Elevators A–B. When she reaches Elevators A–B on Floor 1, a yellow barrier states \"Elevators A–B Temporarily Under Maintenance — Use Elevators C–D for All Floors.\" What is her best accessible navigation move?",
      choices: [
        "Leave the building and cancel her appointment because Elevators A–B are closed right now",
        "Push past the yellow maintenance cones to inspect the locked emergency service stairwell",
        "Take Elevators C–D to Floor 3 and follow room-range signs (or ask Security) to Suite 315",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each multi-floor building navigation clue to what it tells you immediately.",
      pairs: [
        ["Suite number 315 on an appointment card", "Office is located on the 3rd Floor"],
        ["Lobby directory listing 'Elevators C–D'", "Which elevator bank reaches your destination wing"],
        ["Wall sign reading 'Suites 411–425 -->'", "Turn right from the elevator to reach Suite 412"],
        ["Suite number B10 on a clinic map", "Office is located on the Basement / Lower Level"],
      ],
    },
    check: {
      prompt:
        "You exit the elevator onto Floor 2 looking for Oakridge Dental Associates (Suite 208) and see a corridor sign pointing left for \"Suites 201–215\" and right for \"Suites 216–230.\" Why check that sign right outside the elevator doors before starting down a wing?",
      choices: [
        "Because matching the suite range confirms the right wing immediately and avoids backtracking",
        "Because odd-numbered suites are always located on a completely different floor from even-numbered suites",
        "Because elevator doors lock permanently unless visitors scan hallway plaques within one minute",
      ],
      correct: 0,
    },
    reteach:
      "Navigate any multi-floor building with a calm three-sign chain: Lobby Directory -> Elevator Bank -> Corridor Range Sign. First, pause at the lobby directory to confirm both the suite number and which elevator bank serves that floor (first digit = floor). Second, ride the elevator to that floor and check the button or Braille/audio floor announcement. Third, stop right outside the elevator doors to match your suite number into the left or right hallway range arrow—and check with lobby security anytime a directory looks outdated.",
    transfer: {
      setting: "County courthouse & records annex",
      prompt:
        "At a five-story civic center, Eli needs the Permit Verification Desk in Suite 518. The lobby directory reads \"Permit Verification: Suite 518 — South Elevators.\" Exiting the South Elevators on Floor 5, the wall sign shows \"<-- Suites 500–514 | Suites 515–530 -->\" with even numbers on the left side of the corridor. Which path reaches Suite 518 directly?",
      choices: [
        "Turn left toward Suites 500–514 and check the office doors along the right corridor wall",
        "Turn right toward Suites 515–530 and check the left wall of the corridor for Suite 518",
        "Ride back down to Floor 1 because 518 is not printed individually on the hallway range sign",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "You arrive at Civic & Medical Plaza to pick up an intake packet from the Youth Employment Office (Suite 315) and want to stop at an accessible restroom first. Using the Main Lobby Directory, which complete plan gets you there smoothly?",
      choices: [
        "Ride Elevators C–D to Floor 4 first to search for an accessible restroom, then take the stairs down to Suite 315",
        "Ride Elevators A–B straight up to Floor 15 because Suite 315 ends in 15 and ask lobby staff later",
        "Use the Floor 1 accessible restroom by Elevators A–B, ride A–B to Floor 3, and follow East Wing signs",
      ],
      correct: 2,
      rubric: {
        what: "decoding multi-floor building directories, elevator banks, floor numbering, and corridor range signs to reach an accessible office",
        notYet:
          "Confuses the floor digit with the room digit, ignores elevator-bank listings, or walks down hallways without checking range signs.",
        partly:
          "Identifies the correct floor from the suite number, needing a prompt to match elevator banks or read hallway range arrows.",
        yes: "Reads directory listings, selects the right accessible elevator bank, decodes floor and range signs accurately, and adapts smoothly if an elevator is closed.",
      },
    },
  },

  "aivo.life.10.pay-bill-on-time": {
    materials:
      "practice utility and mobile-phone bills, bill-payment log sheet, monthly calendar, calculator, and confirmation-storage folder",
    stimulus:
      "Practice Mobile Phone Statement — MetroLink Wireless\n• Account Number: `ML-9048-221` | Billing Period: Oct 1–Oct 31\n• Exact Amount Due: $38.40 | Due Date: Friday, Nov 21 (by 5:00 PM)\n• Late Fee If Received After Due Date: +$10.00 (total rises to $48.40)\n• Processing Rule: Online bank (ACH) payments take 2 business days to clear; submit at least 2 business days ahead and record the Confirmation Code, Amount Paid, and Date in your Bill Log.",
    teach:
      "Paying a recurring bill on time protects your bank balance from unnecessary late fees and guards against service shutoffs or damaged credit history later. Reading a bill carefully means checking four key details before submitting payment: your exact account number, the exact dollar-and-cent amount due, the due date, and how many business days the payment method takes to process. Clicking Submit on the afternoon of the due date can still post late if an online bank transfer needs two business days to clear. Finally, saving the confirmation code alongside the date and dollar amount in your Bill Log gives you indisputable proof if a billing mistake ever appears on next month's statement.",
    guided: {
      prompt:
        "Using the MetroLink Wireless Statement, your $38.40 bill is due Friday, Nov 21, and online bank transfers require 2 business days to process. What is the latest date to submit the payment so it posts on time without triggering the $10.00 late fee?",
      choices: [
        "Wednesday, Nov 19 (allowing Thursday Nov 20 and Friday Nov 21 as two full business days)",
        "Friday, Nov 21 at 11:55 PM, because submitting on the same calendar date always counts as instant",
        "Monday, Nov 24, because phone providers waive late fees during the weekend after a due date",
      ],
      correct: 0,
      hint: "Count backward 2 business days from Friday, Nov 21 (skipping weekends if needed) to find the latest safe submission date.",
    },
    practice: {
      prompt:
        "After paying $38.40 on Wednesday, Nov 19, the MetroLink Wireless portal displays Confirmation #ML74K92P and timestamp Nov 19, 4:10 PM. Which trio of details belongs inside your Bill Log right away?",
      choices: [
        "Only the company logo, the customer service phone number, and your home Wi-Fi password",
        "Confirmation #ML74K92P, exact amount $38.40, and submission date Nov 19",
        "Only the word 'Paid' scribbled on a sticky note without the code, date, or dollar amount",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each bill-payment verification check to the costly mistake it prevents.",
      pairs: [
        ["Submitting 2+ business days before the printed due date", "Avoiding late penalties caused by bank processing delays"],
        ["Double-checking every digit of the Account Number", "Crediting your $38.40 payment to someone else's account"],
        ["Entering exact dollars and cents ($38.40, not $38.00)", "Leaving a small unpaid balance that triggers a late fee"],
        ["Saving the 8-character Confirmation Code and payment date", "Having verifiable proof if next month's bill misreports payment"],
      ],
    },
    check: {
      prompt:
        "When December's MetroLink Wireless bill arrives, it erroneously includes a $10.00 late charge claiming November's $38.40 payment arrived late. How does your saved Bill Log resolve the billing error?",
      choices: [
        "It lets you skip paying December's bill completely without contacting MetroLink Wireless",
        "It forces your bank to refund the $38.40 phone service even though you used the phone all month",
        "It proves Confirmation #ML74K92P, Nov 19 date, and $38.40 amount so support removes the $10.00 fee",
      ],
      correct: 2,
    },
    reteach:
      "Run every monthly bill through a steady four-step loop: Read, Schedule, Double-Check, Log. Read the exact account number, dollars-and-cents amount due, and due date. Schedule the payment at least two business days early (and check Available Balance in checking first). Double-Check the account digits and exact amount right before hitting Submit. Log the confirmation number, date, and amount—or save a PDF screenshot—in your Bill Log immediately.",
    transfer: {
      setting: "Community recreation locker fee",
      prompt:
        "Liam receives a quarterly recreation-center locker statement for $24.75 due Thursday, March 12, carrying a $5.00 late fee afterward, and ACH online payments need 2 business days to clear. Which plan ensures Liam pays exactly $24.75 and keeps solid records?",
      choices: [
        "Submit $24.75 by Tuesday, March 10 with his locker ID and record the confirmation code",
        "Submit $24.00 on Thursday evening, March 12 and ignore the remaining 75 cents until next quarter",
        "Wait until Friday, March 13 so he can pay $29.75 in person without writing down any receipt number",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Before paying her $52.60 shared internet bill due Friday, Dec 12 (2-business-day processing, real Account #8813), Nora checks the payment form on Dec 10 and notices the account field reads `8831` and the payment amount defaulted to `$0.00`. What complete sequence ensures accurate on-time payment?",
      choices: [
        "Click Submit immediately on Dec 10 so the date posts early, then email the company next week about the typo",
        "Fix account to `8813`, enter `$52.60`, check funds, submit on Dec 10, and log the confirmation code",
        "Leave `$0.00` entered until Dec 12 afternoon, fix the account number to `8813`, and close the page without recording confirmation",
      ],
      correct: 1,
      rubric: {
        what: "matching bill details, factoring in processing lead time, submitting exact on-time payment, and saving confirmation records",
        notYet:
          "Submits past processing deadlines, overlooks account-number or amount mismatches, or discards confirmation records.",
        partly:
          "Pays the exact bill amount before the due date, needing a prompt to check processing lead days or log full confirmation details.",
        yes: "Verifies account ID, exact dollars and cents, and processing days beforehand, pays on time, and records confirmation code, date, and amount.",
      },
    },
  },

  "aivo.life.10.plan-unfamiliar-trip": {
    materials:
      "transit trip-planner app screen, service-alert printout, unfamiliar-trip worksheet with Primary + Backup columns, and accessible-stop checklist",
    stimulus:
      "Unfamiliar Destination Trip Sheet — Westside Technical Training Center (640 Harbor Rd)\n• Target Arrival: Saturday 9:30 AM (leave 15-min arrival buffer -> aim for 9:15 AM arrival).\n• Primary Plan (Transit App — Verified Live Alerts):\n  - 8:30 AM: Board Bus 9 Westbound at Central & Main (every 20 min; low-floor wheelchair ramp).\n  - 8:55 AM: Transfer at Harbor Station to Shuttle H2 (7-min transfer buffer -> departs 9:02 AM).\n  - 9:14 AM: Exit at Harbor & 6th -> 2-block paved sidewalk with curb ramps to 640 Harbor Rd.\n• Backup Option (Pre-Planned Before Leaving):\n  - If Shuttle H2 is canceled or delayed >15 min -> Board Bus 15 South from Harbor Station Bay C (runs every 15 min; drops 3 blocks east) OR call/text pre-approved backup driver (Uncle Ray) from Harbor Station lobby.",
    teach:
      "Traveling somewhere you have never been before demands more planning than riding a familiar daily route, because you cannot rely on muscle memory for landmarks or transfer timing. Start by verifying the destination's exact address in a transit app, checking live service alerts (especially on weekends when buses run less often or detour for construction), and building a realistic buffer for transfers and arrival. Always check accessibility notes such as elevator outages or low-floor bus ramps if you use mobility aids. Finally, write down ONE concrete backup option before walking out the door—an alternate bus line or pre-arranged ride—so a sudden service disruption never strands you.",
    guided: {
      prompt:
        "Reviewing the Unfamiliar Destination Trip Sheet for Saturday's 9:30 AM visit to 640 Harbor Rd, you arrive at Harbor Station at 8:55 AM and see a live alert announcing Shuttle H2 is suspended for street paving. Which pre-planned fallback matches the Trip Sheet?",
      choices: [
        "Sit silently on the closed Shuttle H2 curb for an hour hoping the paving crew finishes early",
        "Start walking down an unmapped industrial highway shoulder without checking alternate bus routes",
        "Switch to the pre-planned Bus 15 South from Bay C (or contact Uncle Ray from the staffed station lobby)",
      ],
      correct: 2,
      hint: "Look under Backup Option on the Trip Sheet—the fallback route and backup contact were both verified before leaving home.",
    },
    practice: {
      prompt:
        "Why is checking weekend schedules and live transit service alerts the evening before—and again 30 minutes before leaving—so critical for an unfamiliar Saturday trip?",
      choices: [
        "Because weekend headways are often longer and sudden detours or elevator outages can break tight transfers",
        "Because transit apps erase all street addresses on Saturday mornings unless refreshed twelve times",
        "Because buses charge double fare whenever riders fail to check alerts on Friday night",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each step of planning a trip to an unfamiliar destination to the travel risk it addresses.",
      pairs: [
        ["Targeting 9:15 AM arrival for a 9:30 AM appointment", "Building cushion for unfamiliar building entrances or minor delays"],
        ["Confirming 7-minute transfer margin instead of 1-minute gap", "Preventing missed connections when the first bus hits traffic"],
        ["Checking elevator and step-free curb alerts along the route", "Ensuring continuous accessible travel from start to door"],
        ["Saving Bus 15 Bay C and backup contact on an offline note", "Keeping your fallback usable even if cell data drops"],
      ],
    },
    check: {
      prompt:
        "On a transit app, Route A offers a 2-minute transfer between Bus 9 and Shuttle H2 (arriving 9:28 AM for a 9:30 AM check-in), while Route B leaves 15 minutes earlier with a 7-minute transfer buffer and arrives at 9:14 AM. Which choice fits a first-time trip better?",
      choices: [
        "Route A, because arriving two minutes before check-in leaves zero waiting time outside",
        "Route B, because an unfamiliar transfer and building entrance need breathing room so one red light does not make you late",
        "Neither route—skip looking at arrival times and simply board the first bus that passes Central & Main",
      ],
      correct: 1,
    },
    reteach:
      "Plan every brand-new trip on a simple two-column card: Plan A and Plan B. For Plan A, verify the exact street address, check live alerts and accessibility status, pick departures with comfortable transfer buffers, and save screenshots offline in case your phone loses signal. For Plan B, identify one alternate transit line or pre-agreed backup ride plus a safe indoor wait landmark near the transfer hub before you ever lock your front door.",
    transfer: {
      setting: "First interview across town",
      prompt:
        "Zoe is visiting a new veterinary clinic across town for a volunteer orientation on Sunday afternoon. Her transit app shows Light Rail Green Line -> Bus 44, plus a live banner warning \"Green Line Elevator at West Station Out of Service.\" Zoe uses a walker and cannot climb long station stairs. What should she do before leaving?",
      choices: [
        "Ignore the elevator alert and hope someone at West Station will carry her walker up two flights",
        "Cancel the volunteer orientation permanently without checking alternate ground-level bus routes",
        "Replan in the app using an accessible street-level bus route with curb ramps and note a backup contact ride",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Before taking his first trip to an unfamiliar community art studio for a 1:00 PM workshop, Mateo writes a trip plan. Which complete plan demonstrates verified routing plus a workable fallback?",
      choices: [
        "Save Bus 4 -> Bus 19 arriving 12:42 PM after checking alerts, verify ramps, and list Bus 22 plus sister as backup",
        "Type the studio name into maps as he walks out the door at 12:35 PM with 6% phone battery and zero alternate route",
        "Memorize only the studio's neighborhood name without checking transfer stops, live service alerts, or a backup option",
      ],
      correct: 0,
      rubric: {
        what: "planning an unfamiliar transit trip with verified schedules, live alerts, buffers, and a pre-selected backup option",
        notYet:
          "Departs without checking live alerts or transfer timing, ignores accessibility notices, or lacks any backup option.",
        partly:
          "Maps a workable primary route in a transit app, needing a prompt to add arrival buffers, offline notes, or a concrete backup option.",
        yes: "Verifies primary route, live alerts, accessibility, and arrival buffers ahead of time and prepares a specific backup route or contact.",
      },
    },
  },

  "aivo.life.10.refuse-pressure-sales": {
    materials:
      "practiced refusal-line pocket card, pressure-tactic red-flag chart, and independent-verification checklist",
    stimulus:
      "Pressure-Sales & In-Person Scam Defense Card\n• Classic Pressure Red Flags:\n  1. Artificial Urgency: \"This deal vanishes the second you step away—sign right now!\"\n  2. Unsolicited 'Free Gift' Hook: Handing you a CD, bracelet, or lotion sample then demanding a \"$20 donation.\"\n  3. Doorstep / Street Cash Demand: Pushing cash, gift cards, or phone banking transfers without verifiable credentials.\n• Practiced Refusal & Exit Lines (Voice, Gesture, or AAC Display):\n  - \"No thank you, I never make same-day buying decisions.\"\n  - \"I don't sign or pay at the door—please leave a printed flyer if you have one.\"\n• Exit Rule: Keep walking calmly or close and lock the door—you do NOT owe a stranger an argument or explanation.",
    teach:
      "High-pressure salespeople and in-person scammers rely on one psychological lever: forcing an immediate decision before you have time to think, compare prices, or check with someone you trust. Whether someone approaches you at a mall kiosk, outside a transit station with a \"free\" item, or on your front porch claiming a one-hour utility discount, artificial urgency is your cue to slow down and step away. Rehearsing two neutral, polite refusal lines ahead of time—spoken, signed, or displayed on an AAC screen—lets you exit smoothly without getting pulled into guilt trips or long debates. Any legitimate business or charity welcomes you taking information home to verify independently.",
    guided: {
      prompt:
        "Walking past a mall kiosk, a vendor squirts lotion toward your hand, calls out \"Today only—buy two jars for $90 right now before my manager leaves!\" and reaches for your debit card. Following the Defense Card, what is your best response?",
      choices: [
        "Pull out your debit card quickly because $90 might be a bargain before the manager walks off",
        "Keep moving calmly, say \"No thank you, I never make same-day decisions,\" and walk away without stopping",
        "Stop for fifteen minutes to explain your full monthly budget so the vendor understands why you cannot buy",
      ],
      correct: 1,
      hint: "Spot the Artificial Urgency red flag and use one short practiced exit line while continuing to walk away.",
    },
    practice: {
      prompt:
        "Outside a grocery store, a stranger presses a bracelet into Tariq's hand saying \"It's free for you!\" and then immediately demands a $15 cash \"charity donation\" while blocking his step slightly. What protects Tariq cleanly?",
      choices: [
        "Hand over $15 in cash immediately because touching the bracelet legally obligates him to pay",
        "Open his mobile banking app on the sidewalk to transfer $15 directly to the stranger's handle",
        "Return the bracelet immediately, say \"No thank you,\" and walk directly into the staffed store",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each high-pressure sales or street-scam tactic to the practical counter-move that neutralizes it.",
      pairs: [
        ["\"Sign right now or this price disappears forever!\"", "State 'I never make same-day decisions' and walk away"],
        ["Pressing an unsolicited 'free' item into your palm then asking for cash", "Return the item immediately without paying and keep moving"],
        ["Doorstep caller demanding to inspect your electric bill right now", "Do not share bills or open wide; say 'Leave a flyer' and close door"],
        ["Vendor trying to guilt you by asking 'Why won't you help our cause?'", "Skip debating; repeat 'No thank you' calmly and exit"],
      ],
    },
    check: {
      prompt:
        "Why is a vendor's claim that \"If you take a brochure home to research us, you lose the deal forever\" a reliable sign to walk away?",
      choices: [
        "Because real deals survive price checks and calm review; artificial urgency hides poor terms",
        "Because consumer protection laws require every honest retail discount to expire inside sixty seconds",
        "Because taking printed paper brochures home violates local city sidewalk littering regulations",
      ],
      correct: 0,
    },
    reteach:
      "Remember the three-part shield against pressure sales: Spot Urgency, Say One Line, Exit Cleanly. Spot Urgency whenever someone demands cash, a signature, or a card swipe on the spot or uses a \"free gift\" hook. Say One Line—such as \"No thank you, I don't make same-day buying decisions\"—using your voice, a calm shake of the head, or a pre-saved AAC screen. Exit Cleanly by continuing past the kiosk or closing the front door without arguing, because taking time to verify independently is always your right.",
    transfer: {
      setting: "Apartment front doorway",
      prompt:
        "At 4:30 PM while her parents are at work, a stranger knocks at Priya's apartment door claiming to represent the electric company and insisting she hand over a recent utility bill immediately so he can \"lock in a 50% discount before 5:00 PM.\" What is Priya's safest boundary?",
      choices: [
        "Invite him into the living room and search her parents' desk for the electric account number",
        "Keep the door secured, say 'We don't share bills at the door—leave info,' and verify officially later",
        "Give him her personal cell phone number and checking account routing digits so he leaves faster",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "At a neighborhood street fair, a booth salesperson tells Jordan (who uses a communication tablet), \"Try these headphones free—just sign this 24-month payment plan in the next minute to win a bonus tablet!\" When Jordan hesitates, the seller pushes a pen forward saying, \"Everyone else signed already.\" Which response demonstrates complete pressure-sales defense?",
      choices: [
        "Sign the 24-month payment plan right away so the booth salesperson stops pressuring him",
        "Hand over his student ID and home address so the vendor can mail him the payment plan tomorrow",
        "Set the headphones back, show his preset refusal ('No thank you, I verify first'), and walk away",
      ],
      correct: 2,
      rubric: {
        what: "recognizing pressure-sales and in-person scam cues and exiting calmly using practiced refusal lines to verify independently",
        notYet:
          "Agrees to same-day signatures or payments under artificial urgency, shares private bills at the door, or stays trapped arguing.",
        partly:
          "Spots the urgency red flag, needing a prompt to deliver a brief refusal line and physically exit without explaining personal finances.",
        yes: "Identifies urgency and free-gift traps immediately, uses a calm practiced refusal via speech/gesture/AAC, and exits to verify independently.",
      },
    },
  },

  "aivo.life.10.request-outside-accommodations": {
    materials:
      "outside-school accommodation request matrix (employer, testing board, DMV), documentation folder checklist, and ADA request script card",
    stimulus:
      "Accommodations Beyond High School — Setting & Document Guide\n• Part-Time Job / Workplace (ADA Reasonable Accommodations): Who handles it? Supervisor or Human Resources (HR) | What to share: Specific barrier + workable job adjustment (e.g., written task checklist, seated stool, quiet break) — you do NOT have to disclose full medical history | Supporting docs if requested: Brief clinician or vocational counselor note confirming work-related need.\n• Standardized Tests (SAT / ACT / AP): Who handles it? Testing Agency Disability Services (via school SSD coordinator) well before deadline (often 6–8 weeks early) | Docs: Current IEP or 504 Plan + recent evaluation history.\n• DMV Learner Permit / Driver Exam: Who handles it? State DMV Licensing Office (advance request or online portal) | Docs: Approved DMV accommodation form, IEP/504 excerpt, or clinician letter (e.g., audio read-aloud exam, extended time, ASL interpreter).",
    teach:
      "In high school, your IEP or 504 team automatically coordinates your classroom supports—yet the moment you apply for a part-time job, a standardized exam, or a DMV learner-permit test, the system flips: YOU initiate the accommodation request. Knowing who handles requests in each outside setting and what paperwork they expect removes guesswork and delays. Unlike school, outside agencies have different privacy rules and deadlines: standardized testing boards require IEP or evaluation records weeks in advance, DMV offices use specific exam-accommodation forms for audio read-aloud or interpreters, and employers under the ADA focus strictly on practical job adjustments rather than reading your entire school IEP.",
    guided: {
      prompt:
        "Using the Accommodations Beyond High School Guide, Devon wants audio read-aloud access and extended time for his state DMV learner-permit knowledge exam next month. Who handles that request, and what should he prepare?",
      choices: [
        "Contact State DMV Licensing ahead of test day with the DMV form and IEP/clinician proof",
        "Walk into the DMV unannounced on test day and hand the clerk his entire 40-page ninth-grade IEP binder",
        "Ask his high-school algebra teacher to walk into the DMV exam room and read the permit test aloud",
      ],
      correct: 0,
      hint: "Check the DMV Learner Permit row on the Guide for both the right office and the specific supporting documents needed.",
    },
    practice: {
      prompt:
        "Hana is hired as a part-time stock clerk at a community bookstore and knows that receiving a written shift checklist (instead of five rapid spoken tasks at once) lets her work accurately. Under workplace ADA norms, how should Hana request this from her manager or HR?",
      choices: [
        "Email her complete childhood medical file and school discipline records to every coworker in the store",
        "Request a written task checklist from her manager or HR without oversharing unrelated medical history",
        "Say nothing about needing written lists and quit after the first week when spoken instructions feel overwhelming",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each outside-of-school accommodation setting to the office that handles it and the core documentation usually required.",
      pairs: [
        ["Part-time workplace requesting a seated register stool", "Supervisor or HR; focus on job task adjustment (brief clinician note if requested)"],
        ["National SAT or ACT requesting 50% extended time", "Testing Board Disability Services via SSD coordinator weeks ahead; IEP/504 + evaluation"],
        ["State DMV learner-permit exam requesting audio read-aloud", "State DMV Licensing Office in advance; DMV accommodation form + IEP/clinician letter"],
        ["Community college placement exam requesting screen magnifier", "College Disability Services Office; Summary of Performance / IEP or documentation"],
      ],
    },
    check: {
      prompt:
        "Why must students planning to use accommodations on a standardized exam (such as the SAT, ACT, or AP test) submit documentation weeks before the registration deadline rather than bringing their IEP on test morning?",
      choices: [
        "Because national testing boards never approve accommodations for students with high-school IEPs",
        "Because students are required to retake an entire school year before testing accommodations activate",
        "Because testing boards review documentation and pre-authorize modified formats well before test day",
      ],
      correct: 2,
    },
    reteach:
      "Adapt any accommodation request beyond school with three clean questions: Who, What Support, What Proof? First, identify WHO approves access in that setting (HR/manager at work, Disability Services at a testing agency or college, Licensing Office at the DMV). Second, name WHAT practical adjustment removes the barrier on that exact task (written checklist, audio read-aloud, magnifier, stool). Third, gather only the exact PROOF that setting requires—respecting your own medical privacy—and submit early enough for advance approval.",
    transfer: {
      setting: "Dual-enrollment community college desk",
      prompt:
        "Preparing to take a Grade 11 dual-enrollment art-history class at a nearby community college, Mateo learns his high-school IEP does not transfer automatically to college professors. Which step adapts his request properly to the college setting?",
      choices: [
        "Visit College Disability Services early with his IEP summary to get a professor access letter",
        "Wait until after the midterm exam to tell the professor casually that he had an IEP in ninth grade",
        "Expect his high-school counselor to sit in the college lecture hall and take notes for him automatically",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Compare three requests from a Grade 10 student who uses dictation software for written reports and needs an accommodation for a summer municipal parks internship (HR-managed) AND for the fall PSAT (testing-agency-managed). Which plan handles both outside settings accurately?",
      choices: [
        "Hand the parks supervisor a sealed stack of elementary report cards and wait until PSAT morning to ask the proctor for dictation",
        "Request park-log dictation via HR focused on job duties, and submit PSAT IEP records early via the SSD coordinator",
        "Assume neither setting permits assistive tools outside high school and skip requesting accommodations at both places",
      ],
      correct: 1,
      rubric: {
        what: "adapting accommodation requests beyond high school by identifying the right decision-maker, clear access need, and required documents",
        notYet:
          "Assumes school IEPs transfer automatically to employers/DMV/testing boards, misses advance deadlines, or overshares full medical history needlessly.",
        partly:
          "Names a helpful accommodation for an outside setting, needing a prompt to identify the right office or specific required documentation.",
        yes: "Matches each outside setting (work, testing, DMV, college) to its decision-maker, frames the task-specific adjustment privately, and prepares required documents early.",
      },
    },
  },

  "aivo.life.10.school-based-job": {
    materials:
      "term-end supervisor job evaluation form, personal shift attendance/task log, gap-analysis card, and one-habit improvement plan sheet",
    stimulus:
      "Term-End School-Based Job Review — Campus Media & Copy Center (Student: Omar Hassan)\n• Personal Shift Log Summary (12-Week Term): 23 of 24 shifts attended; 3 late arrivals (all on Mondays after lunch); 118 copy orders completed.\n• Supervisor Rating (Scale: 1 = Needs Focus, 2 = Meets Standard, 3 = Exceeds Standard):\n  - Quality & Accuracy: 3/3 (\"Zero misprinted packets; checks page order every time.\")\n  - Attendance & Punctuality: 2/3 (\"Reliable absences notice, but arrived 6–8 minutes late three Mondays after lunch.\")\n  - Independent Initiative: 2/3 (\"Always finishes assigned tray well; waits quietly for directions instead of checking the backup restock list when orders finish early.\")\n• Goal: Compare your personal record with supervisor ratings and pick ONE concrete, testable habit for next term.",
    teach:
      "Working a school-based job for a full term—such as campus coffee cart, copy center, library desk, or mailroom—gives you something rare before entering the adult job market: real supervisor ratings paired with your own shift log. Reading a job evaluation calmly means noticing both strengths and growth areas instead of focusing only on criticism. Comparing your personal attendance and task record against the supervisor's notes shows clear patterns—like arriving late specifically on Mondays after lunch, or pausing once an assigned tray runs dry. Picking ONE specific, measurable habit change to test next term turns review feedback into visible career growth.",
    guided: {
      prompt:
        "Compare Omar's Personal Shift Log with his Supervisor Rating on the Term-End Job Review. What clear pattern connects both records for Attendance & Punctuality?",
      choices: [
        "Omar missed half the term without calling in and printed dozens of flawed packets",
        "Omar's supervisor rated his accuracy a 1/3 because he forgot to staple handouts",
        "Omar had strong quality (3/3) and 23/24 shifts, yet arrived late three Mondays",
      ],
      correct: 2,
      hint: "Look closely at the Monday-after-lunch pattern shared by both Omar's personal log and the supervisor's comment.",
    },
    practice: {
      prompt:
        "Based on Omar's Attendance & Punctuality note (late three Mondays after lunch), which improvement plan is specific, realistic, and easy to track next term?",
      choices: [
        "Set a Monday 12:35 PM lunch-wrap alarm and track Monday arrival times on his shift card",
        "Promise vaguely to 'try harder to be a better worker' without changing his Monday lunch routine",
        "Quit the Campus Media Center job right away because receiving a 2/3 rating means he cannot improve",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each supervisor review finding to the targeted, measurable improvement habit that addresses it directly.",
      pairs: [
        ["Late arrivals clustered on Mondays right after lunch", "Set an early Monday transition alert and track sign-in timestamps"],
        ["Waits idle after finishing primary print tray", "Check the posted backup restock checklist automatically before asking"],
        ["Two supply-count errors when rushing near dismissal", "Build a 2-minute recount check before turning in the clipboard"],
        ["Rated 3/3 on zero misprinted packets all term", "Keep existing page-order check habit and add it to starter résumé"],
      ],
    },
    check: {
      prompt:
        "Why is keeping your OWN personal shift log of dates, arrival times, and completed tasks valuable when sitting down for a term-end supervisor evaluation?",
      choices: [
        "So you can argue that supervisor feedback should never be written down on official school forms",
        "So you can verify strengths objectively and spot exact triggers behind attendance or task dips",
        "So you can ask to receive double pay without attending any of your scheduled Friday shifts",
      ],
      correct: 1,
    },
    reteach:
      "Turn any term-end job review into forward momentum using a three-box comparison: Keep, Spot, Test. Keep names the 3/3 strength you will protect and carry onto your résumé. Spot compares your own shift log against the supervisor's rating to find the exact recurring trigger (day, transition, or task handoff). Test chooses ONE small, concrete habit—like a transition alarm or checking a posted backup list—that you can measure week by week next term.",
    transfer: {
      setting: "School café mid-term check-in",
      prompt:
        "After six weeks running the school café register via an accessible touch POS tablet, Maya's supervisor rates her Attendance 3/3 and Customer Courtesy 3/3, yet rates End-of-Shift Cleanup 2/3 because wiping the espresso tray was skipped twice when the dismissal bell rang early. What concrete adjustment fits Maya's review?",
      choices: [
        "Stop greeting customers politely so she can scrub counters thirty minutes before closing",
        "Ignore the cleanup comment since two out of three ratings were already perfect 3/3",
        "Start tray cleanup five minutes earlier using a visual closing checklist before the bell",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Looking again at Omar's Term-End Job Review (Quality 3/3, Punctuality 2/3 due to Monday post-lunch lates, Initiative 2/3 due to waiting idle when copy trays finish early), which reflection and action plan uses BOTH records effectively for next term?",
      choices: [
        "Keep his page-order check, set a Monday 12:35 PM alert, and check the backup restock list early",
        "Focus only on apologizing for his Mondays while abandoning his page-order accuracy check to finish trays sooner",
        "Ask the supervisor to raise both 2/3 scores to 3/3 without testing any routine changes next term",
      ],
      correct: 0,
      rubric: {
        what: "comparing a personal shift log with a supervisor evaluation to identify strengths and select a measurable improvement habit",
        notYet:
          "Dismisses supervisor ratings defensively, ignores clear log patterns, or writes vague promises with no testable change.",
        partly:
          "Identifies one strength and one growth area accurately, needing a prompt to craft a concrete, measurable habit to test.",
        yes: "Cross-checks personal shift records with supervisor feedback, retains verified strengths, and designs a specific, trackable improvement habit.",
      },
    },
  },

  "aivo.life.10.service-desk-errands": {
    materials:
      "pharmacy pickup privacy card, retail return checklist, mock prescription bag label, store receipt, and speech/AAC/text counter scripts",
    stimulus:
      "Two Service-Counter Errand Cards — Privacy & Closing Verification\n• Counter 1 — Pharmacy Prescription Pickup:\n  1. Wait behind the marked privacy line until called; share Full Name and Date of Birth quietly (or show printed/phone/AAC card).\n  2. Pay co-pay if applicable; check the printed name and medication on the pharmacy bag BEFORE stepping away from the counter.\n  3. Ask the pharmacist if dosage or instructions changed, and keep your pharmacy receipt.\n• Counter 2 — Retail Customer-Service Return:\n  1. Bring the item in returnable condition plus paper receipt or digital Order Confirmation Number.\n  2. State reason calmly (\"Wrong size\" or \"Defective zipper\") and ask how the refund processes (original card vs. store credit).\n  3. Verify the refund receipt shows the exact dollar total and ending refund method before leaving.",
    teach:
      "Completing everyday errands at a pharmacy counter and a retail customer-service desk takes two complementary skills: giving each counter the exact information it needs while protecting your privacy, and checking how the exchange finishes before you walk out the door. At a pharmacy, standing behind the privacy line and sharing your name and date of birth quietly—or displaying it on a written note or AAC tablet—keeps personal health details away from bystanders, while inspecting the bag label catches pharmacy mix-ups on the spot. At a retail return desk, bringing your receipt or order confirmation, stating the clear return reason, and checking that the refund slip shows the exact amount and method ensures your money actually returns to you.",
    guided: {
      prompt:
        "Using the Pharmacy Prescription Pickup card, Jordan approaches the counter to pick up a refill while two shoppers stand directly behind him. What combination protects Jordan's privacy and prevents mix-ups?",
      choices: [
        "Announce his full name, date of birth, and medical diagnosis loudly across the waiting area",
        "Share name and DOB quietly (or via card/AAC) and check the bag label before stepping away",
        "Grab the sealed paper bag without looking at the label and wait until getting home to check inside",
      ],
      correct: 1,
      hint: "Check Steps 1 and 2 under Pharmacy Prescription Pickup: protect privacy when identifying yourself and check the bag label at the counter.",
    },
    practice: {
      prompt:
        "At a department store service desk, Elena returns an unused $28.50 backpack bought four days earlier on her debit card. The clerk scans the receipt, hands back a slip reading \"Store Gift Card Issued: $28.50,\" and calls the next shopper. Checking how the visit ends, what should Elena clarify before leaving?",
      choices: [
        "Toss the refund slip in the trash outside because all retail desks keep receipts automatically",
        "Walk out silently and accept the gift card even though the store's 30-day policy allows original-card refunds",
        "Check the slip at the desk and politely ask if the $28.50 can go back onto her original debit card",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each counter-errand item or action to whether it belongs to a Pharmacy Pickup or a Retail Service-Desk Return.",
      pairs: [
        ["Waiting behind the floor privacy line before sharing DOB", "Pharmacy pickup"],
        ["Checking your name and medication label on the bag before leaving", "Pharmacy pickup"],
        ["Presenting original order confirmation or store receipt", "Retail service-desk return"],
        ["Confirming refund method (original card vs. store credit) on receipt", "Retail service-desk return"],
      ],
    },
    check: {
      prompt:
        "Why is inspecting the printed pharmacy bag label right at the counter—rather than waiting until you arrive home—such an important closing check?",
      choices: [
        "Because spotting a mismatched name, dose, or bottle at the desk lets the pharmacist fix it now",
        "Because pharmacies lock their entrance doors ten minutes after every customer pays a co-pay",
        "Because pharmacy bags dissolve unless opened inside the building within sixty seconds",
      ],
      correct: 0,
    },
    reteach:
      "Handle any service-counter errand with two steady anchors: Prepare Privately, Verify Before Leaving. At a pharmacy, stay behind the privacy line, give only your name and date of birth calmly (voice, text card, or AAC), and inspect the bag label and receipt before stepping away. At a retail return desk, bring the item and receipt/confirmation code, state the factual reason briefly, and inspect the refund receipt for the right dollar total and refund method before exiting the store.",
    transfer: {
      setting: "Neighborhood pharmacy & hardware return",
      prompt:
        "Samira uses a text-display phone app for counter errands and has two stops: picking up her inhaler refill at Oak Pharmacy and returning a cracked $19.99 desk lamp at City Hardware. What should she have ready on her phone or folder before stepping up to each counter?",
      choices: [
        "Her social media profile for the pharmacy and a random bank balance screenshot for the hardware desk",
        "A private name-and-DOB screen for the pharmacy, plus the City Hardware receipt for the lamp return",
        "Nothing prepared ahead of time, expecting both clerks to look up her purchases using her first name alone",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "During a single errand trip, Devon picks up his own allergy prescription at the pharmacy counter and then visits a sporting-goods service desk to return unworn $34.00 cleats with his receipt. Which closing check completes BOTH counter exchanges accurately?",
      choices: [
        "Wait until reaching the bus stop to check the pharmacy bag name, and decline the sporting-goods refund slip to save paper",
        "Read his home street address aloud at both counters and accept a $24.00 partial refund without checking the math",
        "Verify his name and medication on the pharmacy bag at the desk, and check the $34.00 refund amount and method",
      ],
      correct: 2,
      rubric: {
        what: "completing pharmacy pickup and retail return exchanges privately with needed info and thorough closing verification",
        notYet:
          "Shares health details loudly in public, forgets purchase proof for returns, or leaves counters without checking bag labels or refund slips.",
        partly:
          "Provides the right identification or receipt at each desk, needing a prompt to check bag labels or verify refund methods before leaving.",
        yes: "Maintains privacy at the pharmacy, brings proof for returns, communicates clearly via voice/text/AAC, and verifies bag labels and refund receipts before departing.",
      },
    },
  },

  "aivo.life.10.set-up-assistive-tech": {
    materials:
      "device accessibility settings menu guide, tool-to-barrier comparison chart, test reading/writing task, and custom-profile log card",
    stimulus:
      "Built-In Accessibility Tools — Barrier-to-Tool Comparison Guide\n• Text-to-Speech / Read Aloud (with word highlighting): Removes dense-reading fatigue or decoding barriers; adjustable voice speed and pause controls.\n• Voice Dictation (Speech-to-Text): Removes slow/fatiguing typing or spelling barriers during drafting; always pair with quick review for homophone errors.\n• Screen Magnifier & High-Contrast Mode: Removes small-print eye strain or low-vision barriers; configurable zoom level (150%–300%) and dark/light contrast.\n• Live Captions & Switch/Keyboard Access: Captions remove audio-only video barriers; switch scan/keyboard shortcuts replace fine-motor mouse clicking.\n• Setup & Test Rule: Choose the tool that targets YOUR chosen barrier -> Configure 1–2 settings (speed, zoom, mic check) -> Run a 2-minute real task test -> Adjust if needed.",
    teach:
      "Modern laptops, tablets, and smartphones already include powerful built-in accessibility tools—yet an access feature only helps when you match it to the exact barrier slowing you down and tune its settings on a real task. Turning on every feature at once clutters your screen instead of helping. Start by naming the specific task friction—such as eye strain on fine-print PDFs, hand fatigue while typing a two-page essay, or losing your place across dense textbook paragraphs. Next, switch on the single matching tool, adjust practical controls like speaking rate, zoom magnification, or microphone sensitivity, and test it on an actual school or life task to confirm it genuinely removes the barrier.",
    guided: {
      prompt:
        "Reading a dense four-page history PDF on his school Chromebook, Malik notices his eyes lose track of lines and his reading comprehension drops after two paragraphs. Using the Barrier-to-Tool Comparison Guide, which tool and test adjustment directly targets his barrier?",
      choices: [
        "Enable Text-to-Speech with word highlighting, tune reading speed, and test one real paragraph",
        "Turn on Voice Dictation while reading silently and increase keyboard repeat speed to maximum",
        "Enable all four accessibility tools simultaneously without adjusting zoom or voice speed",
      ],
      correct: 0,
      hint: "Match dense reading and line-tracking fatigue to the tool designed for listening and visual word highlighting.",
    },
    practice: {
      prompt:
        "Tessa has wrist fatigue that makes typing long English reflections painful, so she enables built-in Voice Dictation on her tablet and tests it on a sample paragraph. What review step belongs right after dictating her draft?",
      choices: [
        "Submit the dictated text completely unread because speech-to-text never confuses words like 'their' and 'there'",
        "Review or listen back with Read Aloud for homophone slips and save her preferred mic setting",
        "Delete Voice Dictation immediately the first time a single word transcribes imperfectly",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each everyday digital task barrier to the built-in accessibility feature designed to remove it.",
      pairs: [
        ["Small gray font on an online bus timetable causing eye strain", "Screen Magnifier and High-Contrast Mode"],
        ["Hand pain or slow typing when drafting a 300-word cover letter", "Voice Dictation (Speech-to-Text)"],
        ["Tutorial video with spoken instructions in a noisy study lounge", "Live Captions"],
        ["Losing your place across long science textbook paragraphs", "Text-to-Speech with word highlighting"],
      ],
    },
    check: {
      prompt:
        "Why is testing a newly enabled access setting on a real two-minute assignment—rather than simply flipping the Settings switch ON and closing the menu—so important?",
      choices: [
        "Because accessibility menus reset back to factory defaults unless you type a password every two minutes",
        "Because teachers forbid students from testing built-in accessibility tools before exam day",
        "Because default voice speeds, zoom ratios, or mic levels need tuning on an actual task",
      ],
      correct: 2,
    },
    reteach:
      "Configure assistive technology with a focused three-step lab test: Name Barrier -> Pick & Tune Tool -> Test on Real Work. First, name the exact friction (small print, heavy typing, dense reading, audio-only video, or mouse precision). Second, switch on the ONE matching tool and tweak its comfort knob (zoom %, speaking speed, contrast theme, or switch timing). Third, try it on a genuine paragraph, form, or video—keep what speeds clarity and tweak anything that still feels clunky.",
    transfer: {
      setting: "Setting up a workplace training tablet",
      prompt:
        "Starting a stockroom training module on a shared workplace tablet, Leo finds the safety-checklist text tiny and low-contrast against a bright white background, making numbers hard to verify. Which setup and test sequence fixes the barrier cleanly?",
      choices: [
        "Enable Screen Magnifier (e.g., 175%) and High-Contrast Mode, then test reading one line cleanly",
        "Squint closely at the tiny screen for an hour and guess the chemical dilution numbers on the safety quiz",
        "Turn on Live Captions at full volume even though the training checklist has no spoken audio track",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A student struggles with two separate tasks: (1) drafting an essay while dealing with finger fatigue, and (2) reviewing a fine-print PDF lease example for Life Skills class. Which tailored setup and verification plan demonstrates strong assistive-tech ownership?",
      choices: [
        "Turn on Magnifier for essay speaking and turn on Live Captions for the silent PDF lease without testing either",
        "Test Voice Dictation (with edit review) for drafting, and tune Screen Magnifier + Read Aloud for the PDF",
        "Keep every built-in accessibility setting switched OFF so the Chromebook looks identical to a classmate's screen",
      ],
      correct: 1,
      rubric: {
        what: "matching built-in accessibility tools to chosen task barriers, configuring settings, and verifying effectiveness on real tasks",
        notYet:
          "Enables unrelated accessibility settings randomly or leaves barriers unaddressed without testing whether a tool helps.",
        partly:
          "Matches a tool like Text-to-Speech or Magnifier to a clear barrier, needing a prompt to adjust comfort settings and verify on a real task.",
        yes: "Selects barrier-matched tools, tunes practical settings (speed, zoom, contrast, mic), and tests them on authentic tasks to confirm improvement.",
      },
    },
  },

  "aivo.life.10.transport-safety-habits": {
    materials:
      "three-ride safety checklist card (personal car, booked rideshare, nighttime trip), rideshare verification screen mockup, and trusted-contact trip-share template",
    stimulus:
      "Transport Safety Habits — Check Matrix by Ride Type\n• Type 1 — Personal / Family / Friend Car Ride: Fasten seatbelt EVERY ride (front or back seat); confirm sober, alert, undistracted driver; keep mobility gear secured.\n• Type 2 — Booked Rideshare (Uber / Lyft / Paratransit): Match ALL FOUR before opening the door — (1) License Plate, (2) Vehicle Make & Color, (3) Driver Photo & Name, and (4) Ask driver \"Who are you picking up?\" (make them state your name first); sit in back seat when riding solo and share live trip status.\n• Type 3 — Nighttime Transit or Walking/Rolling Trip: Wait in well-lit, visible areas (never dark alleys); share exact route, vehicle/stop info, and ETA with a trusted contact before departing; keep one ear clear of headphones to stay aware of surroundings.",
    teach:
      "Staying safe in transit is not one generic rule—each kind of ride demands its own specific safety check before you move. In any personal car, buckling your seatbelt every single ride (including the back seat) and refusing to ride with an impaired or texting driver are non-negotiable basics. Before stepping into a booked rideshare, verify the license plate, car model/color, and driver photo, and let the driver confirm your name before you touch the door handle so you never climb into an imposter vehicle. When traveling after dark, adjust your habits again: stick to well-lit waiting zones, share your live route and ETA with a trusted contact, and keep enough awareness to hear approaching vehicles or stops.",
    guided: {
      prompt:
        "A black sedan pulls up beside Kai outside a community concert and the driver rolls down the window asking, \"Are you Kai? Hop in!\" Using Type 2 on the Transport Safety Check Matrix, what must Kai verify BEFORE opening the car door?",
      choices: [
        "Open the door immediately because the car is black and the driver guessed his first name",
        "Ask the driver only whether the air conditioning works and climb straight into the front passenger seat",
        "Check that the license plate, make/color, and driver photo match his app, and ask who the driver is picking up before boarding",
      ],
      correct: 2,
      hint: "Never rely on a single cue like car color—verify plate, vehicle, driver photo, and name confirmation before opening the door.",
    },
    practice: {
      prompt:
        "Riding home in the back seat of an older cousin's car for a quick five-minute drive down neighborhood streets, Noah hears someone joke, \"We're only going four blocks—don't bother with backseat seatbelts.\" What fits Type 1 transport safety?",
      choices: [
        "Buckle the backseat seatbelt immediately every single ride, because collisions frequently happen close to home",
        "Leave the seatbelt unbuckled for short neighborhood trips and only fasten it on interstate highways",
        "Hold tightly onto the front headrest with both hands instead of using the lap-and-shoulder belt",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each specific transport safety check to the ride type where it is essential.",
      pairs: [
        ["Buckling lap-and-shoulder belt in the back seat on a 4-block drive", "Personal or friend car ride"],
        ["Matching license plate digits and car model against booking app", "Booked rideshare"],
        ["Making the driver state your name before opening the rear door", "Booked rideshare"],
        ["Waiting under bright storefront lights and sharing live ETA", "Nighttime trip"],
      ],
    },
    check: {
      prompt:
        "Why does the rideshare check instruct you to ask \"Who are you here for?\" instead of opening the door and asking \"Are you my driver Alex?\"?",
      choices: [
        "Because rideshare apps erase drivers' first names as soon as they pull up to the curb",
        "Because an imposter can easily say 'Yes,' whereas your real driver sees your name in the app",
        "Because drivers are fined by the app if passengers pronounce their name near the curb",
      ],
      correct: 1,
    },
    reteach:
      "Switch your safety check to match the ride right in front of you. Personal Car = Buckle Every Seat + Sober/Alert Driver. Booked Rideshare = Match Plate, Car, Photo + Driver Names You + Share Live Trip. Nighttime Trip = Lit Wait Spot + Share Route/ETA + Stay Alert (avoid blasting noise-canceling headphones in both ears). Using the right check for the right ride turns everyday mobility into confident independence.",
    transfer: {
      setting: "Evening part-time shift commute",
      prompt:
        "At 8:15 PM after her library shelving shift ends in the dark, Priya walks two blocks to Bus 14 and then rides home. Which combination of nighttime travel habits fits Type 3 safely?",
      choices: [
        "Cut through an unlit park shortcut with both earbuds at maximum volume and text her family once she unlocks home",
        "Stand behind a dark closed garage across from the bus stop while letting her phone battery drain out",
        "Share her route and ETA ahead, wait under bright library/stop lights, and keep one ear clear",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "During one Saturday, Darius takes three different trips: (1) a daytime carpool to soccer with a teammate's parent, (2) a booked rideshare to his aunt's shop, and (3) a 9:00 PM bus ride home after dinner. Which triple checklist applies the right safety habit to each trip?",
      choices: [
        "Carpool: seatbelt; Rideshare: plate/car/photo/name + live share; Night bus: lit stop + shared ETA",
        "Use the rideshare plate check on his teammate's parent's car, skip his seatbelt in the back seat, and ride the night bus without telling anyone",
        "Skip live trip sharing on the rideshare since it is daytime, leave headphones blocking both ears at 9:00 PM, and buckle only on highways",
      ],
      correct: 0,
      rubric: {
        what: "applying distinct transport safety checks across personal car rides, booked rideshares, and nighttime travel",
        notYet:
          "Skips seatbelts on short trips, enters rideshares without checking plates or names, or travels at night without lit wait spots or shared plans.",
        partly:
          "Applies safety checks accurately to one or two ride types, needing a prompt to differentiate rideshare verification from nighttime planning.",
        yes: "Consistently matches seatbelt/driver checks to cars, full 4-point verification and trip-sharing to rideshares, and lit-area/ETA sharing to night trips.",
      },
    },
  },

  "aivo.life.10.weigh-advice-decide": {
    materials:
      "advice-versus-goals decision matrix, personal priorities card, independent-decision statement frame, and voice/text/AAC reflection log",
    stimulus:
      "Advice-Versus-Goals Decision Matrix — Example Scenario (Elena, Grade 10)\n• Elena's Stated Personal Goals: (1) Keep GPA >= 3.2 to qualify for Grade 11 Graphic Design dual-enrollment; (2) Save $300 by June for a drawing tablet; (3) Protect 8 hours of sleep so her migraines stay controlled.\n• Three Conflicting Pieces of Advice:\n  - Best Friend: \"Work 20 hours/week at the burger shop with me so we can hang out and make fast cash!\"\n  - Older Cousin: \"Don't work at all in high school—just join three extra evening clubs instead.\"\n  - School Counselor: \"Try an 8–10 hour weekend campus/retail shift that builds savings while keeping weekday study and sleep protected.\"\n• Decision Frame: \"I appreciated hearing ___, and I chose ___ because it aligns best with my goal of ___.\"",
    teach:
      "As a high-school sophomore, you will hear plenty of well-meaning—and often conflicting—advice from friends, relatives, coaches, and counselors about jobs, classes, friendships, and money. Becoming an independent decision-maker does not mean ignoring advice or automatically obeying the loudest voice in the room. Instead, test every suggestion against YOUR own values, health needs, schedule, and long-term goals using a simple comparison grid. Once you weigh the trade-offs, state your own choice clearly and respectfully—explaining the specific reason behind it via speech, writing, or AAC—so others see thoughtful ownership rather than stubbornness.",
    guided: {
      prompt:
        "Using Elena's Advice-Versus-Goals Decision Matrix, compare all three suggestions against Elena's three goals (3.2+ GPA, $300 tablet savings, 8 hours of sleep). Which choice aligns best with ALL three of her goals?",
      choices: [
        "Take the 20-hour weekday/weekend burger shift so she earns cash quickly even if sleep and grades drop",
        "Pursue an 8–10 hour weekend shift that grows her $300 savings while protecting weekday study time and sleep",
        "Skip saving for the tablet completely and join three late-night clubs that conflict with her sleep goal",
      ],
      correct: 1,
      hint: "Check which single option moves her toward the $300 tablet savings WITHOUT harming her 3.2 GPA or 8-hour sleep requirement.",
    },
    practice: {
      prompt:
        "Elena wants to tell her best friend that she is turning down the 20-hour burger-shop shift without hurting their friendship. Using the Decision Frame on the card, which statement expresses independent ownership respectfully?",
      choices: [
        "Tell her friend that working at a burger shop is a terrible idea and refuse to speak all week",
        "Say 'Yes, sure' to avoid awkwardness and then silently skip showing up for the job interview",
        "Say 'Thanks for asking—I chose a shorter weekend shift to protect my grades and sleep'",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each step of weighing outside advice to what it accomplishes in making your own decision.",
      pairs: [
        ["Listing your top 2–3 personal goals before asking opinions", "Creates an objective yardstick for testing advice"],
        ["Noticing when a friend's advice fits THEIR schedule, not yours", "Separates caring intent from actual personal fit"],
        ["Checking health, transit, and study trade-offs of each option", "Prevents hidden burnout or schedule collisions"],
        ["Stating 'I chose X because it supports my goal of Y'", "Communicates mature self-advocacy without attacking advisors"],
      ],
    },
    check: {
      prompt:
        "Why is it helpful to listen respectfully to conflicting advice from multiple people BEFORE making your own call—rather than shutting out all input or blindly copying one advisor?",
      choices: [
        "Multiple views uncover trade-offs you might miss alone while your goals stay the final filter",
        "Listening to three people legally transfers responsibility for any bad outcomes onto your advisors",
        "You must always average every friend's opinion equally even when an opinion clashes with your safety or health",
      ],
      correct: 0,
    },
    reteach:
      "Weigh advice with a calm three-step filter: Clarify My Goals -> Test Each Suggestion -> State My Choice & Why. First write down two or three goals that genuinely matter to YOU (academics, savings, health, independence). Next lay each person's advice beside those goals and note what each choice helps or hurts. Finally state your decision in one respectful sentence naming the concrete goal that guided you—remembering that thanking someone for advice never obligates you to follow it.",
    transfer: {
      setting: "Selecting Grade 11 elective track",
      prompt:
        "Marcus wants to become a certified automotive technician after graduation and learns best through hands-on shop labs. His teammate urges him to take AP European History just so they share third period, while his uncle suggests skipping electives to take two free study halls. Testing both pieces of advice against Marcus's own goal, what is his strongest reasoned decision?",
      choices: [
        "Enroll in AP European History purely to sit next to his teammate even though it crowds out automotive lab",
        "Choose the Automotive Technology track and explain calmly that shop labs build toward his career goal",
        "Take two empty study halls all year purely because his uncle sounded confident at family dinner",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Priya uses an AAC device and wants to build independent transit skills while keeping up with afternoon physical therapy twice a week. Her neighbor advises her to ride a 55-minute two-transfer bus to a distant club on PT days; her aunt advises her never to ride public buses alone; her transition coach suggests starting with one direct rehearsed bus route to the library on non-PT days. Which decision and rationale shows mature weighing of advice?",
      choices: [
        "Follow her aunt's advice to stop practicing public transit completely so nobody has to debate anymore",
        "Join the distant two-transfer club on PT days even though it forces her to skip physical therapy every week",
        "Thank all three, pick the direct library route on non-PT days, and explain how it fits both goals",
      ],
      correct: 2,
      rubric: {
        what: "evaluating conflicting advice against personal goals and articulating an independent decision with clear reasoning",
        notYet:
          "Copies one advisor blindly without checking personal goals or dismisses all perspectives without explaining reasoning.",
        partly:
          "Chooses an option that fits a personal goal, needing a prompt to weigh trade-offs explicitly or state the reason respectfully.",
        yes: "Tests multiple pieces of advice against concrete personal goals and communicates an independent decision with clear, respectful reasoning.",
      },
    },
  },

  "aivo.life.10.workplace-problem-solving": {
    materials:
      "workplace problem-triage chart (supplies, coworker conflict, running late), escalation contact card, and calm script templates (speech/text/AAC)",
    stimulus:
      "Workplace Problem-Solving Triage Card (Match Response to Problem Type)\n• Problem Type 1 — Out of Supplies / Equipment Jam: Check approved backup storage first; if truly empty or broken, notify Supervisor or Lead clearly (\"We're down to our last box of receipt paper at Register 2—should I pull from backstock or reorder?\") and handle an approved secondary duty while waiting.\n• Problem Type 2 — Coworker Task Conflict: Pause calmly; speak directly and privately with the coworker using neutral 'I' facts (\"I thought I was assigned shelf A—how should we split A and B?\"); escalate to Supervisor ONLY if unresolved or disrespectful.\n• Problem Type 3 — Running Late for a Shift: Notify your Supervisor by the official call/text line BEFORE your shift starts (never ghost); state exact new ETA briefly without long excuses; apologize once upon arrival and get straight to work.",
    teach:
      "Even well-run workplaces hit daily snags: a supply bin runs empty, two coworkers disagree over who handles a task, or a bus detour makes you fifteen minutes late. Strong employees do not freeze, panic, or treat every snag the exact same way—they match their response to the type of workplace problem. Running late demands an early heads-up to your supervisor before shift start so coverage can be adjusted. Running low on supplies calls for checking backup storage and flagging the lead with a practical interim step. A routine coworker mix-up starts with a brief, private, calm check-in between the two of you—escalating to a supervisor only if polite problem-solving stalls or respect breaks down.",
    guided: {
      prompt:
        "Twenty-five minutes before his 4:00 PM shift at the school bookstore, Andre's bus hits a road closure and the driver announces a 20-minute delay. Using Problem Type 3 on the Triage Card, what is Andre's best immediate action?",
      choices: [
        "Contact his supervisor right away via the official work line before 4:00 PM with his honest 4:15–4:20 PM ETA",
        "Stay silent until he walks in twenty minutes late so he does not bother his supervisor by phone",
        "Turn around and go home without messaging anyone because arriving fifteen minutes late ruins the whole shift",
      ],
      correct: 0,
      hint: "Look at Problem Type 3: communicate BEFORE shift start with a brief, honest ETA so the team can plan coverage.",
    },
    practice: {
      prompt:
        "During a community center front-desk shift, Sam sees the visitor badge printer run out of adhesive labels and checks the labeled supply drawer underneath—it is completely empty too. Following Problem Type 1, what should Sam do next?",
      choices: [
        "Close the front desk and tell visitors to come back tomorrow without alerting the coordinator",
        "Alert the lead that badge labels are out, ask for backstock, and use sign-in sheets meanwhile",
        "Spend his own debit card at a nearby office store during his shift without supervisor approval",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each real workplace snag to the specific communication and action path that solves it professionally.",
      pairs: [
        ["Bus delay puts you 15 minutes behind shift start", "Call or text supervisor BEFORE shift start with clear ETA"],
        ["Receipt paper runs out at register and backup bin is empty", "Alert shift lead promptly and switch to approved backup task"],
        ["Coworker starts unpacking the crate you were assigned", "Check in privately with calm tone to clarify task split first"],
        ["Coworker yells insults after you tried clarifying calmly", "Step back safely and escalate the behavior to your supervisor"],
      ],
    },
    check: {
      prompt:
        "Why does trying a brief, respectful one-on-one clarification with a coworker over a minor task overlap make more sense than immediately running to the supervisor before speaking to the coworker?",
      choices: [
        "Because supervisors are never permitted to listen to employee concerns about schedules or harassment",
        "Because coworkers should argue loudly in front of customers until one person leaves the shift",
        "Because minor task mix-ups clear up calmly in seconds, saving escalation for stuck conflicts",
      ],
      correct: 2,
    },
    reteach:
      "Triage any job snag by asking two fast questions: Who needs to know right now, and What constructive move can I make next? Running late -> Supervisor BEFORE shift start with honest ETA. Out of supplies -> Check backup drawer, inform lead cleanly, keep productive on an approved task. Coworker friction -> Calm private check-in first using neutral facts; bring in the supervisor promptly if respect breaks down or the issue stays stuck.",
    transfer: {
      setting: "Youth greenhouse summer crew",
      prompt:
        "At a summer nursery job, Mia (who uses an AAC tablet and text messaging) notices her coworker keeps stacking unlabeled pots onto Mia's inspected-ready cart, mixing finished and unfinished work. What demonstrates Problem Type 2 cleanly?",
      choices: [
        "Show the coworker a calm message about separating carts first, escalating only if it continues",
        "Dump the coworker's pots onto the gravel walkway without saying a word so they get the message",
        "Leave the nursery shift immediately without sending a message to her coworker or supervisor",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "In a single week at a community café internship, Leo hits two snags: on Tuesday his paratransit van runs 15 minutes behind before his 3:30 PM start, and on Thursday the café runs out of medium cold cups mid-rush while the storage closet is locked. Which pair of responses solves BOTH workplace problems professionally?",
      choices: [
        "Tuesday: say nothing until arriving at 3:45 PM; Thursday: yell across the counter blaming a coworker for empty cups",
        "Tuesday: alert supervisor by 3:15 PM with his 3:45 PM ETA; Thursday: notify lead immediately and confirm backup cups",
        "Tuesday: skip Tuesday's shift completely without calling; Thursday: walk home early because the closet is locked",
      ],
      correct: 1,
      rubric: {
        what: "selecting targeted, professional communication and action responses for workplace supply shortages, coworker conflicts, and tardiness",
        notYet:
          "Ghosts shifts when running late, escalates minor mix-ups aggressively, or stalls completely when supplies run out.",
        partly:
          "Resolves one workplace problem type appropriately, needing a prompt to identify who needs early notice or interim productive steps.",
        yes: "Matches each snag (supplies, coworker conflict, tardiness) to the right person, timing, and calm solution via speech, text, or AAC.",
      },
    },
  },
};
