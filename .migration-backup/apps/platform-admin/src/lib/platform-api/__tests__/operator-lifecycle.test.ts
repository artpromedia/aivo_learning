import { afterEach, describe, expect, it, vi } from "vitest";
import { EMPTY_QUERY } from "@aivo/admin-contracts/grid";
import { PLATFORM_ADMIN_ROLES } from "@aivo/security";
import {
  DIRECTORY_CONTRACT,
  DirectoryError,
  INVITATION_CONTRACT,
  LIFECYCLE_CONTRACT,
  OPERATION_CONTRACT,
  PENDING_OPERATION_KEY,
  PENDING_OPERATION_TTL_MS,
  bindGrant,
  classifyLifecycleResult,
  expectationFor,
  grantUsable,
  loadPendingOperation,
  operatorDirectoryFetcher,
  parseDirectory,
  parseOperationReceipt,
  readOperationReceipt,
  savePendingOperation,
  sendPendingOperation,
  type PendingOperation,
} from "../operator-lifecycle";

const ACTOR = "actor-1";
const NOW = Date.parse("2026-10-30T12:00:00.000Z");
const LATER = "2026-10-30T12:10:00.000Z";
const EARLIER = "2026-10-30T11:59:59.000Z";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

function row(id: string, role: string, actions: unknown[] = [], extra: Record<string, unknown> = {}) {
  return {
    id,
    email: `${id}@example.test`,
    name: `Operator ${id}`,
    role,
    version: "7",
    accountState: "active",
    privilegedSeat: role === "PLATFORM_ADMIN",
    invitation: null,
    lastLoginAt: null,
    actions,
    ...extra,
  };
}

function grant(action: string, targetId: string | null, extra: Record<string, unknown> = {}) {
  return {
    action,
    allowed: true,
    actorId: ACTOR,
    targetId,
    targetVersion: targetId ? "7" : null,
    expiresAt: LATER,
    stepUp: "role.change",
    ...(action === "role_change" || action === "invite_create" ? { roles: ["SUPPORT", "FINANCE"] } : {}),
    ...extra,
  };
}

function directory(rows: unknown[], extra: Record<string, unknown> = {}) {
  return {
    contractVersion: DIRECTORY_CONTRACT,
    actorId: ACTOR,
    asOf: "2026-10-30T12:00:00.000Z",
    rows,
    nextCursor: "c2",
    prevCursor: null,
    total: 40,
    filters: { roles: [...PLATFORM_ADMIN_ROLES] },
    create: grant("invite_create", null),
    ...extra,
  };
}

function receiptWire(extra: Record<string, unknown> = {}, delivery: Record<string, unknown> = {}) {
  return {
    contractVersion: OPERATION_CONTRACT,
    operation: {
      operationId: "op-1",
      idempotencyKey: "key-1",
      action: "suspend",
      actorId: ACTOR,
      targetId: "t-1",
      persistence: "committed",
      replayed: false,
      targetVersion: "8",
      accountState: "suspended",
      role: "SUPPORT",
      invitation: null,
      delivery: { state: "none", reason: null, retryable: false, ...delivery },
      sessions: { state: "revoked", count: 2 },
      receiptPath: "/receipts/op-1",
      ...extra,
    },
  };
}

