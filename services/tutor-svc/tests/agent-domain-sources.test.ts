/**
 * All-Tutors Agentic Program — inspect_historical_source executor tests.
 *
 * The registry is curated, so the suite pins its invariants (size band,
 * unique ids, bounded verbatim excerpts, provenance stamp, chronological
 * order) and then exercises the two behaviors: bounded search and
 * normalized quote verification. The safety line under test: a lookup that
 * finds nothing must SAY so — never a synthesised source, never a
 * rubber-stamped quotation.
 *
 * Imported directly (not via src/agent/tools.js) so this suite does not
 * depend on sibling domain modules still being written.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  inspectHistoricalSource,
  INSPECT_HISTORICAL_SOURCE_SCHEMA,
  HISTORICAL_SOURCE_REGISTRY,
} from "../src/agent/domain/historical-sources.js";
import type { DomainToolContext } from "../src/agent/tools.js";
import type { LessonObservation } from "../src/agent/orchestrator.js";

const OBSERVATION: LessonObservation = {
  beatIndex: 3,
  totalBeats: 8,
  beatKind: "guided",
  beatKinds: ["welcome", "goal", "micro", "guided", "guided", "check", "check", "celebrate"],
  prompt: "Why did Lincoln issue the Emancipation Proclamation?",
  learnerResponse: "Because he wanted to end slavery everywhere right away?",
  isCorrect: false,
  skillId: "hist.us.civil-war.1",
};

const CTX: DomainToolContext = {
  learnerId: "11111111-1111-4111-8111-111111111111",
  observation: OBSERVATION,
};

const call = (args: Record<string, unknown>) => inspectHistoricalSource(args, CTX);

describe("inspect_historical_source schema", () => {
  it("advertises a closed object schema with the four documented args", () => {
    const params = INSPECT_HISTORICAL_SOURCE_SCHEMA.parameters as {
      type: string;
      properties: Record<string, unknown>;
      additionalProperties: boolean;
    };
    assert.equal(params.type, "object");
    assert.equal(params.additionalProperties, false);
    assert.deepEqual(Object.keys(params.properties).sort(), ["kind", "period", "query", "quote"]);
    assert.deepEqual((params.properties.kind as { enum: string[] }).enum, [
      "primary",
      "secondary",
    ]);
    assert.match(INSPECT_HISTORICAL_SOURCE_SCHEMA.description, /verif/i);
  });
});

describe("curated registry invariants", () => {
  it("holds 24-32 entries with unique ids and both source kinds", () => {
    assert.ok(HISTORICAL_SOURCE_REGISTRY.length >= 24 && HISTORICAL_SOURCE_REGISTRY.length <= 32);
    const ids = HISTORICAL_SOURCE_REGISTRY.map((s) => s.id);
    assert.equal(new Set(ids).size, ids.length, "ids are unique");
    const kinds = new Set(HISTORICAL_SOURCE_REGISTRY.map((s) => s.kind));
    assert.ok(kinds.has("primary") && kinds.has("secondary"));
    assert.ok([...kinds].every((k) => k === "primary" || k === "secondary"));
  });

  it("bounds every excerpt to 280 chars and fills every field", () => {
    for (const s of HISTORICAL_SOURCE_REGISTRY) {
      assert.ok(s.excerpt.length > 0 && s.excerpt.length <= 280, `${s.id} excerpt bounded`);
      assert.ok(s.title.length > 0 && s.title.length <= 120, `${s.id} title bounded`);
      assert.ok(s.origin.length > 0 && s.origin.length <= 120, `${s.id} origin bounded`);
      assert.ok(s.citation.length > 0 && s.citation.length <= 200, `${s.id} citation bounded`);
      assert.ok(s.date.length > 0, `${s.id} has a date`);
      assert.equal(typeof s.year, "number");
      assert.equal(s.provenance, "repository-owned; reviewed 2026-08");
    }
  });

  it("stays chronologically sorted so first-match answers are deterministic", () => {
    for (let i = 1; i < HISTORICAL_SOURCE_REGISTRY.length; i++) {
      assert.ok(
        HISTORICAL_SOURCE_REGISTRY[i - 1].year <= HISTORICAL_SOURCE_REGISTRY[i].year,
        `registry sorted at index ${i}`,
      );
    }
  });
});

describe("search over the registry", () => {
  it("finds a source by title keyword and returns the full curated entry", () => {
    const result = call({ query: "Gettysburg" });
    const results = result.results as Array<Record<string, unknown>>;
    assert.equal(result.match_count, 1);
    assert.equal(results.length, 1);
    assert.equal(results[0].id, "gettysburg-address");
    assert.equal(results[0].kind, "primary");
    assert.equal(results[0].year, 1863);
    assert.match(String(results[0].excerpt), /Four score and seven years ago/);
    assert.match(String(results[0].citation), /Bliss copy/);
    assert.equal(results[0].provenance, "repository-owned; reviewed 2026-08");
  });

  it("matches origin text too (query 'lincoln' spans title and origin)", () => {
    const result = call({ query: "lincoln" });
    const ids = (result.results as Array<{ id: string }>).map((r) => r.id);
    assert.ok(ids.includes("gettysburg-address"));
    assert.ok(ids.includes("emancipation-proclamation"));
    assert.ok(ids.includes("lincoln-second-inaugural"));
  });

  it("caps broad searches at 4 results and reports the true match count", () => {
    const result = call({ query: "united states" });
    const results = result.results as unknown[];
    assert.equal(results.length, 4, "capped for the turn prompt");
    assert.ok((result.match_count as number) > 4);
    assert.match(String(result.note), /showing 4 of \d+/);
  });

  it("filters by kind and by period", () => {
    const secondary = call({ kind: "secondary" });
    const secondaryResults = secondary.results as Array<{ kind: string }>;
    assert.ok(secondaryResults.length >= 1 && secondaryResults.length <= 4);
    assert.ok(secondaryResults.every((r) => r.kind === "secondary"));

    const wartime = call({ period: "1863" });
    const ids = (wartime.results as Array<{ id: string }>).map((r) => r.id);
    assert.deepEqual(ids.sort(), ["emancipation-proclamation", "gettysburg-address"]);

    const combined = call({ query: "rome", kind: "secondary" });
    assert.deepEqual(
      (combined.results as Array<{ id: string }>).map((r) => r.id),
      ["gibbon-decline-fall"],
    );
  });

  it("returns an empty result with an anti-fabrication note on a miss", () => {
    const result = call({ query: "zorblax the great" });
    assert.deepEqual(result.results, []);
    assert.match(String(result.note), /do not fabricate/);
    assert.equal(result.error, undefined);
  });

  it("is deterministic across identical calls", () => {
    assert.deepEqual(call({ query: "amendment" }), call({ query: "amendment" }));
    assert.deepEqual(
      call({ quote: "ask not what your country can do for you" }),
      call({ quote: "ask not what your country can do for you" }),
    );
  });
});

describe("quote verification", () => {
  it("verifies a genuine quotation despite case, punctuation, and dash noise", () => {
    const result = call({
      quote: "  We HOLD these truths, to be self-evident -- that ALL men are created equal!! ",
    });
    assert.equal(result.quote_verified, true);
    const source = result.source as Record<string, unknown>;
    assert.equal(source.id, "declaration-of-independence");
    assert.match(String(source.citation), /Declaration of Independence/);
  });

  it("normalizes curly apostrophes and em-dashes on both sides", () => {
    const paine = call({ quote: "These are the times that try men’s souls" });
    assert.equal(paine.quote_verified, true);
    assert.equal((paine.source as { id: string }).id, "paine-american-crisis");

    const fdr = call({ quote: "a date which will live in infamy" });
    assert.equal(fdr.quote_verified, true);
    assert.equal((fdr.source as { id: string }).id, "fdr-day-of-infamy");
  });

  it("refuses to rubber-stamp an unverified quotation", () => {
    const result = call({ quote: "History is written by the victors, my fellow citizens" });
    assert.equal(result.quote_verified, false);
    assert.match(String(result.note), /do not present it as a sourced quotation/);
    assert.equal(result.source, undefined, "no source invented for a miss");
  });

  it("refuses stopword-sized fragments instead of matching everything", () => {
    const result = call({ quote: "the" });
    assert.ok(typeof result.error === "string" && /too short/.test(result.error));
    assert.equal(result.quote_verified, undefined);
  });

  it("prioritizes quote verification when search args ride along", () => {
    const result = call({
      quote: "ask not what your country can do for you",
      query: "gettysburg",
      kind: "primary",
    });
    assert.equal(result.quote_verified, true);
    assert.equal((result.source as { id: string }).id, "kennedy-inaugural");
    assert.equal(result.results, undefined, "quote path answers, not search");
  });
});

describe("honest failure paths", () => {
  it("asks for query or quote when called with no usable args", () => {
    for (const args of [{}, { query: "   " }, { quote: "" }]) {
      const result = call(args);
      assert.ok(
        typeof result.error === "string" && /query/.test(result.error) && /quote/.test(result.error),
        `error names the missing inputs for ${JSON.stringify(args)}`,
      );
      assert.equal(result.results, undefined);
      assert.equal(result.quote_verified, undefined);
    }
  });

  it("rejects wrong-typed and out-of-enum args without throwing", () => {
    assert.match(String(call({ query: 42 }).error), /query must be a string/);
    assert.match(String(call({ quote: ["a"] }).error), /quote must be a string/);
    assert.match(String(call({ period: {} }).error), /period must be a string/);
    assert.match(String(call({ kind: "tertiary" }).error), /primary.*secondary/);
    assert.match(String(call({ query: "!!! ???" }).error), /no searchable text/);
  });

  it("never throws for arbitrary junk argument bags", () => {
    const junk: Array<Record<string, unknown>> = [
      { query: null, quote: null, period: null, kind: null },
      { quote: "x".repeat(5_000) },
      { query: " ", period: "—" },
    ];
    for (const args of junk) {
      const result = call(args);
      assert.equal(typeof result, "object");
    }
  });
});

describe("output bounding", () => {
  it("keeps every search payload inside the prompt envelope", () => {
    for (const args of [{ query: "united states" }, { kind: "primary" }, { period: "17" }]) {
      const result = call(args);
      const results = result.results as Array<Record<string, unknown>>;
      assert.ok(results.length <= 4, "at most 4 results");
      for (const entry of results) {
        assert.ok(String(entry.excerpt).length <= 280);
        assert.ok(String(entry.title).length <= 120);
        assert.ok(String(entry.origin).length <= 120);
        assert.ok(String(entry.citation).length <= 200);
      }
    }
  });

  it("does not echo the submitted quote back in the payload", () => {
    const quote = "History is written by the victors, my fellow citizens";
    const result = call({ quote });
    assert.ok(!JSON.stringify(result).includes("victors"), "unverified text never echoed");
  });
});
