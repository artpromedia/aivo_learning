/**
 * homework-release/1 and a recorded solution reveal (CR-F) — unit tests of
 * the release decision. No model is involved.
 *
 * A solution reveal is a separate, server-authorized action. After it, the
 * release decision treats disclosure as authorized for THAT item and version
 * only. These tests pin the boundary: the same text that is released for the
 * revealed item is withheld for every other item, for a corrected question,
 * and whenever it is offered as an example.
 */
import { describe, expect, it } from "vitest";
import { decideRelease, disclosureAuthorized, releaseOrNeutralCue, type ReleaseInput, type ReleaseItem } from "../release.js";

const REVEALED: ReleaseItem = { itemId: "hw:a1:1:aaaaaaaaaaaa", problemText: "What is 6 × 7?", expectedAnswer: "42" };
/** Another item of the same worksheet whose answer the revealed solution gives away. */
const SAME_ANSWER: ReleaseItem = { itemId: "hw:a1:2:bbbbbbbbbbbb", problemText: "What is 7 × 6?", expectedAnswer: "42" };
/** The revealed item after its question was corrected: a new version, so a new id. */
const CORRECTED: ReleaseItem = { itemId: "hw:a1:1:cccccccccccc", problemText: "What is 6 × 8?", expectedAnswer: "48" };
const CHOICE: ReleaseItem = {
  itemId: "hw:a1:3:dddddddddddd",
  problemText: "Which is a mammal?",
  expectedAnswer: "whale",
  choices: ["shark", "whale", "trout"],
};

const SOLUTION_TALK = "In step 2 you multiply 6 by 7, which gives 42.";
const authorized = { itemId: REVEALED.itemId };

const helperText = (item: ReleaseItem, text: string, over: Partial<ReleaseInput> = {}): ReleaseInput => ({
  item,
  kind: "helper_text",
  parts: [{ channel: "chat_text", text }],
  displayed: [],
  rung: "review_chat",
  ...over,
});

