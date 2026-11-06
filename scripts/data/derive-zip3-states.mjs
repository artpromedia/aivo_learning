#!/usr/bin/env node
// scripts/data/derive-zip3-states.mjs
//
// Derives packages/grade-placement/src/data/us-zip3-states.ts (3-digit ZIP
// prefix to state) from the US Census Bureau's 2020 ZCTA-to-county
// relationship file. Public domain source; the raw national file is NOT
// committed. See docs/onboarding/grade-cutoff-sources.md.
//
// Rule:
//   - A county GEOID's first two digits are the state FIPS code; FIPS maps to
//     the USPS code through the Census state reference file, giving `US-XX`.
//   - Each ZCTA gets one state: the state holding the largest share of its
//     land area (AREALAND_PART); ties go to the larger water area, then the
//     lower USPS code. ZCTAs split across states are listed in the output.
//   - A prefix whose ZCTAs are all assigned to one state goes into
//     US_ZIP3_TO_STATE. A prefix whose ZCTAs are assigned to more than one
//     state goes into US_ZIP3_MULTI_STATE with every one of its ZCTAs, so a
//     listed 5-digit code resolves and an unlisted one stays at country level.
//
// The output depends only on the two input files and --retrieved, and is
// written with sorted keys, so re-running on the same inputs gives the same
// file byte for byte.
//
// Usage:
//   node scripts/data/derive-zip3-states.mjs --retrieved 2026-11-05
//   node scripts/data/derive-zip3-states.mjs --input <zcta-county.txt> --states <state.txt> --retrieved 2026-11-05
//   Flags: --out <path> (default: the package data file), --check (exit 1 if
//   the file on disk differs from the derived output; writes nothing).
import { createHash } from "node:crypto";
import { createReadStream, createWriteStream, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";

export const ZCTA_COUNTY_URL =
  "https://www2.census.gov/geo/docs/maps-data/data/rel2020/zcta520/tab20_zcta520_county20_natl.txt";
export const STATE_REFERENCE_URL = "https://www2.census.gov/geo/docs/reference/state.txt";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const DEFAULT_OUT = join(REPO_ROOT, "packages/grade-placement/src/data/us-zip3-states.ts");

function parseArgs(argv) {
  const args = { input: null, states: null, retrieved: null, out: DEFAULT_OUT, check: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--check") args.check = true;
    else if (a === "--input" || a === "--states" || a === "--retrieved" || a === "--out") {
      const v = argv[++i];
      if (!v) throw new Error(`${a} needs a value`);
      args[a.slice(2)] = v;
    } else throw new Error(`unknown argument: ${a}`);
  }
  if (!args.retrieved) args.retrieved = new Date().toISOString().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(args.retrieved)) throw new Error("--retrieved must be YYYY-MM-DD");
  return args;
}

async function download(url, dest) {
  const res = await fetch(url);
  if (!res.ok || !res.body) throw new Error(`download failed: ${url} -> HTTP ${res.status}`);
  await pipeline(Readable.fromWeb(res.body), createWriteStream(dest));
}

async function sha256File(path) {
  const hash = createHash("sha256");
  await pipeline(createReadStream(path), hash);
  return hash.digest("hex");
}

/** FIPS state code -> USPS code, from the Census state reference file. */
export function parseStateReference(text) {
  const lines = text.replace(/^﻿/, "").split(/\r?\n/).filter(Boolean);
  const header = lines[0].split("|");
  const iFips = header.indexOf("STATE");
  const iUsps = header.indexOf("STUSAB");
  if (iFips < 0 || iUsps < 0) throw new Error("state reference: missing STATE/STUSAB columns");
  const map = new Map();
  for (const line of lines.slice(1)) {
    const cols = line.split("|");
    map.set(cols[iFips], cols[iUsps]);
  }
  return map;
}

