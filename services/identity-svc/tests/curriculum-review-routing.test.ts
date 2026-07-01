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
import {
  lookupCurriculumAsync,
  pendingReviewCurriculum,
  lookupCurriculumByCountry,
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

test("a country with a known, jurisdiction-specific framework still resolves (not pending)", async () => {
  // GB maps to a real framework in the warm-start cache (country_match).
  const result = await lookupCurriculumAsync({ country: "GB" });
  assert.notEqual(result.pending, true);
  assert.equal(result.curriculumFramework, "UK National Curriculum");
  assert.equal(result.curriculumAlignment.source, "country_match");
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

test("lookupCurriculumByCountry is unchanged (still returns country_default for US)", () => {
  // Guards the override path, which deliberately accepts a country-level
  // default when an admin explicitly supplies a country.
  const r = lookupCurriculumByCountry("US");
  assert.ok(r);
  assert.equal(r!.curriculumFramework, "Common Core State Standards");
  assert.equal(r!.curriculumAlignment.source, "country_default");
});
