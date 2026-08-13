/**
 * All-Tutors Agentic Program — critique_artwork_composition (tutor: muse,
 * creative arts).
 *
 * A deterministic rubric over the draw surface's TYPED descriptor (element
 * list + palette + technique tags) — never over pixels. There is no
 * approved vision path in the agent runtime, so any image payload in the
 * args is refused honestly rather than pretend-analysed.
 *
 * Guardrails the code alone can't show:
 *   - Composition and technique ONLY: the critique never interprets mood,
 *     meaning, or the learner's inner state. Every phrase in this module
 *     is reviewed against that line, and free-text inputs (goal, unknown
 *     technique tags, unknown color names) are never echoed into the
 *     result — echoing them would let arbitrary vocabulary ride into the
 *     model prompt around the tool result.
 *   - Learner ownership: the learner's goal is acknowledged, never
 *     restated, rewritten, or "improved"; growth ideas are optional
 *     ("you could try…"); creative_choices are offers, not corrections.
 *   - No fabricated findings: balance is "unknown" when no element carries
 *     a position, and only rubric dimensions actually observed become
 *     strengths.
 */
import type { DomainToolContext } from "../tools.js";

export const CRITIQUE_ARTWORK_COMPOSITION_SCHEMA: {
  description: string;
  parameters: Record<string, unknown>;
} = {
  description:
    "Critique the composition of the learner's OWN artwork from the draw surface's typed descriptor: " +
    "color variety, left/right balance, focal point, light/dark contrast, and technique tags. Returns " +
    "strengths tied to the learner's actual choices, optional growth ideas, and three next-step options. " +
    "Composition and technique only — never mood or meaning. Works on the typed descriptor only; there " +
    "is no vision path, so image data is refused.",
  parameters: {
    type: "object",
    properties: {
      elements: {
        type: "array",
        maxItems: 40,
        description: "Typed element list produced by the draw surface.",
        items: {
          type: "object",
          properties: {
            type: {
              type: "string",
              enum: ["shape", "line", "figure", "color_area", "text"],
            },
            color: { type: "string", description: "Color name, e.g. \"red\", \"light blue\"." },
            size: { type: "string", enum: ["small", "medium", "large"] },
            x: {
              type: "number",
              minimum: 0,
              maximum: 1,
              description: "Horizontal center: 0 = left edge, 1 = right edge.",
            },
            y: { type: "number", minimum: 0, maximum: 1 },
          },
          required: ["type"],
          additionalProperties: false,
        },
      },
      palette: {
        type: "array",
        maxItems: 12,
        items: { type: "string" },
        description: "Color names in the learner's palette.",
      },
      technique_tags: {
        type: "array",
        maxItems: 8,
        items: { type: "string" },
        description: 'Techniques the surface observed, e.g. "shading", "outline", "pattern", "collage".',
      },
      goal: {
        type: "string",
        maxLength: 120,
        description:
          "The learner's stated intent. Acknowledged as theirs — the critique never restates or rewrites it.",
      },
    },
    required: ["elements"],
    additionalProperties: false,
  },
};

const ELEMENT_TYPES = new Set(["shape", "line", "figure", "color_area", "text"]);
const SIZES = new Set(["small", "medium", "large"]);
const MAX_ELEMENTS = 40;
const MAX_PALETTE = 12;
const MAX_TAGS = 8;
const MAX_GOAL_CHARS = 120;
// A string this long under an image-ish key can only be an encoded payload.
const IMAGE_PAYLOAD_MIN_CHARS = 200;

// Reviewed technique vocabulary. Tags outside this set still came from the
// caller's free text, so they are dropped (not echoed) — see header.
const KNOWN_TECHNIQUES = new Set([
  "shading", "outline", "pattern", "collage", "hatching", "cross-hatching",
  "blending", "stippling", "tracing", "layering", "sketching", "smudging",
  "symmetry", "perspective", "silhouette", "gradient",
]);

// Small light/dark family lookup for the contrast check. Mid colors exist
// only so real learner choices can be NAMED in strengths — an unrecognized
// color still counts toward variety but is never echoed by name.
const LIGHT_COLORS = new Set([
  "white", "yellow", "cream", "ivory", "beige", "pink", "peach", "gold",
  "lavender", "mint", "aqua", "cyan", "silver",
]);
const DARK_COLORS = new Set([
  "black", "navy", "brown", "maroon", "burgundy", "charcoal", "indigo", "plum",
]);
const MID_COLORS = new Set([
  "red", "orange", "green", "blue", "purple", "violet", "teal", "magenta",
  "turquoise", "gray", "grey", "tan", "olive", "lime", "coral", "salmon",
  "crimson", "scarlet", "emerald", "rose",
]);

const NOTE = "feedback describes composition and technique only";

const clip = (v: unknown, max = 200): string => String(v ?? "").slice(0, max);

const normalizeColor = (c: string): string =>
  c.trim().toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " ");

const isLight = (c: string): boolean => LIGHT_COLORS.has(c) || /^(light|pale|pastel) /.test(c);
const isDark = (c: string): boolean => DARK_COLORS.has(c) || /^(dark|deep) /.test(c);

