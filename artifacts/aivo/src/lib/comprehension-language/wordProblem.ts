/**
 * NOVA-WP@v1 learner-work helpers shared by the web and native workspaces:
 * the in-progress (partial) response, the bar-model editor fields and the
 * response method the learner actually used. Nothing here judges the work.
 */
import type { WordProblemResponse } from "@aivo/lesson-shell/client";
import { normalizeDigits } from "@aivo/lesson-shell/client";

export type WpWork = Partial<WordProblemResponse>;
export type Bar = NonNullable<NonNullable<WordProblemResponse["represent"]>["bar"]>;
export type RepresentationKind = NonNullable<WordProblemResponse["represent"]>["kind"];

export const BAR_KINDS = ["part_whole", "compare", "equal_groups"] as const satisfies readonly Bar["kind"][];

export type BarFieldKey = "whole" | "parts_0" | "parts_1" | "larger" | "smaller" | "difference" | "groups" | "perGroup" | "total";

/** Editable bar-model fields per kind: `field` is the response path, `key` the copy key. */
export const BAR_FIELDS: Record<Bar["kind"], Array<{ field: string; key: BarFieldKey }>> = {
  part_whole: [{ field: "whole", key: "whole" }, { field: "parts.0", key: "parts_0" }, { field: "parts.1", key: "parts_1" }],
  compare: [{ field: "larger", key: "larger" }, { field: "smaller", key: "smaller" }, { field: "difference", key: "difference" }],
  equal_groups: [{ field: "groups", key: "groups" }, { field: "perGroup", key: "perGroup" }, { field: "total", key: "total" }],
};

export function emptyBar(kind: Bar["kind"]): Bar {
  if (kind === "part_whole") return { kind, whole: null, parts: [null, null] };
  if (kind === "compare") return { kind, larger: null, smaller: null, difference: null };
  return { kind, groups: null, perGroup: null, total: null };
}

export function setBarField(bar: Bar, field: string, value: number | null): Bar {
  if (bar.kind === "part_whole" && field.startsWith("parts.")) {
    const parts = [...bar.parts];
    parts[Number(field.slice(6))] = value;
    return { ...bar, parts };
  }
  return { ...bar, [field]: value } as Bar;
}

export function getBarField(bar: Bar, field: string): number | null {
  if (bar.kind === "part_whole" && field.startsWith("parts.")) return bar.parts[Number(field.slice(6))] ?? null;
  return (bar as unknown as Record<string, number | null>)[field] ?? null;
}

/** "text" once the learner typed anything (numbers, equations, explanation); otherwise "choice". */
export const typedMethod = (w: WpWork): WordProblemResponse["method"] =>
  w.facts?.quantities?.length || w.represent?.equations?.length || w.solve?.value != null || w.check?.explanation ? "text" : "choice";

/** A typed number, or null for blank / not-a-number (never coerced to 0). */
export const num = (v: string): number | null => {
  if (v.trim() === "") return null;
  let ascii = normalizeDigits(v.trim()).replace(/\u066b/g, ".");
  if (!ascii.includes(".") && /^[+-]?\d+,\d+$/.test(ascii)) ascii = ascii.replace(",", ".");
  const n = Number(ascii);
  return Number.isFinite(n) ? n : null;
};

export const toggle = (list: readonly string[] | undefined, id: string): string[] => {
  const s = new Set(list ?? []);
  if (s.has(id)) s.delete(id);
  else s.add(id);
  return [...s];
};
