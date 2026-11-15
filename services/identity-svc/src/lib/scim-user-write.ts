/**
 * The one commit path for SCIM PUT / PATCH on a user.
 *
 * The route parses the IdP's request into a column patch; this module
 * applies it. It locks the row, re-decides every refusal against the locked
 * row (a concurrent promotion to platform staff, or a re-role into a child
 * account, cannot slip between the route's read and the write), writes,
 * revokes the account's sessions when its authority changed, and appends the
 * audit row — all in one transaction, so an audit failure leaves nothing
 * behind.
 */
import { and, eq, ne, sql } from "drizzle-orm";
import { users, sessions } from "@aivo/db";
import { createCounter, createLogger } from "@aivo/observability";
import { isPlatformRole } from "@aivo/security";
import { CHILD_ACCOUNT_ROLES, lockTenantRoster } from "../services/roster-core.js";

// Fastify runs with `logger: false` in this service, so `req.log` is a
// silent no-op, and the SCIM user routes answer a failed write themselves
// (a generic SCIM 500), so the service's error handler never sees it either.
// This logger and counter are therefore the only place such a failure is
// visible to operators.
const logger = createLogger("identity-svc.scim");
const userWriteFailed = createCounter("identity_scim_user_write_failed_total", [
  "operation",
  "sqlstate",
]);

export type ScimUserWriteOperation =
  | "create"
  | "replace"
  | "patch"
  | "deactivate"
  // Group writes (X24): the class-group mutation and its audit row share one
  // transaction, so a failure is reported through the same path.
  | "group_map"
  | "group_unmapped"
  | "group_patch"
  | "group_replace"
  | "group_delete_refused";

/** PostgreSQL SQLSTATE: exactly five upper-case alphanumerics. */
const SQLSTATE_RE = /^[0-9A-Z]{5}$/;
/** An unquoted schema identifier (table / column / constraint / routine). */
const IDENTIFIER_RE = /^[A-Za-z_][A-Za-z0-9_]{0,62}$/;
/** An error class name. */
const ERROR_NAME_RE = /^[A-Za-z][A-Za-z0-9]{0,63}$/;

export interface ScimUserWriteFailureFields {
  /** The thrown error's class — never its message. */
  errorName: string;
  sqlstate: string;
  routine: string | null;
  table: string | null;
  column: string | null;
  constraint: string | null;
}

/**
 * What may be said about a failed user write. Picked and shape-checked
 * fields only: a database error's `message` quotes the statement and its
 * parameters, and its `detail` can quote the offending row (emails, names),
 * so neither is ever read. The SQLSTATE comes from the driver error — the
 * `cause` of a query wrapper, or the error itself.
 */
export function describeScimUserWriteFailure(err: unknown): ScimUserWriteFailureFields {
  const outer = (err && typeof err === "object" ? err : {}) as Record<string, unknown>;
  const driver = (
    outer.cause && typeof outer.cause === "object" ? outer.cause : outer
  ) as Record<string, unknown>;
  const pick = (value: unknown, shape: RegExp): string | null =>
    typeof value === "string" && shape.test(value) ? value : null;
  // Query wrappers often keep the generic `name` "Error"; their class name
  // says more. Only for real Error instances, so a thrown plain object
  // cannot choose what is logged.
  const named = pick(outer.name, ERROR_NAME_RE);
  const className = err instanceof Error ? pick(err.constructor?.name, ERROR_NAME_RE) : null;
  return {
    errorName: (named && named !== "Error" ? named : className) ?? "Error",
    sqlstate: pick(driver.code, SQLSTATE_RE) ?? "none",
    routine: pick(driver.routine, IDENTIFIER_RE),
    table: pick(driver.table_name, IDENTIFIER_RE),
    column: pick(driver.column_name, IDENTIFIER_RE),
    constraint: pick(driver.constraint_name, IDENTIFIER_RE),
  };
}

/**
 * Report a user write that failed for a reason that is NOT a refusal (the
 * audit append failed, a database error, a deadlock): the transaction rolled
 * back and the IdP got a generic 500. One counted error line through the
 * real logger, carrying AIVO ids and the picked fields above — nothing the
 * IdP sent and nothing the database echoed.
 */
export function recordScimUserWriteFailure(input: {
  err: unknown;
  operation: ScimUserWriteOperation;
  requestId: string | null;
  tenantId: string | null;
  /** The scim_tokens row id (the audit log's actorId), never the bearer. */
  provisionerId: string | null;
}): void {
  const fields = describeScimUserWriteFailure(input.err);
  userWriteFailed.increment(1, { operation: input.operation, sqlstate: fields.sqlstate });
  logger.error("SCIM user write failed; transaction rolled back", {
    operation: input.operation,
    ...fields,
    request_id: input.requestId,
    tenantId: input.tenantId,
    provisionerId: input.provisionerId,
  });
}

