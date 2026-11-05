import type { SkillGraph } from "../types.js";

/**
 * DRAFT. Provenance: ai_drafted. Reviewer: null.
 * Aivo-native scope: no framework codes or clinical claims are invented.
 * Learners choose accessible communication modes and disclosure levels.
 * AAC, sign, text, visual records and speech can express the same reasoning;
 * eye contact, emotional conformity, rapid responses and masking are not goals.
 * Voluntary/fictional records protect privacy without supplying the decisions
 * being assessed. Local resources and sensitive scenarios need SME verification.
 */
export const k12w2Sel9To12: SkillGraph = {
  id: "k12w2-sel-9-12",
  title: "Social and emotional learning: K12-2 Wave 2, grades 9–12",
  version: "0.1.0",
  status: "draft",
  source: "K12-2 Wave 2 — authored against data/k12-universe/social.json; ai_drafted, reviewer null",
  framework: "CASEL",
  subject: "sel",
  gradeBand: "9",
  skills: [
    {
      "id": "aivo.social.9.connect-friend-to-help",
      "title": "Know when peer support needs backup",
      "description": "I can stay supportive while bringing in someone equipped to help.",
      "subject": "sel",
      "gradeBand": "9",
      "frameworkRefs": [],
      "subDomain": "relationship-skills",
      "universeRefs": [
        "u.social.aivo.relationship-skills.9.connect-friend-to-help"
      ],
      "prerequisites": [
        "aivo.social.9.respond-to-disclosure"
      ],
      "evidenceStatements": [
        "Given a fictional peer-distress scenario and a verified school support map, identify what a peer can reasonably offer, select the appropriate trusted adult or service when the situation exceeds peer help, and compose a supportive handoff message without promising secrecy about immediate danger."
      ]
    },
    // Graph-local entry point: Basic greetings and reciprocal communication lie in k12w1-sel-k-8 and speech graphs; this is graph-local, not a claim of no prior learning.
    {
      "id": "aivo.social.9.prepared-introduction",
      "title": "Prepare an opening for a new setting",
      "description": "I can make a brief first contact that gives another person a useful way to respond.",
      "subject": "sel",
      "gradeBand": "9",
      "frameworkRefs": [],
      "subDomain": "relationship-skills",
      "universeRefs": [
        "u.social.aivo.relationship-skills.9.prepared-introduction"
      ],
      "prerequisites": [],
      "evidenceStatements": [
        "For a new club, class, or job-role simulation, prepare two short introduction lines with chosen name/interests or role and a relevant question; deliver them through speech, text, sign, AAC, or a prepared card without eye-contact or speed criteria."
      ],
      "entryPoint": true
    },
    {
      "id": "aivo.social.9.resolve-without-adult",
      "title": "Work through a manageable peer dispute",
      "description": "I can use a conflict process myself when the situation is safe for peer problem-solving.",
      "subject": "sel",
      "gradeBand": "9",
      "frameworkRefs": [],
      "subDomain": "relationship-skills",
      "universeRefs": [
        "u.social.aivo.relationship-skills.9.resolve-without-adult"
      ],
      "prerequisites": [
        "aivo.social.9.analyze-own-conflict-role",
        "aivo.social.9.values-in-tension"
      ],
      "evidenceStatements": [
        "In a safe simulated peer disagreement, state both parties’ interests, generate options, agree on an actionable next step, and check the agreement without adult prompts that supply the steps; a learner-chosen visual/AAC guide is permitted. Identify when coercion or danger requires adult help instead."
      ]
    },
    // Graph-local entry point: Recognizing options and consequences is taught in k12w1-sel-k-8; this is a graph-local decision-review start.
    {
      "id": "aivo.social.9.decision-autopsy",
      "title": "Locate the weak step in a past choice",
      "description": "I can find where a decision process stopped helping and identify a better next attempt.",
      "subject": "sel",
      "gradeBand": "9",
      "frameworkRefs": [],
      "subDomain": "responsible-decision-making",
      "universeRefs": [
        "u.social.aivo.responsible-decision-making.9.decision-autopsy"
      ],
      "prerequisites": [],
      "evidenceStatements": [
        "With a fictional or voluntarily selected decision record, reconstruct the available information and choices, identify a skipped step such as checking consequences, and show how completing that step could improve the process without claiming it guarantees a good outcome."
      ],
      "entryPoint": true
    },
    {
      "id": "aivo.social.9.document-full-decision",
      "title": "Leave a traceable decision record",
      "description": "I can make my reasons for a choice clear enough to revisit later.",
      "subject": "sel",
      "gradeBand": "9",
      "frameworkRefs": [],
      "subDomain": "responsible-decision-making",
      "universeRefs": [
        "u.social.aivo.responsible-decision-making.9.document-full-decision"
      ],
      "prerequisites": [
        "aivo.social.9.values-in-tension",
        "aivo.social.9.decision-autopsy"
      ],
      "evidenceStatements": [
        "For a meaningful learner-selected or simulated decision, record at least two options, the criteria used, the selected option and its reason, and a review date or event; check that the recorded choice actually follows the stated criteria."
      ]
    },
    // Graph-local entry point: Evidence-based informational reading is taught by ccss-ela.8.RI.1 in k12w1-reading-k-8. Applying it to obligations starts locally here; future agreement samples need verified context and do not establish legal enforceability.
    {
      "id": "aivo.social.9.read-before-signing",
      "title": "Check what an agreement asks of me",
      "description": "I can identify what I would be promising before accepting an agreement.",
      "subject": "sel",
      "gradeBand": "9",
      "frameworkRefs": [],
      "subDomain": "responsible-decision-making",
      "universeRefs": [
        "u.social.aivo.responsible-decision-making.9.read-before-signing"
      ],
      "prerequisites": [],
      "evidenceStatements": [
        "Using a supplied plain-language mock club, team, or phone agreement, mark required actions, payments or restrictions, list the commitments in the learner’s own words or AAC, and identify a question to ask before accepting; no real signing is required."
      ],
      "entryPoint": true
    },
    // Graph-local entry point: Emotion/cue recognition and repair foundations are in k12w1-sel-k-8; personal conflict disclosure is optional.
    {
      "id": "aivo.social.9.analyze-own-conflict-role",
      "title": "Notice my contribution to a disagreement",
      "description": "I can separate what I noticed, what I did, and what I overlooked in a disagreement.",
      "subject": "sel",
      "gradeBand": "9",
      "frameworkRefs": [],
      "subDomain": "self-awareness",
      "universeRefs": [
        "u.social.aivo.self-awareness.9.analyze-own-conflict-role"
      ],
      "prerequisites": [],
      "evidenceStatements": [
        "Reconstruct a learner-chosen or role-played conflict with a sequence of events, mark a cue noticed at the time and one recognized later, and connect the learner’s own action to its effect without assigning responsibility for another person’s harmful conduct."
      ],
      "entryPoint": true
    },
    // Graph-local entry point: Evidence-based self-description continues the self-awareness strand of k12w1-sel-k-8; that prerequisite is outside this graph.
    {
      "id": "aivo.social.9.evidence-based-strengths",
      "title": "Connect a strength to something I have done",
      "description": "I can back up a strength I claim with a concrete example from my experience.",
      "subject": "sel",
      "gradeBand": "9",
      "frameworkRefs": [],
      "subDomain": "self-awareness",
      "universeRefs": [
        "u.social.aivo.self-awareness.9.evidence-based-strengths"
      ],
      "prerequisites": [],
      "evidenceStatements": [
        "For a chosen goal-setting conference, prepare three strength statements and link each to a specific action, work product, or feedback example through text, AAC, a visual portfolio, or sign; distinguish an example from an unsupported flattering label."
      ],
      "entryPoint": true
    },
    // Graph-local entry point: Values recognition and perspective taking begin in k12w1-sel-k-8; this is the local entry to competing-value decisions.
    {
      "id": "aivo.social.9.values-in-tension",
      "title": "Choose when commitments compete",
      "description": "I can weigh two things that matter to me when I cannot act on both in the same way.",
      "subject": "sel",
      "gradeBand": "9",
      "frameworkRefs": [],
      "subDomain": "self-awareness",
      "universeRefs": [
        "u.social.aivo.self-awareness.9.values-in-tension"
      ],
      "prerequisites": [],
      "evidenceStatements": [
        "Using a learner-selected or fictional dilemma, identify two valued commitments, connect each to a possible action, and explain which commitment the chosen action prioritizes and what it leaves unresolved through AAC, text, sign, or a decision diagram."
      ],
      "entryPoint": true
    },
    // Graph-local entry point: aivo.sel.8.high-pressure-plan and aivo.sel.8.commitment-audit in k12w1-sel-k-8 supply rehearsal and schedule foundations; supports and recovery needs remain individualized.
    {
      "id": "aivo.social.9.exam-period-plan",
      "title": "Make room for recovery during an exam period",
      "description": "I can organize preparation without crowding out the routines that help me function.",
      "subject": "sel",
      "gradeBand": "9",
      "frameworkRefs": [],
      "subDomain": "self-management",
      "universeRefs": [
        "u.social.aivo.self-management.9.exam-period-plan"
      ],
      "prerequisites": [],
      "evidenceStatements": [
        "Create and trial an exam-period schedule with manageable study periods, sleep, meals, and breaks chosen for the learner’s needs; compare the record with the plan and revise an overloaded part. No work rate, sleep quota, or meal compliance score is imposed."
      ],
      "entryPoint": true
    },
    {
      "id": "aivo.social.9.semester-milestones",
      "title": "Break a semester aim into reviewable steps",
      "description": "I can give a long-term aim smaller checkpoints that show whether my plan is working.",
      "subject": "sel",
      "gradeBand": "9",
      "frameworkRefs": [],
      "subDomain": "self-management",
      "universeRefs": [
        "u.social.aivo.self-management.9.semester-milestones"
      ],
      "prerequisites": [
        "aivo.social.9.evidence-based-strengths",
        "aivo.social.9.document-full-decision"
      ],
      "evidenceStatements": [
        "Choose a semester goal, create monthly milestones that are observable, and schedule two self-review points; use a calendar, visual plan, AAC, or text to explain what evidence would justify adjusting the next step."
      ]
    },
    {
      "id": "aivo.social.9.setback-debrief",
      "title": "Find a useful next action after a setback",
      "description": "I can separate what I could influence from what I could not and choose one workable next step.",
      "subject": "sel",
      "gradeBand": "9",
      "frameworkRefs": [],
      "subDomain": "self-management",
      "universeRefs": [
        "u.social.aivo.self-management.9.setback-debrief"
      ],
      "prerequisites": [
        "aivo.social.9.decision-autopsy"
      ],
      "evidenceStatements": [
        "Prepare an accessible written, visual, or AAC debrief of a learner-selected or fictional setback, distinguish a controllable action from an external factor, and specify one feasible next action linked to that distinction rather than assigning global blame."
      ]
    },
    // Graph-local entry point: Perspective-taking and separating observations from interpretations are in k12w1-sel-k-8.
    {
      "id": "aivo.social.9.behavior-across-settings",
      "title": "Check a behavior’s context before interpreting it",
      "description": "I can consider why the same action may be read differently in different situations.",
      "subject": "sel",
      "gradeBand": "9",
      "frameworkRefs": [],
      "subDomain": "social-awareness",
      "universeRefs": [
        "u.social.aivo.social-awareness.9.behavior-across-settings"
      ],
      "prerequisites": [],
      "evidenceStatements": [
        "Compare a described behavior in two settings with supplied context, offer a plausible interpretation in each, and identify a respectful clarification question rather than assuming intent from eye contact, movement, tone, or cultural background."
      ],
      "entryPoint": true
    },
    // Graph-local entry point: ccss-ela.7.RI.7 in k12w1-reading-k-8 compares representations, and aivo.sel.8.media-mood-tracking in k12w1-sel-k-8 connects media use with a learner’s experience; no actual account access is needed.
    {
      "id": "aivo.social.9.curated-vs-real",
      "title": "Question the picture a social feed presents",
      "description": "I can notice what a polished post leaves out before using it to judge a life.",
      "subject": "sel",
      "gradeBand": "9",
      "frameworkRefs": [],
      "subDomain": "social-awareness",
      "universeRefs": [
        "u.social.aivo.social-awareness.9.curated-vs-real"
      ],
      "prerequisites": [],
      "evidenceStatements": [
        "Compare a fictional curated post with an accompanying fuller account, identify what was selected or omitted, and connect the omission to a possible mistaken comparison or judgment using an annotated image, text, sign, or AAC."
      ],
      "entryPoint": true
    },
    // Graph-local entry point: Listening, perspective checking, and asking consent are earlier relationship skills in k12w1-sel-k-8; no personal disclosure is required.
    {
      "id": "aivo.social.9.respond-to-disclosure",
      "title": "Make room for someone else’s experience",
      "description": "I can check that I have understood someone before deciding how to respond.",
      "subject": "sel",
      "gradeBand": "9",
      "frameworkRefs": [],
      "subDomain": "social-awareness",
      "universeRefs": [
        "u.social.aivo.social-awareness.9.respond-to-disclosure"
      ],
      "prerequisites": [],
      "evidenceStatements": [
        "In a fictional disclosure role-play, reflect the speaker’s main message without adding an interpretation, ask what kind of support they want, and accept a request for listening rather than offering unsolicited solutions; use text, AAC, sign, or speech."
      ],
      "entryPoint": true
    },
    {
      "id": "aivo.social.10.divide-by-styles",
      "title": "Agree on roles that fit a team",
      "description": "I can help a group assign work in ways its members can use and revisit.",
      "subject": "sel",
      "gradeBand": "10",
      "frameworkRefs": [],
      "subDomain": "relationship-skills",
      "universeRefs": [
        "u.social.aivo.relationship-skills.10.divide-by-styles"
      ],
      "prerequisites": [
        "aivo.social.9.prepared-introduction",
        "aivo.social.9.resolve-without-adult"
      ],
      "evidenceStatements": [
        "Given a team task and member-stated preferences, negotiate roles that account for working and communication styles, record each person’s agreement and contribution, and explain one choice without ranking styles as better or worse."
      ]
    },
    {
      "id": "aivo.social.10.plan-safe-step-back",
      "title": "Plan distance with support available",
      "description": "I can prepare a way to leave an unhealthy interaction while keeping help within reach.",
      "subject": "sel",
      "gradeBand": "10",
      "frameworkRefs": [],
      "subDomain": "relationship-skills",
      "universeRefs": [
        "u.social.aivo.relationship-skills.10.plan-safe-step-back"
      ],
      "prerequisites": [
        "aivo.social.9.connect-friend-to-help"
      ],
      "evidenceStatements": [
        "For a fictional relationship scenario, distinguish a manageable disagreement from a safety concern, prepare a boundary message if safe to communicate, select a safer time/channel and trusted support, and state when direct confrontation should be avoided under the supplied safety plan."
      ]
    },
    {
      "id": "aivo.social.10.situation-behavior-impact",
      "title": "Make difficult feedback concrete",
      "description": "I can describe a specific action and its effect without turning it into a judgment about a person.",
      "subject": "sel",
      "gradeBand": "10",
      "frameworkRefs": [],
      "subDomain": "relationship-skills",
      "universeRefs": [
        "u.social.aivo.relationship-skills.10.situation-behavior-impact"
      ],
      "prerequisites": [
        "aivo.social.9.analyze-own-conflict-role",
        "aivo.social.9.respond-to-disclosure"
      ],
      "evidenceStatements": [
        "Compose feedback for a peer or leader that identifies a particular situation, describes observable behavior, and states its effect from the learner’s perspective; check an interpretation with the recipient through a chosen accessible mode."
      ]
    },
    {
      "id": "aivo.social.10.decide-under-uncertainty",
      "title": "Make a choice that can be revisited",
      "description": "I can act on the information I have while being clear about what could change my mind.",
      "subject": "sel",
      "gradeBand": "10",
      "frameworkRefs": [],
      "subDomain": "responsible-decision-making",
      "universeRefs": [
        "u.social.aivo.responsible-decision-making.10.decide-under-uncertainty"
      ],
      "prerequisites": [
        "aivo.social.9.document-full-decision"
      ],
      "evidenceStatements": [
        "For a decision with missing information, record known facts and uncertainties, choose an option with a stated reason, and set a review point tied to new information rather than pretending the uncertainty is resolved."
      ]
    },
    {
      "id": "aivo.social.10.risk-with-data",
      "title": "Compare risk using evidence and stakes",
      "description": "I can consider both how likely an outcome is and how much it would matter.",
      "subject": "sel",
      "gradeBand": "10",
      "frameworkRefs": [],
      "subDomain": "responsible-decision-making",
      "universeRefs": [
        "u.social.aivo.responsible-decision-making.10.risk-with-data"
      ],
      "prerequisites": [
        "aivo.social.9.document-full-decision"
      ],
      "evidenceStatements": [
        "Using a verified, age-appropriate data table for fictional risky choices, compare likelihood and severity, identify the table’s population or uncertainty limits, and formulate a personal or hypothetical decision rule that follows the supplied evidence."
      ]
    },
    {
      "id": "aivo.social.10.two-ethical-lenses",
      "title": "Test a decision from two ethical viewpoints",
      "description": "I can show how different ethical questions can lead to different judgments.",
      "subject": "sel",
      "gradeBand": "10",
      "frameworkRefs": [],
      "subDomain": "responsible-decision-making",
      "universeRefs": [
        "u.social.aivo.responsible-decision-making.10.two-ethical-lenses"
      ],
      "prerequisites": [
        "aivo.social.9.values-in-tension",
        "aivo.social.9.document-full-decision"
      ],
      "evidenceStatements": [
        "Apply two supplied lenses such as fairness and care to the same scenario, connect each judgment to a concrete feature of the case, and explain an agreement or tension without asserting that one formula settles every ethical choice."
      ]
    },
    {
      "id": "aivo.social.10.identity-shapes-reading",
      "title": "Notice the perspective I bring to a text",
      "description": "I can connect an interpretation to an experience or commitment without assuming everyone shares it.",
      "subject": "sel",
      "gradeBand": "10",
      "frameworkRefs": [],
      "subDomain": "self-awareness",
      "universeRefs": [
        "u.social.aivo.self-awareness.10.identity-shapes-reading"
      ],
      "prerequisites": [
        "aivo.social.9.values-in-tension",
        "aivo.social.9.behavior-across-settings"
      ],
      "evidenceStatements": [
        "Using a voluntarily chosen identity aspect or fictional reader profile, compare two interpretations of a supplied text, trace each to a stated experience or value and textual detail, and acknowledge that group membership alone does not determine an interpretation."
      ]
    },
    {
      "id": "aivo.social.10.spot-thinking-traps",
      "title": "Check a thought against what is known",
      "description": "I can recognize when a thought makes a stronger claim than the available evidence supports.",
      "subject": "sel",
      "gradeBand": "10",
      "frameworkRefs": [],
      "subDomain": "self-awareness",
      "universeRefs": [
        "u.social.aivo.self-awareness.10.spot-thinking-traps"
      ],
      "prerequisites": [
        "aivo.social.9.decision-autopsy",
        "aivo.social.9.curated-vs-real"
      ],
      "evidenceStatements": [
        "In a voluntary or fictional thought record, identify one all-or-nothing conclusion, assumed knowledge of another person’s thoughts, or unsupported worst-case prediction, then propose a more evidence-bounded statement without dismissing real danger or hardship."
      ]
    },
    {
      "id": "aivo.social.10.stress-threshold-scale",
      "title": "Choose a signal for seeking support",
      "description": "I can use my own noticing scale to decide when to use a support I have chosen.",
      "subject": "sel",
      "gradeBand": "10",
      "frameworkRefs": [],
      "subDomain": "self-awareness",
      "universeRefs": [
        "u.social.aivo.self-awareness.10.stress-threshold-scale"
      ],
      "prerequisites": [
        "aivo.social.9.setback-debrief"
      ],
      "evidenceStatements": [
        "Design a personal 1–5 stress scale or equivalent accessible labels, trial weekly check-ins, and identify the chosen threshold and support action; use private or simulated records and do not grade a learner’s reported feeling or require symptoms."
      ]
    },
    {
      "id": "aivo.social.10.hardest-class-plan",
      "title": "Use results to adjust persistence",
      "description": "I can change my approach to a difficult course when my effort is not producing useful progress.",
      "subject": "sel",
      "gradeBand": "10",
      "frameworkRefs": [],
      "subDomain": "self-management",
      "universeRefs": [
        "u.social.aivo.self-management.10.hardest-class-plan"
      ],
      "prerequisites": [
        "aivo.social.9.semester-milestones",
        "aivo.social.9.setback-debrief"
      ],
      "evidenceStatements": [
        "Choose a challenging course or simulated learning task, trial a month-long plan with supports and small actions, compare work evidence across check-ins, and revise one strategy or request help based on the results rather than merely increasing workload."
      ]
    },
    {
      "id": "aivo.social.10.self-set-deadlines",
      "title": "Run a project with my own checkpoints",
      "description": "I can keep a longer project moving using reminders and dates that I help choose.",
      "subject": "sel",
      "gradeBand": "10",
      "frameworkRefs": [],
      "subDomain": "self-management",
      "universeRefs": [
        "u.social.aivo.self-management.10.self-set-deadlines"
      ],
      "prerequisites": [
        "aivo.social.9.semester-milestones",
        "aivo.social.9.exam-period-plan"
      ],
      "evidenceStatements": [
        "Plan a multi-week project with feasible interim dates and a clear completion criterion, use a learner-chosen reminder system, and carry the project through that criterion while recording completed or justifiably rescheduled milestones. Daily adult prompts must not supply the plan; accessibility tools, revised dates, and agreed accommodations remain available."
      ]
    },
    {
      "id": "aivo.social.10.swap-coping-habit",
      "title": "Try a more useful response to a difficult moment",
      "description": "I can test a replacement action and check whether it helps with the need behind a habit.",
      "subject": "sel",
      "gradeBand": "10",
      "frameworkRefs": [],
      "subDomain": "self-management",
      "universeRefs": [
        "u.social.aivo.self-management.10.swap-coping-habit"
      ],
      "prerequisites": [
        "aivo.social.10.stress-threshold-scale",
        "aivo.social.9.setback-debrief"
      ],
      "evidenceStatements": [
        "Using a voluntary low-risk habit or fictional case, identify the situation and underlying need, choose an appropriate replacement action, and keep a week of private or simulated trials showing when it helped or needed adjustment; no disclosure of dangerous behavior is required."
      ]
    },
    {
      "id": "aivo.social.10.decode-professional-rules",
      "title": "Make unfamiliar workplace conventions explicit",
      "description": "I can find out what a setting expects instead of having to guess its unwritten rules.",
      "subject": "sel",
      "gradeBand": "10",
      "frameworkRefs": [],
      "subDomain": "social-awareness",
      "universeRefs": [
        "u.social.aivo.social-awareness.10.decode-professional-rules"
      ],
      "prerequisites": [
        "aivo.social.9.behavior-across-settings",
        "aivo.social.9.prepared-introduction"
      ],
      "evidenceStatements": [
        "Given an interview or shift-work scenario and a verified expectations sheet, distinguish a stated requirement from an assumption, prepare clarification questions, and choose an accessible way to meet the legitimate requirement without mandatory eye contact or masking."
      ]
    },
    {
      "id": "aivo.social.10.map-stakeholder-interests",
      "title": "Represent what each party needs",
      "description": "I can separate a group’s stated position from the interest it is trying to protect.",
      "subject": "sel",
      "gradeBand": "10",
      "frameworkRefs": [],
      "subDomain": "social-awareness",
      "universeRefs": [
        "u.social.aivo.social-awareness.10.map-stakeholder-interests"
      ],
      "prerequisites": [
        "aivo.social.9.respond-to-disclosure",
        "aivo.social.9.resolve-without-adult"
      ],
      "evidenceStatements": [
        "Using documented or fictional accounts of a school/community disagreement, map the affected parties, support each stated interest with a source detail, and mark an inferred interest as uncertain until checked."
      ]
    },
    {
      "id": "aivo.social.10.summarize-group-barrier",
      "title": "Describe a barrier with source support",
      "description": "I can explain an obstacle people face without reducing them to that obstacle.",
      "subject": "sel",
      "gradeBand": "10",
      "frameworkRefs": [],
      "subDomain": "social-awareness",
      "universeRefs": [
        "u.social.aivo.social-awareness.10.summarize-group-barrier"
      ],
      "prerequisites": [
        "aivo.social.9.behavior-across-settings",
        "aivo.social.9.curated-vs-real"
      ],
      "evidenceStatements": [
        "From at least two verified sources including a relevant first-person or community perspective where available, prepare a fair account of a group’s barrier, distinguish structural conditions from unsupported generalizations, and identify a limitation in the evidence."
      ]
    },
    {
      "id": "aivo.social.11.lead-delegate-credit",
      "title": "Coordinate a group while recognizing its members",
      "description": "I can help a team make decisions, share responsibility, and keep contributions visible.",
      "subject": "sel",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "relationship-skills",
      "universeRefs": [
        "u.social.aivo.relationship-skills.11.lead-delegate-credit"
      ],
      "prerequisites": [
        "aivo.social.10.divide-by-styles",
        "aivo.social.10.situation-behavior-impact"
      ],
      "evidenceStatements": [
        "Lead a bounded group project with agreed delegated tasks and concise accessible check-ins, record decisions and follow-up actions, and credit each member’s actual contribution in the final account without imposing speech speed or a single participation style."
      ]
    },
    {
      "id": "aivo.social.11.maintain-through-transition",
      "title": "Plan contact through a change",
      "description": "I can keep chosen relationships possible as schedules and locations change.",
      "subject": "sel",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "relationship-skills",
      "universeRefs": [
        "u.social.aivo.relationship-skills.11.maintain-through-transition"
      ],
      "prerequisites": [
        "aivo.social.9.prepared-introduction",
        "aivo.social.10.divide-by-styles"
      ],
      "evidenceStatements": [
        "For a real or simulated move or graduation, create a mutually acceptable contact plan with chosen people, accessible channels, realistic frequency and boundaries, and a fallback when contact is missed; continued contact is not presumed to be owed."
      ]
    },
    {
      "id": "aivo.social.11.repair-after-error",
      "title": "Make a repair visible over time",
      "description": "I can acknowledge my part in a mistake and follow through on an agreed repair.",
      "subject": "sel",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "relationship-skills",
      "universeRefs": [
        "u.social.aivo.relationship-skills.11.repair-after-error"
      ],
      "prerequisites": [
        "aivo.social.10.situation-behavior-impact",
        "aivo.social.9.setback-debrief"
      ],
      "evidenceStatements": [
        "In a voluntary or role-played working-relationship error, acknowledge the specific action and effect, agree on a proportionate repair where the other person consents, carry out that action or enact it in the role-play, and record a later follow-up. Respect a refusal of contact or reconciliation and identify a responsible next step that does not override that refusal."
      ]
    },
    {
      "id": "aivo.social.11.plan-disclosure-choice",
      "title": "Keep a disclosure decision under my control",
      "description": "I can weigh whether sharing a support need would help in a particular setting.",
      "subject": "sel",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "responsible-decision-making",
      "universeRefs": [
        "u.social.aivo.responsible-decision-making.11.plan-disclosure-choice"
      ],
      "prerequisites": [
        "aivo.social.11.write-accommodation-needs",
        "aivo.social.10.decide-under-uncertainty"
      ],
      "evidenceStatements": [
        "Using a learner-chosen or fictional application/work scenario, compare the benefits, risks and unanswered questions of disclosing a support need, select whether and when to disclose, and draft only the chosen detail level with an identified trusted adviser."
      ]
    },
    {
      "id": "aivo.social.11.post-secondary-matrix",
      "title": "Make a pathway comparison transparent",
      "description": "I can show how cost, fit, and reliable information affect my choice of a next step.",
      "subject": "sel",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "responsible-decision-making",
      "universeRefs": [
        "u.social.aivo.responsible-decision-making.11.post-secondary-matrix"
      ],
      "prerequisites": [
        "aivo.social.11.interests-to-pathways",
        "aivo.social.10.decide-under-uncertainty"
      ],
      "evidenceStatements": [
        "Build a comparison matrix for at least three supplied post-secondary options using verified costs, fit criteria and evidence, distinguish known amounts from estimates, and explain how a changed priority could change the ranking without treating the score as a guarantee."
      ]
    },
    {
      "id": "aivo.social.11.trace-stakeholder-effects",
      "title": "Follow the effects of a community choice",
      "description": "I can recommend an option while showing who may benefit, bear costs, or need further consultation.",
      "subject": "sel",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "responsible-decision-making",
      "universeRefs": [
        "u.social.aivo.responsible-decision-making.11.trace-stakeholder-effects"
      ],
      "prerequisites": [
        "aivo.social.10.map-stakeholder-interests",
        "aivo.social.10.two-ethical-lenses"
      ],
      "evidenceStatements": [
        "For a documented or fictional community decision, trace a likely direct and indirect effect on each relevant stakeholder group using supplied evidence, identify uncertainty, and recommend a path with a reasoned response to one tradeoff."
      ]
    },
    {
      "id": "aivo.social.11.interests-to-pathways",
      "title": "Compare pathways with a grounded self-profile",
      "description": "I can use evidence about my interests and strengths to narrow my next-step options.",
      "subject": "sel",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "self-awareness",
      "universeRefs": [
        "u.social.aivo.self-awareness.11.interests-to-pathways"
      ],
      "prerequisites": [
        "aivo.social.9.evidence-based-strengths",
        "aivo.social.10.decide-under-uncertainty"
      ],
      "evidenceStatements": [
        "Compare an interest/strength profile with reliable descriptions of three post-secondary pathways, identify a supporting fit and a question for each, and shortlist two with reasons; no interest inventory is treated as a fixed limit on capability."
      ]
    },
    {
      "id": "aivo.social.11.review-mood-data",
      "title": "Look for a useful pattern in check-in records",
      "description": "I can use my own records to choose a small routine change and see whether it helps.",
      "subject": "sel",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "self-awareness",
      "universeRefs": [
        "u.social.aivo.self-awareness.11.review-mood-data"
      ],
      "prerequisites": [
        "aivo.social.10.stress-threshold-scale",
        "aivo.social.10.swap-coping-habit"
      ],
      "evidenceStatements": [
        "Review a month of voluntary private or fictional mood/stress records, identify a repeated association without claiming causation, and trial a feasible routine adjustment in the chosen setting or a fictional-case simulation; use a later check-in to judge whether to retain or revise the adjustment."
      ]
    },
    {
      "id": "aivo.social.11.write-accommodation-needs",
      "title": "Describe conditions that support my work",
      "description": "I can make my access needs clear and find the appropriate place to ask about support.",
      "subject": "sel",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "self-awareness",
      "universeRefs": [
        "u.social.aivo.self-awareness.11.write-accommodation-needs"
      ],
      "prerequisites": [
        "aivo.social.9.evidence-based-strengths",
        "aivo.social.10.decode-professional-rules"
      ],
      "evidenceStatements": [
        "Prepare a learner-controlled statement of helpful conditions and accommodations with examples of the barriers they address, then use verified college/workplace contact information to identify the appropriate request channel; disclose only information the learner chooses."
      ]
    },
    {
      "id": "aivo.social.11.balance-weekly-schedule",
      "title": "Build a week that has room to recover",
      "description": "I can reconcile my commitments with the time and support I need between them.",
      "subject": "sel",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "self-management",
      "universeRefs": [
        "u.social.aivo.self-management.11.balance-weekly-schedule"
      ],
      "prerequisites": [
        "aivo.social.9.exam-period-plan",
        "aivo.social.10.self-set-deadlines"
      ],
      "evidenceStatements": [
        "Construct and trial a weekly schedule that includes school, work or equivalent commitments, activities, transitions and recovery time; identify a clash from the record and adjust a commitment or request support rather than erasing recovery."
      ]
    },
    {
      "id": "aivo.social.11.pre-performance-routine",
      "title": "Prepare a usable routine before an important event",
      "description": "I can arrange practical supports before a demanding event so I am better prepared to participate.",
      "subject": "sel",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "self-management",
      "universeRefs": [
        "u.social.aivo.self-management.11.pre-performance-routine"
      ],
      "prerequisites": [
        "aivo.social.11.balance-weekly-schedule",
        "aivo.social.10.stress-threshold-scale"
      ],
      "evidenceStatements": [
        "For a test or interview simulation, create and trial a routine covering sleep preparation, food access, arrival logistics and a chosen settling strategy; check what was useful and revise one step without requiring a particular body state or score improvement."
      ]
    },
    {
      "id": "aivo.social.11.renegotiate-before-crunch",
      "title": "Ask for a workable change early",
      "description": "I can raise a workload problem with a concrete alternative while there is still time to plan.",
      "subject": "sel",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "self-management",
      "universeRefs": [
        "u.social.aivo.self-management.11.renegotiate-before-crunch"
      ],
      "prerequisites": [
        "aivo.social.11.balance-weekly-schedule",
        "aivo.social.10.situation-behavior-impact"
      ],
      "evidenceStatements": [
        "Given an upcoming workload conflict, compose an accessible request to a teacher or employer that states the constraint, proposes a realistic change to date or load, and invites a response; distinguish a proposal from an already granted agreement."
      ]
    },
    {
      "id": "aivo.social.11.balanced-issue-brief",
      "title": "Present competing arguments fairly",
      "description": "I can give a reader a strong account of more than one view before explaining my judgment.",
      "subject": "sel",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "social-awareness",
      "universeRefs": [
        "u.social.aivo.social-awareness.11.balanced-issue-brief"
      ],
      "prerequisites": [
        "aivo.social.10.map-stakeholder-interests",
        "aivo.social.10.summarize-group-barrier"
      ],
      "evidenceStatements": [
        "Using verified accounts of a contested issue, prepare a brief that states each relevant perspective in terms its proponents could recognize, supports the accounts with source details, distinguishes evidence quality, and avoids treating unsupported claims as equally established."
      ]
    },
    {
      "id": "aivo.social.11.even-out-airtime",
      "title": "Make participation routes more equitable",
      "description": "I can notice whose contributions are missing and propose a better way for the group to hear them.",
      "subject": "sel",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "social-awareness",
      "universeRefs": [
        "u.social.aivo.social-awareness.11.even-out-airtime"
      ],
      "prerequisites": [
        "aivo.social.10.divide-by-styles",
        "aivo.social.10.map-stakeholder-interests"
      ],
      "evidenceStatements": [
        "With consent or a supplied anonymized group record, compare contribution opportunities across speech, writing, sign and AAC, identify a participation barrier, and propose a structure such as advance prompts or turn options that does not require equal speech time or forced participation."
      ]
    },
    {
      "id": "aivo.social.11.recognize-peer-distress",
      "title": "Respond to a concerning change without diagnosing",
      "description": "I can notice when a peer may need support and use an appropriate referral route.",
      "subject": "sel",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "social-awareness",
      "universeRefs": [
        "u.social.aivo.social-awareness.11.recognize-peer-distress"
      ],
      "prerequisites": [
        "aivo.social.9.connect-friend-to-help",
        "aivo.social.9.respond-to-disclosure"
      ],
      "evidenceStatements": [
        "Given a fictional change in a peer’s behavior and a verified support protocol, distinguish observation from diagnosis, choose a respectful check-in or trusted-adult referral, and identify the protocol’s urgent-help route when immediate danger is explicitly present."
      ]
    },
    {
      "id": "aivo.social.12.map-support-network",
      "title": "Make a support map usable",
      "description": "I can turn a list of possible supports into contacts I know how to reach.",
      "subject": "sel",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "relationship-skills",
      "universeRefs": [
        "u.social.aivo.relationship-skills.12.map-support-network"
      ],
      "prerequisites": [
        "aivo.social.11.maintain-through-transition",
        "aivo.social.12.post-grad-checkin"
      ],
      "evidenceStatements": [
        "Create a post-graduation map of chosen people, services and communities with verified contact routes, then complete two consented contacts or accessible role-played contacts with designated partners; record the next step learned from each without storing private message content."
      ]
    },
    {
      "id": "aivo.social.12.mentor-younger-student",
      "title": "Guide a learner through a bounded mentoring cycle",
      "description": "I can support another learner’s goals while keeping the limits of my role clear.",
      "subject": "sel",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "relationship-skills",
      "universeRefs": [
        "u.social.aivo.relationship-skills.12.mentor-younger-student"
      ],
      "prerequisites": [
        "aivo.social.11.lead-delegate-credit",
        "aivo.social.9.connect-friend-to-help"
      ],
      "evidenceStatements": [
        "Within an approved supervised mentoring activity or multi-session simulation, agree on achievable goals with a younger learner, prepare and facilitate accessible activities across the sessions, record progress and questions, and make a final handoff to the named responsible adult or program contact."
      ]
    },
    {
      "id": "aivo.social.12.negotiate-real-agreement",
      "title": "Reach terms that each person can accept",
      "description": "I can work toward an agreement that makes each party’s commitments clear.",
      "subject": "sel",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "relationship-skills",
      "universeRefs": [
        "u.social.aivo.relationship-skills.12.negotiate-real-agreement"
      ],
      "prerequisites": [
        "aivo.social.9.resolve-without-adult",
        "aivo.social.11.renegotiate-before-crunch"
      ],
      "evidenceStatements": [
        "In a consented low-stakes schedule or project negotiation, or an equivalent live role-play, identify each party’s interests, exchange options, and record mutually accepted terms and a review process; recognize that pausing or declining is appropriate when no fair agreement is possible."
      ]
    },
    {
      "id": "aivo.social.12.defend-transition-decision",
      "title": "Explain a transition choice and its fallback",
      "description": "I can show why I chose a next step and how I would respond if it becomes unavailable.",
      "subject": "sel",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "responsible-decision-making",
      "universeRefs": [
        "u.social.aivo.responsible-decision-making.12.defend-transition-decision"
      ],
      "prerequisites": [
        "aivo.social.11.post-secondary-matrix",
        "aivo.social.10.decide-under-uncertainty"
      ],
      "evidenceStatements": [
        "For a learner-selected or simulated transition, produce an accessible written decision account with supporting evidence, the strongest rejected option and its tradeoff, and a feasible backup plan tied to a specific trigger for reconsideration."
      ]
    },
    {
      "id": "aivo.social.12.evaluate-contract-offer",
      "title": "Identify questions before accepting an offer",
      "description": "I can inspect an offer for commitments, unclear terms, and reasons to seek advice.",
      "subject": "sel",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "responsible-decision-making",
      "universeRefs": [
        "u.social.aivo.responsible-decision-making.12.evaluate-contract-offer"
      ],
      "prerequisites": [
        "aivo.social.9.read-before-signing",
        "aivo.social.10.risk-with-data"
      ],
      "evidenceStatements": [
        "Using a verified teaching example of a lease, contract, or job offer, locate duties, costs, duration and exit terms, flag an unclear or concerning clause, and identify an appropriate qualified adviser before signing; distinguish a question from a legal conclusion."
      ]
    },
    {
      "id": "aivo.social.12.personal-decision-rules",
      "title": "Make personal boundaries actionable",
      "description": "I can turn important values into decision rules that I can apply and review.",
      "subject": "sel",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "responsible-decision-making",
      "universeRefs": [
        "u.social.aivo.responsible-decision-making.12.personal-decision-rules"
      ],
      "prerequisites": [
        "aivo.social.9.values-in-tension",
        "aivo.social.10.two-ethical-lenses"
      ],
      "evidenceStatements": [
        "Formulate three learner-chosen decision boundaries, connect each to a value and a concrete example, and test each against a contrasting case to clarify its meaning; allow private or fictional examples and reasoned revision of a rule."
      ]
    },
    {
      "id": "aivo.social.12.assess-own-growth",
      "title": "Use earlier work to recognize development",
      "description": "I can support a claim about my growth with examples from different points in time.",
      "subject": "sel",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "self-awareness",
      "universeRefs": [
        "u.social.aivo.self-awareness.12.assess-own-growth"
      ],
      "prerequisites": [
        "aivo.social.9.evidence-based-strengths"
      ],
      "evidenceStatements": [
        "Compare saved or reconstructed grade-9 and later work chosen by the learner, identify two specific skills that changed, and substantiate each with observable differences while acknowledging available supports and uneven progress."
      ]
    },
    {
      "id": "aivo.social.12.post-grad-checkin",
      "title": "Carry a support check-in into a new setting",
      "description": "I can plan how I will notice a need and reconnect with help after graduation.",
      "subject": "sel",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "self-awareness",
      "universeRefs": [
        "u.social.aivo.self-awareness.12.post-grad-checkin"
      ],
      "prerequisites": [
        "aivo.social.11.write-accommodation-needs",
        "aivo.social.11.review-mood-data"
      ],
      "evidenceStatements": [
        "Design a learner-owned post-graduation check-in with chosen signals, frequency, a trusted contact or service and a fallback; rehearse using the plan with a fictional situation while keeping private details outside the assessment record."
      ]
    },
    {
      "id": "aivo.social.12.present-self-profile",
      "title": "Bring a useful self-profile to a transition conversation",
      "description": "I can communicate the strengths, commitments, and supports I want others to understand.",
      "subject": "sel",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "self-awareness",
      "universeRefs": [
        "u.social.aivo.self-awareness.12.present-self-profile"
      ],
      "prerequisites": [
        "aivo.social.11.write-accommodation-needs",
        "aivo.social.11.interests-to-pathways"
      ],
      "evidenceStatements": [
        "Prepare and present a transition profile through AAC, text, sign, visuals, or speech, connect a strength and value to concrete evidence, describe chosen support needs, and respond to a relevant follow-up question without compulsory personal disclosure or eye contact."
      ]
    },
    {
      "id": "aivo.social.12.portable-regulation-plan",
      "title": "Take a support plan into new surroundings",
      "description": "I can keep a practical guide to what helps me and decide what parts to share.",
      "subject": "sel",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "self-management",
      "universeRefs": [
        "u.social.aivo.self-management.12.portable-regulation-plan"
      ],
      "prerequisites": [
        "aivo.social.10.stress-threshold-scale",
        "aivo.social.11.pre-performance-routine",
        "aivo.social.11.plan-disclosure-choice"
      ],
      "evidenceStatements": [
        "Prepare a compact plan with learner-recognized early signals, strategies supported by the learner’s own experience, access supports and chosen disclosure levels; test it against a fictional new-setting scenario and revise a step that cannot be used there."
      ]
    },
    {
      "id": "aivo.social.12.post-grad-system",
      "title": "Build a management system with fallbacks",
      "description": "I can combine reminders and routines into a system I can still use when one part fails.",
      "subject": "sel",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "self-management",
      "universeRefs": [
        "u.social.aivo.self-management.12.post-grad-system"
      ],
      "prerequisites": [
        "aivo.social.10.self-set-deadlines",
        "aivo.social.11.balance-weekly-schedule"
      ],
      "evidenceStatements": [
        "Assemble a calendar, reminder method, recurring routine and backup for a realistic post-graduation week, run a missed-reminder or changed-schedule simulation, and show how the fallback restores the next action without relying on daily adult prompting."
      ]
    },
    {
      "id": "aivo.social.12.semester-long-goal",
      "title": "Sustain a chosen goal through changing conditions",
      "description": "I can keep evidence of progress and adjust a long-term plan without losing sight of my purpose.",
      "subject": "sel",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "self-management",
      "universeRefs": [
        "u.social.aivo.self-management.12.semester-long-goal"
      ],
      "prerequisites": [
        "aivo.social.10.hardest-class-plan",
        "aivo.social.10.self-set-deadlines"
      ],
      "evidenceStatements": [
        "For a self-selected semester goal, retain periodic evidence of actions and outcomes, document at least one justified adjustment, and evaluate progress against the original purpose; interrupted progress can be analyzed honestly and is not recast as failure of character."
      ]
    },
    {
      "id": "aivo.social.12.assess-community-need",
      "title": "Propose a response grounded in what people report",
      "description": "I can use local evidence to suggest a response that fits an identified need.",
      "subject": "sel",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "social-awareness",
      "universeRefs": [
        "u.social.aivo.social-awareness.12.assess-community-need"
      ],
      "prerequisites": [
        "aivo.social.10.summarize-group-barrier",
        "aivo.social.11.trace-stakeholder-effects"
      ],
      "evidenceStatements": [
        "Using consented interviews, accessible observation, or supplied records of community interviews and observations, identify a need, distinguish evidence from assumption, and propose a proportionate response with a way to check its fit with affected people."
      ]
    },
    {
      "id": "aivo.social.12.negotiate-with-restating",
      "title": "Check the other side’s meaning before bargaining",
      "description": "I can make sure I understand another position before asking for a change.",
      "subject": "sel",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "social-awareness",
      "universeRefs": [
        "u.social.aivo.social-awareness.12.negotiate-with-restating"
      ],
      "prerequisites": [
        "aivo.social.10.map-stakeholder-interests",
        "aivo.social.12.negotiate-real-agreement"
      ],
      "evidenceStatements": [
        "In a workplace or civic role-play, restate the other party’s position through the learner’s chosen mode, invite correction until the party confirms it is recognizable, then propose an option that addresses both parties’ interests without implying agreement with every claim."
      ]
    },
    {
      "id": "aivo.social.12.plan-culture-learning",
      "title": "Learn a new setting through observation and questions",
      "description": "I can make a plan for discovering how a new workplace operates.",
      "subject": "sel",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "social-awareness",
      "universeRefs": [
        "u.social.aivo.social-awareness.12.plan-culture-learning"
      ],
      "prerequisites": [
        "aivo.social.10.decode-professional-rules",
        "aivo.social.11.balanced-issue-brief"
      ],
      "evidenceStatements": [
        "Create an entry plan naming appropriate roles to observe, specific questions to ask, accessible channels and suitable check-in moments; distinguish optional social customs from verified job requirements and include a way to clarify conflicting messages."
      ]
    },
  ],
};
