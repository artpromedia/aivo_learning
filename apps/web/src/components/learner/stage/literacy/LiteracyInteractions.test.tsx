// @vitest-environment jsdom
import * as React from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LITERACY_SCENES } from "@aivo/content-pack/scenes";
import { projectSceneForClient } from "@aivo/content-pack/scene-client";
import { Annotate, Listen, Reader, Soundbox } from "./Reading";
import { Compose } from "./Compose";
import { Organizer } from "./Organizer";
import { Converse, Rehearse } from "./Speech";
import { Trace } from "./Trace";
import type { SupportLadder } from "../band/useSupportLadder";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

afterEach(cleanup);

function scene(sceneId: string) {
  const source = LITERACY_SCENES.find((item) => item.sceneId === sceneId);
  if (!source) throw new Error(`Missing literacy scene: ${sceneId}`);
  return projectSceneForClient(source);
}

function setupLadder() {
  return {
    resolved: false,
    pending: false,
    hostLanding: null,
    landed: vi.fn(async () => "wrong"),
    serverFeedback: () => null,
    unverifiedMessage: "unverified",
  };
}

const common = (sceneId: string, ladder = setupLadder()) => ({
  scene: scene(sceneId),
  tutor: { slug: "sage" } as never,
  register: "prek2" as const,
  awaitingNext: false,
  ladder: ladder as unknown as SupportLadder,
  singleSwitch: true,
});

