// @vitest-environment jsdom
import * as React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { AACScanRoot, AACTargetProvider } from "@aivo/aac-bridge";
import type { ClientStep, ClientStudioTask } from "@aivo/lesson-shell/client";
import { GeneratedStudioWorkspace } from "./GeneratedStudioWorkspace";

vi.mock("next-intl", () => ({
  useLocale: () => "en",
  useTranslations: () => (key: string) => key,
}));

afterEach(() => { cleanup(); vi.useRealTimers(); });

type Kind = "place-on-a-line" | "split-into-parts";
type Values = Record<string, number | null>;

function mount(kind: Kind, options: {
  scan?: boolean;
  saved?: Values;
  disabled?: boolean;
  bounds?: ClientStudioTask["model"];
} = {}) {
  const split = kind === "split-into-parts";
  const task: ClientStudioTask = {
    contract: "aivo.studio-task.v2", action: "model", taskId: kind + ".s5.example", version: 1,
    title: "Show the whole", goal: "Use the scale", prompt: "Place both marks", stimulus: [],
    subject: "math", feedbackCue: "Try another mark", evidence: "review",
    options: [{ id: "a", label: split ? "Cut A" : "Star" }, { id: "b", label: split ? "Cut B" : "Moon" }],
    model: options.bounds ?? (split
      ? { a: { min: 1, max: 5, step: 1 }, b: { min: 1, max: 5, step: 1 } }
      : { a: { min: -1, max: 1, step: 0.5, unit: "cm" }, b: { min: -1, max: 1, step: 0.5, unit: "cm" } }),
  };
  const step = {
    id: "s5", kind: "manipulate", prompt: task.prompt, studioTask: task,
    activity: {
      template: { id: kind, version: 1 }, starter: { parts: [] },
      responseBinding: {
        surfaceId: "s5:work", carrier: "manipulate", partKinds: ["placement"],
        scoring: "keyed", modes: ["tap", "switch"], keyboardOperable: true,
      },
      accessibleEquivalent: { form: "choose_per_item", modes: ["tap", "switch"] },
    },
  } as unknown as ClientStep;
  const saveDraft = vi.fn(async () => ({ kind: "saved" as const, revision: 11 }));
  const onAnswer = vi.fn(async () => undefined);
  const body = <GeneratedStudioWorkspace
    task={task} step={step} planVersion={3} revision={10} saveDraft={saveDraft} onAnswer={onAnswer}
    awaitingNext={!!options.disabled} onExit={vi.fn()} freshTransfer={false}
    responseMethod={options.scan ? "switch" : "tap"}
    saved={options.saved && {
      contract: "aivo.studio-response.v1", taskId: task.taskId, version: 1, revision: 10,
      response: { action: "model", values: options.saved },
    }}
  />;
  render(options.scan
    ? <AACTargetProvider enabled inputMethod="switch_1" autoScan scanDelayMs={100}>
        <AACScanRoot>{body}</AACScanRoot>
      </AACTargetProvider>
    : body);
  return { saveDraft, onAnswer };
}

function button(name: string) {
  return screen.getByRole("button", { name }) as HTMLButtonElement;
}

async function scan(name: string) {
  const target = button(name);
  for (let n = 0; n < 40 && document.activeElement !== target; n++) {
    await act(async () => { await vi.advanceTimersByTimeAsync(100); });
  }
  expect(document.activeElement).toBe(target);
  expect(target.getAttribute("data-aac-highlighted")).toBe("true");
  await act(async () => {
    window.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true }));
  });
}

it("keeps untouched zero distinct from an explicit shared point and submits served IDs", async () => {
  const { onAnswer } = mount("place-on-a-line");
  const user = userEvent.setup();
  expect(button("send").disabled).toBe(true);
  button("Star · -1 cm").focus();
  await user.keyboard("{ArrowRight}{ArrowRight}");
  expect(document.activeElement).toBe(button("Star · 0 cm"));
  expect(button("Star · 0 cm").getAttribute("aria-pressed")).toBe("false");
  await user.keyboard("{Enter}");
  expect(button("Star · 0 cm").getAttribute("aria-pressed")).toBe("true");
  expect(button("send").disabled).toBe(true);
  await user.click(button("Moon"));
  await user.click(button("Moon · 0 cm"));
  await user.click(button("send"));
  await waitFor(() => expect(onAnswer).toHaveBeenCalledWith({}, "tap", expect.objectContaining({
    studio: expect.objectContaining({ response: { action: "model", values: { a: 0, b: 0 } } }),
  })));
});

it("restores a partial response and lets the learner use either endpoint", async () => {
  const { onAnswer } = mount("place-on-a-line", { saved: { a: -1, b: null } });
  expect(button("Star · -1 cm").getAttribute("aria-pressed")).toBe("true");
  expect(button("send").disabled).toBe(true);
  fireEvent.click(button("Moon"));
  fireEvent.click(button("Moon · 1 cm"));
  fireEvent.click(button("send"));
  await waitFor(() => expect(onAnswer).toHaveBeenCalledWith({}, "tap", expect.objectContaining({
    studio: expect.objectContaining({ response: { action: "model", values: { a: -1, b: 1 } } }),
  })));
});

