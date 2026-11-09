import { afterEach, describe, expect, it, vi } from "vitest";
import { LEARNER_ACCESS_DENIED, viaService, viaServiceWrite } from "../wire/transport";
import { failureReason } from "@/components/oversight/OversightPanel";

function stub(status: number, body: unknown) {
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: status < 400, status, json: async () => body, headers: new Headers() }) as unknown as Response));
}
const never = () => Promise.reject(new Error("fallback must not run"));

afterEach(() => vi.unstubAllGlobals());

describe("B03 learner-access denial (learning-svc 404 {error:not_found})", () => {
  it("reads map to the stable learner_access_denied code, not a bare SVC_404", async () => {
    stub(404, { error: "not_found" });
    const r = await viaService("learning", "/api/learning/learners/l1/adaptive/domains", (w) => w, never);
    expect(r.status).toBe("error");
    expect(r.status === "error" && r.error?.code).toBe(LEARNER_ACCESS_DENIED);
    expect(r.status === "error" && r.error?.ref).toBe("AIVO-SVC-404");
  });
  it("writes map the same way", async () => {
    stub(404, { error: "not_found" });
    const r = await viaServiceWrite("learning", "/api/learning/learners/l1/x", { method: "POST", body: {} }, (w) => w, never);
    expect(r.status === "error" && r.error?.code).toBe(LEARNER_ACCESS_DENIED);
  });
  it("other services and other 404 bodies keep SVC_404", async () => {
    stub(404, { error: "not_found" });
    const other = await viaService("family", "/api/family/x", (w) => w, never);
    expect(other.status === "error" && other.error?.code).toBe("SVC_404");
    stub(404, { error: "Session not found" });
    const plain = await viaService("learning", "/api/learning/sessions/s1", (w) => w, never);
    expect(plain.status === "error" && plain.error?.code).toBe("SVC_404");
  });
  it("oversight renders the denial as not permitted, not an outage", () => {
    expect(failureReason({ status: "error", error: { code: LEARNER_ACCESS_DENIED, message: "not_found", ref: "AIVO-SVC-404" } })).toBe("unauthorized");
  });
});
