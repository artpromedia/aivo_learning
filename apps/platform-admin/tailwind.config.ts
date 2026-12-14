import type { Config } from "tailwindcss";
import { ADMIN_TOKENS, WEB_VARS } from "@aivo/design-tokens";

/**
 * Platform Admin theme — compiled from `@aivo/design-tokens`, the same source
 * apps/web and apps/mobile build from. Nothing here is hand-written: every
 * value below reads out of the generated `admin` namespace
 * (packages/design-tokens/tokens.json → src/generated/tokens.ts), so a colour
 * can only change in one place. Neutral and brand colors use runtime CSS vars
 * so the platform shell follows the workspace theme; semantic families remain
 * on their resolved token values.
 *
 * The historical `plane-*` alias is preserved (decision record 04.1) — the name
 * already encodes "control plane" and it is deployed across every console.
 */
const t = ADMIN_TOKENS;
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

const config: Config = {
  content: [
    "./src/**/*.{ts,tsx}",
    // Shared language picker ships TS source (transpilePackages) — its classes
    // must be part of this app's content scan or they purge away.
    "../../packages/language-picker/src/**/*.{ts,tsx}",
    // The shared dashboard parts (D14) style themselves with CSS files, but
    // scan them too so a utility class used there is never purged.
    "../../packages/admin-ui/src/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: withAlphaColors({
        // Strongest text on light surfaces.
        ink: {
          DEFAULT: "var(--admin-ink)",
          inverse: "var(--fg-inverse)",
        },

        // Canonical AIVO tokens. Use these in new code.
        aivo: {
          primary: "var(--brand-600)",
          "primary-light": "var(--brand-400)",
          "primary-dark": "var(--brand-800)",
          ink: "var(--ink)",
          "ink-inverse": "var(--fg-inverse)",
          secondary: t.role.devops,
          accent: t.status.warning,
          success: t.status.success,
          warning: t.status.warning,
          error: t.status.danger,
          info: t.status.info,
          surface: "var(--admin-workspace-surface)",
          "surface-hover": "var(--admin-workspace-surface-strong)",
        },
        action: {
          DEFAULT: "var(--action-bg)",
          hover: "var(--action-hover)",
          fg: "var(--action-fg)",
        },
        // The approved focus colour (D1); see apps/web/tailwind.config.ts.
        focus: "var(--focus-ring-color)",

        // Runtime workspace neutrals and primary ramp.
        plane: {
          50: "var(--admin-plane-50)",
          100: "var(--admin-plane-100)",
          200: "var(--admin-plane-200)",
          300: "var(--admin-plane-300)",
          400: "var(--admin-plane-400)",
          500: "var(--brand-600)",
          600: "var(--brand-600)",
          700: "var(--admin-body)",
          800: "var(--slate-800)",
          900: "var(--admin-ink)",
        },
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

        // The internal-use band. Red on purpose and never rendered by the
        // customer app — an operator must never be in doubt about which
        // surface they are on.
        internal: {
          DEFAULT: t.internal,
          soft: t["internal-wash"],
        },

        // Environment chips (control plane only).
        env: t.env,

        // Permission, audit, freshness and danger-zone states (docs 04 + 12).
        // Each is drawn with a glyph and a word as well as its colour.
        perm: t.perm,
        audit: t.audit,
        freshness: t.freshness,
        danger: t.danger,

        // Operator role families (doc 03) — the badge colour per team.
        team: t.role,

        // Chart series + chrome.
        chart: t.chart,

        // Workspace surfaces (admin.workspace): warm neutrals, active pills,
        // and unchanged semantic data series.
        card: "var(--card)",
        brand: {
          wash: "var(--brand-wash)",
        },
        ws: {
          canvas: "var(--admin-workspace-canvas)",
          surface: "var(--admin-workspace-surface)",
          "surface-strong": "var(--admin-workspace-surface-strong)",
          border: "var(--admin-workspace-surface-border)",
          pill: "var(--admin-workspace-pill-active)",
          "pill-hover": "var(--admin-workspace-pill-hover)",
        },
        series: {
          1: t.workspace["series-primary"],
          2: t.workspace["series-secondary"],
        },
      }),
      spacing: {
        "row-dense": t.row.dense,
        "row-comfortable": t.row.comfortable,
        "nav-plane": t.nav["plane-sidebar-w"],
        "nav-plane-rail": t.nav["plane-rail-w"],
        "ws-topbar": t.workspace["topbar-h"],
      },
      // The approved type ramp from tokens.css (--fs-*); 12px (xs) is the floor.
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
        "table-head": [t.table["header-size"], { letterSpacing: t.table["header-tracking"] }],
        "table-body": t.table["body-size"],
      },
      fontFamily: {
        // `font-sans` = --font-body (DM Sans on warm), `font-heading` =
        // --font-heading (Manrope on warm), `font-mono` = JetBrains Mono for
        // IDs/code. The next/font CSS vars come from `app/layout.tsx`; the
        // explicit family lists are the runtime fallback.
        sans: ["var(--font-body)", "ui-sans-serif", "system-ui", "-apple-system", "Segoe UI", "Roboto", "sans-serif"],
        heading: ["var(--font-heading)", "ui-rounded", "system-ui", "-apple-system", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
      borderRadius: {
        sm: "var(--radius-sm)",
        md: "var(--radius-md)",
        lg: "var(--radius-lg)",
        xl: "var(--radius-xl)",
        "2xl": "var(--radius-2xl)",
        "3xl": "var(--radius-3xl)",
        input: "var(--radius-input)",
        pill: "var(--radius-pill)",
        card: t.workspace["radius-card"],
        panel: t.workspace["radius-panel"],
        action: "var(--radius-action)",
        chip: "var(--radius-chip)",
      },
      boxShadow: {
        sm: "0 1px 2px rgba(15, 23, 42, 0.05)",
        md: "0 4px 6px -1px rgba(15, 23, 42, 0.08), 0 2px 4px -2px rgba(15, 23, 42, 0.05)",
        lg: "0 10px 15px -3px rgba(15, 23, 42, 0.08), 0 4px 6px -4px rgba(15, 23, 42, 0.05)",
        purple: "0 12px 24px -10px rgb(var(--brand-600-rgb) / 0.45)",
      },
      screens: {
        // Named for what they mean in the responsive nav spec: the grouped
        // left rail is a drawer below `plane-compact`, collapses to icons
        // between `plane-compact` and `plane-rail`, and is full at
        // `plane-rail`+. `plane-wide` remains for wide page layouts.
        "plane-compact": "834px",
        "plane-rail": "1024px",
        "plane-wide": "1280px",
      },
    },
  },
  plugins: [],
};

export default config;
