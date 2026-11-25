import { staffRoleScope, type StaffPermission, type StaffRole, type StaffScope } from "./staff-policy-catalog.js";

export * from "./staff-policy-catalog.js";

export const STAFF_POLICY_VERSION = "workforce.v1" as const;
const minute = 60_000;

export interface StaffPrincipal {
  realm: "workforce";
  staffId: string;
  sessionId: string;
  assignmentId: string;
  epoch: number;
  policyVersion: string;
  authenticatedAtMs: number;
  lastActiveAtMs: number;
  expiresAtMs: number;
  mfaAtMs: number;
  // Set only by the workforce authenticator after validating the issuer's actual assurance evidence.
  phishingResistant: boolean;
  active: boolean;
}

export interface StaffAssignment {
  id: string;
  staffId: string;
  role: StaffRole;
  currentEpoch: number;
  policyVersion: string;
  active: boolean;
  startsAtMs: number;
  expiresAtMs: number | null;
  kind: "permanent" | "temporary" | "emergency";
  // Exact keys read from the selected assignment by the workforce authority.
  scopeKeys: readonly string[];
  // Effective per-person ceiling (including migration restrictions). No wildcard expansion.
  permissions: readonly StaffPermission[];
}

/**
 * A fresh, server-resolved relationship for one action, subject, purpose and target.
 * Owners resolve district/region membership, case + child + basis, book, audit mandate,
 * report release/recipient or self ownership as applicable. Do not deserialize this type
 * from a browser, bearer body, query, proposed change or client-supplied scope list.
 * The scope key must identify the full tenant/context (including family vs school).
 */
export interface StaffScopeEvidence {
  scope: StaffScope;
  scopeKey: string;
  assignmentId: string;
  staffId: string;
  epoch: number;
  action: StaffPermission;
  resourceId: string;
  purpose: string;
  subjectId: string | null;
  checkedAtMs: number;
  expiresAtMs: number;
  allowedFields: readonly string[];
}

export interface StaffTarget {
  id: string;
  scopeKey: string;
  purpose: string;
  subjectId: string | null;
  // For self-scoped resources, from the stored object or verified new owner.
  ownerStaffId?: string;
  // From the owning record for access decisions, never from the proposed actor.
  targetStaffId?: string;
  requesterStaffId?: string;
  affectedStaffIds?: readonly string[];
  // For reasoned reads, use a server-validated reason or case-decision reference, not narrative.
  reasonRef?: string;
  // For progress drilldown the owner supplies the actual requested depth.
  level?: "platform" | "district" | "school" | "class" | "learner";
  evidence: StaffScopeEvidence | null;
}

export interface StaffAccessInput {
  nowMs: number;
  principal: StaffPrincipal | null;
  assignment: StaffAssignment | null;
  action: StaffPermission;
  resource: StaffTarget;
}

export type StaffProjection =
  | "administration" | "district" | "support-case" | "released-aggregate"
  | "finance" | "campaign" | "audit" | "operations" | "privacy-case"
  | "own" | "authorized-report";

export type StaffDenial =
  | "session" | "assignment" | "policy" | "permission" | "scope" | "purpose"
  | "independence" | "step-up" | "emergency-limit";

export type StaffDecision =
  | { allowed: false; reason: StaffDenial; policyVersion: typeof STAFF_POLICY_VERSION }
  | {
      allowed: true;
      action: StaffPermission;
      role: StaffRole;
      scope: StaffScope;
      projection: StaffProjection;
      allowedFields: readonly string[];
      checkedAtMs: number;
      expiresAtMs: number;
      resourceId: string;
      scopeKey: string;
      subjectId: string | null;
      purpose: string;
      policyVersion: typeof STAFF_POLICY_VERSION;
    };

const projections: Record<StaffScope, StaffProjection> = {
  G: "administration", D: "district", C: "support-case", A: "released-aggregate", F: "finance",
  M: "campaign", U: "audit", O: "operations", P: "privacy-case", I: "own", R: "authorized-report",
};

const realId = (value: unknown): value is string =>
  typeof value === "string" && value.length > 0 && value.length <= 256 &&
  value === value.trim() && !/[\u0000-\u001f\u007f]/.test(value);
const timestamp = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value) && value > 0;
const validEpoch = (value: number) => Number.isSafeInteger(value) && value >= 0;

function validSession(p: StaffPrincipal, now: number): boolean {
  return p.realm === "workforce" && p.active === true && p.phishingResistant === true &&
    realId(p.staffId) && realId(p.sessionId) && realId(p.assignmentId) && validEpoch(p.epoch) &&
    timestamp(p.authenticatedAtMs) && p.authenticatedAtMs <= now && now - p.authenticatedAtMs < 8 * 60 * minute &&
    timestamp(p.lastActiveAtMs) && p.lastActiveAtMs >= p.authenticatedAtMs && p.lastActiveAtMs <= now &&
    now - p.lastActiveAtMs < 15 * minute && timestamp(p.expiresAtMs) && now < p.expiresAtMs &&
    timestamp(p.mfaAtMs) && p.mfaAtMs >= p.authenticatedAtMs && p.mfaAtMs <= now;
}

