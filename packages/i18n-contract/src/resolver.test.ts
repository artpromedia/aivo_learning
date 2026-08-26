import { describe, expect, it } from "vitest";
import {
  EffectiveLanguageResolver,
  resolveEffectiveLanguage,
  type LanguageResolutionContext,
} from "./resolver.js";
import {
  hasLearnerOverride,
  planCascadeForLearner,
  INHERITED_LEARNER_AXES,
  type LearnerLanguageAxes,
} from "./index.js";

const axes = (patch: Partial<LearnerLanguageAxes> = {}): LearnerLanguageAxes => ({
  ...INHERITED_LEARNER_AXES,
  ...patch,
});

const resolver = (ctx: LanguageResolutionContext) => new EffectiveLanguageResolver(ctx);

describe("EffectiveLanguageResolver — UI precedence", () => {
  it("follows the brief's order: explicit → user → org → cookie → Accept-Language → English", () => {
    const full: LanguageResolutionContext = {
      explicit: "fr",
      user: { uiLocale: "es", explicit: true },
      org: { defaultLocale: "de", allowedLocales: [], fallbackLocale: "en" },
      cookie: "pt",
      acceptLanguage: "ja",
    };
    expect(resolver(full).forUI().locale).toBe("fr");
    expect(resolver({ ...full, explicit: null }).forUI().locale).toBe("es");
    expect(resolver({ ...full, explicit: null, user: null }).forUI().locale).toBe("de");
    expect(resolver({ ...full, explicit: null, user: null, org: null }).forUI().locale).toBe("pt");
    expect(
      resolver({ ...full, explicit: null, user: null, org: null, cookie: null }).forUI().locale,
    ).toBe("ja");
    expect(resolver({}).forUI().locale).toBe("en");
  });

  it("reports the source that won, so a fallback can be measured", () => {
    expect(resolver({ user: { uiLocale: "es", explicit: true } }).forUI().source).toBe(
      "userPreference",
    );
    expect(resolver({ cookie: "es" }).forUI().source).toBe("cookie");
    expect(resolver({}).forUI().source).toBe("default");
  });

  it("normalizes region-qualified and mis-cased tags before they are compared", () => {
    expect(resolver({ explicit: "es-MX" }).forUI().locale).toBe("es");
    expect(resolver({ cookie: "PT_BR" }).forUI().locale).toBe("pt");
    expect(resolver({ explicit: "zh-Hant" }).forUI().locale).toBe("zh");
  });

  it("falls THROUGH an unsupported value rather than swallowing it as English", () => {
    // The silent-revert bug class: a typo'd explicit override must not strand a Spanish
    // user in English when their account says Spanish.
    const r = resolver({ explicit: "klingon", user: { uiLocale: "es", explicit: true } }).forUI();
    expect(r.locale).toBe("es");
    expect(r.source).toBe("userPreference");
  });

  it("marks fallbackApplied only when the served locale is not the requested one", () => {
    expect(resolver({ user: { uiLocale: "es", explicit: true } }).forUI().fallbackApplied).toBe(
      false,
    );
    expect(resolver({}).forUI().fallbackApplied).toBe(true);
  });

  it("carries the writing direction for the resolved locale", () => {
    expect(resolver({ explicit: "ar" }).forUI().direction).toBe("rtl");
    expect(resolver({ explicit: "es" }).forUI().direction).toBe("ltr");
  });
});

describe("EffectiveLanguageResolver — the org default fills a gap, never overwrites a choice", () => {
  const org = { defaultLocale: "de", allowedLocales: [], fallbackLocale: "en" } as const;

  it("applies the org default when the user has no preference", () => {
    const r = resolver({ org }).forUI();
    expect(r.locale).toBe("de");
    expect(r.source).toBe("orgDefault");
  });

  it("does NOT apply the org default over an explicit user preference", () => {
    const r = resolver({ org, user: { uiLocale: "es", explicit: true } }).forUI();
    expect(r.locale).toBe("es");
  });

  it("DOES outrank a non-explicit preference seeded from a device hint or migration", () => {
    // `explicit: false` means nobody chose this — a school policy should win over it.
    const r = resolver({ org, user: { uiLocale: "es", explicit: false } }).forUI();
    expect(r.locale).toBe("de");
    expect(r.source).toBe("orgDefault");
  });

  it("still prefers a non-explicit stored value over the raw device signals under it", () => {
    const r = resolver({ user: { uiLocale: "es", explicit: false }, cookie: "pt" }).forUI();
    expect(r.locale).toBe("es");
  });
});

