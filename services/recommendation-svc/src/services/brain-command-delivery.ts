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
 *     (with the owner's appliedStateSeq / commandId), only when the owner
 *     confirms the effect applied;
 *   - 422 (rejected — closed reasonCode) → `details.brainEffect` flips to
 *     `refused` with the reason, an error is logged, and the row is
 *     dead-lettered (retryable: false, CC-08): an owner refusal is final, so
 *     it is never retried or acknowledged as delivered; it shows in /internal/outbox-backlog
 *     and in the reconciliation report as unexplained owner traffic. The
 *     approver never sees a green receipt for an effect that did not land;
 *   - 5xx / 429 / network → retryable (the outbox backs off and retries);
 *   - BRAIN_SVC_URL unset → retryable `brain_svc_url_unconfigured` (visible,
 *     never lost).
 */
import { and, eq, sql } from "drizzle-orm";
import { adaptiveEventOutbox, profileRecommendationsV2, type Database, type OutboxDeliveryResult } from "@aivo/db";
import { callInternalService } from "@aivo/security";
import { finalizeConfirmedPlacement, publishAppliedRecommendationEvents } from "./apply-persistence.js";
import { rowToRecommendation } from "./drizzle-recommendation-store.js";
import { notifyDecisionOutcome, queueFailedRecommendationNotice } from "./recommendation-notifier.js";
import type { AppliedReceipt, ProfileRecommendation } from "./types.js";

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
  status: "pending" | "applied" | "refused" | "delivery_exhausted";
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
 * (`details.brainEffect`), and publish applied events only after the owner
 * confirms that the command landed.
 */
export async function recordBrainEffectVerdict(
  db: DbLike,
  recommendationId: string,
  verdict: Omit<BrainEffectReceiptState, "commandKey" | "effects"> & { commandKey: string },
  correlationId?: string,
  exhaustionLog?: LogLike,
): Promise<ProfileRecommendation | null> {
  return db.transaction(async (tx: DbLike) => {
    const [row] = await tx.select().from(profileRecommendationsV2)
      .where(eq(profileRecommendationsV2.id, recommendationId)).for("update");
    if (!row || !["APPLYING", "FAILED", "APPLIED"].includes(row.status)) return null;
    const recommendation = rowToRecommendation(row);
    const receipt = recommendation.appliedReceipt as AppliedReceipt | null;
    const previous = receipt?.details?.brainEffect as BrainEffectReceiptState | undefined;
    if (!receipt || previous?.commandKey !== verdict.commandKey || previous.status === "applied") {
      return null;
    }
    if (verdict.status === "delivery_exhausted" && (row.status !== "APPLYING" || previous.status !== "pending")) return null;
    const now = new Date();
    const next: BrainEffectReceiptState = {
      ...previous, ...verdict, adjudicatedAt: now.toISOString(),
    };
    receipt.details = { ...receipt.details, brainEffect: next };
    const applied = verdict.status === "applied";
    if (applied) {
      await finalizeConfirmedPlacement(tx, recommendation, receipt, correlationId);
      await publishAppliedRecommendationEvents(tx, recommendation, receipt, correlationId);
    }
    const [updated] = await tx.update(profileRecommendationsV2)
      .set({
        status: applied ? "APPLIED" : "FAILED",
        appliedAt: applied ? now : null,
        declineReason: applied ? null : verdict.status === "delivery_exhausted"
          ? "brain_command_delivery_exhausted" : `owner_rejected:${verdict.reasonCode ?? "unknown"}`,
        appliedReceipt: receipt,
        updatedAt: now,
      })
      .where(eq(profileRecommendationsV2.id, recommendationId))
      .returning();
    if (exhaustionLog) await queueFailedRecommendationNotice(tx, exhaustionLog, rowToRecommendation(updated));
    return updated.status === row.status ? null : rowToRecommendation(updated);
  });
}

export async function finalizeDeadLetteredBrainCommands(db: Database, log: LogLike): Promise<number> {
  const r = profileRecommendationsV2;
  const outbox = adaptiveEventOutbox;
  const rows = await db.select({
    id: r.id, key: outbox.idempotencyKey, error: outbox.lastError,
  }).from(r).innerJoin(outbox, and(
    eq(outbox.tenantId, r.tenantId),
    eq(outbox.learnerId, r.learnerId),
    eq(outbox.idempotencyKey, sql`${r.appliedReceipt} -> 'details' -> 'brainEffect' ->> 'commandKey'`),
  )).where(and(
    eq(r.status, "APPLYING"), eq(outbox.sourceService, SERVICE_NAME),
    eq(outbox.eventType, "owner.command"), eq(outbox.audience, "brain-svc"),
    eq(outbox.status, "dead_letter"),
  )).limit(100);
  let finalized = 0;
  for (const row of rows) {
    try {
      const updated = await recordBrainEffectVerdict(db, row.id, {
        status: "delivery_exhausted",
        commandKey: row.key,
        detail: row.error,
        reasonCode: "delivery_exhausted",
      }, undefined, log);
      if (updated) finalized++;
    } catch (err) {
      log.warn({ err, recommendationId: row.id }, "could not finalize a dead-lettered brain command");
    }
  }
  return finalized;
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
  const ownerVerdict = result.ok ? result.data ?? {} : {};
  const ownerStatus = ownerVerdict.status === "duplicate"
    ? ownerVerdict.originalStatus
    : ownerVerdict.status;

  if (result.ok && (!recommendationId || ownerStatus === "applied")) {
    if (recommendationId) {
      try {
        const recommendation = await recordBrainEffectVerdict(deps.db, recommendationId, {
          status: "applied",
          commandKey: row.idempotencyKey,
          ownerStatus: typeof ownerVerdict.status === "string" ? ownerVerdict.status : "applied",
          appliedStateSeq:
            typeof ownerVerdict.appliedStateSeq === "number" ? ownerVerdict.appliedStateSeq : null,
          commandId: typeof ownerVerdict.commandId === "string" ? ownerVerdict.commandId : null,
          reasonCode: null,
          detail: null,
        }, row.correlationId ?? undefined);
        if (recommendation) {
          await notifyDecisionOutcome(deps.db, deps.log, recommendation, "approved");
        }
      } catch (err) {
        deps.log.warn(
          { event: "brain_effect.receipt_update_failed", recommendationId, err },
          "owner applied the effect but the receipt could not be updated",
        );
        return { ok: false, error: "brain_effect_receipt_update_failed", retryable: true };
      }
    }
    return { ok: true };
  }

  if (!result.ok && result.retryable) {
    return { ok: false, error: result.error, retryable: true };
  }

  // The effect did not land. Keep the command on the bounded outbox
  // schedule and report the refusal on the recommendation immediately.
  const rejection = result.ok ? {
    reasonCode: typeof ownerVerdict.reasonCode === "string" ? ownerVerdict.reasonCode : null,
    detail: null,
    commandId: typeof ownerVerdict.commandId === "string" ? ownerVerdict.commandId : null,
  } : parseOwnerRejection(result.bodyExcerpt);
  const reasonCode = rejection.reasonCode ?? (
    result.ok ? (ownerStatus === "superseded" ? "superseded" : "owner_unconfirmed") : result.error
  );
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
      const recommendation = await recordBrainEffectVerdict(deps.db, recommendationId, {
        status: "refused",
        commandKey: row.idempotencyKey,
        ownerStatus: typeof ownerStatus === "string" ? ownerStatus : "rejected",
        reasonCode,
        detail: rejection.detail,
        commandId: rejection.commandId,
      });
      if (recommendation) {
        await notifyDecisionOutcome(deps.db, deps.log, recommendation, "approved");
      }
    } catch (err) {
      deps.log.warn(
        { event: "brain_effect.receipt_update_failed", recommendationId, err },
        "owner refused the effect and the receipt could not be updated",
      );
    }
  }
  return {
    ok: false,
    error: `owner_rejected:${reasonCode}`,
    retryable: false,
  };
}
