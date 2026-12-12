import type { EvaluateInput, ViolationReport } from "./types.js";

export function evaluateSurfaceRequirements(input: EvaluateInput): ViolationReport[] {
  const violations: ViolationReport[] = [];
  const required = new Set(input.requiredSurfaces ?? []);
  if (required.size === 0) return violations;
  const output =
    typeof input.output === "object" && input.output !== null
      ? (input.output as { surfaces?: Array<{ type?: string }> })
      : null;
  const declaredSurfaces = new Set(
    (output?.surfaces ?? []).map((s) => s.type ?? "").filter(Boolean),
  );
  for (const requirement of required) {
    if (!declaredSurfaces.has(requirement)) {
      violations.push({
        code: `missing_required_surface_${requirement}`,
        message: `Output is missing required surface: ${requirement}.`,
      });
    }
  }
  return violations;
}

/**
 * Raw markup in learner-facing output.
 *
 * The pattern is the earlier one with one change: the tag name must follow
 * `<` directly. The earlier /<\s*[a-z!][^>]*>/i also allowed whitespace
 * there, so a measurement lesson that compares units ("cm < m" in one step,
 * "km > m" in a later one) matched from the first `<` to the later `>` and
 * was refused as critical: Deploy - Staging runs 48853854550 and 48884033891
 * could not stock one reviewed lesson for ccss-math.4.MD.A.1. An HTML parser
 * never opens a tag at `<` followed by whitespace, so dropping `\s*` removes
 * only matches that are not markup. Everything else is unchanged: the whole
 * output is still scanned as JSON.stringify(output), with no size or depth
 * bound and no list of element names (a review of a narrower rewrite found
 * attribute values containing `<`, unusual tag names and size bounds that
 * each hid an executable tag).
 *
 * As an addition, every string the output carries is also scanned decoded,
 * with JSON-looking strings parsed (a lesson's content is a JSON string), so
 * a tag written with JSON escapes such as \u003c is found too. This can only
 * add matches.
 */
const RAW_HTML_PATTERN = /<[a-z!/?][^>]*>/i;
const RAW_SVG_PATTERN = /<svg\b/i;

function hasRawMarkup(text: string): boolean {
  return RAW_SVG_PATTERN.test(text) || RAW_HTML_PATTERN.test(text);
}

/** Strings the output carries, decoded; JSON-looking strings are parsed and walked too. Best effort: the full JSON.stringify scan is the guarantee. */
function decodedStrings(output: unknown): string[] {
  const out: string[] = [];
  const visit = (value: unknown, depth: number): void => {
    if (depth > 64) return;
    if (typeof value === "string") {
      out.push(value);
      const trimmed = value.trim();
      if (trimmed.length > 1 && (trimmed.startsWith("{") || trimmed.startsWith("["))) {
        try {
          visit(JSON.parse(trimmed), depth + 1);
        } catch {
          /* not whole JSON: the string itself is already scanned */
        }
      }
    } else if (Array.isArray(value)) {
      for (const item of value) visit(item, depth + 1);
    } else if (value !== null && typeof value === "object") {
      for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
        out.push(key);
        visit(item, depth + 1);
      }
    }
  };
  visit(output, 0);
  return out;
}

export function containsRawMarkup(output: unknown): boolean {
  const text = typeof output === "string" ? output : JSON.stringify(output) ?? "";
  return hasRawMarkup(text) || decodedStrings(output).some(hasRawMarkup);
}

export function detectRawMarkupInjection(input: EvaluateInput): ViolationReport[] {
  const violations: ViolationReport[] = [];
  if (containsRawMarkup(input.output)) {
    violations.push({
      code: "raw_markup_injection",
      message: "Output contains raw HTML or SVG.",
    });
  }
  return violations;
}
