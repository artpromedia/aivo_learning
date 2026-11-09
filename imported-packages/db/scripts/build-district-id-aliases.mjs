#!/usr/bin/env node
/**
 * build-district-id-aliases.mjs (BX10 phase 1 — one district id)
 * ---------------------------------------------------------------------------
 * AIVO has carried three district-id families in `learners.district_id` and
 * `curriculum_assignments.scope_id` (DISTRICT scope):
 *
 *   1. NCES LEAID          "4823640"          (affiliation confirm, NCES resolver)
 *   2. legacy static ids   "HISD", "NYC-DOE"  (identity-svc curriculum-lookup.ts
 *                                              warm-start prefix map)
 *   3. catalogue slugs     "tx-houston-isd"   (curriculum-svc catalogue)
 *
 * The NCES LEAID is the canonical key. This script derives every
 * alias → LEAID pair FROM DATA ALREADY IN THE REPO — it never guesses:
 *
 *   * catalogue_slug: the `id`↔`leaid` pairs carried by
 *     packages/content-pack/data/sources/nces/top-districts.json (NCES CCD 2022
 *     via the Urban Institute Education Data API), plus hand-catalogue slugs in
 *     packages/content-pack/data/us-ccss/catalogue.json whose own `zipCodes`
 *     ALL overlap exactly one and the same LEA (state-matched) in the bundled
 *     EDGE GRF24 overlap table (packages/db/data/nces/nces-directory.json.gz).
 *   * legacy_static: the LEGACY_STATIC table below. Each row names the bundled
 *     NCES CCD 2023-24 directory entry it was matched to (exact LEAID, name and
 *     state are re-verified against the directory on every run).
 *   * nces: one self row per canonical LEAID that has at least one alias, so
 *     a reader can tell "a known canonical id" from "an alias" in one lookup.
 *
 * Every canonical LEAID must exist in the bundled directory with the state
 * the alias claims, or the build fails.
 *
 * Outputs:
 *   packages/db/data/nces/district-id-aliases.json — the bundled artifact the
 *     identity-svc canonicalizer reads when the DB table is unavailable.
 *   The `-- BEGIN GENERATED district_id_aliases` block of
 *     packages/db/drizzle/0349_bx10_district_id_aliases.sql — the migration
 *     seeds the `district_id_aliases` table from exactly the same rows.
 *   The `-- BEGIN GENERATED legacy_static_zip_evidence` block of the same
 *     migration — every (ZIP, LEAID) pair, for the LEAIDs the legacy_static
 *     ids map to, where the ZIP overlaps that LEA in EDGE GRF24 (weight > 0),
 *     directly as a ZCTA or through the ZIP→ZCTA crosswalk
 *     (data/nces/zip-zcta-crosswalk.json). The backfill promotes a learner's
 *     legacy_static id to its LEAID ONLY when the learner's own ZIP is in this
 *     set for that LEAID: the legacy ids were 3-digit-prefix guesses, never
 *     verified district facts.
 *
 * Usage:
 *   node packages/db/scripts/build-district-id-aliases.mjs           # write
 *   node packages/db/scripts/build-district-id-aliases.mjs --check   # fail on drift
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";

const HERE = dirname(fileURLToPath(import.meta.url));
const DB_ROOT = join(HERE, "..");
const REPO_ROOT = join(DB_ROOT, "..", "..");
const NCES_DIRECTORY = join(DB_ROOT, "data", "nces", "nces-directory.json.gz");
const TOP_DISTRICTS = join(REPO_ROOT, "packages", "content-pack", "data", "sources", "nces", "top-districts.json");
const HAND_CATALOGUE = join(REPO_ROOT, "packages", "content-pack", "data", "us-ccss", "catalogue.json");
const ZIP_ZCTA_CROSSWALK = join(DB_ROOT, "data", "nces", "zip-zcta-crosswalk.json");
const OUT_JSON = join(DB_ROOT, "data", "nces", "district-id-aliases.json");
const MIGRATION = join(DB_ROOT, "drizzle", "0349_bx10_district_id_aliases.sql");

const BEGIN = "-- BEGIN GENERATED district_id_aliases (packages/db/scripts/build-district-id-aliases.mjs)";
const END = "-- END GENERATED district_id_aliases";
const EVIDENCE_BEGIN = "-- BEGIN GENERATED legacy_static_zip_evidence (packages/db/scripts/build-district-id-aliases.mjs)";
const EVIDENCE_END = "-- END GENERATED legacy_static_zip_evidence";

/**
 * identity-svc curriculum-lookup.ts legacy MAJOR_DISTRICTS ids → LEAID.
 * `directoryName` is the bundled CCD 2023-24 name the LEAID was matched to;
 * the build re-checks it. `evidence` says how the match was made.
 */
