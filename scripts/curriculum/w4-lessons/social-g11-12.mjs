/**
 * Wave 4 Grades 11–12 Social-Emotional Learning lessons (`social-g11-12`, Harmony).
 *
 * Covers all 28 Grades 11–12 SEL standards (14 Grade 11 + 14 Grade 12) across
 * self-awareness, self-management, social awareness, relationship skills, and
 * responsible decision-making in `k12w2-sel-9-12`.
 *
 * CASEL, trauma-informed, and neurodiversity-affirming commitments:
 *   - A learner's own personal emotions, boundaries, and private reflections are
 *     NEVER graded as wrong. Scored checks assess strategy recognition, communication
 *     framing, equitable facilitation, disclosure control, ethical trade-offs, and
 *     scenario analysis using realistic third-person young-adult cases with shared
 *     reference artifacts (`stimulus`).
 *   - Spoken speech, AAC devices, writing/text, sign language, printed cards,
 *     switch access, and choosing to pause or pass on personal sharing are honored
 *     equally across every lesson and rubric.
 *   - Grounded in Grades 11–12 transition realities (workplaces, dual enrollment,
 *     post-secondary comparisons, leases, peer safety referral, civic participation,
 *     and independent routines) — zero childishness, zero clinical diagnosing, and
 *     zero timed or speed-scored wording.
 */

