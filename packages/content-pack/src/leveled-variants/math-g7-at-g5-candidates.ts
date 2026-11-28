/**
 * LJ WS1 — Grade-5-presentation leveled variant candidates for every authored
 * Grade-7 math objective whose existing content-pack prose exceeds FK 6.5.
 *
 * Format aligns with both:
 *   - `OfflineLevelingObjective` / `OfflineLevelingCandidate` in
 *     `services/learning-svc/src/services/offline-leveling-pipeline.ts`, and
 *   - `@aivo/content-pack` structural schema (`validateContentPack`).
 *
 * GOVERNANCE: Every candidate is strictly `reviewStatus: "pending_human_review"`
 * with `approvedBy: null`. No educator approval or live model run is recorded.
 */
import type { ContentPack } from "../types.js";
import type { MathLoadGrade } from "../math-load-bands.js";

export interface LeveledVariantObjectiveSpec {
  readonly tutorSlug: "nova";
  readonly subjectId: "math";
  readonly skillCode: string;
  readonly targetStandardCode: string;
  readonly targetGrade: "7";
  readonly objectiveTitle: string;
  readonly locale: "en";
  readonly responseMode: "any";
  readonly contentVersion: "lj-ws1-g7-at-g5/1";
}

export interface LeveledVariantLessonStep {
  readonly id: string;
  readonly stage: "ready" | "learn" | "guided" | "practice" | "check" | "reflect";
  readonly kind: "welcome" | "explain" | "choice" | "reflect";
  readonly prompt: string;
  readonly choices?: readonly { readonly id: string; readonly label: string }[];
  readonly correctChoiceId?: string;
  readonly hints: readonly string[];
  readonly representations: readonly string[];
}

export interface LeveledVariantCandidate {
  readonly templateId: string;
  readonly reviewStatus: "pending_human_review";
  readonly approvedBy: null;
  readonly sourceFkGrade: number;
  readonly deliveryLevel: MathLoadGrade;
  readonly objective: LeveledVariantObjectiveSpec;
  readonly representations: readonly string[];
  readonly maxStepCount: number;
  readonly lessonSteps: readonly LeveledVariantLessonStep[];
  readonly contentPack: ContentPack;
}

interface CandidateSeed {
  readonly skillCode: string;
  readonly standardCode: string;
  readonly sourceFkGrade: number;
  readonly title: string;
  readonly objectiveTitle: string;
  readonly representation: string;
  readonly teachPrompt: string;
  readonly guidedPrompt: string;
  readonly guidedChoices: readonly [string, string, string];
  readonly guidedCorrectIdx: 0 | 1 | 2;
  readonly practicePrompt: string;
  readonly practiceChoices: readonly [string, string, string];
  readonly practiceCorrectIdx: 0 | 1 | 2;
  readonly checkPrompt: string;
  readonly checkChoices: readonly [string, string, string];
  readonly checkCorrectIdx: 0 | 1 | 2;
}

