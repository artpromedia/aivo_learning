import { defineArticle } from "../define";
import { h2, p, ul, ol, steps, note, tip, warn, privacy, table } from "../blocks";

const CAT = "families-care-teams";

export const familiesArticles = [
  defineArticle({
    slug: "parent-dashboard",
    title: "The parent dashboard",
    summary: "Your home base for learners, progress, invitations, consent, and billing.",
    categoryId: CAT,
    subcategoryId: "dashboard",
    audiences: ["parent"],
    productAreas: ["family", "reports"],
    tags: ["parent dashboard", "dashboard", "home", "overview"],
    related: ["managing-multiple-learners", "viewing-learner-progress", "invite-your-care-team"],
    blocks: [
      p("The parent dashboard is where you manage everything for your family."),
      ul(
        "Switch between learners and see progress at a glance.",
        "Invite and manage your care team.",
        "Manage consent and accessibility preferences.",
        "Handle billing and your subscription.",
      ),
      tip("New here? Start with [Adding a learner](article:add-a-learner) and [Inviting your care team](article:invite-your-care-team)."),
    ],
  }),

  defineArticle({
    slug: "managing-multiple-learners",
    title: "Managing multiple learners",
    summary: "Add, switch between, and organize several children on one account.",
    categoryId: CAT,
    subcategoryId: "dashboard",
    audiences: ["parent"],
    productAreas: ["family"],
    tags: ["multiple learners", "siblings", "switch learner", "more than one child"],
    related: ["add-a-learner", "parent-dashboard", "family-account-ownership"],
    blocks: [
      p("One parent account can manage all of your children. Each learner has their own profile, Virtual Brain, and progress."),
      steps(
        { title: "Add each learner", text: "Use **Add learner** for each child — see [Adding a learner](article:add-a-learner)." },
        { title: "Switch between them", text: "Use the learner switcher on the dashboard to move between children." },
      ),
      note("Each learner has their own plan, and you can mix plans across children. See [Per-learner subscriptions](article:per-learner-subscriptions)."),
    ],
  }),

  defineArticle({
    slug: "invite-your-care-team",
    title: "Inviting a teacher, therapist, or caregiver",
    summary: "Invite the people who support your learner and give each the right access.",
    categoryId: CAT,
    subcategoryId: "invitations",
    audiences: ["parent"],
    productAreas: ["invitations", "rbac", "care-team"],
    tags: ["invite", "invite teacher", "invite therapist", "invite caregiver", "care team", "how do i invite a teacher therapist or caregiver"],
    related: ["caregiver-permissions", "therapist-permissions", "managing-pending-invitations", "parent-controlled-rbac"],
    blocks: [
      p("As the account owner, you decide who supports your learner and what each person can see and do. Invitations are scoped by **role**."),
      steps(
        { title: "Open your care team", text: "From the dashboard, go to the learner's **Care team** and choose **Invite**." },
        { title: "Pick a role", text: "Choose teacher, therapist, or caregiver. Each role has a different default set of permissions." },
        { title: "Enter their email", text: "Send the invitation to the email they'll use to sign in." },
        { title: "Set access", text: "Confirm which learner(s) they can support and adjust permissions if needed." },
      ),
      table(
        ["Role", "Typically can", "Cannot"],
        [
          ["Teacher", "View assigned learner progress, create assignments, message you", "Manage billing or your account"],
          ["Therapist", "Add goals/notes, recommend accommodations, message you", "Manage billing or unrelated learners"],
          ["Caregiver", "View progress, support routines, message authorized members", "Manage billing, consent, or the care team"],
        ],
      ),
      privacy("You can change or revoke access at any time. Revoking is immediate — see [Resending and revoking invitations](article:resending-and-revoking-invitations)."),
    ],
  }),

  defineArticle({
    slug: "caregiver-permissions",
    title: "Caregiver permissions",
    summary: "What caregivers can and can't do, and how to adjust their access.",
    categoryId: CAT,
    subcategoryId: "permissions",
    audiences: ["parent", "caregiver"],
    productAreas: ["rbac", "care-team"],
    tags: ["caregiver", "permissions", "access", "caregiver access"],
    related: ["invite-your-care-team", "parent-controlled-rbac", "what-caregivers-cannot-manage"],
    blocks: [
      p("Caregivers (for example, a grandparent, nanny, or family friend) help with day-to-day learning. Their access is intentionally limited and fully controlled by you."),
      ul(
        "Can view assigned learner progress and support routines and homework.",
        "Can message authorized care-team members.",
        "Cannot manage billing, consent, or the care team.",
      ),
      note("See the caregiver's own guide in the [Caregivers](category:caregivers) section."),
    ],
  }),

  defineArticle({
    slug: "therapist-permissions",
    title: "Therapist permissions",
    summary: "What parent-invited therapists can do and how their access is scoped.",
    categoryId: CAT,
    subcategoryId: "permissions",
    audiences: ["parent", "therapist"],
    productAreas: ["rbac", "care-team", "iep"],
    tags: ["therapist", "permissions", "access", "therapist access"],
    related: ["invite-your-care-team", "parent-controlled-rbac", "upload-iep-or-support-document"],
    blocks: [
      p("Therapists you invite can support your learner's development with goals, notes, and recommended accommodations — scoped to the learner(s) you authorize."),
      ul(
        "Can add goals and progress notes and recommend accommodations.",
        "Can communicate with you (and, if you allow, teachers).",
        "Cannot manage billing or access learners they weren't granted.",
      ),
      privacy("Therapist access granted by you is separate from any district-assigned caseload. You can revoke parent-granted access at any time."),
    ],
  }),

  defineArticle({
    slug: "managing-pending-invitations",
    title: "Managing pending invitations",
    summary: "See who hasn't accepted yet and take action.",
    categoryId: CAT,
    subcategoryId: "invitations",
    audiences: ["parent"],
    productAreas: ["invitations", "care-team"],
    tags: ["pending invitations", "invitations", "not accepted", "manage invites"],
    related: ["resending-and-revoking-invitations", "invitation-problems"],
    blocks: [
      p("Pending invitations are those you've sent that haven't been accepted yet."),
      ul(
        "View pending invitations in the learner's **Care team**.",
        "Resend if it expired or went to spam.",
        "Revoke if you no longer want to invite that person.",
      ),
      tip("Invitations are tied to the invited email address. If you used the wrong address, revoke and re-invite the correct one."),
    ],
  }),

  defineArticle({
    slug: "resending-and-revoking-invitations",
    title: "Resending and revoking invitations",
    summary: "Resend an invitation that expired, or revoke access you no longer want.",
    categoryId: CAT,
    subcategoryId: "invitations",
    audiences: ["parent"],
    productAreas: ["invitations", "rbac"],
    tags: ["resend invitation", "revoke", "remove access", "cancel invite"],
    related: ["managing-pending-invitations", "invite-your-care-team", "parent-controlled-rbac"],
    blocks: [
      steps(
        { title: "Open the care team", text: "Go to the learner's **Care team**." },
        { title: "Resend", text: "For a pending invite, choose **Resend** to send a fresh link." },
        { title: "Revoke", text: "For a pending or accepted member, choose **Revoke** to remove access immediately." },
      ),
      warn("Revoking access takes effect right away. The person can no longer view the learner or communicate through AIVO."),
    ],
  }),

  defineArticle({
    slug: "parent-controlled-rbac",
    title: "Parent-controlled access (RBAC)",
    summary: "How role-based access control puts you in charge of who sees what.",
    categoryId: CAT,
    subcategoryId: "permissions",
    audiences: ["parent"],
    productAreas: ["rbac", "privacy"],
    tags: ["rbac", "roles", "access control", "permissions", "parent controlled"],
    related: ["invite-your-care-team", "caregiver-permissions", "therapist-permissions", "role-based-access-control"],
    blocks: [
      p("AIVO uses **role-based access control (RBAC)**: each person you invite has a role, and the role determines what they can see and do. You own the account and control every grant."),
      ul(
        "Grant access per learner, not just per account.",
        "Each role has sensible default permissions you can review.",
        "Change or revoke access at any time — changes are immediate.",
      ),
      privacy("No one sees your learner's data unless you grant it. For the privacy view of RBAC, see [Role-based access control](article:role-based-access-control)."),
    ],
  }),

  defineArticle({
    slug: "viewing-learner-progress",
    title: "Viewing learner progress",
    summary: "Where to see how your learner is doing and what the indicators mean.",
    categoryId: CAT,
    subcategoryId: "progress",
    audiences: ["parent", "caregiver"],
    productAreas: ["reports"],
    tags: ["progress", "view progress", "how is my child doing", "dashboard"],
    related: ["understanding-reports", "progress-goals-mastery"],
    blocks: [
      p("Track progress from the dashboard — by learner, subject, and goal."),
      ul(
        "See recent activity and time spent learning.",
        "Follow goals and mastery over time.",
        "Spot where your learner is thriving or needs support.",
      ),
      p("For how to read the details, see [Understanding reports](article:understanding-reports)."),
    ],
  }),

  defineArticle({
    slug: "understanding-reports",
    title: "Understanding reports",
    summary: "How to read AIVO reports and what mastery and goal indicators mean.",
    categoryId: CAT,
    subcategoryId: "progress",
    audiences: ["parent", "teacher", "caregiver"],
    productAreas: ["reports"],
    tags: ["reports", "understand reports", "mastery", "goals", "progress report"],
    related: ["viewing-learner-progress", "progress-goals-mastery"],
    blocks: [
      p("Reports turn day-to-day learning into a clear picture of growth, framed around goals and mastery rather than scores alone."),
      ul(
        "**Goals** — what your learner is working toward now.",
        "**Mastery** — durable understanding shown across lessons.",
        "**Engagement** — activity and consistency over time.",
      ),
      tip("Use reports in conversations with teachers and therapists — they can see the same progress for learners you've granted access to."),
    ],
  }),

  defineArticle({
    slug: "messaging-teachers-and-therapists",
    title: "Messaging teachers and therapists",
    summary: "Communicate with your care team inside AIVO.",
    categoryId: CAT,
    subcategoryId: "progress",
    audiences: ["parent"],
    productAreas: ["care-team"],
    tags: ["messaging", "message teacher", "message therapist", "communication"],
    related: ["invite-your-care-team", "manage-consent"],
    blocks: [
      p("Stay in touch with the people supporting your learner without leaving AIVO."),
      ul(
        "Message teachers and therapists you've connected with.",
        "Keep communication tied to the relevant learner.",
        "Messaging respects the access you've granted.",
      ),
      privacy("Keep sensitive details to what's necessary. Messages are part of the learner's record where applicable."),
    ],
  }),

  defineArticle({
    slug: "manage-consent",
    title: "Managing consent",
    summary: "Review and update the consents that govern data use and care-team access.",
    categoryId: CAT,
    subcategoryId: "progress",
    audiences: ["parent"],
    productAreas: ["privacy", "rbac"],
    tags: ["consent", "manage consent", "permissions", "data use"],
    related: ["parent-and-school-consent", "what-data-aivo-collects", "data-exports"],
    blocks: [
      p("Consent puts you in control of how your learner's data is used and who can access it."),
      ul(
        "Review current consents from the dashboard.",
        "Update or withdraw consent at any time.",
        "Withdrawing a consent may change available features for that learner.",
      ),
      p("For the bigger picture, see [Parent and school consent](article:parent-and-school-consent)."),
    ],
  }),

  defineArticle({
    slug: "manage-accessibility-preferences",
    title: "Managing accessibility preferences",
    summary: "Set accessibility preferences for your learner from the family side.",
    categoryId: CAT,
    subcategoryId: "progress",
    audiences: ["parent"],
    productAreas: ["accessibility"],
    tags: ["accessibility preferences", "settings", "accommodations"],
    related: ["manage-accessibility-settings", "accessibility-during-lessons"],
    blocks: [
      p("You can set accessibility preferences for each learner so supports are on by default."),
      p("For the full list of options and how to turn them on, see [Managing accessibility settings](article:manage-accessibility-settings)."),
    ],
  }),

  defineArticle({
    slug: "upload-iep-or-support-document",
    title: "Uploading an IEP or support document",
    summary: "Share an IEP or support plan so the right people can use it.",
    categoryId: CAT,
    subcategoryId: "progress",
    audiences: ["parent"],
    productAreas: ["iep", "privacy"],
    tags: ["iep", "upload iep", "support document", "504", "accommodations"],
    related: ["manage-consent", "therapist-permissions", "iep-and-intervention-oversight"],
    blocks: [
      p("You can upload an IEP or support document and control who on your care team can see it."),
      steps(
        { title: "Open the learner's documents", text: "From the learner profile, choose **Documents** and **Upload**." },
        { title: "Set who can view it", text: "Grant access to specific care-team members only." },
      ),
      privacy("Documents may contain sensitive information. Share them only with people who need them, and remove access when it's no longer needed. You can delete uploads at any time."),
    ],
  }),

  defineArticle({
    slug: "request-rebaseline",
    title: "Requesting or managing a rebaseline",
    summary: "When and how to recalibrate a learner's baseline.",
    categoryId: CAT,
    subcategoryId: "progress",
    audiences: ["parent"],
    productAreas: ["assessments", "virtual-brain"],
    tags: ["rebaseline", "recalibrate", "baseline", "reset level"],
    related: ["prepare-for-learner-baseline", "lesson-is-difficult"],
    blocks: [
      p("A **rebaseline** recalibrates the Virtual Brain — useful after big growth, a long break, or if lessons feel consistently mismatched."),
      steps(
        { title: "Open the learner profile", text: "Choose **Rebaseline**." },
        { title: "Run a short activity", text: "Like the first baseline, it's brief and friendly — not a test." },
      ),
      note("Lessons keep adjusting between baselines, and AIVO recommends a periodic rebaseline automatically — you can also start one anytime you need a reset."),
    ],
  }),

  defineArticle({
    slug: "family-account-ownership",
    title: "Family account ownership",
    summary: "Who owns the account, what ownership means, and how it relates to access.",
    categoryId: CAT,
    subcategoryId: "permissions",
    audiences: ["parent"],
    productAreas: ["accounts", "rbac"],
    tags: ["ownership", "account owner", "family account", "billing owner"],
    related: ["parent-versus-caregiver-access", "parent-controlled-rbac", "managing-multiple-learners"],
    blocks: [
      p("The parent or guardian who creates the account is the **owner**. Ownership carries the most responsibility and control."),
      ul(
        "Owns billing and the subscription.",
        "Controls consent and the care team.",
        "Can add learners and grant or revoke access.",
      ),
      note("Caregivers and other roles never have owner-level control — see [Parent versus caregiver access](article:parent-versus-caregiver-access)."),
    ],
  }),

  defineArticle({
    slug: "parent-versus-caregiver-access",
    title: "Parent versus caregiver access",
    summary: "The key differences between the account owner and a caregiver.",
    categoryId: CAT,
    subcategoryId: "permissions",
    audiences: ["parent", "caregiver"],
    productAreas: ["rbac"],
    tags: ["parent vs caregiver", "access", "difference", "permissions"],
    related: ["family-account-ownership", "caregiver-permissions", "what-caregivers-cannot-manage"],
    blocks: [
      table(
        ["Capability", "Parent (owner)", "Caregiver"],
        [
          ["View learner progress", "Yes", "Yes (if granted)"],
          ["Support routines & homework", "Yes", "Yes"],
          ["Manage billing", "Yes", "No"],
          ["Manage consent", "Yes", "No"],
          ["Manage the care team", "Yes", "No"],
        ],
      ),
      p("For the caregiver's perspective, see [What caregivers cannot manage](article:what-caregivers-cannot-manage)."),
    ],
  }),
];
