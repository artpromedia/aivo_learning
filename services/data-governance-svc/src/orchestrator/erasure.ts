/**
 * Right-to-erasure orchestrator (Sprint 5).
 *
 * Fans `subject.erasure.requested` out to every governance subscriber's
 * `POST /__governance/erase`, collects the affected record counts, and
 * computes a reconciliation checksum so a partial fan-out (a service that
 * failed to confirm) is detectable. audit-svc is expected to ANONYMIZE
 * actor info while preserving its hash chain, so its rows show up under
 * `anonymizedCounts` rather than as deletions.
 *
 * GL-F02 — completeness is now a REQUIREMENT, not an observation:
 *
 *   - `allConfirmed` demands a valid receipt from every REQUIRED data owner.
 *     The pre-fix version returned `allConfirmed: true` whenever
 *     `failedServices` was empty, which included the case where the
 *     subscriber registry had resolved to ZERO owners and nothing ran.
 *   - A retryable owner failure (transport / 5xx / explicit refusal) is
 *     retried with backoff inside the fan-out, and the per-owner attempt
 *     record is returned so a resumed run can skip owners that already
 *     confirmed.
 *
 * The dispatcher is injected so the fan-out can be unit-tested without a
 * network: pass a stub `GovernanceFetch`.
 */
import { createHash } from "node:crypto";
import {
  REQUIRED_OWNER_NAMES,
  governanceSubscribers,
  httpGovernanceFetch,
  type GovernanceFetch,
  type Subscriber,
  type SubscriberResult,
} from "./subscribers.js";

export interface ErasureRequest {
  subjectId: string;
  subjectType?: string;
  tenantId?: string | null;
  /** The DSAR this erasure fulfills, for the completion event. */
  dsarId?: string;
}

export interface ErasureOutcome {
  subjectId: string;
  results: SubscriberResult[];
  /**
   * True only when EVERY required owner returned a valid receipt. Zero
   * subscribers, a missing required owner, or any failed owner all make this
   * false — an erasure receipt may not be issued unless it is true.
   */
  allConfirmed: boolean;
  /** Services that failed to confirm — a partial fan-out. */
  failedServices: string[];
  /** Required owners that were never dispatched to at all. */
  missingServices: string[];
  /** Required owners whose failure is worth another attempt. */
  retryableServices: string[];
  /** The owner manifest this run was measured against. */
  requiredServices: string[];
  /** Total rows purged (deleted) across services. */
  totalErased: number;
  /** Total rows anonymized (e.g. audit actor info) across services. */
  totalAnonymized: number;
  /** Deterministic checksum over per-service counts for reconciliation. */
  checksum: string;
}

/** Stable checksum over sorted (service → counts) so re-runs reconcile. */
export function computeChecksum(results: SubscriberResult[]): string {
  const canonical = results
    .slice()
    .sort((a, b) => a.service.localeCompare(b.service))
    .map((r) => ({
      service: r.service,
      ok: r.ok,
      counts: Object.fromEntries(Object.entries(r.counts).sort(([a], [b]) => a.localeCompare(b))),
      anonymizedCounts: r.anonymizedCounts
        ? Object.fromEntries(
            Object.entries(r.anonymizedCounts).sort(([a], [b]) => a.localeCompare(b)),
          )
        : undefined,
    }));
  return createHash("sha256").update(JSON.stringify(canonical)).digest("hex");
}

function sumCounts(counts: Record<string, number> | undefined): number {
  if (!counts) return 0;
  return Object.values(counts).reduce((s, n) => s + n, 0);
}

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

export interface FanoutOptions {
  subscribers?: Subscriber[];
  fetchImpl?: GovernanceFetch;
  /**
   * The owner names a complete fan-out must cover. Defaults to the declared
   * manifest; a caller that deliberately narrows the scope (a single-owner
   * retry, a test) passes its own list so completeness stays meaningful.
   */
  requiredServices?: readonly string[];
  /** Extra attempts per owner for retryable failures (default 2). */
  maxRetries?: number;
  /** Base backoff in ms between attempts (default 250, doubling). */
  retryBaseMs?: number;
  /**
   * Owner receipts already confirmed by an earlier run — those owners are
   * not re-dispatched, so a resumed erasure is idempotent and cheap.
   */
  priorResults?: SubscriberResult[];
}

/**
 * Dispatch one owner, retrying only failures the dispatcher marked
 * retryable. A malformed or cross-subject receipt is a contract bug: it is
 * reported immediately rather than retried into the SLA clock.
 */
async function dispatchWithRetry(
  subscriber: Subscriber,
  fetchImpl: GovernanceFetch,
  path: "/__governance/erase" | "/__governance/export",
  body: Record<string, unknown>,
  maxRetries: number,
  retryBaseMs: number,
): Promise<SubscriberResult> {
  let last: SubscriberResult = {
    service: subscriber.name,
    ok: false,
    counts: {},
    error: "not dispatched",
    retryable: true,
  };
  for (let attempt = 1; attempt <= maxRetries + 1; attempt += 1) {
    last = { ...(await fetchImpl(subscriber, path, body)), attempts: attempt };
    if (last.ok || !last.retryable) return last;
    if (attempt <= maxRetries) await sleep(retryBaseMs * 2 ** (attempt - 1));
  }
  return last;
}

export async function runErasureFanout(
  req: ErasureRequest,
  opts: FanoutOptions = {},
): Promise<ErasureOutcome> {
  const subscribers = opts.subscribers ?? governanceSubscribers();
  const fetchImpl = opts.fetchImpl ?? httpGovernanceFetch;
  const requiredServices = [...(opts.requiredServices ?? REQUIRED_OWNER_NAMES)];
  const maxRetries = opts.maxRetries ?? 2;
  const retryBaseMs = opts.retryBaseMs ?? 250;
  const body = {
    subjectId: req.subjectId,
    subjectType: req.subjectType ?? "learner",
    tenantId: req.tenantId ?? null,
    dsarId: req.dsarId ?? null,
  };

  const confirmedEarlier = new Map(
    (opts.priorResults ?? []).filter((r) => r.ok).map((r) => [r.service, r]),
  );
  const fresh = await Promise.all(
    subscribers
      .filter((s) => !confirmedEarlier.has(s.name))
      .map((s) =>
        dispatchWithRetry(s, fetchImpl, "/__governance/erase", body, maxRetries, retryBaseMs),
      ),
  );
  const results = [...confirmedEarlier.values(), ...fresh];

  const dispatched = new Set(results.map((r) => r.service));
  const failedServices = results.filter((r) => !r.ok).map((r) => r.service);
  const retryableServices = results.filter((r) => !r.ok && r.retryable).map((r) => r.service);
  // A required owner nobody talked to is NOT a pass. This is the case the
  // pre-fix code reported as `allConfirmed: true` with zero rows erased.
  const missingServices = requiredServices.filter((name) => !dispatched.has(name));
  const totalErased = results.reduce((sum, r) => sum + (r.ok ? sumCounts(r.counts) : 0), 0);
  const totalAnonymized = results.reduce(
    (sum, r) => sum + (r.ok ? sumCounts(r.anonymizedCounts) : 0),
    0,
  );

  return {
    subjectId: req.subjectId,
    results,
    allConfirmed:
      results.length > 0 && failedServices.length === 0 && missingServices.length === 0,
    failedServices,
    missingServices,
    retryableServices,
    requiredServices,
    totalErased,
    totalAnonymized,
    checksum: computeChecksum(results),
  };
}

export { dispatchWithRetry };
