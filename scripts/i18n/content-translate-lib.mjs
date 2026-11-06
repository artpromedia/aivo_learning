/**
 * The content translation pipeline (K-T2) — logic, for the CLI entry
 * (content-translate.mjs) and its node tests.
 *
 * Loads the English content with K-T1's `collectEnglishUnits`, reads where
 * its English review is recorded, plans and runs a translation with
 * @aivo/content-variants/server, and writes the results:
 *   - the report directory (default .sweep/content-translate/<runId>/):
 *     run-summary.json, failures.json, drafts.json;
 *   - with --write (dry run, into a copy of the data) or --live: the variant
 *     files that changed;
 *   - --live only: data/translation-runs/<runId>.json, the run summary
 *     K-T0's coverage section reads.
 *
 * Design: docs/i18n/kt2-translation-pipeline-design.md.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { REPO_ROOT, collectEnglishUnits, importBuilt, loadItemBanks } from "./content-variants-lib.mjs";

export { REPO_ROOT };

const DIST = {
  variants: "packages/content-variants/dist/server/index.js",
  skillGraphs: "packages/skill-graphs/dist/server.js",
  contentPack: "packages/content-pack/dist/server.js",
};

/** The pack review codes of `validateAuthoredPackFloor` (packages/content-pack/src/validate-floor.ts, checkReview). */
const PACK_REVIEW_CODES = new Set([
  "missing_review",
  "incomplete_review",
  "review_version_mismatch",
  "review_digest_mismatch",
  "invalid_reviewer_identity",
  "future_review_timestamp",
]);

/** Layers that record no English review at all. */
const UNRECORDED_DOMAINS = new Set(["lessons", "scenes"]);

function day(value) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : null;
}

/**
 * Where each unit's English review is recorded (design note, "Where English
 * review is recorded"):
 *   skills  the graph is production-ready (non-draft and attested) and holds
 *           this exact English; wave = the attestation's reviewedAt;
 *   items   the newest bank's item has review.status "approved" (and the
 *           bank is not a draft); wave = the item's review.reviewedAt;
 *   packs   the pack's review block is complete and digest-matching;
 *           wave = review.reviewedAt;
 *   lessons, scenes: not recorded.
 * Returns Map<domain, Map<unitId, EnglishReview>>.
 */
export async function loadEnglishReview(root, cv, units) {
  const sg = await importBuilt(root, DIST.skillGraphs);
  const cp = await importBuilt(root, DIST.contentPack);
  const review = new Map([["skills", new Map()], ["items", new Map()], ["packs", new Map()]]);
  const set = (domain, unitId, value) => {
    const current = review.get(domain).get(unitId);
    if (current?.status === "reviewed") return;
    review.get(domain).set(unitId, value);
  };

  const skills = units.get("skills") ?? new Map();
  for (const graph of sg.SEED_GRAPHS) {
    const ready = sg.isGraphProductionReady(graph);
    const attestation = sg.getGraphAttestation(graph.id);
    for (const skill of graph.skills) {
      const unitId = sg.normalizeCurriculumSkillId(skill.id);
      const unit = skills.get(unitId);
      if (!unit) continue;
      const sameText = cv.extractSkillUnit(skill, unitId, { glossaryTerms: [] }).unitSourceHash === unit.unitSourceHash;
      if (ready && sameText) set("skills", unitId, { status: "reviewed", wave: day(attestation?.reviewedAt), evidence: `graph:${graph.id}` });
      else set("skills", unitId, { status: "not_reviewed", wave: null, evidence: `graph:${graph.id}:${ready ? "different-text" : (graph.status ?? "unattested")}` });
    }
  }

  const items = units.get("items") ?? new Map();
  for (const { bank } of loadItemBanks(root)) {
    for (const item of bank.items) {
      const unitId = `${bank.bankId}/${item.itemKey}`;
      if (!items.has(unitId)) continue;
      const approved = item?.review?.status === "approved" && bank.status !== "draft";
      const evidence = `item-review:${bank.bankId}@${bank.version}`;
      if (approved) set("items", unitId, { status: "reviewed", wave: day(item.review.reviewedAt ?? bank.reviewedAt), evidence });
      else set("items", unitId, { status: "not_reviewed", wave: null, evidence: `${evidence}:${item?.review?.status ?? "no-review"}` });
    }
  }

  const packs = units.get("packs") ?? new Map();
  for (const pack of Object.values(cp.SEEDED_PACKS)) {
    if (!packs.has(pack.id)) continue;
    const problems = cp.validateAuthoredPackFloor(pack).filter((issue) => PACK_REVIEW_CODES.has(issue.code));
    if (problems.length === 0) set("packs", pack.id, { status: "reviewed", wave: day(pack.review?.reviewedAt), evidence: `pack-review:${pack.version}` });
    else set("packs", pack.id, { status: "not_reviewed", wave: null, evidence: `pack-review:${problems.map((p) => p.code).join(",")}` });
  }
  return review;
}