/** A color we may echo by name: base word (after any family prefix) is in the lookup. */
function isNameable(c: string): boolean {
  if (LIGHT_COLORS.has(c) || DARK_COLORS.has(c) || MID_COLORS.has(c)) return true;
  const m = c.match(/^(?:light|pale|pastel|dark|deep) (.+)$/);
  return m !== null && (LIGHT_COLORS.has(m[1]) || DARK_COLORS.has(m[1]) || MID_COLORS.has(m[1]));
}

/** Deep scan for image payloads anywhere in the args — no vision path exists. */
function containsImagePayload(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(containsImagePayload);
  if (value === null || typeof value !== "object") return false;
  for (const [key, v] of Object.entries(value)) {
    if (typeof v === "string") {
      if (key === "image_base64" && v.length > 0) return true;
      if (/image|photo|picture/i.test(key) && v.length >= IMAGE_PAYLOAD_MIN_CHARS) return true;
    } else if (containsImagePayload(v)) {
      return true;
    }
  }
  return false;
}

interface ParsedElement {
  type: string;
  color: string | null;
  size: string | null;
  x: number | null;
}

type Balance = "balanced" | "left-weighted" | "right-weighted" | "unknown";

const CHOICE_LABELS: Record<string, string> = {
  "add-contrast": "Add a dark color next to a light one",
  "vary-size": "Make one element much larger than the rest",
  "balance-layout": "Place a new element on the emptier side",
  "add-color": "Bring in one color you have not used yet",
  "repeat-pattern": "Repeat one shape to build a pattern",
  "mirror-element": "Mirror an element on the other side",
};
// Fill order when the rubric finds fewer than three gaps — six unique ids
// guarantee exactly three options after de-duplication.
const CHOICE_FILL_ORDER = [
  "repeat-pattern", "add-contrast", "vary-size", "add-color", "balance-layout", "mirror-element",
] as const;

