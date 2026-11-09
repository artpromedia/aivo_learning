/**
 * Zip → district resolver (Sprint A — completion plan).
 *
 * Reads from the NCES-seeded `zip_district` + `districts` tables in
 * `@aivo/db`. Returns the dominant district by default and the full
 * disambiguation list when a zip spans multiple districts (real US
 * zips often do — boundaries don't honor postal codes).
 *
 * Fallback order (every helper here follows it):
 *   1. DB tables (`nces_districts` / `zip_nces_district`) — authoritative
 *      whenever they have rows for the query.
 *   2. The bundled NCES dataset shipped inside @aivo/db (the exact artifact
 *      `scripts/seed-nces-districts.mjs` loads into those tables) — covers
 *      environments where the seeding step has not run, DATABASE_URL is
 *      unset, or the DB errors. Same federal data, served from memory.
 * The legacy 21-major-district static map in `curriculum-lookup.ts` remains
 * as the last-resort framework warm-start there; district CANDIDATES now
 * always come from real NCES data (db or bundled), never from the static map.
 *
 * Geocoding fallback (Geocodio) only fires when the DB miss-rate
 * justifies it — see `zip-lookup-fallback.ts`. Never called in the
 * hot path of every keystroke.
 */
import { eq, desc, and, ilike } from "drizzle-orm";
import { createDb, ncesDistricts, zipNcesDistrict, type Database } from "@aivo/db";
import { getBundledNcesDataset } from "./nces-bundled-dataset.js";
import { zctaForZip } from "./zip-zcta-crosswalk.js";

export interface ResolvedDistrict {
  ncesId: string;
  name: string;
  state: string;
  city?: string | null;
  weight: number;
  dominant: boolean;
}

/**
 * Typed outcome of a ZIP lookup (BX10). `multiple_candidates` means the ZIP
 * spans districts: every candidate is returned ranked by EDGE area weight and
 * NOTHING is picked — the family chooses (FX10). `dominant` is kept for
 * legacy callers as "highest-weight overlap", never as a decision.
 */
export type ZipResolutionStatus =
  | "single_candidate"
  | "multiple_candidates"
  | "no_match"
  | "invalid_zip";

export interface ZipDistrictResolution {
  zip: string;
  dominant: ResolvedDistrict | null;
  /** All districts that overlap the zip, descending by weight. Length 0 = no match. */
  alternates: ResolvedDistrict[];
  source: "db" | "bundled" | "miss";
  status: ZipResolutionStatus;
  /** Every overlapping district, ranked by descending weight (dominant first). */
  candidates: ResolvedDistrict[];
  /**
   * How the ZIP reached the district table: `zcta` — the ZIP is its own
   * Census ZCTA; `zip_zcta_crosswalk` — a PO-box/unique ZIP mapped to the
   * ZCTA containing it (zip-zcta-crosswalk.ts). null on a miss.
   */
  resolvedVia: "zcta" | "zip_zcta_crosswalk" | null;
  /** The ZCTA actually looked up (equals `zip` unless the crosswalk was used). */
  zcta: string | null;
  /** Crosswalk row provenance when `resolvedVia === "zip_zcta_crosswalk"`. */
  crosswalk?: { zipType: string; verification: string } | null;
}

function missResolution(zip: string, status: "no_match" | "invalid_zip"): ZipDistrictResolution {
  return {
    zip,
    dominant: null,
    alternates: [],
    source: "miss",
    status,
    candidates: [],
    resolvedVia: null,
    zcta: null,
    crosswalk: null,
  };
}

let _db: Database | null = null;
function getDb(): Database | null {
  if (_db) return _db;
  const url = process.env.DATABASE_URL;
  if (!url) return null;
  _db = createDb(url);
  return _db;
}

export function normalizeZip(input: string | undefined | null): string | null {
  if (!input) return null;
  const clean = String(input).replace(/\D/g, "").slice(0, 5);
  if (clean.length !== 5) return null;
  return clean;
}

/**
 * USPS state/territory codes by full name — parents type "Minnesota" into the
 * free-text State/region field at least as often as "MN", and the NCES tables
 * key strictly on the 2-letter code, so an unnormalized full name used to
 * guarantee zero matches for the city-search path.
 */
