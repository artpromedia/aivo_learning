/**
 * Wave 4 Grades 11–12 Life Skills lessons (`life-g11-12`, Compass).
 *
 * Covers all 48 Grades 11–12 life-skills standards (24 Grade 11 + 24 Grade 12)
 * across community access, self-advocacy, transition planning, money and
 * consumer finance, daily living, safety, vocational skills, and digital life.
 * Every lesson delivers a full 7-phase instructional loop in a young-adult,
 * transition-ready voice anchored by a concrete shared reference artifact
 * (`stimulus`), honoring spoken, AAC, typed, printed-card, switch-scan, and
 * mobility access, with verified financial and time calculations, length-
 * balanced choices, and observable criterion rubrics.
 */

export const lessons = {
  // ===========================================================================
  // GRADE 11 LIFE SKILLS (24 skills)
  // ===========================================================================

  "aivo.life.11.adult-service-visit": {
    materials:
      "practice clinic intake clipboard, mock credit-union teller slip, privacy-control checklist, and personal info card or AAC script",
    stimulus:
      "Check-In Privacy & Paperwork Reference — Clinic & Credit Union Visits\n• Clinic Front Desk: Requires legal name, date of birth, insurance card, photo ID, and current address; Social Security Number (SSN) is usually OPTIONAL unless requested for billing verification—ask why before writing it.\n• Bank / Credit Union Teller: Requires photo ID plus account or debit card for withdrawals/deposits; staff NEVER need your ATM PIN or online banking password.\n• Privacy Controls: Keep forms angled away from waiting-room neighbors, ask for a private counter or quiet room if sensitive health/financial details are discussed aloud, and read every signature line before signing.\n• Access Options: Hand over a printed info sheet, type answers on a tablet, use an AAC device, or request large-print/digital forms.",
    teach:
      "Checking in at a medical clinic or credit union as a young adult means completing required paperwork while keeping control over what private details you share and who can hear or see them. Start by checking which fields are legally required for today's visit—such as your legal name, date of birth, photo ID, or insurance card—and pause on sensitive lines like a Social Security Number to ask whether it is optional. At a bank counter, a teller may inspect your photo ID and account number, yet legitimate staff never ask for your ATM PIN or online password. If a waiting room is crowded or you prefer not to speak personal information aloud, you can hand over a prepared info card, use an AAC display, or ask for a quieter check-in spot.",
    guided: {
      prompt:
        "During intake at an urgent-care desk, Jordan notices a blank line labeled 'Social Security Number' on the paper form while three patients stand right behind the counter. Using the Check-In Privacy & Paperwork Reference, what should Jordan do?",
      choices: [
        "Ask the receptionist quietly whether the Social Security Number is required today or may be left blank",
        "Read the full nine-digit Social Security Number aloud so the receptionist can type it in right away",
        "Skip the date of birth and insurance card fields too so the clinic holds zero identifying details",
      ],
      correct: 0,
      hint: "Look at the Clinic Front Desk note in the reference—check whether SSN is optional before filling it in.",
    },
    practice: {
      prompt:
        "At a neighborhood credit union, Priya wants to deposit a paycheck and check her savings balance. The teller asks for her state ID, and a stranger standing near the kiosk leans close to watch her paperwork. How should Priya finish the counter visit safely?",
      choices: [
        "Write her debit PIN on the deposit slip so the teller can verify her identity without checking ID",
        "Show her photo ID at the counter while shielding her account slip from the bystander's line of sight",
        "Cancel the deposit completely and leave her signed paycheck inside the lobby trash bin instead",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each check-in request at a clinic or bank to the appropriate privacy decision from the reference.",
      pairs: [
        ["Clinic desk asks for photo ID and current health insurance card", "Provide directly for visit verification"],
        ["Someone near a bank counter asks for your four-digit ATM PIN", "Refuse and keep strictly private"],
        ["Intake form includes an unmarked Social Security Number box", "Ask if optional before deciding"],
        ["Front desk asks aloud about a private diagnosis in a packed lobby", "Request written exchange or private space"],
      ],
    },
    check: {
      prompt:
        "Why does the reference advise reading every signature block before signing a clinic intake packet?",
      choices: [
        "Because front desks automatically reject forms whenever a patient uses black ink instead of blue",
        "Because clinics only treat adults who memorize every insurance policy clause before arriving",
        "Because intake packets often bundle optional release or billing consents you can question first",
      ],
      correct: 2,
    },
    reteach:
      "Treat every adult check-in counter as a two-part filter: verify what is needed for today's service, and guard everything else. First confirm the essentials—photo ID, insurance or account card, and accurate contact details—using speech, typing, AAC, or a printed card you control. Next check any sensitive request: ask whether an SSN is optional, never share PINs or passwords, shield your clipboard from bystanders, and read each consent line before adding your signature.",
    transfer: {
      setting: "University student health clinic",
      prompt:
        "Checking in for an immunization before fall orientation, Devon uses a speech-generating tablet and notices the intake form has a section authorizing the clinic to share visit notes with parents. Devon wants those records kept private. What is the strongest next step?",
      choices: [
        "Leave the optional parent-release section unchecked and ask the clerk to confirm before signing",
        "Sign every consent box automatically because campus clinics ignore student privacy preferences",
        "Hand the tablet to another student in line to fill out the medical history and release form",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "At a bank branch to open a student checking account, Sam brings a state ID and proof of address. While reviewing the signature pad, the clerk casually asks Sam to type a new online-banking password onto a sticky note for branch staff to file. Which move protects Sam while completing the visit?",
      choices: [
        "Write the online password on the sticky note because branch staff need it for every deposit",
        "Decline sharing the password, complete only the verified ID paperwork, and set the password privately",
        "Refuse to show the state ID and walk out without asking what identification is legally required",
      ],
      correct: 1,
      rubric: {
        what: "completing bank or clinic check-in paperwork while controlling sensitive personal information",
        notYet:
          "Shares strictly private credentials like PINs or passwords openly, or skips required verification documents without clarifying.",
        partly:
          "Supplies required ID and contact details accurately, needing a reminder to question optional SSN lines or shield sensitive forms.",
        yes: "Completes required check-in steps using a preferred communication method while questioning optional fields and protecting private credentials.",
      },
    },
  },

  "aivo.life.11.advocacy-portfolio": {
    materials:
      "four-tab advocacy portfolio binder or digital folder, audience-sharing matrix, emergency card template, and AAC or text profile summary",
    stimulus:
      "Modular Self-Advocacy Portfolio — Four-Section Sharing Matrix\n• Section 1 — One-Page Access Profile (Work / College): Strengths, communication mode (speech, AAC, text), top 3 practical accommodations (no medical diagnosis required).\n• Section 2 — Detailed Supports & History (Disability Services / VR Counselor): Formal evaluation summary, IEP/504 accommodation history, assistive-tech specs.\n• Section 3 — Medical & Emergency Card (Clinic / Trusted Outing Contact): Allergies, medications, baseline communication cues under stress, emergency contacts.\n• Section 4 — Support Network Directory (Personal Reference): Who helps with what (benefits advisor, job coach, doctor, peer mentor, trusted adult) with current phone/email.",
    teach:
      "A well-organized self-advocacy portfolio saves you from having to explain your entire life story from scratch every time you meet a new supervisor, professor, or clinician. The key design principle is modularity: separating your information into four distinct sections lets you hand over only the slice that matches the audience. A hiring manager or course instructor needs practical details about how you work best and what accommodations remove barriers—not your private medical history or clinical evaluations. Meanwhile, a college disability office or vocational rehabilitation counselor uses Section 2 documentation to authorize formal supports, and your emergency card stays streamlined for medical staff or trusted contacts.",
    guided: {
      prompt:
        "Mateo is starting a summer shift at a community library and wants his supervisor to know that written task lists and captions during training videos help him stay accurate. Using the Four-Section Sharing Matrix, which section should Mateo bring to that conversation?",
      choices: [
        "Section 3 with his full prescription list and childhood allergy history for the library bulletin board",
        "Section 1 with his one-page access profile listing strengths, communication mode, and needed supports",
        "All four sections stapled together so every coworker can inspect his clinical testing scores",
      ],
      correct: 1,
      hint: "Check which portfolio section is tailored for an employer without exposing private medical records.",
    },
    practice: {
      prompt:
        "Before registering for fall accommodations at a technical college, Elena schedules an intake meeting with the campus Disability Services coordinator. Which portfolio content matches this specific audience?",
      choices: [
        "Only her emergency allergy card so the office knows which cafeteria foods she avoids",
        "A blank contact list because college coordinators retrieve high-school IEPs automatically",
        "Section 2 containing her accommodation history, assistive-tech specs, and evaluation summary",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Pair each real-world adult audience with the portfolio section that provides the right level of detail.",
      pairs: [
        ["New shift supervisor asking how to support your onboarding", "Section 1 — One-Page Access Profile"],
        ["College disability services counselor reviewing formal testing supports", "Section 2 — Detailed Supports & History"],
        ["Urgent-care nurse verifying allergies and stress communication cues", "Section 3 — Medical & Emergency Card"],
        ["Yourself looking up the job coach and benefits advisor numbers", "Section 4 — Support Network Directory"],
      ],
    },
    check: {
      prompt:
        "Why does separating an advocacy portfolio into audience-specific sections protect a young adult's autonomy?",
      choices: [
        "It lets you disclose only functional access needs to workplaces while keeping medical records private",
        "It replaces the legal requirement to show a photo ID when applying for a paid job or campus card",
        "It prevents colleges or agencies from ever asking follow-up questions during an intake appointment",
      ],
      correct: 0,
    },
    reteach:
      "Think of your self-advocacy portfolio like a set of labeled tool pouches rather than one dumped-out backpack. Before any meeting, ask two quick questions: Who am I talking to, and what decision are we making today? Share your short functional profile with employers and instructors, keep formal documentation ready for disability services or vocational counselors, carry your medical card for health visits, and update your who-helps directory whenever a contact changes.",
    transfer: {
      setting: "Part-time retail onboarding",
      prompt:
        "During orientation at an outdoor gear shop, Kai's manager asks whether Kai needs any schedule or communication adjustments. Kai keeps a digital portfolio on a tablet. Which file should Kai open and share?",
      choices: [
        "The full neuropsychological report from ninth grade showing every subtest percentile",
        "The personal support-network sheet listing Kai's dentist, therapist, and aunt's home address",
        "The one-page access profile describing written shift checklists and quiet-break access",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Tessa realizes her portfolio still lists last year's school counselor instead of her new vocational rehabilitation counselor, and her allergy card is mixed inside her job-interview folder. What update restores a well-controlled portfolio?",
      choices: [
        "Delete the support directory altogether so she never has to maintain contact information again",
        "Update Section 4 with the new counselor's contact and move the allergy card into Section 3",
        "Email the allergy card to every prospective employer alongside her resume as a precaution",
      ],
      correct: 1,
      rubric: {
        what: "organizing a modular self-advocacy portfolio and matching each section to the right audience",
        notYet:
          "Bundles private medical or diagnostic documents for routine workplace meetings, or leaves support contacts outdated and unsorted.",
        partly:
          "Identifies basic portfolio components accurately, needing a prompt to match audience privacy boundaries before sharing.",
        yes: "Maintains current, modular portfolio sections and selects the exact section appropriate for employers, disability offices, clinics, or personal reference.",
      },
    },
  },

  "aivo.life.11.age-of-majority": {
    materials:
      "state age-of-majority transition brief, supported decision-making (SDM) explainer card, and IEP transfer-of-rights timeline",
    stimulus:
      "Transition Rights Brief — Reaching the Age of Majority (Typically 18 in Most U.S. States)\n• What Transfers Automatically: Unless a court orders otherwise, legal authority over education (IEP consent), healthcare decisions, privacy records (FERPA/HIPAA), leases, bank accounts, and voting transfers from parents to the young adult.\n• Supported Decision-Making (SDM): A voluntary agreement where the young adult stays the legal decision-maker and chooses trusted supporters (family, mentor, friend) to help explain choices, weigh pros and cons, and communicate decisions.\n• Local Verification Rule: Exact age (18 in most states; 19 or 21 in a few states for specific areas) and formal SDM recognition statutes vary by state—always verify via your state's Protection & Advocacy agency or department of education.",
    teach:
      "Reaching the age of majority—usually 18 in most U.S. states, though specific statutes vary locally—marks a major legal shift: decision-making authority over your IEP, medical records, banking, housing contracts, and privacy transfers directly to you. That change does not mean you suddenly have to figure out complex adult choices all alone. Supported decision-making is a practical, voluntary option where you remain the legal decision-maker while selecting trusted people to help break down options, attend appointments, or translate dense paperwork into plain language. Because exact ages and legal forms differ across states, checking your local state transition guide before your birthday keeps you prepared and in charge.",
    guided: {
      prompt:
        "Two months before turning 18, Amara reads her school's transfer-of-rights notice and wonders whether becoming a legal adult means her mother can no longer help her understand doctor visits. Using the Transition Rights Brief, what is accurate?",
      choices: [
        "Parents automatically lose all ability to attend appointments or talk through options with their adult child",
        "Turning 18 keeps parents as sole legal decision-makers until the young adult graduates from college",
        "Amara becomes the legal decision-maker and can invite her mother as a chosen supporter under SDM",
      ],
      correct: 2,
      hint: "Review how Supported Decision-Making (SDM) balances legal independence with chosen help.",
    },
    practice: {
      prompt:
        "Noah turns 18 during senior year in a state where 18 is the age of majority, and no court order limits his rights. Who holds the legal authority to sign consent for his IEP transition plan?",
      choices: [
        "Noah holds legal consent authority himself, and he may invite trusted supporters to advise him",
        "The school district administrator signs automatically because Noah has not finished high school yet",
        "Noah's parents retain exclusive legal signature rights until Noah reaches age 25",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each transition concept from the brief to its accurate plain-language meaning.",
      pairs: [
        ["Age of majority", "Legal milestone when adult decision rights transfer to you"],
        ["Supported decision-making (SDM)", "You remain the decider while chosen people help explain options"],
        ["FERPA and HIPAA transfer", "Education and medical records become private to the young adult"],
        ["State Protection & Advocacy office", "Official local source to verify your state's exact rules"],
      ],
    },
    check: {
      prompt:
        "Why does the Transition Rights Brief advise checking local state rules rather than relying only on a friend's social-media post about turning 18?",
      choices: [
        "Because federal law bans high schools from sharing transition notices with students before age 21",
        "Because exact age thresholds and formal SDM agreement templates can differ from one state to another",
        "Because supported decision-making only applies to students who already own a house or full-time business",
      ],
      correct: 1,
    },
    reteach:
      "Picture the age of majority as moving into the driver's seat of your own decisions—education, healthcare, leases, and privacy—while still choosing who rides beside you with the map. Under supported decision-making, you keep legal authority and pick trusted supporters to help explain choices without taking your rights away. Always verify your own state's age-of-majority and SDM forms through official education or disability-rights agencies well ahead of your birthday.",
    transfer: {
      setting: "State medical clinic check-in",
      prompt:
        "One week after turning 18, Lucia goes to her primary-care clinic and wants her older brother to sit in during the exam to take notes while Lucia makes the final treatment choice. How does adult healthcare privacy work here?",
      choices: [
        "The clinic must call Lucia's parents for legal permission before allowing her brother into the room",
        "Lucia cannot bring any support person into an adult exam room once HIPAA privacy applies to her",
        "Lucia can sign clinic permission allowing her brother to listen and take notes while she decides",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Marcus is 17 and lives in a state with an age of majority of 18. He wants to keep legal control of his bank account and IEP next year while having his uncle help review apartment leases and loan terms. Which summary explains his situation accurately?",
      choices: [
        "At 18 his legal rights transfer to him, and a supported decision-making plan lets his uncle advise without taking over",
        "At 18 his uncle automatically becomes his legal guardian unless Marcus petitions a judge to remain independent",
        "At 18 all disability supports end immediately unless Marcus signs away his legal rights to a family member",
      ],
      correct: 0,
      rubric: {
        what: "explaining legal changes at the age of majority and the role of supported decision-making",
        notYet:
          "Confuses adult rights transfer with losing all support, or assumes parents keep automatic legal control after majority.",
        partly:
          "Identifies that rights transfer at majority, needing support to explain how supported decision-making preserves personal authority.",
        yes: "Accurately identifies rights transferring at the age of majority, explains voluntary supported decision-making, and checks local state rules.",
      },
    },
  },

  "aivo.life.11.attend-appointment-solo": {
    materials:
      "transit timetable card, backward-planning worksheet, clock/phone alarm app, and contingency contact card",
    stimulus:
      "Backward Travel Worksheet — 2:30 PM Dental Clinic Appointment\n• Required Check-In Arrival: 15 min early -> 2:15 PM at clinic front desk.\n• Stop-to-Clinic Walk/Roll Time: 8 min -> bus must reach clinic stop by 2:07 PM.\n• Route 14 Bus Timetable: Departs Maple Ave at :05, :25, and :45 each hour; ride takes 22 min.\n  – 1:45 PM bus arrives 2:07 PM (0-min traffic/delay cushion).\n  – 1:25 PM bus arrives 1:47 PM (20-min delay cushion; reaches clinic 1:55 PM).\n• Home-to-Maple-Ave Walk/Roll + Fare Buffer: 10 min travel + 5 min wait = 15 min before bus departure.\n• Backup Plan: If Route 14 is canceled or delayed >15 min, call/text clinic front desk right away and check Route 22 or pre-approved rideshare.",
    teach:
      "Arriving at an independent appointment on time rarely happens by guessing when to walk out the door—it comes from planning backward from the required check-in time, not just the appointment hour. Start with the 15-minute check-in window, subtract the walk or roll from the transit stop, and then look at actual bus or train departure times to build in a realistic delay cushion. Catching a bus that lands at the exact final minute leaves zero margin for a slow traffic light, wheelchair ramp boarding, or weather delay. Finally, save the office phone or text line before leaving so you can notify staff early and pivot to a backup option if transit breaks down.",
    guided: {
      prompt:
        "Using the Backward Travel Worksheet for a 2:30 PM dental appointment, why is the 1:25 PM Route 14 bus a much safer departure than the 1:45 PM bus?",
      choices: [
        "Because the 1:45 PM bus only operates on weekends and bypasses the dental clinic entirely",
        "Because the 1:25 PM bus cuts the bus ride duration from 22 minutes down to 8 minutes",
        "Because the 1:45 PM bus leaves zero delay cushion, whereas the 1:25 PM bus adds a 20-minute buffer",
      ],
      correct: 2,
      hint: "Compare the arrival time of each bus against the 2:07 PM stop deadline needed for 2:15 PM check-in.",
    },
    practice: {
      prompt:
        "To catch the 1:25 PM Route 14 bus comfortably using the 10-minute walk/roll time and 5-minute wait buffer on the worksheet, what time should you leave home?",
      choices: [
        "Leave home at 1:20 PM so you reach Maple Ave five minutes before the clinic opens",
        "Leave home at 1:10 PM so you arrive at the stop five minutes before the 1:25 PM bus",
        "Leave home at 1:45 PM because the dental visit does not start until 2:30 PM",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Put each backward-planning calculation step in line with the exact time chunk it accounts for.",
      pairs: [
        ["2:30 PM appointment back to 2:15 PM", "15-minute front-desk check-in window"],
        ["2:15 PM desk arrival back to 2:07 PM", "8-minute walk or roll from bus stop"],
        ["Choosing 1:25 PM bus instead of 1:45 PM", "20-minute traffic and boarding cushion"],
        ["1:25 PM bus departure back to 1:10 PM", "10-minute home travel plus 5-minute stop buffer"],
      ],
    },
    check: {
      prompt:
        "While waiting at Maple Ave at 1:25 PM, the transit app posts a 25-minute mechanical delay on Route 14. What should you do first?",
      choices: [
        "Check your backup route or pre-approved ride and notify the clinic desk if arrival shifts past 2:15 PM",
        "Stay silent at the stop for an hour and show up unannounced after your appointment slot has passed",
        "Turn off your phone notifications and walk back home without telling the dental clinic you will miss it",
      ],
      correct: 0,
    },
    reteach:
      "Work every solo trip in reverse like a countdown clock: appointment time minus check-in buffer, minus last-block walk or roll, minus transit ride plus one earlier departure for cushion, minus your walk to the boarding stop. Write down the exact leave-home time and set two alarms—one to gather your ID and fare card, and one to head out the door. Pair that schedule with one saved backup route and the destination's phone or text contact so a delay becomes a solvable detour instead of a missed appointment.",
    transfer: {
      setting: "Paratransit clinic booking",
      prompt:
        "Simone uses ADA paratransit for a 10:15 AM physical-therapy visit that asks patients to check in by 10:00 AM. The dispatcher says the ride takes 35 minutes and uses a 30-minute pickup window. Which pickup window ensures she arrives by 10:00 AM even if the van arrives at the end of the window?",
      choices: [
        "Request a 9:30 AM to 10:00 AM pickup window so the van arrives right at check-in time",
        "Request an 8:55 AM to 9:25 AM pickup window so even a 9:25 AM pickup arrives by 10:00 AM",
        "Request a 9:45 AM to 10:15 AM pickup window so she does not wait in the clinic lobby",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Dante has a 3:45 PM career-center intake with a 15-minute early check-in (3:30 PM). Rolling from the rail station takes 12 minutes (must reach station by 3:18 PM). Trains take 18 minutes and leave at :00 and :30; getting from home to the boarding station plus ticket buffer takes 15 minutes. Which departure plan keeps a real safety buffer?",
      choices: [
        "Leave home at 3:00 PM for the 3:15 PM train so he walks into the intake room right at 3:45 PM",
        "Leave home at 2:45 PM for the 3:00 PM train, which lands at 3:18 PM with zero delay cushion",
        "Leave home at 2:15 PM for the 2:30 PM train, landing at 2:48 PM with a 30-minute delay cushion",
      ],
      correct: 2,
      rubric: {
        what: "planning transport backward from an appointment with realistic buffers and a delay backup",
        notYet:
          "Plans backward from the appointment start instead of check-in time, or leaves zero buffer for walking and transit delays.",
        partly:
          "Calculates basic transit ride duration correctly, needing support to include check-in time, stop buffers, or a contingency contact.",
        yes: "Works backward through check-in, transfer, cushion, and home-departure times accurately and activates a backup contact when delayed.",
      },
    },
  },

  "aivo.life.11.automate-recurring-bills": {
    materials:
      "monthly recurring-bill tracker, mock checking-account ledger, calendar alert checklist, and overdraft-prevention guide",
    stimulus:
      "Monthly Bill Schedule & Checking Balance Tracker (Starting Balance on the 1st: $710)\n• Rent Share — $480 (Fixed) — Due 1st — Calendar reminder 3 days early; manual transfer.\n• Mobile Plan — $45 (Fixed) — Due 3rd — Autopay enabled; email confirmation receipt.\n• Monthly Transit Pass — $62 (Fixed) — Due 10th — Autopay enabled; bank app alert.\n• Electric Utility Share — ~$58 typical (Variable) — Due 18th — Autopay with e-bill preview on the 5th.\n• Total Typical Monthly Bills: $480 + $45 + $62 + $58 = $645 (leaves $65 buffer if electric stays at $58).\n• Rule: Autopay prevents forgotten due dates, NOT overdrafts—verify every confirmation and check variable bills before the draft date.",
    teach:
      "Setting up autopay or calendar reminders takes the mental strain out of remembering recurring due dates, yet automation is never 'set it and forget it.' Fixed bills like a $45 phone plan or $62 transit pass are predictable candidates for autopay, while larger or variable bills—like rent or a seasonal electric utility—require checking your upcoming statement and bank balance before money drafts. Even when autopay is active, expired debit cards, changed account numbers, or sudden winter heating spikes can cause a failed payment or an expensive overdraft fee. Pairing every automated or manual bill with a brief verification check in your bank app confirms both that the bill actually cleared and that your remaining balance stays safe.",
    guided: {
      prompt:
        "Using the Monthly Bill Schedule & Checking Balance Tracker, after rent ($480), mobile ($45), and transit ($62) clear from the $710 starting balance, how much remains before the 18th—and what happens if a cold snap pushes the electric bill from $58 to $138?",
      choices: [
        "$123 remains before the 18th, so a $138 electric draft would overdraw the account by $15 unless adjusted",
        "$230 remains before the 18th, so a $138 electric draft still leaves a comfortable $92 cushion",
        "$65 remains before the 18th, so the bank automatically waives the extra $80 on the electric bill",
      ],
      correct: 0,
      hint: "Subtract $480 + $45 + $62 = $587 from $710 first, then compare that remainder against $138.",
    },
    practice: {
      prompt:
        "Four days after his mobile plan's due date on the 3rd, Owen notices the $45 charge never appeared on his checking-account activity even though autopay was turned on last fall. What is the smartest immediate action?",
      choices: [
        "Assume the phone carrier gave him a free month and spend the extra $45 on takeout",
        "Wait until next month's billing cycle to see whether two charges draft together automatically",
        "Log into the carrier portal to check for an expired card or failed payment and pay manually if unpaid",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each recurring-bill situation to the strongest tracking or payment safeguard.",
      pairs: [
        ["Fixed $45 mobile bill due every month on the 3rd", "Autopay plus confirmation alert check"],
        ["Variable electric bill that spikes during extreme weather", "Review e-bill preview before draft date"],
        ["Debit card replaced after a chip malfunction", "Update stored payment method on all autopays"],
        ["Rent share paid manually on the 1st of the month", "Calendar alert 3 days early plus receipt log"],
      ],
    },
    check: {
      prompt:
        "Why is checking off a bill on a calendar reminder alone not enough to prove the payment succeeded?",
      choices: [
        "Because banks erase calendar reminders whenever a checking balance drops below $500",
        "Because a transfer can stay pending, fail for an outdated card, or bounce unless confirmed on the statement",
        "Because utility companies charge double whenever customers track due dates on digital calendars",
      ],
      correct: 1,
    },
    reteach:
      "Think of bill automation as a three-step loop: schedule, preview, confirm. Schedule fixed smaller bills on autopay and major manual bills with a three-day-early calendar alert. Preview your bank balance and any variable utility statements at least a week before the draft date so a surprise spike never triggers an overdraft. Finally, confirm each payment actually posted in your account history—and record a confirmation number or checkmark—before closing out the month.",
    transfer: {
      setting: "Shared apartment utility billing",
      prompt:
        "Nadia shares an apartment internet bill ($70/month, due on the 12th) on autopay linked to her debit card. Her bank mails her a new debit card with a fresh expiration date on the 2nd. What prevents a late fee and service cutoff on the 12th?",
      choices: [
        "Update the new card details in the internet portal right away and verify the $70 charge clears after the 12th",
        "Keep the old expiration date saved in the portal since the account belongs to the same bank branch",
        "Pause all notifications from the internet company so billing reminders do not clutter her phone",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Devon starts the month with $820 in checking. Fixed bills are rent share $510 (1st), phone $40 (5th), and transit $60 (9th). On the 6th, an e-bill preview shows his variable heating bill drafting on the 20th jumped from $75 to $235. Which response keeps his account accurate and overdraft-free?",
      choices: [
        "Leave autopay untouched because $820 easily covers $510 + $40 + $60 + $235 with $125 to spare",
        "Ignore the e-bill preview until the 21st because banks cannot process variable utility drafts over $200",
        "Recognize $210 remains after fixed bills ($25 short of $235), transfer funds or arrange a plan before the 20th, and verify clearance",
      ],
      correct: 2,
      rubric: {
        what: "scheduling recurring bills, checking balances ahead of variable drafts, and confirming cleared payments",
        notYet:
          "Assumes autopay guarantees payment without checking cleared transactions, card updates, or available checking funds.",
        partly:
          "Sets up calendar reminders or autopay cleanly, needing support to calculate remaining balance ahead of variable bill spikes.",
        yes: "Uses autopay or reminders strategically, previews variable drafts against available funds, and verifies every payment cleared.",
      },
    },
  },

  "aivo.life.11.batch-cook-store": {
    materials:
      "three-day batch-cook menu card, food-safe containers, freezer tape and marker, fridge temperature guide (<=40°F)",
    stimulus:
      "Three-Day Batch-Cook & Safe-Storage Guide (USDA Standards)\n• Cooling & 2-Hour Rule: Divide hot cooked food into shallow containers so it cools quickly; refrigerate within 2 hours of cooking (within 1 hour if room temp is >=90°F).\n• Fridge Storage Window: Refrigerate at 40°F (4°C) or below; most cooked meals (chicken, rice, beans, pasta, roasted vegetables) stay safe 3 to 4 days—freeze any portion you will not eat within 4 days.\n• Required Container Label (4 items): (1) Dish name, (2) Date cooked, (3) Use-by / eat-by date (+3 to 4 days), (4) Key allergens or reheating note (e.g., 'Contains peanuts — reheat to 165°F').\n• Reheating Rule: Reheat only the portion you plan to eat to 165°F steaming hot; avoid reheating and re-chilling the same container repeatedly.",
    teach:
      "Batch-cooking three days of meals on Sunday afternoon saves money, weekday energy, and grocery waste—as long as food moves safely from the stove into clearly labeled storage. Hot food must be portioned into shallow containers and refrigerated within two hours so bacteria do not multiply in the 40°F–140°F danger zone. Marking every lid with tape showing the dish name, date cooked, use-by date, and any allergen or reheating note removes guesswork during a busy week—especially in a shared fridge with roommates or family. Finally, storing meals in single-serving portions lets you reheat only what you will eat right now to 165°F without warming and re-cooling the entire batch.",
    guided: {
      prompt:
        "On Sunday at 5:00 PM, Maya finishes cooking a large pot of turkey chili for Monday, Tuesday, and Wednesday dinners. Following the Three-Day Batch-Cook & Safe-Storage Guide, what is the safest way to pack and chill the chili?",
      choices: [
        "Leave the deep hot pot sealed on the counter until midnight so the refrigerator motor does not run",
        "Portion the chili into shallow single-meal containers, label each lid, and refrigerate by 7:00 PM",
        "Pour all of the chili into one gallon bucket and reheat the whole bucket each night for three days",
      ],
      correct: 1,
      hint: "Check both the Cooling & 2-Hour Rule and the Reheating Rule in the guide.",
    },
    practice: {
      prompt:
        "Carlos cooks sesame-tofu grain bowls on Sunday, Oct 12, for his shared-apartment fridge. Which container label gives every detail needed for safe storage and later use?",
      choices: [
        "'Sesame-Tofu Bowl (contains soy & sesame) | Cooked 10/12 | Eat by 10/15 | Heat to 165°F'",
        "'Carlos's Dinner — Do Not Touch — Ready to Eat Whenever Hungry This Month'",
        "'Grain Bowl — Sunday' written lightly in washable marker on the bottom of the container",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each batch-cooking practice to the food-safety purpose it accomplishes.",
      pairs: [
        ["Dividing hot stew into shallow containers", "Helps food cool rapidly below the danger zone"],
        ["Writing cooked date and +3-day eat-by date on tape", "Tracks fridge freshness without guessing"],
        ["Packing separate single-meal containers", "Prevents reheating and re-chilling leftovers repeatedly"],
        ["Noting nuts, dairy, or shellfish on the label", "Protects roommates and yourself from allergen mix-ups"],
      ],
    },
    check: {
      prompt:
        "Why does the guide recommend freezing extra portions right away if you batch-cook six servings of chicken pasta on Sunday and only plan to eat three by Wednesday?",
      choices: [
        "Because cooked chicken pasta loses all flavor after sitting in a refrigerator for twelve hours",
        "Because glass food containers crack whenever more than three portions sit on the same shelf",
        "Because refrigerated cooked meals stay safe 3 to 4 days, so freezing preserves the later portions safely",
      ],
      correct: 2,
    },
    reteach:
      "Remember the four-step batch-cook finish: Portion, Cool, Label, Rotate. Portion meals into single-serve shallow containers so heat escapes quickly and you only reheat one meal at a time. Get containers into a 40°F-or-colder fridge within two hours, stick a four-part label (dish, cooked date, use-by date, allergen/reheat note) on the lid, and put the earliest eat-by date at the front of the shelf—or freeze extras for next week.",
    transfer: {
      setting: "Campus kitchenette shared fridge",
      prompt:
        "On Tuesday evening, Hannah batch-cooks baked salmon and quinoa for Wednesday and Thursday lunches, plus two bonus portions she hopes to eat next Monday. How should she store and label the four containers?",
      choices: [
        "Store all four containers on the fridge door labeled 'Fish' so she can eat them anytime through next week",
        "Refrigerate Wednesday and Thursday portions with 'Cooked Tue / Eat by Thu–Fri (Fish)' and freeze the Monday portions labeled with date",
        "Leave all four containers in her backpack overnight so the quinoa stays soft before lunchtime",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Andre cooks lentil soup at 4:30 PM on Sunday, divides it into three labeled single portions ('Lentil Soup | Cooked 11/3 | Use by 11/6'), cools them, and refrigerates them at 6:00 PM. On Tuesday he heats one container halfway in the microwave, eats half, and puts the warm half back in the fridge for Thursday. Which step needs correction?",
      choices: [
        "Heat the single portion thoroughly to 165°F and avoid re-chilling partially reheated food for later days",
        "Leave the cooked pot on the stove for four hours on Sunday before moving it into containers",
        "Remove the cooked date from the lid because soup stays fresh in the refrigerator for two full weeks",
      ],
      correct: 0,
      rubric: {
        what: "portioning, cooling, labeling, and storing batch-cooked meals safely for three days",
        notYet:
          "Leaves cooked meals unrefrigerated beyond two hours, omits cooked/use-by dates, or repeatedly reheats one bulk container.",
        partly:
          "Refrigerates meals in portions promptly, needing a cue to include all label details or freeze servings past the 3–4 day window.",
        yes: "Portions cooked meals into shallow containers within two hours, applies complete date/allergen labels, and follows safe fridge/freezer and reheating limits.",
      },
    },
  },

  "aivo.life.11.compare-commute-options": {
    materials:
      "commute comparison matrix, transit pass fee table, paratransit policy sheet, and personal weekly schedule",
    stimulus:
      "Monthly Commute Comparison — 4-Day/Week Internship (16 Workdays = 32 One-Way Trips/Month)\n• Option A — City Bus (Accessible Low-Floor): $2.25/ride ($72/mo pay-per-ride) OR $56/mo unlimited pass; 35 min door-to-door; every 15 min (92% on-time).\n• Option B — Rideshare App: $11.50 average/ride ($368/mo); 18 min door-to-door; prices surge and waits double during rain/rush hour.\n• Option C — ADA Paratransit: $3.50/ride ($112/mo); 45 min + 30-min pickup window; requires booking 24 hrs ahead; guaranteed curb-to-curb wheelchair lift.\n• Option D — E-Trike / Bike + Rainy-Day Bus: $0 fuel; 22 min dry days; 4 rainy days/mo on bus ($4.50/day = $18/mo); needs secure workplace lockup.",
    teach:
      "Picking a commute for a recurring job or class is very different from planning a single weekend outing: small daily costs and reliability snags multiply across 32 trips a month. Always compare options across four concrete factors—total monthly cost, realistic door-to-door time, schedule reliability, and physical or sensory access needs. For example, paying $2.25 per bus ride looks cheaper in the moment than a $56 pass, yet across 32 monthly trips per-ride fares hit $72—meaning the pass saves $16 every month and covers weekend errands too. Likewise, a slightly longer route with high on-time reliability or guaranteed wheelchair accessibility often beats a faster rideshare that drains your paycheck or surges in bad weather.",
    guided: {
      prompt:
        "Using the Monthly Commute Comparison for a 4-day-a-week internship (32 trips/month), how does the $56 unlimited City Bus pass compare to paying $2.25 per ride?",
      choices: [
        "The $56 pass saves $16 per month compared with $72 in single fares and also covers extra trips",
        "Paying $2.25 per ride costs $45 per month, making single fares $11 cheaper than the unlimited pass",
        "Both payment choices cost the exact same $56 per month because drivers stop charging after 20 rides",
      ],
      correct: 0,
      hint: "Multiply 32 one-way trips by $2.25 and compare that total to the $56 unlimited monthly pass.",
    },
    practice: {
      prompt:
        "Zoe earns $140 per week ($560/month) at her internship and needs a dependable commute that fits her budget without requiring 24-hour advance booking. Comparing Options A and B on the table, which choice fits best?",
      choices: [
        "Option B (Rideshare at $368/month) because saving 17 minutes is worth spending two-thirds of her pay",
        "Option A (City Bus pass at $56/month) because it keeps costs at 10% of pay with frequent 15-minute service",
        "Option B (Rideshare) because rideshare fares never change during heavy rain or weekday rush hour",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each student's recurring commute priority to the option on the matrix that aligns best.",
      pairs: [
        ["Needs guaranteed curb-to-curb wheelchair lift and fixed $112/mo budget", "Option C — ADA Paratransit"],
        ["Wants lowest monthly spend ($18/mo) and has dry-weather e-trike lockup", "Option D — E-Trike + Rainy-Day Bus"],
        ["Needs flexible frequent service under $60/mo without booking 24 hours ahead", "Option A — City Bus Unlimited Pass"],
        ["One-time late-night emergency backup when bus service stops running", "Option B — Occasional Rideshare Backup"],
      ],
    },
    check: {
      prompt:
        "Why does the comparison matrix include both travel time AND booking or weather reliability alongside monthly dollar cost?",
      choices: [
        "Because employers legally require every intern to own a bicycle before signing a shift schedule",
        "Because monthly transit passes automatically expire whenever a commuter takes more than 16 trips",
        "Because a cheap or fast option still disrupts attendance if weather surges or missed booking windows leave you stranded",
      ],
      correct: 2,
    },
    reteach:
      "When evaluating a regular commute, multiply out a full month—never just one morning ride—and score each option on four columns: monthly cost, door-to-door time, reliability/weather backup, and accessibility. Multiply round trips per week by four to spot pass savings, check whether booking rules match your schedule flexibility, and keep a low-cost backup plan ready for rainy days or service alerts.",
    transfer: {
      setting: "Trade-school evening program",
      prompt:
        "Malik attends welding classes 3 nights/week (24 one-way trips/month) ending at 9:30 PM. Bus Route 9 costs $2.00/ride ($48/mo) and stops running at 9:00 PM; a commuter shuttle costs $65/mo and runs until 10:30 PM; rideshares cost $14/trip ($336/mo). Which commute fits his recurring schedule?",
      choices: [
        "The $65/month commuter shuttle because it covers both directions safely after his 9:30 PM dismissal at a predictable price",
        "Bus Route 9 alone because $48/month is cheaper even though no bus runs home after 9:00 PM",
        "Rideshare both ways every night because $336/month is lower than paying a monthly shuttle fee",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Aisha uses a power wheelchair and starts a 4-day/week clinic internship (32 trips/month). The accessible low-floor bus ($56/mo) requires a steep unplowed half-mile hill in winter, whereas ADA Paratransit ($112/mo) picks up at her door if booked a day ahead. How should she weigh the options for winter?",
      choices: [
        "Choose the $56 bus regardless of icy sidewalks because lower price is the only factor that matters",
        "Choose ADA Paratransit for winter safety and reliability while setting a daily alarm to submit the 24-hour booking",
        "Skip booking paratransit in advance and call for immediate pickup ten minutes before every shift",
      ],
      correct: 1,
      rubric: {
        what: "comparing recurring commute options across monthly cost, travel time, reliability, and access needs",
        notYet:
          "Focuses on one-way fare or travel time alone while overlooking monthly totals, operating hours, weather, or accessibility barriers.",
        partly:
          "Calculates monthly commute costs accurately, needing support to weigh reliability, advance-booking rules, or seasonal access constraints.",
        yes: "Computes full monthly costs accurately and selects a sustainable commute balancing time, budget, reliability, and personal access needs.",
      },
    },
  },

  "aivo.life.11.compare-credit-offers": {
    materials:
      "borrowing offer comparison sheet, Regulation Z disclosure box guide, calculator, and one-year total-cost worksheet",
    stimulus:
      "12-Month Borrowing Comparison Sheet — $1,200 Laptop & Assistive Tech Purchase\n• Offer A (Credit Union Personal Loan): 10% APR | $0 upfront fee | Monthly payment: $105.50 × 12 = $1,266.00 -> Total 1-year borrowing cost: $66.00.\n• Offer B (Store Financing Plan): 6% quoted interest rate | $85.00 upfront processing/account fee | Monthly payment: $103.28 × 12 = $1,239.36 + $85.00 fee = $1,324.36 -> Total 1-year borrowing cost: $124.36.\n• Credit Card Check ($600 carried average balance over 1 year): Card X = 18% APR, $0 annual fee (~$108 interest + $0 = $108/yr) vs. Card Y = 15% APR, $59 annual fee (~$90 interest + $59 = $149/yr).\n• Rule: Always compare on the SAME time horizon (12 months) and add EVERY fee—annual, application, or processing—to total interest.",
    teach:
      "Lenders love highlighting a low monthly payment or an eye-catching interest rate in bold print while tucking upfront processing fees or annual fees into fine print. To find out which credit card or loan truly costs less, line both offers up over the exact same time horizon—such as 12 months—and add every single dollar you will pay: total monthly payments plus all upfront, annual, or account fees. On the comparison sheet, Offer B advertises a 6% rate and a slightly smaller $103.28 monthly bill, yet its $85 upfront fee pushes the 1-year total to $1,324.36—$58.36 MORE than Offer A's 10% APR with zero fees ($1,266.00). Under federal disclosure rules, credit card annual fees sit outside the stated APR, so calculating interest plus fees side by side protects your budget from hidden costs.",
    guided: {
      prompt:
        "Comparing Offer A and Offer B on the 12-Month Borrowing Comparison Sheet for the $1,200 purchase, which loan costs less over one year and by how much?",
      choices: [
        "Offer B costs $26.64 less because its monthly payment is $2.22 lower than Offer A each month",
        "Offer A costs $58.36 less overall ($1,266.00 vs. $1,324.36) because Offer B's $85 fee outweighs its lower rate",
        "Both offers cost the exact same $1,200 because upfront processing fees do not count as borrowing costs",
      ],
      correct: 1,
      hint: "Compare Offer A's $1,266.00 total against Offer B's 12 payments ($1,239.36) PLUS its $85.00 upfront fee.",
    },
    practice: {
      prompt:
        "Using the Credit Card Check on the comparison sheet, a student carries a $600 average balance for one year. Card X charges 18% APR with a $0 annual fee ($108 interest), while Card Y charges 15% APR with a $59 annual fee ($90 interest). Which card costs less over the year?",
      choices: [
        "Card Y costs $18 less because 15% APR is three percentage points lower than 18% APR",
        "Both cards cost $149 because annual fees are automatically waived whenever interest is charged",
        "Card X costs $41 less ($108 vs. $149) because Card Y's $59 annual fee exceeds its $18 interest savings",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each borrowing disclosure term to what it tells you when comparing two offers.",
      pairs: [
        ["Annual Percentage Rate (APR)", "Yearly rate of interest charged on borrowed balances"],
        ["Annual or upfront processing fee", "Flat dollar charge that must be added to total cost"],
        ["Total of 12 payments + all fees", "True 1-year dollar amount leaving your bank account"],
        ["Same 12-month time horizon", "Fair baseline so longer terms do not disguise extra interest"],
      ],
    },
    check: {
      prompt:
        "Why can focusing only on a lower monthly payment mislead a borrower comparing two loans?",
      choices: [
        "Upfront fees or a stretched repayment term can make the total paid far higher despite a smaller monthly bill",
        "Lenders forbid borrowers with lower monthly payments from checking their remaining loan balance online",
        "A smaller monthly payment always means the lender charged a 0% interest rate for the entire loan",
      ],
      correct: 0,
    },
    reteach:
      "Never judge a credit offer by its headline rate or monthly payment alone. Put Offer A and Offer B side by side on the exact same 12-month timeline and run one simple formula: (Monthly payment × 12) + All upfront or annual fees − Amount borrowed = True 1-year borrowing cost. Comparing those two final dollar totals exposes immediately when a 'lower rate' offer with steep fees actually drains more cash from your wallet.",
    transfer: {
      setting: "Auto-repair financing desk",
      prompt:
        "To cover an $800 wheelchair-ramp repair over 12 months, Loan C charges 12% APR with $0 fee ($71.08/month = $852.96 total), while Loan D charges 9% interest with a $45 annual account fee ($69.96/month = $839.52 in payments plus $45 fee = $884.52 total). Which loan saves money over the year?",
      choices: [
        "Loan D saves $13.44 over the year because $839.52 in monthly payments is lower than $852.96",
        "Both loans cost $800 over the year as long as every monthly payment arrives before the due date",
        "Loan C saves $31.56 over the year ($852.96 vs. $884.52) once Loan D's $45 account fee is included",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Comparing two first-time credit cards for a student who plans to pay the statement balance in full every month (paying $0 interest): Card 1 has 24% APR and $0 annual fee; Card 2 has 17% APR and a $49 annual fee. On a 1-year horizon with full monthly payoff, which card costs less and why?",
      choices: [
        "Card 2 costs less because 17% APR always lowers your yearly bill even when you pay $0 in interest",
        "Card 1 costs $49 less ($0 vs. $49) because paying in full avoids interest while Card 2 still charges its annual fee",
        "Both cards cost $49 per year because every credit card adds a standard fee for paying on time",
      ],
      correct: 1,
      rubric: {
        what: "comparing borrowing and credit offers over the same one-year horizon using APR and all fees",
        notYet:
          "Chooses an offer based solely on headline APR or monthly payment while leaving out upfront or annual fees.",
        partly:
          "Identifies APR and fees separately, needing a prompt to sum 12 months of payments plus fees onto one shared timeline.",
        yes: "Calculates true one-year total cost including both interest and all fees to identify the less expensive offer accurately.",
      },
    },
  },

  "aivo.life.11.compare-news-sources": {
    materials:
      "paired-coverage comparison worksheet, headline-vs-fact highlighter, and algorithm-signal checklist",
    stimulus:
      "Side-by-Side Local Transit Fare Coverage — Same City Council Vote (5–4 Approval)\n• Source A (Civic Metro Ledger — Local Newsroom): Headline: 'Council Narrowly Passes $0.25 Bus Fare Hike While Expanding Youth Free-Pass Eligibility.' Quotes the transit budget director, two riders, and a dissenting council member; links the full 18-page fiscal report.\n• Source B (Viral Commuter Clip — Commentary Feed): Headline: 'CITY ROBS RIDERS BLIND WITH OUTRAGEOUS FARE HIKE!' 45-second video showing one angry commuter; omits the $0.25 exact figure and the youth free-pass expansion; captions urge viewers to 'RAGE-SHARE BEFORE FRIDAY!'\n• Feed Algorithm Note: Social feeds prioritize watch time, rapid comments, and strong emotional reactions (anger/outrage), which boosts sensational posts far more often than nuanced local reporting.",
    teach:
      "Staying informed as a young adult requires reading past the headline and asking two sharper questions: what did each source choose to include or leave out, and why did my feed put this post in front of me? Two accounts of the exact same city-council vote can leave completely different impressions when one links the public budget report and quotes multiple viewpoints while the other strips out exact numbers and leans on loaded words like 'robs riders blind.' Social-media ranking algorithms are engineered to maximize engagement—comments, shares, and watch time—not accuracy or balance. Comparing at least two independent sources side by side exposes framing bias, missing context, and outrage bait before you form an opinion or reshare a claim.",
    guided: {
      prompt:
        "Comparing Source A and Source B on the Side-by-Side Local Transit Fare Coverage sheet, what key detail does Source B omit that changes how a commuter understands the council vote?",
      choices: [
        "Source B omits the color of the city buses and the names of every bus driver in the metro area",
        "Source B omits the exact time of day the council members ate lunch before casting their votes",
        "Source B omits the $0.25 exact increase and the expanded youth free-pass eligibility alongside opposing quotes",
      ],
      correct: 2,
      hint: "Look closely at what concrete facts appear in Source A's coverage that never appear in Source B's clip.",
    },
    practice: {
      prompt:
        "Why does Source B's 45-second outraged clip gather 40,000 views in two hours on a student's social feed while Source A's linked budget report gets only 600 clicks?",
      choices: [
        "Ranking algorithms amplify high-emotion content that sparks quick comments and shares rather than nuanced context",
        "Social platforms verify short video clips with independent fact-checkers before boosting them to users",
        "Local newsrooms are legally prohibited from publishing public city-council vote tallies on the internet",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each media clue to what it signals when evaluating how a story is covered.",
      pairs: [
        ["Links directly to the 18-page public council budget report", "Primary-source transparency and verifiability"],
        ["All-caps headline calling a $0.25 increase 'ROBBERY'", "Loaded emotional framing designed to provoke"],
        ["Quotes only one furious bystander without opposing voices", "One-sided source selection omitting context"],
        ["Prompt telling viewers 'RAGE-SHARE BEFORE FRIDAY!'", "Engagement hook crafted for feed algorithms"],
      ],
    },
    check: {
      prompt:
        "What is the most reliable way to spot framing bias when a trending post claims a new state law cancels student transit discounts?",
      choices: [
        "Read the top three replies in the comment thread to see whether most commenters sound upset",
        "Compare the post against an independent news report and the official state transit agency notice",
        "Check how many followers the creator has and assume large accounts always quote laws accurately",
      ],
      correct: 1,
    },
    reteach:
      "Use a three-lens check whenever two stories clash: Facts, Framing, and Feed. Under Facts, list what concrete numbers, dates, and primary documents appear in each version—and notice what got left out. Under Framing, circle emotionally charged adjectives or one-sided quotes trying to steer your reaction. Under Feed, ask whether an algorithm surfaced the post because it provoked strong clicks, then verify the core claim with a primary public record or second independent outlet.",
    transfer: {
      setting: "Neighborhood housing ballot debate",
      prompt:
        "Before voting in a local election, Kendra sees two posts about a proposed apartment-zoning rule: an anonymous neighborhood group graphic claiming 'TOWERS WILL DESTROY EVERY PARK' with no link, and a civic voter guide summarizing height limits with a link to the city ordinance. What should Kendra examine first?",
      choices: [
        "Share the neighborhood graphic immediately because bold red lettering usually signals urgent truth",
        "Skip voting altogether since two online sources disagree about the wording of a local ballot item",
        "Read the linked city ordinance and check a second local news outlet to verify actual park and height rules",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Tariq watches three heated videos criticizing a new minimum-wage rule, and suddenly his entire 'For You' tab shows only creators attacking the policy. What explains that shift, and how should Tariq evaluate the issue?",
      choices: [
        "Engagement history trained the feed to serve one viewpoint, so he should actively search primary policy texts and balanced outlets",
        "The sudden flood of identical videos proves every economist and worker in the state agrees with those creators",
        "Clearing his browser cookies guarantees every future video on social media will automatically show balanced reporting",
      ],
      correct: 0,
      rubric: {
        what: "comparing two accounts of an event for omission, framing bias, and algorithmic amplification",
        notYet:
          "Accepts viral headlines or engagement counts as proof of accuracy without comparing evidence or noticing missing context.",
        partly:
          "Spots emotional language in one source, needing a prompt to connect missing primary facts or feed-algorithm incentives.",
        yes: "Compares multiple sources systematically to identify omissions, loaded framing, and algorithmic bias, verifying claims against primary records.",
      },
    },
  },

  "aivo.life.11.decision-support-options": {
    materials:
      "four-option adult decision-support comparison chart, local legal-aid explainer sheet, and plain-language scenario cards",
    stimulus:
      "Adult Decision-Support Options — Who Decides & Who Helps?\n1. Independent Decision-Making: You make and sign all personal, financial, and medical choices yourself (using everyday advice from friends/family whenever you choose).\n2. Supported Decision-Making (SDM): You remain the sole legal decision-maker; a written voluntary agreement names trusted supporters who help gather info, explain choices, and attend meetings with you.\n3. Power of Attorney (POA) / Healthcare Proxy: You voluntarily sign a legal document authorizing a trusted agent to act on specific matters (such as paying bills or speaking to doctors if you are hospitalized), and you can revoke it while able.\n4. Guardianship / Conservatorship: A court removes some or all legal decision rights from the adult and transfers them to a court-appointed guardian—the most restrictive option, used only after less restrictive supports are considered.",
    teach:
      "Adult decision support is not an all-or-nothing choice between doing everything completely alone and giving up all legal rights. On the comparison chart, four options sit along a clear spectrum of who holds legal authority. Under independent living and supported decision-making, YOU keep 100% of your legal rights while choosing who advises you. A power of attorney or healthcare proxy lets you voluntarily name a trusted backup agent for defined tasks—such as medical emergencies or banking while traveling—and you can narrow or revoke that document. Guardianship sits at the far end because a judge legally transfers decision rights to another person; knowing these differences in plain terms helps you advocate for the least restrictive support that actually matches your needs.",
    guided: {
      prompt:
        "Looking across all four arrangements on the Adult Decision-Support Options chart, how does Power of Attorney differ from court-ordered Guardianship?",
      choices: [
        "Guardianship is voluntary and easy to cancel overnight, whereas Power of Attorney requires a jury trial",
        "Power of Attorney transfers every personal right permanently, whereas Guardianship covers only bank deposits",
        "Power of Attorney is voluntarily granted and revocable for specific areas, whereas Guardianship removes rights by court order",
      ],
      correct: 2,
      hint: "Compare who initiates each arrangement (you voluntarily vs. a court) and what happens to your legal rights.",
    },
    practice: {
      prompt:
        "Brianna wants to stay the sole legal signer on her apartment lease and medical forms, while naming her older sister and mentor on paper so clinics know they are invited to help explain test results. Which option fits her goal?",
      choices: [
        "Full court-ordered guardianship transferring all medical and housing authority to her sister",
        "Supported decision-making (SDM) naming her sister and mentor as chosen advisers while she decides",
        "Refusing all written forms so clinic staff guess which visitors are allowed inside exam rooms",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each adult decision-support option to the plain-language rule describing who holds legal authority.",
      pairs: [
        ["Independent decision-making", "You decide everything yourself with informal everyday advice"],
        ["Supported decision-making (SDM)", "You keep legal control with named advisers helping explain options"],
        ["Power of Attorney (POA)", "You voluntarily authorize an agent for specific tasks or emergencies"],
        ["Guardianship / Conservatorship", "A court removes legal decision rights and assigns a guardian"],
      ],
    },
    check: {
      prompt:
        "Why do transition planners and disability-rights advocates look at SDM and limited powers of attorney before anyone considers guardianship?",
      choices: [
        "Because less restrictive supports preserve the adult's legal autonomy while still providing real-world help",
        "Because courts refuse to allow adults with disabilities to use supported decision-making agreements",
        "Because guardianship automatically pays a young adult's rent and college tuition for life",
      ],
      correct: 0,
    },
    reteach:
      "Sort the four adult arrangements by asking one plain question: Who holds the legal pen? In Independent living and Supported Decision-Making, YOU hold the pen—the difference is that SDM puts your chosen helper team in writing so doctors, schools, and banks welcome them alongside you. In a Power of Attorney, YOU voluntarily hand a spare pen to a trusted backup for specific tasks you define. Only in Guardianship does a court take the pen away and place it in someone else's hands.",
    transfer: {
      setting: "Pre-surgery hospital intake",
      prompt:
        "Before an outpatient knee surgery where he will be under anesthesia for two hours, Andre wants his aunt authorized to make medical choices ONLY if an unexpected complication occurs while he is unconscious. Which arrangement fits?",
      choices: [
        "Ask a judge for permanent full guardianship over all of Andre's future housing and income",
        "Sign a Healthcare Proxy / Medical Power of Attorney naming his aunt for situations when he cannot communicate",
        "Leave every medical form unsigned and hope the hospital calls his aunt automatically during surgery",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "At a Grade 11 transition meeting, a relative suggests seeking full guardianship when Elena turns 18 solely because Elena gets overwhelmed comparing utility bills and health insurance plans. Using the decision-support spectrum, which response accurately represents less restrictive alternatives?",
      choices: [
        "Full guardianship is the only legal way a relative is ever permitted to look at a utility bill with an adult",
        "Elena must manage every insurance and utility document completely alone with zero help once she turns 18",
        "Supported decision-making or a narrow financial POA lets a trusted person help review bills while Elena keeps legal rights",
      ],
      correct: 2,
      rubric: {
        what: "comparing independent, supported decision-making, power of attorney, and guardianship arrangements in plain terms",
        notYet:
          "Confuses supported decision-making or power of attorney with court-ordered guardianship, or misstates who holds legal authority.",
        partly:
          "Distinguishes independent living from guardianship accurately, needing a prompt to differentiate SDM from a voluntary POA.",
        yes: "Clearly explains who decides and who helps under all four options and matches real-life situations to the least restrictive fit.",
      },
    },
  },

  "aivo.life.11.explore-postsecondary-options": {
    materials:
      "post-school program tour scorecard, personal priority checklist, disability-services question sheet, and cost/commute summary",
    stimulus:
      "Post-School Option Tour Comparison Notes (Student Priorities: Hands-On Learning, Bus Accessible, <$5,000/yr Out-of-Pocket, Quiet Testing Access)\n• Option 1 — Harbor Community College (IT Support Certificate, 1 yr): Tuition $3,800/yr (grants available); Route 14 bus direct (25 min); Disability Services offers quiet testing room + note-taking tech; mix of lab (60%) and lecture (40%).\n• Option 2 — Valley Trades Institute (HVAC Diploma, 9 mo): Tuition $9,400/yr (loans needed); no bus line—requires 20-min car ride; 85% hands-on shop floor; small instructor check-ins, no formal disability office.\n• Option 3 — Civic Paid Apprenticeship / Supported Work (Warehouse Logistics): Pays $17/hr during training; Route 14 bus direct (30 min); job coach provided through VR for first 6 months; 100% hands-on.",
    teach:
      "Comparing post-secondary paths—whether a community college certificate, trade program, or paid apprenticeship with supported work—works best when you measure every option against YOUR actual priorities instead of someone else's prestige ranking. Before touring a campus or training site, write down four or five personal non-negotiables: how you learn best (hands-on vs. lecture), realistic annual cost after grants, daily commute access, and concrete disability or coaching supports. Recording structured pros and cons during each visit prevents glossy brochures from hiding dealbreakers like a missing bus route or steep loan debt. When you lay two or three toured programs side by side on the same criteria, the strongest personal fit stands out clearly.",
    guided: {
      prompt:
        "Using the Post-School Option Tour Comparison Notes and the student's four stated priorities, why does Harbor Community College fit better than Valley Trades Institute for this specific learner?",
      choices: [
        "Harbor meets all four priorities—bus access, under $5,000 tuition, lab work, and quiet testing—whereas Valley lacks bus transit and exceeds the budget",
        "Harbor guarantees a higher hourly paycheck during the first week of class than Valley Trades Institute",
        "Valley Trades Institute requires students to complete four years of abstract lectures before touching equipment",
      ],
      correct: 0,
      hint: "Check each program line by line against the student's four priorities listed in the header.",
    },
    practice: {
      prompt:
        "During a campus tour of a two-year culinary program, Marco loves the spotless test kitchens, yet the admissions tour skips past tuition fees and campus access offices. What should Marco do before ranking this option?",
      choices: [
        "Enroll immediately on the strength of the kitchen tour because financial details sort themselves out later",
        "Cross the school off permanently without asking any follow-up questions about cost or supports",
        "Request written net-cost figures, check the commute schedule, and speak with the disability-services staff",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each post-school program question to the personal priority category it evaluates.",
      pairs: [
        ["What percentage of class hours happen in a hands-on lab vs. lecture?", "Learning format fit"],
        ["How much remains to pay per year after grants and scholarships?", "Total financial affordability"],
        ["Which accessible transit line or paratransit zone reaches the site?", "Daily commute feasibility"],
        ["How are extended time, captions, or job coaching requested and delivered?", "Access and support availability"],
      ],
    },
    check: {
      prompt:
        "Comparing Option 1 (IT Certificate) and Option 3 (Civic Paid Apprenticeship) on the tour sheet, what trade-off separates them most clearly?",
      choices: [
        "Option 1 offers zero access supports while Option 3 charges $9,400 in upfront tuition fees",
        "Option 3 pays $17/hr immediately with a VR job coach in 100% hands-on work, while Option 1 builds an IT credential at $3,800 tuition",
        "Neither option sits near Route 14 bus service, so both require purchasing a car before enrollment",
      ],
      correct: 1,
    },
    reteach:
      "Never walk into a college fair, trade-school tour, or supported-work visit empty-handed. Build a simple four-row scorecard before you arrive: (1) Daily Learning/Work Style, (2) Real Cost or Pay, (3) Accessible Commute, and (4) Concrete Supports. Fill in pros and cons right after every tour while details are fresh, then compare programs side by side against your priorities—not the flashiest brochure.",
    transfer: {
      setting: "Regional trade-program open house",
      prompt:
        "Sonia is comparing two dental-assistant programs. Program X costs $4,200, sits two blocks from her light-rail stop, and offers captioned video lectures; Program Y costs $11,800, sits in a highway office park with no transit, and promises 'exciting career energy.' Which tour record gives Sonia a grounded comparison?",
      choices: [
        "Documenting Program X's lower cost, rail access, and captioning against Program Y's debt and transit barrier",
        "Scoring Program Y higher purely because its brochure features newer lobby photos and bold slogans",
        "Ignoring caption availability at both programs until after paying non-refundable tuition deposits",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Julian thrives in 100% hands-on settings, wants to avoid borrowing student loans, relies on public transit, and benefits from a job coach during his first six months. Reviewing Options 1, 2, and 3 on the tour sheet, which choice matches his priorities best and why?",
      choices: [
        "Option 2 (Valley Trades) because an $9,400 loan and car-only commute match his hands-on interest",
        "Option 1 (Harbor College) because 40% classroom lectures match a learner seeking 100% hands-on pay",
        "Option 3 (Civic Paid Apprenticeship) because it pairs $17/hr debt-free pay with Route 14 transit, hands-on work, and VR job coaching",
      ],
      correct: 2,
      rubric: {
        what: "comparing two or more post-school options against personal learning, cost, commute, and support priorities",
        notYet:
          "Picks a program from marketing appeal alone while skipping cost, commute access, learning style, or support verification.",
        partly:
          "Lists basic pros and cons from a tour, needing support to weigh trade-offs directly against personal non-negotiable priorities.",
        yes: "Evaluates concrete program facts—format, net cost or wages, accessible commute, and supports—to select the best personal fit.",
      },
    },
  },

  "aivo.life.11.gather-id-documents": {
    materials:
      "vital-records inventory checklist, official agency replacement directory, fireproof folder guide, and privacy-storage card",
    stimulus:
      "Identity Records Inventory & Official Replacement Guide\n• Certified Birth Certificate: Issued by the county/state Vital Records Office where you were born (needed to get a state ID or passport); photocopies are NOT accepted as certified originals.\n• Social Security Card: Replaced FREE through the Social Security Administration (ssa.gov or local SSA office); never pay third-party 'expedite' websites.\n• State Photo ID / REAL ID or Driver's License: Issued by your state DMV/BMV (requires identity proof + SSN proof + 2 proofs of residential address such as utility bill, school transcript, or bank statement).\n• Employment Verification (Form I-9): Requires either 1 List A document (U.S. Passport) OR 1 List B photo ID (State ID) + 1 List C work-authorization document (Social Security card or certified birth certificate).\n• Privacy Rule: Store originals locked at home—carry ONLY your State ID daily, never your Social Security card in your wallet.",
    teach:
      "Applying for your first paid job, opening a bank account, enrolling in college, or signing an apartment lease all hit an immediate roadblock if your core identity records are missing or uncertified. Taking inventory during Grade 11 gives you calm lead time to locate three foundational documents—a certified birth certificate, a Social Security card, and a state-issued photo ID—and replace any missing record strictly through official government offices. Notice how documents unlock one another in sequence: you often need a certified birth certificate and Social Security card before the DMV will issue a state photo ID, and a new employer's Form I-9 accepts your state ID paired with your Social Security card. Just as vital is privacy security: keep original vital records locked at home, ignore third-party paid 'replacement' sites, and never carry your Social Security card loose in a daily wallet.",
    guided: {
      prompt:
        "Checking her document folder before applying for a summer job, Tessa discovers she has a state photo ID and a plain photocopy of her birth certificate, while her original Social Security card is lost. Using the Identity Records Inventory Guide, what is her safest replacement plan?",
      choices: [
        "Pay $79 to an advertised third-party website that promises overnight Social Security card delivery",
        "Request a free replacement Social Security card directly through ssa.gov or her local SSA office",
        "Use the plain photocopy of her birth certificate as a substitute because employers never inspect originals",
      ],
      correct: 1,
      hint: "Check the Social Security Card entry in the guide for both official agency and cost.",
    },
    practice: {
      prompt:
        "Before heading to the state DMV to apply for a State Photo ID, Eli checks his packet. He has his certified birth certificate and Social Security card. What else does the DMV line in the guide require?",
      choices: [
        "Two official proofs of residential address, such as a bank statement, school transcript, or utility bill",
        "A handwritten note from a friend confirming that Eli has lived in the city for at least six months",
        "His online banking password written on an index card so the clerk can confirm his account balance",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each missing identity document or need to the exact official agency or rule from the guide.",
      pairs: [
        ["Missing certified birth certificate", "County or state Vital Records Office where born"],
        ["Lost Social Security card", "Social Security Administration (free at ssa.gov or local office)"],
        ["Applying for a State Photo ID or REAL ID", "State DMV/BMV with ID, SSN, and 2 address proofs"],
        ["Daily wallet storage for Social Security card", "Keep locked at home—do not carry daily"],
      ],
    },
    check: {
      prompt:
        "Why does the guide warn against carrying your Social Security card and certified birth certificate in your everyday backpack or wallet?",
      choices: [
        "Because laminated paper cards stop working at DMV scanners whenever they get warm in a pocket",
        "Because employers fine new hires if they bring a Social Security card on their very first day of work",
        "Because losing a wallet containing both records exposes you to serious identity theft and slow replacement",
      ],
      correct: 2,
    },
    reteach:
      "Build a private three-item checklist right now: (1) Certified Birth Certificate (from Vital Records, with raised seal/stamp—not a plain photocopy), (2) Social Security Card (free through SSA), and (3) State Photo ID (from DMV using the first two plus two proofs of address). Replace missing records in that exact order only through `.gov` offices, keep originals locked in a home folder, and carry only your State ID day to day.",
    transfer: {
      setting: "First-day job HR onboarding",
      prompt:
        "Maya is hired at a campus bookstore and HR emails her to bring Form I-9 verification documents on Monday. She does not own a U.S. passport. Looking at the Employment Verification rule, what should Maya bring in a closed envelope and return home right after HR inspects it?",
      choices: [
        "Only her school lunch pin and a screenshot of her driver's permit taken on her phone",
        "Her State Photo ID (List B) paired with her original Social Security card (List C)",
        "A plain black-and-white photocopy of her Social Security card without any photo identification",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Devon needs a State Photo ID by August to start community college. Today in March he has zero identity documents in hand—his birth certificate was misplaced during a move and his Social Security card is missing. Which private action plan puts the agencies in the right sequence?",
      choices: [
        "Order a certified birth certificate from his birth-state Vital Records office first, then request a free SSA card, then visit the DMV with two address proofs",
        "Visit the DMV tomorrow with zero documents and ask them to print a birth certificate and Social Security card on site",
        "Upload photos of his family's tax returns to a paid commercial 'ID helper' site promising a bundled package",
      ],
      correct: 0,
      rubric: {
        what: "auditing core identity documents and planning official, privacy-safe replacement steps",
        notYet:
          "Relies on plain photocopies or paid third-party sites, carries a Social Security card daily, or skips prerequisite records.",
        partly:
          "Identifies missing vital records accurately, needing a prompt to match the correct official agency or required DMV address proofs.",
        yes: "Audits birth certificate, Social Security card, and State ID accurately, plans official government replacements in sequence, and protects storage privacy.",
      },
    },
  },

  "aivo.life.11.home-emergency-response": {
    materials:
      "home-hazard response flowchart, utility shutoff location map, emergency contact card, and AAC/text-to-911 alert template",
    stimulus:
      "Home Hazard Action Matrix — Exit First vs. Shut Off vs. Call Service\n• Natural Gas Smell (rotten-egg odor or hissing pipe): EVACUATE IMMEDIATELY. Do NOT flip light switches, unplug appliances, or use matches/phones inside. Once safely outside and away from the building, call 911 and the gas utility emergency line.\n• Active Burst Pipe / Heavy Water Leak: Shut off the fixture valve (under sink/behind toilet) or main water shutoff if safe and reachable; keep clear of wet electrical outlets; call landlord/building maintenance (or water utility if street main).\n• Power Outage (Whole Block vs. Single Room): Check if one room lost power (possible tripped circuit breaker) vs. whole street (utility outage). Report block outage to electric utility; keep fridge closed; NEVER run a gas stove or generator indoors; contact utility priority line if medical/power-chair charging is affected.\n• Carbon Monoxide (CO) Alarm Chirping Continuous Alert: EVACUATE IMMEDIATELY to fresh air and call 911 from outside; do not re-enter until fire crews clear the unit.",
    teach:
      "Different home emergencies demand completely different first moves, and mixing them up can turn a manageable problem into a serious danger. Invisible airborne hazards—like a rotten-egg natural gas smell or a continuous carbon monoxide alarm—require immediate evacuation to fresh air BEFORE calling 911 from outside, without touching light switches or electronics that could create a spark near gas. By contrast, a sudden pipe leak calls for turning off the local shutoff valve if safely reachable, staying clear of water near electrical outlets, and calling building maintenance right away. During a power outage, knowing how to distinguish a single-room tripped breaker from a neighborhood outage—and planning backup power for medical equipment or power-chair charging—keeps you calm and safe.",
    guided: {
      prompt:
        "Walking into the kitchen after evening class, Sam notices a sharp rotten-egg odor near the stove and hears a faint hiss. Using the Home Hazard Action Matrix, what is Sam's exact first move?",
      choices: [
        "Leave the home immediately without flipping switches or using the phone inside, then call 911 and the gas utility from outside",
        "Turn on the kitchen ceiling fan and overhead lights to look closely behind the stove for the leak",
        "Stay inside and send a non-urgent email to the landlord asking for a routine plumber visit next Tuesday",
      ],
      correct: 0,
      hint: "Look at the Natural Gas Smell row—what could trigger a spark inside the unit, and where should the call happen?",
    },
    practice: {
      prompt:
        "While brushing teeth, Nadia sees water spraying steadily from the cracked supply hose underneath the bathroom sink, pooling toward a wall outlet. What sequence handles this hazard safely?",
      choices: [
        "Leave the water spraying while she towels near the wet outlet and waits until morning to call anyone",
        "Avoid the wet outlet, turn the under-sink shutoff valve clockwise if safely reachable, and call landlord maintenance right away",
        "Pull the building fire alarm and call the gas utility emergency line to shut off the neighborhood gas main",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each home hazard scenario to its correct immediate response and service contact.",
      pairs: [
        ["Rotten-egg gas odor inside the kitchen", "Evacuate without touching switches; call 911 & gas utility outside"],
        ["Continuous carbon monoxide detector alarm", "Get everyone to fresh air right away; call 911 outside"],
        ["Steady leak spraying beneath a bathroom sink", "Turn under-sink valve off if safe; alert landlord maintenance"],
        ["Entire apartment block goes dark during a windstorm", "Report outage to electric utility; keep fridge shut & avoid indoor generators"],
      ],
    },
    check: {
      prompt:
        "During a winter power outage, why does the Home Hazard Action Matrix warn strictly against heating an apartment with a gas oven or bringing a portable generator indoors?",
      choices: [
        "Because electric utilities charge extra reconnection fees whenever tenants cook during storms",
        "Because gas ovens automatically lock shut whenever apartment hallway lights lose electricity",
        "Because burning fuel indoors without proper exhaust builds deadly odorless carbon monoxide rapidly",
      ],
      correct: 2,
    },
    reteach:
      "Sort home hazards with one fast safety fork: Air Danger vs. Utility Failure. If the air itself could ignite or poison you—gas smell, smoke, or a continuous carbon monoxide alarm—get out into fresh air immediately without touching switches, then call or text-to-911 from outside. If the air is safe and a utility fails—burst pipe or power outage—isolate what you safely can (shutoff valve, staying clear of wet outlets), check whether medical/mobility battery backup is needed, and contact the landlord or exact utility.",
    transfer: {
      setting: "Accessible ground-floor apartment",
      prompt:
        "At 11:00 PM, Leo's hallway carbon monoxide detector sounds four loud beeps repeatedly, though Leo smells nothing unusual and feels fine. Leo uses a motorized wheelchair and text-to-911. What should Leo do?",
      choices: [
        "Exit straight to outdoor fresh air via his accessible route and send a text-to-911 with his apartment address",
        "Unplug the detector battery and go back to sleep because dangerous leaks always have a strong odor",
        "Open one small bedroom window and wait until the landlord's office opens at 9:00 AM to report the alarm",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "During a summer storm, all power goes out across Priya's entire street while her roommate uses a nightly CPAP medical device. Priya checks her phone: 78% battery, no gas smell, no alarms. Which response covers both immediate safety and medical continuity?",
      choices: [
        "Start a small camping stove in the living room for light and leave the refrigerator door propped open",
        "Keep the fridge closed, report the outage to the electric utility's medical-priority line, and activate the backup battery or alternate-stay plan",
        "Assume a single room breaker tripped and flip every switch inside the main electrical panel repeatedly in the dark",
      ],
      correct: 1,
      rubric: {
        what: "selecting the appropriate exit, shutoff, and service-contact response for distinct home hazards",
        notYet:
          "Uses switches during a gas leak, ignores a CO alarm without odor, or contacts a mismatched utility or emergency service.",
        partly:
          "Evacuates for obvious smoke or gas hazards accurately, needing support to distinguish leak shutoffs, CO alarms, or outage safety rules.",
        yes: "Matches gas, CO, water-leak, and outage scenarios to the exact exit, containment, accessibility, and emergency-service actions.",
      },
    },
  },

  "aivo.life.11.internship-goals": {
    materials:
      "term work-experience goal tracker, weekly supervisor check-in log, evidence folder, and problem-solving adjustment sheet",
    stimulus:
      "Spring Term Internship Goal Tracker — Community Botanical Center (12-Week Term, Midpoint Week 6)\n• Goal 1 — Punctual Arrival: Clock in on time for >=90% of scheduled shifts. | Week 6 Evidence: 11 of 12 shifts on time (91.7%) -> ON TRACK.\n• Goal 2 — Independent Tool Restock: Restock potting bench accurately using visual checklist with <=1 reminder/week. | Week 6 Evidence: 4 consecutive weeks with 0 reminders -> MET EARLY.\n• Goal 3 — Visitor Wayfinding Support: Greet and direct visitors accurately using map card or AAC quick-phrases on >=5 shifts. | Week 6 Evidence: 1 of 5 shifts completed (STALLED — shifted to back greenhouse whenever front desk got loud).\n• Midpoint Review Rule: Keep working strategies for On-Track goals; diagnose the specific barrier and adjust schedule, environment, or supports for any Stalled goal.",
    teach:
      "Holding a high-school internship or work experience successfully over an entire term is about tracking measurable evidence against your set goals—not just hoping your supervisor feels good about your effort at the end. A midpoint work record shows three very different realities at once: goals that are on track, goals you have already mastered, and goals that have quietly stalled. When a goal stalls, strong interns do not hide it or blame themselves; they look at the evidence log to pinpoint the concrete barrier—such as background noise, a missing task opportunity, or an unclear tool—and propose a practical adjustment with their supervisor. Checking your progress halfway through the term leaves six full weeks to test a tweak and finish with solid documented proof.",
    guided: {
      prompt:
        "Reviewing the Week 6 Internship Goal Tracker for the Botanical Center, what does the evidence reveal about Goal 3 (Visitor Wayfinding Support), and why did it stall?",
      choices: [
        "Goal 3 is already finished because one shift of visitor greeting exceeds the five-shift term target",
        "Goal 3 stalled at 1 of 5 shifts because moving to the back greenhouse during loud front-desk periods prevented practice",
        "Goal 3 stalled because the intern missed more than half of all scheduled shifts during the first six weeks",
      ],
      correct: 1,
      hint: "Look closely at the Week 6 Evidence column for Goal 3 to spot both the count and the workplace barrier.",
    },
    practice: {
      prompt:
        "At the Week 6 check-in, the intern wants to get Goal 3 back on track before Week 12 while managing front-desk noise. Which adjustment directly addresses the documented barrier?",
      choices: [
        "Delete Goal 3 from the tracker quietly without telling the supervisor or transition coordinator",
        "Avoid the front entrance completely for the remaining six weeks and hope the final review skips Goal 3",
        "Ask the supervisor to schedule quiet weekday morning wayfinding blocks using noise-reducing earplugs and the map card",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each midpoint internship-record finding to the action that keeps term goals moving forward.",
      pairs: [
        ["Attendance logged at 11 of 12 shifts on time (91.7%)", "Maintain current morning commute and alarm routine"],
        ["Tool restock completed 4 weeks with zero reminders", "Log documented mastery and ask for a stretch task"],
        ["Visitor wayfinding stuck at 1 of 5 due to peak lobby noise", "Adjust shift timing or sensory support with supervisor"],
        ["Supervisor gave verbal praise not written on the log", "Record date and specific task example in evidence folder"],
      ],
    },
    check: {
      prompt:
        "Why is keeping concrete weekly evidence (shift counts, completed checklists, dated supervisor notes) more useful than relying on memory at the end of a 12-week internship?",
      choices: [
        "Documented counts pinpoint early bottlenecks while time remains to adjust and provide real examples for future references",
        "Interns who write down weekly shift counts are excused from following workplace safety and attendance policies",
        "Supervisors are not permitted to speak with interns unless every conversation is notarized in advance",
      ],
      correct: 0,
    },
    reteach:
      "Review your work-experience log at least every two weeks using a three-part routine: Count, Diagnose, Adjust. First count hard evidence against each term goal—how many shifts, checklists, or tasks are actually documented. Next diagnose any stalled goal by naming the real obstacle (schedule mismatch, sensory overload, unclear steps, or limited practice chances) rather than guessing. Finally bring one specific adjustment idea to your supervisor so you can test it and log fresh evidence before the term ends.",
    transfer: {
      setting: "Hospital mailroom work-based learning",
      prompt:
        "Halfway through a 10-week hospital mailroom placement, Malik has met his sorting-accuracy goal (98%), yet his goal to log 15 certified-package deliveries is stuck at 3 because certified mail arrives at 8:30 AM and his shift starts at 10:00 AM. What should Malik propose at his midpoint review?",
      choices: [
        "Stay silent about the schedule mismatch until Week 10 and accept an incomplete goal on his evaluation",
        "Ask his supervisor to mark all 15 deliveries complete anyway since his regular mail sorting is accurate",
        "Share the log showing the 8:30 AM mismatch and ask to shift one morning earlier or adjust the goal to afternoon courier logging",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "During Week 7 of a 12-week veterinary-clinic internship, Chloe's log shows 100% attendance and accurate cage-card updates, while her supply-inventory goal stalled at 2 of 6 weeks because the storage software updated and she felt unsure of the new screen layout. Which midpoint action demonstrates mature goal management?",
      choices: [
        "Hide the unfinished inventory sheet and focus exclusively on updating cage cards for the rest of the term",
        "Show the Week 7 tracker to her supervisor, name the software-layout change, and request a 10-minute walkthrough plus a quick-reference screenshot",
        "Quit the veterinary internship immediately because encountering a software update means the role cannot work",
      ],
      correct: 1,
      rubric: {
        what: "using a work-experience record to track term goals, verify evidence, and resolve stalled progress",
        notYet:
          "Relies on vague impressions without evidence counts, ignores stalled goals until term end, or drops out without troubleshooting.",
        partly:
          "Identifies which term goals are on track or stalled from a log, needing a prompt to pinpoint the barrier and request a concrete adjustment.",
        yes: "Audits documented evidence against each term goal, diagnoses specific workplace barriers, and proposes timely adjustments with a supervisor.",
      },
    },
  },

  "aivo.life.11.manage-adult-portals": {
    materials:
      "three-portal setup worksheet (health, school, bank), password-manager guide, recovery-plan template, and phishing-URL check card",
    stimulus:
      "Adult Account Portal Matrix — Separation & Recovery Plan\n• Portal 1 — Health Patient Portal (MyChart / Clinic): Unique 14+ char passphrase + authenticator 2FA; Recovery: secondary email + printed recovery code in locked home folder.\n• Portal 2 — College / School Portal (Financial Aid & Classes): Separate unique passphrase + campus 2FA; Recovery: personal non-school email (so graduation does not lock you out) + SMS/authenticator backup.\n• Portal 3 — Credit Union / Bank Portal: Highest-security unique passphrase + app push/hardware 2FA; Recovery: verified phone + branch in-person ID reset option.\n• Golden Rules: (1) NEVER reuse the same password across portals; (2) NEVER use your high-school `.edu` email as recovery for personal banking or health portals because school emails deactivate after graduation; (3) Store logins in a locked password manager plus one offline emergency recovery sheet.",
    teach:
      "As you transition into adulthood, three separate online portals quickly become essential—your health patient portal, your school or training portal, and your bank or credit union portal. Treating all three like one casual login creates two dangerous traps: reusing the same password lets a breach on one site unlock your bank account, and listing your high-school email as your recovery address locks you out permanently the month after graduation when the district closes that inbox. Setting up each portal with its own unique passphrase inside a password manager, pairing it with two-factor authentication, and recording a permanent recovery email plus offline backup codes guarantees you stay in control even if your phone breaks or gets stolen.",
    guided: {
      prompt:
        "Setting up his new credit-union banking portal in May of junior year, Omar starts typing his high-school district email (`omar.j@lincolnhigh.k12.us`) as the account recovery address. Using the Adult Account Portal Matrix, why should Omar change that choice?",
      choices: [
        "Because banks legally prohibit students under age 21 from receiving electronic statements by email",
        "Because school emails cannot open secure web pages on a home wireless network after 5:00 PM",
        "Because school district email accounts deactivate after graduation, cutting off future password recovery",
      ],
      correct: 2,
      hint: "Look at Golden Rule 2 in the portal matrix—what happens to a high-school email once you graduate?",
    },
    practice: {
      prompt:
        "Why does the Adult Account Portal Matrix require completely different passphrases for your health portal, school portal, and bank portal instead of adding '1', '2', and '3' to the end of one favorite word?",
      choices: [
        "Because attackers automatically test leaked passwords and tiny number variations across banking and health sites",
        "Because password managers refuse to store any passphrase that contains digits alongside lowercase letters",
        "Because clinic and bank websites share one combined login database that blocks matching usernames",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each adult-portal setup choice to whether it strengthens or weakens account security and recovery.",
      pairs: [
        ["Unique 15-character passphrase saved in a locked password manager", "Strong portal security practice"],
        ["Personal permanent email + printed 2FA backup codes locked at home", "Reliable account-recovery plan"],
        ["Same password used on gaming app, clinic portal, and checking account", "High credential-stuffing risk"],
        ["High-school email listed as the only recovery address for banking", "Post-graduation lockout risk"],
      ],
    },
    check: {
      prompt:
        "Maya drops her phone in water and needs to log into her health patient portal from a laptop to message her clinic before an appointment. Which recovery setup lets her sign back in safely?",
      choices: [
        "Calling a friend to guess her old passwords until the clinic website unlocks automatically",
        "Using her password-manager login plus an offline single-use 2FA recovery code stored in her locked home folder",
        "Creating a brand-new duplicate patient account under a fake birthdate so she can skip verification",
      ],
      correct: 1,
    },
    reteach:
      "Run a three-point check on every adult portal—Health, School, and Bank—before closing the setup tab: (1) Unique passphrase (never shared with another site, stored in a password manager), (2) Independent recovery (permanent personal email plus offline backup codes locked at home—never a temporary school inbox), and (3) Clean separation (bookmark the real official URL so you never type banking credentials into a fake text-message link).",
    transfer: {
      setting: "Post-graduation transition audit",
      prompt:
        "Two weeks before graduating high school, Devon audits his accounts and sees his student-loan portal, primary-care portal, and password manager all send recovery links to his expiring high-school email. What sequence prevents lockouts?",
      choices: [
        "Wait until the high-school inbox shuts off in July and hope each agency sends paper mail automatically",
        "Forward his high-school password to a public note app so anyone can reset his portals later",
        "Switch all three recovery emails to a secured personal email now, test one recovery code, and update his offline recovery sheet",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Elena sets up her bank portal, health portal, and community-college portal on one afternoon. She creates three unique passphrases in a password manager, saves offline 2FA recovery codes in her locked desk box, and receives an unexpected text claiming 'Bank Alert: Tap bit.ly/reset-now to verify.' What keeps her portals intact?",
      choices: [
        "Ignore the text link, open her saved official bank bookmark separately to check for alerts, and keep her recovery plan offline",
        "Tap the shortened text link immediately and enter her bank passphrase plus a single-use recovery code",
        "Reuse her college portal passphrase on the bank site so she can verify both accounts with one click",
      ],
      correct: 0,
      rubric: {
        what: "configuring separate adult portal logins with unique credentials and reliable offline recovery plans",
        notYet:
          "Reuses passwords across health, school, and banking portals, relies on temporary school emails for recovery, or enters logins into unverified links.",
        partly:
          "Creates separate passphrases accurately, needing a reminder to set permanent non-school recovery channels or store backup 2FA codes offline.",
        yes: "Maintains unique passphrases per portal in a manager, secures permanent recovery channels and offline backup codes, and verifies official portal URLs.",
      },
    },
  },

  "aivo.life.11.match-care-level": {
    materials:
      "four-tier healthcare decision guide, local clinic/urgent-care/ER directory card, insurance nurse-line card, and symptom-sorting cards",
    stimulus:
      "Verified Four-Tier Care Level Guide\n• Tier 1 — Emergency / 911 / ER: Chest pain, sudden trouble breathing, heavy uncontrolled bleeding, face drooping/slurred speech/arm weakness (stroke signs), severe allergic swelling, head injury with confusion or passing out.\n• Tier 2 — Urgent Care (Same-Day Walk-In): Deep cut needing stitches (bleeding controlled), suspected sprain or minor fracture needing an X-ray, painful ear infection or pink eye on a weekend, persistent high fever without breathing distress.\n• Tier 3 — Primary-Care Clinic (Scheduled Visit): Routine physical, prescription refill or medication adjustment, ongoing mild knee ache for two weeks, annual vaccine, non-urgent rash.\n• Tier 4 — Self-Care + Nurse Advice Line: Mild scratch/paper cut, ordinary common cold with mild congestion, minor muscle soreness after exercise (call nurse advice line or pharmacist whenever unsure—if symptoms worsen, step up a tier).",
    teach:
      "Knowing how to match a health event to the right tier of care—911/Emergency Room, Urgent Care, Primary-Care Clinic, or Self-Care—protects your health and saves you hours in waiting rooms and hundreds of dollars in avoidable ER bills. Always screen for life-threatening red flags first: chest pain, severe breathing trouble, stroke symptoms, severe allergic swelling, or head injury with confusion belong immediately with 911 (by voice or text-to-911) or the ER. When a problem needs same-day medical attention without threatening life—like a cut needing stitches or a twisted ankle that needs an X-ray on a Saturday—Urgent Care is built for fast walk-in treatment. Ongoing checkups, refills, and non-urgent aches belong with your primary-care clinic, while minor colds or scrapes start with self-care and a quick check with your insurance nurse advice line if you are uncertain.",
    guided: {
      prompt:
        "On a Saturday afternoon, Mateo slips on wet stairs, twists his ankle sharply, and cannot put weight on it, though he has no open fracture, head hit, or breathing trouble. Using the Verified Four-Tier Care Level Guide, which care tier matches best?",
      choices: [
        "Wait three weeks for an annual physical at his primary-care clinic while walking on the swollen ankle",
        "Stay home with only an adhesive bandage and never have the ankle evaluated by a clinician",
        "Go to a local Urgent Care clinic for a same-day exam and X-ray to rule out a fracture",
      ],
      correct: 2,
      hint: "Check Tier 2 (Urgent Care) for same-day injuries needing an X-ray without life-threatening red flags.",
    },
    practice: {
      prompt:
        "During lunch, Zoe bites into a pastry with hidden walnuts; within minutes her lips swell visibly, hives spread up her neck, and her voice turns hoarse as breathing feels tight. Which care tier is vital right now?",
      choices: [
        "Schedule a routine Tuesday primary-care clinic appointment through the patient portal",
        "Use prescribed epinephrine if available and call or text 911 immediately for emergency care",
        "Rest quietly at home with cold water and wait until evening to message a nurse advice line",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each health situation to its appropriate tier on the Verified Four-Tier Care Level Guide.",
      pairs: [
        ["Sudden face drooping and slurred speech at dinner", "Tier 1 — 911 / Emergency Room"],
        ["Kitchen knife cut on palm needing stitches on Sunday", "Tier 2 — Urgent Care walk-in"],
        ["Daily asthma inhaler running low with 10 days left", "Tier 3 — Primary-Care Clinic"],
        ["Mild stuffy nose and scratchy throat with normal breathing", "Tier 4 — Self-Care + Nurse Line if unsure"],
      ],
    },
    check: {
      prompt:
        "Why does the guide recommend calling your insurance or clinic nurse advice line when a symptom sits on the border between self-care and urgent care?",
      choices: [
        "A registered nurse can triage your specific symptoms and direct you safely up or down a tier without guessing",
        "Calling a nurse line automatically ships prescription antibiotics to your door without any medical exam",
        "Urgent care clinics refuse entry unless every patient presents a printed approval code from a nurse line",
      ],
      correct: 0,
    },
    reteach:
      "Triage any health event from the top down so you never miss a true emergency. Step 1: Any breathing trouble, chest pain, stroke sign, severe bleeding, allergic swelling, or head confusion -> 911 / ER right away. Step 2: Needs same-day stitches, X-ray, or weekend infection care without life danger -> Urgent Care. Step 3: Needs a doctor's plan, refill, or checkup that can wait a few days -> Primary-Care Clinic. Step 4: Minor cold or scrape -> Self-Care, calling the nurse line whenever symptoms escalate or feel unclear.",
    transfer: {
      setting: "First apartment evening decision",
      prompt:
        "In her first apartment, Priya notices her daily prescription allergy pills have eight doses left, and she also has a mild two-week dry patch on her elbow with zero fever or swelling. Where should she route this request?",
      choices: [
        "Take a rideshare to the hospital Emergency Room tonight so a doctor can refill the allergy pills",
        "Book a scheduled primary-care clinic visit or message her primary provider through the patient portal",
        "Dial 911 immediately so paramedics can check the dry patch on her elbow in the apartment hallway",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Marcus bumps his head slipping on ice outside his job. Ten minutes later his coworker notices Marcus keeps repeating the same question, looks dazed, and vomits once. Comparing Tier 1 (ER/911) and Tier 2 (Urgent Care), which action matches the verified guide?",
      choices: [
        "Send Marcus home alone on the bus to sleep off the headache and call his clinic next Monday",
        "Wait two hours in the break room to see if a glass of water makes the confusion disappear",
        "Treat head injury with confusion and vomiting as a Tier 1 emergency and call or text 911 immediately",
      ],
      correct: 2,
      rubric: {
        what: "matching everyday health events to 911/ER, urgent care, primary-care clinic, or self-care using a verified guide",
        notYet:
          "Routes stroke, breathing, allergic-swelling, or confused head-injury signs to routine care, or uses 911 for routine prescription refills.",
        partly:
          "Identifies clear 911 emergencies and mild colds accurately, needing support to separate same-day Urgent Care from Primary Care.",
        yes: "Screens for life-threatening red flags first and accurately matches every health event to 911/ER, Urgent Care, Primary Clinic, or Self-Care.",
      },
    },
  },

  "aivo.life.11.mock-interview-unfamiliar": {
    materials:
      "STAR example note card, interviewer question prompts, AAC/typed response template, and mock-interview reflection sheet",
    stimulus:
      "Unfamiliar-Interviewer Prep Card (Speech, AAC, Typed Notes, or Interpreter Equally Valid)\n• Opening Greeting: State name clearly, confirm access tools if helpful ('I use brief note cards / my AAC device to keep my examples organized'), and settle in.\n• Prepared STAR Example (Situation -> Task -> Action -> Result): Keep 3 concrete examples ready (teamwork, handling a mistake, staying reliable) tied to school, volunteering, or work-based learning.\n• Asking One Role-Focused Question at the End: Show real curiosity about the job itself—e.g., 'What does a typical first-week training shift look like?' or 'How do team members track daily tasks here?' (Avoid opening with 'How soon can I leave early?').\n• Handling an Unexpected Question: Pause calmly ('Let me take a moment to check my notes') rather than rushing or saying 'I don't know.'",
    teach:
      "Interviewing with an unfamiliar adult feels very different from chatting with a teacher who already knows your strengths: a hiring manager only learns what you can do from the concrete examples you bring into the room. Preparing three short STAR stories ahead of time—Situation, Task, Action, and Result—lets you back up claims like 'I am dependable' with real proof, whether you share them aloud, via an AAC device, or by glancing at a neat bullet card. Equally important is preparing one thoughtful question for the end of the interview about training, daily routines, or team expectations, which signals genuine readiness for the role. If an interviewer asks a curveball question, pausing briefly to gather your thoughts shows poise and adult professionalism.",
    guided: {
      prompt:
        "An unfamiliar bookstore manager asks Devon, 'Tell me about a time you caught and fixed a mistake.' Using the Unfamiliar-Interviewer Prep Card, which prepared response shows strong STAR evidence?",
      choices: [
        "Explain how he noticed misfiled returns during his school library shift, re-sorted the cart by call number, and helped visitors find books on time",
        "Answer simply, 'I almost never make mistakes because I am really careful at everything I do'",
        "Change the subject immediately to ask what snacks are stocked in the bookstore break room",
      ],
      correct: 0,
      hint: "Look for a concrete Situation, Task, Action, and Result drawn from real experience.",
    },
    practice: {
      prompt:
        "Near the end of a mock interview with a community-center supervisor, the interviewer asks, 'What questions do you have for me?' Which question fits the prep card best?",
      choices: [
        "'No questions at all—can I skip orientation week if I already know how to use a register?'",
        "'Do you check whether employees stay on their phones when the front desk gets slow?'",
        "'What skills or routines help a new team member succeed during their first two weeks here?'",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each moment during an interview with an unfamiliar adult to the prepared strategy that handles it effectively.",
      pairs: [
        ["Interviewer asks for proof of reliability", "Share a brief STAR story from a shift or class project"],
        ["Need a moment to compose a reply on AAC or check notes", "Say or display 'Let me take a second to organize my answer'"],
        ["Interviewer invites your closing question", "Ask about first-week training or daily workflow expectations"],
        ["Want to ensure clear communication from the start", "State your preferred access tool calmly during the greeting"],
      ],
    },
    check: {
      prompt:
        "Why is bringing a neat one-page bullet card or pre-programmed AAC phrases acceptable and helpful when interviewing with an unfamiliar adult?",
      choices: [
        "Because employers legally forbid spoken answers during entry-level job interviews",
        "Because concise reference prompts keep concrete STAR examples organized without sounding like a memorized script",
        "Because reading a five-page essay word for word replaces having a conversation with the interviewer",
      ],
      correct: 1,
    },
    reteach:
      "Treat an interview with a stranger as a calm three-step exchange: Introduce, Prove, Inquire. Introduce yourself in the communication mode that works best for you; prove your abilities with one-minute STAR stories naming what happened, what you did, and how it turned out; and close by inquiring with one role-focused question about training or expectations. Practicing a calm pause phrase—'Let me take a brief moment to check my example'—keeps unexpected questions steady and manageable.",
    transfer: {
      setting: "Hospital volunteer intake panel",
      prompt:
        "At a volunteer interview with two hospital coordinators she has never met, Sofia uses typed speech-to-text prompts on her tablet. One coordinator asks an unexpected question about working with people from different backgrounds. What should Sofia do?",
      choices: [
        "Take a calm pause, type a brief STAR example from her multilingual student-council food drive, and play or read it clearly",
        "Freeze silently for three minutes and close her tablet because she did not memorize that exact question",
        "Say 'I have no answer for that' and ask whether volunteers receive free parking passes instead",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "During a mock interview for a cafe utility role, Marcus shares a specific STAR example about restocking the school kitchen accurately on busy mornings. When invited to ask one question, he pauses to pick between three notes. Which closing question completes the interview professionally?",
      choices: [
        "'How many unexcused absences are allowed before someone gets written up here?'",
        "'Will my coworkers do my closing checklist for me on days when I feel tired?'",
        "'How are shift checklists shared with new hires, and who should I check in with if a supply runs low?'",
      ],
      correct: 2,
      rubric: {
        what: "using prepared STAR examples, calm pacing, and a role-focused question with an unfamiliar interviewer",
        notYet:
          "Gives vague claims without concrete examples, skips asking a closing question, or asks an off-putting perk-focused question.",
        partly:
          "Shares a brief example accurately, needing a prompt to include the specific action/result or prepare a role-relevant question.",
        yes: "Delivers concrete STAR examples using a preferred communication mode, handles pauses calmly, and asks a thoughtful role-focused question.",
      },
    },
  },

  "aivo.life.11.month-budget-paycheck": {
    materials:
      "practice biweekly paystub, monthly take-home budget worksheet, fixed-vs-flexible category cards, and calculator",
    stimulus:
      "Practice Biweekly Paystub & Monthly Budget (2 Paychecks/Month Baseline)\n• Gross Biweekly Pay (50 hrs × $16.00/hr): $800.00\n• Deductions per Paycheck: Federal Tax $56.00 | State Tax $24.00 | Social Security $49.60 | Medicare $11.60 | Pre-Tax Transit $8.80 -> Total Deductions: $150.00\n• Net Take-Home Pay per Paycheck: $800.00 − $150.00 = $650.00 -> Monthly Take-Home Income (2 paychecks): $1,300.00\n• Zero-Based Monthly Allocation ($1,300.00 total):\n  – Fixed Essentials: Rent & Utilities Share $540 | Transit Pass & Backup $85 | Phone & Internet Share $65\n  – Variable Essentials: Groceries & Household Supplies $260 | Medical & Personal Care Buffer $70\n  – Goals & Choices: Emergency Savings Transfer $150 | Fun / Social / Discretionary $130\n  – Check Sum: $540 + $85 + $65 + $260 + $70 + $150 + $130 = $1,300.00",
    teach:
      "The single most common mistake in a first adult budget is building monthly spending around gross pay instead of net take-home pay. On the practice paystub, earning $16 an hour for 25 hours a week generates $1,600 in gross monthly pay—yet taxes and FICA deductions trim $300 before the money ever reaches your checking account, leaving $1,300 in actual take-home income. A reliable monthly budget starts from that $1,300 net figure, funds fixed obligations (rent share, utilities, phone, transit) and variable essentials (groceries, medical buffer) first, sets aside emergency savings, and assigns the remaining balance to fun and social spending so every dollar has a clear job without running into debt.",
    guided: {
      prompt:
        "Using the Practice Biweekly Paystub, why must the monthly budget equal $1,300.00 rather than $1,600.00?",
      choices: [
        "Because employers hold back $300 every month until workers request a paper refund check in December",
        "Because $150 in payroll taxes and deductions per paycheck reduces $800 gross down to $650 net ($1,300 across two paychecks)",
        "Because federal law prohibits young adults from spending more than 80% of their checking balance",
      ],
      correct: 1,
      hint: "Subtract total biweekly deductions ($150) from gross pay ($800) and multiply by two monthly paychecks.",
    },
    practice: {
      prompt:
        "Next month the landlord raises the rent and utilities share by $50 (from $540 to $590) while monthly take-home pay stays at $1,300. Which budget adjustment keeps the plan balanced without sacrificing essential bills or emergency savings?",
      choices: [
        "Trim $50 from the $130 fun/discretionary line (bringing it to $80) so all categories still total $1,300",
        "Keep every other line unchanged and let the monthly budget run $50 over income at $1,350",
        "Cancel the $85 transit pass completely even though commuting to work requires the bus every week",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each line from the monthly paycheck budget to its budget category type.",
      pairs: [
        ["Rent & utilities share ($540) and phone share ($65)", "Fixed essential obligation"],
        ["Groceries & household supplies ($260)", "Variable essential living cost"],
        ["Emergency savings transfer ($150)", "Financial stability goal"],
        ["Concert ticket, streaming add-on, and coffee outings ($130)", "Discretionary / fun money"],
      ],
    },
    check: {
      prompt:
        "Why does budgeting around two biweekly paychecks per month (24 paychecks/year) create a healthier cushion than dividing 26 annual paychecks evenly across 12 months?",
      choices: [
        "Because banks charge penalties whenever a worker receives more than two direct deposits in one calendar month",
        "Because hourly employees only receive paychecks during ten months of the calendar year",
        "Because living within two paychecks covers all regular months reliably, turning the two extra 'three-paycheck' months into pure savings boosts",
      ],
      correct: 2,
    },
    reteach:
      "Build every monthly budget in four simple steps: (1) Find NET take-home pay on your paystub—never gross pay; (2) Subtract fixed bills first (rent, utilities, transit, phone); (3) Assign variable essentials (groceries, medical/personal care) plus savings; (4) What remains is your true discretionary fun-money limit. Whenever one bill rises, adjust another flexible line by the exact same dollar amount so total spending never crosses net income.",
    transfer: {
      setting: "First part-time job offer",
      prompt:
        "Camila starts an evening clinic-reception job earning $700 gross every two weeks, with $125 deducted per paycheck for taxes and FICA. What exact monthly take-home income (based on two paychecks) should anchor her budget?",
      choices: [
        "$1,400 per month because payroll deductions are reimbursed automatically on the last day of every month",
        "$1,150 per month ($575 net per paycheck × 2 paychecks) after subtracting $125 in deductions each pay period",
        "$1,275 per month by subtracting the $125 deduction only once across both paychecks",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Jordan's monthly take-home pay is $1,400. His planned essentials and savings are Rent Share $600, Groceries $250, Transit $75, Phone $55, and Emergency Savings $150 (subtotal $1,130). Jordan writes $350 for Fun & Dining Out. What does checking the sum reveal, and how should he fix it?",
      choices: [
        "The total hits $1,480 ($80 over net pay), so he must lower Fun & Dining Out to at most $270 to match $1,400",
        "The plan leaves a $270 surplus even after spending $350 on Fun & Dining Out",
        "The total equals $1,400 exactly as long as he pays the $55 phone bill on a credit card instead",
      ],
      correct: 0,
      rubric: {
        what: "building and balancing a monthly budget around net take-home pay across essentials, savings, and discretionary choices",
        notYet:
          "Budgets from gross pay instead of net pay, or allows category totals to exceed available take-home income.",
        partly:
          "Identifies net pay and major budget categories accurately, needing support to rebalance flexible spending when a bill rises.",
        yes: "Anchors monthly spending to verified net take-home pay, funds fixed and variable essentials plus savings first, and balances every category to zero deficit.",
      },
    },
  },

  "aivo.life.11.monthly-deep-clean": {
    materials:
      "monthly deep-clean checklist (fridge, floors, bathroom), cleaning-product safety label card, ventilation reminder, and task timer/tracker",
    stimulus:
      "Monthly Deep-Clean Checklist vs. Weekly Upkeep — Living Space Guide\n• Weekly Upkeep (Routine): Wipe kitchen counters, wash dishes, sweep high-traffic paths, take out trash, quick toilet/sink wipe.\n• Monthly Deep Clean (Beyond Routine):\n  1. Refrigerator: Check dates & discard expired food, remove spills from shelves/crisper drawers with warm soapy water, wipe door gasket seals.\n  2. Floors & Baseboards: Move lightweight obstacles safely, vacuum corners/under furniture edges, mop hard floors with floor-appropriate cleaner.\n  3. Bathroom: Scrub shower tile/tub soap scum, clean grout/drain hair trap, sanitize toilet base & faucet handles, wash bathmat & shower liner.\n• Chemical Safety Rule: Open a window or turn on the exhaust fan, wear gloves as labeled, and NEVER mix bleach with ammonia or vinegar (creates toxic chlorine/chloramine gas).",
    teach:
      "Weekly quick pickups keep a room looking tidy on the surface, yet hidden buildup—sticky fridge crisper drawers, soap scum around tub drains, dust behind furniture, and grime along baseboards—quietly triggers odors, mold, pests, and landlord security-deposit deductions unless tackled on a monthly schedule. Breaking a monthly deep clean into three focused zones (refrigerator, floors, bathroom) lets you schedule them across a weekend or three short weekday blocks rather than facing one exhausting marathon. Just as important as checking every zone off your list is reading product labels carefully: always ventilate the bathroom or kitchen and never mix bleach with ammonia or vinegar, which releases dangerous toxic fumes.",
    guided: {
      prompt:
        "Using the Monthly Deep-Clean Checklist, which set of tasks represents genuine monthly deep cleaning rather than everyday weekly upkeep?",
      choices: [
        "Emptying expired fridge items to wash crisper drawers, clearing the tub drain trap, and mopping under furniture edges",
        "Loading dinner plates into the sink, tossing the trash bag, and making the bed before leaving for school",
        "Spraying air freshener in the hallway and folding a clean blanket onto the living-room sofa",
      ],
      correct: 0,
      hint: "Compare the Monthly Deep Clean list against the Weekly Upkeep list in the guide.",
    },
    practice: {
      prompt:
        "While scrubbing stubborn soap scum in a small apartment bathroom, Maya considers pouring vinegar over a bleach-based tub spray to make it stronger. According to the Chemical Safety Rule, what must she do instead?",
      choices: [
        "Close the bathroom door tightly while mixing both sprays so the scent stays out of the hallway",
        "Never mix bleach with vinegar or ammonia—use one labeled cleaner at a time with the exhaust fan on and rinse thoroughly",
        "Add ammonia to the bleach spray instead of vinegar because ammonia neutralizes bleach odors safely",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each monthly deep-cleaning task to the living-space zone it maintains.",
      pairs: [
        ["Discard expired jars and wash crisper drawers and door seals", "Refrigerator deep clean"],
        ["Vacuum along baseboards and mop beneath movable chairs", "Floors and edges deep clean"],
        ["Clear shower drain hair trap and wash the bathmat and liner", "Bathroom deep clean"],
        ["Run exhaust fan and keep bleach strictly separate from acids/ammonia", "Chemical ventilation and safety"],
      ],
    },
    check: {
      prompt:
        "Why does splitting a monthly deep-clean checklist into three planned 30-minute zone sessions often work better than waiting until an entire apartment feels overwhelming?",
      choices: [
        "Because apartment leases legally prohibit tenants from cleaning more than one room on Saturdays",
        "Because cleaning sprays lose chemical effectiveness after sitting open for thirty minutes",
        "Because pacing by zone prevents fatigue, honors mobility or energy limits, and verifies each area finishes thoroughly",
      ],
      correct: 2,
    },
    reteach:
      "Think of monthly deep cleaning as a three-zone inspection: Fridge, Floors, Bathroom—plus Chemical Safety. Schedule one zone per block so your energy stays steady, pull out what routine weekly wipes miss (expired back-shelf items, corners/baseboards, drain traps and tub tile), verify each zone with a quick checklist look-over, and always ventilate while using only one cleaning chemical at a time.",
    transfer: {
      setting: "Pre-inspection dorm & apartment prep",
      prompt:
        "Two days before a quarterly roommate-housing cleanliness inspection, Eli checks his monthly tracker: weekly dishes and trash are done, yet the fridge crisper has spilled produce juice, hair is slowing the shower drain, and dust bunnies sit behind the desk. How should Eli sequence his prep?",
      choices: [
        "Tackle the three missed deep-clean zones—empty/wash fridge drawers, clear the drain and scrub the tub with fan on, then vacuum/mop corners",
        "Skip the bathroom and fridge completely and spend two hours organizing books on his nightstand instead",
        "Mix bleach and glass cleaner containing ammonia in one bucket to scrub every surface faster",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Hannah completes her monthly deep clean using a printed checklist and seated reach tools for lower baseboards. Before marking the list finished, she checks the bathroom: mirror is shiny, toilet seat is wiped, yet mildew remains along the shower liner and the exhaust fan is still off while bleach spray lingers. What completes the check safely?",
      choices: [
        "Check off Bathroom as complete because shining the mirror satisfies every monthly sanitation task",
        "Turn on the exhaust fan immediately, rinse the bleach surface, and wash or replace the mildewed shower liner",
        "Pour vinegar directly onto the bleach residue on the tub tile to clear the remaining mildew spots",
      ],
      correct: 1,
      rubric: {
        what: "planning, safely executing, and verifying a monthly deep-cleaning routine across fridge, floors, and bathroom",
        notYet:
          "Limits effort to surface weekly tidy-ups, overlooks safe chemical separation and ventilation, or leaves key zones unchecked.",
        partly:
          "Identifies deep-clean tasks beyond weekly chores accurately, needing a reminder on chemical safety rules or final zone verification.",
        yes: "Distinguishes monthly deep cleaning from weekly upkeep, paces fridge/floor/bathroom tasks realistically, follows chemical safety rules, and checks completion.",
      },
    },
  },

  "aivo.life.11.outing-safety-plan": {
    materials:
      "social-outing safety checklist, trusted-contact check-in template, phone location-sharing guide, and backup-exit code card",
    stimulus:
      "Social Outing Safety & Check-In Plan — Before Leaving Home\n• Share the 4 Essentials with ONE Trusted Person: (1) Exact venue name & address, (2) Who you are meeting, (3) Planned return time & ride home, (4) Temporary live location-sharing duration (e.g., 4 hours, NOT permanent public broadcasting).\n• Agreed Check-In Schedule: Brief text/emoji/AAC check-in at arrival (e.g., 7:15 PM) and again if venue, companions, or return time changes.\n• Discreet Exit Signal & Backup Plan: Pre-agreed code phrase (e.g., 'Did you remember to feed Max?') that tells your trusted contact to call with an excuse or arrange your backup ride—plus a charged phone, backup transit fare, and agreed action if a check-in goes missed by 20 minutes.\n• Privacy Rule: Share live location ONLY with your chosen trusted contact—never post real-time venue check-ins publicly on social feeds.",
    teach:
      "Going out to concerts, evening hangouts, or new neighborhoods with friends is a healthy part of young-adult independence, and a lightweight safety plan lets you enjoy yourself without giving up privacy or autonomy. Before walking out the door, share four basics with one trusted person—where you are going, who you are meeting, how you are getting home, and temporary live location sharing set only for the outing window. Agree upfront on one quick arrival check-in, an update rule if the group changes locations, and a discreet exit code phrase in case a situation starts feeling uncomfortable. Notice the privacy boundary too: sharing temporary location with one chosen contact keeps you backed up, whereas broadcasting your real-time location publicly on social media advertises where you are—and that your home is empty.",
    guided: {
      prompt:
        "Before heading to an evening open-mic cafe across town with two coworkers, Sofia wants to stay safe while keeping her personal privacy respected. Using the Social Outing Safety & Check-In Plan, what should Sofia set up before leaving?",
      choices: [
        "Post her live cafe address and 'home alone later' story publicly so all 900 followers can watch over her",
        "Share the cafe address, coworker names, return ride plan, and 4-hour live location privately with one trusted contact plus a check-in time",
        "Leave her phone at home on silent so nobody interrupts her night and figure out a ride after midnight",
      ],
      correct: 1,
      hint: "Look at the 4 Essentials and the Privacy Rule in the outing safety plan.",
    },
    practice: {
      prompt:
        "At 8:45 PM, Sofia's group unexpectedly decides to leave the cafe and ride to a different bowling alley three miles away. What does her agreed check-in plan call for?",
      choices: [
        "Wait until she arrives back home at 11:30 PM to mention that the group moved venues earlier",
        "Turn off temporary location sharing immediately because the original cafe visit ended",
        "Send her trusted contact a quick update with the bowling alley's address and revised return time before leaving",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each part of an outing safety plan to the exact protection it provides.",
      pairs: [
        ["Temporary 4-hour location share to one trusted person", "Gives backup visibility without permanent tracking or public broadcast"],
        ["Pre-agreed code text like 'Did you feed Max?'", "Triggers a discreet exit call or backup ride without social awkwardness"],
        ["20-minute missed check-in backup protocol", "Clarifies exactly when your trusted contact should call or escalate"],
        ["Charged phone plus $15 backup transit/ride fare", "Guarantees an independent way home if a friend's ride falls through"],
      ],
    },
    check: {
      prompt:
        "Why is agreeing on a specific backup step ahead of time (for instance, 'Call me if I miss my 10:00 PM check-in by 20 minutes') better than leaving check-ins vague?",
      choices: [
        "Both people know when a brief delay is normal versus when to step in, avoiding both false panic and ignored silence",
        "Phone carriers block text messages after 10:00 PM unless users pre-register an outing timetable",
        "Setting a backup rule means you can never choose to extend a safe outing by texting an update",
      ],
      correct: 0,
    },
    reteach:
      "Lock in four calm habits before any evening or unfamiliar social outing: Tell One Trusted Person (venue, companions, return ride), Set Temporary Location Sharing (private, time-limited, never public), Agree on Check-Ins & Change Updates (arrival plus any venue/time switch), and Carry an Independent Exit (discreet code phrase, charged phone, and backup fare home). Good planning supports your freedom rather than limiting it.",
    transfer: {
      setting: "Weekend city music festival",
      prompt:
        "At a crowded outdoor music festival, Mateo's friend offers to drive him home later, yet by 9:00 PM his friend decides to stay with new acquaintances Mateo feels uneasy around. Mateo had set up a code phrase and backup fare with his older cousin. What should Mateo do?",
      choices: [
        "Stay in an uncomfortable situation until 1:00 AM solely to avoid seeming impolite about turning down the ride",
        "Walk out of the venue into an unfamiliar dark side street with 3% phone battery and tell nobody",
        "Send his cousin the pre-agreed exit code text, move to the lit transit pickup zone, and use his backup ride plan home",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Brianna is meeting a new study-group acquaintance at a downtown coffee shop at 6:00 PM. Which plan covers every key safeguard—what to share, with whom, check-in timing, and backup trigger—without oversharing publicly?",
      choices: [
        "Tell her whole public group chat the exact table number and wait to contact anyone unless an emergency already happens",
        "Privately text her sister the shop address, the acquaintance's name, 4-hour location share, a 6:15 PM arrival check-in, and an 8:00 PM backup-call trigger",
        "Skip sharing any address so her outing stays completely secret, and rely on the new acquaintance for a ride home",
      ],
      correct: 1,
      rubric: {
        what: "building a practical social-outing safety plan covering private sharing, check-in times, location updates, and backup exits",
        notYet:
          "Broadcasts live location publicly, omits venue/companion/return details, or relies entirely on unfamiliar peers for rides home.",
        partly:
          "Shares initial venue and return time with a trusted contact, needing a prompt to update mid-outing changes or establish a backup exit signal.",
        yes: "Shares exact venue, companions, temporary private location, check-in schedule, change updates, and a clear exit/backup protocol with a trusted person.",
      },
    },
  },

  "aivo.life.11.push-back-provider": {
    materials:
      "respectful written pushback template, provider-response log, accommodation/alternative brainstorm card, and escalation directory",
    stimulus:
      "Written Pushback & Alternatives Request Framework (Clinic, Agency, Housing, or Campus Services)\n• Step 1 — Restate Neutrally & Stay Respectful: 'Thank you for meeting today. As I understood it, you declined [specific request] because of [reason stated].'\n• Step 2 — Request Written Clarification: 'Could you please send that decision and the specific policy or criteria in writing (email or portal message) for my records?'\n• Step 3 — Propose Concrete Alternatives: 'Since my access/service goal is [outcome needed], what alternative option can we put in place—such as [Option A] or [Option B]?'\n• Step 4 — Document & Confirm Timeline: Save dated emails/portal messages (or follow up a verbal call with a brief recap email) and ask who reviews appeals if no workable alternative is offered.",
    teach:
      "Hearing 'no' from a clinic coordinator, agency caseworker, landlord, or college office can feel frustrating—yet shutting down or getting into a heated verbal argument rarely changes the decision. Asking respectfully for the reason and possible alternatives IN WRITING shifts the conversation into clear, documented problem-solving. A concise email or portal message accomplishes three things at once: it verifies whether the 'no' came from an actual policy or a quick assumption, invites the provider to propose workable alternatives that meet your goal, and creates a dated paper trail you can share with a supervisor, ombuds office, or advocate if needed. Whether you compose the message directly, dictate it, or use AAC text export, staying calm and specific keeps the focus firmly on solutions.",
    guided: {
      prompt:
        "A vocational-rehabilitation counselor verbally tells Luis 'We don't pay for noise-canceling headphones' during a brief phone call without explaining why or suggesting anything else. Following the Written Pushback & Alternatives Request Framework, what should Luis send next?",
      choices: [
        "Send an angry all-caps message threatening to report the counselor immediately without stating his workplace barrier",
        "Accept the verbal 'no' silently and never bring up workplace noise barriers with the agency again",
        "Send a calm email recapping the call, asking for the policy reason in writing, and requesting written alternatives for workplace noise access",
      ],
      correct: 2,
      hint: "Look at Steps 1–3 of the framework: neutral recap, written clarification, and concrete alternatives.",
    },
    practice: {
      prompt:
        "Why does the framework advise following up a verbal denial with a brief dated email or portal message even when the staff member sounded polite on the phone?",
      choices: [
        "A written record confirms the exact policy cited, documents alternatives discussed, and gives clear evidence if you later appeal",
        "Service agencies automatically approve every single request as soon as a client uses email instead of phone",
        "Phone conversations are illegal at medical clinics and vocational agencies once a student turns seventeen",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each sentence in a respectful pushback email to its exact step in the four-step framework.",
      pairs: [
        ["'Thanks for speaking today; you noted evening intake slots are full.'", "Step 1 — Neutral recap of the response"],
        ["'Please confirm in writing which policy limits telehealth intake.'", "Step 2 — Request written clarification"],
        ["'Could we instead try a split morning visit or asynchronous intake form?'", "Step 3 — Propose workable alternatives"],
        ["'Could you share by Friday who handles review if these options do not fit?'", "Step 4 — Confirm timeline and review channel"],
      ],
    },
    check: {
      prompt:
        "When proposing an alternative after a provider says no, why is focusing on your functional goal ('I need a reliable way to read lab instructions without visual strain') stronger than arguing about one rejected brand?",
      choices: [
        "Because providers refuse to speak with young adults who mention any specific product name",
        "Because naming the functional need opens the door to effective equivalent options the provider CAN approve",
        "Because functional goals eliminate the need to keep written records of the agency's response",
      ],
      correct: 1,
    },
    reteach:
      "When a service provider says no, switch from verbal debate to a calm four-line written message: (1) Recap what was said neutrally, (2) Ask for the policy or reason in writing, (3) State the core need and propose one or two practical alternatives, and (4) Ask for a response date and next review contact. Keep every reply dated in one folder—respectful persistence in writing gets far better results than silence or anger.",
    transfer: {
      setting: "College disability-services portal",
      prompt:
        "A campus testing office emails Amara denying her request for a private testing room next week because rooms are booked, offering no backup plan. Amara needs low-distraction testing per her approved accommodation letter. What written reply fits best?",
      choices: [
        "Skip the exam altogether without emailing either the campus testing office or her course professor for guidance",
        "Reply angrily insulting the testing coordinators and refusing to discuss any alternative room or exam schedule",
        "Reply respectfully citing her approved accommodation and asking in writing for an alternate low-distraction room or slot",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "During a clinic visit, a billing clerk verbally refuses to set up a $40/month payment plan for a $240 lab bill, insisting 'You have to pay it all today.' Which written follow-up through the clinic portal applies the framework effectively?",
      choices: [
        "Message billing neutrally recapping the visit, requesting the written payment-plan policy, and asking for monthly options",
        "Close the patient portal and ignore the $240 lab bill until the clinic sends the account to collections six months later",
        "Post the clerk's full name and photo on social media urging strangers to flood the clinic's front-desk phone line",
      ],
      correct: 0,
      rubric: {
        what: "disagreeing respectfully with a service provider and requesting policy reasons and alternatives in writing",
        notYet:
          "Accepts an unexplained denial silently or responds with hostility without requesting written policy clarification or alternatives.",
        partly:
          "Expresses disagreement politely, needing a prompt to request written documentation or propose functional alternatives.",
        yes: "Maintains a calm, respectful tone, documents the interaction in writing, requests policy rationale, and proposes concrete goal-focused alternatives.",
      },
    },
  },

  "aivo.life.11.use-job-accommodations": {
    materials:
      "ADA workplace-accommodation request script, two-week trial log, barrier-vs-outcome tracker, and supervisor follow-up template",
    stimulus:
      "Workplace Accommodation Trial Log — Grocery Bakery & Prep Shift (ADA Reasonable Accommodations)\n• Trial 1 — Barrier: Multi-step verbal baking orders forgotten during busy mornings. | Accommodation Tested: Laminated visual order board + dry-erase checklist. | 2-Week Result: Order errors dropped from 4/shift to 0/shift -> KEEP.\n• Trial 2 — Barrier: Fluorescent hum + oven buzzer causing sensory overload by hour 3. | Accommodation Tested: High-fidelity noise-filtering earplugs (speech still audible). | 2-Week Result: Stayed calm full shift AND heard safety calls clearly -> KEEP.\n• Trial 3 — Barrier: Standing 4 hours straight at packaging table caused severe knee pain. | Accommodation Tested: Anti-fatigue floor mat only. | 2-Week Result: Pain still spiked after 90 min -> MODIFY (request ergonomic sit-stand stool next).\n• Rule: Accommodations are iterative—test each support against real shift evidence, keep what removes the barrier, and adjust what falls short.",
    teach:
      "Under the Americans with Disabilities Act (ADA), requesting a reasonable workplace accommodation is a normal, collaborative process between you and your employer—not a one-time guess set in stone. The clearest requests connect a specific job barrier directly to a practical adjustment that helps you perform the essential duties accurately and safely. Once an accommodation is in place, track simple evidence across one to two weeks of real shifts: did the barrier actually shrink, did accuracy or stamina improve, and did any unexpected snag pop up? As the Bakery Trial Log shows, some supports work immediately (keep them), while others only solve part of the barrier (like a floor mat that still leaves knee pain after 90 minutes)—giving you solid shift data to suggest a better fit, such as a sit-stand stool.",
    guided: {
      prompt:
        "Reviewing all three trials on the Workplace Accommodation Trial Log, why should the employee request a change for Trial 3 while keeping Trials 1 and 2?",
      choices: [
        "Because employers only permit each worker to keep a maximum of two accommodations at any job site",
        "Because anti-fatigue floor mats are unsafe around bakery tables and must always be removed after one shift",
        "Because shift evidence shows the board and earplugs removed their barriers, whereas the floor mat still left knee pain after 90 minutes",
      ],
      correct: 2,
      hint: "Compare the 2-Week Result column across Trials 1, 2, and 3.",
    },
    practice: {
      prompt:
        "When meeting with the bakery supervisor to revise Trial 3 after two weeks, which framing is clearest and most collaborative?",
      choices: [
        "'This job is impossible for my knees—just take me off the packaging shift permanently'",
        "'Thanks for trying the floor mat; my knee still aches after 90 minutes, so could we test a sit-stand stool so I can finish packaging shifts steadily?'",
        "'Never mind about my knee—I will stop using the mat and try not to mention pain during work hours'",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each workplace barrier and two-week trial outcome to the next evidence-based accommodation decision.",
      pairs: [
        ["Visual checklist cut packing mistakes from 4/shift to 0/shift", "Keep accommodation as permanent shift routine"],
        ["Noise-filtering earplugs lowered stress while keeping safety alerts audible", "Keep accommodation and note positive safety check"],
        ["Anti-fatigue mat left knee pain high after 90 minutes of packaging", "Modify support—propose testing a sit-stand stool"],
        ["Foam earplugs blocked customer voices at the front counter", "Replace with transparent speech-filtering earplugs or written signage"],
      ],
    },
    check: {
      prompt:
        "Why does linking an accommodation request to an essential job task ('so I can pack all orders accurately through the full shift') help supervisors respond constructively?",
      choices: [
        "It shows how removing the barrier supports reliable job performance rather than lowering workplace standards",
        "It proves the employee should receive extra paid vacation days in place of standard work tasks",
        "It prevents the employer from ever checking whether the accommodation is helping on the floor",
      ],
      correct: 0,
    },
    reteach:
      "Treat workplace accommodations like testing tools in a workshop: Request, Test, Track, Refine. Name the concrete barrier and the practical adjustment clearly (in speech, email, or AAC), test it across several shifts, log real results (errors, comfort, communication clarity), and check back in with your supervisor—keeping what truly removes the barrier and swapping out anything that only helps halfway.",
    transfer: {
      setting: "Warehouse fulfillment center",
      prompt:
        "During his first month scanning inventory, Owen requested larger font labels on his handheld scanner. His two-week log shows scanning speed and accuracy hit 99%, yet the bright overhead glare still makes the glossy screen hard to read in Aisle 4. What should Owen do?",
      choices: [
        "Turn off the large-font setting completely since screen glare still happens in Aisle 4",
        "Keep the large-font setting that boosted accuracy and ask to add a matte anti-glare screen filter for Aisle 4",
        "Avoid Aisle 4 entirely without telling his shift lead why those shelves stay uncounted",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Tessa uses a dictation app to draft shift-handoff notes at a youth recreation desk, yet her two-week tracker shows background gym echoes scramble dictation half the time, forcing slow rewrites. Comparing her trial options, which adjustment removes the barrier directly?",
      choices: [
        "Keep struggling with the same echoing microphone forever because she already asked for one accommodation",
        "Stop writing shift-handoff notes altogether and tell the evening staff to guess what happened earlier",
        "Share her two-week accuracy note with her supervisor and request a directional headset mic or a 5-minute quiet office handoff block",
      ],
      correct: 2,
      rubric: {
        what: "requesting workplace accommodations, tracking shift effectiveness, and refining supports when a barrier remains",
        notYet:
          "Abandons needed supports silently, avoids telling a supervisor when a support falls short, or disconnects requests from job tasks.",
        partly:
          "Requests an initial workplace support clearly, needing a prompt to gather shift data and refine an accommodation that only partly helps.",
        yes: "Connects workplace barriers to practical accommodations, evaluates effectiveness with concrete shift results, and collaborates to keep or modify supports.",
      },
    },
  },

  "aivo.life.11.video-call-etiquette": {
    materials:
      "pre-call tech-and-access checklist, video-platform settings guide (captions, blur, mic/mute, chat), and call-purpose comparison card",
    stimulus:
      "Purpose-Matched Video-Call Setup Card — Job Interview vs. Telehealth Visit\n• 10-Minute Pre-Call Tech Check: Verify battery/charger, stable Wi-Fi, camera framing (eye level, light in front—not bright window behind you), microphone & speaker test.\n• Job / Program Interview Setup: Clean or softly blurred background, neutral lighting, notifications silenced (Do Not Disturb), microphone muted only if listening in a group panel, live captions + chat enabled if helpful.\n• Telehealth Medical Visit Setup: Private closed-door room (or headphones if others are home) for health privacy, medication bottles/symptom list nearby, camera angled clearly if clinician needs to inspect a rash/swelling.\n• Multimodal Access Controls: Turn on automated captions, pin sign-language interpreter if used, test AAC audio routing (speaker close to mic or direct audio/chat paste), and keep a phone backup number in case video freezes.",
    teach:
      "Joining an adult video call for a job interview or a telehealth clinic visit takes more than tapping the link thirty seconds before it starts. Matching your camera, microphone, background, and access settings to the purpose of the call keeps the focus on your message rather than technical glitches. For an interview, eye-level framing with light facing you, a clean or blurred background, silenced pop-up notifications, and pre-tested captions or AAC audio make you look prepared and confident. For a telehealth appointment, privacy comes first—choosing a closed room or headphones so housemates do not overhear medical questions, and keeping your medication list and a backup phone number within reach in case Wi-Fi drops.",
    guided: {
      prompt:
        "Ten minutes before a remote internship interview, Leo sits with a bright sunlit window directly behind his chair, turning his face into a dark shadow, while text-message banners keep pinging across his screen. Using the Purpose-Matched Video-Call Setup Card, what fixes both issues?",
      choices: [
        "Turn his seat so light faces him instead of behind him, apply a clean/blurred background, and switch on Do Not Disturb",
        "Turn off his camera completely for the whole interview without telling the hiring manager why",
        "Leave the bright backlight alone and turn his speaker volume down to zero so pings stay quiet",
      ],
      correct: 0,
      hint: "Check the Pre-Call Tech Check and Job Interview Setup bullets for lighting and notifications.",
    },
    practice: {
      prompt:
        "Priya has a telehealth follow-up with her doctor to review prescription side effects while two roommates are studying in the shared living room. Which setup protects her privacy and supports a smooth medical visit?",
      choices: [
        "Take the telehealth visit on speakerphone at the shared kitchen table so she does not have to move her laptop",
        "Cancel every telehealth visit permanently because shared apartments make private video calls impossible",
        "Move to her bedroom with the door closed, wear headphones, keep her medication list nearby, and enable live captions",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each video-call access or etiquette control to the exact situation where it helps.",
      pairs: [
        ["Enable live automated captions and pin interpreter tile", "Following spoken dialogue clearly without missing details"],
        ["Route AAC audio cleanly or verify chat-box access beforehand", "Ensuring non-speaking responses come through clearly on call"],
        ["Closed door plus headphones during a telehealth check-in", "Keeping personal medical details private from housemates"],
        ["Save host's backup phone number before joining", "Reconnecting calmly if home Wi-Fi freezes mid-call"],
      ],
    },
    check: {
      prompt:
        "Why is running a five-minute audio, camera, and caption check BEFORE joining an interview or telehealth link better than testing settings once the host enters the room?",
      choices: [
        "Because video apps charge extra fees whenever a participant clicks Settings after a host connects",
        "Because catching a muted mic, backlit screen, or missing caption toggle early prevents stressful delays during the live meeting",
        "Because hosts automatically reject any candidate who uses headphones or live captions on video calls",
      ],
      correct: 1,
    },
    reteach:
      "Run a quick four-letter check ten minutes before any important video call—L.A.P.B.: Light & framing (light in front, eye-level lens, clean or blurred background), Audio & access (test mic, headphones, captions, or AAC routing, silence notifications), Privacy (closed room for telehealth or sensitive calls), and Backup (charger plugged in plus a phone number in case video drops).",
    transfer: {
      setting: "Remote college advising check-in",
      prompt:
        "Sam uses a speech-generating AAC tablet and is joining a Zoom intake with a college financial-aid advisor. During his pre-call test, Sam notices the laptop's noise-suppression filter cuts out his AAC tablet's synthesized voice. What smart adjustment fixes this before the meeting starts?",
      choices: [
        "Adjust audio suppression or test direct chat/audio-cable routing before joining, and email a quick note confirming he uses AAC + chat",
        "Skip the pre-call test and hope the laptop's noise filter turns itself off during the advising call",
        "Cancel the financial-aid meeting indefinitely because video platforms cannot accommodate AAC users",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Midway through an online job interview, Nadia's video freezes and the interviewer's voice breaks up, though she saved the coordinator's email and phone number on her prep card. Which move handles the glitch smoothly?",
      choices: [
        "Close the laptop lid permanently and assume the interview is over without messaging the interviewer",
        "Keep waving at the frozen camera silently for twenty minutes without using chat or phone backup",
        "Type a quick chat message noting the freeze, briefly turn off HD video to stabilize audio, or call the saved backup number",
      ],
      correct: 2,
      rubric: {
        what: "configuring camera, audio, lighting, privacy, and accessibility controls to match interview or telehealth video calls",
        notYet:
          "Joins calls untested with heavy backlighting, loud distractions, exposed telehealth privacy, or no backup plan for freezes.",
        partly:
          "Handles basic camera framing and muting accurately, needing a cue to set telehealth privacy, silence alerts, or pre-test AAC/caption tools.",
        yes: "Prepares lighting, framing, audio, privacy, captions/AAC settings, and a reconnect backup purposefully for the exact call type.",
      },
    },
  },

  "aivo.life.11.weekly-med-organizer": {
    materials:
      "7-day AM/PM practice pill organizer, mock prescription bottle labels, medication verification checklist, and trusted-adult double-check log",
    stimulus:
      "Weekly Medication Organizer Verification Protocol (Practice Bottles Only — Adult Double-Check Required)\n• Practice Bottle A — Morning Allergy Tablet (10 mg): 'Take ONE tablet by mouth EVERY MORNING (AM) with water.' -> 7 tablets total (Sun–Sat AM slots).\n• Practice Bottle B — Twice-Daily Vitamin/Supplement (250 mg): 'Take ONE tablet by mouth TWICE DAILY (1 AM + 1 PM) with food.' -> 14 tablets total (7 AM + 7 PM).\n• Practice Bottle C — Evening Prescription (25 mg): 'Take ONE capsule by mouth AT BEDTIME (PM); may cause drowsiness.' -> 7 capsules total (Sun–Sat PM slots).\n• Five-Point Cross-Check Rule (Before Closing Lids): (1) Match patient name & drug name on label, (2) Verify exact strength/dose per slot, (3) Verify AM vs. PM timing, (4) Confirm total count (2 AM + 2 PM per day here = 28 pieces total), (5) Complete a second check with a trusted adult, nurse, or pharmacist—and NEVER guess if a tablet looks unfamiliar or extra.",
    teach:
      "Using a weekly AM/PM pill organizer makes it easy to see at a glance whether you already took your morning or evening dose—yet accuracy depends completely on cross-checking every single slot against the original prescription bottle labels before closing the lids. Fill one bottle at a time on a clean, well-lit surface rather than pouring multiple bottles out together, checking exact medication name, dose strength, and AM versus PM timing. Once all seven days are loaded, count each day's compartments against the label totals and ask a trusted adult, parent, or pharmacist to perform an independent double-check. If you ever spot an extra tablet, a missing compartment, or a label mismatch—like a bedtime drowsiness capsule sitting in a morning slot—stop immediately and verify against the original bottle rather than guessing.",
    guided: {
      prompt:
        "During the second check of the practice organizer filled from Bottles A, B, and C, Jordan sees Wednesday AM holds 3 pieces (one Allergy tablet, one Vitamin, and one Evening drowsiness capsule) while Wednesday PM holds only 1 Vitamin. Using the Verification Protocol, what is the error and correct fix?",
      choices: [
        "Leave Wednesday as filled because both days still add up to four pieces total across AM and PM",
        "The bedtime capsule from Bottle C landed in Wednesday AM instead of Wednesday PM; move it back to Wednesday PM after verifying the bottle label",
        "Throw away Wednesday's morning allergy tablet so both AM and PM hold two pieces each",
      ],
      correct: 1,
      hint: "Compare Bottle C's label ('AT BEDTIME (PM)') against what is sitting inside Wednesday AM and PM.",
    },
    practice: {
      prompt:
        "Across all 7 days (Sunday through Saturday) using Practice Bottles A (1 AM), B (1 AM + 1 PM), and C (1 PM), what exact count should appear in EACH day's slots when cross-checked correctly?",
      choices: [
        "2 pieces in every AM slot and 2 pieces in every PM slot, totaling 28 pieces across the week",
        "3 pieces in every AM slot and 1 piece in every PM slot, totaling 28 pieces across the week",
        "1 piece in every AM slot and 1 piece in every PM slot, totaling 14 pieces across the week",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each medication-organizer habit to whether it prevents errors or creates a safety hazard.",
      pairs: [
        ["Fill one bottle at a time and keep original labeled bottles nearby", "Prevents mix-ups and preserves label instructions"],
        ["Ask a trusted adult or pharmacist to cross-check filled slots", "Catches wrong-slot or miscount errors before dosing"],
        ["Dump three bottles onto a plate together before sorting", "High risk of confusing look-alike tablets or strengths"],
        ["Take a loose unlabeled pill found on the counter", "Unsafe—never guess; verify with pharmacist or adult"],
      ],
    },
    check: {
      prompt:
        "Why should you keep the original labeled prescription bottles in a safe spot even after transferring a week's supply into a 7-day organizer?",
      choices: [
        "Because pharmacies refuse to refill any prescription unless every bottle stays completely full",
        "Because pill organizers expire after seven days and must be mailed back inside original bottles",
        "Because original bottles hold exact dosage strength, side-effect warnings, refill numbers, and pharmacist verification info",
      ],
      correct: 2,
    },
    reteach:
      "Follow the One-at-a-Time + Second-Eyes routine every week: work on a clear, bright counter with one original bottle open at a time; check Name, Dose, and AM/PM Time on the label; load Sunday through Saturday for that single bottle and close it before opening the next; count every compartment against your expected AM/PM totals; and have a trusted adult double-check the tray against the bottle labels before snapping the lids shut.",
    transfer: {
      setting: "Pharmacy refill label change",
      prompt:
        "After picking up a refill of Practice Bottle A (Morning Allergy), Maya notices the pharmacy switched generic makers—the tablet is now round and white instead of oval and blue, and the label says 'Take ONE tablet (10 mg) EVERY MORNING.' What should Maya do before loading her weekly organizer?",
      choices: [
        "Skip taking the allergy medicine all week without contacting the pharmacy or her doctor",
        "Check the bottle label's imprint description and verify with the pharmacist or trusted adult that the strength is still 10 mg before filling",
        "Load two white tablets per morning assuming smaller white tablets are only half as strong",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "On Sunday night, Owen fills his practice weekly organizer from Bottles A, B, and C, then asks his aunt to double-check. Together they spot that Friday PM is completely empty while Saturday PM has 4 pieces (2 Vitamins + 2 Bedtime capsules). Which response demonstrates safe cross-checking?",
      choices: [
        "Check Saturday PM against Bottles B and C labels, move 1 Vitamin and 1 Bedtime capsule to Friday PM, and recount all 14 slots",
        "Snap the organizer lids shut anyway and plan to remember on Friday evening to borrow two doses out of Saturday PM",
        "Empty the whole week's organizer into one unlabeled travel pouch to avoid spending time checking each daily compartment",
      ],
      correct: 0,
      rubric: {
        what: "filling a practice weekly medication organizer one bottle at a time and cross-checking every slot against labels with a second check",
        notYet:
          "Mixes multiple bottles simultaneously, overlooks AM/PM mismatches or miscounts, or guesses when tablets look unfamiliar.",
        partly:
          "Matches basic AM/PM schedules accurately, needing a prompt to verify total slot counts or complete an adult/pharmacist double-check.",
        yes: "Fills one labeled bottle at a time, verifies exact dose/timing/totals against original labels, resolves discrepancies safely, and uses a second check.",
      },
    },
  },

  // ===========================================================================
  // GRADE 12 LIFE SKILLS (24 skills)
  // ===========================================================================

  "aivo.life.12.apply-postsecondary": {
    materials:
      "post-secondary application requirement checklist, backward-deadline calendar, document-status tracker, and submission-confirmation folder",
    stimulus:
      "Post-School Application Tracker — Harbor Technical College (Medical Billing Certificate | Hard Deadline: March 15, 5:00 PM)\n• Req 1 — Online Application + Fee Waiver Code: Submit via admissions portal -> Status: Drafted (needs final review by March 8).\n• Req 2 — Official High-School Transcript: Must be sent directly from Registrar (takes 7–10 business days!) -> Request no later than February 25.\n• Req 3 — Financial Aid (FAFSA / State Grant or VR Sponsorship Letter): Requires FSA ID created 3+ days before filing -> Start by February 20.\n• Req 4 — One Workplace/Teacher Reference Email: Give recommender >=2 weeks' notice + copy of resume -> Request by February 24.\n• Verification Rule: An application is NOT complete until the portal checklist shows 'Received' for EVERY third-party item (transcript, reference, aid) and you save a dated submission receipt.",
    teach:
      "Submitting a college, trade-school, or apprenticeship application on time rarely fails on the online form itself—it trips on third-party pieces that take days or weeks for someone else to send. Turning a program's requirements into a backward-dated checklist protects you from last-minute surprises: official transcripts need 7 to 10 business days from the school registrar, recommenders need at least two weeks' notice, and financial-aid IDs take several days to verify before you can sign. Just as critical is the final verification step: hitting 'Submit' on your own form only finishes your portion—you must log back into the applicant portal a week later to verify every external document reads 'Received' and archive your confirmation receipt.",
    guided: {
      prompt:
        "Using the Harbor Technical College Application Tracker (March 15 hard deadline), why must the student request an official high-school transcript by February 25 instead of waiting until March 12?",
      choices: [
        "Because the registrar needs 7 to 10 business days to transmit official transcripts directly before March 15",
        "Because students are allowed to snap a phone photo of an unofficial report card on March 14 instead",
        "Because the online admissions portal automatically deletes every draft that sits open past February 28",
      ],
      correct: 0,
      hint: "Check Req 2's processing time on the tracker and count backward from March 15.",
    },
    practice: {
      prompt:
        "On March 9, Mateo submits his online application and receives an email confirmation, yet when he opens the applicant portal on March 11, his recommender's status still says 'Pending.' What should Mateo do?",
      choices: [
        "Ignore the pending line because submitting his own form automatically locks in his admissions spot",
        "Send a polite reminder email to his recommender right away confirming the March 15 deadline and upload link",
        "Submit a second duplicate application under a different email address to overwrite the pending item",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each post-school application component to the lead-time or verification habit that keeps it on schedule.",
      pairs: [
        ["Official high-school transcript (Req 2)", "Request from registrar at least 10 business days early"],
        ["Teacher or supervisor reference (Req 4)", "Ask 2+ weeks ahead and send resume plus due date"],
        ["FAFSA or VR funding authorization (Req 3)", "Create account IDs early and verify confirmation email"],
        ["Submitted portal application (Verification)", "Check portal until every document shows 'Received'"],
      ],
    },
    check: {
      prompt:
        "Why should you save screenshots or PDF copies of both your submitted application and the portal's 'All Documents Received' confirmation screen?",
      choices: [
        "Because schools require printed screenshots taped to your backpack on the first day of classes",
        "Because saving a screenshot lets you edit your high-school grades after the admissions office receives them",
        "Because dated confirmation proof resolves portal glitches quickly if an office later claims a form arrived late",
      ],
      correct: 2,
    },
    reteach:
      "Run every post-school application using three backward milestones: (1) Three weeks early—ask for everything controlled by OTHER people (transcripts, references, VR/FAFSA IDs); (2) One week early—review and submit your own form so tech glitches never collide with a 5:00 PM cutoff; and (3) Three days before deadline—verify every single item reads 'Received' in the portal and archive your confirmation receipt.",
    transfer: {
      setting: "Union electrical apprenticeship portal",
      prompt:
        "Priya is applying to an electrical apprenticeship due April 30 requiring an algebra transcript, valid photo ID scan, and a $25 fee waiver form signed by her career counselor. It is April 5. Which timeline prevents a bottleneck?",
      choices: [
        "Request the official transcript and counselor waiver signature this week, verify her ID scan, submit by April 22, and confirm receipt before April 30",
        "Wait until April 29 at 4:00 PM to ask her counselor to sign the waiver and email the registrar",
        "Upload only her photo ID on April 10 and assume the union office will track down her transcript later",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "On March 12—three days before a trade-program deadline—Devon checks his application checklist: online form submitted, transcript marked 'Received,' FAFSA confirmation saved, yet the vocational-rehabilitation funding letter shows 'Awaiting Upload.' What finishes the checklist reliably?",
      choices: [
        "Assume the financial-aid office will notice his FAFSA and ignore the missing VR funding letter",
        "Contact his VR counselor right away with the portal upload instructions, submit the letter, and verify the status flips to 'Received' before March 15",
        "Withdraw his entire application because one remaining upload three days early cannot be completed",
      ],
      correct: 1,
      rubric: {
        what: "turning a post-secondary program's requirements into a backward-dated checklist and verifying complete submission",
        notYet:
          "Waits until the final day for third-party documents or assumes submitting the main form completes external requirements.",
        partly:
          "Lists program requirements accurately, needing a prompt to build early lead times for transcripts/references or re-check portal receipt.",
        yes: "Builds a realistic backward-dated checklist, requests third-party items early, follows up on pending items, and verifies 'Received' status with archived proof.",
      },
    },
  },

  "aivo.life.12.authority-interaction-scripts": {
    materials:
      "calm authority-encounter cue card, voluntary disability/communication disclosure card, AAC quick-phrases screen, and support-contact card",
    stimulus:
      "Prepared Safety & Access Script Card — Police or Security Interactions\n• Physical Safety Cues: Stop calmly, keep hands visible (open palms at chest/waist level or resting visibly on wheelchair armrest/steering wheel), and NEVER reach suddenly into a pocket, backpack, or glovebox without announcing first.\n• Announcing Movements Before Reaching: 'My ID and communication card are in my front jacket pocket. May I reach in slowly to show them to you?'\n• Making Access Needs Clear (Spoken, AAC, or Printed Card): 'I am autistic / deaf / use an AAC device. I need clear one-step directions and a moment to respond.'\n• Asking for a Support Person & Knowing Boundaries: Provide basic identification when lawfully required; stay calm; you may say, 'I would like to call my support person [Name/Number]' or 'I prefer not to answer further questions without a support person or legal advocate.'",
    teach:
      "Unexpected encounters with store security, transit officers, or police can trigger sensory overload or rapid adrenaline—especially if an officer misreads a quiet pause, stimming, or reaching for an AAC device as refusal or danger. Practicing calm, concrete scripts ahead of time gives your body a steady routine to fall back on. Three core habits keep you safer and clearly understood: keep your hands visible at all times, announce out loud or via your communication card BEFORE reaching toward a pocket or bag for your ID, and use a prepared access card or AAC quick-phrase explaining any communication need or asking to contact your support person. Practicing these lines when you are calm builds muscle memory so you never have to invent words under pressure.",
    guided: {
      prompt:
        "During an evening transit-platform check, a transit officer asks Carlos for his pass and state ID, which are zipped inside his front backpack pocket. Following the Prepared Safety & Access Script Card, what should Carlos do first?",
      choices: [
        "Reach swiftly into his backpack without speaking so he can pull out his wallet as quickly as possible",
        "Keep his hands visible and state calmly, 'My pass and ID are in my front backpack pocket—may I unzip it slowly to show you?'",
        "Turn around and walk rapidly toward the platform exit stairs without acknowledging the officer",
      ],
      correct: 1,
      hint: "Check the Announcing Movements Before Reaching line on the script card.",
    },
    practice: {
      prompt:
        "Nadia is nonspeaking and uses a laminated communication card plus an AAC tablet. A mall security guard speaks rapidly and asks why she is sitting near a closed loading exit waiting for her paratransit van. Which prepared move communicates her access need safely?",
      choices: [
        "Keep her hands hidden inside her coat sleeves and hope the security guard walks away on his own",
        "Grab the security guard's arm to point down the hallway toward the paratransit loading zone",
        "Keep her hands visible, show her pre-made card ('I use an AAC tablet—please give me a moment and one step at a time'), and display her pickup details",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each moment during a practice police or security encounter to the calm safety script that fits.",
      pairs: [
        ["Officer asks for ID stored in your coat pocket", "Announce where the ID is and ask before reaching slowly"],
        ["Multiple loud instructions arrive simultaneously", "State or show card requesting one clear step at a time"],
        ["Unsure how to answer detailed questioning under stress", "Ask calmly to contact your support person or advocate"],
        ["Seated in a car or mobility device when approached", "Keep hands clearly visible on wheel or armrests"],
      ],
    },
    check: {
      prompt:
        "Why does keeping hands clearly visible and announcing every reach into a bag or pocket reduce risk during an authority encounter?",
      choices: [
        "It prevents an officer from misinterpreting an unexpected sudden reach as a threat while you retrieve your ID or AAC device",
        "It forces security staff to cancel every routine transit fare check automatically",
        "It replaces the need to carry a valid state photo ID or transit pass when traveling in the community",
      ],
      correct: 0,
    },
    reteach:
      "Anchor every authority-interaction rehearsal around four steady steps—V.A.C.S.: Visible hands (open and steady where the officer can see them), Announce first (tell the officer before reaching for ID, phone, or AAC), Clear access statement (use spoken words, AAC, or a printed card noting communication needs), and Support request (calmly ask to contact your support person if overwhelmed or questioned further).",
    transfer: {
      setting: "Evening pharmacy parking lot",
      prompt:
        "While waiting outside a closed pharmacy for his brother's ride, Eli is approached by a police officer checking the lot. Bright flashing cruiser lights trigger Eli's auditory and visual overload, making spoken sentences hard. What prepared tool handles the interaction best?",
      choices: [
        "Run swiftly across the darkened parking lot toward the highway to get away from the flashing cruiser lights",
        "Shout angrily at the officer to shut off the patrol lights immediately while digging rapidly into his pockets",
        "Stand steady with hands visible, announce lifting his lanyard card, and show his note asking for dimmed lights and to call his brother",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "During a community safety rehearsal, Sam (who uses a power wheelchair and spoken + written backup) is asked by a security officer to verify why he entered an employees-only corridor by mistake. Which response combines physical safety, clear communication, and self-advocacy?",
      choices: [
        "Hide both hands behind his wheelchair backrest and refuse to explain where he was trying to navigate in the building",
        "Keep hands visible on armrests, calmly explain he missed the elevator turn, announce reaching for ID, and offer to call his job coach",
        "Reach abruptly into his backpack side pouch while arguing loudly that the building's hallway signs are badly designed",
      ],
      correct: 1,
      rubric: {
        what: "using calm safety cues, announced movements, access-need statements, and support-person requests in authority encounters",
        notYet:
          "Reaches abruptly into bags/pockets without announcing, flees, or omits clear cues for communication access needs.",
        partly:
          "Keeps calm posture and shows ID accurately, needing a prompt to announce movements first or share a prepared access/support-person script.",
        yes: "Maintains visible hands, announces movements before reaching for ID/AAC, states access needs clearly, and calmly requests a support person when needed.",
      },
    },
  },

  "aivo.life.12.benefits-awareness": {
    materials:
      "three-program official benefits matrix (SSI, Medicaid, VR), `.gov` verification checklist, and CWIC benefits-counseling contact card",
    stimulus:
      "Official Adult Disability & Work Supports Overview (Verify Locally at `.gov` Sources)\n• SSI (Supplemental Security Income) — Administered by Social Security Administration (`ssa.gov`, 1-800-772-1213): Monthly cash assistance for eligible individuals with disabilities and limited income/resources to help cover basic food and housing costs.\n• Medicaid — Administered by your State Medicaid Agency (`medicaid.gov` directory): Public health insurance covering doctor visits, prescriptions, therapies, and—in many states—home/community-based supports or Medicaid Buy-In for working adults.\n• Vocational Rehabilitation (VR) — Administered by your State VR Agency (federal directory at `rsa.ed.gov`): Employment-focused services including career counseling, job training/tuition aid, workplace assistive technology, and job coaching.\n• Work-Incentives Fact Check: Earning a paycheck does NOT automatically erase all benefits overnight—certified Work Incentives Planning & Assistance (WIPA / CWIC) counselors (`choosework.ssa.gov`) explain exact state rules for free.",
    teach:
      "Understanding what Supplemental Security Income (SSI), Medicaid, and Vocational Rehabilitation (VR) actually do—and exactly which official government office runs each one—protects you from confusing rumors and costly misinformation as you leave high school. Each program serves a distinct lane: SSI (through the Social Security Administration at `ssa.gov`) provides monthly cash support for basic living needs; Medicaid (through your state Medicaid agency) provides health coverage and often long-term community supports; and Vocational Rehabilitation (through your state VR office) funds job training, workplace assistive technology, and job coaching. A widespread myth warns young adults that taking a part-time job will wipe out healthcare or benefits overnight—in reality, official work-incentive rules exist, and free certified benefits counselors (WIPA/CWIC) can calculate exact impacts using verified `.gov` rules.",
    guided: {
      prompt:
        "Marcus wants funding for a summer welding certification, workplace screen-magnification software, and a job coach for his first three months on the job. Using the Official Adult Disability & Work Supports Overview, which agency handles these employment supports?",
      choices: [
        "His county public library because libraries distribute workplace assistive technology grants",
        "Medicaid pharmacy benefits because health insurance funds trade-school welding tuition",
        "His State Vocational Rehabilitation (VR) agency, which specializes in training, job tech, and job coaching",
      ],
      correct: 2,
      hint: "Look for the agency whose mission covers career training, workplace assistive tech, and job coaching.",
    },
    practice: {
      prompt:
        "A classmate tells Amara, 'Don't take that 15-hour-a-week bookstore job or you'll lose your Medicaid and SSI the very next morning!' Where should Amara verify the real work-incentive rules before turning down the job?",
      choices: [
        "An official SSA / free certified WIPA (CWIC) benefits counselor listed on `ssa.gov` or `choosework.ssa.gov`",
        "A commercial ad website charging $149 to 'protect your disability benefits with secret loopholes'",
        "Anonymous replies inside a social-media video comment thread about federal benefit programs",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each young-adult support question to the official agency or program designed to answer it.",
      pairs: [
        ["Monthly income assistance and federal work-incentive reporting", "SSI — Social Security Administration (ssa.gov)"],
        ["Doctor visits, prescriptions, therapies, and Medicaid Buy-In coverage", "State Medicaid Agency (via medicaid.gov)"],
        ["Job coaching, trade-school support, and workplace assistive tech", "State Vocational Rehabilitation (VR) Agency"],
        ["Free personalized calculation of how wages interact with benefits", "Certified WIPA / CWIC Benefits Counselor"],
      ],
    },
    check: {
      prompt:
        "Why is checking whether a benefits website ends in `.gov` (or comes from your state's official directory) a critical habit before sharing your Social Security Number or application forms?",
      choices: [
        "Because `.org` websites are legally banned from publishing general articles about public health",
        "Because official `.gov` portals are authentic and free, whereas look-alike `.com` sites often charge unnecessary fees or harvest identity data",
        "Because federal agencies delete applications submitted from home computers unless a `.com` site forwards them",
      ],
      correct: 1,
    },
    reteach:
      "Sort adult disability and work supports into three clean buckets by purpose: Income = SSI (`ssa.gov`); Healthcare = Medicaid (state Medicaid agency); Employment = Vocational Rehabilitation (state VR office). Whenever a rule sounds scary or unclear—especially around working while receiving benefits—skip rumors and paid middlemen, verify directly at `.gov` sources, and ask a free certified WIPA/CWIC counselor for the exact math in your state.",
    transfer: {
      setting: "Senior-year transition fair",
      prompt:
        "At a high-school transition fair, Chloe has two separate questions: (1) whether her prescription coverage continues after she turns 19, and (2) whether she can get help paying for a certified nursing assistant training course. Which two official offices should she record on her contact sheet?",
      choices: [
        "Her high-school attendance desk for health coverage and her local bank teller for nursing tuition",
        "A paid online legal-form site for both questions so she avoids visiting official state websites",
        "Her State Medicaid Agency for post-19 health coverage and her State Vocational Rehabilitation (VR) office for job training support",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Devon receives SSI and Medicaid and just received an offer for a part-time library job at $16/hour. He sees a sponsored search result at `fast-ssi-check-help.com` asking for his SSN and $39 to 'file his work notice.' Which next step uses verified official channels accurately?",
      choices: [
        "Close the commercial `.com` site, check wage-reporting instructions directly on `ssa.gov`, and schedule a free call with a certified WIPA/CWIC benefits counselor",
        "Pay the $39 fee on the `.com` site so they report his wages faster than the official agency",
        "Turn down the library job automatically without checking SSA work-incentive rules or Medicaid Buy-In options",
      ],
      correct: 0,
      rubric: {
        what: "distinguishing SSI, Medicaid, and Vocational Rehabilitation factually and locating verified official `.gov` information",
        notYet:
          "Mixes up income, healthcare, and employment agencies, acts on unverified rumors about work rules, or trusts paid look-alike sites.",
        partly:
          "Matches one or two programs to their purpose accurately, needing a prompt to identify official `.gov` sources or free WIPA counseling.",
        yes: "Distinguishes SSI, Medicaid, and VR accurately, routes questions to official `.gov` offices, and uses free certified benefits counseling to verify work rules.",
      },
    },
  },

  "aivo.life.12.commute-two-weeks": {
    materials:
      "two-week commute tracking log, live transit-alert app or SMS lookup card, fare-balance checklist, and disruption backup card",
    stimulus:
      "Two-Week Independent Commute System — Oak Street Bakery (Mon–Fri, 8:00 AM Shift)\n• Weekly Sunday Prep: Verify transit card balance (>=$30 for 10 trips + emergency buffer), check 5-day weather forecast, confirm phone/power-bank charged.\n• Daily Routine: Check real-time Route 7 alerts at 6:50 AM; depart home at 7:05 AM (Route 7 at 7:15 AM -> arrives 7:42 AM -> 18-min cushion before 8:00 AM clock-in).\n• Saved Disruption Tree:\n  – Alert A (Route 7 delayed <=12 min): Stay on Route 7 (still arrives by 7:54 AM).\n  – Alert B (Route 7 canceled / delayed >15 min): Switch immediately to Route 19 (departs 7:20 AM, 6-block walk/roll -> arrives 7:55 AM) OR request saved rideshare backup.\n  – Alert C (Arrival pushed past 8:00 AM): Send concise ETA text/call to shift manager BEFORE 7:45 AM.\n• Week-1-to-Week-2 Review: Log any repeated pinch points (e.g., broken station elevator, slow rain boarding) and adjust Week 2 departure time accordingly.",
    teach:
      "Managing a single solo trip once is very different from sustaining ten consecutive commutes across two full weeks of work or classes. Across ten days, something WILL eventually go off-script: your fare card runs low on Thursday morning, heavy rain slows boarding by eight minutes, a station elevator goes offline, or your usual bus hits a detour. Running your own repeatable commute system—a Sunday-night fare and weather check, a morning live-alert check, a pre-saved detour tree, and a crisp early-ETA text rule for your supervisor—keeps minor disruptions from snowballing into late arrivals or panic. Reviewing your Week 1 commute log lets you fine-tune Week 2 so your travel routine becomes smoother every single week.",
    guided: {
      prompt:
        "On Wednesday of Week 1 at 6:52 AM, the transit alert shows Route 7 is canceled due to a water-main break, meaning the next Route 7 bus will not reach the bakery until 8:18 AM. Using the Saved Disruption Tree, what is the strongest move?",
      choices: [
        "Walk to the Route 7 stop anyway and wait until 8:18 AM without messaging the bakery manager",
        "Skip work for the entire Wednesday shift because the primary bus line posted a morning cancellation",
        "Pivot right away to backup Route 19 (7:20 AM departure, arriving 7:55 AM) and alert the manager only if ETA slips past 8:00 AM",
      ],
      correct: 2,
      hint: "Compare the cancellation against Alert B on the Saved Disruption Tree.",
    },
    practice: {
      prompt:
        "At the end of Week 1, Tariq checks his commute log: dry mornings arrived at 7:42 AM, yet both rainy mornings took 14 extra minutes due to slower traffic and crowded boarding, leaving him clocking in at 7:59 AM. How should Tariq update his Week 2 system?",
      choices: [
        "Stop checking the weather forecast on Sunday nights because rain delays are unpredictable",
        "Add a 'rainy-day rule' catching the 7:00 AM bus (departing home 15 minutes earlier) whenever rain is forecast",
        "Switch permanently to a $16 rideshare every single morning even on sunny weekdays",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each two-week commute snag to the specific part of your personal commute system that prevents or solves it.",
      pairs: [
        ["Fare card runs empty while boarding Thursday morning", "Sunday-night card balance check with buffer"],
        ["Route 7 posts a 25-minute morning breakdown alert", "6:50 AM live-alert check + saved Route 19 backup"],
        ["Unexpected traffic jam pushes arrival to 8:12 AM", "Send crisp early-ETA text to manager before 7:45 AM"],
        ["Station elevator is offline two days in a row", "Log barrier and verify accessible bus detour for Week 2"],
      ],
    },
    check: {
      prompt:
        "Why does notifying a shift manager BEFORE your shift begins with a concrete new ETA ('Bus rerouted—I took Route 19 and will arrive by 8:10 AM') protect workplace trust better than staying quiet until you walk in late?",
      choices: [
        "Early, specific notice lets the manager cover the first ten minutes smoothly and proves you are actively problem-solving",
        "Employers automatically pay double hourly wages whenever an employee texts from a delayed city bus",
        "Sending an ETA text excuses commuters from ever checking transit alerts before leaving home",
      ],
      correct: 0,
    },
    reteach:
      "Think of a reliable two-week commute as a four-gear machine: Sunday Prep (fare balance, weather, charged battery), Morning Check (live transit alerts before stepping out), Backup Pivot (know your exact Plan B route plus early-ETA supervisor text), and Weekly Tune-Up (adjust departure time whenever Week 1 reveals a recurring delay or accessibility outage).",
    transfer: {
      setting: "Accessible rail-to-bus clinic job",
      prompt:
        "On Tuesday of Week 2, Aisha (who uses a power wheelchair) checks the transit accessibility alert at 6:50 AM and sees the elevator at her destination rail station is out for repairs all day. She previously saved an accessible low-floor bus option taking 12 minutes longer. What does her system direct?",
      choices: [
        "Ride the rail line anyway hoping the station elevator gets repaired while she is on the train",
        "Take the accessible low-floor bus detour immediately and text her supervisor her updated ETA if it pushes past shift start",
        "Stay home for the rest of Week 2 without telling the clinic until the elevator repair finishes",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Reviewing his Week 1 log for an 8:00 AM shift, Mateo notices two issues: (1) Thursday his bus card declined at the farebox because he forgot to reload it, causing him to miss the 7:15 AM bus; (2) Friday an unannounced street parade rerouted Route 7 without his noticing until he stood at the stop. Which Week 2 system update fixes BOTH breakdowns?",
      choices: [
        "Carry zero backup fare and leave home at 7:15 AM so he spends less time waiting at the bus stop",
        "Ask a coworker to drive him every single morning for the next year instead of updating his transit routine",
        "Add a Sunday-night balance reload check (keeping a $10 emergency buffer) AND check real-time route alerts at 6:50 AM before leaving home",
      ],
      correct: 2,
      rubric: {
        what: "managing a multi-week independent commute with routine prep, live disruption troubleshooting, early communication, and weekly refinement",
        notYet:
          "Departs without checking fare balance or service alerts, waits passively during cancellations, or arrives late without notifying the site.",
        partly:
          "Maintains a normal weekday commute smoothly, needing a prompt to pivot to a backup route early or adjust Week 2 timing after repeated snags.",
        yes: "Runs a repeatable weekly prep, alert-checking, detour, and supervisor-notification system and updates the plan based on Week 1 log evidence.",
      },
    },
  },

  "aivo.life.12.direct-transition-talk": {
    materials:
      "student-led transition meeting agenda, three-domain preference sheet (living, learning, work), AAC/slide deck prompt cards, and action-item sign-off sheet",
    stimulus:
      "Student-Led Transition Meeting Agenda (Spoken, AAC, Slide Deck, or Typed Notes)\n1. Welcome & Introductions (2 min): Student opens meeting, introduces team, confirms communication pace ('Please direct questions to me and give me 10 seconds to reply').\n2. My Vision & Priorities Across 3 Areas (8 min):\n   – Living: Shared apartment near Bus Route 14 with weekly drop-in budgeting check-in.\n   – Learning: 1-year IT Support Certificate at Harbor Community College.\n   – Work: Part-time campus help-desk role with written ticketing workflow.\n3. Supports I Want to Keep vs. Fade (5 min): Keep captioning & written checklists; fade daily adult reminders to Sunday-night independent calendar audit.\n4. Confirm Recorded Next Actions (5 min): Before ending, verify WHO does WHAT by WHEN on the written IEP/transition summary—and speak up if a goal does not match your actual choice.",
    teach:
      "By Grade 12, your transition meeting is about YOUR adult life—where you want to live, what you want to learn next, how you want to earn money, and which supports you choose to keep or phase out. Leading that discussion does not require being loud or extroverted; you can lead powerfully using a printed one-page agenda, five short slides, an AAC script, or a typed list shared on screen. Two leadership moves matter most inside the room: gently steering the conversation back when well-meaning adults start talking ABOUT you instead of TO you, and checking the written action summary before the meeting closes so every recorded goal, owner, and deadline reflects YOUR real priorities.",
    guided: {
      prompt:
        "Ten minutes into Jordan's transition meeting, two adults begin debating whether Jordan should attend a residential program out of town—even though Jordan's prepared agenda states a preference for a local shared apartment near Route 14 and Harbor Community College. What leadership move fits Step 2 and Step 4?",
      choices: [
        "Pause the side debate calmly using speech, AAC, or agenda card to restate the local living and college preference and ask the team to plan around that choice",
        "Stay completely silent while the adults write the out-of-town program into the official transition plan",
        "Walk out of the room without explaining which living or college option is actually preferred",
      ],
      correct: 0,
      hint: "Remember who leads the meeting agenda and whose actual choices must be recorded in the written plan.",
    },
    practice: {
      prompt:
        "During Step 3 ('Supports I Want to Keep vs. Fade'), Elena knows daily verbal reminders from staff feel intrusive now, yet written checklists and captioned lectures still genuinely help her succeed. How should she present this distinction?",
      choices: [
        "Ask to remove every single accommodation permanently so nobody thinks she still needs support",
        "Keep every high-school aide service forever without checking which supports fit adult college settings",
        "State clearly that she wants to keep written checklists and captions while fading daily adult reminders to a weekly self-check",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each section of a student-led transition meeting to the concrete outcome it produces.",
      pairs: [
        ["Opening pace & access agreement (Agenda Item 1)", "Ensures adults talk directly to you and allow response time"],
        ["Preferences across living, learning, and work (Item 2)", "Anchors the whole team to your actual post-school vision"],
        ["Supports to keep vs. fade (Item 3)", "Preserves effective tools while building real adult autonomy"],
        ["Confirming Who / What / When in writing (Item 4)", "Locks clear owners and deadlines into the official record"],
      ],
    },
    check: {
      prompt:
        "Why is checking the final written meeting summary ('Who does what by when?') before everyone leaves the room so important?",
      choices: [
        "Because transition coordinators are forbidden from taking notes during senior-year IEP meetings",
        "Because verbal ideas that never get assigned a specific owner and deadline often stall after the meeting ends",
        "Because once a summary is drafted, students are never allowed to read it until after graduation",
      ],
      correct: 1,
    },
    reteach:
      "Lead any transition meeting with a crisp four-step script you control in your own communication mode: Open (welcome everyone and set your communication pace), State (share your real preferences for living, learning, and work), Sort Supports (name what you want to keep versus fade), and Lock Actions (read back every written next step—person responsible plus due date—before anyone packs up).",
    transfer: {
      setting: "Vocational rehabilitation joint planning call",
      prompt:
        "On a video transition call with his VR counselor and school coordinator, Kai uses an AAC tablet and notices the coordinator accidentally summarizes Kai's work goal as 'grocery bagging' instead of Kai's stated goal of 'library digital archiving.' What should Kai do before the call ends?",
      choices: [
        "Interrupt politely via AAC or chat to correct the written goal to library digital archiving and ask to see the updated line before closing",
        "Accept 'grocery bagging' on the official VR plan to avoid making the coordinator retype one sentence",
        "Log off the video call right away and stop replying to emails from the VR counselor",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "At the end of Maya's student-led transition meeting, the team agrees she will tour Harbor Community College, request a VR benefits briefing, and practice a weekend apartment budget trial—yet nobody has written down who schedules each task or by what date. Which closing move completes Maya's leadership role?",
      choices: [
        "Thank everyone and close the binder assuming someone in the room will probably handle all three steps",
        "Hand over all future meeting decisions to her parents so she never has to track deadlines herself",
        "Walk through all three actions aloud or via notes, assign exact owners and target dates on the summary sheet, and ask for a copy emailed to her",
      ],
      correct: 2,
      rubric: {
        what: "leading a transition meeting across living, learning, and work preferences and confirming recorded next actions",
        notYet:
          "Lets adults select post-school goals unchallenged, leaves supports unaddressed, or ends meetings without verifying written actions.",
        partly:
          "States personal preferences in one or two domains, needing a prompt to redirect side talk or assign owners/deadlines on the final record.",
        yes: "Guides the meeting using a prepared agenda in a chosen communication mode, covers living/learning/work and supports, and verifies exact recorded actions and owners.",
      },
    },
  },

  "aivo.life.12.emergency-savings-plan": {
    materials:
      "essential-expenses calculator sheet, emergency-fund milestone tracker, separate-savings-account checklist, and calculator",
    stimulus:
      "One-Month Emergency Fund Planner — Essential Living Costs Only\n• Essential Monthly Baseline (what MUST be paid if income pauses):\n  Rent Share $620 + Utilities $85 + Basic Groceries $275 + Commute Transit $75 + Phone $45 + Health/Prescriptions $100 = $1,200.00 Target.\n• Note: Discretionary dining, gaming subscriptions, and concert tickets are EXCLUDED from the bare-minimum emergency target so the goal stays realistic and reachable.\n• Timeline Math (Months to Target = Remaining Dollars ÷ Monthly Set-Aside):\n  – Starting at $0 with $150/month set-aside: $1,200 ÷ $150 = 8 months.\n  – Starting at $240 saved with $80/month set-aside: ($1,200 − $240) = $960 ÷ $80 = 12 months.\n• Protection Rule: Hold emergency funds in a SEPARATE fee-free insured savings account (not mixed into daily debit checking) and automate the set-aside on payday.",
    teach:
      "An unexpected job cut, sick week without paid leave, broken mobility charger, or surprise dental bill can quickly force a young adult into high-interest credit card debt—unless a dedicated emergency fund stands ready. Start with a concrete, achievable first milestone: one full month of ESSENTIAL living expenses (rent share, utilities, groceries, transit, phone, and health costs), leaving out optional fun spending so the target stays realistic. Divide the remaining amount needed by a steady payday set-aside you can truly sustain—for example, $1,200 at $150 a month takes 8 months, while $960 remaining at $80 a month takes 12 months. Keeping that money in a separate insured savings account away from your daily debit card protects it from accidental impulse spending while leaving it accessible whenever a true emergency hits.",
    guided: {
      prompt:
        "Using the One-Month Emergency Fund Planner ($1,200 essential monthly baseline), suppose Omar already has $240 saved and can realistically set aside $80 per month from his paycheck. How many months will it take him to reach his $1,200 milestone?",
      choices: [
        "15 months because $1,200 divided by $80 equals 15 even when $240 is already saved",
        "12 months because $1,200 minus $240 leaves $960, and $960 divided by $80 equals 12",
        "8 months because every $1,200 emergency target automatically completes in 8 months",
      ],
      correct: 1,
      hint: "Subtract the $240 already saved from the $1,200 target first, then divide the remaining amount by $80.",
    },
    practice: {
      prompt:
        "When calculating her bare-minimum one-month emergency target, why does Lucia include rent ($620), utilities ($85), basic groceries ($275), transit ($75), phone ($45), and prescriptions ($100), while leaving out her $95/month concert-and-takeout budget?",
      choices: [
        "Because an emergency target funds essential survival bills during an income disruption while optional spending can pause temporarily",
        "Because savings banks prohibit customers from withdrawing emergency funds to pay for groceries or utility bills",
        "Because omitting entertainment costs makes her monthly rent bill $95 cheaper every single month",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each household or unexpected expense to whether it belongs inside the one-month emergency fund target or represents an actual emergency withdrawal.",
      pairs: [
        ["Monthly rent share, electric share, and basic groceries", "Core essential included in 1-month target"],
        ["Unexpected $225 wheelchair battery or car brake repair", "Legitimate emergency-fund withdrawal"],
        ["Limited-edition sneakers or weekend concert tickets", "Discretionary want—not an emergency expense"],
        ["Automated payday transfer into a separate savings account", "Habit that steadily builds the milestone"],
      ],
    },
    check: {
      prompt:
        "Why does holding an emergency fund in a separate insured savings account work better than leaving that extra cash sitting in your everyday debit-card checking account?",
      choices: [
        "Because banks charge a 15% penalty whenever checking balances rise above $500",
        "Because savings accounts lock your money for ten full years so you can never withdraw it in an emergency",
        "Because separating savings creates a helpful friction barrier against casual debit spending while keeping cash reachable within a day",
      ],
      correct: 2,
    },
    reteach:
      "Build your emergency milestone in three quick calculations: (1) Sum ONLY essential monthly bills (housing, utilities, groceries, transit, phone, health); (2) Subtract any savings you already have to get the remaining gap; (3) Divide that gap by a realistic payday transfer you can automate into a separate insured savings account. If a real emergency uses part of the fund, celebrate that it kept you out of debt—then simply recalculate how many monthly transfers rebuild it back to target.",
    transfer: {
      setting: "Post-graduation shared-housing budget",
      prompt:
        "Sonia's essential monthly costs in a shared apartment total $960. She already holds $180 in her separate credit-union savings account and sets up an automatic transfer of $130 per month on payday. How many months will it take to reach $960?",
      choices: [
        "8 months because $960 minus $180 equals $780, and $780 divided by $130 equals 8",
        "6 months because $960 minus $180 leaves $780 remaining, and $780 divided by $130 equals 6",
        "5 months because automatic payday transfers double your balance after month three",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Marcus sets a one-month emergency target of $1,350 and saves $150/month. After 4 months he reaches $600, then faces a real $225 bike-and-transit repair that drops his fund to $375. Continuing his $150/month set-aside, how many MORE months will it take to reach $1,350?",
      choices: [
        "7 additional months ($1,350 − $375 = $975 remaining; 6 months adds $900 and month 7 adds the final $75)",
        "5 additional months because the $225 repair does not count against his original 9-month timeline",
        "9 additional months because withdrawing once resets his saved $375 balance back to $0",
      ],
      correct: 0,
      rubric: {
        what: "calculating a one-month essential emergency-fund target, realistic monthly set-aside, and rebuild timeline",
        notYet:
          "Mixes discretionary wants into bare-minimum emergencies, miscalculates remaining months, or keeps funds unseparated in casual checking.",
        partly:
          "Sums essential monthly costs accurately, needing support to subtract starting savings or recalculate months after an emergency withdrawal.",
        yes: "Computes an accurate one-month essentials target, selects a sustainable automated set-aside in a separate account, and calculates exact timelines including rebuilds.",
      },
    },
  },

  "aivo.life.12.explain-needs-solo": {
    materials:
      "three-part solo access-request template, employer-vs-instructor boundary card, AAC/email draft tool, and privacy-check card",
    stimulus:
      "Solo Access-Need Script Framework (No Parent or School Staff Present)\n• Formula (3 Short Sentences — Spoken, Email, AAC, or Printed Card):\n  1. Purpose & Commitment: 'I'm excited to start [role/course] and want to make sure my work stays accurate from week one.'\n  2. Functional Support Needed: 'Having [specific adjustment: e.g., written task steps / captions turned on / 10-minute quiet break / seated workstation] helps me do my best work.'\n  3. Next-Step Check: 'Could we set that up—or talk through what works best in your workflow?'\n• Privacy Boundary Reminder: Under ADA / Section 504, a frontline supervisor or course instructor does NOT need your private medical diagnosis to discuss everyday practical adjustments; formal documentation—if requested—goes strictly to HR or Campus Disability Services, kept confidential.",
    teach:
      "Once you step into a college classroom or an adult workplace, high-school teachers and parents are no longer sitting beside you to explain what helps you succeed—YOU become the voice for your own access needs. Speaking up solo gets far easier when you use a crisp, three-sentence format that stays firmly under your control, whether spoken aloud, played through AAC, handed over on a note card, or sent by email. Anchor your request around the practical tool or environmental tweak that helps you perform well—such as written shift checklists, captioned training videos, or a seated packing station—without feeling pressured to share private medical labels with a frontline manager or professor. If formal disability verification is ever required for official accommodations, route that paperwork confidentially to HR or the Campus Disability Services office.",
    guided: {
      prompt:
        "Starting an evening graphic-design class at community college, Tessa wants the instructor to post project rubric steps in writing on the course portal in addition to announcing them aloud. Using the Solo Access-Need Script Framework, which message communicates her need cleanly without oversharing?",
      choices: [
        "Email calmly: 'I'm glad to join Graphic Design 101; written steps on the portal help me stay accurate—could we post those?'",
        "Ask her former high-school case manager to phone the college professor and read aloud Tessa's childhood diagnostic report",
        "Say nothing all semester and guess at rubric details whenever spoken project instructions move rapidly during evening class",
      ],
      correct: 0,
      hint: "Look at the three-part formula (purpose, functional adjustment, next-step check) and privacy boundary.",
    },
    practice: {
      prompt:
        "At a new part-time cafe job, the shift supervisor asks Leo casually on day two, 'Hey, what exact medical condition do you have that makes you wear those noise-filtering earplugs?' How should Leo handle this question solo?",
      choices: [
        "Hand the shift supervisor printed copies of his private pediatric medical charts right across the front espresso counter",
        "Keep it functional: 'They soften machine noise while letting me hear orders clearly—I can send any needed forms straight to HR'",
        "Remove his noise-filtering earplugs permanently and work every shift in sensory overload just to avoid an awkward question",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each solo self-advocacy scenario to the exact communication boundary that protects both access and privacy.",
      pairs: [
        ["Asking a new shift lead for a laminated closing checklist", "Share functional work benefit directly—no diagnosis needed"],
        ["Submitting evaluation paperwork for extended college exam time", "Route confidentially to Campus Disability Services office"],
        ["Requesting formal ADA workplace schedule accommodation", "Coordinate confidential documentation with HR if requested"],
        ["Preferring email or AAC card to open an access conversation", "Use the communication channel you control clearly"],
      ],
    },
    check: {
      prompt:
        "Why is opening a solo access conversation by emailing or showing a short written script often effective for young adults entering a new workplace or college class?",
      choices: [
        "Because employers and instructors refuse to listen to spoken requests after high school",
        "Because written emails automatically force managers to change every workplace policy overnight",
        "Because preparing the message in your own words reduces on-the-spot stress and gives the supervisor a clear reference",
      ],
      correct: 2,
    },
    reteach:
      "When explaining an access need on your own, keep it short, functional, and yours: (1) Positive anchor ('I want to do strong work here'), (2) Concrete adjustment ('Written steps / captions / a seated option lets me stay accurate'), and (3) Collaborative close ('Can we try this or look at a similar option?'). Remember your privacy wall: frontline supervisors and professors get practical work/learning solutions, while any formal medical paperwork goes strictly to confidential HR or Disability Services.",
    transfer: {
      setting: "Apprenticeship shop orientation",
      prompt:
        "During his first solo week at a bike-repair apprenticeship, Devon realizes he reads safety manuals far more accurately using high-contrast text-to-speech on his phone than tiny printed binders. No school staff are present. What is Devon's strongest solo request?",
      choices: [
        "Ask the shop manager directly for a PDF copy of the manual so his text reader lets him check every safety torque spec accurately",
        "Hide his phone inside the shop restroom and guess at brake-safety specs from memory so he never has to ask for a PDF",
        "Tell the shop manager he refuses to consult any safety manuals unless his former high-school teacher visits the repair shop",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Amara is starting a college biology lab and uses an AAC tablet plus captions. Before Week 1 lab starts, she wants to communicate her access setup independently to the lab instructor without bringing a parent along. Which email fulfills the three-part framework cleanly?",
      choices: [
        "Have her mother send an email listing Amara's full medical history and demanding the professor exempt her from lab teamwork",
        "Email from her student account introducing her AAC tablet, noting her Disability Services letter, and asking to pick a clear seat",
        "Wait until after struggling on the first two lab quizzes to mention that fume-hood noise blocked spoken instructions",
      ],
      correct: 1,
      rubric: {
        what: "independently communicating practical access needs to a new employer or instructor while maintaining medical privacy boundaries",
        notYet:
          "Relies on parents/staff to speak for them, discloses unnecessary private medical details to frontline supervisors, or stays silent until struggling.",
        partly:
          "Names a needed support independently, needing a prompt to frame it functionally around job/course tasks or protect medical privacy.",
        yes: "Initiates a clear, self-controlled access request focused on functional effectiveness and routes any formal documentation appropriately to HR or Disability Services.",
      },
    },
  },

  "aivo.life.12.find-advocacy-groups": {
    materials:
      "self-advocacy & peer-group evaluation scorecard, local CIL / SABE / campus directory guide, and contact-verification worksheet",
    stimulus:
      "Self-Advocacy & Peer-Group Directory Check — Matching Group to Personal Goal\n• Option 1 — Metro Center for Independent Living (CIL) Youth Transition Peer Group: Run by and for people with disabilities; FREE; monthly hybrid meetings (accessible transit stop + Zoom with ASL & live captions); focus: apartment hunting, roommates, and self-advocacy.\n• Option 2 — State Chapter of Self Advocates Becoming Empowered (SABE): National/state disability-led advocacy network; FREE youth membership; quarterly policy workshops & peer leadership training; official `.org` site with staff email & phone listed.\n• Option 3 — Harbor College Neurodivergent & Disability Student Alliance: Student-led peer social + campus access group; FREE for enrolled students; weekly quiet-lounge meetups.\n• Option 4 — Unverified 'VIP Advocacy Coaching' Social Page: Charges $45/month 'member fee'; no physical address, no named leadership, no meeting accessibility info.\n• Verification Checklist: (1) Matches YOUR current goal, (2) Led by/with peers rather than exploiting them, (3) Verified contact & accessibility details, (4) Clear cost (most authentic peer/CIL groups are free or low-cost).",
    teach:
      "Transitioning out of high school does not mean leaving community behind—self-advocacy organizations and peer groups connect you with people navigating the exact same adult milestones, from renting your first apartment to speaking up on transit accessibility. Because every group has a different focus, start by matching the group to YOUR specific goal right now (independent-living skills, public-policy leadership, or campus peer friendship) and checking four credibility signals: authentic peer leadership, verified official contact info, clear meeting accessibility (transit, captions, hybrid options), and transparent fees. Real Centers for Independent Living (CILs), SABE chapters, and campus disability alliances are typically free and publish clear contact pathways—helping you steer clear of vague paid 'coaching' pages.",
    guided: {
      prompt:
        "Chloe is graduating in June and wants practical peer advice on finding roommates, budgeting an accessible apartment, and meeting people in her metro area—plus she needs Zoom captions on weeks when transit is tough. Reviewing the Directory Check, which group fits her goal best?",
      choices: [
        "Option 4 ('VIP Advocacy Coaching' at $45/month) because paying a monthly fee guarantees personalized apartment listings",
        "Option 1 (Metro Center for Independent Living Youth Transition Peer Group), which is free, disability-led, housing-focused, and hybrid with live captions",
        "Option 3 (Harbor College Student Alliance) even though Chloe is not enrolled at Harbor College",
      ],
      correct: 1,
      hint: "Compare Chloe's housing goal, budget, and hybrid caption need against Options 1–4.",
    },
    practice: {
      prompt:
        "What warning signs on Option 4 ('VIP Advocacy Coaching' social page) signal that a student should pause and look for a verified organization instead?",
      choices: [
        "It offers monthly hybrid Zoom meetings with live captions and American Sign Language interpretation",
        "It is affiliated with a local Center for Independent Living and lists a named coordinator email",
        "It demands a $45 monthly fee while hiding leadership names, physical contact info, and meeting accessibility details",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each young adult's personal advocacy or community goal to the organization type that fits best.",
      pairs: [
        ["Learning apartment-hunting and roommate skills from local peers", "Center for Independent Living (CIL) peer group"],
        ["Speaking at city hearings and building state policy leadership", "State chapter of Self Advocates Becoming Empowered (SABE)"],
        ["Finding campus study buddies and low-sensory college meetups", "Campus Disability or Neurodivergent Student Alliance"],
        ["Verifying a newly found group before paying dues or sharing personal info", "Check official leadership, address, accessibility, and fee rules"],
      ],
    },
    check: {
      prompt:
        "When you find a local self-advocacy group that fits your goal, what details should you record in your personal directory before attending your first meeting?",
      choices: [
        "Verified coordinator email/phone, meeting schedule and format (in-person address or hybrid link), accessibility supports, and how to RSVP",
        "Only the group's logo color and the number of likes on its oldest social-media post",
        "Your Social Security Number and bank routing number so you can share them during group introductions",
      ],
      correct: 0,
    },
    reteach:
      "Find and vet a peer or advocacy group in four straightforward steps: (1) Name your goal (independent living, policy advocacy, or social connection); (2) Search trusted hubs like your local Center for Independent Living (CIL), SABE state chapter, or college student directory; (3) Verify official contact info, peer leadership, accessibility (captions, transit, quiet options), and free/clear cost; (4) Record the exact RSVP contact and meeting details in your personal directory so joining feels easy.",
    transfer: {
      setting: "City transit accessibility advocacy",
      prompt:
        "Mateo wants to join peers who advocate for clearer bus-stop audio announcements and accessible sidewalk ramps across his county. He finds two listings: a free regional disability-led transit coalition with named coordinators and public meeting minutes on its website, and a private group chat asking for his home address upfront with no agenda. Which should Mateo record and contact?",
      choices: [
        "Send his home address to the unverified private chat right away to see what they discuss",
        "Avoid all community advocacy groups permanently because local bus boards never listen to young adults",
        "Record the regional disability-led coalition's official coordinator email, meeting dates, and accessibility RSVP details to attend a meeting",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Before graduation, Jordan wants to join ONE group for independent-living peers and ONE group for civic leadership, while staying safe online. Looking at Options 1–4 on the directory check, which documented plan fits accurately?",
      choices: [
        "Sign up for Option 4's $45/month subscription first and share his bank login to unlock local peer contact sheets",
        "Record verified contacts, schedules, and access details for Option 1 (Metro CIL) and Option 2 (State SABE), skipping Option 4",
        "Show up unannounced to random community buildings downtown without verifying meeting times, addresses, or RSVP steps",
      ],
      correct: 1,
      rubric: {
        what: "identifying credible self-advocacy and peer organizations aligned to personal goals and verifying how to contact and join them",
        notYet:
          "Selects unverified paid pages without checking leadership or accessibility, or leaves a group's focus unmatched to personal goals.",
        partly:
          "Finds an authentic disability or peer organization, needing a prompt to record exact RSVP/contact and accessibility details before joining.",
        yes: "Matches personal goals to credible peer-led groups (CIL, SABE, campus alliances), screens out unverified fee traps, and records verified contact and access info.",
      },
    },
  },

  "aivo.life.12.hold-position-semester": {
    materials:
      "16-week semester work record, attendance-and-quality tracker, early-callout script card, and support-maintenance checklist",
    stimulus:
      "Semester Retention Record — Campus Bookstore Paid Shift (16-Week Term, Weeks 1–12 Logged)\n• Attendance Standard: <=1 unexcused absence; planned time off requested 7+ days ahead; sick notice sent >=2 hours before shift.\n  – Weeks 1–12 Log: 23 of 24 shifts worked on time; 1 sick day with 4-hour advance text to supervisor -> MEETING STANDARD.\n• Quality Standard: Textbook shelf orders <2 errors/shift; register drawer within $1.00.\n  – Weeks 1–8: 0 errors/shift. Weeks 9–12: 3 shelf errors on Thursday nights during midterm crunch (skipped end-of-shift checklist when fatigued).\n• Supports Helping Sustain Role: Sunday transit reload, color-coded cart tags, 10-minute hydration/quiet break at hour 2.\n• Retention Rule: Keeping a job across an entire semester means spotting mid-term quality dips early and restoring the exact supports that worked in Month 1.",
    teach:
      "Landing a job or volunteer role is only the first step; holding that position steadily across a full 16-week semester requires maintaining attendance, quality, and personal stamina long after first-week excitement fades. Mid-semester fatigue, exam weeks, or relaxed habits often cause quiet slips—like skipping the visual checklist that kept your work error-free during Weeks 1 through 8. Tracking your own shift record across the term lets you catch a pattern early, trace it to the real cause, and bring back the specific supports or schedule tweaks that protect your performance. Pairing reliable advance notice for any illness or schedule conflict with proactive quality check-ins shows supervisors you can be counted on for the long haul.",
    guided: {
      prompt:
        "Examining Weeks 1–12 on the Semester Retention Record for the Campus Bookstore, what explains the dip in shelf-order accuracy during Weeks 9–12?",
      choices: [
        "The employee stopped showing up for shifts altogether during Weeks 9 through 12",
        "The bookstore manager revoked the color-coded cart tags and banned hydration breaks",
        "Midterm fatigue led to skipping the end-of-shift checklist that had kept Weeks 1–8 error-free",
      ],
      correct: 2,
      hint: "Compare the Quality Standard notes for Weeks 1–8 against Weeks 9–12.",
    },
    practice: {
      prompt:
        "In Week 13, the bookstore employee wants to restore 0-error Thursday nights while still managing senior-year exams. Which step uses the retention record effectively?",
      choices: [
        "Resume the 2-minute end-of-shift checklist and keep the hour-2 break, asking to cap Thursday hours slightly only during finals week if needed",
        "Hide the three misfiled orders on a back shelf so the supervisor does not see them on Friday morning",
        "Quit the bookstore position right before Week 13 because making errors during midterms ends retention permanently",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each semester-long workplace habit to how it protects retention across 16 weeks.",
      pairs: [
        ["Texting supervisor 4 hours before shift with a stomach flu", "Follows proper sick-notice policy and maintains trust"],
        ["Submitting a family-event day off 10 days ahead", "Respects 7-day advance scheduling expectations"],
        ["Reviewing error counts at Week 10 instead of Week 16", "Catches mid-term quality slips while easy to fix"],
        ["Continuing color-coded tags and hour-2 breaks all semester", "Sustains supports that prevent late-term burnout"],
      ],
    },
    check: {
      prompt:
        "Why do many first-time workers lose momentum around Month 3 of a semester role even when Month 1 went smoothly?",
      choices: [
        "Because employers automatically double every job's error standards on the first day of Month 3",
        "Because routines feel familiar, leading people to drop the checklists, breaks, or sleep habits that kept quality high early on",
        "Because paid semester positions forbid employees from using personal calendars after Week 8",
      ],
      correct: 1,
    },
    reteach:
      "Sustain any semester-long paid or volunteer position by checking three dials once a month: Attendance (on-time arrival plus proper advance notice when sick or needing time off), Quality (honest check against the role's actual accuracy standards), and Supports (making sure you haven't quietly dropped the checklists, breaks, or transit prep that made Month 1 succeed). Catching a Month-3 dip early turns a small wobble into a strong semester evaluation.",
    transfer: {
      setting: "Animal shelter semester volunteer role",
      prompt:
        "During Week 11 of a 16-week animal-shelter commitment, Lucia notices she missed her last two Saturday cleaning logs because she accepted extra Friday night tutoring shifts and wakes up exhausted. Her supervisor has not complained yet. What keeps Lucia's semester strong?",
      choices: [
        "Ignore the missed Saturday logs until the shelter coordinator asks her to leave the program",
        "Stop filling out all cleaning logs for the rest of the term so the sheets stay blank consistently",
        "Adjust her Friday night tutoring cap so she rests properly, restart her Saturday log routine, and check in with her supervisor about staying reliable",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "In Week 14 of a 16-week community-kitchen shift, Devon wakes up with a 101.5°F fever at 5:30 AM before a 9:00 AM food-prep shift. His attendance record so far is 26 of 26 shifts on time with zero write-ups. Which action protects food safety AND his semester standing?",
      choices: [
        "Message his supervisor right at 5:30 AM via the sick-callout channel, stay home for food safety, and log the date",
        "Work the full morning food-prep shift while feverish so his attendance percentage remains at 100% no matter what",
        "Silence his phone and sleep straight through the 9:00 AM shift without contacting the community kitchen until Monday",
      ],
      correct: 0,
      rubric: {
        what: "tracking attendance, work quality, and sustaining supports across a full-semester paid or volunteer position",
        notYet:
          "Drops core checklists mid-term, skips advance notice for absences, or ignores declining quality patterns until a role ends.",
        partly:
          "Meets early attendance and quality standards accurately, needing a prompt to troubleshoot mid-term fatigue or restore faded supports.",
        yes: "Tracks attendance and quality across the entire semester, communicates absences properly, catches mid-term slips early, and maintains supports that sustain reliability.",
      },
    },
  },

  "aivo.life.12.home-maintenance-log": {
    materials:
      "apartment maintenance log template, safe-DIY-vs-report-to-landlord chart, GFCI/breaker safety card, and written repair-request email guide",
    stimulus:
      "Tenant Home Maintenance Log — Safe Routine Upkeep vs. Report to Landlord / Licensed Pro\n• Safe Routine Upkeep (Check Lease First):\n  – Replace an accessible burned-out light bulb (turn wall switch OFF, let bulb cool, match wattage/LED rating).\n  – Reset a tripped bathroom/kitchen GFCI outlet button OR a tripped circuit breaker ONCE after unplugging overloaded appliances.\n  – Clear a hair trap on a tub drain or tighten a loose cabinet handle.\n• MUST Report in Writing to Landlord / Qualified Technician:\n  – Circuit breaker trips AGAIN right after resetting, OR outlet feels warm/smells burnt/sparks.\n  – Ceiling stain, active pipe leak, persistent mold, broken front-door deadbolt/window lock, furnace/heating failure, or pest infestation.\n• Maintenance Log Columns: Date Spotted | Issue & Exact Location | Action Taken (DIY vs. Reported + Ticket # / Photo) | Follow-Up Date & Resolution.",
    teach:
      "Living in your own room or rental apartment means knowing the clear line between safe routine upkeep you can handle yourself and building repairs that belong strictly to the landlord or a licensed technician. Swapping a cooled LED bulb with the switch turned off or resetting a tripped circuit breaker once after unplugging a space heater and microwave running together are normal adult upkeep skills. Yet the moment a breaker trips a second time, an outlet sparks, water stains a ceiling, or a door lock stops latching, DIY stops—because electrical fires, structural water damage, and lease liability require qualified pros. Recording every issue, photo, and repair request date in a simple home maintenance log protects both your safety and your security deposit.",
    guided: {
      prompt:
        "While running a toaster and a microwave on the same kitchen circuit, the outlet shuts off. Maya unplugs the toaster, resets the circuit breaker once, and power returns—then ten minutes later, with ONLY the refrigerator plugged in, the breaker trips again and the wall switch feels warm. Using the Maintenance Log chart, what must Maya do?",
      choices: [
        "Tape the circuit breaker handle in the ON position so the kitchen stays powered overnight",
        "Open the electrical panel cover with a screwdriver to tighten the interior circuit wiring herself",
        "Leave the tripped breaker OFF, avoid using that circuit, and report the repeat trip and warm switch immediately in writing and by phone to the landlord",
      ],
      correct: 2,
      hint: "Look under MUST Report in Writing for a breaker that trips again or a warm switch.",
    },
    practice: {
      prompt:
        "Checking the bathroom ceiling after heavy rain, Leo spots a soft brown water ring spreading near the light fixture. Which maintenance-log entry and action follow safe tenant practice?",
      choices: [
        "Paint white primer over the wet brown ceiling ring himself so the landlord never notices water got in",
        "Log the date and photo, keep the wet fixture switch OFF, submit a dated written repair ticket to the landlord, and track the follow-up date",
        "Wait six months until move-out inspection to mention the ceiling ring so he avoids interrupting management",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each apartment upkeep event into Safe Routine Upkeep versus Report to Landlord / Licensed Pro.",
      pairs: [
        ["Switch-off replacement of a cooled bedroom LED desk bulb", "Safe routine upkeep"],
        ["Single GFCI bathroom button reset after hair dryer trips it", "Safe routine upkeep"],
        ["Front-door deadbolt jams and will not lock completely", "Report to landlord / qualified technician"],
        ["Kitchen breaker trips repeatedly with a faint burning smell", "Report to landlord / qualified technician"],
      ],
    },
    check: {
      prompt:
        "Why does keeping a dated maintenance log with photos and written repair ticket numbers matter even after you phone the building superintendent about a leaking radiator?",
      choices: [
        "Written dated proof documents that you reported the damage promptly—protecting your safety follow-up and your security deposit",
        "Tenants who keep maintenance logs automatically receive free monthly electricity from the landlord",
        "Building superintendents cannot legally purchase replacement radiator parts without a tenant's handwritten diary",
      ],
      correct: 0,
    },
    reteach:
      "Use a simple two-question rule on every home hiccup: (1) Is it low-risk surface upkeep (cooled LED bulb with switch off, one-time GFCI/breaker reset after unplugging an overload, drain hair trap)? If yes, do it safely and log the date. (2) Does it involve repeat electrical trips, gas/heat, water behind walls, broken security locks, or anything past safe reach? Stop, snap a photo, submit a written landlord request, and log the ticket number and follow-up date.",
    transfer: {
      setting: "Accessible first-floor rental unit",
      prompt:
        "Aisha uses a wheelchair and notices an overhead hallway ceiling bulb has burned out AND the front entry lever lock sticks intermittently. Checking her Maintenance Log rules, how should she handle both items safely?",
      choices: [
        "Balance on a rolling office chair to reach the ceiling fixture herself and ignore the sticky entry lock",
        "Submit a dated written maintenance request for BOTH the out-of-reach overhead bulb and the sticky entry lock, logging ticket # and follow-up date",
        "Remove the entire front entry lock cylinder with pliers so the door swings open freely until summer",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Reviewing his apartment Maintenance Log on October 18, Carlos sees three open notes: (1) Desk lamp bulb burned out (switch off, spare matching LED ready); (2) Bathroom sink pipe dripping steadily into the cabinet for 3 days; (3) Kitchen GFCI button popped when his blender jammed. Which plan separates routine upkeep from repairs to report accurately?",
      choices: [
        "Report all three items as 911 fire emergencies and refuse to replace even the cooled desk lamp bulb safely",
        "Wrap the steadily dripping sink pipe in duct tape himself and never submit any notice to the landlord",
        "Swap the cool bulb safely, clear the blender for ONE GFCI reset, and send a dated written ticket for the leaking pipe",
      ],
      correct: 2,
      rubric: {
        what: "maintaining a dated home maintenance log and distinguishing safe routine upkeep from repairs requiring landlord or licensed help",
        notYet:
          "Attempts unsafe electrical/plumbing DIY, climbs unstable surfaces, or leaves serious leaks and lock defects unreported without documentation.",
        partly:
          "Logs basic home issues accurately, needing a prompt to separate one-time breaker resets from repeat electrical faults or log ticket follow-ups.",
        yes: "Distinguishes safe upkeep from licensed/landlord repairs accurately, respects physical reach/safety limits, and tracks dated written requests to resolution.",
      },
    },
  },

  "aivo.life.12.home-safety-walkthrough": {
    materials:
      "room-by-room home-safety walkthrough scorecard, three-level hazard priority scale, smoke/CO test checklist, and accessible-egress tape measure",
    stimulus:
      "Home-Safety Walkthrough Priority Scale — Own Living Space\n• Priority 1 — IMMEDIATE LIFE SAFETY (Act Right Now / Report Urgent): Blocked primary or secondary exit path, missing/dead smoke or carbon monoxide detector, frayed/sparking power cord or cord trapped under a rug, flammable towel/paper beside stove burner.\n• Priority 2 — SAME-DAY FIX (Self-Fix Safely Today): Daisy-chained power strips (plugging one surge strip into another), loose throw rug or electrical cord crossing a walking/wheelchair path, heavy boxes stacked loosely above head height, kitchen chemicals stored right next to food.\n• Priority 3 — SCHEDULE / REPORT TO BUILDING: Flickering exterior walkway light, wobbly hallway handrail, cracked entryway threshold strip (document and report in writing to landlord/housing coordinator).",
    teach:
      "Walking through your own bedroom, kitchen, and hallway with a safety checklist turns invisible everyday clutter into clear, solvable priorities. Not every hazard carries the same urgency—so ranking findings into Priority 1 (immediate life/fire/exit safety), Priority 2 (same-day self-fixes like trip cords or daisy-chained power strips), and Priority 3 (building repairs to report to management) keeps you from spending twenty minutes straightening bookshelves while a blocked exit door or silent smoke detector goes untouched. Pay special attention to clear 36-inch egress paths for walking or mobility devices, cords never tucked underneath rugs where hidden heat builds up, and working test buttons on smoke and CO detectors.",
    guided: {
      prompt:
        "During a walkthrough of his new studio apartment, Owen finds four issues at once: (A) stacked moving boxes completely blocking the back exit door, (B) a loose exterior porch bulb, (C) a dusty bookshelf, and (D) cleaning spray sitting beside cereal boxes. Using the Priority Scale, which item must Owen clear FIRST?",
      choices: [
        "Clear the stacked moving boxes blocking the back exit door immediately (Priority 1 life safety)",
        "Dust the bookshelf first so the living area looks tidy before handling anything else",
        "Wait until the landlord replaces the exterior porch bulb before moving any boxes inside",
      ],
      correct: 0,
      hint: "Compare all four issues against Priority 1 — Immediate Life Safety on the scorecard.",
    },
    practice: {
      prompt:
        "On her walkthrough, Priya notices a space heater plugged into a power strip that is plugged into a second extension cord tucked underneath her bedroom rug. Why does this setup combine two serious fire hazards?",
      choices: [
        "Because space heaters only operate safely when placed directly on top of a wool rug",
        "Because power strips use twice as much water when plugged into bedroom outlets",
        "Because daisy-chained cords overload circuits and trapping a cord under a rug crushes insulation and traps dangerous heat",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each walkthrough finding to its correct priority level and owner on the Home-Safety Walkthrough Priority Scale.",
      pairs: [
        ["Smoke detector makes zero sound when test button is pressed", "Priority 1 — Replace battery or report urgently now"],
        ["Phone charger cord stretched diagonally across doorway path", "Priority 2 — Reroute along wall cleanly today"],
        ["Dish towel resting two inches from gas stove grate", "Priority 1 — Move flammable cloth away immediately"],
        ["Loose railing screws along shared exterior apartment stairs", "Priority 3 — Document and report in writing to landlord"],
      ],
    },
    check: {
      prompt:
        "Why should a home-safety walkthrough explicitly check that hallways and doorways stay clear of narrow pinch points—even if you can personally step sideways over a shoe pile?",
      choices: [
        "Because lease rules ban owning more than two pairs of athletic shoes in any shared apartment",
        "Because in dark smoke, rushed evacuation, or mobility-device use, even small floor clutter causes falls and blocks emergency exits",
        "Because utility inspectors shut off apartment electricity whenever shoes sit near a closet",
      ],
      correct: 1,
    },
    reteach:
      "Walk your living space in one clockwise loop using three priority filters: Red / Priority 1 (Exits completely clear, smoke & CO alarms working, zero frayed/under-rug cords or stove-side flammables — fix right now); Yellow / Priority 2 (Trip cords, overloaded power strips, high heavy clutter, misplaced chemicals — fix today); Blue / Priority 3 (Hallway rails, porch lights, building fixtures — photograph and report in writing to landlord).",
    transfer: {
      setting: "Shared dorm & accessible suite check",
      prompt:
        "Before a semester safety check in a suite shared with a wheelchair user, Sam spots a backpack and surge strip sitting across the 36-inch hallway leading to the door, plus a flickering outdoor lamp outside the entry. Which split separates Sam's immediate fix from the building report?",
      choices: [
        "Clear the backpack and reroute the surge strip out of the 36-inch egress path immediately, and file a written ticket with housing for the flickering outdoor lamp",
        "Wait for campus maintenance to move Sam's backpack and climb a wet metal ladder to rewire the outdoor lamp himself",
        "Leave the surge strip across the hallway because his roommate can just ask for help pushing around it each evening",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Completing her own apartment walkthrough, Nadia lists four items: (1) Frayed toaster cord exposing copper wire; (2) Two-foot stack of winter coats on a chair in the corner; (3) Missing hallway CO alarm required by city code; (4) Kitchen sponge sitting beside the sink. Which items require Priority 1 immediate action or urgent landlord reporting?",
      choices: [
        "Items 2 and 4 because winter coats on a chair and a kitchen sponge pose immediate fire and gas threats",
        "Item 2 alone because straightening corner coats is the fastest walkthrough item to check off",
        "Items 1 and 3—unplug and stop using the frayed toaster immediately and submit an urgent written/phone request to the landlord for the missing CO alarm",
      ],
      correct: 2,
      rubric: {
        what: "conducting a home-safety walkthrough, prioritizing life-safety hazards, fixing manageable risks, and reporting building hazards",
        notYet:
          "Focuses on minor neatness while overlooking blocked exits, frayed/under-rug cords, missing detectors, or overloaded power strips.",
        partly:
          "Identifies obvious floor clutter or fire risks accurately, needing a prompt to rank life-safety items first or route building defects to management.",
        yes: "Systematically identifies hazards across exits, electrical cords, detectors, and surfaces, prioritizes Priority 1 fixes immediately, and reports building hazards in writing.",
      },
    },
  },

  "aivo.life.12.independent-living-safety-plan": {
    materials:
      "personal independent-living safety plan binder, visitor-verification checklist, lock-and-key routine card, and emergency contact tree",
    stimulus:
      "Personal Independent-Living Safety Plan — Core Safeguards & Change Triggers\n• Locks & Key Control: Lock deadbolt immediately upon entering AND before bed; verify ground-floor windows latched at night; NEVER hide spare keys under doormats/planters—leave one verified spare with a trusted contact or secure coded lockbox.\n• Visitor Verification Protocol: Use peephole, intercom, or door camera BEFORE unlocking; NEVER open for an unexpected 'utility worker' or 'maintenance' visitor without calling the official property office or utility number you already have on file.\n• Routine & Change Plan: Share weekly roommate/guest ground rules in writing; keep charged phone, flashlight, emergency contacts, and medical/AAC info card in a consistent bedside/entry spot.\n• When Something Changes (Trigger -> Action):\n  – Lost key -> Contact trusted spare-key holder & ask landlord about rekeying lock if key had address attached.\n  – Unexpected visitor refuses to leave -> Keep deadbolt locked, tell them through closed door/intercom to leave, call building security or 911 (voice/text-to-911).",
    teach:
      "Moving toward living on your own or with roommates means translating general safety advice into specific routines you actually follow every day—and knowing in advance how you will respond when something unexpected interrupts that routine. Four interlocking habits form the backbone of an independent-living safety plan: consistent deadbolt and window locking, smart spare-key storage (with a trusted person, never under the welcome mat), strict door verification before unlocking for any unscheduled visitor, and clear emergency contact channels kept within easy reach. Connecting each safeguard to concrete 'if-this-changes' triggers—like losing a key or getting an unexpected knock claiming to be building maintenance—keeps your reactions calm and automatic.",
    guided: {
      prompt:
        "At 7:30 PM on a weekday, someone knocks on Tariq's apartment door wearing a plain jacket and says, 'Landlord sent me to inspect your kitchen pipes right now—open up.' Tariq received zero advance maintenance notice. Using the Visitor Verification Protocol, what should Tariq do?",
      choices: [
        "Unlock the deadbolt right away so the visitor does not get annoyed waiting in the hallway",
        "Keep the deadbolt locked, check via peephole/intercom, and call the official landlord phone number on file to verify before ever opening the door",
        "Crack the door open a few inches without a chain and ask the stranger to write down his first name on a napkin",
      ],
      correct: 1,
      hint: "Look at the Visitor Verification Protocol—who should confirm an unexpected maintenance claim before you unlock?",
    },
    practice: {
      prompt:
        "Setting up her first apartment, Chloe worries about locking herself out and thinks about taping a spare key underneath the front hallway doormat. Why does the Safety Plan recommend a different spare-key setup?",
      choices: [
        "Doormats and planters are the very first places intruders check, so leaving a spare with a trusted nearby contact or coded lockbox stays far safer",
        "Apartment keys stop fitting deadbolts properly whenever they rest on cold concrete hallways overnight",
        "Landlords automatically cancel leases whenever tenants keep a spare key with a trusted family member",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each independent-living change trigger to the concrete safety action that resolves it.",
      pairs: [
        ["Dropped apartment key ring near the lobby mailbox with unit tag attached", "Alert landlord right away and request lock rekeying"],
        ["Unexpected person knocks claiming to check internet wires without notice", "Keep door locked and verify directly with official office"],
        ["Someone outside refuses to leave after being told through closed door", "Keep deadbolt locked and call or text 911 / security"],
        ["Roommate invites an overnight guest without prior notice", "Review agreed written guest rules and reinforce lock/notice boundaries"],
      ],
    },
    check: {
      prompt:
        "Why does an independent-living safety plan connect locks, visitors, and contacts to specific 'what-if' change triggers rather than stopping at a simple list of phone numbers?",
      choices: [
        "Because city police departments require renters to submit a twenty-page safety essay before moving in",
        "Because having a phone number list means you never need to lock ground-floor windows or apartment doors",
        "Because deciding your response ahead of time removes hesitation when an unexpected knock, lost key, or guest issue occurs",
      ],
      correct: 2,
    },
    reteach:
      "Build your personal independent-living safety plan around four linked anchors: Locks (deadbolt on entry and sleep, no under-mat spare keys), Visitors (verify unexpected knocks through a locked door by calling official numbers you already hold), Contacts & Tools (trusted backup, landlord, and 911/text-to-911 plus AAC/medical info ready by the bed or entry), and Change Triggers (exact action for a lost key, unexpected visitor, or roommate-guest change).",
    transfer: {
      setting: "Supported independent studio apartment",
      prompt:
        "While unpacking groceries, Marcus accidentally drops his apartment key in the bus-stop snowbank on a keychain stamped with his building name and apartment number. He cannot find it after searching. Following his Change Plan, what is the smartest move?",
      choices: [
        "Ignore the lost key forever and keep using his spare key since nobody probably walked past that bus stop",
        "Use his trusted contact's spare key to get inside safely, then notify his landlord right away to rekey the lock because the key carried his address",
        "Leave his apartment door unlocked all week so he does not risk misplacing the spare key too",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Elena lives in a first-floor apartment and uses live-captioned phone calls and text-to-911. One evening an unscheduled stranger knocks loudly claiming to deliver a 'free neighborhood security upgrade' and refuses to step away when Elena says 'No thank you' through the intercom. Which sequence follows her independent-living safety plan?",
      choices: [
        "Keep the deadbolt and ground-floor windows locked, do not open the door, notify building security or text-to-911 with her address, and alert her trusted nearby contact",
        "Open the front door halfway to hand the person a flyer and politely walk him down to the street",
        "Turn off all lights silently and leave the back patio window unlocked as a quick escape route without contacting anyone",
      ],
      correct: 0,
      rubric: {
        what: "creating and applying a personal independent-living safety plan covering locks, key control, visitor verification, contacts, and change triggers",
        notYet:
          "Opens doors for unverified unexpected visitors, hides keys under mats, or omits concrete actions when keys or visitor situations change.",
        partly:
          "Sets solid daily lock and contact routines, needing a prompt to connect visitor verification or lost-key triggers to specific next steps.",
        yes: "Integrates lock routines, secure spare-key storage, closed-door visitor verification, accessible emergency contacts, and clear responses to unexpected changes.",
      },
    },
  },

  "aivo.life.12.independent-living-trial": {
    materials:
      "24-hour independent-living trial schedule, three-bucket debrief log (independent / tool-supported / human-support), and transition-plan update sheet",
    stimulus:
      "24-Hour Overnight Independent-Living Trial Debrief Log (Student Run-Through)\n• Block 1 — Evening Dinner & Kitchen Cleanup (5:30–7:00 PM): Cooked batch pasta using visual recipe card + stove timer -> Completed solo; visual timer prevented overcooking -> KEEP TOOL.\n• Block 2 — Evening Meds & Lockup Routine (9:30 PM): Used 7-day organizer + bedside phone checklist -> Completed solo smoothly -> KEEP TOOL.\n• Block 3 — Morning Wake-Up & Bus Catch (6:30–7:30 AM): Slept through first phone alarm after noisy hallway night -> Needed backup wake-up call from sister at 6:50 AM -> ADJUST (test vibrating alarm clock + earlier bedtime).\n• Block 4 — Unexpected Sink Drain Clog (8:00 PM): Unsure whether to pour drain chemical or call landlord -> Texted mentor who walked through safe hair-trap check -> ADD SKILL/REFERENCE (post Maintenance Guide inside cabinet).\n• Debrief Principle: A trial is NOT a pass/fail test—it is real-world data showing exactly which tools, skills, and human check-ins make independent living work for YOU.",
    teach:
      "Completing a planned day-long or overnight independent-living trial—whether in a school transition apartment, a relative's guest space, or running your household solo for 24 hours—gives you honest evidence no worksheet alone can provide. The goal of a trial is NOT proving you never need help; it is discovering exactly where you thrive solo, which low-tech or digital tools (like stove timers, pill organizers, or lockup checklists) quietly made things effortless, and where a tweak or human support actually mattered. Recording those observations right after the trial in three buckets—Independent, Tool-Supported, and Adjust/Human Support—turns one 24-hour experience into a smart, personalized support plan for graduation.",
    guided: {
      prompt:
        "Reviewing Blocks 1–4 on the 24-Hour Trial Debrief Log, what actionable conclusion should the student draw from sleeping through the first alarm in Block 3?",
      choices: [
        "Test a stronger access tool—such as a vibrating bed-shaker alarm and earlier lights-out—while keeping a backup check-in until reliable",
        "Conclude that living independently is impossible and cancel all future apartment-transition planning immediately",
        "Delete Block 3 from the debrief log so the transition team thinks every single morning routine worked with zero snags",
      ],
      correct: 0,
      hint: "Remember the Debrief Principle: treat a snag as actionable data for selecting the right tool or backup support.",
    },
    practice: {
      prompt:
        "Why does the debrief log separate 'Completed solo smoothly WITH visual recipe card & stove timer' (KEEP TOOL) instead of advising the student to throw away the timer next time?",
      choices: [
        "Because transition apartments charge a fine whenever residents cook pasta without a mentor standing beside the stove",
        "Because adults who live independently are forbidden from using checklists, calendars, or timers in their kitchens",
        "Because recognizing which tools genuinely make a routine effortless ensures you pack and keep those exact tools when moving out",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each independent-living trial outcome into the debrief category that guides next-step planning.",
      pairs: [
        ["Cooked dinner and cleaned up cleanly with visual recipe + stove timer", "Keep effective tool in move-out setup"],
        ["Completed evening meds and deadbolt check with bedside checklist", "Keep effective routine and checklist"],
        ["Slept past standard phone chime after loud night", "Upgrade tool (vibrating alarm) + retest"],
        ["Needed mentor text to handle surprise sink clog safely", "Add posted reference guide + practice skill"],
      ],
    },
    check: {
      prompt:
        "How does debriefing a 24-hour living trial honestly help you at your next transition or housing-support meeting?",
      choices: [
        "It forces your family to pay for 24-hour in-home staff even for routines you already handled independently",
        "It supplies concrete real-life proof of the exact tools you want to keep and the targeted supports you actually need",
        "It replaces the requirement to apply for an apartment lease or verify monthly utility budgets",
      ],
      correct: 1,
    },
    reteach:
      "Treat every day-long or overnight living trial like a scientist testing gear before a long trip. Right after the trial ends, sort each block into three simple lists: (1) Smooth solo—ready as is; (2) Smooth WITH a tool—write down that exact timer, checklist, or app so you keep it; and (3) Snag or needed help—name the concrete fix (a better alarm, a posted reference card, or scheduled drop-in human support) and test it on your next trial.",
    transfer: {
      setting: "Weekend family-away household run",
      prompt:
        "While her parents are away Saturday morning through Sunday evening, Hannah runs the household alone on a planned trial. Meals, laundry, and evening locks go smoothly with her phone alerts, yet she runs out of milk Sunday morning because she forgot to check fridge stock before shopping Saturday. What belongs in her debrief log?",
      choices: [
        "Keep her phone alerts for meals/locks and add a 3-minute 'fridge inventory check' step right before making her Saturday grocery list",
        "Decide she should never handle grocery shopping alone because forgetting milk invalidates the entire weekend",
        "Erase her meal and lock alerts too since one grocery oversight happened on Sunday morning",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "After a 24-hour transition-apartment trial, Kai's log shows: budget grocery trip solo with calculator app (smooth); dinner prep with microwave timer (smooth); evening sensory overload from unfamiliar hallway noises led to calling his peer mentor for a 10-minute grounding chat (helped calm down and sleep on time). What should Kai bring to his transition review?",
      choices: [
        "Report that zero supports were needed during the entire trial so nobody knows he called his mentor",
        "Highlight his independent shopping and meal tools to keep, add noise-filtering headphones/white-noise machine for hallway sound, and keep scheduled peer-mentor check-in access",
        "Cancel his independent-living goal because calling a peer mentor for ten minutes shows he cannot live outside his parents' home",
      ],
      correct: 1,
      rubric: {
        what: "reviewing a planned independent-living trial objectively to identify tools and human supports to keep, adjust, or add",
        notYet:
          "Treats a single trial snag as total defeat, hides snags from the debrief, or discards tools that actually made routines succeed.",
        partly:
          "Lists what went well and what felt hard during a trial, needing a prompt to translate snags into concrete tool upgrades or targeted supports.",
        yes: "Uses structured trial evidence to separate solo wins, effective tools to keep, and specific skill or human-support adjustments for future living.",
      },
    },
  },

  "aivo.life.12.judge-food-safety": {
    materials:
      "USDA date-label & storage-history chart, danger-zone temperature card (40°F–140°F), spoilage visual checklist, and keep-or-discard scenario cards",
    stimulus:
      "Keep-or-Discard Food Safety Guide (Storage History Beats 'Smell Test')\n• Crucial Fact: Dangerous foodborne bacteria (Salmonella, Listeria, E. coli) do NOT always cause a bad smell, off taste, or visible slime—food that looks and smells normal can STILL cause serious illness if its temperature/time history is unsafe.\n• The 2-Hour Danger Zone Rule (40°F–140°F): Perishable cooked or raw foods (meat, poultry, rice, pasta, dairy, cut melon/tomatoes) left at room temp >2 hours (or >1 hour at >=90°F) MUST BE DISCARDED—reheating does NOT destroy every heat-stable bacterial toxin.\n• Date-Label Meanings:\n  – 'Best if Used By' / 'Sell By': Peak flavor/quality indicator (unopened dry pantry items like pasta or canned beans kept cool and intact often remain safe past this date).\n  – 'Use By' / Cooked Leftover Clock: Eat cooked refrigerated leftovers within 3–4 days (at <=40°F); discard beyond 4 days.\n• Discard Immediately Signs: Bulging/leaking/deeply seam-dented cans, fuzzy mold on bread or soft cheese/yogurt, sour curdled milk, or unknown fridge mystery containers.",
    teach:
      "Deciding whether food is safe to keep or must go in the trash requires reading its STORAGE HISTORY—not trusting a quick sniff test. Many people assume that if leftover chicken or cooked rice looks and smells normal, reheating it piping hot makes it safe; in reality, dangerous bacteria and heat-stable toxins can grow silently when perishable food sits in the 40°F–140°F danger zone for more than two hours, or lingers in the fridge past four days. On the other hand, understanding date labels saves real grocery money: an unopened box of dry pasta or an intact can of black beans past a 'Best if Used By' quality date is usually still safe when stored cool and dry, whereas bulging cans, moldy bread, or temperature-abused leftovers always belong in the trash.",
    guided: {
      prompt:
        "After a 6:00 PM apartment dinner, Jordan accidentally leaves a covered bowl of cooked chicken-and-rice stir-fry sitting on the kitchen counter overnight until 8:00 AM. It looks normal and smells completely fine. Using the Keep-or-Discard Food Safety Guide, what must Jordan do?",
      choices: [
        "Microwave the bowl until steaming hot because high heat destroys all bacteria and every toxin created overnight",
        "Discard the stir-fry immediately because perishable chicken and rice sat in the danger zone far beyond 2 hours, even though it smells normal",
        "Taste one small forkful first to check whether the chicken tastes sour before deciding whether to pack it for lunch",
      ],
      correct: 1,
      hint: "Read Crucial Fact and The 2-Hour Danger Zone Rule in the guide—does normal smell or reheating override overnight counter storage?",
    },
    practice: {
      prompt:
        "Cleaning out a dry pantry cupboard, Nadia finds an unopened box of dry elbow macaroni whose label says 'Best if Used By' two weeks ago (box intact, zero bugs, zero moisture) AND a dented can of soup whose lid is visibly bulging outward. How should Nadia handle each item?",
      choices: [
        "Discard the dry macaroni right away and boil the bulging soup can thoroughly for dinner tonight",
        "Keep both items because neither package has opened itself inside the kitchen cupboard",
        "Keep the intact dry macaroni (quality date only) and discard the bulging soup can immediately without tasting",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each food storage history or visual clue to the accurate keep-or-discard decision.",
      pairs: [
        ["Cooked beef stew left on kitchen counter 5 hours overnight", "Discard—exceeded 2-hour danger zone despite normal smell"],
        ["Unopened dry oats stored cool, 10 days past 'Best if Used By'", "Safe to keep—quality label only, intact dry pantry food"],
        ["Refrigerated leftover curry labeled 'Cooked 7 days ago'", "Discard—past the 3–4 day cooked-leftover fridge window"],
        ["Loaf of sliced bread with one dime-sized green mold spot", "Discard entire loaf—mold threads spread unseen through soft bread"],
      ],
    },
    check: {
      prompt:
        "Why is pulling off one fuzzy moldy corner of a slice of soft bread or scooping mold off a cup of yogurt unsafe?",
      choices: [
        "Because invisible mold roots penetrate deeply into soft, porous, or moist foods far beyond the visible fuzzy spot",
        "Because removing mold from a container voids the grocery store's return warranty on stainless spoons",
        "Because soft bread automatically freezes into solid ice whenever a single mold spot appears",
      ],
      correct: 0,
    },
    reteach:
      "Settle any keep-or-discard question using three checks in order—History, Label, Look: (1) History first—did any perishable food sit out >2 hours (>1 hour in hot weather) or sit cooked in the fridge >4 days? If yes, toss it even if it smells delicious! (2) Label second—separate 'Best if Used By' quality dates on intact dry pantry staples from strict perishable safety windows. (3) Look third—toss bulging cans, soft moldy foods, or mystery undated containers immediately.",
    transfer: {
      setting: "Power-outage refrigerator audit",
      prompt:
        "A summer storm knocks out power to Mateo's apartment for 9 hours while he is at work; the fridge stayed shut, yet when power returns his fridge thermometer reads 54°F inside. On the shelf sit raw ground turkey, cooked pasta salad, and an unopened bottle of vinegar-based mustard. Which decision follows food-safety history?",
      choices: [
        "Cook the raw turkey right away and keep the pasta salad since the fridge door stayed closed during the outage",
        "Throw away every single item including the vinegar mustard and dry pantry crackers just in case",
        "Discard the raw turkey and cooked pasta salad (perishables held above 40°F for over 2 hours) while keeping the high-acid vinegar mustard",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Cleaning out a shared fridge on Sunday, Carlos finds an unlabeled container of cooked shrimp fried rice his roommate thinks was made 'maybe Monday or Tuesday' (5–6 days ago). The roommate sniffs it and says, 'Smells totally normal—just nuke it for three minutes!' How should Carlos explain the safe choice?",
      choices: [
        "Agree to eat it after microwaving for three minutes because smelling normal proves seafood rice is bacteria-free",
        "Explain that undated seafood and rice past 4 days can harbor harmful bacteria despite smelling normal, so discard it",
        "Freeze the six-day-old shrimp rice overnight because freezing resets the four-day safety clock back to day one",
      ],
      correct: 1,
      rubric: {
        what: "using storage history, temperature timelines, date-label meanings, and spoilage cues to settle keep-or-discard food decisions",
        notYet:
          "Relies on smelling/tasting normal to keep time-abused leftovers, reheats overnight counter food, or ignores bulging cans and soft-food mold.",
        partly:
          "Identifies obvious visible spoilage accurately, needing a prompt to apply the 2-hour/4-day history rules or separate 'Best By' quality dates.",
        yes: "Uses storage history, temperature limits, date-label distinctions, and spoilage signs accurately—explaining why normal-looking food may still require disposal.",
      },
    },
  },

  "aivo.life.12.maintain-work-portfolio": {
    materials:
      "tailored work-portfolio folder (digital + print), reference-permission checklist, certification-expiry tracker, and privacy-redaction guide",
    stimulus:
      "Career & Work Portfolio Audit — Tailoring Evidence for a Target Role\n• Core 4 Components (Keep Current Every 6 Months):\n  1. Targeted 1-Page Resume: Highlight skills/experience matching THIS specific role (e.g., medical-office filing vs. café prep), current phone/email, zero outdated middle-school items.\n  2. Verified Reference List (2–3 Adults): Name, title, relationship, current email/phone—ONLY listed after getting explicit permission AND giving them a heads-up before applications go out.\n  3. Active Certificates & Credentials: Food Handler card, CPR/First Aid, OSHA-10, Microsoft/IT badge—check expiration dates before attaching.\n  4. Permitted Work Samples / Evaluations: Written supervisor evaluation or anonymized project sample—REDACT any client names, student IDs, medical data, or proprietary workplace secrets before sharing.\n• Tailoring Rule: Pick ONLY the 3–4 items relevant to THIS employer rather than dumping an unedited 30-page binder onto their desk.",
    teach:
      "Maintaining an organized work portfolio—your resume, verified references, active certifications, and strong work evaluations—gives you concrete proof of what you can do whenever a job, internship, or trade program opens. Two habits separate a polished young-adult portfolio from a cluttered folder: tailoring and permission. Before applying for a specific role, curate only the current documents that fit that job, check that certifications have not expired, and confirm with every reference that they still agree to speak for you and know what role you are targeting. Just as critical is confidentiality: if you include a sample spreadsheet, graphic, or supervisor evaluation, ask permission first and redact any private customer, patient, or student details.",
    guided: {
      prompt:
        "Elena is applying for a front-desk medical clinic assistant role and reviews her portfolio: an up-to-date resume, a Food Handler card that expired eight months ago, a glowing library-internship evaluation, and a former teacher's phone number she has not spoken to in two years. Using the Portfolio Audit guide, what updates are needed before sharing?",
      choices: [
        "Include both the expired Food Handler card and the unconfirmed teacher number so her application folder looks thicker",
        "Remove the glowing library-internship evaluation because medical clinic managers ignore customer-service reliability",
        "Drop the expired food card, confirm permission and updated details with the teacher, and keep the library evaluation",
      ],
      correct: 2,
      hint: "Check Components 2 and 3 (verified permission + active relevant certificates) and the Tailoring Rule.",
    },
    practice: {
      prompt:
        "During his tech-support internship, Malik created a clean troubleshooting guide and wants to include a 1-page sample in his IT job portfolio—yet the original sheet displays real customer email addresses and office Wi-Fi passwords. What must Malik do before adding it?",
      choices: [
        "Ask his internship supervisor's permission to share the format and redact/replace all customer emails and Wi-Fi passwords with placeholder text",
        "Include the unedited sheet with real passwords so hiring managers can verify he worked at a genuine business",
        "Change only the font color on the sheet while leaving customer email addresses visible at the top",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each work-portfolio maintenance task to the exact professional purpose it serves.",
      pairs: [
        ["Ask each reference before listing them and share the target job title", "Ensures willing, accurate, prepared recommendations"],
        ["Check expiration dates on CPR or Food Handler certificates", "Prevents submitting invalid credentials to hiring teams"],
        ["Remove client names and private records from a work sample", "Protects workplace confidentiality and privacy ethics"],
        ["Select only 3–4 role-relevant artifacts from master folder", "Tailors evidence cleanly to the specific job opening"],
      ],
    },
    check: {
      prompt:
        "Why is calling or emailing a former supervisor BEFORE submitting their name as a reference better than surprising them with an unexpected phone call from a hiring manager?",
      choices: [
        "Because employers legally require every reference to sign a notarized contract before calling",
        "Because confirming permission verifies current contact info and lets the reference recall concrete examples that match the role",
        "Because once someone agrees to serve as a reference, they are required to offer you a raise at your new job",
      ],
      correct: 1,
    },
    reteach:
      "Keep TWO levels of your work portfolio: a private Master Archive (every resume draft, evaluation, certificate, and permission note stored safely at home) and a tailored Sharing Packet built fresh for each application. Before sending any Sharing Packet, run a four-point check: Current (no expired cards or old contact info), Relevant (matches this specific role), Permitted (references and supervisor samples explicitly approved), and Redacted (zero private client or company data exposed).",
    transfer: {
      setting: "Summer youth-camp counselor interview",
      prompt:
        "Priya maintains a master work portfolio containing her OSHA-10 warehouse card, active Pediatric First Aid/CPR certificate, glowing after-school tutoring evaluation, and a sample math flyer she designed (showing real elementary students' full names and parent phone numbers). What should she place in her camp-counselor interview folder?",
      choices: [
        "Her OSHA-10 warehouse card alongside the unedited math flyer displaying elementary parents' real phone numbers",
        "Every single document from her master binder stapled together without reviewing relevance, expiration dates, or privacy",
        "Her tailored resume, active Pediatric CPR card, tutoring evaluation, and a redacted flyer with student info removed",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Two days before a graphic-production interview, Devon opens his digital work portfolio: his resume still lists his deactivated high-school email, his supervisor evaluation from last fall is current and approved, and he wants to add his former cafe manager as a reference without checking first. What three fixes get his portfolio ready?",
      choices: [
        "Switch his resume to a personal email, get permission and current info from the cafe manager, and keep the approved evaluation",
        "Keep the deactivated school email on the resume for historical consistency and list the cafe manager without calling first",
        "Skip bringing any portfolio items to the interview because graphic-production employers only inspect high-school transcripts",
      ],
      correct: 0,
      rubric: {
        what: "maintaining an up-to-date work portfolio, tailoring artifacts to a target role, confirming reference permission, and redacting private details",
        notYet:
          "Submits expired certificates, outdated contact info, unapproved references, or work samples exposing confidential client/company details.",
        partly:
          "Assembles current resume and evaluation documents accurately, needing a prompt to tailor selections, confirm reference permission, or redact private info.",
        yes: "Maintains current master records, curates role-relevant active artifacts, confirms reference and sample permissions, and redacts all confidential details.",
      },
    },
  },

  "aivo.life.12.manage-account-term": {
    materials:
      "monthly practice checking statement, personal transaction register, two-column bank reconciliation worksheet, and fraud-dispute guide",
    stimulus:
      "October Checking Account Reconciliation — Tracing Statement Differences\n• Bank Statement Ending Balance (Oct 31): $482.50 | Personal Register Ending Balance (Oct 31): $448.00 (Initial Gap: $34.50)\n• Items in Register NOT Yet Cleared on Bank Statement:\n  – (+) Deposit in Transit (Oct 31 tip/paycheck deposit): +$85.00\n  – (−) Outstanding Debit #1 (Oct 30 pharmacy purchase): −$34.50\n  – (−) Outstanding Debit #2 (Oct 31 transit pass reload): −$95.00\n  -> Adjusted Bank Balance = $482.50 + $85.00 − $34.50 − $95.00 = $438.00\n• Items on Bank Statement NOT Yet Recorded in Register:\n  – (−) Oct 31 Monthly Paper-Statement / Maintenance Fee: −$10.00\n  -> Adjusted Register Balance = $448.00 − $10.00 = $438.00 (RECONCILED — Exact Match!)\n• Fraud / Dispute Rule: If an unrecognized or unauthorized charge appears on your statement, NEVER erase or ignore it—report it immediately to the bank/credit union (Federal Reg E protects prompt reporting) and freeze/replace the card.",
    teach:
      "Managing a checking account across a full term means more than glancing at the big number on your banking app—because the app balance often hides pending purchases you already made, deposits still clearing, or quiet bank fees you never noticed. Reconciling your monthly statement against your own transaction register traces every single dollar of difference until both adjusted totals match to the exact penny. On the October reconciliation sheet, the bank statement reads $482.50—looking $44.50 higher than your true spendable cash of $438.00 only because a $34.50 pharmacy swipe and $95.00 transit reload have not cleared yet alongside an $85.00 deposit in transit and an unrecorded $10.00 bank fee. Checking line by line every month prevents surprise overdrafts, reveals avoidable fees, and spots unauthorized fraud charges immediately while federal consumer protections are strongest.",
    guided: {
      prompt:
        "Looking at the October Checking Account Reconciliation sheet, why would spending $470 on November 1—based solely on the $482.50 bank statement balance—cause an overdraft?",
      choices: [
        "Because credit unions automatically freeze any checking account whenever a monthly withdrawal rises above $400",
        "Because the pending $85.00 deposit in transit automatically deducts $85.00 from the bank statement balance",
        "Because after pending debits ($34.50 and $95.00) and the $85.00 deposit clear, only $438.00 is truly available—overdrawing $32.00",
      ],
      correct: 2,
      hint: "Compare the $482.50 raw statement figure against the $438.00 reconciled true balance.",
    },
    practice: {
      prompt:
        "During her October reconciliation, Chloe sees her register ends at $448.00 while the adjusted bank balance equals $438.00—a $10.00 difference. Scanning the bank statement line by line, she discovers a $10.00 paper-statement fee on October 31. What completes reconciliation AND prevents the fee next month?",
      choices: [
        "Ignore the $10.00 difference because ten dollars is small enough to leave unbalanced on a monthly register",
        "Deduct the $10.00 fee in her register to match at $438.00, then switch to free e-statements or a fee-free tier",
        "Add $10.00 onto the bank statement ending balance on paper so both columns display $448.00 without changes",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each monthly checking-statement reconciliation item to where it adjusts during balancing.",
      pairs: [
        ["Oct 31 paycheck deposit made after bank cutoff (in transit)", "Add to Bank Statement ending balance"],
        ["Oct 30 pharmacy debit not yet posted by bank", "Subtract from Bank Statement ending balance"],
        ["$10.00 monthly account fee printed on bank statement", "Subtract from Personal Register balance"],
        ["Unfamiliar $47.80 online charge you never authorized", "Contact bank promptly to dispute and secure card"],
      ],
    },
    check: {
      prompt:
        "Why must you trace the exact transaction causing a gap between your register and bank statement before calling the account 'balanced'?",
      choices: [
        "Because a gap could hide an unposted bill, a math typo, an avoidable fee, or unauthorized card fraud that worsens if left untraced",
        "Because banks close any checking account that takes longer than five minutes to review online",
        "Because every single transaction clears instantaneously within two seconds of swiping a debit card",
      ],
      correct: 0,
    },
    reteach:
      "Balance any monthly checking statement on a simple two-side scale: Left Side (Bank Statement) -> start with Statement Ending Balance, PLUS deposits in transit, MINUS outstanding debits/checks not yet cleared. Right Side (Your Register) -> start with Register Ending Balance, MINUS any bank/ATM fees on the statement, PLUS any interest earned. Keep tracing line by line until Left Side equals Right Side to the cent—and dispute any unrecognized charge with your bank right away.",
    transfer: {
      setting: "November credit-union statement check",
      prompt:
        "On November 30, Sam's bank statement ends at $316.25. On his register, a $64.00 deposit from Nov 30 is still in transit, and two debits ($42.75 groceries and $18.50 haircut) have not cleared yet. Sam's register reads $324.00, and the statement shows a $5.00 out-of-network ATM fee he forgot to write down. What reconciled balance matches both sides?",
      choices: [
        "$324.00 because ATM fees are refunded automatically at the end of every November",
        "$319.00 on both sides ($316.25 + $64.00 − $42.75 − $18.50 = $319.00; $324.00 − $5.00 = $319.00)",
        "$316.25 because outstanding grocery and haircut debits never affect real checking balances",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Reconciling her December statement, Amara matches every deposit, grocery debit, and bill cleanly—except for ONE $47.80 charge from an out-of-state electronics website she has never visited or authorized. What is the right action?",
      choices: [
        "Subtract $47.80 in her personal register as 'miscellaneous' and move on so the two columns match",
        "Wait three months until spring break to see whether the unfamiliar website sends a refund automatically",
        "Flag the $47.80 transaction immediately, call the official number on the back of her debit card to file a fraud dispute, and lock/replace the compromised card",
      ],
      correct: 2,
      rubric: {
        what: "reconciling a monthly checking statement against a personal register, tracing every difference, and acting on fees or unauthorized charges",
        notYet:
          "Treats raw bank-app balance as exact available cash without pending items, leaves statement gaps untraced, or ignores unauthorized charges.",
        partly:
          "Computes basic additions/subtractions on one side, needing support to classify deposits in transit, outstanding debits, and unrecorded fees simultaneously.",
        yes: "Reconciles both bank and register columns to the penny, explains every variance, eliminates avoidable fees, and reports unauthorized transactions promptly.",
      },
    },
  },

  "aivo.life.12.manage-work-logistics": {
    materials:
      "posted weekly shift schedule, personal timecard log, official shift-swap/correction workflow card, and payroll-cutoff reminder",
    stimulus:
      "Weekly Work Schedule vs. Payroll Timecard Audit ($16.00/hr | Payroll Cutoff: Monday 10:00 AM)\n• Posted Schedule & Actual Shifts Worked:\n  – Mon: 3:30 PM – 7:30 PM (0 unpaid break) = 4.0 paid hrs\n  – Wed: 3:30 PM – 8:30 PM (minus 0.5 hr unpaid meal break) = 4.5 paid hrs\n  – Sat: 9:00 AM – 2:30 PM (minus 0.5 hr unpaid meal break) = 5.0 paid hrs\n  -> Total Verified Paid Hours Worked: 4.0 + 4.5 + 5.0 = 13.5 hrs ($216.00 gross)\n• Payroll Portal Summary (Sunday Night Check): Shows 9.0 hrs ($144.00 gross) — Wednesday's 4.5-hr shift shows 'Missing Out-Punch' (4.5 hrs / $72.00 short!).\n• Official Workplace Channels:\n  – Timecard Error: Submit correction ticket in payroll portal OR email shift manager BEFORE Monday 10:00 AM with exact date, clock-in, break, and clock-out times.\n  – Shift Change / Swap: Request via scheduling app or manager email >=7 days ahead; manager MUST approve before a swap counts.",
    teach:
      "Managing adult work logistics means reading your posted schedule carefully, tracking your own actual hours worked each week, and routing every correction or shift-swap request through your workplace's official channel. Checking your personal hours log against the payroll portal BEFORE the Monday morning cutoff catches honest system glitches—like a missed clock-out punch that quietly drops 4.5 hours ($72 gross) from your paycheck—while managers can still fix it cleanly before payday. The same rule governs schedule changes: trading a shift casually by text with a coworker without submitting it through the official scheduling app or getting manager approval leaves YOU on the hook for a no-show if the coworker forgets.",
    guided: {
      prompt:
        "Comparing the Posted Schedule against the Sunday-night Payroll Portal Summary ($16.00/hr), how many paid hours and gross dollars are missing, and what caused the mismatch?",
      choices: [
        "4.5 paid hours ($72.00 gross) are missing because Wednesday's clock-out punch failed to register in the portal",
        "0.5 paid hours ($8.00 gross) are missing because Saturday included a required unpaid meal break",
        "9.0 paid hours ($144.00 gross) are missing because Monday and Saturday shifts were deleted automatically",
      ],
      correct: 0,
      hint: "Subtract the 9.0 portal hours from the 13.5 actual paid hours worked and check Wednesday's note.",
    },
    practice: {
      prompt:
        "Noticing the Wednesday 'Missing Out-Punch' on Sunday at 7:00 PM ahead of Monday's 10:00 AM payroll cutoff, which follow-up gets the 4.5 hours corrected smoothly?",
      choices: [
        "Wait until next month to mention the missing hours casually in the break room after payday passes",
        "Stay quiet about the $72 shortage so the payroll coordinator does not have to edit a timecard",
        "Submit the official timecard-correction form (or email the shift manager) tonight listing Wednesday's exact start, 30-minute break, and 8:30 PM end times",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each workplace logistics situation to the official channel or action that handles it properly.",
      pairs: [
        ["Portal shows 9.0 hrs instead of 13.5 hrs worked before cutoff", "Submit dated timecard correction with exact shift times"],
        ["Need next Saturday off for a medical appointment", "Request change via scheduling app/manager >=7 days ahead"],
        ["Coworker offers by text to cover your Friday evening shift", "Log the swap in official app and wait for manager sign-off"],
        ["Keeping personal proof of worked shifts and breaks", "Record daily clock-in, break, and clock-out times in own log"],
      ],
    },
    check: {
      prompt:
        "Why does texting a coworker 'Can you take my Thursday shift?' without entering the swap into the scheduling app or emailing the manager create serious attendance risk?",
      choices: [
        "Because employers prohibit coworkers from exchanging phone numbers outside working hours",
        "Because until management approves the swap in the official system, the schedule still holds you responsible for the shift",
        "Because scheduling apps automatically pay both employees double wages whenever two workers text each other",
      ],
      correct: 1,
    },
    reteach:
      "Protect every paycheck and schedule with three weekly habits: (1) Log Your Own Hours (jot start, unpaid break, and end time after every shift); (2) Audit Before Cutoff (compare your log to the payroll portal every Sunday night and send exact timestamps through the official correction route immediately if a punch is missing); and (3) Route All Schedule Changes Officially (submit time-off requests early and wait for written manager approval on any shift swap).",
    transfer: {
      setting: "Hospital cafeteria scheduling app",
      prompt:
        "On Tuesday, Hannah needs to switch her shift ten days from now (next Friday 4:00–8:00 PM) so she can attend a college orientation. Her coworker Devon says verbally in the hallway, 'Sure, I'll take it!' What must Hannah do next?",
      choices: [
        "Enter the Friday swap with Devon inside the official cafeteria scheduling app and verify the manager marks it approved",
        "Skip entering anything in the app because Devon's hallway promise automatically updates payroll records",
        "Wait until next Friday at 3:45 PM to tell the cafeteria manager that Devon is working instead",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Working at $18.00/hr, Leo's own shift log shows Tue 4.0 hrs, Thu 5.0 hrs, and Sat 4.5 hrs (13.5 paid hours total = $243.00 gross). On Sunday evening before Monday's 9:00 AM cutoff, the timecard screen lists only 8.5 hours—omitting Thursday's 5.0-hour shift completely. Which action resolves the discrepancy professionally?",
      choices: [
        "Assume payroll software automatically restores missing shifts two weeks later without any written employee notice",
        "Clock in remotely on Sunday night for five extra hours so the weekly portal display adds up to 13.5 hours",
        "Submit an official written timecard correction tonight with Thursday's exact times to restore 5.0 hours ($90.00) before cutoff",
      ],
      correct: 2,
      rubric: {
        what: "tracking worked hours against schedules, catching timecard discrepancies before payroll cutoff, and routing shift requests through official channels",
        notYet:
          "Skips checking timecards against actual hours worked, makes unapproved informal shift trades, or waits past cutoff to report pay gaps.",
        partly:
          "Spots a missing hour total accurately, needing a prompt to supply exact timestamps before cutoff or secure manager approval on swaps.",
        yes: "Maintains an accurate personal hours log, reconciles timecards before payroll cutoffs with exact evidence, and submits all shift changes through official channels.",
      },
    },
  },

  "aivo.life.12.organize-digital-records": {
    materials:
      "digital-records folder blueprint, password-manager vault guide, 3-2-1 encrypted backup checklist, and practice restore-test log",
    stimulus:
      "Protected Digital Records & Backup Architecture (3-2-1 Model — Zero Exposed Secrets)\n• Folder Structure (Encrypted Cloud + Encrypted Offline Backup Drive):\n  – `01_Identity_Docs` (scans of State ID, insurance card, passport—NEVER stored in public/shared folders)\n  – `02_Health_And_Supports` (IEP/504 summary, accommodation letters, allergy/med list)\n  – `03_Education_And_Work` (transcripts, resume, certificates, evaluations)\n  – `04_Money_And_Housing` (lease PDF, paystubs, W-2s, practice tax returns)\n• Passwords & Secrets Separation: Store ALL logins in a reputable Password Manager locked by one strong memorized master passphrase + 2FA; keep ONE printed Emergency Recovery Sheet locked physically at home—NEVER store passwords in plain text files (`passwords.txt`) or unencrypted emails.\n• Backup & Restore Test Rule (3-2-1): Keep 3 copies across 2 media types (e.g., encrypted cloud + offline encrypted USB) with 1 off-device copy—AND test restoring ONE practice file every 6 months to verify the backup actually opens.",
    teach:
      "Storing copies of your state ID, lease, accommodation letter, transcripts, and tax forms digitally makes adult paperwork dramatically easier—until a laptop crashes, a phone gets stolen, or an unprotected folder exposes your identity online. A rock-solid digital records system rests on three habits: clean folder organization, strict separation between documents and passwords (passwords live inside an encrypted password manager, never in a plain-text file or email draft), and a tested 3-2-1 backup plan. Notice the final step most people overlook: a backup you have never tested restoring is only a wish. Practicing a calm restore of a single non-sensitive file once every six months proves you can actually recover vital records when hardware dies—without exposing any sign-in secrets.",
    guided: {
      prompt:
        "Setting up her graduation records folder, Amara scans her lease PDF and insurance card into encrypted cloud storage AND copies them onto an encrypted offline USB drive kept in her locked desk drawer, while saving her portal passwords inside a plain document called `my_passwords.docx` in the same folder. Using the Digital Records Architecture, what must Amara fix?",
      choices: [
        "Delete the offline USB drive copy because keeping more than one backup copy violates privacy rules",
        "Move all logins out of `my_passwords.docx` into an encrypted password manager with a master passphrase and delete the plain-text file",
        "Email `my_passwords.docx` to her personal inbox so she can search for passwords from library computers",
      ],
      correct: 1,
      hint: "Check the Passwords & Secrets Separation rule—where do passwords belong versus ordinary document scans?",
    },
    practice: {
      prompt:
        "Why does the 3-2-1 Backup Architecture instruct you to actually practice restoring ONE file from your backup every six months?",
      choices: [
        "To verify that your backup drive, cloud sign-in, and decryption passphrase genuinely work before a real device loss happens",
        "Because encrypted USB drives automatically erase all stored PDFs if nobody opens them every six months",
        "Because cloud storage companies charge triple rates unless users delete and re-upload every document twice a year",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each adult digital record to its safest storage location and naming/protection rule.",
      pairs: [
        ["Scanned health insurance card and State ID", "Encrypted `01_Identity_Docs` folder (never public)"],
        ["Bank, clinic, and college login credentials", "Encrypted password manager with unique passphrases"],
        ["2FA backup codes & password-manager emergency key", "Offline printed recovery sheet locked safely at home"],
        ["Current resume, certificates, and W-2 PDFs", "Encrypted cloud + offline encrypted USB tested for restore"],
      ],
    },
    check: {
      prompt:
        "During a practice restore test, Carlos unplugs his laptop from Wi-Fi and tries opening his encrypted USB backup of his `03_Education_And_Work` folder—only to realize he forgot the USB unlock passphrase. Why is discovering that during a practice drill valuable?",
      choices: [
        "Because it proves digital backups cannot work reliably and students should keep zero extra copies of vital records",
        "Because it shows he should email unencrypted scans of his State ID to several friends for safekeeping instead",
        "Because spotting a lost key while main files remain intact lets him rebuild the backup and save its key in his manager",
      ],
      correct: 2,
    },
    reteach:
      "Keep your adult digital records safe and retrievable with four clean rules: (1) Sort documents into four logical numbered folders (Identity, Health/Supports, Education/Work, Money/Housing); (2) Lock passwords strictly inside a password manager—zero plain-text password files or public links; (3) Follow 3-2-1 backups (main device + encrypted cloud + offline encrypted USB); and (4) Test restoring one practice file every six months so you know your backup opens smoothly when needed.",
    transfer: {
      setting: "Laptop crash before college registration",
      prompt:
        "Two days before fall registration, Sofia's laptop screen shatters and will not boot. She needs her accommodation letter and immunization PDF right away, and she previously maintained an encrypted cloud folder plus a password manager synced to her phone and an offline recovery kit at home. How can Sofia restore her documents securely?",
      choices: [
        "Ask a classmate to sign into her password manager from a public kiosk and save her ID scans onto the kiosk desktop",
        "Sign into her password manager and encrypted cloud on a trusted device using her 2FA/recovery kit, download only the two needed PDFs, and sign out cleanly",
        "Pay a repair shop employee her master password so the shop can upload her private identity folder to a public sharing link",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Auditing his digital records before moving out, Owen notices: (A) all his tax and lease PDFs sit ONLY on one aging laptop with zero backups; (B) his accommodation PDF is named `scan00492.pdf` in Downloads; (C) his logins are already stored inside a locked password manager. What two updates complete a secure, restorable system?",
      choices: [
        "Rename and sort PDFs clearly into encrypted folders (cloud + encrypted offline USB) and test restoring one file to confirm recovery works",
        "Export all logins from his password manager into a plain desktop spreadsheet so he can find everything in one file",
        "Share his entire Downloads folder via a public link so any computer on campus can download `scan00492.pdf`",
      ],
      correct: 0,
      rubric: {
        what: "organizing digital identity/life records, securing credentials in a password manager, maintaining encrypted backups, and verifying file restoration",
        notYet:
          "Stores passwords in plain text or shared links, keeps zero off-device backups, or leaves vital records unorganized and unrecoverable.",
        partly:
          "Organizes folders or uses a password manager accurately, needing a prompt to add off-device encrypted backups or test restoring a file.",
        yes: "Organizes records into clear encrypted folders, separates credentials into a password manager with offline recovery, maintains 3-2-1 backups, and tests restoration safely.",
      },
    },
  },

  "aivo.life.12.personal-community-directory": {
    materials:
      "personal community service directory (digital + offline print card), quarterly update-check checklist, and official contact-verification card",
    stimulus:
      "Personal Community Service Directory — Structure & Maintenance Log (Last Verified: Oct 1)\n• Entry 1 — Primary Clinic (Riverside Health): 410 Oak St | Mon–Fri 8a–6p, Sat 9a–1p | Phone: 555-0142 | Nurse Line: 555-0149 | Bus: Route 14 (Accessible Entry: East Ramp).\n• Entry 2 — Credit Union (Harbor CU): 88 Pine Ave | Mon–Fri 9a–5p | Lost Card 24/7: 555-0190 | Routing #: On file privately.\n• Entry 3 — Pharmacy (Westside Rx): 415 Oak St | Mon–Sat 8a–8p, Sun 10a–4p | Auto-refill line: 555-0166.\n• Entry 4 — Transit & Paratransit: Metro Customer Info 555-0188 | ADA Paratransit Booking (book 24 hr ahead, 6a–8p): 555-0189.\n• Maintenance Triggers (Update Immediately When): A clinic/store moves, seasonal or holiday hours shift, a phone number disconnects, or you switch providers—and keep ONE offline printed copy in case phone battery or cell service fails.",
    teach:
      "Having a personal community directory—your bank, clinic, pharmacy, grocery store, transit/paratransit office, and landlord all in one organized list—only saves you during a busy week or sudden setback if the information is CURRENT and REACHABLE even when your phone battery dies. Clinics move across town, pharmacies trim Sunday hours, and transit agencies update paratransit booking numbers—turning an unmaintained directory into a dead end right when you need help most. Recording exact address, operating hours, accessible entry or bus route, after-hours/lost-card lines, and a 'Last Verified' date—and syncing both your phone and one printed card whenever a service changes—turns your directory into a dependable adult tool.",
    guided: {
      prompt:
        "On Sunday at 1:30 PM, Devon checks his Personal Community Service Directory to pick up a refill at Westside Rx AND visit Harbor Credit Union to deposit cash. Using the Directory entries, what does checking the hours reveal before he boards the bus?",
      choices: [
        "Westside Rx is open Sundays 10a–4p for his refill, whereas Harbor CU is closed Sundays so he must use mobile/ATM or Monday",
        "Both Westside Rx and Harbor Credit Union stay open for in-person counter visits until 8:00 PM every Sunday evening",
        "Neither Westside Rx nor Harbor Credit Union allows in-person visits on weekends or weekdays without a mailed pass",
      ],
      correct: 0,
      hint: "Read the exact operating days and hours listed under Entry 2 and Entry 3.",
    },
    practice: {
      prompt:
        "In November, Riverside Health emails patients that the clinic is relocating from 410 Oak St to 920 Cedar Blvd with a new Route 22 bus stop, while its phone number stays 555-0142. What keeps Nadia's directory reliable?",
      choices: [
        "Leave 410 Oak St in her directory since the phone number stayed the same and she can ask directions later",
        "Update the address, Route 22 transit note, accessible entrance, and 'Last Verified' date on BOTH her phone directory and offline printed card",
        "Delete the clinic entry completely until the next time she feels sick and searches online from scratch",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each real-world service change or detail to the exact update needed in a personal community directory.",
      pairs: [
        ["Pharmacy shortens Sunday closing from 6:00 PM to 4:00 PM", "Revise hours line and 'Last Verified' date immediately"],
        ["Debit card disappears on a Saturday evening after branch closes", "Use saved 24/7 Lost Card line rather than daytime teller hours"],
        ["Phone screen breaks or cell service drops during a storm", "Rely on synced offline printed copy kept in wallet/home folder"],
        ["Clinic adds wheelchair ramp exclusively at East Entrance", "Add accessible-entry note alongside street address and bus line"],
      ],
    },
    check: {
      prompt:
        "Why does including an after-hours number (like the 24/7 Lost Card line or Clinic Nurse Advice Line) alongside daytime business hours make a directory far more useful in real life?",
      choices: [
        "Because daytime reception desks refuse to answer calls from adults under age 25",
        "Because banks and clinics forbid customers from saving standard street addresses on their phones",
        "Because lost cards and sudden health questions frequently happen evenings or weekends when regular front desks are closed",
      ],
      correct: 2,
    },
    reteach:
      "Treat your community directory like a living map, not a one-time school worksheet. Give every key place five crisp fields: Official Name & Address, Current Hours, Direct + After-Hours Phone/Portal, Accessible Transit/Entry Note, and Last Verified Date. Keep one copy on your phone and one printed card offline—and whenever a place moves, changes hours, or sends an update notice, edit both copies right away.",
    transfer: {
      setting: "Post-move neighborhood reset",
      prompt:
        "After moving into a shared apartment on the east side of town, Marcus still has his old west-side grocery store, pharmacy, and bus lines saved in his directory. Before his first busy workweek starts, what update makes his directory actionable?",
      choices: [
        "Verify his new east-side pharmacy, clinic, grocery, and accessible transit stops officially, update entries, and print a fresh card",
        "Keep all old west-side listings unchanged and take a two-hour cross-town bus ride every time he needs milk or a refill",
        "Delete his entire community directory and plan to look up every clinic, credit union, and transit number solely from memory",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Trying to call his pharmacy from his directory on a Friday afternoon, Kai hears 'This number has been disconnected.' He checks the pharmacy's official website, finds the newly merged branch phone number and updated Saturday closing time (5:00 PM instead of 8:00 PM). What completes directory maintenance thoroughly?",
      choices: [
        "Call the new number once today without changing his directory so he does not have to edit his printed card",
        "Save the verified new phone number, updated Saturday 5:00 PM hours, and today's verification date in both his digital directory and offline printed backup",
        "Copy a random phone number from an unverified neighborhood review comment without checking the official branch site",
      ],
      correct: 1,
      rubric: {
        what: "building, verifying, and updating a personal community service directory across digital and offline formats after real-world changes",
        notYet:
          "Leaves outdated addresses, hours, or disconnected numbers unedited, omits after-hours/access notes, or relies solely on memory.",
        partly:
          "Compiles basic names and phone numbers accurately, needing a prompt to include hours, access/transit notes, offline backup, or post-change updates.",
        yes: "Maintains a verified, accessible digital and offline directory with hours, after-hours lines, and transit notes, updating promptly whenever services change.",
      },
    },
  },

  "aivo.life.12.practice-tax-return": {
    materials:
      "practice Form W-2 wage statement, practice Form 1040 & tax-year instructions excerpt, line-trace checklist, and calculator",
    stimulus:
      "Practice Wage Statement (Form W-2) & Form 1040 Instructions — Practice Tax Year (Single Filer, One W-2)\n• Practice Form W-2 (Harbor Books LLC):\n  – Box 1 (Wages, tips, other compensation): $18,600.00\n  – Box 2 (Federal income tax withheld): $640.00\n  – Box 4 (Social Security tax withheld): $1,153.20 | Box 6 (Medicare tax withheld): $269.70\n• Practice Form 1040 Instructions (Use EXACT Tax-Year Instructions Only):\n  – Line 1a: Enter Box 1 from Form W-2 ($18,600).\n  – Line 12 (Standard Deduction — Single, Practice Tax Year): Enter $14,600.\n  – Line 15 (Taxable Income): Subtract Line 12 from Line 11; if zero or less, enter $0 -> $18,600 − $14,600 = $4,000.\n  – Line 16 (Federal Tax — 10% bracket on taxable income up to $11,600): 10% × $4,000 = $400.\n  – Line 25a (Federal income tax withheld): Enter ONLY Box 2 from Form W-2 ($640) — NEVER enter Box 4 or Box 6 FICA taxes.\n  – Line 34 (Refund / Overpaid): If Line 25a > Line 16 -> $640 − $400 = $240 Refund.\n  – Line 37 (Amount You Owe): If Line 16 > Line 25a -> Line 16 − Line 25a.",
    teach:
      "Filing a basic federal income tax return as a single young adult with one W-2 looks intimidating until you realize every single number traces directly back to a specific box on your W-2 and one line of the official tax-year Form 1040 instructions. Your W-2 Box 1 wages flow onto Line 1a; subtracting that exact tax year's Standard Deduction (Line 12) leaves your Taxable Income (Line 15)—which stops at $0 and never goes negative. Applying the tax table gives your actual federal tax owed (Line 16), which you compare strictly against Box 2 Federal Income Tax Withheld (Line 25a)—NEVER Box 4 Social Security or Box 6 Medicare taxes. If your employer withheld more in Box 2 than you owe on Line 16, you get the exact difference back as a refund; if they withheld less, you owe the difference.",
    guided: {
      prompt:
        "Tracing the Practice Form W-2 ($18,600 Box 1; $640 Box 2) through the Practice Form 1040 Instructions ($14,600 Standard Deduction; 10% tax bracket), what are the exact entries for Line 15 (Taxable Income), Line 16 (Tax), and Line 34 (Refund)?",
      choices: [
        "Line 15 = $18,600, Line 16 = $1,860, and Amount Owed = $1,220 because single filers skip the standard deduction",
        "Line 15 = $4,000, Line 16 = $400, and Line 34 Refund = $240 ($640 Box 2 withheld minus $400 tax owed)",
        "Line 15 = $4,000, Line 16 = $400, and Line 34 Refund = $1,662.90 by adding Box 4 and Box 6 FICA withholdings",
      ],
      correct: 1,
      hint: "Subtract $14,600 from $18,600 for Line 15, take 10% for Line 16, and compare strictly against Box 2 ($640).",
    },
    practice: {
      prompt:
        "Using the same Practice Tax Year instructions ($14,600 Standard Deduction; 10% bracket), suppose Elena's W-2 shows Box 1 Wages = $20,200 and Box 2 Federal Tax Withheld = $490. Does Elena get a refund or owe tax—and how much?",
      choices: [
        "She gets a $490 full refund because Box 2 withholding is always mailed back to workers under age 25",
        "She gets a $70 refund because $560 minus $490 adds $70 to her federal tax refund",
        "She owes $70 on Line 37 (Taxable Income $20,200 − $14,600 = $5,600; 10% tax = $560; $560 − $490 withheld = $70 owed)",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each Form W-2 box or Form 1040 line to its exact role when tracing a single-filer return.",
      pairs: [
        ["W-2 Box 1 (Wages, tips, other compensation)", "Enters Form 1040 Line 1a as gross federal taxable wages"],
        ["Form 1040 Line 12 (Standard Deduction)", "Reduces gross income to Taxable Income (floored at $0)"],
        ["W-2 Box 2 (Federal income tax withheld)", "Enters Line 25a to credit taxes already paid via paychecks"],
        ["W-2 Box 4 & Box 6 (Social Security & Medicare)", "Payroll FICA taxes—do NOT enter on Form 1040 Line 25a"],
      ],
    },
    check: {
      prompt:
        "Why must a filer always read the Form 1040 instructions for the SPECIFIC tax year being filed rather than copying last year's standard deduction amount from an old worksheet?",
      choices: [
        "Because the IRS adjusts standard deduction amounts and tax-bracket thresholds for inflation nearly every tax year",
        "Because the IRS switches which W-2 box represents your employer's street address every single January",
        "Because single filers are only allowed to claim the standard deduction once every three calendar years",
      ],
      correct: 0,
    },
    reteach:
      "Trace every single-filer W-2 return down a five-step ladder: (1) Box 1 Wages -> Line 1a; (2) Subtract the CURRENT tax year's Standard Deduction (Line 12) -> Line 15 Taxable Income (enter $0 if wages are lower than the deduction); (3) Look up Line 16 Tax from that year's instructions; (4) Copy ONLY W-2 Box 2 onto Line 25a (leave Box 4/6 FICA out!); (5) Compare Line 25a vs. Line 16—more withheld = Refund, less withheld = Amount Owed.",
    transfer: {
      setting: "Part-time student seasonal W-2",
      prompt:
        "Working part-time during senior year, Priya receives one W-2 showing Box 1 Wages = $12,400 and Box 2 Federal Income Tax Withheld = $310 (plus FICA in Boxes 4 & 6). Following the Practice Tax Year instructions ($14,600 Standard Deduction), what is Priya's Taxable Income and Refund?",
      choices: [
        "Taxable Income = −$2,200, so the government sends her an extra $2,200 refund on top of Box 2",
        "Taxable Income = $12,400, so she owes $1,240 in federal tax minus $310 withheld ($930 owed)",
        "Taxable Income = $0 (since $12,400 < $14,600, floored at $0), Tax = $0, and her Refund = $310 (her full Box 2 federal withholding)",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Before submitting his practice return from the stimulus W-2 (Box 1 = $18,600; Box 2 = $640; Box 4 = $1,153.20; Box 6 = $269.70), Mateo checks Line 25a and sees he accidentally typed $1,153.20 (Box 4 Social Security tax) instead of $640 (Box 2). What happens when Mateo traces Line 25a back to the W-2 instructions?",
      choices: [
        "Keep $1,153.20 on Line 25a because entering a larger tax-withheld number automatically produces a bigger approved refund",
        "Correct Line 25a strictly to W-2 Box 2 ($640) because Box 4 Social Security tax cannot be claimed as federal income tax withholding—yielding the accurate $240 refund",
        "Delete Line 25a completely and write $0 so he pays the full $400 tax a second time",
      ],
      correct: 1,
      rubric: {
        what: "tracing W-2 boxes accurately onto a single-filer practice Form 1040 using the correct tax year's instructions",
        notYet:
          "Enters FICA taxes (Box 4/6) as federal income tax withheld, allows negative taxable income, or ignores tax-year standard deduction instructions.",
        partly:
          "Transfers Box 1 wages and subtracts the standard deduction accurately, needing a prompt to match Box 2 withholding or compute refund vs. balance owed.",
        yes: "Traces W-2 Box 1 and Box 2 accurately using exact tax-year instructions, floors taxable income at $0, excludes FICA from Line 25a, and verifies refund or tax owed.",
      },
    },
  },

  "aivo.life.12.run-week-household": {
    materials:
      "7-day household routine board (meals, laundry, cleaning), disruption-replan card, perishable-food priority checklist, and personal tracking app/whiteboard",
    stimulus:
      "Weekly Household Routine Tracker — Meals, Laundry & Cleaning (Baseline Plan vs. Wednesday Disruption)\n• Baseline 7-Day Plan:\n  – Sun: Grocery shop + batch-cook Mon–Wed dinners; wipe fridge.\n  – Mon: Quick kitchen reset (15 min) + take out trash.\n  – Tue: Laundry wash/dry/fold (work uniforms + everyday clothes).\n  – Wed: Midweek dinner cook (Thu–Fri meals) + bathroom wipe-down.\n  – Thu: Sweep/vacuum high-traffic floors + check pantry.\n  – Fri: Leftover clean-out dinner + fresh towel swap.\n  – Sat: Catch-up flex buffer (45 min) + plan next week.\n• Wednesday Disruption Event: Boss asks you to cover an urgent 5:00–9:00 PM shift (earning extra pay), wiping out your normal Wednesday cooking & bathroom block—AND fresh spinach/chicken in the fridge expires Thursday!",
    teach:
      "Running a full week of household routines—meals, laundry, and cleaning—is straightforward on a quiet calendar; the real adult skill is replanning calmly when one surprise shift, sick afternoon, or broken washer knocks a single day off schedule. Many people fall into an all-or-nothing trap: missing Wednesday's cooking and bathroom block feels like the week fell apart, so they abandon the whole tracker, order expensive takeout three nights straight, and let fresh groceries spoil. Using a built-in weekly flex slot, prioritizing time-sensitive perishables and required work uniforms first, and shifting lower-urgency cleaning by 24 to 48 hours keeps your household running smoothly with zero guilt and zero waste.",
    guided: {
      prompt:
        "Using the Weekly Household Routine Tracker, Wednesday's surprise 5:00–9:00 PM work shift wipes out your midweek cooking and bathroom block while fresh chicken and spinach expire Thursday. Which replan keeps meals, budget, and cleaning on track?",
      choices: [
        "Throw away the fresh chicken and spinach immediately and skip all laundry and cleaning until next Monday",
        "Stay up until 2:00 AM after the shift scrubbing the bathroom and vacuuming every room so Wednesday's list stays identical",
        "Cook or freeze the expiring chicken/spinach quickly Thursday afternoon (or Wednesday morning before work) and slide the bathroom wipe-down into Saturday's flex buffer",
      ],
      correct: 2,
      hint: "Protect time-sensitive perishable food first, and move flexible cleaning to the built-in Saturday flex slot.",
    },
    practice: {
      prompt:
        "On Tuesday evening, the apartment building's only washing machine displays an 'Out of Order until Thursday' sign, and Devon needs clean work shirts for Friday morning. How should Devon replan his weekly tracker?",
      choices: [
        "Move laundry from Tuesday to Thursday evening (or use a nearby laundromat Wednesday) and check that he has clean shirts set aside for Wednesday and Thursday shifts",
        "Cross laundry off his tracker for the next two weeks and wear unwashed food-prep uniforms on Friday",
        "Cancel his Thursday floor sweep AND stop cooking meals for the rest of the week because the washer broke",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each household task during a disrupted week to its smart replanning priority.",
      pairs: [
        ["Fresh chicken & spinach expiring tomorrow in fridge", "Priority 1 — Cook, eat, or freeze immediately to prevent waste"],
        ["Clean uniform needed for Friday morning shift", "Priority 1 — Reschedule wash ahead of Friday deadline"],
        ["Routine 15-minute bathroom sink & mirror wipe", "Flexible — Slide cleanly into Saturday flex buffer"],
        ["Saturday 45-minute open catch-up block on tracker", "Built-in shock absorber for midweek schedule shifts"],
      ],
    },
    check: {
      prompt:
        "Why does building ONE 45-minute flex/catch-up block into your 7-day household schedule prevent a single busy day from derailing the entire week?",
      choices: [
        "Because apartment leases legally require residents to leave Saturday afternoons completely unscheduled",
        "Because having a planned landing zone lets you shift a missed chore calmly instead of abandoning your system or losing sleep",
        "Because flex blocks automatically finish laundry and grocery shopping without human effort",
      ],
      correct: 1,
    },
    reteach:
      "When one household routine gets bumped midweek, never scrap the whole board—replan in three quick steps: (1) Protect Hard Deadlines First (perishable food about to spoil, clean uniform before tomorrow's shift, overflowing trash); (2) Swap or Condense (use a 15-minute quick meal or move the missed chore into your weekly flex block); and (3) Update Your Visual Tracker so the new plan—not the broken old one—guides the rest of the week.",
    transfer: {
      setting: "Midterm-week shared studio routine",
      prompt:
        "During senior-year finals week, Lucia catches a mild cold on Sunday afternoon and cannot complete her full 2-hour batch-cook and fridge wipe. She still needs easy meals Monday through Wednesday and clean clothes by Thursday. How should Lucia adjust her household week?",
      choices: [
        "Force herself to cook three complex hot recipes while exhausted Sunday night so she never changes her original plan",
        "Buy zero groceries and order $28 restaurant deliveries twice a day all week without tracking her food budget",
        "Use simple assemble meals (bagged salad, beans, microwave rice), rest Sunday, and slide the fridge wipe to Thursday",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Checking his whiteboard tracker Thursday evening, Sam sees Monday–Wednesday went smoothly, yet Thursday's bus breakdown got him home 75 minutes late—leaving no energy to both vacuum floors AND prep Friday's lunch before bed. Which replan sustains his weekly system realistically?",
      choices: [
        "Spend 10 minutes packing Friday's lunch now (hard morning deadline), move floor vacuuming to Saturday's built-in catch-up block, and mark the update on his whiteboard",
        "Skip packing Friday's lunch and stay up past midnight vacuuming so Thursday's original box gets checked",
        "Erase the entire weekly whiteboard because missing one Thursday chore means household tracking does not work for him",
      ],
      correct: 0,
      rubric: {
        what: "tracking a full week of household meals, laundry, and cleaning routines and replanning calmly after a disruption",
        notYet:
          "Abandons the entire weekly routine after one schedule snag, lets perishable food spoil, or sacrifices sleep to keep an outdated plan rigid.",
        partly:
          "Tracks baseline weekly routines accurately, needing a prompt to prioritize urgent deadlines (perishables/uniforms) when shifting disrupted tasks.",
        yes: "Maintains a weekly household tracking system and replans disruptions smoothly by protecting hard deadlines, simplifying when needed, and shifting flexible tasks into buffer blocks.",
      },
    },
  },

  "aivo.life.12.set-tech-boundaries": {
    materials:
      "three-context device Focus-mode configuration sheet (Sleep, Driving/Transit, Work/Class), notification-priority filter card, and accessibility-bypass checklist",
    stimulus:
      "Context-Matched Device Focus Profiles — Making Tech Match the Setting\n• Profile 1 — Sleep Mode (10:30 PM – 6:45 AM): Dim/grayscale screen, charge phone out of bed reach (or across room if safe), silence ALL social/gaming/promo alerts; ALLOW ONLY Emergency Bypass (designated family/trusted contacts, medical/CGM alarms, wake alarm).\n• Profile 2 — Driving / Active Transit Mode: Enable automatic 'Driving Focus' with auto-reply ('Driving—will reply when parked'); mount hands-free audio navigation ONLY; zero handheld texting, scrolling, or video viewing while driving or crossing intersections.\n• Profile 3 — Work / Class Focus Mode: Silence social media, shopping, and group-chat banners; ALLOW supervisor/work scheduling app, urgent family contact, AND all assistive-tech/AAC/captioning/medication-reminder tools.\n• Core Principle: Boundaries are NOT all-or-nothing 'airplane mode'—smart Focus filters block distractions while keeping genuine safety, medical, and accessibility alerts active.",
    teach:
      "Leaving every app free to buzz, flash, and banner-ping 24 hours a day turns your phone into a sleep thief at midnight, a safety hazard in traffic, and a professionalism trap at work. Yet turning your phone completely off is often unrealistic when you rely on medical alerts, emergency family contacts, transit updates, or AAC/captioning tools. Modern smartphones let you configure distinct Focus profiles for Sleep, Driving/Active Transit, and Work/Class—silencing social feeds, shopping promos, and noisy group chats automatically while keeping chosen emergency contacts, medical alarms, and assistive apps fully active. Configuring those rules once ahead of time protects your rest, safety, and job performance effortlessly.",
    guided: {
      prompt:
        "Reviewing the Context-Matched Device Focus Profiles, why is configuring a Sleep Focus mode with Emergency Bypass stronger than either leaving all notifications loud overnight OR powering the phone completely off?",
      choices: [
        "Because modern smartphone batteries overheat rapidly unless social-media notifications stay turned on every night",
        "Because Sleep Focus automatically replies to late-night group-chat memes with polite emojis while you rest",
        "Because Sleep Focus mutes social and promo pings for rest while letting emergency contacts and medical alarms ring through",
      ],
      correct: 2,
      hint: "Look closely at what Profile 1 silences versus what it explicitly allows via Emergency Bypass.",
    },
    practice: {
      prompt:
        "During his afternoon pharmacy-tech shift, Tariq wants zero TikTok, shopping, or friend-meme notifications popping up on his screen, yet he MUST still receive his medication-reminder alert and his supervisor's shift-messaging app. Which Work Focus configuration fits?",
      choices: [
        "Leave every single notification turned on at full volume so he never accidentally misses his supervisor",
        "Configure Work Focus to silence social/shopping/group-chat apps while explicitly whitelisting his medication reminder, supervisor app, and emergency contact",
        "Switch on Airplane Mode during every shift so neither social apps nor his supervisor can reach him",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each real-world setting to the device boundary configuration that fits safely and practically.",
      pairs: [
        ["10:30 PM – 6:45 AM overnight rest", "Sleep Focus: silence social/promo pings; allow emergency/medical bypass"],
        ["Behind the wheel or crossing busy streets", "Driving Focus: auto-reply active, hands-free audio only, zero scrolling"],
        ["On the clock at a job or during college lab", "Work Focus: pause social apps; allow work alerts & assistive tools"],
        ["Continuous glucose monitor or AAC app alert", "Keep permanently exempted across every Focus profile"],
      ],
    },
    check: {
      prompt:
        "Why does the Driving / Active Transit profile apply even when a commuter does NOT drive a car—such as walking, rolling in a power wheelchair, or boarding a city bus?",
      choices: [
        "Because staring down at scrolling feeds or wearing noise-blocking audio while crossing intersections causes severe distraction injuries",
        "Because city bus drivers confiscate phones from passengers who check live transit arrival times at stops",
        "Because smartphones lose GPS accuracy permanently whenever a pedestrian opens a text message outdoors",
      ],
      correct: 0,
    },
    reteach:
      "Configure your device in three tailored profiles instead of relying on willpower in the moment: Sleep Mode (quiet screen + emergency/medical bypass only), Driving & Transit Mode (auto-reply + hands-free navigation + eyes up at crossings), and Work/Class Mode (social/gaming silenced + supervisor, emergency, and assistive-tech apps allowed). Test each profile once after setting it up to verify your vital alarms still break through cleanly.",
    transfer: {
      setting: "Evening driving & teen work shift",
      prompt:
        "Maya just earned her driver's license and notices her phone buzzing continuously with group-chat texts on the passenger seat during her drive home from work, tempting her to glance down at red lights. Which configuration eliminates the temptation safely?",
      choices: [
        "Hold the phone on top of the steering wheel so she can read texts quickly while keeping one eye ahead",
        "Turn on automatic Driving Focus (silencing banners and sending an auto-reply until parked) and mount hands-free audio directions only",
        "Turn off her car radio and read only messages shorter than five words while stopped at intersections",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Kai uses an AAC communication app and a timed seizure-medication alert on his tablet/phone, and he starts a quiet library internship next Monday. He wants to block gaming and social-media distractions during work hours AND overnight without ever blocking his AAC or medication alarms. Which setup fulfills both needs?",
      choices: [
        "Uninstall his timed seizure-medication alert app so his devices stay completely silent inside the quiet library",
        "Leave every gaming and social alert active on vibrate because Focus schedules disable AAC software automatically",
        "Set separate Work and Sleep Focus schedules muting social/gaming apps while keeping medication, AAC, and emergency alerts allowed",
      ],
      correct: 2,
      rubric: {
        what: "configuring distinct device boundaries and notification filters for sleep, driving/transit, and work while preserving safety and accessibility alerts",
        notYet:
          "Leaves distracting notifications unrestricted across sleep/driving/work, reads messages while driving, or blocks critical medical/AAC alerts blindly.",
        partly:
          "Silences general notifications during one setting, needing a prompt to configure separate Focus profiles or preserve emergency/assistive-tech bypasses.",
        yes: "Configures tailored Sleep, Driving/Transit, and Work Focus profiles that block distractions reliably while keeping emergency, medical, and assistive alerts active.",
      },
    },
  },

  "aivo.life.12.state-goals-meeting": {
    materials:
      "three-domain post-school goal template (Living, Learning, Work), measurable-goal checklist, AAC/visual goal cards, and IEP transition-page review sheet",
    stimulus:
      "Measurable Post-School Transition Goals — Three Required Areas (In Your Own Terms)\n• Area 1 — Independent Living Goal:\n  – Vague Draft: 'Live somewhere nice someday.'\n  – Clear Own-Terms Goal: 'Within 12 months of graduation, I will live in a shared transit-accessible apartment using a monthly take-home budget and weekly drop-in coaching for utility/lease check-ins.'\n• Area 2 — Education / Training (Learning) Goal:\n  – Vague Draft: 'Maybe take classes.'\n  – Clear Own-Terms Goal: 'Beginning Fall 2026, I will enroll in Harbor Community College's 1-year IT Support Certificate using Disability Services captioning and written rubrics.'\n• Area 3 — Employment (Work) Goal:\n  – Vague Draft: 'Get a job.'\n  – Clear Own-Terms Goal: 'After completing my certificate, I will work 20–30 hours/week as a junior IT help-desk technician using written ticket queues and VR job-coaching support during onboarding.'\n• Ownership Check: Every goal states (1) Timeline, (2) Concrete Action/Setting in YOUR words, and (3) Key Supports needed—and covers ALL THREE domains (Living, Learning, Work).",
    teach:
      "At your Grade 12 transition meeting, your post-school goals are not just polite ideas—they legally guide which services, agencies, and supports connect to you before graduation. Stating a clear, measurable goal in YOUR OWN terms across all three core areas—Living, Learning/Training, and Work—turns vague wishes like 'maybe take classes' or 'get a job' into concrete commitments your team can actually act on. Look at the three pieces inside each strong goal: a realistic timeline, a specific setting or outcome that reflects what YOU actually want, and the exact supports that will help you get there. Before signing off on your transition plan, read or listen to all three recorded goals to confirm none were left blank or rewritten into someone else's words.",
    guided: {
      prompt:
        "Comparing the Vague Drafts against the Clear Own-Terms Goals on the transition sheet, what makes the Area 2 Learning goal ('Beginning Fall 2026, I will enroll in Harbor Community College's 1-year IT Support Certificate using captioning and written rubrics') far more useful at a transition meeting?",
      choices: [
        "It specifies a real timeline, concrete program, and needed access supports so the team can tie exact applications and referrals directly to it",
        "It is longer than ten words, and transition plans reject any student goal shorter than twenty words",
        "It locks the student legally into IT Support forever with zero right to change careers later in adulthood",
      ],
      correct: 0,
      hint: "Check the three parts under Ownership Check: Timeline, Concrete Action/Setting, and Key Supports.",
    },
    practice: {
      prompt:
        "Reviewing his draft Grade 12 IEP transition page before the meeting, Owen sees specific goals written for Employment (automotive lube tech) and Training (trade-school certificate), yet the Independent Living line simply reads 'Not needed—lives with family.' Owen actually wants to manage his own transit, meals, and savings toward a roommate apartment within two years. What should Owen state at the meeting?",
      choices: [
        "Leave the Independent Living line marked 'Not needed' because living at home right after graduation prevents setting any living goal",
        "Delete his automotive work goal so the meeting stays focused only on apartment hunting",
        "State and record his own Independent Living goal covering independent transit, weekly meal/household routines, and saving toward a shared apartment",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each clearly stated post-school goal to the exact transition area it fulfills.",
      pairs: [
        ["'Within 1 year, share a transit-accessible apartment with a monthly net budget'", "Area 1 — Independent Living goal"],
        ["'Enroll Fall 2026 in a 9-month Certified Dental Assistant trade diploma'", "Area 2 — Education / Training (Learning) goal"],
        ["'Work 25 hrs/week in hospital records using digital checklists & VR onboarding'", "Area 3 — Employment (Work) goal"],
        ["'Review all three written goals aloud or via AAC to verify wording matches my choices'", "Student ownership verification check"],
      ],
    },
    check: {
      prompt:
        "If an adult team member drafts a transition goal using heavy clinical jargon that you do not recognize or agree with ('Client will demonstrate compliance with sheltered task benchmarks'), what is your right as the Grade 12 student?",
      choices: [
        "Accept the clinical jargon silently because only school specialists are allowed to choose goal wording",
        "Ask to rewrite the goal in clear, plain, first-person language that accurately reflects your real competitive-work and living choices",
        "Refuse to attend the transition meeting altogether so no goals get written for senior year",
      ],
      correct: 1,
    },
    reteach:
      "Walk into your senior transition meeting with a three-box card prepared in your own words (spoken, typed, or AAC): Box 1 LIVING ('Where and how do I want to live, budget, and get around?'), Box 2 LEARNING ('What college, trade, apprenticeship, or skill program comes next?'), and Box 3 WORK ('What kind of job and supports fit my strengths?'). Give each box a timeline, concrete setting, and support—then verify every single box appears accurately in the final meeting record.",
    transfer: {
      setting: "Senior IEP transition conference",
      prompt:
        "Nadia uses an AAC tablet and has prepared clear own-terms goals for Living (supported shared apartment with monthly budget) and Learning (community-college culinary certificate), yet she realizes five minutes before the meeting she only wrote 'Work somewhere fun' in the Work box. Which revision makes her Work goal concrete and actionable?",
      choices: [
        "'After my culinary certificate, I will work 20–25 hrs/week as a cafe prep cook using visual cards and VR job coaching'",
        "'After graduation next spring, I will try to have fun at whatever workplace someone picks out for me later on'",
        "'Leave the Employment box completely blank on the senior IEP until after finishing my culinary certificate next year'",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "At the close of his senior transition meeting, Marcus inspects the summary page: Living = 'Manage own bills, meals, and transit while saving for a shared apartment by 2027'; Learning = 'Complete 1-year HVAC apprenticeship coursework with audio manuals'; Work = 'Earn $19+/hr as an apprentice HVAC technician with checklist supports.' Why does this record satisfy Grade 12 transition goal standards?",
      choices: [
        "Because every goal promises Marcus will never ask a coworker, landlord, or mentor for help again",
        "Because all three goals were copied directly from a classmate's transition plan to save meeting time",
        "Because it records clear, measurable, own-terms goals across all three post-school areas (living, learning, and work) complete with timelines and supports",
      ],
      correct: 2,
      rubric: {
        what: "stating and recording measurable, own-terms post-school goals across living, learning, and work at a transition meeting",
        notYet:
          "Leaves one or more transition areas blank, uses vague wishes without timelines/settings, or accepts adult-written goals that clash with own choices.",
        partly:
          "States clear goals in one or two areas accurately, needing a prompt to make all three domains concrete or verify exact wording on the final record.",
        yes: "Articulates and records specific, measurable, own-terms goals with timelines and supports across all three areas—living, learning, and work.",
      },
    },
  },

  "aivo.life.12.use-ai-tools-carefully": {
    materials:
      "AI two-gate safety card (Input Privacy Gate + Output Verification Gate), redaction-before-prompting guide, and primary-source verification checklist",
    stimulus:
      "Two-Gate AI Tool Protocol — Checking What Goes IN and What Comes OUT\n• GATE 1 — INPUT PRIVACY (Before Typing or Uploading Anything):\n  – NEVER paste into public AI tools: Social Security Number, full legal name + DOB + home address, bank/portal passwords, private medical chart/IEP diagnostic files, or confidential employer/customer records.\n  – SAFE Redaction Move: Strip identifiers and use generic placeholders ('Draft a polite email from [Name] to [Supervisor] requesting written shift checklists').\n• GATE 2 — OUTPUT VERIFICATION (Before Trusting or Acting on Any AI Answer):\n  – Why Verify? AI language models predict plausible-sounding text and can confidently invent fake laws, outdated benefit income limits, nonexistent bus routes, or wrong medical doses ('hallucinations').\n  – Verify High-Stakes Claims Against Primary Sources: Benefits/taxes -> `.gov` (`ssa.gov`, `irs.gov`); Medical/dosing -> doctor/pharmacist/clinic portal; Lease/legal rights -> state housing guide or legal aid; Schedules/prices -> official transit or company site.",
    teach:
      "AI writing and research assistants can be genuinely useful young-adult tools—helping brainstorm interview questions, organize a study outline, or polish the tone of a landlord email—as long as you run every interaction through TWO strict gates: what goes IN and what comes OUT. At Gate 1 (Input Privacy), scrub every identifying secret before prompting: never paste your Social Security Number, full name with birthdate and home address, medical records, passwords, or confidential workplace files into a public chatbot—swap in harmless placeholders like `[Name]` or `[Clinic]`. At Gate 2 (Output Verification), remember that AI models generate fluent sentences even when inventing completely false laws, outdated tax figures, wrong medication guidance, or imaginary bus schedules—so always double-check any factual, financial, medical, or legal claim against an official primary source before relying on it.",
    guided: {
      prompt:
        "Chloe wants an AI writing assistant to help draft a polite email asking her landlord to fix a leaking radiator. She starts pasting her signed lease PDF—which shows her full legal name, apartment address, Social Security Number, and bank routing number—into a free public chatbot. Applying Gate 1 of the Two-Gate AI Tool Protocol, what should Chloe do instead?",
      choices: [
        "Upload the full signed lease PDF anyway because polite maintenance requests remove private numbers automatically",
        "Strip all identifiers and prompt with placeholders ('Report a leak to [Landlord] on [Date]'), adding real info privately later",
        "Paste only her Social Security Number and bank routing number while deleting the landlord's first and last name",
      ],
      correct: 1,
      hint: "Check Gate 1 (Input Privacy) for how to strip identifiers and use generic placeholders before prompting.",
    },
    practice: {
      prompt:
        "Asking an AI chatbot 'What is the exact 2026 SSI monthly earnings limit in my state and which bus route reaches the SSA office?', Mateo receives a smooth, confident answer citing a dollar figure and 'Route 44 Express.' Applying Gate 2, what must Mateo do before acting on that output?",
      choices: [
        "Verify the exact SSI rule directly on `ssa.gov` (or with a WIPA counselor) and confirm the actual bus route on the official city transit site",
        "Rely immediately on the chatbot's answer without checking because fluent numbers and bus route names prove live accuracy",
        "Ask the exact same chatbot 'Are you 100% sure?' and trust the output if it replies 'Yes, I am certain'",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each AI prompt or verification habit into Safe Practice versus Privacy or Accuracy Risk.",
      pairs: [
        ["Prompt using '[Student]' and '[Employer]' placeholders to polish email tone", "Safe Input Privacy practice"],
        ["Double-check AI tax or benefit limits directly on `irs.gov` or `ssa.gov`", "Safe Output Verification practice"],
        ["Paste full medical chart or IEP evaluation PDF into a public free chatbot", "High Input Privacy risk"],
        ["Follow an AI chatbot's medication dose change without asking a pharmacist", "High Output Accuracy risk"],
      ],
    },
    check: {
      prompt:
        "Why does asking an AI chatbot 'Are you sure that legal rule is true?' NOT count as reliable verification?",
      choices: [
        "Because chatbots lock users out permanently whenever a prompt ends with a question mark",
        "Because every state law changes every fifteen minutes, making official `.gov` websites inaccurate too",
        "Because the same model can repeat or apologize for a hallucinated claim without checking live authoritative primary records",
      ],
      correct: 2,
    },
    reteach:
      "Before clicking Send or trusting an answer from any AI tool, pause at two checkpoints: IN (Scrub Private Details — zero SSNs, passwords, full IDs, medical charts, or client records; use placeholders and fill real details offline) and OUT (Verify Claims Independently — treat AI as a drafting partner, never as your doctor, lawyer, tax code, or live transit tracker; confirm high-stakes facts straight from official `.gov`, clinic, or agency sources).",
    transfer: {
      setting: "Workplace customer-service drafting",
      prompt:
        "At her dental-office reception internship, Priya wants help phrasing a clear appointment-reminder text template. She thinks about pasting three real patients' full names, birthdates, and dental procedures into a public AI tool to generate customized reminders. Which move follows Gate 1 safely?",
      choices: [
        "Paste only the three patients' birthdates and dental procedures while deleting each patient's last name first",
        "Prompt a generic template ('Reminder for [Patient] on [Date] at [Time]'), keeping real records strictly in HIPAA software",
        "Upload the dental office's entire daily patient spreadsheet because the public chatbot formats reminders quickly",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Before signing his first apartment lease, Devon asks an AI chatbot to summarize tenant rights in his state. The chatbot writes a confident paragraph claiming 'Landlords in your state can never charge a security deposit and must pay all winter heating bills.' What demonstrates careful AI verification?",
      choices: [
        "Check his actual written lease terms and his state's official Attorney General / housing-rights `.gov` tenant guide rather than relying on the AI's unverified legal claim",
        "Refuse to pay the security deposit at lease signing and hand the landlord a printout of the AI chat as legal proof",
        "Upload photos of his State ID and signed lease into three more public chatbots to vote on which answer looks best",
      ],
      correct: 0,
      rubric: {
        what: "protecting private data before prompting AI tools and independently verifying AI claims against authoritative sources",
        notYet:
          "Pastes sensitive personal, medical, or workplace data into public AI tools, or acts on unverified AI legal, benefit, medical, or transit claims.",
        partly:
          "Redacts obvious secrets like passwords accurately, needing a prompt to strip combined identifiers or verify confident AI facts with official sources.",
        yes: "Applies both gates consistently—anonymizing all prompts to protect privacy and verifying any high-stakes AI claim against official primary sources.",
      },
    },
  },
};
