// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { parseRepresentationOffers, type RepresentationDelivery } from "@/lib/api/lesson-representations";
import type { RepresentationState } from "@/lib/lesson-shell/representations";
import type { TutorShellIdentity } from "@aivo/lesson-shell";
import messages from "../../../../messages/en.json";
import { RepresentationControls } from "./RepresentationControls";

vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => (messages.redteamD01.representation as Record<string, string>)[key] }));
afterEach(cleanup);

const offers = parseRepresentationOffers({ contractVersion: "representation.v1", sessionId: "s", stepId: "step", planVersion: 1, contentVersion: "v", stepBinding: { stepId: "step", stepIndex: 0, objectiveRole: null, objectiveDigest: "d" }, profile: { status: "stale", asOf: null }, offers: [{ kind: "plain_example", available: true }, { kind: "show_me", available: true }, { kind: "nature_example", available: false, unavailableReason: "theme_paused" }, { kind: "future", available: true }, { kind: "break", available: false, unavailableReason: "not_supported_for_step" }], responseMethods: [], current: { representationId: null, revisionId: null, kind: null } })!;
const delivery = { revisionId: "r", representationId: "p", planVersion: 2, objectiveId: "o", stepIndex: 0, stepBinding: offers.stepBinding, replacementStep: { id: "step", kind: "teach", stage: "learn", prompt: "Look" }, media: { visual: { kind: "image", url: "/image.png", altDescription: "A blue star" }, narration: { text: "A star shines.", audioUrl: "/audio.mp3" }, responseActivity: { stepKind: "teach", responseMethods: [] } } } as RepresentationDelivery;
const state: RepresentationState = { status: "idle", offers };
const tutor: TutorShellIdentity = { slug: "nova" as never, name: "Nova", emoji: "🔢", subject: "Math", color: "#7C3AED", tint: "#F5F3FF", border: "#DDD6FE", promise: "Math", shell: "Math", shellName: "Math" };
const visualProps = { tutor, revealClues: false, largeText: false };
const renderControls = (value: RepresentationState) => { const onRequest = vi.fn(); const onRetry = vi.fn(); const view = render(<RepresentationControls state={value} onRequest={onRequest} onRetry={onRetry} {...visualProps} />); return { ...view, onRequest, onRetry }; };