const LEGACY_STATIC = [
  { alias: "HISD", leaid: "4823640", state: "TX", directoryName: "HOUSTON ISD", evidence: "top-districts.json tx-houston-isd leaid + CCD name" },
  { alias: "LAUSD", leaid: "0622710", state: "CA", directoryName: "Los Angeles Unified", evidence: "top-districts.json ca-los-angeles-unified leaid + CCD name" },
  { alias: "CPS", leaid: "1709930", state: "IL", directoryName: "Chicago Public Schools Dist 299", evidence: "top-districts.json il-city-of-chicago-sd-299 leaid + CCD name" },
  { alias: "MDCPS", leaid: "1200390", state: "FL", directoryName: "MIAMI-DADE", evidence: "top-districts.json fl-miami-dade leaid + CCD name" },
  { alias: "DISD", leaid: "4816230", state: "TX", directoryName: "DALLAS ISD", evidence: "top-districts.json tx-dallas-isd leaid + CCD name" },
  { alias: "SDP", leaid: "4218990", state: "PA", directoryName: "Philadelphia City SD", evidence: "top-districts.json pa-philadelphia-city-sd leaid + CCD name" },
  { alias: "SDUSD", leaid: "0634320", state: "CA", directoryName: "San Diego Unified", evidence: "top-districts.json ca-san-diego-unified leaid + CCD name" },
  { alias: "FWISD", leaid: "4819700", state: "TX", directoryName: "FORT WORTH ISD", evidence: "top-districts.json tx-fort-worth-isd leaid + CCD name" },
  { alias: "SAISD", leaid: "4838730", state: "TX", directoryName: "SAN ANTONIO ISD", evidence: "CCD 2023-24 directory: the only TX LEA named SAN ANTONIO ISD" },
  { alias: "PUHSD", leaid: "0406330", state: "AZ", directoryName: "Phoenix Union High School District (4286)", evidence: "CCD 2023-24 directory: the only AZ LEA named Phoenix Union High School District" },
  { alias: "MPS-MN", leaid: "2721240", state: "MN", directoryName: "Minneapolis Public School District", evidence: "CCD 2023-24 directory: the only regular MN LEA named Minneapolis Public School District" },
  { alias: "SPPS-MN", leaid: "2733840", state: "MN", directoryName: "Saint Paul Public Schools", evidence: "CCD 2023-24 directory: the only MN LEA named Saint Paul Public Schools" },
  {
    alias: "NYC-DOE",
    leaid: "3620580",
    state: "NY",
    directoryName: "NYC CHANCELLOR'S OFFICE",
    evidence: "CCD 2023-24 supervisory LEA (lea_type 3) over the 32 geographic districts; EDGE GRF24 assigns NYC ZCTAs (e.g. 10001, 10007) to it",
  },
];

function loadDirectory() {
  const raw = JSON.parse(gunzipSync(readFileSync(NCES_DIRECTORY)).toString("utf8"));
  const overlaps = new Map();
  for (const [zip, leaid, weight] of raw.zipOverlaps) {
    if (!overlaps.has(zip)) overlaps.set(zip, []);
    overlaps.get(zip).push({ leaid, weight });
  }
  return { districts: raw.districts, overlaps };
}

function fail(msg) {
  console.error(`[district-id-aliases] FAIL — ${msg}`);
  process.exit(1);
}

