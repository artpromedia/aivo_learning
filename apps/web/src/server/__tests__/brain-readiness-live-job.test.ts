/** J4: readiness shows the live brain-svc build state, not only approval. */
import { describe, it, expect } from "vitest";
import { cloneStatusFor } from "../services/brain/readiness";

describe("cloneStatusFor", () => {
  it("shows a running build before any brain row exists", () => {
    expect(cloneStatusFor(null, "queued")).toBe("queued");
    expect(cloneStatusFor(null, "generating_profile")).toBe("generating_profile");
  });
  it("a failed build reads as failed, never ready to build", () => {
    expect(cloneStatusFor(null, "failed")).toBe("failed");
    expect(cloneStatusFor("pending_parent_review", "failed")).toBe("failed");
  });
  it("an approved brain stays approved unless a rebuild is running", () => {
    expect(cloneStatusFor("approved", "failed")).toBe("approved");
    expect(cloneStatusFor("approved", "superseded")).toBe("approved");
    expect(cloneStatusFor("approved", "queued")).toBe("queued");
  });
  it("falls back to approval state when brain-svc is unavailable", () => {
    expect(cloneStatusFor("pending_parent_review", null)).toBe("review_required");
    expect(cloneStatusFor("amended", undefined)).toBe("amended");
    expect(cloneStatusFor(null, null)).toBeUndefined();
    expect(cloneStatusFor(null, "not_a_status")).toBeUndefined();
  });
  it("waiting on inputs is shown when no brain exists yet", () => {
    expect(cloneStatusFor(null, "awaiting_required_inputs")).toBe("awaiting_required_inputs");
  });
});