describe("RepresentationControls", () => {
  it.each([["profile_withdrawn", false], ["profile_unavailable", true]] as const)("shows saved work for %s", (status, retryable) => {
    const { onRetry } = renderControls({ ...state, status });
    expect(screen.getByRole("status").textContent).toContain("Your work is saved.");
    expect(screen.queryByRole("button", { name: "Unthemed example" })).toBeNull();
    const retry = screen.queryByRole("button", { name: "Retry" });
    expect(!!retry).toBe(retryable);
    if (retry) { fireEvent.click(retry); expect(onRetry).toHaveBeenCalledOnce(); }
  });
  it("only offers available known kinds, with permitted reason and profile notes", () => {
    const { onRequest } = renderControls(state);
    expect(screen.getByRole("button", { name: "Unthemed example" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Show me" }));
    expect(onRequest).toHaveBeenCalledWith("show_me");
    expect(screen.queryByRole("button", { name: "Nature example" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Take a break" })).toBeNull();
    expect(screen.getByText(/paused for today/)).toBeTruthy();
    expect(screen.getByText(/using defaults/)).toBeTruthy();
  });
  it("only offers simplify words when the server makes it available", () => {
    const { rerender, onRequest, onRetry } = renderControls(state);
    expect(screen.queryByRole("button", { name: "Simplify the words" })).toBeNull();
    const unavailable = { ...offers, offers: [...offers.offers, { kind: "simplify_words" as const, available: false }] };
    rerender(<RepresentationControls state={{ ...state, offers: unavailable }} onRequest={onRequest} onRetry={onRetry} {...visualProps} />);
    expect(screen.queryByRole("button", { name: "Simplify the words" })).toBeNull();
    const available = { ...offers, offers: [...offers.offers, { kind: "simplify_words" as const, available: true }] };
    rerender(<RepresentationControls state={{ ...state, offers: available }} onRequest={onRequest} onRetry={onRetry} {...visualProps} />);
    fireEvent.click(screen.getByRole("button", { name: "Simplify the words" }));
    expect(onRequest).toHaveBeenCalledWith("simplify_words");
    expect(screen.getByRole("button", { name: "Unthemed example" })).toBeTruthy();
  });
  it("shows pending rather than applied and disables offers", () => {
    renderControls({ ...state, status: "pending", requested: true });
    expect(screen.getByRole("status").textContent).toContain("Making a new example");
    expect(screen.getByRole("status").getAttribute("aria-busy")).toBe("true");
    expect((screen.getByRole("button", { name: "Unthemed example" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByText(/Here's a new way/)).toBeNull();
  });
  it("routes offered read-aloud and break through representation requests", () => {
    const expanded = { ...offers, offers: [...offers.offers.filter((offer) => offer.kind !== "break"), { kind: "read_aloud" as const, available: true }, { kind: "break" as const, available: true }] };
    const { onRequest } = renderControls({ ...state, offers: expanded });
    fireEvent.click(screen.getByRole("button", { name: "Read it to me" }));
    fireEvent.click(screen.getByRole("button", { name: "Take a break" }));
    expect(onRequest.mock.calls).toEqual([["read_aloud"], ["break"]]);
  });
  it("shows recoverable failures with available alternatives and retry", () => {
    const { onRequest, onRetry } = renderControls({ ...state, status: "failed", failure: { code: "media_failed", retryable: true, alternatives: ["show_me", "nature_example"] } });
    expect(screen.getByText(/couldn't prepare/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Nature example" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Show me" }));
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(onRequest).toHaveBeenCalledWith("show_me"); expect(onRetry).toHaveBeenCalledOnce();
  });
  it("renders confirmed image and text; audio errors offer recovery", () => {
    const { container, onRequest } = renderControls({ ...state, status: "applied", applied: { kind: "plain_example", delivery } });
    expect(screen.getByRole("img", { name: "A blue star" }).getAttribute("src")).toBe("/image.png");
    expect(screen.getByText("A star shines.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Play audio" })).toBeTruthy();
    fireEvent.error(container.querySelector("audio")!);
    expect(screen.getByText("The audio didn't load. You can read it here.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Try audio again" })).toBeTruthy();
    fireEvent.click(screen.getAllByRole("button", { name: "Show me" })[1]);
    expect(onRequest).toHaveBeenCalledWith("show_me");
    const audio = container.querySelector("audio")!;
    const load = vi.spyOn(audio, "load").mockImplementation(() => {});
    const play = vi.spyOn(audio, "play").mockResolvedValue();
    fireEvent.click(screen.getByRole("button", { name: "Try audio again" }));
    expect(load).toHaveBeenCalledOnce(); expect(play).toHaveBeenCalledOnce();
    expect(screen.queryByText("The audio didn't load. You can read it here.")).toBeNull();
  });
  it.each(["diagram", "scene"] as const)("renders the applied step visual for %s with its label", (kind) => {
    const appliedDelivery: RepresentationDelivery = { ...delivery, replacementStep: { ...delivery.replacementStep, visual: { type: "scene", emoji: "🌳", caption: "A real tree" } }, media: { ...delivery.media, visual: { kind, altDescription: "Tree diagram" } } };
    renderControls({ ...state, status: "applied", applied: { kind: "plain_example", delivery: appliedDelivery } });
    expect(screen.getByRole("group", { name: "Tree diagram" }).textContent).toContain("A real tree");
    expect(screen.getByText("🌳")).toBeTruthy();
  });
  it("does not expose offers on unavailable or unauthorized reads", () => {
    const { rerender } = renderControls({ ...state, status: "unavailable", requested: true });
    expect(screen.queryByRole("button", { name: "Unthemed example" })).toBeNull();
    expect(screen.getByText("This isn't available right now.")).toBeTruthy();
    rerender(<RepresentationControls state={{ ...state, status: "unauthorized" }} onRequest={vi.fn()} onRetry={vi.fn()} {...visualProps} />);
    expect(screen.queryByRole("button", { name: "Unthemed example" })).toBeNull();
    rerender(<RepresentationControls state={{ status: "stale", offers: null }} onRequest={vi.fn()} onRetry={vi.fn()} {...visualProps} />);
    expect(screen.queryByRole("button", { name: "Unthemed example" })).toBeNull();
    expect(screen.getByRole("status").textContent).toContain("This step changed");
  });
  it("does not display an empty success panel for unread or empty offers", () => {
    const { container, rerender } = renderControls({ status: "idle", offers: null });
    expect(container.innerHTML).toBe("");
    rerender(<RepresentationControls state={{ status: "idle", offers: { ...offers, offers: [], profile: { status: "current", asOf: null } } }} onRequest={vi.fn()} onRetry={vi.fn()} {...visualProps} />);
    expect(container.innerHTML).toBe("");
  });
  it("distinguishes uncertainty and only retries a retryable failure", () => {
    const { onRetry, rerender } = renderControls({ ...state, status: "apply_uncertain", requested: true });
    expect(screen.getByText("We're not sure that went through.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Retry" })); expect(onRetry).toHaveBeenCalledOnce();
    rerender(<RepresentationControls state={{ ...state, status: "failed", failure: { code: "quota_exhausted", retryable: false, alternatives: [] } }} onRequest={vi.fn()} onRetry={vi.fn()} {...visualProps} />);
    expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
    expect(screen.getByText("There are no more examples available right now.")).toBeTruthy();
  });
  it.each([
    ["generation_timeout", "That took too long."], ["quota_exhausted", "There are no more examples"],
    ["media_failed", "We couldn't prepare"], ["content_unavailable", "That example isn't available"],
    ["profile_withdrawn", "These examples aren't available"], ["profile_stale", "Your profile needs an update"],
  ] as const)("explains %s without success copy", (code, copy) => {
    renderControls({ ...state, status: "failed", failure: { code, retryable: false, alternatives: [] } });
    expect(screen.getByRole("status").textContent).toContain(copy);
    expect(screen.queryByText(/Here's a new way/)).toBeNull();
  });
});
