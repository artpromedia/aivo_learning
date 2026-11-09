// @vitest-environment jsdom

import { render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup } from "@testing-library/react";
import type { User } from "@/lib/contracts/types";
import { AdminAccountAvatar } from "./AdminAccountAvatar";

afterEach(cleanup);

function account(overrides: Partial<User> = {}): User {
  return {
    id: "user-1",
    name: "Maya Chen",
    email: "maya.chen@example.org",
    role: "district_admin",
    initials: "?",
    locale: "en",
    ...overrides,
  };
}

describe("AdminAccountAvatar", () => {
  it("derives initials from the display name instead of the legacy initials field", () => {
    const { container } = render(<AdminAccountAvatar user={account()} />);
    const avatar = container.querySelector("[data-testid='admin-account-avatar']")!;

    expect(avatar.textContent).toBe("MC");
    expect(avatar.textContent).not.toContain("?");
    expect(avatar.classList.contains("bg-surface")).toBe(true);
  });

  it("uses email-derived initials when the name is unresolved", () => {
    const { container } = render(
      <AdminAccountAvatar user={account({ name: "user-1", email: "maya.chen@example.org" })} />,
    );

    expect(container.querySelector("[data-testid='admin-account-avatar']")?.textContent).toBe("M");
  });

  it("renders the Lucide User icon when neither name nor email is usable", () => {
    const { container } = render(
      <AdminAccountAvatar user={account({ name: "?", email: "1234@example.org" })} />,
    );
    const avatar = container.querySelector("[data-testid='admin-account-avatar']")!;

    expect(avatar.querySelector("svg.lucide-user")).not.toBeNull();
    expect(avatar.textContent).not.toContain("?");
    expect(avatar.classList.contains("bg-surface")).toBe(true);
  });
});
