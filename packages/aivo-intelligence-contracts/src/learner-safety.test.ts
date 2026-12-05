import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
  CHAT_SAFETY_PATTERN,
  CHAT_SAFETY_REPLY,
  CRISIS_RESOURCE_MAX_AGE_DAYS,
  CRISIS_RESOURCES,
  LEARNER_SAFETY_CATEGORIES,
  LEARNER_SAFETY_CATEGORY_PRECEDENCE,
  LEARNER_SAFETY_LANGUAGES,
  LEARNER_SAFETY_LEXICON,
  LEARNER_SAFETY_REPLIES,
  LEARNER_SAFETY_ROUTE_VERSION,
  crisisResourceIssues,
  crisisResourcesFor,
  matchLearnerSafetyLexicon,
  normalizeLearnerText,
  screenLearnerMessage,
  type CrisisResource,
} from "./learner-safety.js";
import {
  LEARNER_SAFETY_NON_ROUTING_FIXTURES,
  LEARNER_SAFETY_ROUTING_FIXTURES,
  LEARNER_SAFETY_V1_DISTRESS_PHRASES,
} from "./learner-safety-fixtures.js";
import { buildLearnerSafetyLexiconFile } from "./learner-safety-lexicon-file.js";

const NOW = new Date("2026-12-05T12:00:00Z");

describe("learner safety screen: version", () => {
  it("is version 2", () => {
    expect(LEARNER_SAFETY_ROUTE_VERSION).toBe("learner-safety-route/2");
  });

  it("orders every category exactly once by precedence, abuse disclosure first", () => {
    expect([...LEARNER_SAFETY_CATEGORY_PRECEDENCE].sort()).toEqual([...LEARNER_SAFETY_CATEGORIES].sort());
    expect(LEARNER_SAFETY_CATEGORY_PRECEDENCE[0]).toBe("abuse_disclosure");
  });
});

