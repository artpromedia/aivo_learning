import { afterEach, describe, expect, it, vi } from "vitest";
import { cancelAccountDeletionRequest, getAccountDeletionRequest, requestAccountDeletion } from "../index";

const request = {
  id: "request-1", scope: "account", status: "pending", learnerId: null,
  requestedAt: "2026-01-20T12:00:00.000Z", reason: null, cancelledAt: null,
};

function reply(data: unknown, status = 200) {
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ status: "success", data }, { status })));
}

afterEach(() => { vi.unstubAllGlobals(); });

describe("account deletion response contract across web and native", () => {
  it("treats the latest withdrawn request as no open request", async () => {
    reply({ ...request, status: "cancelled", cancelledAt: "2026-01-21T12:00:00.000Z" });
    expect(await getAccountDeletionRequest()).toMatchObject({ status: "success", data: null });
  });

  it.each([null, request, { ...request, status: "processing" }, { ...request, status: "held" },
    { ...request, status: "completed", receipt: "verified-7" }])("preserves valid reads for %j", async data => {
    reply(data);
    expect(await getAccountDeletionRequest()).toMatchObject({ status: "success", data });
  });

  it.each([
    { ...request, scope: "learner" }, { ...request, learnerId: "other" },
    { ...request, id: "" }, { ...request, status: "unknown" }, { ...request, requestedAt: "bad" },
    { ...request, status: "completed", receipt: null }, { ...request, status: "completed", receipt: " " },
  ])("rejects a malformed or unrelated read %j", async data => {
    reply(data);
    expect((await getAccountDeletionRequest()).status).toBe("error");
  });

  it("requires HTTP success even when the body reports success", async () => {
    reply(request, 403);
    expect((await requestAccountDeletion()).status).toBe("error");
    expect((await getAccountDeletionRequest()).status).toBe("error");
    reply({ ...request, status: "cancelled", cancelledAt: "2026-01-21T12:00:00.000Z" }, 409);
    expect((await cancelAccountDeletionRequest()).status).toBe("error");
  });

  it("accepts only acknowledgments for the operation performed", async () => {
    reply(request);
    expect((await requestAccountDeletion()).status).toBe("success");
    expect((await cancelAccountDeletionRequest()).status).toBe("error");
    reply({ ...request, status: "held", alreadyRequested: true });
    expect((await requestAccountDeletion()).status).toBe("success");
    reply({ ...request, status: "cancelled", cancelledAt: "2026-01-21T12:00:00.000Z" });
    expect((await requestAccountDeletion()).status).toBe("error");
    expect((await cancelAccountDeletionRequest()).status).toBe("success");
  });
});
