/**
 * One district id (BX10 phase 1): every district id AIVO persists is the
 * canonical 7-digit NCES LEAID.
 *
 * Historically `learners.district_id` held three families — NCES LEAIDs
 * ("4823640"), identity-svc's legacy static ids ("HISD") and curriculum-svc
 * catalogue slugs ("tx-houston-isd"). Migration 0349 seeds the
 * `district_id_aliases` table (alias → LEAID, kind, source) and rewrites
 * existing rows; this module canonicalizes ids on every new WRITE.
 *
 * Resolution order mirrors zip-district-resolver: the DB table when it is
 * reachable, then the bundled artifact the table is seeded from
 * (@aivo/db data/nces/district-id-aliases.json — generated from in-repo data
 * by packages/db/scripts/build-district-id-aliases.mjs). Never throws; an id
 * that is neither a LEAID nor a known alias is reported as `unknown` and the
 * caller decides (it is never mapped by guesswork).
 */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { eq } from "drizzle-orm";
import { districtIdAliases } from "@aivo/db";

export type DistrictIdKind = "nces" | "legacy_static" | "catalogue_slug";

export interface CanonicalDistrictId {
  /** What the caller supplied (trimmed). */
  input: string;
  /** Canonical NCES LEAID. */
  canonicalNcesId: string;
  kind: DistrictIdKind;
  /** "db" | "bundled" | "leaid_shape" (a 7-digit id with no alias row). */
  via: "db" | "bundled" | "leaid_shape";
  source: string | null;
}

interface AliasRow {
  alias: string;
  canonicalNcesId: string;
  kind: DistrictIdKind;
  source: string;
}

const LEAID_RE = /^\d{7}$/;

let cached: Map<string, AliasRow> | null | undefined;

function artifactPath(): string {
  const require = createRequire(import.meta.url);
  return join(dirname(require.resolve("@aivo/db/package.json")), "data", "nces", "district-id-aliases.json");
}

/** The bundled alias artifact keyed by alias; `null` when unavailable. */
export function getBundledDistrictIdAliases(): Map<string, AliasRow> | null {
  if (cached !== undefined) return cached;
  try {
    const raw = JSON.parse(readFileSync(artifactPath(), "utf8")) as { aliases?: AliasRow[] };
    if (!Array.isArray(raw.aliases)) {
      cached = null;
      return cached;
    }
    cached = new Map(raw.aliases.map((a) => [a.alias, a]));
  } catch {
    cached = null;
  }
  return cached;
}

/** Test seam. */
export function __resetBundledDistrictIdAliases(): void {
  cached = undefined;
}

function fromBundled(input: string): CanonicalDistrictId | null {
  const row = getBundledDistrictIdAliases()?.get(input);
  if (!row) return null;
  return { input, canonicalNcesId: row.canonicalNcesId, kind: row.kind, via: "bundled", source: row.source };
}

/**
 * Synchronous canonicalization against the bundled artifact only. Use where
 * no DB handle exists (pure resolvers); prefer `canonicalizeDistrictId`.
 */
export function canonicalizeDistrictIdSync(raw: string | null | undefined): CanonicalDistrictId | null {
  const input = typeof raw === "string" ? raw.trim() : "";
  if (!input) return null;
  const hit = fromBundled(input);
  if (hit) return hit;
  if (LEAID_RE.test(input)) {
    return { input, canonicalNcesId: input, kind: "nces", via: "leaid_shape", source: null };
  }
  return null;
}

/**
 * Canonicalize a district id to its NCES LEAID: DB alias table first, the
 * bundled artifact second, a bare 7-digit id is already canonical. Returns
 * null for empty input or an id no source knows (never guessed).
 *
 * Call OUTSIDE a transaction: a missing table must not abort the caller's tx.
 */
export async function canonicalizeDistrictId(
  raw: string | null | undefined,
  db?: unknown,
): Promise<CanonicalDistrictId | null> {
  const input = typeof raw === "string" ? raw.trim() : "";
  if (!input) return null;
  if (db) {
    try {
      const rows = await (db as any)
        .select({
          canonicalNcesId: districtIdAliases.canonicalNcesId,
          kind: districtIdAliases.kind,
          source: districtIdAliases.source,
        })
        .from(districtIdAliases)
        .where(eq(districtIdAliases.alias, input))
        .limit(1);
      const row = rows?.[0];
      if (row) {
        return {
          input,
          canonicalNcesId: row.canonicalNcesId,
          kind: row.kind as DistrictIdKind,
          via: "db",
          source: row.source,
        };
      }
    } catch {
      // Unmigrated / unreachable DB — the bundled artifact is the same data.
    }
  }
  return canonicalizeDistrictIdSync(input);
}
