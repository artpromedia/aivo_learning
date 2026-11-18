/**
 * G4 Objective Teaching Packs — digest-attested deterministic instruction packs
 * that equip target objectives (including the elementary benchmark skills in
 * `STUDIO_PRACTICE_MANIFEST` and Pre-K–12 regression probes across Math,
 * Reading, Writing, and Science) with:
 *   1. Original worked example (`teach` step onto which `composeLesson`
 *      attaches the tutor's studio, e.g. `fraction_ops` or `phrase_reader`)
 *   2. Guided activity (`guided`)
 *   3. Reviewed independent assessment form (`isCheck: true`)
 *   4. Explainable misconception corrective branch (`misconceptionReteach`)
 *   5. Distinct fresh post-help recheck form (`freshRecheck`)
 *   6. Equivalent delayed-review form (`delayedReviewForms`) for G5 retention
 *
 * GOVERNANCE INVARIANTS:
 *   - `STUDIO_PRACTICE_MANIFEST` and `getAllTemplates()` in `@aivo/lesson-shell`
 *     remain untouched so `studio-kind-checklist.json` denominators (40 + 128)
 *     and attested wrapper/manifest digests never drift.
 *   - Every pack ships as `draft_pending_review` in code and is promoted to
 *     scored target instruction ONLY when `learning_content_reviews` holds
 *     current-digest approvals from qualified human reviewers.
 */
import type { TutorKey } from "@aivo/billing-entitlements";
import { STUDIO_PRACTICE_MANIFEST, type LessonTemplate, type Step } from "@aivo/lesson-shell";
import { stableDigest } from "../lib/learning-experience.js";

export interface ObjectiveTeachingPack {
  packId: string;
  version: number;
  skillId: string;
  standardCode: string;
  subjectKey: "math" | "reading" | "writing" | "science";
  tutorSlug: TutorKey;
  gradeBand: string;
  expectedStudioKind: string | null;
  template: LessonTemplate;
  freshChecks: Step[];
  delayedReviewForms: Step[];
  digest: string;
}

function verifyStudioManifestSkill(tutor: string, skillId: string, kind: string): string {
  const match = STUDIO_PRACTICE_MANIFEST.find(
    (entry) => entry.tutor === tutor && entry.skillId === skillId && entry.kind === kind,
  );
  if (!match) {
    throw new Error(`ObjectiveTeachingPack: expected STUDIO_PRACTICE_MANIFEST entry ${tutor}/${kind}/${skillId}`);
  }
  return match.kind;
}

function buildPack(spec: Omit<ObjectiveTeachingPack, "digest">): ObjectiveTeachingPack {
  const digest = stableDigest({
    packId: spec.packId,
    version: spec.version,
    skillId: spec.skillId,
    standardCode: spec.standardCode,
    subjectKey: spec.subjectKey,
    tutorSlug: spec.tutorSlug,
    gradeBand: spec.gradeBand,
    expectedStudioKind: spec.expectedStudioKind,
    template: spec.template,
    freshChecks: spec.freshChecks,
    delayedReviewForms: spec.delayedReviewForms,
  });
  return { ...spec, digest };
}

/**
 * Elementary Benchmark 1: Grade 3 Fraction Equivalence
 * Nova, `ccss-math.3.NF.A.3a`, `fraction_ops` studio.
 */
