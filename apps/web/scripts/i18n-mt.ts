/**
 * i18n machine-translation pass.
 *
 * English (apps/web/messages/en.json) is the source of truth. For every target locale this
 * script finds the keys that are missing (additive-only — it never overwrites a human/TMS
 * translation), translates them with Claude, and validates each result for ICU-placeholder
 * parity + glossary survival before writing. Rejected keys are left absent, so next-intl's
 * deep-merge renders them in English — coverage is best-effort and can never break the app.
 *
 * Usage:
 *   pnpm i18n:mt                          translate all missing keys, all locales, and write
 *   pnpm i18n:mt -- --dry-run             report the delta only (no API calls, no writes)
 *   pnpm i18n:mt -- --locales de,ja       limit to specific locales
 *   pnpm i18n:mt -- --namespaces learner  limit to specific top-level namespaces
 *   pnpm i18n:mt -- --limit 5             cap keys per locale (cheap calibration run)
 *   pnpm i18n:mt -- --overwrite           re-translate even keys that already exist
 *   pnpm i18n:check                       validate existing catalogs' ICU/glossary parity
 *   pnpm i18n:check -- --strict           ...and exit non-zero if any issue is found
 */
import {
  SOURCE_LOCALE,
  TARGET_LOCALES,
  modelForNamespace,
} from "./i18n/config";
import {
  flatten,
  loadCatalog,
  catalogExists,
  saveCatalog,
  missingKeys,
  setDeep,
  namespaceOf,
  countArrayPaths,
  type Catalog,
  type FlatEntries,
} from "./i18n/catalog";
import { validateTranslation } from "./i18n/validate";
import { translateChunk, makeClient, type Entry } from "./i18n/translate";

type Args = {
  mode: "translate" | "check";
  dryRun: boolean;
  overwrite: boolean;
  strict: boolean;
  locales: string[];
  namespaces: string[] | null;
  model?: string;
  limit?: number;
  chunk: number;
};

function parseArgs(argv: string[]): Args {
  const args: Args = {
    mode: "translate",
    dryRun: false,
    overwrite: false,
    strict: false,
    locales: [...TARGET_LOCALES],
    namespaces: null,
    chunk: 40,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const val = () => argv[++i];
    switch (a) {
      case "--": break; // the conventional args separator (pnpm forwards it) — ignore
      case "--check": args.mode = "check"; break;
      case "--dry-run": args.dryRun = true; break;
      case "--overwrite": args.overwrite = true; break;
      case "--strict": args.strict = true; break;
      case "--locales": args.locales = val().split(",").map((s) => s.trim()).filter(Boolean); break;
      case "--namespaces": args.namespaces = val().split(",").map((s) => s.trim()).filter(Boolean); break;
      case "--model": args.model = val(); break;
      case "--limit": args.limit = Number(val()); break;
      case "--chunk": args.chunk = Number(val()); break;
      default:
        if (a.startsWith("--")) throw new Error(`unknown flag: ${a}`);
    }
  }
  return args;
}

function inNamespaces(key: string, namespaces: string[] | null): boolean {
  return namespaces === null || namespaces.includes(namespaceOf(key));
}

/** --check: validate ICU/glossary parity of the translations already committed. */
function runCheck(args: Args): number {
  const enFlat = flatten(loadCatalog(SOURCE_LOCALE));
  let issues = 0;
  for (const locale of args.locales) {
    if (!catalogExists(locale)) continue;
    const target = flatten(loadCatalog(locale));
    const localeIssues: string[] = [];
    for (const [key, source] of enFlat) {
      if (!inNamespaces(key, args.namespaces)) continue;
      const candidate = target.get(key);
      if (candidate === undefined || candidate === "") continue; // untranslated → English fallback, fine
      const v = validateTranslation(source, candidate);
      if (!v.ok) localeIssues.push(`  ${key}\n    ${v.reasons.join("; ")}`);
    }
    if (localeIssues.length) {
      issues += localeIssues.length;
      console.log(`\n${locale}: ${localeIssues.length} issue(s)`);
      for (const line of localeIssues) console.log(line);
    } else {
      console.log(`${locale}: ✓ ICU + glossary parity clean`);
    }
  }
  console.log(`\n${issues === 0 ? "✓" : "✗"} i18n check: ${issues} issue(s) across ${args.locales.length} locale(s).`);
  return issues;
}

