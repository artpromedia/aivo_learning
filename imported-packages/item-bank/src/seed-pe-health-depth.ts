/**
 * PE & Health item bank — K-12 depth authoring (honest-coverage sprint).
 *
 * Hand-authored, band-targeted items layered over the generated
 * `PE_HEALTH_PRODUCTION_ITEMS` baseline in `seed-expansion-subjects.ts`
 * so every K-12 band clears the >= 3 authored-active-items bar enforced
 * by `services/tutor-svc/scripts/curriculum-coverage-check.ts`.
 *
 * Skill IDs follow the subject's existing convention —
 * `pe_health.<band>.<strand>` — so `gradeBandFromSkillId` attributes
 * each item to the intended band (the first dot-separated `K` / 1-12
 * token wins; `pe_health` carries an underscore, not a dot, so the band
 * token is always the second segment). Strands track the SHAPE America
 * K-12 PE outcomes (movement concepts, fitness, responsibility) and the
 * National Health Education Standards (health literacy, influences,
 * decision-making, goal-setting, advocacy) as grades rise.
 *
 * Every item is a distinct, grade-appropriate knowledge assessment:
 * one correct answer present in `choices`, plausible distractors, no
 * answer leakage in the stem, no image dependency, and no instruction
 * to attempt unsupervised risky physical activity. Adapted-PE framing
 * is respected — items assess concepts, never a learner's body.
 */
import type { Item, ItemVariant } from "./types.js";

const PUBLISHED = "2026-09-01T00:00:00Z";

function v(itemId: string, body: Record<string, unknown>): ItemVariant[] {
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
      surfaceType: "choice_grid",
    },
  ];
}

const META = {
  source: "AIVO K-12 depth authoring (honest-coverage sprint)",
  reviewStatus: "engineering-authored",
};

