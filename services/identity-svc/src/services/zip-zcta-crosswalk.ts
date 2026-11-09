/**
 * ZIP → ZCTA crosswalk (BX10 phase 1).
 *
 * The NCES district overlap table (EDGE GRF24, in nces-directory.json.gz) is
 * keyed by Census ZCTA5, not by USPS ZIP. PO-box-only and unique ZIPs (77001
 * Houston, 10008 New York) have no ZCTA of their own, so a family typing one
 * used to miss every district. The crosswalk names the ZCTA that contains
 * such a ZIP; the resolver then looks the ZCTA up instead.
 *
 * Data: @aivo/db data/nces/zip-zcta-crosswalk.json. Today it is a small,
 * labelled hand seed (`coverage: "hand_seed"`) — no federal crosswalk is
 * vendored in this repo; packages/db/scripts/import-zip-zcta-crosswalk.mjs
 * replaces it with the HRSA UDS Mapper crosswalk (public domain). Loaded
 * lazily, cached, never throws.
 */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

export interface ZipZctaRow {
  zip: string;
  zcta: string;
  zipType: string;
  city: string | null;
  state: string | null;
  verification: string;
}

export interface ZipZctaCrosswalk {
  coverage: string;
  rows: Map<string, ZipZctaRow>;
}

let cached: ZipZctaCrosswalk | null | undefined;

function artifactPath(): string {
  const require = createRequire(import.meta.url);
  return join(dirname(require.resolve("@aivo/db/package.json")), "data", "nces", "zip-zcta-crosswalk.json");
}

export function getZipZctaCrosswalk(): ZipZctaCrosswalk | null {
  if (cached !== undefined) return cached;
  try {
    const raw = JSON.parse(readFileSync(artifactPath(), "utf8")) as {
      coverage?: string;
      rows?: Array<Partial<ZipZctaRow>>;
    };
    if (!Array.isArray(raw.rows)) {
      cached = null;
      return cached;
    }
    const rows = new Map<string, ZipZctaRow>();
    for (const r of raw.rows) {
      const zip = String(r.zip ?? "");
      const zcta = String(r.zcta ?? "");
      if (!/^\d{5}$/.test(zip) || !/^\d{5}$/.test(zcta) || zip === zcta) continue;
      rows.set(zip, {
        zip,
        zcta,
        zipType: String(r.zipType ?? "non_zcta"),
        city: r.city ?? null,
        state: r.state ?? null,
        verification: String(r.verification ?? "unknown"),
      });
    }
    cached = { coverage: String(raw.coverage ?? "unknown"), rows };
  } catch {
    cached = null;
  }
  return cached;
}

/** The ZCTA containing a non-ZCTA ZIP, or null when the crosswalk has none. */
export function zctaForZip(zip: string): ZipZctaRow | null {
  return getZipZctaCrosswalk()?.rows.get(zip) ?? null;
}

/** Test seam. */
export function __resetZipZctaCrosswalk(): void {
  cached = undefined;
}
