// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import messages from "../../../../../messages/en.json";
import { Directory } from "./Directory";
import type { DirectoryResult } from "./read-directory";

afterEach(cleanup);

function show() {
  const searchAction = vi.fn(async (): Promise<DirectoryResult> => ({ state: "permission_limited" }));
  const { district, school, schoolLearners, dataGrid, deniedTitle, cols, statePanels } =
    messages.admin;
  const admin = {
    district: { pages: district.pages },
    school: { pages: school.pages },
    schoolLearners,
    dataGrid,
    deniedTitle,
    cols,
    statePanels,
  };
  render(
    <NextIntlClientProvider locale="en" messages={{ admin }} timeZone="UTC">
      <Directory
        district={false}
        locale="en"
        searchAction={searchAction}
        initial={{
          state: "ready",
          total: 2,
          pageCount: 1,
          readAt: "2026-12-01T10:00:00Z",
          previous: null,
          next: null,
          rows: ["Teacher B", "Teacher A"].map((name, i) => ({
            id: String(i),
            name,
            active: true,
            email: null,
            lastLoginAt: null,
          })),
        }}
      />
    </NextIntlClientProvider>,
  );
  return searchAction;
}

describe("staff table keyboard controls", () => {
  it("announces page-only sort and selection, and lets a user inspect selected rows", async () => {
    const user = userEvent.setup();
    show();
    const sort = screen.getByRole("button", { name: /sort by name/i });
    sort.focus();
    await user.keyboard("{Enter}");
    expect(screen.getAllByRole("rowheader")[0].textContent).toContain("Teacher A");
    expect(sort.closest("th")?.getAttribute("aria-sort")).toBe("ascending");
    screen.getByRole("checkbox", { name: /Teacher B/ }).focus();
    await user.keyboard(" ");
    expect(screen.getByRole("status").textContent).toContain("Selected · 1");
    screen.getByRole("checkbox", { name: "Show selected only" }).focus();
    await user.keyboard(" ");
    expect(screen.queryByText("Teacher A")).toBeNull();
    expect(screen.getByText("Teacher B")).toBeTruthy();
  });
  it("searches on Enter, dropping previous rows and counts on permission loss", async () => {
    const user = userEvent.setup();
    const action = show();
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole("searchbox"));
    await user.keyboard("Teacher A{Enter}");
    await waitFor(() =>
      expect(action).toHaveBeenCalledWith({ page: 1, cursor: null, search: "Teacher A" }),
    );
    await waitFor(() => expect(screen.queryByRole("table")).toBeNull());
    expect(screen.getByRole("status").textContent).toBe(messages.admin.deniedTitle);
  });
});
