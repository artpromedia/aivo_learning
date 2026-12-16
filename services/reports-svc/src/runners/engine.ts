/**
 * Run engine (Sprint 10): validate params → check scope/tenant access → cache
 * lookup → resolve rows → capture lineage → encode the requested format →
 * store the artifact in object storage → persist the run row. Runs inline by
 * default (fast on the seeded dataset, well under the 30s DoD budget); the
 * same `executeRun` is what a BullMQ worker calls per format when REDIS_URL
 * is configured (see ./queue.ts).
 *
 * Persistence goes through the injected ReportsRepository (Postgres in
 * production) — run rows are written per-transition, never as a whole-store
 * snapshot. Artifact bytes go to lib/report-artifact-store; the run row keeps
 * only artifactRef + artifactChecksum.
 */
import type { ReportDefinition, ReportFormat, ReportScope } from "../registry/types.js";
import { scopeAllows } from "../registry/index.js";
import { getReportDataSource, type ReportDataSource } from "../registry/data-source.js";
import { captureLineage } from "../lineage.js";
import { cacheKeyOf, runId as newRunId, type ReportRun } from "../domain.js";
import type { ReportsRepository } from "../repository.js";
import { putReportArtifact } from "../lib/report-artifact-store.js";
import { encodeCsv, encodeJson, encodeParquet, FORMAT_META } from "./formats.js";
import { renderReportPdf, resolveReportLocale, type Branding, type ReportLocale } from "./pdf.js";

export interface ValidateResult {
  ok: boolean;
  params: Record<string, unknown>;
  errors: string[];
}

export function validateParams(
  def: ReportDefinition,
  raw: Record<string, unknown>,
): ValidateResult {
  const errors: string[] = [];
  const params: Record<string, unknown> = {};
  for (const p of def.params) {
    let value = raw[p.name];
    if (value === undefined || value === "") {
      if (p.default !== undefined) value = p.default;
      else if (p.required) {
        errors.push(`Missing required param "${p.name}"`);
        continue;
      } else {
        continue;
      }
    }
    switch (p.type) {
      case "number": {
        const n = Number(value);
        if (Number.isNaN(n)) errors.push(`Param "${p.name}" must be a number`);
        else params[p.name] = n;
        break;
      }
      case "boolean":
        params[p.name] = value === true || value === "true";
        break;
      case "date": {
        const d = new Date(String(value));
        if (Number.isNaN(d.getTime())) errors.push(`Param "${p.name}" must be a date`);
        else params[p.name] = d.toISOString();
        break;
      }
      case "enum":
        if (p.options && !p.options.includes(String(value))) {
          errors.push(`Param "${p.name}" must be one of ${p.options.join(", ")}`);
        } else params[p.name] = String(value);
        break;
      case "tenantId":
      case "string":
      default:
        params[p.name] = String(value);
    }
  }
  return { ok: errors.length === 0, params, errors };
}

export interface RunInput {
  def: ReportDefinition;
  rawParams: Record<string, unknown>;
  format?: ReportFormat;
  tenantId: string | null;
  allowedTenantIds: string[];
  callerScope: ReportScope;
  requestedBy: string;
  /** Persistence seam — Postgres-backed in production. */
  repo: ReportsRepository;
  branding?: Branding;
  /** F7: the reader's language (validated by resolveReportLocale; anything
   *  unsupported is English). Takes precedence over branding.locale. */
  locale?: string;
  now?: () => number;
  /** Data source resolvers read from. Defaults to the process source
   *  (seed in dev/test, fail-closed service source in production). */
  dataSource?: ReportDataSource;
}

export type RunOutcome =
  | { ok: true; run: ReportRun }
  | { ok: false; status: number; code: string; errors?: string[] };

/**
 * Validate + authorize a run request without executing it. Returns the prepared
 * params + format + cacheKey, or an error outcome. Used by the route so quota
 * is only charged for a request that will actually run. Pure — needs no
 * repository, so `repo` is optional here.
 */
