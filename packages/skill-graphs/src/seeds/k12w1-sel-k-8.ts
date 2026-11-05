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

    // ---- Grade 3 ----
    // Relationship skills
    {
      id: "aivo.sel.3.agreed-listening-signal",
      title: "Show I am listening",
      description: "I can use our agreed signal while a partner talks and repeat back one thing they said.",
      subject: "sel",
      gradeBand: "3",
      frameworkRefs: [],
      prerequisites: ["aivo.sel.2.carry-group-role"],
      subDomain: "relationship-skills",
      universeRefs: ["u.social.aivo.relationship-skills.3.agreed-listening-signal"],
      evidenceStatements: [
        "During partner talk, uses the agreed listening signal (orienting the body, nodding, or placing a listening card)",
        "After the partner finishes, says, signs, or selects one thing the partner said",
      ],
    },
    {
      id: "aivo.sel.3.apologize-and-repair",
      title: "Apologize and make it right",
      description: "I can say sorry for the exact thing I did and offer one way to make it better.",
      subject: "sel",
      gradeBand: "3",
      frameworkRefs: [],
      prerequisites: ["aivo.sel.2.specific-compliment"],
      subDomain: "relationship-skills",
      universeRefs: ["u.social.aivo.relationship-skills.3.apologize-and-repair"],
      evidenceStatements: [
        "In a scenario or real moment, gives an apology that names the specific action, by speech, writing, or symbol strip",
        "Offers a repair that fits the harm (fix it, redo it, help out) and follows through or shows the step",
      ],
    },
    {
      id: "aivo.sel.3.disagree-with-idea",
      title: "Disagree with the idea, not the person",
      description: "I can use a sentence frame to push back on an idea while staying kind to its owner.",
      subject: "sel",
      gradeBand: "3",
      frameworkRefs: [],
      prerequisites: ["aivo.sel.2.carry-group-role"],
      subDomain: "relationship-skills",
      universeRefs: ["u.social.aivo.relationship-skills.3.disagree-with-idea"],
      evidenceStatements: [
        "During group work, uses a frame ('I see it differently because…') to disagree with an idea without blame or name-calling",
        "Sorts example statements into 'about the idea' and 'about the person' piles",
      ],
    },

    // Responsible decision-making
    {
      id: "aivo.sel.3.own-up-and-repair",
      title: "Own my mistake",
      description: "I can admit a mistake was mine and choose my own way to make up for it.",
      subject: "sel",
      gradeBand: "3",
      frameworkRefs: [],
      prerequisites: ["aivo.sel.2.accident-or-on-purpose"],
      subDomain: "responsible-decision-making",
      universeRefs: ["u.social.aivo.responsible-decision-making.3.own-up-and-repair"],
      evidenceStatements: [
        "In a scenario where own action caused a problem, states or signals that it was their doing, without shifting blame",
        "Picks a repair action without being offered a list, and carries it out or shows the plan",
      ],
    },
    {
      id: "aivo.sel.3.pros-cons-t-chart",
      title: "Weigh a choice on a T-chart",
      description: "I can fill both sides of a T-chart for a real choice and go with the stronger side.",
      subject: "sel",
      gradeBand: "3",
      frameworkRefs: [],
      prerequisites: ["aivo.sel.1.predict-two-outcomes"],
      subDomain: "responsible-decision-making",
      universeRefs: ["u.social.aivo.responsible-decision-making.3.pros-cons-t-chart"],
      evidenceStatements: [
        "For a real school choice (which club, which book), writes, draws, or places at least two pros and two cons on a T-chart",
        "Picks the option whose side is stronger and gives or points to one reason from the chart",
      ],
    },
    {
      id: "aivo.sel.3.two-solutions-first",
      title: "Think of two ways first",
      description: "I can list two different ways to solve a problem before choosing one.",
      subject: "sel",
      gradeBand: "3",
      frameworkRefs: [],
      prerequisites: ["aivo.sel.2.size-the-problem"],
      subDomain: "responsible-decision-making",
      universeRefs: ["u.social.aivo.responsible-decision-making.3.two-solutions-first"],
      evidenceStatements: [
        "Given a problem scenario, produces two different solutions by saying, writing, or assembling solution cards before choosing",
        "Marks which solution was picked and shows one reason it beat the other",
      ],
    },

    // Self-awareness
    {
      id: "aivo.sel.3.name-personal-triggers",
      title: "Know my triggers",
      description: "I can mark two situations that often start a big feeling for me.",
      subject: "sel",
      gradeBand: "3",
      frameworkRefs: [],
      prerequisites: ["aivo.sel.2.feeling-when-frame"],
      subDomain: "self-awareness",
      universeRefs: ["u.social.aivo.self-awareness.3.name-personal-triggers"],
      evidenceStatements: [
        "On a trigger checklist of everyday situations (loud rooms, schedule changes, losing a game), marks two that often start a big feeling for them",
        "Matches each marked trigger to the feeling it usually brings",
      ],
    },
    {
      id: "aivo.sel.3.two-feelings-at-once",
      title: "Feel two things at once",
      description: "I can spot when one event gives me two feelings together, like excited and nervous.",
      subject: "sel",
      gradeBand: "3",
      frameworkRefs: [],
      prerequisites: ["aivo.sel.2.feeling-when-frame"],
      subDomain: "self-awareness",
      universeRefs: ["u.social.aivo.self-awareness.3.two-feelings-at-once"],
      evidenceStatements: [
        "For an event like a class trip, names, signs, or selects two feelings happening at the same time",
        "Places two feeling cards on one scenario card and shows a clue for each",
      ],
    },

    // Self-management
    {
      id: "aivo.sel.3.focus-tool-fifteen",
      title: "Pick a focus tool and use it",
      description: "I can choose a tool that blocks distractions and finish my work block with it.",
      subject: "sel",
      gradeBand: "3",
      frameworkRefs: [],
      prerequisites: ["aivo.sel.2.return-after-break"],
      subDomain: "self-management",
      universeRefs: ["u.social.aivo.self-management.3.focus-tool-fifteen"],
      evidenceStatements: [
        "Chooses a focus tool (desk screen, headphones, seat change) before starting and uses it through a fifteen-minute work block in a busy room",
        "Finishes the block's task and tells or shows whether the tool helped",
      ],
    },
    {
      id: "aivo.sel.3.split-assignment-dates",
      title: "Plan a multi-day assignment",
      description: "I can break a big assignment into steps and give each step its own day.",
      subject: "sel",
      gradeBand: "3",
      frameworkRefs: [],
      prerequisites: ["aivo.sel.2.week-goal-steps"],
      subDomain: "self-management",
      universeRefs: ["u.social.aivo.self-management.3.split-assignment-dates"],
      evidenceStatements: [
        "Splits a multi-day assignment into at least three steps and writes or places a date beside each one",
        "Checks steps off on their dates, or moves a missed step to a new date",
      ],
    },
    {
      id: "aivo.sel.3.try-strategy-first",
      title: "Try my strategy first",
      description: "I can use one of my own calm-down tools before I call an adult, then share how it went.",
      subject: "sel",
      gradeBand: "3",
      frameworkRefs: [],
      prerequisites: ["aivo.sel.2.match-strategy-to-size"],
      subDomain: "self-management",
      universeRefs: ["u.social.aivo.self-management.3.try-strategy-first"],
      evidenceStatements: [
        "When upset, uses one self-chosen regulation strategy before seeking adult help, with the adult as backup",
        "Reports with words, a card, or a scale whether the strategy worked",
      ],
    },

    // Social awareness
    {
      id: "aivo.sel.3.compare-setting-rules",
      title: "Different places, different rules",
      description: "I can tell how what's okay in one school place is different in another.",
      subject: "sel",
      gradeBand: "3",
      frameworkRefs: [],
      prerequisites: ["aivo.sel.1.explain-class-rule"],
      subDomain: "social-awareness",
      universeRefs: ["u.social.aivo.social-awareness.3.compare-setting-rules"],
      evidenceStatements: [
        "For two school settings (library, gym), names or selects one behavior that is expected in one and not the other",
        "Sorts behavior cards under the setting where each one fits",
      ],
    },
    {
      id: "aivo.sel.3.feeling-clue-checklist",
      title: "Use clues, then check",
      description: "I can gather face, body, tone, and situation clues about someone's feeling and ask them if my guess fits.",
      subject: "sel",
      gradeBand: "3",
      frameworkRefs: [],
      prerequisites: ["aivo.sel.2.same-event-different-feelings"],
      subDomain: "social-awareness",
      universeRefs: ["u.social.aivo.social-awareness.3.feeling-clue-checklist"],
      evidenceStatements: [
        "Fills a clue checklist (face, body, tone, situation) for a pictured or role-played person and makes a best guess at the feeling",
        "Checks the guess by asking the person or selecting the asking move, and revises it if the answer differs",
      ],
    },
    {
      id: "aivo.sel.3.state-both-sides",
      title: "Say what each side wants",
      description: "I can name what both people in a disagreement are hoping for.",
      subject: "sel",
      gradeBand: "3",
      frameworkRefs: [],
      prerequisites: ["aivo.sel.2.retell-other-view"],
      subDomain: "social-awareness",
      universeRefs: ["u.social.aivo.social-awareness.3.state-both-sides"],
      evidenceStatements: [
        "After a story disagreement, states, writes, or builds one sentence for what each side wants",
        "Points to the story detail that shows each side's want",
      ],
    },

    // ---- Grade 4 ----
    // Relationship skills
    {
      id: "aivo.sel.4.adapt-game-rules",
      title: "Change the rules so everyone plays",
      description: "I can adjust how a game works so a classmate who plays differently gets a full part.",
      subject: "sel",
      gradeBand: "4",
      frameworkRefs: [],
      prerequisites: ["aivo.sel.2.carry-group-role"],
      subDomain: "relationship-skills",
      universeRefs: ["u.social.aivo.relationship-skills.4.adapt-game-rules"],
      evidenceStatements: [
        "In a scenario, picks or proposes one rule change that lets a classmate who moves or communicates differently take a full part in the game",
        "Explains or shows how the changed rule keeps the game working for everyone",
      ],
    },
    {
      id: "aivo.sel.4.friendship-checkin",
      title: "Check in after a falling-out",
      description: "I can go back to a friend after an argument and name one change for next time.",
      subject: "sel",
      gradeBand: "4",
      frameworkRefs: [],
      prerequisites: ["aivo.sel.3.apologize-and-repair"],
      subDomain: "relationship-skills",
      universeRefs: ["u.social.aivo.relationship-skills.4.friendship-checkin"],
      evidenceStatements: [
        "In a role-play after a falling-out, opens a check-in ('are we okay?') by speech, message, or symbol strip",
        "Names or selects one thing to do differently the next time",
      ],
    },
    {
      id: "aivo.sel.4.negotiate-and-rotate",
      title: "Trade roles fairly",
      description: "I can work out who takes each group role this round and swap them next round.",
      subject: "sel",
      gradeBand: "4",
      frameworkRefs: [],
      prerequisites: ["aivo.sel.2.carry-group-role", "aivo.sel.3.disagree-with-idea"],
      subDomain: "relationship-skills",
      universeRefs: ["u.social.aivo.relationship-skills.4.negotiate-and-rotate"],
      evidenceStatements: [
        "In a group task, states or signals a role preference, hears others' preferences, and agrees on a split",
        "Uses a rotation chart so each member gets a different role the next round",
      ],
    },

    // Responsible decision-making
    {
      id: "aivo.sel.4.block-report-tell",
      title: "Pick the right online response",
      description: "I can match an unkind or unsafe online moment to the response that fits it.",
      subject: "sel",
      gradeBand: "4",
      frameworkRefs: [],
      prerequisites: ["aivo.sel.2.size-the-problem"],
      subDomain: "responsible-decision-making",
      universeRefs: ["u.social.aivo.responsible-decision-making.4.block-report-tell"],
      evidenceStatements: [
        "For each synthetic online scenario (mean message, stranger request), selects block, report, save, or tell-an-adult and shows why it fits",
        "Sorts the scenarios into 'handle with one tap' and 'needs an adult' groups",
      ],
    },
    {
      id: "aivo.sel.4.check-effects-on-others",
      title: "Check who else it touches",
      description: "I can list who else my choice would affect and how, before I act.",
      subject: "sel",
      gradeBand: "4",
      frameworkRefs: [],
      prerequisites: ["aivo.sel.3.pros-cons-t-chart"],
      subDomain: "responsible-decision-making",
      universeRefs: ["u.social.aivo.responsible-decision-making.4.check-effects-on-others"],
      evidenceStatements: [
        "Before deciding in a scenario, names or marks at least two other people the choice would touch and how",
        "Revises a draft choice when its effect on someone else is shown to be unfair",
      ],
    },
    {
      id: "aivo.sel.4.pressure-decision-steps",
      title: "Decide under peer pressure",
      description: "I can run the decision steps in a pressure moment and pick my way out.",
      subject: "sel",
      gradeBand: "4",
      frameworkRefs: [],
      prerequisites: ["aivo.sel.3.two-solutions-first"],
      subDomain: "responsible-decision-making",
      universeRefs: ["u.social.aivo.responsible-decision-making.4.pressure-decision-steps"],
      evidenceStatements: [
        "Walks a peer-pressure scenario through the decision steps (stop, options, outcomes, choose)",
        "Selects or says a refusal or exit line that fits the scenario and keeps the learner safe",
      ],
    },

    // Self-awareness
    {
      id: "aivo.sel.4.exact-feeling-words",
      title: "Pick the exact feeling word",
      description: "I can trade 'mad' or 'sad' for the word that fits best, like annoyed, disappointed, or relieved.",
      subject: "sel",
      gradeBand: "4",
      frameworkRefs: [],
      prerequisites: ["aivo.sel.3.two-feelings-at-once"],
      subDomain: "self-awareness",
      universeRefs: ["u.social.aivo.self-awareness.4.exact-feeling-words"],
      evidenceStatements: [
        "Replaces a basic feeling word with a more exact one (annoyed, disappointed, relieved) when retelling a neutral event",
        "Sorts exact feeling words under their basic families and picks the best fit for scenarios",
      ],
    },
    {
      id: "aivo.sel.4.name-learning-needs",
      title: "Know what helps me learn",
      description: "I can name one support that keeps me focused or calm and the moments I need it.",
      subject: "sel",
      gradeBand: "4",
      frameworkRefs: [],
      prerequisites: ["aivo.sel.3.name-personal-triggers"],
      subDomain: "self-awareness",
      universeRefs: ["u.social.aivo.self-awareness.4.name-learning-needs"],
      evidenceStatements: [
        "Names, writes, or selects one support (movement break, quiet corner, fidget) that helps them learn or stay regulated",
        "Tells or shows when they use it (which class, which moments)",
      ],
    },
    {
      id: "aivo.sel.4.think-feel-do-triangle",
      title: "Connect thought, feeling, action",
      description: "I can show how one of my thoughts led to a feeling and then to what I did.",
      subject: "sel",
      gradeBand: "4",
      frameworkRefs: [],
      prerequisites: ["aivo.sel.2.feeling-when-frame"],
      subDomain: "self-awareness",
      universeRefs: ["u.social.aivo.self-awareness.4.think-feel-do-triangle"],
      evidenceStatements: [
        "Places one own neutral example (missed bus, won a game) onto a think-feel-do triangle with a thought, a feeling, and an action",
        "Shows how changing the thought could change the feeling or the action in the same example",
      ],
    },

    // Self-management
    {
      id: "aivo.sel.4.build-calm-kit",
      title: "Build my calm kit",
      description: "I can put together my own kit of calming tools and say which moment each one is for.",
      subject: "sel",
      gradeBand: "4",
      frameworkRefs: [],
      prerequisites: ["aivo.sel.3.try-strategy-first"],
      subDomain: "self-management",
      universeRefs: ["u.social.aivo.self-management.4.build-calm-kit"],
      evidenceStatements: [
        "Assembles a personal calm kit (sensory tools, break card, playlist) from options",
        "For each item, tells, writes, or points to the kind of moment it helps with",
      ],
    },
    {
      id: "aivo.sel.4.midpoint-goal-check",
      title: "Check my goal halfway",
      description: "I can stop at the middle of a goal, see how it is going, and fix one step that is not working.",
      subject: "sel",
      gradeBand: "4",
      frameworkRefs: [],
      prerequisites: ["aivo.sel.3.split-assignment-dates"],
      subDomain: "self-management",
      universeRefs: ["u.social.aivo.self-management.4.midpoint-goal-check"],
      evidenceStatements: [
        "At a goal's midpoint, marks each step as on-track or stuck",
        "Changes one stuck step (new time, smaller piece, added support) and continues with the revised plan",
      ],
    },

    // Social awareness
    {
      id: "aivo.sel.4.find-hidden-expectations",
      title: "Find the unwritten rule",
      description: "I can figure out a rule nobody said out loud by watching and asking one good question.",
      subject: "sel",
      gradeBand: "4",
      frameworkRefs: [],
      prerequisites: ["aivo.sel.3.compare-setting-rules"],
      subDomain: "social-awareness",
      universeRefs: ["u.social.aivo.social-awareness.4.find-hidden-expectations"],
      evidenceStatements: [
        "In a scenario about a new setting, names or selects the unstated expectation after watching what others do",
        "Asks or selects one clarifying question to confirm it",
      ],
    },
    {
      id: "aivo.sel.4.name-feeling-response",
      title: "Answer a feeling with care",
      description: "I can reply to a classmate's feeling by naming it back without calling it wrong.",
      subject: "sel",
      gradeBand: "4",
      frameworkRefs: [],
      prerequisites: ["aivo.sel.3.feeling-clue-checklist"],
      subDomain: "social-awareness",
      universeRefs: ["u.social.aivo.social-awareness.4.name-feeling-response"],
      evidenceStatements: [
        "When a peer states a feeling in a role-play, replies with a statement that names the feeling ('that sounds frustrating') by speech, writing, or symbol strip",
        "Sorts response examples into 'names without judging' and 'dismisses or judges' piles",
      ],
    },
    {
      id: "aivo.sel.4.spot-exclusion",
      title: "Notice who is left out",
      description: "I can point out the person a group is leaving out and tell how that likely lands for them.",
      subject: "sel",
      gradeBand: "4",
      frameworkRefs: [],
      prerequisites: ["aivo.sel.3.state-both-sides"],
      subDomain: "social-awareness",
      universeRefs: ["u.social.aivo.social-awareness.4.spot-exclusion"],
      evidenceStatements: [
        "In a scenario, identifies who is being left out and the move that excluded them",
        "Describes or selects how the exclusion likely feels to that person",
      ],
    },

    // ---- Grade 5 ----
    // Relationship skills
    {
      id: "aivo.sel.5.keep-change-feedback",
      title: "Give and take feedback",
      description: "I can offer a keep-and-change note on a classmate's work and hear one about mine without fighting it.",
      subject: "sel",
      gradeBand: "5",
      frameworkRefs: [],
      prerequisites: ["aivo.sel.2.specific-compliment", "aivo.sel.3.disagree-with-idea"],
      subDomain: "relationship-skills",
      universeRefs: ["u.social.aivo.relationship-skills.5.keep-change-feedback"],
      evidenceStatements: [
        "Gives feedback on a partner's work using the frame: one thing to keep, one thing to change, tied to the work itself",
        "Receives feedback and responds with a clarifying question or a thank-you instead of arguing it down",
      ],
    },
    {
      id: "aivo.sel.5.run-group-project",
      title: "Run a group project",
      description: "I can help plan a group project, hold my part of the task list, and join both check-ins.",
      subject: "sel",
      gradeBand: "5",
      frameworkRefs: [],
      prerequisites: ["aivo.sel.4.negotiate-and-rotate", "aivo.sel.4.midpoint-goal-check"],
      subDomain: "relationship-skills",
      universeRefs: ["u.social.aivo.relationship-skills.5.run-group-project"],
      evidenceStatements: [
        "With a group, builds a shared task list where every member owns at least one task",
        "Takes part in two mid-project check-ins, reporting own task status and adjusting the plan",
      ],
    },
    {
      id: "aivo.sel.5.stand-up-safely",
      title: "Stand up for a classmate safely",
      description: "I can back up a teased classmate with a safe line, or bring an adult when that is the safer move.",
      subject: "sel",
      gradeBand: "5",
      frameworkRefs: [],
      prerequisites: ["aivo.sel.4.spot-exclusion"],
      subDomain: "relationship-skills",
      universeRefs: ["u.social.aivo.relationship-skills.5.stand-up-safely"],
      evidenceStatements: [
        "In a teasing scenario, chooses between a safe stand-up script and getting an adult, matching the choice to the scenario's risk",
        "Delivers the chosen script or the adult report in role-play, by speech, writing, or AAC",
      ],
    },

    // Responsible decision-making
    {
      id: "aivo.sel.5.fairness-check",
      title: "Run a fairness check",
      description: "I can mark who gains and who pays for a group decision and say whether that split is fair.",
      subject: "sel",
      gradeBand: "5",
      frameworkRefs: [],
      prerequisites: ["aivo.sel.4.check-effects-on-others"],
      subDomain: "responsible-decision-making",
      universeRefs: ["u.social.aivo.responsible-decision-making.5.fairness-check"],
      evidenceStatements: [
        "For a group decision scenario, lists or marks who benefits and who carries the cost",
        "States or selects whether the split is fair and proposes one change when it is not",
      ],
    },
    {
      id: "aivo.sel.5.review-past-decision",
      title: "Look back at a decision",
      description: "I can study a choice I already made and pull out one lesson for next time.",
      subject: "sel",
      gradeBand: "5",
      frameworkRefs: [],
      prerequisites: ["aivo.sel.3.pros-cons-t-chart"],
      subDomain: "responsible-decision-making",
      universeRefs: ["u.social.aivo.responsible-decision-making.5.review-past-decision"],
      evidenceStatements: [
        "For a recent own decision on a neutral topic (a project topic, a club), records what worked and what did not, by writing, voice, or symbols",
        "Names or selects one thing to change in a similar future decision",
      ],
    },
    {
      id: "aivo.sel.5.score-options-criteria",
      title: "Score options against my criteria",
      description: "I can set up my own yardsticks for a choice, grade each option on them, and take the top one.",
      subject: "sel",
      gradeBand: "5",
      frameworkRefs: [],
      prerequisites: ["aivo.sel.3.pros-cons-t-chart"],
      subDomain: "responsible-decision-making",
      universeRefs: ["u.social.aivo.responsible-decision-making.5.score-options-criteria"],
      evidenceStatements: [
        "Chooses two or three criteria for a real choice (clubs, electives) and scores each option against them on a simple grid",
        "Picks the option with the top score and shows the grid as the reason",
      ],
    },

    // Self-awareness
    {
      id: "aivo.sel.5.sort-self-talk",
      title: "Sort and fix my self-talk",
      description: "I can tell helpful self-talk from unhelpful and reword one unhelpful line of mine.",
      subject: "sel",
      gradeBand: "5",
      frameworkRefs: [],
      prerequisites: ["aivo.sel.4.think-feel-do-triangle"],
      subDomain: "self-awareness",
      universeRefs: ["u.social.aivo.self-awareness.5.sort-self-talk"],
      evidenceStatements: [
        "Sorts given self-talk statements into helpful and unhelpful piles",
        "Rewrites or rebuilds one own unhelpful statement from the week into a helpful, accurate one",
      ],
    },
    {
      id: "aivo.sel.5.strengths-profile-page",
      title: "Make my strengths page",
      description: "I can create one page about what I do well, what I love, and what helps me, ready for a new teacher.",
      subject: "sel",
      gradeBand: "5",
      frameworkRefs: [],
      prerequisites: ["aivo.sel.2.strengths-chart", "aivo.sel.4.name-learning-needs"],
      subDomain: "self-awareness",
      universeRefs: ["u.social.aivo.self-awareness.5.strengths-profile-page"],
      evidenceStatements: [
        "Builds a one-page profile with at least two strengths, two interests, and one support that helps them learn",
        "Presents or hands the page to an adult in a role-play and answers or selects one follow-up question",
      ],
    },
    {
      id: "aivo.sel.5.week-feelings-log",
      title: "Find a pattern in my feelings",
      description: "I can keep a week of feeling notes and spot one time, place, or person they connect to.",
      subject: "sel",
      gradeBand: "5",
      frameworkRefs: [],
      prerequisites: ["aivo.sel.3.name-personal-triggers"],
      subDomain: "self-awareness",
      universeRefs: ["u.social.aivo.self-awareness.5.week-feelings-log"],
      evidenceStatements: [
        "Logs own feelings for a week using words, emoji, or symbols at set check-ins",
        "Points out one pattern in the log (a recurring time, place, or activity) and shows the entries behind it",
      ],
    },

    // Self-management
    {
      id: "aivo.sel.5.if-then-trigger-plan",
      title: "Make an if-then plan",
      description: "I can turn one of my triggers into an if-then plan and run the plan when the moment comes.",
      subject: "sel",
      gradeBand: "5",
      frameworkRefs: [],
      prerequisites: ["aivo.sel.3.name-personal-triggers", "aivo.sel.4.build-calm-kit"],
      subDomain: "self-management",
      universeRefs: ["u.social.aivo.self-management.5.if-then-trigger-plan"],
      evidenceStatements: [
        "Writes or builds an if-then plan for one known trigger (if the cafeteria is loud, then I sit at the end or use earplugs)",
        "Uses the plan once in a real or rehearsed moment and marks whether it helped",
      ],
    },
    {
      id: "aivo.sel.5.measurable-goal-track",
      title: "Set a goal I can measure",
      description: "I can give a goal a clear finish line and chart my progress toward it over two weeks.",
      subject: "sel",
      gradeBand: "5",
      frameworkRefs: [],
      prerequisites: ["aivo.sel.4.midpoint-goal-check"],
      subDomain: "self-management",
      universeRefs: ["u.social.aivo.self-management.5.measurable-goal-track"],
      evidenceStatements: [
        "States a goal with a measurable finish line (read three chapters, learn eight signs) and a way to count progress",
        "Updates a simple tracker for two weeks and shows where progress stands at the end",
      ],
    },
    {
      id: "aivo.sel.5.pre-test-routine",
      title: "Use my pre-test routine",
      description: "I can run my chosen steady-down steps right before a test or performance.",
      subject: "sel",
      gradeBand: "5",
      frameworkRefs: [],
      prerequisites: ["aivo.sel.4.build-calm-kit"],
      subDomain: "self-management",
      universeRefs: ["u.social.aivo.self-management.5.pre-test-routine"],
      evidenceStatements: [
        "Chooses a short routine (paced breathing, stretch, positive script) ahead of a test or performance",
        "Runs the routine right before the event, shown by a checklist, observation, or self-report",
      ],
    },

    // Social awareness
    {
      id: "aivo.sel.5.compare-without-ranking",
      title: "Two ways, both okay",
      description: "I can describe two ways families do the same thing and talk about both with respect.",
      subject: "sel",
      gradeBand: "5",
      frameworkRefs: [],
      prerequisites: ["aivo.sel.3.compare-setting-rules"],
      subDomain: "social-awareness",
      universeRefs: ["u.social.aivo.social-awareness.5.compare-without-ranking"],
      evidenceStatements: [
        "Describes two different ways of doing the same everyday thing (greetings, meals, celebrations) from synthetic scenario cards",
        "Keeps the description rank-free, and flags or fixes a statement that calls one way better",
      ],
    },
    {
      id: "aivo.sel.5.intent-vs-impact",
      title: "Meant it vs. how it landed",
      description: "I can label what a person was trying to do and, separately, how it felt to the other person.",
      subject: "sel",
      gradeBand: "5",
      frameworkRefs: [],
      prerequisites: ["aivo.sel.3.state-both-sides"],
      subDomain: "social-awareness",
      universeRefs: ["u.social.aivo.social-awareness.5.intent-vs-impact"],
      evidenceStatements: [
        "In a scenario, labels the actor's intent and the impact on the other person as two separate things",
        "Selects a next move that takes care of the impact even when the intent was good",
      ],
    },
    {
      id: "aivo.sel.5.spot-unfair-generalization",
      title: "Spot an unfair 'everyone'",
      description: "I can catch a claim that paints a whole group one way and name who it leaves out.",
      subject: "sel",
      gradeBand: "5",
      frameworkRefs: [],
      prerequisites: ["aivo.sel.4.spot-exclusion"],
      subDomain: "social-awareness",
      universeRefs: ["u.social.aivo.social-awareness.5.spot-unfair-generalization"],
      evidenceStatements: [
        "In a story or ad, points out the statement that paints a whole group one way",
        "Names or selects a person the generalization leaves out or gets wrong",
      ],
    },
  ],
};
