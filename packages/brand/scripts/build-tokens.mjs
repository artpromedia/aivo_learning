import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const distDir = path.join(root, "dist");
const sourceFiles = [
  "tokens/core/color.json",
  "tokens/core/typography.json",
  "tokens/core/radius.json",
  "tokens/core/spacing.json",
  "tokens/core/shadow.json",
  "tokens/core/motion.json",
  "tokens/core/z-index.json",
  "tokens/core/breakpoint.json",
  "tokens/semantic/color.json",
  "tokens/semantic/domain.json",
  "tokens/modes/age-modes.json",
  "tokens/modes/themes.json",
  "tokens/modes/sensory.json",
  "tokens/steady-signal.json",
];

const mergeDeep = (target, source) => {
  for (const [key, value] of Object.entries(source)) {
    if (value && typeof value === "object" && !Array.isArray(value)) {
      target[key] = mergeDeep(target[key] ?? {}, value);
    } else {
      target[key] = value;
    }
  }
  return target;
};

const tokens = sourceFiles.reduce((acc, file) => {
  const json = JSON.parse(fs.readFileSync(path.join(root, file), "utf8"));
  return mergeDeep(acc, json);
}, {});

const META_KEYS = new Set(["description", "note", "notes", "doc", "$description"]);
const flatten = (obj, prefix = []) => {
  const out = [];
  for (const [k, v] of Object.entries(obj)) {
    if (META_KEYS.has(k)) continue;
    if (v && typeof v === "object" && !Array.isArray(v)) {
      out.push(...flatten(v, [...prefix, k]));
    } else {
      out.push({ key: [...prefix, k].join("-"), value: String(v) });
    }
  }
  return out;
};

const cssBlock = (selector, vars) => {
  const lines = vars.map(({ key, value }) => `  --aivo-${key}: ${value};`);
  return `${selector} {\n${lines.join("\n")}\n}`;
};

// Base CSS variables. Emitted in TWO shapes for every value:
//
//   1. NAMESPACED (preferred for new code) — each token block keeps its
//      source-name as the leading segment of the var name:
//          tokens.radius.sm        → --aivo-radius-sm
//          tokens.breakpoint.sm    → --aivo-breakpoint-sm
//          tokens.shadow.soft-1    → --aivo-shadow-soft-1
//          tokens.color.status.X   → --aivo-color-status-X
//          tokens.color.aivoPurple → --aivo-color-aivoPurple-100
//          tokens.semantic.color.surface.base
//                                  → --aivo-semantic-color-surface-base
//      This shape eliminates the collisions the legacy emission had —
//      most notably tokens.radius.{sm,md,lg,xl,2xl} colliding with
//      tokens.breakpoint.{sm,md,lg,xl,2xl} on flat `--aivo-{key}` slots.
//
//   2. LEGACY FLAT (kept for backwards compat with existing app code
//      and the in-tree preset.cjs). Same value, just no namespace
//      segment. This mirrors what the build emitted before — including
//      the breakpoint↔radius collision (breakpoint wins, last-spread).
//      New code SHOULD prefer the namespaced shape above; do not add
//      new references to flat names in app code.
//
// Apps that don't yet migrate continue to work because both shapes
// resolve to identical values.
const baseVarsNamespaced = flatten({
  color: tokens.color,
  typography: tokens.typography,
  radius: tokens.radius,
  spacing: tokens.spacing,
  shadow: tokens.shadow,
  motion: tokens.motion,
  zIndex: tokens.zIndex,
  breakpoint: tokens.breakpoint,
  semantic: tokens.semantic,
});

const baseVarsLegacy = flatten({
  ...tokens.color,
  ...tokens.typography,
  ...tokens.radius,
  ...tokens.spacing,
  ...tokens.shadow,
  ...tokens.motion,
  ...tokens.zIndex,
  ...tokens.breakpoint,
  ...tokens.semantic,
});

const baseVars = [...baseVarsNamespaced, ...baseVarsLegacy];

const themeVars = Object.entries(tokens.modes.theme).map(([name, values]) =>
  cssBlock(`[data-theme=\"${name}\"]`, flatten({ theme: values })),
);

