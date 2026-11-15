// @vitest-environment jsdom
/**
 * TEMPORARY verification probe (journey-check, invitations). Not part of the
 * repo; copied into apps/web only for the run and deleted afterwards.
 *
 * Legacy page /invite/[token] (AcceptInviteView) for a signed-in, non-Clerk
 * session. The token in the URL is the learner_caregivers row id. fetch is
 * stubbed with the answers family-svc gave in probe-legacy-invite-page:
 *   GET  /api/family/collaboration/invite/:id   -> 200 status "pending" for a REVOKED row
 *   POST /api/family/collaboration/accept-invite { token: <row id> } -> 200 { accepted: [], count: 0 }
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { describe, it, expect, vi, afterEach } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

vi.mock("next-intl", async () => {
  const nodeFs = await import("node:fs");
  const nodePath = await import("node:path");
  const messages = JSON.parse(nodeFs.readFileSync(nodePath.join(process.cwd(), "messages", "en.json"), "utf8")) as Record<string, unknown>;
  const resolve = (parts: string[]): unknown => parts.reduce<unknown>((cur, p) => (cur as Record<string, unknown> | undefined)?.[p], messages);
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
      t.has = () => true;
      return t;
    },
    useLocale: () => "en",
  };
});
vi.mock("next/link", () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => undefined, replace: () => undefined, refresh: () => undefined }) }));

const ROW_ID = "3f0c2a52-8a43-4c8e-9d0a-5a1c2b3d4e5f";
const EMAIL = "aunt@example.test";
const calls: string[] = [];
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
let root: Root | null = null;
let host: HTMLElement;
afterEach(async () => { await act(async () => root?.unmount()); host?.remove(); vi.unstubAllGlobals(); });

describe("probe: legacy /invite/[token] page for a REVOKED caregiver invitation", () => {
  it("previews it as open and reports acceptance although nothing was accepted", async () => {
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      calls.push(`${init?.method ?? "GET"} ${url.replace(/^https?:\/\/[^/]+/, "")} ${typeof init?.body === "string" ? init.body : ""}`.trim());
      if (url.includes(`/api/family/collaboration/invite/${ROW_ID}`))
        return json(200, { id: ROW_ID, learnerId: "l-1", learnerName: "Probe Two", inviterName: "Parent", inviterRole: "parent", inviteeEmail: EMAIL, role: "caregiver", permissions: [], status: "pending", sentAt: "2026-11-15T00:00:00.000Z", expiresAt: "2026-11-29T00:00:00.000Z" });
      if (url.includes("/api/family/collaboration/accept-invite")) return json(200, { accepted: [], count: 0, notAccepted: [] });
      return json(404, { error: "not stubbed" });
    }));
    const { AcceptInviteView } = await import("./AcceptInviteView");
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => { root!.render(<AcceptInviteView token={ROW_ID} currentEmail={EMAIL} />); });
    await act(async () => {});
    await act(async () => {});
    const before = Array.from(host.querySelectorAll("[data-testid]")).map((e) => e.getAttribute("data-testid"));
    const cta = host.querySelector('[data-testid="invite-accept-cta"]') as HTMLButtonElement | null;
    await act(async () => { cta?.click(); });
    await act(async () => {});
    await act(async () => {});
    const after = Array.from(host.querySelectorAll("[data-testid]")).map((e) => e.getAttribute("data-testid"));
    console.log(JSON.stringify({ calls, before, after, heading: host.querySelector("h1")?.textContent }, null, 2));
    expect(before, "a revoked invitation must not offer Accept").not.toContain("invite-accept-cta");
    expect(after, "an accept that bound nothing must not show the accepted screen").not.toContain("invite-accepted");
  });
});
