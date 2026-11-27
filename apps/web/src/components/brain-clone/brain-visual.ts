/**
 * Brain Clone visual kit — shared geometry + color tokens (design boards H1/H2, doc 06 §2–4).
 *
 * One brain silhouette is shared by the AIVO Main Brain and every learner's Learning Brain (the
 * brains are "visually distinct but related" — same path, different fill/behavior). The 11 category
 * dot positions come from the existing `dotPos` layout math (kept per the handoff), matching the
 * fixed positions on the boards. Stylized rounded form only — deliberately no anatomical detail.
 */

import type { ProfileCategory, VisualSignature } from "@/lib/brain-clone";

/** Stable colour per profile category (also surfaced as a text label elsewhere — never colour-only). */
export const CATEGORY_COLOR: Record<ProfileCategory, string> = {
  strengths: "#F59E0B",
  interests: "#F472B6",
  academic_starting_points: "#3B82F6",
  communication: "#8B5CF6",
  accessibility: "#06B6D4",
  sensory_support: "#14B8A6",
  attention_pacing: "#6366F1",
  motivation: "#EC4899",
  accommodations: "#10B981",
  curriculum_context: "#0EA5E9",
  tutor_strategies: "#A855F7",
};

export const ALL_CATEGORIES = Object.keys(CATEGORY_COLOR) as ProfileCategory[];

/** Board-exact brain silhouette (210×176 viewBox) — stylized rounded form, no anatomy. */
export const BRAIN_VIEWBOX = "0 0 210 176";
export const BRAIN_CX = 105;
export const BRAIN_CY = 88;
export const BRAIN_SILHOUETTE =
  "M108 20 C96 12 76 14 68 26 C52 24 38 34 36 50 C24 56 18 72 26 84 C18 96 22 114 36 120 " +
  "C36 136 50 148 66 146 C74 158 92 162 104 154 C118 164 138 160 146 148 C162 150 176 138 176 122 " +
  "C190 114 194 96 184 84 C192 70 186 52 172 46 C170 30 154 20 138 24 C130 14 116 14 108 20 Z";
export const BRAIN_MIDLINE = "M106 24 C100 60 100 116 106 152";
export const BRAIN_FOLDS =
  "M62 52 C76 48 88 56 90 68 M48 92 C62 88 74 96 76 108 M128 44 C126 58 134 68 148 70 " +
  "M136 96 C150 92 162 100 164 112 M96 84 C88 96 92 110 104 116 M64 122 C74 118 84 122 88 130";
/** The learner brain renders the source silhouette mirrored (same form, its own identity). */
export const MIRROR_TRANSFORM = "translate(210 0) scale(-1 1)";

export function hsl(h: number, s: number, l: number): string {
  return `hsl(${((h % 360) + 360) % 360} ${s}% ${l}%)`;
}

/** Position the 11 domain dots evenly around the learner brain's interior (kept layout math). */
export function dotPos(i: number, total: number, cx: number, cy: number, rx: number, ry: number) {
  const angle = (i / total) * Math.PI * 2 - Math.PI / 2;
  return { x: cx + Math.cos(angle) * rx, y: cy + Math.sin(angle) * ry };
}

/** Dot ring radii inside the 210×176 silhouette (board dot positions). */
export const DOT_RX = 58;
export const DOT_RY = 60;

/** Default accent-node colors on the Main Brain (tutor-colored nodes, board H1). */
export const MAIN_BRAIN_NODE_ACCENTS = ["#F0ABFC", "#67E8F9", "#FDE68A", "#86EFAC"];

/** Hero panel gradient — never full-black, never red (doc 03 §1). */
export const HERO_PANEL_GRADIENT =
  "linear-gradient(135deg, #251458 0%, #312E81 55%, #1E1B4B 100%)";

/** Deterministic visual signature from the learner id (stable, no randomness; doc 00 pillar 5). */
export function signatureForLearner(learnerId: string): VisualSignature {
  let h = 0;
  for (let i = 0; i < learnerId.length; i++) h = (h * 31 + learnerId.charCodeAt(i)) % 360;
  return { primaryHue: h, accentHues: [(h + 150) % 360, (h + 40) % 360], pulseMs: 3400 };
}

function hueOfHex(hex: string): number | null {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) return null;
  const [r, g, b] = [m[1], m[2], m[3]].map((x) => parseInt(x, 16) / 255);
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  if (d === 0) return 0;
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return Math.round((h * 60 + 360) % 360);
}

/**
 * J4: the brain's look comes from brain-svc's visual_identity (computed from
 * the child's evidence). Before a brain exists there is none, and the stable
 * learner-id signature is used.
 */
export function signatureForBrain(
  learnerId: string,
  visualIdentity?: { primaryHue: string; secondaryHues: string[]; pulseRate: number | null } | null,
): VisualSignature {
  const primaryHue = visualIdentity ? hueOfHex(visualIdentity.primaryHue) : null;
  if (primaryHue === null || !visualIdentity) return signatureForLearner(learnerId);
  const fallback = signatureForLearner(learnerId);
  const accents = visualIdentity.secondaryHues
    .map(hueOfHex)
    .filter((h): h is number => h !== null)
    .slice(0, 3);
  return {
    primaryHue,
    accentHues: accents.length ? accents : fallback.accentHues,
    pulseMs: visualIdentity.pulseRate ? Math.round(3400 / visualIdentity.pulseRate) : fallback.pulseMs,
  };
}