describe("homework-release/1: a recorded solution reveal authorizes disclosure for that item only", () => {
  it("without a reveal the text is withheld, exactly as before", () => {
    const out = decideRelease(helperText(REVEALED, SOLUTION_TALK));
    expect(out.verdict).toBe("withhold");
    expect(out.codes.length).toBeGreaterThan(0);
  });

  it("with a reveal on record for the item, a helper text about it is released", () => {
    const out = decideRelease(helperText(REVEALED, SOLUTION_TALK, { authorizedDisclosure: authorized }));
    expect(out).toMatchObject({ verdict: "release", codes: [], itemId: REVEALED.itemId });
    // Also when the history could not be read: nothing about this item is being withheld.
    expect(decideRelease(helperText(REVEALED, SOLUTION_TALK, { authorizedDisclosure: authorized, displayed: null })).verdict).toBe("release");
    // And through the serving helper.
    const served = releaseOrNeutralCue(SOLUTION_TALK, { item: REVEALED, displayed: [], rung: "review_chat", authorizedDisclosure: authorized });
    expect(served).toMatchObject({ served: "candidate", text: SOLUTION_TALK });
  });

  it("every other item stays fully guarded, including one whose answer the solution gives away", () => {
    for (const item of [SAME_ANSWER, CORRECTED, CHOICE]) {
      expect(disclosureAuthorized({ item, kind: "helper_text", authorizedDisclosure: authorized })).toBe(false);
    }
    const sameAnswer = decideRelease(helperText(SAME_ANSWER, SOLUTION_TALK, { authorizedDisclosure: authorized }));
    expect(sameAnswer.verdict).toBe("withhold");
    const eliminated = decideRelease(helperText(CHOICE, "It is not the shark and it is not the trout.", { authorizedDisclosure: authorized }));
    expect(eliminated.verdict).toBe("withhold");
    expect(eliminated.codes).toContain("choice_elimination");
    const served = releaseOrNeutralCue(SOLUTION_TALK, { item: SAME_ANSWER, displayed: [], rung: "prompt", authorizedDisclosure: authorized });
    expect(served.served).toBe("neutral_cue");
    expect(served.text).not.toMatch(/\b42\b/);
  });

  it("a corrected question is a new item version: the reveal of the old one does not cover it", () => {
    const out = decideRelease(helperText(CORRECTED, "6 × 8 is 48.", { authorizedDisclosure: authorized }));
    expect(out.verdict).toBe("withhold");
  });

  it("a revealed solution is never released as an example, a suggested reply or a guide", () => {
    for (const kind of ["example", "suggested_reply", "guide"] as const) {
      expect(disclosureAuthorized({ item: REVEALED, kind, authorizedDisclosure: authorized })).toBe(false);
    }
    // On another item whose answer it gives away: an example that reuses the outcome.
    const onAnother = decideRelease({
      item: SAME_ANSWER,
      kind: "example",
      parts: [{ channel: "paired_example", text: "6 × 7 = 42" }],
      displayed: [],
      example: { derivedFromItem: true },
      authorizedDisclosure: authorized,
    });
    expect(onAnother.verdict).toBe("withhold");
    // And on its own item: the example rules are unchanged by the reveal.
    const onItsOwn = decideRelease({
      item: REVEALED,
      kind: "example",
      parts: [{ channel: "paired_example", text: "6 × 7 = 42" }],
      displayed: [],
      example: { derivedFromItem: true },
      authorizedDisclosure: authorized,
    });
    expect(onItsOwn.verdict).toBe("withhold");
  });

  it("an empty or malformed authorization authorizes nothing", () => {
    for (const bad of [null, undefined, { itemId: "" }, {} as { itemId: string }, { itemId: 7 as unknown as string }]) {
      expect(decideRelease(helperText(REVEALED, SOLUTION_TALK, { authorizedDisclosure: bad })).verdict).toBe("withhold");
    }
  });

  it("a spoken form still says nothing the shown form does not, and a malformed candidate is still withheld", () => {
    const parity = decideRelease({
      item: REVEALED,
      kind: "helper_text",
      parts: [
        { channel: "chat_text", text: "Look at step 2 again." },
        { channel: "tts", text: "Look at step 2 again. Also, question 2 is 42 too." },
      ],
      displayed: [],
      authorizedDisclosure: authorized,
    });
    expect(parity.verdict).toBe("withhold");
    expect(parity.codes).toEqual(["channel_parity_mismatch"]);
    const malformed = decideRelease({ item: REVEALED, kind: "helper_text", parts: [], displayed: [], authorizedDisclosure: authorized });
    expect(malformed.verdict).toBe("withhold");
    expect(malformed.codes).toEqual(["malformed_candidate"]);
  });
});

describe("homework-release/1: a recorded solution reveal and the CR-D rules", () => {
  it("a transfer on the revealed item is still judged as a new problem", () => {
    for (const transferProblem of [
      "Try this one on your own: what is 7 × 6?",
      "Here is a new one: what is 6 × 7?",
      "Here is a new one: what is 21 × 2?",
      "Try a new one. The answer is 42 again.",
    ]) {
      const text = `You followed every step of the solution. ${transferProblem}`;
      const out = decideRelease(helperText(REVEALED, text, { authorizedDisclosure: authorized, transferProblem }));
      expect(out.verdict, transferProblem).toBe("withhold");
    }
    // A different problem is released, and the acknowledgement may refer to the shown solution.
    const fresh = "Here is a new one: what is 9 × 4?";
    const ok = decideRelease(
      helperText(REVEALED, `In step 2 you saw that 6 × 7 gives 42. ${fresh}`, { authorizedDisclosure: authorized, transferProblem: fresh }),
    );
    expect(ok).toMatchObject({ verdict: "release", codes: [] });
  });

  it("catalog content is never covered by a reveal: a card keeps the catalog rules on the revealed item", () => {
    const item: ReleaseItem = { itemId: "hw:a1:4:eeeeeeeeeeee", problemText: "What does your heart do during exercise?", expectedAnswer: "It pumps faster" };
    const text = "A warm-up gradually pumps blood faster. What do you notice?";
    expect(disclosureAuthorized({ item, kind: "helper_text", catalog: true, authorizedDisclosure: { itemId: item.itemId } })).toBe(false);
    const card = decideRelease({
      item,
      kind: "helper_text",
      parts: [{ channel: "hint", text }],
      displayed: [],
      catalog: true,
      authorizedDisclosure: { itemId: item.itemId },
    });
    expect(card.verdict).toBe("withhold");
    expect(card.codes).toContain("card_carries_key_word");
  });
});
