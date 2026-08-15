import { defineArticle } from "../define";
import { h2, p, ul, ol, steps, note, tip, warn, privacy, table } from "../blocks";
import { TUTOR_REGISTRY, TUTOR_COUNT } from "../registry";

const CAT = "ai-tutors";

// Generated FROM the canonical tutor registry (drift-gated against @aivo/brand).
// The tutor list is never hand-typed in article prose.
const tutorRows = TUTOR_REGISTRY.map((t) => [`${t.emoji} ${t.name}`, t.domain]);

export const aiTutorsArticles = [
  defineArticle({
    slug: "how-aivo-tutors-work",
    title: "How AIVO's tutors work",
    summary: "AIVO's AI tutors teach through short, adaptive, encouraging conversations tuned to each learner.",
    categoryId: CAT,
    subcategoryId: "how-it-works",
    audiences: ["parent", "learner", "public"],
    productAreas: ["tutors", "lessons"],
    tags: ["tutors", "ai tutor", "how tutors work", "teaching"],
    related: ["overview-of-all-14-tutors", "how-the-virtual-brain-works", "how-lessons-adapt"],
    blocks: [
      p(`AIVO has ${TUTOR_COUNT} subject tutors. Each tutor is an AI guide for its subject area that teaches through short, friendly, back-and-forth lessons — explaining, asking, encouraging, and adjusting to how your learner is doing.`),
      h2("What makes them different"),
      ul(
        "**Adaptive** — they adjust pace, examples, and difficulty from your learner's answers, during and between lessons.",
        "**Encouraging** — they're patient and never punish mistakes; struggle is treated as part of learning.",
        "**Personal** — they draw on the learner's interests and the Virtual Brain to make lessons relevant.",
        "**Accessible** — they work with read-aloud, AAC, and other supports.",
      ),
      note("Tutors support learning; they don't diagnose, and they never replace a child's IEP, therapist, or teacher."),
    ],
  }),

  defineArticle({
    slug: "overview-of-all-14-tutors",
    title: "Overview of all 14 tutors",
    summary: "Meet the AIVO tutor team and the subject each one covers.",
    categoryId: CAT,
    subcategoryId: "how-it-works",
    audiences: ["parent", "learner", "teacher", "public"],
    productAreas: ["tutors"],
    tags: ["tutors", "14 tutors", "tutor list", "subjects", "nova", "sage", "spark"],
    related: ["tutor-and-subject-mapping", "how-aivo-tutors-work", "locked-tutors-and-subjects"],
    blocks: [
      p(`AIVO includes ${TUTOR_COUNT} tutors, each focused on a subject area. AIVO Premium and Enterprise include all ${TUTOR_COUNT} tutors; Free and Pro include a subset — see [plans and what's included](article:plans-and-entitlements).`),
      table(["Tutor", "Subject area"], tutorRows),
      tip("Want to know which tutor teaches a given subject? See [Tutor and subject mapping](article:tutor-and-subject-mapping)."),
    ],
  }),

  defineArticle({
    slug: "tutor-and-subject-mapping",
    title: "Tutor and subject mapping",
    summary: "Which tutor covers which subject, so you know who's helping with what.",
    categoryId: CAT,
    subcategoryId: "how-it-works",
    audiences: ["parent", "teacher", "learner"],
    productAreas: ["tutors"],
    tags: ["subject", "mapping", "which tutor", "tutor subject"],
    related: ["overview-of-all-14-tutors", "locked-tutors-and-subjects"],
    blocks: [
      p("Each subject is led by a dedicated tutor. This mapping is generated from the canonical tutor registry, so it always matches the product."),
      table(["Tutor", "Subject"], tutorRows),
    ],
  }),

  defineArticle({
    slug: "how-lessons-adapt",
    title: "How lessons adapt to the learner",
    summary: "How AIVO personalizes difficulty, pace, examples, and support for each learner.",
    categoryId: CAT,
    subcategoryId: "adaptivity",
    audiences: ["parent", "learner", "teacher", "public"],
    productAreas: ["lessons", "virtual-brain"],
    tags: ["adapt", "personalize", "personalization", "how aivo personalizes lessons", "difficulty"],
    related: ["how-the-virtual-brain-works", "how-aivo-uses-learner-interests", "lesson-is-difficult"],
    blocks: [
      p("AIVO personalizes learning as your learner works: each graded answer updates the Virtual Brain, and lessons adjust during and between sessions."),
      h2("What adapts"),
      ul(
        "**Difficulty** — steps get smaller when something's hard and stretch when a learner is ready.",
        "**Pace** — AIVO slows down, repeats, or moves on based on understanding.",
        "**Representation** — switches between visual, concrete, and symbolic explanations.",
        "**Examples** — uses the learner's interests to make ideas relevant.",
        "**Support** — offers hints, encouragement, and breaks when needed.",
      ),
      note("Personalization is based on how the learner engages with lessons — not on grade level alone. Bigger level changes are proposed from sustained mastery and always wait for parent approval."),
    ],
  }),

  defineArticle({
    slug: "how-the-virtual-brain-works",
    title: "How the Virtual Brain works",
    summary: "The Virtual Brain is the evolving model of your learner that powers personalization.",
    categoryId: CAT,
    subcategoryId: "how-it-works",
    audiences: ["parent", "public"],
    productAreas: ["virtual-brain"],
    tags: ["virtual brain", "governed learner profile", "model", "personalization"],
    related: ["how-lessons-adapt", "understanding-learner-profile", "what-data-aivo-collects"],
    blocks: [
      p("The **Virtual Brain** is AIVO's evolving understanding of a learner — their strengths, interests, goals, pace, and the supports that work for them. It's what lets every tutor pick up where the learner is and teach in a way that fits."),
      h2("How it's built"),
      ul(
        "Starts from the parent assessment and the learner baseline.",
        "Updates as the learner works through lessons and chats with tutors.",
        "Informs recommendations, pacing, and how tutors explain things.",
      ),
      p("You can see a summary in the [learner profile](article:understanding-learner-profile). To understand what data is involved and how it's protected, see [What data AIVO collects](article:what-data-aivo-collects)."),
    ],
  }),

  defineArticle({
    slug: "how-curriculum-alignment-works",
    title: "How curriculum alignment works",
    summary: "How AIVO aligns learning to grade-level curriculum and your learner's context.",
    categoryId: CAT,
    subcategoryId: "adaptivity",
    audiences: ["parent", "teacher"],
    productAreas: ["lessons", "assessments"],
    tags: ["curriculum", "alignment", "standards", "grade level"],
    related: ["school-term-and-holiday-learning", "homeschool-learning-paths", "how-lessons-adapt"],
    blocks: [
      p("AIVO teaches each learner's enrolled-grade objectives, written at the reading level their baseline found — grade-level ideas, in words that fit. Alignment adapts to the learning context you chose — school, homeschool, or hybrid."),
      ul(
        "**School** — paces to the school term and supports holiday and summer learning.",
        "**Homeschool** — follows flexible, goal-driven paths you can shape.",
        "**Hybrid** — blends both.",
      ),
      tip("Teachers can align further by uploading a syllabus or pacing guide — see the [Teachers](category:teachers) section."),
    ],
  }),

  defineArticle({
    slug: "school-term-and-holiday-learning",
    title: "School-term, holiday, and summer learning",
    summary: "How term pacing, holiday preparation, and summer bridge work.",
    categoryId: CAT,
    subcategoryId: "adaptivity",
    audiences: ["parent", "learner"],
    productAreas: ["lessons"],
    tags: ["school term", "holiday", "summer", "summer bridge", "next grade", "how do school curriculum and holiday learning work"],
    related: ["how-curriculum-alignment-works", "homeschool-learning-paths"],
    blocks: [
      p("For learners in a school context, AIVO follows the rhythm of the school year and helps over breaks."),
      h2("Across the year"),
      ul(
        "**During term** — lessons pace alongside school learning.",
        "**Holiday preparation** — lighter review and readiness activities over breaks.",
        "**Summer bridge** — keeps skills warm and previews the next grade so your learner starts strong.",
      ),
      note("Set your learner's context to school or hybrid to enable term-aware pacing — see [Choosing school, homeschool, or hybrid](article:choosing-school-homeschool-hybrid)."),
    ],
  }),

  defineArticle({
    slug: "homeschool-learning-paths",
    title: "Homeschool learning paths",
    summary: "How homeschool families shape flexible, goal-driven learning with AIVO.",
    categoryId: CAT,
    subcategoryId: "adaptivity",
    audiences: ["parent", "learner"],
    productAreas: ["lessons"],
    tags: ["homeschool", "learning path", "flexible", "goals"],
    related: ["choosing-school-homeschool-hybrid", "how-curriculum-alignment-works"],
    blocks: [
      p("In a homeschool context, you direct the journey. AIVO provides adaptive lessons and recommendations while you set the priorities."),
      ul(
        "Focus on the subjects and goals that matter to your family.",
        "Let AIVO adapt difficulty and pacing within each path.",
        "Review progress and adjust focus anytime from the dashboard.",
      ),
    ],
  }),

  defineArticle({
    slug: "lesson-recommendations",
    title: "Lesson recommendations",
    summary: "How AIVO suggests what to learn next and how to follow or change recommendations.",
    categoryId: CAT,
    subcategoryId: "lessons",
    audiences: ["parent", "learner"],
    productAreas: ["lessons", "virtual-brain"],
    tags: ["recommendations", "what's next", "suggested lessons"],
    related: ["how-lessons-adapt", "progress-goals-mastery"],
    blocks: [
      p("AIVO recommends the next best lesson based on the learner's goals, recent work, and the Virtual Brain."),
      ul(
        "Recommendations appear in the learner's space each session.",
        "Following them keeps learning coherent, but learners can choose other lessons too.",
        "Recommendations refresh as mastery grows.",
      ),
    ],
  }),

  defineArticle({
    slug: "homework-support",
    title: "Homework support",
    summary: "How AIVO helps with homework by guiding understanding rather than giving answers.",
    categoryId: CAT,
    subcategoryId: "lessons",
    audiences: ["parent", "learner"],
    productAreas: ["lessons", "tutors"],
    tags: ["homework", "homework help", "homework support"],
    related: ["tutor-chat", "how-aivo-tutors-work"],
    blocks: [
      p("Tutors can help with homework by building understanding — walking through a problem step by step rather than handing over answers."),
      tip("Encourage your learner to ask the tutor to 'explain it a different way' if they're stuck — tutors will switch approaches."),
      note("AIVO supports learning integrity. Tutors coach reasoning and skills; they're designed to help learners do the work, not bypass it."),
    ],
  }),

  defineArticle({
    slug: "tutor-chat",
    title: "Tutor chat",
    summary: "How to chat with a tutor, what it's good for, and safety basics.",
    categoryId: CAT,
    subcategoryId: "lessons",
    audiences: ["parent", "learner"],
    productAreas: ["tutors"],
    tags: ["chat", "tutor chat", "ask a tutor", "messages"],
    related: ["homework-support", "how-aivo-tutors-work", "accessibility-during-lessons"],
    blocks: [
      p("Tutor chat lets a learner ask questions in their own words and get patient, age-appropriate explanations."),
      ul(
        "Ask for hints, examples, or another explanation.",
        "Works with read-aloud and AAC for accessible input and output.",
        "Stays focused on learning and is built with child-safety guardrails.",
      ),
      privacy("Tutors avoid requesting personal information and keep conversations focused on learning. If you ever see something concerning, use the report option and [contact support](contact)."),
    ],
  }),

  defineArticle({
    slug: "progress-goals-mastery",
    title: "Progress, goals, and mastery",
    summary: "How AIVO tracks goals and mastery so you can see real growth.",
    categoryId: CAT,
    subcategoryId: "lessons",
    audiences: ["parent", "learner", "teacher"],
    productAreas: ["reports", "lessons"],
    tags: ["progress", "goals", "mastery", "growth"],
    related: ["viewing-learner-progress", "understanding-reports", "lesson-recommendations"],
    blocks: [
      p("AIVO frames learning around **goals** and **mastery** rather than scores alone. Mastery reflects durable understanding, demonstrated over time."),
      ul(
        "Goals focus effort on what matters next.",
        "Mastery grows as a learner shows understanding across lessons.",
        "Parents and teachers can review progress in reports.",
      ),
      tip("See [Viewing learner progress](article:viewing-learner-progress) and [Understanding reports](article:understanding-reports) for the family view."),
    ],
  }),

  defineArticle({
    slug: "accessibility-during-lessons",
    title: "Accessibility during lessons",
    summary: "Accessibility tools available while learning, from read-aloud to switch access.",
    categoryId: CAT,
    subcategoryId: "lessons",
    audiences: ["parent", "learner", "therapist", "public"],
    productAreas: ["accessibility", "lessons"],
    tags: ["accessibility", "read aloud", "captions", "aac", "switch", "during lessons"],
    related: ["manage-accessibility-settings", "aac-support", "switch-and-eye-gaze-access"],
    blocks: [
      p("Accessibility supports work inside lessons, not just in settings. Turn on what helps and it stays on across tutors."),
      ul(
        "Read-aloud and captions.",
        "Reduced motion, high contrast, and large text.",
        "AAC, switch access, and eye-gaze-compatible interactions.",
      ),
      p("Set these up in [Managing accessibility settings](article:manage-accessibility-settings)."),
    ],
  }),

  defineArticle({
    slug: "pausing-and-resuming-a-lesson",
    title: "Pausing and resuming a lesson",
    summary: "How to take a break mid-lesson without losing progress.",
    categoryId: CAT,
    subcategoryId: "lessons",
    audiences: ["parent", "learner"],
    productAreas: ["lessons"],
    tags: ["pause", "resume", "break", "save progress"],
    related: ["start-first-lesson", "lesson-is-difficult"],
    blocks: [
      p("Learners can pause anytime. AIVO saves progress so they can pick up right where they left off."),
      steps(
        { title: "Pause", text: "Use the pause or back control in the lesson — progress is saved automatically." },
        { title: "Resume", text: "Return later and choose **Resume** from the learner's space." },
      ),
      tip("Built-in calm breaks help with focus and regulation; taking one won't lose any work."),
    ],
  }),

  defineArticle({
    slug: "lesson-is-difficult",
    title: "What happens when a lesson is difficult",
    summary: "How AIVO responds when a learner struggles — and how you can help.",
    categoryId: CAT,
    subcategoryId: "lessons",
    audiences: ["parent", "learner"],
    productAreas: ["lessons"],
    tags: ["difficult", "struggling", "too hard", "frustrated", "stuck"],
    related: ["how-lessons-adapt", "pausing-and-resuming-a-lesson", "request-rebaseline"],
    blocks: [
      p("Struggle is part of learning, and AIVO is built to support it gently."),
      ul(
        "Breaks problems into smaller steps and offers hints.",
        "Switches to a different explanation or representation.",
        "Slows down, encourages, and suggests a break if frustration rises.",
      ),
      tip("If lessons feel consistently too hard or too easy, you can request a rebaseline — see [Requesting a rebaseline](article:request-rebaseline)."),
    ],
  }),

  defineArticle({
    slug: "how-aivo-uses-learner-interests",
    title: "How AIVO uses learner interests",
    summary: "Why interests matter and how they make lessons more engaging.",
    categoryId: CAT,
    subcategoryId: "adaptivity",
    audiences: ["parent", "learner"],
    productAreas: ["lessons", "virtual-brain"],
    tags: ["interests", "engagement", "motivation", "special interest"],
    related: ["complete-parent-assessment", "how-lessons-adapt"],
    blocks: [
      p("Interests are powerful motivators. AIVO weaves a learner's interests into examples and lesson framing so ideas click and attention holds."),
      ul(
        "Interests come from the parent assessment and what AIVO observes during lessons.",
        "Tutors use them to make abstract ideas concrete and engaging.",
        "You can update interests anytime from the learner profile.",
      ),
    ],
  }),

  defineArticle({
    slug: "free-plan-usage-limits",
    title: "Usage and weekly limits",
    summary: "How usage works on AIVO and what to do when you reach a limit.",
    categoryId: CAT,
    subcategoryId: "access",
    audiences: ["parent", "learner"],
    productAreas: ["tutors", "billing"],
    tags: ["usage", "limit", "weekly limit", "usage limit", "trial"],
    related: ["plans-and-entitlements", "usage-limit-reached", "request-an-upgrade"],
    blocks: [
      p("Access to tutors and lessons depends on your plan and its status. The **Free** plan includes a weekly usage allowance; **Pro** and **Premium** lift that, and **Premium** (and Enterprise) unlock all 14 tutors. See [plans and what's included](article:plans-and-entitlements)."),
      note("On a paid plan, access should match your plan. If a tutor you expect is locked, check your billing status — see [Billing status mismatch](article:billing-status-mismatch)."),
      p("If you hit a limit or see a tutor you can't open, see [Usage limit reached](article:usage-limit-reached) and [Why is a tutor locked?](article:locked-tutors-and-subjects)."),
    ],
  }),

  defineArticle({
    slug: "locked-tutors-and-subjects",
    title: "Why is a tutor locked?",
    summary: "Reasons a tutor or subject might be locked and how to unlock it.",
    categoryId: CAT,
    subcategoryId: "access",
    audiences: ["parent", "learner"],
    productAreas: ["tutors", "billing"],
    tags: ["locked tutor", "locked subject", "why is a tutor locked", "unlock", "access"],
    related: ["plans-and-entitlements", "billing-status-mismatch", "request-an-upgrade"],
    blocks: [
      p("A tutor can appear locked for a few reasons — most often your plan or your billing status."),
      h2("Common reasons"),
      ul(
        "**Your plan doesn't include this tutor** — Free and Pro include a subset; **Premium** unlocks all 14 tutors. See [plans and what's included](article:plans-and-entitlements) and [request an upgrade](article:request-an-upgrade).",
        "**Subscription inactive, past due, or trial ended** — restore access by updating billing. See [Failed payments](article:failed-payments) and [Billing status mismatch](article:billing-status-mismatch).",
        "**Signed in to the wrong account or role** — confirm you're on the right learner/role. See [Switching between roles](article:switching-between-roles).",
        "**School-provisioned access changed** — your school or district controls provisioning; contact your admin.",
      ),
      tip("If billing looks correct but a tutor is still locked, [contact support](contact) with the learner name and the tutor you're trying to open."),
    ],
  }),

  defineArticle({
    slug: "ask-a-parent-to-upgrade",
    title: "Asking a parent to upgrade",
    summary: "For learners: how to let a parent know you'd like more access.",
    categoryId: CAT,
    subcategoryId: "access",
    audiences: ["learner"],
    productAreas: ["billing"],
    tags: ["upgrade", "ask parent", "request access", "more lessons"],
    related: ["request-an-upgrade", "locked-tutors-and-subjects"],
    blocks: [
      p("Learners can't change billing themselves — a parent or guardian manages the subscription. If you'd like more access, you can send your parent a request."),
      steps(
        { title: "Open the locked tutor or limit message", text: "Choose **Ask a parent**." },
        { title: "Send the request", text: "AIVO notifies your parent so they can decide. They'll see what you'd like to unlock." },
      ),
      note("Parents: see [Requesting an upgrade](article:request-an-upgrade) to make the change."),
    ],
  }),
];
