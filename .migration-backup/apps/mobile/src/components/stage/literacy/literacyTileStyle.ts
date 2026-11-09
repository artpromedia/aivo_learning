import { NATIVE_TOKENS } from "@aivo/design-tokens";
import { colorWithAlpha, RADIUS } from "@mobile/theme";
import type { AgeBand } from "@aivo/learner-ui/presentation";

export function literacyTileStyle(
  register: AgeBand,
  state: { pressed?: boolean; tried?: boolean } = {},
) {
  const size = NATIVE_TOKENS.register[register];
  return literacyTargetTileStyle(size.target, state);
}

export function literacyTargetTileStyle(
  target: number,
  state: { pressed?: boolean; tried?: boolean } = {},
) {
  const theme = NATIVE_TOKENS.workspace;
  return {
    minHeight: target,
    minWidth: target,
    paddingHorizontal: NATIVE_TOKENS.space.md,
    paddingVertical: NATIVE_TOKENS.space.sm,
    justifyContent: "center" as const,
    borderWidth: state.pressed ? 2 : 1,
    borderColor: state.pressed ? theme.primary : theme.border,
    borderRadius: RADIUS.action,
    backgroundColor: state.pressed ? colorWithAlpha(theme.primary, 0.14) : theme.card,
    opacity: state.tried ? 0.55 : 1,
  };
}
