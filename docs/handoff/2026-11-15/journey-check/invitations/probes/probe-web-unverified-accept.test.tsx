// @vitest-environment jsdom
/**
 * TEMPORARY verification probe (journey-check, invitations). Not part of the
 * repo; deleted after the run. A copy is kept in the notes directory.
 *
 * A caregiver whose email is not verified opens a Team-page invitation link
 * (/accept-invite?token=...&email=...) and presses Accept. family-svc answers
 * 403 { error: "Verify your email address before accepting invitations." }
 * with NO `code` (services/family-svc/src/routes/collaboration.ts:1554-1558).
 * The real web client (transport + AcceptInviteClient) is driven; only fetch
 * is stubbed with the service's answers.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, vi, afterEach } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

vi.mock("next-intl", async () => {
  const nodeFs = await import("node:fs");
  const nodePath = await import("node:path");
  const messages = JSON.parse(
    nodeFs.readFileSync(nodePath.join(process.cwd(), "messages", "en.json"), "utf8"),
  ) as Record<string, unknown>;
  const resolve = (parts: string[]): unknown =>
    parts.reduce<unknown>((cur, p) => (cur as Record<string, unknown> | undefined)?.[p], messages);
  return {
    useTranslations: (ns?: string) => {
      const t = (key: string, vals?: Record<string, unknown>) => {
        const full = `${ns ? `${ns}.` : ""}${key}`;
        const found = resolve(full.split("."));
        let s = typeof found === "string" ? found : full;
        if (vals) for (const [k, v] of Object.entries(vals)) s = s.replaceAll(`{${k}}`, String(v));
        return s;
      };
      t.raw = (key: string) => key;
      return t;
    },
    useLocale: () => "en",
  };
});
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("@/lib/invites/analytics", () => ({ trackInviteEvent: () => undefined }));

const TOKEN = "example-invite-token";
const EMAIL = "aunt@example.test";
const UNVERIFIED = { error: "Verify your email address before accepting invitations." };
const calls: string[] = [];
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

let root: Root | null = null;
let host: HTMLElement;
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
  vi.unstubAllGlobals();
});

describe("probe: unverified invitee accepts a Team-page invitation on the web", () => {
  it("shows what the page renders after family-svc answers 403 without a code", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        calls.push(`${init?.method ?? "GET"} ${url.replace(/^https?:\/\/[^/]+/, "")}`);
        if (url.includes("/api/access/invitations/resolve")) return json(404, { error: "Invitation not found" });
        if (url.includes("/api/access/invitations/me")) return json(200, { invitations: [] });
        if (url.includes("/api/family/collaboration/invite/")) return json(404, { error: "Invite not found" });
        if (url.includes("/api/family/collaboration/pending-invites"))
          return json(403, { error: "Verify your email address before viewing invitations." });
        if (url.includes("/api/family/collaboration/accept-invite")) return json(403, UNVERIFIED);
        return json(404, { error: "not stubbed" });
      }),
    );
    const { AcceptInviteClient } = await import("./AcceptInviteClient");
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => {
      root!.render(<AcceptInviteClient token={TOKEN} inviteEmail={EMAIL} currentEmail={EMAIL} homeHref="/home" />);
    });
    await act(async () => {});
    await act(async () => {});
    const cta = host.querySelector('[data-testid="invite-accept-cta"]') as HTMLButtonElement | null;
    expect(cta, "confirm step renders").toBeTruthy();
    await act(async () => {
      cta!.click();
    });
    await act(async () => {});
    await act(async () => {});
    const shown = Array.from(host.querySelectorAll("[data-testid]")).map((e) => e.getAttribute("data-testid"));
    const heading = host.querySelector("h1")?.textContent;
    const body = host.querySelector("h1 + p")?.textContent;
    console.log(JSON.stringify({ calls, shown, heading, body }, null, 2));
    expect(calls.some((c) => c.startsWith("POST") && c.includes("/api/family/collaboration/accept-invite"))).toBe(true);
    // What should hold: the recipient is told to verify their email.
    expect(shown, "an unverified recipient must see the verification state").toContain(
      "invite-unavailable-verification_required",
    );
  });
});
