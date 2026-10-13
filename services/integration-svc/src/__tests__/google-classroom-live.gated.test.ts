/**
 * GATED live integration test against a real Google Classroom sandbox.
 *
 * Runs ONLY when explicit CI secrets are present:
 *   GC_SANDBOX_ACCESS_TOKEN   a live OAuth access token whose grant covers
 *                             classroom.courses.readonly (+ coursework/
 *                             materials read scopes for the delta leg)
 *   GC_SANDBOX_COURSE_ID      course populated with classwork/materials
 *
 * Without the secrets every case is skipped — never failed — so the suite
 * stays hermetic everywhere else. STRICTLY READ-ONLY: no registrations are
 * created, nothing is written to the sandbox.
 */
import { describe, expect, it } from "vitest";
import { googleClassroomInstructional } from "../instructional/google-classroom.js";
import type { ConnectorContext } from "../instructional/contract.js";

const TOKEN = process.env.GC_SANDBOX_ACCESS_TOKEN;
const COURSE = process.env.GC_SANDBOX_COURSE_ID;
const REQUIRED = process.env.AIVO_REQUIRE_LIVE_CLASSROOM === "true";
if (REQUIRED && (!TOKEN || !COURSE)) throw new Error("Live Classroom evidence requires token and populated course identity");

const liveCtx = (): ConnectorContext => ({
  tenantId: "sandbox",
  connectionId: "sandbox",
  credentials: { accessToken: TOKEN! },
  config: {},
});

describe.skipIf(!TOKEN)("Google Classroom live sandbox (gated)", () => {
  it("probes the live API successfully", async () => {
    const probe = await googleClassroomInstructional.probe(liveCtx());
    expect(probe.ok).toBe(true);
  }, 30_000);

  it("lists real courses in canonical shape", async () => {
    const page = await googleClassroomInstructional.listCourses(liveCtx());
    expect(Array.isArray(page.courses)).toBe(true);
    expect(page.courses.length).toBeGreaterThan(0);
    for (const course of page.courses) {
      expect(typeof course.externalId).toBe("string");
      expect(course.externalId.length).toBeGreaterThan(0);
      expect(typeof course.name).toBe("string");
      expect(["ACTIVE", "ARCHIVED", "PROVISIONED", "DECLINED", "SUSPENDED", "UNKNOWN"]).toContain(course.state);
      if (course.alternateUrl) expect(course.alternateUrl).toMatch(/^https:\/\//);
    }
  }, 60_000);

  it("pulls a complete course delta with sanitized fields and source links", async () => {
    const ctx = liveCtx();
    const courseId = COURSE ?? (await googleClassroomInstructional.listCourses(ctx)).courses[0]?.externalId;
    expect(courseId, "A populated sandbox course is required for live sync evidence").toBeTruthy();
    if (!courseId) throw new Error("Sandbox has no course to synchronize");
    const delta = await googleClassroomInstructional.pullCourseDelta(ctx, courseId);
    expect(delta.complete).toBe(true);
    expect(delta.classwork.length, "An empty delta is not classwork synchronization evidence").toBeGreaterThan(0);
    for (const item of delta.classwork) {
      expect(item.title.length).toBeGreaterThan(0);
      expect(item.description ?? "").not.toMatch(/<[a-z][^>]*>/i); // sanitized
      for (const att of item.attachments) {
        if (att.accessState === "ACCESS_RESTRICTED") {
          expect(att.title).toBeUndefined(); // withheld Drive titles never leak
        }
      }
    }
  }, 120_000);
});