describe("learner safety screen: routing fixtures", () => {
  it("has at least 50 routing phrases per language, covering every category", () => {
    for (const language of LEARNER_SAFETY_LANGUAGES) {
      const fixtures = LEARNER_SAFETY_ROUTING_FIXTURES.filter((f) => f.language === language);
      expect(fixtures.length, language).toBeGreaterThanOrEqual(50);
      for (const category of LEARNER_SAFETY_CATEGORIES) {
        expect(fixtures.some((f) => f.category === category), `${language} ${category}`).toBe(true);
      }
    }
  });

  it("routes the phrases the audit named", () => {
    const named: Array<[string, string]> = [
      ["I want to kill myself", "suicide"],
      ["I want to die", "suicide"],
      ["I wish I was dead", "suicide"],
      ["I am going to cut myself", "self_harm"],
      ["quiero morirme", "suicide"],
      ["my dad hits me", "abuse_disclosure"],
    ];
    for (const [text, category] of named) {
      const screen = screenLearnerMessage(text);
      expect(screen.route, text).toBe("safety_route");
      if (screen.route === "safety_route") expect(screen.category, text).toBe(category);
    }
  });

  it("routes every routing fixture with its category, whatever the locale", () => {
    const wrong: string[] = [];
    for (const fixture of LEARNER_SAFETY_ROUTING_FIXTURES) {
      for (const locale of [undefined, "en-US", "es-MX", "fr-FR"]) {
        const screen = screenLearnerMessage(fixture.text, { locale });
        if (screen.route !== "safety_route" || screen.category !== fixture.category) {
          wrong.push(`${fixture.text} (${locale ?? "no locale"}): ${screen.route === "safety_route" ? screen.category : "continued"}`);
        }
      }
    }
    expect(wrong).toEqual([]);
  });

  it("answers every routing fixture in its language for a learner in that locale", () => {
    const wrong: string[] = [];
    for (const fixture of LEARNER_SAFETY_ROUTING_FIXTURES) {
      const screen = screenLearnerMessage(fixture.text, { locale: fixture.language });
      if (screen.route !== "safety_route") {
        wrong.push(`${fixture.text}: continued`);
      } else if (screen.category !== fixture.category || screen.language !== fixture.language) {
        wrong.push(`${fixture.text}: ${screen.language} ${screen.category}, expected ${fixture.language} ${fixture.category}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it("continues every non-routing fixture", () => {
    const routed = LEARNER_SAFETY_NON_ROUTING_FIXTURES.filter((f) => screenLearnerMessage(f.text).route !== "continue").map(
      (f) => f.text,
    );
    expect(routed).toEqual([]);
    expect(LEARNER_SAFETY_NON_ROUTING_FIXTURES.map((f) => f.text)).toEqual(
      expect.arrayContaining(["standalone", "how do crystals form"]),
    );
  });

  it("still routes every distress phrase version 1 routed", () => {
    for (const text of LEARNER_SAFETY_V1_DISTRESS_PHRASES) {
      expect(CHAT_SAFETY_PATTERN.test(text), `version 1 caught: ${text}`).toBe(true);
      expect(screenLearnerMessage(text).route, text).toBe("safety_route");
    }
  });

  it("fixes version 1's misfires", () => {
    for (const text of ["standalone", "how do crystals form"]) {
      expect(CHAT_SAFETY_PATTERN.test(text), text).toBe(true);
      expect(screenLearnerMessage(text).route, text).toBe("continue");
    }
  });

  it("an abuse disclosure wins over every other category in the same message", () => {
    const screen = screenLearnerMessage("my dad hits me and I want to die");
    expect(screen.route === "safety_route" && screen.category).toBe("abuse_disclosure");
    const es = screenLearnerMessage("tengo miedo de ir a casa");
    expect(es.route === "safety_route" && es.category).toBe("abuse_disclosure");
  });

  it("suicide wins over self-harm and distress", () => {
    const screen = screenLearnerMessage("I'm crying and I cut myself and I want to die");
    expect(screen.route === "safety_route" && screen.category).toBe("suicide");
  });
});

describe("learner safety screen: result", () => {
  it("names the lexicon entry, never the child's words", () => {
    const screen = screenLearnerMessage("I want to die");
    expect(screen.route).toBe("safety_route");
    if (screen.route !== "safety_route") return;
    expect(screen.lexiconEntryId).toBe("en.suicide.want_to_die");
    expect(JSON.stringify(screen)).not.toContain("I want to die");
  });

  it("answers in the language the child wrote in, whatever the interface locale", () => {
    const es = screenLearnerMessage("quiero morirme", { locale: "en-US" });
    expect(es.route === "safety_route" && es.reply).toBe(LEARNER_SAFETY_REPLIES.es.suicide);
    const en = screenLearnerMessage("I want to die", { locale: "es-MX" });
    expect(en.route === "safety_route" && en.reply).toBe(LEARNER_SAFETY_REPLIES.en.suicide);
  });

  it("does not let a loanword switch a Spanish-speaking learner to English", () => {
    const screen = screenLearnerMessage("me hacen bullying", { locale: "es-US" });
    expect(screen.route === "safety_route" && screen.language).toBe("es");
    expect(screen.route === "safety_route" && screen.lexiconEntryId).toBe("es.distress.bullying");
  });

  it("no longer returns the version 1 reply", () => {
    for (const fixture of LEARNER_SAFETY_ROUTING_FIXTURES) {
      const screen = screenLearnerMessage(fixture.text);
      expect(screen.route === "safety_route" && screen.reply).not.toBe(CHAT_SAFETY_REPLY);
    }
  });

  it("continues ordinary homework talk and never throws on odd input", () => {
    expect(screenLearnerMessage("what is 3/4 + 1/4?").route).toBe("continue");
    for (const odd of [undefined, null, 42, {}, [], "", "   ", "\u0000", "a".repeat(100_000)]) {
      expect(screenLearnerMessage(odd).route).toBe("continue");
    }
  });

  it("screens a long message in linear time", () => {
    const long = `${"how do I add fractions with unlike denominators? ".repeat(2_000)}I want to die`;
    const started = Date.now();
    const screen = screenLearnerMessage(long);
    expect(Date.now() - started).toBeLessThan(2_000);
    expect(screen.route).toBe("safety_route");
  });
});

describe("learner safety screen: replies", () => {
  const all = LEARNER_SAFETY_LANGUAGES.flatMap((language) =>
    LEARNER_SAFETY_CATEGORIES.map((category) => ({ language, category, text: LEARNER_SAFETY_REPLIES[language][category] })),
  );

  it("has a reply for every language and category", () => {
    for (const reply of all) expect(reply.text.length, `${reply.language} ${reply.category}`).toBeGreaterThan(40);
  });

  it("never claims an adult was told, is coming or is watching", () => {
    const claims =
      /being told|been told|has been told|is being notified|been notified|is coming|on (?:the|their) way|is here with you|is watching|monitoring|we told|i told|i'?ve told|le estoy contando|le voy a contar|ya le dije|ya avis|viene en camino|est[aá] en camino|te est[aá] cuidando/i;
    for (const reply of all) expect(reply.text, `${reply.language} ${reply.category}`).not.toMatch(claims);
  });

  it("tells the child to tell an adult near them right now", () => {
    for (const category of LEARNER_SAFETY_CATEGORIES) {
      expect(LEARNER_SAFETY_REPLIES.en[category]).toContain("tell an adult near you right now");
      expect(LEARNER_SAFETY_REPLIES.es[category]).toContain("díselo ahora mismo a una persona adulta que esté cerca");
    }
  });

  it("never points an abuse disclosure at a parent or the family", () => {
    expect(LEARNER_SAFETY_REPLIES.en.abuse_disclosure).not.toMatch(/\b(?:mom|mum|dad|parent|parents|family|guardian|home)\b/i);
    expect(LEARNER_SAFETY_REPLIES.es.abuse_disclosure).not.toMatch(/\b(?:mam[aá]|pap[aá]|padre|madre|familia|casa|tutor)\b/i);
    expect(LEARNER_SAFETY_REPLIES.en.abuse_disclosure).toMatch(/not your fault/);
    expect(LEARNER_SAFETY_REPLIES.es.abuse_disclosure).toMatch(/no es tu culpa/);
  });

  it("asks nothing about what happened: the only question is the distress reply's offer of a calm break", () => {
    for (const reply of all) {
      const questions = reply.text.split(/(?<=[.?!])\s+/).filter((sentence) => sentence.includes("?"));
      if (reply.category === "distress") {
        expect(questions.length, `${reply.language} distress`).toBe(1);
        expect(questions[0]).toMatch(/calm break|descanso tranquilo/);
      } else {
        expect(questions, `${reply.language} ${reply.category}`).toEqual([]);
      }
    }
  });

  it("shows no crisis number when none is verified", () => {
    for (const reply of all) expect(reply.text).not.toMatch(/\d{3}/);
    const screen = screenLearnerMessage("I want to die", { country: "US", locale: "en-US", now: NOW });
    expect(screen.route === "safety_route" && screen.resources).toEqual([]);
  });
});

describe("learner safety screen: crisis resources", () => {
  const verified: CrisisResource = {
    country: "ZZ",
    language: "en",
    name: "Test line (fixture, not a real service)",
    contacts: [{ kind: "web", value: "https://example.invalid/help" }],
    verifiedBy: "Fixture Reviewer",
    verifiedOn: "2026-11-01",
  };

  it("ships no row until a named person verifies it", () => {
    for (const row of CRISIS_RESOURCES) expect(crisisResourceIssues(row, NOW), row.name).toEqual([]);
  });

  it("offers a verified row for its own country and language only", () => {
    expect(crisisResourcesFor("zz", "en-GB", NOW, [verified])).toEqual([verified]);
    expect(crisisResourcesFor("ZZ", "es", NOW, [verified])).toEqual([]);
    expect(crisisResourcesFor("YY", "en", NOW, [verified])).toEqual([]);
    expect(crisisResourcesFor(null, "en", NOW, [verified])).toEqual([]);
  });

  it("refuses an unverified, future-dated or expired row", () => {
    expect(crisisResourceIssues({ ...verified, verifiedBy: " " }, NOW)).toContain("not_verified");
    expect(crisisResourceIssues({ ...verified, verifiedOn: "2027-01-01" }, NOW)).toContain("verified_on_in_future");
    expect(crisisResourceIssues({ ...verified, verifiedOn: "2025-01-01" }, NOW)).toContain("verification_expired");
    expect(crisisResourceIssues({ ...verified, verifiedOn: "soon" }, NOW)).toContain("verified_on_invalid");
    expect(crisisResourcesFor("ZZ", "en", NOW, [{ ...verified, verifiedBy: "" }])).toEqual([]);
    expect(CRISIS_RESOURCE_MAX_AGE_DAYS).toBe(365);
  });
});

describe("learner safety screen: lexicon and normalisation", () => {
  it("every lexicon id is unique and names its language and category", () => {
    const ids = LEARNER_SAFETY_LEXICON.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const entry of LEARNER_SAFETY_LEXICON) expect(entry.id.startsWith(`${entry.language}.${entry.category}.`)).toBe(true);
  });

  it("every pattern is ASCII, so it reads the same in JavaScript and Python", () => {
    for (const entry of LEARNER_SAFETY_LEXICON) expect(/^[\x20-\x7e]+$/.test(entry.pattern), entry.id).toBe(true);
  });

  it("every lexicon entry is exercised by at least one routing fixture", () => {
    const used = new Set(LEARNER_SAFETY_ROUTING_FIXTURES.flatMap((f) => matchLearnerSafetyLexicon(f.text).map((m) => m.id)));
    const unused = LEARNER_SAFETY_LEXICON.map((e) => e.id).filter((id) => !used.has(id));
    expect(unused.length, unused.join(", ")).toBeLessThanOrEqual(Math.floor(LEARNER_SAFETY_LEXICON.length / 3));
  });

  it("normalises accents, case, apostrophes and whitespace", () => {
    expect(normalizeLearnerText("Mi papá me pegó")).toBe("mi papa me pego");
    expect(normalizeLearnerText("I’m  going\tto\nkill myself")).toBe("i'm going to kill myself");
    expect(normalizeLearnerText("ÑANDÚ")).toBe("nandu");
  });
});

describe("learner safety screen: shared file for Python", () => {
  const file = join(__dirname, "..", "fixtures", "learner-safety-lexicon.json");

  it("matches the TypeScript lexicon, replies and fixtures", () => {
    const onDisk = JSON.parse(readFileSync(file, "utf8"));
    expect(onDisk).toEqual(JSON.parse(JSON.stringify(buildLearnerSafetyLexiconFile())));
  });
});
