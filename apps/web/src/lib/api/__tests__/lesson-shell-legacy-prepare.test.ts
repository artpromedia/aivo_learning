import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { prepareLessonShell } from "../lesson-shell";

const primary = "/api/bff/learning/api/learning/lesson-shell/prepare";
const mirror = "/api/lesson-shell/prepare";
const fetchMock = vi.fn<typeof fetch>();
const input = {
  learnerId: "learner-1", tutorSlug: "nova", mode: "lesson" as const,
  objectiveGraphSkillId: "skill-1", clientCapabilities: { tts: true, captions: true, evidence_form: true },
};
const generated = { status: "ready", sessionId: "session-1", lesson: { title: "Fractions" }, contentSource: "generated" };
const unknownKey = { code: "unrecognized_keys", keys: ["evidence_form"], path: [] };
const refusal = { code: "invalid_client_capabilities", error: "invalid_client_capabilities", issues: [unknownKey] };

function respond(status: number, data: unknown) {
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(data), { status }));
}
function paths() {
  return fetchMock.mock.calls.map(([url]) => new URL(String(url), "http://localhost").pathname);
}
beforeEach(() => {
  fetchMock.mockReset().mockRejectedValue(new Error("Unexpected request"));
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe("prepare against different learning-service versions", () => {
  it("sends evidence-form support to a current service in a single request", async () => {
    respond(200, generated);
    expect((await prepareLessonShell(input)).data).toEqual(generated);
    expect(paths()).toEqual([primary]);
    expect(JSON.parse(String(fetchMock.mock.calls[0]![1]!.body))).toEqual(input);
  });

  it("retries the primary once with the same command, target and support capabilities", async () => {
    respond(400, refusal);
    respond(200, generated);
    expect((await prepareLessonShell(input, "command-1")).data).toEqual(generated);
    expect(paths()).toEqual([primary, primary]);
    const bodies = fetchMock.mock.calls.map(([, init]) => JSON.parse(String(init!.body)));
    expect(bodies).toEqual([input, { ...input, clientCapabilities: { tts: true, captions: true } }]);
    for (const [, init] of fetchMock.mock.calls) {
      expect(new Headers(init!.headers).get("idempotency-key")).toBe("command-1");
    }
  });

  it.each([
    [403, refusal],
    [400, { ...refusal, code: "forbidden" }],
    [400, { ...refusal, issues: [] }],
    [400, { ...refusal, issues: [{ ...unknownKey, path: ["other"] }] }],
    [400, { ...refusal, issues: [{ ...unknownKey, keys: ["tts", "evidence_form"] }] }],
    [400, { ...refusal, issues: [unknownKey, { code: "invalid_type", path: ["tts"] }] }],
  ] as const)("preserves HTTP %s unless the refusal names only the renderer key", async (status, body) => {
    respond(status, body);
    const result = await prepareLessonShell(input);
    expect(result.error?.details).toEqual(body);
    expect(paths()).toEqual([primary]);
  });

  it("does not negotiate an unadvertised capability", async () => {
    respond(400, refusal);
    expect((await prepareLessonShell({ ...input, clientCapabilities: { tts: true } })).status).toBe("error");
    expect(paths()).toEqual([primary]);
  });

  it("respects a 403 even when the error envelope claims the legacy 400 refusal", async () => {
    respond(403, { status: "error", error: { code: "SVC_400", details: refusal } });
    expect((await prepareLessonShell(input)).error?.details?.httpStatus).toBe(403);
    expect(paths()).toEqual([primary]);
  });

  it("respects a failed HTTP status on a retry carrying a success envelope", async () => {
    respond(400, refusal);
    respond(403, { status: "success", data: generated });
    const result = await prepareLessonShell(input);
    expect(result.error?.code).toBe("SVC_403");
    expect(result.data).toBeUndefined();
    expect(paths()).toEqual([primary, primary]);
  });

  it("does not negotiate a refusal from the local mirror", async () => {
    respond(503, {});
    respond(400, refusal);
    expect((await prepareLessonShell(input)).error?.code).toBe("SVC_400");
    expect(paths()).toEqual([primary, mirror]);
  });

  it.each([400, 403, 503])("surfaces the retry's HTTP %i without a third call", async (status) => {
    respond(400, refusal);
    respond(status, status === 400 ? refusal : { error: "service declined" });
    expect((await prepareLessonShell(input)).error?.code).toBe(`SVC_${status}`);
    expect(paths()).toEqual([primary, primary]);
  });

  it.each([
    { ...generated, contentSource: "authored" }, { ...generated, contentSource: "authored_variant" },
    { ...generated, contentSource: "authored_fallback" }, { ...generated, contentSource: undefined },
    { ...generated, contentSource: "unknown" }, { ...generated, sessionId: "  " },
    { ...generated, serveState: "authored" }, { ...generated, serveState: "withheld" },
    { ...generated, serveState: "unknown" }, { ...generated, fallbackReason: "model_unavailable" },
    { ...generated, servedStage: "homework_socratic_stage" }, { ...generated, lesson: undefined },
    { status: "resume", resume: { sessionId: "session-1", lessonTitle: "Unverified" } },
    { status: "resume", contentSource: "generated", sessionId: "different", resume: { sessionId: "session-1" } },
  ])("withholds a legacy lesson or resume without matching generated provenance", async (data) => {
    respond(400, refusal);
    respond(200, data);
    const result = await prepareLessonShell(input);
    expect(result.error?.details?.code).toBe("lesson_generation_paused");
    expect(result.data).toBeUndefined();
    expect(paths()).toEqual([primary, primary]);
  });

  it("requires an exact resumed session match", async () => {
    respond(400, refusal);
    respond(200, generated);
    expect((await prepareLessonShell({ ...input, resumeSessionId: "session-2" })).error?.details?.code).toBe("lesson_generation_paused");
  });

  it.each([
    { ...generated, status: "placement_deferred", contentSource: "generated_reviewed", serveState: "cached" },
    { ...generated, serveState: "reserve" },
    { status: "resume", contentSource: "generated", resume: { sessionId: "session-1", lessonTitle: "Generated" } },
    { status: "support_unavailable" }, { status: "subscription_needed" },
  ])("preserves verified generated content and pre-lesson gate states", async (data) => {
    respond(400, refusal);
    respond(200, data);
    expect((await prepareLessonShell(input)).data).toEqual(data);
  });

  it("preserves the separately requested homework stage", async () => {
    const homework = { ...generated, contentSource: "authored", serveState: "authored", servedStage: "homework_socratic_stage" };
    respond(400, refusal);
    respond(200, homework);
    expect((await prepareLessonShell({ ...input, mode: "homework" })).data).toEqual(homework);
  });

  it("a homework request alone cannot turn an authored lesson into a homework stage", async () => {
    respond(400, refusal);
    respond(200, { ...generated, contentSource: "authored", serveState: "authored" });
    expect((await prepareLessonShell({ ...input, mode: "homework" })).error?.details?.code).toBe("lesson_generation_paused");
  });

  it("D7-B2: downgrades learner_experience_v2 and supported_activity_contract on an older service without dropping support capabilities", async () => {
    const v2Input = {
      ...input,
      clientCapabilities: {
        tts: true,
        captions: true,
        first_then: true,
        visual_timer: true,
        learner_experience_v2: true,
        supported_activity_contract: "v2" as const,
      },
    };
    respond(400, {
      code: "invalid_client_capabilities",
      error: "invalid_client_capabilities",
      issues: [{ code: "unrecognized_keys", keys: ["learner_experience_v2", "supported_activity_contract"], path: [] }],
    });
    respond(200, generated);
    expect((await prepareLessonShell(v2Input, "cmd-v2")).data).toEqual(generated);
    expect(paths()).toEqual([primary, primary]);
    expect(JSON.parse(String(fetchMock.mock.calls[1]![1]!.body)).clientCapabilities).toEqual({
      tts: true,
      captions: true,
      first_then: true,
      visual_timer: true,
    });
  });
});

