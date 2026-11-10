import { describe, expect, it } from "vitest";
import { jobStatusOf } from "../job-status";

describe("jobStatusOf reads admin-svc job rows", () => {
  it("uses the freshness report and lastStatus, not String(object)", () => {
    expect(jobStatusOf({ jobName: "a", lastStatus: "ok", freshness: { status: "fresh", failed: false } })).toBe("ok");
    expect(jobStatusOf({ jobName: "b", lastStatus: "failed", freshness: { status: "fresh", failed: true } })).toBe("failed");
    expect(jobStatusOf({ jobName: "c", lastStatus: null, freshness: { status: "stale", failed: true } })).toBe("failed");
    expect(jobStatusOf({ status: "requested" })).toBe("requested");
  });
});
