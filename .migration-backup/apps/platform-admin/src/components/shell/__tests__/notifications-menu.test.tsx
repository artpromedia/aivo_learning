import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import type { ComponentProps, ReactElement } from "react";
import enMessages from "../../../../messages/en.json";
import { NotificationsMenu, type PlatformNotificationFeed } from "@/components/shell/NotificationsMenu";
import { NotificationsPageClient } from "@/app/platform/notifications/NotificationsPageClient";

/** Render inside the intl provider (the root layout provides it in the app). */
const render = (el: ReactElement) =>
  renderToStaticMarkup(
    <NextIntlClientProvider locale="en" messages={enMessages as ComponentProps<typeof NextIntlClientProvider>["messages"]}>
      {el}
    </NextIntlClientProvider>,
  );

/**
 * Static-render contract tests (node env, no DOM) for the durable
 * notifications surfaces (F1/F2/F5/F6/F9):
 *   · the bell announces the EXACT unread count and caps the visual badge 99+
 *   · rows are semantic links + buttons with accessible names — zero
 *     clickable divs
 *   · unavailable is visually and programmatically distinct from empty
 */

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/platform/notifications",
}));

const item = (id: string, read: boolean): PlatformNotificationFeed["items"][number] => ({
  id,
  tone: "danger",
  title: `Security incident — ${id}`,
  meta: "sev2 · security",
  read,
  ts: "2026-08-14T10:00:00.000Z",
  href: "/platform/security",
  resourceType: "security_incident",
  resourceId: id,
});

const feed = (over: Partial<PlatformNotificationFeed>): PlatformNotificationFeed => ({
  status: "ready",
  items: [],
  unreadCount: 0,
  nextCursor: null,
  ...over,
});

describe("NotificationsMenu bell", () => {
  it("announces the exact unread count and caps the visual badge at 99+", () => {
    const html = render(
      <NotificationsMenu feed={feed({ items: [item("a", false)], unreadCount: 120 })} />,
    );
    expect(html).toContain('aria-label="Notifications, 120 unread"');
    expect(html).toContain(">99+<");
    expect(html).toContain("bg-[var(--danger-strong)]");
    expect(html).toContain('aria-haspopup');
    expect(html).toContain('aria-expanded="false"');
  });

  it("shows no badge at zero unread but keeps the accessible name", () => {
    const html = render(<NotificationsMenu feed={feed({})} />);
    expect(html).toContain('aria-label="Notifications, 0 unread"');
    expect(html).not.toContain(">99+<");
  });
});

describe("NotificationsPageClient states", () => {
  it("renders rows as semantic links with per-row read-toggle and dismiss buttons", () => {
    const html = render(
      <NotificationsPageClient
        initialFeed={feed({ items: [item("inc_1", false), item("inc_2", true)], unreadCount: 1 })}
        initialFilter="all"
        initialTone=""
      />,
    );
    // Row is a real link to a real console destination.
    expect(html).toContain('href="/platform/security"');
    // Tone word + unread state ride the accessible name (never color-only).
    expect(html).toContain("Critical, unread — Security incident — inc_1");
    // Explicit controls with accessible names; no clickable divs.
    expect(html).toContain('aria-label="Mark notification as read"');
    expect(html).toContain('aria-label="Mark notification as unread"');
    expect(html).toContain('aria-label="Dismiss notification"');
    expect(html).not.toMatch(/<div[^>]*onClick/i);
  });

  it("renders unavailable as its own state — distinct from empty, with Retry", () => {
    const unavailable = render(
      <NotificationsPageClient initialFeed={feed({ status: "unavailable" })} initialFilter="all" initialTone="" />,
    );
    expect(unavailable).toContain("can&#x27;t be loaded right now");
    expect(unavailable).toContain("Retry");
    expect(unavailable).not.toContain("all caught up");

    const empty = render(
      <NotificationsPageClient initialFeed={feed({})} initialFilter="all" initialTone="" />,
    );
    expect(empty).toContain("all caught up");
    expect(empty).not.toContain("can&#x27;t be loaded right now");
  });

  it("URL-persisted unread filter renders as a pressed chip", () => {
    const html = render(
      <NotificationsPageClient
        initialFeed={feed({ items: [item("inc_1", false)], unreadCount: 1 })}
        initialFilter="unread"
        initialTone=""
      />,
    );
    expect(html).toMatch(/aria-pressed="true"[^>]*>\s*Unread/);
  });
});