const ageVars = Object.entries(tokens.modes.age).map(([name, values]) =>
  cssBlock(`[data-age-mode=\"${name}\"]`, flatten({ age: values })),
);

const sensoryVars = tokens.modes.sensory
  ? Object.entries(tokens.modes.sensory).map(([name, values]) =>
      cssBlock(`[data-sensory-mode=\"${name}\"]`, flatten({ sensory: values })),
    )
  : [];

// Emit the "standard" sensory mode defaults under :root so apps that
// don't yet set `<html data-sensory-mode="…">` still get a usable
// palette out of the box.
const sensoryRootDefaults = tokens.modes.sensory?.standard
  ? cssBlock(":root", flatten({ sensory: tokens.modes.sensory.standard }))
  : "";

const steadySignal = tokens.steadySignal;
const clone = (value) => JSON.parse(JSON.stringify(value));
const compose = (...parts) => parts.reduce((acc, part) => mergeDeep(acc, clone(part)), {});
const steadySignalRootDefaults = steadySignal
  ? cssBlock(
      ":root",
      flatten({
        ss: compose(
          steadySignal.foundation,
          steadySignal.modes.appearance.light,
          steadySignal.modes.sensory.standard,
          steadySignal.modes.age.middle,
          steadySignal.modes.communication["supported-text"],
          steadySignal.modes.role.learner,
        ),
      }),
    )
  : "";
const steadySignalAxisVars = steadySignal
  ? [
      ...Object.entries(steadySignal.modes.appearance).map(([name, values]) =>
        cssBlock(`[data-ss-appearance="${name}"]`, flatten({ ss: values })),
      ),
      ...Object.entries(steadySignal.modes.sensory).map(([name, values]) =>
        cssBlock(`[data-ss-sensory="${name}"]`, flatten({ ss: values })),
      ),
      ...Object.entries(steadySignal.modes.age).map(([name, values]) =>
        cssBlock(`[data-ss-age="${name}"]`, flatten({ ss: values })),
      ),
      ...Object.entries(steadySignal.modes.communication).map(([name, values]) =>
        cssBlock(`[data-ss-communication="${name}"]`, flatten({ ss: values })),
      ),
      ...Object.entries(steadySignal.modes.role).map(([name, values]) =>
        cssBlock(`[data-ss-role="${name}"]`, flatten({ ss: values })),
      ),
    ]
  : [];

fs.mkdirSync(path.join(distDir, "css"), { recursive: true });
fs.mkdirSync(path.join(distDir, "ts"), { recursive: true });
fs.mkdirSync(path.join(distDir, "json"), { recursive: true });
fs.mkdirSync(path.join(distDir, "tailwind"), { recursive: true });

