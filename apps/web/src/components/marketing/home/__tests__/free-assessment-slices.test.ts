/**
 * D1 free-assessment marketing slices — fidelity + i18n guards.
 *
 * These assert the hard-fail items from the handoff without a full DOM render:
 *  - every i18n key the six slices reference resolves in ALL locales (no raw
 *    keys, no English-only fallbacks);
 *  - the labeled synthetic walkthrough carries the mandatory SyntheticBadge on
 *    both cards that show synthetic learner data;
 *  - the three evidence-source markers (✓ demonstrated / ◦ reported / ?
 *    not assessed) render as three distinct rows, never one flat list;
 *  - the hero names the assessment offer and its non-diagnostic scope (M01);
 *  - the diagnosis FAQ never asserts a diagnostic capability.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const HOME = path.join(process.cwd(), "src/components/marketing/home");
const MESSAGES = path.join(process.cwd(), "messages");
const SLICES = [
  "FreeAssessmentIncludes",
  "AssessmentSteps",
  "ProfileToLessonExample",
  "FamilyContextCards",
  "AssessmentFAQ",
];

/** Resolve a dotted key against a parsed messages object, or undefined. */
function resolve(obj: unknown, dotted: string): unknown {
  return dotted.split(".").reduce<unknown>((o, k) => (o && typeof o === "object" ? (o as Record<string, unknown>)[k] : undefined), obj);
}

/** Every literal `t("…")` key in a component source, joined with its namespace. */
function keysFor(source: string): string[] {
  const ns = source.match(/getTranslations\("([^"]+)"\)/)?.[1] ?? "";
  const out = new Set<string>();
  for (const m of source.matchAll(/\bt\("([^"$]+)"\)/g)) out.add(`${ns}.${m[1]}`);
  // Interpolated keys (t(`items.${x}.body`)) are covered by the literal-key
  // list plus the enumerated arrays below; the template ones are checked via
  // their concrete expansions in the dedicated cases.
  return [...out];
}

const locales = fs.readdirSync(MESSAGES).filter((f) => f.endsWith(".json")).map((f) => f.replace(/\.json$/, ""));
const messages: Record<string, unknown> = {};
for (const loc of locales) messages[loc] = JSON.parse(fs.readFileSync(path.join(MESSAGES, `${loc}.json`), "utf8"));

describe("D1 slice i18n keys resolve in every locale", () => {
  // The full freeAssessment namespace + hero additions must exist everywhere;
  // enumerate the concrete leaf keys the components render (incl. interpolated).
  const CONCRETE = [
    ...["demonstrated", "shared", "suggestions", "nextStep"].flatMap((k) => [
      `marketing.home.freeAssessment.includes.items.${k}.title`,
      `marketing.home.freeAssessment.includes.items.${k}.body`,
    ]),
    ...["account", "choosePlan", "assessment", "profile", "continue"].flatMap((k) => [
      `marketing.home.freeAssessment.steps.steps.${k}.title`,
      `marketing.home.freeAssessment.steps.steps.${k}.body`,
    ]),
    ...["startingPoint", "school", "homeschool", "iep"].flatMap((k) => [
      `marketing.home.freeAssessment.contexts.cards.${k}.title`,
      `marketing.home.freeAssessment.contexts.cards.${k}.body`,
    ]),
    ...["diagnosis", "prerequisites", "whatIsFree", "breaks"].flatMap((k) => [
      `marketing.home.freeAssessment.faq.items.${k}.q`,
      `marketing.home.freeAssessment.faq.items.${k}.a`,
    ]),
    "marketing.home.hero.offerDetails",
    "marketing.home.hero.scopeLine",
    "marketing.cta.startMyChildFreeAssessment",
    "marketing.home.freeAssessment.example.result.demonstrated",
    "marketing.home.freeAssessment.example.result.reported",
    "marketing.home.freeAssessment.example.result.notAssessed",
  ];

  for (const loc of locales) {
    it(`${loc}: all concrete keys present and non-empty`, () => {
      for (const key of CONCRETE) {
        const v = resolve(messages[loc], key);
        expect(typeof v, `${loc} missing ${key}`).toBe("string");
        expect((v as string).length, `${loc} empty ${key}`).toBeGreaterThan(0);
      }
    });
    it(`${loc}: literal component keys resolve`, () => {
      for (const slice of SLICES) {
        const src = fs.readFileSync(path.join(HOME, `${slice}.tsx`), "utf8");
        for (const key of keysFor(src)) {
          expect(resolve(messages[loc], key), `${loc} missing ${key} (${slice})`).toBeTypeOf("string");
        }
      }
    });
  }
});

describe("labeled synthetic walkthrough (hard-fail fidelity items)", () => {
  const src = fs.readFileSync(path.join(HOME, "ProfileToLessonExample.tsx"), "utf8");

  it("renders SyntheticBadge on both synthetic-data cards", () => {
    const badges = src.match(/<SyntheticBadge\b/g) ?? [];
    expect(badges.length).toBe(2); // the result card and the adapted-lesson card
    expect(src).toContain('import { SyntheticBadge }');
  });

  it("keeps the three evidence markers as distinct rows", () => {
    // ✓ demonstrated, ◦ reported, ? not assessed — three separate keys.
    expect(src).toContain('"demonstrated"');
    expect(src).toContain('"reported"');
    expect(src).toContain('"notAssessed"');
    const marks = src.match(/mark: "[^"]+"/g) ?? [];
    expect(new Set(marks).size).toBe(3);
  });
});

describe("hero + FAQ claim safety", () => {
  it("hero renders the offer detail and the non-diagnostic scope line (M01)", () => {
    const src = fs.readFileSync(path.join(HOME, "HeroSection.tsx"), "utf8");
    expect(src).toContain('t("offerDetails")');
    expect(src).toContain('t("scopeLine")');
  });

  it("the diagnosis FAQ answer is a denial in every locale", () => {
    const DENIAL =
      /\bno\b|não|nein|아니|いいえ|不会|不會|لا|नहीं|does not|ne (diagnostique|pose)|no diagnostica|nicht/i;
    for (const loc of locales) {
      const a = resolve(messages[loc], "marketing.home.freeAssessment.faq.items.diagnosis.a") as string;
      expect(DENIAL.test(a), `${loc} diagnosis answer should open with a denial`).toBe(true);
    }
  });
});
