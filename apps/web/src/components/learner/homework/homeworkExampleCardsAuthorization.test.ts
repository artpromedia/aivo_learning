import { describe, expect, it } from "vitest";
import { FIXTURE_HOMEWORK_EXAMPLE_CARDS } from "@aivo/ui-state-contracts";
import {
  authorizeHomeworkExampleCard,
  HOMEWORK_EXAMPLE_CARDS_REGISTRY,
} from "./homeworkStudioModel";

describe("server-cleared homework example cards", () => {
  it("uses the server example text and independently authorizes guided prompts and replies", () => {
    const result = authorizeHomeworkExampleCard(FIXTURE_HOMEWORK_EXAMPLE_CARDS, 1, "math");

    expect(HOMEWORK_EXAMPLE_CARDS_REGISTRY).toBe("homework-example-cards/3");
    expect(result).toEqual({
      fallbackText: null,
      exampleText: FIXTURE_HOMEWORK_EXAMPLE_CARDS.items["1"].examples[0].text,
      guidedAllowed: true,
      suggestedRepliesAllowed: true,
    });
  });

  it("does not display an uncleared example even when the item's prompts are cleared", () => {
    const result = authorizeHomeworkExampleCard(FIXTURE_HOMEWORK_EXAMPLE_CARDS, 2, "math");

    expect(result.exampleText).toBeNull();
    expect(result.guidedAllowed).toBe(true);
    expect(result.suggestedRepliesAllowed).toBe(true);
  });

  it("gates guided prompts and suggested replies independently", () => {
    const payload = {
      ...FIXTURE_HOMEWORK_EXAMPLE_CARDS,
      items: {
        "1": {
          ...FIXTURE_HOMEWORK_EXAMPLE_CARDS.items["1"],
          guided: [],
          suggestedReplies: ["math"],
        },
      },
    };
    const result = authorizeHomeworkExampleCard(payload, 1, "math");

    expect(result.guidedAllowed).toBe(false);
    expect(result.suggestedRepliesAllowed).toBe(true);
  });

  it("fails closed to only the server fallback when registry versions differ", () => {
    const result = authorizeHomeworkExampleCard(
      { ...FIXTURE_HOMEWORK_EXAMPLE_CARDS, registry: "homework-example-cards/old" },
      1,
      "math",
    );

    expect(result).toEqual({
      fallbackText: FIXTURE_HOMEWORK_EXAMPLE_CARDS.fallback.text,
      exampleText: null,
      guidedAllowed: false,
      suggestedRepliesAllowed: false,
    });
  });

  it("fails closed when the payload or item is absent", () => {
    const missingPayload = authorizeHomeworkExampleCard(undefined, 1, "math");
    const missingItem = authorizeHomeworkExampleCard(FIXTURE_HOMEWORK_EXAMPLE_CARDS, 3, "math");

    expect(missingPayload.exampleText).toBeNull();
    expect(missingPayload.guidedAllowed).toBe(false);
    expect(missingPayload.suggestedRepliesAllowed).toBe(false);
    expect(missingItem).toEqual(missingPayload);
  });
});
