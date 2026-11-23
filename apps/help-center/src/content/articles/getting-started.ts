import { defineArticle } from "../define";
import { h2, p, ul, ol, steps, note, tip, warn, privacy, table } from "../blocks";

const CAT = "getting-started";

export const gettingStartedArticles = [
  defineArticle({
    slug: "create-an-aivo-account",
    title: "Creating an Aivo account",
    summary: "Create a parent account in a few minutes, then add your first learner.",
    categoryId: CAT,
    subcategoryId: "accounts",
    audiences: ["parent", "public"],
    productAreas: ["onboarding", "accounts"],
    tags: ["sign up", "account", "register", "create account", "get started"],
    related: ["add-a-learner", "choosing-a-plan", "accepting-an-invitation"],
    blocks: [
      p("Aivo accounts are created by a **parent or guardian**, who owns the family account and invites everyone else (teachers, therapists, caregivers). If your school or district invited you, follow [Accepting an invitation](article:accepting-an-invitation) instead."),
      h2("Create your account"),
      steps(
        { title: "Go to sign-up", text: "Open the Aivo app and choose **Create account**." },
        { title: "Enter your details", text: "Provide your name, email, and a strong password. You can also continue with a supported single sign-on provider." },
        { title: "Verify your email", text: "Open the verification email and select the confirmation link. Check spam if it does not arrive within a few minutes." },
        { title: "Add your first learner", text: "Follow the prompts to add a learner — see [Adding a learner](article:add-a-learner)." },
      ),
      note("One parent account can manage multiple learners and your whole care team. You do not need separate logins per child."),
      h2("What you'll set up next"),
      ul(
        "Your learning context — school, homeschool, or hybrid.",
        "A short **parent assessment** about your learner.",
        "The learner's first **baseline**, which personalizes their Virtual Brain.",
      ),
      tip("Use an email you check regularly — invitations, progress summaries, and security notices are sent there."),
    ],
  }),

  defineArticle({
    slug: "choosing-a-plan",
    title: "Choosing a plan",
    summary: "Compare Aivo Free, Pro, Premium, and Enterprise and pick what fits your family.",
    categoryId: CAT,
    subcategoryId: "accounts",
    audiences: ["parent", "public"],
    productAreas: ["onboarding", "billing"],
    tags: ["plan", "pricing", "free", "pro", "premium", "enterprise", "subscription"],
    related: ["plans-and-entitlements", "start-checkout", "trial-policy"],
    blocks: [
      p("Aivo has four plans. You can start free with no card, or eligible households can try Aivo Pro or Aivo Premium free for 30 days for one learner with no card required (returns to Free after 30 days unless you subscribe separately)."),
      h2("Which plan is right for me?"),
      ul(
        "**Aivo Free** — start at no cost with a weekly usage allowance and a starter set of tutors.",
        "**Aivo Pro** — more usage and your choice of additional subjects.",
        "**Aivo Premium** — all 14 tutors and every subject.",
        "**Aivo Enterprise** — for schools and districts; learners are sponsored and provisioned by admins.",
      ),
      p("For the full breakdown — trials, what's included, and current prices — see [plans and what's included](article:plans-and-entitlements) and the [pricing page](pricing)."),
      note("If your child's school already uses Aivo, you may be invited at no cost to you — you don't need your own paid plan. See [Accepting an invitation](article:accepting-an-invitation)."),
    ],
  }),

  defineArticle({
    slug: "add-a-learner",
    title: "Adding a learner",
    summary: "Add a child to your account and choose their learning context so Aivo can personalize.",
    categoryId: CAT,
    subcategoryId: "setup",
    audiences: ["parent"],
    productAreas: ["onboarding", "family"],
    tags: ["add learner", "add child", "add a learner", "new learner", "profile"],
    related: ["choosing-school-homeschool-hybrid", "complete-parent-assessment", "managing-multiple-learners"],
    blocks: [
      p("A **learner** is the child who uses Aivo. You can add several learners to one parent account, each with their own profile, Virtual Brain, and progress."),
      h2("Add a learner"),
      steps(
        { title: "Open your dashboard", text: "From the parent dashboard, select **Add learner**." },
        { title: "Enter basic details", text: "Add the learner's first name and grade/age. Aivo uses age and grade only to set a starting point — lessons adapt from there." },
        { title: "Choose a learning context", text: "Pick school, homeschool, or hybrid — see [Choosing school, homeschool, or hybrid](article:choosing-school-homeschool-hybrid)." },
        { title: "Continue to the assessment", text: "Complete the short parent assessment so the first lessons fit your learner." },
      ),
      privacy("Only add information you're comfortable sharing. You control who on your care team can see each learner, and you can export or delete a learner's data at any time."),
      tip("Adding more than one child? You can switch between learners from the dashboard at any time — see [Managing multiple learners](article:managing-multiple-learners)."),
    ],
  }),

  defineArticle({
    slug: "choosing-school-homeschool-hybrid",
    title: "Choosing school, homeschool, or hybrid learning context",
    summary: "Your learning context shapes pacing, curriculum alignment, and term/holiday learning.",
    categoryId: CAT,
    subcategoryId: "setup",
    audiences: ["parent"],
    productAreas: ["onboarding", "lessons"],
    tags: ["school", "homeschool", "hybrid", "context", "learning context"],
    related: ["add-a-learner", "school-term-and-holiday-learning", "homeschool-learning-paths"],
    blocks: [
      p("Your learner's **context** tells Aivo how to pace learning and align to a curriculum."),
      table(
        ["Context", "Best for", "What changes"],
        [
          ["School", "Children attending a school", "Aligns to school-term pacing; supports holiday and summer-bridge preparation."],
          ["Homeschool", "Families directing learning at home", "Flexible, goal-driven learning paths you can shape."],
          ["Hybrid", "A mix of both", "Blends term alignment with flexible at-home paths."],
        ],
      ),
      note("You can change context later from the learner's profile if your situation changes."),
    ],
  }),

  defineArticle({
    slug: "complete-parent-assessment",
    title: "Completing the parent assessment",
    summary: "A short questionnaire that helps Aivo understand your learner before lessons begin.",
    categoryId: CAT,
    subcategoryId: "setup",
    audiences: ["parent"],
    productAreas: ["onboarding", "assessments"],
    tags: ["parent assessment", "questionnaire", "assessment", "intake"],
    related: ["prepare-for-learner-baseline", "understanding-learner-profile", "request-rebaseline"],
    blocks: [
      p("The **parent assessment** is a short, plain-language questionnaire. Your answers give Aivo a respectful starting picture of your learner — their strengths, interests, and any supports they use — so the first lessons feel right."),
      h2("What it asks"),
      ul(
        "Interests and motivators (used to make lessons engaging).",
        "Communication and accessibility preferences.",
        "Any supports or accommodations your learner already uses.",
      ),
      steps(
        { title: "Start the assessment", text: "From the learner's setup, choose **Start parent assessment**." },
        { title: "Answer at your pace", text: "There are no wrong answers. Skip anything you're unsure about — you can update it later." },
        { title: "Save and continue", text: "Your answers feed into the learner baseline." },
      ),
      privacy("Sensitive details are optional. Share only what helps Aivo support your child; you can edit or remove answers anytime."),
      tip("Not sure about a question? Answer your best guess — Aivo keeps adjusting as your learner works, so nothing here is locked in."),
    ],
  }),

  defineArticle({
    slug: "prepare-for-learner-baseline",
    title: "Preparing for the learner baseline",
    summary: "What the baseline is, how to set up for it, and what to expect.",
    categoryId: CAT,
    subcategoryId: "setup",
    audiences: ["parent", "learner"],
    productAreas: ["onboarding", "assessments", "virtual-brain"],
    tags: ["baseline", "first assessment", "calibrate", "prepare"],
    related: ["complete-parent-assessment", "understanding-learner-profile", "start-first-lesson"],
    blocks: [
      p("The **baseline** is the learner's first short, friendly activity with Aivo. It calibrates the Virtual Brain so lessons start at the right level — it is not a test, and there's no pass or fail."),
      h2("Set up for a calm baseline"),
      ul(
        "Pick a quiet time when your learner is relaxed.",
        "Use headphones if audio helps focus.",
        "Turn on any accessibility tools first — see [Managing accessibility settings](article:manage-accessibility-settings).",
      ),
      note("The baseline usually takes only a few minutes. Your learner can pause and come back — progress is saved."),
      warn("If the baseline feels too hard or too easy, that's okay — Aivo keeps adapting. You can also request a rebaseline later. See [Requesting a rebaseline](article:request-rebaseline)."),
    ],
  }),

  defineArticle({
    slug: "understanding-learner-profile",
    title: "Understanding the learner profile",
    summary: "How to read your learner's profile: strengths, goals, interests, and the Virtual Brain.",
    categoryId: CAT,
    subcategoryId: "setup",
    audiences: ["parent"],
    productAreas: ["virtual-brain", "reports"],
    tags: ["learner profile", "profile", "virtual brain", "strengths", "goals"],
    related: ["how-the-virtual-brain-works", "viewing-learner-progress", "understanding-reports"],
    blocks: [
      p("The learner profile is your at-a-glance view of how Aivo understands and supports your child."),
      h2("What's in the profile"),
      ul(
        "**Strengths and interests** — what motivates your learner and where they shine.",
        "**Goals and mastery** — current focus areas and progress toward them.",
        "**Supports** — accessibility preferences and any accommodations.",
        "**Virtual Brain** — the evolving model that personalizes lessons; see [How the Virtual Brain works](article:how-the-virtual-brain-works).",
      ),
      tip("Profiles update as your learner works. Check back to see how interests and goals evolve."),
    ],
  }),

  defineArticle({
    slug: "start-first-lesson",
    title: "Starting the first lesson",
    summary: "Launch your learner's first lesson and know what to expect.",
    categoryId: CAT,
    subcategoryId: "first-lesson",
    audiences: ["parent", "learner"],
    productAreas: ["lessons"],
    tags: ["first lesson", "start lesson", "begin", "lesson"],
    related: ["how-lessons-adapt", "pausing-and-resuming-a-lesson", "lesson-is-difficult"],
    blocks: [
      p("Once the baseline is done, your learner is ready for their first lesson."),
      steps(
        { title: "Open the learner's space", text: "Sign in as the learner (or switch to the learner from your dashboard)." },
        { title: "Choose a recommended lesson", text: "Aivo suggests a starting lesson based on the baseline and interests." },
        { title: "Work through it together", text: "Early on, sitting alongside your learner helps. Lessons are short and adaptive." },
      ),
      note("Lessons adapt as your learner answers. If something is too hard, Aivo softens the next steps and offers support — see [What happens when a lesson is difficult](article:lesson-is-difficult)."),
    ],
  }),

  defineArticle({
    slug: "using-aivo-web-mobile-tablet",
    title: "Using Aivo on web, mobile, and tablet",
    summary: "Where Aivo runs and how your account stays in sync across devices.",
    categoryId: CAT,
    subcategoryId: "devices",
    audiences: ["parent", "learner", "public"],
    productAreas: ["mobile", "accounts"],
    tags: ["devices", "web", "mobile", "tablet", "ipad", "android", "sync"],
    related: ["install-on-mobile-tablet", "mobile-sync-issues", "signing-in-and-out"],
    blocks: [
      p("Aivo works in a web browser and on mobile and tablet apps. Your account, learners, and progress sync across devices when you're signed in."),
      ul(
        "**Web** — sign in from a supported browser; no install needed.",
        "**Mobile & tablet** — install the Aivo app for a touch-optimized experience and accessibility features.",
      ),
      tip("Tablets are great for learners — larger touch targets and full support for read-aloud and AAC. See [Mobile & Tablet](category:mobile-tablet)."),
    ],
  }),

  defineArticle({
    slug: "signing-in-and-out",
    title: "Signing in and signing out",
    summary: "How to sign in, switch learners, and sign out safely on shared devices.",
    categoryId: CAT,
    subcategoryId: "accounts",
    audiences: ["parent", "learner", "public"],
    productAreas: ["accounts"],
    tags: ["sign in", "sign out", "log in", "log out", "logout", "login"],
    related: ["reset-a-password", "switching-between-roles", "clear-stale-sessions"],
    blocks: [
      steps(
        { title: "Sign in", text: "Open Aivo and enter your email and password, or use single sign-on if your organization provides it." },
        { title: "Switch learner or role", text: "Use the account menu to switch between learners or roles — see [Switching between roles](article:switching-between-roles)." },
        { title: "Sign out", text: "Open the account menu and choose **Sign out**, especially on shared or public devices." },
      ),
      warn("On a shared device, always sign out when you're done. If you suspect someone else has access, see [Clearing stale sessions safely](article:clear-stale-sessions)."),
    ],
  }),

  defineArticle({
    slug: "reset-a-password",
    title: "Resetting a password",
    summary: "Reset a forgotten password and get back into your account quickly.",
    categoryId: CAT,
    subcategoryId: "accounts",
    audiences: ["parent", "teacher", "therapist", "caregiver", "public"],
    productAreas: ["accounts", "security"],
    tags: ["reset password", "forgot password", "password", "can't log in", "locked out"],
    related: ["signing-in-and-out", "login-problems", "keep-your-account-secure"],
    blocks: [
      steps(
        { title: "Choose 'Forgot password'", text: "On the sign-in screen, select **Forgot password?**" },
        { title: "Enter your email", text: "Use the email on your account. We'll send a reset link if a matching account exists." },
        { title: "Open the reset link", text: "Follow the link and choose a new, strong password. The link expires after a short time for security." },
        { title: "Sign in", text: "Use your new password to sign in." },
      ),
      note("Using single sign-on (SSO) through a school or district? Reset your password with your organization's identity provider, not here. See [SSO sign-in problems](article:sso-failure)."),
      tip("No email arriving? Check spam, confirm you used the right address, then see [Login problems](article:login-problems)."),
    ],
  }),

  defineArticle({
    slug: "accepting-an-invitation",
    title: "Accepting an invitation",
    summary: "Join a learner's care team or an organization from an email invitation.",
    categoryId: CAT,
    subcategoryId: "devices",
    audiences: ["teacher", "therapist", "caregiver", "parent", "public"],
    productAreas: ["invitations", "accounts", "rbac"],
    tags: ["invitation", "invite", "accept invite", "join", "care team"],
    related: ["invite-your-care-team", "switching-between-roles", "invitation-problems"],
    blocks: [
      p("Invitations connect you to a learner or organization with a specific role and scoped access. The person who invited you controls what you can see and do."),
      steps(
        { title: "Open the invitation email", text: "Find the email from Aivo and select **Accept invitation**." },
        { title: "Sign in or create an account", text: "If you're new, create an account with the invited email address." },
        { title: "Confirm your role", text: "Review the role and the learner(s) you'll support, then accept." },
      ),
      warn("Invitations expire and are tied to the invited email address. If yours expired or went to the wrong address, ask the inviter to resend it — see [Invitation problems](article:invitation-problems)."),
    ],
  }),

  defineArticle({
    slug: "switching-between-roles",
    title: "Switching between roles",
    summary: "If you hold more than one role, switch context without signing out.",
    categoryId: CAT,
    subcategoryId: "accounts",
    audiences: ["teacher", "therapist", "parent", "caregiver"],
    productAreas: ["accounts", "rbac"],
    tags: ["roles", "switch role", "multiple roles", "context", "dual role"],
    related: ["accepting-an-invitation", "incorrect-role", "dual-context-therapist-accounts"],
    blocks: [
      p("Some people hold more than one role — for example, a teacher who is also a parent, or a therapist with both district and parent-granted access. Aivo lets you switch context without a second login."),
      steps(
        { title: "Open the account menu", text: "Select your name or avatar." },
        { title: "Choose a role or learner", text: "Pick the role/learner you want to act as. Your view and permissions update to match." },
      ),
      note("Only see one role? You currently hold a single role. If you expected another, the inviting parent or your organization may still need to grant it."),
    ],
  }),

  defineArticle({
    slug: "troubleshooting-onboarding",
    title: "Troubleshooting onboarding",
    summary: "Fix the most common snags while setting up your account and first learner.",
    categoryId: CAT,
    subcategoryId: "setup",
    audiences: ["parent", "public"],
    productAreas: ["onboarding", "troubleshooting"],
    tags: ["onboarding problems", "setup help", "stuck", "troubleshoot onboarding"],
    related: ["login-problems", "invitation-problems", "request-rebaseline"],
    blocks: [
      h2("Common onboarding issues"),
      ul(
        "**Didn't get the verification email** — check spam, wait a few minutes, then resend from the sign-up screen.",
        "**Baseline won't start** — refresh, check your connection, and confirm audio/mic permissions if the activity uses them.",
        "**Wrong grade or level** — that's fine; Aivo adapts. You can also request a rebaseline.",
        "**Can't add a learner** — make sure your email is verified and you're signed in as the parent account.",
      ),
      tip("Still stuck? [Contact Support](contact) — we usually reply within a few hours."),
    ],
  }),
];
