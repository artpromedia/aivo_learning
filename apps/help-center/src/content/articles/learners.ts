import { defineArticle } from "../define";
import { h2, p, ul, ol, steps, note, tip } from "../blocks";

const CAT = "learner-experience";

export const learnersArticles = [
  defineArticle({
    slug: "my-lessons-and-tutors",
    title: "Your lessons and tutors",
    summary: "For learners: how lessons work and how to get the most from your tutors.",
    categoryId: CAT,
    subcategoryId: "learning",
    audiences: ["learner"],
    productAreas: ["lessons", "tutors"],
    tags: ["lessons", "tutors", "learner", "how lessons work", "my lessons"],
    related: ["tutor-chat", "lesson-recommendations", "pausing-and-resuming-a-lesson"],
    blocks: [
      p("Your tutors are here to help you learn at your own pace. Lessons are short and adjust to you — there's no need to rush or worry about mistakes."),
      ul(
        "Pick a recommended lesson, or choose your own.",
        "Ask your tutor for a hint or another explanation anytime — see [Tutor chat](article:tutor-chat).",
        "Take a break whenever you need — your work is saved. See [Pausing and resuming a lesson](article:pausing-and-resuming-a-lesson).",
      ),
      tip("Stuck on something? Tell your tutor 'explain it a different way' — it'll try a new approach."),
    ],
  }),

  defineArticle({
    slug: "accessibility-tools-for-learners",
    title: "Accessibility tools for learners",
    summary: "For learners: turn on supports that make learning easier for you.",
    categoryId: CAT,
    subcategoryId: "tools",
    audiences: ["learner"],
    productAreas: ["accessibility"],
    tags: ["accessibility", "read aloud", "captions", "tools", "supports", "learner"],
    related: ["manage-accessibility-settings", "read-aloud", "accessibility-during-lessons"],
    blocks: [
      p("AIVO has tools that can read text aloud, show captions, make text bigger, reduce motion, and more. Use whatever helps you."),
      p("Turn them on in [Managing accessibility settings](article:manage-accessibility-settings). They stay on during lessons — see [Accessibility during lessons](article:accessibility-during-lessons)."),
    ],
  }),

  defineArticle({
    slug: "what-to-do-at-a-usage-limit",
    title: "What to do at a usage limit",
    summary: "For learners: what it means when you hit a limit, and your options.",
    categoryId: CAT,
    subcategoryId: "learning",
    audiences: ["learner"],
    productAreas: ["billing", "tutors"],
    tags: ["usage limit", "limit", "can't continue", "locked", "learner"],
    related: ["usage-limit-reached", "ask-a-parent-to-upgrade", "locked-tutors-and-subjects"],
    blocks: [
      p("If you reach a limit or see a locked tutor, it usually means a parent needs to update your subscription."),
      ul(
        "You can send your parent a request — see [Asking a parent to upgrade](article:ask-a-parent-to-upgrade).",
        "Learn more in [Usage limit reached](article:usage-limit-reached).",
      ),
    ],
  }),

  defineArticle({
    slug: "getting-help-as-a-learner",
    title: "Getting help as a learner",
    summary: "For learners: where to go when something isn't working.",
    categoryId: CAT,
    subcategoryId: "learning",
    audiences: ["learner"],
    productAreas: ["support", "troubleshooting"],
    tags: ["help", "support", "problem", "learner", "stuck"],
    related: ["lessons-not-loading", "audio-or-microphone-problems", "tutor-chat"],
    blocks: [
      p("If a lesson won't load or sound isn't working, a grown-up can help you fix it fast."),
      ul(
        "Lesson won't open? See [Lessons not loading](article:lessons-not-loading).",
        "No sound? See [Audio or microphone problems](article:audio-or-microphone-problems).",
        "Have a question about the lesson? Just ask your tutor — see [Tutor chat](article:tutor-chat).",
      ),
    ],
  }),
];