export const PE_HEALTH_DEPTH_ITEMS: readonly Item[] = [
  // ---- Kindergarten (+1): moving safely in personal space ----
  {
    id: "pe_health.K.personal-space.moving-gym",
    skillId: "pe_health.K.personal-space",
    authoringMeta: META,
    variants: v("pe_health.K.personal-space.moving-gym", {
      stem: "Your class is moving all around the gym. What does it mean to move in your own space?",
      choices: [
        "Move without bumping into other people",
        "Follow one friend as closely as you can",
        "Stand still until everyone else stops",
      ],
      correctAnswer: "Move without bumping into other people",
    }),
  },

  // ---- Grade 1 (+1): the heart is a muscle ----
  {
    id: "pe_health.1.heart-health.stronger-muscle",
    skillId: "pe_health.1.heart-health",
    authoringMeta: META,
    variants: v("pe_health.1.heart-health.stronger-muscle", {
      stem: "Which body part is a muscle that gets stronger when you run and play?",
      choices: ["Your heart", "Your hair", "Your teeth"],
      correctAnswer: "Your heart",
    }),
  },

  // ---- Grade 2 (+1): food as fuel for activity ----
  {
    id: "pe_health.2.nutrition.food-for-energy",
    skillId: "pe_health.2.nutrition",
    authoringMeta: META,
    variants: v("pe_health.2.nutrition.food-for-energy", {
      stem: "Why does your body need a healthy breakfast before an active day at school?",
      choices: [
        "Food gives your body energy to move and play",
        "Food makes you sleepy right away",
        "Food takes the place of drinking water",
      ],
      correctAnswer: "Food gives your body energy to move and play",
    }),
  },

  // ---- Grade 3 (+1): mature throwing pattern (opposition) ----
  {
    id: "pe_health.3.throwing.opposite-foot",
    skillId: "pe_health.3.throwing",
    authoringMeta: META,
    variants: v("pe_health.3.throwing.opposite-foot", {
      stem: "When you throw a ball overhand, why do you step forward with the foot opposite your throwing arm?",
      choices: [
        "It helps your balance and adds power to the throw",
        "It keeps your throwing arm from moving",
        "It makes the ball lighter in the air",
      ],
      correctAnswer: "It helps your balance and adds power to the throw",
    }),
  },

  // ---- Grade 4 (+1): components of fitness ----
  {
    id: "pe_health.4.fitness-components.endurance-activity",
    skillId: "pe_health.4.fitness-components",
    authoringMeta: META,
    variants: v("pe_health.4.fitness-components.endurance-activity", {
      stem: "Which activity mainly builds heart and lung (cardiorespiratory) endurance?",
      choices: [
        "Jogging steadily for several minutes",
        "Touching your toes one time",
        "Standing quietly in line",
      ],
      correctAnswer: "Jogging steadily for several minutes",
    }),
  },

  // ---- Grade 5 (+1): using open space in games ----
  {
    id: "pe_health.5.game-strategy.open-space-pass",
    skillId: "pe_health.5.game-strategy",
    authoringMeta: META,
    variants: v("pe_health.5.game-strategy.open-space-pass", {
      stem: "In a game of keep-away, why should your team pass to a teammate standing in open space?",
      choices: [
        "Defenders have less chance to steal a pass sent into open space",
        "The ball travels faster when thrown through a crowd",
        "Open space makes the ball bounce higher",
      ],
      correctAnswer: "Defenders have less chance to steal a pass sent into open space",
    }),
  },

  // ---- Grade 6 (+1): warm-up vs. cool-down ----
  {
    id: "pe_health.6.warmup-cooldown.light-jog-start",
    skillId: "pe_health.6.warmup-cooldown",
    authoringMeta: META,
    variants: v("pe_health.6.warmup-cooldown.light-jog-start", {
      stem: "A class session begins with light jogging, then arm circles and leg swings, before the main activity. What is this opening segment, and what is it for?",
      choices: [
        "A warm-up, which gradually prepares muscles and joints for harder activity",
        "A cool-down, which lowers the heart rate after activity ends",
        "A skills test, which measures how far each student can jog",
      ],
      correctAnswer:
        "A warm-up, which gradually prepares muscles and joints for harder activity",
    }),
  },

  // ---- Grade 7 (+2): monitoring exertion; refusal skills ----
  {
    id: "pe_health.7.exertion.measuring-effort",
    skillId: "pe_health.7.exertion",
    authoringMeta: META,
    variants: v("pe_health.7.exertion.measuring-effort", {
      stem: "During moderate-to-vigorous activity, which measure best shows how hard your body is actually working?",
      choices: [
        "Your heart rate compared with your resting heart rate",
        "The number of players on your team",
        "The brand of shoes you are wearing",
        "The length of the activity field",
      ],
      correctAnswer: "Your heart rate compared with your resting heart rate",
    }),
  },
  {
    id: "pe_health.7.refusal-skills.vaping-pressure",
    skillId: "pe_health.7.refusal-skills",
    authoringMeta: META,
    variants: v("pe_health.7.refusal-skills.vaping-pressure", {
      stem: "A friend keeps pressuring you to try vaping. Which response uses an effective refusal skill?",
      choices: [
        "Say no clearly, give your reason, and suggest doing something else",
        "Say maybe later so your friend stops asking for now",
        "Try it once so the pressure finally ends",
      ],
      correctAnswer: "Say no clearly, give your reason, and suggest doing something else",
    }),
  },

  // ---- Grade 8 (+2): invasion-game tactics; media influence ----
  {
    id: "pe_health.8.tactics.creating-space",
    skillId: "pe_health.8.tactics",
    authoringMeta: META,
    variants: v("pe_health.8.tactics.creating-space", {
      stem: "In an invasion game such as soccer or basketball, what is the main purpose of creating space on offense?",
      choices: [
        "It gives your team more passing options and scoring chances",
        "It lets the defenders rest between plays",
        "It slows the game down so time expires",
        "It forces the referee to call more fouls",
      ],
      correctAnswer: "It gives your team more passing options and scoring chances",
    }),
  },
  {
    id: "pe_health.8.media-literacy.energy-drink-ad",
    skillId: "pe_health.8.media-literacy",
    authoringMeta: META,
    variants: v("pe_health.8.media-literacy.energy-drink-ad", {
      stem: "An energy-drink advertisement shows athletes winning championships right after drinking the product. What is the most accurate way to think about this ad?",
      choices: [
        "It is designed to sell, so its claims should be checked against reliable health information",
        "Advertisements that feature athletes are required by law to be true",
        "If the athletes are famous, the health claims must be trustworthy",
      ],
      correctAnswer:
        "It is designed to sell, so its claims should be checked against reliable health information",
    }),
  },

  // ---- Grade 9 (+2): FITT principle; measurable health goals ----
  {
    id: "pe_health.9.fitness-planning.fitt-meaning",
    skillId: "pe_health.9.fitness-planning",
    authoringMeta: META,
    variants: v("pe_health.9.fitness-planning.fitt-meaning", {
      stem: "When designing a personal fitness plan, what does the FITT principle stand for?",
      choices: [
        "Frequency, Intensity, Time, and Type of exercise",
        "Fitness, Injury, Training, and Talent",
        "Flexibility, Isolation, Tempo, and Timing",
      ],
      correctAnswer: "Frequency, Intensity, Time, and Type of exercise",
    }),
  },
  {
    id: "pe_health.9.goal-setting.measurable-goal",
    skillId: "pe_health.9.goal-setting",
    authoringMeta: META,
    variants: v("pe_health.9.goal-setting.measurable-goal", {
      stem: "Which of these health goals is written so that progress can actually be measured?",
      choices: [
        "Do 30 minutes of moderate activity five days a week for the next month",
        "Get in shape sometime soon",
        "Be generally healthier than before",
      ],
      correctAnswer:
        "Do 30 minutes of moderate activity five days a week for the next month",
    }),
  },

  // ---- Grade 10 (+2): progressive overload; conflict resolution ----
  {
    id: "pe_health.10.training-principles.strength-plateau",
    skillId: "pe_health.10.training-principles",
    authoringMeta: META,
    variants: v("pe_health.10.training-principles.strength-plateau", {
      stem: "A student lifts the same light weight for the same repetitions for six months and stops seeing strength gains. Which training principle explains the plateau?",
      choices: [
        "Progressive overload — the body adapts unless training demands gradually increase",
        "Specificity — strength can only be developed through running",
        "Reversibility — strength is lost while training continues unchanged",
      ],
      correctAnswer:
        "Progressive overload — the body adapts unless training demands gradually increase",
    }),
  },
  {
    id: "pe_health.10.conflict-resolution.foul-disagreement",
    skillId: "pe_health.10.conflict-resolution",
    authoringMeta: META,
    variants: v("pe_health.10.conflict-resolution.foul-disagreement", {
      stem: "During a pickup game, two players disagree about a foul call. Which approach best resolves the conflict and keeps the game going?",
      choices: [
        "Talk through the disagreement calmly, agree on a fair fix such as a replay, and resume",
        "Let whoever argues the loudest decide the call",
        "End the game so no one has to compromise",
      ],
      correctAnswer:
        "Talk through the disagreement calmly, agree on a fair fix such as a replay, and resume",
    }),
  },

  // ---- Grade 11 (+2): evaluating health information; specificity ----
  {
    id: "pe_health.11.health-information.supplement-claims",
    skillId: "pe_health.11.health-information",
    authoringMeta: META,
    variants: v("pe_health.11.health-information.supplement-claims", {
      stem: "A supplement website promises rapid muscle gain and states that 'no studies are needed to prove it.' What is the best first step in evaluating this claim?",
      choices: [
        "Check whether peer-reviewed research or reputable health organizations support it",
        "Trust the claim if the website design looks professional",
        "Assume the claim is valid because the product is sold online",
        "Buy the supplement and judge the claim by personal results",
      ],
      correctAnswer:
        "Check whether peer-reviewed research or reputable health organizations support it",
    }),
  },
  {
    id: "pe_health.11.specificity.five-k-training",
    skillId: "pe_health.11.specificity",
    authoringMeta: META,
    variants: v("pe_health.11.specificity.five-k-training", {
      stem: "A cross-country runner wants to lower her 5K time. According to the principle of specificity, which training should make up most of her plan?",
      choices: [
        "Running workouts that target aerobic endurance and race pace",
        "Maximal-effort bench press sets",
        "Short balance drills on one leg only",
      ],
      correctAnswer: "Running workouts that target aerobic endurance and race pace",
    }),
  },

  // ---- Grade 12 (+2): health advocacy; sustaining lifetime activity ----
  {
    id: "pe_health.12.advocacy.cafeteria-proposal",
    skillId: "pe_health.12.advocacy",
    authoringMeta: META,
    variants: v("pe_health.12.advocacy.cafeteria-proposal", {
      stem: "A senior wants the school cafeteria to offer healthier options. Which action is the most effective form of health advocacy?",
      choices: [
        "Present evidence-based recommendations to the student council and food-services staff",
        "Complain privately to friends during lunch",
        "Skip lunch as a protest without telling anyone why",
      ],
      correctAnswer:
        "Present evidence-based recommendations to the student council and food-services staff",
    }),
  },
  {
    id: "pe_health.12.lifetime-fitness.after-graduation",
    skillId: "pe_health.12.lifetime-fitness",
    authoringMeta: META,
    variants: v("pe_health.12.lifetime-fitness.after-graduation", {
      stem: "After graduation, which strategy is most likely to sustain regular physical activity through adulthood?",
      choices: [
        "Choosing enjoyable lifetime activities and scheduling them like other commitments",
        "Relying on one competitive sports season per year",
        "Waiting for motivation to appear before exercising",
        "Repeating a single maximal workout whenever guilt builds up",
      ],
      correctAnswer:
        "Choosing enjoyable lifetime activities and scheduling them like other commitments",
    }),
  },
];
