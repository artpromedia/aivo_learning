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
  governanceSubscribers,
  httpGovernanceFetch,
  type GovernanceFetch,
  type Subscriber,
  type SubscriberResult,
} from "./subscribers.js";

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

/** Assemble subscriber results into a portable, Art. 20-shaped bundle. */
export function assembleExportBundle(
  req: ExportRequest,
  results: SubscriberResult[],
  now: Date = new Date(),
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
    },
    data,
  };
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
  opts: { subscribers?: Subscriber[]; fetchImpl?: GovernanceFetch; now?: Date } = {},
): Promise<ExportBundle> {
  const subscribers = opts.subscribers ?? governanceSubscribers();
  const fetchImpl = opts.fetchImpl ?? httpGovernanceFetch;
  const body = {
    subjectId: req.subjectId,
    subjectType: req.subjectType ?? "learner",
    tenantId: req.tenantId ?? null,
    dsarId: req.dsarId ?? null,
    regulation: req.regulation ?? "gdpr",
    scope: req.scope ?? {},
  };
  const results = await Promise.all(
    subscribers.map((s) => fetchImpl(s, "/__governance/export", body)),
  );
  return assembleExportBundle(req, results, opts.now);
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
