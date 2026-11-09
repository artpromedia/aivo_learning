import { afterEach, describe, expect, it, vi } from "vitest";
import { assignableOperatorRoles } from "@aivo/security";
import { deactivateOperator, inviteOperator, reactivateOperator, resetOperatorPassword } from "../index";
import { bffMutate } from "../client";
import {
  adaptCredentialDelivery,
  adaptCreateStaffResponse,
  adaptOperator,
  classifyMutation,
  lookupOperatorByEmail,
  parseAssignableRolesResponse,
} from "../operator-access";

const response = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("operator access wire adapters", () => {
  it("adapts only active/suspended status and preserves pending credentials", () => {
    expect(adaptOperator({
      id: "operator-1",
      name: "A Operator",
      email: "a@example.test",
      role: "",
      mustChangePassword: true,
      lastLoginAt: null,
    })).toEqual({
      id: "operator-1",
      name: "A Operator",
      email: "a@example.test",
      role: "UNKNOWN",
      status: "active",
      credentialPending: true,
      manageable: false,
      lastActive: "—",
    });
    expect(adaptOperator({ id: "operator-2", deactivatedAt: "2025-01-01", lastLoginAt: "2025-01-02" }).status).toBe("suspended");
    expect(adaptOperator({ id: "operator-3", lastLoginAt: "" }).lastActive).toBe("—");
    expect(adaptOperator({ id: "operator-4", manageable: true }).manageable).toBe(true);
  });

  it("adapts the shared contract into eight provisionable roles and one privileged seat", () => {
    const parsed = parseAssignableRolesResponse({ roles: assignableOperatorRoles() });
    expect(parsed.state).toBe("available");
    if (parsed.state !== "available") return;
    expect(parsed.provisionable).toHaveLength(8);
    expect(parsed.provisionable.map((role) => role.role)).toContain("SECURITY");
    expect(parsed.provisionable.map((role) => role.role)).toContain("FINANCE");
    expect(parsed.provisionable.map((role) => role.role)).toContain("CUSTOMER_CARE");
    expect(parsed.privileged.map((role) => role.role)).toEqual(["PLATFORM_ADMIN"]);
  });

  it("fails closed for missing, empty, or malformed assignable-role payloads", () => {
    const malformedEntries = [
      null,
      {},
      { role: "", policy: "credential_invite", provisionable: true, description: "x" },
      { role: "SUPPORT", policy: "other", provisionable: true, description: "x" },
      { role: "SUPPORT", policy: "credential_invite", provisionable: "true", description: "x" },
      { role: "SUPPORT", policy: "credential_invite", provisionable: true, description: null },
    ];
    for (const wire of [null, {}, { roles: [] }, ...malformedEntries.map((role) => ({ roles: [role] }))]) {
      expect(parseAssignableRolesResponse(wire)).toEqual({ state: "unavailable", reason: "malformed" });
    }
  });

  it("classifies mutation outcomes without treating uncertain writes as success", () => {
    expect(classifyMutation({ status: "success", data: {} })).toBe("confirmed");
    expect(classifyMutation({ status: "error", error: "step_up_required" })).toBe("step_up_required");
    expect(classifyMutation({ status: "error", error: "SESSION_EXPIRED" })).toBe("session_expired");
    expect(classifyMutation({ status: "error", error: "HTTP_401", httpStatus: 401 })).toBe("session_expired");
    expect(classifyMutation({ status: "error", error: "forbidden", httpStatus: 403 })).toBe("denied");
    expect(classifyMutation({ status: "error", error: "Email already in use", httpStatus: 409 })).toBe("rejected");
    expect(classifyMutation({ status: "error", error: "NETWORK" })).toBe("uncertain");
    expect(classifyMutation({ status: "error", error: "upstream failure", httpStatus: 500 })).toBe("uncertain");
  });

  it("adapts delivery states without retaining returned temporary credentials", () => {
    expect(adaptCredentialDelivery({ credentialDelivery: "email_queued" })).toEqual({ state: "queued" });
    expect(adaptCredentialDelivery({
      credentialDelivery: "email_failed",
      credentialDeliveryReason: "mailbox unavailable",
      credentialDeliveryRetryable: true,
      credentialDeliveryRetryAction: "reset-password",
    })).toEqual({
      state: "failed",
      reason: "mailbox unavailable",
      retryable: true,
      retryAction: "reset-password",
    });
    expect(adaptCredentialDelivery({
      credentialDelivery: "email_failed",
      credentialDeliveryReason: "permanent refusal",
      credentialDeliveryRetryable: false,
      credentialDeliveryRetryAction: "reset-password",
    })).toEqual({
      state: "failed",
      reason: "permanent refusal",
      retryable: false,
      retryAction: "reset-password",
    });
    expect(adaptCredentialDelivery({ credentialDelivery: "email_failed" })).toMatchObject({
      state: "failed",
      retryable: false,
      retryAction: null,
    });
    expect(adaptCredentialDelivery({})).toEqual({ state: "unknown" });

    const adapted = adaptCreateStaffResponse({
      user: { id: "operator-9", email: "new@example.test", name: "New Operator", role: "SUPPORT" },
      credentialDelivery: "email_queued",
      tempPassword: "must-not-escape",
    });
    expect(adapted).toEqual({
      accountId: "operator-9",
      email: "new@example.test",
      name: "New Operator",
      role: "SUPPORT",
      delivery: { state: "queued" },
    });
    expect(adapted).not.toHaveProperty("tempPassword");
    expect(adaptCreateStaffResponse({
      user: { id: "operator-10", email: "fail@example.test", name: "Fail", role: "SUPPORT" },
      credentialDelivery: "email_failed",
      credentialDeliveryReason: "queue failure",
      credentialDeliveryRetryable: false,
      credentialDeliveryRetryAction: "reset-password",
      tempPassword: "also-must-not-escape",
    })).toMatchObject({
      delivery: { state: "failed", reason: "queue failure", retryable: false, retryAction: "reset-password" },
    });
    expect(adaptCreateStaffResponse({}).delivery).toEqual({ state: "unknown" });
  });

  it("keeps directory lookup distinctions and matches email case-insensitively", async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce(response({ staff: [{ id: "op-1", email: "Casey@Example.test", role: "SUPPORT" }] }))
      .mockResolvedValueOnce(response({ error: "forbidden" }, 403))
      .mockResolvedValueOnce(response({ staff: [] }));
    vi.stubGlobal("fetch", fetch);
    expect(await lookupOperatorByEmail("casey@example.test")).toMatchObject({ state: "found", row: { id: "op-1" } });
    expect(fetch.mock.calls[0][0]).toBe("/api/bff/identity/api/admin/staff");
    expect(await lookupOperatorByEmail("casey@example.test")).toEqual({ state: "denied" });
    expect(await lookupOperatorByEmail("missing@example.test")).toEqual({ state: "not_found" });
  });
});

