import { describe, it, expect } from "vitest";
import {
  scoreInterests,
  pickTheme,
  explainThemeChoice,
  applyTheme,
  resolveThemedAssetId,
  SEED_THEMES,
  DEFAULT_FATIGUE_WINDOW_DAYS,
  DEFAULT_MAX_REPEATS_IN_WINDOW,
  type InterestReasonCode,
  type LearnerInterestProfile,
  type LearnerInterestSignal,
  type RecentThemeUse,
} from "../index.js";

const ISO = (daysAgo: number) => new Date(Date.now() - daysAgo * 86_400_000).toISOString();

const profile: LearnerInterestProfile = {
  learnerId: "learner-1",
  signals: [
    {
      slug: "dinosaurs",
      source: "caregiver_intake",
      polarity: 1,
      confidence: 1,
      observedAt: ISO(7),
    },
    { slug: "trains", source: "engagement", polarity: 1, confidence: 0.6, observedAt: ISO(2) },
    { slug: "weather", source: "iep_signal", polarity: -1, confidence: 1, observedAt: ISO(30) },
  ],
};

describe("scoreInterests", () => {
  it("ranks high-confidence intake signals above weak engagement signals", () => {
    const scored = scoreInterests(profile);
    const dinos = scored.find((s) => s.slug === "dinosaurs")!;
    const trains = scored.find((s) => s.slug === "trains")!;
    expect(dinos.score).toBeGreaterThan(trains.score);
  });

  it("marks blocked interests with score=0 and blocked=true", () => {
    const scored = scoreInterests(profile);
    const weather = scored.find((s) => s.slug === "weather")!;
    expect(weather.blocked).toBe(true);
    expect(weather.score).toBe(0);
  });

  it("decays old signals (180-day half-life)", () => {
    const old: LearnerInterestProfile = {
      learnerId: "x",
      signals: [
        {
          slug: "dinosaurs",
          source: "caregiver_intake",
          polarity: 1,
          confidence: 1,
          observedAt: ISO(180),
        },
      ],
    };
    const fresh: LearnerInterestProfile = {
      learnerId: "x",
      signals: [
        {
          slug: "dinosaurs",
          source: "caregiver_intake",
          polarity: 1,
          confidence: 1,
          observedAt: ISO(0),
        },
      ],
    };
    const oldScore = scoreInterests(old)[0].score;
    const freshScore = scoreInterests(fresh)[0].score;
    expect(oldScore).toBeCloseTo(freshScore * 0.5, 1);
  });
});

describe("pickTheme", () => {
  it("picks the highest-scoring non-blocked theme", () => {
    const t = pickTheme(profile);
    expect(t?.slug).toBe("dinosaurs");
  });

  it("respects ageBand filter", () => {
    const adult: LearnerInterestProfile = {
      learnerId: "x",
      signals: [
        {
          slug: "trains",
          source: "caregiver_intake",
          polarity: 1,
          confidence: 1,
          observedAt: ISO(0),
        },
      ],
    };
    // Trains is age-banded PK / K-2 / 3-5, so 9-12 should miss.
    const result = pickTheme(adult, { ageBand: "9-12" });
    expect(result).toBeNull();
  });

  it("excludes themes carrying disallowed sensory cautions", () => {
    const p: LearnerInterestProfile = {
      learnerId: "x",
      signals: [
        {
          slug: "music",
          source: "caregiver_intake",
          polarity: 1,
          confidence: 1,
          observedAt: ISO(0),
        },
      ],
    };
    const t = pickTheme(p, { excludeCautions: ["loud_audio"] });
    expect(t).toBeNull();
  });

  it("respects minScore threshold", () => {
    const t = pickTheme(profile, { minScore: 0.99 });
    // Even the strongest interest is < 0.99 because of decay.
    // (or some signals will be). Assert the helper still returns null
    // when the threshold is set absurdly high.
    if (t) expect(t.slug).toBeTruthy(); // sanity
    const tHigh = pickTheme(profile, { minScore: 1.5 });
    expect(tHigh).toBeNull();
  });

  it("never picks a blocked theme even when its score is artificially raised", () => {
    const p: LearnerInterestProfile = {
      learnerId: "x",
      signals: [
        {
          slug: "weather",
          source: "caregiver_intake",
          polarity: 1,
          confidence: 1,
          observedAt: ISO(0),
        },
        { slug: "weather", source: "self_report", polarity: -1, confidence: 1, observedAt: ISO(1) },
      ],
    };
    expect(pickTheme(p)).toBeNull();
  });
});

