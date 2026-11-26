// @vitest-environment jsdom
import * as React from "react";
import { createRequire } from "node:module";
import { act } from "react";
import { within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WHOLE_LEARNER_GALLERY_FIXTURES } from "@aivo/content-pack/gallery";
import { WHOLE_LEARNER_VALUE_SCHEMAS, type ClientStep, type WholeLearnerSchema } from "@aivo/lesson-shell";
import { renderWithIntl, type IntlRender } from "@/test/render-with-intl";
import { DomainTaskPanel, type DomainTaskCtx } from "../index";

const routerPush = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: routerPush }) }));

const require = createRequire(import.meta.url);
const nextRequire = createRequire(require.resolve("eslint-config-next"));
const a11yRequire = createRequire(nextRequire.resolve("eslint-plugin-jsx-a11y"));
const axe = a11yRequire("axe-core") as { run: (element: HTMLElement, options: unknown) => Promise<{ violations: { id: string; nodes: unknown[] }[] }> };
const renders: IntlRender[] = [];
afterEach(() => { renders.splice(0).forEach(r => r.unmount()); document.documentElement.removeAttribute("data-sensory"); vi.restoreAllMocks(); });
const fixture = (schema: string) => WHOLE_LEARNER_GALLERY_FIXTURES.find(f => f.schema === schema)!;
const stepFor = (schema: string, payload?: unknown) => ({ ...fixture(schema).step, ...(payload ? { domainTask: { ...fixture(schema).step.domainTask, payload } } : {}) }) as unknown as ClientStep;
async function mount(schema: string, options: Partial<DomainTaskCtx> = {}) {
  const onRespond = options.onRespond ?? vi.fn();
  const r = await renderWithIntl(<DomainTaskPanel register="g912" presentationMode="standard" step={stepFor(schema)} {...options} onRespond={onRespond} />);
  renders.push(r);
  return { ...r, onRespond, screen: within(r.container), user: userEvent.setup() };
}
const save = (container: HTMLElement) => container.querySelector<HTMLButtonElement>('[data-testid="whole-save"]')!;

