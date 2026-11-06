/**
 * One translation run (K-T2 steps 2 to 7), without file I/O: the script
 * reads the data, calls this, and writes what it returns.
 *
 * Order of work:
 * 1. Refuse to start if the current variant data has validation errors.
 * 2. `markStale` every variant file of every locale (a changed English
 *    lowers its variants to stale; nothing else changes).
 * 3. Unit by unit in plan order, all target locales for each unit before
 *    the next: draft the planned fields, run the checks, back-translate the
 *    drafts that passed, and keep a draft only if every check passed.
 *    A failing draft goes to `failures`, never to a file; a stale record it
 *    would have replaced stays stale.
 * 4. Prove the run reviewed nothing (`reviewWrites(before, after)` is empty
 *    and no record it wrote has a reviewer), and validate the new files.
 *    Either failure aborts the run before anything is written.
 */
import type { SupportedLocale } from "@aivo/i18n-contract";
import {
  CONTENT_VARIANTS_SCHEMA,
  DOMAIN_LAYER,
  TARGET_LOCALES,
  type ContentDomain,
  type ContentUnit,
  type FieldVariant,
  type VariantFile,
  type VariantIssue,
} from "../../types.js";
import { initialPlacementState } from "../../placement.js";
import { markStale, reviewWrites, type StaleChange } from "../maintain.js";
import { SHARD_NAME } from "../util.js";
import { fieldVariantProblems, validateLocaleVariants, type UnitsByDomain } from "../validate.js";
import { CHECK_IDS, backTranslationCheck, runDraftChecks, type CheckResult } from "./checks.js";
import type { GlossaryRendering } from "./glossary.js";
import type { TranslationPlan } from "./plan.js";
import { ProviderUnavailable, type ProviderResult, type ProviderUsage, type TranslationProvider } from "./provider.js";
import { assertContentOnlyRequest, buildBackTranslateRequest, buildDraftRequests } from "./request.js";
import { TRANSLATION_RUN_SCHEMA, emptyCounters, type RunCounters, type TranslationRunCell, type TranslationRunSummary } from "./runs.js";

export interface DraftRecord {
  domain: ContentDomain;
  unitId: string;
  locale: SupportedLocale;
  path: string;
  text: string;
  provider: string;
  model: string;
  route: ProviderResult["route"];
  receiptId: string | null;
  backTranslation: string;
  checks: CheckResult[];
}

export interface FailureRecord {
  domain: ContentDomain;
  unitId: string;
  locale: SupportedLocale;
  path: string;
  english: string;
  draft: string | null;
  backTranslation: string | null;
  /** Failed check ids, or `no_output`, `provider_unavailable`, `route_not_allowed`, `invalid_record`. */
  failed: string[];
  checks: CheckResult[];
  provider: string | null;
  model: string | null;
  receiptId: string | null;
  detail: string | null;
}

export interface RunInput {
  mode: "live" | "dry-run";
  plan: TranslationPlan;
  provider: TranslationProvider;
  /** The current variant files of each locale (parsed, error-free). */
  files: ReadonlyMap<string, readonly VariantFile[]>;
  /** The current English units (K-T1 extraction). */
  units: UnitsByDomain;
  /** Approved glossary renderings per locale. */
  renderings?: (locale: SupportedLocale) => readonly GlossaryRendering[];
  /** Units to process at most. */
  limitUnits?: number | null;
  /** Stop before the next unit once the gateway's reported cost reaches this. */
  maxCostCents?: number | null;
  selfHostedOnly?: boolean;
  locales?: readonly SupportedLocale[];
  now?: () => Date;
  runId?: string;
}

export interface RunOutput {
  runId: string;
  summary: TranslationRunSummary;
  /** Every variant file of every locale after the run (sorted units and paths). */
  files: Map<string, VariantFile[]>;
  /** Files whose content changed. */
  changed: Array<{ locale: string; domain: ContentDomain; shard: string }>;
  drafts: DraftRecord[];
  failures: FailureRecord[];
  staleChanges: Array<StaleChange & { locale: string; domain: ContentDomain }>;
}

export class TranslationRunAborted extends Error {
  constructor(
    readonly reason: "invalid_data" | "review_write" | "invalid_record",
    detail: string,
    readonly issues: VariantIssue[] = [],
  ) {
    super(detail);
    this.name = "TranslationRunAborted";
  }
}

/** `2026-11-06T10:00:00.000Z` → `20261106T100000Z`. */
export function compactTime(date: Date): string {
  return date.toISOString().replace(/\.\d+Z$/, "Z").replace(/[-:]/g, "");
}

