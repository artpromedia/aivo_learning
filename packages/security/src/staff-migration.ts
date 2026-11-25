import { createHash } from "node:crypto";
import { staffRoleScope, type StaffPermission, type StaffRole } from "./staff-policy-catalog.js";

/**
 * Shadow comparator. Each row must come from the owning service's effective authorization
 * decision. The input adapter is responsible for verifying the roster/identity, permissions,
 * issuer, signatures and revocation watermark before proposing migration. This function never writes a grant.
 */
export interface EffectiveRight {
  permission: StaffPermission;
  scopeKey: string;
  predicateVersion: string;
  fields: readonly string[];
  expiresAtMs: number | null;
}
export interface StaffMigrationSubject {
  legacyWireRole: string;
  targetRole: StaffRole;
  verifiedWorkforceIdentity: boolean;
  sourceComplete: boolean;
  revoked: boolean;
  oldRights: readonly EffectiveRight[];
  proposedRights: readonly EffectiveRight[];
}
const roles: Record<string, StaffRole | undefined> = {
  PLATFORM_ADMIN: "sys", SALES: "sales", MARKETING: "marketing", SUPPORT: "support",
  CUSTOMER_CARE: "support", FINANCE: "finance", DEVOPS: "ops", ENGINEERING: "ops",
};
const safeKey = (s: string) => typeof s === "string" && /^[a-z0-9][a-z0-9_.:/-]{0,199}$/i.test(s);
function canonical(r: EffectiveRight) {
  return JSON.stringify([r.permission, r.scopeKey, r.predicateVersion, [...new Set(r.fields)].sort(), r.expiresAtMs]);
}
function id(r: EffectiveRight) {
  return JSON.stringify([r.permission, r.scopeKey, r.predicateVersion]);
}
function digest(values: Iterable<EffectiveRight>) {
  return createHash("sha256").update(JSON.stringify([...values].map(canonical).sort())).digest("hex");
}
function migrationAllowed(wireRole: string, r: EffectiveRight) {
  const [resource, verb] = r.permission.split(".");
  if (wireRole === "ENGINEERING" && verb !== "view") return false;
  if (wireRole === "CUSTOMER_CARE" && ["viewAs", "learnerEvidence", "authRecovery", "invites"].includes(resource)) return false;
  if (wireRole === "DEVOPS" && verb !== "view" && ["content", "announcements", "modelOversight"].includes(resource)) return false;
  return true;
}
function indexRows(rows: readonly EffectiveRight[], atMs: number) {
  const indexed = new Map<string, EffectiveRight>();
  for (const r of rows) {
    if (!r || typeof r !== "object" || !safeKey(r.permission) || !safeKey(r.scopeKey) || !safeKey(r.predicateVersion) ||
        !Array.isArray(r.fields) || !r.fields.every(safeKey) ||
        (r.expiresAtMs !== null && !Number.isSafeInteger(r.expiresAtMs))) return null;
    if (r.expiresAtMs !== null && r.expiresAtMs <= atMs) continue;
    if (indexed.has(id(r))) return null;
    indexed.set(id(r), r);
  }
  return indexed;
}

/** Results retain field, predicate and time limits. Flattening them to separate permission and scope arrays can expand access. */
export function compareStaffMigration(subject: StaffMigrationSubject, atMs: number) {
  if (!Number.isSafeInteger(atMs) || atMs <= 0) throw new Error("A fixed comparison time is required");
  const old = indexRows(subject.oldRights, atMs);
  const proposed = indexRows(subject.proposedRights, atMs);
  // Invalid input receives a distinct fingerprint and can never become a grant.
  const invalid = createHash("sha256").update("invalid-workforce-inventory-v1").digest("hex");
  const baseline = { priorEffectiveHash: old ? digest(subject.oldRights) : invalid,
    proposedHash: proposed ? digest(subject.proposedRights) : invalid };
  const retained: EffectiveRight[] = [];
  // Expose the permission name and an opaque constraint digest in the staff report.
  // Case references, child/subject IDs and scope predicates stay with the inventory owner.
  function publicKey(row: EffectiveRight) {
    return row.permission + "#" + createHash("sha256").update(id(row)).digest("hex");
  }
  const gains = new Set<string>();
  const losses = new Set<string>();
  if (!subject.verifiedWorkforceIdentity || !subject.sourceComplete || subject.revoked ||
      roles[subject.legacyWireRole] !== subject.targetRole || !old || !proposed) {
    return { ...baseline, quarantineState: "no_access" as const, retained, gainKeys: [], lossKeys: [] };
  }
  for (const [key, candidate] of proposed) {
    const previous = old.get(key);
    if (!previous || !staffRoleScope(subject.targetRole, candidate.permission) ||
        !migrationAllowed(subject.legacyWireRole, candidate)) { gains.add(publicKey(candidate)); continue; }
    const fields = [...new Set(candidate.fields.filter(f => previous.fields.includes(f)))].sort();
    // A read or export that asks for fields cannot become an unrestricted empty-field projection.
    if (candidate.fields.length && !fields.length) { gains.add(publicKey(candidate)); losses.add(publicKey(candidate)); continue; }
    const expiresAtMs = candidate.expiresAtMs === null ? previous.expiresAtMs :
      previous.expiresAtMs === null ? candidate.expiresAtMs : Math.min(candidate.expiresAtMs, previous.expiresAtMs);
    const effective = { ...candidate, fields, expiresAtMs };
    // Empty field lists carry no optional fields. Consumers must never interpret them as '*'.
    retained.push(effective);
    if (canonical(effective) !== canonical(candidate)) gains.add(publicKey(candidate));
    if (canonical(effective) !== canonical(previous)) losses.add(publicKey(candidate));
  }
  const retainedKeys = new Set(retained.map(id));
  for (const [key, row] of old) if (!retainedKeys.has(key)) losses.add(publicKey(row));
  retained.sort((l, r) => canonical(l).localeCompare(canonical(r)));
  return { ...baseline, quarantineState: gains.size ? "review_required" as const : "intersection_only" as const,
    retained, gainKeys: [...gains].sort(), lossKeys: [...losses].sort() };
}
