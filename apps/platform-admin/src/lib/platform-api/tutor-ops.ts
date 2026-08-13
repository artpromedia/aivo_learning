import "server-only";
import { svcJsonMeta, type SvcMeta } from "./server";
import type { OverviewSourceResult } from "./types";
import {
  adaptTutorOpsIncidents,
  adaptTutorOpsReadiness,
  adaptTutorTraceDetail,
  adaptTutorTraces,
  type TutorOpsIncident,
  type TutorOpsMatrix,
  type TutorTraceDetail,
  type TutorTraceRow,
} from "./tutor-ops-shared";

/**
 * Tutor Agent Operations feeds.
 * Design: Tutor Agent Operations console (design program Phase 5, honest MVP).
 *
 * Real backend: services/tutor-svc/src/routes/agentOps.ts (All-Tutors Agentic
 * Program Phase 10 ops surface, PLATFORM_ADMIN/service-gated). Every reader is
 * an OUTCOME-PRESERVING read in the shared `OverviewSourceResult` envelope:
 *   · a failed read is `unavailable` + machine reason code — never zeros;
 *   · a refused read is `permission_limited` with data withheld;
 *   · an unset TUTOR_SVC_URL is `not_configured`;
 *   · tutor-svc's own 503 ("matrix withheld") stays visibly unavailable.
 *
 * NO fixtures in this module — an ops console never renders invented control
 * or readiness state, in any environment.
 */

export * from "./tutor-ops-shared";

async function readTutorOps<T>(opts: {
  path: string;
  source: string;
  adapt: (w: unknown) => T;
  isEmpty?: (data: T) => boolean;
}): Promise<OverviewSourceResult<T>> {
  const readAt = new Date().toISOString();
  const base = { source: opts.source, readAt };
  const meta: SvcMeta = await svcJsonMeta("tutor", opts.path);
  if (!meta.ok) {
    if (meta.reason === "forbidden") {
      return { ...base, state: "permission_limited", data: null, reasonCode: "forbidden", retryable: false };
    }
    if (meta.reason === "unconfigured") {
      return { ...base, state: "not_configured", data: null, reasonCode: "service_url_unset", retryable: false };
    }
    return { ...base, state: "unavailable", data: null, reasonCode: meta.reason, retryable: true };
  }
  try {
    const data = opts.adapt(meta.body);
    const empty = opts.isEmpty ? opts.isEmpty(data) : Array.isArray(data) && data.length === 0;
    return { ...base, state: empty ? "empty" : "ok", data };
  } catch {
    return { ...base, state: "unavailable", data: null, reasonCode: "adapter_error", retryable: true };
  }
}

/** The 14-tutor readiness matrix (control switches, gate, 7-day metrics). */
export const getTutorOpsReadiness = (): Promise<OverviewSourceResult<TutorOpsMatrix>> =>
  readTutorOps({
    path: "/api/tutor/agent/ops/readiness",
    source: "tutor-svc · agent ops readiness",
    adapt: adaptTutorOpsReadiness,
    isEmpty: (m) => m.tutors.length === 0,
  });

/** Recent sanitised decision traces for one tutor (rationale never crosses). */
export const getTutorOpsTraces = (
  tutorKey: string,
  limit = 50,
): Promise<OverviewSourceResult<TutorTraceRow[]>> =>
  readTutorOps({
    path: `/api/tutor/agent/ops/${encodeURIComponent(tutorKey)}/traces?limit=${Math.trunc(limit)}`,
    source: "tutor-svc · decision traces",
    adapt: adaptTutorTraces,
  });

/** Spec 5: operator incidents for one tutor (open + resolved, newest first). */
export const getTutorOpsIncidents = (
  tutorKey: string,
): Promise<OverviewSourceResult<TutorOpsIncident[]>> =>
  readTutorOps({
    path: `/api/tutor/agent/ops/${encodeURIComponent(tutorKey)}/incidents`,
    source: "tutor-svc · agent incidents",
    adapt: adaptTutorOpsIncidents,
  });

/** One sanitised trace incl. envelope bindings (Phase 5 backend addition). */
export const getTutorOpsTrace = (
  tutorKey: string,
  traceId: string,
): Promise<OverviewSourceResult<TutorTraceDetail>> =>
  readTutorOps({
    path: `/api/tutor/agent/ops/${encodeURIComponent(tutorKey)}/traces/${encodeURIComponent(traceId)}`,
    source: "tutor-svc · decision trace",
    adapt: adaptTutorTraceDetail,
    isEmpty: () => false,
  });
