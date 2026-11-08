import { describe, it, expect, vi } from "vitest";
import { resolveRequestConfirmation } from "../request-confirmation";
import type { SupportRequestRecord } from "../support";

const record = { requestId: "HC-1", attachments: [{ id: "a1", name: "shot.png", size: 10, scanStatus: "clean" }] } as unknown as SupportRequestRecord;

describe("contact success confirmation", () => {
  it("confirms only a persisted request owned by this browser", async () => {
    const lookup = vi.fn(async () => record);
    expect(await resolveRequestConfirmation("HC-1", { rid: "HC-1" }, lookup)).toEqual({ kind: "verified", requestId: "HC-1", attachments: record.attachments });
  });
  it("direct visit, expired/absent cookie and another owner's id never look up or confirm", async () => {
    const lookup = vi.fn(async () => record);
    expect((await resolveRequestConfirmation(undefined, { rid: "HC-1" }, lookup)).kind).toBe("missing");
    expect((await resolveRequestConfirmation("HC-1", null, lookup)).kind).toBe("unverified");
    expect((await resolveRequestConfirmation("HC-2", { rid: "HC-1" }, lookup)).kind).toBe("unverified");
    expect(lookup).not.toHaveBeenCalled();
  });
  it("unknown and failed lookups are non-success states", async () => {
    expect((await resolveRequestConfirmation("HC-1", { rid: "HC-1" }, async () => undefined)).kind).toBe("not_found");
    expect((await resolveRequestConfirmation("HC-1", { rid: "HC-1" }, async () => { throw new Error("db down"); })).kind).toBe("unavailable");
  });
});
