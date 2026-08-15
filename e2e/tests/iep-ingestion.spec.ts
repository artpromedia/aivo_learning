import { test, expect } from "@playwright/test";
import { authHeaders, LEARNER_ID } from "../utils/session";

/**
 * IEP document ingestion (S1, WS7 contract). The intake is canonical on
 * assessment-svc, reached through the BFF at
 * POST /api/bff/assessment/api/iep/documents as REAL multipart (the legacy
 * base64-in-JSON route /api/iep/ingestion is GONE — pinned below). Review
 * happens on /api/bff/assessment/api/iep/ingestions/*; finalize stays a web
 * route (/api/iep/ingestion/:id/finalize) because the draft tables are
 * web-local — its 401/403 gating is asserted here unconditionally.
 *
 * The default e2e stack boots ONLY apps/web (no assessment-svc), where the
 * BFF answers 503 SERVICE_UNCONFIGURED before auth runs — so the
 * through-service assertions self-skip on that stack and run wherever
 * ASSESSMENT_SVC_URL is configured (e.g. the baseline-stack launcher). The
 * skip is explicit, never a fake green.
 */
const IEP_TEXT = [
  "Present Levels: Liam decodes CVC words with 70% accuracy across 8 probes.",
  "Annual Goal: By May 2026, given a grade-2 passage, Liam will read multisyllabic words",
  "with 80% accuracy across 3 consecutive probes as measured by CBM oral reading.",
  "Accommodations: extended time (1.5x), text-to-speech for non-reading content.",
].join("\n");

const UPLOAD_PATH = "/api/bff/assessment/api/iep/documents";

function uploadForm(text: string) {
  return {
    learnerId: LEARNER_ID,
    fileName: "liam-iep-2026.txt",
    retentionMode: "transient_delete",
    text,
  };
}

async function assessmentConfigured(request: import("@playwright/test").APIRequestContext): Promise<boolean> {
  const res = await request.post(UPLOAD_PATH, { multipart: uploadForm("probe") });
  if (res.status() !== 503) return true;
  const body = (await res.json().catch(() => null)) as { error?: { code?: string } } | null;
  return body?.error?.code !== "SERVICE_UNCONFIGURED";
}

test("legacy base64-in-JSON ingestion route is GONE (no /api/iep/ingestion intake)", async ({ request }) => {
  const res = await request.post("/api/iep/ingestion", {
    headers: authHeaders("teacher"),
    data: { learnerId: LEARNER_ID, fileName: "liam-iep-2026.txt", text: IEP_TEXT, fileBase64: "aGVsbG8=" },
  });
  // The route file no longer exists — Next answers 404/405, never 200.
  expect([404, 405]).toContain(res.status());
});

test("web finalize route without session → 401", async ({ request }) => {
  const res = await request.post("/api/iep/ingestion/00000000-0000-4000-8000-000000000001/finalize", { data: {} });
  expect(res.status()).toBe(401);
});

test("web finalize route as learner → 403 (no iep:write)", async ({ request }) => {
  const res = await request.post("/api/iep/ingestion/00000000-0000-4000-8000-000000000001/finalize", {
    headers: authHeaders("learner"),
    data: {},
  });
  expect(res.status()).toBe(403);
});

test("multipart upload as teacher → review-ready ingestion (via assessment-svc)", async ({ request }) => {
  test.skip(!(await assessmentConfigured(request)), "ASSESSMENT_SVC_URL not configured in this stack");
  const res = await request.post(UPLOAD_PATH, {
    headers: authHeaders("teacher"),
    multipart: uploadForm(IEP_TEXT),
  });
  expect(res.ok()).toBe(true);
  const data = (await res.json()) as {
    document: { id: string; scanStatus: string; extractionStatus: string };
    ingestion: { id: string; status: string; items: unknown[] } | null;
  };
  expect(typeof data.document.id).toBe("string");
  expect(data.ingestion).toBeTruthy();
  expect(data.ingestion!.status).toBe("review");
  expect(Array.isArray(data.ingestion!.items)).toBe(true);
  expect(data.ingestion!.items.length).toBeGreaterThan(0);
});

test("multipart upload as learner → 403 (uploads are parent/staff actions)", async ({ request }) => {
  test.skip(!(await assessmentConfigured(request)), "ASSESSMENT_SVC_URL not configured in this stack");
  const res = await request.post(UPLOAD_PATH, {
    headers: authHeaders("learner"),
    multipart: uploadForm("hello"),
  });
  expect(res.status()).toBe(403);
});

test("multipart upload without session → 401", async ({ request }) => {
  test.skip(!(await assessmentConfigured(request)), "ASSESSMENT_SVC_URL not configured in this stack");
  const res = await request.post(UPLOAD_PATH, { multipart: uploadForm("hello") });
  expect(res.status()).toBe(401);
});
