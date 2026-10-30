import { afterEach, describe, expect, it, vi } from "vitest";
import { deactivateOperator, inviteOperator, reactivateOperator, resetOperatorPassword } from "../index";
import { bffMutate } from "../client";
import {
  adaptCreateStaffResponse,
  adaptOperator,
  classifyMutation,
  lookupOperatorByEmail,
  parseAssignableRoles,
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
      lastActive: "—",
    });
    expect(adaptOperator({ id: "operator-2", deactivatedAt: "2025-01-01", lastLoginAt: "2025-01-02" }).status).toBe("suspended");
    expect(adaptOperator({ id: "operator-3", lastLoginAt: "" }).lastActive).toBe("—");
  });

  it("only accepts a non-empty string assignable-role contract and normalizes it", () => {
    expect(parseAssignableRoles({ assignableRoles: ["support", "SECURITY", "SUPPORT"] }))
      .toEqual({ state: "available", roles: ["SUPPORT", "SECURITY"] });
    for (const wire of [null, {}, { assignableRoles: [] }, { assignableRoles: [""] }, { assignableRoles: ["SUPPORT", null] }]) {
      expect(parseAssignableRoles(wire)).toEqual({ state: "unavailable", reason: "contract_absent" });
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

  it("adapts create responses without retaining returned temporary credentials", () => {
    const adapted = adaptCreateStaffResponse({
      user: { id: "operator-9", email: "new@example.test", role: "SUPPORT" },
      credentialDelivery: "response",
      tempPassword: "must-not-escape",
    });
    expect(adapted).toEqual({
      accountId: "operator-9",
      email: "new@example.test",
      role: "SUPPORT",
      delivery: "returned_nonprod",
    });
    expect(adapted).not.toHaveProperty("tempPassword");
    expect(adaptCreateStaffResponse({ credentialDelivery: "email" }).delivery).toBe("requested_unconfirmed");
    expect(adaptCreateStaffResponse({}).delivery).toBe("unknown");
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
