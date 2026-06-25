import { defineArticle } from "../define";
import { h2, p, ul, ol, steps, note, tip, warn, privacy, table } from "../blocks";

const CAT = "schools-districts";

export const schoolsArticles = [
  defineArticle({
    slug: "district-onboarding",
    title: "District onboarding",
    summary: "The high-level path to roll out AIVO across a district.",
    categoryId: CAT,
    subcategoryId: "onboarding",
    audiences: ["district_admin"],
    productAreas: ["districts"],
    tags: ["district onboarding", "rollout", "setup", "implementation"],
    related: ["school-setup", "rostering", "sso", "district-reporting"],
    blocks: [
      p("District onboarding sets up your organization, schools, identity, and rosters so staff and learners can get started."),
      steps(
        { title: "Kickoff with AIVO", text: "Your Enterprise agreement and dedicated onboarding define scope and timeline — see [Contact Sales](article:contact-sales)." },
        { title: "Configure identity", text: "Set up SSO and (optionally) SCIM provisioning — see [SSO](article:sso) and [SCIM](article:scim)." },
        { title: "Add schools", text: "Create schools and assign admins — see [Adding schools](article:adding-schools)." },
        { title: "Roster", text: "Import staff and learners via SIS or file — see [Rostering](article:rostering)." },
        { title: "Verify and launch", text: "Confirm access, seats, and reporting, then roll out to schools." },
      ),
      tip("Plan SSO and rostering early — they unblock everything else."),
    ],
  }),

  defineArticle({
    slug: "school-setup",
    title: "School setup",
    summary: "Set up a single school within your district.",
    categoryId: CAT,
    subcategoryId: "onboarding",
    audiences: ["school_admin", "district_admin"],
    productAreas: ["schools"],
    tags: ["school setup", "configure school", "school"],
    related: ["principal-and-school-admin-onboarding", "classroom-setup", "rostering"],
    blocks: [
      p("School setup configures a school's admins, staff, classrooms, and rosters."),
      ul(
        "Assign a principal or school admin.",
        "Invite staff (teachers, SPED leads, therapists).",
        "Set up classrooms and import learners.",
      ),
      p("See [Principal and school-admin onboarding](article:principal-and-school-admin-onboarding) and [Classroom setup](article:classroom-setup)."),
    ],
  }),

  defineArticle({
    slug: "principal-and-school-admin-onboarding",
    title: "Principal and school-admin onboarding",
    summary: "What a school administrator does first in AIVO.",
    categoryId: CAT,
    subcategoryId: "onboarding",
    audiences: ["school_admin"],
    productAreas: ["schools", "rbac"],
    tags: ["principal", "school admin", "administrator", "onboarding"],
    related: ["inviting-administrators", "inviting-staff", "school-reporting"],
    blocks: [
      p("As a school admin, you manage staff, classrooms, rosters, and school-level reporting within the scope your district grants."),
      steps(
        { title: "Accept your admin invitation", text: "See [Accepting an invitation](article:accepting-an-invitation)." },
        { title: "Invite staff", text: "Add teachers, SPED leads, and therapists — see [Inviting staff](article:inviting-staff)." },
        { title: "Set up classrooms", text: "Create classes and assign learners — see [Classroom setup](article:classroom-setup)." },
      ),
    ],
  }),

  defineArticle({
    slug: "sped-lead-access",
    title: "SPED-lead access",
    summary: "What special-education leads can do and see in AIVO.",
    categoryId: CAT,
    subcategoryId: "oversight",
    audiences: ["sped_lead", "school_admin"],
    productAreas: ["iep", "rbac"],
    tags: ["sped", "special education", "sped lead", "iep", "access"],
    related: ["iep-and-intervention-oversight", "role-based-access-control", "audit-and-compliance"],
    blocks: [
      p("Special-education (SPED) leads oversee IEP-aligned learning and interventions for the learners in their scope."),
      ul(
        "Review IEP-related progress and interventions.",
        "Coordinate with teachers and therapists.",
        "Access is scoped and audited like every role.",
      ),
      p("See [IEP and intervention oversight](article:iep-and-intervention-oversight)."),
    ],
  }),

  defineArticle({
    slug: "adding-schools",
    title: "Adding schools",
    summary: "Create schools under your district and assign their admins.",
    categoryId: CAT,
    subcategoryId: "onboarding",
    audiences: ["district_admin"],
    productAreas: ["districts", "schools"],
    tags: ["add school", "create school", "schools"],
    related: ["district-onboarding", "inviting-administrators", "seat-and-license-management"],
    blocks: [
      steps(
        { title: "Open district admin", text: "Go to **Schools** in the district console." },
        { title: "Add a school", text: "Create the school and set its details." },
        { title: "Assign an admin", text: "Invite a principal or school admin to manage it." },
      ),
    ],
  }),

  defineArticle({
    slug: "inviting-administrators",
    title: "Inviting administrators",
    summary: "Invite district and school administrators with the right scope.",
    categoryId: CAT,
    subcategoryId: "onboarding",
    audiences: ["district_admin", "school_admin"],
    productAreas: ["rbac", "districts"],
    tags: ["invite admin", "administrator", "invite", "roles"],
    related: ["inviting-staff", "role-based-access-control", "troubleshooting-provisioning"],
    blocks: [
      p("Invite administrators and assign their scope (district-wide or a specific school)."),
      note("Admin roles carry broad access within their scope. Grant them deliberately — all changes are audited."),
    ],
  }),

  defineArticle({
    slug: "inviting-staff",
    title: "Inviting staff",
    summary: "Add teachers, SPED leads, and therapists to a school.",
    categoryId: CAT,
    subcategoryId: "provisioning",
    audiences: ["school_admin", "district_admin"],
    productAreas: ["rbac", "schools"],
    tags: ["invite staff", "teachers", "therapists", "staff", "provision"],
    related: ["rostering", "scim", "role-based-access-control"],
    blocks: [
      p("Invite staff individually or provision them in bulk via rostering/SCIM."),
      ul(
        "Individual invites for a few staff.",
        "Bulk provisioning via SIS/SCIM for larger rollouts — see [SCIM](article:scim).",
      ),
    ],
  }),

  defineArticle({
    slug: "rostering",
    title: "Rostering",
    summary: "Import and sync learners and staff so accounts are ready to use.",
    categoryId: CAT,
    subcategoryId: "provisioning",
    audiences: ["school_admin", "district_admin"],
    productAreas: ["rostering", "schools"],
    tags: ["rostering", "roster", "import", "sync", "classes"],
    related: ["sis-integration", "scim", "learner-and-staff-imports", "import-failure"],
    blocks: [
      p("Rostering creates and organizes accounts and classes from your source of truth — usually your SIS or a file import."),
      ul(
        "Sync from your SIS — see [SIS integration](article:sis-integration).",
        "Provision identities via [SCIM](article:scim).",
        "Or import from a file — see [Learner and staff imports](article:learner-and-staff-imports).",
      ),
      tip("If a roster looks wrong after import, see [School roster mismatch](article:school-roster-mismatch)."),
    ],
  }),

  defineArticle({
    slug: "sis-integration",
    title: "SIS integration",
    summary: "Connect your Student Information System to keep rosters in sync.",
    categoryId: CAT,
    subcategoryId: "provisioning",
    audiences: ["district_admin", "school_admin"],
    productAreas: ["rostering", "sso"],
    tags: ["sis", "student information system", "integration", "roster sync"],
    related: ["rostering", "scim", "sso", "import-failure"],
    blocks: [
      p("Connecting your SIS keeps learners, staff, and classes in sync automatically, reducing manual work and drift."),
      note("Supported SIS connections and setup steps depend on your environment. Your onboarding contact will confirm what fits your district."),
    ],
  }),

  defineArticle({
    slug: "sso",
    title: "SSO (single sign-on)",
    summary: "Let staff and learners sign in with your identity provider.",
    categoryId: CAT,
    subcategoryId: "identity",
    audiences: ["district_admin", "school_admin"],
    productAreas: ["sso", "security"],
    tags: ["sso", "single sign on", "login", "identity provider", "saml", "oidc"],
    related: ["scim", "sso-failure", "district-onboarding"],
    blocks: [
      p("Single sign-on (SSO) lets users sign in with your organization's identity provider, so there are no separate AIVO passwords to manage."),
      ul(
        "Centralized, secure authentication.",
        "Works alongside SCIM for provisioning.",
      ),
      p("If sign-in fails after setup, see [SSO failure](article:sso-failure)."),
    ],
  }),

  defineArticle({
    slug: "scim",
    title: "SCIM provisioning",
    summary: "Automatically provision and deprovision accounts from your IdP.",
    categoryId: CAT,
    subcategoryId: "identity",
    audiences: ["district_admin"],
    productAreas: ["sso", "rostering"],
    tags: ["scim", "provisioning", "deprovision", "identity", "automate accounts"],
    related: ["sso", "rostering", "seat-and-license-management"],
    blocks: [
      p("SCIM automatically creates, updates, and deactivates accounts based on your identity provider, so access stays current as staff and learners come and go."),
      note("SCIM pairs with SSO for a fully automated identity lifecycle."),
    ],
  }),

  defineArticle({
    slug: "classroom-setup",
    title: "Classroom setup",
    summary: "Create classes and assign teachers and learners.",
    categoryId: CAT,
    subcategoryId: "provisioning",
    audiences: ["school_admin", "teacher"],
    productAreas: ["schools"],
    tags: ["classroom", "class", "setup", "assign learners"],
    related: ["rostering", "classroom-and-caseload-management"],
    blocks: [
      p("Classrooms group learners with their teacher(s) for assignments and progress."),
      steps(
        { title: "Create a class", text: "Add a class and name it." },
        { title: "Assign a teacher", text: "Set the teacher(s) for the class." },
        { title: "Add learners", text: "Assign learners (often pulled from your roster)." },
      ),
    ],
  }),

  defineArticle({
    slug: "learner-and-staff-imports",
    title: "Learner and staff imports",
    summary: "Bulk-import learners and staff from a file.",
    categoryId: CAT,
    subcategoryId: "provisioning",
    audiences: ["school_admin", "district_admin"],
    productAreas: ["rostering"],
    tags: ["import", "bulk import", "csv", "upload", "learners", "staff"],
    related: ["rostering", "import-failure", "sis-integration"],
    blocks: [
      p("When SIS sync isn't used, you can import learners and staff from a file."),
      steps(
        { title: "Download the template", text: "Use the provided import template so columns map correctly." },
        { title: "Fill it in", text: "Add your learners/staff following the template's format." },
        { title: "Upload and review", text: "Upload, review the preview, and confirm. Fix any flagged rows." },
      ),
      tip("If an import fails or rows are rejected, see [Import failure](article:import-failure)."),
    ],
  }),

  defineArticle({
    slug: "seat-and-license-management",
    title: "Seat and license management",
    summary: "Track and allocate the seats in your Enterprise agreement.",
    categoryId: CAT,
    subcategoryId: "oversight",
    audiences: ["district_admin", "school_admin"],
    productAreas: ["billing", "districts"],
    tags: ["seats", "licenses", "allocation", "manage seats"],
    related: ["enterprise-sponsorship", "adding-schools", "district-reporting"],
    blocks: [
      p("Seats are pooled under your contract. Manage how they're allocated across schools and learners."),
      ul(
        "See used vs. available seats.",
        "Allocate or reclaim seats as enrollment changes.",
      ),
      p("For the billing model, see [Enterprise sponsorship](article:enterprise-sponsorship)."),
    ],
  }),

  defineArticle({
    slug: "district-reporting",
    title: "District reporting",
    summary: "District-wide insight into usage, progress, and outcomes.",
    categoryId: CAT,
    subcategoryId: "oversight",
    audiences: ["district_admin"],
    productAreas: ["reports", "districts"],
    tags: ["district reporting", "reports", "analytics", "outcomes"],
    related: ["school-reporting", "iep-and-intervention-oversight", "audit-and-compliance"],
    blocks: [
      p("District reporting aggregates across schools so you can see adoption, engagement, and progress trends."),
      note("Reporting respects role scope — you see data for your district."),
    ],
  }),

  defineArticle({
    slug: "school-reporting",
    title: "School reporting",
    summary: "School-level reports for admins and SPED leads.",
    categoryId: CAT,
    subcategoryId: "oversight",
    audiences: ["school_admin", "sped_lead"],
    productAreas: ["reports", "schools"],
    tags: ["school reporting", "reports", "school analytics"],
    related: ["district-reporting", "iep-and-intervention-oversight"],
    blocks: [
      p("School reporting shows usage and progress for your school's classes and learners."),
      note("Pair with [IEP and intervention oversight](article:iep-and-intervention-oversight) for special-education insight."),
    ],
  }),

  defineArticle({
    slug: "iep-and-intervention-oversight",
    title: "IEP and intervention oversight",
    summary: "How SPED leads and admins oversee IEP-aligned learning.",
    categoryId: CAT,
    subcategoryId: "oversight",
    audiences: ["sped_lead", "school_admin", "district_admin"],
    productAreas: ["iep", "reports"],
    tags: ["iep", "intervention", "oversight", "special education", "progress monitoring"],
    related: ["sped-lead-access", "upload-iep-or-support-document", "audit-and-compliance"],
    blocks: [
      p("AIVO supports oversight of IEP-aligned learning and interventions, helping teams monitor progress and coordinate support."),
      ul(
        "Review intervention progress for in-scope learners.",
        "Coordinate across teachers and therapists.",
        "Keep documentation organized and access-controlled.",
      ),
      privacy("IEP information is sensitive. Access is least-privilege and audited; share documents only with those who need them."),
    ],
  }),

  defineArticle({
    slug: "audit-and-compliance",
    title: "Audit and compliance",
    summary: "Audit history and compliance support for organizations.",
    categoryId: CAT,
    subcategoryId: "oversight",
    audiences: ["district_admin", "school_admin", "sped_lead"],
    productAreas: ["security", "privacy"],
    tags: ["audit", "compliance", "logs", "accountability"],
    related: ["audit-history", "ferpa", "security"],
    blocks: [
      p("Sensitive administrative actions are recorded in an append-only audit history, supporting accountability and compliance reviews."),
      p("See [Audit history](article:audit-history), [FERPA](article:ferpa), and [Security](article:security)."),
    ],
  }),

  defineArticle({
    slug: "branding",
    title: "Branding",
    summary: "Apply your organization's branding where supported.",
    categoryId: CAT,
    subcategoryId: "oversight",
    audiences: ["district_admin", "school_admin"],
    productAreas: ["districts"],
    tags: ["branding", "logo", "customize", "white label"],
    related: ["district-onboarding", "school-setup"],
    blocks: [
      p("Where supported by your agreement, you can apply organization branding (such as your logo) to your AIVO environment."),
      note("Available branding options depend on your Enterprise agreement. Your onboarding contact can confirm specifics."),
    ],
  }),

  defineArticle({
    slug: "troubleshooting-provisioning",
    title: "Troubleshooting provisioning",
    summary: "Fix common SSO, SCIM, rostering, and import problems.",
    categoryId: CAT,
    subcategoryId: "provisioning",
    audiences: ["district_admin", "school_admin"],
    productAreas: ["rostering", "sso", "troubleshooting"],
    tags: ["provisioning problems", "sso error", "scim error", "import error", "troubleshoot"],
    related: ["sso-failure", "import-failure", "school-roster-mismatch"],
    blocks: [
      h2("Where to look"),
      ul(
        "**Sign-in fails** — see [SSO failure](article:sso-failure).",
        "**Accounts missing or extra** — check SCIM/roster sync; see [School roster mismatch](article:school-roster-mismatch).",
        "**Import rejected** — see [Import failure](article:import-failure).",
      ),
      tip("Still blocked? [Contact Support](contact) with the school, the action you tried, and any error text (no passwords)."),
    ],
  }),
];