function activeAssignment(a: StaffAssignment, p: StaffPrincipal, now: number): boolean {
  if (a.active !== true || a.staffId !== p.staffId || a.id !== p.assignmentId || a.currentEpoch !== p.epoch ||
      !timestamp(a.startsAtMs) || a.startsAtMs > now) return false;
  if (a.expiresAtMs !== null && (!timestamp(a.expiresAtMs) || now >= a.expiresAtMs)) return false;
  if (a.kind === "permanent") return true;
  if (a.expiresAtMs === null) return false;
  const span = a.expiresAtMs - a.startsAtMs;
  return (a.kind === "temporary" && span <= 8 * 60 * minute) ||
    (a.kind === "emergency" && span <= 30 * minute);
}

function deny(reason: StaffDenial): StaffDecision {
  return { allowed: false, reason, policyVersion: STAFF_POLICY_VERSION };
}

const governedTarget = new Set<string>(["assignments.create", "assignments.edit", "assignments.approve",
  "assignments.delete", "staff.create", "staff.edit", "emergency.create", "emergency.approve", "emergency.delete"]);
const reasoned = new Set<string>(["learners.view", "learnerEvidence.view", "viewAs.create", "authRecovery.create"]);
const protectedChange = new Set<string>(["settings", "featureFlags", "integrations", "roles", "assignments",
  "staff", "emergency", "privacyCases", "deletionRequests", "retention", "modelOversight", "content", "announcements"]);
const emergencyBlocked = new Set<string>(["staff", "roles", "assignments", "accessRequests",
  "reviews", "emergency", "auditEvents", "authRecovery", "invites", "sessions", "viewAs", "consentContacts",
  "privacyCases", "deletionRequests", "retention", "settings", "integrations", "schedules"]);

function correctScope(e: StaffScopeEvidence, a: StaffAssignment, t: StaffTarget, action: StaffPermission,
  jobScope: StaffScope, now: number, authenticatedAtMs: number): boolean {
  return e.scope === jobScope && realId(t.id) && e.resourceId === t.id &&
    realId(t.scopeKey) && t.scopeKey !== "*" && e.scopeKey === t.scopeKey &&
    Array.isArray(a.scopeKeys) && a.scopeKeys.includes(t.scopeKey) && e.assignmentId === a.id && e.staffId === a.staffId &&
    e.epoch === a.currentEpoch && e.action === action && e.purpose === t.purpose &&
    (t.subjectId === null || realId(t.subjectId)) && e.subjectId === t.subjectId &&
    timestamp(e.checkedAtMs) && e.checkedAtMs >= Math.max(a.startsAtMs, authenticatedAtMs) &&
    e.checkedAtMs <= now && timestamp(e.expiresAtMs) && now < e.expiresAtMs &&
    Array.isArray(e.allowedFields) && e.allowedFields.every(realId) &&
    (jobScope !== "I" || t.ownerStaffId === a.staffId);
}

function requiresStepUp(action: StaffPermission): boolean {
  const [name, verb] = action.split(".");
  return verb === "approve" || verb === "export" || reasoned.has(action) ||
    (protectedChange.has(name) && verb !== "view");
}

/** Additional, object-independent rules that apply even if the service supplied a scope receipt. */
function boundary(a: StaffAssignment, t: StaffTarget, action: StaffPermission, p: StaffPrincipal, now: number): StaffDenial | null {
  const [name, verb] = action.split(".");
  if (governedTarget.has(action) && (!realId(t.targetStaffId) || t.targetStaffId === a.staffId)) return "independence";
  if (name === "roles" && verb !== "view" && (!Array.isArray(t.affectedStaffIds) ||
      t.affectedStaffIds.some(x => !realId(x) || x === a.staffId))) return "independence";
  if (verb === "approve" && (!realId(t.requesterStaffId) || t.requesterStaffId === a.staffId ||
      t.targetStaffId === a.staffId)) return "independence";
  if (a.kind === "emergency" && (verb === "export" || verb === "approve" || emergencyBlocked.has(name))) return "emergency-limit";
  if (reasoned.has(action) && (!realId(t.subjectId) || !realId(t.reasonRef))) return "purpose";
  if (action === "progress.view") {
    if (!t.level || !["platform","district","school","class"].includes(t.level)) return "scope";
    if (a.role === "marketing" && t.level !== "platform") return "scope";
    if ((a.role === "sales" || a.role === "finance") && (t.level === "school" || t.level === "class")) return "scope";
  }
  if (requiresStepUp(action) && now - p.mfaAtMs >= 5 * minute) return "step-up";
  return null;
}

/**
 * Evaluates fresh owner evidence against current session and assignment. An allow is only a
 * policy decision, never a business approval, release, audit receipt or permission to return raw rows.
 * The owner commits any required audit/outbox/approval atomically and checks again on delivery.
 */
