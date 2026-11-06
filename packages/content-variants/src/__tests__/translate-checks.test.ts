/**
 * K-T2 automated draft checks: each with a failing and a passing case.
 * Synthetic English and synthetic drafts only; no provider call.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { detectProtectedSpans, type ProtectContext } from "../server/protect.js";
import {
  approvedGlossaryRenderings,
  backTranslationCheck,
  displayWidth,
  estimateReadingLevel,
  icuArguments,
  judgeReadingLevel,
  lengthBudget,
  runDraftChecks,
  type CheckId,
  type GlossaryRendering,
} from "../server/translate/index.js";
import type { ProtectedSpan } from "../types.js";
import { OPTIONS } from "./fixtures.js";

const glossaryDoc: unknown = JSON.parse(readFileSync(new URL("../../../../docs/i18n/translation-glossary.json", import.meta.url), "utf8"));

const BASE_CTX: ProtectContext = { glossaryTerms: OPTIONS.glossaryTerms, mathLike: true, codeLike: false, targetLanguage: null, worldLanguage: false, vocabEntry: false };

function field(source: string, opts: { key?: string; ctx?: Partial<ProtectContext>; spans?: ProtectedSpan[] } = {}) {
  const key = opts.key ?? "prompt";
  return { path: key, source, protected: opts.spans ?? detectProtectedSpans(source, { ...BASE_CTX, ...opts.ctx }), context: { key, pattern: key } };
}

function check(id: CheckId, f: ReturnType<typeof field>, draft: string, locale = "es", extra: { band?: string; renderings?: GlossaryRendering[] } = {}) {
  const result = runDraftChecks({ unit: { gradeBand: extra.band ?? "3" }, field: f, locale, renderings: extra.renderings }, draft).find((r) => r.id === id);
  if (!result) throw new Error(`no ${id} result`);
  return result;
}

describe("placeholders: ICU and markup intact", () => {
  const f = field("Hi {name}, you have {count, plural, one {# star} other {# stars}}.");

  it("passes when every argument, type and case is kept", () => {
    expect(check("placeholders", f, "Hola {name}, tienes {count, plural, one {# estrella} other {# estrellas}}.").passed).toBe(true);
    // ja has only the `other` plural category.
    expect(check("placeholders", f, "{name}さん、星が{count, plural, other {#個}}あります。", "ja").passed).toBe(true);
  });

  it("fails a dropped, renamed or added placeholder", () => {
    expect(check("placeholders", f, "Hola, tienes {count, plural, one {# estrella} other {# estrellas}}.").detail).toMatch(/\{name\} is missing/);
    const renamed = check("placeholders", f, "Hola {nombre}, tienes {count, plural, one {# estrella} other {# estrellas}}.");
    expect(renamed.passed).toBe(false);
    expect(renamed.detail).toMatch(/\{nombre\} was added/);
  });

  it("fails a plural without other, a changed type and ICU that does not parse", () => {
    expect(check("placeholders", f, "Hola {name}, tienes {count, plural, one {# estrella}}.").detail).toMatch(/no "other" case/);
    expect(check("placeholders", f, "Hola {name}, tienes {count, number}.").detail).toMatch(/changed type/);
    expect(check("placeholders", f, "Hola {name}, tienes {count, plural, one {# estrella} other {# estrellas}.").detail).toMatch(/does not parse/);
  });

  it("requires the same markup tags", () => {
    const tagged = field("<b>Tap</b> the star.");
    expect(check("placeholders", tagged, "<b>Toca</b> la estrella.").passed).toBe(true);
    expect(check("placeholders", tagged, "Toca la estrella.").detail).toMatch(/tag <b> is missing/);
  });

  it("treats non-identifier braces as literal text", () => {
    expect(icuArguments("The set {1, 2, 3} has three numbers.")).toEqual({ args: [], error: null });
  });
});

describe("math_code: math, variable and code tokens unchanged", () => {
  const math = field("Solve for x: x + 3 = 7.");

  it("passes when the expression and the variable are verbatim", () => {
    expect(check("math_code", math, "Resuelve para x: x + 3 = 7.").passed).toBe(true);
  });

  it("fails a localized expression", () => {
    const result = check("math_code", math, "Resuelve para x: x + tres = siete.");
    expect(result.passed).toBe(false);
    expect(result.detail).toMatch(/x \+ 3 = 7/);
  });

  it("fails a translated identifier", () => {
    const code = field("Call `moveRight()` twice.", { ctx: { codeLike: true } });
    expect(check("math_code", code, "Llama a `moveRight()` dos veces.").passed).toBe(true);
    expect(check("math_code", code, "Llama a `moverDerecha()` dos veces.").passed).toBe(false);
  });
});

describe("target_language_text: option A English and Lingua words stay", () => {
  const literacy = field('Say "sun" with me.', { ctx: { targetLanguage: "en", mathLike: false } });

  it("passes when the quoted English word is kept", () => {
    expect(literacy.protected.map((s) => [s.kind, s.text])).toEqual([["target_language", "sun"]]);
    expect(check("target_language_text", literacy, 'Di "sun" conmigo.').passed).toBe(true);
  });

  it("fails when the learning word is translated", () => {
    expect(check("target_language_text", literacy, 'Di "sol" conmigo.').passed).toBe(false);
  });
});

describe("numbers: preserved and written the locale's way", () => {
  const f = field("Maya has 4,520 stickers and 3.5 boxes.", { ctx: { mathLike: false } });

  it("accepts the de, fr, ar and hi formats", () => {
    expect(check("numbers", f, "Maya hat 4.520 Sticker und 3,5 Schachteln.", "de").passed).toBe(true);
    expect(check("numbers", f, "Maya hat 4520 Sticker und 3,5 Schachteln.", "de").passed).toBe(true);
    expect(check("numbers", f, "Maya a 4 520 autocollants et 3,5 boîtes.", "fr").passed).toBe(true);
    expect(check("numbers", f, "Maya a 4 520 autocollants et 3,5 boîtes.", "fr").passed).toBe(true);
    expect(check("numbers", f, "لدى مايا ٤٬٥٢٠ ملصقًا و٣٫٥ صناديق.", "ar").passed).toBe(true);
    expect(check("numbers", f, "لدى مايا 4,520 ملصقًا و3.5 صناديق.", "ar").passed).toBe(true);
    expect(check("numbers", f, "माया के पास ४,५२० स्टिकर और ३.५ डिब्बे हैं।", "hi").passed).toBe(true);
    const lakh = field("The school has 123,456 books.", { ctx: { mathLike: false } });
    expect(check("numbers", lakh, "स्कूल में 1,23,456 किताबें हैं।", "hi").passed).toBe(true);
  });

  it("fails English-style numbers in a decimal-comma locale", () => {
    const result = check("numbers", f, "Maya hat 4,520 Sticker und 3.5 Schachteln.", "de");
    expect(result.passed).toBe(false);
    expect(result.detail).toMatch(/4,520 is missing/);
    expect(result.detail).toMatch(/3\.5 is missing/);
  });

  it("fails a dropped number, and digits the locale does not write", () => {
    expect(check("numbers", f, "Maya tiene pegatinas y 3,5 cajas.", "es").detail).toMatch(/4,520/);
    expect(check("numbers", f, "Maya hat ٤٬٥٢٠ Sticker und 3,5 Schachteln.", "de").detail).toMatch(/digits de does not write/);
    // Full-width digits are an input form, not a format ja prints.
    expect(check("numbers", f, "マヤはシールを４５２０枚、3.5箱持っています。", "ja").passed).toBe(false);
  });

  it("ignores numbers inside protected math spans", () => {
    const mixed = field("2 + 1 = 3. There are 2 groups.");
    expect(check("numbers", mixed, "2 + 1 = 3. Hay grupos.", "es").passed).toBe(false);
    expect(check("numbers", mixed, "2 + 1 = 3. Hay 2 grupos.", "es").passed).toBe(true);
  });
});

describe("glossary: terms kept and approved renderings used", () => {
  const f = field("Ask Nova about your IEP goals.", { ctx: { mathLike: false } });

  it("passes when do-not-translate terms and tutor names stay", () => {
    expect(check("glossary", f, "Pregunta a Nova por tus metas del IEP.").passed).toBe(true);
  });

  it("fails a translated do-not-translate term", () => {
    expect(check("glossary", f, "Pregunta a Nova por tus metas del PEI.").detail).toMatch(/"IEP" must stay/);
  });

  it("enforces an approved domain-term rendering where the English uses the term", () => {
    const renderings = [{ term: "mastery", text: "dominio" }];
    const g = field("Mastery takes practice every day.", { ctx: { mathLike: false } });
    expect(check("glossary", g, "La maestría requiere práctica cada día.", "es", { renderings }).passed).toBe(false);
    expect(check("glossary", g, "El dominio requiere práctica cada día.", "es", { renderings }).passed).toBe(true);
  });

  it("reads only approved or published slots, and the real glossary has none yet", () => {
    const doc = {
      domainTerms: [
        { key: "mastery", en: "Mastery", translations: { es: { text: "dominio", status: "approved" }, fr: { text: "maîtrise", status: "needs_review" } } },
        { key: "progress", en: "Progress", translations: { es: "progreso" } },
        { key: "tutor", en: "Tutor", translations: { es: { text: "tutor", status: "published" } } },
      ],
    };
    expect(approvedGlossaryRenderings(doc, "es")).toEqual([
      { term: "Mastery", text: "dominio" },
      { term: "Tutor", text: "tutor" },
    ]);
    expect(approvedGlossaryRenderings(doc, "fr")).toEqual([]);
    for (const locale of ["es", "fr", "de", "pt", "zh", "ja", "ko", "ar", "hi"]) {
      expect(approvedGlossaryRenderings(glossaryDoc, locale)).toEqual([]);
    }
  });
});

describe("length: within the display-width budget", () => {
  it("counts wide characters and emoji as two columns and marks as zero", () => {
    expect(displayWidth("abc")).toBe(3);
    expect(displayWidth("分数")).toBe(4);
    expect(displayWidth("ｱｲｳ")).toBe(3);
    expect(displayWidth("🦆")).toBe(2);
    expect(displayWidth("é")).toBe(1);
  });

  it("budgets a short label at max(1.6 × English, English + 12)", () => {
    const label = field("Cargo bay", { key: "label" });
    expect(lengthBudget(label)).toEqual({ kind: "short", max: 21 });
    expect(check("length", label, "Bodega de carga").passed).toBe(true);
    expect(check("length", label, "La bodega de carga de la gran nave espacial").passed).toBe(false);
  });

  it("measures CJK drafts in columns", () => {
    const label = field("Cargo bay", { key: "label" });
    expect(check("length", label, "貨物室", "ja").passed).toBe(true);
    expect(check("length", label, "宇宙船のとても大きな貨物室です", "ja").passed).toBe(false);
  });

  it("gives prose 2 × English", () => {
    const prose = field("Tap the number that comes next in the pattern.");
    expect(lengthBudget(prose).kind).toBe("prose");
    expect(lengthBudget(prose).max).toBe(92);
  });
});

describe("reading_level: estimated for the target language", () => {
  const english = "Look at the pattern. What comes next? Tap the shape that finishes the row.";
  const f = field(english, { ctx: { mathLike: false } });

  it("passes plain translations in all nine locales", () => {
    const drafts: Record<string, string> = {
      es: "Mira el patrón. ¿Qué sigue? Toca la figura que completa la fila.",
      de: "Sieh dir das Muster an. Was kommt als Nächstes? Tippe auf die Form, die die Reihe beendet.",
      fr: "Regarde le motif. Qu'est-ce qui vient ensuite ? Touche la forme qui termine la rangée.",
      pt: "Olhe o padrão. O que vem depois? Toque na forma que completa a fileira.",
      ja: "パターンを見てね。次は何かな？列を完成させる形をタップしよう。",
      zh: "看看这个规律。接下来是什么？点一下能把这一排补完整的形状。",
      ko: "패턴을 보세요. 다음은 무엇일까요? 줄을 완성하는 모양을 누르세요.",
      ar: "انظر إلى النمط. ما الذي يأتي بعد ذلك؟ اضغط على الشكل الذي يكمل الصف.",
      hi: "पैटर्न को देखो। आगे क्या आता है? उस आकार पर टैप करो जो पंक्ति पूरी करता है।",
    };
    for (const [locale, draft] of Object.entries(drafts)) {
      expect(check("reading_level", f, draft, locale, { band: "1" }), locale).toMatchObject({ passed: true });
    }
  });

  it("uses a grade formula for es, de, fr and pt, and structure only for zh, ja, ko, ar and hi", () => {
    expect(estimateReadingLevel("Mira el patrón y toca la figura.", "es")).toMatchObject({ method: "crawford", confidence: "approximate" });
    expect(estimateReadingLevel("Sieh dir das Muster an.", "de").method).toBe("wiener_sachtextformel_1");
    expect(estimateReadingLevel("Regarde le motif.", "fr")).toMatchObject({ method: "kandel_moles", confidence: "rough" });
    expect(estimateReadingLevel("Olhe o padrão.", "pt")).toMatchObject({ method: "flesch_martins", confidence: "rough" });
    for (const locale of ["zh", "ja", "ko", "ar", "hi"]) {
      expect(estimateReadingLevel("x", locale)).toMatchObject({ grade: null, confidence: "structure_only" });
    }
    expect(estimateReadingLevel("한국어 문장입니다.", "ko").wordLength).toBe(4);
  });

  const dense: Record<string, string> = {
    es: "Observa detenidamente la configuración geométrica representada, determina sistemáticamente cuál constituye necesariamente la continuación correspondiente y selecciona inmediatamente la figura representativa.",
    de: "Betrachte aufmerksam die dargestellte geometrische Anordnungsstruktur, bestimme systematisch die entsprechende Fortsetzungsmöglichkeit und berühre anschließend unverzüglich die vervollständigende Musterkomponente.",
    fr: "Observe attentivement la configuration géométrique représentée, détermine systématiquement la continuation correspondante nécessaire et sélectionne immédiatement la représentation appropriée.",
    pt: "Observe atentamente a configuração geométrica representada, determine sistematicamente a continuação correspondente necessária e selecione imediatamente a representação apropriada.",
  };

  it("fails a draft far above the English and the grade", () => {
    for (const [locale, draft] of Object.entries(dense)) {
      const verdict = judgeReadingLevel(english, draft, locale, "1");
      expect(verdict.passed, locale).toBe(false);
      expect(verdict.detail, locale).toMatch(/grade .* is above/);
    }
  });

  it("fails merged sentences in any locale", () => {
    const merged = check("reading_level", f, "看看这个规律，想一想接下来是什么，然后点一下能把这一排补完整的形状。", "zh", { band: "1" });
    expect(merged.passed).toBe(false);
    expect(merged.detail).toMatch(/3 English sentences became 1/);
  });

  it("fails a kanji-heavy ja draft for an early grade", () => {
    const kanji = "図形規則観察。次図形何。列完成形状選択。";
    expect(check("reading_level", f, kanji, "ja", { band: "1" }).detail).toMatch(/kanji share .* above 0.3/);
    expect(check("reading_level", f, "パターンを見てね。次は何かな？列を完成させる形をタップしよう。", "ja", { band: "1" }).passed).toBe(true);
  });

  it("does not judge strings under 8 English words", () => {
    const short = field("Count the ducks.");
    expect(check("reading_level", short, "Cuenta cuidadosamente absolutamente todos los patitos amarillos.")).toMatchObject({ passed: true, detail: expect.stringMatching(/not applicable/) });
  });
});

describe("language: the draft is in the target language", () => {
  const f = field("Tap the star to begin.", { ctx: { mathLike: false } });

  it("fails an English echo in a Latin-script locale and passes a translation", () => {
    expect(check("language", f, "Tap the star to begin.").detail).toMatch(/English text unchanged/);
    expect(check("language", f, "Toca la estrella para empezar.").passed).toBe(true);
  });

  it("fails the wrong script and passes the locale's script with kept Latin terms", () => {
    expect(check("language", f, "Tap the star to begin.", "ja").detail).toMatch(/0% of the letters are Japanese/);
    expect(check("language", f, "星をタップしてはじめよう。", "ja").passed).toBe(true);
    const named = field("Ask Nova for a hint.", { ctx: { mathLike: false } });
    expect(check("language", named, "اطلب من Nova تلميحًا.", "ar").passed).toBe(true);
  });

  it("does not count Greek maths letters or unit symbols the English has verbatim", () => {
    const angles = field("θ = π/3 and θ = 5π/3", { spans: [] });
    expect(check("language", angles, "θ = π/3 y θ = 5π/3", "es").passed).toBe(true);
    expect(check("language", angles, "θ = π/3 和 θ = 5π/3", "zh").passed).toBe(true);
    const measure = field("Measure 10 cm of string.", { ctx: { mathLike: false } });
    expect(check("language", measure, "量出 10 cm 长的绳子。", "zh").passed).toBe(true);
    expect(check("language", measure, "Measure 10 cm of string.", "zh").passed).toBe(false);
    expect(check("language", field("Count the ducks.", { ctx: { mathLike: false } }), "Count the ducks.", "ja").passed).toBe(false);
  });

  it("lets a one-word identical label pass and ignores formula-only strings", () => {
    expect(check("language", field("Quiz", { key: "label" }), "Quiz", "fr").passed).toBe(true);
    expect(check("language", field("500(1.03)ᵗ"), "500(1.03)ᵗ", "zh").passed).toBe(true);
  });
});

describe("back_translation: similarity flags meaning drift", () => {
  const f = { source: "Count the red apples in the basket." };

  it("passes a faithful back-translation", () => {
    expect(backTranslationCheck(f, "Count the red apples in the basket.").passed).toBe(true);
    expect(backTranslationCheck(f, "Count the red apples that are in the basket!").passed).toBe(true);
  });

  it("fails a drifted meaning", () => {
    const result = backTranslationCheck(f, "The dog runs fast in the park.");
    expect(result.passed).toBe(false);
    expect(result.detail).toMatch(/below 0.4/);
  });

  it("does not judge English with fewer than three content words", () => {
    expect(backTranslationCheck({ source: "Great job!" }, "Well done!")).toMatchObject({ passed: true, detail: expect.stringMatching(/not applicable/) });
  });
});