describe("applyTheme", () => {
  it("substitutes {{noun}} and {{verb}} placeholders deterministically with seeded rng", () => {
    const dinos = SEED_THEMES.find((t) => t.slug === "dinosaurs")!;
    let i = 0;
    const rng = () => [0, 0.3, 0.7][i++ % 3];
    const out = applyTheme("The {{noun}} likes to {{verb}}.", dinos, rng);
    expect(out).toMatch(
      /^The (T-Rex|Triceratops|Stegosaurus|Brachiosaurus|Velociraptor|fossil|egg) likes to (stomp|roar|hatch|dig|spot)\.$/,
    );
  });

  it("uses a different noun for each {{noun}} placeholder when possible", () => {
    const dinos = SEED_THEMES.find((t) => t.slug === "dinosaurs")!;
    const rng = (() => {
      let i = 0;
      return () => (i++ * 0.137) % 1;
    })();
    const out = applyTheme("{{noun}} and {{noun}}", dinos, rng);
    const [a, b] = out.split(" and ");
    expect(a).not.toBe(b);
  });

  it("returns the template unchanged when the theme has no nouns", () => {
    const out = applyTheme("Hello {{noun}}", { ...SEED_THEMES[0], nouns: [] }, () => 0);
    expect(out).toBe("Hello {{noun}}");
  });
});

describe("resolveThemedAssetId", () => {
  it("prefixes the role with the theme's first asset namespace", () => {
    const dinos = SEED_THEMES.find((t) => t.slug === "dinosaurs")!;
    expect(resolveThemedAssetId("character-1", dinos)).toBe("dinos/character-1");
  });
  it("returns null when the theme has no asset namespaces", () => {
    expect(
      resolveThemedAssetId("character-1", { ...SEED_THEMES[0], assetNamespaces: [] }),
    ).toBeNull();
  });
});