const US_STATE_NAME_TO_CODE: Record<string, string> = {
  alabama: "AL", alaska: "AK", arizona: "AZ", arkansas: "AR", california: "CA",
  colorado: "CO", connecticut: "CT", delaware: "DE", florida: "FL", georgia: "GA",
  hawaii: "HI", idaho: "ID", illinois: "IL", indiana: "IN", iowa: "IA",
  kansas: "KS", kentucky: "KY", louisiana: "LA", maine: "ME", maryland: "MD",
  massachusetts: "MA", michigan: "MI", minnesota: "MN", mississippi: "MS",
  missouri: "MO", montana: "MT", nebraska: "NE", nevada: "NV",
  "new hampshire": "NH", "new jersey": "NJ", "new mexico": "NM", "new york": "NY",
  "north carolina": "NC", "north dakota": "ND", ohio: "OH", oklahoma: "OK",
  oregon: "OR", pennsylvania: "PA", "rhode island": "RI", "south carolina": "SC",
  "south dakota": "SD", tennessee: "TN", texas: "TX", utah: "UT", vermont: "VT",
  virginia: "VA", washington: "WA", "west virginia": "WV", wisconsin: "WI",
  wyoming: "WY", "district of columbia": "DC", "american samoa": "AS", guam: "GU",
  "northern mariana islands": "MP", "puerto rico": "PR", "virgin islands": "VI",
  "us virgin islands": "VI", "u.s. virgin islands": "VI",
};

/**
 * Normalize a state filter to a USPS code where possible. Unrecognized
 * longer values pass through untouched — they simply keep matching nothing,
 * exactly as before, rather than silently widening the search to all states.
 */
export function normalizeStateFilter(input: string | undefined): string | undefined {
  const raw = (input ?? "").trim();
  if (!raw) return undefined;
  if (/^[A-Za-z]{2}$/.test(raw)) return raw.toUpperCase();
  return US_STATE_NAME_TO_CODE[raw.toLowerCase().replace(/\s+/g, " ")] ?? raw;
}

/** Rank overlaps and split into the resolver's dominant/alternates shape. */
function toResolution(
  zip: string,
  all: ResolvedDistrict[],
  source: "db" | "bundled",
  zcta: string,
): ZipDistrictResolution {
  const dominant = all.find((d) => d.dominant) ?? all[0]!;
  const alternates = all.filter((d) => d.ncesId !== dominant.ncesId);
  const crosswalkRow = zcta !== zip ? zctaForZip(zip) : null;
  return {
    zip,
    dominant,
    alternates,
    source,
    status: all.length > 1 ? "multiple_candidates" : "single_candidate",
    candidates: [dominant, ...alternates],
    resolvedVia: zcta === zip ? "zcta" : "zip_zcta_crosswalk",
    zcta,
    crosswalk: crosswalkRow
      ? { zipType: crosswalkRow.zipType, verification: crosswalkRow.verification }
      : null,
  };
}

function bundledZipLookup(zip: string): ResolvedDistrict[] {
  const dataset = getBundledNcesDataset();
  if (!dataset) return [];
  const overlaps = dataset.overlapsByZip.get(zip);
  if (!overlaps || overlaps.length === 0) return [];
  const ranked = [...overlaps].sort((a, b) => b.weight - a.weight);
  return ranked.flatMap((o, i) => {
    const d = dataset.districts.get(o.ncesId);
    if (!d) return [];
    return [
      {
        ncesId: d.ncesId,
        name: d.name,
        state: d.state,
        city: d.city,
        weight: o.weight,
        // Mirror the seeder: dominant = highest weight per zip, and only a
        // real (>0) overlap earns the flag.
        dominant: i === 0 && o.weight > 0,
      },
    ];
  });
}

/** DB rows for one ZCTA, or null when the DB is absent/unseeded/erroring. */
async function dbZctaLookup(zcta: string): Promise<ResolvedDistrict[] | null> {
  const db = getDb();
  if (!db) return null;
  try {
    const rows = await db
      .select({
        ncesId: zipNcesDistrict.ncesId,
        weight: zipNcesDistrict.weight,
        dominant: zipNcesDistrict.dominant,
        name: ncesDistricts.name,
        state: ncesDistricts.state,
        city: ncesDistricts.city,
      })
      .from(zipNcesDistrict)
      .innerJoin(ncesDistricts, eq(ncesDistricts.ncesId, zipNcesDistrict.ncesId))
      .where(eq(zipNcesDistrict.zip, zcta))
      .orderBy(desc(zipNcesDistrict.weight));
    if (rows.length === 0) return null;
    return rows.map((r) => ({
      ncesId: r.ncesId,
      name: r.name,
      state: r.state,
      city: r.city,
      weight: r.weight,
      dominant: r.dominant,
    }));
  } catch {
    // Best-effort: never throw out of the resolver. Bundled fallback covers it.
    return null;
  }
}

async function lookupZcta(
  zip: string,
  zcta: string,
): Promise<ZipDistrictResolution | null> {
  const fromDb = await dbZctaLookup(zcta);
  if (fromDb) return toResolution(zip, fromDb, "db", zcta);
  const bundled = bundledZipLookup(zcta);
  if (bundled.length > 0) return toResolution(zip, bundled, "bundled", zcta);
  return null;
}

