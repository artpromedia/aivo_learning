import type { Result } from "@/lib/contracts/types";
import { viaService, viaServiceWrite } from "../wire/transport";

/**
 * District → school seat deployment over billing-svc's seat pool
 * (docs/redteam-2026-10-23-backend-remediation.md RT-03/RT-06):
 *   GET  /api/billing/:tenantId/pool
 *   POST /api/billing/:tenantId/allocate
 * Capacity is separate server numbers — purchased, allocated now, future
 * committed, used, available — so a future grant never reads as spare seats.
 */
export interface Capacity {
  purchased: number;
  allocatedNow: number;
  futureCommitted: number;
  used: number;
  available: number;
}
export interface SchoolAllocation {
  schoolId: string;
  allocatedNow: number;
}
export interface PendingAllocation {
  fromSchoolId: string | null;
  toSchoolId: string;
  seats: number;
  effectiveAt: string;
}
/** A committed movement the server's timeline replay can no longer apply. */
export interface AllocationException {
  allocationId: string | null;
  reason: string;
  fromSchoolId: string | null;
  toSchoolId: string;
  seats: number;
  effectiveAt: string;
}
export interface SeatPool {
  planId: string | null;
  capacity: Capacity | null;
  allocations: SchoolAllocation[];
  pending: PendingAllocation[];
  exceptions: AllocationException[];
}

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});
const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const str = (v: unknown, d = ""): string => (typeof v === "string" ? v : d);
const strOrNull = (v: unknown): string | null => (typeof v === "string" ? v : null);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

export function adaptSeatPool(wire: unknown): SeatPool {
  const w = obj(wire);
  const p = obj(w.pool);
  const isNum = (k: string) => typeof p[k] === "number" && Number.isFinite(p[k] as number);
  return {
    planId: strOrNull(p.plan_id),
    // All-or-nothing: without future_committed, "available" can't be trusted.
    capacity: ["total", "allocated", "future_committed", "used", "available"].every(isNum)
      ? {
          purchased: num(p.total),
          allocatedNow: num(p.allocated),
          futureCommitted: num(p.future_committed),
          used: num(p.used),
          available: num(p.available),
        }
      : null,
    allocations: arr(w.allocations).map((a) => ({ schoolId: str(obj(a).tenant_id), allocatedNow: num(obj(a).allocated) })),
    pending: arr(w.pending).map((m) => {
      const o = obj(m);
      return { fromSchoolId: strOrNull(o.from_tenant_id), toSchoolId: str(o.to_tenant_id), seats: num(o.count), effectiveAt: str(o.effective_at) };
    }),
    exceptions: arr(w.exceptions).map((m) => {
      const o = obj(m);
      return {
        allocationId: strOrNull(o.allocation_id),
        reason: str(o.reason, "unknown"),
        fromSchoolId: strOrNull(o.from_tenant_id),
        toSchoolId: str(o.to_tenant_id),
        seats: num(o.count),
        effectiveAt: str(o.effective_at),
      };
    }),
  };
}

const unavailable = <T,>(): Promise<Result<T>> =>
  Promise.resolve({ status: "error", error: { code: "SERVICE_UNCONFIGURED", message: "Seat deployment is unavailable right now." } });

export const getSeatPool = (districtTenantId: string) =>
  viaService<unknown, SeatPool>("billing", `/api/billing/${encodeURIComponent(districtTenantId)}/pool`, adaptSeatPool, unavailable);

export interface AllocationInput {
  schoolId: string;
  seats: number;
  /** ISO date-time; the server validates it against the whole committed timeline. */
  effectiveAt: string;
  fromSchoolId?: string | null;
}
export const allocateSeats = (districtTenantId: string, input: AllocationInput) =>
  viaServiceWrite<unknown, unknown>(
    "billing",
    `/api/billing/${encodeURIComponent(districtTenantId)}/allocate`,
    {
      method: "POST",
      body: {
        to_tenant_id: input.schoolId,
        count: input.seats,
        effective_at: input.effectiveAt,
        ...(input.fromSchoolId ? { from_tenant_id: input.fromSchoolId } : {}),
      },
    },
    (w) => w,
    unavailable,
  );

/** 404/405/501 from the BFF = the route has not shipped in this environment. */
export function deploymentRouteMissing(r: Result<unknown>): boolean {
  return r.status === "error" && ["SVC_404", "SVC_405", "SVC_501", "SERVICE_UNCONFIGURED"].includes(r.error?.code ?? "");
}

function serverCode(r: Result<unknown>): string | undefined {
  if (r.status !== "error") return undefined;
  const c = (r.error?.details as Record<string, unknown> | undefined)?.code;
  return typeof c === "string" ? c : r.error?.code;
}

export function allocationErrorText(r: Result<unknown>): string {
  if (r.status !== "error") return "";
  switch (serverCode(r)) {
    case "seats.capacity_conflict":
      return "Not enough seats on that date — seats already committed to schools (now or on later dates) leave too few. Pick fewer seats or a different date.";
    case "scope.school_not_in_district":
      return "That school isn't linked to your district, so seats can't be assigned to it.";
    case "SVC_403":
      return "Only your district's admins can assign seats.";
    case "SVC_400":
      return "That date isn't valid. Choose the date the seats take effect.";
    case "STEP_UP_REQUIRED":
      return "Confirm your identity, then try again.";
    case "SERVICE_UNREACHABLE":
      return "We couldn't reach the server. Nothing was changed — try again.";
    default:
      return r.error?.message || "The assignment wasn't saved. Try again.";
  }
}
