/**
 * Data-portability export orchestrator (GDPR Art. 20, Sprint 5).
 *
 * Fans `subject.export.requested` out to every subscriber's
 * `POST /__governance/export`, collects each service's structured JSON
 * payload, and assembles a single portable bundle with a manifest. The
 * bundle is machine-readable, structured JSON — the format the privacy DoD
 * check validates.
 *
 * The dispatcher is injected for unit testing.
 */
import {
  REQUIRED_OWNER_NAMES,
  governanceSubscribers,
  httpGovernanceFetch,
  type GovernanceFetch,
  type Subscriber,
  type SubscriberResult,
} from "./subscribers.js";
import { dispatchWithRetry, type FanoutOptions } from "./erasure.js";

export interface ExportRequest {
  subjectId: string;
  subjectType?: string;
  tenantId?: string | null;
  subjectEmail?: string | null;
  dsarId?: string;
  /** Regulation whose legal scope the bundle satisfies (ferpa|gdpr|ccpa). */
  regulation?: string;
  /** Legal scope actually included (services, dataClasses, exclusions) —
   *  forwarded to every subscriber so class filtering happens at the source. */
  scope?: Record<string, unknown>;
}

export interface ExportManifest {
  format: "json";
  schemaVersion: string;
  generatedAt: string;
  subjectId: string;
  subjectType: string;
  /** Regulation this export satisfies (e.g. "GDPR Art. 20", "FERPA"). */
  regulation: string;
  services: string[];
  recordCounts: Record<string, number>;
  failedServices: string[];
  /**
   * The data-owner manifest this bundle was measured against, and the
   * required owners that never returned a valid receipt (GL-F02). A bundle
   * with `complete: false` is a PARTIAL export: it may be delivered only
   * when explicitly labelled as such, and never satisfies the full-scope
   * request on its own.
   */
  requiredServices: string[];
  missingServices: string[];
  complete: boolean;
  /** Per-service payload digests (set when the bundle is persisted). */
  files?: { name: string; bytes: number; sha256: string }[];
  /** Legal scope actually included. */
  scope?: Record<string, unknown>;
  dsarId?: string | null;
  generatedBy?: string;
}

export interface ExportBundle {
  manifest: ExportManifest;
  /** service name -> that service's structured JSON payload. */
  data: Record<string, unknown>;
}

export const EXPORT_SCHEMA_VERSION = "1.0";

/**
 * Assemble subscriber results into a portable, Art. 20-shaped bundle.
 *
 * `requiredServices` declares which owners a COMPLETE bundle must include;
 * anything absent or failed lands in `missingServices` and clears
 * `complete`, so the fulfillment route cannot mistake a partial fan-out for
 * a satisfied portability request.
 */
export function assembleExportBundle(
  req: ExportRequest,
  results: SubscriberResult[],
  now: Date = new Date(),
  requiredServices: readonly string[] = REQUIRED_OWNER_NAMES,
): ExportBundle {
  const data: Record<string, unknown> = {};
  const recordCounts: Record<string, number> = {};
  const services: string[] = [];
  const failedServices: string[] = [];

  for (const r of results.slice().sort((a, b) => a.service.localeCompare(b.service))) {
    if (r.ok) {
      data[r.service] = r.bundle ?? {};
      services.push(r.service);
      recordCounts[r.service] = Object.values(r.counts).reduce((s, n) => s + n, 0);
    } else {
      failedServices.push(r.service);
    }
  }

  const confirmed = new Set(services);
  const missingServices = [...requiredServices].filter((name) => !confirmed.has(name));

  return {
    manifest: {
      format: "json",
      schemaVersion: EXPORT_SCHEMA_VERSION,
      generatedAt: now.toISOString(),
      subjectId: req.subjectId,
      subjectType: req.subjectType ?? "learner",
      regulation:
        req.regulation === "ferpa" ? "FERPA" : req.regulation === "ccpa" ? "CCPA/CPRA" : "GDPR Art. 20",
      services,
      recordCounts,
      failedServices,
      requiredServices: [...requiredServices],
      missingServices,
      // Zero confirmed owners is never "complete" — the pre-fix assembler
      // produced a valid-looking empty bundle in exactly that case.
      complete: services.length > 0 && failedServices.length === 0 && missingServices.length === 0,
    },
    data,
  };
}

export interface ExportCompleteness {
  complete: boolean;
  failedServices: string[];
  missingServices: string[];
  reasons: string[];
}

/**
 * The gate the DSAR fulfillment route applies before storing a `ready`
 * artifact: an incomplete or Art.20-invalid bundle must not be published as
 * a fulfilled full-scope export.
 */
