// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { AdultPatternsGallery } from "../adult-patterns/AdultPatternsGallery";

afterEach(cleanup);

it("renders record, evidence, decisions and form components", () => {
  render(<AdultPatternsGallery locale="en" />);
  const section = screen.getByRole("region", { name: "Adult workspaces" });
  expect(within(section).getByRole("tablist")).toBeTruthy();
  expect(within(section).getByRole("radiogroup")).toBeTruthy();
  expect(within(section).getByRole("group", { name: "Proposal decision" })).toBeTruthy();
  expect(within(section).getByRole("textbox", { name: "Session note" })).toBeTruthy();
});

it.each(["en", "es", "pt", "de", "fr", "ar", "ja", "ko", "zh", "hi"])(
  "renders localized data with a visible record and four explicit choices in %s",
  (locale) => {
    const { container } = render(<AdultPatternsGallery locale={locale} />);
    const gallery = container.querySelector("#adult-patterns")!;
    expect(gallery.getAttribute("lang")).toEqual(locale);
    expect(gallery.getAttribute("dir")).toBe(locale === "ar" ? "rtl" : "ltr");
    expect(gallery.querySelector('[aria-current="step"]')?.textContent).toBeTruthy();
    expect(gallery.querySelector("time")?.dateTime).toBe("2026-12-14T09:30:00.000Z");
    expect(screen.getAllByRole("radio")).toHaveLength(4);
    expect(screen.queryByRole("radio", { checked: true })).toBeNull();
    expect(screen.getAllByRole("tab")).toHaveLength(2);
    expect(screen.getByRole("combobox").children).toHaveLength(9);
    expect(gallery.textContent).not.toMatch(/undefined|NaN|Invalid Date/);
  },
);

it("keeps unobserved opportunities out of the bar while retaining them in the evidence table", async () => {
  const { container } = render(<AdultPatternsGallery locale="en" />);
  const plot = container.querySelector("figure")!;
  expect(plot.querySelectorAll("span[style]")).toHaveLength(3);
  fireEvent.click(screen.getByRole("radio", { name: "Not yet observed" }));
  fireEvent.click(screen.getByRole("button", { name: "Record trial" }));
  await screen.findByRole("button", { name: "Undo" });
  expect(plot.querySelectorAll("span[style]")).toHaveLength(3);
  fireEvent.click(screen.getByRole("button", { name: "Table" }));
  const table = screen.getByRole("table");
  expect(within(table).getAllByRole("columnheader")).toHaveLength(6);
  expect(within(table).getAllByRole("rowheader")).toHaveLength(6);
  expect(within(table).getAllByText("Not yet observed")).toHaveLength(2);
  fireEvent.click(screen.getByRole("button", { name: "Undo" }));
  await screen.findByText("Entry undone");
  expect(within(table).getAllByRole("rowheader")).toHaveLength(5);
});

it("keeps ready data only for stale and partial read states and supports retry", () => {
  render(<AdultPatternsGallery locale="en" />);
  const card = within(screen.getByRole("region", { name: "Data states" }));
  const state = card.getByRole("combobox");
  for (const value of [
    "loading",
    "partial",
    "stale",
    "empty",
    "not_measured",
    "not_enabled",
    "permission_limited",
    "unavailable",
  ]) {
    fireEvent.change(state, { target: { value } });
    expect(!!card.queryByText("Due soon")).toBe(["partial", "stale"].includes(value));
  }
  fireEvent.click(card.getByRole("button", { name: "Retry" }));
  expect(card.getByText("Due soon")).toBeTruthy();
});

it("keeps a draft during local autosave", async () => {
  render(<AdultPatternsGallery locale="en" />);
  const note = screen.getByRole("textbox", { name: "Session note" });
  fireEvent.change(note, { target: { value: "Turn after a prompt" } });
  expect(screen.getByText("Unsaved changes")).toBeTruthy();
  await screen.findByText("Saved in this preview");
  expect(screen.getByDisplayValue("Turn after a prompt")).toBe(note);
});