function buildCandidate(seed: CandidateSeed): LeveledVariantCandidate {
  const slug = seed.skillCode.replace(/[^a-zA-Z0-9]+/g, "-").toLowerCase();
  const templateId = `lj-ws1.nova.${slug}.g7-at-g5.v1`;
  const packId = `leveled-${slug}-g7-at-g5`;
  const reps = [seed.representation, "number_line"];

  const makeChoices = (opts: readonly [string, string, string], correctIdx: 0 | 1 | 2) =>
    opts.map((label, idx) => ({
      id: `c${idx + 1}`,
      label,
      correct: idx === correctIdx,
    }));

  const contentPack: ContentPack = {
    id: packId,
    title: `${seed.title} (Grade 7 goal, Grade 5 reading)`,
    version: "0.1.0-draft.1",
    schemaVersion: 1,
    subject: "math",
    gradeBand: "7",
    skillGraphRefs: [seed.skillCode],
    publishedAt: "2026-11-28T00:00:00Z",
    publisher: { name: "AIVO Curriculum Candidate Queue (pending review)" },
    license: "proprietary-internal-draft",
    assets: [],
    activities: [
      {
        id: `${packId}-guided`,
        title: `${seed.title} — Guided practice`,
        type: "multiple_choice",
        skillId: seed.skillCode,
        phase: "guided_practice",
        prompt: `${seed.teachPrompt} ${seed.guidedPrompt}`,
        choices: makeChoices(seed.guidedChoices, seed.guidedCorrectIdx),
        difficulty: "core",
      },
      {
        id: `${packId}-practice`,
        title: `${seed.title} — Practice`,
        type: "multiple_choice",
        skillId: seed.skillCode,
        phase: "independent_practice",
        prompt: seed.practicePrompt,
        choices: makeChoices(seed.practiceChoices, seed.practiceCorrectIdx),
        difficulty: "core",
      },
      {
        id: `${packId}-check`,
        title: `${seed.title} — Check`,
        type: "multiple_choice",
        skillId: seed.skillCode,
        phase: "formative_check",
        prompt: seed.checkPrompt,
        choices: makeChoices(seed.checkChoices, seed.checkCorrectIdx),
        difficulty: "core",
      },
    ],
  };

  return {
    templateId,
    reviewStatus: "pending_human_review",
    approvedBy: null,
    sourceFkGrade: seed.sourceFkGrade,
    deliveryLevel: "5",
    objective: {
      tutorSlug: "nova",
      subjectId: "math",
      skillCode: seed.skillCode,
      targetStandardCode: seed.standardCode,
      targetGrade: "7",
      objectiveTitle: seed.objectiveTitle,
      locale: "en",
      responseMode: "any",
      contentVersion: "lj-ws1-g7-at-g5/1",
    },
    representations: reps,
    maxStepCount: 2,
    lessonSteps: [
      {
        id: `${slug}-0`,
        stage: "ready",
        kind: "welcome",
        prompt: `Today we work on a Grade 7 math goal: ${seed.title}. We will use simple steps and clear pictures.`,
        hints: [],
        representations: reps,
      },
      {
        id: `${slug}-1`,
        stage: "learn",
        kind: "explain",
        prompt: seed.teachPrompt,
        hints: ["Read each short step and check the visual model."],
        representations: reps,
      },
      {
        id: `${slug}-2`,
        stage: "guided",
        kind: "choice",
        prompt: seed.guidedPrompt,
        choices: seed.guidedChoices.map((label, idx) => ({ id: `c${idx + 1}`, label })),
        correctChoiceId: `c${seed.guidedCorrectIdx + 1}`,
        hints: ["Use the model to compare the parts."],
        representations: reps,
      },
      {
        id: `${slug}-3`,
        stage: "practice",
        kind: "choice",
        prompt: seed.practicePrompt,
        choices: seed.practiceChoices.map((label, idx) => ({ id: `c${idx + 1}`, label })),
        correctChoiceId: `c${seed.practiceCorrectIdx + 1}`,
        hints: ["Break the problem into two clear steps."],
        representations: reps,
      },
      {
        id: `${slug}-4`,
        stage: "check",
        kind: "choice",
        prompt: seed.checkPrompt,
        choices: seed.checkChoices.map((label, idx) => ({ id: `c${idx + 1}`, label })),
        correctChoiceId: `c${seed.checkCorrectIdx + 1}`,
        hints: ["Check whether your choice matches the rule."],
        representations: reps,
      },
      {
        id: `${slug}-5`,
        stage: "reflect",
        kind: "reflect",
        prompt: "Which step helped you solve this Grade 7 goal today?",
        hints: [],
        representations: reps,
      },
    ],
    contentPack,
  };
}

