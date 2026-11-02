/**
 * marketing.gtm.tour — catalog gate for the rebuilt product tour (D02).
 *
 * Every locale must carry the full namespace with the same key structure and
 * ICU parameters as English (the tour is a commercial surface: an English
 * fallback is not acceptable), the retired "no video yet" / "one sitting"
 * phrasing must be gone in every locale's own words, no commercial figure may
 * be typed into copy (the drift gate's rule, applied to this namespace), the
 * glossary must survive translation, the capability the tour states about
 * syllabus / weekly-plan alignment must mirror the existing continuity copy,
 * the intro section must not point "below" at a tour that mounts above it,
 * and the retired hint claims must be gone in every locale: the lesson shell
 * halves credit after a hint unless the step forgives one asked-for hint, and
 * reports hinted work as supported (read-aloud never makes work supported).
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { locales, defaultLocale } from "@/i18n/config";

const dir = path.join(process.cwd(), "messages");
const read = (loc: string): Record<string, unknown> => JSON.parse(fs.readFileSync(path.join(dir, `${loc}.json`), "utf8"));
const get = (o: unknown, p: string): unknown =>
  p.split(".").reduce<unknown>((acc, k) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[k] : undefined), o);

function flatten(o: unknown, prefix = "", out: Record<string, string> = {}): Record<string, string> {
  if (typeof o === "string") out[prefix] = o;
  else if (Array.isArray(o)) o.forEach((v, i) => flatten(v, `${prefix}[${i}]`, out));
  else if (o && typeof o === "object") for (const [k, v] of Object.entries(o)) flatten(v, prefix ? `${prefix}.${k}` : k, out);
  return out;
}
const icuTokens = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

/**
 * The retired phrasing, per locale, taken from the strings the rebuild
 * replaced — the "Why there is no video here yet" section title and the
 * "one sitting" clause of the old close — plus the hint claims the review
 * retired: hints "never count against" the child, "always free" hints, and
 * read-aloud keeping the summary at "supported".
 */
const RETIRED: Record<string, string[]> = {
  en: ["no video", "one sitting", "first week", "by friday", "wedge", "never count against", "always free", "read-aloud stays on"],
  es: ["no hay un video", "de una sola vez", "nunca cuentan en contra", "siempre gratis", "sigue activada"],
  fr: ["pas encore de vidéo", "en une fois", "ne comptent jamais contre", "toujours gratuits", "reste activée"],
  de: ["kein Video", "dauert eine Sitzung", "nie angerechnet", "immer kostenlos", "Bleibt das Vorlesen an"],
  pt: ["não há um vídeo", "leva uma sessão", "nunca contam contra", "sempre grátis", "continuar ligada"],
  zh: ["没有视频", "一次即可完成", "绝不会对孩子造成不利", "始终免费", "朗读一直开启"],
  ja: ["動画がない", "1回で終わり", "不利になることはありません", "いつでも無料", "オンにしたままなら"],
  ko: ["영상이 없는", "한 번에 끝나며", "불리하게 작용하지 않습니다", "언제나 무료", "켠 채로 두면"],
  ar: ["لا يوجد فيديو", "سوى جلسة واحدة", "لا تُحسب أبدًا ضد", "مجانية دائمًا", "إذا بقيت القراءة"],
  hi: ["कोई वीडियो", "एक ही बैठक में", "विरुद्ध नहीं गिने जाते", "हमेशा मुफ़्त", "चालू रहता है"],
};
/** No video, no footage — in any locale's word for it. */
const VIDEO = /video|vídeo|vidéo|视频|動画|영상|فيديو|वीडियो/i;
/**
 * "Below" / "above" in each locale: the tour mounts through GtmSubPage
 * `children`, BEFORE the structured sections, so the intro section may not
 * point at it by position (tour-page.test.tsx pins that order).
 */
const POSITIONAL: Record<string, RegExp> = {
  en: /\b(below|above)\b/i,
  es: /\b(abajo|arriba)\b/i,
  fr: /ci-dessous|ci-dessus/i,
  de: /\b(unten|oben)\b/i,
  pt: /\b(abaixo|acima)\b/i,
  zh: /下方|上方/,
  ja: /下の|上の/,
  ko: /아래|위의/,
  ar: /أدناه|أعلاه/,
  hi: /नीचे|ऊपर/,
};
/** Literal prices, trial lengths and percentages — the pricing drift gate's rule. */
const FORBIDDEN = /\$\s?\d|\d\s?\$|(?<![\d{\w])(14|30)(?![\d}\w])|\d\s?%/;
/** Terms that must survive translation verbatim (i18n-contract DO_NOT_TRANSLATE, the ones this copy uses). */
const GLOSSARY = ["Aivo", "AAC"];
const hasTerm = (text: string, term: string) => new RegExp(`(?<!\\w)${term}(?:s)?(?!\\w)`).test(text);
/** Values legitimately identical to English: the synthetic learner's name in Latin-script locales. */
const IDENTICAL_OK = new Set(["walkthrough.data.learner.name"]);

