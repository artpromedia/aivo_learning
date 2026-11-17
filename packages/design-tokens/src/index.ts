/**
 * @aivo/design-tokens — the one place an AIVO colour, font stack, radius,
 * spacing step, elevation or duration is defined.
 *
 * - apps/web consumes `@aivo/design-tokens/tokens.css` (imported once in the
 *   root layout) and reads the variables through Tailwind.
 * - apps/mobile consumes this module (aliased to source in babel.config.js,
 *   since the RN app sits outside the pnpm workspace) via src/theme.ts.
 *
 * Edit tokens.json, then `pnpm --filter @aivo/design-tokens build`.
 */
export { NATIVE_TOKENS, WEB_VARS, ADMIN_TOKENS, BREAKPOINTS, LEARNER_STAGE_TOKENS } from "./generated/tokens";
export type { AdminTokens } from "./types";
export type {
  NativeColorTokens,
  NativeTokens,
  NativeWorkspaceWarmTokens,
  ThemeFamily,
  DensityLevel,
} from "./types";
export { DENSITY, THEME_FAMILY_BY_ROLE } from "./types";
