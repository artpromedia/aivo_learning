// @vitest-environment jsdom
import * as React from "react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { GoalLessonContextSkillWire, GoalLessonContextWire } from "@/lib/api/iepCanonical";
import en from "../../../messages/en.json";
import de from "../../../messages/de.json";
import { LessonPracticeCard } from "./LessonPracticeCard";

const read = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/iepCanonical", () => ({ getGoalLessonContext: read }));

const skill: GoalLessonContextSkillWire = {
  skillGraphId: "graph", skillId: "skill", title: "Read a number line", estimate: 0.678,
  computedAt: "2026-12-10T14:00:00Z", independentCompletions30d: 4, lastPracticedAt: "2026-12-08T12:00:00Z",
};
const copy = en.goalLessonPractice;
const success = (data: GoalLessonContextWire) => ({ status: "success", data });
function card(goalId = "g1", locale = "en") {
  return (
    <NextIntlClientProvider
      locale={locale}
      timeZone="UTC"
      messages={{ goalLessonPractice: locale === "de" ? de.goalLessonPractice : copy }}
    >
      <LessonPracticeCard goalId={goalId} />
    </NextIntlClientProvider>
  );
}

afterEach(() => {
  cleanup();
  read.mockReset();
});

describe("LessonPracticeCard", () => {
  it("uses the sentence-case heading and keeps the progress disclaimer separate", async () => {
    read.mockResolvedValue(success({ status: "ready", skills: [skill] }));
    render(card());
    const region = await screen.findByRole("region");
    expect(within(region).getByRole("heading", { level: 2 }).textContent).toBe("Lesson practice context (estimate)");
    expect(region.querySelector("p")?.textContent).toBe(
      "Estimate from independent AIVO lessons. It does not count toward IEP goal progress or progress reports.",
    );
  });

  it("labels each model estimate and keeps missing data distinct from a genuine zero", async () => {
    read.mockResolvedValue(success({
      status: "ready",
      skills: [
        skill,
        { ...skill, skillId: "second", title: "Divide a line", estimate: 0, independentCompletions30d: 0 },
        { ...skill, skillId: "third", title: "Mark halves", estimate: null, lastPracticedAt: null, independentCompletions30d: 0 },
      ],
    }));
    render(card());
    const region = await screen.findByRole("region", { name: copy.title });
    expect(region.classList.contains("print:hidden")).toBe(true);
    expect(region.textContent).toContain(copy.description);
    const rows = within(region).getAllByRole("listitem");
    expect(rows).toHaveLength(3);
    expect(rows[0]!.textContent).toContain(skill.title);
    expect(within(rows[0]!).getByText(copy.estimate).nextElementSibling?.textContent).toBe("68%");
    expect(within(rows[0]!).getByText(copy.completions).nextElementSibling?.textContent).toBe("4");
    expect(rows[0]!.querySelector("time")?.textContent).toBe("Dec 8, 2026");
    expect(rows[1]!.textContent).toContain("0%");
    expect(rows[2]!.textContent).toContain(copy.noEstimate);
    expect(rows[2]!.textContent).toContain(copy.noDate);
    expect(rows[2]!.textContent).not.toContain("%");
    expect(region.textContent).not.toMatch(/on track|below expected|target|↑|↓/i);
  });

  it("formats the date and percentage for the active locale", async () => {
    read.mockResolvedValue(success({ status: "ready", skills: [skill] }));
    render(card("g1", "de"));
    const region = await screen.findByRole("region", { name: de.goalLessonPractice.title });
    expect(region.textContent).toMatch(/68\s%/);
    expect(region.querySelector("time")?.textContent).toBe("08.12.2026");
  });

  it("gives one empty-state line instead of inventing a score", async () => {
    read.mockResolvedValue(success({ status: "no_lesson_data", skills: [skill] }));
    render(card());
    await screen.findByText(copy.empty);
    expect(screen.queryByRole("list")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByText(copy.description)).toBeNull();
  });

  it.each(["no_serving_skill_ref", "already_measured_in_mastery_probability", "consent_or_hold"] as const)(
    "renders nothing for not_applicable (%s)",
    async (reason) => {
      read.mockResolvedValue(success({ status: "not_applicable", reason, skills: [] }));
      const { container } = render(card());
      await act(async () => {});
      expect(read).toHaveBeenCalledWith("g1");
      expect(container.innerHTML).toBe("");
    },
  );

  it("retries only the lesson read and never shows its reason", async () => {
    read.mockResolvedValueOnce(success({ status: "unavailable", reason: "service_unavailable", skills: [skill] }))
      .mockResolvedValueOnce(success({ status: "ready", skills: [{ ...skill, estimate: 1 }] }));
    render(card());
    const retry = await screen.findByRole("button", { name: copy.retry });
    expect(screen.getByRole("status").textContent).toBe(copy.unavailable);
    expect(document.body.textContent).not.toContain("service_unavailable");
    expect(screen.queryByText(skill.title)).toBeNull();
    fireEvent.click(retry);
    await screen.findByText(skill.title);
    expect(screen.getByText(copy.estimate).nextElementSibling?.textContent).toBe("100%");
    expect(read.mock.calls).toEqual([["g1"], ["g1"]]);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("uses the same generic message for a failed request or a rejected read", async () => {
    read.mockResolvedValueOnce({ status: "error", message: "private" }).mockRejectedValueOnce(new Error("private"));
    render(card());
    fireEvent.click(await screen.findByRole("button", { name: copy.retry }));
    await screen.findByText(copy.unavailable);
    expect(read).toHaveBeenCalledTimes(2);
    expect(document.body.textContent).not.toContain("private");
  });

  it("ignores a late response after the goal changes", async () => {
    let finish!: (value: unknown) => void;
    read.mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }))
      .mockResolvedValueOnce(success({ status: "no_lesson_data", skills: [] }));
    const { rerender } = render(card());
    rerender(card("g2"));
    await screen.findByText(copy.empty);
    await act(async () => finish(success({ status: "ready", skills: [skill] })));
    expect(screen.queryByText(skill.title)).toBeNull();
    expect(screen.getByText(copy.empty)).toBeTruthy();
  });

  it.each(["ar", "de", "en", "es", "fr", "hi", "ja", "ko", "pt", "zh"])("has all copy in %s", (locale) => {
    const messages = JSON.parse(readFileSync(resolve(__dirname, `../../../messages/${locale}.json`), "utf8"));
    for (const key of Object.keys(copy)) {
      expect(messages.goalLessonPractice[key]?.trim().length).toBeGreaterThan(0);
    }
  });
});
