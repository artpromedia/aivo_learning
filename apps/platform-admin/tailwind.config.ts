import type { Config } from "tailwindcss";
import { ADMIN_TOKENS, WEB_VARS } from "@aivo/design-tokens";

/**
 * Platform Admin theme — compiled from `@aivo/design-tokens`, the same source
 * apps/web and apps/mobile build from. Nothing here is hand-written: every
 * value below reads out of the generated `admin` namespace
 * (packages/design-tokens/tokens.json → src/generated/tokens.ts), so a colour
 * can only change in one place.
 *
 * Why literals rather than `var(--admin-…)`: this app leans on opacity
 * modifiers (`bg-aivo-primary/[0.03]` row hover, `border-aivo-primary/30`
 * chips). Tailwind cannot compute an alpha from a `var()` string, so a config
 * built from CSS variables would silently render those at full opacity. The
 * generated ADMIN_TOKENS map carries resolved literals for exactly this.
 *
 * The historical `plane-*` alias is preserved (decision record 04.1) — the name
 * already encodes "control plane" and it is deployed across every console.
 */
const t = ADMIN_TOKENS;
const slate = (step: string) => WEB_VARS[`--slate-${step}`];

const config: Config = {
  content: [
    "./src/**/*.{ts,tsx}",
    // Shared language picker ships TS source (transpilePackages) — its classes
    // must be part of this app's content scan or they purge away.
    "../../packages/language-picker/src/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // Strongest text on light surfaces.
        ink: t.ink,

        // Canonical AIVO tokens. Use these in new code.
        aivo: {
          primary: t.chart["1"],
          "primary-light": WEB_VARS["--brand-400"],
          "primary-dark": WEB_VARS["--brand-800"],
          secondary: t.role.devops,
          accent: t.status.warning,
          success: t.status.success,
          warning: t.status.warning,
          error: t.status.danger,
          info: t.status.info,
          surface: t.plane["50"],
          "surface-hover": t.plane["100"],
        },

        // Control-plane neutrals. 50–400 are the token scale; 500/600 stay
        // mapped to the primary and 700–900 to the dark neutrals so the
        // deployed class names keep their meaning.
        plane: {
          50: t.plane["50"],
          100: t.plane["100"],
          200: t.plane["200"],
          300: t.plane["300"],
          400: t.plane["400"],
          500: t.chart["1"],
          600: t.chart["1"],
          700: t.body,
          800: slate("800"),
          900: t.ink,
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

        // Workspace surfaces (admin.workspace): white canvas, lilac-gray
        // panels, charcoal active pills, purple/magenta data series.
        ws: {
          canvas: t.workspace.canvas,
          surface: t.workspace.surface,
          "surface-strong": t.workspace["surface-strong"],
          border: t.workspace["surface-border"],
          pill: t.workspace["pill-active"],
          "pill-hover": t.workspace["pill-hover"],
        },
        series: {
          1: t.workspace["series-primary"],
          2: t.workspace["series-secondary"],
        },
      },
      spacing: {
        "row-dense": t.row.dense,
        "row-comfortable": t.row.comfortable,
        "nav-plane": t.nav["plane-sidebar-w"],
        "nav-plane-rail": t.nav["plane-rail-w"],
        "ws-topbar": t.workspace["topbar-h"],
      },
      fontSize: {
        "table-head": [t.table["header-size"], { letterSpacing: t.table["header-tracking"] }],
        "table-body": t.table["body-size"],
      },
      fontFamily: {
        // `font-sans` defaults to Nunito (body); `font-heading` uses Fredoka.
        // `--font-nunito` / `--font-fredoka` CSS vars are exposed by next/font
        // in `app/layout.tsx`; the explicit family list is the runtime fallback
        // for any environment that fails to load the self-hosted woff2 files.
        sans: [
          "var(--font-nunito)",
          "ui-sans-serif",
          "system-ui",
          "-apple-system",
          "Segoe UI",
          "Roboto",
          "sans-serif",
        ],
        heading: [
          "var(--font-fredoka)",
          "ui-rounded",
          "system-ui",
          "-apple-system",
          "sans-serif",
        ],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
      borderRadius: {
        xl: "1rem",
        "2xl": "1.25rem",
        "3xl": "1.5rem",
        card: t.workspace["radius-card"],
        panel: t.workspace["radius-panel"],
      },
      boxShadow: {
        sm: "0 1px 2px rgba(15, 23, 42, 0.05)",
        md: "0 4px 6px -1px rgba(15, 23, 42, 0.08), 0 2px 4px -2px rgba(15, 23, 42, 0.05)",
        lg: "0 10px 15px -3px rgba(15, 23, 42, 0.08), 0 4px 6px -4px rgba(15, 23, 42, 0.05)",
        purple: "0 12px 24px -10px rgba(124, 58, 237, 0.45)",
      },
      screens: {
        // Named for what they mean in the responsive nav spec (doc 11): the
        // control plane shows top workflow pills at `plane-wide` and moves
        // workflow navigation into the drawer below it; `plane-rail` remains
        // the tablet breakpoint for page-level layouts.
        "plane-rail": "1024px",
        "plane-wide": "1280px",
      },
    },
  },
  plugins: [],
};

export default config;