/** The review of one unit: recorded, or `unrecorded` for lessons and scenes, `not_reviewed` when a record is missing. */
export function reviewOf(review, unit) {
  const found = review.get(unit.domain)?.get(unit.unitId);
  if (found) return found;
  if (UNRECORDED_DOMAINS.has(unit.domain)) return { status: "unrecorded", wave: null, evidence: null };
  return { status: "not_reviewed", wave: null, evidence: "no-record" };
}

export const USAGE = `usage: node scripts/i18n/content-translate.mjs [options]
  (default)                   dry run: fake provider, writes reports only
  --plan                      print the queue and skip counts; draft nothing
  --limit <n>                 units per run (required with --live)
  --domains <a,b>             skills, items, lessons, packs, scenes
  --out <dir>                 report directory (default .sweep/content-translate/<runId>)
  --data-dir <dir> --write    dry run: write fake drafts into a COPY of the data
  --live                      the real gateway (needs AI_SVC_URL, INTERNAL_AI_TOKEN,
                              AIVO_CONTENT_TRANSLATE_BUDGET_TENANT, --limit and an ai-svc
                              contract that admits the content-pipeline surface)
  --max-cost-cents <n>        live: stop before the next unit once spent
  --self-hosted-only          live: reject hosted-fallback answers`;

/** Parse CLI arguments. Returns { options } or { error }. */
export function parseArgs(argv) {
  const options = { plan: false, live: false, dryRun: false, write: false, selfHostedOnly: false, limit: null, maxCostCents: null, domains: null, out: null, dataDir: null };
  const value = (i, name) => {
    const next = argv[i + 1];
    if (next === undefined || next.startsWith("--")) throw new Error(`${name} needs a value`);
    return next;
  };
  const positive = (raw, name) => {
    const n = Number(raw);
    if (!Number.isInteger(n) || n < 0) throw new Error(`${name} must be a whole number`);
    return n;
  };
  try {
    for (let i = 0; i < argv.length; i++) {
      const arg = argv[i];
      if (arg === "--plan") options.plan = true;
      else if (arg === "--live") options.live = true;
      else if (arg === "--dry-run") options.dryRun = true;
      else if (arg === "--write") options.write = true;
      else if (arg === "--self-hosted-only") options.selfHostedOnly = true;
      else if (arg === "--limit") options.limit = positive(value(i++, arg), arg);
      else if (arg === "--max-cost-cents") options.maxCostCents = positive(value(i++, arg), arg);
      else if (arg === "--domains") options.domains = value(i++, arg).split(",").map((d) => d.trim()).filter(Boolean);
      else if (arg === "--out") options.out = value(i++, arg);
      else if (arg === "--data-dir") options.dataDir = value(i++, arg);
      else throw new Error(`unknown option ${arg}`);
    }
  } catch (error) {
    return { error: error.message };
  }
  if (options.live && options.dryRun) return { error: "--live and --dry-run cannot be combined" };
  if (options.limit === 0) return { error: "--limit must be at least 1" };
  return { options };
}

function readIfExists(path) {
  return existsSync(path) ? readFileSync(path, "utf8") : null;
}

function writeJson(path, value) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
}

function planSummary(plan) {
  const work = {};
  for (const entry of plan.queue) {
    for (const [locale, paths] of Object.entries(entry.work)) work[locale] = (work[locale] ?? 0) + paths.length;
  }
  const byDomain = {};
  for (const entry of plan.queue) byDomain[entry.unit.domain] = (byDomain[entry.unit.domain] ?? 0) + 1;
  const skippedByDomain = {};
  for (const entry of plan.skipped) {
    const key = `${entry.unit.domain}:${entry.skip}`;
    skippedByDomain[key] = (skippedByDomain[key] ?? 0) + 1;
  }
  return { queued: plan.queue.length, queuedByDomain: byDomain, waves: plan.waves, skipped: plan.counts, skippedByDomain, fieldsByLocale: work };
}

function refusal(reasons, extra = {}) {
  return { ok: false, refused: true, reasons: Array.isArray(reasons) ? reasons : [reasons], ...extra };
}

