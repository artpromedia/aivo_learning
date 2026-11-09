/**
 * Social-Emotional Learning (SEL) item bank — baseline fallback seed
 * (Sprint 3).
 *
 * Used by services/assessment-svc when ai-svc cannot generate a
 * baseline (LLM error, network timeout, schema validation failure).
 * The fallback path serves these curated items instead of returning
 * 502 to the parent UI.
 *
 * SEL items are anchored to CASEL competency strands; the substring
 * `sel|casel` makes the coverage scanner attribute every item to SEL.
 * Items use `choice_grid` exclusively so the baseline fallback can
 * present them as multiple-choice without further transformation.
 */
import type { Item, ItemVariant } from "./types.js";

const PUBLISHED = "2026-05-25T00:00:00Z";

function v(
  itemId: string,
  body: Record<string, unknown>,
  surfaceType: NonNullable<ItemVariant["surfaceType"]> = "choice_grid",
): ItemVariant[] {
  return [
    {
      id: `${itemId}@1.0.0`,
      itemId,
      version: "1.0.0",
      status: "active",
      cohortWeight: 1,
      publishedAt: PUBLISHED,
      body,
      defectCount: 0,
      surfaceType,
    },
  ];
}

export const SEL_PRODUCTION_ITEMS: readonly Item[] = [
  // K-2 — self-awareness, basic emotion ID
  {
    id: "sel.k.sa.1.name-emotion",
    skillId: "casel.sel.K.self-awareness.1",
    variants: v("sel.k.sa.1.name-emotion", {
      stem: "A child is smiling and clapping. What feeling are they showing?",
      choices: ["Happy", "Sad", "Angry", "Scared"],
      correctAnswer: "Happy",
    }),
  },
  {
    id: "sel.k.sa.2.face-sad",
    skillId: "casel.sel.K.self-awareness.2",
    variants: v("sel.k.sa.2.face-sad", {
      stem: "Tears are running down a child's face. What feeling are they showing?",
      choices: ["Happy", "Sad", "Excited"],
      correctAnswer: "Sad",
    }),
  },
  {
    id: "sel.1.sm.1.calm-down",
    skillId: "casel.sel.1.self-management.1",
    variants: v("sel.1.sm.1.calm-down", {
      stem: "You feel angry. Which is a good way to calm down?",
      choices: ["Take 3 deep breaths", "Yell loudly", "Hit a pillow hard"],
      correctAnswer: "Take 3 deep breaths",
    }),
  },
  {
    id: "sel.1.so.1.share-toy",
    skillId: "casel.sel.1.social-awareness.1",
    variants: v("sel.1.so.1.share-toy", {
      stem: "Your friend looks sad because they have no toy. What can you do?",
      choices: ["Share one of yours", "Walk away", "Take their snack"],
      correctAnswer: "Share one of yours",
    }),
  },
  {
    id: "sel.2.rs.1.greet",
    skillId: "casel.sel.2.relationship-skills.1",
    variants: v("sel.2.rs.1.greet", {
      stem: "What is a kind way to greet a classmate in the morning?",
      choices: ["Say 'Good morning'", "Ignore them", "Push past them"],
      correctAnswer: "Say 'Good morning'",
    }),
  },
  {
    id: "sel.2.rd.1.line-up",
    skillId: "casel.sel.2.responsible-decision.1",
    variants: v("sel.2.rd.1.line-up", {
      stem: "The teacher asks the class to line up. What should you do?",
      choices: ["Stay seated and read", "Stand and walk to the line", "Run to the door"],
      correctAnswer: "Stand and walk to the line",
    }),
  },

  // 3-5 — perspective taking, regulation strategies, conflict resolution
  {
    id: "sel.3.sa.1.body-feels",
    skillId: "casel.sel.3.self-awareness.1",
    variants: v("sel.3.sa.1.body-feels", {
      stem: "Your heart is pounding and your hands feel cold before a test. What feeling are these clues for?",
      choices: ["Nervous", "Bored", "Sleepy"],
      correctAnswer: "Nervous",
    }),
  },
  {
    id: "sel.3.sm.1.frustration",
    skillId: "casel.sel.3.self-management.1",
    variants: v("sel.3.sm.1.frustration", {
      stem: "A math problem is too hard. You feel frustrated. What helps most?",
      choices: ["Tear the paper up", "Ask for a hint", "Quit and refuse to work"],
      correctAnswer: "Ask for a hint",
    }),
  },
  {
    id: "sel.3.so.1.perspective",
    skillId: "casel.sel.3.social-awareness.1",
    variants: v("sel.3.so.1.perspective", {
      stem: "Sam said your idea was 'okay.' How might Sam have meant that?",
      choices: [
        "Different people can mean different things",
        "Sam definitely hates you",
        "Sam was being mean on purpose",
      ],
      correctAnswer: "Different people can mean different things",
    }),
  },
  {
    id: "sel.4.rs.1.conflict",
    skillId: "casel.sel.4.relationship-skills.1",
    variants: v("sel.4.rs.1.conflict", {
      stem: "Two friends both want the last seat by the window. What is a fair solution?",
      choices: ["Take turns by day", "Whoever runs fastest gets it", "The bigger kid gets it"],
      correctAnswer: "Take turns by day",
    }),
  },
  {
    id: "sel.4.rd.1.peer-pressure",
    skillId: "casel.sel.4.responsible-decision.1",
    variants: v("sel.4.rd.1.peer-pressure", {
      stem: "Your friends want you to skip homework to play. What is the responsible choice?",
      choices: [
        "Skip — friends matter more",
        "Finish homework first, then play",
        "Lie to your parents",
      ],
      correctAnswer: "Finish homework first, then play",
    }),
  },
  {
    id: "sel.5.sa.1.strengths",
    skillId: "casel.sel.5.self-awareness.1",
    variants: v("sel.5.sa.1.strengths", {
      stem: "Which is the best example of a strength you can name about yourself?",
      choices: [
        "'I work hard at writing'",
        "'I am the best in everything'",
        "'I am no good at anything'",
      ],
      correctAnswer: "'I work hard at writing'",
    }),
  },
  {
    id: "sel.5.sm.1.delay",
    skillId: "casel.sel.5.self-management.1",
    variants: v("sel.5.sm.1.delay", {
      stem: "You really want a snack but dinner is in 10 minutes. The best choice is to:",
      choices: ["Wait — dinner is soon", "Eat the snack anyway", "Skip dinner"],
      correctAnswer: "Wait — dinner is soon",
    }),
  },
  {
    id: "sel.5.so.1.empathy",
    skillId: "casel.sel.5.social-awareness.1",
    variants: v("sel.5.so.1.empathy", {
      stem: "A new student sits alone at lunch. The most empathetic action is to:",
      choices: ["Invite them to sit with you", "Stare at them silently", "Whisper about them"],
      correctAnswer: "Invite them to sit with you",
    }),
  },

  // 6-8 — identity, advocacy, complex conflict
  {
    id: "sel.6.sa.1.values",
    skillId: "casel.sel.6.self-awareness.1",
    variants: v("sel.6.sa.1.values", {
      stem: "A 'value' is best described as:",
      choices: ["Something you believe is important", "How much money you have", "Your test score"],
      correctAnswer: "Something you believe is important",
    }),
  },
  {
    id: "sel.6.sm.1.stress",
    skillId: "casel.sel.6.self-management.1",
    variants: v("sel.6.sm.1.stress", {
      stem: "Which is a HEALTHY way to manage stress before a big game?",
      choices: ["Stretch and breathe slowly", "Skip sleep to practice", "Drink lots of coffee"],
      correctAnswer: "Stretch and breathe slowly",
    }),
  },
  {
    id: "sel.7.so.1.media",
    skillId: "casel.sel.7.social-awareness.1",
    variants: v("sel.7.so.1.media", {
      stem: "An online video shows kids fighting. The BEST response is to:",
      choices: [
        "Don't share it and tell a trusted adult",
        "Repost it to be funny",
        "Comment something mean",
      ],
      correctAnswer: "Don't share it and tell a trusted adult",
    }),
  },
  {
    id: "sel.7.rs.1.boundaries",
    skillId: "casel.sel.7.relationship-skills.1",
    variants: v("sel.7.rs.1.boundaries", {
      stem: "A friend keeps texting you during family dinner. The kind, clear thing to say is:",
      choices: [
        "'I'll reply after dinner — I'm with my family.'",
        "Ignore them forever",
        "Block them with no warning",
      ],
      correctAnswer: "'I'll reply after dinner — I'm with my family.'",
    }),
  },
  {
    id: "sel.8.rd.1.consequences",
    skillId: "casel.sel.8.responsible-decision.1",
    variants: v("sel.8.rd.1.consequences", {
      stem: "Before making a big decision, which question is MOST useful?",
      choices: [
        "'How will this affect others and my future?'",
        "'Will my friends laugh?'",
        "'Can I do it without getting caught?'",
      ],
      correctAnswer: "'How will this affect others and my future?'",
    }),
  },
  {
    id: "sel.8.sa.1.growth",
    skillId: "casel.sel.8.self-awareness.1",
    variants: v("sel.8.sa.1.growth", {
      stem: "Which sentence shows a GROWTH mindset?",
      choices: [
        "'I can't do this yet — I'll keep practicing.'",
        "'I'm just not a math person.'",
        "'Only smart kids get this.'",
      ],
      correctAnswer: "'I can't do this yet — I'll keep practicing.'",
    }),
  },
  {
    id: "sel.8.rs.2.assertive",
    skillId: "casel.sel.8.relationship-skills.2",
    variants: v("sel.8.rs.2.assertive", {
      stem: "A classmate took your notebook without asking. The ASSERTIVE response is:",
      choices: [
        "'Please give it back — that's mine.'",
        "Shove them",
        "Cry quietly and say nothing",
      ],
      correctAnswer: "'Please give it back — that's mine.'",
    }),
  },

  // K-2 depth expansion (coverage Sprint: bands K, 1, 2 to >= 3 items)
  {
    id: "sel.k.sm.1.wait-turn",
    skillId: "casel.sel.K.self-management.1",
    variants: v("sel.k.sm.1.wait-turn", {
      stem: "You want a turn on the swing, but a friend is using it. What can you do while you wait?",
      choices: ["Count or sing a song while you wait", "Grab the swing", "Yell until they get off"],
      correctAnswer: "Count or sing a song while you wait",
    }),
  },
  {
    id: "sel.1.sa.1.body-clues",
    skillId: "casel.sel.1.self-awareness.1",
    variants: v("sel.1.sa.1.body-clues", {
      stem: "It is the first day of school. Your tummy feels fluttery and you keep looking at the door. What are you probably feeling?",
      choices: ["Nervous", "Sleepy", "Bored"],
      correctAnswer: "Nervous",
    }),
  },
  {
    id: "sel.2.sm.1.lose-game",
    skillId: "casel.sel.2.self-management.1",
    variants: v("sel.2.sm.1.lose-game", {
      stem: "You lose a game at recess and feel mad. What is a good first step?",
      choices: [
        "Take a slow breath before you speak",
        "Throw the ball far away",
        "Say the game was unfair and stomp off",
      ],
      correctAnswer: "Take a slow breath before you speak",
    }),
  },

  // 3-8 depth expansion (bands 4, 6, 7 to >= 3 items)
  {
    id: "sel.4.sm.1.goal-steps",
    skillId: "casel.sel.4.self-management.1",
    variants: v("sel.4.sm.1.goal-steps", {
      stem: "You want to learn all your multiplication facts by the end of the month. Which plan will help you most?",
      choices: [
        "Practice a few facts each day and check your progress",
        "Wait until the last night and study everything at once",
        "Decide the goal is impossible and stop trying",
        "Ask a friend to answer for you during the quiz",
      ],
      correctAnswer: "Practice a few facts each day and check your progress",
    }),
  },
  {
    id: "sel.6.rs.1.join-club",
    skillId: "casel.sel.6.relationship-skills.1",
    variants: v("sel.6.rs.1.join-club", {
      stem: "You join a new club where everyone already knows each other. What is a good way to start building friendships?",
      choices: [
        "Introduce yourself and ask someone about the activity",
        "Wait silently for everyone to come to you",
        "Act like the club is boring so you seem cool",
      ],
      correctAnswer: "Introduce yourself and ask someone about the activity",
    }),
  },
  {
    id: "sel.7.rd.1.group-shortcut",
    skillId: "casel.sel.7.responsible-decision.1",
    variants: v("sel.7.rd.1.group-shortcut", {
      stem: "Your group wants to copy another group's science project because it would be faster. What is the most responsible response?",
      choices: [
        "Suggest your group build its own version, even if it takes longer",
        "Copy the project but change the title",
        "Copy it and hope the teacher doesn't notice",
      ],
      correctAnswer: "Suggest your group build its own version, even if it takes longer",
    }),
  },

  // 9-12 — identity in context, workload management, conflict, adult transitions
  {
    id: "sel.9.sa.1.identity-contexts",
    skillId: "casel.sel.9.self-awareness.1",
    variants: v("sel.9.sa.1.identity-contexts", {
      stem: "Jordan notices they act more outgoing with their soccer team and quieter in class discussions. What does this pattern best illustrate?",
      choices: [
        "People can express different parts of themselves in different settings",
        "Jordan must be being fake in one of the settings",
        "Personality is fixed, so one behavior has to be an act",
        "Being quiet in class means Jordan dislikes school",
      ],
      correctAnswer: "People can express different parts of themselves in different settings",
    }),
  },
  {
    id: "sel.9.sm.1.workload",
    skillId: "casel.sel.9.self-management.1",
    variants: v("sel.9.sm.1.workload", {
      stem: "You have a history essay, a chemistry lab report, and a club event all due this week. Which strategy shows effective self-management?",
      choices: [
        "Map the deadlines, break each task into steps, and start the hardest one first",
        "Work only on whichever task feels most fun each night",
        "Stay up all night before each deadline",
        "Skip the club event without telling anyone",
      ],
      correctAnswer: "Map the deadlines, break each task into steps, and start the hardest one first",
    }),
  },
  {
    id: "sel.9.rs.1.disagreement",
    skillId: "casel.sel.9.relationship-skills.1",
    variants: v("sel.9.rs.1.disagreement", {
      stem: "During a seminar, a classmate strongly disagrees with your interpretation of a novel. Which response keeps the conversation productive?",
      choices: [
        "Ask what evidence led them to their view, then share yours",
        "Repeat your point louder until they stop talking",
        "Roll your eyes and disengage from the discussion",
        "Immediately adopt their opinion to avoid tension",
      ],
      correctAnswer: "Ask what evidence led them to their view, then share yours",
    }),
  },
  {
    id: "sel.10.sm.1.setback",
    skillId: "casel.sel.10.self-management.1",
    variants: v("sel.10.sm.1.setback", {
      stem: "You didn't make the varsity team after months of training. Which response reflects healthy coping?",
      choices: [
        "Acknowledge the disappointment, then ask the coach what to work on for next season",
        "Decide effort is pointless and quit the sport",
        "Blame the players who made the roster",
        "Tell everyone you never wanted to make the team",
      ],
      correctAnswer: "Acknowledge the disappointment, then ask the coach what to work on for next season",
    }),
  },
  {
    id: "sel.10.rs.1.team-conflict",
    skillId: "casel.sel.10.relationship-skills.1",
    variants: v("sel.10.rs.1.team-conflict", {
      stem: "Two members of your project team disagree about the final design, and the deadline is close. As team lead, what is the most effective move?",
      choices: [
        "Have each person explain their reasoning, then decide together using shared criteria",
        "Pick the idea of the person you like more",
        "Let the loudest person win to save time",
        "Cancel the meeting and hope the conflict fades",
      ],
      correctAnswer: "Have each person explain their reasoning, then decide together using shared criteria",
    }),
  },
  {
    id: "sel.10.so.1.quiet-classmate",
    skillId: "casel.sel.10.social-awareness.1",
    variants: v("sel.10.so.1.quiet-classmate", {
      stem: "A new classmate rarely speaks during discussions. Which interpretation shows strong social awareness?",
      choices: [
        "There could be many reasons — they may process ideas quietly or still be settling in",
        "They obviously have nothing to contribute",
        "They must think they're better than everyone else",
        "They are only quiet to annoy the teacher",
      ],
      correctAnswer: "There could be many reasons — they may process ideas quietly or still be settling in",
    }),
  },
  {
    id: "sel.11.so.1.media-framing",
    skillId: "casel.sel.11.social-awareness.1",
    variants: v("sel.11.so.1.media-framing", {
      stem: "Two news outlets cover the same school-funding debate with very different framing. What is the most socially aware way to build your own view?",
      choices: [
        "Read both accounts, identify each outlet's perspective, and look for the underlying facts",
        "Trust whichever headline you happened to see first",
        "Assume both outlets are lying and ignore the issue",
        "Share whichever version your friends prefer",
      ],
      correctAnswer:
        "Read both accounts, identify each outlet's perspective, and look for the underlying facts",
    }),
  },
  {
    id: "sel.11.rd.1.commitments",
    skillId: "casel.sel.11.responsible-decision.1",
    variants: v("sel.11.rd.1.commitments", {
      stem: "You committed to tutoring a younger student, but you're offered extra shifts at your job on the same afternoons. What is the most responsible way to handle it?",
      choices: [
        "Weigh both commitments and talk with the tutoring coordinator before accepting the shifts",
        "Take the shifts and quietly stop showing up to tutoring",
        "Accept both and hope the times never clash",
        "Ask a friend to secretly cover the tutoring sessions",
      ],
      correctAnswer:
        "Weigh both commitments and talk with the tutoring coordinator before accepting the shifts",
    }),
  },
  {
    id: "sel.11.sm.1.application-timeline",
    skillId: "casel.sel.11.self-management.1",
    variants: v("sel.11.sm.1.application-timeline", {
      stem: "You want a strong start on college and scholarship applications due next fall. Which approach best demonstrates long-term self-management?",
      choices: [
        "Build a timeline with milestones for essays, recommendations, and deadlines",
        "Wait until senior year starts — future-you can handle it",
        "Plan to finish everything in one all-nighter for efficiency",
        "Work on applications only when you feel inspired",
      ],
      correctAnswer: "Build a timeline with milestones for essays, recommendations, and deadlines",
    }),
  },
  {
    id: "sel.12.rd.1.pathways",
    skillId: "casel.sel.12.responsible-decision.1",
    variants: v("sel.12.rd.1.pathways", {
      stem: "You're deciding among a four-year university, community college, and a paid apprenticeship. Which decision process is most sound?",
      choices: [
        "Compare costs, career paths, and your own goals, and talk with people in each pathway",
        "Pick whatever most of your friends choose",
        "Choose based on which campus looks best online",
        "Put off the decision until the options expire",
      ],
      correctAnswer:
        "Compare costs, career paths, and your own goals, and talk with people in each pathway",
    }),
  },
  {
    id: "sel.12.rs.1.feedback-at-work",
    skillId: "casel.sel.12.relationship-skills.1",
    variants: v("sel.12.rs.1.feedback-at-work", {
      stem: "Your manager at your part-time job criticizes your work in front of a customer, and you feel embarrassed. What is the most professional way to address it?",
      choices: [
        "Ask to speak privately, explain how it landed, and request feedback one-on-one next time",
        "Defend yourself loudly in front of the customer",
        "Quit at the end of the shift without notice",
        "Post about the manager on social media",
      ],
      correctAnswer:
        "Ask to speak privately, explain how it landed, and request feedback one-on-one next time",
    }),
  },
  {
    id: "sel.12.sa.1.interview-strengths",
    skillId: "casel.sel.12.self-awareness.1",
    variants: v("sel.12.sa.1.interview-strengths", {
      stem: "In a job interview you're asked to describe a genuine strength and a genuine growth area. Which answer shows accurate self-awareness?",
      choices: [
        "'I'm reliable with deadlines, and I'm working on asking for help earlier when I'm stuck.'",
        "'Honestly, I don't have any weaknesses.'",
        "'I'm bad at everything, but I show up.'",
        "'My only weakness is caring too much about work.'",
      ],
      correctAnswer:
        "'I'm reliable with deadlines, and I'm working on asking for help earlier when I'm stuck.'",
    }),
  },
];
