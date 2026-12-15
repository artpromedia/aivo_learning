import { afterEach, describe, expect, it, vi } from "vitest";
import { emitStatusAudit } from "../audit.js";
import { requireIncidentOperator, requirePlatformAdmin } from "../rbac.js";

describe("D18 T11 (OPS-8): status-page incident audit records actorUserId", () => {
  const realFetch = global.fetch;

  afterEach(() => {
    global.fetch = realFetch;
    vi.restoreAllMocks();
  });

  it("extracts actorUserId in requirePlatformAdmin and sends it in emitStatusAudit instead of null", async () => {
    let sentBody: Record<string, unknown> | null = null;
    global.fetch = vi.fn(async (_url, init) => {
      sentBody = JSON.parse(String(init?.body ?? "{}"));
      return new Response(JSON.stringify({ id: "aud_status_1" }), { status: 201 });
    }) as never;

    const req = {
      headers: {
        "x-actor-role": "PLATFORM_ADMIN",
        "x-actor-id": "staff-devops-42",
      },
    } as any;
    const reply = {
      code: vi.fn().mockReturnThis(),
      send: vi.fn().mockReturnThis(),
    } as any;

    await requirePlatformAdmin()(req, reply);
    expect(reply.code).not.toHaveBeenCalled();
    expect(req.actorRole).toBe("PLATFORM_ADMIN");
    expect(req.actorUserId).toBe("staff-devops-42");

    await emitStatusAudit(req, "STATUS_INCIDENT_DECLARED", "inc-1", { title: "DB failover" });
    expect(sentBody).toMatchObject({
      action: "STATUS_INCIDENT_DECLARED",
      resourceType: "status_page",
      resourceId: "inc-1",
      actorUserId: "staff-devops-42",
      actorRole: "PLATFORM_ADMIN",
    });
  });

  it("D18 Choice 8: requireIncidentOperator accepts DEVOPS (audited with actor) and refuses SUPPORT", async () => {
    let sentBody: Record<string, unknown> | null = null;
    global.fetch = vi.fn(async (_url, init) => {
      sentBody = JSON.parse(String(init?.body ?? "{}"));
      return new Response(JSON.stringify({ id: "aud_status_2" }), { status: 201 });
    }) as never;

    const devopsReq = {
      headers: { "x-actor-role": "DEVOPS", "x-actor-id": "devops-99" },
    } as any;
    const replyOk = { code: vi.fn().mockReturnThis(), send: vi.fn().mockReturnThis() } as any;
    await requireIncidentOperator()(devopsReq, replyOk);
    expect(replyOk.code).not.toHaveBeenCalled();
    expect(devopsReq.actorRole).toBe("DEVOPS");
    expect(devopsReq.actorUserId).toBe("devops-99");

    await emitStatusAudit(devopsReq, "STATUS_INCIDENT_UPDATED", "inc-2", { lifecycle: "identified" });
    expect(sentBody).toMatchObject({
      action: "STATUS_INCIDENT_UPDATED",
      actorUserId: "devops-99",
      actorRole: "DEVOPS",
    });

    const supportReq = {
      headers: { "x-actor-role": "SUPPORT", "x-actor-id": "sup-1" },
    } as any;
    const replyDenied = { code: vi.fn().mockReturnThis(), send: vi.fn().mockReturnThis() } as any;
    await requireIncidentOperator()(supportReq, replyDenied);
    expect(replyDenied.code).toHaveBeenCalledWith(403);
  });
});