const expectSuspend = { actorId: ACTOR, idempotencyKey: "key-1", action: "suspend" as const, targetId: "t-1" };

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("grant binding", () => {
  const bind = { actorId: ACTOR, targetId: "t-1", targetVersion: "7", now: NOW };

  it("honours a grant only for the same actor, target, version and before expiry", () => {
    expect(bindGrant(grant("suspend", "t-1"), bind)).toEqual({
      grant: { action: "suspend", targetId: "t-1", targetVersion: "7", expiresAt: LATER, stepUp: "role.change", roles: [] },
    });
    expect(bindGrant(grant("suspend", "t-1", { actorId: "someone-else" }), bind)).toBeNull();
    expect(bindGrant(grant("suspend", "t-2"), bind)).toBeNull();
    expect(bindGrant(grant("suspend", "t-1", { targetVersion: "6" }), bind)).toBeNull();
    expect(bindGrant(grant("suspend", "t-1", { expiresAt: EARLIER }), bind)).toBeNull();
    expect(bindGrant(grant("suspend", "t-1", { expiresAt: "not-a-date" }), bind)).toBeNull();
    expect(bindGrant(grant("suspend", "t-1", { stepUp: "tenant.suspend" }), bind)).toBeNull();
    expect(bindGrant(grant("delete_everything", "t-1"), bind)).toBeNull();
    expect(bindGrant(grant("role_change", "t-1", { roles: [] }), bind)).toBeNull();
    expect(bindGrant({ ...grant("suspend", "t-1"), allowed: "yes" }, bind)).toBeNull();
  });

  it("keeps typed denials and maps unknown denial codes to unknown", () => {
    expect(bindGrant(grant("suspend", "t-1", { allowed: false, denial: "last_admin" }), bind))
      .toEqual({ denial: { action: "suspend", denial: "last_admin" } });
    expect(bindGrant(grant("suspend", "t-1", { allowed: false, denial: "because" }), bind))
      .toEqual({ denial: { action: "suspend", denial: "unknown" } });
  });

  it("re-checks expiry at use time", () => {
    const bound = bindGrant(grant("suspend", "t-1"), bind);
    if (!bound || !("grant" in bound)) throw new Error("expected grant");
    expect(grantUsable(bound.grant, NOW)).toBe(true);
    expect(grantUsable(bound.grant, Date.parse(LATER))).toBe(false);
    expect(grantUsable(null, NOW)).toBe(false);
  });
});

