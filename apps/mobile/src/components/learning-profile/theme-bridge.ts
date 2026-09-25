/**
 * Token bridge for the native learning-profile surface (D01). Every value
 * comes from @mobile/theme (design-tokens) — no raw hex lives here, so
 * `npm run audit:design` stays green. It maps the shared model's tone/precision
 * meanings (lib/family/learning-profile-model) to the native palette, so the
 * RN cards name the same states the web cards do.
 */
import { C, FONT, RADIUS, TARGET, JOURNEY, TUTOR_COLOR } from "@mobile/theme";
import type { CoverageTone, PrecisionLabelKey } from "@/lib/family/learning-profile-model";
import type { DiscoveryAreaKey } from "@aivo/aivo-intelligence-contracts";

export const T = {
  bg: C.bg,
  card: C.card,
  ink: C.ink,
  ink2: C.ink2,
  muted: C.muted,
  border: C.border,
  surface: C.divider,
  primary: C.primary,
  primaryDeep: C.primaryDeeper,
};

export const F = { body: FONT.adult, bold: FONT.adultBold, display: FONT.heading };
export const R = { card: RADIUS.xl, tile: RADIUS.md, pill: 9999 };
export const TARGET_MIN = TARGET.min;

export interface Tone {
  bg: string;
  fg: string;
}

/** Coverage chip tones — meanings, not colours (mirrors the web CoverageChip). */
export const COVERAGE_TONE: Record<CoverageTone, Tone> = {
  neutral: { bg: C.slateBorderSoft, fg: C.slateInkMid },
  active: { bg: JOURNEY.statusProgressBg, fg: JOURNEY.statusProgressFg },
  good: { bg: JOURNEY.statusCompleteBg, fg: JOURNEY.statusCompleteFg },
  caution: { bg: JOURNEY.statusDecisionBg, fg: JOURNEY.statusDecisionFg },
  attention: { bg: JOURNEY.statusExpiredBg, fg: JOURNEY.statusExpiredFg },
};

/** Precision chip tones (point · range · not-yet). */
export const PRECISION_TONE: Record<PrecisionLabelKey, Tone> = {
  point: { bg: JOURNEY.roleSchoolBg, fg: C.infoInkDeep },
  pointTestOnly: { bg: JOURNEY.roleSchoolBg, fg: C.infoInkDeep },
  band: { bg: JOURNEY.statusProgressBg, fg: C.primaryDeeper },
  none: { bg: C.slateBorderSoft, fg: C.slateInkMid },
};

/** The four areas' dot colours (their owning tutor). */
export const AREA_COLOR: Record<DiscoveryAreaKey, string> = {
  math: TUTOR_COLOR.nova,
  ela: TUTOR_COLOR.sage,
  speech: TUTOR_COLOR.echo,
  sel: TUTOR_COLOR.harmony,
};

/** Offline banner (session-offline tokens) and governance banner (warn). */
export const OFFLINE_TONE = { bg: C.sessionOfflineBg, fg: C.sessionOfflineFg, border: C.sessionOfflineBorder };
export const GOVERNANCE_TONE = { bg: C.warnWashCream, fg: C.warnInkDeepest, border: C.warnBorder };
export const DANGER_TONE = { bg: C.dangerWash, fg: C.dangerInkDeep, border: C.dangerBorderWarm };