describe("SEED_THEMES", () => {
  it("has stable, unique slugs", () => {
    const slugs = SEED_THEMES.map((t) => t.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });
});

// Helpers for the reason-code and repetition-fatigue suites below.
const signal = (
  slug: string,
  source: LearnerInterestSignal["source"],
  overrides: Partial<LearnerInterestSignal> = {},
): LearnerInterestSignal => ({
  slug,
  source,
  polarity: 1,
  confidence: 1,
  observedAt: ISO(0),
  ...overrides,
});

const profileOf = (...signals: LearnerInterestSignal[]): LearnerInterestProfile => ({
  learnerId: "learner-2",
  signals,
});

const usesOf = (slug: string, times: number, daysAgo: number): RecentThemeUse[] =>
  Array.from({ length: times }, () => ({ slug, usedAt: ISO(daysAgo) }));

/** Top candidate dinosaurs, runner-up space. Neither is blocked. */
const twoCandidates = profileOf(
  signal("dinosaurs", "caregiver_intake"),
  signal("space", "self_report", { confidence: 0.9 }),
);

describe("reason codes", () => {
  const bySource: ReadonlyArray<[LearnerInterestSignal["source"], InterestReasonCode]> = [
    ["caregiver_intake", "caregiver_pick"],
    ["self_report", "self_pick"],
    ["iep_signal", "iep_signal"],
    ["engagement", "engagement"],
    ["system", "system_default"],
  ];

  for (const [source, code] of bySource) {
    it(`maps a ${source} signal to ${code}`, () => {
      const scored = scoreInterests(profileOf(signal("dinosaurs", source)));
      expect(scored[0].reasonCode).toBe(code);
    });
  }

  it("attributes the score to the dominant (highest-weighted) source", () => {
    const scored = scoreInterests(
      profileOf(
        signal("dinosaurs", "engagement"),
        signal("dinosaurs", "caregiver_intake", { observedAt: ISO(3) }),
      ),
    );
    expect(scored[0].reasonCode).toBe("caregiver_pick");
  });

  it("lets a strong weak-source signal outweigh a faint authoritative one", () => {
    const scored = scoreInterests(
      profileOf(
        signal("dinosaurs", "caregiver_intake", { confidence: 0.2 }),
        signal("dinosaurs", "engagement", { confidence: 1 }),
      ),
    );
    // caregiver_intake contributes 1.0 * 0.2 = 0.2; engagement 0.5 * 1 = 0.5.
    expect(scored[0].reasonCode).toBe("engagement");
  });

  it("keeps a reason code on blocked interests without changing score or blocked", () => {
    const weather = scoreInterests(profile).find((s) => s.slug === "weather")!;
    expect(weather.reasonCode).toBe("iep_signal");
    expect(weather.blocked).toBe(true);
    expect(weather.score).toBe(0);
    expect(weather.signalCount).toBe(1);
  });

  it("reports the reason code of the theme pickTheme chose", () => {
    const explained = explainThemeChoice(profile);
    expect(explained.theme?.slug).toBe("dinosaurs");
    expect(explained.reasonCode).toBe("caregiver_pick");
    expect(pickTheme(profile)?.slug).toBe(explained.theme?.slug);
  });
});

describe("repetition fatigue", () => {
  it("exposes the documented defaults", () => {
    expect(DEFAULT_FATIGUE_WINDOW_DAYS).toBe(7);
    expect(DEFAULT_MAX_REPEATS_IN_WINDOW).toBe(3);
  });

  it("picks the top theme when nothing has been used recently", () => {
    expect(pickTheme(twoCandidates)?.slug).toBe("dinosaurs");
  });

  it("skips a theme used maxRepeatsInWindow times inside the window", () => {
    const t = pickTheme(twoCandidates, { recentlyUsed: usesOf("dinosaurs", 3, 1) });
    expect(t?.slug).toBe("space");
  });

  it("keeps a theme used fewer than maxRepeatsInWindow times", () => {
    const t = pickTheme(twoCandidates, { recentlyUsed: usesOf("dinosaurs", 2, 1) });
    expect(t?.slug).toBe("dinosaurs");
  });

  it("ignores uses that fall outside the fatigue window", () => {
    const t = pickTheme(twoCandidates, { recentlyUsed: usesOf("dinosaurs", 5, 10) });
    expect(t?.slug).toBe("dinosaurs");
  });

  it("honors a custom fatigueWindowDays", () => {
    const t = pickTheme(twoCandidates, {
      recentlyUsed: usesOf("dinosaurs", 3, 10),
      fatigueWindowDays: 30,
    });
    expect(t?.slug).toBe("space");
  });

  it("honors a custom maxRepeatsInWindow", () => {
    const t = pickTheme(twoCandidates, {
      recentlyUsed: usesOf("dinosaurs", 2, 1),
      maxRepeatsInWindow: 2,
    });
    expect(t?.slug).toBe("space");
  });

  it("ignores unparseable usedAt timestamps", () => {
    const t = pickTheme(twoCandidates, {
      recentlyUsed: [
        { slug: "dinosaurs", usedAt: "not-a-date" },
        { slug: "dinosaurs", usedAt: "not-a-date" },
        { slug: "dinosaurs", usedAt: "not-a-date" },
      ],
    });
    expect(t?.slug).toBe("dinosaurs");
  });

  it("picks a fatigued theme rather than leaving the learner with nothing", () => {
    const only = profileOf(signal("dinosaurs", "caregiver_intake"));
    const explained = explainThemeChoice(only, { recentlyUsed: usesOf("dinosaurs", 5, 1) });
    expect(explained.theme?.slug).toBe("dinosaurs");
    expect(explained.reasonCode).toBe("caregiver_pick");
    // It was picked, so it must not also be reported as skipped.
    expect(explained.fatigueSkipped).toEqual([]);
  });

  it("never rescues a blocked theme through the last-candidate escape hatch", () => {
    const p = profileOf(
      signal("dinosaurs", "caregiver_intake"),
      signal("dinosaurs", "self_report", { polarity: -1 }),
      signal("space", "self_report", { confidence: 0.9 }),
    );
    const explained = explainThemeChoice(p, { recentlyUsed: usesOf("space", 4, 1) });
    expect(explained.theme?.slug).toBe("space");
    expect(explained.blockedSkipped).toContain("dinosaurs");
  });

  it("is deterministic for the same inputs", () => {
    const now = new Date("2026-03-04T10:00:00.000Z");
    const p = profileOf(
      signal("dinosaurs", "caregiver_intake", { observedAt: "2026-03-01T10:00:00.000Z" }),
      signal("space", "self_report", { observedAt: "2026-03-02T10:00:00.000Z", confidence: 0.9 }),
    );
    const opts = { recentlyUsed: [{ slug: "dinosaurs", usedAt: "2026-03-03T10:00:00.000Z" }] };
    expect(explainThemeChoice(p, opts, now)).toEqual(explainThemeChoice(p, opts, now));
    expect(pickTheme(p, opts, now)?.slug).toBe("dinosaurs");
  });
});

describe("excludeSlugs", () => {
  it("hard-excludes a stopped or paused slug even when it scores highest", () => {
    const t = pickTheme(twoCandidates, { excludeSlugs: ["dinosaurs"] });
    expect(t?.slug).toBe("space");
  });

  it("returns null rather than picking an excluded slug as a last resort", () => {
    const only = profileOf(signal("dinosaurs", "caregiver_intake"));
    expect(pickTheme(only, { excludeSlugs: ["dinosaurs"] })).toBeNull();
  });

  it("reports excluded slugs as blocked, not fatigued", () => {
    const explained = explainThemeChoice(twoCandidates, { excludeSlugs: ["dinosaurs"] });
    expect(explained.blockedSkipped).toContain("dinosaurs");
    expect(explained.fatigueSkipped).toEqual([]);
    expect(explained.theme?.slug).toBe("space");
    expect(explained.reasonCode).toBe("self_pick");
  });
});

describe("explainThemeChoice", () => {
  it("reports the slugs skipped for fatigue on the way to the pick", () => {
    const explained = explainThemeChoice(twoCandidates, {
      recentlyUsed: usesOf("dinosaurs", 3, 1),
    });
    expect(explained.theme?.slug).toBe("space");
    expect(explained.reasonCode).toBe("self_pick");
    expect(explained.fatigueSkipped).toEqual(["dinosaurs"]);
    expect(explained.blockedSkipped).toEqual([]);
  });

  it("reports avoid signals as blocked", () => {
    const explained = explainThemeChoice(profile);
    expect(explained.blockedSkipped).toContain("weather");
    expect(explained.theme?.slug).toBe("dinosaurs");
  });

  it("reports sensory-caution exclusions as blocked", () => {
    const explained = explainThemeChoice(twoCandidates, { excludeCautions: ["loud_audio"] });
    // Dinosaurs carries a loud_audio caution; space carries none.
    expect(explained.blockedSkipped).toEqual(["dinosaurs"]);
    expect(explained.theme?.slug).toBe("space");
  });

  it("returns a null theme and a null reason code when nothing qualifies", () => {
    const explained = explainThemeChoice(profile, { minScore: 1.5 });
    expect(explained.theme).toBeNull();
    expect(explained.reasonCode).toBeNull();
  });

  it("still honors the age-band filter", () => {
    const adult = profileOf(signal("trains", "caregiver_intake"));
    const explained = explainThemeChoice(adult, { ageBand: "9-12" });
    expect(explained.theme).toBeNull();
    expect(explained.reasonCode).toBeNull();
  });
});

describe("nature taxonomy (B03/BR03)", () => {
  const natureProfile = (slug: string): LearnerInterestProfile => ({
    learnerId: "learner-nature",
    signals: [
      { slug, source: "caregiver_intake", polarity: 1, confidence: 1, observedAt: ISO(3) },
    ],
  });

  it("registers nature and each subcontext as a pickable theme", () => {
    for (const slug of ["nature", "plants", "habitats", "ecosystems"]) {
      const theme = pickTheme(natureProfile(slug));
      expect(theme?.slug, slug).toBe(slug);
      expect(theme!.nouns.length).toBeGreaterThanOrEqual(4);
    }
  });

  it("never resolves a nature preference to farm animals", () => {
    const theme = pickTheme(natureProfile("nature"));
    expect(theme?.slug).toBe("nature");
    expect(theme?.assetNamespaces).not.toContain("farm");
  });

  it("ecosystems is age-respectful for an older learner; farm animals is not offered there", () => {
    const eco = pickTheme(natureProfile("ecosystems"), { ageBand: "6-8" });
    expect(eco?.slug).toBe("ecosystems");
    const farm = SEED_THEMES.find((t) => t.slug === "animals_farm")!;
    expect(farm.ageBands).not.toContain("6-8");
  });

  it("nature themes carry no sensory cautions and survive caution exclusions", () => {
    const theme = pickTheme(natureProfile("nature"), {
      excludeCautions: ["loud_audio", "flashing", "fast_motion"],
    });
    expect(theme?.slug).toBe("nature");
  });

  it("a stopped nature theme is still a hard exclusion", () => {
    const theme = pickTheme(natureProfile("plants"), { excludeSlugs: ["plants"] });
    expect(theme).toBeNull();
  });
});