export function buildAliases() {
  const dir = loadDirectory();
  const rows = new Map();
  const add = (row) => {
    const d = dir.districts[row.canonicalNcesId];
    if (!d) fail(`${row.alias}: LEAID ${row.canonicalNcesId} is not in the bundled NCES directory`);
    if (row.state && d.s !== row.state) fail(`${row.alias}: LEAID ${row.canonicalNcesId} is in ${d.s}, alias claims ${row.state}`);
    const prior = rows.get(row.alias);
    if (prior && prior.canonicalNcesId !== row.canonicalNcesId) {
      fail(`${row.alias}: conflicting LEAIDs ${prior.canonicalNcesId} vs ${row.canonicalNcesId}`);
    }
    if (!prior) rows.set(row.alias, { alias: row.alias, canonicalNcesId: row.canonicalNcesId, kind: row.kind, source: row.source });
  };

  const top = JSON.parse(readFileSync(TOP_DISTRICTS, "utf8"));
  for (const t of top.districts) {
    if (!/^\d{7}$/.test(String(t.leaid))) fail(`top-districts ${t.id}: malformed leaid ${t.leaid}`);
    add({ alias: t.id, canonicalNcesId: t.leaid, state: t.state, kind: "catalogue_slug", source: "content-pack/sources/nces/top-districts.json" });
  }

  const unmapped = [];
  const hand = JSON.parse(readFileSync(HAND_CATALOGUE, "utf8"));
  for (const d of hand.districts ?? []) {
    if (rows.has(d.id)) continue;
    // The LEA(s) overlapping EVERY one of the catalogue district's own ZIPs
    // (EDGE GRF24, weight > 0, same state). Exactly one → that is the
    // district; zero or several → unmapped (never guessed).
    const zips = d.zipCodes ?? [];
    let common = null;
    for (const z of zips) {
      const here = new Set(
        (dir.overlaps.get(z) ?? [])
          .filter((o) => o.weight > 0 && dir.districts[o.leaid]?.s === d.state)
          .map((o) => o.leaid),
      );
      common = common === null ? here : new Set([...common].filter((l) => here.has(l)));
    }
    if (!common || common.size !== 1) {
      unmapped.push({
        alias: d.id,
        kind: "catalogue_slug",
        reason: "no single LEA overlaps every catalogue zipCode in EDGE GRF24",
      });
      continue;
    }
    const [leaid] = [...common];
    add({
      alias: d.id,
      canonicalNcesId: leaid,
      state: d.state,
      kind: "catalogue_slug",
      source: `content-pack/us-ccss/catalogue.json: the one LEA overlapping all ${zips.length} catalogue zipCodes (EDGE GRF24)`,
    });
  }

  for (const l of LEGACY_STATIC) {
    const d = dir.districts[l.leaid];
    if (!d || d.n !== l.directoryName) {
      fail(`${l.alias}: bundled directory name for ${l.leaid} is ${d ? JSON.stringify(d.n) : "absent"}, expected ${JSON.stringify(l.directoryName)}`);
    }
    add({ alias: l.alias, canonicalNcesId: l.leaid, state: l.state, kind: "legacy_static", source: `identity-svc MAJOR_DISTRICTS; ${l.evidence}` });
  }

  for (const leaid of new Set([...rows.values()].map((r) => r.canonicalNcesId))) {
    if (!rows.has(leaid)) {
      rows.set(leaid, { alias: leaid, canonicalNcesId: leaid, kind: "nces", source: "NCES CCD 2023-24 LEAID (canonical)" });
    }
  }

  const aliases = [...rows.values()].sort((a, b) => (a.alias < b.alias ? -1 : a.alias > b.alias ? 1 : 0));
  return {
    schema: "aivo.district-id-aliases/v1",
    description:
      "District-id alias -> canonical NCES LEAID. Derived only from in-repo data (top-districts.json slug/leaid pairs, the hand catalogue's ZIPs against EDGE GRF24, and the legacy identity-svc static ids matched to the bundled NCES CCD 2023-24 directory). Generated by packages/db/scripts/build-district-id-aliases.mjs; seeded into district_id_aliases by migration 0349.",
    sources: [
      "packages/content-pack/data/sources/nces/top-districts.json",
      "packages/content-pack/data/us-ccss/catalogue.json",
      "packages/db/data/nces/nces-directory.json.gz",
    ],
    aliases,
    unmapped,
  };
}

/**
 * (ZIP, LEAID) evidence pairs for the legacy_static LEAIDs: each ZCTA that
 * overlaps the LEA with weight > 0, plus each crosswalk ZIP whose containing
 * ZCTA does. Sorted for a stable generated block.
 */
