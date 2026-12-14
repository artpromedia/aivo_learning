import { readFileSync } from "node:fs";
import { createTranslator } from "next-intl";
import { expect, it } from "vitest";
// Test only. Match the two facets in iep-svc/src/lib/serving-skills.ts without
// importing the curriculum or a second list of identifiers into the picker.
import { SERVING_GRAPHS } from "../../../../../../packages/skill-graphs/src/index";

const subjects = new Set(SERVING_GRAPHS.map((graph) => graph.subject));
const bands = new Set(SERVING_GRAPHS.flatMap((graph) => graph.skills.map((skill) => skill.gradeBand)));

it.each(["ar", "de", "en", "es", "fr", "hi", "ja", "ko", "pt", "zh"])(
  "names every serving subject and grade and formats skill actions in %s",
  (locale) => {
    const file = new URL(`../../../../messages/${locale}.json`, import.meta.url);
    const messages = JSON.parse(readFileSync(file, "utf8")).staffIep.author.edit.goals.picker;
    const t = createTranslator({ locale, messages, onError(error) { throw error; } });
    expect(subjects.size).toBeGreaterThan(0);
    expect(bands.size).toBeGreaterThan(0);
    for (const subject of subjects) {
      const name = t(`subjects.${subject}`).trim();
      expect(name, subject).not.toBe("");
      expect(name).not.toBe(subject);
    }
    for (const band of bands) {
      const name = /^[1-9]$|^1[0-2]$/.test(band) ? t("grade", { band }) : t(`gradeBands.${band}`);
      expect(name.trim(), band).not.toBe("");
      expect(name.trim()).not.toBe(band);
    }
    const title = "Understand unit fractions";
    for (const key of ["addTitle", "selectedTitle", "replaceTitle", "removeTitle"]) {
      expect(t(key, { title }), key).toContain(title);
    }
  },
);
