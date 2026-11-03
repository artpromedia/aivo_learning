// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { act } from "react";
import type { ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import type { AbstractIntlMessages } from "next-intl";
import messages from "../../../../../../messages/en.json";

const bffGet = vi.hoisted(() => vi.fn());
vi.mock("@/lib/platform-api/client", () => ({ bffGet }));
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children}</a>,
}));

import { PrivacyRequestsClient } from "../PrivacyRequestsClient";

let root: Root | null = null;
let container: HTMLDivElement | null = null;

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  root = null;
  container = null;
  bffGet.mockReset();
});

describe("privacy request list totals", () => {
  it("does not present the fetched page as a queue-wide KPI", async () => {
    bffGet.mockResolvedValue({
      status: "success",
      data: [{
        id: "request-1",
        type: "erasure",
        status: "intake",
        subjectType: "learner",
        tenantId: null,
        fulfillmentDueAt: "2026-08-20",
        createdAt: "2026-08-13",
      }],
    });
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);

    await act(async () => {
      root!.render(
        <NextIntlClientProvider locale="en" messages={messages as AbstractIntlMessages}>
          <PrivacyRequestsClient />
        </NextIntlClientProvider>,
      );
    });

    expect(container.querySelectorAll("tbody tr")).toHaveLength(1);
    expect(container.textContent).not.toMatch(/total requests|queue total|all requests/i);
    expect(container.querySelectorAll('[data-state-id="data.unavailable"]')).toHaveLength(0);
  });
});
