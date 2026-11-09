/**
 * Server-side loading of the per-locale variant data.
 *
 *   data/policy.json
 *   data/source-markers/<domain>.json
 *   data/locales/<locale>/manifest.json
 *   data/locales/<locale>/<domain>/<shard>.json
 *
 * Nothing here throws on bad data: unreadable or invalid files are reported
 * as issues and their variants are left out, so the resolver serves English.
 * The store loads one locale × domain at a time, on first use.
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { CONTENT_DOMAINS, TARGET_LOCALES, type ContentDomain, type UnitVariants, type VariantIssue } from "../types.js";
import { parseSourceMarkerFile, type SourceMarkerFile } from "./markers.js";
import { DEFAULT_POLICY, parsePolicy, type VariantPolicy } from "./policy.js";
import { parseLocaleManifest, parseVariantFile, type ParsedVariantFile } from "./validate.js";

/** The package's own data directory (works from src/ under vitest and from dist/). */
export const DEFAULT_DATA_DIR = fileURLToPath(new URL("../../data", import.meta.url));

function readJson(path: string): { value: unknown; error: string | null } {
  try {
    return { value: JSON.parse(readFileSync(path, "utf8")), error: null };
  } catch (error) {
    return { value: undefined, error: (error as Error).message };
  }
}

export function loadPolicy(dataDir = DEFAULT_DATA_DIR): { policy: VariantPolicy; issues: VariantIssue[] } {
  const path = join(dataDir, "policy.json");
  if (!existsSync(path)) return { policy: DEFAULT_POLICY, issues: [{ code: "policy_missing", severity: "error", detail: "data/policy.json is missing", file: "policy.json" }] };
  const { value, error } = readJson(path);
  if (error) return { policy: DEFAULT_POLICY, issues: [{ code: "policy_unreadable", severity: "error", detail: error, file: "policy.json" }] };
  const parsed = parsePolicy(value);
  return { policy: parsed.policy ?? DEFAULT_POLICY, issues: parsed.issues };
}

export function loadSourceMarkers(
  dataDir = DEFAULT_DATA_DIR,
): { markers: Map<ContentDomain, SourceMarkerFile>; issues: VariantIssue[] } {
  const markers = new Map<ContentDomain, SourceMarkerFile>();
  const issues: VariantIssue[] = [];
  for (const domain of CONTENT_DOMAINS) {
    const file = `source-markers/${domain}.json`;
    const path = join(dataDir, file);
    if (!existsSync(path)) {
      issues.push({ code: "markers_missing", severity: "error", detail: `${file} is missing`, file, domain });
      continue;
    }
    const { value, error } = readJson(path);
    if (error) {
      issues.push({ code: "markers_unreadable", severity: "error", detail: error, file, domain });
      continue;
    }
    const parsed = parseSourceMarkerFile(value, domain, file);
    issues.push(...parsed.issues);
    if (parsed.markers) markers.set(domain, parsed.markers);
  }
  return { markers, issues };
}

export interface LocaleDirectory {
  locale: string;
  manifestPresent: boolean;
  files: Array<{ file: string; parsed: ParsedVariantFile }>;
  issues: VariantIssue[];
}

/** Read and shape-check one locale directory (optionally one domain only). */
export function readLocaleDirectory(locale: string, dataDir = DEFAULT_DATA_DIR, onlyDomain?: ContentDomain): LocaleDirectory {
  const dir = join(dataDir, "locales", locale);
  const issues: VariantIssue[] = [];
  const files: LocaleDirectory["files"] = [];
  const manifestPath = join(dir, "manifest.json");
  let manifestPresent = false;
  if (existsSync(manifestPath)) {
    const { value, error } = readJson(manifestPath);
    const file = `locales/${locale}/manifest.json`;
    if (error) issues.push({ code: "manifest_unreadable", severity: "error", detail: error, locale, file });
    else {
      const parsed = parseLocaleManifest(value, locale, file);
      issues.push(...parsed.issues);
      manifestPresent = parsed.manifest !== null;
    }
  }
  if (!existsSync(dir)) return { locale, manifestPresent, files, issues };
  for (const entry of readdirSync(dir).sort()) {
    const entryPath = join(dir, entry);
    if (entry === "manifest.json") continue;
    const domain = entry as ContentDomain;
    if (!statSync(entryPath).isDirectory() || !(CONTENT_DOMAINS as readonly string[]).includes(entry)) {
      issues.push({ code: "unexpected_entry", severity: "error", detail: `locales/${locale}/${entry} is not a domain directory`, locale, file: `locales/${locale}/${entry}` });
      continue;
    }
    if (onlyDomain && domain !== onlyDomain) continue;
    for (const name of readdirSync(entryPath).sort()) {
      const file = `locales/${locale}/${domain}/${name}`;
      if (!name.endsWith(".json")) {
        issues.push({ code: "unexpected_entry", severity: "error", detail: `${file} is not a .json shard`, locale, domain, file });
        continue;
      }
      const { value, error } = readJson(join(entryPath, name));
      if (error) {
        issues.push({ code: "file_unreadable", severity: "error", detail: error, locale, domain, file });
        continue;
      }
      const parsed = parseVariantFile(value, { locale, domain, shard: name.slice(0, -".json".length), file });
      issues.push(...parsed.issues);
      if (parsed.parsed) files.push({ file, parsed: parsed.parsed });
    }
  }
  return { locale, manifestPresent, files, issues };
}

/** Every target locale directory. */
export function readAllLocales(dataDir = DEFAULT_DATA_DIR): LocaleDirectory[] {
  return TARGET_LOCALES.map((locale) => readLocaleDirectory(locale, dataDir));
}

export interface VariantStore {
  /** The variants of one unit in one locale, or undefined. */
  get(locale: string, domain: ContentDomain, unitId: string): UnitVariants | undefined;
  /** Issues met while loading what has been loaded so far. */
  issues(): VariantIssue[];
}

/**
 * A lazy, read-only store over the data directory. A unit that appears in
 * two shards keeps its first occurrence (files are read in name order).
 */
export function createVariantStore(options: { dataDir?: string } = {}): VariantStore {
  const dataDir = options.dataDir ?? DEFAULT_DATA_DIR;
  const loaded = new Map<string, Map<string, UnitVariants>>();
  const issues: VariantIssue[] = [];
  const load = (locale: string, domain: ContentDomain) => {
    const key = `${locale}\u0000${domain}`;
    let units = loaded.get(key);
    if (units) return units;
    units = new Map();
    if ((TARGET_LOCALES as readonly string[]).includes(locale)) {
      const dir = readLocaleDirectory(locale, dataDir, domain);
      issues.push(...dir.issues);
      for (const { parsed } of dir.files) {
        for (const [unitId, variants] of Object.entries(parsed.file.units)) if (!units.has(unitId)) units.set(unitId, variants);
      }
    }
    loaded.set(key, units);
    return units;
  };
  return {
    get: (locale, domain, unitId) => load(locale, domain).get(unitId),
    issues: () => [...issues],
  };
}
