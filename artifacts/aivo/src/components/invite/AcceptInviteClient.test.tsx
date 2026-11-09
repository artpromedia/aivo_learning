// @vitest-environment jsdom
/**
 * AcceptInviteClient — the signed-in collaboration accept step.
 *
 * The locks (Deploy — Staging #928, "accepts once…" failed twice):
 *  1. The accept action WAITS for the exact-invitation resolution. Clicking
 *     before the resolver answered fell through to the legacy composite
 *     accept, which cannot claim an access invitation — it answered 403 and
 *     a live invitation rendered as "no longer available for your account".
 *  2. A resolver FAILURE (5xx / transport) is named as such and is retryable;
 *     it never degrades to the composite path.
 *  3. A resolver "unknown / not mine" (404 → null) keeps the composite path,
 *     which is how legacy collaboration rows are still accepted.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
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

// Legacy composite API (family-svc collaboration rows).
const getInvite = vi.fn();
const listPendingInvites = vi.fn();
const acceptInvite = vi.fn();
const declineInvite = vi.fn();
vi.mock("@/lib/api", () => ({
  getInvite: (token: string) => getInvite(token),
  listPendingInvites: () => listPendingInvites(),
  acceptInvite: (...args: unknown[]) => acceptInvite(...args),
  declineInvite: (...args: unknown[]) => declineInvite(...args),
}));

// Canonical access-invitation API.
const listMyInvitations = vi.fn();
const resolveInvitationByToken = vi.fn();
const acceptInvitation = vi.fn();
const declineInvitation = vi.fn();
vi.mock("@/lib/api/wire/access", () => ({
  listMyInvitations: (...args: unknown[]) => listMyInvitations(...args),
  resolveInvitationByToken: (token: string) => resolveInvitationByToken(token),
  acceptInvitation: (...args: unknown[]) => acceptInvitation(...args),
  declineInvitation: (...args: unknown[]) => declineInvitation(...args),
}));

const { AcceptInviteClient } = await import("./AcceptInviteClient");

const TOKEN = "collab-token-under-test";
const EMAIL = "recipient@example.test";

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function pendingInvitation() {
  return {
    invitation: {
      id: "inv-1",
      learnerId: "learner-1",
      relationship: "caregiver",
      invitationSource: "parent_invite",
      recipientEmail: EMAIL,
      status: "PENDING",
      preset: null,
      permissions: [],
      expiresAt: null,
      publicRef: null,
      invitedBy: "parent-1",
      createdAt: "2026-09-27T00:00:00.000Z",
      acceptedAt: null,
      grantId: null,
      matchedBy: "token" as const,
    },
    grant: null,
  };
}

function wireError(status: number) {
  const err = new Error(`Request failed (${status})`) as Error & { status: number };
  err.status = status;
  return err;
}

let root: Root | null = null;
let host: HTMLElement;

async function mount(): Promise<HTMLElement> {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(
      <AcceptInviteClient token={TOKEN} inviteEmail={EMAIL} currentEmail={EMAIL} homeHref="/home" />,
    );
  });
  return host;
}

const settle = () => act(async () => {});
const cta = () => host.querySelector('[data-testid="invite-accept-cta"]') as HTMLButtonElement | null;
const byTestId = (id: string) => host.querySelector(`[data-testid="${id}"]`);

beforeEach(() => {
  vi.clearAllMocks();
  // Collaboration tokens are not identity invites: the preview is a typed refusal by design.
  getInvite.mockResolvedValue({ status: "error", error: { code: "SVC_403", message: "forbidden" } });
  listPendingInvites.mockResolvedValue({ status: "success", data: [] });
  listMyInvitations.mockResolvedValue({ invitations: [] });
  acceptInvitation.mockResolvedValue({ grantId: "grant-1", status: "ACCEPTED" });
  acceptInvite.mockResolvedValue({ status: "success", data: { accepted: [{ role: "caregiver", learnerId: "learner-legacy" }] } });
});

afterEach(async () => {
  await act(async () => {
    root?.unmount();
  });
  root = null;
  host?.remove();
});

describe("AcceptInviteClient — accept waits for the exact-invitation resolution", () => {
  it("keeps the accept action busy until the resolver answers, then accepts THIS invitation canonically", async () => {
    const resolution = deferred<ReturnType<typeof pendingInvitation>>();
    resolveInvitationByToken.mockReturnValue(resolution.promise);
    await mount();
    await settle();

    const button = cta();
    expect(button, "the confirm step renders").toBeTruthy();
    expect(button!.disabled, "accept is disabled while the resolution is in flight").toBe(true);
    expect(button!.getAttribute("aria-busy")).toBe("true");
    expect(byTestId("invite-decline")?.hasAttribute("disabled")).toBe(true);
    // Clicking a disabled button is inert — nothing reached either accept path.
    await act(async () => {
      button!.click();
    });
    expect(acceptInvite).not.toHaveBeenCalled();
    expect(acceptInvitation).not.toHaveBeenCalled();

    resolution.resolve(pendingInvitation());
    await settle();
    expect(cta()!.disabled).toBe(false);
    expect(cta()!.hasAttribute("aria-busy")).toBe(false);

    await act(async () => {
      cta()!.click();
    });
    await settle();
    expect(acceptInvitation).toHaveBeenCalledWith("inv-1", TOKEN);
    expect(acceptInvite, "the legacy composite accept is never used for a resolved access invitation").not.toHaveBeenCalled();
    expect(byTestId("invite-accepted")).toBeTruthy();
  });

  it("names a resolver failure and retries the resolution — it never degrades to the legacy composite accept", async () => {
    resolveInvitationByToken.mockRejectedValueOnce(wireError(500)).mockResolvedValueOnce(pendingInvitation());
    await mount();
    await settle();

    expect(byTestId("invite-unavailable-server_error"), "the failure is named, not disguised as revoked").toBeTruthy();
    expect(cta(), "no accept affordance while the resolution is unknown").toBeNull();
    expect(acceptInvite).not.toHaveBeenCalled();
    expect(acceptInvitation).not.toHaveBeenCalled();

    const retry = byTestId("invite-try-again") as HTMLButtonElement;
    expect(retry).toBeTruthy();
    await act(async () => {
      retry.click();
    });
    await settle();
    expect(resolveInvitationByToken).toHaveBeenCalledTimes(2);
    expect(cta()!.disabled).toBe(false);

    await act(async () => {
      cta()!.click();
    });
    await settle();
    expect(acceptInvitation).toHaveBeenCalledWith("inv-1", TOKEN);
    expect(acceptInvite).not.toHaveBeenCalled();
    expect(byTestId("invite-accepted")).toBeTruthy();
  });

  it("keeps the legacy composite path for a token the exact resolver does not know (404 → null)", async () => {
    resolveInvitationByToken.mockResolvedValue(null);
    await mount();
    await settle();

    expect(cta()!.disabled).toBe(false);
    await act(async () => {
      cta()!.click();
    });
    await settle();
    expect(acceptInvite).toHaveBeenCalledWith(TOKEN);
    expect(acceptInvitation).not.toHaveBeenCalled();
    expect(byTestId("invite-accepted")).toBeTruthy();
  });
});

describe("AcceptInviteClient — B05 ?invite=<id> nudge link", () => {
  async function mountById(inviteId: string) {
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => {
      root!.render(
        <AcceptInviteClient token={null} inviteId={inviteId} inviteEmail={null} currentEmail={EMAIL} homeHref="/home" />,
      );
    });
  }

  it("resolves the pending invitation by id for the signed-in user and accepts exactly it", async () => {
    listMyInvitations.mockResolvedValue({ invitations: [pendingInvitation().invitation] });
    await mountById("inv-1");
    await settle();
    expect(listMyInvitations).toHaveBeenCalledWith({ status: "all" });
    expect(resolveInvitationByToken).not.toHaveBeenCalled();
    expect(cta()!.disabled).toBe(false);
    await act(async () => {
      cta()!.click();
    });
    await settle();
    expect(acceptInvitation).toHaveBeenCalledWith("inv-1", undefined);
    expect(acceptInvite).not.toHaveBeenCalled();
    expect(byTestId("invite-accepted")).toBeTruthy();
  });

  it("an invitation not listed for this account says it was sent to a different account", async () => {
    listMyInvitations.mockResolvedValue({ invitations: [pendingInvitation().invitation] });
    await mountById("inv-someone-else");
    await settle();
    const state = byTestId("invite-other-account");
    expect(state?.textContent).toContain("This invitation was sent to a different account.");
    expect(state?.querySelector("a")?.getAttribute("href")).toBe(
      `/signin?returnTo=${encodeURIComponent("/accept-invite?invite=inv-someone-else")}`,
    );
    expect(acceptInvite).not.toHaveBeenCalled();
    expect(acceptInvitation).not.toHaveBeenCalled();
  });

  it("a FAILED listing names the failure with a retry — never the other-account verdict", async () => {
    // Integrator fix on PR #281: "sent to a different account" is a verdict
    // the page may only reach on a real, successful listing. A transport
    // failure or 5xx renders the named, retryable error state instead.
    listMyInvitations.mockRejectedValue(Object.assign(new Error("boom"), { status: 503 }));
    await mountById("inv-1");
    await settle();
    expect(byTestId("invite-other-account")).toBeFalsy();
    expect(
      byTestId("invite-unavailable-server_error") ?? byTestId("invite-unavailable-network") ?? byTestId("invite-error"),
      "the failure is named, with the retry CTA",
    ).toBeTruthy();
    expect(acceptInvitation).not.toHaveBeenCalled();
  });

  it("an already-accepted invitation renders the accepted state, not an error", async () => {
    listMyInvitations.mockResolvedValue({ invitations: [{ ...pendingInvitation().invitation, status: "ACCEPTED" }] });
    await mountById("inv-1");
    await settle();
    expect(byTestId("invite-accepted")).toBeTruthy();
  });
});
