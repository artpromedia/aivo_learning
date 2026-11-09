// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ContextSwitcher } from "./HomeContextHeader";

describe("ContextSwitcher keyboard behavior", () => {
  afterEach(cleanup);
  it("selects an option with arrow keys and Enter", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <ContextSwitcher
        options={[{ id: "a", label: "Learner A" }, { id: "b", label: "Learner B" }]}
        activeId="a"
        onChange={onChange}
        label="Switch learner"
      />,
    );
    await user.click(screen.getByRole("button", { name: "Switch learner" }));
    expect(document.activeElement).toBe(screen.getByRole("option", { name: /Learner A/ }));
    await user.keyboard("{ArrowDown}{Enter}");
    expect(onChange).toHaveBeenCalledWith("b");
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("Escape closes the listbox and restores focus to the trigger", async () => {
    const user = userEvent.setup();
    render(
      <ContextSwitcher
        options={[{ id: "a", label: "Learner A" }, { id: "b", label: "Learner B" }]}
        activeId="a"
        onChange={() => undefined}
        label="Switch learner"
        manageAction={<button type="button">Manage learners</button>}
      />,
    );
    const trigger = screen.getByRole("button", { name: "Switch learner" });
    await user.click(trigger);
    expect(screen.getByRole("listbox").contains(screen.getByRole("button", { name: "Manage learners" }))).toBe(false);
    await user.keyboard("{Escape}");
    expect(document.activeElement).toBe(trigger);
    expect(screen.queryByRole("listbox")).toBeNull();
  });
});