type LocaleResult = { translated: number; rejected: number; missing: number };

/** Build the per-locale list of {key, source} to translate. */
function pendingEntries(enFlat: FlatEntries, target: FlatEntries, args: Args): Entry[] {
  const keys = args.overwrite ? [...enFlat.keys()] : missingKeys(enFlat, target);
  let entries = keys
    .filter((k) => inNamespaces(k, args.namespaces))
    .map((k) => ({ key: k, source: enFlat.get(k) as string }));
  if (args.limit !== undefined) entries = entries.slice(0, args.limit);
  return entries;
}

async function translateLocale(
  client: ReturnType<typeof makeClient>,
  locale: string,
  enFlat: FlatEntries,
  args: Args,
): Promise<LocaleResult> {
  const catalog: Catalog = catalogExists(locale) ? loadCatalog(locale) : {};
  const target = flatten(catalog);
  const entries = pendingEntries(enFlat, target, args);
  const result: LocaleResult = { translated: 0, rejected: 0, missing: entries.length };
  if (entries.length === 0) return result;

  // Group by namespace so each chunk uses the right model, then slice into chunks.
  const byNamespace = new Map<string, Entry[]>();
  for (const e of entries) {
    const ns = namespaceOf(e.key);
    let bucket = byNamespace.get(ns);
    if (!bucket) { bucket = []; byNamespace.set(ns, bucket); }
    bucket.push(e);
  }

  for (const [ns, nsEntries] of byNamespace) {
    const model = modelForNamespace(ns, args.model);
    for (let i = 0; i < nsEntries.length; i += args.chunk) {
      const chunk = nsEntries.slice(i, i + args.chunk);
      let candidates: Record<string, string>;
      try {
        candidates = await translateChunk({ client, model }, locale, chunk);
      } catch (err) {
        console.warn(`  [${locale}/${ns}] chunk failed (${(err as Error).message}) — left for next run`);
        continue;
      }
      for (const entry of chunk) {
        const candidate = candidates[entry.key];
        if (candidate === undefined) { result.rejected++; continue; }
        const v = validateTranslation(entry.source, candidate);
        if (!v.ok) {
          result.rejected++;
          console.warn(`  [${locale}] rejected ${entry.key}: ${v.reasons.join("; ")}`);
          continue;
        }
        setDeep(catalog, entry.key, candidate);
        result.translated++;
      }
    }
  }

  if (!args.dryRun && result.translated > 0) saveCatalog(locale, catalog);
  return result;
}

async function runTranslate(args: Args): Promise<void> {
  const enFlat = flatten(loadCatalog(SOURCE_LOCALE));

  if (args.dryRun) {
    const arrayPaths = countArrayPaths(loadCatalog(SOURCE_LOCALE));
    console.log("dry-run — reporting the translation delta (no API calls, no writes).");
    console.log(`Flat string surface only; ${arrayPaths} array/list path(s) are TMS-owned and excluded.\n`);
    for (const locale of args.locales) {
      const target = catalogExists(locale) ? flatten(loadCatalog(locale)) : new Map<string, string>();
      const entries = pendingEntries(enFlat, target, args);
      const perNs = new Map<string, number>();
      for (const e of entries) perNs.set(namespaceOf(e.key), (perNs.get(namespaceOf(e.key)) ?? 0) + 1);
      const breakdown = [...perNs.entries()].sort((a, b) => b[1] - a[1]).map(([ns, n]) => `${ns}:${n}`).join("  ");
      console.log(`${locale}: ${entries.length} key(s) to translate${breakdown ? `  (${breakdown})` : ""}`);
    }
    return;
  }

  const client = makeClient();
  for (const locale of args.locales) {
    const r = await translateLocale(client, locale, enFlat, args);
    console.log(`${locale}: +${r.translated} translated, ${r.rejected} rejected (→ English), of ${r.missing} pending`);
  }
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  if (args.mode === "check") {
    const issues = runCheck(args);
    process.exit(args.strict && issues > 0 ? 1 : 0);
  }
  await runTranslate(args);
}

void main();
