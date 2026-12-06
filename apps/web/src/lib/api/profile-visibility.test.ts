/**
 * Wire-level contract tests for `requestExpandedExplanation` (POST) and
 * `getExpandedExplanation` (GET) against learning-svc's actual `{ expanded }`
 * JSON envelope (`services/learning-svc/src/routes/lesson-shell-explanations.ts`).
 */
import { describe, it, expect, afterEach, vi } from "vitest";
import type { ExpandedExplainerDescriptor } from "@aivo/lesson-media";
import { getExpandedExplanation, requestExpandedExplanation } from "./profile-visibility";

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
