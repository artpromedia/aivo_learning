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
export const k12w2ExecutiveFunctionK8: SkillGraph = {
  id: "k12w2-executive-function-k-8",
  title: "Executive function: K12-2 Wave 2, grades K-8",
  version: "0.1.0",
  status: "draft",
  source: "K12-2 Wave 2 — authored against data/k12-universe/executive-function.json; ai_drafted, reviewer null",
  framework: "CEC-LS",
  subject: "executive_function",
  gradeBand: "K",
  skills: [
    // Foundational entry point: This is a deliberate K opening for flexible-thinking; accessible materials and partner/device support are permitted.
    {
      "id": "aivo.executive-function.K.switch-sort-rule",
      "title": "Notice a new sorting cue",
      "description": "I can let a new picture cue change where I put the next object.",
      "subject": "executive_function",
      "gradeBand": "K",
      "frameworkRefs": [],
      "subDomain": "flexible-thinking",
      "universeRefs": [
        "u.executive-function.aivo.flexible-thinking.k.switch-sort-rule"
      ],
      "prerequisites": [],
      "evidenceStatements": [
        "With red/blue circles and squares, begin grouping by one visible cue, then place three objects according to a replacement cue; point, place, gesture, or direct a partner with AAC to show the change."
      ],
      "entryPoint": true
    },
    // Foundational entry point: This is a deliberate K opening for flexible-thinking; accessible materials and partner/device support are permitted.
    {
      "id": "aivo.executive-function.K.take-backup-choice",
      "title": "Find another workable option",
      "description": "I can choose something else that can help when my first choice is not available.",
      "subject": "executive_function",
      "gradeBand": "K",
      "frameworkRefs": [],
      "subDomain": "flexible-thinking",
      "universeRefs": [
        "u.executive-function.aivo.flexible-thinking.k.take-backup-choice"
      ],
      "prerequisites": [],
      "evidenceStatements": [
        "When a preferred block or art tool is unavailable in a supported activity, inspect two suitable alternatives, select one by pointing, sign or AAC, and try it; requesting a pause or help remains available."
      ],
      "entryPoint": true
    },
    // Foundational entry point: This is a deliberate K opening for organization; accessible materials and partner/device support are permitted.
    {
      "id": "aivo.executive-function.K.match-the-photo",
      "title": "Restore a familiar space",
      "description": "I can put things where the finished-space picture shows they belong.",
      "subject": "executive_function",
      "gradeBand": "K",
      "frameworkRefs": [],
      "subDomain": "organization",
      "universeRefs": [
        "u.executive-function.aivo.organization.k.match-the-photo"
      ],
      "prerequisites": [],
      "evidenceStatements": [
        "Compare a cubby or work spot with its photo, identify two misplaced objects through pointing or AAC, and move or direct their placement so the space matches the visible model."
      ],
      "entryPoint": true
    },
    {
      "id": "aivo.executive-function.K.pack-by-picture-list",
      "title": "Use pictures to prepare a bag",
      "description": "I can make sure my bag has the things its picture list shows.",
      "subject": "executive_function",
      "gradeBand": "K",
      "frameworkRefs": [],
      "subDomain": "organization",
      "universeRefs": [
        "u.executive-function.aivo.organization.k.pack-by-picture-list"
      ],
      "prerequisites": [
        "aivo.executive-function.K.gather-pictured-materials"
      ],
      "evidenceStatements": [
        "With a three-object picture list, place or direct each listed object into a bag, then unpack it into matching picture spaces; indicate an absent object through pointing, sign or AAC."
      ]
    },
    // Foundational entry point: This is a deliberate K opening for planning; accessible materials and partner/device support are permitted.
    {
      "id": "aivo.executive-function.K.first-next-last-cards",
      "title": "Build a short action sequence",
      "description": "I can put a small job in an order that helps me finish it.",
      "subject": "executive_function",
      "gradeBand": "K",
      "frameworkRefs": [],
      "subDomain": "planning",
      "universeRefs": [
        "u.executive-function.aivo.planning.k.first-next-last-cards"
      ],
      "prerequisites": [],
      "evidenceStatements": [
        "Arrange three pictures for a familiar job such as placing a mat, building on it and clearing it, then complete or direct the actions in that order and point to the current picture."
      ],
      "entryPoint": true
    },
    // Foundational entry point: This is a deliberate K opening for planning; accessible materials and partner/device support are permitted.
    {
      "id": "aivo.executive-function.K.gather-pictured-materials",
      "title": "Prepare supplies before making",
      "description": "I can get the things I need ready before I begin making something.",
      "subject": "executive_function",
      "gradeBand": "K",
      "frameworkRefs": [],
      "subDomain": "planning",
      "universeRefs": [
        "u.executive-function.aivo.planning.k.gather-pictured-materials"
      ],
      "prerequisites": [],
      "evidenceStatements": [
        "For a pictured collage or building plan, select each shown material from a small mixed set and place or direct it onto a ready tray; use pointing, sign or AAC to request a missing supply."
      ],
      "entryPoint": true
    },
    {
      "id": "aivo.executive-function.K.check-off-each-step",
      "title": "Keep track of a routine",
      "description": "I can leave a mark that shows which part of my routine is finished.",
      "subject": "executive_function",
      "gradeBand": "K",
      "frameworkRefs": [],
      "subDomain": "self-monitoring",
      "universeRefs": [
        "u.executive-function.aivo.self-monitoring.k.check-off-each-step"
      ],
      "prerequisites": [
        "aivo.executive-function.K.first-next-last-cards"
      ],
      "evidenceStatements": [
        "During a three-part familiar routine, move a token or check each corresponding picture after the action and point, sign or use AAC to identify the next unfinished action."
      ]
    },
    // Foundational entry point: This is a deliberate K opening for self-monitoring; accessible materials and partner/device support are permitted.
    {
      "id": "aivo.executive-function.K.two-item-work-check",
      "title": "Compare work with two clear checks",
      "description": "I can look for two things my work needs and put right a missing part.",
      "subject": "executive_function",
      "gradeBand": "K",
      "frameworkRefs": [],
      "subDomain": "self-monitoring",
      "universeRefs": [
        "u.executive-function.aivo.self-monitoring.k.two-item-work-check"
      ],
      "prerequisites": [],
      "evidenceStatements": [
        "Given a completed drawing/build and a two-picture checklist, point to evidence for each requirement, locate a deliberately missing part, and add it or direct the correction through AAC."
      ],
      "entryPoint": true
    },
    {
      "id": "aivo.executive-function.K.first-then-nonpreferred",
      "title": "Find an accessible way into a less preferred job",
      "description": "I can use a first-then plan to choose how to begin a job I do not prefer.",
      "subject": "executive_function",
      "gradeBand": "K",
      "frameworkRefs": [],
      "subDomain": "task-initiation",
      "universeRefs": [
        "u.executive-function.aivo.task-initiation.k.first-then-nonpreferred"
      ],
      "prerequisites": [
        "aivo.executive-function.K.first-next-last-cards"
      ],
      "evidenceStatements": [
        "With an agreed first-then board and an accessible short task, identify its first action through pointing, sign or AAC, arrange any needed adjustment, and begin that agreed action when ready; a preferred activity is not withheld to override distress or an unmet access need."
      ]
    },
    {
      "id": "aivo.executive-function.K.start-on-signal",
      "title": "Recognize a cue to begin",
      "description": "I can notice the start cue and take the first action when I am ready.",
      "subject": "executive_function",
      "gradeBand": "K",
      "frameworkRefs": [],
      "subDomain": "task-initiation",
      "universeRefs": [
        "u.executive-function.aivo.task-initiation.k.start-on-signal"
      ],
      "prerequisites": [
        "aivo.executive-function.K.first-next-last-cards"
      ],
      "evidenceStatements": [
        "For a familiar task, use a visual, audible or tactile start cue to identify the first step and begin or direct it through pointing, sign or AAC after obtaining any needed help; record initiation separately from a help request, without a one-minute deadline or speed score."
      ]
    },
    {
      "id": "aivo.executive-function.K.check-whats-next",
      "title": "Find the next part of the day",
      "description": "I can use my picture schedule to see what comes after this activity.",
      "subject": "executive_function",
      "gradeBand": "K",
      "frameworkRefs": [],
      "subDomain": "time-awareness",
      "universeRefs": [
        "u.executive-function.aivo.time-awareness.k.check-whats-next"
      ],
      "prerequisites": [
        "aivo.executive-function.K.first-next-last-cards"
      ],
      "evidenceStatements": [
        "On a three-activity schedule with the present activity marked, point, match, sign or use AAC to identify the next activity, then move the marker when the transition occurs."
      ]
    },
    {
      "id": "aivo.executive-function.K.work-until-timer-ends",
      "title": "Use a timer as a check-in cue",
      "description": "I can notice a timer’s signal and decide whether to continue, pause, or ask for help.",
      "subject": "executive_function",
      "gradeBand": "K",
      "frameworkRefs": [],
      "subDomain": "time-awareness",
      "universeRefs": [
        "u.executive-function.aivo.time-awareness.k.work-until-timer-ends"
      ],
      "prerequisites": [
        "aivo.executive-function.K.check-whats-next"
      ],
      "evidenceStatements": [
        "During a learner-agreed short activity, observe a visual timer and use point/sign/AAC at its signal to mark the completed work and choose the next action; pauses and an extended work period remain available without endurance or speed scoring."
      ]
    },
    // Foundational entry point: This is a deliberate K opening for working-memory; accessible materials and partner/device support are permitted.
    {
      "id": "aivo.executive-function.K.copy-short-pattern",
      "title": "Recreate a briefly shown sequence",
      "description": "I can make a short pattern again after its model is covered.",
      "subject": "executive_function",
      "gradeBand": "K",
      "frameworkRefs": [],
      "subDomain": "working-memory",
      "universeRefs": [
        "u.executive-function.aivo.working-memory.k.copy-short-pattern"
      ],
      "prerequisites": [],
      "evidenceStatements": [
        "View a two- or three-block arrangement or accessible movement sequence, then reproduce its order through placement, gesture or AAC-directed action after the model is covered; allow self-rehearsal and untimed responding."
      ],
      "entryPoint": true
    },
    // Foundational entry point: This is a deliberate K opening for working-memory; accessible materials and partner/device support are permitted.
    {
      "id": "aivo.executive-function.K.two-step-direction",
      "title": "Remember a pair of actions",
      "description": "I can keep track of what to do first and next during a small job.",
      "subject": "executive_function",
      "gradeBand": "K",
      "frameworkRefs": [],
      "subDomain": "working-memory",
      "universeRefs": [
        "u.executive-function.aivo.working-memory.k.two-step-direction"
      ],
      "prerequisites": [],
      "evidenceStatements": [
        "After one accessible instruction to collect an object and put it in a named location, complete or direct both actions in order; a two-picture backup and point/sign/AAC response remain available."
      ],
      "entryPoint": true
    },
    {
      "id": "aivo.executive-function.1.follow-changed-rule",
      "title": "Continue with a revised game rule",
      "description": "I can check what changed before taking my next game turn.",
      "subject": "executive_function",
      "gradeBand": "1",
      "frameworkRefs": [],
      "subDomain": "flexible-thinking",
      "universeRefs": [
        "u.executive-function.aivo.flexible-thinking.1.follow-changed-rule"
      ],
      "prerequisites": [
        "aivo.executive-function.K.switch-sort-rule"
      ],
      "evidenceStatements": [
        "After a supported practice turn with a changed sorting or movement rule, use the new cue on two further turns and point, sign or use AAC to distinguish it from the previous rule."
      ]
    },
    {
      "id": "aivo.executive-function.1.try-second-way",
      "title": "Test an alternative after an unsuccessful try",
      "description": "I can give a different approach a useful try when the first one does not work.",
      "subject": "executive_function",
      "gradeBand": "1",
      "frameworkRefs": [],
      "subDomain": "flexible-thinking",
      "universeRefs": [
        "u.executive-function.aivo.flexible-thinking.1.try-second-way"
      ],
      "prerequisites": [
        "aivo.executive-function.K.take-backup-choice"
      ],
      "evidenceStatements": [
        "In a simple bridge or fitting puzzle, inspect an unsuccessful attempt, choose a different material or arrangement after at most one strategy prompt, and test it through building or AAC-directed action."
      ]
    },
    {
      "id": "aivo.executive-function.1.two-folder-sort",
      "title": "Separate work by its next action",
      "description": "I can put a piece where its finished or unfinished status tells me it belongs.",
      "subject": "executive_function",
      "gradeBand": "1",
      "frameworkRefs": [],
      "subDomain": "organization",
      "universeRefs": [
        "u.executive-function.aivo.organization.1.two-folder-sort"
      ],
      "prerequisites": [
        "aivo.executive-function.K.match-the-photo"
      ],
      "evidenceStatements": [
        "Inspect three familiar work pieces, place or direct each into labeled finished/continuing folders, and point or use AAC to explain one placement using an observable completion requirement."
      ]
    },
    {
      "id": "aivo.executive-function.1.two-minute-desk-reset",
      "title": "Reset a workspace with a visible guide",
      "description": "I can use a tidy-up guide to leave my workspace ready for its next job.",
      "subject": "executive_function",
      "gradeBand": "1",
      "frameworkRefs": [],
      "subDomain": "organization",
      "universeRefs": [
        "u.executive-function.aivo.organization.1.two-minute-desk-reset"
      ],
      "prerequisites": [
        "aivo.executive-function.K.match-the-photo"
      ],
      "evidenceStatements": [
        "Follow a picture checklist to clear a used workspace, return tools to labeled places and compare the result with the guide; point/sign/AAC can direct actions, and the routine is untimed rather than limited to two minutes."
      ]
    },
    {
      "id": "aivo.executive-function.1.follow-four-step-plan",
      "title": "Track four actions with a marker",
      "description": "I can move my place marker as I work through a longer picture plan.",
      "subject": "executive_function",
      "gradeBand": "1",
      "frameworkRefs": [],
      "subDomain": "planning",
      "universeRefs": [
        "u.executive-function.aivo.planning.1.follow-four-step-plan"
      ],
      "prerequisites": [
        "aivo.executive-function.K.check-off-each-step"
      ],
      "evidenceStatements": [
        "With a four-picture making or classroom routine, perform or direct each action, move the marker only after completing it, and identify the next step by pointing, sign or AAC."
      ]
    },
    {
      "id": "aivo.executive-function.1.pick-task-materials",
      "title": "Select useful supplies from a mixed set",
      "description": "I can choose the supplies that fit the job instead of taking everything I see.",
      "subject": "executive_function",
      "gradeBand": "1",
      "frameworkRefs": [],
      "subDomain": "planning",
      "universeRefs": [
        "u.executive-function.aivo.planning.1.pick-task-materials"
      ],
      "prerequisites": [
        "aivo.executive-function.K.gather-pictured-materials"
      ],
      "evidenceStatements": [
        "Use a picture plan for a paper construction to select needed tools from useful and irrelevant options, then point or use AAC to identify one item that can stay in the supply box."
      ]
    },
    {
      "id": "aivo.executive-function.1.find-one-error",
      "title": "Use a checklist to locate a mismatch",
      "description": "I can find a part of my work that does not yet fit the check I am using.",
      "subject": "executive_function",
      "gradeBand": "1",
      "frameworkRefs": [],
      "subDomain": "self-monitoring",
      "universeRefs": [
        "u.executive-function.aivo.self-monitoring.1.find-one-error"
      ],
      "prerequisites": [
        "aivo.executive-function.K.two-item-work-check"
      ],
      "evidenceStatements": [
        "Compare a finished pattern, drawing or sentence with a short visible checklist, point to one actual mismatch and repair it or direct the correction through sign/AAC before submitting."
      ]
    },
    {
      "id": "aivo.executive-function.1.midtask-thumb-check",
      "title": "Show whether the plan still fits",
      "description": "I can use a check-in symbol to show whether I am following my plan or need a change.",
      "subject": "executive_function",
      "gradeBand": "1",
      "frameworkRefs": [],
      "subDomain": "self-monitoring",
      "universeRefs": [
        "u.executive-function.aivo.self-monitoring.1.midtask-thumb-check"
      ],
      "prerequisites": [
        "aivo.executive-function.K.check-off-each-step"
      ],
      "evidenceStatements": [
        "At an agreed middle-of-task cue, select an on-plan/help/change symbol, connect it to the current step through pointing or AAC, and either continue or request the indicated adjustment without judging facial expression or mood."
      ]
    },
    {
      "id": "aivo.executive-function.1.ready-checklist-start",
      "title": "Prepare a comfortable working position",
      "description": "I can check my materials and access needs before I take the first work step.",
      "subject": "executive_function",
      "gradeBand": "1",
      "frameworkRefs": [],
      "subDomain": "task-initiation",
      "universeRefs": [
        "u.executive-function.aivo.task-initiation.1.ready-checklist-start"
      ],
      "prerequisites": [
        "aivo.executive-function.K.gather-pictured-materials",
        "aivo.executive-function.K.start-on-signal"
      ],
      "evidenceStatements": [
        "Use a ready checklist to locate directions, materials and a usable working position, then begin the first action through an accessible mode; standing, movement and adaptive seating are valid and no prescribed posture or speed is scored."
      ]
    },
    {
      "id": "aivo.executive-function.1.restart-after-break",
      "title": "Keep a return point for a paused job",
      "description": "I can use my own return cue to find the next part of work after a break.",
      "subject": "executive_function",
      "gradeBand": "1",
      "frameworkRefs": [],
      "subDomain": "task-initiation",
      "universeRefs": [
        "u.executive-function.aivo.task-initiation.1.restart-after-break"
      ],
      "prerequisites": [
        "aivo.executive-function.K.work-until-timer-ends",
        "aivo.executive-function.K.check-off-each-step"
      ],
      "evidenceStatements": [
        "Before a break, leave a marker on the next action; use a learner-chosen timer or visual return cue to locate that action and carry it out or direct it through AAC/sign when ready, recording any agreed adjustment without an adult supplying the next step or a rapid-return deadline."
      ]
    },
    {
      "id": "aivo.executive-function.1.minute-or-ten",
      "title": "Distinguish short and longer activities",
      "description": "I can make a useful guess about whether a familiar activity needs a little time or more time.",
      "subject": "executive_function",
      "gradeBand": "1",
      "frameworkRefs": [],
      "subDomain": "time-awareness",
      "universeRefs": [
        "u.executive-function.aivo.time-awareness.1.minute-or-ten"
      ],
      "prerequisites": [
        "aivo.executive-function.K.work-until-timer-ends"
      ],
      "evidenceStatements": [
        "Compare examples of roughly one-minute and ten-minute familiar activities using observed records, sort two new activity pictures into the closer duration group, and indicate the reason through a picture choice or AAC; the learner is not timed to complete them."
      ]
    },
    {
      "id": "aivo.executive-function.1.sort-day-parts",
      "title": "Place routines within a day",
      "description": "I can connect familiar activities with the part of the day when they happen.",
      "subject": "executive_function",
      "gradeBand": "1",
      "frameworkRefs": [],
      "subDomain": "time-awareness",
      "universeRefs": [
        "u.executive-function.aivo.time-awareness.1.sort-day-parts"
      ],
      "prerequisites": [
        "aivo.executive-function.K.check-whats-next"
      ],
      "evidenceStatements": [
        "Using a stated example schedule that allows different family routines, sort events under morning, afternoon and night and point or use AAC to explain one placement; do not assume all households follow the same schedule."
      ]
    },
    {
      "id": "aivo.executive-function.1.collect-three-items",
      "title": "Keep a small collection list in mind",
      "description": "I can remember a few things to fetch by using a strategy I choose.",
      "subject": "executive_function",
      "gradeBand": "1",
      "frameworkRefs": [],
      "subDomain": "working-memory",
      "universeRefs": [
        "u.executive-function.aivo.working-memory.1.collect-three-items"
      ],
      "prerequisites": [
        "aivo.executive-function.K.two-step-direction",
        "aivo.executive-function.K.copy-short-pattern"
      ],
      "evidenceStatements": [
        "View a three-item list, rehearse with gesture, AAC or an internal picture, then collect or direct collection after the display is covered; compare the result with the original afterward, with no speed scoring."
      ]
    },
    {
      "id": "aivo.executive-function.1.two-steps-no-pictures",
      "title": "Rehearse before a two-action job",
      "description": "I can prepare a reminder of two actions before carrying them out.",
      "subject": "executive_function",
      "gradeBand": "1",
      "frameworkRefs": [],
      "subDomain": "working-memory",
      "universeRefs": [
        "u.executive-function.aivo.working-memory.1.two-steps-no-pictures"
      ],
      "prerequisites": [
        "aivo.executive-function.K.two-step-direction"
      ],
      "evidenceStatements": [
        "Hear, read or receive two accessible actions, rehearse them with gesture, sign, AAC or words, then complete them in order after the task-specific picture prompt is removed; ordinary communication/access supports remain."
      ]
    },
    {
      "id": "aivo.executive-function.2.handle-plan-change",
      "title": "Follow the revised schedule",
      "description": "I can find out what the new plan asks me to do when the day changes.",
      "subject": "executive_function",
      "gradeBand": "2",
      "frameworkRefs": [],
      "subDomain": "flexible-thinking",
      "universeRefs": [
        "u.executive-function.aivo.flexible-thinking.2.handle-plan-change"
      ],
      "prerequisites": [
        "aivo.executive-function.1.follow-changed-rule",
        "aivo.executive-function.K.check-whats-next"
      ],
      "evidenceStatements": [
        "Compare original and updated picture schedules, mark the changed activity, and point, sign or use AAC to show the new next action; allow processing time, a question or a break without grading emotional acceptance."
      ]
    },
    {
      "id": "aivo.executive-function.2.name-two-solutions",
      "title": "Compare more than one possible fix",
      "description": "I can keep another option available before choosing how to solve a small problem.",
      "subject": "executive_function",
      "gradeBand": "2",
      "frameworkRefs": [],
      "subDomain": "flexible-thinking",
      "universeRefs": [
        "u.executive-function.aivo.flexible-thinking.2.name-two-solutions"
      ],
      "prerequisites": [
        "aivo.executive-function.1.try-second-way"
      ],
      "evidenceStatements": [
        "For an accessible classroom problem such as too few building pieces, show two feasible responses through drawings, objects or AAC, choose one and give a task-relevant reason through a supported response mode."
      ]
    },
    {
      "id": "aivo.executive-function.2.check-leaving-list",
      "title": "Catch missing belongings before departure",
      "description": "I can compare what I have packed with the list for where I am going.",
      "subject": "executive_function",
      "gradeBand": "2",
      "frameworkRefs": [],
      "subDomain": "organization",
      "universeRefs": [
        "u.executive-function.aivo.organization.2.check-leaving-list"
      ],
      "prerequisites": [
        "aivo.executive-function.K.pack-by-picture-list"
      ],
      "evidenceStatements": [
        "Use a posted picture/text departure list to inspect a bag, identify a missing or misplaced item through pointing or AAC, and complete or direct correction of the contents with any needed help before the agreed transition."
      ]
    },
    {
      "id": "aivo.executive-function.2.two-sided-folder",
      "title": "Route papers to their next destination",
      "description": "I can use a folder’s labels to keep papers that go home separate from papers that must return.",
      "subject": "executive_function",
      "gradeBand": "2",
      "frameworkRefs": [],
      "subDomain": "organization",
      "universeRefs": [
        "u.executive-function.aivo.organization.2.two-sided-folder"
      ],
      "prerequisites": [
        "aivo.executive-function.1.two-folder-sort"
      ],
      "evidenceStatements": [
        "Given three mock school papers with clear instructions, place each on the keep-home or bring-back side, then match its next action to a symbol or AAC explanation; actual private records are unnecessary."
      ]
    },
    {
      "id": "aivo.executive-function.2.sequence-and-fix-steps",
      "title": "Repair an action order",
      "description": "I can notice when a step comes too early or too late for the job to work.",
      "subject": "executive_function",
      "gradeBand": "2",
      "frameworkRefs": [],
      "subDomain": "planning",
      "universeRefs": [
        "u.executive-function.aivo.planning.2.sequence-and-fix-steps"
      ],
      "prerequisites": [
        "aivo.executive-function.1.follow-four-step-plan"
      ],
      "evidenceStatements": [
        "Arrange familiar-task cards, test the order against what each action needs, and move one deliberately misplaced card; show the reason with objects, pointing, sign or AAC rather than requiring an oral explanation."
      ]
    },
    {
      "id": "aivo.executive-function.2.show-task-goal",
      "title": "Picture what finished will look like",
      "description": "I can choose a clear target that will help me know when my task is done.",
      "subject": "executive_function",
      "gradeBand": "2",
      "frameworkRefs": [],
      "subDomain": "planning",
      "universeRefs": [
        "u.executive-function.aivo.planning.2.show-task-goal"
      ],
      "prerequisites": [
        "aivo.executive-function.K.two-item-work-check",
        "aivo.executive-function.1.pick-task-materials"
      ],
      "evidenceStatements": [
        "Before an accessible making task, select or assemble a goal picture and two required features from symbol choices, then point to the features in the finished work or identify what still needs attention through AAC."
      ]
    },
    {
      "id": "aivo.executive-function.2.rate-and-give-reason",
      "title": "Connect a task rating to an experience",
      "description": "I can give a reason for how manageable a task felt to me.",
      "subject": "executive_function",
      "gradeBand": "2",
      "frameworkRefs": [],
      "subDomain": "self-monitoring",
      "universeRefs": [
        "u.executive-function.aivo.self-monitoring.2.rate-and-give-reason"
      ],
      "prerequisites": [
        "aivo.executive-function.1.midtask-thumb-check"
      ],
      "evidenceStatements": [
        "After a voluntary task, choose easy/okay/hard or equivalent symbols and connect the rating to a concrete feature such as unclear directions or a useful tool; accept the learner’s rating and assess only the reason-to-rating connection."
      ]
    },
    {
      "id": "aivo.executive-function.2.three-point-edit",
      "title": "Check three features of a written message",
      "description": "I can make a short written message easier to read by checking its visible details.",
      "subject": "executive_function",
      "gradeBand": "2",
      "frameworkRefs": [],
      "subDomain": "self-monitoring",
      "universeRefs": [
        "u.executive-function.aivo.self-monitoring.2.three-point-edit"
      ],
      "prerequisites": [
        "aivo.executive-function.1.find-one-error"
      ],
      "evidenceStatements": [
        "On a learner-composed or dictated sentence, use a three-symbol guide for capital start, ending punctuation and word spaces, identify a missing feature, and edit or direct the edit through AAC without assessing handwriting."
      ]
    },
    {
      "id": "aivo.executive-function.2.first-small-step",
      "title": "Make a large-feeling task approachable",
      "description": "I can choose one manageable action that gives me a way into a difficult-looking job.",
      "subject": "executive_function",
      "gradeBand": "2",
      "frameworkRefs": [],
      "subDomain": "task-initiation",
      "universeRefs": [
        "u.executive-function.aivo.task-initiation.2.first-small-step"
      ],
      "prerequisites": [
        "aivo.executive-function.2.show-task-goal",
        "aivo.executive-function.1.ready-checklist-start"
      ],
      "evidenceStatements": [
        "For a task the learner describes as large or a fictional example, choose an achievable first action from an accessible plan, arrange the needed support, and demonstrate or direct that action through pointing, sign or AAC; do not impose the universe’s two-minute limit."
      ]
    },
    {
      "id": "aivo.executive-function.2.start-unprompted",
      "title": "Use the class cue to begin my own work",
      "description": "I can find my first action from the shared directions and my available supports.",
      "subject": "executive_function",
      "gradeBand": "2",
      "frameworkRefs": [],
      "subDomain": "task-initiation",
      "universeRefs": [
        "u.executive-function.aivo.task-initiation.2.start-unprompted"
      ],
      "prerequisites": [
        "aivo.executive-function.1.ready-checklist-start",
        "aivo.executive-function.2.sequence-and-fix-steps"
      ],
      "evidenceStatements": [
        "After accessible shared directions, locate the first action and start it using a learner-controlled cue or checklist rather than an individual adult prompt; clarification and accommodations remain available and elapsed start time is not scored."
      ]
    },
    {
      "id": "aivo.executive-function.2.finish-in-countdown",
      "title": "Use remaining time to adjust a plan",
      "description": "I can check a countdown and decide whether my task needs a different plan.",
      "subject": "executive_function",
      "gradeBand": "2",
      "frameworkRefs": [],
      "subDomain": "time-awareness",
      "universeRefs": [
        "u.executive-function.aivo.time-awareness.2.finish-in-countdown"
      ],
      "prerequisites": [
        "aivo.executive-function.1.minute-or-ten",
        "aivo.executive-function.1.midtask-thumb-check"
      ],
      "evidenceStatements": [
        "During an agreed routine, consult a visible timer midway, compare remaining steps with the indicated time, and select continue, request more time or adjust the plan through AAC/sign/pointing; finishing before zero is not a success criterion."
      ]
    },
    {
      "id": "aivo.executive-function.2.read-time-left",
      "title": "Identify an activity’s remaining interval",
      "description": "I can use a clock or timer display to find how much of an activity’s time is left.",
      "subject": "executive_function",
      "gradeBand": "2",
      "frameworkRefs": [],
      "subDomain": "time-awareness",
      "universeRefs": [
        "u.executive-function.aivo.time-awareness.2.read-time-left"
      ],
      "prerequisites": [
        "aivo.executive-function.1.minute-or-ten"
      ],
      "evidenceStatements": [
        "With an accessible timer showing minutes remaining, select the matching interval; with a start/end picture timeline, show the remaining portion using objects, pointing or AAC without requiring timed completion of the activity."
      ]
    },
    {
      "id": "aivo.executive-function.2.hold-through-distractor",
      "title": "Keep a small target through an interruption",
      "description": "I can bring back a piece of information after doing another brief action.",
      "subject": "executive_function",
      "gradeBand": "2",
      "frameworkRefs": [],
      "subDomain": "working-memory",
      "universeRefs": [
        "u.executive-function.aivo.working-memory.2.hold-through-distractor"
      ],
      "prerequisites": [
        "aivo.executive-function.1.collect-three-items"
      ],
      "evidenceStatements": [
        "Receive one numeral, word or symbol, complete an unrelated untimed sorting action, then select or use the original target correctly; allow an internal or gestural rehearsal strategy and AAC response without replaying the target during the interval."
      ]
    },
    {
      "id": "aivo.executive-function.2.rehearse-three-steps",
      "title": "Choose a reminder for three actions",
      "description": "I can keep a longer instruction usable by rehearsing it in a way that works for me.",
      "subject": "executive_function",
      "gradeBand": "2",
      "frameworkRefs": [],
      "subDomain": "working-memory",
      "universeRefs": [
        "u.executive-function.aivo.working-memory.2.rehearse-three-steps"
      ],
      "prerequisites": [
        "aivo.executive-function.1.two-steps-no-pictures"
      ],
      "evidenceStatements": [
        "After one accessible three-action instruction, choose gesture, finger markers, words or a mental picture for rehearsal, then complete or direct the sequence and check it against the original; access supports do not depend on speech."
      ]
    },
    {
      "id": "aivo.executive-function.3.shift-from-menu",
      "title": "Choose a strategy that changes the attempt",
      "description": "I can stop repeating an unhelpful approach and select a different route.",
      "subject": "executive_function",
      "gradeBand": "3",
      "frameworkRefs": [],
      "subDomain": "flexible-thinking",
      "universeRefs": [
        "u.executive-function.aivo.flexible-thinking.3.shift-from-menu"
      ],
      "prerequisites": [
        "aivo.executive-function.2.name-two-solutions"
      ],
      "evidenceStatements": [
        "With a failed puzzle or work attempt and a strategy menu, identify what was not working, choose a materially different strategy, and test whether the change addresses the obstacle through an accessible response mode."
      ]
    },
    {
      "id": "aivo.executive-function.3.size-the-problem",
      "title": "Match support to a problem’s consequences",
      "description": "I can consider what a problem affects before choosing a safe next action.",
      "subject": "executive_function",
      "gradeBand": "3",
      "frameworkRefs": [],
      "subDomain": "flexible-thinking",
      "universeRefs": [
        "u.executive-function.aivo.flexible-thinking.3.size-the-problem"
      ],
      "prerequisites": [
        "aivo.executive-function.2.name-two-solutions",
        "aivo.executive-function.2.rate-and-give-reason"
      ],
      "evidenceStatements": [
        "Sort fictional problems by concrete urgency or consequences, then choose a proportionate practical response or support request; explain the match without grading the size, validity or visible expression of anyone’s feelings."
      ]
    },
    {
      "id": "aivo.executive-function.3.find-any-paper-fast",
      "title": "Retrieve work through a filing system",
      "description": "I can use a label and location to find a requested paper reliably.",
      "subject": "executive_function",
      "gradeBand": "3",
      "frameworkRefs": [],
      "subDomain": "organization",
      "universeRefs": [
        "u.executive-function.aivo.organization.3.find-any-paper-fast"
      ],
      "prerequisites": [
        "aivo.executive-function.2.two-sided-folder",
        "aivo.executive-function.1.two-folder-sort"
      ],
      "evidenceStatements": [
        "Maintain a labeled folder/binder system, retrieve three requested mock papers by using its organization, and return each correctly; observe retrieval barriers for improvement without a one-minute deadline."
      ]
    },
    // Deliberate entry point: this opens assignment capture and retrieval. Accessible notices and a recording method are provided; mastery of a bag-packing routine is not required.
    {
      "id": "aivo.executive-function.3.one-place-for-assignments",
      "title": "Capture assignments in one agreed location",
      "description": "I can keep new work instructions where I will know to look for them.",
      "subject": "executive_function",
      "gradeBand": "3",
      "frameworkRefs": [],
      "subDomain": "organization",
      "universeRefs": [
        "u.executive-function.aivo.organization.3.one-place-for-assignments"
      ],
      "prerequisites": [],
      "evidenceStatements": [
        "As each of three accessible assignment notices is received, record or direct recording of its task and needed date in one chosen planner, sheet or device; use pauses/replay as needed, then retrieve each record and correct an omitted detail."
      ],
      "entryPoint": true
    },
    {
      "id": "aivo.executive-function.3.mark-steps-done",
      "title": "Make remaining work visible",
      "description": "I can use my plan to distinguish completed actions from work that still needs attention.",
      "subject": "executive_function",
      "gradeBand": "3",
      "frameworkRefs": [],
      "subDomain": "planning",
      "universeRefs": [
        "u.executive-function.aivo.planning.3.mark-steps-done"
      ],
      "prerequisites": [
        "aivo.executive-function.1.follow-four-step-plan",
        "aivo.executive-function.2.sequence-and-fix-steps"
      ],
      "evidenceStatements": [
        "During a written or symbol-supported plan, mark completed actions accurately and identify the next unfinished action after an interruption; correct a prematurely checked item through text, sign or AAC."
      ]
    },
    {
      "id": "aivo.executive-function.3.split-into-steps",
      "title": "Break a one-day assignment into usable actions",
      "description": "I can turn a finished-work goal into a few actions I can begin and check.",
      "subject": "executive_function",
      "gradeBand": "3",
      "frameworkRefs": [],
      "subDomain": "planning",
      "universeRefs": [
        "u.executive-function.aivo.planning.3.split-into-steps"
      ],
      "prerequisites": [
        "aivo.executive-function.2.show-task-goal",
        "aivo.executive-function.2.sequence-and-fix-steps"
      ],
      "evidenceStatements": [
        "Given a one-day assignment and planning template, create two or three concrete steps in a workable order, identify the first action and show how the final step meets the goal."
      ]
    },
    {
      "id": "aivo.executive-function.3.catch-errors-live",
      "title": "Check work before the end",
      "description": "I can notice a mismatch while I am working and correct it before building on it.",
      "subject": "executive_function",
      "gradeBand": "3",
      "frameworkRefs": [],
      "subDomain": "self-monitoring",
      "universeRefs": [
        "u.executive-function.aivo.self-monitoring.3.catch-errors-live"
      ],
      "prerequisites": [
        "aivo.executive-function.1.find-one-error",
        "aivo.executive-function.3.mark-steps-done"
      ],
      "evidenceStatements": [
        "During a multi-step pattern or written task, use a brief check after a completed part, identify an actual error, correct it, and mark where the correction changed the next action; no speed criterion applies."
      ]
    },
    {
      "id": "aivo.executive-function.3.rubric-before-submit",
      "title": "Use criteria to choose a final improvement",
      "description": "I can find one change that brings my work closer to the stated expectations.",
      "subject": "executive_function",
      "gradeBand": "3",
      "frameworkRefs": [],
      "subDomain": "self-monitoring",
      "universeRefs": [
        "u.executive-function.aivo.self-monitoring.3.rubric-before-submit"
      ],
      "prerequisites": [
        "aivo.executive-function.1.find-one-error",
        "aivo.executive-function.2.show-task-goal"
      ],
      "evidenceStatements": [
        "Compare a draft or build with an accessible three-criterion rubric, link each judgment to visible evidence, and repair one supported gap rather than changing a part solely to satisfy an adult preference."
      ]
    },
    {
      "id": "aivo.executive-function.3.pick-start-strategy",
      "title": "Identify an obstacle to getting underway",
      "description": "I can choose a starting support that fits what is making the task difficult.",
      "subject": "executive_function",
      "gradeBand": "3",
      "frameworkRefs": [],
      "subDomain": "task-initiation",
      "universeRefs": [
        "u.executive-function.aivo.task-initiation.3.pick-start-strategy"
      ],
      "prerequisites": [
        "aivo.executive-function.2.first-small-step"
      ],
      "evidenceStatements": [
        "For a voluntary or fictional stalled task, identify a concrete barrier such as missing directions or too many steps, select a matching strategy from a menu, and demonstrate its first action without treating delay as laziness."
      ]
    },
    {
      "id": "aivo.executive-function.3.self-start-routine",
      "title": "Use a start card as my own cue",
      "description": "I can prepare the task and begin its first action with a routine I can follow myself.",
      "subject": "executive_function",
      "gradeBand": "3",
      "frameworkRefs": [],
      "subDomain": "task-initiation",
      "universeRefs": [
        "u.executive-function.aivo.task-initiation.3.self-start-routine"
      ],
      "prerequisites": [
        "aivo.executive-function.1.ready-checklist-start",
        "aivo.executive-function.2.start-unprompted"
      ],
      "evidenceStatements": [
        "Use an accessible start card to inspect directions, obtain materials, confirm access needs and begin step one without an adult supplying the sequence; request clarification if the card is insufficient."
      ]
    },
    {
      "id": "aivo.executive-function.3.estimate-then-time",
      "title": "Compare a duration guess with an observation",
      "description": "I can learn from the difference between the time I expected and the time a task took.",
      "subject": "executive_function",
      "gradeBand": "3",
      "frameworkRefs": [],
      "subDomain": "time-awareness",
      "universeRefs": [
        "u.executive-function.aivo.time-awareness.3.estimate-then-time"
      ],
      "prerequisites": [
        "aivo.executive-function.1.minute-or-ten",
        "aivo.executive-function.2.read-time-left"
      ],
      "evidenceStatements": [
        "Estimate a familiar task’s duration, use an accessible timer to record its actual duration at the learner’s own pace, then compare the values and identify a reason for revising the next estimate."
      ]
    },
    {
      "id": "aivo.executive-function.3.self-timed-chunks",
      "title": "Choose manageable work and break periods",
      "description": "I can use a timer to support a work-and-rest plan that I can adjust.",
      "subject": "executive_function",
      "gradeBand": "3",
      "frameworkRefs": [],
      "subDomain": "time-awareness",
      "universeRefs": [
        "u.executive-function.aivo.time-awareness.3.self-timed-chunks"
      ],
      "prerequisites": [
        "aivo.executive-function.2.finish-in-countdown",
        "aivo.executive-function.1.restart-after-break"
      ],
      "evidenceStatements": [
        "Divide a task into learner-agreed work portions with breaks, operate the chosen timer and return marker, and adjust a portion when needed; neither continuous attention nor completion speed is scored."
      ]
    },
    // External task knowledge: ccss-math.2.OA.B.2 in ccss-math-1-8 supplies already-learned addition/subtraction within 20; the local prerequisite tracks retention, not arithmetic instruction. No speed condition transfers into this assessment.
    {
      "id": "aivo.executive-function.3.hold-interim-result",
      "title": "Carry an intermediate result into a second step",
      "description": "I can keep a small calculation’s first result available while I work out what comes next.",
      "subject": "executive_function",
      "gradeBand": "3",
      "frameworkRefs": [],
      "subDomain": "working-memory",
      "universeRefs": [
        "u.executive-function.aivo.working-memory.3.hold-interim-result"
      ],
      "prerequisites": [
        "aivo.executive-function.2.hold-through-distractor"
      ],
      "evidenceStatements": [
        "In a two-operation problem with numbers within 20, obtain the first result, retain it with a chosen mental or gestural strategy, and use it correctly in the second step before checking against written work; respond through AAC or another accessible mode."
      ]
    },
    {
      "id": "aivo.executive-function.3.write-it-down",
      "title": "Make directions available outside memory",
      "description": "I can leave myself a clear record when a job has more steps than I want to hold in mind.",
      "subject": "executive_function",
      "gradeBand": "3",
      "frameworkRefs": [],
      "subDomain": "working-memory",
      "universeRefs": [
        "u.executive-function.aivo.working-memory.3.write-it-down"
      ],
      "prerequisites": [
        "aivo.executive-function.3.one-place-for-assignments"
      ],
      "evidenceStatements": [
        "Convert a supplied multi-step direction into a brief written, symbol, voice-note or AAC record, use it to complete the actions, and check that no required step was lost."
      ]
    },
    {
      "id": "aivo.executive-function.4.adjust-group-change",
      "title": "Replan a contribution after a group change",
      "description": "I can find a useful role when a group’s original arrangement changes.",
      "subject": "executive_function",
      "gradeBand": "4",
      "frameworkRefs": [],
      "subDomain": "flexible-thinking",
      "universeRefs": [
        "u.executive-function.aivo.flexible-thinking.4.adjust-group-change"
      ],
      "prerequisites": [
        "aivo.executive-function.2.handle-plan-change",
        "aivo.executive-function.3.shift-from-menu"
      ],
      "evidenceStatements": [
        "In a group-task simulation with an absent partner or revised topic, identify the effect on the current plan, agree on a changed contribution and carry out its next step without requiring cheerful acceptance."
      ]
    },
    {
      "id": "aivo.executive-function.4.brainstorm-alternatives",
      "title": "Keep several ideas available",
      "description": "I can produce different possible approaches before deciding which one deserves a trial.",
      "subject": "executive_function",
      "gradeBand": "4",
      "frameworkRefs": [],
      "subDomain": "flexible-thinking",
      "universeRefs": [
        "u.executive-function.aivo.flexible-thinking.4.brainstorm-alternatives"
      ],
      "prerequisites": [
        "aivo.executive-function.2.name-two-solutions",
        "aivo.executive-function.3.shift-from-menu"
      ],
      "evidenceStatements": [
        "Generate at least three distinct responses to a design or classroom problem, retain an unusual but safe idea for consideration, and compare options against a task criterion; brainstorming is untimed."
      ]
    },
    {
      "id": "aivo.executive-function.4.name-files-on-save",
      "title": "Leave a digital file easy to recognize",
      "description": "I can give my saved work a name and location that will help me find it again.",
      "subject": "executive_function",
      "gradeBand": "4",
      "frameworkRefs": [],
      "subDomain": "organization",
      "universeRefs": [
        "u.executive-function.aivo.organization.4.name-files-on-save"
      ],
      "prerequisites": [
        "aivo.executive-function.3.find-any-paper-fast"
      ],
      "evidenceStatements": [
        "Save a mock school document under a descriptive name in the appropriate folder, retrieve it by its name/location, and distinguish it from a similarly named file; use accessible file controls as needed."
      ]
    },
    {
      "id": "aivo.executive-function.4.weekly-bag-cleanout",
      "title": "Keep useful materials without carrying everything",
      "description": "I can decide what needs to stay, move to storage, or leave my work bag.",
      "subject": "executive_function",
      "gradeBand": "4",
      "frameworkRefs": [],
      "subDomain": "organization",
      "universeRefs": [
        "u.executive-function.aivo.organization.4.weekly-bag-cleanout"
      ],
      "prerequisites": [
        "aivo.executive-function.2.check-leaving-list",
        "aivo.executive-function.3.find-any-paper-fast"
      ],
      "evidenceStatements": [
        "Carry out two consecutive weekly bag/binder reviews, sorting learner-selected or dummy papers into current-use, filing and safe-disposal groups, preserving items needed later and resetting the agreed organization; a compressed two-date simulation rehearses the routine but does not establish weekly maintenance."
      ]
    },
    {
      "id": "aivo.executive-function.4.plan-two-day-task",
      "title": "Match a two-day plan to needed supplies",
      "description": "I can connect each action in a longer assignment to the resources it will need.",
      "subject": "executive_function",
      "gradeBand": "4",
      "frameworkRefs": [],
      "subDomain": "planning",
      "universeRefs": [
        "u.executive-function.aivo.planning.4.plan-two-day-task"
      ],
      "prerequisites": [
        "aivo.executive-function.3.split-into-steps",
        "aivo.executive-function.1.pick-task-materials"
      ],
      "evidenceStatements": [
        "Plan a two-day task with ordered actions and materials for each, identify a missing resource before its step, and revise the plan or request help so the sequence remains feasible."
      ]
    },
    {
      "id": "aivo.executive-function.4.sort-first-vs-anytime",
      "title": "Distinguish dependencies from flexible choices",
      "description": "I can notice which actions must happen before others can work.",
      "subject": "executive_function",
      "gradeBand": "4",
      "frameworkRefs": [],
      "subDomain": "planning",
      "universeRefs": [
        "u.executive-function.aivo.planning.4.sort-first-vs-anytime"
      ],
      "prerequisites": [
        "aivo.executive-function.2.sequence-and-fix-steps",
        "aivo.executive-function.3.split-into-steps"
      ],
      "evidenceStatements": [
        "For a project step set, separate genuine prerequisites from actions that can occur in different orders, support one dependency with a concrete reason, and assemble a valid sequence."
      ]
    },
    {
      "id": "aivo.executive-function.4.catch-own-drift",
      "title": "Use a noticing cue to reconnect with work",
      "description": "I can recognize when I have lost my place and choose how to return or ask for a break.",
      "subject": "executive_function",
      "gradeBand": "4",
      "frameworkRefs": [],
      "subDomain": "self-monitoring",
      "universeRefs": [
        "u.executive-function.aivo.self-monitoring.4.catch-own-drift"
      ],
      "prerequisites": [
        "aivo.executive-function.1.midtask-thumb-check",
        "aivo.executive-function.3.self-timed-chunks"
      ],
      "evidenceStatements": [
        "During a voluntary work period, use a learner-chosen check-in to mark where attention or place was lost, then resume from a marker or request a break/support; record the strategy without a return-time limit or a compliance tally."
      ]
    },
    {
      "id": "aivo.executive-function.4.chart-own-progress",
      "title": "Read a record of progress",
      "description": "I can use a chart to see what is changing in work toward my goal.",
      "subject": "executive_function",
      "gradeBand": "4",
      "frameworkRefs": [],
      "subDomain": "self-monitoring",
      "universeRefs": [
        "u.executive-function.aivo.self-monitoring.4.chart-own-progress"
      ],
      "prerequisites": [
        "aivo.executive-function.2.rate-and-give-reason",
        "aivo.executive-function.3.mark-steps-done"
      ],
      "evidenceStatements": [
        "Enter observable progress toward a chosen goal across several sessions, describe an increase, plateau or variation using the plotted evidence, and identify a next question without judging the learner by output quantity alone."
      ]
    },
    {
      "id": "aivo.executive-function.4.alarm-starts-homework",
      "title": "Set a cue for a planned work session",
      "description": "I can arrange a reminder that helps me begin the task I have planned.",
      "subject": "executive_function",
      "gradeBand": "4",
      "frameworkRefs": [],
      "subDomain": "task-initiation",
      "universeRefs": [
        "u.executive-function.aivo.task-initiation.4.alarm-starts-homework"
      ],
      "prerequisites": [
        "aivo.executive-function.3.self-start-routine",
        "aivo.executive-function.3.estimate-then-time"
      ],
      "evidenceStatements": [
        "Choose a feasible homework/practice start time, set an accessible reminder, and use it to begin the first agreed action with needed supports; when a barrier requires an adjustment, record the revised plan and subsequent start instead of scoring punctuality to the second."
      ]
    },
    {
      "id": "aivo.executive-function.4.leave-preferred-activity",
      "title": "Prepare for a transition from an engaging activity",
      "description": "I can use a planned stopping point to make the next activity easier to begin.",
      "subject": "executive_function",
      "gradeBand": "4",
      "frameworkRefs": [],
      "subDomain": "task-initiation",
      "universeRefs": [
        "u.executive-function.aivo.task-initiation.4.leave-preferred-activity"
      ],
      "prerequisites": [
        "aivo.executive-function.1.restart-after-break",
        "aivo.executive-function.4.alarm-starts-homework"
      ],
      "evidenceStatements": [
        "Before an engaging activity, agree on a stopping marker and accessible transition cue; use the cue to preserve the current place, arrange any needed adjustment, and begin the agreed next task action without a two-minute limit or forced withdrawal of support."
      ]
    },
    {
      "id": "aivo.executive-function.4.budget-the-afternoon",
      "title": "Check whether an afternoon plan fits",
      "description": "I can compare my planned activities with the time and recovery space I have.",
      "subject": "executive_function",
      "gradeBand": "4",
      "frameworkRefs": [],
      "subDomain": "time-awareness",
      "universeRefs": [
        "u.executive-function.aivo.time-awareness.4.budget-the-afternoon"
      ],
      "prerequisites": [
        "aivo.executive-function.3.estimate-then-time",
        "aivo.executive-function.4.plan-two-day-task"
      ],
      "evidenceStatements": [
        "Use rough duration estimates to arrange an afternoon’s tasks, transitions and breaks, identify an overfull plan, and revise it by rescheduling or seeking support rather than assuming faster work will solve the conflict."
      ]
    },
    {
      "id": "aivo.executive-function.4.self-cued-wrapup",
      "title": "Plan an orderly stopping routine",
      "description": "I can give myself a cue early enough to save, put away, or record what comes next.",
      "subject": "executive_function",
      "gradeBand": "4",
      "frameworkRefs": [],
      "subDomain": "time-awareness",
      "universeRefs": [
        "u.executive-function.aivo.time-awareness.4.self-cued-wrapup"
      ],
      "prerequisites": [
        "aivo.executive-function.4.alarm-starts-homework",
        "aivo.executive-function.4.leave-preferred-activity"
      ],
      "evidenceStatements": [
        "Set a reminder for an agreed wrap-up interval such as five minutes before an activity ends, then save work, leave a next-step note and organize materials; use the interval as a planning aid and request more time where needed."
      ]
    },
    {
      "id": "aivo.executive-function.4.note-spoken-steps",
      "title": "Capture instructions as usable notes",
      "description": "I can keep a short record of each required action while receiving directions.",
      "subject": "executive_function",
      "gradeBand": "4",
      "frameworkRefs": [],
      "subDomain": "working-memory",
      "universeRefs": [
        "u.executive-function.aivo.working-memory.4.note-spoken-steps"
      ],
      "prerequisites": [
        "aivo.executive-function.3.write-it-down"
      ],
      "evidenceStatements": [
        "During accessible spoken, signed or text instructions, produce brief notes or symbols that retain every required action, compare them with the original for omissions, and use the notes to begin; pausing or replay is permitted."
      ]
    },
    {
      "id": "aivo.executive-function.4.paraphrase-to-confirm",
      "title": "Check that my understanding matches the direction",
      "description": "I can put an instruction into my own form and check that I have kept its meaning.",
      "subject": "executive_function",
      "gradeBand": "4",
      "frameworkRefs": [],
      "subDomain": "working-memory",
      "universeRefs": [
        "u.executive-function.aivo.working-memory.4.paraphrase-to-confirm"
      ],
      "prerequisites": [
        "aivo.executive-function.3.write-it-down"
      ],
      "evidenceStatements": [
        "After a two-sentence instruction, restate its required actions through text, sign, AAC or a diagram, ask for confirmation or clarification, and revise any mismatched detail before beginning."
      ]
    },
    {
      "id": "aivo.executive-function.5.restate-other-view",
      "title": "Check another viewpoint before replying",
      "description": "I can make room for a position I do not share by first representing it accurately.",
      "subject": "executive_function",
      "gradeBand": "5",
      "frameworkRefs": [],
      "subDomain": "flexible-thinking",
      "universeRefs": [
        "u.executive-function.aivo.flexible-thinking.5.restate-other-view"
      ],
      "prerequisites": [
        "aivo.executive-function.4.paraphrase-to-confirm",
        "aivo.executive-function.4.adjust-group-change"
      ],
      "evidenceStatements": [
        "In a fictional disagreement, restate the other person’s main point with its reason, invite a correction, and only then offer a reply; use text, sign, AAC or speech without requiring agreement."
      ]
    },
    {
      "id": "aivo.executive-function.5.revise-mid-task",
      "title": "Change course when the evidence changes",
      "description": "I can use new information to correct an approach that no longer fits the task.",
      "subject": "executive_function",
      "gradeBand": "5",
      "frameworkRefs": [],
      "subDomain": "flexible-thinking",
      "universeRefs": [
        "u.executive-function.aivo.flexible-thinking.5.revise-mid-task"
      ],
      "prerequisites": [
        "aivo.executive-function.3.shift-from-menu",
        "aivo.executive-function.3.catch-errors-live"
      ],
      "evidenceStatements": [
        "During a partially completed task, inspect new information that contradicts an assumption, identify the affected step and revise the approach before proceeding; show the link between the evidence and the change."
      ]
    },
    {
      "id": "aivo.executive-function.5.set-up-unit-system",
      "title": "Create places for a new unit’s materials",
      "description": "I can give a new topic’s notes and work a structure I can keep using.",
      "subject": "executive_function",
      "gradeBand": "5",
      "frameworkRefs": [],
      "subDomain": "organization",
      "universeRefs": [
        "u.executive-function.aivo.organization.5.set-up-unit-system"
      ],
      "prerequisites": [
        "aivo.executive-function.3.find-any-paper-fast"
      ],
      "evidenceStatements": [
        "From the start through the end of a short unit, establish labeled paper or digital sections, file new materials across its sessions, and retrieve requested examples while checking that new material has a suitable place; a compressed file-sorting exercise is rehearsal rather than evidence of maintenance through the unit."
      ]
    },
    {
      "id": "aivo.executive-function.5.track-borrowed-items",
      "title": "Keep a record of what must return",
      "description": "I can know where a borrowed item is and what I need to do to return it.",
      "subject": "executive_function",
      "gradeBand": "5",
      "frameworkRefs": [],
      "subDomain": "organization",
      "universeRefs": [
        "u.executive-function.aivo.organization.5.track-borrowed-items"
      ],
      "prerequisites": [
        "aivo.executive-function.3.one-place-for-assignments",
        "aivo.executive-function.2.check-leaving-list"
      ],
      "evidenceStatements": [
        "Record mock borrowed materials with current location, return condition/date and a reminder, then update the record after a simulated return and identify an overdue or missing item without using private account data."
      ]
    },
    {
      "id": "aivo.executive-function.5.backward-plan-week",
      "title": "Work backward from a project endpoint",
      "description": "I can place useful milestones before a due date while leaving room for the work between them.",
      "subject": "executive_function",
      "gradeBand": "5",
      "frameworkRefs": [],
      "subDomain": "planning",
      "universeRefs": [
        "u.executive-function.aivo.planning.5.backward-plan-week"
      ],
      "prerequisites": [
        "aivo.executive-function.4.plan-two-day-task",
        "aivo.executive-function.4.sort-first-vs-anytime"
      ],
      "evidenceStatements": [
        "Given a week-long project and a calendar of available days, work backward to place daily milestones on the provided template, respect prerequisite steps, and identify a point where the plan needs adjustment or help."
      ]
    },
    {
      "id": "aivo.executive-function.5.estimate-step-needs",
      "title": "Budget resources for each action",
      "description": "I can make a realistic guess about the time and materials each part of a project needs.",
      "subject": "executive_function",
      "gradeBand": "5",
      "frameworkRefs": [],
      "subDomain": "planning",
      "universeRefs": [
        "u.executive-function.aivo.planning.5.estimate-step-needs"
      ],
      "prerequisites": [
        "aivo.executive-function.3.estimate-then-time",
        "aivo.executive-function.4.plan-two-day-task"
      ],
      "evidenceStatements": [
        "For a planned project, estimate duration and materials for each step, mark an uncertain estimate, and revise a resource mismatch after checking a small trial or supplied prior record."
      ]
    },
    {
      "id": "aivo.executive-function.5.check-own-patterns",
      "title": "Build a checklist from recurring errors",
      "description": "I can use my earlier mistakes to choose what to inspect in my next piece of work.",
      "subject": "executive_function",
      "gradeBand": "5",
      "frameworkRefs": [],
      "subDomain": "self-monitoring",
      "universeRefs": [
        "u.executive-function.aivo.self-monitoring.5.check-own-patterns"
      ],
      "prerequisites": [
        "aivo.executive-function.3.rubric-before-submit",
        "aivo.executive-function.3.catch-errors-live"
      ],
      "evidenceStatements": [
        "Examine two prior work samples or a supplied error set, identify a recurring error type, create a personal accessible check, and apply it to a new draft with a recorded correction."
      ]
    },
    {
      "id": "aivo.executive-function.5.predict-then-compare",
      "title": "Compare a self-rating with feedback",
      "description": "I can use a difference between my prediction and a result to understand my work better.",
      "subject": "executive_function",
      "gradeBand": "5",
      "frameworkRefs": [],
      "subDomain": "self-monitoring",
      "universeRefs": [
        "u.executive-function.aivo.self-monitoring.5.predict-then-compare"
      ],
      "prerequisites": [
        "aivo.executive-function.3.rubric-before-submit",
        "aivo.executive-function.4.chart-own-progress"
      ],
      "evidenceStatements": [
        "Predict a practice task’s result against an accessible rubric, compare the prediction with criterion-based feedback, and identify evidence for an accurate judgment and a mismatch without treating confidence as a character trait."
      ]
    },
    {
      "id": "aivo.executive-function.5.beat-the-blank-page",
      "title": "Create a workable first attempt",
      "description": "I can put something usable on the page when an open-ended task feels hard to enter.",
      "subject": "executive_function",
      "gradeBand": "5",
      "frameworkRefs": [],
      "subDomain": "task-initiation",
      "universeRefs": [
        "u.executive-function.aivo.task-initiation.5.beat-the-blank-page"
      ],
      "prerequisites": [
        "aivo.executive-function.3.pick-start-strategy",
        "aivo.executive-function.3.split-into-steps"
      ],
      "evidenceStatements": [
        "For an open-ended prompt, choose a starting device such as a sketch, phrase, question or AAC-composed idea, produce a first usable element and identify its next development; no five-minute start deadline applies."
      ]
    },
    {
      "id": "aivo.executive-function.5.hard-part-first",
      "title": "Make a deliberate start on a demanding part",
      "description": "I can choose a manageable piece of difficult work and arrange support for attempting it.",
      "subject": "executive_function",
      "gradeBand": "5",
      "frameworkRefs": [],
      "subDomain": "task-initiation",
      "universeRefs": [
        "u.executive-function.aivo.task-initiation.5.hard-part-first"
      ],
      "prerequisites": [
        "aivo.executive-function.2.first-small-step",
        "aivo.executive-function.3.self-timed-chunks"
      ],
      "evidenceStatements": [
        "Identify a demanding portion of a task, choose a feasible initial substep and support, and trial it in a learner-agreed work period with breaks; compare the strategy with a different starting order without imposing a ten-minute endurance requirement."
      ]
    },
    {
      "id": "aivo.executive-function.5.alarms-for-transitions",
      "title": "Set reminders that allow travel and preparation",
      "description": "I can give myself enough notice to move between planned activities.",
      "subject": "executive_function",
      "gradeBand": "5",
      "frameworkRefs": [],
      "subDomain": "time-awareness",
      "universeRefs": [
        "u.executive-function.aivo.time-awareness.5.alarms-for-transitions"
      ],
      "prerequisites": [
        "aivo.executive-function.4.alarm-starts-homework",
        "aivo.executive-function.4.self-cued-wrapup"
      ],
      "evidenceStatements": [
        "Using a supplied daily schedule, set accessible reminders that account for pack-up and travel, rehearse a transition and adjust a reminder that leaves insufficient time; needed assistance and flexible access arrangements remain available."
      ]
    },
    {
      "id": "aivo.executive-function.5.calibrate-estimates",
      "title": "Improve duration estimates with a record",
      "description": "I can let earlier observations make my next time estimate more useful.",
      "subject": "executive_function",
      "gradeBand": "5",
      "frameworkRefs": [],
      "subDomain": "time-awareness",
      "universeRefs": [
        "u.executive-function.aivo.time-awareness.5.calibrate-estimates"
      ],
      "prerequisites": [
        "aivo.executive-function.3.estimate-then-time",
        "aivo.executive-function.5.estimate-step-needs"
      ],
      "evidenceStatements": [
        "Record expected and observed durations for several untimed tasks across a week, identify a recurring under- or overestimate and revise the next week’s estimates using the size or pattern of the differences."
      ]
    },
    {
      "id": "aivo.executive-function.5.speed-note-system",
      "title": "Create a compact instruction record",
      "description": "I can use a few meaningful marks to capture directions without losing an action.",
      "subject": "executive_function",
      "gradeBand": "5",
      "frameworkRefs": [],
      "subDomain": "working-memory",
      "universeRefs": [
        "u.executive-function.aivo.working-memory.5.speed-note-system"
      ],
      "prerequisites": [
        "aivo.executive-function.4.note-spoken-steps",
        "aivo.executive-function.4.paraphrase-to-confirm"
      ],
      "evidenceStatements": [
        "Develop an abbreviation or symbol key, use it to record a supplied instruction sequence, then reconstruct every required action and revise an ambiguous mark; presentation may be paused and note-taking speed is not scored."
      ]
    },
    {
      "id": "aivo.executive-function.5.track-two-streams",
      "title": "Keep two kinds of task information distinct",
      "description": "I can maintain separate records when a task asks me to follow two things.",
      "subject": "executive_function",
      "gradeBand": "5",
      "frameworkRefs": [],
      "subDomain": "working-memory",
      "universeRefs": [
        "u.executive-function.aivo.working-memory.5.track-two-streams"
      ],
      "prerequisites": [
        "aivo.executive-function.3.write-it-down",
        "aivo.executive-function.3.mark-steps-done"
      ],
      "evidenceStatements": [
        "In an accessible turn-taking game, maintain score and turn order using a chosen tracker, update the correct record after each event, and resolve a deliberately introduced mismatch without requiring unsupported mental juggling."
      ]
    },
    {
      "id": "aivo.executive-function.6.failure-as-data",
      "title": "Turn an unsuccessful attempt into a next test",
      "description": "I can use what happened to make my next attempt more informative.",
      "subject": "executive_function",
      "gradeBand": "6",
      "frameworkRefs": [],
      "subDomain": "flexible-thinking",
      "universeRefs": [
        "u.executive-function.aivo.flexible-thinking.6.failure-as-data"
      ],
      "prerequisites": [
        "aivo.executive-function.5.revise-mid-task",
        "aivo.executive-function.5.check-own-patterns"
      ],
      "evidenceStatements": [
        "Review an unsuccessful attempt, distinguish its observed outcome from a global judgment about ability, change one relevant feature and carry out the next trial, then connect the new result to the question that prompted the change."
      ]
    },
    {
      "id": "aivo.executive-function.6.reset-between-task-types",
      "title": "Prepare for a different kind of work",
      "description": "I can choose a reset that helps me shift between tasks with different demands.",
      "subject": "executive_function",
      "gradeBand": "6",
      "frameworkRefs": [],
      "subDomain": "flexible-thinking",
      "universeRefs": [
        "u.executive-function.aivo.flexible-thinking.6.reset-between-task-types"
      ],
      "prerequisites": [
        "aivo.executive-function.2.handle-plan-change",
        "aivo.executive-function.4.leave-preferred-activity"
      ],
      "evidenceStatements": [
        "Move from a numerical task to a composition task using a self-chosen reset, identify the materials and goal that change, arrange any needed access adjustment, and begin the agreed new task action; no transition-speed criterion applies."
      ]
    },
    {
      "id": "aivo.executive-function.6.digital-class-folders",
      "title": "Keep digital material sorted by course",
      "description": "I can make each course’s files easy to store and retrieve as new work arrives.",
      "subject": "executive_function",
      "gradeBand": "6",
      "frameworkRefs": [],
      "subDomain": "organization",
      "universeRefs": [
        "u.executive-function.aivo.organization.6.digital-class-folders"
      ],
      "prerequisites": [
        "aivo.executive-function.4.name-files-on-save",
        "aivo.executive-function.5.set-up-unit-system"
      ],
      "evidenceStatements": [
        "Create a folder structure for several courses, file incoming mock downloads by course and purpose, use a weekly cue for two successive cleanup reviews without deleting needed versions, and retrieve two specified files; compressed dated scenarios rehearse the procedure without proving weekly maintenance."
      ]
    },
    {
      "id": "aivo.executive-function.6.own-multiclass-system",
      "title": "Coordinate materials across learning spaces",
      "description": "I can choose a system that helps the right materials reach the right class.",
      "subject": "executive_function",
      "gradeBand": "6",
      "frameworkRefs": [],
      "subDomain": "organization",
      "universeRefs": [
        "u.executive-function.aivo.organization.6.own-multiclass-system"
      ],
      "prerequisites": [
        "aivo.executive-function.5.set-up-unit-system",
        "aivo.executive-function.5.track-borrowed-items"
      ],
      "evidenceStatements": [
        "Design a locker, bag, label or device system for several classes, trial it across a schedule, and revise an observed missed-material problem while retaining the learner’s chosen accessible cues."
      ]
    },
    {
      "id": "aivo.executive-function.6.map-weekly-milestones",
      "title": "Plan a project over several weeks",
      "description": "I can give an extended project checkpoints that make its progress visible.",
      "subject": "executive_function",
      "gradeBand": "6",
      "frameworkRefs": [],
      "subDomain": "planning",
      "universeRefs": [
        "u.executive-function.aivo.planning.6.map-weekly-milestones"
      ],
      "prerequisites": [
        "aivo.executive-function.5.backward-plan-week",
        "aivo.executive-function.5.estimate-step-needs"
      ],
      "evidenceStatements": [
        "Use a project-map template to assign weekly milestones to a multi-week task, align each with a required output and resource, and mark a checkpoint where delays can be detected."
      ]
    },
    {
      "id": "aivo.executive-function.6.one-planner-all-classes",
      "title": "Bring course obligations into one view",
      "description": "I can keep track of work from different classes without having to remember separate lists.",
      "subject": "executive_function",
      "gradeBand": "6",
      "frameworkRefs": [],
      "subDomain": "planning",
      "universeRefs": [
        "u.executive-function.aivo.planning.6.one-planner-all-classes"
      ],
      "prerequisites": [
        "aivo.executive-function.3.one-place-for-assignments",
        "aivo.executive-function.6.own-multiclass-system"
      ],
      "evidenceStatements": [
        "As accessible notices arrive from several mock classes, capture their tasks and due dates in one planner using pauses or replay as needed, compare the record with the source notices, and correct a missing or conflicting detail before planning work."
      ]
    },
    {
      "id": "aivo.executive-function.6.checkpoint-verify",
      "title": "Verify direction during extended work",
      "description": "I can stop at useful points to check whether my work still answers the instructions.",
      "subject": "executive_function",
      "gradeBand": "6",
      "frameworkRefs": [],
      "subDomain": "self-monitoring",
      "universeRefs": [
        "u.executive-function.aivo.self-monitoring.6.checkpoint-verify"
      ],
      "prerequisites": [
        "aivo.executive-function.3.catch-errors-live",
        "aivo.executive-function.6.map-weekly-milestones"
      ],
      "evidenceStatements": [
        "Choose checkpoints in a long task, compare the current output with its requirements at each, and document a justified correction or a reason to continue rather than merely marking a box."
      ]
    },
    {
      "id": "aivo.executive-function.6.weekly-works-log",
      "title": "Use a weekly review to change one strategy",
      "description": "I can identify which part of my approach deserves another trial and which needs adjustment.",
      "subject": "executive_function",
      "gradeBand": "6",
      "frameworkRefs": [],
      "subDomain": "self-monitoring",
      "universeRefs": [
        "u.executive-function.aivo.self-monitoring.6.weekly-works-log"
      ],
      "prerequisites": [
        "aivo.executive-function.5.check-own-patterns",
        "aivo.executive-function.5.predict-then-compare"
      ],
      "evidenceStatements": [
        "Keep an accessible record of study actions and observed results for a week, distinguish an effective support from an unhelpful step, implement one specific change during the following week and record what happened; shortened fictional cases can rehearse the review but cannot establish the two-week follow-through."
      ]
    },
    {
      "id": "aivo.executive-function.6.log-what-gets-delayed",
      "title": "Find a pattern in postponed work",
      "description": "I can notice what tends to get in the way before I assume I just need to try harder.",
      "subject": "executive_function",
      "gradeBand": "6",
      "frameworkRefs": [],
      "subDomain": "task-initiation",
      "universeRefs": [
        "u.executive-function.aivo.task-initiation.6.log-what-gets-delayed"
      ],
      "prerequisites": [
        "aivo.executive-function.3.pick-start-strategy",
        "aivo.executive-function.5.beat-the-blank-page"
      ],
      "evidenceStatements": [
        "Across a week of agreed tasks, enter voluntary, privacy-preserving records of a delayed start and its circumstances, identify a repeated barrier and select a targeted support to test; supplied fictional events can rehearse logging and pattern detection but do not prove a real week of self-monitoring."
      ]
    },
    {
      "id": "aivo.executive-function.6.start-from-own-list",
      "title": "Move through a self-made work list",
      "description": "I can use a list I created to choose and begin the next useful action.",
      "subject": "executive_function",
      "gradeBand": "6",
      "frameworkRefs": [],
      "subDomain": "task-initiation",
      "universeRefs": [
        "u.executive-function.aivo.task-initiation.6.start-from-own-list"
      ],
      "prerequisites": [
        "aivo.executive-function.3.self-start-routine",
        "aivo.executive-function.6.one-planner-all-classes"
      ],
      "evidenceStatements": [
        "Create an ordered list from several assignments, begin the first action and move to the next appropriate item using the list without an adult supplying each transition; clarification and assistive reminders remain permitted."
      ]
    },
    {
      "id": "aivo.executive-function.6.allocate-homework-time",
      "title": "Distribute work across several subjects",
      "description": "I can fit several courses’ tasks into a plan that leaves room for breaks and other needs.",
      "subject": "executive_function",
      "gradeBand": "6",
      "frameworkRefs": [],
      "subDomain": "time-awareness",
      "universeRefs": [
        "u.executive-function.aivo.time-awareness.6.allocate-homework-time"
      ],
      "prerequisites": [
        "aivo.executive-function.4.budget-the-afternoon",
        "aivo.executive-function.6.one-planner-all-classes"
      ],
      "evidenceStatements": [
        "Build an after-school schedule from supplied tasks and observed duration estimates, include transitions and recovery, and revise an overloaded allocation by reprioritizing, rescheduling or requesting help."
      ]
    },
    {
      "id": "aivo.executive-function.6.notice-the-time-slip",
      "title": "Respond when a plan is falling behind",
      "description": "I can use a progress check to choose a safer plan when my estimate no longer fits.",
      "subject": "executive_function",
      "gradeBand": "6",
      "frameworkRefs": [],
      "subDomain": "time-awareness",
      "universeRefs": [
        "u.executive-function.aivo.time-awareness.6.notice-the-time-slip"
      ],
      "prerequisites": [
        "aivo.executive-function.2.finish-in-countdown",
        "aivo.executive-function.6.checkpoint-verify"
      ],
      "evidenceStatements": [
        "At an agreed midpoint, compare completed and remaining work with the planned interval, identify a likely overrun, and request help, revise scope or extend the plan; speeding up is not a required response."
      ]
    },
    {
      "id": "aivo.executive-function.6.chunk-the-directions",
      "title": "Group instructions into meaningful parts",
      "description": "I can make a long direction easier to use by organizing it into a few named groups.",
      "subject": "executive_function",
      "gradeBand": "6",
      "frameworkRefs": [],
      "subDomain": "working-memory",
      "universeRefs": [
        "u.executive-function.aivo.working-memory.6.chunk-the-directions"
      ],
      "prerequisites": [
        "aivo.executive-function.4.note-spoken-steps",
        "aivo.executive-function.5.speed-note-system"
      ],
      "evidenceStatements": [
        "Convert an accessible multi-step instruction into two or three labeled chunks, retain every required action, and complete or direct the sequence using the grouped record; allow pauses for capture."
      ]
    },
    {
      "id": "aivo.executive-function.6.offload-or-hold",
      "title": "Choose when to use an external reminder",
      "description": "I can decide which information can stay in mind and which needs a reliable record.",
      "subject": "executive_function",
      "gradeBand": "6",
      "frameworkRefs": [],
      "subDomain": "working-memory",
      "universeRefs": [
        "u.executive-function.aivo.working-memory.6.offload-or-hold"
      ],
      "prerequisites": [
        "aivo.executive-function.3.write-it-down",
        "aivo.executive-function.5.track-two-streams"
      ],
      "evidenceStatements": [
        "Compare a brief familiar instruction with a complex or delayed one, choose a memory or recording strategy for each and justify the choices by amount, delay and consequence of forgetting; demonstrate the selected strategies."
      ]
    },
    {
      "id": "aivo.executive-function.7.build-a-compromise",
      "title": "Work toward an acceptable group agreement",
      "description": "I can make a proposal that acknowledges what each side needs and gives up.",
      "subject": "executive_function",
      "gradeBand": "7",
      "frameworkRefs": [],
      "subDomain": "flexible-thinking",
      "universeRefs": [
        "u.executive-function.aivo.flexible-thinking.7.build-a-compromise"
      ],
      "prerequisites": [
        "aivo.executive-function.5.restate-other-view",
        "aivo.executive-function.4.adjust-group-change"
      ],
      "evidenceStatements": [
        "In a safe fictional group conflict, identify each party’s interest, propose terms with a stated benefit and concession for each, and check acceptance; recognize when no fair compromise is available rather than forcing agreement."
      ]
    },
    {
      "id": "aivo.executive-function.7.weigh-two-ideas",
      "title": "Keep competing explanations open",
      "description": "I can identify what evidence would help me choose between plausible accounts.",
      "subject": "executive_function",
      "gradeBand": "7",
      "frameworkRefs": [],
      "subDomain": "flexible-thinking",
      "universeRefs": [
        "u.executive-function.aivo.flexible-thinking.7.weigh-two-ideas"
      ],
      "prerequisites": [
        "aivo.executive-function.4.brainstorm-alternatives",
        "aivo.executive-function.6.failure-as-data"
      ],
      "evidenceStatements": [
        "Given two explanations for the same outcome, record evidence compatible with each, identify a discriminating observation or test and avoid declaring a winner before that evidence is available."
      ]
    },
    {
      "id": "aivo.executive-function.7.fix-the-broken-system",
      "title": "Repair the point where organization fails",
      "description": "I can locate why a system loses information and change the part causing the problem.",
      "subject": "executive_function",
      "gradeBand": "7",
      "frameworkRefs": [],
      "subDomain": "organization",
      "universeRefs": [
        "u.executive-function.aivo.organization.7.fix-the-broken-system"
      ],
      "prerequisites": [
        "aivo.executive-function.6.own-multiclass-system"
      ],
      "evidenceStatements": [
        "Inspect a mock overflowing binder or confusing file tree, trace a missing item to a specific filing/retrieval breakdown, redesign that step and test the repair with a new item."
      ]
    },
    {
      "id": "aivo.executive-function.7.one-source-of-truth",
      "title": "Reconcile assignment messages into one record",
      "description": "I can keep my working list consistent when instructions arrive in different places.",
      "subject": "executive_function",
      "gradeBand": "7",
      "frameworkRefs": [],
      "subDomain": "organization",
      "universeRefs": [
        "u.executive-function.aivo.organization.7.one-source-of-truth"
      ],
      "prerequisites": [
        "aivo.executive-function.6.one-planner-all-classes"
      ],
      "evidenceStatements": [
        "Reconcile three successive dated sets of paper, portal and message notices for mock assignments into one chosen master record, completing a daily review for each represented date, flagging conflicts for clarification and retaining the verified current task/date; label the dated simulation as rehearsal rather than a real multiday habit."
      ]
    },
    {
      "id": "aivo.executive-function.7.rank-with-grid",
      "title": "Separate urgency from importance",
      "description": "I can choose a next action by considering both when it is needed and why it matters.",
      "subject": "executive_function",
      "gradeBand": "7",
      "frameworkRefs": [],
      "subDomain": "planning",
      "universeRefs": [
        "u.executive-function.aivo.planning.7.rank-with-grid"
      ],
      "prerequisites": [
        "aivo.executive-function.6.start-from-own-list",
        "aivo.executive-function.6.allocate-homework-time"
      ],
      "evidenceStatements": [
        "Place supplied tasks on an urgency/importance grid, justify the classifications with dates and consequences, and begin the highest-priority feasible action, explaining any prerequisite or access need that changes its order rather than mechanically following the loudest request."
      ]
    },
    {
      "id": "aivo.executive-function.7.shift-later-steps",
      "title": "Update a timeline after a delay",
      "description": "I can move dependent work when an earlier step takes longer than planned.",
      "subject": "executive_function",
      "gradeBand": "7",
      "frameworkRefs": [],
      "subDomain": "planning",
      "universeRefs": [
        "u.executive-function.aivo.planning.7.shift-later-steps"
      ],
      "prerequisites": [
        "aivo.executive-function.6.map-weekly-milestones",
        "aivo.executive-function.6.notice-the-time-slip"
      ],
      "evidenceStatements": [
        "Given a project delay, identify affected dependent steps, revise their dates while preserving unrelated work, and flag an end-date conflict that requires a scope change or consultation."
      ]
    },
    {
      "id": "aivo.executive-function.7.effort-versus-results",
      "title": "Compare approaches by their useful outcomes",
      "description": "I can notice where a lot of effort is producing little progress and consider another support.",
      "subject": "executive_function",
      "gradeBand": "7",
      "frameworkRefs": [],
      "subDomain": "self-monitoring",
      "universeRefs": [
        "u.executive-function.aivo.self-monitoring.7.effort-versus-results"
      ],
      "prerequisites": [
        "aivo.executive-function.6.weekly-works-log",
        "aivo.executive-function.5.calibrate-estimates"
      ],
      "evidenceStatements": [
        "Compare effort records and criterion-based results from two tasks, identify a mismatch, propose a task-relevant strategy or access change, and distinguish inefficient process from lack of ability or moral failure."
      ]
    },
    {
      "id": "aivo.executive-function.7.monitor-comprehension",
      "title": "Notice and repair a break in understanding",
      "description": "I can identify where meaning stopped making sense and choose a way to recover it.",
      "subject": "executive_function",
      "gradeBand": "7",
      "frameworkRefs": [],
      "subDomain": "self-monitoring",
      "universeRefs": [
        "u.executive-function.aivo.self-monitoring.7.monitor-comprehension"
      ],
      "prerequisites": [
        "aivo.executive-function.6.checkpoint-verify",
        "aivo.executive-function.6.offload-or-hold"
      ],
      "evidenceStatements": [
        "Read or access an appropriately challenging passage, mark a point of confusion, select rereading, a note, a diagram or a targeted question, and show how the action resolves or narrows the uncertainty."
      ]
    },
    {
      "id": "aivo.executive-function.7.prep-the-night-before",
      "title": "Remove a predictable starting barrier",
      "description": "I can prepare the materials and first cue before the next work session begins.",
      "subject": "executive_function",
      "gradeBand": "7",
      "frameworkRefs": [],
      "subDomain": "task-initiation",
      "universeRefs": [
        "u.executive-function.aivo.task-initiation.7.prep-the-night-before"
      ],
      "prerequisites": [
        "aivo.executive-function.6.log-what-gets-delayed",
        "aivo.executive-function.6.own-multiclass-system"
      ],
      "evidenceStatements": [
        "Identify a recurring setup barrier, prepare the next session’s materials and accessible directions in advance, and use the prepared arrangement to find the first action; an equivalent earlier preparation window is acceptable."
      ]
    },
    {
      "id": "aivo.executive-function.7.test-a-start-strategy",
      "title": "Evaluate a chosen way of getting underway",
      "description": "I can give a starting support a fair trial and use the record to decide whether to keep it.",
      "subject": "executive_function",
      "gradeBand": "7",
      "frameworkRefs": [],
      "subDomain": "task-initiation",
      "universeRefs": [
        "u.executive-function.aivo.task-initiation.7.test-a-start-strategy"
      ],
      "prerequisites": [
        "aivo.executive-function.6.log-what-gets-delayed",
        "aivo.executive-function.6.weekly-works-log"
      ],
      "evidenceStatements": [
        "Trial a learner-chosen strategy such as a small entry step or a consenting work partner across a week, record whether the identified barrier changed, and retain or revise the strategy without a five-minute start rule."
      ]
    },
    {
      "id": "aivo.executive-function.7.backward-count-days",
      "title": "Choose a start date from real availability",
      "description": "I can count the work days I actually have before deciding when to begin.",
      "subject": "executive_function",
      "gradeBand": "7",
      "frameworkRefs": [],
      "subDomain": "time-awareness",
      "universeRefs": [
        "u.executive-function.aivo.time-awareness.7.backward-count-days"
      ],
      "prerequisites": [
        "aivo.executive-function.5.backward-plan-week",
        "aivo.executive-function.6.allocate-homework-time"
      ],
      "evidenceStatements": [
        "Using a due date, estimated work sessions and a calendar with unavailable days, count backward to a feasible start date and identify when the available sessions are insufficient."
      ]
    },
    {
      "id": "aivo.executive-function.7.buffer-own-estimates",
      "title": "Allow for uncertainty in a duration estimate",
      "description": "I can use my past estimating errors to leave useful extra space in a plan.",
      "subject": "executive_function",
      "gradeBand": "7",
      "frameworkRefs": [],
      "subDomain": "time-awareness",
      "universeRefs": [
        "u.executive-function.aivo.time-awareness.7.buffer-own-estimates"
      ],
      "prerequisites": [
        "aivo.executive-function.5.calibrate-estimates",
        "aivo.executive-function.5.estimate-step-needs"
      ],
      "evidenceStatements": [
        "Compare expected and actual task durations, choose a justified buffer for a similar future task, and show how the buffer changes the schedule without presenting it as a guarantee against delay."
      ]
    },
    {
      "id": "aivo.executive-function.7.restate-the-discussion",
      "title": "Retain the latest contributions to a discussion",
      "description": "I can keep track of what two recent contributors meant before adding my response.",
      "subject": "executive_function",
      "gradeBand": "7",
      "frameworkRefs": [],
      "subDomain": "working-memory",
      "universeRefs": [
        "u.executive-function.aivo.working-memory.7.restate-the-discussion"
      ],
      "prerequisites": [
        "aivo.executive-function.4.paraphrase-to-confirm",
        "aivo.executive-function.5.track-two-streams"
      ],
      "evidenceStatements": [
        "After two accessible discussion contributions, accurately restate each person’s point through text, sign, AAC or speech, using learner-created notes if needed, and keep the two positions distinct."
      ]
    },
    {
      "id": "aivo.executive-function.7.summarize-from-memory",
      "title": "Recall a passage’s central points",
      "description": "I can reconstruct the main message of a short text after setting it aside.",
      "subject": "executive_function",
      "gradeBand": "7",
      "frameworkRefs": [],
      "subDomain": "working-memory",
      "universeRefs": [
        "u.executive-function.aivo.working-memory.7.summarize-from-memory"
      ],
      "prerequisites": [
        "aivo.executive-function.2.hold-through-distractor",
        "aivo.executive-function.7.monitor-comprehension"
      ],
      "evidenceStatements": [
        "After reading or accessing a paragraph, cover it and assemble its main points through text, symbols or AAC without adding unsupported detail, then check the recall against the original; allow rehearsal and untimed responding."
      ]
    },
    {
      "id": "aivo.executive-function.8.adapt-known-method",
      "title": "Fit an established method to a new problem",
      "description": "I can decide which parts of a familiar approach still help and which need to change.",
      "subject": "executive_function",
      "gradeBand": "8",
      "frameworkRefs": [],
      "subDomain": "flexible-thinking",
      "universeRefs": [
        "u.executive-function.aivo.flexible-thinking.8.adapt-known-method"
      ],
      "prerequisites": [
        "aivo.executive-function.6.failure-as-data",
        "aivo.executive-function.7.weigh-two-ideas"
      ],
      "evidenceStatements": [
        "Apply a familiar strategy to a different task, identify a relevant similarity and a limiting difference, adapt the affected step and judge the result against the new task’s requirements."
      ]
    },
    {
      "id": "aivo.executive-function.8.reframe-stuck-thought",
      "title": "Replace a global judgment with a workable interpretation",
      "description": "I can make room for a realistic next step when a setback leads me to a fixed conclusion.",
      "subject": "executive_function",
      "gradeBand": "8",
      "frameworkRefs": [],
      "subDomain": "flexible-thinking",
      "universeRefs": [
        "u.executive-function.aivo.flexible-thinking.8.reframe-stuck-thought"
      ],
      "prerequisites": [
        "aivo.executive-function.6.failure-as-data",
        "aivo.executive-function.7.weigh-two-ideas"
      ],
      "evidenceStatements": [
        "Using a voluntary or fictional setback, identify an unsupported all-or-nothing interpretation, compose an alternative bounded by the known facts, and choose a next action without denying real barriers or distress."
      ]
    },
    {
      "id": "aivo.executive-function.8.evening-prep-routine",
      "title": "Prepare for tomorrow’s exceptions",
      "description": "I can use the next day’s actual schedule to choose what needs to be ready.",
      "subject": "executive_function",
      "gradeBand": "8",
      "frameworkRefs": [],
      "subDomain": "organization",
      "universeRefs": [
        "u.executive-function.aivo.organization.8.evening-prep-routine"
      ],
      "prerequisites": [
        "aivo.executive-function.7.prep-the-night-before",
        "aivo.executive-function.6.own-multiclass-system"
      ],
      "evidenceStatements": [
        "Check a next-day schedule with one exception, prepare the correct materials and reminders in an agreed evening or equivalent advance routine, and explain how the exception changed the usual preparation."
      ]
    },
    {
      "id": "aivo.executive-function.8.organize-project-materials",
      "title": "Keep a long project’s evidence retrievable",
      "description": "I can arrange notes, sources, and drafts so I can trace a piece of work as it develops.",
      "subject": "executive_function",
      "gradeBand": "8",
      "frameworkRefs": [],
      "subDomain": "organization",
      "universeRefs": [
        "u.executive-function.aivo.organization.8.organize-project-materials"
      ],
      "prerequisites": [
        "aivo.executive-function.7.fix-the-broken-system"
      ],
      "evidenceStatements": [
        "Establish a paper/digital project structure with source records and dated draft versions, retrieve a requested claim’s supporting note, and show where a new revision belongs without overwriting needed prior work."
      ]
    },
    {
      "id": "aivo.executive-function.8.add-buffer-time",
      "title": "Put contingency space where delays are likely",
      "description": "I can leave extra room at the points where my project plan is most uncertain.",
      "subject": "executive_function",
      "gradeBand": "8",
      "frameworkRefs": [],
      "subDomain": "planning",
      "universeRefs": [
        "u.executive-function.aivo.planning.8.add-buffer-time"
      ],
      "prerequisites": [
        "aivo.executive-function.7.buffer-own-estimates",
        "aivo.executive-function.7.shift-later-steps"
      ],
      "evidenceStatements": [
        "Identify delay-prone steps in a multi-step plan, add evidence-based contingency space, and show the effect on dependent work; distinguish a reserve from time already committed to another task."
      ]
    },
    {
      "id": "aivo.executive-function.8.draft-own-plan",
      "title": "Create a plan without a supplied template",
      "description": "I can decide what actions and checks an open-ended project will need.",
      "subject": "executive_function",
      "gradeBand": "8",
      "frameworkRefs": [],
      "subDomain": "planning",
      "universeRefs": [
        "u.executive-function.aivo.planning.8.draft-own-plan"
      ],
      "prerequisites": [
        "aivo.executive-function.6.map-weekly-milestones",
        "aivo.executive-function.7.rank-with-grid"
      ],
      "evidenceStatements": [
        "From an open-ended brief, create concrete steps, a defensible order and progress checkpoints, justify a dependency, and revise a gap after comparing the plan with the intended output."
      ]
    },
    {
      "id": "aivo.executive-function.8.best-work-conditions",
      "title": "Identify conditions associated with useful work",
      "description": "I can use a record of my experience to choose conditions worth trying again.",
      "subject": "executive_function",
      "gradeBand": "8",
      "frameworkRefs": [],
      "subDomain": "self-monitoring",
      "universeRefs": [
        "u.executive-function.aivo.self-monitoring.8.best-work-conditions"
      ],
      "prerequisites": [
        "aivo.executive-function.6.weekly-works-log",
        "aivo.executive-function.7.effort-versus-results"
      ],
      "evidenceStatements": [
        "Review a voluntary or fictional two-week log of setting, timing, supports and work quality, identify a recurring association, and propose a trial adjustment without claiming the pattern proves causation."
      ]
    },
    {
      "id": "aivo.executive-function.8.self-assess-with-evidence",
      "title": "Support a self-assessment with the work itself",
      "description": "I can show why each rubric judgment fits the evidence in my work.",
      "subject": "executive_function",
      "gradeBand": "8",
      "frameworkRefs": [],
      "subDomain": "self-monitoring",
      "universeRefs": [
        "u.executive-function.aivo.self-monitoring.8.self-assess-with-evidence"
      ],
      "prerequisites": [
        "aivo.executive-function.5.predict-then-compare",
        "aivo.executive-function.3.rubric-before-submit"
      ],
      "evidenceStatements": [
        "Before seeing external feedback, assign a level for each accessible rubric criterion, cite a specific feature of the work supporting each judgment, and identify a criterion where evidence is insufficient."
      ]
    },
    {
      "id": "aivo.executive-function.8.clear-one-distraction",
      "title": "Modify a barrier before a work session",
      "description": "I can change one feature of my workspace that is making the intended task harder.",
      "subject": "executive_function",
      "gradeBand": "8",
      "frameworkRefs": [],
      "subDomain": "task-initiation",
      "universeRefs": [
        "u.executive-function.aivo.task-initiation.8.clear-one-distraction"
      ],
      "prerequisites": [
        "aivo.executive-function.6.log-what-gets-delayed",
        "aivo.executive-function.8.best-work-conditions"
      ],
      "evidenceStatements": [
        "Identify a learner-observed distraction or access barrier, choose a feasible change such as reducing unnecessary tabs while retaining needed assistive tools, and compare work access before and after the change."
      ]
    },
    {
      "id": "aivo.executive-function.8.schedule-the-first-step",
      "title": "Give new long-term work an early entry point",
      "description": "I can put a manageable first action on my calendar before the project becomes urgent.",
      "subject": "executive_function",
      "gradeBand": "8",
      "frameworkRefs": [],
      "subDomain": "task-initiation",
      "universeRefs": [
        "u.executive-function.aivo.task-initiation.8.schedule-the-first-step"
      ],
      "prerequisites": [
        "aivo.executive-function.7.backward-count-days",
        "aivo.executive-function.8.draft-own-plan"
      ],
      "evidenceStatements": [
        "On receiving a long-term brief, choose a concrete first action, reserve a feasible early work slot, and carry out or direct that action using needed supports; record any agreed rescheduling and subsequent start, without scoring the universe’s two-day target as a speed threshold."
      ]
    },
    {
      "id": "aivo.executive-function.8.build-weekly-schedule",
      "title": "Balance obligations with recovery across a week",
      "description": "I can make a weekly plan that includes both commitments and the time I need between them.",
      "subject": "executive_function",
      "gradeBand": "8",
      "frameworkRefs": [],
      "subDomain": "time-awareness",
      "universeRefs": [
        "u.executive-function.aivo.time-awareness.8.build-weekly-schedule"
      ],
      "prerequisites": [
        "aivo.executive-function.6.allocate-homework-time",
        "aivo.executive-function.7.backward-count-days"
      ],
      "evidenceStatements": [
        "Construct and trial a week including school, activities, transitions and rest, compare observed use with the plan, and revise an overloaded period instead of assuming faster work or less recovery."
      ]
    },
    {
      "id": "aivo.executive-function.8.schedule-energy-blocks",
      "title": "Choose work periods from personal patterns",
      "description": "I can place demanding tasks where my own records suggest I have useful capacity.",
      "subject": "executive_function",
      "gradeBand": "8",
      "frameworkRefs": [],
      "subDomain": "time-awareness",
      "universeRefs": [
        "u.executive-function.aivo.time-awareness.8.schedule-energy-blocks"
      ],
      "prerequisites": [
        "aivo.executive-function.8.best-work-conditions",
        "aivo.executive-function.8.build-weekly-schedule"
      ],
      "evidenceStatements": [
        "Use learner-selected or fictional energy/work records to choose focus periods, account for fixed obligations and breaks, and revise a placement when trial evidence contradicts the initial pattern."
      ]
    },
    {
      "id": "aivo.executive-function.8.build-capture-system",
      "title": "Keep commitments from depending on recall alone",
      "description": "I can connect my notes and planner so important work has a reliable place to land.",
      "subject": "executive_function",
      "gradeBand": "8",
      "frameworkRefs": [],
      "subDomain": "working-memory",
      "universeRefs": [
        "u.executive-function.aivo.working-memory.8.build-capture-system"
      ],
      "prerequisites": [
        "aivo.executive-function.7.one-source-of-truth",
        "aivo.executive-function.6.offload-or-hold"
      ],
      "evidenceStatements": [
        "Build a capture-and-review routine joining a planner and notes, route new mock assignments into it, and test retrieval after an interruption; repair a captured item that lacks a date, action or reference."
      ]
    },
    // External task knowledge: select previously learned mathematics, such as ccss-math.3.OA.D.8 in k12w1-math-k-8 for chained arithmetic. The local prerequisite tracks retaining interim results; this record does not qualify new mathematics.
    {
      "id": "aivo.executive-function.8.hold-multistep-results",
      "title": "Preserve intermediate information accurately",
      "description": "I can keep earlier results available while checking a longer chain of work.",
      "subject": "executive_function",
      "gradeBand": "8",
      "frameworkRefs": [],
      "subDomain": "working-memory",
      "universeRefs": [
        "u.executive-function.aivo.working-memory.8.hold-multistep-results"
      ],
      "prerequisites": [
        "aivo.executive-function.3.hold-interim-result"
      ],
      "evidenceStatements": [
        "In a multi-step accessible problem, retain and reuse interim values with a chosen rehearsal strategy, then verify the chain against written or device-recorded work and locate any mismatch without a speed score."
      ]
    },
  ],
};
