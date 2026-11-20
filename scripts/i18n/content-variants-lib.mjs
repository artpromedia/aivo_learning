/**
 * Content language variants check (K-T1) — logic, for the CLI entry
 * (content-variants-check.mjs) and its node tests.
 *
 * Loads the current English content from the BUILT packages (skill graphs,
 * lesson templates, content packs, scenes) and the item-bank JSON files,
 * extracts every unit with @aivo/content-variants, and validates the
 * per-locale variant files and source markers against it.
 *
 * Design: docs/i18n/kt1-content-variants-design.md.
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { readBankV3 } from "../curriculum/item-bank-v3.mjs";

export const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");

const DIST = {
  variants: "packages/content-variants/dist/server/index.js",
  variantsRoot: "packages/content-variants/dist/index.js",
  skillGraphs: "packages/skill-graphs/dist/server.js",
  lessonShell: "packages/lesson-shell/dist/server.js",
  contentPack: "packages/content-pack/dist/server.js",
  scenes: "packages/content-pack/dist/scenes/index.js",
};

/** Import a built module by repository path, with a clear message when it is not built. */
export async function importBuilt(root, relative) {
  const path = join(root, relative);
  if (!existsSync(path)) {
    throw new Error(`${relative} not found: build first (pnpm turbo build --filter=@aivo/content-variants... --filter=@aivo/lesson-shell...)`);
  }
  return import(pathToFileURL(path).href);
}

/** "v2.0.0" / "2.0.0" / 3 → comparable number tuple. */
function versionKey(version) {
  return String(version ?? "0")
    .replace(/^v/i, "")
    .split(".")
    .map((part) => Number.parseInt(part, 10) || 0);
}

function newer(a, b) {
  const x = versionKey(a);
  const y = versionKey(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0);
  }
  return false;
}

/**
 * The placement banks in packages/item-bank/data, newest version per bank
 * id: the single-file banks (assessment-bank-*.json) plus the v3 bank, which
 * is a shard directory (assessment-bank-v3/) read through readBankV3.
 */
export function loadItemBanks(root = REPO_ROOT) {
  const dir = join(root, "packages", "item-bank", "data");
  const byId = new Map();
  const candidates = [];
  for (const name of readdirSync(dir).sort()) {
    if (!/^assessment-bank-.*\.json$/.test(name) || name === "assessment-bank-v3.json") continue;
    candidates.push({ name, bank: JSON.parse(readFileSync(join(dir, name), "utf8")) });
  }
  // Throws if a legacy assessment-bank-v3.json monolith is present.
  const bankV3 = readBankV3(root);
  if (bankV3) candidates.push({ name: "assessment-bank-v3/", bank: bankV3 });
  for (const { name, bank } of candidates) {
    if (!bank || typeof bank.bankId !== "string" || !Array.isArray(bank.items)) continue;
    const current = byId.get(bank.bankId);
    if (!current || newer(bank.version, current.bank.version)) byId.set(bank.bankId, { file: name, bank });
  }
  return [...byId.values()];
}

/** The last English-unit collection, keyed by its inputs (see collectEnglishUnits). */
const englishUnitsCache = new Map();

