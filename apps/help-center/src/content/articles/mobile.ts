import { defineArticle } from "../define";
import { h2, p, ul, ol, steps, note, tip } from "../blocks";

const CAT = "mobile-tablet";

export const mobileArticles = [
  defineArticle({
    slug: "install-on-mobile-tablet",
    title: "Installing AIVO on mobile and tablet",
    summary: "Get the AIVO app on a phone or tablet and sign in.",
    categoryId: CAT,
    subcategoryId: "apps",
    audiences: ["parent", "learner", "public"],
    productAreas: ["mobile", "accounts"],
    tags: ["install", "download app", "mobile", "tablet", "ipad", "android", "app store"],
    related: ["signing-in-on-mobile", "syncing-across-devices", "mobile-accessibility"],
    blocks: [
      steps(
        { title: "Get the app", text: "Install the AIVO app from your device's app store, or use a supported mobile browser." },
        { title: "Open and sign in", text: "Sign in with your account — see [Signing in on mobile](article:signing-in-on-mobile)." },
        { title: "Start learning", text: "Your learners and progress sync automatically." },
      ),
      tip("Tablets are especially good for learners — bigger touch targets and full accessibility support. See [Mobile accessibility](article:mobile-accessibility)."),
    ],
  }),

  defineArticle({
    slug: "signing-in-on-mobile",
    title: "Signing in on mobile",
    summary: "Sign in on a phone or tablet, including with SSO.",
    categoryId: CAT,
    subcategoryId: "apps",
    audiences: ["parent", "learner", "teacher", "public"],
    productAreas: ["mobile", "accounts"],
    tags: ["sign in mobile", "login app", "mobile login", "sso mobile"],
    related: ["signing-in-and-out", "sso-failure", "syncing-across-devices"],
    blocks: [
      p("Sign in on mobile the same way you do on the web — with your email and password, or single sign-on if your organization provides it."),
      p("Trouble signing in? See [Login problems](article:login-problems) or, for school accounts, [SSO failure](article:sso-failure)."),
    ],
  }),

  defineArticle({
    slug: "syncing-across-devices",
    title: "Syncing across devices",
    summary: "How your account and progress stay in sync everywhere.",
    categoryId: CAT,
    subcategoryId: "onthego",
    audiences: ["parent", "learner", "public"],
    productAreas: ["mobile", "accounts"],
    tags: ["sync", "across devices", "progress sync", "switch device"],
    related: ["mobile-sync-issues", "using-aivo-web-mobile-tablet", "offline-and-connectivity"],
    blocks: [
      p("When you're signed in and online, AIVO syncs learners, settings, and progress across web, mobile, and tablet."),
      p("Sync not working? See [Mobile synchronization issues](article:mobile-sync-issues)."),
    ],
  }),

  defineArticle({
    slug: "offline-and-connectivity",
    title: "Offline and connectivity",
    summary: "What works with limited connectivity and how AIVO recovers.",
    categoryId: CAT,
    subcategoryId: "onthego",
    audiences: ["parent", "learner", "public"],
    productAreas: ["mobile"],
    tags: ["offline", "connectivity", "no internet", "limited connection"],
    related: ["offline-or-unstable-connection", "syncing-across-devices"],
    blocks: [
      p("Live tutoring and syncing need an internet connection. With a weak connection, lessons may pause or load slowly, and progress syncs once you're back online."),
      p("For recovery steps, see [Offline or unstable connection](article:offline-or-unstable-connection)."),
    ],
  }),

  defineArticle({
    slug: "mobile-accessibility",
    title: "Mobile accessibility",
    summary: "Accessibility features on phones and tablets.",
    categoryId: CAT,
    subcategoryId: "onthego",
    audiences: ["parent", "learner", "therapist", "public"],
    productAreas: ["accessibility", "mobile"],
    tags: ["mobile accessibility", "tablet accessibility", "screen reader", "read aloud", "aac"],
    related: ["tablet-accessibility", "manage-accessibility-settings", "aac-support"],
    blocks: [
      p("AIVO's accessibility supports work on mobile and tablet, and integrate with your device's built-in accessibility features."),
      ul(
        "Read-aloud and captions. Built with accessibility in mind: tell us which assistive technology your child uses.",
        "Large text, high contrast, and reduced motion.",
        "AAC, switch, and eye-gaze setups — see [Tablet accessibility](article:tablet-accessibility).",
      ),
      p("Turn supports on in [Managing accessibility settings](article:manage-accessibility-settings)."),
    ],
  }),
];
