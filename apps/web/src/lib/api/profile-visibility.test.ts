/**
 * Wire-level contract tests for `requestExpandedExplanation` (POST) and
 * `getExpandedExplanation` (GET) against learning-svc's actual `{ expanded }`
 * JSON envelope (`services/learning-svc/src/routes/lesson-shell-explanations.ts`).
 */
import { describe, it, expect, afterEach, vi } from "vitest";
import type { ExpandedExplainerDescriptor } from "@aivo/lesson-media";
import { getExpandedExplanation, reconcileLessonSupports, requestExpandedExplanation } from "./profile-visibility";

const READY_DESCRIPTOR: ExpandedExplainerDescriptor = {
  schemaVersion: "lesson-explainer-expanded/1",
  format: "expanded",
  purpose: "preview",
  status: "ready",
  explainerId: "exp-1",
  lessonTemplateId: "tpl-1",
  lessonVersion: 1,
  contentHash: "sha256:abc",
  durationSec: 220,
  language: "en",
  render: { status: "ready", pending: false, narration: "synthetic_voice" },
  playbackMode: "encoded_video",
  media: [
    {
      kind: "mp4",
      renditionId: "11111111-1111-4111-8111-111111111111",
      endpoint: "/api/learning/lesson-shell/sess-1/explainer/media/11111111-1111-4111-8111-111111111111",
      durationMs: 220_000,
    },
  ],
  canSkip: true,
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("profile-visibility expanded explanation wire unwrapping (P1)", () => {
  it("unwraps POST { expanded: descriptor } so ready video renditions reach web and mobile", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ expanded: READY_DESCRIPTOR }), {
            status: 200,
            headers: { "content-type": "application/json" },
          }),
      ),
    );

    const res = await requestExpandedExplanation("sess-1", { purpose: "preview" });
    expect(res.status).toBe("success");
    expect(res.data).toBeDefined();
    if (res.data) {
      expect(res.data.status).toBe("ready");
      expect(res.data.render?.status).toBe("ready");
      expect(res.data.media?.[0]?.renditionId).toBe("11111111-1111-4111-8111-111111111111");
    }
  });

  it("unwraps GET { expanded: descriptor } during pending-render polling", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ expanded: READY_DESCRIPTOR }), {
            status: 200,
            headers: { "content-type": "application/json" },
          }),
      ),
    );

    const res = await getExpandedExplanation("sess-1", { purpose: "preview" });
    expect(res.status).toBe("success");
    expect(res.data).toBeDefined();
    if (res.data) {
      expect(res.data.status).toBe("ready");
      expect(res.data.explainerId).toBe("exp-1");
    }
  });

  it("preserves the server reason when POST returns { expanded: null, reason }", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ expanded: null, reason: "feature_off" }), {
            status: 200,
            headers: { "content-type": "application/json" },
          }),
      ),
    );

    const res = await requestExpandedExplanation("sess-1", { purpose: "preview" });
    expect(res.status).toBe("success");
    expect(res.data).toBeDefined();
    if (res.data) {
      expect(res.data.status).toBe("unavailable");
      expect(res.data.reasonCode).toBe("feature_off");
      expect(res.data.purpose).toBe("preview");
      expect(res.data.format).toBe("expanded");
    }
  });

  it("handles GET { expanded: null } (never requested) with reasonCode 'not_requested'", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ expanded: null }), {
            status: 200,
            headers: { "content-type": "application/json" },
          }),
      ),
    );

    const res = await getExpandedExplanation("sess-1", { purpose: "reteach", focusStepId: "step-2" });
    expect(res.status).toBe("success");
    expect(res.data).toBeDefined();
    if (res.data) {
      expect(res.data.status).toBe("unavailable");
      expect(res.data.reasonCode).toBe("not_requested");
      expect(res.data.purpose).toBe("reteach");
      expect(res.data.format).toBe("targeted");
    }
  });
});

describe("lesson support reconciliation", () => {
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

  it("preserves B6.7 first_then and visual_timer support capabilities on reconcile", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(Response.json({ profileStatus: "approved" }));
    vi.stubGlobal("fetch", fetch);

    await reconcileLessonSupports("session-b67", {
      clientCapabilities: {
        tts: true,
        captions: true,
        evidence_form: true,
        first_then: true,
        visual_timer: true,
      },
    });

    expect(JSON.parse(String(fetch.mock.calls[0]![1]?.body))).toEqual({
      clientCapabilities: {
        tts: true,
        captions: true,
        first_then: true,
        visual_timer: true,
      },
    });
  });

  it("preserves D7 learner_experience_v2 and supported_activity_contract on reconcile", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(Response.json({ profileStatus: "approved" }));
    vi.stubGlobal("fetch", fetch);

    await reconcileLessonSupports("session-d7", {
      clientCapabilities: {
        tts: true,
        evidence_form: true,
        first_then: true,
        visual_timer: true,
        learner_experience_v2: true,
        supported_activity_contract: "v2",
      } as Record<string, boolean | string>,
    });

    expect(JSON.parse(String(fetch.mock.calls[0]![1]?.body))).toEqual({
      clientCapabilities: {
        tts: true,
        first_then: true,
        visual_timer: true,
        learner_experience_v2: true,
        supported_activity_contract: "v2",
      },
    });
  });
});


