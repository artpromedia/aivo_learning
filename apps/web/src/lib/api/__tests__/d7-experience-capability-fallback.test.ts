/**
 * D7-B2 rollout safety (DECISIONS.md, D7, the owner's condition on B2): a client
 * that declares Learner Experience V2 sends `learner_experience_v2: true` and
 * `supported_activity_contract: "v2"`. A learning-svc built before D7 rejects
 * them by name. That service can only serve V1, so the client drops both keys
 * together, once, and keeps every other capability.
 */
import { afterEach, expect, it, vi } from "vitest";
import { prepareLessonShell } from "../lesson-shell";
import { reconcileLessonSupports } from "../profile-visibility";

afterEach(() => vi.unstubAllGlobals());
const ready = { status: "ready", sessionId: "session", contentSource: "generated", lesson: { title: "Count" } };
const refusal = (keys: string[]) => new Response(JSON.stringify({
  code: "invalid_client_capabilities", issues: [{ code: "unrecognized_keys", path: [], keys }],
}), { status: 400 });
const sent = (fetch: ReturnType<typeof vi.fn>) =>
  fetch.mock.calls.map(([, init]) => JSON.parse(String((init as RequestInit)?.body)).clientCapabilities);
const v2 = { tts: true, captions: true, learner_experience_v2: true, supported_activity_contract: "v2" } as const;

it.each([
  [["learner_experience_v2", "supported_activity_contract"]],
  [["learner_experience_v2"]],
  [["supported_activity_contract"]],
])("prepare drops both V2 keys, once, when an older service rejects %j", async (keys) => {
  const fetch = vi.fn<typeof globalThis.fetch>()
    .mockResolvedValueOnce(refusal(keys))
    .mockResolvedValueOnce(new Response(JSON.stringify(ready)));
  vi.stubGlobal("fetch", fetch);
  const result = await prepareLessonShell({ learnerId: "learner", tutorSlug: "nova", clientCapabilities: { ...v2 } as never });
  expect(result.status).toBe("success");
  expect(sent(fetch)).toEqual([v2, { tts: true, captions: true }]);
});

it("prepare retries only once", async () => {
  const fetch = vi.fn<typeof globalThis.fetch>()
    .mockResolvedValueOnce(refusal(["learner_experience_v2", "supported_activity_contract"]))
    .mockResolvedValueOnce(refusal(["captions"]));
  vi.stubGlobal("fetch", fetch);
  const result = await prepareLessonShell({ learnerId: "learner", tutorSlug: "nova", clientCapabilities: { ...v2 } as never });
  expect(result.status).toBe("error");
  expect(fetch).toHaveBeenCalledTimes(2);
});

it("prepare never drops a support capability named next to a V2 key", async () => {
  const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValueOnce(refusal(["learner_experience_v2", "tts"]));
  vi.stubGlobal("fetch", fetch);
  const result = await prepareLessonShell({ learnerId: "learner", tutorSlug: "nova", clientCapabilities: { ...v2 } as never });
  expect(result.status).toBe("error");
  expect(fetch).toHaveBeenCalledTimes(1);
});

it("reconcile drops both V2 keys, once, for an older service", async () => {
  const older = vi.fn<typeof globalThis.fetch>()
    .mockResolvedValueOnce(refusal(["supported_activity_contract"]))
    .mockResolvedValueOnce(new Response(JSON.stringify({ sessionId: "s", workPreserved: true })));
  vi.stubGlobal("fetch", older);
  const result = await reconcileLessonSupports("s", { clientCapabilities: { ...v2 } });
  expect(result.status).toBe("success");
  expect(sent(older)).toEqual([v2, { tts: true, captions: true }]);
});
