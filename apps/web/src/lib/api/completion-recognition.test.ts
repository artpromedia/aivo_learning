import { afterEach, describe, expect, it, vi } from "vitest";
import { completeLessonShellSession } from "./lesson-shell";
import { getCompletionRecognition, getStampTargets, sendRecognitionStamp } from "./completion-recognition";
import { getLearnerRecognition } from "./learner-recognition";
import { recognitionFixture as fixture } from "@/components/learner/stage/recognition.fixture";

const respond = (data: unknown, status = 200) => {
  const fetch = vi.fn(async () => ({ ok: status < 400, status, json: async () => data } as Response));
  vi.stubGlobal("fetch", fetch);
  return fetch;
};
afterEach(() => vi.unstubAllGlobals());
describe("completion recognition transport", () => {
  it("preserves a valid grant from complete without converting XP into stars", async () => {
    respond({ sessionId: "session-one", status: "COMPLETED", summary: {}, learnerRecognition: fixture });
    const result = await completeLessonShellSession("session-one");
    expect(result.data?.learnerRecognition).toEqual(fixture);
  });
  it.each([undefined, { receipt: fixture.receipt, grant: { xpAwarded: 33 } }, { ...fixture, receipt: { ...fixture.receipt, sessionId: "other" } }])("treats missing or malformed recognition as absent: %j", async (learnerRecognition) => {
    respond({ sessionId: "session-one", status: "COMPLETED", summary: {}, learnerRecognition });
    const result = await completeLessonShellSession("session-one");
    expect(result.status).toBe("success");
    expect(result.data).not.toHaveProperty("learnerRecognition");
  });
  it("never returns a grant for local settlement-pending, even if a payload includes one", async () => {
    respond({ status: "success", data: { sessionId: "session-one", status: "COMPLETED", summary: {}, settlement: "settlement-pending", learnerRecognition: fixture } });
    const result = await completeLessonShellSession("session-one");
    expect(result.data?.settlement).toBe("settlement-pending");
    expect(result.data).not.toHaveProperty("learnerRecognition");
  });
  it("recovers through the shared BFF read and validates identity", async () => {
    const fetch = respond(fixture);
    expect((await getCompletionRecognition("session-one")).data).toEqual(fixture);
    expect(fetch).toHaveBeenCalledWith("/api/bff/learning/api/learning/lesson-shell/session-one/recognition", expect.objectContaining({ method: "GET" }));
    expect((await getCompletionRecognition("another-session")).error?.code).toBe("INVALID_RECOGNITION");
  });
  it("preserves typed nonterminal/refusal errors and rejects malformed projections", async () => {
    respond({ error: "completion_not_committed" }, 409);
    expect((await getCompletionRecognition("session-one")).error?.code).toBe("SVC_409");
    respond({ grant: 99 });
    expect((await getCompletionRecognition("session-one")).error?.code).toBe("INVALID_RECOGNITION");
  });
  it("uses body-first POST transport and a strict identity-free stamp DTO", async () => {
    const command = { completionId: fixture.receipt.completionId, commandId: "447f759f-d5ec-53dd-a9ee-5d7b67855963", preset: "kept-going" as const };
    const stamp = { stampId: "447f759f-d5ec-53dd-a9ee-5d7b67855962", completionId: command.completionId, preset: command.preset, senderRole: "family", createdAt: fixture.receipt.completedAt };
    const fetch = respond(stamp);
    expect((await sendRecognitionStamp("learner/one", command)).data).toEqual(stamp);
    expect(fetch).toHaveBeenCalledWith("/api/bff/family/api/family/learners/learner%2Fone/recognition/stamps", expect.objectContaining({ method: "POST", body: JSON.stringify(command) }));
    respond({ ...stamp, senderName: "Private adult" });
    expect((await sendRecognitionStamp("learner/one", command)).error?.code).toBe("INVALID_STAMP");
  });
  it("validates target ownership and handles absent/malformed collections without inventing assets", async () => {
    respond({ learnerId: "other", targets: [] });
    expect((await getStampTargets("learner")).error?.code).toBe("INVALID_STAMP_TARGETS");
    respond({ learnerId: "learner", targets: [] });
    expect((await getStampTargets("learner")).data?.targets).toEqual([]);
    respond({ learnerId: "learner", wins: [], quietMode: false, collection: { cards: ["fake"] } });
    expect((await getLearnerRecognition("learner")).data).not.toHaveProperty("collection");
  });
});
