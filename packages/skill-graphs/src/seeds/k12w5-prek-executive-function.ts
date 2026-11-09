import { preKGraph } from "./k12w5-prek-shared.js";

/**
 * Provenance: ai_drafted; owner-approved 2026-11-08 (see k12w5-prek-shared.ts). See k12w5-prek-shared.ts.
 * Regulation targets concern useful decisions in routines, never
 * stillness, eye contact, obedience or withholding essential needs. The
 * universe's one-minute start target and timer endings are recorded as
 * planning information, not as speed or endurance scores.
 */
export const k12w5PreKExecutiveFunction = preKGraph({
  universeSubject: "executive-function",
  title: "Executive function: K12-5 PreK repair",
  skills: [
    {
      slug: "follow-one-step",
      title: "Do one thing I am shown",
      description: "I can carry out one direction given with a gesture or picture, like put the ball in the bin.",
      subDomain: "working-memory",
      universeRefs: ["u.executive-function.aivo.working-memory.prek.follow-one-step"],
      entryPoint: true,
      evidence: [
        "Given one direction with a gesture or picture cue ('ball in the bin' with a point to the bin), the learner does or directs the action. Independent: 3 of 4 directions carried out from the word-plus-cue presentation with no physical help. Prompted: after the adult models with a second object. Partner-assisted: hand-under-hand.",
      ],
    },
    {
      slug: "find-hidden-object",
      title: "Find the hidden toy",
      description: "I can find the toy under one of two cups after I watch it being hidden.",
      subDomain: "working-memory",
      universeRefs: ["u.executive-function.aivo.working-memory.prek.find-hidden-object"],
      prerequisites: ["follow-one-step"],
      evidence: [
        "The learner watches a small toy go under one of two cups, the adult counts slowly to three, and the learner lifts, points to or looks at the correct cup. Independent: correct on 3 of 4 hides with no cue. Prompted: correct after the adult taps the table near the cups to redirect attention. Record not observed if the learner did not watch the hide.",
      ],
    },
    {
      slug: "first-next-play-cards",
      title: "Show first and next",
      description: "I can put two picture cards in first-next order before I play.",
      subDomain: "planning",
      universeRefs: ["u.executive-function.aivo.planning.prek.first-next-play-cards"],
      prerequisites: ["follow-one-step"],
      evidence: [
        "Given two picture cards for a familiar play routine (fill the bucket, tip it out) and a first-next strip, the learner places or directs the cards in the order the routine happens, then does it. Independent: cards in order with no cue. Prompted: ordered after the adult places the first card. Pointing for a partner to place counts.",
      ],
    },
    {
      slug: "choice-board-pick",
      title: "Pick my next activity",
      description: "I can pick my next play activity by putting its photo on the choice board.",
      subDomain: "planning",
      universeRefs: ["u.executive-function.aivo.planning.prek.choice-board-pick"],
      entryPoint: true,
      evidence: [
        "Offered a choice board with 2 to 3 activity photos, the learner picks one by placing it on the 'next' spot, pointing, reaching or eye gaze, and then goes to or is taken to that activity. Independent: a clear choice with no cue. Prompted: a choice after the adult presents two photos one at a time. The choice is honoured; which activity is chosen is never scored.",
      ],
    },
    {
      slug: "first-then-start",
      title: "Start after the first-then board",
      description: "I can start the shown activity after an adult shows me the first-then board.",
      subDomain: "task-initiation",
      universeRefs: ["u.executive-function.aivo.task-initiation.prek.first-then-start"],
      prerequisites: ["first-next-play-cards"],
      evidence: [
        "The adult shows a first-then board (first puzzle, then bubbles) and the learner begins the first activity, with the time to start recorded for planning but never scored. Independent: starts after the board is shown with no further cue. Prompted: starts after the adult hands over the first piece. Partner-assisted: hand guided to the first piece. The preferred activity is never withheld to override distress or an unmet access need.",
      ],
    },
    {
      slug: "follow-transition-cue",
      title: "Move to the next area with my cue",
      description: "I can go to the next activity area when I am handed its object or picture.",
      subDomain: "task-initiation",
      universeRefs: ["u.executive-function.aivo.task-initiation.prek.follow-transition-cue"],
      prerequisites: ["choice-board-pick"],
      evidence: [
        "Handed a transition object or picture for the next area (a cup for snack, a book for the reading nook), the learner moves to that area in their own way or points toward it. Independent: 3 of 4 transitions made from the cue alone. Prompted: made after the adult points toward the area. Partner-assisted: adult accompanies with a hand. Indicating the direction counts fully for learners who do not move independently.",
      ],
    },
    {
      slug: "sort-two-bins",
      title: "Sort into two bins",
      description: "I can sort toys into two labeled bins by type.",
      subDomain: "organization",
      universeRefs: ["u.executive-function.aivo.organization.prek.sort-two-bins"],
      prerequisites: ["follow-one-step"],
      evidence: [
        "Given 6 mixed toys of two types (blocks and cars) and two bins with picture labels, the learner places or directs every toy into the right bin. Independent: all 6 correct with no cue. Prompted: correct after the adult holds one toy beside each label. Partner-assisted: hand guided to the bin.",
      ],
    },
    {
      slug: "match-spot-cleanup",
      title: "Put it back in its picture spot",
      description: "I can put materials back in the spot with their picture at cleanup.",
      subDomain: "organization",
      universeRefs: ["u.executive-function.aivo.organization.prek.match-spot-cleanup"],
      prerequisites: ["sort-two-bins"],
      evidence: [
        "At cleanup, with shelves and bins labeled by photo, the learner returns at least 2 items to the spot showing their photo. Independent: items returned to the matching spot with no cue. Prompted: after the adult points to the photo label. Partner-assisted: hand-under-hand. Carrying items to a partner who places them counts.",
      ],
    },
    {
      slug: "point-to-now",
      title: "Show what we are doing now",
      description: "I can point to the picture of what we are doing right now on the daily schedule.",
      subDomain: "time-awareness",
      universeRefs: ["u.executive-function.aivo.time-awareness.prek.point-to-now"],
      prerequisites: ["first-next-play-cards"],
      evidence: [
        "At a visual daily schedule with the finished activities turned over or marked, the learner points to or looks at the picture of the current activity when asked 'what are we doing now?'. Independent: correct on 3 of 4 checks across a day with no cue. Prompted: correct after the adult points to the marker or the finished pile.",
      ],
    },
    {
      slug: "stop-at-timer-end",
      title: "Finish when the timer ends",
      description: "I can end or hand over an activity when the visual timer runs out, after one warning.",
      subDomain: "time-awareness",
      universeRefs: ["u.executive-function.aivo.time-awareness.prek.stop-at-timer-end"],
      prerequisites: ["point-to-now", "follow-transition-cue"],
      evidence: [
        "With a visual timer in view and one warning given near the end ('almost done'), the learner stops or hands over the activity when the timer finishes, on 2 of 3 occasions. Independent: stops at the timer with the warning only. Prompted: stops after the adult shows the 'finished' card and holds out a hand. Distress is a regulation note; the timer is a support cue, never a demand to work until it expires, and a pause remains available.",
      ],
    },
    {
      slug: "show-help-card",
      title: "Show I need help",
      description: "I can show my help card, sign or gesture when I am stuck, before I leave the task.",
      subDomain: "self-monitoring",
      universeRefs: ["u.executive-function.aivo.self-monitoring.prek.show-help-card"],
      entryPoint: true,
      evidence: [
        "When stuck on a task (a puzzle piece that will not fit, a lid that will not open), the learner shows the help card, signs help, taps the adult or presses an AAC help button, on 2 of 3 occasions. Independent: the help signal before leaving the task or showing distress, with no cue. Prompted: after the adult points to the help card. Help is given immediately every time.",
      ],
    },
    {
      slug: "match-to-model",
      title: "Check my work against the picture",
      description: "I can look at the model picture and point to the parts of my work that match.",
      subDomain: "self-monitoring",
      universeRefs: ["u.executive-function.aivo.self-monitoring.prek.match-to-model"],
      prerequisites: ["sort-two-bins"],
      evidence: [
        "After building or arranging 2 or 3 pieces from a model picture, the learner points to each part of their work and the matching part of the picture when asked 'does it match?'. Independent: 2 matching parts pointed out with no cue. Prompted: after the adult points to one part of the picture. Noticing a mismatch is recorded as a strength; fixing it is a separate skill.",
      ],
    },
    {
      slug: "pretend-new-use",
      title: "Pretend it is something else",
      description: "I can use a block as a phone in pretend play after I see it done.",
      subDomain: "flexible-thinking",
      universeRefs: ["u.executive-function.aivo.flexible-thinking.prek.pretend-new-use"],
      entryPoint: true,
      evidence: [
        "After the adult models using an object a new way (a block as a phone, a bowl as a hat), the learner uses that object or another the same pretend way, on 2 of 3 models. Independent: pretend use after the model alone. Prompted: after the adult hands the learner the object and says 'your turn'. Partner-assisted: hand guided to the gesture.",
      ],
    },
    {
      slug: "accept-changed-card",
      title: "Move on when the plan changes",
      description: "I can move to the new activity when a schedule card changes, with a warning and help.",
      subDomain: "flexible-thinking",
      universeRefs: ["u.executive-function.aivo.flexible-thinking.prek.accept-changed-card"],
      prerequisites: ["point-to-now", "pretend-new-use"],
      evidence: [
        "When the adult gives a warning and swaps one schedule card for a different activity ('rain, so inside play instead of outside'), the learner moves to the new activity with adult support, on 2 of 3 changes. Independent: moves after the warning and card swap with no further cue. Prompted: moves after the adult offers a comfort item and walks alongside. Distress is a regulation note; a pause and a comfort item remain available, and the change is explained with pictures.",
      ],
    },
  ],
});
