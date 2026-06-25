import { defineArticle } from "../define";
import { h2, p, ul, ol, steps, note, tip, warn, privacy } from "../blocks";

const CAT = "therapists";

export const therapistsArticles = [
  defineArticle({
    slug: "district-therapist-onboarding",
    title: "District therapist onboarding",
    summary: "Getting started when your district set up your therapist account.",
    categoryId: CAT,
    subcategoryId: "onboarding",
    audiences: ["therapist"],
    productAreas: ["schools", "accounts"],
    tags: ["therapist onboarding", "district therapist", "caseload", "sso"],
    related: ["parent-invited-therapist-onboarding", "district-caseload-vs-parent-access", "viewing-assigned-learners-therapist"],
    blocks: [
      p("District-provisioned therapists usually sign in via SSO and find their caseload ready from the roster."),
      steps(
        { title: "Sign in with SSO", text: "If it fails, see [SSO failure](article:sso-failure)." },
        { title: "Open your caseload", text: "See [Viewing assigned learners](article:viewing-assigned-learners-therapist)." },
      ),
    ],
  }),

  defineArticle({
    slug: "parent-invited-therapist-onboarding",
    title: "Parent-invited therapist onboarding",
    summary: "Getting started when a parent invited you to support their learner.",
    categoryId: CAT,
    subcategoryId: "onboarding",
    audiences: ["therapist"],
    productAreas: ["invitations", "accounts"],
    tags: ["parent invited therapist", "therapist invite", "onboarding"],
    related: ["accepting-an-invitation", "district-caseload-vs-parent-access", "access-revocation-and-privacy"],
    blocks: [
      p("A parent can invite you to support their learner, with access scoped to that learner and controlled by the parent."),
      p("Accept via [Accepting an invitation](article:accepting-an-invitation). Parent-granted access differs from a district caseload — see [District caseload vs. parent-granted access](article:district-caseload-vs-parent-access)."),
    ],
  }),

  defineArticle({
    slug: "district-caseload-vs-parent-access",
    title: "District caseload vs. parent-granted access",
    summary: "The two ways therapists get access, and how they differ.",
    categoryId: CAT,
    subcategoryId: "access",
    audiences: ["therapist"],
    productAreas: ["rbac"],
    tags: ["caseload", "parent granted", "access", "difference", "dual"],
    related: ["dual-context-therapist-accounts", "access-revocation-and-privacy", "therapist-permissions"],
    blocks: [
      p("Therapists can be connected to learners two ways, with different controllers:"),
      ul(
        "**District caseload** — assigned by your organization; managed by admins.",
        "**Parent-granted access** — invited by a parent; managed by that parent.",
      ),
      note("If you hold both, you can switch context — see [Dual-context therapist accounts](article:dual-context-therapist-accounts)."),
    ],
  }),

  defineArticle({
    slug: "viewing-assigned-learners-therapist",
    title: "Viewing assigned learners (therapists)",
    summary: "Find the learners on your caseload or granted by parents.",
    categoryId: CAT,
    subcategoryId: "practice",
    audiences: ["therapist"],
    productAreas: ["reports"],
    tags: ["assigned learners", "caseload", "view learners", "therapist"],
    related: ["adding-goals-and-progress-notes", "district-caseload-vs-parent-access", "missing-learner"],
    blocks: [
      p("Your learners appear by source — district caseload and any parent-granted access."),
      tip("A learner missing? See [Missing learner](article:missing-learner)."),
    ],
  }),

  defineArticle({
    slug: "adding-goals-and-progress-notes",
    title: "Adding goals and progress notes",
    summary: "Record goals and notes to track therapeutic progress.",
    categoryId: CAT,
    subcategoryId: "practice",
    audiences: ["therapist"],
    productAreas: ["iep", "reports"],
    tags: ["goals", "progress notes", "notes", "documentation", "therapy"],
    related: ["recommended-accommodations", "communicating-with-parents-and-teachers", "iep-and-intervention-oversight"],
    blocks: [
      p("Add goals and progress notes for learners in your scope to track development over time and coordinate support."),
      privacy("Notes can be sensitive. Record what's clinically relevant and appropriate; access is least-privilege and audited."),
    ],
  }),

  defineArticle({
    slug: "recommended-accommodations",
    title: "Recommended accommodations",
    summary: "Suggest accommodations that help a learner succeed.",
    categoryId: CAT,
    subcategoryId: "practice",
    audiences: ["therapist"],
    productAreas: ["accessibility", "iep"],
    tags: ["accommodations", "recommend", "supports", "accessibility"],
    related: ["adding-goals-and-progress-notes", "manage-accessibility-settings", "communicating-with-parents-and-teachers"],
    blocks: [
      p("Recommend accommodations — such as read-aloud, reduced motion, or AAC supports — so the learner's experience fits their needs."),
      p("Families apply these in [Managing accessibility settings](article:manage-accessibility-settings)."),
    ],
  }),

  defineArticle({
    slug: "communicating-with-parents-and-teachers",
    title: "Communicating with parents and teachers",
    summary: "Coordinate with the rest of the care team.",
    categoryId: CAT,
    subcategoryId: "practice",
    audiences: ["therapist"],
    productAreas: ["care-team"],
    tags: ["communication", "message parents", "message teachers", "coordinate"],
    related: ["adding-goals-and-progress-notes", "access-revocation-and-privacy"],
    blocks: [
      p("Communicate with parents and teachers within your access to align on goals and supports."),
      privacy("Keep shared details necessary and appropriate; communications may be part of the learner record."),
    ],
  }),

  defineArticle({
    slug: "therapist-assessment",
    title: "Therapist assessment",
    summary: "Record assessments that inform goals and supports.",
    categoryId: CAT,
    subcategoryId: "practice",
    audiences: ["therapist"],
    productAreas: ["assessments", "iep"],
    tags: ["therapist assessment", "evaluation", "assessment", "baseline"],
    related: ["adding-goals-and-progress-notes", "recommended-accommodations"],
    blocks: [
      p("Therapists can record assessments that complement AIVO's signals and shape goals and accommodations."),
    ],
  }),

  defineArticle({
    slug: "dual-context-therapist-accounts",
    title: "Dual-context therapist accounts",
    summary: "Work across both a district caseload and parent-granted access.",
    categoryId: CAT,
    subcategoryId: "access",
    audiences: ["therapist"],
    productAreas: ["rbac", "accounts"],
    tags: ["dual context", "two roles", "caseload and parent", "switch context"],
    related: ["switching-between-roles", "district-caseload-vs-parent-access", "access-revocation-and-privacy"],
    blocks: [
      p("If you serve learners both through a district caseload and via parent invitations, your account can hold both contexts."),
      p("Switch between them with [Switching between roles](article:switching-between-roles). Each context's access is controlled separately."),
    ],
  }),

  defineArticle({
    slug: "access-revocation-and-privacy",
    title: "Access revocation and privacy boundaries",
    summary: "How access ends and the privacy rules that protect learners.",
    categoryId: CAT,
    subcategoryId: "access",
    audiences: ["therapist"],
    productAreas: ["privacy", "rbac"],
    tags: ["revocation", "access removed", "privacy", "boundaries", "offboarding"],
    related: ["district-caseload-vs-parent-access", "role-based-access-control", "learner-privacy"],
    blocks: [
      p("Access can be revoked by the controller — a parent for parent-granted access, or your organization for a district caseload. Revocation is immediate."),
      privacy("When access ends, you can no longer view the learner. Handle any retained records per your professional and organizational obligations. See [Learner privacy](article:learner-privacy)."),
    ],
  }),
];
