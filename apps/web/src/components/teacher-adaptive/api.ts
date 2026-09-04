/**
 * Teacher adaptive data layer (TEACHER-CLASS-01 / QUEUE-02 / REPORTS-07 core).
 *
 * Same wire discipline as lib/api/adaptive-plan.ts: routes answer the house
 * Result envelope whose data is an adaptive SourceEnvelope; transport
 * failures map to typed unavailable/degraded states — never mock success.
 *
 * Mutations: only `dismiss` can really record (append-only ledger, durable
 * receipt). `approve` resolves to a typed unavailable WITHOUT a network call:
 * the platform action ledger is a known open dependency, and a request that
 * cannot durably record must not look like one that might.
 */
import type { MutationResult, OperationReceipt, SourceEnvelope } from "@aivo/adaptive-states";
import type {
  ClassOverviewStripVM,
  QueueActionOutcome,
  QueueRowType,
  TeacherQueueVM,
  TeacherReportVM,
} from "@/server/services/adaptive-teacher/types";
import { apiUrl, authHeaders } from "@/lib/api/wire/base";

const BASE = "/api/teach/adaptive";

const UNAVAILABLE_CODES = new Set(["NOT_FOUND", "UNAUTHENTICATED", "FORBIDDEN", "SERVICE_UNCONFIGURED"]);

interface WireResult<T> {
  status: "success" | "error";
  data?: T;
  error?: { code: string; message: string; ref?: string };
}

function opId(): string {
  return typeof globalThis.crypto?.randomUUID === "function"
    ? crypto.randomUUID()
    : "op-" + Date.now() + "-" + Math.random().toString(36).slice(2);
}

async function getEnvelope<T>(path: string): Promise<SourceEnvelope<T>> {
  try {
    const res = await fetch(apiUrl(path), {
      headers: { accept: "application/json", ...authHeaders() },
    });
    if (res.status === 404 || res.status === 501) {
      return { state: "unavailable", data: null, reason: "endpoint-missing" };
    }
    if (res.status === 401 || res.status === 403) {
      return { state: "unavailable", data: null, reason: "not-authorized" };
    }
    const wire = (await res.json()) as WireResult<SourceEnvelope<T>>;
    if (wire.status === "error" || !wire.data) {
      const code = wire.error?.code ?? "http-" + res.status;
      return UNAVAILABLE_CODES.has(code)
        ? { state: "unavailable", data: null, reason: code }
        : { state: "degraded", data: null, reason: code };
    }
    const body = wire.data;
    return {
      state: body.state ?? "live",
      data: body.data ?? null,
      asOf: body.asOf,
      reason: body.reason,
    };
  } catch {
    return { state: "unavailable", data: null, reason: "network" };
  }
}

// Literal route paths at the call sites (not BASE-concatenated) so the
// route↔caller wiring stays statically traceable end to end.
export const fetchClassOverview = () =>
  getEnvelope<ClassOverviewStripVM>("/api/teach/adaptive/class-overview");
export const fetchTeacherQueue = () => getEnvelope<TeacherQueueVM>("/api/teach/adaptive/queue");
export const fetchTeacherReport = () => getEnvelope<TeacherReportVM>("/api/teach/adaptive/report");

export type QueueMutationResult = MutationResult<{ receipt: OperationReceipt }>;

/**
 * Record a dismissal (with reason). ok:true carries the durable ledger
 * receipt; a typed unavailable means NOTHING was saved (no plan-ledger row
 * exists for that learner yet) and the row honestly stays open.
 */
export async function dismissQueueRow(input: {
  rowId: string;
  learnerId: string;
  rowType: QueueRowType;
  reason: string;
}): Promise<QueueMutationResult> {
  try {
    const res = await fetch(apiUrl(BASE + "/queue/action"), {
      method: "POST",
      headers: { "content-type": "application/json", ...authHeaders() },
      body: JSON.stringify({ action: "dismiss", ...input, clientOpId: opId() }),
    });
    if (res.status === 404 || res.status === 501) {
      return { ok: false, state: "unavailable", reason: "endpoint-missing" };
    }
    if (res.status === 401 || res.status === 403) {
      return { ok: false, state: "unavailable", reason: "not-authorized" };
    }
    const wire = (await res.json()) as WireResult<{ outcome: QueueActionOutcome }>;
    if (wire.status !== "success" || !wire.data?.outcome) {
      return { ok: false, state: "degraded", reason: wire.error?.code ?? "http-" + res.status };
    }
    const outcome = wire.data.outcome;
    if (!outcome.recorded) return { ok: false, state: "unavailable", reason: outcome.reason };
    return { ok: true, receipt: outcome.receipt, data: { receipt: outcome.receipt } };
  } catch {
    return { ok: false, state: "unavailable", reason: "network" };
  }
}

/**
 * Approve is NOT wired to anything durable yet (platform action ledger — the
 * known open dependency). The typed unavailable result renders the designed
 * honest-unavailable state; there is no request that could fake a receipt.
 */
export function approveQueueRowUnavailable(): QueueMutationResult {
  return { ok: false, state: "unavailable", reason: "platform-action-ledger" };
}