describe("literacy H1/H2 interaction snapshots", () => {
  it("sizes every prek2 Reader and Listen button to the register target", () => {
    const reader = render(<Reader {...common("literacy-reader-print-k5")} />);
    fireEvent.click(reader.container.querySelector<HTMLButtonElement>("[data-testid='literacy-reader'] button")!);
    const listen = render(<Listen {...common("literacy-listen-pick-k5")} />);
    for (const button of [
      ...reader.container.querySelectorAll<HTMLButtonElement>("[data-testid='literacy-reader'] button"),
      ...listen.container.querySelectorAll<HTMLButtonElement>("[data-testid='literacy-listen'] button"),
    ]) {
      expect(button.style.minHeight).toBe("var(--register-prek2-target)");
    }
  });

  it("submits a Soundbox blend choice as a value", async () => {
    const base = scene("literacy-soundbox-segment-k5");
    const activity = base.bandActivity;
    if (activity?.kind !== "soundbox") throw new Error("expected soundbox fixture");
    const blendScene = {
      ...base,
      answer: { kind: "choice", options: ["sun", "up"] },
      bandActivity: { ...activity, mode: "blend", boxes: 1, tiles: [{ id: "sun", text: "sun" }, { id: "up", text: "up" }] },
    } as typeof base;
    const props = { ...common(base.sceneId), scene: blendScene };
    render(<Soundbox {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "sun" }));
    fireEvent.click(screen.getByRole("button", { name: "check" }));
    await waitFor(() => expect(props.ladder.landed).toHaveBeenCalledWith({ value: "sun" }, expect.anything()));
  });

  it("keeps the Compose tray empty, supports keyboard reorder, and submits raw sequence", async () => {
    const props = common("literacy-compose-sentence-k5");
    const activity = props.scene.bandActivity;
    if (activity?.kind !== "compose") throw new Error("expected compose fixture");
    const tokens = activity.tokens ?? [];
    const ids = tokens.map(({ id }) => id);
    render(<Compose {...props} />);
    expect(screen.getByRole("list", { name: "sequenceTray" }).children).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: tokens[0]!.text }));
    fireEvent.click(screen.getByRole("button", { name: tokens[1]!.text }));
    fireEvent.keyDown(within(screen.getByRole("list", { name: "sequenceTray" })).getByRole("button", { name: tokens[1]!.text }), { key: "ArrowLeft" });
    fireEvent.click(screen.getByRole("button", { name: "check" }));
    await waitFor(() => expect(props.ladder.landed).toHaveBeenCalledWith({ sequence: [ids[1], ids[0]] }, expect.anything()));
    expect(screen.getAllByText("tried").length).toBeGreaterThan(0);
    fireEvent.click(within(screen.getByRole("list", { name: "sequenceTray" })).getByRole("button", { name: new RegExp(tokens[1]!.text) }));
    expect(screen.getByRole("group", { name: "availableTokens" }).textContent).toContain(tokens[1]!.text);
    expect(document.body.textContent).not.toMatch(/incorrect|✕|✖/i);
  });

  it("uses card-to-slot assignments and preserves a wrong Organizer attempt", async () => {
    const props = common("literacy-organizer-story-k5");
    const activity = props.scene.bandActivity;
    if (activity?.kind !== "organizer") throw new Error("expected organizer fixture");
    render(<Organizer {...props} />);
    fireEvent.click(within(screen.getByRole("group", { name: "availableCards" })).getByRole("button", { name: activity.cards![0]!.text }));
    fireEvent.click(screen.getAllByRole("button", { name: "placeInSlot" })[0]!);
    fireEvent.click(screen.getByRole("button", { name: "check" }));
    await waitFor(() => expect(props.ladder.landed).toHaveBeenCalledWith({ assignments: { [activity.cards![0]!.id]: activity.slots[0]!.id } }, expect.anything()));
    expect(document.body.textContent).toContain("tried");
    expect(document.body.textContent).not.toMatch(/incorrect|✕|✖/i);
  });

  it("renders Arabic trace target text RTL and submits the selected order", async () => {
    const props = common("literacy-trace-arabic-68");
    const activity = props.scene.bandActivity;
    if (activity?.kind !== "trace") throw new Error("expected trace fixture");
    render(<Trace {...props} />);
    expect(screen.getByRole("heading", { level: 3 }).getAttribute("dir")).toBe("rtl");
    fireEvent.click(screen.getByRole("button", { name: "check" }));
    const raw = props.scene.answer.kind === "none" ? { drafts: { trace: activity.glyph } } : { sequence: [] };
    await waitFor(() => expect(props.ladder.landed).toHaveBeenCalledWith(raw, expect.anything()));
  });

  it("submits Listen and Reader snapshots through ladder.landed", async () => {
    const reader = common("literacy-reader-print-k5");
    const readerActivity = reader.scene.bandActivity;
    if (readerActivity?.kind !== "reader") throw new Error("expected reader fixture");
    render(<Reader {...reader} speak={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "sun" }));
    await waitFor(() => expect(reader.ladder.landed).toHaveBeenCalledWith({ value: "sun" }, expect.anything()));
    cleanup();
    const listen = common("literacy-listen-pick-k5");
    render(<Listen {...listen} speak={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "listen" }));
    fireEvent.click(screen.getByRole("button", { name: /Moon/ }));
    fireEvent.click(screen.getByRole("button", { name: "check" }));
    await waitFor(() => expect(listen.ladder.landed).toHaveBeenCalledWith({ value: "moon" }, expect.anything()));
  });

  it("normalizes corrupt Reader settings and persists the Easier reading preset", async () => {
    window.localStorage.setItem("aivo.readingSettings", "{broken");
    const reader = common("literacy-reader-print-k5");
    render(<Reader {...reader} speak={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "readerSettings" }));
    fireEvent.click(screen.getByRole("button", { name: "easierReading" }));
    await waitFor(() => {
      const settings = JSON.parse(window.localStorage.getItem("aivo.readingSettings") ?? "{}") as Record<string, unknown>;
      expect(settings).toMatchObject({ fontFamily: "sans", letterSpacing: 0.1, wordSpacing: 0.3, lineHeight: 1.8 });
    });
    window.localStorage.removeItem("aivo.readingSettings");
  });

  it("allows switch-scan selection in soundbox and annotation", async () => {
    const soundbox = common("literacy-soundbox-segment-k5");
    render(<Soundbox {...soundbox} />);
    fireEvent.click(screen.getByRole("button", { name: "scanSelect" }));
    fireEvent.click(screen.getAllByRole("button", { name: "soundboxNumber" })[0]!);
    expect(screen.getByText("c")).toBeTruthy();
    cleanup();
    const annotate = common("literacy-annotate-context-k5");
    render(<Annotate {...annotate} />);
    fireEvent.click(within(screen.getByRole("group", { name: "tagPalette" })).getByRole("button", { name: /context clue/i }));
    fireEvent.click(screen.getByText("Mina wore a coat because the air was chilly.").closest("button")!);
    fireEvent.click(screen.getByRole("button", { name: "check" }));
    await waitFor(() => expect(annotate.ladder.landed).toHaveBeenCalledWith({ assignments: { context: "clue" } }, expect.anything()));
  });

  it("Rehearse retell submits the exact picture sequence and retains a tried snapshot", async () => {
    const props = common("literacy-rehearse-retell-k5");
    render(<Rehearse {...props} speak={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /Plant a seed/ }));
    fireEvent.click(screen.getByRole("button", { name: /Water the seed/ }));
    const retell = screen.getByRole("list", { name: "retellOrder" });
    fireEvent.keyDown(within(retell).getByRole("button", { name: /Water the seed/ }), { key: "ArrowUp" });
    fireEvent.click(screen.getByRole("button", { name: "check" }));
    await waitFor(() => expect(props.ladder.landed).toHaveBeenCalledWith({ sequence: ["water", "seed"] }, expect.anything()));
    expect(within(retell).getAllByText(/tried/).length).toBeGreaterThan(0);
    expect(document.body.textContent).not.toMatch(/incorrect|✕|✖/i);
  });

  it("Rehearse participation submits plan notes, checklist values, and adult check", async () => {
    const props = common("literacy-rehearse-present-912");
    const activity = props.scene.bandActivity;
    if (activity?.kind !== "rehearse") throw new Error("expected rehearse fixture");
    render(<Rehearse {...props} speak={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: activity.checklist[0]!.label }));
    fireEvent.change(screen.getByRole("textbox", { name: "planNotes" }), { target: { value: "Opening and one detail" } });
    fireEvent.click(screen.getByRole("button", { name: "adultChecked" }));
    fireEvent.click(screen.getByRole("button", { name: "check" }));
    await waitFor(() => expect(props.ladder.landed).toHaveBeenCalledWith({
      drafts: { plan: "Opening and one detail" },
      values: { opening: 1, detail: 0, pace: 0, adultChecked: 1 },
    }, expect.anything()));
    fireEvent.click(screen.getByRole("button", { name: "hearModel" }));
  });

  it("Converse changes replies before submit and supports single-switch selection", async () => {
    const props = common("literacy-converse-conversation-fr-68");
    const activity = props.scene.bandActivity;
    if (activity?.kind !== "converse") throw new Error("expected converse fixture");
    const { rerender } = render(<Converse {...props} />);
    expect(screen.getByText(activity.goal!)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Un jus\./ }));
    fireEvent.click(screen.getByRole("button", { name: /Un jus, s'il vous plaît/ }));
    fireEvent.click(screen.getByRole("button", { name: /Merci beaucoup/ }));
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("2");
    fireEvent.click(screen.getByRole("button", { name: "check" }));
    await waitFor(() => expect(props.ladder.landed).toHaveBeenCalledWith({
      assignments: { request: "polite-juice", thanks: "polite-thanks" },
    }, expect.anything()));
    expect(document.body.textContent).toContain("tried");
    expect(document.body.textContent).not.toMatch(/incorrect|✕|✖/i);
    rerender(<Converse {...props} scene={{ ...props.scene, bandActivity: { ...activity, lang: "ar" } } as typeof props.scene} />);
    expect(screen.getByText((_, element) => element?.tagName === "P" && Boolean(element.textContent?.includes(activity.turns[0]!.line))).getAttribute("dir")).toBe("rtl");
  });
});
