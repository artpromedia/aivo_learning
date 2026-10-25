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
    devPort: 3068,
    dataClasses: [
      "sis_roster_links",
      "scim_records",
      "classroom_sync_records",
      "aac_records",
      "family_integration_settings",
    ],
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
    // Messaging, in-app notifications, push device tokens, the email outbox
    // and public contact submissions (B07 / G-008). Suppression rows
    // (`email_suppressions`) deliberately SURVIVE erasure — see the
    // `email_suppressions` data class note in services/catalog-store.ts.
    name: "comms-svc",
    envVar: "COMMS_SVC_URL",
    devPort: 3010,
    dataClasses: [
      "comms_messages",
      "in_app_notifications",
      "device_tokens",
      "email_outbox",
      "contact_submissions",
    ],
  },
  {
    // Gamification state (XP, badges, streaks, currency, quests,
    // challenges, leaderboards) and SEL check-ins (B07 / G-008).
    name: "engagement-svc",
    envVar: "ENGAGEMENT_SVC_URL",
    devPort: 3008,
    dataClasses: ["engagement_gamification", "sel_checkins"],
  },
  {
    // Outcome-measurement participation: participant rows (pseudonym,
    // stage funnel), per-participant observations, and attribution on
    // aggregated export artifacts (B07 / G-008).
    name: "research-svc",
    envVar: "RESEARCH_SVC_URL",
    devPort: 3015,
    dataClasses: ["research_measurement_records"],
  },
  {
    // Report runs, schedules and stored report artifacts attributable to a
    // requester (B07 / G-008).
    name: "reports-svc",
    envVar: "REPORTS_SVC_URL",
    devPort: 3018,
    dataClasses: ["report_runs"],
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
  process.env.INTERNAL_SERVICE_KEY || (IS_PROD ? "" : "aivo-internal-dev-key");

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
 * A deterministic owner refusal: the owner found subject rows in tables whose
 * lifecycle disposition is still `review_required` (e.g. learning-svc's
 * `learner_lifecycle_owner_review_required:<table,...>`). Retrying cannot
 * change the verdict — the tables need a reviewed owner + erase action — so
 * the failure is surfaced immediately for the blocked-review workflow.
 */
export const REVIEW_REQUIRED_ERROR = /(^|[a-z0-9_])review_required(:|$)/;

/** Table list from a review-required refusal code, for the blocked-DSAR view. */
export function reviewRequiredTables(error: string | undefined): string[] {
  const marker = "review_required:";
  const idx = error?.indexOf(marker) ?? -1;
  if (!error || idx < 0) return [];
  return error
    .slice(idx + marker.length)
    .split(",")
    .map((t) => t.trim())
    .filter((t) => /^[a-z0-9_]+$/i.test(t));
}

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
      // A refusal receipt (shared subscriber: HTTP 500 + ok:false) may carry
      // a machine-readable refusal code naming the blocking tables. Surface
      // it so a blocked DSAR can show WHAT needs review, and never retry a
      // deterministic review-required verdict into the SLA clock.
      let refusalCode: string | undefined;
      try {
        const refusal = (await res.json()) as Record<string, unknown> | null;
        if (
          refusal &&
          typeof refusal === "object" &&
          refusal.ok === false &&
          refusal.service === subscriber.name &&
          typeof refusal.error === "string"
        ) {
          refusalCode = refusal.error;
        }
      } catch {
        // Not a JSON refusal receipt — keep the bare HTTP status.
      }
      return {
        service: subscriber.name,
        ok: false,
        counts: {},
        error: refusalCode ? `HTTP ${res.status}: ${refusalCode}` : `HTTP ${res.status}`,
        retryable: refusalCode && REVIEW_REQUIRED_ERROR.test(refusalCode)
          ? false
          : RETRYABLE_STATUS(res.status),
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