describe("EffectiveLanguageResolver — organization allow list", () => {
  const org = {
    defaultLocale: "en",
    allowedLocales: ["en", "es"],
    fallbackLocale: "en",
  } as const;

  it("serves an allowed preference untouched", () => {
    const r = resolver({ org, user: { uiLocale: "es", explicit: true } }).forUI();
    expect(r.locale).toBe("es");
    expect(r.constrainedBy).toBeUndefined();
  });

  it("substitutes the org fallback for a locale the org has not enabled, and says so", () => {
    // A value stored before the policy narrowed. The write path refuses it outright; this is
    // the read-path safety net, and it must be visible rather than silent.
    const r = resolver({ org, user: { uiLocale: "ko", explicit: true } }).forUI();
    expect(r.locale).toBe("en");
    expect(r.requestedLocale).toBe("ko");
    expect(r.fallbackApplied).toBe(true);
    expect(r.constrainedBy).toBe("org_allowed_locales");
  });

  it("honours an allow list that omits English", () => {
    const esOnly = { defaultLocale: "es", allowedLocales: ["es"], fallbackLocale: "es" } as const;
    expect(resolver({ org: esOnly }).forUI().locale).toBe("es");
    expect(resolver({ org: esOnly, cookie: "fr" }).forUI().locale).toBe("es");
  });

  it("treats an empty allow list as no restriction", () => {
    const open = { defaultLocale: "en", allowedLocales: [], fallbackLocale: "en" } as const;
    expect(resolver({ org: open, user: { uiLocale: "ko", explicit: true } }).forUI().locale).toBe(
      "ko",
    );
  });
});

describe("EffectiveLanguageResolver — notifications", () => {
  it("prefers the notification locale, then the UI locale", () => {
    expect(
      resolver({ user: { uiLocale: "es", notificationLocale: "en", explicit: true } })
        .forNotifications().locale,
    ).toBe("en");
    expect(
      resolver({ user: { uiLocale: "es", notificationLocale: null, explicit: true } })
        .forNotifications().locale,
    ).toBe("es");
  });

  it("ignores device signals — a queued email has no browser", () => {
    const r = resolver({
      explicit: "fr",
      cookie: "de",
      acceptLanguage: "ja",
      user: { uiLocale: "es", explicit: true },
    }).forNotifications();
    expect(r.locale).toBe("es");
  });
});

describe("EffectiveLanguageResolver — learner scopes are independent of the parent's chrome", () => {
  it("does not let a parent's UI locale or a /es/ URL steer instruction", () => {
    // The worked example: Spanish-UI parent, English-instructed learner. Both hold.
    const ctx: LanguageResolutionContext = {
      explicit: "es",
      cookie: "es",
      user: { uiLocale: "es", explicit: true },
      learner: axes({ instructionalLocale: "en" }),
      familyDefault: "es",
    };
    expect(resolver(ctx).forUI().locale).toBe("es");
    expect(resolver(ctx).forLearnerInstruction().locale).toBe("en");
  });

  it("falls learner override → family default → org default → English", () => {
    const org = { defaultLocale: "de", allowedLocales: [], fallbackLocale: "en" } as const;
    expect(
      resolver({ learner: axes({ instructionalLocale: "fr" }), familyDefault: "es", org })
        .forLearnerInstruction().locale,
    ).toBe("fr");
    expect(resolver({ learner: axes(), familyDefault: "es", org }).forLearnerInstruction().locale)
      .toBe("es");
    expect(resolver({ learner: axes(), org }).forLearnerInstruction().locale).toBe("de");
    expect(resolver({ learner: axes() }).forLearnerInstruction().locale).toBe("en");
  });

  it("resolves curriculum and communication through the instructional axis when unset", () => {
    const ctx = { learner: axes({ instructionalLocale: "fr" }) };
    expect(resolver(ctx).forCurriculum().locale).toBe("fr");
    expect(resolver(ctx).forLearnerCommunication().locale).toBe("fr");
    expect(
      resolver({ learner: axes({ instructionalLocale: "fr", curriculumLocale: "en" }) })
        .forCurriculum().locale,
    ).toBe("en");
  });
});

describe("EffectiveLanguageResolver — assessments are gated on certification", () => {
  const readiness = { es: "certified", fr: "lessons_only", de: "certified_open_findings" } as const;
  const org = { defaultLocale: "en", allowedLocales: [], fallbackLocale: "en" } as const;

  it("serves a certified locale", () => {
    const r = resolver({
      learner: axes({ instructionalLocale: "es" }),
      readiness: { ...readiness, en: "certified" },
      org,
    }).forAssessment();
    expect(r.locale).toBe("es");
    expect(r.constrainedBy).toBeUndefined();
  });

  it("refuses a lessons-only locale and names the constraint", () => {
    const r = resolver({
      learner: axes({ instructionalLocale: "fr" }),
      readiness: { ...readiness, en: "certified" },
      org,
    }).forAssessment();
    expect(r.locale).toBe("en");
    expect(r.requestedLocale).toBe("fr");
    expect(r.constrainedBy).toBe("assessment_certification");
  });

  it("refuses a certified locale with open findings — the reviewed text is no longer the live one", () => {
    const r = resolver({
      learner: axes({ assessmentLocale: "de" }),
      readiness: { ...readiness, en: "certified" },
      org,
    }).forAssessment();
    expect(r.locale).toBe("en");
    expect(r.constrainedBy).toBe("assessment_certification");
  });

  it("treats unknown readiness as not certified", () => {
    const r = resolver({ learner: axes({ instructionalLocale: "ko" }), org }).forAssessment();
    expect(r.locale).toBe("en");
    expect(r.constrainedBy).toBe("assessment_certification");
  });
});