/** Streams the relationship file line by line: zcta -> state -> { land, water }. */
async function readZctaParts(path, fipsToUsps) {
  const rl = createInterface({ input: createReadStream(path, { encoding: "utf8" }), crlfDelay: Infinity });
  let header = null;
  let rows = 0;
  let zctaRows = 0;
  const parts = new Map();
  for await (const raw of rl) {
    const line = raw.replace(/^﻿/, "");
    if (!line) continue;
    const cols = line.split("|");
    if (!header) {
      header = Object.fromEntries(cols.map((c, i) => [c, i]));
      for (const c of ["GEOID_ZCTA5_20", "GEOID_COUNTY_20", "AREALAND_PART", "AREAWATER_PART"]) {
        if (!(c in header)) throw new Error(`relationship file: missing column ${c}`);
      }
      continue;
    }
    rows++;
    const zcta = cols[header.GEOID_ZCTA5_20];
    if (!zcta) continue; // county area outside every ZCTA
    if (!/^\d{5}$/.test(zcta)) throw new Error(`relationship file: bad ZCTA ${zcta}`);
    zctaRows++;
    const fips = cols[header.GEOID_COUNTY_20].slice(0, 2);
    const usps = fipsToUsps.get(fips);
    if (!usps) throw new Error(`relationship file: unknown state FIPS ${fips}`);
    const state = `US-${usps}`;
    const land = Number(cols[header.AREALAND_PART]);
    const water = Number(cols[header.AREAWATER_PART]);
    if (!Number.isFinite(land) || !Number.isFinite(water)) throw new Error(`relationship file: bad area for ${zcta}`);
    let byState = parts.get(zcta);
    if (!byState) parts.set(zcta, (byState = new Map()));
    const acc = byState.get(state) ?? { land: 0, water: 0 };
    acc.land += land;
    acc.water += water;
    byState.set(state, acc);
  }
  return { parts, rows, zctaRows };
}

/** Assigns each ZCTA a state and groups ZCTAs by 3-digit prefix. */
export function derive(parts) {
  const assigned = new Map();
  const splits = [];
  for (const [zcta, byState] of parts) {
    const ranked = [...byState.entries()].sort(
      ([sa, a], [sb, b]) => b.land - a.land || b.water - a.water || (sa < sb ? -1 : sa > sb ? 1 : 0),
    );
    assigned.set(zcta, ranked[0][0]);
    if (ranked.length > 1) {
      const totalLand = ranked.reduce((n, [, v]) => n + v.land, 0);
      splits.push({
        zcta,
        states: ranked.map(([state, v]) => ({ state, landShare: totalLand > 0 ? v.land / totalLand : 0 })),
      });
    }
  }
  const byPrefix = new Map();
  for (const [zcta, state] of assigned) {
    const prefix = zcta.slice(0, 3);
    let m = byPrefix.get(prefix);
    if (!m) byPrefix.set(prefix, (m = new Map()));
    m.set(zcta, state);
  }
  // Sorted [key, value] pairs, not objects: JS objects put integer-like keys
  // ("422") before others ("035"), which would scramble the written order.
  const single = [];
  const multi = [];
  for (const prefix of [...byPrefix.keys()].sort()) {
    const zctas = byPrefix.get(prefix);
    const states = new Set(zctas.values());
    if (states.size === 1) single.push([prefix, [...states][0]]);
    else multi.push([prefix, [...zctas.keys()].sort().map((z) => [z, zctas.get(z)])]);
  }
  splits.sort((a, b) => (a.zcta < b.zcta ? -1 : 1));
  return { single, multi, splits, zctaCount: assigned.size };
}

const pct = (x) => `${(x * 100).toFixed(1)}%`;