function slug(text: string): string {
  const s = text.toLowerCase().replace(/[^a-z0-9._-]+/g, "-").replace(/^[^a-z0-9]+/, "");
  return SHARD_NAME.test(s) ? s : "general";
}

/** The shard a unit goes to when its locale does not hold it yet. */
export function defaultShard(unit: Pick<ContentUnit, "domain" | "unitId" | "subject">): string {
  if (unit.domain === "items") return slug(`${unit.unitId.split("/")[0]}.${unit.subject ?? "general"}`);
  return slug(unit.subject ?? "general");
}

function fileName(file: VariantFile): string {
  return `locales/${file.locale}/${file.domain}/${file.shard}.json`;
}

/** Units sorted by id and fields by path, so files diff cleanly. */
function normalized(file: VariantFile): VariantFile {
  const units: VariantFile["units"] = {};
  for (const unitId of Object.keys(file.units).sort()) {
    const fields: Record<string, FieldVariant> = {};
    for (const path of Object.keys(file.units[unitId].fields).sort()) fields[path] = file.units[unitId].fields[path];
    units[unitId] = { ...file.units[unitId], fields };
  }
  return { schema: CONTENT_VARIANTS_SCHEMA, locale: file.locale, domain: file.domain, shard: file.shard, units };
}

function validationErrors(locale: string, files: readonly VariantFile[], units: UnitsByDomain): VariantIssue[] {
  const result = validateLocaleVariants({
    locale,
    files: files.map((file) => ({ file: fileName(file), parsed: { file, rejected: 0 } })),
    units,
  });
  return result.issues.filter((i) => i.severity === "error");
}

