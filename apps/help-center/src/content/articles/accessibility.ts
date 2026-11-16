import { defineArticle } from "../define";
import { h2, p, ul, ol, steps, note, tip, warn, privacy } from "../blocks";

const CAT = "accessibility";

export const accessibilityArticles = [
  defineArticle({
    slug: "manage-accessibility-settings",
    title: "Managing accessibility settings",
    summary: "Turn on the accessibility supports your learner needs — they apply across tutors and lessons.",
    categoryId: CAT,
    subcategoryId: "display",
    audiences: ["parent", "learner", "teacher", "therapist", "public"],
    productAreas: ["accessibility"],
    tags: ["accessibility settings", "how do i manage accessibility settings", "accommodations", "settings", "supports"],
    related: ["accessibility-during-lessons", "read-aloud", "aac-support", "switch-and-eye-gaze-access"],
    blocks: [
      p("Aivo's accessibility supports are designed for learners with diverse accessibility and sensory needs, including disabled learners. Turn on what helps; settings persist across tutors, lessons, and devices when signed in."),
      steps(
        { title: "Open settings", text: "From the dashboard (parent) or the learner's space, open **Accessibility**." },
        { title: "Choose supports", text: "Enable display, motion, input, audio, and communication options as needed." },
        { title: "Save", text: "Supports apply immediately and stay on next time." },
      ),
      h2("What you can turn on"),
      ul(
        "Display: [high contrast](article:high-contrast), [large text](article:large-text), [reduced motion](article:reduced-motion).",
        "Audio: [read-aloud](article:read-aloud) and [captions](article:captions).",
        "Input: [keyboard navigation](article:keyboard-navigation), [switch and eye-gaze access](article:switch-and-eye-gaze-access).",
        "Communication: [AAC support](article:aac-support) and [partner-assisted response](article:partner-assisted-response).",
        "[Sensory modes](article:sensory-modes) for calmer or higher-contrast experiences.",
      ),
      tip("Parents can set these as defaults for a learner — see [Managing accessibility preferences](article:manage-accessibility-preferences)."),
    ],
  }),

  defineArticle({
    slug: "screen-reader-support",
    title: "Screen-reader support",
    summary: "How Aivo works with screen readers.",
    categoryId: CAT,
    subcategoryId: "display",
    audiences: ["parent", "learner", "teacher", "therapist", "public"],
    productAreas: ["accessibility"],
    tags: ["screen reader", "assistive technology", "blind"],
    related: ["keyboard-navigation", "manage-accessibility-settings", "report-an-accessibility-issue"],
    blocks: [
      p("Aivo is built with semantic structure, labels, and landmarks so screen readers can navigate headings, links, forms, and lessons."),
      ul(
        "Works with common screen readers on web, mobile, and tablet.",
        "Headings and landmarks make pages easy to scan.",
        "Interactive elements are properly labeled.",
      ),
      p("If something isn't announced correctly, please tell us — see [Reporting an accessibility issue](article:report-an-accessibility-issue)."),
    ],
  }),

  defineArticle({
    slug: "keyboard-navigation",
    title: "Keyboard navigation",
    summary: "Use Aivo entirely with a keyboard.",
    categoryId: CAT,
    subcategoryId: "display",
    audiences: ["parent", "learner", "teacher", "public"],
    productAreas: ["accessibility"],
    tags: ["keyboard", "navigation", "tab", "focus", "no mouse"],
    related: ["switch-and-eye-gaze-access", "screen-reader-support", "manage-accessibility-settings"],
    blocks: [
      p("Every interactive part of Aivo is reachable and operable with a keyboard, with a visible focus indicator so you always know where you are."),
      ul(
        "Tab/Shift+Tab to move; Enter/Space to activate.",
        "A skip-to-content link jumps past navigation.",
        "Menus, dialogs, and search suggestions are keyboard-operable.",
      ),
    ],
  }),

  defineArticle({
    slug: "reduced-motion",
    title: "Reduced motion",
    summary: "Minimize animation for comfort and focus.",
    categoryId: CAT,
    subcategoryId: "display",
    audiences: ["parent", "learner", "public"],
    productAreas: ["accessibility"],
    tags: ["reduced motion", "animation", "motion sensitivity", "vestibular"],
    related: ["sensory-modes", "manage-accessibility-settings"],
    blocks: [
      p("Reduced motion limits non-essential animation, which helps with motion sensitivity and focus."),
      note("Aivo also respects your device's system 'reduce motion' setting automatically."),
    ],
  }),

  defineArticle({
    slug: "high-contrast",
    title: "High contrast",
    summary: "Increase contrast for easier reading.",
    categoryId: CAT,
    subcategoryId: "display",
    audiences: ["parent", "learner", "public"],
    productAreas: ["accessibility"],
    tags: ["high contrast", "contrast", "low vision", "colors"],
    related: ["large-text", "sensory-modes", "manage-accessibility-settings"],
    blocks: [
      p("High-contrast mode boosts the contrast between text and background to improve legibility, especially for low-vision learners."),
    ],
  }),

  defineArticle({
    slug: "large-text",
    title: "Large text",
    summary: "Increase text size without breaking the layout.",
    categoryId: CAT,
    subcategoryId: "display",
    audiences: ["parent", "learner", "public"],
    productAreas: ["accessibility"],
    tags: ["large text", "font size", "zoom", "bigger text", "low vision"],
    related: ["high-contrast", "manage-accessibility-settings"],
    blocks: [
      p("Increase text size for comfortable reading. Aivo's layouts reflow so content stays usable when text is enlarged or the page is zoomed."),
      note("You can also zoom your browser to 200% — Aivo remains usable with no loss of content or function."),
    ],
  }),

  defineArticle({
    slug: "captions",
    title: "Captions",
    summary: "Captions for spoken and audio content.",
    categoryId: CAT,
    subcategoryId: "display",
    audiences: ["parent", "learner", "public"],
    productAreas: ["accessibility"],
    tags: ["captions", "subtitles", "deaf", "hard of hearing", "transcript"],
    related: ["read-aloud", "manage-accessibility-settings"],
    blocks: [
      p("Captions present spoken and audio content as text, supporting deaf and hard-of-hearing learners and anyone who prefers reading along."),
    ],
  }),

  defineArticle({
    slug: "read-aloud",
    title: "Read-aloud",
    summary: "Have lessons and text read aloud.",
    categoryId: CAT,
    subcategoryId: "display",
    audiences: ["parent", "learner", "public"],
    productAreas: ["accessibility"],
    tags: ["read aloud", "text to speech", "tts", "audio", "dyslexia"],
    related: ["captions", "manage-accessibility-settings", "accessibility-during-lessons"],
    blocks: [
      p("Read-aloud speaks on-screen text, supporting emerging readers, learners who benefit from text-to-speech, and anyone who learns well by listening."),
      tip("Combine read-aloud with large text for a multi-sensory reading experience."),
    ],
  }),

  defineArticle({
    slug: "aac-support",
    title: "AAC support",
    summary: "Use augmentative and alternative communication with Aivo.",
    categoryId: CAT,
    subcategoryId: "aac",
    audiences: ["parent", "learner", "therapist", "public"],
    productAreas: ["accessibility"],
    tags: ["aac", "communication device", "augmentative", "alternative communication", "symbols", "nonverbal"],
    related: ["switch-and-eye-gaze-access", "partner-assisted-response", "manage-accessibility-settings"],
    blocks: [
      p("Aivo supports augmentative and alternative communication (AAC) so learners who communicate without typical speech can take part fully."),
      ul(
        "Compatible with AAC approaches for input and responses.",
        "Works alongside switch and eye-gaze access.",
        "Lessons accept alternative response methods.",
      ),
      privacy("Communication needs are personal. Configure what works for your learner; you control these settings."),
    ],
  }),

  defineArticle({
    slug: "switch-and-eye-gaze-access",
    title: "Switch and eye-gaze access",
    summary: "Interact with Aivo using switches or eye-gaze.",
    categoryId: CAT,
    subcategoryId: "aac",
    audiences: ["parent", "learner", "therapist", "public"],
    productAreas: ["accessibility"],
    tags: ["switch access", "eye gaze", "eye tracking", "single switch", "scanning", "motor"],
    related: ["aac-support", "partner-assisted-response", "keyboard-navigation"],
    blocks: [
      p("Aivo supports switch access and eye-gaze-compatible interactions for learners with motor differences, so lessons are operable without a mouse or touch."),
      ul(
        "Switch scanning to select and activate.",
        "Eye-gaze-compatible targets and interactions.",
        "Generous, accessible hit targets.",
      ),
    ],
  }),

  defineArticle({
    slug: "partner-assisted-response",
    title: "Partner-assisted response",
    summary: "How a partner can help a learner respond.",
    categoryId: CAT,
    subcategoryId: "aac",
    audiences: ["parent", "caregiver", "therapist"],
    productAreas: ["accessibility"],
    tags: ["partner assisted", "partner-assisted scanning", "support person", "respond together"],
    related: ["aac-support", "switch-and-eye-gaze-access"],
    blocks: [
      p("Partner-assisted response lets a trusted partner help a learner indicate choices — useful for learners who are building independent access or who use partner-assisted scanning."),
      note("The partner supports the learner's own choices; Aivo is designed to keep the learner at the center."),
    ],
  }),

  defineArticle({
    slug: "sensory-modes",
    title: "Sensory modes",
    summary: "Calmer or higher-contrast experiences for sensory needs.",
    categoryId: CAT,
    subcategoryId: "display",
    audiences: ["parent", "learner", "therapist", "public"],
    productAreas: ["accessibility"],
    tags: ["sensory", "calm mode", "focus mode", "overstimulation", "sensory mode"],
    related: ["reduced-motion", "high-contrast", "manage-accessibility-settings"],
    blocks: [
      p("Sensory modes adjust color, contrast, and motion to reduce overstimulation or sharpen focus, supporting sensory-sensitive learners."),
      ul(
        "Calm mode softens visuals and motion.",
        "High-contrast/focus options reduce distraction.",
      ),
    ],
  }),

  defineArticle({
    slug: "tablet-accessibility",
    title: "Tablet accessibility",
    summary: "Accessibility on tablets, including touch and AAC.",
    categoryId: CAT,
    subcategoryId: "aac",
    audiences: ["parent", "learner", "therapist", "public"],
    productAreas: ["accessibility", "mobile"],
    tags: ["tablet", "ipad", "touch", "accessibility", "aac on tablet"],
    related: ["aac-support", "switch-and-eye-gaze-access", "mobile-accessibility"],
    blocks: [
      p("Tablets are a great fit for many learners: larger touch targets, full read-aloud and caption support, and compatibility with AAC, switch, and eye-gaze setups."),
      p("See also [Mobile accessibility](article:mobile-accessibility)."),
    ],
  }),

  defineArticle({
    slug: "report-an-accessibility-issue",
    title: "Reporting an accessibility issue",
    summary: "Tell us about an accessibility barrier so we can fix it.",
    categoryId: CAT,
    subcategoryId: "reporting",
    audiences: ["parent", "learner", "teacher", "therapist", "public"],
    productAreas: ["accessibility", "support"],
    tags: ["report accessibility", "accessibility issue", "barrier", "bug", "feedback"],
    related: ["request-vpat-or-conformance-report", "contact-support", "accessibility-documentation"],
    blocks: [
      p("Accessibility is never 'done.' If you hit a barrier, please report it — your feedback directly improves Aivo."),
      steps(
        { title: "Open Contact Support", text: "Use [Contact Support](contact) and choose the **Accessibility** topic." },
        { title: "Describe the barrier", text: "Tell us the page, what you were using (e.g., a screen reader), and what happened." },
      ),
      warn("Please don't include passwords or sensitive personal details in your report."),
    ],
  }),

  defineArticle({
    slug: "request-vpat-or-conformance-report",
    title: "Requesting a VPAT or accessibility conformance report",
    summary: "Get Aivo's accessibility conformance documentation for procurement.",
    categoryId: CAT,
    subcategoryId: "reporting",
    audiences: ["school_admin", "district_admin", "public"],
    productAreas: ["accessibility"],
    tags: ["vpat", "conformance report", "accessibility documentation", "procurement", "wcag"],
    related: ["accessibility-documentation", "report-an-accessibility-issue", "contact-sales"],
    blocks: [
      p("Aivo can provide accessibility conformance documentation (such as a VPAT) to support procurement and accessibility reviews."),
      p("Use [Contact Support](contact) and choose the **Accessibility** or **Sales / Enterprise** topic to request the current report."),
    ],
  }),
];