describe("directory parsing", () => {
  it("derives authority for all nine operator roles only from server grants", () => {
    const rows = PLATFORM_ADMIN_ROLES.flatMap((role) => [
      row(`allowed-${role}`, role, [grant("suspend", `allowed-${role}`), grant("revoke_sessions", `allowed-${role}`)]),
      row(`denied-${role}`, role, [grant("suspend", `denied-${role}`, { allowed: false, denial: role === "PLATFORM_ADMIN" ? "last_admin" : "insufficient_permission" })]),
      // A legacy `manageable: true` flag grants nothing in v1.
      row(`flagged-${role}`, role, [], { manageable: true }),
    ]);
    const parsed = parseDirectory(directory(rows), EMPTY_QUERY, ACTOR, NOW);
    expect(parsed.kind).toBe("v1");
    expect(PLATFORM_ADMIN_ROLES).toHaveLength(9);
    for (const role of PLATFORM_ADMIN_ROLES) {
      const allowed = parsed.page.rows.find((r) => r.id === `allowed-${role}`)!;
      const denied = parsed.page.rows.find((r) => r.id === `denied-${role}`)!;
      const flagged = parsed.page.rows.find((r) => r.id === `flagged-${role}`)!;
      expect(allowed.lifecycle?.grants.map((g) => g.action)).toEqual(["suspend", "revoke_sessions"]);
      expect(denied.lifecycle?.grants).toEqual([]);
      expect(denied.lifecycle?.denials[0]?.denial).toBe(role === "PLATFORM_ADMIN" ? "last_admin" : "insufficient_permission");
      expect(flagged.lifecycle?.grants).toEqual([]);
      expect(flagged.manageable).toBe(false);
      expect(allowed.lifecycle?.privilegedSeat).toBe(role === "PLATFORM_ADMIN");
    }
  });

  it("carries server paging, total, invitation state and the create grant", () => {
    const parsed = parseDirectory(
      directory([
        row("inv", "SUPPORT", [], {
          accountState: "invited",
          invitation: { invitationId: "i-1", state: "email_failed", expiresAt: LATER },
        }),
      ]),
      { ...EMPTY_QUERY, search: "inv" },
      ACTOR,
      NOW,
    );
    if (parsed.kind !== "v1") throw new Error("expected v1");
    expect(parsed.page.nextCursor).toBe("c2");
    expect(parsed.page.total).toBe(40);
    expect(parsed.page.rows[0].lifecycle?.invitation).toEqual({ invitationId: "i-1", state: "email_failed", expiresAt: LATER });
    expect(parsed.mode.createGrant?.roles).toEqual(["SUPPORT", "FINANCE"]);
    expect(parsed.mode.filterRoles).toHaveLength(9);
  });

  it("fails closed on malformed rows, unknown versions and another actor's directory", () => {
    const bad = [
      directory([{ ...row("a", "SUPPORT"), version: "" }]),
      directory([{ ...row("a", "SUPPORT"), accountState: "deleted" }]),
      directory([row("a", "SUPPORT", [], { accountState: "invited", invitation: null })]),
      directory([row("a", "SUPPORT", [], { invitation: { invitationId: "i", state: "sent", expiresAt: null } })]),
      directory([row("a", "SUPPORT")], { total: -1 }),
      { ...directory([]), contractVersion: "platform-staff-directory.v2" },
      { rows: [] },
      null,
    ];
    for (const wire of bad) {
      expect(() => parseDirectory(wire, EMPTY_QUERY, ACTOR, NOW)).toThrowError(DirectoryError);
    }
    expect(() => parseDirectory(directory([]), EMPTY_QUERY, "actor-2", NOW)).toThrowError("ACTOR_MISMATCH");
  });

  it("accepts the legacy B07 list only for an unfiltered first page", () => {
    const legacy = { staff: [{ id: "s-1", email: "s@example.test", role: "SUPPORT", manageable: true }] };
    const parsed = parseDirectory(legacy, EMPTY_QUERY, ACTOR, NOW);
    expect(parsed.kind).toBe("legacy");
    expect(parsed.page.rows[0].lifecycle).toBeNull();
    for (const query of [
      { ...EMPTY_QUERY, search: "s" },
      { ...EMPTY_QUERY, tab: "invited" },
      { ...EMPTY_QUERY, cursor: "c2" },
      { ...EMPTY_QUERY, sort: { columnKey: "name", dir: "asc" as const } },
      { ...EMPTY_QUERY, filters: [{ field: "role", op: "eq" as const, value: "SUPPORT" }] },
    ]) {
      expect(() => parseDirectory(legacy, query, ACTOR, NOW)).toThrowError("QUERY_UNSUPPORTED");
    }
  });

  it("sends the server query with the v1 opt-in and drops mode reports after an actor change", async () => {
    const fetch = vi.fn().mockImplementation(async () => json(directory([])));
    vi.stubGlobal("fetch", fetch);
    let current = true;
    const onMode = vi.fn();
    const fetchPage = operatorDirectoryFetcher({ actorId: ACTOR, onMode, isCurrent: () => current, now: () => NOW });
    await fetchPage({ ...EMPTY_QUERY, search: "ana", tab: "invited", filters: [{ field: "role", op: "eq", value: "FINANCE" }] });
    const url = new URL(String(fetch.mock.calls[0][0]), "https://admin.example.test");
    expect(url.pathname).toBe("/api/bff/identity/api/admin/staff");
    expect(url.searchParams.get("contract")).toBe("v1");
    expect(url.searchParams.get("q")).toBe("ana");
    expect(url.searchParams.get("tab")).toBe("invited");
    expect(url.searchParams.getAll("f")).toEqual(["role:eq:FINANCE"]);
    expect(onMode).toHaveBeenCalledTimes(1);
    current = false;
    await fetchPage(EMPTY_QUERY);
    expect(onMode).toHaveBeenCalledTimes(1);
  });

  it("maps directory refusals to typed errors", async () => {
    const fetchPage = operatorDirectoryFetcher({ actorId: ACTOR, onMode: vi.fn(), isCurrent: () => true });
    for (const [status, code] of [[401, "HTTP_401"], [403, "HTTP_403"], [503, "UNAVAILABLE"]] as const) {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json({ error: "x" }, status)));
      await expect(fetchPage(EMPTY_QUERY)).rejects.toThrowError(code);
    }
  });
});

