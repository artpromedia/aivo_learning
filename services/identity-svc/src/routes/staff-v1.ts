/**
 * P5 (D04 handoff) — platform staff v1:
 *
 *   GET  /api/admin/staff?contract=v1          (directory + action grants)
 *   POST /api/admin/staff/:id/lifecycle        (platform-staff-lifecycle.v1)
 *   POST /api/admin/staff/invitations          (platform-staff-invitation.v1)
 *   GET  /api/admin/staff/operations/:idempotencyKey
 *
 * Contract spine (contracts/d04-operators.md):
 *   - Authority is SERVER-owned per row: each directory row carries bound,
 *     expiring ActionGrants ({actorId, targetId, targetVersion, expiresAt,
 *     stepUp}); the client renders what the server granted, never derives
 *     authority from role names.
 *   - Writes: capability `staff:provision` + step-up `role:change`
 *     (requireStepUp — flag-gated exactly like the B07 routes), an
 *     `Idempotency-Key`, and `expectedVersion` optimistic concurrency.
 *   - Idempotency: (actor, key) → sha256(body) + stored receipt for 24 h.
 *     Same key + same body replays the stored receipt with `replayed:true`;
 *     same key + different body is 409 IDEMPOTENCY_KEY_REUSED. A denial or
 *     refusal never consumes the key (only committed operations store).
 *   - Persistence + audit + outbox email commit in ONE transaction
 *     (runAdminOperation). Suspend revokes every session; invitations are
 *     hashed-token rows (district_admin_invites) + outbox email — no temp
 *     password, no token in any response, receipt or audit row.
 *   - Error codes exactly as written: VERSION_CONFLICT{currentVersion},
 *     LAST_ADMIN, SELF_ACTION, PRIVILEGED_SEAT, SEAT_LIMIT (never emitted —
 *     no seat ledger exists), EMAIL_IN_USE, IDEMPOTENCY_KEY_REUSED,
 *     STAFF_NOT_FOUND, INVALID_TRANSITION, VALIDATION, OPERATION_NOT_FOUND.
 */
import type { FastifyInstance } from "fastify";
import crypto from "crypto";
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import {
  districtAdminInvites,
  idempotencyKeys,
  runAdminOperation,
  sessions,
  users,
} from "@aivo/db";
import {
  OPERATOR_ROLE_PROVISIONING,
  PLATFORM_ADMIN_ROLES,
  PROVISIONABLE_OPERATOR_ROLES,
  Permission,
  isProvisionableOperatorRole,
  rolePermissions,
  type Role,
} from "@aivo/security";
import {
  deriveInvitationState,
  type AdminOperationActor,
  type InvitationDeliverySnapshot,
  type InvitationState,
} from "@aivo/admin-contracts";
import { INVITE_EMAIL_EVENT, inviteDeliverySnapshots } from "../lib/staff-invite-operations.js";
import { notifyWebSessionsRevoked, type WebSessionRevocationReason } from "../lib/web-session-revocation.js";
import { requireStepUp } from "./step-up.js";
import { ensurePermission, hasRoutePermission, requirePlatformStaffActor } from "./staff.js";

export const STAFF_DIRECTORY_CONTRACT = "platform-staff-directory.v1" as const;
export const STAFF_LIFECYCLE_CONTRACT = "platform-staff-lifecycle.v1" as const;
export const STAFF_INVITATION_CONTRACT = "platform-staff-invitation.v1" as const;
export const STAFF_OPERATION_CONTRACT = "platform-staff-operation.v1" as const;

const LIFECYCLE_ROUTE = "identity.staff.lifecycle";
const INVITATION_ROUTE = "identity.staff.invitations";
const IDEMPOTENCY_TTL_MS = 24 * 3600_000;
const GRANT_TTL_MS = 5 * 60_000;
const INVITE_TTL_HOURS = 72;

const LIFECYCLE_ACTIONS = [
  "role_change",
  "suspend",
  "reactivate",
  "reset_credential",
  "revoke_sessions",
  "invite_resend",
  "invite_revoke",
] as const;
type LifecycleAction = (typeof LIFECYCLE_ACTIONS)[number];
type GrantAction = LifecycleAction | "invite_create";

type AccountState = "invited" | "active" | "suspended";

interface DirectoryUserRow {
  id: string;
  tenantId: string;
  email: string;
  name: string;
  role: string;
  passwordHash: string | null;
  deactivatedAt: Date | null;
  lastLoginAt: Date | null;
  updatedAt: Date | null;
}

interface InviteRow {
  id: string;
  email: string;
  tokenHash: string;
  expiresAt: Date | null;
  acceptedAt: Date | null;
  revokedAt: Date | null;
  createdAt: Date | null;
}

/** Typed denial thrown inside the transactional mutate — nothing commits,
 *  the idempotency key is NOT consumed, and the route maps it verbatim. */
class StaffV1Denial extends Error {
  constructor(
    readonly status: number,
    readonly codeValue: string,
    message: string,
    readonly extra: Record<string, unknown> = {},
  ) {
    super(message);
    this.name = "StaffV1Denial";
  }
}

/** Roles whose holders count toward the last-admin rule: the ability to
 *  provision/manage staff must never reach zero active holders.
 *  Permission.All (PLATFORM_ADMIN) implies every capability. */