const css = [
  ":root { color-scheme: light; }",
  cssBlock(":root", baseVars),
  sensoryRootDefaults,
  steadySignalRootDefaults,
  ...themeVars,
  ...ageVars,
  ...sensoryVars,
  ...steadySignalAxisVars,
  // Named motion keyframes. Each named animation is duration- and easing-token-driven.
  `@keyframes aivo-ai-thinking { 0% { opacity: 0.45; transform: scale(1); } 50% { opacity: 1; transform: scale(1.06); } 100% { opacity: 0.45; transform: scale(1); } }`,
  `@keyframes aivo-lesson-reveal { 0% { opacity: 0; transform: translateY(8px); } 100% { opacity: 1; transform: translateY(0); } }`,
  `@keyframes aivo-mastery-up { 0% { transform: scale(1); } 35% { transform: scale(1.08); } 100% { transform: scale(1); } }`,
  `@keyframes aivo-approve { 0% { opacity: 0; transform: scale(0.92); } 60% { opacity: 1; transform: scale(1.04); } 100% { opacity: 1; transform: scale(1); } }`,
  `@keyframes aivo-baseline-gen { 0% { background-position: 0% 50%; } 100% { background-position: 200% 50%; } }`,
  `@keyframes aivo-indeterminate { 0% { transform: translateX(-100%); } 100% { transform: translateX(300%); } }`,
  `.aivo-motion-ai-thinking { animation: aivo-ai-thinking 1400ms linear infinite; }`,
  `.aivo-motion-lesson-reveal { animation: aivo-lesson-reveal 520ms cubic-bezier(0.16, 1, 0.3, 1) both; }`,
  `.aivo-motion-mastery-up { animation: aivo-mastery-up 720ms cubic-bezier(0.34, 1.56, 0.64, 1); }`,
  `.aivo-motion-approve { animation: aivo-approve 320ms cubic-bezier(0.22, 1, 0.36, 1) both; }`,
  `.aivo-motion-baseline-gen { animation: aivo-baseline-gen 1800ms linear infinite; background-size: 200% 100%; }`,
  `.aivo-motion-indeterminate { animation: aivo-indeterminate 1600ms cubic-bezier(0.65, 0, 0.35, 1) infinite; }`,
  // Reduced-motion: collapse durations + skip transforms, keep opacity finals.
  "@media (prefers-reduced-motion: reduce) { :root { --aivo-motion-duration-fast: 0ms; --aivo-motion-duration-base: 0ms; --aivo-motion-duration-slow: 0ms; --aivo-motion-duration-playful: 0ms; --aivo-motion-duration-aiThinking: 0ms; --aivo-motion-duration-lessonReveal: 0ms; --aivo-motion-duration-masteryUp: 0ms; --aivo-motion-duration-approve: 0ms; --aivo-motion-duration-baselineGen: 0ms; --aivo-sensory-motionScale: 0; } .aivo-motion-ai-thinking, .aivo-motion-lesson-reveal, .aivo-motion-mastery-up, .aivo-motion-approve, .aivo-motion-baseline-gen, .aivo-motion-indeterminate { animation: none !important; transform: none !important; } }",
]
  .filter(Boolean)
  .join("\n\n");

const ts = `export const brandTokens = ${JSON.stringify(tokens, null, 2)} as const;
/** @deprecated Use brandTokens or the Steady Signal resolver. */
export const playfulCalmTokens = brandTokens;
export type BrandTokens = typeof brandTokens;
/** @deprecated Use BrandTokens. */
export type PlayfulCalmTokens = BrandTokens;
`;

