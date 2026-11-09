import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import messages from "../../../../../messages/en.json";

vi.mock("next/navigation", () => ({
  usePathname: () => "/platform/notifications",
  useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }),
}));

import { NotificationsPageClient } from "../NotificationsPageClient";

describe("notification count truthfulness", () => {
  it("renders an unknown unread count as Unavailable, not zero", () => {
    const html = renderToStaticMarkup(
      <NextIntlClientProvider locale="en" messages={messages}>
        <NotificationsPageClient
          initialFeed={{ status: "ready", items: [], unreadCount: 0, unreadCountKnown: false, nextCursor: null }}
          initialFilter="all"
          initialTone=""
        />
      </NextIntlClientProvider>,
    );
    expect(html).toContain("Unavailable");
    expect(html).not.toMatch(/Unread\s*\(?0\)?/i);
  });
});
