import { describe, expect, it } from "vitest";
import { checkResponseLanguage } from "./response-language.js";

/** Synthetic tutor replies, one per language (machine-drafted fixtures). */
const REPLIES: Record<string, string> = {
  en: "Great try! Let's count the apples again. How many are in the basket now?",
  es: "¡Muy buen intento! Vamos a contar las manzanas otra vez. ¿Cuántas hay en la cesta ahora?",
  fr: "C'est un très bon essai ! On recompte les pommes ensemble. Combien il y en a dans le panier ?",
  de: "Das ist ein guter Versuch! Wir zählen die Äpfel noch einmal. Wie viele sind jetzt im Korb?",
  pt: "Muito bem, você está quase lá! Vamos contar as maçãs de novo. Quantas estão na cesta agora? Isso é ótimo.",
  zh: "很好的尝试！我们再数一次苹果。现在篮子里有多少个苹果？",
  ja: "いいですね！もう一度りんごを数えてみましょう。かごの中にいくつありますか？",
  ko: "좋은 시도예요! 사과를 다시 세어 볼까요? 지금 바구니에 사과가 몇 개 있나요?",
  ar: "محاولة رائعة! لنعد التفاح مرة أخرى. كم تفاحة في السلة الآن؟",
  hi: "बहुत अच्छी कोशिश! चलो सेब फिर से गिनते हैं। अब टोकरी में कितने सेब हैं?",
};

describe("checkResponseLanguage", () => {
  it("passes a reply written in the requested language, for every locale", () => {
    for (const [locale, text] of Object.entries(REPLIES)) {
      const check = checkResponseLanguage(text, locale);
      expect(check.verdict, `${locale}: ${check.reason}`).toBe("consistent");
      expect(check.expected).toBe(locale);
    }
  });

  it("flags a reply in a different script", () => {
    expect(checkResponseLanguage(REPLIES.en!, "ar")).toMatchObject({ verdict: "mismatch", reason: "script_differs", detected: "en" });
    expect(checkResponseLanguage(REPLIES.hi!, "en")).toMatchObject({ verdict: "mismatch", detected: "hi" });
    expect(checkResponseLanguage(REPLIES.ko!, "ja")).toMatchObject({ verdict: "mismatch", detected: "ko" });
  });

  it("tells Japanese from Chinese by Kana", () => {
    expect(checkResponseLanguage(REPLIES.zh!, "ja")).toMatchObject({ verdict: "mismatch", detected: "zh" });
    expect(checkResponseLanguage(REPLIES.ja!, "zh")).toMatchObject({ verdict: "mismatch", detected: "ja" });
  });

  it("tells Latin-script languages apart by function words", () => {
    expect(checkResponseLanguage(REPLIES.en!, "de")).toMatchObject({ verdict: "mismatch", reason: "function_words_differ", detected: "en" });
    expect(checkResponseLanguage(REPLIES.de!, "fr")).toMatchObject({ verdict: "mismatch", detected: "de" });
    expect(checkResponseLanguage(REPLIES.fr!, "en")).toMatchObject({ verdict: "mismatch", detected: "fr" });
  });

  it("is inconclusive on short text and on an unknown expected language", () => {
    expect(checkResponseLanguage("OK!", "en")).toMatchObject({ verdict: "inconclusive", reason: "too_short" });
    expect(checkResponseLanguage("Super, bravo toi", "fr")).toMatchObject({ verdict: "inconclusive" });
    expect(checkResponseLanguage(REPLIES.en!, "xx")).toMatchObject({ verdict: "inconclusive", reason: "expected_language_unknown" });
    expect(checkResponseLanguage(REPLIES.en!, null)).toMatchObject({ verdict: "inconclusive" });
  });

  it("ignores code, math, URLs and digits", () => {
    const text = "Schau: `let x = 5 + 3;` und $\\frac{1}{2}$ — https://example.com/the/and/is 12345 Das ist die Antwort, und wir sind fertig.";
    const check = checkResponseLanguage(text, "de");
    expect(check.verdict).toBe("consistent");
    // Only letters outside the code/math/URL count.
    expect(checkResponseLanguage("```\nthe and is are you your this that\n```", "en").reason).toBe("too_short");
  });

  it("is deterministic and reports its evidence", () => {
    const a = checkResponseLanguage(REPLIES.ar!, "ar");
    const b = checkResponseLanguage(REPLIES.ar!, "ar");
    expect(a).toEqual(b);
    expect(a.version).toBe("response-language-check/v1");
    expect(a.scripts.arabic).toBe(1);
    expect(a.letters).toBeGreaterThan(12);
  });
});