export function legacyZipEvidence() {
  const dir = loadDirectory();
  const leaids = new Set(LEGACY_STATIC.map((l) => l.leaid));
  const pairs = new Set();
  for (const [zcta, list] of dir.overlaps) {
    for (const o of list) if (o.weight > 0 && leaids.has(o.leaid)) pairs.add(`${zcta}|${o.leaid}`);
  }
  const crosswalk = JSON.parse(readFileSync(ZIP_ZCTA_CROSSWALK, "utf8"));
  for (const row of crosswalk.rows ?? []) {
    const zip = String(row.zip ?? "");
    const zcta = String(row.zcta ?? "");
    if (!/^\d{5}$/.test(zip) || !/^\d{5}$/.test(zcta) || zip === zcta) continue;
    for (const o of dir.overlaps.get(zcta) ?? []) {
      if (o.weight > 0 && leaids.has(o.leaid)) pairs.add(`${zip}|${o.leaid}`);
    }
  }
  return [...pairs].sort().map((p) => p.split("|"));
}

export function evidenceBlock(pairs) {
  const lines = [];
  for (let i = 0; i < pairs.length; i += 6) {
    lines.push(
      `    ${pairs
        .slice(i, i + 6)
        .map(([zip, leaid]) => `(${sqlString(zip)}, ${sqlString(leaid)})`)
        .join(", ")}`,
    );
  }
  return [EVIDENCE_BEGIN, "  VALUES", lines.join(",\n"), EVIDENCE_END].join("\n");
}

const sqlString = (s) => `'${String(s).replace(/'/g, "''")}'`;

export function migrationBlock(artifact) {
  const values = artifact.aliases
    .map((a) => `  (${sqlString(a.alias)}, ${sqlString(a.canonicalNcesId)}, ${sqlString(a.kind)}, ${sqlString(a.source)})`)
    .join(",\n");
  return [
    BEGIN,
    `INSERT INTO "district_id_aliases" ("alias", "canonical_nces_id", "kind", "source") VALUES`,
    `${values}`,
    `ON CONFLICT ("alias") DO NOTHING;`,
    END,
  ].join("\n");
}

function main() {
  const check = process.argv.includes("--check");
  const artifact = buildAliases();
  const json = `${JSON.stringify(artifact, null, 2)}\n`;
  const migration = readFileSync(MIGRATION, "utf8");
  const start = migration.indexOf(BEGIN);
  const stop = migration.indexOf(END);
  if (start < 0 || stop < start) fail(`${relative(REPO_ROOT, MIGRATION)} lacks the generated block markers`);
  let nextMigration = migration.slice(0, start) + migrationBlock(artifact) + migration.slice(stop + END.length);
  const evidence = legacyZipEvidence();
  const evStart = nextMigration.indexOf(EVIDENCE_BEGIN);
  const evStop = nextMigration.indexOf(EVIDENCE_END);
  if (evStart < 0 || evStop < evStart) fail(`${relative(REPO_ROOT, MIGRATION)} lacks the legacy_static_zip_evidence block markers`);
  nextMigration =
    nextMigration.slice(0, evStart) + evidenceBlock(evidence) + nextMigration.slice(evStop + EVIDENCE_END.length);

  if (check) {
    let current = "";
    try {
      current = readFileSync(OUT_JSON, "utf8");
    } catch {
      /* missing → drift */
    }
    const drift = [];
    if (current !== json) drift.push(relative(REPO_ROOT, OUT_JSON));
    if (nextMigration !== migration) drift.push(relative(REPO_ROOT, MIGRATION));
    if (drift.length) fail(`generated artifacts are stale: ${drift.join(", ")} (re-run without --check)`);
    console.log(
      `[district-id-aliases] OK — ${artifact.aliases.length} aliases, ${artifact.unmapped.length} unmapped, ${evidence.length} legacy ZIP evidence pairs`,
    );
    return;
  }
  writeFileSync(OUT_JSON, json);
  writeFileSync(MIGRATION, nextMigration);
  console.log(
    `[district-id-aliases] wrote ${artifact.aliases.length} aliases (${artifact.unmapped.length} unmapped), ${evidence.length} legacy ZIP evidence pairs`,
  );
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
