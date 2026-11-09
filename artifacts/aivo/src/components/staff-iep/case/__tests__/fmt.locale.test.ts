import { describe, expect, it } from "vitest";
import { fmtDate, fmtDateTime } from "../fmt";

const ISO = "2026-03-05T14:30:00Z";

describe("case workspace date formatting follows the active locale", () => {
  it("formats dates with the de and ja conventions", () => {
    expect(fmtDate(ISO, "de")).toBe(new Date(ISO).toLocaleDateString("de", { year: "numeric", month: "short", day: "numeric" }));
    expect(fmtDate(ISO, "de")).toMatch(/5\. März 2026/);
    expect(fmtDate(ISO, "ja")).toMatch(/2026年3月5日/);
    expect(fmtDate(ISO, "en")).toMatch(/Mar 5, 2026/);
  });

  it("formats date-times in the viewer's zone with the locale's pattern", () => {
    const opts: Intl.DateTimeFormatOptions = { year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" };
    expect(fmtDateTime(ISO, "de")).toBe(new Date(ISO).toLocaleString("de", opts));
    expect(fmtDateTime(ISO, "ja")).toBe(new Date(ISO).toLocaleString("ja", opts));
    expect(fmtDateTime(ISO, "de")).not.toBe(fmtDateTime(ISO, "en"));
  });

  it("keeps the absent/unparseable contract", () => {
    expect(fmtDate(null, "de")).toBeNull();
    expect(fmtDate("not-a-date", "ja")).toBe("not-a-date");
    expect(fmtDateTime(undefined, "ja")).toBeNull();
  });
});
