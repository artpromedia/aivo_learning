/**
 * Wave 4 Grades 9–10 Social-Emotional Learning lessons (`social-g9-10`, Harmony).
 *
 * Covers all 28 Grades 9–10 SEL skills (14 Grade 9 + 14 Grade 10) in
 * `k12w2-sel-9-12` across CASEL domains: self-awareness, self-management,
 * social-awareness, relationship-skills, and responsible-decision-making.
 *
 * Trauma-informed, neurodiversity-affirming secondary commitments:
 *   - A learner's own personal feelings and private reflections are NEVER
 *     graded as wrong; scored recognition checks evaluate strategy choices,
 *     communication framing, boundary/safety planning, and stakeholder or
 *     decision analysis in realistic third-person Grades 9–10 scenarios.
 *   - Spoken voice, AAC devices, typing/text, written notes, signing, visual
 *     cards, switch access, taking a regulation break, and choosing to pass on
 *     personal sharing are honored equally across lessons and rubrics.
 *   - Authentic Grades 9–10 high-school voice (ages 14–16): grounded in
 *     seminars, labs, clubs, first jobs, group chats, advisory conferences,
 *     transit, and civic life — zero childishness, zero timed/speed scoring.
 */

export const lessons = {
  // ===========================================================================
  // GRADE 9 SOCIAL-EMOTIONAL LEARNING (14 skills)
  // ===========================================================================

  "aivo.social.9.analyze-own-conflict-role": {
    materials:
      "three-column conflict replay log, cue-tracking reference card, and private reflection sheet",
    stimulus:
      "Debate Prep Conflict Log (Ninth-Grade Civic Seminar)\n• Setting: Two days before a mock town hall, Camille and Derek disagreed over whether to trim citations to fit the speaking slot.\n• Signals Camille noticed: Derek stopped talking, crossed his arms, and closed his laptop.\n• Signals Camille missed in the moment: Her own speaking volume rose, she cut across Derek's sentence twice, and she slid his printed note cards aside without asking.\n• Replay Question: Separating what you observed, what you did, and what you missed reveals what you can change next time.",
    teach:
      "After a tense disagreement, most people remember the other person's sharpest move first and overlook their own part in the buildup. Analyzing your own conflict role means replaying the sequence like a neutral observer instead of assigning total blame to either side. Start by naming the external signals you actually noticed, such as a partner going quiet or stepping back. Next, scan honestly for the signals you missed, including changes in your own volume, pacing, interruptions, or physical space. Naming both columns turns a frustrating clash into actionable information you can use to repair trust and handle the next disagreement differently.",
    guided: {
      prompt:
        "Review the Debate Prep Conflict Log. Camille initially recalls only that Derek shut his laptop and stopped contributing. Which detail belongs in her 'signals I missed' column when she reviews her own contribution?",
      choices: [
        "Interrupting Derek twice and sliding his note cards aside without asking",
        "Deciding afterward that Derek never cared about the civic seminar presentation",
        "Noticing that Derek crossed his arms and closed his laptop when citations came up",
      ],
      correct: 0,
      hint: "Separate what Camille observed Derek doing from the actions Camille herself overlooked during the exchange.",
    },
    practice: {
      prompt:
        "During robotics wiring, Devon got irritated when Priya double-checked his solder joints. Later he writes a brief replay note. Which reflection separates his observable actions from assumptions about Priya's motives?",
      choices: [
        "Priya always tries to prove she knows more than everyone else at the robotics build bench",
        "I sighed loudly and pulled the board away before asking why she checked it",
        "Because the lab room stayed loud all period, nobody could be accountable for snapping at partners",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Classify each conflict-replay entry as an external signal noticed, an overlooked personal contribution, or an unproven mind-reading assumption.",
      pairs: [
        ["Partner stopped making eye contact and gave one-word replies", "External signal noticed"],
        ["Talking over a teammate's pause while they typed on an AAC tablet", "Overlooked personal contribution"],
        ["Assuming a classmate delayed replying on purpose to make you look bad", "Unproven assumption"],
        ["Raising your voice and shifting the shared poster out of a partner's reach", "Overlooked personal contribution"],
      ],
    },
    check: {
      prompt:
        "Why does separating 'signals I noticed' from 'signals I missed' help a student repair a disagreement more effectively than replaying only the other person's mistakes?",
      choices: [
        "It guarantees the other person will immediately admit they caused the entire disagreement during homeroom",
        "It allows a student to step back from ever bringing up their own deadlines or needs in future group work",
        "It pinpoints concrete behaviors within your own control that you can own and adjust",
      ],
      correct: 2,
    },
    reteach:
      "Picture a conflict replay as a three-column table you can complete by writing, typing, voice note, or sorting visual cue cards. Column one records what you saw or heard happen on the outside—exact words, pauses, or body posture. Column two records your own moves, including tone shifts, pacing, or unspoken expectations you brought in. Column three marks the exact turning point you missed until afterward. Reviewing all three columns calmly keeps self-awareness focused on learning rather than self-criticism.",
    transfer: {
      setting: "student newspaper layout meeting",
      prompt:
        "At a ninth-grade newspaper meeting, Tessa changed Marcus's photo caption on the shared screen while he was still explaining his angle, and he walked out of the room. Which debrief statement accurately names Tessa's own missed signal?",
      choices: [
        "I edited his draft mid-sentence and missed that he had not finished explaining",
        "Marcus clearly dislikes editorial feedback and should request a different newspaper beat next term",
        "Because Marcus left the layout table right away, the page-design software must have caused the clash",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Returning to the Debate Prep Conflict Log, Camille prepares a short check-in message for Derek via note or conversation. Which statement reflects an accurate, accountable review of her own role?",
      choices: [
        "You closed your laptop on me yesterday, so please finish typing your citations before tomorrow's period",
        "I noticed you went quiet yesterday and realized I cut you off and moved your cards",
        "Everything calmed down once we stopped talking, so let's skip reviewing the clash and move on today",
      ],
      correct: 1,
      rubric: {
        what: "analyzing one's own contribution to a disagreement by distinguishing noticed signals from missed actions",
        notYet:
          "Attributes the disagreement entirely to the other person or describes motives without citing observable behaviors.",
        partly:
          "Identifies either an external cue noticed or one personal action, needing support to connect missed signals to a next adjustment.",
        yes: "Distinguishes observed external signals from overlooked personal actions using speech, writing, typing, cards, or AAC, and names a clear takeaway.",
      },
    },
  },

  "aivo.social.9.behavior-across-settings": {
    materials:
      "four-setting context matrix, communication cue cards, and accessibility-note planner",
    stimulus:
      "Context Comparison Matrix (Four High-School Settings)\n• Action A — Wearing headphones: In quiet study hall, signals focus; during a retail stockroom briefing, can be read as tuning out safety directions unless explained.\n• Action B — Looking down at a tablet: In a group chat, unnoticed; during an interview, may be misread as distraction unless introduced as an AAC or note tool.\n• Action C — Jumping in mid-sentence: In a lively family dinner, can show enthusiasm; in a biology lab safety walkthrough, risks missing key steps.\n• Key Principle: Context shapes interpretation, and a brief clarification prevents misreading.",
    teach:
      "The exact same action does not send the exact same social message in every room. Laughing loudly or finishing someone's sentence may feel warm and connected around a family dinner table, yet read as disruptive during a lab safety briefing or customer shift. At the same time, many neurodivergent and disabled teens use tools—like sensory headphones, fidgets, or a tablet for AAC and notes—that people in unfamiliar settings might misread if nobody explains them. Checking the setting before you interpret someone else's behavior, or adding a quick heads-up about your own tools, prevents avoidable misunderstandings on both sides.",
    guided: {
      prompt:
        "Using the Context Comparison Matrix, why might looking down at a tablet be read differently during a first job orientation than during an independent study period?",
      choices: [
        "Tablets are normally restricted to storing digital textbooks and are rarely permitted for taking notes at school",
        "Students working in independent study hall are expected to keep their screens angled toward every neighbor",
        "Without a quick heads-up, a supervisor may read tablet use as texting instead of notes or AAC",
      ],
      correct: 2,
      hint: "Look at Action B on the matrix and compare what an unfamiliar adult sees before any explanation is given.",
    },
    practice: {
      prompt:
        "Omar wears noise-reducing headphones in the crowded cafeteria to prevent sensory overload and wants to keep wearing them during his after-school library volunteer shift. Which step accounts for how the shift setting might read that behavior?",
      choices: [
        "Explain beforehand that they soften background noise while letting him hear patrons, and check task fit",
        "Wear the headphones silently from day one and assume the library coordinator automatically knows his sensory plan",
        "Withdraw from the library volunteer program because workplace settings never permit sensory accommodations for teens",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each everyday behavior with the setting where it is most likely to be welcomed without extra explanation.",
      pairs: [
        ["Replying with a brief thumbs-up emoji and two words", "Peer study group chat"],
        ["Jumping in with playful banter while everyone shares stories", "Lively family dinner"],
        ["Waiting for a pause and summarizing a teammate's point before disagreeing", "Formal class seminar"],
        ["Confirming exact shift instructions aloud or in writing before starting", "First-job stockroom briefing"],
      ],
    },
    check: {
      prompt:
        "In ninth-grade English, Maya notices her new lab partner avoids eye contact and answers in concise phrases. Applying context awareness, which interpretation is most accurate?",
      choices: [
        "The partner must feel irritated with Maya because engaged high-school classmates always hold steady eye contact",
        "Brief phrasing and lower eye contact can reflect focus, culture, or communication style rather than hostility",
        "The partner probably skipped last night's chapter reading and is using short answers to hide being unprepared",
      ],
      correct: 1,
    },
    reteach:
      "Think of every setting as carrying its own signal filter—class, work shift, family table, and online chat each decode the same gesture differently. Before jumping to a conclusion about someone's intent, ask two grounding questions: What are the usual norms of this specific room? Could a cultural norm, focus habit, or access tool explain what I am seeing? And when you bring a helpful tool into a new space, one clear line—spoken, typed, signed, or shown on a card—lets others read your intent accurately.",
    transfer: {
      setting: "community theater tech rehearsal",
      prompt:
        "During a community theater lighting rehearsal, Kai sends a short all-caps message reading 'CUE 14 NOW' in the crew channel, then uses the same all-caps style later to ask a friend about weekend plans. How does context change what that behavior signals?",
      choices: [
        "All-caps text is discouraged during backstage tech rehearsals and reserved mainly for casual weekend group messages",
        "All-caps messages communicate the exact same relaxed conversational tone across every digital thread regardless of setting",
        "Backstage it flags urgent timing clearly, whereas in casual chat it can read like shouting or frustration",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Jaden taps a quiet silicone fidget ring while listening closely in history class and brings it to an advisory meeting with a new counselor. Which plan shows strong skill in reading and bridging context?",
      choices: [
        "Give a quick heads-up via voice, note, or AAC that the ring supports listening focus",
        "Hide the ring in his pocket and sit through mounting restlessness so the new counselor never notices it",
        "Assume that if the counselor glances toward the ring once, the counselor is annoyed and wrap up early",
      ],
      correct: 0,
      rubric: {
        what: "comparing how the same behavior is interpreted across settings and preventing context misreadings",
        notYet:
          "Treats a single behavior as having one fixed meaning across every room or labels unfamiliar cues as disrespect.",
        partly:
          "Notes that two settings differ in expectations, needing guidance to explain how intent or access tools can be clarified.",
        yes: "Compares how an action reads across at least two distinct settings and identifies a respectful clarification or adjustment.",
      },
    },
  },

  "aivo.social.9.connect-friend-to-help": {
    materials:
      "peer-support boundary chart, trusted-adult resource directory, and warm-handoff script cards",
    stimulus:
      "Peer Support & Escalation Boundary Guide\n• Within Peer Support: Venting about a disappointing grade, feeling nervous before a recital, navigating a minor club mix-up.\n• Exceeds Peer Capacity (Bring in Trained Support): Mentions of wanting to disappear or self-harm, ongoing inability to sleep or eat from panic, unsafe conditions at home, or risky substance use.\n• Warm Handoff Steps: (1) Listen steadily without judgment, (2) Be honest that you care too much to carry a safety risk alone, (3) Offer to walk, call, or text a counselor, trusted adult, or 988 together.",
    teach:
      "Being a loyal friend in high school means knowing both how to show up with care and where peer support reaches its limit. Friends can listen, sit together at lunch, and offer encouragement through ordinary school stress, yet teenagers are never meant to act as crisis clinicians or sole safety nets. When a peer shares signs of severe distress, self-harm, abuse, or safety danger, keeping a secret can put their well-being at risk. Reaching out to a school counselor, nurse, trusted coach, or helpline like 988—while staying transparent and supportive—protects your friend without abandoning them.",
    guided: {
      prompt:
        "According to the Peer Support & Escalation Boundary Guide, Leo texts Sam at 9:00 PM saying he feels hopeless every day and wishes he would not wake up tomorrow, then asks Sam to swear secrecy. What is Sam's safest and most caring next move?",
      choices: [
        "Promise total secrecy right away so Leo never feels embarrassed when they cross paths in homeroom tomorrow",
        "Tell Leo he matters too much to stay silent, and involve a trusted adult or 988",
        "Silence notifications for the night and check back after first period hoping a full night's rest helped",
      ],
      correct: 1,
      hint: "Check the 'Exceeds Peer Capacity' section of the guide: safety risks require trained adult or crisis backup even when a friend asks for secrecy.",
    },
    practice: {
      prompt:
        "At lunch, Maya notices her friend Elena shaking and saying she has barely slept in five nights because of nonstop arguments and fear at home. Maya wants to support Elena without trying to solve everything solo. Which response models a warm handoff?",
      choices: [
        "Remind Elena that plenty of households argue during busy weeks and steer lunch talk toward Friday's pep rally",
        "Offer to stay on a video call every night this week so Elena can lean strictly on peer support instead",
        "Validate how heavy that sounds and offer to walk with Elena to the school counselor together",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each peer situation by whether steady peer listening is enough or whether connecting to a trusted adult or crisis service is needed.",
      pairs: [
        ["A classmate feels disappointed after missing a solo part in choir auditions", "Peer support fits"],
        ["A friend hints at hurting themselves after a harsh week", "Connect to adult or service"],
        ["A teammate feels stressed deciding between two elective classes", "Peer support fits"],
        ["A friend describes feeling physically unsafe when going home after school", "Connect to adult or service"],
      ],
    },
    check: {
      prompt:
        "Why is it helpful to tell a distressed friend honestly, 'I care about you too much to keep a safety risk secret—can we talk to Ms. Patel together?' instead of secretly reporting them only after promising never to tell?",
      choices: [
        "Honesty preserves trust and gives your friend a voice in choosing which trusted adult to involve",
        "School counselors are only permitted to speak with students after a friend signs an official confidentiality waiver",
        "Promising complete secrecy first and breaking that promise later keeps peers calmer during follow-up conversations",
      ],
      correct: 0,
    },
    reteach:
      "Think of friendship like carrying a heavy backpack together: you can share ordinary weight, yet a medical or safety emergency calls for trained responders. Listen calmly so your friend feels heard, acknowledge that what they are carrying is real, and name the boundary clearly: safety always comes ahead of keeping a secret. Offer concrete choices that keep them supported—walking to the counselor together, messaging a trusted family member, writing a note together, or contacting the 988 Suicide & Crisis Lifeline by call or text.",
    transfer: {
      setting: "after-school track locker corridor",
      prompt:
        "After track practice, Noah confides to Jordan that he has been taking unprescribed pills from a medicine cabinet to cope with panic before meets and feels dizzy. Jordan wants to help responsibly. Which action follows the warm-handoff approach?",
      choices: [
        "Ask Noah to hand over the bottle privately and promise they will manage the panic between themselves",
        "Stay beside Noah with care and walk with him to the athletic trainer or school nurse",
        "Post an anonymous question in the track group chat asking whether other runners ever feel lightheaded before meets",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A close friend messages you late in the evening expressing severe hopelessness and asks you not to tell anyone. You can communicate via speech, text, note, or AAC. Which response demonstrates both supportive listening and responsible escalation?",
      choices: [
        "Send a quick supportive emoji and offer to meet up next week once midterm grading wraps up",
        "Share several upbeat quotes about staying hopeful and agree to keep the late-night message strictly between friends",
        "Acknowledge their pain, explain safety comes before secrecy, and share 988 while alerting a trusted adult",
      ],
      correct: 2,
      rubric: {
        what: "recognizing when a peer's distress exceeds peer capacity and connecting them to a trusted adult or service",
        notYet:
          "Promises secrecy during a safety risk, dismisses the distress, or tries to manage a crisis solely among peers.",
        partly:
          "Listens empathetically to the friend or names an adult resource, needing a prompt to pair care with a clear safety escalation step.",
        yes: "Distinguishes peer-level stress from safety risks, responds without judgment, and plans a transparent connection to a trusted adult or crisis service.",
      },
    },
  },

  "aivo.social.9.curated-vs-real": {
    materials:
      "side-by-side feed-versus-reality card set, media literacy lens strip, and peer-judgment checklist",
    stimulus:
      "Side-by-Side Feed Post vs. Offline Timeline\n• Curated 15-Second Reel (Posted Sunday 6 PM): Golden-hour iced drink, color-coded binder, caption 'Effortless 4.0 week—stay disciplined!'\n• Unposted Offline Timeline (Same Week): 22 retakes for lighting, missed Thursday's geometry quiz due to a migraine, borrowed a sibling's binder for the shot, attended two after-school tutoring sessions.\n• Comparison Effect: Judging an entire offline life—yours or a classmate's—against an edited highlight reel inflates envy, harsh assumptions, and social distance.",
    teach:
      "Social media feeds rarely operate as documentaries; they function as curated storefronts built from lighting choices, filters, drafts, and selective timing. Every polished photo or short video leaves out hours of ordinary friction, retakes, tutoring, bad mornings, and support from other people. When teenagers measure their own behind-the-scenes reality—or judge a classmate's personality—against a fifteen-second highlight reel, distorted impressions take over quickly. Asking 'What happened off-camera before and after this post?' restores realistic perspective and reduces unfair social snap judgments.",
    guided: {
      prompt:
        "Look at the Side-by-Side Feed Post vs. Offline Timeline. Why can the caption 'Effortless 4.0 week' distort how classmates judge both the poster and themselves?",
      choices: [
        "It hides the tutoring, retakes, and missed quiz, making real academic effort look effortless",
        "It demonstrates that high-school students with color-coded binders rarely experience headaches or tough exams",
        "It indicates that posting study routines on Sunday evenings raises grades higher than weekday studying",
      ],
      correct: 0,
      hint: "Compare what the audience sees in the 15-second reel against the effort and hurdles listed in the offline timeline.",
    },
    practice: {
      prompt:
        "After scrolling through vacation photos from a classmate named Zoe, Marcus remarks in advisory that Zoe must have zero real problems and would never understand stress. Which reality check challenges that snap judgment?",
      choices: [
        "Only classmates who regularly post about sad days online experience genuine challenges outside the classroom",
        "A few sunny travel frames leave out private family budgets, routines, and stress Zoe never posts",
        "Marcus should unfollow every ninth-grade classmate who ever shares happy travel photographs on public feeds",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Classify each detail as either a curated feed element or an unposted offline reality.",
      pairs: [
        ["Choosing the single sharpest photo out of thirty-five camera attempts", "Curated feed element"],
        ["Needing extra time and a quiet room to recover after an exhausting lab day", "Unposted offline reality"],
        ["Adding a bright filter and upbeat soundtrack over a two-second workout clip", "Curated feed element"],
        ["Revising a rough draft three times with feedback before earning a solid grade", "Unposted offline reality"],
      ],
    },
    check: {
      prompt:
        "How can comparing offline classmates to curated online personas harm everyday relationships at school?",
      choices: [
        "It causes students in the hallway to rely strictly on online hashtags during in-person group discussions",
        "It stops after-school clubs from using physical bulletin boards to announce weekly meeting schedules",
        "It encourages snap judgments—seeing peers as flawless rivals or shallow show-offs before knowing them",
      ],
      correct: 2,
    },
    reteach:
      "Try the 'frame and floor' check whenever a social post sparks envy or a harsh opinion about someone. Inside the frame sits the chosen angle, caption, and clip the creator decided to share publicly. On the cutting-room floor sits everything unshown: drafts, messy rooms, help from family, worries, and ordinary boring hours. Remembering that every person has a full off-camera life keeps you from treating a highlight clip as the whole truth about yourself or anyone else.",
    transfer: {
      setting: "freshman photography club critique",
      prompt:
        "In photography club, a new member feels discouraged comparing her first raw portraits to a popular teen influencer's 'five-minute street shoot' reel. Which observation applies media literacy accurately?",
      choices: [
        "Raw beginner portraits rarely improve until a student buys expensive studio lighting and editing subscriptions",
        "Short reels compress hours of location scouting, dozens of blurry shots, and color editing into seconds",
        "High-school photography clubs should ban members from browsing public creative portfolios during club critiques",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "During a ninth-grade seminar on digital culture, students analyze why a peer might feel isolated after seeing weekend party clips from acquaintances online. Which explanation connects curation to its social effect accurately?",
      choices: [
        "Brief peak clips hide ordinary quiet hours, distorting how connected others' entire weekends actually were",
        "Weekend party clips reliably prove that almost everyone else spends every free evening surrounded by huge crowds",
        "Browsing social clips rarely shapes social judgment because viewers automatically picture every deleted draft behind them",
      ],
      correct: 0,
      rubric: {
        what: "contrasting curated social media portrayals with offline reality and naming an effect on social judgment",
        notYet:
          "Treats edited social posts as complete evidence of a peer's life or misses how curation influences comparison.",
        partly:
          "Notes that social posts leave details out, needing a prompt to connect that editing to how peers judge each other or themselves.",
        yes: "Contrasts curated feed choices with unposted offline reality and clearly describes at least one realistic effect on peer judgment.",
      },
    },
  },

  "aivo.social.9.decision-autopsy": {
    materials:
      "five-step decision autopsy board, case timeline cards, and next-attempt planner",
    stimulus:
      "Case Study Decision Autopsy: The Double-Booked Saturday\n• What Happened: Tomas agreed to join an away robotics scrimmage (bus returns 5:30 PM) and promised to run sound for his cousin's 4:00 PM showcase the same day. He missed his cousin's set and rushed his robot breakdown.\n• Five-Step Decision Check:\n  1. Define commitments & stakes\n  2. Gather real constraints (travel times, overlaps)\n  3. Generate workable options\n  4. Check impact on others affected\n  5. Commit clearly & communicate changes\n• Autopsy Goal: Pinpoint the skipped step without harsh self-attack so the next choice works better.",
    teach:
      "When a choice goes sideways, it is tempting to either shrug it off as bad luck or label yourself irresponsible. A decision autopsy takes a calmer, more useful approach borrowed from engineering and safety teams: you inspect the process step by step to find where the method broke down. Most preventable regret traces back to one skipped step—failing to check time constraints, ignoring who else depends on the outcome, or saying yes before comparing options. Once you pinpoint the exact weak link, you can insert one concrete guardrail the next time a similar choice comes up.",
    guided: {
      prompt:
        "Inspect the Double-Booked Saturday case study. Which step in the Five-Step Decision Check did Tomas skip right before saying yes to both Saturday events?",
      choices: [
        "Step 1, because he had never seen a robotics scrimmage or soundboard before that weekend",
        "Step 5, because he refused to show up for either Saturday obligation once the morning arrived",
        "Step 2, because he said yes to both without checking bus return and start times",
      ],
      correct: 2,
      hint: "Look closely at why the two Saturday events collided: check the timestamps Tomas failed to compare.",
    },
    practice: {
      prompt:
        "A ninth-grade group picked a huge video-documentary format for a four-day history project simply because it sounded exciting, without checking who owned editing software or how many hours rendering took. On night three, the file crashed. Which skipped step explains the breakdown?",
      choices: [
        "Checking realistic software, hardware, and time constraints before locking in the format",
        "Picking a historical topic that every teammate found genuinely engaging to research together",
        "Confirming with the history teacher whether video projects were eligible for full rubric credit",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each real decision mishap with the decision step that was skipped.",
      pairs: [
        ["Buying concert tickets without checking whether a ride home existed at 11 PM", "Gather constraints"],
        ["Agreeing to trade lab shifts without telling the partner who relied on the original schedule", "Check impact on others"],
        ["Sticking with the very first club suggested instead of comparing two alternatives", "Generate options"],
        ["Starting a fundraiser poster before clarifying the actual dollar goal and deadline", "Define stakes and goal"],
      ],
    },
    check: {
      prompt:
        "What makes a decision autopsy different from harsh self-blame after a mistake?",
      choices: [
        "An autopsy removes any need to check in with people who were inconvenienced by the choice",
        "An autopsy pinpoints a specific missing process step to repair on your next similar choice",
        "An autopsy demonstrates that outside delays always caused the bad outcome more than your own steps",
      ],
      correct: 1,
    },
    reteach:
      "Think of a decision autopsy like checking a circuit board after a light flickers out: you do not throw away the whole board—you test each junction until you find the loose wire. Walk backward through five checkpoints: goal, constraints, options, impact on others, and clear follow-through. Mark the exact box where information was missing or bypassed, then write one repeatable rule—such as 'Check calendar and transit times before saying yes'—to strengthen that exact step next time.",
    transfer: {
      setting: "weekend neighborhood tutoring schedule",
      prompt:
        "Elena accepted three Saturday tutoring sessions back-to-back across town without mapping bus transfers between libraries, arriving twenty minutes late to the second family. Which concrete repair addresses the exact skipped step?",
      choices: [
        "Stop offering weekend tutoring completely because city bus routes across neighborhoods stay unpredictable",
        "Raise her tutoring rate slightly so client families are more relaxed about occasional late arrivals",
        "Map door-to-door transit times and insert a 30-minute travel buffer before confirming sessions",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Revisiting the Double-Booked Saturday case, Tomas wants to turn his autopsy into a practical guardrail for next month's club calendar. Which entry names both the skipped step and a workable next-attempt habit?",
      choices: [
        "Skipped checking whether anyone would be upset, so I will step back from both robotics and family events",
        "Skipped gathering time constraints; next time I will compare exact start and return times before committing",
        "Skipped staying flexible, so next time I will say yes to everything and sort schedule overlaps on Saturday morning",
      ],
      correct: 1,
      rubric: {
        what: "examining a poor outcome to pinpoint the skipped decision step and name a targeted improvement",
        notYet:
          "Uses global self-blame or excuses without tracing the breakdown to a specific step in the decision process.",
        partly:
          "Identifies what went wrong in the scenario, needing a prompt to connect the missed step to a concrete guardrail for next time.",
        yes: "Pinpoints the exact skipped step in a decision process and pairs it with a practical adjustment for the next similar choice.",
      },
    },
  },

  "aivo.social.9.document-full-decision": {
    materials:
      "four-field decision record sheet, criteria weighting cards, and calendar review sticker",
    stimulus:
      "Traceable Decision Record: Spring Activity Choice (Anika, Grade 9)\n• Options Considered: (A) Jazz Ensemble, (B) Robotics Guild, (C) Open Study Hall + Tuesday Art Club.\n• Criteria That Matter: Fits transit pickup by 5:00 PM; leaves 45 min/night for algebra practice; builds creative skills.\n• Chosen Option & Rationale: Option C—meets the 5:00 PM bus, protects math time, and keeps creative studio practice.\n• Review Date: Three weeks after semester start (Feb 18) to check grades, energy, and enjoyment.",
    teach:
      "Big personal choices—like selecting courses, joining a team, or taking a first part-time job—are much easier to trust and adjust when you leave a traceable decision record. Keeping the reasoning only in your head makes it easy to second-guess yourself later when stress rises or friends pull you another way. A complete decision record captures four concrete fields: the realistic options you compared, the criteria that mattered most to you, the choice you made with its reason, and a scheduled review date. Writing, typing, or recording those four parts turns a fuzzy hunch into a transparent plan you can revisit with clear eyes.",
    guided: {
      prompt:
        "Examine Anika's Traceable Decision Record. Why did she include the fourth field—'Review Date: Feb 18'—even after carefully picking Option C?",
      choices: [
        "So she could delay attending Tuesday Art Club meetings until mid-February while testing out study hall",
        "To set a calm checkpoint verifying whether the choice still fits her grades, transit, and energy",
        "To signal that she felt uncertain about Option C and planned to switch to Robotics Guild anyway",
      ],
      correct: 1,
      hint: "Look at what Anika plans to evaluate on Feb 18 after living with her choice for three weeks.",
    },
    practice: {
      prompt:
        "Devon is choosing between two ninth-grade world languages and writes down 'Spanish or French' and 'I picked Spanish.' Which missing piece would make his decision record traceable if he wants to review his reasoning next semester?",
      choices: [
        "A complete roster of every ninth-grade classmate who enrolled in French instead of Spanish this fall",
        "A written promise that he will stay in the same language sequence through graduation without reconsidering",
        "The specific criteria he weighed—like family use or schedule fit—along with a check-in date",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each line from a student's decision log with the correct section of the four-part decision model.",
      pairs: [
        ["Take honors biology now, take regular biology now, or join summer bridge science", "Options considered"],
        ["Keep total homework under two hours nightly and preserve varsity swim recovery", "Decision criteria"],
        ["Enroll in regular biology this year and revisit honors chemistry in spring", "Choice and rationale"],
        ["Check midterm quiz scores and weekly sleep log on October 20", "Review date"],
      ],
    },
    check: {
      prompt:
        "How does listing explicit decision criteria before picking an option improve the quality of a personal choice?",
      choices: [
        "It anchors the choice to your real priorities and constraints instead of passing peer pressure",
        "It lets you skip comparing alternative options once one convenient choice pops into mind",
        "It ensures that every single option on your list ends up satisfying all constraints equally well",
      ],
      correct: 0,
    },
    reteach:
      "Build a traceable decision record on a single index card, tablet template, or audio memo using four prompts: 'What are my real options?' 'What three criteria matter most?' 'Which option best fits those criteria right now?' and 'When will I check how it is working?' Keeping all four answers together gives future-you clear evidence of why the choice made sense at the time—and clear grounds for updating it if your schedule or needs shift.",
    transfer: {
      setting: "summer swim-center job offer",
      prompt:
        "Nadia is offered a summer front-desk job at the aquatic center while also considering an unpaid youth coding camp. She writes out both options, lists her criteria (saving $600, transit safety, afternoon family care), selects the job with morning shifts, and sets a two-week review with her guardian. What does this record accomplish?",
      choices: [
        "It locks her into keeping the aquatic center shifts all summer even if family care needs shift",
        "It leaves clear reasoning she and her guardian can revisit together after two weeks on shift",
        "It shows she dismissed the youth coding camp immediately without checking what skills it offered",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which written or AAC-compiled decision note includes all four required components of an end-to-end traceable decision record?",
      choices: [
        "Listing three neighborhood volunteer sites on a sheet and circling the one nearest the bus stop",
        "Writing 'I picked the animal shelter because my close friend works Tuesdays' without criteria or follow-up",
        "Listing two sites, naming transit and weekly hours as criteria, picking the library desk, and setting a review date",
      ],
      correct: 2,
      rubric: {
        what: "documenting a personal decision end-to-end with options, criteria, chosen rationale, and a review date",
        notYet:
          "States only a final preference without naming alternatives weighed, criteria used, or when to revisit the choice.",
        partly:
          "Documents options and a chosen direction, needing a cue to state explicit criteria or set a concrete review checkpoint.",
        yes: "Records options, personal criteria, a clear rationale for the choice, and a specific review date via writing, typing, audio, or AAC.",
      },
    },
  },

  "aivo.social.9.evidence-based-strengths": {
    materials:
      "strength-to-evidence pairing sheet, conference talking-point cards, and portfolio artifact checklist",
    stimulus:
      "Goal-Setting Conference Prep Sheet (Ninth-Grade Advisory)\n• Vague Claim: 'I am a responsible person.'\n• Evidence-Backed Statement: 'Reliability — Every Tuesday and Thursday this semester, I prep dinner ingredients for my younger brother before 5:00 PM and keep our pantry list updated.'\n• Evidence-Backed Statement: 'Visual Problem-Solving — In earth science, I built a color-coded rock-cycle diagram that three tablemates used to study for the unit quiz.'\n• Conference Rule: Each claimed strength pairs a clear skill word with one concrete action and setting.",
    teach:
      "Walking into a goal-setting conference, IEP transition meeting, or club interview feels much steadier when you back up your strengths with real evidence. Broad adjectives like 'hardworking' or 'good with people' sound polite, yet they tell teachers or advisors very little about how you actually shine. An evidence-based strength connects a specific capability to a concrete moment from class, home responsibilities, community life, or hobbies, plus the result it created. Whether you share your three examples by speaking, reading from note cards, presenting slides, or using an AAC board, specific proof helps adults build goals around what truly works for you.",
    guided: {
      prompt:
        "Compare the examples on the Goal-Setting Conference Prep Sheet. Why is the statement about preparing dinner ingredients stronger than simply saying 'I am a responsible person'?",
      choices: [
        "It pairs reliability with a specific routine, schedule, and real household result",
        "It chooses longer academic vocabulary words that sound more formal in front of advisors",
        "It describes an after-school home chore instead of mentioning anything done inside a classroom",
      ],
      correct: 0,
      hint: "Look at the Conference Rule at the bottom of the prep sheet: check what concrete pieces back up the skill word.",
    },
    practice: {
      prompt:
        "For her fall goal-setting conference, Sofia wants to highlight 'calm troubleshooting' as one of her three strengths. Which statement supplies concrete evidence from her experience?",
      choices: [
        "I generally keep a relaxed attitude and rarely get bothered when equipment acts up during school",
        "Several friends in my advisory tell me I have one of the calmest personalities in ninth grade",
        "When our robotics sensor dropped out before demo, I checked each wire calmly until it worked",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each concrete ninth-grade example with the specific personal strength it provides evidence for.",
      pairs: [
        ["Checking in on a quiet lab partner and writing out shared steps on a whiteboard", "Inclusive collaboration"],
        ["Organizing family medication reminders and school permission slips on one wall calendar", "Practical organization"],
        ["Reworking a history thesis three times after advisor comments until every claim cited a source", "Receptive persistence"],
        ["Translating community center flyers clearly for neighbors who speak another home language", "Cross-cultural communication"],
      ],
    },
    check: {
      prompt:
        "During an advisory prep check, Malik thinks home responsibilities like watching his cousins or repairing bicycles do not count as 'real' school-conference strengths. Which perspective is accurate?",
      choices: [
        "Only honor-roll exam grades and varsity awards count as formal evidence during a school conference",
        "Concrete home, neighborhood, and hobby responsibilities give valid proof of transferable strengths",
        "Home responsibilities should only be mentioned if a school teacher personally observed them happening",
      ],
      correct: 1,
    },
    reteach:
      "Use the three-part 'Name it, Place it, Prove it' frame to prepare for any conference or interview. First, name the strength clearly (such as steady focus, visual design, patient explaining, or reliable follow-through). Second, place it in a real setting—biology lab, kitchen, youth league, or neighborhood job. Third, prove it with one observable action you did and what happened as a result. Keeping three short examples on index cards or an AAC page lets you advocate for yourself with grounded confidence.",
    transfer: {
      setting: "summer library volunteer intake",
      prompt:
        "At a public library youth-volunteer intake, the coordinator asks Jordan what strengths he brings to shelving and patron help. Which response gives concrete, evidence-backed proof?",
      choices: [
        "Detail tracking: I alphabetized and logged 200 band sheet-music folders with zero misplaced scores",
        "Positive attitude: I enjoy visiting public libraries and think volunteering sounds like a pleasant summer plan",
        "Quick study: I usually pick up new expectations effortlessly in almost any activity I decide to join",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Brianna prepares three strength cards for her ninth-grade goal-setting conference. Which set fully meets the standard of stating three strengths with concrete evidence?",
      choices: [
        "Listing 'Creative, Kind, Organized' on a slide and explaining that all three words matter deeply to her",
        "Giving one detailed example from orchestra rehearsal while leaving the other two strengths as plain adjectives",
        "Pairing note-taking with study guides, dependability with sibling pickups, and visual design with two club flyers",
      ],
      correct: 2,
      rubric: {
        what: "stating three personal strengths supported by concrete evidence from school, home, or activities",
        notYet:
          "Lists general trait words or self-descriptions without linking them to concrete actions or real settings.",
        partly:
          "Backs up one or two strengths with real examples, needing a prompt to supply concrete evidence for all three.",
        yes: "Presents three distinct strengths via speech, writing, cards, slides, or AAC, each anchored to a concrete action and setting.",
      },
    },
  },

  "aivo.social.9.exam-period-plan": {
    materials:
      "finals-week block scheduler, sleep-and-meal protection stickers, and break-menu card",
    stimulus:
      "Finals Week Recovery-Protected Schedule (Monday–Thursday, Grade 9)\n• 3:45–4:15 PM: Snack, water, and screen-free decompression walk or quiet music\n• 4:15–5:00 PM: Study Block 1 (Algebra practice problems)\n• 5:00–5:15 PM: Movement or sensory reset break\n• 5:15–6:00 PM: Study Block 2 (World History timeline review)\n• 6:00–7:00 PM: Dinner & household break (no flashcards at the table)\n• 7:00–7:45 PM: Study Block 3 (Light self-quiz only)\n• 9:30 PM: Devices off; target 8.5 hours of sleep for memory consolidation",
    teach:
      "During high-school midterm or finals week, many students fall into the trap of marathon cramming—skipping meals, cutting sleep down to four hours, and staring at notes until midnight. Cognitive research shows the opposite works far better: sleep is when the brain consolidates newly studied material into long-term memory, and skipped meals or nonstop strain drain working memory and emotional regulation. A written exam-period plan schedules focused study blocks right alongside protected slots for meals, hydration, brief sensory or movement breaks, and a firm evening shutoff. Protecting recovery is not taking time away from preparation; it is what makes study time actually stick.",
    guided: {
      prompt:
        "Inspect the Finals Week Recovery-Protected Schedule. Why does the plan schedule a 15-minute break between Study Block 1 and Study Block 2 and stop studying well before 9:30 PM?",
      choices: [
        "Because ninth-grade semester exams cover small units that rarely require more than an hour of focus",
        "Planned resets and full sleep keep attention sharp and help the brain store reviewed material",
        "Because reviewing algebra and world history on the same evening cancels out retention in both classes",
      ],
      correct: 1,
      hint: "Look at how breaks and the 9:30 PM shutoff support focus and memory rather than just filling hours.",
    },
    practice: {
      prompt:
        "Two nights before biology finals, Chloe feels behind and considers skipping dinner and staying up until 2:00 AM to reread four chapters straight through. Which revision keeps her preparation effective and sustainable?",
      choices: [
        "Eat dinner, run two 40-minute active-recall blocks on weak chapters with a break, then sleep",
        "Brew strong coffee at 10:00 PM so she can reread every page of the biology textbook twice before dawn",
        "Skip biology review completely tonight and rely strictly on skimming glossary terms during morning homeroom",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Categorize each finals-week scheduling choice by whether it protects sustainable recovery or risks burnout and memory fatigue.",
      pairs: [
        ["Scheduling a 20-minute outdoor walk or quiet headphones break after each study block", "Protects recovery"],
        ["Skipping lunch and studying straight through until feeling dizzy at 6:00 PM", "Risks burnout"],
        ["Setting a firm 9:30 PM cutoff so sleep stays near eight to nine hours", "Protects recovery"],
        ["Pulling an overnight cramming session before an early-morning math exam", "Risks burnout"],
      ],
    },
    check: {
      prompt:
        "Suppose a student has an unexpected doctor's appointment on Tuesday afternoon that removes Study Block 1 from their written exam plan. What is the healthiest way to adjust the written schedule?",
      choices: [
        "Cut three hours out of Tuesday night's sleep window so every missed minute is replaced the exact same day",
        "Set aside the written schedule for the rest of finals week because one unexpected errand broke the grid",
        "Move the priority topic to Wednesday's open flex slot while keeping meals and sleep intact",
      ],
      correct: 2,
    },
    reteach:
      "When building an exam-period plan, place your foundation blocks on the page FIRST—sleep window, real meals, transit, and short decompression breaks—before penciling in a single study session. That order keeps preparation from quietly swallowing the routines your brain needs to think clearly. Next, fit two or three focused 30-to-45-minute study blocks into the open spaces, naming one specific task per block (like ten practice problems or one review map) so you always know when a block is finished.",
    transfer: {
      setting: "spring band festival and midterms week",
      prompt:
        "During a packed week with evening band rehearsals and three midterms, Theo maps out his weekday afternoons. Which draft applies the recovery-protected planning approach?",
      choices: [
        "Studying flashcards throughout lunch and practicing horn scales until midnight right after every evening rehearsal",
        "Blocking rehearsal, dinner, a 15-minute reset, two targeted 35-minute reviews, and a 10:00 PM bedtime",
        "Writing 'review all three classes after school' on Monday without marking meals, breaks, or bedtime",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Review four elements needed in a balanced exam-period schedule. Which evening plan demonstrates the full skill of organizing preparation while protecting core recovery routines?",
      choices: [
        "Snack and rest, two 45-minute study blocks with a stretch break, dinner, light check, 9:30 lights out",
        "Four uninterrupted hours of textbook rereading followed by skipping dinner to watch review clips until 1:00 AM",
        "Posting only exam room numbers on a sticky note and deciding spontaneously each evening when to eat or sleep",
      ],
      correct: 0,
      rubric: {
        what: "creating and following a written exam-period plan balancing study blocks with sleep, meals, and breaks",
        notYet:
          "Schedules unbroken study marathons or leaves out meals, sleep cutoffs, and restorative breaks.",
        partly:
          "Lists specific study blocks and exam topics, needing support to protect meals, breaks, or a realistic sleep boundary.",
        yes: "Builds and uses a clear exam schedule containing targeted study blocks alongside protected meals, breaks, and sleep routines.",
      },
    },
  },

  "aivo.social.9.prepared-introduction": {
    materials:
      "two-line intro + question frame card, AAC/text opening template, and setting prompt deck",
    stimulus:
      "Two-Line Opening + Inviting Question Template\n• Line 1 (Name + Shared Setting): 'Hi, I'm Mateo—I just joined the Wednesday culinary club.'\n• Line 2 (Specific Interest or Role): 'I mostly help with prep at home and want to learn dough techniques.'\n• Inviting Question (Easy Handoff): 'What recipe is your station working on today?'\n• Modality Note: Prepared openings work equally well spoken aloud, played via AAC, signed, or handed/typed on a phone or card.",
    teach:
      "Walking into a brand-new club, class table, or first job can feel awkward when you try to invent small talk from scratch on the spot. Preparing a brief two-line introduction plus one simple question ahead of time removes that guesswork and gives the other person an easy way to reply. Line one names who you are and the shared setting; line two shares one relevant interest or role; the closing question invites them to talk about something right in front of both of you. You can deliver the exact same structure aloud, through an AAC device, in sign language, or by typed note in a digital workspace.",
    guided: {
      prompt:
        "Using the Two-Line Opening + Inviting Question Template, Hannah walks into her first environmental club meeting and wants an opener that gives another student an easy way to respond. Which choice follows all three parts?",
      choices: [
        "Hi, I'm Hannah, and I signed up for this club because I needed another Wednesday activity—anyway, see you around",
        "Wait, why does everyone always choose the tables near the greenhouse windows before club announcements even start?",
        "Hi, I'm Hannah, joining environmental club today. I'm curious about the rain garden—which team are you on?",
      ],
      correct: 2,
      hint: "Check for all three pieces: name plus shared setting, one brief interest, and a specific, easy-to-answer question.",
    },
    practice: {
      prompt:
        "Ben uses an AAC tablet and is starting his first day at a shared lab table in ninth-grade physics. He pre-programs an introduction button before class begins. Which pre-programmed message creates the clearest first contact?",
      choices: [
        "Hi, I'm Ben—your lab partner. I use my tablet and like data tables; prefer measuring or recording?",
        "Hello there, ninth-grade physics looks pretty intense—could you tell me your full middle-school background before lab starts?",
        "I have taken my seat at Lab Table Four now and plan to stay completely quiet until the bell rings",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each sentence from a prepared introduction with the job it performs in the opening template.",
      pairs: [
        ["Hi, I'm Priya—I just transferred into third-period ceramics.", "Line 1: Name and shared setting"],
        ["I've done a little hand-building before and want to try glazing.", "Line 2: Relevant interest or role"],
        ["Where does the class usually store works-in-progress between days?", "Inviting question"],
        ["My name is Devon and I'm starting as the Saturday bike-shop apprentice.", "Line 1: Name and shared setting"],
      ],
    },
    check: {
      prompt:
        "Why does ending a brief introduction with a setting-specific question make first contact smoother than giving a five-minute speech about yourself?",
      choices: [
        "It ensures you never have to mention your own name, grade, or role when joining a brand-new group",
        "It hands the other person a clear, low-pressure topic so conversation flows both ways",
        "It shifts the entire burden of keeping the conversation going onto the other student for the whole week",
      ],
      correct: 1,
    },
    reteach:
      "Think of a prepared opening like tossing a soft, easy-to-catch pass in a new room. Step one: state your name and why you are there ('Hi, I'm Alex, new to stage crew'). Step two: offer one concrete detail ('I'm helping paint flats this week'). Step three: toss an easy question tied to the room ('Have you worked on set painting before, or are you on lighting?'). Rehearsing or saving those three lines in advance—spoken, written, or on AAC—keeps your energy for the actual activity.",
    transfer: {
      setting: "first shift at a neighborhood bookstore",
      prompt:
        "On her first Saturday shelving shift at a neighborhood bookstore, Maya meets Luis in the break room. Which opening applies the two-line intro and inviting question naturally to a workplace setting?",
      choices: [
        "Did you know I read forty fantasy novels last school year and almost never touch mystery or biography shelves?",
        "Hi, I'm Maya—let me know if anything comes up later, though I honestly have no idea where any section starts",
        "Hi, I'm Maya, starting Saturday shelving on the teen aisle. Which section do you usually cover?",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Sam is joining an online coding mentor channel for ninth graders and types a first message in the welcome thread. Which message fulfills every element of a prepared introduction?",
      choices: [
        "Hey everyone in the welcome channel, just dropping a quick note to say hello before signing off",
        "Hi, I'm Sam in ninth-grade Python, curious about text games—what starter projects did folks enjoy?",
        "I'm Sam and I really hope this mentor channel actually answers questions unlike my last school coding group",
      ],
      correct: 1,
      rubric: {
        what: "crafting a brief two-line introduction and setting-appropriate question for a new environment",
        notYet:
          "Offers only a single greeting word or shares unrelated remarks without giving the listener an accessible way to respond.",
        partly:
          "Shares name and context clearly, needing a prompt to add a specific interest or a low-pressure closing question.",
        yes: "Delivers a concise two-line introduction (name/context + interest/role) plus a relevant question via speech, AAC, typing, sign, or card.",
      },
    },
  },

  "aivo.social.9.read-before-signing": {
    materials:
      "highlighted sample agreement excerpt, obligation-extraction checklist, and clarifying-question slip",
    stimulus:
      "Youth Maker-Space Membership Agreement (Excerpt)\n1. Dues: $15/month billed on the 1st; cancel in writing at least 14 days before the next billing date.\n2. Safety Sign-Off: Members must complete a tool safety check before using laser cutters or saws.\n3. Tool Loans: Borrowed hand tools return within 7 days; damaged or lost parts are billed at replacement cost.\n4. Shared Cleanup: Every member spends the final 10 minutes of a session clearing their bench.\n5. Privacy: Photos of student projects are posted publicly only if the optional media-release box is checked.",
    teach:
      "Throughout high school, you start encountering real written agreements: athletic codes of conduct, school laptop loans, club memberships, streaming terms, and mobile phone plans. Signing on the line without reading the obligations commits you to rules, fees, deadlines, or permissions you might not realize you accepted. A practical reading routine scans every short agreement for four specifics: ongoing costs or renewal rules, required duties or attendance, damage or return liabilities, and how to opt out or cancel. Listing what you would actually be promising—and asking questions about unclear lines first—protects your budget, time, and boundaries.",
    guided: {
      prompt:
        "Review the Youth Maker-Space Membership Agreement. Before signing, Maya lists her financial and cancellation commitments. Which summary accurately reflects Clause 1 and Clause 3?",
      choices: [
        "$15 monthly dues, 14-day written cancel notice, 7-day tool return, and replacement cost for lost parts",
        "$15 single fee covering the whole school year, unlimited tool borrowing, and free part replacements whenever items wear out",
        "Cancel verbally with a peer on the 1st of any month while skipping tool safety sign-offs and cleanup rules",
      ],
      correct: 0,
      hint: "Check the exact timelines and cost duties written in Clauses 1 and 3 before selecting a summary.",
    },
    practice: {
      prompt:
        "In Clause 5 of the Maker-Space Agreement, Ethan prefers not to have photos of his projects shared on social media. What does reading carefully reveal he should do before signing?",
      choices: [
        "Walk away from joining the maker-space because membership automatically mandates public photo sharing on social feeds",
        "Leave the optional media-release box unchecked and confirm his preference with staff before signing",
        "Check every box on the form to move through orientation and request photo deletions later if any appear",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each clause from a ninth-grade school or community agreement with the type of obligation it creates.",
      pairs: [
        ["$25 monthly fee renews automatically unless canceled seven days prior", "Cost and renewal rule"],
        ["Attend at least 80% of rehearsals to perform in the winter showcase", "Attendance or duty obligation"],
        ["Borrower pays $40 screen-repair deductible if a loaned tablet cracks", "Damage or return liability"],
        ["Submit a signed withdrawal form to the advisor to leave the roster cleanly", "Cancellation or exit process"],
      ],
    },
    check: {
      prompt:
        "A classmate hands Leo a varsity band uniform contract five minutes before rehearsal and says, 'Just sign at the bottom, everyone signs it.' What is Leo's most responsible step?",
      choices: [
        "Sign on the bottom line right away without scanning the terms so the uniform checkout line keeps moving",
        "Cross out two paragraphs in pen without consulting the band director and hand the paper back quietly",
        "Scan cleaning, return-date, and fee lines first—and ask questions or take it home if unclear",
      ],
      correct: 2,
    },
    reteach:
      "Treat any agreement like a four-box checklist before your pen or cursor touches 'Accept.' Box one: Money and renewals (what does it cost, and does it auto-renew?). Box two: Duties (what must I show up for, clean, or maintain?). Box three: Liabilities (what happens if something breaks or arrives late?). Box four: Exit and privacy (how do I cancel, and what permissions are optional?). If a clause feels confusing, pausing to ask an adult or coordinator for plain language is always a smart move.",
    transfer: {
      setting: "high-school drama crew equipment checkout",
      prompt:
        "Before signing a drama-department wireless headset checkout form, Nadia spots a sentence stating, 'Signers must recharge headsets overnight and report static before curtain or forfeit tech-booth privileges for one show.' What does this clause commit her to?",
      choices: [
        "Purchasing a brand-new replacement headset out of pocket whenever rechargeable batteries wear down mid-rehearsal",
        "Recharging the unit overnight and reporting static before curtain to retain booth privileges",
        "Operating the lighting console for every weekend performance even if she signed up solely for sound crew",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A teen prepaid phone plan leaflet reads: '$30 every 30 days; auto-pay discount requires keeping a debit card on file; unused data does not roll over; cancel anytime before day 29 to avoid the next charge.' Which checklist summary accurately lists what a signer is promising?",
      choices: [
        "$30 per 30-day cycle, no data rollover, optional card on file for auto-pay, cancel before day 29",
        "$30 billed once per school semester with unlimited unused data rolling automatically into the following year",
        "A binding two-year service contract with early-termination penalties and no option to cancel before graduation",
      ],
      correct: 0,
      rubric: {
        what: "reading a straightforward agreement before signing and listing its concrete obligations",
        notYet:
          "Signs without reviewing clauses or overlooks clear fees, timelines, duties, or cancellation rules in the text.",
        partly:
          "Identifies one or two obligations such as price, needing support to spot exit rules, liabilities, or optional permissions.",
        yes: "Extracts costs, duties, return/damage responsibilities, and cancellation or privacy terms accurately before agreeing.",
      },
    },
  },

  "aivo.social.9.resolve-without-adult": {
    materials:
      "four-step interest-based resolution mat, needs-versus-demands card strip, and agreement note pad",
    stimulus:
      "Interest-Based Peer Resolution Protocol (Audio Production Booth)\n• Dispute: Nadia and Mateo both reserved Tuesday advisory for the one soundproof podcast booth—Nadia has a graded Spanish oral recording due Wednesday; Mateo is editing a club episode due Friday.\n• Step 1 — Safety & Timing Check: Confirm both are calm enough to problem-solve without adult intervention.\n• Step 2 — Name Interests, Not Demands: State what each needs (deadline, quiet space) without name-calling.\n• Step 3 — Generate Mutually Workable Options: Split time, swap rooms, or trade days.\n• Step 4 — Confirm Agreement & Check-In: Agree on exact times and verify both feel it is fair.",
    teach:
      "Not every ninth-grade disagreement requires a teacher or administrator to step in as a referee. When a dispute is safe, respectful, and involves shared resources or expectations—like lab turns, project roles, or practice space—peers can resolve it start-to-finish using interest-based steps. The turning point is shifting from rigid demands ('I got here first, leave!') to underlying interests ('My graded recording is due tomorrow morning, and I need twenty quiet minutes'). Once both sides hear the actual need behind the demand, brainstorming a fair split and confirming the exact plan solves the conflict while keeping the working relationship intact.",
    guided: {
      prompt:
        "Using the Audio Production Booth protocol, Nadia and Mateo move to Step 2 and Step 3. Which proposal best satisfies both students' underlying interests without needing a teacher to intervene?",
      choices: [
        "Debate whose handwriting appeared first on the booth clipboard until the entire advisory bell rings",
        "Nadia records for 15 minutes first while Mateo drafts notes outside, then Mateo gets 25 minutes",
        "Cancel both audio projects this week so neither classmate walks away feeling like the other won",
      ],
      correct: 1,
      hint: "Compare each student's actual deadline and how much booth time each really needs during advisory.",
    },
    practice: {
      prompt:
        "At a shared art table, Keiko needs space for wet watercolor sheets while Sam wants to spread out charcoal sketches without smudging them. Which opening statement uses interest-based framing rather than a blameful demand?",
      choices: [
        "Your charcoal dust keeps ruining everything on this table, so pack up and move to another desk now",
        "I guess I'll just take a low grade on my watercolor painting since nobody around here watches wet paper",
        "I need clean space for wet paint and you need sketching room—could we place a board divider between us?",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each peer-conflict action with the step of the four-step interest-based resolution process it represents.",
      pairs: [
        ["Asking, 'Are you okay pausing for two minutes and talking through the schedule calmly?'", "Step 1: Safety and readiness check"],
        ["Explaining, 'I need quiet focus for the first ten minutes so I don't lose my place'", "Step 2: Name underlying interests"],
        ["Suggesting either alternating turns or reserving the side study alcove", "Step 3: Brainstorm options"],
        ["Writing the agreed turn order on a card and checking back at the end of class", "Step 4: Confirm agreement"],
      ],
    },
    check: {
      prompt:
        "When should a ninth grader STOP attempting peer-only conflict resolution and involve a trusted adult instead?",
      choices: [
        "Whenever threats, intimidation, bullying patterns, or feeling unsafe enter the interaction",
        "Whenever two classmates prefer different color themes or fonts on a shared group slideshow",
        "Whenever a lab partner asks to pause for two quiet minutes before responding to a suggestion",
      ],
      correct: 0,
    },
    reteach:
      "Remember the four-part 'Safe, Need, Trade, Seal' loop for manageable peer disagreements. First, confirm it is Safe and both people are steady enough to talk, text, or use AAC calmly. Second, state each Need clearly without attacking character. Third, explore a Trade—splitting time, swapping tasks, or adjusting space. Fourth, Seal the agreement by restating who does what and when, so neither person walks away guessing.",
    transfer: {
      setting: "shared greenhouse bench during biology",
      prompt:
        "During ninth-grade biology, Eli and Priya share one watering station and disagree because Eli wants full misting for ferns while Priya's succulent trays sit right beside them. Which peer-led resolution completes the process cleanly?",
      choices: [
        "Wait silently all week hoping the biology teacher spots soggy succulent soil and assigns new lab benches",
        "Shift succulents to the sunny end, tape a dry-zone line before misting, and check soil together Thursday",
        "Tell Priya that succulents are an impractical plant choice for biology and continue misting across the bench",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Two ninth-grade teammates both want to speak the closing slide of their history presentation because each researched half of the conclusion. Which sequence shows a complete start-to-finish peer resolution?",
      choices: [
        "Confirm calm readiness, share why each wants credit, split the closing into two parts, and rehearse handoffs",
        "Flip a coin immediately without hearing why the slide matters, then refuse to answer Q&A during class",
        "Email the history teacher right away requesting separate solo grades without mentioning the clash to the partner",
      ],
      correct: 0,
      rubric: {
        what: "resolving a manageable peer dispute start-to-finish using interest-based steps without adult prompting",
        notYet:
          "Relies on blaming demands, avoidance, or immediate adult intervention during a safe, solvable peer disagreement.",
        partly:
          "States a personal need or suggests one compromise, needing a prompt to include the other peer's interest or confirm the agreement.",
        yes: "Checks safety, names both sides' underlying interests, generates a mutually workable option, and confirms the shared agreement clearly.",
      },
    },
  },

  "aivo.social.9.respond-to-disclosure": {
    materials:
      "listening-first response card, reflection-stem strip, and support-choice prompt menu",
    stimulus:
      "Listening-First Disclosure Response Guide\n• Disclosure Case: After orchestra rehearsal, Hannah quietly shares with her friend Maya, 'I've been translating my grandma's clinic forms every evening this week and I feel completely drained trying to keep up with algebra too.'\n• Step 1 — Listen Fully: Pause devices, keep calm presence, let the person finish without interrupting.\n• Step 2 — Reflect Back: Paraphrase the feeling and weight accurately ('That sounds exhausting to juggle family medical forms on top of algebra').\n• Step 3 — Ask What Helps (Instead of Fixing): 'Do you want space to vent, quiet company, or help brainstorming?'",
    teach:
      "When a classmate trusts you with something personal or exhausting, the reflex to jump straight into advice—'You should just make a checklist!'—often leaves them feeling unheard rather than helped. Responding well to a disclosure starts with making room for their actual experience before offering any solutions. Listen steadily without hijacking the story with your own week, reflect back what you heard so they know you understood accurately, and then ask what kind of support they want right now. Sometimes a peer wants brainstorming, yet just as often they simply need quiet understanding or a calm companion while they catch their breath.",
    guided: {
      prompt:
        "Read Hannah's disclosure on the Listening-First Response Guide. Which response from Maya reflects back Hannah's experience and asks what she needs instead of rushing to fix the problem?",
      choices: [
        "Wait until you hear how many extra worksheets and family chores piled onto my own schedule this week!",
        "You should definitely tell your grandma to request a clinic interpreter tonight and rebuild your study calendar now",
        "Juggling clinic forms and algebra sounds exhausting—want space to vent, quiet company, or brainstorming?",
      ],
      correct: 2,
      hint: "Check all three steps on the guide: listen, reflect back what Hannah carried, and offer a choice of what kind of support she wants.",
    },
    practice: {
      prompt:
        "During lunch, Devon confides to his classmate Omar that he feels anxious about moving to a new apartment across town next month and leaving his neighborhood. Which reply uses reflective listening instead of minimizing or fixing?",
      choices: [
        "Moving across town while keeping up with school sounds heavy—want to talk more or just eat quietly?",
        "At least you're moving into a brand-new building across town, so honestly you have nothing to worry about",
        "Open the city transit app right now and let's map out three afternoon bus transfers before lunch ends",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Classify each response to a peer's personal disclosure by the communication pattern it uses.",
      pairs: [
        ["It sounds like carrying all that waiting without updates has been wearing you down.", "Reflective listening"],
        ["Would it help most to just vent, hang out quietly, or look at options together?", "Asking what they need"],
        ["You just need to stop worrying and finish your worksheet tonight.", "Premature fixing"],
        ["Oh, my week was ten times worse—let me tell you about my Tuesday.", "Shifting focus to self"],
      ],
    },
    check: {
      prompt:
        "Why is asking 'Do you want space to vent, quiet company, or help thinking through options?' often more respectful than immediately giving advice?",
      choices: [
        "Because ninth graders should never offer practical ideas even when a friend directly requests brainstorming",
        "It honors the speaker's autonomy and checks what support fits before offering solutions",
        "Because reflecting someone's words removes any need to remember what they shared during the conversation",
      ],
      correct: 1,
    },
    reteach:
      "Picture responding to a disclosure as opening a doorway rather than handing over a toolbox uninvited. First, pause your own agenda—set down your phone or turn your AAC/notebook toward listening. Second, mirror the core message in your own plain words so the person can confirm or correct your understanding. Third, ask one gentle steering question ('What would feel helpful right now?'). Remember that if a disclosure ever involves safety danger, you still follow safety escalation—listening with warmth while bringing in a trusted adult.",
    transfer: {
      setting: "lunch courtyard after an orchestra audition",
      prompt:
        "After a rough chair-placement audition, Tessa tells her friend Luis, 'My hands froze on the third measure and I feel embarrassed walking back into band tomorrow.' Luis communicates with a text-to-speech app. Which typed reply follows the listening-first guide?",
      choices: [
        "Here are four breathing and bow-hold drills you need to start practicing tonight so freezing never happens again",
        "Everybody messes up orchestra auditions at some point, so honestly just shrug it off and laugh about it",
        "Freezing after practicing so hard feels discouraging—want to talk it through or take a break over lunch?",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A classmate quietly shares after lab that they are worn out from helping care for a sick parent and worried about missing tomorrow's essay draft. Which response demonstrates listening, reflecting back accurately, and asking what the peer needs?",
      choices: [
        "Advise them immediately to drop two elective classes this semester so their homework feels lighter overall",
        "Reflect how draining caregiving plus an essay deadline feels, then ask if they want company, listening, or email help",
        "Mention that your cousin was sick last winter and spend the rest of passing period describing your own story",
      ],
      correct: 1,
      rubric: {
        what: "responding to a peer disclosure by listening steadily, reflecting understanding, and asking what support fits",
        notYet:
          "Jumps straight into unsolicited advice, minimizes the speaker's experience, or redirects attention onto self.",
        partly:
          "Listens respectfully or validates feelings, needing a prompt to check understanding accurately or ask what the speaker wants next.",
        yes: "Listens without interrupting, reflects the speaker's experience accurately, and asks what kind of support helps via speech, text, sign, or AAC.",
      },
    },
  },

  "aivo.social.9.setback-debrief": {
    materials:
      "three-column setback debrief sheet, controllable-versus-uncontrollable sorting cards, and next-step sticky card",
    stimulus:
      "Three-Column Setback Debrief Sheet (Jordan, Grade 9)\n• Setback Event: Did not advance to the varsity debate quarterfinals.\n• Column 1 — Observable Facts (No Harsh Labels): Won 1 of 3 rounds; lost Round 2 on unaddressed counter-evidence and Round 3 after a sudden room swap left 3 minutes to set up.\n• Column 2 — Controllable vs. Uncontrollable:\n  - Controllable: Prepping a counter-argument card sheet; packing backup printed notes.\n  - Uncontrollable: Sudden room reassignment and a new judge's judging style.\n• Column 3 — Single Next Step (Within 48 Hours): Draft three counter-evidence responses with partner during Wednesday club.",
    teach:
      "Setbacks in ninth grade—a low quiz score, a missed team cut, or a stalled project—sting in the moment, and feeling disappointed or frustrated is completely normal. What determines whether a setback becomes a dead end or a turning point is how you debrief it once the initial wave settles. A written setback debrief separates three distinct pieces: observable facts without cruel self-labels, what parts were actually inside your control versus outside it, and one specific next action you can take within forty-eight hours. Narrowing down to a single workable next step prevents overwhelm and puts momentum back in your hands.",
    guided: {
      prompt:
        "Examine Jordan's Three-Column Setback Debrief Sheet. Which factor from his debate weekend belongs on the 'controllable' side so he can target it next?",
      choices: [
        "Prepping a counter-argument card sheet and backup printed notes before rounds",
        "Preventing tournament hosts from ever reassigning debate classrooms at the last minute",
        "Controlling how a volunteer judge prefers to weigh speaking pace during Round 3",
      ],
      correct: 0,
      hint: "Look at Column 2 of Jordan's debrief and pick an action Jordan can actually prepare before the next tournament.",
    },
    practice: {
      prompt:
        "After receiving a 64% on her first ninth-grade chemistry unit test, Priya writes a setback debrief. Which 'Column 1 — Observable Facts' entry stays accurate and grounded without slipping into harsh self-labeling?",
      choices: [
        "I am completely hopeless at science and probably should avoid lab courses for the rest of high school",
        "I missed five balancing-equation items and ran short on time for the final graph question",
        "That unit exam was totally unfair and proved that reviewing chemistry chapters makes zero difference",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Classify each factor following a disappointing performance as controllable or uncontrollable.",
      pairs: [
        ["Practicing weak sections in 20-minute blocks earlier in the week", "Controllable"],
        ["A sudden downpour delaying the municipal bus twenty minutes", "Uncontrollable"],
        ["Asking the teacher during office hours to clarify two confusing steps", "Controllable"],
        ["Another competitor delivering an unexpectedly strong audition", "Uncontrollable"],
      ],
    },
    check: {
      prompt:
        "Why does the debrief sheet ask for a SINGLE concrete next step rather than a twelve-item overhaul of your whole life?",
      choices: [
        "Because ninth-grade students can realistically develop only one study skill per academic school year",
        "Because listing multiple goals cancels out the difference between controllable and uncontrollable items",
        "One specific, doable action builds follow-through instead of triggering overwhelm",
      ],
      correct: 2,
    },
    reteach:
      "Use the three-box 'Facts, Circle of Control, One Step' debrief whenever an effort falls short of your hope. Box one records what happened like a camera—zero insults, zero exaggeration. Box two draws a line down the middle: write what you could influence on the left and what sat outside your control on the right, then release energy from the right side. Box three picks ONE small, concrete move for the next two days—such as booking ten minutes of tutoring, revising two missed problems, or packing a backup charger.",
    transfer: {
      setting: "missed chemistry lab practical retry",
      prompt:
        "During a biology microscope practical, Leo accidentally bumped his slide right as the partner table shifted, leaving his sketch half-finished. Which written debrief completes all three parts—facts, controllable split, and single next step?",
      choices: [
        "Facts: slide shifted mid-sketch; Control: stage clips vs. table bump; Next step: book Thursday's makeup slot",
        "Facts: I panicked and wrecked the whole lab period; Control: every detail; Next step: study five hours nightly",
        "Facts: my table partner ruined my lab grade today; Control: nothing at all; Next step: hope the score drops",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "After missing the callback list for the spring play despite weeks of practice, Nadia writes a debrief entry in her notebook. Which entry meets every criterion of a constructive setback debrief?",
      choices: [
        "Deciding she lacks acting ability altogether and skipping every theater performance for the rest of freshman year",
        "Blaming the auditorium acoustics entirely and listing six vague promises to somehow try much harder next fall",
        "Facts: rushed two monologue lines; Control: pacing vs. limited cast slots; Next step: ask director for one tip",
      ],
      correct: 2,
      rubric: {
        what: "debriefing a setback by stating objective facts, separating controllable factors, and naming one workable next step",
        notYet:
          "Uses self-insults or external blame without distinguishing controllable actions or choosing a concrete next move.",
        partly:
          "Describes what happened objectively or notes a controllable factor, needing a prompt to narrow down to one doable next action.",
        yes: "Records neutral facts, clearly separates controllable from uncontrollable elements, and selects one specific, realistic next step.",
      },
    },
  },

  "aivo.social.9.values-in-tension": {
    materials:
      "competing-values balance mat, two-value scenario cards, and reflection journal",
    stimulus:
      "Competing Values Case Card: Loyalty vs. Honesty (Grade 9)\n• Situation: Priya's close teammate asks her to sign the attendance log for a robotics meeting the teammate skipped so the teammate stays eligible for Saturday's trip.\n• Value 1 — Loyalty / Care for a Friend: Wanting to stand by someone who has supported you all semester.\n• Value 2 — Honesty / Fairness to the Team: Keeping shared attendance rules trustworthy for members who attended.\n• Tension Insight: Hard choices rarely pit 'good' against 'bad'—they pit two genuine values against each other.",
    teach:
      "Many of the toughest ninth-grade choices are not simple tests between obviously helpful and obviously harmful options; they happen when two things you genuinely care about pull in opposite directions. Loyalty to a close friend can collide with honesty on a shared sign-in sheet, or family dependability can compete with personal independence on a weekend schedule. Weighing competing values means naming both commitments fairly, noticing what gets protected and what gets strained under each option, and choosing which value leads in this specific moment—while treating everyone involved with respect.",
    guided: {
      prompt:
        "Read the Competing Values Case Card. Why is Priya's situation an authentic values tension rather than an effortless choice?",
      choices: [
        "Because Priya cares very little about either supporting her robotics teammate or honoring club rules",
        "Both loyalty to a friend and honesty to the team matter, yet she cannot act on both identically",
        "Because club attendance logs rarely affect real trip eligibility or trust among high-school teammates",
      ],
      correct: 1,
      hint: "Look at the Tension Insight on the card: notice why both Value 1 and Value 2 feel genuinely important to Priya.",
    },
    practice: {
      prompt:
        "Continuing Priya's robotics dilemma, she decides that Honesty must guide her action on the sign-in log while still communicating with care for her friend. Which move puts that decision into action respectfully?",
      choices: [
        "Say privately she cannot forge a signature, then offer to ask the coach about a makeup hour together",
        "Sign her teammate's initials on the clipboard quietly and hope the robotics coach overlooks the handwriting",
        "Announce in front of the entire build room that her teammate asked her to falsify the attendance log",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each realistic ninth-grade dilemma with the pair of competing values pulling in opposite directions.",
      pairs: [
        ["Deciding whether to report an unfair rumor about a classmate even though your social circle wants to stay quiet", "Integrity versus Belonging"],
        ["Choosing between staying home to watch a sick sibling and attending a graded band dress rehearsal", "Family Responsibility versus Academic Commitment"],
        ["Speaking up when a close friend interrupts a quieter partner during group lab work", "Fairness versus Keeping the Peace"],
        ["Saving part-time earnings for a needed laptop versus lending the cash to a cousin right away", "Stability versus Generosity"],
      ],
    },
    check: {
      prompt:
        "When two personal values collide and you choose to act on one over the other in a specific situation, what does that mean about the value you did not prioritize right then?",
      choices: [
        "It signals that you have permanently discarded that second value for the remainder of high school",
        "It proves you reasoned poorly because authentic personal values never pull in opposite directions",
        "It still matters, and you can often honor it through honest, respectful communication",
      ],
      correct: 2,
    },
    reteach:
      "When two commitments pull at you, lay them side by side on a two-column scale instead of letting guilt spin in circles. Name Value A and Value B clearly, then ask three calm questions: Which commitment carries the bigger trust or safety stake right now? If Value A leads my decision, how can I still communicate so Value B isn't trampled unnecessarily? What will I explain—by voice, text, or note—so people understand my choice?",
    transfer: {
      setting: "family care duty versus varsity scrimmage",
      prompt:
        "Mateo values both family dependability and athletic commitment. His parent's evening shift runs late unexpectedly right before a non-league JV soccer scrimmage, leaving no one else to pick up his younger sister from aftercare. Which response shows clear weighing of values in tension?",
      choices: [
        "Skip picking up his sister without warning his family so he can play the opening half of the scrimmage",
        "Ignore his coach's follow-up messages completely and leave the JV soccer roster out of frustration",
        "Pick up his sister for family safety and message his coach right away with an honest update",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "In advisory, students reflect on a realistic case where two commitments collide. Which written, spoken, or AAC reflection demonstrates full skill in analyzing values in tension?",
      choices: [
        "Naming both competing values, explaining the pull, stating which value led, and noting how it was communicated",
        "Listing five positive values copied from the advisory poster without describing any moment where two collided",
        "Concluding that the decision felt simple because only one option held any worthwhile value for anyone",
      ],
      correct: 0,
      rubric: {
        what: "analyzing a moment when two personal values pulled in opposite directions and explaining which value guided action",
        notYet:
          "Describes a single preference without identifying two competing values or explaining the trade-off between them.",
        partly:
          "Names two competing values in a situation, needing a prompt to state clearly which value led the choice and why.",
        yes: "Names both competing values fairly, explains the concrete tension, identifies which value guided action, and reflects on the outcome respectfully.",
      },
    },
  },

  // ===========================================================================
  // GRADE 10 SOCIAL-EMOTIONAL LEARNING (14 skills)
  // ===========================================================================

  "aivo.social.10.decide-under-uncertainty": {
    materials:
      "uncertainty decision brief, known-versus-unknown chart, and review-trigger card",
    stimulus:
      "Uncertainty Decision Brief: Fall Course Registration (Elena, Grade 10)\n• Decision Due Friday: Choose Dual-Enrollment Biology or Honors Chemistry.\n• What Is Known: Honors Chemistry meets 2nd period on campus with a teacher Elena knows; Dual-Enrollment offers college credit but runs at the annex.\n• What Is Unknown Today: Final afternoon shuttle timetable and lab supply fee waiver timing.\n• Provisional Choice: Register for Honors Chemistry now (keeps schedule stable) while joining the Dual-Enrollment info waitlist.\n• Review Point: Revisit on May 22 once the district posts shuttle routes and fee waivers.",
    teach:
      "Real high-school and adult choices rarely come with one hundred percent of the facts neatly printed ahead of the deadline. Waiting indefinitely for total certainty can cost you opportunities, yet pretending unknowns do not exist leads to avoidable surprises. Deciding well under uncertainty combines three deliberate moves: act on the solid facts you have right now, write down explicitly what remains unknown, and attach a concrete review point—a date or new piece of evidence—that would prompt you to update or reverse your choice. Framing a decision as revisable keeps you moving steadily without locking you into blind guesses.",
    guided: {
      prompt:
        "Examine Elena's Uncertainty Decision Brief. What makes her registration plan well-built for incomplete information rather than a hasty guess?",
      choices: [
        "She lets Friday's registration deadline pass hoping open seats will still remain in both courses later",
        "She acts on confirmed schedule facts, names the shuttle and fee unknowns, and sets a May 22 review",
        "She enrolls in Dual-Enrollment immediately while assuming the district shuttle will automatically stop near home",
      ],
      correct: 1,
      hint: "Look at the last three bullets of Elena's brief: notice how she handles both what is known and what is still missing.",
    },
    practice: {
      prompt:
        "Marcus must tell his coach by Thursday whether he can join the spring weekend tennis ladder, even though his part-time bakery shift schedule for April has not posted yet. Which response handles uncertainty responsibly?",
      choices: [
        "Promise full attendance at every Saturday match now and figure out overlapping shifts later in April",
        "Decline the tennis ladder completely because April's bakery schedule has not posted by Thursday afternoon",
        "Join provisionally for alternate weeks, note April shift hours are unknown, and set April 2 to confirm",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Classify each statement from a student's summer-internship decision brief as a known fact, an explicit unknown, or a concrete review point.",
      pairs: [
        ["The paid clinic internship runs Tuesday through Thursday from 9 AM to 1 PM", "Known fact"],
        ["Whether city bus Route 14 will keep its summer morning schedule hasn't been announced", "Explicit unknown"],
        ["Re-evaluate the commute backup on June 5 when transit posts summer timetables", "Concrete review point"],
        ["Whether the supervisor can approve a 15-minute quiet lunch break for sensory recovery", "Explicit unknown"],
      ],
    },
    check: {
      prompt:
        "Why is naming a specific 'what would change my mind' trigger useful when making a provisional choice?",
      choices: [
        "It lets you update the plan based on new evidence rather than stubbornness or panic",
        "It warns advisors and supervisors that you prefer avoiding firm commitments on group calendars",
        "It eliminates any reason to gather confirmed facts or deadlines before picking your initial option",
      ],
      correct: 0,
    },
    reteach:
      "When a deadline arrives before all answers are in, use the 'Know, Don't Know, Check Back' frame. First, anchor your current choice in two or three confirmed facts (budget, deadlines, guaranteed support). Second, list one or two explicit unknowns so nobody is blindsided. Third, plant a calendar flag or evidence trigger—'If X information arrives by Date Y, I will revisit Option B.' That structure makes uncertainty manageable instead of paralyzing.",
    transfer: {
      setting: "regional robotics tournament travel sign-up",
      prompt:
        "Sign-ups for an April robotics travel van close Tuesday, while Sophia is still waiting to hear whether her family's grant covers the $90 hotel fee. Which action applies deciding under uncertainty?",
      choices: [
        "Skip the sign-up deadline entirely without checking with the advisor whether van seats are refundable",
        "Hold a refundable seat, flag the pending $90 grant status, and set March 15 as the review checkpoint",
        "Pay a non-refundable $90 deposit out of utility money assuming the grant approval is guaranteed",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Tenth-grader Devon is deciding whether to apply for a fall theater tech lead role before knowing how heavy his junior AP workload will feel. Which written decision note covers every required element of deciding under uncertainty?",
      choices: [
        "Writing 'I'll apply now and figure everything out later' with no mention of workload or checkpoints",
        "Listing five worries about junior AP classes without deciding whether to submit the tech application",
        "Applying for assistant tech lead on confirmed hours, naming AP load as unknown, and setting a week-3 review",
      ],
      correct: 2,
      rubric: {
        what: "making a provisional choice with incomplete information while naming unknowns and setting a clear review trigger",
        notYet:
          "Stalls indefinitely awaiting total certainty or commits blindly without acknowledging missing information.",
        partly:
          "Makes a reasonable choice and notes an uncertainty, needing a prompt to define a concrete date or condition to revisit the choice.",
        yes: "Acts on confirmed information, explicitly states what remains unknown, and establishes a clear review point or change condition.",
      },
    },
  },

  "aivo.social.10.decode-professional-rules": {
    materials:
      "workplace expectations decoder sheet, clarifying-question templates, and shift-readiness checklist",
    stimulus:
      "First-Job Expectations Decoder (Community Rec Center Front Desk)\n• Vague Rule: 'Be proactive on shift.' → Learnable Behavior: When no patrons wait at the desk, wipe counters, restock flyers, or ask the lead which checklist item is next.\n• Vague Rule: 'Give timely notice for shift swaps.' → Learnable Behavior: Message the shift lead via the team app at least 48 hours ahead and list who offered to cover.\n• Vague Rule: 'Dress work-ready.' → Learnable Behavior: Closed-toe sneakers, staff polo, and hair or lanyard clear of scanner gear.\n• Clarifying Principle: Unwritten workplace norms are learnable rules, never secret instincts—asking politely turns guesswork into clarity.",
    teach:
      "Stepping into a first job, internship, or formal interview can feel intimidating when adults toss around vague phrases like 'look professional,' 'take initiative,' or 'read the room.' Those phrases are not magic instincts that some people are born knowing; they are specific, learnable conventions that vary from one workplace to another. Decoding them means translating broad slogans into observable actions—exact arrival times, preferred communication channels, dress details, and break protocols. Asking one concise clarifying question via voice, email, text, or AAC during onboarding shows reliability and saves everyone from preventable misunderstandings.",
    guided: {
      prompt:
        "Using the First-Job Expectations Decoder, a new youth intern at a clinic is told, 'Keep communication professional during shifts.' Which clarifying question translates that vague rule into a concrete, learnable expectation?",
      choices: [
        "Do you prefer shift updates by staff text, clinic email, or checking in at the front desk?",
        "Why doesn't this clinic hand out a clear explanation of all its unspoken rules on day one?",
        "Should I remain completely silent for all four hours unless a nurse directly asks me a question?",
      ],
      correct: 0,
      hint: "Look for a respectful, concrete question that uncovers the exact channel and behavior expected on shift.",
    },
    practice: {
      prompt:
        "During a cafe interview, the manager says, 'We love people who stay proactive during slow afternoons.' Based on the decoder principle, what observable action matches that workplace convention?",
      choices: [
        "Standing behind the register scrolling personal feeds quietly until the next customer walks through the door",
        "Checking the shift list to restock napkins, wipe tables, or ask the lead what needs prep",
        "Reorganizing the manager's private supply shelves without asking so the back room looks tidier afterward",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each common vague workplace phrase with the explicit, learnable behavior it usually refers to.",
      pairs: [
        ["Arrive ready to start at 3:00 PM", "Clock in with apron/gear on by 2:55 PM rather than parking at 3:00"],
        ["Keep a professional tone on team chat", "Send clear shift updates without sarcasm or late-night off-topic memes"],
        ["Own mistakes early", "Alert the supervisor promptly when an error happens along with what you noticed"],
        ["Prepare for the interview", "Bring written availability, read what the site does, and prepare two questions"],
      ],
    },
    check: {
      prompt:
        "Why is viewing workplace conventions as 'learnable rules rather than instincts' especially empowering for first-time workers and neurodivergent teens?",
      choices: [
        "It shows that modern workplaces have zero shared expectations and every worker invents their own routine",
        "It proves that missing an unwritten norm during a first shift means a teen should avoid formal jobs",
        "It treats norms as concrete details anyone can ask about, write down, and practice steadily",
      ],
      correct: 2,
    },
    reteach:
      "Whenever a job posting, coach, or supervisor uses a fuzzy expectation—like 'dress appropriately' or 'be a team player'—run a three-step decode. Step one: spot the vague word. Step two: check written materials first (employee handbook, onboarding email, shift checklist). Step three: ask one direct, low-friction question ('To make sure I get this right on day one, what counts as business-casual shoes here?'). Writing the concrete answer in your phone notes or checklist turns unwritten guesswork into a clear playbook.",
    transfer: {
      setting: "summer veterinary clinic internship orientation",
      prompt:
        "At a veterinary clinic orientation, the coordinator tells tenth-grader Samira, 'Read the exam room energy before jumping in.' Samira wants to understand the actual rule without guessing. Which response decodes the expectation clearly?",
      choices: [
        "Ask for exact cues showing when to hand supplies versus step back quietly during client talks",
        "Nod politely while feeling unsure and hope she never accidentally speaks during an awkward moment",
        "Assume interns should step out into the hallway every time any pet looks slightly nervous",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Before starting his first shift at a community bike shop, Liam reviews a welcome email saying: 'Dress safely, check in promptly, and communicate early if running late.' Which written personal playbook decodes all three conventions into explicit actions?",
      choices: [
        "Copying 'Dress safely, check in promptly, communicate early' verbatim onto a sticky note without confirming details",
        "Confirming closed-toe shoes, arriving 5 minutes early to greet the lead, and saving the delay contact number",
        "Assuming every neighborhood bike shop allows open sandals and casual coworker texts ten minutes past shift start",
      ],
      correct: 1,
      rubric: {
        what: "decoding unwritten professional or workplace conventions into explicit, observable, learnable rules",
        notYet:
          "Treats vague workplace expectations as guesswork or innate personality traits without identifying concrete behaviors or questions.",
        partly:
          "Translates one vague norm into a specific action, needing a prompt to formulate clarifying questions for remaining unwritten rules.",
        yes: "Translates vague workplace expectations into observable actions and uses respectful clarifying questions via speech, email, text, or AAC.",
      },
    },
  },

  "aivo.social.10.divide-by-styles": {
    materials:
      "team working-style inventory cards, role-charter grid, and check-in agreement strip",
    stimulus:
      "Team Style & Role Charter (10th-Grade Documentary Project)\n• Samira: Strong visual organizer; works best in quiet solo drafting blocks with written specs.\n• Ben: Sharp script editor and researcher; communicates using an AAC tablet and typed group docs.\n• Keiko: Energized by live coordination; tracks deadlines and enjoys speaking Q&A aloud.\n• Luis: Hands-on camera and audio builder; prefers brief verbal demos over long text threads.\n• Team Charter Rule: Assign roles by genuine fit and access strengths, explain why the split is balanced, and set a midpoint check-in to rebalance if needed.",
    teach:
      "Fair teamwork does not mean forcing every member to perform the exact same task in the exact same communication mode. In any realistic high-school or workplace team, members bring varied working styles—some think best in quiet written drafts, some thrive in live discussion, some use AAC or text tools, and some excel at hands-on fabrication or editing. Dividing work effectively starts by surfacing each member's strengths and access preferences before claiming roles, matching tasks so workload stays genuinely balanced, and explaining the split openly. Including a quick midpoint review lets the team adjust roles if one slice turns out heavier than planned.",
    guided: {
      prompt:
        "Review the Team Style & Role Charter for the documentary project. Which role split uses all four sophomores' communication and working styles equitably without sidelining anyone?",
      choices: [
        "Require every teammate to deliver equal unscripted live voice narration even though Ben prefers typed script tools",
        "Have Keiko manage planning, script writing, and live Q&A while the other three wait for daily instructions",
        "Samira storyboards, Ben leads research/script via shared doc and AAC, Luis films, and Keiko tracks schedule/Q&A",
      ],
      correct: 2,
      hint: "Match each teammate's listed strength and preferred communication channel while keeping intellectual ownership shared across all four.",
    },
    practice: {
      prompt:
        "During a tenth-grade chemistry presentation, a group assumes that the only 'real' leadership role is speaking live at the podium without notes, which excludes a teammate who stutters and prefers presenting via captioned slides and concise Q&A cards. Which adjustment applies style-aware role division?",
      choices: [
        "Let the teammate lead data analysis with captioned slides and Q&A cards while a partner handles transitions",
        "Assign the teammate strictly to printing and stapling handouts so they stay offstage during the talk",
        "Tell the chemistry teacher the presentation cannot move forward unless every member speaks completely off the cuff",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each team member's stated working preference with the collaborative role and tool that fits best.",
      pairs: [
        ["Prefers asynchronous written editing and careful fact verification", "Research and script-review lead on shared document"],
        ["Communicates via AAC device and designs clear infographics", "Visual data designer and pre-programmed slide narrator"],
        ["Thinks aloud well and keeps groups aligned on schedules", "Timeline coordinator and live facilitator"],
        ["Learns through tactile building and equipment testing", "Prototype builder and lab-setup lead"],
      ],
    },
    check: {
      prompt:
        "Why should a team explicitly EXPLAIN its role split and include a midpoint review date rather than just assigning jobs once on day one?",
      choices: [
        "So outspoken teammates can quietly shift the heaviest research sections onto whoever speaks up least",
        "So everyone confirms balanced workload, sees how pieces connect, and can rebalance if one role grows",
        "So teammates can work in total isolation and avoid messaging each other until presentation morning",
      ],
      correct: 1,
    },
    reteach:
      "When dividing a group project, spend five minutes on a 'Styles First, Tasks Second' check-in using voice, chat, or cards. Step one: list every deliverable needed from start to finish. Step two: let each person share one strength and one preferred communication style (quiet solo blocks, live huddle, typed comments, AAC slides, hands-on build). Step three: pair deliverables to styles while checking that total effort stays fair, and write down one mid-project date to check how the split feels.",
    transfer: {
      setting: "student council fundraising booth committee",
      prompt:
        "Four sophomores plan a charity hot-cocoa booth: one loves spreadsheets and change tracking, one is calm handling crowds at the front counter, one prefers quiet graphic design from home, and one likes hauling and setting up tables. Which charter explains a fair split?",
      choices: [
        "Assign all four committee members to greet crowds at the counter and figure out budgeting afterward",
        "Give the graphic designer and table builder all pre-event setup while the other two help briefly at closing",
        "Match design, cash-box tracking, table setup, and counter service to styles, verify equal hours, and sync Thursday",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "In a tenth-grade civic-policy group, Maya prefers visual mapping, Devon types sharp policy summaries via laptop, and Carlos enjoys interviewing community staff aloud. Which team plan demonstrates full mastery of dividing work by styles?",
      choices: [
        "Pair Carlos with interviews, Devon with synthesis, Maya with data maps—documenting balanced hours and a Wednesday sync",
        "Have Carlos handle both live interviews and written drafting since he speaks quickly during group brainstorms",
        "Divide the policy paper randomly into page one, page two, and page three without discussing working preferences",
      ],
      correct: 0,
      rubric: {
        what: "dividing team roles around varied working and communication styles with a clear rationale and review plan",
        notYet:
          "Assigns roles arbitrarily, defaults to one communication style for everyone, or leaves workload severely unbalanced.",
        partly:
          "Matches some roles to member strengths, needing a prompt to justify workload balance or include a revisit checkpoint.",
        yes: "Maps deliverables to members' varied working and communication styles (honoring voice, text, AAC, visual, or hands-on strengths), explains the fair split, and builds in a review check.",
      },
    },
  },

  "aivo.social.10.hardest-class-plan": {
    materials:
      "four-week persistence tracker, strategy-versus-result chart, and course adjustment menu",
    stimulus:
      "Four-Week Persistence & Results Tracker (Marcus, Grade 10 — Algebra II)\n• Week 1 Plan: Re-read chapter notes 30 min nightly → Quiz 1: 62% (recognized definitions, stuck on multi-step factoring).\n• Week 2 Plan: Kept re-reading notes 45 min nightly → Quiz 2: 64% (more hours, almost no gain).\n• Week 3 Adjustment: Swapped passive re-reading for a 5-problem worked-error log + Tuesday tutoring check → Quiz 3: 78%.\n• Week 4 Adjustment: Added a 10-minute formula-selection warm-up before homework → Quiz 4: 84%.\n• Tracking Principle: Persistence means adjusting strategy based on evidence, not repeating an ineffective routine longer.",
    teach:
      "True persistence in your hardest high-school class is not grinding the exact same study habit harder while watching the same discouraging scores return. When you spend more hours passively highlighting or rereading notes and your quiz scores stay stuck in the low sixties, the data is telling you to change the method—not give up on the subject or blame your ability. Running a month-long persistence plan means picking a concrete study tactic, logging weekly effort alongside actual quiz or lab outcomes, and swapping in a higher-leverage strategy—such as worked-error logs, active retrieval, or targeted office hours—whenever results stall.",
    guided: {
      prompt:
        "Look at Marcus's Four-Week Persistence & Results Tracker. What did the shift from Week 1 (62%) to Week 2 (64%) reveal before he changed tactics in Week 3?",
      choices: [
        "More minutes of passive rereading barely moved factoring accuracy, signaling a tactic swap",
        "Marcus simply needed to extend passive note rereading to three hours nightly until hitting 90%",
        "Algebra II quiz performance rarely responds to tutoring checks or worked-error review logs",
      ],
      correct: 0,
      hint: "Compare Week 2's extra time spent rereading with the quiz jump that happened once Marcus switched methods in Week 3.",
    },
    practice: {
      prompt:
        "In tenth-grade AP World History, Nadia copies textbook paragraphs word-for-word for two weeks and earns 68% and 66% on document-analysis checks. Which Week 3 persistence adjustment uses her results wisely?",
      choices: [
        "Copy the exact same textbook sections more neatly into a fresh color-coded notebook for an extra hour",
        "Drop the weekly study tracker altogether because recording scores in the sixties feels discouraging",
        "Swap verbatim copying for drafting one thesis and two source proofs per document, then check teacher feedback",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each stalled learning pattern in a tough course with the evidence-based persistence adjustment that addresses it.",
      pairs: [
        ["Reading notes feels familiar, yet blank test prompts cause freezing", "Switch to closed-book active-recall self-quizzing"],
        ["Repeating the same sign or algebra error across homework sets", "Maintain a three-line worked-error log before each quiz"],
        ["Getting stuck ten minutes into problem sets and abandoning them", "Attend a 15-minute teacher or peer tutoring check with two marked questions"],
        ["Mixing up which method applies when problems appear out of chapter order", "Practice mixed-topic warm-ups naming the strategy before solving"],
      ],
    },
    check: {
      prompt:
        "Why is tracking both 'what strategy I tried' and 'what the quiz or work sample actually showed' essential over a four-week persistence plan?",
      choices: [
        "Because high-school honor rolls require students to log at least ninety minutes nightly in every subject",
        "Pairing method with real results shows which study habits actually move understanding forward",
        "Because keeping a written log guarantees every student earns 100% on the very first quiz adjustment",
      ],
      correct: 1,
    },
    reteach:
      "Think of a month-long persistence plan like tuning an experiment in lab: Effort is only helpful when paired with feedback. Each week, write down three short items—(1) the specific tactic you used, (2) the actual result on a quiz, essay, or check-in, and (3) one verdict: Keep, Tweak, or Swap. If two weeks pass with flat results, keep your steady commitment to the class while swapping the tool so your work starts paying off.",
    transfer: {
      setting: "sophomore honors physics lab series",
      prompt:
        "For two weeks in honors physics, Eli memorizes isolated vocabulary definitions and scores 65% and 67% on free-body diagram labs. After reviewing his tracker, he shifts Week 3 to sketching two practice force diagrams daily and verifying arrows with a lab partner, raising Week 3 to 81%. What does this illustrate?",
      choices: [
        "Matching study methods to the actual lab skill drives clearer progress than repeating mismatched effort",
        "Memorizing physics vocabulary terms has zero connection to science classes and should never be practiced",
        "Checking diagrams with a lab partner completely replaces the need to track personal quiz outcomes",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Returning to Marcus's Algebra II tracker (62% → 64% → 78% → 84%), which month-end reflection shows full mastery of using tracked results to guide persistence?",
      choices: [
        "Concluding that Quizzes 3 and 4 were just easier units and returning to passive note rereading for Unit 5",
        "Noting rereading stalled near 64%, while error logs, tutoring, and warm-ups lifted scores to 84%—keep them",
        "Deciding that scoring below 85% early in the month proves a four-week persistence tracker rarely helps",
      ],
      correct: 1,
      rubric: {
        what: "running a multi-week persistence plan in a challenging course and adjusting strategy based on tracked results",
        notYet:
          "Repeats an ineffective study habit without evaluating outcomes or abandons the plan after an early low score.",
        partly:
          "Tracks study effort and quiz outcomes for several weeks, needing a prompt to link flat results to a specific tactic change.",
        yes: "Logs strategies alongside concrete results over time and clearly pivots to higher-impact approaches when evidence shows effort is stalling.",
      },
    },
  },

  "aivo.social.10.identity-shapes-reading": {
    materials:
      "paired reader-lens article excerpt, perspective reflection frame, and discussion norm cards",
    stimulus:
      "Paired Reader Lens Excerpt: Local Transit Fare & Route Proposal\n• News Excerpt: 'City planners propose replacing two low-ridership 9:30 PM bus lines with app-requested electric micro-shuttles to cut operating emissions by 18%.'\n• Reader A (Devon, works evening restaurant dishes, uses prepaid data): Notices right away that app-only booking and unpredictable wait times could strand workers after closing.\n• Reader B (Chloe, lives near downtown bike lanes, active in climate club): Notices first the 18% emissions cut and lower fuel waste from half-empty late buses.\n• Reflection Anchor: Naming the lived lens behind your reading lets you explain why two thoughtful classmates highlight different details from the same text.",
    teach:
      "No reader approaches an editorial, novel, or news report as a blank camera; every person brings lived experiences, family responsibilities, languages, communities, and commitments that spotlight certain details first. In tenth-grade seminars, recognizing how one aspect of your own identity or background shapes what jumps out to you turns classroom disagreement into richer understanding. Instead of assuming a classmate missed the point because they reacted differently to the same paragraph, you can trace how each reader's perspective illuminated a different real consequence in the text. Naming your lens honestly—without claiming it is the only valid lens—sharpens both self-awareness and critical reading.",
    guided: {
      prompt:
        "Examine the Paired Reader Lens Excerpt. How do Devon's and Chloe's different lived experiences shape their first reactions to the exact same transit article?",
      choices: [
        "Devon skipped the emissions figure completely, whereas Chloe refused to read the word 'shuttle' carefully",
        "Late-shift bus reliance spotlights app-access risk for Devon; climate advocacy spotlights the 18% cut for Chloe",
        "One reader must be misreading the facts because a single news excerpt supports only one valid priority",
      ],
      correct: 1,
      hint: "Connect each student's specific background detail to the exact phrase in the excerpt that stood out most to them.",
    },
    practice: {
      prompt:
        "During tenth-grade English, a short story depicts a teenager declining an out-of-state scholarship to help run a family bakery. Priya, whose family immigrated and runs a neighborhood storefront, reads the choice as rooted in loyalty and shared pride; Sam, who grew up moving states often for independence, reads it as feeling trapped. Which seminar comment reflects strong identity-lens awareness?",
      choices: [
        "Anyone who reads the bakery choice as shared pride is clearly missing the author's actual central theme",
        "Strong seminar readers should erase all family memories completely before opening a work of fiction",
        "Growing up around a family shop highlighted shared pride for me, while Sam's lens highlighted independence",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each reader's lived experience or commitment with the detail they are most likely to notice first in a community news article about a new youth recreation center.",
      pairs: [
        ["Uses a manual wheelchair for daily mobility", "Whether entrance ramps, locker clearances, and adaptive fitness machines are listed"],
        ["Helps care for two younger siblings every afternoon", "Whether the center offers free mixed-age drop-in hours after 3:30 PM"],
        ["Volunteers with a neighborhood tree-canopy group", "Whether the parking lot plan preserves existing shade trees"],
        ["Works part-time saving for community college tuition", "Whether teen staff positions at the center are paid or unpaid"],
      ],
    },
    check: {
      prompt:
        "What is the key difference between explaining how your perspective shapes your reading versus assuming everyone shares your lens?",
      choices: [
        "Naming your lens links interpretation to lived context while leaving room for other evidence-backed views",
        "Naming your personal lens removes any need to quote exact lines or data from the assigned text",
        "Assuming everyone shares your lens keeps seminar discussions smoother by preventing differing reactions",
      ],
      correct: 0,
    },
    reteach:
      "Try the 'Window Frame' check after reading any opinion piece, story, or policy summary. First, quote the exact sentence that grabbed your attention most strongly. Second, ask quietly (or pass on sharing personal details publicly if you prefer privacy): What experience, community role, or value made that sentence stand out so clearly to me? Third, ask what a reader with a different daily routine might highlight from the exact same passage. Holding both windows open builds sharper, fairer analysis.",
    transfer: {
      setting: "civic media seminar on neighborhood zoning",
      prompt:
        "In a civic seminar on a proposed downtown noise ordinance after 10:00 PM, Marcus—whose parent works night-shift nursing and sleeps early—highlights resident rest, while Lena—who plays in a weekend youth band—highlights small-venue closures. Which statement bridges both lenses constructively?",
      choices: [
        "Neither classmate should join the ordinance discussion because home life makes readers overly biased",
        "Both students should ignore the noise ordinance text and vote strictly by personal friendship groups",
        "Marcus's night-shift household spots sleep protection while Lena's music background spots youth arts trade-offs",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Returning to the Local Transit Fare & Route Proposal, which written or AAC seminar entry demonstrates the full skill of connecting one aspect of identity or experience to a textual interpretation without assuming universal agreement?",
      choices: [
        "Writing 'This shuttle plan is obviously terrible and climate supporters ignore late-shift workers completely'",
        "Noting prepaid-data commuting flagged app-booking barriers for me, while climate focus reasonably flagged the 18% cut",
        "Summarizing the proposal headline in one brief line without linking any detail to reader experience or perspective",
      ],
      correct: 1,
      rubric: {
        what: "explaining how an aspect of identity or lived experience shapes textual interpretation without assuming everyone shares that lens",
        notYet:
          "Treats a personal reading as the single obvious truth or dismisses classmates' differing readings as uninformed.",
        partly:
          "Connects a personal reaction to an experience or value, needing support to contrast it fairly with another reader's evidence-based lens.",
        yes: "Clearly links an interpretation to a specific aspect of perspective or experience while acknowledging how another reader can highlight different text evidence.",
      },
    },
  },

  "aivo.social.10.map-stakeholder-interests": {
    materials:
      "four-quadrant stakeholder map, position-versus-interest cards, and fair-summary checklist",
    stimulus:
      "Stakeholder Positions vs. Underlying Interests Map (Closed-Campus Lunch Debate)\n• Issue: School board considers ending open-campus lunch for sophomores.\n• Students — Stated Position: 'Keep open campus!' | Underlying Interest: Fresh air, autonomy, budget-friendly off-campus meals, avoiding long cafeteria lines.\n• School Admin & Safety Staff — Stated Position: 'Close campus immediately!' | Underlying Interest: Student traffic safety near the four-lane avenue and accurate attendance during afternoon classes.\n• Nearby Corner-Store Owners — Stated Position: 'Don't cut off teen customers!' | Underlying Interest: Steady weekday lunch revenue that funds two staff shifts.\n• Cafeteria Nutrition Team — Stated Position: 'We need clear headcounts!' | Underlying Interest: Preventing food waste and having staffing to serve every student inside a 30-minute lunch.",
    teach:
      "Live school and community conflicts get stuck fast when each side repeats only its loudest demand—its stated position—while caricaturing everyone else as stubborn or selfish. Mapping stakeholders breaks that deadlock by listing every group genuinely affected by a decision and translating each side's surface demand into the fair, underlying interest it is trying to protect. When you describe even the group you disagree with accurately enough that they would nod and say 'Yes, that captures what matters to us,' creative compromises suddenly become visible. Fair stakeholder mapping does not require agreeing with every demand; it requires understanding real human stakes before proposing solutions.",
    guided: {
      prompt:
        "Inspect the Closed-Campus Lunch stakeholder map. Which statement fairly expresses the School Admin & Safety Staff's underlying interest rather than reducing it to a caricature?",
      choices: [
        "Administrators enjoy passing stricter campus rules whenever sophomores start enjoying weekday lunch breaks",
        "Safety staff want to protect pedestrian safety on the four-lane road and keep afternoon attendance accurate",
        "School leaders secretly want nearby neighborhood corner stores to lose weekday lunch revenue",
      ],
      correct: 1,
      hint: "Look under School Admin & Safety Staff on the map and separate their actual safety concern from hostile assumptions.",
    },
    practice: {
      prompt:
        "In the same closed-campus debate, a student editorial argues only about students and administrators while ignoring the Cafeteria Nutrition Team. Why does leaving out a quieter stakeholder weaken a proposed solution?",
      choices: [
        "Closing campus overnight without staffing plans would worsen lunch lines and food waste for everyone",
        "School nutrition teams control traffic-signal timing along the four-lane municipal avenue outside campus",
        "Mapping more than two stakeholder groups makes it impossible for student council to hold a timely vote",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Classify each quote from a community park-lighting debate as either a surface position or an underlying interest.",
      pairs: [
        ["Shut off every single athletic-field light at 7:00 PM sharp!", "Surface position"],
        ["Protecting nearby bedrooms from bright glare so shift workers can sleep", "Underlying interest"],
        ["Giving working teens safe, well-lit field hours after evening shifts and homework", "Underlying interest"],
        ["Keep the floodlights blazing until midnight seven nights a week!", "Surface position"],
      ],
    },
    check: {
      prompt:
        "What is the best accuracy test for checking whether you stated an opposing stakeholder's interest fairly on your map?",
      choices: [
        "Whether your summary makes your preferred side look clearly more thoughtful than every other group",
        "Whether you avoided quoting or referencing any real concerns voiced by that stakeholder group",
        "Whether someone in that group would recognize their core need as stated accurately without mockery",
      ],
      correct: 2,
    },
    reteach:
      "Use the 'Position on Top, Interest Underneath' iceberg sketch to map any school or town conflict. Above the waterline, write what each group is demanding ('Ban phones in hallways,' 'Extend library hours'). Below the waterline, ask 'What genuine safety, time, budget, or belonging need are they trying to protect?' List at least three affected groups—including one often overlooked—and state each group's core interest in plain, non-sarcastic language before drafting options.",
    transfer: {
      setting: "municipal bike-lane town hearing",
      prompt:
        "A town debates converting ten curbside parking spaces along Main Street into a protected bike lane. Which stakeholder summary fairly represents BOTH small-shop owners and teen bike commuters?",
      choices: [
        "Shop owners generally dislike outdoor cycling, while teen commuters show zero concern for local storefronts",
        "Shop owners need short-term loading and drop-off access; teen cyclists need physical traffic separation",
        "Both groups already want the exact same curb layout, so no street-design compromise is required",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Using the Closed-Campus Lunch stakeholder map, Maya proposes a pilot policy: keep open campus for sophomores who sign a crosswalk-safety pact, add a crossing guard on the four-lane road, and stagger cafeteria express grab-and-go lines. Why does this option reflect strong stakeholder mapping?",
      choices: [
        "It speaks to student autonomy, crosswalk safety, local shop access, and cafeteria flow together",
        "It chooses one loud stakeholder's surface demand while setting aside every other affected group's concern",
        "It postpones reviewing any stakeholder's practical needs until the following school year starts",
      ],
      correct: 0,
      rubric: {
        what: "mapping affected stakeholders in a live conflict and stating each party's underlying interest fairly",
        notYet:
          "Lists only one viewpoint or describes opposing groups with mocking labels rather than identifying real underlying needs.",
        partly:
          "Identifies multiple stakeholders and stated positions, needing a prompt to uncover the underlying interests behind demands.",
        yes: "Maps key affected stakeholders—including quieter parties—and states each group's underlying interest accurately and respectfully.",
      },
    },
  },

  "aivo.social.10.plan-safe-step-back": {
    materials:
      "relationship boundary spectrum card, four-part step-back planner, and trusted-support contact slip",
    stimulus:
      "Safety-First Step-Back Plan Card (Ava, Grade 10)\n• Warning Pattern: An older acquaintance in an online/after-school circle monitors Ava's location app, mocks her when she says no, and pressures her to cut off close friends.\n• Part 1 — Clear Brief Script (No Debating): 'I'm stepping back from hanging out and texting. Please respect my space.'\n• Part 2 — Safe Timing & Setting: Send via message or state in a public/supervised school area—never isolated alone.\n• Part 3 — Pre-Arranged Supports: Alert a trusted guardian or school counselor beforehand and walk to the bus with a close friend.\n• Part 4 — Digital & Boundary Follow-Through: Turn off location sharing, mute/block repeated pressure, and save screenshots if harassment continues.",
    teach:
      "Leaving an unhealthy or controlling friendship, group chat, or dating dynamic is rarely as simple as casually drifting apart—especially when the other person pushes back, guilt-trips, or tries to track your movements. Planning a safe step-back ahead of time puts calm structure around your autonomy so you are never improvising under pressure. A solid plan aligns four protective pieces: a short, firm script that states your boundary without inviting an argument; safe timing and a public or digital channel rather than an isolated spot; trusted adult and peer supports looped in BEFORE you deliver the boundary; and clear digital privacy steps afterward. You always deserve relationships built on mutual respect, and keeping help within reach is wise self-protection.",
    guided: {
      prompt:
        "Examine Ava's Safety-First Step-Back Plan Card. Why does Part 3 advise looping in a trusted adult and walking with a friend BEFORE sending the step-back message rather than waiting to see what happens?",
      choices: [
        "Pre-arranged support keeps Ava from being isolated if the person responds with pressure or anger",
        "High-school rules require a signed counselor permission slip before students may change social circles",
        "Informing a trusted guardian beforehand guarantees the acquaintance will immediately apologize and stop messaging",
      ],
      correct: 0,
      hint: "Think about safety during the hours right after setting a firm boundary with someone who has ignored boundaries before.",
    },
    practice: {
      prompt:
        "Devon realizes a peer he has been dating constantly demands his phone passcode, checks his messages, and accuses him whenever he studies with teammates. He drafts a Part 1 step-back script. Which wording sets a clear boundary without opening a debate?",
      choices: [
        "Maybe if you promise to check my texts less often we could meet alone behind the bleachers tonight",
        "This dynamic isn't healthy for me, so I'm ending contact. Please don't text or wait by my locker.",
        "I will leave location sharing on and quietly hope you eventually stop asking for my phone passcode",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each action in a safe step-back plan with the planning pillar it fulfills.",
      pairs: [
        ["Drafting a two-sentence boundary message that avoids arguing point-by-point", "Clear brief script"],
        ["Choosing to send the message from home with a guardian nearby instead of meeting alone after dark", "Safe timing and setting"],
        ["Asking a trusted friend to walk between third and fourth period together that week", "Pre-arranged supports"],
        ["Revoking location sharing, updating passwords, and saving harassing texts for an adult", "Digital safety follow-through"],
      ],
    },
    check: {
      prompt:
        "What distinguishes a manageable peer disagreement from an unhealthy pattern that calls for a structured safe step-back?",
      choices: [
        "Even a single disagreement over movie picks or homework splits calls for a formal safety plan",
        "Only physical fights qualify as unhealthy; digital tracking and constant put-downs are ordinary friction",
        "Unhealthy patterns involve repeated disrespect for 'no,' tracking, isolation, or intimidation",
      ],
      correct: 2,
    },
    reteach:
      "Build a step-back plan around four anchors: 'Short Script, Safe Spot, Support Team, Privacy Lock.' Keep your script short and firm—you do not owe a three-page defense to someone who ignores your boundaries. Pick a safe time and setting (never isolated, and text or a supervised space is completely valid). Tell a trusted adult—parent, counselor, coach, or aunt—and a reliable friend BEFORE you step back. Afterward, disable shared locations, mute or block persistent pressure, and tell your support adult right away if boundaries are crossed.",
    transfer: {
      setting: "leaving a controlling study-group chat",
      prompt:
        "In a tenth-grade study chat, one peer repeatedly mocks Keiko's AAC voice speed, screenshots her questions to ridicule them, and pressures her not to work with anyone else. Which step-back plan keeps Keiko safe and supported?",
      choices: [
        "Save screenshots, loop in her advisor first, send a brief exit line, mute/leave, and sit near trusted peers",
        "Remain silently inside the study chat through finals week so she avoids drawing awkward attention in class",
        "Agree to meet the mocking classmate alone in an empty stairwell after school to debate the screenshots",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Reviewing all elements of a safe step-back from an unhealthy relationship, which complete plan demonstrates readiness across script, timing, and supports?",
      choices: [
        "Writing a three-page list of past grievances and offering to talk it over alone after late evening practice",
        "Stopping replies silently while leaving location sharing active and telling zero trusted peers or adults",
        "Brief non-arguing script, safe message timing with a guardian aware, hallway company, and privacy lock",
      ],
      correct: 2,
      rubric: {
        what: "planning a safe step-back from an unhealthy relationship covering script, timing/setting, and trusted supports",
        notYet:
          "Plans an isolated confrontation, engages in prolonged debating, or omits trusted-adult and peer supports.",
        partly:
          "Drafts a clear boundary script or names a support person, needing a prompt to pair safe timing with privacy and follow-through steps.",
        yes: "Integrates a concise boundary script, safe timing/setting, pre-arranged trusted supports, and privacy follow-through clearly.",
      },
    },
  },

  "aivo.social.10.risk-with-data": {
    materials:
      "likelihood-versus-stakes matrix, verified teen safety data card, and personal-rule commitment slip",
    stimulus:
      "Likelihood × Stakes Risk Comparison Table (Grade 10 Driving & Ride Choices)\n• Fact 1 — Distracted Driving: Looking down at a text for 5 seconds at 55 mph covers about 403 feet—longer than a full football field—without eyes on the road.\n• Fact 2 — Seat Belt Use: Unbuckled teen passengers account for roughly half of teen vehicle fatalities even on short trips under 10 minutes.\n• Fact 3 — Impaired Driver Ride: Even if a friend insists 'I only had a little and it's five minutes away,' crash risk spikes sharply and potential stakes are life-altering.\n• Risk Rule Formula: Weigh BOTH how likely harm is AND how severe the stakes would be; set a clear personal rule BEFORE social pressure hits.",
    teach:
      "In the heat of a Friday night—when friends say 'Come on, it's only ten minutes down the road'—human brains naturally underestimate rare-seeming dangers and overestimate social awkwardness. Evaluating risk with evidence requires checking two dimensions side by side: likelihood (what reliable data shows about how often harm happens) and stakes (how permanent or irreversible the worst outcome would be). Even a moderate probability becomes unacceptable when the stakes include severe injury, arrest, or permanent harm. Setting a clear personal rule in advance—like always buckling up or keeping a zero-questions ride-home text code with a trusted adult—takes the guesswork out of high-pressure moments.",
    guided: {
      prompt:
        "Examine the Likelihood × Stakes Risk Comparison Table. Why is riding five minutes with an impaired driver a poor risk even if a peer insists they drove home safely once before?",
      choices: [
        "Traffic-safety crash data applies mainly to long interstate drives rather than five-minute neighborhood trips",
        "Teen passengers lose any practical choice once a driver unlocks the doors and starts the engine",
        "One lucky prior trip does not reduce elevated crash likelihood or irreversible safety stakes",
      ],
      correct: 2,
      hint: "Apply the Risk Rule Formula: check both actual crash likelihood and how permanent the stakes would be.",
    },
    practice: {
      prompt:
        "At 55 mph, glancing down at a group-chat notification for 5 seconds moves a vehicle roughly 403 feet blind. Which pre-committed personal rule uses that data practically for a new teen driver?",
      choices: [
        "Turn on Driving Focus and keep the phone in the glovebox or bag until fully parked",
        "Glance at incoming texts only on stretches of highway that look mostly straight and empty ahead",
        "Ask friends to text only two-word messages so reading notifications takes less attention while moving",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Classify each tenth-grade choice by its combination of likelihood and stakes.",
      pairs: [
        ["Riding unbuckled with a speeding, distracted driver on a wet road", "High likelihood, severe stakes"],
        ["Trying out for a new school club where you might feel nervous at first", "Moderate likelihood of awkwardness, low reversible stakes"],
        ["Taking an unmarked pill offered at a party whose contents are unknown", "Uncertain likelihood, life-threatening stakes"],
        ["Volunteering to answer a seminar question when you might need to revise one detail", "Moderate likelihood of error, low reversible stakes"],
      ],
    },
    check: {
      prompt:
        "Why do decision researchers recommend deciding your personal safety rule BEFORE entering a high-pressure social setting?",
      choices: [
        "Pre-set personal rules make it difficult to relax at concerts, weekend games, or group hangouts",
        "Pressure and fatigue cloud live estimates, while a pre-set rule gives an automatic exit path",
        "Peers rarely respect personal safety boundaries unless you carry a written contract to every event",
      ],
      correct: 1,
    },
    reteach:
      "Plot any risky choice on a quick two-question grid: 'What does real data—not rumors—say about how likely harm is?' and 'If the worst happens, is it fixable tomorrow or permanent?' Embarrassment from saying no fades in minutes; crash injuries or substance overdoses can change lives permanently. Write one clear, non-negotiable personal rule ('I never ride with an impaired or texting driver; I text my aunt the codeword for a ride') so your decision is already made before pressure arrives.",
    transfer: {
      setting: "weekend concert ride-home decision",
      prompt:
        "After a Saturday concert, Noah's ride-home driver has been vaping an unknown substance and bragging about hitting 80 mph on the parkway. Noah worries his friends will tease him if he skips the car. Which move follows data-informed risk evaluation?",
      choices: [
        "Climb into the backseat anyway because all three other friends already buckled in and want to leave",
        "Ride along while asking the driver to ease slightly off the accelerator without telling any adult",
        "Follow his pre-set rule: decline calmly, wait inside the lit lobby, and text his guardian for pickup",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Comparing two choices using evidence and stakes—Choice A (texting while driving 55 mph, ~403 ft blind) versus Choice B (pulling into a safe lot to reply 3 minutes later)—which personal rule and explanation shows complete mastery?",
      choices: [
        "403 blind feet carries irreversible crash stakes versus a 3-minute delay; commit to a 'park first' rule",
        "Texting at 55 mph stays manageable as long as the driver keeps one steady hand on the steering wheel",
        "All teen driving choices carry similar danger, so safety statistics rarely help shape useful personal rules",
      ],
      correct: 0,
      rubric: {
        what: "evaluating risky choices with real likelihood data and severity of stakes to set a concrete personal rule",
        notYet:
          "Relies on peer anecdotes ('everyone does it') or ignores the severity of irreversible consequences.",
        partly:
          "Cites a safety fact or stakes concern, needing a prompt to translate that evidence into a pre-committed personal rule.",
        yes: "Weighs both evidence-based likelihood and severity of stakes clearly and states a concrete, usable personal rule ahead of pressure.",
      },
    },
  },

  "aivo.social.10.self-set-deadlines": {
    materials:
      "five-week backwards-planning board, milestone checklist cards, and digital reminder template",
    stimulus:
      "Five-Week Capstone Milestone Board (Environmental Policy Brief — Due Friday, Week 5)\n• Week 1 (Fri): Narrow topic + save 3 credible sources in folder.\n• Week 2 (Fri): Complete bulleted claim-and-evidence outline.\n• Week 3 (Wed): Finish rough draft (includes 2-day buffer before Week 4).\n• Week 4 (Tue): Exchange peer/advisor feedback; (Fri) complete revisions.\n• Week 5 (Wed): Final citation & accessibility format check; (Fri) submit calmly.\n• Independence Anchor: Calendar alerts trigger each mini-deadline so progress does not depend on daily adult reminders.",
    teach:
      "Long multi-week projects in tenth grade feel deceptively spacious on day one—and suddenly crushing three nights before the final due date. Driving a multi-week project to completion without relying on daily adult nudges starts with backwards planning: slice the final product into four or five concrete, checkable milestones and attach self-chosen calendar alerts to each date. Building a small two-day buffer before your final revision week absorbs unexpected hiccups like a sick day or a busy sports tournament. Treating each interim checkpoint as a real mini-deadline turns one intimidating mountain into steady, predictable weekly steps.",
    guided: {
      prompt:
        "Inspect the Five-Week Capstone Milestone Board. Why did the student schedule the rough draft for Wednesday of Week 3 instead of Thursday night of Week 5?",
      choices: [
        "To build a delay buffer and protect dedicated time for feedback and revision before submission",
        "Because school policy briefs are not permitted to undergo citation edits during the final week",
        "So the student could skip Weeks 1 and 2 and draft the entire capstone project in one sitting",
      ],
      correct: 0,
      hint: "Look closely at what happens in Week 4 and Week 5 right after the rough draft milestone.",
    },
    practice: {
      prompt:
        "Mateo has a four-week history museum exhibit due on November 20 and wants to manage it independently without his guardians reminding him every evening. Which system actually sustains self-set deadlines?",
      choices: [
        "Write only 'Museum Exhibit — Nov 20' on his wall calendar and rely on memory to start early enough",
        "Set four concrete weekly deliverables with phone or tablet alerts two days before each checkpoint",
        "Wait until November 17 when deadline adrenaline feels sharp enough to push late into the evening",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each project milestone task with the week it belongs in on a four-week backwards-planned timeline.",
      pairs: [
        ["Choose focal question and gather three verified reference sources", "Week 1: Scope and sources"],
        ["Build structured outline and draft primary visual or data chart", "Week 2: Outline and core build"],
        ["Complete full rough draft with a two-day cushion for hiccups", "Week 3: Full draft and buffer"],
        ["Apply feedback revisions, verify citations, and confirm submission upload", "Week 4: Revise and finalize"],
      ],
    },
    check: {
      prompt:
        "Suppose you miss your self-set Wednesday rough-draft checkpoint because you caught a cold on Tuesday. What is the strongest self-management move on Thursday?",
      choices: [
        "Discard the milestone board for the rest of the month since the original Wednesday target slipped",
        "Skip writing the rough draft completely and jump straight into formatting the final bibliography",
        "Use your built-in buffer to finish Friday and shift next week's revision alert cleanly",
      ],
      correct: 2,
    },
    reteach:
      "Think of self-set deadlines as mile markers on a trail rather than punishments. Start at the final due date and count backward: 'Two days before due = polish check; one week before = feedback & revision; two weeks before = rough draft; three weeks before = outline & sources.' Pair each marker with a visible cue you actually look at—a phone alarm, planner checkbox, or desk card—and keep each milestone concrete enough that you can clearly answer 'Yes, done' or 'Not yet.'",
    transfer: {
      setting: "regional science fair display build",
      prompt:
        "With five weeks before the regional science fair, Elena needs to finish data trials, print graphs, mount her trifold board, and rehearse her two-minute summary via AAC or voice. Which checkpoint plan avoids a last-night scramble?",
      choices: [
        "Weeks 1–2 trials, Week 3 graphs, Week 4 board build with 48-hour buffer, Week 5 calm rehearsal",
        "Extend data trials through the end of Week 4 and glue charts onto the trifold the night before judging",
        "Ask her science teacher to send daily afternoon reminder texts listing which supply to finish next",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A tenth grader has three weeks to build a short bilingual neighborhood guide. Which self-set checkpoint schedule demonstrates realistic interim deadlines, verifiable outputs, and reminder independence?",
      choices: [
        "Week 1: brainstorm ideas casually; Week 2: think more about layout; Week 3: draft and print Sunday night",
        "Day 5: 6 sites + photos (alert); Day 11: full draft (alert); Day 16: peer check + buffer; Day 19: print test",
        "Asking a parent to inspect the project folder every single night at 7:00 PM instead of setting alerts",
      ],
      correct: 1,
      rubric: {
        what: "driving a multi-week project using backwards-planned interim deadlines, buffers, and self-managed reminders",
        notYet:
          "Tracks only the final due date or relies entirely on daily adult prompting to move a long project forward.",
        partly:
          "Sets a couple of interim milestones, needing support to make deliverables concrete, add a buffer, or attach self-reminders.",
        yes: "Breaks a multi-week project into verifiable interim deadlines with a realistic buffer and self-managed reminders, adjusting calmly when delays occur.",
      },
    },
  },

  "aivo.social.10.spot-thinking-traps": {
    materials:
      "three-entry thought record sheet, thinking-trap identifier cards, and evidence-check strip",
    stimulus:
      "Three-Entry Written Thought Record (10th-Grade Advisory)\n• Entry A (All-or-Nothing): Trigger — Scored 71% on one lab quiz. Thought — 'If I'm not getting A's, I'm completely hopeless at chemistry.' Evidence — Earned 85% and 88% on the prior two labs.\n• Entry B (Mind-Reading): Trigger — Partner hasn't replied to a project text for 90 minutes. Thought — 'She's definitely annoyed with me and wants a new partner.' Evidence — She has orchestra rehearsal until 5:00 PM.\n• Entry C (Catastrophizing): Trigger — Stumbled on one word during rehearsal. Thought — 'Tomorrow I'll freeze completely, everyone will laugh, and my grade will collapse.' Evidence — Practiced smoothly three times and has cue cards allowed.",
    teach:
      "When stress spikes, thoughts often arrive sounding like airtight facts even when they leap far beyond the real evidence. Checking a thought record is never about judging yourself for feeling anxious or discouraged—those emotions are completely valid signals. Instead, it is about spotting common thinking traps that exaggerate threat: all-or-nothing thinking (turning one setback into total defeat), mind-reading (treating a guess about someone's motives as proven truth), and catastrophizing (jumping straight to the worst-case spiral). Comparing the automatic thought against observable evidence lets you write a more accurate, grounded statement without forcing fake positivity.",
    guided: {
      prompt:
        "Inspect Entry B on the Written Thought Record. Which thinking trap appears in the thought 'She's definitely annoyed with me and wants a new partner,' and what evidence challenges it?",
      choices: [
        "All-or-nothing thinking, challenged by the fact that text reply speed never matters in group work",
        "Catastrophizing, challenged by the fact that ninety minutes passes quickly during afternoon classes",
        "Mind-reading, challenged by knowing she is in orchestra rehearsal until 5:00 PM with no sign of annoyance",
      ],
      correct: 2,
      hint: "Notice how the writer treats an unproven guess about someone else's inner feelings as certainty.",
    },
    practice: {
      prompt:
        "After missing two free throws during a scrimmage, Jordan writes in his thought log: 'Because I missed those shots, I ruined the whole season and Coach is going to cut me tomorrow.' Which thinking trap is steering that thought?",
      choices: [
        "Catastrophizing—leaping from two missed practice shots straight to a worst-case disaster",
        "Evidence checking—matching a realistic expectation to his free-throw percentage across practice",
        "Balanced reappraisal—acknowledging frustration while scheduling extra shooting drills tomorrow afternoon",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each thought-record sentence with the specific thinking trap it illustrates.",
      pairs: [
        ["One B-minus on an essay means I'm a total failure at writing", "All-or-nothing thinking"],
        ["My advisor glanced at the clock, so she clearly thinks my question is boring", "Mind-reading"],
        ["If I forget one date on Thursday's quiz, I'll fail tenth grade and ruin college", "Catastrophizing"],
        ["Either this poster looks museum-perfect or it is completely worthless", "All-or-nothing thinking"],
      ],
    },
    check: {
      prompt:
        "When rewriting a trapped thought into a grounded alternative, what makes a replacement statement genuinely helpful rather than fake cheerleading?",
      choices: [
        "Telling yourself you should never feel nervous, frustrated, or disappointed on difficult weeks",
        "Sticking to real evidence—holding both the genuine snag and your actual track record or next step",
        "Convincing yourself that every upcoming quiz and presentation in tenth grade will go flawlessly",
      ],
      correct: 1,
    },
    reteach:
      "Think of a thought record like a courtroom evidence check for your own brain. First, validate your feeling—feeling nervous or discouraged makes sense. Second, read the written thought and test it against three trap labels: Does it use extreme words like 'always/never/total failure' (all-or-nothing)? Does it guess what someone else is thinking without proof (mind-reading)? Does it snowball straight to disaster (catastrophizing)? Third, write one factual sentence that holds both the real snag and the real evidence.",
    transfer: {
      setting: "pre-audition jazz ensemble warm-up",
      prompt:
        "Before a jazz ensemble chair audition, Maya squeaks one reed note during warm-up and thinks, 'My whole audition is ruined—either I play cleanly from note one or I don't belong in band.' Which grounded reframe directly counters that all-or-nothing trap?",
      choices: [
        "I am guaranteed to take first chair effortlessly because reed squeaks almost never affect judges",
        "One warm-up squeak means swap reeds and reset—it does not erase months of steady preparation",
        "I should pack up my horn right now since an imperfect warm-up proves the audition is already over",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "In Entry A of the Written Thought Record ('Scored 71% on one lab quiz → I'm completely hopeless at chemistry'), which completed check names the trap accurately and writes an evidence-based counterweight?",
      choices: [
        "Mind-reading; counter-check: chemistry labs are actually easy and one quiz grade rarely matters anyway",
        "Catastrophizing; counter-check: I should stop feeling disappointed about earning a 71% immediately",
        "All-or-nothing; counter-check: 71% flags one tricky unit, while prior 85% and 88% labs show real capability",
      ],
      correct: 2,
      rubric: {
        what: "identifying a thinking trap in a written thought record and testing it against observable evidence",
        notYet:
          "Accepts the extreme thought as proven fact or dismisses the learner's underlying feeling instead of examining evidence.",
        partly:
          "Names a thinking trap or cites one piece of counter-evidence, needing a prompt to link both into a grounded statement.",
        yes: "Accurately spots all-or-nothing, mind-reading, or catastrophizing in a thought record and crafts a realistic, evidence-based check without invalidating feelings.",
      },
    },
  },

  "aivo.social.10.stress-threshold-scale": {
    materials:
      "personal 1–5 stress anchor scale, weekly rating tracker, and chosen-support action menu",
    stimulus:
      "Personal 1–5 Weekly Stress & Support-Trigger Scale (Sample Model)\n• 1 — Steady: Rested, focused, manageable workload.\n• 2 — Mild Stretch: Busy week, minor tension; normal routines hold steady.\n• 3 — Noticeable Strain: Trouble falling asleep, snapping briefly, drifting focus on homework.\n• 4 — High Load: Skipping meals, chest tightness or sensory shutdown, avoiding opening assignments.\n• 5 — Overwhelmed: Unable to function through daily classes; needs immediate trusted-adult backup.\n• Pre-Set Support Threshold: Trigger a chosen support at two consecutive days at 3, or ANY day reaching 4 (e.g., quiet break pass, counselor check-in email, or task-trimming huddle).",
    teach:
      "Waiting until stress hits an exhausting level five makes reaching out for help feel ten times harder, because overwhelm shrinks working memory and communication energy right when you need support most. Tracking your weekly load on a personal 1-to-5 anchor scale turns vague tension into clear, private self-knowledge—and remember, no number on the scale is ever 'bad' or 'wrong.' The real power comes from defining your concrete signals at each number and deciding ahead of time the exact score that triggers a support you chose yourself, such as a counselor check-in, sensory break card, extended deadline request, or trusted-adult conversation. Acting at your threshold keeps strain manageable before burnout takes hold.",
    guided: {
      prompt:
        "Examine the Personal 1–5 Stress & Support-Trigger Scale. Using the Pre-Set Support Threshold, Sam logs 2 on Monday, 3 on Tuesday, and 3 on Wednesday (sleeping poorly and losing focus). What should Sam do on Wednesday evening?",
      choices: [
        "Wait until hitting Level 5 next week because Level 3 still allows him to finish most daily tasks",
        "Activate a chosen support—like emailing his advisor to prioritize work or taking a quiet reset",
        "Erase Tuesday's Level 3 entry so his weekly self-monitoring log appears steadier on paper",
      ],
      correct: 1,
      hint: "Check the exact rule written in the Pre-Set Support Threshold line at the bottom of the scale.",
    },
    practice: {
      prompt:
        "Why is anchoring each number (1 through 5) to concrete personal cues—like sleep, meal skipping, or sensory fatigue—more reliable than simply writing 'fine' or 'stressed'?",
      choices: [
        "Concrete body and routine cues reveal rising load objectively before overwhelm clouds judgment",
        "Because every tenth grader shows identical physical stress reactions during busy exam weeks",
        "Because advisory teachers grade students each Friday on keeping their weekly ratings below 2",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each observable cue with the level on the 1–5 stress anchor scale it best represents.",
      pairs: [
        ["Sleeping well, keeping up with meals, and handling daily tasks steadily", "Level 1: Steady"],
        ["Two nights of restless sleep and irritable focus during evening homework", "Level 3: Noticeable strain"],
        ["Skipping lunch, shutting down in noisy halls, and avoiding school folders", "Level 4: High load"],
        ["Unable to get through basic class routines and needing immediate adult support", "Level 5: Overwhelmed"],
      ],
    },
    check: {
      prompt:
        "A classmate tells Priya that setting her support threshold at Level 3 means she is 'too sensitive' because he waits until Level 5. Which perspective reflects accurate self-awareness?",
      choices: [
        "Every student in an advisory group should adopt the exact same numerical threshold as their peers",
        "Waiting until Level 5 is wiser because early check-ins take time away from busy school counselors",
        "Thresholds are personal tools—using chosen support early prevents avoidable burnout",
      ],
      correct: 2,
    },
    reteach:
      "Think of a 1-to-5 stress scale like a dashboard temperature gauge rather than a scorecard. First, describe in plain words what Levels 1 through 5 look like in YOUR body, focus, and daily habits—no score is morally good or bad; it is simply data. Second, pick your yellow-light threshold (often two days at 3 or any 4). Third, write two pre-chosen supports right beside that threshold—spoken, typed, or on an AAC/break card—so when the yellow light blinks, you already know your next helpful step.",
    transfer: {
      setting: "playoff week and AP mock exams",
      prompt:
        "During playoff week and AP mock exams, Maya notices on Thursday morning that she skipped dinner Wednesday, feels chest tightness, and froze opening her laptop—her exact Level 4 anchors. Which response follows her threshold plan?",
      choices: [
        "Push through silently without telling anyone and skip lunch too so she can catch up on mock essays",
        "Recognize her Level 4 cue, send her pre-drafted check-in to coach and counselor, and take a reset break",
        "Bump her personal threshold from 4 up to 5 this week so she does not need to use any support today",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which student stress-monitoring card demonstrates full mastery of building a weekly 1–5 scale with a clear support threshold?",
      choices: [
        "Defining 1–5 cues, logging weekly, and setting '2 days at 3 or any 4 → break pass + email Ms. Chen'",
        "Marking every day as '1' regardless of sleep loss or exhaustion so adults never ask follow-up questions",
        "Writing 'Reach out if life gets really rough someday' without naming personal cues or a trigger score",
      ],
      correct: 0,
      rubric: {
        what: "monitoring stress on a personal 1–5 anchor scale and defining a clear threshold score for using chosen supports",
        notYet:
          "Leaves stress levels undefined or waits until severe overwhelm without identifying early cues or a support trigger.",
        partly:
          "Tracks weekly ratings or lists a helpful support, needing a prompt to connect a specific threshold score to a chosen action.",
        yes: "Defines observable 1–5 anchors, monitors weekly patterns without self-judgment, and specifies a clear threshold score linked to chosen supports.",
      },
    },
  },

  "aivo.social.10.summarize-group-barrier": {
    materials:
      "two-source barrier brief, source-corroboration grid, and respectful-framing checklist",
    stimulus:
      "Two-Source Barrier Summary Brief: After-School Activity Access\n• Source 1 — District Activity Bus Ridership Survey (2026): 61% of rural and transit-dependent tenth graders report skipping clubs because the sole late bus leaves at 4:15 PM while practices end at 5:30 PM.\n• Source 2 — Student Focus-Group Transcript Excerpt: 'We want to join robotics and theater—several of us already design parts during lunch—but without a 5:45 PM bus or a car at home, staying late isn't an option.'\n• Fair-Summary Rule: Cite both sources accurately, name the structural barrier clearly, and honor students' agency and strengths rather than reducing them to obstacles.",
    teach:
      "Summarizing a barrier that a group of people faces in school or community life takes both solid evidence and genuine respect. Relying on a single rumor or anecdote skews the picture, so responsible social awareness draws on at least two credible sources—such as quantitative survey data paired with firsthand voices from the group itself. Just as important is how you frame the people involved: a fair summary pinpoints the concrete structural obstacle (like bus timing, inaccessible rooms, or fees) while recognizing the group's full talents, initiative, and agency. Explaining a barrier clearly without pity or stereotypes opens the door to practical, dignified solutions.",
    guided: {
      prompt:
        "Read both sources in the After-School Activity Access brief. Which summary uses both sources accurately while keeping the framing fair and respectful to transit-dependent students?",
      choices: [
        "Survey data (61%) and focus-group quotes show a 4:15 PM bus cutoff blocks engaged students from clubs",
        "Rural and bus-riding students generally lack motivation for clubs, explaining why 61% rarely stay past 4:15 PM",
        "Because transit barriers exist, bus-riding students cannot contribute meaningfully unless adults run clubs for them",
      ],
      correct: 0,
      hint: "Check which option cites both the 2026 survey and the student voices while naming the bus schedule—not student character—as the barrier.",
    },
    practice: {
      prompt:
        "A tenth-grade civic team researches barriers facing deaf and hard-of-hearing students at school assemblies using (1) the district accessibility audit and (2) interviews with three deaf students. Which line violates fair, non-reductive framing?",
      choices: [
        "Audit records and student interviews show uncaptioned videos and unmic'd Q&A block real-time access",
        "Deaf students proposed adding live caption screens and passing handheld mics during audience questions",
        "Deaf students are defined mainly by missing assemblies and need classmates to speak for them at school",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Classify each sentence about a community barrier as either evidence-backed structural framing or stereotyping/reductive framing.",
      pairs: [
        ["Two sources show 5:00 PM clinic hours conflict with hourly parents' shifts, limiting routine checkups", "Evidence-backed structural framing"],
        ["Families who miss weekday clinic slots just don't prioritize preventive health", "Stereotyping or reductive framing"],
        ["Library usage logs and teen interviews show neighborhood Wi-Fi dead zones slow online homework uploads", "Evidence-backed structural framing"],
        ["Students without home broadband are simply behind their peers in overall capability", "Stereotyping or reductive framing"],
      ],
    },
    check: {
      prompt:
        "Why does combining a statistical report with firsthand accounts from members of the affected group strengthen a barrier summary?",
      choices: [
        "Relying on two sources guarantees the summary never needs a fairness check for subtle stereotypes",
        "Data shows scale while firsthand voices clarify lived specifics and honor the group's own insight",
        "Firsthand student quotes are most useful when they contradict every figure published in the survey",
      ],
      correct: 1,
    },
    reteach:
      "Use the 'Two Sources + System, Not Stereotype' check whenever you summarize an obstacle facing a community. First, pair at least two independent sources (for example, official data or policy rules plus firsthand testimony). Second, put the barrier itself in the subject position—schedules, transit gaps, missing captions, cost fees—rather than blaming or pitying the people navigating it. Third, include the group's own strengths or proposed fixes so readers see capable people encountering a solvable obstacle.",
    transfer: {
      setting: "school board equity committee report",
      prompt:
        "Tenth-grader Luis summarizes barriers to weekend STEM competitions using (1) club fee records showing $120 registration dues and (2) interviews with working students who mentor middle-school coders on weekdays. Which closing sentence keeps his summary fair and source-supported?",
      choices: [
        "Working students likely face too many personal limits to manage competitive weekend robotics events",
        "One casual hallway comment proves that weekend STEM competitions should be canceled across the district",
        "Fee records and interviews show $120 dues—not lack of skill—block capable student mentors from entering",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Returning to the After-School Activity Access brief, which presentation slide bullet completes the full skill of summarizing a barrier with at least two sources and fair framing?",
      choices: [
        "Writing '61% of bus riders skip clubs' on a slide with zero mention of the 4:15 PM bus or student quotes",
        "Citing both the 61% survey and student quotes: 4:15 PM bus cutoff blocks active contributors; propose 5:45 PM bus",
        "Describing rural transit riders as disadvantaged teens who struggle to keep up with campus student life",
      ],
      correct: 1,
      rubric: {
        what: "summarizing a barrier faced by a group using at least two credible sources with fair, non-reductive framing",
        notYet:
          "Relies on stereotypes, single anecdotes, or framing that reduces a group of people to the obstacle they face.",
        partly:
          "Cites two sources accurately or avoids stereotyping, needing support to combine multi-source evidence with agency-affirming phrasing.",
        yes: "Synthesizes at least two credible sources to pinpoint a structural barrier clearly while representing the group's agency and strengths fairly.",
      },
    },
  },

  "aivo.social.10.swap-coping-habit": {
    materials:
      "seven-day coping-swap log, trigger-and-need mapper, and substitute-activity menu",
    stimulus:
      "Seven-Day Coping-Habit Swap Log (Omar, Grade 10)\n• Unhelpful Habit: Scrolling tense comment threads until 12:30 AM after exhausting evenings.\n• Need Behind the Habit: Mental decompression and quiet transition after a loud, high-demand day.\n• Planned Substitute: Plug phone across the room at 10:15 PM; spend 15 minutes sketching with lo-fi music or stretching.\n• Seven-Day Result: Swapped successfully 5 of 7 nights (felt noticeably more rested); slipped Wednesday and Friday when phone stayed on the pillow—next tweak: move charger permanently to desk.",
    teach:
      "Trying to quit an unhelpful coping habit—like late-night doomscrolling, skipping meals under stress, or snapping in group chats—through sheer willpower rarely lasts, because every habit is trying to meet a real underlying need. Late-night scrolling often chases mental decompression; snapping can seek instant breathing room. Replacing the habit works far better when you first identify the trigger and the genuine need underneath, pick a realistic substitute action that meets that same need without the hangover, and log a seven-day test run. Treating slips as useful clues about your environment—like moving a phone charger across the room—keeps habit change steady and shame-free.",
    guided: {
      prompt:
        "Examine Omar's Seven-Day Coping-Habit Swap Log. Why did his planned substitute (15 minutes of sketching and lo-fi music) work five nights out of seven?",
      choices: [
        "It eliminated all sophomore homework demands so Omar stopped feeling worn out in the evenings",
        "It proved that slipping on two nights out of seven means switching to a completely different goal",
        "It met his actual need for quiet decompression without dragging him into a late scrolling spiral",
      ],
      correct: 2,
      hint: "Connect the 'Need Behind the Habit' line directly to what Omar's substitute activity provided.",
    },
    practice: {
      prompt:
        "Whenever tenth-grader Chloe hits a frustrating math step, her automatic habit is slamming her laptop shut and avoiding the assignment for two days, chasing quick relief from frustration. Which substitute activity addresses the real need for a brief reset without creating a two-day backlog?",
      choices: [
        "Force herself to stare at the exact same confusing math step for two straight hours without standing up",
        "Take a 5-minute water/stretch reset, jot one stuck question, and try the next easier problem",
        "Switch straight to watching short video clips whenever any homework step feels slightly unfamiliar",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each unhelpful coping habit with the realistic substitute activity that meets the same underlying need more constructively.",
      pairs: [
        ["Doomscrolling late at night to unwind after a noisy day", "15 minutes of calm music, sketching, or dim-light stretching with phone across the room"],
        ["Firing off sarcastic replies in a chat when feeling overwhelmed", "Pausing notifications for 15 minutes and walking outside or drafting a private note"],
        ["Isolating completely in a dark room all weekend when lonely and stressed", "Messaging one low-pressure friend for a quiet walk or studying side by side"],
        ["Skipping meals while anxious about a deadline to 'save time'", "Keeping a quick grab-and-go snack and water bottle right at the study desk"],
      ],
    },
    check: {
      prompt:
        "On Omar's seven-day log, he slipped back into late scrolling on Wednesday and Friday. What makes his response to those two slips effective self-management?",
      choices: [
        "He treats the slips as environment data and moves his phone charger permanently onto his desk",
        "He concludes that five successful nights out of seven is not enough and stops tracking habits",
        "He erases Wednesday and Friday from his notebook chart so the weekly log displays a perfect streak",
      ],
      correct: 0,
    },
    reteach:
      "Use the 'Need, Swap, Log, Tweak' loop to test a healthier coping response for one week. Step one: name the trigger and the honest need behind the old habit (rest, distraction, sensory calm, or connection). Step two: pick a concrete substitute that takes low friction to start in that exact moment. Step three: track seven days with simple checkmarks and brief notes—no guilt on rough days. Step four: review what made successful days easier and tweak your environment for week two.",
    transfer: {
      setting: "pre-shift retail stress routine",
      prompt:
        "Before busy Saturday retail shifts, Noah used to gulp two sugary energy drinks to fight nervous fatigue, leaving him jittery and crashing mid-shift. He logs a 7-day swap to a balanced protein snack, cold water, and five slow breathing cycles in the break room—working 6 of 7 shifts. What should his week-end review focus on?",
      choices: [
        "Noting what made 6 of 7 shifts steadier and stashing a backup locker snack for rushed mornings",
        "Going back to two sugary energy drinks because missing one shift out of seven breaks the habit",
        "Deciding he needs zero snacks, water, or decompression before busy weekend retail shifts anymore",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which student reflection completes the full skill of replacing an unhelpful coping habit with a planned substitute and reviewing a week of logged swaps?",
      choices: [
        "Writing 'I will stop stress-scrolling forever starting Monday' with no trigger, substitute, or log",
        "Trying a replacement once on Tuesday, skipping the rest of the week, and guessing whether it helped",
        "Linking scrolling to afternoon decompression, testing a 10-minute walk for 7 days (5/7), and noting cues",
      ],
      correct: 2,
      rubric: {
        what: "replacing an unhelpful coping habit with a planned substitute that fits the underlying need and evaluating a week-long log",
        notYet:
          "Attempts to quit a habit through vague willpower without identifying the underlying need, substitute action, or tracking.",
        partly:
          "Selects a workable substitute habit or tracks a few days, needing a prompt to review what the week-long pattern shows.",
        yes: "Connects a habit to its underlying need, tests a realistic substitute across a week-long log, and draws a constructive next adjustment from the results.",
      },
    },
  },

  "aivo.social.10.two-ethical-lenses": {
    materials:
      "dual ethical-lens comparison mat, scenario case cards, and verdict-comparison graphic organizer",
    stimulus:
      "Dual Ethical Lens Case Brief: Literary Magazine Late Submission\n• Scenario: A ninth grader submits a strong poem 18 hours past the published 5:00 PM deadline after a neighborhood transformer outage cut home power and internet for two days.\n• Lens 1 — Rules / Procedural Fairness: Ask 'Was the published rule applied consistently to every entrant?' Verdict: Enforce the 5:00 PM cutoff so entrants who rushed to finish on time are treated identically.\n• Lens 2 — Care / Context & Equity: Ask 'Who faces avoidable harm from circumstances beyond their control, and how can we respond with care?' Verdict: Grant a documented emergency grace exception so an uncontrollable power outage does not silence a student's work.\n• Comparison Insight: Comparing two ethical lenses clarifies WHY thoughtful people reach different verdicts and helps craft fairer policies.",
    teach:
      "Complex real-world choices rarely resolve with one simple slogan, because different ethical frameworks ask fundamentally different guiding questions. A rules or procedural-fairness lens checks whether consistent standards apply equally to everyone without favoritism. A care or outcomes lens checks who might be harmed, what uncontrollable context mattered, and how a choice affects relationships and community well-being. Testing a single scenario through TWO distinct lenses—and comparing where their verdicts agree or collide—sharpens ethical reasoning far beyond gut reaction. Even when you ultimately pick one path, seeing both verdicts helps you design cleaner, more transparent solutions.",
    guided: {
      prompt:
        "Examine the Literary Magazine Late Submission case brief. Why do Lens 1 (Rules / Procedural Fairness) and Lens 2 (Care / Context & Equity) reach opposite verdicts on the exact same facts?",
      choices: [
        "Because Lens 1 ignores the published deadline while Lens 2 ignores the neighborhood power outage",
        "Lens 1 prioritizes uniform rules for all entrants; Lens 2 prioritizes preventing harm from an outage",
        "Because only one of the two frameworks is treated as valid in real high-school policy decisions",
      ],
      correct: 1,
      hint: "Compare the exact guiding question each lens asks in the case brief.",
    },
    practice: {
      prompt:
        "During a tenth-grade science fair, a student's partner falls seriously ill the morning of judging. Under a strict Rules Lens, all members must speak to earn full presentation points; under a Care and Outcomes Lens, penalizing a hospitalized student harms fairness and discourages honesty about illness. Which statement accurately compares the two verdicts?",
      choices: [
        "Both ethical lenses require disqualifying the entire science team immediately so judging stays on schedule",
        "Neither ethical lens applies to school science fairs because ethics frameworks cover only courtroom trials",
        "Rules favors holding live speaking strictly; Care/Outcomes favors an excused makeup or recorded AAC/video clip",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each guiding ethical question with the ethical lens it represents.",
      pairs: [
        ["Are we applying the exact same stated standard to every person without playing favorites?", "Rules / Procedural Fairness lens"],
        ["Who could experience avoidable harm here, and what contextual support protects dignity?", "Care / Relational Equity lens"],
        ["Which option produces the best overall safety and well-being for the whole community?", "Outcomes / Consequences lens"],
        ["Does this action uphold the explicit promises and guidelines everyone agreed to upfront?", "Rules / Procedural Fairness lens"],
      ],
    },
    check: {
      prompt:
        "After seeing Lens 1 and Lens 2 clash in the Literary Magazine scenario, the editorial board updates next semester's guidelines to state: 'Published deadlines apply to everyone, with a transparent 24-hour emergency grace window available to any student who notifies an editor.' What does this policy update accomplish?",
      choices: [
        "It drops submission deadlines completely so students no longer need to plan around publication dates",
        "It blends both lenses—keeping uniform transparent rules alongside equitable emergency care for all",
        "It shows ethical lenses were unhelpful because the editors changed the submission rule afterward",
      ],
      correct: 1,
    },
    reteach:
      "Picture ethical lenses like switching camera filters on the same scene: the facts stay identical, yet each filter highlights a different moral priority. Step one: state the scenario plainly. Step two: apply Lens A (for instance, Rules/Fairness: 'What does consistent adherence require?') and write Verdict A. Step three: apply Lens B (for instance, Care or Outcomes: 'What prevents harm or produces the best result?') and write Verdict B. Step four: place Verdict A beside Verdict B and explain in one sentence where they align or pull apart.",
    transfer: {
      setting: "community esports league tie-breaker ruling",
      prompt:
        "In a youth community esports bracket, Team B disconnects for 90 seconds due to a documented venue router crash during a tied match. Captain Priya compares a Rules Lens (match continues automatically on disconnect) with an Outcomes and Fairness Lens (replaying the tied final minute preserves a skill-based result). Which conclusion shows balanced dual-lens reasoning?",
      choices: [
        "Ignore the venue router crash log completely because tournament rules should never be reviewed mid-bracket",
        "Disqualify both rosters immediately so league captains never have to weigh two competing viewpoints",
        "Compare both verdicts—strict rules favor Team A; fairness favors replaying—and propose a venue-outage rule",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A tenth-grade civic seminar debates whether a peer tutor should report a classmate who shared a test photo in a group chat. Which response tests the scenario with two named ethical lenses and clearly compares their verdicts?",
      choices: [
        "Compare Rules/Fairness (report to protect honest test-takers) with Care/Outcomes (protect integrity without public shaming)",
        "Write 'I would probably stay quiet because reporting feels awkward' without testing any ethical framework",
        "State 'Every ethical lens agrees that strict rules are the only factor worth checking' without testing a second lens",
      ],
      correct: 0,
      rubric: {
        what: "evaluating a realistic scenario through two distinct ethical lenses and comparing the resulting verdicts",
        notYet:
          "Offers a single gut opinion without applying two identifiable ethical frameworks or comparing how their conclusions differ.",
        partly:
          "Applies one ethical lens clearly and mentions a second viewpoint, needing a prompt to compare the two verdicts explicitly.",
        yes: "Evaluates a real scenario through two named ethical lenses (e.g., rules vs. care or fairness vs. outcomes) and clearly compares their verdicts and trade-offs.",
      },
    },
  },
};
