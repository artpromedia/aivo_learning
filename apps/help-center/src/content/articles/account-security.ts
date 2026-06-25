import { defineArticle } from "../define";
import { h2, p, ul, ol, steps, note, tip, warn } from "../blocks";

const CAT = "account-security";

export const accountSecurityArticles = [
  defineArticle({
    slug: "keep-your-account-secure",
    title: "Keeping your account secure",
    summary: "Simple steps to protect your AIVO account and your learner's data.",
    categoryId: CAT,
    subcategoryId: "secure",
    audiences: ["parent", "teacher", "therapist", "caregiver", "public"],
    productAreas: ["security", "accounts"],
    tags: ["security", "secure account", "protect", "safety", "best practices"],
    related: ["multi-factor-authentication", "manage-active-sessions", "reset-a-password"],
    blocks: [
      p("A few habits keep your account — and your learner's data — safe."),
      ul(
        "Use a strong, unique password — see [Resetting a password](article:reset-a-password).",
        "Turn on multi-factor authentication — see [Multi-factor authentication](article:multi-factor-authentication).",
        "Sign out on shared devices and review active sessions.",
        "Never share passwords; AIVO will never ask for your password by email.",
      ),
      warn("If you think your account is compromised, change your password immediately and review sessions — see [Managing active sessions](article:manage-active-sessions). Then [contact support](contact)."),
    ],
  }),

  defineArticle({
    slug: "multi-factor-authentication",
    title: "Multi-factor authentication (MFA)",
    summary: "Add a second step at sign-in for stronger protection.",
    categoryId: CAT,
    subcategoryId: "secure",
    audiences: ["parent", "teacher", "therapist", "public"],
    productAreas: ["security", "accounts"],
    tags: ["mfa", "2fa", "two factor", "multi factor", "authentication", "verification code"],
    related: ["keep-your-account-secure", "reset-a-password", "login-problems"],
    blocks: [
      p("Multi-factor authentication (MFA) asks for a second proof of identity — usually a one-time code — so a password alone isn't enough to sign in."),
      steps(
        { title: "Open security settings", text: "From your account, go to **Security**." },
        { title: "Enable MFA", text: "Follow the prompts to set up your second factor." },
        { title: "Save backup options", text: "Keep any backup codes somewhere safe." },
      ),
      note("Using SSO through a school or district? MFA may be managed by your organization's identity provider."),
    ],
  }),

  defineArticle({
    slug: "manage-active-sessions",
    title: "Managing active sessions",
    summary: "See where you're signed in and sign out remotely.",
    categoryId: CAT,
    subcategoryId: "secure",
    audiences: ["parent", "teacher", "therapist", "public"],
    productAreas: ["security", "accounts"],
    tags: ["sessions", "active sessions", "devices", "sign out everywhere", "remote sign out"],
    related: ["clear-stale-sessions", "keep-your-account-secure", "signing-in-and-out"],
    blocks: [
      p("Active sessions show where your account is signed in. You can end sessions you don't recognize."),
      ul(
        "Review devices and locations from **Security**.",
        "Sign out a specific session, or all sessions at once.",
      ),
      tip("If something looks off, sign out everywhere and reset your password — see [Clearing stale sessions safely](article:clear-stale-sessions)."),
    ],
  }),
];
