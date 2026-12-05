/**
 * P8 SEL / whole-learner free text: the learner's own words inside a
 * domainResponse value (check-in notes, scenario reflections, goal plans,
 * staff-measure descriptions, art descriptions and critique). Extracted on
 * the SERVER and screened with the platform's existing learner safety route
 * (`screenLearnerMessage`, the same screen tutor-svc chat and homework use);
 * no new escalation system. Pure; never logs the text.
 *
 * Health and SEL content stays OFF until the user signs it off: this module
 * only screens a response that already reached the server; it enables nothing.
 */
import {
  LEARNER_SAFETY_CATEGORY_PRECEDENCE,
  LEARNER_SAFETY_ROUTE_VERSION,
  screenLearnerMessage,
  type LearnerSafetyCategory,
} from "@aivo/aivo-intelligence-contracts";

export interface WholeLearnerFreeTextField {
  path: string;
  text: string;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0;

const TOP_LEVEL_TEXT: Readonly<Record<string, readonly string[]>> = {
  "HAR-CHECK@v1": ["note"],
  "VIG-FEEL@v1": ["note"],
  "HAR-SCEN@v1": ["reflection"],
  "COMP-SAFE@v1": ["reflection"],
  "HAR-GOAL@v1": ["goal", "obstacle", "ifThenPlan", "checkBack"],
  "MUSE-STUDIO@v1": ["description"],
  "MUSE-COLOR@v1": ["reflection"],
  "MUSE-CRIT@v1": ["describe", "analyze", "interpret", "judge"],
};

/** Every free-text field of a whole-learner value, with its JSON path. */
export function wholeLearnerFreeText(schema: string, value: unknown): WholeLearnerFreeTextField[] {
  if (!isRecord(value)) return [];
  const out: WholeLearnerFreeTextField[] = [];
  for (const key of TOP_LEVEL_TEXT[schema] ?? []) if (str(value[key])) out.push({ path: key, text: value[key] as string });
  if (schema === "HAR-GOAL@v1" && Array.isArray(value.steps)) value.steps.forEach((s, i) => str(s) && out.push({ path: `steps[${i}]`, text: s }));
  if ((schema === "CAD-STAFF@v1" && Array.isArray(value.measures)) || (schema === "MUSE-STUDIO@v1" && Array.isArray(value.elements))) {
    const list = (schema === "CAD-STAFF@v1" ? value.measures : value.elements) as unknown[];
    const name = schema === "CAD-STAFF@v1" ? "measures" : "elements";
    list.forEach((m, i) => isRecord(m) && str(m.description) && out.push({ path: `${name}[${i}].description`, text: m.description }));
  }
  return out;
}

export interface WholeLearnerScreen {
  route: "safety_route" | "continue";
  /** Paths whose text matched; the text itself is never returned for logging. */
  flaggedPaths: string[];
  /**
   * What the flagged text is about (D14), the most urgent across all
   * flagged paths by the shared precedence (an abuse disclosure first).
   * Null when nothing routed. Decides who is told; never the words.
   */
  category: LearnerSafetyCategory | null;
  /** Learner intent only (default false). Not a delivery; see BH-04. */
  shareWithAdult: boolean;
  version: typeof LEARNER_SAFETY_ROUTE_VERSION;
}

/** What a withheld free-text field reads as on every persisted row and every read of it. */
export const WHOLE_LEARNER_REDACTED = "[withheld: safety_route]";

/**
 * A deep copy of `value` with the text at each flagged path (the paths
 * `wholeLearnerFreeText` names: `note`, `steps[0]`, `measures[1].description`,
 * `elements[0].description`) replaced by WHOLE_LEARNER_REDACTED. The shape is
 * unchanged, so the value still parses and scores; the words are gone before
 * anything is persisted, which is what makes every later read redacted too.
 */
export function redactWholeLearnerFreeText<T>(value: T, paths: readonly string[]): T {
  if (!isRecord(value) || paths.length === 0) return value;
  const copy = JSON.parse(JSON.stringify(value)) as Record<string, unknown>;
  for (const path of paths) {
    const segments = path.split(".").flatMap((seg) => {
      const m = /^([^[\]]+)\[(\d+)\]$/.exec(seg);
      return m ? [m[1]!, Number(m[2])] : [seg];
    });
    let cursor: unknown = copy;
    for (let i = 0; i < segments.length - 1; i++) {
      const seg = segments[i]!;
      cursor = typeof seg === "number" ? (Array.isArray(cursor) ? cursor[seg] : undefined) : isRecord(cursor) ? cursor[seg] : undefined;
      if (cursor === undefined) break;
    }
    const last = segments[segments.length - 1]!;
    if (typeof last === "number") {
      if (Array.isArray(cursor) && typeof cursor[last] === "string") cursor[last] = WHOLE_LEARNER_REDACTED;
    } else if (isRecord(cursor) && typeof cursor[last] === "string") {
      cursor[last] = WHOLE_LEARNER_REDACTED;
    }
  }
  return copy as T;
}

export function screenWholeLearnerFreeText(schema: string, value: unknown): WholeLearnerScreen {
  const flaggedPaths: string[] = [];
  const categories = new Set<LearnerSafetyCategory>();
  for (const field of wholeLearnerFreeText(schema, value)) {
    const screen = screenLearnerMessage(field.text);
    if (screen.route !== "safety_route") continue;
    flaggedPaths.push(field.path);
    categories.add(screen.category);
  }
  return {
    route: flaggedPaths.length > 0 ? "safety_route" : "continue",
    flaggedPaths,
    category: LEARNER_SAFETY_CATEGORY_PRECEDENCE.find((c) => categories.has(c)) ?? null,
    shareWithAdult: isRecord(value) && value.shareWithAdult === true,
    version: LEARNER_SAFETY_ROUTE_VERSION,
  };
}