export function critiqueArtworkComposition(
  args: Record<string, unknown>,
  _ctx: DomainToolContext,
): Record<string, unknown> {
  if (containsImagePayload(args)) {
    return {
      error:
        "image analysis unavailable — no approved vision path; use the draw surface's typed descriptor",
    };
  }

  if (!Array.isArray(args.elements) || args.elements.length === 0) {
    return {
      error:
        "no elements to critique — ask the draw surface for its typed descriptor and pass the elements array",
    };
  }
  if (args.goal !== undefined && typeof args.goal !== "string") {
    return { error: "goal must be a short string (the learner's stated intent)" };
  }
  if (
    args.palette !== undefined &&
    (!Array.isArray(args.palette) || args.palette.some((p) => typeof p !== "string"))
  ) {
    return { error: "palette must be an array of color-name strings" };
  }
  if (
    args.technique_tags !== undefined &&
    (!Array.isArray(args.technique_tags) || args.technique_tags.some((t) => typeof t !== "string"))
  ) {
    return { error: "technique_tags must be an array of technique-name strings" };
  }

  // Silent clip: a canvas past the 40-element descriptor cap still gets a
  // critique, computed over its first 40 elements.
  const rawElements = args.elements.slice(0, MAX_ELEMENTS);
  const elements: ParsedElement[] = [];
  for (let i = 0; i < rawElements.length; i++) {
    const raw = rawElements[i];
    if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
      return { error: `elements[${i}] must be an object from the draw surface's typed descriptor` };
    }
    const el = raw as Record<string, unknown>;
    if (typeof el.type !== "string" || !ELEMENT_TYPES.has(el.type)) {
      return { error: `elements[${i}].type must be one of shape, line, figure, color_area, text` };
    }
    if (el.color !== undefined && typeof el.color !== "string") {
      return { error: `elements[${i}].color must be a color-name string` };
    }
    if (el.size !== undefined && (typeof el.size !== "string" || !SIZES.has(el.size))) {
      return { error: `elements[${i}].size must be small, medium, or large` };
    }
    for (const axis of ["x", "y"] as const) {
      const v = el[axis];
      if (v !== undefined && (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > 1)) {
        return { error: `elements[${i}].${axis} must be a number between 0 and 1` };
      }
    }
    elements.push({
      type: el.type,
      color: typeof el.color === "string" && el.color.trim() ? normalizeColor(el.color) : null,
      size: typeof el.size === "string" ? el.size : null,
      x: typeof el.x === "number" ? el.x : null,
    });
  }

  const goal = typeof args.goal === "string" ? clip(args.goal.trim(), MAX_GOAL_CHARS) : "";
  const palette = (Array.isArray(args.palette) ? (args.palette as string[]) : [])
    .slice(0, MAX_PALETTE)
    .map(normalizeColor)
    .filter((c) => c.length > 0);
  const techniques = (Array.isArray(args.technique_tags) ? (args.technique_tags as string[]) : [])
    .map((t) => t.trim().toLowerCase())
    .filter((t) => KNOWN_TECHNIQUES.has(t))
    .slice(0, MAX_TAGS);

  // ---- Rubric: color variety --------------------------------------------
  const distinctColors = new Set<string>();
  for (const el of elements) if (el.color) distinctColors.add(el.color);
  for (const c of palette) distinctColors.add(c);
  const colorCount = distinctColors.size;
  const colorVariety = colorCount <= 1 ? "limited" : colorCount <= 3 ? "moderate" : "rich";
  const nameableColors = [...distinctColors].filter(isNameable);

  // ---- Rubric: balance (left/right thirds occupancy) --------------------
  const positioned = elements.filter((el) => el.x !== null);
  const leftCount = positioned.filter((el) => (el.x as number) < 1 / 3).length;
  const rightCount = positioned.filter((el) => (el.x as number) > 2 / 3).length;
  let balance: Balance;
  if (positioned.length === 0) balance = "unknown";
  else if (Math.abs(leftCount - rightCount) <= 1) balance = "balanced";
  else balance = leftCount > rightCount ? "left-weighted" : "right-weighted";

  // ---- Rubric: focal point (any large element, or real size variance) ---
  const largeElement = elements.find((el) => el.size === "large") ?? null;
  const distinctSizes = new Set(elements.filter((el) => el.size).map((el) => el.size as string));
  const focalPoint = largeElement !== null || distinctSizes.size >= 2 ? "present" : "absent";

  // ---- Rubric: contrast (light + dark families both in play) ------------
  const lightColor = [...distinctColors].find(isLight) ?? null;
  const darkColor = [...distinctColors].find(isDark) ?? null;
  const contrast = lightColor !== null && darkColor !== null ? "present" : "absent";

  // ---- Strengths: only dimensions actually observed, learner-owned ------
  const strengths: string[] = [];
  if (goal) {
    // Acknowledged, never restated: echoing the goal would put the
    // learner's free text into the model prompt (see header).
    strengths.push("You set your own goal for this piece, and every choice in it is yours.");
  }
  if (colorCount >= 2) {
    const named =
      nameableColors.length >= 2 ? ` (like ${nameableColors[0]} and ${nameableColors[1]})` : "";
    strengths.push(`You worked with ${colorCount} different colors${named} — real variety.`);
  }
  if (contrast === "present" && isNameable(lightColor as string) && isNameable(darkColor as string)) {
    strengths.push(
      `Placing light ${lightColor} against dark ${darkColor} makes your elements stand out.`,
    );
  }
  if (balance === "balanced" && positioned.length >= 2) {
    strengths.push("Your elements spread across both sides of the canvas — a balanced layout.");
  }
  if (largeElement) {
    strengths.push(`The large ${largeElement.type.replace("_", " ")} gives the piece a clear focal point.`);
  } else if (focalPoint === "present") {
    strengths.push("You mixed element sizes, which guides the eye through the piece.");
  }
  if (techniques.length > 0) {
    strengths.push(`You used ${techniques.join(", ")} — deliberate technique choices.`);
  }
  if (strengths.length === 0) {
    strengths.push(
      `You placed ${elements.length} element${elements.length === 1 ? "" : "s"} on the canvas — a start that is yours to build on.`,
    );
  }

  // ---- Growth ideas: optional phrasing only, gaps in rubric order -------
  const growthIdeas: string[] = [];
  if (colorVariety === "limited") {
    growthIdeas.push("You could try adding one or two new colors for more variety.");
  }
  if (contrast === "absent") {
    growthIdeas.push("You could try putting a light color next to a dark one so shapes stand out.");
  }
  if (balance === "left-weighted" || balance === "right-weighted") {
    const emptier = balance === "left-weighted" ? "right" : "left";
    growthIdeas.push(`You could try adding an element on the ${emptier} side to even out the layout.`);
  }
  if (focalPoint === "absent") {
    growthIdeas.push("You could try making one element larger so the eye has a place to land.");
  }
  if (growthIdeas.length === 0) {
    growthIdeas.push("You could try repeating one of your shapes to build a pattern.");
  }

  // ---- Creative choices: exactly three typed offers, gap-driven first ---
  const choiceIds: string[] = [];
  const offer = (id: string) => {
    if (!choiceIds.includes(id)) choiceIds.push(id);
  };
  if (contrast === "absent") offer("add-contrast");
  if (focalPoint === "absent") offer("vary-size");
  if (balance === "left-weighted" || balance === "right-weighted") offer("balance-layout");
  if (colorVariety === "limited") offer("add-color");
  for (const id of CHOICE_FILL_ORDER) {
    if (choiceIds.length >= 3) break;
    offer(id);
  }

  return {
    composition: {
      element_count: elements.length,
      color_variety: colorVariety,
      distinct_colors: colorCount,
      colors_named: nameableColors.slice(0, 6),
      balance,
      focal_point: focalPoint,
      contrast,
      techniques_acknowledged: techniques,
    },
    strengths: strengths.slice(0, 3).map((s) => clip(s)),
    growth_ideas: growthIdeas.slice(0, 2).map((g) => clip(g)),
    creative_choices: choiceIds.slice(0, 3).map((id) => ({ id, label: CHOICE_LABELS[id] })),
    note: NOTE,
  };
}
