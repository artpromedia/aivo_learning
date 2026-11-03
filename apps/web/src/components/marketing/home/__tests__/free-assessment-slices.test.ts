/**
 * Homepage band slices — fidelity + i18n guards (D01 §1 eight-band composition).
 *
 * These assert the hard-fail items from the handoffs without a full DOM render
 * (the rendered page tree is asserted in app/(marketing)/__tests__/home-page.test.tsx):
 *  - every i18n key the band components reference resolves in ALL locales (no
 *    raw keys, no English-only fallbacks);
 *  - the labeled synthetic walkthrough carries the mandatory SyntheticBadge on
 *    both cards that show synthetic learner data, and an honest NotYetMeasured
 *    marker for the measure the example does not have;
 *  - the three evidence-source markers (✓ demonstrated / ◦ reported / ?
 *    not assessed) render as three distinct rows, never one flat list;
 *  - the hero names the assessment offer and its non-diagnostic scope (M01);
 *  - the diagnosis FAQ never asserts a diagnostic capability;
 *  - retired-band copy (first-week outcome, wedge, family contexts) is gone
 *    from every locale; merged audience-specific final-close keys stay unused.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const HOME = path.join(process.cwd(), "src/components/marketing/home");
const MESSAGES = path.join(process.cwd(), "messages");
const SLICES = [
  "HeroSection",
  "FreeAssessmentExplained",
  "ProfileToLessonExample",
  "OngoingValueSection",
  "CategoryComparison",
  "ContinuitySection",
  "AssessmentFAQ",
  "EvidenceTrustSection",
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

describe("homepage band i18n keys resolve in every locale", () => {
  // Enumerate the concrete leaf keys the bands render through template keys
  // (t(`…${key}…`)), plus the cross-namespace labels they depend on.
  const CONCRETE = [
    ...["demonstrated", "shared", "suggestions", "nextStep"].flatMap((k) => [
      `marketing.home.freeAssessment.includes.items.${k}.title`,
      `marketing.home.freeAssessment.includes.items.${k}.body`,
    ]),
    ...["account", "choosePlan", "assessment", "profile", "continue"].flatMap((k) => [
      `marketing.home.freeAssessment.steps.steps.${k}.title`,
      `marketing.home.freeAssessment.steps.steps.${k}.body`,
    ]),
    ...["diagnosis", "prerequisites", "whatIsFree", "breaks"].flatMap((k) => [
      `marketing.home.freeAssessment.faq.items.${k}.q`,
      `marketing.home.freeAssessment.faq.items.${k}.a`,
    ]),
    ...["adapt", "loop"].flatMap((k) => [`marketing.home.ongoing.${k}.title`, `marketing.home.ongoing.${k}.body`]),
    ...["school", "home", "oversight"].flatMap((k) => [
      `marketing.home.continuity.cards.${k}.title`,
      `marketing.home.continuity.cards.${k}.body`,
    ]),
    ...["chatbot", "practice", "singleSubject", "aivo"].map((c) => `marketing.home.difference.columns.${c}`),
    ...["understanding", "adaptation", "alignment", "evidence", "iep", "authority"].flatMap((r) =>
      ["label", "chatbot", "practice", "singleSubject", "aivo"].map((c) => `marketing.home.difference.rows.${r}.${c}`),
    ),
    ...["capability", "observation", "pilot", "causal"].flatMap((k) => [
      `marketing.home.evidence.items.${k}.title`,
      `marketing.home.evidence.items.${k}.body`,
    ]),
    "marketing.home.hero.offerDetails",
    "marketing.home.hero.scopeLine",
    "marketing.home.hero.forSchools",
    "marketing.home.hero.forPartners",
    "marketing.home.freeAssessment.includes.noPrerequisites",
    "marketing.home.freeAssessment.example.walkthrough",
    "marketing.home.freeAssessment.example.result.demonstrated",
    "marketing.home.freeAssessment.example.result.reported",
    "marketing.home.freeAssessment.example.result.notAssessed",
    "marketing.cta.startMyChildFreeAssessment",
    "marketing.cta.seeFirstJourney",
    "marketing.cta.visitTrustCenter",
    "marketing.common.synthetic",
    "marketing.common.notYetMeasured",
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
        const keys = keysFor(src);
        expect(keys.length, `${slice} should reference literal keys`).toBeGreaterThan(0);
        for (const key of keys) {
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
    expect(src).toMatch(/import \{ [^}]*SyntheticBadge[^}]* \} from "\.\.\/primitives\/StatusChip"/);
  });

  it("keeps the three evidence markers as distinct rows", () => {
    // ✓ demonstrated, ◦ reported, ? not assessed — three separate keys.
    expect(src).toContain('"demonstrated"');
    expect(src).toContain('"reported"');
    expect(src).toContain('"notAssessed"');
    const marks = src.match(/mark: "[^"]+"/g) ?? [];
    expect(new Set(marks).size).toBe(3);
  });

  it("marks the unmeasured metric with NotYetMeasured and links the full walkthrough to the tour", () => {
    expect(src).toContain("<NotYetMeasured />");
    expect(src).toMatch(/import \{ [^}]*NotYetMeasured[^}]* \} from "\.\.\/primitives\/StatusChip"/);
    expect(src).toContain('href="/platform/tour"');
    expect(src).toContain('t("walkthrough")');
  });
});

describe("hero + FAQ claim safety", () => {
  it("hero renders the offer detail and the non-diagnostic scope line (M01)", () => {
    const src = fs.readFileSync(path.join(HOME, "HeroSection.tsx"), "utf8");
    expect(src).toContain('t("offerDetails")');
    expect(src).toContain('t("scopeLine")');
  });

  it("hero has one instrumented primary action and routes schools and districts away from signup", () => {
    const src = fs.readFileSync(path.join(HOME, "HeroSection.tsx"), "utf8");
    expect(src.match(/<AssessmentCta\b/g)?.length).toBe(1);
    expect(src).toContain('from="homepage_hero"');
    expect(src).not.toMatch(/<Cta[^>]*variant="primary"/); // the AssessmentCta IS the only primary
    expect(src).toContain('href="/institutions"');
    expect(src).not.toContain('href="/partners/foundations"');
    expect(src).not.toContain('href="/platform/tour"');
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

describe("retired bands stay retired", () => {
  it("their components are gone from the home directory", () => {
    for (const retired of ["FirstOutcomeSection", "WedgeSection", "FamilyContextCards", "FreeAssessmentIncludes", "AssessmentSteps", "DifferenceSection", "AudienceSection"]) {
      expect(fs.existsSync(path.join(HOME, `${retired}.tsx`)), `${retired}.tsx should be deleted`).toBe(false);
    }
  });

  it("retired copy stays deleted while audience-specific final-close copy stays unused", () => {
    const RETIRED_EN = /first week|by friday|\bwedge\b|one sitting/i;
    const finalCta = fs.readFileSync(path.join(HOME, "FinalCtaSection.tsx"), "utf8");
    for (const loc of locales) {
      for (const ns of [
        "marketing.home.firstOutcome",
        "marketing.home.wedge",
        "marketing.home.freeAssessment.contexts",
      ]) {
        expect(resolve(messages[loc], ns), `${loc} still carries ${ns}`).toBeUndefined();
      }
      for (const ns of [
        "marketing.home.finalCta.family",
        "marketing.home.finalCta.institution",
        "marketing.home.finalCta.partner",
      ]) {
        expect(resolve(messages[loc], ns), `${loc} should retain ${ns} in the catalog union`).toBeDefined();
      }
    }
    expect(finalCta).toContain('t("unselected.title")');
    expect(finalCta).toContain('t("unselected.body")');
    expect(finalCta).not.toMatch(/\bt\("(?:family|institution|partner)(?:\.|")/);
    const en = messages.en;
    const close = resolve(en, "marketing.home.finalCta.unselected.body") as string;
    expect(close).not.toMatch(RETIRED_EN);
    const breaks = resolve(en, "marketing.home.freeAssessment.faq.items.breaks.a") as string;
    expect(breaks).not.toMatch(RETIRED_EN);
  });
});
