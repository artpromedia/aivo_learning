import { describe, expect, it } from "vitest";
import { seatLimitText } from "../SeatsClient";

describe("seat limit display", () => {
  it("renders an unlimited cap as Unlimited, not zero", () => {
    expect(seatLimitText(null, "Unlimited")).toBe("Unlimited");
    expect(seatLimitText(null, "Unlimited")).not.toBe("0");
    expect(seatLimitText(0, "Unlimited")).toBeNull();
  });
});