/** A refusal the SCIM route answers with a SCIM error body. */
export class ScimUserWriteRefusal extends Error {
  constructor(
    public readonly status: number,
    detail: string,
    public readonly scimType?: string,
  ) {
    super(detail);
    this.name = "ScimUserWriteRefusal";
  }
}

export interface ScimUserPatch {
  email?: string;
  name?: string;
  role?: string;
  externalId?: string;
  deactivatedAt?: Date | null;
}

/**
 * `target.updatedAt` is the row version the route read and compiled the
 * command against (R3 stale-write check). If the locked row carries a
 * different version, another writer changed the account in between and the
 * IdP's command was decided against a row that no longer exists: 409, and
 * nothing is written. The IdP re-reads and retries.
 */
export async function commitScimUserPatch(
  db: any,
  target: { id: string; tenantId: string; updatedAt?: Date | string | null },
  patch: ScimUserPatch,
  audit: (tx: any, updated: any) => Promise<void>,
): Promise<any> {
  return db.transaction(async (tx: any) => {
    // An address or externalId change is decided under the tenant's
    // provisioning lock (the lock POST and the roster core take), taken
    // BEFORE the row lock so it orders the same way they do.
    if (patch.email !== undefined || patch.externalId !== undefined) {
      await lockTenantRoster(tx, target.tenantId);
    }
    const [current] = await tx
      .select()
      .from(users)
      .where(and(eq(users.id, target.id), eq(users.tenantId, target.tenantId)))
      .for("update");
    if (!current) throw new ScimUserWriteRefusal(404, "User not found");
    // Every platform role, whatever the patch says: staff lifecycle is never
    // an IdP's to drive.
    if (isPlatformRole(current.role)) {
      throw new ScimUserWriteRefusal(403, "Platform staff cannot be modified via SCIM", "noTarget");
    }

    const roleChanged = patch.role !== undefined && patch.role !== current.role;
    // IX04: never re-role a child's / family's account into staff.
    if (roleChanged && CHILD_ACCOUNT_ROLES.has(current.role)) {
      throw new ScimUserWriteRefusal(400, "This account's role cannot be changed via SCIM", "mutability");
    }
    if (target.updatedAt !== undefined && target.updatedAt !== null) {
      const expected = new Date(target.updatedAt).getTime();
      const actual = current.updatedAt ? new Date(current.updatedAt).getTime() : NaN;
      if (!Number.isFinite(expected) || actual !== expected) {
        // RFC 7644 §3.12: 409 Conflict; no scimType names a version conflict.
        throw new ScimUserWriteRefusal(409, "The user changed since it was read; re-read it and retry");
      }
    }
    // Case-insensitive: the routes lowercase the IdP's value, and an address
    // stored in mixed case being normalized is not a new sign-in address.
    const emailChanged =
      patch.email !== undefined && patch.email.toLowerCase() !== (current.email ?? "").toLowerCase();
    const externalIdChanged = patch.externalId !== undefined && patch.externalId !== current.externalId;
    // Uniqueness inside the tenant, exactly as POST decides it: another
    // account already holding the address or the externalId is a conflict,
    // never a silent duplicate.
    if (emailChanged || externalIdChanged) {
      const clauses = [
        ...(emailChanged ? [sql`lower(${users.email}) = ${patch.email!.toLowerCase()}`] : []),
        ...(externalIdChanged ? [eq(users.externalId, patch.externalId!)] : []),
      ];
      const [taken] = await tx
        .select({ id: users.id })
        .from(users)
        .where(
          and(
            eq(users.tenantId, target.tenantId),
            ne(users.id, current.id),
            clauses.length === 1 ? clauses[0] : sql`(${clauses[0]} OR ${clauses[1]})`,
          ),
        )
        .limit(1);
      if (taken) {
        throw new ScimUserWriteRefusal(409, "userName or externalId already belongs to another user", "uniqueness");
      }
    }
    const activeChanged =
      patch.deactivatedAt !== undefined && (patch.deactivatedAt === null) !== (current.deactivatedAt === null);

    const [updated] = await tx
      .update(users)
      .set({
        ...patch,
        // The new address has not been proven to AIVO.
        ...(emailChanged ? { emailVerified: false } : {}),
        updatedAt: new Date(),
      })
      .where(and(eq(users.id, current.id), eq(users.tenantId, target.tenantId)))
      .returning();

    // Authority changed (role, sign-in address, activation either way), or
    // the account is deactivated after this write: no session survives.
    if (roleChanged || emailChanged || activeChanged || updated.deactivatedAt) {
      await tx.delete(sessions).where(eq(sessions.userId, current.id));
    }
    await audit(tx, updated);
    return updated;
  });
}