const en = flatten(get(read(defaultLocale), "marketing.gtm.tour"));

describe("marketing.gtm.tour catalog", () => {
  it("english carries the full rebuilt namespace and the standing scope line", () => {
    for (const k of ["meta.title", "meta.description", "breadcrumb", "hero.eyebrow", "hero.title", "hero.lede", "hero.note", "close.title", "close.body", "faq.title"]) {
      expect(typeof en[k], k).toBe("string");
    }
    expect(Object.keys(en).filter((k) => /^sections\[\d+\]\.title$/.test(k)).length).toBe(3);
    expect(Object.keys(en).filter((k) => /^faq\.items\[\d+\]\.q$/.test(k)).length).toBe(3);
    expect(Object.values(en).some((v) => v.includes("Educational guidance, not a medical or autism diagnosis"))).toBe(true);
  });

  it("states syllabus / weekly-plan alignment only as the product supports it (the continuity wording)", () => {
    const line = en["walkthrough.steps.next.syllabus"];
    expect(line).toContain("Connect a supported LMS where available, or use syllabus and weekly-plan uploads");
    expect(get(read("en"), "marketing.home.continuity.body")).toContain("Connect a supported LMS where available, or use syllabus and weekly-plan uploads");
    expect(line).not.toMatch(/automatic|auto-sync|any LMS|every LMS/i);
  });

  for (const loc of locales) {
    const m = read(loc);
    const t = flatten(get(m, "marketing.gtm.tour"));

    it(`${loc}: same key structure as English, every value a non-empty string`, () => {
      expect(Object.keys(t).sort()).toEqual(Object.keys(en).sort());
      for (const [k, v] of Object.entries(t)) expect(v.trim().length, `${loc}: ${k} empty`).toBeGreaterThan(0);
    });

    it(`${loc}: the retired no-video / one-sitting phrasing is gone`, () => {
      const all = Object.values(t).join("\n");
      for (const phrase of RETIRED[loc] ?? []) expect(all.toLowerCase(), `${loc} still says "${phrase}"`).not.toContain(phrase.toLowerCase());
      expect(all, `${loc} mentions video`).not.toMatch(VIDEO);
    });

    it(`${loc}: the intro section does not point at the tour by position`, () => {
      expect(POSITIONAL[loc], `${loc}: no positional-word pattern`).toBeDefined();
      expect(t["sections[0].body"], `${loc}: sections[0].body`).not.toMatch(POSITIONAL[loc]);
    });

    it(`${loc}: no typed commercial figure — prices and percentages bind through ICU`, () => {
      const offenders = Object.entries(t).filter(([, v]) => FORBIDDEN.test(v));
      expect(offenders, offenders.map(([k, v]) => `${k}: ${v}`).join("\n")).toEqual([]);
      for (const k of ["walkthrough.steps.free.price", "walkthrough.steps.free.includes"]) {
        expect(icuTokens(t[k]).length, `${loc}: ${k} must bind its figures`).toBeGreaterThan(0);
      }
      expect(t["walkthrough.steps.free.trials"]).not.toMatch(/trial|-day/i);
    });

    it(`${loc}: the real ChoiceGrid's a11y labels exist (the tour renders the learner renderer)`, () => {
      for (const k of ["learner.lesson.a11y.choiceCorrect", "learner.lesson.a11y.choiceTryAgain"]) {
        expect(typeof get(m, k), `${loc}: ${k}`).toBe("string");
      }
    });

    if (loc !== defaultLocale) {
      it(`${loc}: ICU parity with English, glossary preserved, nothing left in English`, () => {
        for (const [k, v] of Object.entries(t)) {
          expect(icuTokens(v), `${loc}: ICU drift at ${k}`).toEqual(icuTokens(en[k]));
          for (const term of GLOSSARY) {
            if (hasTerm(en[k], term)) expect(hasTerm(v, term), `${loc}: ${term} lost at ${k}`).toBe(true);
          }
          if (!IDENTICAL_OK.has(k)) expect(v, `${loc}: ${k} is identical to English`).not.toBe(en[k]);
        }
      });
    }
  }
});
