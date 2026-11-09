#!/usr/bin/env node
/**
 * import-zip-zcta-crosswalk.mjs (BX10 phase 1)
 * ---------------------------------------------------------------------------
 * Replaces the hand seed in packages/db/data/nces/zip-zcta-crosswalk.json
 * with the full HRSA UDS Mapper "ZIP Code to ZCTA Crosswalk" (a US federal
 * work, public domain; https://udsmapper.org/zip-code-to-zcta-crosswalk/).
 * The operator downloads the CSV/XLSX-exported-as-CSV; this script never
 * touches the network (deterministic, reviewable import).
 *
 * Expected columns (case-insensitive): ZIP_CODE, PO_NAME, STATE, ZIP_TYPE,
 * ZCTA, and optionally zip_join_type. Only ZIPs that are NOT their own ZCTA
 * are kept — a ZIP that is a ZCTA already resolves directly against EDGE.
 *
 * Usage:
 *   node packages/db/scripts/import-zip-zcta-crosswalk.mjs <crosswalk.csv> [--out <path>]
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const DEFAULT_OUT = join(HERE, "..", "data", "nces", "zip-zcta-crosswalk.json");

export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      field = "";
      if (row.some((f) => f.length > 0)) rows.push(row);
      row = [];
    } else field += ch;
  }
  row.push(field);
  if (row.some((f) => f.length > 0)) rows.push(row);
  return rows;
}

const pad5 = (v) => String(v ?? "").trim().replace(/\D/g, "").padStart(5, "0").slice(-5);

export function crosswalkFromCsv(text, sourceName) {
  const [header, ...body] = parseCsv(text);
  const col = (name) => header.findIndex((h) => h.trim().toLowerCase() === name);
  const iZip = col("zip_code");
  const iZcta = col("zcta");
  if (iZip < 0 || iZcta < 0) throw new Error("crosswalk CSV needs ZIP_CODE and ZCTA columns");
  const iCity = col("po_name");
  const iState = col("state");
  const iType = col("zip_type");
  const out = [];
  for (const r of body) {
    const zip = pad5(r[iZip]);
    const zcta = pad5(r[iZcta]);
    if (!/^\d{5}$/.test(zip) || !/^\d{5}$/.test(zcta) || zip === zcta || zcta === "00000") continue;
    const type = iType >= 0 ? String(r[iType] ?? "").toLowerCase() : "";
    out.push({
      zip,
      zcta,
      zipType: type.includes("post office") ? "po_box" : type.includes("unique") ? "unique" : "non_zcta",
      city: iCity >= 0 ? String(r[iCity] ?? "").trim() || null : null,
      state: iState >= 0 ? String(r[iState] ?? "").trim().toUpperCase() || null : null,
      verification: "federal_crosswalk",
    });
  }
  out.sort((a, b) => (a.zip < b.zip ? -1 : a.zip > b.zip ? 1 : 0));
  return {
    schema: "aivo.zip-zcta-crosswalk/v1",
    description:
      "USPS ZIP Codes that are NOT themselves Census ZCTAs mapped to the ZCTA that contains them (HRSA UDS Mapper ZIP Code to ZCTA Crosswalk).",
    coverage: "federal_crosswalk",
    source: "HRSA UDS Mapper ZIP Code to ZCTA Crosswalk (US federal work, public domain)",
    importedFrom: {
      file: sourceName,
      sha256: createHash("sha256").update(text).digest("hex"),
      rows: out.length,
    },
    rows: out,
  };
}

function main() {
  const args = process.argv.slice(2);
  const input = args.find((a) => !a.startsWith("--"));
  if (!input) {
    console.error("usage: import-zip-zcta-crosswalk.mjs <crosswalk.csv> [--out <path>]");
    process.exit(2);
  }
  const outIdx = args.indexOf("--out");
  const out = outIdx >= 0 ? args[outIdx + 1] : DEFAULT_OUT;
  const artifact = crosswalkFromCsv(readFileSync(input, "utf8"), basename(input));
  writeFileSync(out, `${JSON.stringify(artifact, null, 2)}\n`);
  console.log(`[zip-zcta-crosswalk] wrote ${artifact.rows.length} non-ZCTA ZIPs to ${out}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
