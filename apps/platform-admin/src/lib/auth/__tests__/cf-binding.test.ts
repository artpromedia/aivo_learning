import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({ set: vi.fn(), get: vi.fn(), delete: vi.fn() })),
}));
vi.mock("@/lib/auth/identity", () => ({
  platformLogin: vi.fn(async () => ({
    ok: true,
    mfaPending: false,
    userId: "staff_1",
    role: "SUPPORT",
    tenantId: null,
    accessToken: "tok_123",
    permissions: ["platform:read"],
    name: "Staff One",
  })),
}));
vi.mock("@/lib/auth/session", () => ({
  writePlatformSession: vi.fn(async () => {}),
}));
vi.mock("@/lib/auth/audit", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth/audit")>();
  return {
    ...actual,
    emitPlatformAuditAcked: vi.fn(async () => ({ status: "confirmed", ref: "aud_cf_1" })),
  };
});

import { POST } from "@/app/api/auth/login/route";
import { platformLogin } from "@/lib/auth/identity";
import { writePlatformSession } from "@/lib/auth/session";
import { emitPlatformAuditAcked } from "@/lib/auth/audit";

describe("D18 OPS-13: Cloudflare Access email binding at staff sign-in", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("refuses with 403 CF_ACCESS_EMAIL_MISMATCH and logs both emails when CF email differs from sign-in email", async () => {
    const req = new NextRequest("https://admin.aivolearning.com/api/auth/login", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-aivo-cf-access-email": "alice@aivolearning.com",
      },
      body: JSON.stringify({ email: "bob@aivolearning.com", password: "correct-horse-battery" }),
    });

    const res = await POST(req);
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ error: "CF_ACCESS_EMAIL_MISMATCH" });
    expect(platformLogin).not.toHaveBeenCalled();
    expect(writePlatformSession).not.toHaveBeenCalled();
    expect(emitPlatformAuditAcked).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "platform.login.cf_email_mismatch",
        result: "blocked",
        beforeState: {
          cfAccessEmail: "alice@aivolearning.com",
          staffEmail: "bob@aivolearning.com",
        },
        requestContext: expect.objectContaining({
          cfAccessEmail: "alice@aivolearning.com",
        }),
      }),
    );
  });

  it("binds cfAccessEmail onto the staff session and logs both emails on case-insensitive match", async () => {
    const req = new NextRequest("https://admin.aivolearning.com/api/auth/login", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-aivo-cf-access-email": "Alice@AivoLearning.com",
      },
      body: JSON.stringify({ email: "alice@aivolearning.com", password: "correct-horse-battery" }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(platformLogin).toHaveBeenCalledTimes(1);
    expect(writePlatformSession).toHaveBeenCalledWith(
      expect.objectContaining({
        email: "alice@aivolearning.com",
        cfAccessEmail: "alice@aivolearning.com",
      }),
    );
    expect(emitPlatformAuditAcked).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "platform.login.cf_bound",
        result: "ok",
        beforeState: {
          cfAccessEmail: "alice@aivolearning.com",
          staffEmail: "alice@aivolearning.com",
        },
      }),
    );
  });
});
