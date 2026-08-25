import type { Config } from "tailwindcss";

/**
 * AIVO design tokens → Tailwind theme.
 * Every value resolves to a CSS variable emitted by @aivo/design-tokens
 * (packages/design-tokens/tokens.json → src/generated/tokens.css, imported in
 * src/app/layout.tsx) — the same source apps/mobile compiles its theme from.
 * Tailwind's default palette stays enabled because the designs use exact
 * Tailwind hexes (slate/violet/red/amber/emerald…) for state surfaces.
 */
const config: Config = {
  content: ["./src/**/*.{ts,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        // brand
        primary: {
          DEFAULT: "var(--aivo-primary)",
          light: "var(--aivo-primary-light)",
          dark: "var(--aivo-primary-dark)",
        },
        secondary: "var(--aivo-secondary)",
        accent: "var(--aivo-accent)",
        success: "var(--aivo-success)",
        warning: "var(--aivo-warning)",
        error: "var(--aivo-error)",
        info: "var(--aivo-info)",
        // semantic surfaces
        canvas: "var(--canvas)",
        "canvas-cool": "var(--canvas-cool)",
        surface: {
          DEFAULT: "var(--aivo-surface)",
          hover: "var(--aivo-surface-hover)",
          dark: "var(--aivo-surface-dark)",
        },
        card: "var(--card)",
        // semantic foreground
        ink: {
          DEFAULT: "var(--fg-1)",
          2: "var(--fg-2)",
          inverse: "var(--fg-inverse)",
        },
        muted: {
          DEFAULT: "var(--fg-3)",
          strong: "var(--fg-2)",
          faint: "var(--fg-4)",
        },
        // tutor palette (14)
        tutor: {
          nova: "var(--tutor-nova)",
          sage: "var(--tutor-sage)",
          spark: "var(--tutor-spark)",
          chrono: "var(--tutor-chrono)",
          pixel: "var(--tutor-pixel)",
          echo: "var(--tutor-echo)",
          harmony: "var(--tutor-harmony)",
          atlas: "var(--tutor-atlas)",
          cadence: "var(--tutor-cadence)",
          vigor: "var(--tutor-vigor)",
          lingua: "var(--tutor-lingua)",
          forge: "var(--tutor-forge)",
          compass: "var(--tutor-compass)",
          muse: "var(--tutor-muse)",
        },
        // marketing surfaces (design_handoff_marketing_gtm)
        hero: "var(--marketing-hero-surface)",
        "platform-deep": "var(--marketing-platform-surface)",
        "card-selected": "var(--marketing-card-selected-bg)",
        footer: {
          DEFAULT: "var(--marketing-footer-surface)",
          fg: "var(--marketing-footer-fg)",
        },
        "header-surface": "var(--header-surface)",
        // glass system for dark marketing sections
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
        DEFAULT: "var(--border-default)",
        subtle: "var(--border-subtle)",
        default: "var(--border-default)",
        glass: "var(--glass-border)",
        "glass-weak": "var(--glass-border-weak)",
        "glass-faint": "var(--glass-border-faint)",
        "glass-cta": "var(--glass-border-cta)",
      },
      fontFamily: {
        // Semantic names from the type decision record (03). `heading`/`body`/
        // `rounded` are the historical aliases and stay wired to the same vars.
        display: "var(--font-display)",
        "body-adult": "var(--font-body-adult)",
        "body-learner": "var(--font-body-learner)",
        heading: "var(--font-heading)",
        body: "var(--font-body)",
        rounded: "var(--font-rounded)",
        mono: "var(--font-mono)",
        sans: "var(--font-body)",
      },
      fontSize: {
        xs: "var(--fs-xs)",
        sm: "var(--fs-sm)",
        base: "var(--fs-base)",
        lg: "var(--fs-lg)",
        xl: "var(--fs-xl)",
        "2xl": "var(--fs-2xl)",
        "3xl": "var(--fs-3xl)",
        "4xl": "var(--fs-4xl)",
        "5xl": "var(--fs-5xl)",
        "6xl": "var(--fs-6xl)",
        // container-relative (cqw) marketing scale — requires @container on the wrapper
        "hero-h1": ["var(--type-hero-h1)", { lineHeight: "1.08", letterSpacing: "-0.02em" }],
        "page-h1": ["var(--type-page-h1)", { lineHeight: "1.1", letterSpacing: "-0.015em" }],
        "page-h1-compact": ["var(--type-page-h1-compact)", { lineHeight: "1.12" }],
        "section-h2": ["var(--type-section-h2)", { lineHeight: "1.15", letterSpacing: "-0.01em" }],
        "section-h2-sub": ["var(--type-section-h2-sub)", { lineHeight: "1.15" }],
        "hero-body": ["var(--type-hero-body)", { lineHeight: "1.65" }],
      },
      borderRadius: {
        sm: "var(--radius-sm)",
        md: "var(--radius-md)",
        lg: "var(--radius-lg)",
        xl: "var(--radius-xl)",
        "2xl": "var(--radius-2xl)",
        "3xl": "var(--radius-3xl)",
        card: "var(--radius-3xl)",
        input: "var(--radius-xl)",
        pill: "var(--radius-full)",
        full: "var(--radius-full)",
      },
      boxShadow: {
        sm: "var(--shadow-sm)",
        md: "var(--shadow-md)",
        lg: "var(--shadow-lg)",
        xl: "var(--shadow-xl)",
        "2xl": "var(--shadow-2xl)",
        card: "var(--shadow-card)",
        modal: "var(--shadow-modal)",
        auth: "var(--shadow-auth)",
        purple: "var(--shadow-purple)",
        "purple-lg": "var(--shadow-purple-lg)",
        selected: "var(--shadow-selected)",
      },
      spacing: {
        "token-xs": "var(--s-xs)",
        "token-sm": "var(--s-sm)",
        "token-md": "var(--s-md)",
        "token-lg": "var(--s-lg)",
        "token-xl": "var(--s-xl)",
        "token-2xl": "var(--s-2xl)",
        "token-3xl": "var(--s-3xl)",
        "token-4xl": "var(--s-4xl)",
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
      backgroundImage: {
        "gradient-primary": "linear-gradient(90deg, var(--grad-primary-from), var(--grad-primary-to))",
        "gradient-primary-br": "linear-gradient(135deg, var(--grad-primary-from), var(--grad-primary-to))",
        "hero-glow-violet": "radial-gradient(circle, var(--hero-glow-violet), transparent 65%)",
        "hero-glow-cyan": "radial-gradient(circle, var(--hero-glow-cyan), transparent 65%)",
        "hero-glow-violet-soft": "radial-gradient(circle, var(--hero-glow-violet-soft), transparent 65%)",
        "hero-glow-cyan-soft": "radial-gradient(circle, var(--hero-glow-cyan-soft), transparent 65%)",
        "hero-glow-violet-light": "radial-gradient(circle, var(--hero-glow-violet-light), transparent 65%)",
      },
      transitionTimingFunction: {
        out: "var(--ease-out)",
        "in-out": "var(--ease-in-out)",
      },
      transitionDuration: {
        fast: "200ms",
        base: "300ms",
        slow: "600ms",
      },
      keyframes: {
        shimmer: {
          "0%": { backgroundPosition: "-400px 0" },
          "100%": { backgroundPosition: "400px 0" },
        },
        spin: { to: { transform: "rotate(360deg)" } },
        floaty: {
          "0%,100%": { transform: "translateY(0)" },
          "50%": { transform: "translateY(-10px)" },
        },
        wiggle: {
          "0%, 100%": { transform: "translateX(0)" },
          "25%": { transform: "translateX(-7px)" },
          "75%": { transform: "translateX(7px)" },
        },
        "pop-in": {
          "0%": { opacity: "0", transform: "scale(0.96) translateY(6px)" },
          "100%": { opacity: "1", transform: "scale(1) translateY(0)" },
        },
        "fade-in": {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
        "pulse-soft": {
          "0%,100%": { opacity: "1" },
          "50%": { opacity: "0.4" },
        },
        "slide-in-up": {
          "0%": { opacity: "0", transform: "translateY(6px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
      },
      animation: {
        shimmer: "shimmer 1.4s linear infinite",
        spin: "spin 0.8s linear infinite",
        floaty: "floaty 6s ease-in-out infinite",
        "pop-in": "pop-in 200ms var(--ease-out) both",
        wiggle: "wiggle 400ms ease both",
        "fade-in": "fade-in 200ms var(--ease-out) both",
        "pulse-soft": "pulse-soft 1.6s ease-in-out infinite",
        "slide-in-up": "slide-in-up 400ms var(--ease-out) both",
      },
    },
  },
  plugins: [],
};

export default config;
