/**
 * Regression: the lesson-shell ChatDrawer sends the learner's actual question
 * as `context.message`. The turn route used to strip it (undeclared zod
 * field), so every tutor "reply" was a generic encouragement line that never
 * saw the question. These tests pin that the message now reaches the model
 * prompt and that message-less turns are unchanged.
 */
import { describe, it, expect, beforeAll, vi } from "vitest";

const generateMock = vi.fn(
  async (_opts: { system: string; prompt: string; maxTokens: number }) => ({
    text: "A quarter means one of four equal parts!",
    grounded: false,
    model: "hosted",
    // Central routing receipt (CC-06) — a CONTRACT-VALID hosted-fallback answer, exactly as
    // brain/llm.ts would return it: the opaque `hosted` family (never a vendor id) and NO
    // version hash (a hosted answer carries none). aiSvcClient.parseAttribution accepts this shape.
    attribution: {
      route: "hosted-fallback" as const,
      requestId: "req-mock",
      schemaVersion: "aivo.brain-generate.v1",
      receiptId: "66666666-6666-4666-8666-666666666666",
      modelFamily: "hosted",
      modelVersionHash: null,
      promptVersion: "web-brain/v1",
      fallbackClass: "self_hosted_unconfigured" as const,
      fallbackReasonHash: null,
      servingStage: null,
      cacheHit: false,
      tenantAuthorization: "verified-learner-scope" as const,
    },
  }),
);

vi.mock("../brain/llm", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../brain/llm")>();
  return {
    ...actual,
    hasModelAccess: () => true,
    generate: (opts: { system: string; prompt: string; maxTokens: number }) => generateMock(opts),
  };
});

import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import { takeTurn } from "../services/brain/turn";

const liamLearner: Actor = { id: "liam", role: "learner", tenantId: T };

describe("takeTurn — the learner's chat message reaches the tutor", () => {
  let db: Db;
  beforeAll(async () => {
    db = await createTestDb();
    await seed(db);
  });

  it("puts the question and step prompt into the model prompt and answers it", async () => {
    const d = await takeTurn(db, liamLearner, "liam", {
      tutorId: "nova",
      signal: "explain",
      context: { stepId: "s1", prompt: "What is 1/4 of 8?", message: "what does a quarter mean?" },
    });
    expect(generateMock).toHaveBeenCalled();
    const opts = generateMock.mock.calls.at(-1)![0];
    expect(opts.prompt).toContain("what does a quarter mean?");
    expect(opts.prompt).toContain("What is 1/4 of 8?");
    expect(opts.maxTokens).toBeGreaterThan(80); // question answers get room to actually answer
    expect(d.utterance).toContain("quarter");
  });

  it("message-less turns keep the encouragement-only prompt", async () => {
    generateMock.mockClear();
    await takeTurn(db, liamLearner, "liam", { tutorId: "nova", signal: "correct" });
    for (const call of generateMock.mock.calls) {
      expect(call[0].prompt).not.toContain("The learner just asked");
    }
  });
});
