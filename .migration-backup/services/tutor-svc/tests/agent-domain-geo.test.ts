/**
 * All-Tutors Agentic Program — lookup_geography_fact executor tests.
 *
 * The lookup must be deterministic, honest on misses (never guess), bounded
 * for the turn prompt, and learner-blind: the registry answer is the same
 * for every learner, so the executor must not read ctx at all — not
 * learnerId, not the observation, and especially not ctx.brain.
 *
 * Imported directly (not via src/agent/tools.js) so this suite does not
 * depend on sibling domain modules still being written.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  lookupGeographyFact,
  LOOKUP_GEOGRAPHY_FACT_SCHEMA,
  GEOGRAPHY_REGISTRY,
  GEOGRAPHY_PROVENANCE,
} from "../src/agent/domain/geography-facts.js";
import type { DomainToolContext } from "../src/agent/tools.js";
import type { LessonObservation } from "../src/agent/orchestrator.js";

function ctxWith(
  overrides: Partial<LessonObservation> = {},
  brain?: Record<string, unknown>,
): DomainToolContext {
  const observation: LessonObservation = {
    beatIndex: 2,
    totalBeats: 8,
    beatKind: "check",
    beatKinds: ["welcome", "goal", "micro", "example", "guided", "guided", "check", "celebrate"],
    prompt: "Which continent is Kenya on?",
    learnerResponse: "the mitochondria",
    isCorrect: false,
    skillId: "geo.4.continents",
    ...overrides,
  };
  return {
    learnerId: "22222222-2222-4222-8222-222222222222",
    observation,
    ...(brain ? { brain } : {}),
  };
}

/** Every string value in the payload, at any depth. */
function allStrings(value: unknown, into: string[] = []): string[] {
  if (typeof value === "string") into.push(value);
  else if (Array.isArray(value)) for (const v of value) allStrings(v, into);
  else if (value !== null && typeof value === "object") {
    for (const v of Object.values(value)) allStrings(v, into);
  }
  return into;
}

interface Fact {
  kind: string;
  name: string;
  capital?: string;
  continent?: string;
  region?: string;
  area_rank?: number;
  notable: string[];
  provenance: string;
}
interface Candidate {
  kind: string;
  name: string;
  capital?: string;
}

describe("lookup_geography_fact schema", () => {
  it("advertises an object schema requiring query with a closed kind enum", () => {
    assert.equal((LOOKUP_GEOGRAPHY_FACT_SCHEMA.parameters as { type: string }).type, "object");
    assert.equal(LOOKUP_GEOGRAPHY_FACT_SCHEMA.parameters.additionalProperties, false);
    assert.deepEqual(LOOKUP_GEOGRAPHY_FACT_SCHEMA.parameters.required, ["query"]);
    const props = LOOKUP_GEOGRAPHY_FACT_SCHEMA.parameters.properties as Record<
      string,
      { enum?: string[] }
    >;
    assert.deepEqual(props.kind.enum, ["country", "capital", "continent", "ocean", "region"]);
    assert.match(LOOKUP_GEOGRAPHY_FACT_SCHEMA.description, /never guesses/i);
  });
});

describe("lookup_geography_fact registry audit", () => {
  const countries = GEOGRAPHY_REGISTRY.filter((e) => e.kind === "country");
  const continents = GEOGRAPHY_REGISTRY.filter((e) => e.kind === "continent");
  const oceans = GEOGRAPHY_REGISTRY.filter((e) => e.kind === "ocean");

  it("covers all 7 continents, all 5 oceans, and 50+ countries", () => {
    assert.equal(continents.length, 7);
    assert.equal(oceans.length, 5);
    assert.ok(countries.length >= 50, `only ${countries.length} countries`);
  });

  it("gives continents area ranks 1-7 and oceans 1-5, each exactly once", () => {
    assert.deepEqual(
      continents.map((c) => c.areaRank).sort((a, b) => (a ?? 0) - (b ?? 0)),
      [1, 2, 3, 4, 5, 6, 7],
    );
    assert.deepEqual(
      oceans.map((o) => o.areaRank).sort((a, b) => (a ?? 0) - (b ?? 0)),
      [1, 2, 3, 4, 5],
    );
  });

  it("gives every country a capital, continent, and region", () => {
    for (const c of countries) {
      assert.ok(c.capital && c.continent && c.region, `${c.name} is missing a field`);
    }
  });

  it("bounds every entry to <=2 notable facts of <=200 chars", () => {
    for (const e of GEOGRAPHY_REGISTRY) {
      assert.ok(e.notable.length >= 1 && e.notable.length <= 2, e.name);
      for (const f of e.notable) assert.ok(f.length <= 200, `${e.name}: ${f}`);
    }
  });

  it("phrases every notable fact about places/products/practices, never people traits", () => {
    // Trait generalizations name people and ascribe qualities; the curated
    // facts must never contain that shape or its usual vocabulary.
    const forbidden =
      /\bpeople (are|here are|there are)\b|known for being|famous for being|\b(always|lazy|friendly|hardworking|violent|smart|rude)\b/i;
    for (const e of GEOGRAPHY_REGISTRY) {
      for (const f of e.notable) {
        assert.ok(!forbidden.test(f), `trait-shaped fact on ${e.name}: "${f}"`);
      }
    }
  });
});

