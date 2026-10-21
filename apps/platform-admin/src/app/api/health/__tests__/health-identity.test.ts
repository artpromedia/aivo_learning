import { afterEach, describe, expect, it } from "vitest";
import { releaseSha } from "@/lib/env";
import { GET } from "../route";

/** UX pack 2026-10-19 (Q01/Q17): admin health carries the exact build SHA. */
const saved = process.env.GIT_SHA;
afterEach(() => {
  if (saved === undefined) delete process.env.GIT_SHA;
  else process.env.GIT_SHA = saved;
});

describe("platform-admin health identity", () => {
  it("normalizes the build SHA; the Dockerfile default 'unknown' is null, never a match", () => {
    expect(releaseSha("04cd8e6f2dfb5291c75f00a80c9ad59fa45d6efe")).toBe("04cd8e6f2dfb5291c75f00a80c9ad59fa45d6efe");
    expect(releaseSha("unknown")).toBeNull();
    expect(releaseSha("")).toBeNull();
    expect(releaseSha(undefined)).toBeNull();
  });

  it("serves sha alongside the deployment marker", async () => {
    process.env.GIT_SHA = "abc123def456";
    const body = (await GET().json()) as Record<string, unknown>;
    expect(body).toMatchObject({ status: "ok", app: "platform-admin", sha: "abc123def456" });
    expect(typeof body.marker).toBe("string");
  });
});
