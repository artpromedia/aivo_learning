import fs from "node:fs";
import { catalogPath } from "./config";

/**
 * Catalog read/flatten/merge helpers.
 *
 * The merge is intentionally ADDITIVE: `i18n:mt` only ever fills keys that are absent (or
 * blank) in the target. That is the ownership boundary with the TMS (Crowdin) — a key a
 * human has already translated is never overwritten by machine output.
 */
export type Catalog = Record<string, unknown>;
export type FlatEntries = Map<string, string>;

const META_KEY = "_meta";

/**
 * Flatten to dotted-key → string. Skips the top-level `_meta` note and non-string leaves.
 *
 * Arrays are intentionally NOT descended into. The runtime fallback (src/i18n/request.ts
 * `deepMerge`) replaces arrays *wholesale*, so a partially machine-translated array would
 * corrupt it. Array/list messages (lists, tables, weekday names) are therefore TMS-owned —
 * Crowdin translates the string values inside JSON arrays/objects while preserving structure.
 * `countArrayPaths()` surfaces how many are excluded so the boundary stays visible.
 */
export function flatten(obj: Catalog, prefix = ""): FlatEntries {
  const out: FlatEntries = new Map();
  for (const [k, v] of Object.entries(obj)) {
    if (prefix === "" && k === META_KEY) continue;
    const key = prefix ? `${prefix}.${k}` : k;
    if (typeof v === "string") {
      out.set(key, v);
    } else if (v && typeof v === "object" && !Array.isArray(v)) {
      for (const [ck, cv] of flatten(v as Catalog, key)) out.set(ck, cv);
    }
  }
  return out;
}

export function loadCatalog(locale: string): Catalog {
  return JSON.parse(fs.readFileSync(catalogPath(locale), "utf8")) as Catalog;
}

export function catalogExists(locale: string): boolean {
  return fs.existsSync(catalogPath(locale));
}

export function saveCatalog(locale: string, catalog: Catalog): void {
  fs.writeFileSync(catalogPath(locale), JSON.stringify(catalog, null, 2) + "\n", "utf8");
}

/** Dotted keys present in `source` but absent or blank in `target`. */
export function missingKeys(source: FlatEntries, target: FlatEntries): string[] {
  const out: string[] = [];
  for (const k of source.keys()) {
    const t = target.get(k);
    if (t === undefined || t === "") out.push(k);
  }
  return out;
}

/** Count array-valued paths (TMS-owned — see `flatten`). Surfaced in the MT report so the
 *  flat-surface-only boundary is explicit rather than silent. */
export function countArrayPaths(obj: Catalog, prefix = ""): number {
  let n = 0;
  for (const [k, v] of Object.entries(obj)) {
    if (prefix === "" && k === META_KEY) continue;
    if (Array.isArray(v)) n++;
    else if (v && typeof v === "object") n += countArrayPaths(v as Catalog, prefix ? `${prefix}.${k}` : k);
  }
  return n;
}

/** Set a dotted key into a nested catalog, creating intermediate objects as needed. */
export function setDeep(catalog: Catalog, dottedKey: string, value: string): void {
  const parts = dottedKey.split(".");
  let node: Record<string, unknown> = catalog;
  for (let i = 0; i < parts.length - 1; i++) {
    const p = parts[i];
    const next = node[p];
    if (typeof next !== "object" || next === null || Array.isArray(next)) node[p] = {};
    node = node[p] as Record<string, unknown>;
  }
  node[parts[parts.length - 1]] = value;
}

/** Top-level namespace of a dotted key (drives per-namespace model selection). */
export const namespaceOf = (dottedKey: string): string => dottedKey.split(".")[0];
