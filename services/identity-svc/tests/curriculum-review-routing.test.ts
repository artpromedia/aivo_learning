/**
 * F-43 — unit tests for the curriculum resolver's manual-review routing.
 *
 * These are DB-free: `lookupCurriculumByZipAsync` returns a miss without
 * DATABASE_URL and `resolveJurisdictionViaCurriculumSvc` returns null when
 * curriculum-svc is unreachable (both non-throwing), so we exercise the
 * fall-through behavior deterministically. The point being proven: an
 * unresolvable jurisdiction is routed to manual review (a `pending`
 * placeholder with NO framework) instead of silently receiving a
 * possibly-wrong country-level default.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  SUBNATIONAL_AUTHORITY_COUNTRIES,
  lookupCurriculum,
  lookupCurriculumAsync,
  pendingReviewCurriculum,
  lookupCurriculumByCountry,
  resolveJurisdictionViaCurriculumSvc,
} from "../src/services/curriculum-lookup.js";

// Ensure curriculum-svc is treated as unreachable so we test the
// warm-start-cache + fallback path (never the live service).
process.env.CURRICULUM_SVC_URL = "http://127.0.0.1:0";

test("a US learner with no resolvable location is routed to manual review, not defaulted to CCSS", async () => {
  const result = await lookupCurriculumAsync({ country: "US" });
  assert.equal(result.pending, true, "flagged pending for review");
  assert.equal(result.curriculumFramework, "", "no framework guessed");
  assert.equal(result.curriculumAlignment.source, "pending_review");
  // Regression: it must NOT have silently become the CCSS country default.
  assert.notEqual(result.curriculumFramework, "Common Core State Standards");
});

test("an unknown/unseeded country is routed to manual review, not the generic international fallback", async () => {
  const result = await lookupCurriculumAsync({ country: "ZZ" });
  assert.equal(result.pending, true);
  assert.equal(result.curriculumFramework, "");
  assert.equal(result.curriculumAlignment.source, "pending_review");
  assert.notEqual(result.curriculumFramework, "International Curriculum");
});

test("no location at all is routed to manual review", async () => {
  const result = await lookupCurriculumAsync({});
  assert.equal(result.pending, true);
  assert.equal(result.curriculumAlignment.source, "pending_review");
});

test("a genuinely national framework still resolves from the warm-start cache (not pending)", async () => {
  // NG maps to one national authority (NERDC) — the cache's country_match is
  // exact, not a guess, so it may still be persisted when curriculum-svc is
  // unreachable.
  const result = await lookupCurriculumAsync({ country: "NG" });
  assert.notEqual(result.pending, true);
  assert.equal(result.curriculumFramework, "Nigeria NERDC Curriculum");
  assert.equal(result.curriculumAlignment.source, "country_match");
});

test("a sub-national country's cache row is a guess and is routed to manual review (CC-12)", async () => {
  // GB is four curricula (England, Scotland, Wales, Northern Ireland); the
  // cache's single "UK National Curriculum" row would silently assign
  // England's curriculum to a Scottish learner. Never persist it.
  for (const country of ["GB", "IN", "DE", "CA_INT", "AU", "AE"]) {
    const result = await lookupCurriculumAsync({ country });
    assert.equal(result.pending, true, `${country} routed to review`);
    assert.equal(result.curriculumFramework, "", `${country}: no framework guessed`);
    assert.equal(result.curriculumAlignment.source, "pending_review");
  }
});

test("an explicit unresolved answer from curriculum-svc is honoured, never overridden by the cache (CC-12)", async () => {
  // Stand in for curriculum-svc answering 409 {status:"unresolved", …}.
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response(
      JSON.stringify({
        status: "unresolved",
        reason: "selection_required",
        selectionRequired: true,
        candidates: [{ authorityId: "gb-eng-dfe" }, { authorityId: "gb-sct-es" }],
        message: "four nations",
      }),
      { status: 409, headers: { "content-type": "application/json" } },
    )) as typeof fetch;
  try {
    const result = await lookupCurriculumAsync({ country: "NG", region: "Lagos" });
    assert.equal(result.pending, true);
    assert.equal(result.curriculumAlignment.source, "pending_review");
    assert.equal(result.unresolvedReason, "selection_required");
    assert.deepEqual(result.candidateAuthorityIds, ["gb-eng-dfe", "gb-sct-es"]);
    // The cache's NG row must NOT have been used to override the service.
    assert.notEqual(result.curriculumFramework, "Nigeria NERDC Curriculum");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("a resolved answer from curriculum-svc carries the authority pins and honest coverage (CC-12)", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response(
      JSON.stringify({
        status: "resolved",
        country: "SA",
        region: null,
        districtId: null,
        districtName: null,
        frameworkCode: "sa-moe-curriculum",
        frameworkName: "Saudi national curriculum (Ministry of Education)",
        authority: { authorityId: "sa-moe", authorityVersionId: "sa-moe:unspecified" },
        coverage: { state: "registered", contentServed: false },
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    )) as typeof fetch;
  try {
    const result = await lookupCurriculumAsync({ country: "SA" });
    assert.notEqual(result.pending, true);
    assert.equal(result.authorityId, "sa-moe");
    assert.equal(result.authorityVersionId, "sa-moe:unspecified");
    assert.equal(result.coverageState, "registered");
    assert.equal(result.districtId, undefined, "a null district is absent, not the string 'null'");
    assert.equal(result.curriculumAlignment.source, "curriculum_svc");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("a resolved US answer persists the legacy state CODE from `region`, not a display name (CC-12)", async () => {
  // curriculum-svc keeps `region` = "MN" (the value this file persists as
  // `state`, and the key of US_STATE_FRAMEWORKS / ZIP_PREFIX_TO_STATE); the
  // display name travels only in resolvedJurisdiction.subdivisionName.
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response(
      JSON.stringify({
        status: "resolved",
        country: "US",
        region: "MN",
        districtId: "mn-stpaul-public-schools",
        districtName: "Saint Paul Public Schools",
        frameworkCode: "US-CCSS",
        frameworkName: "Common Core State Standards",
        authority: {
          authorityId: "us-ccss",
          authorityVersionId: "us-ccss:2010",
          language: "en-US",
          availableLanguages: ["en-US"],
        },
        resolvedJurisdiction: { country: "US", subdivision: "US-MN", subdivisionName: "Minnesota" },
        coverage: { state: "content_grounded", contentServed: true },
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    )) as typeof fetch;
  try {
    const result = await resolveJurisdictionViaCurriculumSvc({ country: "US", postalCode: "55104" });
    assert.ok(result);
    assert.equal(result!.state, "MN");
    assert.equal(result!.curriculumAlignment.state, "MN");
    assert.equal(result!.region, "MN");
    assert.notEqual(result!.state, "Minnesota");
    // BX10 one district id: the catalogue slug is persisted as its canonical
    // NCES LEAID (Saint Paul Public Schools = 2733840); the slug is kept as
    // provenance only.
    assert.equal(result!.districtId, "2733840");
    assert.equal(
      result!.curriculumAlignment.catalogueDistrictId,
      "mn-stpaul-public-schools",
    );
    assert.equal(result!.authorityVersionId, "us-ccss:2010");
    assert.equal(result!.coverageState, "content_grounded");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("a language_selection_required answer is pending review, never a defaulted language (CC-12)", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response(
      JSON.stringify({
        status: "unresolved",
        reason: "language_selection_required",
        selectionRequired: true,
        candidates: [{ authorityId: "sa-moe" }],
        availableLanguages: ["ar-SA", "en-SA"],
        message: "select a language",
      }),
      { status: 409, headers: { "content-type": "application/json" } },
    )) as typeof fetch;
  try {
    const result = await lookupCurriculumAsync({ country: "SA" });
    assert.equal(result.pending, true);
    assert.equal(result.unresolvedReason, "language_selection_required");
    assert.deepEqual(result.candidateAuthorityIds, ["sa-moe"]);
    assert.equal(result.curriculumFramework, "");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("the sub-national fallback set is exactly the graph's lossy legacy aliases (CC-12)", () => {
  // The fallback is a copy of graph knowledge; this pins it to the committed
  // artifact so an alias change in curriculum-svc cannot leave it behind.
  const artifact = fileURLToPath(
    new URL("../../curriculum-svc/src/curriculum_svc/data/curriculum_authorities.json", import.meta.url),
  );
  const graph = JSON.parse(readFileSync(artifact, "utf8")) as {
    aliases: Array<{ alias: string; lossy: boolean; defaultAuthorityId: string | null }>;
  };
  const lossy = graph.aliases.filter((a) => a.lossy).map((a) => a.alias).sort();
  assert.ok(lossy.length > 0);
  assert.deepEqual([...SUBNATIONAL_AUTHORITY_COUNTRIES].sort(), lossy);
  for (const a of graph.aliases) if (a.lossy) assert.equal(a.defaultAuthorityId, null);
});

test("a resolvable US zip resolves to a state framework (not pending)", async () => {
  // 100xx → NY via the static warm-start map; a concrete state framework.
  const result = await lookupCurriculumAsync({ zipCode: "10001", country: "US" });
  assert.notEqual(result.pending, true);
  assert.ok(result.curriculumFramework.length > 0, "a real framework was resolved");
});

test("pendingReviewCurriculum carries a human-readable jurisdiction label", () => {
  const r = pendingReviewCurriculum({ country: "us", region: "CA", zipCode: "94016" });
  assert.equal(r.pending, true);
  assert.equal(r.jurisdiction, "US / CA / 94016");
  assert.equal(r.curriculumFramework, "");
});

test("pending review infers US only from a US-shaped ZIP", () => {
  const nonUs = pendingReviewCurriculum({ zipCode: "SW1A 1AA" });
  assert.equal(nonUs.country, null);
  assert.equal(nonUs.jurisdiction, "SW1A 1AA");

  const usZip = pendingReviewCurriculum({ zipCode: "94016-1234" });
  assert.equal(usZip.country, "US");
  assert.equal(usZip.jurisdiction, "US / 94016-1234");
});

test("the synchronous lookup only uses the CCSS default for US inputs", () => {
  const noLocation = lookupCurriculum({});
  assert.equal(noLocation.pending, true);
  assert.equal(noLocation.country, null);
  assert.equal(noLocation.curriculumFramework, "");

  const unknownCountry = lookupCurriculum({ country: "ZZ" });
  assert.equal(unknownCountry.pending, true);
  assert.equal(unknownCountry.country, "ZZ");
  assert.equal(unknownCountry.curriculumFramework, "");

  const usZip = lookupCurriculum({ zipCode: "00000" });
  assert.equal(usZip.country, "US");
  assert.equal(usZip.curriculumFramework, "Common Core State Standards");

  const explicitUs = lookupCurriculum({ country: "US" });
  assert.equal(explicitUs.country, "US");
  assert.equal(explicitUs.curriculumFramework, "Common Core State Standards");
});

test("lookupCurriculumByCountry is unchanged (still returns country_default for US)", () => {
  // Guards the override path, which deliberately accepts a country-level
  // default when an admin explicitly supplies a country.
  const r = lookupCurriculumByCountry("US");
  assert.ok(r);
  assert.equal(r!.curriculumFramework, "Common Core State Standards");
  assert.equal(r!.curriculumAlignment.source, "country_default");
});
