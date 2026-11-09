/**
 * GEN-ED Curriculum Alignment — cross-service wiring + security (web BFF →
 * identity-svc affiliation / family-svc requests+workspace / brain-svc
 * resolver).
 *
 * The deep lifecycle journeys (resolve → confirm → request → upload → review
 * → publish → resolver serves the published assignment) are exercised at the
 * API layer against real Postgres in the service suites:
 *   services/brain-svc/tests/test_curriculum_assignment_tiers.py (resolver
 *   truth conditions), services/family-svc curriculum route tests,
 *   services/identity-svc affiliation tests, learning/tutor/assessment
 *   provenance tests. This browser-stack spec asserts the cross-service
 *   contract: the endpoints are reachable ONLY through authenticated BFF
 *   paths, never publicly, and return canonical shapes when the stack is
 *   configured — with honest degraded states (503 SERVICE_UNCONFIGURED)
 *   accepted when a backing service isn't part of this run.
 */
import { test, expect } from "@playwright/test";
import { authHeaders } from "../utils/session";

const LEARNER = "liam";
const HUB = `/api/bff/family/api/family/learners/${LEARNER}/curriculum`;
const REQUESTS = `/api/bff/family/api/learners/${LEARNER}/curriculum-requests`;
const TEACHER_INBOX = `/api/bff/family/api/teacher/curriculum-requests`;
const TEACHER_DOCS = `/api/bff/family/api/teacher/curriculum/documents`;
const RESOLVE = `/api/bff/identity/api/curriculum/affiliations/resolve`;
const AFFILIATION = `/api/bff/identity/api/users/learners/${LEARNER}/affiliation`;
const CONTEXT = `/api/bff/brain/api/brain/${LEARNER}/curriculum-context?subject=math`;

// When a backing service isn't configured for this hermetic run the BFF
// short-circuits before any backend call — a degraded state that leaks
// nothing. 401/403 prove the backend's own authn. 400/404/422 prove the
// request reached a live handler that rejected it for domain reasons.
const DENIED = [401, 403, 502, 503];

test.describe("Curriculum alignment — security invariants", () => {
  test("parent curriculum hub is never publicly accessible", async ({ request }) => {
    const res = await request.get(HUB);
    expect(res.status()).not.toBe(200);
    expect(DENIED).toContain(res.status());
  });

  test("curriculum requests are never publicly accessible", async ({ request }) => {
    const res = await request.get(REQUESTS);
    expect(res.status()).not.toBe(200);
    expect(DENIED).toContain(res.status());
  });

  test("teacher inbox is never publicly accessible", async ({ request }) => {
    const res = await request.get(TEACHER_INBOX);
    expect(res.status()).not.toBe(200);
    expect(DENIED).toContain(res.status());
  });

  test("teacher document upload is never publicly accessible", async ({ request }) => {
    const res = await request.post(TEACHER_DOCS, {
      data: { filename: "syllabus.txt", contentBase64: "aGVsbG8=", contentType: "text/plain" },
    });
    expect(res.status()).not.toBe(200);
    expect(res.status()).not.toBe(201);
    expect(DENIED).toContain(res.status());
  });

  test("resolver context is never publicly accessible", async ({ request }) => {
    const res = await request.get(CONTEXT);
    expect(res.status()).not.toBe(200);
    expect(DENIED).toContain(res.status());
  });

  test("affiliation confirmation is never publicly accessible", async ({ request }) => {
    const res = await request.patch(AFFILIATION, {
      data: { schoolingMode: "in_school", confirmed: true },
    });
    expect(res.status()).not.toBe(200);
    expect(DENIED).toContain(res.status());
  });

  test("a learner role cannot confirm affiliation or read the teacher inbox", async ({
    request,
  }) => {
    const patch = await request.patch(AFFILIATION, {
      headers: authHeaders("learner"),
      data: { schoolingMode: "homeschool", confirmed: true },
    });
    expect(patch.status()).not.toBe(200);
    const inbox = await request.get(TEACHER_INBOX, { headers: authHeaders("learner") });
    expect(inbox.status()).not.toBe(200);
  });

  test("a parent cannot read the teacher inbox", async ({ request }) => {
    const res = await request.get(TEACHER_INBOX, { headers: authHeaders("parent") });
    expect(res.status()).not.toBe(200);
  });
});

