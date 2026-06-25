/**
 * Server-authoritative adaptive-baseline SESSION orchestrator.
 *
 * Wraps the pure run-loop (`adaptive-baseline-runner.ts`) and the
 * server-authoritative bank (`baseline-bank.ts`) so the route layer only
 * loads a bank snapshot, persists the serialized session, and ships
 * render-safe items. The security properties the brief (§6) requires are
 * enforced here, not in the handlers:
 *
 *   - The client sends ONLY `{ servedActivityId, response, responseTimeMs,
 *     telemetry }`. It never sends the bank, item parameters, or `correct`.
 *   - The authoritative item + answer key are resolved from the pinned
 *     server snapshot; scoring happens server-side (`scoreResponse`).
 *   - A response is rejected unless it answers the exact item last served
 *     (`unexpected_item`), the item exists (`unknown_item`), and was not
 *     already answered (`duplicate_item`).
 *   - The pinned snapshot is re-verified on every request — a drifted or
 *     swapped bank throws rather than silently re-scoring the learner.
 *   - Outbound items pass `assertRenderSafe`, so no key/param can leak.
 *
 * Pure: no DB, no Fastify. The route serializes/hydrates and persists.
 */
import {
  startRun,
  respondToItem,
  finalizeRun,
  serializeSession,
  hydrateSession,
  type RunSession,
  type SerializedRunSession,
  type RespondRejection,
} from "./adaptive-baseline-runner.js";
import { estimateSubjectThetas, type ItemResponse, type BaselineResult } from "@aivo/adaptive-baseline";
import {
  type BankSnapshot,
  type BankSnapshotRef,
  type RenderSafeItem,
  assertRenderSafe,
  bankBaselineItems,
  resolveItem,
  scoreResponse,
  snapshotRef,
  toRenderSafeItem,
  verifySnapshot,
} from "./baseline-bank.js";

export interface ServerSession {
  run: RunSession;
  bankRef: BankSnapshotRef;
  itemsAnswered: number;
}

export interface SerializedServerSession {
  run: SerializedRunSession;
  bankRef: BankSnapshotRef;
  itemsAnswered: number;
}

export function serializeServerSession(s: ServerSession): SerializedServerSession {
  return { run: serializeSession(s.run), bankRef: s.bankRef, itemsAnswered: s.itemsAnswered };
}

export function hydrateServerSession(s: SerializedServerSession): ServerSession {
  return { run: hydrateSession(s.run), bankRef: s.bankRef, itemsAnswered: s.itemsAnswered ?? 0 };
}

function renderSafe(snapshot: BankSnapshot, id: string | null | undefined): RenderSafeItem | null {
  if (!id) return null;
  const item = resolveItem(snapshot, id);
  if (!item) return null;
  const safe = toRenderSafeItem(item);
  assertRenderSafe(safe); // defense in depth
  return safe;
}

export interface StartServerInput {
  snapshot: BankSnapshot;
  priorTheta?: number;
  readingDifficulty?: boolean;
}

export interface StartServerResult {
  session: ServerSession;
  item: RenderSafeItem | null;
  done: boolean;
}

export function startServerSession(input: StartServerInput): StartServerResult {
  const bank = bankBaselineItems(input.snapshot);
  const { session, nextItem, stop } = startRun({
    bank,
    priorTheta: input.priorTheta,
    readingDifficulty: input.readingDifficulty,
  });
  return {
    session: { run: session, bankRef: snapshotRef(input.snapshot), itemsAnswered: 0 },
    item: renderSafe(input.snapshot, nextItem?.id ?? null),
    done: stop.stop,
  };
}

export interface SubmitServerInput {
  session: ServerSession;
  snapshot: BankSnapshot;
  servedActivityId: string;
  /** Raw learner response (choice token / object). NEVER a correctness flag. */
  response: unknown;
  responseTimeMs?: number;
  affect?: ItemResponse["affect"];
  consumedModality?: ItemResponse["consumedModality"];
}

export type SubmitServerResult =
  | {
      ok: true;
      session: ServerSession;
      item: RenderSafeItem | null;
      done: boolean;
      /** Server-scored outcome — surfaced for telemetry, not trusted from input. */
      correct: boolean;
      theta: number;
      itemsAnswered: number;
    }
  | { ok: false; reason: RespondRejection };

export function submitServerResponse(input: SubmitServerInput): SubmitServerResult {
  // Re-pin the bank; throws on drift/swap.
  verifySnapshot(input.snapshot, input.session.bankRef);

  // Must answer the exact item last served (stale / unserved / forged).
  if (input.session.run.lastServedItemId !== input.servedActivityId) {
    return { ok: false, reason: "unexpected_item" };
  }

  const item = resolveItem(input.snapshot, input.servedActivityId);
  if (!item) return { ok: false, reason: "unknown_item" };

  // Server scores against the held key. The client cannot mark itself correct.
  const correct = scoreResponse(item, input.response);

  const outcome = respondToItem({
    session: input.session.run,
    itemId: input.servedActivityId,
    correct,
    bank: bankBaselineItems(input.snapshot),
    responseTimeMs: input.responseTimeMs,
    affect: input.affect,
    consumedModality: input.consumedModality,
  });
  if (!outcome.ok) return { ok: false, reason: outcome.reason };

  return {
    ok: true,
    session: {
      run: outcome.session,
      bankRef: input.session.bankRef,
      itemsAnswered: input.session.itemsAnswered + 1,
    },
    item: renderSafe(input.snapshot, outcome.nextItem?.id ?? null),
    done: outcome.stop.stop,
    correct,
    theta: outcome.theta,
    itemsAnswered: input.session.itemsAnswered + 1,
  };
}

export interface FinalizeServerResult {
  result: BaselineResult;
  subjectThetas: Record<string, number>;
}

export function finalizeServerSession(input: {
  session: ServerSession;
  snapshot: BankSnapshot;
}): FinalizeServerResult {
  verifySnapshot(input.snapshot, input.session.bankRef);
  const bank = bankBaselineItems(input.snapshot);
  return {
    result: finalizeRun(input.session.run, bank),
    subjectThetas: estimateSubjectThetas(input.session.run.state, bank),
  };
}
