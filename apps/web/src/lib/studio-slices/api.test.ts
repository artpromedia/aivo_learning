import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createLessonStudioApi, LessonStudioApiError } from "./api";

const fixture = <T = unknown>(name: string): T =>
  JSON.parse(readFileSync(new URL(`../../../../../packages/lesson-studio/fixtures/v1/${name}`, import.meta.url), "utf8")) as T;

afterEach(() => vi.unstubAllGlobals());

describe("served lesson API", () => {
  it("uses the seven versioned contract envelopes without rewriting server values", async () => {
    const responses = [
      fixture("growth-table.sequence.json"),
      fixture("growth-table.delivery.step-1.json"),
      fixture("work.load.empty.response.json"),
      fixture("work.save.response.json"),
      fixture("check.independent.response.json"),
      fixture("journey.before.json"),
      fixture("journey.after.json"),
    ];
    const fetchMock = vi.fn().mockImplementation(async () =>
      new Response(JSON.stringify(responses.shift()), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const api = createLessonStudioApi();
    const sequence = fixture<any>("growth-table.sequence.json");
    const deliveryRequest = fixture<any>("delivery.request.json");
    const loadRequest = fixture<any>("work.load.request.json");
    const saveRequest = fixture<any>("work.save.request.json");
    const checkRequest = fixture<any>("check.independent.request.json");
    const journeyRequest = fixture<any>("journey.load.request.json");
    const advanceRequest = fixture<any>("journey.advance.request.json");

    expect(await api.prepare({ learnerId: "learner-from-session", taskOccurrenceId: "today-occurrence" })).toEqual(sequence);
    await api.delivery(deliveryRequest);
    await api.loadWork(loadRequest.draftKey);
    await api.saveWork(saveRequest);
    await api.checkWork(checkRequest);
    await api.loadJourney(journeyRequest.sequence);
    await api.advanceJourney(advanceRequest.advance);

    const calls = fetchMock.mock.calls.map(([url, init]) => ({
      url,
      method: init?.method,
      body: init?.body ? JSON.parse(String(init.body)) : null,
    }));
    expect(calls.map(({ url, method }) => [url, method])).toEqual([
      ["/api/bff/learning/api/learning/lesson-studio/prepare", "POST"],
      ["/api/bff/learning/api/learning/lesson-studio/delivery", "POST"],
      ["/api/bff/learning/api/learning/lesson-studio/work", "POST"],
      ["/api/bff/learning/api/learning/lesson-studio/work", "PUT"],
      ["/api/bff/learning/api/learning/lesson-studio/check", "POST"],
      ["/api/bff/learning/api/learning/lesson-studio/journey", "POST"],
      ["/api/bff/learning/api/learning/lesson-studio/journey/advance", "POST"],
    ]);
    expect(calls.map(({ body }) => body)).toEqual([
      { learnerId: "learner-from-session", taskOccurrenceId: "today-occurrence" },
      deliveryRequest,
      loadRequest,
      saveRequest,
      checkRequest,
      journeyRequest,
      advanceRequest,
    ]);
    api.dispose();
  });

  it("returns typed contract errors and drops late replies after its scope is disposed", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(
      JSON.stringify(fixture("error.stale_generation.json")), { status: 409 },
    )));
    const api = createLessonStudioApi();
    await expect(api.prepare({ learnerId: "learner", taskOccurrenceId: "occurrence" })).rejects.toMatchObject({
      name: "LessonStudioApiError", code: "stale_generation", state: expect.objectContaining({ retryable: false }),
    });
    api.dispose();

    let finish!: (response: Response) => void;
    let requestSignal: AbortSignal | undefined;
    vi.stubGlobal("fetch", vi.fn((_url: string, init: RequestInit) => {
      requestSignal = init.signal as AbortSignal;
      return new Promise<Response>((resolve) => { finish = resolve; });
    }));
    const switched = createLessonStudioApi();
    const late = switched.checkWork(fixture("check.independent.request.json"));
    expect(requestSignal?.aborted).toBe(false);
    switched.dispose();
    expect(requestSignal?.aborted).toBe(true);
    finish(new Response(JSON.stringify(fixture("check.independent.response.json")), { status: 200 }));
    await expect(late).rejects.toMatchObject({ name: "AbortError" });
  });
});
