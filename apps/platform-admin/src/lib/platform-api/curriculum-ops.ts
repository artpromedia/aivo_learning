import "server-only";
import { readPlatformSession } from "@/lib/auth/session";
import { validatePlatformClaims } from "@/lib/auth/claims";
import { isJwtExpired, mintPlatformServiceToken } from "@/lib/auth/mint";
import { serviceBaseUrl } from "./service-registry";
import { SESSION } from "@/lib/env";

/**
 * Curriculum alignment ops feed (ADR 0013). Server-side read of identity-svc's
 * PLATFORM_ADMIN-gated `/api/platform/curriculum-ops` aggregate: parse-job
 * queues (incl. dead-letter with lastError), cross-tenant coverage/fallback
 * counts (counts only — never learner names), stale sources and low-confidence
 * parsed versions. Kept out of server.ts so the giant reads module stays
 * untouched; same minted-token transport, same honest-unavailable contract
 * (`ok:false` + nulls — a failed read never renders as real zeros).
 */

export interface CurriculumOpsJob {
  id: string;
  tenantId: string | null;
  documentId: string;
  status: string;
  attempts: number;
  maxAttempts: number;
  nextAttemptAt: string | null;
  lastError: string | null;
  updatedAt: string | null;
  fileName: string | null;
}

export interface CurriculumOpsStaleSource {
  id: string;
  tenantId: string | null;
  authorityType: string;
  authorityName: string;
  verificationStatus: string;
  updatedAt: string | null;
}

export interface CurriculumOpsLowConfidenceVersion {
  versionId: string;
  tenantId: string | null;
  title: string;
  subject: string;
  status: string;
  minConfidence: number | null;
  avgConfidence: number | null;
  units: number;
}

export interface CurriculumOpsFeed {
  ok: boolean;
  jobs: { byStatus: Record<string, number>; problems: CurriculumOpsJob[] };
  versions: { byStatus: Record<string, number> };
  assignments: Array<{ scopeType: string; status: string; count: number }>;
  coverage: { learners: number | null; covered: number | null; fallback: number | null };
  staleSources: CurriculumOpsStaleSource[];
  lowConfidenceVersions: CurriculumOpsLowConfidenceVersion[];
}

const EMPTY: CurriculumOpsFeed = {
  ok: false,
  jobs: { byStatus: {}, problems: [] },
  versions: { byStatus: {} },
  assignments: [],
  // null, not 0 — unavailability must never masquerade as a measurement.
  coverage: { learners: null, covered: null, fallback: null },
  staleSources: [],
  lowConfidenceVersions: [],
};

const str = (v: unknown, d = ""): string => (v == null ? d : String(v));
const strOrNull = (v: unknown): string | null => (v == null ? null : String(v));
const num = (v: unknown): number => Number(v ?? 0);
const numOrNull = (v: unknown): number | null => (v == null ? null : Number(v));
const counts = (v: unknown): Record<string, number> => {
  const out: Record<string, number> = {};
  if (v && typeof v === "object") {
    for (const [k, n] of Object.entries(v as Record<string, unknown>)) out[k] = num(n);
  }
  return out;
};

export async function getCurriculumOpsFeed(): Promise<CurriculumOpsFeed> {
  const base = serviceBaseUrl("identity");
  if (!base) return EMPTY;
  const session = await readPlatformSession();
  const verdict = validatePlatformClaims(session, {
    audience: SESSION.audience,
    issuer: SESSION.issuer,
  });
  if (!verdict.ok || !session) return EMPTY;
  let bearer = session.accessToken;
  if (isJwtExpired(bearer)) {
    const minted = await mintPlatformServiceToken(session);
    if (minted) bearer = minted;
  }
  if (!bearer) return EMPTY;

  let wire: any;
  try {
    const res = await fetch(`${base}/api/platform/curriculum-ops`, {
      headers: {
        accept: "application/json",
        authorization: `Bearer ${bearer}`,
        "x-aivo-user": session.userId,
        "x-aivo-active-role": session.role,
        "x-aivo-surface": "platform-admin",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return EMPTY;
    wire = await res.json();
  } catch {
    return EMPTY;
  }

  try {
    const validCount = (value: unknown) => typeof value === "number" && Number.isFinite(value) && value >= 0;
    if (!wire?.jobs?.byStatus || typeof wire.jobs.byStatus !== "object" || Array.isArray(wire.jobs.byStatus) ||
        !wire?.versions?.byStatus || typeof wire.versions.byStatus !== "object" || Array.isArray(wire.versions.byStatus) ||
        ![wire.jobs.problems, wire.assignments, wire.staleSources, wire.lowConfidenceVersions].every(Array.isArray) ||
        ![...Object.values(wire.jobs.byStatus), ...Object.values(wire.versions.byStatus)].every(validCount) ||
        !wire.assignments.every((row: any) => validCount(row?.count)) ||
        !wire.jobs.problems.every((row: any) => row && typeof row.id === "string" && validCount(row.attempts) && validCount(row.maxAttempts)) ||
        !wire.lowConfidenceVersions.every((row: any) => validCount(row?.units))) return EMPTY;
    return {
      ok: true,
      jobs: {
        byStatus: counts(wire?.jobs?.byStatus),
        problems: (Array.isArray(wire?.jobs?.problems) ? wire.jobs.problems : []).map((r: any) => ({
          id: str(r.id),
          tenantId: strOrNull(r.tenantId),
          documentId: str(r.documentId),
          status: str(r.status, "pending"),
          attempts: num(r.attempts),
          maxAttempts: num(r.maxAttempts),
          nextAttemptAt: strOrNull(r.nextAttemptAt),
          lastError: strOrNull(r.lastError),
          updatedAt: strOrNull(r.updatedAt),
          fileName: strOrNull(r.fileName),
        })),
      },
      versions: { byStatus: counts(wire?.versions?.byStatus) },
      assignments: (Array.isArray(wire?.assignments) ? wire.assignments : []).map((r: any) => ({
        scopeType: str(r.scopeType),
        status: str(r.status),
        count: num(r.count),
      })),
      coverage: {
        learners: numOrNull(wire?.coverage?.learners),
        covered: numOrNull(wire?.coverage?.covered),
        fallback: numOrNull(wire?.coverage?.fallback),
      },
      staleSources: (Array.isArray(wire?.staleSources) ? wire.staleSources : []).map((r: any) => ({
        id: str(r.id),
        tenantId: strOrNull(r.tenantId),
        authorityType: str(r.authorityType),
        authorityName: str(r.authorityName),
        verificationStatus: str(r.verificationStatus, "unverified"),
        updatedAt: strOrNull(r.updatedAt),
      })),
      lowConfidenceVersions: (Array.isArray(wire?.lowConfidenceVersions)
        ? wire.lowConfidenceVersions
        : []
      ).map((r: any) => ({
        versionId: str(r.versionId),
        tenantId: strOrNull(r.tenantId),
        title: str(r.title),
        subject: str(r.subject),
        status: str(r.status),
        minConfidence: numOrNull(r.minConfidence),
        avgConfidence: numOrNull(r.avgConfidence),
        units: num(r.units),
      })),
    };
  } catch {
    return EMPTY;
  }
}
