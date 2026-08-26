/**
 * PATCH for apps/web/tailwind.config.ts — merge these into `theme.extend`.
 *
 * Every value resolves to a CSS variable emitted by @aivo/design-tokens from
 * the entries in packages/design-tokens/tokens.marketing.patch.json. No hex
 * literals: scripts/ci/check-design-system.mjs rejects them, and the mobile
 * theme compiles from the same source.
 *
 * Variable naming below follows the generator's existing flat convention
 * (`--aivo-primary`, `--shadow-purple`, `--radius-3xl`). If your generator
 * emits a different shape for nested groups, adjust the var names here only —
 * component code references the UTILITY names, never the variables.
 */
export const marketingThemeExtend = {
  colors: {
    // Marketing surfaces
    hero: "var(--marketing-hero-surface)",
    "platform-deep": "var(--marketing-platform-surface)",
    "card-selected": "var(--marketing-card-selected-bg)",
    footer: {
      DEFAULT: "var(--marketing-footer-surface)",
      fg: "var(--marketing-footer-fg)",
    },
    "header-surface": "var(--header-surface)",
    // Glass system for dark sections
    glass: {
      DEFAULT: "var(--glass-fill)",
      weak: "var(--glass-fill-weak)",
      faint: "var(--glass-fill-faint)",
      fg: "var(--glass-fg)",
      "fg-muted": "var(--glass-fg-muted)",
      "fg-faint": "var(--glass-fg-faint)",
      scrim: "var(--glass-scrim)",
    },
  },
  borderColor: {
    glass: "var(--glass-border)",
    "glass-weak": "var(--glass-border-weak)",
    "glass-faint": "var(--glass-border-faint)",
    "glass-cta": "var(--glass-border-cta)",
  },
  boxShadow: {
    selected: "var(--shadow-selected)",
  },
  backgroundImage: {
    "hero-glow-violet": "radial-gradient(circle, var(--hero-glow-violet), transparent 65%)",
    "hero-glow-cyan": "radial-gradient(circle, var(--hero-glow-cyan), transparent 65%)",
    "hero-glow-violet-soft": "radial-gradient(circle, var(--hero-glow-violet-soft), transparent 65%)",
    "hero-glow-cyan-soft": "radial-gradient(circle, var(--hero-glow-cyan-soft), transparent 65%)",
    "hero-glow-violet-light": "radial-gradient(circle, var(--hero-glow-violet-light), transparent 65%)",
  },
  fontSize: {
    // Container-relative (cqw). Requires `@container` on the section wrapper.
    "hero-h1": ["var(--type-hero-h1)", { lineHeight: "1.08", letterSpacing: "-0.02em" }],
    "page-h1": ["var(--type-page-h1)", { lineHeight: "1.1", letterSpacing: "-0.015em" }],
    "page-h1-compact": ["var(--type-page-h1-compact)", { lineHeight: "1.12" }],
    "section-h2": ["var(--type-section-h2)", { lineHeight: "1.15", letterSpacing: "-0.01em" }],
    "section-h2-sub": ["var(--type-section-h2-sub)", { lineHeight: "1.15" }],
    "hero-body": ["var(--type-hero-body)", { lineHeight: "1.65" }],
  },
  spacing: {
    "section-y": "var(--space-section-y)",
    "section-y-sub": "var(--space-section-y-sub)",
    "hero-y": "var(--space-hero-y)",
    "hero-y-sub": "var(--space-hero-y-sub)",
    "header-h": "var(--size-header-h)",
    "header-h-compact": "var(--size-header-h-compact)",
  },
  maxWidth: {
    "marketing-home": "var(--container-marketing-home)",
    "marketing-page": "var(--container-marketing-page)",
    "marketing-narrow": "var(--container-marketing-narrow)",
    "marketing-prose": "var(--container-marketing-prose)",
    "marketing-tour": "var(--container-marketing-tour)",
  },
  width: {
    drawer: "var(--size-drawer-w)",
    megamenu: "var(--size-megamenu-w)",
    consent: "var(--size-consent-w)",
  },
} as const;

/**
 * Also enable container queries so the `cqw` type scale resolves. Tailwind v4
 * ships `@container` support natively; on v3 add @tailwindcss/container-queries.
 */
