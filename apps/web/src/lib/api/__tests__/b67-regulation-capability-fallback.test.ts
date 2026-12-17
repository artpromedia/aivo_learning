/**
 * B6.7 rollout safety. A client that declares the regulation-support widgets
 * (first_then, visual_timer) can meet a learning-svc built before them, whose
 * strict capability schema rejects the two keys. That service has no such
 * supports, so it cannot have required them: the client drops only those
 * keys, once, and keeps every other capability. Any other unrecognised key
 * is still an error.
 */
import { afterEach, expect, it, vi } from "vitest";
import { prepareLessonShell } from "../lesson-shell";
import { reconcileLessonSupports } from "../profile-visibility";

afterEach(() => vi.unstubAllGlobals());
// An older service's lesson is accepted only when it confirms a generated source (verifyLegacyLesson).
const ready = { status: "ready", sessionId: "session", contentSource: "generated", lesson: { title: "Count" } };
const refusal = (keys: string[]) => new Response(JSON.stringify({
  code: "invalid_client_capabilities", issues: [{ code: "unrecognized_keys", path: [], keys }],
}), { status: 400 });
const sent = (fetch: ReturnType<typeof vi.fn>) => fetch.mock.calls.map(([, init]) => JSON.parse(String((init as RequestInit)?.body)).clientCapabilities);

it.each([undefined, "same-operation"])("prepare drops only the two widget keys for an older service (%s)", async (key) => {
  const clientCapabilities = { tts: true, captions: true, first_then: true, visual_timer: true, generated_actions: true };
  const fetch = vi.fn<typeof globalThis.fetch>()
    .mockResolvedValueOnce(refusal(["first_then", "visual_timer", "generated_actions"]))
    .mockResolvedValueOnce(new Response(JSON.stringify(ready)));
  vi.stubGlobal("fetch", fetch);
  const result = await prepareLessonShell({ learnerId: "learner", tutorSlug: "nova", clientCapabilities }, key);
  expect(result.status).toBe("success");
  expect(sent(fetch)).toEqual([clientCapabilities, { tts: true, captions: true }]);
});

it("prepare still refuses to drop a support capability the service did not name", async () => {
  const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValueOnce(refusal(["first_then", "tts"]));
  vi.stubGlobal("fetch", fetch);
  const result = await prepareLessonShell({ learnerId: "learner", tutorSlug: "nova", clientCapabilities: { tts: true, first_then: true } });
  expect(result.status).toBe("error");
  expect(fetch).toHaveBeenCalledTimes(1);
});

it("reconcile keeps the widgets for a current service and drops them once for an older one", async () => {
  const current = vi.fn<typeof globalThis.fetch>().mockResolvedValueOnce(new Response(JSON.stringify({ sessionId: "s", workPreserved: true })));
  vi.stubGlobal("fetch", current);
  await reconcileLessonSupports("s", { clientCapabilities: { tts: true, first_then: true, visual_timer: true, evidence_form: true } });
  expect(sent(current)).toEqual([{ tts: true, first_then: true, visual_timer: true }]);

  const older = vi.fn<typeof globalThis.fetch>()
    .mockResolvedValueOnce(refusal(["first_then", "visual_timer"]))
    .mockResolvedValueOnce(new Response(JSON.stringify({ sessionId: "s", workPreserved: true })));
  vi.stubGlobal("fetch", older);
  const result = await reconcileLessonSupports("s", { clientCapabilities: { tts: true, first_then: true, visual_timer: true } });
  expect(result.status).toBe("success");
  expect(sent(older)).toEqual([{ tts: true, first_then: true, visual_timer: true }, { tts: true }]);
});