const NOVA_FRACTION_EQUIV_3NF3A = buildPack({
  packId: "pack.nova.ccss-math.3.NF.A.3a",
  version: 1,
  skillId: "ccss-math.3.NF.A.3a",
  standardCode: "3.NF.A.3a",
  subjectKey: "math",
  tutorSlug: "nova",
  gradeBand: "3",
  expectedStudioKind: verifyStudioManifestSkill("nova", "ccss-math.3.NF.A.3a", "fraction_ops"),
  template: {
    id: "nova.equivalent-fractions-3nf3a.v1",
    tutorSlug: "nova",
    version: 1,
    gradeBand: "3",
    skillCode: "3.NF.A.3a — Equivalent fractions as the same size or same point",
    graphSkillIds: ["ccss-math.3.NF.A.3a"],
    difficultyBand: "on_grade",
    lesson: {
      title: "When two fractions name the same amount",
      objective: "Understand two fractions as equivalent if they are the same size or land on the same point on a number line.",
      why: "Recipes, rulers, and music beats often split the same whole into halves, fourths, or sixths.",
      already: ["A fraction names equal parts of one whole", "Points between 0 and 1 show parts of a unit"],
      byEnd: "You will show when two fractions cover the same amount of an identical whole or share the exact same spot on a number line.",
      skillCode: "3.NF.A.3a — Equivalent fractions as the same size or same point",
      steps: [
        { id: "fe1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
        {
          id: "fe2",
          stage: "learn",
          kind: "teach",
          purpose: "teaching",
          objectiveRole: "target",
          title: "Worked example: splitting halves into fourths",
          prompt: "Take one granola bar split into 2 equal parts and shade 1/2. Split each half in two to make 4 equal parts: the exact same shaded length is now 2/4.",
          chunks: [
            "Start with the same whole from 0 to 1.",
            "1/2 lands halfway between 0 and 1.",
            "Cut each half into 2 equal pieces to make fourths: 2/4 lands on that exact same halfway mark.",
          ],
          hints: [],
          anotherWay: "On a 0-to-1 number line, 1 jump of 1/2 and 2 jumps of 1/4 stop at the exact same tick mark.",
          brainWhy: "See both equal-length strips and the shared point on the number line.",
        },
        {
          id: "fe3",
          stage: "guided",
          kind: "guided",
          purpose: "practice",
          objectiveRole: "target",
          constructId: "ccss-math.3.NF.A.3a",
          prompt: "Try one together: on two matching 0-to-1 number lines, one shows thirds and one shows sixths. Which sixths fraction lands on the exact same point as 1/3?",
          simplePrompt: "Which sixths fraction lands on the same spot as 1/3?",
          choices: [
            { t: "2/6", correct: true },
            { t: "1/6" },
            { t: "3/6" },
          ],
          reduced: [0, 1],
          hints: [
            "Splitting each third into 2 equal parts turns 3 thirds into 6 sixths.",
            "1 third split into 2 equal parts makes 2 sixths.",
          ],
          anotherWay: "Fold a paper strip into 3 equal parts and color 1/3. Fold it in half lengthwise: the colored section now has 2 out of 6 equal parts (2/6).",
          feedbackRight: "Yes — 2/6 and 1/3 name the exact same point between 0 and 1.",
          masteryDelta: 5,
          misconceptionReteach: {
            misconceptionId: "count_pieces_without_unit_size",
            steps: [
              {
                id: "fe3~mc-teach",
                stage: "learn",
                kind: "teach",
                title: "More pieces, smaller pieces, same shaded length",
                prompt: "Sixths have twice as many pieces as thirds, so each sixth is half as long. Two sixths match one third.",
                hints: [],
                objectiveRole: "target",
              },
              {
                id: "fe3~mc-try",
                stage: "guided",
                kind: "guided",
                prompt: "If 1/4 of a ribbon is shaded and you cut each fourth in half to make eighths, how many eighths cover that same shaded ribbon?",
                choices: [
                  { t: "2/8", correct: true },
                  { t: "1/8" },
                  { t: "4/8" },
                ],
                reduced: [0, 1],
                hints: ["1 fourth cut into 2 equal pieces gives 2 eighths."],
                masteryDelta: 0,
                objectiveRole: "target",
              },
            ],
          },
        },
        {
          id: "fe4",
          stage: "show",
          kind: "mcq",
          isCheck: true,
          purpose: "independent_check",
          objectiveRole: "target",
          constructId: "ccss-math.3.NF.A.3a",
          prompt: "Two identical fruit strips are cut differently. Strip A has 3 out of 4 equal parts left (3/4). Strip B is cut into 8 equal parts and has the exact same length left. What fraction of Strip B is left?",
          simplePrompt: "Which eighths fraction equals 3/4 of the same whole?",
          choices: [
            { t: "6/8", correct: true },
            { t: "3/8" },
            { t: "7/8" },
          ],
          reduced: [0, 1],
          hints: [
            "Each fourth on Strip A splits into 2 equal eighths on Strip B.",
            "3 fourths × 2 eighths per fourth = 6 eighths.",
          ],
          anotherWay: "On a 0-to-1 number line, 3 jumps of 1/4 land on the 6th tick when the same unit is split into 8 equal parts (6/8).",
          feedbackRight: "Right — 6/8 covers the exact same amount of the whole as 3/4.",
          masteryDelta: 15,
        },
        {
          id: "fe5",
          stage: "reflect",
          kind: "reflect",
          prompt: "Which picture helped you see equal fractions best?",
          choices: [
            { t: "Matching fraction strips" },
            { t: "Landing on the same number-line point" },
          ],
          hints: [],
        },
      ],
      nextUp: "Compare fractions with the same numerator or same denominator.",
      homeworkTie: null,
    },
  },
  freshChecks: [
    {
      id: "fe-fresh-post-help-1",
      stage: "show",
      kind: "mcq",
      isCheck: true,
      purpose: "independent_check",
      objectiveRole: "target",
      constructId: "ccss-math.3.NF.A.3a",
      prompt: "A runner stops at 2/3 of a 1-mile track. Markers also divide the same 1-mile track into 6 equal parts. Which marker is at the exact same spot as 2/3?",
      simplePrompt: "Which sixths marker is at the same spot as 2/3?",
      choices: [
        { t: "4/6", correct: true },
        { t: "2/6" },
        { t: "5/6" },
      ],
      reduced: [0, 1],
      hints: ["Each 1/3 of the track equals 2/6 of the track."],
      anotherWay: "Two jumps of 1/3 match four jumps of 1/6 on the same 0-to-1 track.",
      feedbackRight: "Nice work — 4/6 and 2/3 land on the exact same point.",
      masteryDelta: 15,
    },
  ],
  delayedReviewForms: [
    {
      id: "fe-delayed-1",
      stage: "show",
      kind: "mcq",
      isCheck: true,
      purpose: "independent_check",
      objectiveRole: "target",
      constructId: "ccss-math.3.NF.A.3a",
      prompt: "Two garden beds are the exact same size. Mia plants carrots in 1/4 of Bed 1. Leo divides Bed 2 into 8 equal sections and plants the exact same area. What fraction of Bed 2 did Leo plant?",
      simplePrompt: "Which eighths fraction covers the same area as 1/4?",
      choices: [
        { t: "2/8", correct: true },
        { t: "1/8" },
        { t: "4/8" },
      ],
      reduced: [0, 1],
      hints: ["Splitting 4 equal parts in half makes 8 equal parts; 1 part becomes 2 parts."],
      anotherWay: "1/4 and 2/8 mark the same quarter-point on a 0-to-1 line.",
      feedbackRight: "Correct — 2/8 and 1/4 name the same amount of an equal whole.",
      masteryDelta: 15,
    },
  ],
});

/**
 * Elementary Benchmark 2: Grade 1 Reading Self-Correction in Context
 * Sage, `ccss-ela.1.RF.4c`, `phrase_reader` studio.
 */
const SAGE_SELF_CORRECTION_1RF4C = buildPack({
  packId: "pack.sage.ccss-ela.1.RF.4c",
  version: 1,
  skillId: "ccss-ela.1.RF.4c",
  standardCode: "1.RF.4c",
  subjectKey: "reading",
  tutorSlug: "sage",
  gradeBand: "1",
  expectedStudioKind: verifyStudioManifestSkill("sage", "ccss-ela.1.RF.4c", "phrase_reader"),
  template: {
    id: "sage.reading-self-correction-1rf4c.v1",
    tutorSlug: "sage",
    version: 1,
    gradeBand: "1",
    skillCode: "1.RF.4c — Use context to confirm or self-correct word recognition",
    graphSkillIds: ["ccss-ela.1.RF.4c"],
    difficultyBand: "on_grade",
    lesson: {
      title: "Does that word make sense here?",
      objective: "Use sentence context and letter-sound clues to notice a reading slip and self-correct.",
      why: "Strong readers notice right away when a sentence sounds mixed up and reread to fix the word.",
      already: ["Letters match sounds in words", "Sentences tell a clear idea"],
      byEnd: "You will spot when a misread word breaks the meaning of a sentence and choose the word that fits both the letters and the story.",
      skillCode: "1.RF.4c — Use context to confirm or self-correct word recognition",
      steps: [
        { id: "sc1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
        {
          id: "sc2",
          stage: "learn",
          kind: "teach",
          purpose: "teaching",
          objectiveRole: "target",
          title: "Worked example: stop, check meaning, check letters, reread",
          prompt: "A reader sees: 'The green frog hopped onto a wet log.' At first they say 'wet dog' — wait! Frogs sit on pond logs, and l-o-g starts with /l/. Rereading fixes it to 'wet log.'",
          chunks: [
            "1. Listen to yourself read: does that sentence make sense?",
            "2. Look closely at the first and last letters of the tricky word.",
            "3. Fix the word and reread the whole sentence smoothly.",
          ],
          hints: [],
          anotherWay: "Both clues must agree: the letters in the word AND the meaning of the sentence.",
          brainWhy: "Catching and fixing a slip means you are reading for real meaning.",
        },
        {
          id: "sc3",
          stage: "guided",
          kind: "guided",
          purpose: "practice",
          objectiveRole: "target",
          constructId: "ccss-ela.1.RF.4c",
          prompt: "Try one together! Sentence: 'Ben zipped up his warm ___ before walking in the snow.' Someone read 'warm goat' for c-o-a-t. Which word fixes the sentence and matches c-o-a-t?",
          simplePrompt: "Which word matches c-o-a-t and makes sense in the snow?",
          choices: [
            { t: "coat", correct: true },
            { t: "goat" },
            { t: "boat" },
          ],
          reduced: [0, 1],
          hints: [
            "You zip up something you wear in the snow.",
            "Check the first letter c (/k/) in c-o-a-t.",
          ],
          anotherWay: "You don't zip up a goat! C-o-a-t starts with /k/ and names something warm you wear: coat.",
          feedbackRight: "Yes — 'warm coat' matches both the letters c-o-a-t and the snowy day!",
          masteryDelta: 5,
          misconceptionReteach: {
            misconceptionId: "rhyme_guess_without_context_and_onset",
            steps: [
              {
                id: "sc3~mc-teach",
                stage: "learn",
                kind: "teach",
                title: "Check BOTH the story clue and the first sound",
                prompt: "Coat, goat, and boat rhyme, so check TWO things: what can you zip up, and what sound does 'c' make?",
                hints: [],
                objectiveRole: "target",
              },
              {
                id: "sc3~mc-try",
                stage: "guided",
                kind: "guided",
                prompt: "Sentence: 'Mia washed her hands with ___ and water.' Which word matches s-o-a-p and makes sense?",
                choices: [
                  { t: "soap", correct: true },
                  { t: "rope" },
                  { t: "soup" },
                ],
                reduced: [0, 1],
                hints: ["What do you wash hands with that starts with /s/ and ends with /p/?"],
                masteryDelta: 0,
                objectiveRole: "target",
              },
            ],
          },
        },
        {
          id: "sc4",
          stage: "show",
          kind: "mcq",
          isCheck: true,
          purpose: "independent_check",
          objectiveRole: "target",
          constructId: "ccss-ela.1.RF.4c",
          prompt: "Read the sentence: 'The happy pup wagged its furry ___ when Dad came home.' If a reader says 'furry pail' by mistake, which word self-corrects the sentence?",
          simplePrompt: "Which word fixes 'furry pail' so the sentence makes sense?",
          choices: [
            { t: "tail", correct: true },
            { t: "pail" },
            { t: "nail" },
          ],
          reduced: [0, 1],
          hints: [
            "What part of a happy pup wags?",
            "Swap /p/ for /t/ to match t-a-i-l.",
          ],
          anotherWay: "A pup cannot wag a bucket (pail) — a pup wags its furry tail!",
          feedbackRight: "Great self-correcting — 'furry tail' fits the pup and the letters t-a-i-l!",
          masteryDelta: 15,
        },
        {
          id: "sc5",
          stage: "reflect",
          kind: "reflect",
          prompt: "What do you do when a word sounds silly in a sentence?",
          choices: [
            { t: "Stop, check the letters and meaning, and reread" },
            { t: "Take a breath and check the first sound" },
          ],
          hints: [],
        },
      ],
      nextUp: "Read short phrases smoothly with expression.",
      homeworkTie: null,
    },
  },
  freshChecks: [
    {
      id: "sc-fresh-post-help-1",
      stage: "show",
      kind: "mcq",
      isCheck: true,
      purpose: "independent_check",
      objectiveRole: "target",
      constructId: "ccss-ela.1.RF.4c",
      prompt: "Read the sentence: 'Mom poured warm cocoa into a ceramic ___.' A reader first said 'ceramic rug' and noticed you cannot pour cocoa into a floor rug! Which phrase fixes it?",
      simplePrompt: "Which phrase fixes 'ceramic rug' when pouring warm cocoa?",
      choices: [
        { t: "ceramic mug", correct: true },
        { t: "ceramic rug" },
        { t: "ceramic bug" },
      ],
      reduced: [0, 1],
      hints: ["Check the first sound /m/ in m-u-g and think about what holds warm cocoa."],
      anotherWay: "Warm cocoa goes into a m-u-g (ceramic mug), not an r-u-g (rug).",
      feedbackRight: "Awesome fix — 'ceramic mug' matches m-u-g and holds warm cocoa!",
      masteryDelta: 15,
    },
  ],
  delayedReviewForms: [
    {
      id: "sc-delayed-1",
      stage: "show",
      kind: "mcq",
      isCheck: true,
      purpose: "independent_check",
      objectiveRole: "target",
      constructId: "ccss-ela.1.RF.4c",
      prompt: "Read the sentence: 'A little bird built a twig ___ in the tree.' If someone read 'twig vest' and stopped because birds don't wear vests, which word self-corrects it?",
      simplePrompt: "Which word fixes 'twig vest' for what a bird builds in a tree?",
      choices: [
        { t: "nest", correct: true },
        { t: "vest" },
        { t: "west" },
      ],
      reduced: [0, 1],
      hints: ["What does a bird build in a tree that starts with /n/?"],
      anotherWay: "Birds build a twig nest (n-e-s-t) in a tree.",
      feedbackRight: "Right — 'twig nest' makes complete sense and matches n-e-s-t!",
      masteryDelta: 15,
    },
  ],
});

/**
 * Grade 5 Math Regression Probe (`ccss-math.5.NF.A.1`, Nova) — separate Math evidence.
 */
const NOVA_UNLIKE_DENOM_5NF1 = buildPack({
  packId: "pack.nova.ccss-math.5.NF.A.1",
  version: 1,
  skillId: "ccss-math.5.NF.A.1",
  standardCode: "5.NF.A.1",
  subjectKey: "math",
  tutorSlug: "nova",
  gradeBand: "5",
  expectedStudioKind: null,
  template: {
    id: "nova.add-unlike-fractions-5nf1.v1",
    tutorSlug: "nova",
    version: 1,
    gradeBand: "5",
    skillCode: "5.NF.A.1 — Add and subtract fractions with unlike denominators",
    graphSkillIds: ["ccss-math.5.NF.A.1"],
    difficultyBand: "on_grade",
    lesson: {
      title: "Adding fractions with unlike denominators",
      objective: "Add and subtract fractions with unlike denominators by rewriting them with an equivalent common unit.",
      why: "Combining 1/2 cup and 1/3 cup requires same-size fraction units before counting parts.",
      already: ["Equivalent fractions name the same value"],
      byEnd: "You will rewrite unlike fractions with a common denominator and find their exact sum or difference.",
      skillCode: "5.NF.A.1 — Add and subtract fractions with unlike denominators",
      steps: [
        { id: "m5-1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
        {
          id: "m5-2",
          stage: "learn",
          kind: "teach",
          purpose: "teaching",
          objectiveRole: "target",
          title: "Worked example: 1/2 + 1/3 using sixths",
          prompt: "Rewrite 1/2 as 3/6 and 1/3 as 2/6 so both fractions count equal sixths: 3/6 + 2/6 = 5/6.",
          chunks: [
            "Halves and thirds are different-size pieces, so find a shared unit: sixths.",
            "1/2 = 3/6 and 1/3 = 2/6.",
            "Add the numerators of the same-size sixths: 3/6 + 2/6 = 5/6.",
          ],
          hints: [],
          anotherWay: "Split a 2×3 grid both ways to make 6 equal squares: 3 squares plus 2 squares equals 5/6.",
        },
        {
          id: "m5-3",
          stage: "guided",
          kind: "guided",
          purpose: "practice",
          objectiveRole: "target",
          constructId: "ccss-math.5.NF.A.1",
          prompt: "Together: what is 1/4 + 3/8?",
          choices: [
            { t: "5/8", correct: true },
            { t: "4/12" },
            { t: "4/8" },
          ],
          reduced: [0, 1],
          hints: ["Rewrite 1/4 as eighths first: 1/4 = 2/8.", "Now add 2/8 + 3/8."],
          anotherWay: "1/4 equals 2/8, and 2/8 + 3/8 = 5/8.",
          feedbackRight: "Right — 2/8 + 3/8 = 5/8.",
          masteryDelta: 5,
        },
        {
          id: "m5-4",
          stage: "show",
          kind: "mcq",
          isCheck: true,
          purpose: "independent_check",
          objectiveRole: "target",
          constructId: "ccss-math.5.NF.A.1",
          prompt: "A trail mix recipe uses 2/3 cup of oats and 1/6 cup of raisins. How many cups is that altogether?",
          choices: [
            { t: "5/6 cup", correct: true },
            { t: "3/9 cup" },
            { t: "3/6 cup" },
          ],
          reduced: [0, 1],
          hints: ["Rewrite 2/3 with a denominator of 6 before adding 1/6."],
          anotherWay: "2/3 = 4/6, and 4/6 + 1/6 = 5/6 cup.",
          feedbackRight: "Spot on — 4/6 + 1/6 = 5/6 cup.",
          masteryDelta: 15,
        },
        {
          id: "m5-5",
          stage: "reflect",
          kind: "reflect",
          prompt: "What is your first move when two fractions have different denominators?",
          choices: [
            { t: "Rewrite both fractions with a shared denominator" },
            { t: "Sketch equal-size parts on a fraction bar" },
          ],
          hints: [],
        },
      ],
      nextUp: "Solve word problems by adding and subtracting mixed numbers.",
      homeworkTie: null,
    },
  },
  freshChecks: [
    {
      id: "m5-fresh-1",
      stage: "show",
      kind: "mcq",
      isCheck: true,
      purpose: "independent_check",
      objectiveRole: "target",
      constructId: "ccss-math.5.NF.A.1",
      prompt: "Elena biked 3/4 mile before lunch and 1/8 mile after lunch. What total distance did she bike?",
      choices: [
        { t: "7/8 mile", correct: true },
        { t: "4/12 mile" },
        { t: "4/8 mile" },
      ],
      reduced: [0, 1],
      hints: ["Rewrite 3/4 as 6/8, then add 1/8."],
      feedbackRight: "Correct — 6/8 + 1/8 = 7/8 mile.",
      masteryDelta: 15,
    },
  ],
  delayedReviewForms: [
    {
      id: "m5-delayed-1",
      stage: "show",
      kind: "mcq",
      isCheck: true,
      purpose: "independent_check",
      objectiveRole: "target",
      constructId: "ccss-math.5.NF.A.1",
      prompt: "A painter had 5/6 liter of blue paint and used 1/2 liter. How much blue paint remains?",
      choices: [
        { t: "1/3 liter (2/6 liter)", correct: true },
        { t: "4/4 liter" },
        { t: "4/6 liter" },
      ],
      reduced: [0, 2],
      hints: ["Rewrite 1/2 as 3/6 and subtract from 5/6."],
      feedbackRight: "Right — 5/6 − 3/6 = 2/6, or 1/3 liter.",
      masteryDelta: 15,
    },
  ],
});

/**
 * Grade 4 Reading Regression Probe (`ccss-ela.4.RL.1`, Sage) — Reading evidence distinct from Writing.
 */
const SAGE_TEXT_EVIDENCE_4RL1 = buildPack({
  packId: "pack.sage.ccss-ela.4.RL.1",
  version: 1,
  skillId: "ccss-ela.4.RL.1",
  standardCode: "4.RL.1",
  subjectKey: "reading",
  tutorSlug: "sage",
  gradeBand: "4",
  expectedStudioKind: null,
  template: {
    id: "sage.story-evidence-inference-4rl1.v1",
    tutorSlug: "sage",
    version: 1,
    gradeBand: "4",
    skillCode: "4.RL.1 — Refer to details and examples in a text when explaining and inferring",
    graphSkillIds: ["ccss-ela.4.RL.1"],
    difficultyBand: "on_grade",
    lesson: {
      title: "Backing up an inference with story details",
      objective: "Refer to explicit details and examples in a story when drawing an inference.",
      why: "Authors often show how a character feels through actions rather than stating it outright.",
      already: ["Stories contain character actions and spoken dialogue"],
      byEnd: "You will pair an inference with the exact detail from the passage that proves it.",
      skillCode: "4.RL.1 — Refer to details and examples in a text when explaining and inferring",
      steps: [
        { id: "r4-1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
        {
          id: "r4-2",
          stage: "learn",
          kind: "teach",
          purpose: "teaching",
          objectiveRole: "target",
          title: "Worked example: text clue + what you know = supported inference",
          prompt: "Passage: 'Tariq checked the wall clock three times in two minutes and tapped his sneaker by the front door.' Inference: Tariq is eager or anxious for someone to arrive, proven by checking the clock repeatedly and waiting by the door.",
          chunks: ["Find the exact words in the text.", "Ask what those actions show without guessing beyond the passage."],
          hints: [],
        },
        {
          id: "r4-3",
          stage: "guided",
          kind: "guided",
          purpose: "practice",
          objectiveRole: "target",
          constructId: "ccss-ela.4.RL.1",
          prompt: "Passage: 'Maya tucked the ribbon-wrapped box behind her back as Leo walked into the kitchen.' Which inference is best supported by this detail?",
          choices: [
            { t: "Maya wants to keep the box a surprise from Leo right now", correct: true },
            { t: "Maya dislikes Leo's cooking" },
            { t: "The box is empty and broken" },
          ],
          reduced: [0, 1],
          hints: ["Why hide a ribbon-wrapped box behind your back when someone enters?"],
          feedbackRight: "Yes — hiding a wrapped box when Leo enters supports keeping a surprise.",
          masteryDelta: 5,
        },
        {
          id: "r4-4",
          stage: "show",
          kind: "mcq",
          isCheck: true,
          purpose: "independent_check",
          objectiveRole: "target",
          constructId: "ccss-ela.4.RL.1",
          prompt: "Passage: 'Even after the rain stopped, Jonah carried his folded umbrella and stepped around every dark puddle on the sidewalk.' Which detail best supports the inference that Jonah wanted to stay clean and dry?",
          choices: [
            { t: "He stepped around every dark puddle and kept his umbrella with him", correct: true },
            { t: "The rain had already stopped earlier" },
            { t: "There was a sidewalk near his street" },
          ],
          reduced: [0, 1],
          hints: ["Pick the detail describing Jonah's own careful actions."],
          feedbackRight: "Right — avoiding every puddle and carrying the umbrella directly backs the inference.",
          masteryDelta: 15,
        },
        {
          id: "r4-5",
          stage: "reflect",
          kind: "reflect",
          prompt: "How do you check whether an inference fits a story?",
          choices: [
            { t: "Point to the exact action or words in the passage" },
            { t: "Make sure I didn't guess beyond the text" },
          ],
          hints: [],
        },
      ],
      nextUp: "Summarize a story's theme using key character details.",
      homeworkTie: null,
    },
  },
  freshChecks: [
    {
      id: "r4-fresh-1",
      stage: "show",
      kind: "mcq",
      isCheck: true,
      purpose: "independent_check",
      objectiveRole: "target",
      constructId: "ccss-ela.4.RL.1",
      prompt: "Passage: 'Nora erased the bridge sketch for the third time, measured the ruler marks again, and drew each cable with slow, steady lines.' What inference do these details support?",
      choices: [
        { t: "Nora cares about making her bridge drawing accurate", correct: true },
        { t: "Nora forgot to bring a pencil to art class" },
        { t: "Nora has never seen a bridge before" },
      ],
      reduced: [0, 1],
      hints: ["Look at 'measured the ruler marks again' and 'slow, steady lines.'"],
      feedbackRight: "Correct — re-measuring and drawing steady lines show care for accuracy.",
      masteryDelta: 15,
    },
  ],
  delayedReviewForms: [
    {
      id: "r4-delayed-1",
      stage: "show",
      kind: "mcq",
      isCheck: true,
      purpose: "independent_check",
      objectiveRole: "target",
      constructId: "ccss-ela.4.RL.1",
      prompt: "Passage: 'Sam set two bowls of water in the shade and whistled softly until the stray dog crept closer.' Which inference is supported by the text?",
      choices: [
        { t: "Sam is trying to help the stray dog feel safe enough to drink", correct: true },
        { t: "Sam is training for a loud whistling contest" },
        { t: "The dog belongs to Sam's neighbor" },
      ],
      reduced: [0, 1],
      hints: ["Why place water in the shade and whistle softly?"],
      feedbackRight: "Spot on — shady water and a soft whistle show gentle care for the stray dog.",
      masteryDelta: 15,
    },
  ],
});

/**
 * Grade 5 Reading Regression Probe (`ccss-ela.5.RI.2`, Sage) — Informational main ideas.
 */
const SAGE_MAIN_IDEAS_5RI2 = buildPack({
  packId: "pack.sage.ccss-ela.5.RI.2",
  version: 1,
  skillId: "ccss-ela.5.RI.2",
  standardCode: "5.RI.2",
  subjectKey: "reading",
  tutorSlug: "sage",
  gradeBand: "5",
  expectedStudioKind: null,
  template: {
    id: "sage.two-main-ideas-5ri2.v1",
    tutorSlug: "sage",
    version: 1,
    gradeBand: "5",
    skillCode: "5.RI.2 — Determine two or more main ideas of a text and how key details support them",
    graphSkillIds: ["ccss-ela.5.RI.2"],
    difficultyBand: "on_grade",
    lesson: {
      title: "Tracking two main ideas in informational text",
      objective: "Identify two main ideas in an informational passage and explain how key details support each.",
      why: "Science and history articles often build two big points at once — such as how something works and why people protect it.",
      already: ["Key details support a paragraph's main point"],
      byEnd: "You will separate supporting details from the two overarching main ideas of a short article.",
      skillCode: "5.RI.2 — Determine two or more main ideas of a text and how key details support them",
      steps: [
        { id: "r5-1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
        {
          id: "r5-2",
          stage: "learn",
          kind: "teach",
          purpose: "teaching",
          objectiveRole: "target",
          title: "Worked example: mangrove roots do two big jobs",
          prompt: "Article summary: Paragraph 1 shows how tangled mangrove roots trap mud and soften storm waves along coasts. Paragraph 2 shows how young fish and crabs hide among those roots to grow safely. Two main ideas: mangroves shield coastlines AND shelter young sea life.",
          chunks: ["Group details by what big point they prove.", "Combine both big points without copying one tiny fact."],
          hints: [],
        },
        {
          id: "r5-3",
          stage: "guided",
          kind: "guided",
          purpose: "practice",
          objectiveRole: "target",
          constructId: "ccss-ela.5.RI.2",
          prompt: "In the mangrove passage, which detail supports the SECOND main idea (that mangroves shelter young sea life)?",
          choices: [
            { t: "Juvenile snappers and small crabs hide between underwater roots from larger predators", correct: true },
            { t: "Tangled roots slow down rushing storm surge water" },
            { t: "Mangrove leaves look waxy in bright sunlight" },
          ],
          reduced: [0, 1],
          hints: ["Look for the detail about young animals staying safe."],
          feedbackRight: "Exactly — young fish and crabs hiding from predators supports the shelter main idea.",
          masteryDelta: 5,
        },
        {
          id: "r5-4",
          stage: "show",
          kind: "mcq",
          isCheck: true,
          purpose: "independent_check",
          objectiveRole: "target",
          constructId: "ccss-ela.5.RI.2",
          prompt: "Passage: 'Rooftop gardens cool city buildings in summer by shading dark tar roofs and releasing moisture. These same rooftops also grow fresh tomatoes, herbs, and greens steps away from neighborhood kitchens.' Which pair states the passage's TWO main ideas?",
          choices: [
            { t: "Rooftop gardens help cool city buildings and provide nearby fresh food", correct: true },
            { t: "Tar roofs are dark in color and herbs have green leaves" },
            { t: "Summer is warm in cities and kitchens have stoves" },
          ],
          reduced: [0, 1],
          hints: ["Combine the big point of sentence 1 with the big point of sentence 2."],
          feedbackRight: "Well done — cooling buildings and growing local food capture both main ideas.",
          masteryDelta: 15,
        },
        {
          id: "r5-5",
          stage: "reflect",
          kind: "reflect",
          prompt: "How do you tell a main idea apart from a single detail?",
          choices: [
            { t: "A main idea sums up what several details prove together" },
            { t: "I group details by paragraph first" },
          ],
          hints: [],
        },
      ],
      nextUp: "Compare how two articles explain the same science topic.",
      homeworkTie: null,
    },
  },
  freshChecks: [
    {
      id: "r5-fresh-1",
      stage: "show",
      kind: "mcq",
      isCheck: true,
      purpose: "independent_check",
      objectiveRole: "target",
      constructId: "ccss-ela.5.RI.2",
      prompt: "Passage: 'Beaver dams slow fast mountain streams into deep ponds that store water during dry months. Those new ponds also create wetland homes for frogs, herons, and dragonflies.' Which statement captures BOTH main ideas?",
      choices: [
        { t: "Beaver dams store water through dry spells and build wetland habitats for wildlife", correct: true },
        { t: "Mountain streams move fast and herons have long legs" },
        { t: "Beavers chew branches only in dry months" },
      ],
      reduced: [0, 1],
      hints: ["What do beaver ponds do for water supply, and what do they do for animals?"],
      feedbackRight: "Correct — water storage and wildlife habitat are the two main ideas.",
      masteryDelta: 15,
    },
  ],
  delayedReviewForms: [
    {
      id: "r5-delayed-1",
      stage: "show",
      kind: "mcq",
      isCheck: true,
      purpose: "independent_check",
      objectiveRole: "target",
      constructId: "ccss-ela.5.RI.2",
      prompt: "Passage: 'Library bookmobiles bring thousands of books to rural towns far from a branch building. Librarians aboard also help residents use Wi-Fi tablets to apply for jobs and classes.' What are the TWO main ideas?",
      choices: [
        { t: "Bookmobiles deliver books to distant communities and connect residents with digital tools", correct: true },
        { t: "Bookmobiles have wheels and tablets have screens" },
        { t: "Rural towns have roads and libraries own shelves" },
      ],
      reduced: [0, 1],
      hints: ["Name both services the bookmobile brings to rural towns."],
      feedbackRight: "Right — book access and digital connection are the two supported main ideas.",
      masteryDelta: 15,
    },
  ],
});

/**
 * Grade 4 Writing Probe (`ccss-writing.4.W.1`, Sage) — keeps Writing evidence separate from Reading!
 */
const SAGE_OPINION_WRITING_4W1 = buildPack({
  packId: "pack.sage.ccss-writing.4.W.1",
  version: 1,
  skillId: "ccss-writing.4.W.1",
  standardCode: "4.W.1",
  subjectKey: "writing",
  tutorSlug: "sage",
  gradeBand: "4",
  expectedStudioKind: null,
  template: {
    id: "sage.opinion-reasons-evidence-4w1.v1",
    tutorSlug: "sage",
    version: 1,
    gradeBand: "4",
    skillCode: "4.W.1 — Write opinion pieces supporting a point of view with reasons and information",
    graphSkillIds: ["ccss-writing.4.W.1"],
    difficultyBand: "on_grade",
    lesson: {
      title: "Grouping reasons and facts to support an opinion",
      objective: "Support a clear opinion claim with logically grouped reasons and specific facts.",
      why: "Persuasive writing convinces readers when reasons are backed by concrete facts instead of repeating 'I like it.'",
      already: ["An opinion states what you think should happen"],
      byEnd: "You will match an opinion claim with a grouped reason, linking phrase, and specific supporting fact.",
      skillCode: "4.W.1 — Write opinion pieces supporting a point of view with reasons and information",
      steps: [
        { id: "w4-1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
        {
          id: "w4-2",
          stage: "learn",
          kind: "teach",
          purpose: "teaching",
          objectiveRole: "target",
          title: "Worked example: claim -> reason -> specific fact",
          prompt: "Claim: 'Our school should add a 15-minute afternoon outdoor break.' Strong grouped support: 'For instance, after fresh air and movement, fourth graders in our pilot week finished math stations with fewer off-task reminders.'",
          chunks: ["State your claim clearly.", "Connect each reason with words like 'for instance' or 'because' and a real fact."],
          hints: [],
        },
        {
          id: "w4-3",
          stage: "guided",
          kind: "guided",
          purpose: "practice",
          objectiveRole: "target",
          constructId: "ccss-writing.4.W.1",
          prompt: "Claim: 'The town park needs a refillable water station.' Which sentence best supports the reason that it reduces plastic trash?",
          choices: [
            { t: "For example, soccer teams could refill reusable bottles instead of tossing dozens of single-use bottles each Saturday", correct: true },
            { t: "Water is clear and cold on sunny days" },
            { t: "Parks also have swings and benches" },
          ],
          reduced: [0, 2],
          hints: ["Pick the sentence linking refillable bottles directly to less plastic waste."],
          feedbackRight: "Yes — 'For example' links a concrete fact directly to reducing plastic trash.",
          masteryDelta: 5,
        },
        {
          id: "w4-4",
          stage: "show",
          kind: "mcq",
          isCheck: true,
          purpose: "independent_check",
          objectiveRole: "target",
          constructId: "ccss-writing.4.W.1",
          prompt: "A writer's opinion is: 'Fourth graders should care for a classroom herb box.' Which revision gives the strongest grouped reason and fact?",
          choices: [
            { t: "In addition, measuring weekly plant growth gives us real science data to graph right at our desks", correct: true },
            { t: "Herbs are plants and I really, really think boxes are cool" },
            { t: "Some classrooms have windows on the second floor" },
          ],
          reduced: [0, 1],
          hints: ["Look for a linking phrase plus a specific learning benefit."],
          feedbackRight: "Right — 'In addition' connects a clear reason to concrete classroom evidence.",
          masteryDelta: 15,
        },
        {
          id: "w4-5",
          stage: "reflect",
          kind: "reflect",
          prompt: "What makes an opinion paragraph convincing to a reader?",
          choices: [
            { t: "Clear linking words and a specific fact for each reason" },
            { t: "Grouping related facts under one clear claim" },
          ],
          hints: [],
        },
      ],
      nextUp: "Draft a concluding sentence that ties your reasons back to your claim.",
      homeworkTie: null,
    },
  },
  freshChecks: [
    {
      id: "w4-fresh-1",
      stage: "show",
      kind: "mcq",
      isCheck: true,
      purpose: "independent_check",
      objectiveRole: "target",
      constructId: "ccss-writing.4.W.1",
      prompt: "Claim: 'The cafeteria should post next week's menu outside the gym.' Which sentence best links a reason and supporting detail?",
      choices: [
        { t: "Specifically, students with food allergies can plan ahead with their families before Monday morning", correct: true },
        { t: "The gym has a wooden floor for basketball" },
        { t: "Menus are printed on white paper" },
      ],
      reduced: [0, 1],
      hints: ["Choose the linking word + specific detail showing WHY posting early helps students."],
      feedbackRight: "Correct — specific benefit + linking word strengthens the opinion paragraph.",
      masteryDelta: 15,
    },
  ],
  delayedReviewForms: [
    {
      id: "w4-delayed-1",
      stage: "show",
      kind: "mcq",
      isCheck: true,
      purpose: "independent_check",
      objectiveRole: "target",
      constructId: "ccss-writing.4.W.1",
      prompt: "Which concluding sentence best wraps up an opinion essay arguing for a neighborhood bike lane?",
      choices: [
        { t: "Because a painted bike lane protects riders and eases crosswalk traffic, our council should approve the Elm Street lane", correct: true },
        { t: "My cousin owns a red bicycle with ten speeds" },
        { t: "That is everything I know about streets, bye" },
      ],
      reduced: [0, 1],
      hints: ["Restate the opinion and summarize the main reasons without adding random details."],
      feedbackRight: "Well chosen — it reconnects the grouped reasons to the main opinion claim.",
      masteryDelta: 15,
    },
  ],
});

export const OBJECTIVE_TEACHING_PACKS: readonly ObjectiveTeachingPack[] = [
  NOVA_FRACTION_EQUIV_3NF3A,
  SAGE_SELF_CORRECTION_1RF4C,
  NOVA_UNLIKE_DENOM_5NF1,
  SAGE_TEXT_EVIDENCE_4RL1,
  SAGE_MAIN_IDEAS_5RI2,
  SAGE_OPINION_WRITING_4W1,
];

export function findObjectiveTeachingPackBySkill(skillId: string): ObjectiveTeachingPack | null {
  return OBJECTIVE_TEACHING_PACKS.find((p) => p.skillId === skillId || p.standardCode === skillId) ?? null;
}

export function findObjectiveTeachingPackById(packId: string): ObjectiveTeachingPack | null {
  return OBJECTIVE_TEACHING_PACKS.find((p) => p.packId === packId) ?? null;
}

export function findObjectiveTeachingPackByTemplateId(templateId: string): ObjectiveTeachingPack | null {
  return OBJECTIVE_TEACHING_PACKS.find((p) => p.template.id === templateId) ?? null;
}
