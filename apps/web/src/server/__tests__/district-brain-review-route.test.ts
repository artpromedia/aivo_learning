import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "@/app/api/brain/[learnerId]/district-review/route";
import type { Role } from "@/lib/contracts/types";
import { can } from "@/server/core/rbac";

const { readReview, approve, session } = vi.hoisted(() => ({
  readReview: vi.fn(),
  approve: vi.fn(),
  session: vi.fn(),
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => ({ value: "session" }) }),
  headers: async () => new Headers(),
}));
vi.mock("@/lib/auth/cookie-crypto", () => ({ openSession: session }));
vi.mock("@/server/services/brain/canonicalWrites", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/server/services/brain/canonicalWrites")>(),
  canonicalDistrictBrainReview: readReview,
  canonicalApproveDistrictBrain: approve,
}));

const learnerId = "district-learner";
const url = `http://localhost/api/brain/${learnerId}/district-review`;
const route = { params: Promise.resolve({ learnerId }) };
const pending = { learnerId, approvalStatus: "pending_parent_review", version: 5 };
const approved = { learnerId, approvalStatus: "approved", version: 6 };
const approvalRequest = () => new Request(url, {
  method: "POST",
  body: JSON.stringify({ version: pending.version, schoolAuthorizationConfirmed: true, raiAcknowledged: true }),
});

function signIn(role: Role, permissions?: string[]) {
  session.mockResolvedValue({ userId: role, role, tenantId: "district-tenant", permissions });
}

beforeEach(() => {
  vi.resetAllMocks();
});

describe("district brain review authorization", () => {
  it.each<Role>(["district_admin", "school_admin", "sped_lead", "teacher", "case_manager", "counselor"])(
    "admits %s for the canonical read and approval",
    async (role) => {
      signIn(role, ["learner:read"]);
      readReview.mockResolvedValueOnce(pending).mockResolvedValueOnce(pending).mockResolvedValueOnce(approved);

      const read = await GET(new Request(url), route);
      expect(read.status).toBe(200);
      expect(await read.json()).toEqual({ status: "success", data: pending });
      const write = await POST(approvalRequest(), route);
      expect(write.status).toBe(200);
      expect(await write.json()).toEqual({ status: "success", data: approved });
      expect(approve).toHaveBeenCalledTimes(1);
      expect(approve).toHaveBeenCalledWith(learnerId);
      expect(readReview.mock.calls).toEqual(Array.from({ length: 3 }, () => [learnerId, "district-tenant"]));
    },
  );

  it.each<Role>(["parent", "therapist", "platform_admin"])("rejects %s before calling brain-svc", async (role) => {
    signIn(role);
    expect((await GET(new Request(url), route)).status).toBe(403);
    expect((await POST(approvalRequest(), route)).status).toBe(403);
    expect(readReview).not.toHaveBeenCalled();
    expect(approve).not.toHaveBeenCalled();
  });

  it.each<Role>(["case_manager", "counselor"])("honors a read-only grant for %s and keeps other brain writes restricted", async (role) => {
    signIn(role, ["brain:read"]);
    expect((await POST(approvalRequest(), route)).status).toBe(403);
    expect(can({ role, id: role, tenantId: "district-tenant" }, "brain:write")).toBe(false);
    expect(approve).not.toHaveBeenCalled();
  });

  it("requires a newer approved revision in the canonical readback", async () => {
    signIn("school_admin");
    readReview.mockResolvedValueOnce(pending).mockResolvedValueOnce({ ...approved, version: pending.version });
    const write = await POST(approvalRequest(), route);
    expect(write.status).toBe(503);
    expect(await write.json()).toMatchObject({ error: { code: "DISTRICT_REVIEW_NOT_CONFIRMED" } });
  });
});
