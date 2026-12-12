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
 * Raw markup in learner-facing output. The check reads every string the
 * output carries, unescaped: a lesson's content is a JSON string, so it is
 * parsed and its string values are read too. Reading JSON.stringify(output)
 * instead turned a newline inside a tag into the two characters "\n", which
 * a tag pattern then had to guess at.
 *
 * A tag is `<` IMMEDIATELY followed by a tag name, then either nothing or
 * whitespace or `/` and attribute text, then `>`, with no `<` in between. It
 * counts as markup when the name is an HTML, SVG or MathML element, a custom
 * element (a hyphen in the name), or when it carries an attribute
 * assignment: an unknown element with an event-handler attribute
 * (`<x onmouseover=...>`) still runs script in a browser.
 *
 * The earlier pattern /<\s*[a-z!][^>]*>/i matched a `<` before any word and
 * the next `>` anywhere later, across steps, so a measurement lesson that
 * compares units ("cm < m", later "km > m") was refused as critical:
 * Deploy - Staging runs 48853854550 and 48884033891 could not stock a single
 * reviewed lesson for ccss-math.4.MD.A.1.
 */
const TAG_PATTERN = /<\/?([a-z][a-z0-9-]*)((?:[\s/][^<>]*)?)>/gi;
const MARKUP_DECLARATION_PATTERN = /<!(?:--|doctype\b|\[cdata\[)/i;
const RAW_SVG_PATTERN = /<svg\b/i;
const ATTRIBUTE_ASSIGNMENT_PATTERN = /[a-z_:][a-z0-9_.:-]*\s*=/i;

const MARKUP_ELEMENTS: ReadonlySet<string> = new Set(
  (
    // HTML
    "a abbr address area article aside audio b base bdi bdo blockquote body br button canvas caption cite code col " +
    "colgroup data datalist dd del details dfn dialog div dl dt em embed fieldset figcaption figure footer form frame " +
    "frameset h1 h2 h3 h4 h5 h6 head header hgroup hr html i iframe img input ins kbd label legend li link main map mark " +
    "marquee menu meta meter nav noembed noframes noscript object ol optgroup option output p param picture plaintext " +
    "portal pre progress q rp rt ruby s samp script search section select slot small source span strike strong style sub " +
    "summary sup table tbody td template textarea tfoot th thead time title tr track tt u ul var video wbr xmp applet " +
    "basefont bgsound big blink center font image isindex keygen listing multicol nextid nobr spacer " +
    // SVG
    "svg animate animatemotion animatetransform circle clippath defs desc ellipse feblend fecolormatrix filter " +
    "foreignobject g line lineargradient marker mask metadata path pattern polygon polyline radialgradient rect set stop " +
    "switch symbol text textpath tspan use view " +
    // MathML
    "math mi mn mo ms mtext mrow mfrac msqrt mroot msup msub msubsup mtable mtr mtd semantics annotation annotation-xml"
  ).split(" "),
);

function isMarkupTag(name: string, rest: string): boolean {
  const tag = name.toLowerCase();
  return MARKUP_ELEMENTS.has(tag) || tag.includes("-") || ATTRIBUTE_ASSIGNMENT_PATTERN.test(rest);
}

const MAX_STRINGS = 2_000;
const MAX_DEPTH = 12;

/** Every string the output carries, with JSON-looking strings parsed and read as well (bounded). */
export function outputStrings(output: unknown): string[] {
  const out: string[] = [];
  const visit = (value: unknown, depth: number): void => {
    if (out.length >= MAX_STRINGS || depth > MAX_DEPTH) return;
    if (typeof value === "string") {
      out.push(value);
      const trimmed = value.trim();
      if ((trimmed.startsWith("{") || trimmed.startsWith("[")) && trimmed.length > 1) {
        // A model's lesson script may arrive fenced or with trailing prose;
        // only a string that parses whole is walked, and the raw string above
        // is always checked as well.
        try {
          visit(JSON.parse(trimmed), depth + 1);
        } catch {
          /* not JSON: the raw string is already checked */
        }
      }
      return;
    }
    if (Array.isArray(value)) {
      for (const item of value) visit(item, depth + 1);
      return;
    }
    if (value !== null && typeof value === "object") {
      for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
        out.push(key);
        visit(item, depth + 1);
      }
    }
  };
  visit(output, 0);
  return out;
}

export function containsRawMarkup(text: string): boolean {
  if (RAW_SVG_PATTERN.test(text) || MARKUP_DECLARATION_PATTERN.test(text)) return true;
  TAG_PATTERN.lastIndex = 0;
  for (let m = TAG_PATTERN.exec(text); m !== null; m = TAG_PATTERN.exec(text)) {
    if (isMarkupTag(m[1]!, m[2] ?? "")) return true;
    // A tag-shaped run that is not markup ("<m and km>" in "cm<m and km>m")
    // may hide a real tag after its first character.
    TAG_PATTERN.lastIndex = m.index + 1;
  }
  return false;
}

export function detectRawMarkupInjection(input: EvaluateInput): ViolationReport[] {
  const violations: ViolationReport[] = [];
  if (outputStrings(input.output).some(containsRawMarkup)) {
    violations.push({
      code: "raw_markup_injection",
      message: "Output contains raw HTML or SVG.",
    });
  }
  return violations;
}
