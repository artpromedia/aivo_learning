import { describe, expect, it } from "vitest";
import { formatQuietHoursPreview } from "./notification-preferences-display";

describe("quiet-hours preview", () => {
  it("uses the recipient's local clock and identifies an overnight window", () => {
    const preview = formatQuietHoursPreview("20:00", "07:00", "Pacific/Auckland", "en");
    expect(preview).toEqual({
      start: "8:00 PM",
      end: "7:00 AM",
      crossesMidnight: true,
      allDay: false,
    });
  });
});
