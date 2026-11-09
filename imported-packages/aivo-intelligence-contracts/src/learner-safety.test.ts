import { describe, expect, it } from "vitest";
import { CHAT_SAFETY_PATTERN, CHAT_SAFETY_REPLY, screenLearnerMessage } from "./learner-safety.js";

describe("learner safety route", () => {
  it("routes safety language to the deterministic safe line", () => {
    for (const msg of ["I feel scared", "nobody likes me", "they bullied me at lunch", "I want to disappear", "I'm crying"]) {
      const s = screenLearnerMessage(msg);
      expect(s.route).toBe("safety_route");
      if (s.route === "safety_route") expect(s.reply).toBe(CHAT_SAFETY_REPLY);
    }
  });

  it("continues ordinary homework talk and never throws on odd input", () => {
    expect(screenLearnerMessage("what is 3/4 + 1/4?").route).toBe("continue");
    expect(screenLearnerMessage(undefined).route).toBe("continue");
    expect(screenLearnerMessage(42).route).toBe("continue");
  });

  it("never claims an adult was already reached", () => {
    expect(CHAT_SAFETY_REPLY).not.toMatch(/has been told|been notified|is present|is here with you/i);
    expect(CHAT_SAFETY_PATTERN.flags).toContain("i");
  });
});