export function decideStaffAccess(input: StaffAccessInput): StaffDecision {
  const { nowMs, principal, assignment, action, resource } = input;
  if (!timestamp(nowMs) || !principal || !validSession(principal, nowMs)) return deny("session");
  if (!assignment || !activeAssignment(assignment, principal, nowMs)) return deny("assignment");
  if (principal.policyVersion !== STAFF_POLICY_VERSION || assignment.policyVersion !== STAFF_POLICY_VERSION) return deny("policy");
  const scope = staffRoleScope(assignment.role, action);
  if (!scope || !Array.isArray(assignment.permissions) || !assignment.permissions.includes(action)) return deny("permission");
  if (!resource || !realId(resource.purpose)) return deny("purpose");
  const e = resource.evidence;
  if (!e || !correctScope(e, assignment, resource, action, scope, nowMs, principal.authenticatedAtMs)) return deny("scope");
  const problem = boundary(assignment, resource, action, principal, nowMs);
  if (problem) return deny(problem);
  const expiresAtMs = Math.min(e.expiresAtMs, principal.expiresAtMs, assignment.expiresAtMs ?? Infinity,
    principal.authenticatedAtMs + 8 * 60 * minute, principal.lastActiveAtMs + 15 * minute,
    requiresStepUp(action) ? principal.mfaAtMs + 5 * minute : Infinity);
  return { allowed: true, action, role: assignment.role, scope, projection: projections[scope], checkedAtMs: nowMs, expiresAtMs,
    allowedFields: Object.freeze([...e.allowedFields]), resourceId: resource.id, scopeKey: resource.scopeKey,
    subjectId: resource.subjectId, purpose: resource.purpose, policyVersion: STAFF_POLICY_VERSION };
}

/** An owning service classifies each permitted scalar in its versioned response contract. */
export type StaffFieldClass = "status" | "receipt" | "district" | "aggregate" | "staffDirectory"
  | "finance" | "diagnostic" | "operations" | "policy" | "campaign" | "adultDelivery"
  | "caseReference" | "learnerProgress" | "privacySubject" | "auditEvidence";

export interface StaffFieldRule {
  name: string;
  classification: StaffFieldClass;
}
export interface StaffProjectionRow {
  resourceId: string;
  scopeKey: string;
  subjectId: string | null;
  values: Readonly<Record<string, unknown>>;
}

type AllowedStaffDecision = Extract<StaffDecision, { allowed: true }>;
type SafeScalar = string | number | boolean | null;

function fieldAllowed(d: AllowedStaffDecision, field: StaffFieldClass): boolean {
  // The progress explorer only returns released aggregates. An assigned support or privacy
  // case can open a separate authorized evidence view, never identify a child in this one.
  if (d.action === "progress.view") return field === "status" || field === "receipt" || field === "aggregate";
  switch (field) {
    case "status": case "receipt": return true;
    case "aggregate": return d.projection === "authorized-report" ||
      d.action === "health.view" || d.action === "modelOversight.view";
    case "district": return ["D","F","C","P","G"].includes(d.scope);
    case "staffDirectory": return d.scope === "G" && d.role === "sys";
    case "auditEvidence": return d.scope === "U" || (d.scope === "G" && d.role === "sys");
    case "finance": return d.scope === "F" && d.role === "finance";
    case "operations": return d.scope === "O" && d.role === "ops";
    case "policy": return d.scope === "G" && d.role === "sys";
    case "campaign": return d.scope === "M" && d.role === "marketing";
    case "adultDelivery": return d.action === "consentContacts.export" && d.scope === "M";
    case "diagnostic": return d.scope === "C" || d.scope === "O";
    case "caseReference": return d.scope === "C" || d.scope === "P";
    case "learnerProgress": return (d.scope === "C" || d.scope === "P") && d.action === "learnerEvidence.view";
    case "privacySubject": return d.scope === "P" && d.role === "privacy" && d.subjectId !== null;
    default: return false;
  }
}

function safeScalar(value: unknown): value is SafeScalar {
  return value === null || typeof value === "string" || typeof value === "boolean" ||
    (typeof value === "number" && Number.isFinite(value));
}

/**
 * Project one row before serialization. Rows, nested objects and unclassified fields never
 * pass through wholesale. Build fresh per-resource decisions in the service transaction and
 * never reuse a decision across pages, role switches, scheduled jobs or streams.
 */
export function projectStaffFields(decision: StaffDecision, row: StaffProjectionRow,
  rules: readonly StaffFieldRule[], nowMs: number = Date.now()): Record<string, SafeScalar> {
  const result: Record<string, SafeScalar> = Object.create(null);
  if (!decision.allowed || !timestamp(nowMs) || nowMs < decision.checkedAtMs || nowMs >= decision.expiresAtMs ||
      row.resourceId !== decision.resourceId || row.scopeKey !== decision.scopeKey ||
      row.subjectId !== decision.subjectId) return result;
  for (const rule of rules) {
    if (!realId(rule.name) || !decision.allowedFields.includes(rule.name) || !fieldAllowed(decision, rule.classification)) continue;
    if (!Object.hasOwn(row.values, rule.name)) continue;
    const value = row.values[rule.name];
    if (safeScalar(value)) result[rule.name] = value;
  }
  return result;
}
