/**
 * Canonical Brain writes — apps/web → brain-svc (GL-A1-5, ADR 0012 step 3).
 *
 * Historically the web BFF wrote and approved its OWN brain_states row and
 * best-effort-synced the approval to the shared DB through family-svc — a
 * duplicate write path with duplicate approval semantics. brain-svc has
 * carried the canonical lifecycle APIs (POST /clone, /{id}/approve,
 * /{id}/amend, /{id}/decline) with the real gates (COPPA consent,
 * readiness recheck, RAI acknowledgement, hash-chained audit) for a while;
 * this module is the web's client for them.
 *
 * Behind AIVO_BRAIN_CANONICAL_WRITES (same spelling family-svc's 410
 * retirement lever parses):
 *
 *   OFF (default) — nothing here is called; the legacy web-local write +
 *   family-svc sync path behaves exactly as before.
 *
 *   ON — the canonical call is made FIRST and is AUTHORITATIVE:
 *   * a failure fails the web action (fail-closed) — the web-local row is
 *     never flipped ahead of (or instead of) the canonical store, so the
 *     two can no longer diverge silently;
 *   * on success the web-local row is updated as a MIRROR for UI state —
 *     it no longer determines teachability anywhere;
 *   * the family-svc approval-sync workaround is NOT called (that route
 *     410s under the same flag — GL-A1-6's retirement lever).
 *
 * Operators flip the flag only after confirming drift is clean
 * (GET /internal/consolidation/drift) — see ADR 0012.
 */
import { serviceBaseUrl, buildUpstreamUrl } from "@/lib/services/registry";
import {
  readBrainReviewRevision,
  readParentBrainDecision,
  sameParentBrainDecision,
  type ParentBrainDecision,
  type ParentBrainDecisionReceipt,
} from "@/lib/brain-clone/parent-decision";

/** Same truthy spelling family-svc's retirement lever parses. */
export function brainCanonicalWritesEnabled(): boolean {
  const v = String(process.env.AIVO_BRAIN_CANONICAL_WRITES ?? "").trim().toLowerCase();
  return v === "1" || v === "true" || v === "on" || v === "yes";
}

export class CanonicalBrainWriteError extends Error {
  constructor(
    public readonly operation: "approve" | "clone" | "review",
    public readonly reason: string,
    public readonly status?: number,
  ) {
    super(`canonical brain ${operation} failed: ${reason}`);
    this.name = "CanonicalBrainWriteError";
  }
}

async function bearerToken(op: CanonicalBrainWriteError["operation"]): Promise<string> {
  const { getServiceSession, mintServiceToken } = await import("@/lib/services/auth");
  const session = await getServiceSession().catch(() => null);
  if (!session) throw new CanonicalBrainWriteError(op, "no_session");
  const token = session.accessToken ?? (await mintServiceToken(session).catch(() => null));
  if (!token) throw new CanonicalBrainWriteError(op, "no_token");
  return token;
}

function brainBase(op: CanonicalBrainWriteError["operation"]): string {
  const base = serviceBaseUrl("brain");
  if (!base) {
    // The flag asserts brain-svc is the writer; running with it on but no
    // BRAIN_SVC_URL is a misconfiguration, not a fallback license.
    throw new CanonicalBrainWriteError(op, "brain_svc_unconfigured");
  }
  return base;
}

/** The upstream review endpoint verifies district enrollment, staff scope and
 * absence of a parent. Keep the broader upstream review document server-side. */
export async function canonicalDistrictBrainReview(learnerId: string, tenantId: string) {
  const base = brainBase("review");
  const token = await bearerToken("review");
  let response: Response;
  try {
    response = await fetch(buildUpstreamUrl(base, ["api", "brain", learnerId, "review"], ""), {
      cache: "no-store",
      headers: { authorization: `Bearer ${token}`, accept: "application/json" },
    });
  } catch {
    throw new CanonicalBrainWriteError("review", "unreachable");
  }
  if (!response.ok) throw new CanonicalBrainWriteError("review", `http_${response.status}`, response.status);
  const row = await response.json().catch(() => null) as {
    learner_id?: unknown;
    tenant_id?: unknown;
    version?: unknown;
    approval_status?: unknown;
  } | null;
  if (row?.learner_id !== learnerId || row.tenant_id !== tenantId || typeof row.version !== "number" ||
      !Number.isSafeInteger(row.version) || row.version < 1 || typeof row.approval_status !== "string") {
    throw new CanonicalBrainWriteError("review", "invalid_response");
  }
  return { learnerId, version: row.version, approvalStatus: row.approval_status };
}

export interface CanonicalApproveResult {
  approved: true;
  /** Canonical brain version AFTER the approval bump, when reported. */
  version: number | null;
  /** True when brain-svc reported the brain as already approved (replay). */
  alreadyApproved: boolean;
}

/**
 * District authorization for a learner who has no parent on file.
 * The district BFF verifies both staff confirmations before calling this path.
 */
