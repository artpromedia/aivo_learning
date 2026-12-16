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
      // The component formats two sentences with `t.rich` (an emphasised
      // address inside a translated sentence): hand each `<tag>…</tag>` run
      // to its renderer, as next-intl does.
      t.rich = (key: string, vals?: Record<string, unknown>) => {
        const plain = Object.fromEntries(Object.entries(vals ?? {}).filter(([, v]) => typeof v !== "function"));
        const nodes: React.ReactNode[] = [];
        let rest = t(key, plain);
        const tag = /<(\w+)>(.*?)<\/\1>/;
        for (let m = tag.exec(rest); m; m = tag.exec(rest)) {
          const render = vals?.[m[1]];
          nodes.push(rest.slice(0, m.index));
          nodes.push(typeof render === "function" ? (render as (chunks: string) => React.ReactNode)(m[2]) : m[2]);
          rest = rest.slice(m.index + m[0].length);
        }
        nodes.push(rest);
        return nodes.map((node, i) => <React.Fragment key={i}>{node}</React.Fragment>);
      };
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
const getOrCreateParentAssessment = vi.fn();
vi.mock("@/lib/api", () => ({
  getOrCreateParentAssessment: (id: string) => getOrCreateParentAssessment(id),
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

async function mount(offlineTitle?: string): Promise<HTMLElement> {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(
      <AcceptInviteClient token={TOKEN} offlineTitle={offlineTitle} inviteEmail={EMAIL} currentEmail={EMAIL} homeHref="/home" />,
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
  // The canonical service could not be read: no task is offered.
  getOrCreateParentAssessment.mockResolvedValue({ status: "error", error: { code: "SERVICE_UNREACHABLE", message: "down" } });
});

afterEach(async () => {
  await act(async () => {
    root?.unmount();
  });
  root = null;
  host?.remove();
});

describe("AcceptInviteClient — accept waits for the exact-invitation resolution", () => {
  it.each([undefined, "Can't reach Aivo Learning"])("preserves the retry when offline with title %s", async (offlineTitle) => {
    const network = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    try {
      resolveInvitationByToken.mockRejectedValueOnce(new Error("offline"));
      await mount(offlineTitle);
      expect(byTestId("invite-unavailable-offline")?.querySelector("h1")?.textContent).toBe(offlineTitle ?? "Can't reach Aivo");
      expect(byTestId("invite-try-again")).toBeTruthy();
      expect(acceptInvite).not.toHaveBeenCalled();
    } finally {
      network.mockRestore();
    }
  });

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

/**
 * Deploy — Staging #1266: Accept stayed on "Checking your invitation…" for
 * the whole 15 s the journey allows. The exact resolver had answered; the page
 * was still downloading every invitation the recipient had ever been sent
 * (`?status=all`, over 1 MB for the fixture recipient), which it only needs
 * for a nudge link or a legacy row.
 */
describe("AcceptInviteClient — the invitation history never holds a resolved link", () => {
  const never = () => new Promise<never>(() => {});

  it("enables Accept as soon as the resolver answers, with the history and the preview still unanswered", async () => {
    resolveInvitationByToken.mockResolvedValue(pendingInvitation());
    listMyInvitations.mockImplementation(never);
    getInvite.mockImplementation(never);
    await mount();
    await settle();

    expect(cta()!.disabled).toBe(false);
    expect(cta()!.hasAttribute("aria-busy")).toBe(false);
    expect(listMyInvitations, "a resolved link does not read the history at all").not.toHaveBeenCalled();

    await act(async () => {
      cta()!.click();
    });
    await settle();
    expect(acceptInvitation).toHaveBeenCalledWith("inv-1", TOKEN);
    expect(byTestId("invite-accepted")).toBeTruthy();
  });

  it("recovers the accepted and the revoked states from the resolver alone", async () => {
    listMyInvitations.mockImplementation(never);
    const accepted = pendingInvitation();
    resolveInvitationByToken.mockResolvedValue({
      invitation: { ...accepted.invitation, status: "ACCEPTED", grantId: "grant-1", matchedBy: "consumed_token" },
      grant: { id: "grant-1", status: "ACCEPTED", relationship: "caregiver", learnerId: "learner-1" },
    });
    await mount();
    await settle();
    expect(byTestId("invite-accepted")).toBeTruthy();
    expect(cta()).toBeNull();
    await act(async () => {
      root?.unmount();
    });
    host.remove();

    resolveInvitationByToken.mockResolvedValue({
      invitation: { ...pendingInvitation().invitation, status: "CANCELLED", matchedBy: "consumed_token" },
      grant: null,
    });
    await mount();
    await settle();
    expect(byTestId("invite-unavailable-revoked")).toBeTruthy();
    expect(cta()).toBeNull();
    expect(listMyInvitations).not.toHaveBeenCalled();
  });

  it("a token the resolver does not know reads the history only when the preview names a learner", async () => {
    // No preview (the default mock): nothing to match, so nothing is listed
    // and the legacy composite accept stays available.
    resolveInvitationByToken.mockResolvedValue(null);
    await mount();
    await settle();
    expect(cta()!.disabled).toBe(false);
    expect(listMyInvitations).not.toHaveBeenCalled();
    await act(async () => {
      root?.unmount();
    });
    host.remove();

    // A legacy preview that names the learner: its canonical twin is found in
    // the history and accepted canonically.
    getInvite.mockResolvedValue({
      status: "success",
      data: { id: "legacy-1", learnerId: "learner-1", inviteeEmail: EMAIL, inviterName: "Sam Parent" },
    });
    listMyInvitations.mockResolvedValue({ invitations: [pendingInvitation().invitation] });
    await mount();
    await settle();
    // Narrowed to the preview's learner, so family-svc applies it before the
    // listing's bound and an older twin is not crowded out.
    expect(listMyInvitations).toHaveBeenCalledWith({ status: "all", learnerId: "learner-1" });
    await act(async () => {
      cta()!.click();
    });
    await settle();
    expect(acceptInvitation).toHaveBeenCalledWith("inv-1", TOKEN);
    expect(acceptInvite).not.toHaveBeenCalled();
  });

  it("a resolver failure is named without waiting for the history", async () => {
    resolveInvitationByToken.mockRejectedValue(wireError(503));
    listMyInvitations.mockImplementation(never);
    await mount();
    await settle();
    expect(byTestId("invite-unavailable-server_error")).toBeTruthy();
    expect(listMyInvitations).not.toHaveBeenCalled();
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
    // By id: the listing is bounded, and the invitation a link names can be older than its window.
    expect(listMyInvitations).toHaveBeenCalledWith({ status: "all", id: "inv-1" });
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

/**
 * The accept response and the contributor's task (contract ledger 5.2, 6.2,
 * 6.3). The page used to read only `accepted`: an account of another role saw
 * "no pending invitations" for an invitation that was still there, and an
 * accepted contributor was sent to a dashboard with no way to their task.
 */
describe("AcceptInviteClient — role mismatch and the contributor's task", () => {
  async function acceptLegacy() {
    resolveInvitationByToken.mockResolvedValue(null);
    await mount();
    await settle();
    await act(async () => {
      cta()!.click();
    });
    await settle();
  }
  const task = (over: Record<string, unknown>, syncState: string | null = null) => ({
    status: "success",
    data: {
      learnerId: "learner-1",
      answers: {},
      completedSections: [],
      submitted: false,
      syncState,
      task: { access: "contribute_required", assessmentTaskId: "a-1", requirementId: "req-1", taskState: "not_started", ...over },
    },
  });
  const taskCta = () => byTestId("invite-task-cta") as HTMLAnchorElement | null;

  it("an account of another role is told which role the invitation is for; it is not shown as empty or accepted", async () => {
    acceptInvite.mockResolvedValue({
      status: "success",
      data: {
        accepted: [],
        notAccepted: [{ role: "teacher", learnerId: "learner-1", reason: "account_role_mismatch", requiredAccountRole: "TEACHER" }],
      },
    });
    await acceptLegacy();

    const mismatch = byTestId("invite-role-mismatch");
    expect(mismatch).toBeTruthy();
    expect(mismatch!.getAttribute("data-required-role")).toBe("TEACHER");
    expect(mismatch!.getAttribute("data-invited-role")).toBe("teacher");
    // The link still works for the right account, so it is kept on the way to sign-in.
    expect(byTestId("invite-role-mismatch-switch")!.getAttribute("href")).toContain(encodeURIComponent(`token=${TOKEN}`));
    expect(byTestId("invite-accepted")).toBeNull();
    expect(byTestId("invite-unavailable-consumed")).toBeNull();
    expect(getOrCreateParentAssessment).not.toHaveBeenCalled();
  });

  it("an accept that bound nothing (the invitation was cancelled or removed first) says none is pending, never accepted", async () => {
    // family-svc's answer when the accept lost to the parent's cancel or removal.
    acceptInvite.mockResolvedValue({ status: "success", data: { accepted: [], count: 0, notAccepted: [] } });
    await acceptLegacy();

    expect(byTestId("invite-unavailable-consumed")).toBeTruthy();
    expect(byTestId("invite-accepted")).toBeNull();
    expect(byTestId("invite-role-mismatch")).toBeNull();
    expect(getOrCreateParentAssessment).not.toHaveBeenCalled();
  });

  it("an accepted contributor is offered their own task, from the server's task state", async () => {
    acceptInvite.mockResolvedValue({ status: "success", data: { accepted: [{ role: "teacher", learnerId: "learner-1" }], notAccepted: [] } });

    getOrCreateParentAssessment.mockResolvedValue(task({}));
    await acceptLegacy();
    expect(getOrCreateParentAssessment).toHaveBeenCalledWith("learner-1");
    expect(taskCta()!.getAttribute("href")).toBe("/assessment/learner-1");
    expect(taskCta()!.getAttribute("data-task-state")).toBe("not_started");
    expect(taskCta()!.getAttribute("data-access")).toBe("contribute_required");
    expect(byTestId("invite-task-sync")).toBeNull();
  });

  it("a saved draft is resumed and a submitted instrument is viewed, with its sync state", async () => {
    acceptInvite.mockResolvedValue({ status: "success", data: { accepted: [{ role: "teacher", learnerId: "learner-1" }] } });

    getOrCreateParentAssessment.mockResolvedValue(task({ taskState: "draft", access: "contribute_optional" }));
    await acceptLegacy();
    expect(taskCta()!.getAttribute("data-task-state")).toBe("draft");
    expect(taskCta()!.getAttribute("data-access")).toBe("contribute_optional");
    await act(async () => {
      root?.unmount();
    });
    host.remove();

    getOrCreateParentAssessment.mockResolvedValue(task({ taskState: "submitted" }, "counted"));
    await acceptLegacy();
    expect(taskCta()!.getAttribute("data-task-state")).toBe("submitted");
    expect(taskCta()!.getAttribute("data-sync-state")).toBe("counted");
    expect(byTestId("invite-task-sync")).toBeTruthy();
  });

  it("no task is offered when access is unknown or observe-only", async () => {
    acceptInvite.mockResolvedValue({ status: "success", data: { accepted: [{ role: "caregiver", learnerId: "learner-1" }] } });
    for (const read of [
      task({ access: null }),
      task({ access: "observe" }),
      { status: "error", error: { code: "SERVICE_UNREACHABLE", message: "down" } },
    ]) {
      getOrCreateParentAssessment.mockResolvedValue(read);
      await acceptLegacy();
      expect(byTestId("invite-accepted")).toBeTruthy();
      expect(taskCta()).toBeNull();
      await act(async () => {
        root?.unmount();
      });
      host.remove();
    }
  });
});