const STAFF_PROVISION_ROLES: readonly string[] = (
  Object.keys(rolePermissions) as Role[]
).filter(
  (role) =>
    rolePermissions[role].includes(Permission.StaffProvision) ||
    rolePermissions[role].includes(Permission.All),
);

function hashInviteToken(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

function sha256(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

/** Canonical body digest for key-reuse detection (stable key order). */
function bodyDigest(body: unknown): string {
  const canonical = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(canonical);
    if (v && typeof v === "object") {
      return Object.fromEntries(
        Object.keys(v as Record<string, unknown>)
          .sort()
          .map((k) => [k, canonical((v as Record<string, unknown>)[k])]),
      );
    }
    return v;
  };
  return sha256(JSON.stringify(canonical(body)));
}

/** Opaque row version: changes on every lifecycle/role/invite mutation
 *  (updatedAt moves on user mutations; the invite component moves on
 *  create/resend/revoke since the token or revokedAt changes). */
function versionOf(user: DirectoryUserRow, invite: InviteRow | null): string {
  return sha256(
    [
      user.id,
      user.updatedAt?.toISOString() ?? "",
      user.role,
      user.deactivatedAt?.toISOString() ?? "",
      invite ? `${invite.tokenHash}:${invite.revokedAt?.toISOString() ?? ""}` : "",
    ].join("|"),
  ).slice(0, 24);
}

function accountStateOf(user: DirectoryUserRow, inviteState: InvitationState | null): AccountState {
  if (user.deactivatedAt) return "suspended";
  if (
    inviteState &&
    inviteState !== "accepted" &&
    inviteState !== "revoked" &&
    inviteState !== "expired" &&
    !user.passwordHash
  ) {
    return "invited";
  }
  return "active";
}

function idempotencyKeyFrom(req: { headers: Record<string, unknown> }): string | null {
  const raw = req.headers["idempotency-key"];
  const key = Array.isArray(raw) ? raw[0] : raw;
  if (!key || typeof key !== "string") return null;
  const trimmed = key.trim();
  return trimmed.length > 0 && trimmed.length <= 255 ? trimmed : null;
}

function inviteUrlFor(rawToken: string): string {
  return `${process.env.WEB_BASE_URL || "https://app.aivolearning.com"}/accept-invite?token=${rawToken}`;
}

function actorsFrom(user: {
  sub: string;
  role: string;
  email?: string;
  name?: string;
  impersonatedBy?: string;
}): { actor: AdminOperationActor; impersonator: AdminOperationActor | null } {
  return {
    actor: { id: user.sub, role: user.role, name: user.name ?? null, email: user.email ?? null },
    impersonator: user.impersonatedBy ? { id: user.impersonatedBy, role: "PLATFORM_ADMIN" } : null,
  };
}

/** Latest operator invite per lower-cased email (newest row wins). */
async function latestInvitesByEmail(db: any, emails: readonly string[]): Promise<Map<string, InviteRow>> {
  const map = new Map<string, InviteRow>();
  if (emails.length === 0) return map;
  const rows: InviteRow[] = await db
    .select({
      id: districtAdminInvites.id,
      email: districtAdminInvites.email,
      tokenHash: districtAdminInvites.tokenHash,
      expiresAt: districtAdminInvites.expiresAt,
      acceptedAt: districtAdminInvites.acceptedAt,
      revokedAt: districtAdminInvites.revokedAt,
      createdAt: districtAdminInvites.createdAt,
    })
    .from(districtAdminInvites)
    .where(
      and(
        inArray(districtAdminInvites.email, [...emails]),
        inArray(districtAdminInvites.role as any, [...PROVISIONABLE_OPERATOR_ROLES] as string[]),
      ),
    )
    .orderBy(desc(districtAdminInvites.createdAt));
  for (const row of rows) {
    const key = (row.email ?? "").toLowerCase();
    if (!map.has(key)) map.set(key, row);
  }
  return map;
}

function inviteStateOf(
  invite: InviteRow | null,
  snapshots: Map<string, InvitationDeliverySnapshot>,
): InvitationState | null {
  if (!invite) return null;
  return deriveInvitationState({
    acceptedAt: invite.acceptedAt?.toISOString() ?? null,
    revokedAt: invite.revokedAt?.toISOString() ?? null,
    expiresAt: invite.expiresAt?.toISOString() ?? null,
    delivery: snapshots.get(invite.id) ?? null,
  });
}

interface ActionGrant {
  action: GrantAction;
  allowed: boolean;
  denial?: "self" | "last_admin" | "privileged_seat" | "seat_limit" | "insufficient_permission" | "invalid_state";
  actorId: string;
  targetId: string | null;
  targetVersion: string | null;
  expiresAt: string;
  stepUp: "role.change" | null;
  roles?: string[];
}

interface GrantContext {
  actorId: string;
  canProvision: boolean;
  /** Active holders of staff:provision authority (last-admin rule input). */
  activeProvisionHolders: number;
  assignableRoles: string[];
  now: Date;
}

function grantsForRow(
  row: { user: DirectoryUserRow; version: string; accountState: AccountState; inviteState: InvitationState | null },
  ctx: GrantContext,
): ActionGrant[] {
  const expiresAt = new Date(ctx.now.getTime() + GRANT_TTL_MS).toISOString();
  const base = (action: GrantAction): ActionGrant => ({
    action,
    allowed: true,
    actorId: ctx.actorId,
    targetId: row.user.id,
    targetVersion: row.version,
    expiresAt,
    stepUp: "role.change",
  });
  const deny = (action: GrantAction, denial: NonNullable<ActionGrant["denial"]>): ActionGrant => ({
    ...base(action),
    allowed: false,
    denial,
  });
  const privileged = (PLATFORM_ADMIN_ROLES as readonly string[]).includes(row.user.role) &&
    !isProvisionableOperatorRole(row.user.role);
  const self = row.user.id === ctx.actorId;
  const lastAdmin =
    STAFF_PROVISION_ROLES.includes(row.user.role) &&
    !row.user.deactivatedAt &&
    ctx.activeProvisionHolders <= 1;
  const inviteOpen =
    row.inviteState !== null &&
    row.inviteState !== "accepted" &&
    row.inviteState !== "revoked" &&
    row.inviteState !== "expired";

  const guard = (action: GrantAction, validState: boolean, lastAdminApplies: boolean): ActionGrant => {
    if (!ctx.canProvision) return deny(action, "insufficient_permission");
    if (privileged) return deny(action, "privileged_seat");
    if (self) return deny(action, "self");
    if (lastAdminApplies && lastAdmin) return deny(action, "last_admin");
    if (!validState) return deny(action, "invalid_state");
    return base(action);
  };

  const roleChange = guard("role_change", row.accountState !== "suspended", true);
  if (roleChange.allowed) {
    roleChange.roles = ctx.assignableRoles.filter((r) => r !== row.user.role);
  }
  return [
    roleChange,
    guard("suspend", row.accountState !== "suspended", true),
    guard("reactivate", row.accountState === "suspended", false),
    guard("reset_credential", row.accountState !== "suspended", false),
    guard("revoke_sessions", row.accountState !== "suspended", true),
    guard("invite_resend", inviteOpen, false),
    guard("invite_revoke", inviteOpen, false),
  ];
}

/**
 * The v1 directory handler — called from the legacy GET /api/admin/staff
 * route when the client asked `?contract=v1` (the legacy shape stays
 * byte-identical without it).
 */
export async function sendStaffDirectoryV1(db: any, req: any, reply: any): Promise<unknown> {
  const actor = req.user;
  const now = new Date();
  const query = (req.query ?? {}) as Record<string, string | string[] | undefined>;

  const userRows: DirectoryUserRow[] = await db
    .select({
      id: users.id,
      tenantId: users.tenantId,
      email: users.email,
      name: users.name,
      role: users.role,
      passwordHash: users.passwordHash,
      deactivatedAt: users.deactivatedAt,
      lastLoginAt: users.lastLoginAt,
      updatedAt: users.updatedAt,
    })
    .from(users)
    .where(inArray(users.role as any, [...PLATFORM_ADMIN_ROLES] as string[]));

  const invitesByEmail = await latestInvitesByEmail(
    db,
    userRows.map((u) => (u.email ?? "").toLowerCase()).filter((e) => e.length > 0),
  );
  const snapshots = await inviteDeliverySnapshots(
    db,
    [...invitesByEmail.values()].map((i) => i.id),
  );

  // The same gate the write routes enforce (permission bags included under
  // the RBAC v2 flag) — the directory's grants never promise more than a
  // write would allow.
  const canProvision = hasRoutePermission(actor, Permission.StaffProvision, ["PLATFORM_ADMIN"]);
  const activeProvisionHolders = userRows.filter(
    (u) => !u.deactivatedAt && STAFF_PROVISION_ROLES.includes(u.role),
  ).length;
  const ctx: GrantContext = {
    actorId: actor.sub,
    canProvision,
    activeProvisionHolders,
    assignableRoles: [...PROVISIONABLE_OPERATOR_ROLES] as string[],
    now,
  };

  let rows = userRows.map((user) => {
    const invite = invitesByEmail.get((user.email ?? "").toLowerCase()) ?? null;
    const inviteState = inviteStateOf(invite, snapshots);
    const version = versionOf(user, invite);
    const accountState = accountStateOf(user, inviteState);
    return { user, invite, inviteState, version, accountState };
  });

  // ── Grid query: q / tab / f / sort / cursor+size. The platform operator
  // directory is small and bounded, so filtering happens over the full,
  // already-loaded set (no partial page can hide an operator). ─────────────
  const q = typeof query.q === "string" ? query.q.trim().toLowerCase() : "";
  if (q) {
    rows = rows.filter(
      (r) => r.user.name.toLowerCase().includes(q) || (r.user.email ?? "").toLowerCase().includes(q),
    );
  }
  const tab = typeof query.tab === "string" ? query.tab : "";
  if (tab === "active" || tab === "suspended" || tab === "invited") {
    rows = rows.filter((r) => r.accountState === tab);
  } else if (tab) {
    return reply.code(400).send({ error: "unknown tab", code: "VALIDATION" });
  }
  const filters = Array.isArray(query.f) ? query.f : query.f ? [query.f] : [];
  for (const raw of filters) {
    const [field, op, ...rest] = String(raw).split(":");
    const value = rest.join(":");
    if (op !== "eq" || !value) return reply.code(400).send({ error: "unsupported filter", code: "VALIDATION" });
    if (field === "role") rows = rows.filter((r) => r.user.role === value);
    else if (field === "state") rows = rows.filter((r) => r.accountState === value);
    else return reply.code(400).send({ error: `unknown filter field "${field}"`, code: "VALIDATION" });
  }
  const sortRaw = typeof query.sort === "string" ? query.sort : "";
  if (sortRaw) {
    const [column, dir] = sortRaw.split(":");
    const factor = dir === "desc" ? -1 : dir === "asc" ? 1 : 0;
    const keyOf: Record<string, (r: (typeof rows)[number]) => string> = {
      name: (r) => r.user.name.toLowerCase(),
      email: (r) => (r.user.email ?? "").toLowerCase(),
      role: (r) => r.user.role,
      status: (r) => r.accountState,
      lastActive: (r) => r.user.lastLoginAt?.toISOString() ?? "",
    };
    const key = keyOf[column ?? ""];
    if (!key || factor === 0) return reply.code(400).send({ error: "unsupported sort", code: "VALIDATION" });
    rows = [...rows].sort((a, b) => factor * key(a).localeCompare(key(b)));
  } else {
    rows = [...rows].sort((a, b) => (a.user.email ?? "").localeCompare(b.user.email ?? ""));
  }

  const sizeRaw = Number.parseInt(String(query.size ?? ""), 10);
  const size = [25, 50, 100].includes(sizeRaw) ? sizeRaw : 50;
  let offset = 0;
  if (typeof query.cursor === "string" && query.cursor) {
    const decoded = Number.parseInt(Buffer.from(query.cursor, "base64url").toString("utf8").replace(/^o:/, ""), 10);
    if (!Number.isInteger(decoded) || decoded < 0) {
      return reply.code(400).send({ error: "invalid cursor", code: "VALIDATION" });
    }
    offset = decoded;
  }
  const total = rows.length;
  const page = rows.slice(offset, offset + size);
  const cursorFor = (o: number) => Buffer.from(`o:${o}`, "utf8").toString("base64url");

  return reply.send({
    contractVersion: STAFF_DIRECTORY_CONTRACT,
    actorId: actor.sub,
    asOf: now.toISOString(),
    rows: page.map((r) => ({
      id: r.user.id,
      email: r.user.email,
      name: r.user.name,
      role: r.user.role,
      version: r.version,
      accountState: r.accountState,
      privilegedSeat:
        (PLATFORM_ADMIN_ROLES as readonly string[]).includes(r.user.role) &&
        !isProvisionableOperatorRole(r.user.role),
      invitation:
        r.invite && r.inviteState && r.accountState === "invited"
          ? {
              invitationId: r.invite.id,
              state: r.inviteState,
              expiresAt: r.invite.expiresAt?.toISOString() ?? null,
            }
          : null,
      lastLoginAt: r.user.lastLoginAt?.toISOString() ?? null,
      actions: grantsForRow(r, ctx),
    })),
    nextCursor: offset + size < total ? cursorFor(offset + size) : null,
    prevCursor: offset > 0 ? cursorFor(Math.max(0, offset - size)) : null,
    total,
    offset,
    filters: { roles: [...PLATFORM_ADMIN_ROLES] },
    create: ctx.canProvision
      ? {
          action: "invite_create" as const,
          allowed: true,
          actorId: actor.sub,
          targetId: null,
          targetVersion: null,
          expiresAt: new Date(now.getTime() + GRANT_TTL_MS).toISOString(),
          stepUp: "role.change" as const,
          roles: ctx.assignableRoles,
        }
      : null,
    missingSources: [],
  });
}

/** Load the stored operation snapshot for (actor, key), across both write
 *  routes. Returns the envelope body or null. */
async function readStoredOperation(
  db: any,
  tenantId: string,
  key: string,
): Promise<{ status: number; body: any } | null> {
  const rows = await db
    .select({
      route: idempotencyKeys.route,
      responseBody: idempotencyKeys.responseBody,
      responseStatus: idempotencyKeys.responseStatus,
      expiresAt: idempotencyKeys.expiresAt,
    })
    .from(idempotencyKeys)
    .where(
      and(
        eq(idempotencyKeys.tenantId, tenantId),
        inArray(idempotencyKeys.route, [LIFECYCLE_ROUTE, INVITATION_ROUTE]),
        eq(idempotencyKeys.idempotencyKey, key),
      ),
    )
    .limit(1);
  const row = rows[0];
  if (!row || row.expiresAt <= new Date()) return null;
  return { status: row.responseStatus, body: row.responseBody };
}

/** Strip the internal idempotency envelope and mark replay state. */
function sendStoredReceipt(reply: any, stored: { status: number; body: any }, replayed: boolean) {
  const body = stored.body ?? {};
  const { __idem, ...publicBody } = body;
  void __idem;
  if (replayed && publicBody?.operation) {
    publicBody.operation = { ...publicBody.operation, replayed: true };
  }
  return reply.code(stored.status).send(publicBody);
}

export function registerStaffV1Routes(app: FastifyInstance): void {
  const db = (app as any).db;
  const roleChangeStepUp = requireStepUp("role:change");

  // ── Receipt lookup: creating actor only. ──────────────────────────────────
  app.get("/api/admin/staff/operations/:idempotencyKey", async (req: any, reply: any) => {
    const actor = await requirePlatformStaffActor(req, reply);
    if (!actor) return;
    if (!ensurePermission(reply, actor, Permission.UserRead, ["PLATFORM_ADMIN"])) return;
    const { idempotencyKey } = req.params as { idempotencyKey: string };
    const stored = await readStoredOperation(db, actor.tenantId, idempotencyKey);
    if (!stored) {
      return reply.code(404).send({ error: "operation not found", code: "OPERATION_NOT_FOUND" });
    }
    if (stored.body?.__idem?.actorId && stored.body.__idem.actorId !== actor.sub) {
      return reply.code(403).send({ error: "this operation belongs to another operator" });
    }
    // A receipt READ is always 200 — the stored status belongs to the write.
    return sendStoredReceipt(reply, { ...stored, status: 200 }, false);
  });

  // ── Lifecycle mutation. ───────────────────────────────────────────────────
  app.post(
    "/api/admin/staff/:id/lifecycle",
    { preHandler: [requirePlatformStaffActor as any, roleChangeStepUp as any] },
    async (req: any, reply: any) => {
      if (!ensurePermission(reply, req.user, Permission.StaffProvision, ["PLATFORM_ADMIN"])) return;
      const { id } = req.params as { id: string };
      const body = (req.body ?? {}) as Record<string, unknown>;
      const key = idempotencyKeyFrom(req);
      if (!key) {
        return reply.code(400).send({ error: "Idempotency-Key header is required", code: "VALIDATION" });
      }
      if (body.contractVersion !== STAFF_LIFECYCLE_CONTRACT) {
        return reply.code(422).send({
          error: `contractVersion must be "${STAFF_LIFECYCLE_CONTRACT}"`,
          code: "VALIDATION",
        });
      }
      const action = body.action as LifecycleAction;
      if (!LIFECYCLE_ACTIONS.includes(action)) {
        return reply.code(422).send({ error: "unknown action", code: "VALIDATION" });
      }
      const expectedVersion = typeof body.expectedVersion === "string" ? body.expectedVersion : "";
      const reason = typeof body.reason === "string" ? body.reason.trim() : "";
      if (!expectedVersion || !reason) {
        return reply.code(422).send({
          error: "expectedVersion and a non-empty reason are required",
          code: "VALIDATION",
        });
      }
      const requestedRole =
        typeof body.role === "string" ? body.role.trim().toUpperCase() : null;
      if (action === "role_change") {
        if (!requestedRole) {
          return reply.code(422).send({ error: "role is required for role_change", code: "VALIDATION" });
        }
        if (!isProvisionableOperatorRole(requestedRole)) {
          const privileged = OPERATOR_ROLE_PROVISIONING[requestedRole]?.policy === "privileged_seat";
          return reply.code(privileged ? 403 : 422).send({
            error: privileged
              ? "PLATFORM_ADMIN is a privileged seat and is never assignable through this path"
              : "role must be a provisionable operator role",
            code: privileged ? "PRIVILEGED_SEAT" : "VALIDATION",
          });
        }
      }

      // Key reuse: a stored twin replays; a stored twin with a different
      // body is the typed 409 (the contract's byte-identical-retry rule).
      // The digest binds the COMPLETE operation identity — route/action
      // namespace, URL target and canonical body — so the same body sent at
      // a different :id can never replay another target's receipt
      // (reconciliation correction 2).
      const digest = bodyDigest({ __route: LIFECYCLE_ROUTE, __target: id, body });
      const stored = await readStoredOperation(db, req.user.tenantId, key);
      if (stored) {
        if (stored.body?.__idem?.actorId !== req.user.sub || stored.body?.__idem?.bodySha256 !== digest) {
          return reply.code(409).send({
            error: "this Idempotency-Key was already used with a different request",
            code: "IDEMPOTENCY_KEY_REUSED",
          });
        }
        return sendStoredReceipt(reply, stored, true);
      }

      const { actor, impersonator } = actorsFrom(req.user);
      try {
        const out = await runAdminOperation(db, {
          actor,
          impersonator,
          tenantId: req.user.tenantId,
          capability: `platform.staff.${action}`,
          resourceType: "platform_staff",
          resourceId: id,
          sourceService: "identity-svc",
          reason,
          mutate: async (tx: any) => {
            // Reconciliation correction 2: the target row is LOCKED before
            // the version compare, so two concurrent writers serialize —
            // the second re-reads the mutated row after the first commits
            // and gets the honest VERSION_CONFLICT instead of both passing
            // the same expectedVersion.
            const [target] = await tx
              .select()
              .from(users)
              .where(and(eq(users.id, id), inArray(users.role as any, [...PLATFORM_ADMIN_ROLES] as string[])))
              .limit(1)
              .for("update");
            if (!target) {
              throw new StaffV1Denial(404, "STAFF_NOT_FOUND", "Platform staff account not found");
            }
            if (
              (PLATFORM_ADMIN_ROLES as readonly string[]).includes(target.role) &&
              !isProvisionableOperatorRole(target.role)
            ) {
              throw new StaffV1Denial(403, "PRIVILEGED_SEAT", "This seat changes through the privileged-seat process");
            }
            if (target.id === req.user.sub) {
              throw new StaffV1Denial(403, "SELF_ACTION", "You cannot run lifecycle actions on your own account");
            }
            const [invite] = await tx
              .select({
                id: districtAdminInvites.id,
                email: districtAdminInvites.email,
                tokenHash: districtAdminInvites.tokenHash,
                expiresAt: districtAdminInvites.expiresAt,
                acceptedAt: districtAdminInvites.acceptedAt,
                revokedAt: districtAdminInvites.revokedAt,
                createdAt: districtAdminInvites.createdAt,
              })
              .from(districtAdminInvites)
              .where(
                and(
                  eq(districtAdminInvites.email, (target.email ?? "").toLowerCase()),
                  inArray(districtAdminInvites.role as any, [...PROVISIONABLE_OPERATOR_ROLES] as string[]),
                ),
              )
              .orderBy(desc(districtAdminInvites.createdAt))
              .limit(1)
              .for("update");
            const currentVersion = versionOf(target as DirectoryUserRow, (invite as InviteRow) ?? null);
            if (currentVersion !== expectedVersion) {
              throw new StaffV1Denial(409, "VERSION_CONFLICT", "The account changed since you loaded it", {
                currentVersion,
              });
            }
            // Last-admin rule: staff-provision authority never reaches zero
            // active holders.
            if (
              (action === "suspend" || action === "revoke_sessions" || action === "role_change") &&
              STAFF_PROVISION_ROLES.includes(target.role) &&
              !target.deactivatedAt
            ) {
              const holders = await tx
                .select({ id: users.id })
                .from(users)
                .where(
                  and(
                    inArray(users.role as any, [...STAFF_PROVISION_ROLES] as string[]),
                    isNull(users.deactivatedAt),
                  ),
                );
              const losesAuthority =
                action === "suspend" ||
                (action === "role_change" && !STAFF_PROVISION_ROLES.includes(requestedRole!));
              if (losesAuthority && holders.length <= 1) {
                throw new StaffV1Denial(409, "LAST_ADMIN", "This is the last active account with staff-provision authority");
              }
            }

            const revokeSessions = async (): Promise<number> => {
              const deleted = await tx
                .delete(sessions)
                .where(eq(sessions.userId, target.id))
                .returning({ id: sessions.id });
              return deleted.length;
            };
            const rotateInvite = (): { rawToken: string; expiresAt: Date } => ({
              rawToken: crypto.randomBytes(32).toString("base64url"),
              expiresAt: new Date(Date.now() + INVITE_TTL_HOURS * 3600_000),
            });

            let sessionsOut: { state: "none" | "revoked"; count: number | null } = { state: "none", count: null };
            let deliveryPlanned = false;
            let inviteOut: InviteRow | null = (invite as InviteRow) ?? null;
            let emailPayload: Record<string, unknown> | null = null;

            const inviteOpen =
              invite && !invite.acceptedAt && !invite.revokedAt &&
              (!invite.expiresAt || invite.expiresAt > new Date());

            switch (action) {
              case "suspend": {
                if (target.deactivatedAt) throw new StaffV1Denial(422, "INVALID_TRANSITION", "Account is already suspended");
                await tx.update(users).set({ deactivatedAt: new Date(), updatedAt: new Date() }).where(eq(users.id, target.id));
                sessionsOut = { state: "revoked", count: await revokeSessions() };
                break;
              }
              case "reactivate": {
                if (!target.deactivatedAt) throw new StaffV1Denial(422, "INVALID_TRANSITION", "Account is already active");
                await tx.update(users).set({ deactivatedAt: null, updatedAt: new Date() }).where(eq(users.id, target.id));
                break;
              }
              case "revoke_sessions": {
                if (target.deactivatedAt) throw new StaffV1Denial(422, "INVALID_TRANSITION", "Account is suspended; its sessions are already revoked");
                sessionsOut = { state: "revoked", count: await revokeSessions() };
                await tx.update(users).set({ updatedAt: new Date() }).where(eq(users.id, target.id));
                break;
              }
              case "role_change": {
                if (target.deactivatedAt) throw new StaffV1Denial(422, "INVALID_TRANSITION", "Reactivate the account before changing its role");
                if (target.role === requestedRole) throw new StaffV1Denial(422, "INVALID_TRANSITION", "The account already holds this role");
                await tx.update(users).set({ role: requestedRole as any, updatedAt: new Date() }).where(eq(users.id, target.id));
                // New permissions take effect now, not at token expiry.
                sessionsOut = { state: "revoked", count: await revokeSessions() };
                break;
              }
              case "reset_credential": {
                if (target.deactivatedAt) throw new StaffV1Denial(422, "INVALID_TRANSITION", "Reactivate the account before resetting credentials");
                // Hashed-token link through the outbox — the temp-password
                // email path is retired for v1 (B07 open item).
                const { rawToken, expiresAt } = rotateInvite();
                const [created] = await tx
                  .insert(districtAdminInvites)
                  .values({
                    tenantId: req.user.tenantId,
                    email: target.email.toLowerCase(),
                    name: target.name,
                    role: target.role,
                    invitedBy: req.user.sub,
                    tokenHash: hashInviteToken(rawToken),
                    expiresAt,
                  })
                  .returning();
                // The reset link activates via the invite flow, so the
                // account must be re-activatable by token: clear the usable
                // password only on explicit reset? No — the old credential
                // stays valid until the reset is accepted; the link simply
                // supersedes it then. Nothing destructive happens here.
                await tx.update(users).set({ updatedAt: new Date() }).where(eq(users.id, target.id));
                inviteOut = created as InviteRow;
                deliveryPlanned = true;
                emailPayload = {
                  inviteId: created.id,
                  to: target.email.toLowerCase(),
                  name: target.name,
                  schoolName: "AIVO platform",
                  inviteUrl: inviteUrlFor(rawToken),
                };
                break;
              }
              case "invite_resend": {
                if (!inviteOpen) throw new StaffV1Denial(422, "INVALID_TRANSITION", "No open invitation to resend");
                const { rawToken, expiresAt } = rotateInvite();
                await tx
                  .update(districtAdminInvites)
                  .set({ tokenHash: hashInviteToken(rawToken), expiresAt })
                  .where(eq(districtAdminInvites.id, invite!.id));
                inviteOut = { ...(invite as InviteRow), tokenHash: hashInviteToken(rawToken), expiresAt };
                deliveryPlanned = true;
                emailPayload = {
                  inviteId: invite!.id,
                  to: target.email.toLowerCase(),
                  name: target.name,
                  schoolName: "AIVO platform",
                  inviteUrl: inviteUrlFor(rawToken),
                };
                break;
              }
              case "invite_revoke": {
                if (!inviteOpen) throw new StaffV1Denial(422, "INVALID_TRANSITION", "No open invitation to revoke");
                await tx
                  .update(districtAdminInvites)
                  .set({ revokedAt: new Date() })
                  .where(eq(districtAdminInvites.id, invite!.id));
                inviteOut = { ...(invite as InviteRow), revokedAt: new Date() };
                break;
              }
            }

            const [after] = await tx.select().from(users).where(eq(users.id, target.id)).limit(1);
            return {
              target: after as DirectoryUserRow,
              invite: inviteOut,
              sessionsOut,
              deliveryPlanned,
              emailPayload,
            };
          },
          audit: (result) => ({
            action: `platform_staff.lifecycle.${action}`,
            details: {
              email: result.target.email,
              role: result.target.role,
              reason,
              sessionsRevoked: result.sessionsOut.count,
            },
          }),
          deliveries: (result) =>
            result.deliveryPlanned && result.emailPayload
              ? [{ eventType: INVITE_EMAIL_EVENT, audience: "comms-svc", payload: result.emailPayload }]
              : [],
          receipt: () => ({ actionLabel: `Staff ${action.replace(/_/g, " ")}` }),
          idempotency: {
            route: LIFECYCLE_ROUTE,
            key,
            ttlMs: IDEMPOTENCY_TTL_MS,
            response: (result, operation) => {
              const inviteState = inviteStateOf(result.invite, new Map());
              return {
                status: 200,
                body: {
                  contractVersion: STAFF_OPERATION_CONTRACT,
                  operation: {
                    operationId: operation.operationId,
                    idempotencyKey: key,
                    action,
                    actorId: req.user.sub,
                    targetId: result.target.id,
                    persistence: "committed",
                    replayed: false,
                    targetVersion: versionOf(result.target, result.invite),
                    accountState: accountStateOf(result.target, inviteState),
                    role: result.target.role,
                    invitation:
                      result.invite && inviteState
                        ? {
                            invitationId: result.invite.id,
                            state: result.deliveryPlanned ? "email_queued" : inviteState,
                            expiresAt: result.invite.expiresAt?.toISOString() ?? null,
                          }
                        : null,
                    delivery: result.deliveryPlanned
                      ? { state: "queued", reason: null, retryable: false }
                      : { state: "none", reason: null, retryable: false },
                    sessions:
                      result.sessionsOut.state === "revoked"
                        ? { state: "revoked", count: result.sessionsOut.count }
                        : { state: "none", count: null },
                    receiptPath: `/admin/receipts/${operation.operationId}`,
                  },
                  __idem: { actorId: req.user.sub, bodySha256: digest },
                },
              };
            },
          },
        });
        if (out.replayed) {
          // The unique-key-race replay (two concurrent requests, one key)
          // binds to the SAME operation identity as the fast path: a loser
          // whose actor/target/body differs gets the typed 409, never
          // another operation's receipt (reconciliation correction 2).
          const idem = (out.body as any)?.__idem;
          if (idem?.actorId !== req.user.sub || idem?.bodySha256 !== digest) {
            return reply.code(409).send({
              error: "this Idempotency-Key was already used with a different request",
              code: "IDEMPOTENCY_KEY_REUSED",
            });
          }
          return sendStoredReceipt(reply, { status: out.status, body: out.body }, true);
        }
        const webReason: WebSessionRevocationReason | null =
          action === "suspend" ? "deactivated"
          : action === "revoke_sessions" ? "sessions_revoked"
          : action === "role_change" ? "role_changed"
          : null;
        if (webReason) await notifyWebSessionsRevoked(id, webReason);
        return sendStoredReceipt(reply, { status: out.status ?? 200, body: out.body }, false);
      } catch (err) {
        if (err instanceof StaffV1Denial) {
          return reply.code(err.status).send({ error: err.message, code: err.codeValue, ...err.extra });
        }
        throw err;
      }
    },
  );

  // ── Invitation create. ────────────────────────────────────────────────────
  app.post(
    "/api/admin/staff/invitations",
    { preHandler: [requirePlatformStaffActor as any, roleChangeStepUp as any] },
    async (req: any, reply: any) => {
      if (!ensurePermission(reply, req.user, Permission.StaffProvision, ["PLATFORM_ADMIN"])) return;
      const body = (req.body ?? {}) as Record<string, unknown>;
      const key = idempotencyKeyFrom(req);
      if (!key) {
        return reply.code(400).send({ error: "Idempotency-Key header is required", code: "VALIDATION" });
      }
      if (body.contractVersion !== STAFF_INVITATION_CONTRACT) {
        return reply.code(422).send({
          error: `contractVersion must be "${STAFF_INVITATION_CONTRACT}"`,
          code: "VALIDATION",
        });
      }
      const email = String(body.email ?? "").trim().toLowerCase();
      const name = String(body.name ?? "").trim();
      const role = String(body.role ?? "").trim().toUpperCase();
      if (!email || !name || !role || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return reply.code(422).send({ error: "email, name and role are required", code: "VALIDATION" });
      }
      if (!isProvisionableOperatorRole(role)) {
        const privileged = OPERATOR_ROLE_PROVISIONING[role]?.policy === "privileged_seat";
        return reply.code(privileged ? 403 : 422).send({
          error: privileged
            ? "PLATFORM_ADMIN is a privileged seat and is not invitable through this path"
            : "role must be a provisionable operator role",
          code: privileged ? "PRIVILEGED_SEAT" : "VALIDATION",
        });
      }

      // Same complete-identity digest as the lifecycle route: the invitation
      // namespace + the invited address are part of the key's identity.
      const digest = bodyDigest({ __route: INVITATION_ROUTE, __target: email, body });
      const stored = await readStoredOperation(db, req.user.tenantId, key);
      if (stored) {
        if (stored.body?.__idem?.actorId !== req.user.sub || stored.body?.__idem?.bodySha256 !== digest) {
          return reply.code(409).send({
            error: "this Idempotency-Key was already used with a different request",
            code: "IDEMPOTENCY_KEY_REUSED",
          });
        }
        return sendStoredReceipt(reply, stored, true);
      }

      const { actor, impersonator } = actorsFrom(req.user);
      try {
        const out = await runAdminOperation(db, {
          actor,
          impersonator,
          tenantId: req.user.tenantId,
          capability: "platform.staff.invite_create",
          resourceType: "platform_staff",
          resourceIdOf: (r: any) => r.user.id,
          sourceService: "identity-svc",
          mutate: async (tx: any) => {
            const [existing] = await tx
              .select({ id: users.id })
              .from(users)
              .where(eq(users.email, email))
              .limit(1);
            if (existing) throw new StaffV1Denial(409, "EMAIL_IN_USE", "Email already in use");
            // The INVITED account: exists, holds the role, has NO usable
            // password — acceptance of the hashed-token invite activates it
            // (never a temp password, never a token in a response).
            const [user] = await tx
              .insert(users)
              .values({
                tenantId: req.user.tenantId,
                email,
                name,
                role: role as any,
                passwordHash: null,
                mustChangePassword: false,
              } as any)
              .returning();
            const rawToken = crypto.randomBytes(32).toString("base64url");
            const expiresAt = new Date(Date.now() + INVITE_TTL_HOURS * 3600_000);
            const [invite] = await tx
              .insert(districtAdminInvites)
              .values({
                tenantId: req.user.tenantId,
                email,
                name,
                role: role as any,
                invitedBy: req.user.sub,
                tokenHash: hashInviteToken(rawToken),
                expiresAt,
              })
              .returning();
            return {
              user: user as DirectoryUserRow,
              invite: invite as InviteRow,
              emailPayload: {
                inviteId: invite.id,
                to: email,
                name,
                schoolName: "AIVO platform",
                inviteUrl: inviteUrlFor(rawToken),
              },
            };
          },
          audit: (result: any) => ({
            action: "platform_staff.invited",
            details: { email, role, invitationId: result.invite.id },
          }),
          deliveries: (result: any) => [
            { eventType: INVITE_EMAIL_EVENT, audience: "comms-svc", payload: result.emailPayload },
          ],
          receipt: () => ({ actionLabel: "Invite platform staff" }),
          idempotency: {
            route: INVITATION_ROUTE,
            key,
            ttlMs: IDEMPOTENCY_TTL_MS,
            response: (result: any, operation) => ({
              status: 201,
              body: {
                contractVersion: STAFF_OPERATION_CONTRACT,
                operation: {
                  operationId: operation.operationId,
                  idempotencyKey: key,
                  action: "invite_create",
                  actorId: req.user.sub,
                  targetId: result.user.id,
                  persistence: "committed",
                  replayed: false,
                  targetVersion: versionOf(result.user, result.invite),
                  accountState: "invited",
                  role,
                  invitation: {
                    invitationId: result.invite.id,
                    state: "email_queued",
                    expiresAt: result.invite.expiresAt?.toISOString() ?? null,
                  },
                  delivery: { state: "queued", reason: null, retryable: false },
                  sessions: { state: "none", count: null },
                  receiptPath: `/admin/receipts/${operation.operationId}`,
                },
                __idem: { actorId: req.user.sub, bodySha256: digest },
              },
            }),
          },
        });
        if (out.replayed) {
          const idem = (out.body as any)?.__idem;
          if (idem?.actorId !== req.user.sub || idem?.bodySha256 !== digest) {
            return reply.code(409).send({
              error: "this Idempotency-Key was already used with a different request",
              code: "IDEMPOTENCY_KEY_REUSED",
            });
          }
          return sendStoredReceipt(reply, { status: out.status, body: out.body }, true);
        }
        return sendStoredReceipt(reply, { status: out.status ?? 201, body: out.body }, false);
      } catch (err: any) {
        if (err instanceof StaffV1Denial) {
          return reply.code(err.status).send({ error: err.message, code: err.codeValue, ...err.extra });
        }
        if (err?.code === "23505" || err?.cause?.code === "23505") {
          return reply.code(409).send({ error: "Email already in use", code: "EMAIL_IN_USE" });
        }
        throw err;
      }
    },
  );
}