// IMPORTANT — keep var names in sync with what the CSS layer actually
// emits.
//
// build-tokens spreads `tokens.color`, `tokens.semantic`, etc. directly
// into baseVars. That means brand-scale palettes (aivoPurple, aivoTeal,
// aivoOrange, meadow, sunshine, lavender, status) end up as flat
// `--aivo-{name}-{step}` vars with NO `color-` infix, and semantic
// blocks end up as `--aivo-color-{group}-{key}` (the leading `color`
// comes from the semantic.color subtree, not the top-level `color`
// namespace).
//
// Earlier versions of this preset assumed a `--aivo-color-aivoPurple-N`
// / `--aivo-semantic-color-...` shape that was never emitted. Every
// utility built on those refs silently fell back to nothing. The refs
// below are the ones that actually resolve in `dist/css/tokens.css`.
const preset = `module.exports = {
  theme: {
    extend: {
      colors: {
        brand: {
          primary: "var(--aivo-color-interactive-primary-default)",
          secondary: "var(--aivo-color-interactive-secondary-default)",
          meadow: "var(--aivo-meadow-400)",
          sunshine: "var(--aivo-sunshine-400)",
          lavender: "var(--aivo-lavender-400)",
          canvas: "var(--aivo-color-surface-canvas)",
          surface: "var(--aivo-color-surface-base)",
          ink: "var(--aivo-color-text-primary)"
        },
        // Inclusive-Warm sensory-mode-aware semantic tokens. These resolve
        // through CSS variables, so the same Tailwind class repaints itself
        // when [data-sensory-mode] flips on <html>.
        iw: {
          bg: "var(--aivo-sensory-bgPage)",
          card: "var(--aivo-sensory-bgCard)",
          raised: "var(--aivo-sensory-bgRaised)",
          primary: "var(--aivo-sensory-primary)",
          "primary-hover": "var(--aivo-sensory-primaryHover)",
          "primary-fg": "var(--aivo-sensory-primaryFg)",
          accent: "var(--aivo-sensory-accent)",
          "accent-soft": "var(--aivo-sensory-accentSoft)",
          warm: "var(--aivo-sensory-warm)",
          "warm-soft": "var(--aivo-sensory-warmSoft)",
          ink: "var(--aivo-sensory-ink)",
          "ink-muted": "var(--aivo-sensory-inkMuted)",
          border: "var(--aivo-sensory-border)",
          ring: "var(--aivo-sensory-ringFocus)",
          // Brand scales (flat, sensory-independent). Uses the
          // namespaced emission (--aivo-color-aivoPurple-N) added by
          // the dual-emit build. The legacy flat --aivo-aivoPurple-N
          // form continues to resolve identically for any consumer that
          // still references it directly.
          purple: {
            50:  "var(--aivo-color-aivoPurple-50)",
            100: "var(--aivo-color-aivoPurple-100)",
            200: "var(--aivo-color-aivoPurple-200)",
            300: "var(--aivo-color-aivoPurple-300)",
            400: "var(--aivo-color-aivoPurple-400)",
            500: "var(--aivo-color-aivoPurple-500)",
            600: "var(--aivo-color-aivoPurple-600)",
            700: "var(--aivo-color-aivoPurple-700)",
            800: "var(--aivo-color-aivoPurple-800)",
            900: "var(--aivo-color-aivoPurple-900)",
            950: "var(--aivo-color-aivoPurple-950)"
          },
          teal: {
            50:  "var(--aivo-color-aivoTeal-50)",
            100: "var(--aivo-color-aivoTeal-100)",
            200: "var(--aivo-color-aivoTeal-200)",
            300: "var(--aivo-color-aivoTeal-300)",
            400: "var(--aivo-color-aivoTeal-400)",
            500: "var(--aivo-color-aivoTeal-500)",
            600: "var(--aivo-color-aivoTeal-600)",
            700: "var(--aivo-color-aivoTeal-700)",
            800: "var(--aivo-color-aivoTeal-800)",
            900: "var(--aivo-color-aivoTeal-900)",
            950: "var(--aivo-color-aivoTeal-950)"
          },
          orange: {
            50:  "var(--aivo-color-aivoOrange-50)",
            100: "var(--aivo-color-aivoOrange-100)",
            200: "var(--aivo-color-aivoOrange-200)",
            300: "var(--aivo-color-aivoOrange-300)",
            400: "var(--aivo-color-aivoOrange-400)",
            500: "var(--aivo-color-aivoOrange-500)",
            600: "var(--aivo-color-aivoOrange-600)",
            700: "var(--aivo-color-aivoOrange-700)",
            800: "var(--aivo-color-aivoOrange-800)",
            900: "var(--aivo-color-aivoOrange-900)",
            950: "var(--aivo-color-aivoOrange-950)"
          },
          // Universal status — now namespaced via --aivo-color-status-X
          // (no more collision with --aivo-status-X if/when we add
          // mode-scoped status overrides). The brand-scale status
          // palette is intentional here; the semantic feedback palette
          // (--aivo-semantic-color-feedback-X) reads differently.
          success:          "var(--aivo-color-status-success)",
          "success-subtle": "var(--aivo-color-status-success-subtle)",
          "success-strong": "var(--aivo-color-status-success-strong)",
          warning:          "var(--aivo-color-status-warning)",
          "warning-subtle": "var(--aivo-color-status-warning-subtle)",
          "warning-strong": "var(--aivo-color-status-warning-strong)",
          error:            "var(--aivo-color-status-error)",
          "error-subtle":   "var(--aivo-color-status-error-subtle)",
          "error-strong":   "var(--aivo-color-status-error-strong)",
          info:             "var(--aivo-color-status-info)",
          "info-subtle":    "var(--aivo-color-status-info-subtle)",
          "info-strong":    "var(--aivo-color-status-info-strong)",
          // Domain status (each has subtle / default / strong / on)
          mastery: {
            "emerging-subtle":   "var(--aivo-domain-mastery-emerging-subtle)",
            "emerging":          "var(--aivo-domain-mastery-emerging-default)",
            "emerging-strong":   "var(--aivo-domain-mastery-emerging-strong)",
            "developing-subtle": "var(--aivo-domain-mastery-developing-subtle)",
            "developing":        "var(--aivo-domain-mastery-developing-default)",
            "developing-strong": "var(--aivo-domain-mastery-developing-strong)",
            "proficient-subtle": "var(--aivo-domain-mastery-proficient-subtle)",
            "proficient":        "var(--aivo-domain-mastery-proficient-default)",
            "proficient-strong": "var(--aivo-domain-mastery-proficient-strong)",
            "mastered-subtle":   "var(--aivo-domain-mastery-mastered-subtle)",
            "mastered":          "var(--aivo-domain-mastery-mastered-default)",
            "mastered-strong":   "var(--aivo-domain-mastery-mastered-strong)"
          },
          risk: {
            "low-subtle":      "var(--aivo-domain-risk-low-subtle)",
            "low":             "var(--aivo-domain-risk-low-default)",
            "watch-subtle":    "var(--aivo-domain-risk-watch-subtle)",
            "watch":           "var(--aivo-domain-risk-watch-default)",
            "elevated-subtle": "var(--aivo-domain-risk-elevated-subtle)",
            "elevated":        "var(--aivo-domain-risk-elevated-default)",
            "high-subtle":     "var(--aivo-domain-risk-high-subtle)",
            "high":            "var(--aivo-domain-risk-high-default)"
          },
          consent: {
            "pending-subtle": "var(--aivo-domain-consent-pending-subtle)",
            "pending":        "var(--aivo-domain-consent-pending-default)",
            "granted-subtle": "var(--aivo-domain-consent-granted-subtle)",
            "granted":        "var(--aivo-domain-consent-granted-default)",
            "revoked-subtle": "var(--aivo-domain-consent-revoked-subtle)",
            "revoked":        "var(--aivo-domain-consent-revoked-default)",
            "expired-subtle": "var(--aivo-domain-consent-expired-subtle)",
            "expired":        "var(--aivo-domain-consent-expired-default)"
          },
          billing: {
            "paid-subtle":     "var(--aivo-domain-billing-paid-subtle)",
            "paid":            "var(--aivo-domain-billing-paid-default)",
            "due-subtle":      "var(--aivo-domain-billing-due-subtle)",
            "due":             "var(--aivo-domain-billing-due-default)",
            "overdue-subtle":  "var(--aivo-domain-billing-overdue-subtle)",
            "overdue":         "var(--aivo-domain-billing-overdue-default)",
            "trial-subtle":    "var(--aivo-domain-billing-trial-subtle)",
            "trial":           "var(--aivo-domain-billing-trial-default)",
            "refunded-subtle": "var(--aivo-domain-billing-refunded-subtle)",
            "refunded":        "var(--aivo-domain-billing-refunded-default)"
          },
          safety: {
            "safe-subtle":   "var(--aivo-domain-safety-safe-subtle)",
            "safe":          "var(--aivo-domain-safety-safe-default)",
            "review-subtle": "var(--aivo-domain-safety-review-subtle)",
            "review":        "var(--aivo-domain-safety-review-default)",
            "flag-subtle":   "var(--aivo-domain-safety-flag-subtle)",
            "flag":          "var(--aivo-domain-safety-flag-default)",
            "block-subtle":  "var(--aivo-domain-safety-block-subtle)",
            "block":         "var(--aivo-domain-safety-block-default)"
          },
          completion: {
            "notStarted-subtle": "var(--aivo-domain-completion-notStarted-subtle)",
            "notStarted":        "var(--aivo-domain-completion-notStarted-default)",
            "inProgress-subtle": "var(--aivo-domain-completion-inProgress-subtle)",
            "inProgress":        "var(--aivo-domain-completion-inProgress-default)",
            "submitted-subtle":  "var(--aivo-domain-completion-submitted-subtle)",
            "submitted":         "var(--aivo-domain-completion-submitted-default)",
            "complete-subtle":   "var(--aivo-domain-completion-complete-subtle)",
            "complete":          "var(--aivo-domain-completion-complete-default)",
            "overdue-subtle":    "var(--aivo-domain-completion-overdue-subtle)",
            "overdue":           "var(--aivo-domain-completion-overdue-default)"
          }
        }
      },
      // Radius. The dual-emit build now exposes properly namespaced
      // --aivo-radius-{key} forms which can't collide with
      // --aivo-breakpoint-{key}, so we use the long form here and add
      // back md/lg/xl/2xl entries that the previous emit couldn't
      // safely reach.
      borderRadius: {
        sm:        "var(--aivo-radius-sm)",
        md:        "var(--aivo-radius-md)",
        lg:        "var(--aivo-radius-lg)",
        xl:        "var(--aivo-radius-xl)",
        "2xl":     "var(--aivo-radius-2xl)",
        pill:      "var(--aivo-radius-pill)",
        "iw-card": "var(--aivo-radius-card)",
        "iw-card-lg": "var(--aivo-radius-cardLg)",
        "iw-hero": "var(--aivo-radius-hero)",
        "iw-control": "var(--aivo-radius-control)",
        "iw-chip": "var(--aivo-radius-chip)",
        "iw-sheet-top": "var(--aivo-radius-sheetTop)"
      },
      // Shadow — namespaced.
      boxShadow: {
        "soft-1": "var(--aivo-shadow-soft-1)",
        "soft-3": "var(--aivo-shadow-soft-3)",
        "soft-5": "var(--aivo-shadow-soft-5)"
      },
      backgroundImage: {
        // Identity gradient (logo, email). Does NOT respond to sensory mode.
        "iw-brand": "linear-gradient(135deg, #7c3aed 0%, #14b8a6 100%)",
        // In-product gradient (headline word, hero accents). Responds to sensory mode.
        "iw-sensory-brand": "linear-gradient(135deg, var(--aivo-sensory-primary) 0%, var(--aivo-sensory-accent) 100%)",
        "iw-hero": "linear-gradient(180deg, var(--aivo-sensory-bgPage) 0%, var(--aivo-sensory-bgRaised) 70%)"
      },
      fontFamily: {
        // Display stack. Satoshi Variable is the AIVO display face
        // (loaded via the Fontshare <link> in apps/web-v2/app/layout.tsx
        // and apps/marketing's equivalent). It MUST sit before the
        // next/font Inter variable — otherwise the variable resolves
        // first and headlines silently fall back to Inter even though
        // the Satoshi stylesheet is downloaded.
        "iw-display": ["Satoshi Variable", "var(--font-aivo-display)", "Inter Display", "Inter", "ui-sans-serif", "system-ui", "sans-serif"],
        "iw-body": ["var(--font-aivo-body)", "Inter", "ui-sans-serif", "system-ui", "sans-serif"],
        "iw-dyslexia": ["var(--font-aivo-dyslexia)", "Atkinson Hyperlegible", "OpenDyslexic", "Inter", "ui-sans-serif", "system-ui", "sans-serif"]
      },
      fontVariantNumeric: {
        "iw-tabular": "tabular-nums"
      }
    }
  },
  plugins: [
    function ({ addUtilities }) {
      addUtilities({
        ".iw-tabular": { "font-variant-numeric": "tabular-nums" },
        ".iw-metric-xl": { "font-size": "3rem", "line-height": "3.25rem", "letter-spacing": "-0.03em", "font-weight": "700", "font-variant-numeric": "tabular-nums" },
        ".iw-metric-lg": { "font-size": "2.25rem", "line-height": "2.5rem", "letter-spacing": "-0.025em", "font-weight": "700", "font-variant-numeric": "tabular-nums" },
        ".iw-metric-md": { "font-size": "1.5rem", "line-height": "1.875rem", "letter-spacing": "-0.015em", "font-weight": "600", "font-variant-numeric": "tabular-nums" },
        ".iw-metric-sm": { "font-size": "1.125rem", "line-height": "1.5rem", "letter-spacing": "-0.01em", "font-weight": "600", "font-variant-numeric": "tabular-nums" },
        ".iw-label":    { "font-size": "0.875rem", "line-height": "1.25rem", "font-weight": "500", "letter-spacing": "0.005em" },
        ".iw-label-sm": { "font-size": "0.75rem", "line-height": "1rem", "font-weight": "600", "letter-spacing": "0.04em", "text-transform": "uppercase" },
        ".iw-caption":  { "font-size": "0.75rem", "line-height": "1.125rem", "font-weight": "400", "letter-spacing": "0.01em" },
        ".iw-safe-top":    { "padding-top": "env(safe-area-inset-top)" },
        ".iw-safe-bottom": { "padding-bottom": "env(safe-area-inset-bottom)" },
        ".iw-safe-x":      { "padding-left": "env(safe-area-inset-left)", "padding-right": "env(safe-area-inset-right)" },
        ".iw-touch":       { "min-height": "44px", "min-width": "44px" }
      });
    }
  ]
};
`;

