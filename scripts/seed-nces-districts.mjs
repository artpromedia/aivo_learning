#!/usr/bin/env node
// scripts/seed-nces-districts.mjs
//
// Seed the public NCES district directory (`nces_districts`) + ZIP overlap
// table (`zip_nces_district`) that back GEN-ED affiliation resolution
// (services/identity-svc zip-district-resolver). The schema comment in
// packages/db/src/schema/districts.ts has referenced this script since 0038;
// it now exists.
//
// Sources (in order):
//   1. Bootstrap (default, no flags): packages/content-pack/data/sources/
//      nces/top-districts.json — real NCES CCD LEA ids + a primary ZIP per
//      district (fetched from the Urban Institute Education Data API). Small
//      but real; enough for dev/CI and the largest US districts.
//   2. Full import: --lea-file <csv> --zip-file <csv>
//      * lea-file: NCES CCD LEA directory CSV (columns: LEAID, LEA_NAME,
//        LSTATE, CNTY, LCITY, LEA_TYPE) — https://nces.ed.gov/ccd/files.asp
//      * zip-file: NCES EDGE ZCTA↔LEA population-weighted overlap CSV
//        (columns: ZCTA, LEAID, WEIGHT) — https://nces.ed.gov/programs/edge/
//      Downloading those files needs no credentials but is an operator step;
//      this script never fetches the network itself (deterministic seeding).
//
// Idempotent: upserts on primary keys; re-running with the same inputs is a
// no-op. The `dominant` flag is recomputed per ZIP after load.
//
// Usage:
//   DATABASE_URL=postgres://… node scripts/seed-nces-districts.mjs
//   DATABASE_URL=… node scripts/seed-nces-districts.mjs --lea-file lea.csv --zip-file edge.csv
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(fileURLToPath(import.meta.url), "..", "..");
const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : null;
};

const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
  console.error("seed-nces-districts: DATABASE_URL is required.");
  process.exit(1);
}

// Resolve the driver from @aivo/db's dependency tree (this script lives at
// the repo root, which deliberately has no direct DB dependency).
const { createRequire } = await import("node:module");
const dbRequire = createRequire(join(ROOT, "packages/db/package.json"));
const postgres = dbRequire("postgres");
const sql = postgres(DATABASE_URL, { max: 4, onnotice: () => {} });

function parseCsv(text) {
  // Minimal CSV: handles quoted fields with commas; good enough for the
  // federal exports (no embedded newlines in these columns).
  const rows = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const cells = [];
    let cur = "";
    let q = false;
    for (const ch of line) {
      if (ch === '"') q = !q;
      else if (ch === "," && !q) {
        cells.push(cur);
        cur = "";
      } else cur += ch;
    }
    cells.push(cur);
    rows.push(cells.map((c) => c.trim()));
  }
  return rows;
}

async function upsertDistrict(d) {
  await sql`
    INSERT INTO nces_districts (nces_id, name, state, county_fips, lea_type, city)
    VALUES (${d.ncesId}, ${d.name}, ${d.state}, ${d.countyFips ?? null}, ${d.leaType ?? null}, ${d.city ?? null})
    ON CONFLICT (nces_id) DO UPDATE
      SET name = EXCLUDED.name, state = EXCLUDED.state,
          county_fips = COALESCE(EXCLUDED.county_fips, nces_districts.county_fips),
          lea_type = COALESCE(EXCLUDED.lea_type, nces_districts.lea_type),
          city = COALESCE(EXCLUDED.city, nces_districts.city),
          updated_at = now()`;
}

async function upsertZip(zip, ncesId, weight) {
  await sql`
    INSERT INTO zip_nces_district (zip, nces_id, weight, dominant)
    VALUES (${zip}, ${ncesId}, ${weight}, false)
    ON CONFLICT DO NOTHING`;
  await sql`
    UPDATE zip_nces_district SET weight = ${weight}
    WHERE zip = ${zip} AND nces_id = ${ncesId} AND weight < ${weight}`;
}

let districts = 0;
let zips = 0;

const leaFile = flag("--lea-file");
const zipFile = flag("--zip-file");

if (leaFile && zipFile) {
  const lea = parseCsv(readFileSync(leaFile, "utf8"));
  const head = lea[0].map((h) => h.toUpperCase());
  const col = (n) => head.indexOf(n);
  const [iId, iName, iState, iCnty, iCity, iType] = [
    col("LEAID"),
    col("LEA_NAME"),
    col("LSTATE"),
    col("CNTY"),
    col("LCITY"),
    col("LEA_TYPE"),
  ];
  if (iId < 0 || iName < 0 || iState < 0) {
    console.error("lea-file: expected LEAID, LEA_NAME, LSTATE columns.");
    process.exit(1);
  }
  for (const row of lea.slice(1)) {
    const ncesId = row[iId];
    if (!/^\d{7}$/.test(ncesId ?? "")) continue;
    await upsertDistrict({
      ncesId,
      name: row[iName]?.slice(0, 255) || ncesId,
      state: (row[iState] || "").slice(0, 2).toUpperCase(),
      countyFips: iCnty >= 0 ? row[iCnty]?.slice(0, 5) || null : null,
      city: iCity >= 0 ? row[iCity]?.slice(0, 100) || null : null,
      leaType: iType >= 0 ? row[iType]?.slice(0, 8) || null : null,
    });
    districts++;
  }
  const zcta = parseCsv(readFileSync(zipFile, "utf8"));
  const zhead = zcta[0].map((h) => h.toUpperCase());
  const [zZip, zLea, zW] = [zhead.indexOf("ZCTA"), zhead.indexOf("LEAID"), zhead.indexOf("WEIGHT")];
  if (zZip < 0 || zLea < 0) {
    console.error("zip-file: expected ZCTA, LEAID (and optionally WEIGHT) columns.");
    process.exit(1);
  }
  for (const row of zcta.slice(1)) {
    const zip = (row[zZip] || "").padStart(5, "0").slice(0, 5);
    const ncesId = row[zLea];
    if (!/^\d{5}$/.test(zip) || !/^\d{7}$/.test(ncesId ?? "")) continue;
    const weight = zW >= 0 ? Math.max(0, Math.min(1, Number(row[zW]) || 0)) : 0;
    await upsertZip(zip, ncesId, weight);
    zips++;
  }
} else {
  // Bootstrap from the in-repo real-data snapshot.
  const src = JSON.parse(
    readFileSync(
      join(ROOT, "packages/content-pack/data/sources/nces/top-districts.json"),
      "utf8",
    ),
  );
  for (const d of src.districts ?? []) {
    if (!/^\d{7}$/.test(d.leaid ?? "")) continue;
    await upsertDistrict({
      ncesId: d.leaid,
      name: d.name,
      state: d.state,
      city: d.city ?? null,
      leaType: "1",
    });
    districts++;
    for (const zip of d.zipCodes ?? []) {
      if (!/^\d{5}$/.test(zip)) continue;
      // A single primary ZIP per district in the bootstrap: strong signal.
      await upsertZip(zip, d.leaid, 0.9);
      zips++;
    }
  }
}

// Recompute the dominant flag: highest weight per ZIP wins.
await sql`
  UPDATE zip_nces_district z SET dominant = (z.weight = m.max_w AND z.weight > 0)
  FROM (SELECT zip, MAX(weight) AS max_w FROM zip_nces_district GROUP BY zip) m
  WHERE z.zip = m.zip`;

console.log(`seed-nces-districts: upserted ${districts} districts, ${zips} zip overlaps.`);
await sql.end();
