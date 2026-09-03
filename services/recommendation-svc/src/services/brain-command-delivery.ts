/**
 * Delivery of `owner.command` outbox rows to brain-svc's inbox (CC-08).
 *
 * recommendation-svc enqueues a `brain.recommendation_effect.apply`
 * command (deltas) in the same transaction as the governed-profile
 * revision, and the drain worker delivers it here as an authenticated
 * internal call. The owner's verdict is NOT swallowed:
 *
 *   - 2xx (applied / duplicate / superseded) → the recommendation's
 *     receipt `details.brainEffect` flips from `pending` to `applied`
 *     (with the owner's appliedStateSeq / commandId);
 *   - 422 (rejected — closed reasonCode) → `details.brainEffect` flips to
 *     `refused` with the reason, an error is logged, and the row is
 *     DEAD-LETTERED (non-retryable) so it shows in /internal/outbox-backlog
 *     and in the reconciliation report as unexplained owner traffic. The
 *     approver never sees a green receipt for an effect that did not land;
 *   - 5xx / 429 / network → retryable (the outbox backs off and retries);
 *   - BRAIN_SVC_URL unset → retryable `brain_svc_url_unconfigured` (visible,
 *     never lost).
 */
import { eq } from "drizzle-orm";
import { profileRecommendationsV2, type OutboxDeliveryResult } from "@aivo/db";
import { callInternalService } from "@aivo/security";

const SERVICE_NAME = "recommendation-svc";

export interface BrainCommandRow {
  eventType: string;
  payload: Record<string, unknown>;
  audience: string;
  targetPath: string | null;
  tenantId: string | null;
  correlationId: string | null;
  causationId: string | null;
  idempotencyKey: string;
}

export interface BrainEffectReceiptState {
  status: "pending" | "applied" | "refused";
  commandKey: string;
  effects?: unknown;
  /** Owner verdict for applied commands (applied | duplicate | superseded). */
  ownerStatus?: string;
  appliedStateSeq?: number | null;
  commandId?: string | null;
  reasonCode?: string | null;
  detail?: string | null;
  adjudicatedAt?: string;
}

