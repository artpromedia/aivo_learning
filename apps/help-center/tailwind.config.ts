import type { Config } from "tailwindcss";

/**
 * AIVO design tokens → Tailwind theme (help-center).
 * Self-contained mirror of apps/web's Tailwind config: every value resolves to a
 * CSS variable defined in src/app/globals.css. Keeping this local (rather than
 * importing the @aivo/brand preset) means the help-center builds independently
 * and stays visually identical to the marketing site shown in the screenshot.
 */
const config: Config = {
  content: [
    "./src/**/*.{ts,tsx,mdx}",
    // Shared language picker ships TS source; its classes must be seen by the scanner.
    "../../packages/language-picker/src/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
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
        canvas: "var(--canvas)",
        "canvas-cool": "var(--canvas-cool)",
        surface: {
          DEFAULT: "var(--aivo-surface)",
          hover: "var(--aivo-surface-hover)",
          dark: "var(--aivo-surface-dark)",
        },
        card: "var(--card)",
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
      },
      borderColor: {
        DEFAULT: "var(--border-default)",
        subtle: "var(--border-subtle)",
        default: "var(--border-default)",
      },
      fontFamily: {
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
      },
      backgroundImage: {
        "gradient-primary": "linear-gradient(90deg, var(--grad-primary-from), var(--grad-primary-to))",
        "gradient-primary-br": "linear-gradient(135deg, var(--grad-primary-from), var(--grad-primary-to))",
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
        "fade-in": { "0%": { opacity: "0" }, "100%": { opacity: "1" } },
        "slide-in-up": {
          "0%": { opacity: "0", transform: "translateY(6px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
      },
      animation: {
        shimmer: "shimmer 1.4s linear infinite",
        "fade-in": "fade-in 200ms var(--ease-out) both",
        "slide-in-up": "slide-in-up 300ms var(--ease-out) both",
      },
    },
  },
  plugins: [],
};

export default config;
