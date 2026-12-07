// Special-needs fix, Phase 0 (D16). @aivo/content-pack does not depend on
// @aivo/aivo-intelligence-contracts, so it declares the sensitive-topic
// vocabulary itself. This package depends on both and keeps the two lists
// identical: a topic an adult can exclude is a topic an activity can carry.
import { describe, expect, it } from "vitest";
import { CONTENT_TOPICS as CONTRACT_TOPICS } from "@aivo/aivo-intelligence-contracts";
import { CONTENT_TOPICS as PACK_TOPICS } from "@aivo/content-pack/authoring";

describe("vocabulary twins: content topics", () => {
  it("content-pack activity topics are the contract's content topics, in order", () => {
    expect([...PACK_TOPICS]).toEqual([...CONTRACT_TOPICS]);
  });
});
