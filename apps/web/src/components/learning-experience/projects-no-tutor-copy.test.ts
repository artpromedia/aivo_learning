/**
 * The owner, 17 Dec: "Change tutor to subject in the projects copy". Learning is organised by
 * subject (DECISIONS.md D12), so no projects string names a tutor in any locale.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const LOCALES = ["en", "es", "fr", "de", "pt", "ar", "hi", "ja", "ko", "zh"] as const;
// The word each locale used for "tutor" in this namespace before the change.
const TUTOR_WORDS = /tutor|tuteur|lernbegleitung|المعلم المساعد|ट्यूटर|チューター|튜터|辅导/i;

function strings(node: unknown, path: string, out: Array<[string, string]>): Array<[string, string]> {
  if (typeof node === "string") out.push([path, node]);
  else if (node && typeof node === "object") {
    for (const [key, value] of Object.entries(node)) strings(value, `${path}.${key}`, out);
  }
  return out;
}

describe("projects copy names the subject, not a tutor", () => {
  it.each(LOCALES)("%s: no learningExperience.projects string says tutor", (locale) => {
    const messages = JSON.parse(readFileSync(join(__dirname, "..", "..", "..", "messages", `${locale}.json`), "utf8"));
    const projects = messages.learningExperience.projects;
    const offenders = strings(projects, "projects", []).filter(([, text]) => TUTOR_WORDS.test(text));
    expect(offenders).toEqual([]);
  });
});
