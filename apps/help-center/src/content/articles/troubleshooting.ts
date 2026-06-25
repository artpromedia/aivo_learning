import { defineArticle } from "../define";
import { h2, p, ul, ol, steps, note, tip, warn } from "../blocks";

const CAT = "troubleshooting";

export const troubleshootingArticles = [
  defineArticle({
    slug: "login-problems",
    title: "Login problems",
    summary: "Can't sign in? Work through these common fixes.",
    categoryId: CAT,
    subcategoryId: "access",
    audiences: ["parent", "learner", "teacher", "therapist", "caregiver", "public"],
    productAreas: ["accounts", "troubleshooting"],
    tags: ["login problems", "can't log in", "sign in failed", "password", "locked out"],
    related: ["reset-a-password", "sso-failure", "clear-stale-sessions", "multi-factor-authentication"],
    blocks: [
      ol(
        "Double-check your email and password for typos.",
        "Reset your password if needed — see [Resetting a password](article:reset-a-password).",
        "Using a school/district login? Sign in via SSO — see [SSO failure](article:sso-failure).",
        "Clear stale sessions or try a private window — see [Clearing stale sessions safely](article:clear-stale-sessions).",
        "If MFA codes aren't arriving, see [Multi-factor authentication](article:multi-factor-authentication).",
      ),
      tip("Still locked out? [Contact Support](contact) with your email and what happens when you try."),
    ],
  }),

  defineArticle({
    slug: "invitation-problems",
    title: "Invitation problems",
    summary: "Fix expired, missing, or wrong-address invitations.",
    categoryId: CAT,
    subcategoryId: "access",
    audiences: ["parent", "teacher", "therapist", "caregiver", "public"],
    productAreas: ["invitations", "troubleshooting"],
    tags: ["invitation problems", "invite expired", "didn't get invite", "wrong email", "accept invite"],
    related: ["accepting-an-invitation", "managing-pending-invitations", "resending-and-revoking-invitations"],
    blocks: [
      ul(
        "**Didn't arrive** — check spam and confirm the inviter used the right email.",
        "**Expired** — ask the inviter to resend — see [Resending and revoking invitations](article:resending-and-revoking-invitations).",
        "**Wrong address** — the inviter should revoke and re-invite the correct email.",
        "**Already have an account** — accept while signed in with the invited email.",
      ),
      note("Inviters can manage these from the learner's care team — see [Managing pending invitations](article:managing-pending-invitations)."),
    ],
  }),

  defineArticle({
    slug: "lessons-not-loading",
    title: "Lessons not loading",
    summary: "What to try when a lesson won't open or gets stuck.",
    categoryId: CAT,
    subcategoryId: "lessons",
    audiences: ["parent", "learner", "public"],
    productAreas: ["lessons", "troubleshooting"],
    tags: ["lessons not loading", "stuck", "won't open", "blank lesson", "loading"],
    related: ["offline-or-unstable-connection", "browser-compatibility", "tutor-unavailable"],
    blocks: [
      ol(
        "Check your internet connection — see [Offline or unstable connection](article:offline-or-unstable-connection).",
        "Refresh the page or restart the app.",
        "Update your browser or app — see [Browser compatibility](article:browser-compatibility).",
        "Sign out and back in to clear a stale session.",
      ),
      tip("If only one tutor is affected, see [Tutor unavailable](article:tutor-unavailable)."),
    ],
  }),

  defineArticle({
    slug: "tutor-unavailable",
    title: "Tutor unavailable",
    summary: "What to do when a tutor won't respond or appears offline.",
    categoryId: CAT,
    subcategoryId: "lessons",
    audiences: ["parent", "learner", "public"],
    productAreas: ["tutors", "troubleshooting"],
    tags: ["tutor unavailable", "tutor not responding", "tutor offline", "can't reach tutor"],
    related: ["locked-subject", "lessons-not-loading", "contact-support"],
    blocks: [
      ul(
        "Confirm it's not a **locked** tutor (a billing/access issue) — see [Locked subject](article:locked-subject).",
        "Check your connection and refresh.",
        "Try again in a few minutes in case of a temporary hiccup.",
      ),
      p("Persistent outages? Check the [system status](article:contact-support) link in the footer, then contact support if needed."),
    ],
  }),

  defineArticle({
    slug: "locked-subject",
    title: "Locked subject",
    summary: "Why a subject is locked and how to restore access.",
    categoryId: CAT,
    subcategoryId: "data",
    audiences: ["parent", "learner"],
    productAreas: ["tutors", "billing", "troubleshooting"],
    tags: ["locked subject", "subject locked", "can't access subject", "locked tutor"],
    related: ["locked-tutors-and-subjects", "billing-status-mismatch", "usage-limit-reached"],
    blocks: [
      p("A locked subject usually reflects your plan or your billing status. Free and Pro include a subset of subjects; **Premium** (and Enterprise) unlock everything — see [plans and what's included](article:plans-and-entitlements)."),
      p("See [Why is a tutor locked?](article:locked-tutors-and-subjects) for the full list of reasons and fixes, and [Billing status mismatch](article:billing-status-mismatch) if billing looks correct."),
    ],
  }),

  defineArticle({
    slug: "usage-limit-reached",
    title: "Usage limit reached",
    summary: "What a usage limit means and your options.",
    categoryId: CAT,
    subcategoryId: "data",
    audiences: ["parent", "learner"],
    productAreas: ["billing", "tutors", "troubleshooting"],
    tags: ["usage limit", "limit reached", "out of lessons", "weekly limit"],
    related: ["free-plan-usage-limits", "request-an-upgrade", "ask-a-parent-to-upgrade"],
    blocks: [
      p("If you reach a usage limit, access resumes per your plan's terms. See [Usage and weekly limits](article:free-plan-usage-limits)."),
      ul(
        "Parents can review the subscription and add access — see [Requesting an upgrade](article:request-an-upgrade).",
        "Learners can ask a parent — see [Asking a parent to upgrade](article:ask-a-parent-to-upgrade).",
      ),
    ],
  }),

  defineArticle({
    slug: "audio-or-microphone-problems",
    title: "Audio or microphone problems",
    summary: "Fix no sound, no read-aloud, or a mic that won't work.",
    categoryId: CAT,
    subcategoryId: "lessons",
    audiences: ["parent", "learner", "public"],
    productAreas: ["lessons", "troubleshooting"],
    tags: ["audio", "microphone", "mic", "no sound", "read aloud not working", "speech"],
    related: ["camera-permission-problems", "read-aloud", "browser-compatibility"],
    blocks: [
      ol(
        "Check device volume and that the right output is selected.",
        "Grant microphone permission when prompted (for speaking activities).",
        "Check browser/app permissions for audio and mic.",
        "Restart the app or browser and try again.",
      ),
      note("Read-aloud not speaking? Confirm it's enabled — see [Read-aloud](article:read-aloud)."),
    ],
  }),

  defineArticle({
    slug: "camera-permission-problems",
    title: "Camera or permission problems",
    summary: "Resolve camera and device-permission prompts where activities use them.",
    categoryId: CAT,
    subcategoryId: "lessons",
    audiences: ["parent", "learner", "public"],
    productAreas: ["lessons", "troubleshooting"],
    tags: ["camera", "permissions", "permission denied", "blocked", "allow access"],
    related: ["audio-or-microphone-problems", "browser-compatibility"],
    blocks: [
      p("Some activities request device permissions (for example, a camera for certain tasks). If you blocked a prompt by mistake, you can re-enable it."),
      ol(
        "Open your browser or device settings for AIVO.",
        "Allow the needed permission (camera, microphone).",
        "Reload the activity.",
      ),
      warn("Only grant permissions you're comfortable with. AIVO requests them only when an activity needs them."),
    ],
  }),

  defineArticle({
    slug: "mobile-sync-issues",
    title: "Mobile synchronization issues",
    summary: "Progress not syncing between phone, tablet, and web? Try this.",
    categoryId: CAT,
    subcategoryId: "lessons",
    audiences: ["parent", "learner", "public"],
    productAreas: ["mobile", "troubleshooting"],
    tags: ["sync", "mobile sync", "not syncing", "progress missing", "out of date"],
    related: ["offline-or-unstable-connection", "syncing-across-devices", "missing-learner"],
    blocks: [
      ol(
        "Confirm you're signed in to the same account on each device.",
        "Check your connection — sync needs internet — see [Offline or unstable connection](article:offline-or-unstable-connection).",
        "Open the app while online to let it sync, then check again.",
        "Update the app to the latest version.",
      ),
      note("Learn how cross-device sync works in [Syncing across devices](article:syncing-across-devices)."),
    ],
  }),

  defineArticle({
    slug: "offline-or-unstable-connection",
    title: "Offline or unstable connection",
    summary: "How AIVO behaves with a poor connection and how to recover.",
    categoryId: CAT,
    subcategoryId: "lessons",
    audiences: ["parent", "learner", "public"],
    productAreas: ["mobile", "troubleshooting"],
    tags: ["offline", "connection", "no internet", "unstable", "slow"],
    related: ["mobile-sync-issues", "lessons-not-loading", "offline-and-connectivity"],
    blocks: [
      p("AIVO needs an internet connection for live tutoring and to sync progress. On a weak connection, lessons may pause or load slowly."),
      ul(
        "Move closer to Wi-Fi or switch networks.",
        "Reconnect, then reopen the lesson — progress is saved.",
      ),
      p("See [Offline and connectivity](article:offline-and-connectivity) for what works with limited connectivity."),
    ],
  }),

  defineArticle({
    slug: "missing-learner",
    title: "Missing learner",
    summary: "A learner isn't showing up? Here's how to find them.",
    categoryId: CAT,
    subcategoryId: "data",
    audiences: ["parent", "teacher", "school_admin"],
    productAreas: ["family", "rostering", "troubleshooting"],
    tags: ["missing learner", "learner not showing", "can't find child", "no learner"],
    related: ["managing-multiple-learners", "school-roster-mismatch", "incorrect-role"],
    blocks: [
      ul(
        "Confirm you're signed in to the right account and role — see [Switching between roles](article:switching-between-roles).",
        "Parents: check the learner switcher — see [Managing multiple learners](article:managing-multiple-learners).",
        "Staff: the learner may not be in your roster/class — see [School roster mismatch](article:school-roster-mismatch).",
      ),
    ],
  }),

  defineArticle({
    slug: "incorrect-role",
    title: "Incorrect role",
    summary: "Seeing the wrong role or missing access? How to fix it.",
    categoryId: CAT,
    subcategoryId: "data",
    audiences: ["parent", "teacher", "therapist", "caregiver"],
    productAreas: ["rbac", "troubleshooting"],
    tags: ["incorrect role", "wrong role", "missing access", "permissions wrong"],
    related: ["switching-between-roles", "accepting-an-invitation", "parent-controlled-rbac"],
    blocks: [
      ul(
        "If you hold multiple roles, switch context — see [Switching between roles](article:switching-between-roles).",
        "If access is missing, the inviting parent or your org admin may need to grant it — see [Parent-controlled access (RBAC)](article:parent-controlled-rbac).",
        "Newly invited? Make sure you accepted with the invited email — see [Accepting an invitation](article:accepting-an-invitation).",
      ),
    ],
  }),

  defineArticle({
    slug: "billing-status-mismatch",
    title: "Billing status mismatch",
    summary: "Paid but still locked? Reconcile your billing status.",
    categoryId: CAT,
    subcategoryId: "data",
    audiences: ["parent"],
    productAreas: ["billing", "troubleshooting"],
    tags: ["billing mismatch", "paid but locked", "status", "access not restored"],
    related: ["failed-payments", "update-payment-information", "locked-tutors-and-subjects"],
    blocks: [
      ol(
        "Confirm the latest payment succeeded — see [Failed payments](article:failed-payments).",
        "Make sure your payment method is current — see [Updating payment information](article:update-payment-information).",
        "Sign out and back in to refresh entitlements.",
      ),
      tip("If access still doesn't match your billing, [contact support](contact) with your invoice and the learner affected — we'll reconcile it."),
    ],
  }),

  defineArticle({
    slug: "school-roster-mismatch",
    title: "School roster mismatch",
    summary: "Roster looks wrong after import or sync? Diagnose it.",
    categoryId: CAT,
    subcategoryId: "data",
    audiences: ["school_admin", "district_admin", "teacher"],
    productAreas: ["rostering", "troubleshooting"],
    tags: ["roster mismatch", "wrong roster", "missing students", "extra students", "sync"],
    related: ["rostering", "import-failure", "scim"],
    blocks: [
      ul(
        "Check your source of truth (SIS) — AIVO reflects what it receives — see [SIS integration](article:sis-integration).",
        "Confirm SCIM/roster sync ran successfully — see [SCIM](article:scim).",
        "For file imports, review rejected rows — see [Import failure](article:import-failure).",
      ),
      note("Roster changes can take a sync cycle to appear. If it persists, contact support with the school and the discrepancy."),
    ],
  }),

  defineArticle({
    slug: "sso-failure",
    title: "SSO failure",
    summary: "Single sign-on not working? Common causes and fixes.",
    categoryId: CAT,
    subcategoryId: "access",
    audiences: ["teacher", "school_admin", "district_admin", "learner"],
    productAreas: ["sso", "troubleshooting"],
    tags: ["sso failure", "sso not working", "single sign on error", "saml error", "can't sign in school"],
    related: ["sso", "login-problems", "troubleshooting-provisioning"],
    blocks: [
      ul(
        "Use your organization's sign-in path, not an email/password form.",
        "Confirm your account exists in your IdP and is assigned to AIVO.",
        "Admins: verify the SSO configuration — see [SSO](article:sso).",
      ),
      p("Admins troubleshooting a rollout: see [Troubleshooting provisioning](article:troubleshooting-provisioning)."),
    ],
  }),

  defineArticle({
    slug: "import-failure",
    title: "Import failure",
    summary: "An import was rejected or partly failed — how to fix it.",
    categoryId: CAT,
    subcategoryId: "data",
    audiences: ["school_admin", "district_admin"],
    productAreas: ["rostering", "troubleshooting"],
    tags: ["import failure", "import error", "csv error", "rejected rows", "upload failed"],
    related: ["learner-and-staff-imports", "rostering", "school-roster-mismatch"],
    blocks: [
      ol(
        "Use the latest import template so columns match.",
        "Fix flagged rows (missing required fields, bad formats, duplicates).",
        "Re-upload and review the preview before confirming.",
      ),
      p("See [Learner and staff imports](article:learner-and-staff-imports) for the full process."),
    ],
  }),

  defineArticle({
    slug: "browser-compatibility",
    title: "Browser compatibility",
    summary: "Supported browsers and how to fix browser-related glitches.",
    categoryId: CAT,
    subcategoryId: "lessons",
    audiences: ["parent", "learner", "teacher", "public"],
    productAreas: ["troubleshooting"],
    tags: ["browser", "compatibility", "supported browsers", "update browser", "chrome", "safari", "edge"],
    related: ["lessons-not-loading", "clear-stale-sessions"],
    blocks: [
      p("AIVO works best on current versions of major browsers. Older browsers may cause display or loading issues."),
      ul(
        "Update to the latest browser version.",
        "Try a different supported browser to isolate the issue.",
        "Disable interfering extensions, or use a private window.",
      ),
    ],
  }),

  defineArticle({
    slug: "clear-stale-sessions",
    title: "Clearing stale sessions safely",
    summary: "Resolve odd behavior caused by an out-of-date session.",
    categoryId: CAT,
    subcategoryId: "access",
    audiences: ["parent", "teacher", "therapist", "caregiver", "public"],
    productAreas: ["accounts", "security", "troubleshooting"],
    tags: ["stale session", "clear session", "sign out everywhere", "cache", "weird behavior"],
    related: ["manage-active-sessions", "signing-in-and-out", "login-problems"],
    blocks: [
      ol(
        "Sign out fully, then sign back in.",
        "Still odd? Sign out of all sessions — see [Managing active sessions](article:manage-active-sessions).",
        "Try a private/incognito window to rule out cached data.",
      ),
      warn("Avoid clearing all browser data unless needed — you'll be signed out everywhere. Signing out from AIVO is usually enough."),
    ],
  }),

  defineArticle({
    slug: "contact-support",
    title: "Contacting support",
    summary: "How to reach the AIVO support team and what to include.",
    categoryId: CAT,
    subcategoryId: "access",
    audiences: ["parent", "learner", "teacher", "therapist", "caregiver", "public"],
    productAreas: ["support", "troubleshooting"],
    tags: ["contact support", "how do i contact support", "help", "support", "get help"],
    related: ["login-problems", "billing-status-mismatch", "report-an-accessibility-issue"],
    blocks: [
      p("If the articles here don't solve it, our support team can help."),
      steps(
        { title: "Open Contact Support", text: "Go to [Contact Support](contact)." },
        { title: "Pick a topic", text: "Choosing the right topic routes you to the right team faster." },
        { title: "Describe the issue", text: "Include what happened, when, and any error text — but never passwords or payment details." },
      ),
      note("You'll get a request ID and a confirmation email. We usually reply within a few hours."),
    ],
  }),
];
