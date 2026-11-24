/**
 * C3 — the Homework Studio catalog is the card set the server judges.
 *
 * The release decision (homework-release/1) decides server-side, against
 * each item and its server-held key, whether a domain card's worked example
 * (and its guided prompts and suggested replies) may be shown for that item
 * (`exampleCards` on tutor-svc's session start and state responses). It
 * judges the server-held copy of the cards — so that copy must be exactly
 * the text this catalog renders, on web and on mobile (which imports this
 * module). Both are pinned to
 * packages/answer-withholding/fixtures/homework-example-cards.json: change a
 * card here and this test fails until the shared file — and with it the
 * server's copy — is regenerated and its version bumped.
 *
 * A pin test only: it renders nothing and changes no client behaviour.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { HOMEWORK_DOMAIN_CATALOG } from "./homeworkStudioModel";

const registry = JSON.parse(
  readFileSync(resolve(__dirname, "../../../../../../packages/answer-withholding/fixtures/homework-example-cards.json"), "utf8"),
) as { version: string; cards: unknown[] };

describe("Homework Studio catalog ↔ the server-held example-card registry (C3)", () => {
  it("every learner-facing string of every domain card equals the registry the server judges", () => {
    const rendered = HOMEWORK_DOMAIN_CATALOG.map((d) => ({
      cardId: d.domainKey,
      example: {
        badge: d.parallelModel.badge,
        parallelPrompt: d.parallelModel.parallelPrompt,
        steps: d.parallelModel.steps,
        integrityNote: d.parallelModel.integrityNote,
        representationTitle: d.representationTitle,
        representationPrompt: d.representationPrompt,
        representationSteps: d.representationSteps,
      },
      guided: {
        guidedPrompts: d.guidedPrompts,
        workNotesLabel: d.workNotesLabel,
        workNotesPlaceholder: d.workNotesPlaceholder,
      },
      suggestedReplies: d.coachPrompts,
    }));
    expect(registry.version).toBe("homework-example-cards/3");
    expect(rendered).toEqual(registry.cards);
  });
});
