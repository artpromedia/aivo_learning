/**
 * Registry of data-owning services that implement the governance
 * subscriber contract (`POST /__governance/erase` and `/__governance/export`).
 *
 * Each subscriber, given a `subjectId`, purges or anonymizes that subject's
 * rows (erase) or returns a structured JSON bundle of them (export), and
 * replies with a versioned receipt carrying the affected record counts so
 * the orchestrator can compute a reconciliation checksum. See ADR 0034.
 *
 * GL-F02: the registry is a MANIFEST of required data owners, not a
 * best-effort list. The pre-fix `governanceSubscribers()` silently dropped
 * every owner whose URL env var was unset — in production that could reduce
 * the fan-out to ZERO subscribers while the erasure outcome still reported
 * `allConfirmed`. A required owner with no resolved URL is now a
 * configuration FAILURE: `assertGovernanceSubscribersConfigured()` throws at
 * boot and `resolveGovernanceSubscribers()` reports the missing owners so no
 * DSAR can complete without them.
 */
import { internalSenderSecret } from "@aivo/security/internal-service-token";
import { validateReceipt } from "./receipt.js";

export interface Subscriber {
  name: string;
  /** Resolved base URL; falls back to a localhost dev port. */
  baseUrl: string;
  /**
   * Endpoint overrides for services that expose domain-specific governance
   * routes instead of the generic `/__governance` pair (e.g. ai-svc's
   * speech-transcript store). Keyed by the canonical governance path; the
   * orchestrator keeps dispatching the canonical operation and the HTTP
   * layer maps it to the subscriber's real route.
   */
  paths?: Partial<Record<GovernancePath, string>>;
}

export type GovernancePath = "/__governance/erase" | "/__governance/export";

const IS_PROD = process.env.NODE_ENV === "production";

/**
 * The declared data-owner manifest: every service that owns subject-keyed
 * rows or objects, the env var that resolves it, and the data classes it is
 * accountable for. `dataClasses` is the reconciliation key against
 * services/catalog-store.ts — an owner may cover data physically stored in a
 * shared store, which is why the map is declared here rather than inferred
 * from the service list.
 */
export interface GovernanceOwner {
  name: string;
  envVar: string;
  devPort: number;
  dataClasses: string[];
  paths?: Partial<Record<GovernancePath, string>>;
}

export const GOVERNANCE_OWNERS: readonly GovernanceOwner[] = [
  {
    name: "identity-svc",
    envVar: "IDENTITY_SVC_URL",
    devPort: 3001,
    dataClasses: ["identity_profiles", "auth_sessions", "consent_records"],
  },
  {
    name: "tenant-svc",
    envVar: "TENANT_SVC_URL",
    devPort: 3002,
    dataClasses: ["enrollments", "org_memberships"],
  },
  {
    name: "admin-svc",
    envVar: "ADMIN_SVC_URL",
    devPort: 3003,
    dataClasses: ["admin_annotations", "support_cases"],
  },
  {
    name: "billing-svc",
    envVar: "BILLING_SVC_URL",
    devPort: 3009,
    dataClasses: ["billing_customers", "invoices", "entitlement_grants"],
  },
  {
    name: "audit-svc",
    envVar: "AUDIT_SVC_URL",
    devPort: 3008,
    // Anonymize-in-place: the hash chain must survive erasure.
    dataClasses: ["audit_events"],
  },
  {
    name: "integration-svc",
    envVar: "INTEGRATION_SVC_URL",
    devPort: 3015,
    dataClasses: ["sis_roster_links", "scim_records", "classroom_sync_records", "lms_passback_records"],
  },
  {
    name: "learning-svc",
    envVar: "LEARNING_SVC_URL",
    devPort: 3012,
    dataClasses: ["lesson_runs", "learning_evidence", "chat_logs", "mastery_observations"],
  },
  {
    // IEP source documents + ingestion review rows (WS7). assessment-svc
    // mounts the generic subscriber pair (src/routes/governance.ts) and
    // deletes the stored source OBJECTS before the rows.
    name: "assessment-svc",
    envVar: "ASSESSMENT_SVC_URL",
    devPort: 3012,
    dataClasses: ["assessment_results", "iep_source_documents"],
  },
  {
    // Speech Buddy transcripts (data class `speech_transcripts`, see
    // services/catalog-store.ts). ai-svc keeps them in S3+KMS and exposes
    // internal DSAR routes instead of the generic subscriber pair — see
    // services/ai-svc/src/ai_svc/routes/speech_buddy_dsar.py.
    name: "ai-svc",
    envVar: "AI_SVC_URL",
    devPort: 3004,
    dataClasses: ["speech_transcripts"],
    paths: {
      "/__governance/export": "/internal/speech-buddy/transcripts/export",
      "/__governance/erase": "/internal/speech-buddy/transcripts/delete",
    },
  },
  {
    // Stage assessed speech attempts (data class `speech_eval_attempts`, see
    // services/catalog-store.ts). Raw audio is zero-retention; speech-eval-svc
    // exports and purges persisted attempt metadata/transcripts/scores via
    // `/__governance/export` and `/__governance/erase` (and on withdrawal).
    name: "speech-eval-svc",
    envVar: "SPEECH_EVAL_SVC_URL",
    devPort: 3080,
    dataClasses: ["speech_eval_attempts"],
  },
  {
    // Adult-journey authority records (migration 0430: contact requests,
    // invitations, memberships, verified parents, roster contacts, onboarding
    // requests, ownership cases, and audit trail). family-svc mounts
    // `/__governance/export` and `/__governance/erase`.
    name: "family-svc",
    envVar: "FAMILY_SVC_URL",
    devPort: 3007,
    dataClasses: ["adult_journey_records"],
  },
];