export function prepareRun(input: Omit<RunInput, "repo"> & Partial<Pick<RunInput, "repo">>):
  | { ok: false; status: number; code: string; errors?: string[] }
  | {
      ok: true;
      format: ReportFormat;
      params: Record<string, unknown>;
      cacheKey: string;
      locale: ReportLocale;
    } {
  const { def } = input;

  // Scope: caller may only run a report whose scope ≤ their role's scope.
  if (!scopeAllows(input.callerScope, def.scopes)) {
    return { ok: false, status: 403, code: "SCOPE_FORBIDDEN" };
  }

  const validation = validateParams(def, input.rawParams);
  if (!validation.ok) {
    return { ok: false, status: 400, code: "INVALID_PARAMS", errors: validation.errors };
  }

  // Tenant-access: any tenantId param must be within the caller's allow-list.
  const tenantParam = def.params.find((p) => p.type === "tenantId");
  if (tenantParam) {
    const requested = String(validation.params[tenantParam.name] ?? "");
    if (requested && !input.allowedTenantIds.includes(requested)) {
      return { ok: false, status: 403, code: "TENANT_FORBIDDEN" };
    }
  }

  const format = input.format ?? def.defaultFormat;
  if (!FORMAT_META[format]) {
    return { ok: false, status: 400, code: "INVALID_FORMAT" };
  }

  // F7: a PDF's bytes depend on its language, so the language is part of its
  // cache identity (an English PDF is never served to an Arabic request).
  const locale = resolveReportLocale(input.locale ?? input.branding?.locale);
  const cacheKey = cacheKeyOf(
    "tenant-scope.v2/" + def.id,
    validation.params,
    input.tenantId,
    format,
    format === "pdf" ? locale : undefined,
  );
  return { ok: true, format, params: validation.params, cacheKey, locale };
}

/** Execute a fully-prepared run (resolve + encode + store artifact + persist). */
export async function executeRun(
  input: RunInput,
  prepared: { format: ReportFormat; params: Record<string, unknown>; cacheKey: string; locale?: string },
): Promise<ReportRun> {
  const { repo, def } = input;
  const now = input.now ?? Date.now;

  // Cache hit → record a new (cached) run pointing at the prior artifact.
  const hit = await repo.getCache(prepared.cacheKey);
  if (hit && hit.expiresAt > now()) {
    const prior = await repo.getRun(hit.runId);
    if (prior && prior.status === "succeeded") {
      const cachedRun: ReportRun = {
        ...prior,
        id: newRunId(),
        cached: true,
        requestedBy: input.requestedBy,
        createdAt: new Date(now()).toISOString(),
        completedAt: new Date(now()).toISOString(),
        version: 1,
      };
      await repo.createRun(cachedRun);
      return cachedRun;
    }
  }

  const run: ReportRun = {
    id: newRunId(),
    reportId: def.id,
    tenantId: input.tenantId,
    format: prepared.format,
    params: prepared.params,
    status: "running",
    rowCount: null,
    error: null,
    lineage: null,
    cacheKey: prepared.cacheKey,
    cached: false,
    requestedBy: input.requestedBy,
    createdAt: new Date(now()).toISOString(),
    completedAt: null,
    artifactRef: null,
    artifactChecksum: null,
    artifactContentType: null,
    artifactExtension: null,
    version: 1,
  };
  await repo.createRun(run);

  try {
    const result = await def.resolve({
      params: prepared.params,
      allowedTenantIds: input.allowedTenantIds,
      callerScope: input.callerScope,
      dataSource: input.dataSource ?? getReportDataSource(),
    });
    const encoded = await encode(def, prepared.format, result.rows, {
      ...input.branding,
      locale: resolveReportLocale(prepared.locale ?? input.locale ?? input.branding?.locale),
    });
    const stored = await putReportArtifact(
      `${def.id}/${run.id}.${encoded.extension}`,
      encoded.buffer,
      encoded.contentType,
    );
    const updated = await repo.updateRun(run.id, run.version, {
      status: "succeeded",
      rowCount: result.rows.length,
      lineage: captureLineage(def, prepared.params, result.sources),
      completedAt: new Date(now()).toISOString(),
      artifactRef: stored.storageRef,
      artifactChecksum: stored.checksum,
      artifactContentType: encoded.contentType,
      artifactExtension: encoded.extension,
    });
    await repo.putCache(prepared.cacheKey, run.id, now() + def.cacheTtl * 1000);
    return updated;
  } catch (err) {
    return repo.updateRun(run.id, run.version, {
      status: "failed",
      error: (err as Error).message,
      completedAt: new Date(now()).toISOString(),
    });
  }
}

async function encode(
  def: ReportDefinition,
  format: ReportFormat,
  rows: Array<Record<string, unknown>>,
  branding: Branding | undefined,
): Promise<{ buffer: Buffer; contentType: string; extension: string }> {
  const meta = FORMAT_META[format];
  if (format === "csv") return { buffer: encodeCsv(def.columns, rows), ...meta };
  if (format === "json") return { buffer: encodeJson(def.columns, rows), ...meta };
  if (format === "parquet") return { buffer: encodeParquet(def.columns, rows), ...meta };
  // pdf
  const pdf = await renderReportPdf(def.title, def.columns, rows, branding ?? {});
  return { buffer: pdf.buffer, contentType: pdf.contentType, extension: meta.extension };
}
