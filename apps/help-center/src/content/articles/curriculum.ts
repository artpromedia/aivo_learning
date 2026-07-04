import { defineArticle } from "../define";
import { h2, p, ul, ol, steps, note, tip } from "../blocks";

const CAT = "curriculum-assessments";

export const curriculumArticles = [
  defineArticle({
    slug: "the-parent-assessment-explained",
    title: "The parent assessment, explained",
    summary: "A deeper look at what the parent assessment is for and how answers are used.",
    categoryId: CAT,
    subcategoryId: "assessment",
    audiences: ["parent"],
    productAreas: ["assessments", "onboarding"],
    tags: ["parent assessment", "assessment explained", "intake", "how it's used"],
    related: ["complete-parent-assessment", "the-learner-baseline-explained", "understanding-mastery"],
    blocks: [
      p("The parent assessment gives AIVO a respectful starting picture of your learner so early lessons fit. It complements — never replaces — the learner's own baseline."),
      p("For the step-by-step, see [Completing the parent assessment](article:complete-parent-assessment)."),
      note("Your answers shape the starting point and feed the Virtual Brain, which then keeps adapting as your learner works."),
    ],
  }),

  defineArticle({
    slug: "the-learner-baseline-explained",
    title: "What happens during the learner baseline",
    summary: "What the baseline measures, how long it takes, and why it isn't a test.",
    categoryId: CAT,
    subcategoryId: "assessment",
    audiences: ["parent", "learner"],
    productAreas: ["assessments", "virtual-brain"],
    tags: ["learner baseline", "baseline", "what happens during the learner baseline", "calibration", "first activity"],
    related: ["prepare-for-learner-baseline", "the-parent-assessment-explained", "request-rebaseline"],
    blocks: [
      p("The baseline is a short, friendly activity that calibrates the Virtual Brain. It measures reading and math separately, so each subject gets its own comfortable starting level — there's no score, and no way to fail."),
      h2("What to expect"),
      ul(
        "A few minutes of questions that adjust to each answer, ease off before frustration builds, and end early once the level is clear.",
        "Pauses are fine — progress is saved.",
        "Each subject gets its own starting level — a grade 4 learner might start reading at grade 2, and that's okay.",
      ),
      p("From there, lessons teach your learner's enrolled-grade topics, written at the level the baseline found. When steady mastery shows they're ready for more, AIVO suggests moving up — and every level change waits for your approval."),
      p("Set up for it with [Preparing for the learner baseline](article:prepare-for-learner-baseline). Need a reset later? See [Requesting a rebaseline](article:request-rebaseline)."),
    ],
  }),

  defineArticle({
    slug: "understanding-mastery",
    title: "Understanding mastery",
    summary: "What mastery means in AIVO and how it's different from a grade.",
    categoryId: CAT,
    subcategoryId: "alignment",
    audiences: ["parent", "teacher", "learner"],
    productAreas: ["reports", "lessons"],
    tags: ["mastery", "understanding mastery", "grades", "progress", "skills"],
    related: ["progress-goals-mastery", "understanding-reports", "curriculum-alignment-explained"],
    blocks: [
      p("Mastery reflects durable understanding shown across lessons over time — not a single score. It's how AIVO tracks real learning."),
      p("See [Progress, goals, and mastery](article:progress-goals-mastery) and [Understanding reports](article:understanding-reports)."),
    ],
  }),

  defineArticle({
    slug: "curriculum-alignment-explained",
    title: "Curriculum alignment, explained",
    summary: "How AIVO maps learning to grade-level expectations and your context.",
    categoryId: CAT,
    subcategoryId: "alignment",
    audiences: ["parent", "teacher"],
    productAreas: ["lessons", "assessments"],
    tags: ["curriculum", "alignment explained", "standards", "grade level"],
    related: ["how-curriculum-alignment-works", "school-term-and-holiday-learning", "understanding-mastery"],
    blocks: [
      p("AIVO teaches each learner's enrolled-grade objectives, written at the reading level their baseline found — grade-level ideas, in words that fit. Alignment adapts to school, homeschool, or hybrid contexts."),
      p("When steady mastery shows a learner is ready for a higher level, AIVO proposes the change — it takes effect only when a parent approves. For the product view, see [How curriculum alignment works](article:how-curriculum-alignment-works)."),
    ],
  }),

  defineArticle({
    slug: "educator-assessments",
    title: "Teacher and therapist assessments",
    summary: "How educator and therapist input enriches a learner's picture.",
    categoryId: CAT,
    subcategoryId: "assessment",
    audiences: ["teacher", "therapist", "parent"],
    productAreas: ["assessments"],
    tags: ["teacher assessment", "therapist assessment", "observations", "evaluation"],
    related: ["teacher-assessment-and-observations", "therapist-assessment", "understanding-mastery"],
    blocks: [
      p("Beyond AIVO's adaptive signals, teachers and therapists can add observations and assessments for a fuller view of the learner."),
      ul(
        "Teachers: see [Teacher assessment and observations](article:teacher-assessment-and-observations).",
        "Therapists: see [Therapist assessment](article:therapist-assessment).",
      ),
    ],
  }),
];
