// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { getCurrentUser } from "@/lib/auth/session";
import NotFoundPage from "../not-found";

vi.mock("next-intl/server", () => ({
  getTranslations: async () => (key: string) => key === "goHome" ? "Go home" : key,
}));

vi.mock("@/lib/auth/session", () => ({ getCurrentUser: vi.fn() }));

afterEach(cleanup);

it.each([
  ["learner", "/learner"],
  ["teacher", "/teacher"],
  ["district_admin", "/admin"],
] as const)("links a signed-in %s to their home", async (role, home) => {
  vi.mocked(getCurrentUser).mockResolvedValue({
    id: "user-id",
    tenantId: "tenant-id",
    name: "Aivo User",
    initials: "AU",
    email: "user@example.com",
    locale: "en",
    role,
  });

  const page = render(await NotFoundPage());
  expect(page.getByRole("link", { name: "Go home" }).getAttribute("href")).toBe(home);
});

it("links an anonymous visitor to the public home page", async () => {
  vi.mocked(getCurrentUser).mockResolvedValue(null);

  const page = render(await NotFoundPage());
  expect(page.getByRole("link", { name: "Go home" }).getAttribute("href")).toBe("/");
});
