import type { Config } from "tailwindcss";
import { WEB_VARS } from "@aivo/design-tokens";

const webVars = WEB_VARS as Record<string, string>;

function withAlphaColors<T>(colors: T): T {
  if (typeof colors === "string") {
    const variable = /^var\((--[\w-]+)\)$/.exec(colors)?.[1];
    if (!variable) return colors as T;
    if (!webVars[`${variable}-rgb`]) {
      throw new Error(`Missing generated RGB channel for runtime color ${variable}`);
    }
    const alpha = webVars[`${variable}-alpha`];
    const expression =
      alpha && alpha !== "1"
        ? `rgb(var(${variable}-rgb) / calc(var(${variable}-alpha) * <alpha-value>))`
        : `rgb(var(${variable}-rgb) / <alpha-value>)`;
    return expression as T;
  }
  if (colors && typeof colors === "object") {
    return Object.fromEntries(
      Object.entries(colors).map(([key, value]) => [key, withAlphaColors(value)]),
    ) as T;
  }
  return colors;
}

/**
 * AIVO design tokens → Tailwind theme.
 * Every value resolves to a CSS variable emitted by @aivo/design-tokens
 * (packages/design-tokens/tokens.json → src/generated/tokens.css, imported in
 * src/app/layout.tsx) — the same source apps/mobile compiles its theme from.
 * Runtime colors use generated RGB channels so Tailwind opacity modifiers keep
 * working when the workspace theme changes.
 */
