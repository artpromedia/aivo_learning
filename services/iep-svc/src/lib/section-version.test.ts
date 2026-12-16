import { describe, it, expect } from "vitest";
import type { FastifyRequest } from "fastify";
import { checkSectionExpectedVersion } from "./section-version.js";

function fakeReq(body: unknown, ifMatch?: string): FastifyRequest {
  return {
    body,
    headers: ifMatch !== undefined ? { "if-match": ifMatch } : {},
  } as unknown as FastifyRequest;
}

describe("D15 B1.B1 (IA-13): optimistic version check on IEP section edits", () => {
  const row = {
    updatedAt: new Date("2026-12-15T18:30:00.000Z"),
    updatedBy: "user-staff-1",
  };
  const contentHash = "sha256:abc123";

  it("allows backward-compatible writes when expectedVersion and If-Match are omitted", () => {
    expect(checkSectionExpectedVersion(fakeReq({ narrative: "updated" }), row, contentHash)).toBeNull();
  });

  it("accepts matching ISO string, epoch ms, If-Match header, or contentHash", () => {
    expect(checkSectionExpectedVersion(fakeReq({ expectedVersion: "2026-12-15T18:30:00.000Z" }), row, contentHash)).toBeNull();
    expect(checkSectionExpectedVersion(fakeReq({ expectedVersion: row.updatedAt.getTime() }), row, contentHash)).toBeNull();
    expect(checkSectionExpectedVersion(fakeReq({}, '"2026-12-15T18:30:00.000Z"'), row, contentHash)).toBeNull();
    expect(checkSectionExpectedVersion(fakeReq({ expectedVersion: contentHash }), row, contentHash)).toBeNull();
  });

  it("refuses a stale second save with 409 STALE_VERSION payload carrying currentVersion, updatedBy, updatedAt", () => {
    const stale = checkSectionExpectedVersion(
      fakeReq({ expectedVersion: "2026-12-15T18:00:00.000Z", narrative: "stale edit" }),
      row,
      contentHash,
    );
    expect(stale).toEqual({
      code: "STALE_VERSION",
      error: "This IEP section changed since it was loaded. Reload the latest version before saving.",
      currentVersion: "2026-12-15T18:30:00.000Z",
      updatedBy: "user-staff-1",
      updatedAt: "2026-12-15T18:30:00.000Z",
    });
  });

  it("refuses a stale If-Match header with STALE_VERSION", () => {
    const stale = checkSectionExpectedVersion(fakeReq({}, 'W/"2026-12-15T17:00:00.000Z"'), row, contentHash);
    expect(stale?.code).toBe("STALE_VERSION");
    expect(stale?.currentVersion).toBe("2026-12-15T18:30:00.000Z");
  });
});