/** Every data-owner name the fan-out must reach for a complete DSAR. */
export const REQUIRED_OWNER_NAMES: readonly string[] = GOVERNANCE_OWNERS.map((o) => o.name);

export interface SubscriberResolution {
  subscribers: Subscriber[];
  /** Required owners whose URL could not be resolved from configuration. */
  missing: { name: string; envVar: string }[];
}

/**
 * Resolve the manifest against the environment WITHOUT throwing, so the boot
 * preflight and the /health surface can report configuration gaps.
 */
export function resolveGovernanceSubscribers(): SubscriberResolution {
  const subscribers: Subscriber[] = [];
  const missing: { name: string; envVar: string }[] = [];
  for (const owner of GOVERNANCE_OWNERS) {
    const configured = process.env[owner.envVar];
    const baseUrl = configured || (IS_PROD ? "" : `http://localhost:${owner.devPort}`);
    if (!baseUrl) {
      missing.push({ name: owner.name, envVar: owner.envVar });
      continue;
    }
    subscribers.push({
      name: owner.name,
      baseUrl,
      ...(owner.paths ? { paths: owner.paths } : {}),
    });
  }
  return { subscribers, missing };
}

export class GovernanceConfigError extends Error {
  constructor(public readonly missing: { name: string; envVar: string }[]) {
    super(
      "data-governance-svc: required governance data owners are unconfigured — " +
        "a DSAR erasure or export CANNOT be completed without them: " +
        missing.map((m) => `${m.name} (${m.envVar})`).join(", "),
    );
    this.name = "GovernanceConfigError";
  }
}

/**
 * Boot-time gate. A missing required owner must crash-loop the pod visibly
 * rather than silently shrink the fan-out.
 */
export function assertGovernanceSubscribersConfigured(): Subscriber[] {
  const { subscribers, missing } = resolveGovernanceSubscribers();
  if (missing.length > 0) throw new GovernanceConfigError(missing);
  return subscribers;
}

/**
 * The fan-out targets. Order is irrelevant — results are sorted by service
 * name before the checksum is computed so it is deterministic.
 *
 * Throws `GovernanceConfigError` when a required owner is unresolvable, so a
 * partial registry can never masquerade as a complete fan-out.
 */
export function governanceSubscribers(): Subscriber[] {
  return assertGovernanceSubscribersConfigured();
}

export const INTERNAL_KEY =
  internalSenderSecret("INTERNAL_SERVICE_KEY");

/** Per-service response to a governance erase/export call. */
export interface SubscriberResult {
  service: string;
  ok: boolean;
  /** table/collection -> affected (erased/anonymized/exported) row count. */
  counts: Record<string, number>;
  /** Present on export: the structured JSON payload for this service. */
  bundle?: unknown;
  /** Disposition breakdown for erasure: which counts were anonymized. */
  anonymizedCounts?: Record<string, number>;
  error?: string;
  /** True when the failure is worth retrying (transport, 5xx, timeout). */
  retryable?: boolean;
  /** How many dispatch attempts this owner took. */
  attempts?: number;
  /** Why an otherwise-2xx reply was rejected (receipt validation errors). */
  receiptErrors?: string[];
}

