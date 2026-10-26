/**
 * BX10 phase 1 — ZIP → district resolution and one district id (DB-free).
 *
 * Pins, against the bundled federal data (NCES CCD 2023-24 directory + EDGE
 * GRF24 LEA↔ZCTA5 overlaps in @aivo/db data/nces/):
 *   - ZIP 77002 resolves to exactly one district, Houston ISD (LEAID 4823640);
 *   - PO-box ZIP 77001 (no ZCTA of its own) resolves through the ZIP→ZCTA
 *     crosswalk to ZCTA 77002 and the same LEAID;
 *   - a ZIP that spans districts returns EVERY candidate ranked by weight with
 *     status `multiple_candidates`, and the curriculum lookup writes no
 *     district for it (never a guess);
 *   - legacy static ids and catalogue slugs canonicalize to the LEAID
 *     (HISD and tx-houston-isd → 4823640), and every legacy id has an alias.
 * DB-backed paths (alias table, affiliation PATCH) live in
 * tests/bx10-affiliation-zip.test.ts.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { resolveZipToDistricts } from "../src/services/zip-district-resolver.js";
import { getZipZctaCrosswalk, zctaForZip } from "../src/services/zip-zcta-crosswalk.js";
import {
  canonicalizeDistrictId,
  canonicalizeDistrictIdSync,
  getBundledDistrictIdAliases,
} from "../src/services/district-id-aliases.js";
import {
  LEGACY_STATIC_DISTRICT_IDS,
  lookupCurriculumByZip,
  lookupCurriculumByZipAsync,
} from "../src/services/curriculum-lookup.js";

// Bundled-data paths only (the resolver reads DATABASE_URL lazily).
delete process.env.DATABASE_URL;

const HOUSTON_ISD = "4823640";
const ALIEF_ISD = "4807830";

function dbDataDir(): string {
  const require = createRequire(import.meta.url);
  return join(dirname(require.resolve("@aivo/db/package.json")), "data", "nces");
}

test("ZIP 77002 resolves to exactly one district: Houston ISD (4823640)", async () => {
  const r = await resolveZipToDistricts("77002");
  assert.equal(r.source, "bundled");
  assert.equal(r.status, "single_candidate");
  assert.equal(r.resolvedVia, "zcta");
  assert.equal(r.zcta, "77002");
  assert.equal(r.candidates.length, 1);
  assert.equal(r.dominant?.ncesId, HOUSTON_ISD);
  assert.equal(r.dominant?.name, "HOUSTON ISD");
  assert.equal(r.dominant?.state, "TX");
});

test("PO-box ZIP 77001 has no ZCTA, resolves via the crosswalk to ZCTA 77002 → 4823640", async () => {
  // Precondition from the federal data itself: 77001 is not a ZCTA.
  const raw = JSON.parse(
    gunzipSync(readFileSync(join(dbDataDir(), "nces-directory.json.gz"))).toString("utf8"),
  ) as { zipOverlaps: Array<[string, string, number]> };
  assert.equal(raw.zipOverlaps.some(([zip]) => zip === "77001"), false);

  const xw = zctaForZip("77001");
  assert.ok(xw, "the crosswalk names 77001");
  assert.equal(xw!.zcta, "77002");
  assert.equal(xw!.zipType, "po_box");

  const r = await resolveZipToDistricts("77001");
  assert.equal(r.zip, "77001");
  assert.equal(r.status, "single_candidate");
  assert.equal(r.resolvedVia, "zip_zcta_crosswalk");
  assert.equal(r.zcta, "77002");
  assert.equal(r.dominant?.ncesId, HOUSTON_ISD);
  assert.deepEqual(r.crosswalk, { zipType: "po_box", verification: "hand_seed_pending_federal_crosswalk" });
});

test("the crosswalk seed is labelled honestly and never lists a ZIP that is its own ZCTA", () => {
  const xw = getZipZctaCrosswalk();
  assert.ok(xw);
  assert.equal(xw!.coverage, "hand_seed");
  const raw = JSON.parse(readFileSync(join(dbDataDir(), "zip-zcta-crosswalk.json"), "utf8")) as {
    source: string;
    rows: Array<{ zip: string; zcta: string; verification: string }>;
  };
  assert.match(raw.source, /HAND SEED, NOT A FEDERAL IMPORT/);
  const overlaps = JSON.parse(
    gunzipSync(readFileSync(join(dbDataDir(), "nces-directory.json.gz"))).toString("utf8"),
  ) as { zipOverlaps: Array<[string, string, number]> };
  const zctas = new Set(overlaps.zipOverlaps.map(([zip]) => zip));
  for (const row of raw.rows) {
    assert.equal(zctas.has(row.zip), false, `${row.zip} is a ZCTA and must resolve directly`);
    assert.equal(zctas.has(row.zcta), true, `${row.zcta} must be a ZCTA in EDGE GRF24`);
    assert.equal(row.verification, "hand_seed_pending_federal_crosswalk");
  }
});

test("a ZIP spanning districts returns every ranked candidate and never picks", async () => {
  // 77036: Houston ISD 0.5944 + Alief ISD 0.4056 of the ZCTA's land area.
  const r = await resolveZipToDistricts("77036");
  assert.equal(r.status, "multiple_candidates");
  assert.deepEqual(
    r.candidates.map((c) => c.ncesId),
    [HOUSTON_ISD, ALIEF_ISD],
  );
  for (let i = 1; i < r.candidates.length; i++) {
    assert.ok(r.candidates[i - 1]!.weight >= r.candidates[i]!.weight, "ranked by weight");
  }

  // The learner-creation lookup writes the state, never a guessed district.
  const looked = await lookupCurriculumByZipAsync("77036");
  assert.ok(looked);
  assert.equal(looked!.state, "TX");
  assert.equal(looked!.districtId, undefined);
  assert.equal(looked!.curriculumAlignment.districtId, undefined);
  assert.equal(looked!.curriculumAlignment.source, "nces_zip_multiple_candidates");
  assert.equal(looked!.zipResolutionStatus, "multiple_candidates");
  assert.deepEqual(
    looked!.districtCandidates?.map((c) => c.districtId),
    [HOUSTON_ISD, ALIEF_ISD],
  );
});

test("a single-district ZIP (incl. a crosswalked PO box) still yields its LEAID at creation", async () => {
  for (const zip of ["77002", "77001"]) {
    const looked = await lookupCurriculumByZipAsync(zip);
    assert.equal(looked?.districtId, HOUSTON_ISD, zip);
    assert.equal(looked?.curriculumAlignment.source, "nces_zip_district", zip);
  }
});

test("the 3-digit prefix fallback names the state only — no legacy district guess", () => {
  const r = lookupCurriculumByZip("77210");
  assert.ok(r);
  assert.equal(r!.state, "TX");
  assert.equal(r!.districtId, undefined);
  assert.equal(r!.curriculumAlignment.source, "state_match");
});

test("static id HISD and catalogue slug tx-houston-isd both canonicalize to 4823640", async () => {
  const hisd = canonicalizeDistrictIdSync("HISD");
  assert.equal(hisd?.canonicalNcesId, HOUSTON_ISD);
  assert.equal(hisd?.kind, "legacy_static");
  const slug = canonicalizeDistrictIdSync("tx-houston-isd");
  assert.equal(slug?.canonicalNcesId, HOUSTON_ISD);
  assert.equal(slug?.kind, "catalogue_slug");
  const leaid = canonicalizeDistrictIdSync(HOUSTON_ISD);
  assert.equal(leaid?.canonicalNcesId, HOUSTON_ISD);
  assert.equal(leaid?.kind, "nces");
  // Async path without a DB handle uses the same bundled artifact.
  assert.equal((await canonicalizeDistrictId("HISD"))?.canonicalNcesId, HOUSTON_ISD);
  // Unknown ids are never mapped by guesswork; a bare 7-digit id is canonical.
  assert.equal(canonicalizeDistrictIdSync("houston"), null);
  assert.equal(canonicalizeDistrictIdSync("9999999")?.via, "leaid_shape");
  assert.equal(canonicalizeDistrictIdSync(""), null);
});

test("every legacy static id and every top-district slug has a canonical alias", () => {
  const aliases = getBundledDistrictIdAliases();
  assert.ok(aliases);
  for (const id of LEGACY_STATIC_DISTRICT_IDS) {
    const row = aliases!.get(id);
    assert.ok(row, `legacy id ${id} has no alias`);
    assert.equal(row!.kind, "legacy_static");
    assert.match(row!.canonicalNcesId, /^\d{7}$/);
  }
  const require = createRequire(import.meta.url);
  const top = JSON.parse(
    readFileSync(
      join(dirname(require.resolve("@aivo/db/package.json")), "..", "content-pack", "data", "sources", "nces", "top-districts.json"),
      "utf8",
    ),
  ) as { districts: Array<{ id: string; leaid: string }> };
  for (const d of top.districts) {
    assert.equal(aliases!.get(d.id)?.canonicalNcesId, d.leaid, d.id);
  }
});