test.describe("Curriculum alignment — canonical contracts (when configured)", () => {
  test("affiliation resolve returns confidence-ranked candidates and never auto-confirms", async ({
    request,
  }) => {
    const res = await request.post(RESOLVE, {
      headers: authHeaders("parent"),
      data: { country: "US", postalCode: "55433" },
    });
    // 200 → identity-svc wired: validate the canonical resolution contract.
    // 429 → rate-limited (still a live handler). 502/503 → not configured.
    expect([200, 429, 502, 503]).toContain(res.status());
    if (res.status() === 200) {
      const body = await res.json();
      // The core honesty invariant: resolution NEVER claims a connection —
      // confirmation is always required, whatever the candidate count.
      expect(body.requiresConfirmation).toBe(true);
      expect(Array.isArray(body.candidates)).toBe(true);
      expect(body.frameworkFallback).toBeTruthy();
      for (const c of body.candidates) {
        expect(c).toHaveProperty("districtId");
        expect(c).toHaveProperty("confidence");
        expect(c).toHaveProperty("evidence");
        expect(c.source).toBe("nces_database");
      }
    }
  });

  test("affiliation resolve validates location inputs", async ({ request }) => {
    const res = await request.post(RESOLVE, {
      headers: authHeaders("parent"),
      data: { country: "US" },
    });
    // Live handler → 400 postal_code_or_city_required; unconfigured → 502/503.
    expect([400, 429, 502, 503]).toContain(res.status());
  });

  test("parent hub returns the 10-state truth model shape", async ({ request }) => {
    const res = await request.get(HUB, { headers: authHeaders("parent") });
    expect([200, 403, 404, 502, 503]).toContain(res.status());
    if (res.status() === 200) {
      const body = await res.json();
      expect(body).toHaveProperty("affiliation");
      expect(Array.isArray(body.subjects)).toBe(true);
      const STATES = new Set([
        "DISTRICT_CONNECTED",
        "CLASSROOM_CONNECTED",
        "STANDARDS_ALIGNED",
        "TEACHER_REQUESTED",
        "TEACHER_WORKING",
        "NEEDS_REVIEW",
        "SCHEDULED",
        "STALE_OR_EXPIRED",
        "NO_MATCH",
        "FALLBACK",
      ]);
      for (const row of body.subjects) {
        expect(STATES.has(row.state), `state ${row.state}`).toBe(true);
        // Connected claims require a published backing — the truth condition.
        // On a BX08 skill-graph break day the row keeps the class's live
        // assignment label while the preview pins no version, so the source
        // reads standards_catalogue there.
        if (row.state === "DISTRICT_CONNECTED" || row.state === "CLASSROOM_CONNECTED") {
          const breakPreview =
            ["holiday_prep", "summer_bridge"].includes(row.deliveryMode) && row.source?.versionId === null;
          expect(
            breakPreview ? ["published", "standards_catalogue"] : ["published", "legacy_active_upload"],
          ).toContain(row.source?.status);
        }
      }
    }
  });

  test("curriculum request creation rejects an empty subject", async ({ request }) => {
    const res = await request.post(REQUESTS, {
      headers: authHeaders("parent"),
      data: { teacherEmail: "teacher@example.com" },
    });
    // Live handler → 400 subject required. 403 → seeded parent doesn't own
    // this learner in the contract DB. 502/503 → unconfigured.
    expect([400, 403, 429, 502, 503]).toContain(res.status());
    expect(res.status()).not.toBe(200);
    expect(res.status()).not.toBe(201);
  });

  test("teacher upload rejects an unsupported file type", async ({ request }) => {
    const res = await request.post(TEACHER_DOCS, {
      headers: authHeaders("teacher"),
      data: {
        filename: "malware.exe",
        contentType: "application/x-msdownload",
        contentBase64: Buffer.from("MZ....").toString("base64"),
      },
    });
    // Live handler → 422 unsupported_type; never a success.
    expect([403, 422, 502, 503]).toContain(res.status());
    if (res.status() === 422) {
      const body = await res.json();
      expect(body.code).toBe("unsupported_type");
    }
  });

  test("resolver context carries the provenance contract for a signed-in parent", async ({
    request,
  }) => {
    const res = await request.get(CONTEXT, { headers: authHeaders("parent") });
    expect([200, 401, 403, 404, 502, 503]).toContain(res.status());
    if (res.status() === 200) {
      const body = await res.json();
      expect(body).toHaveProperty("curriculumSource");
      expect(body).toHaveProperty("sourceStatus");
      expect(body).toHaveProperty("fallbackUsed");
      expect(body).toHaveProperty("provenance");
      expect(body.provenance).toHaveProperty("objectiveIds");
      // Never a connected claim without a published backing.
      if (body.sourceStatus === "published") {
        expect(body.curriculumVersionId).toBeTruthy();
      } else {
        expect(body.curriculumVersionId ?? null).toBeNull();
      }
    }
  });
});
