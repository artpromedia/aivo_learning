import type { Result } from "@/lib/contracts/types";
import { viaService, viaServiceWrite } from "../wire/transport";

/**
 * District → school deployment (docs/commercial/frontend-consumer-contract.md
 * §D). Capacity is five separate server numbers — purchased, allocated now,
 * future committed, used, available — so a future grant can never read as
 * spare seats (RT-03). Kept out of `../index` until the backend ships; an
 * unshipped route renders as unavailable, never as an empty district.
 */
export type AllocationStatus = "scheduled" | "effective" | "cancelled" | "rejected" | "conflict";
export type DeploymentCapability =
  | "deployment.allocate"
  | "deployment.amend"
  | "deployment.cancel"
  | "deployment.nominate_admin";

export interface Capacity {
  purchased: number;
  allocatedNow: number;
  futureCommitted: number;
  used: number;
  available: number;
}
export interface SchoolDeployment {
  schoolId: string;
  name: string;
  eligible: boolean;
  ineligibleReason: string | null;
  allocatedNow: number;
  futureCommitted: number;
  used: number;
  readiness: {
    adminInvite: "none" | "queued" | "sent" | "accepted" | "failed" | "expired";
    roster: "not_started" | "importing" | "partial" | "ready" | "failed";
    openTasks: number;
    blockers: string[];
  };
}
export interface Allocation {
  id: string;
  schoolId: string;
  seats: number;
  effectiveAt: string;
  status: AllocationStatus;
  conflictReason: string | null;
}
export interface DistrictDeployment {
  asOf: string;
  version: number;
  capacity: Capacity | null;
  schools: SchoolDeployment[];
  allocations: Allocation[];
  capabilities: DeploymentCapability[];
}

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});
const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const str = (v: unknown, d = ""): string => (typeof v === "string" ? v : d);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const oneOf = <T extends string>(v: unknown, allowed: readonly T[], d: T): T => (allowed.includes(v as T) ? (v as T) : d);

export function adaptDeployment(wire: unknown): DistrictDeployment {
  const w = obj(wire);
  const c = w.capacity == null ? null : obj(w.capacity);
  return {
    asOf: str(w.asOf),
    version: num(w.version),
    // Capacity is all-or-nothing: a partial block would let "available" be read
    // without the future commitments that reduce it.
    capacity:
      c && ["purchased", "allocatedNow", "futureCommitted", "used", "available"].every((k) => typeof c[k] === "number")
        ? { purchased: num(c.purchased), allocatedNow: num(c.allocatedNow), futureCommitted: num(c.futureCommitted), used: num(c.used), available: num(c.available) }
        : null,
    schools: arr(w.schools).map((s) => {
      const o = obj(s);
      const r = obj(o.readiness);
      return {
        schoolId: str(o.schoolId),
        name: str(o.name),
        eligible: o.eligible === true,
        ineligibleReason: typeof o.ineligibleReason === "string" ? o.ineligibleReason : null,
        allocatedNow: num(o.allocatedNow),
        futureCommitted: num(o.futureCommitted),
        used: num(o.used),
        readiness: {
          adminInvite: oneOf(r.adminInvite, ["none", "queued", "sent", "accepted", "failed", "expired"] as const, "none"),
          roster: oneOf(r.roster, ["not_started", "importing", "partial", "ready", "failed"] as const, "not_started"),
          openTasks: num(r.openTasks),
          blockers: arr(r.blockers).filter((b): b is string => typeof b === "string"),
        },
      };
    }),
    allocations: arr(w.allocations).map((a) => {
      const o = obj(a);
      return {
        id: str(o.id),
        schoolId: str(o.schoolId),
        seats: num(o.seats),
        effectiveAt: str(o.effectiveAt),
        status: oneOf(o.status, ["scheduled", "effective", "cancelled", "rejected", "conflict"] as const, "conflict"),
        conflictReason: typeof o.conflictReason === "string" ? o.conflictReason : null,
      };
    }),
    capabilities: arr(w.capabilities).filter((x): x is DeploymentCapability => typeof x === "string") as DeploymentCapability[],
  };
}

const unavailable = <T,>(): Promise<Result<T>> =>
  Promise.resolve({ status: "error", error: { code: "SERVICE_UNCONFIGURED", message: "Deployment is unavailable right now." } });

export const getDistrictDeployment = () =>
  viaService<unknown, DistrictDeployment>("billing", "/api/district/deployment", adaptDeployment, unavailable, { contractErrors: true });

export const getSchoolDeployment = (schoolId: string) =>
  viaService<unknown, DistrictDeployment>(
    "billing",
    `/api/school/${encodeURIComponent(schoolId)}/deployment`,
    adaptDeployment,
    unavailable,
    { contractErrors: true },
  );

export interface AllocationInput {
  schoolId: string;
  seats: number;
  effectiveAt: string;
  nominateAdminEmail?: string;
  expectedVersion: number;
}
export const createAllocation = (input: AllocationInput) =>
  viaServiceWrite<unknown, unknown>(
    "billing",
    "/api/district/deployment/allocations",
    { method: "POST", body: input, contractErrors: true },
    (w) => w,
    unavailable,
  );

export const cancelAllocation = (id: string, expectedVersion: number) =>
  viaServiceWrite<unknown, unknown>(
    "billing",
    `/api/district/deployment/allocations/${encodeURIComponent(id)}/cancel`,
    { method: "POST", body: { expectedVersion }, contractErrors: true },
    (w) => w,
    unavailable,
  );

/** 404/501 from the BFF (SVC_404 / SVC_501) = the route has not shipped. */
export function deploymentRouteMissing(r: Result<unknown>): boolean {
  return r.status === "error" && ["SVC_404", "SVC_405", "SVC_501", "SERVICE_UNCONFIGURED"].includes(r.error?.code ?? "");
}

export function allocationErrorText(r: Result<unknown>): string {
  if (r.status !== "error") return "";
  switch (r.error?.code) {
    case "CAPACITY_CONFLICT":
      return "Not enough seats on that date — other schools already have seats committed then. Pick fewer seats or a later date.";
    case "VERSION_CONFLICT":
      return "Seat assignments changed while you were editing. We reloaded the latest numbers — review and try again.";
    case "SCOPE_MISMATCH":
    case "SVC_403":
      return "That school isn't in your district's scope.";
    case "STEP_UP_REQUIRED":
      return "Confirm your identity, then try again.";
    case "SERVICE_UNREACHABLE":
      return "We couldn't reach the server. Nothing was changed — try again.";
    default:
      return r.error?.message || "The assignment wasn't saved. Try again.";
  }
}
