// @vitest-environment jsdom
/**
 * GL-F13 regression suite: a care-team grant action tells the parent what
 * happened.
 *
 * All three status mutations were written as
 *
 *     onClick={async () => { await suspendGrant(grant.id); await reload(); }}
 *
 * with no pending state, no error handling, and — for revoke — an English
 * `window.confirm("End this access? The user will lose access immediately.")`
 * that neither localized nor named who was losing access to what. The wire
 * helpers THROW on a non-OK response, so a refused or failed revoke became an
 * unhandled rejection: the row re-rendered unchanged and the parent was told
 * nothing. On a control that governs who can read a child's therapy notes,
 * "nothing happened" and "it failed" must not look the same.
 *
 * D01 §03 acceptance criteria exercised here:
 *   "localized confirmation naming person + learner + scope; per-action
 *    pending; server-confirmed success; visible retryable failure; focus
 *    restored; repeated clicks → one effect (F13)."
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import enMessages from "../../../../messages/en.json";
import type { AccessGrantSummary } from "@/lib/contracts/learner-permissions";

vi.mock("next-intl", () => {
  const lookup = (path: string): unknown =>
    path
      .split(".")
      .reduce<unknown>(
        (acc, part) =>
          acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined,
        enMessages as Record<string, unknown>,
      );
  return {
    useTranslations: (ns?: string) => {
      const fn = (key: string, vals?: Record<string, unknown>) => {
        const full = ns ? `${ns}.${key}` : key;
        const raw = lookup(full);
        if (typeof raw !== "string") throw new Error(`Missing i18n key: ${full}`);
        return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
      };
      return fn;
    },
  };
});

vi.mock("next/link", () => ({
  default: ({ children }: { children: React.ReactNode }) => React.createElement("a", null, children),
}));

const GRANT: AccessGrantSummary = {
  id: "grant-1",
  userId: "u-dana",
  relationship: "parent_invited_therapist",
  invitationSource: "parent_invited",
  status: "ACCEPTED",
  permissions: ["sessions.view", "speech_goals.view", "notes.write"],
} as AccessGrantSummary;

const suspendGrant = vi.fn();
const restoreGrant = vi.fn();
const revokeGrant = vi.fn();
const listGrantsForLearner = vi.fn();
const listInvitationsForLearner = vi.fn();
const getCatalogue = vi.fn();

// The grant reads and mutations come from the wire module directly.
vi.mock("@/lib/api/wire/access", async () => {
  const actual =
    await vi.importActual<typeof import("@/lib/api/wire/access")>("@/lib/api/wire/access");
  return {
    ...actual,
    listGrantsForLearner: (...a: unknown[]) => listGrantsForLearner(...a),
    listInvitationsForLearner: (...a: unknown[]) => listInvitationsForLearner(...a),
    getCatalogue: (...a: unknown[]) => getCatalogue(...a),
    suspendGrant: (...a: unknown[]) => suspendGrant(...a),
    restoreGrant: (...a: unknown[]) => restoreGrant(...a),
    revokeGrant: (...a: unknown[]) => revokeGrant(...a),
  };
});

// `useMemberNames` lives inside TeamView and resolves display names through
// the main api module, so the member is supplied there.
vi.mock("@/lib/api", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api")>("@/lib/api");
  return {
    ...actual,
    getBaselineReadiness: vi.fn(() => Promise.resolve({ status: "success", data: null })),
    listTeamMembers: vi.fn(() =>
      Promise.resolve({
        status: "success",
        data: [{ id: "u-dana", name: "Dana Rivera", email: "dana@example.test" }],
      }),
    ),
  };
});

vi.mock("../ParentLearnerContext", () => ({
  useParentLearners: () => ({
    status: "ready",
    activeLearner: { id: "learner-1", firstName: "Maya" },
    learners: [{ id: "learner-1", firstName: "Maya" }],
  }),
}));

import { TeamView } from "./TeamView";

let container: HTMLDivElement | null = null;
let root: Root | null = null;

beforeEach(() => {
  vi.clearAllMocks();
  listGrantsForLearner.mockResolvedValue({ grants: [GRANT] });
  listInvitationsForLearner.mockResolvedValue({ invitations: [] });
  getCatalogue.mockResolvedValue({
    permissions: [
      { key: "sessions.view", validFor: ["parent_invited_therapist"], defaults: {} },
      { key: "speech_goals.view", validFor: ["parent_invited_therapist"], defaults: {} },
      { key: "notes.write", validFor: ["parent_invited_therapist"], defaults: {} },
    ],
    presets: [],
  });
  suspendGrant.mockResolvedValue({ ok: true });
  restoreGrant.mockResolvedValue({ ok: true });
  revokeGrant.mockResolvedValue({ ok: true });
});

afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
});

async function render() {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(React.createElement(TeamView));
    for (let i = 0; i < 12; i += 1) await Promise.resolve();
  });
  // The fixture is a parent-invited therapist (D01's Dana Rivera), so open
  // the tab that lists them; the screen opens on Caregivers.
  const tab = byText("Therapists");
  if (tab) act(() => tab.click());
  await settle();
}

async function settle() {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
    for (let i = 0; i < 12; i += 1) await Promise.resolve();
  });
}

// ConfirmDialog renders through Modal, which portals outside the mount
// container, so both helpers read the whole document.
const text = () => document.body.textContent ?? "";
const buttons = () => [...document.body.querySelectorAll("button")] as HTMLButtonElement[];
const byText = (label: string) =>
  buttons().find((b) => (b.textContent ?? "").trim() === label) ?? null;

/** A deferred promise so a test can hold a mutation in flight. */
function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe("TeamView — grant actions (F13)", () => {
  it("REGRESSION: revoke opens a LOCALIZED dialog naming person, learner and scope", async () => {
    const confirmSpy = vi.spyOn(window, "confirm");
    await render();
    act(() => byText("Revoke")!.click());
    await settle();

    // The English window.confirm is gone.
    expect(confirmSpy).not.toHaveBeenCalled();
    // …replaced by a dialog that names all three things D01 requires.
    expect(text()).toContain("Remove Dana Rivera from Maya's team?");
    expect(text()).toContain("sessions view");
    expect(text()).toContain("speech goals view");
    expect(text()).toContain("notes write");
    // And the consequence in plain words.
    expect(text()).toContain("stays in Maya's record");
    expect(byText("Remove Dana Rivera's access")).toBeTruthy();
    expect(byText("Keep access")).toBeTruthy();
    // Nothing is revoked by opening the dialog.
    expect(revokeGrant).not.toHaveBeenCalled();
    confirmSpy.mockRestore();
  });

  it("cancelling the dialog revokes nothing and returns focus to the row", async () => {
    await render();
    act(() => byText("Revoke")!.click());
    await settle();
    act(() => byText("Keep access")!.click());
    await settle();
    expect(revokeGrant).not.toHaveBeenCalled();
    // Focus lands back on the row's action group, not the top of the page.
    expect(document.activeElement?.getAttribute("tabindex")).toBe("-1");
  });

  it("REGRESSION: a failed action shows a VISIBLE retryable error instead of silence", async () => {
    // The wire layer's error shape: raw service text on message, status +
    // code as classification. R19: only the CLASSIFICATION may render.
    const failure = Object.assign(new Error("You are not the granting parent for this access."), {
      status: 403,
    });
    suspendGrant.mockRejectedValueOnce(failure);
    await render();

    act(() => byText("Pause")!.click());
    await settle();

    // Pre-fix: an unhandled rejection, an unchanged row, and nothing said.
    // Post-R19: reviewed localized copy with the person context…
    expect(text()).toContain("We couldn't pause Dana Rivera's access");
    expect(text()).toContain("still has the same access as before");
    expect(text()).toContain("doesn't have permission");
    // …and the RAW backend text never reaches the DOM.
    expect(text()).not.toContain("You are not the granting parent for this access.");
    const retry = byText("Try again");
    expect(retry).toBeTruthy();
    expect(document.body.querySelector('[role="alert"]')).toBeTruthy();

    // Retrying in place works, and the second attempt succeeds.
    suspendGrant.mockResolvedValueOnce({ ok: true });
    act(() => retry!.click());
    await settle();
    expect(suspendGrant).toHaveBeenCalledTimes(2);
    expect(text()).not.toContain("We couldn't pause Dana Rivera's access");
  });

  it("REGRESSION: repeated clicks produce ONE effect", async () => {
    const d = deferred<{ ok: true }>();
    suspendGrant.mockReturnValueOnce(d.promise);
    await render();

    const pause = byText("Pause")!;
    // Three clicks in a row while the first is still in flight.
    act(() => {
      pause.click();
      pause.click();
      pause.click();
    });
    expect(suspendGrant).toHaveBeenCalledTimes(1);

    // The button is disabled and says what is happening — pending is stated,
    // not merely implied by a greyed-out control.
    expect(buttons().some((b) => (b.textContent ?? "").includes("Pausing access…"))).toBe(true);
    expect(text()).toContain("confirming with the server");
    expect(document.body.querySelector('[role="status"]')).toBeTruthy();

    d.resolve({ ok: true });
    await settle();
    expect(suspendGrant).toHaveBeenCalledTimes(1);
  });

  it("success is only rendered after the server confirms AND the list reloads", async () => {
    const d = deferred<{ ok: true }>();
    revokeGrant.mockReturnValueOnce(d.promise);
    // The reloaded list is what redraws the row — never an assumed local
    // status. The server's answer is switched at the moment of the mutation,
    // so the row can only show REVOKED by having re-read it.
    let serverGrants = [GRANT];
    listGrantsForLearner.mockImplementation(() => Promise.resolve({ grants: serverGrants }));

    await render();
    act(() => byText("Revoke")!.click());
    await settle();
    act(() => byText("Remove Dana Rivera's access")!.click());

    // Still in flight: the row must not claim the access is gone yet. The
    // status chip is localized copy ("Active" / "Ended"), not the raw enum.
    expect(text()).toContain("Removing access…");
    expect(text()).toContain("Active");
    expect(text()).not.toContain("Ended");

    serverGrants = [{ ...GRANT, status: "REVOKED" }];
    d.resolve({ ok: true });
    await settle();
    expect(revokeGrant).toHaveBeenCalledWith("grant-1");
    // Now the SERVER's status is what shows.
    expect(text()).toContain("Ended");
  });

  it("restore runs through the same contract", async () => {
    listGrantsForLearner.mockResolvedValue({ grants: [{ ...GRANT, status: "SUSPENDED" }] });
    restoreGrant.mockRejectedValueOnce(
      Object.assign(new Error("Grant is already active."), { status: 409 }),
    );
    await render();

    act(() => byText("Restore")!.click());
    await settle();
    expect(text()).toContain("We couldn't restore Dana Rivera's access");
    // 409 renders the reviewed conflict detail, never the raw service text.
    expect(text()).toContain("changed somewhere else");
    expect(text()).not.toContain("Grant is already active.");
    expect(byText("Try again")).toBeTruthy();
  });

  it("a revoke dialog for a grant with no permissions still states a scope", async () => {
    listGrantsForLearner.mockResolvedValue({ grants: [{ ...GRANT, permissions: [] }] });
    await render();
    act(() => byText("Revoke")!.click());
    await settle();
    // Never an empty sentence fragment where the scope belongs.
    expect(text()).toContain("shared information");
  });

  it("REGRESSION: the grant list is fetched ONCE per mount, not twice", async () => {
    await render();
    // `reload` used to depend on `catalogue`; the first load set it, which
    // rebuilt reload, which re-ran the mount effect and re-fetched the
    // grants and invitations. Two reads of a child's care team per page open.
    expect(listGrantsForLearner).toHaveBeenCalledTimes(1);
    expect(listInvitationsForLearner).toHaveBeenCalledTimes(1);
    // And the catalogue is fetched once and reused on a later reload.
    expect(getCatalogue).toHaveBeenCalledTimes(1);
  });

  it("a long permission list is summarized without dropping the count", async () => {
    listGrantsForLearner.mockResolvedValue({
      grants: [
        {
          ...GRANT,
          permissions: ["a.view", "b.view", "c.view", "d.view", "e.view"],
        },
      ],
    });
    await render();
    act(() => byText("Revoke")!.click());
    await settle();
    // Understating what is being withdrawn would be worse than a long list.
    expect(text()).toContain("and 2 more");
  });
});
