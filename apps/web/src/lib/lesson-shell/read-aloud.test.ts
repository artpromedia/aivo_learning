import { describe, expect, it } from "vitest";
import { stageReadAloudScope, stepReadAloud } from "./read-aloud";

describe("scored lesson read-aloud scope", () => {
  it("only classifies a stage cue as directions when it matches the authored directions", () => {
    const step = { readAloud: "Say the word.", readAloudScope: "directions_only" } as const;
    expect(stageReadAloudScope(step, " Say the word. ")).toBe("directions");
    expect(stageReadAloudScope(step, "Say the word. Cat.")).toBe("stimulus");
    expect(stageReadAloudScope(step, "Cat")).toBe("stimulus");
  });
  it("does not concatenate a decoding stimulus to authored directions on Repeat", () => {
    expect(stepReadAloud({ readAloud: "Say the word.", readAloudScope: "directions_only" }, "cat", true))
      .toEqual({ text: "Say the word.", scope: "directions" });
  });

  it("classifies explicit stimulus exposure but never reads a restricted target automatically", () => {
    const step = { readAloudScope: "directions_only" } as const;
    expect(stepReadAloud(step, "cat")).toEqual({ text: "cat", scope: "stimulus" });
    expect(stepReadAloud(step, "cat", false, true)).toBeNull();
  });
});
