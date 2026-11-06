import type { SkillGraph } from "../types.js";

/**
 * K12-2 Wave 2, Life Skills, grades K-8.
 * Provenance: ai_drafted. Reviewer: null. Human SME review is pending.
 * A graph-local entry point does not waive prerequisites in other graphs.
 * AAC, sign, adapted tools and learner-directed assistance preserve access.
 * Assessment uses safe practice; no timed-pressure or forced-disclosure criterion.
 * Longitudinal and real-world outcomes require their actual recorded evidence.
 */
export const k12w2LifeK8: SkillGraph = {
  id: "k12w2-life-k-8",
  title: "Life Skills: K12-2 Wave 2, grades K-8",
  version: "0.1.0",
  status: "draft",
  source: "K12-2 Wave 2 — authored against data/k12-universe/life.json; ai_drafted, reviewer null",
  framework: "CEC-LS",
  subject: "life_skills",
  gradeBand: "K",
  skills: [
    // Graph-local entry point: Deliberate foundational entry point for community-access; no earlier within-graph skill is assumed. Photographs and role descriptions need local verification; a uniform alone does not establish that someone is safe to approach.
    {
      "id": "aivo.life.K.match-helper-place",
      "title": "Connect a community role with a place",
      "description": "I can show where someone does a familiar helping job.",
      "subject": "life_skills",
      "gradeBand": "K",
      "frameworkRefs": [],
      "subDomain": "community-access",
      "universeRefs": [
        "u.life.aivo.community-access.k.match-helper-place"
      ],
      "prerequisites": [],
      "evidenceStatements": [
        "With locally verified photographs and short descriptions of three community roles, match each role to its documented work location by pointing, placement or AAC, and correct a mismatched role/location pair; allow shared or home-based workplaces where the supplied evidence supports them."
      ],
      "entryPoint": true
    },
    // Graph-local entry point: Deliberate foundational entry point for community-access; no earlier within-graph skill is assumed. Physical contact is chosen for access and safety, never forced as the sole success condition.
    {
      "id": "aivo.life.K.stay-with-group",
      "title": "Stay connected during a group outing",
      "description": "I can use my outing plan to keep the group and its helper within reach.",
      "subject": "life_skills",
      "gradeBand": "K",
      "frameworkRefs": [],
      "subDomain": "community-access",
      "universeRefs": [
        "u.life.aivo.community-access.k.stay-with-group"
      ],
      "prerequisites": [],
      "evidenceStatements": [
        "On a supervised practice route, use an agreed buddy, travel ring, proximity cue or mobility support to remain with the group, signal a needed pause with point/sign/AAC, and rejoin the designated position after a planned stop."
      ],
      "entryPoint": true
    },
    // Graph-local entry point: Deliberate foundational entry point for community-access; no earlier within-graph skill is assumed. Assessment uses simulated boundaries and a verified supervision plan, not exposure to traffic or water.
    {
      "id": "aivo.life.K.stop-at-signal",
      "title": "Recognize a practiced safety-stop cue",
      "description": "I can pause at a boundary when my known helper gives our safety signal.",
      "subject": "life_skills",
      "gradeBand": "K",
      "frameworkRefs": [],
      "subDomain": "community-access",
      "universeRefs": [
        "u.life.aivo.community-access.k.stop-at-signal"
      ],
      "prerequisites": [],
      "evidenceStatements": [
        "At a mock curb or doorway boundary, respond to an agreed accessible stop cue, remain at the safe waiting point and move only after the designated helper’s next cue; point or use AAC to identify the waiting place."
      ],
      "entryPoint": true
    },
    // Graph-local entry point: Deliberate foundational entry point for daily-living; no earlier within-graph skill is assumed. Follow individual feeding/allergy plans; do not use food tasks that conflict with swallowing or sensory needs.
    {
      "id": "aivo.life.K.eat-with-utensils",
      "title": "Use a utensil to manage a meal",
      "description": "I can choose and use a spoon or fork that helps me eat comfortably.",
      "subject": "life_skills",
      "gradeBand": "K",
      "frameworkRefs": [],
      "subDomain": "daily-living",
      "universeRefs": [
        "u.life.aivo.daily-living.k.eat-with-utensils"
      ],
      "prerequisites": [],
      "evidenceStatements": [
        "During a familiar meal or safe food-model task, select a suitable spoon/fork or adaptive utensil, transfer portions with manageable control and indicate a spill or support need through point/sign/AAC; eating volume, forced intake and a spill-free motor standard are not assessed."
      ],
      "entryPoint": true
    },
    // Graph-local entry point: Deliberate foundational entry point for daily-living; no earlier within-graph skill is assumed. Deliberate opening for daily-living; accessible tools, safe simulation and learner-directed assistance are available.
    {
      "id": "aivo.life.K.fasten-buttons-zippers",
      "title": "Complete an accessible clothing fastening",
      "description": "I can join a large fastening so my clothing is ready to use.",
      "subject": "life_skills",
      "gradeBand": "K",
      "frameworkRefs": [],
      "subDomain": "daily-living",
      "universeRefs": [
        "u.life.aivo.daily-living.k.fasten-buttons-zippers"
      ],
      "prerequisites": [],
      "evidenceStatements": [
        "On an accessible garment or practice panel, fasten a large button and pull an already-engaged zipper to its endpoint, using adaptive grips or directing assistance; indicate the closed/open state through pointing or AAC."
      ],
      "entryPoint": true
    },
    {
      "id": "aivo.life.K.pack-unpack-backpack",
      "title": "Return belongings to their planned places",
      "description": "I can use pictures to keep my bag’s contents organized.",
      "subject": "life_skills",
      "gradeBand": "K",
      "frameworkRefs": [],
      "subDomain": "daily-living",
      "universeRefs": [
        "u.life.aivo.daily-living.k.pack-unpack-backpack"
      ],
      "prerequisites": [
        "aivo.life.K.order-three-cards"
      ],
      "evidenceStatements": [
        "With a short picture checklist, pack the listed objects, check the bag against the list, and unpack each to its labeled place through placement or AAC-directed action; identify a deliberately missing object."
      ]
    },
    // Graph-local entry point: Deliberate foundational entry point for daily-living; no earlier within-graph skill is assumed. CDC’s handwashing sequence and appropriate scrub duration inform later materials; supports must preserve hygiene rather than impose speed scoring.
    {
      "id": "aivo.life.K.wash-dry-hands-routine",
      "title": "Complete a hand-cleaning sequence",
      "description": "I can use the handwashing pictures to clean and dry my hands when the routine calls for it.",
      "subject": "life_skills",
      "gradeBand": "K",
      "frameworkRefs": [],
      "subDomain": "daily-living",
      "universeRefs": [
        "u.life.aivo.daily-living.k.wash-dry-hands-routine"
      ],
      "prerequisites": [],
      "evidenceStatements": [
        "At both a before-food and an after-toilet routine opportunity, follow accessible cues for wetting, soap/lather and thorough scrubbing, rinsing and drying; demonstrate or direct each action and signal support needs with point/sign/AAC, using a health-duration cue without rushing."
      ],
      "entryPoint": true
    },
    {
      "id": "aivo.life.K.act-out-routine",
      "title": "Make a snack routine understandable",
      "description": "I can show what happens before, during, and after a familiar snack.",
      "subject": "life_skills",
      "gradeBand": "K",
      "frameworkRefs": [],
      "subDomain": "everyday-sequencing",
      "universeRefs": [
        "u.life.aivo.everyday-sequencing.k.act-out-routine"
      ],
      "prerequisites": [
        "aivo.life.K.order-three-cards"
      ],
      "evidenceStatements": [
        "With safe props, arrange and enact getting a napkin/cup, eating or pretending to eat, wiping and disposing/putting away appropriately; use object placement, gesture or AAC to show why cleanup comes after the snack."
      ]
    },
    {
      "id": "aivo.life.K.follow-picture-schedule",
      "title": "Use a schedule to move through two changes",
      "description": "I can keep my place as the day moves from one activity to another.",
      "subject": "life_skills",
      "gradeBand": "K",
      "frameworkRefs": [],
      "subDomain": "everyday-sequencing",
      "universeRefs": [
        "u.life.aivo.everyday-sequencing.k.follow-picture-schedule"
      ],
      "prerequisites": [
        "aivo.life.K.order-three-cards"
      ],
      "evidenceStatements": [
        "Complete or direct two planned activity changes, mark each finished picture and point/sign/AAC to the next activity; allow access supports and processing time without scoring transition speed or emotional conformity."
      ]
    },
    // Graph-local entry point: Deliberate foundational entry point for everyday-sequencing; no earlier within-graph skill is assumed. Deliberate opening for everyday-sequencing; accessible tools, safe simulation and learner-directed assistance are available.
    {
      "id": "aivo.life.K.order-three-cards",
      "title": "Put a daily job in a workable order",
      "description": "I can make a picture sequence that helps a small routine make sense.",
      "subject": "life_skills",
      "gradeBand": "K",
      "frameworkRefs": [],
      "subDomain": "everyday-sequencing",
      "universeRefs": [
        "u.life.aivo.everyday-sequencing.k.order-three-cards"
      ],
      "prerequisites": [],
      "evidenceStatements": [
        "Order three pictures for a familiar routine such as placing a mat, using materials and clearing the mat, then enact or direct the sequence through objects, gesture or AAC."
      ],
      "entryPoint": true
    },
    {
      "id": "aivo.life.K.exchange-coin-item",
      "title": "Understand a simple payment exchange",
      "description": "I can give a pretend payment and receive the item it is meant to buy.",
      "subject": "life_skills",
      "gradeBand": "K",
      "frameworkRefs": [],
      "subDomain": "money",
      "universeRefs": [
        "u.life.aivo.money.k.exchange-coin-item"
      ],
      "prerequisites": [
        "aivo.life.K.money-not-money"
      ],
      "evidenceStatements": [
        "In a classroom store, select a large replica coin/token, offer it for a clearly marked item and receive the item, using pointing, sign or AAC to communicate the choice; no real purchase is made."
      ]
    },
    // Graph-local entry point: Deliberate foundational entry point for money; no earlier within-graph skill is assumed. Deliberate opening for money; accessible tools, safe simulation and learner-directed assistance are available.
    {
      "id": "aivo.life.K.money-not-money",
      "title": "Distinguish currency examples from other objects",
      "description": "I can notice which objects are examples of money and which are ordinary play pieces.",
      "subject": "life_skills",
      "gradeBand": "K",
      "frameworkRefs": [],
      "subDomain": "money",
      "universeRefs": [
        "u.life.aivo.money.k.money-not-money"
      ],
      "prerequisites": [],
      "evidenceStatements": [
        "Sort safe large photographs/replicas of local currency and buttons or game pieces into labeled groups, and point or use AAC to identify the feature used for one match; tokens are labeled as pretend payment only in the classroom game."
      ],
      "entryPoint": true
    },
    {
      "id": "aivo.life.K.sort-coins-tray",
      "title": "Match U.S. coin types to samples",
      "description": "I can place coins with the example that shows the same kind.",
      "subject": "life_skills",
      "gradeBand": "K",
      "frameworkRefs": [],
      "subDomain": "money",
      "universeRefs": [
        "u.life.aivo.money.k.sort-coins-tray"
      ],
      "prerequisites": [
        "aivo.life.K.money-not-money"
      ],
      "evidenceStatements": [
        "Match enlarged penny, nickel, dime and quarter examples to sample spaces using visible features, then identify one mismatched coin through pointing or AAC; size alone is not treated as a rule for value."
      ]
    },
    // Graph-local entry point: Deliberate foundational entry point for safety; no earlier within-graph skill is assumed. Deliberate opening for safety; accessible tools, safe simulation and learner-directed assistance are available.
    {
      "id": "aivo.life.K.avoid-danger-labels",
      "title": "Use a warning picture to choose distance",
      "description": "I can notice a hazard symbol and ask a helper before going near the marked item.",
      "subject": "life_skills",
      "gradeBand": "K",
      "frameworkRefs": [],
      "subDomain": "safety",
      "universeRefs": [
        "u.life.aivo.safety.k.avoid-danger-labels"
      ],
      "prerequisites": [],
      "evidenceStatements": [
        "With photos or harmless props labeled hot, sharp or danger, point to the warning, select a safe keep-away/help response and use sign/AAC to contact a designated adult; no actual hot or sharp exposure is used."
      ],
      "entryPoint": true
    },
    {
      "id": "aivo.life.K.come-when-called",
      "title": "Return to a known safety helper",
      "description": "I can recognize our practiced return cue and move to the safe meeting position.",
      "subject": "life_skills",
      "gradeBand": "K",
      "frameworkRefs": [],
      "subDomain": "safety",
      "universeRefs": [
        "u.life.aivo.safety.k.come-when-called"
      ],
      "prerequisites": [
        "aivo.life.K.stop-at-signal"
      ],
      "evidenceStatements": [
        "In a supervised mock doorway/parking/water-edge scenario, respond to a designated helper’s accessible return cue by moving or directing mobility support to the practiced safe place; use AAC/sign to seek help and never generalize the cue to obedience to any adult."
      ]
    },
    {
      "id": "aivo.life.K.fire-drill-routine",
      "title": "Follow the planned exit route",
      "description": "I can use our practiced route to reach the outside meeting place with support.",
      "subject": "life_skills",
      "gradeBand": "K",
      "frameworkRefs": [],
      "subDomain": "safety",
      "universeRefs": [
        "u.life.aivo.safety.k.fire-drill-routine"
      ],
      "prerequisites": [
        "aivo.life.K.stop-at-signal",
        "aivo.life.K.follow-picture-schedule"
      ],
      "evidenceStatements": [
        "In a supervised accessible drill, stop the current task, join the designated evacuation arrangement, follow the verified exit route and remain at the meeting place; identify the stay-outside step through point/sign/AAC."
      ]
    },
    // Graph-local entry point: Deliberate foundational entry point for self-advocacy; no earlier within-graph skill is assumed. Deliberate opening for self-advocacy; accessible tools, safe simulation and learner-directed assistance are available.
    {
      "id": "aivo.life.K.choice-board-selection",
      "title": "Make an activity choice visible",
      "description": "I can choose an available activity and show how I want to begin it.",
      "subject": "life_skills",
      "gradeBand": "K",
      "frameworkRefs": [],
      "subDomain": "self-advocacy",
      "universeRefs": [
        "u.life.aivo.self-advocacy.k.choice-board-selection"
      ],
      "prerequisites": [],
      "evidenceStatements": [
        "From three or four accessible activity symbols, select one through pointing, eye-gaze, sign or AAC, obtain its materials and begin or direct the first action; requesting another available choice or an access adjustment is permitted."
      ],
      "entryPoint": true
    },
    {
      "id": "aivo.life.K.request-break-card",
      "title": "Communicate a need to pause",
      "description": "I can let my helper know when I need a break.",
      "subject": "life_skills",
      "gradeBand": "K",
      "frameworkRefs": [],
      "subDomain": "self-advocacy",
      "universeRefs": [
        "u.life.aivo.self-advocacy.k.request-break-card"
      ],
      "prerequisites": [
        "aivo.life.K.use-help-card"
      ],
      "evidenceStatements": [
        "During a supported task, use an available break card, sign or AAC message to request a pause and identify the agreed safe break location; communication is assessed without withholding needed breaks or requiring visible distress."
      ]
    },
    // Graph-local entry point: Deliberate foundational entry point for self-advocacy; no earlier within-graph skill is assumed. Deliberate opening for self-advocacy; accessible tools, safe simulation and learner-directed assistance are available.
    {
      "id": "aivo.life.K.use-help-card",
      "title": "Make a help request recognizable",
      "description": "I can signal that I need something to make a task possible.",
      "subject": "life_skills",
      "gradeBand": "K",
      "frameworkRefs": [],
      "subDomain": "self-advocacy",
      "universeRefs": [
        "u.life.aivo.self-advocacy.k.use-help-card"
      ],
      "prerequisites": [],
      "evidenceStatements": [
        "With an accessible task containing a missing material or unclear action, use a help card, sign, gesture or AAC to request assistance and point to the part needing help; spontaneous speech is unnecessary."
      ],
      "entryPoint": true
    },
    {
      "id": "aivo.life.1.find-places-map",
      "title": "Locate familiar destinations on a map",
      "description": "I can connect a place I know with its symbol on a neighborhood map.",
      "subject": "life_skills",
      "gradeBand": "1",
      "frameworkRefs": [],
      "subDomain": "community-access",
      "universeRefs": [
        "u.life.aivo.community-access.1.find-places-map"
      ],
      "prerequisites": [
        "aivo.life.K.match-helper-place"
      ],
      "evidenceStatements": [
        "On a fictional neighborhood picture map, locate home, school, a store and a park by pointing or AAC, then select the symbol for a named destination without sharing the learner’s real address."
      ]
    },
    {
      "id": "aivo.life.1.read-community-symbols",
      "title": "Interpret a useful public sign",
      "description": "I can use a familiar symbol to decide what a place or boundary means.",
      "subject": "life_skills",
      "gradeBand": "1",
      "frameworkRefs": [],
      "subDomain": "community-access",
      "universeRefs": [
        "u.life.aivo.community-access.1.read-community-symbols"
      ],
      "prerequisites": [
        "aivo.life.K.avoid-danger-labels"
      ],
      "evidenceStatements": [
        "Match restroom, exit, stop and crosswalk symbols to pictured meanings, then choose a context-appropriate action for one sign through pointing, sign or AAC; symbols are verified for the local setting."
      ]
    },
    {
      "id": "aivo.life.1.walk-school-route",
      "title": "Navigate a short indoor route",
      "description": "I can use route pictures to find a familiar place in my school.",
      "subject": "life_skills",
      "gradeBand": "1",
      "frameworkRefs": [],
      "subDomain": "community-access",
      "universeRefs": [
        "u.life.aivo.community-access.1.walk-school-route"
      ],
      "prerequisites": [
        "aivo.life.K.follow-picture-schedule",
        "aivo.life.1.find-places-map"
      ],
      "evidenceStatements": [
        "Follow an accessible route card to a mock or supervised office/library destination, identify the next landmark at a choice point, and signal an unexpected blocked route through pointing or AAC rather than proceeding without support."
      ]
    },
    {
      "id": "aivo.life.1.brush-teeth-timer",
      "title": "Use a guide for a complete brushing routine",
      "description": "I can make sure my brushing reaches the different surfaces of my teeth.",
      "subject": "life_skills",
      "gradeBand": "1",
      "frameworkRefs": [],
      "subDomain": "daily-living",
      "universeRefs": [
        "u.life.aivo.daily-living.1.brush-teeth-timer"
      ],
      "prerequisites": [
        "aivo.life.K.order-three-cards"
      ],
      "evidenceStatements": [
        "On a dental model or with an approved personal oral-care plan, show gentle brushing of outer, inner and chewing surfaces, using an accessible timer/song as a two-minute coverage cue where appropriate; point/sign/AAC can direct the sequence and needed support is retained."
      ]
    },
    {
      "id": "aivo.life.1.dress-in-order",
      "title": "Plan an accessible dressing sequence",
      "description": "I can arrange my clothes in an order that helps me get ready.",
      "subject": "life_skills",
      "gradeBand": "1",
      "frameworkRefs": [],
      "subDomain": "daily-living",
      "universeRefs": [
        "u.life.aivo.daily-living.1.dress-in-order"
      ],
      "prerequisites": [
        "aivo.life.K.fasten-buttons-zippers",
        "aivo.life.K.order-three-cards"
      ],
      "evidenceStatements": [
        "With garment props or a chosen private dressing routine, sequence shirt, pants, socks and shoes and complete or direct the actions in a workable order; use adaptive clothing, assistance and AAC without an unaided-motor requirement."
      ]
    },
    {
      "id": "aivo.life.1.tidy-labeled-space",
      "title": "Restore materials to a labeled space",
      "description": "I can check a finished-space picture to see what still needs putting away.",
      "subject": "life_skills",
      "gradeBand": "1",
      "frameworkRefs": [],
      "subDomain": "daily-living",
      "universeRefs": [
        "u.life.aivo.daily-living.1.tidy-labeled-space"
      ],
      "prerequisites": [
        "aivo.life.K.pack-unpack-backpack"
      ],
      "evidenceStatements": [
        "Compare a work/play area with a reference photo, return or direct materials to matching labels, and point/sign/AAC to a remaining mismatch before declaring the area ready."
      ]
    },
    {
      "id": "aivo.life.1.ask-before-tapping",
      "title": "Pause for a check before a risky screen action",
      "description": "I can get help before a screen asks me to share information or accept an unexpected offer.",
      "subject": "life_skills",
      "gradeBand": "1",
      "frameworkRefs": [],
      "subDomain": "digital-life",
      "universeRefs": [
        "u.life.aivo.digital-life.1.ask-before-tapping"
      ],
      "prerequisites": [
        "aivo.life.K.use-help-card"
      ],
      "evidenceStatements": [
        "In a mock interface, identify a request for information, a prize pop-up or download button, avoid activating it and use sign/AAC or a help card to consult a designated adult; ordinary approved app choices remain available."
      ]
    },
    {
      "id": "aivo.life.1.device-time-schedule",
      "title": "Plan a device transition with a visible cue",
      "description": "I can use my schedule to know when to begin, pause, or finish a device activity.",
      "subject": "life_skills",
      "gradeBand": "1",
      "frameworkRefs": [],
      "subDomain": "digital-life",
      "universeRefs": [
        "u.life.aivo.digital-life.1.device-time-schedule"
      ],
      "prerequisites": [
        "aivo.life.K.follow-picture-schedule",
        "aivo.life.K.request-break-card"
      ],
      "evidenceStatements": [
        "Follow a learner-agreed visual device schedule, save or mark a stopping point and move to the next action with an accessible cue; communication devices and required assistive tools are never removed as device-time punishment."
      ]
    },
    {
      "id": "aivo.life.1.operate-touch-device",
      "title": "Navigate an accessible app",
      "description": "I can open a chosen activity, use its controls, and leave it safely.",
      "subject": "life_skills",
      "gradeBand": "1",
      "frameworkRefs": [],
      "subDomain": "digital-life",
      "universeRefs": [
        "u.life.aivo.digital-life.1.operate-touch-device"
      ],
      "prerequisites": [
        "aivo.life.K.choice-board-selection"
      ],
      "evidenceStatements": [
        "On a supervised practice device, launch an approved app, complete a tap/drag or equivalent switch/eye-gaze action and close or return from it; use pictures or AAC to identify each control’s purpose."
      ]
    },
    {
      "id": "aivo.life.1.find-missing-step",
      "title": "Detect a gap in a routine",
      "description": "I can notice what needs to happen between two pictured actions.",
      "subject": "life_skills",
      "gradeBand": "1",
      "frameworkRefs": [],
      "subDomain": "everyday-sequencing",
      "universeRefs": [
        "u.life.aivo.everyday-sequencing.1.find-missing-step"
      ],
      "prerequisites": [
        "aivo.life.K.order-three-cards"
      ],
      "evidenceStatements": [
        "Inspect a four-step routine displayed with one missing picture, select the absent action from plausible choices, and show through props or AAC why the sequence needs it."
      ]
    },
    {
      "id": "aivo.life.1.half-day-schedule",
      "title": "Track routines across half a day",
      "description": "I can keep checking what comes next over several activities.",
      "subject": "life_skills",
      "gradeBand": "1",
      "frameworkRefs": [],
      "subDomain": "everyday-sequencing",
      "universeRefs": [
        "u.life.aivo.everyday-sequencing.1.half-day-schedule"
      ],
      "prerequisites": [
        "aivo.life.K.follow-picture-schedule"
      ],
      "evidenceStatements": [
        "Across an actual half-day routine, use an accessible schedule, mark completed activities and identify each next transition through pointing/sign/AAC while retaining agreed reminders and breaks; a shorter staged sequence is recorded as rehearsal rather than half-day follow-through."
      ]
    },
    {
      "id": "aivo.life.1.sequence-five-cards",
      "title": "Organize a longer getting-ready sequence",
      "description": "I can arrange the actions I need before leaving for a familiar place.",
      "subject": "life_skills",
      "gradeBand": "1",
      "frameworkRefs": [],
      "subDomain": "everyday-sequencing",
      "universeRefs": [
        "u.life.aivo.everyday-sequencing.1.sequence-five-cards"
      ],
      "prerequisites": [
        "aivo.life.K.order-three-cards",
        "aivo.life.1.find-missing-step"
      ],
      "evidenceStatements": [
        "Put four or five getting-ready pictures in a workable order, demonstrate or direct the sequence and explain one necessary before/after relationship with objects, sign or AAC; accept more than one valid order."
      ]
    },
    {
      "id": "aivo.life.1.count-pennies-twenty",
      "title": "Match a small price with pennies",
      "description": "I can use one-cent coins to build the amount on a price label.",
      "subject": "life_skills",
      "gradeBand": "1",
      "frameworkRefs": [],
      "subDomain": "money",
      "universeRefs": [
        "u.life.aivo.money.1.count-pennies-twenty"
      ],
      "prerequisites": [
        "aivo.life.K.exchange-coin-item",
        "aivo.life.K.sort-coins-tray"
      ],
      "evidenceStatements": [
        "For a classroom-store price no greater than 20 cents, count safe penny replicas one-to-one and offer the matching amount, indicating the total through pointing, digits or AAC; counting occurs at the learner’s own pace."
      ]
    },
    {
      "id": "aivo.life.1.match-coin-values",
      "title": "Connect U.S. coins with their values",
      "description": "I can show the amount a familiar U.S. coin stands for.",
      "subject": "life_skills",
      "gradeBand": "1",
      "frameworkRefs": [],
      "subDomain": "money",
      "universeRefs": [
        "u.life.aivo.money.1.match-coin-values"
      ],
      "prerequisites": [
        "aivo.life.K.sort-coins-tray"
      ],
      "evidenceStatements": [
        "Match enlarged penny, nickel, dime and quarter examples to 1-, 5-, 10- and 25-cent cards, then correct a mismatched pair by pointing, placement or AAC without relying on coin size as value."
      ]
    },
    {
      "id": "aivo.life.1.trade-single-coin",
      "title": "Choose one coin for an exact small price",
      "description": "I can select the coin whose value matches a store label.",
      "subject": "life_skills",
      "gradeBand": "1",
      "frameworkRefs": [],
      "subDomain": "money",
      "universeRefs": [
        "u.life.aivo.money.1.trade-single-coin"
      ],
      "prerequisites": [
        "aivo.life.1.match-coin-values",
        "aivo.life.K.exchange-coin-item"
      ],
      "evidenceStatements": [
        "In a pretend store with 5-, 10- and 25-cent prices, choose the exact single nickel, dime or quarter replica for each purchase and indicate the match through pointing, sign or AAC."
      ]
    },
    {
      "id": "aivo.life.1.cross-street-steps",
      "title": "Rehearse a supported crossing check",
      "description": "I can use a practiced traffic-check sequence with my trusted crossing helper.",
      "subject": "life_skills",
      "gradeBand": "1",
      "frameworkRefs": [],
      "subDomain": "safety",
      "universeRefs": [
        "u.life.aivo.safety.1.cross-street-steps"
      ],
      "prerequisites": [
        "aivo.life.K.stop-at-signal",
        "aivo.life.1.read-community-symbols"
      ],
      "evidenceStatements": [
        "On a floor map or supervised training area, stop at the curb, check traffic in the locally appropriate directions including turning vehicles with an adult, and indicate wait or cross through point/sign/AAC only after the helper confirms the route is clear."
      ]
    },
    {
      "id": "aivo.life.1.find-safe-helpers",
      "title": "Use a plan for finding help when separated",
      "description": "I can choose a designated way to get help if I cannot find my group.",
      "subject": "life_skills",
      "gradeBand": "1",
      "frameworkRefs": [],
      "subDomain": "safety",
      "universeRefs": [
        "u.life.aivo.safety.1.find-safe-helpers"
      ],
      "prerequisites": [
        "aivo.life.K.match-helper-place",
        "aivo.life.K.use-help-card"
      ],
      "evidenceStatements": [
        "In a fictional lost-child scenario, use a verified school/family plan to identify a designated staffed help point or appropriate helper, communicate the need through sign/AAC and avoid leaving with an unverified person merely because of a badge or appearance."
      ]
    },
    {
      "id": "aivo.life.1.show-identification-info",
      "title": "Share identifying details with an appropriate helper",
      "description": "I can use my information card when a designated helper needs to contact my caregiver.",
      "subject": "life_skills",
      "gradeBand": "1",
      "frameworkRefs": [],
      "subDomain": "safety",
      "universeRefs": [
        "u.life.aivo.safety.1.show-identification-info"
      ],
      "prerequisites": [
        "aivo.life.1.find-safe-helpers"
      ],
      "evidenceStatements": [
        "In a role-play with a known designated helper, present a fictional card or AAC message containing the learner role’s name and caregiver name, and distinguish that context from sharing the details with an unknown online contact."
      ]
    },
    {
      "id": "aivo.life.1.ask-peer-for-turn",
      "title": "Request participation with a peer",
      "description": "I can make a clear request to share a material or take a turn.",
      "subject": "life_skills",
      "gradeBand": "1",
      "frameworkRefs": [],
      "subDomain": "self-advocacy",
      "universeRefs": [
        "u.life.aivo.self-advocacy.1.ask-peer-for-turn"
      ],
      "prerequisites": [
        "aivo.life.K.use-help-card",
        "aivo.life.K.choice-board-selection"
      ],
      "evidenceStatements": [
        "In an accessible peer activity, request a turn or shared material through point/sign/AAC or speech, recognize the response and negotiate a next option without treating a peer’s refusal as an incorrect learner response."
      ]
    },
    {
      "id": "aivo.life.1.report-a-problem",
      "title": "Tell a helper what has gone wrong",
      "description": "I can make a hurt, lost, or broken situation understandable to someone who can help.",
      "subject": "life_skills",
      "gradeBand": "1",
      "frameworkRefs": [],
      "subDomain": "self-advocacy",
      "universeRefs": [
        "u.life.aivo.self-advocacy.1.report-a-problem"
      ],
      "prerequisites": [
        "aivo.life.K.use-help-card",
        "aivo.life.K.avoid-danger-labels"
      ],
      "evidenceStatements": [
        "Given harmless pictures of an injury, lost belonging or broken object, select a designated adult and communicate what/where the problem is using pointing, sign or AAC, distinguishing reporting from touching a depicted hazard."
      ]
    },
    {
      "id": "aivo.life.1.show-preference-reason",
      "title": "Give a reason for a choice",
      "description": "I can connect what I choose with something I like or need.",
      "subject": "life_skills",
      "gradeBand": "1",
      "frameworkRefs": [],
      "subDomain": "self-advocacy",
      "universeRefs": [
        "u.life.aivo.self-advocacy.1.show-preference-reason"
      ],
      "prerequisites": [
        "aivo.life.K.choice-board-selection"
      ],
      "evidenceStatements": [
        "Choose between accessible activities and pair the selection with a meaningful reason symbol, example or AAC message; accept sensory/access reasons and do not require an adult-approved preference."
      ]
    },
    {
      "id": "aivo.life.2.cross-with-signal",
      "title": "Combine a signal with traffic awareness",
      "description": "I can check more than the walk symbol before a supported crossing.",
      "subject": "life_skills",
      "gradeBand": "2",
      "frameworkRefs": [],
      "subDomain": "community-access",
      "universeRefs": [
        "u.life.aivo.community-access.2.cross-with-signal"
      ],
      "prerequisites": [
        "aivo.life.1.cross-street-steps"
      ],
      "evidenceStatements": [
        "In a controlled-crossing simulation, stop, identify the request button where used, wait for the walk indication, then check with the adult for moving/turning traffic before crossing; respond through pointing/AAC and keep the supervision plan in place."
      ]
    },
    {
      "id": "aivo.life.2.find-signs-building",
      "title": "Find facilities through public signs",
      "description": "I can use a building’s signs to locate a restroom or exit.",
      "subject": "life_skills",
      "gradeBand": "2",
      "frameworkRefs": [],
      "subDomain": "community-access",
      "universeRefs": [
        "u.life.aivo.community-access.2.find-signs-building"
      ],
      "prerequisites": [
        "aivo.life.1.read-community-symbols",
        "aivo.life.1.walk-school-route"
      ],
      "evidenceStatements": [
        "On a supervised accessible outing or building simulation, follow restroom and exit signs to the intended place, identify a confusing sign or blocked route and request help through sign/AAC rather than using an unverified exit."
      ]
    },
    {
      "id": "aivo.life.2.request-at-counter",
      "title": "Complete a simple service-counter request",
      "description": "I can make my choice clear to the person serving me and check the item I receive.",
      "subject": "life_skills",
      "gradeBand": "2",
      "frameworkRefs": [],
      "subDomain": "community-access",
      "universeRefs": [
        "u.life.aivo.community-access.2.request-at-counter"
      ],
      "prerequisites": [
        "aivo.life.1.ask-peer-for-turn",
        "aivo.life.K.exchange-coin-item"
      ],
      "evidenceStatements": [
        "At a practice counter, select an available item, communicate the request through a picture, sign or AAC, receive it and check that it matches the selection; ask for correction if it does not."
      ]
    },
    {
      "id": "aivo.life.2.choose-weather-clothing",
      "title": "Match clothing to the day’s conditions",
      "description": "I can choose clothing using what I know about the weather and my own comfort needs.",
      "subject": "life_skills",
      "gradeBand": "2",
      "frameworkRefs": [],
      "subDomain": "daily-living",
      "universeRefs": [
        "u.life.aivo.daily-living.2.choose-weather-clothing"
      ],
      "prerequisites": [
        "aivo.life.1.dress-in-order"
      ],
      "evidenceStatements": [
        "Use a verified local forecast picture or an observation prompt to choose suitable clothing layers from options, indicate the weather-to-choice connection with pointing/AAC, and account for personal sensory/access needs without claiming one outfit fits everyone."
      ]
    },
    {
      "id": "aivo.life.2.fasten-shoes-independently",
      "title": "Make footwear secure with an accessible closure",
      "description": "I can use the fastening that helps my shoes stay ready for movement.",
      "subject": "life_skills",
      "gradeBand": "2",
      "frameworkRefs": [],
      "subDomain": "daily-living",
      "universeRefs": [
        "u.life.aivo.daily-living.2.fasten-shoes-independently"
      ],
      "prerequisites": [
        "aivo.life.K.fasten-buttons-zippers"
      ],
      "evidenceStatements": [
        "On chosen footwear or a practice model, secure laces or an adaptive closure and check that it is fastened, using available grips or AAC-directed assistance; independence means directing the task, not withdrawing necessary motor support."
      ]
    },
    {
      "id": "aivo.life.2.make-cold-snack",
      "title": "Prepare and clear a no-heat snack",
      "description": "I can use a simple food plan to make a snack and leave the space ready afterward.",
      "subject": "life_skills",
      "gradeBand": "2",
      "frameworkRefs": [],
      "subDomain": "daily-living",
      "universeRefs": [
        "u.life.aivo.daily-living.2.make-cold-snack"
      ],
      "prerequisites": [
        "aivo.life.K.wash-dry-hands-routine",
        "aivo.life.K.act-out-routine"
      ],
      "evidenceStatements": [
        "With an approved allergy/feeding plan and safe utensils, follow a no-heat recipe using spreading and pouring, then clean the work surface and return items; point/sign/AAC can sequence and direct the actions."
      ]
    },
    {
      "id": "aivo.life.2.login-logout",
      "title": "Enter and leave a practice account securely",
      "description": "I can use my access method without exposing it and close the session when I finish.",
      "subject": "life_skills",
      "gradeBand": "2",
      "frameworkRefs": [],
      "subDomain": "digital-life",
      "universeRefs": [
        "u.life.aivo.digital-life.2.login-logout"
      ],
      "prerequisites": [
        "aivo.life.1.operate-touch-device",
        "aivo.life.1.ask-before-tapping"
      ],
      "evidenceStatements": [
        "Use a fictional picture/text credential in a supervised practice account, identify the signed-in state and log out afterward; keep the credential private from the audience and allow an accessible authentication method."
      ]
    },
    {
      "id": "aivo.life.2.sort-private-public",
      "title": "Choose an appropriate audience for information",
      "description": "I can notice when a detail needs a trusted-person check before it is shared.",
      "subject": "life_skills",
      "gradeBand": "2",
      "frameworkRefs": [],
      "subDomain": "digital-life",
      "universeRefs": [
        "u.life.aivo.digital-life.2.sort-private-public"
      ],
      "prerequisites": [
        "aivo.life.1.ask-before-tapping",
        "aivo.life.1.show-identification-info"
      ],
      "evidenceStatements": [
        "Sort fictional identifying details such as address/school into needs-permission or appropriate nonsensitive-sharing contexts, explain one choice with symbols/AAC, and recognize that a name can be appropriate for a designated helper but not an unknown online requester."
      ]
    },
    {
      "id": "aivo.life.2.use-learning-app",
      "title": "Follow an app’s learning path with my supports",
      "description": "I can find an assigned activity and use its instructions to make progress.",
      "subject": "life_skills",
      "gradeBand": "2",
      "frameworkRefs": [],
      "subDomain": "digital-life",
      "universeRefs": [
        "u.life.aivo.digital-life.2.use-learning-app"
      ],
      "prerequisites": [
        "aivo.life.1.operate-touch-device",
        "aivo.life.2.login-logout"
      ],
      "evidenceStatements": [
        "In an approved accessible learning app, locate the assigned activity, follow its prompts and use a help/exit control when an instruction is unclear; learner-controlled supports remain available without an adult directing every tap."
      ]
    },
    {
      "id": "aivo.life.2.build-routine-steps",
      "title": "Plan the contents and order of a packed lunch",
      "description": "I can make a picture plan that helps me prepare a lunch correctly.",
      "subject": "life_skills",
      "gradeBand": "2",
      "frameworkRefs": [],
      "subDomain": "everyday-sequencing",
      "universeRefs": [
        "u.life.aivo.everyday-sequencing.2.build-routine-steps"
      ],
      "prerequisites": [
        "aivo.life.1.sequence-five-cards",
        "aivo.life.2.make-cold-snack"
      ],
      "evidenceStatements": [
        "Arrange word/picture actions for an approved lunch plan, pack the corresponding items with required food-storage support and compare the result with the plan through objects or AAC; do not impose a nutritional prescription."
      ]
    },
    {
      "id": "aivo.life.2.fix-scrambled-routine",
      "title": "Explain why a routine’s order matters",
      "description": "I can put a mixed-up routine back together and show a consequence of a missing action.",
      "subject": "life_skills",
      "gradeBand": "2",
      "frameworkRefs": [],
      "subDomain": "everyday-sequencing",
      "universeRefs": [
        "u.life.aivo.everyday-sequencing.2.fix-scrambled-routine"
      ],
      "prerequisites": [
        "aivo.life.1.sequence-five-cards",
        "aivo.life.1.find-missing-step"
      ],
      "evidenceStatements": [
        "Reorder five familiar-routine cards, enact or direct the valid sequence and use props, pointing or AAC to demonstrate a concrete problem caused by omitting one necessary step."
      ]
    },
    {
      "id": "aivo.life.2.full-day-schedule",
      "title": "Use a day plan as a continuing reference",
      "description": "I can find my next activity across a whole day with the cues that help me.",
      "subject": "life_skills",
      "gradeBand": "2",
      "frameworkRefs": [],
      "subDomain": "everyday-sequencing",
      "universeRefs": [
        "u.life.aivo.everyday-sequencing.2.full-day-schedule"
      ],
      "prerequisites": [
        "aivo.life.1.half-day-schedule",
        "aivo.life.2.fix-scrambled-routine"
      ],
      "evidenceStatements": [
        "Across an actual full-day routine, mark activities and transitions on an accessible schedule and locate each next action using a chosen cue system; record supports for planning without a one-reminder limit, and label any compressed staged sequence as rehearsal rather than full-day use."
      ]
    },
    {
      "id": "aivo.life.2.compare-two-prices",
      "title": "Decide which price is higher",
      "description": "I can use two price labels to show which item costs more and which costs less.",
      "subject": "life_skills",
      "gradeBand": "2",
      "frameworkRefs": [],
      "subDomain": "money",
      "universeRefs": [
        "u.life.aivo.money.2.compare-two-prices"
      ],
      "prerequisites": [
        "aivo.life.1.count-pennies-twenty",
        "aivo.life.1.match-coin-values"
      ],
      "evidenceStatements": [
        "Compare two same-currency classroom price tags, select the greater and smaller amount with numerals or coin models, and indicate the reasoning through pointing/sign/AAC without speed scoring."
      ]
    },
    {
      "id": "aivo.life.2.count-mixed-coins",
      "title": "Total a small mixed-coin collection",
      "description": "I can combine different U.S. coin values to find a total.",
      "subject": "life_skills",
      "gradeBand": "2",
      "frameworkRefs": [],
      "subDomain": "money",
      "universeRefs": [
        "u.life.aivo.money.2.count-mixed-coins"
      ],
      "prerequisites": [
        "aivo.life.1.match-coin-values",
        "aivo.life.1.count-pennies-twenty"
      ],
      "evidenceStatements": [
        "Group safe U.S. coin replicas by value, count or calculate a mixed collection totaling no more than one dollar, and show the total through digits, a model or AAC at the learner’s own pace."
      ]
    },
    {
      "id": "aivo.life.2.exact-coins-purchase",
      "title": "Build an exact payment and check the record",
      "description": "I can choose a set of coins that matches a price and keep the purchase record.",
      "subject": "life_skills",
      "gradeBand": "2",
      "frameworkRefs": [],
      "subDomain": "money",
      "universeRefs": [
        "u.life.aivo.money.2.exact-coins-purchase"
      ],
      "prerequisites": [
        "aivo.life.2.count-mixed-coins",
        "aivo.life.2.request-at-counter"
      ],
      "evidenceStatements": [
        "In a practice store, assemble exact U.S. coin payment for a stated price, complete the exchange and receive a mock receipt, then point/sign/AAC to the amount or item that confirms the purchase."
      ]
    },
    {
      "id": "aivo.life.2.know-emergency-number",
      "title": "Keep a caregiver contact reachable",
      "description": "I can find and present the contact information my safety plan uses.",
      "subject": "life_skills",
      "gradeBand": "2",
      "frameworkRefs": [],
      "subDomain": "safety",
      "universeRefs": [
        "u.life.aivo.safety.2.know-emergency-number"
      ],
      "prerequisites": [
        "aivo.life.1.show-identification-info"
      ],
      "evidenceStatements": [
        "In a safe role-play, locate a fictional caregiver number on an ID card or AAC/device record and show or enter it accurately; memorization and public disclosure of the learner’s real number are not required."
      ]
    },
    {
      "id": "aivo.life.2.playground-rules",
      "title": "Use equipment within an accessible safety plan",
      "description": "I can check how a play space should be used before I join the activity.",
      "subject": "life_skills",
      "gradeBand": "2",
      "frameworkRefs": [],
      "subDomain": "safety",
      "universeRefs": [
        "u.life.aivo.safety.2.playground-rules"
      ],
      "prerequisites": [
        "aivo.life.K.avoid-danger-labels",
        "aivo.life.1.report-a-problem"
      ],
      "evidenceStatements": [
        "In a supervised play or picture scenario, apply posted locally verified equipment rules, select an accessible safe use and report a depicted hazard through sign/AAC; necessary supervision and reminders are not removed to test compliance."
      ]
    },
    {
      "id": "aivo.life.2.practice-911-call",
      "title": "Rehearse an emergency call without placing one",
      "description": "I can make an emergency message understandable on a pretend call.",
      "subject": "life_skills",
      "gradeBand": "2",
      "frameworkRefs": [],
      "subDomain": "safety",
      "universeRefs": [
        "u.life.aivo.safety.2.practice-911-call"
      ],
      "prerequisites": [
        "aivo.life.1.report-a-problem",
        "aivo.life.2.know-emergency-number"
      ],
      "evidenceStatements": [
        "On a disconnected training phone or simulator in a U.S. scenario, enter 911, communicate the location, problem and caller identification through an accessible approved method, and remain engaged with the simulated dispatcher’s instructions; never dial a live emergency line for practice."
      ]
    },
    {
      "id": "aivo.life.2.ask-when-unclear",
      "title": "Request a usable explanation",
      "description": "I can tell someone when I need directions shown or repeated in a different way.",
      "subject": "life_skills",
      "gradeBand": "2",
      "frameworkRefs": [],
      "subDomain": "self-advocacy",
      "universeRefs": [
        "u.life.aivo.self-advocacy.2.ask-when-unclear"
      ],
      "prerequisites": [
        "aivo.life.K.use-help-card",
        "aivo.life.1.find-missing-step"
      ],
      "evidenceStatements": [
        "Given an intentionally ambiguous harmless direction, use AAC/sign/text or speech to ask for repetition, a picture or demonstration, then identify the clarified first action rather than guessing."
      ]
    },
    {
      "id": "aivo.life.2.decline-unwanted-help",
      "title": "Keep control of assistance",
      "description": "I can show what I want to do myself and where I do or do not want help.",
      "subject": "life_skills",
      "gradeBand": "2",
      "frameworkRefs": [],
      "subDomain": "self-advocacy",
      "universeRefs": [
        "u.life.aivo.self-advocacy.2.decline-unwanted-help"
      ],
      "prerequisites": [
        "aivo.life.K.use-help-card",
        "aivo.life.1.show-preference-reason"
      ],
      "evidenceStatements": [
        "In a supported task role-play, decline an unnecessary offer through a clear chosen mode, identify the part the learner will direct or do, and request any help still wanted; firmness and safe refusal do not require a particular polite tone."
      ]
    },
    {
      "id": "aivo.life.2.name-own-strengths",
      "title": "Recognize two strengths and a next goal",
      "description": "I can use examples to show what I do well and what I am practicing.",
      "subject": "life_skills",
      "gradeBand": "2",
      "frameworkRefs": [],
      "subDomain": "self-advocacy",
      "universeRefs": [
        "u.life.aivo.self-advocacy.2.name-own-strengths"
      ],
      "prerequisites": [
        "aivo.life.1.show-preference-reason"
      ],
      "evidenceStatements": [
        "Select two strengths supported by learner-chosen work/actions and one practice goal, communicating each with a picture, sign, AAC or text; the goal does not have to be a perceived deficit chosen by an adult."
      ]
    },
    {
      "id": "aivo.life.3.grocery-picture-list",
      "title": "Locate items from a shopping list",
      "description": "I can use a short list to collect the right products for a practice shop.",
      "subject": "life_skills",
      "gradeBand": "3",
      "frameworkRefs": [],
      "subDomain": "community-access",
      "universeRefs": [
        "u.life.aivo.community-access.3.grocery-picture-list"
      ],
      "prerequisites": [
        "aivo.life.2.request-at-counter",
        "aivo.life.1.find-places-map"
      ],
      "evidenceStatements": [
        "In a simulated or supervised grocery setting, locate three listed products using labels/pictures, check each against the list and place or direct it into the cart; communicate a missing item through sign, AAC or speech."
      ]
    },
    {
      "id": "aivo.life.3.identify-store-helpers",
      "title": "Find a verified service contact",
      "description": "I can use a store’s help arrangements to reach someone who can answer my question.",
      "subject": "life_skills",
      "gradeBand": "3",
      "frameworkRefs": [],
      "subDomain": "community-access",
      "universeRefs": [
        "u.life.aivo.community-access.3.identify-store-helpers"
      ],
      "prerequisites": [
        "aivo.life.1.find-safe-helpers",
        "aivo.life.2.request-at-counter"
      ],
      "evidenceStatements": [
        "In a mock store, use a staffed service desk and verified role information to locate an employee, ask a product-location question through speech/sign/AAC, and distinguish that help request from leaving with someone based only on a uniform or badge."
      ]
    },
    {
      "id": "aivo.life.3.use-public-library",
      "title": "Borrow through a library’s process",
      "description": "I can select a book and use the library’s checkout steps to borrow it.",
      "subject": "life_skills",
      "gradeBand": "3",
      "frameworkRefs": [],
      "subDomain": "community-access",
      "universeRefs": [
        "u.life.aivo.community-access.3.use-public-library"
      ],
      "prerequisites": [
        "aivo.life.2.request-at-counter",
        "aivo.life.1.read-community-symbols"
      ],
      "evidenceStatements": [
        "In a practice checkout or supervised library visit, choose an accessible book, present the appropriate borrower credential, complete the desk/self-checkout sequence and identify the return information using text, symbols or AAC."
      ]
    },
    {
      "id": "aivo.life.3.make-simple-meal",
      "title": "Assemble a no-cook meal",
      "description": "I can prepare my work area and put together a meal that needs no heating.",
      "subject": "life_skills",
      "gradeBand": "3",
      "frameworkRefs": [],
      "subDomain": "daily-living",
      "universeRefs": [
        "u.life.aivo.daily-living.3.make-simple-meal"
      ],
      "prerequisites": [
        "aivo.life.2.make-cold-snack",
        "aivo.life.K.wash-dry-hands-routine"
      ],
      "evidenceStatements": [
        "With an approved four-step sandwich or equivalent recipe, gather ingredients and tools, clean hands/work area, assemble the meal and store ingredients appropriately; use adapted tools or AAC-directed assistance and follow the supplied allergy/feeding plan."
      ]
    },
    {
      "id": "aivo.life.3.morning-hygiene-checklist",
      "title": "Check a personal-care routine",
      "description": "I can use my list to see which getting-ready actions I have completed.",
      "subject": "life_skills",
      "gradeBand": "3",
      "frameworkRefs": [],
      "subDomain": "daily-living",
      "universeRefs": [
        "u.life.aivo.daily-living.3.morning-hygiene-checklist"
      ],
      "prerequisites": [
        "aivo.life.1.brush-teeth-timer",
        "aivo.life.1.dress-in-order"
      ],
      "evidenceStatements": [
        "Follow an accessible checklist covering face care, teeth and hair, mark completed actions and identify an unfinished one through AAC, symbols or text; demonstration on models or a fictional routine can protect privacy."
      ]
    },
    {
      "id": "aivo.life.3.sort-load-laundry",
      "title": "Prepare clothes for a supported wash",
      "description": "I can group laundry using its care instructions and help load the machine safely.",
      "subject": "life_skills",
      "gradeBand": "3",
      "frameworkRefs": [],
      "subDomain": "daily-living",
      "universeRefs": [
        "u.life.aivo.daily-living.3.sort-load-laundry"
      ],
      "prerequisites": [
        "aivo.life.1.tidy-labeled-space"
      ],
      "evidenceStatements": [
        "With clean practice garments, use supplied care-label guidance to separate suitable light/dark groups, check pockets and load or direct an unplugged training washer; a designated adult handles operating controls and all laundry chemicals."
      ]
    },
    {
      "id": "aivo.life.3.get-help-popups",
      "title": "Respond to an unexpected screen problem",
      "description": "I can pause an unfamiliar screen action and show a helper what needs checking.",
      "subject": "life_skills",
      "gradeBand": "3",
      "frameworkRefs": [],
      "subDomain": "digital-life",
      "universeRefs": [
        "u.life.aivo.digital-life.3.get-help-popups"
      ],
      "prerequisites": [
        "aivo.life.1.ask-before-tapping"
      ],
      "evidenceStatements": [
        "In a mock app containing an error, unexpected pop-up or upsetting image, avoid unfamiliar buttons, use the approved help route and describe or point to the concern through AAC, gesture or text without sharing private information."
      ]
    },
    {
      "id": "aivo.life.3.message-known-person",
      "title": "Make a useful message for a known recipient",
      "description": "I can tell someone I know what I need them to understand in an approved message.",
      "subject": "life_skills",
      "gradeBand": "3",
      "frameworkRefs": [],
      "subDomain": "digital-life",
      "universeRefs": [
        "u.life.aivo.digital-life.3.message-known-person"
      ],
      "prerequisites": [
        "aivo.life.1.ask-before-tapping",
        "aivo.life.1.report-a-problem"
      ],
      "evidenceStatements": [
        "In a closed classroom messaging simulator, select the verified intended practice recipient, compose a clear request/update through text, dictation or AAC, check privacy and tone, then complete the simulated send and verify that the intended practice recipient receives the correct message."
      ]
    },
    {
      "id": "aivo.life.3.spot-ads-in-apps",
      "title": "Separate promotion from app activity",
      "description": "I can recognize when a screen is trying to sell me something.",
      "subject": "life_skills",
      "gradeBand": "3",
      "frameworkRefs": [],
      "subDomain": "digital-life",
      "universeRefs": [
        "u.life.aivo.digital-life.3.spot-ads-in-apps"
      ],
      "prerequisites": [
        "aivo.life.1.ask-before-tapping"
      ],
      "evidenceStatements": [
        "On labeled mock screens, mark advertisement cues such as a sponsored label or purchase offer, distinguish them from the task controls and choose a safe way to skip or ask for help without opening the promotion."
      ]
    },
    {
      "id": "aivo.life.3.before-after-timeline",
      "title": "Place daily events on a timeline",
      "description": "I can show how familiar events fit before and after one another.",
      "subject": "life_skills",
      "gradeBand": "3",
      "frameworkRefs": [],
      "subDomain": "everyday-sequencing",
      "universeRefs": [
        "u.life.aivo.everyday-sequencing.3.before-after-timeline"
      ],
      "prerequisites": [
        "aivo.life.2.build-routine-steps"
      ],
      "evidenceStatements": [
        "Arrange lunch, recess, class and dismissal cards on a given day timeline, then locate an added event using two before/after clues; explain with pointing, sign, AAC or text."
      ]
    },
    {
      "id": "aivo.life.3.checklist-class-job",
      "title": "Run a class job from a checklist",
      "description": "I can use a checklist to keep a classroom job moving without someone telling me each next step.",
      "subject": "life_skills",
      "gradeBand": "3",
      "frameworkRefs": [],
      "subDomain": "everyday-sequencing",
      "universeRefs": [
        "u.life.aivo.everyday-sequencing.3.checklist-class-job"
      ],
      "prerequisites": [
        "aivo.life.1.sequence-five-cards",
        "aivo.life.2.ask-when-unclear"
      ],
      "evidenceStatements": [
        "Carry out or direct an accessible multistep materials job, check each step and identify a missing resource from the checklist; assess self-directed sequencing while retaining mobility, communication and agreed access assistance."
      ]
    },
    {
      "id": "aivo.life.3.write-task-steps",
      "title": "Make directions another learner can follow",
      "description": "I can describe a familiar job clearly enough for someone else to try it.",
      "subject": "life_skills",
      "gradeBand": "3",
      "frameworkRefs": [],
      "subDomain": "everyday-sequencing",
      "universeRefs": [
        "u.life.aivo.everyday-sequencing.3.write-task-steps"
      ],
      "prerequisites": [
        "aivo.life.1.sequence-five-cards"
      ],
      "evidenceStatements": [
        "Compose ordered directions by writing, dictating, symbols or AAC, give them to a partner in a controlled accessible task, and identify an omitted object or unclear action; revise that part and retest until the partner can complete the intended sequence."
      ]
    },
    {
      "id": "aivo.life.3.check-change-five",
      "title": "Check change from a small payment",
      "description": "I can count from a purchase price to the amount paid to check the change.",
      "subject": "life_skills",
      "gradeBand": "3",
      "frameworkRefs": [],
      "subDomain": "money",
      "universeRefs": [
        "u.life.aivo.money.3.check-change-five"
      ],
      "prerequisites": [
        "aivo.life.2.count-mixed-coins",
        "aivo.life.2.exact-coins-purchase"
      ],
      "evidenceStatements": [
        "For a pretend purchase paid with a five-dollar bill, count on from a supplied price to five dollars using currency replicas, compare the result with the offered change and indicate any mismatch through digits, AAC or speech."
      ]
    },
    {
      "id": "aivo.life.3.needs-versus-wants",
      "title": "Make a small purchase fit a purpose",
      "description": "I can explain which purchase matters for a stated situation while staying within my limit.",
      "subject": "life_skills",
      "gradeBand": "3",
      "frameworkRefs": [],
      "subDomain": "money",
      "universeRefs": [
        "u.life.aivo.money.3.needs-versus-wants"
      ],
      "prerequisites": [
        "aivo.life.2.compare-two-prices"
      ],
      "evidenceStatements": [
        "Given a fictional situation and a five-dollar limit, distinguish a need in that context from an optional want, select an affordable item and justify the choice with prices and the situation through text, symbols or AAC."
      ]
    },
    {
      "id": "aivo.life.3.pay-dollars-cents",
      "title": "Combine bills and coins for a price",
      "description": "I can build a pretend payment using both dollars and cents.",
      "subject": "life_skills",
      "gradeBand": "3",
      "frameworkRefs": [],
      "subDomain": "money",
      "universeRefs": [
        "u.life.aivo.money.3.pay-dollars-cents"
      ],
      "prerequisites": [
        "aivo.life.2.count-mixed-coins"
      ],
      "evidenceStatements": [
        "For prices up to five dollars, assemble an exact amount with safe U.S. bill/coin replicas, state or select its total and verify it against the label using an untimed calculation aid if needed."
      ]
    },
    {
      "id": "aivo.life.3.family-emergency-plan",
      "title": "Make an emergency plan usable",
      "description": "I can show where my household would meet and how I would reach our contact.",
      "subject": "life_skills",
      "gradeBand": "3",
      "frameworkRefs": [],
      "subDomain": "safety",
      "universeRefs": [
        "u.life.aivo.safety.3.family-emergency-plan"
      ],
      "prerequisites": [
        "aivo.life.1.find-safe-helpers",
        "aivo.life.K.fire-drill-routine"
      ],
      "evidenceStatements": [
        "Complete a fictional or voluntarily supplied accessible household plan with a designated meeting place, contact route and individual assistance need; demonstrate finding the plan and communicating its key information through AAC, symbols or text."
      ]
    },
    {
      "id": "aivo.life.3.handle-sharp-tools",
      "title": "Use a safe tool-handling routine",
      "description": "I can prepare a safe space and follow the agreed handling steps for a cutting tool.",
      "subject": "life_skills",
      "gradeBand": "3",
      "frameworkRefs": [],
      "subDomain": "safety",
      "universeRefs": [
        "u.life.aivo.safety.3.handle-sharp-tools"
      ],
      "prerequisites": [
        "aivo.life.K.avoid-danger-labels",
        "aivo.life.1.report-a-problem"
      ],
      "evidenceStatements": [
        "On a stable practice surface, select an approved age-appropriate tool, orient it for the demonstrated safe cutting action, keep hands clear and pass it by its handle; stop and request assistance for an unsafe setup through AAC or speech."
      ]
    },
    {
      "id": "aivo.life.3.medicine-safety-rules",
      "title": "Follow the approved medicine-help plan",
      "description": "I can keep medicine decisions with the designated adult and ask when something is uncertain.",
      "subject": "life_skills",
      "gradeBand": "3",
      "frameworkRefs": [],
      "subDomain": "safety",
      "universeRefs": [
        "u.life.aivo.safety.3.medicine-safety-rules"
      ],
      "prerequisites": [
        "aivo.life.K.avoid-danger-labels",
        "aivo.life.1.report-a-problem"
      ],
      "evidenceStatements": [
        "With inert mock packages, distinguish a prescribed/approved supervised routine from sharing or guessing, reject an unverified offer and communicate the uncertainty to a designated caregiver or qualified professional through AAC, sign or speech."
      ]
    },
    {
      "id": "aivo.life.3.ask-for-more-time",
      "title": "Request a useful change to instructions",
      "description": "I can tell someone when I need them to explain differently or give me more processing time.",
      "subject": "life_skills",
      "gradeBand": "3",
      "frameworkRefs": [],
      "subDomain": "self-advocacy",
      "universeRefs": [
        "u.life.aivo.self-advocacy.3.ask-for-more-time"
      ],
      "prerequisites": [
        "aivo.life.K.use-help-card",
        "aivo.life.1.show-preference-reason"
      ],
      "evidenceStatements": [
        "In a chosen learning task, identify a confusing or hurried instruction and request a repeat, rephrase or additional time through AAC/sign/text/speech, then check whether the changed explanation makes the next action clear."
      ]
    },
    {
      "id": "aivo.life.3.describe-what-helps",
      "title": "Explain an effective learning support",
      "description": "I can connect a support I choose with the part of learning it helps me do.",
      "subject": "life_skills",
      "gradeBand": "3",
      "frameworkRefs": [],
      "subDomain": "self-advocacy",
      "universeRefs": [
        "u.life.aivo.self-advocacy.3.describe-what-helps"
      ],
      "prerequisites": [
        "aivo.life.2.name-own-strengths",
        "aivo.life.K.request-break-card"
      ],
      "evidenceStatements": [
        "Select a useful support such as quiet space, seating, a visual guide or a planning cue, illustrate how it helps a particular task and communicate the request through AAC, a sample or text without requiring diagnosis disclosure."
      ]
    },
    {
      "id": "aivo.life.3.state-feelings-wants",
      "title": "Communicate a need during a disagreement",
      "description": "I can explain what I am experiencing and what I would like to happen next.",
      "subject": "life_skills",
      "gradeBand": "3",
      "frameworkRefs": [],
      "subDomain": "self-advocacy",
      "universeRefs": [
        "u.life.aivo.self-advocacy.3.state-feelings-wants"
      ],
      "prerequisites": [
        "aivo.life.2.name-own-strengths",
        "aivo.life.1.report-a-problem"
      ],
      "evidenceStatements": [
        "In a fictional small conflict, produce an I-statement or equivalent AAC message linking a feeling/experience with a request, then identify when adult support is needed; a calm appearance and disclosure of actual emotions are not required."
      ]
    },
    {
      "id": "aivo.life.4.complete-checkout",
      "title": "Complete a practice purchase",
      "description": "I can check the items, payment, and belongings as I move through a checkout.",
      "subject": "life_skills",
      "gradeBand": "4",
      "frameworkRefs": [],
      "subDomain": "community-access",
      "universeRefs": [
        "u.life.aivo.community-access.4.complete-checkout"
      ],
      "prerequisites": [
        "aivo.life.3.grocery-picture-list",
        "aivo.life.3.pay-dollars-cents"
      ],
      "evidenceStatements": [
        "In a mock checkout, use an accessible waiting arrangement, present the selected items and payment, check change/receipt and collect bags; communicate a discrepancy through AAC, speech or text without making speed or standing tolerance a criterion."
      ]
    },
    {
      "id": "aivo.life.4.find-aisle-directory",
      "title": "Find an item through store information",
      "description": "I can use a store’s signs or help service to decide where to look next.",
      "subject": "life_skills",
      "gradeBand": "4",
      "frameworkRefs": [],
      "subDomain": "community-access",
      "universeRefs": [
        "u.life.aivo.community-access.4.find-aisle-directory"
      ],
      "prerequisites": [
        "aivo.life.3.grocery-picture-list",
        "aivo.life.3.identify-store-helpers"
      ],
      "evidenceStatements": [
        "On a fictional store map with aisle signs, locate a listed product category, select a route and use a prepared AAC/text question at the verified help desk if the directory is insufficient."
      ]
    },
    {
      "id": "aivo.life.4.plan-short-outing",
      "title": "Prepare a practical local outing",
      "description": "I can choose a destination and work out what will help the trip go well.",
      "subject": "life_skills",
      "gradeBand": "4",
      "frameworkRefs": [],
      "subDomain": "community-access",
      "universeRefs": [
        "u.life.aivo.community-access.4.plan-short-outing"
      ],
      "prerequisites": [
        "aivo.life.1.find-places-map",
        "aivo.life.3.family-emergency-plan"
      ],
      "evidenceStatements": [
        "Create a plan for a fictional short outing naming the purpose, accessible route, supplies, support/contact arrangement and one contingency, using a map, symbols, AAC or text; verify actual location details before a real visit."
      ]
    },
    {
      "id": "aivo.life.4.heat-food-microwave",
      "title": "Follow safe microwave-heating instructions",
      "description": "I can use the supplied heating directions and check that food is ready to handle.",
      "subject": "life_skills",
      "gradeBand": "4",
      "frameworkRefs": [],
      "subDomain": "daily-living",
      "universeRefs": [
        "u.life.aivo.daily-living.4.heat-food-microwave"
      ],
      "prerequisites": [
        "aivo.life.3.make-simple-meal",
        "aivo.life.K.avoid-danger-labels"
      ],
      "evidenceStatements": [
        "With a disconnected training appliance or supervised approved task, select a microwave-suitable container, enter the verified settings, follow stirring/standing instructions and use the designated adult’s safe handling/temperature check before eating."
      ]
    },
    {
      "id": "aivo.life.4.restock-hygiene-kit",
      "title": "Notice supplies that need replacing",
      "description": "I can check my care supplies and make a useful refill list.",
      "subject": "life_skills",
      "gradeBand": "4",
      "frameworkRefs": [],
      "subDomain": "daily-living",
      "universeRefs": [
        "u.life.aivo.daily-living.4.restock-hygiene-kit"
      ],
      "prerequisites": [
        "aivo.life.3.morning-hygiene-checklist"
      ],
      "evidenceStatements": [
        "At a chosen weekly check, compare fictional or private kit contents with a supplied stock guide, identify items approaching the refill point and record quantities through symbols, AAC or text without exposing personal health details."
      ]
    },
    {
      "id": "aivo.life.4.weekly-chore-chart",
      "title": "Track a recurring household job",
      "description": "I can use a chart to remember a chosen job and notice when it needs another plan.",
      "subject": "life_skills",
      "gradeBand": "4",
      "frameworkRefs": [],
      "subDomain": "daily-living",
      "universeRefs": [
        "u.life.aivo.daily-living.4.weekly-chore-chart"
      ],
      "prerequisites": [
        "aivo.life.3.checklist-class-job"
      ],
      "evidenceStatements": [
        "Complete or direct an accessible agreed chore across four weekly check-ins, mark dated evidence and identify a missed/blocked occasion with a revised plan; assess real repeated practice separately from a compressed simulation."
      ]
    },
    {
      "id": "aivo.life.4.create-strong-password",
      "title": "Build and protect a practice password",
      "description": "I can make a hard-to-guess sign-in secret that meets the supplied account rules.",
      "subject": "life_skills",
      "gradeBand": "4",
      "frameworkRefs": [],
      "subDomain": "digital-life",
      "universeRefs": [
        "u.life.aivo.digital-life.4.create-strong-password"
      ],
      "prerequisites": [
        "aivo.life.1.ask-before-tapping",
        "aivo.life.3.get-help-popups"
      ],
      "evidenceStatements": [
        "Using a fake account, create a unique long passphrase meeting current supplied policy, reject personal-information examples and choose a safe storage/recovery approach; show why it should not be posted, reused or sent to an unverified requester."
      ]
    },
    {
      "id": "aivo.life.4.respond-mean-messages",
      "title": "Use a supported response to online harm",
      "description": "I can save what a helper needs to understand a hurtful message and choose a safe next step.",
      "subject": "life_skills",
      "gradeBand": "4",
      "frameworkRefs": [],
      "subDomain": "digital-life",
      "universeRefs": [
        "u.life.aivo.digital-life.4.respond-mean-messages"
      ],
      "prerequisites": [
        "aivo.life.3.get-help-popups",
        "aivo.life.3.message-known-person"
      ],
      "evidenceStatements": [
        "In a mock conversation, avoid escalating a harmful exchange, preserve appropriate evidence, use the approved block/report/help route and communicate the concern through AAC, text or speech; urgent threats follow the verified local safety plan."
      ]
    },
    {
      "id": "aivo.life.4.safe-search-basics",
      "title": "Choose a search result that fits a question",
      "description": "I can use a supported search setup and check whether a result answers what I asked.",
      "subject": "life_skills",
      "gradeBand": "4",
      "frameworkRefs": [],
      "subDomain": "digital-life",
      "universeRefs": [
        "u.life.aivo.digital-life.4.safe-search-basics"
      ],
      "prerequisites": [
        "aivo.life.3.spot-ads-in-apps",
        "aivo.life.3.get-help-popups"
      ],
      "evidenceStatements": [
        "On a supervised mock search page with safe-search settings shown, select relevant keywords, distinguish ads from results and choose the result whose preview matches the question; seek help for unsuitable material, since filtering is imperfect."
      ]
    },
    {
      "id": "aivo.life.4.order-around-fixed-event",
      "title": "Fit tasks around an appointment",
      "description": "I can arrange my available time so a fixed event and my other tasks can work together.",
      "subject": "life_skills",
      "gradeBand": "4",
      "frameworkRefs": [],
      "subDomain": "everyday-sequencing",
      "universeRefs": [
        "u.life.aivo.everyday-sequencing.4.order-around-fixed-event"
      ],
      "prerequisites": [
        "aivo.life.3.before-after-timeline"
      ],
      "evidenceStatements": [
        "Given a fixed event and realistic task-duration estimates, place three flexible tasks around it with travel/rest/access allowances and explain one order choice through a timeline, AAC or text; no timed completion test is used."
      ]
    },
    {
      "id": "aivo.life.4.reroute-blocked-step",
      "title": "Continue when one action is unavailable",
      "description": "I can choose another useful step while keeping track of what I need to return to.",
      "subject": "life_skills",
      "gradeBand": "4",
      "frameworkRefs": [],
      "subDomain": "everyday-sequencing",
      "universeRefs": [
        "u.life.aivo.everyday-sequencing.4.reroute-blocked-step"
      ],
      "prerequisites": [
        "aivo.life.3.checklist-class-job",
        "aivo.life.3.write-task-steps"
      ],
      "evidenceStatements": [
        "In a task with a missing material, identify which actions truly depend on it, choose an available independent action and mark the blocked step for return; ask for help through AAC/sign/text if no safe continuation exists."
      ]
    },
    {
      "id": "aivo.life.4.test-instructions-peer",
      "title": "Improve directions from a trial",
      "description": "I can watch how someone uses my directions and clarify the parts that cause trouble.",
      "subject": "life_skills",
      "gradeBand": "4",
      "frameworkRefs": [],
      "subDomain": "everyday-sequencing",
      "universeRefs": [
        "u.life.aivo.everyday-sequencing.4.test-instructions-peer"
      ],
      "prerequisites": [
        "aivo.life.3.write-task-steps"
      ],
      "evidenceStatements": [
        "Prepare six to eight ordered steps, observe a consenting partner try an accessible controlled task, record a confusing action and revise its wording/picture, then test whether the revision resolves the problem."
      ]
    },
    {
      "id": "aivo.life.4.add-two-prices",
      "title": "Check a two-item total",
      "description": "I can work out whether the money available covers both things I want to buy.",
      "subject": "life_skills",
      "gradeBand": "4",
      "frameworkRefs": [],
      "subDomain": "money",
      "universeRefs": [
        "u.life.aivo.money.4.add-two-prices"
      ],
      "prerequisites": [
        "aivo.life.3.pay-dollars-cents",
        "aivo.life.3.needs-versus-wants"
      ],
      "evidenceStatements": [
        "Add two supplied prices with an accessible calculation method, compare the final stated total with ten dollars and decide whether both items are affordable; include any explicitly supplied tax/fee and indicate a shortage through digits or AAC."
      ]
    },
    {
      "id": "aivo.life.4.next-dollar-strategy",
      "title": "Pay a small price with whole dollars",
      "description": "I can choose enough dollar bills for a price and then check the change.",
      "subject": "life_skills",
      "gradeBand": "4",
      "frameworkRefs": [],
      "subDomain": "money",
      "universeRefs": [
        "u.life.aivo.money.4.next-dollar-strategy"
      ],
      "prerequisites": [
        "aivo.life.3.check-change-five",
        "aivo.life.3.pay-dollars-cents"
      ],
      "evidenceStatements": [
        "For a nonwhole-dollar price, select the next whole-dollar amount using safe replicas, show that it covers the price and verify the expected change; for a whole-dollar price, recognize that an extra dollar is unnecessary."
      ]
    },
    {
      "id": "aivo.life.4.savings-jar-goal",
      "title": "Track progress toward a chosen purchase",
      "description": "I can keep a record that shows how much more I need for my savings goal.",
      "subject": "life_skills",
      "gradeBand": "4",
      "frameworkRefs": [],
      "subDomain": "money",
      "universeRefs": [
        "u.life.aivo.money.4.savings-jar-goal"
      ],
      "prerequisites": [
        "aivo.life.3.needs-versus-wants",
        "aivo.life.4.add-two-prices"
      ],
      "evidenceStatements": [
        "Maintain a fictional or voluntarily chosen weekly savings record with deposits and withdrawals, update the balance and remaining amount, and identify the first entry that covers the stated goal price; revise the target calculation if the price changes, using AAC, a calculator or a spreadsheet."
      ]
    },
    {
      "id": "aivo.life.4.bike-safety-basics",
      "title": "Prepare for a supported cycle ride",
      "description": "I can check my cycling equipment and communicate changes of direction on an approved route.",
      "subject": "life_skills",
      "gradeBand": "4",
      "frameworkRefs": [],
      "subDomain": "safety",
      "universeRefs": [
        "u.life.aivo.safety.4.bike-safety-basics"
      ],
      "prerequisites": [
        "aivo.life.1.cross-street-steps",
        "aivo.life.3.family-emergency-plan"
      ],
      "evidenceStatements": [
        "In a traffic-free training area with agreed support, check helmet fit and cycle condition against verified guidance, demonstrate safe signaling or an approved accessible equivalent, and identify where the local riding rules permit the planned route."
      ]
    },
    {
      "id": "aivo.life.4.body-safety-reporting",
      "title": "Communicate and report a body boundary",
      "description": "I can tell a trusted helper about unwanted touch and make my boundary understood.",
      "subject": "life_skills",
      "gradeBand": "4",
      "frameworkRefs": [],
      "subDomain": "safety",
      "universeRefs": [
        "u.life.aivo.safety.4.body-safety-reporting"
      ],
      "prerequisites": [
        "aivo.life.1.report-a-problem",
        "aivo.life.K.use-help-card"
      ],
      "evidenceStatements": [
        "In non-graphic fictional scenarios, identify a personal boundary, communicate stop/no/help through AAC, sign or speech and choose a trusted reporting route, including another helper if the first does not respond."
      ]
    },
    {
      "id": "aivo.life.4.severe-weather-drill",
      "title": "Follow a verified shelter plan",
      "description": "I can use our local shelter instructions when the practiced weather alert occurs.",
      "subject": "life_skills",
      "gradeBand": "4",
      "frameworkRefs": [],
      "subDomain": "safety",
      "universeRefs": [
        "u.life.aivo.safety.4.severe-weather-drill"
      ],
      "prerequisites": [
        "aivo.life.K.fire-drill-routine",
        "aivo.life.3.family-emergency-plan"
      ],
      "evidenceStatements": [
        "In an announced accessible drill, identify the specific weather cue, follow the verified route to the designated shelter and use the locally instructed protective position with required assistance; indicate any blocked route or access need through AAC."
      ]
    },
    {
      "id": "aivo.life.4.explain-own-supports",
      "title": "Make a support request understandable",
      "description": "I can explain what a support does for me in a particular activity.",
      "subject": "life_skills",
      "gradeBand": "4",
      "frameworkRefs": [],
      "subDomain": "self-advocacy",
      "universeRefs": [
        "u.life.aivo.self-advocacy.4.explain-own-supports"
      ],
      "prerequisites": [
        "aivo.life.3.describe-what-helps"
      ],
      "evidenceStatements": [
        "Choose two classroom supports, connect each to a concrete task barrier and communicate how it should be provided using a demonstration, AAC, text or speech; disclosure of a diagnosis is optional."
      ]
    },
    {
      "id": "aivo.life.4.set-track-goal",
      "title": "Review progress on a personal goal",
      "description": "I can use evidence from regular check-ins to decide how to keep working toward my goal.",
      "subject": "life_skills",
      "gradeBand": "4",
      "frameworkRefs": [],
      "subDomain": "self-advocacy",
      "universeRefs": [
        "u.life.aivo.self-advocacy.4.set-track-goal"
      ],
      "prerequisites": [
        "aivo.life.2.name-own-strengths",
        "aivo.life.3.describe-what-helps"
      ],
      "evidenceStatements": [
        "Co-select a specific attainable goal, define observable progress evidence and review four weekly records to retain or adjust one action/support; distinguish actual month-long evidence from an exercise using fictional records."
      ]
    },
    {
      "id": "aivo.life.4.speak-up-unfair",
      "title": "Ask for a fairer arrangement",
      "description": "I can explain what seems unfair and propose a change that would help.",
      "subject": "life_skills",
      "gradeBand": "4",
      "frameworkRefs": [],
      "subDomain": "self-advocacy",
      "universeRefs": [
        "u.life.aivo.self-advocacy.4.speak-up-unfair"
      ],
      "prerequisites": [
        "aivo.life.3.state-feelings-wants",
        "aivo.life.3.ask-for-more-time"
      ],
      "evidenceStatements": [
        "In a fictional classroom situation, describe the relevant event, request a specific adjustment and identify an escalation/support route through AAC, writing, sign or speech; a firm tone and choosing a helper instead of direct confrontation are acceptable."
      ]
    },
    {
      "id": "aivo.life.5.order-from-menu",
      "title": "Manage a practice restaurant order",
      "description": "I can choose a meal, make the order clear, and check its final cost.",
      "subject": "life_skills",
      "gradeBand": "5",
      "frameworkRefs": [],
      "subDomain": "community-access",
      "universeRefs": [
        "u.life.aivo.community-access.5.order-from-menu"
      ],
      "prerequisites": [
        "aivo.life.4.complete-checkout",
        "aivo.life.3.make-simple-meal"
      ],
      "evidenceStatements": [
        "In a mock restaurant, use a text/picture menu to choose an appropriate meal, communicate the order and any approved dietary question through AAC or speech, then check the supplied bill and complete a pretend payment."
      ]
    },
    {
      "id": "aivo.life.5.plan-around-hours",
      "title": "Check whether a visit will fit",
      "description": "I can compare a place’s opening times with the time I have available.",
      "subject": "life_skills",
      "gradeBand": "5",
      "frameworkRefs": [],
      "subDomain": "community-access",
      "universeRefs": [
        "u.life.aivo.community-access.5.plan-around-hours"
      ],
      "prerequisites": [
        "aivo.life.4.plan-short-outing",
        "aivo.life.4.order-around-fixed-event"
      ],
      "evidenceStatements": [
        "From a dated fictional hours notice, choose a visit window allowing travel and the planned activity, identify a closed-day or last-entry conflict and propose a feasible alternative through a schedule, AAC or text."
      ]
    },
    {
      "id": "aivo.life.5.read-bus-map",
      "title": "Find the route for a simple journey",
      "description": "I can connect my destination with the bus service and boarding point that reach it.",
      "subject": "life_skills",
      "gradeBand": "5",
      "frameworkRefs": [],
      "subDomain": "community-access",
      "universeRefs": [
        "u.life.aivo.community-access.5.read-bus-map"
      ],
      "prerequisites": [
        "aivo.life.1.find-places-map",
        "aivo.life.4.plan-short-outing"
      ],
      "evidenceStatements": [
        "On a supplied route map, identify the correct line, travel direction, boarding stop and destination stop, then mark the sequence and explain it using a map, AAC or text; identify when a transfer or accessible stop needs further checking."
      ]
    },
    {
      "id": "aivo.life.5.follow-written-recipe",
      "title": "Prepare food from a short recipe",
      "description": "I can turn a recipe’s amounts and instructions into a workable snack-making sequence.",
      "subject": "life_skills",
      "gradeBand": "5",
      "frameworkRefs": [],
      "subDomain": "daily-living",
      "universeRefs": [
        "u.life.aivo.daily-living.5.follow-written-recipe"
      ],
      "prerequisites": [
        "aivo.life.3.make-simple-meal",
        "aivo.life.3.write-task-steps"
      ],
      "evidenceStatements": [
        "Use a verified four-to-six-step recipe, gather safe ingredients/tools, measure the specified amounts with accessible cups/spoons and complete or direct each action; compare the result with the recipe and follow the individual feeding/allergy plan."
      ]
    },
    {
      "id": "aivo.life.5.laundry-start-to-finish",
      "title": "Manage a supported laundry cycle",
      "description": "I can use the care guidance to take clothes from sorting through putting away.",
      "subject": "life_skills",
      "gradeBand": "5",
      "frameworkRefs": [],
      "subDomain": "daily-living",
      "universeRefs": [
        "u.life.aivo.daily-living.5.laundry-start-to-finish"
      ],
      "prerequisites": [
        "aivo.life.3.sort-load-laundry"
      ],
      "evidenceStatements": [
        "With approved appliances or a complete simulation, read supplied care settings, select the appropriate wash/dry method, handle detergent only under the supervision plan, then fold and store garments; explain one care-label exception through AAC or text."
      ]
    },
    {
      "id": "aivo.life.5.plan-balanced-plate",
      "title": "Use a food guide to plan a meal",
      "description": "I can choose foods that work together for a meal and check them against the supplied guide.",
      "subject": "life_skills",
      "gradeBand": "5",
      "frameworkRefs": [],
      "subDomain": "daily-living",
      "universeRefs": [
        "u.life.aivo.daily-living.5.plan-balanced-plate"
      ],
      "prerequisites": [
        "aivo.life.3.make-simple-meal"
      ],
      "evidenceStatements": [
        "Using an age-appropriate verified food-group guide and a fictional or approved dietary plan, select an accessible meal, identify the represented groups and make one justified adjustment through food pictures, AAC or text."
      ]
    },
    {
      "id": "aivo.life.5.judge-website-trust",
      "title": "Check a page’s basis for a claim",
      "description": "I can look for evidence about who made a page and whether its information fits my question.",
      "subject": "life_skills",
      "gradeBand": "5",
      "frameworkRefs": [],
      "subDomain": "digital-life",
      "universeRefs": [
        "u.life.aivo.digital-life.5.judge-website-trust"
      ],
      "prerequisites": [
        "aivo.life.4.safe-search-basics",
        "aivo.life.3.spot-ads-in-apps"
      ],
      "evidenceStatements": [
        "Inspect two mock pages for identifiable authorship, date/context, purpose and supporting evidence, trace one claim to an independent credible source and justify the better-supported choice through annotations, AAC or text."
      ]
    },
    {
      "id": "aivo.life.5.organize-digital-files",
      "title": "Keep digital work retrievable",
      "description": "I can give my files a useful place and name so I can find the right version later.",
      "subject": "life_skills",
      "gradeBand": "5",
      "frameworkRefs": [],
      "subDomain": "digital-life",
      "universeRefs": [
        "u.life.aivo.digital-life.5.organize-digital-files"
      ],
      "prerequisites": [
        "aivo.life.1.operate-touch-device",
        "aivo.life.2.login-logout"
      ],
      "evidenceStatements": [
        "Save a practice document to a chosen folder, use a meaningful filename, retrieve it through navigation or search and distinguish it from a deliberately similar older copy using accessible controls."
      ]
    },
    {
      "id": "aivo.life.5.track-screen-time",
      "title": "Review a device-use plan",
      "description": "I can use a record of my activities to decide whether my device plan needs changing.",
      "subject": "life_skills",
      "gradeBand": "5",
      "frameworkRefs": [],
      "subDomain": "digital-life",
      "universeRefs": [
        "u.life.aivo.digital-life.5.track-screen-time"
      ],
      "prerequisites": [
        "aivo.life.1.device-time-schedule",
        "aivo.life.4.set-track-goal"
      ],
      "evidenceStatements": [
        "Record a week of actual chosen activities or interpret clearly labeled fictional records, compare categories with the agreed plan and propose one adjustment; keep AAC, school access and essential assistive use distinct from optional leisure limits."
      ]
    },
    {
      "id": "aivo.life.5.fix-direction-errors",
      "title": "Repair a faulty sequence",
      "description": "I can identify why a set of directions fails and put the actions into a workable order.",
      "subject": "life_skills",
      "gradeBand": "5",
      "frameworkRefs": [],
      "subDomain": "everyday-sequencing",
      "universeRefs": [
        "u.life.aivo.everyday-sequencing.5.fix-direction-errors"
      ],
      "prerequisites": [
        "aivo.life.4.test-instructions-peer",
        "aivo.life.4.reroute-blocked-step"
      ],
      "evidenceStatements": [
        "Inspect a written/symbol task sequence containing a missing or misplaced step, explain the dependency that fails, revise the sequence and test it with safe materials or AAC-directed action."
      ]
    },
    {
      "id": "aivo.life.5.own-routine-checklist",
      "title": "Adapt a personal routine checklist",
      "description": "I can change my getting-ready plan when the record shows a step is not working.",
      "subject": "life_skills",
      "gradeBand": "5",
      "frameworkRefs": [],
      "subDomain": "everyday-sequencing",
      "universeRefs": [
        "u.life.aivo.everyday-sequencing.5.own-routine-checklist"
      ],
      "prerequisites": [
        "aivo.life.3.morning-hygiene-checklist",
        "aivo.life.4.set-track-goal"
      ],
      "evidenceStatements": [
        "Create accessible morning/evening checklists, review dated use across a week and change a step or support in response to a specific difficulty; use a fictional routine if personal-care privacy is preferred and label that evidence as simulated."
      ]
    },
    {
      "id": "aivo.life.5.plan-multi-day-sequence",
      "title": "Spread a project across several days",
      "description": "I can set out what needs doing first and assign useful dates to the remaining steps.",
      "subject": "life_skills",
      "gradeBand": "5",
      "frameworkRefs": [],
      "subDomain": "everyday-sequencing",
      "universeRefs": [
        "u.life.aivo.everyday-sequencing.5.plan-multi-day-sequence"
      ],
      "prerequisites": [
        "aivo.life.4.order-around-fixed-event",
        "aivo.life.4.reroute-blocked-step"
      ],
      "evidenceStatements": [
        "Plan a fictional trip-preparation project over several days, identify necessary dependencies, assign realistic dates with rest/access allowances and revise the plan when a required item arrives late."
      ]
    },
    {
      "id": "aivo.life.5.budget-small-event",
      "title": "Keep a group purchase within its limit",
      "description": "I can choose event supplies using a total that fits the available money.",
      "subject": "life_skills",
      "gradeBand": "5",
      "frameworkRefs": [],
      "subDomain": "money",
      "universeRefs": [
        "u.life.aivo.money.5.budget-small-event"
      ],
      "prerequisites": [
        "aivo.life.4.add-two-prices",
        "aivo.life.4.savings-jar-goal"
      ],
      "evidenceStatements": [
        "From supplied prices and quantities, make a small event purchase plan, calculate the stated final total including given charges and revise a choice to stay within the limit; explain the trade-off through a table, AAC or text."
      ]
    },
    {
      "id": "aivo.life.5.compare-unit-sizes",
      "title": "Compare the cost of equivalent amounts",
      "description": "I can use a fair amount comparison to decide which offer costs less.",
      "subject": "life_skills",
      "gradeBand": "5",
      "frameworkRefs": [],
      "subDomain": "money",
      "universeRefs": [
        "u.life.aivo.money.5.compare-unit-sizes"
      ],
      "prerequisites": [
        "aivo.life.4.add-two-prices"
      ],
      "evidenceStatements": [
        "Compare two packages or store offers for the same product using matching units, calculate unit prices with an accessible tool and distinguish the lower unit cost from the smaller total outlay and the amount actually needed."
      ]
    },
    {
      "id": "aivo.life.5.verify-receipt",
      "title": "Match a receipt with the purchase",
      "description": "I can check whether each charge agrees with the items and prices in my practice purchase.",
      "subject": "life_skills",
      "gradeBand": "5",
      "frameworkRefs": [],
      "subDomain": "money",
      "universeRefs": [
        "u.life.aivo.money.5.verify-receipt"
      ],
      "prerequisites": [
        "aivo.life.4.complete-checkout",
        "aivo.life.4.add-two-prices"
      ],
      "evidenceStatements": [
        "Compare a mock receipt with a basket and price list, verify quantities and supplied tax/fee calculations, locate a deliberate error and prepare a clear correction request through AAC, text or speech."
      ]
    },
    {
      "id": "aivo.life.5.first-aid-minor-cuts",
      "title": "Rehearse care for a minor scrape",
      "description": "I can follow the approved steps for a small skin injury and get help when it needs more care.",
      "subject": "life_skills",
      "gradeBand": "5",
      "frameworkRefs": [],
      "subDomain": "safety",
      "universeRefs": [
        "u.life.aivo.safety.5.first-aid-minor-cuts"
      ],
      "prerequisites": [
        "aivo.life.3.medicine-safety-rules",
        "aivo.life.K.wash-dry-hands-routine"
      ],
      "evidenceStatements": [
        "On a training model, seek adult help, follow the supplied first-aid sequence for clean hands/protection, controlling minor bleeding, cleaning and covering the wound, and distinguish a minor scrape from heavy bleeding or a deep wound needing urgent help."
      ]
    },
    {
      "id": "aivo.life.5.refuse-and-report",
      "title": "Leave an unsafe pressure situation",
      "description": "I can choose a safe exit and contact a helper when someone pressures me into danger.",
      "subject": "life_skills",
      "gradeBand": "5",
      "frameworkRefs": [],
      "subDomain": "safety",
      "universeRefs": [
        "u.life.aivo.safety.5.refuse-and-report"
      ],
      "prerequisites": [
        "aivo.life.4.body-safety-reporting",
        "aivo.life.4.speak-up-unfair"
      ],
      "evidenceStatements": [
        "In a harmless role-play, recognize the unsafe request, communicate refusal or seek a safe exit without direct confrontation, and report the relevant details to a chosen trusted helper through AAC, sign, text or speech."
      ]
    },
    {
      "id": "aivo.life.5.respond-smoke-alarm",
      "title": "Rehearse the home escape plan",
      "description": "I can use my practiced escape steps when the smoke-alarm scenario begins.",
      "subject": "life_skills",
      "gradeBand": "5",
      "frameworkRefs": [],
      "subDomain": "safety",
      "universeRefs": [
        "u.life.aivo.safety.5.respond-smoke-alarm"
      ],
      "prerequisites": [
        "aivo.life.K.fire-drill-routine",
        "aivo.life.3.family-emergency-plan"
      ],
      "evidenceStatements": [
        "In an announced safe drill, identify the verified exit route, demonstrate or direct staying low where the scenario includes smoke, reach the outside meeting point and remain out while a designated person calls for help."
      ]
    },
    {
      "id": "aivo.life.5.ask-before-frustration",
      "title": "Request support when a task becomes difficult",
      "description": "I can notice a barrier and ask for a change that can help me continue or pause.",
      "subject": "life_skills",
      "gradeBand": "5",
      "frameworkRefs": [],
      "subDomain": "self-advocacy",
      "universeRefs": [
        "u.life.aivo.self-advocacy.5.ask-before-frustration"
      ],
      "prerequisites": [
        "aivo.life.3.ask-for-more-time",
        "aivo.life.3.describe-what-helps"
      ],
      "evidenceStatements": [
        "With a learner-chosen or fictional task, identify an early difficulty cue and request a useful tool, break or explanation through AAC, sign or text; accept a request at any point without requiring emotional distress or withholding support."
      ]
    },
    {
      "id": "aivo.life.5.describe-learning-difference",
      "title": "Choose how to describe a learning difference",
      "description": "I can decide what I want someone to understand about how I learn.",
      "subject": "life_skills",
      "gradeBand": "5",
      "frameworkRefs": [],
      "subDomain": "self-advocacy",
      "universeRefs": [
        "u.life.aivo.self-advocacy.5.describe-learning-difference"
      ],
      "prerequisites": [
        "aivo.life.4.explain-own-supports",
        "aivo.life.2.name-own-strengths"
      ],
      "evidenceStatements": [
        "Create a voluntary personal or fictional explanation linking a learning difference with a concrete strength, barrier and helpful support; select what to keep private and present through AAC, a recording, text or speech."
      ]
    },
    {
      "id": "aivo.life.5.share-at-own-meeting",
      "title": "Contribute to a support discussion",
      "description": "I can prepare the information I want my support team to hear from me.",
      "subject": "life_skills",
      "gradeBand": "5",
      "frameworkRefs": [],
      "subDomain": "self-advocacy",
      "universeRefs": [
        "u.life.aivo.self-advocacy.5.share-at-own-meeting"
      ],
      "prerequisites": [
        "aivo.life.4.explain-own-supports",
        "aivo.life.4.set-track-goal"
      ],
      "evidenceStatements": [
        "For a real consented or mock meeting, prepare selected strengths, access needs and one goal, deliver them through AAC, slides, recording, text or speech and indicate a question or correction to the proposed support plan."
      ]
    },
    {
      "id": "aivo.life.6.navigate-large-store",
      "title": "Use a directory for several destinations",
      "description": "I can connect a large site’s directory with the places I need to visit.",
      "subject": "life_skills",
      "gradeBand": "6",
      "frameworkRefs": [],
      "subDomain": "community-access",
      "universeRefs": [
        "u.life.aivo.community-access.6.navigate-large-store"
      ],
      "prerequisites": [
        "aivo.life.4.find-aisle-directory",
        "aivo.life.4.plan-short-outing"
      ],
      "evidenceStatements": [
        "On a fictional mall or department-store plan, locate two destinations, trace an accessible route between them and identify a landmark or staffed help point for a wrong turn through an annotated map, AAC or text."
      ]
    },
    {
      "id": "aivo.life.6.ride-bus-adult",
      "title": "Follow a supported bus journey",
      "description": "I can use the fare, stop, and exit steps while traveling with my designated adult.",
      "subject": "life_skills",
      "gradeBand": "6",
      "frameworkRefs": [],
      "subDomain": "community-access",
      "universeRefs": [
        "u.life.aivo.community-access.6.ride-bus-adult"
      ],
      "prerequisites": [
        "aivo.life.5.read-bus-map",
        "aivo.life.4.plan-short-outing"
      ],
      "evidenceStatements": [
        "In a full simulation or supervised ride, identify the correct service/direction, pay or tap the supplied fare, track stops, request the destination stop and exit with agreed mobility support; communicate an unexpected change through AAC or speech."
      ]
    },
    {
      "id": "aivo.life.6.shared-space-manners",
      "title": "Negotiate shared public space",
      "description": "I can adjust my actions so other people and I can use a shared space.",
      "subject": "life_skills",
      "gradeBand": "6",
      "frameworkRefs": [],
      "subDomain": "community-access",
      "universeRefs": [
        "u.life.aivo.community-access.6.shared-space-manners"
      ],
      "prerequisites": [
        "aivo.life.4.complete-checkout",
        "aivo.life.6.ride-bus-adult"
      ],
      "evidenceStatements": [
        "In a transit or queue simulation, allow exiting passengers space, maintain a workable turn/waiting arrangement and choose a suitable media volume, while communicating an access need or alternative through AAC, text or speech."
      ]
    },
    {
      "id": "aivo.life.6.change-bed-clean-room",
      "title": "Restore a room using a clear standard",
      "description": "I can compare my room with a checklist and plan the cleaning work still needed.",
      "subject": "life_skills",
      "gradeBand": "6",
      "frameworkRefs": [],
      "subDomain": "daily-living",
      "universeRefs": [
        "u.life.aivo.daily-living.6.change-bed-clean-room"
      ],
      "prerequisites": [
        "aivo.life.4.weekly-chore-chart",
        "aivo.life.5.laundry-start-to-finish"
      ],
      "evidenceStatements": [
        "Complete or direct changing practice bedding and an accessible room-cleaning sequence, compare the result with a supplied checklist and record a weekly check with one correction; use a model room if home privacy is preferred."
      ]
    },
    {
      "id": "aivo.life.6.cook-stovetop-supervised",
      "title": "Manage a supported stovetop task",
      "description": "I can follow a hot-food plan and check that the heat source is off when I finish.",
      "subject": "life_skills",
      "gradeBand": "6",
      "frameworkRefs": [],
      "subDomain": "daily-living",
      "universeRefs": [
        "u.life.aivo.daily-living.6.cook-stovetop-supervised"
      ],
      "prerequisites": [
        "aivo.life.5.follow-written-recipe",
        "aivo.life.3.handle-sharp-tools"
      ],
      "evidenceStatements": [
        "With a designated adult and approved accessible setup or disconnected training cooker, prepare the given simple item, use the verified heat setting and duration cue, maintain safe pot/tool placement and explicitly check the control is off at completion."
      ]
    },
    {
      "id": "aivo.life.6.keep-personal-calendar",
      "title": "Maintain a useful weekly calendar",
      "description": "I can put activities and recurring jobs where I can check what is coming next.",
      "subject": "life_skills",
      "gradeBand": "6",
      "frameworkRefs": [],
      "subDomain": "daily-living",
      "universeRefs": [
        "u.life.aivo.daily-living.6.keep-personal-calendar"
      ],
      "prerequisites": [
        "aivo.life.5.plan-multi-day-sequence",
        "aivo.life.4.weekly-chore-chart"
      ],
      "evidenceStatements": [
        "Enter a week’s chosen or fictional activities with dates, location/support needs and reminders, consult the calendar at daily checkpoints and resolve one planned conflict using an accessible paper or digital format."
      ]
    },
    {
      "id": "aivo.life.6.email-a-teacher",
      "title": "Write a focused school email",
      "description": "I can give my teacher enough context to answer one clear question.",
      "subject": "life_skills",
      "gradeBand": "6",
      "frameworkRefs": [],
      "subDomain": "digital-life",
      "universeRefs": [
        "u.life.aivo.digital-life.6.email-a-teacher"
      ],
      "prerequisites": [
        "aivo.life.3.message-known-person",
        "aivo.life.5.organize-digital-files"
      ],
      "evidenceStatements": [
        "In a closed classroom email simulator, compose a message to the verified teacher role with a useful subject, greeting, one specific question and sign-off through text, dictation or AAC; check recipient/attachment/privacy fields, execute the simulated send and verify the intended message in the practice delivery record."
      ]
    },
    {
      "id": "aivo.life.6.set-privacy-settings",
      "title": "Control access on a practice account",
      "description": "I can use the account settings to choose who can view my information or contact me.",
      "subject": "life_skills",
      "gradeBand": "6",
      "frameworkRefs": [],
      "subDomain": "digital-life",
      "universeRefs": [
        "u.life.aivo.digital-life.6.set-privacy-settings"
      ],
      "prerequisites": [
        "aivo.life.2.sort-private-public",
        "aivo.life.4.create-strong-password"
      ],
      "evidenceStatements": [
        "On a mock age-appropriate account with adult support, inspect audience and contact controls, select the intended restricted options and explain one remaining sharing risk such as recipient screenshots through AAC, text or speech."
      ]
    },
    {
      "id": "aivo.life.6.spot-phishing",
      "title": "Verify an unexpected account request",
      "description": "I can check a suspicious message through a trusted route before acting on it.",
      "subject": "life_skills",
      "gradeBand": "6",
      "frameworkRefs": [],
      "subDomain": "digital-life",
      "universeRefs": [
        "u.life.aivo.digital-life.6.spot-phishing"
      ],
      "prerequisites": [
        "aivo.life.4.create-strong-password",
        "aivo.life.5.judge-website-trust"
      ],
      "evidenceStatements": [
        "Sort mock messages into suspicious, verified or needing further checking, identify relevant sender/link/request evidence and use an independently known contact or account route to verify; report a suspected scam without opening its link."
      ]
    },
    {
      "id": "aivo.life.6.debit-card-basics",
      "title": "Use a practice debit payment",
      "description": "I can follow a card-payment sequence while protecting my sign-in information.",
      "subject": "life_skills",
      "gradeBand": "6",
      "frameworkRefs": [],
      "subDomain": "money",
      "universeRefs": [
        "u.life.aivo.money.6.debit-card-basics"
      ],
      "prerequisites": [
        "aivo.life.4.complete-checkout",
        "aivo.life.5.verify-receipt"
      ],
      "evidenceStatements": [
        "On an offline simulator, verify the amount, tap/insert a dummy card, shield a dummy PIN if requested and collect the receipt/card; identify an unexpected prompt and seek verified help without disclosing a real credential."
      ]
    },
    {
      "id": "aivo.life.6.split-shared-cost",
      "title": "Share a cost fairly by equal amounts",
      "description": "I can calculate each person’s equal share and check that the parts cover the bill.",
      "subject": "life_skills",
      "gradeBand": "6",
      "frameworkRefs": [],
      "subDomain": "money",
      "universeRefs": [
        "u.life.aivo.money.6.split-shared-cost"
      ],
      "prerequisites": [
        "aivo.life.5.budget-small-event"
      ],
      "evidenceStatements": [
        "Divide a supplied shared total among a stated number of people using a calculator, explain any cent-rounding remainder and propose an agreed allocation whose shares sum to the full amount through a table, AAC or text."
      ]
    },
    {
      "id": "aivo.life.6.track-spending-log",
      "title": "Keep a usable spending record",
      "description": "I can record purchases in a way that lets me check where a week’s money went.",
      "subject": "life_skills",
      "gradeBand": "6",
      "frameworkRefs": [],
      "subDomain": "money",
      "universeRefs": [
        "u.life.aivo.money.6.track-spending-log"
      ],
      "prerequisites": [
        "aivo.life.5.verify-receipt",
        "aivo.life.4.savings-jar-goal"
      ],
      "evidenceStatements": [
        "Enter dated amounts and categories for two weeks of fictional transactions or voluntarily selected real records, total each week and reconcile a missing receipt against the running list using accessible calculation tools."
      ]
    },
    {
      "id": "aivo.life.6.first-aid-burns-nosebleeds",
      "title": "Rehearse two minor-injury responses",
      "description": "I can choose the appropriate first-aid sequence and recognize when an adult or urgent help is needed.",
      "subject": "life_skills",
      "gradeBand": "6",
      "frameworkRefs": [],
      "subDomain": "safety",
      "universeRefs": [
        "u.life.aivo.safety.6.first-aid-burns-nosebleeds"
      ],
      "prerequisites": [
        "aivo.life.5.first-aid-minor-cuts",
        "aivo.life.3.medicine-safety-rules"
      ],
      "evidenceStatements": [
        "With training pictures/models and a verified protocol, distinguish cooling a minor thermal burn with running cool water from a nosebleed response that leans forward and compresses the soft nose; identify escalation signs and reject ice-on-burn or head-back examples."
      ]
    },
    {
      "id": "aivo.life.6.follow-label-warnings",
      "title": "Use a warning label to decide what is safe",
      "description": "I can check the instructions before I handle a household product or appliance.",
      "subject": "life_skills",
      "gradeBand": "6",
      "frameworkRefs": [],
      "subDomain": "safety",
      "universeRefs": [
        "u.life.aivo.safety.6.follow-label-warnings"
      ],
      "prerequisites": [
        "aivo.life.3.handle-sharp-tools",
        "aivo.life.4.heat-food-microwave"
      ],
      "evidenceStatements": [
        "From authentic but safe sample labels, locate the hazard, prohibited use, protective measures and help instructions, then choose the permitted action for a mock situation and stop when the label is missing or unclear."
      ]
    },
    {
      "id": "aivo.life.6.refuse-unsafe-dares",
      "title": "Interrupt a dangerous challenge",
      "description": "I can recognize a dare that risks harm and choose a supported way to disengage.",
      "subject": "life_skills",
      "gradeBand": "6",
      "frameworkRefs": [],
      "subDomain": "safety",
      "universeRefs": [
        "u.life.aivo.safety.6.refuse-unsafe-dares"
      ],
      "prerequisites": [
        "aivo.life.5.refuse-and-report",
        "aivo.life.4.respond-mean-messages"
      ],
      "evidenceStatements": [
        "In fictional online/offline scenes, identify the concrete hazard, decline or exit by a safe accessible route and report the relevant content to a designated helper without reenacting or circulating the dangerous challenge."
      ]
    },
    {
      "id": "aivo.life.6.present-one-pager",
      "title": "Prepare a concise learner profile",
      "description": "I can put my chosen strengths, supports, and goals in a format my team can use.",
      "subject": "life_skills",
      "gradeBand": "6",
      "frameworkRefs": [],
      "subDomain": "self-advocacy",
      "universeRefs": [
        "u.life.aivo.self-advocacy.6.present-one-pager"
      ],
      "prerequisites": [
        "aivo.life.5.share-at-own-meeting",
        "aivo.life.5.describe-learning-difference"
      ],
      "evidenceStatements": [
        "Create an accessible one-page profile using selected evidence, identify its intended audience and present or send it through the authorized meeting process, then correct one misunderstanding in a mock response using AAC, text or speech."
      ]
    },
    {
      "id": "aivo.life.6.script-new-teacher",
      "title": "Request an established accommodation",
      "description": "I can tell a new teacher what arrangement I use and how it supports the task.",
      "subject": "life_skills",
      "gradeBand": "6",
      "frameworkRefs": [],
      "subDomain": "self-advocacy",
      "universeRefs": [
        "u.life.aivo.self-advocacy.6.script-new-teacher"
      ],
      "prerequisites": [
        "aivo.life.4.explain-own-supports",
        "aivo.life.6.email-a-teacher"
      ],
      "evidenceStatements": [
        "Prepare and rehearse a concise card/script referencing a supplied current support plan, make a specific request and identify the follow-up contact if the arrangement is unclear; use AAC, text, sign or speech without requiring diagnosis disclosure."
      ]
    },
    {
      "id": "aivo.life.6.voice-a-decision",
      "title": "Make a supported choice visible",
      "description": "I can compare two options that affect me and explain which one I choose.",
      "subject": "life_skills",
      "gradeBand": "6",
      "frameworkRefs": [],
      "subDomain": "self-advocacy",
      "universeRefs": [
        "u.life.aivo.self-advocacy.6.voice-a-decision"
      ],
      "prerequisites": [
        "aivo.life.4.speak-up-unfair",
        "aivo.life.4.set-track-goal"
      ],
      "evidenceStatements": [
        "Compare two accessible options against learner-selected priorities, identify a benefit and concern for each, communicate a choice or request for more information and state any needed support through AAC, symbols or text."
      ]
    },
    {
      "id": "aivo.life.6.check-work-quality",
      "title": "Compare a finished task with its model",
      "description": "I can use a clear example to catch an error before I hand over my work.",
      "subject": "life_skills",
      "gradeBand": "6",
      "frameworkRefs": [],
      "subDomain": "vocational-skills",
      "universeRefs": [
        "u.life.aivo.vocational-skills.6.check-work-quality"
      ],
      "prerequisites": [
        "aivo.life.3.checklist-class-job",
        "aivo.life.5.fix-direction-errors"
      ],
      "evidenceStatements": [
        "Complete or direct a three-step sorting/assembly task, compare the output against a supplied model and checklist, identify a planted or naturally occurring mismatch and correct or report it using an accessible response."
      ]
    },
    {
      "id": "aivo.life.6.complete-class-jobs",
      "title": "Maintain a reliable class-job record",
      "description": "I can use my job checklist and communicate when a barrier prevents the agreed work.",
      "subject": "life_skills",
      "gradeBand": "6",
      "frameworkRefs": [],
      "subDomain": "vocational-skills",
      "universeRefs": [
        "u.life.aivo.vocational-skills.6.complete-class-jobs"
      ],
      "prerequisites": [
        "aivo.life.4.weekly-chore-chart",
        "aivo.life.6.check-work-quality"
      ],
      "evidenceStatements": [
        "Across a real grading period, collect dated checklist records for an agreed accessible role, review a missed or changed occasion and document a support or schedule adjustment; a sample-record exercise is labeled as rehearsal only."
      ]
    },
    {
      "id": "aivo.life.6.match-interests-jobs",
      "title": "Explore work that fits chosen interests",
      "description": "I can connect things I enjoy or do well with possible kinds of work.",
      "subject": "life_skills",
      "gradeBand": "6",
      "frameworkRefs": [],
      "subDomain": "vocational-skills",
      "universeRefs": [
        "u.life.aivo.vocational-skills.6.match-interests-jobs"
      ],
      "prerequisites": [
        "aivo.life.2.name-own-strengths",
        "aivo.life.6.voice-a-decision"
      ],
      "evidenceStatements": [
        "Use a picture/text interest inventory and verified job-family examples to identify two possible matches, cite a concrete task connection and name an access/support question without treating the inventory as a fixed career assignment."
      ]
    },
    {
      "id": "aivo.life.7.mail-at-post-office",
      "title": "Complete a practice postal transaction",
      "description": "I can prepare an addressed item and check the service chosen at the postal counter.",
      "subject": "life_skills",
      "gradeBand": "7",
      "frameworkRefs": [],
      "subDomain": "community-access",
      "universeRefs": [
        "u.life.aivo.community-access.7.mail-at-post-office"
      ],
      "prerequisites": [
        "aivo.life.4.complete-checkout",
        "aivo.life.3.message-known-person"
      ],
      "evidenceStatements": [
        "With a fictional letter/package, check recipient and return-address fields, state the requested verified service at a mock counter, compare the supplied charge, pay with replicas and retain the receipt/tracking information through an accessible record."
      ]
    },
    {
      "id": "aivo.life.7.multi-errand-order",
      "title": "Coordinate several errands",
      "description": "I can arrange a few destinations in an order that fits the trip’s practical limits.",
      "subject": "life_skills",
      "gradeBand": "7",
      "frameworkRefs": [],
      "subDomain": "community-access",
      "universeRefs": [
        "u.life.aivo.community-access.7.multi-errand-order"
      ],
      "prerequisites": [
        "aivo.life.5.plan-around-hours",
        "aivo.life.6.navigate-large-store"
      ],
      "evidenceStatements": [
        "Plan and enact a simulated two- or three-errand route using supplied opening times, travel estimates and access needs, mark completed stops and revise the order for one closure while preserving the important dependency."
      ]
    },
    {
      "id": "aivo.life.7.plan-transit-app",
      "title": "Build a transit itinerary",
      "description": "I can compare app results and choose a workable route with its departure and transfer details.",
      "subject": "life_skills",
      "gradeBand": "7",
      "frameworkRefs": [],
      "subDomain": "community-access",
      "universeRefs": [
        "u.life.aivo.community-access.7.plan-transit-app"
      ],
      "prerequisites": [
        "aivo.life.5.read-bus-map",
        "aivo.life.6.ride-bus-adult"
      ],
      "evidenceStatements": [
        "In a mock transit app, enter fictional endpoints, compare route direction, departure, transfer and accessible-stop information, select a feasible itinerary and save a backup plan for a missed connection through AAC or text."
      ]
    },
    {
      "id": "aivo.life.7.basic-clothing-repair",
      "title": "Choose a workable clothing repair",
      "description": "I can decide whether I can safely fix a small clothing problem or need a repair service.",
      "subject": "life_skills",
      "gradeBand": "7",
      "frameworkRefs": [],
      "subDomain": "daily-living",
      "universeRefs": [
        "u.life.aivo.daily-living.7.basic-clothing-repair"
      ],
      "prerequisites": [
        "aivo.life.5.laundry-start-to-finish",
        "aivo.life.3.handle-sharp-tools"
      ],
      "evidenceStatements": [
        "Inspect a loose practice button or hem, select an appropriate approved repair method, complete or direct it with safe/adapted tools and inspect the result; choose a service when the method or equipment exceeds the agreed support plan."
      ]
    },
    {
      "id": "aivo.life.7.plan-meals-groceries",
      "title": "Turn a meal plan into a shopping list",
      "description": "I can work out what I need to buy for two days of planned meals.",
      "subject": "life_skills",
      "gradeBand": "7",
      "frameworkRefs": [],
      "subDomain": "daily-living",
      "universeRefs": [
        "u.life.aivo.daily-living.7.plan-meals-groceries"
      ],
      "prerequisites": [
        "aivo.life.5.plan-balanced-plate",
        "aivo.life.5.budget-small-event"
      ],
      "evidenceStatements": [
        "Create an accessible two-day meal plan consistent with a supplied dietary guide, compare recipe quantities with available stock and produce a consolidated grocery list including storage needs and stated budget limits."
      ]
    },
    {
      "id": "aivo.life.7.use-cleaners-safely",
      "title": "Apply a product’s cleaning instructions",
      "description": "I can choose a suitable cleaner and follow its handling precautions for the task.",
      "subject": "life_skills",
      "gradeBand": "7",
      "frameworkRefs": [],
      "subDomain": "daily-living",
      "universeRefs": [
        "u.life.aivo.daily-living.7.use-cleaners-safely"
      ],
      "prerequisites": [
        "aivo.life.6.follow-label-warnings"
      ],
      "evidenceStatements": [
        "In a simulation with empty safe labeled containers, select the product permitted for a given surface, identify required gloves/ventilation and dilution from its verified label, demonstrate the sequence with water and reject mixing products."
      ]
    },
    {
      "id": "aivo.life.7.audit-digital-footprint",
      "title": "Identify what a profile reveals",
      "description": "I can use a sample account to notice information its owner may not intend to share.",
      "subject": "life_skills",
      "gradeBand": "7",
      "frameworkRefs": [],
      "subDomain": "digital-life",
      "universeRefs": [
        "u.life.aivo.digital-life.7.audit-digital-footprint"
      ],
      "prerequisites": [
        "aivo.life.6.set-privacy-settings",
        "aivo.life.5.judge-website-trust"
      ],
      "evidenceStatements": [
        "Inspect a fictional account’s posts and metadata, identify two supported inferences about its owner, recommend specific removals/audience changes and explain why deletion may not erase copies held elsewhere through annotations, AAC or text."
      ]
    },
    {
      "id": "aivo.life.7.manage-group-chats",
      "title": "Choose a safe group-chat response",
      "description": "I can use chat controls when a conversation becomes unwanted or harmful.",
      "subject": "life_skills",
      "gradeBand": "7",
      "frameworkRefs": [],
      "subDomain": "digital-life",
      "universeRefs": [
        "u.life.aivo.digital-life.7.manage-group-chats"
      ],
      "prerequisites": [
        "aivo.life.4.respond-mean-messages",
        "aivo.life.6.set-privacy-settings"
      ],
      "evidenceStatements": [
        "In a mock chat, distinguish an ordinary disagreement from repeated targeting or a pile-on, demonstrate mute/leave/report controls and choose a helper or reporting route while preserving appropriate evidence without amplifying the abuse."
      ]
    },
    {
      "id": "aivo.life.7.verify-surprising-content",
      "title": "Check a surprising post before sharing",
      "description": "I can trace an image or claim to evidence that can confirm its context.",
      "subject": "life_skills",
      "gradeBand": "7",
      "frameworkRefs": [],
      "subDomain": "digital-life",
      "universeRefs": [
        "u.life.aivo.digital-life.7.verify-surprising-content"
      ],
      "prerequisites": [
        "aivo.life.5.judge-website-trust",
        "aivo.life.6.spot-phishing"
      ],
      "evidenceStatements": [
        "For a supplied surprising post, use a simulated reverse-image search or primary-source lookup to check date, location and original context, compare independent evidence and choose to share with qualification, withhold or seek more information."
      ]
    },
    {
      "id": "aivo.life.7.compare-sale-offers",
      "title": "Compare final sale prices",
      "description": "I can calculate what each offer would actually cost before choosing between discounts.",
      "subject": "life_skills",
      "gradeBand": "7",
      "frameworkRefs": [],
      "subDomain": "money",
      "universeRefs": [
        "u.life.aivo.money.7.compare-sale-offers"
      ],
      "prerequisites": [
        "aivo.life.5.compare-unit-sizes",
        "aivo.life.5.verify-receipt"
      ],
      "evidenceStatements": [
        "From matched product offers, calculate percent-off and fixed-amount-off prices, include explicitly supplied fees/conditions and compare the final amounts with an accessible calculator, explaining why the larger advertised discount need not win."
      ]
    },
    {
      "id": "aivo.life.7.monthly-budget-allowance",
      "title": "Plan a month’s money use",
      "description": "I can balance the money available with regular costs, changing costs, and my chosen goals.",
      "subject": "life_skills",
      "gradeBand": "7",
      "frameworkRefs": [],
      "subDomain": "money",
      "universeRefs": [
        "u.life.aivo.money.7.monthly-budget-allowance"
      ],
      "prerequisites": [
        "aivo.life.6.track-spending-log",
        "aivo.life.5.budget-small-event"
      ],
      "evidenceStatements": [
        "Use fictional monthly income and expense data to separate fixed and variable costs, allocate money to stated needs/goals, check the total and revise an over-budget plan using a table, AAC or spreadsheet."
      ]
    },
    {
      "id": "aivo.life.7.save-toward-date",
      "title": "Test a savings schedule",
      "description": "I can work out whether a regular contribution can reach my chosen amount by the planned date.",
      "subject": "life_skills",
      "gradeBand": "7",
      "frameworkRefs": [],
      "subDomain": "money",
      "universeRefs": [
        "u.life.aivo.money.7.save-toward-date"
      ],
      "prerequisites": [
        "aivo.life.4.savings-jar-goal",
        "aivo.life.7.monthly-budget-allowance"
      ],
      "evidenceStatements": [
        "Given a target price, existing balance and number of remaining contribution periods, calculate the needed amount per period, compare it with the supplied budget and update a record after a changed contribution or date."
      ]
    },
    {
      "id": "aivo.life.7.aware-in-public",
      "title": "Use a practical public-space safety plan",
      "description": "I can notice a change in my surroundings and choose a safer supported next step.",
      "subject": "life_skills",
      "gradeBand": "7",
      "frameworkRefs": [],
      "subDomain": "safety",
      "universeRefs": [
        "u.life.aivo.safety.7.aware-in-public"
      ],
      "prerequisites": [
        "aivo.life.4.plan-short-outing",
        "aivo.life.6.shared-space-manners"
      ],
      "evidenceStatements": [
        "In a fictional public-route scenario, identify an isolated or blocked section, secure represented belongings without restricting access devices and select a verified busy/staffed route or help point, explaining the choice through a map, AAC or text."
      ]
    },
    {
      "id": "aivo.life.7.lost-in-community-plan",
      "title": "Follow a separation plan",
      "description": "I can use my agreed help steps when I cannot find my route or group.",
      "subject": "life_skills",
      "gradeBand": "7",
      "frameworkRefs": [],
      "subDomain": "safety",
      "universeRefs": [
        "u.life.aivo.safety.7.lost-in-community-plan"
      ],
      "prerequisites": [
        "aivo.life.3.family-emergency-plan",
        "aivo.life.3.identify-store-helpers"
      ],
      "evidenceStatements": [
        "In a controlled community simulation, stop in a designated safe visible location, consult an accessible contact plan and reach the verified contact/help point, communicating the fictional location and support need through AAC or speech."
      ]
    },
    {
      "id": "aivo.life.7.recognize-unsafe-relationships",
      "title": "Recognize controlling behavior and seek help",
      "description": "I can notice a relationship pattern that limits someone’s choices or safety.",
      "subject": "life_skills",
      "gradeBand": "7",
      "frameworkRefs": [],
      "subDomain": "safety",
      "universeRefs": [
        "u.life.aivo.safety.7.recognize-unsafe-relationships"
      ],
      "prerequisites": [
        "aivo.life.4.body-safety-reporting",
        "aivo.life.5.refuse-and-report"
      ],
      "evidenceStatements": [
        "In fictional age-appropriate scenes, identify concrete controlling, isolating or threatening behavior, distinguish it from a mutually agreed boundary and select a safe confidential support route without confronting the person as a required step."
      ]
    },
    {
      "id": "aivo.life.7.disagree-respectfully",
      "title": "Propose an alternative to an adult decision",
      "description": "I can explain my concern and ask for a different arrangement that addresses it.",
      "subject": "life_skills",
      "gradeBand": "7",
      "frameworkRefs": [],
      "subDomain": "self-advocacy",
      "universeRefs": [
        "u.life.aivo.self-advocacy.7.disagree-respectfully"
      ],
      "prerequisites": [
        "aivo.life.4.speak-up-unfair",
        "aivo.life.6.voice-a-decision"
      ],
      "evidenceStatements": [
        "In a role-play, describe the decision’s effect, offer a feasible alternative and communicate a request for discussion or another advocate through AAC, writing, sign or speech; assess clarity and reasons, not deference, eye contact or a prescribed tone."
      ]
    },
    {
      "id": "aivo.life.7.map-trusted-people",
      "title": "Build a problem-to-support map",
      "description": "I can choose whom to contact for different kinds of help.",
      "subject": "life_skills",
      "gradeBand": "7",
      "frameworkRefs": [],
      "subDomain": "self-advocacy",
      "universeRefs": [
        "u.life.aivo.self-advocacy.7.map-trusted-people"
      ],
      "prerequisites": [
        "aivo.life.3.family-emergency-plan",
        "aivo.life.6.present-one-pager"
      ],
      "evidenceStatements": [
        "Create a fictional or voluntarily chosen support map for health, school, feelings and money questions, identify each person/service’s relevant role and a backup route, and show how to find the contact information accessibly."
      ]
    },
    {
      "id": "aivo.life.7.review-own-supports",
      "title": "Evaluate the supports I used",
      "description": "I can use examples from my work to say which arrangements helped and what should change.",
      "subject": "life_skills",
      "gradeBand": "7",
      "frameworkRefs": [],
      "subDomain": "self-advocacy",
      "universeRefs": [
        "u.life.aivo.self-advocacy.7.review-own-supports"
      ],
      "prerequisites": [
        "aivo.life.4.explain-own-supports",
        "aivo.life.4.set-track-goal"
      ],
      "evidenceStatements": [
        "Review a term’s selected or fictional support-use records, connect two arrangements with task outcomes and propose retaining, adjusting or replacing one while identifying evidence still needed through AAC, text or an annotated portfolio."
      ]
    },
    {
      "id": "aivo.life.7.keep-work-routine",
      "title": "Maintain an accessible work sequence",
      "description": "I can use a routine to prepare, complete, and close a recurring work task.",
      "subject": "life_skills",
      "gradeBand": "7",
      "frameworkRefs": [],
      "subDomain": "vocational-skills",
      "universeRefs": [
        "u.life.aivo.vocational-skills.7.keep-work-routine"
      ],
      "prerequisites": [
        "aivo.life.6.check-work-quality",
        "aivo.life.6.keep-personal-calendar"
      ],
      "evidenceStatements": [
        "Across two weeks of agreed practice, record arrival/readiness arrangements, material setup, task completion and cleanup, then explain one support or schedule adjustment; retain breaks, AAC and needed assistance, and label shorter simulations honestly."
      ]
    },
    {
      "id": "aivo.life.7.research-two-jobs",
      "title": "Compare reliable job information",
      "description": "I can use sources to understand what two kinds of work actually involve.",
      "subject": "life_skills",
      "gradeBand": "7",
      "frameworkRefs": [],
      "subDomain": "vocational-skills",
      "universeRefs": [
        "u.life.aivo.vocational-skills.7.research-two-jobs"
      ],
      "prerequisites": [
        "aivo.life.6.match-interests-jobs",
        "aivo.life.5.judge-website-trust"
      ],
      "evidenceStatements": [
        "Research two job roles from verified current sources, record core tasks, tools, typical scheduling and required training, distinguish formal requirements from employer preferences and identify one access question through an accessible comparison."
      ]
    },
    {
      "id": "aivo.life.7.workplace-communication",
      "title": "Communicate a work-related need",
      "description": "I can use a clear message to join a task, ask a question, or request a break.",
      "subject": "life_skills",
      "gradeBand": "7",
      "frameworkRefs": [],
      "subDomain": "vocational-skills",
      "universeRefs": [
        "u.life.aivo.vocational-skills.7.workplace-communication"
      ],
      "prerequisites": [
        "aivo.life.6.script-new-teacher",
        "aivo.life.3.ask-for-more-time"
      ],
      "evidenceStatements": [
        "In an accessible work role-play, introduce the intended interaction, ask for specific task clarification and request an agreed break through AAC, sign, text or speech; verify that the partner understands without scoring eye contact or masking."
      ]
    },
    {
      "id": "aivo.life.8.ride-familiar-route",
      "title": "Handle a small transit change with support",
      "description": "I can use my route plan when a familiar journey is delayed or slightly changed.",
      "subject": "life_skills",
      "gradeBand": "8",
      "frameworkRefs": [],
      "subDomain": "community-access",
      "universeRefs": [
        "u.life.aivo.community-access.8.ride-familiar-route"
      ],
      "prerequisites": [
        "aivo.life.7.plan-transit-app",
        "aivo.life.7.lost-in-community-plan"
      ],
      "evidenceStatements": [
        "In a simulation or individually approved supported journey, identify the familiar service and stop, respond to one verified delay by revising the plan or contacting support, and explain the next step through AAC or text."
      ]
    },
    {
      "id": "aivo.life.8.rideshare-safety-check",
      "title": "Verify a planned ride before boarding",
      "description": "I can compare a vehicle’s details with my authorized booking and stop if they do not match.",
      "subject": "life_skills",
      "gradeBand": "8",
      "frameworkRefs": [],
      "subDomain": "community-access",
      "universeRefs": [
        "u.life.aivo.community-access.8.rideshare-safety-check"
      ],
      "prerequisites": [
        "aivo.life.7.aware-in-public",
        "aivo.life.7.lost-in-community-plan"
      ],
      "evidenceStatements": [
        "In a mock age-permitted taxi/ride service booking, compare the plate, vehicle and verified driver details, reject a mismatch and show the approved trip-status/contact procedure through AAC or text without entering a real vehicle."
      ]
    },
    {
      "id": "aivo.life.8.sign-up-program",
      "title": "Complete a community registration",
      "description": "I can use a program’s requirements to prepare an accurate practice application.",
      "subject": "life_skills",
      "gradeBand": "8",
      "frameworkRefs": [],
      "subDomain": "community-access",
      "universeRefs": [
        "u.life.aivo.community-access.8.sign-up-program"
      ],
      "prerequisites": [
        "aivo.life.4.plan-short-outing",
        "aivo.life.2.sort-private-public"
      ],
      "evidenceStatements": [
        "In a fictional program-registration simulator, check dates, eligibility, cost, access options and required consent, enter supplied dummy information, resolve a missing-detail prompt, and complete the simulated submission while checking whether the result confirms registration or only receipt of the request."
      ]
    },
    {
      "id": "aivo.life.8.cook-two-dish-meal",
      "title": "Coordinate two parts of a meal",
      "description": "I can organize the preparation so both foods can be served safely together.",
      "subject": "life_skills",
      "gradeBand": "8",
      "frameworkRefs": [],
      "subDomain": "daily-living",
      "universeRefs": [
        "u.life.aivo.daily-living.8.cook-two-dish-meal"
      ],
      "prerequisites": [
        "aivo.life.6.cook-stovetop-supervised",
        "aivo.life.7.plan-meals-groceries"
      ],
      "evidenceStatements": [
        "Build and follow or direct a two-dish sequence using verified recipes and durations, account for shared tools and safe holding/storage, and adjust one step when preparation takes longer while retaining adult and adaptive supports."
      ]
    },
    {
      "id": "aivo.life.8.full-kitchen-cleanup",
      "title": "Complete an accessible kitchen reset",
      "description": "I can check dishes and food-preparation surfaces against the cleanup plan.",
      "subject": "life_skills",
      "gradeBand": "8",
      "frameworkRefs": [],
      "subDomain": "daily-living",
      "universeRefs": [
        "u.life.aivo.daily-living.8.full-kitchen-cleanup"
      ],
      "prerequisites": [
        "aivo.life.7.use-cleaners-safely"
      ],
      "evidenceStatements": [
        "After a safe cooking simulation or supervised meal, put food away according to verified guidance, wash/dry/store dishes and clean the listed surfaces with appropriate products, then identify one missed area using a checklist or AAC."
      ]
    },
    {
      "id": "aivo.life.8.track-household-supplies",
      "title": "Keep a practical household stock record",
      "description": "I can notice when a regular supply needs adding to the next shopping list.",
      "subject": "life_skills",
      "gradeBand": "8",
      "frameworkRefs": [],
      "subDomain": "daily-living",
      "universeRefs": [
        "u.life.aivo.daily-living.8.track-household-supplies"
      ],
      "prerequisites": [
        "aivo.life.4.restock-hygiene-kit",
        "aivo.life.7.plan-meals-groceries"
      ],
      "evidenceStatements": [
        "Use fictional stock/use records for household basics to set supplied refill points, update quantities after use and create a consolidated replacement list, checking storage and safe handling requirements for any cleaning product."
      ]
    },
    {
      "id": "aivo.life.8.enable-two-factor",
      "title": "Add a second sign-in safeguard",
      "description": "I can set up an additional verification method and protect its recovery information.",
      "subject": "life_skills",
      "gradeBand": "8",
      "frameworkRefs": [],
      "subDomain": "digital-life",
      "universeRefs": [
        "u.life.aivo.digital-life.8.enable-two-factor"
      ],
      "prerequisites": [
        "aivo.life.4.create-strong-password",
        "aivo.life.6.spot-phishing"
      ],
      "evidenceStatements": [
        "On a mock account, select a supplied accessible MFA method, complete the simulated enrollment and recovery-code storage steps, test recovery in the sandbox and reject an unsolicited request for a sign-in code."
      ]
    },
    {
      "id": "aivo.life.8.evaluate-online-contacts",
      "title": "Apply boundaries to online-only contacts",
      "description": "I can check an online request against my privacy and adult-support plan.",
      "subject": "life_skills",
      "gradeBand": "8",
      "frameworkRefs": [],
      "subDomain": "digital-life",
      "universeRefs": [
        "u.life.aivo.digital-life.8.evaluate-online-contacts"
      ],
      "prerequisites": [
        "aivo.life.6.set-privacy-settings",
        "aivo.life.7.recognize-unsafe-relationships"
      ],
      "evidenceStatements": [
        "In fictional messages from an online-only contact, identify requests for private details, photos or meetings, choose a safe refusal/report/help response and apply the verified rule requiring a trusted adult’s involvement before any meeting."
      ]
    },
    {
      "id": "aivo.life.8.respond-cyberbullying",
      "title": "Support a safe response to online bullying",
      "description": "I can take a useful reporting or support action without spreading the harmful content.",
      "subject": "life_skills",
      "gradeBand": "8",
      "frameworkRefs": [],
      "subDomain": "digital-life",
      "universeRefs": [
        "u.life.aivo.digital-life.8.respond-cyberbullying"
      ],
      "prerequisites": [
        "aivo.life.7.manage-group-chats",
        "aivo.life.4.respond-mean-messages"
      ],
      "evidenceStatements": [
        "In target and bystander mock scenarios, preserve necessary evidence, use the appropriate block/report route and contact a trusted adult or offer consented support, explaining why public reposting could increase harm through AAC or text."
      ]
    },
    {
      "id": "aivo.life.8.keep-running-balance",
      "title": "Reconcile a transaction register",
      "description": "I can update my balance after each deposit or payment and find a mismatch.",
      "subject": "life_skills",
      "gradeBand": "8",
      "frameworkRefs": [],
      "subDomain": "money",
      "universeRefs": [
        "u.life.aivo.money.8.keep-running-balance"
      ],
      "prerequisites": [
        "aivo.life.6.track-spending-log",
        "aivo.life.7.monthly-budget-allowance"
      ],
      "evidenceStatements": [
        "Enter a month of dated fictional transactions, recompute the running balance with a calculator/spreadsheet and reconcile it with a supplied statement, identifying an omitted, duplicated or misentered amount and the correction."
      ]
    },
    {
      "id": "aivo.life.8.open-account-simulation",
      "title": "Compare accounts for a purpose",
      "description": "I can choose a practice account type using its access, fee, and money-use features.",
      "subject": "life_skills",
      "gradeBand": "8",
      "frameworkRefs": [],
      "subDomain": "money",
      "universeRefs": [
        "u.life.aivo.money.8.open-account-simulation"
      ],
      "prerequisites": [
        "aivo.life.7.monthly-budget-allowance",
        "aivo.life.6.debit-card-basics"
      ],
      "evidenceStatements": [
        "Given verified or clearly fictional checking/savings product sheets, match an account to a stated goal, compare stated fees/access conditions and complete a dummy opening form while identifying age, identity or guardian requirements needing verification."
      ]
    },
    {
      "id": "aivo.life.8.spot-spending-traps",
      "title": "Read the conditions of an offer",
      "description": "I can notice when an attractive offer creates costs or commitments later.",
      "subject": "life_skills",
      "gradeBand": "8",
      "frameworkRefs": [],
      "subDomain": "money",
      "universeRefs": [
        "u.life.aivo.money.8.spot-spending-traps"
      ],
      "prerequisites": [
        "aivo.life.7.compare-sale-offers",
        "aivo.life.6.spot-phishing"
      ],
      "evidenceStatements": [
        "Inspect mock in-app purchases, free trials and auto-renew subscriptions, locate renewal price/date and cancellation conditions, calculate a stated later cost and choose a documented accept/decline/help response using AAC or text."
      ]
    },
    {
      "id": "aivo.life.8.choose-emergency-call",
      "title": "Select the appropriate help route",
      "description": "I can match a safety problem with the service that can respond to it.",
      "subject": "life_skills",
      "gradeBand": "8",
      "frameworkRefs": [],
      "subDomain": "safety",
      "universeRefs": [
        "u.life.aivo.safety.8.choose-emergency-call"
      ],
      "prerequisites": [
        "aivo.life.2.practice-911-call",
        "aivo.life.7.map-trusted-people"
      ],
      "evidenceStatements": [
        "Using verified U.S. scenario cards and an inert device, distinguish an immediate life-threatening emergency requiring 911 from a possible poisoning requiring prompt Poison Help advice or a nonurgent nurse/adult question, and communicate the fictional situation accessibly."
      ]
    },
    {
      "id": "aivo.life.8.home-alone-checklist",
      "title": "Rehearse an agreed home safety routine",
      "description": "I can use my household plan to manage the door, phone, and an unexpected problem.",
      "subject": "life_skills",
      "gradeBand": "8",
      "frameworkRefs": [],
      "subDomain": "safety",
      "universeRefs": [
        "u.life.aivo.safety.8.home-alone-checklist"
      ],
      "prerequisites": [
        "aivo.life.3.family-emergency-plan",
        "aivo.life.7.lost-in-community-plan"
      ],
      "evidenceStatements": [
        "In a supervised home simulation, check the agreed entry controls, use a script that does not disclose being alone, verify a contact independently and show the planned emergency/help route through AAC or text."
      ]
    },
    {
      "id": "aivo.life.8.respond-to-bullying",
      "title": "Document and report harassment safely",
      "description": "I can choose a useful help action for someone being targeted.",
      "subject": "life_skills",
      "gradeBand": "8",
      "frameworkRefs": [],
      "subDomain": "safety",
      "universeRefs": [
        "u.life.aivo.safety.8.respond-to-bullying"
      ],
      "prerequisites": [
        "aivo.life.5.refuse-and-report",
        "aivo.life.7.recognize-unsafe-relationships"
      ],
      "evidenceStatements": [
        "In fictional target/witness cases, identify the harmful behavior, preserve available evidence safely, use the verified school reporting route and offer the target a consented support option without requiring confrontation."
      ]
    },
    {
      "id": "aivo.life.8.goal-steps-report",
      "title": "Report progress with useful evidence",
      "description": "I can explain where my term goal stands and what I need to do next.",
      "subject": "life_skills",
      "gradeBand": "8",
      "frameworkRefs": [],
      "subDomain": "self-advocacy",
      "universeRefs": [
        "u.life.aivo.self-advocacy.8.goal-steps-report"
      ],
      "prerequisites": [
        "aivo.life.4.set-track-goal",
        "aivo.life.7.review-own-supports"
      ],
      "evidenceStatements": [
        "Break a chosen term goal into observable steps, bring dated or clearly fictional progress evidence to a mock/consented meeting and explain one achieved step, barrier and revised next action through AAC, text or a portfolio."
      ]
    },
    {
      "id": "aivo.life.8.privacy-of-information",
      "title": "Use a records-sharing notice",
      "description": "I can find who can make a sharing decision and what options the current notice provides.",
      "subject": "life_skills",
      "gradeBand": "8",
      "frameworkRefs": [],
      "subDomain": "self-advocacy",
      "universeRefs": [
        "u.life.aivo.self-advocacy.8.privacy-of-information"
      ],
      "prerequisites": [
        "aivo.life.2.sort-private-public",
        "aivo.life.7.map-trusted-people"
      ],
      "evidenceStatements": [
        "From a verified age/context-specific school records notice, identify the record type, authorized access/consent holder and an applicable exception or limit, then select a question or objection route through AAC or text without asserting unrestricted learner veto power."
      ]
    },
    {
      "id": "aivo.life.8.raise-a-concern",
      "title": "Follow a school concern process",
      "description": "I can use the school’s stated route to explain a problem and ask for a response.",
      "subject": "life_skills",
      "gradeBand": "8",
      "frameworkRefs": [],
      "subDomain": "self-advocacy",
      "universeRefs": [
        "u.life.aivo.self-advocacy.8.raise-a-concern"
      ],
      "prerequisites": [
        "aivo.life.4.speak-up-unfair",
        "aivo.life.7.map-trusted-people"
      ],
      "evidenceStatements": [
        "With a verified mock school procedure, identify the appropriate contact/form, describe a fictional concern using relevant evidence, prepare the request and locate a follow-up or escalation step through AAC, text or speech."
      ]
    },
    {
      "id": "aivo.life.8.interview-basics-practice",
      "title": "Prepare an accessible interview response",
      "description": "I can introduce what I bring to a role and answer questions with relevant examples.",
      "subject": "life_skills",
      "gradeBand": "8",
      "frameworkRefs": [],
      "subDomain": "vocational-skills",
      "universeRefs": [
        "u.life.aivo.vocational-skills.8.interview-basics-practice"
      ],
      "prerequisites": [
        "aivo.life.7.research-two-jobs",
        "aivo.life.7.workplace-communication"
      ],
      "evidenceStatements": [
        "In an agreed mock interview, give an accessible introduction and answer two common role-related questions with concrete examples through AAC, prepared text, sign or speech; ask for processing time or clarification when needed."
      ]
    },
    {
      "id": "aivo.life.8.production-rate-accuracy",
      "title": "Check quality and plan a production task",
      "description": "I can organize repeated work, inspect the result, and estimate what support the next batch needs.",
      "subject": "life_skills",
      "gradeBand": "8",
      "frameworkRefs": [],
      "subDomain": "vocational-skills",
      "universeRefs": [
        "u.life.aivo.vocational-skills.8.production-rate-accuracy"
      ],
      "prerequisites": [
        "aivo.life.6.check-work-quality",
        "aivo.life.7.keep-work-routine"
      ],
      "evidenceStatements": [
        "Complete or direct a multistep collating/assembly batch at a chosen pace, check outputs against explicit accuracy criteria and use an untimed planning record to estimate materials/support for another batch; identify and correct a defect."
      ]
    },
    {
      "id": "aivo.life.8.strengths-supports-profile",
      "title": "Make a practical work-access profile",
      "description": "I can explain the tasks I can contribute to and the arrangements that help me do them.",
      "subject": "life_skills",
      "gradeBand": "8",
      "frameworkRefs": [],
      "subDomain": "vocational-skills",
      "universeRefs": [
        "u.life.aivo.vocational-skills.8.strengths-supports-profile"
      ],
      "prerequisites": [
        "aivo.life.6.present-one-pager",
        "aivo.life.7.research-two-jobs",
        "aivo.life.7.review-own-supports"
      ],
      "evidenceStatements": [
        "Build a fictional or voluntarily personal profile linking strengths to work examples, describing selected support needs and proposing task-specific accommodations; choose the intended audience and private details to omit through AAC or text."
      ]
    },
  ],
};