describe("bffMutate write classification metadata", () => {
  it("preserves HTTP 500 and NETWORK uncertainty, and treats 409 as rejected", async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce(response({ error: "temporarily unavailable" }, 500))
      .mockRejectedValueOnce(new Error("connection reset"))
      .mockResolvedValueOnce(response({ error: "Email already in use" }, 409));
    vi.stubGlobal("fetch", fetch);
    const failedServer = await bffMutate("POST", "identity/api/admin/staff", {});
    const network = await bffMutate("POST", "identity/api/admin/staff", {});
    const conflict = await bffMutate("POST", "identity/api/admin/staff", {});
    expect(failedServer).toMatchObject({ status: "error", httpStatus: 500 });
    expect(classifyMutation(failedServer)).toBe("uncertain");
    expect(network).toEqual({ status: "error", error: "NETWORK" });
    expect(classifyMutation(network)).toBe("uncertain");
    expect(conflict).toMatchObject({ status: "error", httpStatus: 409 });
    expect(classifyMutation(conflict)).toBe("rejected");
  });

  it("forwards step-up tokens for deactivate, reactivate and reset", async () => {
    const requests: RequestInit[] = [];
    vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => {
      requests.push(init);
      return response({});
    }));
    await deactivateOperator("op-1", "reason", "grant-a");
    await reactivateOperator("op-2", "reason", "grant-b");
    await resetOperatorPassword("op-3", "reason", "grant-c");
    expect(requests.map((request) => (request.headers as Record<string, string>)["x-step-up-token"]))
      .toEqual(["grant-a", "grant-b", "grant-c"]);
  });

  it("requires and forwards the supplied create-account name", async () => {
    const fetch = vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) => response({}));
    vi.stubGlobal("fetch", fetch);
    await inviteOperator({ email: "a@example.test", name: "A User", role: "SUPPORT" });
    expect(JSON.parse(String(fetch.mock.calls[0][1]?.body))).toEqual({
      email: "a@example.test",
      name: "A User",
      role: "SUPPORT",
    });
  });
});
