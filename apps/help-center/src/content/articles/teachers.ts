import { defineArticle } from "../define";
import { h2, p, ul, ol, steps, note, tip, warn, privacy } from "../blocks";

const CAT = "teachers";

export const teachersArticles = [
  defineArticle({
    slug: "district-provisioned-teacher-onboarding",
    title: "District-provisioned teacher onboarding",
    summary: "Getting started when your school or district set up your account.",
    categoryId: CAT,
    subcategoryId: "onboarding",
    audiences: ["teacher"],
    productAreas: ["schools", "accounts"],
    tags: ["teacher onboarding", "district teacher", "provisioned", "school login", "sso"],
    related: ["parent-invited-teacher-onboarding", "teacher-access-boundaries", "viewing-assigned-learners"],
    blocks: [
      p("If your district provisioned you, your account and classes are usually ready when you first sign in — often via single sign-on."),
      steps(
        { title: "Sign in with SSO", text: "Use your organization's sign-in. If it fails, see [SSO failure](article:sso-failure)." },
        { title: "Review your classes", text: "Your assigned classes and learners appear automatically from the roster." },
        { title: "Start supporting learners", text: "See [Viewing assigned learners](article:viewing-assigned-learners)." },
      ),
    ],
  }),

  defineArticle({
    slug: "parent-invited-teacher-onboarding",
    title: "Parent-invited teacher onboarding",
    summary: "Getting started when a parent invited you to support their learner.",
    categoryId: CAT,
    subcategoryId: "onboarding",
    audiences: ["teacher"],
    productAreas: ["invitations", "accounts"],
    tags: ["parent invited", "teacher invite", "onboarding", "accept invitation"],
    related: ["accepting-an-invitation", "teacher-access-boundaries", "viewing-assigned-learners"],
    blocks: [
      p("A parent can invite you directly to support their learner, with access scoped to that learner."),
      steps(
        { title: "Accept the invitation", text: "See [Accepting an invitation](article:accepting-an-invitation)." },
        { title: "Confirm your access", text: "You'll see the learner(s) the parent granted." },
      ),
      note("Parent-granted access is controlled by the parent and may differ from district access — see [Teacher access boundaries](article:teacher-access-boundaries)."),
    ],
  }),

  defineArticle({
    slug: "teacher-access-boundaries",
    title: "Teacher access boundaries",
    summary: "What teachers can and can't see, and how scope is determined.",
    categoryId: CAT,
    subcategoryId: "onboarding",
    audiences: ["teacher"],
    productAreas: ["rbac"],
    tags: ["access", "boundaries", "permissions", "scope", "what teachers can see"],
    related: ["role-based-access-control", "viewing-assigned-learners", "role-and-permission-troubleshooting"],
    blocks: [
      p("Teacher access is scoped to assigned learners and is deny-by-default. You see what you need to teach and support — not unrelated learners or billing."),
      ul(
        "View progress for assigned learners only.",
        "Create assignments and review work within your scope.",
        "No access to family billing or unrelated learners.",
      ),
    ],
  }),

  defineArticle({
    slug: "viewing-assigned-learners",
    title: "Viewing assigned learners",
    summary: "Find the learners you support and open their progress.",
    categoryId: CAT,
    subcategoryId: "classroom",
    audiences: ["teacher"],
    productAreas: ["reports", "schools"],
    tags: ["assigned learners", "my students", "view learners", "class list"],
    related: ["classroom-and-caseload-management", "reviewing-learner-progress", "missing-learner"],
    blocks: [
      p("Your assigned learners appear in your classes and caseload."),
      ul(
        "Open a class to see its learners.",
        "Select a learner to view progress and goals.",
      ),
      tip("A learner missing? See [Missing learner](article:missing-learner)."),
    ],
  }),

  defineArticle({
    slug: "classroom-and-caseload-management",
    title: "Classroom and caseload management",
    summary: "Organize classes and caseloads to keep support focused.",
    categoryId: CAT,
    subcategoryId: "classroom",
    audiences: ["teacher", "sped_lead"],
    productAreas: ["schools", "reports"],
    tags: ["classroom", "caseload", "manage class", "groups", "students"],
    related: ["classroom-setup", "viewing-assigned-learners", "recommendations-and-interventions"],
    blocks: [
      p("Manage your classes and caseload so the right learners and supports are front and center."),
      ul(
        "See classes and the learners in each.",
        "Track caseload progress at a glance.",
        "Coordinate interventions with the care team.",
      ),
      note("Class setup is handled in [Classroom setup](article:classroom-setup)."),
    ],
  }),

  defineArticle({
    slug: "creating-assignments",
    title: "Creating assignments",
    summary: "Assign focused work to learners or a class.",
    categoryId: CAT,
    subcategoryId: "classroom",
    audiences: ["teacher"],
    productAreas: ["lessons", "schools"],
    tags: ["assignments", "create assignment", "assign work", "homework"],
    related: ["reviewing-learner-progress", "classroom-and-caseload-management"],
    blocks: [
      steps(
        { title: "Open a class or learner", text: "Pick who the assignment is for." },
        { title: "Choose content", text: "Select the lesson or focus area to assign." },
        { title: "Assign", text: "Learners see it in their space; you can track completion." },
      ),
    ],
  }),

  defineArticle({
    slug: "reviewing-learner-progress",
    title: "Reviewing learner progress",
    summary: "Read progress and mastery for the learners you support.",
    categoryId: CAT,
    subcategoryId: "classroom",
    audiences: ["teacher"],
    productAreas: ["reports"],
    tags: ["review progress", "progress", "mastery", "student progress"],
    related: ["understanding-reports", "recommendations-and-interventions", "progress-goals-mastery"],
    blocks: [
      p("Teachers see the same goal- and mastery-based progress families do, scoped to assigned learners."),
      p("For how to read it, see [Understanding reports](article:understanding-reports) and [Progress, goals, and mastery](article:progress-goals-mastery)."),
    ],
  }),

  defineArticle({
    slug: "uploading-a-syllabus",
    title: "Uploading a syllabus",
    summary: "Share a syllabus or pacing guide to align AIVO with your class.",
    categoryId: CAT,
    subcategoryId: "classroom",
    audiences: ["teacher"],
    productAreas: ["lessons", "schools"],
    tags: ["syllabus", "pacing guide", "upload syllabus", "align curriculum"],
    related: ["school-calendar-and-pacing-alignment", "how-curriculum-alignment-works"],
    blocks: [
      p("Uploading a syllabus or pacing guide helps AIVO align learning with what you're teaching."),
      steps(
        { title: "Open your class", text: "Go to the class settings." },
        { title: "Upload the syllabus", text: "Add your syllabus or pacing guide." },
      ),
      note("See [School-calendar and pacing alignment](article:school-calendar-and-pacing-alignment)."),
    ],
  }),

  defineArticle({
    slug: "school-calendar-and-pacing-alignment",
    title: "School-calendar and pacing alignment",
    summary: "Keep AIVO in step with your school calendar and pacing.",
    categoryId: CAT,
    subcategoryId: "classroom",
    audiences: ["teacher", "school_admin"],
    productAreas: ["lessons", "schools"],
    tags: ["calendar", "pacing", "alignment", "school term"],
    related: ["uploading-a-syllabus", "school-term-and-holiday-learning"],
    blocks: [
      p("Aligning to your calendar keeps learning paced with class instruction, including breaks."),
      p("See also [School-term, holiday, and summer learning](article:school-term-and-holiday-learning)."),
    ],
  }),

  defineArticle({
    slug: "recommendations-and-interventions",
    title: "Recommendations and interventions",
    summary: "Use AIVO's signals to target support where it's needed.",
    categoryId: CAT,
    subcategoryId: "classroom",
    audiences: ["teacher", "sped_lead"],
    productAreas: ["reports", "iep"],
    tags: ["interventions", "recommendations", "support", "rti", "mtss"],
    related: ["reviewing-learner-progress", "iep-and-intervention-oversight"],
    blocks: [
      p("AIVO surfaces where learners are thriving or struggling so you can target interventions and recommend next steps."),
      note("For special-education oversight, see [IEP and intervention oversight](article:iep-and-intervention-oversight)."),
    ],
  }),

  defineArticle({
    slug: "messaging-parents",
    title: "Messaging parents",
    summary: "Communicate with parents about the learners you support.",
    categoryId: CAT,
    subcategoryId: "comms",
    audiences: ["teacher"],
    productAreas: ["care-team"],
    tags: ["messaging", "message parents", "communication", "contact parent"],
    related: ["messaging-teachers-and-therapists", "inviting-or-connecting-care-team"],
    blocks: [
      p("Keep parents informed through AIVO, tied to the relevant learner and within your access."),
      privacy("Share only what's necessary and appropriate. Messages may be part of the learner record."),
    ],
  }),

  defineArticle({
    slug: "inviting-or-connecting-care-team",
    title: "Inviting or connecting with care-team members",
    summary: "Coordinate with therapists, caregivers, and parents.",
    categoryId: CAT,
    subcategoryId: "comms",
    audiences: ["teacher"],
    productAreas: ["care-team", "rbac"],
    tags: ["care team", "connect", "coordinate", "therapist", "caregiver"],
    related: ["messaging-parents", "teacher-access-boundaries"],
    blocks: [
      p("Teachers can coordinate with a learner's care team where access allows, helping everyone support the learner consistently."),
      note("Who you can connect with depends on the parent's grants and your organization's setup."),
    ],
  }),

  defineArticle({
    slug: "teacher-assessment-and-observations",
    title: "Teacher assessment and observations",
    summary: "Record observations that enrich a learner's picture.",
    categoryId: CAT,
    subcategoryId: "classroom",
    audiences: ["teacher"],
    productAreas: ["assessments", "reports"],
    tags: ["teacher assessment", "observations", "notes", "evaluation"],
    related: ["reviewing-learner-progress", "recommendations-and-interventions"],
    blocks: [
      p("Teachers can add observations and assessments that complement AIVO's adaptive signals, giving a fuller view of the learner."),
    ],
  }),

  defineArticle({
    slug: "role-and-permission-troubleshooting",
    title: "Role and permission troubleshooting",
    summary: "Fix missing access or the wrong role as a teacher.",
    categoryId: CAT,
    subcategoryId: "onboarding",
    audiences: ["teacher"],
    productAreas: ["rbac", "troubleshooting"],
    tags: ["role problems", "permission", "missing access", "wrong role teacher"],
    related: ["incorrect-role", "teacher-access-boundaries", "sso-failure"],
    blocks: [
      p("If your access looks wrong, it's usually a role or assignment issue."),
      ul(
        "See [Incorrect role](article:incorrect-role) for general fixes.",
        "District teachers: confirm your roster assignment with your admin.",
        "Sign-in trouble? See [SSO failure](article:sso-failure).",
      ),
    ],
  }),
];
