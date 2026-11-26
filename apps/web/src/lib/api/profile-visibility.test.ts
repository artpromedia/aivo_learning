import { afterEach, expect, it, vi } from "vitest";
import { reconcileLessonSupports } from "./profile-visibility";

afterEach(() => vi.unstubAllGlobals());

it.each([true, false])("sends support declarations without the evidence-form renderer flag (%s)", async (rendererAvailable) => {
  const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(Response.json({ profileStatus: "approved" }));
  vi.stubGlobal("fetch", fetch);
  const supports = { tts: true, audio_output: false, keyboard: true };
  const clientCapabilities = Object.freeze({ ...supports, evidence_form: rendererAvailable });
  const body = Object.freeze({ clientCapabilities, supportAttestations: ["read_aloud"] });

  await reconcileLessonSupports("session/one", body);

  expect(fetch).toHaveBeenCalledTimes(1);
  const [url, init] = fetch.mock.calls[0]!;
  expect(url).toBe("/api/bff/learning/api/learning/lesson-shell/session%2Fone/reconcile");
  expect(init?.method).toBe("POST");
  expect(JSON.parse(String(init?.body))).toEqual({ ...body, clientCapabilities: supports });
  expect(clientCapabilities.evidence_form).toBe(rendererAvailable);
});

it("keeps undeclared capabilities absent from the reconciliation request", async () => {
  const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(Response.json({ profileStatus: "approved" }));
  vi.stubGlobal("fetch", fetch);

  await reconcileLessonSupports("session");

  expect(JSON.parse(String(fetch.mock.calls[0]![1]?.body))).toEqual({});
});