fs.writeFileSync(path.join(distDir, "css", "tokens.css"), css);
fs.writeFileSync(path.join(distDir, "ts", "tokens.ts"), ts);
fs.writeFileSync(path.join(distDir, "json", "tokens.json"), JSON.stringify(tokens, null, 2));
fs.writeFileSync(path.join(distDir, "tailwind", "preset.cjs"), preset);

console.log("Brand tokens built.");

// ── Sprint B7 — generated TypeScript from the tier-themes token source ──
// tokens/modes/tier-themes.json is the ONLY place a designer edits the
// age-tier palettes; this emits the typed module both learner-ui (web)
// and mobile-ui (React Native) import, so the palettes cannot drift.
const tierThemeSource = JSON.parse(
  fs.readFileSync(path.join(root, "tokens/modes/tier-themes.json"), "utf8"),
);
const tierThemes = tierThemeSource.tierThemes;
const tierThemesWarm = tierThemeSource.tierThemesWarm;

const stripMeta = (obj) =>
  Object.fromEntries(Object.entries(obj).filter(([key]) => !key.startsWith("$")));

const buildTierData = (overridesByTier = {}) =>
  Object.fromEntries(
    Object.entries(tierThemes).map(([tier, def]) => {
      const overrides = overridesByTier[tier] ?? {};
      return [
        tier,
        {
          id: tier,
          name: def.name,
          tagline: def.tagline,
          nameKey: def.nameKey,
          taglineKey: def.taglineKey,
          colors: stripMeta({ ...def.colors, ...overrides.colors }),
          mobile: stripMeta({ ...def.mobile, ...overrides.mobile }),
          radius: { ...def.radius, ...overrides.radius },
          paceMultiplier: def.paceMultiplier,
        },
      ];
    }),
  );