const G7_EXCEEDING_FK_6_5_SEEDS: readonly CandidateSeed[] = [
  {
    skillCode: "ccss-math.7.G.A.2",
    standardCode: "7.G.A.2",
    sourceFkGrade: 7.78,
    title: "Build triangles from side lengths",
    objectiveTitle: "Draw and test triangles from given side lengths and angles",
    representation: "area_model",
    teachPrompt: "Three strips make a triangle only when the two short strips add up to more than the long strip. Test 3 cm, 4 cm, and 5 cm: 3 + 4 = 7, and 7 is more than 5.",
    guidedPrompt: "Can strips of 2 cm, 3 cm, and 6 cm close into a triangle?",
    guidedChoices: ["No, because 2 + 3 is less than 6", "Yes, because 6 is even", "Yes, because all three are small"],
    guidedCorrectIdx: 0,
    practicePrompt: "Which set of strip lengths can form one closed triangle?",
    practiceChoices: ["4 cm, 5 cm, 8 cm", "2 cm, 2 cm, 5 cm", "1 cm, 4 cm, 6 cm"],
    practiceCorrectIdx: 0,
    checkPrompt: "Two sides of a triangle are 5 in and 6 in. Which length works for the third side?",
    checkChoices: ["9 in", "12 in", "1 in"],
    checkCorrectIdx: 0,
  },
  {
    skillCode: "ccss-math.7.G.A.3",
    standardCode: "7.G.A.3",
    sourceFkGrade: 7.88,
    title: "Slice a 3D box or prism",
    objectiveTitle: "Describe flat shapes made by slicing right prisms and pyramids",
    representation: "area_model",
    teachPrompt: "Think of slicing a stick of butter straight down. A slice flat with the base makes the same shape as the base. A brick has rectangle faces, so a flat slice is a rectangle.",
    guidedPrompt: "You slice a box straight across, parallel to its bottom face. What flat shape do you see?",
    guidedChoices: ["A rectangle", "A circle", "A star"],
    guidedCorrectIdx: 0,
    practicePrompt: "A pyramid has a square base. You slice it straight across, flat with the base. What shape is the slice?",
    practiceChoices: ["A smaller square", "A circle", "A ring"],
    practiceCorrectIdx: 0,
    checkPrompt: "You slice a triangular prism straight across, flat with its triangle end. What flat shape do you get?",
    checkChoices: ["A triangle", "A circle", "A pentagon"],
    checkCorrectIdx: 0,
  },
  {
    skillCode: "ccss-math.7.G.B.5",
    standardCode: "7.G.B.5",
    sourceFkGrade: 6.87,
    title: "Find a missing angle on a line",
    objectiveTitle: "Use angle facts for straight lines and right angles to find unknown angles",
    representation: "tape_diagram",
    teachPrompt: "Angles on a straight line add up to 180 degrees. Angles that make a square corner add up to 90 degrees. Use a tape bar to find the missing part.",
    guidedPrompt: "Two angles sit on a straight line. One angle is 110 degrees. What is the other angle?",
    guidedChoices: ["70 degrees", "90 degrees", "290 degrees"],
    guidedCorrectIdx: 0,
    practicePrompt: "Two angles make a right angle of 90 degrees. One angle is 35 degrees. Find the missing angle.",
    practiceChoices: ["55 degrees", "65 degrees", "125 degrees"],
    practiceCorrectIdx: 0,
    checkPrompt: "Two angles sit on a straight line. One angle is 45 degrees. What is the other angle?",
    checkChoices: ["135 degrees", "45 degrees", "90 degrees"],
    checkCorrectIdx: 0,
  },
  {
    skillCode: "ccss-math.7.G.B.6",
    standardCode: "7.G.B.6",
    sourceFkGrade: 6.84,
    title: "Find area and box volume",
    objectiveTitle: "Solve real-world area, surface area, and volume problems for polygons and prisms",
    representation: "area_model",
    teachPrompt: "Split a big floor shape into two rectangles, find each area, and add them. For a box, multiply length, width, and height.",
    guidedPrompt: "A storage box is 4 ft long, 3 ft wide, and 2 ft tall. What is its volume?",
    guidedChoices: ["24 cubic feet", "9 cubic feet", "18 cubic feet"],
    guidedCorrectIdx: 0,
    practicePrompt: "A soccer banner is a rectangle 6 ft by 3 ft with a 2 ft by 2 ft patch added on the side. What is the total area?",
    practiceChoices: ["22 square feet", "18 square feet", "13 square feet"],
    practiceCorrectIdx: 0,
    checkPrompt: "A snack box is 5 in long, 2 in wide, and 4 in tall. How many cubic inches fit inside?",
    checkChoices: ["40 cubic inches", "11 cubic inches", "20 cubic inches"],
    checkCorrectIdx: 0,
  },
  {
    skillCode: "ccss-math.7.NS.A.2b",
    standardCode: "7.NS.A.2b",
    sourceFkGrade: 7.1,
    title: "Share a total into equal parts",
    objectiveTitle: "Understand division of integers and write quotients as fractions",
    representation: "tape_diagram",
    teachPrompt: "Sharing 3 pizzas among 4 players gives each player 3/4 of a pizza. Dividing two whole numbers writes a fraction: top divided by bottom.",
    guidedPrompt: "Five granola bars are shared equally by 4 teammates. Which fraction shows each player's share?",
    guidedChoices: ["5/4", "4/5", "1/5"],
    guidedCorrectIdx: 0,
    practicePrompt: "A team loses 12 yards over 3 equal plays. How many yards did the team lose on each play?",
    practiceChoices: ["4 yards lost per play", "9 yards lost per play", "36 yards lost per play"],
    practiceCorrectIdx: 0,
    checkPrompt: "Eight liters of water fill 4 equal jugs. How many liters go in each jug?",
    checkChoices: ["2 liters", "4 liters", "12 liters"],
    checkCorrectIdx: 0,
  },
  {
    skillCode: "ccss-math.7.NS.A.2d",
    standardCode: "7.NS.A.2d",
    sourceFkGrade: 9.79,
    title: "Turn fractions into decimals",
    objectiveTitle: "Convert rational fractions to terminating or repeating decimals",
    representation: "number_line",
    teachPrompt: "A fraction means divide the top number by the bottom number. On a number line, 1/4 sits at 0.25 and 1/2 sits at 0.50.",
    guidedPrompt: "What decimal matches the fraction 3/4 on a number line?",
    guidedChoices: ["0.75", "0.34", "3.4"],
    guidedCorrectIdx: 0,
    practicePrompt: "Turn 2/5 into a decimal. Think: 2/5 = 4/10.",
    practiceChoices: ["0.4", "0.25", "2.5"],
    practiceCorrectIdx: 0,
    checkPrompt: "Which fraction equals the decimal 0.5?",
    checkChoices: ["1/2", "1/5", "5/2"],
    checkCorrectIdx: 0,
  },
  {
    skillCode: "ccss-math.7.RP.A.2",
    standardCode: "7.RP.A.2",
    sourceFkGrade: 7.34,
    title: "Spot equal rates in a table",
    objectiveTitle: "Recognize and represent proportional relationships between quantities",
    representation: "ratio_table",
    teachPrompt: "In a fair rate table, every row multiplies by the same unit rate. If 1 soccer ball costs $6, then 2 cost $12 and 3 cost $18.",
    guidedPrompt: "A snack stand sells 1 water for $2, 2 waters for $4, and 4 waters for $8. What is the cost per water?",
    guidedChoices: ["$2 per water", "$4 per water", "$8 per water"],
    guidedCorrectIdx: 0,
    practicePrompt: "A bike goes 10 miles in 1 hour and 20 miles in 2 hours. At the same rate, how far does it go in 5 hours?",
    practiceChoices: ["50 miles", "25 miles", "15 miles"],
    practiceCorrectIdx: 0,
    checkPrompt: "Which table keeps the same unit rate in every row?",
    checkChoices: ["1->3, 2->6, 3->9", "1->3, 2->5, 3->9", "1->4, 2->6, 3->8"],
    checkCorrectIdx: 0,
  },
  {
    skillCode: "ccss-math.7.SP.A.1",
    standardCode: "7.SP.A.1",
    sourceFkGrade: 10.85,
    title: "Pick a fair survey group",
    objectiveTitle: "Understand how random samples represent a full population",
    representation: "ratio_table",
    teachPrompt: "A fair sample mixes people from the whole school so everyone has a fair chance to be picked. Asking only one club leaves out other kids.",
    guidedPrompt: "You want to know the whole school's favorite lunch. Which group is the fairest sample?",
    guidedChoices: ["Pick 30 names at random from all grades", "Ask only the soccer team", "Ask only 5 friends at your table"],
    guidedCorrectIdx: 0,
    practicePrompt: "Maya asks 20 students picked at random from the school list about music class. Why is this sample fair?",
    practiceChoices: ["Every student had an equal chance to be picked", "Only music fans were asked", "Twenty is bigger than the whole school"],
    practiceCorrectIdx: 0,
    checkPrompt: "Which survey group would give a skewed answer about the best school sport?",
    checkChoices: ["Asking only fans inside the basketball gym", "Drawing 40 student IDs from a hat", "Picking 5 students at random from each homeroom"],
    checkCorrectIdx: 0,
  },
  {
    skillCode: "ccss-math.7.SP.A.2",
    standardCode: "7.SP.A.2",
    sourceFkGrade: 9.17,
    title: "Use a fair sample to estimate",
    objectiveTitle: "Use data from a random sample to draw inferences about a population",
    representation: "ratio_table",
    teachPrompt: "Use a ratio table to scale a fair sample up to the whole school. If 3 out of 10 kids pick soccer, then out of 100 kids about 30 will pick soccer.",
    guidedPrompt: "In a fair sample of 20 kids, 5 walk to school. About how many of 100 kids walk to school?",
    guidedChoices: ["About 25 kids", "About 5 kids", "About 80 kids"],
    guidedCorrectIdx: 0,
    practicePrompt: "In a random sample of 10 lunch trays, 4 have apples. Out of 200 trays, about how many have apples?",
    practiceChoices: ["About 80 trays", "About 40 trays", "About 160 trays"],
    practiceCorrectIdx: 0,
    checkPrompt: "In a fair sample of 25 students, 10 read comics. About how many of 50 students read comics?",
    checkChoices: ["About 20 students", "About 10 students", "About 35 students"],
    checkCorrectIdx: 0,
  },
  {
    skillCode: "ccss-math.7.SP.B.4",
    standardCode: "7.SP.B.4",
    sourceFkGrade: 8.31,
    title: "Compare two teams with averages",
    objectiveTitle: "Use center and spread to compare two numerical data sets",
    representation: "number_line",
    teachPrompt: "Compare two sets of scores on a number line. Look at the middle value (average) and how spread out the scores are.",
    guidedPrompt: "Team A scores 2, 3, 4 goals (average 3). Team B scores 5, 6, 7 goals (average 6). Which team scores more on average?",
    guidedChoices: ["Team B by 3 goals", "Team A by 3 goals", "Both teams have the same average"],
    guidedCorrectIdx: 0,
    practicePrompt: "Class 1 read 10, 12, 14 pages. Class 2 read 2, 12, 22 pages. Both average 12 pages. Which class is more spread out?",
    practiceChoices: ["Class 2, from 2 to 22", "Class 1, from 10 to 14", "Neither class has any spread"],
    practiceCorrectIdx: 0,
    checkPrompt: "Runner A ran 4, 5, 6 laps. Runner B ran 7, 8, 9 laps. How much higher is Runner B's average?",
    checkChoices: ["3 laps higher", "1 lap higher", "6 laps higher"],
    checkCorrectIdx: 0,
  },
  {
    skillCode: "ccss-math.7.SP.C.5",
    standardCode: "7.SP.C.5",
    sourceFkGrade: 7.97,
    title: "Measure chance from 0 to 1",
    objectiveTitle: "Understand probability as a number between 0 and 1",
    representation: "number_line",
    teachPrompt: "Chance sits on a number line from 0 to 1. Zero means impossible. Half (1/2) means an even chance. One means certain.",
    guidedPrompt: "A bag holds only red marbles. What is the chance of pulling a red marble?",
    guidedChoices: ["1 (certain)", "0 (impossible)", "1/2 (even chance)"],
    guidedCorrectIdx: 0,
    practicePrompt: "A fair coin has 1 heads side and 1 tails side. Where does landing on heads sit on the chance line?",
    practiceChoices: ["At 1/2", "At 0", "At 1"],
    practiceCorrectIdx: 0,
    checkPrompt: "A bag has 4 blue cards and 0 green cards. What is the chance of pulling a green card?",
    checkChoices: ["0", "1/4", "1"],
    checkCorrectIdx: 0,
  },
  {
    skillCode: "ccss-math.7.SP.C.6",
    standardCode: "7.SP.C.6",
    sourceFkGrade: 8.53,
    title: "Predict outcomes from chance",
    objectiveTitle: "Predict approximate relative frequency from probability over many trials",
    representation: "ratio_table",
    teachPrompt: "Multiply the chance of one win by the total number of tries. If a spinner lands on green 1/4 of the time, in 40 spins expect about 10 greens.",
    guidedPrompt: "A fair coin lands on heads 1/2 of the time. In 20 flips, about how many heads should you expect?",
    guidedChoices: ["About 10 heads", "About 2 heads", "About 20 heads"],
    guidedCorrectIdx: 0,
    practicePrompt: "A 4-part spinner has 1 blue slice (chance 1/4). In 12 spins, about how many times should it hit blue?",
    practiceChoices: ["About 3 times", "About 6 times", "About 12 times"],
    practiceCorrectIdx: 0,
    checkPrompt: "A number cube rolls a 6 with chance 1/6. In 60 rolls, about how many 6s should you expect?",
    checkChoices: ["About 10", "About 6", "About 30"],
    checkCorrectIdx: 0,
  },
  {
    skillCode: "ccss-math.7.SP.C.7a",
    standardCode: "7.SP.C.7a",
    sourceFkGrade: 8.18,
    title: "Find exact chance for equal parts",
    objectiveTitle: "Develop a uniform probability model for equally likely outcomes",
    representation: "area_model",
    teachPrompt: "When every slice is the same size, count the winning slices over the total slices. One blue slice out of 5 equal slices gives 1/5.",
    guidedPrompt: "A spinner has 8 equal slices. Three slices are yellow. What is the chance of landing on yellow?",
    guidedChoices: ["3/8", "3/5", "8/3"],
    guidedCorrectIdx: 0,
    practicePrompt: "A jar holds 2 red balls, 3 blue balls, and 5 green balls (10 total). What is the chance of picking a blue ball?",
    practiceChoices: ["3/10", "3/5", "1/3"],
    practiceCorrectIdx: 0,
    checkPrompt: "A fair cube has faces 1 to 6. Three faces are even (2, 4, 6). What is the chance of rolling an even number?",
    checkChoices: ["3/6 (or 1/2)", "1/6", "2/6"],
    checkCorrectIdx: 0,
  },
  {
    skillCode: "ccss-math.7.SP.C.7b",
    standardCode: "7.SP.C.7b",
    sourceFkGrade: 6.97,
    title: "Use test results to estimate chance",
    objectiveTitle: "Develop a probability model from observed data when outcomes may not be equally likely",
    representation: "ratio_table",
    teachPrompt: "When parts are not equal, run a test and count. Put the times it happened over the total tries to estimate its chance.",
    guidedPrompt: "You toss a paper cup 12 times. It lands on its side 9 times. What is the estimated chance it lands on its side?",
    guidedChoices: ["9/12 (or 3/4)", "3/12", "1/2"],
    guidedCorrectIdx: 0,
    practicePrompt: "A bent coin landed heads 7 times out of 10 tosses. What fraction estimates the chance of heads?",
    practiceChoices: ["7/10", "3/10", "1/10"],
    practiceCorrectIdx: 0,
    checkPrompt: "A soccer kicker scored 8 out of 10 practice kicks. What fraction estimates the chance of scoring the next kick?",
    checkChoices: ["8/10 (or 4/5)", "2/10", "1/8"],
    checkCorrectIdx: 0,
  },
  {
    skillCode: "ccss-math.7.SP.C.8a",
    standardCode: "7.SP.C.8a",
    sourceFkGrade: 7.25,
    title: "Find chance of two events together",
    objectiveTitle: "Understand compound event probability as a fraction of all outcomes in the sample space",
    representation: "area_model",
    teachPrompt: "List all pairs for two quick events. Flipping two coins has 4 equal pairs: HH, HT, TH, TT. Only 1 pair is HH, so its chance is 1/4.",
    guidedPrompt: "You flip two fair coins. The 4 pairs are HH, HT, TH, TT. What is the chance both coins land on tails (TT)?",
    guidedChoices: ["1/4", "1/2", "3/4"],
    guidedCorrectIdx: 0,
    practicePrompt: "You pick 1 shirt (red or blue) and 1 hat (cap or beanie). That makes 4 equal outfits. What is the chance of red shirt + cap?",
    practiceChoices: ["1/4", "2/4", "1/2"],
    practiceCorrectIdx: 0,
    checkPrompt: "You flip a coin (H or T) and spin 3 equal colors (red, blue, green) for 6 equal pairs. What is the chance of H + green?",
    checkChoices: ["1/6", "1/3", "1/2"],
    checkCorrectIdx: 0,
  },
  {
    skillCode: "ccss-math.7.SP.C.8b",
    standardCode: "7.SP.C.8b",
    sourceFkGrade: 7.48,
    title: "Count all pairs with a table",
    objectiveTitle: "Represent sample spaces for compound events using organized lists, tables, and tree diagrams",
    representation: "ratio_table",
    teachPrompt: "A small table shows every pair without missing any. Multiply the first choices by the second choices to find the total pairs.",
    guidedPrompt: "A lunch menu has 2 mains (soup, wrap) and 3 fruits (apple, pear, plum). How many meal pairs are in the table?",
    guidedChoices: ["6 pairs", "5 pairs", "3 pairs"],
    guidedCorrectIdx: 0,
    practicePrompt: "A game uses 2 spinners: one has 3 colors and one has 4 numbers. How many total pairs can happen?",
    practiceChoices: ["12 pairs", "7 pairs", "4 pairs"],
    practiceCorrectIdx: 0,
    checkPrompt: "You pick 1 drink (water, milk) and 1 snack (pretzels, fruit, cheese). How many drink-and-snack pairs exist?",
    checkChoices: ["6 pairs", "5 pairs", "2 pairs"],
    checkCorrectIdx: 0,
  },
];

export const MATH_G7_AT_G5_VARIANT_CANDIDATES: readonly LeveledVariantCandidate[] =
  G7_EXCEEDING_FK_6_5_SEEDS.map(buildCandidate);
