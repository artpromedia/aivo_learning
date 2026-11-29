import { defineArticle } from "../define";
import { h2, p, ul, ol, steps, note, tip, warn, privacy, table } from "../blocks";

const CAT = "caregivers";

export const caregiversArticles = [
  defineArticle({
    slug: "accepting-a-caregiver-invitation",
    title: "Accepting a caregiver invitation",
    summary: "Join a learner's care team as a caregiver.",
    categoryId: CAT,
    subcategoryId: "start",
    audiences: ["caregiver"],
    productAreas: ["invitations", "accounts"],
    tags: ["caregiver invitation", "accept invite", "join", "caregiver"],
    related: ["accepting-an-invitation", "understanding-caregiver-permissions", "viewing-assigned-learners-caregiver"],
    blocks: [
      p("A parent invites caregivers to help with day-to-day learning. Your access is scoped to the learner(s) the parent chooses."),
      p("Accept your invitation following [Accepting an invitation](article:accepting-an-invitation). Then see [Understanding caregiver permissions](article:understanding-caregiver-permissions)."),
    ],
  }),

  defineArticle({
    slug: "understanding-caregiver-permissions",
    title: "Understanding caregiver permissions",
    summary: "What you can do as a caregiver, and what stays with the parent.",
    categoryId: CAT,
    subcategoryId: "start",
    audiences: ["caregiver"],
    productAreas: ["rbac"],
    tags: ["caregiver permissions", "what can i do", "access", "limits"],
    related: ["what-caregivers-cannot-manage", "supporting-routines-and-homework", "viewing-assigned-learners-caregiver"],
    blocks: [
      p("Caregiver access is focused on supporting learning day to day."),
      table(
        ["You can", "You can't"],
        [
          ["View assigned learner progress", "Manage billing"],
          ["Support routines and homework", "Manage consent"],
          ["Message authorized team members", "Manage the care team"],
          ["Upload approved documents", "Access unrelated learners"],
        ],
      ),
      p("Full details in [What caregivers cannot manage](article:what-caregivers-cannot-manage)."),
    ],
  }),

  defineArticle({
    slug: "viewing-assigned-learners-caregiver",
    title: "Viewing assigned learners (caregivers)",
    summary: "Find the learner(s) you've been asked to support.",
    categoryId: CAT,
    subcategoryId: "start",
    audiences: ["caregiver"],
    productAreas: ["reports"],
    tags: ["assigned learners", "view learner", "caregiver", "my learner"],
    related: ["understanding-caregiver-permissions", "supporting-routines-and-homework", "missing-learner"],
    blocks: [
      p("Your assigned learner(s) appear when you sign in. Select a learner to view their progress."),
      tip("Don't see a learner you expected? The parent may not have granted access yet — see [Missing learner](article:missing-learner)."),
    ],
  }),

  defineArticle({
    slug: "supporting-routines-and-homework",
    title: "Supporting routines and homework",
    summary: "Help a learner build habits and work through homework.",
    categoryId: CAT,
    subcategoryId: "support",
    audiences: ["caregiver"],
    productAreas: ["lessons"],
    tags: ["routines", "homework", "support", "habits", "help with homework"],
    related: ["homework-support", "messaging-authorized-team-members"],
    blocks: [
      p("Caregivers play a key role in consistency and encouragement."),
      ul(
        "Help set a calm, regular learning routine.",
        "Sit alongside for homework and ask the learner to explain their thinking. See [Homework support](article:homework-support) for Homework Helper availability.",
        "Celebrate effort and progress.",
      ),
    ],
  }),

  defineArticle({
    slug: "messaging-authorized-team-members",
    title: "Messaging authorized team members",
    summary: "Communicate with the people you're allowed to.",
    categoryId: CAT,
    subcategoryId: "support",
    audiences: ["caregiver"],
    productAreas: ["care-team"],
    tags: ["messaging", "message", "communication", "team"],
    related: ["understanding-caregiver-permissions", "what-caregivers-cannot-manage"],
    blocks: [
      p("You can message the team members the parent has authorized, tied to the learner you support."),
      privacy("Keep messages focused and necessary; the parent controls who you can contact."),
    ],
  }),

  defineArticle({
    slug: "uploading-approved-documents",
    title: "Uploading approved documents",
    summary: "Add documents you've been approved to share.",
    categoryId: CAT,
    subcategoryId: "support",
    audiences: ["caregiver"],
    productAreas: ["privacy"],
    tags: ["upload document", "documents", "approved", "files"],
    related: ["upload-iep-or-support-document", "understanding-caregiver-permissions"],
    blocks: [
      p("If the parent has enabled it, you can upload approved documents to support the learner."),
      privacy("Only upload documents you're authorized to share. The parent controls document access. See [Uploading an IEP or support document](article:upload-iep-or-support-document)."),
    ],
  }),

  defineArticle({
    slug: "what-caregivers-cannot-manage",
    title: "What caregivers cannot manage",
    summary: "The areas reserved for the parent or account owner.",
    categoryId: CAT,
    subcategoryId: "support",
    audiences: ["caregiver", "parent"],
    productAreas: ["rbac"],
    tags: ["caregiver limits", "cannot manage", "restrictions", "parent only"],
    related: ["understanding-caregiver-permissions", "parent-versus-caregiver-access"],
    blocks: [
      p("Some actions are reserved for the parent or account owner to keep the learner protected:"),
      ul(
        "Billing and subscriptions.",
        "Consent settings.",
        "Managing the care team (inviting/removing members).",
        "Access to learners you weren't granted.",
      ),
      note("Need one of these done? Ask the parent — see [Parent versus caregiver access](article:parent-versus-caregiver-access)."),
    ],
  }),

  defineArticle({
    slug: "revoked-or-suspended-caregiver-access",
    title: "Revoked or suspended access",
    summary: "What happens if your caregiver access ends.",
    categoryId: CAT,
    subcategoryId: "support",
    audiences: ["caregiver"],
    productAreas: ["rbac", "privacy"],
    tags: ["revoked", "suspended", "access removed", "no longer", "caregiver"],
    related: ["understanding-caregiver-permissions", "resending-and-revoking-invitations"],
    blocks: [
      p("A parent can revoke or suspend caregiver access at any time. If yours ends, you'll no longer see the learner."),
      note("If you believe this was a mistake, contact the parent who invited you. Parents manage this in [Resending and revoking invitations](article:resending-and-revoking-invitations)."),
    ],
  }),
];
