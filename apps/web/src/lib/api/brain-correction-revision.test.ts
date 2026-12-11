import { afterEach, expect, it, vi } from "vitest";
import { submitBrainProfileCorrection } from "./brain-corrections";

afterEach(() => vi.unstubAllGlobals());

const input = {
  fieldPath: "supports", correctedValue: "quiet breaks",
  brainProfileId: "profile", profileRevision: 4,
};
const receipt = {
  ...input, id: "correction", learnerId: "learner", status: "under_review", submittedByYou: true,
};

it("sends the profile and revision the guardian reviewed", async () => {
  const post = vi.fn(async (_url: unknown, _init?: RequestInit) =>
    Response.json({ correction: receipt }, { status: 201 }));
  vi.stubGlobal("fetch", post);
  expect((await submitBrainProfileCorrection("learner", input)).status).toBe("success");
  expect(JSON.parse(String(post.mock.calls[0][1]?.body))).toEqual(input);
});

it.each([
  null, { ...receipt, id: "" }, { ...receipt, learnerId: "other" },
  { ...receipt, fieldPath: "tutorPersona" }, { ...receipt, profileRevision: 5 },
])("does not confirm a missing or mismatched receipt %j", async (correction) => {
  vi.stubGlobal("fetch", async () => Response.json({ correction }, { status: 201 }));
  const result = await submitBrainProfileCorrection("learner", input);
  expect(result.status).toBe("error");
  expect(result.data).toBeUndefined();
});
