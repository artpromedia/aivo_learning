import "server-only";
import { programReadPath } from "@/lib/platform-api/intel-program-path";
import { svcJsonMeta } from "@/lib/platform-api/server";
import type { OverviewSourceResult } from "@/lib/platform-api/types";

/**
 * Dataset release-family read (CC-28) — the versioned releases model-serving-svc
 * exposes from the 0256 registry: family, manifest kind, status, approval
 * state, gate summary, storage identity and revocation / deletion flags. An
 * OUTCOME-PRESERVING read: a route the service does not serve yet is
 * `unavailable` + a named reason code, never an invented empty registry.
 * The registry holds METADATA only, and so does this reader — never a
 * record, never text. NO fixtures in this module.
 */

export const DATASET_RELEASES_PATH = "/model-program/dataset-releases";
export const DATASET_RELEASES_NOT_SERVED = "DATASET_RELEASES_ENDPOINT_NOT_SERVED";

export const RELEASE_FAMILY_IDS = [
  "curriculum_reference_graph",
  "aivo_educore_sft",
  "aivo_embed_pairs",
  "aivo_kt_event_sequences",
  "aivo_policy_logged_decisions",
  "evaluation_only_suites",
] as const;

export interface ReleaseGateCounts {
  pass: number;
  fail: number;
  notRun: number;
  total: number;
}

export interface DatasetReleaseRow {
  releaseId: string;
  family: string;
  manifestKind: string;
  datasetName: string;
  datasetVersion: string;
  /** released | active | superseded | rolled_back | revoked | deleted */
  status: string;
  /** pending | approved */
  approvalState: string;
  recordCount: number | null;
  shardCount: number | null;
  approvalCount: number | null;
  consumerCount: number | null;
  gates: ReleaseGateCounts;
  storeKind: string | null;
  principal: string | null;
  storagePrefix: string | null;
  /** sha256:… of the release manifest the approvers signed. */
  releaseManifestDigest: string | null;
  containsRevokedSource: boolean;
  containsDeletedRecords: boolean;
  deletedRecordCount: number | null;
  releasedAt: string | null;
  /** wall-clock | override — how the release clock was obtained (signed manifest). */
  clockSource: string | null;
  seededAt: string | null;
}

export interface DatasetReleasesView {
  releases: DatasetReleaseRow[];
  families: string[];
}

const rows = (w: unknown, ...keys: string[]): unknown[] => {
  const obj = (w ?? {}) as Record<string, unknown>;
  for (const k of keys) if (Array.isArray(obj[k])) return obj[k] as unknown[];
  return [];
};
const str = (v: unknown, d = ""): string => (v == null ? d : String(v));
const strOrNull = (v: unknown): string | null => (v == null ? null : String(v));
const numOrNull = (v: unknown): number | null => (v == null ? null : Number(v));
const bool = (v: unknown): boolean => v === true || v === "true";

function gateCounts(v: unknown): ReleaseGateCounts {
  const out: ReleaseGateCounts = { pass: 0, fail: 0, notRun: 0, total: 0 };
  if (v && typeof v === "object" && !Array.isArray(v)) {
    for (const entry of Object.values(v as Record<string, unknown>)) {
      const status = str((entry as Record<string, unknown> | null)?.status);
      out.total += 1;
      if (status === "pass") out.pass += 1;
      else if (status === "fail") out.fail += 1;
      else out.notRun += 1;
    }
  }
  return out;
}

function adapt(body: unknown): DatasetReleasesView {
  const b = body as Record<string, unknown>;
  return {
    families: rows(b, "families").map((f) => str(f)),
    releases: rows(b, "releases").map((x) => {
      const r = x as Record<string, unknown>;
      return {
        releaseId: str(r.release_id ?? r.releaseId),
        family: str(r.family, "unknown"),
        manifestKind: str(r.manifest_kind ?? r.manifestKind),
        datasetName: str(r.dataset_name ?? r.datasetName),
        datasetVersion: str(r.dataset_version ?? r.datasetVersion),
        status: str(r.status, "released"),
        approvalState: str(r.approval_state ?? r.approvalState, "pending"),
        recordCount: numOrNull(r.record_count ?? r.recordCount),
        shardCount: numOrNull(r.shard_count ?? r.shardCount),
        approvalCount: numOrNull(r.approval_count ?? r.approvalCount),
        consumerCount: numOrNull(r.consumer_count ?? r.consumerCount),
        gates: gateCounts(r.gate_summary ?? r.gateSummary),
        storeKind: strOrNull(r.store_kind ?? r.storeKind),
        principal: strOrNull(r.principal),
        storagePrefix: strOrNull(r.storage_prefix ?? r.storagePrefix),
        releaseManifestDigest: strOrNull(r.release_manifest_digest ?? r.releaseManifestDigest),
        containsRevokedSource: bool(r.contains_revoked_source ?? r.containsRevokedSource),
        containsDeletedRecords: bool(r.contains_deleted_records ?? r.containsDeletedRecords),
        deletedRecordCount: numOrNull(r.deleted_record_count ?? r.deletedRecordCount),
        releasedAt: strOrNull(r.released_at ?? r.releasedAt),
        clockSource: strOrNull(r.clock_source ?? r.clockSource),
        seededAt: strOrNull(r.seeded_at ?? r.seededAt),
      };
    }),
  };
}

export async function getDatasetReleases(): Promise<OverviewSourceResult<DatasetReleasesView>> {
  const readAt = new Date().toISOString();
  const base = { source: "model-serving-svc · dataset releases (0256)", readAt };
  const meta = await svcJsonMeta("model-serving", programReadPath(DATASET_RELEASES_PATH));
  if (!meta.ok) {
    if (meta.reason === "forbidden") {
      return { ...base, state: "permission_limited", data: null, reasonCode: "forbidden", retryable: false };
    }
    if (meta.reason === "unconfigured") {
      return { ...base, state: "not_configured", data: null, reasonCode: "service_url_unset", retryable: false };
    }
    if (meta.reason === "http_404") {
      // The registry tables exist (0256); the read route is not served by this deployment.
      return { ...base, state: "unavailable", data: null, reasonCode: DATASET_RELEASES_NOT_SERVED, retryable: false };
    }
    return { ...base, state: "unavailable", data: null, reasonCode: meta.reason, retryable: true };
  }
  try {
    const data = adapt(meta.body);
    return { ...base, state: data.releases.length === 0 ? "empty" : "ok", data };
  } catch {
    return { ...base, state: "unavailable", data: null, reasonCode: "adapter_error", retryable: true };
  }
}
