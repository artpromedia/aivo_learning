import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTranslator } from "next-intl";
import de from "../../../../messages/de.json";
import type { ScorecardState } from "@/lib/generation-health/parse";
vi.mock("server-only", () => ({}));
vi.mock("@/lib/platform-api/server", () => ({ getGeneratedLessonsFlag: vi.fn() }));
vi.mock("next-intl/server", () => ({
  getTranslations: async (namespace: string) => createTranslator({ locale: "de", messages: de, namespace }),
}));
import { getGeneratedLessonsFlag } from "@/lib/platform-api/server";
import { getServeModeView } from "../server";
const flag = vi.mocked(getGeneratedLessonsFlag);
const t = createTranslator({ locale: "de", messages: de, namespace: "paA.generationHealth.server" });
const common = createTranslator({ locale: "de", messages: de, namespace: "platformB.common" });
const read = (lessonScorecard: ScorecardState = { state: "not_configured" }) => getServeModeView({
  learningFamilies: [], learningMetricsReachable: false, lessonScorecard,
});
beforeEach(() => {
  vi.stubEnv("AI_SVC_URL", "");
  vi.stubEnv("LEARNING_SVC_URL", "");
  flag.mockResolvedValue({ state: "absent" });
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.clearAllMocks(); });
describe("server-localized serve-mode reasons", () => {
  it("localizes absent configuration without claiming success or empty telemetry", async () => {
    const view = await read();
    expect(view.row.modeUnknownReason).toBe(t("learningUnconfigured"));
    expect(view.row.killSwitch).toEqual({ state: "unknown", detail: t("flagAbsent") });
    expect(view.row.scorecard).toEqual({ state: t("notBound"), detail: t("scorecardUnconfigured") });
    expect(view.fallback.totalServes).toBeNull();
    expect(view.metricsUnavailable).toBe(true);
  });
  it("localizes an empty serve history and missing scorecard while preserving paths", async () => {
    vi.stubEnv("LEARNING_SVC_URL", "https://learning.example");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ serves: [] }))));
    const view = await read({ state: "missing", path: "/checks/lesson.json" });
    expect(view.row.mode).toBeNull();
    expect(view.row.modeUnknownReason).toBe(t("noMode"));
    expect(view.serves).toMatchObject({ state: "read", records: [] });
    expect(view.row.scorecard).toEqual({ state: t("scorecardMissing"), detail: t("fileMissing", { path: "/checks/lesson.json" }) });
  });
  it("preserves observed mode, kill-switch state, status and provenance data", async () => {
    vi.stubEnv("LEARNING_SVC_URL", "https://learning.example");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ serves: [{ generationMode: "authored_only", tutorSlug: "Nova" }] }))));
    flag.mockResolvedValue({ state: "read", active: false });
    const view = await read({ state: "sealed", path: "/sealed.json", status: "PASS", sealedAt: "2026-01-01", fields: {} });
    expect(view.row.mode).toBe("authored_only");
    expect(view.row.modeUnknownReason).toBeNull();
    expect(view.row.killSwitch).toEqual({ state: "engaged", source: "admin-svc feature-flag inventory" });
    expect(view.row.scorecard).toEqual({ state: t("sealedState", { status: common("statuses.passed") }), detail: t("sealedAt", { time: "2026-01-01" }) });
  });
  it("distinguishes missing endpoints from empty reads and localizes gateway errors", async () => {
    vi.stubEnv("AI_SVC_URL", "https://ai.example");
    vi.stubEnv("LEARNING_SVC_URL", "https://learning.example");
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async () => new Response("", { status: 404 })));
    flag.mockResolvedValue({ state: "unavailable", reason: "HTTP_403" });
    const view = await read({ state: "invalid", path: "/bad.json", reason: "SEAL_MISMATCH" });
    expect(view.serves).toMatchObject({ state: "endpoint_absent", detail: "HTTP 404" });
    expect(view.row.modeUnknownReason).toBe(t("servesAbsent", { path: "/internal/lesson-serves/recent" }));
    expect(view.gateway).toEqual({ state: "unreachable", detail: t("gatewayAbsent", { detail: "HTTP 404" }) });
    expect(view.row.killSwitch).toEqual({ state: "unknown", detail: t("flagUnavailable", { reason: common("statuses.unverified") }) });
    expect(view.row.scorecard).toEqual({ state: t("sealInvalid"), detail: "SEAL_MISMATCH" });
  });
  it.each([
    ["not valid JSON", "scorecardNotJson"],
    ["not a JSON object", "scorecardNotObject"],
    ["missing sha256 seal", "scorecardSealMissing"],
    ["sha256 seal does not match the document body", "scorecardSealMismatch"],
  ] as const)("localizes parser reason %s", async (reason, key) => {
    const view = await read({ state: "invalid", path: "/bad.json", reason });
    expect(view.row.scorecard).toEqual({ state: t("sealInvalid"), detail: t(key) });
    expect(view.row.scorecard.detail).not.toBe(reason);
  });
  it.each(["TimeoutError", "Error"])("localizes transport failure %s without inventing telemetry", async (name) => {
    vi.stubEnv("AI_SVC_URL", "https://ai.example");
    vi.stubEnv("LEARNING_SVC_URL", "https://learning.example");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(Object.assign(new Error("transport"), { name })));
    const detail = t(name === "TimeoutError" ? "timeout" : "networkError");
    const view = await read();
    expect(view.serves).toMatchObject({ state: "unreachable", detail });
    expect(view.gateway).toEqual({ state: "unreachable", detail: t("gatewayUnreachable", { detail }) });
    expect(view.row.mode).toBeNull();
    expect(view.fallback.totalServes).toBeNull();
  });
});
