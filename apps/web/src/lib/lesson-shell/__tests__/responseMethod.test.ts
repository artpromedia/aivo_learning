/**
 * D1 response methods, the parts that are pure:
 *
 *  1. `responseInputMode` maps the learner's chosen method onto the SHARED
 *     wire enum. The alternative-access methods rename the mode because they
 *     really do describe how the control was reached; the surface-shaped ones
 *     (type, voice, move) do not, because a tap on a choice tile is still a
 *     tap and claiming otherwise would put a mode in the record the learner
 *     never used.
 *  2. Every method the switcher can offer is accepted by the answer schema
 *     both runtimes validate against, so the client can no longer narrow its
 *     way into refusing an input the server allows (the four hand-written
 *     "tap" | "type" | "voice" unions this slice removed).
 */
import { describe, it, expect } from "vitest";
import { answerRequestSchema, RESPONSE_METHODS, type ResponseMethod } from "@aivo/lesson-shell";
import { responseInputMode } from "../responseMethod";

describe("responseInputMode", () => {
  it("reports alternative access honestly", () => {
    expect(responseInputMode("aac")).toBe("aac");
    expect(responseInputMode("switch")).toBe("switch");
    expect(responseInputMode("partner")).toBe("partner");
    expect(responseInputMode("look")).toBe("look");
  });

  it("never claims a mode the learner did not use on a tap target", () => {
    // The learner may have "Type it" chosen and still tap a choice tile.
    expect(responseInputMode("type")).toBe("tap");
    expect(responseInputMode("voice")).toBe("tap");
    expect(responseInputMode("move")).toBe("tap");
    expect(responseInputMode("tap")).toBe("tap");
  });

  it("falls back to tap when no method was ever chosen", () => {
    expect(responseInputMode(null)).toBe("tap");
    expect(responseInputMode(undefined)).toBe("tap");
  });

  it("only ever produces a mode the shared answer schema accepts", () => {
    for (const method of RESPONSE_METHODS) {
      const parsed = answerRequestSchema.safeParse({
        stepId: "s1",
        response: { choiceIndex: 0 },
        hintsUsed: 0,
        inputMode: responseInputMode(method),
        clientEventId: "evt-1",
      });
      expect(parsed.success, `${method} produced a mode the server would refuse`).toBe(true);
    }
  });

  it("every alternative-access method is a first-class input mode on the wire", () => {
    // This is the widening the four narrowed call sites used to defeat: the
    // server has accepted these since wave 1, and the client refused them.
    for (const mode of ["aac", "switch", "partner", "look"] satisfies ResponseMethod[]) {
      const parsed = answerRequestSchema.safeParse({
        stepId: "s1",
        response: { choiceIndex: 0 },
        hintsUsed: 0,
        inputMode: mode,
        clientEventId: "evt-1",
      });
      expect(parsed.success, `${mode} was refused by the answer schema`).toBe(true);
    }
  });
});