export interface GovernanceFetchContext {
  subjectId: string;
  subjectType: string;
  tenantId: string | null;
  dsarId: string | null;
}

export type GovernanceFetch = (
  subscriber: Subscriber,
  path: GovernancePath,
  body: Record<string, unknown>,
) => Promise<SubscriberResult>;

const RETRYABLE_STATUS = (status: number): boolean =>
  status === 408 || status === 429 || status >= 500;

/**
 * Default HTTP dispatcher.
 *
 * Network/HTTP failures degrade to `ok:false`. A 2xx reply is confirmed ONLY
 * when it validates as a deliberate, versioned receipt bound to the subject,
 * tenant and DSAR in the request body — an `ok:false` body, an empty object
 * or a cross-subject reply is a failed owner (GL-F02). Subscriber-specific
 * `paths` overrides are resolved here so the orchestrators keep speaking the
 * canonical governance operations.
 */
export const httpGovernanceFetch: GovernanceFetch = async (subscriber, path, body) => {
  const operation = path === "/__governance/erase" ? "erase" : "export";
  try {
    const res = await fetch(`${subscriber.baseUrl}${subscriber.paths?.[path] ?? path}`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-internal-key": INTERNAL_KEY },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) {
      return {
        service: subscriber.name,
        ok: false,
        counts: {},
        error: `HTTP ${res.status}`,
        retryable: RETRYABLE_STATUS(res.status),
      };
    }
    let json: unknown;
    try {
      json = await res.json();
    } catch (err) {
      return {
        service: subscriber.name,
        ok: false,
        counts: {},
        error: `unparseable receipt: ${err instanceof Error ? err.message : String(err)}`,
        retryable: true,
      };
    }
    const check = validateReceipt(json, {
      service: subscriber.name,
      operation,
      subjectId: String(body.subjectId ?? ""),
      subjectType: String(body.subjectType ?? "learner"),
      tenantId: typeof body.tenantId === "string" ? body.tenantId : null,
      dsarId: typeof body.dsarId === "string" ? body.dsarId : null,
    });
    if (!check.valid) {
      return {
        service: subscriber.name,
        ok: false,
        counts: {},
        error: `invalid governance receipt: ${check.errors.join("; ")}`,
        receiptErrors: check.errors,
        // A refusal is worth retrying; a malformed/mismatched receipt is a
        // contract bug and retrying it just burns the SLA clock.
        retryable: check.errors.some((e) => e.startsWith("owner refused")),
      };
    }
    return {
      service: subscriber.name,
      ok: true,
      counts: check.counts,
      bundle: check.bundle,
      anonymizedCounts: check.anonymizedCounts,
    };
  } catch (err) {
    return {
      service: subscriber.name,
      ok: false,
      counts: {},
      error: err instanceof Error ? err.message : String(err),
      retryable: true,
    };
  }
};

/**
 * Dispatch an immediate `speech_eval_attempts` erase to `speech-eval-svc` when
 * `speech_capture` consent is withdrawn (complementing the direct DB delete in
 * PostgresConsentStore.revoke). Uses `fetchImpl` in tests or `httpGovernanceFetch`
 * when `SPEECH_EVAL_SVC_URL` is configured.
 */
export async function purgeSpeechEvalSubscriberOnWithdrawal(
  ctx: { subjectId: string; subjectType?: string; tenantId?: string | null },
  opts: { fetchImpl?: GovernanceFetch; baseUrl?: string } = {},
): Promise<SubscriberResult | null> {
  const configuredUrl = opts.baseUrl ?? process.env.SPEECH_EVAL_SVC_URL;
  if (!configuredUrl && !opts.fetchImpl) return null;
  const sub: Subscriber = {
    name: "speech-eval-svc",
    baseUrl: configuredUrl || "http://localhost:3080",
  };
  const dispatch = opts.fetchImpl ?? httpGovernanceFetch;
  return dispatch(sub, "/__governance/erase", {
    subjectId: ctx.subjectId,
    subjectType: ctx.subjectType ?? "learner",
    tenantId: ctx.tenantId ?? null,
    dsarId: null,
    reason: "consent_withdrawn",
  });
}
