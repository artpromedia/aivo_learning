/**
 * Aivo Tailwind preset, maps the AIVO Learning design tokens
 * (_ds/.../colors_and_type.css) onto Tailwind's theme so the slices use
 * semantic class names instead of hard-coded hex. Import in tailwind.config.
 */
module.exports = {
  theme: {
    extend: {
      colors: {
        primary: { DEFAULT: "#7C3AED", light: "#A78BFA", dark: "#5B21B6" },
        secondary: "#06B6D4", accent: "#F59E0B", success: "#10B981",
        warning: "#F59E0B", error: "#EF4444", info: "#3B82F6",
        ink: { DEFAULT: "#0F172A", 2: "#1E293B" },
        muted: { DEFAULT: "#64748B", strong: "#475569" },
        subtle: "#F1F5F9", "surface-dark": "#0F172A",
        tutor: { nova: "#7C3AED", sage: "#10B981", spark: "#F59E0B", chrono: "#6366F1", pixel: "#06B6D4", echo: "#EC4899", harmony: "#8B5CF6" },
      },
      fontFamily: {
        heading: ["Fredoka", "ui-rounded", "system-ui", "sans-serif"],
        body: ["Nunito", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["JetBrains Mono", "ui-monospace", "monospace"],
      },
      borderRadius: { card: "1.5rem", input: "1rem", pill: "9999px" },
      boxShadow: {
        card: "0 1px 2px rgba(15,23,42,.05)",
        purple: "0 20px 30px -10px rgba(88,28,135,.5)",
        "purple-lg": "0 25px 50px -12px rgba(107,33,168,.5)",
        selected: "0 20px 30px -12px rgba(124,58,237,.25)",
      },
      backgroundImage: { "gradient-primary": "linear-gradient(135deg,#7C3AED,#9333EA)" },
    },
  },
};