export async function canonicalApproveDistrictBrain(
  learnerId: string,
  opts: { parentNotes?: string } = {},
): Promise<CanonicalApproveResult> {
  const base = brainBase("approve");
  const token = await bearerToken("approve");
  let res: Response;
  try {
    res = await fetch(buildUpstreamUrl(base, ["api", "brain", learnerId, "approve"], ""), {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify({
        consent_given: true,
        rai_acknowledged: true,
        ...(opts.parentNotes ? { parent_notes: opts.parentNotes } : {}),
      }),
    });
  } catch {
    throw new CanonicalBrainWriteError("approve", "unreachable");
  }
  if (res.ok) {
    const body = (await res.json().catch(() => ({}))) as { version?: number };
    return { approved: true, version: body.version ?? null, alreadyApproved: false };
  }
  // Idempotent replay: brain-svc answers 400 "Brain already approved" when a
  // retry lands after success. The parent's decision IS recorded canonically
  // — surfacing that as failure would misreport the true state.
  if (res.status === 400) {
    const detail = String(
      ((await res.json().catch(() => ({}))) as { detail?: unknown }).detail ?? "",
    );
    if (detail.toLowerCase().includes("already approved") || detail.toLowerCase().includes("already amended")) {
      return { approved: true, version: null, alreadyApproved: true };
    }
    throw new CanonicalBrainWriteError("approve", detail || "rejected", 400);
  }
  const detail = String(
    ((await res.json().catch(() => ({}))) as { detail?: unknown }).detail ?? "",
  );
  throw new CanonicalBrainWriteError("approve", detail || `http_${res.status}`, res.status);
}

async function parentBrainRequest(
  learnerId: string, operation: "approve" | "review", decision?: ParentBrainDecision,
) {
  const base = brainBase(operation);
  const token = await bearerToken(operation);
  let response: Response;
  try {
    response = await fetch(buildUpstreamUrl(base, ["api", "brain", learnerId, operation], ""), {
      cache: "no-store",
      headers: { authorization: `Bearer ${token}`, accept: "application/json", "content-type": "application/json" },
      ...(decision ? { method: "POST", body: JSON.stringify({ parent_review: decision }) } : {}),
    });
  } catch {
    throw new CanonicalBrainWriteError(operation, "unreachable");
  }
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { detail?: unknown } | null;
    const reason = body?.detail === "active_guardian_consent_required" ? body.detail : `http_${response.status}`;
    throw new CanonicalBrainWriteError(operation, reason, response.status);
  }
  return await response.json().catch(() => null) as Record<string, unknown> | null;
}

/** The review and its revision anchor come from the same canonical row. */
export async function canonicalParentBrainReview(learnerId: string, tenantId: string) {
  const row = await parentBrainRequest(learnerId, "review");
  const revision = readBrainReviewRevision({
    brainId: row?.id,
    brainVersion: row?.version,
    profileRevisionId: row?.learning_profile_revision_id,
    profileVersion: row?.learning_profile_version,
  });
  if (row?.learner_id !== learnerId || row.tenant_id !== tenantId || !revision) {
    throw new CanonicalBrainWriteError("review", "invalid_response");
  }
  return { row, revision };
}

export async function canonicalParentBrainDecision(
  learnerId: string, decision: ParentBrainDecision,
): Promise<ParentBrainDecisionReceipt> {
  const body = await parentBrainRequest(learnerId, "approve", decision);
  const rawReceipt = body?.decision_receipt as Partial<ParentBrainDecisionReceipt> | undefined;
  const received = readParentBrainDecision(rawReceipt);
  if (!received || !sameParentBrainDecision(received, decision) ||
      rawReceipt?.learnerId !== learnerId || typeof rawReceipt.id !== "string" || !rawReceipt.id ||
      rawReceipt.version !== decision.revision.brainVersion + 1 || body?.status !== received.decision) {
    throw new CanonicalBrainWriteError("approve", "invalid_receipt");
  }
  return { ...received, id: rawReceipt.id, learnerId, version: rawReceipt.version };
}

export interface CanonicalCloneResult {
  requested: true;
  status: string | null;
}

/**
 * Canonical rebuild request (the web "Regenerate" affordance). Goes through
 * brain-svc POST /clone — the SAME consent/readiness/baseline gates the
 * durable clone-job worker enforces; the rebuilt brain is born
 * pending_parent_review, so the teach gate closes until a human re-approves.
 */
export async function canonicalRequestRebuild(learnerId: string, note?: string): Promise<CanonicalCloneResult> {
  const base = brainBase("clone");
  const token = await bearerToken("clone");
  // J4 "Adjust details": a parent note rebuilds the brain under review with
  // the note folded in (brain-svc /adjust); it stays pending approval.
  const path = note ? ["api", "brain", learnerId, "adjust"] : ["api", "brain", "clone"];
  let res: Response;
  try {
    res = await fetch(buildUpstreamUrl(base, path, ""), {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify(note ? { note } : { learner_id: learnerId }),
    });
  } catch {
    throw new CanonicalBrainWriteError("clone", "unreachable");
  }
  if (!res.ok) {
    const detail = String(
      ((await res.json().catch(() => ({}))) as { detail?: unknown }).detail ?? "",
    );
    throw new CanonicalBrainWriteError("clone", detail || `http_${res.status}`, res.status);
  }
  const body = (await res.json().catch(() => ({}))) as { approval_status?: string; status?: string };
  return { requested: true, status: body.approval_status ?? body.status ?? null };
}

/**
 * J4: the latest brain-svc clone-job status — the live build state
 * (queued, generating_profile, failed, …). null when brain-svc is
 * unconfigured or unreachable; readiness then falls back to approval state.
 */
export async function fetchLatestCloneJobStatus(learnerId: string): Promise<string | null> {
  const base = serviceBaseUrl("brain");
  if (!base) return null;
  try {
    const token = await bearerToken("clone");
    const res = await fetch(buildUpstreamUrl(base, ["api", "brain", learnerId, "clone-jobs"], ""), {
      headers: { authorization: `Bearer ${token}`, accept: "application/json" },
    });
    if (!res.ok) return null;
    const body = (await res.json().catch(() => ({}))) as { job?: { status?: unknown } };
    return typeof body.job?.status === "string" ? body.job.status : null;
  } catch {
    return null;
  }
}