describe("whole-learner surface contracts", () => {
  it.each(WHOLE_LEARNER_GALLERY_FIXTURES)("renders $schema across registers and functioning levels with real copy", async f => {
    const modes = ["standard", "supported", "low_verbal", "non_verbal", "pre_symbolic"] as const;
    for (const register of ["prek2", "g35", "g68", "g912"] as const) for (const mode of modes) {
      const r = await renderWithIntl(<DomainTaskPanel step={stepFor(f.schema)} register={register} presentationMode={mode} onRespond={vi.fn()} readAloud={vi.fn()} reducedMotion />);
      expect(r.container.querySelector(`[data-whole-schema="${f.schema}"]`)).not.toBeNull();
      expect(r.container.querySelector("[data-register-layout]")?.getAttribute("data-register-layout")).toBe(register);
      expect(r.container.querySelector('[aria-live="polite"]')).not.toBeNull();
      expect(r.intlErrors).toEqual([]);
      expect(r.container.textContent).not.toContain("general practice");
      r.unmount();
    }
  });

  it.each(WHOLE_LEARNER_GALLERY_FIXTURES)("$schema has an accessible initial state (axe)", async f => {
    const r = await mount(f.schema);
    const result = await axe.run(r.container, { rules: { "color-contrast": { enabled: false } } });
    expect(result.violations).toEqual([]);
  });

  it.each(WHOLE_LEARNER_GALLERY_FIXTURES)("$schema refuses malformed payloads without exposing a submit", async f => {
    const r = await mount(f.schema, { step: stepFor(f.schema, {}) });
    expect(r.container.textContent).toContain("This activity is not ready to open");
    expect(save(r.container)).toBeNull();
    expect(r.onRespond).not.toHaveBeenCalled();
  });

  it.each(WHOLE_LEARNER_GALLERY_FIXTURES)("$schema submits the value contract without a local verdict", async f => {
    const respond = vi.fn().mockResolvedValue({ result: "incorrect" });
    const r = await mount(f.schema, { onRespond: respond });
    if (["HAR-CHECK@v1", "VIG-FEEL@v1", "VIG-BODY@v1", "VIG-LIT@v1"].includes(f.schema)) await r.user.click(r.container.querySelector<HTMLButtonElement>("[data-whole-choice]")!);
    if (f.schema === "CAD-CHORD@v1") {
      for (let n = 1; n <= 3; n++) { await r.user.click(r.screen.getByRole("button", { name: new RegExp(`^Bar ${n}`) })); await r.user.click(r.screen.getByRole("button", { name: /^I(?: — selected)?$/ })); }
    }
    if (f.schema === "CAD-LISTEN@v1") await r.user.click(r.screen.getByRole("button", { name: "Tag this segment" }));
    expect(save(r.container).disabled).toBe(false);
    await r.user.click(save(r.container));
    expect(respond).toHaveBeenCalledTimes(1);
    const value = respond.mock.calls[0][0];
    expect(WHOLE_LEARNER_VALUE_SCHEMAS[f.schema as WholeLearnerSchema].safeParse(value).success).toBe(true);
    expect(r.container.querySelector("[data-correct]")).toBeNull();
    expect(r.container.textContent).not.toMatch(/\b(correct|incorrect)\b/i);
    expect(r.intlErrors).toEqual([]);
  });

  it("offers at most four picture choices in prek2, pages without losing selections, and supports keyboard", async () => {
    const options = Array.from({ length: 7 }, (_, i) => ({ id: `f${i}`, label: `Feeling ${i}`, glyph: String(i) }));
    const hear = vi.fn();
    const r = await mount("HAR-CHECK@v1", { register: "prek2", step: stepFor("HAR-CHECK@v1", { scale: "faces", options }), readAloud: hear });
    expect(r.container.querySelectorAll("[data-whole-choice]")).toHaveLength(4);
    await r.user.click(r.screen.getByRole("button", { name: /Feeling 0/ }));
    await r.user.keyboard("{ArrowDown}{Enter}");
    expect(hear).toHaveBeenLastCalledWith("Feeling 1");
    await r.user.click(r.screen.getByRole("button", { name: "More choices" }));
    expect(r.container.querySelectorAll("[data-whole-choice]")).toHaveLength(3);
    await r.user.click(r.screen.getByRole("button", { name: "Back" }));
    expect(r.screen.getByRole("button", { name: /Feeling 1/ }).getAttribute("aria-pressed")).toBe("true");
    await r.user.click(save(r.container));
    expect(r.onRespond).toHaveBeenCalledWith({ optionId: "f1", shareWithAdult: false });
  });

  it.each(["HAR-CHECK@v1", "HAR-GOAL@v1", "MUSE-CRIT@v1"])("%s is private by default, and sharing requires an explicit choice", async schema => {
    const r = await mount(schema);
    expect((r.screen.getByRole("checkbox") as HTMLInputElement).checked).toBe(false);
    if (schema === "HAR-CHECK@v1") await r.user.click(r.screen.getByRole("button", { name: /^Calm/ }));
    await r.user.click(save(r.container));
    expect(r.onRespond).toHaveBeenLastCalledWith(expect.objectContaining({ shareWithAdult: false }));
    await r.user.click(r.screen.getByRole("checkbox"));
    await r.user.click(save(r.container));
    expect(r.onRespond).toHaveBeenLastCalledWith(expect.objectContaining({ shareWithAdult: true }));
    expect(r.container.textContent).not.toMatch(/\b(correct|incorrect)\b/i);
  });

  it("keeps work after an error and opens the neutral hint ladder", async () => {
    const respond = vi.fn().mockRejectedValue(new Error("offline"));
    const r = await mount("COMP-PLAN@v1", { onRespond: respond });
    await r.user.click(r.screen.getByRole("button", { name: /Notebook/ }));
    await r.user.click(save(r.container));
    expect(r.container.querySelector('[data-testid="d02-submit-unconfirmed"]')).not.toBeNull();
    expect(r.screen.getByRole("button", { name: /Notebook/ }).getAttribute("aria-pressed")).toBe("true");
    await r.user.click(r.screen.getByText("Support and hints"));
    for (let i = 0; i < 3; i++) await r.user.click(r.screen.getByRole("button", { name: "Show another hint" }));
    expect(r.container.textContent).toContain("explore another approach");
    expect(r.container.textContent).not.toMatch(/\b(correct|incorrect)\b/i);
    await r.user.click(save(r.container));
    expect(respond).toHaveBeenLastCalledWith({ selectedIds: ["a"] });
  });

  it("reuses the existing Harmony support route without implicitly sharing a reflection", async () => {
    const r = await mount("HAR-CHECK@v1");
    await r.user.click(r.screen.getByRole("button", { name: "Open the calm and trusted-adult support space" }));
    expect(routerPush).toHaveBeenCalledWith("/learner/calm?from=harmony");
    expect((r.screen.getByRole("checkbox") as HTMLInputElement).checked).toBe(false);
    expect(r.onRespond).not.toHaveBeenCalled();
  });

  it("reorders routines with tap-tap and the keyboard, with no local check control", async () => {
    const r = await mount("COMP-ROUT@v1");
    await r.user.click(r.screen.getByRole("button", { name: "Choose materials, 1" }));
    await r.user.click(r.screen.getByRole("button", { name: "Put materials away, 2" }));
    await r.user.click(save(r.container));
    expect(r.onRespond).toHaveBeenLastCalledWith({ order: ["b", "a"] });
    await r.user.click(r.screen.getByRole("button", { name: "Choose materials, 2" }));
    await r.user.keyboard("{ArrowUp}");
    await r.user.click(save(r.container));
    expect(r.onRespond).toHaveBeenLastCalledWith({ order: ["a", "b"] });
    expect(r.screen.queryByRole("button", { name: /^Check/ })).toBeNull();
  });

  it.each(["standard", "non_verbal"] as const)("sorts through tap-place or switch controls (%s)", async presentationMode => {
    const r = await mount("COMP-SORT@v1", { presentationMode });
    if (presentationMode === "standard") {
      await r.user.click(r.screen.getByRole("button", { name: /Put materials away/ }));
      await r.user.click(r.screen.getByRole("button", { name: "Ready" }));
    } else {
      const kit = r.container.querySelector('section[aria-label] section[aria-label]') ?? r.container;
      const scope = within(kit as HTMLElement);
      const select = scope.getAllByRole("button", { name: "Select" })[0];
      const next = scope.getAllByRole("button", { name: "Next choice" })[0];
      await r.user.click(select);
      await r.user.click(next);
      await r.user.click(select);
    }
    await r.user.click(save(r.container));
    expect(r.onRespond).toHaveBeenLastCalledWith({ assignments: { a: "ready" } });
    expect(r.container.textContent).toContain("Put materials away: Ready");
  });

  it("stops immediately even during a pending send and never restarts on rerender or version toggles", async () => {
    let resolve!: () => void;
    const respond = vi.fn().mockImplementationOnce(() => new Promise<void>(r => { resolve = r; })).mockResolvedValue(undefined);
    const r = await mount("VIG-MOVE@v1", { onRespond: respond });
    expect(r.screen.getByRole("button", { name: /^Seated/ }).getAttribute("aria-pressed")).toBe("true");
    await r.user.click(r.screen.getByRole("button", { name: "Standing" }));
    await r.user.click(r.screen.getByRole("button", { name: "Count a comfortable movement" }));
    await r.user.click(save(r.container));
    await r.user.click(r.screen.getByRole("button", { name: "It hurts / stop" }));
    expect(r.container.textContent).toContain("Rest and tell a grown-up or trusted adult");
    await r.user.click(r.screen.getByRole("button", { name: /^Seated/ }));
    await r.user.click(r.screen.getByRole("button", { name: "Count a comfortable movement" }));
    await act(async () => resolve());
    await r.rerender(<DomainTaskPanel register="g912" reducedMotion step={stepFor("VIG-MOVE@v1")} onRespond={respond} />);
    await r.user.click(save(r.container));
    expect(respond).toHaveBeenLastCalledWith({ movementId: "reach", variant: "standing", reps: 1, stoppedForPain: true });
  });

  it.each([undefined, false])("blocks sensitive content without approval (%s), including prompt audio and submission", async districtApproved => {
    const payload = { ...fixture("VIG-LIT@v1").step.domainTask.payload, sensitivity: "sensitive", districtApproved, info: "Restricted info", topic: "Restricted topic" };
    const hear = vi.fn();
    const r = await mount("VIG-LIT@v1", { register: "prek2", step: { ...stepFor("VIG-LIT@v1", payload), prompt: "Restricted prompt" }, readAloud: hear });
    expect(r.container.textContent).not.toContain("Restricted");
    expect(r.container.querySelector('[data-testid="domain-audio-first"]')).toBeNull();
    expect(save(r.container)).toBeNull();
    await r.user.click(r.screen.getByRole("button", { name: "Explore a general wellbeing alternative" }));
    expect(r.container.textContent).toContain("No answer is needed here");
    expect(r.onRespond).not.toHaveBeenCalled();
    expect(hear).not.toHaveBeenCalled();
    expect((await axe.run(r.container, { rules: { "color-contrast": { enabled: false } } })).violations).toEqual([]);
  });

  it("opens explicitly district-approved literacy and refuses malformed activity data without a submit", async () => {
    const payload = { ...fixture("VIG-LIT@v1").step.domainTask.payload, sensitivity: "sensitive", districtApproved: true };
    const r = await mount("VIG-LIT@v1", { step: stepFor("VIG-LIT@v1", payload) });
    expect(r.container.textContent).toContain("A trusted adult can help find a reliable source");
    await r.rerender(<DomainTaskPanel step={stepFor("VIG-LIT@v1", { options: [] })} onRespond={r.onRespond} />);
    expect(r.container.textContent).toContain("This activity is not ready to open");
    expect(save(r.container)).toBeNull();
  });

  it("places art by keyboard and tap, describes every cell, and accepts description-only work", async () => {
    const r = await mount("MUSE-STUDIO@v1");
    const cells = r.screen.getAllByRole("gridcell");
    await act(async () => cells[0].focus());
    await r.user.keyboard("{ArrowRight}{Enter}");
    await r.user.click(cells[5]);
    await r.user.click(save(r.container));
    expect(r.onRespond).toHaveBeenLastCalledWith({ elements: [expect.objectContaining({ x: 1, y: 0, kind: "shape" }), expect.objectContaining({ x: 1, y: 1 })], description: "" });
    expect(r.container.querySelectorAll('[role="gridcell"] svg')).toHaveLength(2);
    expect(r.screen.getByRole("grid").getAttribute("aria-describedby")).toBeTruthy();
  });

  it("builds form labels, not segment IDs, and provides transcript and haptic alternatives", async () => {
    const r = await mount("CAD-LISTEN@v1");
    expect(r.container.textContent).toContain("A short repeated motif");
    expect(r.container.textContent).toContain("Optional two gentle taps");
    await r.user.click(r.screen.getByRole("button", { name: "B" }));
    await r.user.click(r.screen.getByRole("button", { name: "Tag this segment" }));
    await r.user.click(save(r.container));
    expect(r.onRespond).toHaveBeenLastCalledWith({ form: ["B"] });
  });

  it("places pitch/duration notes in the staff grid and retains them after a server not-yet result", async () => {
    const r = await mount("CAD-STAFF@v1", { onRespond: vi.fn().mockResolvedValue({ result: "incorrect" }) });
    await r.user.click(r.screen.getByRole("button", { name: "2 quarter-note beats" }));
    await r.user.click(r.screen.getByRole("button", { name: "Place or replace D at beat 1" }));
    await r.user.click(r.screen.getByRole("button", { name: "Place or replace E at beat 3" }));
    await r.user.click(save(r.container));
    expect(r.onRespond).toHaveBeenLastCalledWith({ measures: [{ description: expect.any(String), notes: [{ pitch: "D", duration: 2 }, { pitch: "E", duration: 2 }] }] });
    expect(r.screen.getByRole("button", { name: "Place or replace E at beat 3" }).getAttribute("aria-pressed")).toBe("true");
    expect(r.container.textContent).not.toMatch(/\b(correct|incorrect)\b/i);
  });

  it("groups named patterned swatches by tap-tap and keeps the grouping private and unscored", async () => {
    const r = await mount("MUSE-COLOR@v1");
    await r.user.click(r.screen.getByRole("button", { name: "Amber · Diagonal lines" }));
    await r.user.type(r.screen.getByLabelText("Name a group"), "My connection");
    await r.user.click(r.screen.getByRole("button", { name: "Create this group" }));
    await r.user.click(r.screen.getByRole("button", { name: "My connection" }));
    await r.user.click(save(r.container));
    expect(r.onRespond).toHaveBeenLastCalledWith({ groups: { "My connection": ["a"] }, reflection: "" });
    expect(r.container.textContent).toContain("My connection: Amber");
    expect(r.container.textContent).not.toMatch(/\b(correct|incorrect)\b/i);
  });

  it("formats integer minor-unit money for decimal-comma locales without converting the response to floats", async () => {
    const respond = vi.fn();
    const r = await renderWithIntl(<DomainTaskPanel presentationMode="standard" register="g912" step={stepFor("COMP-CHANGE@v1")} onRespond={respond} />, { locale: "de" });
    renders.push(r);
    expect(r.container.textContent).toContain("0,75");
    const user = userEvent.setup();
    await user.click(r.container.querySelector('[data-whole-choice="25"]')!);
    await user.click(save(r.container));
    expect(respond).toHaveBeenLastCalledWith({ selected: [25] });
    await user.click(within(r.container).getByRole("button", { name: /^0,25\s+\$ entfernen, Element 1$/u }));
    await user.click(save(r.container));
    expect(respond).toHaveBeenLastCalledWith({ selected: [] });
  });

  it("makes CAD-BEAT numbered visual steps and guards optional haptics in calm/reduced-motion", async () => {
    const vibrate = vi.fn();
    Object.defineProperty(navigator, "vibrate", { configurable: true, value: vibrate });
    const respond = vi.fn();
    const step = { id: "beat", prompt: "Beat", domainTask: { schema: "CAD-BEAT@v1", scored: true, payload: { beats: 4 } } } as unknown as ClientStep;
    const r = await renderWithIntl(<DomainTaskPanel register="prek2" step={step} onRespond={respond} />);
    renders.push(r);
    const user = userEvent.setup();
    const scope = within(r.container);
    await user.click(scope.getByRole("checkbox"));
    document.documentElement.dataset.sensory = "calm";
    await user.click(r.container.querySelector('[data-testid="cadence-tap"]')!);
    expect(vibrate).not.toHaveBeenCalled();
    expect(r.container.querySelector('[data-beat-pulse="true"]')?.textContent).toBe("1");
    document.documentElement.dataset.sensory = "standard";
    await user.click(r.container.querySelector('[data-testid="cadence-tap"]')!);
    expect(vibrate).toHaveBeenCalledWith(30);
    await r.rerender(<DomainTaskPanel register="prek2" reducedMotion step={step} onRespond={respond} />);
    await user.click(r.container.querySelector('[data-testid="cadence-tap"]')!);
    expect(vibrate).toHaveBeenCalledTimes(1);
    expect(r.container.querySelector('[data-testid="cadence-count"]')?.textContent).toContain("3");
    expect(r.intlErrors).toEqual([]);
    delete (navigator as Partial<Navigator>).vibrate;
  });
});