const tierData = buildTierData();
const tierDataWarm = buildTierData(tierThemesWarm);

const generatedDir = path.join(root, "src", "generated");
fs.mkdirSync(generatedDir, { recursive: true });
fs.writeFileSync(
  path.join(generatedDir, "tier-themes.ts"),
  `// GENERATED by scripts/build-tokens.mjs from tokens/modes/tier-themes.json.
// DO NOT EDIT — change the JSON token source instead.

export type AgeTierId = "EARLY" | "MIDDLE" | "HIGH";

export interface TierThemeColors {
  bg: string;
  surface: string;
  surfaceAlt: string;
  primary: string;
  primarySoft: string;
  accent: string;
  text: string;
  textSoft: string;
  sky: string;
  warm: string;
}

export interface TierThemeMobileColors {
  tabBar: string;
  tabBarActive: string;
  tabBarInactive: string;
  border: string;
}

export interface TierThemeData {
  id: AgeTierId;
  name: string;
  tagline: string;
  nameKey: string;
  taglineKey: string;
  colors: TierThemeColors;
  mobile: TierThemeMobileColors;
  radius: { sm: number; md: number; lg: number; pill: number };
  paceMultiplier: number;
}

export const TIER_THEME_DATA: Record<AgeTierId, TierThemeData> = ${JSON.stringify(tierData, null, 2)} as const;
export const TIER_THEME_DATA_WARM: Record<AgeTierId, TierThemeData> = ${JSON.stringify(tierDataWarm, null, 2)} as const;
`,
);
console.log("Tier-theme TypeScript generated from tokens/modes/tier-themes.json.");