describe("EffectiveLanguageResolver — reports", () => {
  it("honours an explicit job locale over the requester's stored preference", () => {
    const r = resolver({ user: { uiLocale: "es", explicit: true } }).forReports("fr");
    expect(r.locale).toBe("fr");
    expect(r.source).toBe("explicit");
  });

  it("falls to content, then notification, then UI locale", () => {
    expect(
      resolver({ user: { uiLocale: "es", notificationLocale: "de", preferredContentLocale: "fr", explicit: true } })
        .forReports().locale,
    ).toBe("fr");
    expect(
      resolver({ user: { uiLocale: "es", notificationLocale: "de", explicit: true } })
        .forReports().locale,
    ).toBe("de");
    expect(resolver({ user: { uiLocale: "es", explicit: true } }).forReports().locale).toBe("es");
  });
});

describe("forScope / with", () => {
  it("dispatches every scope id", () => {
    const ctx: LanguageResolutionContext = {
      user: { uiLocale: "es", explicit: true },
      learner: axes({ instructionalLocale: "en" }),
    };
    expect(resolveEffectiveLanguage("interface", ctx).locale).toBe("es");
    expect(resolveEffectiveLanguage("notification", ctx).locale).toBe("es");
    expect(resolveEffectiveLanguage("instructional", ctx).locale).toBe("en");
    expect(resolveEffectiveLanguage("communication", ctx).locale).toBe("en");
    expect(resolveEffectiveLanguage("curriculum", ctx).locale).toBe("en");
    expect(resolveEffectiveLanguage("assessment", ctx).constrainedBy).toBe(
      "assessment_certification",
    );
    expect(resolveEffectiveLanguage("content", ctx).locale).toBe("es");
  });

  it("`with` layers a per-request override onto a shared resolver", () => {
    const base = resolver({ user: { uiLocale: "es", explicit: true } });
    expect(base.with({ explicit: "fr" }).forUI().locale).toBe("fr");
    expect(base.forUI().locale).toBe("es");
  });
});

describe("cascade planning — null means inherit", () => {
  const scopes = ["instructional", "communication"] as const;

  it("writes every scope for a learner who inherits", () => {
    const plan = planCascadeForLearner({ learnerId: "a", ...axes() }, scopes, false);
    expect(plan.outcome).toBe("will_change");
    expect(plan.changingScopes).toEqual(["instructional", "communication"]);
    expect(plan.preservedScopes).toEqual([]);
  });

  it("preserves a learner who carries their own value", () => {
    const plan = planCascadeForLearner(
      { learnerId: "b", ...axes({ instructionalLocale: "en", communicationLocale: "en" }) },
      scopes,
      false,
    );
    expect(plan.outcome).toBe("preserved");
    expect(plan.changingScopes).toEqual([]);
    expect(plan.preservedScopes).toEqual(["instructional", "communication"]);
  });

  it("reports partial preservation per SCOPE — a partly-set learner is neither bucket", () => {
    // The review screen must be able to say "keeps English lessons, voice moves to Spanish".
    const plan = planCascadeForLearner(
      { learnerId: "c", ...axes({ instructionalLocale: "en" }) },
      scopes,
      false,
    );
    expect(plan.outcome).toBe("partially_preserved");
    expect(plan.changingScopes).toEqual(["communication"]);
    expect(plan.preservedScopes).toEqual(["instructional"]);
  });

  it("writes a preserved learner only when explicitly overridden", () => {
    const record = { learnerId: "d", ...axes({ instructionalLocale: "en" }) };
    expect(planCascadeForLearner(record, scopes, true).changingScopes).toEqual([
      "instructional",
      "communication",
    ]);
  });

  it("preservation is decided by stored null, not by comparing against the family value", () => {
    // A learner who explicitly chose the SAME language as the family still counts as having
    // their own value: the cascade must not quietly convert their choice into inheritance.
    const record = { learnerId: "e", ...axes({ instructionalLocale: "es" }) };
    expect(planCascadeForLearner(record, ["instructional"], false).outcome).toBe("preserved");
    expect(hasLearnerOverride(record)).toBe(true);
    expect(hasLearnerOverride(axes())).toBe(false);
  });
});
