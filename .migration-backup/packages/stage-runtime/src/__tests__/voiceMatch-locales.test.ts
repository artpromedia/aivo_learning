/** K-T3: spoken answers in each locale. The English tests in voiceMatch.test.ts are unchanged. */
import { describe, expect, it } from "vitest";
import { matchVoiceAnswer, normalizeAnswer } from "../voiceMatch.js";
import { VOICE_MATCH_LOCALE_DATA } from "../voiceMatch-locales.js";

const matched = (transcript: string, expected: string, locale: string) => matchVoiceAnswer(transcript, expected, locale).matched;

describe("English is unchanged with an English or empty locale", () => {
  const cases: Array<[string, string | undefined]> = [
    ["Um, the answer is FOUR!", "4"], ["the answer is seven", "7"], ["I think it's a red apple", "red apple"],
    ["um, dog", "cat|dog|bird"], ["the cat", "dog"], ["hello", ""], ["", ""], ["   ", undefined], ["", "5"], ["café", "cafe"],
    ["la respuesta es siete", "7"], ["١٢", "12"],
  ];
  it("gives identical results for no locale, en, en-US and an unknown tag", () => {
    for (const [transcript, expected] of cases) {
      const before = matchVoiceAnswer(transcript, expected);
      for (const locale of ["en", "en-US", "xx"]) {
        expect(matchVoiceAnswer(transcript, expected, locale), `${transcript} / ${locale}`).toEqual(before);
        expect(normalizeAnswer(transcript, locale)).toBe(normalizeAnswer(transcript));
      }
    }
  });
});

describe("number words per locale", () => {
  it("reads spoken numbers and drops fillers (es, fr, de, pt)", () => {
    expect(matched("Creo que la respuesta es siete", "7", "es")).toBe(true);
    expect(matched("eh, dieciséis", "16", "es")).toBe(true);
    expect(matched("Euh, je pense que c'est dix-sept", "17", "fr")).toBe(true);
    expect(matched("Ich glaube, es ist zwölf", "12", "de")).toBe(true);
    expect(matched("zwo", "2", "de")).toBe(true);
    expect(matched("Acho que é quatorze", "14", "pt")).toBe(true);
    expect(matched("Acho que é treze", "14", "pt")).toBe(false);
  });

  it("reads ordinals", () => {
    expect(matched("el tercero", "3", "es")).toBe(true);
    expect(matched("la première", "1", "fr")).toBe(true);
    expect(matched("der zweite", "2", "de")).toBe(true);
    expect(matched("तीसरा", "3", "hi")).toBe(true);
  });

  it("reads Korean native and Sino numbers through particles", () => {
    expect(matched("일곱이에요", "7", "ko")).toBe(true);
    expect(matched("음 다섯", "5", "ko")).toBe(true);
    expect(matched("사과예요", "사과", "ko")).toBe(true);
    expect(matched("네, 셋", "4", "ko")).toBe(false);
  });

  it("normalises Arabic letters, the article and Arabic-Indic digits", () => {
    expect(matched("أعتقد أنها سبعة", "7", "ar")).toBe(true);
    expect(matched("٧", "7", "ar")).toBe(true);
    expect(matched("التفاحة", "تفاحة", "ar")).toBe(true);
    expect(matched("تُفّاحَة", "تفاحة", "ar")).toBe(true);
    expect(matched("ثمانية", "7", "ar")).toBe(false);
  });

  it("reads Hindi number words and Devanagari digits", () => {
    expect(matched("मुझे लगता है सात", "7", "hi")).toBe(true);
    expect(matched("७", "7", "hi")).toBe(true);
    expect(matched("पांच", "पाँच", "hi")).toBe(true);
    expect(matched("आठ", "7", "hi")).toBe(false);
  });
});

describe("Chinese and Japanese (no spaces between words)", () => {
  it("matches inside the utterance and reads Han numerals", () => {
    expect(matched("我觉得是七个", "7", "zh")).toBe(true);
    expect(matched("嗯，十三", "13", "zh")).toBe(true);
    expect(matched("二十三", "23", "zh")).toBe(true);
    expect(matched("第三个", "3", "zh")).toBe(true);
    expect(matched("我觉得是苹果", "苹果|香蕉", "zh")).toBe(true);
    expect(matched("我觉得是香蕉", "苹果", "zh")).toBe(false);
    expect(matched("えーと、七つです", "7", "ja")).toBe(true);
    expect(matched("りんごだと思います", "りんご", "ja")).toBe(true);
    expect(matched("１２", "12", "ja")).toBe(true);
  });

  it("treats a filler-only utterance as silence in talking practice", () => {
    expect(matched("嗯", "", "zh")).toBe(false);
    expect(matched("你好", "", "zh")).toBe(true);
    expect(matched("えーと", "", "ja")).toBe(false);
  });
});

describe("talking practice and empty transcripts in every locale", () => {
  it("keeps the English rules: any real utterance wins, silence never does", () => {
    for (const locale of Object.keys(VOICE_MATCH_LOCALE_DATA)) {
      expect(matchVoiceAnswer("", "", locale).matched, locale).toBe(false);
      expect(matchVoiceAnswer("", "5", locale).matched, locale).toBe(false);
      expect(matchVoiceAnswer("5", "5", locale).matched, locale).toBe(true);
    }
  });
});

describe("the data tables stay small and reviewable", () => {
  it("has a profile for every non-English locale, each under 80 number words and 25 fillers", () => {
    for (const [locale, data] of Object.entries(VOICE_MATCH_LOCALE_DATA)) {
      expect(Object.keys(data.numbers).length, locale).toBeLessThan(80);
      expect(data.fillers.length, locale).toBeLessThanOrEqual(25);
      // A filler is never also a number word.
      for (const filler of data.fillers) expect(data.numbers[filler], `${locale}:${filler}`).toBeUndefined();
    }
  });
});
