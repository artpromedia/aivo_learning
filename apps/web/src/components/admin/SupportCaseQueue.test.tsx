// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, expect, it, vi } from "vitest";
import { loadCatalog } from "@/i18n/catalog";
import { listSupportCases } from "@/lib/api";
import { SupportCaseQueue } from "./SupportCaseQueue";

vi.mock("@/lib/api", () => ({ listSupportCases: vi.fn() }));
afterEach(cleanup);

it("returns school staff to their admin overview when the support queue denies access", async () => {
  vi.mocked(listSupportCases).mockResolvedValue({
    status: "error",
    error: { code: "SVC_403", message: "Forbidden" },
  });
  render(
    <NextIntlClientProvider locale="en" messages={await loadCatalog("en")} timeZone="UTC">
      <SupportCaseQueue tenantId="district" actorId="staff" />
    </NextIntlClientProvider>,
  );
  const link = await screen.findByRole("link", { name: "Back to overview" });
  expect(link.getAttribute("href")).toBe("/admin");
});
