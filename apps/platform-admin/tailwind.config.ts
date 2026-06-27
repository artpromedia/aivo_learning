import type { Config } from "tailwindcss";

/**
 * Platform Admin theme — aligned with the AIVO Learning Design System
 * (`design_handoff_aivo_lms` + `packages/brand`):
 *   • Fredoka for headings, Nunito for body — both self-hosted via next/font
 *     to keep the CSP `font-src 'self'` directive in middleware satisfied.
 *   • AIVO purple `#7C3AED` is the primary action colour; slate the neutral.
 *   • Generous rounding (`rounded-2xl` cards) + soft purple-tinted shadows.
 *
 * The historical `plane` palette is preserved as an alias so existing class
 * names (`bg-plane-50`, `bg-plane-600`, `text-plane-700`, etc.) keep working
 * — they now resolve to the AIVO design tokens. Two new groups are added:
 *   • `aivo`    — the canonical design tokens (mirror of `packages/brand`).
 *   • `internal` — kept red (control-plane warning chip + InternalUseBanner)
 *                  so an operator is never in doubt they are inside the
 *                  internal control plane.
 */
const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // `ink` is the strongest text on light surfaces — slate-900.
        ink: "#0F172A",

        // Canonical AIVO design tokens. Use these in new code.
        aivo: {
          primary: "#7C3AED",
          "primary-light": "#A78BFA",
          "primary-dark": "#5B21B6",
          secondary: "#06B6D4",
          accent: "#F59E0B",
          success: "#10B981",
          warning: "#F59E0B",
          error: "#EF4444",
          info: "#3B82F6",
          surface: "#F8FAFC",
          "surface-hover": "#F1F5F9",
        },

        // Alias palette — every existing `plane-*` class keeps working but now
        // resolves to the AIVO design tokens. Light shades = slate neutrals;
        // 500/600 = AIVO purple (primary action); 700 = slate-700 so chips
        // such as `bg-plane-100 text-plane-700` stay neutral; 900 = slate-900
        // for inverted surfaces.
        plane: {
          50: "#F8FAFC",
          100: "#F1F5F9",
          200: "#E2E8F0",
          300: "#CBD5E1",
          400: "#94A3B8",
          500: "#7C3AED",
          600: "#7C3AED",
          700: "#334155",
          800: "#1E293B",
          900: "#0F172A",
        },

        // Kept red — the InternalUseBanner + danger chips must remain a clear
        // "you are in the control plane" visual cue. Now aligned with the
        // AIVO error token (`#EF4444`) instead of the older brick-red.
        internal: {
          DEFAULT: "#EF4444",
          soft: "#FEE2E2",
        },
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
        // Slightly more generous radii to match the AIVO surfaces.
        xl: "1rem",
        "2xl": "1.25rem",
        "3xl": "1.5rem",
      },
      boxShadow: {
        // Soft slate-tinted shadows + a purple-tinted CTA shadow.
        sm: "0 1px 2px rgba(15, 23, 42, 0.05)",
        md: "0 4px 6px -1px rgba(15, 23, 42, 0.08), 0 2px 4px -2px rgba(15, 23, 42, 0.05)",
        lg: "0 10px 15px -3px rgba(15, 23, 42, 0.08), 0 4px 6px -4px rgba(15, 23, 42, 0.05)",
        purple: "0 12px 24px -10px rgba(124, 58, 237, 0.45)",
      },
    },
  },
  plugins: [],
};

export default config;
