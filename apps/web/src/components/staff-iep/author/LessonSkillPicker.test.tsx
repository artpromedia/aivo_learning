// @vitest-environment jsdom
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import ja from "../../../../messages/ja.json";
import en from "../../../../messages/en.json";
import type { GoalSkillRefWire } from "../decide/canonicalWire";
import { LessonSkillPicker } from "./LessonSkillPicker";

const { list, resolve } = vi.hoisted(() => ({ list: vi.fn(), resolve: vi.fn() }));
vi.mock("@/lib/api/iepCanonical", () => ({
  listPlanServingSkills: list,
  resolvePlanServingSkillRefs: resolve,
}));

const goals = en.staffIep.author.edit.goals;
const t = goals.picker;
const ref = { skillGraphId: "ccss-math-1-8", skillId: "ccss-math.3.NF.A.1" };
const skill = {
  ...ref, title: "Understand unit fractions", gradeBand: "3", subject: "math",
  standardCodes: ["CCSS-Math:3.NF.A.1"],
};
const legacy = { skillGraphId: "earlier graph", skillId: "fraction practice" };
const success = <T,>(data: T) => ({ status: "success", data });
const failure = { status: "error", error: { code: "SERVICE_UNREACHABLE", message: "Technical details" } };
const page = (skills = [skill], offset = 0, total = skills.length) =>
  success({ skills, offset, total, limit: 10, gradeBands: ["3", "4"], subjects: ["math", "ela"] });

function mount(initial: GoalSkillRefWire[] = [], readOnly = false, locale: "en" | "ja" = "en") {
  const changed = vi.fn();
  function Editor() {
    const [value, setValue] = useState(initial);
    return (
      <LessonSkillPicker planId="p1" value={value} readOnly={readOnly}
        onChange={(refs) => { setValue(refs); changed(refs); }} />
    );
  }
  render(
    <NextIntlClientProvider locale={locale} timeZone="UTC" messages={{ staffIep: locale === "ja" ? ja.staffIep : en.staffIep }}>
      <Editor />
    </NextIntlClientProvider>,
  );
  return changed;
}

const button = (name: string) => screen.getByRole("button", { name });
const search = () => screen.getByRole("searchbox", { name: t.search });
const results = () => within(screen.getByRole("list", { name: t.results }));
const tick = () => act(async () => { await vi.advanceTimersByTimeAsync(250); });

beforeEach(() => { list.mockResolvedValue(page()); });
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.resetAllMocks();
});

