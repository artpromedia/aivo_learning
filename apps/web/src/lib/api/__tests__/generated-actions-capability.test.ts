import { afterEach, expect, it, vi } from "vitest";
import { prepareClientCapabilities } from "../../lesson-shell/clientCapabilities";
import { prepareLessonShell } from "../lesson-shell";

afterEach(() => vi.unstubAllGlobals());
const generated = { status: "ready", sessionId: "session", contentSource: "generated", lesson: { title: "Sort" } };
const refusal = (keys: string[]) => new Response(JSON.stringify({
  code: "invalid_client_capabilities", issues: [{ code: "unrecognized_keys", path: [], keys }],
}), { status: 400 });

it.each([undefined, "same-operation"])("negotiates generated actions without dropping supported flags (%s)", async key => {
  const clientCapabilities = prepareClientCapabilities({ captions: true, evidence_form: true });
  const input = { learnerId: "learner", tutorSlug: "nova", clientCapabilities };
  const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValueOnce(refusal(["generated_actions"]))
    .mockResolvedValueOnce(new Response(JSON.stringify(generated)));
  vi.stubGlobal("fetch", fetch);
  expect((await prepareLessonShell(input, key)).data).toEqual(generated);
  expect(fetch).toHaveBeenCalledTimes(2);
  const calls = fetch.mock.calls.map(([, init]) => JSON.parse(String(init?.body)).clientCapabilities);
  expect(calls).toEqual([{ captions: true, evidence_form: true, generated_actions: true }, { captions: true, evidence_form: true }]);
  if (key) for (const [, init] of fetch.mock.calls) expect(new Headers(init?.headers).get("idempotency-key")).toBe(key);
});

it("downgrades both advertised renderers in one retry but refuses to drop another capability", async () => {
  const clientCapabilities = prepareClientCapabilities({ tts: true, evidence_form: true });
  const input = { learnerId: "learner", tutorSlug: "nova", clientCapabilities };
  const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValueOnce(refusal(["generated_actions", "evidence_form"]))
    .mockResolvedValueOnce(new Response(JSON.stringify(generated))).mockResolvedValueOnce(refusal(["tts", "generated_actions"]));
  vi.stubGlobal("fetch", fetch);
  expect((await prepareLessonShell(input)).data).toEqual(generated);
  expect(JSON.parse(String(fetch.mock.calls[1]?.[1]?.body)).clientCapabilities).toEqual({ tts: true });
  expect((await prepareLessonShell(input)).status).toBe("error");
  expect(fetch).toHaveBeenCalledTimes(3);
});