interface LogLike {
  info: (obj: object, msg?: string) => void;
  warn: (obj: object, msg?: string) => void;
  error: (obj: object, msg?: string) => void;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type DbLike = any;

/** Recommendation id carried by a recommendation_effect command envelope. */
export function recommendationIdOf(row: BrainCommandRow): string | null {
  const inner = row.payload.payload;
  const id =
    inner && typeof inner === "object"
      ? (inner as Record<string, unknown>).recommendationId
      : undefined;
  return typeof id === "string" && id.length > 0 ? id : null;
}

/** Parse the owner's 422 envelope (ApiErrorEnvelope details) for its closed reason code. */
export function parseOwnerRejection(bodyExcerpt: string | undefined): {
  reasonCode: string | null;
  detail: string | null;
  commandId: string | null;
} {
  if (!bodyExcerpt) return { reasonCode: null, detail: null, commandId: null };
  try {
    const parsed = JSON.parse(bodyExcerpt) as Record<string, unknown>;
    const detailObj = (parsed.detail ?? parsed) as Record<string, unknown>;
    const details = (detailObj.details ?? detailObj) as Record<string, unknown>;
    return {
      reasonCode: typeof details.reasonCode === "string" ? details.reasonCode : null,
      detail: typeof details.detail === "string" ? details.detail : null,
      commandId: typeof details.commandId === "string" ? details.commandId : null,
    };
  } catch {
    return { reasonCode: null, detail: null, commandId: null };
  }
}

/**
 * Merge the owner's verdict into the recommendation's applied receipt
 * (`details.brainEffect`). Read-modify-write on the jsonb column; the row
 * may be absent (test fixtures, legacy rows) — then nothing is written and
 * the caller still dead-letters/acks based on the verdict alone.
 */
export async function recordBrainEffectVerdict(
  db: DbLike,
  recommendationId: string,
  verdict: Omit<BrainEffectReceiptState, "commandKey" | "effects"> & { commandKey: string },
): Promise<boolean> {
  const [row] = await db
    .select({ appliedReceipt: profileRecommendationsV2.appliedReceipt })
    .from(profileRecommendationsV2)
    .where(eq(profileRecommendationsV2.id, recommendationId))
    .limit(1);
  if (!row) return false;
  const receipt = (row.appliedReceipt ?? {}) as Record<string, unknown>;
  const details = (receipt.details ?? {}) as Record<string, unknown>;
  const previous = (details.brainEffect ?? {}) as Partial<BrainEffectReceiptState>;
  const next: BrainEffectReceiptState = {
    ...previous,
    ...verdict,
    adjudicatedAt: new Date().toISOString(),
  };
  await db
    .update(profileRecommendationsV2)
    .set({
      appliedReceipt: { ...receipt, details: { ...details, brainEffect: next } },
      updatedAt: new Date(),
    })
    .where(eq(profileRecommendationsV2.id, recommendationId));
  return true;
}

export interface DeliverBrainCommandDeps {
  db: DbLike;
  log: LogLike;
  baseUrl: string | undefined;
}

/**
 * Deliver one brain-svc command row and surface the owner's verdict onto
 * the recommendation receipt. Returns the outbox delivery result.
 */
export async function deliverBrainCommandRow(
  row: BrainCommandRow,
  deps: DeliverBrainCommandDeps,
): Promise<OutboxDeliveryResult> {
  if (!deps.baseUrl || !row.targetPath) {
    return { ok: false, error: "brain_svc_url_unconfigured", retryable: true };
  }
  const result = await callInternalService<Record<string, unknown>>({
    serviceName: SERVICE_NAME,
    audience: "brain-svc",
    url: `${deps.baseUrl}${row.targetPath}`,
    tenantId: row.tenantId ?? undefined,
    correlationId: row.correlationId ?? undefined,
    causationId: row.causationId ?? undefined,
    idempotencyKey: row.idempotencyKey,
    body: row.payload,
  });
  const recommendationId = recommendationIdOf(row);

  if (result.ok) {
    const verdict = (result.data ?? {}) as Record<string, unknown>;
    if (recommendationId) {
      try {
        await recordBrainEffectVerdict(deps.db, recommendationId, {
          status: "applied",
          commandKey: row.idempotencyKey,
          ownerStatus: typeof verdict.status === "string" ? verdict.status : "applied",
          appliedStateSeq:
            typeof verdict.appliedStateSeq === "number" ? verdict.appliedStateSeq : null,
          commandId: typeof verdict.commandId === "string" ? verdict.commandId : null,
        });
      } catch (err) {
        // The owner applied the effect; a receipt bookkeeping failure must not
        // re-deliver the command (idempotent anyway) — log it loudly instead.
        deps.log.warn(
          { event: "brain_effect.receipt_update_failed", recommendationId, err: String(err) },
          "owner applied the effect but the receipt could not be updated",
        );
      }
    }
    return { ok: true };
  }

  if (result.retryable) {
    return { ok: false, error: result.error, retryable: true };
  }

  // Non-retryable refusal from the owner (422 with a closed reasonCode, or
  // any other 4xx): the effect did NOT land. Record it on the receipt and
  // dead-letter the row so it is visible, never silently "delivered".
  const rejection = parseOwnerRejection(result.bodyExcerpt);
  deps.log.error(
    {
      event: "brain_effect.refused_by_owner",
      recommendationId,
      commandKey: row.idempotencyKey,
      httpStatus: result.status,
      reasonCode: rejection.reasonCode,
      detail: rejection.detail,
    },
    "brain-svc refused a human-approved recommendation effect",
  );
  if (recommendationId) {
    try {
      await recordBrainEffectVerdict(deps.db, recommendationId, {
        status: "refused",
        commandKey: row.idempotencyKey,
        ownerStatus: "rejected",
        reasonCode: rejection.reasonCode ?? result.error,
        detail: rejection.detail,
        commandId: rejection.commandId,
      });
    } catch (err) {
      deps.log.warn(
        { event: "brain_effect.receipt_update_failed", recommendationId, err: String(err) },
        "owner refused the effect and the receipt could not be updated",
      );
    }
  }
  return {
    ok: false,
    error: `owner_rejected:${rejection.reasonCode ?? result.error}`,
    retryable: false,
  };
}
