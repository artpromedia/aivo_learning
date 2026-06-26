import type { Config } from "tailwindcss";

/**
 * Platform Admin uses a deliberately distinct, sober internal-control-plane
 * palette (slate/indigo, "internal red" accent) so it is visually unmistakable
 * from the customer-facing apps — an operator can always tell at a glance they
 * are inside the internal control plane.
 */
const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#0b1020",
        plane: {
          50: "#f5f6fa",
          100: "#e7e9f2",
          500: "#4f46e5",
          600: "#4338ca",
          700: "#3730a3",
          900: "#1e1b4b",
        },
        internal: {
          DEFAULT: "#b91c1c",
          soft: "#fee2e2",
        },
      },
      fontFamily: {
        sans: ["ui-sans-serif", "system-ui", "-apple-system", "Segoe UI", "Roboto", "sans-serif"],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
    },
  },
  plugins: [],
};

export default config;