export function exportCompleteness(bundle: ExportBundle): ExportCompleteness {
  const failedServices = bundle.manifest.failedServices ?? [];
  const missingServices = bundle.manifest.missingServices ?? [];
  const reasons: string[] = [];
  if ((bundle.manifest.services ?? []).length === 0) {
    reasons.push("no data owner returned a valid export receipt");
  }
  if (failedServices.length > 0) {
    reasons.push(`owners failed: ${failedServices.join(", ")}`);
  }
  if (missingServices.length > 0) {
    reasons.push(`required owners absent from the fan-out: ${missingServices.join(", ")}`);
  }
  return { complete: reasons.length === 0, failedServices, missingServices, reasons };
}

export interface Art20Validation {
  valid: boolean;
  errors: string[];
}

/**
 * Validate a bundle against the GDPR Art. 20 portability format checks:
 * machine-readable (JSON-serializable), structured (manifest + data), and
 * carrying the provenance fields a data subject needs. Used by the privacy
 * DoD test and before handing a bundle to a requester.
 */
export function validateArt20Bundle(bundle: unknown): Art20Validation {
  const errors: string[] = [];
  const b = bundle as Partial<ExportBundle> | null;
  if (!b || typeof b !== "object") {
    return { valid: false, errors: ["bundle is not an object"] };
  }
  const m = b.manifest;
  if (!m || typeof m !== "object") {
    errors.push("missing manifest");
  } else {
    if (m.format !== "json") errors.push("manifest.format must be 'json'");
    if (!m.generatedAt || Number.isNaN(Date.parse(m.generatedAt)))
      errors.push("manifest.generatedAt must be an ISO timestamp");
    if (!m.subjectId) errors.push("manifest.subjectId is required");
    if (!Array.isArray(m.services)) errors.push("manifest.services must be an array");
    if (!m.regulation) errors.push("manifest.regulation is required");
  }
  if (!b.data || typeof b.data !== "object") {
    errors.push("missing data object");
  }
  // A bundle that does not carry its own completeness verdict cannot be
  // reasoned about downstream, so its absence is a validation error rather
  // than an implicit "complete".
  if (m && typeof m === "object") {
    if (typeof m.complete !== "boolean") errors.push("manifest.complete must be a boolean");
    if (!Array.isArray(m.requiredServices)) errors.push("manifest.requiredServices must be an array");
    if (!Array.isArray(m.missingServices)) errors.push("manifest.missingServices must be an array");
  }
  // Machine-readable: must round-trip through JSON without throwing.
  try {
    JSON.parse(JSON.stringify(bundle));
  } catch {
    errors.push("bundle is not JSON-serializable");
  }
  return { valid: errors.length === 0, errors };
}

export async function runExportFanout(
  req: ExportRequest,
  opts: FanoutOptions & { now?: Date } = {},
): Promise<ExportBundle> {
  const subscribers = opts.subscribers ?? governanceSubscribers();
  const fetchImpl = opts.fetchImpl ?? httpGovernanceFetch;
  const requiredServices = opts.requiredServices ?? REQUIRED_OWNER_NAMES;
  const maxRetries = opts.maxRetries ?? 2;
  const retryBaseMs = opts.retryBaseMs ?? 250;
  const body = {
    subjectId: req.subjectId,
    subjectType: req.subjectType ?? "learner",
    tenantId: req.tenantId ?? null,
    dsarId: req.dsarId ?? null,
    regulation: req.regulation ?? "gdpr",
    scope: req.scope ?? {},
  };
  const results = await Promise.all(
    subscribers.map((s) =>
      dispatchWithRetry(s, fetchImpl, "/__governance/export", body, maxRetries, retryBaseMs),
    ),
  );
  return assembleExportBundle(req, results, opts.now, requiredServices);
}

// ---------------------------------------------------------------------------
// Durable artifact serialization (PR3-P1-08).
// ---------------------------------------------------------------------------
import { createHash } from "node:crypto";

export interface SerializedArtifact {
  body: Buffer;
  /** Bundle-level sha256 over the canonical body. */
  checksum: string;
  /** Manifest with per-service file digests embedded. */
  manifest: ExportManifest;
}

/**
 * Serialize a bundle into its durable artifact body: canonical JSON with the
 * manifest carrying a per-service sha256 for every data file plus the
 * bundle-level checksum, so a recipient can verify integrity per part.
 */
export function serializeExportArtifact(
  bundle: ExportBundle,
  meta: { generatedBy?: string; scope?: Record<string, unknown>; dsarId?: string | null } = {},
): SerializedArtifact {
  const files = Object.entries(bundle.data)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([service, payload]) => {
      const bytes = Buffer.from(JSON.stringify(payload));
      return { name: `${service}.json`, bytes: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex") };
    });
  const manifest: ExportManifest = {
    ...bundle.manifest,
    files,
    ...(meta.scope ? { scope: meta.scope } : {}),
    ...(meta.dsarId !== undefined ? { dsarId: meta.dsarId } : {}),
    ...(meta.generatedBy ? { generatedBy: meta.generatedBy } : {}),
  };
  const body = Buffer.from(JSON.stringify({ manifest, data: bundle.data }, null, 2));
  const checksum = createHash("sha256").update(body).digest("hex");
  return { body, checksum, manifest };
}
