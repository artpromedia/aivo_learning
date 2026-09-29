/**
 * GATED live integration test against a real Canvas sandbox instance.
 *
 * Runs ONLY when explicit CI secrets are present:
 *   CANVAS_SANDBOX_URL        https origin of the sandbox instance
 *   CANVAS_SANDBOX_TOKEN      API access token (admin/teacher on the course)
 *   CANVAS_SANDBOX_COURSE_ID  (optional) course to pull a delta for; when
 *                             unset the first listed course is used
 *
 * Without the secrets every case is skipped — never failed. STRICTLY
 * READ-ONLY: nothing is written to the sandbox.
 */
import { describe, expect, it } from "vitest";
import { canvasInstructional } from "../instructional/canvas.js";
import type { ConnectorContext } from "../instructional/contract.js";

const URL_ = process.env.CANVAS_SANDBOX_URL;
const TOKEN = process.env.CANVAS_SANDBOX_TOKEN;
const COURSE = process.env.CANVAS_SANDBOX_COURSE_ID;

const liveCtx = (): ConnectorContext => ({
  tenantId: "sandbox",
  connectionId: "sandbox",
  credentials: { apiToken: TOKEN! },
  config: { canvasUrl: URL_! },
});

describe.skipIf(!URL_ || !TOKEN)("Canvas live sandbox (gated)", () => {
  it("probes the live API successfully", async () => {
    const probe = await canvasInstructional.probe(liveCtx());
    expect(probe.ok).toBe(true);
  }, 30_000);

  it("lists real courses in canonical shape, with sanitized syllabus text", async () => {
    const page = await canvasInstructional.listCourses(liveCtx());
    expect(Array.isArray(page.courses)).toBe(true);
    for (const course of page.courses) {
      expect(course.externalId.length).toBeGreaterThan(0);
      expect(typeof course.name).toBe("string");
      const syllabus = (course.metadata as { syllabusText?: unknown } | undefined)?.syllabusText;
      if (syllabus !== undefined) {
        expect(typeof syllabus).toBe("string");
        expect(String(syllabus)).not.toMatch(/<[a-z][^>]*>/i);
      }
      if (course.alternateUrl) expect(course.alternateUrl.startsWith(new URL(URL_!).origin)).toBe(true);
    }
  }, 60_000);

  it("pulls a complete course delta with sanitized fields", async () => {
    const ctx = liveCtx();
    const courseId = COURSE ?? (await canvasInstructional.listCourses(ctx)).courses[0]?.externalId;
    if (!courseId) return; // Empty sandbox: nothing to assert, honestly.
    const delta = await canvasInstructional.pullCourseDelta(ctx, courseId);
    expect(delta.complete).toBe(true);
    for (const item of delta.classwork) {
      expect(item.title.length).toBeGreaterThan(0);
      expect(item.description ?? "").not.toMatch(/<[a-z][^>]*>/i);
    }
  }, 120_000);
});
