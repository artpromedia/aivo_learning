// @vitest-environment jsdom
import * as React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { KnowledgeCollection as Collection } from "@aivo/tutor-surface-protocol";
import { KnowledgeCollection } from "./KnowledgeCollection";
import { recognitionFixture as fixture } from "./recognition.fixture";
vi.mock("next-intl", () => ({ useTranslations: () => (key: string, vars?: Record<string, string>) => `${key}${vars?.preset ? `: ${vars.preset}` : ""}` }));
afterEach(cleanup);
const collection: Collection = {
  cards: [{ cardId: "unit-fractions", catalogVersion: "recognition-catalog@1", completionId: fixture.receipt.completionId, earnedAt: fixture.receipt.completedAt }],
  avatarUnlocks: [{ unlockId: "explorer-hat", completionId: fixture.receipt.completionId, acquiredAt: fixture.receipt.completedAt }],
  stamps: ["family", "teacher"].map((senderRole, index) => ({ stampId: `447f759f-d5ec-53dd-a9ee-5d7b6785596${index}`, completionId: fixture.receipt.completionId, senderRole: senderRole as "family" | "teacher", preset: "kept-going", createdAt: fixture.receipt.completedAt })),
};
it("renders only persisted cards, unlocks, and identity-free family/teacher notes", () => {
  render(<KnowledgeCollection collection={collection} />);
  expect(screen.getByText("cards.unit-fractions.title")).toBeTruthy();
  expect(screen.getByText("cards.unit-fractions.body")).toBeTruthy();
  expect(screen.getByText("collection.explorer")).toBeTruthy();
  expect(screen.getByText("collection.family: presets.kept-going")).toBeTruthy();
  expect(screen.getByText("collection.teacher: presets.kept-going")).toBeTruthy();
  expect(document.body.textContent).not.toMatch(/senderUserId|senderName|447f759f/);
});
it("keeps an empty collection honest and absent legacy data absent", () => {
  const view = render(<KnowledgeCollection collection={{ cards: [], avatarUnlocks: [], stamps: [] }} />);
  expect(screen.getByText("collection.empty")).toBeTruthy();
  view.rerender(<KnowledgeCollection />);
  expect(view.container.textContent).toBe("");
});
it("fails closed for malformed collection data and unknown cards", () => {
  const view = render(<KnowledgeCollection collection={{ ...collection, stamps: [{ ...collection.stamps[0], senderName: "Private name" }] } as unknown as Collection} />);
  expect(view.container.textContent).toBe("");
  view.rerender(<KnowledgeCollection collection={{ ...collection, cards: [{ ...collection.cards[0], cardId: "unknown-card" }] }} />);
  expect(screen.queryByText(/cards.unknown/)).toBeNull();
});