fs.writeFileSync(
  path.join(generatedDir, "steady-signal.ts"),
  `// GENERATED by scripts/build-tokens.mjs from tokens/steady-signal.json.
// DO NOT EDIT - change the JSON token source instead.

export const STEADY_SIGNAL_DATA = ${JSON.stringify(steadySignal, null, 2)} as const;
`,
);
console.log("Steady Signal TypeScript generated from tokens/steady-signal.json.");

// ── Admin console palette — single source for apps/web-admin chart series ──
// tokens/semantic/admin.json is the ONLY place these values are edited; this
// emits BOTH the typed ADMIN_CHART_PALETTE module (consumed by
// @aivo/admin-ui chart tones) and dist/css/admin-tokens.css (imported by
// apps/web-admin/app/globals.css as the --admin-chart-* / --admin-login-sidebar
// custom properties), so the admin palette cannot drift from brand.
const adminTokens = JSON.parse(
  fs.readFileSync(path.join(root, "tokens/semantic/admin.json"), "utf8"),
);
const adminChart = adminTokens.adminChart;
const adminSurface = adminTokens.adminSurface;
const adminStatus = adminTokens.adminStatus;

fs.writeFileSync(
  path.join(generatedDir, "admin-chart.ts"),
  `// GENERATED by scripts/build-tokens.mjs from tokens/semantic/admin.json.
// DO NOT EDIT — change the JSON token source instead.

export const ADMIN_CHART_PALETTE = {
  series: [
    ${["1", "2", "3", "4", "5"].map((n) => JSON.stringify(adminChart[n])).join(",\n    ")},
  ],
  grid: ${JSON.stringify(adminChart.grid)},
  axis: ${JSON.stringify(adminChart.axis)},
  ink: ${JSON.stringify(adminChart.ink)},
} as const;

export const ADMIN_SURFACE = {
  loginSidebar: ${JSON.stringify(adminSurface.loginSidebar)},
  primary: ${JSON.stringify(adminSurface.primary)},
  primaryStrong: ${JSON.stringify(adminSurface.primaryStrong)},
  primaryFg: ${JSON.stringify(adminSurface.primaryFg)},
} as const;

export const ADMIN_STATUS = {
  positive: { bg: ${JSON.stringify(adminStatus.positiveBg)}, fg: ${JSON.stringify(adminStatus.positiveFg)} },
  warning: { bg: ${JSON.stringify(adminStatus.warningBg)}, fg: ${JSON.stringify(adminStatus.warningFg)} },
  danger: { bg: ${JSON.stringify(adminStatus.dangerBg)}, fg: ${JSON.stringify(adminStatus.dangerFg)} },
  neutral: { bg: ${JSON.stringify(adminStatus.neutralBg)}, fg: ${JSON.stringify(adminStatus.neutralFg)} },
  info: { bg: ${JSON.stringify(adminStatus.infoBg)}, fg: ${JSON.stringify(adminStatus.infoFg)} },
} as const;
`,
);