/**
 * Run the pipeline. Never throws for a refusal: returns { ok: false, reasons }.
 * `fetchImpl` reaches the gateway only on a live run that passed its preflight.
 */
export async function runContentTranslate({ root = REPO_ROOT, options, env = process.env, fetchImpl, now } = {}) {
  const cv = await importBuilt(root, DIST.variants);
  const mode = options.live ? "live" : "dry-run";
  const dataDir = resolve(options.dataDir ?? cv.DEFAULT_DATA_DIR);
  const ownData = dataDir === resolve(cv.DEFAULT_DATA_DIR);
  const write = mode === "live" || options.write;
  if (mode === "dry-run" && write && ownData && !options.plan) {
    return refusal("a dry run never writes fake drafts into the package's own data: pass --data-dir <a copy of packages/content-variants/data>");
  }
  for (const domain of options.domains ?? []) {
    if (!["skills", "items", "lessons", "packs", "scenes"].includes(domain)) return refusal(`unknown domain ${domain}`);
  }

  let preflight = null;
  if (mode === "live" && !options.plan) {
    preflight = cv.gatewayPreflight({
      live: true,
      env,
      limitUnits: options.limit,
      contractSource: readIfExists(join(root, cv.GATEWAY_CONTRACT_PATH)),
      selfHostedOnly: options.selfHostedOnly,
    });
    if (!preflight.ok) return refusal(preflight.reasons);
  }

  const english = await collectEnglishUnits(root, { dataDir });
  const englishErrors = english.issues.filter((i) => i.severity === "error");
  if (englishErrors.length > 0) {
    return refusal(`the English content or source markers have ${englishErrors.length} error(s); run pnpm i18n:content-variants`, { issues: englishErrors });
  }
  const directories = cv.readAllLocales(dataDir);
  const dataErrors = directories.flatMap((d) => d.issues).filter((i) => i.severity === "error");
  if (dataErrors.length > 0) return refusal(`the variant data has ${dataErrors.length} error(s); run pnpm i18n:content-variants`, { issues: dataErrors });
  const files = new Map(directories.map((d) => [d.locale, d.files.map((f) => f.parsed.file)]));

  const review = await loadEnglishReview(root, cv, english.units);
  const allUnits = [...english.units.values()].flatMap((byId) => [...byId.values()]);
  const variants = (locale, domain, unitId) => files.get(locale)?.find((f) => f.domain === domain && f.units[unitId])?.units[unitId];
  const plan = cv.planTranslation({ units: allUnits, review: (unit) => reviewOf(review, unit), variants, domains: options.domains ?? undefined });
  if (options.plan) return { ok: true, mode, plan: planSummary(plan) };

  const provider = mode === "live" ? cv.createGatewayProvider(preflight.config, { fetchImpl }) : cv.createFakeProvider();
  const glossary = JSON.parse(readFileSync(join(root, "docs", "i18n", "translation-glossary.json"), "utf8"));
  let out;
  try {
    out = await cv.runTranslation({
      mode,
      plan,
      provider,
      files,
      units: english.units,
      renderings: (locale) => cv.approvedGlossaryRenderings(glossary, locale),
      limitUnits: options.limit,
      maxCostCents: options.maxCostCents,
      selfHostedOnly: options.selfHostedOnly,
      now,
    });
  } catch (error) {
    if (error instanceof cv.TranslationRunAborted) return refusal(error.message, { issues: error.issues });
    throw error;
  }

  const outDir = resolve(options.out ?? join(root, ".sweep", "content-translate", out.runId));
  writeJson(join(outDir, "run-summary.json"), out.summary);
  writeJson(join(outDir, "failures.json"), { schema: cv.TRANSLATION_FAILURES_SCHEMA, runId: out.runId, failures: out.failures });
  writeJson(join(outDir, "drafts.json"), { schema: cv.TRANSLATION_DRAFTS_SCHEMA, runId: out.runId, drafts: out.drafts });

  const written = [];
  if (write) {
    for (const { locale, domain, shard } of out.changed) {
      const file = out.files.get(locale).find((f) => f.domain === domain && f.shard === shard);
      const relative = `locales/${locale}/${domain}/${shard}.json`;
      writeJson(join(dataDir, relative), file);
      written.push(relative);
    }
    if (mode === "live") {
      const relative = `${cv.TRANSLATION_RUNS_DIR}/${out.runId}.json`;
      writeJson(join(dataDir, relative), out.summary);
      written.push(relative);
    }
  }
  return { ok: true, mode, runId: out.runId, plan: planSummary(plan), summary: out.summary, failures: out.failures.length, outDir, dataDir, written };
}