it("uses only interior marks to cut, toggle and revise a bar with the keyboard", async () => {
  const { onAnswer } = mount("split-into-parts");
  const user = userEvent.setup();
  expect(screen.queryByRole("button", { name: "Cut A · 0" })).toBeNull();
  button("Cut A · 1").focus();
  await user.keyboard("{ArrowRight} ");
  expect(button("Cut A · 2").getAttribute("aria-pressed")).toBe("true");
  await user.keyboard(" ");
  expect(button("Cut A · 2").getAttribute("aria-pressed")).toBe("false");
  await user.keyboard(" ");
  await user.click(button("Cut B"));
  expect(button("Cut B · 2").disabled).toBe(true);
  await user.click(button("Cut B · 4"));
  await user.click(button("send"));
  await waitFor(() => expect(onAnswer).toHaveBeenCalledWith({}, "tap", expect.objectContaining({
    studio: expect.objectContaining({ response: { action: "model", values: { a: 2, b: 4 } } }),
  })));
});

it.each([
  ["place-on-a-line", "Star · -0.5 cm", "Moon", "Moon · 1 cm", { a: -0.5, b: 1 }],
  ["split-into-parts", "Cut A · 2", "Cut B", "Cut B · 4", { a: 2, b: 4 }],
] as const)("scans each named %s control and saves exactly the placed marks", async (kind, first, second, last, values) => {
  vi.useFakeTimers();
  const { onAnswer } = mount(kind, { scan: true });
  await scan(first);
  await scan(second);
  await scan(last);
  await scan("send");
  expect(onAnswer).toHaveBeenCalledWith({}, "switch", expect.objectContaining({
    studio: expect.objectContaining({ response: { action: "model", values } }),
  }));
});

it("keeps large scales bounded and never rounds decimal steps off the served grid", async () => {
  const { onAnswer } = mount("place-on-a-line", {
    bounds: { a: { min: 0, max: 1000, step: 0.1 }, b: { min: 0, max: 1, step: 1 } },
  });
  expect(screen.getAllByRole("button").length).toBeLessThan(24);
  fireEvent.click(button("Star · 0.3"));
  fireEvent.click(button("next"));
  expect(screen.queryByRole("button", { name: "Star · 0.3" })).toBeNull();
  fireEvent.click(button("prev"));
  expect(button("Star · 0.3").getAttribute("aria-pressed")).toBe("true");
  fireEvent.click(button("Moon"));
  fireEvent.click(button("Moon · 1"));
  fireEvent.click(button("send"));
  await waitFor(() => expect(onAnswer).toHaveBeenCalledWith({}, "tap", expect.objectContaining({
    studio: expect.objectContaining({ response: { action: "model", values: { a: 0.3, b: 1 } } }),
  })));
});

it("leaves out-of-step drafts unsendable and lets the learner correct them", () => {
  mount("place-on-a-line", { saved: { a: 0.3, b: 0 } });
  expect(button("send").disabled).toBe(true);
  fireEvent.click(button("Star · 0.5 cm"));
  expect(button("send").disabled).toBe(false);
});

it("locks every marker while awaiting the next step", () => {
  const { onAnswer } = mount("split-into-parts", { disabled: true, saved: { a: 2, b: 4 } });
  for (const name of ["Cut A", "Cut B", "Cut A · 2", "send"]) expect(button(name).disabled).toBe(true);
  expect(onAnswer).not.toHaveBeenCalled();
});

it("offers only scales with complete bounds and matching IDs", () => {
  mount("place-on-a-line", { bounds: { a: { min: 0, max: 4, step: 1 }, b: { min: 0, max: 1 } } });
  expect(screen.getByTestId("generated-studio-unsupported")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "send" })).toBeNull();
  cleanup();
  mount("place-on-a-line", { bounds: { a: { min: 0, max: 4, step: 1 }, c: { min: 0, max: 1, step: 1 } } });
  expect(screen.getByTestId("generated-studio-unsupported")).toBeTruthy();
  cleanup();
  mount("place-on-a-line");
  expect(button("Star · 0 cm").disabled).toBe(false);
});

it("represents zero exactly on a fractional scale crossing the origin", async () => {
  const { onAnswer } = mount("place-on-a-line", {
    bounds: { a: { min: -0.3, max: 0.3, step: 0.1 }, b: { min: -2, max: 2, step: 1 } },
  });
  fireEvent.click(button("Star · 0"));
  fireEvent.click(button("Moon"));
  fireEvent.click(button("Moon · -2"));
  fireEvent.click(button("send"));
  await waitFor(() => expect(onAnswer).toHaveBeenCalledWith({}, "tap", expect.objectContaining({
    studio: expect.objectContaining({ response: { action: "model", values: { a: 0, b: -2 } } }),
  })));
});

it("brings the entire focused tick into view on a narrow axis in both directions", async () => {
  mount("place-on-a-line");
  const user = userEvent.setup();
  const axis = screen.getByRole("group", { name: "Star" });
  const first = button("Star · -1 cm");
  const last = button("Star · 1 cm");
  // A 390 px viewport leaves ten pixels of the final target visible.
  axis.getBoundingClientRect = () => new DOMRect(24, 20, 342, 120);
  last.getBoundingClientRect = () => new DOMRect(356 - axis.scrollLeft, 52, 72, 72);
  first.getBoundingClientRect = () => new DOMRect(36 - axis.scrollLeft, 52, 72, 72);
  const preceding = button("Star · 0.5 cm");
  preceding.getBoundingClientRect = () => new DOMRect(276 - axis.scrollLeft, 52, 72, 72);
  preceding.focus();
  expect(axis.scrollLeft).toBe(0);
  await user.tab();
  expect(document.activeElement).toBe(last);
  expect(last.getBoundingClientRect().right + 6).toBeLessThanOrEqual(axis.getBoundingClientRect().right);
  first.focus();
  expect(first.getBoundingClientRect().left - 6).toBeGreaterThanOrEqual(axis.getBoundingClientRect().left);
});