export const lessons = {
  // ===========================================================================
  // GRADE 11 SOCIAL-EMOTIONAL LEARNING (14 skills)
  // ===========================================================================

  "aivo.social.11.balance-weekly-schedule": {
    materials:
      "168-hour weekly capacity grid, color-coded commitment strips, recovery-block markers, and digital or AAC schedule planner",
    stimulus:
      "Weekly Capacity Audit — Elena's Spring Commitments (168 Hours Total)\n• Fixed Essentials (110 hr): High school + commute (40 hr), sleep target at 8 hr/night (56 hr), meals/hygiene/home upkeep (14 hr).\n• Current Commitments (30 hr): Homework & test prep (12 hr), pharmacy co-op shifts Tue/Thu 4–8 PM & Sat 9 AM–3 PM (14 hr), debate club Mon/Wed 3:30–5:30 PM (4 hr).\n• Protected Recovery (14 hr): Quiet decompression after school/shifts and unstructured Sunday afternoon.\n• Remaining Flex Buffer: 14 hr for family time, errands, and transit delays (Current Committed + Recovery = 154 hr).\n• New Offer Under Review: Weekend retail shift adding 16 hr/wk (would push total demand to 170 hr/wk).",
    teach:
      "Building a sustainable high-school week starts by treating sleep, meals, transit, and unstructured recovery time as real calendar commitments rather than leftovers. When students total only classes and shifts, an extra sixteen-hour weekend job looks tempting on paper until back-to-back fatigue erodes focus, mood, and attendance. Auditing all 168 hours in a week exposes hidden collisions before burnout starts: once fixed essentials, coursework, current shifts, and recovery blocks reach 154 hours, adding 16 more hours crosses the literal 168-hour ceiling. Reconciling commitments means protecting recovery windows first, then deciding whether to negotiate fewer hours, swap an existing activity, or decline a new obligation altogether.",
    guided: {
      prompt:
        "Elena wants extra savings for summer tuition and is weighing the 16-hour weekend retail offer shown in her Weekly Capacity Audit. If she accepts all 16 hours without dropping or reducing anything else, what does the audit show?",
      choices: [
        "Total weekly obligations plus rest hit 170 hours, squeezing out sleep or recovery",
        "She keeps a full 14-hour buffer each week once debate club shifts to Thursday evenings",
        "Her fixed essentials drop below 90 hours because weekend shifts offset weekday commuting",
      ],
      correct: 0,
      hint: "Add the 16-hour retail offer to Elena's current 154 hours of essentials, commitments, and recovery, then compare that sum to 168.",
    },
    practice: {
      prompt:
        "Dante works twelve hours a week at a neighborhood café, takes two dual-enrollment classes, and plays intramural soccer. By Thursday evening he feels depleted because every weeknight goes straight from class to shift to homework with no decompression gap. Which schedule adjustment best restores sustainability?",
      choices: [
        "Keep every shift and club practice intact while trimming nightly sleep from eight hours down to five",
        "Protect two 45-minute recovery windows on busy nights and trim one café shift",
        "Skip all weekday homework sessions and plan to complete every reading and assignment late Sunday night",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each scheduling move to the weekly balance function it serves in a realistic young-adult calendar.",
      pairs: [
        ["Blocking eight hours nightly for sleep before adding work shifts", "Protecting biological baseline"],
        ["Leaving thirty minutes unassigned between school dismissal and a shift", "Building transition buffer"],
        ["Declining a third club officer role during AP exam quarter", "Setting capacity boundaries"],
        ["Scheduling an unstructured Sunday afternoon with zero errands", "Preserving mental recovery"],
      ],
    },
    check: {
      prompt:
        "Why does Elena's audit list 14 hours of protected recovery separately from her 14-hour flex buffer for errands and delays?",
      choices: [
        "Because school district rules prohibit working juniors from running household errands on weekday evenings",
        "Because flex hours must be logged separately for unpaid volunteer projects or family obligations each month",
        "Because surprise delays and errands absorb unstructured rest unless rest has its own slot",
      ],
      correct: 2,
    },
    reteach:
      "Picture your week as a container that holds exactly 168 hours—never more. Start by placing the non-negotiable base stones inside: sleep, meals, personal care, classes, transit, and realistic study time. Next place protected decompression time so your brain and body actually reset between demands. Only after those blocks sit securely on the calendar can you measure how many hours truly remain for paid shifts, clubs, or sports, allowing you to adjust or say no with clear numbers rather than guilt.",
    transfer: {
      setting: "Dual-enrollment studio semester",
      prompt:
        "During his first semester balancing high-school classes, a college architecture lab, and an evening custodial shift, Owen notices Sunday fatigue bleeding into Monday mornings. Using a capacity-audit approach, which revision most effectively builds recovery back into his week?",
      choices: [
        "Trade Sunday evening shifts for a shorter Saturday morning block and reserve Sunday afternoon rest",
        "Schedule a 5:30 AM Monday drafting session so Sunday fatigue never delays his studio work",
        "Skip lunch breaks three weekdays so architectural drawings wrap up before his commute",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Tessa reviews her spring timetable and sees 42 hours of school and commute, 56 hours of sleep, 14 hours of daily care, 15 hours of homework, 18 hours of lifeguarding, and 12 hours of band rehearsal—leaving only 11 hours for errands, transit delays, and recovery combined. Which plan demonstrates realistic reconciliation of her commitments?",
      choices: [
        "Keep all 157 committed hours locked in place and plan to catch up on rest once spring exams wrap up",
        "Reduce lifeguarding to 12 weekly hours and schedule separate recovery and errand blocks",
        "Skip band rehearsals without advance notice whenever exhaustion builds while keeping her shift count unchanged",
      ],
      correct: 1,
      rubric: {
        what: "reconciling weekly obligations with realistic sleep, buffer, and recovery time",
        notYet:
          "Packs school, work, and activities past weekly capacity while omitting sleep, transit margins, or recovery blocks.",
        partly:
          "Totals major school and job hours accurately, needing a prompt to carve out protected recovery time or trim an overload.",
        yes: "Builds or revises a balanced weekly plan via chart, app, cards, or AAC that aligns commitments within 168 hours and protects recovery.",
      },
    },
  },

  "aivo.social.11.balanced-issue-brief": {
    materials:
      "two-column steel-man brief organizer, local policy source cards, evidence-check strip, and word processor or AAC outline",
    stimulus:
      "Draft Policy Brief — Riverview High Student Transit vs. Parking Proposal\n• Issue: Should Riverview High raise senior parking permits from $40 to $90 per semester to subsidize free city bus passes for students without cars?\n• Strongest Case FOR (View A): Expands reliable attendance for 310 transit-dependent students, lowers morning lot congestion, and cuts campus vehicle emissions using an internal user fee.\n• Strongest Case AGAINST (View B): Places a steep flat fee on working seniors who drive directly from school to distant shifts with no bus route; municipal transit grants could fund bus passes more equitably without penalizing student drivers.",
    teach:
      "A balanced issue brief earns a reader's trust by presenting each major perspective at its strongest before you share your own conclusion. That discipline is called steel-manning: instead of mocking an opposing view with a weak caricature, you state its clearest logic, best evidence, and genuine underlying values so someone who holds that view would say, 'Yes, that represents my reasoning fairly.' Only after every competing perspective stands on solid ground do you explain how you weighed the trade-offs to reach your judgment. Steel-manning sharpens civic reasoning because it forces you to address the hardest counterarguments rather than easy ones.",
    guided: {
      prompt:
        "In the Riverview High brief, a writer wants to include View B fairly even though the writer personally supports free student bus passes. Which paragraph best steel-mans View B?",
      choices: [
        "Drivers oppose the permit hike mainly because they prefer extra cash over transit access",
        "Critics note higher flat fees strain working drivers lacking bus routes and favor municipal transit grants",
        "Student motorists dislike extra fees even though campus traffic makes driving unhelpful",
      ],
      correct: 1,
      hint: "Look for the summary that names View B's strongest practical concern and alternative solution without mocking or dismissing drivers.",
    },
    practice: {
      prompt:
        "Hannah is drafting a balanced brief on whether her county library should eliminate late fines on all materials. She already explained why fine-free policies increase book returns among low-income families. Which addition provides a genuine steel-man of the opposing perspective?",
      choices: [
        "Supporters of late fines primarily want to penalize busy students and parents who misplace popular novels",
        "Maintaining overdue fees changes nothing for library budgets because nearly every patron now reads strictly online",
        "Fine advocates argue modest reminders speed textbook returns and offset replacement book costs",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each draft sentence from a student policy brief into the rhetorical move it actually performs.",
      pairs: [
        ["Proponents cite three neighboring districts where bus subsidies lifted winter attendance by six percent", "Steel-manning with evidence"],
        ["People on the other side just refuse to think about anyone besides themselves", "Caricaturing an opponent"],
        ["While both plans improve transit access, I favor municipal grants because they avoid taxing working drivers", "Stating a weighed judgment"],
        ["Opponents worry that a fifty-dollar fee jump hits rural students who cannot reach a bus stop", "Naming a fair constraint"],
      ],
    },
    check: {
      prompt:
        "What is the best practical test to verify whether you have steel-manned a competing perspective inside an issue brief?",
      choices: [
        "Ask if a fair-minded supporter would recognize their own logic and evidence in your summary",
        "Check that the opposing section uses half as many paragraphs and fewer statistics than your preferred policy",
        "Strip every concrete number from both viewpoints so readers evaluate arguments strictly by personal instinct",
      ],
      correct: 0,
    },
    reteach:
      "When an issue feels heated, it is tempting to quote the weakest version of the side you disagree with and knock it down—a move known as straw-manning. Flip that habit into a three-step structure. Step one: summarize View A using its most credible evidence and legitimate value. Step two: summarize View B with the same standard of care, naming the concrete harm or priority it seeks to protect. Step three: place your own judgment at the close, explicitly explaining which trade-off mattered most to you and what part of the other side remains worth addressing.",
    transfer: {
      setting: "Neighborhood housing forum",
      prompt:
        "Before a town hall on converting an empty corner lot into either a community garden or six affordable duplex units, Kai prepares a two-page handout using text and graphic cards. Which layout upholds a balanced issue brief?",
      choices: [
        "Dedicate both pages strictly to duplex floor plans while adding one short note claiming gardeners block housing",
        "Pair strong housing-affordability data with strong green-space evidence before stating a recommendation",
        "Compile anonymous social-media insults from both neighborhood factions so attendees grasp local frustration",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Sonia writes an issue brief on whether her high school should adopt a four-day instructional week with longer school days. Which closing section best completes a balanced brief after fair summaries of both positions?",
      choices: [
        "Restate only the perks of three-day weekends while removing her earlier section detailing working-family childcare costs",
        "Declare that anyone raising questions about four-day calendars clearly ignores documented student sleep needs",
        "Weigh teacher prep gains against childcare burdens, recommending a pilot only with funded Friday care",
      ],
      correct: 2,
      rubric: {
        what: "steel-manning competing perspectives fairly before stating a reasoned judgment",
        notYet:
          "Presents only one side of the issue or reduces opposing viewpoints to exaggerated, unsympathetic caricatures.",
        partly:
          "Includes two perspectives with uneven depth or states a personal conclusion without engaging the opposing side's strongest claim.",
        yes: "Presents at least two competing perspectives at their strongest using speech, writing, sign, or AAC, then explains a grounded judgment weighing trade-offs.",
      },
    },
  },

  "aivo.social.11.even-out-airtime": {
    materials:
      "anonymized meeting tally sheet, participation-structure menu, shared-doc prompt cards, and facilitation checklist",
    stimulus:
      "Anonymized 40-Minute Yearbook Editorial Log (36 Total Turns)\n• Member A: 15 spoken turns (42%) — frequent rapid interjections.\n• Member B: 12 spoken turns (33%) — often responds immediately to Member A.\n• Member C: 4 spoken turns (11%) — spoke mainly when directly asked.\n• Member D: 3 spoken turns (8%) — stopped mid-sentence twice during cross-talk.\n• Member E (uses AAC tablet): 1 turn (3%) — began composing three replies before the topic jumped ahead.\n• Member F (prefers written notes): 1 spoken turn (3%) + 4 detailed design proposals typed in the shared doc that were never read aloud.",
    teach:
      "Uneven participation in a group rarely means quieter members have fewer ideas; more often, the room's default pacing rewards whoever interrupts earliest or speaks fastest out loud. Looking at an anonymized airtime record makes invisible patterns concrete: in the yearbook log, just two speakers took 27 of 36 turns—75 percent of the floor—while AAC composition time and written document notes went unheard. Improving equity does not mean putting anyone on the spot or shaming frequent talkers. Instead, you propose a clear group structure—such as a brief silent thinking pause, a visible speaking queue that includes AAC and chat entries, or reading shared-doc proposals aloud before voting—so every mode of contribution reaches the table.",
    guided: {
      prompt:
        "Review the Yearbook Editorial Log carefully. What structural barrier most directly prevented Members E and F from having equal influence on layout decisions?",
      choices: [
        "Members E and F skipped the editorial meeting and submitted zero yearbook layout ideas",
        "The team used a silent ballot rule that blocked debate between Members A and B",
        "Rapid back-and-forth spoken crosstalk shifted topics before AAC replies or written notes were read",
      ],
      correct: 2,
      hint: "Compare how Members A and B interacted with what happened when Members E and F tried to contribute.",
    },
    practice: {
      prompt:
        "After reviewing the anonymized airtime data with the yearbook staff, which facilitation structure best evens out participation without pressuring anyone to speak aloud?",
      choices: [
        "Use brief silent doc brainstorming, read written and AAC entries aloud, and pause between turns",
        "Exclude Members A and B from the next three editorial meetings so quieter teammates must carry the room",
        "Require each member to give a three-minute impromptu spoken pitch before any layout vote opens",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each group-participation pattern to the concrete facilitation structure designed to address it.",
      pairs: [
        ["Two members bounce ideas back and forth while others wait for a gap", "Visible turn queue with two-turn cap before cycling"],
        ["An AAC user starts building a response right as the group changes topics", "Built-in pause cue and 'composing' hand or card signal"],
        ["Thoughtful written ideas sit unread inside a shared agenda document", "Dedicated agenda step reading chat and doc notes aloud"],
        ["Some members feel pressured when called on unexpectedly", "Round-robin check-in with an always-honored 'pass' option"],
      ],
    },
    check: {
      prompt:
        "When sharing an airtime analysis with a team, why is it helpful to focus on group structures and anonymized totals rather than blaming specific individuals?",
      choices: [
        "Because tracking individual speaking turns makes it impossible to record accurate decisions in meeting minutes",
        "Because framing imbalance around shared routines lowers defensiveness and invites fairer norms",
        "Because frequent speakers immediately resign from school organizations whenever meeting counts are reviewed",
      ],
      correct: 1,
    },
    reteach:
      "Equitable groups design multiple lanes onto the highway instead of forcing everyone into one spoken lane. First, count who actually held the floor—and notice whose written comments, raised hands, or AAC turns were skipped. Second, pick one lightweight routine that changes the room's rhythm: pause briefly after each question, check the shared text channel before closing a topic, or use a round-robin where passing is completely normal. Third, test the new structure at the next meeting and check whether missing voices are now shaping decisions.",
    transfer: {
      setting: "Regional youth advisory board",
      prompt:
        "During a county youth advisory meeting combining twelve in-person teens and four remote students joining with captions and chat, the chair notices remote members contributed only twice in fifty minutes. What single structural change best balances airtime at the next session?",
      choices: [
        "Disable the video chat panel so remote attendees unmute and interrupt in-person talks",
        "Trim meetings to fifteen minutes total so neither group has extended debate time",
        "Rotate a dedicated chat-and-AAC liaison who reads remote entries aloud on each agenda item",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "An anonymized robotics-club planning log shows three returning captains made 82 percent of spoken decisions while four newer members—including one who signs through an interpreter and one who prefers written specs—rarely gained the floor. Which proposal best addresses this imbalance?",
      choices: [
        "Send agenda prompts early, pause for interpreter and written input, and rotate a turn queue",
        "Have the three returning captains email meeting recaps afterward so newer members avoid live decision sessions",
        "Divide the club permanently into separate spoken-only and written-only committees that work independently",
      ],
      correct: 0,
      rubric: {
        what: "analyzing participation patterns and proposing an equitable facilitation structure",
        notYet:
          "Overlooks clear participation gaps or proposes a fix that pressures everyone into fast spoken debate alone.",
        partly:
          "Identifies who speaks most and least from the log, needing support to propose a concrete structure that honors multiple communication modes.",
        yes: "Uses participation evidence to diagnose airtime imbalance and proposes an actionable structure honoring voice, AAC, sign, text, and pass options.",
      },
    },
  },

  "aivo.social.11.interests-to-pathways": {
    materials:
      "interest-and-strength evidence inventory, three-pathway comparison sheet, occupational outlook cards, and reflection organizer",
    stimulus:
      "Grounded Self-Profile & Three Post-Secondary Options — Marcus (Grade 11)\n• Assessed Evidence: Scored high in mechanical troubleshooting and environmental systems; praised by shop mentor for calm diagnostics and mentoring ninth graders; prefers active lab/field variety over quota-driven phone sales.\n• Option 1 — Registered Electrical & Solar Apprenticeship: Paid on-the-job training + evening technical classes; strong diagnostic troubleshooting and outdoor/site variety; 4-year journeyworker license.\n• Option 2 — Associate Degree in Renewable Energy Systems Tech: 2-year applied college labs + paid summer internship; blends diagnostics, team lab work, and transfer option.\n• Option 3 — Commission-Based Telecom Retail Sales: Entry-level store role focused on daily sales quotas and cold outreach; minimal technical repair work.",
    teach:
      "Comparing post-secondary pathways works best when you ground the match in concrete evidence about yourself rather than vague impressions or whoever shouts loudest about a career. Evidence includes projects you stayed engaged in without constant reminders, feedback from supervisors or teachers, work environments where you felt steady, and practical tasks you enjoy solving. When you lay that self-profile next to three real options—such as an apprenticeship, a technical college degree, and direct entry employment—clear overlaps and mismatches appear. Shortlisting two strong pathways keeps your next step focused while preserving genuine flexibility if admissions, hiring, or finances change.",
    guided: {
      prompt:
        "Comparing Marcus's assessed evidence against his three options in the stimulus, which two pathways belong on his grounded shortlist?",
      choices: [
        "The Registered Electrical & Solar Apprenticeship and the Associate Degree in Renewable Energy Systems Tech",
        "The Commission-Based Telecom Retail Sales role and the Associate Degree in Renewable Energy Systems Tech",
        "The Registered Electrical & Solar Apprenticeship and the Commission-Based Telecom Retail Sales role",
      ],
      correct: 0,
      hint: "Check which two options directly use mechanical diagnostics and applied field or lab problem-solving.",
    },
    practice: {
      prompt:
        "Leila's interest inventory and volunteer logs show strong visual storytelling, careful accessibility captioning, and steady patience working one-on-one with community elders, while she finds high-volume kitchen lines overwhelming. She reviews three options: Digital Media Production certificate, Occupational Therapy Assistant program, and Fast-Casual Restaurant Shift Management. Which reasoning best explains her two-option shortlist?",
      choices: [
        "Select Restaurant Management and Digital Media because bustling kitchen lines guarantee high-volume social variety",
        "Drop all three pathways immediately because no single role blends elder support and video captioning every hour",
        "Shortlist Digital Media Production and Occupational Therapy Assistant for clear strength and pace fit",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each piece of self-profile evidence to the pathway feature it most clearly helps evaluate.",
      pairs: [
        ["Consistently enjoys troubleshooting lab circuits with a checklist", "Daily core work tasks"],
        ["Stays focused in structured small teams rather than noisy crowds", "Workplace sensory and social fit"],
        ["Needs paid income within six months of graduation", "Training structure and pay timeline"],
        ["Enjoys explaining technical steps clearly to younger club members", "Mentoring and collaboration potential"],
      ],
    },
    check: {
      prompt:
        "Why is shortlisting two well-matched pathways usually stronger in Grade 11 than locking prematurely into only one path or keeping ten vague ideas?",
      choices: [
        "Because admissions panels reject juniors listing fewer than ten unrelated fields",
        "Because two grounded options allow deep prerequisite research while keeping a realistic backup",
        "Because personal interest inventories flip monthly, making junior planning unreliable",
      ],
      correct: 1,
    },
    reteach:
      "Treat pathway matching like fitting a key to three locks. First, write down three concrete facts backed by your own track record: a task you do reliably well, a topic you keep returning to, and a work condition that helps you thrive. Second, test each of three realistic post-secondary pathways against those three facts—marking strong matches and honest gaps. Third, shortlist the two options with the clearest evidence fit so your senior-year courses, job shadows, and applications stay purposeful.",
    transfer: {
      setting: "Career center advising conference",
      prompt:
        "At a junior-year advising conference, Ben presents his self-profile using a printed slide card: strong data accuracy, calm written communication, interest in public transit maps, and a preference for predictable hybrid desk work. His advisor lays out three paths: Urban Planning Bachelor's Track, GIS Technician Associate Certificate, and Door-to-Door Political Canvassing. Which shortlist best fits Ben's evidence?",
      choices: [
        "Urban Planning Track and GIS Technician Certificate, matching his mapping data and structured analysis",
        "Door-to-Door Political Canvassing and Urban Planning, since neighborhood knocking aligns with steady quiet desk routines",
        "GIS Technician Associate Certificate alone, setting aside any second path even if enrollment waitlists expand",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Zara gathers evidence from her junior year: she earned top ratings organizing clinic supply inventories, enjoys biology labs, communicates clearly via speech and written charts, and prefers steady daytime schedules. Reviewing three options—Pharmacy Technician Apprenticeship, Nursing Associate Degree, and Overnight Concert Stagehand—which choice completes a grounded shortlist?",
      choices: [
        "Choose Overnight Concert Stagehand and Pharmacy Tech mainly because live music tours impress friends",
        "Keep all three pathways unranked so she avoids weighing shift hours or prerequisite coursework",
        "Shortlist Pharmacy Technician Apprenticeship and Nursing Associate Degree for biology and schedule fit",
      ],
      correct: 2,
      rubric: {
        what: "matching documented interests and strengths against three post-secondary pathways to shortlist two",
        notYet:
          "Chooses pathways based on peer popularity or guesswork without citing any personal interest or strength evidence.",
        partly:
          "Matches one strength to a pathway, needing guidance to compare all three options or justify why one was set aside.",
        yes: "Evaluates three pathways against documented strengths, interests, and work conditions via speech, text, cards, or AAC to justify a two-option shortlist.",
      },
    },
  },

  "aivo.social.11.lead-delegate-credit": {
    materials:
      "project role-allocation board, 15-minute meeting agenda card, task handoff tracker, and contributor attribution sheet",
    stimulus:
      "Campus Sustainability Fair — Team Coordination Ledger (4 Members)\n• Jordan (Coordinator): Facilitates 15-minute Tuesday check-ins, updates master timeline, confirms custodial room unlock.\n• Mei (Accessibility & Signage): Designs high-contrast maps, captions promo video, coordinates wheelchair ramp placement.\n• Carlos (Exhibitor Outreach): Confirms 12 local repair/recycling booths, sends arrival instructions.\n• Priya (Budget & Materials): Tracks $350 student-council grant, purchases compostable supplies, files receipts.\n• Rule on Shared Credit: Every presenter slide, flyer footer, and council debrief names each member's concrete deliverable.",
    teach:
      "Effective team leadership is coordination, not taking over everyone's job or claiming the spotlight at the end. Three habits distinguish reliable leaders: delegating clear deliverables with realistic deadlines and check-in points, running focused meetings that respect everyone's schedule and communication mode, and keeping each contributor's work publicly visible. Behind-the-scenes roles—like budget tracking, accessibility captioning, or vendor emails—often disappear when only the person holding the microphone gets praised. Naming specific contributions during debriefs, reports, and acknowledgments builds trust and encourages teammates to step up again.",
    guided: {
      prompt:
        "At the student-council debrief after the Sustainability Fair, the council president congratulates Jordan for 'pulling off such an accessible, well-organized event single-handedly.' Which response models strong team leadership?",
      choices: [
        "Accept the solo compliment quietly so council business moves along without extra notes",
        "Thank the council and credit Mei's accessibility work, Carlos's booths, and Priya's grant tracking",
        "Claim the fair succeeded mainly because Jordan redid Mei's signage and budget sheets",
      ],
      correct: 1,
      hint: "Check the ledger rule on shared credit—how should a leader make invisible contributions visible?",
    },
    practice: {
      prompt:
        "Midway through preparing a student film festival, team lead Amir realizes he has been rewriting teammates' schedules late at night instead of delegating clearly, and weekly meetings drag past an hour without decisions. Which combination of leadership moves repairs the workflow?",
      choices: [
        "Delegate one clear deliverable per member and run fifteen-minute agendas ending with written actions",
        "Cancel all group check-ins for the remaining month and complete audio, ticketing, and scheduling tasks solo",
        "Maintain open-ended hour-long discussions while letting teammates guess which festival jobs need help",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each leadership action to the core coordination practice it demonstrates.",
      pairs: [
        ["Circulating a three-item agenda with time guides before a fifteen-minute huddle", "Running concise meetings"],
        ["Matching tasks to teammates' strengths and confirming clear due dates", "Delegating with clarity"],
        ["Listing the caption editor and logistics planner on the closing credits slide", "Crediting invisible labor"],
        ["Checking midway whether anyone needs backup resources or a scope adjustment", "Supporting follow-through"],
      ],
    },
    check: {
      prompt:
        "When delegating a task to a teammate who uses written checklists or AAC to coordinate, what makes the handoff genuinely workable?",
      choices: [
        "Offering a brief hallway reminder and trusting them to track down missing details later if confused",
        "Handing off complex tasks without naming a target date so the teammate feels zero deadline strain",
        "Confirming the deliverable, due date, resources, and preferred check-in channel in writing",
      ],
      correct: 2,
    },
    reteach:
      "Think of coordinating a group as three visible gears working together: Delegate, Steer, and Credit. Delegating means matching specific tasks to people with clear outcomes rather than dumping vague work or hoarding control yourself. Steering means holding short, structured check-ins where written, AAC, and spoken updates all clear roadblocks early. Crediting means pointing directly to who built, organized, or fixed each piece—especially the quiet logistics that made the whole project possible.",
    transfer: {
      setting: "Community blood-drive committee",
      prompt:
        "As youth coordinator for a neighborhood blood drive, Maya oversees check-in volunteers, snack-table supplies, and multilingual reminder flyers. Two days before the drive, the local newspaper asks for a brief quote about organizing the event. Which quote reflects ethical leadership?",
      choices: [
        "Focus on how demanding solo coordination felt while leaving volunteer roles completely unmentioned",
        "Credit the team effort, naming volunteers who translated flyers, stocked snacks, and ran check-in",
        "Omit the snack-table crew from the quote since their preparation happened off camera before opening",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Leading a four-person robotics outreach booth for middle-school visitors, Devon needs to organize setup, demo stations, accessible handouts, and cleanup while preparing a summary for the faculty sponsor. Which leadership plan fulfills all three elements of delegation, meeting facilitation, and fair credit?",
      choices: [
        "Assign clear station leads, run two brief shared-doc huddles, and credit each role in the recap",
        "Hold an unstructured forty-minute talk on demo morning and submit a sponsor recap naming only Devon",
        "Allow spontaneous job swaps with no task tracker, then thank 'everyone' vaguely without naming handout work",
      ],
      correct: 0,
      rubric: {
        what: "delegating clearly, facilitating concise check-ins, and crediting teammates' specific work",
        notYet:
          "Attempts to complete every task solo, leaves responsibilities unassigned, or omits teammates when summarizing outcomes.",
        partly:
          "Assigns tasks or runs a short meeting, needing a reminder to confirm written handoffs or credit behind-the-scenes contributions.",
        yes: "Coordinates a group effort with clear delegated tasks, structured concise check-ins honoring varied communication modes, and explicit credit for every contributor.",
      },
    },
  },

  "aivo.social.11.maintain-through-transition": {
    materials:
      "transition contact planner, cadence-comparison cards, shared-channel checklist, and relationship boundary guide",
    stimulus:
      "Transition Contact Plan Matrix — Keeping Chosen Connections Possible\n• Old Daily Routine (High School): Seeing close friends 5 days/week at lunch and after band rehearsal.\n• New Transition Reality: Friend A moves two time zones away for an apprenticeship; Friend B works rotating evening hospital shifts locally; Mentor C retires from school.\n• Unrealistic Plan: 'We will FaceTime for an hour every night no matter what' -> breaks in week 2, triggers guilt and silence.\n• Sustainable Plan:\n  - Friend A: Biweekly Sunday 25-min video call (calendar invite with time zones) + asynchronous voice/text notes midweek.\n  - Friend B: Monthly Saturday coffee/park meet scheduled two weeks ahead + low-pressure text check-ins.\n  - Mentor C: Quarterly email update sharing one milestone and one question.",
    teach:
      "When high-school routines shift—through graduation, a family move, new work shifts, or different colleges—relationships rarely fade because people stopped caring. They fade because nobody replaces effortless hallway proximity with a realistic contact rhythm. Promising daily hour-long calls across conflicting shifts sets both people up for missed calls, awkwardness, and quiet drift. A workable contact plan honors both schedules and communication preferences: choosing a lighter, sustainable cadence, using asynchronous voice notes or texts when live hours clash, and agreeing upfront that rescheduling without guilt keeps the door open.",
    guided: {
      prompt:
        "In the Transition Contact Plan Matrix, why is the biweekly Sunday call plus midweek async notes more likely to preserve the friendship with Friend A than promising nightly hour-long calls?",
      choices: [
        "Because biweekly check-ins signal that both friends care far less about staying close across distance",
        "Because trade apprenticeships strictly prohibit trainees from placing personal calls on weeknights",
        "Because a realistic rhythm fits conflicting time zones without triggering guilt-driven silence",
      ],
      correct: 2,
      hint: "Look at what the matrix says happens in week two when an unrealistic daily commitment collides with real schedules.",
    },
    practice: {
      prompt:
        "Before graduating, Rosa wants to stay connected with her art teacher who mentored her for three years and with her cousin who is leaving for a remote forestry corps with spotty cell service. Which contact plan fits both transitions realistically?",
      choices: [
        "Insist on live weekly video chats with both people and treat any missed week as a broken bond",
        "Send quarterly emails to her mentor and trade letters or monthly updates with her cousin",
        "Skip discussing contact routines before departure so neither person feels pressured to write back",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each transition constraint to the sustainable contact practice that keeps the relationship alive.",
      pairs: [
        ["Two friends now live three time zones apart with opposite shifts", "Asynchronous voice notes or text threads plus biweekly scheduled call"],
        ["One friend gets drained by phone calls and prefers written or AAC messages", "Agreeing on low-pressure text or emailed photo check-ins"],
        ["A former coach or mentor has a full new schedule", "Brief quarterly milestone message with zero pressure for immediate reply"],
        ["Exam week forces canceling a planned Saturday catch-up", "Proposing two specific replacement dates while canceling early"],
      ],
    },
    check: {
      prompt:
        "What is a healthy norm to agree on explicitly with a chosen friend before schedules diverge?",
      choices: [
        "Either person can push a call back during packed weeks without the other reading it as rejection",
        "Whichever friend takes two hours to answer a text owes a coffee gift on the next visit",
        "Neither friend should send another text until the other starts three conversations",
      ],
      correct: 0,
    },
    reteach:
      "Staying close through a life transition takes design, not mind-reading. Start by choosing the specific people you intentionally want to carry forward—you do not have to maintain every casual acquaintance at full intensity. Next, match the format and frequency to real life: a shared calendar reminder, a monthly walk, a texted article, or an AAC-written voice note. Finally, normalize rescheduling out loud so one busy month becomes a simple pause rather than a permanent goodbye.",
    transfer: {
      setting: "Out-of-state summer internship",
      prompt:
        "Spending ten weeks in another state for a culinary internship with late-night kitchen shifts, Malik misses his best friend Priya back home, who starts early-morning lifeguard training. Their spontaneous calls keep going to voicemail. Which shift repairs their connection?",
      choices: [
        "Keep dialing after midnight hoping Priya wakes up briefly so they can keep talking live on the phone",
        "Pause all communication until August because opposite work hours make staying connected unrealistic",
        "Trade brief break-time voice or text notes plus one scheduled biweekly Sunday morning call",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Eli is moving forty minutes away for a technical college program while his close friend Sam begins full-time warehouse shifts. Which contact plan demonstrates realistic maintenance through transition?",
      choices: [
        "Plan to hang out spontaneously every weekday afternoon after work without setting calendar dates",
        "Set weekly low-pressure texts, one monthly Sunday meetup, and a no-guilt rescheduling norm",
        "Urge Sam to turn down evening warehouse shifts so their old high-school hangouts stay unchanged",
      ],
      correct: 1,
      rubric: {
        what: "creating a realistic, mutually workable contact plan to sustain chosen relationships across a transition",
        notYet:
          "Assumes old daily proximity will continue unchanged or abandons chosen relationships without proposing a realistic contact rhythm.",
        partly:
          "Identifies people to stay connected with and suggests reaching out, needing support to match frequency and format to real schedule constraints.",
        yes: "Designs a sustainable contact plan honoring schedules, communication preferences, and flexible rescheduling via chart, text, speech, or AAC.",
      },
    },
  },

  "aivo.social.11.plan-disclosure-choice": {
    materials:
      "disclosure decision matrix, ADA/Section 504 rights summary card, functional-phrasing strips, and private planning worksheet",
    stimulus:
      "Voluntary Disclosure Decision Matrix — Application, Interview, and Job Stages\n• Key Principle: Under the ADA, disclosing a disability in a job application or interview is YOUR choice—never legally required unless you are requesting a specific accommodation for that step.\n• Option A — No Disclosure Now: Keeps privacy intact when no job barrier exists; downside is no formal legal accommodations until disclosed.\n• Option B — Interview-Format Access Request Only: Share only the practical access adjustment needed for the interview (e.g., written questions, AAC time, quiet room, sign interpreter) without sharing diagnosis.\n• Option C — Post-Offer Functional Disclosure (HR / Supervisor): Request reasonable workplace accommodations after receiving a written offer, focusing on work tools rather than medical history.\n• Option D — Proactive Early Disclosure: Useful when lived experience is relevant or an employer has an explicit inclusive hiring program; weigh potential bias carefully.",
    teach:
      "Deciding whether, when, and how to disclose a disability or support need is a strategic personal decision that stays under your control. Many young adults assume disclosure is all-or-nothing—either hiding every support need or handing an employer a full medical history on page one of a résumé. In reality, you can calibrate disclosure by timing, audience, and depth. If you do not need adjustments to perform a job, you never have to disclose at all; if an interview or job task creates a barrier, you can share the functional adjustment that helps you excel—such as written instructions, captions, or ergonomic seating—without revealing clinical labels you prefer to keep private.",
    guided: {
      prompt:
        "Avery is applying for a data-entry assistant job and uses speech-to-text plus written instructions to stay accurate, though she needs no special setup for the online application form itself. Using the Disclosure Decision Matrix, what is one clear advantage of Option C (Post-Offer Functional Disclosure)?",
      choices: [
        "She gets judged on qualifications first, then requests ADA workplace supports after an offer",
        "The employer automatically shares her childhood IEP packet with coworkers during training",
        "Avery receives workplace tools without ever needing to speak with HR or her supervisor",
      ],
      correct: 0,
      hint: "Look closely at what Option C protects during hiring and when the practical accommodation request happens.",
    },
    practice: {
      prompt:
        "Devon is invited to a panel interview at a community museum. Spoken rapid-fire questions in a loud lobby make processing difficult, and he communicates clearest when he can preview questions in text or answer using his AAC device in a quiet room. Which disclosure move fits this exact moment?",
      choices: [
        "Carry a folder of private diagnostic evaluations into the lobby and read clinical scores before answering",
        "Email ahead requesting a quiet room and written questions as interview access, skipping medical labels",
        "Turn down the interview invitation immediately since asking for format adjustments breaks hiring policies",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each disclosure decision to the primary trade-off or benefit a young adult should weigh.",
      pairs: [
        ["Choosing not to disclose when no workplace barrier exists", "Preserves full privacy while foregoing formal ADA accommodations"],
        ["Requesting captions or written prompts before an interview", "Removes an immediate hiring barrier without sharing a clinical label"],
        ["Disclosing functional access needs to HR after a written offer", "Activates interactive accommodation rights while limiting hiring bias"],
        ["Sharing lived disability insight in a disability-advocacy internship essay", "Connects personal expertise directly to the organization's mission"],
      ],
    },
    check: {
      prompt:
        "Which statement correctly distinguishes functional access framing from unnecessary medical over-disclosure during a workplace conversation?",
      choices: [
        "Functional framing requires a shift supervisor to review your full clinic records before setting schedules",
        "Functional framing names the specific condition or tool enabling steady output without private diagnoses",
        "Functional framing means insisting you need zero tools even when an adjustment would prevent errors",
      ],
      correct: 1,
    },
    reteach:
      "Keep disclosure under your steering wheel by asking three calm questions before any application, interview, or first shift: 'Do I actually need an adjustment for this specific step?', 'Who strictly needs to know—HR, the coordinator, or no one yet?', and 'What is the simplest functional phrasing that gets the support I need while guarding my private medical details?' Because every workplace and role differs, you can choose zero disclosure in one setting, interview-only access in another, and post-offer formal accommodations in a third.",
    transfer: {
      setting: "First paid hospitality onboarding",
      prompt:
        "After accepting a written offer as a hotel front-desk clerk, Maya wants written shift checklists and brief visual signage near the key-card terminal because verbal multitasking during lobby rushes overwhelms her working memory. She prefers not to share her diagnosis with coworkers. What is her best next step?",
      choices: [
        "Post her complete diagnostic summary on the staff break-room board so every shift understands her needs",
        "Hold off on requesting written checklists until three formal write-ups document missed front-desk tasks",
        "Meet privately with HR or her manager to request written checklists framed around duty accuracy",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Noah is weighing whether to mention his sensory processing and executive-function supports while applying for a summer library aide job. Which decision plan best demonstrates informed control over disclosure?",
      choices: [
        "Include every clinical detail in the opening cover letter since applicants must list diagnoses upfront",
        "Decline all job adjustments permanently because formal workplace accommodations apply only inside schools",
        "Decide by stage—skip form disclosure, request quiet-room interview access if needed, and talk HR post-offer",
      ],
      correct: 2,
      rubric: {
        what: "weighing pros, cons, timing, and functional framing for a voluntary disclosure decision",
        notYet:
          "Treats disclosure as mandatory in every application or shares private medical details without considering audience or purpose.",
        partly:
          "Identifies one pro or con of disclosing, needing support to match disclosure timing and functional phrasing to a specific hiring or job stage.",
        yes: "Evaluates whether, when, to whom, and how much to disclose using clear pros, cons, and functional framing via speech, text, cards, or AAC.",
      },
    },
  },

  "aivo.social.11.post-secondary-matrix": {
    materials:
      "weighted post-secondary decision matrix, net-price calculator printout, completion-rate fact cards, and scoring rubric",
    stimulus:
      "Weighted Post-Secondary Decision Matrix — Nora's Three Options (1–5 Scale, Max 50)\n• Criteria Weights: Net Cost Affordability (×3), Support & Program Fit (×3), Verified Completion/Placement Data (×2), Commute & Housing Stability (×2).\n• Option A — County Tech College Transfer Track: Cost 5 (15) + Fit 4 (12) + Data 4 (8) + Stability 5 (10) = 45 / 50.\n• Option B — Regional Public University: Cost 3 (9) + Fit 5 (15) + Data 4 (8) + Stability 3 (6) = 38 / 50.\n• Option C — Unaccredited For-Profit Fast-Track Certificate: Cost 1 (3) + Fit 2 (6) + Data 1 (2) + Stability 4 (8) = 19 / 50.",
    teach:
      "Big post-secondary decisions often get distorted by glossy brochures, sticker-price confusion, or whichever campus visit had the nicest dining hall. A weighted decision matrix makes your comparison transparent by lining up at least three real options against criteria you define upfront—such as net annual cost after grants, academic and disability-support fit, verifiable completion or job-placement data, and housing stability. Multiplying each 1-to-5 rating by a priority weight shows exactly why one option leads and prevents a single flashy feature from hiding heavy debt or weak outcomes. Even better, anyone reviewing your matrix—family, an advisor, or your future self—can inspect the evidence behind every number.",
    guided: {
      prompt:
        "Inspect Nora's Weighted Post-Secondary Decision Matrix. Although Option B scored higher than Option A on Support & Program Fit (5 vs. 4), why does Option A lead overall with 45 points compared to 38?",
      choices: [
        "Because Option A omitted verified completion data while Option B received a penalty for regional accreditation",
        "Because Option A scored markedly higher on weighted Net Cost (15 vs. 9) and Stability (10 vs. 6)",
        "Because Nora accidentally multiplied Option A's housing and commute score by four instead of two",
      ],
      correct: 1,
      hint: "Compare each criterion's weighted score row by row between Option A and Option B.",
    },
    practice: {
      prompt:
        "While gathering evidence for Option C in a decision matrix, a recruiter tells Luis, 'Don't worry about official federal completion rates—almost everyone here loves the program!' How should Luis score the Verified Completion/Placement Data criterion?",
      choices: [
        "Record a 5 out of 5 based on the recruiter's verbal enthusiasm so every option looks positive",
        "Remove the completion column from the spreadsheet since public outcome tables take extra time to locate",
        "Check independent public data like College Scorecard and score unverified promises low until proven",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each piece of pathway information to the decision-matrix criterion it provides concrete evidence for.",
      pairs: [
        ["Official net-price estimate after Pell grants and state scholarships", "Net Cost Affordability"],
        ["Campus Disability Services intake timeline and tutoring lab hours", "Support & Program Fit"],
        ["Federal Scorecard 3-year graduation and credential placement rates", "Verified Outcomes Evidence"],
        ["Direct 25-minute bus line from family apartment with zero car required", "Commute & Housing Stability"],
      ],
    },
    check: {
      prompt:
        "What is the chief value of assigning explicit weights (such as ×3 for cost and fit, ×2 for commute) before scoring your three post-secondary options?",
      choices: [
        "Weights keep top real-life priorities decisive rather than letting minor perks distort the ranking",
        "Weights guarantee every student in a senior cohort selects the identical local technical program",
        "Weights replace the need to inspect actual financial-aid award letters or regional accreditation",
      ],
      correct: 0,
    },
    reteach:
      "Think of a post-secondary matrix as a transparent balance scale with four steps. First, list at least three distinct pathways—for instance, a two-year transfer program, a four-year university, and a registered apprenticeship. Second, pick three to four criteria that truly govern your success (net cost, support fit, verified outcomes, daily logistics) and assign weights. Third, fill every cell using real documents—net-price calculators, accreditation lookups, and disability-office policies—not rumors. Fourth, add the weighted totals and notice what small changes, like an extra scholarship, would shift the ranking.",
    transfer: {
      setting: "Family financial-aid review",
      prompt:
        "During a kitchen-table review with his aunt, Mateo shows a matrix comparing an electrical apprenticeship, a community college mechatronics track, and an out-of-state private institute. His aunt asks why the private institute scored 21 out of 50 despite modern labs. Which explanation reflects transparent matrix reasoning?",
      choices: [
        "Show the weighted rows where $28,000 in annual loans and unverified placement outweighed lab quality",
        "Explain that matrix numbers are private personal judgments that stay closed to questions",
        "Reset the private institute's cost weight to zero so its total catches up to the others",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Simone compares three culinary pathways using a weighted matrix: Net Cost (×3), Hands-On Support Fit (×3), and Verified Employer Placement (×2). Option X (Community College Culinary) rates Cost 5, Fit 4, Placement 4; Option Y (Private Culinary Institute) rates Cost 1, Fit 5, Placement 3; Option Z (Hotel Kitchen Apprenticeship) rates Cost 5, Fit 4, Placement 5. Which summary accurately reads the matrix?",
      choices: [
        "Option Y takes first place because a top Support Fit rating overrides lower cost and placement scores",
        "Option Z leads at 37, Option X follows at 35, and Option Y trails at 24 from heavy net cost",
        "Option X and Option Y tie at 30 points since net tuition counts only when students use private loans",
      ],
      correct: 1,
      rubric: {
        what: "building and interpreting a weighted post-secondary decision matrix across three options",
        notYet:
          "Compares fewer than three pathways or relies on unverified impressions without weighing cost, fit, and evidence.",
        partly:
          "Lists three options and rates some criteria accurately, needing help applying weights or verifying outcome evidence.",
        yes: "Constructs and explains a weighted matrix across three options using verified cost, fit, and outcome data via chart, spreadsheet, speech, or AAC.",
      },
    },
  },

  "aivo.social.11.pre-performance-routine": {
    materials:
      "pre-event preparation timeline card, pack-the-night-before checklist, sensory grounding menu, and transit buffer planner",
    stimulus:
      "Pre-Event Preparation Timeline — Regional Culinary Practical & Interview (9:00 AM Start)\n• Night Before (by 9:30 PM): Pack clean apron, photo ID, printed/AAC talking points, charged device, transit card, and refillable water bottle; check route schedule; set two staggered alarms for 7:00 AM.\n• Morning Of (7:00–8:00 AM): Eat steady protein-and-carb breakfast, drink water, review two main interview examples once (no frantic cramming).\n• Transit & Arrival (8:00–8:35 AM): Depart with a 25-minute buffer so one missed bus does not trigger panic.\n• 15 Minutes Prior (8:45 AM): Quiet restroom/hallway check, four slow paced breaths or tactile hand press, confirm sensory tools or notes, enter steady.",
    teach:
      "High-stakes moments—whether an AP exam, a road test, an audition, or a first job interview—drain working memory before you even walk through the door if morning logistics fall apart. A practical pre-performance routine removes avoidable friction so your attention stays on the task itself. Effective routines cover four concrete pillars: adequate sleep backed by night-before packing, real food and hydration, an intentional arrival buffer against transit delays, and one brief calming or grounding anchor right before start time. Practicing the exact same sequence before smaller quizzes or mock interviews makes it automatic when stakes rise.",
    guided: {
      prompt:
        "Looking at the Regional Culinary Practical timeline, why does the routine pack clothing, ID, AAC/notes, and transit fare the night before instead of at 7:45 AM?",
      choices: [
        "Because practical culinary judges subtract points from candidates who assemble gear after sunrise",
        "Because evening packing removes any need to glance over interview examples or transit schedules",
        "Because handling gear early saves morning energy and prevents frantic searches that spike stress",
      ],
      correct: 2,
      hint: "Think about what happens to focus and arrival time when you hunt for an ID or charger ten minutes before leaving.",
    },
    practice: {
      prompt:
        "Before her Saturday morning ACT exam, Kendra plans to stay up until 2:30 AM re-reading every grammar note, skip breakfast because her stomach feels tight, and leave the house twelve minutes before check-in closes. Which routine revision most strengthens her readiness?",
      choices: [
        "Pack Friday night, protect full sleep, eat light breakfast, arrive early, and take a grounding breath",
        "Review notes until 3:00 AM instead, drink two cold energy cans on an empty stomach, and dash into check-in",
        "Skip studying for two weeks and wake up ten minutes prior so anticipatory nerves never have room to build",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each pre-performance step to the specific stressor it helps neutralize before an interview or exam.",
      pairs: [
        ["Setting out photo ID, transit card, and charged AAC tablet the night before", "Morning decision overload"],
        ["Building a 25-minute arrival margin into the bus schedule", "Transit delay disruption"],
        ["Eating oatmeal and drinking water ninety minutes before check-in", "Mid-event energy crash"],
        ["Doing four slow exhales and a shoulder drop in a quiet corner beforehand", "Pre-entry nervous arousal"],
      ],
    },
    check: {
      prompt:
        "Right outside a mock-interview room ten minutes before his slot, Jonah notices his heart pounding and hands feeling shaky. Which calming step fits a usable pre-performance routine?",
      choices: [
        "Conclude shaky hands mean he is unprepared and cancel the mock interview right away",
        "Sip water seated, plant both feet steadily, take four slow exhales, and review two anchor points",
        "Scroll through twenty fresh online interview lists nonstop until his name is called",
      ],
      correct: 1,
    },
    reteach:
      "Treat a high-stakes morning like a flight pre-check rather than an improvisation. Divide your plan into four short boxes: Night-Before Pack (ID, tools, clothes, alarms), Body Fuel (sleep + food + water), Arrival Cushion (extra 20 to 30 minutes for traffic or wrong hallways), and Grounding Anchor (a brief quiet breath, tactile cue, sensory headset moment, or single note card). Notice that feeling butterflies is normal body alertness—your routine does not erase nerves; it keeps them manageable while you participate.",
    transfer: {
      setting: "State licensing road test",
      prompt:
        "Elena has her behind-the-wheel driver's license exam at 10:00 AM next Tuesday. She already practiced parallel parking all month. Which Monday-night and Tuesday-morning sequence executes a solid pre-performance routine?",
      choices: [
        "Verify paperwork Monday night, sleep well, eat breakfast, arrive 25 minutes early, and breathe slowly",
        "Drive through downtown traffic until 1:00 AM Monday, skip food, and reach the DMV lane two minutes before start",
        "Hunt for registration papers Tuesday morning while reciting every possible road-test error aloud on the drive",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Marcus is preparing for an apprenticeship panel interview requiring a 9:30 AM check-in across town. Which complete plan demonstrates all four elements of a usable pre-performance routine?",
      choices: [
        "Stay awake memorizing twelve essays, skip breakfast to stay sharp, plan a 9:29 AM arrival, and pace nonstop",
        "Assemble portfolio materials on interview morning, skip bedtime targets, and ask reception for breakfast snacks",
        "Pack clothes and pass the night before, sleep well, eat breakfast, arrive at 9:05 AM, and do a breathing reset",
      ],
      correct: 2,
      rubric: {
        what: "planning and executing a four-part pre-performance routine before a high-stakes event",
        notYet:
          "Relies on late-night cramming, skipped meals, or zero arrival margin without any grounding or preparation steps.",
        partly:
          "Includes one or two helpful prep steps such as packing gear, needing a prompt to add sleep, nutrition, arrival buffer, or a calming anchor.",
        yes: "Organizes and applies sleep, fuel, arrival-time buffer, and a realistic calming step using cards, checklist, text, speech, or AAC.",
      },
    },
  },

  "aivo.social.11.recognize-peer-distress": {
    materials:
      "peer-concern & referral protocol card, campus/community support directory (including 988), and boundary-check guide",
    stimulus:
      "Peer Concern & Safe Referral Protocol — Observe, Check In, Connect (Never Diagnose)\n• Observable Warning Signs: Sustained withdrawal from chosen friends/activities over weeks; sharp drop in sleep/care or missing shifts; expressing hopelessness ('nothing matters', 'everyone would be better off without me'); giving away meaningful items.\n• Helpful Peer Role: Notice specific changes with care ('I've missed seeing you at robotics—how are you holding up?'), listen without lecturing or diagnosing, and connect the peer to a qualified adult.\n• Referral Steps:\n  1. Non-emergency concern: Offer to walk with the peer to the school counselor, trusted coach/advisor, or family member; share 988 Suicide & Crisis Lifeline (call/text 988).\n  2. Immediate safety risk (mention of self-harm or a plan): Never promise secrecy; stay nearby if safe and alert a trusted adult, counselor, or 911/988 right away.",
    teach:
      "Noticing when a friend or classmate may be struggling starts with paying attention to sustained, observable changes—not playing amateur therapist or assigning a clinical label. One rough afternoon after a tough quiz happens to everyone; what signals deeper distress is a pattern such as pulling away from every enjoyed routine, expressing hopelessness, giving away prized possessions, or talking about wishing to disappear. Your role as a caring peer is a bridge, not a solo rescue squad. You can express genuine care using simple observations, refuse to keep safety secrets, and connect your peer to trained adults—like a school counselor, trusted teacher, parent, or the 988 Lifeline—who hold the expertise to help.",
    guided: {
      prompt:
        "Over three weeks, Malik notices his lab partner Sam has stopped eating lunch with friends, missed four band rehearsals, and quietly handed Malik a favorite hoodie saying, 'Keep it—I won't really need stuff anymore.' Following the protocol, what is Malik's strongest response?",
      choices: [
        "Treat the hoodie remark as dark humor and promise Sam he will keep the conversation completely private",
        "Diagnose Sam with clinical depression on the spot and list three breathing tricks to handle it privately",
        "Express care calmly, decline secrecy on safety, and connect right away with a counselor or trusted adult",
      ],
      correct: 2,
      hint: "Look closely at Referral Step 2 in the protocol: giving away meaningful items with 'I won't need stuff anymore' signals immediate safety outreach.",
    },
    practice: {
      prompt:
        "Nina observes that her close teammate Carla has looked exhausted for two weeks, stopped replying to group messages, and told Nina after practice that she feels completely overwhelmed at home. Carla does not mention self-harm, though she asks Nina not to tell anyone. Which move follows safe peer-support boundaries?",
      choices: [
        "Listen without diagnosing, decline secrecy, and offer to walk with Carla to a counselor or text 988",
        "Label Carla with burnout syndrome immediately and advise her to withdraw from classes and team practices",
        "Message the team group chat anonymously asking classmates to watch Carla's mood closely every class period",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each peer-support situation to the appropriate step in the Observe, Check In, Connect protocol.",
      pairs: [
        ["Noticing a friend missed three straight club meetings and seems withdrawn", "Name the observation gently and ask how they are holding up"],
        ["A classmate mentions wanting to hurt themselves and asks you to swear secrecy", "Refuse secrecy kindly and notify a trusted adult or 988 immediately"],
        ["Feeling tempted to label a struggling friend with a medical disorder", "Avoid diagnosing and focus on observable care and referral"],
        ["A peer agrees to seek help yet feels nervous walking into the counselor's office alone", "Offer to walk to the door or wait nearby while they connect"],
      ],
    },
    check: {
      prompt:
        "Why does every safe peer-referral guide warn students NEVER to promise total secrecy before hearing what a distressed friend is about to share?",
      choices: [
        "Because school conduct policies require friends to report casual hallway disagreements to administrators",
        "Because keeping a safety secret endangers a peer and puts an unfair rescue burden on a teen",
        "Because campus counselors cannot legally schedule an appointment unless a friend breaks a promise first",
      ],
      correct: 1,
    },
    reteach:
      "Remember the three-word compass: Observe, Check In, Connect. Observe specific changes in routine or words without sticking a medical diagnosis onto your friend. Check in privately—using speech, text, or AAC—with calm, honest care rather than pressure or lectures. Then Connect: offer to walk together to a counselor, trusted advisor, or parent, and remember that when immediate safety is mentioned, looping in a qualified adult or 988 right away is an act of loyalty, never betrayal.",
    transfer: {
      setting: "After-school theater crew",
      prompt:
        "During tech week, stagehand Jordan notices lighting crewmate Alex sitting alone in tears behind the flats saying, 'I can't keep doing any of this—everyone would be better off if I wasn't here.' The faculty director is just across the auditorium. What should Jordan do?",
      choices: [
        "Give Alex space alone behind the set and check in next Monday after opening night",
        "Stay calmly with Alex, affirm Alex's safety matters, and alert the faculty director right away",
        "Remind Alex to stay composed since lighting cues still need testing before dress rehearsal",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Tessa notices her friend Devon has dropped out of track, stopped answering messages for ten days, and sent a late-night text saying, 'Feels pointless even trying anymore.' Which sequence demonstrates recognizing distress without diagnosing and taking responsible referral steps?",
      choices: [
        "Reply with care, avoid safety secrecy, share 988, and promptly alert a counselor or trusted adult",
        "Send a clinical diagnosis copied from an online article and promise to keep every text completely secret",
        "Hold off on replying until next week so Tessa does not accidentally trigger an awkward conversation",
      ],
      correct: 0,
      rubric: {
        what: "recognizing observable peer-distress signs without diagnosing and following safe referral steps",
        notYet:
          "Dismisses clear warning signs, attempts to diagnose or counsel a peer solo, or agrees to keep safety-related secrets.",
        partly:
          "Notices concerning changes and expresses care, needing a prompt to identify concrete adult or crisis-line referral steps.",
        yes: "Identifies observable warning signs without diagnosing, communicates non-judgmental care via speech, text, or AAC, and names clear referral steps including immediate adult escalation for safety risks.",
      },
    },
  },

  "aivo.social.11.renegotiate-before-crunch": {
    materials:
      "four-part renegotiation message template, deadline conflict calendar, shift-swap form, and email or AAC draft card",
    stimulus:
      "Four-Part Early Renegotiation Framework (Send 72+ Hours Before Deadline)\n• Step 1 — Early Notice: Reach out while options still exist (at least 2–3 days ahead, not midnight before due time).\n• Step 2 — Brief Factual Context: State the concrete collision without over-explaining personal drama (e.g., overlapping AP bio practical and family caregiving coverage).\n• Step 3 — Proof of Current Progress: Show what is already completed so the teacher or supervisor sees active ownership.\n• Step 4 — Concrete Workable Alternative: Propose a realistic revised plan (e.g., 'Turn in complete annotated outline Friday at 3 PM and final essay Monday by 8 AM').",
    teach:
      "Waiting until an assignment is overdue or missing a work shift without warning shrinks everyone's options and damages trust. Renegotiating before the crunch turns a looming crisis into a professional problem-solving conversation. When you spot a collision three or four days out, send a brief message—by email, in person, via text, or with an AAC script—containing four clean parts: early notice, concise factual context, concrete progress you already completed, and a specific workable alternative. Teachers and supervisors are far more likely to approve a thoughtful counter-proposal with a firm delivery date than an open-ended plea sent an hour before deadline.",
    guided: {
      prompt:
        "On Tuesday afternoon, Priya realizes her Friday history research draft collides with a Thursday state robotics qualifier and an extra family caregiving evening. She already finished her source list and two body paragraphs. Which email best follows the Four-Part Early Renegotiation Framework?",
      choices: [
        "Wait until Friday at 11:45 PM to email and ask for an open-ended paper extension",
        "Email Tuesday noting the conflict, attaching completed work, and proposing a Monday 8:00 AM turn-in",
        "Miss Friday's deadline quietly and bring a handwritten apology note next Wednesday",
      ],
      correct: 1,
      hint: "Check which message gives advance notice, shows existing progress, and proposes a clear, workable revised deadline.",
    },
    practice: {
      prompt:
        "At his part-time hardware-store job, Andre sees next Thursday's evening schedule overlaps with his mandatory junior-year SAT prep workshop. It is currently Saturday—five days ahead. Which request gives his supervisor the easiest path to say yes?",
      choices: [
        "Speak up Saturday, explain the conflict, and propose a pre-agreed Thursday-for-Sunday swap with Marco",
        "Wait until Thursday at 3:30 PM to send a quick text stating he cannot make his 4:00 PM hardware shift",
        "Request that store management close early every Thursday afternoon for spring without suggesting coverage",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each excerpt from a student's early-renegotiation message to the step of the four-part framework it fulfills.",
      pairs: [
        ["Reaching out on Monday morning about a project due Thursday afternoon", "Providing advance notice"],
        ["My chemistry lab practical and evening pharmacy shift overlap Wednesday", "Sharing brief factual context"],
        ["I have completed the data table and attached my first three graphs", "Showing current ownership"],
        ["Could I submit the written analysis Friday by noon instead of Thursday?", "Proposing a workable alternative"],
      ],
    },
    check: {
      prompt:
        "Why does attaching or describing progress you have already finished make an early deadline request substantially stronger?",
      choices: [
        "Because district email filters automatically block student messages sent without an attached document",
        "Because teachers and managers waive remaining project requirements once fifty percent is completed",
        "Because real progress shows active ownership and signals a genuine schedule conflict, not avoidance",
      ],
      correct: 2,
    },
    reteach:
      "Think of early renegotiation as bringing a blueprint instead of an alarm bell. Look five days ahead on your calendar every Sunday or Monday so collisions surface early. When two legitimate commitments collide, draft four brief sentences: when the conflict hits, the factual reason, what portion is already done, and one realistic counter-offer that still respects the other person's workflow. Even if the teacher or manager adjusts your counter-offer slightly, opening the conversation early builds adult credibility.",
    transfer: {
      setting: "Retail stockroom schedule conflict",
      prompt:
        "Four days before inventory night at a sporting-goods store, Samira realizes her dual-enrollment calculus midterm falls at 6:00 PM—right in the middle of her 5:00–9:00 PM shift. Which approach handles the crunch professionally?",
      choices: [
        "Miss the college calculus midterm without warning since store inventory schedules can never be adjusted",
        "Arrange an off-the-books shift trade privately with a coworker while leaving the manager uninformed",
        "Alert the manager four days early, explain the exam, and offer 2:00–5:00 PM pallet prep plus Friday hours",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "On Monday, Leo sees that three major projects plus an evening family obligation land on Thursday. He has already outlined his English essay and gathered lab data, yet cannot complete both polished drafts cleanly by Thursday at 3:00 PM. Which message demonstrates skilled early renegotiation?",
      choices: [
        "Message his English teacher Thursday at 2:30 PM requesting two extra weeks without attaching any work",
        "Email Monday with his outline attached, note Thursday's overlap, and propose Friday 3:00 PM turn-in",
        "Turn in two half-finished assignments on Thursday afternoon without notifying either teacher beforehand",
      ],
      correct: 1,
      rubric: {
        what: "proactively renegotiating a deadline or workload before a crunch with a workable counter-proposal",
        notYet:
          "Waits until after a deadline passes or asks for open-ended relief without naming a concrete alternative.",
        partly:
          "Raises a workload conflict ahead of time, needing support to show existing progress or propose a specific workable adjustment.",
        yes: "Initiates an advance request via email, speech, text, or AAC citing factual context, current progress, and a realistic counter-proposal.",
      },
    },
  },

  "aivo.social.11.review-mood-data": {
    materials:
      "four-week check-in trend chart, neutral pattern-spotting guide, single-variable habit card, and reflection log",
    stimulus:
      "Four-Week Private Check-In Trend Summary — Devon (28 Days, Scale 1 Calm to 5 High Strain)\n• Mondays & Wednesdays (8 days): 7 of 8 days rated 4 or 5/5. Repeated log note: 'Skipped lunch to finish lab notes -> straight to 4–8 PM retail shift.'\n• Tuesdays & Thursdays (8 days): 7 of 8 days rated 2/5. Repeated log note: 'Ate packed lunch + took 20-minute quiet walk before homework.'\n• Fridays & Weekends (12 days): 10 of 12 days rated 2 or 3/5; 2 Sundays rated 4/5 after scrolling past 1:00 AM.\n• Reminder: Every logged mood or stress score is neutral information—never a 'good' or 'bad' personal grade.",
    teach:
      "Tracking your own mood, energy, or stress over a full month turns vague feelings like 'this semester is always awful' into specific, actionable patterns. The first mindset rule is neutrality: a high-strain check-in is never a personal failure or a 'wrong' emotion—it is useful signal data telling you something about workload, nourishment, sensory load, or rest. When you review four weeks side by side, look for repeating clusters tied to days, times, or transitions. Changing just one concrete routine linked to the biggest spike—then watching the next two weeks of check-ins—lets you test whether that small adjustment genuinely helps.",
    guided: {
      prompt:
        "Inspect Devon's Four-Week Check-In Trend Summary. Which routine pattern aligns most strongly with Devon's recurring 4–5/5 strain ratings?",
      choices: [
        "Tuesdays and Thursdays, when Devon ate a packed lunch and walked quietly before evening homework",
        "Fridays and Saturdays, when Devon regularly recorded calm 2–3/5 ratings across almost every weekend",
        "Mondays and Wednesdays, when skipped lunches preceded lab work and four-hour retail shifts",
      ],
      correct: 2,
      hint: "Compare the days showing 7 of 8 high-strain scores against the context notes written on those exact days.",
    },
    practice: {
      prompt:
        "Based on Devon's four-week log, which single routine experiment is the clearest, most testable adjustment to try for the next two weeks?",
      choices: [
        "Quit retail shifts, drop lab science, and overhaul every sleep and study habit simultaneously Monday morning",
        "Pack Monday/Wednesday lunches with a ten-minute pre-shift snack pause, then recheck strain scores",
        "Skip logging Monday and Wednesday check-ins so the monthly chart reflects only lower weekend numbers",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each step of reviewing personal check-in data to the practical habit that keeps the review constructive.",
      pairs: [
        ["Treating a 5/5 strain entry as neutral signal data instead of a failing grade", "Non-judgmental data stance"],
        ["Comparing weekday clusters and recurring transition notes across four weeks", "Pattern identification"],
        ["Adjusting one specific lunch or sleep cue rather than ten habits at once", "Targeted single-change test"],
        ["Checking the next two weeks of logs to see whether strain scores shift", "Evaluating impact"],
      ],
    },
    check: {
      prompt:
        "Why is changing ONE targeted routine based on a month of check-in data more useful than trying to overhaul six habits on the same day?",
      choices: [
        "One manageable change stays sustainable and clearly shows whether that exact adjustment helps",
        "School wellness guidelines bar juniors from changing more than one habit per term",
        "Overhauling six habits at once works solely for varsity athletes, not academics",
      ],
      correct: 0,
    },
    reteach:
      "Read a month of personal check-ins the way a scientist reads weather data, not the way a critic hands out grades. First, remember that feeling tense, tired, or sad is valid human data—never something you did wrong. Second, sort your thirty days by high-strain days versus steadier days and ask what happened right before each cluster (skipped food, loud transitions, late-night screens, crowded shifts). Third, pick one manageable tweak—just one—and run a two-week trial to see what the data shows next.",
    transfer: {
      setting: "Midterm lab-week adjustment",
      prompt:
        "Reviewing four weeks of private tablet check-ins, Mei notices her stress spikes to 4–5/5 every Thursday night when she answers group-chat study questions past 11:00 PM, whereas nights she mutes notifications at 10:00 PM stay around 2/5. Which adjustment applies her log data effectively?",
      choices: [
        "Judge herself harshly for experiencing Thursday strain and delete her check-in log app immediately",
        "Keep study alerts ringing all night while trying through sheer willpower not to feel stressed",
        "Auto-mute weeknight alerts at 10:00 PM and check whether Thursday strain drops over two weeks",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "After logging daily energy and stress ratings for a month, Eli notices that five of his six highest-strain afternoons occurred right after noisy cafeteria lunches before fifth-period calculus. On days he ate in the quiet courtyard with headphones, fifth-period strain stayed low. Which plan best uses his check-in data?",
      choices: [
        "Conclude that high-strain numbers prove he lacks calculus ability and stop looking at future logs",
        "Eat lunch regularly in the quiet courtyard before calculus and review two more weeks of logs",
        "Stay in the loudest cafeteria section daily until his afternoon strain scores vanish on their own",
      ],
      correct: 1,
      rubric: {
        what: "analyzing personal check-in records neutrally to select and test one targeted routine adjustment",
        notYet:
          "Judges high-stress feelings as personal failures or ignores clear recurring patterns in the monthly log.",
        partly:
          "Identifies a trend across the check-in data, needing support to connect it to one realistic, testable routine change.",
        yes: "Treats logged feelings as neutral data, identifies a concrete recurring pattern, and selects one measurable routine adjustment via chart, text, speech, or AAC.",
      },
    },
  },

  "aivo.social.11.trace-stakeholder-effects": {
    materials:
      "stakeholder impact matrix, municipal proposal brief, missing-voices checklist, and recommendation card",
    stimulus:
      "Stakeholder Impact Map — Proposed 7:00 PM Closure of Oak Branch Library (Currently Open Until 9:00 PM)\n• Proposal Goal: Save $42,000/year in evening staffing and address low foot traffic after 8:15 PM.\n• Group 1 — Evening High-School Students (no home broadband): Lose 2 peak homework hours right after jobs/practices.\n• Group 2 — Library Desk Staff: Gain safer earlier commutes and reduced late-night solo shifts.\n• Group 3 — Night-Shift Adult ESL & GED Learners: Lose their only quiet evening tutoring space.\n• Group 4 — Morning Senior Patrons: Unaffected by 7:00 PM closure; value preserved morning hours.\n• Missing Voice So Far: Local youth tutors and transit riders who rely on the heated lobby while waiting for the 7:40 PM bus.",
    teach:
      "Community decisions rarely affect everyone equally: a policy that solves one real problem—like tightening a municipal budget or improving staff safety—often shifts hidden costs onto groups who were not in the room when the draft was written. Tracing stakeholder effects means mapping every group touched by a choice, listing specific benefits and burdens for each, and explicitly asking whose perspective has not yet been consulted. A strong civic recommendation does not pretend trade-offs vanish; instead, it weighs competing impacts transparently and proposes adjustments or safeguards for the groups absorbing the heaviest harm.",
    guided: {
      prompt:
        "Examining the Oak Branch Library Stakeholder Impact Map, which pair of groups shows the sharpest direct trade-off created by closing at 7:00 PM?",
      choices: [
        "Desk staff gaining safer evening commutes versus students and ESL learners losing study hours",
        "Morning senior patrons losing reading rooms versus desk clerks facing daytime pay cuts",
        "Local residents opposing morning hours versus students requesting blocked evening Wi-Fi",
      ],
      correct: 0,
      hint: "Compare who benefits directly from the 7:00 PM closing time with who loses essential evening access.",
    },
    practice: {
      prompt:
        "Before the library board votes next month, a student council committee notices the Stakeholder Impact Map lists transit riders and youth tutors as 'Missing Voices.' What is the committee's strongest next step?",
      choices: [
        "Assume transit riders and youth tutors hold identical priorities to morning seniors and skip outreach",
        "Gather written, spoken, or AAC feedback from tutors and bus riders before finalizing a recommendation",
        "Delete the Missing Voices row from the briefing table so the proposal looks completely settled",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each question from a stakeholder analysis to the civic-reasoning check it performs.",
      pairs: [
        ["Who gains direct relief, savings, or safety if this rule passes?", "Mapping concrete benefits"],
        ["Who absorbs extra commute time, expense, or lost access?", "Tracing unintended burdens"],
        ["Which affected residents were absent from the initial survey?", "Flagging unconsulted voices"],
        ["What modified option protects staff safety while keeping Wi-Fi access?", "Designing mitigation trade-offs"],
      ],
    },
    check: {
      prompt:
        "Which recommendation best reflects a balanced stakeholder analysis of the Oak Branch Library proposal?",
      choices: [
        "Keep stacks open until 11:00 PM nightly while overlooking staffing budgets and closing safety concerns",
        "Shut the branch at 5:00 PM right away since morning senior patrons stay unaffected by evening cuts",
        "Pair staff for 7:30 PM closes on slow nights, keep Tue/Thu open to 9:00 PM, and add shelter Wi-Fi",
      ],
      correct: 2,
    },
    reteach:
      "When evaluating any school or city decision, resist jumping straight to 'for' or 'against.' Lay out a simple four-column map: Stakeholder Group, Likely Benefit, Likely Cost or Barrier, and Still Needs Consultation. Fill in at least four distinct groups—especially people with less institutional power or time to attend evening meetings. Then craft your recommendation so it clearly states why you chose that path and what concrete safeguard reduces harm for the groups carrying the biggest burden.",
    transfer: {
      setting: "City parks budget hearing",
      prompt:
        "A city council proposes converting two public tennis courts into a fenced dog park funded by park maintenance reserves. Teen tennis teams use the courts after school, apartment pet owners lack nearby green space, and wheelchair users note the park's only accessible paved loop borders the proposed fence. Which recommendation best accounts for stakeholder effects?",
      choices: [
        "Convert one court with a wide accessible path, keep one for teens, and consult both groups first",
        "Approve converting both courts right away because neighborhood pet owners ran the largest online petition",
        "Block every park maintenance proposal permanently so neither pet owners nor skaters see any facility updates",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A school district considers moving all high-school start times 45 minutes later to align with teen sleep research. Benefits include better teen alertness and fewer morning crashes; costs include later athletic practices and disrupted sibling-pickup schedules for working families; bus-driver unions have not yet been surveyed. Which civic recommendation demonstrates complete stakeholder tracing?",
      choices: [
        "Back later start times pending bus-driver input and low-cost sibling care, naming gains and costs",
        "Adopt the later schedule right away without surveying transit drivers or addressing after-school pickup",
        "Dismiss adolescent sleep research altogether because any policy carrying one trade-off cannot be studied",
      ],
      correct: 0,
      rubric: {
        what: "tracing policy consequences across multiple stakeholder groups and recommending a balanced path",
        notYet:
          "Considers only one group's perspective or recommends a path while ignoring visible burdens and unconsulted stakeholders.",
        partly:
          "Names benefits and costs for two groups, needing prompting to identify missing voices or propose a mitigation step.",
        yes: "Maps benefits, burdens, and consultation gaps across multiple stakeholder groups and justifies a balanced recommendation via chart, text, speech, or AAC.",
      },
    },
  },

  "aivo.social.11.write-accommodation-needs": {
    materials:
      "work-conditions self-audit card, HS-to-college-to-workplace access pathway chart, functional statement template, and digital or AAC draft",
    stimulus:
      "Access Conditions & Request Pathways — High School vs. College vs. Workplace\n• Functional Statement Formula: [Task/Condition] + [Specific Barrier] + [Practical Adjustment]. Example: 'During multi-step lectures or trainings, rapid spoken lists overload processing; written summaries or slide outlines beforehand help me capture details accurately.'\n• High School (IDEA / Section 504): District identifies and schedules annual IEP/504 reviews.\n• College / Technical School (ADA / Section 504): Student initiates contact with the Disability Services / Accessibility Office, provides documentation, and shares approved accommodation letters with instructors.\n• Workplace (ADA Title I): Employee initiates an interactive process with HR or a supervisor to establish reasonable accommodations for essential job duties.",
    teach:
      "In high school, teachers and case managers typically track your IEP or 504 plan and schedule review meetings automatically. The moment you step into college, technical training, or employment, that system flips: you become the driver who articulates what conditions help you produce your strongest work and contacts the exact office authorized to set up supports. Writing out your access profile clearly in Grade 11 prepares you for that handoff. Focus on concrete environmental and task conditions—quiet space, captions, written checklists, extended testing time, AAC or screen-reader compatibility—paired with the right destination office: Disability Services on campus, or HR and your supervisor at work.",
    guided: {
      prompt:
        "Using the Access Conditions & Request Pathways chart, where should an incoming community-college student go FIRST to arrange official extended exam time and digital accessible textbooks?",
      choices: [
        "Wait until midterm exam grades post and ask a classmate to discuss testing adjustments informally",
        "Contact the campus Disability Services office before classes start with supporting documentation",
        "Mail their old high-school attendance folder directly to the campus bookstore checkout desk",
      ],
      correct: 1,
      hint: "Check the College / Technical School row in the chart to see who initiates formal academic accommodations and which office approves them.",
    },
    practice: {
      prompt:
        "Which written accommodation statement best follows the clear Functional Statement Formula without requiring unnecessary personal medical narration?",
      choices: [
        "Please make classroom work lighter since noisy lecture halls feel overwhelming",
        "I held a 504 plan since fourth grade, so professors automatically supply supports",
        "With four-plus spoken steps, a written checklist or digital task board keeps my work accurate",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each transition setting to the accurate pathway for requesting formal accommodations.",
      pairs: [
        ["Public high school IEP or 504 team", "School district schedules formal annual reviews with family and student"],
        ["Community college or four-year university", "Student registers with Disability Services and delivers letters to professors"],
        ["Paid employer covered by ADA Title I", "Employee engages HR or supervisor in an interactive accommodation process"],
        ["State licensing or standardized certification exam", "Applicant submits accommodation request ahead of exam registration deadline"],
      ],
    },
    check: {
      prompt:
        "Why is it helpful for a Grade 11 student to distinguish between general helpful preferences (like preferring morning shifts) and formal barrier-removing accommodations (like captions or written procedures)?",
      choices: [
        "Showing how a tool removes a concrete barrier helps Disability Services and HR approve supports clearly",
        "College orientation policies legally bar incoming students from naming preferences on class times",
        "Private employers only review accommodation requests whose equipment expenses top one thousand dollars",
      ],
      correct: 0,
    },
    reteach:
      "Build your personal access sheet in two crisp columns before graduation. In Column 1, describe the work conditions where you perform best using plain, practical language: lighting or sound setup, written versus spoken directions, pacing or check-in tools, assistive technology, or AAC communication time. In Column 2, list the exact office that handles requests in your target setting—Campus Accessibility Services for college, HR or your direct supervisor for work, and the testing board weeks ahead for certification exams. Having both columns written down turns self-advocacy into a calm, repeatable routine.",
    transfer: {
      setting: "Community college orientation desk",
      prompt:
        "During dual-enrollment orientation at a technical college, Jordan wants screen-reader compatible PDFs and a reduced-distraction testing room for his fall anatomy course. He brings a printed one-page summary of his access needs. What is his clearest next move?",
      choices: [
        "Assume his high-school counselor transferred his IEP automatically and skip visiting support desks",
        "Book an intake with campus Accessibility Services to establish accommodation letters before Week 1",
        "Ask the student-union cafeteria supervisor to email his anatomy instructor about exam seating",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Elena works best in quiet lighting with written shift sequences and captions on training videos, and plans to enter a medical-lab certificate program while working part time at a clinic. Which draft completes the full skill of documenting conditions and request routes?",
      choices: [
        "Note 'I need occasional extra help with labs and clinic work' without naming tools or offices",
        "Wait until the second month of classes to tell instructors she used a high-school IEP previously",
        "List written procedures, captions, and low-glare lighting alongside College Disability Services and Clinic HR",
      ],
      correct: 2,
      rubric: {
        what: "writing clear functional accommodation needs and identifying college and workplace request offices",
        notYet:
          "Describes support needs vaguely or assumes high-school IEP teams automatically transfer accommodations to college or work.",
        partly:
          "Lists specific work conditions clearly, needing a prompt to identify the exact college or workplace office and request process.",
        yes: "Articulates concrete functional conditions and accommodations alongside accurate college Disability Services and workplace HR request routes via writing, text, speech, or AAC.",
      },
    },
  },

  // ===========================================================================
  // GRADE 12 SOCIAL-EMOTIONAL LEARNING (14 skills)
  // ===========================================================================

  "aivo.social.12.assess-community-need": {
    materials:
      "community listening interview guide, field-observation log, evidence-to-action chart, and multilingual or AAC survey cards",
    stimulus:
      "Oakridge Transit Corridor Listening Summary — 32 Rider Interviews & 4-Evening Stop Observations\n• Initial Student Assumption: Riders probably want a brand-new smartphone app showing live bus arrivals.\n• Actual Local Evidence:\n  - 27 of 32 riders (84%) identified broken overhead lighting, missing Spanish/Vietnamese route signs, and zero sheltered seating at the clinic transfer stop as their top daily barriers.\n  - 21 riders already used free SMS bus-stop text codes or printed pocket schedules (many carry limited data plans).\n  - 4 of 32 requested bicycle lock racks; only 3 of 32 wanted a new smartphone app.\n• Direct Observation: Older adults and wheelchair users waited in unlit rain for 18 minutes during the 6:15 PM clinic shift change.",
    teach:
      "Well-intentioned service projects often miss the mark because planners start with a cool solution—like designing an app—before listening to the people who live with the issue daily. Assessing a community need starts with direct evidence gathered through respectful interviews, accessible written or multilingual surveys, and structured on-site observation. Notice how the Oakridge transit data overturned the initial guess: building another app would have served barely three riders while leaving 84 percent waiting in unlit rain without clear route signs. Grounding your proposal directly in what residents report respects community expertise and directs scarce time and funding toward real relief.",
    guided: {
      prompt:
        "Review the Oakridge Transit Corridor Listening Summary. Which youth-led civic proposal fits the actual evidence gathered from riders and evening observations?",
      choices: [
        "Devote the entire youth grant to coding another smartphone app since students enjoy mobile design",
        "Partner with transit and clinics to fix stop lighting, add sheltered seating, and post multilingual signs",
        "Run a neighborhood poster campaign urging commuters to purchase costlier unlimited mobile data plans",
      ],
      correct: 1,
      hint: "Compare what 27 of 32 riders reported and what observers saw at 6:15 PM against the initial student assumption.",
    },
    practice: {
      prompt:
        "Before proposing a senior capstone project for an affordable senior-housing complex, Maya wants to understand residents' actual priorities. Which inquiry plan gathers credible, inclusive evidence?",
      choices: [
        "Assume what residents need from an online video trend and launch a supply drive right away",
        "Hold one brief five-minute interview with the building manager while skipping all resident conversations",
        "Host lobby chats using large-print and translated cards and observe common-room access twice",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each community-assessment action to the evidence-quality principle it upholds.",
      pairs: [
        ["Revising a project idea when 84 percent of interviewees name a different barrier", "Letting local data override assumptions"],
        ["Offering spoken interviews, written cards, and translated prompts at varied hours", "Including diverse community voices"],
        ["Watching a bus transfer stop during evening rush to log real wait conditions", "Verifying reports through observation"],
        ["Tying each budget item directly to a recurring resident theme", "Matching response to evidence"],
      ],
    },
    check: {
      prompt:
        "Why is combining structured observation with resident interviews stronger than relying on either method alone?",
      choices: [
        "Interviews reveal lived priorities while observation records concrete timing and physical barriers",
        "Silent observation lets student planners skip talking to residents whenever scheduling feels awkward",
        "Local city councils automatically reject community grants that pair resident quotes with field counts",
      ],
      correct: 0,
    },
    reteach:
      "Use the three-step sequence 'Listen, Look, Match' for any community project. First, Listen: ask open-ended questions across multiple times of day and communication formats—speech, large print, translation, or AAC—so you hear people directly affected. Second, Look: observe the space firsthand and record factual counts rather than impressions. Third, Match: point to specific interview themes and observation notes that justify every piece of your proposed response, and stay willing to drop your original guess when local evidence points elsewhere.",
    transfer: {
      setting: "Tenant association workshop",
      prompt:
        "A youth civic team visits an apartment complex assuming teens want a late-night gaming lounge. Interviews with 24 families and observations in the courtyard reveal that elementary kids lack quiet after-school homework tables and reliable printers, while teens want a mentored bike-repair rack. Which proposal follows the evidence?",
      choices: [
        "Launch the late-night gaming lounge anyway because the student team already printed promotional flyers",
        "Propose an after-school study-and-print nook plus a teen bike-repair rack, citing the 24 interviews",
        "End the neighborhood partnership immediately because residents disagreed with the team's first guess",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "After interviewing 19 pantry shoppers and observing two Saturday food distributions, Diego logs three findings: 15 shoppers carry groceries on foot without rolling carts, 12 request clearer allergen and ingredient labels in Spanish and Arabic, and zero shoppers asked for gourmet recipe booklets. Which capstone proposal best fits his findings?",
      choices: [
        "Print 400 English-only gourmet recipe booklets since editing and stapling them takes only one weekend",
        "Set aside shopper interviews and alphabetize the pantry stockroom shelves strictly by commercial brand",
        "Start a rolling-tote loan program and add bilingual allergen shelf tags matched to his field data",
      ],
      correct: 2,
      rubric: {
        what: "assessing a local community need via interviews and observation and matching a proposal to the evidence",
        notYet:
          "Proposes a preconceived solution without collecting resident input or ignores clear patterns reported in interviews.",
        partly:
          "Collects interviews or observations accurately, needing a prompt to drop unsupported assumptions and align the proposed action tightly to reported evidence.",
        yes: "Gathers accessible interview and observational evidence and proposes a realistic response grounded directly in what community members reported.",
      },
    },
  },

  "aivo.social.12.assess-own-growth": {
    materials:
      "Grade 9–12 work archive folder, side-by-side growth comparison chart, rubric evidence tags, and reflection log or AAC deck",
    stimulus:
      "Longitudinal Growth Archive — Priya's Saved High-School Artifacts (Grade 9 vs. Grade 12)\n• Collaboration Pair:\n  - Grade 9 Earth Science Log: 'My group argued about the slides so I stopped talking and turned in half my part late.'\n  - Grade 12 Capstone Mediation Memo: Drafted a shared 4-person task ledger, invited written feedback from quieter teammates, and resolved a timeline snag 5 days before presentation.\n• Revision & Feedback Pair:\n  - Grade 9 English Essay: Single unedited draft submitted with zero margin revisions despite teacher comments.\n  - Grade 12 Policy Brief: Three dated drafts showing tracked responses to peer critique, stronger source verification, and clearer section transitions.",
    teach:
      "Judging your own growth from memory alone is notoriously unreliable: on tough weeks it is easy to feel like nothing improved, while on easy days you might gloss over real skills you still want to sharpen. Comparing saved artifacts from Grade 9 alongside Grade 12 work gives you objective proof of how your capabilities evolved. Instead of vague claims like 'I got more mature,' concrete self-assessment names two specific skills—such as structured team conflict resolution and multi-stage revision—and points directly to observable changes between earlier and recent work. That evidence-backed awareness also prepares you to explain your track record credibly in interviews and advising meetings.",
    guided: {
      prompt:
        "Examining Priya's Longitudinal Growth Archive, which statement makes an evidence-backed claim naming two specific skills that changed between Grade 9 and Grade 12?",
      choices: [
        "Priya's later scores rose mainly because senior courses assign lighter rubrics than ninth-grade classes",
        "Priya grew more likable personally even though none of her saved artifacts document measurable skill shifts",
        "Priya built team coordination via shared task ledgers and multi-draft revision using peer feedback",
      ],
      correct: 2,
      hint: "Look at both artifact pairs in the archive and connect each specific Grade 9 baseline to its concrete Grade 12 evidence.",
    },
    practice: {
      prompt:
        "While reviewing his saved folders from ninth through twelfth grade, Marcus finds a Grade 9 email sent the morning an assignment was overdue asking for an indefinite extension, next to a Grade 12 email sent four days early attaching completed lab tables and proposing a concrete Friday turn-in. What specific skill growth does this pair document?",
      choices: [
        "Proactive self-advocacy—moving from overdue requests to early proposals backed by partial work",
        "Improved typing hardware—demonstrating mainly that his senior keyboard ran smoother than his freshman laptop",
        "Avoiding written emails altogether—confirming that messaging instructors becomes unnecessary by senior year",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each reflective statement to whether it provides concrete longitudinal evidence or remains an unsupported generality.",
      pairs: [
        ["In Grade 9 I skipped peer edits; my Grade 12 drafts track six substantive revisions from feedback", "Evidence-backed skill growth"],
        ["I guess I probably got a little smarter since freshman year somehow", "Vague unsupported claim"],
        ["My freshman lab logs omitted error checks; my senior shop checklist caught three wiring faults before testing", "Concrete before-and-after comparison"],
        ["Everyone naturally improves in high school so comparing old work does not matter", "Dismissing documented progress"],
      ],
    },
    check: {
      prompt:
        "Why is noticing an early struggle inside a Grade 9 artifact valuable rather than embarrassing during a Grade 12 growth assessment?",
      choices: [
        "Because hiring managers expect graduating seniors to have submitted error-free work since ninth grade",
        "Because an honest baseline proves later competence grew from deliberate, adaptable practice",
        "Because erasing every flawed freshman draft makes developmental progress easier for panels to verify",
      ],
      correct: 1,
    },
    reteach:
      "Treat your high-school work folder like time-lapse photography. Pull out two artifacts from Grade 9 or 10 and pair each with a Grade 12 piece in a similar skill area—communication, self-advocacy, revision, planning, or collaboration. Ask three plain questions: 'What did I do back then?', 'What concrete action do I take now?', and 'Which exact detail on the page proves the shift?' Naming two specific, proven changes builds honest confidence rooted in real evidence rather than empty self-praise.",
    transfer: {
      setting: "Senior portfolio defense panel",
      prompt:
        "During a senior portfolio conference, Devon presents using slides and an AAC board. A panelist asks how his communication and planning changed over high school. Which response best uses saved work to verify two specific skills?",
      choices: [
        "Remark 'I grew tremendously since ninth grade' while keeping every saved portfolio folder closed",
        "Present a single recent award certificate without comparing it against any earlier high-school work",
        "Contrast a Grade 9 outline with a Grade 12 timeline, plus an old teacher note with his AAC request",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Elena selects four saved items from high school: (1) a Grade 9 budget worksheet that miscalculated weekly food totals, (2) a Grade 12 club-treasurer ledger balanced to the cent, (3) a Grade 9 presentation rubric noting she read slides softly without pacing, and (4) a Grade 12 capstone rubric noting clear structured cues and audience Q&A. Which self-assessment summary fulfills the full skill?",
      choices: [
        "Names accurate budgeting and structured presenting, backed directly by Grade 9 vs. Grade 12 files",
        "Lists all four document titles alphabetically without explaining how her skills evolved across high school",
        "States that she excelled across every academic department without pointing to any specific artifact detail",
      ],
      correct: 0,
      rubric: {
        what: "assessing personal growth from Grade 9 to Grade 12 using saved artifacts to verify two specific skills",
        notYet:
          "Makes general claims about maturing without referencing earlier and recent saved work or naming specific changed skills.",
        partly:
          "References one saved artifact pair accurately, needing prompting to identify a second distinct skill or contrast Grade 9 and Grade 12 evidence clearly.",
        yes: "Compares saved Grade 9 and Grade 12 artifacts via speech, writing, slides, sign, or AAC to substantiate growth in two distinct skills.",
      },
    },
  },

  "aivo.social.12.defend-transition-decision": {
    materials:
      "transition decision memo template, runner-up comparison block, fallback trigger checklist, and financial-aid summary",
    stimulus:
      "Post-Graduation Transition Decision Memo — Tariq (Grade 12)\n• Primary Choice: 2-Year Associate Degree in Nursing (ADN) at County Technical College with Hospital Tuition Sponsorship ($2,400 net total out-of-pocket; 91% NCLEX pass rate; allows living at home near support network).\n• Strongest Runner-Up: Direct 4-Year BSN at Out-of-State State University (strong campus labs, yet $62,000 projected four-year debt and six-hour drive from family).\n• Why Primary Leads: Achieves RN licensure two years faster with minimal debt, after which the hospital funds an online RN-to-BSN completion degree.\n• Concrete Fallback Plan (Trigger: Sponsorship cohort waitlists by May 15): Complete 8-week summer CNA certificate, work part time at County Hospital for employee tuition benefits, finish transferable science prerequisites in Fall, and reapply for the Spring ADN intake.",
    teach:
      "Defending a major post-graduation transition decision in writing turns a high-pressure choice into a clear, testable plan. Strong decision memos cover three essential elements: transparent reasoning backed by cost, fit, and outcome evidence for your primary choice; an honest assessment of your strongest runner-up showing why it came second despite real strengths; and a concrete fallback plan tied to a specific trigger date or event. Planning a fallback is never pessimism—it is adult resilience, ensuring that an unexpected waitlist, lease snag, or financial-aid change launches you directly into a ready Plan B instead of leaving you stranded in August.",
    guided: {
      prompt:
        "Inspect Tariq's Transition Decision Memo. What makes his fallback plan genuinely actionable if the hospital sponsorship waitlists him?",
      choices: [
        "It sets a May 15 trigger and names concrete interim steps—CNA, hospital work, and prerequisites",
        "It promises casually that he will improvise another plan in September if sponsorship spots run out",
        "It commits him to leaving nursing permanently the moment a single county cohort opens a waitlist",
      ],
      correct: 0,
      hint: "Look at the Fallback Plan bullet—check whether it specifies a clear trigger and concrete next actions.",
    },
    practice: {
      prompt:
        "Sonia writes a transition memo defending her decision to accept a paid municipal IT apprenticeship right after graduation. She explains the pay and certifications clearly, yet leaves out any mention of her runner-up (Community College Cybersecurity Associate Degree) or what happens if budget cuts freeze the apprenticeship start date. How can she strengthen her written defense?",
      choices: [
        "Insert three paragraphs criticizing local community colleges so readers stop comparing other options",
        "Compare the Cybersecurity degree fairly and add a July 1 fallback into Fall evening college credits",
        "Trim the memo down to one line saying 'I enjoy technology' so advisors ask fewer follow-up questions",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each section of a written transition decision memo to the strategic purpose it serves.",
      pairs: [
        ["Citing net cost, licensure pass rate, and support fit for Option 1", "Grounded primary rationale"],
        ["Acknowledging real strengths and concrete drawbacks of Option 2", "Fair runner-up comparison"],
        ["Naming 'if funding letter does not arrive by June 1' as the pivot cue", "Clear fallback trigger"],
        ["Listing exact enrollment dates and interim work for Plan B", "Actionable contingency path"],
      ],
    },
    check: {
      prompt:
        "Why does fairly explaining the merits of your runner-up option actually make your defense of your primary choice MORE persuasive to advisors, parents, or scholarship panels?",
      choices: [
        "Because review panels routinely assign graduates to their second-choice program rather than their first",
        "Because describing a runner-up lets you leave out net-cost calculations for your preferred option",
        "Because weighing a strong alternative proves your choice came from real comparison, not impulse",
      ],
      correct: 2,
    },
    reteach:
      "Build any written transition defense around three crisp blocks: Why Option A, Why Not Option B (Yet), and If Plan A Shifts. In Block 1, show concrete evidence—money, schedule, supports, and career outcome—behind your top choice. In Block 2, give your runner-up a fair shake so readers see the exact trade-off that tipped your balance. In Block 3, write one 'If [specific trigger happens by date X], then I will [specific backup steps]' paragraph so you keep steady momentum under changing conditions.",
    transfer: {
      setting: "Scholarship renewal committee",
      prompt:
        "Applying for a local transition stipend, Malik must submit a written rationale for choosing an 18-month diesel-mechanics technical diploma over either direct warehouse work or a four-year mechanical-engineering degree. Which memo structure meets the full standard?",
      choices: [
        "Back the diploma with cost/wage data, weigh engineering as runner-up, and set a paid shop-helper fallback",
        "Write solely that he enjoys repairing engines while leaving the runner-up and contingency sections blank",
        "Submit a standard template praising four-year bachelor's degrees alongside a technical diploma application",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Keiko is deciding between moving into a shared apartment near a culinary college (Primary) and living at home while attending a local hospitality certificate program (Runner-Up), contingent on receiving a $6,000 regional grant by June 10. Which written summary demonstrates a complete transition decision defense?",
      choices: [
        "Declares 'I will attend culinary college no matter what' while omitting the June 10 grant contingency",
        "Defends culinary college via fit and grant-adjusted cost, weighs hospitality fairly, and sets a June 15 pivot",
        "Sketches five unrelated career interests without naming a primary pick, a runner-up, or a trigger date",
      ],
      correct: 1,
      rubric: {
        what: "defending a major transition choice in writing with evidence-based reasoning, runner-up analysis, and a triggered fallback plan",
        notYet:
          "States a transition preference without supporting reasoning, omits a realistic runner-up comparison, or lacks any fallback plan.",
        partly:
          "Explains primary reasoning and mentions an alternative, needing prompting to specify a concrete trigger and actionable steps for the backup plan.",
        yes: "Articulates a complete written or AAC-authored transition defense detailing evidence-based reasoning, fair runner-up trade-offs, and a concrete triggered fallback.",
      },
    },
  },

  "aivo.social.12.evaluate-contract-offer": {
    materials:
      "annotated job-offer and lease excerpts, red-flag inspection checklist, qualified-advisor directory, and highlighter or digital annotation tool",
    stimulus:
      "Annotated Agreement Excerpts — Obligations & Red-Flag Inspection\n• Excerpt A (Warehouse & Delivery Offer):\n  - Clause 1: '$18/hour base wage; employees must arrive 30 minutes early unpaid to unlock and load scanners before clocking in.' (Wage/labor law red flag)\n  - Clause 2: 'Classified as independent 1099 contractor, yet company dictates exact 8–5 shift schedule and uniform.' (Potential misclassification red flag)\n• Excerpt B (Studio Apartment Lease Addendum):\n  - Clause 3: 'Lease automatically renews for a full 12-month term unless tenant submits certified written notice 60 days prior to expiration.' (Binding notice obligation)\n  - Clause 4: '$350 non-refundable administrative move-in fee in addition to $950 security deposit; sign within 24 hours or hold is forfeited.' (Upfront cost + pressure tactic)",
    teach:
      "Signing your first apartment lease, job offer, or freelance contract carries binding legal and financial obligations that do not disappear just because a recruiter or landlord sounds friendly. Inspecting an agreement calmly means separating normal terms from red flags: mandatory unpaid work before clocking in, suspicious 1099 contractor labels for set-schedule shifts, automatic 12-month lease rollovers with strict 60-day written notice rules, non-refundable junk fees, or 'sign tonight or lose everything' pressure. You never have to decode dense legal prose solo—smart adults pause, list specific questions in writing, and consult a trusted advisor such as a tenant legal-aid clinic, state labor department resource, union representative, career counselor, or experienced family mentor before signing.",
    guided: {
      prompt:
        "Inspect Excerpt A (Warehouse & Delivery Offer). Which pair of details represents serious wage and classification red flags requiring verification before signing?",
      choices: [
        "Offering an $18 hourly base wage alongside predictable daytime 8–5 weekday warehouse hours",
        "Mandatory unpaid pre-shift setup and classifying a fixed-schedule worker as a 1099 contractor",
        "Providing company barcode scanners and expecting regular on-time attendance during scheduled shifts",
      ],
      correct: 1,
      hint: "Check Clauses 1 and 2 in Excerpt A—look for unpaid required duties and mismatched worker classification.",
    },
    practice: {
      prompt:
        "A leasing agent hands Jordan a 14-page apartment lease containing Clause 3 (60-day certified written non-renewal notice or automatic 12-month rollover) and pushes Jordan to sign on the spot within ten minutes. What is Jordan's wisest response?",
      choices: [
        "Take a copy overnight, mark the 60-day notice and fees, and consult tenant legal aid before signing",
        "Sign right away to keep rapport warm, trusting landlords rarely enforce automatic rollover paragraphs",
        "Cross out disliked paragraphs privately with ink after signing without securing a countersigned copy",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each agreement clause or situation to the most appropriate qualified person or resource to consult before signing.",
      pairs: [
        ["Lease includes automatic 12-month renewal and vague repair responsibility", "Local tenant rights or legal-aid clinic"],
        ["Job offer requires unpaid opening tasks and 1099 tax status for set shifts", "State labor department helpline or employment counselor"],
        ["Campus housing contract conflicts with financial-aid disbursement dates", "College financial-aid or housing advisor"],
        ["First unionized hospital shift offer lists differential pay tiers", "Union steward or HR benefits representative"],
      ],
    },
    check: {
      prompt:
        "Why is an artificial 'sign within 24 hours or the deal vanishes forever' demand treated as a warning sign when evaluating contracts or offers?",
      choices: [
        "Because legitimate residential leases and employment offers are prohibited from lasting over six months",
        "Because valid rental and employment agreements require formal notarization by a county judge on weekends",
        "Because rush deadlines stop you from reading binding terms carefully or consulting a qualified advisor",
      ],
      correct: 2,
    },
    reteach:
      "Never treat a contract signature like clicking 'Accept' on a video game update. Run a four-point check on every lease, job offer, or training agreement before your pen touches paper: (1) Money & Fees—total upfront cost, pay rate, deductions, and whether required prep time is paid; (2) Exit & Renewal—exact notice deadlines, break fees, or auto-rollover clauses; (3) Ambiguous or Unlawful Terms—blank spaces, verbal promises missing from the page, or unpaid labor; and (4) Second Pair of Eyes—name one qualified advisor (legal aid, career counselor, labor board, trusted mentor) to review your flagged questions.",
    transfer: {
      setting: "Off-campus apartment signing",
      prompt:
        "Before signing a shared off-campus lease, Priya notices the landlord verbally promised 'free parking and utilities included,' yet the written lease lists parking at $75/month and states 'tenant pays all water and electric.' What should Priya do before signing?",
      choices: [
        "Sign the printed lease right away since spoken hallway promises automatically override written clauses",
        "Pause signing, request written lease updates matching promised terms, and check with student legal aid",
        "Hand over the entire security deposit in cash without a receipt so the landlord recalls the verbal offer",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Andre receives an entry-level tutoring contract stating: '$22 per teaching hour; 45 minutes of unpaid lesson-prep required per session; $400 training-repayment fee if contractor leaves within 12 months; must return signed copy by 5:00 PM today.' Which response demonstrates skilled contract evaluation?",
      choices: [
        "Flag unpaid prep, the $400 exit fee, and same-day pressure, then consult a career or labor advisor",
        "Focus strictly on the $22 hourly rate and return the signed contract today to start working Monday",
        "Overlook the $400 repayment fee since contract exit penalties never apply to recent high-school grads",
      ],
      correct: 0,
      rubric: {
        what: "inspecting a lease, job offer, or contract for binding obligations and red flags and naming who to consult before signing",
        notYet:
          "Focuses only on headline pay or rent while overlooking binding renewal, fee, or wage red flags and signing under pressure.",
        partly:
          "Spots one unclear clause or fee accurately, needing prompting to request written clarification or identify a qualified advisor to consult.",
        yes: "Identifies concrete obligations and red flags in an offer, requests clear review time, and names appropriate qualified advisors before signing via text, speech, or AAC.",
      },
    },
  },

  "aivo.social.12.map-support-network": {
    materials:
      "four-quadrant post-grad support map, live-contact verification tracker, outreach message scripts, and emergency/community directory",
    stimulus:
      "Post-Graduation Support Map & Outreach Tracker — Naomi (Graduating Senior)\n• Quadrant 1 — Academic / Vocational: Campus Accessibility Advisor (Dr. Lin, room 210, email verified) -> LIVE CONTACT #1: Sent intro email May 4; intake booked May 14.\n• Quadrant 2 — Health & Practical Services: Riverside Community Clinic Patient Navigator (555-0148, open M–F 8–5) -> LIVE CONTACT #2: Called desk May 6; confirmed sliding-scale docs needed.\n• Quadrant 3 — Personal Allies: Aunt Carmen (weekly Sunday call), Former Shift Lead Ray (job reference + transit backup).\n• Quadrant 4 — Community & Belonging: Eastside Makerspace Tuesday Open Bench, Adaptive Climbing Meetup (first Thursday monthly).\n• Key Standard: A name pasted from a search engine is only a directory entry until you verify hours, access steps, and make real contact.",
    teach:
      "Graduating from high school removes an entire invisible scaffolding—counselors down the hall, familiar teachers, school nurses, and daily classmates—all in a single weekend. Building a post-graduation support map across four domains (academic/career services, health and benefits, personal allies, and community belonging) keeps you from relying on one overwhelmed friend or scrambling during an emergency. The step that makes a map genuinely usable is converting passive names on paper into verified live contacts before you need rescue. Sending two real outreach emails, making a phone or relay call, or visiting an intake desk in spring ensures you know actual office hours, required paperwork, and a real human name on the other side.",
    guided: {
      prompt:
        "Inspect Naomi's Support Map & Outreach Tracker. What turns Quadrants 1 and 2 from a generic list of possibilities into genuinely usable supports?",
      choices: [
        "Pasting two office web links into a notes app without checking eligibility rules or open intake hours",
        "Relying on Aunt Carmen alone to handle college accommodations, clinic billing, and makerspace access",
        "Making two real pre-grad contacts—booking her May 14 intake and confirming clinic sliding-scale docs",
      ],
      correct: 2,
      hint: "Look at the 'LIVE CONTACT' entries and the Key Standard note at the bottom of Naomi's map.",
    },
    practice: {
      prompt:
        "Three weeks before graduation, Owen has written ten impressive-sounding offices on his support map—including Vocational Rehabilitation, a credit-union financial coach, and a local welding guild—yet he has never contacted any of them. Which next step best operationalizes his map?",
      choices: [
        "Collect twenty additional unverified agency links in the document so his map appears comprehensive",
        "Contact two priority services—VR and the credit-union coach—this week via email, call, or AAC relay",
        "Wait until his first financial or job snag hits in autumn before checking whether offices take intakes",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each post-graduation support need to the quadrant of a balanced support map that covers it best.",
      pairs: [
        ["Setting up college testing accommodations or job-coaching services", "Academic and vocational services"],
        ["Confirming primary-care intake, prescriptions, or sliding-scale counseling", "Health and practical services"],
        ["Having a trusted mentor or relative to call for honest life advice", "Personal allies"],
        ["Finding a weekly board-game, sports, or makerspace group in a new neighborhood", "Community and belonging"],
      ],
    },
    check: {
      prompt:
        "Why is making live contact with two post-graduation services BEFORE a stressful moment arises much more effective than waiting until you feel overwhelmed?",
      choices: [
        "Calm advance outreach clears waitlists and paperwork so help is actually reachable when needed",
        "Neighborhood health clinics and college advising centers lock intake permanently right after June 1",
        "Early outreach guarantees graduates will never encounter routine paperwork or schedule snags later on",
      ],
      correct: 0,
    },
    reteach:
      "Think of your post-graduation support map like testing flashlights before the power goes out. First, sketch four boxes—Academic/Career, Health/Services, Personal Allies, and Community Belonging—so no single friend carries every role. Second, fill in real contact details, transit routes, and preferred communication options (email, text portal, phone, ASL/relay, or drop-in desk). Third, test at least two boxes live right now by sending an introduction, booking an intake, or attending one community open house so those bridges are already built before graduation day.",
    transfer: {
      setting: "First month in a new city",
      prompt:
        "Relocating two hours from home for an electrical apprenticeship, Maya already has her cousin's phone number and her union training hall address. To avoid isolation and practical bottlenecks, which two live contacts should she initiate during her first two weeks?",
      choices: [
        "Wait quietly for apartment neighbors to volunteer recommendations for clinics and weekend social clubs",
        "Depend exclusively on her cousin for medical appointments, union paperwork, and weekly social outings",
        "Message a local clinic to establish patient intake and attend one neighborhood rec or trade meetup",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Before finishing Grade 12, Sam maps four quadrants: Disability Services at his technical college, a local transit travel-trainer, his older sister, and a Saturday community radio volunteer group. Which final step completes the full skill of making his support map usable?",
      choices: [
        "Print the four-box map neatly and hang it on his bedroom wall without contacting any office until fall",
        "Send two live outreaches—booking Disability Services intake and radio orientation—and log their replies",
        "Remove the radio group and travel trainer since family members should cover every post-graduation need",
      ],
      correct: 1,
      rubric: {
        what: "mapping multi-domain post-graduation supports and turning two entries into verified live contacts",
        notYet:
          "Lists only one personal contact or leaves institutional and community entries unverified with no concrete outreach plan.",
        partly:
          "Maps supports across multiple domains accurately, needing a prompt to specify contact channels or initiate two real outreach steps.",
        yes: "Maps people, services, and communities across domains and completes or specifies two verified live contacts via email, phone, AAC, relay, or in-person visit.",
      },
    },
  },

  "aivo.social.12.negotiate-real-agreement": {
    materials:
      "interest-based negotiation worksheet, written agreement template, mutual-terms checklist, and 30-day review card",
    stimulus:
      "Written Shared Apartment & Study-Hours Agreement Draft — Leo & Samira\n• Leo's Core Interests: Works closing kitchen shifts returning at 11:45 PM; needs to shower, heat a quick meal, and wind down without feeling unwelcome.\n• Samira's Core Interests: Attends 8:00 AM nursing labs; needs quiet darkness from 10:30 PM to 6:30 AM and a clean kitchen sink before morning prep.\n• Agreed Mutual Terms:\n  1. Quiet Window (10:30 PM–6:30 AM): Leo uses earbuds, dim under-cabinet lights, and microwave rather than pans after 10:30 PM; Samira delays blender/vacuum use until 8:30 AM on Leo's sleep-in mornings.\n  2. Kitchen Reset: Both rinse and load dishes before leaving the kitchen; shared staples split 50/50 on a visible whiteboard tally.\n  3. Review Check-In: 15-minute check-in on the 1st of next month to adjust any term that feels lopsided.",
    teach:
      "Informal handshakes and unspoken assumptions ('We'll just be chill about it!') are the fastest route to roommate resentment, unfair shift coverage, and broken project teams. Negotiating a real win-win agreement starts by naming each person's underlying core interests—like Samira's 8:00 AM lab sleep need and Leo's midnight post-shift meal need—rather than fighting over rigid demands. Once both sets of interests sit openly on the table, you brainstorm reciprocal commitments that protect both people, write the exact terms down clearly so nobody relies on memory, and include a built-in review date to tweak the agreement calmly if schedules shift.",
    guided: {
      prompt:
        "Inspect the Written Agreement Draft between Leo and Samira. Why does Clause 1 qualify as a genuine win-win rather than a one-sided compromise?",
      choices: [
        "It protects Samira's overnight quiet with earbuds while protecting Leo's morning sleep until 8:30 AM",
        "It forbids Leo from heating food after 10:00 PM so Samira never needs to adjust her morning kitchen habits",
        "It removes quiet hours altogether so both roommates negotiate volume spontaneously each morning and night",
      ],
      correct: 0,
      hint: "Notice what each roommate gives and receives inside Clause 1's quiet-window terms.",
    },
    practice: {
      prompt:
        "Two senior co-captains, Devon and Elena, are dividing responsibilities for a twenty-page robotics engineering notebook due in four weeks. Devon works Tuesday/Thursday evenings; Elena coaches youth swimming on Saturday mornings. Which written project agreement makes each party's commitments genuinely clear and enforceable?",
      choices: [
        "Agree informally that whoever feels less busy during week four will write whichever pages remain open",
        "Draft one clause requiring Devon to finish coding and writing while Elena joins only if her schedule clears",
        "Record exact section owners, Wednesday check-ins, a 72-hour buffer deadline, and an early-flag rule",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each clause inside a written roommate, shift, or project agreement to the negotiation element it establishes.",
      pairs: [
        ["Stating Leo's late shift finish alongside Samira's 8:00 AM clinical start", "Surfacing both parties' interests"],
        ["Trading quiet evening earbuds for quiet early-morning appliance delays", "Crafting reciprocal commitments"],
        ["Recording dish rules and cost splits in a signed shared document", "Making terms concrete in writing"],
        ["Scheduling a 15-minute review check-in thirty days after move-in", "Building a calm revision mechanism"],
      ],
    },
    check: {
      prompt:
        "Why is including a scheduled 30-day review check-in inside a written roommate or workplace shift agreement so valuable?",
      choices: [
        "Because informal housing and shift-swap documents become legally invalid after thirty calendar days",
        "Because planned check-ins normalize calm revisions as schedules shift before resentment builds",
        "Because scheduled reviews let one roommate overwrite shared norms privately without informing the other",
      ],
      correct: 1,
    },
    reteach:
      "Turn tense negotiations into durable written agreements using four plain steps. Step one: name what each person genuinely needs underneath their opening demand. Step two: trade across differences so both sides protect their top priority—like evening quiet swapped for morning quiet. Step three: put the exact commitments, boundaries, and numbers into writing where both people can review and sign or confirm by message/AAC. Step four: set a short review date on the calendar so revising the deal later feels like routine maintenance rather than conflict.",
    transfer: {
      setting: "Co-op shift-coverage roster",
      prompt:
        "At a campus coffee cart, student workers Kai and Tessa both want Friday evenings free, yet the cart must remain staffed Fridays from 4:00 to 8:00 PM. Kai prefers Sunday morning openings; Tessa prefers Saturday afternoons. Which written agreement resolves the conflict fairly?",
      choices: [
        "Alternate Fridays in writing, match each worker's off-Friday with preferred weekend hours, and review monthly",
        "Allow whichever worker messages the staff chat first on Friday noon to skip evening coverage without notes",
        "Schedule Tessa for every Friday evening all semester because Kai raised his preference earliest at orientation",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Preparing to share a two-bedroom apartment next fall, Mateo (who uses an AAC device and prefers predictable weekly chore schedules) and Noah (who works rotating retail shifts and likes hosting two friends on Saturdays) negotiate house norms. Which written agreement best reflects mutually acceptable terms?",
      choices: [
        "Skip writing house agreements down and promise to mention annoyances only once tempers run high",
        "Prohibit apartment guests year-round while leaving weekly chores strictly up to whoever notices mess first",
        "Write a Saturday guest window with 24-hour notice, shift-matched Sunday chores, receipt splits, and a review",
      ],
      correct: 2,
      rubric: {
        what: "negotiating mutually acceptable reciprocal terms and recording clear commitments in writing",
        notYet:
          "Produces a one-sided demand or vague verbal promise that leaves obligations ambiguous or ignores one party's core interest.",
        partly:
          "Identifies both parties' interests and proposes a compromise, needing support to specify concrete written terms or a review mechanism.",
        yes: "Negotiates clear, reciprocal win-win terms honoring each party's core constraints and records actionable commitments and review steps in writing or shared digital format.",
      },
    },
  },

  "aivo.social.12.negotiate-with-restating": {
    materials:
      "restatement dialogue cards, workplace and civic scenario prompts, looping-for-accuracy checklist, and AAC or text response board",
    stimulus:
      "Workplace Scheduling Dialogue — Café Shift Lead (Rosa) & Student Barista (Caleb)\n• Rosa's Statement: 'Friday 4 to 7 PM is our heaviest rush of the week. When two trainees were left alone last month after a last-minute drop, ticket times doubled and customers walked out. I can't keep approving Friday swaps unless I know two experienced baristas are locked in.'\n• Candidate Responses from Caleb:\n  - Response 1: 'You're basically saying students can never have a Friday off because you don't trust anyone here.'\n  - Response 2: 'It sounds like protecting smooth service during the 4–7 PM Friday rush with two experienced baristas—and avoiding last-minute gaps—is your top priority. Did I capture that accurately?' (Wait for Rosa's 'Yes' before proposing a verified swap with senior barista Hannah.)\n  - Response 3: 'Sure, whatever—anyway, can I leave at 3:30 PM next Friday for my senior recital?'",
    teach:
      "In most workplace and civic disagreements, people stop listening halfway through the other side's sentence because they are already rehearsing their own counter-attack. Negotiating with restating breaks that logjam: before you make a single ask or counter-offer, you summarize the other party's core concerns, constraints, and stakes in calm, accurate language—and check whether THEY agree you got it right. That simple confirmation step lowers defensiveness immediately because the other person knows you are solving their real problem alongside yours. Notice in Caleb's dialogue how Response 2 names Rosa's exact staffing constraint and asks for confirmation before proposing a qualified Friday swap.",
    guided: {
      prompt:
        "Compare the three candidate responses in the Café Scheduling Dialogue. Why does Response 2 open the door to a constructive negotiation while Responses 1 and 3 stall it?",
      choices: [
        "Response 2 agrees immediately to drop Caleb's senior recital so Rosa avoids editing the schedule",
        "Response 2 restates Rosa's staffing and rush priorities accurately and confirms before pitching",
        "Response 2 amplifies Rosa's stress so she feels guilty enough to grant an uncovered shift trade",
      ],
      correct: 1,
      hint: "Notice how Response 2 checks accuracy directly with Rosa before bringing up Caleb's request.",
    },
    practice: {
      prompt:
        "At a city planning hearing, a small-business owner tells student transit advocates: 'Removing six curb parking spaces for a protected bike lane worries me because my elderly bakery customers can't walk three blocks carrying heavy boxes.' Which opening reply best checks the owner's meaning to his satisfaction before offering a counter-proposal?",
      choices: [
        "Wait for a pause, then recite twenty climate charts proving urban street parking is outdated",
        "Inform the planning board that the baker dislikes cyclists and refuses to share public streets",
        "Check first: 'Your core priority is close curb access for older bakery shoppers carrying boxes—right?'",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each negotiation reply into whether it performs accurate restating or commits a listening breakdown.",
      pairs: [
        ["So your core constraint is having two certified lifeguards on deck before closing—did I catch that?", "Accurate restatement with check-in"],
        ["In other words, you think teenage employees are irresponsible and shouldn't request days off", "Distorted caricature"],
        ["I hear you, now let me explain why my request actually deserves first priority anyway", "Dismissive pivot before confirming"],
        ["Let me check—you want quiet halls after 9 PM while still letting night-shift tenants use laundry, correct?", "Verifying shared understanding"],
      ],
    },
    check: {
      prompt:
        "What is the critical final step right after you restate the other side's position in your own words?",
      choices: [
        "Ask 'Did I capture that accurately?' and let them confirm or clarify before you bargain",
        "Launch immediately into reading your own counter-demands so conversation energy never drops",
        "Echo every phrase word for word in a flat tone to prove you tracked their exact sentences",
      ],
      correct: 0,
    },
    reteach:
      "Think of restating before bargaining as confirming the exact math problem before solving it. Listen without interrupting—taking brief written notes or composing on your AAC/text tool if helpful. Then feed back the heart of their concern in neutral, respectful words: 'It sounds like [their main need/constraint] matters most here because [their reason]—am I reading that right?' Only once they say 'Yes, exactly'—or clarify one piece you missed—should you introduce a proposal designed to satisfy both their stated constraint and your own need.",
    transfer: {
      setting: "Neighborhood noise-ordinance roundtable",
      prompt:
        "During a community roundtable on outdoor teen concert permits, a retired neighbor says, 'I love seeing young musicians perform, yet last summer bass speakers shook my windows past 10:30 PM on work nights.' How should student organizer Priya respond first before proposing an 8:30 PM sound curfew?",
      choices: [
        "Cut in immediately to claim the amplifiers stayed quiet and insist nearby residents exaggerated",
        "Circulate a petition pushing the city council to approve live park concerts until midnight weekly",
        "Confirm first: 'You support youth music, and your boundary is stopping late weeknight bass—fair?'",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "An auto-shop supervisor tells apprentice Owen, 'I hesitated to let you lead brake inspections because any missed caliper bolt creates a serious liability risk for the customer and our shop license.' Which complete two-step move demonstrates negotiating with restating?",
      choices: [
        "Insist defensively that he never forgets bolts and demand solo brake assignments starting tomorrow",
        "Confirm the supervisor's zero-error safety priority first, then propose a lead-tech co-signed checklist",
        "Nod quietly without checking understanding, then ask another mechanic to pass him brake orders anyway",
      ],
      correct: 1,
      rubric: {
        what: "accurately restating the other party's position to their satisfaction before proposing negotiation terms",
        notYet:
          "Jumps straight into counter-demands, ignores the other party's constraints, or paraphrases them in an exaggerated, accusatory tone.",
        partly:
          "Summarizes part of the other side's viewpoint neutrally, needing a prompt to check for their confirmation before bargaining.",
        yes: "Restates the other side's core concern accurately via speech, writing, sign, or AAC, checks for satisfaction, and connects the ensuing proposal directly to those concerns.",
      },
    },
  },

  "aivo.social.12.personal-decision-rules": {
    materials:
      "values-to-rules translation worksheet, decision-boundary cards, ethical scenario strips, and personal review log",
    stimulus:
      "Actionable Personal Decision Rules — Maya's Transition Charter\n• What Makes a Rule Actionable: Translates a broad value into a concrete 'When X happens, I will / will not Y' boundary paired with a real example.\n• Rule 1 (Safety & Integrity): 'I will not sign off on food-safety or equipment inspection logs I did not personally verify, even during a rush.' Example: Declining a coworker's request to initial the fridge temp sheet sight unseen.\n• Rule 2 (Digital & Relational Consent): 'I will not forward private messages, photos, or health details about another person without their explicit consent.' Example: Refusing to share screenshots of a classmate's private DM in a group chat.\n• Rule 3 (Financial Protection): 'I will wait 48 hours and verify written terms before agreeing to any recurring payment or loan over $50/month.' Example: Pausing an aggressive gym or phone-upgrade sales pitch until reading cancellation terms.",
    teach:
      "Abstract values like 'integrity,' 'respect,' or 'financial wisdom' sound admirable on a wall poster, yet under social pressure or workplace rush they are surprisingly easy to bend in the moment. Personal decision rules convert those values into bright, pre-decided lines you will not cross—stated in clear behavioral terms ('When X occurs, I will / will not Y') with a concrete example for each. Because you wrote the rule calmly ahead of time, you do not have to renegotiate your ethics from scratch at 9:00 PM when a manager pressures you to cut a safety corner or a friend pushes you to forward someone's private photo. Reviewing your rules annually keeps them aligned with adult responsibilities.",
    guided: {
      prompt:
        "Inspect Maya's Transition Charter. What separates her three personal decision rules from vague value slogans like 'Be honest' or 'Be smart with money'?",
      choices: [
        "They remain intentionally vague so she can stretch them freely whenever supervisors or friends push",
        "They outline formal disciplinary rules for coworkers instead of setting boundaries for Maya herself",
        "Each states an observable line ('I will / will not...') paired with a high-pressure example",
      ],
      correct: 2,
      hint: "Notice the exact sentence structure and concrete example included under Rules 1, 2, and 3.",
    },
    practice: {
      prompt:
        "Devon values privacy, workplace safety, and steady financial habits. Which drafted statement functions as an actionable personal decision rule rather than a vague wish?",
      choices: [
        "I will not use job-site ladders or power tools without safety gear, even when a shift runs late",
        "I intend to keep making mostly responsible everyday choices whenever my weekly schedule feels calm",
        "I aim to stay a generally loyal, thoughtful, and cautious young adult across new workplaces",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each core young-adult value to the concrete, actionable decision rule that puts it into practice.",
      pairs: [
        ["Digital consent and relational trust", "Never share private photos, screenshots, or access needs without explicit permission"],
        ["Financial self-protection", "Wait 48 hours and verify total written fees before signing recurring commitments over $50"],
        ["Workplace safety and honesty", "Never falsify safety checklists, hours worked, or inventory counts under pressure"],
        ["Academic and creative integrity", "Credit every collaborator and source accurately instead of submitting unattributed work"],
      ],
    },
    check: {
      prompt:
        "Why does pairing each personal decision rule with one concrete example strengthen its usefulness during real transition moments?",
      choices: [
        "Because personal ethical charters carry formal court standing only once examples are attached",
        "Because rehearsing a realistic trigger helps you spot a crossing line immediately under pressure",
        "Because writing down one sample scenario prevents difficult dilemmas from occurring after high school",
      ],
      correct: 1,
    },
    reteach:
      "Build three personal decision rules you can actually carry into work, college, and friendships using a simple two-part formula. Part 1 (The Bright Line): 'Because I value [value], I will not [specific behavior] / I will always [specific safeguard].' Part 2 (The Stress Test): name one realistic situation—like a rushed shift, a pushy salesperson, or a tense group chat—where that rule will be tested. Pre-deciding your bright lines while calm protects your autonomy when real-world pressure rises.",
    transfer: {
      setting: "First freelance design contract",
      prompt:
        "A local event promoter asks senior graphic designer Amara to copy a rival band's copyrighted logo with minor color tweaks and promises cash 'off the books' if she sends the file tonight. Applying actionable personal decision rules, which response holds her boundary cleanly?",
      choices: [
        "Decline copying protected art and require a written invoice for original work, keeping both rules",
        "Copy the rival design once because written ethical charters apply strictly to full-time office jobs",
        "Send the tweaked file silently tonight and reflect next week on whether copyright rules fit her",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Nora wants to finalize three personal decision rules before graduating and starting a clinic reception job plus sharing an apartment. Which draft completes the full skill with three distinct values-based lines and matching examples?",
      choices: [
        "Writes '1. Be kind, 2. Work steadily, 3. Stay safe' with zero boundary statements or test cases",
        "Copies three dress-code paragraphs from the clinic handbook without tying them to personal values",
        "Sets three bright lines—patient privacy, 48-hour debt pause, no roommate gossip—each with an example",
      ],
      correct: 2,
      rubric: {
        what: "writing three actionable values-based personal decision rules paired with concrete examples",
        notYet:
          "Lists abstract values alone without stating clear behavioral boundaries or realistic examples of how they apply.",
        partly:
          "Writes one or two actionable boundaries clearly, needing prompting to finish all three rules or pair each with a concrete test example.",
        yes: "Authors three distinct values-based decision rules with clear behavioral lines and realistic examples via writing, cards, speech, or AAC.",
      },
    },
  },

  "aivo.social.12.plan-culture-learning": {
    materials:
      "30-day workplace observation log, question-timing matrix, role-guide directory, and onboarding notes or AAC prompt card",
    stimulus:
      "30-Day Workplace Culture Learning Plan — Medical Records Office Onboarding\n• What to Observe Quietly (Week 1): How staff flag urgent vs. routine requests (instant message vs. email), exact break/lunch rotation habits, desk noise/headphone norms, and handoff etiquette between shifts.\n• Who to Observe & Ask:\n  - Onboarding Buddy (Tasha): Best for day-to-day workflow norms, break logistics, and unwritten etiquette.\n  - Direct Supervisor (Mr. Alvarez): Best for role priorities, performance expectations, and formal policy or accommodation questions.\n  - Senior Clerk (Ben): Best for accurate filing habits and cross-department handoffs.\n• When to Ask Questions: Save non-urgent 'how does this team prefer X?' questions in a notepad for the 10-minute end-of-shift huddle or scheduled Friday check-in; ask safety/privacy questions immediately.",
    teach:
      "Every workplace has two handbooks: the printed orientation packet and the living daily culture—how teammates signal urgency, when people actually take breaks, whether questions work better by message or quick huddle, and what makes shift handoffs smooth. Walking into a new job assuming it runs just like high school—or guessing blindly without checking—creates avoidable friction. A structured culture-learning plan lays out three practical decisions ahead of time: WHO to watch across distinct roles, WHAT specific norms to observe and clarify, and WHEN to ask questions so you gather insight respectfully without interrupting peak workflow.",
    guided: {
      prompt:
        "Using the 30-Day Workplace Culture Learning Plan, when is the strongest time for a new clerk to ask Tasha (onboarding buddy) about preferred team email formatting versus asking about a suspected patient-privacy error?",
      choices: [
        "Save email formatting for the end-of-shift huddle, while raising patient privacy right away",
        "Raise both questions repeatedly while Tasha checks in three waiting clinic patients at the desk",
        "Hold back every question for a full month so coworkers assume the new clerk needs no onboarding",
      ],
      correct: 0,
      hint: "Look at the 'When to Ask Questions' line in the plan to separate routine norm questions from urgent safety or privacy checks.",
    },
    practice: {
      prompt:
        "During his first week at a neighborhood print-and-shipping shop, Mateo notices coworkers stop personal chatter whenever the counter bell rings twice, yet use casual humor while sorting boxes in back. He wonders whether wearing one noise-dampening earbud in the back room is acceptable. Who and how should he ask?",
      choices: [
        "Wear large over-ear headphones at the front counter without checking and see if management objects",
        "Ask his supervisor during a calm check-in whether one back-room earbud fits safety expectations",
        "Ask an unfamiliar shipping customer standing in line what the shop's staff headphone policy allows",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each culture-learning question in a new workplace to the best person or observation source.",
      pairs: [
        ["Which performance metrics matter most during my first 90 days?", "Direct supervisor at scheduled check-in"],
        ["How do teammates normally cover quick restroom or lunch breaks?", "Assigned onboarding buddy"],
        ["How does this team format daily shift handoff notes clearly?", "Observing a respected senior coworker's log"],
        ["Are urgent tasks flagged by chat ping, written ticket, or radio?", "Week-one quiet workflow observation"],
      ],
    },
    check: {
      prompt:
        "Why does keeping a small pocket notepad or phone/AAC question list during your first two weeks improve how coworkers experience your onboarding?",
      choices: [
        "Because company policies restrict new employees from asking more than one workflow question monthly",
        "Because writing questions down removes any reason to schedule feedback chats with your supervisor",
        "Because batching routine questions respects team focus while keeping urgent safety checks immediate",
      ],
      correct: 2,
    },
    reteach:
      "Treat your first thirty days in any new workplace like learning the rhythm of a new city—observe first, verify respectfully, and match your timing. Use three anchors: Who (supervisor for priorities, buddy for daily etiquette, respected veterans for craft), What (communication channels, break rhythm, urgency signals, handoff habits), and When (immediate for safety/compliance; batched into brief huddles or check-ins for routine norms). Asking curious, well-timed questions shows young-adult professionalism, never weakness.",
    transfer: {
      setting: "Apprenticeship machine shop",
      prompt:
        "Starting a paid machine-shop apprenticeship, Elena wants to learn unwritten expectations around borrowing shared calipers, cleaning workbenches before shift change, and asking journeyworkers for feedback. Which plan applies structured culture learning?",
      choices: [
        "Borrow unattended measuring tools freely on Day 1 and leave bench sweeping for the next shift crew",
        "Observe veteran cleanup habits in Week 1, log questions, and confirm bench norms at Friday debrief",
        "Ignore how experienced machinists work because every apprentice should invent solo bench routines",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Hired as a summer intake aide at a community recreation center, Carlos wants a concrete plan for learning the center's workplace culture during his first month. Which written plan covers all three components—who to observe, what to ask, and when to ask it?",
      choices: [
        "Lists three guides (director, lead clerk, senior aide), target norms, and closing-huddle vs. urgent timing",
        "Notes 'Watch everyone closely and ask whatever question comes up during peak afternoon front-desk rushes'",
        "Relies solely on the public website brochure before Day 1 and skips asking staff about unwritten habits",
      ],
      correct: 0,
      rubric: {
        what: "laying out a workplace culture-learning plan specifying who to observe, what to ask, and when to ask it",
        notYet:
          "Relies on guesswork or plans to interrupt peak workflow randomly without identifying guides, target norms, or timing windows.",
        partly:
          "Identifies people to observe or good questions to ask, needing prompting to align question timing with workflow or urgency.",
        yes: "Designs a structured culture-learning plan specifying distinct workplace guides, concrete norms to verify, and respectful timing windows via writing, cards, speech, or AAC.",
      },
    },
  },

  "aivo.social.12.portable-regulation-plan": {
    materials:
      "pocket or digital portable regulation card, early-cue checklist, setting-matched tool menu, and disclosure-tier selector",
    stimulus:
      "Portable Regulation Plan — Compact Card for College, Transit & Work\n• Early Overload Cues (Act at Level 2, Before Shutdown/Explosion): Tight jaw/shoulders, re-reading the same sentence three times, rising sound sensitivity, clipped one-word replies.\n• Context-Ready Strategies:\n  - Campus / Class: Step into quiet hallway alcove 4 minutes, wear subtle noise-dampening earplugs, sip cold water, review written notes.\n  - Workplace Shift: Use pre-agreed 5-minute stockroom/restroom reset, switch to written checklist, four slow exhales (4-in / 6-out).\n  - Transit / Public: Switch to saved calming playlist, grip cool keys or tactile band, use pre-typed text/AAC card if speaking feels hard.\n• Chosen Disclosure Tiers:\n  - Peers / Coworkers (Low): 'I focus better with a quick five-minute reset and written lists.'\n  - Supervisor / HR / Disability Services (Selective Formal): Formal accommodation request only where needed, zero unsolicited medical history.",
    teach:
      "Regulation strategies that work in a quiet high-school counselor's office do not automatically fit a busy café shift, a college lecture hall, or a delayed commuter train. A portable regulation plan translates what genuinely helps your nervous system into compact, setting-ready steps you can carry on a phone lock-screen note, wallet card, or AAC page. Three components make the plan hold up in adult life: spotting your own early cues while you still have steering control, matching discreet practical tools to each environment, and pre-deciding your exact disclosure tier so you never feel pressured into sharing private personal history just to take a brief reset.",
    guided: {
      prompt:
        "Inspect the Portable Regulation Plan card. Why does the plan pair early overload cues (like jaw tension and re-reading sentences) with brief setting-ready resets?",
      choices: [
        "Because holding off until full sensory shutdown clears makes written pocket cards unnecessary",
        "Because acting at a Level 2 cue lets a five-minute reset restore steadiness before stress peaks",
        "Because workplace teams expect employees to announce every physical stress cue aloud in meetings",
      ],
      correct: 1,
      hint: "Look at the parenthetical note in the Early Overload Cues line: 'Act at Level 2, Before Shutdown/Explosion.'",
    },
    practice: {
      prompt:
        "During a busy Saturday shift at a bookstore, Samira notices her shoulders locking up and checkout noises feeling sharp—her early overload cues. She wants to stay steady without disclosing private medical details to coworkers. Which action follows a well-designed portable regulation plan?",
      choices: [
        "Tell her lead neutrally she is taking her five-minute break, hydrate, exhale slowly, and use her list",
        "Push past every physical cue for four more hours while telling herself steady adults never pause",
        "Step off the checkout register without alerting anyone on shift and walk straight home mid-afternoon",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each component of a portable regulation plan to the real-world transition problem it solves.",
      pairs: [
        ["Listing personal Level 2 cues like re-reading lines or jaw tightness", "Catching rising load early"],
        ["Pairing discrete earbuds, water, and short alcove pauses to campus or work", "Adapting tools to adult settings"],
        ["Saving a pre-typed text or AAC card for high-stress transit delays", "Preserving communication under strain"],
        ["Scripting a brief neutral coworker line separate from formal HR requests", "Controlling personal disclosure tier"],
      ],
    },
    check: {
      prompt:
        "How does pre-selecting a 'chosen disclosure level' inside your portable regulation plan protect young-adult autonomy?",
      choices: [
        "It directs every classmate, instructor, and store customer to review your full clinical records",
        "It bars you from ever submitting formal accommodation requests through college or HR offices",
        "It pairs brief neutral phrases for daily peers with selective formal requests only when you choose",
      ],
      correct: 2,
    },
    reteach:
      "Design your portable regulation card so it fits on one phone screen or folded index card and travels everywhere you go. Box 1 names two or three early cues your body gives when strain is climbing—remembering that feelings of overload are neutral signals, never flaws. Box 2 lists discreet, realistic tools matched to campus, work, and public transit (hydration, brief step-out, sensory filter, paced exhale, text/AAC phrase). Box 3 sets your boundary on what you share: a short matter-of-fact line for coworkers or peers, and formal channels only when and if you decide.",
    transfer: {
      setting: "Long-distance commuter rail delay",
      prompt:
        "Stuck on a crowded, loud commuter train halted for forty minutes before a college orientation session, Devon notices rising auditory sensitivity and finds spoken conversation draining. Applying his portable regulation plan, what is his strongest sequence?",
      choices: [
        "Use noise-dampening earbuds, breathe slowly with water, and send a saved text or AAC delay note",
        "Remove his earbuds so every loud speaker message carries clearer and chat continuously with neighbors",
        "Abandon orientation altogether and discard his regulation card since rail delays stay unpredictable",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Before starting a community-college dental-assisting program and evening library job, Kai drafts a portable regulation plan. Which draft covers all three required elements—early signs, best setting-ready strategies, and chosen disclosure level?",
      choices: [
        "Jots only 'Stay calm under pressure' on a note card while omitting early cues, tools, or privacy tiers",
        "Lists early cues, context-fit tools (hydration pause, tactile ring, AAC note), and peer vs. formal tiers",
        "Sends a five-page medical summary to every classmate on Day 1 while naming zero coping strategies",
      ],
      correct: 1,
      rubric: {
        what: "creating a portable regulation plan naming early overload signs, setting-ready strategies, and chosen disclosure tiers",
        notYet:
          "Omits personal early warning signs, relies only on tools unusable in adult settings, or overlooks disclosure boundaries.",
        partly:
          "Identifies early signs or useful regulation tools, needing prompting to adapt strategies to workplace/campus contexts or clarify chosen disclosure levels.",
        yes: "Creates a practical, portable regulation guide naming early cues, realistic context-matched strategies, and intentional disclosure tiers via card, app, text, speech, or AAC.",
      },
    },
  },

  "aivo.social.12.post-grad-checkin": {
    materials:
      "biweekly self-check-in template, personal drift-signal list, tiered contact roster, and recurring calendar reminder",
    stimulus:
      "Post-Graduation Personal Check-In Protocol — Jordan's Transition Cadence\n• Recurring Rhythm: Every second Sunday at 7:00 PM (10 minutes via voice note, checklist app, or journal—always private, never graded).\n• Five Quick Check Questions: Sleep steadiness? Regular meals? Unopened bills/emails piling up? Meaningful human contact this week? Overall strain level (1–5)?\n• Early Drift Signals to Watch:\n  - Skipping regular meals two days in a row.\n  - Leaving texts from close allies unanswered for 7+ days.\n  - Missing two scheduled work, class, or laundry routines in one week.\n• Pre-Decided Contact Ladder:\n  - Tier 1 (Early Drift): Text accountability friend Maya ('Rough stretch—free for a 15-min walk or call Tuesday?').\n  - Tier 2 (Sustained Strain 2+ Weeks): Book advisor/mentor check-in or community clinic counselor.\n  - Tier 3 (Acute Crisis): Call/text 988 Lifeline or reach trusted emergency adult immediately.",
    teach:
      "After graduation, nobody calls home when you skip three morning classes, stop eating lunch, or isolate in your apartment for two weeks—the quiet freedom of adulthood also removes built-in safety nets. Designing a personal check-in routine replaces external monitoring with a compassionate, repeatable self-check you own. A workable check-in sets a light recurring cadence (like ten minutes every second Sunday), names three concrete behavioral drift signals that tell you life is getting heavy before a full crash arrives, and pre-assigns exactly who to message or call at each tier so reaching out requires zero guesswork when energy is low.",
    guided: {
      prompt:
        "Inspect Jordan's Post-Graduation Check-In Protocol. Why does Jordan specify concrete observable drift signals—like skipping meals two days straight or ignoring close friends for a week—instead of relying only on 'I'll ask for help if things get really bad'?",
      choices: [
        "Because personal wellness drift logs must be uploaded monthly to an employer's human-resources portal",
        "Because completing a biweekly checklist guarantees Jordan will never encounter sadness or work fatigue",
        "Because gradual isolation creeps in quietly, and concrete cues prompt early support while load is small",
      ],
      correct: 2,
      hint: "Think about how easy it is to rationalize stress when you have no clear markers telling you it is time to connect.",
    },
    practice: {
      prompt:
        "During his second month working full time after high school, Eli completes his Sunday ten-minute check-in and notices two of his personal drift signals flashing: three nights under five hours of sleep and ten days without messaging any friend or mentor. Using a tiered contact ladder, what is his strongest next move?",
      choices: [
        "Wait another two full months to see whether fatigue and isolation resolve on their own without outreach",
        "Activate Tier 1 now by messaging his check-in friend or mentor and protecting an earlier sleep window",
        "Turn off his biweekly reminder permanently because spotting drift signals makes him feel discouraged",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each situation in life after graduation to the appropriate tier on a personal support check-in ladder.",
      pairs: [
        ["First week of low energy and unopened messages piling up", "Tier 1: Reach out to peer ally or family check-in partner"],
        ["Three straight weeks of heavy exhaustion and falling behind in classes", "Tier 2: Connect with advisor, clinic counselor, or mentor"],
        ["Feeling unsafe or overwhelmed with thoughts of self-harm", "Tier 3: Contact 988 Lifeline or immediate emergency support"],
        ["Steady routines, balanced meals, and regular social contact", "Maintenance: Keep recurring biweekly check-in active"],
      ],
    },
    check: {
      prompt:
        "Why is writing out your exact Tier 1 and Tier 2 outreach messages or contacts BEFORE graduation much more effective than deciding whom to contact in the middle of a tough month?",
      choices: [
        "When energy drops, pre-saved contacts and a starter text remove friction so you actually reach out",
        "Close friends and mentors ignore outreach messages unless drafts were prepared six months beforehand",
        "Pre-saving phone numbers eliminates any reason to review your own sleep, meals, or workload weekly",
      ],
      correct: 0,
    },
    reteach:
      "Think of a post-graduation check-in routine like a car's dashboard gauges—not a moral report card. First, pick a calm, recurring ten-minute slot every week or two using whichever medium feels easiest (written checklist, voice memo, AAC log, or simple 1–5 ratings). Second, choose three honest personal drift signals—patterns in sleep, meals, isolation, or missed routines that tell you load is climbing. Third, tie those signals to pre-chosen people and services (ally, mentor/clinic, 988) so noticing a yellow dashboard light smoothly triggers support instead of shame.",
    transfer: {
      setting: "First term in residence hall",
      prompt:
        "Halfway through fall semester living in a college dorm, Priya notices she has missed two morning lectures, left laundry piled for three weeks, and stopped attending her Tuesday study club—matching her written drift signals. What shows her check-in routine working as intended?",
      choices: [
        "Stay isolated inside her dorm room until exams because missing two classes proves college is unsuitable",
        "Read the signals without shame, message her peer check-in ally today, and book a brief advisor chat",
        "Hold off on contacting anyone until her residence assistant notices her absence and knocks on the door",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Moving into a shared apartment for an electrical trade program, Malik designs his post-graduation check-in routine. Which design includes every essential part—recurring cadence, concrete personal signals to watch, and tiered contacts?",
      choices: [
        "Decides he will call his family only if he completely runs out of rent money or withdraws from school",
        "Installs four separate wellness apps without choosing a review day, personal drift cues, or named people",
        "Sets a biweekly Sunday review, names three drift cues, and assigns Tier 1, Tier 2, and 988 contacts",
      ],
      correct: 2,
      rubric: {
        what: "designing a post-graduation personal check-in routine naming review cadence, drift signals, and tiered contacts",
        notYet:
          "Relies on waiting for a major crisis without setting a check-in cadence, personal warning signals, or named support contacts.",
        partly:
          "Sets a check-in schedule or names helpful contacts, needing a prompt to link concrete drift signals to tiered outreach steps.",
        yes: "Designs a realistic post-grad check-in routine pairing a regular cadence, non-judgmental drift signals, and pre-chosen tiered contacts via journal, app, speech, or AAC.",
      },
    },
  },

  "aivo.social.12.post-grad-system": {
    materials:
      "primary-and-fallback system matrix, synced digital/paper calendar tools, bill-and-routine checklist, and backup alarm plan",
    stimulus:
      "Resilient Post-Grad Self-Management Stack — Primary Layer & Backup Layer\n• Layer 1 — Master Schedule: Primary = synced phone/computer calendar with color blocks -> Fallback = printed weekly Sunday sheet taped by the front door (survives dead phone battery or outage).\n• Layer 2 — Deadlines & Appointments: Primary = 72-hr and 24-hr push alerts -> Fallback = Tuesday 10-min weekly scan with roommate, mentor, or printed desk whiteboard.\n• Layer 3 — Morning Launch: Primary = phone alarm + clothes/bag/AAC packed night before -> Fallback = $12 battery bedside alarm + saved alternate bus/carpool route.\n• Layer 4 — Bills & Paperwork: Primary = 1st-of-month checklist + bank calendar -> Fallback = autopay set for minimum due + bank low-balance text alert.",
    teach:
      "Most self-management plans look great on a calm Sunday night and collapse the first Tuesday your phone dies, a bus gets canceled, or a migraine interrupts your normal evening reset. The difference between a fragile habit and an adult-ready system is a deliberate fallback layer. Designing your post-graduation stack means combining four everyday tools—a master calendar, layered reminders, repeatable routines, and bill/paperwork checks—while building a simple, low-friction backup for each one. When a backup bedside clock, printed Sunday sheet, or autopay minimum sits ready underneath your main tools, one broken link becomes a minor bump rather than a cascade of missed shifts and late fees.",
    guided: {
      prompt:
        "Inspect the Resilient Post-Grad Self-Management Stack. Why is pairing a synced digital calendar with a printed weekly Sunday door sheet stronger than relying on a smartphone calendar alone?",
      choices: [
        "If a phone dies or mutes, the visible door sheet still keeps shifts and routines clear at a glance",
        "Printed door schedules automatically notify college professors whenever a commuter train runs late",
        "Entry-level employers require new graduates to maintain three separate smartphone plans at home",
      ],
      correct: 0,
      hint: "Look at Layer 1's Fallback description—ask what happens on a morning when your phone stops cooperating.",
    },
    practice: {
      prompt:
        "Last month, Carlos relied exclusively on a single phone alarm to wake for his 6:30 AM warehouse shift and paid every bill manually whenever he remembered. One night a software update silenced his phone, making him an hour late, and he missed his $45 phone bill by four days. Which system upgrade adds genuine fallbacks?",
      choices: [
        "Promise himself to remember bill due dates mentally and turn his smartphone ringtone up slightly",
        "Resign from his 6:30 AM warehouse role immediately since early shifts cannot be managed reliably",
        "Add a battery bedside alarm, nightly bag prep, autopay minimums, and a 1st-of-month bill checklist",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each common single-point breakdown in adult routines to the practical fallback layer that prevents a domino effect.",
      pairs: [
        ["Phone battery dies overnight before an early shift", "Battery-powered bedside alarm clock"],
        ["Forgetting a recurring utility due date during exam week", "Autopay minimum plus low-balance alert"],
        ["Missing a single push notification for a financial-aid deadline", "Layered 72-hour and 24-hour alerts plus weekly calendar scan"],
        ["Morning transit bus canceled due to winter weather", "Saved alternate bus route or pre-arranged carpool contact"],
      ],
    },
    check: {
      prompt:
        "What makes a fallback routine realistic enough that you will actually maintain it after graduation?",
      choices: [
        "Scheduling two full hours of manual spreadsheet tracking every single weeknight right before sleep",
        "Keeping backups low-effort and automatic—like a battery clock, autopay, and a brief Sunday reset",
        "Switching to a different productivity app every Monday morning so the routine always feels novel",
      ],
      correct: 1,
    },
    reteach:
      "Stress-test your post-graduation management system with one simple question for every tool you use: 'What happens if THIS single piece breaks on my worst week?' If your calendar lives only on one phone, add a quick Sunday whiteboard or printed sheet. If reminders fire only ten minutes beforehand, add a 72-hour advance ping plus a weekly review slot. If morning launches rely on memory, pack bags and AAC/work tools the night before and back up your phone with a standalone alarm clock. Resilient systems expect messy days and catch you cleanly.",
    transfer: {
      setting: "Independent studio apartment move-in",
      prompt:
        "Moving into her first studio apartment while taking evening HVAC classes and working mornings, Tessa wants to ensure rent, tool kits, and class labs stay steady even during exhausting weeks. Which combination builds a complete system with fallbacks?",
      choices: [
        "Store every rent date and class lab purely in memory so phone notifications never interrupt study",
        "Rely strictly on her landlord to text whenever rent goes late while packing tools on shift mornings",
        "Pair a digital calendar with a fridge sheet, nightly tool-bag prep, early rent alerts, and backup clock",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Preparing for graduation into a full-time clinic clerk role plus one evening community-college course, Devon audits his self-management plan. Which plan integrates calendar, reminders, routines, and explicit fallbacks cleanly?",
      choices: [
        "Pairs a synced calendar and printed sheet, 72/24-hr alerts, nightly bag/AAC prep, battery clock, and autopay",
        "Installs one phone calendar without reminders, weekly reviews, or backup alarms to keep things unstructured",
        "Jots clinic shifts on loose paper notes scattered inside his bag with no bill checklist or backup routine",
      ],
      correct: 0,
      rubric: {
        what: "building an integrated post-graduation self-management system with calendar, reminders, routines, and explicit fallbacks",
        notYet:
          "Relies on memory alone or builds a single-tool routine with no fallback when one component breaks down.",
        partly:
          "Combines a calendar, reminders, and routines effectively, needing a prompt to add concrete low-effort backups for single points of breakdown.",
        yes: "Builds a complete post-grad management stack integrating calendar, layered reminders, repeatable routines, and realistic fallbacks via chart, app, text, speech, or AAC.",
      },
    },
  },

  "aivo.social.12.present-self-profile": {
    materials:
      "one-page transition self-profile template, two-minute talking-point cards, mock-interview prompt sheet, and AAC or slide deck",
    stimulus:
      "Two-Minute Transition Self-Profile Outline — Amara (Vocational Intake / Mock Interview)\n• Part 1 — Documented Strengths (with Proof): 'I bring strong inventory accuracy—I reconciled our 400-item school pantry log weekly with zero discrepancies—alongside calm bilingual English/Spanish front-desk support.'\n• Part 2 — Core Values & Commitments: 'I value reliability and clear communication; I show up ten minutes early, verify instructions before acting, and am working toward a medical-office billing certificate.'\n• Part 3 — Practical Support Conditions (Audience-Appropriate): 'I produce my best work when multi-step onboarding tasks come as a written checklist, training videos include captions, and I have a brief weekly feedback check-in during my first month.'\n• Delivery Options Honored Equally: Spoken summary, AAC voice/display, sign with interpreter, or walking through a clean printed one-pager.",
    teach:
      "Walking into a senior transition conference, vocational rehabilitation intake, college advising meeting, or job interview goes smoothly when you bring a concise, rehearsed self-profile you control. Instead of rambling through scattered facts or waiting for adults to talk about you in the third person, a strong two-minute profile links three focused parts: concrete strengths backed by real examples, your core commitments and direction, and the practical working conditions that help you contribute at your best. Whether you present aloud, use an AAC device, sign with an interpreter, or hand over a crisp one-page handout and point to each block, clear preparation keeps your voice at the center of your own transition.",
    guided: {
      prompt:
        "Review Amara's Two-Minute Transition Self-Profile Outline. Why is her Strengths section stronger than simply saying, 'I am a hard worker and a good people person'?",
      choices: [
        "Because hiring panels eliminate candidates whose opening overview runs shorter than ten full minutes",
        "Because she pairs specific strengths with concrete proof from reconciling a 400-item pantry log",
        "Because she includes private clinical evaluations right beside her weekly volunteer shift totals",
      ],
      correct: 1,
      hint: "Look closely at Part 1 to see what backs up her claims about inventory accuracy and front-desk support.",
    },
    practice: {
      prompt:
        "Preparing for a mock job interview at a municipal parks office, Noah wants to communicate his support needs accurately without over-sharing clinical labels or sounding apologetic. Using Amara's outline as a model, which phrasing works best?",
      choices: [
        "Warn the interview panel he struggles to remember duties and hopes supervisors excuse weekly errors",
        "Skip naming any helpful work conditions even when an onboarding lead directly asks how he works best",
        "State clearly: 'Written clipboard checklists and quick new-equipment check-ins keep my routes accurate'",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each prepared statement in a transition self-profile to the core pillar it communicates.",
      pairs: [
        ["Led captioning and accessibility checks for twelve student-council videos", "Evidence-backed strength"],
        ["Committed to punctual attendance and completing an electrical certificate", "Values and direction"],
        ["Performs strongest with written shift sequences and low-glare workspace", "Practical support conditions"],
        ["Sharing a clean printed one-pager alongside AAC talking points", "Accessible delivery format"],
      ],
    },
    check: {
      prompt:
        "During an IEP transition meeting or vocational intake, why is bringing a prepared one-page visual or digital self-profile helpful even if you speak comfortably?",
      choices: [
        "A brief handout anchors the meeting on your goals, cuts stress load, and leaves an accurate record",
        "Federal transition rules forbid graduating seniors from speaking unless reading from printed scripts",
        "Handing out a one-page summary automatically excuses candidates from follow-up interview questions",
      ],
      correct: 0,
    },
    reteach:
      "Structure your transition self-profile around three short index cards—or three sections on a single page or AAC deck—that take roughly two minutes total. Card 1 (Strengths + Proof): two things you do reliably well plus one real example for each. Card 2 (Values + Next Step): what you stand for and what program or role you are aiming toward. Card 3 (Support Conditions): the practical tools or communication setup that lets you shine, calibrated to the audience in the room. Practicing this brief triad aloud, via AAC, or with a mock interviewer makes self-advocacy steady and natural.",
    transfer: {
      setting: "Vocational rehabilitation intake meeting",
      prompt:
        "At his vocational rehabilitation intake meeting, Leo uses an AAC device paired with a one-page portfolio brief to advocate for a library-assistant placement. Which presentation covers all three elements of a useful self-profile?",
      choices: [
        "Have his parent answer every counselor question while Leo's prepared brief stays inside his backpack",
        "Share proven sorting accuracy, steady morning-shift goals, and supports (quiet desk, checklists, AAC time)",
        "Recite high-school report-card grades strictly without naming values, interests, or work conditions",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Preparing for a senior transition conference with her career counselor and prospective internship mentor, Zara wants to present a complete self-profile. Which brief hits every criterion—documented strengths, values/commitments, and practical support needs—in a clear, young-adult voice?",
      choices: [
        "Offers broad adjectives ('friendly and creative') while asking the mentor to guess needed supports",
        "Focuses strictly on early-grade school challenges while leaving out strengths, proof, or career goals",
        "Shares two proven strengths, healthcare-admin goals, and written/captioned onboarding supports cleanly",
      ],
      correct: 2,
      rubric: {
        what: "presenting a clear transition self-profile of documented strengths, values, and practical support needs",
        notYet:
          "Offers vague traits without examples, omits practical support conditions, or defers the entire profile to others.",
        partly:
          "Communicates strengths or support needs clearly, needing a prompt to link strengths to concrete proof or align support phrasing to the setting.",
        yes: "Presents a structured, audience-ready self-profile integrating proven strengths, core values/commitments, and practical support needs via speech, AAC, sign, slides, or printed handout.",
      },
    },
  },

  "aivo.social.12.semester-long-goal": {
    materials:
      "16-week milestone tracker, dated evidence portfolio folder, disruption-recalibration card, and budget or progress log",
    stimulus:
      "16-Week Self-Directed Goal Evidence Log — Keiko's Carpentry Starter Kit & Portfolio\n• Semester Goal: Save $640 ($40/wk × 16 weeks) for a certified carpentry starter tool kit AND complete 8 measured joinery portfolio pieces.\n• Weeks 1–8 Logged Evidence: $320 saved (8 bank-transfer receipts); 4 joinery builds logged with dated photos, cut lists, and shop-teacher feedback.\n• Week 9 Real-Life Disruption: Emergency $120 commuter-bike brake and wheel repair reduces savings balance from $320 to $200.\n• Revised Weeks 10–16 Recovery Plan (7 Remaining Weeks): Increase weekly transfer to $55/wk for 6 weeks ($330) + $35 in Week 16 ($365 added -> $565) + one Saturday $75 neighbor yard-cleanup job = $640 on target, while pacing the remaining 4 builds across Weeks 10–15.",
    teach:
      "Sustaining a meaningful personal goal across an entire sixteen-week semester is completely different from sprinting through a weekend assignment. Real life inevitably interrupts long goals: an unexpected bike repair, a week of flu, or a sudden shift change will knock a rigid plan off track. What separates students who finish from students who quietly quit after Week 9 is twofold: keeping concrete, dated evidence of progress (receipts, dated drafts, logged training sessions, measured builds) so momentum stays visible, and making calm, arithmetic-checked course corrections when setbacks happen instead of declaring the whole goal ruined.",
    guided: {
      prompt:
        "Inspect Keiko's 16-Week Goal Evidence Log after her $120 emergency bike repair in Week 9 dropped savings to $200. Does her revised Weeks 10–16 recovery plan actually reach her $640 goal?",
      choices: [
        "No—her adjusted transfers add only $250 total, leaving her $190 short of the tool-kit target",
        "No—paying $120 for emergency bike brakes proves she should abandon both her savings and builds",
        "Yes—$200 left plus $330 over six weeks, $35 in Week 16, and $75 from yard work equals $640",
      ],
      correct: 2,
      hint: "Add up every piece of Keiko's revised plan: $200 remaining + (6 × $55) + $35 + $75.",
    },
    practice: {
      prompt:
        "Halfway through a 16-week goal to build a six-piece digital illustration portfolio for technical-college admission, Owen catches a bad flu and falls two weeks behind on Piece 3. Which response best sustains his semester-long goal?",
      choices: [
        "Check completed Pieces 1–2, reset Weeks 10–16 milestones calmly, and keep logging dated drafts",
        "Abandon the illustration portfolio permanently because a two-week illness ruined his initial timetable",
        "Quit dating work-in-progress files and hope all six finished illustrations come together during finals",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each practice inside a 16-week self-chosen goal to the long-term sustainability function it serves.",
      pairs: [
        ["Saving dated transfer receipts, build photos, or practice logs each week", "Documenting verifiable progress"],
        ["Breaking a 16-week target into four 4-week milestone checkpoints", "Preventing end-of-term backlog"],
        ["Recalculating weekly transfers after an unplanned $120 repair bill", "Adapting plan without losing purpose"],
        ["Reviewing why the goal matters personally when mid-semester energy dips", "Reconnecting to core purpose"],
      ],
    },
    check: {
      prompt:
        "Why is keeping tangible, dated evidence—such as transfer screenshots, practice logs, or portfolio drafts—far stronger than relying on a mental estimate of how a semester goal is going?",
      choices: [
        "Because saving dated records prevents a student from ever adjusting an unrealistic weekly target",
        "Because logged proof shows real momentum on low days and catches small slips while fixes stay easy",
        "Because career advisors refuse to meet with seniors unless they file ten-page weekly goal essays",
      ],
      correct: 1,
    },
    reteach:
      "Treat a semester-long goal like steering a ship across four months rather than walking a tightrope where one wobble means game over. First, define a concrete finish line and divide it into clear weekly or biweekly milestones. Second, log simple dated proof every time you move forward—a bank screenshot, a photo, a completed practice exam, or a brief checklist entry. Third, expect at least one disruption between Week 1 and Week 16; when it arrives, review what you have already banked, adjust the remaining timeline calmly with real numbers, and keep moving toward your purpose.",
    transfer: {
      setting: "Entry-level certification prep cohort",
      prompt:
        "Preparing independently over 16 weeks for an IT support certification exam (12 study modules + 3 full practice tests), Samira completes 6 modules cleanly by Week 8, then picks up extra family shifts during Weeks 9–10 that cut study time in half. Which move demonstrates resilient semester-long goal management?",
      choices: [
        "Cancel her certification registration immediately since her original one-module-per-week pace shifted",
        "Skip Modules 7 through 10 completely and rely strictly on test-day guessing to pass the exam",
        "Trim Weeks 9–10 to one module, shift two light modules to open Saturdays, and keep all three tests",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Choosing a 16-week senior goal to log 32 accessible strength-and-mobility conditioning sessions (2 sessions/week) and track measurable endurance gains, Mateo completes 16 logged sessions in Weeks 1–8 before a mild wrist sprain forces two weeks of modified seated lower-body work in Weeks 9–10. Which plan fulfills sustaining a semester-long goal with logged evidence?",
      choices: [
        "Switch Weeks 9–10 to cleared seated lower-body sessions, log every date, and reach 32 by Week 16",
        "Stop recording workouts after Week 8 and quit conditioning altogether once his upper-body plan changed",
        "Ignore his mild wrist sprain completely and lift through pain without modifying exercises or logging",
      ],
      correct: 0,
      rubric: {
        what: "sustaining a self-chosen semester-long goal with dated evidence and adaptive course corrections",
        notYet:
          "Abandons the goal at the first disruption or provides no concrete dated evidence tracking progress over time.",
        partly:
          "Tracks several weeks of progress accurately, needing a prompt to recalculate milestones realistically or maintain dated proof after a setback.",
        yes: "Sustains a self-chosen 16-week goal with consistent dated evidence and calm, mathematically realistic adjustments when conditions shift via log, app, text, speech, or AAC.",
      },
    },
  },
};