/** Every English unit, by domain, plus problems found while extracting. */
export async function collectEnglishUnits(root = REPO_ROOT, { dataDir } = {}) {
  const cv = await importBuilt(root, DIST.variants);
  const { CONTENT_DOMAINS } = await importBuilt(root, DIST.variantsRoot);
  const { SEED_GRAPHS, normalizeCurriculumSkillId } = await importBuilt(root, DIST.skillGraphs);
  const { getAllTemplates } = await importBuilt(root, DIST.lessonShell);
  const { SEEDED_PACKS } = await importBuilt(root, DIST.contentPack);
  const { SEED_SCENES } = await importBuilt(root, DIST.scenes);

  const issues = [];
  const dir = dataDir ?? cv.DEFAULT_DATA_DIR;
  const policyLoad = cv.loadPolicy(dir);
  const markerLoad = cv.loadSourceMarkers(dir);
  issues.push(...policyLoad.issues, ...markerLoad.issues);
  const glossary = JSON.parse(readFileSync(join(root, "docs", "i18n", "translation-glossary.json"), "utf8"));

  // The English units depend only on the built content (fixed for the life of
  // the process) and on the policy, source markers and glossary. One pass keeps
  // over 2 GB of field records for the seeded packs, so callers that check
  // several data directories with the same three inputs share one result.
  const cacheKey = JSON.stringify([root, policyLoad, [...markerLoad.markers], markerLoad.issues, glossary]);
  const cached = englishUnitsCache.get(cacheKey);
  if (cached) return { ...cached, cv, issues: [...cached.issues], dataDir: dir };
  const glossaryTerms = cv.glossaryTermsFrom(glossary);
  const options = (domain) => ({ glossaryTerms, policy: policyLoad.policy, markers: markerLoad.markers.get(domain) ?? null });

  const lists = new Map(CONTENT_DOMAINS.map((d) => [d, []]));
  for (const graph of SEED_GRAPHS) {
    for (const skill of graph.skills) {
      lists.get("skills").push(cv.extractSkillUnit(skill, normalizeCurriculumSkillId(skill.id), options("skills")));
    }
  }
  const banks = loadItemBanks(root);
  for (const { bank } of banks) {
    for (const item of bank.items) lists.get("items").push(cv.extractItemUnit(item, bank.bankId, options("items")));
  }
  for (const template of getAllTemplates()) lists.get("lessons").push(cv.extractLessonUnit(template, options("lessons")));
  for (const pack of Object.values(SEEDED_PACKS)) lists.get("packs").push(cv.extractPackUnit(pack, options("packs")));
  for (const scene of SEED_SCENES) lists.get("scenes").push(cv.extractSceneUnit(scene, options("scenes")));

  const units = new Map();
  for (const [domain, list] of lists) {
    const { byId, duplicates } = cv.indexUnits(list);
    for (const unitId of duplicates) {
      const all = list.filter((u) => u.unitId === unitId);
      const same = all.every((u) => u.unitSourceHash === all[0].unitSourceHash);
      issues.push({
        code: same ? "duplicate_unit_source" : "conflicting_unit_source",
        severity: same ? "warning" : "error",
        detail: same ? "the same English unit is registered twice" : "two English units share this id with different text",
        domain,
        unitId,
      });
    }
    units.set(domain, byId);
  }
  for (const [domain, markers] of markerLoad.markers) {
    for (const issue of cv.checkMarkersAgainstUnits(markers, units.get(domain) ?? new Map())) issues.push(issue);
  }
  // A loop, not push(...list): a spread passes every element as a call
  // argument, and the seeded packs now yield more issues than the stack holds.
  for (const issue of cv.unclassifiedFields([...units.values()].flatMap((m) => [...m.values()]))) issues.push(issue);
  const result = { units, issues, banks: banks.map((b) => ({ file: b.file, bankId: b.bank.bankId, version: b.bank.version })) };
  englishUnitsCache.clear(); // hold one result at a time: two would not fit a CI runner
  englishUnitsCache.set(cacheKey, { ...result, issues: [...issues] });
  return { ...result, cv, dataDir: dir };
}

/** Run the whole check. `writeStale` rewrites only statuses, never a reviewer. */
export async function runContentVariantsCheck({ root = REPO_ROOT, dataDir, strict = false, writeStale = false } = {}) {
  const { cv, units, issues, banks, dataDir: dir } = await collectEnglishUnits(root, { dataDir });
  const locales = cv.readAllLocales(dir);
  const present = new Set(locales.filter((l) => l.manifestPresent).map((l) => l.locale));
  issues.push(...cv.missingLocaleManifests(present));
  const localeStats = {};
  const staleWrites = [];
  for (const dirInfo of locales) {
    issues.push(...dirInfo.issues);
    const result = cv.validateLocaleVariants({ locale: dirInfo.locale, files: dirInfo.files, units, strict });
    issues.push(...result.issues);
    localeStats[dirInfo.locale] = result.stats;
    if (writeStale) {
      for (const { file, parsed } of dirInfo.files) {
        const { file: updated, changes } = cv.markStale(parsed.file, units.get(parsed.file.domain) ?? new Map());
        if (changes.length === 0) continue;
        writeFileSync(join(dir, file), `${JSON.stringify(updated, null, 2)}\n`);
        staleWrites.push({ file, changes: changes.length });
      }
    }
  }
  const summary = {};
  for (const [domain, byId] of units) {
    const fields = [...byId.values()].flatMap((u) => u.fields);
    const roles = {};
    for (const field of fields) roles[field.role] = (roles[field.role] ?? 0) + 1;
    const list = [...byId.values()];
    summary[domain] = {
      units: byId.size,
      roles,
      markingRequired: list.filter((u) => u.markingRequired).length,
      draftable: list.filter((u) => u.draftable).length,
    };
  }
  const errors = issues.filter((i) => i.severity === "error");
  const warnings = issues.filter((i) => i.severity === "warning");
  return { ok: errors.length === 0 && (!strict || warnings.length === 0), errors, warnings, summary, localeStats, banks, staleWrites, units };
}