describe("lookup_geography_fact happy paths", () => {
  it("finds a country by name and stamps provenance", () => {
    const result = lookupGeographyFact({ query: "France" }, ctxWith());
    assert.equal(result.error, undefined);
    assert.equal(result.matched_by, "name");
    const fact = result.fact as Fact;
    assert.equal(fact.kind, "country");
    assert.equal(fact.name, "France");
    assert.equal(fact.capital, "Paris");
    assert.equal(fact.continent, "Europe");
    assert.equal(fact.provenance, GEOGRAPHY_PROVENANCE);
    assert.ok(fact.notable.length >= 1 && fact.notable.length <= 2);
  });

  it("finds a country by capital, case-insensitively, without kind", () => {
    const result = lookupGeographyFact({ query: "  pArIs  " }, ctxWith());
    assert.equal(result.matched_by, "capital");
    assert.equal((result.fact as Fact).name, "France");
  });

  it("is diacritic-insensitive in both directions", () => {
    const noAccent = lookupGeographyFact({ query: "bogota", kind: "capital" }, ctxWith());
    assert.equal((noAccent.fact as Fact).name, "Colombia");
    const accentInQuery = lookupGeographyFact({ query: "Brasília" }, ctxWith());
    assert.equal((accentInQuery.fact as Fact).name, "Brazil");
    assert.equal(accentInQuery.matched_by, "capital");
    const accentInRegistry = lookupGeographyFact({ query: "reykjavik" }, ctxWith());
    assert.equal((accentInRegistry.fact as Fact).name, "Iceland");
  });

  it("returns continents and oceans with their area rank", () => {
    const continent = lookupGeographyFact({ query: "AFRICA", kind: "continent" }, ctxWith());
    assert.equal((continent.fact as Fact).area_rank, 2);
    // Partial word match: "pacific" uniquely names the Pacific Ocean.
    const ocean = lookupGeographyFact({ query: "pacific" }, ctxWith());
    assert.equal((ocean.fact as Fact).name, "Pacific Ocean");
    assert.equal((ocean.fact as Fact).area_rank, 1);
  });

  it("resolves an unambiguous partial word to its single entry", () => {
    const result = lookupGeographyFact({ query: "korea" }, ctxWith());
    assert.equal((result.fact as Fact).name, "South Korea");
    assert.equal((result.fact as Fact).capital, "Seoul");
  });

  it("resolves common aliases to their canonical country", () => {
    assert.equal((lookupGeographyFact({ query: "USA" }, ctxWith()).fact as Fact).name, "United States");
    assert.equal((lookupGeographyFact({ query: "UK" }, ctxWith()).fact as Fact).name, "United Kingdom");
    assert.equal(
      (lookupGeographyFact({ query: "washington dc" }, ctxWith()).fact as Fact).name,
      "United States",
    );
  });

  it("finds the single country of a region under kind=region", () => {
    const result = lookupGeographyFact({ query: "Central Asia", kind: "region" }, ctxWith());
    assert.equal(result.matched_by, "region");
    assert.equal((result.fact as Fact).name, "Kazakhstan");
  });
});

describe("lookup_geography_fact ambiguity and kind narrowing", () => {
  it("returns both Australias as candidates, then one fact once kind narrows", () => {
    const ambiguous = lookupGeographyFact({ query: "australia" }, ctxWith());
    assert.equal(ambiguous.fact, undefined);
    assert.equal(ambiguous.error, undefined);
    const candidates = ambiguous.candidates as Candidate[];
    assert.equal(candidates.length, 2);
    assert.deepEqual(candidates.map((c) => c.kind).sort(), ["continent", "country"]);
    assert.ok(typeof ambiguous.hint === "string" && ambiguous.hint.includes("kind"));

    const country = lookupGeographyFact({ query: "australia", kind: "country" }, ctxWith());
    assert.equal((country.fact as Fact).capital, "Canberra");
    const continent = lookupGeographyFact({ query: "australia", kind: "continent" }, ctxWith());
    assert.equal((continent.fact as Fact).area_rank, 7);
  });

  it("lists countries of a multi-country region as candidates", () => {
    const result = lookupGeographyFact({ query: "caribbean", kind: "region" }, ctxWith());
    const candidates = result.candidates as Candidate[];
    assert.deepEqual(candidates.map((c) => c.name).sort(), ["Cuba", "Jamaica"]);
    assert.ok(candidates.every((c) => c.kind === "country"));
  });

  it("does not cross kinds: an ocean lookup never returns a country", () => {
    const result = lookupGeographyFact({ query: "France", kind: "ocean" }, ctxWith());
    assert.equal(
      result.error,
      "no verified geography fact for 'France' in the registry — do not guess",
    );
  });
});

