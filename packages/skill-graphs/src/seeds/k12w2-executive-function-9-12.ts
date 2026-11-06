import type { SkillGraph } from "../types.js";

/**
 * DRAFT. Provenance: ai_drafted. Reviewer: null.
 * Aivo-native scope: frameworkRefs are intentionally empty.
 * Timing is used for planning and learner-controlled cues, never speed or
 * endurance scoring. Required access/communication supports are retained.
 * Regulation targets concern useful decisions, not stillness, eye contact,
 * emotional conformity, obedience, or withholding essential needs.
 * Responses may use pointing, objects, sign, AAC, text or speech.
 */
export const k12w2ExecutiveFunction9To12: SkillGraph = {
  id: "k12w2-executive-function-9-12",
  title: "Executive function: K12-2 Wave 2, grades 9-12",
  version: "0.1.0",
  status: "draft",
  source: "K12-2 Wave 2 — authored against data/k12-universe/executive-function.json; ai_drafted, reviewer null",
  framework: "CEC-LS",
  subject: "executive_function",
  gradeBand: "9",
  skills: [
    // Graph-local entry point: aivo.executive-function.5.restate-other-view and aivo.executive-function.7.weigh-two-ideas are in the separate K–8 expansion.
    {
      "id": "aivo.executive-function.9.argue-other-side",
      "title": "Represent a strong competing case",
      "description": "I can make a credible case for a position different from my own.",
      "subject": "executive_function",
      "gradeBand": "9",
      "frameworkRefs": [],
      "subDomain": "flexible-thinking",
      "universeRefs": [
        "u.executive-function.aivo.flexible-thinking.9.argue-other-side"
      ],
      "prerequisites": [],
      "evidenceStatements": [
        "Using a supplied issue packet, present the opposing position’s strongest supported reasons through text, sign, AAC or speech, then check the account against its sources; no two-minute performance limit is used."
      ],
      "entryPoint": true
    },
    {
      "id": "aivo.executive-function.9.drop-familiar-strategy",
      "title": "Retire a strategy that is not helping",
      "description": "I can let evidence about my learning outweigh the comfort of a familiar routine.",
      "subject": "executive_function",
      "gradeBand": "9",
      "frameworkRefs": [],
      "subDomain": "flexible-thinking",
      "universeRefs": [
        "u.executive-function.aivo.flexible-thinking.9.drop-familiar-strategy"
      ],
      "prerequisites": [
        "aivo.executive-function.9.classify-error-types",
        "aivo.executive-function.9.name-the-strategy-used"
      ],
      "evidenceStatements": [
        "Compare a familiar study method’s results with its intended purpose, identify a mismatch using actual or fictional work evidence, choose a justified replacement, and test it on a new practice task while recording what the result does and does not show."
      ]
    },
    // Graph-local entry point: digital filing and project-version foundations are in aivo.executive-function.6.digital-class-folders and aivo.executive-function.8.organize-project-materials.
    {
      "id": "aivo.executive-function.9.organize-shared-work",
      "title": "Make shared work traceable",
      "description": "I can help a group identify the current version and recover earlier work when needed.",
      "subject": "executive_function",
      "gradeBand": "9",
      "frameworkRefs": [],
      "subDomain": "organization",
      "universeRefs": [
        "u.executive-function.aivo.organization.9.organize-shared-work"
      ],
      "prerequisites": [],
      "evidenceStatements": [
        "Set up a shared practice folder with a naming/version convention, store several contributions, identify the agreed current draft and retrieve a prior version without losing attribution or overwriting another person’s work."
      ],
      "entryPoint": true
    },
    // Graph-local entry point: aivo.executive-function.6.own-multiclass-system and aivo.executive-function.7.fix-the-broken-system live in the K–8 expansion.
    {
      "id": "aivo.executive-function.9.port-to-new-term",
      "title": "Carry useful organization into a changed term",
      "description": "I can rebuild my working system around the demands of a new schedule.",
      "subject": "executive_function",
      "gradeBand": "9",
      "frameworkRefs": [],
      "subDomain": "organization",
      "universeRefs": [
        "u.executive-function.aivo.organization.9.port-to-new-term"
      ],
      "prerequisites": [],
      "evidenceStatements": [
        "At a simulated term change, inspect the new courses and routines, reuse effective parts of a prior system, add places for new obligations and trial the result during an agreed setup period; a first-week deadline is not a speed score."
      ],
      "entryPoint": true
    },
    {
      "id": "aivo.executive-function.9.month-calendar-plan",
      "title": "Fit a multi-week assignment among real commitments",
      "description": "I can lay out a longer project so its work periods respect the calendar I actually have.",
      "subject": "executive_function",
      "gradeBand": "9",
      "frameworkRefs": [],
      "subDomain": "planning",
      "universeRefs": [
        "u.executive-function.aivo.planning.9.month-calendar-plan"
      ],
      "prerequisites": [
        "aivo.executive-function.9.set-up-planning-tool"
      ],
      "evidenceStatements": [
        "Place a multi-week project’s actions and milestones on a monthly calendar with fixed commitments, travel and recovery, identify a conflict and resolve it through rescheduling, support or agreed scope adjustment."
      ]
    },
    // Graph-local entry point: aivo.executive-function.8.build-capture-system and aivo.executive-function.8.draft-own-plan provide earlier foundations in the other graph.
    {
      "id": "aivo.executive-function.9.set-up-planning-tool",
      "title": "Configure a planning tool for actual course work",
      "description": "I can make a planner useful for the kinds of tasks and reminders my course requires.",
      "subject": "executive_function",
      "gradeBand": "9",
      "frameworkRefs": [],
      "subDomain": "planning",
      "universeRefs": [
        "u.executive-function.aivo.planning.9.set-up-planning-tool"
      ],
      "prerequisites": [],
      "evidenceStatements": [
        "Compare accessible paper/digital tool features with one course’s supplied workload, choose a fitting option, enter recurring and one-off obligations and demonstrate how a new assignment will be captured and reviewed."
      ],
      "entryPoint": true
    },
    // Graph-local entry point: aivo.executive-function.5.check-own-patterns and aivo.executive-function.8.self-assess-with-evidence are outside the HS graph.
    {
      "id": "aivo.executive-function.9.classify-error-types",
      "title": "Use error categories to choose a targeted change",
      "description": "I can distinguish recurring kinds of mistakes so my next practice addresses a real need.",
      "subject": "executive_function",
      "gradeBand": "9",
      "frameworkRefs": [],
      "subDomain": "self-monitoring",
      "universeRefs": [
        "u.executive-function.aivo.self-monitoring.9.classify-error-types"
      ],
      "prerequisites": [],
      "evidenceStatements": [
        "Sort returned-work errors or a fictional set into meaningful types, cite an example for each category, and choose one specific correction strategy tied to a recurring type without equating errors with low ability."
      ],
      "entryPoint": true
    },
    {
      "id": "aivo.executive-function.9.midpoint-progress-check",
      "title": "Reassess the plan halfway through",
      "description": "I can decide whether the remaining work still fits the plan I started with.",
      "subject": "executive_function",
      "gradeBand": "9",
      "frameworkRefs": [],
      "subDomain": "self-monitoring",
      "universeRefs": [
        "u.executive-function.aivo.self-monitoring.9.midpoint-progress-check"
      ],
      "prerequisites": [
        "aivo.executive-function.9.month-calendar-plan"
      ],
      "evidenceStatements": [
        "At a project midpoint, compare completed outputs with milestones and remaining resources, identify a gap and make a documented adjustment to scope, support or schedule rather than concealing unfinished work."
      ]
    },
    {
      "id": "aivo.executive-function.9.match-strategy-to-task",
      "title": "Choose a starting method for the job",
      "description": "I can match my way of beginning to what a task actually asks me to do.",
      "subject": "executive_function",
      "gradeBand": "9",
      "frameworkRefs": [],
      "subDomain": "task-initiation",
      "universeRefs": [
        "u.executive-function.aivo.task-initiation.9.match-strategy-to-task"
      ],
      "prerequisites": [
        "aivo.executive-function.9.set-up-planning-tool"
      ],
      "evidenceStatements": [
        "For a draft, investigation and routine practice task, select different appropriate entry strategies such as a rough idea, safety/materials checklist or worked example, and justify each by the task’s demands; work intervals remain untimed or learner-controlled."
      ]
    },
    {
      "id": "aivo.executive-function.9.self-started-study",
      "title": "Use a weekly plan to initiate study",
      "description": "I can let my own schedule and reminders bring planned study into action.",
      "subject": "executive_function",
      "gradeBand": "9",
      "frameworkRefs": [],
      "subDomain": "task-initiation",
      "universeRefs": [
        "u.executive-function.aivo.task-initiation.9.self-started-study"
      ],
      "prerequisites": [
        "aivo.executive-function.9.set-up-planning-tool",
        "aivo.executive-function.9.match-strategy-to-task"
      ],
      "evidenceStatements": [
        "Trial scheduled study sessions across several weeks using learner-controlled reminders, record starts and justified adjustments, and identify what enabled initiation without another person supplying each start; accommodations remain available."
      ]
    },
    // Graph-local entry point: aivo.executive-function.8.build-weekly-schedule and aivo.executive-function.8.best-work-conditions are K–8 foundations outside this graph.
    {
      "id": "aivo.executive-function.9.audit-a-real-week",
      "title": "Compare recorded time with priorities",
      "description": "I can examine where my week went before deciding what to change.",
      "subject": "executive_function",
      "gradeBand": "9",
      "frameworkRefs": [],
      "subDomain": "time-awareness",
      "universeRefs": [
        "u.executive-function.aivo.time-awareness.9.audit-a-real-week"
      ],
      "prerequisites": [],
      "evidenceStatements": [
        "Use a voluntary private record of one real week to group observed time use, compare it with stated priorities and propose a feasible change while preserving necessary rest and access supports; a fictional week permits practice with the method and is explicitly reported as rehearsal rather than a personal time audit."
      ],
      "entryPoint": true
    },
    {
      "id": "aivo.executive-function.9.sequence-week-deadlines",
      "title": "Coordinate tasks due in the same week",
      "description": "I can choose an order of work that respects several due dates and real capacity.",
      "subject": "executive_function",
      "gradeBand": "9",
      "frameworkRefs": [],
      "subDomain": "time-awareness",
      "universeRefs": [
        "u.executive-function.aivo.time-awareness.9.sequence-week-deadlines"
      ],
      "prerequisites": [
        "aivo.executive-function.9.month-calendar-plan",
        "aivo.executive-function.9.audit-a-real-week"
      ],
      "evidenceStatements": [
        "Use a day-by-day plan to carry out several assignments during the same week, account for dependencies, observed durations and supports, and record completion against agreed commitments; renegotiate an infeasible load and distinguish met, revised and unfinished commitments without a speed score. A compressed case rehearses planning but does not prove a week of follow-through."
      ]
    },
    // Graph-local entry point: note capture and chunking are taught in aivo.executive-function.4.note-spoken-steps and aivo.executive-function.6.chunk-the-directions.
    {
      "id": "aivo.executive-function.9.layered-lecture-notes",
      "title": "Separate a lesson’s structure from its details",
      "description": "I can organize incoming information so the main ideas stay visible.",
      "subject": "executive_function",
      "gradeBand": "9",
      "frameworkRefs": [],
      "subDomain": "working-memory",
      "universeRefs": [
        "u.executive-function.aivo.working-memory.9.layered-lecture-notes"
      ],
      "prerequisites": [],
      "evidenceStatements": [
        "During an accessible mini-lecture or equivalent text/sign presentation, produce notes with a clear main-idea/detail hierarchy, check a detail’s placement and repair an omission; pausing, replay, captions and AAC remain permitted."
      ],
      "entryPoint": true
    },
    // Graph-local entry point: memory/recording decisions are in aivo.executive-function.6.offload-or-hold and aivo.executive-function.8.build-capture-system.
    {
      "id": "aivo.executive-function.9.name-the-strategy-used",
      "title": "Make a memory strategy deliberate",
      "description": "I can choose a way to retain course material and recognize how I used it.",
      "subject": "executive_function",
      "gradeBand": "9",
      "frameworkRefs": [],
      "subDomain": "working-memory",
      "universeRefs": [
        "u.executive-function.aivo.working-memory.9.name-the-strategy-used"
      ],
      "prerequisites": [],
      "evidenceStatements": [
        "Apply chunking, a meaningful mnemonic or spaced review to a supplied content set, identify the chosen strategy and demonstrate retrieval after a planned interval before checking the source; use untimed accessible responses."
      ],
      "entryPoint": true
    },
    {
      "id": "aivo.executive-function.10.add-middle-options",
      "title": "Expand an either-or choice",
      "description": "I can find workable possibilities between two extremes when the situation allows them.",
      "subject": "executive_function",
      "gradeBand": "10",
      "frameworkRefs": [],
      "subDomain": "flexible-thinking",
      "universeRefs": [
        "u.executive-function.aivo.flexible-thinking.10.add-middle-options"
      ],
      "prerequisites": [
        "aivo.executive-function.9.argue-other-side"
      ],
      "evidenceStatements": [
        "Inspect a fictional or voluntarily chosen either-or decision, generate at least two genuinely distinct intermediate options, and test each against the stated constraints without assuming every ethical boundary needs compromise."
      ]
    },
    {
      "id": "aivo.executive-function.10.replan-on-constraint",
      "title": "Keep the goal while changing the route",
      "description": "I can rebuild the affected part of a project when a requirement or resource changes.",
      "subject": "executive_function",
      "gradeBand": "10",
      "frameworkRefs": [],
      "subDomain": "flexible-thinking",
      "universeRefs": [
        "u.executive-function.aivo.flexible-thinking.10.replan-on-constraint"
      ],
      "prerequisites": [
        "aivo.executive-function.9.midpoint-progress-check",
        "aivo.executive-function.9.drop-familiar-strategy"
      ],
      "evidenceStatements": [
        "Given a lost source or changed requirement, identify which steps are affected, revise the plan while retaining the agreed goal, and explain a new tradeoff; planning quality, not rapid replanning, is assessed."
      ]
    },
    {
      "id": "aivo.executive-function.10.exam-ready-materials",
      "title": "Keep study resources ready for retrieval",
      "description": "I can arrange my course records so preparation can begin with the material I need.",
      "subject": "executive_function",
      "gradeBand": "10",
      "frameworkRefs": [],
      "subDomain": "organization",
      "universeRefs": [
        "u.executive-function.aivo.organization.10.exam-ready-materials"
      ],
      "prerequisites": [
        "aivo.executive-function.9.port-to-new-term",
        "aivo.executive-function.9.layered-lecture-notes"
      ],
      "evidenceStatements": [
        "Maintain dated notes and correctly filed handouts for a mock course, retrieve materials for two study questions, and repair an unclear label or missing connection that would obstruct preparation."
      ]
    },
    {
      "id": "aivo.executive-function.10.streamline-the-system",
      "title": "Simplify a system that is too hard to maintain",
      "description": "I can keep the parts of an organizing routine that do useful work and revise the rest.",
      "subject": "executive_function",
      "gradeBand": "10",
      "frameworkRefs": [],
      "subDomain": "organization",
      "universeRefs": [
        "u.executive-function.aivo.organization.10.streamline-the-system"
      ],
      "prerequisites": [
        "aivo.executive-function.9.port-to-new-term",
        "aivo.executive-function.9.audit-a-real-week"
      ],
      "evidenceStatements": [
        "Review a trial record of an organization system, identify an unused or redundant step, simplify it without losing a required function, and test the revised routine with a new assignment or file."
      ]
    },
    {
      "id": "aivo.executive-function.10.phase-the-project",
      "title": "Plan phases with visible risks",
      "description": "I can separate a research project into stages that have outputs, dates, and foreseeable obstacles.",
      "subject": "executive_function",
      "gradeBand": "10",
      "frameworkRefs": [],
      "subDomain": "planning",
      "universeRefs": [
        "u.executive-function.aivo.planning.10.phase-the-project"
      ],
      "prerequisites": [
        "aivo.executive-function.9.month-calendar-plan",
        "aivo.executive-function.9.midpoint-progress-check"
      ],
      "evidenceStatements": [
        "Create research phases with concrete outputs and learner-set interim dates, identify one plausible risk per phase, and propose a response or buffer for each; resource limits and accommodations inform the dates."
      ]
    },
    {
      "id": "aivo.executive-function.10.plan-group-roles",
      "title": "Make group responsibilities explicit",
      "description": "I can help a group see who owns each action and when coordination is needed.",
      "subject": "executive_function",
      "gradeBand": "10",
      "frameworkRefs": [],
      "subDomain": "planning",
      "universeRefs": [
        "u.executive-function.aivo.planning.10.plan-group-roles"
      ],
      "prerequisites": [
        "aivo.executive-function.9.organize-shared-work",
        "aivo.executive-function.9.month-calendar-plan"
      ],
      "evidenceStatements": [
        "Build a shared task plan with actions, consenting owners and feasible dates, mark a handoff dependency, and confirm how a missed or changed commitment will be communicated through accessible channels."
      ]
    },
    {
      "id": "aivo.executive-function.10.ask-targeted-feedback",
      "title": "Ask a question that makes feedback useful",
      "description": "I can direct a reviewer’s attention to a specific uncertainty in my work.",
      "subject": "executive_function",
      "gradeBand": "10",
      "frameworkRefs": [],
      "subDomain": "self-monitoring",
      "universeRefs": [
        "u.executive-function.aivo.self-monitoring.10.ask-targeted-feedback"
      ],
      "prerequisites": [
        "aivo.executive-function.9.classify-error-types"
      ],
      "evidenceStatements": [
        "Compare a draft with its criteria, identify two weak or uncertain areas, and put focused questions to a consenting reviewer or role-play partner through an accessible channel; each question names the relevant section and the decision the reply would help resolve."
      ]
    },
    {
      "id": "aivo.executive-function.10.calibrate-confidence",
      "title": "Check whether confidence matches evidence",
      "description": "I can learn which of my judgments about an answer are well supported.",
      "subject": "executive_function",
      "gradeBand": "10",
      "frameworkRefs": [],
      "subDomain": "self-monitoring",
      "universeRefs": [
        "u.executive-function.aivo.self-monitoring.10.calibrate-confidence"
      ],
      "prerequisites": [
        "aivo.executive-function.9.classify-error-types",
        "aivo.executive-function.9.name-the-strategy-used"
      ],
      "evidenceStatements": [
        "Mark confidence for practice answers before feedback, compare confidence with correctness and reasoning, identify an overconfident or underconfident pattern, and choose a verification strategy rather than rating personality."
      ]
    },
    {
      "id": "aivo.executive-function.10.reward-tied-to-finish",
      "title": "Choose an incentive without overriding my needs",
      "description": "I can use a self-chosen encouragement to help me approach a manageable low-interest task.",
      "subject": "executive_function",
      "gradeBand": "10",
      "frameworkRefs": [],
      "subDomain": "task-initiation",
      "universeRefs": [
        "u.executive-function.aivo.task-initiation.10.reward-tied-to-finish"
      ],
      "prerequisites": [
        "aivo.executive-function.9.match-strategy-to-task",
        "aivo.executive-function.9.self-started-study"
      ],
      "evidenceStatements": [
        "For a low-interest task, define a feasible work portion and an optional self-chosen reward linked to completing that portion, begin it with needed supports and record whether the incentive helped; food, breaks, communication and necessary supports are never withheld or made contingent on completion."
      ]
    },
    {
      "id": "aivo.executive-function.10.track-start-slips",
      "title": "Find where planned starts need adjustment",
      "description": "I can use a record of delayed starts to change the plan at the point it keeps failing.",
      "subject": "executive_function",
      "gradeBand": "10",
      "frameworkRefs": [],
      "subDomain": "task-initiation",
      "universeRefs": [
        "u.executive-function.aivo.task-initiation.10.track-start-slips"
      ],
      "prerequisites": [
        "aivo.executive-function.9.self-started-study",
        "aivo.executive-function.9.audit-a-real-week"
      ],
      "evidenceStatements": [
        "Maintain a voluntary, privacy-preserving record of planned and observed starts across a week, locate a cluster linked to a concrete barrier and adjust a cue, schedule or task size; fictional dated events can rehearse the record and comparison but do not establish a week of personal monitoring, and lateness is not a speed penalty."
      ]
    },
    {
      "id": "aivo.executive-function.10.midweek-replan",
      "title": "Reconcile a changed week with existing commitments",
      "description": "I can revise upcoming work when an unexpected event changes the time available.",
      "subject": "executive_function",
      "gradeBand": "10",
      "frameworkRefs": [],
      "subDomain": "time-awareness",
      "universeRefs": [
        "u.executive-function.aivo.time-awareness.10.midweek-replan"
      ],
      "prerequisites": [
        "aivo.executive-function.9.sequence-week-deadlines",
        "aivo.executive-function.10.replan-on-constraint"
      ],
      "evidenceStatements": [
        "Introduce an unexpected event into a weekly plan, redistribute feasible work while checking existing commitments, and explicitly request renegotiation where no honest plan can preserve every deadline."
      ]
    },
    {
      "id": "aivo.executive-function.10.weekly-deadline-review",
      "title": "Keep distant obligations in view",
      "description": "I can use a regular review to stop long-range work from disappearing behind today’s tasks.",
      "subject": "executive_function",
      "gradeBand": "10",
      "frameworkRefs": [],
      "subDomain": "time-awareness",
      "universeRefs": [
        "u.executive-function.aivo.time-awareness.10.weekly-deadline-review"
      ],
      "prerequisites": [
        "aivo.executive-function.9.set-up-planning-tool",
        "aivo.executive-function.10.phase-the-project"
      ],
      "evidenceStatements": [
        "Configure a weekly review of long-range dates, inspect a supplied calendar for an approaching milestone, and schedule a concrete preparatory action while checking dependencies and recovery time."
      ]
    },
    {
      "id": "aivo.executive-function.10.merge-into-one-checklist",
      "title": "Reconcile directions from different sources",
      "description": "I can make one usable action list without losing requirements scattered across messages and materials.",
      "subject": "executive_function",
      "gradeBand": "10",
      "frameworkRefs": [],
      "subDomain": "working-memory",
      "universeRefs": [
        "u.executive-function.aivo.working-memory.10.merge-into-one-checklist"
      ],
      "prerequisites": [
        "aivo.executive-function.9.layered-lecture-notes",
        "aivo.executive-function.9.set-up-planning-tool"
      ],
      "evidenceStatements": [
        "Combine a rubric, accessible spoken/text note and mock email into one checklist, preserve every distinct requirement, remove true duplication and flag a contradiction for clarification rather than guessing."
      ]
    },
    {
      "id": "aivo.executive-function.10.restructure-from-memory",
      "title": "Reveal what recall has and has not retained",
      "description": "I can rebuild learned information in a different form and check where it breaks down.",
      "subject": "executive_function",
      "gradeBand": "10",
      "frameworkRefs": [],
      "subDomain": "working-memory",
      "universeRefs": [
        "u.executive-function.aivo.working-memory.10.restructure-from-memory"
      ],
      "prerequisites": [
        "aivo.executive-function.9.name-the-strategy-used",
        "aivo.executive-function.9.layered-lecture-notes"
      ],
      "evidenceStatements": [
        "After studying a content set, put the source aside and create a concept map or table from recall, compare it with the original and identify a missing relationship to revisit; responding is untimed and AAC-compatible."
      ]
    },
    {
      "id": "aivo.executive-function.11.commit-then-revise",
      "title": "Use a provisional interpretation productively",
      "description": "I can act on a reasoned interpretation while staying willing to change it with better evidence.",
      "subject": "executive_function",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "flexible-thinking",
      "universeRefs": [
        "u.executive-function.aivo.flexible-thinking.11.commit-then-revise"
      ],
      "prerequisites": [
        "aivo.executive-function.9.argue-other-side",
        "aivo.executive-function.10.add-middle-options"
      ],
      "evidenceStatements": [
        "Choose a working interpretation for an open-ended task, state the supporting evidence and uncertainty, then revise or retain it when new evidence arrives with a documented reason."
      ]
    },
    {
      "id": "aivo.executive-function.11.transfer-the-strategy",
      "title": "Check a strategy before moving it to another domain",
      "description": "I can test whether an approach that helped in one setting fits a different kind of work.",
      "subject": "executive_function",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "flexible-thinking",
      "universeRefs": [
        "u.executive-function.aivo.flexible-thinking.11.transfer-the-strategy"
      ],
      "prerequisites": [
        "aivo.executive-function.9.drop-familiar-strategy",
        "aivo.executive-function.10.replan-on-constraint"
      ],
      "evidenceStatements": [
        "Transfer a strategy from a supplied familiar activity to a new course task, identify a useful correspondence and a limit, adapt the relevant step and judge the result against the new task’s criteria."
      ]
    },
    {
      "id": "aivo.executive-function.11.build-reference-system",
      "title": "Create references that can be reused",
      "description": "I can organize concise records so useful knowledge remains retrievable across courses.",
      "subject": "executive_function",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "organization",
      "universeRefs": [
        "u.executive-function.aivo.organization.11.build-reference-system"
      ],
      "prerequisites": [
        "aivo.executive-function.10.exam-ready-materials",
        "aivo.executive-function.9.layered-lecture-notes"
      ],
      "evidenceStatements": [
        "Build a labeled collection of formula sheets, summaries or process notes with source/context labels, retrieve a relevant entry for a new task, and flag a condition under which that reference would not apply."
      ]
    },
    {
      "id": "aivo.executive-function.11.organize-applications",
      "title": "Track a long application process accurately",
      "description": "I can keep each application’s documents, versions, and next actions distinguishable.",
      "subject": "executive_function",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "organization",
      "universeRefs": [
        "u.executive-function.aivo.organization.11.organize-applications"
      ],
      "prerequisites": [
        "aivo.executive-function.9.organize-shared-work",
        "aivo.executive-function.10.weekly-deadline-review"
      ],
      "evidenceStatements": [
        "Using fictional application briefs over a multi-month calendar, track required documents, current versions, dates and submission status, identify a missing requirement and leave actual submission marked pending until verified."
      ]
    },
    {
      "id": "aivo.executive-function.11.compare-two-plans",
      "title": "Choose between two feasible routes",
      "description": "I can justify a plan by weighing its effort, time, and vulnerabilities.",
      "subject": "executive_function",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "planning",
      "universeRefs": [
        "u.executive-function.aivo.planning.11.compare-two-plans"
      ],
      "prerequisites": [
        "aivo.executive-function.10.phase-the-project",
        "aivo.executive-function.10.replan-on-constraint"
      ],
      "evidenceStatements": [
        "Construct two workable plans for the same goal, compare time, effort, other resource demands and a meaningful risk for each, and choose one with a reasoned tradeoff while stating what new information would change the choice."
      ]
    },
    {
      "id": "aivo.executive-function.11.map-semester-load",
      "title": "Anticipate crowded periods in a term",
      "description": "I can move flexible work earlier when the whole-term view reveals an overloaded week.",
      "subject": "executive_function",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "planning",
      "universeRefs": [
        "u.executive-function.aivo.planning.11.map-semester-load"
      ],
      "prerequisites": [
        "aivo.executive-function.10.weekly-deadline-review",
        "aivo.executive-function.9.sequence-week-deadlines"
      ],
      "evidenceStatements": [
        "Map a semester’s major obligations and estimated workloads, identify a heavy week, move feasible start dates or negotiate support, and verify that the change does not simply create another overload."
      ]
    },
    {
      "id": "aivo.executive-function.11.postmortem-the-outcome",
      "title": "Review an outcome without inventing certainty",
      "description": "I can separate the parts I could influence from conditions outside my control.",
      "subject": "executive_function",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "self-monitoring",
      "universeRefs": [
        "u.executive-function.aivo.self-monitoring.11.postmortem-the-outcome"
      ],
      "prerequisites": [
        "aivo.executive-function.9.classify-error-types",
        "aivo.executive-function.11.commit-then-revise"
      ],
      "evidenceStatements": [
        "Analyze a completed or fictional project outcome using records, distinguish an actionable process factor from an external condition and an unknown cause, and propose one justified change without claiming correlation proves causation."
      ]
    },
    {
      "id": "aivo.executive-function.11.track-term-trends",
      "title": "Adjust an approach before the term is over",
      "description": "I can use patterns across feedback and work records to make a timely strategy change.",
      "subject": "executive_function",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "self-monitoring",
      "universeRefs": [
        "u.executive-function.aivo.self-monitoring.11.track-term-trends"
      ],
      "prerequisites": [
        "aivo.executive-function.10.calibrate-confidence",
        "aivo.executive-function.11.postmortem-the-outcome"
      ],
      "evidenceStatements": [
        "Maintain learner-selected records of grades or criterion results, feedback and observed durations across several points in an actual term; identify a supported trend and limitation, trial a strategy adjustment before the term ends and set a later review point. A fictional dated case rehearses this process without proving term-long monitoring."
      ]
    },
    {
      "id": "aivo.executive-function.11.shrink-the-stuck-step",
      "title": "Find a restart small enough to use",
      "description": "I can isolate the point where work stalled and reduce the next action to something workable.",
      "subject": "executive_function",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "task-initiation",
      "universeRefs": [
        "u.executive-function.aivo.task-initiation.11.shrink-the-stuck-step"
      ],
      "prerequisites": [
        "aivo.executive-function.10.track-start-slips",
        "aivo.executive-function.9.match-strategy-to-task"
      ],
      "evidenceStatements": [
        "Inspect a stalled project, name the concrete obstacle, divide the blocked action until a feasible entry step is available, obtain any missing support and demonstrate that step; when access remains blocked, record the unresolved condition without counting a request or promise as a completed restart."
      ]
    },
    {
      "id": "aivo.executive-function.11.start-undeadlined-work",
      "title": "Give self-directed work a start trigger",
      "description": "I can create a reliable cue for useful work that has no external due date.",
      "subject": "executive_function",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "task-initiation",
      "universeRefs": [
        "u.executive-function.aivo.task-initiation.11.start-undeadlined-work"
      ],
      "prerequisites": [
        "aivo.executive-function.9.self-started-study",
        "aivo.executive-function.10.weekly-deadline-review"
      ],
      "evidenceStatements": [
        "Choose a self-directed preparation task, define an accessible start trigger and first action, trial the routine over agreed occasions, and adjust a cue that repeatedly conflicts with other needs."
      ]
    },
    {
      "id": "aivo.executive-function.11.monthly-time-budget",
      "title": "Balance long-term demands within real capacity",
      "description": "I can allocate a month’s available work time without treating every unfilled hour as usable.",
      "subject": "executive_function",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "time-awareness",
      "universeRefs": [
        "u.executive-function.aivo.time-awareness.11.monthly-time-budget"
      ],
      "prerequisites": [
        "aivo.executive-function.9.audit-a-real-week",
        "aivo.executive-function.11.map-semester-load"
      ],
      "evidenceStatements": [
        "Build a monthly plan for courses, work or equivalent commitments and applications, include travel/recovery and uncertain durations, identify an infeasible demand, and propose a documented priority or commitment change."
      ]
    },
    {
      "id": "aivo.executive-function.11.pace-long-sessions",
      "title": "Maintain quality by planning recovery",
      "description": "I can use breaks and quality checks to decide how a longer work period should proceed.",
      "subject": "executive_function",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "time-awareness",
      "universeRefs": [
        "u.executive-function.aivo.time-awareness.11.pace-long-sessions"
      ],
      "prerequisites": [
        "aivo.executive-function.10.midweek-replan",
        "aivo.executive-function.11.track-term-trends"
      ],
      "evidenceStatements": [
        "Plan an extended session as optional work portions with recovery, compare early and later output against the same criterion, and choose to adjust, pause or stop when appropriate; working for two hours is not an endurance requirement."
      ]
    },
    {
      "id": "aivo.executive-function.11.externalize-interim-work",
      "title": "Keep complex work visible outside memory",
      "description": "I can record intermediate products so I can reason about the next step without losing the earlier ones.",
      "subject": "executive_function",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "working-memory",
      "universeRefs": [
        "u.executive-function.aivo.working-memory.11.externalize-interim-work"
      ],
      "prerequisites": [
        "aivo.executive-function.10.merge-into-one-checklist"
      ],
      "evidenceStatements": [
        "During a complex task, create labeled outlines, scratch results or draft fragments, use them accurately in a later step and show how a record prevents a specific omission or repeated calculation."
      ]
    },
    {
      "id": "aivo.executive-function.11.patch-memory-slips",
      "title": "Repair a gap in capturing information",
      "description": "I can trace a missed commitment to the point where a reminder or record failed.",
      "subject": "executive_function",
      "gradeBand": "11",
      "frameworkRefs": [],
      "subDomain": "working-memory",
      "universeRefs": [
        "u.executive-function.aivo.working-memory.11.patch-memory-slips"
      ],
      "prerequisites": [
        "aivo.executive-function.10.merge-into-one-checklist",
        "aivo.executive-function.9.set-up-planning-tool"
      ],
      "evidenceStatements": [
        "Use a fictional or voluntary missed-step record to trace where information was not captured, reviewed or triggered, modify that part of the system and test the repair with a new mock instruction."
      ]
    },
    {
      "id": "aivo.executive-function.12.persist-or-pivot",
      "title": "Decide whether a goal needs a new route",
      "description": "I can use criteria chosen in advance to judge whether continued effort or a change is warranted.",
      "subject": "executive_function",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "flexible-thinking",
      "universeRefs": [
        "u.executive-function.aivo.flexible-thinking.12.persist-or-pivot"
      ],
      "prerequisites": [
        "aivo.executive-function.11.compare-two-plans",
        "aivo.executive-function.11.postmortem-the-outcome"
      ],
      "evidenceStatements": [
        "Establish persistence/change criteria for a long-term goal, evaluate a supplied progress record against them and justify continuing, revising or stopping while acknowledging a relevant uncertainty."
      ]
    },
    {
      "id": "aivo.executive-function.12.produce-plan-b",
      "title": "Prepare a credible alternative after a major change",
      "description": "I can build a feasible next route when an important option is no longer available.",
      "subject": "executive_function",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "flexible-thinking",
      "universeRefs": [
        "u.executive-function.aivo.flexible-thinking.12.produce-plan-b"
      ],
      "prerequisites": [
        "aivo.executive-function.10.replan-on-constraint",
        "aivo.executive-function.11.compare-two-plans"
      ],
      "evidenceStatements": [
        "Given a fictional rejected application or lost opportunity, identify the still-valid goal, compare available alternatives, and prepare a workable backup with resources and first actions; allow processing time instead of a fixed within-days recovery demand."
      ]
    },
    {
      "id": "aivo.executive-function.12.design-for-new-context",
      "title": "Adapt organization to an unfamiliar setting",
      "description": "I can build a system around a new setting’s demands and the supports I know help me.",
      "subject": "executive_function",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "organization",
      "universeRefs": [
        "u.executive-function.aivo.organization.12.design-for-new-context"
      ],
      "prerequisites": [
        "aivo.executive-function.10.streamline-the-system",
        "aivo.executive-function.11.organize-applications"
      ],
      "evidenceStatements": [
        "Analyze a supplied college/work context, select organization features that address its obligations and the learner’s chosen needs, trial typical incoming information and revise one unsupported assumption."
      ]
    },
    {
      "id": "aivo.executive-function.12.monthly-system-review",
      "title": "Keep an organizing system maintained",
      "description": "I can use my own recurring check to notice when an organizing routine needs repair.",
      "subject": "executive_function",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "organization",
      "universeRefs": [
        "u.executive-function.aivo.organization.12.monthly-system-review"
      ],
      "prerequisites": [
        "aivo.executive-function.10.streamline-the-system",
        "aivo.executive-function.11.patch-memory-slips"
      ],
      "evidenceStatements": [
        "Set a learner-controlled monthly cue and initiate reviews at two successive monthly checkpoints, safely archive completed work, inspect unresolved items and repair a demonstrated breakdown without another person supplying the judgments; retain needed access supports and label compressed practice as rehearsal, not evidence of a monthly routine."
      ]
    },
    {
      "id": "aivo.executive-function.12.revise-after-review",
      "title": "Record why a long-term plan changed",
      "description": "I can turn a milestone review into a traceable update to the work ahead.",
      "subject": "executive_function",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "planning",
      "universeRefs": [
        "u.executive-function.aivo.planning.12.revise-after-review"
      ],
      "prerequisites": [
        "aivo.executive-function.11.postmortem-the-outcome",
        "aivo.executive-function.12.persist-or-pivot"
      ],
      "evidenceStatements": [
        "Review a milestone’s evidence against the goal, change affected actions, resources or dates, and record the reason and downstream consequences so another reader can distinguish the revised plan from the original."
      ]
    },
    {
      "id": "aivo.executive-function.12.run-capstone-plan",
      "title": "Direct a multi-week process from a self-built plan",
      "description": "I can manage a substantial project through its checkpoints and make needed changes visible.",
      "subject": "executive_function",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "planning",
      "universeRefs": [
        "u.executive-function.aivo.planning.12.run-capstone-plan"
      ],
      "prerequisites": [
        "aivo.executive-function.11.map-semester-load",
        "aivo.executive-function.11.compare-two-plans"
      ],
      "evidenceStatements": [
        "Create and use a self-built capstone or practice-application plan across multiple weeks, with milestones, ownership, resources and review points; document actual progress and revisions, distinguish completed outputs from unresolved work, and identify any compressed simulation as rehearsal rather than a completed multi-week process."
      ]
    },
    {
      "id": "aivo.executive-function.12.describe-own-profile",
      "title": "Present an evidence-based work profile",
      "description": "I can explain the strengths, recurring difficulties, and supports that shape how I work.",
      "subject": "executive_function",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "self-monitoring",
      "universeRefs": [
        "u.executive-function.aivo.self-monitoring.12.describe-own-profile"
      ],
      "prerequisites": [
        "aivo.executive-function.11.track-term-trends",
        "aivo.executive-function.11.postmortem-the-outcome"
      ],
      "evidenceStatements": [
        "Prepare a voluntary or fictional work profile with evidence for a strength, a recurring error pattern and a useful support, then communicate it through text, sign, AAC or speech at the learner’s chosen disclosure level."
      ]
    },
    {
      "id": "aivo.executive-function.12.run-own-review-cycle",
      "title": "Keep a self-directed improvement cycle going",
      "description": "I can connect planning, action, review, and adjustment across my commitments.",
      "subject": "executive_function",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "self-monitoring",
      "universeRefs": [
        "u.executive-function.aivo.self-monitoring.12.run-own-review-cycle"
      ],
      "prerequisites": [
        "aivo.executive-function.12.revise-after-review",
        "aivo.executive-function.12.monthly-system-review"
      ],
      "evidenceStatements": [
        "Operate a learner-controlled review cycle across several real or fictional commitments, bring work evidence to each review and implement a justified adjustment; assistive reminders and agreed supports are valid, while another person does not supply the judgments."
      ]
    },
    {
      "id": "aivo.executive-function.12.design-start-protocol",
      "title": "Create a portable way to begin work",
      "description": "I can build and test a starting routine that fits the setting I expect to enter next.",
      "subject": "executive_function",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "task-initiation",
      "universeRefs": [
        "u.executive-function.aivo.task-initiation.12.design-start-protocol"
      ],
      "prerequisites": [
        "aivo.executive-function.11.shrink-the-stuck-step",
        "aivo.executive-function.11.start-undeadlined-work"
      ],
      "evidenceStatements": [
        "Design a post-graduation start protocol with a cue, access check, first action and fallback, trial it across two actual weeks of agreed practice, and revise a step using dated observations; a shorter simulation can test its steps but cannot establish two weeks of routine use."
      ]
    },
    {
      "id": "aivo.executive-function.12.sustain-start-routines",
      "title": "Repair a routine instead of abandoning it",
      "description": "I can keep a useful starting routine available when circumstances interrupt it.",
      "subject": "executive_function",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "task-initiation",
      "universeRefs": [
        "u.executive-function.aivo.task-initiation.12.sustain-start-routines"
      ],
      "prerequisites": [
        "aivo.executive-function.12.design-start-protocol",
        "aivo.executive-function.10.track-start-slips"
      ],
      "evidenceStatements": [
        "Maintain a learner-controlled work-start routine across an actual month, use dated observations to identify a breakdown, implement a specific repair and compare subsequent starts with the original barrier; keep needed supports and label a compressed simulation as rehearsal, without uninterrupted-adherence or rapid-start scoring."
      ]
    },
    {
      "id": "aivo.executive-function.12.own-the-calendar",
      "title": "Manage a calendar as a complete system",
      "description": "I can keep commitments, preparation, and travel connected in a calendar I can maintain.",
      "subject": "executive_function",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "time-awareness",
      "universeRefs": [
        "u.executive-function.aivo.time-awareness.12.own-the-calendar"
      ],
      "prerequisites": [
        "aivo.executive-function.11.monthly-time-budget",
        "aivo.executive-function.12.monthly-system-review"
      ],
      "evidenceStatements": [
        "Maintain a calendar across an actual term, linking commitments, deadlines, preparation and travel, reconciling new information and changes, and documenting learner-initiated checks with chosen accessibility tools and supports; a staged calendar exercises these operations but does not establish term-long management or unaided independence."
      ]
    },
    {
      "id": "aivo.executive-function.12.plan-around-time-traps",
      "title": "Anticipate recurring planning errors",
      "description": "I can prepare a response for the situations in which my sense of time becomes less reliable.",
      "subject": "executive_function",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "time-awareness",
      "universeRefs": [
        "u.executive-function.aivo.time-awareness.12.plan-around-time-traps"
      ],
      "prerequisites": [
        "aivo.executive-function.10.track-start-slips",
        "aivo.executive-function.11.track-term-trends"
      ],
      "evidenceStatements": [
        "From voluntary or fictional records, identify distinct patterns such as underestimating setup, prolonged engagement or losing place, match each to a specific cue/buffer/check, and test whether the chosen response addresses that pattern."
      ]
    },
    {
      "id": "aivo.executive-function.12.explain-memory-profile",
      "title": "Describe memory needs without a deficit label",
      "description": "I can explain when I retain information well and when an external support helps.",
      "subject": "executive_function",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "working-memory",
      "universeRefs": [
        "u.executive-function.aivo.working-memory.12.explain-memory-profile"
      ],
      "prerequisites": [
        "aivo.executive-function.11.patch-memory-slips",
        "aivo.executive-function.12.describe-own-profile"
      ],
      "evidenceStatements": [
        "Use learner-chosen examples to describe a retention strength, a context where recall is difficult and a compensating support, communicate the chosen details for a college/work scenario, and avoid presenting the account as a clinical diagnosis."
      ]
    },
    {
      "id": "aivo.executive-function.12.integrated-memory-system",
      "title": "Connect reminders, records, and commitments",
      "description": "I can make my information tools work together across the different parts of my life.",
      "subject": "executive_function",
      "gradeBand": "12",
      "frameworkRefs": [],
      "subDomain": "working-memory",
      "universeRefs": [
        "u.executive-function.aivo.working-memory.12.integrated-memory-system"
      ],
      "prerequisites": [
        "aivo.executive-function.11.externalize-interim-work",
        "aivo.executive-function.12.own-the-calendar"
      ],
      "evidenceStatements": [
        "Route mock school, work and home obligations through linked notes, calendar and reminder tools, trace each item from capture to action, and repair a broken link using an interruption or changed-date scenario."
      ]
    },
  ],
};
