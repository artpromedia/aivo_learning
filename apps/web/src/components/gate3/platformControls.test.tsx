// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import {
  CompareFractions,
  Directory,
  PadChooser,
  ProfileExample,
} from "./platformControls";

afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

function choose(name: string) {
  fireEvent.click(screen.getByRole("button", { name }));
}

it("distinguishes lesson observations from a parent note", () => {
  render(<ProfileExample />);
  expect(screen.getByText(/Lesson activity/)).toBeTruthy();
  choose("Where a hint helped");
  expect(screen.getByText("Four equal shares")).toBeTruthy();
  choose("What to check");
  expect(screen.getByText(/Parent note/)).toBeTruthy();
  expect(screen.queryByText(/Lesson activity/)).toBeNull();
});

it("offers another attempt at the pizza comparison", () => {
  render(<CompareFractions />);
  choose("Two thirds");
  expect(screen.getByRole("status").textContent).toContain(
    "Compare the empty spaces",
  );
  choose("Three quarters");
  expect(screen.getByRole("status").textContent).toContain(
    "Three quarters is more",
  );
  expect(
    screen
      .getByRole("button", { name: "Two thirds" })
      .getAttribute("aria-pressed"),
  ).toBe("false");
});

it("filters tutor names and subjects, restores search focus on reset", () => {
  render(
    <Directory
      profiles={[
        {
          name: "Nova",
          slug: "nova",
          subject: "Mathematics",
          group: 1,
          tone: 0,
          title: "Equal shares",
        },
        {
          name: "Sage",
          slug: "sage",
          subject: "Reading",
          group: 2,
          tone: 1,
          title: "Clues",
        },
      ]}
    />,
  );
  const search = screen.getByRole("searchbox");
  fireEvent.change(search, { target: { value: "  MATH " } });
  expect(screen.getByRole("link").getAttribute("href")).toBe("/tutors/nova");
  choose("Language");
  expect(screen.getByText("No matching profiles")).toBeTruthy();
  choose("Clear filters");
  expect(document.activeElement).toBe(search);
  expect(screen.getAllByRole("link")).toHaveLength(2);
});

it("normalizes legacy swatches to production color IDs and respects a closed waitlist", () => {
  const finishes = [
    {
      id: "aivo-violet",
      name: "Violet",
      image: "/gate3/pad/hero-web-violet.webp",
      swatch: "purple",
      alias: "violet",
    },
    {
      id: "midnight-navy",
      name: "Navy",
      image: "/gate3/pad/hero-web-navy.webp",
      swatch: "navy",
      alias: "navy",
    },
  ];
  window.history.replaceState(null, "", "/aivo-pad?color=navy");
  const { rerender } = render(<PadChooser finishes={finishes} waitlist />);
  const waitlist = () =>
    screen.queryByRole("link", { name: "Join the free waitlist" });
  expect(waitlist()?.getAttribute("href")).toBe(
    "/aivo-pad/reserve?color=midnight-navy",
  );
  choose("Violet");
  expect(waitlist()?.getAttribute("href")).toBe(
    "/aivo-pad/reserve?color=aivo-violet",
  );
  expect(screen.getByRole("img").getAttribute("src")).toBe(finishes[0].image);
  rerender(<PadChooser finishes={finishes} waitlist={false} />);
  expect(waitlist()).toBeNull();
});