describe("lookup_geography_fact honest failures", () => {
  it("refuses a missing, non-string, or blank query", () => {
    for (const args of [{}, { query: 42 }, { query: "   " }, { query: null }]) {
      const result = lookupGeographyFact(args as Record<string, unknown>, ctxWith());
      assert.ok(typeof result.error === "string" && result.error.includes("query"), String(args));
    }
  });

  it("refuses a query with no readable letters", () => {
    const result = lookupGeographyFact({ query: "?!? ..." }, ctxWith());
    assert.ok(typeof result.error === "string" && result.error.includes("no readable letters"));
  });

  it("refuses an unknown kind instead of widening the search", () => {
    const result = lookupGeographyFact({ query: "France", kind: "planet" }, ctxWith());
    assert.equal(result.error, "kind must be one of country, capital, continent, ocean, region");
  });

  it("says not-found honestly, with the do-not-guess instruction verbatim", () => {
    const result = lookupGeographyFact({ query: "Atlantis" }, ctxWith());
    assert.equal(
      result.error,
      "no verified geography fact for 'Atlantis' in the registry — do not guess",
    );
    assert.equal(result.fact, undefined);
    assert.equal(result.candidates, undefined);
  });

  it("never throws on hostile input", () => {
    for (const args of [
      { query: [] },
      { query: {} },
      { kind: "ocean" },
      { query: "x".repeat(10_000) },
      { query: "France", kind: 7 },
    ]) {
      assert.doesNotThrow(() => lookupGeographyFact(args as Record<string, unknown>, ctxWith()));
    }
  });
});

describe("lookup_geography_fact output bounding", () => {
  it("caps ambiguous results at 3 candidates while reporting the true count", () => {
    // "ocean" word-matches all five ocean names.
    const result = lookupGeographyFact({ query: "ocean" }, ctxWith());
    const candidates = result.candidates as Candidate[];
    assert.equal(candidates.length, 3);
    assert.ok((result.hint as string).includes("5"));
  });

  it("clips the echo of an over-long unknown query", () => {
    const result = lookupGeographyFact({ query: "z".repeat(500) }, ctxWith());
    assert.ok(typeof result.error === "string");
    assert.ok((result.error as string).length < 160, "error echoes too much of the input");
  });

  it("keeps every string in a fact payload at or under 200 chars", () => {
    // South Africa carries the longest field in the registry (three seats
    // of government in one capital string).
    const result = lookupGeographyFact({ query: "South Africa", kind: "country" }, ctxWith());
    const strings = allStrings(result);
    assert.ok(strings.length > 0);
    for (const s of strings) assert.ok(s.length <= 200, s);
  });
});

describe("lookup_geography_fact learner-blind safety invariant", () => {
  it("never reads ctx at all — a booby-trapped context cannot detonate", () => {
    const trapped = new Proxy(
      {},
      {
        get() {
          throw new Error("executor read ctx");
        },
        has() {
          throw new Error("executor probed ctx");
        },
        ownKeys() {
          throw new Error("executor enumerated ctx");
        },
      },
    ) as unknown as DomainToolContext;
    let result: Record<string, unknown> | undefined;
    assert.doesNotThrow(() => {
      result = lookupGeographyFact({ query: "Japan" }, trapped);
    });
    assert.deepEqual(result, lookupGeographyFact({ query: "Japan" }, ctxWith()));
  });

  it("returns the identical payload regardless of learner, answer, or brain", () => {
    const a = lookupGeographyFact({ query: "Kenya" }, ctxWith());
    const b = lookupGeographyFact(
      { query: "Kenya" },
      {
        ...ctxWith(
          { learnerResponse: "totally different answer", isCorrect: true, skillId: "other" },
          { dape: { profile: "adhd" }, gradeBand: "k-2" },
        ),
        learnerId: "33333333-3333-4333-8333-333333333333",
      },
    );
    assert.deepEqual(a, b);
  });

  it("echoes no learner data and no inference about people in any payload", () => {
    const ctx = ctxWith({}, { dape: { profile: "autism-1" } });
    for (const args of [
      { query: "France" },
      { query: "australia" },
      { query: "Atlantis" },
      { query: "caribbean", kind: "region" },
    ]) {
      const text = JSON.stringify(lookupGeographyFact(args as Record<string, unknown>, ctx));
      assert.ok(!text.includes(ctx.learnerId), "leaked learnerId");
      assert.ok(!text.includes("mitochondria"), "leaked learner response");
      assert.ok(!text.includes("autism"), "leaked brain profile");
      assert.ok(!/\bpeople are\b|known for being/i.test(text), "trait generalization in output");
    }
  });

  it("is deterministic: identical input yields an identical payload", () => {
    const a = lookupGeographyFact({ query: "pacific", kind: "ocean" }, ctxWith());
    const b = lookupGeographyFact({ query: "pacific", kind: "ocean" }, ctxWith());
    assert.deepEqual(a, b);
  });
});
