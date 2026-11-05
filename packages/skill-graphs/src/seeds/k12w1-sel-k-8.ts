import type { SkillGraph } from "../types.js";

/**
 * K12-2 Wave 1 — sel universe expansion graph (K-8).
 *
 * New DRAFT skills for every sel universe entry that no existing seed
 * skill covers (docs/curriculum/k12-2/manifest-social.json), authored
 * against data/k12-universe/social.json per
 * docs/curriculum/k12-2/CONVENTIONS.md. One file spans the whole K-8
 * wave so cross-grade prerequisites stay within one graph
 * (validateGraph rejects cross-graph references). Grades are authored
 * in ascending order.
 *
 * Registered as an EMPTY skeleton by the integrating session so the
 * per-subject authoring slices never have to edit src/index.ts;
 * the subject slice fills in the skills.
 *
 * Everything here is DRAFT (provenance ai_drafted, reviewer null) —
 * no attestation, review fields unsigned.
 */
export const k12w1SelK8: SkillGraph = {
  id: "k12w1-sel-k-8",
  title: "SEL — K-8 universe expansion (K12-2 Wave 1, draft)",
  version: "0.1.0",
  source: "K12-2 Wave 1 — authored against data/k12-universe/social.json",
  framework: "CASEL",
  subject: "sel",
  gradeBand: "K",
  status: "draft",
  skills: [
    // ---- Kindergarten ----
    // Relationship skills
    {
      id: "aivo.sel.k.ask-to-join-play",
      title: "Ask to join a game",
      description: "I can show a group I want to play, with my words, my sign, my card, or a toy I bring.",
      subject: "sel",
      gradeBand: "K",
      frameworkRefs: [],
      prerequisites: [],
      subDomain: "relationship-skills",
      universeRefs: ["u.social.aivo.relationship-skills.k.ask-to-join-play"],
      evidenceStatements: [
        "In a play scenario or role-play, asks to join using speech, sign, an AAC symbol, or by holding out a prop, then waits for the group's answer",
        "Picks the asking move (words, symbol card, or offered prop) that fits the game shown in a picture scenario",
      ],
      // Genuine strand opener: first peer-initiation skill in this graph.
      entryPoint: true,
    },

    // Responsible decision-making
    {
      id: "aivo.sel.k.pick-a-pictured-fix",
      title: "Pick a fix for a small problem",
      description: "I can look at two picture fixes and point to the one I will try.",
      subject: "sel",
      gradeBand: "K",
      frameworkRefs: [],
      prerequisites: [],
      subDomain: "responsible-decision-making",
      universeRefs: ["u.social.aivo.responsible-decision-making.k.pick-a-pictured-fix"],
      evidenceStatements: [
        "Shown a small-problem picture (a ripped paper, a dried-out marker) with two fix cards, points to or names one fix and tries it",
        "Matches a fix card to a new small-problem picture of the same kind",
      ],
      // Genuine strand opener: first problem-solving skill in this graph.
      entryPoint: true,
    },
    {
      id: "aivo.sel.k.stay-with-choice",
      title: "Stick with my choice",
      description: "I can choose an activity and keep going with it until the timer is done.",
      subject: "sel",
      gradeBand: "K",
      frameworkRefs: [],
      prerequisites: [],
      subDomain: "responsible-decision-making",
      universeRefs: ["u.social.aivo.responsible-decision-making.k.stay-with-choice"],
      evidenceStatements: [
        "Picks a center or activity from a choice board and stays with it until the visual timer ends, with adult support as needed",
        "Shows or tells the chosen activity when asked mid-session, without switching centers",
      ],
      // Genuine strand opener: committing to a made choice needs no prior
      // skill in this graph.
      entryPoint: true,
    },

    // Self-awareness
    {
      id: "aivo.sel.k.show-likes-dislikes",
      title: "Show what I like",
      description: "I can use thumbs-up and thumbs-down spots to show things I like and things I do not.",
      subject: "sel",
      gradeBand: "K",
      frameworkRefs: [],
      prerequisites: [],
      subDomain: "self-awareness",
      universeRefs: ["u.social.aivo.self-awareness.k.show-likes-dislikes"],
      evidenceStatements: [
        "Sorts familiar activity cards under a thumbs-up or thumbs-down spot to show own likes and dislikes",
        "Picks a liked activity from a choice board when offered free-choice time",
      ],
      // Genuine strand opener: first self-knowledge skill in this graph.
      entryPoint: true,
    },
    {
      id: "aivo.sel.k.sort-situation-feelings",
      title: "Match situations to feelings",
      description: "I can put a picture of something that happens with the feeling face it goes with.",
      subject: "sel",
      gradeBand: "K",
      frameworkRefs: [],
      prerequisites: [],
      subDomain: "self-awareness",
      universeRefs: ["u.social.aivo.self-awareness.k.sort-situation-feelings"],
      evidenceStatements: [
        "Places situation cards (lost toy, birthday, loud noise) under the feeling face that usually goes with each one",
        "Picks the matching feeling symbol when a familiar situation is acted out or described",
      ],
      // Graph-local entry point: the true prerequisite
      // (casel.k2.self_awareness.feelings, naming own feelings) lives in
      // the existing casel-sel-k2 graph, which this graph cannot reference.
      entryPoint: true,
    },

    // Self-management
    {
      id: "aivo.sel.k.ask-break-with-card",
      title: "Ask for a break with my card",
      description: "I can hand my break card or press my break button when I need to stop for a bit.",
      subject: "sel",
      gradeBand: "K",
      frameworkRefs: [],
      prerequisites: [],
      subDomain: "self-management",
      universeRefs: ["u.social.aivo.self-management.k.ask-break-with-card"],
      evidenceStatements: [
        "When an activity feels too hard or too loud, hands a break card or presses a break symbol before walking away",
        "Comes back to the activity when the break ends, with adult support as needed",
      ],
      // Graph-local entry point: the true prerequisite
      // (casel.k2.self_management.calm, picking a calm-down strategy)
      // lives in the existing casel-sel-k2 graph.
      entryPoint: true,
    },
    {
      id: "aivo.sel.k.switch-on-signal",
      title: "Switch when the signal comes",
      description: "I can stop my activity and start cleaning up when I see or hear the signal.",
      subject: "sel",
      gradeBand: "K",
      frameworkRefs: [],
      prerequisites: [],
      subDomain: "self-management",
      universeRefs: ["u.social.aivo.self-management.k.switch-on-signal"],
      evidenceStatements: [
        "Stops the current activity at the clean-up signal and begins putting materials away while the visual timer runs",
        "Moves to the next activity area after cleanup with no more than one reminder",
      ],
      // Genuine strand opener: responding to a class signal needs no prior
      // skill in this graph.
      entryPoint: true,
    },

    // Social awareness
    {
      id: "aivo.sel.k.choose-helping-action",
      title: "Pick a way to help",
      description: "I can pick the helping card that fits what a child in a picture needs.",
      subject: "sel",
      gradeBand: "K",
      frameworkRefs: [],
      prerequisites: [],
      subDomain: "social-awareness",
      universeRefs: ["u.social.aivo.social-awareness.k.choose-helping-action"],
      evidenceStatements: [
        "Shown a picture of a child who needs help (fell down, dropped crayons), selects the helping-action card that fits (get a bandage, help pick up, get the teacher)",
        "Acts out or points to the chosen help in a role-play with a puppet or partner",
      ],
      // Graph-local entry point: the true prerequisite
      // (casel.k2.social_awareness.perspective, reading how a friend
      // feels) lives in the existing casel-sel-k2 graph.
      entryPoint: true,
    },
    {
      id: "aivo.sel.k.same-different-sort",
      title: "Find same and different with a partner",
      description: "I can work with a partner to find which likes we share and which are different.",
      subject: "sel",
      gradeBand: "K",
      frameworkRefs: [],
      prerequisites: ["aivo.sel.k.show-likes-dislikes"],
      subDomain: "social-awareness",
      universeRefs: ["u.social.aivo.social-awareness.k.same-different-sort"],
      evidenceStatements: [
        "With a partner, sorts both children's like-and-dislike cards into a same pile and a different pile",
        "Points to or names one like that is the same for both partners and one that is different",
      ],
    },

    // ---- Grade 1 ----
    // Relationship skills
    {
      id: "aivo.sel.1.invite-lone-peer",
      title: "Invite someone to join",
      description: "I can notice a classmate sitting alone and ask them to come join us.",
      subject: "sel",
      gradeBand: "1",
      frameworkRefs: [],
      prerequisites: ["aivo.sel.k.ask-to-join-play"],
      subDomain: "relationship-skills",
      universeRefs: ["u.social.aivo.relationship-skills.1.invite-lone-peer"],
      evidenceStatements: [
        "In a scenario or role-play, notices the child who is alone and offers an invitation with words, a wave-over gesture, or a symbol card",
        "Selects the inviting move from choices when shown a playground picture with a lone peer",
      ],
    },
    {
      id: "aivo.sel.1.split-partner-task",
      title: "Split a job with a partner",
      description: "I can share out the steps of a job so my partner and I each do a part.",
      subject: "sel",
      gradeBand: "1",
      frameworkRefs: [],
      prerequisites: [],
      subDomain: "relationship-skills",
      universeRefs: ["u.social.aivo.relationship-skills.1.split-partner-task"],
      evidenceStatements: [
        "With a partner, points to or says who does each step on a two-step task card, then completes own step",
        "Finishes the shared task with each partner having done at least one step",
      ],
      // Graph-local entry point: the true prerequisite
      // (casel.k2.relationship.share, taking turns and sharing with a
      // partner) lives in the existing casel-sel-k2 graph.
      entryPoint: true,
    },
    {
      id: "aivo.sel.1.words-not-grabbing",
      title: "Use my words, not my hands",
      description: "I can say or show 'stop', 'my turn', or 'help please' when something is not working.",
      subject: "sel",
      gradeBand: "1",
      frameworkRefs: [],
      prerequisites: ["aivo.sel.k.ask-to-join-play"],
      subDomain: "relationship-skills",
      universeRefs: ["u.social.aivo.relationship-skills.1.words-not-grabbing"],
      evidenceStatements: [
        "In a conflict role-play (a classmate takes a marker), says, signs, or presses 'stop' or 'my turn' instead of grabbing or pushing",
        "Picks the taught word or symbol card that fits each pictured conflict",
      ],
    },

    // Responsible decision-making
    {
      id: "aivo.sel.1.explain-class-rule",
      title: "Tell why a class rule helps",
      description: "I can pick a class rule and tell or show what it keeps safe or fair.",
      subject: "sel",
      gradeBand: "1",
      frameworkRefs: [],
      prerequisites: [],
      subDomain: "responsible-decision-making",
      universeRefs: ["u.social.aivo.responsible-decision-making.1.explain-class-rule"],
      evidenceStatements: [
        "Chooses one class agreement and tells, signs, or selects what could go wrong without it",
        "Places rule cards under a 'keeps us safe' or 'makes it fair' label and shows one example",
      ],
      // Graph-local entry point: the true prerequisite
      // (casel.k2.decision.safe, telling safe from not-safe) lives in the
      // existing casel-sel-k2 graph.
      entryPoint: true,
    },
    {
      id: "aivo.sel.1.name-problem-first",
      title: "Name the problem first",
      description: "I can tell or show what went wrong before I pick a way to fix it.",
      subject: "sel",
      gradeBand: "1",
      frameworkRefs: [],
      prerequisites: ["aivo.sel.k.pick-a-pictured-fix"],
      subDomain: "responsible-decision-making",
      universeRefs: ["u.social.aivo.responsible-decision-making.1.name-problem-first"],
      evidenceStatements: [
        "Given a problem scenario, states, points to, or selects the problem picture before choosing from the fix options",
        "Sorts problem cards and fix cards into the right piles for two scenarios",
      ],
    },
    {
      id: "aivo.sel.1.predict-two-outcomes",
      title: "Guess what happens next",
      description: "I can look at two choices in a story and show what each one would make happen.",
      subject: "sel",
      gradeBand: "1",
      frameworkRefs: [],
      prerequisites: ["aivo.sel.1.name-problem-first"],
      subDomain: "responsible-decision-making",
      universeRefs: ["u.social.aivo.responsible-decision-making.1.predict-two-outcomes"],
      evidenceStatements: [
        "For a story character facing two choices, tells, signs, or points to what would happen next for each one",
        "Matches an outcome picture to each choice card",
      ],
    },

    // Self-awareness
    {
      id: "aivo.sel.1.choose-strength-card",
      title: "Find one of my strengths",
      description: "I can pick a card that shows something I am good at and share one time I did it.",
      subject: "sel",
      gradeBand: "1",
      frameworkRefs: [],
      prerequisites: ["aivo.sel.k.show-likes-dislikes"],
      subDomain: "self-awareness",
      universeRefs: ["u.social.aivo.self-awareness.1.choose-strength-card"],
      evidenceStatements: [
        "Chooses a strength card (building, drawing, remembering, helping) that fits and shows or tells one example of using it",
        "Points to the matching work sample, photo, or drawing that shows the strength in action",
      ],
    },
    {
      id: "aivo.sel.1.wider-feeling-words",
      title: "Use more feeling words",
      description: "I can show feelings like proud, worried, frustrated, and calm, not just happy, sad, and mad.",
      subject: "sel",
      gradeBand: "1",
      frameworkRefs: [],
      prerequisites: [],
      subDomain: "self-awareness",
      universeRefs: ["u.social.aivo.self-awareness.1.wider-feeling-words"],
      evidenceStatements: [
        "At daily check-in, names, signs, or selects a more exact feeling word (frustrated, worried, proud, calm) that fits",
        "Matches the new feeling words or symbols to picture scenarios",
      ],
      // Graph-local entry point: the true prerequisite
      // (casel.k2.self_awareness.feelings, naming basic feelings) lives in
      // the existing casel-sel-k2 graph.
      entryPoint: true,
    },

    // Self-management
    {
      id: "aivo.sel.1.daily-goal-card",
      title: "Pick a goal for today",
      description: "I can choose one small goal in the morning and check at the end of the day if I did it.",
      subject: "sel",
      gradeBand: "1",
      frameworkRefs: [],
      prerequisites: ["aivo.sel.k.stay-with-choice"],
      subDomain: "self-management",
      universeRefs: ["u.social.aivo.self-management.1.daily-goal-card"],
      evidenceStatements: [
        "Selects one goal from a picture or word menu at the start of the day",
        "At day's end, marks done or not-done for the goal and shows what was done",
      ],
    },
    {
      id: "aivo.sel.1.ten-minute-work-block",
      title: "Work for ten minutes with a break",
      description: "I can keep working on one task while the visual timer runs, with one planned break to move.",
      subject: "sel",
      gradeBand: "1",
      frameworkRefs: [],
      prerequisites: ["aivo.sel.k.ask-break-with-card", "aivo.sel.k.switch-on-signal"],
      subDomain: "self-management",
      universeRefs: ["u.social.aivo.self-management.1.ten-minute-work-block"],
      evidenceStatements: [
        "Stays with one task for a ten-minute block shown on a visual timer, taking the one planned movement break and coming back after it",
        "Starts the planned break at the agreed point instead of leaving the task at another time",
      ],
    },

    // Social awareness
    {
      id: "aivo.sel.1.decode-common-gestures",
      title: "Read common gestures",
      description: "I can tell what a wave, a thumbs-up, or a 'stop' hand usually means.",
      subject: "sel",
      gradeBand: "1",
      frameworkRefs: [],
      prerequisites: [],
      subDomain: "social-awareness",
      universeRefs: ["u.social.aivo.social-awareness.1.decode-common-gestures"],
      evidenceStatements: [
        "Matches gesture pictures or short clips (wave, thumbs-up, stop hand) to meaning cards",
        "Responds to a partner's gesture in role-play with an action that fits it",
      ],
      // Graph-local entry point: the true prerequisite
      // (casel.k2.social_awareness.perspective, reading faces) lives in
      // the existing casel-sel-k2 graph.
      entryPoint: true,
    },
    {
      id: "aivo.sel.1.predict-character-feeling",
      title: "Guess a character's feeling",
      description: "I can stop in a story and show the feeling the character will have next.",
      subject: "sel",
      gradeBand: "1",
      frameworkRefs: [],
      prerequisites: ["aivo.sel.k.sort-situation-feelings"],
      subDomain: "social-awareness",
      universeRefs: ["u.social.aivo.social-awareness.1.predict-character-feeling"],
      evidenceStatements: [
        "Before the page turn, names or selects the feeling the character will likely have after the event",
        "Points to the story clue that supports the prediction",
      ],
    },
    {
      id: "aivo.sel.1.spot-peer-wants",
      title: "See what a friend needs",
      description: "I can watch what a classmate is doing and bring the help that fits.",
      subject: "sel",
      gradeBand: "1",
      frameworkRefs: [],
      prerequisites: ["aivo.sel.k.choose-helping-action"],
      subDomain: "social-awareness",
      universeRefs: ["u.social.aivo.social-awareness.1.spot-peer-wants"],
      evidenceStatements: [
        "In role-play, watches a peer reaching, searching, or waiting and offers the fitting help (hands the item, makes space)",
        "Matches pictured peer actions (reaching, waiting, searching) to what the peer wants",
      ],
    },

    // ---- Grade 2 ----
    // Relationship skills
    {
      id: "aivo.sel.2.carry-group-role",
      title: "Do my job in the group",
      description: "I can hold my group job from the start of a game to its end.",
      subject: "sel",
      gradeBand: "2",
      frameworkRefs: [],
      prerequisites: ["aivo.sel.1.split-partner-task"],
      subDomain: "relationship-skills",
      universeRefs: ["u.social.aivo.relationship-skills.2.carry-group-role"],
      evidenceStatements: [
        "Carries an assigned role (leader, timekeeper, materials) through a whole group game, using a role card as a reminder",
        "Names or points to what each role does when roles are handed out",
      ],
    },
    {
      id: "aivo.sel.2.specific-compliment",
      title: "Give a real compliment",
      description: "I can thank or praise a classmate for the exact thing they did.",
      subject: "sel",
      gradeBand: "2",
      frameworkRefs: [],
      prerequisites: ["aivo.sel.1.invite-lone-peer"],
      subDomain: "relationship-skills",
      universeRefs: ["u.social.aivo.relationship-skills.2.specific-compliment"],
      evidenceStatements: [
        "Gives a compliment or thank-you that names the classmate's specific action, by speech, writing, or a symbol sentence strip",
        "Sorts compliment examples into 'names the action' and 'too general' piles",
      ],
    },

    // Responsible decision-making
    {
      id: "aivo.sel.2.accident-or-on-purpose",
      title: "Accident or on purpose?",
      description: "I can sort what happened as an accident or done on purpose, then pick a fair next step.",
      subject: "sel",
      gradeBand: "2",
      frameworkRefs: [],
      prerequisites: ["aivo.sel.1.name-problem-first"],
      subDomain: "responsible-decision-making",
      universeRefs: ["u.social.aivo.responsible-decision-making.2.accident-or-on-purpose"],
      evidenceStatements: [
        "Sorts scenario cards into accident and on-purpose piles using the clues shown",
        "Picks a fair response card for each pile, such as 'it's okay, let's fix it' for an accident and 'say stop or get help' for on purpose",
      ],
    },
    {
      id: "aivo.sel.2.size-the-problem",
      title: "How big is the problem?",
      description: "I can tell which problems I can fix myself and which ones need a grown-up.",
      subject: "sel",
      gradeBand: "2",
      frameworkRefs: [],
      prerequisites: ["aivo.sel.1.name-problem-first"],
      subDomain: "responsible-decision-making",
      universeRefs: ["u.social.aivo.responsible-decision-making.2.size-the-problem"],
      evidenceStatements: [
        "Places problem pictures on a small-medium-big problem scale",
        "For each placed problem, points to 'I can handle it' or 'adult help' and names one fix for a small one",
      ],
    },

    // Self-awareness
    {
      id: "aivo.sel.2.feeling-when-frame",
      title: "Tell my feeling and its reason",
      description: "I can connect a feeling word to the moment that brought it.",
      subject: "sel",
      gradeBand: "2",
      frameworkRefs: [],
      prerequisites: ["aivo.sel.1.wider-feeling-words"],
      subDomain: "self-awareness",
      universeRefs: ["u.social.aivo.self-awareness.2.feeling-when-frame"],
      evidenceStatements: [
        "Completes 'I felt ___ when ___' about a neutral school moment (recess, a finished project) by speaking, writing, or building it with symbols",
        "Matches feeling words to the events that brought them in example sentences",
      ],
    },
    {
      id: "aivo.sel.2.rate-feeling-size",
      title: "Rate how big a feeling is",
      description: "I can point to the spot on a feelings thermometer that matches how strong my feeling is.",
      subject: "sel",
      gradeBand: "2",
      frameworkRefs: [],
      prerequisites: ["aivo.sel.1.wider-feeling-words"],
      subDomain: "self-awareness",
      universeRefs: ["u.social.aivo.self-awareness.2.rate-feeling-size"],
      evidenceStatements: [
        "At real check-ins, marks or points to small, medium, or big on a feelings scale for own current feeling",
        "Rates the likely feeling size for pictured scenarios and shows one difference between a small and a big version of the same feeling",
      ],
    },
    {
      id: "aivo.sel.2.strengths-chart",
      title: "Chart my strengths and my next step",
      description: "I can show two things I do well and one thing I am still practicing.",
      subject: "sel",
      gradeBand: "2",
      frameworkRefs: [],
      prerequisites: ["aivo.sel.1.choose-strength-card"],
      subDomain: "self-awareness",
      universeRefs: ["u.social.aivo.self-awareness.2.strengths-chart"],
      evidenceStatements: [
        "Fills a chart with two strengths and one still-learning item by writing, drawing, or placing cards",
        "Gives or points to an example for one listed strength",
      ],
    },

    // Self-management
    {
      id: "aivo.sel.2.match-strategy-to-size",
      title: "Match the strategy to the feeling",
      description: "I can pick a small strategy for a small feeling and a bigger one for a big feeling.",
      subject: "sel",
      gradeBand: "2",
      frameworkRefs: [],
      prerequisites: ["aivo.sel.2.rate-feeling-size"],
      subDomain: "self-management",
      universeRefs: ["u.social.aivo.self-management.2.match-strategy-to-size"],
      evidenceStatements: [
        "Given a rated feeling size, selects a strategy card that fits it and tells or shows why",
        "Matches strategy cards (breathe in place, take a break away) to levels on a feelings thermometer",
      ],
    },
    {
      id: "aivo.sel.2.return-after-break",
      title: "Come back after my break",
      description: "I can finish my break and go back to the same work without being asked twice.",
      subject: "sel",
      gradeBand: "2",
      frameworkRefs: [],
      prerequisites: ["aivo.sel.1.ten-minute-work-block"],
      subDomain: "self-management",
      universeRefs: ["u.social.aivo.self-management.2.return-after-break"],
      evidenceStatements: [
        "After a planned short break, returns to the same task with at most one reminder",
        "Shows or tells the break plan (what kind of break, how long, what comes after) before taking it",
      ],
    },
    {
      id: "aivo.sel.2.week-goal-steps",
      title: "Break a week goal into steps",
      description: "I can split my weekly goal into small steps and check each step off as I finish.",
      subject: "sel",
      gradeBand: "2",
      frameworkRefs: [],
      prerequisites: ["aivo.sel.1.daily-goal-card"],
      subDomain: "self-management",
      universeRefs: ["u.social.aivo.self-management.2.week-goal-steps"],
      evidenceStatements: [
        "Picks a one-week goal and splits it into two or three steps on a chart",
        "Ticks off each finished step across the week and shows the completed chart",
      ],
    },

    // Social awareness
    {
      id: "aivo.sel.2.match-helpers-problems",
      title: "Know who helps with what",
      description: "I can match a problem to the school adult whose job is to help with it.",
      subject: "sel",
      gradeBand: "2",
      frameworkRefs: [],
      prerequisites: ["aivo.sel.2.size-the-problem"],
      subDomain: "social-awareness",
      universeRefs: ["u.social.aivo.social-awareness.2.match-helpers-problems"],
      evidenceStatements: [
        "Matches helper cards (nurse, counselor, teacher, office staff) to pictures of the problems each one helps with",
        "Given a new problem scenario, points to or names the adult to go to first",
      ],
    },
    {
      id: "aivo.sel.2.retell-other-view",
      title: "Tell it from the other side",
      description: "I can retell what happened the way the other child saw it.",
      subject: "sel",
      gradeBand: "2",
      frameworkRefs: [],
      prerequisites: ["aivo.sel.1.predict-character-feeling"],
      subDomain: "social-awareness",
      universeRefs: ["u.social.aivo.social-awareness.2.retell-other-view"],
      evidenceStatements: [
        "After hearing a two-child playground disagreement story, retells or acts out the event from the other child's side",
        "Selects the statement that shows what the other child wanted",
      ],
    },
    {
      id: "aivo.sel.2.same-event-different-feelings",
      title: "One event, two feelings",
      description: "I can show how one event can bring different feelings to different people.",
      subject: "sel",
      gradeBand: "2",
      frameworkRefs: [],
      prerequisites: ["aivo.sel.1.predict-character-feeling"],
      subDomain: "social-awareness",
      universeRefs: ["u.social.aivo.social-awareness.2.same-event-different-feelings"],
      evidenceStatements: [
        "For an event card (surprise party, loud assembly), places a different feeling face for each of two characters and tells or shows why",
        "Names or selects one reason the same event feels different to each person",
      ],
    },
  ],
};