describe("LessonSkillPicker", () => {
  it("reads only on opening and announces loading and an empty result", async () => {
    list.mockResolvedValue(page([]));
    mount();
    expect(list).not.toHaveBeenCalled();
    expect(resolve).not.toHaveBeenCalled();
    expect(screen.queryByRole("textbox")).toBeNull();
    fireEvent.click(button(goals.addSkill));
    expect(screen.getByText(t.loading).getAttribute("role")).toBe("status");
    expect((await screen.findByText(t.none)).getAttribute("role")).toBe("status");
    expect(screen.queryByRole("list", { name: t.results })).toBeNull();
  });

  it("retries a failed list read without changing the selection", async () => {
    list.mockResolvedValueOnce(failure);
    const changed = mount();
    fireEvent.click(button(goals.addSkill));
    expect(await screen.findByText(t.unavailable)).toBeTruthy();
    expect(screen.queryByText(failure.error.message)).toBeNull();
    fireEvent.click(button(t.retry));
    expect(await screen.findByText(skill.title)).toBeTruthy();
    expect(list.mock.calls[1]).toEqual(list.mock.calls[0]);
    expect(changed).not.toHaveBeenCalled();
  });

  it("names the filters and result rows, sorts grades and sends the original codes", async () => {
    const bands = ["1", "10", "11", "12", "2", "3", "4", "5", "6", "7", "8", "9", "ADULT", "K", "PRE_K"];
    const skills = ["PRE_K", "K", "ADULT"].map((gradeBand) => ({ ...skill, gradeBand, skillId: gradeBand }));
    list.mockResolvedValue(success({
      ...page(skills).data, gradeBands: bands, subjects: ["pe_health", "sel", "stem_engineering"],
    }));
    mount();
    fireEvent.click(button(goals.addSkill));
    const rows = within(await screen.findByRole("list", { name: t.results }));
    const subject = screen.getByRole("combobox", { name: t.subject }) as HTMLSelectElement;
    const grade = screen.getByRole("combobox", { name: t.band }) as HTMLSelectElement;
    expect(Array.from(subject.options, (option) => option.text)).toEqual([
      t.allSubjects, "Physical education and health", "Social and emotional learning", "STEM and engineering",
    ]);
    expect(Array.from(grade.options, (option) => option.text)).toEqual([
      t.allBands, "Pre-K", "Kindergarten", ...Array.from({ length: 12 }, (_, i) => `Grade ${i + 1}`), "Adult",
    ]);
    for (const name of ["Pre-K", "Kindergarten", "Adult"]) {
      expect(rows.getByText(`${name} ·`)).toBeTruthy();
    }
    fireEvent.change(subject, { target: { value: "pe_health" } });
    fireEvent.change(grade, { target: { value: "PRE_K" } });
    await screen.findByRole("list", { name: t.results });
    expect(list).toHaveBeenLastCalledWith("p1", expect.objectContaining({ subject: "pe_health", gradeBand: "PRE_K" }));
    expect(bands[1]).toBe("10");
  });

  it("places the title before the action in Japanese accessible names", async () => {
    mount([], false, "ja");
    fireEvent.click(button(ja.staffIep.author.edit.goals.addSkill));
    const add = await screen.findByRole("button", { name: `${skill.title}を追加` });
    fireEvent.click(add);
    expect((button(`${skill.title}を選択済み`) as HTMLButtonElement).disabled).toBe(true);
    expect(button(`${skill.title}を置き換える`)).toBeTruthy();
    expect(button(`${skill.title}を削除`)).toBeTruthy();
  });


  it("sends filters and title or standard searches to the server and resets paging on change", async () => {
    vi.useFakeTimers();
    const first = Array.from({ length: 10 }, (_, n) => ({ ...skill, skillId: String(n), title: `Skill ${n}` }));
    list.mockResolvedValueOnce(page(first, 0, 11)).mockResolvedValueOnce(page([skill], 10, 11));
    mount();
    fireEvent.click(button(goals.addSkill));
    await tick();
    expect(results().getAllByRole("listitem")).toHaveLength(10);
    fireEvent.click(button(t.next));
    await tick();
    expect(list).toHaveBeenLastCalledWith("p1", expect.objectContaining({ offset: 10, limit: 10 }));
    expect(screen.getByText("Results 11–11 of 11").getAttribute("role")).toBe("status");
    expect((button(t.next) as HTMLButtonElement).disabled).toBe(true);

    fireEvent.change(screen.getByRole("combobox", { name: t.subject }), { target: { value: "math" } });
    await tick();
    expect(list).toHaveBeenLastCalledWith("p1", expect.objectContaining({ offset: 0, subject: "math" }));
    fireEvent.change(screen.getByRole("combobox", { name: t.band }), { target: { value: "3" } });
    for (const q of ["unit fractions", "3.NF.A.1"]) {
      fireEvent.change(search(), { target: { value: q } });
      await tick();
      expect(list).toHaveBeenLastCalledWith("p1", { subject: "math", gradeBand: "3", q, limit: 10, offset: 0 });
    }
  });

  it("ignores a slow response for an earlier search", async () => {
    vi.useFakeTimers();
    let finish!: (value: unknown) => void;
    list.mockImplementationOnce(() => new Promise((done) => { finish = done; }));
    mount();
    fireEvent.click(button(goals.addSkill));
    await tick();
    fireEvent.change(search(), { target: { value: "fractions" } });
    await tick();
    expect(results().getByText(skill.title)).toBeTruthy();
    await act(async () => finish(page([])));
    expect(results().getByText(skill.title)).toBeTruthy();
    expect(screen.queryByText(t.none)).toBeNull();
  });

  it("tabs from search to Add, announces the count and selection, and restores focus without duplicates", async () => {
    const user = userEvent.setup();
    const changed = mount();
    await user.tab();
    expect(document.activeElement).toBe(button(goals.addSkill));
    await user.keyboard("{Enter}");
    expect(document.activeElement).toBe(search());
    expect((await screen.findByText("Results 1–1 of 1")).getAttribute("role")).toBe("status");
    await user.tab();
    expect(document.activeElement).toBe(button(`${t.add} ${skill.title}`));
    const description = document.activeElement!.getAttribute("aria-describedby")!;
    expect(document.getElementById(description)?.textContent).toContain(skill.standardCodes[0]);
    await user.keyboard("{Enter}");
    expect(document.activeElement).toBe(search());
    expect(changed).toHaveBeenCalledWith([ref]);
    expect(screen.getByText(`Added ${skill.title}.`).getAttribute("role")).toBe("status");
    const selected = button(`${t.selected} ${skill.title}`) as HTMLButtonElement;
    expect(selected.disabled).toBe(true);
    await user.click(selected);
    expect(changed).toHaveBeenCalledTimes(1);
    await user.click(button(t.close));
    expect(screen.getByText(/Grade 3/)).toBeTruthy();
    expect(screen.getByText(skill.standardCodes[0])).toBeTruthy();
    expect(screen.queryByText(ref.skillId)).toBeNull();
    expect(resolve).not.toHaveBeenCalled();
  });

  it("distinguishes a failed lookup from a confirmed old reference, preserving the original ids", async () => {
    resolve.mockResolvedValueOnce(failure).mockResolvedValueOnce(success({
      resolved: [{ ...legacy, valid: false, title: null, gradeBand: null, subject: null, standardCodes: [] }],
    }));
    const changed = mount([legacy]);
    expect(await screen.findByText(t.unverified)).toBeTruthy();
    expect(screen.queryByText(t.legacyHint)).toBeNull();
    fireEvent.click(button(t.retry));
    expect(await screen.findByText(t.legacyHint)).toBeTruthy();
    expect(resolve).toHaveBeenLastCalledWith("p1", [legacy]);
    expect(screen.getByText(`${legacy.skillGraphId} / ${legacy.skillId}`, { selector: "bdi" })).toBeTruthy();
    expect(changed).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /^Remove\b/ }));
    expect(changed).toHaveBeenCalledWith([]);
  });

  it("preserves both copies of a legacy link when replacement is cancelled", async () => {
    const row = { ...legacy, valid: false, title: null, gradeBand: null, subject: null, standardCodes: [] };
    resolve.mockResolvedValue(success({ resolved: [row, row] }));
    const changed = mount([legacy, legacy]);
    const buttons = await screen.findAllByRole("button", { name: /^Replace\b/ });
    fireEvent.click(buttons[1]);
    await screen.findByText(skill.title);
    fireEvent.click(button(goals.cancel));
    expect(changed).not.toHaveBeenCalled();
    expect(screen.getAllByText(t.legacyHint)).toHaveLength(2);
    fireEvent.click(screen.getAllByRole("button", { name: /^Remove\b/ })[1]);
    expect(changed).toHaveBeenCalledWith([legacy]);
  });

  it("resolves existing skills in read-only mode with no editing or list access", async () => {
    resolve.mockResolvedValue(success({ resolved: [{ ...skill, valid: true }] }));
    mount([ref], true);
    expect(await screen.findByText(skill.title)).toBeTruthy();
    expect(screen.getByText(skill.standardCodes[0])).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByRole("searchbox")).toBeNull();
    expect(list).not.toHaveBeenCalled();
  });
});
