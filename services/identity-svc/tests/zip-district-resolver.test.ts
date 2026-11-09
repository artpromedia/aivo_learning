/**
 * Sprint A — unit tests for zip-district-resolver.
 *
 * Exercises the DB-free paths: normalization, state-filter normalization,
 * and the bundled-NCES-dataset fallback that keeps real ZIPs resolving when
 * the `zip_nces_district` table is unseeded or the DB is unreachable (the
 * onboarding bug this pins: ZIP 55449 in Blaine, MN surfaced "We couldn't
 * confirm a district" because no environment had run the NCES seed).
 * DB-backed route coverage lives in tests/affiliation.test.ts (DB-gated).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  normalizeZip,
  normalizeStateFilter,
  resolveZipToDistricts,
  searchDistricts,
  searchDistrictsByCity,
} from "../src/services/zip-district-resolver.js";

// Run this whole file without a DB so every call deterministically exercises
// the bundled-dataset fallback (test files run in their own process, and the
// resolver reads DATABASE_URL lazily on first use).
delete process.env.DATABASE_URL;

test("normalizeZip strips non-digits and clamps to 5", () => {
  assert.equal(normalizeZip("90210"), "90210");
  assert.equal(normalizeZip("90210-1234"), "90210");
  assert.equal(normalizeZip(" 9 0 2 1 0 "), "90210");
  assert.equal(normalizeZip("902100"), "90210");
});

test("normalizeZip returns null for inputs that can't yield 5 digits", () => {
  assert.equal(normalizeZip(""), null);
  assert.equal(normalizeZip(null), null);
  assert.equal(normalizeZip(undefined), null);
  assert.equal(normalizeZip("abcd"), null);
  assert.equal(normalizeZip("123"), null);
});

test("normalizeStateFilter maps full names and passes codes through", () => {
  assert.equal(normalizeStateFilter("MN"), "MN");
  assert.equal(normalizeStateFilter("mn"), "MN");
  assert.equal(normalizeStateFilter("Minnesota"), "MN");
  assert.equal(normalizeStateFilter("  new   york "), "NY");
  assert.equal(normalizeStateFilter("District of Columbia"), "DC");
  assert.equal(normalizeStateFilter(""), undefined);
  assert.equal(normalizeStateFilter(undefined), undefined);
  // Unrecognized regions pass through (and keep matching nothing) rather
  // than silently widening the search to every state.
  assert.equal(normalizeStateFilter("Ontario"), "Ontario");
});

test("resolveZipToDistricts returns a miss for invalid zips without throwing", async () => {
  const result = await resolveZipToDistricts("bad");
  assert.equal(result.source, "miss");
  assert.equal(result.dominant, null);
  assert.deepEqual(result.alternates, []);
});

test("a real zip resolves from the bundled NCES dataset when no DB is available", async () => {
  // The reported bug: 55449 (Blaine, MN) spans four real districts in the
  // NCES EDGE overlap table and must never come back empty.
  const result = await resolveZipToDistricts("55449");
  assert.equal(result.source, "bundled");
  assert.equal(result.zip, "55449");
  assert.ok(result.dominant, "expected a dominant district");
  assert.equal(result.dominant!.ncesId, "2733330"); // Spring Lake Park Public Schools
  assert.equal(result.dominant!.state, "MN");
  assert.ok(result.dominant!.weight > 0.5);
  assert.equal(result.alternates.length, 3);
  const ids = result.alternates.map((d) => d.ncesId);
  assert.ok(ids.includes("2703180"), "Anoka-Hennepin should be an alternate");
  assert.ok(ids.includes("2708100"), "Centennial should be an alternate");
  // Alternates arrive ranked by descending overlap weight.
  for (let i = 1; i < result.alternates.length; i++) {
    assert.ok(result.alternates[i - 1]!.weight >= result.alternates[i]!.weight);
  }
});

test("bundled fallback ranks multi-district zips by overlap weight", async () => {
  const result = await resolveZipToDistricts("90210");
  assert.equal(result.source, "bundled");
  assert.ok(result.dominant);
  assert.equal(result.dominant!.name, "Los Angeles Unified");
  assert.equal(result.dominant!.state, "CA");
  assert.equal(result.alternates.length, 1);
  assert.equal(result.alternates[0]!.name, "Beverly Hills Unified");
});

test("a zip absent from every source is an honest miss", async () => {
  const result = await resolveZipToDistricts("00000");
  assert.equal(result.source, "miss");
  assert.equal(result.dominant, null);
  assert.deepEqual(result.alternates, []);
});

test("searchDistrictsByCity matches the bundled dataset and accepts full state names", async () => {
  for (const region of ["MN", "Minnesota", "minnesota"]) {
    const rows = await searchDistrictsByCity("Anoka", region);
    assert.ok(
      rows.some((d) => d.ncesId === "2703180"),
      `expected Anoka-Hennepin for region "${region}"`,
    );
  }
  // The state filter still constrains: no LEA registered in "Anoka, WI".
  assert.deepEqual(await searchDistrictsByCity("Anoka", "Wisconsin"), []);
  // Too-short input stays a no-op.
  assert.deepEqual(await searchDistrictsByCity("A"), []);
});

test("searchDistricts free-text search works from the bundled dataset", async () => {
  const rows = await searchDistricts("anoka", "Minnesota");
  assert.ok(rows.some((d) => d.ncesId === "2703180"));
  assert.ok(rows.every((d) => d.state === "MN"));
  assert.ok(rows.length <= 25);
  assert.deepEqual(await searchDistricts("x"), []);
});
