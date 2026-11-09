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
 * Arrays are intentionally NOT descended into here: the runtime fallback
 * (src/i18n/request.ts `deepMerge`) replaces arrays *wholesale*, so array
 * messages travel through the ATOMIC array pass below (`missingArrayPaths` →
 * `arrayLeafEntries` → `rebuildArray`) instead of the per-key flat pass.
 * `countArrayPaths()` keeps the boundary visible in reports.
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

/* ----------------------------- array messages ------------------------------ */

/**
 * Array messages (lists, tables, weekday names) are translated ATOMICALLY:
 * every string leaf of the array must validate, or the whole array is left
 * absent for the next run. That preserves the runtime `deepMerge` invariant
 * (arrays replace wholesale — a partial array would corrupt it) while closing
 * the audit's missing-key remainder that the flat pass cannot reach.
 * Additive-only still holds: an array the TMS already translated is skipped.
 */

/** Dotted OBJECT paths whose EN value is an array but is absent in the target. */
export function missingArrayPaths(source: Catalog, target: Catalog): string[] {
  const out: string[] = [];
  const walk = (node: unknown, tgt: unknown, prefix: string): void => {
    if (!node || typeof node !== "object" || Array.isArray(node)) return;
    for (const [k, v] of Object.entries(node as Catalog)) {
      if (prefix === "" && k === META_KEY) continue;
      const key = prefix ? `${prefix}.${k}` : k;
      const t = tgt && typeof tgt === "object" && !Array.isArray(tgt) ? (tgt as Catalog)[k] : undefined;
      if (Array.isArray(v)) {
        if (!Array.isArray(t)) out.push(key);
      } else {
        walk(v, t, key);
      }
    }
  };
  walk(source, target, "");
  return out;
}

/** String leaves of an array value as translatable entries ("path[0].title" → text). */
export function arrayLeafEntries(arrayPath: string, value: unknown[]): { key: string; source: string }[] {
  const out: { key: string; source: string }[] = [];
  const walk = (node: unknown, prefix: string): void => {
    if (typeof node === "string") {
      out.push({ key: prefix, source: node });
    } else if (Array.isArray(node)) {
      node.forEach((v, i) => walk(v, `${prefix}[${i}]`));
    } else if (node && typeof node === "object") {
      for (const [k, v] of Object.entries(node as Catalog)) walk(v, `${prefix}.${k}`);
    }
  };
  value.forEach((v, i) => walk(v, `${arrayPath}[${i}]`));
  return out;
}

/** Rebuild the EN array with every string leaf swapped for its translation.
 *  Returns null if ANY leaf is missing — the caller must then skip the array. */
export function rebuildArray(
  arrayPath: string,
  value: unknown[],
  translations: ReadonlyMap<string, string>,
): unknown[] | null {
  let complete = true;
  const walk = (node: unknown, prefix: string): unknown => {
    if (typeof node === "string") {
      const t = translations.get(prefix);
      if (t === undefined) { complete = false; return node; }
      return t;
    }
    if (Array.isArray(node)) return node.map((v, i) => walk(v, `${prefix}[${i}]`));
    if (node && typeof node === "object") {
      const out: Catalog = {};
      for (const [k, v] of Object.entries(node as Catalog)) out[k] = walk(v, `${prefix}.${k}`);
      return out;
    }
    return node; // numbers/booleans/null copy through untranslated
  };
  const rebuilt = value.map((v, i) => walk(v, `${arrayPath}[${i}]`)) as unknown[];
  return complete ? rebuilt : null;
}

/** Set an array value at a dotted OBJECT path (no [i] segments — arrays replace wholesale). */
export function setDeepArray(catalog: Catalog, dottedKey: string, value: unknown[]): void {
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
