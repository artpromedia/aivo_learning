import { describe, expect, it } from "vitest";
import { classifySupportSession, parseSupportSession } from "../d05-support-state";
const now = Date.parse("2026-10-01T12:00:00Z");
const session = { startedAt: "2026-10-01T11:00:00Z", endsAt: "2026-10-01T13:00:00Z" };
describe("support state classifier", () => {
  it("classifies live and ended sessions", () => {
    expect(classifySupportSession(session, now)).toBe("active");
    expect(classifySupportSession({ ...session, endedAt: "2026-10-01T11:30:00Z" }, now)).toBe("ended");
  });
  it("expires at the exact boundary without inventing a recorded end", () => {
    expect(classifySupportSession({ ...session, endsAt: new Date(now).toISOString() }, now)).toBe("expired-unrecorded");
    expect(classifySupportSession({ ...session, endsAt: "2026-10-01T11:59:00Z" }, now)).toBe("expired-unrecorded");
  });
  it.each([
    {}, { ...session, startedAt: "bad" }, { ...session, endsAt: "" },
    { ...session, endedAt: "" }, { ...session, endedAt: "bad" },
    { ...session, startedAt: "2026-10-01T14:00:00Z" },
    { ...session, endedAt: "2026-10-01T10:00:00Z" },
    { ...session, endedAt: "2026-10-01T12:01:00Z" },
    { ...session, startedAt: "2026-10-01T12:01:00Z" },
  ])("keeps bad/missing/inconsistent timestamps unknown", (row) => {
    expect(classifySupportSession(row, now)).toBe("unknown");
  });
  it("does not infer timestamps or hide allowWrites true", () => {
    const parsed = parseSupportSession({ ...session, allowWrites: true });
    expect(parsed.allowWrites).toBe(true);
    expect(classifySupportSession(parsed, now)).toBe("active");
    expect(classifySupportSession(session, NaN)).toBe("unknown");
    expect(() => parseSupportSession({ allowWrites: "false" })).toThrow();
  });
});