/**
 * Resolve a 5-digit US zip to its overlapping districts.
 *
 * DB rows win when present; an unseeded/unreachable DB falls back to the
 * bundled NCES dataset so a real zip still resolves. A ZIP that is not a
 * Census ZCTA (PO box / unique ZIP) is retried as the ZCTA the crosswalk
 * says contains it. A ZIP spanning districts returns every candidate, ranked
 * by weight, with status `multiple_candidates` — never a pick. The function
 * never throws — a zip absent from every source is an honest `no_match`.
 */
export async function resolveZipToDistricts(rawZip: string): Promise<ZipDistrictResolution> {
  const zip = normalizeZip(rawZip);
  if (!zip) return missResolution(rawZip, "invalid_zip");

  const direct = await lookupZcta(zip, zip);
  if (direct) return direct;

  const crosswalk = zctaForZip(zip);
  if (crosswalk) {
    const viaZcta = await lookupZcta(zip, crosswalk.zcta);
    if (viaZcta) return viaZcta;
  }
  return missResolution(zip, "no_match");
}

const SEARCH_LIMIT = 25;

/**
 * City + state district search (GEN-ED affiliation resolution). Real
 * families often know "Minneapolis, MN" rather than a ZIP; NCES rows carry
 * the LEA's registered city, so an exact-city (case-insensitive) match
 * within the state is a strong candidate signal, weaker than a ZIP overlap.
 * The state filter accepts full names ("Minnesota") as well as codes.
 * Returns [] on empty/short input or when neither the DB nor the bundled
 * dataset has a match — callers fall through to the honest NO_MATCH path,
 * never a guess.
 */
export async function searchDistrictsByCity(
  city: string,
  state?: string,
): Promise<ResolvedDistrict[]> {
  const c = (city ?? "").trim();
  if (c.length < 2) return [];
  const stateCode = normalizeStateFilter(state);

  const db = getDb();
  if (db) {
    try {
      const filters = stateCode
        ? and(ilike(ncesDistricts.city, c), eq(ncesDistricts.state, stateCode.toUpperCase()))
        : ilike(ncesDistricts.city, c);
      const rows = await db
        .select({
          ncesId: ncesDistricts.ncesId,
          name: ncesDistricts.name,
          state: ncesDistricts.state,
          city: ncesDistricts.city,
        })
        .from(ncesDistricts)
        .where(filters)
        .limit(SEARCH_LIMIT);

      if (rows.length > 0) {
        return rows.map((r) => ({
          ncesId: r.ncesId,
          name: r.name,
          state: r.state,
          city: r.city,
          weight: 0,
          dominant: false,
        }));
      }
    } catch {
      // fall through to bundled
    }
  }

  return bundledDistrictSearch((d) => (d.city ?? "").toLowerCase() === c.toLowerCase(), stateCode);
}

/**
 * Free-text district search across the canonical district table.
 * Used by the "Not your district? Search…" override UI.
 *
 * Matches by case-insensitive substring on `name` and limits results
 * to 25. Empty / too-short queries return []. Same DB-then-bundled
 * fallback order as the zip resolver.
 */
export async function searchDistricts(query: string, state?: string): Promise<ResolvedDistrict[]> {
  const q = (query ?? "").trim();
  if (q.length < 2) return [];
  const stateCode = normalizeStateFilter(state);

  const db = getDb();
  if (db) {
    try {
      const filters = stateCode
        ? and(ilike(ncesDistricts.name, `%${q}%`), eq(ncesDistricts.state, stateCode.toUpperCase()))
        : ilike(ncesDistricts.name, `%${q}%`);
      const rows = await db
        .select({
          ncesId: ncesDistricts.ncesId,
          name: ncesDistricts.name,
          state: ncesDistricts.state,
          city: ncesDistricts.city,
        })
        .from(ncesDistricts)
        .where(filters)
        .limit(SEARCH_LIMIT);

      if (rows.length > 0) {
        return rows.map((r) => ({
          ncesId: r.ncesId,
          name: r.name,
          state: r.state,
          city: r.city,
          weight: 0,
          dominant: false,
        }));
      }
    } catch {
      // fall through to bundled
    }
  }

  const needle = q.toLowerCase();
  return bundledDistrictSearch((d) => d.name.toLowerCase().includes(needle), stateCode);
}

function bundledDistrictSearch(
  matches: (d: { name: string; state: string; city: string | null }) => boolean,
  stateCode: string | undefined,
): ResolvedDistrict[] {
  const dataset = getBundledNcesDataset();
  if (!dataset) return [];
  const out: ResolvedDistrict[] = [];
  for (const d of dataset.districts.values()) {
    if (stateCode && d.state !== stateCode.toUpperCase()) continue;
    if (!matches(d)) continue;
    out.push({
      ncesId: d.ncesId,
      name: d.name,
      state: d.state,
      city: d.city,
      weight: 0,
      dominant: false,
    });
    if (out.length >= SEARCH_LIMIT) break;
  }
  return out;
}