export function render({ single, multi, splits, zctaCount }, meta) {
  const out = [];
  out.push("/**");
  out.push(" * US 3-digit ZIP prefix to state (ISO 3166-2), derived from the US Census");
  out.push(" * Bureau's 2020 ZCTA relationship files (public domain). GENERATED by");
  out.push(" * scripts/data/derive-zip3-states.mjs; do not edit by hand. Sources, rules");
  out.push(" * and refresh steps: docs/onboarding/grade-cutoff-sources.md.");
  out.push(" *");
  out.push(` * Source: ${ZCTA_COUNTY_URL}`);
  out.push(` *   sha256 ${meta.inputSha256}, ${meta.rows} rows (${meta.zctaRows} with a ZCTA), ${zctaCount} ZCTAs`);
  out.push(` * FIPS to USPS: ${STATE_REFERENCE_URL}`);
  out.push(` *   sha256 ${meta.statesSha256}`);
  out.push(` * Retrieved: ${meta.retrieved}`);
  out.push(" *");
  out.push(" * ZCTAs (ZIP Code Tabulation Areas) approximate USPS ZIP codes: a ZIP with no");
  out.push(" * ZCTA (PO-box-only, unique or military ZIPs) falls back to its prefix, and a");
  out.push(" * prefix with no ZCTA at all resolves to country level (\"US\").");
  out.push(" *");
  out.push(` * ${single.length} prefixes fall in one state; ${multi.length} span states and list every ZCTA.`);
  out.push(` * ${splits.length} ZCTAs are themselves split across states; each is assigned to the`);
  out.push(" * state with the largest land-area share (AREALAND_PART):");
  for (const s of splits) {
    out.push(` *   ${s.zcta}: ${s.states.map((x) => `${x.state} ${pct(x.landShare)}`).join(", ")}`);
  }
  out.push(" */");
  out.push(`export const US_ZIP3_TABLE_VERSION = "zip3/census-2020-zcta-${meta.retrieved}";`);
  out.push("");
  out.push('/** prefix -> state code, e.g. "900" -> "US-CA". */');
  out.push("export const US_ZIP3_TO_STATE: Readonly<Record<string, string>> = {");
  const singleEntries = single.map(([p, s]) => `"${p}": "${s}"`);
  for (let i = 0; i < singleEntries.length; i += 6) out.push(`  ${singleEntries.slice(i, i + 6).join(", ")},`);
  out.push("};");
  out.push("");
  out.push("/** Prefixes whose ZCTAs fall in more than one state: the 5-digit exceptions decide, else ambiguous. */");
  out.push("export const US_ZIP3_MULTI_STATE: Readonly<Record<string, Readonly<Record<string, string>>>> = {");
  for (const [prefix, entry] of multi) {
    out.push(`  "${prefix}": {`);
    const items = entry.map(([z, s]) => `"${z}": "${s}"`);
    for (let i = 0; i < items.length; i += 6) out.push(`    ${items.slice(i, i + 6).join(", ")},`);
    out.push("  },");
  }
  out.push("};");
  out.push("");
  return out.join("\n");
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  let tmp = null;
  try {
    let input = args.input;
    let states = args.states;
    if (!input || !states) tmp = mkdtempSync(join(tmpdir(), "zip3-"));
    if (!input) {
      input = join(tmp, "tab20_zcta520_county20_natl.txt");
      process.stderr.write(`downloading ${ZCTA_COUNTY_URL}\n`);
      await download(ZCTA_COUNTY_URL, input);
    }
    if (!states) {
      states = join(tmp, "state.txt");
      process.stderr.write(`downloading ${STATE_REFERENCE_URL}\n`);
      await download(STATE_REFERENCE_URL, states);
    }
    const fipsToUsps = parseStateReference(readFileSync(states, "utf8"));
    const { parts, rows, zctaRows } = await readZctaParts(input, fipsToUsps);
    const derived = derive(parts);
    const text = render(derived, {
      retrieved: args.retrieved,
      rows,
      zctaRows,
      inputSha256: await sha256File(input),
      statesSha256: await sha256File(states),
    });
    const summary = `${derived.zctaCount} ZCTAs; ${derived.single.length} single-state prefixes; ${derived.multi.length} multi-state prefixes; ${derived.splits.length} split ZCTAs`;
    if (args.check) {
      let current = "";
      try {
        current = readFileSync(args.out, "utf8");
      } catch {
        // missing file counts as a difference
      }
      if (current !== text) {
        process.stderr.write(`${args.out} differs from the derived output (${summary})\n`);
        process.exitCode = 1;
      } else process.stdout.write(`up to date: ${summary}\n`);
      return;
    }
    writeFileSync(args.out, text);
    process.stdout.write(`wrote ${args.out}: ${summary}\n`);
  } finally {
    if (tmp) rmSync(tmp, { recursive: true, force: true });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    process.stderr.write(`${err.stack ?? err}\n`);
    process.exit(1);
  });
}
