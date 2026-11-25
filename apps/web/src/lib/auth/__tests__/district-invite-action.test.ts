import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { acceptInviteWithPassword } from "../actions";

const io = vi.hoisted(() => ({
  getSession: vi.fn(), writeSession: vi.fn(), preview: vi.fn(), accept: vi.fn(),
}));
vi.mock("../session", () => ({ SESSION_COOKIE: "session", getSession: io.getSession, writeSession: io.writeSession }));
vi.mock("../identity", () => ({ previewIdentityInvite: io.preview, acceptIdentityInvite: io.accept }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));

function passwordForm() {
  const form = new FormData();
  form.set("token", "a".repeat(43));
  form.set("password", "District-first!Term7Planets");
  form.set("confirm", "District-first!Term7Planets");
  return form;
}
beforeEach(() => {
  vi.stubEnv("IDENTITY_SVC_URL", "https://identity.example.invalid");
  vi.clearAllMocks();
  io.preview.mockResolvedValue({ ok: true, invite: { role: "DISTRICT_ADMIN" } });
  io.accept.mockResolvedValue({ ok: false, status: 410, error: "expired" });
});
afterEach(() => vi.unstubAllEnvs());

describe("district invitation new-account server action", () => {
  it.each([{}, { email: "" }, { email: " " }, { email: "different@example.org" }, { email: "invited@example.org" }])(
    "refuses the existing session %j before consuming or replacing an account", async identity => {
      io.getSession.mockResolvedValue({ userId: "current-adult", role: "teacher", ...identity });
      const form = passwordForm();
      form.set("role", "TEACHER");
      const result = await acceptInviteWithPassword(undefined, form);
      expect(result.error).toMatch(/signed in/i);
      expect(io.preview).toHaveBeenCalledOnce();
      expect(io.accept).not.toHaveBeenCalled();
      expect(io.writeSession).not.toHaveBeenCalled();
    },
  );
  it("keeps the signed-out new-account mutation on its original path", async () => {
    io.getSession.mockResolvedValue(null);
    await acceptInviteWithPassword(undefined, passwordForm());
    expect(io.preview).not.toHaveBeenCalled();
    expect(io.accept).toHaveBeenCalledOnce();
  });
  it("keeps non-district password activation reachable", async () => {
    io.getSession.mockResolvedValue({ userId: "other", role: "parent" });
    io.preview.mockResolvedValue({ ok: true, invite: { role: "PARENT" } });
    await acceptInviteWithPassword(undefined, passwordForm());
    expect(io.accept).toHaveBeenCalledOnce();
  });
  it("does not mutate when the service cannot confirm the role", async () => {
    io.getSession.mockResolvedValue({ userId: "other", role: "teacher" });
    io.preview.mockResolvedValue({ ok: false, error: "temporarily unavailable", status: 503 });
    expect((await acceptInviteWithPassword(undefined, passwordForm())).error).toBe("temporarily unavailable");
    expect(io.accept).not.toHaveBeenCalled();
  });
});