const config: Config = {
  content: [
    "./src/**/*.{ts,tsx,mdx}",
    "../../packages/case-study-kit/src/**/*.{ts,tsx}",
    // The shared dashboard parts (D14) style themselves with CSS files, but
    // scan them too so a utility class used there is never purged.
    "../../packages/admin-ui/src/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: withAlphaColors({
        slate: {
          50: "var(--slate-50)",
          100: "var(--slate-100)",
          200: "var(--slate-200)",
          300: "var(--slate-300)",
          400: "var(--slate-400)",
          500: "var(--slate-500)",
          600: "var(--slate-600)",
          700: "var(--slate-700)",
          800: "var(--slate-800)",
          900: "var(--slate-900)",
          950: "var(--slate-900)",
        },
        gray: {
          50: "var(--slate-50)",
          100: "var(--slate-100)",
          200: "var(--slate-200)",
          300: "var(--slate-300)",
          400: "var(--slate-400)",
          500: "var(--slate-500)",
          600: "var(--slate-600)",
          700: "var(--slate-700)",
          800: "var(--slate-800)",
          900: "var(--slate-900)",
          950: "var(--slate-900)",
        },
        violet: {
          50: "var(--brand-50)",
          100: "var(--brand-100)",
          200: "var(--brand-200)",
          300: "var(--brand-300)",
          400: "var(--brand-400)",
          500: "var(--brand-500)",
          600: "var(--brand-600)",
          700: "var(--brand-700)",
          800: "var(--brand-800)",
          900: "var(--brand-900)",
          950: "var(--brand-900)",
        },
        purple: {
          50: "var(--brand-50)",
          100: "var(--brand-100)",
          200: "var(--brand-200)",
          300: "var(--brand-300)",
          400: "var(--brand-400)",
          500: "var(--brand-500)",
          600: "var(--brand-600)",
          700: "var(--brand-700)",
          800: "var(--brand-800)",
          900: "var(--brand-900)",
          950: "var(--brand-900)",
        },
        indigo: {
          50: "var(--brand-50)",
          100: "var(--brand-100)",
          200: "var(--brand-200)",
          300: "var(--brand-300)",
          400: "var(--brand-400)",
          500: "var(--brand-500)",
          600: "var(--brand-600)",
          700: "var(--brand-700)",
          800: "var(--brand-800)",
          900: "var(--brand-900)",
          950: "var(--brand-900)",
        },
        // brand
        brand: {
          wash: "var(--brand-wash)",
        },
        primary: {
          DEFAULT: "var(--aivo-primary)",
          light: "var(--aivo-primary-light)",
          dark: "var(--aivo-primary-dark)",
        },
        action: {
          DEFAULT: "var(--action-bg)",
          hover: "var(--action-hover)",
          fg: "var(--action-fg)",
        },
        // The approved focus colour (D1). `ring-focus` and `outline-focus` are the
        // only focus utilities that name a colour; a brand colour on a focus
        // ring is refused by scripts/ci/check-design-ratchets.mjs.
        focus: "var(--focus-ring-color)",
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
        // customer workspace family (tokens.json root.workspace)
        ws: {
          canvas: "var(--workspace-canvas)",
          panel: "var(--workspace-panel)",
          "panel-strong": "var(--workspace-panel-strong)",
          border: "var(--workspace-border)",
          pill: "var(--workspace-pill-active)",
          "pill-fg": "var(--workspace-pill-active-fg)",
          "pill-hover": "var(--workspace-pill-hover)",
        },
        series: {
          primary: "var(--workspace-series-primary)",
          secondary: "var(--workspace-series-secondary)",
        },
        // semantic foreground
        ink: {
          DEFAULT: "var(--ink)",
          2: "var(--fg-2)",
          inverse: "var(--fg-inverse)",
        },
        muted: {
          DEFAULT: "var(--fg-3)",
          strong: "var(--fg-2)",
          faint: "var(--fg-4)",
        },
        // family adaptive-learning journey design system
        // (design_handoff_family_journey/handoff/01-TOKEN-MAP.md). Names mirror the
        // --journey-* custom properties 1:1 so slicing an artboard is mechanical:
        // bg-journey-role-parent-bg, text-journey-status-blocked-fg, and so on.
        journey: {
          canvas: "var(--journey-canvas)",
          ink: "var(--journey-ink)",
          coach: "var(--journey-coach-bg)",
          halo: "var(--journey-halo)",
          "effort-fg": "var(--journey-effort-fg)",
          "effort-bg": "var(--journey-effort-bg)",
          "source-bg": "var(--journey-source-bg)",
          "source-outline": "var(--journey-source-outline)",
          "role-parent-fg": "var(--journey-role-parent-fg)",
          "role-parent-bg": "var(--journey-role-parent-bg)",
          "role-parent-border": "var(--journey-role-parent-border)",
          "role-parent-accent": "var(--journey-role-parent-accent)",
          "role-teacher-fg": "var(--journey-role-teacher-fg)",
          "role-teacher-bg": "var(--journey-role-teacher-bg)",
          "role-teacher-border": "var(--journey-role-teacher-border)",
          "role-teacher-accent": "var(--journey-role-teacher-accent)",
          "role-caregiver-fg": "var(--journey-role-caregiver-fg)",
          "role-caregiver-bg": "var(--journey-role-caregiver-bg)",
          "role-caregiver-border": "var(--journey-role-caregiver-border)",
          "role-caregiver-accent": "var(--journey-role-caregiver-accent)",
          "role-therapist-fg": "var(--journey-role-therapist-fg)",
          "role-therapist-bg": "var(--journey-role-therapist-bg)",
          "role-therapist-border": "var(--journey-role-therapist-border)",
          "role-therapist-accent": "var(--journey-role-therapist-accent)",
          "role-learner-fg": "var(--journey-role-learner-fg)",
          "role-learner-bg": "var(--journey-role-learner-bg)",
          "role-learner-border": "var(--journey-role-learner-border)",
          "role-learner-accent": "var(--journey-role-learner-accent)",
          "role-school-fg": "var(--journey-role-school-fg)",
          "role-school-bg": "var(--journey-role-school-bg)",
          "role-school-border": "var(--journey-role-school-border)",
          "role-school-accent": "var(--journey-role-school-accent)",
          "status-complete-fg": "var(--journey-status-complete-fg)",
          "status-complete-bg": "var(--journey-status-complete-bg)",
          "status-complete-border": "var(--journey-status-complete-border)",
          "status-progress-fg": "var(--journey-status-progress-fg)",
          "status-progress-bg": "var(--journey-status-progress-bg)",
          "status-progress-border": "var(--journey-status-progress-border)",
          "status-waiting-fg": "var(--journey-status-waiting-fg)",
          "status-waiting-bg": "var(--journey-status-waiting-bg)",
          "status-waiting-border": "var(--journey-status-waiting-border)",
          "status-decision-fg": "var(--journey-status-decision-fg)",
          "status-decision-bg": "var(--journey-status-decision-bg)",
          "status-decision-border": "var(--journey-status-decision-border)",
          "status-required-fg": "var(--journey-status-required-fg)",
          "status-required-bg": "var(--journey-status-required-bg)",
          "status-required-border": "var(--journey-status-required-border)",
          "status-optional-fg": "var(--journey-status-optional-fg)",
          "status-optional-bg": "var(--journey-status-optional-bg)",
          "status-optional-border": "var(--journey-status-optional-border)",
          "status-blocked-fg": "var(--journey-status-blocked-fg)",
          "status-blocked-bg": "var(--journey-status-blocked-bg)",
          "status-blocked-border": "var(--journey-status-blocked-border)",
          "status-failure-fg": "var(--journey-status-failure-fg)",
          "status-failure-bg": "var(--journey-status-failure-bg)",
          "status-failure-border": "var(--journey-status-failure-border)",
          "status-waived-fg": "var(--journey-status-waived-fg)",
          "status-waived-bg": "var(--journey-status-waived-bg)",
          "status-waived-border": "var(--journey-status-waived-border)",
          "status-expired-fg": "var(--journey-status-expired-fg)",
          "status-expired-bg": "var(--journey-status-expired-bg)",
          "status-expired-border": "var(--journey-status-expired-border)",
        },
        // Teaching Studio response banners and text marks (tokens.json root.teaching-feedback)
        teaching: {
          "right-bg": "var(--teaching-feedback-right-bg)",
          "right-fg": "var(--teaching-feedback-right-fg)",
          "hint-bg": "var(--teaching-feedback-hint-bg)",
          "hint-fg": "var(--teaching-feedback-hint-fg)",
          "info-bg": "var(--teaching-feedback-info-bg)",
          "mark-bg": "var(--teaching-feedback-mark-bg)",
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
      }),
      borderColor: withAlphaColors({
        DEFAULT: "var(--border-default)",
        subtle: "var(--border-subtle)",
        default: "var(--border-default)",
        glass: "var(--glass-border)",
        "glass-weak": "var(--glass-border-weak)",
        "glass-faint": "var(--glass-border-faint)",
        "glass-cta": "var(--glass-border-cta)",
      }),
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
        mono: "var(--fs-mono)",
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
        card: "var(--radius-card)",
        input: "var(--radius-input)",
        pill: "var(--radius-pill)",
        action: "var(--radius-action)",
        chip: "var(--radius-chip)",
        row: "var(--workspace-radius-row)",
        full: "var(--radius-full)",
        panel: "var(--workspace-radius-panel)",
        "ws-card": "var(--workspace-radius-card)",
        "ws-row": "var(--workspace-radius-row)",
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
