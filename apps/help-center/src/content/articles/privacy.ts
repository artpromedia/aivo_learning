import { defineArticle } from "../define";
import { h2, p, ul, ol, steps, note, tip, warn, privacy } from "../blocks";

const CAT = "privacy-data";
const OWNER = "AIVO Privacy & Compliance";
const REVIEWER = "AIVO Privacy & Compliance";

// Privacy/compliance articles require review by the compliance owner before
// publish (help.article.review). We do not make legal or certification claims
// beyond current approved AIVO policy.
export const privacyArticles = [
  defineArticle({
    slug: "what-data-aivo-collects",
    title: "What data AIVO collects",
    summary: "The categories of data AIVO collects and why, in plain language.",
    categoryId: CAT,
    subcategoryId: "data",
    audiences: ["parent", "school_admin", "public"],
    productAreas: ["privacy"],
    tags: ["data", "what data", "collect", "privacy", "information"],
    owner: OWNER,
    reviewer: REVIEWER,
    related: ["learner-privacy", "data-exports", "retention", "parent-and-school-consent"],
    blocks: [
      p("AIVO collects only what's needed to provide and improve learning, support your account, and keep things secure. This article summarizes the categories; the full detail lives in the AIVO Privacy Policy."),
      h2("Categories of data"),
      ul(
        "**Account data** — names, email, role, and organization (for school/district accounts).",
        "**Learning data** — assessment answers, lesson activity, progress, and the Virtual Brain model.",
        "**Support data** — messages and requests you send to us.",
        "**Technical data** — device and usage information needed for security and reliability.",
      ),
      privacy("AIVO does not sell learner data. Learning data is used to personalize and improve the learner's experience, governed by your consent and applicable law."),
      p("For the official, complete statement, read the AIVO Privacy Policy. To exercise your rights, see [Data exports](article:data-exports), [Data correction](article:data-correction), and [Account deletion](article:account-deletion)."),
    ],
  }),

  defineArticle({
    slug: "parent-and-school-consent",
    title: "Parent and school consent",
    summary: "How consent works for families and for school/district accounts.",
    categoryId: CAT,
    subcategoryId: "data",
    audiences: ["parent", "school_admin", "district_admin"],
    productAreas: ["privacy", "rbac"],
    tags: ["consent", "parent consent", "school consent", "coppa", "ferpa"],
    owner: OWNER,
    reviewer: REVIEWER,
    related: ["manage-consent", "coppa", "ferpa", "learner-privacy"],
    blocks: [
      p("Consent determines how a learner's data is used and who can access it. Who provides consent depends on the account type."),
      ul(
        "**Family accounts** — the parent or guardian provides and manages consent.",
        "**School/district accounts** — the school may provide consent for educational use under applicable law (e.g., FERPA's school-official context), within your agreement.",
      ),
      p("Families can review and update consent anytime — see [Managing consent](article:manage-consent). For the legal frameworks, see [COPPA](article:coppa) and [FERPA](article:ferpa)."),
    ],
  }),

  defineArticle({
    slug: "learner-privacy",
    title: "Learner privacy",
    summary: "How AIVO protects children's privacy and limits who can see learner data.",
    categoryId: CAT,
    subcategoryId: "data",
    audiences: ["parent", "public"],
    productAreas: ["privacy", "rbac"],
    tags: ["learner privacy", "child privacy", "children", "protect"],
    owner: OWNER,
    reviewer: REVIEWER,
    related: ["what-data-aivo-collects", "care-team-access", "role-based-access-control"],
    blocks: [
      p("Protecting children is foundational to AIVO. Learner data is visible only to people you authorize, and tutors are designed to avoid requesting unnecessary personal information."),
      ul(
        "Access is least-privilege and role-based.",
        "You control every care-team grant and can revoke at any time.",
        "Tutors keep conversations focused on learning with child-safety guardrails.",
      ),
      p("See [Care-team access](article:care-team-access) and [Role-based access control](article:role-based-access-control)."),
    ],
  }),

  defineArticle({
    slug: "care-team-access",
    title: "Care-team access",
    summary: "Who on a learner's care team can see what, and how you control it.",
    categoryId: CAT,
    subcategoryId: "rights",
    audiences: ["parent"],
    productAreas: ["privacy", "rbac"],
    tags: ["care team access", "who can see", "access", "permissions"],
    owner: OWNER,
    reviewer: REVIEWER,
    related: ["parent-controlled-rbac", "role-based-access-control", "data-exports"],
    blocks: [
      p("Care-team access is scoped per learner and per role. Nobody sees a learner's data unless you grant it."),
      p("To manage grants, see [Parent-controlled access (RBAC)](article:parent-controlled-rbac). For how roles map to permissions, see [Role-based access control](article:role-based-access-control)."),
    ],
  }),

  defineArticle({
    slug: "role-based-access-control",
    title: "Role-based access control",
    summary: "How roles determine access across families and organizations.",
    categoryId: CAT,
    subcategoryId: "rights",
    audiences: ["parent", "school_admin", "district_admin"],
    productAreas: ["rbac", "privacy"],
    tags: ["rbac", "roles", "access control", "permissions", "least privilege"],
    owner: OWNER,
    reviewer: REVIEWER,
    related: ["parent-controlled-rbac", "care-team-access", "audit-history"],
    blocks: [
      p("AIVO enforces **role-based access control (RBAC)** everywhere: each person has a role, and the role defines the minimum access needed to do their job. Access is deny-by-default."),
      ul(
        "Families grant care-team roles per learner.",
        "Organizations assign staff roles (teacher, SPED lead, school admin, district admin) with scoped access.",
        "Sensitive actions are logged — see [Audit history](article:audit-history).",
      ),
    ],
  }),

  defineArticle({
    slug: "data-exports",
    title: "Data exports",
    summary: "How to export your data and what's included.",
    categoryId: CAT,
    subcategoryId: "rights",
    audiences: ["parent", "school_admin"],
    productAreas: ["privacy"],
    tags: ["export", "data export", "download data", "portability", "my data"],
    owner: OWNER,
    reviewer: REVIEWER,
    related: ["data-correction", "account-deletion", "what-data-aivo-collects"],
    blocks: [
      p("You can request an export of your data. Exports are provided in a portable, machine-readable format."),
      steps(
        { title: "Open privacy settings", text: "From the dashboard, go to **Privacy** (or **Data & privacy**)." },
        { title: "Request an export", text: "Choose **Export my data** and confirm. You'll be notified when it's ready." },
      ),
      note("Need help or don't see the option? Contact the privacy team — see [Contacting the privacy team](article:contacting-the-privacy-team)."),
    ],
  }),

  defineArticle({
    slug: "data-correction",
    title: "Data correction",
    summary: "How to correct inaccurate information in your account or a learner's profile.",
    categoryId: CAT,
    subcategoryId: "rights",
    audiences: ["parent", "school_admin"],
    productAreas: ["privacy"],
    tags: ["correction", "fix data", "update information", "rectification"],
    owner: OWNER,
    reviewer: REVIEWER,
    related: ["data-exports", "account-deletion", "contacting-the-privacy-team"],
    blocks: [
      p("You can update most account and learner details directly. For information you can't edit yourself, request a correction."),
      ul(
        "Edit profile details from the dashboard.",
        "For other corrections, contact the privacy team with the specifics.",
      ),
    ],
  }),

  defineArticle({
    slug: "account-deletion",
    title: "Account deletion",
    summary: "How to delete an account or a learner, and what happens to the data.",
    categoryId: CAT,
    subcategoryId: "rights",
    audiences: ["parent", "school_admin"],
    productAreas: ["privacy"],
    tags: ["delete account", "delete data", "deletion", "remove account", "erase"],
    owner: OWNER,
    reviewer: REVIEWER,
    related: ["retention", "cancellation", "data-exports"],
    blocks: [
      p("You can request deletion of an account or an individual learner. Deletion removes personal data according to our retention schedule and legal obligations."),
      warn("Deletion is permanent. Export anything you want to keep first — see [Data exports](article:data-exports). Deleting data is separate from [canceling billing](article:cancellation)."),
      p("See [Retention](article:retention) for how long data is kept, and [Contacting the privacy team](article:contacting-the-privacy-team) for help."),
    ],
  }),

  defineArticle({
    slug: "retention",
    title: "Data retention",
    summary: "How long AIVO keeps data and what happens after deletion.",
    categoryId: CAT,
    subcategoryId: "compliance",
    audiences: ["parent", "school_admin", "district_admin"],
    productAreas: ["privacy"],
    tags: ["retention", "how long", "keep data", "delete after"],
    owner: OWNER,
    reviewer: REVIEWER,
    related: ["account-deletion", "what-data-aivo-collects"],
    blocks: [
      p("AIVO retains data only as long as needed to provide the service, meet legal and contractual obligations, and maintain security. Specific periods follow current AIVO policy and any agreement with your school or district."),
      note("For exact retention periods that apply to your account, see the AIVO Privacy Policy or contact the privacy team."),
    ],
  }),

  defineArticle({
    slug: "security",
    title: "Security",
    summary: "How AIVO protects data with encryption, access controls, and monitoring.",
    categoryId: CAT,
    subcategoryId: "compliance",
    audiences: ["parent", "school_admin", "district_admin", "public"],
    productAreas: ["security", "privacy"],
    tags: ["security", "encryption", "protection", "data security"],
    owner: OWNER,
    reviewer: REVIEWER,
    related: ["audit-history", "incident-reporting", "keep-your-account-secure"],
    blocks: [
      p("AIVO uses layered security to protect accounts and data."),
      ul(
        "Encryption in transit, and encrypted storage for uploaded documents.",
        "Least-privilege, role-based access with audit logging.",
        "Monitoring and a defined incident-response process.",
      ),
      p("For account-level steps you can take, see [Keeping your account secure](article:keep-your-account-secure)."),
    ],
  }),

  defineArticle({
    slug: "audit-history",
    title: "Audit history",
    summary: "How sensitive actions are logged for accountability.",
    categoryId: CAT,
    subcategoryId: "compliance",
    audiences: ["parent", "school_admin", "district_admin"],
    productAreas: ["security", "privacy"],
    tags: ["audit", "audit log", "history", "accountability", "who changed"],
    owner: OWNER,
    reviewer: REVIEWER,
    related: ["role-based-access-control", "audit-and-compliance", "security"],
    blocks: [
      p("Sensitive actions — access grants, role changes, exports, and administrative changes — are recorded in an append-only audit history for accountability."),
      note("Organizations can review audit history relevant to their scope. Families benefit from the same accountability for care-team changes."),
    ],
  }),

  defineArticle({
    slug: "coppa",
    title: "COPPA",
    summary: "How AIVO approaches the Children's Online Privacy Protection Act.",
    categoryId: CAT,
    subcategoryId: "compliance",
    audiences: ["parent", "school_admin", "public"],
    productAreas: ["privacy"],
    tags: ["coppa", "children privacy", "under 13", "consent"],
    owner: OWNER,
    reviewer: REVIEWER,
    related: ["parent-and-school-consent", "learner-privacy", "ferpa"],
    blocks: [
      p("AIVO is built with children's privacy in mind and follows COPPA-aware practices for younger learners, including obtaining appropriate parental (or, in educational settings, school) consent before collecting personal information from a child."),
      note("This is a summary for families. For the authoritative statement of AIVO's COPPA practices, see the AIVO Privacy Policy. We don't make compliance claims beyond current approved policy."),
    ],
  }),

  defineArticle({
    slug: "ferpa",
    title: "FERPA",
    summary: "How AIVO supports schools' obligations under FERPA.",
    categoryId: CAT,
    subcategoryId: "compliance",
    audiences: ["school_admin", "district_admin", "parent", "public"],
    productAreas: ["privacy"],
    tags: ["ferpa", "education records", "school", "privacy"],
    owner: OWNER,
    reviewer: REVIEWER,
    related: ["parent-and-school-consent", "audit-and-compliance", "coppa"],
    blocks: [
      p("For school and district accounts, AIVO is designed to help institutions meet their FERPA obligations, acting under the school's direction for education records within your agreement."),
      note("This is a summary for administrators and families. For specifics, see your agreement and the AIVO Privacy Policy. We don't make compliance claims beyond current approved policy."),
    ],
  }),

  defineArticle({
    slug: "accessibility-documentation",
    title: "Accessibility documentation",
    summary: "Where to find AIVO's accessibility conformance information.",
    categoryId: CAT,
    subcategoryId: "compliance",
    audiences: ["school_admin", "district_admin", "public"],
    productAreas: ["accessibility", "privacy"],
    tags: ["accessibility documentation", "vpat", "conformance", "wcag"],
    owner: OWNER,
    reviewer: REVIEWER,
    related: ["request-vpat-or-conformance-report", "report-an-accessibility-issue"],
    blocks: [
      p("AIVO targets WCAG 2.2 AA and can provide accessibility conformance information for procurement."),
      p("To request a report, see [Requesting a VPAT or accessibility conformance report](article:request-vpat-or-conformance-report)."),
    ],
  }),

  defineArticle({
    slug: "incident-reporting",
    title: "Incident reporting",
    summary: "How to report a suspected security or privacy incident.",
    categoryId: CAT,
    subcategoryId: "contact",
    audiences: ["parent", "school_admin", "district_admin", "public"],
    productAreas: ["security", "privacy"],
    tags: ["incident", "report", "breach", "security incident", "vulnerability"],
    owner: OWNER,
    reviewer: REVIEWER,
    related: ["security", "contacting-the-privacy-team", "contact-support"],
    blocks: [
      p("If you suspect a security or privacy incident, tell us right away so we can investigate."),
      steps(
        { title: "Contact support immediately", text: "Use [Contact Support](contact) and choose the **Security / Privacy** topic." },
        { title: "Share what you can", text: "Describe what happened and when. Don't include passwords or sensitive personal data in your message." },
      ),
      warn("Never send passwords, payment card numbers, or full medical records when reporting. We'll never ask for them."),
    ],
  }),

  defineArticle({
    slug: "contacting-the-privacy-team",
    title: "Contacting the privacy team",
    summary: "How to reach AIVO about a privacy request or question.",
    categoryId: CAT,
    subcategoryId: "contact",
    audiences: ["parent", "school_admin", "district_admin", "public"],
    productAreas: ["privacy", "support"],
    tags: ["privacy team", "contact privacy", "data request", "privacy question"],
    owner: OWNER,
    reviewer: REVIEWER,
    related: ["data-exports", "account-deletion", "incident-reporting"],
    blocks: [
      p("For privacy requests (export, correction, deletion) or questions, contact the AIVO privacy team."),
      p("Use [Contact Support](contact) and choose the **Privacy / Data** topic so your request routes to the privacy team. You can also email the privacy contact listed in the AIVO Privacy Policy."),
      privacy("Include enough detail to locate your account, but never include passwords or sensitive medical information in your message."),
    ],
  }),
];
