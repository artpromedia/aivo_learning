import { defineArticle } from "../define";
import { h2, p, ul, ol, steps, note, tip, table } from "../blocks";

const CAT = "integrations-rostering";

export const integrationsArticles = [
  defineArticle({
    slug: "rostering-methods-compared",
    title: "Rostering methods compared",
    summary: "Choose between SIS sync, SCIM, and file import for your district.",
    categoryId: CAT,
    subcategoryId: "rostering",
    audiences: ["district_admin", "school_admin"],
    productAreas: ["rostering"],
    tags: ["rostering", "methods", "sis vs scim", "import", "compare"],
    related: ["connecting-your-sis", "configuring-scim", "learner-and-staff-imports"],
    blocks: [
      p("There are three ways to get learners and staff into AIVO. Most districts use SIS sync or SCIM; file import is great for smaller setups or one-offs."),
      table(
        ["Method", "Best for", "Keeps in sync?"],
        [
          ["SIS sync", "Districts with a supported SIS", "Yes, automatically"],
          ["SCIM", "Orgs managing identity in an IdP", "Yes, automatically"],
          ["File import", "Smaller schools / one-time setup", "No, manual re-import"],
        ],
      ),
      p("Details: [Connecting your SIS](article:connecting-your-sis), [Configuring SCIM](article:configuring-scim), [Learner and staff imports](article:learner-and-staff-imports)."),
    ],
  }),

  defineArticle({
    slug: "connecting-your-sis",
    title: "Connecting your SIS",
    summary: "Link your Student Information System to automate rostering.",
    categoryId: CAT,
    subcategoryId: "rostering",
    audiences: ["district_admin"],
    productAreas: ["rostering"],
    tags: ["sis", "connect sis", "student information system", "roster sync", "integration"],
    related: ["sis-integration", "rostering-methods-compared", "fixing-rostering-errors"],
    blocks: [
      p("Connecting your SIS keeps learners, staff, and classes in sync so you don't manage them by hand."),
      note("Supported SIS connections and exact steps depend on your environment — your onboarding contact will confirm. See the overview in [SIS integration](article:sis-integration)."),
      p("If sync results look wrong, see [Fixing rostering errors](article:fixing-rostering-errors)."),
    ],
  }),

  defineArticle({
    slug: "configuring-sso",
    title: "Configuring SSO",
    summary: "Set up single sign-on with your identity provider.",
    categoryId: CAT,
    subcategoryId: "identity",
    audiences: ["district_admin"],
    productAreas: ["sso", "security"],
    tags: ["sso", "configure sso", "saml", "oidc", "identity provider", "setup"],
    related: ["sso", "configuring-scim", "sso-failure"],
    blocks: [
      p("SSO lets users sign in with your identity provider. Configure it once and users never manage AIVO passwords."),
      p("See the overview in [SSO (single sign-on)](article:sso). If sign-in fails after setup, see [SSO failure](article:sso-failure)."),
    ],
  }),

  defineArticle({
    slug: "configuring-scim",
    title: "Configuring SCIM",
    summary: "Automate account provisioning and deprovisioning from your IdP.",
    categoryId: CAT,
    subcategoryId: "identity",
    audiences: ["district_admin"],
    productAreas: ["sso", "rostering"],
    tags: ["scim", "configure scim", "provisioning", "automate", "deprovision"],
    related: ["scim", "configuring-sso", "fixing-rostering-errors"],
    blocks: [
      p("SCIM keeps AIVO accounts in step with your identity provider automatically as people join, change roles, or leave."),
      p("See the overview in [SCIM provisioning](article:scim). Pair it with [Configuring SSO](article:configuring-sso)."),
    ],
  }),

  defineArticle({
    slug: "fixing-rostering-errors",
    title: "Fixing rostering errors",
    summary: "Diagnose sync gaps, wrong rosters, and failed imports.",
    categoryId: CAT,
    subcategoryId: "rostering",
    audiences: ["district_admin", "school_admin"],
    productAreas: ["rostering", "troubleshooting"],
    tags: ["rostering errors", "fix roster", "sync error", "import error", "troubleshoot"],
    related: ["school-roster-mismatch", "import-failure", "troubleshooting-provisioning"],
    blocks: [
      p("Most rostering issues trace back to the source data or a sync that needs to re-run."),
      ul(
        "Wrong or missing accounts — see [School roster mismatch](article:school-roster-mismatch).",
        "Rejected import rows — see [Import failure](article:import-failure).",
        "Broader rollout issues — see [Troubleshooting provisioning](article:troubleshooting-provisioning).",
      ),
    ],
  }),
];