describe("operation receipts", () => {
  it("accepts only a receipt bound to the same key, actor, action and target", () => {
    const parsed = parseOperationReceipt(receiptWire(), expectSuspend);
    expect(parsed).toMatchObject({ operationId: "op-1", persistence: "committed", sessions: { state: "revoked", count: 2 } });
    expect(parseOperationReceipt(receiptWire({ idempotencyKey: "key-2" }), expectSuspend)).toBeNull();
    expect(parseOperationReceipt(receiptWire({ actorId: "other" }), expectSuspend)).toBeNull();
    expect(parseOperationReceipt(receiptWire({ targetId: "t-2" }), expectSuspend)).toBeNull();
    expect(parseOperationReceipt(receiptWire({ action: "reactivate" }), expectSuspend)).toBeNull();
    expect(parseOperationReceipt(receiptWire({ persistence: "done" }), expectSuspend)).toBeNull();
    expect(parseOperationReceipt(receiptWire({}, { state: "sent" }), expectSuspend)).toBeNull();
    expect(parseOperationReceipt({ ...receiptWire(), contractVersion: "v0" }, expectSuspend)).toBeNull();
  });

  it("keeps persistence, provider acceptance and delivery failure distinct", () => {
    const queued = parseOperationReceipt(receiptWire({ persistence: "queued" }, { state: "queued" }), expectSuspend);
    const provider = parseOperationReceipt(receiptWire({}, { state: "provider_accepted" }), expectSuspend);
    const failed = parseOperationReceipt(receiptWire({}, { state: "failed", reason: "comms_http_502", retryable: true }), expectSuspend);
    expect(queued?.persistence).toBe("queued");
    expect(queued?.delivery.state).toBe("queued");
    expect(provider?.delivery.state).toBe("provider_accepted");
    expect(failed?.delivery).toEqual({ state: "failed", reason: "comms_http_502", retryable: true });
  });

  it("classifies lifecycle denials, conflicts and uncertain writes", () => {
    const err = (error: string, httpStatus?: number, code?: string) => ({ status: "error" as const, error, httpStatus, code });
    expect(classifyLifecycleResult({ status: "success", data: receiptWire() }, expectSuspend).kind).toBe("receipt");
    expect(classifyLifecycleResult({ status: "success", data: { success: true } }, expectSuspend).kind).toBe("unknown");
    expect(classifyLifecycleResult(err("conflict", 409, "VERSION_CONFLICT"), expectSuspend).kind).toBe("version_conflict");
    expect(classifyLifecycleResult(err("last", 409, "LAST_ADMIN"), expectSuspend)).toEqual({ kind: "denied", code: "last_admin" });
    expect(classifyLifecycleResult(err("self", 403, "SELF_ACTION"), expectSuspend)).toEqual({ kind: "denied", code: "self" });
    expect(classifyLifecycleResult(err("seat", 403, "PRIVILEGED_SEAT"), expectSuspend)).toEqual({ kind: "denied", code: "privileged_seat" });
    expect(classifyLifecycleResult(err("seat", 409, "SEAT_LIMIT"), expectSuspend)).toEqual({ kind: "denied", code: "seat_limit" });
    expect(classifyLifecycleResult(err("Forbidden", 403), expectSuspend)).toEqual({ kind: "denied", code: "forbidden" });
    expect(classifyLifecycleResult(err("step_up_required", 401), expectSuspend).kind).toBe("step_up_expired");
    expect(classifyLifecycleResult(err("expired", 403, "STEP_UP_EXPIRED"), expectSuspend).kind).toBe("step_up_expired");
    expect(classifyLifecycleResult(err("SESSION_EXPIRED", 401), expectSuspend).kind).toBe("session_expired");
    expect(classifyLifecycleResult(err("reused", 409, "IDEMPOTENCY_KEY_REUSED"), expectSuspend).kind).toBe("key_conflict");
    expect(classifyLifecycleResult(err("NOT_FOUND", 404, "NOT_FOUND"), expectSuspend).kind).toBe("unavailable");
    expect(classifyLifecycleResult(err("HTTP_501", 501), expectSuspend).kind).toBe("unavailable");
    expect(classifyLifecycleResult(err("gone", 404, "STAFF_NOT_FOUND"), expectSuspend).kind).toBe("rejected");
    expect(classifyLifecycleResult(err("upstream", 502), expectSuspend).kind).toBe("unknown");
    expect(classifyLifecycleResult(err("NETWORK"), expectSuspend).kind).toBe("unknown");
  });

  it("resolves an uncertain operation by key without re-sending it", async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce(json(receiptWire()))
      .mockResolvedValueOnce(json({ error: "unknown", code: "OPERATION_NOT_FOUND" }, 404))
      .mockResolvedValueOnce(json({ error: "NOT_FOUND", code: "NOT_FOUND" }, 404))
      .mockResolvedValueOnce(json({ error: "Forbidden" }, 403))
      .mockResolvedValueOnce(json({ error: "x" }, 500))
      .mockRejectedValueOnce(new Error("offline"));
    vi.stubGlobal("fetch", fetch);
    const kinds = [];
    for (let i = 0; i < 6; i += 1) kinds.push((await readOperationReceipt(expectSuspend)).kind);
    expect(kinds).toEqual(["found", "not_found", "unavailable", "denied", "unknown", "unknown"]);
    expect(fetch.mock.calls[0][0]).toBe("/api/bff/identity/api/admin/staff/operations/key-1");
    expect(fetch.mock.calls.every(([, init]) => !init || !(init as RequestInit).method || (init as RequestInit).method === "GET")).toBe(true);
  });
});

