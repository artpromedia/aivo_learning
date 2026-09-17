/**
 * R05 (2026-09-17 recheck): the Canvas adapter followed absolute pagination
 * URLs from the provider's Link header verbatim, attaching the same bearer
 * token — an off-origin Link target received the customer's credential, and
 * a looping chain paged forever.
 *
 * These cases pin the fix: same-origin enforcement before any credential is
 * attached (scheme included, so no https→http downgrade), verified manual
 * redirects, and bounded, cycle-checked pagination.
 */
import { describe, expect, it } from "vitest";
import { canvasInstructional } from "../instructional/canvas.js";
import { InstructionalError, type ConnectorContext } from "../instructional/contract.js";

const BASE = "https://district.instructure.com";

function jsonResponse(status: number, body: unknown, headers: Record<string, string> = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (k: string) => headers[k.toLowerCase()] ?? null },
    json: async () => body,
    text: async () => JSON.stringify(body),
  } as unknown as Response;
}

function ctxWith(
  handler: (url: string, init?: any) => Response | Promise<Response>,
): ConnectorContext & { calls: string[] } {
  const calls: string[] = [];
  return {
    tenantId: "t1",
    connectionId: "c1",
    credentials: { accessToken: "secret-token" },
    config: { canvasUrl: BASE },
    calls,
    fetchImpl: (async (url: string, init?: any) => {
      calls.push(String(url));
      return handler(String(url), init);
    }) as unknown as typeof fetch,
  } as any;
}

describe("Canvas outbound HTTP safety (R05)", () => {
  it("refuses an off-origin pagination cursor before any request is made", async () => {
    const ctx = ctxWith(() => jsonResponse(200, []));
    await expect(
      canvasInstructional.listCourses(ctx, "https://evil.example.com/api/v1/courses?page=2"),
    ).rejects.toThrow(/off-origin/);
    expect(ctx.calls).toHaveLength(0);
  });

  it("refuses an https→http downgrade of the SAME host", async () => {
    const ctx = ctxWith(() => jsonResponse(200, []));
    await expect(
      canvasInstructional.listCourses(ctx, "http://district.instructure.com/api/v1/courses?page=2"),
    ).rejects.toThrow(/off-origin/);
    expect(ctx.calls).toHaveLength(0);
  });

  it("follows a same-origin absolute Link cursor with the bearer attached", async () => {
    const ctx = ctxWith((url, init) => {
      expect(init?.headers?.authorization).toBe("Bearer secret-token");
      return jsonResponse(200, [{ id: 1, name: "Algebra", workflow_state: "available" }]);
    });
    const page = await canvasInstructional.listCourses(ctx, `${BASE}/api/v1/courses?page=2`);
    expect(page.courses).toHaveLength(1);
    expect(ctx.calls).toEqual([`${BASE}/api/v1/courses?page=2`]);
  });

  it("refuses to follow a redirect off the configured origin", async () => {
    const ctx = ctxWith(() =>
      jsonResponse(302, null, { location: "https://evil.example.com/api/v1/courses" }),
    );
    await expect(canvasInstructional.listCourses(ctx)).rejects.toThrow(/off-origin/);
    // The first (same-origin) request happened; the off-origin hop did not.
    expect(ctx.calls).toHaveLength(1);
  });

  it("follows a verified same-origin redirect", async () => {
    const ctx = ctxWith((url) => {
      if (url.includes("enrollment_state")) {
        return jsonResponse(302, null, { location: `${BASE}/api/v1/courses-v2` });
      }
      return jsonResponse(200, [{ id: 2, name: "Biology", workflow_state: "available" }]);
    });
    const page = await canvasInstructional.listCourses(ctx);
    expect(page.courses).toHaveLength(1);
    expect(ctx.calls).toHaveLength(2);
    expect(ctx.calls[1]).toBe(`${BASE}/api/v1/courses-v2`);
  });

  it("detects a pagination cycle instead of paging forever", async () => {
    const loopUrl = `${BASE}/api/v1/courses/31/assignments?page=looped`;
    const ctx = ctxWith((url) => {
      if (url.includes("/modules")) return jsonResponse(200, []);
      if (url.includes("/assignments")) {
        // Every assignments page points at the same next URL — a cycle.
        return jsonResponse(200, [], { link: `<${loopUrl}>; rel="next"` });
      }
      return jsonResponse(200, []);
    });
    await expect(canvasInstructional.pullCourseDelta(ctx, "31")).rejects.toThrow(
      /pagination cycle/,
    );
  });

  it("propagates typed provider errors unchanged (401 → REAUTH_REQUIRED)", async () => {
    const ctx = ctxWith(() => jsonResponse(401, { errors: [] }));
    await expect(canvasInstructional.listCourses(ctx)).rejects.toSatisfy(
      (err: unknown) => err instanceof InstructionalError && err.code === "REAUTH_REQUIRED",
    );
  });
});
