import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const enCatalog = JSON.parse(
  readFileSync(resolve(process.cwd(), "messages/en.json"), "utf8"),
) as Record<string, unknown>;

const CHECKED_ROOTS = [
  "learner",
  "todayTasks",
  "learnerStage",
  "learnerStageV1",
  "learningExperience.projects",
  "mobile.nav",
];

/**
 * Explicit allow-list (D12 item 3 + lead-owned namespaces):
 * - `learner.homework.*` and `learner.lesson.homework.*`: homework help is the
 *   one learner surface where a named tutor is allowed (D12 item 3).
 * - `learningExperience.projects.*`: owned by the lead (`components/learning-experience/*`,
 *   reported in report-antigravity.md for the lead's projects pass).
 */
const ALLOWED_KEY_PATTERNS: RegExp[] = [
  /^learner\.homework\./,
  /^learner\.lesson\.homework\./,
  /^learningExperience\.projects\./,
];

function getPath(obj: Record<string, unknown>, dotted: string): unknown {
  return dotted
    .split(".")
    .reduce<unknown>(
      (acc, part) =>
        acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined,
      obj,
    );
}

function collectStrings(node: unknown, prefix: string, out: Array<[string, string]>) {
  if (typeof node === "string") {
    out.push([prefix, node]);
    return;
  }
  if (!node || typeof node !== "object") return;
  for (const [key, val] of Object.entries(node as Record<string, unknown>)) {
    collectStrings(val, prefix ? `${prefix}.${key}` : key, out);
  }
}

describe("P6 catalog guard — no {tutor} or 'tutor' outside homework help", () => {
  it("contains no tutor wording or {tutor} placeholders in checked learner namespaces", () => {
    const violations: Array<{ key: string; value: string }> = [];

    for (const root of CHECKED_ROOTS) {
      const subtree = getPath(enCatalog, root);
      if (!subtree) continue;
      const entries: Array<[string, string]> = [];
      collectStrings(subtree, root, entries);
      for (const [key, value] of entries) {
        if (ALLOWED_KEY_PATTERNS.some((rx) => rx.test(key))) continue;
        if (value.includes("{tutor}") || /\btutor(s)?\b/i.test(value)) {
          violations.push({ key, value });
        }
      }
    }

    expect(violations).toEqual([]);
  });
});