describe("pending operation journal", () => {
  const op: PendingOperation = {
    v: 1,
    actorScope: "actor-1:PLATFORM_ADMIN:*",
    actorId: ACTOR,
    idempotencyKey: "key-1",
    createdAt: new Date(NOW).toISOString(),
    label: "Suspend for t-1@example.test",
    request: {
      kind: "lifecycle",
      targetId: "t-1",
      body: { contractVersion: LIFECYCLE_CONTRACT, action: "suspend", expectedVersion: "7", reason: "Left the team" },
    },
  };

  it("restores only for the same actor scope within the retention window", () => {
    savePendingOperation(sessionStorageShim, op);
    expect(loadPendingOperation(sessionStorageShim, op.actorScope, NOW + 1000)).toEqual(op);
    expect(loadPendingOperation(sessionStorageShim, "actor-1:SUPPORT:support.read", NOW)).toBeNull();
    expect(sessionStorageShim.getItem(PENDING_OPERATION_KEY)).toBeNull();
    savePendingOperation(sessionStorageShim, op);
    expect(loadPendingOperation(sessionStorageShim, op.actorScope, NOW + PENDING_OPERATION_TTL_MS)).toBeNull();
    sessionStorageShim.setItem(PENDING_OPERATION_KEY, "{not json");
    expect(loadPendingOperation(sessionStorageShim, op.actorScope, NOW)).toBeNull();
  });

  it("re-sends the byte-identical body and key, passing the step-up grant only as a header", async () => {
    const fetch = vi.fn().mockImplementation(async () => json(receiptWire()));
    vi.stubGlobal("fetch", fetch);
    await sendPendingOperation(op);
    await sendPendingOperation(op, "grant-xyz");
    const [first, second] = fetch.mock.calls.map(([url, init]) => ({ url, init: init as RequestInit }));
    expect(first.url).toBe("/api/bff/identity/api/admin/staff/t-1/lifecycle");
    expect(first.init.body).toBe(second.init.body);
    const h1 = first.init.headers as Record<string, string>;
    const h2 = second.init.headers as Record<string, string>;
    expect(h1["idempotency-key"]).toBe("key-1");
    expect(h2["idempotency-key"]).toBe("key-1");
    expect(h1["x-step-up-token"]).toBeUndefined();
    expect(h2["x-step-up-token"]).toBe("grant-xyz");
    expect(String(second.init.body)).not.toContain("grant-xyz");
    savePendingOperation(sessionStorageShim, op);
    expect(sessionStorageShim.getItem(PENDING_OPERATION_KEY)).not.toContain("grant");
  });

  it("routes invitations to the invitation endpoint with a null receipt target", async () => {
    const invite: PendingOperation = {
      ...op,
      request: { kind: "invitation", body: { contractVersion: INVITATION_CONTRACT, email: "n@example.test", name: "N", role: "SUPPORT" } },
    };
    const fetch = vi.fn().mockResolvedValue(json({}));
    vi.stubGlobal("fetch", fetch);
    await sendPendingOperation(invite);
    expect(fetch.mock.calls[0][0]).toBe("/api/bff/identity/api/admin/staff/invitations");
    expect(expectationFor(invite)).toEqual({ actorId: ACTOR, idempotencyKey: "key-1", action: "invite_create", targetId: null });
  });
});

const store = new Map<string, string>();
const sessionStorageShim = {
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, value: string) => void store.set(key, value),
  removeItem: (key: string) => void store.delete(key),
};
