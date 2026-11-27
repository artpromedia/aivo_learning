import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { AIVO_PAD_CONFIG } from "../../lib/aivo-pad";

afterEach(() => vi.unstubAllEnvs());

describe("family-facing release copy", () => {
  const disclosures = [
    ["en", /English/i, /free waitlist/i, /saved progress/i],
    ["es", /inglés/i, /lista de espera gratuita/i, /progreso guardado/i],
    ["fr", /anglais/i, /gratuitement.*liste d’attente/i, /progression enregistrée/i],
    ["de", /Englisch/i, /kostenlose Warteliste/i, /gespeicherte Lernfortschritt/i],
    ["pt", /inglês/i, /lista de espera gratuita/i, /progresso salvo/i],
    ["ar", /الإنجليزية/, /قائمة الانتظار المجانية/, /التقدم المحفوظ/],
    ["hi", /अंग्रेज़ी/, /निशुल्क प्रतीक्षा सूची/, /सहेजी गई प्रगति/],
    ["ja", /英語/, /無料のウェイトリスト/, /保存済みの学習記録/],
    ["ko", /영어/, /무료 대기 명단/, /저장된 학습 기록/],
    ["zh", /英语/, /免费等候名单/, /已保存的学习进度/],
  ] as const;

  it.each(disclosures)("discloses lesson language, hardware availability and cancellation in %s", (locale, english, waitlist, progress) => {
    const catalog = new URL(`../../../messages/${locale}.json`, import.meta.url);
    const messages = JSON.parse(readFileSync(catalog, "utf8")) as typeof import("../../../messages/en.json");
    expect(messages.language.status.certifiedDescription).toMatch(english);
    expect(messages.language.status.lessonsOnlyDescription).toMatch(english);
    expect(messages.marketing.tutorsPage.answer.a).toMatch(english);
    expect(messages.marketing.aivoPad.teaser.sub).toMatch(waitlist);
    expect(messages.parent.settings.billing.whatYouLoseBody).toMatch(progress);
  });

  it("keeps Pad deposits closed unless Focus sessions, managed devices and reservations are enabled", () => {
    vi.stubEnv("AIVO_FEATURE_FOCUS_SESSIONS", "false");
    vi.stubEnv("AIVO_FEATURE_FOCUS_MANAGED_ANDROID", "true");
    vi.stubEnv("NEXT_PUBLIC_AIVO_PAD_DEPOSITS_ENABLED", "true");
    expect(AIVO_PAD_CONFIG.depositEnabled).toBe(false);
    vi.stubEnv("AIVO_FEATURE_FOCUS_SESSIONS", "true");
    vi.stubEnv("AIVO_FEATURE_FOCUS_MANAGED_ANDROID", "false");
    expect(AIVO_PAD_CONFIG.depositEnabled).toBe(false);
    vi.stubEnv("AIVO_FEATURE_FOCUS_MANAGED_ANDROID", "true");
    vi.stubEnv("NEXT_PUBLIC_AIVO_PAD_DEPOSITS_ENABLED", "false");
    expect(AIVO_PAD_CONFIG.depositEnabled).toBe(false);
    vi.stubEnv("NEXT_PUBLIC_AIVO_PAD_DEPOSITS_ENABLED", "true");
    vi.stubEnv("AIVO_KILL_FOCUS", "false");
    expect(AIVO_PAD_CONFIG.depositEnabled).toBe(true);
    vi.stubEnv("AIVO_KILL_FOCUS", "true");
    expect(AIVO_PAD_CONFIG.depositEnabled).toBe(false);
  });
});