const adminCss = `:root {
  --admin-chart-1: ${adminChart["1"]};
  --admin-chart-2: ${adminChart["2"]};
  --admin-chart-3: ${adminChart["3"]};
  --admin-chart-4: ${adminChart["4"]};
  --admin-chart-5: ${adminChart["5"]};
  --admin-chart-grid: ${adminChart.grid};
  --admin-chart-axis: ${adminChart.axis};
  --admin-chart-ink: ${adminChart.ink};
  --admin-login-sidebar: ${adminSurface.loginSidebar};
  --admin-primary: ${adminSurface.primary};
  --admin-primary-strong: ${adminSurface.primaryStrong};
  --admin-primary-fg: ${adminSurface.primaryFg};
  --admin-status-positive-bg: ${adminStatus.positiveBg};
  --admin-status-positive-fg: ${adminStatus.positiveFg};
  --admin-status-warning-bg: ${adminStatus.warningBg};
  --admin-status-warning-fg: ${adminStatus.warningFg};
  --admin-status-danger-bg: ${adminStatus.dangerBg};
  --admin-status-danger-fg: ${adminStatus.dangerFg};
  --admin-status-neutral-bg: ${adminStatus.neutralBg};
  --admin-status-neutral-fg: ${adminStatus.neutralFg};
  --admin-status-info-bg: ${adminStatus.infoBg};
  --admin-status-info-fg: ${adminStatus.infoFg};
}
`;
fs.writeFileSync(path.join(distDir, "css", "admin-tokens.css"), adminCss);
console.log("Admin console tokens generated from tokens/semantic/admin.json.");