export async function runTranslation(input: RunInput): Promise<RunOutput> {
  const now = input.now ?? (() => new Date());
  const startedAt = now();
  const runId = input.runId ?? `${compactTime(startedAt)}-${input.mode}`;
  const locales = input.locales ?? TARGET_LOCALES;
  const renderings = input.renderings ?? (() => []);

  // 1. Fail closed on data that is already invalid.
  for (const locale of locales) {
    const errors = validationErrors(locale, input.files.get(locale) ?? [], input.units);
    if (errors.length > 0) throw new TranslationRunAborted("invalid_data", `the ${locale} variant data has ${errors.length} validation error(s); fix it before a run`, errors);
  }

  // 2. Snapshot, then mark stale.
  const before = [...input.files.values()].flat().map((f) => structuredClone(f));
  const working = new Map<string, Map<string, VariantFile>>();
  const where = new Map<string, Map<string, string>>();
  const changed = new Set<string>();
  const staleChanges: RunOutput["staleChanges"] = [];
  for (const locale of locales) {
    const byKey = new Map<string, VariantFile>();
    const located = new Map<string, string>();
    for (const original of input.files.get(locale) ?? []) {
      const key = `${original.domain}/${original.shard}`;
      const { file, changes } = markStale(structuredClone(original), input.units.get(original.domain) ?? new Map());
      byKey.set(key, file);
      for (const unitId of Object.keys(file.units)) located.set(`${file.domain}\u0000${unitId}`, key);
      if (changes.length > 0) changed.add(`${locale}\u0000${key}`);
      for (const change of changes) staleChanges.push({ ...change, locale, domain: original.domain });
    }
    working.set(locale, byKey);
    where.set(locale, located);
  }

  // 3. Draft, check, keep.
  const cells = new Map<string, TranslationRunCell>();
  const cellFor = (locale: string, unit: Pick<ContentUnit, "domain" | "subject">): TranslationRunCell => {
    const key = `${locale}\u0000${unit.domain}\u0000${unit.subject ?? ""}`;
    let cell = cells.get(key);
    if (!cell) {
      cell = { locale, domain: unit.domain, layer: DOMAIN_LAYER[unit.domain], subject: unit.subject, ...emptyCounters() };
      cells.set(key, cell);
    }
    return cell;
  };
  const addUsage = (cell: RunCounters, usage: ProviderUsage) => {
    cell.promptTokens += usage.promptTokens;
    cell.completionTokens += usage.completionTokens;
    cell.costCents += usage.costCents;
  };
  let spentCents = 0;
  const drafts: DraftRecord[] = [];
  const failures: FailureRecord[] = [];
  let stoppedBy: TranslationRunSummary["stoppedBy"] = null;
  let processed = 0;

  units: for (const entry of input.plan.queue) {
    if (input.limitUnits != null && processed >= input.limitUnits) {
      stoppedBy = "limit";
      break;
    }
    if (input.maxCostCents != null && spentCents >= input.maxCostCents) {
      stoppedBy = "max_cost";
      break;
    }
    processed += 1;
    const unit = entry.unit;
    const byPath = new Map(unit.fields.map((f) => [f.path, f]));
    for (const locale of locales) {
      const paths = entry.work[locale];
      if (!paths || paths.length === 0) continue;
      const cell = cellFor(locale, unit);
      cell.units += 1;
      const localeRenderings = renderings(locale);
      const fail = (path: string, failed: string[], extra: Partial<FailureRecord> = {}) => {
        cell.failed += 1;
        failures.push({
          domain: unit.domain,
          unitId: unit.unitId,
          locale,
          path,
          english: byPath.get(path)?.source ?? "",
          draft: null,
          backTranslation: null,
          failed,
          checks: [],
          provider: null,
          model: null,
          receiptId: null,
          detail: null,
          ...extra,
        });
      };
      for (const request of buildDraftRequests(unit, locale, paths, localeRenderings)) {
        assertContentOnlyRequest(request, unit, { renderings: localeRenderings });
        cell.draftCalls += 1;
        cell.fieldDrafts += request.fields.length;
        cell.sourceCharacters += request.fields.reduce((n, f) => n + f.text.length, 0);
        let result: ProviderResult;
        try {
          result = await input.provider.draft(request);
        } catch (error) {
          if (!(error instanceof ProviderUnavailable)) throw error;
          addUsage(cell, error.usage);
          spentCents += error.usage.costCents;
          for (const field of request.fields) fail(field.path, [error.reason], { detail: error.message, receiptId: error.receiptId });
          if (error.stopRun) {
            stoppedBy = "provider_refused";
            break units;
          }
          continue;
        }
        addUsage(cell, result.usage);
        spentCents += result.usage.costCents;

        const passing = new Map<string, string>();
        const checksByPath = new Map<string, CheckResult[]>();
        for (const field of request.fields) {
          const text = result.texts[field.path];
          const meta = { provider: result.provider, model: result.model, receiptId: result.receiptId };
          if (typeof text !== "string" || text.trim() === "") {
            fail(field.path, ["no_output"], { ...meta, detail: "the provider returned no text for this path" });
            continue;
          }
          const checks = runDraftChecks({ unit, field: byPath.get(field.path)!, locale, renderings: localeRenderings }, text);
          const failed = checks.filter((c) => !c.passed).map((c) => c.id);
          if (failed.length > 0) fail(field.path, failed, { ...meta, draft: text, checks });
          else {
            passing.set(field.path, text);
            checksByPath.set(field.path, checks);
          }
        }
        if (passing.size === 0) continue;

        const back = buildBackTranslateRequest(unit, locale, passing);
        assertContentOnlyRequest(back, unit, { drafts: passing });
        cell.backTranslationCalls += 1;
        let backResult: ProviderResult;
        try {
          backResult = await input.provider.backTranslate(back);
        } catch (error) {
          if (!(error instanceof ProviderUnavailable)) throw error;
          addUsage(cell, error.usage);
          spentCents += error.usage.costCents;
          for (const [path, text] of passing) {
            fail(path, [error.reason], { draft: text, checks: checksByPath.get(path), detail: `back-translation: ${error.message}`, provider: result.provider, model: result.model, receiptId: result.receiptId });
          }
          if (error.stopRun) {
            stoppedBy = "provider_refused";
            break units;
          }
          continue;
        }
        addUsage(cell, backResult.usage);
        spentCents += backResult.usage.costCents;

        for (const [path, text] of passing) {
          const field = byPath.get(path)!;
          const backText = backResult.texts[path];
          const check: CheckResult = backText
            ? backTranslationCheck(field, backText)
            : { id: "back_translation", passed: false, detail: "the provider returned no back-translation" };
          const checks = [...checksByPath.get(path)!, check];
          const meta = { provider: result.provider, model: result.model, receiptId: result.receiptId, draft: text, backTranslation: backText ?? null, checks };
          if (!check.passed) {
            fail(path, ["back_translation"], meta);
            continue;
          }
          const variant: FieldVariant = {
            text,
            sourceHash: field.sourceHash,
            status: "machine_draft",
            origin: "machine",
            provider: result.provider,
            model: result.model,
            draftedAt: now().toISOString(),
            reviewer: null,
            reviewedAt: null,
          };
          const problems = fieldVariantProblems(variant);
          if (problems.length > 0) {
            fail(path, ["invalid_record"], { ...meta, detail: problems.join("; ") });
            continue;
          }
          // Store in the shard that already holds the unit, or its default shard.
          const located = where.get(locale)!;
          const byKey = working.get(locale)!;
          const key = located.get(`${unit.domain}\u0000${unit.unitId}`) ?? `${unit.domain}/${defaultShard(unit)}`;
          let file = byKey.get(key);
          if (!file) {
            file = { schema: CONTENT_VARIANTS_SCHEMA, locale, domain: unit.domain, shard: key.slice(unit.domain.length + 1), units: {} };
            byKey.set(key, file);
          }
          // K-T4: a new item unit starts with its placement block (draft review,
          // uncalibrated for this locale); only the review console moves it on.
          file.units[unit.unitId] ??=
            unit.domain === "items" ? { fields: {}, placement: initialPlacementState(locale) } : { fields: {} };
          file.units[unit.unitId].fields[path] = variant;
          located.set(`${unit.domain}\u0000${unit.unitId}`, key);
          changed.add(`${locale}\u0000${key}`);
          cell.passed += 1;
          drafts.push({ domain: unit.domain, unitId: unit.unitId, locale, path, text, provider: result.provider, model: result.model, route: result.route, receiptId: result.receiptId, backTranslation: backText!, checks });
        }
      }
    }
  }

  // 4. Prove nothing was reviewed, and validate what would be written.
  const files = new Map<string, VariantFile[]>();
  for (const locale of locales) {
    files.set(locale, [...working.get(locale)!.values()].map(normalized).sort((a, b) => fileName(a).localeCompare(fileName(b))));
  }
  const after = [...files.values()].flat();
  const writes = reviewWrites(before, after);
  const reviewerSet = drafts.length > 0 && after.some((f) => Object.values(f.units).some((u) => Object.values(u.fields).some((v) => v.status === "machine_draft" && (v.reviewer !== null || v.reviewedAt !== null))));
  if (writes.length > 0 || reviewerSet) {
    throw new TranslationRunAborted("review_write", `the run would have written ${writes.length} review(s); nothing was written`);
  }
  for (const locale of locales) {
    const errors = validationErrors(locale, files.get(locale)!, input.units);
    if (errors.length > 0) throw new TranslationRunAborted("invalid_record", `the ${locale} files would not validate after the run; nothing was written`, errors);
  }

  // 5. The summary (step 7).
  for (const change of staleChanges) {
    const unit = input.units.get(change.domain)?.get(change.unitId);
    if (unit) cellFor(change.locale, unit).markedStale += 1;
  }
  const cellList = [...cells.values()].sort(
    (a, b) => a.locale.localeCompare(b.locale) || a.domain.localeCompare(b.domain) || (a.subject ?? "").localeCompare(b.subject ?? ""),
  );
  const totals = emptyCounters();
  for (const cell of cellList) for (const k of Object.keys(totals) as Array<keyof RunCounters>) totals[k] += cell[k];
  totals.units = processed;
  const failedByCheck: Record<string, number> = {};
  for (const failure of failures) for (const id of failure.failed) failedByCheck[id] = (failedByCheck[id] ?? 0) + 1;
  const ordered = Object.fromEntries(
    [...CHECK_IDS, "no_output", "provider_unavailable", "route_not_allowed", "invalid_record"].filter((id) => failedByCheck[id]).map((id) => [id, failedByCheck[id]]),
  );
  if (stoppedBy === null && input.limitUnits != null && processed < input.plan.queue.length) stoppedBy = "limit";
  const summary: TranslationRunSummary = {
    schema: TRANSLATION_RUN_SCHEMA,
    runId,
    mode: input.mode,
    provider: input.provider.id,
    startedAt: startedAt.toISOString(),
    finishedAt: now().toISOString(),
    limits: { units: input.limitUnits ?? null, maxCostCents: input.maxCostCents ?? null, selfHostedOnly: input.selfHostedOnly === true },
    stoppedBy,
    totals: { ...totals, unitsQueued: input.plan.queue.length, skipped: { ...input.plan.counts }, failedByCheck: ordered, reviewWrites: 0 },
    cells: cellList,
  };

  const changedList = [...changed].map((k) => {
    const [locale, key] = k.split("\u0000");
    const slash = key.indexOf("/");
    return { locale, domain: key.slice(0, slash) as ContentDomain, shard: key.slice(slash + 1) };
  });
  return { runId, summary, files, changed: changedList, drafts, failures, staleChanges };
}
