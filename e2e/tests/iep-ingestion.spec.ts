import { test, expect } from "@playwright/test";
import { authHeaders, expectOk, LEARNER_ID } from "../utils/session";

/**
 * IEP document ingestion (S1). iep:write (teacher/therapist/admin; NOT learner). Uploads IEP text
 * and asserts the extraction returns a review-ready ingestion with candidate items.
 */
const IEP_TEXT = [
  "Present Levels: Liam decodes CVC words with 70% accuracy across 8 probes.",
  "Annual Goal: By May 2026, given a grade-2 passage, Liam will read multisyllabic words",
  "with 80% accuracy across 3 consecutive probes as measured by CBM oral reading.",
  "Accommodations: extended time (1.5x), text-to-speech for non-reading content.",
].join("\n");

test("POST /api/iep/ingestion as teacher → 200 review-ready with items", async ({ request }) => {
  const res = await request.post("/api/iep/ingestion", {
    headers: authHeaders("teacher"),
    data: { learnerId: LEARNER_ID, fileName: "liam-iep-2026.txt", text: IEP_TEXT },
  });
  const data = await expectOk<{ id: string; status: string; items: unknown[] }>(res);
  expect(typeof data.id).toBe("string");
  expect(data.status).toBe("review");
  expect(Array.isArray(data.items)).toBe(true);
  expect(data.items.length).toBeGreaterThan(0);
});

test("POST /api/iep/ingestion as learner → 403 (no iep:write)", async ({ request }) => {
  const res = await request.post("/api/iep/ingestion", {
    headers: authHeaders("learner"),
    data: { learnerId: LEARNER_ID, fileName: "x.txt", text: "hello" },
  });
  expect(res.status()).toBe(403);
});

test("POST /api/iep/ingestion without session → 401", async ({ request }) => {
  const res = await request.post("/api/iep/ingestion", {
    data: { learnerId: LEARNER_ID, fileName: "x.txt", text: "hello" },
  });
  expect(res.status()).toBe(401);
});
